# `incentive-ledger`

[![CI](https://github.com/Liyuk/incentive-ledger/actions/workflows/ci.yml/badge.svg)](https://github.com/Liyuk/incentive-ledger/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Python 3.12 Stdlib](https://img.shields.io/badge/Python-3.12%20Zero--Dep-3776ab.svg)](./pyproject.toml)
[![TypeScript Strict](https://img.shields.io/badge/TypeScript-Strict%20Zero--CDN-3178c6.svg)](./tsconfig.json)

**Auditable growth & incentive boundary kernel organized as a strict MECE 4-layer architecture:** deterministic S-grade Fact Layer (`CashSettlementFact`, `EntitlementLedger`, `BudgetLedger`, `PriceSnapshot`), forward Decision Layer (pluggable attribution, stacking exclusivity, explainable risk), Exception & Clawback Layer (tri-timestamp quarantine, proportional partial-refund clawbacks, four-eyes `PENDING_APPROVAL` queue, live adversarial injector), and strictly isolated read-only M-grade Measurement Layer — with full **`中文 / EN` bilingual UI** (`?lang=zh|en`) and **`$0.00` ledger conservation**.

**[Live Interactive Demo (GitHub Pages)](https://liyuk.github.io/incentive-ledger/)** · **[中文交互演示 (?lang=zh)](https://liyuk.github.io/incentive-ledger/?lang=zh)** · **[中文文档](./README.zh-CN.md)** · **[Competitive Landscape](./docs/COMPETITIVE_LANDSCAPE.md)** · **[v1.1.0 Release](https://github.com/Liyuk/incentive-ledger/releases/tag/v1.1.0)**

---

## Strict MECE 4-Layer Architecture

`incentive-ledger` enforces Liyuk's `Fact / Decision / Measurement` boundary thesis so accounting truth, forward policy execution, exception recovery, and causal ROI measurement never collide:

```mermaid
flowchart LR
    Src["Source Systems\n(Account, Order/Payment, Channels)"] --> L2["2. Decision Layer\n(Pluggable Attribution | Exclusivity | Risk Rules)"]
    L2 -- "Accepted Grant / Settle" --> L1["1. Fact Layer (S-Grade)\n(CashFacts | Entitlements FIFO | Budget | PriceSnapshot)"]
    L2 -- "Duplicate / Late / Re-Attribution / Fraud" --> L3["3. Exception & Clawback Layer\n(Quarantine Diffs | Proportional Clawback | Four-Eyes Queue)"]
    L1 -- "Partial Refund" --> L3
    L3 -- "Approved Adjustment / Reversal" --> L1
    L1 -. "Read-Only Snapshot (Zero Ledger Writes)" .-> L4["4. Measurement Layer (M-Grade)\n(Treatment-Control P&L | ROI Waterfall | Budget Simulator)"]
```

### 1. Fact Layer / 事实账本层 (`?tab=facts`)
*S-grade deterministic accounting facts ONLY — `CashSettlementFact`, `EntitlementLedger` (FIFO expirable lots), `BudgetLedger` pools, `PriceSnapshot` receipts (`Quote -> Commit -> Charge -> Settle`), and the 5-invariant `$0.00` Conservation Proof table. Zero probabilistic or causal attribution estimates.*

![Incentive Ledger Fact Layer (EN)](docs/screenshots/hero.png)

*Full native `中文 / EN` toggle (`?lang=zh|en`) across all 4 MECE tabs, headers, KPI cards, conservation checks, journal columns, and SVG charts:*

![Incentive Ledger Fact Layer (ZH)](docs/screenshots/hero-zh.png)

### 2. Decision Layer / 决策规则层 (`?tab=decisions`)
*Forward policy execution ONLY — pluggable attribution (`LastClickPlugin`, `InviteCodePlugin`, `TieredReferralPlugin`) producing immutable `A -> B` bindings, campaign rule-version pinning by `occurred_at`, stacking exclusivity (`exclusivity_group`) & budget cap guardrails (`IneligibilityLog`), and explainable risk decisions (`allow | review | block | freeze` + `rule_version` + `expected_risk_cost`).*

### 3. Exception & Clawback Layer / 异常追回与对抗层 (`?tab=exceptions`)
*Everything that goes wrong or needs human/audit action — tri-timestamp quarantine (`duplicate_event`, `window_late`, `reattribution_conflict`), proportional partial-refund clawbacks & `clawback_deficit` diffs, four-eyes `PENDING_APPROVAL` proposal queue (`approver_id != proposer_id`), and the live browser Adversarial Event Injector.*

![Exception & Clawback Layer: Live Adversarial Event Injector & Quarantine Queue](docs/screenshots/adversarial-simulator.png)

### 4. Measurement Layer / 经营度量层 (`?tab=measurement`)
*Strictly isolated M-grade causal evaluation with an explicit read-only boundary (`NumberCategory.MEASUREMENT` -> `LedgerBoundaryViolationError` blocks ledger writes) — holdout `Treatment vs Control` incremental profit (`$7,698.04`), ROI waterfall, diminishing-returns risk-constrained budget allocation simulator, and read-only `MultiTouchMeasurementPlugin` snapshots.*

![Measurement Layer: Read-Only Boundary, Lift Chart & ROI Waterfall](docs/screenshots/measurement-layer.png)

---

## Why This Exists

Promotion and referral infrastructure breaks when treated as a "campaign admin panel with a discount table." Two complementary blind spots leave engineering and finance teams stuck:

- **Financial core ledgers** (`TigerBeetle`, `Formance`, `Blnk`, `Fragment`) excel at atomic transfers, yet know nothing about `occurred_at` vs. `received_at` attribution windows, immutable `rule_version` snapshots, device-cluster fraud holds, or counterfactual `treatment - control` uplift.
- **Promotion & referral tools** (`Voucherify`, `Talon.One`, `OfferKit`, `Medusa`, `Rewardful`) model rules and discounts, yet routinely collapse user entitlements and platform marketing budgets into one `credit` balance, omit order-cancellation reversals, or charge `$650–$2,500+/mo` while holding customer events in external vendor clouds.

---

## Deterministic 30-Day Simulation (`Seed = 20261214`)

- **402 events · 226 CashFacts · 185 Grants/Lots · 601 PriceSnapshots · 8 ReconciliationDiffs · `$0.00` drift** across 6 scenarios:
  - `CMP-REFERRAL-CASHBACK`: Tiered referral cashback, duplicate webhook suppression, and paid-search re-attribution quarantine.
  - `CMP-FIRST-ORDER-TIER`: `v1` (`$15` off `$100+`) → `v2` (`$20` off `$120+`) rollout + `108h` late `v1` conversion quarantine + exclusivity guard.
  - `CMP-DOUBLE-POINTS`: FIFO expirable points (`u_points_fifo`: `5,000` granted, `1,800` consumed, `200` expired in Lot 1, `3,000` active in Lot 2).
  - `CMP-FLASH-POOL`: `$2,500.00` cap hitting exact `$0.00` available and auto-pausing cleanly.
  - `CMP-FRAUD-RING`: Multi-account device/IP cluster & `A -> B -> C -> A` self-referral loop held in `FREEZE` (`$200.00` frozen) while keeping `$34,239.00` gross GMV facts intact.
  - `CMP-CLAWBACK-CASCADE`: `u_clawback_demo` (`$200` order → `4,000` pts → `2,500` pts spent → `50%` refund → `1,500` unspent pts reversed + `$5.00` `clawback_deficit` diff).
- **Aggregate Proof:** `$34,239.00` Gross Settled GMV (`$340.00` refunds), `$25,000.00` Allocated (`$18,626.00` Available, `$4,700.00` Committed, `$1,474.00` Realized, `$200.00` Frozen), `$7,698.04` Net Incremental Profit (`Treatment - Control`), **`$0.00` Four-Ledger Drift**.

---

## Quickstart

Zero Python `pip` dependencies (Python `>=3.12` stdlib only); Node `24` + single `typescript` devDependency for the browser sandbox.

```bash
git clone https://github.com/Liyuk/incentive-ledger.git
cd incentive-ledger

# 1. Run Python unit & integration tests
PYTHONPATH=src python3 -m unittest discover -s tests -v

# 2. Run deterministic 6-campaign CLI simulation & $0.00 conservation check
PYTHONPATH=src python3 -m incentive_ledger demo
PYTHONPATH=src python3 -m incentive_ledger verify

# 3. Trace specific edge cases & diff queue
PYTHONPATH=src python3 -m incentive_ledger trace u_clawback_demo
PYTHONPATH=src python3 -m incentive_ledger trace u_points_fifo
PYTHONPATH=src python3 -m incentive_ledger diffs --status open

# 4. Typecheck & rebuild standalone zero-CDN docs/index.html
npm ci
npm run typecheck
npm run build:demo
```

---

## Competitor Snapshot & Scope Boundaries

Full verified 2026-12 matrix lives in [`docs/COMPETITIVE_LANDSCAPE.md`](./docs/COMPETITIVE_LANDSCAPE.md).

| System | Positioning | Reversals / Partial Refunds | 4-Ledger Separation & `$0.00` Proof | Tri-Timestamp & Re-Attribution Quarantine | Counterfactual P&L & Risk Cost |
| --- | --- | --- | --- | --- | --- |
| **Voucherify / Talon.One** | Commercial SaaS promo/loyalty engines (`$650+/mo` / enterprise) | Partial/API-dependent | No committed-vs-realized 4-ledger | Limited external webhook lag control | No counterfactual holdout P&L |
| **TigerBeetle / Formance / Blnk** | High-TPS / Numscript financial ledgers | Generic compensating transfers | Financial accounts only (no promo rules) | No attribution windows or rule versions | No marketing risk or unit economics |
| **OfferKit** | MIT TS agent-first promo engine | Explicitly omitted (*no rollback endpoint*) | Balance ledger only | Basic referrals | No counterfactual ROI |
| **Medusa / Saleor** | Headless commerce frameworks | Tied to framework checkout/order flows | Coupled to commerce ORM models | No cross-system quarantine diff queue | No incremental lift model |
| **`incentive-ledger` (MIT)** | **Python 3.12 boundary kernel + TS MECE sandbox** | **Proportional clawbacks + `clawback_deficit` diffs** | **Cash / Entitlement / Budget / PriceSnapshot (`$0.00` drift)** | **3 clocks + immutable bindings + quarantine** | **`treatment - control` P&L + ROI waterfall** |

### Who Should NOT Use This

- **Need 100k+ TPS distributed financial consensus or fiat/ACH clearing?** Use **TigerBeetle**, **Formance Ledger**, **Fragment**, or **Modern Treasury**.
- **Need turnkey SaaS affiliate portals, creator discovery, and W-9/1099 tax payouts?** Use **RefRef**, **Rewardful**, **Dub Partners**, or **PartnerStack**.
- **Need a full headless storefront with carts, inventory, and shipping?** Use **Medusa** or **Saleor**.
- **Need metered usage invoicing and subscription dunning?** Use **Lago**, **Kill Bill**, or **Stigg**.

---

## License

MIT © 2026 [Liyuk](https://github.com/Liyuk)
