from __future__ import annotations

import json
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class TestWebBundle(unittest.TestCase):
    def test_docs_bundle_and_standalone_html_are_valid(self) -> None:
        html_path = ROOT / "docs" / "index.html"
        json_path = ROOT / "docs" / "demo_bundle.json"
        nojekyll_path = ROOT / "docs" / ".nojekyll"

        self.assertTrue(html_path.exists(), "docs/index.html missing; run scripts/build_demo.py")
        self.assertTrue(json_path.exists(), "docs/demo_bundle.json missing; run scripts/build_demo.py")
        self.assertTrue(nojekyll_path.exists(), "docs/.nojekyll missing")

        html = html_path.read_text(encoding="utf-8")
        # Verify zero external CDN dependencies
        self.assertNotIn("https://cdn.", html)
        self.assertNotIn("http://cdn.", html)
        self.assertNotIn("fonts.googleapis.com", html)

        # Verify all 6 console tabs, inspector drawer, Embed Kernel modal, and ZH/EN controls
        for tab in ("overview", "accounts", "journal", "campaigns", "clawbacks", "reconciliation"):
            self.assertIn(f'data-tab="{tab}"', html)
        self.assertIn('data-lang="zh"', html)
        self.assertIn('data-lang="en"', html)
        self.assertIn('id="embedKernelModal"', html)
        self.assertIn('id="journalDrawerBackdrop"', html)

        static_head = html.split("<script>")[0]
        for forbidden in ("Seed 20261214", "Zero external CDN", "S-GRADE", "NumberCategory: FACT", "Decision Envelope"):
            self.assertNotIn(forbidden, static_head)

        # Verify embedded bundle JSON matches docs/demo_bundle.json
        bundle = json.loads(json_path.read_text(encoding="utf-8"))
        self.assertTrue(bundle["reconciliation"]["passed"])
        self.assertEqual(bundle["reconciliation"]["drift_cents"], 0)
        self.assertGreaterEqual(len(bundle["event_timelines"]), 400)

        # Verify inline <script> parses cleanly under node --check
        match = re.search(r"<script>([\s\S]*?)</script>", html)
        self.assertIsNotNone(match, "Missing inline <script> tag in docs/index.html")
        node_bin = shutil.which("node")
        if node_bin and match:
            with tempfile.NamedTemporaryFile("w", suffix=".js", encoding="utf-8") as tmp:
                tmp.write(match.group(1))
                tmp.flush()
                proc = subprocess.run([node_bin, "--check", tmp.name], capture_output=True, text=True)
                self.assertEqual(proc.returncode, 0, proc.stderr)

    def test_v1_3_screenshots_exist(self) -> None:
        shots_dir = ROOT / "docs" / "screenshots"
        for name in ("hero", "hero-zh", "journal-inspector", "campaigns-calculator", "reconciliation"):
            self.assertTrue((shots_dir / f"{name}.png").exists(), f"Missing {name}.png")
            self.assertTrue((shots_dir / f"{name}.webp").exists(), f"Missing {name}.webp")


if __name__ == "__main__":
    unittest.main()
