// The page's side of the open line, run without a browser: what it shows when news comes late, twice or not at all.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const CODE = fs.readFileSync(new URL('../../package/workspace.js', import.meta.url), 'utf8');
const feed = (run, rev, title = 'T' + rev) => ({ live: true, at: new Date().toISOString(), version: '1', run, rev,
  sources: ['Claude Code', 'Codex'].map(tool => ({ tool, state: 'ok', found: 1, shown: 1, note: '' })), threads: [{ id: 'a', tool: 'Codex', title, state: 'asks', question: { text: 'Go?' } }] });
const tick = async () => { for (let i = 0; i < 20; i++) await null; };

function page({ stream = true, follower = false, share = true } = {}) {
  const p = { follower, shown: [], polls: [], lines: [], at: 1000, reconnects: 0, timers: [], sent: [] };
  const node = () => ({ classList: { add() {}, toggle() {} }, dataset: {}, replaceChildren() {}, append() {} });
  class EventSource { constructor() { this.on = {}; this.readyState = 1; p.lines.push(this); } addEventListener(k, f) { this.on[k] = f; } close() { this.closed = true; } }
  class BroadcastChannel { constructor() { if (!share) throw Error('no'); p.channel = this; } postMessage(x) { p.sent.push(x); } close() {} }
  const world = {
    URLSearchParams, JSON, AbortController, performance: { now: () => p.at }, document: { body: node(), getElementById: node, createElement: node, addEventListener: (_, f) => { p.look = f; }, removeEventListener() {} },
    location: { protocol: 'http:', hostname: '127.0.0.1', search: '?live' }, BroadcastChannel,
    navigator: { locks: { request: async (_, f) => { if (p.follower) return; await f(); } } },
    setInterval: f => { p.beat = f; return 1; }, clearInterval() {}, clearTimeout() {}, setTimeout: (f, ms) => { if (ms === 1000) p.timers.push(f); return 1; },
    fetch: () => new Promise((good, bad) => p.polls.push({ good: x => good({ ok: true, json: async () => x }), bad: () => bad(Error('no')) })),
    CCReader: { start: o => { p.manual = o; return { stop() {}, reconnect() { p.reconnects++; } }; }, clean: { liveThread: x => x } },
  };
  if (stream) world.EventSource = EventSource;
  world.window = world;
  vm.runInNewContext(CODE, world);
  p.feeds = [];
  p.run = world.CCWorkspace.start({ onfeed: f => p.feeds.push(f) && p.shown.push([f.threads[0]?.title ?? null, f.threads[0]?.state ?? null, f.stopped]) });
  p.say = x => p.lines.at(-1).onmessage({ data: JSON.stringify(x) });
  p.last = () => p.shown.at(-1);
  p.wait = ms => { p.at += ms; };
  return p;
}

test('an older answer never covers newer news, and the same news is shown once', async () => {
  const p = page();
  await tick();
  p.wait(10); p.say(feed(1, 5));
  assert.deepEqual(p.last(), ['T5', 'asks', false]);
  const n = p.shown.length;
  p.polls[0].good(feed(1, 4)); await tick();
  p.say(feed(1, 5)); p.say(feed(1, 3));
  assert.equal(p.shown.length, n);
  p.say(feed(1, 6));
  assert.equal(p.shown.length, n + 1);
});

test('a failed request does not wipe a question while the line speaks', async () => {
  const p = page();
  await tick();
  p.wait(10); p.say(feed(1, 5));
  p.polls[0].bad(); await tick();
  assert.deepEqual(p.last(), ['T5', 'asks', false]);
});

test('one missed answer is no stop, two are, and the way back reconnects once', async () => {
  const p = page({ stream: false });
  p.polls[0].good(feed(1, 1)); await tick();
  p.wait(8000); p.beat(); p.polls[1].bad(); await tick();
  assert.equal(p.last()[2], false);
  p.wait(1000); p.timers.at(-1)(); p.polls[2].bad(); await tick();
  assert.equal(p.last()[2], true);
  p.wait(3000); p.beat(); p.polls[3].good(feed(1, 1)); await tick();
  assert.deepEqual([...p.last(), p.reconnects], ['T1', 'asks', false, 1]);
});

test('Swarm Cam started again counts from one and is taken', async () => {
  const p = page();
  await tick();
  p.say(feed(1, 90));
  p.polls[0].good(feed(1, 90)); await tick();
  p.wait(10); p.say(feed(2, 1, 'new'));
  assert.equal(p.last()[0], 'T90', 'a start it does not know is checked first');
  p.polls[1].good(feed(2, 1, 'new')); await tick();
  assert.equal(p.last()[0], 'new');
  p.wait(10); p.say(feed(1, 91, 'retired')); p.channel.onmessage({ data: JSON.stringify(feed(1, 92, 'retired')) });
  p.wait(3000); p.beat();
  for (const q of p.polls.slice(2)) q.good(feed(1, 93, 'retired'));
  await tick();
  assert.equal(p.last()[0], 'new', 'nothing late from the old one');
});

test('a silent line is covered by asking, and asking goes on until the line speaks', async () => {
  const p = page();
  await tick();
  p.polls[0].good(feed(1, 1)); await tick();
  p.say(feed(1, 2));
  p.wait(3000); p.beat(); assert.equal(p.polls.length, 1);
  p.wait(5000); p.beat(); assert.equal(p.polls.length, 2);
  p.polls[1].good(feed(1, 3)); await tick();
  p.wait(3000); p.beat(); assert.equal(p.polls.length, 3);
  assert.equal(p.last()[0], 'T3');
});

test('a refused line is asked for again, and one page passes news to the others', async () => {
  const p = page();
  await tick();
  p.say(feed(1, 1));
  assert.equal(JSON.parse(p.sent[0]).rev, 1);
  p.lines[0].readyState = 2; p.lines[0].onerror();
  p.wait(3000); p.beat(); assert.equal(p.lines.length, 1);
  p.wait(16000); p.beat(); assert.equal(p.lines.length, 2);
  const q = page({ follower: true }); await tick();
  assert.equal(q.lines.length, 0);
  q.channel.onmessage({ data: JSON.stringify(feed(1, 7)) });
  assert.equal(q.last()[0], 'T7');
  q.polls[0].good(feed(1, 7)); await tick();
  const n = q.polls.length;
  q.channel.onmessage({ data: false });
  assert.equal(q.polls.length, n + 1, 'a broken line makes the others ask at once');
});

test('a second tab whose first request fails asks again, whatever the line says', async () => {
  const q = page({ follower: true });
  await tick();
  const sign = () => q.channel.onmessage({ data: JSON.stringify({ run: 1, rev: 4 }) });
  q.wait(3000); sign(); q.wait(600); q.polls[0].bad(); await tick();
  assert.equal(q.polls.length, 2);
  q.polls[1].good(feed(1, 4)); await tick();
  assert.deepEqual(q.last(), ['T4', 'asks', false]);
  const n = q.polls.length;
  q.wait(3000); sign(); q.wait(3000); sign(); q.beat();
  assert.equal(q.polls.length, n, 'in step, so nothing to ask');
  q.channel.onmessage({ data: JSON.stringify({ run: 1, rev: 6 }) });
  assert.equal(q.polls.length, n + 1, 'it missed one');
});

test('a sign of life from another update does not say that all is well', async () => {
  const p = page({ follower: true });
  await tick();
  p.polls[0].good(feed(1, 1)); await tick();
  p.wait(8000); p.beat(); p.polls[1].bad(); await tick(); p.wait(1000); p.timers.at(-1)(); p.polls[2].bad(); await tick();
  assert.equal(p.last()[2], true);
  p.channel.onmessage({ data: JSON.stringify({ run: 2, rev: 1 }) });
  assert.equal(p.last()[2], true);
});

test('without a way to share, a page only asks', async () => {
  const p = page({ share: false });
  await tick();
  assert.equal(p.lines.length, 0);
  p.polls[0].good(feed(1, 1)); await tick();
  p.wait(3000); p.beat();
  assert.equal(p.polls.length, 2);
});

test('a tab that slept looks again when it is seen', async () => {
  const p = page();
  await tick();
  p.say(feed(1, 1)); p.polls[0].good(feed(1, 1)); await tick();
  p.look(); assert.equal(p.polls.length, 1);
  p.wait(60000); p.look(); assert.equal(p.polls.length, 2);
});

test('news that is not whole changes nothing', async () => {
  const p = page();
  await tick();
  p.say(feed(1, 1));
  const n = p.shown.length;
  p.lines[0].onmessage({ data: '{"live":true' }); p.lines[0].onmessage({ data: '{}' });
  assert.equal(p.shown.length, n);
});

test('late news from before the last update does not bring a stopped board back', async () => {
  const p = page({ follower: true });
  await tick();
  p.polls[0].good(feed(4, 8));
  await tick();
  p.wait(8000);
  p.beat();
  p.polls[1].bad();
  await tick();
  p.wait(1000);
  p.timers[0]();
  p.polls[2].bad();
  await tick();
  assert.equal(p.last()[2], true);
  p.channel.onmessage({ data: JSON.stringify({ run: 4, rev: 7 }) });
  p.channel.onmessage({ data: JSON.stringify(feed(4, 7)) });
  assert.equal(p.last()[2], true, 'an older sign of life proves nothing');
  p.channel.onmessage({ data: JSON.stringify({ run: 4, rev: 8 }) });
  assert.deepEqual(p.last(), ['T8', 'asks', false]);
});

test('each thread is old by its own source only, whatever the notes say', async () => {
  const p = page({ stream: false });
  const out = () => JSON.parse(JSON.stringify(p.feeds.at(-1).threads.map(t => [t.id, t.old === true, t.read_at ?? null])));
  const read = ok => p.manual.onfeed({ threads: [{ id: 'm', state: 'asks' }], reads: [{ at: 7, ok }] });
  p.polls[0].good(feed(1, 1)); await tick();
  read(false);
  assert.deepEqual(out(), [['auto/a', false, null], ['manual/m', true, 7]]);
  p.manual.onproblem(['board/agents.js: could not be read'], []);
  read(true);
  assert.deepEqual(out(), [['auto/a', false, null], ['manual/m', false, null]]);
  p.wait(8000); p.beat(); p.polls[1].bad(); await tick(); p.timers.at(-1)(); p.polls[2].bad(); await tick();
  assert.deepEqual(out().map(t => t[1]), [true, false]);
  assert.ok(out()[0][2] > 0, 'with the time of the last good answer');
});
