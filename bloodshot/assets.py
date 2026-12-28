"""Lay out the pictures and the bee the way the films ask for them. Python 3.9 or newer, nothing else needed.

usage: python3 -I bloodshot/assets.py OUTDIR      writes OUTDIR/frontpage and OUTDIR/departures

pictures.txt says which repository picture each film uses. The files in bee/ hold the bee as readable numbers,
so the repository's privacy scan can read every byte of it; here it becomes the .glb parts Bloodshot loads.
"""
from array import array
import json
from pathlib import Path
import shutil
import struct
import sys

HERE = Path(__file__).resolve().parent
PICTURES = HERE.parent / 'package' / 'sample' / 'pictures'


def glb(name, points, normals, triangles):
    floats = lambda values, unit: array('f', [v / unit for v in values])
    p, n, i = floats(points, 1e4), floats(normals, 1e2), array('I', triangles)
    if sys.byteorder == 'big':
        for a in (p, n, i):
            a.byteswap()
    parts = [p.tobytes(), n.tobytes(), i.tobytes()]
    starts = [0, len(parts[0]), len(parts[0]) + len(parts[1])]
    group, material = name.split('__')
    spec = {
        'asset': {'version': '2.0'}, 'buffers': [{'byteLength': sum(map(len, parts))}],
        'bufferViews': [{'buffer': 0, 'byteOffset': s, 'byteLength': len(b)} for s, b in zip(starts, parts)],
        'accessors': [
            {'bufferView': 0, 'componentType': 5126, 'count': len(points) // 3, 'type': 'VEC3',
             'min': [min(points[k::3]) / 1e4 for k in range(3)], 'max': [max(points[k::3]) / 1e4 for k in range(3)]},
            {'bufferView': 1, 'componentType': 5126, 'count': len(points) // 3, 'type': 'VEC3'},
            {'bufferView': 2, 'componentType': 5125, 'count': len(triangles), 'type': 'SCALAR'}],
        'materials': [{'name': material}],
        'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1}, 'indices': 2, 'material': 0}]}],
        'nodes': [{'name': group, 'mesh': 0}], 'scenes': [{'nodes': [0]}], 'scene': 0}
    text = json.dumps(spec).encode()
    text += b' ' * (-len(text) % 4)
    data = b''.join(parts)
    return (struct.pack('<III', 0x46546C67, 2, 28 + len(text) + len(data)) + struct.pack('<II', len(text), 0x4E4F534A)
            + text + struct.pack('<II', len(data), 0x004E4942) + data)


def main(out):
    lines = [x for part in sorted((HERE / 'bee').glob('*.txt'))
             for x in part.read_text(encoding='ascii').splitlines() if not x.startswith('#')]
    for film in ('frontpage', 'departures'):
        (out / film / 'bee').mkdir(parents=True, exist_ok=True)
    for k in range(0, len(lines), 4):
        name = lines[k][len('part '):]
        data = glb(name, *([int(v) for v in row.split(',')] for row in lines[k + 1:k + 4]))
        for film in ('frontpage', 'departures'):
            (out / film / 'bee' / f'{name}.glb').write_bytes(data)
    for row in (HERE / 'pictures.txt').read_text(encoding='ascii').splitlines():
        if not row.startswith('#'):
            film, name, source = row.split()
            shutil.copyfile(PICTURES / source, out / film / name)
    shutil.copyfile(HERE / 'builds.txt', out / 'frontpage' / 'builds.txt')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(Path(sys.argv[1]).resolve())
