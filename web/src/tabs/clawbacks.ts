/// <reference path="../types.ts" />
/// <reference path="../i18n.ts" />
/// <reference path="../components.ts" />
/// <reference path="../engine.ts" />

namespace ILTabClawbacks {
  let approverInput = "ops:alice-lead";
  let proposalFeedback = "";

  export function render(
    container: HTMLElement,
    kernel: ILSandbox.BrowserLedgerKernel,
    onMutated: () => void
  ): void {
    const st = kernel.state;
    const openDiffs = st.diffs.filter((d) => d.status === "open");
    const fb = kernel.lastFeedback;

    const scenariosHtml = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${ILUI.esc(ILI18n.pick("Clawbacks & Risk Scenarios", "退款追回与风控处置场景"))}</h2>
            <p class="card-subtitle">${ILUI.esc(
              ILI18n.pick(
                "Execute 1-click offsetting reversals or balance freezes. Every action appends a balanced journal entry.",
                "点击一键追回或冻结余额，所有操作均生成借贷平衡的冲销/冻结凭证并同步更新账目。"
              )
            )}</p>
          </div>
          ${ILUI.badge(`${kernel.scenarios.filter((s) => s.status === "open").length} ${ILI18n.pick("open cases", "待处理")}`, "amber")}
        </div>
        ${
          fb
            ? `<div class="action-toast ${fb.tone}" style="margin-bottom:14px;">
                <div>
                  <strong>${ILUI.esc(ILI18n.pick(fb.title, fb.titleZh))}</strong>
                  <span class="toast-detail">${ILUI.esc(ILI18n.pick(fb.detail, fb.detailZh))}</span>
                </div>
                ${
                  fb.entryId
                    ? `<button type="button" class="btn-xs" data-inspect-entry="${ILUI.esc(fb.entryId)}">${ILUI.esc(
                        ILI18n.pick("Inspect Entry →", "查看分录 →")
                      )}</button>`
                    : ""
                }
              </div>`
            : ""
        }
        <div class="scenario-grid">
          ${kernel.scenarios
            .map((scn) => {
              const isOpen = scn.status === "open";
              const riskTone = scn.risk_score >= 80 ? "red" : scn.risk_score >= 30 ? "amber" : "emerald";
              return `<div class="scenario-card">
                <div class="scenario-head">
                  <div>
                    <div class="scenario-title">${ILUI.esc(ILI18n.pick(scn.title, scn.title_zh))}</div>
                    <div class="mono muted-xs">${ILUI.esc(scn.user_id)} · ${ILUI.esc(scn.order_id)}</div>
                  </div>
                  <div class="pill-group">
                    ${ILUI.badge(`Risk ${scn.risk_score}`, riskTone)}
                    ${ILUI.badge(ILI18n.statusLabel(scn.status), ILUI.statusTone(scn.status))}
                  </div>
                </div>
                <p class="scenario-desc">${ILUI.esc(ILI18n.pick(scn.subtitle, scn.subtitle_zh))}</p>
                <div class="evidence-chips">
                  ${scn.evidence.map((ev) => `<span class="ev-chip mono">${ILUI.esc(ev)}</span>`).join("")}
                </div>
                <div class="scenario-foot">
                  <div class="mono" style="font-size:12px;">
                    ${ILUI.esc(ILI18n.pick("Exposure", "涉及金额"))}: <strong>${ILUI.fmtCents(scn.recoverable_cents)}</strong>
                  </div>
                  <div class="pill-group">
                    ${
                      isOpen
                        ? scn.kind === "vip_goodwill_waiver"
                          ? `<button type="button" class="btn-xs" data-scn-action="waive" data-scn-id="${ILUI.esc(scn.id)}">${ILUI.esc(
                              ILI18n.pick("Approve Waiver", "审批豁免")
                            )}</button>
                             <button type="button" class="btn-xs danger" data-scn-action="clawback" data-scn-id="${ILUI.esc(scn.id)}">${ILUI.esc(
                              ILI18n.pick("Reverse & Clawback", "冲销并追回")
                            )}</button>`
                          : `<button type="button" class="btn-xs danger" data-scn-action="clawback" data-scn-id="${ILUI.esc(scn.id)}">${ILUI.esc(
                              ILI18n.pick("Reverse & Clawback", "冲销并追回")
                            )}</button>
                             <button type="button" class="btn-xs warn" data-scn-action="freeze" data-scn-id="${ILUI.esc(scn.id)}">${ILUI.esc(
                              ILI18n.pick("Freeze Balance", "冻结余额")
                            )}</button>`
                        : `<span class="muted-xs">${ILUI.esc(ILI18n.pick("Action recorded in ledger", "已入账处理"))}</span>`
                    }
                  </div>
                </div>
              </div>`;
            })
            .join("")}
        </div>
      </div>`;

    const diffsHtml = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${ILUI.esc(ILI18n.pick("Reconciliation Exceptions & Quarantine Queue", "对账异常与差异工单队列"))}</h2>
            <p class="card-subtitle">${ILUI.esc(
              ILI18n.pick(
                "Duplicate webhooks, late conversions, attribution conflicts, and pre-spent clawback deficits.",
                "重复回调、延迟转化、归因冲突及提前核销导致的追回缺口明细。"
              )
            )}</p>
          </div>
          ${ILUI.badge(`${openDiffs.length} ${ILI18n.pick("open", "待处理")}`, openDiffs.length > 0 ? "amber" : "emerald")}
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>${ILUI.esc(ILI18n.pick("Diff ID", "工单号"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Type", "差异类型"))}</th>
                <th>${ILUI.esc(ILI18n.pick("User / Entity", "用户 / 实体"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Amount", "差异金额"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Summary", "原因说明"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Status", "状态"))}</th>
              </tr>
            </thead>
            <tbody>
              ${st.diffs
                .slice(0, 12)
                .map(
                  (d) => `<tr>
                    <td class="mono cell-code">${ILUI.esc(d.diff_id)}</td>
                    <td>${ILUI.badge(ILI18n.diffTypeLabel(d.diff_type), d.diff_type === "clawback_deficit" ? "red" : "amber")}</td>
                    <td class="mono muted-xs">${ILUI.esc(d.user_id || d.entity_id)}</td>
                    <td class="text-right mono">${ILUI.fmtCents(d.amount_cents)}</td>
                    <td>${ILUI.esc(d.summary)}</td>
                    <td>
                      ${
                        d.status === "open"
                          ? `<button type="button" class="btn-xs" data-dismiss-diff="${ILUI.esc(d.diff_id)}">${ILUI.esc(
                              ILI18n.pick("Resolve", "关闭工单")
                            )}</button>`
                          : ILUI.badge(ILI18n.statusLabel(d.status), ILUI.statusTone(d.status))
                      }
                    </td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>`;

    const proposalsHtml = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${ILUI.esc(ILI18n.pick("Four-Eyes Approval Queue", "四眼复核审批队列"))}</h2>
            <p class="card-subtitle">${ILUI.esc(
              ILI18n.pick(
                "Manual adjustments require a distinct reviewer (approver_id ≠ proposer_id) before posting.",
                "手工调账与解冻提案须由与发起人不同的复核人审批后方可入账。"
              )
            )}</p>
          </div>
          <div class="field inline-field">
            <label for="govApproverInput">${ILUI.esc(ILI18n.pick("Reviewer ID", "复核审批人"))}</label>
            <input id="govApproverInput" type="text" class="text-input" value="${ILUI.esc(approverInput)}" />
          </div>
        </div>
        ${proposalFeedback ? `<div class="action-toast blue" style="margin-bottom:12px;"><span>${ILUI.esc(proposalFeedback)}</span></div>` : ""}
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>${ILUI.esc(ILI18n.pick("Proposal", "提案 ID"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Proposer", "发起人"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Target", "目标账户"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Reason", "原因说明"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Status", "状态"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Action", "操作"))}</th>
              </tr>
            </thead>
            <tbody>
              ${st.proposals
                .map(
                  (p) => `<tr>
                    <td class="mono cell-code">${ILUI.esc(p.proposal_id)}</td>
                    <td class="mono muted-xs">${ILUI.esc(p.proposer_id)}</td>
                    <td class="mono">${ILUI.esc(p.target_entity_id)}</td>
                    <td>${ILUI.esc(p.reason)}</td>
                    <td>${ILUI.badge(ILI18n.statusLabel(p.status), ILUI.statusTone(p.status))}</td>
                    <td>
                      ${
                        p.status === "PENDING_APPROVAL"
                          ? `<button type="button" class="btn-xs primary" data-approve-prop="${ILUI.esc(p.proposal_id)}">${ILUI.esc(
                              ILI18n.pick("Approve & Post", "审批入账")
                            )}</button>`
                          : `<span class="mono muted-xs">${ILUI.esc(p.approver_id || "")}</span>`
                      }
                    </td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>`;

    container.innerHTML = scenariosHtml + diffsHtml + proposalsHtml;

    container.querySelectorAll<HTMLButtonElement>("[data-scn-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sid = btn.dataset.scnId || "";
        const act = btn.dataset.scnAction as "clawback" | "freeze" | "waive";
        kernel.executeScenarioAction(sid, act);
        onMutated();
      });
    });

    container.querySelectorAll<HTMLElement>("[data-inspect-entry]").forEach((el) => {
      el.addEventListener("click", () => {
        const eid = el.dataset.inspectEntry;
        const entry = kernel.journalEntries.find((j) => j.entry_id === eid);
        if (entry) ILUI.openJournalInspector(entry);
      });
    });

    container.querySelectorAll<HTMLButtonElement>("[data-dismiss-diff]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const diffId = btn.dataset.dismissDiff;
        const diff = st.diffs.find((d) => d.diff_id === diffId);
        if (diff && diff.status === "open") {
          diff.status = "dismissed";
          diff.resolved_by = approverInput || "ops:reviewer";
          diff.resolved_at = new Date().toISOString();
          diff.resolution_note = "Resolved in Clawbacks & Risk console";
          kernel.recomputeReconciliation();
          onMutated();
        }
      });
    });

    const appIn = document.getElementById("govApproverInput") as HTMLInputElement | null;
    appIn?.addEventListener("input", () => {
      approverInput = appIn.value;
    });

    container.querySelectorAll<HTMLButtonElement>("[data-approve-prop]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = btn.dataset.approveProp || "";
        const res = kernel.approveProposal(pid, approverInput, "Approved in Clawbacks & Risk");
        proposalFeedback = res.message;
        onMutated();
      });
    });
  }
}
