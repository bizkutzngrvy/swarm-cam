// The packed file is the product. It is made here, served from this computer and started the way a person starts it.
// SWARM_NPM may name another npm folder, so that one Node can test several versions of npm.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { world } from './make.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const near = path.dirname(process.execPath);
const NPM = [process.env.SWARM_NPM, path.join(near, 'node_modules', 'npm'), path.join(near, '..', 'lib', 'node_modules', 'npm')]
  .find(d => d && fs.existsSync(path.join(d, 'bin', 'npx-cli.js')));
const MOST = 15e6;

test('the packed file: small, complete, private work left out, and it starts with npx', { skip: !NPM && 'npm is not beside this Node', timeout: 240000 }, async t => {
  const w = world(t), asked = [];
  const env = { ...process.env, npm_config_cache: path.join(w.dir, 'cache'), npm_config_update_notifier: 'false', npm_config_audit: 'false', npm_config_fund: 'false', CLAUDE_CONFIG_DIR: w.claude, CODEX_HOME: w.codex };
  for (const k of Object.keys(env)) if (/^npm_(?!config_(?:cache|update|audit|fund))/i.test(k)) delete env[k];
  const node = (script, args, cwd) => promisify(execFile)(process.execPath, [path.join(NPM, 'bin', script), ...args], { cwd, env, maxBuffer: 1 << 26 });
  t.diagnostic('npm ' + (await node('npm-cli.js', ['--version'], w.dir)).stdout.trim() + ', node ' + process.version);

  const mine = path.join(ROOT, 'package', 'board', `pack-test-private-${process.pid}.js`);
  fs.writeFileSync(mine, '// a report of someone who packs their working copy\n');
  let made;
  // npm 12 gives an object by package name, older ones a list.
  try { made = Object.values(JSON.parse((await node('npm-cli.js', ['pack', '--json', '--pack-destination', w.dir], ROOT)).stdout))[0]; } finally { fs.rmSync(mine, { force: true }); }
  const files = new Set(made.files.map(f => f.path));
  t.diagnostic(`${made.files.length} files, ${(made.size / 1e6).toFixed(1)} MB`);
  assert.ok(made.size < MOST, `${made.size} bytes`);
  for (const f of ['bin/swarm-cam.mjs', 'live/start.mjs', 'index.html', 'LICENSE', 'NOTICE.md', 'package/swarm.js', 'package/reader/reader.html', 'package/board/agents.js', 'package/sample/feed.json']) assert.ok(files.has(f), f + ' is missing');
  for (const f of files) assert.ok(!/^(?:tests|tools|scrub|rules|\.)|pack-test-private|\.env|\.local\./.test(f), f + ' does not belong');
  for (const page of [...files].filter(f => f.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(ROOT, page), 'utf8');
    for (const m of html.matchAll(/<(?:script|img|link|video|source)\b[^>]*?\s(?:src|href|poster)="([^"#?:]+)[^"]*"/g)) {
      const need = path.posix.join(path.posix.dirname(page), m[1]);
      assert.ok(files.has(need), `${page} needs ${need}`);
    }
  }
  for (const m of fs.readFileSync(path.join(ROOT, 'package', 'sample', 'feed.json'), 'utf8').matchAll(/"src":\s*"([^"]+)"/g)) assert.ok(files.has('package/' + m[1]), m[1] + ' is missing');

  const tgz = path.join(w.dir, made.filename);
  const server = http.createServer((q, r) => {
    asked.push(q.url);
    if (q.url === '/releases/download/v0/swarm-cam.tgz') { r.writeHead(302, { location: '/v/swarm-cam.tgz' }); return r.end(); }
    if (q.url !== '/v/swarm-cam.tgz') { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': fs.statSync(tgz).size });
    fs.createReadStream(tgz).pipe(r);
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  t.after(() => { server.close(); server.closeAllConnections(); });
  const site = `http://127.0.0.1:${server.address().port}`;
  env.npm_config_registry = site + '/registry/';
  const empty = path.join(w.dir, 'empty');
  fs.mkdirSync(empty);
  const start = (...args) => node('npx-cli.js', ['--yes', '--allow-remote=root', site + '/releases/download/v0/swarm-cam.tgz', ...args], empty);
  const r = await start('--check');
  assert.match(r.stdout, new RegExp(`^Swarm Cam ${made.version.replaceAll('.', '\\.')} looked on this computer`, 'm'));
  assert.match(r.stdout, /No Codex sessions on this computer yet/);
  assert.equal((await start('--version')).stdout.trim(), 'Swarm Cam ' + made.version);
  assert.deepEqual(asked.filter(u => u.includes('registry')), [], 'nothing else may be fetched');
});
