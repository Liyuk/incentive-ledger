---
name: incentive-ledger
description: Inspect and operate the four-ledger growth & incentive boundary kernel — trace user entitlement timelines, explain quarantined or blocked events, audit ReconciliationDiffs, simulate diminishing-returns budgets, and emit proposal-only adjustments pending four-eyes human approval.
---

# Incentive Ledger Skill

Read [`AGENTS.md`](./AGENTS.md) before modifying ledgers, simulation rules, or the TypeScript sandbox.

## Safe Read / Diagnostic Tools (`risk_level: safe`)

Use CLI or `ProposalSurface` (`src/incentive_ledger/proposals.py`) for read-only investigation:

1. `trace_entitlement_timeline(user_id)` — Answer *"Why did these 200 points disappear?"* or trace partial-refund clawbacks across `CashSettlementFact`, `AttributionBinding`, `RiskAssessment`, `EntitlementLot`, and `ReconciliationDiff`.
   - CLI: `PYTHONPATH=src python3 -m incentive_ledger trace u_points_fifo`
2. `explain_ineligibility(entity_id)` — Inspect why an order/event hit `budget_exhausted`, `exclusivity_conflict`, `window_late`, or `risk_blocked`.
3. `inspect_reconciliation_diffs(status, diff_type)` — Filter open work items (`duplicate_event`, `window_late`, `reattribution_conflict`, `clawback_deficit`).
   - CLI: `PYTHONPATH=src python3 -m incentive_ledger diffs --status open`
4. `simulate_budget_impact(total_budget_cents, max_risk_exposure_bps)` — Run constrained diminishing-returns optimization.
   - CLI: `PYTHONPATH=src python3 -m incentive_ledger simulate --budget-cents 2000000 --max-risk-bps 2500`

## Proposal-Only Governance Tools (`risk_level: proposal_only`)

Agents **must never** directly mutate balances or approve their own proposals:
1. `propose_manual_adjustment(...)` → writes `PENDING_APPROVAL` draft.
2. `propose_campaign_version(...)` → writes `PENDING_APPROVAL` draft.
3. `propose_review_resolution(...)` → writes `PENDING_APPROVAL` draft for a frozen grant or open diff.
4. Human operator separately approves with distinct `approver_id != proposer_id`:
   `PYTHONPATH=src python3 -m incentive_ledger propose --user u_points_fifo --delta 200 --reason "courtesy" --approver human:ops-lead`

## Mandatory Verification Gate

```bash
PYTHONPATH=src python3 -m unittest discover -s tests -v
npm run typecheck && npm run build:demo
```
