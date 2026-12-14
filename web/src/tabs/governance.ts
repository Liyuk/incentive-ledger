/// <reference path="../types.ts" />
/// <reference path="../components.ts" />
/// <reference path="../charts.ts" />
/// <reference path="../engine.ts" />

namespace ILTabGovernance {
  let simExposedDollars = 40;
  let simLtvDollars = 120;
  let approverInput = "human:ops-lead-alice";
  let governanceFeedback = "";

  export function render(
    container: HTMLElement,
    kernel: ILSandbox.BrowserLedgerKernel,
    onMutated: () => void
  ): void {
    const st = kernel.state;

    const poolsHtml = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Campaign Budget Pools &amp; Immutable Rule Versions</h3>
            <p class="card-subtitle">available_budget = allocated − committed_outstanding − spent_realized − frozen + returned</p>
          </div>
        </div>
        <div class="grid-3">
          ${st.budget_pools
            .map((p) => {
              const alloc = Math.max(1, p.allocated_cents);
              const pctReal = (p.spent_realized_cents / alloc) * 100;
              const pctComm = (p.committed_outstanding_cents / alloc) * 100;
              const pctFrz = (p.frozen_cents / alloc) * 100;
              return `<div class="kpi-card">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <strong class="mono">${ILUI.esc(p.pool_id)}</strong>
                  ${p.auto_paused ? ILUI.badge("AUTO-PAUSED", "amber") : ILUI.badge("ACTIVE", "green")}
                </div>
                <div class="kpi-sub">${ILUI.esc(p.campaign_id)} · owner: ${ILUI.esc(p.owner)}</div>
                <div class="pool-bar" title="Realized + Committed + Frozen vs Allocated">
                  <div class="pool-seg" style="width:${pctReal.toFixed(1)}%;background:var(--primary);"></div>
                  <div class="pool-seg" style="width:${pctComm.toFixed(1)}%;background:#93c5fd;"></div>
                  <div class="pool-seg" style="width:${pctFrz.toFixed(1)}%;background:var(--red);"></div>
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;font-size:11.5px;gap:3px;">
                  <span>Allocated: <strong class="mono">${ILUI.fmtCents(p.allocated_cents)}</strong></span>
                  <span>Available: <strong class="mono" style="color:var(--green);">${ILUI.fmtCents(p.available_cents)}</strong></span>
                  <span>Committed: <span class="mono">${ILUI.fmtCents(p.committed_outstanding_cents)}</span></span>
                  <span>Realized: <span class="mono">${ILUI.fmtCents(p.spent_realized_cents)}</span></span>
                  <span>Frozen: <span class="mono">${ILUI.fmtCents(p.frozen_cents)}</span></span>
                  <span>Returned: <span class="mono">${ILUI.fmtCents(p.returned_cents)}</span></span>
                </div>
              </div>`;
            })
            .join("")}
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Campaign ID</th><th>Version</th><th>Status</th><th>Active Window (occurred_at)</th><th>Exclusivity Group</th><th>Attribution Plugin</th><th>Benefit</th><th class="text-right">Min Order / Cap</th></tr></thead>
            <tbody>
              ${st.campaigns
                .map(
                  (c) => `<tr>
                    <td class="mono">${ILUI.esc(c.campaign_id)}</td>
                    <td>${ILUI.badge(c.rule_version, "blue")}</td>
                    <td>${ILUI.badge(c.status, c.status === "running" ? "green" : c.status === "paused" ? "amber" : "slate")}</td>
                    <td class="mono" style="font-size:11px;">${ILUI.shortTs(c.effective_from)} → ${ILUI.shortTs(c.effective_until)}</td>
                    <td class="mono">${ILUI.esc(c.exclusivity_group)}</td>
                    <td class="mono">${ILUI.esc(c.attribution_mode)}</td>
                    <td class="mono">${ILUI.esc(c.benefit_type)} (${ILUI.fmtInt(c.reward_amount)})</td>
                    <td class="text-right mono">${ILUI.fmtCents(c.min_order_cents)} / ${ILUI.fmtCents(c.per_order_cap_cents)}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>`;

    const riskCounts = {
      allow: st.risk_assessments.filter((r) => r.decision === "allow").length,
      review: st.risk_assessments.filter((r) => r.decision === "review").length,
      block: st.risk_assessments.filter((r) => r.decision === "block").length,
      freeze: st.risk_assessments.filter((r) => r.decision === "freeze").length,
    };

    const riskHtml = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Explainable Risk Governance &amp; Expected Risk Cost Inspector</h3>
            <p class="card-subtitle">expected_risk_cost = abuse_probability × exposed_budget + false_positive_probability × lost_customer_value</p>
          </div>
          <div class="pill-bar">
            ${ILUI.badge(`ALLOW: ${riskCounts.allow}`, "green")}
            ${ILUI.badge(`REVIEW: ${riskCounts.review}`, "amber")}
            ${ILUI.badge(`BLOCK: ${riskCounts.block}`, "red")}
            ${ILUI.badge(`FREEZE: ${riskCounts.freeze}`, "red")}
          </div>
        </div>
        <div class="grid-2" style="margin-bottom:14px;">
          <div>
            <div class="slider-row">
              <div class="slider-item">
                <label><span>Exposed Reward Budget</span><span class="mono">$${simExposedDollars}</span></label>
                <input id="riskExpSlider" type="range" min="10" max="250" step="10" value="${simExposedDollars}" />
              </div>
              <div class="slider-item">
                <label><span>Customer LTV at Risk (False Positive)</span><span class="mono">$${simLtvDollars}</span></label>
                <input id="riskLtvSlider" type="range" min="30" max="400" step="10" value="${simLtvDollars}" />
              </div>
            </div>
            ${ILCharts.renderRiskCostCurve(simExposedDollars * 100, simLtvDollars * 100, 50, 450, 1200)}
          </div>
          <div class="table-wrap" style="max-height:280px;overflow-y:auto;">
            <table>
              <thead><tr><th>Risk ID</th><th>User / Order</th><th class="text-right">Score</th><th>Decision</th><th class="text-right">Exp Cost</th><th>Reasons</th></tr></thead>
              <tbody>
                ${st.risk_assessments
                  .slice(0, 20)
                  .map(
                    (r) => `<tr>
                      <td class="mono">${ILUI.esc(r.risk_id)}</td>
                      <td class="mono">${ILUI.esc(r.user_id)}<br><span style="font-size:10.5px;color:var(--muted);">${ILUI.esc(r.order_id || "—")}</span></td>
                      <td class="text-right mono">${r.risk_score}</td>
                      <td>${ILUI.badge(r.decision, ILUI.decisionTone(r.decision))}</td>
                      <td class="text-right mono">${ILUI.fmtCents(r.expected_risk_cost_cents)}</td>
                      <td class="mono" style="font-size:11px;">${ILUI.esc(r.risk_reasons.join(", "))}</td>
                    </tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>
      </div>`;

    const proposalsHtml = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Proposal-Only Agent &amp; MCP Governance Queue</h3>
            <p class="card-subtitle">AI agents can inspect read-only timelines and emit PENDING_APPROVAL drafts — only a distinct human approver_id can commit ledger transitions.</p>
          </div>
          <div class="field" style="width:220px;">
            <label>Human Approver ID (Four-Eyes)</label>
            <input id="govApproverInput" type="text" value="${ILUI.esc(approverInput)}" />
          </div>
        </div>
        ${governanceFeedback ? `<div class="banner" style="margin-bottom:12px;"><span>${ILUI.esc(governanceFeedback)}</span></div>` : ""}
        <div class="table-wrap">
          <table>
            <thead><tr><th>Proposal</th><th>Tool</th><th>Proposer</th><th>Target</th><th>Reason &amp; Payload</th><th>Status</th><th>Human Gate</th></tr></thead>
            <tbody>
              ${st.proposals
                .map(
                  (p) => `<tr>
                    <td class="mono">${ILUI.esc(p.proposal_id)}<br><span style="font-size:10.5px;color:var(--muted);">${ILUI.shortTs(p.created_at)}</span></td>
                    <td class="mono">${ILUI.esc(p.tool_name)}</td>
                    <td class="mono">${ILUI.esc(p.proposer_id)}</td>
                    <td class="mono">${ILUI.esc(p.target_entity_id)}</td>
                    <td>${ILUI.esc(p.reason)}<br><span class="mono" style="font-size:11px;color:var(--muted);">${ILUI.esc(JSON.stringify(p.payload))}</span></td>
                    <td>${ILUI.badge(p.status, ILUI.decisionTone(p.status))}</td>
                    <td>
                      ${
                        p.status === "PENDING_APPROVAL"
                          ? `<button class="action-btn" data-approve-prop="${ILUI.esc(p.proposal_id)}">Approve &amp; Commit</button>`
                          : `<span class="kpi-sub mono">${ILUI.esc(p.approver_id || "")}<br>${ILUI.esc(p.approval_note || "")}</span>`
                      }
                    </td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>`;

    container.innerHTML = poolsHtml + riskHtml + proposalsHtml;

    const expS = document.getElementById("riskExpSlider") as HTMLInputElement | null;
    const ltvS = document.getElementById("riskLtvSlider") as HTMLInputElement | null;
    const appIn = document.getElementById("govApproverInput") as HTMLInputElement | null;

    expS?.addEventListener("input", () => {
      simExposedDollars = Number(expS.value);
      render(container, kernel, onMutated);
    });
    ltvS?.addEventListener("input", () => {
      simLtvDollars = Number(ltvS.value);
      render(container, kernel, onMutated);
    });
    appIn?.addEventListener("input", () => {
      approverInput = appIn.value;
    });

    container.querySelectorAll<HTMLButtonElement>("[data-approve-prop]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = btn.dataset.approveProp || "";
        const res = kernel.approveProposal(pid, approverInput, "Approved in Governance UI");
        governanceFeedback = res.message;
        onMutated();
      });
    });
  }
}
