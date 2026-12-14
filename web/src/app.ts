/// <reference path="./types.ts" />
/// <reference path="./components.ts" />
/// <reference path="./engine.ts" />
/// <reference path="./tabs/economics.ts" />
/// <reference path="./tabs/ledgers.ts" />
/// <reference path="./tabs/simulator.ts" />
/// <reference path="./tabs/governance.ts" />

interface Window {
  __INCENTIVE_LEDGER_BUNDLE__: DemoBundle;
}

namespace ILApp {
  let currentTab: TabKey = "economics";
  let kernel: ILSandbox.BrowserLedgerKernel;

  function resolveInitialTab(): TabKey {
    const params = new URLSearchParams(window.location.search);
    const t = params.get("tab");
    if (t === "economics" || t === "ledgers" || t === "simulator" || t === "governance") {
      return t;
    }
    return "economics";
  }

  function updateHeaderBadges(): void {
    const recon = kernel.state.reconciliation;
    const proofEl = document.getElementById("headerProofPill");
    const diffsEl = document.getElementById("headerDiffsPill");
    if (proofEl) {
      proofEl.className = `proof-pill ${recon.passed ? "" : "failed"}`;
      proofEl.textContent = recon.passed ? "✅ $0.00 Ledger Drift" : `❌ Drift ${ILUI.fmtCents(recon.drift_cents)}`;
    }
    if (diffsEl) {
      diffsEl.textContent = `📋 ${recon.summary.open_diffs_count} Open Diffs`;
    }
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

    if (currentTab === "economics") {
      ILTabEconomics.render(host, kernel);
    } else if (currentTab === "ledgers") {
      ILTabLedgers.render(host, kernel, onMutated);
    } else if (currentTab === "simulator") {
      ILTabSimulator.render(host, kernel, onMutated);
    } else {
      ILTabGovernance.render(host, kernel, onMutated);
    }
  }

  function switchTab(tab: TabKey): void {
    currentTab = tab;
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    window.history.replaceState({}, "", url.toString());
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
    ILUI.initAppearance();

    document.querySelectorAll<HTMLButtonElement>(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.tab as TabKey;
        if (target) switchTab(target);
      });
    });

    document.getElementById("headerDiffsPill")?.addEventListener("click", () => {
      ILTabLedgers.setInitialDiffView();
      switchTab("ledgers");
    });

    document.getElementById("headerResetBtn")?.addEventListener("click", () => {
      kernel.reset();
      renderActiveTab();
    });

    renderActiveTab();
  }
}

document.addEventListener("DOMContentLoaded", () => ILApp.bootstrap());
