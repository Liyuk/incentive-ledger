from __future__ import annotations

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from incentive_ledger.engine import IncentiveKernel
from incentive_ledger.models import (
    AttributionMode,
    CampaignStatus,
    CampaignVersion,
    DiffType,
    EntitlementBucket,
    GrantStatus,
    InboundEvent,
    RiskDecision,
)


class TestRiskAndClawback(unittest.TestCase):
    def test_fraud_ring_velocity_and_self_referral_loop(self) -> None:
        kernel = IncentiveKernel()
        kernel.register_campaign(
            CampaignVersion(
                campaign_id="CMP-SOCIAL",
                rule_version="v1",
                name="Social Referral",
                effective_from="2026-11-01T00:00:00Z",
                effective_until="2026-12-31T00:00:00Z",
                status=CampaignStatus.RUNNING,
                exclusivity_group="soc",
                attribution_mode=AttributionMode.INVITE_CODE,
                benefit_type=EntitlementBucket.CASHBACK_CENTS,
                budget_pool_id="POOL-SOC",
                reward_amount=3000,
            ),
            initial_budget_cents=50_000,
        )
        # u_1 invites u_2, u_2 invites u_3, then u_3 invites u_1 on shared device!
        steps = [
            ("u_1", "u_seed", "01"),
            ("u_2", "u_1", "05"),
            ("u_3", "u_2", "09"),
            ("u_1", "u_3", "12"),  # closes cycle u_1 -> u_2 -> u_3 -> u_1!
        ]
        outcomes = []
        for idx, (uid, ref, minute) in enumerate(steps):
            res = kernel.process_event(
                InboundEvent(
                    external_event_id=f"ev_ring_{idx}",
                    event_type="payment_settled",
                    user_id=uid,
                    order_id=f"ord_ring_{idx}",
                    campaign_id="CMP-SOCIAL",
                    gross_cents=8000,
                    referrer_id=ref,
                    invite_code="RING",
                    occurred_at=f"2026-11-18T20:{minute}:00Z",
                    received_at=f"2026-11-18T20:{minute}:00Z",
                    schema_version="2026-12",
                    device_id="dev_burner_shared",
                    ip_subnet="198.51.100.0/24",
                    payment_fingerprint="pm_burner",
                )
            )
            outcomes.append(res)

        # Cycle event on u_1 must hit FREEZE and still keep CashSettlementFact intact!
        last_assessment = kernel.risk_engine.assessments[-1]
        self.assertEqual(last_assessment.decision, RiskDecision.FREEZE)
        self.assertGreaterEqual(last_assessment.risk_score, 85)
        self.assertTrue(any("self_referral_loop" in r for r in last_assessment.risk_reasons))
        self.assertGreater(last_assessment.expected_risk_cost_cents, 0)
        self.assertEqual(len(kernel.cash_store.facts), 4)  # paid orders never erased
        self.assertTrue(kernel.verify_reconciliation().passed)

    def test_proportional_partial_refund_clawback_with_deficit(self) -> None:
        kernel = IncentiveKernel()
        kernel.register_campaign(
            CampaignVersion(
                campaign_id="CMP-VIP",
                rule_version="v1",
                name="VIP Points",
                effective_from="2026-11-01T00:00:00Z",
                effective_until="2026-12-31T00:00:00Z",
                status=CampaignStatus.RUNNING,
                exclusivity_group="vip",
                attribution_mode=AttributionMode.DIRECT_ORDER,
                benefit_type=EntitlementBucket.POINTS,
                budget_pool_id="POOL-VIP",
                reward_amount=4000,  # 4,000 pts = $40.00
                cents_per_unit=1,
            ),
            initial_budget_cents=20_000,
        )
        # 1. Order $200 -> 4,000 pts granted
        kernel.process_event(
            InboundEvent(
                external_event_id="ev_pay_200",
                event_type="payment_settled",
                user_id="u_vip",
                order_id="ord_200",
                campaign_id="CMP-VIP",
                gross_cents=20_000,
                occurred_at="2026-11-10T10:00:00Z",
                received_at="2026-11-10T10:00:00Z",
                schema_version="2026-12",
            )
        )
        # 2. User consumes 2,500 pts ($25.00), leaving 1,500 pts ($15.00)
        kernel.process_event(
            InboundEvent(
                external_event_id="ev_use_2500",
                event_type="consume_entitlement",
                user_id="u_vip",
                order_id="ord_spend",
                consume_units=2500,
                consume_bucket="points",
                occurred_at="2026-11-12T10:00:00Z",
                received_at="2026-11-12T10:00:00Z",
                schema_version="2026-12",
            )
        )
        # 3. 50% partial refund ($100 of $200) -> owes 2,000 pts ($20)
        #    Reverses 1,500 unspent pts -> leaves 500 pts ($5.00) clawback_deficit diff
        cb_res = kernel.process_event(
            InboundEvent(
                external_event_id="ev_ref_100",
                event_type="refund_settled",
                user_id="u_vip",
                order_id="ord_200",
                gross_cents=10_000,
                occurred_at="2026-11-15T10:00:00Z",
                received_at="2026-11-15T10:00:00Z",
                schema_version="2026-12",
            )
        )
        cb = cb_res["clawbacks"][0]
        self.assertEqual(cb["target_clawback_units"], 2000)
        self.assertEqual(cb["recovered_units"], 1500)
        self.assertEqual(cb["deficit_units"], 500)
        self.assertEqual(cb["deficit_cents"], 500)

        summary = kernel.entitlement_ledger.account_summary("u_vip", EntitlementBucket.POINTS)
        self.assertEqual(summary["granted"], 4000)
        self.assertEqual(summary["used"], 2500)
        self.assertEqual(summary["reversed"], 1500)
        self.assertEqual(summary["available"], 0)

        grant = kernel.grants[0]
        self.assertEqual(grant.status, GrantStatus.PARTIALLY_CLAWED_BACK)
        self.assertEqual(grant.clawback_deficit_units, 500)

        diffs = [d for d in kernel.attribution_gate.diffs if d.diff_type == DiffType.CLAWBACK_DEFICIT]
        self.assertEqual(len(diffs), 1)
        self.assertEqual(diffs[0].amount_cents, 500)

        recon = kernel.verify_reconciliation()
        self.assertTrue(recon.passed)
        self.assertEqual(recon.drift_cents, 0)


if __name__ == "__main__":
    unittest.main()
