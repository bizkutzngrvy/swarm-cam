#!/usr/bin/env python3
"""Checks a commit subject or pull request title against the repo format: type(scope): summary.

python3 rules/commit_format.py <message-file>     (commit-msg hook)
python3 rules/commit_format.py --title "<text>"   (pull request title)
Exit 0 = follows the format, 1 = does not. See CONTRIBUTING.md.
"""
import re
import sys

TYPES = ('feat', 'fix', 'docs', 'test', 'refactor', 'build', 'ci', 'chore')
LIMIT = 72
SUBJECT = re.compile(r'^(%s)(\([a-z0-9][a-z0-9-]*\))?!?: \S' % '|'.join(TYPES))
EXEMPT = re.compile(r'^(Merge |Revert "|fixup! |squash! )')


def problem(subject, *, title=False):
    """None when the subject is fine, otherwise one sentence saying what to change."""
    subject = subject.rstrip()
    if title and ("\n" in subject or "\r" in subject):
        return "use one line"
    if not title and EXEMPT.match(subject):
        return None
    if not SUBJECT.match(subject):
        return 'start with type(scope): summary, where type is one of ' + ', '.join(TYPES)
    if len(subject) > LIMIT:
        return f'keep the first line to {LIMIT} characters (this one is {len(subject)})'
    if subject.endswith('.'):
        return 'drop the full stop at the end of the first line'
    return None


def first_line(text):
    for line in text.splitlines():
        if line.strip() and not line.startswith('#'):
            return line
    return ''


def main(argv):
    if len(argv) == 3 and argv[1] == '--title':
        subject = argv[2]
    elif len(argv) == 2:
        with open(argv[1], encoding='utf-8') as f:
            subject = first_line(f.read())
    else:
        print(__doc__)
        return 2
    why = problem(subject, title=len(argv) == 3)
    if why:
        print(f'commit format: {why}\n  example: fix(scrub): skip binary files in the history scan')
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
