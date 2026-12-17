---
title: "incentive-ledger：面向增长与权益的可审计四账本边界内核"
seoTitle: "incentive-ledger：四账本增长与权益审计内核"
description: "零运行时依赖的 Python 3.12 内核与严格 TypeScript 交互沙盒，按事实账本、决策规则、异常追回与经营度量四层 MECE 边界，覆盖四账本 $0.00 守恒、三时间戳隔离、可解释风控与部分退款追回。"
primaryQuery: "营销权益四账本系统 归因风控与退款追回"
searchIntent: project
relatedQueries:
  - "裂变返现反作弊与部分退款追回"
  - "促销优惠券与营销预算账本分离"
  - "三时间戳归因与延迟事件对账"
  - "开源促销引擎与账本方案对比"
createdAt: 2026-12-14
locale: zh-CN
translationStatus: original
status: active
repositoryUrl: https://github.com/Liyuk/incentive-ledger
draft: true
tags: [open-source, python, typescript, systems-design, settlement, auditability, risk-management]
translationKey: 2026/12/incentive-ledger
---

做增长系统时，最常出事故的从来不是“券怎么配置”，而是线上出异常后的三句追问：这 200 个积分为什么突然没了、一笔 50% 退款后已经花掉的返现到底算谁的、广告平台半夜补推了一笔三天前的转化到底该按今天的新规则还是上周的老规则算账。把这些问题拆开后你会发现，市面上两条成熟的开源路线其实各缺一块：金融核心账本（TigerBeetle、Formance、Blnk）能把转账借贷守得很死，但完全不理解活动版本、归因时间窗和设备聚簇风控；而促销引擎（OfferKit、Medusa、Saleor）会算满减，却经常把积分、券和营销预算压进同一个余额字段，甚至干脆不做退款回滚。

我把之前系统设计笔记里拆过的“边界管理器（Boundary Manager）”约束落成了一个可运行的开源参考内核与中英双语交互沙盒：[incentive-ledger](https://github.com/Liyuk/incentive-ledger)。仓库里有一个零第三方 `pip` 依赖的 Python 3.12 标准库核心，加上一套用严格模式 TypeScript 编译进单文件 HTML 的浏览器沙盒（支持 `中文 / EN` 实时切换），严格按照互不重叠、穷尽边界的 **四层 MECE 架构** 组织：

```mermaid
flowchart LR
    Src["Source Systems\n(Account, Order/Payment, Channels)"] --> L2["2. Decision Layer\n(Pluggable Attribution | Exclusivity | Risk Rules)"]
    L2 -- "Accepted Grant / Settle" --> L1["1. Fact Layer (S-Grade)\n(CashFacts | Entitlements FIFO | Budget | PriceSnapshot)"]
    L2 -- "Duplicate / Late / Re-Attribution / Fraud" --> L3["3. Exception & Clawback Layer\n(Quarantine Diffs | Proportional Clawback | Four-Eyes Queue)"]
    L1 -- "Partial Refund" --> L3
    L3 -- "Approved Adjustment / Reversal" --> L1
    L1 -. "Read-Only Snapshot (Zero Ledger Writes)" .-> L4["4. Measurement Layer (M-Grade)\n(Treatment-Control P&L | ROI Waterfall | Budget Simulator)"]
```

## 严格四层 MECE 边界架构

很多增长后台之所以越写越乱，是因为把“发生了什么事实”“规则当下怎么判”“出异常怎么追回”“事后如何算 ROI”全混在一张表和一个看板里。`v1.1.0` 把内核与工作台拆成严格正交的四层，各自守住唯一职责：

### 1. 事实账本层（Fact Layer · S 级确定性事实）

这一层**只承载 S 级确定性会计事实，绝不混入任何概率归因或实验组预测估计**。全链路强制使用整数 `cents`（分）和精确 `Decimal`，传入 `float` 直接抛出 `TypeError`。四本相互独立、互不对等覆盖的账各司其职：

- **`CashSettlementFact`**：只读外部支付与退款事实。风控哪怕冻结甚至作废作弊奖励，也绝不篡改用户已支付订单的现金事实。
- **`EntitlementLedger`**：带过期时间的 FIFO 权益批次台账（`GRANT`、`ADJUST`、`CONSUME`、`EXPIRE`、`FREEZE`、`UNFREEZE`、`REVERSE`），严格遵守 `available = granted + adjusted - used - expired - frozen - reversed`。
- **`BudgetLedger`**：平台营销预算池台账，区分 `committed_outstanding`（已发未核销负债）与 `spent_realized`（真实核销成本），遵守 `available = allocated - committed_outstanding - spent_realized - frozen + returned`，触顶自动暂停活动。
- **`PriceSnapshot`**：不可变的 `Quote -> Commit -> Charge -> Settle` 算价收据，钉死命中的规则版本、互斥组与单笔封顶金额，保证任何重放与对账都不拿新规则重算旧单。

全局 `verify_reconciliation()` 对以上四本账及跨账本守恒做 5 项硬校验，确保账目漂移恒为 **`$0.00`**。

![Incentive Ledger 事实账本层总览（英文）：展示 5 项 $0.00 守恒证明、预算会计恒等式与四账本浏览器](./screenshots/hero.png)
*Tab 1（`?tab=facts&lang=en`）纯粹展示 S 级账本事实与 `$0.00` 守恒证明，零概率估计算子混入；切换到 FIFO 视图可追溯 `u_points_fifo` 批次 1 过期 200 积分而批次 2 留存 3,000 积分的完整公式。*

![Incentive Ledger 事实账本层（中文界面）：完整中文 / EN 双语工作台](./screenshots/hero-zh.png)
*通过顶部 `中文 / EN` 开关或 `?lang=zh` 参数可一键切换全量中文账本工作台，所有标题、守恒校验项、账本流水字段、图表坐标与操作按钮均原生双语。*

### 2. 决策规则层（Decision Layer · 前向策略执行）

这一层负责前向策略的确定性执行与可重放判定：

- **可插拔前向归因与不可变绑定**：通过 `LastClickPlugin`、`InviteCodePlugin`、`TieredReferralPlugin` 生成不可变的 `A -> B` 推荐关系（`immutable = true`），所有活动版本严格按事件真实发生时间 `occurred_at` 锁定 `CampaignVersion`。
- **叠加互斥与预算守卫**：通过 `exclusivity_group` 防止同组叠券套利，通过 `min_order_cents` / `per_order_cap_cents` 与预算池上限实现前向原子拦截，被拒绝请求落入 `IneligibilityLog`。
- **可解释风控决策链**：面对速度突增、设备指纹聚簇与 `A -> B -> C -> A` 循环自邀请，风控引擎输出 `allow | review | block | freeze`、命中 `rule_version`、原因列表，以及双边预期风险成本 `expected_risk_cost = abuse_probability × exposed_budget + false_positive_probability × lost_customer_value`。

### 3. 异常追回与对抗层（Exception & Clawback Layer · 隔离、追回与四眼审批）

所有不合规事件、滞后回调、退款逆向与人工介入动作统一收口在这一层：

- **三时间戳隔离队列（`ReconciliationDiff`）**：严格拆开 `occurred_at`（实际发生）、`received_at`（网关收到）和 `decided_at`（规则判决）。重复 webhook（`duplicate_event`）、跨版本迟到转化（`window_late`）以及外部渠道抢归因请求（`reattribution_conflict`）全部路由为带生命周期的差异工单，绝不静默覆盖原始事实或绑定关系。
- **部分退款比例追回与缺口挂账**：发生部分退款时，引擎用精确 `Decimal` 计算退款比例，优先冻结并逆向冲销用户未消费的 FIFO 批次、释放预算占用；若用户在退款前已提前消费了部分积分，则将差额显式记为 `clawback_deficit` 差异单，绝不允许把账户余额扣成负数。
- **四眼审批队列（`PENDING_APPROVAL`）**：[`proposals.py`](https://github.com/Liyuk/incentive-ledger/blob/main/src/incentive_ledger/proposals.py) 允许 Agent 自由调用只读诊断工具，但任何调账、改规则或解冻写入只能停在 `PENDING_APPROVAL` 提案状态，必须由与 `proposer_id` 不同的审批人 `approver_id` 签批才会提交落账。
- **浏览器内实时对抗注入器**：直接在浏览器 TypeScript 内核里触发重复回调、108 小时迟到转化、抢归因覆盖、自邀请刷单环、带预消费比例的 50% 部分退款和预算池触顶，实时验证 `$0.00` 守恒不被击穿。

![异常追回与对抗层：在浏览器中连续注入部分退款、刷单环与迟到转化后四本账保持 $0.00 漂移](./screenshots/adversarial-simulator.png)
*Tab 3（`?tab=exceptions`）连续注入三类对抗场景后，开放差异工单从 8 条增至 10 条，顶部守恒徽章依然保持 `✅ $0.00 Ledger Drift`。*

### 4. 经营度量层（Measurement Layer · M 级只读隔离边界）

这一层承担因果经济核算与预算分配模拟，与 S 级核心账本之间存在代码级只读隔离护栏（`NumberCategory.MEASUREMENT`，若试图驱动账本写入会直接抛出 `LedgerBoundaryViolationError`）：

- **对照组因果净增量利润与 ROI 瀑布图**：按 `net_incremental_profit = eligible × (conv_T − conv_C) × margin − realized_subsidy − channel_cost − fraud_ops_cost` 计算 `Treatment vs Control` 转化提升与端到端 ROI 瀑布分解。
- **边际收益递减与风险约束预算分配器**：在总预算与单活动风险敞口上限约束下求解期望增量利润最大化分配曲线。
- **只读多触点归因快照**：集中展示 `MultiTouchMeasurementPlugin` 的概率权重快照，明确标示 `READ-ONLY` 隔离属性。

![经营度量层：展示对照组转化提升对比、ROI 利润瀑布图与 M 级只读边界徽章](./screenshots/measurement-layer.png)
*Tab 4（`?tab=measurement`）顶部明确标出 `M-GRADE READ-ONLY BOUNDARY`，左侧对比 6 个活动的实验组与对照组转化提升，右侧以 ROI 瀑布图拆解毛利、补贴、渠道与风险运营成本，最终收敛到 `+$7,698.04` 因果净增量利润。*

## 为什么做一套边界内核，以及同口径竞品对比

下手前我对 2026 年 12 月公开的同类产品和开源仓库做过一轮同口径核对：

| 方案 | 协议 / 定价（2026-12） | 核心定位 | 实际约束与放弃原因 |
|---|---|---|---|
| **Voucherify / Talon.One** | 闭源 SaaS（\$650+/月起或企业报价） | 成熟规则与全渠道券引擎 | 原始用户订单上下文离开自管网络；缺四账本负债区分与对照组净增量核算 |
| **TigerBeetle / Formance / Blnk** | Apache-2.0 / MIT | 金融级双录记账核心 | 只管账户间纯转账，没有活动版本窗、归因插件、设备风险队列与退款比例规则 |
| **OfferKit** | MIT（TypeScript） | 自托管 Agent 优先促销引擎 | 公开文档明确不处理逆向回滚（订单取消不冲销已核销奖励），且无预算负债台账 |
| **Medusa / Saleor** | MIT / BSD-3-Clause | 无头电商框架 | 促销模块深度绑定电商购物车和框架 ORM，难以作为跨产品线边界内核复用 |
| **RefRef / Rewardful** | AGPL-3.0 / 闭源 SaaS | SaaS 联盟客与分佣平台 | 聚焦联盟招募、W-9 税务与 Stripe 分成打款，不覆盖积分 FIFO、算价快照和部分退款追回 |
| **`incentive-ledger`** | **MIT（Python 3.12 + 严格 TS）** | **四层 MECE 增长边界内核** | 专注跨系统边界、四账本 `$0.00` 守恒、三时间戳隔离与比例追回，不碰支付清算通道 |

如果用传统 Web 框架配一张 Postgres 余额表来写，早期确实快两天，但一旦遇到“同一张券发了 \$100 还没用”“108 小时后补推了一笔旧版本转化”“用户花掉 2,500 积分后退一半货款”，单表很快就会被各种 `UPDATE balance` 补丁打穿，事后也无法按日志重放还原。

## 30 天 6 场景确定性模拟结果

仓库里的 [`demo_gen.py`](https://github.com/Liyuk/incentive-ledger/blob/main/src/incentive_ledger/demo_gen.py) 用固定种子 `Seed = 20261214` 跑出了 30 天（`2026-11-15` 至 `2026-12-14`）、**402 条事件、226 笔现金事实、185 个发放批次、601 份算价快照和 8 条对账差异工单**。全量样本汇总已结算 GMV **\$34,239.00**（退款 \$340.00）、总拨款 **\$25,000.00**（可用 **\$18,626.00**、待核销负债 \$4,700.00、已实现补贴 \$1,474.00、风险冻结 \$200.00），M 级净增量利润 **\$7,698.04**，S 级四账本对账漂移 **`$0.00`**：

| 活动 ID | 模拟场景与核心机制 | 实验组 vs 对照组转化 | 已实现补贴 / 待核销负债 | 因果净增量利润 |
|---|---|---|---|---|
| `CMP-REFERRAL-CASHBACK` | 裂变 \$25 阶梯返现，含 3 次重复 webhook 抑制与 2 笔外部渠道抢归因冲突 | `18.95%` vs `8.42%` | \$330.00 / \$1,235.00 | **+\$1,734.65** |
| `CMP-FIRST-ORDER-TIER` | 首单满减 `v1`（\$15）升至 `v2`（\$20），含互斥组拦截与 108 小时迟到转化隔离 | `17.20%` vs `9.60%` | \$760.00 / \$0.00 | **+\$638.30** |
| `CMP-DOUBLE-POINTS` | 双倍积分 14 天 FIFO 过期，演示用户 `u_points_fifo` 消耗与到期账目溯源 | `20.43%` vs `12.17%` | \$304.00 / \$205.00 | **+\$1,163.61** |
| `CMP-FLASH-POOL` | 总额 \$2,500.00 闪促池，发满 10 笔后第 11 笔原子拦截并自动暂停活动 | `16.36%` vs `7.14%` | \$0.00 / \$2,500.00 | **+\$2,991.44** |
| `CMP-FRAUD-RING` | 6 个共用指纹账号与 `A -> B -> C -> A` 循环自邀请，触发 `FREEZE` 冻结 \$200.00 | `13.75%` vs `10.00%` | \$0.00 / \$240.00（另 \$200 冻结） | **-\$184.10** |
| `CMP-CLAWBACK-CASCADE` | 高客单返积分后提前消费再触发 25%/50% 部分退款，验证比例追回与缺口差异单 | `19.43%` vs `9.09%` | \$80.00 / \$520.00 | **+\$1,354.14** |

有意思的是，`CMP-FRAUD-RING` 尽管表面有 `13.75%` 转化，但扣除渠道投入和风险运营成本后实际净增量利润为负（`-\$184.10`），正好印证了为什么不能让增长指标和营销预算在没有隔离边界的前提下混算。

## 目前的状态与边界限制

项目目前为 `v1.2.0`（`active` 状态）。相比早期的通用后台看板外观，`v1.2.0` 将浏览器端正式定位为**交互式会计白皮书 + 可嵌入零依赖 Python 复式核算内核**：界面采用瑞士复式档案账簿（Swiss Double-Entry Archival Bookkeeping）视觉规范——暖色档案账页底（`#F8F7F2`）、深森绿页眉与对账横栏（`#14362B`）、绛红追回借方标识（`#991B1B`）、鼠尾草绿守恒校验标识（`#065F46`）、带细线分割的双录会计表格，以及衬线标题搭配等宽对齐数字；同时内置一键复制的 **Embed Kernel / CLI Verify** 弹窗，让工程团队可以直接复制 `PYTHONPATH=src python3 -m incentive_ledger verify` 与 `IncentiveKernel` 嵌入代码。Python 单元测试与集成测试、`tsc --noEmit` 严格类型检查、`node --check` 内联脚本检查，以及 headless Chromium 四层 MECE 页签 + 中英双语交互 + 弹窗复制与四张 1440×900 截图检查均已通过。

但这个版本目前刻意保持为“内存事件引擎 + 静态交互白皮书”，仍有几项实际的工程限制：第一，当前存储停留在进程内结构与 JSON 快照导出，尚未内置 PostgreSQL 行锁适配器或分布式事务表迁移脚本；第二，多用户并发抢同一预算池时的行级锁排队目前在单进程语义下验证，跨进程并发需要接入持久化数据库唯一键与行锁；第三，浏览器侧 `web/src/engine.ts` 是为白皮书对抗演示准备的同步镜像，生产使用仍应以 Python 内核和 `verify_reconciliation()` 为单一真相来源。

最后把边界说清楚，以下事情 `incentive-ledger` 刻意不做：

- 它不是支付网关或清算机构，不处理银行卡收单、ACH 划扣或资金托管，只消费外部已经结算的支付和退款事实。
- 它不是完整的电商系统或营销触达渠道，不管商品目录、库存物流，也不内置邮件、短信或推送通道，只管规则、预算、权益与对账证据。
- 它不是联盟客招募与税务打款平台，不包含创作者门户、W-9/1099 报税或自动化跨国佣金代付。
- 它也不是追求几十万 TPS 的分布式底层存储，而是服务于规则正确性、跨系统边界清晰度与可重放审计的增长内核。
