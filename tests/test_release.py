import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location('release', Path(__file__).resolve().parents[1] / 'tools/release.py')
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)


class ReleaseTests(unittest.TestCase):
    def test_trust_boundary(self):
        for p in ['../example', '.env', '.git/config', '.scrub/denylist.txt', '/etc/hosts', 'a//b']:
            with self.subTest(path=p), self.assertRaises(ValueError):
                release.read(p)

    def test_duplicate_path(self):
        with self.assertRaises(ValueError):
            release.listing(['README.md'] * 2)

    def test_example_in_manifest(self):
        self.assertIn('index.html', release.verified())

    def test_overlay_video_fixture(self):
        name = 'package/sample/pictures/check-clip.mp4'
        self.assertIn(name, release.verified())
        self.assertEqual(release.read(name)[4:8], b'ftyp')

    def test_real_work_cannot_be_approved_by_a_new_manifest(self):
        from unittest.mock import patch
        for name in ['package/board/work.js', 'package/board/pictures/me.png', 'package/pictures/show.jpg']:
            with self.subTest(path=name), self.assertRaisesRegex(ValueError, 'Local state'):
                release.check_workspace(set(release.BLANK) | {name})
        for name in ('package/onair.js', 'package/board/agents.js'):
            original = release.read
            with patch.object(release, 'read', lambda n: b'changed' if n == name else original(n)):
                with self.assertRaisesRegex(ValueError, 'empty template'):
                    release.listing(sorted(release.BLANK))

    def test_two_identical_archives_no_overwrites(self):
        import sys
        import tempfile
        import zipfile
        from unittest.mock import patch

        def build(dest):
            with patch.object(sys, 'argv', ['release.py', 'zip', str(dest)]):
                release.main()

        with tempfile.TemporaryDirectory() as temp:
            a, b = Path(temp) / 'a.zip', Path(temp) / 'b.zip'
            build(a)
            build(b)
            self.assertEqual(a.read_bytes(), b.read_bytes())
            with self.assertRaises(FileExistsError):
                build(a)
            with self.assertRaises(SystemExit):
                build(release.ROOT / 'inside.zip')
            with zipfile.ZipFile(a) as z:
                self.assertIsNone(z.testzip())
                self.assertEqual(set(z.namelist()), {'swarmcam/' + n for n in release.verified() + [release.MANIFEST]})
                self.assertTrue(z.getinfo('swarmcam/scrub/hooks/pre-commit').external_attr >> 16 & 0o111)
                self.assertTrue(z.getinfo('swarmcam/Start Swarm Cam.command').external_attr >> 16 & 0o111)

    def test_changed_or_missing_file_fails_verification(self):
        from unittest.mock import patch
        original = release.read
        for mode in ('missing', 'changed'):
            def read(name):
                if name != 'README.md':
                    return original(name)
                if mode == 'missing':
                    raise ValueError('Missing README.md')
                return b'altered'
            with patch.object(release, 'read', read), self.assertRaisesRegex(ValueError, 'README.md'):
                release.verified()
