# `incentive-ledger`

[![CI](https://github.com/Liyuk/incentive-ledger/actions/workflows/ci.yml/badge.svg)](https://github.com/Liyuk/incentive-ledger/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Python 3.12 Stdlib](https://img.shields.io/badge/Python-3.12%20零依赖-3776ab.svg)](./pyproject.toml)
[![TypeScript Strict](https://img.shields.io/badge/TypeScript-严格模式-3178c6.svg)](./tsconfig.json)

**面向营销赠金、促销补贴与退款追回的复式记账内核（零第三方 pip 依赖的 Python 3.12 核心）+ 参考 Modern Treasury / Stripe Billing Credits / Talon.One / Blnk Finance 设计的实时账本控制台（`中文 / EN`）。**

**[在线控制台（中文版）](https://liyuk.github.io/incentive-ledger/?lang=zh)** · **[English Console](https://liyuk.github.io/incentive-ledger/?lang=en)** · **[English README](./README.md)** · **[竞品对比](./docs/COMPETITIVE_LANDSCAPE.md)** · **[v1.3.0 发布说明](https://github.com/Liyuk/incentive-ledger/releases/tag/v1.3.0)**

---

## 六大控制台视图（`v1.3.0`）

1. **账本总览（`?tab=overview`）**：4 张核心指标卡（累计发放赠金、已核销使用、未核销负债余额、已追回风控金额）、4 个实时写入复式分录的快捷操作按钮（`+ 发放 $20 赠金`、`模拟 $89 下单核销`、`全额退款并自动追回`、`风险账户冻结`）、最近复式流水与钱包余额分布。
2. **账户科目表（`?tab=accounts`）**：按 `负债类 · 用户赠金钱包`、`费用类 · 营销补贴支出`、`资产类 · 平台资金池`、`收入类 · 已结算订单` 分组展示实时 **Pending / Posted / Available** 余额。
3. **复式流水（`?tab=journal`）**：支持关键词搜索与状态过滤（`posted / pending / reversed`）的不可变流水表；点击任意行可展开**右侧凭证抽屉**，核对逐笔 `借方 == 贷方`（精确到 `$0.01`）、`idempotency_key`、`correlation_id` 与结构化 JSON 载荷。
4. **活动与算价（`?tab=campaigns`）**：展示在投促销活动与预算池消耗，并提供**结账算价与补贴毛利试算器**（`$25–$300` 购物车金额、优惠码互斥、会员等级 `New / Standard / VIP`、商品范围、FIFO 赠金扣减顺序与单笔净毛利安全线校验）。
5. **风控与追回（`?tab=clawbacks`）**：内置真实风控与退款场景（自邀请刷单环、拆单套利、部分退款比例追回、VIP 服务豁免），支持一键生成冲销/冻结凭证，并联动异常工单队列与四眼复核审批队列。
6. **对账校验（`?tab=reconciliation`）**：实时试算平衡表（`资产 + 费用 = 负债 + 收入 + 权益`，差额恒为 `$0.00`）、5 项守恒健康校验、CSV/JSON 账本导出与 **Embed Kernel** SDK 弹窗。

![Incentive Ledger 账本总览（中文界面）](docs/screenshots/hero-zh.png)

![复式分录右侧详情抽屉](docs/screenshots/journal-inspector.png)

![活动规则与结账算价试算器](docs/screenshots/campaigns-calculator.png)

![实时试算平衡表与对账校验](docs/screenshots/reconciliation.png)

![Incentive Ledger Overview (EN)](docs/screenshots/hero.png)

---

## 嵌入零依赖 Python 核算内核

在[在线控制台](https://liyuk.github.io/incentive-ledger/?lang=zh)点击 **嵌入内核** 可直接复制 CLI 校验命令与 Python API 示例，或直接将零第三方 `pip` 依赖的 `IncentiveKernel` 嵌入 Python `>=3.12` 服务：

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

# 4. 严格 TypeScript 类型检查并重新打包离线 docs/index.html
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
