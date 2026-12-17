/// <reference path="./types.ts" />
/// <reference path="./i18n.ts" />
/// <reference path="./components.ts" />
/// <reference path="./engine.ts" />
/// <reference path="./tabs/overview.ts" />
/// <reference path="./tabs/accounts.ts" />
/// <reference path="./tabs/journal.ts" />
/// <reference path="./tabs/campaigns.ts" />
/// <reference path="./tabs/clawbacks.ts" />
/// <reference path="./tabs/reconciliation.ts" />

interface Window {
  __INCENTIVE_LEDGER_BUNDLE__: DemoBundle;
}

namespace ILApp {
  let currentTab: TabKey = "overview";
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
    if (
      t === "overview" ||
      t === "accounts" ||
      t === "journal" ||
      t === "campaigns" ||
      t === "clawbacks" ||
      t === "reconciliation"
    ) {
      return t;
    }
    if (t === "facts" || t === "ledgers") return "overview";
    if (t === "decisions" || t === "governance") return "campaigns";
    if (t === "exceptions" || t === "simulator") return "clawbacks";
    if (t === "measurement" || t === "economics") return "reconciliation";
    return "overview";
  }

  function tabTitlePair(tab: TabKey): [string, string] {
    if (tab === "overview") return ["Overview", "账本总览"];
    if (tab === "accounts") return ["Chart of Accounts", "账户科目表"];
    if (tab === "journal") return ["Journal Entries", "复式流水"];
    if (tab === "campaigns") return ["Campaigns & Simulator", "活动与算价"];
    if (tab === "clawbacks") return ["Clawbacks & Risk", "风控与追回"];
    return ["Reconciliation", "对账校验"];
  }

  function updateHeaderBadges(): void {
    const recon = kernel.state.reconciliation;
    const tb = kernel.getTrialBalance();
    const balanced = recon.passed && tb.differenceCents === 0;
    const proofEl = document.getElementById("headerProofPill");
    if (proofEl) {
      proofEl.className = `status-pill ${balanced ? "balanced" : "failed"}`;
      proofEl.textContent = balanced
        ? ILI18n.pick("Balanced · $0.00 Diff", "借贷平衡 · $0.00 差额")
        : ILI18n.pick(`Unbalanced · ${ILUI.fmtCents(tb.differenceCents)}`, `差额 ${ILUI.fmtCents(tb.differenceCents)}`);
    }

    const sideStatusEl = document.getElementById("sidebarLedgerHealth");
    if (sideStatusEl) {
      sideStatusEl.textContent = balanced
        ? ILI18n.pick(`${kernel.journalEntries.length} entries · $0.00 diff`, `${kernel.journalEntries.length} 笔凭证 · 差额 $0.00`)
        : ILI18n.pick("Drift detected", "检测到差额");
    }
  }

  function updateModalCopy(): void {
    const title = document.getElementById("embedModalTitle");
    if (title) {
      title.textContent = ILI18n.pick("Embed Kernel / CLI Verify", "嵌入 Python 核算内核与 CLI 校验");
    }
    const lead = document.getElementById("embedModalLead");
    if (lead) {
      lead.textContent = ILI18n.pick(
        "This console mirrors the zero-dependency Python >= 3.12 stdlib IncentiveKernel. Run reconciliation locally or embed it directly in your billing/promo service:",
        "本控制台与零外部 pip 依赖的 Python >= 3.12 标准库内核 IncentiveKernel 保持同步，可在本地运行校验或在业务服务中直接嵌入调用："
      );
    }
    const closeBtn = document.getElementById("closeEmbedModalBtn");
    if (closeBtn) closeBtn.textContent = ILI18n.pick("✕ Close", "✕ 关闭");

    const cliLabel = document.getElementById("cliSnippetLabel");
    if (cliLabel) cliLabel.textContent = ILI18n.pick("1. CLI Verify & Test Suite", "1. 命令行对账校验与测试");

    const apiLabel = document.getElementById("apiSnippetLabel");
    if (apiLabel) apiLabel.textContent = ILI18n.pick("2. Python Double-Entry Kernel API", "2. Python 复式账本内核 API");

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
    document.title = ILI18n.pick(
      "Incentive Ledger · Credits & Double-Entry Console",
      "Incentive Ledger · 营销赠金与复式账本控制台"
    );

    const brandSub = document.getElementById("sidebarBrandSub");
    if (brandSub) {
      brandSub.textContent = ILI18n.pick("Credits & Ledger · v1.3.0", "营销赠金复式账本 · v1.3.0");
    }

    const pageTitle = document.getElementById("pageTitle");
    if (pageTitle) {
      const pair = tabTitlePair(currentTab);
      pageTitle.textContent = ILI18n.pick(pair[0], pair[1]);
    }

    const navLabels: Record<TabKey, [string, string]> = {
      overview: ["Overview", "账本总览"],
      accounts: ["Chart of Accounts", "账户科目表"],
      journal: ["Journal Entries", "复式流水"],
      campaigns: ["Campaigns & Simulator", "活动与算价"],
      clawbacks: ["Clawbacks & Risk", "风控与追回"],
      reconciliation: ["Reconciliation", "对账校验"],
    };

    document.querySelectorAll<HTMLButtonElement>(".nav-item").forEach((btn) => {
      const key = btn.dataset.tab as TabKey;
      const span = btn.querySelector(".nav-label");
      if (key && navLabels[key] && span) {
        span.textContent = ILI18n.pick(navLabels[key][0], navLabels[key][1]);
      }
    });

    const embedBtn = document.getElementById("embedKernelBtn");
    if (embedBtn) {
      embedBtn.textContent = ILI18n.pick("</> Embed Kernel", "</> 嵌入内核");
    }

    const resetBtn = document.getElementById("headerResetBtn");
    if (resetBtn) {
      resetBtn.textContent = ILI18n.pick("Reset", "重置");
    }

    const lang = ILI18n.getLang();
    document.querySelectorAll<HTMLButtonElement>(".lang-btn").forEach((b) => {
      const isMatch = b.dataset.lang === lang;
      b.classList.toggle("active", isMatch);
      b.setAttribute("aria-pressed", String(isMatch));
    });

    ILUI.updateThemeBtnLabel();
    updateModalCopy();
    updateHeaderBadges();
  }

  function renderActiveTab(): void {
    const host = document.getElementById("tabContent");
    if (!host) return;

    document.querySelectorAll<HTMLButtonElement>(".nav-item").forEach((b) => {
      const isMatch = b.dataset.tab === currentTab;
      b.classList.toggle("active", isMatch);
      b.setAttribute("aria-current", isMatch ? "page" : "false");
    });

    const pageTitle = document.getElementById("pageTitle");
    if (pageTitle) {
      const pair = tabTitlePair(currentTab);
      pageTitle.textContent = ILI18n.pick(pair[0], pair[1]);
    }
    updateHeaderBadges();

    const onMutated = () => {
      updateHeaderBadges();
      renderActiveTab();
    };

    const openEmbedModal = () => {
      const modal = document.getElementById("embedKernelModal");
      if (modal) {
        modal.classList.add("open");
        modal.setAttribute("aria-hidden", "false");
      }
    };

    if (currentTab === "overview") {
      ILTabOverview.render(host, kernel, onMutated, switchTab);
    } else if (currentTab === "accounts") {
      ILTabAccounts.render(host, kernel);
    } else if (currentTab === "journal") {
      ILTabJournal.render(host, kernel);
    } else if (currentTab === "campaigns") {
      ILTabCampaigns.render(host, kernel, onMutated);
    } else if (currentTab === "clawbacks") {
      ILTabClawbacks.render(host, kernel, onMutated);
    } else {
      ILTabReconciliation.render(host, kernel, openEmbedModal);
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
    document.getElementById("sidebarEmbedBtn")?.addEventListener("click", openModal);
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
    ILUI.wireJournalInspector();

    document.querySelectorAll<HTMLButtonElement>(".nav-item").forEach((btn) => {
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
