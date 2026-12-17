#!/usr/bin/env python3
"""Build deterministic 6-campaign simulation bundle and compile standalone docs/index.html."""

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
    "charts.js",
    "engine.js",
    "tabs/facts.js",
    "tabs/decisions.js",
    "tabs/exceptions.js",
    "tabs/measurement.js",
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

    event_count = len(bundle["event_timelines"])
    grant_count = len(bundle["grants"])
    diff_count = len(bundle["diffs"])
    open_diffs = bundle["reconciliation"]["summary"]["open_diffs_count"]

    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
<title>Incentive Ledger · Interactive Accounting Whitepaper &amp; Embeddable Kernel</title>
<style>
{styles_css}
{themes_css}
</style>
</head>
<body>
<header>
  <div class="header-top">
    <div class="header-title">
      <h1 id="headerTitle">⚖️ Incentive Ledger</h1>
      <p id="headerSubtitle">Interactive Accounting Whitepaper · Embeddable Python Double-Entry Kernel ({event_count} Events · {grant_count} Grants · 6 Campaigns)</p>
    </div>
    <div class="header-controls">
      <div id="headerProofPill" class="proof-pill">✅ $0.00 Ledger Drift</div>
      <button type="button" id="headerDiffsPill" class="diffs-pill">📋 {open_diffs} Open Diffs ({diff_count} total)</button>
      <button type="button" id="embedKernelBtn" class="header-btn embed-cta" title="Copy CLI verification command &amp; embeddable Python API snippet">&lt;/&gt; Embed Kernel</button>
      <button type="button" id="headerResetBtn" class="header-btn" title="Reset interactive ledger mutations">↺ Reset</button>
      <div class="lang-switch" role="group" aria-label="Language Switcher">
        <button type="button" class="lang-btn" data-lang="zh" aria-pressed="false">中文</button>
        <button type="button" class="lang-btn active" data-lang="en" aria-pressed="true">EN</button>
      </div>
      <div class="appearance-wrap">
        <button type="button" id="appearanceBtn" class="header-btn" aria-expanded="false" aria-haspopup="true">🎨 Theme</button>
        <div id="appearancePopover" class="appearance-popover">
          <div id="appearancePopTitle" class="appearance-pop-title">Ledger Theme</div>
          <select id="themeSelect" class="appearance-select" aria-label="Select ledger visual theme">
            <option value="classic">Swiss Archival Bookkeeping (Default)</option>
            <option value="linear-dark">Linear Dark</option>
            <option value="ft-ledger">FT Retro Ledger</option>
            <option value="eink">E-Ink Monochrome</option>
          </select>
        </div>
      </div>
    </div>
  </div>
  <nav class="tabs" role="tablist" aria-label="Incentive Ledger Views">
    <button type="button" class="tab-btn active" role="tab" data-tab="facts" aria-selected="true">📒 1. Fact Layer</button>
    <button type="button" class="tab-btn" role="tab" data-tab="decisions" aria-selected="false">⚙️ 2. Decision Layer</button>
    <button type="button" class="tab-btn" role="tab" data-tab="exceptions" aria-selected="false">⚡ 3. Exception &amp; Clawback</button>
    <button type="button" class="tab-btn" role="tab" data-tab="measurement" aria-selected="false">📊 4. Measurement Layer</button>
  </nav>
</header>
<main>
  <div class="banner">
    <span id="topBannerLeft"><strong>Interactive Accounting Whitepaper &amp; Embeddable Kernel:</strong> MECE 4-Layer Boundary (Fact · Decision · Exception · Measurement)</span>
    <div class="balance-bar-right">
      <span id="topBannerRight" class="mono balance-bar-meta">Python 3.12 Stdlib · 4 Ledgers · Tri-Timestamp</span>
      <button type="button" id="bannerEmbedBtn" class="banner-copy-trigger">Embed Kernel / CLI Verify</button>
    </div>
  </div>
  <div id="tabContent"></div>
</main>
<div id="embedKernelModal" class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="embedModalTitle" aria-hidden="true">
  <div class="modal-dialog">
    <div class="modal-header">
      <h2 id="embedModalTitle" class="modal-title">Embed Kernel / CLI Verify</h2>
      <button type="button" id="closeEmbedModalBtn" class="modal-close">✕ Close</button>
    </div>
    <div class="modal-body">
      <p id="embedModalLead" class="modal-lead">This interactive accounting whitepaper runs a browser mirror of the embeddable Python &gt;= 3.12 stdlib kernel (zero pip runtime dependencies). Verify conservation locally or embed IncentiveKernel directly in Python:</p>
      <div class="snippet-card">
        <div class="snippet-head">
          <span id="cliSnippetLabel" class="snippet-label">1. CLI Verify &amp; Test Suite</span>
          <button type="button" id="copyCliVerifyBtn" class="copy-btn" data-copied="false">Copy CLI Verify</button>
        </div>
        <pre id="cliSnippetPre" class="snippet-pre"></pre>
      </div>
      <div class="snippet-card">
        <div class="snippet-head">
          <span id="apiSnippetLabel" class="snippet-label">2. Embeddable Python Double-Entry Kernel API</span>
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
    print(f"Built standalone whitepaper & demo: {idx_path} ({idx_path.stat().st_size:,} bytes)")
    print(f"Exported bundle JSON:              {json_path} ({json_path.stat().st_size:,} bytes)")
