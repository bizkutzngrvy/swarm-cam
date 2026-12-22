"""A build reporter can update one task without taking over the board."""
import contextlib
import functools
import importlib.util
import io
import json
import os
from pathlib import Path
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("hook", ROOT / "tools/hook.py")
hook = importlib.util.module_from_spec(spec)
spec.loader.exec_module(hook)


class HookTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.board = Path(directory.name)
        self.registry = self.board / "agents.js"
        self.registry.write_text('/* user */\nCC.agents(["mine.js"]);\n')
        self.payload = dict(id="dam", project="Breakwater", project_type="Game",
                            stack="Unreal Engine", feature="Ranked play", thread="Lag test",
                            platform="Build runner", model=None, state="working",
                            progress="Comparing two servers")
        self.file = self.board / "hook-dam.js"

    def read(self):
        return json.loads(self.file.read_text().split("CC.thread(", 1)[1].rsplit(");", 1)[0])

    def test_updates_are_idempotent(self):
        hook.report(self.board, self.payload)
        self.assertEqual(self.read()["tool"], "Build runner")
        self.assertIsNone(self.read()["model"])
        self.assertEqual(self.read()["feature"], "Ranked play")
        self.assertEqual(self.read()["title"], "Lag test")
        self.assertIn("seen_at", self.read())
        self.assertEqual(self.read()["state"], "working")
        hook.report(self.board, dict(self.payload, state="asks", question="Ship today?"))
        self.assertEqual(self.read()["question"]["text"], "Ship today?")
        hook.report(self.board, dict(self.payload, state="done", progress="Test passed"))
        self.assertIsNone(self.read()["question"])
        self.assertEqual(self.registry.read_text().count("hook-dam.js"), 1)
        self.assertIn("mine.js", self.registry.read_text())
        self.assertTrue(self.registry.read_text().startswith("/* user */"))

    def test_refuse_untrusted_inputs(self):
        for override in [dict(id="../bad"), dict(state="asks"), dict(progress=12),
                         dict(token="x"), dict(platform="x"*81), dict(thread=""),
                         dict(preview="../test.png"), dict(preview="absent.png"),
                         dict(state="done", question="Resolve?")]:
            with self.subTest(override=override), self.assertRaises(ValueError):
                hook.report(self.board, dict(self.payload, **override))
        self.assertFalse(self.file.exists())
        self.assertNotIn("hook-", self.registry.read_text())

    def test_owner_and_capacity(self):
        self.file.write_text("other writer")
        with self.assertRaises(ValueError):
            hook.report(self.board, self.payload)
        self.assertEqual(self.file.read_text(), "other writer")
        for body in ["CC.agents(bad);", 'CC.agents([]); CC.agents([]);',
                     "CC.agents(" + json.dumps([f"a{i}.js" for i in range(100)]) + ");"]:
            self.registry.write_text(body)
            with self.assertRaises(ValueError):
                hook.report(self.board, dict(self.payload, id="other"))
            self.assertEqual(self.registry.read_text(), body)
            self.assertFalse((self.board / "hook-other.js").exists())

    def test_approved_local_preview_only(self):
        folder = self.board / "pictures"
        folder.mkdir()
        (folder / "scene.webm").write_bytes(b"fixture")
        (folder / "alias.webm").symlink_to(folder / "scene.webm")
        with self.assertRaises(ValueError):
            hook.report(self.board, dict(self.payload, preview="alias.webm"))
        hook.report(self.board, dict(self.payload, preview="scene.webm"))
        self.assertEqual(self.read()["makes"][0]["src"], "board/pictures/scene.webm")
        self.assertEqual(self.read()["makes"][0]["kind"], "video")

    def test_parallel_jobs_keep_every_registration(self):
        if not hook.fcntl:
            self.skipTest("Hook calls take turns on macOS and Linux only")
        real, failures = hook.write, []

        def slow(*args):
            time.sleep(0.01)
            real(*args)

        def job(number):
            try:
                hook.report(self.board, dict(self.payload, id=f"job-{number}"))
            except Exception as error:
                failures.append(error)

        with mock.patch.object(hook, "write", slow):
            jobs = [threading.Thread(target=job, args=(n,)) for n in range(8)]
            for item in jobs:
                item.start()
            for item in jobs:
                item.join()
        self.assertEqual(failures, [])
        for number in range(8):
            self.assertEqual(self.registry.read_text().count(f'"hook-job-{number}.js"'), 1)

    @unittest.skipIf(os.name == "nt", "POSIX permissions")
    def test_other_accounts_can_still_read_the_board(self):
        for mode in (0o644, 0o600):
            self.registry.chmod(mode)
            hook.report(self.board, dict(self.payload, id=f"mode-{mode}"))
            for file in (self.registry, self.board / f"hook-mode-{mode}.js"):
                self.assertEqual(stat.S_IMODE(file.stat().st_mode), mode, file.name)

    def test_failed_write_leaves_the_last_report(self):
        hook.report(self.board, self.payload)
        before = {p.name: p.read_bytes() for p in self.board.iterdir()}
        with mock.patch.object(hook.os, "replace", side_effect=OSError("disk")), self.assertRaises(OSError):
            hook.report(self.board, dict(self.payload, progress="Later"))
        self.assertEqual({p.name: p.read_bytes() for p in self.board.iterdir()}, before)

    def test_registry_written_by_hand(self):
        for body in ['\ufeffCC.agents(["mine.js"]);', 'CC.agents(["mine.js"]); // my list',
                     '// one\n/* two **/\nCC.agents([\n  "mine.js"\n])\n/* three */\n']:
            with self.subTest(body=body):
                self.registry.write_text(body, encoding="utf-8")
                hook.report(self.board, self.payload)
                self.assertRegex(self.registry.read_text(), r'\["mine\.js", "hook-dam\.js"\]')
        self.file.unlink()
        for body in ['/* a */ CC.agents(["mine.js"]); /* b */ CC.agents([]);', 'CC.agents(["mine.js",]);',
                     "/* note */\n" * 400 + "CC.agents(oops);", "//" + " " * 400 + "\nCC.agents(oops);"]:
            with self.subTest(body=body[:40]):
                self.registry.write_text(body)
                with self.assertRaisesRegex(ValueError, "agents.js"):
                    hook.report(self.board, self.payload)
                self.assertEqual(self.registry.read_text(), body)
                self.assertFalse(self.file.exists())

    def test_errors_identify_known_fields_without_echoing_unknown_input(self):
        for override, expected in [(dict(progress="x" * 201), "progress .*200"), (dict(model=""), "model"),
                                   (dict(token="private-value"), "Unsupported report field")]:
            with self.subTest(expected=expected), self.assertRaisesRegex(ValueError, expected) as caught:
                hook.report(self.board, dict(self.payload, **override))
            self.assertNotIn("private-value", str(caught.exception))

    def test_board_reader_shows_whatever_the_hook_accepts(self):
        node = shutil.which("node")
        if not node:
            self.skipTest("node is not installed")
        wave = "\U0001F30A"  # Two units in the browser, one in Python.
        with self.assertRaises(ValueError):
            hook.report(self.board, dict(self.payload, project=wave * 41))
        full = {key: wave * (size // 2) for key, size in hook.LIMITS.items() if key not in ("id", "state", "preview")}
        (self.board / "pictures").mkdir()
        (self.board / "pictures" / "scene.png").write_bytes(b"fixture")
        hook.report(self.board, dict(full, id="d" * 58, state="asks", preview="scene.png"))
        report = (self.board / ("hook-" + "d" * 58 + ".js")).read_text()
        code = """const fs = require("fs"), vm = require("vm"), page = {window: {}};
            vm.runInNewContext(fs.readFileSync(process.argv[1], "utf8"), page);
            const clean = page.window.CCReader.clean.thread;
            vm.runInNewContext(fs.readFileSync(0, "utf8"), {CC: {thread: t => console.log(JSON.stringify([t, clean(t, false)]))}});"""
        shown = subprocess.run([node, "-e", code, str(ROOT / "package/reader/use-reader.js")],
                               input=report, capture_output=True, text=True, encoding="utf-8", timeout=60)
        self.assertEqual(shown.returncode, 0, shown.stderr)
        sent, kept = json.loads(shown.stdout)
        for key in ("id", "project", "project_type", "stack", "feature", "title", "tool", "model", "state", "doing", "seen_at"):
            self.assertEqual(kept[key], sent[key], key)
        self.assertEqual(kept["question"]["text"], sent["question"]["text"])
        self.assertEqual({k: kept["makes"][0][k] for k in sent["makes"][0]}, sent["makes"][0])


class GuideTest(unittest.TestCase):
    """The examples in docs/stack.md run as written against a throwaway workspace."""

    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.space = self.root / "swarmcam"
        self.board = self.space / "package" / "board"
        (self.board / "pictures").mkdir(parents=True)
        (self.space / "tools").mkdir()
        shutil.copyfile(ROOT / "tools/hook.py", self.space / "tools/hook.py")
        (self.board / "agents.js").write_text("CC.agents([]);\n")
        guide = (ROOT / "docs/stack.md").read_text(encoding="utf-8")
        self.event = json.loads(re.search(r"```json\n(.*?)```", guide, re.S)[1])
        self.blocks = re.findall(r"```python\n(.*?)```", guide, re.S)
        self.names = {}
        for block in self.blocks[:2]:
            exec(block, self.names)

    def read(self, name):
        return json.loads((self.board / f"hook-{name}.js").read_text().split("CC.thread(", 1)[1].rsplit(");", 1)[0])

    def step(self, code, run="104", **event):
        shot = self.root / f"{run}.PNG"
        event = dict(id="bake", project="Breakwater", thread="Light bake", **event)
        quiet = functools.partial(subprocess.run, stderr=subprocess.DEVNULL)
        with contextlib.redirect_stderr(io.StringIO()) as said, mock.patch.object(subprocess, "run", quiet):
            result = self.names["run_step"](self.space, event, [sys.executable, "-c", code, str(shot)], shot, run)
        return result, said.getvalue()

    def test_reject_large_and_malformed_inputs_without_writes(self):
        for data in (b"x" * 65537, b"invalid-utf8:" + bytes([255]), b"[" * 2000):
            result = subprocess.run([sys.executable, "-I", str(self.space / "tools/hook.py")],
                                    input=data, capture_output=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertNotIn(b"Traceback", result.stderr)
            self.assertIn(b"Report rejected", result.stderr)
        self.assertEqual((self.board / "agents.js").read_text(), "CC.agents([]);\n")

    def test_event_and_encodings(self):
        self.names["send_result"](self.space, self.event)
        self.assertEqual(self.read("ranked-four-player")["question"]["text"], self.event["question"])
        plain = json.dumps(dict(self.event, id="accents", thread="Caf\u00e9"), ensure_ascii=False).encode("utf-8")
        for data in (plain, b"\xef\xbb\xbf" + plain):
            subprocess.run([sys.executable, "-I", "-B", str(self.space / "tools/hook.py")], input=data, check=True,
                           env=dict(os.environ, LC_ALL="en_US.ISO8859-1"))
            self.assertEqual(self.read("accents")["title"], "Caf\u00e9")

    def test_rejected_event_exits_nonzero(self):
        for data in (b"", b"[]", b"{", b'{"id": "x"}', b"\xff"):
            result = subprocess.run([sys.executable, "-I", "-B", str(self.space / "tools/hook.py")],
                                    input=data, capture_output=True)
            self.assertEqual(result.returncode, 1)
            self.assertTrue(result.stderr.startswith(b"Report rejected."), result.stderr)
        self.assertEqual((self.board / "agents.js").read_text(), "CC.agents([]);\n")

    def test_wrapped_step(self):
        code, _ = self.step("import sys; open(sys.argv[1], 'wb').write(b'fixture')")
        self.assertEqual((code, self.read("bake")["state"]), (0, "done"))
        self.assertEqual(self.read("bake")["makes"][0]["src"], "board/pictures/bake-104.png")
        code, _ = self.step("raise SystemExit(3)", run="105")
        self.assertEqual((code, self.read("bake")["state"]), (3, "stuck"))
        self.assertIn("3", self.read("bake")["doing"])
        self.assertEqual(self.read("bake")["makes"], [], "A failed run must not show an older picture")

    def test_command_that_cannot_start(self):
        with self.assertRaises(OSError):
            self.names["run_step"](self.space, dict(id="bake", project="Breakwater", thread="Light bake"),
                                   [str(self.root / "absent")], self.root / "none.png", "106")
        self.assertEqual(self.read("bake")["state"], "stuck")

    def test_board_trouble_never_changes_the_build_result(self):
        for trouble in (lambda: (self.board / "agents.js").write_text("broken"),
                        lambda: shutil.rmtree(self.board)):
            trouble()
            for expected in (0, 3):
                code, said = self.step(f"raise SystemExit({expected})")
                self.assertEqual(code, expected)
                self.assertIn("Board not updated", said)

    def test_usage_block_sends_a_valid_event(self):
        calls = []
        self.names["run_step"] = lambda *args: calls.append(args) or 0
        with self.assertRaises(SystemExit) as done:
            exec(self.blocks[2], self.names)
        self.assertEqual(done.exception.code, 0)
        _, event, command, shot, run = calls[0]
        hook.report(self.board, dict(event, state="working"))
        self.assertIn(run, command)
        self.assertIn(run, shot.name)
