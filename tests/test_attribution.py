from __future__ import annotations

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from incentive_ledger.attribution import (
    AttributionGate,
    MultiTouchMeasurementPlugin,
    TieredReferralPlugin,
)
from incentive_ledger.engine import IncentiveKernel
from incentive_ledger.models import (
    AttributionMode,
    CampaignStatus,
    CampaignVersion,
    DiffType,
    EntitlementBucket,
    InboundEvent,
    LedgerBoundaryViolationError,
)


class TestAttribution(unittest.TestCase):
    def test_tri_timestamp_version_selection_and_late_quarantine(self) -> None:
        gate = AttributionGate()
        v1 = CampaignVersion(
            campaign_id="CMP-FO",
            rule_version="v1",
            name="First Order v1",
            effective_from="2026-11-01T00:00:00Z",
            effective_until="2026-11-15T00:00:00Z",
            status=CampaignStatus.ENDED,
            exclusivity_group="acq",
            attribution_mode=AttributionMode.LAST_CLICK,
            benefit_type=EntitlementBucket.SCOPED_COUPON,
            budget_pool_id="POOL-FO",
            reward_amount=1500,
            max_ingestion_delay_seconds=48 * 3600,
        )
        v2 = CampaignVersion(
            campaign_id="CMP-FO",
            rule_version="v2",
            name="First Order v2",
            effective_from="2026-11-15T00:00:00Z",
            effective_until="2026-12-31T00:00:00Z",
            status=CampaignStatus.RUNNING,
            exclusivity_group="acq",
            attribution_mode=AttributionMode.LAST_CLICK,
            benefit_type=EntitlementBucket.SCOPED_COUPON,
            budget_pool_id="POOL-FO",
            reward_amount=2000,
            max_ingestion_delay_seconds=48 * 3600,
        )

        # Late conversion occurred under v1 (Nov 14), received under v2 (Nov 19, 120h late)
        late_ev = InboundEvent(
            external_event_id="pay_late_1",
            event_type="payment_settled",
            user_id="u_late",
            order_id="ord_late",
            campaign_id="CMP-FO",
            gross_cents=11_000,
            channel="organic",
            occurred_at="2026-11-14T10:00:00Z",
            received_at="2026-11-19T10:00:00Z",
            schema_version="2026-12",
        )
        res = gate.ingest(event=late_ev, campaign_versions=[v1, v2], decided_at="2026-11-19T10:00:05Z")
        self.assertFalse(res.accepted)
        self.assertTrue(res.quarantined)
        self.assertEqual(res.matched_campaign.rule_version, "v1")  # matched occurred_at, not received_at!
        self.assertEqual(res.tri_clock.lateness_seconds, 5 * 86400)
        self.assertIsNotNone(res.diff)
        self.assertEqual(res.diff.diff_type, DiffType.WINDOW_LATE)

    def test_duplicate_webhook_and_reattribution_conflict(self) -> None:
        kernel = IncentiveKernel()
        kernel.register_campaign(
            CampaignVersion(
                campaign_id="CMP-REF",
                rule_version="v1",
                name="Referral",
                effective_from="2026-11-01T00:00:00Z",
                effective_until="2026-12-31T00:00:00Z",
                status=CampaignStatus.RUNNING,
                exclusivity_group="acq",
                attribution_mode=AttributionMode.INVITE_CODE,
                benefit_type=EntitlementBucket.CASHBACK_CENTS,
                budget_pool_id="POOL-REF",
                reward_amount=2500,
            ),
            initial_budget_cents=50_000,
        )
        pay_ev = InboundEvent(
            external_event_id="evt_ref_1",
            event_type="payment_settled",
            user_id="u_b",
            order_id="ord_b1",
            campaign_id="CMP-REF",
            gross_cents=10_000,
            referrer_id="u_a",
            invite_code="INV-A",
            occurred_at="2026-11-10T12:00:00Z",
            received_at="2026-11-10T12:00:02Z",
            schema_version="2026-12",
        )
        r1 = kernel.process_event(pay_ev)
        self.assertEqual(r1["outcome"], "grant_granted")

        # Duplicate replay -> suppresses second grant & records duplicate_event diff
        dup_ev = InboundEvent(
            external_event_id="evt_ref_1",
            event_type="payment_settled",
            user_id="u_b",
            order_id="ord_b1",
            campaign_id="CMP-REF",
            gross_cents=10_000,
            referrer_id="u_a",
            occurred_at="2026-11-10T12:00:00Z",
            received_at="2026-11-10T12:05:00Z",
            schema_version="2026-12",
        )
        r2 = kernel.process_event(dup_ev)
        self.assertEqual(r2["outcome"], "duplicate_event")
        self.assertEqual(len(kernel.grants), 1)

        # Re-attribution attempt from paid search -> original A->B binding immutable!
        reattr_ev = InboundEvent(
            external_event_id="evt_reattr_1",
            event_type="reattribution_claim",
            user_id="u_b",
            order_id="ord_b1",
            target_order_id="ord_b1",
            campaign_id="CMP-REF",
            gross_cents=10_000,
            channel="paid_search_ads",
            occurred_at="2026-11-12T08:00:00Z",
            received_at="2026-11-12T08:00:01Z",
            schema_version="2026-12",
        )
        r3 = kernel.process_event(reattr_ev)
        self.assertEqual(r3["outcome"], "quarantined:reattribution_conflict")
        binding = kernel.attribution_gate.order_bindings["ord_b1"]
        self.assertEqual(binding.referrer_id, "u_a")
        self.assertEqual(binding.channel, "referral")

    def test_tiered_referral_and_measurement_isolation(self) -> None:
        plugin = TieredReferralPlugin({"u_gold": 6, "u_silver": 3, "u_base": 1})
        camp = CampaignVersion(
            campaign_id="CMP-T",
            rule_version="v1",
            name="Tiered",
            effective_from="2026-11-01T00:00:00Z",
            effective_until="2026-12-31T00:00:00Z",
            status=CampaignStatus.RUNNING,
            exclusivity_group="acq",
            attribution_mode=AttributionMode.TIERED_REFERRAL,
            benefit_type=EntitlementBucket.CASHBACK_CENTS,
            budget_pool_id="POOL-T",
            reward_amount=2500,
            tier_thresholds={"silver_min": 3, "silver_bonus_cents": 500, "gold_min": 6, "gold_bonus_cents": 1000},
        )
        self.assertEqual(plugin.referrer_tier_bonus_cents("u_gold", camp), 1000)
        self.assertEqual(plugin.referrer_tier_bonus_cents("u_silver", camp), 500)
        self.assertEqual(plugin.referrer_tier_bonus_cents("u_base", camp), 0)

        mt = MultiTouchMeasurementPlugin()
        meas = mt.compute_weights(order_id="o1", user_id="u1", touches=[], decided_at="2026-11-10T00:00:00Z")
        with self.assertRaises(LedgerBoundaryViolationError):
            mt.assert_not_ledger_write(meas)


if __name__ == "__main__":
    unittest.main()
