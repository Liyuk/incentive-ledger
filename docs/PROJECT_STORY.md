---
title: "incentive-ledger：赠金与促销补贴的复式记账内核与控制台"
seoTitle: "incentive-ledger：赠金与促销复式账本控制台"
description: "零运行时依赖的 Python 3.12 复式记账内核与 TypeScript 控制台，覆盖科目表、借贷平账流水抽屉、结账算价试算、部分退款比例追回与 $0.00 试算平衡。"
primaryQuery: "营销赠金复式账本系统 归因风控与退款追回"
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

做增长与计费系统时，最常出事故的从来不是“券怎么配置”，而是线上出异常后的三句追问：这 200 个积分为什么突然没了、一笔 50% 退款后已经花掉的返现到底算谁的、广告平台半夜补推了一笔三天前的转化到底该按今天的新规则还是上周的老规则算账。把这些问题拆开后你会发现，市面上两条成熟的开源路线其实各缺一块：金融核心账本（TigerBeetle、Formance、Blnk）能把转账借贷守得很死，但完全不理解活动版本、归因时间窗和设备聚簇风控；而促销引擎（OfferKit、Medusa、Saleor）会算满减，却经常把积分、券和营销预算压进同一个余额字段，甚至干脆不做退款回滚。

为了把规则算价、用户钱包负债、预算支出和退款追回真正用复式记账串起来，我整理了开源参考内核与交互控制台 [incentive-ledger](https://github.com/Liyuk/incentive-ledger)：底层是一个零第三方 `pip` 依赖的 Python 3.12 标准库核心，前端是用严格模式 TypeScript 编译进单文件 HTML 的账本控制台（支持 `中文 / EN` 实时切换），界面结构直接对齐 Modern Treasury Ledgers、Stripe Billing Credits、Talon.One 和 Blnk Finance 的日常操作习惯。

## 六大控制台视图与真实操作闭环

`v1.3.0` 把早期偏概念演示的页面彻底重构成贴近生产账务系统的六视图工作台，所有操作都直接向浏览器内的复式账本写入借贷平衡凭证：

![Incentive Ledger 账本总览（英文）：KPI、实时快捷操作与钱包余额](./screenshots/hero.png)
*账本总览（`?tab=overview&lang=en`）展示累计发放赠金、已核销使用、未核销负债余额与已追回风控金额；点击 `+ Issue $20 Credit`、`Checkout $89 Order`、`Refund & Clawback` 或 `Hold / Freeze Account` 会实时写入双录凭证并刷新余额。*

![Incentive Ledger 账本总览（中文）：完整中文 / EN 双语控制台](./screenshots/hero-zh.png)
*通过顶部 `中文 / EN` 切换开关或 `?lang=zh` 参数可一键切换全量中文账本控制台，顶栏始终保持单行紧凑布局。*

### 1. 账户科目表与复式流水抽屉

- **账户科目表（`?tab=accounts`）**：参照 Modern Treasury 与 Blnk Finance，将科目清晰划分为 `LIABILITY · User Credit Wallet`、`EXPENSE · Promo Subsidy`、`ASSET · Platform Funding Pool` 与 `REVENUE · Settled Orders`，实时展示每个钱包与活动科目的 **Pending / Posted / Available** 余额。
- **复式流水与右侧详情抽屉（`?tab=journal`）**：点击任意一行流水即可在右侧展开详情抽屉，逐行核对借方与贷方金额（`Σ Debit == Σ Credit` 精确到 `$0.01`），查看 `idempotency_key`、`correlation_id` 与结构化 JSON 载荷。

![复式流水右侧详情抽屉：逐行核对借贷平衡、幂等键与 JSON 载荷](./screenshots/journal-inspector.png)
*点击任意凭证（例如 `Checkout $89 Order` 生成的 `je_00014`）即可核验 `Stripe Settled Cash ($69.00) + user_alice Wallet ($20.00) == Settled Order Revenue ($89.00)`。*

### 2. 活动算价试算与风控追回

- **活动与算价（`?tab=campaigns`）**：参照 Talon.One 展示在投活动（`welcome_20`、`q4_vip_cashback`、`referral_25`、`loyalty_2x`、`flash_credit_250`、`social_invite_40`）的规则版本、互斥组与预算池进度，并提供结账算价试算器——可调节购物车金额（`$25–$300`）、优惠码、会员等级（`New / Standard / VIP`）与商品范围，实时查看折扣叠加、FIFO 赠金扣减顺序和单笔净毛利校验，还能一键将试算订单直接写入账本。

![活动规则与结账算价试算器：优惠叠加、FIFO 扣减顺序与净毛利校验](./screenshots/campaigns-calculator.png)
*算价器实时校验 `acq_primary` 互斥组规则、VIP 折扣、钱包赠金扣减以及扣除商品成本和 Stripe 手续费后的单笔净毛利。*

- **风控与追回（`?tab=clawbacks`）**：内置 4 类常见业务风控与退款场景（6 账号同设备自邀请刷单环、拆单凑满减阈值套利、部分退款按比例追回、高净值 VIP 服务豁免），点击 `Reverse & Clawback` 或 `Freeze Balance` 即可向账本追加冲回/冻结凭证；若用户退款前已提前花掉部分赠金，差额会显式挂账为 `clawback_deficit` 差异单，绝不允许把钱包余额扣成负数。人工调账提案保留四眼审批闸门（`approver_id != proposer_id`）。

### 3. 试算平衡表与 SDK 嵌入

- **对账校验（`?tab=reconciliation`）**：按会计等式 `Assets + Expenses = Liabilities + Revenue + Equity` 汇总实时试算平衡表，验证 `Difference = $0.00` 及 5 项守恒不变量，支持一键导出复式流水 CSV 与试算表 JSON，并可打开 `Embed Kernel` 弹窗复制 `PYTHONPATH=src python3 -m incentive_ledger verify` 命令与 Python `IncentiveKernel` 嵌入代码。

![对账校验与试算平衡表：资产加费用等于负债加收入加权益，差额 $0.00](./screenshots/reconciliation.png)

## 底层内核边界与同口径竞品对比

前端控制台之下，Python 内核依然严格守住四项确定性账本不变式：

- **`CashSettlementFact`**：只读外部支付与退款事实，风控冻结或追回奖励绝不篡改用户已支付订单的现金事实。
- **`EntitlementLedger`**：带过期时间的 FIFO 权益批次台账，严格遵守 `available = granted + adjusted - used - expired - frozen - reversed`。
- **`BudgetLedger`**：区分 `committed_outstanding`（已发未核销负债）与 `spent_realized`（真实核销成本），触顶自动暂停活动。
- **`PriceSnapshot`**：不可变的 `Quote -> Commit -> Charge -> Settle` 算价收据，按事件实际发生时间 `occurred_at` 锁定规则版本，保证延迟回调不拿新规则重算旧单。

| 方案 | 协议 / 定价（2026-12） | 核心定位 | 实际约束与放弃原因 |
|---|---|---|---|
| **Voucherify / Talon.One** | 闭源 SaaS（\$650+/月起或企业报价） | 成熟规则与全渠道券引擎 | 原始用户订单上下文离开自管网络；缺四账本负债区分与对照组净增量核算 |
| **TigerBeetle / Formance / Blnk** | Apache-2.0 / MIT | 金融级双录记账核心 | 只管账户间纯转账，没有活动版本窗、归因插件、设备风险队列与退款比例规则 |
| **OfferKit** | MIT（TypeScript） | 自托管 Agent 优先促销引擎 | 公开文档明确不处理逆向回滚（订单取消不冲销已核销奖励），且无预算负债台账 |
| **Medusa / Saleor** | MIT / BSD-3-Clause | 无头电商框架 | 促销模块深度绑定电商购物车和框架 ORM，难以作为跨产品线边界内核复用 |
| **RefRef / Rewardful** | AGPL-3.0 / 闭源 SaaS | SaaS 联盟客与分佣平台 | 聚焦联盟招募、W-9 税务与 Stripe 分成打款，不覆盖积分 FIFO、算价快照和部分退款追回 |
| **`incentive-ledger`** | **MIT（Python 3.12 + 严格 TS）** | **增长赠金复式账本内核与控制台** | 专注跨系统边界、借贷平账、三时间戳隔离与比例追回，不碰支付清算通道 |

## 30 天确定性模拟与工程限制

仓库里的 [`demo_gen.py`](https://github.com/Liyuk/incentive-ledger/blob/main/src/incentive_ledger/demo_gen.py) 跑出了 30 天（`2026-11-15` 至 `2026-12-14`）、**402 条事件、226 笔现金事实、185 个发放批次、601 份算价快照和 8 条对账差异工单**：全盘累计发放赠金 **\$6,414.00**（已核销 **\$1,474.00**、未核销负债 **\$4,900.00** 含风控冻结 **\$200.00**、已追回冲销 **\$40.00**），净增量利润 **\$7,698.04**，试算平衡差额与四账本对账漂移恒为 **`$0.00`**。

项目目前为 `v1.3.0`（`active` 状态）。当前仍刻意保持为“内存事件引擎 + 单文件静态交互控制台”，有几项实际的工程限制：第一，当前存储停留在进程内结构与 JSON/CSV 导出，尚未内置 PostgreSQL 行锁适配器或分布式事务表迁移脚本；第二，多用户并发抢同一预算池时的行级锁排队目前在单进程语义下验证，跨进程并发需要接入持久化数据库唯一键与行锁；第三，浏览器侧 `web/src/engine.ts` 是与 Python 内核对齐的同步镜像，生产使用仍应以 Python 内核和 `verify_reconciliation()` 为单一真相来源。

最后把边界说清楚，以下事情 `incentive-ledger` 刻意不做：

- 它不是支付网关或清算机构，不处理银行卡收单、ACH 划扣或资金托管，只消费外部已经结算的支付和退款事实。
- 它不是完整的电商系统或营销触达渠道，不管商品目录、库存物流，也不内置邮件、短信或推送通道，只管规则、预算、权益与对账证据。
- 它不是联盟客招募与税务打款平台，不包含创作者门户、W-9/1099 报税或自动化跨国佣金代付。
- 它也不是追求几十万 TPS 的分布式底层存储，而是服务于规则正确性、账目平账与可重放审计的增长账本内核。
