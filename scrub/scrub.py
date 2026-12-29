#!/usr/bin/env python3
"""Scrub gate: fails if any tracked or new file contains a denied term.

Denied terms come from a file you keep OUT of the repo:
  .scrub/denylist.txt   one term per line (clients, employer, colleagues, your own name, private paths);
                        `term => placeholder` sets the suggested replacement (default [private])
The gate also always blocks email addresses (except GitHub no-reply), phone numbers, LinkedIn profile links,
absolute home paths, and tracked files that .gitignore excludes (force-added workspace content).
Exit 0 = clean, 1 = hits found, 2 = cannot scan (no denylist, or a git error in --history); fails closed.

Usage: python3 scrub/scrub.py [paths...]   (default: every file git tracks or would add)
       python3 scrub/scrub.py --history     (publish gate: all commits, diffs and metadata)
       python3 scrub/scrub.py --history origin/main..HEAD   (merge gate: that range only)
       python3 scrub/scrub.py --identity    (the name and email the next commit will use)
       python3 scrub/scrub.py --staged      (commit gate: the staged blobs from the index, not the working files)
       python3 scrub/scrub.py --clean-media <files>   (strips hidden data from pictures and clips, in place)
--history also fails when a scanned commit adds a path that .gitignore excludes.
README media: only hero.webp, hero.png, wall.png, needs-you.png, stream-desk.png and social.png in media/. The animation is export-only.
Parts of the app's own look: only still .webp pictures of 5 MB or less, directly in package/hall/.
Other pictures and clips: only .jpg .jpeg .png .webm .mp4 of 5 MB or less, directly in package/sample/pictures/. The
path, --staged and --history gates read them and fail on EXIF, GPS, XMP, IPTC, comments, PNG text or time chunks,
video tags beyond a short technical list, chapters, or a rule hit in the raw bytes. Video needs ffprobe (part of
ffmpeg); without it video fails closed. Every other binary fails, wherever it is. The gates never change a file;
only --clean-media does.
"""
import codecs
import json
import os
import re
import shlex
import shutil
import subprocess
import sys
import tempfile
import urllib.parse
import zlib
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parents[1]
DENY = ROOT / '.scrub' / 'denylist.txt'
ALWAYS = [
    ('email address', re.compile(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}')),
    ('phone number', re.compile(
        r'(?<![\w.])(?:\+\d{1,3}[\s.-]?)?(?:\(\d{3}\)[\s.-]?\d{3}[\s.-]?\d{4}|\d{3}[\s.-]\d{3}[\s.-]\d{4})(?!\w|\.\d)'
        r'|(?<![\w.])\+\d{1,3}(?:[\s.-]\d{2,4}){2,4}(?!\w|\.\d)'
        r'|(?<![\w.])\+\d{10,15}(?!\w|\.\d)'
        r'|(?i:\b(?:phone|tel|cell|mobile|call|text|fax|ph|whatsapp)\b)[^\d\n]{0,10}(?P<num>(?<!\d)\d{10}(?!\d))')),
    ('LinkedIn profile link', re.compile(r'linkedin\.com/in/[A-Za-z0-9_%-]+', re.I)),
    ('absolute home path', re.compile(r'/Users/[A-Za-z0-9._-]+|/home/[A-Za-z0-9._-]+|[A-Za-z]:\\Users\\[^\\\s]+')),
]
# Placeholder text for each always-on rule.
PLACEHOLDER = {'email address': '[email]', 'phone number': '[phone]',
               'LinkedIn profile link': '[profile link]', 'absolute home path': '~'}
# Always-on email rule only: GitHub no-reply addresses pass.
EMAIL_OK = re.compile(r'(@users\.noreply\.github\.com|^noreply@github\.com)$')  # GitHub no-reply addresses
# Binary by name: allowed pictures and clips are read and checked, every other one is refused.
BINARY_SUFFIX = {'.png', '.jpg', '.jpeg', '.gif', '.mp3', '.mp4', '.wav', '.bundle', '.zip', '.pdf', '.webm',
                 '.webp', '.heic', '.avif', '.tif', '.tiff', '.bmp', '.mov', '.m4v', '.m4a', '.ogg'}
MEDIA_DIR = 'package/sample/pictures'
LOOK_DIR = 'package/hall'  # the app's own drawn parts: still .webp only, nothing below it
README_MEDIA = {'media/hero.webp', 'media/hero.png', 'media/social.png', 'media/wall.png',
                'media/needs-you.png', 'media/stream-desk.png'}
MEDIA_TYPES = {'.jpg': 'jpeg', '.jpeg': 'jpeg', '.png': 'png', '.webm': 'webm', '.mp4': 'mp4'}
MEDIA_LIMIT = 5 * 1024 * 1024  # bytes; the pull request check refuses any file over this size too
PLACE_HINT = f'only .jpg .jpeg .png .webm .mp4 files of 5 MB or less, directly in {MEDIA_DIR}/, or still .webp in {LOOK_DIR}/'
FIX = {'clean': 'run python3 scrub/scrub.py --clean-media {name}',
       'raw': 'run python3 scrub/scrub.py --clean-media {name}; if it still fails, the match is in the picture '
              'data itself: export the file again',
       'export': 'export the file again from an image or video program',
       'size': 'make it 5 MB or less',
       'tool': 'install ffmpeg (it brings ffprobe), then run the gate again'}


def denied():
    """(regex, placeholder) per denylist line; `term => placeholder` sets the placeholder."""
    if not DENY.exists():
        print(f'scrub: no denylist at {DENY.relative_to(ROOT)}; refusing to pass (fails closed)')
        sys.exit(2)
    out = []
    for line in DENY.read_text().splitlines():
        t, _, alias = line.partition('=>')
        t, alias = t.strip(), alias.strip() or '[private]'
        if not t or t.startswith('#'):
            continue
        words = re.split(r'[-_.\s]+', t)
        pattern = r'(?<![A-Za-z0-9])' + r'[-_.+\s]?'.join(map(re.escape, words)) + r'(?:es|s)?(?![A-Za-z0-9])'
        out.append((re.compile(pattern, re.I), alias))
    return out


def terms():
    return [('denied term', rx) for rx, _ in denied()]


def email_ok(match):
    return bool(EMAIL_OK.search(match.group(0)))


def line_hits(rules, line):
    """Labels of the rules that hit one line; GitHub no-reply addresses never count as emails."""
    out = []
    plain = line.replace('\0', '')  # UTF-16 text past the first 8000 bytes decodes with NULs between letters
    forms = {line, plain, urllib.parse.unquote(plain), urllib.parse.unquote_plus(plain)}
    for label, rx in rules:
        for text in forms:  # the line as written and its URL-decoded forms (%20 and + as a space)
            found = rx.finditer(text)
            if label == 'email address':
                found = (m for m in found if not email_ok(m))
            if any(True for _ in found):
                out.append(label)
                break
    return out


def force_added():
    """Tracked files that .gitignore excludes: workspace content someone added with git add -f."""
    out = subprocess.run(['git', 'ls-files', '-z', '--cached', '--ignored', '--exclude-standard'],
                         cwd=ROOT, capture_output=True, check=True).stdout
    return [p.decode('utf-8', errors='replace') for p in out.split(b'\0') if p]


def identity(rules):
    """The author and committer the next commit will use: no-reply email, no denied name."""
    bad = 0
    for var in ('GIT_AUTHOR_IDENT', 'GIT_COMMITTER_IDENT'):
        r = subprocess.run(['git', 'var', var], cwd=ROOT, capture_output=True, text=True)
        m = re.match(r'(.*) <(.*)> \d+ [+-]\d{4}$', r.stdout.strip())
        if r.returncode != 0 or not m:
            print(f'scrub --identity: cannot read {var}; refusing to pass (fails closed)')
            return 2
        name, email = m.groups()
        if not EMAIL_OK.search(email):
            bad += 1
            print(f'{var}: email is not a GitHub no-reply address')
        for what, text in (('name', name), ('email', email)):
            if line_hits([r for r in rules if r[0] == 'denied term'], text):
                bad += 1
                print(f'{var}: {what} matches a denied term')
    if bad:
        print('Set a neutral identity in this repo: git config user.name <handle>; '
              'git config user.email <id>+<handle>@users.noreply.github.com')
        return 1
    print('scrub --identity: clean')
    return 0


def files(args):
    if args:
        return [Path(os.path.abspath(a)) for a in args]  # abspath, not resolve: never follow a symlink
    out = subprocess.run(['git', 'ls-files', '-z', '--cached', '--others', '--exclude-standard'],
                         cwd=ROOT, capture_output=True, check=True).stdout
    return [ROOT / p.decode('utf-8', errors='replace') for p in out.split(b'\0') if p]


def decode(data):
    """(text, is_utf8). A UTF-16 or UTF-32 BOM decodes with that encoding (is_utf8 False). Other text with a NUL
    in the first 8000 bytes is unscannable: (None, False). Non UTF-8 text decodes as latin-1 so a denied term
    next to a cp1252 byte still hits."""
    for bom, enc in ((codecs.BOM_UTF32_LE, 'utf-32'), (codecs.BOM_UTF32_BE, 'utf-32'),
                     (codecs.BOM_UTF16_LE, 'utf-16'), (codecs.BOM_UTF16_BE, 'utf-16')):
        if data.startswith(bom):
            return data.decode(enc, errors='replace'), False
    if b'\0' in data[:8000]:
        return None, False
    try:
        return data.decode('utf-8'), True
    except UnicodeDecodeError:
        return data.decode('latin-1'), False


# ---- Pictures and clips -------------------------------------------------------------------------------------------

class CleanError(Exception):
    """--clean-media cannot run at all (ffmpeg missing); nothing was changed."""


TERM_HEAD, TERM_TAIL = r'(?<![A-Za-z0-9])', r'(?:es|s)?(?![A-Za-z0-9])'  # the frame denied() puts round each term


def media_rules(rules):
    """The rules for raw media bytes: the denied terms joined into one pattern (same hits, several times faster)."""
    terms = [rx for label, rx in rules if label == 'denied term']
    rest = [(label, rx) for label, rx in rules if label != 'denied term']
    if terms and all(rx.pattern.startswith(TERM_HEAD) and rx.pattern.endswith(TERM_TAIL) and rx.flags & re.I
                     for rx in terms):
        inner = '|'.join(rx.pattern[len(TERM_HEAD):-len(TERM_TAIL)] for rx in terms)
        terms = [re.compile(TERM_HEAD + '(?:' + inner + ')' + TERM_TAIL, re.I)]
    return [('denied term', rx) for rx in terms] + rest


def tool(name):
    """Full path of ffmpeg or ffprobe: PATH first, then the Homebrew folders (Git hooks often run with a short PATH)."""
    found = shutil.which(name)
    if found:
        return found
    for folder in ('/opt/homebrew/bin', '/usr/local/bin'):
        p = os.path.join(folder, name)
        if os.path.isfile(p) and os.access(p, os.X_OK):
            return p
    return None


def media_place(rel):
    """Why this repo path may not hold a binary file, or None when it may hold a picture or clip."""
    p = PurePosixPath(rel)
    if rel in README_MEDIA:
        return None
    if p.suffix == '.webp' and str(p.parent) == LOOK_DIR:
        return None
    if p.suffix.lower() not in MEDIA_TYPES:
        return f'binary file type {p.suffix.lower()} is not allowed (fails closed)'
    if str(p.parent) != MEDIA_DIR:
        return f'picture or clip outside {MEDIA_DIR}/ (fails closed)'
    return None


def raw_problems(data, mrules):
    """Rules that hit the raw bytes read as latin-1 (one character per byte, so a position is a byte offset), then
    the same bytes with NULs dropped (UTF-16 text)."""
    text = data.decode('latin-1')
    forms = [(text, 'at byte {}')]
    if '\0' in text:
        forms.append((text.replace('\0', ''), 'once NUL bytes are dropped (UTF-16 text)'))
    out = []
    for label, rx in mrules:
        for form, where in forms:
            m = next((m for m in rx.finditer(form) if not (label == 'email address' and email_ok(m))), None)
            if m:
                out.append((f'raw bytes hit the {label} rule ' + where.format(m.start()), 'raw'))
                break
    return out


# JPEG: markers that carry only picture data. APP0 and APP14 stay only in their fixed, number-only forms.
JPEG_KEEP = (set(range(0xC0, 0xD0)) - {0xC8}) | {0xDA, 0xDB, 0xDC, 0xDD}  # SOFn, DHT, DAC, SOS, DQT, DNL, DRI
JPEG_NAME = {0xE1: 'APP1 (EXIF, GPS or XMP)', 0xE2: 'APP2 (color profile or extra pictures)', 0xED: 'APP13 (IPTC)',
             0xE0: 'APP0 (not plain JFIF: a thumbnail or other data)', 0xEE: 'APP14 (not the plain Adobe color flags)',
             0xFE: 'COM (comment)'}


def jpeg_fixed(marker, body):
    """True for the two APP segments that hold only fixed numbers: JFIF with no thumbnail, Adobe color flags."""
    return ((marker == 0xE0 and len(body) == 14 and body[:5] == b'JFIF\0' and body[12:] == b'\0\0')
            or (marker == 0xEE and len(body) == 12 and body[:5] == b'Adobe'))


def jpeg_parts(data):
    """([(marker, raw bytes, segment body)], bytes after EOI). A scan part holds its entropy-coded data, up to the
    next marker that is not a stuffed 0xFF00 or a restart marker. ValueError when the bytes are not one JPEG."""
    if data[:2] != b'\xff\xd8':
        raise ValueError('no JPEG start marker')
    parts, i, n = [(0xD8, data[:2], b'')], 2, len(data)
    while True:
        if i >= n or data[i] != 0xFF:
            raise ValueError(f'no marker at byte {i}')
        j = i
        while j < n and data[j] == 0xFF:  # fill bytes
            j += 1
        if j >= n:
            raise ValueError('cut off')
        m = data[j]
        j += 1
        if m == 0xD9:
            parts.append((m, data[i:j], b''))
            return parts, data[j:]
        if m in (0x00, 0x01, 0xD8) or 0xD0 <= m <= 0xD7:
            raise ValueError(f'marker 0x{m:02X} out of place at byte {i}')
        if j + 2 > n:
            raise ValueError('cut off')
        end = j + int.from_bytes(data[j:j + 2], 'big')
        if end < j + 2 or end > n:
            raise ValueError(f'bad segment length at byte {i}')
        body = data[j + 2:end]
        if m == 0xDA:
            k = end
            while True:
                k = data.find(b'\xff', k)
                if k < 0 or k + 1 >= n:
                    raise ValueError('scan data has no end')
                if data[k + 1] == 0x00 or 0xD0 <= data[k + 1] <= 0xD7:
                    k += 2
                elif data[k + 1] == 0xFF:
                    k += 1
                else:
                    break
            end = k
        parts.append((m, data[i:end], body))
        i = end


def exif_turned(body):
    """True when an APP1 EXIF block turns the picture: orientation tag 0x0112 in the first IFD is not 1."""
    t = body[6:] if body[:6] == b'Exif\0\0' else b''
    order = {b'II': 'little', b'MM': 'big'}.get(t[:2])
    if not order or len(t) < 8:
        return False
    off = int.from_bytes(t[4:8], order)
    count = int.from_bytes(t[off:off + 2], order) if off + 2 <= len(t) else 0
    for e in range(off + 2, off + 2 + 12 * count, 12):
        if e + 12 <= len(t) and int.from_bytes(t[e:e + 2], order) == 0x0112:
            return int.from_bytes(t[e + 8:e + 10], order) not in (0, 1)
    return False


def jpeg_problems(data):
    try:
        parts, rest = jpeg_parts(data)
    except ValueError as e:
        return [(f'does not read as a JPEG ({e})', 'export')]
    out = []
    for m, _raw, body in parts:
        if m in (0xD8, 0xD9) or m in JPEG_KEEP or jpeg_fixed(m, body):
            continue
        if 0xE0 <= m <= 0xEF or m == 0xFE:
            out.append((f'metadata left: {JPEG_NAME.get(m, f"APP{m - 0xE0}")}', 'clean'))
        else:
            out.append((f'unknown JPEG marker 0x{m:02X} (fails closed)', 'export'))
    marks = {m for m, _, _ in parts}
    if 0xDA not in marks or not marks & (set(range(0xC0, 0xD0)) - {0xC4, 0xC8, 0xCC}):
        out.append(('no picture data (no frame or scan)', 'export'))
    if rest:
        out.append((f'{len(rest)} byte(s) hidden after the end of the picture', 'clean'))
    return sorted(set(out))


def jpeg_clean(data):
    """(cleaned bytes, notes): every APPn and COM segment dropped except the fixed JFIF and Adobe forms, and any
    bytes after EOI dropped. The picture data is copied as it is."""
    parts, _rest = jpeg_parts(data)
    out, notes = [], set()
    for m, raw, body in parts:
        if m in (0xD8, 0xD9) or m in JPEG_KEEP or jpeg_fixed(m, body):
            out.append(raw)
        elif 0xE0 <= m <= 0xEF or m == 0xFE:
            if m == 0xE1 and exif_turned(body):
                notes.add('EXIF turned this picture; it now shows unturned: rotate it in an image program and export')
            if m == 0xE2 and body.startswith(b'ICC_PROFILE\0'):
                notes.add('dropped its color profile; colors may shift a little')
        else:
            raise ValueError(f'unknown JPEG marker 0x{m:02X}; export the picture again')
    return b''.join(out), sorted(notes)


# PNG: chunks that carry only picture data, with their fixed sizes (None: any size).
PNG_SIG = b'\x89PNG\r\n\x1a\n'
PNG_KEEP = {b'IHDR': 13, b'PLTE': None, b'tRNS': None, b'IDAT': None, b'IEND': 0, b'gAMA': 4, b'sRGB': 1,
            b'cHRM': 32}
PNG_NAME = {b'tEXt': 'text chunk tEXt', b'zTXt': 'text chunk zTXt', b'iTXt': 'text chunk iTXt',
            b'eXIf': 'EXIF chunk eXIf', b'tIME': 'time chunk tIME', b'iCCP': 'color profile chunk iCCP (has a name)'}


def png_chunks(data):
    """([(type, body)], bytes after IEND); every checksum checked. ValueError when the bytes are not one PNG."""
    if not data.startswith(PNG_SIG):
        raise ValueError('no PNG signature')
    i, n, out = 8, len(data), []
    while i + 12 <= n:
        length, typ = int.from_bytes(data[i:i + 4], 'big'), data[i + 4:i + 8]
        end = i + 12 + length
        if length > 0x7FFFFFFF or end > n:
            raise ValueError(f'cut off chunk at byte {i}')
        if not (typ.isascii() and typ.isalpha()):
            raise ValueError(f'bad chunk name at byte {i}')
        if zlib.crc32(data[i + 4:end - 4]) != int.from_bytes(data[end - 4:end], 'big'):
            raise ValueError(f'bad checksum at byte {i}')
        out.append((typ, data[i + 8:end - 4]))
        i = end
        if typ == b'IEND':
            return out, data[i:]
    raise ValueError('no IEND chunk')


def png_problems(data):
    try:
        chunks, rest = png_chunks(data)
    except ValueError as e:
        return [(f'does not read as a PNG ({e})', 'export')]
    out = []
    if chunks[0][0] != b'IHDR' or b'IDAT' not in {t for t, _ in chunks}:
        out.append(('no PNG header or picture data', 'export'))
    for typ, body in chunks:
        if typ not in PNG_KEEP:
            out.append((f'metadata left: {PNG_NAME.get(typ, "chunk " + typ.decode())}', 'clean'))
        elif PNG_KEEP[typ] is not None and len(body) != PNG_KEEP[typ]:
            out.append((f'chunk {typ.decode()} has the wrong size', 'export'))
    if rest:
        out.append((f'{len(rest)} byte(s) hidden after the end of the picture', 'clean'))
    return sorted(set(out))


def png_clean(data):
    """(cleaned bytes, notes): only the PNG_KEEP chunks stay, copied as they are; bytes after IEND dropped."""
    chunks, _rest = png_chunks(data)
    out, notes = [PNG_SIG], set()
    for typ, body in chunks:
        size = PNG_KEEP.get(typ, -1)
        if size == -1 or (size is not None and len(body) != size):
            if not typ[0] & 0x20:  # a critical chunk cannot be dropped
                raise ValueError(f'critical chunk {typ.decode()} cannot be kept or dropped; export the picture again')
            if typ == b'acTL':
                notes.add('dropped the animation; only the first picture stays')
            if typ == b'iCCP':
                notes.add('dropped its color profile; colors may shift a little')
            continue
        out.append(len(body).to_bytes(4, 'big') + typ + body + zlib.crc32(typ + body).to_bytes(4, 'big'))
    return b''.join(out), sorted(notes)


def mp4_boxes(data, start, end):
    """[(type, body start, box end)] for the boxes between start and end. ValueError when sizes do not add up."""
    out, i = [], start
    while i < end:
        if i + 8 > end:
            raise ValueError(f'cut off box at byte {i}')
        size, typ, head = int.from_bytes(data[i:i + 4], 'big'), data[i + 4:i + 8], 8
        if size == 1:
            if i + 16 > end:
                raise ValueError(f'cut off box at byte {i}')
            size, head = int.from_bytes(data[i + 8:i + 16], 'big'), 16
        elif size == 0:
            size = end - i
        if size < head or i + size > end:
            raise ValueError(f'bad box size at byte {i}')
        out.append((typ, i + head, i + size))
        i += size
    return out


# mp4: the boxes allowed in each place; nothing else may appear there. stbl (sample tables) is not opened.
MP4_KIDS = {b'': {b'ftyp', b'moov', b'mdat', b'free', b'skip'}, b'moov': {b'mvhd', b'trak', b'udta', b'iods'},
            b'trak': {b'tkhd', b'edts', b'mdia'}, b'mdia': {b'mdhd', b'hdlr', b'minf'},
            b'minf': {b'vmhd', b'smhd', b'dinf', b'stbl', b'hdlr'}}


HDLR_NAMES = {b'', b'VideoHandler', b'SoundHandler'}  # the names ffmpeg writes; a handler name is free text


def box_name(typ):
    return typ.decode('ascii', 'backslashreplace')


def hdlr_named(data, s, e):
    """True when a hdlr box carries a name other than ffmpeg's own (version, type and reserved fields come first)."""
    return data[s + 24:e].strip(b'\0') not in HDLR_NAMES


def mp4_problems(data):
    out = set()

    def walk(parent, start, end):
        for typ, s, e in mp4_boxes(data, start, end):
            where = box_name(parent) or 'the file'
            if typ not in MP4_KIDS[parent]:
                out.add((f'metadata or unknown box {box_name(typ)} in {where}', 'clean'))
            elif typ in (b'free', b'skip') and data[s:e].strip(b'\0'):
                out.add((f'{box_name(typ)} box holds leftover data', 'clean'))
            elif typ == b'hdlr' and hdlr_named(data, s, e):
                out.add((f'handler name left in {where}/hdlr', 'clean'))
            elif typ == b'udta':  # only the empty tag list ffmpeg writes: meta > hdlr + ilst with nothing in it
                for t2, s2, e2 in mp4_boxes(data, s, e):
                    if t2 != b'meta':
                        out.add((f'metadata box {box_name(t2)} in udta', 'clean'))
                        continue
                    for t3, s3, e3 in mp4_boxes(data, s2 + 4, e2):
                        if t3 not in (b'hdlr', b'ilst') or (t3 == b'ilst' and e3 > s3) or \
                                (t3 == b'hdlr' and hdlr_named(data, s3, e3)):
                            out.add((f'metadata left in udta/meta/{box_name(t3)}', 'clean'))
            elif typ in MP4_KIDS:
                walk(typ, s, e)

    try:
        top = mp4_boxes(data, 0, len(data))
        if not top or top[0][0] != b'ftyp' or [t for t, _, _ in top].count(b'moov') != 1:
            raise ValueError('needs an ftyp box first and exactly one moov box')
        walk(b'', 0, len(data))
    except ValueError as e:
        return [(f'does not read as an mp4 ({e})', 'export')]
    return sorted(out)


def ebml_items(data, start, end):
    """[(element id, body start, body end)] between start and end. ValueError on a bad or unknown size."""
    out, i = [], start
    while i < end:
        n = 9 - data[i].bit_length()  # id length: leading zero bits plus one
        if data[i] == 0 or n > 4 or i + n > end:
            raise ValueError(f'bad element id at byte {i}')
        eid, i = int.from_bytes(data[i:i + n], 'big'), i + n
        if i >= end or data[i] == 0:
            raise ValueError(f'bad element size at byte {i}')
        m = 9 - data[i].bit_length()
        size, i = int.from_bytes(data[i:i + m], 'big') & ((1 << (7 * m)) - 1), i + m
        if size == (1 << (7 * m)) - 1:
            raise ValueError(f'element of unknown size at byte {i}')
        if i + size > end:
            raise ValueError(f'cut off element at byte {i}')
        out.append((eid, i, i + size))
        i += size
    return out


# webm: the elements allowed in the segment and in its Info; Tags may hold only ffmpeg's DURATION per track.
WEBM_SEGMENT = {0x114D9B74, 0x1549A966, 0x1654AE6B, 0x1254C367, 0x1C53BB6B, 0x1F43B675, 0xEC}
WEBM_INFO = {0x2AD7B1, 0x4489, 0x4D80, 0x5741, 0xEC}  # timestamp scale, duration, muxing app, writing app, void
WEBM_NAME = {0x1043A770: 'chapters', 0x1941A469: 'attached files', 0x7BA9: 'title', 0x4461: 'date',
             0x73A4: 'segment id', 0x7384: 'file name'}
DURATION = r'\d{2}:\d{2}:\d{2}\.\d{9}'


def webm_problems(data):
    out = set()
    try:
        top = ebml_items(data, 0, len(data))
        if len(top) != 2 or top[0][0] != 0x1A45DFA3 or top[1][0] != 0x18538067:
            raise ValueError('needs one EBML header, then one segment, then nothing')
        if [data[s:e] for i, s, e in ebml_items(data, top[0][1], top[0][2]) if i == 0x4282] != [b'webm']:
            raise ValueError('doc type is not webm')
        for eid, s, e in ebml_items(data, top[1][1], top[1][2]):
            name = WEBM_NAME.get(eid, f'element 0x{eid:X}')
            if eid not in WEBM_SEGMENT:
                out.add((f'metadata or unknown part left: {name}', 'clean'))
            elif eid == 0xEC and data[s:e].strip(b'\0'):
                out.add(('void element holds leftover data', 'clean'))
            elif eid == 0x1549A966:
                for iid, a, b in ebml_items(data, s, e):
                    if iid not in WEBM_INFO:
                        out.add((f'metadata left in segment info: {WEBM_NAME.get(iid, f"element 0x{iid:X}")}', 'clean'))
                    elif iid in (0x4D80, 0x5741) and data[a:b] != b'Lavf':
                        out.add(('segment info names the program and version that wrote the file', 'clean'))
                    elif iid == 0xEC and data[a:b].strip(b'\0'):
                        out.add(('void element holds leftover data', 'clean'))
            elif eid == 0x1254C367:
                for tid, a, b in ebml_items(data, s, e):
                    kids = ebml_items(data, a, b) if tid == 0x7373 else []
                    ok = tid == 0x7373
                    for kid, c, d in kids:
                        if kid == 0x63C0:  # targets: only a target type value and track ids
                            ok = ok and all(x in (0x68CA, 0x63C5) for x, _, _ in ebml_items(data, c, d))
                        elif kid == 0x67C8:  # one simple tag: DURATION and its time, nothing nested
                            f = {x: data[y:z] for x, y, z in ebml_items(data, c, d)}
                            ok = ok and set(f) <= {0x45A3, 0x4487, 0x447A, 0x4484} and f.get(0x45A3) == b'DURATION' \
                                and re.fullmatch(DURATION.encode() + rb'\0*', f.get(0x4487, b'')) is not None
                        else:
                            ok = False
                    if not ok:
                        out.add(('tags left in the clip (only DURATION may stay)', 'clean'))
    except ValueError as e:
        return [(f'does not read as a webm ({e})', 'export')]
    return sorted(out)


# ffprobe view of a clip: the only tags allowed, each with the exact form its value must have.
VIDEO_IN = {'mp4': 'mov', 'webm': 'matroska'}  # demuxer, forced: the file is never guessed as some other format
VIDEO_FORMAT = {'mp4': 'mov,mp4,m4a,3gp,3g2,mj2', 'webm': 'matroska,webm'}
FORMAT_TAGS = {'mp4': {'major_brand': r'[A-Za-z0-9 ]{4}', 'minor_version': r'\d{1,10}',
                       'compatible_brands': r'(?:[A-Za-z0-9 ]{4}){0,32}'},
               'webm': {'encoder': r'Lavf'}}
# Older ffprobe versions print an empty maker field as four zero bytes. Any real maker name is refused.
STREAM_TAGS = {'mp4': {'language': r'[a-z]{3}', 'handler_name': r'VideoHandler|SoundHandler', 'vendor_id': r'(?:\[0\]){4}'},
               'webm': {'language': r'[a-z]{3}', 'DURATION': DURATION}}
TAG_NAMES = {'title', 'comment', 'artist', 'album', 'album_artist', 'composer', 'genre', 'date', 'copyright',
             'description', 'synopsis', 'encoder', 'encoded_by', 'creation_time', 'location', 'location-eng',
             'xmp', 'author', 'keywords', 'handler_name', 'vendor_id', 'language', 'major_brand', 'minor_version',
             'compatible_brands'}


def probe_problems(kind, data):
    """What ffprobe sees in a clip beyond the technical tags allowed. Fails closed without ffprobe."""
    exe = tool('ffprobe')
    if not exe:
        return [('ffprobe not found, so the clip cannot be read (fails closed)', 'tool')]
    with tempfile.TemporaryDirectory() as tmp:
        f = Path(tmp, 'clip.' + kind)
        f.write_bytes(data)
        cmd = [exe, '-v', 'error', '-protocol_whitelist', 'file', '-f', VIDEO_IN[kind],
               *(['-export_xmp', '1'] if kind == 'mp4' else []),
               '-show_format', '-show_streams', '-show_chapters', '-show_programs', '-of', 'json', 'file:' + str(f)]
        try:
            r = subprocess.run(cmd, capture_output=True, timeout=120)
            info = json.loads(r.stdout) if r.returncode == 0 and not r.stderr.strip() else None
        except (OSError, ValueError, subprocess.SubprocessError):
            info = None
    if not isinstance(info, dict):
        return [('the clip does not read cleanly (ffprobe reports an error)', 'export')]
    out = set()
    fmt = info.get('format') or {}
    if fmt.get('format_name') != VIDEO_FORMAT[kind]:
        out.add((f'the clip is not a plain {kind}', 'export'))

    def tags(found, allowed, where):
        for key, val in (found or {}).items():
            rx = allowed.get(key)
            if not rx or not re.fullmatch(rx, str(val)):
                out.add((f'video tag left {where}: {key if key in TAG_NAMES else "(other)"}', 'clean'))

    tags(fmt.get('tags'), FORMAT_TAGS[kind], 'on the file')
    streams = info.get('streams') or []
    if not streams:
        out.add(('no video or sound stream', 'export'))
    for s in streams:
        if s.get('codec_type') not in ('video', 'audio'):
            out.add((f'{s.get("codec_type", "unknown")} stream (only video and sound may stay)', 'clean'))
        disp = s.get('disposition') or {}
        if disp.get('attached_pic') or disp.get('timed_thumbnails'):
            out.add(('cover picture inside the clip', 'clean'))
        tags(s.get('tags'), STREAM_TAGS[kind], 'on a stream')
    if info.get('chapters'):
        out.add(('chapters left in the clip', 'clean'))
    if info.get('programs'):
        out.add(('programs left in the clip', 'clean'))
    return sorted(out)


def webp_chunks(buf):
    i = 0
    while i < len(buf):
        if i + 8 > len(buf):
            raise ValueError
        n = int.from_bytes(buf[i+4:i+8], 'little')
        end = i + 8 + n
        if end > len(buf) or (n % 2 and buf[end:end+1] != b'\0'):
            raise ValueError
        yield buf[i:i+4], buf[i+8:end]
        i = end + n % 2


def webp_still_problems(data):
    # Accept only one still picture: an optional header that announces nothing but transparency, then the
    # picture data. Reject metadata, color profiles, animation, unknown chunks, trailing bytes and nonzero padding.
    bad = [('expected a still WebP with picture data only', 'export')]
    if data[:4] != b'RIFF' or data[8:12] != b'WEBP' or int.from_bytes(data[4:8], 'little') != len(data)-8:
        return bad
    try:
        items = list(webp_chunks(data[12:]))
    except ValueError:
        return bad
    kinds = tuple(kind for kind, _ in items)
    if kinds not in ((b'VP8 ',), (b'VP8L',), (b'VP8X', b'VP8 '), (b'VP8X', b'VP8L'), (b'VP8X', b'ALPH', b'VP8 ')):
        return bad
    header, picture = items[0][1], items[-1][1]
    if kinds[0] == b'VP8X' and (len(header) != 10 or header[:4] not in (b'\0\0\0\0', b'\x10\0\0\0')):
        return bad
    if kinds[-1] == b'VP8 ' and picture[3:6] != b'\x9d\x01\x2a':
        return bad
    if kinds[-1] == b'VP8L' and picture[:1] != b'\x2f':
        return bad
    return []


def webp_problems(data):
    # Accept only a looping animated WebP. Reject metadata, unknown chunks,
    # trailing bytes, nonzero padding and nested chunks other than image data.
    bad = [('expected a looping WebP with image frames only', 'export')]
    if data[:4] != b'RIFF' or data[8:12] != b'WEBP' or int.from_bytes(data[4:8], 'little') != len(data)-8:
        return bad
    try:
        items = webp_chunks(data[12:])
        kind, header = next(items)
        if kind != b'VP8X' or len(header) != 10 or header[:4] not in (b'\x02\0\0\0', b'\x12\0\0\0'):
            return bad
        kind, control = next(items)
        if kind != b'ANIM' or len(control) != 6 or control[4:] != b'\0\0':
            return bad
        frames = 0
        for kind, frame in items:
            if kind != b'ANMF' or len(frame) < 24 or frame[15] & 0xfc:
                return bad
            payload = webp_chunks(frame[16:])
            codec, picture = next(payload)
            if codec == b'ALPH':
                codec, picture = next(payload)
                if codec != b'VP8 ':
                    return bad
            if codec == b'VP8 ' and picture[3:6] != b'\x9d\x01\x2a':
                return bad
            if codec == b'VP8L' and picture[:1] != b'\x2f':
                return bad
            if codec not in (b'VP8 ', b'VP8L') or next(payload, None) is not None:
                return bad
            frames += 1
        return [] if frames >= 2 else bad
    except (StopIteration, ValueError):
        return bad


STRUCTURE = {'webp': webp_problems, 'webp still': webp_still_problems, 'jpeg': jpeg_problems, 'png': png_problems, 'mp4': mp4_problems, 'webm': webm_problems}


def media_content(kind, data, mrules):
    """(rule, fix) for each way the bytes of one picture or clip fail the gate; [] when they pass."""
    if len(data) > MEDIA_LIMIT:
        return [(f'file is over 5 MB ({len(data)} bytes)', 'size')]
    found = STRUCTURE[kind](data)
    if kind in VIDEO_IN and not found:  # ffprobe only reads a clip whose structure already checked out
        found = probe_problems(kind, data)
    return found + raw_problems(data, mrules)


def media_messages(rel, size, read, mrules):
    """Why the binary file at repo path rel fails the gate, each with its fix; [] when it passes. read() gives
    its bytes and is called only when the place, type and size are allowed."""
    why = media_place(rel)
    if why:
        return [f'{why}; {PLACE_HINT}']
    if size > MEDIA_LIMIT:
        found = [(f'file is over 5 MB ({size} bytes)', 'size')]
    else:
        p = PurePosixPath(rel)
        kind = ('webp' if rel == 'media/hero.webp' else 'webp still' if p.suffix == '.webp'
                else MEDIA_TYPES[p.suffix.lower()])
        found = media_content(kind, read(), mrules)
        if p.suffix == '.webp':  # --clean-media does not read .webp, so do not send anyone there
            found = [(rule, 'export' if fix == 'raw' else fix) for rule, fix in found]
    return [f'{rule}; {FIX[fix].format(name=shlex.quote(rel))}' for rule, fix in found]


def video_clean(p, kind):
    """Copy the clip's video and sound streams into a new file with no metadata, then swap it in. No re-encoding."""
    exe = tool('ffmpeg')
    if not exe:
        raise CleanError('ffmpeg not found; install ffmpeg to clean a clip')
    fd, tmp = tempfile.mkstemp(dir=p.parent, prefix='.scrub-clean-', suffix=p.suffix)
    os.close(fd)
    try:
        cmd = [exe, '-v', 'error', '-nostdin', '-y', '-protocol_whitelist', 'file', '-f', VIDEO_IN[kind],
               '-i', 'file:' + str(p), '-map', '0:V?', '-map', '0:a?', '-map_metadata', '-1', '-map_chapters', '-1',
               '-c', 'copy', '-fflags', '+bitexact', '-flags:v', '+bitexact', '-flags:a', '+bitexact',
               *(['-movflags', '+faststart'] if kind == 'mp4' else []), '-f', kind, 'file:' + tmp]
        try:
            r = subprocess.run(cmd, capture_output=True, timeout=600)
        except subprocess.TimeoutExpired:
            raise ValueError('ffmpeg took too long')
        if r.returncode:
            err = r.stderr.decode('utf-8', 'replace').strip().splitlines()
            raise ValueError('ffmpeg could not copy the clip: ' + (err[-1][:200] if err else 'no message'))
        if Path(tmp).read_bytes() != p.read_bytes():
            shutil.copymode(p, tmp)
            os.replace(tmp, p)
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)
    return []


def bytes_clean(fn):
    def clean(p, _kind):
        data = p.read_bytes()
        new, notes = fn(data)
        if new != data:
            fd, tmp = tempfile.mkstemp(dir=p.parent, prefix='.scrub-clean-', suffix=p.suffix)
            try:
                with os.fdopen(fd, 'wb') as f:
                    f.write(new)
                shutil.copymode(p, tmp)
                os.replace(tmp, p)
            finally:
                if os.path.exists(tmp):
                    os.unlink(tmp)
        return notes
    return clean


CLEAN = {'jpeg': bytes_clean(jpeg_clean), 'png': bytes_clean(png_clean), 'mp4': video_clean, 'webm': video_clean}


def clean_media(args, rules):
    """--clean-media: strip hidden data from pictures and clips in place, then say whether the gate accepts each.
    Exit 0 = every file cleaned and accepted, 1 = a file the gate still refuses, 2 = could not run on a file."""
    if not args:
        print('usage: python3 scrub/scrub.py --clean-media <files>')
        return 2
    mrules, status = media_rules(rules), 0
    for a in args:
        p = Path(os.path.abspath(a))
        inside = p.is_relative_to(ROOT)
        kind = MEDIA_TYPES.get(p.suffix.lower())
        if os.path.islink(a) or (inside and link_in_path(p)) or not p.is_file():
            print(f'{a}: not a regular file (a symlink is never followed); nothing changed')
            status = 2
            continue
        if not kind:
            print(f'{a}: not a type the gate allows (.jpg .jpeg .png .webm .mp4); nothing changed')
            status = max(status, 1)
            continue
        try:
            notes = CLEAN[kind](p, kind)
        except CleanError as e:
            print(f'{a}: cannot clean ({e}); nothing changed')
            status = 2
            continue
        except (ValueError, OSError) as e:
            print(f'{a}: cannot clean ({e}); nothing changed')
            status = max(status, 1)
            continue
        for note in notes:
            print(f'{a}: note: {note}')
        found = [rule for rule, _fix in media_content(kind, p.read_bytes(), mrules)]
        if inside and media_place(p.relative_to(ROOT).as_posix()):
            found.insert(0, media_place(p.relative_to(ROOT).as_posix()))
        for rule in found:
            print(f'{a}: cleaned, but the gate still refuses it: {rule}')
        if found:
            status = max(status, 1)
        elif inside:
            print(f'{a}: cleaned; the gate accepts it')
        else:
            print(f'{a}: cleaned; its contents pass the gate (to commit it, put it directly in {MEDIA_DIR}/)')
    return status


def link_in_path(f):
    """True if any component of f below the repo root is a symlink (the leaf included); never follows one."""
    f = Path(os.path.abspath(f))
    if not f.is_relative_to(ROOT):
        return True  # outside the repo: never judged safe (bad_paths already refuses these)
    cur = ROOT
    for part in f.relative_to(ROOT).parts:
        cur = cur / part
        if cur.is_symlink():
            return True
    return False


def bad_paths(args):
    """Explicit paths outside the repo, missing, or not regular files (a symlink is judged later, never followed)."""
    bad = []
    for a in args:
        if not Path(os.path.abspath(a)).is_relative_to(ROOT):
            bad.append(a)
            print(f'scrub: {a}: outside this repo; refusing to pass (fails closed)')
        elif not (os.path.islink(a) or os.path.isfile(a)):
            bad.append(a)
            print(f'scrub: {a}: no such regular file; refusing to pass (fails closed)')
    return bad


def git_out(*args, data=None):
    return subprocess.run(['git', *args], cwd=ROOT, input=data, capture_output=True, check=True).stdout


def changed_blobs(commits):
    """Map commit -> set of (new blob id, path), from one NUL-delimited raw diff-tree call.

    Framing is structural, never textual: a token starting with ':' where metadata is
    expected is a record and the token after it is always its path, so a file named
    ':x' or a 40-hex name cannot be mistaken for framing.
    """
    raw = git_out('diff-tree', '--stdin', '-r', '-m', '--root', '--no-renames', '--raw', '-z',
                  data=''.join(c + '\n' for c in commits).encode())
    toks = raw.split(b'\0')
    if toks and toks[-1] == b'':
        toks.pop()
    blobs, links, commit, i = {}, set(), None, 0
    while i < len(toks):
        tok = toks[i]
        if tok.startswith(b':'):
            if commit is None or i + 1 >= len(toks):
                raise ValueError('malformed raw diff-tree output')
            fields = tok[1:].decode('ascii', errors='replace').split()
            mode, sha = fields[1], fields[3]
            if mode == '120000':
                links.add(commit)
            if mode != '160000' and set(sha) != {'0'}:
                blobs[commit].add((sha, toks[i + 1].decode('utf-8', errors='replace')))
            i += 2  # metadata record plus its path
        elif re.fullmatch(rb'[0-9a-f]{40}|[0-9a-f]{64}', tok):
            commit = tok.decode()
            blobs.setdefault(commit, set())
            i += 1
        else:
            raise ValueError('malformed raw diff-tree output')
    return blobs, links


def has_nul(proc, sha):
    """Ask a running cat-file --batch for a blob; test only its first 8000 bytes, drop the rest in chunks."""
    proc.stdin.write(sha.encode() + b'\n')
    proc.stdin.flush()
    head = proc.stdout.readline().split()
    if len(head) != 3 or head[1] != b'blob':
        raise ValueError('unreadable object ' + sha[:7])
    size = int(head[2])
    want = min(size, 8000)
    first = proc.stdout.read(want)
    if len(first) != want:
        raise ValueError('short read on ' + sha[:7])
    left = size - len(first)
    while left > 0:
        chunk = proc.stdout.read(min(left, 65536))
        if not chunk:
            raise ValueError('short read on ' + sha[:7])
        left -= len(chunk)
    if proc.stdout.read(1) != b'\n':  # cat-file ends every object with one newline
        raise ValueError('bad object separator after ' + sha[:7])
    return b'\0' in first


def binary_hits(commits, mrules):
    """Detect binaries from blob contents (a NUL in the first 8000 bytes), not from rendered patches. A blob named
    as a binary type is judged as a picture or clip whatever its bytes: the allowed ones are written to a temp
    file and checked, every other one is refused."""
    blobs, links = changed_blobs(commits)
    unique = sorted({sha for pairs in blobs.values() for sha, _ in pairs})
    binary = set()
    if unique:
        proc = subprocess.Popen(['git', 'cat-file', '--batch'], cwd=ROOT,
                                stdin=subprocess.PIPE, stdout=subprocess.PIPE)
        try:
            binary = {sha for sha in unique if has_nul(proc, sha)}
        finally:
            proc.stdin.close()
            proc.stdout.close()
            if proc.wait() != 0:
                raise ValueError('git cat-file failed')
    hits, seen = [], {}
    for c, pairs in blobs.items():
        for sha, path in sorted(pairs):
            if PurePosixPath(path).suffix.lower() in BINARY_SUFFIX:
                if (sha, path) not in seen:
                    size = int(git_out('cat-file', '-s', sha))
                    seen[sha, path] = media_messages(path, size, lambda: blob_bytes(sha), mrules)
                hits.extend((c[:7], f'{path}: {msg}') for msg in seen[sha, path])
            elif sha in binary:
                hits.append((c[:7], 'binary file (cannot be scanned; fails closed)'))
    return hits + [(c[:7], 'symlink added (not followed)') for c in links]


def blob_bytes(sha):
    """A blob's bytes, by way of a temp file (so the check reads exactly what Git stores)."""
    with tempfile.TemporaryDirectory() as tmp:
        f = Path(tmp, 'blob')
        with open(f, 'wb') as out:
            subprocess.run(['git', 'cat-file', 'blob', sha], cwd=ROOT, stdout=out, check=True)
        return f.read_bytes()


def ignored_added(commits):
    """(short commit, label) for each commit that adds or modifies a path the .gitignore files of THAT commit exclude."""
    paths = {}
    for c in commits:
        raw = git_out('diff-tree', '-r', '-m', '--root', '--no-commit-id', '--name-only', '-z',
                      '--diff-filter=AM', c)
        for p in raw.split(b'\0'):
            if p:
                paths.setdefault(c, set()).add(p)
    groups = {}  # identical .gitignore sets share one check
    for c in paths:
        tree = git_out('ls-tree', '-r', '-z', c).split(b'\0')
        ign = tuple(sorted((rest.split(b'\t', 1)[1], rest.split()[2]) for rest in tree
                           if rest and rest.split(b'\t', 1)[1].split(b'/')[-1] == b'.gitignore'))
        groups.setdefault(ign, []).append(c)
    env = {'PATH': os.environ.get('PATH', ''), 'GIT_CONFIG_GLOBAL': os.devnull, 'GIT_CONFIG_SYSTEM': os.devnull,
           'GIT_CONFIG_NOSYSTEM': '1'}
    hits = set()
    for ign, cs in groups.items():
        owners = {}
        for c in cs:
            for p in paths[c]:
                owners.setdefault(p, set()).add(c)
        with tempfile.TemporaryDirectory() as tmp:
            env.update(HOME=tmp, XDG_CONFIG_HOME=tmp)  # no user excludes file; the repo is fresh with no info/exclude
            subprocess.run(['git', 'init', '-q', '--template=', tmp], env=env, check=True, capture_output=True)
            for path, sha in ign:
                dest = Path(tmp, os.fsdecode(path))
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(git_out('cat-file', 'blob', sha.decode()))
            r = subprocess.run(['git', '-C', tmp, 'check-ignore', '--no-index', '-z', '--stdin'], env=env,
                               input=b'\0'.join(owners) + b'\0', capture_output=True)
        if r.returncode not in (0, 1):
            raise ValueError('git check-ignore failed')
        for p in r.stdout.split(b'\0'):
            for c in owners.get(p, ()):
                hits.add((c[:7], 'adds a path that .gitignore excludes (force-added?); see git show --stat'))
    return sorted(hits)


def patch_hits(rules, commit):
    """Added lines of one commit, parsed on its own so file content can never reset framing."""
    body = git_out('show', '-m', '-p', '--no-textconv', '--no-ext-diff', '--format=', commit)
    out, in_hunk = [], False
    for line in body.decode('utf-8', errors='replace').split('\n'):
        if line.startswith('diff --git') or line.startswith('diff --cc') or line.startswith('diff --combined'):
            in_hunk = False  # file headers (---/+++) follow, outside any hunk
            continue
        if line.startswith('@@'):
            in_hunk = True
            continue
        if not in_hunk or not line.startswith('+'):
            continue
        for label in line_hits(rules, line[1:]):
            out.append((commit[:7], label))
    return out


def history(rules, rng=None):
    """Scan every added line (merge diffs included) and all commit metadata.

    Cost: one `git show` per commit (needed so patch text cannot forge commit framing);
    blobs and raw diffs are batched into single calls.
    """
    scope = [rng] if rng else ['--all']
    hits = []
    try:
        # -z: git ends each record with NUL, which commit metadata cannot contain
        meta = git_out('log', '-z', '--format=%h%n%an%n%ae%n%cn%n%ce%n%B', *scope).decode('utf-8', errors='replace')
        for chunk in meta.split('\0'):
            if not chunk:
                continue
            short, _, body = chunk.partition('\n')
            for label in line_hits(rules, body):
                hits.append((short, label + ' (commit metadata)'))
        commits = git_out('rev-list', *scope).decode().split()
        hits.extend(binary_hits(commits, media_rules(rules)))
        hits.extend(ignored_added(commits))
        for commit in commits:
            hits.extend(patch_hits(rules, commit))
    except (subprocess.CalledProcessError, ValueError, OSError) as e:
        print(f'scrub --history: git scan failed ({type(e).__name__}); refusing to pass (fails closed)')
        return 2
    for short, label in sorted(set(hits)):
        print(f'{short}: {label}')
    where = rng or 'all commits'
    print(f'scrub --history: {len(hits)} hit(s) in {where}' if hits else 'scrub --history: clean')
    return 1 if hits else 0


def scan_text(rules, name, text):
    hits = 0
    if text is None:
        print(f'{name}: binary or unscannable text (fails closed); anonymize cannot fix it, keep it out of the repo')
        return 1
    for n, line in enumerate(text.splitlines(), 1):
        for label in line_hits(rules, line):
            hits += 1
            print(f'{name}:{n}: {label}')  # location and rule only, never the private term
    return hits


def staged(rules):
    """Scan what the next commit will contain: the staged blobs, whatever the working files say."""
    try:
        raw = git_out('diff', '--cached', '--raw', '--no-abbrev', '--no-renames', '-z', '--diff-filter=ACMT')
        toks = [x for x in raw.split(b'\0') if x]
        hits, mrules = 0, media_rules(rules)
        for meta, p in zip(toks[0::2], toks[1::2]):  # ':oldmode newmode oldsha newsha status', then the path
            path = p.decode('utf-8', errors='replace')
            if meta.split()[1] == b'120000':
                hits += 1
                print(f'{path}: symlink in path (not followed); replace it with a real file or remove it')
                continue
            if PurePosixPath(path).suffix.lower() in BINARY_SUFFIX:
                sha = meta.split()[3].decode()
                size = int(git_out('cat-file', '-s', sha))
                for msg in media_messages(path, size, lambda: git_out('cat-file', 'blob', sha), mrules):
                    hits += 1
                    print(f'{path}: {msg}')
                continue
            text = decode(git_out('show', ':' + path))[0]
            hits += scan_text(rules, path, text)
    except (subprocess.CalledProcessError, OSError, ValueError) as e:
        print(f'scrub --staged: git scan failed ({type(e).__name__}); refusing to pass (fails closed)')
        return 2
    if hits:
        print(f'scrub: {hits} hit(s) in the staged files. Replace private text with placeholders, then git add the corrected files.')
        return 1
    print('scrub --staged: clean')
    return 0


def main(argv):
    rules = terms() + ALWAYS
    if argv[1:2] == ['--staged']:
        hits = 0
        for path in force_added():
            hits += 1
            print(f'{path}: tracked file that .gitignore excludes (force-added?); git rm --cached it')
        return 1 if hits else staged(rules)
    if argv[1:2] == ['--history']:
        return history(rules, argv[2] if len(argv) > 2 else None)
    if argv[1:2] == ['--identity']:
        return identity(rules)
    if argv[1:2] == ['--clean-media']:
        return clean_media(argv[2:], rules)
    hits, mrules = 0, media_rules(rules)
    if bad_paths(argv[1:]):
        return 2
    if not argv[1:]:
        for path in force_added():
            hits += 1
            print(f'{path}: tracked file that .gitignore excludes (force-added?); git rm --cached it')
    for f in files(argv[1:]):
        name = f.relative_to(ROOT) if f.is_relative_to(ROOT) else f.name
        if link_in_path(f):
            hits += 1
            print(f'{name}: symlink in path (not followed); replace it with a real file or remove it')
            continue
        if not f.is_file():
            continue
        if f.suffix.lower() in BINARY_SUFFIX:
            rel = f.relative_to(ROOT).as_posix() if f.is_relative_to(ROOT) else f.name
            for msg in media_messages(rel, f.stat().st_size, f.read_bytes, mrules):
                hits += 1
                print(f'{name}: {msg}')
            continue
        hits += scan_text(rules, name, decode(f.read_bytes())[0])
    if hits:
        print(f'scrub: {hits} hit(s). Replace private text with placeholders and run the scan again.')
        return 1
    print('scrub: clean')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv))
