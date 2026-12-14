/// <reference path="../types.ts" />
/// <reference path="../components.ts" />
/// <reference path="../engine.ts" />

namespace ILTabLedgers {
  type SubView = "evidence" | "entitlements" | "budget" | "cash" | "snapshots" | "diffs";
  let activeSub: SubView = "evidence";
  let selectedUser = "u_clawback_demo";
  let diffFilterType = "all";
  let diffFilterStatus = "all";

  export function setInitialDiffView(): void {
    activeSub = "diffs";
  }

  export function render(
    container: HTMLElement,
    kernel: ILSandbox.BrowserLedgerKernel,
    onMutated: () => void
  ): void {
    const st = kernel.state;

    const subNav = `
      <div class="card" style="padding:12px 16px;">
        <div class="card-header" style="margin-bottom:0;">
          <div>
            <h3 class="card-title">Two-Entrance Evidence &amp; Ledger Explorer</h3>
            <p class="card-subtitle">Drill down to any user's causal chain ("Why did these 200 points disappear?") or inspect append-only ledgers &amp; reconciliation work items.</p>
          </div>
          <div class="pill-bar">
            <button class="pill-btn ${activeSub === "evidence" ? "active" : ""}" data-sub="evidence">🔎 User Evidence Timeline</button>
            <button class="pill-btn ${activeSub === "diffs" ? "active" : ""}" data-sub="diffs">📋 Diff Queue (${st.diffs.filter((d) => d.status === "open").length})</button>
            <button class="pill-btn ${activeSub === "entitlements" ? "active" : ""}" data-sub="entitlements">🪙 Entitlement Journal (${st.entitlement_entries.length})</button>
            <button class="pill-btn ${activeSub === "budget" ? "active" : ""}" data-sub="budget">💰 Budget Journal (${st.budget_entries.length})</button>
            <button class="pill-btn ${activeSub === "cash" ? "active" : ""}" data-sub="cash">🧾 CashFacts (${st.cash_facts.length})</button>
            <button class="pill-btn ${activeSub === "snapshots" ? "active" : ""}" data-sub="snapshots">🏷️ PriceSnapshots (${st.price_snapshots.length})</button>
          </div>
        </div>
      </div>`;

    let bodyHtml = "";
    if (activeSub === "evidence") {
      bodyHtml = renderEvidenceView(st);
    } else if (activeSub === "diffs") {
      bodyHtml = renderDiffsView(st);
    } else if (activeSub === "entitlements") {
      bodyHtml = renderEntitlementsView(st);
    } else if (activeSub === "budget") {
      bodyHtml = renderBudgetView(st);
    } else if (activeSub === "cash") {
      bodyHtml = renderCashView(st);
    } else {
      bodyHtml = renderSnapshotsView(st);
    }

    container.innerHTML = subNav + bodyHtml;

    container.querySelectorAll<HTMLButtonElement>("[data-sub]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeSub = btn.dataset.sub as SubView;
        render(container, kernel, onMutated);
      });
    });

    const userSelect = document.getElementById("evidenceUserSelect") as HTMLSelectElement | null;
    if (userSelect) {
      userSelect.addEventListener("change", () => {
        selectedUser = userSelect.value;
        render(container, kernel, onMutated);
      });
    }

    container.querySelectorAll<HTMLButtonElement>("[data-anchor-user]").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedUser = btn.dataset.anchorUser || "u_clawback_demo";
        render(container, kernel, onMutated);
      });
    });

    const dtSel = document.getElementById("diffTypeFilter") as HTMLSelectElement | null;
    const dsSel = document.getElementById("diffStatusFilter") as HTMLSelectElement | null;
    if (dtSel) {
      dtSel.addEventListener("change", () => {
        diffFilterType = dtSel.value;
        render(container, kernel, onMutated);
      });
    }
    if (dsSel) {
      dsSel.addEventListener("change", () => {
        diffFilterStatus = dsSel.value;
        render(container, kernel, onMutated);
      });
    }

    container.querySelectorAll<HTMLButtonElement>("[data-dismiss-diff]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const diffId = btn.dataset.dismissDiff;
        const diff = st.diffs.find((d) => d.diff_id === diffId);
        if (diff && diff.status === "open") {
          diff.status = "dismissed";
          diff.resolved_by = "operator:ui-triage";
          diff.resolved_at = "2026-12-14T23:55:00Z";
          diff.resolution_note = "Triaged and dismissed in Diff Queue";
          kernel.recomputeReconciliation();
          onMutated();
        }
      });
    });
  }

  function renderEvidenceView(st: DemoBundle): string {
    const userSet = new Set<string>();
    for (const f of st.cash_facts) userSet.add(f.user_id);
    for (const l of st.entitlement_lots) userSet.add(l.user_id);
    const allUsers = Array.from(userSet).sort();
    if (!userSet.has(selectedUser) && allUsers.length) selectedUser = allUsers[0];

    const anchorUsers = [
      { id: "u_clawback_demo", label: "💸 Partial Refund Clawback ($5 Deficit)" },
      { id: "u_points_fifo", label: "⏳ FIFO Points Expiry (200 pts expired)" },
      { id: "u_late_v1", label: "⏰ 108h Late v1 Conversion" },
      { id: "u_ref_buy_001", label: "🔀 Immutable Referral vs Re-Attribution" },
      { id: "u_ring_01", label: "🕸️ Fraud Ring Self-Referral Cycle" },
    ];

    const lots = st.entitlement_lots.filter((l) => l.user_id === selectedUser);
    const entries = st.entitlement_entries.filter((e) => e.user_id === selectedUser);
    const facts = st.cash_facts.filter((f) => f.user_id === selectedUser);
    const bindings = st.attribution_bindings.filter((b) => b.user_id === selectedUser);
    const risks = st.risk_assessments.filter((r) => r.user_id === selectedUser);
    const diffs = st.diffs.filter((d) => d.user_id === selectedUser);
    const measures = st.measurements.filter((m) => m.user_id === selectedUser);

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
            <h3 class="card-title">Evidence Timeline: <span class="mono">${ILUI.esc(selectedUser)}</span></h3>
            <p class="card-subtitle">Select an anchor case or any simulated user to inspect their complete Fact → Decision → Entitlement → Diff causal trail.</p>
          </div>
          <select id="evidenceUserSelect" class="appearance-select" style="width:220px;">
            ${allUsers.map((u) => `<option value="${ILUI.esc(u)}" ${u === selectedUser ? "selected" : ""}>${ILUI.esc(u)}</option>`).join("")}
          </select>
        </div>
        <div class="pill-bar" style="margin-bottom:14px;">
          ${anchorUsers
            .map(
              (a) =>
                `<button class="pill-btn ${selectedUser === a.id ? "active" : ""}" data-anchor-user="${ILUI.esc(a.id)}">${ILUI.esc(a.label)}</button>`
            )
            .join("")}
        </div>
        <div class="equation-box" style="margin-bottom:14px;">
          <strong>Entitlement Projection Equation:</strong>
          available (${ILUI.fmtInt(sumAvail)}) =
          granted (${ILUI.fmtInt(sumGranted)})
          + adjusted (${ILUI.fmtInt(sumAdjusted)})
          − used (${ILUI.fmtInt(sumUsed)})
          − expired (${ILUI.fmtInt(sumExpired)})
          − frozen (${ILUI.fmtInt(sumFrozen)})
          − reversed (${ILUI.fmtInt(sumReversed)})
        </div>
        <div class="grid-2">
          <div>
            <h4 style="margin:0 0 8px;">FIFO Entitlement Lots (${lots.length})</h4>
            <div class="table-wrap">
              <table>
                <thead><tr><th>Lot</th><th>Bucket</th><th class="text-right">Granted</th><th class="text-right">Used</th><th class="text-right">Exp / Frz / Rev</th><th class="text-right">Avail</th><th>Expires</th></tr></thead>
                <tbody>
                  ${lots.length
                    ? lots
                        .map(
                          (l) => `<tr>
                            <td class="mono">${ILUI.esc(l.lot_id)}<br><span style="font-size:10.5px;color:var(--muted);">${ILUI.esc(l.campaign_id)}@${ILUI.esc(l.rule_version)}</span></td>
                            <td>${ILUI.esc(l.bucket)}</td>
                            <td class="text-right mono">${ILUI.fmtInt(l.granted_amount)}</td>
                            <td class="text-right mono">${ILUI.fmtInt(l.used_amount)}</td>
                            <td class="text-right mono">${ILUI.fmtInt(l.expired_amount)} / ${ILUI.fmtInt(l.frozen_amount)} / ${ILUI.fmtInt(l.reversed_amount)}</td>
                            <td class="text-right mono" style="font-weight:700;">${ILUI.fmtInt(l.available_amount)}</td>
                            <td class="mono" style="font-size:11px;">${ILUI.shortTs(l.expires_at)}</td>
                          </tr>`
                        )
                        .join("")
                    : `<tr><td colspan="7" class="kpi-sub">No entitlement lots (quarantined or control cohort).</td></tr>`}
                </tbody>
              </table>
            </div>
            <h4 style="margin:14px 0 8px;">CashFacts (FACT) &amp; Attribution / Risk (DECISION)</h4>
            <div class="timeline">
              ${facts
                .map(
                  (f) => `<div class="tl-item ok">
                    <strong>${ILUI.badge("FACT", "blue")} ${ILUI.esc(f.fact_type)}</strong> (${ILUI.esc(f.order_id)}) · <span class="mono">${ILUI.fmtCents(f.gross_cents)}</span>
                    <div class="kpi-sub mono">occurred=${ILUI.shortTs(f.occurred_at)} · received=${ILUI.shortTs(f.received_at)}</div>
                  </div>`
                )
                .join("")}
              ${bindings
                .map(
                  (b) => `<div class="tl-item">
                    <strong>${ILUI.badge("DECISION · IMMUTABLE", "purple")} ${ILUI.esc(b.plugin_name)}</strong> · channel=${ILUI.esc(b.channel)} ${b.referrer_id ? `· referrer=${ILUI.esc(b.referrer_id)}` : ""}
                    <div class="kpi-sub mono">${ILUI.esc(b.campaign_id)}@${ILUI.esc(b.rule_version)} · decided=${ILUI.shortTs(b.decided_at)}</div>
                  </div>`
                )
                .join("")}
              ${risks
                .map(
                  (r) => `<div class="tl-item ${r.decision === "allow" ? "ok" : "danger"}">
                    <strong>${ILUI.badge(`RISK: ${r.decision.toUpperCase()} (${r.risk_score})`, ILUI.decisionTone(r.decision))}</strong> ${ILUI.esc(r.rule_version)} · expected_risk_cost=${ILUI.fmtCents(r.expected_risk_cost_cents)}
                    <div class="kpi-sub mono">${ILUI.esc(r.risk_reasons.join(", "))}</div>
                  </div>`
                )
                .join("")}
              ${measures
                .map(
                  (m) => `<div class="tl-item">
                    <strong>${ILUI.badge("MEASUREMENT · READ-ONLY", "slate")} ${ILUI.esc(m.model_version)}</strong> weights=${ILUI.esc(JSON.stringify(m.channel_weights))}
                  </div>`
                )
                .join("")}
            </div>
          </div>
          <div>
            <h4 style="margin:0 0 8px;">Append-Only Entitlement Entries (${entries.length}) &amp; Diffs (${diffs.length})</h4>
            <div class="timeline">
              ${entries
                .map(
                  (e) => `<div class="tl-item ${e.entry_type === "REVERSE" || e.entry_type === "FREEZE" ? "danger" : e.entry_type === "EXPIRE" ? "warn" : "ok"}">
                    <div style="display:flex;justify-content:space-between;">
                      <span><strong>${ILUI.badge(e.entry_type, e.entry_type === "GRANT" ? "green" : e.entry_type === "CONSUME" ? "blue" : "red")}</strong> <span class="mono">${ILUI.fmtInt(e.amount)}</span> ${ILUI.esc(e.bucket)}</span>
                      <span class="mono" style="font-size:11px;color:var(--muted);">${ILUI.esc(e.lot_id)}</span>
                    </div>
                    <div class="kpi-sub">${ILUI.esc(e.reason)}</div>
                    <div class="kpi-sub mono">occurred=${ILUI.shortTs(e.occurred_at)} · decided=${ILUI.shortTs(e.decided_at)}</div>
                  </div>`
                )
                .join("")}
              ${diffs
                .map(
                  (d) => `<div class="tl-item danger">
                    <strong>${ILUI.badge(d.diff_type, "red")} ${ILUI.badge(d.status, ILUI.decisionTone(d.status))}</strong> · <span class="mono">${ILUI.fmtCents(d.amount_cents)}</span>
                    <div style="margin-top:4px;">${ILUI.esc(d.summary)}</div>
                  </div>`
                )
                .join("")}
            </div>
          </div>
        </div>
      </div>`;
  }

  function renderDiffsView(st: DemoBundle): string {
    const types: string[] = Array.from(new Set<string>(st.diffs.map((d) => d.diff_type))).sort();
    const filtered = st.diffs.filter(
      (d) => (diffFilterType === "all" || d.diff_type === diffFilterType) && (diffFilterStatus === "all" || d.status === diffFilterStatus)
    );
    return `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">ReconciliationDiff Queue ("A Difference Is a Work Item")</h3>
            <p class="card-subtitle">Duplicate webhooks, late-window conversions, re-attribution conflicts, and partial-refund clawback deficits.</p>
          </div>
          <div class="pill-bar">
            <select id="diffTypeFilter" class="appearance-select" style="width:185px;">
              <option value="all">All Types (${st.diffs.length})</option>
              ${types.map((t) => `<option value="${ILUI.esc(t)}" ${diffFilterType === t ? "selected" : ""}>${ILUI.esc(t)}</option>`).join("")}
            </select>
            <select id="diffStatusFilter" class="appearance-select" style="width:150px;">
              <option value="all">All Statuses</option>
              ${["open", "adjusted", "dismissed"].map((s) => `<option value="${s}" ${diffFilterStatus === s ? "selected" : ""}>${s}</option>`).join("")}
            </select>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Diff ID</th><th>Type</th><th>Status</th><th>Entity / User</th><th class="text-right">Amount</th><th>Summary &amp; Evidence</th><th>Action</th></tr></thead>
            <tbody>
              ${filtered
                .map(
                  (d) => `<tr>
                    <td class="mono">${ILUI.esc(d.diff_id)}<br><span style="font-size:10.5px;color:var(--muted);">${ILUI.shortTs(d.created_at)}</span></td>
                    <td>${ILUI.badge(d.diff_type, d.diff_type === "clawback_deficit" || d.diff_type === "reattribution_conflict" ? "red" : "amber")}</td>
                    <td>${ILUI.badge(d.status, ILUI.decisionTone(d.status))}</td>
                    <td class="mono">${ILUI.esc(d.entity_id)}<br><span style="font-size:11px;color:var(--muted);">${ILUI.esc(d.user_id || "—")}</span></td>
                    <td class="text-right mono">${ILUI.fmtCents(d.amount_cents)}</td>
                    <td>${ILUI.esc(d.summary)}</td>
                    <td>${d.status === "open" ? `<button class="pill-btn" data-dismiss-diff="${ILUI.esc(d.diff_id)}">Dismiss</button>` : `<span class="kpi-sub">${ILUI.esc(d.resolved_by || "done")}</span>`}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  function renderEntitlementsView(st: DemoBundle): string {
    return `
      <div class="card">
        <div class="card-header">
          <div><h3 class="card-title">EntitlementLedger Journal (Latest 80 Entries)</h3><p class="card-subtitle">Append-only GRANT / CONSUME / EXPIRE / FREEZE / REVERSE entries across FIFO lots</p></div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Entry ID</th><th>User</th><th>Type</th><th>Bucket</th><th class="text-right">Amount</th><th>Lot / Campaign</th><th>Tri-Timestamp (Occurred → Decided)</th><th>Reason</th></tr></thead>
            <tbody>
              ${st.entitlement_entries
                .slice(0, 80)
                .map(
                  (e) => `<tr>
                    <td class="mono">${ILUI.esc(e.entry_id)}</td>
                    <td class="mono">${ILUI.esc(e.user_id)}</td>
                    <td>${ILUI.badge(e.entry_type, e.entry_type === "GRANT" ? "green" : e.entry_type === "CONSUME" ? "blue" : "red")}</td>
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

  function renderBudgetView(st: DemoBundle): string {
    return `
      <div class="card">
        <div class="card-header">
          <div><h3 class="card-title">BudgetLedger Journal (Latest 80 Entries)</h3><p class="card-subtitle">Tracks ALLOCATE / RESERVE / REALIZE / RELEASE_COMMIT / FREEZE / RELEASE_FROZEN / RETURN</p></div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Entry ID</th><th>Pool</th><th>Type</th><th class="text-right">Amount</th><th>Grant ID</th><th>Decided At</th><th>Reason</th></tr></thead>
            <tbody>
              ${st.budget_entries
                .slice(0, 80)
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

  function renderCashView(st: DemoBundle): string {
    return `
      <div class="card">
        <div class="card-header">
          <div><h3 class="card-title">CashSettlementFact Store (Read-Only External Facts, Latest 80)</h3><p class="card-subtitle">Settled payments, partial refunds, and fees — immutable and never erased by promo risk rules</p></div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Fact ID</th><th>Order ID</th><th>User</th><th>Type</th><th class="text-right">Gross</th><th class="text-right">Fee</th><th class="text-right">Net Cash</th><th>Occurred → Received</th></tr></thead>
            <tbody>
              ${st.cash_facts
                .slice(0, 80)
                .map(
                  (f) => `<tr>
                    <td class="mono">${ILUI.esc(f.fact_id)}</td>
                    <td class="mono">${ILUI.esc(f.order_id)}</td>
                    <td class="mono">${ILUI.esc(f.user_id)}</td>
                    <td>${ILUI.badge(f.fact_type, f.fact_type === "payment_settled" ? "green" : "red")}</td>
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

  function renderSnapshotsView(st: DemoBundle): string {
    return `
      <div class="card">
        <div class="card-header">
          <div><h3 class="card-title">PriceSnapshot Ledger (Quote → Commit → Charge → Settle, Latest 80)</h3><p class="card-subtitle">Pinned rule_version, exclusivity_group checks, and hard discount caps</p></div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Snapshot</th><th>Order / User</th><th>Stage</th><th>Campaign @ Ver</th><th>Exclusivity</th><th class="text-right">Gross</th><th class="text-right">Discount</th><th class="text-right">Net</th></tr></thead>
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
