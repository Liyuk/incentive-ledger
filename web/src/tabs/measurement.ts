/// <reference path="../types.ts" />
/// <reference path="../i18n.ts" />
/// <reference path="../components.ts" />
/// <reference path="../charts.ts" />
/// <reference path="../engine.ts" />

namespace ILTabMeasurement {
  let optimizerBudgetDollars = 20000;
  let optimizerRiskPct = 25;

  function runClientOptimizer(budgetCents: number, maxRiskBps: number): OptimizerResult {
    const stepCents = 50000;
    const profiles = [
      { campaign_id: "CMP-REFERRAL-CASHBACK", name: "Invite-a-Friend $25 Cashback", init: 16800, decay: 950, risk: 1100, cap: 650000 },
      { campaign_id: "CMP-FIRST-ORDER-TIER", name: "First-Order Tiered Coupon", init: 15200, decay: 1100, risk: 700, cap: 500000 },
      { campaign_id: "CMP-DOUBLE-POINTS", name: "2x Loyalty Points Promo", init: 14400, decay: 800, risk: 650, cap: 550000 },
      { campaign_id: "CMP-FLASH-POOL", name: "Budget-Capped Flash Pool", init: 13600, decay: 1450, risk: 1400, cap: 350000 },
      { campaign_id: "CMP-CLAWBACK-CASCADE", name: "High-Ticket Retention Bonus", init: 12900, decay: 1000, risk: 1650, cap: 400000 },
      { campaign_id: "CMP-FRAUD-RING", name: "Open-Link Social Promo (High Risk)", init: 11000, decay: 1800, risk: 3200, cap: 250000 },
    ];
    const allocs: Record<string, number> = {};
    const profits: Record<string, number> = {};
    for (const p of profiles) {
      allocs[p.campaign_id] = 0;
      profits[p.campaign_id] = 0;
    }
    let remaining = budgetCents;
    const curve: OptimizerResult["curve"] = [];

    const gainFor = (p: (typeof profiles)[0], cur: number): number => {
      if (cur + stepCents > p.cap || p.risk > maxRiskBps) return -1;
      const steps = Math.floor(cur / stepCents);
      const roi = Math.max(-5000, p.init - steps * p.decay);
      return Math.floor((stepCents * roi) / 10000);
    };

    while (remaining >= stepCents) {
      let best: (typeof profiles)[0] | null = null;
      let bestGain = 0;
      for (const p of profiles) {
        const g = gainFor(p, allocs[p.campaign_id]);
        if (g > bestGain) {
          bestGain = g;
          best = p;
        }
      }
      if (!best || bestGain <= 0) break;
      allocs[best.campaign_id] += stepCents;
      profits[best.campaign_id] += bestGain;
      remaining -= stepCents;
      const cumProfit = Object.values(profits).reduce((a, b) => a + b, 0);
      curve.push({
        spent_cents: budgetCents - remaining,
        cumulative_profit_cents: cumProfit,
        marginal_gain_cents: bestGain,
        campaign_id: best.campaign_id,
      });
    }

    return {
      total_budget_cents: budgetCents,
      allocated_total_cents: budgetCents - remaining,
      unallocated_reserve_cents: remaining,
      max_risk_exposure_bps: maxRiskBps,
      expected_total_profit_cents: Object.values(profits).reduce((a, b) => a + b, 0),
      allocations: profiles.map((p) => {
        const a = allocs[p.campaign_id];
        const pr = profits[p.campaign_id];
        return {
          campaign_id: p.campaign_id,
          name: p.name,
          allocated_cents: a,
          expected_profit_cents: pr,
          risk_bps: p.risk,
          risk_capped: p.risk > maxRiskBps,
          marginal_roi_bps: a > 0 ? Math.floor((pr * 10000) / a) : p.init,
        };
      }),
      curve,
    };
  }

  export function render(container: HTMLElement, kernel: ILSandbox.BrowserLedgerKernel): void {
    const st = kernel.state;
    const totals = stateTotals(st);
    const opt = runClientOptimizer(optimizerBudgetDollars * 100, optimizerRiskPct * 100);

    const layerHeader = `
      <div class="layer-strip measurement">
        <div class="layer-strip-left">
          ${ILUI.badge(
            ILI18n.pick("M-GRADE READ-ONLY BOUNDARY · NEVER WRITES TO S-GRADE LEDGERS", "M 级只读隔离边界 · 严禁写入 S 级事实/权益/预算账本"),
            "green"
          )}
          <span>${ILUI.esc(
            ILI18n.pick(
              "Counterfactual Treatment − Control attribution & budget simulation run strictly read-only (LedgerBoundaryViolationError blocks ledger mutations).",
              "反事实实验组−对照组归因、ROI 瀑布分析与预算分配模拟严格只读运行（内核强制拦截任何向 S 级账本写入的概率数值）。"
            )
          )}</span>
        </div>
        <span class="mono" style="font-size:11.5px;color:var(--muted);">NumberCategory: MEASUREMENT (READ-ONLY)</span>
      </div>`;

    const kpiHtml = `
      <div class="kpi-grid" style="grid-template-columns:repeat(4, minmax(0, 1fr));">
        <div class="kpi-card">
          <div class="kpi-label">${ILUI.esc(ILI18n.pick("Net Incremental Profit", "因果净增量利润 (net_incremental_profit)"))}</div>
          <div class="kpi-value" style="color:var(--green);">${ILUI.fmtCents(totals.netProfitCents)}</div>
          <div class="kpi-sub">${ILUI.esc(ILI18n.pick("Treatment − Control Holdout P&L", "实验组 − 对照保留组净收益"))}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">${ILUI.esc(ILI18n.pick("Incremental Gross Value", "因果增量毛利总值"))}</div>
          <div class="kpi-value">${ILUI.fmtCents(totals.grossValueCents)}</div>
          <div class="kpi-sub">${ILUI.esc(ILI18n.pick("Before subsidy, channel & risk costs", "扣除补贴、渠道与风控成本前"))}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">${ILUI.esc(ILI18n.pick("Total Marketing & Risk Cost", "营销补贴与渠道风控总成本"))}</div>
          <div class="kpi-value">${ILUI.fmtCents(totals.totalCostCents)}</div>
          <div class="kpi-sub">${ILUI.esc(ILI18n.pick("Subsidy + Channel + Fraud/Ops", "已实现补贴 + 渠道投放 + 风险运营"))}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">${ILUI.esc(ILI18n.pick("Multi-Touch Causal Samples", "只读多触点归因样本"))}</div>
          <div class="kpi-value">${ILUI.fmtInt(st.measurements.length)}</div>
          <div class="kpi-sub">${ILUI.esc(ILI18n.pick("Isolated from S-grade ledgers", "与 S 级权益/预算账本严格隔离"))}</div>
        </div>
      </div>`;

    const shortLabelMap: Record<string, [string, string]> = {
      "CMP-REFERRAL-CASHBACK": ["REFERRAL", "裂变返现"],
      "CMP-FIRST-ORDER-TIER": ["FIRST-ORDER", "首单阶梯"],
      "CMP-DOUBLE-POINTS": ["2X-POINTS", "双倍积分"],
      "CMP-FLASH-POOL": ["FLASH-POOL", "闪促池"],
      "CMP-FRAUD-RING": ["FRAUD-RING", "刷单环"],
      "CMP-CLAWBACK-CASCADE": ["CLAWBACK", "追回级联"],
    };

    const chartItems: ILCharts.BarSeriesItem[] = st.economics.campaigns.map((c) => {
      const pair = shortLabelMap[c.campaign_id];
      const label = pair ? ILI18n.pick(pair[0], pair[1]) : c.campaign_id.replace("CMP-", "");
      return {
        label,
        treatmentPct: c.conversion_treatment_bps / 100,
        controlPct: c.conversion_control_bps / 100,
        profitCents: c.incremental_profit_cents,
      };
    });

    const econCardHtml = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${ILUI.esc(ILI18n.pick("Holdout Treatment vs. Control Incremental Profit & ROI Waterfall", "实验组 vs 对照保留组因果增量利润与 ROI 瀑布图"))}</h3>
            <p class="card-subtitle">net_incremental_profit = eligible × (conv_T − conv_C) × margin − realized_subsidy − channel_cost − fraud_ops_cost</p>
          </div>
          ${ILUI.badge(ILI18n.pick("READ-ONLY CAUSAL MODEL", "只读因果度量模型"), "slate")}
        </div>
        <div class="grid-2">
          <div>${ILCharts.renderLiftChart(chartItems)}</div>
          <div>${ILCharts.renderRoiWaterfallChart(
            totals.grossValueCents,
            totals.realizedSubsidyCents,
            totals.channelCostCents,
            totals.fraudOpsCostCents,
            totals.netProfitCents
          )}</div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>${ILUI.esc(ILI18n.pick("Campaign", "活动"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Exposed → Eligible", "曝光 → 达标"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Granted / Redeemed", "发放 / 核销"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Treat vs Ctrl", "实验组 vs 对照组"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Lift", "净提升"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Gross Value", "增量毛利"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Realized Subsidy", "已实现补贴"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Channel + Risk", "渠道 + 风险成本"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Net Incr. Profit", "因果净增量利润"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Net ROI", "净 ROI"))}</th>
              </tr>
            </thead>
            <tbody>
              ${st.economics.campaigns
                .map(
                  (c) => `<tr>
                    <td><strong>${ILUI.esc(ILI18n.campaignName(c.campaign_id, c.campaign_name))}</strong><br><span class="mono" style="font-size:11px;color:var(--muted);">${ILUI.esc(c.campaign_id)}</span></td>
                    <td class="text-right num">${ILUI.fmtInt(c.funnel.exposed)} → ${ILUI.fmtInt(c.funnel.eligible)}</td>
                    <td class="text-right num">${ILUI.fmtInt(c.funnel.granted)} / ${ILUI.fmtInt(c.funnel.redeemed)}</td>
                    <td class="text-right mono">${ILUI.fmtBps(c.conversion_treatment_bps)} vs ${ILUI.fmtBps(c.conversion_control_bps)}</td>
                    <td class="text-right">${ILUI.badge("+" + ILUI.fmtBps(c.incremental_lift_bps), "green")}</td>
                    <td class="text-right mono">${ILUI.fmtCents(c.incremental_gross_value_cents)}</td>
                    <td class="text-right mono">${ILUI.fmtCents(c.realized_subsidy_cents)}</td>
                    <td class="text-right mono">${ILUI.fmtCents(c.channel_cost_cents + c.fraud_and_ops_cost_cents)}</td>
                    <td class="text-right mono" style="font-weight:700;color:${c.incremental_profit_cents >= 0 ? "var(--green)" : "var(--red)"};">${ILUI.fmtCents(c.incremental_profit_cents)}</td>
                    <td class="text-right mono">${ILUI.fmtBps(c.roi_bps)}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>`;

    const optimizerHtml = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${ILUI.esc(ILI18n.pick("Diminishing-Returns & Risk-Constrained Budget Allocation Simulator", "边际收益递减与风险约束预算分配模拟器"))}</h3>
            <p class="card-subtitle">maximize Σ net_incremental_profit_i(b_i) subject to Σ b_i ≤ total_budget and risk_exposure_i(b_i) ≤ risk_limit</p>
          </div>
          ${ILUI.badge(`${ILI18n.pick("Expected Profit", "预期总净利")}: ${ILUI.fmtCents(opt.expected_total_profit_cents)}`, "green")}
        </div>
        <div class="slider-row">
          <div class="slider-item">
            <label><span>${ILUI.esc(ILI18n.pick("Total Marketing Budget", "营销总预算上限"))}</span><span class="mono" id="optBudgetVal">${ILUI.fmtCents(optimizerBudgetDollars * 100)}</span></label>
            <input id="optBudgetSlider" type="range" min="5000" max="30000" step="1000" value="${optimizerBudgetDollars}" />
          </div>
          <div class="slider-item">
            <label><span>${ILUI.esc(ILI18n.pick("Max Risk Exposure Ceiling", "单活动最大风险暴露上限"))}</span><span class="mono" id="optRiskVal">${optimizerRiskPct}%</span></label>
            <input id="optRiskSlider" type="range" min="5" max="40" step="1" value="${optimizerRiskPct}" />
          </div>
        </div>
        <div class="grid-2" style="margin-bottom:0;">
          <div id="optCurveHost">${ILCharts.renderDiminishingCurve(opt.curve)}</div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>${ILUI.esc(ILI18n.pick("Campaign", "活动"))}</th>
                  <th class="text-right">${ILUI.esc(ILI18n.pick("Risk %", "风险暴露"))}</th>
                  <th class="text-right">${ILUI.esc(ILI18n.pick("Allocated", "建议拨款"))}</th>
                  <th class="text-right">${ILUI.esc(ILI18n.pick("Expected Profit", "预期净利"))}</th>
                  <th class="text-right">${ILUI.esc(ILI18n.pick("Marginal ROI", "边际 ROI"))}</th>
                </tr>
              </thead>
              <tbody>
                ${opt.allocations
                  .map(
                    (a) => `<tr>
                      <td>${ILUI.esc(ILI18n.campaignName(a.campaign_id, a.name))}${a.risk_capped ? " " + ILUI.badge(ILI18n.pick("RISK CAPPED", "超出风险上限"), "red") : ""}</td>
                      <td class="text-right mono">${(a.risk_bps / 100).toFixed(1)}%</td>
                      <td class="text-right mono">${ILUI.fmtCents(a.allocated_cents)}</td>
                      <td class="text-right mono" style="color:var(--green);font-weight:700;">${ILUI.fmtCents(a.expected_profit_cents)}</td>
                      <td class="text-right mono">${(a.marginal_roi_bps / 100).toFixed(0)}%</td>
                    </tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>
      </div>`;

    const multiTouchHtml = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${ILUI.esc(ILI18n.pick("Read-Only Multi-Touch Measurement Snapshots (MultiTouchMeasurementPlugin)", "只读多触点归因度量快照 (MultiTouchMeasurementPlugin)"))}</h3>
            <p class="card-subtitle">${ILUI.esc(
              ILI18n.pick(
                "Fractional channel weights live strictly in NumberCategory.MEASUREMENT — attempting to drive grants/budgets raises LedgerBoundaryViolationError.",
                "概率分摊权重严格锁定在 NumberCategory.MEASUREMENT——内核强制禁止其直接驱动任何 S 级权益发放或预算划扣。"
              )
            )}</p>
          </div>
          ${ILUI.badge("ISOLATED · READ-ONLY", "slate")}
        </div>
        <div class="table-wrap" style="max-height:240px;overflow-y:auto;">
          <table>
            <thead>
              <tr>
                <th>${ILUI.esc(ILI18n.pick("Measurement ID", "度量 ID"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Order / User", "订单 / 用户"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Model Version", "归因模型版本"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Fractional Channel Weights", "多触点概率权重"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Category", "数值口径"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Computed At", "计算时间"))}</th>
              </tr>
            </thead>
            <tbody>
              ${st.measurements
                .slice(0, 20)
                .map(
                  (m) => `<tr>
                    <td class="mono">${ILUI.esc(m.measurement_id)}</td>
                    <td class="mono">${ILUI.esc(m.order_id)}<br><span style="font-size:10.5px;color:var(--muted);">${ILUI.esc(m.user_id)}</span></td>
                    <td class="mono">${ILUI.esc(m.model_version)}</td>
                    <td class="mono" style="font-size:11px;">${ILUI.esc(JSON.stringify(m.channel_weights))}</td>
                    <td>${ILUI.badge("MEASUREMENT · READ-ONLY", "slate")}</td>
                    <td class="mono" style="font-size:11px;">${ILUI.shortTs(m.computed_at)}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>`;

    container.innerHTML = layerHeader + kpiHtml + econCardHtml + optimizerHtml + multiTouchHtml;

    const bSlider = document.getElementById("optBudgetSlider") as HTMLInputElement | null;
    const rSlider = document.getElementById("optRiskSlider") as HTMLInputElement | null;
    bSlider?.addEventListener("input", () => {
      optimizerBudgetDollars = Number(bSlider.value);
      render(container, kernel);
    });
    rSlider?.addEventListener("input", () => {
      optimizerRiskPct = Number(rSlider.value);
      render(container, kernel);
    });
  }

  function stateTotals(st: DemoBundle) {
    const camps = st.economics.campaigns;
    const grossValueCents = camps.reduce((a, c) => a + c.incremental_gross_value_cents, 0);
    const realizedSubsidyCents = camps.reduce((a, c) => a + c.realized_subsidy_cents, 0);
    const channelCostCents = camps.reduce((a, c) => a + c.channel_cost_cents, 0);
    const fraudOpsCostCents = camps.reduce((a, c) => a + c.fraud_and_ops_cost_cents, 0);
    const netProfitCents = st.economics.totals.incremental_profit_cents;
    return {
      grossValueCents,
      realizedSubsidyCents,
      channelCostCents,
      fraudOpsCostCents,
      totalCostCents: realizedSubsidyCents + channelCostCents + fraudOpsCostCents,
      netProfitCents,
    };
  }
}
