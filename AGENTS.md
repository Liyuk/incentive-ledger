# AGENTS.md — Operating Contract for `incentive-ledger`

`incentive-ledger` is a deterministic, local-first, boundary-manager kernel for growth incentives, loyalty entitlements, marketing budgets, and settlement reconciliation.

## 1. Core Architectural Invariants (Never Violate)

1. **Zero Float Drift**: Every monetary field uses integer minor units (`cents`) or exact `Decimal` with explicit rounding. Passing a Python `float` into ledger functions raises `TypeError`.
2. **Four-Ledger Separation**:
   - `CashFactStore` (`CashSettlementFact`): Read-only external payment/refund facts. Promotion logic **never** mutates or cancels paid cash facts.
   - `EntitlementLedger`: Append-only FIFO lots (`GRANT`, `ADJUST`, `CONSUME`, `EXPIRE`, `FREEZE`, `UNFREEZE`, `REVERSE`) enforcing `available = granted + adjusted - used - expired - frozen - reversed`.
   - `BudgetLedger`: Pool accounting enforcing `available = allocated - committed_outstanding - spent_realized - frozen + returned` with atomic cap auto-pause.
   - `PriceSnapshotLedger`: Immutable `Quote -> Commit -> Charge -> Settle` snapshots pinning `rule_version`, `exclusivity_group`, and discount caps.
3. **Tri-Timestamp Discipline**: Always preserve `occurred_at`, `received_at`, and `decided_at` separately. Match `CampaignVersion` strictly by `occurred_at`.
4. **Fact vs. Decision vs. Measurement**: Probabilistic `MeasurementAttribution` weights (`NumberCategory.MEASUREMENT`) must **never** drive S-grade ledger mutations (`LedgerBoundaryViolationError`).
5. **Proposal-Only Agent Writes**: AI agents may invoke read/diagnostic tools freely, and may create `PENDING_APPROVAL` drafts via `ProposalSurface.propose_*`. Only a distinct human `approver_id` (`approver_id != proposer_id`) may commit via `approve_proposal()`.

## 2. Verification & Build Commands

```bash
# 1. Run full Python unit & integration test suite (Python 3.12 stdlib, zero pip deps)
PYTHONPATH=src python3 -m unittest discover -s tests -v

# 2. Run deterministic 6-campaign simulation & hard $0.00 conservation verifier
PYTHONPATH=src python3 -m incentive_ledger demo
PYTHONPATH=src python3 -m incentive_ledger verify

# 3. Inspect a user's complete causal timeline or reconciliation diff queue
PYTHONPATH=src python3 -m incentive_ledger trace u_clawback_demo
PYTHONPATH=src python3 -m incentive_ledger diffs

# 4. Typecheck strict TypeScript frontend & rebuild standalone zero-CDN docs/index.html
npm run typecheck
npm run build:demo
```

## 3. Repository Boundaries

- Keep Python runtime dependencies at zero (`pyproject.toml` `dependencies = []`).
- Keep `docs/index.html` zero-CDN (no external `<script src>` or `<link>` CDN fonts/styles).
- When modifying ledger mechanics in `src/incentive_ledger/`, update the matching TypeScript sandbox mirror in `web/src/engine.ts`, run `npm run build:demo`, and verify `$0.00` drift holds across both Python and browser checks.
