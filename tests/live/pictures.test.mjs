import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { sniff } from '../../live/pictures.mjs';
import { MIN, c, claude, clip, codex, png, world, x } from './make.mjs';

const n = Date.now();
const labels = t => t.makes.map(m => m.label);
const session = (w, dir, more = [], o) => claude(w, dir, [c.user(n - 30 * MIN, 'Make a game'), ...more, c.say(n - MIN, 'Done.')], o);

test('the newest pictures of a session, newest last, eight at most', async t => {
  const w = world(t), dir = w.project('game');
  for (let i = 0; i < 12; i++) w.file(path.join(dir, 'renders', `shot-${i}.png`), png(640, 360, 4000 + i), n - (20 - i) * MIN);
  w.file(path.join(dir, 'renders', 'fly.webm'), clip(), n - 2 * MIN);
  w.file(path.join(dir, 'before.png'), png(), n - 600 * MIN);
  session(w, dir);
  const m = (await w.read()).threads[0].makes;
  assert.deepEqual(m.map(p => p.label), ['shot 5', 'shot 6', 'shot 7', 'shot 8', 'shot 9', 'shot 10', 'shot 11', 'fly']);
  assert.equal(m.at(-1).kind, 'video');
  assert.equal(m.at(-1).at_min, -1);
  for (const p of m) { assert.match(p.src, /^live\/pictures\/[0-9a-f]{16}\.(png|webm)$/); assert.ok(p.at_min <= 0); }
  assert.deepEqual(Object.keys(m[0]).sort(), ['at_min', 'id', 'kind', 'label', 'src']);
});

test('small, tiny, false, hidden and dependency files are passed over', async t => {
  const w = world(t), dir = w.project('game'), at = n - 5 * MIN;
  w.file(path.join(dir, 'icon.png'), png(128, 128), at);
  w.file(path.join(dir, 'dot.png'), png(640, 360, 400), at);
  w.file(path.join(dir, 'page.png'), '<!doctype html>' + ' '.repeat(5000), at);
  w.file(path.join(dir, 'draw.svg'), '<svg xmlns="x">' + ' '.repeat(5000), at);
  w.file(path.join(dir, 'draw.png'), '<svg xmlns="x">' + ' '.repeat(5000), at);
  for (const d of ['node_modules/a', '.next', '.git', 'target', '__pycache__', 'a/.hidden']) w.file(path.join(dir, d, 'no.png'), png(), at);
  w.file(path.join(dir, 'good.png'), png(), at);
  const seen = ['node_modules/a/no.png', '.next/no.png', 'icon.png', 'page.png', 'draw.svg'].map(f => c.use(n - 4 * MIN, 'Read', { file_path: path.join(dir, f) }));
  session(w, dir, seen);
  assert.deepEqual(labels((await w.read()).threads[0]), ['good']);
});

test('nothing from outside the project, by path or by link', async t => {
  const w = world(t), dir = w.project('game'), other = w.project('other');
  const secret = w.file(path.join(other, 'secret.png'), png(), n - 5 * MIN);
  w.file(path.join(dir, 'good.png'), png(640, 360, 4100), n - 5 * MIN);
  let linked = [];
  try {
    fs.symlinkSync(secret, path.join(dir, 'link.png'));
    fs.symlinkSync(other, path.join(dir, 'linked'), 'junction');
    linked = [path.join(dir, 'link.png'), path.join(dir, 'linked', 'secret.png')];
  } catch { t.diagnostic('links cannot be made here'); }
  const uses = [secret, path.join(dir, '..', 'other', 'secret.png'), '../other/secret.png', ...linked].map(f => c.use(n - 4 * MIN, 'Write', { file_path: f, content: '' }));
  session(w, dir, [...uses, c.use(n - 4 * MIN, 'Bash', { command: `cp ${secret} ../other/secret.png` })]);
  assert.deepEqual(labels((await w.read()).threads[0]), ['good']);
});

test('two sessions in one project do not show the same picture twice', async t => {
  const w = world(t), dir = w.project('game');
  for (const f of ['left.png', 'right.png', 'free.png']) w.file(path.join(dir, f), png(640, 360, 4000 + f.length), n - 5 * MIN);
  claude(w, dir, [c.user(n - 40 * MIN, 'Left side'), c.use(n - 6 * MIN, 'Bash', { command: 'render left.png' }), c.say(n - MIN, 'Done.')]);
  codex(w, dir, [x.start(n - 30 * MIN), x.user(n - 30 * MIN, 'Right side'), x.item(n - 5 * MIN, { type: 'ImageView', path: path.join(dir, 'right.png') }), x.end(n - MIN, 'Done.')], { meta: { timestamp: new Date(n - 30 * MIN).toISOString() } });
  const feed = await w.read(), by = title => labels(feed.threads.find(t => t.title === title)).sort();
  assert.deepEqual(by('Left side'), ['left']);
  assert.deepEqual(by('Right side'), ['free', 'right']);
});

test('a broad folder is not searched, but a picture the session names is found', async t => {
  const w = world(t), dir = w.project('Desktop', false);
  w.file(path.join(dir, 'private.png'), png(), n - 5 * MIN);
  w.file(path.join(dir, 'film', 'frame.png'), png(640, 360, 4200), n - 5 * MIN);
  session(w, dir, [c.use(n - 6 * MIN, 'Bash', { command: 'render film/frame.png' })]);
  assert.deepEqual(labels((await w.read()).threads[0]), ['frame']);
});

test('a changed picture gets a new name, an unchanged one keeps it', async t => {
  const w = world(t), dir = w.project('game'), file = w.file(path.join(dir, 'latest.png'), png(), n - 5 * MIN);
  session(w, dir);
  let clock = n;
  const f = w.feed({ now: () => clock });
  const src = async () => (await w.read(f)).threads[0].makes[0].src;
  const a = await src();
  clock += 3000;
  assert.equal(await src(), a);
  w.file(file, png(640, 360, 5000), n - 4 * MIN);
  clock += 3000;
  assert.notEqual(await src(), a);
});

test('a file swapped for a link after it was found is not opened', { skip: process.platform === 'win32' }, async t => {
  const w = world(t), dir = w.project('game'), file = w.file(path.join(dir, 'a.png'), png(), n - 5 * MIN), other = w.file(path.join(w.dir, 'other.png'), png(), n);
  session(w, dir);
  const f = w.feed(), name = (await w.read(f)).threads[0].makes[0].src.split('/').pop();
  fs.rmSync(file);
  fs.symlinkSync(other, file);
  assert.equal(f.pictures.open(name), null);
});

test('files are known by their first bytes', () => {
  assert.deepEqual(sniff(png(300, 200)), { ext: 'png', width: 300, height: 200 });
  assert.equal(sniff(clip()).ext, 'webm');
  assert.equal(sniff(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg">')), null);
  assert.equal(sniff(Buffer.from('<!doctype html><html></html>')), null);
  assert.equal(sniff(Buffer.alloc(3)), null);
  const jpg = Buffer.alloc(64);
  Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 17, 8, 1, 0, 2, 0]).copy(jpg);
  assert.deepEqual(sniff(jpg), { ext: 'jpg', width: 512, height: 256 });
});
