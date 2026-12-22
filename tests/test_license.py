"""Check the grant and the brand mark rule in a clone or an extracted copy."""
import hashlib
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]


class LicenseTests(unittest.TestCase):
    def test_mit_license(self):
        # Standard MIT, including the approved holder. Ignore line wrapping.
        text = (ROOT / 'LICENSE').read_text(encoding='ascii')
        digest = hashlib.sha256(' '.join(text.split()).encode('ascii')).hexdigest()
        self.assertEqual(digest, 'e36b2db690a27e4b83bfedd3c50c57e35c4a8c2b0d65ea20645cb20235ea6f79')

    def test_scope(self):
        notice = (ROOT / 'NOTICE.md').read_text(encoding='utf-8')
        block = notice.split('## License\n', 1)[1].split('\n## ', 1)[0]
        grant, _, marks = block.partition('### Brand marks')
        self.assertIn('[MIT License](LICENSE) covers', grant)
        for kind in ('code', 'documentation', 'sample artwork', 'fonts'):
            self.assertIn(kind, grant)
        self.assertNotIn('Excluded from MIT', notice)
        self.assertIn('Swarm Cam and the bee', marks)
        self.assertIn('Use your own name and logo', marks)
        self.assertIn('no permission to imply', marks)

    def test_sample_art_is_disclosed(self):
        notice = (ROOT / 'NOTICE.md').read_text(encoding='utf-8')
        self.assertIn('made with an AI image generator', notice)
