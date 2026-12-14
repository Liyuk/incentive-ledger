---
title: "incentive-ledger：面向增长与权益的可审计四账本边界内核"
seoTitle: "incentive-ledger：四账本增长与权益审计内核"
description: "零运行时依赖的 Python 3.12 内核与严格 TypeScript 交互沙盒，将现金事实、FIFO 权益、营销预算与算价快照拆成四本账，覆盖三时间戳归因隔离、可解释风控、部分退款比例追回与 $0.00 对账。"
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

我把之前两篇系统设计笔记里拆过的“边界管理器（Boundary Manager）”约束落成了一个可运行的开源参考内核与交互沙盒：[incentive-ledger](https://github.com/Liyuk/incentive-ledger)。仓库里有一个零第三方 `pip` 依赖的 Python 3.12 标准库核心，加上一套用严格模式 TypeScript 打包进单文件 HTML 的浏览器沙盒，方便直接用 402 条确定性模拟事件把重复回调、迟到转化、抢归因、自邀请刷单环和部分退款追回全部跑通。

## 把折扣后台改回四本账和三条时间线

之前设计增长基础设施时，我把整条链路拆成了互不越权的四个平面：外部渠道和交易系统只负责送来事实，规则层在三套时间线和三种数值口径下做决定，价值层维护四本相互独立、互不对等覆盖的账，最后把所有异常差异与对账证据留在证据层里。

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

这个结构里，有几个工程决定刻意和常见的促销后台反着走，任何一个选错都会在后续对账时埋雷。

**用四本分离的账替代单一 `credit` 余额。** 订单支付和退款事实放在只读的 `CashSettlementFact` 里，营销风控哪怕把作弊奖励冻结甚至整笔作废，也绝对不能反手修改或抹掉用户已经付过款的订单事实。用户拿到手的积分、返现和定向券进入 `EntitlementLedger`，每笔发放生成独立带过期时间的 FIFO 批次，严格遵守 `available = granted + adjusted - used - expired - frozen - reversed`。平台自己愿意承担的预算放进 `BudgetLedger`，区分 `committed_outstanding`（发出去但还没核销的负债）和 `spent_realized`（真实核销的补贴成本），预算一触顶自动把活动置为 `paused`。订单结账时另外生成不可变的 `PriceSnapshot`（`Quote -> Commit -> Charge -> Settle`），把命中的规则版本、互斥组和单笔封顶金额钉死，重试时绝不拿今天的规则重新算昨天的账。为了从源头杜绝浮点漂移，内核所有金额一律用整数 `cents`（分）和精确 `Decimal` 计算，传入 `float` 会直接触发 `TypeError`。

**把三个时间和三种数死死分开。** 每条外部事件同时记录 `occurred_at`（事件实际发生时间）、`received_at`（网关收到事件时间）和 `decided_at`（规则判决时间）。活动版本和资格窗口一律按 `occurred_at` 判定，`received_at - occurred_at` 用来度量延迟。同时在类型层把确定性事实（`FACT`）、可重放规则决定（`DECISION`）和概率多触点归因权重（`MEASUREMENT`）拆开，代码里强制拦截 `MEASUREMENT` 口径直接驱动权益或预算写入。像重复 webhook、超窗迟到事件、外部渠道试图覆盖已有 `A -> B` 邀请关系的重归因请求，都不会覆盖原记录，而是直接路由进带生命周期的 `ReconciliationDiff` 工作队列（`open -> investigating -> adjusted | dismissed`）。

**风险治理输出可解释动作，部分退款先冻后冲并显式挂账缺口。** 面对设备指纹聚集、60 分钟内同网段高速注册和 `A -> B -> C -> A` 循环自邀请，风控链不仅打出 `allow | review | block | freeze` 和命中的 `rule_version`、原因列表，还会计算双边预期风险成本 `expected_risk_cost = abuse_probability × exposed_budget + false_positive_probability × lost_customer_value`。当发生部分退款时，追回引擎用 `Decimal` 计算退款比例，先冻结未消费余额，再追加负向 `REVERSE` 流水并释放对应的预算占用；如果用户在退款前已经把奖励花掉了一部分，追回后把差额写进一条类型化的 `clawback_deficit` 对账差异单，而不允许把用户余额直接扣成负数。

**为什么不用现成开源或 SaaS 方案直接改，或者直接用通用状态库拼接？** 下手前我对 2026 年 12 月公开的同类产品和仓库做过一轮同口径核对：

| 方案 | 协议 / 定价（2026-12） | 核心定位 | 实际约束与放弃原因 |
|---|---|---|---|
| **Voucherify / Talon.One** | 闭源 SaaS（\$650+/月起或 Adyen 企业报价） | 成熟规则与全渠道券引擎 | 原始用户订单上下文离开自管网络；缺四账本负债区分与对照组净增量核算 |
| **TigerBeetle / Formance / Blnk** | Apache-2.0 / MIT | 金融级双录记账核心 | 只管账户间纯转账，没有活动版本窗、归因插件、设备风险队列与退款比例规则 |
| **OfferKit** | MIT（TypeScript，64 Stars） | 自托管 Agent 优先促销引擎 | 公开文档明确不处理逆向回滚（订单取消不冲销已核销奖励），且无预算负债台账 |
| **Medusa / Saleor** | MIT / BSD-3-Clause | 无头电商框架 | 促销模块深度绑定电商购物车和框架 ORM，难以作为跨产品线边界内核复用 |
| **RefRef / Rewardful** | AGPL-3.0 / 闭源 SaaS | SaaS 联盟客与分佣平台 | 聚焦联盟招募、W-9 税务与 Stripe 分成打款，不覆盖积分 FIFO、算价快照和部分退款追回 |
| **`incentive-ledger`** | **MIT（Python 3.12 + 严格 TS）** | **四账本增长与权益边界内核** | 专注跨系统边界、三时间戳隔离、比例追回与 `$0.00` 可审计演示，不碰支付清算通道 |

如果用 Django/FastAPI 配一张传统 Postgres 余额表来写，早期确实快两天，但一旦遇到“同一张券发了 \$100 还没用”“108 小时后补推了一笔旧版本转化”“用户花掉 2,500 积分后退一半货款”，单表很快就会被各种 `UPDATE balance` 补丁打穿，事后也无法按日志重放还原。反过来，在本地 Python 标准库内核里先把四本账、状态机和重放不变量跑实，再把前端沙盒用严格模式 TypeScript（开启 `strict`、`noImplicitAny`、`noUnusedLocals`）编译内联进零 CDN 的单文件 HTML，既能随时拿去接真实存储，也能直接在浏览器里做故障注入演示。

## 用 30 天 6 个场景的确定性模拟走一遍

仓库里的 [`demo_gen.py`](https://github.com/Liyuk/incentive-ledger/blob/main/src/incentive_ledger/demo_gen.py) 用固定种子 `Seed = 20261214` 跑出了 30 天（`2026-11-15` 至 `2026-12-14`）、**402 条事件、226 笔现金事实、185 个发放批次、601 份算价快照和 8 条对账差异工单**。全量样本里包含 `treatment` 实验组和 `control` 对照组，跑完所有到期清理与追回后，5 项全局守恒检查全部通过，账目漂移为 **`$0.00`**。

![Incentive Ledger 总览看板：展示 $0.00 对账校验表、因果增量利润与 6 个活动转化对比](./screenshots/hero.png)
*Tab 1（`?tab=economics`）给出全局 5 项守恒不变量校验、`treatment - control` 增量利润对比，以及带风险限额的预算分配曲线。*

整套模拟里，6 个活动刚好各自暴露了一个真实线上最常见的边界问题：

| 活动 ID | 模拟场景与核心机制 | 实验组 vs 对照组转化 | 已实现补贴 / 待核销负债 | 因果净增量利润 |
|---|---|---|---|---|
| `CMP-REFERRAL-CASHBACK` | 裂变 \$25 阶梯返现，含 3 次重复 webhook 抑制与 2 笔外部渠道抢归因冲突 | `18.95%` vs `8.42%` | \$330.00 / \$1,235.00 | **+\$1,734.65** |
| `CMP-FIRST-ORDER-TIER` | 首单满减 `v1`（\$15）升至 `v2`（\$20），含互斥组拦截与 108 小时迟到转化隔离 | `17.20%` vs `9.60%` | \$760.00 / \$0.00 | **+\$638.30** |
| `CMP-DOUBLE-POINTS` | 双倍积分 14 天 FIFO 过期，演示用户 `u_points_fifo` 消耗与到期账目溯源 | `20.43%` vs `12.17%` | \$304.00 / \$205.00 | **+\$1,163.61** |
| `CMP-FLASH-POOL` | 总额 \$2,500.00 闪促池，发满 10 笔后第 11 笔原子拦截并自动暂停活动 | `16.36%` vs `7.14%` | \$0.00 / \$2,500.00 | **+\$2,991.44** |
| `CMP-FRAUD-RING` | 6 个共用指纹账号与 `A -> B -> C -> A` 循环自邀请，触发 `FREEZE` 冻结 \$200.00 | `13.75%` vs `10.00%` | \$0.00 / \$240.00（另 \$200 冻结） | **-\$184.10** |
| `CMP-CLAWBACK-CASCADE` | 高客单返积分后提前消费再触发 25%/50% 部分退款，验证比例追回与缺口差异单 | `19.43%` vs `9.09%` | \$80.00 / \$520.00 | **+\$1,354.14** |

整个 30 天汇总下来，已结算总 GMV 为 **\$34,239.00**（退款 \$340.00），全盘 `treatment - control` 因果净增量利润为 **\$7,698.04**，向 6 个预算池总拨款 **\$25,000.00**（其中待核销负债 \$4,700.00、已实现补贴 \$1,474.00、风险冻结 \$200.00、剩余可用 **\$18,626.00**）。有意思的是，`CMP-FRAUD-RING` 尽管表面有 13.75% 转化，但扣除渠道投入和风险运营成本后实际净增量利润为负（-\$184.10），正好印证了只看活动转化率发奖励为什么会掩盖亏损。

![双入口证据时间线：展示用户 u_clawback_demo 从 $200 支付、4000 积分发放、消费 2500 分到 50% 退款后逆向冲销 1500 分与 $5.00 缺口差异](./screenshots/ledger-reconciliation.png)
*Tab 2（`?tab=ledgers`）落实统计与证据双入口设计：点进 `u_clawback_demo` 能看到完整的因果时间线与 5 美元追回缺口来源；切到 `u_points_fifo` 也能直接看到 11 月 16 日那批 2,000 积分先花掉 1,800 分、剩余 200 分在 11 月 30 日到期过期的全过程，而 12 月 4 日新发的 3,000 积分依然可用。*

在 Tab 3（`?tab=simulator`）里，我用 TypeScript 在浏览器本地完整重写了一份与后端语义一致的沙盒引擎。页面打开后不需要后端服务器，直接点按钮就能注入重复回调、108 小时迟到转化、抢归因请求、刷单环或自定义预消费比例后的部分退款，实时看着四本账和对账差异队列跟着一起跳变。

![浏览器对抗事件注入器：一键注入迟到事件、自邀请刷单环与部分退款后四本账保持 $0.00 漂移](./screenshots/adversarial-simulator.png)
*Tab 3（`?tab=simulator`）在连续注入三类对抗场景后，顶部守恒徽章依然保持 `✅ $0.00 Ledger Drift`，开放差异工单自动从 8 条增加到 10 条。*

为了防止 AI Agent 在运维场景下直接误改账目，[`proposals.py`](https://github.com/Liyuk/incentive-ledger/blob/main/src/incentive_ledger/proposals.py) 把代理接口做成“只读诊断 + 仅提案写入”。Agent 可以查询 `trace_entitlement_timeline` 和 `inspect_reconciliation_diffs`，但提交人工调账或解冻提案后状态只能停在 `PENDING_APPROVAL`，只有由另一个 `approver_id` 发起四眼审批才会真正写入账本流水。

## 目前的状态与边界限制

项目目前为 `v1.0.0`（`active` 状态），16 项 Python 单元测试与集成测试（覆盖四账本重放、防 `float` 校验、三时间戳版本隔离、风控环路、比例追回、四眼提案与单文件 HTML 包合法性检查）、`tsc --noEmit` 严格类型检查、`node --check` 内联脚本检查，以及 headless Chromium 四页签交互和三张 1440×900 截图检查均已通过。

但这个版本目前刻意保持为“内存事件引擎 + 静态交互沙盒”，它也有几项实际的工程限制：第一，当前存储停留在进程内结构与 JSON 快照导出，尚未内置 PostgreSQL 行锁适配器或分布式事务表迁移脚本；第二，多用户并发高热点抢同一预算池时的行级锁排队目前在单进程语义下验证，跨进程并发需要接入持久化数据库唯一键与行锁；第三，浏览器侧 `web/src/engine.ts` 是为沙盒对抗演示准备的同步镜像，生产使用仍应以 Python 内核和 `verify_reconciliation()` 为单一真相来源。

最后把边界说清楚，以下事情 `incentive-ledger` 刻意不做：

- 它不是支付网关或清算机构，不处理银行卡收单、ACH 划扣或资金托管，只消费外部已经结算的支付和退款事实。
- 它不是完整的电商系统或营销触达渠道，不管商品目录、库存物流，也不内置邮件、短信或推送通道，只管规则、预算、权益与对账证据。
- 它不是联盟客招募与税务打款平台，不包含创作者门户、W-9/1099 报税或自动化跨国佣金代付。
- 它也不是追求几十万 TPS 的分布式底层存储，而是服务于规则正确性、跨系统边界清晰度与可重放审计的增长内核。
