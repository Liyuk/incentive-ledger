/// <reference path="../types.ts" />
/// <reference path="../i18n.ts" />
/// <reference path="../components.ts" />
/// <reference path="../engine.ts" />

namespace ILTabFacts {
  type FactLedgerView = "pools" | "entitlements" | "cash" | "snapshots";
  let activeView: FactLedgerView = "pools";
  let selectedFifoUser = "u_points_fifo";

  export function render(container: HTMLElement, kernel: ILSandbox.BrowserLedgerKernel): void {
    const st = kernel.state;
    const recon = st.reconciliation;
    const totals = st.economics.totals;

    const pausedPools = st.budget_pools.filter((p) => p.auto_paused).length;
    const totalLotGranted = st.entitlement_lots.reduce((a, l) => a + l.granted_amount + l.adjusted_amount, 0);
    const totalLotUsed = st.entitlement_lots.reduce((a, l) => a + l.used_amount, 0);
    const totalLotExpired = st.entitlement_lots.reduce((a, l) => a + l.expired_amount, 0);
    const totalLotReversed = st.entitlement_lots.reduce((a, l) => a + l.reversed_amount, 0);

    const layerHeader = `
      <div class="layer-strip fact">
        <div class="layer-strip-left">
          ${ILUI.badge(ILI18n.pick("S-GRADE FACT LAYER · DETERMINISTIC ONLY", "S 级事实账本层 · 仅确定性会计事实"), "blue")}
          <span>${ILUI.esc(
            ILI18n.pick(
              "Immutable cash facts, FIFO entitlement lots, budget pools, and price receipts — zero probabilistic attribution estimates.",
              "仅承载不可变现金事实、FIFO 权益批次、预算池与算价快照收据——零概率估计与归因预测值。"
            )
          )}</span>
        </div>
        <span class="mono" style="font-size:11.5px;color:var(--muted);">NumberCategory: FACT</span>
      </div>`;

    const kpiHtml = `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">${ILUI.esc(ILI18n.pick("Gross Settled GMV", "已结算总 GMV"))}</div>
          <div class="kpi-value">${ILUI.fmtCents(totals.gross_settled_cents)}</div>
          <div class="kpi-sub">${recon.summary.cash_facts_count} ${ILUI.esc(ILI18n.pick("CashFacts · Refunds", "笔现金事实 · 退款"))} ${ILUI.fmtCents(totals.gross_refunded_cents)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">${ILUI.esc(ILI18n.pick("Budget Pools Allocated", "预算池总拨款"))}</div>
          <div class="kpi-value">${ILUI.fmtCents(recon.summary.budget_allocated_cents)}</div>
          <div class="kpi-sub">${ILUI.esc(ILI18n.pick("Available", "剩余可用"))}: ${ILUI.fmtCents(recon.summary.budget_available_cents)} · ${pausedPools} ${ILUI.esc(ILI18n.pick("Paused", "自动暂停"))}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">${ILUI.esc(ILI18n.pick("Realized vs. Committed", "已实现与待核销补贴"))}</div>
          <div class="kpi-value">${ILUI.fmtCents(totals.realized_subsidy_cents)}</div>
          <div class="kpi-sub">${ILUI.esc(ILI18n.pick("Committed", "待核销负债"))}: ${ILUI.fmtCents(totals.committed_liability_cents)} · ${ILUI.esc(ILI18n.pick("Frozen", "冻结"))}: ${ILUI.fmtCents(recon.summary.budget_frozen_cents)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">${ILUI.esc(ILI18n.pick("FIFO Entitlement Lots", "FIFO 权益批次"))}</div>
          <div class="kpi-value">${ILUI.fmtInt(st.entitlement_lots.length)}</div>
          <div class="kpi-sub">${ILUI.esc(ILI18n.pick("Used", "已核销"))} ${ILUI.fmtInt(totalLotUsed)} · ${ILUI.esc(ILI18n.pick("Exp", "过期"))} ${ILUI.fmtInt(totalLotExpired)} · ${ILUI.esc(ILI18n.pick("Rev", "追回"))} ${ILUI.fmtInt(totalLotReversed)} / ${ILUI.fmtInt(totalLotGranted)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">${ILUI.esc(ILI18n.pick("Four-Ledger Drift", "四账本守恒漂移"))}</div>
          <div class="kpi-value" style="color:${recon.passed ? "var(--green)" : "var(--red)"};">${ILUI.fmtCents(recon.drift_cents)}</div>
          <div class="kpi-sub">${recon.checks.filter((c) => c.passed).length}/${recon.checks.length} ${ILUI.esc(ILI18n.pick("invariants verified", "项守恒不变量通过"))}</div>
        </div>
      </div>`;

    const proofHtml = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${ILUI.esc(ILI18n.pick("Hard $0.00 Conservation Proof & Budget Identity", "硬性 $0.00 四账本守恒证明与预算会计恒等式"))}</h3>
            <p class="card-subtitle">${ILUI.esc(
              ILI18n.pick(
                "Strict separation of CashSettlementFact, EntitlementLedger, BudgetLedger, and PriceSnapshot — integer minor-unit arithmetic with zero float drift.",
                "严格隔离 CashSettlementFact、EntitlementLedger、BudgetLedger 与 PriceSnapshot——全链路整数分与精确 Decimal 运算，零浮点漂移。"
              )
            )}</p>
          </div>
          ${ILUI.badge(
            recon.passed
              ? ILI18n.pick("VERIFIED $0.00 DRIFT (5/5)", "已校验 $0.00 漂移 (5/5)")
              : ILI18n.pick("DRIFT DETECTED", "检测到账目漂移"),
            recon.passed ? "green" : "red"
          )}
        </div>
        <div class="grid-2" style="margin-bottom:0;">
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>${ILUI.esc(ILI18n.pick("Invariant Check", "守恒不变量校验项"))}</th>
                  <th>${ILUI.esc(ILI18n.pick("Status", "状态"))}</th>
                  <th class="text-right">${ILUI.esc(ILI18n.pick("Drift", "漂移"))}</th>
                  <th>${ILUI.esc(ILI18n.pick("Evidence", "校验摘要"))}</th>
                </tr>
              </thead>
              <tbody>
                ${recon.checks
                  .map(
                    (c) => `<tr>
                      <td class="mono">${ILUI.esc(ILI18n.checkName(c.name))}</td>
                      <td>${ILUI.badge(c.passed ? ILI18n.pick("PASS", "通过") : ILI18n.pick("FAIL", "失败"), c.passed ? "green" : "red")}</td>
                      <td class="text-right mono">${ILUI.fmtCents(c.drift_cents)}</td>
                      <td>${ILUI.esc(ILI18n.checkDetail(c, st))}</td>
                    </tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
          <div class="equation-box">
            <div style="font-weight:700;margin-bottom:8px;font-family:inherit;font-size:13px;">${ILUI.esc(
              ILI18n.pick("BudgetLedger Accounting Identity Across All 6 Pools", "6 个预算池全局会计恒等式")
            )}</div>
            <div>${ILUI.esc(ILI18n.pick("Allocated", "总拨款 (Allocated)"))}:  <strong>${ILUI.fmtCents(recon.summary.budget_allocated_cents)}</strong></div>
            <div>${ILUI.esc(ILI18n.pick("Committed", "待核销负债 (Committed)"))}:  <strong>${ILUI.fmtCents(recon.summary.budget_committed_cents)}</strong> (${ILUI.esc(ILI18n.pick("unredeemed liabilities", "已发放未核销"))})</div>
            <div>${ILUI.esc(ILI18n.pick("Realized", "已实现补贴 (Realized)"))}:   <strong>${ILUI.fmtCents(recon.summary.budget_realized_cents)}</strong> (${ILUI.esc(ILI18n.pick("confirmed subsidy spend", "实际核销支出"))})</div>
            <div>${ILUI.esc(ILI18n.pick("Frozen", "风控冻结 (Frozen)"))}:     <strong>${ILUI.fmtCents(recon.summary.budget_frozen_cents)}</strong> (${ILUI.esc(ILI18n.pick("risk hold / investigation", "风险冻结待查"))})</div>
            <div>${ILUI.esc(ILI18n.pick("Returned", "追回返还 (Returned)"))}:   <strong>${ILUI.fmtCents(recon.summary.budget_returned_cents)}</strong> (${ILUI.esc(ILI18n.pick("clawback recoveries", "退款追回返还"))})</div>
            <div style="margin-top:8px;padding-top:8px;border-top:1px dashed var(--border);">
              ${ILUI.esc(ILI18n.pick("Available = Allocated − Committed − Realized − Frozen + Returned", "可用余额 = 总拨款 − 待核销 − 已实现 − 冻结 + 返还"))} = <strong style="color:var(--green);">${ILUI.fmtCents(recon.summary.budget_available_cents)}</strong>
            </div>
          </div>
        </div>
      </div>`;

    const ledgerExplorerNav = `
      <div class="card" style="padding:12px 16px;">
        <div class="card-header" style="margin-bottom:0;">
          <div>
            <h3 class="card-title">${ILUI.esc(ILI18n.pick("Four-Ledger Deterministic Explorer", "四本账事实与流水浏览器"))}</h3>
            <p class="card-subtitle">${ILUI.esc(
              ILI18n.pick(
                "Inspect each S-grade append-only ledger independently: BudgetLedger, EntitlementLedger (FIFO lots), CashSettlementFact, and PriceSnapshot receipts.",
                "分账本查看 S 级只追加账本：BudgetLedger 预算池、EntitlementLedger（FIFO 批次）、CashSettlementFact 现金事实与 PriceSnapshot 算价快照。"
              )
            )}</p>
          </div>
          <div class="pill-bar">
            <button class="pill-btn ${activeView === "pools" ? "active" : ""}" data-fact-view="pools">💰 ${ILUI.esc(ILI18n.pick("BudgetLedger Pools", "预算池与流水"))} (${st.budget_pools.length})</button>
            <button class="pill-btn ${activeView === "entitlements" ? "active" : ""}" data-fact-view="entitlements">🪙 ${ILUI.esc(ILI18n.pick("EntitlementLedger (FIFO)", "FIFO 权益账本"))} (${st.entitlement_lots.length})</button>
            <button class="pill-btn ${activeView === "cash" ? "active" : ""}" data-fact-view="cash">🧾 ${ILUI.esc(ILI18n.pick("CashSettlementFact", "现金结算事实"))} (${st.cash_facts.length})</button>
            <button class="pill-btn ${activeView === "snapshots" ? "active" : ""}" data-fact-view="snapshots">🏷️ ${ILUI.esc(ILI18n.pick("PriceSnapshot Receipts", "算价快照收据"))} (${st.price_snapshots.length})</button>
          </div>
        </div>
      </div>`;

    let subBody = "";
    if (activeView === "pools") subBody = renderPoolsAndBudgetJournal(st);
    else if (activeView === "entitlements") subBody = renderEntitlementsAndFifo(st);
    else if (activeView === "cash") subBody = renderCashFacts(st);
    else subBody = renderPriceSnapshots(st);

    container.innerHTML = layerHeader + kpiHtml + proofHtml + ledgerExplorerNav + subBody;

    container.querySelectorAll<HTMLButtonElement>("[data-fact-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeView = btn.dataset.factView as FactLedgerView;
        render(container, kernel);
      });
    });

    const fifoSel = document.getElementById("factFifoUserSelect") as HTMLSelectElement | null;
    if (fifoSel) {
      fifoSel.addEventListener("change", () => {
        selectedFifoUser = fifoSel.value;
        render(container, kernel);
      });
    }
    container.querySelectorAll<HTMLButtonElement>("[data-fifo-user]").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedFifoUser = btn.dataset.fifoUser || "u_points_fifo";
        render(container, kernel);
      });
    });
  }

  function renderPoolsAndBudgetJournal(st: DemoBundle): string {
    return `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${ILUI.esc(ILI18n.pick("BudgetLedger Pools (Atomic Reserve & Cap Auto-Pause)", "BudgetLedger 预算池（原子预留与触顶熔断）"))}</h3>
            <p class="card-subtitle">${ILUI.esc(ILI18n.pick("Stacked bars: primary = Realized, light blue = Committed, red = Frozen.", "堆叠条：深蓝 = 已实现补贴，浅蓝 = 待核销负债，红 = 风控冻结。"))}</p>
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
                  ${p.auto_paused ? ILUI.badge(ILI18n.pick("AUTO-PAUSED", "已自动熔断"), "amber") : ILUI.badge(ILI18n.pick("ACTIVE", "运行中"), "green")}
                </div>
                <div class="kpi-sub">${ILUI.esc(p.campaign_id)} · ${ILUI.esc(ILI18n.pick("owner", "归属"))}: ${ILUI.esc(p.owner)}</div>
                <div class="pool-bar" title="Realized + Committed + Frozen vs Allocated">
                  <div class="pool-seg" style="width:${pctReal.toFixed(1)}%;background:var(--primary);"></div>
                  <div class="pool-seg" style="width:${pctComm.toFixed(1)}%;background:#93c5fd;"></div>
                  <div class="pool-seg" style="width:${pctFrz.toFixed(1)}%;background:var(--red);"></div>
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;font-size:11.5px;gap:3px;">
                  <span>${ILUI.esc(ILI18n.pick("Allocated", "拨款"))}: <strong class="mono">${ILUI.fmtCents(p.allocated_cents)}</strong></span>
                  <span>${ILUI.esc(ILI18n.pick("Available", "可用"))}: <strong class="mono" style="color:var(--green);">${ILUI.fmtCents(p.available_cents)}</strong></span>
                  <span>${ILUI.esc(ILI18n.pick("Committed", "待核销"))}: <span class="mono">${ILUI.fmtCents(p.committed_outstanding_cents)}</span></span>
                  <span>${ILUI.esc(ILI18n.pick("Realized", "已实现"))}: <span class="mono">${ILUI.fmtCents(p.spent_realized_cents)}</span></span>
                  <span>${ILUI.esc(ILI18n.pick("Frozen", "冻结"))}: <span class="mono">${ILUI.fmtCents(p.frozen_cents)}</span></span>
                  <span>${ILUI.esc(ILI18n.pick("Returned", "返还"))}: <span class="mono">${ILUI.fmtCents(p.returned_cents)}</span></span>
                </div>
              </div>`;
            })
            .join("")}
        </div>
        <h4 style="margin:6px 0 8px;">${ILUI.esc(ILI18n.pick("BudgetLedger Append-Only Journal (Latest 60)", "BudgetLedger 只追加日记账（最近 60 条）"))}</h4>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>${ILUI.esc(ILI18n.pick("Entry ID", "流水号"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Pool", "预算池"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Type", "类型"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Amount", "金额"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Grant ID", "关联发放"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Decided At", "记账时间"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Reason", "原因"))}</th>
              </tr>
            </thead>
            <tbody>
              ${st.budget_entries
                .slice(0, 60)
                .map(
                  (b) => `<tr>
                    <td class="mono">${ILUI.esc(b.entry_id)}</td>
                    <td class="mono">${ILUI.esc(b.pool_id)}</td>
                    <td>${ILUI.badge(b.entry_type, b.entry_type === "ALLOCATE" || b.entry_type === "RETURN" ? "green" : b.entry_type === "RESERVE" ? "blue" : "amber")}</td>
                    <td class="text-right mono">${ILUI.fmtCents(b.amount_cents)}</td>
                    <td class="mono">${ILUI.esc(b.grant_id || "—")}</td>
                    <td class="mono" style="font-size:11px;">${ILUI.shortTs(b.decided_at)}</td>
                    <td>${ILUI.esc(b.reason)}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  function renderEntitlementsAndFifo(st: DemoBundle): string {
    const userSet = new Set<string>();
    for (const l of st.entitlement_lots) userSet.add(l.user_id);
    const allUsers = Array.from(userSet).sort();
    if (!userSet.has(selectedFifoUser) && allUsers.length) selectedFifoUser = allUsers[0];

    const userLots = st.entitlement_lots.filter((l) => l.user_id === selectedFifoUser);
    const sumGranted = userLots.reduce((a, l) => a + l.granted_amount, 0);
    const sumAdjusted = userLots.reduce((a, l) => a + l.adjusted_amount, 0);
    const sumUsed = userLots.reduce((a, l) => a + l.used_amount, 0);
    const sumExpired = userLots.reduce((a, l) => a + l.expired_amount, 0);
    const sumFrozen = userLots.reduce((a, l) => a + l.frozen_amount, 0);
    const sumReversed = userLots.reduce((a, l) => a + l.reversed_amount, 0);
    const sumAvail = userLots.reduce((a, l) => a + l.available_amount, 0);

    return `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${ILUI.esc(ILI18n.pick("EntitlementLedger FIFO Lots & Projection", "EntitlementLedger FIFO 权益批次与余额投影"))}</h3>
            <p class="card-subtitle">${ILUI.esc(ILI18n.pick("Verify per-user FIFO conservation (e.g. why 200 points expired in Lot 1 while Lot 2 retains 3,000).", "按用户核对 FIFO 批次守恒（例如 u_points_fifo 批次 1 过期 200 分而批次 2 保留 3,000 分）。"))}</p>
          </div>
          <div class="pill-bar">
            <button class="pill-btn ${selectedFifoUser === "u_points_fifo" ? "active" : ""}" data-fifo-user="u_points_fifo">⏳ u_points_fifo</button>
            <button class="pill-btn ${selectedFifoUser === "u_clawback_demo" ? "active" : ""}" data-fifo-user="u_clawback_demo">💸 u_clawback_demo</button>
            <select id="factFifoUserSelect" class="appearance-select" style="width:190px;">
              ${allUsers.map((u) => `<option value="${ILUI.esc(u)}" ${u === selectedFifoUser ? "selected" : ""}>${ILUI.esc(u)}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="equation-box" style="margin-bottom:12px;">
          <strong>${ILUI.esc(ILI18n.pick("FIFO Projection", "FIFO 投影公式"))} (${ILUI.esc(selectedFifoUser)}):</strong>
          available (${ILUI.fmtInt(sumAvail)}) =
          granted (${ILUI.fmtInt(sumGranted)})
          + adjusted (${ILUI.fmtInt(sumAdjusted)})
          − used (${ILUI.fmtInt(sumUsed)})
          − expired (${ILUI.fmtInt(sumExpired)})
          − frozen (${ILUI.fmtInt(sumFrozen)})
          − reversed (${ILUI.fmtInt(sumReversed)})
        </div>
        <div class="table-wrap" style="margin-bottom:14px;">
          <table>
            <thead>
              <tr>
                <th>${ILUI.esc(ILI18n.pick("Lot ID", "批次 ID"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Bucket", "资产桶"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Granted", "发放"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Used", "核销"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Exp / Frz / Rev", "过期 / 冻结 / 追回"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Available", "可用余额"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Expires At", "到期时间"))}</th>
              </tr>
            </thead>
            <tbody>
              ${userLots
                .map(
                  (l) => `<tr>
                    <td class="mono">${ILUI.esc(l.lot_id)}<br><span style="font-size:10.5px;color:var(--muted);">${ILUI.esc(l.campaign_id)}@${ILUI.esc(l.rule_version)}</span></td>
                    <td>${ILUI.esc(l.bucket)}</td>
                    <td class="text-right mono">${ILUI.fmtInt(l.granted_amount + l.adjusted_amount)}</td>
                    <td class="text-right mono">${ILUI.fmtInt(l.used_amount)}</td>
                    <td class="text-right mono">${ILUI.fmtInt(l.expired_amount)} / ${ILUI.fmtInt(l.frozen_amount)} / ${ILUI.fmtInt(l.reversed_amount)}</td>
                    <td class="text-right mono" style="font-weight:700;">${ILUI.fmtInt(l.available_amount)}</td>
                    <td class="mono" style="font-size:11px;">${ILUI.shortTs(l.expires_at)}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
        <h4 style="margin:6px 0 8px;">${ILUI.esc(ILI18n.pick("EntitlementLedger Append-Only Journal (Latest 60)", "EntitlementLedger 只追加流水（最近 60 条）"))}</h4>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>${ILUI.esc(ILI18n.pick("Entry ID", "流水号"))}</th>
                <th>${ILUI.esc(ILI18n.pick("User", "用户"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Type", "动作"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Bucket", "资产桶"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Amount", "数量"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Lot / Campaign", "批次 / 活动"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Occurred → Decided", "发生 → 记账时间"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Reason", "原因"))}</th>
              </tr>
            </thead>
            <tbody>
              ${st.entitlement_entries
                .slice(0, 60)
                .map(
                  (e) => `<tr>
                    <td class="mono">${ILUI.esc(e.entry_id)}</td>
                    <td class="mono">${ILUI.esc(e.user_id)}</td>
                    <td>${ILUI.badge(e.entry_type, e.entry_type === "GRANT" || e.entry_type === "ADJUST" ? "green" : e.entry_type === "CONSUME" ? "blue" : "red")}</td>
                    <td>${ILUI.esc(e.bucket)}</td>
                    <td class="text-right mono">${ILUI.fmtInt(e.amount)}</td>
                    <td class="mono">${ILUI.esc(e.lot_id)}<br><span style="font-size:10.5px;color:var(--muted);">${ILUI.esc(e.campaign_id)}@${ILUI.esc(e.rule_version)}</span></td>
                    <td class="mono" style="font-size:11px;">${ILUI.shortTs(e.occurred_at)}<br>→ ${ILUI.shortTs(e.decided_at)}</td>
                    <td>${ILUI.esc(e.reason)}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  function renderCashFacts(st: DemoBundle): string {
    return `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${ILUI.esc(ILI18n.pick("CashSettlementFact Store (Read-Only External Facts, Latest 80)", "CashSettlementFact 外部只读现金事实（最近 80 条）"))}</h3>
            <p class="card-subtitle">${ILUI.esc(ILI18n.pick("Settled payments, partial refunds, and gateway fees — immutable and never overwritten by promo risk rules.", "已结算支付、部分退款与渠道手续费——不可变记录，永不被营销风控覆盖或抹除。"))}</p>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>${ILUI.esc(ILI18n.pick("Fact ID", "事实 ID"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Order ID", "订单号"))}</th>
                <th>${ILUI.esc(ILI18n.pick("User", "用户"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Fact Type", "事实类型"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Gross", "总额"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Fee", "手续费"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Net Cash", "净现金"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Occurred → Received", "发生 → 接收时间"))}</th>
              </tr>
            </thead>
            <tbody>
              ${st.cash_facts
                .slice(0, 80)
                .map(
                  (f) => `<tr>
                    <td class="mono">${ILUI.esc(f.fact_id)}</td>
                    <td class="mono">${ILUI.esc(f.order_id)}</td>
                    <td class="mono">${ILUI.esc(f.user_id)}</td>
                    <td>${ILUI.badge(ILI18n.factTypeLabel(f.fact_type), f.fact_type === "payment_settled" ? "green" : "red")}</td>
                    <td class="text-right mono">${ILUI.fmtCents(f.gross_cents)}</td>
                    <td class="text-right mono">${ILUI.fmtCents(f.fee_cents)}</td>
                    <td class="text-right mono">${ILUI.fmtCents(f.net_cash_cents)}</td>
                    <td class="mono" style="font-size:11px;">${ILUI.shortTs(f.occurred_at)}<br>→ ${ILUI.shortTs(f.received_at)}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  function renderPriceSnapshots(st: DemoBundle): string {
    return `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${ILUI.esc(ILI18n.pick("PriceSnapshot Receipts (Quote → Commit → Charge → Settle, Latest 80)", "PriceSnapshot 不可变算价收据（Quote → Commit → Charge → Settle）"))}</h3>
            <p class="card-subtitle">${ILUI.esc(ILI18n.pick("Pins rule_version, exclusivity_group, and per-order caps so retries never re-price past orders.", "锁定命中规则版本、互斥组与单笔优惠封顶，确保重试与对账绝不拿新规则重算旧单。"))}</p>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>${ILUI.esc(ILI18n.pick("Snapshot", "快照 ID"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Order / User", "订单 / 用户"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Stage", "阶段"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Campaign @ Ver", "活动 @ 版本"))}</th>
                <th>${ILUI.esc(ILI18n.pick("Exclusivity", "互斥组"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Gross", "原价"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Discount", "优惠"))}</th>
                <th class="text-right">${ILUI.esc(ILI18n.pick("Net", "实付"))}</th>
              </tr>
            </thead>
            <tbody>
              ${st.price_snapshots
                .slice(0, 80)
                .map(
                  (p) => `<tr>
                    <td class="mono">${ILUI.esc(p.snapshot_id)}</td>
                    <td class="mono">${ILUI.esc(p.order_id)}<br><span style="font-size:11px;color:var(--muted);">${ILUI.esc(p.user_id)}</span></td>
                    <td>${ILUI.badge(p.stage, p.stage === "SETTLE" ? "green" : "blue")}</td>
                    <td class="mono">${ILUI.esc(p.campaign_id)}@${ILUI.esc(p.rule_version)}</td>
                    <td class="mono">${ILUI.esc(p.exclusivity_group)}</td>
                    <td class="text-right mono">${ILUI.fmtCents(p.gross_cents)}</td>
                    <td class="text-right mono">${ILUI.fmtCents(p.discount_cents)}</td>
                    <td class="text-right mono">${ILUI.fmtCents(p.net_cents)}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>`;
  }
}
