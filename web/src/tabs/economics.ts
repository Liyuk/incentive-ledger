/// <reference path="../types.ts" />
/// <reference path="../components.ts" />
/// <reference path="../charts.ts" />
/// <reference path="../engine.ts" />

namespace ILTabEconomics {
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
    const state = kernel.state;
    const totals = state.economics.totals;
    const recon = state.reconciliation;
    const opt = runClientOptimizer(optimizerBudgetDollars * 100, optimizerRiskPct * 100);

    const kpiHtml = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Gross Settled GMV</div>
          <div class="kpi-value">${ILUI.fmtCents(totals.gross_settled_cents)}</div>
          <div class="kpi-sub">${recon.summary.cash_facts_count} CashFacts · Refunds ${ILUI.fmtCents(totals.gross_refunded_cents)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Net Incremental Profit</div>
          <div class="kpi-value" style="color:var(--green);">${ILUI.fmtCents(totals.incremental_profit_cents)}</div>
          <div class="kpi-sub">Causal Treatment − Control P&amp;L</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Realized vs. Committed</div>
          <div class="kpi-value">${ILUI.fmtCents(totals.realized_subsidy_cents)}</div>
          <div class="kpi-sub">Committed Liability: ${ILUI.fmtCents(totals.committed_liability_cents)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Abuse Blocked &amp; Frozen</div>
          <div class="kpi-value" style="color:var(--amber);">${ILUI.fmtCents(totals.fraud_prevented_cents)}</div>
          <div class="kpi-sub">Expected Risk Cost: ${ILUI.fmtCents(totals.total_expected_risk_cost_cents)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Four-Ledger Drift</div>
          <div class="kpi-value" style="color:${recon.passed ? "var(--green)" : "var(--red)"};">${ILUI.fmtCents(recon.drift_cents)}</div>
          <div class="kpi-sub">${recon.checks.filter((c) => c.passed).length}/${recon.checks.length} invariants verified · ${recon.summary.open_diffs_count} open diffs</div>
        </div>
      </div>`;

    const checksHtml = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Hard $0.00 Conservation &amp; Boundary Verification</h3>
            <p class="card-subtitle">Strict separation of CashSettlementFact, EntitlementLedger, BudgetLedger, and PriceSnapshot — zero float drift, zero probabilistic writes</p>
          </div>
          ${ILUI.badge(recon.passed ? "VERIFIED $0.00 DRIFT" : "DRIFT DETECTED", recon.passed ? "green" : "red")}
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Invariant Check</th>
                <th>Status</th>
                <th class="text-right">Drift</th>
                <th>Verification Evidence</th>
              </tr>
            </thead>
            <tbody>
              ${recon.checks
                .map(
                  (c) => `<tr>
                    <td class="mono">${ILUI.esc(c.name)}</td>
                    <td>${ILUI.badge(c.passed ? "PASS" : "FAIL", c.passed ? "green" : "red")}</td>
                    <td class="text-right mono">${ILUI.fmtCents(c.drift_cents)}</td>
                    <td>${ILUI.esc(c.detail)}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>`;

    const chartItems: ILCharts.BarSeriesItem[] = state.economics.campaigns.map((c) => ({
      label: c.campaign_id.replace("CMP-", ""),
      treatmentPct: c.conversion_treatment_bps / 100,
      controlPct: c.conversion_control_bps / 100,
      profitCents: c.incremental_profit_cents,
    }));

    const econTableHtml = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Counterfactual Unit Economics &amp; Funnel (Treatment vs. Control Holdout)</h3>
            <p class="card-subtitle">incremental_profit = eligible × (conv_T − conv_C) × margin − realized_subsidy − channel_cost − fraud_ops_cost</p>
          </div>
        </div>
        <div class="grid-2" style="margin-bottom:14px;">
          <div>${ILCharts.renderLiftChart(chartItems)}</div>
          <div class="equation-box">
            <div style="font-weight:700;margin-bottom:6px;font-family:inherit;">Budget Accounting Identity Across All 6 Pools</div>
            <div>Allocated:  <strong>${ILUI.fmtCents(recon.summary.budget_allocated_cents)}</strong></div>
            <div>Committed:  <strong>${ILUI.fmtCents(recon.summary.budget_committed_cents)}</strong> (unredeemed liabilities)</div>
            <div>Realized:   <strong>${ILUI.fmtCents(recon.summary.budget_realized_cents)}</strong> (confirmed subsidy spend)</div>
            <div>Frozen:     <strong>${ILUI.fmtCents(recon.summary.budget_frozen_cents)}</strong> (risk hold / investigation)</div>
            <div>Returned:   <strong>${ILUI.fmtCents(recon.summary.budget_returned_cents)}</strong> (clawback recoveries)</div>
            <div style="margin-top:6px;padding-top:6px;border-top:1px dashed var(--border);">
              Available = Allocated − Committed − Realized − Frozen + Returned = <strong>${ILUI.fmtCents(recon.summary.budget_available_cents)}</strong>
            </div>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Campaign</th>
                <th class="text-right">Exposed → Eligible</th>
                <th class="text-right">Granted / Redeemed</th>
                <th class="text-right">Treat % vs Ctrl %</th>
                <th class="text-right">Lift</th>
                <th class="text-right">Realized Subsidy</th>
                <th class="text-right">Channel + Risk</th>
                <th class="text-right">Incremental Profit</th>
                <th class="text-right">Net ROI</th>
              </tr>
            </thead>
            <tbody>
              ${state.economics.campaigns
                .map(
                  (c) => `<tr>
                    <td><strong>${ILUI.esc(c.campaign_name)}</strong><br><span class="mono" style="font-size:11px;color:var(--muted);">${ILUI.esc(c.campaign_id)}</span></td>
                    <td class="text-right num">${ILUI.fmtInt(c.funnel.exposed)} → ${ILUI.fmtInt(c.funnel.eligible)}</td>
                    <td class="text-right num">${ILUI.fmtInt(c.funnel.granted)} / ${ILUI.fmtInt(c.funnel.redeemed)}</td>
                    <td class="text-right mono">${ILUI.fmtBps(c.conversion_treatment_bps)} vs ${ILUI.fmtBps(c.conversion_control_bps)}</td>
                    <td class="text-right">${ILUI.badge("+" + ILUI.fmtBps(c.incremental_lift_bps), "green")}</td>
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
            <h3 class="card-title">Diminishing-Returns &amp; Risk-Constrained Budget Optimizer</h3>
            <p class="card-subtitle">maximize Σ incremental_profit_i(b_i) subject to Σ b_i ≤ total_budget and risk_exposure_i(b_i) ≤ risk_limit_i</p>
          </div>
          ${ILUI.badge(`Expected Profit: ${ILUI.fmtCents(opt.expected_total_profit_cents)}`, "green")}
        </div>
        <div class="slider-row">
          <div class="slider-item">
            <label><span>Total Marketing Budget</span><span class="mono" id="optBudgetVal">${ILUI.fmtCents(optimizerBudgetDollars * 100)}</span></label>
            <input id="optBudgetSlider" type="range" min="5000" max="30000" step="1000" value="${optimizerBudgetDollars}" />
          </div>
          <div class="slider-item">
            <label><span>Max Risk Exposure Ceiling</span><span class="mono" id="optRiskVal">${optimizerRiskPct}%</span></label>
            <input id="optRiskSlider" type="range" min="5" max="40" step="1" value="${optimizerRiskPct}" />
          </div>
        </div>
        <div class="grid-2">
          <div id="optCurveHost">${ILCharts.renderDiminishingCurve(opt.curve)}</div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Campaign</th>
                  <th class="text-right">Risk %</th>
                  <th class="text-right">Allocated</th>
                  <th class="text-right">Expected Profit</th>
                  <th class="text-right">Marginal ROI</th>
                </tr>
              </thead>
              <tbody>
                ${opt.allocations
                  .map(
                    (a) => `<tr>
                      <td>${ILUI.esc(a.name)}${a.risk_capped ? " " + ILUI.badge("RISK CAPPED", "red") : ""}</td>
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

    container.innerHTML = kpiHtml + checksHtml + econTableHtml + optimizerHtml;

    const bSlider = document.getElementById("optBudgetSlider") as HTMLInputElement | null;
    const rSlider = document.getElementById("optRiskSlider") as HTMLInputElement | null;
    if (bSlider) {
      bSlider.addEventListener("input", () => {
        optimizerBudgetDollars = Number(bSlider.value);
        render(container, kernel);
      });
    }
    if (rSlider) {
      rSlider.addEventListener("input", () => {
        optimizerRiskPct = Number(rSlider.value);
        render(container, kernel);
      });
    }
  }
}
