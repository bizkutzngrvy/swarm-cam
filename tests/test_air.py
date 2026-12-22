"""Exercise the public text contract with synthetic reports, without a browser."""
from pathlib import Path
import shutil
import subprocess
import unittest


class AudienceCopy(unittest.TestCase):
    @unittest.skipUnless(shutil.which('node'), 'Node.js is required')
    def test_frozen_words(self):
        subprocess.run(['node', str(Path(__file__).with_name('air-copy.cjs'))], check=True)

    @unittest.skipUnless(shutil.which('node'), 'Node.js is required')
    def test_audience_failures(self):
        subprocess.run(['node', '--test', str(Path(__file__).parent / 'node/audience.mjs')], check=True)
