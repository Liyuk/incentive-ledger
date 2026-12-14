from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from incentive_ledger.cli import main as cli_main
from incentive_ledger.demo_gen import DEMO_SEED, build_demo_kernel
from incentive_ledger.models import CampaignStatus, DiffType, GrantStatus, RiskDecision


class TestDemoAndCLI(unittest.TestCase):
    def test_deterministic_6_campaign_simulation(self) -> None:
        k1 = build_demo_kernel(seed=DEMO_SEED)
        k2 = build_demo_kernel(seed=DEMO_SEED)
        b1 = k1.export_snapshot(seed=DEMO_SEED)
        b2 = k2.export_snapshot(seed=DEMO_SEED)

        self.assertEqual(b1["reconciliation"], b2["reconciliation"])
        self.assertEqual(b1["economics"]["totals"], b2["economics"]["totals"])
        self.assertTrue(b1["reconciliation"]["passed"])
        self.assertEqual(b1["reconciliation"]["drift_cents"], 0)
        self.assertGreaterEqual(len(b1["event_timelines"]), 395)

        # Scenario 3: FIFO expiry anchor user `u_points_fifo`
        fifo_summary = k1.entitlement_ledger.account_summary("u_points_fifo")
        self.assertEqual(fifo_summary["granted"], 5000)
        self.assertEqual(fifo_summary["used"], 1800)
        self.assertEqual(fifo_summary["expired"], 200)
        self.assertEqual(fifo_summary["available"], 3000)

        # Scenario 4: Flash pool hits exact $2,500 cap and auto-pauses
        flash_pool = k1.budget_ledger.pools["POOL-FLASH"]
        self.assertEqual(flash_pool.available_cents, 0)
        self.assertTrue(flash_pool.auto_paused)
        flash_camp = next(c for c in k1.campaigns if c.campaign_id == "CMP-FLASH-POOL")
        self.assertEqual(flash_camp.status, CampaignStatus.PAUSED)

        # Scenario 5: Fraud ring frozen
        ring_risks = [r for r in k1.risk_engine.assessments if r.user_id.startswith("u_ring_")]
        self.assertTrue(any(r.decision == RiskDecision.FREEZE for r in ring_risks))

        # Scenario 6: Partial-refund clawback cascade anchor `u_clawback_demo`
        cb_grant = next(g for g in k1.grants if g.user_id == "u_clawback_demo")
        self.assertEqual(cb_grant.status, GrantStatus.PARTIALLY_CLAWED_BACK)
        self.assertEqual(cb_grant.clawed_back_units, 1500)
        self.assertEqual(cb_grant.clawback_deficit_units, 500)

        # Diff types coverage
        diff_types = {d.diff_type for d in k1.attribution_gate.diffs}
        self.assertIn(DiffType.DUPLICATE_EVENT, diff_types)
        self.assertIn(DiffType.WINDOW_LATE, diff_types)
        self.assertIn(DiffType.REATTRIBUTION_CONFLICT, diff_types)
        self.assertIn(DiffType.CLAWBACK_DEFICIT, diff_types)

    def test_cli_commands_succeed(self) -> None:
        self.assertEqual(cli_main(["demo", "--json"]), 0)
        self.assertEqual(cli_main(["verify"]), 0)
        self.assertEqual(cli_main(["trace", "u_clawback_demo"]), 0)
        self.assertEqual(cli_main(["diffs"]), 0)
        self.assertEqual(cli_main(["simulate"]), 0)
        self.assertEqual(cli_main(["mcp-tools"]), 0)
        self.assertEqual(
            cli_main(
                [
                    "propose",
                    "--user",
                    "u_points_fifo",
                    "--delta",
                    "100",
                    "--reason",
                    "test",
                    "--approver",
                    "human:tester",
                ]
            ),
            0,
        )


if __name__ == "__main__":
    unittest.main()
