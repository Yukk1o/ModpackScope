"""Run the same script used by Actions from a separate pack checkout."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


class ActionTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.work = Path(tmp.name)
        shutil.copytree(ROOT / "examples/minimal", self.work / "my pack")
        self.env = {k: v for k, v in os.environ.items()
                    if not k.startswith(("RECIPE_CI_", "SCOPE_", "GITHUB_", "PYTHONPATH"))}
        self.env.update(GITHUB_WORKSPACE=str(self.work), GITHUB_OUTPUT=str(self.work / "output"),
                        GITHUB_STEP_SUMMARY=str(self.work / "summary.md"),
                        SCOPE_PROFILE="my pack/profile.json", SCOPE_OUT="new reports", PYTHONUTF8="1")

    def launch(self, **env):
        return subprocess.run([sys.executable, "-I", ROOT / "scripts/action.py"],
                              cwd=self.work, env={**self.env, **env}, capture_output=True,
                              encoding="utf8", timeout=40)

    def test_real_consumer_with_spaces(self):
        result = self.launch()
        self.assertEqual(result.returncode, 0, result.stderr)
        outputs = dict(line.split("=", 1) for line in (self.work / "output").read_text("utf8").splitlines())
        self.assertEqual(outputs["exit-code"], "0")
        self.assertFalse(json.loads(Path(outputs["gate"]).read_text("utf8"))["blocked"])
        self.assertTrue(Path(outputs["report"]).is_file())
        result = self.launch()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("empty output", result.stderr)

    def test_no_implicit_runtime_or_unsafe_upload(self):
        for args in ({"SCOPE_STAGE": "runtime", "MINECRAFT_EULA": "true"},
                     {"SCOPE_STAGE": "runtime", "SCOPE_EULA": "true", "GITHUB_EVENT_NAME": "pull_request"},
                     {"SCOPE_STAGE": "runtime", "SCOPE_EULA": "true", "GITHUB_EVENT_NAME": "pull_request_target"},
                     {"SCOPE_MODE": "incremental"}, {"SCOPE_OUT": "../outside"}, {"SCOPE_OUT": "."},
                     {"SCOPE_PROFILE": ""}, {"SCOPE_OUT": "out/**"}, {"SCOPE_OUT": "line\ninject=1"}):
            with self.subTest(args=args):
                self.assertNotEqual(self.launch(**args).returncode, 0)
        self.assertFalse((self.work / "new reports").exists())
        self.assertNotIn("folder=", (self.work / "output").read_text("utf8"))

    def test_exploration_reports_a_cycle_without_a_gate(self):
        page = self.work / "report"
        args = [sys.executable, ROOT / "modpackscope.py"]
        result = subprocess.run([*args, "analyze", "--profile", ROOT / "examples/failing.json", "--out", page],
                                cwd=self.work, env=self.env, capture_output=True, encoding="utf8", timeout=30)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertFalse((page / "gate.json").exists())
        report = json.loads(subprocess.check_output([*args, "query", "summary", "--out", page / "index.html"],
                                                   cwd=self.work, env=self.env, timeout=20))
        self.assertEqual(report["result"]["recipes"], 2)
        self.assertIn("world", report["snapshot"]["notScanned"])
        self.assertTrue(report["warnings"])
