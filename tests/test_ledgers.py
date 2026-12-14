from __future__ import annotations

import sys
import unittest
from decimal import Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from incentive_ledger.ledgers import (
    BudgetLedger,
    CashFactStore,
    EntitlementLedger,
    PriceSnapshotLedger,
    verify_reconciliation,
)
from incentive_ledger.models import (
    AttributionMode,
    BudgetExhaustedError,
    CampaignStatus,
    CampaignVersion,
    EntitlementBucket,
    ExclusivityConflictError,
    GrantOrder,
    GrantStatus,
    LedgerBoundaryViolationError,
    LedgerError,
    PriceStage,
    to_cents,
)


def _sample_campaign(
    cid: str = "CMP-TEST",
    ver: str = "v1",
    group: str = "g1",
    min_order: int = 5000,
    cap: int = 2500,
    reward: int = 1500,
    bucket: EntitlementBucket = EntitlementBucket.SCOPED_COUPON,
) -> CampaignVersion:
    return CampaignVersion(
        campaign_id=cid,
        rule_version=ver,
        name="Test Campaign",
        effective_from="2026-11-01T00:00:00Z",
        effective_until="2026-12-31T23:59:59Z",
        status=CampaignStatus.RUNNING,
        exclusivity_group=group,
        attribution_mode=AttributionMode.DIRECT_ORDER,
        benefit_type=bucket,
        budget_pool_id="POOL-TEST",
        reward_amount=reward,
        cents_per_unit=1,
        min_order_cents=min_order,
        per_order_cap_cents=cap,
    )


class TestLedgers(unittest.TestCase):
    def test_float_rejection_and_minor_unit_safety(self) -> None:
        with self.assertRaises(TypeError):
            to_cents(19.99)  # type: ignore[arg-type]
        self.assertEqual(to_cents("19.99"), 1999)
        self.assertEqual(to_cents(Decimal("12.345")), 1235)
        self.assertEqual(to_cents(2500), 2500)

    def test_cash_fact_store_idempotency(self) -> None:
        store = CashFactStore()
        f1, dup1 = store.ingest_fact(
            external_event_id="evt_pay_1",
            order_id="ord_1",
            user_id="u1",
            fact_type="payment_settled",
            gross_cents=10_000,
            fee_cents=320,
            occurred_at="2026-11-15T10:00:00Z",
            received_at="2026-11-15T10:00:05Z",
            settled_at="2026-11-15T10:00:05Z",
            schema_version="2026-12",
            raw_payload={"id": "evt_pay_1"},
        )
        f2, dup2 = store.ingest_fact(
            external_event_id="evt_pay_1",
            order_id="ord_1",
            user_id="u1",
            fact_type="payment_settled",
            gross_cents=10_000,
            fee_cents=320,
            occurred_at="2026-11-15T10:00:00Z",
            received_at="2026-11-15T10:01:05Z",
            settled_at="2026-11-15T10:01:05Z",
            schema_version="2026-12",
            raw_payload={"id": "evt_pay_1"},
        )
        self.assertFalse(dup1)
        self.assertTrue(dup2)
        self.assertEqual(f1.fact_id, f2.fact_id)
        self.assertEqual(f1.net_cash_cents, 9680)
        self.assertEqual(len(store.facts), 1)

    def test_entitlement_fifo_lots_and_conservation(self) -> None:
        ent = EntitlementLedger()
        lot1, _, _ = ent.grant(
            user_id="u1",
            bucket=EntitlementBucket.POINTS,
            scope="global",
            amount=1000,
            grant_id="gr_1",
            campaign_id="CMP-A",
            rule_version="v1",
            cents_per_unit=1,
            idempotency_key="k1",
            occurred_at="2026-11-01T10:00:00Z",
            received_at="2026-11-01T10:00:00Z",
            decided_at="2026-11-01T10:00:00Z",
            expires_at="2026-11-15T00:00:00Z",
            reason="lot1",
        )
        lot2, _, _ = ent.grant(
            user_id="u1",
            bucket=EntitlementBucket.POINTS,
            scope="global",
            amount=2000,
            grant_id="gr_2",
            campaign_id="CMP-A",
            rule_version="v1",
            cents_per_unit=1,
            idempotency_key="k2",
            occurred_at="2026-11-05T10:00:00Z",
            received_at="2026-11-05T10:00:00Z",
            decided_at="2026-11-05T10:00:00Z",
            expires_at="2026-11-30T00:00:00Z",
            reason="lot2",
        )
        # Consume 800 on Nov 10 -> must drain lot1 first (earliest expiry)
        consumed = ent.consume(
            user_id="u1",
            bucket=EntitlementBucket.POINTS,
            scope="global",
            amount=800,
            idempotency_key="c1",
            occurred_at="2026-11-10T10:00:00Z",
            received_at="2026-11-10T10:00:00Z",
            decided_at="2026-11-10T10:00:00Z",
            reason="checkout",
        )
        self.assertEqual(len(consumed), 1)
        self.assertEqual(consumed[0].lot_id, lot1.lot_id)
        self.assertEqual(lot1.available_amount, 200)
        self.assertEqual(lot2.available_amount, 2000)

        # Expire on Nov 16 -> remaining 200 in lot1 expires, lot2 untouched
        expired = ent.expire_lots(as_of="2026-11-16T00:00:00Z")
        self.assertEqual(len(expired), 1)
        self.assertEqual(expired[0].amount, 200)
        summary = ent.account_summary("u1", EntitlementBucket.POINTS)
        self.assertEqual(summary["granted"], 3000)
        self.assertEqual(summary["used"], 800)
        self.assertEqual(summary["expired"], 200)
        self.assertEqual(summary["available"], 2000)

        # Consume > available fails cleanly
        with self.assertRaises(LedgerError):
            ent.consume(
                user_id="u1",
                bucket=EntitlementBucket.POINTS,
                scope="global",
                amount=2500,
                idempotency_key="c2",
                occurred_at="2026-11-17T10:00:00Z",
                received_at="2026-11-17T10:00:00Z",
                decided_at="2026-11-17T10:00:00Z",
                reason="overconsume",
            )

    def test_budget_ledger_lifecycle_and_auto_pause(self) -> None:
        bud = BudgetLedger()
        pool = bud.create_pool(
            pool_id="POOL-1",
            campaign_id="CMP-1",
            owner="growth",
            initial_allocated_cents=5000,
            occurred_at="2026-11-01T00:00:00Z",
        )
        bud.reserve(
            pool_id="POOL-1",
            amount_cents=3000,
            grant_id="gr_1",
            idempotency_key="r1",
            occurred_at="2026-11-02T00:00:00Z",
            decided_at="2026-11-02T00:00:00Z",
            reason="res",
        )
        self.assertEqual(pool.available_cents, 2000)
        bud.realize(
            pool_id="POOL-1",
            amount_cents=1200,
            grant_id="gr_1",
            idempotency_key="z1",
            occurred_at="2026-11-03T00:00:00Z",
            decided_at="2026-11-03T00:00:00Z",
            reason="realize",
        )
        self.assertEqual(pool.committed_outstanding_cents, 1800)
        self.assertEqual(pool.spent_realized_cents, 1200)
        self.assertEqual(pool.available_cents, 2000)

        # Freeze remaining 1800 committed, then release_frozen -> available returns to 3800
        bud.freeze(
            pool_id="POOL-1",
            amount_cents=1800,
            grant_id="gr_1",
            idempotency_key="fr1",
            occurred_at="2026-11-04T00:00:00Z",
            decided_at="2026-11-04T00:00:00Z",
            reason="freeze",
        )
        self.assertEqual(pool.frozen_cents, 1800)
        bud.release_frozen(
            pool_id="POOL-1",
            amount_cents=1800,
            grant_id="gr_1",
            idempotency_key="rf1",
            occurred_at="2026-11-05T00:00:00Z",
            decided_at="2026-11-05T00:00:00Z",
            reason="clawback",
        )
        self.assertEqual(pool.available_cents, 3800)

        # Return realized 500 -> available becomes 4300
        bud.return_realized(
            pool_id="POOL-1",
            amount_cents=500,
            grant_id="gr_1",
            idempotency_key="ret1",
            occurred_at="2026-11-06T00:00:00Z",
            decided_at="2026-11-06T00:00:00Z",
            reason="refund_return",
        )
        self.assertEqual(pool.available_cents, 4300)

        # Exceeding cap triggers BudgetExhaustedError and auto_paused=True
        with self.assertRaises(BudgetExhaustedError):
            bud.reserve(
                pool_id="POOL-1",
                amount_cents=5000,
                grant_id="gr_2",
                idempotency_key="r2",
                occurred_at="2026-11-07T00:00:00Z",
                decided_at="2026-11-07T00:00:00Z",
                reason="over_cap",
            )
        self.assertTrue(pool.auto_paused)

    def test_price_snapshot_exclusivity_cap_and_version_pinning(self) -> None:
        ps = PriceSnapshotLedger()
        c1_v1 = _sample_campaign(cid="CMP-1", ver="v1", group="acq", reward=1500, cap=1200)
        c1_v2 = _sample_campaign(cid="CMP-1", ver="v2", group="acq", reward=2500, cap=2500)
        c2 = _sample_campaign(cid="CMP-2", ver="v1", group="acq", reward=1000, cap=1000)

        snap, reused = ps.commit(
            order_id="ord_10",
            user_id="u1",
            gross_cents=10_000,
            campaign=c1_v1,
            occurred_at="2026-11-20T10:00:00Z",
            decided_at="2026-11-20T10:00:00Z",
        )
        self.assertFalse(reused)
        # Discount capped at 1200 instead of 1500
        self.assertEqual(snap.discount_cents, 1200)
        self.assertEqual(snap.net_cents, 8800)

        # Retry under v2 returns pinned v1 snapshot
        snap_retry, reused_retry = ps.commit(
            order_id="ord_10",
            user_id="u1",
            gross_cents=10_000,
            campaign=c1_v2,
            occurred_at="2026-11-20T10:00:00Z",
            decided_at="2026-12-02T10:00:00Z",
        )
        self.assertTrue(reused_retry)
        self.assertEqual(snap_retry.rule_version, "v1")
        self.assertEqual(snap_retry.discount_cents, 1200)

        # Stacking another campaign in same exclusivity_group raises ExclusivityConflictError
        with self.assertRaises(ExclusivityConflictError):
            ps.commit(
                order_id="ord_10",
                user_id="u1",
                gross_cents=10_000,
                campaign=c2,
                occurred_at="2026-11-20T10:00:00Z",
                decided_at="2026-11-20T10:00:00Z",
            )

        ps.advance_stage(
            order_id="ord_10",
            campaign_id="CMP-1",
            target_stage=PriceStage.CHARGE,
            decided_at="2026-11-20T10:01:00Z",
        )
        settle = ps.advance_stage(
            order_id="ord_10",
            campaign_id="CMP-1",
            target_stage=PriceStage.SETTLE,
            decided_at="2026-11-20T10:02:00Z",
        )
        self.assertEqual(settle.stage, PriceStage.SETTLE)

    def test_reconciliation_catches_tampering(self) -> None:
        cash = CashFactStore()
        ent = EntitlementLedger()
        bud = BudgetLedger()
        ps = PriceSnapshotLedger()
        bud.create_pool(
            pool_id="POOL-X",
            campaign_id="CMP-X",
            owner="ops",
            initial_allocated_cents=5000,
            occurred_at="2026-11-01T00:00:00Z",
        )
        bud.reserve(
            pool_id="POOL-X",
            amount_cents=1000,
            grant_id="gr_1",
            idempotency_key="b1",
            occurred_at="2026-11-02T00:00:00Z",
            decided_at="2026-11-02T00:00:00Z",
            reason="res",
        )
        lot, _, _ = ent.grant(
            user_id="u1",
            bucket=EntitlementBucket.CASHBACK_CENTS,
            scope="global",
            amount=1000,
            grant_id="gr_1",
            campaign_id="CMP-X",
            rule_version="v1",
            cents_per_unit=1,
            idempotency_key="e1",
            occurred_at="2026-11-02T00:00:00Z",
            received_at="2026-11-02T00:00:00Z",
            decided_at="2026-11-02T00:00:00Z",
            expires_at=None,
            reason="grant",
        )
        grant = GrantOrder(
            grant_id="gr_1",
            idempotency_key="g1",
            campaign_id="CMP-X",
            rule_version="v1",
            user_id="u1",
            order_id="o1",
            trigger_fact_id="cf_1",
            bucket=EntitlementBucket.CASHBACK_CENTS,
            scope="global",
            granted_units=1000,
            cents_per_unit=1,
            budget_pool_id="POOL-X",
            budget_committed_cents=1000,
            status=GrantStatus.GRANTED,
            lot_id=lot.lot_id,
        )
        clean = verify_reconciliation(
            cash_store=cash,
            entitlement_ledger=ent,
            budget_ledger=bud,
            price_ledger=ps,
            grants=[grant],
            diffs=[],
        )
        self.assertTrue(clean.passed)
        self.assertEqual(clean.drift_cents, 0)

        # Tamper lot without journal entry -> reconciliation must detect non-zero drift
        lot.granted_amount += 500
        tampered = verify_reconciliation(
            cash_store=cash,
            entitlement_ledger=ent,
            budget_ledger=bud,
            price_ledger=ps,
            grants=[grant],
            diffs=[],
        )
        self.assertFalse(tampered.passed)
        self.assertGreater(tampered.drift_cents, 0)


if __name__ == "__main__":
    unittest.main()
