#!/usr/bin/env python3
"""Build deterministic simulation bundle and compile standalone docs/index.html."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
SRC_DIR = PROJECT_ROOT / "src"
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from incentive_ledger.demo_gen import DEMO_SEED, write_demo_bundle  # noqa: E402

WEB_DIR = PROJECT_ROOT / "web"
COMPILED_DIR = WEB_DIR / "compiled"
DOCS_DIR = PROJECT_ROOT / "docs"

JS_ORDER = [
    "i18n.js",
    "components.js",
    "engine.js",
    "tabs/overview.js",
    "tabs/accounts.js",
    "tabs/journal.js",
    "tabs/campaigns.js",
    "tabs/clawbacks.js",
    "tabs/reconciliation.js",
    "app.js",
]


def _ensure_compiled_ts() -> None:
    expected = [COMPILED_DIR / rel for rel in JS_ORDER]
    src_files = list((WEB_DIR / "src").rglob("*.ts"))
    tsconfig = PROJECT_ROOT / "tsconfig.json"
    if tsconfig.exists():
        src_files.append(tsconfig)

    needs_compile = any(not p.exists() for p in expected)
    if not needs_compile and src_files:
        newest_src = max(p.stat().st_mtime for p in src_files)
        oldest_out = min(p.stat().st_mtime for p in expected)
        if newest_src > oldest_out:
            needs_compile = True

    if needs_compile:
        subprocess.run(["npx", "--no-install", "tsc"], cwd=PROJECT_ROOT, check=True)


def _safe_json_for_script(obj: object) -> str:
    return json.dumps(obj, ensure_ascii=False).replace("</", "<\\/")


def build_demo(seed: int = DEMO_SEED) -> tuple[Path, Path]:
    DOCS_DIR.mkdir(parents=True, exist_ok=True)
    bundle_path = DOCS_DIR / "demo_bundle.json"
    bundle = write_demo_bundle(bundle_path, seed=seed)

    _ensure_compiled_ts()

    styles_css = (WEB_DIR / "styles.css").read_text(encoding="utf-8")
    themes_css = (WEB_DIR / "themes.css").read_text(encoding="utf-8")
    js_bundle = "\n\n".join((COMPILED_DIR / rel).read_text(encoding="utf-8") for rel in JS_ORDER)

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
<title>Incentive Ledger · Credits &amp; Double-Entry Console</title>
<style>
{styles_css}
{themes_css}
</style>
</head>
<body>
<div class="app-shell">
  <aside class="sidebar" aria-label="Console Navigation">
    <div class="sidebar-top">
      <div class="brand">
        <div class="brand-mark">IL</div>
        <div>
          <div class="brand-name">Incentive Ledger</div>
          <div id="sidebarBrandSub" class="brand-sub">Credits &amp; Ledger · v1.3.0</div>
        </div>
      </div>
      <nav class="sidebar-nav" aria-label="Ledger Views">
        <button type="button" class="nav-item active" data-tab="overview" aria-current="page"><span class="nav-dot"></span><span class="nav-label">Overview</span></button>
        <button type="button" class="nav-item" data-tab="accounts" aria-current="false"><span class="nav-dot"></span><span class="nav-label">Chart of Accounts</span></button>
        <button type="button" class="nav-item" data-tab="journal" aria-current="false"><span class="nav-dot"></span><span class="nav-label">Journal Entries</span></button>
        <button type="button" class="nav-item" data-tab="campaigns" aria-current="false"><span class="nav-dot"></span><span class="nav-label">Campaigns &amp; Simulator</span></button>
        <button type="button" class="nav-item" data-tab="clawbacks" aria-current="false"><span class="nav-dot"></span><span class="nav-label">Clawbacks &amp; Risk</span></button>
        <button type="button" class="nav-item" data-tab="reconciliation" aria-current="false"><span class="nav-dot"></span><span class="nav-label">Reconciliation</span></button>
      </nav>
    </div>
    <div class="sidebar-footer">
      <div id="sidebarLedgerHealth" class="sidebar-health">12 entries · $0.00 diff</div>
      <button type="button" id="sidebarEmbedBtn" class="sidebar-sdk-btn">&lt;/&gt; Python SDK / CLI</button>
    </div>
  </aside>

  <div class="workspace">
    <header class="topbar">
      <div class="topbar-left">
        <h1 id="pageTitle" class="page-title">Overview</h1>
      </div>
      <div class="topbar-controls">
        <div id="headerProofPill" class="status-pill balanced">Balanced · $0.00 Diff</div>
        <button type="button" id="embedKernelBtn" class="top-btn accent">&lt;/&gt; Embed Kernel</button>
        <button type="button" id="headerResetBtn" class="top-btn">Reset</button>
        <div class="lang-switch" role="group" aria-label="Language Switcher">
          <button type="button" class="lang-btn" data-lang="zh" aria-pressed="false">中文</button>
          <button type="button" class="lang-btn active" data-lang="en" aria-pressed="true">EN</button>
        </div>
        <button type="button" id="themeToggleBtn" class="top-btn">☾ Dark</button>
      </div>
    </header>

    <main class="content">
      <div id="tabContent"></div>
    </main>
  </div>
</div>

<div id="journalDrawerBackdrop" class="drawer-backdrop" role="dialog" aria-modal="true" aria-labelledby="journalDrawerTitle" aria-hidden="true">
  <div class="drawer-panel">
    <div class="drawer-header">
      <h2 id="journalDrawerTitle" class="drawer-title">Journal Entry Inspector</h2>
      <button type="button" id="closeInspectorBtn" class="btn-xs">✕ Close</button>
    </div>
    <div id="journalDrawerBody" class="drawer-body"></div>
  </div>
</div>

<div id="embedKernelModal" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="embedModalTitle" aria-hidden="true">
  <div class="modal-dialog">
    <div class="modal-header">
      <h2 id="embedModalTitle" class="modal-title">Embed Kernel / CLI Verify</h2>
      <button type="button" id="closeEmbedModalBtn" class="modal-close">✕ Close</button>
    </div>
    <div class="modal-body">
      <p id="embedModalLead" class="modal-lead">This console mirrors the zero-dependency Python &gt;= 3.12 stdlib IncentiveKernel. Run reconciliation locally or embed it directly in your billing/promo service:</p>
      <div class="snippet-card">
        <div class="snippet-head">
          <span id="cliSnippetLabel" class="snippet-label">1. CLI Verify &amp; Test Suite</span>
          <button type="button" id="copyCliVerifyBtn" class="copy-btn" data-copied="false">Copy CLI Verify</button>
        </div>
        <pre id="cliSnippetPre" class="snippet-pre"></pre>
      </div>
      <div class="snippet-card">
        <div class="snippet-head">
          <span id="apiSnippetLabel" class="snippet-label">2. Python Double-Entry Kernel API</span>
          <button type="button" id="copyPyApiBtn" class="copy-btn" data-copied="false">Copy Python API</button>
        </div>
        <pre id="apiSnippetPre" class="snippet-pre"></pre>
      </div>
    </div>
  </div>
</div>

<script>
window.__INCENTIVE_LEDGER_BUNDLE__ = {_safe_json_for_script(bundle)};
{js_bundle}
</script>
</body>
</html>
"""

    index_path = DOCS_DIR / "index.html"
    index_path.write_text(html, encoding="utf-8")
    (DOCS_DIR / ".nojekyll").write_text("", encoding="utf-8")
    return index_path, bundle_path


if __name__ == "__main__":
    idx_path, json_path = build_demo()
    print(f"Built standalone console: {idx_path} ({idx_path.stat().st_size:,} bytes)")
    print(f"Exported bundle JSON:     {json_path} ({json_path.stat().st_size:,} bytes)")
