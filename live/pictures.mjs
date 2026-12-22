// The newest pictures and short clips of each session. Only real picture files inside the session's own project are taken.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { baseName, clean, isHome } from './text.mjs';
import { MINUTE } from './session.mjs';

const TYPES = { png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', webm: 'video/webm', mp4: 'video/mp4' };
const EXT = /\.(png|jpe?g|webp|gif|webm|mp4)$/i;
const SKIP = /^(?:\..*|node_modules|bower_components|__pycache__|venv|site-packages|vendor|Pods|DerivedData|DerivedDataCache|Intermediate|Library|target|cache|caches|tmp|temp|coverage)$/i;
const BROAD = /^(?:Desktop|Documents|Downloads|Pictures|Movies|Music|Videos|OneDrive|Dropbox|Projects|Code|dev|src|repos|workspace)$/i;
const MOST = 8, SMALL = 200;
const IMAGE_MAX = 40 << 20, CLIP_MAX = 150 << 20, TINY = 800, TINY_CLIP = 8 << 10;
const DEPTH = 6, ENTRIES = 6000, SCAN_MS = 120;

/** What a file truly is, from its first bytes: { ext, width, height } or null. */
export function sniff(b) {
  if (b.length < 16) return null;
  if (b.readUInt32BE(0) === 0x89504e47 && b.length > 24) return { ext: 'png', width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  if (b.latin1Slice(0, 4) === 'GIF8') return { ext: 'gif', width: b.readUInt16LE(6), height: b.readUInt16LE(8) };
  if (b.latin1Slice(0, 4) === 'RIFF' && b.latin1Slice(8, 12) === 'WEBP' && b.length >= 30) {
    const kind = b.latin1Slice(12, 16);
    if (kind === 'VP8X') return { ext: 'webp', width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
    if (kind === 'VP8L') { const n = b.readUInt32LE(21); return { ext: 'webp', width: 1 + (n & 0x3fff), height: 1 + ((n >> 14) & 0x3fff) }; }
    if (kind === 'VP8 ') return { ext: 'webp', width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
    return null;
  }
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
    let i = 2;
    while (i + 9 < b.length && b[i] === 0xff) {
      const m = b[i + 1];
      if (m === 0xff) { i++; continue; }
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { ext: 'jpg', width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) };
      i += 2 + b.readUInt16BE(i + 2);
    }
    return { ext: 'jpg', width: null, height: null };          // a long note before the size: not known, not small
  }
  if (b.readUInt32BE(0) === 0x1a45dfa3) return { ext: 'webm', width: null, height: null };
  if (b.latin1Slice(4, 8) === 'ftyp' && !/^(?:heic|heix|avif|mif1|M4A )/.test(b.latin1Slice(8, 12))) return { ext: 'mp4', width: null, height: null };
  return null;
}

const inside = (root, p) => { const r = path.relative(root, p); return r !== '' && !r.startsWith('..') && !path.isAbsolute(r); };
/** Nothing hidden, no dependency folders: checked on the part below the project. */
const allowed = (root, p) => path.relative(root, path.dirname(p)).split(path.sep).every(part => !part || !SKIP.test(part)) && !path.basename(p).startsWith('.');

export class Projects {
  constructor(home = os.homedir()) { this.home = home; this.known = new Map(); }

  /** { name, root, broad } for a working folder. The git folder names the project, else the folder itself. */
  of(cwd, now = Date.now()) {
    if (typeof cwd !== 'string' || !cwd.trim()) return { name: null, root: null, broad: true };
    const was = this.known.get(cwd);
    if (was && now - was.at < 5 * MINUTE) return was;
    const out = { name: null, root: null, broad: true, at: now };
    this.known.set(cwd, out);
    if (isHome(cwd, this.home)) { out.name = 'Home folder'; out.root = this.real(cwd); return out; }
    let top = path.isAbsolute(cwd) ? path.resolve(cwd) : null, name = baseName(cwd);
    for (let d = top, i = 0; d && i < 40; i++) {
      if (isHome(d, this.home) || d === path.dirname(d)) break;
      let st = null;
      try { st = fs.lstatSync(path.join(d, '.git')); } catch { /* not here */ }
      if (st) {
        top = d;
        name = path.basename(d);
        if (st.isFile() && st.size < 4096) {      // a worktree is named after the project it belongs to
          try { name = baseName(/^gitdir: (.+?)[\\/]\.git[\\/]worktrees[\\/]/m.exec(fs.readFileSync(path.join(d, '.git'), 'utf8'))?.[1]) || name; } catch { /* keep the folder's name */ }
        }
        out.git = true;
        break;
      }
      d = path.dirname(d);
    }
    out.name = clean(name, 80) ?? 'Project not known';
    out.root = top && this.real(top);
    const depth = out.root ? out.root.split(path.sep).filter(Boolean).length : 0;
    out.broad = !out.root || !out.git && (depth < 2 || BROAD.test(path.basename(out.root)) || /^(?:\/Volumes\/[^/]+|\/private\/tmp|\/var\/tmp)$/.test(out.root));
    return out;
  }

  real(p) { try { return fs.realpathSync(p); } catch { return null; } }
}

export class Pictures {
  constructor() {
    this.names = new Map();                       // the random name of this run -> { file, root, ext, size, mtime }
    this.marks = new Map();                       // which file, at which time -> name
    this.looked = new Map();
    this.scans = new Map();
  }

  /** A file that may be shown, or null. The answer is kept until the file changes. */
  look(file, root) {
    let st;
    try { st = fs.lstatSync(file); } catch { return null; }
    if (!st.isFile()) return null;                // a link is not followed
    const key = root + '\0' + file, was = this.looked.get(key);
    if (was && was.size === st.size && was.mtime === st.mtimeMs) return was.ok ? was : null;
    const out = { file, root, size: st.size, mtime: st.mtimeMs, ok: false };
    if (this.looked.size > 5000) this.looked.clear();
    this.looked.set(key, out);
    try {
      if (st.size < TINY || st.size > CLIP_MAX || !inside(root, file) || !allowed(root, file) || fs.realpathSync(file) !== file) return null;
      const fd = fs.openSync(file, 'r');
      const buf = Buffer.alloc(64 << 10);
      let n;
      try { n = fs.readSync(fd, buf, 0, buf.length, 0); } finally { fs.closeSync(fd); }
      const is = sniff(buf.subarray(0, n));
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
    if (was && now - was.at < (busy ? 30000 : 10 * MINUTE)) return was.files;
    const files = [], until = performance.now() + SCAN_MS;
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
    this.scans.set(root, { at: now, files });
    return files;
  }

  /** Gives each session its pictures: { makes } newest last, as the page's contract asks. */
  assign(sessions, now) {
    const byRoot = new Map();
    for (const s of sessions) {
      s.found = new Map();
      s.named = new Set();
      const root = s.project.root;
      if (!root) continue;
      if (!byRoot.has(root)) byRoot.set(root, []);
      byRoot.get(root).push(s);
      for (const [p, how] of s.claims) {
        const file = this.resolve(p, s);
        if (!file || !inside(root, file)) continue;
        if (how === 'named') { s.named.add(file); continue; }
        const ok = this.look(file, root);
        if (ok) s.found.set(file, ok);
      }
    }
    for (const [root, all] of byRoot) {
      const taken = new Set(all.flatMap(s => [...s.found.keys()]));
      const files = new Set(all.flatMap(s => [...s.named]));
      const broad = all[0].project.broad;
      if (!broad) for (const f of this.scan(root, now, all.some(s => now - s.activity < 60 * MINUTE))) files.add(f.file);
      for (const file of files) {
        if (taken.has(file)) continue;
        const ok = this.look(file, root);
        if (!ok) continue;
        // Made while the session was at work. When several were, the one that names the file, then the one begun last.
        const could = all.filter(s => ok.mtime >= (s.started ?? Infinity) - 2000 && ok.mtime <= s.activity + 2 * MINUTE);
        const named = could.filter(s => s.named.has(file));
        const owner = (named.length ? named : broad ? [] : could).sort((a, b) => (b.started ?? 0) - (a.started ?? 0))[0];
        owner?.found.set(file, ok);
      }
    }
    const used = new Set();
    for (const s of sessions) {
      const seen = new Set();
      const best = [...s.found.values()].sort((a, b) => b.mtime - a.mtime).filter(p => {
        const same = path.basename(p.file) + ':' + p.size;                       // a copy in a build folder
        return !seen.has(same) && seen.add(same);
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

  resolve(p, s) {
    let q = p.replace(/^file:\/\//, '');
    if (/^~[\\/]/.test(q)) q = path.join(os.homedir(), q.slice(2));
    if (q.includes('\0') || !path.isAbsolute(q) && !s.cwd) return null;
    if (!path.isAbsolute(q) && !path.isAbsolute(s.cwd)) return null;
    q = path.resolve(s.cwd ?? '/', q);
    // The project folder is known by its true path. The record may use a linked one, such as /tmp on a Mac.
    if (inside(s.project.root, q)) return q;
    try { const dir = fs.realpathSync(path.dirname(q)); return path.join(dir, path.basename(q)); } catch { return null; }
  }

  mark(p) { return `${p.file}\0${p.mtime}\0${p.size}`; }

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

  /** Opens the file behind a name, checked once more. The caller closes `fd`. */
  open(name) {
    const p = this.names.get(name);
    if (!p) return null;
    let fd = null;
    try {
      fd = fs.openSync(p.file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0));
      const st = fs.fstatSync(fd), on = fs.lstatSync(p.file);
      const head = Buffer.alloc(64 << 10);
      const is = sniff(head.subarray(0, fs.readSync(fd, head, 0, head.length, 0)));
      if (st.isFile() && on.isFile() && on.ino === st.ino && fs.realpathSync(p.file) === p.file && inside(p.root, p.file) && is?.ext === p.ext && st.size <= CLIP_MAX) {
        return { fd, size: st.size, type: TYPES[p.ext] };
      }
    } catch { /* it is gone, or it is not what it was */ }
    if (fd !== null) fs.closeSync(fd);
    return null;
  }
}
