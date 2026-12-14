from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

from .demo_gen import DEMO_SEED, build_demo_kernel, write_demo_bundle
from .models import format_cents
from .proposals import ProposalSurface


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="incentive-ledger",
        description="Auditable growth & incentive ledger kernel CLI and read/proposal-only MCP surface.",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    p_demo = sub.add_parser("demo", help="Run the deterministic 6-campaign simulation and print summary.")
    p_demo.add_argument("--seed", type=int, default=DEMO_SEED)
    p_demo.add_argument("--out", type=Path, default=None, help="Optional path to export JSON snapshot.")
    p_demo.add_argument("--json", action="store_true", help="Output full JSON summary.")

    p_verify = sub.add_parser("verify", help="Run hard $0.00 conservation & ledger invariant checks.")
    p_verify.add_argument("--seed", type=int, default=DEMO_SEED)
    p_verify.add_argument("--snapshot", type=Path, default=None, help="Verify an existing snapshot JSON file.")

    p_trace = sub.add_parser("trace", help="Trace complete causal timeline for a user.")
    p_trace.add_argument("user_id")
    p_trace.add_argument("--seed", type=int, default=DEMO_SEED)

    p_diffs = sub.add_parser("diffs", help="Inspect typed ReconciliationDiff work items.")
    p_diffs.add_argument("--status", default=None)
    p_diffs.add_argument("--type", dest="diff_type", default=None)
    p_diffs.add_argument("--seed", type=int, default=DEMO_SEED)

    p_sim = sub.add_parser("simulate", help="Simulate diminishing-returns constrained budget allocation.")
    p_sim.add_argument("--budget-cents", type=int, default=2_000_000)
    p_sim.add_argument("--max-risk-bps", type=int, default=2500)

    sub.add_parser("mcp-tools", help="Print registered Read + Proposal-Only MCP tool schemas.")

    p_prop = sub.add_parser("propose", help="Create a PENDING_APPROVAL governance proposal.")
    p_prop.add_argument("--user", required=True)
    p_prop.add_argument("--bucket", default="points")
    p_prop.add_argument("--delta", type=int, required=True)
    p_prop.add_argument("--campaign", default="CMP-DOUBLE-POINTS")
    p_prop.add_argument("--reason", required=True)
    p_prop.add_argument("--proposer", default="agent:cli")
    p_prop.add_argument("--approver", default=None, help="Optional separate human approver_id to immediately commit.")

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = _build_parser()
    args = parser.parse_args(argv)

    if args.command == "demo":
        kernel = build_demo_kernel(seed=args.seed)
        report = kernel.verify_reconciliation()
        if args.out is not None:
            bundle = write_demo_bundle(args.out, seed=args.seed)
        else:
            bundle = kernel.export_snapshot(seed=args.seed)
        if args.json:
            print(json.dumps({"reconciliation": report.to_dict(), "totals": bundle["economics"]["totals"]}, indent=2))
        else:
            totals = bundle["economics"]["totals"]
            print(f"Seed: {args.seed} | Events Processed: {len(bundle['event_timelines'])}")
            print(f"Cash Facts: {len(bundle['cash_facts'])} | Grants: {len(bundle['grants'])} | Diffs: {len(bundle['diffs'])}")
            print(f"Reconciliation Passed: {report.passed} | Drift: {format_cents(report.drift_cents)}")
            print(f"Gross Settled: {format_cents(totals['gross_settled_cents'])} | Net Incremental Profit: {format_cents(totals['incremental_profit_cents'])}")
            print(f"Realized Subsidy: {format_cents(totals['realized_subsidy_cents'])} | Committed Liability: {format_cents(totals['committed_liability_cents'])}")
        return 0 if report.passed else 1

    if args.command == "verify":
        if args.snapshot is not None:
            data = json.loads(args.snapshot.read_text(encoding="utf-8"))
            recon = data["reconciliation"]
            print(json.dumps(recon, indent=2))
            return 0 if recon["passed"] and recon["drift_cents"] == 0 else 1
        kernel = build_demo_kernel(seed=args.seed)
        report = kernel.verify_reconciliation()
        print(json.dumps(report.to_dict(), indent=2))
        return 0 if report.passed else 1

    if args.command == "trace":
        kernel = build_demo_kernel(seed=args.seed)
        surface = ProposalSurface(kernel)
        print(json.dumps(surface.trace_entitlement_timeline(args.user_id), indent=2))
        return 0

    if args.command == "diffs":
        kernel = build_demo_kernel(seed=args.seed)
        surface = ProposalSurface(kernel)
        diffs = surface.inspect_reconciliation_diffs(status=args.status, diff_type=args.diff_type)
        print(json.dumps(diffs, indent=2))
        return 0

    if args.command == "simulate":
        kernel = build_demo_kernel()
        surface = ProposalSurface(kernel)
        res = surface.simulate_budget_impact(
            total_budget_cents=args.budget_cents,
            max_risk_exposure_bps=args.max_risk_bps,
        )
        print(json.dumps(res, indent=2))
        return 0

    if args.command == "mcp-tools":
        kernel = build_demo_kernel()
        surface = ProposalSurface(kernel)
        print(json.dumps(surface.list_tools(), indent=2))
        return 0

    if args.command == "propose":
        kernel = build_demo_kernel()
        surface = ProposalSurface(kernel)
        prop = surface.propose_manual_adjustment(
            user_id=args.user,
            bucket=args.bucket,
            delta_amount=args.delta,
            campaign_id=args.campaign,
            reason=args.reason,
            proposer_id=args.proposer,
        )
        out: dict[str, Any] = {"proposal": prop.to_dict()}
        if args.approver:
            approved = surface.approve_proposal(
                proposal_id=prop.proposal_id,
                approver_id=args.approver,
                approval_note="cli_human_approval",
            )
            out["approved"] = approved.to_dict()
            out["reconciliation"] = kernel.verify_reconciliation().to_dict()
        print(json.dumps(out, indent=2))
        return 0

    return 1


if __name__ == "__main__":
    sys.exit(main())
