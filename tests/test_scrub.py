"""Planted faults for the picture and clip rules in scrub/scrub.py.

Every test file is built at run time in a temp folder: JPEG and PNG bytes in Python, mp4 and webm with ffmpeg
(those tests skip, saying why, when ffmpeg or ffprobe is missing). Nothing here touches the real repo: the git
test makes a throwaway repo with a word list of its own.
"""
import contextlib
import importlib.util
import io
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile
import unittest
import zlib

ROOT = pathlib.Path(__file__).resolve().parents[1]
SCRUB = ROOT / 'scrub' / 'scrub.py'
spec = importlib.util.spec_from_file_location('scrub_under_test', SCRUB)
S = importlib.util.module_from_spec(spec)
spec.loader.exec_module(S)

TERM = 'zorblaxian'  # a made-up private word, put in a temp word list
FOLDER = 'package/sample/pictures'


def find(name):
    found = shutil.which(name)
    if found:
        return found
    p = '/opt/homebrew/bin/' + name
    return p if os.access(p, os.X_OK) else None


FFMPEG, FFPROBE = find('ffmpeg'), find('ffprobe')
BITEXACT = ['-map_metadata', '-1', '-fflags', '+bitexact', '-flags:v', '+bitexact', '-flags:a', '+bitexact']
needs_ffmpeg = unittest.skipUnless(FFMPEG and FFPROBE and S.tool('ffprobe'),
                                   'ffmpeg and ffprobe not found (looked on PATH and in /opt/homebrew/bin)')


# ---- builders ------------------------------------------------------------------------------------------------------

def seg(marker, body):
    return bytes([0xFF, marker]) + (len(body) + 2).to_bytes(2, 'big') + body


JFIF = seg(0xE0, b'JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00')
HUFF = bytes([1] + [0] * 15) + b'\x00'  # one code of length 1, for symbol 0


def jpeg(extra=b'', scan=b'\x3f', after=b''):
    """An 8x8 mid-gray baseline JPEG that decoders read: DC 0 and end of block, both coded as a single 0 bit."""
    return (b'\xff\xd8' + JFIF + extra + seg(0xDB, b'\x00' + b'\x01' * 64)
            + seg(0xC0, b'\x08\x00\x08\x00\x08\x01\x01\x11\x00') + seg(0xC4, b'\x00' + HUFF) + seg(0xC4, b'\x10' + HUFF)
            + seg(0xDA, b'\x01\x01\x00\x00\x3f\x00') + scan + b'\xff\xd9' + after)


VP8 = b'\x10\x00\x00\x9d\x01\x2a\x08\x00\x08\x00'  # the start every lossy WebP picture has


def riff_chunk(name, body, pad=b'\0'):
    return name + len(body).to_bytes(4, 'little') + body + pad * (len(body) % 2)


def riff(body):
    return b'RIFF' + (len(body) + 4).to_bytes(4, 'little') + b'WEBP' + body


def vp8x(flags):
    return riff_chunk(b'VP8X', bytes([flags]) + b'\0' * 3 + b'\x07\0\0' * 2)


def still(kind=b'VP8 ', head=b'', body=None, tail=b''):
    """A still WebP as the gate sees it: an optional header, then one picture."""
    return riff(head + riff_chunk(kind, body or (VP8 if kind == b'VP8 ' else b'\x2f\x07\0\0')) + tail)


def exif(entries):
    """APP1 EXIF, big-endian TIFF. entries: (tag, type, count, 4-byte value) in IFD0, plus a GPS IFD."""
    gps_at = 8 + 2 + 12 * (len(entries) + 1) + 4
    rationals_at = gps_at + 2 + 12 * 2 + 4
    ifd0 = [(0x8825, 4, 1, gps_at.to_bytes(4, 'big'))] + entries
    ifd0 = sorted(ifd0)
    gps = [(0x0001, 2, 2, b'N\x00\x00\x00'), (0x0002, 5, 3, rationals_at.to_bytes(4, 'big'))]

    def ifd(items):
        return len(items).to_bytes(2, 'big') + b''.join(
            t.to_bytes(2, 'big') + k.to_bytes(2, 'big') + c.to_bytes(4, 'big') + v for t, k, c, v in items) + bytes(4)

    tiff = b'MM\x00\x2a' + (8).to_bytes(4, 'big') + ifd(ifd0) + ifd(gps)
    tiff += b''.join(n.to_bytes(4, 'big') + (1).to_bytes(4, 'big') for n in (40, 26, 46))
    return seg(0xE1, b'Exif\x00\x00' + tiff)


def chunk(typ, body):
    return len(body).to_bytes(4, 'big') + typ + body + zlib.crc32(typ + body).to_bytes(4, 'big')


def png(extra=(), after=b''):
    """An 8x8 RGB PNG; extra chunks go between IHDR and IDAT."""
    rows = b''.join(b'\x00' + b'\x80\x40\x20' * 8 for _ in range(8))
    return (S.PNG_SIG + chunk(b'IHDR', (8).to_bytes(4, 'big') * 2 + b'\x08\x02\x00\x00\x00')
            + b''.join(chunk(t, b) for t, b in extra) + chunk(b'IDAT', zlib.compress(rows)) + chunk(b'IEND', b'')
            + after)


def box(typ, body):
    return (8 + len(body)).to_bytes(4, 'big') + typ + body


def bare_mp4():
    """An mp4 skeleton whose box structure passes; only ffprobe would show it holds no stream."""
    moov = box(b'moov', box(b'mvhd', bytes(100)))
    return box(b'ftyp', b'isom\x00\x00\x02\x00isomiso2mp41') + moov + box(b'mdat', b'')


def make_clip(path, kind, *extra):
    """A one-second 64x64 clip with sound. extra: ffmpeg output options, such as -metadata title=..."""
    video = ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac'] if kind == 'mp4' else \
        ['-c:v', 'libvpx-vp9', '-c:a', 'libopus']
    subprocess.run([FFMPEG, '-v', 'error', '-nostdin', '-y', '-f', 'lavfi', '-i',
                    'testsrc=size=64x64:rate=10:duration=1', '-f', 'lavfi', '-i', 'sine=duration=1', '-shortest',
                    *video, *extra, str(path)],
                   check=True, capture_output=True)
    return pathlib.Path(path)


def make_plain(path, kind):
    """A clip as a careful export leaves it: encoded, then copied with no metadata (not by scrub's cleaner)."""
    raw = make_clip(path.with_name('raw-' + path.name), kind)
    subprocess.run([FFMPEG, '-v', 'error', '-nostdin', '-y', '-i', str(raw), '-map', '0', '-c', 'copy', *BITEXACT,
                    str(path)], check=True, capture_output=True)
    return path


# ---- unit tests on the checks, with a temp word list ---------------------------------------------------------------

class MediaCase(unittest.TestCase):
    def setUp(self):
        self.tmp = pathlib.Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp)
        deny = self.tmp / 'denylist.txt'
        deny.write_text('# test word list\n' + TERM + '\n')
        self.old_deny, S.DENY = S.DENY, deny
        self.addCleanup(setattr, S, 'DENY', self.old_deny)
        self.rules = S.terms() + S.ALWAYS
        self.mrules = S.media_rules(self.rules)

    def problems(self, kind, data):
        return [rule for rule, _fix in S.media_content(kind, data, self.mrules)]

    def assertCaught(self, kind, data, *needles):
        found = self.problems(kind, data)
        self.assertTrue(found, f'{kind}: nothing caught')
        text = ' | '.join(found)
        for n in needles:
            self.assertIn(n, text)
        self.assertNotIn(TERM, text.lower())  # a message names the rule and place, never the word
        return found

    def assertPasses(self, kind, data):
        self.assertEqual(self.problems(kind, data), [])

    def clean(self, f):
        """Run --clean-media on one file; return its exit status (its report is kept out of the test output)."""
        with contextlib.redirect_stdout(io.StringIO()):
            return S.clean_media([str(f)], self.rules)

    def clean_file(self, name, data):
        """Write data to a temp file, run --clean-media on it, return (exit status, cleaned bytes)."""
        f = self.tmp / name
        f.write_bytes(data)
        return self.clean(f), f.read_bytes()


class Pictures(MediaCase):
    def test_clean_jpeg_and_png_pass(self):
        self.assertPasses('jpeg', jpeg())
        self.assertPasses('png', png())
        self.assertPasses('jpeg', jpeg(extra=seg(0xEE, b'Adobe\x00\x64\x00\x00\x00\x00\x01')))  # color flags stay
        self.assertPasses('png', png(extra=[(b'gAMA', (45455).to_bytes(4, 'big')), (b'sRGB', b'\x00')]))

    def test_jpeg_with_gps_is_caught_and_cleaned(self):
        dirty = jpeg(extra=exif([]))
        self.assertCaught('jpeg', dirty, 'APP1 (EXIF, GPS or XMP)')
        status, cleaned = self.clean_file('gps.jpg', dirty)
        self.assertEqual(status, 0)
        self.assertEqual(cleaned, jpeg())  # only the metadata went; the picture bytes are the same
        self.assertNotIn(b'Exif', cleaned)
        self.assertPasses('jpeg', cleaned)

    def test_other_jpeg_metadata_is_caught_and_cleaned(self):
        thumb = seg(0xE0, b'JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x01\x01' + b'\xff\x00\x00')
        cases = {'XMP': (seg(0xE1, b'http://ns.adobe.com/xap/1.0/\x00<x:xmpmeta/>'), b'', 'APP1'),
                 'IPTC': (seg(0xED, b'Photoshop 3.0\x008BIM\x04\x04\x00\x00\x00\x00\x00\x00'), b'', 'APP13 (IPTC)'),
                 'comment': (seg(0xFE, b'made on my laptop'), b'', 'COM (comment)'),
                 'ICC': (seg(0xE2, b'ICC_PROFILE\x00\x01\x01' + bytes(40)), b'', 'APP2'),
                 'thumbnail': (thumb, b'', 'APP0'),
                 'after the end': (b'', b'PK\x03\x04 hidden zip', 'hidden after the end')}
        for name, (extra, after, needle) in cases.items():
            with self.subTest(name):
                dirty = jpeg(extra=extra, after=after)
                self.assertCaught('jpeg', dirty, needle)
                status, cleaned = self.clean_file('x.jpg', dirty)
                self.assertEqual(status, 0)
                self.assertPasses('jpeg', cleaned)

    def test_turned_photo_gets_a_note(self):
        turned = exif([(0x0112, 3, 1, (6).to_bytes(2, 'big') + b'\x00\x00')])
        self.assertTrue(S.exif_turned(S.jpeg_parts(jpeg(extra=turned))[0][2][2]))
        cleaned, notes = S.jpeg_clean(jpeg(extra=turned))
        self.assertTrue(any('turned' in n for n in notes))
        self.assertFalse(S.jpeg_clean(jpeg(extra=exif([])))[1])

    def test_png_with_private_word_in_text_chunk_is_caught_and_cleaned(self):
        dirty = png(extra=[(b'tEXt', b'Comment\x00 ' + TERM.encode() + b' ')])
        self.assertCaught('png', dirty, 'text chunk tEXt', 'denied term')
        status, cleaned = self.clean_file('word.png', dirty)
        self.assertEqual(status, 0)
        self.assertEqual(cleaned, png())
        self.assertPasses('png', cleaned)

    def test_other_png_chunks_are_caught_and_cleaned(self):
        for typ, body in ((b'zTXt', b'Author\x00\x00' + zlib.compress(b'someone')),
                          (b'iTXt', b'Author\x00\x00\x00\x00\x00someone'), (b'eXIf', b'MM\x00\x2a' + bytes(8)),
                          (b'tIME', b'\x07\xe8\x01\x02\x03\x04\x05'), (b'iCCP', b'my profile\x00\x00' + bytes(8))):
            with self.subTest(typ.decode()):
                dirty = png(extra=[(typ, body)])
                self.assertCaught('png', dirty, typ.decode())
                status, cleaned = self.clean_file('x.png', dirty)
                self.assertEqual(status, 0)
                self.assertEqual(cleaned, png())

    def test_broken_or_padded_png_is_caught(self):
        good = png()
        self.assertCaught('png', good[:-1] + bytes([good[-1] ^ 1]), 'bad checksum')
        self.assertCaught('png', good + b'leftover', 'hidden after the end')
        self.assertCaught('png', b'not a png at all', 'does not read as a PNG')
        self.assertCaught('jpeg', png(), 'does not read as a JPEG')  # the name says JPEG, the bytes do not

    def test_raw_bytes_with_a_private_word_fail(self):
        # Structure is clean (no metadata segment), but the scan data itself holds the word.
        self.assertCaught('jpeg', jpeg(scan=b'\x3f ' + TERM.encode() + b' \x3f'), 'denied term rule at byte')
        utf16 = (' ' + TERM + ' ').encode('utf-16-le')
        self.assertCaught('jpeg', jpeg(scan=b'\x3f' + utf16), 'denied term', 'NUL bytes are dropped')
        address = ('someone' + '@' + 'example.org').encode()
        self.assertCaught('jpeg', jpeg(scan=b'\x3f ' + address + b' '), 'email address')
        status, cleaned = self.clean_file('raw.jpg', jpeg(scan=b'\x3f ' + TERM.encode() + b' \x3f'))
        self.assertEqual(status, 1)  # cleaning cannot remove a word from the picture data: still refused

    def test_file_over_5_mb_fails(self):
        big = png(extra=[(b'IDAT', bytes(S.MEDIA_LIMIT))])
        self.assertEqual(self.problems('png', big), [f'file is over 5 MB ({len(big)} bytes)'])
        read = []
        msgs = S.media_messages(FOLDER + '/big.png', S.MEDIA_LIMIT + 1, lambda: read.append(1), self.mrules)
        self.assertEqual(len(msgs), 1)
        self.assertIn('over 5 MB', msgs[0])
        self.assertEqual(read, [])  # an oversized file is never read

    def test_picture_outside_the_folder_or_other_binary_type_fails(self):
        self.assertIsNone(S.media_place(FOLDER + '/ok.png'))
        self.assertIsNone(S.media_place(FOLDER + '/ok.JPEG'))
        for rel in ('docs/x.png', 'x.jpg', FOLDER + '/sub/x.png', 'package/sample/x.mp4',
                    'package/board/pictures/x.webm'):
            with self.subTest(rel):
                self.assertIn('outside ' + FOLDER, S.media_place(rel))
        for rel in (FOLDER + '/x.gif', FOLDER + '/x.zip', FOLDER + '/x.pdf', FOLDER + '/x.mov', 'docs/x.webp'):
            with self.subTest(rel):
                self.assertIn('is not allowed', S.media_place(rel))
        msgs = S.media_messages('docs/x.png', 10, lambda: self.fail('read a refused file'), self.mrules)
        self.assertIn(S.PLACE_HINT, msgs[0])

    def test_only_review_assets_in_media(self):
        for name in ('hero.png', 'wall.png', 'social.png', 'needs-you.png', 'stream-desk.png', 'hero.webp'):
            self.assertIsNone(S.media_place('media/' + name))
        for name in ('media/unlisted.png', 'media/social.webp', FOLDER + '/hero.webp'):
            self.assertIsNotNone(S.media_place(name))
        self.assertTrue(S.media_messages('media/hero.webp', 10, lambda: b'not a webp', self.mrules))
        self.assertTrue(S.media_messages('media/wall.png', 10, lambda: b'not a png', self.mrules))

    def test_hero_has_only_animation_chunks(self):
        clip = (pathlib.Path(__file__).resolve().parents[1] / 'media/hero.webp').read_bytes()
        self.assertEqual(S.media_messages('media/hero.webp', len(clip), lambda: clip, self.mrules), [])
        for extra in (b'EXIF', b'ICCP', b'XMP ', b'JUNK'):
            edited = clip[:4] + len(clip).to_bytes(4, 'little') + clip[8:] + extra + bytes(4)
            self.assertTrue(S.media_messages('media/hero.webp', len(edited), lambda: edited, self.mrules))
        self.assertTrue(S.media_messages('media/hero.webp', len(clip), lambda: clip[:-1], self.mrules))

    def look(self, data, rel='package/hall/part.webp'):
        return S.media_messages(rel, len(data), lambda: data, self.mrules)

    def test_the_look_folder_takes_only_still_webp(self):
        for data in (still(), still(b'VP8L'), still(head=vp8x(0)), still(b'VP8L', head=vp8x(0x10)),
                     still(head=vp8x(0x10) + riff_chunk(b'ALPH', b'\x00\x01'))):
            self.assertEqual(self.look(data), [])
        parts = sorted((ROOT / 'package/hall').glob('*.webp'))
        self.assertTrue(parts)
        for f in parts:
            with self.subTest(f.name):
                self.assertEqual(self.look(f.read_bytes(), 'package/hall/' + f.name), [])

    def test_still_webp_anywhere_else_is_refused(self):
        for rel in ('package/x.webp', 'package/hall/sub/x.webp', 'package/hall2/x.webp', 'hall/x.webp',
                    'media/x.webp', FOLDER + '/x.webp', 'package/hall/../x.webp', 'package/hall/x.png',
                    'package/hall/x.jpg', 'package/hall/x.gif', 'package/hall/x.mp4', 'package/hall/x.webp.zip'):
            with self.subTest(rel):
                self.assertIsNotNone(S.media_place(rel))
                self.assertTrue(S.media_messages(rel, 10, lambda: self.fail('read a refused file'), self.mrules))

    def test_look_pictures_with_anything_hidden_are_refused(self):
        clean = still()
        moving = (ROOT / 'media/hero.webp').read_bytes()
        bad = {name.decode().strip(): still(tail=riff_chunk(name, b'hidden')) for name in (b'EXIF', b'ICCP', b'XMP ', b'JUNK')}
        bad.update({'announced EXIF': still(head=vp8x(0x08)), 'announced animation': still(head=vp8x(0x02)),
                    'data after the end': clean + b'hidden', 'cut short': clean[:-1], 'moving picture': moving,
                    'two pictures': still(tail=riff_chunk(b'VP8 ', VP8)), 'no picture': riff(vp8x(0)), 'empty': b'',
                    'padding not zero': still(head=vp8x(0x10) + riff_chunk(b'ALPH', b'\x00', pad=b'x')),
                    'renamed png': png(), 'renamed jpeg': jpeg(), 'renamed text': b'just words',
                    'webp name on other data': riff(riff_chunk(b'VP8 ', b'not a picture'))})
        for name, data in bad.items():
            with self.subTest(name):
                self.assertTrue(self.look(data))

    def test_look_pictures_are_read_for_denied_words_and_size(self):
        found = self.look(still(body=VP8 + b' ' + TERM.encode() + b' '))
        self.assertTrue(any('denied term' in m for m in found))
        self.assertFalse(any('--clean-media' in m or TERM in m for m in found))
        found = S.media_messages('package/hall/big.webp', S.MEDIA_LIMIT + 1, lambda: self.fail('read a large file'),
                                 self.mrules)
        self.assertIn('over 5 MB', found[0])

    def test_failure_names_the_fix(self):
        msgs = S.media_messages(FOLDER + '/a b.jpg', 1, lambda: jpeg(extra=exif([])), self.mrules)
        self.assertEqual(msgs, ["metadata left: APP1 (EXIF, GPS or XMP); run python3 scrub/scrub.py --clean-media "
                                "'package/sample/pictures/a b.jpg'"])

    def test_joined_terms_find_the_same_hits(self):
        deny = self.tmp / 'denylist.txt'
        deny.write_text('alpha beta\nGamma_Ray => [x]\nzeta\n')
        rules = S.terms()
        (joined,) = [rx for label, rx in S.media_rules(rules) if label == 'denied term']
        for text in ('an alpha-beta test', 'gamma rays', 'xzeta', 'zetas.', 'alphabet', 'GAMMA.RAY!'):
            with self.subTest(text):
                self.assertEqual(any(rx.search(text) for _, rx in rules), bool(joined.search(text)))


class Clips(MediaCase):
    def test_missing_ffprobe_or_ffmpeg_fails_closed(self):
        self.assertEqual(S.mp4_problems(bare_mp4()), [])
        old = S.tool
        S.tool = lambda name: None
        self.addCleanup(setattr, S, 'tool', old)
        self.assertIn(('ffprobe not found, so the clip cannot be read (fails closed)', 'tool'),
                      S.media_content('mp4', bare_mp4(), self.mrules))
        status, after = self.clean_file('clip.mp4', bare_mp4())
        self.assertEqual(status, 2)
        self.assertEqual(after, bare_mp4())  # nothing changed

    def test_mp4_box_rules(self):
        moov = box(b'moov', box(b'mvhd', bytes(100)))
        head = box(b'ftyp', b'isom\x00\x00\x02\x00isom')
        cases = {'xmp box': head + moov + box(b'uuid', b'\xbe\x7a\xcf\xcb' + bytes(12) + b'<x:xmpmeta/>'),
                 'leftover in free': head + box(b'free', b'old title') + moov,
                 'location in udta': head + box(b'moov', box(b'mvhd', bytes(100))
                                                   + box(b'udta', box(b'loci', bytes(8)))),
                 'no moov': head + box(b'mdat', b''),
                 'bad size': head + moov[:-3]}
        for name, data in cases.items():
            with self.subTest(name):
                self.assertTrue(S.mp4_problems(data))

    def test_webm_element_rules(self):
        def el(eid, body):  # EBML element: id, an 8-byte size, body
            return eid.to_bytes((eid.bit_length() + 7) // 8, 'big') + b'\x01' + len(body).to_bytes(7, 'big') + body

        def webm(*parts):
            return el(0x1A45DFA3, el(0x4282, b'webm')) + el(0x18538067, b''.join(parts))

        def simple(name, value):
            return el(0x7373, el(0x63C0, el(0x63C5, b'\x01')) + el(0x67C8, el(0x45A3, name) + el(0x4487, value)))

        info = el(0x1549A966, el(0x4D80, b'Lavf') + el(0x5741, b'Lavf'))
        self.assertEqual(S.webm_problems(webm(info, el(0x1254C367, simple(b'DURATION', b'00:00:01.000000000\x00')))),
                         [])
        cases = {'title tag': (webm(info, el(0x1254C367, simple(b'TITLE', b'x'))), 'tags left'),
                 'odd duration': (webm(info, el(0x1254C367, simple(b'DURATION', b'one second'))), 'tags left'),
                 'title in info': (webm(el(0x1549A966, el(0x7BA9, b'x'))), 'segment info: title'),
                 'version in info': (webm(el(0x1549A966, el(0x4D80, b'Lavf63.16.100'))), 'program and version'),
                 'chapters': (webm(info, el(0x1043A770, b'')), 'chapters'),
                 'attached file': (webm(info, el(0x1941A469, b'')), 'attached files'),
                 'leftover in void': (webm(info, el(0xEC, b'old title')), 'leftover data'),
                 'not webm': (el(0x1A45DFA3, el(0x4282, b'matroska')) + el(0x18538067, info), 'doc type'),
                 'trailing bytes': (webm(info) + b'x', 'does not read as a webm')}
        for name, (data, needle) in cases.items():
            with self.subTest(name):
                self.assertIn(needle, ' | '.join(rule for rule, _ in S.webm_problems(data)))

    @needs_ffmpeg
    def test_clean_clips_pass(self):
        for kind in ('mp4', 'webm'):
            with self.subTest(kind):
                f = make_plain(self.tmp / f'plain.{kind}', kind)
                self.assertPasses(kind, f.read_bytes())

    @needs_ffmpeg
    def test_mp4_with_title_or_comment_is_caught_and_cleaned(self):
        f = make_clip(self.tmp / 'tagged.mp4', 'mp4', '-metadata', 'title=' + TERM, '-metadata', 'comment=hello')
        self.assertCaught('mp4', f.read_bytes(), 'udta/meta/ilst', 'denied term')
        self.assertEqual(self.clean(f), 0)
        self.assertPasses('mp4', f.read_bytes())
        self.assertNotIn(TERM.encode(), f.read_bytes())

    @needs_ffmpeg
    def test_every_video_tag_is_caught_and_cleaned(self):
        tags = {'artist': ['-metadata', 'artist=someone'], 'creation time': ['-metadata', 'creation_time=2024-01-02'],
                'location': ['-metadata', 'location=+12.3456+045.6789/'], 'encoder': [],
                'stream title': ['-metadata:s:v', 'title=my clip']}
        for kind in ('mp4', 'webm'):
            for name, extra in tags.items():
                with self.subTest(f'{kind} {name}'):
                    f = make_clip(self.tmp / f'{name}.{kind}', kind, *extra)
                    self.assertCaught(kind, f.read_bytes())
                    self.assertEqual(self.clean(f), 0)
                    self.assertPasses(kind, f.read_bytes())

    @needs_ffmpeg
    def test_chapters_and_cover_picture_are_caught_and_cleaned(self):
        meta = self.tmp / 'chapters.txt'
        meta.write_text(';FFMETADATA1\n[CHAPTER]\nTIMEBASE=1/1000\nSTART=0\nEND=500\ntitle=Intro\n')
        cover = self.tmp / 'cover.png'
        cover.write_bytes(png())
        for kind, needle in (('mp4', 'trak'), ('webm', 'chapters')):
            plain = make_plain(self.tmp / f'plain.{kind}', kind)  # clean, so only the chapters are new
            with self.subTest(f'{kind} chapters'):
                f = self.tmp / f'chapters.{kind}'
                subprocess.run([FFMPEG, '-v', 'error', '-y', '-i', str(plain), '-i', str(meta), '-map', '0',
                                '-map_chapters', '1', '-c', 'copy', *BITEXACT, str(f)], check=True,
                               capture_output=True)
                self.assertCaught(kind, f.read_bytes(), needle)
                self.assertEqual(self.clean(f), 0)
                self.assertPasses(kind, f.read_bytes())
        with self.subTest('mp4 cover picture'):
            f = self.tmp / 'cover.mp4'
            subprocess.run([FFMPEG, '-v', 'error', '-y', '-i', str(self.tmp / 'plain.mp4'), '-i', str(cover),
                            '-map', '0', '-map', '1', '-c', 'copy', '-disposition:v:1', 'attached_pic', *BITEXACT,
                            str(f)], check=True, capture_output=True)
            self.assertCaught('mp4', f.read_bytes(), 'udta/meta/ilst')
            self.assertEqual(self.clean(f), 0)
            self.assertPasses('mp4', f.read_bytes())

    @needs_ffmpeg
    def test_tags_only_ffprobe_sees_are_caught(self):
        # The box and element walk passes these (a time in the mvhd box, a track name); the ffprobe tag list must not.
        for kind, tag, struct, needle in (
                ('mp4', ['-metadata', 'creation_time=2024-01-02T03:04:05Z'], S.mp4_problems, 'creation_time'),
                ('webm', ['-metadata:s:v', 'title=my clip'], S.webm_problems, 'on a stream: title')):
            with self.subTest(kind):
                plain = make_plain(self.tmp / f'plain.{kind}', kind)
                f = self.tmp / f'named.{kind}'
                subprocess.run([FFMPEG, '-v', 'error', '-y', '-i', str(plain), '-map', '0', '-c', 'copy', *BITEXACT,
                                *tag, str(f)], check=True, capture_output=True)
                self.assertEqual(struct(f.read_bytes()), [])
                self.assertCaught(kind, f.read_bytes(), 'video tag left', needle)
                self.assertEqual(self.clean(f), 0)
                self.assertPasses(kind, f.read_bytes())

    @needs_ffmpeg
    def test_mp4_handler_name_is_caught_and_cleaned(self):
        plain = make_plain(self.tmp / 'plain.mp4', 'mp4')
        f = self.tmp / 'handler.mp4'
        subprocess.run([FFMPEG, '-v', 'error', '-y', '-i', str(plain), '-map', '0', '-c', 'copy', *BITEXACT,
                        '-metadata:s:v', 'handler_name=my phone', str(f)], check=True, capture_output=True)
        self.assertCaught('mp4', f.read_bytes(), 'handler name left in mdia/hdlr')
        self.assertEqual(self.clean(f), 0)
        self.assertPasses('mp4', f.read_bytes())

    @needs_ffmpeg
    def test_cleaning_twice_changes_nothing(self):
        for kind in ('mp4', 'webm'):
            with self.subTest(kind):
                f = make_clip(self.tmp / f'twice.{kind}', kind, '-metadata', 'title=x')
                self.clean(f)
                once = f.read_bytes()
                self.clean(f)
                self.assertEqual(f.read_bytes(), once)

    @needs_ffmpeg
    def test_wrong_bytes_for_the_name_fail(self):
        f = make_clip(self.tmp / 'real.webm', 'webm')
        self.assertCaught('mp4', f.read_bytes(), 'does not read as an mp4')
        self.assertCaught('webm', make_clip(self.tmp / 'real.mp4', 'mp4').read_bytes(), 'does not read as a webm')


# ---- the gates on a throwaway repo ---------------------------------------------------------------------------------

class GitGates(unittest.TestCase):
    def setUp(self):
        self.repo = pathlib.Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.repo)
        self.env = {'PATH': os.environ.get('PATH', ''), 'HOME': str(self.repo), 'GIT_CONFIG_GLOBAL': os.devnull,
                    'GIT_CONFIG_NOSYSTEM': '1', 'LANG': 'C'}
        self.git('init', '-q', '--template=', '-b', 'main', '.')
        self.git('config', 'user.name', 'tester')
        self.git('config', 'user.email', 'tester@users.noreply.github.com')
        self.git('config', 'commit.gpgsign', 'false')
        (self.repo / 'scrub').mkdir()
        shutil.copy(SCRUB, self.repo / 'scrub' / 'scrub.py')
        (self.repo / '.scrub').mkdir()
        (self.repo / '.scrub' / 'denylist.txt').write_text(TERM + '\n')
        (self.repo / '.gitignore').write_text('.scrub\n')
        self.base = self.commit('chore: start', '.gitignore', 'scrub/scrub.py')

    def git(self, *args):
        return subprocess.run(['git', *args], cwd=self.repo, env=self.env, check=True, capture_output=True,
                              text=True).stdout.strip()

    def put(self, rel, data):
        f = self.repo / rel
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_bytes(data)

    def commit(self, msg, *paths):
        self.git('add', '--', *paths)
        self.git('commit', '-q', '-m', msg)
        return self.git('rev-parse', 'HEAD')

    def scrub(self, *args):
        r = subprocess.run([sys.executable, '-I', 'scrub/scrub.py', *args], cwd=self.repo, env=self.env,
                           capture_output=True, text=True)
        self.assertNotIn(TERM, r.stdout.lower())
        return r.returncode, r.stdout

    def test_history_passes_a_clean_picture_in_the_folder_and_refuses_one_outside(self):
        self.put(FOLDER + '/clean.png', png())
        inside = self.commit('test: clean picture in the folder', FOLDER + '/clean.png')
        code, out = self.scrub('--history', f'{self.base}..{inside}')
        self.assertEqual((code, out.strip()), (0, 'scrub --history: clean'))
        self.put('docs/outside.png', png())
        outside = self.commit('test: picture outside the folder', 'docs/outside.png')
        code, out = self.scrub('--history', f'{inside}..{outside}')
        self.assertEqual(code, 1)
        self.assertIn('docs/outside.png: picture or clip outside ' + FOLDER, out)

    def test_history_reads_a_dirty_picture_in_the_folder(self):
        self.put(FOLDER + '/gps.jpg', jpeg(extra=exif([])))
        dirty = self.commit('test: picture with GPS', FOLDER + '/gps.jpg')
        code, out = self.scrub('--history', f'{self.base}..{dirty}')
        self.assertEqual(code, 1)
        self.assertIn('APP1 (EXIF, GPS or XMP); run python3 scrub/scrub.py --clean-media ' + FOLDER + '/gps.jpg', out)
        self.put(FOLDER + '/x.gif', b'GIF89a\x01\x00\x01\x00\x00\x00\x00;')
        gif = self.commit('test: other binary type', FOLDER + '/x.gif')
        code, out = self.scrub('--history', f'{dirty}..{gif}')
        self.assertEqual(code, 1)
        self.assertIn('binary file type .gif is not allowed', out)

    def test_staged_refuses_then_accepts_after_clean_media(self):
        rel = FOLDER + '/word.png'
        self.put(rel, png(extra=[(b'tEXt', b'Comment\x00 ' + TERM.encode() + b' ')]))
        self.git('add', rel)
        code, out = self.scrub('--staged')
        self.assertEqual(code, 1)
        self.assertIn('text chunk tEXt; run python3 scrub/scrub.py --clean-media ' + rel, out)
        self.assertIn('denied term', out)
        code, out = self.scrub('--clean-media', rel)
        self.assertEqual((code, out.strip()), (0, rel + ': cleaned; the gate accepts it'))
        code, out = self.scrub('--staged')
        self.assertEqual(code, 1)  # the index still holds the old bytes: the gate reads what will be committed
        self.git('add', rel)
        self.assertEqual(self.scrub('--staged'), (0, 'scrub --staged: clean\n'))
        self.put('elsewhere.jpg', jpeg())
        self.git('add', 'elsewhere.jpg')
        code, out = self.scrub('--staged')
        self.assertEqual(code, 1)
        self.assertIn('elsewhere.jpg: picture or clip outside', out)

    def test_staged_and_history_hold_the_look_folder_to_still_webp(self):
        self.put('package/hall/part.webp', still())
        good = self.commit('feat: a part of the look', 'package/hall/part.webp')
        self.assertEqual(self.scrub('--history', f'{self.base}..{good}')[0], 0)
        for rel, data in (('package/other/part.webp', still()), ('package/hall/exif.webp', still(tail=riff_chunk(b'EXIF', b'x'))),
                          ('package/hall/word.webp', still(body=VP8 + b' ' + TERM.encode() + b' '))):
            with self.subTest(rel):
                self.put(rel, data)
                self.git('add', rel)
                code, out = self.scrub('--staged')
                self.assertEqual(code, 1)
                self.assertIn(rel, out)
                bad = self.commit('test: a bad part', rel)
                code, out = self.scrub('--history', f'{bad}~1..{bad}')
                self.assertEqual(code, 1)
                self.assertIn(rel, out)
                self.git('reset', '-q', '--hard', good)

    def test_path_mode_reads_pictures_too(self):
        self.put(FOLDER + '/ok.jpg', jpeg())
        self.put(FOLDER + '/note.jpg', jpeg(extra=seg(0xFE, b'a comment')))
        code, out = self.scrub()
        self.assertEqual(code, 1)
        self.assertIn('note.jpg: metadata left: COM (comment)', out)
        self.assertNotIn('ok.jpg', out)


if __name__ == '__main__':
    unittest.main()
