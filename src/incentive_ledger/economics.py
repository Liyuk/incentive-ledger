from __future__ import annotations

from dataclasses import dataclass
from decimal import Decimal, ROUND_HALF_UP
from typing import Any

from .ledgers import BudgetLedger, CashFactStore, PriceSnapshotLedger
from .models import (
    CampaignVersion,
    GrantOrder,
    GrantStatus,
    PriceStage,
    RiskAssessment,
    RiskDecision,
)


@dataclass(frozen=True)
class CampaignEconomics:
    campaign_id: str
    campaign_name: str
    exposed_treatment: int
    engaged_treatment: int
    eligible_treatment: int
    granted_count: int
    redeemed_count: int
    retained_count: int
    exposed_control: int
    eligible_control: int
    converted_control: int
    conversion_treatment_bps: int
    conversion_control_bps: int
    incremental_lift_bps: int
    contribution_margin_per_conversion_cents: int
    realized_subsidy_cents: int
    committed_subsidy_cents: int
    channel_cost_cents: int
    fraud_and_ops_cost_cents: int
    incremental_gross_value_cents: int
    incremental_profit_cents: int
    roi_bps: int

    def to_dict(self) -> dict[str, Any]:
        return {
            "campaign_id": self.campaign_id,
            "campaign_name": self.campaign_name,
            "funnel": {
                "exposed": self.exposed_treatment,
                "engaged": self.engaged_treatment,
                "eligible": self.eligible_treatment,
                "granted": self.granted_count,
                "redeemed": self.redeemed_count,
                "retained": self.retained_count,
            },
            "control": {
                "exposed": self.exposed_control,
                "eligible": self.eligible_control,
                "converted": self.converted_control,
            },
            "conversion_treatment_bps": self.conversion_treatment_bps,
            "conversion_control_bps": self.conversion_control_bps,
            "incremental_lift_bps": self.incremental_lift_bps,
            "contribution_margin_per_conversion_cents": self.contribution_margin_per_conversion_cents,
            "realized_subsidy_cents": self.realized_subsidy_cents,
            "committed_subsidy_cents": self.committed_subsidy_cents,
            "channel_cost_cents": self.channel_cost_cents,
            "fraud_and_ops_cost_cents": self.fraud_and_ops_cost_cents,
            "incremental_gross_value_cents": self.incremental_gross_value_cents,
            "incremental_profit_cents": self.incremental_profit_cents,
            "roi_bps": self.roi_bps,
        }


def compute_campaign_economics(
    *,
    campaigns: list[CampaignVersion],
    cohort_metrics: dict[str, dict[str, int]],
    budget_ledger: BudgetLedger,
    price_ledger: PriceSnapshotLedger,
    grants: list[GrantOrder],
    risk_assessments: list[RiskAssessment],
    cash_store: CashFactStore,
) -> dict[str, Any]:
    """Compute treatment - control incremental P&L across all campaigns."""
    seen_campaigns: dict[str, CampaignVersion] = {}
    for c in campaigns:
        seen_campaigns[c.campaign_id] = c

    per_campaign: list[CampaignEconomics] = []
    for cid, camp in seen_campaigns.items():
        cm = cohort_metrics.get(cid, {})
        exp_t = cm.get("exposed_treatment", 0)
        eng_t = cm.get("engaged_treatment", 0)
        elig_t = cm.get("eligible_treatment", 0)
        ret_t = cm.get("retained_treatment", 0)
        exp_c = cm.get("exposed_control", 0)
        elig_c = cm.get("eligible_control", 0)
        conv_c = cm.get("converted_control", 0)
        conv_t = cm.get("converted_treatment", 0)
        margin_cents = cm.get("contribution_margin_per_conversion_cents", 3500)
        channel_cost_cents = cm.get("channel_cost_cents", 0)
        ops_cost_cents = cm.get("ops_cost_cents", 0)

        camp_grants = [g for g in grants if g.campaign_id == cid]
        granted_count = sum(
            1
            for g in camp_grants
            if g.status
            in {
                GrantStatus.RESERVED,
                GrantStatus.GRANTED,
                GrantStatus.PARTIALLY_CLAWED_BACK,
                GrantStatus.CLAWED_BACK,
                GrantStatus.FROZEN,
            }
        )
        redeemed_count = sum(1 for g in camp_grants if g.budget_realized_cents > 0)
        # Add instant checkout price-snapshot redemptions
        settled_snaps = [
            s
            for s in price_ledger.snapshots
            if s.campaign_id == cid and s.stage == PriceStage.SETTLE and s.discount_cents > 0
        ]
        redeemed_count = max(redeemed_count, len(settled_snaps))

        pool = budget_ledger.pools.get(camp.budget_pool_id)
        realized_subsidy = (pool.spent_realized_cents - pool.returned_cents) if pool else 0
        committed_subsidy = pool.committed_outstanding_cents if pool else 0

        # Fraud loss includes clawback deficits + expected residual risk cost on allowed/reviewed grants
        clawback_deficits = sum(g.clawback_deficit_cents for g in camp_grants)
        blocked_or_frozen_saved = sum(
            r.exposed_budget_cents
            for r in risk_assessments
            if r.campaign_id == cid and r.decision in {RiskDecision.BLOCK, RiskDecision.FREEZE}
        )
        residual_risk_cost = sum(
            r.expected_risk_cost_cents
            for r in risk_assessments
            if r.campaign_id == cid and r.decision == RiskDecision.ALLOW
        )
        fraud_and_ops = ops_cost_cents + clawback_deficits + (residual_risk_cost // 4)

        conv_t_bps = int(
            (Decimal(conv_t * 10_000) / Decimal(max(1, elig_t))).quantize(
                Decimal("1"), rounding=ROUND_HALF_UP
            )
        )
        conv_c_bps = int(
            (Decimal(conv_c * 10_000) / Decimal(max(1, elig_c))).quantize(
                Decimal("1"), rounding=ROUND_HALF_UP
            )
        )
        lift_bps = conv_t_bps - conv_c_bps
        inc_value_cents = int(
            (
                Decimal(elig_t)
                * (Decimal(lift_bps) / Decimal(10_000))
                * Decimal(margin_cents)
            ).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
        )
        inc_profit = inc_value_cents - realized_subsidy - channel_cost_cents - fraud_and_ops
        total_spend = realized_subsidy + channel_cost_cents + fraud_and_ops
        roi_bps = (
            int((Decimal(inc_profit * 10_000) / Decimal(total_spend)).quantize(Decimal("1")))
            if total_spend > 0
            else 0
        )

        per_campaign.append(
            CampaignEconomics(
                campaign_id=cid,
                campaign_name=camp.name,
                exposed_treatment=exp_t,
                engaged_treatment=eng_t,
                eligible_treatment=elig_t,
                granted_count=max(granted_count, cm.get("granted_override", 0)),
                redeemed_count=max(redeemed_count, cm.get("redeemed_override", 0)),
                retained_count=ret_t,
                exposed_control=exp_c,
                eligible_control=elig_c,
                converted_control=conv_c,
                conversion_treatment_bps=conv_t_bps,
                conversion_control_bps=conv_c_bps,
                incremental_lift_bps=lift_bps,
                contribution_margin_per_conversion_cents=margin_cents,
                realized_subsidy_cents=realized_subsidy,
                committed_subsidy_cents=committed_subsidy,
                channel_cost_cents=channel_cost_cents,
                fraud_and_ops_cost_cents=fraud_and_ops,
                incremental_gross_value_cents=inc_value_cents,
                incremental_profit_cents=inc_profit,
                roi_bps=roi_bps,
            )
        )

    total_profit = sum(c.incremental_profit_cents for c in per_campaign)
    total_realized_subsidy = sum(c.realized_subsidy_cents for c in per_campaign)
    total_committed = sum(c.committed_subsidy_cents for c in per_campaign)
    total_fraud_prevented = sum(
        r.exposed_budget_cents
        for r in risk_assessments
        if r.decision in {RiskDecision.BLOCK, RiskDecision.FREEZE}
    )

    return {
        "campaigns": [c.to_dict() for c in per_campaign],
        "totals": {
            "gross_settled_cents": cash_store.total_gross_settled_cents(),
            "gross_refunded_cents": cash_store.total_refunded_gross_cents(),
            "incremental_profit_cents": total_profit,
            "realized_subsidy_cents": total_realized_subsidy,
            "committed_liability_cents": total_committed,
            "fraud_prevented_cents": total_fraud_prevented,
            "total_expected_risk_cost_cents": sum(r.expected_risk_cost_cents for r in risk_assessments),
        },
        "optimizer_default": optimize_budget_allocation(
            total_budget_cents=2_000_000,
            max_risk_exposure_bps=2500,
        ),
    }


def optimize_budget_allocation(
    *,
    total_budget_cents: int,
    max_risk_exposure_bps: int = 2500,
    step_cents: int = 50_000,
) -> dict[str, Any]:
    """Diminishing-returns constrained budget optimizer:
    maximize sum(incremental_profit_i(b_i)) subject to sum(b_i) <= total_budget, b_i >= 0,
    and campaign risk_exposure_i(b_i) <= risk_limit_i.
    """
    profiles = [
        {
            "campaign_id": "CMP-REFERRAL-CASHBACK",
            "name": "Invite-a-Friend $25 Cashback",
            "initial_marginal_bps": 16_800,
            "decay_per_step_bps": 950,
            "risk_bps": 1100,
            "cap_cents": 650_000,
        },
        {
            "campaign_id": "CMP-FIRST-ORDER-TIER",
            "name": "First-Order Tiered Coupon",
            "initial_marginal_bps": 15_200,
            "decay_per_step_bps": 1100,
            "risk_bps": 700,
            "cap_cents": 500_000,
        },
        {
            "campaign_id": "CMP-DOUBLE-POINTS",
            "name": "2x Loyalty Points Promo",
            "initial_marginal_bps": 14_400,
            "decay_per_step_bps": 800,
            "risk_bps": 650,
            "cap_cents": 550_000,
        },
        {
            "campaign_id": "CMP-FLASH-POOL",
            "name": "Budget-Capped Flash Pool",
            "initial_marginal_bps": 13_600,
            "decay_per_step_bps": 1450,
            "risk_bps": 1400,
            "cap_cents": 350_000,
        },
        {
            "campaign_id": "CMP-CLAWBACK-CASCADE",
            "name": "High-Ticket Retention Bonus",
            "initial_marginal_bps": 12_900,
            "decay_per_step_bps": 1000,
            "risk_bps": 1650,
            "cap_cents": 400_000,
        },
        {
            "campaign_id": "CMP-FRAUD-RING",
            "name": "Open-Link Social Promo (High Risk)",
            "initial_marginal_bps": 11_000,
            "decay_per_step_bps": 1800,
            "risk_bps": 3200,
            "cap_cents": 250_000,
        },
    ]

    allocations = {p["campaign_id"]: 0 for p in profiles}
    profits = {p["campaign_id"]: 0 for p in profiles}
    remaining = total_budget_cents
    curve_points: list[dict[str, Any]] = []

    def marginal_profit_for_step(p: dict[str, Any], current_b: int) -> int:
        if current_b + step_cents > p["cap_cents"]:
            return -1
        if p["risk_bps"] > max_risk_exposure_bps:
            return -1
        steps_taken = current_b // step_cents
        roi_bps = max(-5000, p["initial_marginal_bps"] - steps_taken * p["decay_per_step_bps"])
        return (step_cents * roi_bps) // 10_000

    while remaining >= step_cents:
        best_profile = None
        best_gain = 0
        for p in profiles:
            gain = marginal_profit_for_step(p, allocations[p["campaign_id"]])
            if gain > best_gain:
                best_gain = gain
                best_profile = p
        if best_profile is None or best_gain <= 0:
            break
        cid = best_profile["campaign_id"]
        allocations[cid] += step_cents
        profits[cid] += best_gain
        remaining -= step_cents
        curve_points.append(
            {
                "spent_cents": total_budget_cents - remaining,
                "cumulative_profit_cents": sum(profits.values()),
                "marginal_gain_cents": best_gain,
                "campaign_id": cid,
            }
        )

    rows = []
    for p in profiles:
        cid = p["campaign_id"]
        alloc = allocations[cid]
        prof = profits[cid]
        rows.append(
            {
                "campaign_id": cid,
                "name": p["name"],
                "allocated_cents": alloc,
                "expected_profit_cents": prof,
                "risk_bps": p["risk_bps"],
                "risk_capped": p["risk_bps"] > max_risk_exposure_bps,
                "marginal_roi_bps": (
                    (prof * 10_000) // alloc if alloc > 0 else p["initial_marginal_bps"]
                ),
            }
        )

    return {
        "total_budget_cents": total_budget_cents,
        "allocated_total_cents": total_budget_cents - remaining,
        "unallocated_reserve_cents": remaining,
        "max_risk_exposure_bps": max_risk_exposure_bps,
        "expected_total_profit_cents": sum(profits.values()),
        "allocations": rows,
        "curve": curve_points,
    }
