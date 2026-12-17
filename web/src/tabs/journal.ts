/// <reference path="../types.ts" />
/// <reference path="../i18n.ts" />
/// <reference path="../components.ts" />
/// <reference path="../engine.ts" />

namespace ILTabJournal {
  let statusFilter: "all" | JournalStatus = "all";
  let searchQuery = "";

  export function render(container: HTMLElement, kernel: ILSandbox.BrowserLedgerKernel): void {
    const q = searchQuery.trim().toLowerCase();
    const filtered = kernel.journalEntries.filter((je) => {
      if (statusFilter !== "all" && je.status !== statusFilter) return false;
      if (!q) return true;
      return (
        je.entry_id.toLowerCase().includes(q) ||
        je.idempotency_key.toLowerCase().includes(q) ||
        je.correlation_id.toLowerCase().includes(q) ||
        (je.user_id || "").toLowerCase().includes(q) ||
        (je.order_id || "").toLowerCase().includes(q) ||
        je.description.toLowerCase().includes(q) ||
        je.description_zh.toLowerCase().includes(q)
      );
    });

    const toolbar = `
      <div class="card compact-card">
        <div class="card-header" style="margin-bottom:0;padding-bottom:0;border-bottom:none;">
          <div>
            <h2 class="card-title">${ILUI.esc(ILI18n.pick("Immutable Journal Entries", "不可变复式记账流水"))}</h2>
            <p class="card-subtitle">${ILUI.esc(
              ILI18n.pick(
                "Click any journal entry row to inspect balanced Debit/Credit lines, idempotency_key, and JSON payload.",
                "点击任意流水行可在右侧抽屉查看借贷平账明细 (Σ Debit == Σ Credit)、幂等键及 JSON 载荷。"
              )
            )}</p>
          </div>
          <div class="toolbar-controls">
            <input id="journalSearchInput" type="search" class="text-input" value="${ILUI.esc(searchQuery)}" placeholder="${ILUI.esc(
              ILI18n.pick("Search entry, user, order, idempotency...", "搜索凭证号、用户、订单或幂等键...")
            )}" />
            <div class="pill-bar">
              <button type="button" class="pill-btn ${statusFilter === "all" ? "active" : ""}" data-je-status="all">${ILUI.esc(
                ILI18n.pick(`All (${kernel.journalEntries.length})`, `全部 (${kernel.journalEntries.length})`)
              )}</button>
              <button type="button" class="pill-btn ${statusFilter === "posted" ? "active" : ""}" data-je-status="posted">${ILUI.esc(
                ILI18n.pick("Posted", "已入账")
              )}</button>
              <button type="button" class="pill-btn ${statusFilter === "pending" ? "active" : ""}" data-je-status="pending">${ILUI.esc(
                ILI18n.pick("Pending", "待入账")
              )}</button>
              <button type="button" class="pill-btn ${statusFilter === "reversed" ? "active" : ""}" data-je-status="reversed">${ILUI.esc(
                ILI18n.pick("Reversed", "已冲销")
              )}</button>
            </div>
          </div>
        </div>
      </div>`;

    const tableHtml = `
      <div class="card">
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>${ILUI.esc(ILI18n.pick("Entry ID / Time", "凭证号 / 时间"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Event & Description", "业务事件与摘要"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Postings Summary", "科目借贷摘要"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Debit Total", "借方合计"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Credit Total", "贷方合计"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Status", "状态"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Idempotency Key", "幂等键"))}</th>
              </tr>
            </thead>
            <tbody>
              ${
                filtered.length === 0
                  ? `<tr><td colspan="7" class="empty-row">${ILUI.esc(
                      ILI18n.pick("No matching journal entries.", "没有匹配的复式流水记录。")
                    )}</td></tr>`
                  : filtered
                      .map((je) => {
                        const firstDr = je.postings.find((p) => p.direction === "DEBIT");
                        const firstCr = je.postings.find((p) => p.direction === "CREDIT");
                        const drSummary = firstDr ? `${firstDr.account_code}` : "—";
                        const crSummary = firstCr ? `${firstCr.account_code}` : "—";
                        return `<tr class="clickable-row" data-journal-row="${ILUI.esc(je.entry_id)}">
                          <td>
                            <div class="mono cell-code">${ILUI.esc(je.entry_id)}</div>
                            <div class="mono muted-xs">${ILUI.shortTs(je.timestamp)}</div>
                          </td>
                          <td>
                            <div class="cell-primary">${ILUI.esc(ILI18n.pick(je.description, je.description_zh))}</div>
                            <div class="mono muted-xs">${ILUI.esc(je.event_type)}${je.user_id ? ` · ${ILUI.esc(je.user_id)}` : ""}</div>
                          </td>
                          <td class="mono muted-xs">
                            Dr ${ILUI.esc(drSummary)} → Cr ${ILUI.esc(crSummary)}
                            <div>${je.postings.length} ${ILUI.esc(ILI18n.pick("lines", "条分录"))}</div>
                          </td>
                          <td class="text-right mono">${ILUI.fmtCents(je.debit_total_cents)}</td>
                          <td class="text-right mono">${ILUI.fmtCents(je.credit_total_cents)}</td>
                          <td>${ILUI.badge(ILI18n.statusLabel(je.status), ILUI.statusTone(je.status))}</td>
                          <td class="mono muted-xs">${ILUI.esc(je.idempotency_key)}</td>
                        </tr>`;
                      })
                      .join("")
              }
            </tbody>
          </table>
        </div>
      </div>`;

    container.innerHTML = toolbar + tableHtml;

    const searchInput = document.getElementById("journalSearchInput") as HTMLInputElement | null;
    searchInput?.addEventListener("input", () => {
      searchQuery = searchInput.value;
      render(container, kernel);
      const refocused = document.getElementById("journalSearchInput") as HTMLInputElement | null;
      if (refocused) {
        refocused.focus();
        refocused.setSelectionRange(searchQuery.length, searchQuery.length);
      }
    });

    container.querySelectorAll<HTMLButtonElement>("[data-je-status]").forEach((btn) => {
      btn.addEventListener("click", () => {
        statusFilter = (btn.dataset.jeStatus as "all" | JournalStatus) || "all";
        render(container, kernel);
      });
    });

    container.querySelectorAll<HTMLElement>("[data-journal-row]").forEach((row) => {
      row.addEventListener("click", () => {
        const eid = row.dataset.journalRow;
        const entry = kernel.journalEntries.find((j) => j.entry_id === eid);
        if (entry) ILUI.openJournalInspector(entry);
      });
    });
  }
}
