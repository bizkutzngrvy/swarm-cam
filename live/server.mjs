// The local web server. It answers this computer only, reads only, and hands out only the page files, the feed and found pictures.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Line } from './line.mjs';
import { openPlain } from './tail.mjs';

const HOST = '127.0.0.1';
const TYPES = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', json: 'application/json; charset=utf-8',
  svg: 'image/svg+xml', vtt: 'text/vtt; charset=utf-8', md: 'text/plain; charset=utf-8', txt: 'text/plain; charset=utf-8', ico: 'image/x-icon',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', webm: 'video/webm', mp4: 'video/mp4',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', woff2: 'font/woff2',
};
const FOLDERS = new Set(['package', 'brand', 'docs']);          // beside the pages at the top. The program itself is not served
const PICTURE = /^\/live\/pictures\/([0-9a-f]{16}\.(?:png|jpe?g|webp|gif|webm|mp4))$/;

// These two pages run in frames that the browser keeps apart, so what they load looks as if another website asked for it.
// They are sent to an address with a secret of this run in it. What they load beside them carries it along, and no other website knows it.
const APART = new Set(['/package/reader/reader.html', '/package/stream-reader.html']);

/** The one reading of an address: decoded once and checked, or null. Everything after decides on this. */
export function address(raw) {
  let p;
  try { p = decodeURIComponent(raw.split(/[?#]/, 1)[0]); } catch { return null; }
  if (!p.startsWith('/') || /[\\:%\u0000-\u001f\u007f]/.test(p)) return null;
  if (p !== '/' && p.slice(1).split('/').some(x => !x || x.startsWith('.') || /[. ]$/.test(x))) return null;
  return p;
}

/** The page file for a checked address, or null. `root` is a true path. */
export function pageFile(root, pathname) {
  const parts = pathname.slice(1).split('/');
  const ext = /\.([a-z0-9]+)$/i.exec(parts.at(-1))?.[1].toLowerCase();
  if (!TYPES[ext]) return null;
  if (parts.length === 1 ? !/^(?:html|css|js|svg|vtt|ico|png|jpg|webp)$/.test(ext) : !FOLDERS.has(parts[0])) return null;
  const file = path.join(root, ...parts);
  try {
    if (!fs.lstatSync(file).isFile() || fs.realpathSync.native(file) !== file) return null;    // also when only the case differs
  } catch { return null; }
  return { file, ext, shared: parts[0] === 'package' && /^(?:board|pictures)$/.test(parts[1]) };
}

/** Which bytes a Range header asks for: null for all of them, false for a range that cannot be given. */
export function range(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header ?? '');
  if (!m || !m[1] && !m[2]) return null;
  let from = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const to = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (!m[1] && Number(m[2]) === 0) return false;
  if (from >= size || from > to) return m[1] && m[2] && Number(m[1]) > Number(m[2]) ? null : false;
  return { from, to };
}

export function createServer({ root, feed, version }) {
  root = fs.realpathSync.native(root);
  const line = new Line(feed);
  const frame = `/frame/${crypto.randomBytes(16).toString('hex')}`;
  const server = http.createServer((req, res) => {
    answer(req, res).catch(() => { if (!res.headersSent) say(res, 500, 'Something went wrong. Reload the page to try again.'); else res.destroy(); });
  });
  server.headersTimeout = 10000;
  server.requestTimeout = 15000;

  async function answer(req, res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    const port = server.address()?.port;
    // A web address that was pointed at this computer brings its own name along. Only our own names are answered.
    const host = String(req.headers.host ?? '').toLowerCase();
    if (host !== `${HOST}:${port}` && host !== `localhost:${port}`) return say(res, 403, 'Swarm Cam answers only this computer.');
    const ours = `http://${host}`;
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.setHeader('Allow', 'GET, HEAD'); return say(res, 405, 'Swarm Cam only shows. It takes nothing in.'); }
    if (req.headers.origin !== undefined && req.headers.origin !== ours) return say(res, 403, 'Swarm Cam does not answer other websites.');
    const raw = String(req.url ?? '/');
    if (!raw.startsWith('/')) return say(res, 400, 'Not a page of Swarm Cam.');
    let pathname = address(raw);
    if (!pathname) return say(res, 404, 'This page is not here. Open Swarm Cam at ' + ours);
    const apart = pathname.startsWith(frame + '/package/');
    if (apart) pathname = pathname.slice(frame.length);
    const live = pathname.startsWith('/live/');
    const site = req.headers['sec-fetch-site'];
    if (!apart && site && site !== 'same-origin' && site !== 'none') {
      // A link on another website may open a page. Nothing else may be asked for from there.
      const link = req.headers['sec-fetch-mode'] === 'navigate' && req.headers['sec-fetch-dest'] === 'document';
      if (live || !link) return say(res, 403, 'Swarm Cam does not answer other websites.');
    }
    // A browser too old to say who asks gets the reports only through the reader's own address.
    if (!apart && !site && /^\/package\/board\/[^/]*\.js$/i.test(pathname)) return say(res, 403, 'The reports are shown on the board.');
    if (!apart && APART.has(pathname)) { res.setHeader('Location', frame + pathname + (/\?[^#]*/.exec(raw)?.[0] ?? '')); res.setHeader('Cache-Control', 'no-store'); return say(res, 302, ''); }
    if (live) {
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      if (pathname === '/live/feed.json') return send(req, res, 'json', await feed.json());
      if (pathname === '/live/events') {
        if (req.method === 'HEAD') { res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end(); }
        if (!line.add(res)) return say(res, 503, 'Enough pages are open. This one asks every few seconds instead.');
        return;
      }
      if (pathname === '/live/hello.json') return send(req, res, 'json', JSON.stringify({ app: 'swarm-cam', version }));
      const name = PICTURE.exec(pathname)?.[1];
      const found = name && feed.pictures.open(name);
      if (!found) return say(res, 404, 'This picture is not here any more.');
      return stream(req, res, found);
    }
    if (pathname === '/') { res.setHeader('Location', '/index.html?live'); res.setHeader('Cache-Control', 'no-store'); return say(res, 302, ''); }
    const page = pageFile(root, pathname);
    if (!page) return say(res, 404, 'This page is not here. Open Swarm Cam at ' + ours);
    let fd;
    try { ({ fd } = openPlain(page.file)); } catch { return say(res, 404, 'This page could not be opened.'); }
    if (page.shared && page.ext === 'svg') res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    return stream(req, res, { fd, size: fs.fstatSync(fd).size, type: TYPES[page.ext] }, 'no-cache');
  }
  return server;
}

function say(res, code, words) {
  res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(words) });
  res.end(res.req.method === 'HEAD' ? undefined : words);
}

function send(req, res, ext, text) {
  const body = Buffer.from(text);
  res.writeHead(200, { 'Content-Type': TYPES[ext], 'Cache-Control': 'no-store', 'Content-Length': body.length });
  res.end(req.method === 'HEAD' ? undefined : body);
}

function stream(req, res, { fd, size, type }, cache = 'private, max-age=600') {
  const part = range(req.headers.range, size);
  const headers = { 'Content-Type': type, 'Cache-Control': cache, 'Accept-Ranges': 'bytes' };
  if (part === false) {
    fs.closeSync(fd);
    res.writeHead(416, { ...headers, 'Content-Range': `bytes */${size}`, 'Content-Length': 0 });
    return res.end();
  }
  const from = part ? part.from : 0, to = part ? part.to : size - 1;
  if (part) headers['Content-Range'] = `bytes ${from}-${to}/${size}`;
  headers['Content-Length'] = Math.max(0, to - from + 1);
  res.writeHead(part ? 206 : 200, headers);
  if (req.method === 'HEAD' || size === 0) { fs.closeSync(fd); return res.end(); }
  const file = fs.createReadStream(null, { fd, start: from, end: to });
  file.on('error', () => res.destroy());
  res.on('close', () => file.destroy());
  file.pipe(res);
}

/** Listens on this computer only. Rejects with the system's own code when the port is taken. */
export function listen(server, port) {
  return new Promise((done, fail) => {
    const bad = e => { server.off('listening', good); fail(e); };
    const good = () => { server.off('error', bad); done(server.address().port); };
    server.once('error', bad);
    server.once('listening', good);
    server.listen({ port, host: HOST, exclusive: true });
  });
}

/** Is a Swarm Cam already answering on this port? Gives its version, or null. */
export function hello(port) {
  return new Promise(done => {
    const req = http.get({ host: HOST, port, path: '/live/hello.json', timeout: 1500, agent: false }, res => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', d => { text += d; if (text.length > 2000) res.destroy(); });
      res.on('end', () => { try { const m = JSON.parse(text); done(m.app === 'swarm-cam' ? String(m.version).replace(/[^\w.+-]/g, '').slice(0, 40) : null); } catch { done(null); } });
      res.on('close', () => done(null));
    });
    req.on('timeout', () => req.destroy());
    req.on('error', () => done(null));
  });
}
