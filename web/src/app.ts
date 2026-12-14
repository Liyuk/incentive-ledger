/// <reference path="./types.ts" />
/// <reference path="./i18n.ts" />
/// <reference path="./components.ts" />
/// <reference path="./engine.ts" />
/// <reference path="./tabs/facts.ts" />
/// <reference path="./tabs/decisions.ts" />
/// <reference path="./tabs/exceptions.ts" />
/// <reference path="./tabs/measurement.ts" />

interface Window {
  __INCENTIVE_LEDGER_BUNDLE__: DemoBundle;
}

namespace ILApp {
  let currentTab: TabKey = "facts";
  let kernel: ILSandbox.BrowserLedgerKernel;

  function resolveInitialTab(): TabKey {
    const params = new URLSearchParams(window.location.search);
    const t = params.get("tab");
    if (t === "facts" || t === "decisions" || t === "exceptions" || t === "measurement") {
      return t;
    }
    if (t === "ledgers") return "facts";
    if (t === "governance") return "decisions";
    if (t === "simulator") return "exceptions";
    if (t === "economics") return "measurement";
    return "facts";
  }

  function updateHeaderBadges(): void {
    const recon = kernel.state.reconciliation;
    const proofEl = document.getElementById("headerProofPill");
    const diffsEl = document.getElementById("headerDiffsPill");
    if (proofEl) {
      proofEl.className = `proof-pill ${recon.passed ? "" : "failed"}`;
      proofEl.textContent = recon.passed
        ? ILI18n.pick("✅ $0.00 Ledger Drift", "✅ $0.00 账目漂移")
        : ILI18n.pick(`❌ Drift ${ILUI.fmtCents(recon.drift_cents)}`, `❌ 漂移 ${ILUI.fmtCents(recon.drift_cents)}`);
    }
    if (diffsEl) {
      diffsEl.textContent = ILI18n.pick(
        `📋 ${recon.summary.open_diffs_count} Open Diffs`,
        `📋 ${recon.summary.open_diffs_count} 条待处理差异`
      );
    }
  }

  function updateChromeCopy(): void {
    const st = kernel.state;
    const eventCount = st.event_timelines.length;
    const grantCount = st.grants.length;
    const seed = st.seed;

    document.title = ILI18n.pick(
      "Incentive Ledger · Four-Layer MECE Growth & Boundary Kernel",
      "Incentive Ledger · 严格四层 MECE 增长与权益边界内核"
    );

    const titleEl = document.getElementById("headerTitle");
    if (titleEl) {
      titleEl.textContent = ILI18n.pick("⚖️ Incentive Ledger Sandbox", "⚖️ Incentive Ledger 权益账本沙盒");
    }

    const subEl = document.getElementById("headerSubtitle");
    if (subEl) {
      subEl.textContent = ILI18n.pick(
        `30-Day Boundary Kernel Simulation (2026.11.15–12.14 · ${eventCount} Events · ${grantCount} Grants · 6 Campaigns · Seed ${seed})`,
        `30 天边界内核确定性模拟（2026.11.15–12.14 · ${eventCount} 条事件 · ${grantCount} 笔发放 · 6 个活动 · 种子 ${seed}）`
      );
    }

    const resetBtn = document.getElementById("headerResetBtn");
    if (resetBtn) {
      resetBtn.textContent = ILI18n.pick("↺ Reset", "↺ 重置");
      resetBtn.title = ILI18n.pick("Reset simulator mutations", "重置对抗沙盒状态");
    }

    const appBtn = document.getElementById("appearanceBtn");
    if (appBtn) {
      appBtn.textContent = ILI18n.pick("🎨 Appearance", "🎨 外观主题");
    }

    const popTitle = document.getElementById("appearancePopTitle");
    if (popTitle) {
      popTitle.textContent = ILI18n.pick("Sandbox Theme", "沙盒主题切换");
    }

    const themeSel = document.getElementById("themeSelect") as HTMLSelectElement | null;
    if (themeSel) {
      const labels: Record<string, [string, string]> = {
        classic: ["Swiss Fintech Light (Default)", "瑞士金融浅色（默认）"],
        "linear-dark": ["Linear Dark", "Linear 深色模式"],
        "ft-ledger": ["FT Retro Ledger", "FT 复古财经纸"],
        eink: ["E-Ink Monochrome", "E-Ink 水墨单色"],
      };
      Array.from(themeSel.options).forEach((opt) => {
        const pair = labels[opt.value];
        if (pair) opt.textContent = ILI18n.pick(pair[0], pair[1]);
      });
    }

    const tabLabels: Record<TabKey, [string, string]> = {
      facts: ["📒 1. Fact Layer", "📒 1. 事实账本层"],
      decisions: ["⚙️ 2. Decision Layer", "⚙️ 2. 决策规则层"],
      exceptions: ["⚡ 3. Exception & Clawback", "⚡ 3. 异常追回与对抗"],
      measurement: ["📊 4. Measurement Layer", "📊 4. 经营度量层"],
    };
    document.querySelectorAll<HTMLButtonElement>(".tab-btn").forEach((b) => {
      const key = b.dataset.tab as TabKey;
      if (key && tabLabels[key]) {
        b.textContent = ILI18n.pick(tabLabels[key][0], tabLabels[key][1]);
      }
    });

    const lang = ILI18n.getLang();
    document.querySelectorAll<HTMLButtonElement>(".lang-btn").forEach((b) => {
      const isMatch = b.dataset.lang === lang;
      b.classList.toggle("active", isMatch);
      b.setAttribute("aria-pressed", String(isMatch));
    });

    const bannerLeft = document.getElementById("topBannerLeft");
    if (bannerLeft) {
      bannerLeft.innerHTML = ILI18n.pick(
        `<strong>MECE 4-Layer Boundary Architecture:</strong> Fact / Decision / Exception &amp; Clawback / Measurement · Zero external CDN · Seed <span class="mono">${seed}</span>`,
        `<strong>严格四层 MECE 边界架构：</strong>事实账本层 / 决策规则层 / 异常追回与对抗层 / 经营度量层 · 零外部 CDN · 种子 <span class="mono">${seed}</span>`
      );
    }
    const bannerRight = document.getElementById("topBannerRight");
    if (bannerRight) {
      bannerRight.textContent = ILI18n.pick(
        "4 Ledgers · Tri-Timestamp · Proportional Clawbacks",
        "四本独立账 · 三时间戳 · 比例追回"
      );
    }

    updateHeaderBadges();
  }

  function renderActiveTab(): void {
    const host = document.getElementById("tabContent");
    if (!host) return;
    document.querySelectorAll<HTMLButtonElement>(".tab-btn").forEach((b) => {
      const isMatch = b.dataset.tab === currentTab;
      b.classList.toggle("active", isMatch);
      b.setAttribute("aria-selected", String(isMatch));
    });
    updateHeaderBadges();

    const onMutated = () => {
      updateHeaderBadges();
      renderActiveTab();
    };

    if (currentTab === "facts") {
      ILTabFacts.render(host, kernel);
    } else if (currentTab === "decisions") {
      ILTabDecisions.render(host, kernel);
    } else if (currentTab === "exceptions") {
      ILTabExceptions.render(host, kernel, onMutated);
    } else {
      ILTabMeasurement.render(host, kernel);
    }
  }

  function switchTab(tab: TabKey): void {
    currentTab = tab;
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    window.history.replaceState({}, "", url.toString());
    renderActiveTab();
  }

  function switchLang(lang: Lang): void {
    ILI18n.setLang(lang);
    try {
      window.localStorage.setItem("il_lang", lang);
    } catch {
      // ignore storage errors
    }
    const url = new URL(window.location.href);
    url.searchParams.set("lang", lang);
    window.history.replaceState({}, "", url.toString());
    updateChromeCopy();
    renderActiveTab();
  }

  export function bootstrap(): void {
    const bundle = window.__INCENTIVE_LEDGER_BUNDLE__;
    if (!bundle) {
      const host = document.getElementById("tabContent");
      if (host) host.innerHTML = "<div class='card'>Missing embedded DemoBundle JSON.</div>";
      return;
    }
    kernel = new ILSandbox.BrowserLedgerKernel(bundle);
    currentTab = resolveInitialTab();
    ILI18n.setLang(ILI18n.resolveInitialLang());
    ILUI.initAppearance();

    document.querySelectorAll<HTMLButtonElement>(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.tab as TabKey;
        if (target) switchTab(target);
      });
    });

    document.querySelectorAll<HTMLButtonElement>(".lang-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const lang = btn.dataset.lang as Lang;
        if (lang === "zh" || lang === "en") switchLang(lang);
      });
    });

    document.getElementById("headerDiffsPill")?.addEventListener("click", () => {
      ILTabExceptions.focusDiffQueue();
      switchTab("exceptions");
    });

    document.getElementById("headerResetBtn")?.addEventListener("click", () => {
      kernel.reset();
      updateChromeCopy();
      renderActiveTab();
    });

    updateChromeCopy();
    renderActiveTab();
  }
}

document.addEventListener("DOMContentLoaded", () => ILApp.bootstrap());
