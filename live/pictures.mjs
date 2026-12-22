// The newest pictures and short clips of each session. Only real picture files inside the session's own project are taken.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { baseName, clean, isHome } from './text.mjs';
import { MINUTE } from './session.mjs';
import { openPlain, readSmall } from './tail.mjs';

const TYPES = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', webm: 'video/webm', mp4: 'video/mp4' };
const EXT = /\.(png|jpe?g|webp|gif|webm|mp4)$/i;
const SKIP = /^(?:\..*|node_modules|bower_components|__pycache__|venv|site-packages|vendor|Pods|DerivedData|DerivedDataCache|Intermediate|Library|target|cache|caches|tmp|temp|coverage)$/i;
const BROAD = /^(?:Desktop|Documents|Downloads|Pictures|Movies|Music|Videos|OneDrive|Dropbox|Projects|Code|dev|src|repos|workspace)$/i;
const MOST = 8, SMALL = 200;
const IMAGE_MAX = 40 << 20, CLIP_MAX = 150 << 20, TINY = 800, TINY_CLIP = 8 << 10;
const DEPTH = 6, ENTRIES = 6000, SCAN_MS = 120;

const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let i = 0; i < 8; i++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1; return n >>> 0; });
const crc = b => { let c = ~0; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
const known = (ext, width = null, height = null) => (width === 0 || height === 0 ? null : { ext, width, height });

/**
 * What a file truly is: { ext, width, height } or null. The first bytes alone prove nothing, so the parts that every
 * such file has are looked for too, up to the end for the kinds that have one. at(from, length) gives a piece of it.
 */
export function shape(size, at) {
  const b = at(0, 64);
  if (b.length < 32) return null;
  const word = (from, to) => b.latin1Slice(from, to);
  if (b.readUInt32BE(0) === 0x89504e47) {
    if (b.readUInt32BE(4) !== 0x0d0a1a0a || b.readUInt32BE(8) !== 13 || word(12, 16) !== 'IHDR' || b.readUInt32BE(29) !== crc(b.subarray(12, 29))) return null;
    if (at(Math.max(33, size - 4096), 4096).indexOf('IEND', 0, 'latin1') < 0) return null;           // still being written
    return known('png', b.readUInt32BE(16), b.readUInt32BE(20));
  }
  if (/^GIF8[79]a$/.test(word(0, 6))) {
    const first = 13 + (b[10] & 0x80 ? 3 << ((b[10] & 7) + 1) : 0);
    return [0x21, 0x2c].includes(at(first, 1)[0]) ? known('gif', b.readUInt16LE(6), b.readUInt16LE(8)) : null;
  }
  if (word(0, 4) === 'RIFF' && word(8, 12) === 'WEBP') {
    const all = b.readUInt32LE(4) + 8, part = b.readUInt32LE(16);
    if (all > size + 1 || all < size - 1024 || part + 20 > size + 1) return null;
    if (word(12, 16) === 'VP8X' && part === 10) return known('webp', 1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3));
    if (word(12, 16) === 'VP8L' && b[20] === 0x2f) { const n = b.readUInt32LE(21); return known('webp', 1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)); }
    if (word(12, 16) === 'VP8 ' && b.readUIntBE(23, 3) === 0x9d012a) return known('webp', b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff);
    return null;
  }
  if (b.readUInt16BE(0) === 0xffd8) {
    let found = null;
    for (let i = 2, n = 0; n < 200; n++) {        // part by part, up to where the picture itself begins
      const p = at(i, 20);
      if (p.length < 12 || p[0] !== 0xff) return null;
      if (p[1] === 0xff) { i++; continue; }
      const long = p.readUInt16BE(2);
      if (long < 2) return null;
      if (p[1] === 0xda) return found;
      if (p[1] >= 0xc0 && p[1] <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(p[1])) {
        if (long !== 8 + 3 * p[9] || !p[9] || p[9] > 4 || ![8, 12].includes(p[4])) return null;
        found = known('jpg', p.readUInt16BE(7), p.readUInt16BE(5));
      } else if (!(p[1] >= 0xc4 && p[1] <= 0xfe)) return null;
      i += 2 + long;
    }
    return null;
  }
  if (b.readUInt32BE(0) === 0x1a45dfa3) {         // the head names the kind of film, then the film itself begins
    const wide = Math.clz32(b[4]) - 23;
    if (wide < 1 || wide > 8) return null;
    let long = b[4] & (0xff >> wide);
    for (let i = 1; i < wide; i++) long = long * 256 + b[4 + i];
    if (long > 4096) return null;
    const head = at(4 + wide, long + 4);
    return head.length === long + 4 && head.readUInt32BE(long) === 0x18538067 && head.subarray(0, long).indexOf(Buffer.from([0x42, 0x82, 0x84, 0x77, 0x65, 0x62, 0x6d])) >= 0 ? known('webm') : null;
  }
  if (word(4, 8) === 'ftyp') {
    if (/^(?:heic|heix|hevc|mif1|msf1|avif|avis|M4A |M4B |M4P )/.test(word(8, 12))) return null;
    for (let i = 0, n = 0; n < 60 && i + 8 <= size; n++) {        // box by box, until the one that lists the film
      const p = at(i, 16);
      if (p.length < 16 || !/^[A-Za-z0-9 ]{4}$/.test(p.latin1Slice(4, 8))) return null;
      if (p.latin1Slice(4, 8) === 'moov') return known('mp4');
      const long = p.readUInt32BE(0) === 1 ? Number(p.readBigUInt64BE(8)) : p.readUInt32BE(0);
      if (long < 8) return null;
      i += long;
    }
  }
  return null;
}
export const sniff = b => shape(b.length, (from, length) => b.subarray(from, from + length));
const same = (p, st) => p.ino === st.ino && p.dev === st.dev && p.size === st.size && p.mtime === st.mtimeMs && p.changed === st.ctimeMs;

const inside = (root, p) => { const r = path.relative(root, p); return r !== '' && !r.startsWith('..') && !path.isAbsolute(r); };
/** Nothing hidden, no dependency folders: checked on the part below the project. */
const allowed = (root, p) => path.relative(root, path.dirname(p)).split(path.sep).every(part => !part || !SKIP.test(part)) && !path.basename(p).startsWith('.');

const real = p => { try { return fs.realpathSync(p); } catch { return null; } };
/** A folder that holds many projects or a whole life. It is never searched. */
const wide = p => p.split(path.sep).filter(Boolean).length < 2 || BROAD.test(path.basename(p)) || /^(?:\/Volumes\/[^/]+|\/private\/tmp|\/var\/tmp)$/.test(p);

export class Projects {
  constructor(home = os.homedir()) {
    this.home = home;
    this.homes = [...new Set([path.resolve(home), real(home)].filter(Boolean).map(h => h.toLowerCase()))];
    this.known = new Map();
  }

  isHome(p) { return isHome(p, this.home) || this.homes.includes(p.toLowerCase()); }
  /** The home folder or a folder it lies in. */
  holdsHome(p) { return this.isHome(p) || this.homes.some(h => h.startsWith(p.toLowerCase().replace(/[\\/]+$/, '') + path.sep)); }

  /** { name, root, broad } for a working folder. The git folder names the project, else the folder itself. */
  of(cwd, now = Date.now()) {
    if (typeof cwd !== 'string' || !cwd.trim()) return { name: null, root: null, broad: true };
    const was = this.known.get(cwd);
    if (was && now - was.at < 5 * MINUTE) return was;
    const out = { name: null, root: null, broad: true, at: now };
    this.known.set(cwd, out);
    // Where the folder truly is comes first. Every rule below holds for that place and for the way it was written.
    const given = path.isAbsolute(cwd) ? path.resolve(cwd) : null, actual = given && real(given);
    if (isHome(cwd, this.home) || [given, actual].some(p => p && this.isHome(p))) { out.name = 'Home folder'; out.root = actual; return out; }
    let top = actual ?? given, name = baseName(given ?? cwd);
    for (let d = top, i = 0; d && i < 40; i++) {
      if (this.holdsHome(d) || d === path.dirname(d)) break;
      let st = null;
      try { st = fs.lstatSync(path.join(d, '.git')); } catch { /* not here */ }
      if (st) {
        top = d;
        name = path.basename(d);
        if (st.isFile()) {                        // a worktree is named after the project it belongs to
          try { name = baseName(/^gitdir: (.+?)[\\/]\.git[\\/]worktrees[\\/]/m.exec(readSmall(path.join(d, '.git'), 4096))?.[1]) || name; } catch { /* keep the folder's name */ }
        }
        out.git = true;
        break;
      }
      d = path.dirname(d);
    }
    out.name = clean(name, 80) ?? 'Project not known';
    out.root = actual && top;
    out.broad = !out.root || [out.root, given].some(p => this.holdsHome(p)) || !out.git && [out.root, given].some(wide);
    return out;
  }
}

const RANK = { seen: 1, named: 2, made: 3 }, LATE = 15 * MINUTE;       // a render may land a while after the last step
const better = (a, b) => (a.rank - b.rank || b.late - a.late || (a.late ? a.s.activity - b.s.activity : (a.s.started ?? 0) - (b.s.started ?? 0)) || a.root.length - b.root.length) > 0;

/** Was it made while the session was at work, or a little later? */
const within = (mtime, s) => mtime >= (s.started ?? Infinity) - 2000 && mtime <= s.activity + LATE;

export class Pictures {
  constructor() {
    this.names = new Map();                       // the random name of this run -> the file as it was: what, where, how long, from when
    this.marks = new Map();                       // which file, at which time -> name
    this.looked = new Map();
    this.scans = new Map();
    this.folders = new Map();
  }

  /** A file that may be shown, or null. The answer is kept until the file changes. */
  look(file, root) {
    let st;
    try { st = fs.lstatSync(file, { throwIfNoEntry: false }); } catch { return null; }
    if (!st?.isFile()) return null;               // a link is not followed
    const key = root + '\0' + file, was = this.looked.get(key);
    if (was && same(was, st)) return was.ok ? was : null;
    const out = { file, root, ino: st.ino, dev: st.dev, size: st.size, mtime: st.mtimeMs, changed: st.ctimeMs, ok: false };
    if (this.looked.size > 5000) this.looked.clear();
    this.looked.set(key, out);
    try {
      if (st.size < TINY || st.size > CLIP_MAX || !inside(root, file) || !allowed(root, file) || fs.realpathSync(file) !== file) return null;
      const now = openPlain(file, CLIP_MAX);
      let is;
      try {
        if (!same(out, now.st)) { this.looked.delete(key); return null; }                            // it changes right now: the next round looks again
        is = shape(st.size, (from, length) => {
          const buf = Buffer.alloc(Math.max(0, Math.min(length, st.size - from)));
          return buf.subarray(0, buf.length && fs.readSync(now.fd, buf, 0, buf.length, from));
        });
      } finally { fs.closeSync(now.fd); }
      if (!is) return null;
      out.clip = is.ext === 'webm' || is.ext === 'mp4';
      if (out.clip ? st.size < TINY_CLIP : st.size > IMAGE_MAX) return null;
      if (is.width !== null && (is.width < SMALL || is.height < SMALL)) return null;
      out.ext = is.ext;
      out.ok = true;
      return out;
    } catch { return null; }
  }

  /** Newest picture files of one project, within limits. Scans of one folder are shared. */
  scan(root, now, busy) {
    const was = this.scans.get(root);
    if (was && now - was.at < (busy ? was.rest : 10 * MINUTE)) return was.files;
    const files = [], from = performance.now(), until = from + SCAN_MS;
    let seen = 0;
    for (let level = [root], depth = 0; level.length && depth <= DEPTH; depth++) {
      const next = [];
      for (const dir of level) {
        if (seen > ENTRIES || performance.now() > until) { level = []; next.length = 0; break; }
        let entries;
        try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
        for (const e of entries) {
          if (++seen > ENTRIES) break;
          if (e.isDirectory()) {
            if (SKIP.test(e.name)) continue;
            const d = path.join(dir, e.name);
            try { next.push([fs.lstatSync(d).mtimeMs, d]); } catch { /* it is gone */ }
          }
          else if (e.isFile() && EXT.test(e.name) && !e.name.startsWith('.')) {
            const file = path.join(dir, e.name);
            try { files.push({ file, mtime: fs.lstatSync(file).mtimeMs }); } catch { /* it is gone */ }
          }
        }
      }
      level = next.sort((a, b) => b[0] - a[0]).map(x => x[1]);     // where something changed last comes first
    }
    files.sort((a, b) => b.mtime - a.mtime).splice(400);
    // A small project is looked at again after 10 seconds, a large one after 30.
    this.scans.set(root, { at: now, files, rest: Math.min(30000, Math.max(10000, (performance.now() - from) * 250)) });
    return files;
  }

  /** Gives each session its pictures: { makes } newest last, as the page's contract asks. */
  assign(sessions, now) {
    const byRoot = new Map(), files = new Map();
    const wants = (file, s, rank) => {
      const root = s.project.root;
      if (!files.has(file)) files.set(file, []);
      files.get(file).push({ s, root, rank });
    };
    for (const s of sessions) {
      s.found = [];
      const root = s.project.root;
      if (!root) continue;
      if (!byRoot.has(root)) byRoot.set(root, []);
      byRoot.get(root).push(s);
      for (const [p, how] of s.claims) {
        const file = this.resolve(p, s, now);
        if (file && inside(root, file)) wants(file, s, RANK[how]);
      }
    }
    const scanned = [];                           // files that no session speaks of
    for (const [root, all] of byRoot) {
      if (all[0].project.broad) continue;
      for (const f of this.scan(root, now, all.some(s => now - s.activity < LATE + 5 * MINUTE))) {
        // By far most lie outside the time of every session. They are not looked at again on each round.
        const could = all.filter(s => within(f.mtime, s));
        if (!could.length) continue;
        if (!files.has(f.file)) scanned.push(f);
        for (const s of could) wants(f.file, s, 0);
      }
    }
    // One picture, one owner. Who made it comes first, then who named it in a command, then who looked at it, then who was
    // at work in the project at that time. Only its maker may show a picture from another time.
    const give = (file, all) => {
      const looks = new Map();
      let best = null;
      for (const c of all) {
        if (!looks.has(c.root)) looks.set(c.root, this.look(file, c.root));
        const ok = looks.get(c.root);
        if (!ok || c.rank < RANK.made && !within(ok.mtime, c.s)) continue;
        c.ok = ok;
        c.late = ok.mtime > c.s.activity;         // among those that had stopped, the one that was active last
        if (!best || better(c, best)) best = c;
      }
      best?.s.found.push(best.ok);
    };
    const quiet = new Set(scanned.map(f => f.file));
    for (const [file, all] of files) if (!quiet.has(file)) give(file, all);
    // Newest first, and no more than a session can show, with room for copies.
    for (const { file } of scanned.sort((a, b) => b.mtime - a.mtime)) {
      const all = files.get(file);
      if (all.some(c => c.s.found.length < 4 * MOST)) give(file, all);
    }
    const used = new Set();
    for (const s of sessions) {
      const seen = new Set();
      const best = s.found.sort((a, b) => b.mtime - a.mtime).filter(p => {
        const copy = path.basename(p.file) + ':' + p.size;                       // a copy in a build folder
        return !seen.has(copy) && seen.add(copy);
      }).slice(0, MOST).reverse();
      s.makes = best.map(p => {
        const name = this.nameOf(p);
        used.add(name);
        const label = clean(path.basename(p.file).replace(EXT, '').replace(/[-_]+/g, ' '), 80);
        return {
          id: name.slice(0, 16), kind: p.clip ? 'video' : 'picture', src: 'live/pictures/' + name,
          label: label && !label.includes('[hidden]') ? label : p.clip ? 'Clip' : 'Picture', at: p.mtime,
        };
      });
    }
    // A page that is still drawing the last round may ask for a name that just left it.
    if (this.names.size > 3000) for (const [n, p] of this.names) if (!used.has(n)) { this.names.delete(n); this.marks.delete(this.mark(p)); }
  }

  resolve(p, s, now) {
    let q = p.replace(/^file:\/\//, '');
    if (/^~[\\/]/.test(q)) q = path.join(os.homedir(), q.slice(2));
    if (q.includes('\0') || !path.isAbsolute(q) && !s.cwd) return null;
    if (!path.isAbsolute(q) && !path.isAbsolute(s.cwd)) return null;
    q = path.resolve(s.cwd ?? '/', q);
    // The project folder is known by its true path. The record may use a linked one, such as /tmp on a Mac.
    if (inside(s.project.root, q)) return q;
    const dir = path.dirname(q);
    let to = this.folders.get(dir);               // most lie in a few folders elsewhere. look() checks the true place again
    if (!to?.dir || now - to.at > MINUTE) {
      if (this.folders.size > 2000) this.folders.clear();
      this.folders.set(dir, to = { at: now, dir: real(dir) });
    }
    return to.dir && path.join(to.dir, path.basename(q));
  }

  mark(p) { return [p.file, p.ino, p.dev, p.size, p.mtime, p.changed].join('\0'); }

  nameOf(p) {
    const mark = this.mark(p);
    let name = this.marks.get(mark);
    if (!name) {
      name = crypto.randomBytes(8).toString('hex') + '.' + p.ext;
      this.marks.set(mark, name);
      this.names.set(name, p);
    }
    return name;
  }

  /** Opens the file behind a name, when it is still that very file. The caller closes `fd`. */
  open(name) {
    const p = this.names.get(name);
    if (!p) return null;
    try {
      const { fd, st } = openPlain(p.file, CLIP_MAX);
      if (same(p, st) && fs.realpathSync(p.file) === p.file) return { fd, size: st.size, type: TYPES[p.ext] };
      fs.closeSync(fd);
    } catch { /* it is gone */ }
    return null;
  }
}
