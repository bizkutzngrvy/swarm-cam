import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { openBrowser, options } from '../../live/start.mjs';
import { MIN, c, claude, world } from './make.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const n = Date.now();

function run(t, w, args, until) {
  const p = spawn(process.execPath, [path.join(ROOT, 'bin', 'swarm-cam.mjs'), ...args], { env: { ...process.env, CLAUDE_CONFIG_DIR: w.claude, CODEX_HOME: w.codex }, stdio: ['ignore', 'pipe', 'pipe'] });
  const late = setTimeout(() => p.kill('SIGKILL'), 30000);          // a test may fail, but never hang
  t.after(() => { clearTimeout(late); p.kill('SIGKILL'); });
  const r = { p, out: '' };
  r.ready = new Promise((done, fail) => {
    const add = d => { r.out += d; if (until?.test(r.out)) done(r); };
    p.stdout.on('data', add);
    p.stderr.on('data', add);
    p.on('error', fail);
    r.ended = new Promise(end => p.on('close', code => { r.code = code; done(r); end(r); }));
  });
  return r;
}
/** A port that another program holds. Below the range that systems hand out by themselves, so that its neighbours stay free. */
const busy = async t => {
  for (;;) {
    const s = http.createServer((q, r) => r.end('{"app":"something else"}')), port = 12000 + Math.floor(Math.random() * 18000);
    const ok = await new Promise(done => { s.once('error', () => done(false)); s.listen(port, '127.0.0.1', () => done(true)); });
    if (!ok) continue;
    t.after(() => { s.close(); s.closeAllConnections(); });
    return port;
  }
};

test('--check tells what was found and nothing of its content', async t => {
  const w = world(t);
  claude(w, w.project('secret-client'), [c.user(n - 5 * MIN, 'Private title'), c.say(n - MIN, 'Is it good now, do you think?')]);
  const r = await run(t, w, ['--check']).ended;
  assert.equal(r.code, 0);
  assert.match(r.out, new RegExp(`^Swarm Cam ${VERSION.replaceAll('.', '\\.')} looked on this computer`));
  assert.match(r.out, /Claude Code: 1 session in the last 24 hours\.\n {2}Shown: 1 waiting for you\./);
  assert.match(r.out, /Codex: No Codex sessions on this computer yet\. Looked in the folder set in CODEX_HOME\./);
  assert.ok(!/secret-client|Private title|is it good/i.test(r.out));
});

test('--version, --help and mistakes are plain words', async t => {
  const w = world(t);
  assert.equal((await run(t, w, ['--version']).ended).out, `Swarm Cam ${VERSION}\n`);
  assert.match((await run(t, w, ['--help']).ended).out, /--no-open[\s\S]*--port N[\s\S]*--check[\s\S]*--version/);
  const bad = await run(t, w, ['--nope']).ended;
  assert.equal(bad.code, 2);
  assert.match(bad.out, /does not know "--nope"/);
  assert.ok(options(['--port']).problem && options(['--port', '80']).problem && options(['--port=99999']).problem);
  assert.equal(options(['--port=4800']).port, 4800);
});

test('it starts, says its version, is found by a second start, and stops cleanly', async t => {
  const w = world(t), port = await busy(t);
  const a = await run(t, w, ['--no-open', '--port', String(port)], /Ctrl\+C/).ready;
  assert.match(a.out, new RegExp(`Swarm Cam ${VERSION.replaceAll('.', '\\.')} is running: http://127\\.0\\.0\\.1:\\d+/index\\.html\\?live`));
  assert.match(a.out, new RegExp(`Another program uses port ${port}, so it took \\d+`));
  const url = /http:\S+/.exec(a.out)[0], line = `If your browser does not open by itself, open this link: ${url}\n`;
  assert.equal(a.out.split(line).length, 2);
  assert.equal((await fetch(url)).status, 200);
  const b = await run(t, w, ['--no-open', '--port', String(port)]).ended;
  assert.equal(b.code, 0);
  assert.equal(b.out.split(line).length, 2);
  assert.match(b.out, new RegExp(`already running: ${url.replaceAll(/[\\^$.*+?()[\]{}|]/g, '\\$&')}`));
  a.p.kill('SIGINT');
  await a.ended;
  if (process.platform !== 'win32') {              // Windows ends a program at once here. The keys in its window do reach it
    assert.equal(a.code, 0);
    assert.match(a.out, /Swarm Cam stopped\./);
  }
  assert.ok(!/\bat .*:\d+:\d+/.test(a.out + b.out));
});

test('a browser that does not open is said, not thrown', async () => {
  assert.equal(await openBrowser('http://127.0.0.1:1/', { run: () => { throw new Error('no'); } }), false);
  assert.equal(await openBrowser('http://127.0.0.1:1/', { platform: 'linux', run: (cmd, a, o) => spawn('no-such-program-here', a, o) }), false);
  const ends = code => ({ run: (cmd, a, o) => spawn(process.execPath, ['-e', code], o) });
  assert.equal(await openBrowser('http://127.0.0.1:1/', ends('process.exit(3)')), false);
  assert.equal(await openBrowser('http://127.0.0.1:1/', ends('setTimeout(() => process.exit(3), 300)')), false);
  assert.equal(await openBrowser('http://127.0.0.1:1/', ends('')), true);
  assert.equal(await openBrowser('http://127.0.0.1:1/', ends('process.kill(process.pid, "SIGKILL")')), false);
  const at = performance.now();
  let stays;
  assert.equal(await openBrowser('http://127.0.0.1:1/', { run: (cmd, a, o) => (stays = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 20000)'], o)) }), true);
  stays.kill('SIGKILL');
  assert.ok(performance.now() - at < 4000);
});

test('an old Node gets a sentence, and the start file has no syntax it cannot read', () => {
  const bin = fs.readFileSync(path.join(ROOT, 'bin', 'swarm-cam.mjs'), 'utf8');
  assert.match(bin, /^#!\/usr\/bin\/env node\n/);
  assert.match(bin, /needs Node\.js 20 or newer/);
  assert.ok(!/=>|\?\.|\?\?|`|\bawait\b|^import /m.test(bin));
});

test('the launchers say what to do when Node is missing', () => {
  const mac = fs.readFileSync(path.join(ROOT, 'Start Swarm Cam.command'), 'utf8'), win = fs.readFileSync(path.join(ROOT, 'Start Swarm Cam.bat'), 'utf8');
  for (const s of [mac, win]) { assert.match(s, /needs Node\.js, a free program/); assert.match(s, /https:\/\/nodejs\.org/); }
  assert.ok(!mac.includes('\r'));
  assert.ok(win.split('\n').slice(0, -1).every(l => l.endsWith('\r')));
  if (process.platform !== 'win32') assert.ok(fs.statSync(path.join(ROOT, 'Start Swarm Cam.command')).mode & 0o100);
});
