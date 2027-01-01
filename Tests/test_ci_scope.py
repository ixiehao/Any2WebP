"""Validate scope selection against real Git diffs and fail-closed gate conditions."""

import importlib.util
from pathlib import Path
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("ci_scope", ROOT / "Scripts/ci-scope.py")
scope = importlib.util.module_from_spec(spec)
spec.loader.exec_module(scope)


class ScopeTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.git("init", "-q")
        self.git("config", "user.name", "CI Scope Test")
        self.git("config", "user.email", "ci@example.invalid")
        self.write("app/main.js")
        self.write("website/index.html")
        self.base = self.commit()

    def git(self, *args):
        return subprocess.check_output(["git", "-C", str(self.root), *args], text=True).strip()

    def write(self, path, text="example"):
        target = self.root / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(text)

    def commit(self):
        self.git("add", "-A")
        self.git("commit", "-qm", "fixture")
        return self.git("rev-parse", "HEAD")

    def select(self, head, base=None, event="pull_request"):
        base = base or self.base
        payload = ({"ref": "refs/heads/main", "before": base, "after": head}
                   if event == "push" else {"pull_request": {"base": {"sha": base}}})
        return scope.select_scope(event, payload, head, self.root)[0]

    def test_only_website_and_documentation(self):
        self.write("website/index.html", "updated")
        self.write("docs/i18n/README.zh-CN.md")
        self.write("docs/DEVELOPMENT.md")
        self.write("docs/promotion/sample.png")
        head = self.commit()
        self.assertEqual(self.select(head), "light")
        self.assertEqual(self.select(head, event="push"), "light")

    def test_mixed_changes_and_sensitive_inputs(self):
        for path in ("app/main.js", "LICENSE", "docs/licenses/text.txt",
                     "Scripts/build-app.sh", "src-tauri/Cargo.lock", "Tests/test_codec.py",
                     ".github/workflows/ci.yml", "new-directory/file"):
            self.assertEqual(scope.path_scope(["website/style.css", path]), "full")
        self.write("README.md")
        self.write("app/main.js", "updated")
        self.assertEqual(self.select(self.commit()), "full")

    def test_rename_or_delete_desktop_input(self):
        self.git("mv", "app/main.js", "website/main.js")
        self.assertEqual(self.select(self.commit()), "full")

    def test_empty_or_uncertain_comparison_is_full(self):
        self.assertEqual(self.select(self.base), "full")
        self.write("README.md")
        head = self.commit()
        self.assertEqual(self.select(head, base="0" * 40, event="push"), "full")
        self.assertEqual(self.select(head, base="f" * 40), "full")
        self.assertEqual(self.select(head, event="workflow_dispatch"), "full")
        self.assertEqual(self.select(self.base, base=head), "full")
        self.assertEqual(scope.select_scope("pull_request", {}, head, self.root)[0], "full")

    def test_gate_requires_expected_results(self):
        self.assertTrue(scope.required_passes("light", "success", "skipped"))
        self.assertTrue(scope.required_passes("full", "success", "success"))
        for mode in ("light", "full", "", "unknown"):
            for classify in ("success", "failure", "cancelled", "skipped"):
                for desktop in ("success", "failure", "cancelled", "skipped"):
                    expected = (mode, classify, desktop) in (
                        ("light", "success", "skipped"), ("full", "success", "success"))
                    self.assertEqual(scope.required_passes(mode, classify, desktop), expected)


if __name__ == "__main__":
    unittest.main()
