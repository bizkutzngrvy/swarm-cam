"""Hash reviewed paths and produce a deterministic, file-only ZIP with no workspace state."""
import argparse
import hashlib
import re
import subprocess
from pathlib import Path
from zipfile import ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = 'MANIFEST.sha256'
# A fresh manifest is insufficient evidence of a blank workspace.
BLANK = {
    'package/board/agents.js':
        'f046ee73f5fb2145458058c99b544a659a6363557aa28876dd3b7f2595684c48',
    'package/board/pictures/README.md':
        '0a18fc37d6356a98f394d28eba81c18a6b74f3a4725d3000c6ed1c0dbbae5129',
    'package/onair.js':
        '4a2f68e358515fddbf78e796e0aa34669f82fc44456483506b417c46a0954841',
    'package/pictures/README.md':
        '25e6bc4cccbc628372b3e8e5d5d8bd13616f7d91959fdf774590fe03512d5b33',
}


def check_workspace(names):
    for name in names:
        lower = name.lower()
        if (lower.startswith(('package/board/', 'package/pictures/')) or
                lower == 'package/onair.js') and name not in BLANK:
            raise ValueError('Local state is excluded from releases')
    for name, digest in BLANK.items():
        if name not in names or hashlib.sha256(read(name)).hexdigest() != digest:
            raise ValueError('Expected the reviewed empty template: ' + name)



def read(name):
    if (not re.fullmatch(r'[a-zA-Z0-9_./ -]+', name) or name.startswith('/') or
            any(part in ('', '.', '..', '.git', '.scrub', 'node_modules', '__pycache__') or
                part.lower().startswith('.env') for part in name.split('/'))):
        raise ValueError('Invalid release path')
    p = ROOT
    for part in name.split('/'):
        p /= part
        if p.is_symlink():
            raise ValueError('Symlinks are excluded')
    if not p.is_file() or p.stat().st_size > 5 * 1024 * 1024:
        raise ValueError('Missing or oversized file: ' + name)
    return p.read_bytes()


def tracked():
    raw = subprocess.check_output(['git', 'ls-files', '-z'], cwd=ROOT)
    return sorted(p.decode('ascii') for p in raw.split(b'\0') if p and p != MANIFEST.encode())


def listing(names):
    if not names or names != sorted(set(names)) or MANIFEST in names:
        raise ValueError('Expected an ordered set of payload paths')
    check_workspace(names)
    return ''.join(hashlib.sha256(read(n)).hexdigest() + '  ' + n + '\n' for n in names).encode('ascii')


def verified():
    data = read(MANIFEST)
    names = [line.split('  ', 1)[-1] for line in data.decode('ascii').splitlines()]
    current = listing(names)
    if current != data:
        paths = [name for name, a, b in zip(names, data.splitlines(), current.splitlines()) if a != b]
        raise ValueError('Manifest mismatch. Restore the reviewed files: ' + ', '.join(paths[:10]))
    if (ROOT / '.git').exists() and names != tracked():
        raise ValueError('Index paths and manifest differ')
    print('Verified', len(names), 'payload files')
    return names


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['manifest', 'verify', 'zip'])
    parser.add_argument('output', nargs='?', type=Path)
    args = parser.parse_args()
    if args.action == 'manifest':
        if not (ROOT / '.git').exists() or (ROOT / MANIFEST).is_symlink():
            parser.error('Run in a reviewed Git checkout')
        (ROOT / MANIFEST).write_bytes(listing(tracked()))
        return
    names = verified()
    if args.action == 'zip':
        if not args.output or args.output.resolve().is_relative_to(ROOT):
            parser.error('Choose a new path outside the source folder')
        payload = {n: read(n) for n in names}
        payload[MANIFEST] = read(MANIFEST)
        if payload[MANIFEST] != ''.join(hashlib.sha256(payload[n]).hexdigest() + '  ' + n + '\n' for n in names).encode('ascii'):
            raise ValueError('Payload changed')
        with ZipFile(args.output, 'x') as z:
            for n in sorted(payload):
                f = ZipInfo('swarmcam/' + n, (2026, 1, 1, 0, 0, 0))
                f.create_system = 3
                f.external_attr = (0o100755 if n.startswith('scrub/hooks/') or n in ('scrub/scrub.py', 'bin/swarm-cam.mjs') or n.endswith('.command') else 0o100644) << 16
                z.writestr(f, payload[n])
        print(hashlib.sha256(args.output.read_bytes()).hexdigest() + '  ' + args.output.name)


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError) as exc:
        raise SystemExit(str(exc)) from None
