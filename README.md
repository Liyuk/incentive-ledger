# `incentive-ledger`

[![CI](https://github.com/Liyuk/incentive-ledger/actions/workflows/ci.yml/badge.svg)](https://github.com/Liyuk/incentive-ledger/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Python 3.12 Stdlib](https://img.shields.io/badge/Python-3.12%20Zero--Dep-3776ab.svg)](./pyproject.toml)
[![TypeScript Strict](https://img.shields.io/badge/TypeScript-Strict%20Zero--CDN-3178c6.svg)](./tsconfig.json)

**Auditable growth & incentive boundary kernel:** four-ledger separation (`CashSettlementFact`, `EntitlementLedger`, `BudgetLedger`, `PriceSnapshot`), tri-timestamp attribution quarantine, explainable fraud governance, proportional partial-refund clawbacks, counterfactual unit economics, and **`$0.00` ledger conservation** — with a zero-CDN interactive TypeScript adversarial sandbox.

**[Live Interactive Demo (GitHub Pages)](https://liyuk.github.io/incentive-ledger/)** · **[中文文档](./README.zh-CN.md)** · **[Competitive Landscape](./docs/COMPETITIVE_LANDSCAPE.md)** · **[v1.0.0 Release](https://github.com/Liyuk/incentive-ledger/releases/tag/v1.0.0)**

---

## Interactive Sandbox Tour

### 1. Executive Reconciliation & Counterfactual Unit Economics (`?tab=economics`)
*Hard `$0.00` conservation proof across 5 invariant checks, `treatment - control` causal P&L across 6 campaigns, and a diminishing-returns risk-constrained budget optimizer.*

![Incentive Ledger Executive Reconciliation & Unit Economics](docs/screenshots/hero.png)

### 2. Two-Entrance Ledger Journal & Evidence Timeline (`?tab=ledgers`)
*Drill down into any user's causal chain (`Fact -> Attribution -> Risk -> Budget -> FIFO Lot -> ReconciliationDiff`) to answer "Why did these 200 points disappear?" or trace partial-refund deficits.*

![Two-Entrance Ledger Reconciliation & Evidence Timeline](docs/screenshots/ledger-reconciliation.png)

### 3. Live Adversarial Event Injector (`?tab=simulator`)
*Trigger duplicate webhook replays, 108-hour late `v1 -> v2` conversions, re-attribution hijacks, self-referral fraud rings, 50% partial refunds with pre-spent points, and budget cap exhaustions live in the browser while holding `$0.00` drift.*

![Live Adversarial Event Injector & Mutation Log](docs/screenshots/adversarial-simulator.png)

---

## Why This Exists

Promotion and referral infrastructure breaks when treated as a "campaign admin panel with a discount table." Two complementary blind spots leave engineering and finance teams stuck:

- **Financial core ledgers** (`TigerBeetle`, `Formance`, `Blnk`, `Fragment`) excel at atomic transfers, yet know nothing about `occurred_at` vs. `received_at` attribution windows, immutable `rule_version` snapshots, device-cluster fraud holds, or counterfactual `treatment - control` uplift.
- **Promotion & referral tools** (`Voucherify`, `Talon.One`, `OfferKit`, `Medusa`, `Rewardful`) model rules and discounts, yet routinely collapse user entitlements and platform marketing budgets into one `credit` balance, omit order-cancellation reversals, or charge `$650–$2,500+/mo` while holding customer events in external vendor clouds.

`incentive-ledger` implements a **decoupled boundary manager**: source systems keep ownership of orders and payments, while the kernel converts settled facts into versioned, risk-governed, `$0.00`-reconciled incentives and typed reconciliation work items.

```mermaid
flowchart LR
    Src["Source Systems\n(Account, Order/Payment, Channels)"] --> Gate["Tri-Timestamp Gate\n(occurred_at / received_at / decided_at)"]
    Gate -- "Duplicate / Late / Re-Attribution" --> Diffs["ReconciliationDiff Queue\n(open -> adjusted | dismissed)"]
    Gate -- "Accepted Fact" --> Attr["Pluggable Attribution & Risk\n(allow | review | block | freeze)"]
    Attr --> Four["Four-Ledger Value Plane\n(CashFacts | Entitlements | Budget | PriceSnapshot)"]
    Four --> Clawback["Proportional Refund Clawback\n(Freeze Unspent -> Reverse -> Deficit Diff)"]
    Four --> Econ["Counterfactual P&L & Optimizer\n(Treatment - Control)"]
    Four --> MCP["Read + Proposal-Only MCP / UI\n(Four-Eyes Human Approval)"]
```

---

## Five Core Differentiators

1. **Four-Ledger Double-Entry Kernel (`src/incentive_ledger/ledgers.py`)**
   - Integer minor-unit (`cents`) & `Decimal`-exact arithmetic — passing `float` raises `TypeError`.
   - `CashSettlementFact` (read-only payment/refund truth), `EntitlementLedger` (FIFO expirable lots enforcing `available = granted + adjusted - used - expired - frozen - reversed`), `BudgetLedger` (`available = allocated - committed_outstanding - spent_realized - frozen + returned` with atomic cap auto-pause), and `PriceSnapshot` (`Quote -> Commit -> Charge -> Settle` with exclusivity groups & caps).
   - `verify_reconciliation()` replays every journal entry and asserts **`$0.00` cross-ledger drift**.

2. **Tri-Timestamp Ingestion Gate & Pluggable Attribution (`src/incentive_ledger/attribution.py`)**
   - Separates `occurred_at`, `received_at`, and `decided_at`; always resolves `CampaignVersion` at `occurred_at`.
   - Separates deterministic `FACT` and replayable `DECISION` numbers from probabilistic `MEASUREMENT` (`MultiTouchMeasurementPlugin`), blocking `MEASUREMENT` weights from touching S-grade ledgers (`LedgerBoundaryViolationError`).
   - Routes duplicate callbacks, late-window conversions, and external re-attribution reversals into typed `ReconciliationDiff` items without overwriting original facts or immutable `A -> B` bindings.

3. **Explainable Risk Governance & Proportional Partial-Refund Clawbacks (`risk.py`, `clawback.py`)**
   - Evaluators (velocity bursts, device/payment clusters, self-referral cycle detection `A -> B -> C -> A`) emit `{risk_score, risk_reasons, rule_version, decision, expected_risk_cost}` without ever erasing valid paid cash orders.
   - Partial refunds compute exact `Decimal` refund ratios, freeze/reverse unspent lots first, return uncommitted liability to `BudgetLedger`, and emit a typed `clawback_deficit` `ReconciliationDiff` when a user already spent part of the reward.

4. **Deterministic 6-Campaign Simulation (`Seed = 20261214`) & Standalone Zero-CDN Sandbox**
   - **30 days · 402 events · 226 CashFacts · 185 Grants/Lots · 601 PriceSnapshots · 8 ReconciliationDiffs · `$0.00` drift**:
     - `CMP-REFERRAL-CASHBACK`: Tiered referral cashback, duplicate webhook replays, and paid-search re-attribution conflicts.
     - `CMP-FIRST-ORDER-TIER`: `v1` (`$15` off `$100+`) → `v2` (`$20` off `$120+`) rule rollout + `108h` late `v1` conversion quarantine + exclusivity conflict guard.
     - `CMP-DOUBLE-POINTS`: FIFO expirable points (`u_points_fifo`: `5,000` granted, `1,800` consumed, `200` expired from Lot 1, `3,000` active in Lot 2).
     - `CMP-FLASH-POOL`: `$2,500.00` cap hitting exact `$0.00` available and auto-pausing cleanly.
     - `CMP-FRAUD-RING`: Multi-account device/IP cluster & referral loop held in `FREEZE` (`$200.00` frozen) while keeping `$34,239.00` gross GMV facts intact.
     - `CMP-CLAWBACK-CASCADE`: `u_clawback_demo` (`$200` order → `4,000` pts → `2,500` pts spent → `50%` refund → `1,500` unspent pts reversed + `$5.00` `clawback_deficit` diff).
   - **Aggregate Simulation Proof:** `$34,239.00` Gross Settled GMV, `$7,698.04` Net Incremental Profit (`treatment - control`), `$1,474.00` Realized Subsidy, `$4,700.00` Committed Liability, `$18,626.00` Available across `$25,000.00` allocated pools, **`$0.00` Drift**.

5. **Read + Proposal-Only MCP / Agent Surface (`proposals.py`, `AGENTS.md`, `SKILL.md`)**
   - Safe diagnostic tools (`trace_entitlement_timeline`, `explain_ineligibility`, `inspect_reconciliation_diffs`, `simulate_budget_impact`) plus proposal tools (`propose_manual_adjustment`, `propose_campaign_version`, `propose_review_resolution`) that write `PENDING_APPROVAL` drafts requiring distinct four-eyes human sign-off (`approver_id != proposer_id`).

---

## Quickstart

Zero Python `pip` dependencies (Python `>=3.12` stdlib only); Node `24` + single `typescript` devDependency for the browser sandbox.

```bash
git clone https://github.com/Liyuk/incentive-ledger.git
cd incentive-ledger

# 1. Run Python unit & integration tests (16 tests)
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

Full verified 2026-12 matrix (with live stars, pricing, and citations) lives in [`docs/COMPETITIVE_LANDSCAPE.md`](./docs/COMPETITIVE_LANDSCAPE.md).

| System | Positioning | Reversals / Partial Refunds | 4-Ledger Separation & `$0.00` Proof | Tri-Timestamp & Re-Attribution Quarantine | Counterfactual P&L & Risk Cost |
| --- | --- | --- | --- | --- | --- |
| **Voucherify / Talon.One** | Commercial SaaS promo/loyalty engines (`$650+/mo` / enterprise) | Partial/API-dependent | No committed-vs-realized 4-ledger | Limited external webhook lag control | No counterfactual holdout P&L |
| **TigerBeetle / Formance / Blnk** | High-TPS / Numscript financial ledgers | Generic compensating transfers | Financial accounts only (no promo rules) | No attribution windows or rule versions | No marketing risk or unit economics |
| **OfferKit** | MIT TS agent-first promo engine | Explicitly omitted (*no rollback endpoint*) | Balance ledger only | Basic referrals | No counterfactual ROI |
| **Medusa / Saleor** | Headless commerce frameworks | Tied to framework checkout/order flows | Coupled to commerce ORM models | No cross-system quarantine diff queue | No incremental lift model |
| **`incentive-ledger` (MIT)** | **Python 3.12 boundary kernel + TS adversarial sandbox** | **Proportional clawbacks + `clawback_deficit` diffs** | **Cash / Entitlement / Budget / PriceSnapshot (`$0.00` drift)** | **3 clocks + immutable bindings + quarantine** | **`treatment - control` P&L + `expected_risk_cost`** |

### Who Should NOT Use This

- **Need 100k+ TPS distributed financial consensus or fiat/ACH clearing?** Use **TigerBeetle**, **Formance Ledger**, **Fragment**, or **Modern Treasury**.
- **Need turnkey SaaS affiliate portals, creator discovery, and W-9/1099 tax payouts?** Use **RefRef**, **Rewardful**, **Dub Partners**, or **PartnerStack**.
- **Need a full headless storefront with carts, inventory, and shipping?** Use **Medusa** or **Saleor**.
- **Need metered usage invoicing and subscription dunning?** Use **Lago**, **Kill Bill**, or **Stigg**.

---

## License

MIT © 2026 [Liyuk](https://github.com/Liyuk)
