from __future__ import annotations

from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from enum import Enum
from typing import Any


class LedgerError(Exception):
    """Base error for incentive-ledger invariants and boundary violations."""


class LedgerBoundaryViolationError(LedgerError):
    """Raised when probabilistic measurements or invalid actors attempt to mutate S-grade ledgers."""


class BudgetExhaustedError(LedgerError):
    """Raised when an atomic budget reservation hits pool capacity and triggers auto-pause."""


class ExclusivityConflictError(LedgerError):
    """Raised when two campaigns in the same exclusivity group try to stack on an order."""


class InvalidStateTransitionError(LedgerError):
    """Raised on illegal state machine transitions."""


class NumberCategory(str, Enum):
    FACT = "fact"
    DECISION = "decision"
    MEASUREMENT = "measurement"


class CampaignStatus(str, Enum):
    DRAFT = "draft"
    SCHEDULED = "scheduled"
    RUNNING = "running"
    PAUSED = "paused"
    ENDED = "ended"


class AttributionMode(str, Enum):
    LAST_CLICK = "last_click"
    INVITE_CODE = "invite_code"
    TIERED_REFERRAL = "tiered_referral"
    DIRECT_ORDER = "direct_order"


class EntitlementBucket(str, Enum):
    POINTS = "points"
    CASHBACK_CENTS = "cashback_cents"
    SCOPED_COUPON = "scoped_coupon"
    QUOTA_ALLOWANCE = "quota_allowance"
    SERVICE_TERM = "service_term"


class EntitlementEntryType(str, Enum):
    GRANT = "GRANT"
    ADJUST = "ADJUST"
    CONSUME = "CONSUME"
    EXPIRE = "EXPIRE"
    FREEZE = "FREEZE"
    UNFREEZE = "UNFREEZE"
    REVERSE = "REVERSE"


class BudgetEntryType(str, Enum):
    ALLOCATE = "ALLOCATE"
    RESERVE = "RESERVE"
    REALIZE = "REALIZE"
    RELEASE_COMMIT = "RELEASE_COMMIT"
    FREEZE = "FREEZE"
    UNFREEZE = "UNFREEZE"
    RELEASE_FROZEN = "RELEASE_FROZEN"
    RETURN = "RETURN"


class PriceStage(str, Enum):
    QUOTE = "QUOTE"
    COMMIT = "COMMIT"
    CHARGE = "CHARGE"
    SETTLE = "SETTLE"


class RiskDecision(str, Enum):
    ALLOW = "allow"
    REVIEW = "review"
    BLOCK = "block"
    FREEZE = "freeze"


class GrantStatus(str, Enum):
    ELIGIBLE = "eligible"
    RESERVED = "reserved"
    PENDING_SETTLEMENT = "pending_settlement"
    GRANTED = "granted"
    FROZEN = "frozen"
    PARTIALLY_CLAWED_BACK = "partially_clawed_back"
    CLAWED_BACK = "clawed_back"
    VOIDED = "voided"


class DiffType(str, Enum):
    DUPLICATE_EVENT = "duplicate_event"
    WINDOW_LATE = "window_late"
    REATTRIBUTION_CONFLICT = "reattribution_conflict"
    AMOUNT_MISMATCH = "amount_mismatch"
    STATE_MISMATCH = "state_mismatch"
    CLAWBACK_DEFICIT = "clawback_deficit"
    INTERNAL_MISSING = "internal_missing"
    EXTERNAL_MISSING = "external_missing"
    SCHEMA_INVALID = "schema_invalid"


class DiffStatus(str, Enum):
    OPEN = "open"
    INVESTIGATING = "investigating"
    ADJUSTED = "adjusted"
    DISMISSED = "dismissed"


class ProposalStatus(str, Enum):
    PENDING_APPROVAL = "PENDING_APPROVAL"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"


def require_int_minor(value: Any, field_name: str = "amount") -> int:
    """Enforce strict integer minor units (rejects floats and bools)."""
    if isinstance(value, bool) or not isinstance(value, int):
        raise TypeError(
            f"{field_name} must be an exact integer in minor units (got {type(value).__name__})"
        )
    return value


def to_cents(amount: int | str | Decimal) -> int:
    """Convert an exact dollar string/Decimal (or integer cents) into integer cents. Rejects float."""
    if isinstance(amount, float):
        raise TypeError("float inputs are forbidden in ledger arithmetic; pass Decimal, str, or int cents")
    if isinstance(amount, int) and not isinstance(amount, bool):
        return amount
    if isinstance(amount, (str, Decimal)):
        dec = Decimal(str(amount)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        return int(dec * 100)
    raise TypeError(f"Unsupported amount type: {type(amount).__name__}")


def format_cents(cents: int) -> str:
    require_int_minor(cents, "cents")
    sign = "-" if cents < 0 else ""
    abs_cents = abs(cents)
    return f"{sign}${abs_cents // 100:,}.{abs_cents % 100:02d}"


def parse_iso(ts: str) -> datetime:
    if not isinstance(ts, str) or not ts:
        raise ValueError(f"Invalid ISO-8601 timestamp: {ts!r}")
    normalized = ts.replace("Z", "+00:00")
    dt = datetime.fromisoformat(normalized)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def format_iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def lateness_seconds(occurred_at: str, received_at: str) -> int:
    return int((parse_iso(received_at) - parse_iso(occurred_at)).total_seconds())


@dataclass(frozen=True)
class TriClockRecord:
    occurred_at: str
    received_at: str
    decided_at: str
    lateness_seconds: int

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class CampaignVersion:
    campaign_id: str
    rule_version: str
    name: str
    effective_from: str
    effective_until: str
    status: CampaignStatus
    exclusivity_group: str
    attribution_mode: AttributionMode
    benefit_type: EntitlementBucket
    budget_pool_id: str
    reward_amount: int  # cents for cashback/coupon, units for points/quota
    cents_per_unit: int = 1  # monetary liability per entitlement unit
    min_order_cents: int = 0
    per_order_cap_cents: int = 100_000
    discount_bps: int = 0  # basis points of gross order for coupon/discount pricing
    expiry_days: int = 30
    max_ingestion_delay_seconds: int = 72 * 3600
    lookback_window_seconds: int = 7 * 24 * 3600
    cohort_treatment_share_bps: int = 8000
    tier_thresholds: dict[str, int] = field(default_factory=dict)

    def is_active_at(self, occurred_at: str) -> bool:
        t = parse_iso(occurred_at)
        return parse_iso(self.effective_from) <= t < parse_iso(self.effective_until)

    def to_dict(self) -> dict[str, Any]:
        d = asdict(self)
        d["status"] = self.status.value
        d["attribution_mode"] = self.attribution_mode.value
        d["benefit_type"] = self.benefit_type.value
        return d


@dataclass(frozen=True)
class InboundEvent:
    external_event_id: str
    event_type: str  # touch | signup | payment_settled | refund_settled | chargeback_settled | consume_entitlement | reattribution_claim
    user_id: str
    occurred_at: str
    received_at: str
    schema_version: str
    order_id: str | None = None
    campaign_id: str | None = None
    gross_cents: int = 0
    fee_cents: int = 0
    channel: str = "direct"
    cohort: str = "treatment"
    referrer_id: str | None = None
    invite_code: str | None = None
    device_id: str | None = None
    ip_subnet: str | None = None
    payment_fingerprint: str | None = None
    consume_units: int = 0
    consume_bucket: str | None = None
    consume_scope: str = "global"
    target_order_id: str | None = None
    metadata: dict[str, Any] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass(frozen=True)
class CashSettlementFact:
    fact_id: str
    external_event_id: str
    order_id: str
    user_id: str
    fact_type: str  # payment_settled | refund_settled | chargeback_settled
    gross_cents: int
    fee_cents: int
    net_cash_cents: int
    currency: str
    occurred_at: str
    received_at: str
    settled_at: str
    schema_version: str
    payload_hash: str
    number_category: NumberCategory = NumberCategory.FACT

    def to_dict(self) -> dict[str, Any]:
        d = asdict(self)
        d["number_category"] = self.number_category.value
        return d


@dataclass
class EntitlementLot:
    lot_id: str
    user_id: str
    bucket: EntitlementBucket
    scope: str
    grant_id: str
    campaign_id: str
    rule_version: str
    cents_per_unit: int
    granted_amount: int
    adjusted_amount: int = 0
    used_amount: int = 0
    expired_amount: int = 0
    frozen_amount: int = 0
    reversed_amount: int = 0
    occurred_at: str = ""
    decided_at: str = ""
    expires_at: str | None = None

    @property
    def available_amount(self) -> int:
        return (
            self.granted_amount
            + self.adjusted_amount
            - self.used_amount
            - self.expired_amount
            - self.frozen_amount
            - self.reversed_amount
        )

    def to_dict(self) -> dict[str, Any]:
        d = asdict(self)
        d["bucket"] = self.bucket.value
        d["available_amount"] = self.available_amount
        return d


@dataclass(frozen=True)
class EntitlementEntry:
    entry_id: str
    user_id: str
    bucket: EntitlementBucket
    scope: str
    entry_type: EntitlementEntryType
    amount: int  # positive magnitude except ADJUST which can be +/-
    lot_id: str
    grant_id: str
    campaign_id: str
    rule_version: str
    cents_per_unit: int
    idempotency_key: str
    occurred_at: str
    received_at: str
    decided_at: str
    expires_at: str | None
    reason: str
    approver_id: str | None = None
    number_category: NumberCategory = NumberCategory.FACT

    def to_dict(self) -> dict[str, Any]:
        d = asdict(self)
        d["bucket"] = self.bucket.value
        d["entry_type"] = self.entry_type.value
        d["number_category"] = self.number_category.value
        return d


@dataclass
class BudgetPool:
    pool_id: str
    campaign_id: str
    owner: str
    allocated_cents: int = 0
    committed_outstanding_cents: int = 0
    spent_realized_cents: int = 0
    frozen_cents: int = 0
    returned_cents: int = 0
    auto_paused: bool = False

    @property
    def available_cents(self) -> int:
        return (
            self.allocated_cents
            - self.committed_outstanding_cents
            - self.spent_realized_cents
            - self.frozen_cents
            + self.returned_cents
        )

    @property
    def net_utilized_cents(self) -> int:
        return (
            self.committed_outstanding_cents
            + self.spent_realized_cents
            + self.frozen_cents
            - self.returned_cents
        )

    def to_dict(self) -> dict[str, Any]:
        d = asdict(self)
        d["available_cents"] = self.available_cents
        d["net_utilized_cents"] = self.net_utilized_cents
        return d


@dataclass(frozen=True)
class BudgetEntry:
    entry_id: str
    pool_id: str
    campaign_id: str
    entry_type: BudgetEntryType
    amount_cents: int
    grant_id: str | None
    idempotency_key: str
    occurred_at: str
    decided_at: str
    reason: str
    from_committed: bool = True
    number_category: NumberCategory = NumberCategory.FACT

    def to_dict(self) -> dict[str, Any]:
        d = asdict(self)
        d["entry_type"] = self.entry_type.value
        d["number_category"] = self.number_category.value
        return d


@dataclass(frozen=True)
class PriceSnapshot:
    snapshot_id: str
    order_id: str
    user_id: str
    stage: PriceStage
    campaign_id: str
    rule_version: str
    exclusivity_group: str
    gross_cents: int
    discount_cents: int
    subsidy_cents: int
    net_cents: int
    cap_cents: int
    parent_snapshot_id: str | None
    occurred_at: str
    decided_at: str
    number_category: NumberCategory = NumberCategory.DECISION

    def to_dict(self) -> dict[str, Any]:
        d = asdict(self)
        d["stage"] = self.stage.value
        d["number_category"] = self.number_category.value
        return d


@dataclass(frozen=True)
class AttributionBinding:
    binding_id: str
    user_id: str
    referrer_id: str | None
    campaign_id: str
    rule_version: str
    plugin_name: str
    channel: str
    invite_code: str | None
    occurred_at: str
    received_at: str
    decided_at: str
    immutable: bool = True
    number_category: NumberCategory = NumberCategory.DECISION

    def to_dict(self) -> dict[str, Any]:
        d = asdict(self)
        d["number_category"] = self.number_category.value
        return d


@dataclass(frozen=True)
class MeasurementAttribution:
    measurement_id: str
    order_id: str
    user_id: str
    channel_weights: dict[str, str]  # Decimal serialized as exact string, e.g. "0.60"
    model_version: str
    computed_at: str
    number_category: NumberCategory = NumberCategory.MEASUREMENT

    def to_dict(self) -> dict[str, Any]:
        d = asdict(self)
        d["number_category"] = self.number_category.value
        return d


@dataclass(frozen=True)
class RiskAssessment:
    risk_id: str
    user_id: str
    order_id: str | None
    campaign_id: str
    risk_score: int
    risk_reasons: list[str]
    rule_version: str
    decision: RiskDecision
    action_expiry: str | None
    exposed_budget_cents: int
    lost_customer_value_cents: int
    abuse_probability_bps: int
    false_positive_probability_bps: int
    expected_risk_cost_cents: int
    decided_at: str
    number_category: NumberCategory = NumberCategory.DECISION

    def to_dict(self) -> dict[str, Any]:
        d = asdict(self)
        d["decision"] = self.decision.value
        d["number_category"] = self.number_category.value
        return d


@dataclass
class GrantOrder:
    grant_id: str
    idempotency_key: str
    campaign_id: str
    rule_version: str
    user_id: str
    order_id: str
    trigger_fact_id: str
    bucket: EntitlementBucket
    scope: str
    granted_units: int
    cents_per_unit: int
    budget_pool_id: str
    budget_committed_cents: int
    budget_realized_cents: int = 0
    budget_returned_cents: int = 0
    clawed_back_units: int = 0
    clawback_deficit_units: int = 0
    status: GrantStatus = GrantStatus.ELIGIBLE
    lot_id: str | None = None
    risk_id: str | None = None
    occurred_at: str = ""
    received_at: str = ""
    decided_at: str = ""
    cohort: str = "treatment"

    @property
    def granted_cents(self) -> int:
        return self.granted_units * self.cents_per_unit

    @property
    def clawed_back_cents(self) -> int:
        return self.clawed_back_units * self.cents_per_unit

    @property
    def clawback_deficit_cents(self) -> int:
        return self.clawback_deficit_units * self.cents_per_unit

    def to_dict(self) -> dict[str, Any]:
        d = asdict(self)
        d["bucket"] = self.bucket.value
        d["status"] = self.status.value
        d["granted_cents"] = self.granted_cents
        d["clawed_back_cents"] = self.clawed_back_cents
        d["clawback_deficit_cents"] = self.clawback_deficit_cents
        return d


@dataclass
class ReconciliationDiff:
    diff_id: str
    diff_type: DiffType
    status: DiffStatus
    amount_cents: int
    points_deficit: int
    entity_id: str
    user_id: str | None
    order_id: str | None
    campaign_id: str | None
    created_at: str
    summary: str
    evidence: dict[str, Any] = field(default_factory=dict)
    resolution_note: str | None = None
    resolved_by: str | None = None
    resolved_at: str | None = None

    def to_dict(self) -> dict[str, Any]:
        d = asdict(self)
        d["diff_type"] = self.diff_type.value
        d["status"] = self.status.value
        return d


@dataclass
class ProposalRecord:
    proposal_id: str
    tool_name: str
    proposer_id: str
    target_entity_id: str
    payload: dict[str, Any]
    reason: str
    created_at: str
    status: ProposalStatus = ProposalStatus.PENDING_APPROVAL
    approver_id: str | None = None
    approval_note: str | None = None
    decided_at: str | None = None

    def to_dict(self) -> dict[str, Any]:
        d = asdict(self)
        d["status"] = self.status.value
        return d
