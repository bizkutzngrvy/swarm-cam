"""Every start line names the version in package.json. npm keeps starting an old copy from an address that never changes."""
import json
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1]


class StartLine(unittest.TestCase):
    def test_version_matches(self):
        version = json.loads((ROOT / 'package.json').read_text(encoding='utf-8'))['version']
        seen = 0
        for path in [ROOT / 'README.md', *(ROOT / 'docs').rglob('*.md'), *(ROOT / '.github').rglob('*.yml')]:
            text = path.read_text(encoding='utf-8')
            self.assertNotIn('releases/latest/download', text, path.name)
            for found in re.findall(r'releases/download/v([^/]+)/swarm-cam\.tgz', text):
                self.assertEqual(found, version, path.name)
                seen += 1
        self.assertGreater(seen, 4)
