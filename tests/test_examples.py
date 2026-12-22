import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]


class ExampleTests(unittest.TestCase):
    def test_lantern_keepers_is_a_film_series(self):
        data = json.loads((ROOT / 'package/sample/feed.json').read_text(encoding='utf-8'))
        series = [t for t in data['threads'] if t['project'] == 'The Lantern Keepers']
        self.assertEqual(len(series), 4)
        for t in series:
            self.assertEqual(t['project_type'], 'AI film series')
            self.assertNotIn('Unity', t['stack'])
            self.assertNotIn('Cutscene', t['title'])

    def test_monitor_rule_in_both_build_guides(self):
        for guide in ('CONTRACT.md', 'prompts/02-popout.md'):
            text = (ROOT / 'package' / guide).read_text(encoding='utf-8')
            self.assertIn('data-monitor-thread', text, guide)
            self.assertIn('Exclude threads without a usable picture before comparing report ages.', text, guide)
