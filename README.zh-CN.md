# `incentive-ledger`

[![CI](https://github.com/Liyuk/incentive-ledger/actions/workflows/ci.yml/badge.svg)](https://github.com/Liyuk/incentive-ledger/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Python 3.12 Stdlib](https://img.shields.io/badge/Python-3.12%20零依赖-3776ab.svg)](./pyproject.toml)
[![TypeScript Strict](https://img.shields.io/badge/TypeScript-严格模式零CDN-3178c6.svg)](./tsconfig.json)

**可审计的增长与权益边界内核（Boundary Manager）：** 严格分离四本账（`CashSettlementFact` 现金事实账、`EntitlementLedger` 权益账、`BudgetLedger` 营销预算账、`PriceSnapshot` 算价快照），配套三时间戳归因隔离闸门、可解释风控治理链、部分退款比例追回、对照组增量经济核算与 **`$0.00` 守恒对账**，并提供零外部 CDN 的单文件 TypeScript 对抗沙盒。

**[在线体验交互式沙盒（GitHub Pages）](https://liyuk.github.io/incentive-ledger/)** · **[English README](./README.md)** · **[竞品全景与定位边界](./docs/COMPETITIVE_LANDSCAPE.md)** · **[v1.0.0 发布说明](https://github.com/Liyuk/incentive-ledger/releases/tag/v1.0.0)**

---

## 交互式沙盒预览

### 1. 对账证明与反事实单位经济（`?tab=economics`）
*5 项硬性 `$0.00` 守恒校验、6 个活动 `treatment - control` 因果净增量利润分析，以及带风险上限约束的边际收益递减预算分配器。*

![Incentive Ledger 总览与对账证明](docs/screenshots/hero.png)

### 2. 双入口账本流水与用户证据时间线（`?tab=ledgers`）
*支持下钻任一用户的完整因果链（`事实 → 归因 → 风控 → 预算 → FIFO 批次 → 对账差异`），回答“这 200 个积分为什么没了”以及部分退款追回缺口来源。*

![双入口账本流水与用户证据时间线](docs/screenshots/ledger-reconciliation.png)

### 3. 浏览器内实时对抗事件注入器（`?tab=simulator`）
*一键注入重复 webhook、迟到 108 小时的 `v1 → v2` 跨版本转化、外部渠道抢归因、自邀请刷单环、超额消费后的 50% 部分退款以及预算池触顶自动熔断，实时观察四账本联动更新且保持 `$0.00` 账目漂移。*

![实时对抗事件注入器](docs/screenshots/adversarial-simulator.png)

---

## 为什么需要它

很多团队把增长系统做成“活动后台 + 一张折扣表”，结果同时踩进两个坑：

- **通用金融账本**（`TigerBeetle`、`Formance`、`Blnk`、`Fragment`）擅长原子转账，但不知道什么叫 `occurred_at` 与 `received_at` 归因窗口、不可变 `rule_version` 快照、设备集群风险冻结或 `treatment - control` 增量毛利。
- **促销与裂变工具**（`Voucherify`、`Talon.One`、`OfferKit`、`Medusa`、`Rewardful`）擅长配券，但常把用户积分和平台预算混成单一 `credit` 余额、缺少退款追回（如 `OfferKit` 明确不支持订单取消回滚），或每年收取 `$650–$2,500+/月` 并把原始订单事件留在外部云端。

`incentive-ledger` 把营销增长系统实现为**边界管理器（Boundary Manager）**：订单系统继续拥有交易真相，内核只消费已结算事实，在明确版本的规则下完成算价、风控、预算预留、权益发放、比例追回与差异队列流转。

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

## 五项核心能力

1. **四账本复式守恒内核（`src/incentive_ledger/ledgers.py`）**
   - 全链路采用整数最小单位（`cents`）与 `Decimal` 精确计算，传入 `float` 直接抛出 `TypeError`。
   - 严格区分只读 `CashSettlementFact`、带 FIFO 过期批次的 `EntitlementLedger`（`available = granted + adjusted - used - expired - frozen - reversed`）、`BudgetLedger`（`available = allocated - committed_outstanding - spent_realized - frozen + returned`，达上限自动熔断暂停）以及 `PriceSnapshot`（`Quote -> Commit -> Charge -> Settle`，含互斥组与封顶校验）。
2. **三时间戳接入闸门与可插拔归因（`src/incentive_ledger/attribution.py`）**
   - 严格区分 `occurred_at`、`received_at`、`decided_at`，按 `occurred_at` 匹配历史活动版本。
   - 隔离 S 级确定性 `FACT`/`DECISION` 与概率性 `MEASUREMENT`（`MultiTouchMeasurementPlugin` 禁止写入核心账本）。
   - 重复回调、迟到转化与重归因冲突自动路由到 `ReconciliationDiff` 工作队列，绝不覆盖原始事实或已绑定的 `A -> B` 关系。
3. **可解释风控治理链与部分退款比例追回（`risk.py`、`clawback.py`）**
   - 支持速度突增、设备/支付指纹聚簇、循环邀请环路（`A -> B -> C -> A`）检测，输出 `{risk_score, risk_reasons, rule_version, decision, expected_risk_cost}`，拦截奖励发放但保留合法支付订单。
   - 部分退款按精确比例优先冻结并逆向冲销未消费余额，返还预算占用；若用户已提前消费，生成带证据链的 `clawback_deficit` 差异单。
4. **30 天 6 场景确定性模拟（`Seed = 20261214`）**
   - **402 条事件 · 226 条 CashFacts · 185 笔发放/批次 · 601 份 PriceSnapshots · 8 条差异工单 · `$0.00` 漂移**：
   - 覆盖裂变返现与重归因冲突、首单阶梯券 `v1→v2` 跨版本延迟、双倍积分 FIFO 过期（`u_points_fifo` 演示 200 积分过期与 3,000 积分留存）、`$2,500` 闪促池自动熔断暂停、设备集群刷单环冻结，以及 `u_clawback_demo` 消费 2,500 分后 50% 退款触发 `$15.00` 逆向追回与 `$5.00` `clawback_deficit` 差异。
   - 汇总口径：已结算 GMV `$34,239.00`，因果增量净利润 **`$7,698.04`**，已实现补贴 `$1,474.00`，待核销负债 `$4,700.00`，`$25,000.00` 总拨款中剩余可用 `$18,626.00`，对账漂移 **`$0.00`**。
5. **只读诊断 + 仅提案（Proposal-Only）Agent / MCP 适配层（`proposals.py`、`AGENTS.md`、`SKILL.md`）**
   - 诊断工具自由查询；人工调账、规则升级与风控解冻一律只能提交 `PENDING_APPROVAL` 提案，必须由不同的审批人 `approver_id` 四眼确认后才能落账。

---

## 快速上手

```bash
git clone https://github.com/Liyuk/incentive-ledger.git
cd incentive-ledger

# 1. 运行 Python 3.12 单元测试与集成测试（16 项，零第三方 pip 依赖）
PYTHONPATH=src python3 -m unittest discover -s tests -v

# 2. 运行 6 场景模拟并执行 $0.00 守恒校验
PYTHONPATH=src python3 -m incentive_ledger demo
PYTHONPATH=src python3 -m incentive_ledger verify

# 3. 命令行追踪典型个案与差异队列
PYTHONPATH=src python3 -m incentive_ledger trace u_clawback_demo
PYTHONPATH=src python3 -m incentive_ledger trace u_points_fifo
PYTHONPATH=src python3 -m incentive_ledger diffs --status open

# 4. 严格 TypeScript 类型检查并重新打包离线零 CDN 沙盒 docs/index.html
npm ci
npm run typecheck
npm run build:demo
```

---

## 协议

MIT © 2026 [Liyuk](https://github.com/Liyuk)
