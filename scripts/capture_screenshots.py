#!/usr/bin/env python3
"""Serve docs/ locally, run Playwright MECE 4-layer & ZH/EN smoke checks, capture 1440x900 PNGs, and convert to WebP."""

from __future__ import annotations

import functools
import http.server
import socketserver
import subprocess
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

PROJECT_ROOT = Path(__file__).resolve().parents[1]
DOCS_DIR = PROJECT_ROOT / "docs"
SCREENSHOTS_DIR = DOCS_DIR / "screenshots"


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format: str, *args: object) -> None:
        pass


def main() -> None:
    SCREENSHOTS_DIR.mkdir(parents=True, exist_ok=True)
    handler = functools.partial(QuietHandler, directory=str(DOCS_DIR))

    with socketserver.TCPServer(("127.0.0.1", 0), handler) as httpd:
        port = httpd.server_address[1]
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()
        base_url = f"http://127.0.0.1:{port}/index.html"

        errors: list[str] = []
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(viewport={"width": 1440, "height": 900}, device_scale_factor=1)
            page = context.new_page()
            page.on("pageerror", lambda err: errors.append(f"pageerror: {err}"))
            page.on("console", lambda msg: errors.append(f"console.error: {msg.text}") if msg.type == "error" else None)

            # 1. Hero EN: Tab 1 · Fact Layer (?tab=facts&lang=en)
            page.goto(f"{base_url}?tab=facts&lang=en", wait_until="networkidle")
            page.wait_for_selector("#headerProofPill")
            proof_text = page.inner_text("#headerProofPill")
            assert "$0.00 Ledger Drift" in proof_text, f"Unexpected EN proof text: {proof_text}"
            header_text = page.inner_text("header")
            banner_text = page.inner_text(".banner")
            for forbidden in ("Seed 20261214", "Zero external CDN"):
                assert forbidden not in header_text and forbidden not in banner_text, f"Forbidden chrome found: {forbidden}"
            assert "Interactive Accounting Whitepaper" in header_text
            # Verify single-row desktop header controls
            title_box = page.locator("#headerTitle").bounding_box()
            controls_box = page.locator(".header-controls").bounding_box()
            assert title_box and controls_box
            assert abs(title_box["y"] - controls_box["y"]) < 24, f"Header wrapped onto multiple rows: {title_box} vs {controls_box}"

            tab_body = page.inner_text("#tabContent")
            assert "S-GRADE FACT LAYER" in tab_body
            assert "Treatment Cohort" not in tab_body, "Probabilistic M-grade chart leaked into Fact Layer"
            page.screenshot(path=str(SCREENSHOTS_DIR / "hero.png"), full_page=False)

            # Verify Embed Kernel / CLI Verify modal opens, copies, and closes cleanly
            page.click("#embedKernelBtn")
            page.wait_for_selector("#embedKernelModal.open")
            cli_text = page.inner_text("#cliSnippetPre")
            assert "PYTHONPATH=src python3 -m incentive_ledger verify" in cli_text
            page.click("#copyCliVerifyBtn")
            page.wait_for_timeout(80)
            assert "Copied" in page.inner_text("#copyCliVerifyBtn")
            page.keyboard.press("Escape")
            page.wait_for_timeout(80)
            assert not page.locator("#embedKernelModal.open").count()

            # Verify FIFO lot projection sub-view in Fact Layer
            page.click('button[data-fact-view="entitlements"]')
            page.wait_for_selector('button[data-fifo-user="u_points_fifo"]')
            page.click('button[data-fifo-user="u_points_fifo"]')
            page.wait_for_timeout(100)
            eq_text = page.inner_text("#tabContent")
            assert "expired (200)" in eq_text and "available (3,000)" in eq_text, f"Unexpected FIFO eq: {eq_text}"

            # 2. Hero ZH: Tab 1 · Fact Layer (?tab=facts&lang=zh)
            page.goto(f"{base_url}?tab=facts&lang=zh", wait_until="networkidle")
            page.wait_for_selector("#headerProofPill")
            proof_zh = page.inner_text("#headerProofPill")
            assert "$0.00 账目漂移" in proof_zh, f"Unexpected ZH proof text: {proof_zh}"
            header_zh = page.inner_text("header")
            banner_zh = page.inner_text(".banner")
            for forbidden in ("种子 20261214", "零外部 CDN"):
                assert forbidden not in header_zh and forbidden not in banner_zh, f"Forbidden ZH chrome found: {forbidden}"
            nav_text = page.inner_text("nav.tabs")
            assert "1. 事实账本层" in nav_text and "4. 经营度量层" in nav_text, f"Unexpected ZH nav: {nav_text}"
            page.screenshot(path=str(SCREENSHOTS_DIR / "hero-zh.png"), full_page=False)

            # 3. Tab 2 · Decision Layer (?tab=decisions&lang=en)
            page.goto(f"{base_url}?tab=decisions&lang=en", wait_until="networkidle")
            page.wait_for_selector("#riskExpSlider")
            dec_text = page.inner_text("#tabContent")
            assert "DECISION LAYER" in dec_text and "LastClickPlugin" in dec_text

            # 4. Tab 3 · Exception & Clawback Layer (?tab=exceptions)
            page.goto(f"{base_url}?tab=exceptions&lang=en", wait_until="networkidle")
            page.wait_for_selector("#injClawbackBtn")
            page.click("#injClawbackBtn")
            page.wait_for_timeout(100)
            page.click("#injRingBtn")
            page.wait_for_timeout(100)
            page.click("#injLateBtn")
            page.wait_for_timeout(150)

            proof_after = page.inner_text("#headerProofPill")
            assert "$0.00 Ledger Drift" in proof_after, f"Drift broke after injections: {proof_after}"
            page.screenshot(path=str(SCREENSHOTS_DIR / "adversarial-simulator.png"), full_page=False)

            # Verify Four-Eyes proposal approval in Exception & Clawback Layer
            page.wait_for_selector("button[data-approve-prop]")
            page.click("button[data-approve-prop]")
            page.wait_for_timeout(150)
            proof_gov = page.inner_text("#headerProofPill")
            assert "$0.00 Ledger Drift" in proof_gov, f"Drift broke after proposal approval: {proof_gov}"

            # 5. Tab 4 · Measurement Layer (?tab=measurement)
            page.goto(f"{base_url}?tab=measurement&lang=en", wait_until="networkidle")
            page.wait_for_selector("#optBudgetSlider")
            meas_text = page.inner_text("#tabContent")
            assert "M-GRADE READ-ONLY BOUNDARY" in meas_text and "ROI Waterfall" in meas_text
            page.screenshot(path=str(SCREENSHOTS_DIR / "measurement-layer.png"), full_page=False)

            browser.close()

        httpd.shutdown()

    if errors:
        raise RuntimeError(f"Browser console/page errors detected: {errors}")

    # Convert PNGs to WebP via cwebp -q 85
    for name in ["hero", "hero-zh", "adversarial-simulator", "measurement-layer"]:
        png = SCREENSHOTS_DIR / f"{name}.png"
        webp = SCREENSHOTS_DIR / f"{name}.webp"
        subprocess.run(["cwebp", "-q", "85", str(png), "-o", str(webp)], check=True)
        print(f"Captured {png.name} ({png.stat().st_size:,} B) -> {webp.name} ({webp.stat().st_size:,} B)")


if __name__ == "__main__":
    main()
