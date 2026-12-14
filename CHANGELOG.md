# Changelog

All notable changes to `incentive-ledger` will be documented in this file.

## [1.0.0] - 2026-12-14

### Added
- **Four-Ledger Double-Entry Kernel (`src/incentive_ledger/ledgers.py`)**: Integer minor-unit (`cents`) and `Decimal`-safe accounting across `CashSettlementFact`, `EntitlementLedger` (FIFO expirable lots), `BudgetLedger` (atomic reserves + auto-pause), and `PriceSnapshotLedger` (`Quote -> Commit -> Charge -> Settle`), verified by `verify_reconciliation()` to `$0.00` drift.
- **Tri-Timestamp Ingestion & Pluggable Attribution (`src/incentive_ledger/attribution.py`)**: Strict separation of `occurred_at`, `received_at`, and `decided_at`, `Fact`/`Decision`/`Measurement` isolation, `LastClickPlugin`, `InviteCodePlugin`, `TieredReferralPlugin`, read-only `MultiTouchMeasurementPlugin`, and quarantine routing into typed `ReconciliationDiff` items.
- **Explainable Risk Governance & Proportional Clawback (`src/incentive_ledger/risk.py`, `clawback.py`)**: Velocity, device/IP/payment cluster, and self-referral cycle detection emitting `{risk_score, risk_reasons, rule_version, decision, expected_risk_cost}`; proportional partial-refund clawbacks freezing/reversing unspent lots first and raising `clawback_deficit` diffs for pre-spent rewards.
- **Deterministic 6-Campaign Simulation & CLI (`src/incentive_ledger/demo_gen.py`, `cli.py`)**: `Seed = 20261214`, 30-day 402-event simulation across 6 scenarios (`CMP-REFERRAL-CASHBACK`, `CMP-FIRST-ORDER-TIER`, `CMP-DOUBLE-POINTS`, `CMP-FLASH-POOL`, `CMP-FRAUD-RING`, `CMP-CLAWBACK-CASCADE`) with `treatment - control` P&L and constrained budget optimization.
- **Read + Proposal-Only MCP/Agent Adapter (`src/incentive_ledger/proposals.py`, `AGENTS.md`, `SKILL.md`)**: Diagnostic queries and `PENDING_APPROVAL` proposal queue enforcing four-eyes human sign-off (`approver_id != proposer_id`).
- **Standalone Zero-CDN Interactive Sandbox (`web/`, `scripts/build_demo.py`, `docs/index.html`)**: Strict TypeScript (`noImplicitAny`, `noUnusedLocals`) 4-tab web dashboard featuring Executive Reconciliation, Two-Entrance Evidence Explorer, Live Adversarial Event Injector, and Pools/Risk/Governance Queue.
