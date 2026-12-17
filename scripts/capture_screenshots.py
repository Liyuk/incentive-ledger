#!/usr/bin/env python3
"""Serve docs/ locally, run Playwright E2E checks across all 6 fintech console tabs + ZH/EN, capture 1440x900 PNGs, and convert to WebP."""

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

FORBIDDEN_TERMS = (
    "S 级",
    "S-GRADE",
    "M-GRADE",
    "NumberCategory: FACT",
    "NumberCategory: DECISION",
    "NumberCategory: MEASUREMENT",
    "Decision Envelope",
    "Interactive Accounting Whitepaper",
    "交互式会计白皮书",
    "Seed 20261214",
    "Zero external CDN",
)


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

            # 1. Overview EN (?tab=overview&lang=en)
            page.goto(f"{base_url}?tab=overview&lang=en", wait_until="networkidle")
            page.wait_for_selector("#headerProofPill")
            proof_text = page.inner_text("#headerProofPill")
            assert "Balanced · $0.00 Diff" in proof_text, f"Unexpected EN proof text: {proof_text}"

            # Single-row topbar verification
            title_box = page.locator("#pageTitle").bounding_box()
            controls_box = page.locator(".topbar-controls").bounding_box()
            assert title_box and controls_box
            assert abs(title_box["y"] - controls_box["y"]) < 24, f"Topbar wrapped: {title_box} vs {controls_box}"

            full_text = page.inner_text("body")
            for term in FORBIDDEN_TERMS:
                assert term not in full_text, f"Forbidden jargon found in UI: {term}"

            page.screenshot(path=str(SCREENSHOTS_DIR / "hero.png"), full_page=False)

            # Interactive Quick Action: + Issue $20 Credit
            page.click("#qaIssueCreditBtn")
            page.wait_for_timeout(120)
            toast_text = page.inner_text("#tabContent")
            assert "Issued $20.00 to user_alice" in toast_text, f"Quick action toast missing: {toast_text}"
            assert "Balanced · $0.00 Diff" in page.inner_text("#headerProofPill")

            # Also test Checkout $89 Order
            page.click("#qaCheckoutBtn")
            page.wait_for_timeout(120)
            assert "Balanced · $0.00 Diff" in page.inner_text("#headerProofPill")

            # 2. Chart of Accounts (?tab=accounts&lang=en)
            page.click('.nav-item[data-tab="accounts"]')
            page.wait_for_timeout(100)
            acct_text = page.inner_text("#tabContent")
            assert "LIABILITY · User Credit Wallet" in acct_text
            assert "EXPENSE · Promo Subsidy" in acct_text
            assert "ASSET · Platform Funding Pool" in acct_text
            assert "REVENUE · Settled Orders" in acct_text

            # 3. Journal Entries + Right-Side Inspector Drawer (?tab=journal&lang=en)
            page.click('.nav-item[data-tab="journal"]')
            page.wait_for_selector("tr[data-journal-row]")
            page.locator("tr[data-journal-row]").first.click()
            page.wait_for_selector("#journalDrawerBackdrop.open")
            drawer_text = page.inner_text("#journalDrawerBody")
            assert "Σ Debit == Σ Credit ($0.00)" in drawer_text
            assert "idempotency_key" in drawer_text
            assert "correlation_id" in drawer_text
            page.screenshot(path=str(SCREENSHOTS_DIR / "journal-inspector.png"), full_page=False)
            page.keyboard.press("Escape")
            page.wait_for_timeout(100)
            assert not page.locator("#journalDrawerBackdrop.open").count()

            # 4. Campaigns & Simulator (?tab=campaigns&lang=en)
            page.click('.nav-item[data-tab="campaigns"]')
            page.wait_for_selector("#calcSubtotalRange")
            camp_text = page.inner_text("#tabContent")
            assert "Live Checkout Promo Calculator" in camp_text
            assert "welcome_20" in camp_text
            page.screenshot(path=str(SCREENSHOTS_DIR / "campaigns-calculator.png"), full_page=False)

            # 5. Clawbacks & Risk (?tab=clawbacks&lang=en)
            page.click('.nav-item[data-tab="clawbacks"]')
            page.wait_for_selector("button[data-scn-action]")
            page.locator('button[data-scn-action="freeze"]').first.click()
            page.wait_for_timeout(120)
            assert "Balanced · $0.00 Diff" in page.inner_text("#headerProofPill")

            # 6. Reconciliation + Embed Kernel Modal (?tab=reconciliation&lang=en)
            page.click('.nav-item[data-tab="reconciliation"]')
            page.wait_for_selector("#exportCsvBtn")
            recon_text = page.inner_text("#tabContent")
            assert "Assets + Expenses" in recon_text and "BALANCED · DIFF $0.00" in recon_text
            page.screenshot(path=str(SCREENSHOTS_DIR / "reconciliation.png"), full_page=False)

            # Embed Kernel Modal check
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

            # 7. Overview ZH (?tab=overview&lang=zh)
            page.goto(f"{base_url}?tab=overview&lang=zh", wait_until="networkidle")
            page.wait_for_selector("#headerProofPill")
            proof_zh = page.inner_text("#headerProofPill")
            assert "借贷平衡 · $0.00 差额" in proof_zh, f"Unexpected ZH proof text: {proof_zh}"
            nav_zh = page.inner_text(".sidebar-nav")
            for label in ("账本总览", "账户科目表", "复式流水", "活动与算价", "风控与追回", "对账校验"):
                assert label in nav_zh, f"Missing ZH nav item: {label}"
            body_zh = page.inner_text("body")
            for term in FORBIDDEN_TERMS:
                assert term not in body_zh, f"Forbidden jargon found in ZH UI: {term}"
            page.screenshot(path=str(SCREENSHOTS_DIR / "hero-zh.png"), full_page=False)

            browser.close()

        httpd.shutdown()

    if errors:
        raise RuntimeError(f"Browser console/page errors detected: {errors}")

    # Convert PNGs to WebP via cwebp -q 85
    for name in ["hero", "hero-zh", "journal-inspector", "campaigns-calculator", "reconciliation"]:
        png = SCREENSHOTS_DIR / f"{name}.png"
        webp = SCREENSHOTS_DIR / f"{name}.webp"
        subprocess.run(["cwebp", "-q", "85", str(png), "-o", str(webp)], check=True)
        print(f"Captured {png.name} ({png.stat().st_size:,} B) -> {webp.name} ({webp.stat().st_size:,} B)")


if __name__ == "__main__":
    main()
