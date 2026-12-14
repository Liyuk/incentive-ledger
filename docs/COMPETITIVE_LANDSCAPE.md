# Competitive Landscape & Architecture Scoping: `incentive-ledger`

> **Research Date:** 2026-12-14  
> **Repository Slug:** `incentive-ledger` (`https://github.com/Liyuk/incentive-ledger`)  
> **Primary Source Essays:**  
> - *"一个营销活动是怎样变成增长系统的：从交易事实到可审计权益"* (`referral-rewards-fraud-control`)  
> - *"数据中心不是报表：从数据生产到业务判断"* (`data-center-revenue-design`)

---

## 1. Source Thesis & Explicit Non-Goals

### 1.1 Core Engineering & Product Thesis

A production growth and promotion system fails when treated as a "campaign admin panel with a discount table." Instead, it is fundamentally a **boundary manager (`边界管理器`)** sitting between internal source-of-truth systems (Account/Identity, Order/Payment, Product Usage, Entitlements) and external touchpoint channels:

1. **Strict Ownership & Decoupled Bounded Context**
   - Internal source systems own **facts**: Identity owns users/consent; Order/Payment owns paid/settled/refunded status; Product owns verified usage; Entitlements own wallet/quota projections; External channels own touchpoints and delivery attempts.
   - The growth layer owns **versioned campaign rules, eligibility, risk governance, and reward decisions** — connected via normalized events (`InboundEvent`) and idempotent commands (`GrantOrder`), never via shared-table reads or direct `UPDATE balance` mutations.
   - Four architectural planes organize this boundary: **Fact Plane** (`Identity`, `Event`, `CashSettlementFact`), **Decision Plane** (`Attribution`, `CampaignVersion`, `Qualification`, `Risk`, `Experiment`), **Value Plane** (`BudgetPool`, `GrantOrder`, `EntitlementLedger`, `PriceSnapshot`), and **Evidence Plane** (`Append-only Journals`, `Measurement`, `ReconciliationDiff`).

2. **Four-Ledger Separation — Never Collapse Everything into `credit`**
   - **`CashSettlementFact` (`现金账`)**: Read-only payment, settlement, refund, and chargeback facts ingested from settled payment webhooks — never written to by promo logic and never erased by marketing risk rules.
   - **`EntitlementLedger` (`权益账`)**: Points, cashback, scoped coupons, API quotas, and service terms tracked with FIFO expirable lots and append-only entries enforcing `available = granted + adjusted - used - expired - frozen - reversed`.
   - **`BudgetLedger` (`营销预算账`)**: Platform marketing pools enforcing `available_budget = allocated - committed_outstanding - spent_realized - frozen + returned`, distinguishing issued liabilities (`committed_outstanding`) from realized subsidy (`spent_realized`) and auto-pausing campaigns when caps are hit.
   - **`PriceSnapshot` (`算价快照`)**: Separates `Quote -> Commit -> Charge -> Settle`, pinning exact `rule_version`, exclusivity groups, and discount caps so retries never recompute historical orders under newer rules.

3. **Tri-Timestamp Ingestion Gate & Pluggable Attribution**
   - Every external event carries `external_event_id`, `occurred_at`, `received_at`, `decided_at`, and `schema_version`. Eligibility windows and rule versions resolve against `occurred_at`, while ingestion lag (`received_at - occurred_at`) is explicitly measured.
   - **Fact vs. Decision vs. Measurement** numbers never share one field: probabilistic `MultiTouchMeasurementPlugin` weights (`NumberCategory.MEASUREMENT`) are strictly read-only and blocked from mutating S-grade ledgers.
   - Duplicate callbacks, late-arriving conversions, schema failures, and external re-attribution reversals route into a persistent typed **`ReconciliationDiff` queue** (`duplicate_event`, `window_late`, `reattribution_conflict`, `clawback_deficit`, `amount_mismatch`, `state_mismatch`).

4. **Explainable Risk Governance & Proportional Partial-Refund Clawbacks**
   - Risk evaluation emits structured, replayable records (`risk_score`, `risk_reasons`, `rule_version`, `decision: allow | review | block | freeze`, `action_expiry`) plus two-sided `expected_risk_cost = abuse_probability * exposed_budget + false_positive_probability * lost_customer_value`.
   - Partial refunds freeze unspent entitlements first, append immutable negative `REVERSE` entries, return recovered commitments to `BudgetLedger`, and emit a typed `clawback_deficit` `ReconciliationDiff` whenever the user already spent part of the reward.

5. **Counterfactual Unit Economics & Read/Proposal-Only Agent Surface**
   - Evaluates `exposed -> engaged -> eligible -> granted -> redeemed -> retained` against `treatment` vs. `control` cohorts (`incremental_profit`) and optimizes multi-campaign budgets under diminishing returns and risk ceilings.
   - Exposes read/diagnostic tools and `PENDING_APPROVAL` proposal drafts requiring explicit four-eyes human sign-off (`approver_id != proposer_id`).

### 1.2 Explicit Non-Goals

`incentive-ledger` deliberately will **NOT** try to become:
- **A PSP, bank-rail processor, or regulated money transmitter** (no card acquiring, ACH rails, or KYB/KYC — it consumes settled payment/refund facts).
- **A full headless e-commerce platform or checkout CMS** (no SKU catalogs, inventory, shipping rates, or storefront templates).
- **An outbound messaging / CRM / CDP sender** (no SMTP/SMS delivery infrastructure).
- **A global B2B affiliate marketplace or tax-compliance payout engine** (no creator discovery network or W-9/W-8BEN/1099-NEC filing).
- **A distributed consensus binary storage engine competing with TigerBeetle at 500k TPS** (targets exact integer minor-unit correctness, boundary enforcement, replayability, and interactive verification).

---

## 2. Competitor Comparison Matrix (Verified 2026-12)

All repository metrics, licenses, commit dates (`pushed_at`), and vendor pricing figures below were verified on **2026-12-14** via `gh api`, `gh search`, and live vendor pricing/documentation pages.

| Name & URL | License / Pricing (2026-12) | Verified 2026-12 Stars / Traction | Core Positioning | Architecture & Deployment Friction | Privacy / Data Boundary | AI Integration | Real Strengths | Real Limitations |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Voucherify**<br>https://www.voucherify.io | Proprietary SaaS;<br>Business **$650/mo** (€600/mo: 25k API calls/mo); Organization **$1,300/mo**; Enterprise custom | Commercial SaaS; Gartner Market Guide featured; MACH 2026 Agent Ready award | API-first incentive optimization platform for coupons, gift cards, loyalty & referrals | Cloud REST API + SDKs + webhook sync + web dashboard; Enterprise adds dedicated AWS clusters | Shared vendor cloud (dedicated AWS cluster restricted to Enterprise); ISO 27001 & GDPR | **Vincent AI Agent** (LangGraph plan-approve-execute-recover) + **Core MCP server** (read-only beta) | Broadest turnkey promo/loyalty/referral modules; Vincent enforces human approval before writes; built-in budget caps | API call ceilings throttle traffic at 25k/mo on Business tier; closed-source cloud custody; no 4-ledger separation or counterfactual `treatment - control` P&L |
| **Talon.One**<br>https://www.talon.one | Proprietary SaaS (acquired by **Adyen** for €750M / $878M, closed July 1, 2026); custom enterprise quote | Commercial SaaS; 270+ enterprise clients (Adidas, Sephora, Nordstrom, Ticketmaster) | Headless enterprise promotion, loyalty, and gamification rule engine tightly pairing with Adyen | Cloud-hosted headless API (170+ endpoints); multi-week enterprise integration with CDP/commerce stacks | Multi-tenant / enterprise cloud (SOC 2, ISO, GDPR); full customer session & cart streams leave your network | **Talon.One MCP server** (closed beta, read-only OAuth 2.0 RBAC, 3 req/s cap) + **UCP** (Beta) | Sub-50ms enterprise rule evaluation at scale; separates Campaign Manager from checkout code | No self-hosted OSS code; opaque enterprise pricing; lacks committed-vs-realized budget ledger & counterfactual holdout economics |
| **Fragment**<br>https://fragment.dev | Proprietary hosted API; Free (`1,000` entries/mo), then **$0.005/entry**, Cards `2.9% + 40¢`, ACH `$0.50–$2.00` | Commercial fintech infra ($19.55M raised); #4 Ledger vendor on Embedded Finance Index 2026 | Hosted GraphQL double-entry ledger, multi-rail payments, and reconciliation API | Hosted GraphQL API in AWS regions; fast developer setup via schemas; zero self-hosting | Cloud-only (SOC 2 Type II & HIPAA); all financial entries stored in Fragment's cloud | Built for **agentic payments** with `llms.txt` + agent quickstart skills | Clean double-entry schemas + automated reconciliation; transparent early-volume pricing | Pure money-movement ledger — zero campaign versioning, zero attribution plugins, zero risk review chains, zero unit-economics/holdout analytics |
| **Rewardful**<br>https://www.rewardful.com | Proprietary SaaS; Starter **$49/mo** (≤$7.5k/mo rev), Growth **$99/mo**, Enterprise **$149+/mo** | Commercial SaaS; 3,000+ SaaS/AI teams | Lightweight SaaS affiliate and customer referral tracking synced to Stripe & Paddle | Low-friction setup (2 JS scripts + Stripe/Paddle OAuth); hosted dashboard | Hosted US SaaS; ingests Stripe/Paddle customer & invoice events; no self-hosted option | **Rewardful Skill for Claude** (advisory Q&A skill); no live MCP control plane | Fast 15-minute setup; auto-adjusts commissions on upgrades, downgrades, cancellations | Revenue caps force plan upgrades; affiliate-only (no coupons, quotas, or multi-ledger entitlements); no immutable rule-version replay |
| **TigerBeetle**<br>https://github.com/tigerbeetle/tigerbeetle | **Apache-2.0** OSS; **TigerBeetle Cloud** launched Aug 2026 (Startup **$2,048/mo**/cluster) | **17,697** GitHub stars (Zig, pushed `2026-12-11`) | Mission-critical distributed OLTP financial transactions database | Clustered binary (`Viewstamped Replication`, 128-byte fixed transfers); must pair with Postgres for metadata | Full local/VPC sovereignty when self-hosted; stores numeric IDs & integer balances only | No official MCP in core repo; community third-party wrappers exist | Unmatched contention-proof double-entry throughput (100K–500K TPS claimed) and deterministic safety | Storage primitive, NOT an application engine — zero promo rules, zero attribution/windowing, zero risk queues, zero partial-refund policies |
| **Formance Ledger**<br>https://github.com/formancehq/ledger | **MIT** OSS core; Enterprise self-hosted from **$120K/year** (adds Wallets, Reconciliation, Audit Logs) | **1,510** GitHub stars (Go, pushed `2026-12-14`) | Programmable open-source financial core ledger with **Numscript** DSL | Go service + PostgreSQL; full stack typically via Kubernetes operator | Self-hosted MIT core or Private Cloud on your K8s cluster | Markets AI & Numscript Playground; OSS core is a deterministic Go API | Numscript encodes atomic multi-leg splits cleanly; multi-currency & custom asset native | Key operational features (Expiring Wallets, Reconciliation, Audit Logs) gated in `$120K/yr` Enterprise; lacks attribution, risk scoring, or marketing unit economics |
| **Medusa (`@medusajs/promotion`)**<br>https://github.com/medusajs/medusa | **MIT** OSS (with commercial `ENTERPRISE-LICENSE.md`); Medusa Cloud from **$29–$299+/mo** | **37,708** GitHub stars (TypeScript, pushed `2026-12-14`) | Modular headless commerce framework with an isolated Promotion Module | Node.js / TypeScript + MikroORM + PostgreSQL; Workflows SDK rollbacks inside a Medusa app | Self-hosted MIT deployments keep data in your Postgres | **Medusa Docs MCP** + **Medusa MCP Server** (RBAC-scoped write tools on Medusa Cloud) | Clean rollback-capable Workflows SDK; supports campaign budgets and cart/order rules in MIT TS | Tightly bound to TypeScript & e-commerce cart/order models; lacks cross-system attribution, anti-abuse governance, or counterfactual incrementality |
| **OfferKit**<br>https://github.com/offerkit/offerkit | **MIT** OSS (no enterprise edition); $0 software cost, self-hosted only | **64** GitHub stars (TypeScript, pushed `2026-11-20`, v0.2.1 Oct 2026) | Agent-first, self-hostable promotion engine for coupons, gift cards, loyalty points & referrals | Single Docker image (`web` + `worker`) + Postgres + optional Redis/BullMQ | 100% self-hosted in your own Postgres/Redis; zero vendor cloud telemetry | **First-class MCP server** with declarative `safe \| mutating \| destructive` risk metadata | Clean `validate` vs. idempotent `redeem` split; atomic stacking; append-only gift-card/points ledgers | Explicitly **does not handle reversals** (*"no public rollback endpoint, and cancelling an order does not reverse a redemption"*); no budget liability ledger or counterfactual ROI |
| **`incentive-ledger`**<br>https://github.com/Liyuk/incentive-ledger | **MIT** OSS; $0 software cost, zero-dep Python 3.12 + static TS sandbox | Released `2026-12-14` (`v1.0.0`) | Decoupled boundary-manager growth & incentive kernel with 4-ledger separation & adversarial simulator | Zero pip runtime deps (pure Python 3.12 stdlib) + standalone zero-CDN HTML sandbox | 100% local-first / self-contained; no external SaaS telemetry | Read/diagnostic + **proposal-only (`PENDING_APPROVAL`)** MCP tool surface with four-eyes human approval | Enforces Cash/Entitlement/Budget/Price 4-ledger `$0.00` conservation, tri-timestamp quarantine, explainable risk cost, proportional partial-refund clawback & counterfactual P&L | Intentionally **not** a distributed 500k TPS database, PSP processor, headless cart framework, or tax/W-9 affiliate payout clearinghouse |

### Extended Verified Peers (2026-12)
- **Blnk (`blnkfinance/blnk`)** — **627** stars, **Apache-2.0**, Go, pushed `2026-12-11` (wallet/inflight ledger, no promo/attribution/risk layer).
- **Kill Bill (`killbill/killbill`)** — **5,892** stars, **Apache-2.0**, Java, pushed `2026-12-11` (subscription billing/invoicing, heavy JVM ops).
- **Lago (`getlago/lago`)** — **10,992** stars, **AGPL-3.0**, Go, pushed `2026-12-12` (usage-based metered billing & wallets).
- **Saleor (`saleor/saleor`)** — **23,661** stars, **BSD-3-Clause**, Python/Django, pushed `2026-12-14` (full headless Django e-commerce monolith).
- **RefRef (`amicalhq/refref`)** — **255** stars, **AGPL-3.0**, TypeScript, pushed `2026-12-10` (referral/affiliate tracking with proposal-only MCP writes and W-9/PayPal payouts).
- **Dub (`dubinc/dub.link`)** — **25,303** stars, **AGPL-3.0** + proprietary `ee/`, TypeScript, pushed `2026-12-12` (`Dub Partners` moved closed-source/hosted-only Oct 2026).
- **OpenPromoter (`openpromoter/openpromoter`)** — **52** stars, **AGPL-3.0**, TypeScript, pushed `2026-12-13` (SaaS affiliate commission risk holds + MCP).

---

## 3. Five Concrete Differentiators Built into `incentive-ledger`

1. **Four-Ledger Double-Entry Kernel & Quote-Commit-Settle Lifecycle (`ledgers.py`)**: Integer minor units (`cents`, rejecting imprecise `float` values) separating `CashSettlementFact`, `EntitlementLedger` (FIFO expirable lots), `BudgetLedger` (`allocated - committed_outstanding - spent_realized - frozen + returned`), and `PriceSnapshot` (`Quote -> Commit -> Charge -> Settle` with exclusivity groups and caps), verified by `verify_reconciliation()` to `$0.00` drift.
2. **Tri-Timestamp Ingestion Gate & Pluggable Attribution (`attribution.py`)**: Enforces `(occurred_at, received_at, decided_at)` separation, `CampaignVersion` resolution strictly at `occurred_at`, `Fact`/`Decision`/`Measurement` isolation, and routes duplicate callbacks, late-arriving conversions, and re-attribution conflicts into typed `ReconciliationDiff` items.
3. **Explainable Risk Governance & Proportional Partial-Refund Clawbacks (`risk.py`, `clawback.py`)**: Velocity bursts, device/IP/payment clusters, and self-referral cycle detection emit replayable `{risk_score, risk_reasons, rule_version, decision, expected_risk_cost}` while preserving valid cash orders; partial refunds freeze/reverse unspent lots first and log typed `clawback_deficit` items when users pre-spent rewards.
4. **Interactive Adversarial Sandbox with "Two Entrances" (`docs/index.html`)**: Standalone zero-CDN TypeScript sandbox combining statistical unit economics (`treatment - control` lift, diminishing-returns optimizer), per-user evidence timeline drill-down, and one-click adversarial event injectors.
5. **Read + Proposal-Only MCP / CLI Inspection Surface (`proposals.py`, `cli.py`)**: Safe diagnostic queries plus `PENDING_APPROVAL` proposal drafts requiring explicit four-eyes human sign-off (`approver_id != proposer_id`).

---

## 4. "Who Should NOT Use This" Honesty Mapping

- **High-Contention Core Banking / Payment Processors (>10,000 TPS on hot accounts)**: Use **TigerBeetle** (`Apache-2.0`), **Formance Ledger** (`MIT`), **Fragment**, or **Modern Treasury**.
- **SaaS Teams Wanting Turnkey Affiliate Discovery, Partner Portals & W-9/1099 Tax Compliance**: Use **RefRef** (`AGPL-3.0`), **Rewardful**, **Dub Partners**, **PartnerStack**, or **impact.com**.
- **Enterprise Retail/QSR Teams Seeking Zero-Code Omnichannel Marketing Suites & 24/7 SLAs**: Use **Voucherify** or **Talon.One** (Adyen).
- **Teams Building a Complete Headless E-Commerce Storefront**: Use **Medusa** (`MIT` TypeScript) or **Saleor** (`BSD-3-Clause` Python/Django).
- **Teams Only Needing Usage Metering & Subscription Invoicing**: Use **Lago** (`AGPL-3.0`), **Kill Bill** (`Apache-2.0`), or **Stigg**.
- **Offline Field-Sales / Fundraising Cash Collection**: See `GuDiasOliveira/promoledger`.

---

## 5. Naming Collision Verification (`promo-ledger` → `incentive-ledger`)

| Candidate Slug | GitHub Exact Match (`gh search`) | PyPI (`pypi.org`) | Web / Brand Collision | Semantic Fit |
| --- | --- | --- | --- | --- |
| `promo-ledger` | Collides with `cneuralnetwork/promo-ledger` (JS) & `GuDiasOliveira/promoledger` (Python/MIT/MCP) | 404 | Blufire's commercial **"Promo Ledger"** + Ledger hardware wallet coupon spam | Too narrow ("promo" implies coupons only) |
| **`incentive-ledger`** | **0 exact matches (`[]`)** | **404 (free)** | Clean | **Best overall fit** — covers coupons, points, cashback, quotas, budgets & settlement audit |
| `promo-boundary` | 0 exact matches | 404 | Clean | Emphasizes boundary decoupling, slightly less intuitive for ledger patterns |
| `growth-ledger` | Collides with existing repos | 404 | Moderate | Taken on GitHub |
