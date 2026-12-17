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

  export function badge(label: string, tone: "green" | "blue" | "amber" | "red" | "purple" | "slate" = "slate"): string {
    return `<span class="badge ${tone}">${esc(label)}</span>`;
  }

  export function decisionTone(decision: string): "green" | "blue" | "amber" | "red" | "purple" | "slate" {
    const d = decision.toLowerCase();
    if (d === "allow" || d === "granted" || d === "adjusted" || d === "approved") return "green";
    if (d === "review" || d === "pending_approval" || d === "partially_clawed_back" || d === "open") return "amber";
    if (d === "freeze" || d === "block" || d === "voided" || d === "clawed_back" || d === "clawback_deficit") return "red";
    if (d === "reserved" || d === "commit" || d === "settle") return "blue";
    return "slate";
  }

  export function initAppearance(): void {
    const btn = document.getElementById("appearanceBtn");
    const pop = document.getElementById("appearancePopover");
    const sel = document.getElementById("themeSelect") as HTMLSelectElement | null;
    if (!btn || !pop || !sel) return;

    const params = new URLSearchParams(window.location.search);
    const saved = params.get("theme") || window.localStorage.getItem("il_theme") || "classic";
    applyTheme(saved);
    sel.value = saved;

    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const isOpen = pop.classList.toggle("open");
      btn.setAttribute("aria-expanded", String(isOpen));
    });

    document.addEventListener("click", (ev) => {
      if (!pop.contains(ev.target as Node) && ev.target !== btn) {
        pop.classList.remove("open");
        btn.setAttribute("aria-expanded", "false");
      }
    });

    sel.addEventListener("change", () => {
      applyTheme(sel.value);
      window.localStorage.setItem("il_theme", sel.value);
    });
  }

  export function applyTheme(theme: string): void {
    if (theme === "classic" || !theme) {
      document.documentElement.removeAttribute("data-theme");
    } else {
      document.documentElement.setAttribute("data-theme", theme);
    }
  }

  export async function copyText(text: string): Promise<boolean> {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fallback below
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
}
