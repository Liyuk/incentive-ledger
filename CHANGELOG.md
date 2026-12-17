# Changelog

All notable changes to `incentive-ledger` will be documented in this file.

## [1.2.0] - 2026-12-17

### Changed
- **Visual Identity De-Homogenization — Swiss Double-Entry Archival Bookkeeping (`web/styles.css`, `web/themes.css`, `web/src/charts.ts`, `web/src/tabs/facts.ts`)**:
  - Replaced generic SaaS blue styling with warm archival ledger paper (`#F8F7F2`), deep forest-green masthead & balance bar (`#14362B`), crisp burgundy clawback/debit accents (`#991B1B`), sage-emerald verified accents (`#065F46`), ruled hairline double-entry accounting tables, and serif ledger headings paired with tabular monospace numbers.
  - Preserved theme switcher (`Swiss Archival Bookkeeping (Default)`, `Linear Dark`, `FT Retro Ledger`, `E-Ink Monochrome`) and full `中文 / EN` bilingual parity (`?lang=zh|en`) inside a clean single-row responsive header.
  - Removed developer/demo chrome noise (`Seed 20261214`, `种子 20261214`, `Zero external CDN`, `零外部 CDN`) from visible header and balance bar copy.
- **Interactive Accounting Whitepaper + Embeddable Kernel Framing (`web/src/app.ts`, `scripts/build_demo.py`)**:
  - Reframed the standalone web surface as both an **Interactive Accounting Whitepaper** and an **Embeddable Zero-Dependency Python Double-Entry Kernel**.
  - Added the **Embed Kernel / CLI Verify** modal (`#embedKernelModal`) with 1-click copy buttons for `PYTHONPATH=src python3 -m incentive_ledger verify` and a verified zero-dependency Python `IncentiveKernel` API integration snippet.
- **Open-Source Packaging & Repository Governance (`pyproject.toml`, `package.json`, `CONTRIBUTING.md`, `SECURITY.md`, `.github/ISSUE_TEMPLATE/`)**:
  - Bumped `pyproject.toml`, `package.json`, and `package-lock.json` to `1.2.0`; added `[project.urls]`, PyPI `classifiers`, and `keywords` to `pyproject.toml`.
  - Added `CONTRIBUTING.md`, `SECURITY.md`, and structured GitHub issue templates (`ledger-invariant-case.yml`, `bug-report.yml`, `config.yml`).
  - Re-verified all 4 tabs and modal interactions in headless Chromium with zero console/page errors and refreshed 1440×900 PNG/WebP screenshots (`cwebp -q 85`).

## [1.1.0] - 2026-12-14

### Changed
- **Strict MECE 4-Layer Information Architecture (`web/`, `scripts/build_demo.py`, `docs/index.html`)**: Eliminated previous cross-tab overlap by reorganizing the workbench around Liyuk's `Fact / Decision / Measurement` boundary thesis:
  - **Tab 1 · Fact Layer (`?tab=facts`)**: Pure S-grade deterministic accounting facts (`CashSettlementFact`, `EntitlementLedger` FIFO lots, `BudgetLedger` pools, `PriceSnapshot` receipts, and 5-invariant `$0.00` Conservation Proof) with zero probabilistic or causal attribution estimates.
  - **Tab 2 · Decision Layer (`?tab=decisions`)**: Forward policy execution — pluggable attribution (`LastClickPlugin`, `InviteCodePlugin`, `TieredReferralPlugin`) + immutable bindings, campaign rule-version pinning & stacking exclusivity / budget guardrails (`IneligibilityLog`), and explainable risk decisions (`allow | review | block | freeze` + `rule_version` + `expected_risk_cost`).
  - **Tab 3 · Exception & Clawback Layer (`?tab=exceptions`)**: Live Adversarial Event Injector, Tri-Timestamp Quarantine Queue (`duplicate_event`, `window_late`, `reattribution_conflict`), proportional partial-refund clawbacks & `clawback_deficit` causal traces, and the Four-Eyes `PENDING_APPROVAL` proposal queue.
  - **Tab 4 · Measurement Layer (`?tab=measurement`)**: Strictly isolated M-grade causal evaluation featuring an explicit read-only boundary badge, `Treatment vs Control` lift chart, **ROI Waterfall** (`net_incremental_profit`), diminishing-returns risk-constrained budget allocation simulator, and read-only `MultiTouchMeasurementPlugin` snapshots.
- **Full `中文 / EN` Bilingual UI (`web/src/i18n.ts`, `?lang=zh|en`)**: Added header `中文 / EN` switcher and URL `?lang=zh|en` support translating all 4 MECE tabs, header badges, KPI cards, invariant check labels, table columns, journal statuses, adversarial logs, proposal controls, and SVG charts.
- **Documentation & Visual Proof (`docs/PROJECT_STORY.md`, `README.md`, `README.zh-CN.md`, `scripts/capture_screenshots.py`)**: Realigned documentation narrative around the 4 MECE layers, updated Playwright E2E smoke assertions, and captured 1440×900 PNG/WebP screenshots (`hero.png`, `hero-zh.png`, `adversarial-simulator.png`, `measurement-layer.png`).

## [1.0.0] - 2026-12-14

### Added
- **Four-Ledger Double-Entry Kernel (`src/incentive_ledger/ledgers.py`)**: Integer minor-unit (`cents`) and `Decimal`-safe accounting across `CashSettlementFact`, `EntitlementLedger` (FIFO expirable lots), `BudgetLedger` (atomic reserves + auto-pause), and `PriceSnapshotLedger` (`Quote -> Commit -> Charge -> Settle`), verified by `verify_reconciliation()` to `$0.00` drift.
- **Tri-Timestamp Ingestion & Pluggable Attribution (`src/incentive_ledger/attribution.py`)**: Strict separation of `occurred_at`, `received_at`, and `decided_at`, `Fact`/`Decision`/`Measurement` isolation, `LastClickPlugin`, `InviteCodePlugin`, `TieredReferralPlugin`, read-only `MultiTouchMeasurementPlugin`, and quarantine routing into typed `ReconciliationDiff` items.
- **Explainable Risk Governance & Proportional Clawback (`src/incentive_ledger/risk.py`, `clawback.py`)**: Velocity, device/IP/payment cluster, and self-referral cycle detection emitting `{risk_score, risk_reasons, rule_version, decision, expected_risk_cost}`; proportional partial-refund clawbacks freezing/reversing unspent lots first and raising `clawback_deficit` diffs for pre-spent rewards.
- **Deterministic 6-Campaign Simulation & CLI (`src/incentive_ledger/demo_gen.py`, `cli.py`)**: `Seed = 20261214`, 30-day 402-event simulation across 6 scenarios (`CMP-REFERRAL-CASHBACK`, `CMP-FIRST-ORDER-TIER`, `CMP-DOUBLE-POINTS`, `CMP-FLASH-POOL`, `CMP-FRAUD-RING`, `CMP-CLAWBACK-CASCADE`) with `treatment - control` P&L and constrained budget optimization.
- **Read + Proposal-Only MCP/Agent Adapter (`src/incentive_ledger/proposals.py`, `AGENTS.md`, `SKILL.md`)**: Diagnostic queries and `PENDING_APPROVAL` proposal queue enforcing four-eyes human sign-off (`approver_id != proposer_id`).
- **Standalone Zero-CDN Interactive Sandbox (`web/`, `scripts/build_demo.py`, `docs/index.html`)**: Strict TypeScript (`noImplicitAny`, `noUnusedLocals`) 4-tab web dashboard featuring Executive Reconciliation, Two-Entrance Evidence Explorer, Live Adversarial Event Injector, and Pools/Risk/Governance Queue.
