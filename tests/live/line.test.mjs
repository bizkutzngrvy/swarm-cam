// The open line: news at once, once, in order, and without piling up.
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Line } from '../../live/line.mjs';
import { createServer, listen } from '../../live/server.mjs';
import { Watch } from '../../live/watch.mjs';
import { MIN, c, claude, codex, uuid, world, x } from './make.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const wait = ms => new Promise(done => setTimeout(done, ms));
async function until(what, ms = 8000) { for (const end = Date.now() + ms; Date.now() < end; await wait(10)) if (what()) return; assert.fail('waited too long: ' + what); }

async function serve(t, w, o) {
  const feed = w.feed(o), server = createServer({ root: ROOT, feed, version: '9.9.9' }), port = await listen(server, 0);
  t.after(() => new Promise(done => { server.close(done); server.closeAllConnections(); }));
  const open = (more = {}, method = 'GET') => new Promise((done, fail) => {
    const page = { news: [], still: 0 };
    const req = http.request({ host: '127.0.0.1', port, path: '/live/events', method, agent: false, headers: { host: `127.0.0.1:${port}`, ...more } }, res => {
      let text = '';
      Object.assign(page, { code: res.statusCode, headers: res.headers, res, close: () => req.destroy() });
      res.setEncoding('utf8');
      res.on('error', () => {});
      res.on('end', () => { page.ended = true; });
      res.on('data', d => {
        text += d;
        for (let i; (i = text.indexOf('\n\n')) >= 0; text = text.slice(i + 2)) {
          const part = text.slice(0, i);
          if (part.startsWith('event: still')) { page.still++; page.sign = JSON.parse(part.split('data: ')[1]); } else if (part.startsWith('data: ')) page.news.push(JSON.parse(part.slice(6)));
        }
      });
      done(page);
    });
    req.on('error', e => page.code ? null : fail(e));
    t.after(() => req.destroy());
    req.end();
  });
  return { feed, open, port };
}
const add = (file, id, x) => fs.appendFileSync(file, JSON.stringify({ sessionId: id, uuid: uuid(), entrypoint: 'cli', ...x }) + '\n');
const title = p => p.news.at(-1)?.threads[0]?.title;

test('a change comes down the line at once, and nothing comes twice', async t => {
  const w = world(t), { id, file } = claude(w, w.project('shop'), [c.user(Date.now() - MIN, 'Paint the door')]);
  const { open } = await serve(t, w), a = await open(), b = await open();
  assert.match(a.headers['content-type'], /^text\/event-stream/);
  assert.equal(a.headers['cache-control'], 'no-store');
  await until(() => a.news.length && b.news.length);
  await wait(400);
  for (let i = 1; i <= 5; i++) { add(file, id, { type: 'custom-title', customTitle: 'Door ' + i }); await until(() => title(a) === 'Door ' + i && title(b) === 'Door ' + i); }
  for (const p of [a, b]) {
    const revs = p.news.map(n => n.rev);
    assert.deepEqual(revs, [...new Set(revs)].sort((x, y) => x - y), 'numbers only go up');
    assert.equal(new Set(p.news.map(n => n.run)).size, 1);
  }
});

test('question, answer and finish arrive once each and in order', async t => {
  const w = world(t), { id, file } = claude(w, w.project('shop'), [c.user(Date.now() - MIN, 'Paint the door')]);
  const { open } = await serve(t, w), p = await open(), wanted = [];
  await until(() => p.news.length);
  const seen = () => p.news.map(n => n.threads[0]).map(x => x.state + ' ' + (x.question?.text ?? '')).filter((x, i, l) => x !== l[i - 1]);
  const tell = async (word, x) => { add(file, id, x); wanted.push(word); await until(() => seen().at(-1) === word); };
  const start = seen().at(-1);
  for (let i = 0; i < 8; i++) {
    const tool = 'toolu_' + i;
    await tell(`asks Which color ${i}?`, c.use(Date.now(), 'AskUserQuestion', { questions: [{ question: `Which color ${i}?`, options: [] }] }, tool));
    await tell('working ', c.result(Date.now(), tool, 'Red'));
    await tell('done ', c.say(Date.now(), 'Painted.'));
    await tell('working ', c.user(Date.now(), 'Once more ' + i));
  }
  assert.deepEqual(seen(), [start, ...wanted]);
});

test('a burst from many sessions ends in the right state', async t => {
  const w = world(t), cwd = w.project('shop'), list = Array.from({ length: 12 }, (_, i) => claude(w, cwd, [c.user(Date.now() - MIN, 'Job ' + i)]));
  const { open } = await serve(t, w), p = await open();
  await until(() => p.news.length);
  for (let n = 0; n < 1000; n++) { const s = list[n % 12]; add(s.file, s.id, { type: 'custom-title', customTitle: `S${n % 12} step ${n}` }); if (n % 50 === 0) await wait(5); }
  const last = Array.from({ length: 12 }, (_, i) => `S${i} step ${i + 12 * Math.floor((999 - i) / 12)}`).sort();
  await until(() => p.news.at(-1).threads.map(x => x.title).sort().join() === last.join());
});

test('1,000 decisions in both tools: every page ends with exactly what a separate list says', async t => {
  const w = world(t), cwd = w.project('shop'), n = Date.now() - MIN, jobs = [];
  for (let i = 0; i < 6; i++) {
    jobs.push({ name: 'Claude ' + i, tool: 'c', ...claude(w, cwd, [c.user(n, 'Work ' + i)], { name: 'Claude ' + i }) });
    jobs.push({ name: 'Codex ' + i, tool: 'x', ...codex(w, cwd, [x.start(n), x.user(n, 'Work ' + i)], { name: 'Codex ' + i }) });
  }
  const { open } = await serve(t, w), pages = [await open(), await open()], want = new Map();
  await until(() => pages.every(p => p.news.at(-1)?.threads.length === 12));
  const put = (j, line) => j.tool === 'c' ? add(j.file, j.id, line) : fs.appendFileSync(j.file, JSON.stringify(line) + '\n');
  let seed = 11, wrote = 0, drops = 0;
  const any = k => (seed = seed * 16807 % 2147483647) % k;
  for (; wrote < 1000; wrote++) {
    const j = jobs[any(12)], now = Date.now(), text = `Choice ${wrote}?`, claudes = j.tool === 'c';
    if (j.ask) {
      // An open question is answered, or the person stops the work.
      if (any(4)) { put(j, claudes ? c.result(now, j.ask, 'Yes') : x.output(now, j.ask, 'Yes')); want.set(j.name, 'working '); }
      else { put(j, claudes ? c.user(now, '[Request interrupted by user]') : x.abort(now, 'interrupted')); want.set(j.name, 'done '); }
      j.ask = null;
    } else if (want.get(j.name) === 'done ') {
      if (claudes) put(j, c.user(now, 'More ' + wrote)); else { put(j, x.start(now)); put(j, x.user(now, 'More ' + wrote)); }
      want.set(j.name, 'working ');
    } else if (any(5)) {
      j.ask = 'call_' + wrote;
      put(j, claudes ? c.use(now, 'AskUserQuestion', { questions: [{ question: text, options: [] }] }, j.ask) : x.call(now, 'request_user_input', { questions: [{ question: text, options: [] }] }, j.ask));
      want.set(j.name, 'asks ' + text);
    } else { put(j, claudes ? c.say(now, 'Finished.') : x.end(now, 'Finished.')); want.set(j.name, 'done '); }
    if (wrote % 100 === 50) { pages[1].close(); pages[1] = await open(); drops++; }
    if (any(3) === 0) await wait(any(12));
  }
  pages.push(await open());
  const list = m => [...m].sort().map(e => e.join(': ')).join('\n');
  const shows = p => list(new Map((p.news.at(-1)?.threads ?? []).map(r => [r.title, r.state + ' ' + (r.question?.text ?? '')])));
  assert.equal(want.size, 12);
  try { await until(() => pages.every(p => shows(p) === list(want)), 5000); } catch { for (const p of pages) assert.equal(shows(p), list(want)); }
  assert.equal(drops, 10);
  for (const p of pages) { const revs = p.news.map(f => f.rev); assert.deepEqual(revs, [...new Set(revs)].sort((a, b) => a - b)); }
});

test('a page that comes late gets the picture even when nothing changes any more', async t => {
  const w = world(t);
  claude(w, w.project('shop'), [c.user(Date.now() - MIN, 'Paint'), c.use(Date.now() - MIN, 'AskUserQuestion', { questions: [{ question: 'Keep it?', options: [] }] })]);
  let ahead = 0;
  const { open, feed } = await serve(t, w, { now: () => Date.now() + ahead }), a = await open();
  await until(() => a.still > 0);
  ahead = 60000;                                  // the last reading is a minute old now
  const b = await open();
  await until(() => b.news.length);
  assert.equal(b.news[0].threads[0].question.text, 'Keep it?');
  assert.equal(b.news.length, 1);
  assert.deepEqual(a.sign, { run: feed.run, rev: a.news.at(-1).rev });
});

test('what no file change tells is found by the regular reading, and a quiet line gives signs of life', async t => {
  const w = world(t), { id, file } = claude(w, w.project('shop'), [c.user(Date.now() - MIN, 'Paint the door')]);
  const { open } = await serve(t, w, { watch: false, round: 60 }), p = await open();
  await until(() => p.still > 2);
  const before = p.news.length;
  add(file, id, { type: 'custom-title', customTitle: 'Found anyway' });
  await until(() => title(p) === 'Found anyway');
  assert.equal(p.news.length, before + 1);
});

test('a folder that comes later, and one that is replaced, are watched as well', async t => {
  // The regular reading comes late here, so only a watcher can be this quick.
  const w = world(t), { open, feed } = await serve(t, w, { round: 1500 }), p = await open(), cwd = w.project('shop');
  await until(() => p.still > 1);
  const one = claude(w, cwd, [c.user(Date.now() - MIN, 'First job')], { name: 'First' });
  await until(() => title(p) === 'First');
  fs.rmSync(path.join(w.claude, 'projects'), { recursive: true, force: true, maxRetries: 5 });
  await until(() => p.news.at(-1).threads.length === 0);
  const two = claude(w, cwd, [c.user(Date.now() - MIN, 'Second job')], { name: 'Second' });
  await until(() => title(p) === 'Second');
  await until(() => feed.line.watch.on.has(path.join(w.claude, 'projects')));
  const still = p.still;
  await until(() => p.still > still);             // just after a regular reading
  await wait(100);
  add(two.file, two.id, { type: 'custom-title', customTitle: 'Second again' });
  await until(() => title(p) === 'Second again', 1000);
  assert.notEqual(one.id, two.id);
});

test('an old session that wakes up shows without waiting for the full look', async t => {
  const w = world(t), old = Date.now() - 3 * 24 * 60 * MIN, { id, file } = claude(w, w.project('shop'), [c.user(old, 'Long ago')], { at: old });
  claude(w, w.project('farm'), [c.user(Date.now() - MIN, 'Plant the seeds')], { name: 'Today' });
  const { open } = await serve(t, w), p = await open();
  await until(() => title(p) === 'Today');
  await wait(300);
  const from = Date.now();
  add(file, id, c.user(Date.now(), 'Awake again'));
  await until(() => p.news.at(-1).threads.length === 2);
  assert.ok(Date.now() - from < 5000);
});

test('one huge new line does not hold up the neighbor or lose its own question', async t => {
  const w = world(t), cwd = w.project('shop');
  const big = claude(w, cwd, [c.user(Date.now() - MIN, 'Big'), c.use(Date.now() - MIN, 'AskUserQuestion', { questions: [{ question: 'Keep it?', options: [] }] }, 'toolu_big')]);
  const small = claude(w, w.project('farm'), [c.user(Date.now() - MIN, 'Small')], { name: 'Small' });
  const { open } = await serve(t, w), p = await open();
  await until(() => p.news.length);
  fs.appendFileSync(big.file, JSON.stringify({ type: 'progress', data: 'x'.repeat(30 * 1024 * 1024) }) + '\n');
  add(small.file, small.id, { type: 'custom-title', customTitle: 'Small moved' });
  await until(() => p.news.at(-1).threads.some(x => x.title === 'Small moved'));
  await wait(300);
  assert.equal(p.news.at(-1).threads.find(x => x.question)?.question.text, 'Keep it?');
});

test('the line is as closed as the feed', async t => {
  const w = world(t), { open, port } = await serve(t, w);
  for (const h of [{ host: 'evil.example' }, { origin: 'http://evil.example' }, { 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'cors' }]) assert.equal((await open(h)).code, 403);
  assert.equal((await open({ origin: `http://127.0.0.1:${port}`, 'sec-fetch-site': 'same-origin' })).code, 200);
  const head = await open({}, 'HEAD');
  assert.equal(head.code, 200);
  await until(() => { head.res.resume(); return head.ended; });
  assert.equal((await open({}, 'POST')).code, 405);
});

test('pages come and go: at most 16 lines, and no work when nobody looks', async t => {
  const w = world(t), { open, feed } = await serve(t, w), pages = [];
  for (let i = 0; i < 16; i++) pages.push(await open());
  const extra = await open();
  assert.equal(extra.code, 503);
  assert.equal([...feed.followers].length, 1, 'all pages share one reading');
  pages[0].close();
  await until(() => feed.followers.size === 1);
  let again;
  for (let i = 0; i < 50 && again?.code !== 200; i++) { await wait(20); again = await open(); }
  assert.equal(again.code, 200);
  for (const p of [...pages, again]) p.close();
  await until(() => feed.followers.size === 0 && feed.line === null);
  for (let i = 0; i < 30; i++) (await open()).close();
  await until(() => feed.followers.size === 0 && feed.line === null);
});

test('a page that does not take its news keeps one picture waiting, then is let go', async () => {
  let each;
  const line = new Line({ follow: f => { each = f; return () => { each = null; }; }, current: () => null, refresh: () => new Promise(() => {}) }, { stuck: 60 });
  const res = Object.assign(new EventEmitter(), { got: [], ok: false, writeHead() {}, flushHeaders() {}, write(x) { this.got.push(x); return this.ok; }, destroy() { this.gone = true; this.emit('close'); } });
  assert.equal(line.add(res), true);
  for (let i = 0; i < 100; i++) each('{"rev":' + i + '}');
  assert.equal(res.got.length, 1);
  res.ok = true;
  res.emit('drain');
  assert.deepEqual(res.got, ['data: {"rev":0}\n\n', 'data: {"rev":99}\n\n']);
  res.ok = false;
  each('{"rev":100}');
  await until(() => res.gone);
  assert.equal(line.pages.size, 0);
  assert.equal(each, null);
});

test('only one reading at a time, and a failed one does not end the line', async t => {
  const w = world(t), feed = w.feed({ round: 30, watch: false }), read = feed.read.bind(feed);
  let now = 0, most = 0, n = 0;
  feed.read = async () => { most = Math.max(most, ++now); await wait(5); now--; if (++n % 3 === 0) throw Error('locked'); return read(); };
  let still = 0;
  const end = feed.follow((_, s) => { if (s) still++; });
  t.after(end);
  for (let i = 0; i < 40; i++) { feed.last = null; feed.json().catch(() => {}); await wait(5); }
  await until(() => still > 5);
  assert.equal(most, 1);
});

test('a watcher that cannot start or breaks is tried again', t => {
  const w = world(t), made = [];
  let broken = true;
  const watch = new Watch(() => [{ dir: w.dir, deep: true, wanted: () => true, folders: () => [] }], () => {}, { whole: true, watch: () => {
    if (broken) throw Object.assign(Error('full'), { code: 'ENOSPC' });
    const x = Object.assign(new EventEmitter(), { close() { this.closed = true; } });
    made.push(x);
    return x;
  } });
  watch.tend();
  assert.equal(watch.on.size, 0);
  broken = false;
  watch.tend(); watch.tend();
  assert.equal(made.length, 1);
  made[0].emit('error', Error('gone'));
  assert.equal(made[0].closed, true);
  watch.tend();
  assert.equal(made.length, 2);
  made[0].emit('error', Error('late'));
  assert.equal(watch.on.size, 1, 'a late error leaves the new watcher alone');
  watch.close();
  assert.equal(made[1].closed, true);
});

test('folder by folder, as on Linux, a change is seen too', { skip: process.platform === 'win32' }, async t => {
  const w = world(t), dir = path.join(w.dir, 'a', 'b'), hits = [];
  fs.mkdirSync(dir, { recursive: true });
  const watch = new Watch(() => [{ dir: path.join(w.dir, 'a'), deep: true, wanted: n => n.endsWith('.jsonl'), folders: () => [dir] }], f => hits.push(f), { whole: false });
  t.after(() => watch.close());
  watch.tend();
  assert.equal(watch.on.size, 2);
  await wait(200);
  fs.writeFileSync(path.join(dir, 'x.jsonl'), '1\n');
  await until(() => hits.includes(path.join(dir, 'x.jsonl')));
});
