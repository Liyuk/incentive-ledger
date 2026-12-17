/// <reference path="../types.ts" />
/// <reference path="../i18n.ts" />
/// <reference path="../components.ts" />
/// <reference path="../engine.ts" />

namespace ILTabOverview {
  export function render(
    container: HTMLElement,
    kernel: ILSandbox.BrowserLedgerKernel,
    onMutated: () => void,
    onNavigateTab: (tab: TabKey) => void
  ): void {
    const kpis = kernel.getKpis();
    const accounts = kernel.getAccounts();
    const fb = kernel.lastFeedback;
    const activeWalletLiab = Math.max(0, kpis.outstandingLiabilityCents - kpis.heldLiabilityCents);
    const totalTracked = Math.max(
      1,
      kpis.redeemedCents + activeWalletLiab + kpis.heldLiabilityCents + kpis.netReclaimedCents
    );

    const walletRows = accounts.filter(
      (a) => a.account_id.startsWith("liab:wallet:") && a.account_id !== "liab:wallet:cohort_pool"
    );

    const kpiHtml = `
      <div class="kpi-grid-4">
        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">${ILUI.esc(ILI18n.pick("Total Credits Granted", "累计发放赠金"))}</span>
            ${ILUI.badge(ILI18n.pick("Issued", "已发放"), "blue")}
          </div>
          <div class="kpi-value num">${ILUI.fmtCents(kpis.totalGrantedCents)}</div>
          <div class="kpi-sub">${ILUI.esc(ILI18n.pick("Across 6 active & historical promo pools", "覆盖 6 个营销活动资金池"))}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">${ILUI.esc(ILI18n.pick("Redeemed", "已核销使用"))}</span>
            ${ILUI.badge(ILI18n.pick("Settled", "已核销"), "emerald")}
          </div>
          <div class="kpi-value num">${ILUI.fmtCents(kpis.redeemedCents)}</div>
          <div class="kpi-sub">${ILUI.esc(ILI18n.pick("Applied at checkout (FIFO burn)", "下单结账已抵扣 (FIFO 顺序)"))}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">${ILUI.esc(ILI18n.pick("Outstanding Liability", "未核销负债余额"))}</span>
            ${ILUI.badge(ILI18n.pick("Liability", "待核销"), "slate")}
          </div>
          <div class="kpi-value num">${ILUI.fmtCents(kpis.outstandingLiabilityCents)}</div>
          <div class="kpi-sub num">${ILUI.esc(ILI18n.pick("Available", "可用"))}: ${ILUI.fmtCents(activeWalletLiab)} · ${ILUI.esc(ILI18n.pick("Held", "冻结"))}: ${ILUI.fmtCents(kpis.heldLiabilityCents)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">${ILUI.esc(ILI18n.pick("Net Reclaimed", "已追回风控金额"))}</span>
            ${ILUI.badge(ILI18n.pick("Protected", "风控追回"), "amber")}
          </div>
          <div class="kpi-value num">${ILUI.fmtCents(kpis.netReclaimedCents)}</div>
          <div class="kpi-sub">${ILUI.esc(ILI18n.pick("Clawbacks recovered + held fraud balances", "退款追回冲销 + 风险冻结暂扣"))}</div>
        </div>
      </div>`;

    const quickActionsHtml = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${ILUI.esc(ILI18n.pick("Quick Actions · Live Ledger Simulator", "快捷账务操作 · 实时复式记账"))}</h2>
            <p class="card-subtitle">${ILUI.esc(
              ILI18n.pick(
                "Each action posts an immutable, balanced double-entry journal transaction and updates account balances.",
                "每项操作均向账本写入不可变的借贷平衡凭证，并实时刷新科目余额与试算表。"
              )
            )}</p>
          </div>
          <span class="mono muted-xs">alice=${ILUI.fmtCents(kernel.getAccountBalance("liab:wallet:user_alice"))} · bob=${ILUI.fmtCents(kernel.getAccountBalance("liab:wallet:user_bob"))}</span>
        </div>
        <div class="qa-grid">
          <button type="button" id="qaIssueCreditBtn" class="qa-btn primary">
            <span class="qa-btn-title">${ILUI.esc(ILI18n.pick("+ Issue $20 Credit", "+ 发放 $20 赠金"))}</span>
            <span class="qa-btn-sub">${ILUI.esc(ILI18n.pick("Grant welcome_20 to user_alice", "向 user_alice 发放 welcome_20"))}</span>
          </button>
          <button type="button" id="qaCheckoutBtn" class="qa-btn">
            <span class="qa-btn-title">${ILUI.esc(ILI18n.pick("Checkout $89 Order", "模拟 $89 下单核销"))}</span>
            <span class="qa-btn-sub">${ILUI.esc(ILI18n.pick("Burn wallet credit + charge card", "优先核销赠金 + 银行卡补差"))}</span>
          </button>
          <button type="button" id="qaRefundBtn" class="qa-btn">
            <span class="qa-btn-title">${ILUI.esc(ILI18n.pick("Refund & Clawback", "全额退款并自动追回"))}</span>
            <span class="qa-btn-sub">${ILUI.esc(ILI18n.pick("Reverse order & reclaim promo", "退回现金并按比例追回赠金"))}</span>
          </button>
          <button type="button" id="qaFreezeBtn" class="qa-btn danger">
            <span class="qa-btn-title">${ILUI.esc(ILI18n.pick("Hold / Freeze Account", "风险账户冻结"))}</span>
            <span class="qa-btn-sub">${ILUI.esc(ILI18n.pick("Move user_bob balance to escrow", "将 user_bob 余额转入冻结科目"))}</span>
          </button>
        </div>
        ${
          fb
            ? `<div class="action-toast ${fb.tone}">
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
      </div>`;

    const recentEntries = kernel.journalEntries.slice(0, 8);
    const pctRed = (kpis.redeemedCents / totalTracked) * 100;
    const pctAvail = (activeWalletLiab / totalTracked) * 100;
    const pctHeld = (kpis.heldLiabilityCents / totalTracked) * 100;
    const pctRecl = Math.max(0, ((kpis.netReclaimedCents - kpis.heldLiabilityCents) / totalTracked) * 100);

    const lowerGrid = `
      <div class="grid-overview-split">
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">${ILUI.esc(ILI18n.pick("Recent Journal Activity", "最近复式流水"))}</h2>
              <p class="card-subtitle">${ILUI.esc(
                ILI18n.pick("Click any row to inspect Debit/Credit postings and JSON payload.", "点击任意流水行可展开右侧借贷分录与 JSON 载荷抽屉。")
              )}</p>
            </div>
            <button type="button" id="overviewViewAllJournalBtn" class="btn-xs">${ILUI.esc(
              ILI18n.pick(`View All (${kernel.journalEntries.length}) →`, `查看全部 (${kernel.journalEntries.length}) →`)
            )}</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>${ILUI.esc(ILI18n.pick("Entry ID", "凭证号"))}</th>
                  <th>${ILUI.esc(ILI18n.pick("Description", "摘要"))}</th>
                  <th class="text-right">${ILUI.esc(ILI18n.pick("Amount", "发生额"))}</th>
                  <th>${ILUI.esc(ILI18n.pick("Status", "状态"))}</th>
                </tr>
              </thead>
              <tbody>
                ${recentEntries
                  .map(
                    (je) => `<tr class="clickable-row" data-inspect-entry="${ILUI.esc(je.entry_id)}">
                      <td>
                        <div class="mono cell-code">${ILUI.esc(je.entry_id)}</div>
                        <div class="mono muted-xs">${ILUI.shortTs(je.timestamp)}</div>
                      </td>
                      <td>
                        <div class="cell-primary">${ILUI.esc(ILI18n.pick(je.description, je.description_zh))}</div>
                        <div class="mono muted-xs">${ILUI.esc(je.idempotency_key)}</div>
                      </td>
                      <td class="text-right mono">${ILUI.fmtCents(je.debit_total_cents)}</td>
                      <td>${ILUI.badge(ILI18n.statusLabel(je.status), ILUI.statusTone(je.status))}</td>
                    </tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">${ILUI.esc(ILI18n.pick("Liability & Wallet Breakdown", "负债结构与重点钱包"))}</h2>
              <p class="card-subtitle">${ILUI.esc(
                ILI18n.pick("Net Settled Cash", "已清算净现金")
              )}: <strong class="num">${ILUI.fmtCents(kpis.settledCashCents)}</strong></p>
            </div>
            <button type="button" id="overviewViewAccountsBtn" class="btn-xs">${ILUI.esc(
              ILI18n.pick("Chart of Accounts →", "科目表 →")
            )}</button>
          </div>
          <div class="stacked-bar" aria-label="Credit lifecycle breakdown">
            <div class="seg-emerald" style="width:${pctRed.toFixed(1)}%"></div>
            <div class="seg-blue" style="width:${pctAvail.toFixed(1)}%"></div>
            <div class="seg-amber" style="width:${pctHeld.toFixed(1)}%"></div>
            <div class="seg-red" style="width:${pctRecl.toFixed(1)}%"></div>
          </div>
          <div class="legend-row">
            <span><i class="dot emerald"></i>${ILUI.esc(ILI18n.pick("Redeemed", "已核销"))} <strong class="num">${ILUI.fmtCents(kpis.redeemedCents)}</strong></span>
            <span><i class="dot blue"></i>${ILUI.esc(ILI18n.pick("Available", "待核销"))} <strong class="num">${ILUI.fmtCents(activeWalletLiab)}</strong></span>
            <span><i class="dot amber"></i>${ILUI.esc(ILI18n.pick("Held", "冻结"))} <strong class="num">${ILUI.fmtCents(kpis.heldLiabilityCents)}</strong></span>
          </div>

          <div class="wallet-mini-list">
            ${walletRows
              .map(
                (w) => `<div class="wallet-mini-row">
                  <div>
                    <div class="cell-primary mono">${ILUI.esc(w.account_id.replace("liab:wallet:", ""))}</div>
                    <div class="muted-xs">${ILUI.esc(w.subtitle || "")}</div>
                  </div>
                  <div class="wallet-mini-right">
                    <span class="mono cell-amount">${ILUI.fmtCents(w.available_cents)}</span>
                    ${ILUI.badge(ILI18n.statusLabel(w.status), ILUI.statusTone(w.status))}
                  </div>
                </div>`
              )
              .join("")}
          </div>
        </div>
      </div>`;

    container.innerHTML = kpiHtml + quickActionsHtml + lowerGrid;

    document.getElementById("qaIssueCreditBtn")?.addEventListener("click", () => {
      kernel.issueCredit("user_alice", "welcome_20", 2000);
      onMutated();
    });
    document.getElementById("qaCheckoutBtn")?.addEventListener("click", () => {
      kernel.checkoutOrder("user_alice", 8900, 2000, "welcome_20");
      onMutated();
    });
    document.getElementById("qaRefundBtn")?.addEventListener("click", () => {
      kernel.refundAndClawback("user_carol", 8900, 2000);
      onMutated();
    });
    document.getElementById("qaFreezeBtn")?.addEventListener("click", () => {
      kernel.freezeUserAccount("user_bob", "velocity_risk_hold");
      onMutated();
    });

    document.getElementById("overviewViewAllJournalBtn")?.addEventListener("click", () => onNavigateTab("journal"));
    document.getElementById("overviewViewAccountsBtn")?.addEventListener("click", () => onNavigateTab("accounts"));

    container.querySelectorAll<HTMLElement>("[data-inspect-entry]").forEach((el) => {
      el.addEventListener("click", () => {
        const eid = el.dataset.inspectEntry;
        const entry = kernel.journalEntries.find((j) => j.entry_id === eid);
        if (entry) ILUI.openJournalInspector(entry);
      });
    });
  }
}
