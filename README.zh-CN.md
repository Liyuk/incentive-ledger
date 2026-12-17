# `incentive-ledger`

[![CI](https://github.com/Liyuk/incentive-ledger/actions/workflows/ci.yml/badge.svg)](https://github.com/Liyuk/incentive-ledger/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Python 3.12 Stdlib](https://img.shields.io/badge/Python-3.12%20零依赖-3776ab.svg)](./pyproject.toml)
[![TypeScript Strict](https://img.shields.io/badge/TypeScript-严格模式零CDN-3178c6.svg)](./tsconfig.json)

**集交互式会计白皮书与可嵌入零依赖 Python 复式核算内核于一体，按严格四层 MECE 边界组织：** 将 **事实账本层**（`CashSettlementFact`、`EntitlementLedger` FIFO、`BudgetLedger`、`PriceSnapshot`）、**决策规则层**（可插拔归因、叠加互斥与预算守卫、可解释风控）、**异常追回与对抗层**（三时间戳隔离队列、部分退款比例追回、四眼 `PENDING_APPROVAL` 审批队列、实时对抗注入器）与 **经营度量层**（M 级只读隔离边界、对照组因果利润、ROI 瀑布图与预算模拟器）彻底正交分离。采用 **瑞士复式档案账簿（Swiss Double-Entry Archival Bookkeeping）** 视觉体系，原生支持 **`中文 / EN` 全量双语界面**（`?lang=zh|en`）与 **`$0.00` 四账本守恒校验**。

**[在线浏览交互式白皮书（中文版）](https://liyuk.github.io/incentive-ledger/?lang=zh)** · **[English Whitepaper](https://liyuk.github.io/incentive-ledger/?lang=en)** · **[English README](./README.md)** · **[竞品全景与定位边界](./docs/COMPETITIVE_LANDSCAPE.md)** · **[v1.2.0 发布说明](https://github.com/Liyuk/incentive-ledger/releases/tag/v1.2.0)**

---

## 严格四层 MECE 架构

`incentive-ledger` 将 `Fact / Decision / Measurement` 边界原则落到工程与交互界面中，消除账目事实、前向策略、异常处理与因果评估之间的重叠与越权：

```mermaid
flowchart LR
    Src["Source Systems\n(Account, Order/Payment, Channels)"] --> L2["2. Decision Layer\n(Pluggable Attribution | Exclusivity | Risk Rules)"]
    L2 -- "Accepted Grant / Settle" --> L1["1. Fact Layer (S-Grade)\n(CashFacts | Entitlements FIFO | Budget | PriceSnapshot)"]
    L2 -- "Duplicate / Late / Re-Attribution / Fraud" --> L3["3. Exception & Clawback Layer\n(Quarantine Diffs | Proportional Clawback | Four-Eyes Queue)"]
    L1 -- "Partial Refund" --> L3
    L3 -- "Approved Adjustment / Reversal" --> L1
    L1 -. "Read-Only Snapshot (Zero Ledger Writes)" .-> L4["4. Measurement Layer (M-Grade)\n(Treatment-Control P&L | ROI Waterfall | Budget Simulator)"]
```

### 1. 事实账本层 · Fact Layer（`?tab=facts`）
*仅承载 S 级确定性会计事实，零概率归因或因果估计混入：涵盖 `CashSettlementFact`（只读现金支付与退款事实）、`EntitlementLedger`（FIFO 过期批次与余额方程）、`BudgetLedger` 预算池、`PriceSnapshot`（`Quote -> Commit -> Charge -> Settle`）不可变收据以及 5 项 `$0.00` 守恒证明。*

![Incentive Ledger 事实账本层总览（中文界面）](docs/screenshots/hero-zh.png)

*点击顶部 `中文 / EN` 开关或传入 `?lang=en` 可瞬时切换全量英文审计工作台；点击 `</> 嵌入内核` 可一键复制 CLI 校验命令与 Python 嵌入示例：*

![Incentive Ledger Fact Layer (EN)](docs/screenshots/hero.png)

### 2. 决策规则层 · Decision Layer（`?tab=decisions`）
*纯前向策略执行：可插拔归因插件（`LastClickPlugin` / `InviteCodePlugin` / `TieredReferralPlugin`）生成不可变 `A -> B` 绑定、按 `occurred_at` 锁定 `CampaignVersion`、叠加互斥组与预算硬上限守卫（`IneligibilityLog`），以及输出 `{allow | review | block | freeze, rule_version, expected_risk_cost}` 的可解释风控决策链。*

### 3. 异常追回与对抗层 · Exception & Clawback Layer（`?tab=exceptions`）
*收口所有异常与人工审计动作：三时间戳隔离差异队列（`duplicate_event`、`window_late`、`reattribution_conflict`）、部分退款比例追回与 `clawback_deficit` 缺口工单、四眼原则 `PENDING_APPROVAL` 提案审批队列（`approver_id != proposer_id`），以及浏览器内实时对抗事件注入器。*

![异常追回与对抗层：实时对抗事件注入器与差异隔离队列](docs/screenshots/adversarial-simulator.png)

### 4. 经营度量层 · Measurement Layer（`?tab=measurement`）
*严格只读隔离的 M 级因果评估层（代码级禁止写入 S 级账本，违规触发 `LedgerBoundaryViolationError`）：包含显式只读边界徽章、实验组 vs 对照组 `net_incremental_profit` 对比、ROI 利润瀑布图、边际收益递减与风险约束预算模拟器，以及只读多触点归因样本。*

![经营度量层：只读隔离边界、对照组提升与 ROI 利润瀑布图](docs/screenshots/measurement-layer.png)

---

## 为什么需要它

很多团队把增长系统做成“活动后台 + 一张折扣表”，结果同时踩进两个坑：

- **通用金融账本**（`TigerBeetle`、`Formance`、`Blnk`、`Fragment`）擅长原子转账，但不知道什么叫 `occurred_at` 与 `received_at` 归因窗口、不可变 `rule_version` 快照、设备集群风险冻结或 `treatment - control` 增量毛利。
- **促销与裂变工具**（`Voucherify`、`Talon.One`、`OfferKit`、`Medusa`、`Rewardful`）擅长配券，但常把用户积分和平台预算混成单一 `credit` 余额、缺少退款追回（如 `OfferKit` 明确不支持订单取消回滚），或每年收取 `$650–$2,500+/月` 并把原始订单事件留在外部云端。

---

## 嵌入零依赖 Python 核算内核

在[在线白皮书](https://liyuk.github.io/incentive-ledger/?lang=zh)顶部点击 **嵌入内核 / CLI 校验** 弹窗可一键复制命令行与 API 示例，或直接将零第三方 `pip` 依赖的 `IncentiveKernel` 嵌入 Python `>=3.12` 服务：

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

## 30 天 6 场景确定性模拟

- **402 条事件 · 226 条 CashFacts · 185 笔发放/批次 · 601 份 PriceSnapshots · 8 条差异工单 · `$0.00` 漂移**：
  - 覆盖裂变返现与重归因冲突（`CMP-REFERRAL-CASHBACK`）、首单阶梯券 `v1→v2` 跨版本延迟（`CMP-FIRST-ORDER-TIER`）、双倍积分 FIFO 过期（`CMP-DOUBLE-POINTS` / `u_points_fifo`）、`$2,500` 闪促池自动熔断暂停（`CMP-FLASH-POOL`）、设备集群刷单环冻结（`CMP-FRAUD-RING`），以及 `u_clawback_demo` 消费 2,500 分后 50% 退款触发 `$15.00` 逆向追回与 `$5.00` `clawback_deficit` 差异。
- **全盘汇总口径：** 已结算 GMV `$34,239.00`（退款 `$340.00`），`$25,000.00` 总拨款（可用 `$18,626.00`，待核销负债 `$4,700.00`，已实现补贴 `$1,474.00`，风险冻结 `$200.00`），M 级因果增量净利润 **`$7,698.04`**，S 级四账本对账漂移 **`$0.00`**。

---

## 快速上手

```bash
git clone https://github.com/Liyuk/incentive-ledger.git
cd incentive-ledger

# 1. 运行 Python 3.12 单元测试与集成测试（零第三方 pip 依赖）
PYTHONPATH=src python3 -m unittest discover -s tests -v

# 2. 运行 6 场景模拟并执行 $0.00 守恒校验
PYTHONPATH=src python3 -m incentive_ledger demo
PYTHONPATH=src python3 -m incentive_ledger verify

# 3. 命令行追踪典型个案与差异队列
PYTHONPATH=src python3 -m incentive_ledger trace u_clawback_demo
PYTHONPATH=src python3 -m incentive_ledger trace u_points_fifo
PYTHONPATH=src python3 -m incentive_ledger diffs --status open

# 4. 严格 TypeScript 类型检查并重新打包离线零 CDN docs/index.html
npm ci
npm run typecheck
npm run build:demo
```

---

## 贡献与安全

- 贡献流程与守恒门禁请参阅 [`CONTRIBUTING.md`](./CONTRIBUTING.md)。
- 若发现守恒绕过、精度注入或审批越权问题，请按 [`SECURITY.md`](./SECURITY.md) 私密提交。

## 协议

MIT © 2026 [Liyuk](https://github.com/Liyuk)
