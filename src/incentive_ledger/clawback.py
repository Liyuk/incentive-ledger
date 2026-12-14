from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP
from typing import Any

from .ledgers import BudgetLedger, CashFactStore, EntitlementLedger
from .models import (
    CashSettlementFact,
    DiffStatus,
    DiffType,
    GrantOrder,
    GrantStatus,
    ReconciliationDiff,
    format_cents,
)


@dataclass(frozen=True)
class ClawbackResult:
    grant_id: str
    order_id: str
    refund_fact_id: str
    refund_ratio: str
    target_clawback_units: int
    delta_clawback_units: int
    recovered_units: int
    deficit_units: int
    recovered_cents: int
    deficit_cents: int
    new_grant_status: GrantStatus
    diff: ReconciliationDiff | None

    def to_dict(self) -> dict[str, Any]:
        return {
            "grant_id": self.grant_id,
            "order_id": self.order_id,
            "refund_fact_id": self.refund_fact_id,
            "refund_ratio": self.refund_ratio,
            "target_clawback_units": self.target_clawback_units,
            "delta_clawback_units": self.delta_clawback_units,
            "recovered_units": self.recovered_units,
            "deficit_units": self.deficit_units,
            "recovered_cents": self.recovered_cents,
            "deficit_cents": self.deficit_cents,
            "new_grant_status": self.new_grant_status.value,
            "diff": self.diff.to_dict() if self.diff else None,
        }


def apply_proportional_clawback(
    *,
    refund_fact: CashSettlementFact,
    cash_store: CashFactStore,
    entitlement_ledger: EntitlementLedger,
    budget_ledger: BudgetLedger,
    grants: list[GrantOrder],
    diffs: list[ReconciliationDiff],
    decided_at: str,
) -> list[ClawbackResult]:
    """Execute proportional partial/full refund clawbacks without mutating original GRANT entries.

    Order of operations per linked grant:
      1. Compute cumulative refund ratio in Decimal (`refunded / original_gross`, clamped to [0, 1]).
      2. Freeze unspent available balance first, then append negative `REVERSE` entries.
      3. Return recovered budget commitment/frozen amount back to `BudgetLedger`.
      4. If user already consumed part of the reward (`recovered < delta_owed`), raise a typed
         `clawback_deficit` `ReconciliationDiff` while keeping ledger drift at $0.00.
    """
    if refund_fact.fact_type not in {"refund_settled", "chargeback_settled"}:
        return []

    original_gross = cash_store.order_payment_gross_cents(refund_fact.order_id)
    if original_gross <= 0:
        return []
    cum_refunded = cash_store.order_refunded_gross_cents(refund_fact.order_id)
    ratio = min(Decimal("1"), Decimal(cum_refunded) / Decimal(original_gross))

    results: list[ClawbackResult] = []
    matching_grants = [
        g
        for g in grants
        if g.order_id == refund_fact.order_id
        and g.status
        in {
            GrantStatus.RESERVED,
            GrantStatus.GRANTED,
            GrantStatus.FROZEN,
            GrantStatus.PARTIALLY_CLAWED_BACK,
        }
    ]

    for grant in matching_grants:
        target_total = int(
            (Decimal(grant.granted_units) * ratio).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
        )
        already_accounted = grant.clawed_back_units + grant.clawback_deficit_units
        delta_owed = max(0, target_total - already_accounted)
        if delta_owed == 0:
            continue

        recovered = 0
        diff_item: ReconciliationDiff | None = None

        if grant.lot_id and grant.lot_id in entitlement_ledger.lots:
            lot = entitlement_ledger.lots[grant.lot_id]
            # 1. Reverse any already-frozen units first
            take_from_frozen = min(delta_owed, lot.frozen_amount)
            if take_from_frozen > 0:
                entitlement_ledger.reverse_lot(
                    lot_id=lot.lot_id,
                    amount=take_from_frozen,
                    idempotency_key=f"clawback_rev_frz:{refund_fact.fact_id}:{grant.grant_id}",
                    occurred_at=refund_fact.occurred_at,
                    decided_at=decided_at,
                    reason=f"proportional_clawback_frozen:{refund_fact.fact_id}",
                    from_frozen_first=True,
                )
                rev_cents = take_from_frozen * grant.cents_per_unit
                if rev_cents > 0:
                    budget_ledger.release_frozen(
                        pool_id=grant.budget_pool_id,
                        amount_cents=rev_cents,
                        grant_id=grant.grant_id,
                        idempotency_key=f"bud_rel_frz:{refund_fact.fact_id}:{grant.grant_id}",
                        occurred_at=refund_fact.occurred_at,
                        decided_at=decided_at,
                        reason=f"clawback_release_frozen:{refund_fact.fact_id}",
                    )
                recovered += take_from_frozen

            # 2. Freeze unspent available units, then append negative REVERSE entry
            still_needed = delta_owed - recovered
            take_from_avail = min(still_needed, lot.available_amount)
            if take_from_avail > 0:
                entitlement_ledger.freeze_lot(
                    lot_id=lot.lot_id,
                    amount=take_from_avail,
                    idempotency_key=f"clawback_frz_avail:{refund_fact.fact_id}:{grant.grant_id}",
                    occurred_at=refund_fact.occurred_at,
                    decided_at=decided_at,
                    reason=f"freeze_before_clawback:{refund_fact.fact_id}",
                )
                entitlement_ledger.reverse_lot(
                    lot_id=lot.lot_id,
                    amount=take_from_avail,
                    idempotency_key=f"clawback_rev_avail:{refund_fact.fact_id}:{grant.grant_id}",
                    occurred_at=refund_fact.occurred_at,
                    decided_at=decided_at,
                    reason=f"proportional_clawback_unspent:{refund_fact.fact_id}",
                    from_frozen_first=True,
                )
                avail_cents = take_from_avail * grant.cents_per_unit
                if avail_cents > 0 and grant.budget_committed_cents >= avail_cents:
                    budget_ledger.release_commit(
                        pool_id=grant.budget_pool_id,
                        amount_cents=avail_cents,
                        grant_id=grant.grant_id,
                        idempotency_key=f"bud_rel_commit:{refund_fact.fact_id}:{grant.grant_id}",
                        occurred_at=refund_fact.occurred_at,
                        decided_at=decided_at,
                        reason=f"clawback_return_unspent_commit:{refund_fact.fact_id}",
                    )
                    grant.budget_committed_cents -= avail_cents
                recovered += take_from_avail

        deficit = delta_owed - recovered
        grant.clawed_back_units += recovered
        grant.clawback_deficit_units += deficit

        if grant.clawed_back_units >= grant.granted_units:
            grant.status = GrantStatus.CLAWED_BACK
        elif recovered > 0 or deficit > 0:
            grant.status = GrantStatus.PARTIALLY_CLAWED_BACK

        deficit_cents = deficit * grant.cents_per_unit
        if deficit > 0:
            existing_diff = next(
                (
                    d
                    for d in diffs
                    if d.diff_type == DiffType.CLAWBACK_DEFICIT and d.entity_id == grant.grant_id
                ),
                None,
            )
            if existing_diff is None:
                diff_item = ReconciliationDiff(
                    diff_id=f"diff_{len(diffs) + 1:05d}",
                    diff_type=DiffType.CLAWBACK_DEFICIT,
                    status=DiffStatus.OPEN,
                    amount_cents=grant.clawback_deficit_cents,
                    points_deficit=grant.clawback_deficit_units,
                    entity_id=grant.grant_id,
                    user_id=grant.user_id,
                    order_id=grant.order_id,
                    campaign_id=grant.campaign_id,
                    created_at=decided_at,
                    summary=(
                        f"Partial refund ({float(ratio) * 100:.0f}%) owed {delta_owed} units; "
                        f"reversed {recovered} unspent units, leaving {deficit} units "
                        f"({format_cents(deficit_cents)}) clawback deficit from prior consumption"
                    ),
                    evidence={
                        "grant_id": grant.grant_id,
                        "lot_id": grant.lot_id,
                        "refund_fact_id": refund_fact.fact_id,
                        "refund_ratio": f"{ratio:.4f}",
                        "granted_units": grant.granted_units,
                        "already_consumed_units": (
                            entitlement_ledger.lots[grant.lot_id].used_amount
                            if grant.lot_id and grant.lot_id in entitlement_ledger.lots
                            else 0
                        ),
                        "recovered_units": recovered,
                        "deficit_units": deficit,
                    },
                )
                diffs.append(diff_item)
            else:
                existing_diff.amount_cents = grant.clawback_deficit_cents
                existing_diff.points_deficit = grant.clawback_deficit_units
                diff_item = existing_diff

        results.append(
            ClawbackResult(
                grant_id=grant.grant_id,
                order_id=grant.order_id,
                refund_fact_id=refund_fact.fact_id,
                refund_ratio=f"{ratio:.4f}",
                target_clawback_units=target_total,
                delta_clawback_units=delta_owed,
                recovered_units=recovered,
                deficit_units=deficit,
                recovered_cents=recovered * grant.cents_per_unit,
                deficit_cents=deficit_cents,
                new_grant_status=grant.status,
                diff=diff_item,
            )
        )

    return results
