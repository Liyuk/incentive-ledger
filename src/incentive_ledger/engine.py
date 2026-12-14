from __future__ import annotations

from dataclasses import dataclass, field
from datetime import timedelta
from typing import Any

from .attribution import AttributionGate, IngestionResult
from .clawback import ClawbackResult, apply_proportional_clawback
from .economics import compute_campaign_economics
from .ledgers import (
    BudgetLedger,
    CashFactStore,
    EntitlementLedger,
    PriceSnapshotLedger,
    ReconciliationReport,
    verify_reconciliation,
)
from .models import (
    BudgetExhaustedError,
    CampaignStatus,
    CampaignVersion,
    DiffType,
    EntitlementBucket,
    EntitlementEntry,
    ExclusivityConflictError,
    GrantOrder,
    GrantStatus,
    InboundEvent,
    PriceStage,
    ProposalRecord,
    ReconciliationDiff,
    RiskAssessment,
    RiskDecision,
    format_cents,
    format_iso,
    parse_iso,
)
from .risk import RiskEngine


@dataclass
class IneligibilityRecord:
    record_id: str
    external_event_id: str
    user_id: str
    order_id: str | None
    campaign_id: str | None
    reason_code: str
    detail: str
    occurred_at: str
    decided_at: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "record_id": self.record_id,
            "external_event_id": self.external_event_id,
            "user_id": self.user_id,
            "order_id": self.order_id,
            "campaign_id": self.campaign_id,
            "reason_code": self.reason_code,
            "detail": self.detail,
            "occurred_at": self.occurred_at,
            "decided_at": self.decided_at,
        }


@dataclass
class IncentiveKernel:
    """Four-ledger boundary manager combining CashFactStore, EntitlementLedger,
    BudgetLedger, PriceSnapshotLedger, AttributionGate, RiskEngine, and ClawbackEngine.
    """

    campaigns: list[CampaignVersion] = field(default_factory=list)
    cash_store: CashFactStore = field(default_factory=CashFactStore)
    entitlement_ledger: EntitlementLedger = field(default_factory=EntitlementLedger)
    budget_ledger: BudgetLedger = field(default_factory=BudgetLedger)
    price_ledger: PriceSnapshotLedger = field(default_factory=PriceSnapshotLedger)
    attribution_gate: AttributionGate = field(default_factory=AttributionGate)
    risk_engine: RiskEngine = field(default_factory=RiskEngine)
    grants: list[GrantOrder] = field(default_factory=list)
    proposals: list[ProposalRecord] = field(default_factory=list)
    ineligibility_log: list[IneligibilityRecord] = field(default_factory=list)
    event_timelines: list[dict[str, Any]] = field(default_factory=list)
    cohort_metrics: dict[str, dict[str, int]] = field(default_factory=dict)

    def register_campaign(
        self,
        campaign: CampaignVersion,
        *,
        pool_owner: str = "growth-ops",
        initial_budget_cents: int | None = None,
    ) -> None:
        self.campaigns.append(campaign)
        if campaign.budget_pool_id not in self.budget_ledger.pools:
            self.budget_ledger.create_pool(
                pool_id=campaign.budget_pool_id,
                campaign_id=campaign.campaign_id,
                owner=pool_owner,
                initial_allocated_cents=initial_budget_cents if initial_budget_cents is not None else 0,
                occurred_at=campaign.effective_from,
            )

    def _log_ineligible(
        self,
        *,
        event: InboundEvent,
        reason_code: str,
        detail: str,
        decided_at: str,
    ) -> IneligibilityRecord:
        rec = IneligibilityRecord(
            record_id=f"inelig_{len(self.ineligibility_log) + 1:05d}",
            external_event_id=event.external_event_id,
            user_id=event.user_id,
            order_id=event.order_id,
            campaign_id=event.campaign_id,
            reason_code=reason_code,
            detail=detail,
            occurred_at=event.occurred_at,
            decided_at=decided_at,
        )
        self.ineligibility_log.append(rec)
        return rec

    def _calculate_grant_units(
        self,
        *,
        event: InboundEvent,
        campaign: CampaignVersion,
        referrer_id: str | None,
    ) -> tuple[int, int]:
        """Return `(units, cents_per_unit)` for the event under `campaign`."""
        if campaign.benefit_type == EntitlementBucket.POINTS:
            # e.g., 2x points: 10 points per $1 -> gross_cents // 10 * reward_amount_multiplier or fixed reward
            if campaign.reward_amount <= 10:
                # Multiplier mode: 1x = 10 pts/$, reward_amount=2 -> 20 pts/$ (gross_cents // 5)
                pts = (event.gross_cents // 100) * 10 * campaign.reward_amount
            else:
                pts = campaign.reward_amount
            return max(0, pts), campaign.cents_per_unit

        if campaign.benefit_type == EntitlementBucket.SCOPED_COUPON:
            snap = self.price_ledger.quote(
                order_id=event.order_id or event.external_event_id,
                user_id=event.user_id,
                gross_cents=event.gross_cents,
                campaign=campaign,
                occurred_at=event.occurred_at,
                decided_at=event.received_at,
            )
            return snap.discount_cents, 1

        # CASHBACK_CENTS or QUOTA_ALLOWANCE
        units = campaign.reward_amount
        if (
            campaign.attribution_mode.value == "tiered_referral"
            and referrer_id
            and campaign.tier_thresholds
        ):
            plugin = self.attribution_gate.plugins["tiered_referral"]
            bonus = getattr(plugin, "referrer_tier_bonus_cents")(referrer_id, campaign)
            units += bonus
        return units, campaign.cents_per_unit

    def process_event(
        self,
        event: InboundEvent,
        *,
        decided_at: str | None = None,
    ) -> dict[str, Any]:
        dec_ts = decided_at or event.received_at

        # Record signals early for fraud rings on touch/signup too
        if event.event_type in {"touch", "signup"}:
            self.risk_engine.record_signals(event)

        # Handle consumption directly
        if event.event_type == "consume_entitlement":
            bucket = EntitlementBucket(event.consume_bucket or EntitlementBucket.POINTS.value)
            consumed = self.entitlement_ledger.consume(
                user_id=event.user_id,
                bucket=bucket,
                scope=event.consume_scope,
                amount=event.consume_units,
                idempotency_key=f"consume:{event.external_event_id}",
                occurred_at=event.occurred_at,
                received_at=event.received_at,
                decided_at=dec_ts,
                reason=f"order_checkout:{event.order_id or event.external_event_id}",
            )
            # Realize budget corresponding to consumed lot units
            grants_by_id = {g.grant_id: g for g in self.grants}
            for idx, entry in enumerate(consumed):
                grant = grants_by_id.get(entry.grant_id)
                cents = entry.amount * entry.cents_per_unit
                if grant and cents > 0 and grant.budget_committed_cents >= cents:
                    self.budget_ledger.realize(
                        pool_id=grant.budget_pool_id,
                        amount_cents=cents,
                        grant_id=grant.grant_id,
                        idempotency_key=f"bud_realize:{event.external_event_id}:{idx}",
                        occurred_at=event.occurred_at,
                        decided_at=dec_ts,
                        reason=f"entitlement_consumed:{entry.entry_id}",
                        from_committed=True,
                    )
                    grant.budget_committed_cents -= cents
                    grant.budget_realized_cents += cents
            rec = {
                "external_event_id": event.external_event_id,
                "event_type": event.event_type,
                "user_id": event.user_id,
                "occurred_at": event.occurred_at,
                "received_at": event.received_at,
                "decided_at": dec_ts,
                "outcome": "entitlement_consumed",
                "consumed_entries": [c.entry_id for c in consumed],
            }
            self.event_timelines.append(rec)
            return rec

        # Pass through tri-timestamp Attribution & Quarantine Gate
        ingest_res: IngestionResult = self.attribution_gate.ingest(
            event=event,
            campaign_versions=self.campaigns,
            decided_at=dec_ts,
        )

        # Always record CashSettlementFact when payment/refund webhook arrives (unless duplicate or invalid schema)
        cash_fact = None
        if (
            event.event_type in {"payment_settled", "refund_settled", "chargeback_settled"}
            and not ingest_res.duplicate
            and ingest_res.reason != "schema_invalid"
            and event.order_id
        ):
            cash_fact, _ = self.cash_store.ingest_fact(
                external_event_id=event.external_event_id,
                order_id=event.order_id,
                user_id=event.user_id,
                fact_type=event.event_type,
                gross_cents=event.gross_cents,
                fee_cents=event.fee_cents,
                occurred_at=event.occurred_at,
                received_at=event.received_at,
                settled_at=dec_ts,
                schema_version=event.schema_version,
                raw_payload=event.to_dict(),
            )

        # Refund / Chargeback -> Proportional Clawback Engine
        if cash_fact is not None and event.event_type in {"refund_settled", "chargeback_settled"}:
            clawbacks: list[ClawbackResult] = apply_proportional_clawback(
                refund_fact=cash_fact,
                cash_store=self.cash_store,
                entitlement_ledger=self.entitlement_ledger,
                budget_ledger=self.budget_ledger,
                grants=self.grants,
                diffs=self.attribution_gate.diffs,
                decided_at=dec_ts,
            )
            rec = {
                "external_event_id": event.external_event_id,
                "event_type": event.event_type,
                "user_id": event.user_id,
                "order_id": event.order_id,
                "occurred_at": event.occurred_at,
                "received_at": event.received_at,
                "decided_at": dec_ts,
                "lateness_seconds": ingest_res.tri_clock.lateness_seconds,
                "outcome": "clawback_processed",
                "clawbacks": [cb.to_dict() for cb in clawbacks],
            }
            self.event_timelines.append(rec)
            return rec

        # Quarantined or duplicate events stop before Value Plane
        if not ingest_res.accepted:
            self._log_ineligible(
                event=event,
                reason_code=ingest_res.reason,
                detail=(ingest_res.diff.summary if ingest_res.diff else ingest_res.reason),
                decided_at=dec_ts,
            )
            rec = {
                "external_event_id": event.external_event_id,
                "event_type": event.event_type,
                "user_id": event.user_id,
                "order_id": event.order_id,
                "campaign_id": event.campaign_id,
                "occurred_at": event.occurred_at,
                "received_at": event.received_at,
                "decided_at": dec_ts,
                "lateness_seconds": ingest_res.tri_clock.lateness_seconds,
                "outcome": f"quarantined:{ingest_res.reason}" if ingest_res.quarantined else ingest_res.reason,
                "diff_id": ingest_res.diff.diff_id if ingest_res.diff else None,
            }
            self.event_timelines.append(rec)
            return rec

        # Only settled payment facts qualify for reward issuance
        if event.event_type != "payment_settled" or cash_fact is None:
            rec = {
                "external_event_id": event.external_event_id,
                "event_type": event.event_type,
                "user_id": event.user_id,
                "occurred_at": event.occurred_at,
                "received_at": event.received_at,
                "decided_at": dec_ts,
                "lateness_seconds": ingest_res.tri_clock.lateness_seconds,
                "outcome": ingest_res.reason,
            }
            self.event_timelines.append(rec)
            return rec

        campaign = ingest_res.matched_campaign
        if campaign is None:
            self._log_ineligible(
                event=event,
                reason_code="no_active_campaign_at_occurred_at",
                detail=f"No active version for {event.campaign_id} at {event.occurred_at}",
                decided_at=dec_ts,
            )
            rec = {
                "external_event_id": event.external_event_id,
                "event_type": event.event_type,
                "user_id": event.user_id,
                "order_id": event.order_id,
                "occurred_at": event.occurred_at,
                "received_at": event.received_at,
                "decided_at": dec_ts,
                "outcome": "no_active_campaign",
            }
            self.event_timelines.append(rec)
            return rec

        # Control holdout cohort never receives promo grants (tracks counterfactual baseline)
        if event.cohort == "control":
            rec = {
                "external_event_id": event.external_event_id,
                "event_type": event.event_type,
                "user_id": event.user_id,
                "order_id": event.order_id,
                "campaign_id": campaign.campaign_id,
                "occurred_at": event.occurred_at,
                "received_at": event.received_at,
                "decided_at": dec_ts,
                "outcome": "control_holdout_conversion",
            }
            self.event_timelines.append(rec)
            return rec

        # Check campaign status / pool pause
        pool = self.budget_ledger.pools[campaign.budget_pool_id]
        if campaign.status == CampaignStatus.PAUSED or pool.auto_paused:
            self._log_ineligible(
                event=event,
                reason_code="campaign_budget_paused",
                detail=f"Pool {pool.pool_id} auto-paused at {format_cents(pool.available_cents)} available",
                decided_at=dec_ts,
            )
            rec = {
                "external_event_id": event.external_event_id,
                "event_type": event.event_type,
                "user_id": event.user_id,
                "order_id": event.order_id,
                "campaign_id": campaign.campaign_id,
                "occurred_at": event.occurred_at,
                "received_at": event.received_at,
                "decided_at": dec_ts,
                "outcome": "rejected:budget_paused",
            }
            self.event_timelines.append(rec)
            return rec

        # Minimum order threshold check
        if event.gross_cents < campaign.min_order_cents:
            self._log_ineligible(
                event=event,
                reason_code="below_min_order",
                detail=(
                    f"Order {format_cents(event.gross_cents)} below threshold "
                    f"{format_cents(campaign.min_order_cents)} for {campaign.rule_version}"
                ),
                decided_at=dec_ts,
            )
            rec = {
                "external_event_id": event.external_event_id,
                "event_type": event.event_type,
                "user_id": event.user_id,
                "order_id": event.order_id,
                "campaign_id": campaign.campaign_id,
                "occurred_at": event.occurred_at,
                "received_at": event.received_at,
                "decided_at": dec_ts,
                "outcome": "ineligible:below_min_order",
            }
            self.event_timelines.append(rec)
            return rec

        # Attribution requirement check for referral campaigns
        referrer_id = (
            ingest_res.binding.referrer_id if ingest_res.binding else event.referrer_id
        )
        if campaign.attribution_mode.value in {"invite_code", "tiered_referral"} and not referrer_id:
            self._log_ineligible(
                event=event,
                reason_code="missing_referral_binding",
                detail=f"Campaign {campaign.campaign_id} requires verified A->B referral binding",
                decided_at=dec_ts,
            )
            rec = {
                "external_event_id": event.external_event_id,
                "event_type": event.event_type,
                "user_id": event.user_id,
                "order_id": event.order_id,
                "campaign_id": campaign.campaign_id,
                "occurred_at": event.occurred_at,
                "received_at": event.received_at,
                "decided_at": dec_ts,
                "outcome": "ineligible:no_referral_binding",
            }
            self.event_timelines.append(rec)
            return rec

        # PriceSnapshot Commit & Exclusivity Group Check
        order_id = event.order_id or event.external_event_id
        try:
            commit_snap, _ = self.price_ledger.commit(
                order_id=order_id,
                user_id=event.user_id,
                gross_cents=event.gross_cents,
                campaign=campaign,
                occurred_at=event.occurred_at,
                decided_at=dec_ts,
            )
            self.price_ledger.advance_stage(
                order_id=order_id,
                campaign_id=campaign.campaign_id,
                target_stage=PriceStage.CHARGE,
                decided_at=dec_ts,
            )
            self.price_ledger.advance_stage(
                order_id=order_id,
                campaign_id=campaign.campaign_id,
                target_stage=PriceStage.SETTLE,
                decided_at=dec_ts,
            )
        except ExclusivityConflictError as exc:
            self._log_ineligible(
                event=event,
                reason_code="exclusivity_conflict",
                detail=str(exc),
                decided_at=dec_ts,
            )
            rec = {
                "external_event_id": event.external_event_id,
                "event_type": event.event_type,
                "user_id": event.user_id,
                "order_id": order_id,
                "campaign_id": campaign.campaign_id,
                "occurred_at": event.occurred_at,
                "received_at": event.received_at,
                "decided_at": dec_ts,
                "outcome": "rejected:exclusivity_conflict",
            }
            self.event_timelines.append(rec)
            return rec

        # Calculate units & exposed budget
        units, cents_per_unit = self._calculate_grant_units(
            event=event, campaign=campaign, referrer_id=referrer_id
        )
        exposed_cents = units * cents_per_unit
        if units <= 0:
            rec = {
                "external_event_id": event.external_event_id,
                "event_type": event.event_type,
                "user_id": event.user_id,
                "order_id": order_id,
                "campaign_id": campaign.campaign_id,
                "outcome": "ineligible:zero_reward",
            }
            self.event_timelines.append(rec)
            return rec

        # Explainable Risk Governance Chain
        risk: RiskAssessment = self.risk_engine.evaluate(
            event=event,
            campaign=campaign,
            exposed_budget_cents=exposed_cents,
            decided_at=dec_ts,
            referrer_id=referrer_id,
        )

        claim_key = f"grant:{campaign.campaign_id}:{event.user_id}:{cash_fact.fact_id}"
        if any(g.idempotency_key == claim_key for g in self.grants):
            existing_grant = next(g for g in self.grants if g.idempotency_key == claim_key)
            rec = {
                "external_event_id": event.external_event_id,
                "event_type": event.event_type,
                "user_id": event.user_id,
                "order_id": order_id,
                "campaign_id": campaign.campaign_id,
                "outcome": "idempotent_grant_reused",
                "grant_id": existing_grant.grant_id,
            }
            self.event_timelines.append(rec)
            return rec

        if risk.decision == RiskDecision.BLOCK:
            grant = GrantOrder(
                grant_id=f"gr_{len(self.grants) + 1:05d}",
                idempotency_key=claim_key,
                campaign_id=campaign.campaign_id,
                rule_version=campaign.rule_version,
                user_id=event.user_id,
                order_id=order_id,
                trigger_fact_id=cash_fact.fact_id,
                bucket=campaign.benefit_type,
                scope="global"
                if campaign.benefit_type != EntitlementBucket.SCOPED_COUPON
                else f"order:{order_id}",
                granted_units=0,
                cents_per_unit=cents_per_unit,
                budget_pool_id=campaign.budget_pool_id,
                budget_committed_cents=0,
                status=GrantStatus.VOIDED,
                risk_id=risk.risk_id,
                occurred_at=event.occurred_at,
                received_at=event.received_at,
                decided_at=dec_ts,
                cohort=event.cohort,
            )
            self.grants.append(grant)
            self._log_ineligible(
                event=event,
                reason_code="risk_blocked",
                detail=f"Blocked by {risk.rule_version} score={risk.risk_score}: {', '.join(risk.risk_reasons)}",
                decided_at=dec_ts,
            )
            rec = {
                "external_event_id": event.external_event_id,
                "event_type": event.event_type,
                "user_id": event.user_id,
                "order_id": order_id,
                "campaign_id": campaign.campaign_id,
                "occurred_at": event.occurred_at,
                "received_at": event.received_at,
                "decided_at": dec_ts,
                "risk_decision": risk.decision.value,
                "risk_score": risk.risk_score,
                "outcome": "blocked_by_risk_cash_kept",
                "grant_id": grant.grant_id,
            }
            self.event_timelines.append(rec)
            return rec

        # Atomic Budget Reservation
        grant_id = f"gr_{len(self.grants) + 1:05d}"
        try:
            self.budget_ledger.reserve(
                pool_id=campaign.budget_pool_id,
                amount_cents=exposed_cents,
                grant_id=grant_id,
                idempotency_key=f"bud_res:{claim_key}",
                occurred_at=event.occurred_at,
                decided_at=dec_ts,
                reason=f"grant_reserve:{campaign.campaign_id}:{campaign.rule_version}",
            )
        except BudgetExhaustedError as exc:
            campaign.status = CampaignStatus.PAUSED
            self._log_ineligible(
                event=event,
                reason_code="budget_exhausted",
                detail=str(exc),
                decided_at=dec_ts,
            )
            rec = {
                "external_event_id": event.external_event_id,
                "event_type": event.event_type,
                "user_id": event.user_id,
                "order_id": order_id,
                "campaign_id": campaign.campaign_id,
                "occurred_at": event.occurred_at,
                "received_at": event.received_at,
                "decided_at": dec_ts,
                "outcome": "auto_paused:budget_exhausted",
            }
            self.event_timelines.append(rec)
            return rec

        # Check if pool hit exact 0 after reserve -> mark campaign PAUSED cleanly
        if pool.auto_paused:
            campaign.status = CampaignStatus.PAUSED

        expires_at = format_iso(parse_iso(event.occurred_at) + timedelta(days=campaign.expiry_days))
        scope = (
            f"order:{order_id}"
            if campaign.benefit_type == EntitlementBucket.SCOPED_COUPON
            else "global"
        )
        lot, _, _ = self.entitlement_ledger.grant(
            user_id=event.user_id,
            bucket=campaign.benefit_type,
            scope=scope,
            amount=units,
            grant_id=grant_id,
            campaign_id=campaign.campaign_id,
            rule_version=campaign.rule_version,
            cents_per_unit=cents_per_unit,
            idempotency_key=f"ent_grant:{claim_key}",
            occurred_at=event.occurred_at,
            received_at=event.received_at,
            decided_at=dec_ts,
            expires_at=expires_at,
            reason=f"campaign_grant:{campaign.campaign_id}@{campaign.rule_version}:snap={commit_snap.snapshot_id}",
        )

        grant = GrantOrder(
            grant_id=grant_id,
            idempotency_key=claim_key,
            campaign_id=campaign.campaign_id,
            rule_version=campaign.rule_version,
            user_id=event.user_id,
            order_id=order_id,
            trigger_fact_id=cash_fact.fact_id,
            bucket=campaign.benefit_type,
            scope=scope,
            granted_units=units,
            cents_per_unit=cents_per_unit,
            budget_pool_id=campaign.budget_pool_id,
            budget_committed_cents=exposed_cents,
            status=GrantStatus.GRANTED,
            lot_id=lot.lot_id,
            risk_id=risk.risk_id,
            occurred_at=event.occurred_at,
            received_at=event.received_at,
            decided_at=dec_ts,
            cohort=event.cohort,
        )
        self.grants.append(grant)

        # If SCOPED_COUPON was applied immediately at checkout, consume & realize immediately
        if campaign.benefit_type == EntitlementBucket.SCOPED_COUPON:
            self.entitlement_ledger.consume(
                user_id=event.user_id,
                bucket=EntitlementBucket.SCOPED_COUPON,
                scope=scope,
                amount=units,
                idempotency_key=f"consume_coupon:{claim_key}",
                occurred_at=event.occurred_at,
                received_at=event.received_at,
                decided_at=dec_ts,
                reason=f"checkout_coupon_applied:{order_id}",
            )
            self.budget_ledger.realize(
                pool_id=campaign.budget_pool_id,
                amount_cents=exposed_cents,
                grant_id=grant_id,
                idempotency_key=f"bud_realize_coupon:{claim_key}",
                occurred_at=event.occurred_at,
                decided_at=dec_ts,
                reason=f"checkout_coupon_realized:{order_id}",
                from_committed=True,
            )
            grant.budget_committed_cents -= exposed_cents
            grant.budget_realized_cents += exposed_cents

        # If RiskDecision is REVIEW or FREEZE, immediately place an auditable freeze hold
        elif risk.decision in {RiskDecision.REVIEW, RiskDecision.FREEZE}:
            self.entitlement_ledger.freeze_lot(
                lot_id=lot.lot_id,
                amount=units,
                idempotency_key=f"risk_freeze_lot:{grant_id}",
                occurred_at=event.occurred_at,
                decided_at=dec_ts,
                reason=f"risk_{risk.decision.value}:{risk.risk_id}:score={risk.risk_score}",
            )
            self.budget_ledger.freeze(
                pool_id=campaign.budget_pool_id,
                amount_cents=exposed_cents,
                grant_id=grant_id,
                idempotency_key=f"risk_freeze_bud:{grant_id}",
                occurred_at=event.occurred_at,
                decided_at=dec_ts,
                reason=f"risk_{risk.decision.value}:{risk.risk_id}",
                from_committed=True,
            )
            grant.budget_committed_cents -= exposed_cents
            grant.status = GrantStatus.FROZEN

        rec = {
            "external_event_id": event.external_event_id,
            "event_type": event.event_type,
            "user_id": event.user_id,
            "order_id": order_id,
            "campaign_id": campaign.campaign_id,
            "rule_version": campaign.rule_version,
            "occurred_at": event.occurred_at,
            "received_at": event.received_at,
            "decided_at": dec_ts,
            "lateness_seconds": ingest_res.tri_clock.lateness_seconds,
            "risk_decision": risk.decision.value,
            "risk_score": risk.risk_score,
            "outcome": f"grant_{grant.status.value}",
            "grant_id": grant.grant_id,
            "granted_units": units,
        }
        self.event_timelines.append(rec)
        return rec

    def expire_lots(self, *, as_of: str) -> list[EntitlementEntry]:
        """Expire overdue FIFO lots and release their committed budget back to pool."""
        expired_entries = self.entitlement_ledger.expire_lots(as_of=as_of)
        grants_by_id = {g.grant_id: g for g in self.grants}
        for entry in expired_entries:
            grant = grants_by_id.get(entry.grant_id)
            cents = entry.amount * entry.cents_per_unit
            if grant and cents > 0 and grant.budget_committed_cents >= cents:
                self.budget_ledger.release_commit(
                    pool_id=grant.budget_pool_id,
                    amount_cents=cents,
                    grant_id=grant.grant_id,
                    idempotency_key=f"bud_expire_rel:{entry.entry_id}",
                    occurred_at=entry.occurred_at,
                    decided_at=as_of,
                    reason=f"lot_expired:{entry.lot_id}",
                )
                grant.budget_committed_cents -= cents
        return expired_entries

    def verify_reconciliation(self) -> ReconciliationReport:
        return verify_reconciliation(
            cash_store=self.cash_store,
            entitlement_ledger=self.entitlement_ledger,
            budget_ledger=self.budget_ledger,
            price_ledger=self.price_ledger,
            grants=self.grants,
            diffs=self.attribution_gate.diffs,
        )

    def trace_user_timeline(self, user_id: str) -> dict[str, Any]:
        """Diagnostic trace explaining every fact, attribution, risk decision, lot,
        entitlement movement, and reconciliation diff for `user_id`.
        """
        facts = [f.to_dict() for f in self.cash_store.facts if f.user_id == user_id]
        bindings = [b.to_dict() for b in self.attribution_gate.bindings.values() if b.user_id == user_id]
        risks = [r.to_dict() for r in self.risk_engine.assessments if r.user_id == user_id]
        user_grants = [g.to_dict() for g in self.grants if g.user_id == user_id]
        entries = [e.to_dict() for e in self.entitlement_ledger.entries if e.user_id == user_id]
        lots = [l.to_dict() for l in self.entitlement_ledger.lots.values() if l.user_id == user_id]
        diffs = [d.to_dict() for d in self.attribution_gate.diffs if d.user_id == user_id]
        ineligible = [i.to_dict() for i in self.ineligibility_log if i.user_id == user_id]
        summaries = {
            b.value: self.entitlement_ledger.account_summary(user_id, b)
            for b in EntitlementBucket
            if any(l["bucket"] == b.value for l in lots)
        }
        return {
            "user_id": user_id,
            "account_summaries": summaries,
            "cash_facts": facts,
            "attribution_bindings": bindings,
            "risk_assessments": risks,
            "grants": user_grants,
            "lots": lots,
            "entitlement_entries": entries,
            "reconciliation_diffs": diffs,
            "ineligibility_records": ineligible,
        }

    def export_snapshot(self, *, seed: int = 20261214, generated_at: str = "2026-12-14T08:00:00Z") -> dict[str, Any]:
        recon = self.verify_reconciliation()
        econ = compute_campaign_economics(
            campaigns=self.campaigns,
            cohort_metrics=self.cohort_metrics,
            budget_ledger=self.budget_ledger,
            price_ledger=self.price_ledger,
            grants=self.grants,
            risk_assessments=self.risk_engine.assessments,
            cash_store=self.cash_store,
        )
        return {
            "seed": seed,
            "generated_at": generated_at,
            "reconciliation": recon.to_dict(),
            "campaigns": [c.to_dict() for c in self.campaigns],
            "budget_pools": [p.to_dict() for p in self.budget_ledger.pools.values()],
            "cash_facts": [f.to_dict() for f in self.cash_store.facts],
            "entitlement_lots": [l.to_dict() for l in self.entitlement_ledger.lots.values()],
            "entitlement_entries": [e.to_dict() for e in self.entitlement_ledger.entries],
            "budget_entries": [b.to_dict() for b in self.budget_ledger.entries],
            "price_snapshots": [p.to_dict() for p in self.price_ledger.snapshots],
            "attribution_bindings": [b.to_dict() for b in self.attribution_gate.bindings.values()],
            "measurements": [m.to_dict() for m in self.attribution_gate.measurements],
            "risk_assessments": [r.to_dict() for r in self.risk_engine.assessments],
            "grants": [g.to_dict() for g in self.grants],
            "diffs": [d.to_dict() for d in self.attribution_gate.diffs],
            "ineligibility_log": [i.to_dict() for i in self.ineligibility_log],
            "proposals": [p.to_dict() for p in self.proposals],
            "event_timelines": self.event_timelines,
            "economics": econ,
        }
