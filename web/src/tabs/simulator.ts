/// <reference path="../types.ts" />
/// <reference path="../components.ts" />
/// <reference path="../engine.ts" />

namespace ILTabSimulator {
  let customRefundPct = 50;
  let customSpentPts = 2500;
  let customLagHours = 108;

  export function render(
    container: HTMLElement,
    kernel: ILSandbox.BrowserLedgerKernel,
    onMutated: () => void
  ): void {
    const st = kernel.state;
    const recon = st.reconciliation;

    const chaosPanel = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Interactive Adversarial Event Injector</h3>
            <p class="card-subtitle">Trigger real edge-case failures in the browser kernel and watch all 4 ledgers, clawbacks, and ReconciliationDiffs update live with $0.00 ledger drift.</p>
          </div>
          <div class="pill-bar">
            ${ILUI.badge(recon.passed ? `LIVE PROOF: $0.00 DRIFT (${recon.summary.open_diffs_count} OPEN DIFFS)` : "DRIFT DETECTED", recon.passed ? "green" : "red")}
            <button id="simResetBtn" class="action-btn secondary">↺ Reset Sandbox</button>
          </div>
        </div>

        <div class="chaos-grid">
          <div class="chaos-card">
            <div>
              <h4>🔁 1. Duplicate Webhook Replay</h4>
              <p>Replay an already-settled referral payment callback. Idempotency guard blocks double-grant and opens a <span class="mono">duplicate_event</span> diff.</p>
            </div>
            <button id="injDupBtn" class="action-btn">Inject Duplicate Webhook</button>
          </div>

          <div class="chaos-card">
            <div>
              <h4>⏰ 2. Late Conversion (v1 → v2 Drift)</h4>
              <p>Inject an order whose <span class="mono">occurred_at</span> fell under <span class="mono">v1</span> ($100 threshold) arriving ${customLagHours}h late after <span class="mono">v2</span> ($120) deployed.</p>
            </div>
            <button id="injLateBtn" class="action-btn">Inject ${customLagHours}h Late Event</button>
          </div>

          <div class="chaos-card">
            <div>
              <h4>🔀 3. Re-Attribution Reversal</h4>
              <p>Paid search network tries to overwrite an immutable <span class="mono">A → B</span> referral binding. Preserves truth and opens <span class="mono">reattribution_conflict</span>.</p>
            </div>
            <button id="injReattrBtn" class="action-btn">Inject Re-Attribution Claim</button>
          </div>

          <div class="chaos-card">
            <div>
              <h4>🕸️ 4. Self-Referral Fraud Ring Burst</h4>
              <p>Inject circular referral <span class="mono">A → B → A</span> on shared device <span class="mono">dev_fraud_ring_99</span>. Triggers <span class="mono">FREEZE</span> (score 96) while keeping paid cash order intact.</p>
            </div>
            <button id="injRingBtn" class="action-btn danger">Inject Fraud Ring Burst</button>
          </div>

          <div class="chaos-card">
            <div>
              <h4>💸 5. Partial Refund w/ Pre-Spent Points</h4>
              <p>Order $200 → 4,000 pts ($40), user spends <strong>${customSpentPts} pts</strong>, then triggers <strong>${customRefundPct}% refund</strong>. Reverses unspent &amp; opens <span class="mono">clawback_deficit</span>.</p>
            </div>
            <button id="injClawbackBtn" class="action-btn danger">Inject ${customRefundPct}% Refund Clawback</button>
          </div>

          <div class="chaos-card">
            <div>
              <h4>🛑 6. Flash Pool Cap Exhaustion</h4>
              <p>Attempt a $250 grant against <span class="mono">POOL-FLASH</span> ($2,500 hard cap). Cash order settles, reward auto-pauses cleanly at $0.00 available.</p>
            </div>
            <button id="injCapBtn" class="action-btn secondary">Trigger Cap Guard Check</button>
          </div>
        </div>

        <div style="border-top:1px solid var(--border);padding-top:12px;">
          <div style="font-size:12px;font-weight:700;color:var(--muted);text-transform:uppercase;margin-bottom:8px;">Custom Adversarial Parameters (Scenarios 2 &amp; 5)</div>
          <div class="form-grid" style="grid-template-columns:repeat(3, minmax(0, 1fr));">
            <div class="field">
              <label>Partial Refund % (${customRefundPct}%)</label>
              <input id="simRefundPct" type="range" min="10" max="100" step="10" value="${customRefundPct}" />
            </div>
            <div class="field">
              <label>Points Pre-Spent Before Refund (${customSpentPts} / 4,000)</label>
              <input id="simSpentPts" type="range" min="0" max="4000" step="500" value="${customSpentPts}" />
            </div>
            <div class="field">
              <label>Webhook Lateness (${customLagHours} hours)</label>
              <input id="simLagHours" type="range" min="12" max="168" step="12" value="${customLagHours}" />
            </div>
          </div>
        </div>
      </div>`;

    const poolSummary = `
      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Live Injection Mutation Log (${kernel.deltas.length})</h3>
              <p class="card-subtitle">Each injection runs deterministic TypeScript ledger checks and re-verifies $0.00 drift.</p>
            </div>
          </div>
          ${
            kernel.deltas.length === 0
              ? `<div class="kpi-sub" style="padding:18px 4px;">Click any adversarial injector above to observe live ledger mutations, proportional clawbacks, and reconciliation diff generation.</div>`
              : `<div class="timeline">
                  ${kernel.deltas
                    .map(
                      (d) => `<div class="tl-item ${d.reconciliationDriftCents === 0 ? "ok" : "danger"}">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                          <strong>#${d.stepId} · ${ILUI.esc(d.title)}</strong>
                          <span>${ILUI.badge(d.outcome, d.reconciliationDriftCents === 0 ? "blue" : "red")} ${ILUI.badge(`Drift ${ILUI.fmtCents(d.reconciliationDriftCents)}`, "green")}</span>
                        </div>
                        <div style="margin-top:4px;">${ILUI.esc(d.summary)}</div>
                        <div class="kpi-sub mono" style="margin-top:5px;">${d.newEntries.map((n) => "• " + ILUI.esc(n)).join("<br>")}</div>
                      </div>`
                    )
                    .join("")}
                </div>`
          }
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Live Four-Ledger State Snapshot</h3>
              <p class="card-subtitle">Real-time totals across CashFacts, Entitlements, Budget Pools, and Open Diffs.</p>
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Budget Pool</th><th class="text-right">Allocated</th><th class="text-right">Committed</th><th class="text-right">Realized</th><th class="text-right">Frozen</th><th class="text-right">Available</th></tr></thead>
              <tbody>
                ${st.budget_pools
                  .map(
                    (p) => `<tr>
                      <td class="mono">${ILUI.esc(p.pool_id)}${p.auto_paused ? " " + ILUI.badge("PAUSED", "amber") : ""}</td>
                      <td class="text-right mono">${ILUI.fmtCents(p.allocated_cents)}</td>
                      <td class="text-right mono">${ILUI.fmtCents(p.committed_outstanding_cents)}</td>
                      <td class="text-right mono">${ILUI.fmtCents(p.spent_realized_cents)}</td>
                      <td class="text-right mono">${ILUI.fmtCents(p.frozen_cents)}</td>
                      <td class="text-right mono" style="font-weight:700;">${ILUI.fmtCents(p.available_cents)}</td>
                    </tr>`
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
          <h4 style="margin:14px 0 8px;">Latest Open Reconciliation Diffs (${st.diffs.filter((d) => d.status === "open").length})</h4>
          <div class="timeline">
            ${st.diffs
              .slice(0, 5)
              .map(
                (d) => `<div class="tl-item ${d.diff_type === "clawback_deficit" || d.diff_type === "reattribution_conflict" ? "danger" : "warn"}">
                  <strong>${ILUI.badge(d.diff_type, "red")} ${ILUI.esc(d.diff_id)}</strong> · <span class="mono">${ILUI.fmtCents(d.amount_cents)}</span>
                  <div class="kpi-sub">${ILUI.esc(d.summary)}</div>
                </div>`
              )
              .join("")}
          </div>
        </div>
      </div>`;

    container.innerHTML = chaosPanel + poolSummary;

    document.getElementById("simResetBtn")?.addEventListener("click", () => {
      kernel.reset();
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
  }
}
