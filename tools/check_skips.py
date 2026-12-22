"""Fail when a full reference run silently loses coverage."""
from pathlib import Path
import re
import sys

EXPECTED = {
    'popout with only the rooms and queue pieces': 2,
    'overlay with only the pictures piece': 4,
    'overlay with only the pictures piece, reduced motion': 4,
    'popout with a look saved in another form (v1:grape)': 2,
    'popout with a look saved as its list index (3)': 2,
}


def check(log):
    skips = {}
    for name, count in re.findall(r'^ok +correct (.+): \d+ passed, 0 failed, (\d+) skipped,', log, re.M):
        if int(count):
            skips[name] = int(count)
    if skips != EXPECTED or not log.strip().endswith('all good') or 'FAIL ' in log:
        raise ValueError('Incomplete run or changed skips. Review the browser log.')
    print('Only the 14 expected skips in five partial or alternate fixtures.')


if __name__ == '__main__':
    check(Path(sys.argv[1]).read_text(encoding='utf-8'))
