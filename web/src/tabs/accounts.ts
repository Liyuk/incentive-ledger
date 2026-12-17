/// <reference path="../types.ts" />
/// <reference path="../i18n.ts" />
/// <reference path="../components.ts" />
/// <reference path="../engine.ts" />

namespace ILTabAccounts {
  let groupFilter: "ALL" | AccountGroup = "ALL";

  const GROUP_ORDER: AccountGroup[] = ["LIABILITY", "EXPENSE", "ASSET", "REVENUE", "EQUITY"];

  export function render(container: HTMLElement, kernel: ILSandbox.BrowserLedgerKernel): void {
    const accounts = kernel.getAccounts();

    const groupsToShow =
      groupFilter === "ALL" ? GROUP_ORDER : GROUP_ORDER.filter((g) => g === groupFilter);

    const filterBar = `
      <div class="card compact-card">
        <div class="card-header" style="margin-bottom:0;padding-bottom:0;border-bottom:none;">
          <div>
            <h2 class="card-title">${ILUI.esc(ILI18n.pick("Chart of Accounts", "标准复式科目表"))}</h2>
            <p class="card-subtitle">${ILUI.esc(
              ILI18n.pick(
                "Real-time Pending, Posted, and Available balances grouped by accounting class.",
                "按会计要素分组展示每类科目的待入账 (Pending)、已入账 (Posted) 与可用 (Available) 余额。"
              )
            )}</p>
          </div>
          <div class="pill-bar">
            <button type="button" class="pill-btn ${groupFilter === "ALL" ? "active" : ""}" data-acct-group="ALL">${ILUI.esc(
              ILI18n.pick(`All (${accounts.length})`, `全部 (${accounts.length})`)
            )}</button>
            <button type="button" class="pill-btn ${groupFilter === "LIABILITY" ? "active" : ""}" data-acct-group="LIABILITY">${ILUI.esc(
              ILI18n.pick("Liability", "负债类")
            )}</button>
            <button type="button" class="pill-btn ${groupFilter === "EXPENSE" ? "active" : ""}" data-acct-group="EXPENSE">${ILUI.esc(
              ILI18n.pick("Expense", "费用类")
            )}</button>
            <button type="button" class="pill-btn ${groupFilter === "ASSET" ? "active" : ""}" data-acct-group="ASSET">${ILUI.esc(
              ILI18n.pick("Asset", "资产类")
            )}</button>
            <button type="button" class="pill-btn ${groupFilter === "REVENUE" ? "active" : ""}" data-acct-group="REVENUE">${ILUI.esc(
              ILI18n.pick("Revenue", "收入类")
            )}</button>
          </div>
        </div>
      </div>`;

    const groupCards = groupsToShow
      .map((grp) => {
        const rows = accounts.filter((a) => a.group === grp);
        if (!rows.length) return "";
        const sumPending = rows.reduce((s, r) => s + r.pending_cents, 0);
        const sumPosted = rows.reduce((s, r) => s + r.posted_cents, 0);
        const sumAvail = rows.reduce((s, r) => s + r.available_cents, 0);

        return `
          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">${ILUI.esc(ILI18n.groupLabel(grp))}</h3>
                <p class="card-subtitle mono">${rows.length} ${ILUI.esc(ILI18n.pick("accounts", "个子科目"))} · ${ILUI.esc(
                  ILI18n.pick("Normal Balance", "余额方向")
                )}: ${rows[0].normal_balance}</p>
              </div>
              <div class="mono" style="font-size:13px;font-weight:700;">
                ${ILUI.esc(ILI18n.pick("Group Posted", "分组已入账"))}: ${ILUI.fmtCents(sumPosted)}
              </div>
            </div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>${ILUI.esc(ILI18n.pick("Code", "科目代码"))}</th>
                    <th>${ILUI.esc(ILI18n.pick("Account Name", "科目名称"))}</th>
                    <th>${ILUI.esc(ILI18n.pick("Normal", "借贷方向"))}</th>
                    <th class="text-right">${ILUI.esc(ILI18n.pick("Pending", "待入账 (Pending)"))}</th>
                    <th class="text-right">${ILUI.esc(ILI18n.pick("Posted", "已入账 (Posted)"))}</th>
                    <th class="text-right">${ILUI.esc(ILI18n.pick("Available", "可用余额 (Available)"))}</th>
                    <th>${ILUI.esc(ILI18n.pick("Status", "状态"))}</th>
                  </tr>
                </thead>
                <tbody>
                  ${rows
                    .map(
                      (a) => `<tr>
                        <td class="mono cell-code">${ILUI.esc(a.code)}</td>
                        <td>
                          <div class="cell-primary">${ILUI.esc(ILI18n.pick(a.name, a.name_zh))}</div>
                          <div class="muted-xs">${ILUI.esc(a.subtitle || "")}</div>
                        </td>
                        <td class="mono muted-xs">${ILUI.esc(a.normal_balance)}</td>
                        <td class="text-right mono">${ILUI.fmtCents(a.pending_cents)}</td>
                        <td class="text-right mono">${ILUI.fmtCents(a.posted_cents)}</td>
                        <td class="text-right mono cell-amount">${ILUI.fmtCents(a.available_cents)}</td>
                        <td>${ILUI.badge(ILI18n.statusLabel(a.status), ILUI.statusTone(a.status))}</td>
                      </tr>`
                    )
                    .join("")}
                </tbody>
                <tfoot>
                  <tr class="tfoot-total">
                    <td colspan="3">${ILUI.esc(ILI18n.pick("Group Subtotal", "分组小计"))}</td>
                    <td class="text-right mono">${ILUI.fmtCents(sumPending)}</td>
                    <td class="text-right mono">${ILUI.fmtCents(sumPosted)}</td>
                    <td class="text-right mono">${ILUI.fmtCents(sumAvail)}</td>
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>`;
      })
      .join("");

    container.innerHTML = filterBar + groupCards;

    container.querySelectorAll<HTMLButtonElement>("[data-acct-group]").forEach((btn) => {
      btn.addEventListener("click", () => {
        groupFilter = (btn.dataset.acctGroup as "ALL" | AccountGroup) || "ALL";
        render(container, kernel);
      });
    });
  }
}
