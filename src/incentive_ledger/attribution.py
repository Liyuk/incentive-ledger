from __future__ import annotations

from dataclasses import dataclass, field
from decimal import Decimal
from typing import Any, Protocol

from .models import (
    AttributionBinding,
    CampaignVersion,
    DiffStatus,
    DiffType,
    InboundEvent,
    LedgerBoundaryViolationError,
    MeasurementAttribution,
    NumberCategory,
    ReconciliationDiff,
    TriClockRecord,
    lateness_seconds,
    parse_iso,
)

SUPPORTED_SCHEMAS = {"1.0", "2026-01", "2026-12"}


@dataclass(frozen=True)
class TouchRecord:
    touch_id: str
    user_id: str
    channel: str
    campaign_id: str | None
    invite_code: str | None
    referrer_id: str | None
    occurred_at: str
    received_at: str


@dataclass(frozen=True)
class IngestionResult:
    accepted: bool
    quarantined: bool
    duplicate: bool
    tri_clock: TriClockRecord
    matched_campaign: CampaignVersion | None
    binding: AttributionBinding | None
    diff: ReconciliationDiff | None
    reason: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "accepted": self.accepted,
            "quarantined": self.quarantined,
            "duplicate": self.duplicate,
            "tri_clock": self.tri_clock.to_dict(),
            "matched_campaign_version": (
                f"{self.matched_campaign.campaign_id}@{self.matched_campaign.rule_version}"
                if self.matched_campaign
                else None
            ),
            "binding": self.binding.to_dict() if self.binding else None,
            "diff": self.diff.to_dict() if self.diff else None,
            "reason": self.reason,
        }


class AttributionPlugin(Protocol):
    name: str

    def resolve(
        self,
        *,
        event: InboundEvent,
        campaign: CampaignVersion,
        touches: list[TouchRecord],
        existing_binding: AttributionBinding | None,
        decided_at: str,
    ) -> AttributionBinding | None:
        ...


class LastClickPlugin:
    name = "last_click_v1"

    def resolve(
        self,
        *,
        event: InboundEvent,
        campaign: CampaignVersion,
        touches: list[TouchRecord],
        existing_binding: AttributionBinding | None,
        decided_at: str,
    ) -> AttributionBinding | None:
        if existing_binding is not None:
            return existing_binding
        ev_time = parse_iso(event.occurred_at)
        eligible = [
            t
            for t in touches
            if t.user_id == event.user_id
            and (t.campaign_id is None or t.campaign_id == campaign.campaign_id)
            and 0 <= (ev_time - parse_iso(t.occurred_at)).total_seconds() <= campaign.lookback_window_seconds
        ]
        if not eligible:
            if event.channel and event.channel != "direct":
                return AttributionBinding(
                    binding_id=f"attr_{event.user_id}_{campaign.campaign_id}",
                    user_id=event.user_id,
                    referrer_id=None,
                    campaign_id=campaign.campaign_id,
                    rule_version=campaign.rule_version,
                    plugin_name=self.name,
                    channel=event.channel,
                    invite_code=None,
                    occurred_at=event.occurred_at,
                    received_at=event.received_at,
                    decided_at=decided_at,
                )
            return None
        latest = max(eligible, key=lambda t: parse_iso(t.occurred_at))
        return AttributionBinding(
            binding_id=f"attr_{event.user_id}_{campaign.campaign_id}",
            user_id=event.user_id,
            referrer_id=None,
            campaign_id=campaign.campaign_id,
            rule_version=campaign.rule_version,
            plugin_name=self.name,
            channel=latest.channel,
            invite_code=None,
            occurred_at=latest.occurred_at,
            received_at=latest.received_at,
            decided_at=decided_at,
        )


class InviteCodePlugin:
    name = "invite_code_v1"

    def resolve(
        self,
        *,
        event: InboundEvent,
        campaign: CampaignVersion,
        touches: list[TouchRecord],
        existing_binding: AttributionBinding | None,
        decided_at: str,
    ) -> AttributionBinding | None:
        if existing_binding is not None:
            return existing_binding
        ref_id = event.referrer_id
        inv_code = event.invite_code
        touch_time = event.occurred_at
        touch_rx = event.received_at
        if not ref_id:
            matching = [
                t
                for t in touches
                if t.user_id == event.user_id and t.referrer_id
            ]
            if matching:
                first_touch = min(matching, key=lambda t: parse_iso(t.occurred_at))
                ref_id = first_touch.referrer_id
                inv_code = first_touch.invite_code
                touch_time = first_touch.occurred_at
                touch_rx = first_touch.received_at
        if not ref_id:
            return None
        return AttributionBinding(
            binding_id=f"attr_{event.user_id}_{campaign.campaign_id}",
            user_id=event.user_id,
            referrer_id=ref_id,
            campaign_id=campaign.campaign_id,
            rule_version=campaign.rule_version,
            plugin_name=self.name,
            channel="referral",
            invite_code=inv_code,
            occurred_at=touch_time,
            received_at=touch_rx,
            decided_at=decided_at,
        )


class TieredReferralPlugin:
    name = "tiered_referral_v1"

    def __init__(self, verified_referral_counts: dict[str, int] | None = None) -> None:
        self.verified_referral_counts = (
            verified_referral_counts if verified_referral_counts is not None else {}
        )

    def referrer_tier_bonus_cents(self, referrer_id: str, campaign: CampaignVersion) -> int:
        count = self.verified_referral_counts.get(referrer_id, 0)
        silver = campaign.tier_thresholds.get("silver_min", 3)
        gold = campaign.tier_thresholds.get("gold_min", 6)
        if count >= gold:
            return campaign.tier_thresholds.get("gold_bonus_cents", 1000)
        if count >= silver:
            return campaign.tier_thresholds.get("silver_bonus_cents", 500)
        return 0

    def resolve(
        self,
        *,
        event: InboundEvent,
        campaign: CampaignVersion,
        touches: list[TouchRecord],
        existing_binding: AttributionBinding | None,
        decided_at: str,
    ) -> AttributionBinding | None:
        return InviteCodePlugin().resolve(
            event=event,
            campaign=campaign,
            touches=touches,
            existing_binding=existing_binding,
            decided_at=decided_at,
        )


class MultiTouchMeasurementPlugin:
    """Probabilistic / fractional measurement attribution ONLY.

    Outputs `NumberCategory.MEASUREMENT` weights; explicitly forbidden from mutating
    S-grade ledgers (EntitlementLedger / BudgetLedger / CashFactStore).
    """

    name = "multi_touch_measurement_v1"
    model_version = "mt_decay_v2.1"

    def compute_weights(
        self,
        *,
        order_id: str,
        user_id: str,
        touches: list[TouchRecord],
        decided_at: str,
    ) -> MeasurementAttribution:
        user_touches = [t for t in touches if t.user_id == user_id]
        if not user_touches:
            weights = {"direct": "1.00"}
        elif len(user_touches) == 1:
            weights = {user_touches[0].channel: "1.00"}
        else:
            # Position-weighted decay preserving exact sum == Decimal("1.00")
            raw_scores = [Decimal(idx + 1) for idx in range(len(user_touches))]
            total = sum(raw_scores)
            channels: dict[str, Decimal] = {}
            running = Decimal("0.00")
            for idx, touch in enumerate(user_touches):
                if idx == len(user_touches) - 1:
                    w = Decimal("1.00") - running
                else:
                    w = (raw_scores[idx] / total).quantize(Decimal("0.01"))
                    running += w
                channels[touch.channel] = channels.get(touch.channel, Decimal("0.00")) + w
            weights = {k: f"{v:.2f}" for k, v in channels.items()}

        return MeasurementAttribution(
            measurement_id=f"meas_{order_id}",
            order_id=order_id,
            user_id=user_id,
            channel_weights=weights,
            model_version=self.model_version,
            computed_at=decided_at,
            number_category=NumberCategory.MEASUREMENT,
        )

    def assert_not_ledger_write(self, measurement: MeasurementAttribution) -> None:
        if measurement.number_category == NumberCategory.MEASUREMENT:
            raise LedgerBoundaryViolationError(
                "Probabilistic MeasurementAttribution cannot drive S-grade ledger postings"
            )


@dataclass
class AttributionGate:
    """Tri-timestamp ingestion, quarantine, and immutable attribution binding registry."""

    touches: list[TouchRecord] = field(default_factory=list)
    bindings: dict[tuple[str, str], AttributionBinding] = field(default_factory=dict)  # (user_id, campaign_id)
    order_bindings: dict[str, AttributionBinding] = field(default_factory=dict)
    measurements: list[MeasurementAttribution] = field(default_factory=list)
    seen_event_ids: dict[str, InboundEvent] = field(default_factory=dict)
    quarantined_events: list[dict[str, Any]] = field(default_factory=list)
    diffs: list[ReconciliationDiff] = field(default_factory=list)
    plugins: dict[str, AttributionPlugin] = field(default_factory=dict)
    measurement_plugin: MultiTouchMeasurementPlugin = field(
        default_factory=MultiTouchMeasurementPlugin
    )
    referrer_counts: dict[str, int] = field(default_factory=dict)

    def __post_init__(self) -> None:
        if not self.plugins:
            self.plugins = {
                "last_click": LastClickPlugin(),
                "invite_code": InviteCodePlugin(),
                "tiered_referral": TieredReferralPlugin(self.referrer_counts),
            }

    def add_diff(
        self,
        *,
        diff_type: DiffType,
        amount_cents: int,
        points_deficit: int,
        entity_id: str,
        user_id: str | None,
        order_id: str | None,
        campaign_id: str | None,
        created_at: str,
        summary: str,
        evidence: dict[str, Any],
    ) -> ReconciliationDiff:
        diff = ReconciliationDiff(
            diff_id=f"diff_{len(self.diffs) + 1:05d}",
            diff_type=diff_type,
            status=DiffStatus.OPEN,
            amount_cents=amount_cents,
            points_deficit=points_deficit,
            entity_id=entity_id,
            user_id=user_id,
            order_id=order_id,
            campaign_id=campaign_id,
            created_at=created_at,
            summary=summary,
            evidence=evidence,
        )
        self.diffs.append(diff)
        return diff

    def resolve_campaign_version(
        self,
        versions: list[CampaignVersion],
        campaign_id: str | None,
        occurred_at: str,
    ) -> CampaignVersion | None:
        if not campaign_id:
            return None
        candidates = [
            v
            for v in versions
            if v.campaign_id == campaign_id and v.is_active_at(occurred_at)
        ]
        if not candidates:
            return None
        return candidates[-1]

    def ingest(
        self,
        *,
        event: InboundEvent,
        campaign_versions: list[CampaignVersion],
        decided_at: str,
    ) -> IngestionResult:
        late_sec = lateness_seconds(event.occurred_at, event.received_at)
        clock = TriClockRecord(
            occurred_at=event.occurred_at,
            received_at=event.received_at,
            decided_at=decided_at,
            lateness_seconds=late_sec,
        )

        # 1. Schema validation gate
        if (
            not event.external_event_id
            or event.schema_version not in SUPPORTED_SCHEMAS
            or late_sec < -60  # clock skew > 1 minute in future
        ):
            diff = self.add_diff(
                diff_type=DiffType.SCHEMA_INVALID,
                amount_cents=event.gross_cents,
                points_deficit=0,
                entity_id=event.external_event_id or "missing_id",
                user_id=event.user_id,
                order_id=event.order_id,
                campaign_id=event.campaign_id,
                created_at=decided_at,
                summary=f"Quarantined event with schema={event.schema_version!r} or invalid clock delta={late_sec}s",
                evidence={"raw_event": event.to_dict(), "tri_clock": clock.to_dict()},
            )
            self.quarantined_events.append({"event": event.to_dict(), "diff_id": diff.diff_id})
            return IngestionResult(
                accepted=False,
                quarantined=True,
                duplicate=False,
                tri_clock=clock,
                matched_campaign=None,
                binding=None,
                diff=diff,
                reason="schema_invalid",
            )

        # 2. Duplicate external_event_id gate (idempotent protection + visible diff)
        if event.external_event_id in self.seen_event_ids:
            prior = self.seen_event_ids[event.external_event_id]
            diff = self.add_diff(
                diff_type=DiffType.DUPLICATE_EVENT,
                amount_cents=0,
                points_deficit=0,
                entity_id=event.external_event_id,
                user_id=event.user_id,
                order_id=event.order_id,
                campaign_id=event.campaign_id,
                created_at=decided_at,
                summary=(
                    f"Duplicate callback suppressed for external_event_id={event.external_event_id} "
                    f"(first received at {prior.received_at})"
                ),
                evidence={
                    "first_received_at": prior.received_at,
                    "duplicate_received_at": event.received_at,
                    "order_id": event.order_id,
                },
            )
            return IngestionResult(
                accepted=False,
                quarantined=False,
                duplicate=True,
                tri_clock=clock,
                matched_campaign=None,
                binding=self.order_bindings.get(event.order_id or ""),
                diff=diff,
                reason="duplicate_event",
            )

        self.seen_event_ids[event.external_event_id] = event

        # 3. Handle touch events
        if event.event_type == "touch":
            self.touches.append(
                TouchRecord(
                    touch_id=event.external_event_id,
                    user_id=event.user_id,
                    channel=event.channel,
                    campaign_id=event.campaign_id,
                    invite_code=event.invite_code,
                    referrer_id=event.referrer_id,
                    occurred_at=event.occurred_at,
                    received_at=event.received_at,
                )
            )
            return IngestionResult(
                accepted=True,
                quarantined=False,
                duplicate=False,
                tri_clock=clock,
                matched_campaign=None,
                binding=None,
                diff=None,
                reason="touch_recorded",
            )

        # 4. Handle explicit re-attribution claim conflict
        if event.event_type == "reattribution_claim":
            target_order = event.target_order_id or event.order_id or ""
            existing = self.order_bindings.get(target_order) or (
                self.bindings.get((event.user_id, event.campaign_id))
                if event.campaign_id
                else None
            )
            if existing is not None:
                diff = self.add_diff(
                    diff_type=DiffType.REATTRIBUTION_CONFLICT,
                    amount_cents=event.gross_cents,
                    points_deficit=0,
                    entity_id=target_order or event.external_event_id,
                    user_id=event.user_id,
                    order_id=target_order or None,
                    campaign_id=existing.campaign_id,
                    created_at=decided_at,
                    summary=(
                        f"External channel {event.channel!r} attempted re-attribution on immutable "
                        f"binding ({existing.plugin_name}: channel={existing.channel}, referrer={existing.referrer_id})"
                    ),
                    evidence={
                        "immutable_binding": existing.to_dict(),
                        "conflicting_claim": event.to_dict(),
                        "tri_clock": clock.to_dict(),
                    },
                )
                self.quarantined_events.append({"event": event.to_dict(), "diff_id": diff.diff_id})
                return IngestionResult(
                    accepted=False,
                    quarantined=True,
                    duplicate=False,
                    tri_clock=clock,
                    matched_campaign=None,
                    binding=existing,
                    diff=diff,
                    reason="reattribution_conflict",
                )

        # 5. Resolve CampaignVersion strictly by occurred_at (never received_at!)
        matched_campaign = self.resolve_campaign_version(
            campaign_versions, event.campaign_id, event.occurred_at
        )

        # 6. Check late arrival quarantine when delay exceeds campaign max_ingestion_delay_seconds
        #    OR arrived after a newer version superseded the occurred_at version
        if matched_campaign is not None and event.event_type == "payment_settled":
            later_versions = [
                v
                for v in campaign_versions
                if v.campaign_id == matched_campaign.campaign_id
                and parse_iso(v.effective_from) > parse_iso(matched_campaign.effective_from)
                and parse_iso(v.effective_from) <= parse_iso(event.received_at)
            ]
            if late_sec > matched_campaign.max_ingestion_delay_seconds or later_versions:
                newer_ver = later_versions[-1].rule_version if later_versions else matched_campaign.rule_version
                diff = self.add_diff(
                    diff_type=DiffType.WINDOW_LATE,
                    amount_cents=event.gross_cents,
                    points_deficit=0,
                    entity_id=event.external_event_id,
                    user_id=event.user_id,
                    order_id=event.order_id,
                    campaign_id=matched_campaign.campaign_id,
                    created_at=decided_at,
                    summary=(
                        f"Late conversion quarantined (lag={late_sec // 3600}h): occurred under "
                        f"{matched_campaign.rule_version} ({event.occurred_at}), received after "
                        f"{newer_ver} ({event.received_at})"
                    ),
                    evidence={
                        "occurred_version": matched_campaign.rule_version,
                        "received_active_version": newer_ver,
                        "tri_clock": clock.to_dict(),
                        "max_delay_seconds": matched_campaign.max_ingestion_delay_seconds,
                    },
                )
                self.quarantined_events.append({"event": event.to_dict(), "diff_id": diff.diff_id})
                return IngestionResult(
                    accepted=False,
                    quarantined=True,
                    duplicate=False,
                    tri_clock=clock,
                    matched_campaign=matched_campaign,
                    binding=None,
                    diff=diff,
                    reason="window_late",
                )

        # 7. Resolve pluggable attribution + record read-only Measurement attribution
        binding: AttributionBinding | None = None
        if matched_campaign is not None:
            key = (event.user_id, matched_campaign.campaign_id)
            existing_b = self.bindings.get(key)
            mode = matched_campaign.attribution_mode.value
            if mode == "direct_order":
                binding = existing_b or AttributionBinding(
                    binding_id=f"attr_{event.user_id}_{matched_campaign.campaign_id}",
                    user_id=event.user_id,
                    referrer_id=None,
                    campaign_id=matched_campaign.campaign_id,
                    rule_version=matched_campaign.rule_version,
                    plugin_name="direct_order_v1",
                    channel=event.channel,
                    invite_code=None,
                    occurred_at=event.occurred_at,
                    received_at=event.received_at,
                    decided_at=decided_at,
                )
            else:
                plugin = self.plugins[mode]
                binding = plugin.resolve(
                    event=event,
                    campaign=matched_campaign,
                    touches=self.touches,
                    existing_binding=existing_b,
                    decided_at=decided_at,
                )
            if binding is not None and key not in self.bindings:
                self.bindings[key] = binding
                if binding.referrer_id:
                    self.referrer_counts[binding.referrer_id] = (
                        self.referrer_counts.get(binding.referrer_id, 0) + 1
                    )
            if binding is not None and event.order_id and event.order_id not in self.order_bindings:
                self.order_bindings[event.order_id] = binding

        if event.event_type == "payment_settled" and event.order_id:
            meas = self.measurement_plugin.compute_weights(
                order_id=event.order_id,
                user_id=event.user_id,
                touches=self.touches,
                decided_at=decided_at,
            )
            self.measurements.append(meas)

        return IngestionResult(
            accepted=True,
            quarantined=False,
            duplicate=False,
            tri_clock=clock,
            matched_campaign=matched_campaign,
            binding=binding,
            diff=None,
            reason="accepted",
        )
