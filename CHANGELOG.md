# Changelog

All notable changes to `incentive-ledger` will be documented in this file.

## [1.3.0] - 2026-12-17

### Changed
- **Modern Fintech Ledger & Billing Credit Console (`web/src/`, `web/styles.css`, `web/themes.css`, `scripts/build_demo.py`)**:
  - Replaced whitepaper/academic styling with a clean fintech control plane modeled on Modern Treasury Ledgers, Stripe Billing Credits, Talon.One, and Blnk Finance (`#FFFFFF` / `#F8FAFC` surfaces, `#0F172A` left sidebar, single-row top bar, `tabular-nums` currency alignment, emerald/blue/amber/red status pills, and optional dark theme toggle).
  - Reorganized the web application into **6 clean operational console views** with full `中文 / EN` parity (`?lang=zh|en`) and URL tab routing (`?tab=overview|accounts|journal|campaigns|clawbacks|reconciliation`):
    1. **Overview (`?tab=overview`)**: 4 KPI cards (`Total Credits Granted`, `Redeemed`, `Outstanding Liability`, `Net Reclaimed`), 4 live Quick Actions (`+ Issue $20 Credit`, `Checkout $89 Order`, `Refund & Clawback`, `Hold / Freeze Account`) that mutate live double-entry balances, Recent Journal Activity table, and Liability & Wallet Breakdown.
    2. **Chart of Accounts (`?tab=accounts`)**: Grouped accounts (`LIABILITY · User Credit Wallet`, `EXPENSE · Promo Subsidy`, `ASSET · Platform Funding Pool`, `REVENUE · Settled Orders`, `EQUITY`) displaying live `Pending`, `Posted`, and `Available` balances.
    3. **Journal Entries (`?tab=journal`)**: Searchable immutable double-entry journal list with status filters (`posted`, `pending`, `reversed`) and a **Right-Side Inspector Drawer** showing every Debit/Credit posting line (`Σ Debit == Σ Credit`), `idempotency_key`, `correlation_id`, and structured JSON payload.
    4. **Campaigns & Simulator (`?tab=campaigns`)**: Active promotional campaigns table (`welcome_20`, `q4_vip_cashback`, `referral_25`, `loyalty_2x`, `flash_credit_250`, `social_invite_40`) plus an interactive **Live Checkout Promo Calculator** (cart subtotal `$25–$300`, coupon code, user tier `New / Standard / VIP`, item eligibility, stacked discount & FIFO credit burn order, net margin check, and 1-click ledger posting).
    5. **Clawbacks & Risk (`?tab=clawbacks`)**: Real refund/abuse scenarios (`Self-Referral Ring`, `Split-Order Threshold Gaming`, `Partial Refund Proportional Clawback`, `VIP Goodwill Waiver`) with 1-click `Reverse & Clawback`, `Freeze Balance`, or `Approve Waiver` actions, Reconciliation Exceptions table, and Four-Eyes Approval Queue.
    6. **Reconciliation (`?tab=reconciliation`)**: Live Trial Balance (`Assets + Expenses = Liabilities + Revenue + Equity`, `Difference = $0.00`), 5 invariant health checks, CSV/JSON export, and `Embed Kernel SDK` modal trigger.
- **Packaging & Verification (`pyproject.toml`, `package.json`, `src/incentive_ledger/__init__.py`, `scripts/capture_screenshots.py`, `tests/test_web_bundle.py`)**:
  - Bumped version to `1.3.0` across Python and Node manifests and exported `__version__ = "1.3.0"`.
  - Expanded Playwright smoke suite across all 6 console tabs, quick actions, Right-Side Inspector Drawer, and ZH/EN toggles; refreshed `1440×900` PNG/WebP screenshots (`hero`, `hero-zh`, `journal-inspector`, `campaigns-calculator`, `reconciliation`).

## [1.2.0] - 2026-12-17

### Changed
- **Visual Identity De-Homogenization — Swiss Double-Entry Archival Bookkeeping (`web/styles.css`, `web/themes.css`, `web/src/charts.ts`, `web/src/tabs/facts.ts`)**:
  - Replaced generic SaaS blue styling with warm archival ledger paper (`#F8F7F2`), deep forest-green masthead & balance bar (`#14362B`), crisp burgundy clawback/debit accents (`#991B1B`), sage-emerald verified accents (`#065F46`), ruled hairline double-entry accounting tables, and serif ledger headings paired with tabular monospace numbers.
  - Preserved theme switcher and full `中文 / EN` bilingual parity (`?lang=zh|en`) inside a clean single-row responsive header.
- **Embeddable Kernel Modal & Open-Source Packaging (`web/src/app.ts`, `pyproject.toml`, `package.json`, `CONTRIBUTING.md`, `SECURITY.md`)**:
  - Added the **Embed Kernel / CLI Verify** modal (`#embedKernelModal`) with 1-click copy buttons for `PYTHONPATH=src python3 -m incentive_ledger verify` and the Python `IncentiveKernel` snippet.
  - Added `CONTRIBUTING.md`, `SECURITY.md`, and structured GitHub issue templates.

## [1.1.0] - 2026-12-14

### Changed
- **Architecture & Bilingual UI (`web/`, `scripts/build_demo.py`, `docs/index.html`)**:
  - Reorganized the web console into four non-overlapping views with full `中文 / EN` bilingual parity (`?lang=zh|en`).
  - Added counterfactual `Treatment vs Control` lift chart, ROI waterfall, and constrained budget simulator.

## [1.0.0] - 2026-12-14

### Added
- **Four-Ledger Double-Entry Kernel (`src/incentive_ledger/ledgers.py`)**: Integer minor-unit (`cents`) and `Decimal`-safe accounting across `CashSettlementFact`, `EntitlementLedger` (FIFO expirable lots), `BudgetLedger` (atomic reserves + auto-pause), and `PriceSnapshotLedger` (`Quote -> Commit -> Charge -> Settle`), verified by `verify_reconciliation()` to `$0.00` drift.
- **Tri-Timestamp Ingestion & Pluggable Attribution (`src/incentive_ledger/attribution.py`)**: Strict separation of `occurred_at`, `received_at`, and `decided_at`, `LastClickPlugin`, `InviteCodePlugin`, `TieredReferralPlugin`, read-only `MultiTouchMeasurementPlugin`, and quarantine routing into typed `ReconciliationDiff` items.
- **Explainable Risk Governance & Proportional Clawback (`src/incentive_ledger/risk.py`, `clawback.py`)**: Velocity, device/IP/payment cluster, and self-referral cycle detection; proportional partial-refund clawbacks freezing/reversing unspent lots first and raising `clawback_deficit` diffs for pre-spent rewards.
- **Deterministic 6-Campaign Simulation & CLI (`src/incentive_ledger/demo_gen.py`, `cli.py`)**: 30-day 402-event simulation across 6 scenarios with `treatment - control` P&L and constrained budget optimization.
- **Read + Proposal-Only MCP/Agent Adapter (`src/incentive_ledger/proposals.py`, `AGENTS.md`, `SKILL.md`)**: Diagnostic queries and `PENDING_APPROVAL` proposal queue enforcing four-eyes human sign-off (`approver_id != proposer_id`).
