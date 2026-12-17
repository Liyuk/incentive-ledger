# `incentive-ledger`

[![CI](https://github.com/Liyuk/incentive-ledger/actions/workflows/ci.yml/badge.svg)](https://github.com/Liyuk/incentive-ledger/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Python 3.12 Stdlib](https://img.shields.io/badge/Python-3.12%20Zero--Dep-3776ab.svg)](./pyproject.toml)
[![TypeScript Strict](https://img.shields.io/badge/TypeScript-Strict-3178c6.svg)](./tsconfig.json)

**A double-entry billing credits, promo subsidy, and clawback ledger kernel in zero-dependency Python 3.12 — paired with a Modern Treasury / Stripe Billing Credits style interactive console (`中文 / EN`).**

**[Live Console (EN)](https://liyuk.github.io/incentive-ledger/)** · **[中文控制台 (?lang=zh)](https://liyuk.github.io/incentive-ledger/?lang=zh)** · **[中文文档](./README.zh-CN.md)** · **[Competitive Landscape](./docs/COMPETITIVE_LANDSCAPE.md)** · **[v1.3.0 Release](https://github.com/Liyuk/incentive-ledger/releases/tag/v1.3.0)**

---

## Six Console Views (`v1.3.0`)

1. **Overview (`?tab=overview`)**: Live KPIs (`Total Credits Granted`, `Redeemed`, `Outstanding Liability`, `Net Reclaimed`), 4 interactive quick actions (`+ Issue $20 Credit`, `Checkout $89 Order`, `Refund & Clawback`, `Hold / Freeze Account`), recent journal activity, and wallet breakdown.
2. **Chart of Accounts (`?tab=accounts`)**: Grouped double-entry accounts (`LIABILITY · User Credit Wallet`, `EXPENSE · Promo Subsidy`, `ASSET · Platform Funding Pool`, `REVENUE · Settled Orders`, `EQUITY`) showing live `Pending`, `Posted`, and `Available` balances.
3. **Journal Entries (`?tab=journal`)**: Searchable immutable journal entries with a **Right-Side Inspector Drawer** verifying `Σ Debit == Σ Credit` down to `$0.01`, `idempotency_key`, `correlation_id`, and JSON payload.
4. **Campaigns & Simulator (`?tab=campaigns`)**: Active campaigns (`welcome_20`, `q4_vip_cashback`, `referral_25`, `loyalty_2x`, `flash_credit_250`, `social_invite_40`) and an interactive **Live Checkout Promo Calculator** for stacked discounts, FIFO credit burn order, and net margin checks.
5. **Clawbacks & Risk (`?tab=clawbacks`)**: Real abuse and refund scenarios (self-referral rings, split-order threshold gaming, partial-refund clawbacks, VIP goodwill waivers) with 1-click offsetting journal reversals and four-eyes approval queue.
6. **Reconciliation (`?tab=reconciliation`)**: Live Trial Balance (`Assets + Expenses = Liabilities + Revenue + Equity`, `Difference = $0.00`), 5 invariant health checks, CSV/JSON export, and `Embed Kernel SDK` modal.

![Incentive Ledger Overview (EN)](docs/screenshots/hero.png)

![Journal Entry Inspector Drawer](docs/screenshots/journal-inspector.png)

![Live Checkout Promo Calculator & Campaigns](docs/screenshots/campaigns-calculator.png)

![Live Trial Balance & Reconciliation](docs/screenshots/reconciliation.png)

![Incentive Ledger Overview (ZH)](docs/screenshots/hero-zh.png)

---

## Why This Exists

Promotion and credit systems routinely break when treated as a mutable `user_credits` column on a database table:

- **Financial core ledgers** (`TigerBeetle`, `Formance`, `Blnk`, `Modern Treasury`) enforce atomic transfers, yet do not natively model campaign rule versions pinned by `occurred_at`, stacking exclusivity, device-cluster fraud holds, or proportional partial-refund clawbacks.
- **Promotion & referral tools** (`Voucherify`, `Talon.One`, `OfferKit`, `Medusa`, `Rewardful`) compute cart discounts, yet often collapse user wallet liabilities and promo expense pools into a single balance or skip order-cancellation clawbacks.

`incentive-ledger` gives teams a small, auditable double-entry core that enforces integer minor-unit (`cents`) math, FIFO expiring credit lots, budget pool caps, tri-timestamp (`occurred_at`, `received_at`, `decided_at`) quarantine diffs, and `$0.00` trial-balance reconciliation.

---

## Embeddable Zero-Dependency Python Kernel

Copy the `Python >= 3.12` stdlib snippet below (zero `pip` runtime dependencies) or open **Embed Kernel** inside the [live console](https://liyuk.github.io/incentive-ledger/):

```python
from incentive_ledger import (
    AttributionMode, CampaignStatus, CampaignVersion,
    EntitlementBucket, InboundEvent, IncentiveKernel, to_cents,
)

kernel = IncentiveKernel()
kernel.register_campaign(
    CampaignVersion(
        campaign_id="CMP-WELCOME",
        rule_version="v1",
        name="Welcome Points",
        effective_from="2026-12-01T00:00:00Z",
        effective_until="2026-12-31T23:59:59Z",
        status=CampaignStatus.RUNNING,
        exclusivity_group="welcome",
        attribution_mode=AttributionMode.DIRECT_ORDER,
        benefit_type=EntitlementBucket.POINTS,
        budget_pool_id="POOL-WELCOME",
        reward_amount=2,
        cents_per_unit=1,
        min_order_cents=to_cents("50.00"),
        per_order_cap_cents=to_cents("100.00"),
    ),
    initial_budget_cents=to_cents("5000.00"),
)

kernel.process_event(InboundEvent(
    external_event_id="evt_pay_001",
    event_type="payment_settled",
    user_id="usr_101",
    order_id="ord_101",
    campaign_id="CMP-WELCOME",
    gross_cents=to_cents("120.00"),
    fee_cents=to_cents("3.50"),
    occurred_at="2026-12-10T10:00:00Z",
    received_at="2026-12-10T10:00:02Z",
    schema_version="2026-12",
))
report = kernel.verify_reconciliation()
assert report.passed and report.drift_cents == 0
```

---

## Quickstart

Zero Python `pip` dependencies (Python `>=3.12` stdlib only); Node `24` + single `typescript` devDependency for building `docs/index.html`.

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

# 4. Typecheck & rebuild standalone docs/index.html
npm ci
npm run typecheck
npm run build:demo
```

---

## Competitor Snapshot & Scope Boundaries

Full verified 2026-12 matrix lives in [`docs/COMPETITIVE_LANDSCAPE.md`](./docs/COMPETITIVE_LANDSCAPE.md).

| System | Positioning | Reversals / Partial Refunds | Ledger & Liability Separation | Tri-Timestamp & Re-Attribution Quarantine | Counterfactual P&L & Risk Cost |
| --- | --- | --- | --- | --- | --- |
| **Voucherify / Talon.One** | Commercial SaaS promo/loyalty engines (`$650+/mo` / enterprise) | Partial/API-dependent | No committed-vs-realized 4-ledger | Limited external webhook lag control | No counterfactual holdout P&L |
| **TigerBeetle / Formance / Blnk** | High-TPS / Numscript financial ledgers | Generic compensating transfers | Financial accounts only (no promo rules) | No attribution windows or rule versions | No marketing risk or unit economics |
| **OfferKit** | MIT TS agent-first promo engine | Explicitly omitted (*no rollback endpoint*) | Balance ledger only | Basic referrals | No counterfactual ROI |
| **Medusa / Saleor** | Headless commerce frameworks | Tied to framework checkout/order flows | Coupled to commerce ORM models | No cross-system quarantine diff queue | No incremental lift model |
| **`incentive-ledger` (MIT)** | **Embeddable Python 3.12 kernel + TS fintech console** | **Proportional clawbacks + `clawback_deficit` diffs** | **Cash / Entitlement / Budget / PriceSnapshot (`$0.00` drift)** | **3 clocks + immutable bindings + quarantine** | **`treatment - control` P&L + margin simulator** |

### Who Should NOT Use This

- **Need 100k+ TPS distributed financial consensus or fiat/ACH clearing?** Use **TigerBeetle**, **Formance Ledger**, **Fragment**, or **Modern Treasury**.
- **Need turnkey SaaS affiliate portals, creator discovery, and W-9/1099 tax payouts?** Use **RefRef**, **Rewardful**, **Dub Partners**, or **PartnerStack**.
- **Need a full headless storefront with carts, inventory, and shipping?** Use **Medusa** or **Saleor**.
- **Need metered usage invoicing and subscription dunning?** Use **Lago**, **Kill Bill**, or **Stigg**.

---

## Contributing & Security

- Read [`CONTRIBUTING.md`](./CONTRIBUTING.md) for invariants, local verification gates, and PR expectations.
- Report accounting-bypass or security issues privately per [`SECURITY.md`](./SECURITY.md).

## License

MIT © 2026 [Liyuk](https://github.com/Liyuk)
