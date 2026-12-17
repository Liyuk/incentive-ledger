/// <reference path="../types.ts" />
/// <reference path="../i18n.ts" />
/// <reference path="../components.ts" />
/// <reference path="../engine.ts" />

namespace ILTabReconciliation {
  export function render(
    container: HTMLElement,
    kernel: ILSandbox.BrowserLedgerKernel,
    onOpenEmbedModal: () => void
  ): void {
    const st = kernel.state;
    const recon = st.reconciliation;
    const tb = kernel.getTrialBalance();

    const trialBalanceHtml = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${ILUI.esc(ILI18n.pick("Live Trial Balance", "实时会计试算平衡表"))}</h2>
            <p class="card-subtitle">${ILUI.esc(
              ILI18n.pick(
                "Assets + Expenses = Liabilities + Revenue + Equity across all posted double-entry journal lines.",
                "基于全部已入账复式分录实时核算：资产 + 费用 = 负债 + 收入 + 权益。"
              )
            )}</p>
          </div>
          <div class="pill-group">
            ${ILUI.badge(
              tb.differenceCents === 0
                ? ILI18n.pick("BALANCED · DIFF $0.00", "借贷平衡 · 差额 $0.00")
                : ILI18n.pick(`DIFF ${ILUI.fmtCents(tb.differenceCents)}`, `差额 ${ILUI.fmtCents(tb.differenceCents)}`),
              tb.differenceCents === 0 ? "emerald" : "red"
            )}
            <button type="button" id="exportCsvBtn" class="btn-xs">${ILUI.esc(ILI18n.pick("Export Journal CSV", "导出流水 CSV"))}</button>
            <button type="button" id="exportJsonBtn" class="btn-xs">${ILUI.esc(ILI18n.pick("Export JSON", "导出试算表 JSON"))}</button>
            <button type="button" id="reconEmbedKernelBtn" class="btn-xs primary">&lt;/&gt; ${ILUI.esc(
              ILI18n.pick("Embed Kernel SDK", "嵌入 Python 内核")
            )}</button>
          </div>
        </div>

        <div class="tb-equation-bar">
          <div class="tb-eq-part">
            <span class="muted-xs">${ILUI.esc(ILI18n.pick("Assets + Expenses", "资产 + 费用"))}</span>
            <strong class="mono">${ILUI.fmtCents(tb.leftSideCents)}</strong>
          </div>
          <span class="tb-eq-op">=</span>
          <div class="tb-eq-part">
            <span class="muted-xs">${ILUI.esc(ILI18n.pick("Liabilities + Revenue + Equity", "负债 + 收入 + 权益"))}</span>
            <strong class="mono">${ILUI.fmtCents(tb.rightSideCents)}</strong>
          </div>
          <span class="tb-eq-op">→</span>
          <div class="tb-eq-part">
            <span class="muted-xs">${ILUI.esc(ILI18n.pick("Trial Balance Difference", "试算平衡差额"))}</span>
            <strong class="mono" style="color:${tb.differenceCents === 0 ? "var(--emerald)" : "var(--red)"};">${ILUI.fmtCents(tb.differenceCents)}</strong>
          </div>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>${ILUI.esc(ILI18n.pick("Account Class", "会计要素类别"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Total Debits", "借方发生额"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Total Credits", "贷方发生额"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Net Balance", "净余额"))}</th>
              </tr>
            </thead>
            <tbody>
              ${tb.rows
                .map(
                  (r) => `<tr>
                    <td>
                      <div class="cell-primary">${ILUI.esc(ILI18n.pick(r.label, r.labelZh))}</div>
                    </td>
                    <td class="text-right mono">${ILUI.fmtCents(r.debitsCents)}</td>
                    <td class="text-right mono">${ILUI.fmtCents(r.creditsCents)}</td>
                    <td class="text-right mono cell-amount">${ILUI.fmtCents(r.netBalanceCents)}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
            <tfoot>
              <tr class="tfoot-total">
                <td>${ILUI.esc(ILI18n.pick("Posted Journal Totals (Σ Debit == Σ Credit)", "已入账借贷总额校验"))}</td>
                <td class="text-right mono">${ILUI.fmtCents(tb.totalDebitsCents)}</td>
                <td class="text-right mono">${ILUI.fmtCents(tb.totalCreditsCents)}</td>
                <td class="text-right mono" style="color:var(--emerald);">${ILUI.fmtCents(tb.differenceCents)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>`;

    const checksHtml = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${ILUI.esc(ILI18n.pick("Invariant Health Checks", "账本守恒健康校验"))}</h2>
            <p class="card-subtitle">${ILUI.esc(
              ILI18n.pick(
                "Continuous automated verification across journal postings, FIFO lots, budget pools, and order snapshots.",
                "对复式分录、FIFO 批次、预算池限额及算价快照执行自动化不变量校验。"
              )
            )}</p>
          </div>
          ${ILUI.badge(
            recon.passed
              ? ILI18n.pick(`${recon.checks.length}/${recon.checks.length} PASSED`, `${recon.checks.length}/${recon.checks.length} 全部通过`)
              : ILI18n.pick("CHECK FAILED", "校验异常"),
            recon.passed ? "emerald" : "red"
          )}
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>${ILUI.esc(ILI18n.pick("Invariant", "校验项目"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Status", "状态"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Drift", "偏差"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Verification Scope", "校验范围说明"))}</th>
              </tr>
            </thead>
            <tbody>
              ${recon.checks
                .map(
                  (c) => `<tr>
                    <td>
                      <div class="cell-primary">${ILUI.esc(ILI18n.checkName(c.name))}</div>
                      <div class="mono muted-xs">${ILUI.esc(c.name)}</div>
                    </td>
                    <td>${ILUI.badge(c.passed ? ILI18n.pick("pass", "通过") : ILI18n.pick("fail", "失败"), c.passed ? "emerald" : "red")}</td>
                    <td class="text-right mono">${ILUI.fmtCents(c.drift_cents)}</td>
                    <td>${ILUI.esc(ILI18n.checkDetail(c, st, kernel.journalEntries.length))}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>`;

    container.innerHTML = trialBalanceHtml + checksHtml;

    document.getElementById("exportCsvBtn")?.addEventListener("click", () => {
      ILUI.downloadTextFile("incentive-ledger-journal.csv", kernel.exportJournalCsv(), "text/csv;charset=utf-8");
    });
    document.getElementById("exportJsonBtn")?.addEventListener("click", () => {
      ILUI.downloadTextFile("incentive-ledger-trial-balance.json", kernel.exportTrialBalanceJson(), "application/json;charset=utf-8");
    });
    document.getElementById("reconEmbedKernelBtn")?.addEventListener("click", onOpenEmbedModal);
  }
}
