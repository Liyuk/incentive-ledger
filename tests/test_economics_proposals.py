from __future__ import annotations

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from incentive_ledger.demo_gen import build_demo_kernel
from incentive_ledger.economics import optimize_budget_allocation
from incentive_ledger.models import LedgerBoundaryViolationError, ProposalStatus
from incentive_ledger.proposals import ProposalSurface


class TestEconomicsAndProposals(unittest.TestCase):
    def test_constrained_diminishing_returns_optimizer(self) -> None:
        res_tight = optimize_budget_allocation(total_budget_cents=1_500_000, max_risk_exposure_bps=1200)
        self.assertLessEqual(res_tight["allocated_total_cents"], 1_500_000)
        for row in res_tight["allocations"]:
            if row["risk_bps"] > 1200:
                self.assertEqual(row["allocated_cents"], 0)
                self.assertTrue(row["risk_capped"])
        self.assertGreater(res_tight["expected_total_profit_cents"], 0)

        res_wide = optimize_budget_allocation(total_budget_cents=2_000_000, max_risk_exposure_bps=3500)
        self.assertGreaterEqual(res_wide["expected_total_profit_cents"], res_tight["expected_total_profit_cents"])

    def test_proposal_only_adapter_enforces_four_eyes_human_approval(self) -> None:
        kernel = build_demo_kernel()
        surface = ProposalSurface(kernel)
        initial_entries = len(kernel.entitlement_ledger.entries)

        # Agent creates PENDING_APPROVAL proposal -> zero mutation to ledgers!
        prop = surface.propose_manual_adjustment(
            user_id="u_points_fifo",
            bucket="points",
            delta_amount=200,
            campaign_id="CMP-DOUBLE-POINTS",
            reason="One-time expired points courtesy credit",
            proposer_id="agent:support-bot",
        )
        self.assertEqual(prop.status, ProposalStatus.PENDING_APPROVAL)
        self.assertEqual(len(kernel.entitlement_ledger.entries), initial_entries)

        # Self-approval or empty approver must be blocked
        with self.assertRaises(LedgerBoundaryViolationError):
            surface.approve_proposal(
                proposal_id=prop.proposal_id,
                approver_id="agent:support-bot",
                approval_note="self-approve",
            )
        with self.assertRaises(LedgerBoundaryViolationError):
            surface.approve_proposal(
                proposal_id=prop.proposal_id,
                approver_id="",
                approval_note="empty",
            )

        # Distinct human approver commits cleanly & preserves $0.00 conservation
        approved = surface.approve_proposal(
            proposal_id=prop.proposal_id,
            approver_id="human:ops-lead-alice",
            approval_note="Verified ticket #4412",
        )
        self.assertEqual(approved.status, ProposalStatus.APPROVED)
        self.assertEqual(len(kernel.entitlement_ledger.entries), initial_entries + 1)
        summary = kernel.entitlement_ledger.account_summary("u_points_fifo")
        self.assertEqual(summary["available"], 3200)
        self.assertTrue(kernel.verify_reconciliation().passed)
        self.assertEqual(kernel.verify_reconciliation().drift_cents, 0)


if __name__ == "__main__":
    unittest.main()
