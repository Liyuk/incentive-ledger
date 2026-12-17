/// <reference path="./types.ts" />
/// <reference path="./i18n.ts" />

namespace ILUI {
  export function fmtCents(cents: number): string {
    const rounded = Math.round(cents);
    const sign = rounded < 0 ? "-" : "";
    const abs = Math.abs(rounded);
    const dollars = Math.floor(abs / 100).toLocaleString("en-US");
    const rem = String(abs % 100).padStart(2, "0");
    return `${sign}$${dollars}.${rem}`;
  }

  export function fmtBps(bps: number): string {
    return `${(bps / 100).toFixed(2)}%`;
  }

  export function fmtInt(n: number): string {
    return Math.round(n).toLocaleString("en-US");
  }

  export function esc(str: string | null | undefined): string {
    if (str == null) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  export function shortTs(ts: string | null | undefined): string {
    if (!ts) return "—";
    return ts.replace("T", " ").replace("Z", "Z");
  }

  export function badge(label: string, tone: "emerald" | "blue" | "amber" | "red" | "slate" = "slate"): string {
    return `<span class="pill ${tone}">${esc(label)}</span>`;
  }

  export function statusTone(status: string): "emerald" | "blue" | "amber" | "red" | "slate" {
    const s = status.toLowerCase();
    if (s === "posted" || s === "active" || s === "running" || s === "allow" || s === "approved" || s === "waived") {
      return "emerald";
    }
    if (s === "pending" || s === "pending_approval" || s === "review" || s === "paused" || s === "open") {
      return "amber";
    }
    if (s === "reversed" || s === "frozen" || s === "block" || s === "clawed_back" || s === "clawback_deficit") {
      return "red";
    }
    if (s === "adjusted" || s === "reserved") {
      return "blue";
    }
    return "slate";
  }

  export function initAppearance(): void {
    const btn = document.getElementById("themeToggleBtn");
    if (!btn) return;
    const params = new URLSearchParams(window.location.search);
    const saved = params.get("theme") || window.localStorage.getItem("il_theme") || "light";
    applyTheme(saved);
    btn.addEventListener("click", () => {
      const current = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
      const next = current === "dark" ? "light" : "dark";
      applyTheme(next);
      try {
        window.localStorage.setItem("il_theme", next);
      } catch {
        // ignore storage errors
      }
      updateThemeBtnLabel();
    });
    updateThemeBtnLabel();
  }

  export function updateThemeBtnLabel(): void {
    const btn = document.getElementById("themeToggleBtn");
    if (!btn) return;
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    btn.textContent = isDark
      ? ILI18n.pick("☀ Light", "☀ 浅色")
      : ILI18n.pick("☾ Dark", "☾ 深色");
  }

  export function applyTheme(theme: string): void {
    if (theme === "dark" || theme === "linear-dark") {
      document.documentElement.setAttribute("data-theme", "dark");
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
  }

  export async function copyText(text: string): Promise<boolean> {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // fallback below
      }
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "true");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }

  export function downloadTextFile(filename: string, content: string, mimeType: string): void {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  let currentInspectedEntry: JournalEntry | null = null;

  export function wireJournalInspector(): void {
    const backdrop = document.getElementById("journalDrawerBackdrop");
    const closeBtn = document.getElementById("closeInspectorBtn");
    const copyJsonBtn = document.getElementById("copyInspectorJsonBtn");

    closeBtn?.addEventListener("click", closeJournalInspector);
    backdrop?.addEventListener("click", (ev) => {
      if (ev.target === backdrop) closeJournalInspector();
    });
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && backdrop?.classList.contains("open")) {
        closeJournalInspector();
      }
    });
    copyJsonBtn?.addEventListener("click", async () => {
      if (!currentInspectedEntry) return;
      await copyText(JSON.stringify(currentInspectedEntry, null, 2));
      copyJsonBtn.textContent = ILI18n.pick("Copied ✓", "已复制 ✓");
      window.setTimeout(() => {
        copyJsonBtn.textContent = ILI18n.pick("Copy JSON", "复制 JSON");
      }, 1500);
    });
  }

  export function openJournalInspector(entry: JournalEntry): void {
    currentInspectedEntry = entry;
    const backdrop = document.getElementById("journalDrawerBackdrop");
    const body = document.getElementById("journalDrawerBody");
    const titleEl = document.getElementById("journalDrawerTitle");
    const closeBtn = document.getElementById("closeInspectorBtn");
    if (!backdrop || !body || !titleEl) return;

    titleEl.textContent = ILI18n.pick(
      `Journal Entry · ${entry.entry_id}`,
      `复式记账凭证 · ${entry.entry_id}`
    );
    if (closeBtn) closeBtn.textContent = ILI18n.pick("✕ Close", "✕ 关闭");

    const diffCents = entry.debit_total_cents - entry.credit_total_cents;
    const isBalanced = diffCents === 0;
    const desc = ILI18n.pick(entry.description, entry.description_zh);

    body.innerHTML = `
      <div class="drawer-summary">
        <div class="drawer-summary-top">
          <div>
            <div class="drawer-desc">${esc(desc)}</div>
            <div class="mono muted-xs">${esc(shortTs(entry.timestamp))} · ${esc(entry.event_type)}</div>
          </div>
          <div class="pill-group">
            ${badge(ILI18n.statusLabel(entry.status), statusTone(entry.status))}
            ${badge(
              isBalanced
                ? ILI18n.pick("Σ Debit == Σ Credit ($0.00)", "借贷平衡 ($0.00 差额)")
                : ILI18n.pick(`Diff ${fmtCents(diffCents)}`, `差额 ${fmtCents(diffCents)}`),
              isBalanced ? "emerald" : "red"
            )}
          </div>
        </div>
      </div>

      <div class="drawer-section">
        <div class="drawer-section-head">
          <span>${esc(ILI18n.pick("Double-Entry Posting Lines", "复式分录明细"))}</span>
          <span class="mono muted-xs">${entry.postings.length} ${esc(ILI18n.pick("lines", "条分录"))}</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>${esc(ILI18n.pick("Account", "会计科目"))}</th>
                <th>${esc(ILI18n.pick("Group", "类别"))}</th>
                <th class="text-right">${esc(ILI18n.pick("Debit", "借方 (Dr)"))}</th>
                <th class="text-right">${esc(ILI18n.pick("Credit", "贷方 (Cr)"))}</th>
              </tr>
            </thead>
            <tbody>
              ${entry.postings
                .map((p) => {
                  const accName = ILI18n.pick(p.account_name, p.account_name_zh);
                  return `<tr>
                    <td>
                      <div class="cell-primary"><span class="mono">${esc(p.account_code)}</span> · ${esc(accName)}</div>
                    </td>
                    <td><span class="mono muted-xs">${esc(p.account_group)}</span></td>
                    <td class="text-right mono">${p.direction === "DEBIT" ? fmtCents(p.amount_cents) : "—"}</td>
                    <td class="text-right mono">${p.direction === "CREDIT" ? fmtCents(p.amount_cents) : "—"}</td>
                  </tr>`;
                })
                .join("")}
            </tbody>
            <tfoot>
              <tr class="tfoot-total">
                <td colspan="2">${esc(ILI18n.pick("Posting Sum Verification", "借贷合计数校验"))}</td>
                <td class="text-right mono">${fmtCents(entry.debit_total_cents)}</td>
                <td class="text-right mono">${fmtCents(entry.credit_total_cents)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <div class="drawer-section">
        <div class="drawer-section-head">
          <span>${esc(ILI18n.pick("Audit Keys & Correlation", "幂等键与追踪标识"))}</span>
        </div>
        <div class="meta-kv-grid">
          <div class="meta-kv"><span class="meta-k">idempotency_key</span><span class="meta-v mono">${esc(entry.idempotency_key)}</span></div>
          <div class="meta-kv"><span class="meta-k">correlation_id</span><span class="meta-v mono">${esc(entry.correlation_id)}</span></div>
          <div class="meta-kv"><span class="meta-k">status</span><span class="meta-v mono">${esc(entry.status)}</span></div>
          <div class="meta-kv"><span class="meta-k">user_id</span><span class="meta-v mono">${esc(entry.user_id || "—")}</span></div>
          <div class="meta-kv"><span class="meta-k">order_id</span><span class="meta-v mono">${esc(entry.order_id || "—")}</span></div>
          <div class="meta-kv"><span class="meta-k">campaign_id</span><span class="meta-v mono">${esc(entry.campaign_id || "—")}</span></div>
        </div>
      </div>

      <div class="drawer-section">
        <div class="drawer-section-head">
          <span>${esc(ILI18n.pick("Structured JSON Payload", "结构化 JSON 载荷"))}</span>
          <button type="button" id="copyInspectorJsonBtn" class="btn-xs">${esc(ILI18n.pick("Copy JSON", "复制 JSON"))}</button>
        </div>
        <pre class="snippet-pre drawer-json">${esc(JSON.stringify(entry, null, 2))}</pre>
      </div>
    `;

    // Re-bind copy JSON button after setting innerHTML
    const newCopyBtn = document.getElementById("copyInspectorJsonBtn");
    newCopyBtn?.addEventListener("click", async () => {
      await copyText(JSON.stringify(entry, null, 2));
      newCopyBtn.textContent = ILI18n.pick("Copied ✓", "已复制 ✓");
      window.setTimeout(() => {
        newCopyBtn.textContent = ILI18n.pick("Copy JSON", "复制 JSON");
      }, 1500);
    });

    backdrop.classList.add("open");
    backdrop.setAttribute("aria-hidden", "false");
  }

  export function closeJournalInspector(): void {
    const backdrop = document.getElementById("journalDrawerBackdrop");
    if (!backdrop) return;
    backdrop.classList.remove("open");
    backdrop.setAttribute("aria-hidden", "true");
  }
}
