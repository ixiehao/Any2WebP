"""Exercise release metadata commands in disposable copies of project files."""

from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[1]
APP = ("src-tauri/tauri.conf.json", "src-tauri/Cargo.toml", "src-tauri/Cargo.lock")
PUBLIC = ("website/releases.mjs", "README.md", "docs/i18n/README.zh-CN.md", "docs/i18n/README.ja.md")
SCRIPT = "Scripts/release-metadata.py"


class ReleaseMetadataTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        for path in (*APP, *PUBLIC, SCRIPT):
            target = self.root / path
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT / path, target)

    def run_script(self, *args, success=True):
        result = subprocess.run(
            [sys.executable, "-B", str(self.root / SCRIPT), *args],
            cwd=self.root / "Scripts", capture_output=True, text=True,
        )
        self.assertEqual(result.returncode == 0, success, result.stdout + result.stderr)
        return result

    def snapshot(self, paths=(*APP, *PUBLIC)):
        return {path: (self.root / path).read_bytes() for path in paths}

    def test_check_is_read_only(self):
        before = self.snapshot()
        self.run_script("check")
        self.assertEqual(before, self.snapshot())

    def test_app_preparation_preserves_public_downloads(self):
        before = self.snapshot(PUBLIC)
        self.run_script("app", "90.32.1")
        self.assertEqual(before, self.snapshot(PUBLIC))
        for contents in self.snapshot(APP).values():
            self.assertIn(b'"90.32.1"', contents)
        self.run_script("check")
        again = self.snapshot()
        result = self.run_script("app", "90.32.1")
        self.assertNotIn("Updated", result.stdout)
        self.assertEqual(again, self.snapshot())

    def test_published_mac_links_preserve_build_and_windows(self):
        before = self.snapshot(APP)
        windows_before = next(line for line in (self.root / PUBLIC[0]).read_text().splitlines()
                              if line.startswith("export const windowsVersion"))
        self.run_script("downloads", "--mac", "90.32.2")
        for path in PUBLIC[1:]:
            text = (self.root / path).read_text()
            for arch in ("AppleSilicon", "Intel"):
                self.assertIn(f"/v90.32.2/Any2WebP-90.32.2-Mac-{arch}-Notarized.dmg", text)
        self.assertIn(windows_before, (self.root / PUBLIC[0]).read_text())
        self.assertEqual(before, self.snapshot(APP))
        self.run_script("check")
        again = self.snapshot()
        self.run_script("downloads", "--mac", "90.32.2")
        self.assertEqual(again, self.snapshot())

    def test_windows_preview_preserves_mac_links(self):
        before = self.snapshot((*APP, *PUBLIC[1:]))
        self.run_script("downloads", "--windows", "90.32.3")
        self.assertIn('export const windowsVersion = "90.32.3";', (self.root / PUBLIC[0]).read_text())
        self.assertEqual(before, self.snapshot((*APP, *PUBLIC[1:])))
        self.run_script("check")

    def test_detects_and_repairs_version_drift(self):
        path = self.root / APP[1]
        text = path.read_text()
        path.write_text(text.replace('name = "any2webp"\nversion = "', 'name = "any2webp"\nversion = "90.'))
        before = self.snapshot()
        self.run_script("check", success=False)
        self.assertEqual(before, self.snapshot())
        # A valid but mismatched desktop version can be synchronized explicitly.
        path.write_text(text)
        self.run_script("app", "90.32.4")
        path.write_text(text)
        self.run_script("check", success=False)
        self.run_script("app", "90.32.4")
        self.run_script("check")

    def test_detects_and_repairs_stale_readme(self):
        path = self.root / PUBLIC[1]
        text = path.read_text()
        self.run_script("downloads", "--mac", "90.32.5")
        path.write_text(text)
        self.run_script("check", success=False)
        self.run_script("downloads", "--mac", "90.32.5")
        self.run_script("check")

    def test_invalid_or_ambiguous_inputs_do_not_write_files(self):
        before = self.snapshot()
        for args in (("app", "01.2.3"), ("app", "1.2.3-rc.1"), ("downloads",)):
            self.run_script(*args, success=False)
            self.assertEqual(before, self.snapshot())
        path = self.root / PUBLIC[3]
        path.write_text(path.read_text().replace("-Mac-Intel-Notarized.dmg)", "-Mac-Intel-unexpected.dmg)"))
        before = self.snapshot()
        self.run_script("downloads", "--mac", "90.32.6", success=False)
        self.assertEqual(before, self.snapshot())


if __name__ == "__main__":
    unittest.main()
