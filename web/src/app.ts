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

  const CLI_VERIFY_SNIPPET = `git clone https://github.com/Liyuk/incentive-ledger.git
cd incentive-ledger
PYTHONPATH=src python3 -m unittest discover -s tests -v
PYTHONPATH=src python3 -m incentive_ledger verify`;

  const PYTHON_API_SNIPPET = `from incentive_ledger import (
    AttributionMode, CampaignStatus, CampaignVersion,
    EntitlementBucket, InboundEvent, IncentiveKernel, to_cents,
)

kernel = IncentiveKernel()
kernel.register_campaign(
    CampaignVersion(
        campaign_id="CMP-WELCOME",
        rule_version="v1",
        name="Welcome Points",
        effective_from="2026-12-01T00:00:00Z",
        effective_until="2026-12-31T23:59:59Z",
        status=CampaignStatus.RUNNING,
        exclusivity_group="welcome",
        attribution_mode=AttributionMode.DIRECT_ORDER,
        benefit_type=EntitlementBucket.POINTS,
        budget_pool_id="POOL-WELCOME",
        reward_amount=2,
        cents_per_unit=1,
        min_order_cents=to_cents("50.00"),
        per_order_cap_cents=to_cents("100.00"),
    ),
    initial_budget_cents=to_cents("5000.00"),
)

kernel.process_event(InboundEvent(
    external_event_id="evt_pay_001",
    event_type="payment_settled",
    user_id="usr_101",
    order_id="ord_101",
    campaign_id="CMP-WELCOME",
    gross_cents=to_cents("120.00"),
    fee_cents=to_cents("3.50"),
    occurred_at="2026-12-10T10:00:00Z",
    received_at="2026-12-10T10:00:02Z",
    schema_version="2026-12",
))
report = kernel.verify_reconciliation()
assert report.passed and report.drift_cents == 0`;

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

  function updateModalCopy(): void {
    const title = document.getElementById("embedModalTitle");
    if (title) {
      title.textContent = ILI18n.pick(
        "Embed Kernel / CLI Verify",
        "嵌入零依赖 Python 内核与 CLI 校验"
      );
    }
    const lead = document.getElementById("embedModalLead");
    if (lead) {
      lead.textContent = ILI18n.pick(
        "This interactive accounting whitepaper runs a browser mirror of the embeddable Python >= 3.12 stdlib kernel (zero pip runtime dependencies). Verify conservation locally or embed IncentiveKernel directly in Python:",
        "本交互式复式记账白皮书与可嵌入的 Python >= 3.12 标准库内核同构（零第三方 pip 运行时依赖）。可在本地一键复核 $0.00 守恒或直接在 Python 服务中嵌入 IncentiveKernel："
      );
    }
    const closeBtn = document.getElementById("closeEmbedModalBtn");
    if (closeBtn) {
      closeBtn.textContent = ILI18n.pick("✕ Close", "✕ 关闭");
    }
    const cliLabel = document.getElementById("cliSnippetLabel");
    if (cliLabel) {
      cliLabel.textContent = ILI18n.pick("1. CLI Verify & Test Suite", "1. 命令行守恒校验与测试门禁");
    }
    const apiLabel = document.getElementById("apiSnippetLabel");
    if (apiLabel) {
      apiLabel.textContent = ILI18n.pick("2. Embeddable Python Double-Entry Kernel API", "2. 可嵌入 Python 双录内核 API 示例");
    }
    const copyCliBtn = document.getElementById("copyCliVerifyBtn");
    if (copyCliBtn && copyCliBtn.dataset.copied !== "true") {
      copyCliBtn.textContent = ILI18n.pick("Copy CLI Verify", "复制校验命令");
    }
    const copyApiBtn = document.getElementById("copyPyApiBtn");
    if (copyApiBtn && copyApiBtn.dataset.copied !== "true") {
      copyApiBtn.textContent = ILI18n.pick("Copy Python API", "复制 Python 示例");
    }
    const cliPre = document.getElementById("cliSnippetPre");
    if (cliPre) cliPre.textContent = CLI_VERIFY_SNIPPET;
    const apiPre = document.getElementById("apiSnippetPre");
    if (apiPre) apiPre.textContent = PYTHON_API_SNIPPET;
  }

  function updateChromeCopy(): void {
    const st = kernel.state;
    const eventCount = st.event_timelines.length;
    const grantCount = st.grants.length;

    document.title = ILI18n.pick(
      "Incentive Ledger · Interactive Accounting Whitepaper & Embeddable Kernel",
      "Incentive Ledger · 交互式复式记账白皮书与可嵌入 Python 内核"
    );

    const titleEl = document.getElementById("headerTitle");
    if (titleEl) {
      titleEl.textContent = ILI18n.pick("⚖️ Incentive Ledger", "⚖️ Incentive Ledger · 权益复式账本");
    }

    const subEl = document.getElementById("headerSubtitle");
    if (subEl) {
      subEl.textContent = ILI18n.pick(
        `Interactive Accounting Whitepaper · Embeddable Python Double-Entry Kernel (${eventCount} Events · ${grantCount} Grants · 6 Campaigns)`,
        `交互式会计白皮书 · 可嵌入零依赖 Python 复式核算内核（${eventCount} 条事件 · ${grantCount} 笔发放 · 6 个活动）`
      );
    }

    const embedBtn = document.getElementById("embedKernelBtn");
    if (embedBtn) {
      embedBtn.textContent = ILI18n.pick("</> Embed Kernel", "</> 嵌入内核");
      embedBtn.title = ILI18n.pick(
        "Copy CLI verification command & embeddable Python API snippet",
        "复制命令行校验指令与可嵌入 Python 内核示例"
      );
    }

    const bannerEmbedBtn = document.getElementById("bannerEmbedBtn");
    if (bannerEmbedBtn) {
      bannerEmbedBtn.textContent = ILI18n.pick("Embed Kernel / CLI Verify", "嵌入内核 / CLI 校验");
    }

    const resetBtn = document.getElementById("headerResetBtn");
    if (resetBtn) {
      resetBtn.textContent = ILI18n.pick("↺ Reset", "↺ 重置");
      resetBtn.title = ILI18n.pick("Reset interactive ledger mutations", "重置交互式演练状态");
    }

    const appBtn = document.getElementById("appearanceBtn");
    if (appBtn) {
      appBtn.textContent = ILI18n.pick("🎨 Theme", "🎨 主题");
    }

    const popTitle = document.getElementById("appearancePopTitle");
    if (popTitle) {
      popTitle.textContent = ILI18n.pick("Ledger Theme", "账簿主题切换");
    }

    const themeSel = document.getElementById("themeSelect") as HTMLSelectElement | null;
    if (themeSel) {
      const labels: Record<string, [string, string]> = {
        classic: ["Swiss Archival Bookkeeping (Default)", "瑞士复式档案账簿（默认）"],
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
        "<strong>Interactive Accounting Whitepaper &amp; Embeddable Kernel:</strong> MECE 4-Layer Boundary (Fact · Decision · Exception · Measurement)",
        "<strong>交互式会计白皮书与可嵌入内核：</strong>严格四层 MECE 边界（事实账本 / 决策规则 / 异常追回 / 经营度量）"
      );
    }
    const bannerRight = document.getElementById("topBannerRight");
    if (bannerRight) {
      bannerRight.textContent = ILI18n.pick(
        "Python 3.12 Stdlib · 4 Ledgers · Tri-Timestamp",
        "Python 3.12 零依赖 · 四本独立账 · 三时间戳"
      );
    }

    updateModalCopy();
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

  function wireEmbedModal(): void {
    const modal = document.getElementById("embedKernelModal");
    if (!modal) return;

    const openModal = () => {
      modal.classList.add("open");
      modal.setAttribute("aria-hidden", "false");
    };
    const closeModal = () => {
      modal.classList.remove("open");
      modal.setAttribute("aria-hidden", "true");
    };

    document.getElementById("embedKernelBtn")?.addEventListener("click", openModal);
    document.getElementById("bannerEmbedBtn")?.addEventListener("click", openModal);
    document.getElementById("closeEmbedModalBtn")?.addEventListener("click", closeModal);

    modal.addEventListener("click", (ev) => {
      if (ev.target === modal) closeModal();
    });

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && modal.classList.contains("open")) {
        closeModal();
      }
    });

    const wireCopy = (btnId: string, text: string, defaultEn: string, defaultZh: string) => {
      const btn = document.getElementById(btnId) as HTMLButtonElement | null;
      if (!btn) return;
      btn.addEventListener("click", async () => {
        await ILUI.copyText(text);
        btn.dataset.copied = "true";
        btn.classList.add("copied");
        btn.textContent = ILI18n.pick("Copied ✓", "已复制 ✓");
        window.setTimeout(() => {
          btn.dataset.copied = "false";
          btn.classList.remove("copied");
          btn.textContent = ILI18n.pick(defaultEn, defaultZh);
        }, 1800);
      });
    };

    wireCopy("copyCliVerifyBtn", "PYTHONPATH=src python3 -m incentive_ledger verify", "Copy CLI Verify", "复制校验命令");
    wireCopy("copyPyApiBtn", PYTHON_API_SNIPPET, "Copy Python API", "复制 Python 示例");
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

    wireEmbedModal();
    updateChromeCopy();
    renderActiveTab();
  }
}

document.addEventListener("DOMContentLoaded", () => ILApp.bootstrap());
