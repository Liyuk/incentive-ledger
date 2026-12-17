/// <reference path="../types.ts" />
/// <reference path="../i18n.ts" />
/// <reference path="../components.ts" />
/// <reference path="../engine.ts" />

namespace ILTabExceptions {
  let customRefundPct = 50;
  let customSpentPts = 2500;
  let customLagHours = 108;

  let diffFilterType = "all";
  let diffFilterStatus = "all";

  let selectedUser = "u_clawback_demo";
  let approverInput = "human:ops-lead-alice";
  let proposalFeedback = "";
  let scrollToDiffsOnRender = false;

  export function focusDiffQueue(): void {
    scrollToDiffsOnRender = true;
  }

  export function render(
    container: HTMLElement,
    kernel: ILSandbox.BrowserLedgerKernel,
    onMutated: () => void
  ): void {
    const st = kernel.state;
    const recon = st.reconciliation;
    const openDiffs = st.diffs.filter((d) => d.status === "open");
    const pendingProps = st.proposals.filter((p) => p.status === "PENDING_APPROVAL");

    const layerHeader = `
      <div class="layer-strip exception">
        <div class="layer-strip-left">
          ${ILUI.badge(ILI18n.pick("EXCEPTION & CLAWBACK LAYER · QUARANTINE & AUDIT", "异常追回与对抗层 · 隔离队列与四眼审批"), "red")}
          <span>${ILUI.esc(
            ILI18n.pick(
              "Tri-timestamp quarantine, proportional refund clawbacks, four-eyes proposals, and live adversarial injection.",
              "三时间戳隔离队列、部分退款比例追回、四眼审批队列与实时对抗事件注入。"
            )
          )}</span>
        </div>
        <div class="pill-bar">
          ${ILUI.badge(`${ILI18n.pick("Open Diffs", "待处理差异")}: ${openDiffs.length}`, "amber")}
          ${ILUI.badge(`${ILI18n.pick("Pending Proposals", "待审批提案")}: ${pendingProps.length}`, "purple")}
        </div>
      </div>`;

    const injectorHtml = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${ILUI.esc(ILI18n.pick("Interactive Adversarial Event Injector", "交互式对抗事件注入器"))}</h3>
            <p class="card-subtitle">${ILUI.esc(
              ILI18n.pick(
                "Trigger duplicate webhooks, self-referral fraud rings, late conversions, or 50% partial refunds live — verify $0.00 ledger conservation holds.",
                "在浏览器内核中实时注入重复回调、自邀请刷单环、跨版本迟到转化或 50% 部分退款，验证四账本始终保持 $0.00 零漂移。"
              )
            )}</p>
          </div>
          <div class="pill-bar">
            ${ILUI.badge(
              recon.passed
                ? ILI18n.pick(`LIVE PROOF: $0.00 DRIFT (${openDiffs.length} OPEN DIFFS)`, `实时校验：$0.00 漂移（${openDiffs.length} 条待处理）`)
                : ILI18n.pick("DRIFT DETECTED", "检测到漂移"),
              recon.passed ? "green" : "red"
            )}
            <button id="simResetBtn" class="action-btn secondary">↺ ${ILUI.esc(ILI18n.pick("Reset State", "重置演练"))}</button>
          </div>
        </div>

        <div class="chaos-grid">
          <div class="chaos-card">
            <div>
              <h4>🔁 ${ILUI.esc(ILI18n.pick("1. Duplicate Webhook Replay", "1. 重复 Webhook 重放"))}</h4>
              <p>${ILI18n.pick(
                'Replay an already-settled referral payment callback. Idempotency guard blocks double-grant and opens a <span class="mono">duplicate_event</span> diff.',
                '重放已结算的裂变支付回调。幂等键阻止重复发奖并生成 <span class="mono">duplicate_event</span> 差异工单。'
              )}</p>
            </div>
            <button id="injDupBtn" class="action-btn">${ILUI.esc(ILI18n.pick("Inject Duplicate Webhook", "注入重复 Webhook"))}</button>
          </div>

          <div class="chaos-card">
            <div>
              <h4>⏰ ${ILUI.esc(ILI18n.pick("2. Late Conversion (v1 → v2 Drift)", "2. 跨版本迟到转化 (v1 → v2)"))}</h4>
              <p>${ILI18n.pick(
                `Order with <span class="mono">occurred_at</span> under <span class="mono">v1</span> ($100) arrives ${customLagHours}h late after <span class="mono">v2</span> ($120) deployed.`,
                `事件 <span class="mono">occurred_at</span> 发生在 <span class="mono">v1</span> 期间，延迟 ${customLagHours} 小时在 <span class="mono">v2</span> 上线后才送达。`
              )}</p>
            </div>
            <button id="injLateBtn" class="action-btn">${ILUI.esc(ILI18n.pick(`Inject ${customLagHours}h Late Event`, `注入 ${customLagHours}h 迟到事件`))}</button>
          </div>

          <div class="chaos-card">
            <div>
              <h4>🔀 ${ILUI.esc(ILI18n.pick("3. Re-Attribution Reversal", "3. 外部渠道抢归因冲突"))}</h4>
              <p>${ILI18n.pick(
                'Paid search tries to overwrite an immutable <span class="mono">A → B</span> referral binding. Truth stays intact; opens <span class="mono">reattribution_conflict</span>.',
                '外部付费搜索尝试覆盖不可变的 <span class="mono">A → B</span> 推荐绑定。保留原始归因并路由至 <span class="mono">reattribution_conflict</span>。'
              )}</p>
            </div>
            <button id="injReattrBtn" class="action-btn">${ILUI.esc(ILI18n.pick("Inject Re-Attribution Claim", "注入抢归因请求"))}</button>
          </div>

          <div class="chaos-card">
            <div>
              <h4>🕸️ ${ILUI.esc(ILI18n.pick("4. Self-Referral Fraud Ring", "4. 自邀请刷单环爆发"))}</h4>
              <p>${ILI18n.pick(
                'Circular <span class="mono">A → B → A</span> on shared device <span class="mono">dev_fraud_ring_99</span>. Triggers <span class="mono">FREEZE</span> (score 96) while keeping paid cash intact.',
                '共享设备 <span class="mono">dev_fraud_ring_99</span> 触发 <span class="mono">A → B → A</span> 环路。风控冻结奖励（96 分）同时保留已支付现金事实。'
              )}</p>
            </div>
            <button id="injRingBtn" class="action-btn danger">${ILUI.esc(ILI18n.pick("Inject Self-Referral Ring", "注入自邀请刷单环"))}</button>
          </div>

          <div class="chaos-card">
            <div>
              <h4>💸 ${ILUI.esc(ILI18n.pick("5. 50% Partial Refund Clawback", "5. 部分退款比例追回与缺口"))}</h4>
              <p>${ILI18n.pick(
                `Order $200 → 4,000 pts, user spends <strong>${customSpentPts} pts</strong>, then triggers <strong>${customRefundPct}% refund</strong>. Reverses unspent &amp; logs <span class="mono">clawback_deficit</span>.`,
                `订单 $200 发 4,000 积分，用户先花 <strong>${customSpentPts} 分</strong>再退 <strong>${customRefundPct}%</strong>。逆向追回未消费余额并挂账 <span class="mono">clawback_deficit</span>。`
              )}</p>
            </div>
            <button id="injClawbackBtn" class="action-btn danger">${ILUI.esc(ILI18n.pick(`Inject ${customRefundPct}% Partial Refund`, `注入 ${customRefundPct}% 部分退款`))}</button>
          </div>

          <div class="chaos-card">
            <div>
              <h4>🛑 ${ILUI.esc(ILI18n.pick("6. Flash Pool Cap Exhaustion", "6. 闪促预算池触顶自动熔断"))}</h4>
              <p>${ILI18n.pick(
                'Attempt $250 grant against <span class="mono">POOL-FLASH</span> ($2,500 cap). Cash settles cleanly; reward auto-pauses at $0.00 available.',
                '向 <span class="mono">POOL-FLASH</span> 发起 $250 预留请求。订单现金照常结算，激励因预算耗尽自动熔断暂停。'
              )}</p>
            </div>
            <button id="injCapBtn" class="action-btn secondary">${ILUI.esc(ILI18n.pick("Trigger Cap Guard Check", "触发触顶熔断校验"))}</button>
          </div>
        </div>

        <div style="border-top:1px solid var(--border);padding-top:12px;">
          <div style="font-size:12px;font-weight:700;color:var(--muted);text-transform:uppercase;margin-bottom:8px;">${ILUI.esc(
            ILI18n.pick("Custom Adversarial Parameters (Scenarios 2 & 5)", "自定义对抗注入参数（场景 2 与场景 5）")
          )}</div>
          <div class="form-grid" style="grid-template-columns:repeat(3, minmax(0, 1fr));margin-bottom:0;">
            <div class="field">
              <label>${ILUI.esc(ILI18n.pick(`Partial Refund % (${customRefundPct}%)`, `部分退款比例 (${customRefundPct}%)`))}</label>
              <input id="simRefundPct" type="range" min="10" max="100" step="10" value="${customRefundPct}" />
            </div>
            <div class="field">
              <label>${ILUI.esc(ILI18n.pick(`Pre-Spent Points (${customSpentPts} / 4,000)`, `退款前已消费积分 (${customSpentPts} / 4,000)`))}</label>
              <input id="simSpentPts" type="range" min="0" max="4000" step="500" value="${customSpentPts}" />
            </div>
            <div class="field">
              <label>${ILUI.esc(ILI18n.pick(`Webhook Lateness (${customLagHours}h)`, `回调迟到时长 (${customLagHours} 小时)`))}</label>
              <input id="simLagHours" type="range" min="12" max="168" step="12" value="${customLagHours}" />
            </div>
          </div>
        </div>
      </div>`;

    const mutationLogAndQuarantine = `
      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">${ILUI.esc(ILI18n.pick(`Live Injection Mutation Log (${kernel.deltas.length})`, `实时注入变更日志 (${kernel.deltas.length})`))}</h3>
              <p class="card-subtitle">${ILUI.esc(ILI18n.pick("Every injection re-runs conservation checks and proves $0.00 drift.", "每次注入后自动重算四账本守恒校验，确保漂移恒为 $0.00。"))}</p>
            </div>
          </div>
          ${
            kernel.deltas.length === 0
              ? `<div class="kpi-sub" style="padding:18px 4px;">${ILUI.esc(
                  ILI18n.pick(
                    "Click any adversarial injector above to observe live ledger mutations, proportional clawbacks, and reconciliation diff generation.",
                    "点击上方任意对抗注入按钮，实时观察四账本变更、比例追回与差异工单生成过程。"
                  )
                )}</div>`
              : `<div class="timeline">
                  ${kernel.deltas
                    .map((d) => {
                      const title = ILI18n.pick(d.title, d.titleZh);
                      const outcome = ILI18n.pick(d.outcome, d.outcomeZh);
                      const summary = ILI18n.pick(d.summary, d.summaryZh);
                      const entries = ILI18n.pick("en", "zh") === "zh" ? d.newEntriesZh : d.newEntries;
                      return `<div class="tl-item ${d.reconciliationDriftCents === 0 ? "ok" : "danger"}">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                          <strong>#${d.stepId} · ${ILUI.esc(title)}</strong>
                          <span>${ILUI.badge(outcome, d.reconciliationDriftCents === 0 ? "blue" : "red")} ${ILUI.badge(
                            `${ILI18n.pick("Drift", "漂移")} ${ILUI.fmtCents(d.reconciliationDriftCents)}`,
                            "green"
                          )}</span>
                        </div>
                        <div style="margin-top:4px;">${ILUI.esc(summary)}</div>
                        <div class="kpi-sub mono" style="margin-top:5px;">${entries.map((n) => "• " + ILUI.esc(n)).join("<br>")}</div>
                      </div>`;
                    })
                    .join("")}
                </div>`
          }
        </div>

        <div id="quarantineDiffCard" class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">${ILUI.esc(ILI18n.pick("Tri-Timestamp Quarantine & Diff Queue", "三时间戳隔离与差异工单队列"))}</h3>
              <p class="card-subtitle">${ILUI.esc(
                ILI18n.pick(
                  '"A Difference Is a Work Item" — duplicate_event, window_late, reattribution_conflict, clawback_deficit.',
                  "“每笔差异都是可追踪工单”——涵盖重复事件、跨窗迟到、抢归因冲突与追回缺口。"
                )
              )}</p>
            </div>
            <div class="pill-bar">
              <select id="diffTypeFilter" class="appearance-select" style="width:170px;">
                <option value="all">${ILUI.esc(ILI18n.pick(`All Types (${st.diffs.length})`, `全部类型 (${st.diffs.length})`))}</option>
                ${Array.from(new Set<string>(st.diffs.map((d) => d.diff_type)))
                  .sort()
                  .map((t) => `<option value="${ILUI.esc(t)}" ${diffFilterType === t ? "selected" : ""}>${ILUI.esc(ILI18n.diffTypeLabel(t))}</option>`)
                  .join("")}
              </select>
              <select id="diffStatusFilter" class="appearance-select" style="width:130px;">
                <option value="all">${ILUI.esc(ILI18n.pick("All Statuses", "全部状态"))}</option>
                ${["open", "adjusted", "dismissed"]
                  .map((s) => `<option value="${s}" ${diffFilterStatus === s ? "selected" : ""}>${ILUI.esc(ILI18n.statusLabel(s))}</option>`)
                  .join("")}
              </select>
            </div>
          </div>
          <div class="table-wrap" style="max-height:360px;overflow-y:auto;">
            <table>
              <thead>
                <tr>
                  <th>${ILUI.esc(ILI18n.pick("Diff ID", "工单 ID"))}</th>
                  <th>${ILUI.esc(ILI18n.pick("Type / Status", "类型 / 状态"))}</th>
                  <th class="text-right">${ILUI.esc(ILI18n.pick("Amount", "差异金额"))}</th>
                  <th>${ILUI.esc(ILI18n.pick("Summary", "摘要与证据"))}</th>
                  <th>${ILUI.esc(ILI18n.pick("Action", "操作"))}</th>
                </tr>
              </thead>
              <tbody>
                ${st.diffs
                  .filter(
                    (d) =>
                      (diffFilterType === "all" || d.diff_type === diffFilterType) &&
                      (diffFilterStatus === "all" || d.status === diffFilterStatus)
                  )
                  .map(
                    (d) => `<tr>
                      <td class="mono">${ILUI.esc(d.diff_id)}<br><span style="font-size:10.5px;color:var(--muted);">${ILUI.esc(d.user_id || d.entity_id)}</span></td>
                      <td>${ILUI.badge(ILI18n.diffTypeLabel(d.diff_type), d.diff_type === "clawback_deficit" || d.diff_type === "reattribution_conflict" ? "red" : "amber")}<br>${ILUI.badge(ILI18n.statusLabel(d.status), ILUI.decisionTone(d.status))}</td>
                      <td class="text-right mono">${ILUI.fmtCents(d.amount_cents)}</td>
                      <td>${ILUI.esc(d.summary)}</td>
                      <td>${
                        d.status === "open"
                          ? `<button class="pill-btn" data-dismiss-diff="${ILUI.esc(d.diff_id)}">${ILUI.esc(ILI18n.pick("Dismiss", "忽略结单"))}</button>`
                          : `<span class="kpi-sub">${ILUI.esc(d.resolved_by || "done")}</span>`
                      }</td>
                    </tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>
      </div>`;

    const clawbackTraceHtml = renderClawbackAndExceptionTrace(st);

    const proposalsHtml = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${ILUI.esc(ILI18n.pick("Four-Eyes PENDING_APPROVAL Proposal Queue", "四眼审批队列 (PENDING_APPROVAL)"))}</h3>
            <p class="card-subtitle">${ILUI.esc(
              ILI18n.pick(
                "AI agents inspect diagnostics and emit PENDING_APPROVAL drafts — only a distinct human approver_id (approver_id ≠ proposer_id) can commit ledger mutations.",
                "AI Agent 仅可发起只读诊断与 PENDING_APPROVAL 提案草稿；必须由不同的复核人 approver_id 执行四眼审批才能落账。"
              )
            )}</p>
          </div>
          <div class="field" style="width:230px;">
            <label>${ILUI.esc(ILI18n.pick("Human Approver ID (Four-Eyes)", "人工审批人 ID（四眼原则）"))}</label>
            <input id="govApproverInput" type="text" value="${ILUI.esc(approverInput)}" />
          </div>
        </div>
        ${proposalFeedback ? `<div class="banner inline-notice" style="margin-bottom:12px;"><span>${ILUI.esc(proposalFeedback)}</span></div>` : ""}
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>${ILUI.esc(ILI18n.pick("Proposal", "提案 ID"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Tool", "工具名"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Proposer", "发起人"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Target", "目标实体"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Reason & Payload", "原因与载荷"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Status", "状态"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Human Gate", "人工审批闸门"))}</th>
              </tr>
            </thead>
            <tbody>
              ${st.proposals
                .map(
                  (p) => `<tr>
                    <td class="mono">${ILUI.esc(p.proposal_id)}<br><span style="font-size:10.5px;color:var(--muted);">${ILUI.shortTs(p.created_at)}</span></td>
                    <td class="mono">${ILUI.esc(p.tool_name)}</td>
                    <td class="mono">${ILUI.esc(p.proposer_id)}</td>
                    <td class="mono">${ILUI.esc(p.target_entity_id)}</td>
                    <td>${ILUI.esc(p.reason)}<br><span class="mono" style="font-size:11px;color:var(--muted);">${ILUI.esc(JSON.stringify(p.payload))}</span></td>
                    <td>${ILUI.badge(ILI18n.statusLabel(p.status), ILUI.decisionTone(p.status))}</td>
                    <td>
                      ${
                        p.status === "PENDING_APPROVAL"
                          ? `<button class="action-btn" data-approve-prop="${ILUI.esc(p.proposal_id)}">${ILUI.esc(ILI18n.pick("Approve & Commit", "审批并落账"))}</button>`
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

    container.innerHTML = layerHeader + injectorHtml + mutationLogAndQuarantine + clawbackTraceHtml + proposalsHtml;

    if (scrollToDiffsOnRender) {
      scrollToDiffsOnRender = false;
      document.getElementById("quarantineDiffCard")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    document.getElementById("simResetBtn")?.addEventListener("click", () => {
      kernel.reset();
      proposalFeedback = "";
      onMutated();
    });
    document.getElementById("injDupBtn")?.addEventListener("click", () => {
      kernel.injectDuplicateWebhook();
      onMutated();
    });
    document.getElementById("injLateBtn")?.addEventListener("click", () => {
      kernel.injectLateAttribution(customLagHours);
      onMutated();
    });
    document.getElementById("injReattrBtn")?.addEventListener("click", () => {
      kernel.injectReattributionConflict();
      onMutated();
    });
    document.getElementById("injRingBtn")?.addEventListener("click", () => {
      kernel.injectFraudRingBurst();
      onMutated();
    });
    document.getElementById("injClawbackBtn")?.addEventListener("click", () => {
      kernel.injectPartialRefundClawback(customRefundPct, customSpentPts);
      onMutated();
    });
    document.getElementById("injCapBtn")?.addEventListener("click", () => {
      kernel.injectBudgetCapHit();
      onMutated();
    });

    const refEl = document.getElementById("simRefundPct") as HTMLInputElement | null;
    const spEl = document.getElementById("simSpentPts") as HTMLInputElement | null;
    const lagEl = document.getElementById("simLagHours") as HTMLInputElement | null;
    refEl?.addEventListener("input", () => {
      customRefundPct = Number(refEl.value);
      render(container, kernel, onMutated);
    });
    spEl?.addEventListener("input", () => {
      customSpentPts = Number(spEl.value);
      render(container, kernel, onMutated);
    });
    lagEl?.addEventListener("input", () => {
      customLagHours = Number(lagEl.value);
      render(container, kernel, onMutated);
    });

    const dtSel = document.getElementById("diffTypeFilter") as HTMLSelectElement | null;
    const dsSel = document.getElementById("diffStatusFilter") as HTMLSelectElement | null;
    dtSel?.addEventListener("change", () => {
      diffFilterType = dtSel.value;
      render(container, kernel, onMutated);
    });
    dsSel?.addEventListener("change", () => {
      diffFilterStatus = dsSel.value;
      render(container, kernel, onMutated);
    });

    container.querySelectorAll<HTMLButtonElement>("[data-dismiss-diff]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const diffId = btn.dataset.dismissDiff;
        const diff = st.diffs.find((d) => d.diff_id === diffId);
        if (diff && diff.status === "open") {
          diff.status = "dismissed";
          diff.resolved_by = "operator:ui-triage";
          diff.resolved_at = "2026-12-14T23:55:00Z";
          diff.resolution_note = "Triaged and dismissed in Exception Queue";
          kernel.recomputeReconciliation();
          onMutated();
        }
      });
    });

    const userSelect = document.getElementById("evidenceUserSelect") as HTMLSelectElement | null;
    userSelect?.addEventListener("change", () => {
      selectedUser = userSelect.value;
      render(container, kernel, onMutated);
    });
    container.querySelectorAll<HTMLButtonElement>("[data-anchor-user]").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedUser = btn.dataset.anchorUser || "u_clawback_demo";
        render(container, kernel, onMutated);
      });
    });

    const appIn = document.getElementById("govApproverInput") as HTMLInputElement | null;
    appIn?.addEventListener("input", () => {
      approverInput = appIn.value;
    });
    container.querySelectorAll<HTMLButtonElement>("[data-approve-prop]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = btn.dataset.approveProp || "";
        const res = kernel.approveProposal(pid, approverInput, ILI18n.pick("Approved in Exception & Audit UI", "在异常追回控制台通过审批"));
        proposalFeedback = res.message;
        onMutated();
      });
    });
  }

  function renderClawbackAndExceptionTrace(st: DemoBundle): string {
    const userSet = new Set<string>();
    for (const d of st.diffs) if (d.user_id) userSet.add(d.user_id);
    for (const g of st.grants) if (g.clawed_back_units > 0 || g.status === "frozen") userSet.add(g.user_id);
    for (const f of st.cash_facts) userSet.add(f.user_id);
    const allUsers = Array.from(userSet).sort();
    if (!userSet.has(selectedUser) && allUsers.length) selectedUser = allUsers[0];

    const anchorUsers = [
      { id: "u_clawback_demo", label: ILI18n.pick("💸 Partial Refund Clawback ($5 Deficit)", "💸 部分退款追回（$5 缺口）") },
      { id: "u_late_v1", label: ILI18n.pick("⏰ 108h Late v1 Conversion", "⏰ 108h 跨版本迟到转化") },
      { id: "u_ref_buy_001", label: ILI18n.pick("🔀 Re-Attribution Conflict", "🔀 不可变归因抢归因冲突") },
      { id: "u_ring_01", label: ILI18n.pick("🕸️ Fraud Ring Freeze", "🕸️ 自邀请刷单环冻结") },
    ];

    const lots = st.entitlement_lots.filter((l) => l.user_id === selectedUser);
    const entries = st.entitlement_entries.filter((e) => e.user_id === selectedUser);
    const facts = st.cash_facts.filter((f) => f.user_id === selectedUser);
    const risks = st.risk_assessments.filter((r) => r.user_id === selectedUser);
    const diffs = st.diffs.filter((d) => d.user_id === selectedUser);
    const grants = st.grants.filter((g) => g.user_id === selectedUser);

    const clawbackGrants = grants.filter((g) => g.clawed_back_units > 0 || g.clawback_deficit_units > 0);
    const sumGranted = lots.reduce((a, l) => a + l.granted_amount, 0);
    const sumAdjusted = lots.reduce((a, l) => a + l.adjusted_amount, 0);
    const sumUsed = lots.reduce((a, l) => a + l.used_amount, 0);
    const sumExpired = lots.reduce((a, l) => a + l.expired_amount, 0);
    const sumFrozen = lots.reduce((a, l) => a + l.frozen_amount, 0);
    const sumReversed = lots.reduce((a, l) => a + l.reversed_amount, 0);
    const sumAvail = lots.reduce((a, l) => a + l.available_amount, 0);

    return `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${ILUI.esc(ILI18n.pick("Proportional Partial-Refund Clawbacks & Exception Causal Trace", "部分退款比例追回与异常因果溯源"))}: <span class="mono">${ILUI.esc(selectedUser)}</span></h3>
            <p class="card-subtitle">${ILUI.esc(
              ILI18n.pick(
                "Proportional clawbacks freeze/reverse unspent lots first and log clawback_deficit diffs when already spent — balances never go negative.",
                "部分退款按精确比例优先冻结并逆向冲销未消费余额，已预先消费的差额记入 clawback_deficit 工单，绝不允许负余额。"
              )
            )}</p>
          </div>
          <select id="evidenceUserSelect" class="appearance-select" style="width:220px;">
            ${allUsers.map((u) => `<option value="${ILUI.esc(u)}" ${u === selectedUser ? "selected" : ""}>${ILUI.esc(u)}</option>`).join("")}
          </select>
        </div>
        <div class="pill-bar" style="margin-bottom:12px;">
          ${anchorUsers
            .map(
              (a) =>
                `<button class="pill-btn ${selectedUser === a.id ? "active" : ""}" data-anchor-user="${ILUI.esc(a.id)}">${ILUI.esc(a.label)}</button>`
            )
            .join("")}
        </div>
        <div class="equation-box" style="margin-bottom:12px;">
          <strong>${ILUI.esc(ILI18n.pick("Lot Balance Check", "批次守恒状态"))}:</strong>
          available (${ILUI.fmtInt(sumAvail)}) =
          granted (${ILUI.fmtInt(sumGranted)}) + adjusted (${ILUI.fmtInt(sumAdjusted)})
          − used (${ILUI.fmtInt(sumUsed)}) − expired (${ILUI.fmtInt(sumExpired)})
          − frozen (${ILUI.fmtInt(sumFrozen)}) − reversed (${ILUI.fmtInt(sumReversed)})
          ${
            clawbackGrants.length
              ? ` · <strong>${ILUI.esc(ILI18n.pick("Clawed Back", "已追回"))}:</strong> ${ILUI.fmtInt(
                  clawbackGrants.reduce((a, g) => a + g.clawed_back_units, 0)
                )} | <strong>${ILUI.esc(ILI18n.pick("Deficit", "追回缺口"))}:</strong> ${ILUI.fmtCents(
                  clawbackGrants.reduce((a, g) => a + g.clawback_deficit_cents, 0)
                )}`
              : ""
          }
        </div>
        <div class="grid-2" style="margin-bottom:0;">
          <div class="timeline">
            ${facts
              .map(
                (f) => `<div class="tl-item ok">
                  <strong>${ILUI.badge("FACT", "blue")} ${ILUI.esc(ILI18n.factTypeLabel(f.fact_type))}</strong> (${ILUI.esc(f.order_id)}) · <span class="mono">${ILUI.fmtCents(f.gross_cents)}</span>
                  <div class="kpi-sub mono">occurred=${ILUI.shortTs(f.occurred_at)} · received=${ILUI.shortTs(f.received_at)}</div>
                </div>`
              )
              .join("")}
            ${risks
              .map(
                (r) => `<div class="tl-item ${r.decision === "allow" ? "ok" : "danger"}">
                  <strong>${ILUI.badge(`${ILI18n.pick("RISK", "风控")}: ${ILI18n.statusLabel(r.decision)} (${r.risk_score})`, ILUI.decisionTone(r.decision))}</strong> ${ILUI.esc(r.rule_version)} · expected_risk_cost=${ILUI.fmtCents(r.expected_risk_cost_cents)}
                  <div class="kpi-sub mono">${ILUI.esc(r.risk_reasons.join(", "))}</div>
                </div>`
              )
              .join("")}
          </div>
          <div class="timeline">
            ${entries
              .map(
                (e) => `<div class="tl-item ${e.entry_type === "REVERSE" || e.entry_type === "FREEZE" ? "danger" : e.entry_type === "EXPIRE" ? "warn" : "ok"}">
                  <div style="display:flex;justify-content:space-between;">
                    <span><strong>${ILUI.badge(e.entry_type, e.entry_type === "GRANT" ? "green" : e.entry_type === "CONSUME" ? "blue" : "red")}</strong> <span class="mono">${ILUI.fmtInt(e.amount)}</span> ${ILUI.esc(e.bucket)}</span>
                    <span class="mono" style="font-size:11px;color:var(--muted);">${ILUI.esc(e.lot_id)}</span>
                  </div>
                  <div class="kpi-sub">${ILUI.esc(e.reason)}</div>
                </div>`
              )
              .join("")}
            ${diffs
              .map(
                (d) => `<div class="tl-item danger">
                  <strong>${ILUI.badge(ILI18n.diffTypeLabel(d.diff_type), "red")} ${ILUI.badge(ILI18n.statusLabel(d.status), ILUI.decisionTone(d.status))}</strong> · <span class="mono">${ILUI.fmtCents(d.amount_cents)}</span>
                  <div style="margin-top:4px;">${ILUI.esc(d.summary)}</div>
                </div>`
              )
              .join("")}
          </div>
        </div>
      </div>`;
  }
}
