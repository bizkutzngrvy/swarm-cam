import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer, listen, range } from '../../live/server.mjs';
import { MIN, SLASH_HOME, c, claude, clip, helper, png, world } from './make.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const n = Date.now();

async function serve(t, w, root = ROOT) {
  const feed = w.feed(), server = createServer({ root, feed, version: '9.9.9' }), port = await listen(server, 0);
  t.after(() => new Promise(done => { server.close(done); server.closeAllConnections(); }));
  /** Raw requests: fetch would tidy the address and refuse the headers under test. */
  const ask = (p, { method = 'GET', headers = {} } = {}) => new Promise((done, fail) => {
    const req = http.request({ host: '127.0.0.1', port, path: p, method, agent: false, headers: { host: `127.0.0.1:${port}`, ...headers } }, res => {
      const parts = [];
      res.on('data', d => parts.push(d));
      res.on('end', () => done({ code: res.statusCode, headers: res.headers, body: Buffer.concat(parts), text: Buffer.concat(parts).toString() }));
    });
    req.on('error', fail);
    req.end();
  });
  return { ask, port, feed, server };
}

test('pages and the feed are served', async t => {
  const s = await serve(t, world(t));
  const home = await s.ask('/');
  assert.deepEqual([home.code, home.headers.location], [302, '/index.html?live']);
  const page = await s.ask('/index.html?live');
  assert.equal(page.code, 200);
  assert.match(page.headers['content-type'], /^text\/html/);
  const feed = await s.ask('/live/feed.json');
  assert.equal(feed.headers['cache-control'], 'no-store');
  const data = JSON.parse(feed.text);
  assert.deepEqual(Object.keys(data), ['live', 'version', 'at', 'sources', 'threads', 'run', 'rev']);
  assert.equal(data.version, '9.9.9');
  const head = await s.ask('/live/feed.json', { method: 'HEAD' });
  assert.deepEqual([head.code, head.body.length], [200, 0]);
  assert.equal(s.server.address().address, '127.0.0.1');
});

test('another host name, another website and other methods are refused', async t => {
  const s = await serve(t, world(t)), us = `http://127.0.0.1:${s.port}`;
  for (const host of ['evil.example', `evil.example:${s.port}`, '127.0.0.1', `127.0.0.1:${s.port + 1}`, `127.0.0.1.evil.example:${s.port}`]) assert.equal((await s.ask('/live/feed.json', { headers: { host } })).code, 403, host);
  assert.equal((await s.ask('/live/feed.json', { headers: { host: `localhost:${s.port}` } })).code, 200);
  for (const origin of ['http://evil.example', 'null', us + '.evil.example', `http://127.0.0.1:${s.port + 1}`]) assert.equal((await s.ask('/live/feed.json', { headers: { origin } })).code, 403, origin);
  assert.equal((await s.ask('/live/feed.json', { headers: { origin: us } })).code, 200);
  for (const method of ['POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH']) assert.equal((await s.ask('/live/feed.json', { method })).code, 405, method);
  for (const p of ['/live/feed.json', '/live/hello.json']) assert.equal((await s.ask(p, { headers: { 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'no-cors' } })).code, 403);
  assert.equal((await s.ask('/live/feed.json', { headers: { 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document' } })).code, 403);
  const any = await s.ask('/live/feed.json');
  assert.equal(any.headers['access-control-allow-origin'], undefined);
  assert.equal(any.headers['cross-origin-resource-policy'], 'same-origin');
  assert.equal(any.headers['x-content-type-options'], 'nosniff');
});

test('board files go to our own reader frame, not to other websites', async t => {
  const s = await serve(t, world(t)), board = '/package/board/agents.js';
  const other = { 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'no-cors', 'sec-fetch-dest': 'script' };
  for (const [page, needs] of [['/package/reader/reader.html?source=board', ['reader.js', '../board/agents.js']], ['/package/stream-reader.html?t=1', ['stream-reader.js', 'onair.js']]]) {
    const at = (await s.ask(page, { headers: { 'sec-fetch-site': 'same-origin', 'sec-fetch-dest': 'iframe' } })).headers.location;
    assert.match(at, /^\/frame\/[0-9a-f]{32}\/package\/.*\?/);
    assert.equal((await s.ask(at, { headers: { 'sec-fetch-site': 'same-origin' } })).code, 200);
    for (const f of needs) assert.equal((await s.ask(new URL(f, 'http://x' + at).pathname, { headers: other })).code, 200, f);
  }
  for (const headers of [other, {}, { ...other, referer: `http://127.0.0.1:${s.port}/` }]) assert.equal((await s.ask(board, { headers })).code, 403);
  for (const p of ['/frame/' + '0'.repeat(32) + board, '/frame' + board]) assert.ok((await s.ask(p, { headers: other })).code >= 400);
  const at = (await s.ask('/package/reader/reader.html')).headers.location.split('/package')[0];
  for (const p of ['/live/feed.json', '/index.html', '/package/../live/feed.json', '/package/../../private.txt']) assert.ok((await s.ask(at + p, { headers: other })).code >= 400, p);
  assert.equal((await s.ask('/index.html', { headers: { 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document' } })).code, 200);
  assert.equal((await s.ask('/index.html', { headers: { 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'iframe' } })).code, 403);
});

test('no way out of the page files', async t => {
  const w = world(t), root = path.join(w.dir, 'app');
  w.file(path.join(root, 'index.html'), 'page');
  w.file(path.join(root, 'package', 'a.js'), 'ok');
  w.file(path.join(root, 'package', '.env.js'), 'PRIVATE');
  w.file(path.join(root, 'live', 'start.js'), 'PRIVATE');
  w.file(path.join(root, 'package.json'), 'PRIVATE');
  w.file(path.join(root, '.git', 'config.txt'), 'PRIVATE');
  w.file(path.join(w.dir, 'private.txt'), 'PRIVATE');
  try { fs.symlinkSync(path.join(w.dir, 'private.txt'), path.join(root, 'package', 'link.txt')); } catch { /* links cannot be made here */ }
  const s = await serve(t, w, root);
  assert.equal((await s.ask('/package/a.js')).text, 'ok');
  for (const p of ['/../private.txt', '/package/../../private.txt', '/%2e%2e/private.txt', '/package/%2e%2e/%2e%2e/private.txt', '/package/..%2f..%2fprivate.txt', '/package/..\\..\\private.txt', '/package/..%5c..%5cprivate.txt', '//private.txt', '/package//a.js',
    '/package/link.txt', '/package/.env.js', '/.git/config.txt', '/live/start.js', '/package.json', '/package/a.js%00.txt', '/package/a.js::$DATA', '/package/a.js.', '/package', '/package/', '/%', '/C:/x.txt', path.join(w.dir, 'private.txt')]) {
    const r = await s.ask(p);
    assert.ok([400, 404].includes(r.code), `${p}: ${r.code}`);
    assert.ok(!r.text.includes('PRIVATE'));
  }
});

test('pictures: only by the name of this run, with parts of a clip', async t => {
  const w = world(t), dir = w.project('game'), data = clip(30000);
  w.file(path.join(dir, 'fly.webm'), data, n - 5 * MIN);
  w.file(path.join(dir, 'a.png'), png(), n - 6 * MIN);
  claude(w, dir, [c.user(n - 30 * MIN, 'Make a game'), c.say(n - MIN, 'Done.')]);
  const s = await serve(t, w), m = JSON.parse((await s.ask('/live/feed.json')).text).threads[0].makes, src = '/' + m[1].src;
  const all = await s.ask(src);
  assert.deepEqual([all.code, all.headers['content-type'], all.headers['accept-ranges']], [200, 'video/webm', 'bytes']);
  assert.ok(all.body.equals(data));
  const part = await s.ask(src, { headers: { range: 'bytes=100-199' } });
  assert.deepEqual([part.code, part.headers['content-range'], part.headers['content-length']], [206, 'bytes 100-199/30000', '100']);
  assert.ok(part.body.equals(data.subarray(100, 200)));
  assert.ok((await s.ask(src, { headers: { range: 'bytes=-10' } })).body.equals(data.subarray(-10)));
  assert.equal((await s.ask(src, { headers: { range: 'bytes=30000-' } })).code, 416);
  assert.equal((await s.ask('/' + m[0].src)).headers['content-type'], 'image/png');
  for (const p of ['0123456789abcdef.png', 'fly.webm', '..%2f..%2findex.html', '', '0123456789abcdef.svg', '0123456789abcdef.html', m[1].src.split('/').pop().replace('webm', 'mp4')]) assert.equal((await s.ask('/live/pictures/' + p)).code, 404, p);
  assert.equal((await s.ask(src, { headers: { 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'no-cors', 'sec-fetch-dest': 'image' } })).code, 403);
  fs.rmSync(path.join(dir, 'fly.webm'));
  assert.equal((await s.ask(src)).code, 404);
});

test('ranges', () => {
  assert.equal(range(undefined, 10), null);
  assert.equal(range('bytes=0-1,4-5', 10), null);
  assert.deepEqual(range('bytes=0-', 10), { from: 0, to: 9 });
  assert.deepEqual(range('bytes=5-99', 10), { from: 5, to: 9 });
  assert.deepEqual(range('bytes=-99', 10), { from: 0, to: 9 });
  assert.equal(range('bytes=-0', 10), false);
  assert.equal(range('bytes=10-', 10), false);
});

test('planted secrets never reach the feed', async t => {
  const w = world(t), dir = w.project('game'), key = 'sk-' + 'ant-api03-' + 'aB3dE5fG7hJ9kL2mN4pQ';
  const s1 = claude(w, dir, [
    c.user(n - 9 * MIN, `Use ${key} and look in ${SLASH_HOME}/clients/plan.md, then <secret>x</secret> build it`),
    c.use(n - 8 * MIN, 'Bash', { command: 'curl PLANTED-COMMAND', description: 'PLANTED-DESCRIPTION' }, 'b'), c.result(n - 8 * MIN, 'b', 'PLANTED-OUTPUT ' + key),
    c.use(n - 7 * MIN, 'Write', { file_path: `${SLASH_HOME}/clients/${key}.txt`, content: 'PLANTED-CONTENT' }), c.use(n - 6 * MIN, 'Task', { prompt: 'PLANTED-PROMPT', description: 'x' }),
    c.title(`Work with ${key} in ${SLASH_HOME}/clients`),
    c.say(n - MIN, `PLANTED-MESSAGE\n\nMay I run \`curl -H PLANTED-COMMAND\` with ${key} on ${SLASH_HOME}/clients/plan.md now?`),
  ]);
  helper(w, s1, [c.use(n - MIN, 'Bash', { command: 'PLANTED-COMMAND' })], { job: `Check ${SLASH_HOME}/clients/list.csv with ${key}` });
  claude(w, dir, [c.user(n - 9 * MIN, 'x y'), c.use(n - MIN, 'Edit', { file_path: `${SLASH_HOME}/clients/${key}.txt`, old_string: 'PLANTED-CONTENT', new_string: 'b' })]);
  const s = await serve(t, w), { text } = await s.ask('/live/feed.json'), first = JSON.parse(text).threads.find(x => x.state === 'asks');
  assert.ok(!/PLANTED/.test(text), text.match(/.{40}PLANTED.{20}/)?.[0]);
  assert.ok(!text.includes(key) && !text.includes(key.slice(-10)));
  assert.ok(!text.includes(SLASH_HOME) && !text.includes(w.dir) && !text.includes(JSON.stringify(w.dir).slice(1, -1)) && !/clients\//.test(text));
  assert.equal(first.question.text, 'May I run a command with [hidden] on plan.md now?');
});

test('an address written another way meets the same guards', async t => {
  const s = await serve(t, world(t)), other = { 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'no-cors', 'sec-fetch-dest': 'script' };
  for (const p of ['/package/board/agents%2ejs', '/package/%62oard/agents.js', '/%70ackage/board/agents.js', '/package%2fboard%2fagents.js', '/package/Board/agents.js', '/PACKAGE/BOARD/AGENTS.JS', '/package/board/agents%252ejs']) {
    for (const headers of [{}, other]) { const r = await s.ask(p, { headers }); assert.ok(r.code >= 400, `${p}: ${r.code}`); assert.ok(!r.text.includes('CC')); }
  }
  for (const p of ['/package/%72eader/reader.html', '/package/reader/reader%2ehtml', '/package/Reader/Reader.html', '/package/stream%2dreader.html']) {
    const r = await s.ask(p, { headers: { 'sec-fetch-site': 'same-origin' } });
    assert.ok(r.code === 404 || r.code === 302 && /^\/frame\//.test(r.headers.location), `${p}: ${r.code}`);
  }
  for (const p of ['/%6cive/feed.json', '/live/feed%2ejson', '/live%2ffeed.json']) {
    for (const headers of [other, { ...other, 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document' }]) assert.ok((await s.ask(p, { headers })).code >= 400, p);
  }
  const at = (await s.ask('/package/reader/reader.html')).headers.location.split('/package')[0];
  for (const p of ['/%6cive/feed.json', '/package/..%2flive/feed.json', '/package/%2e%2e/live/feed.json', '/package%2f..%2findex.html']) assert.ok((await s.ask(at + p, { headers: other })).code >= 400, p);
});
