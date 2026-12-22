"""Checks the prompt package in package/: data shapes, looks, skills, privacy defaults, plain text."""
import json
import pathlib
import re
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
PKG = ROOT / 'package'
STATES = {'working', 'asks', 'done', 'stuck', 'unknown'}
TOKENS = ['--cc-bg', '--cc-panel', '--cc-deep', '--cc-line', '--cc-text', '--cc-muted', '--cc-accent', '--cc-ask',
          '--cc-good', '--cc-bad', '--cc-ink', '--cc-air', '--cc-air-text', '--cc-chat-1', '--cc-chat-2', '--cc-chat-3',
          '--cc-chat-4', '--cc-chat-5', '--cc-chat-6', '--cc-title-font', '--cc-body-font',
          '--cc-title-case', '--cc-title-spacing']
PAIRS = [('--cc-text', '--cc-bg'), ('--cc-text', '--cc-panel'), ('--cc-muted', '--cc-bg'), ('--cc-muted', '--cc-panel'),
         ('--cc-ink', '--cc-accent'), ('--cc-ink', '--cc-ask'), ('--cc-ink', '--cc-good'), ('--cc-ink', '--cc-bad'),
         ('--cc-accent', '--cc-bg')]
PIECES = {'popout': {'needs-you', 'rooms', 'traffic', 'queue', 'air-preview', 'float'}, 'overlay': {'header', 'helpers', 'pictures', 'lines'}}
TEXT = {'.md', '.js', '.css', '.html', '.svg', '.json'}


def call(path, name):
    """The JSON value passed to CC.<name>(...) in a package data file."""
    src = re.sub(r'/\*.*?\*/', '', path.read_text(encoding='utf-8'), flags=re.S).strip()
    m = re.fullmatch(r'CC\.%s\((.*)\);' % re.escape(name), src, flags=re.S)
    if not m:
        raise AssertionError(f'{path.relative_to(ROOT)} must hold one call CC.{name}(...);')
    return json.loads(m.group(1))


def hex_rgba(value):
    value = value.strip()
    m = re.fullmatch(r'#([0-9a-fA-F]{6})', value)
    if m:
        h = m.group(1)
        return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 1.0
    m = re.fullmatch(r'rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\s*\)', value)
    if m:
        return int(m.group(1)), int(m.group(2)), int(m.group(3)), float(m.group(4))
    raise AssertionError(f'not a color: {value}')


def over(top, under):
    a = top[3]
    return tuple(top[i] * a + under[i] * (1 - a) for i in range(3)) + (1.0,)


def ratio(a, b):
    def lum(c):
        f = [(v / 255) / 12.92 if v / 255 <= 0.03928 else ((v / 255 + 0.055) / 1.055) ** 2.4 for v in c[:3]]
        return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]
    x, y = lum(a), lum(b)
    return (max(x, y) + 0.05) / (min(x, y) + 0.05)


def contrast_problems(v):
    """Every text pair at 4.5 and every room sign at 3. A color is laid over its background first,
    so a see-through color cannot pass."""
    out, black = [], (0, 0, 0, 1.0)
    for fg, bg in PAIRS:
        under = over(hex_rgba(v[bg]), black)
        r = ratio(over(hex_rgba(v[fg]), under), under)
        if r < 4.5:
            out.append(f'{fg} on {bg} is {r:.2f}')
    panel = over(hex_rgba(v['--cc-panel']), black)
    for sign in ('--cc-ask', '--cc-bad', '--cc-good'):
        r = ratio(over(hex_rgba(v[sign]), panel), panel)
        if r < 3.0:
            out.append(f'the room sign {sign} on --cc-panel is {r:.2f}')
    air = hex_rgba(v['--cc-air'])
    if air[3] >= 1.0:
        out.append('--cc-air must be see-through')
    for under in ((0, 0, 0, 1.0), (255, 255, 255, 1.0)):
        back = over(air, under)
        for t in ['--cc-air-text'] + [f'--cc-chat-{i}' for i in range(1, 7)]:
            r = ratio(over(hex_rgba(v[t]), back), back)
            if r < 4.5:
                out.append(f'{t} over {under[:3]} is {r:.2f}')
    return out


def look_values(path):
    body = path.read_text(encoding='utf-8')
    return dict(re.findall(r'(--cc-[a-z0-9-]+):\s*([^;]+);', body))


PICTURE = re.compile(r'(sample|board)/pictures/[A-Za-z0-9][A-Za-z0-9._-]{0,80}\.(png|jpe?g|gif|webp|webm|mp4)', re.I)
KINDS = {'note', 'picture', 'page', 'file'}


def picture_problems(src):
    """A picture path must stay inside the package pictures folders and exist."""
    if not isinstance(src, str) or not PICTURE.fullmatch(src) or '..' in src:
        return [f'picture path not allowed: {src!r}']
    if not (PKG / src).is_file():
        return [f'picture missing: {src}']
    return []


def feed_problems(feed):
    out = []
    if feed.get('sample') is not True:
        out.append('the sample feed must say sample: true')
    if not isinstance(feed.get('loop_sec'), (int, float)) or feed['loop_sec'] <= 0:
        out.append('loop_sec must be above 0')
    threads = feed.get('threads') or []
    if not threads:
        out.append('the sample has no threads')
    ids = [t.get('id') for t in threads]
    if len(ids) != len(set(ids)):
        out.append('thread ids repeat')
    for t in threads:
        if t.get('state') not in STATES:
            out.append(f'{t.get("id")}: state {t.get("state")!r}')
        if t.get('state') == 'asks' and not t.get('question'):
            out.append(f'{t.get("id")}: asks without a question')
        for m in t.get('makes') or []:
            out += picture_problems(m.get('src'))
    for e in feed.get('events') or []:
        if e.get('thread') not in ids:
            out.append(f'event for unknown thread {e.get("thread")!r}')
        if not isinstance(e.get('t'), (int, float)) or not 0 <= e['t'] < feed.get('loop_sec', 0):
            out.append(f'event time {e.get("t")!r} is outside the loop')
        change = e.get('set') or {}
        if 'state' in change and change['state'] not in STATES:
            out.append(f'event state {change["state"]!r}')
        for m in change.get('makes') or []:
            out += picture_problems(m.get('src'))
    return out


def sample_onair_problems(onair, projects):
    out = []
    if onair.get('sample') is not True:
        out.append('the sample on-air file must say sample: true')
    released = onair.get('projects') or []
    if not released:
        out.append('the sample releases nothing, so the overlay sample would show nothing')
    if len(released) >= len(projects):
        out.append('the sample must keep some projects off air')
    names = [r.get('name') for r in released]
    if len(names) != len(set(names)) or not all(isinstance(n, str) and n.strip() for n in names):
        out.append('every released project needs its own on-air name')
    for r in released:
        if r.get('project') not in projects:
            out.append(f'released project {r.get("project")!r} is not in the sample')
        if r.get('picture') is not None:
            out += picture_problems(r['picture'])
    return out


def settings_problems(s, looks):
    out = []
    if not isinstance(s.get('name'), str) or not s['name'].strip():
        out.append('name must be set')
    if s.get('look') not in looks:
        out.append(f'look {s.get("look")!r} is not in looks.js')
    for key, low in (('stale_min', 0), ('refresh_sec', 1)):
        v = s.get(key)
        if not isinstance(v, (int, float)) or isinstance(v, bool) or v < low or (key == 'stale_min' and v == 0):
            out.append(f'{key} {v!r} is too small')
    pieces = s.get('pieces') or {}
    for page, allowed in PIECES.items():
        got = pieces.get(page)
        if not isinstance(got, list) or not set(got) <= allowed:
            out.append(f'pieces.{page} has a piece that does not exist')
        elif set(got) != allowed:
            out.append(f'pieces.{page} must list every piece in the package default')
    o = s.get('overlay') or {}
    if o.get('corner') not in {'top-left', 'top-right', 'bottom-left', 'bottom-right'}:
        out.append('overlay.corner')
    for key in ('x', 'y'):
        if not isinstance(o.get(key), (int, float)) or o[key] < 0:
            out.append(f'overlay.{key}')
    if not isinstance(o.get('width'), (int, float)) or o['width'] < 200:
        out.append('overlay.width')
    return out


def look_problems(text, look_id):
    """A look holds one rule, :root[data-look="id"], that sets every --cc- value and nothing else.
    The default look, Blaze, may also name :root, so a page with no data-look still has every value."""
    body = re.sub(r'/\*.*?\*/', '', text, flags=re.S).strip()
    if look_id == 'blaze':
        body = re.sub(r'^:root,\s*', '', body)  # Blaze is also the look of a page with no data-look
    m = re.fullmatch(r':root\[data-look="([a-z0-9-]+)"\]\s*\{([^{}]*)\}', body)
    if not m:
        return ['a look must be one rule :root[data-look="<id>"] { ... } and nothing else']
    out = [] if m.group(1) == look_id else [f'the rule names {m.group(1)}, the file is {look_id}']
    decls = [d.strip() for d in m.group(2).split(';') if d.strip()]
    names = []
    for d in decls:
        name = d.split(':', 1)[0].strip()
        if name not in TOKENS:
            out.append(f'{name} is not a look value')
        if re.search(r'url\(|@import|expression\(', d, re.I):
            out.append(f'{name} loads something')
        names.append(name)
    out += [f'{t} is missing' for t in TOKENS if t not in names]
    return out


class PlainText(unittest.TestCase):
    def test_package_files_are_ascii(self):
        for p in PKG.rglob('*'):
            if p.is_file() and p.suffix in TEXT:
                data = p.read_bytes()
                self.assertTrue(data.isascii(), f'{p.relative_to(ROOT)} has a non ASCII character')

    def test_guide_links_open_separately(self):
        for page in ('overview.html','package/overview.html','package/studio.html','package/desk.html'):
            text = (ROOT / page).read_text()
            links = re.findall(r'<a [^>]*href="[^"]*docs/[^"]+"[^>]*>', text)
            self.assertTrue(links, page)
            for tag in links:
                self.assertIn('target="_blank" rel="noopener" referrerpolicy="no-referrer"', tag)
                self.assertIn('href="https://github.com/bizkutzngrvy/swarm-cam/blob/main/docs/', tag)

    def test_no_web_addresses_in_package_code(self):
        for p in PKG.rglob('*'):
            if p.is_file() and p.suffix in {'.js', '.css', '.html', '.svg', '.json'}:
                text = p.read_text(encoding='utf-8').replace('http://www.w3.org/2000/svg', '')
                # Only an explicit click on a detached guide link may leave the computer.
                if p.name in {'desk.html', 'studio.html', 'overview.html'}:
                    text = re.sub(r'<a (?:class="inline" )?target="_blank" rel="noopener" referrerpolicy="no-referrer" '
                                  r'href="https://github[.]com/bizkutzngrvy/swarm-cam/blob/main/docs/'
                                  r'(?:guide|stack|studio)[.]md(?:#[a-z-]+)?">', '', text)
                self.assertNotRegex(text, r'https?://', f'{p.relative_to(ROOT)} names a web address')


class Sample(unittest.TestCase):
    def setUp(self):
        self.feed = json.loads((PKG / 'sample' / 'feed.json').read_text(encoding='utf-8'))

    def test_feed_js_is_feed_json(self):
        self.assertEqual(call(PKG / 'sample' / 'feed.js', 'feed'), self.feed)

    def test_marked_as_sample(self):
        self.assertIs(self.feed['sample'], True)
        self.assertIs(call(PKG / 'sample' / 'onair.js', 'onair')['sample'], True)

    def test_feed_is_valid(self):
        self.assertEqual(feed_problems(self.feed), [])

    def test_sample_onair_is_valid(self):
        projects = {t['project'] for t in self.feed['threads']}
        self.assertEqual(sample_onair_problems(call(PKG / 'sample' / 'onair.js', 'onair'), projects), [])


class Defaults(unittest.TestCase):
    def test_onair_starts_empty(self):
        onair = call(PKG / 'onair.js', 'onair')
        self.assertEqual(onair['projects'], [])
        self.assertIsNone(onair['title'])

    def test_board_starts_empty(self):
        self.assertEqual(call(PKG / 'board' / 'agents.js', 'agents'), [])

    def test_settings(self):
        s = call(PKG / 'settings.js', 'settings')
        looks = [l['id'] for l in call(PKG / 'looks' / 'looks.js', 'looks')]
        self.assertEqual(s['look'], 'blaze')
        self.assertEqual(s['name'], 'Swarm Cam')
        self.assertEqual(settings_problems(s, looks), [])


class Looks(unittest.TestCase):
    def test_list_matches_files(self):
        ids = [l['id'] for l in call(PKG / 'looks' / 'looks.js', 'looks')]
        files = sorted(p.stem for p in (PKG / 'looks').glob('*.css'))
        self.assertEqual(sorted(ids), files)
        self.assertEqual(ids[0], 'blaze')

    def test_every_token_and_contrast(self):
        for css in (PKG / 'looks').glob('*.css'):
            v = look_values(css)
            self.assertEqual(look_problems(css.read_text(encoding='utf-8'), css.stem), [], css.name)
            self.assertEqual(contrast_problems(v), [], css.name)

    def test_see_through_text_fails(self):
        v = look_values(PKG / 'looks' / 'blaze.css')
        v['--cc-chat-1'] = 'rgba(255, 255, 255, 0.01)'
        v['--cc-text'] = 'rgba(255, 255, 255, 0.01)'
        found = ' '.join(contrast_problems(v))
        self.assertIn('--cc-chat-1', found)
        self.assertIn('--cc-text on --cc-bg', found)


class Skills(unittest.TestCase):
    def test_frontmatter(self):
        folders = [p for p in (PKG / 'skills').iterdir() if p.is_dir()]
        self.assertGreaterEqual(len(folders), 9)
        for f in folders:
            text = (f / 'SKILL.md').read_text(encoding='utf-8')
            m = re.match(r'---\nname: (.+)\ndescription: (.+)\n---\n', text)
            self.assertTrue(m, f'{f.name}/SKILL.md needs name and description frontmatter')
            self.assertEqual(m.group(1), f.name)
            self.assertLessEqual(len(m.group(2)), 1024)

    def test_pack_skills(self):
        packs = PKG / 'packs'
        self.assertTrue((packs / 'README.md').is_file())
        skills = sorted(packs.glob('*/skills/*/SKILL.md'))
        self.assertGreaterEqual(len(skills), 10)
        for p in skills:
            text = p.read_text(encoding='utf-8')
            m = re.match(r'---\nname: (.+)\ndescription: (.+)\n---\n', text)
            self.assertTrue(m, f'{p} needs name and description frontmatter')
            self.assertEqual(m.group(1), p.parent.name)
            for part in ('## Do', '## Gate', '## Show the person and ask', '## Review loop', '## Leave behind', '## Never'):
                self.assertIn(part, text, f'{p.parent.name} misses {part}')
        for pack in [d for d in packs.iterdir() if d.is_dir()]:
            self.assertTrue((pack / 'PACK.md').is_file(), pack.name)


class Prompts(unittest.TestCase):
    def test_start_names_files_that_exist(self):
        start = (PKG / 'START.md').read_text(encoding='utf-8')
        for ref in re.findall(r'`((?:prompts|looks|skills|checks|reader|packs)/[^`*]+\.(?:md|html))`', start):
            self.assertTrue((PKG / ref).is_file(), ref)

    def test_one_content_policy(self):
        contract = (PKG / 'CONTRACT.md').read_text(encoding='utf-8')
        line = re.search(r'<meta http-equiv="Content-Security-Policy"[^>]+>', contract).group(0)
        for html in list((PKG / 'checks').glob('*.html')) + [PKG / 'reader' / 'reader.html']:
            self.assertIn(line, html.read_text(encoding='utf-8'), html.name)
        policy = re.search(r'content="([^"]+)"', line).group(1)
        checks = (PKG / 'checks' / 'page-checks.js').read_text(encoding='utf-8')
        parts = re.search(r'var POLICY = ((?:"[^"]*"\s*\+?\s*)+);', checks).group(1)
        self.assertEqual(''.join(re.findall(r'"([^"]*)"', parts)), policy, 'page-checks.js must test the same policy')

    def test_start_copies_the_reader(self):
        start = (PKG / 'START.md').read_text(encoding='utf-8')
        self.assertIn('`reader`', start)
        self.assertIn('`pictures`', start)
        self.assertTrue((PKG / 'pictures' / 'README.md').is_file())
        self.assertTrue((PKG / 'board' / 'pictures' / 'README.md').is_file())
        for f in ('reader.html', 'reader.js', 'use-reader.js'):
            self.assertTrue((PKG / 'reader' / f).is_file(), f)



class CheckersCatchMistakes(unittest.TestCase):
    """The checks above must fail on broken input, or they prove nothing."""

    def setUp(self):
        self.feed = json.loads((PKG / 'sample' / 'feed.json').read_text(encoding='utf-8'))
        self.onair = call(PKG / 'sample' / 'onair.js', 'onair')
        self.settings = call(PKG / 'settings.js', 'settings')
        self.projects = {t['project'] for t in self.feed['threads']}
        self.blaze = (PKG / 'looks' / 'blaze.css').read_text(encoding='utf-8')

    def changed(self, value, edit):
        value = json.loads(json.dumps(value))
        edit(value)
        return value

    def test_bad_feed(self):
        cases = {
            'state': lambda f: f['threads'][0].update(state='busy'),
            'event state': lambda f: f['events'][0]['set'].update(state='busy'),
            'event time': lambda f: f['events'][0].update(t=f['loop_sec']),
            'unknown thread': lambda f: f['events'][0].update(thread='nobody'),
            'path out': lambda f: f['threads'][0].update(makes=[{'kind': 'picture', 'title': 'x', 'src': '../secret.png'}]),
            'web path': lambda f: f['threads'][0].update(makes=[{'kind': 'picture', 'title': 'x', 'src': 'C:/x/pictures/a.png'}]),
            'missing picture': lambda f: f['threads'][0].update(makes=[{'kind': 'picture', 'title': 'x', 'src': 'sample/pictures/none.png'}]),
            'not sample': lambda f: f.update(sample=False),
            'repeat id': lambda f: f['threads'].append(dict(f['threads'][0])),
        }
        for name, edit in cases.items():
            self.assertNotEqual(feed_problems(self.changed(self.feed, edit)), [], name)

    def test_bad_sample_onair(self):
        cases = {
            'releases nothing': lambda o: o.update(projects=[]),
            'releases all': lambda o: o.update(projects=[{'project': p, 'name': p, 'picture': None} for p in self.projects]),
            'unknown project': lambda o: o['projects'][0].update(project='Nowhere'),
            'no name': lambda o: o['projects'][0].update(name=' '),
            'picture out': lambda o: o['projects'][0].update(picture='../../x.svg'),
            'not sample': lambda o: o.pop('sample'),
        }
        for name, edit in cases.items():
            self.assertNotEqual(sample_onair_problems(self.changed(self.onair, edit), self.projects), [], name)

    def test_bad_settings(self):
        looks = ['blaze', 'plain']
        cases = {
            'zero refresh': lambda s: s.update(refresh_sec=0),
            'zero stale': lambda s: s.update(stale_min=0),
            'no name': lambda s: s.update(name=''),
            'unknown look': lambda s: s.update(look='neon'),
            'missing piece': lambda s: s['pieces']['overlay'].remove('lines'),
            'unknown piece': lambda s: s['pieces']['popout'].append('chat'),
            'corner': lambda s: s['overlay'].update(corner='middle'),
            'width': lambda s: s['overlay'].update(width=10),
        }
        for name, edit in cases.items():
            self.assertNotEqual(settings_problems(self.changed(self.settings, edit), looks), [], name)

    def test_bad_looks(self):
        cases = {
            'extra rule': self.blaze + '\n.panel { display: none; }\n',
            'hides things': self.blaze.replace('--cc-muted:', 'display: none; --cc-muted:'),
            'loads a font': self.blaze.replace('--cc-title-font: ', '--cc-title-font: url(x.woff2), '),
            'missing value': re.sub(r'\n\s*--cc-muted:[^;]+;', '', self.blaze),
            'wrong id': self.blaze,
        }
        for name, text in cases.items():
            self.assertNotEqual(look_problems(text, 'slime' if name == 'wrong id' else 'blaze'), [], name)


class Reader(unittest.TestCase):
    def test_tool_names_stay_whole(self):
        import shutil
        import subprocess
        node = shutil.which('node')
        if not node:
            self.skipTest('node is not installed')
        r = subprocess.run([node, str(ROOT / 'tests' / 'node' / 'reader_tools.mjs'), str(PKG / 'reader' / 'use-reader.js')],
                           capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)


if __name__ == '__main__':
    unittest.main()
