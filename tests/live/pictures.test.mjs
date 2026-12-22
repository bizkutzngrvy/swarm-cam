import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { Projects, sniff } from '../../live/pictures.mjs';
import { MIN, c, claude, clip, codex, jpg, mp4, png, world, x } from './make.mjs';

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
  assert.deepEqual(sniff(jpg(512, 256)), { ext: 'jpg', width: 512, height: 256 });
  assert.equal(sniff(mp4()).ext, 'mp4');
  const gif = Buffer.concat([Buffer.from('GIF89a'), Buffer.from([0x40, 1, 0xf0, 0, 0, 0, 0, 0x2c]), Buffer.alloc(40), Buffer.from([0x3b])]);
  assert.deepEqual(sniff(gif), { ext: 'gif', width: 320, height: 240 });
  const webp = Buffer.alloc(200);
  webp.write('RIFF', 0); webp.writeUInt32LE(192, 4); webp.write('WEBPVP8X', 8); webp.writeUInt32LE(10, 16); webp.writeUIntLE(639, 24, 3); webp.writeUIntLE(359, 27, 3);
  assert.deepEqual(sniff(webp), { ext: 'webp', width: 640, height: 360 });
});

test('a link to the home folder, or the home folder with a dot, is never searched', { skip: process.platform === 'win32' }, async t => {
  const w = world(t), home = path.join(w.dir, 'home');
  w.file(path.join(home, 'Private', 'family.png'), png(), n - 5 * MIN);
  w.file(path.join(home, 'Desktop', 'desk.png'), png(640, 360, 4100), n - 5 * MIN);
  fs.mkdirSync(w.work, { recursive: true });
  fs.symlinkSync(home, path.join(w.work, 'game'));
  fs.symlinkSync(path.join(home, 'Desktop'), path.join(w.work, 'kite'));
  fs.symlinkSync(w.dir, path.join(w.work, 'above'));
  const folders = [path.join(w.work, 'game'), home + '/.', home + '//', home + '/Desktop/..', path.join(w.work, 'game', 'Private', '..'), path.join(w.work, 'kite'), path.join(w.work, 'above')];
  for (const d of folders) assert.equal(new Projects(home).of(d).broad, true, d);
  for (const d of folders.slice(0, 5)) assert.equal(new Projects(home).of(d).name, 'Home folder', d);
  const f = w.feed(), looked = [];
  const scan = f.pictures.scan;
  f.pictures.scan = (...a) => { looked.push(a[0]); return scan.apply(f.pictures, a); };
  for (const d of folders) session(w, d);
  assert.ok((await w.read(f)).threads.every(x => !x.makes.length));
  assert.deepEqual(looked, []);
  fs.mkdirSync(path.join(home, '.git'));
  for (const d of folders.slice(0, 6)) assert.equal(new Projects(home).of(d).broad, true, 'git ' + d);
  const linked = path.join(w.dir, 'to-home');
  fs.symlinkSync(home, linked);
  assert.equal(new Projects(linked).of(home).broad, true);
  assert.equal(new Projects(home).of(path.join(home, 'Private')).broad, false);
});

test('a file with the right first bytes and then something else is not a picture', async t => {
  const words = Buffer.from('PRIVATE WORDS '.repeat(2000));
  const heads = { jpg: [0xff, 0xd8, 0xff], jpg2: [0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0], png: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], gif: [...Buffer.from('GIF89a')], webp: [...Buffer.from('RIFF0000WEBPVP8 ')], webm: [0x1a, 0x45, 0xdf, 0xa3], mp4: [0, 0, 0, 24, ...Buffer.from('ftypisom')], mp42: [...Buffer.from('12, ftypisom')] };
  const w = world(t), dir = w.project('game');
  for (const [name, head] of Object.entries(heads)) {
    const b = Buffer.concat([Buffer.from(head), words]);
    assert.equal(sniff(b), null, name);
    w.file(path.join(dir, name + '.' + name.slice(0, 4).replace(/2$/, '')), b, n - 5 * MIN);
  }
  for (const [name, b] of Object.entries({ png: png(), jpg: jpg(), mp4: mp4() })) assert.equal(sniff(b.subarray(0, name === 'jpg' ? 30 : b.length - 200)), null, 'cut ' + name);
  w.file(path.join(dir, 'long-note.jpg'), jpg(640, 360, 90000, 65000), n - 4 * MIN);
  w.file(path.join(dir, 'film.mp4'), mp4(), n - 3 * MIN);
  session(w, dir);
  assert.deepEqual(labels((await w.read()).threads[0]), ['long note', 'film']);
});

test('the address of a picture ends with the picture, also when size and time stay the same', async t => {
  const w = world(t), dir = w.project('game'), a = w.file(path.join(dir, 'a.png'), png(), n - 5 * MIN), b = w.file(path.join(dir, 'b.png'), png(640, 360, 4100), n - 5 * MIN);
  session(w, dir);
  const f = w.feed(), m = (await w.read(f)).threads[0].makes, name = l => m.find(p => p.label === l).src.split('/').pop();
  const ok = f.pictures.open(name('a'));
  fs.closeSync(ok.fd);
  w.file(a, png(700, 300), n - 5 * MIN);                        // written over
  w.file(b + '.new', png(700, 300, 4100), n - 5 * MIN);          // put in its place
  fs.renameSync(b + '.new', b);
  assert.equal(f.pictures.open(name('a')), null);
  assert.equal(f.pictures.open(name('b')), null);
});

test('a picture that was only looked at is nobody\'s work', async t => {
  const w = world(t), dir = w.project('game'), old = w.file(path.join(dir, 'old.png'), png(), n - 3 * 24 * 60 * MIN);
  session(w, dir, [c.use(n - 4 * MIN, 'Read', { file_path: old })]);
  codex(w, dir, [x.start(n - 9 * MIN), x.user(n - 9 * MIN, 'Look'), x.item(n - 5 * MIN, { type: 'ImageView', path: old }), x.end(n - MIN, 'Done.')]);
  const feed = await w.read();
  assert.deepEqual(feed.threads.map(labels), [[], []]);
});

test('a picture has one owner: who made it, then who named it, then who looked', async t => {
  const w = world(t), dir = w.project('game'), at = n - 5 * MIN, file = f => path.join(dir, f);
  for (const [i, f] of ['named.png', 'made.png', 'seen.png'].entries()) w.file(file(f), png(640, 360, 4000 + i), at);
  const start = m => [c.user(n - m * MIN, 'Part ' + m)], look = f => c.use(n - 4 * MIN, 'Read', { file_path: file(f) });
  claude(w, dir, [...start(50), c.use(n - 6 * MIN, 'Bash', { command: 'render named.png' }), look('named.png'), look('seen.png'), c.say(n - MIN, 'Done.')]);
  claude(w, dir, [...start(40), c.use(n - 6 * MIN, 'Write', { file_path: file('made.png'), content: '' }), look('named.png'), c.say(n - MIN, 'Done.')]);
  claude(w, dir, [...start(30), c.use(n - 6 * MIN, 'Bash', { command: 'open made.png' }), look('named.png'), c.say(n - MIN, 'Done.')]);
  const feed = await w.read(), by = m => labels(feed.threads.find(x => x.title === 'Part ' + m)).sort();
  assert.deepEqual([by(50), by(40), by(30)], [['named', 'seen'], ['made'], []]);
});

test('a picture that comes a little after the last step goes to the last session of the project', async t => {
  const w = world(t), dir = w.project('game'), other = w.project('other');
  claude(w, dir, [c.user(n - 90 * MIN, 'First'), c.say(n - 50 * MIN, 'Done.')]);
  claude(w, dir, [c.user(n - 60 * MIN, 'Second'), c.say(n - 40 * MIN, 'It renders in the background.')]);
  claude(w, other, [c.user(n - 60 * MIN, 'Elsewhere'), c.say(n - 40 * MIN, 'Done.')]);
  w.file(path.join(dir, 'late.png'), png(), n - 27 * MIN);
  w.file(path.join(dir, 'too-late.png'), png(640, 360, 4100), n - 20 * MIN);
  const feed = await w.read(), by = title => labels(feed.threads.find(x => x.title === title));
  assert.deepEqual([by('First'), by('Second'), by('Elsewhere')], [[], ['late'], []]);
  // Another session that names it has the better claim.
  claude(w, dir, [c.user(n - 35 * MIN, 'Third'), c.use(n - 28 * MIN, 'Bash', { command: 'render late.png' }), c.say(n - 26 * MIN, 'Done.')]);
  const again = await w.read(), now = title => labels(again.threads.find(x => x.title === title));
  assert.deepEqual([now('Second'), now('Third')], [[], ['late', 'too late']]);
});

test('a late picture goes to the session that was active last, not to the one that began last', async t => {
  const w = world(t), dir = w.project('game');
  claude(w, dir, [c.user(n - 90 * MIN, 'Long'), c.say(n - 20.5 * MIN, 'It renders in the background.')]);
  claude(w, dir, [c.user(n - 40 * MIN, 'Short'), c.say(n - 21.5 * MIN, 'Done.')]);
  w.file(path.join(dir, 'late.png'), png(), n - 20 * MIN);
  const feed = await w.read(), by = title => labels(feed.threads.find(x => x.title === title));
  assert.deepEqual([by('Long'), by('Short')], [['late'], []]);
});
