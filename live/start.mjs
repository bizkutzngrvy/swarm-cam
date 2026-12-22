// What a person sees in the terminal: a few plain lines, and never a stack trace for an ordinary problem.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Feed } from './feed.mjs';
import { createServer, hello, listen } from './server.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 4747, TRIES = 20, OPENER_MS = 2500;

const HELP = `Swarm Cam shows what your AI agents are making, on one screen.

Start it and leave this window open. The board opens in your browser.

  --no-open    Start without opening the browser
  --port N     Use another port than ${PORT}
  --check      Say what was found on this computer, then stop
  --version    Say which version this is
  --help       Show this

Newer versions: https://github.com/bizkutzngrvy/swarm-cam/releases
It reads your Claude Code and Codex sessions on this computer. It changes nothing and sends nothing.`;

export function version(root = ROOT) {
  try { return JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version; } catch { return 'unknown'; }
}

/** { open, port, check, help, version } or { problem } in plain words. */
export function options(args) {
  const o = { open: true, port: PORT, check: false, help: false, version: false };
  for (let i = 0; i < args.length; i++) {
    const [name, given] = args[i].split(/=(.*)/s);
    if (name === '--no-open') o.open = false;
    else if (name === '--check') o.check = true;
    else if (name === '--help' || name === '-h') o.help = true;
    else if (name === '--version' || name === '-v') o.version = true;
    else if (name === '--port') {
      const n = given ?? args[++i];
      if (!/^\d{1,5}$/.test(n ?? '') || +n < 1024 || +n > 65535) return { problem: 'After --port, give a number from 1024 to 65535. For example: --port 4800' };
      o.port = +n;
    } else return { problem: `Swarm Cam does not know "${args[i].slice(0, 40)}". Use --help to see what it can do.` };
  }
  return o;
}

/** Resolves false when the browser could not be opened. A program that fails at once counts as well as one that never began. */
export function openBrowser(url, { platform = process.platform, run = spawn } = {}) {
  const [cmd, args] = platform === 'darwin' ? ['open', [url]]
    : platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]]
      : ['xdg-open', [url]];
  return new Promise(done => {
    try {
      const p = run(cmd, args, { stdio: 'ignore', detached: true, windowsHide: true });
      const wait = setTimeout(() => { p.unref(); done(true); }, OPENER_MS);      // it is still at work: the browser itself, perhaps
      const end = ok => { clearTimeout(wait); done(ok); };
      p.once('error', () => end(false));
      p.once('exit', code => end(code === 0));
    } catch { done(false); }
  });
}

const byHand = url => `If your browser does not open by itself, open this link: ${url}`;
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** What was found, with no title, name or picture of anyone's work. */
export function report(feed) {
  const out = [];
  for (const s of feed.sources) {
    out.push(`${s.tool}: ${s.note}.`);
    const mine = feed.threads.filter(t => t.tool === s.tool), n = state => mine.filter(t => t.state === state).length;
    if (!mine.length) continue;
    const helpers = mine.reduce((sum, t) => sum + (t.helpers ?? []).filter(h => h.state === 'working').length, 0);
    const pictures = mine.reduce((sum, t) => sum + (t.makes ?? []).length, 0);
    const states = [[n('working'), 'working'], [n('asks'), 'waiting for you'], [n('stuck'), 'stuck'], [n('done'), 'done'], [n('unknown'), 'not known']];
    out.push('  Shown: ' + states.filter(x => x[0]).map(x => x.join(' ')).join(', ') + '.');
    out.push(`  ${count(pictures, 'picture or clip', 'pictures and clips')} found. ${count(helpers, 'helper', 'helpers')} working.`);
  }
  if (!feed.threads.length) out.push('Start a session in Claude Code or Codex and it shows up here by itself.');
  return out;
}

export async function main(args, { log = console.log, root = ROOT, feed = null, stop = process } = {}) {
  const v = version(root), o = options(args);
  if (o.problem) { log(o.problem); return 2; }
  if (o.help) { log(HELP); return 0; }
  if (o.version) { log(`Swarm Cam ${v}`); return 0; }
  feed ??= new Feed({ version: v });
  if (o.check) {
    log(`Swarm Cam ${v} looked on this computer. Nothing was changed or sent.`);
    for (const line of report(await feed.read())) log(line);
    return 0;
  }
  const show = async url => {
    if (o.open && !await openBrowser(url)) log('The browser did not open by itself. Open the link above.');
  };
  const server = createServer({ root, feed, version: v });
  let port = null;
  for (let p = o.port; p <= Math.min(65535, o.port + TRIES) && port === null; p++) {
    try { port = await listen(server, p); } catch (e) {
      if (e.code !== 'EADDRINUSE' && e.code !== 'EACCES') { log(`Swarm Cam could not start its page on this computer (${e.code ?? 'unknown reason'}).`); return 1; }
      const running = e.code === 'EADDRINUSE' ? await hello(p) : null;
      if (running) {
        const url = `http://127.0.0.1:${p}/index.html?live`;
        log(running === v ? `Swarm Cam ${v} is already running: ${url}` : `Swarm Cam ${running} is already running: ${url}\nThis is ${v}. To use it, close the other Swarm Cam window first, then start again.`);
        log(byHand(url));
        await show(url);
        return 0;
      }
    }
  }
  if (port === null) { log(`Swarm Cam found no free port from ${o.port} to ${o.port + TRIES}. Try --port with another number.`); return 1; }
  const url = `http://127.0.0.1:${port}/index.html?live`;
  log(`Swarm Cam ${v} is running: ${url}`);
  if (port !== o.port) log(`Another program uses port ${o.port}, so it took ${port}.`);
  log(byHand(url));
  log('It reads your Claude Code and Codex sessions. Nothing leaves this computer.');
  log('Leave this window open. Press Ctrl+C to stop.');
  const ended = new Promise(done => {
    let going = false;
    const end = () => {
      if (going) return;
      going = true;
      server.close(() => done());
      server.closeAllConnections();
    };
    for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) stop.on(s, end);
  });
  await show(url);
  await ended;
  log('\nSwarm Cam stopped.');
  return 0;
}
