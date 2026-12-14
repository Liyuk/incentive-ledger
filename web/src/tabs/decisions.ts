/// <reference path="../types.ts" />
/// <reference path="../i18n.ts" />
/// <reference path="../components.ts" />
/// <reference path="../charts.ts" />
/// <reference path="../engine.ts" />

namespace ILTabDecisions {
  let simExposedDollars = 40;
  let simLtvDollars = 120;
  let pluginFilter = "all";

  export function render(container: HTMLElement, kernel: ILSandbox.BrowserLedgerKernel): void {
    const st = kernel.state;
    const totals = st.economics.totals;

    const riskCounts = {
      allow: st.risk_assessments.filter((r) => r.decision === "allow").length,
      review: st.risk_assessments.filter((r) => r.decision === "review").length,
      block: st.risk_assessments.filter((r) => r.decision === "block").length,
      freeze: st.risk_assessments.filter((r) => r.decision === "freeze").length,
    };

    const layerHeader = `
      <div class="layer-strip decision">
        <div class="layer-strip-left">
          ${ILUI.badge(ILI18n.pick("DECISION LAYER · FORWARD POLICY EXECUTION", "决策规则层 · 前向策略与风控执行"), "purple")}
          <span>${ILUI.esc(
            ILI18n.pick(
              "Replayable forward policy evaluation: pluggable attribution bindings, stacking exclusivity, budget guardrails, and explainable risk rules.",
              "可重放前向策略决策：可插拔归因绑定、活动叠加互斥、预算硬上限守卫与可解释风控决策链。"
            )
          )}</span>
        </div>
        <span class="mono" style="font-size:11.5px;color:var(--muted);">NumberCategory: DECISION</span>
      </div>`;

    const kpiHtml = `
      <div class="kpi-grid" style="grid-template-columns:repeat(4, minmax(0, 1fr));">
        <div class="kpi-card">
          <div class="kpi-label">${ILUI.esc(ILI18n.pick("Campaign Rule Versions", "活动规则版本"))}</div>
          <div class="kpi-value">${st.campaigns.length}</div>
          <div class="kpi-sub">${st.campaigns.filter((c) => c.status === "running").length} ${ILUI.esc(ILI18n.pick("running · pinned by occurred_at", "生效中 · 按 occurred_at 锁定"))}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">${ILUI.esc(ILI18n.pick("Immutable Bindings", "不可变归因绑定"))}</div>
          <div class="kpi-value">${ILUI.fmtInt(st.attribution_bindings.length)}</div>
          <div class="kpi-sub">${ILUI.esc(ILI18n.pick("LastClick · InviteCode · Tiered", "末次点击 · 邀请码 · 阶梯裂变"))}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">${ILUI.esc(ILI18n.pick("Policy Guardrail Rejections", "前向守卫拦截"))}</div>
          <div class="kpi-value">${ILUI.fmtInt(st.ineligibility_log.length)}</div>
          <div class="kpi-sub">${ILUI.esc(ILI18n.pick("Exclusivity & cap auto-pause", "互斥组冲突与预算触顶拦截"))}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">${ILUI.esc(ILI18n.pick("Abuse Blocked & Frozen", "风险拦截与冻结金额"))}</div>
          <div class="kpi-value" style="color:var(--amber);">${ILUI.fmtCents(totals.fraud_prevented_cents)}</div>
          <div class="kpi-sub">${ILUI.esc(ILI18n.pick("Expected Risk Cost", "预期风险成本"))}: ${ILUI.fmtCents(totals.total_expected_risk_cost_cents)}</div>
        </div>
      </div>`;

    const campaignsHtml = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${ILUI.esc(ILI18n.pick("Campaign Stacking Exclusivity, Rule Versions & Budget Guardrails", "活动规则版本、叠加互斥组与预算守卫"))}</h3>
            <p class="card-subtitle">${ILUI.esc(
              ILI18n.pick(
                "CampaignVersion is pinned at event occurred_at; exclusivity_group prevents double-dipping and per_order_cap / pool caps enforce atomic guardrails.",
                "活动版本严格按事件 occurred_at 锁定；exclusivity_group 防止同组叠券套利，单笔封顶与预算池上限原子拦截超发。"
              )
            )}</p>
          </div>
        </div>
        <div class="table-wrap" style="margin-bottom:14px;">
          <table>
            <thead>
              <tr>
                <th>${ILUI.esc(ILI18n.pick("Campaign ID", "活动 ID"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Version", "版本"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Status", "状态"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Effective Window (occurred_at)", "生效窗口 (occurred_at)"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Exclusivity Group", "叠加互斥组"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Attribution Plugin", "归因插件"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Benefit", "激励权益"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Min Order / Cap", "门槛 / 封顶"))}</th>
              </tr>
            </thead>
            <tbody>
              ${st.campaigns
                .map(
                  (c) => `<tr>
                    <td class="mono">${ILUI.esc(c.campaign_id)}<br><span style="font-size:10.5px;color:var(--muted);">${ILUI.esc(c.budget_pool_id)}</span></td>
                    <td>${ILUI.badge(c.rule_version, "blue")}</td>
                    <td>${ILUI.badge(ILI18n.statusLabel(c.status), c.status === "running" ? "green" : c.status === "paused" ? "amber" : "slate")}</td>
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
        <h4 style="margin:6px 0 8px;">${ILUI.esc(ILI18n.pick(`Forward Policy Guardrail Log (${st.ineligibility_log.length})`, `前向策略守卫拦截记录 (${st.ineligibility_log.length})`))}</h4>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>${ILUI.esc(ILI18n.pick("Record ID", "记录 ID"))}</th>
                <th>${ILUI.esc(ILI18n.pick("User / Order", "用户 / 订单"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Campaign", "活动"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Guardrail Reason", "拦截原因"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Detail", "说明"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Decided At", "决策时间"))}</th>
              </tr>
            </thead>
            <tbody>
              ${st.ineligibility_log
                .slice(0, 20)
                .map(
                  (i) => `<tr>
                    <td class="mono">${ILUI.esc(i.record_id)}</td>
                    <td class="mono">${ILUI.esc(i.user_id)}<br><span style="font-size:10.5px;color:var(--muted);">${ILUI.esc(i.order_id || i.external_event_id)}</span></td>
                    <td class="mono">${ILUI.esc(i.campaign_id || "—")}</td>
                    <td>${ILUI.badge(ILI18n.reasonCodeLabel(i.reason_code), "amber")}</td>
                    <td>${ILUI.esc(i.detail)}</td>
                    <td class="mono" style="font-size:11px;">${ILUI.shortTs(i.decided_at)}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>`;

    const pluginTypes = ["all", "LastClickPlugin", "InviteCodePlugin", "TieredReferralPlugin"];
    const filteredBindings = st.attribution_bindings.filter(
      (b) => pluginFilter === "all" || b.plugin_name === pluginFilter
    );

    const attributionHtml = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${ILUI.esc(ILI18n.pick("Pluggable Attribution Rules & Immutable Bindings", "可插拔前向归因规则与不可变绑定"))}</h3>
            <p class="card-subtitle">${ILUI.esc(
              ILI18n.pick(
                "Forward attribution produces deterministic, immutable A → B bindings via LastClickPlugin, InviteCodePlugin, or TieredReferralPlugin.",
                "前向归因通过 LastClickPlugin / InviteCodePlugin / TieredReferralPlugin 生成不可变的 A → B 确定性绑定，外部渠道不可逆向覆盖。"
              )
            )}</p>
          </div>
          <div class="pill-bar">
            ${pluginTypes
              .map(
                (pt) =>
                  `<button class="pill-btn ${pluginFilter === pt ? "active" : ""}" data-attr-plugin="${ILUI.esc(pt)}">${ILUI.esc(
                    pt === "all" ? ILI18n.pick(`All (${st.attribution_bindings.length})`, `全部 (${st.attribution_bindings.length})`) : ILI18n.pluginLabel(pt)
                  )}</button>`
              )
              .join("")}
          </div>
        </div>
        <div class="grid-3" style="margin-bottom:12px;">
          <div class="kpi-card">
            <div class="kpi-label">LastClickPlugin</div>
            <div class="kpi-sub">${ILUI.esc(ILI18n.pick("Binds first-order / promo clicks within attribution window at occurred_at.", "在归因时间窗内按 occurred_at 绑定首单/活动末次有效点击。"))}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">InviteCodePlugin</div>
            <div class="kpi-sub">${ILUI.esc(ILI18n.pick("Locks invite-code referrer relationship permanently (immutable=true).", "按邀请码永久锁定推荐人关系（immutable=true），拦截后续抢归因。"))}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">TieredReferralPlugin</div>
            <div class="kpi-sub">${ILUI.esc(ILI18n.pick("Applies tiered referral rewards by settled order value & referrer count.", "结合实付门槛与阶梯裂变规则执行确定性分级返现决策。"))}</div>
          </div>
        </div>
        <div class="table-wrap" style="max-height:290px;overflow-y:auto;">
          <table>
            <thead>
              <tr>
                <th>${ILUI.esc(ILI18n.pick("Binding ID", "绑定 ID"))}</th>
                <th>${ILUI.esc(ILI18n.pick("User / Referrer", "用户 / 推荐人"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Plugin", "归因插件"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Channel / Invite", "渠道 / 邀请码"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Campaign @ Ver", "活动 @ 版本"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Immutability", "不可变性"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Occurred → Decided", "发生 → 决策时间"))}</th>
              </tr>
            </thead>
            <tbody>
              ${filteredBindings
                .slice(0, 40)
                .map(
                  (b) => `<tr>
                    <td class="mono">${ILUI.esc(b.binding_id)}</td>
                    <td class="mono">${ILUI.esc(b.user_id)}<br><span style="font-size:10.5px;color:var(--muted);">ref: ${ILUI.esc(b.referrer_id || "—")}</span></td>
                    <td class="mono">${ILUI.esc(ILI18n.pluginLabel(b.plugin_name))}</td>
                    <td class="mono">${ILUI.esc(b.channel)}${b.invite_code ? ` · ${ILUI.esc(b.invite_code)}` : ""}</td>
                    <td class="mono">${ILUI.esc(b.campaign_id)}@${ILUI.esc(b.rule_version)}</td>
                    <td>${ILUI.badge(b.immutable ? ILI18n.pick("IMMUTABLE", "不可变锁定") : "MUTABLE", "purple")}</td>
                    <td class="mono" style="font-size:11px;">${ILUI.shortTs(b.occurred_at)}<br>→ ${ILUI.shortTs(b.decided_at)}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>`;

    const riskHtml = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${ILUI.esc(ILI18n.pick("Explainable Risk Rules & Expected Risk Cost", "可解释风控规则链与预期风险成本"))}</h3>
            <p class="card-subtitle">expected_risk_cost = abuse_probability × exposed_budget + false_positive_probability × lost_customer_value</p>
          </div>
          <div class="pill-bar">
            ${ILUI.badge(`ALLOW: ${riskCounts.allow}`, "green")}
            ${ILUI.badge(`REVIEW: ${riskCounts.review}`, "amber")}
            ${ILUI.badge(`BLOCK: ${riskCounts.block}`, "red")}
            ${ILUI.badge(`FREEZE: ${riskCounts.freeze}`, "red")}
          </div>
        </div>
        <div class="grid-2" style="margin-bottom:0;">
          <div>
            <div class="slider-row">
              <div class="slider-item">
                <label><span>${ILUI.esc(ILI18n.pick("Exposed Reward Budget", "风险敞口预算"))}</span><span class="mono">$${simExposedDollars}</span></label>
                <input id="riskExpSlider" type="range" min="10" max="250" step="10" value="${simExposedDollars}" />
              </div>
              <div class="slider-item">
                <label><span>${ILUI.esc(ILI18n.pick("Customer LTV at Risk (False Positive)", "误杀客户损失价值 (LTV)"))}</span><span class="mono">$${simLtvDollars}</span></label>
                <input id="riskLtvSlider" type="range" min="30" max="400" step="10" value="${simLtvDollars}" />
              </div>
            </div>
            ${ILCharts.renderRiskCostCurve(simExposedDollars * 100, simLtvDollars * 100, 50, 450, 1200)}
          </div>
          <div class="table-wrap" style="max-height:300px;overflow-y:auto;">
            <table>
              <thead>
                <tr>
                  <th>${ILUI.esc(ILI18n.pick("Risk ID", "风控 ID"))}</th>
                  <th>${ILUI.esc(ILI18n.pick("User / Order", "用户 / 订单"))}</th>
                  <th class="text-right">${ILUI.esc(ILI18n.pick("Score", "风险分"))}</th>
                  <th>${ILUI.esc(ILI18n.pick("Decision & Ver", "决策与规则版本"))}</th>
                  <th class="text-right">${ILUI.esc(ILI18n.pick("Exp Cost", "预期成本"))}</th>
                  <th>${ILUI.esc(ILI18n.pick("Explainable Reasons", "命中风控原因"))}</th>
                </tr>
              </thead>
              <tbody>
                ${st.risk_assessments
                  .slice(0, 25)
                  .map(
                    (r) => `<tr>
                      <td class="mono">${ILUI.esc(r.risk_id)}</td>
                      <td class="mono">${ILUI.esc(r.user_id)}<br><span style="font-size:10.5px;color:var(--muted);">${ILUI.esc(r.order_id || "—")}</span></td>
                      <td class="text-right mono">${r.risk_score}</td>
                      <td>${ILUI.badge(ILI18n.statusLabel(r.decision), ILUI.decisionTone(r.decision))}<br><span class="mono" style="font-size:10.5px;color:var(--muted);">${ILUI.esc(r.rule_version)}</span></td>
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

    container.innerHTML = layerHeader + kpiHtml + campaignsHtml + attributionHtml + riskHtml;

    container.querySelectorAll<HTMLButtonElement>("[data-attr-plugin]").forEach((btn) => {
      btn.addEventListener("click", () => {
        pluginFilter = btn.dataset.attrPlugin || "all";
        render(container, kernel);
      });
    });

    const expS = document.getElementById("riskExpSlider") as HTMLInputElement | null;
    const ltvS = document.getElementById("riskLtvSlider") as HTMLInputElement | null;
    expS?.addEventListener("input", () => {
      simExposedDollars = Number(expS.value);
      render(container, kernel);
    });
    ltvS?.addEventListener("input", () => {
      simLtvDollars = Number(ltvS.value);
      render(container, kernel);
    });
  }
}
