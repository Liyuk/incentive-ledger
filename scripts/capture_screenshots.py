#!/usr/bin/env python3
"""Serve docs/ locally, run Playwright interactive smoke checks, capture 1440x900 PNGs, and convert to WebP."""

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

            # 1. Hero screenshot: Economics & Proof tab
            page.goto(f"{base_url}?tab=economics", wait_until="networkidle")
            page.wait_for_selector("#headerProofPill")
            proof_text = page.inner_text("#headerProofPill")
            assert "$0.00 Ledger Drift" in proof_text, f"Unexpected proof text: {proof_text}"
            page.screenshot(path=str(SCREENSHOTS_DIR / "hero.png"), full_page=False)

            # 2. Ledgers & Evidence tab: inspect u_clawback_demo timeline
            page.click('button[data-tab="ledgers"]')
            page.wait_for_selector("#evidenceUserSelect")
            page.wait_for_timeout(150)
            page.screenshot(path=str(SCREENSHOTS_DIR / "ledger-reconciliation.png"), full_page=False)

            # Test switching to FIFO user u_points_fifo
            page.click('button[data-anchor-user="u_points_fifo"]')
            page.wait_for_timeout(150)
            eq_text = page.inner_text(".equation-box")
            assert "expired (200)" in eq_text and "available (3,000)" in eq_text, f"Unexpected FIFO eq: {eq_text}"

            # 3. Adversarial Simulator tab: trigger live injections and assert $0.00 drift holds
            page.click('button[data-tab="simulator"]')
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

            # 4. Governance tab: verify human approval gate updates ledgers with $0.00 drift
            page.click('button[data-tab="governance"]')
            page.wait_for_selector("button[data-approve-prop]")
            page.click("button[data-approve-prop]")
            page.wait_for_timeout(150)
            proof_gov = page.inner_text("#headerProofPill")
            assert "$0.00 Ledger Drift" in proof_gov, f"Drift broke after proposal approval: {proof_gov}"

            browser.close()

        httpd.shutdown()

    if errors:
        raise RuntimeError(f"Browser console/page errors detected: {errors}")

    # Convert PNGs to WebP via cwebp
    for name in ["hero", "adversarial-simulator", "ledger-reconciliation"]:
        png = SCREENSHOTS_DIR / f"{name}.png"
        webp = SCREENSHOTS_DIR / f"{name}.webp"
        subprocess.run(["cwebp", "-q", "88", str(png), "-o", str(webp)], check=True)
        print(f"Captured {png.name} ({png.stat().st_size:,} B) -> {webp.name} ({webp.stat().st_size:,} B)")


if __name__ == "__main__":
    main()
