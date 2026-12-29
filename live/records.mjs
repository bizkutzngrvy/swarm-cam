// Finds the record files that changed in the last day, without looking at every file on every round.
import fs from 'node:fs';
import path from 'node:path';

const FULL = 15000;

export class Records {
  /** `depth`: how many folders lie between the root and the files. */
  constructor(root, depth, wanted) {
    Object.assign(this, { root, depth, wanted, dirs: new Map(), files: new Map(), full: -Infinity });
  }

  /** The folders known so far, the one that changed last first. */
  folders() { return [...this.dirs].sort((a, b) => b[1].mtime - a[1].mtime).map(d => d[0]).filter(d => d !== this.root); }

  /** This file changed just now: look at it in the next reading, however old it was. */
  touch(file) { this.files.delete(file); }

  /** Throws when the root itself cannot be read. Returns [{ file, st }], newest first. */
  recent(now, since) {
    fs.readdirSync(this.root);
    const all = now - this.full >= FULL || now < this.full;
    const paths = [];
    this.met = new Set();
    this.walk(this.root, this.depth, all, paths);
    for (const d of this.dirs.keys()) if (!this.met.has(d)) this.dirs.delete(d);
    if (all) this.full = now;
    const seen = new Set(paths);
    for (const p of this.files.keys()) if (!seen.has(p)) this.files.delete(p);
    const out = [];
    for (const file of paths) {
      const was = this.files.get(file);
      if (was && !all && was.mtimeMs < since) continue;
      let st;
      try { st = fs.lstatSync(file); } catch { this.files.delete(file); continue; }
      this.files.set(file, st);
      if (st.isFile() && st.mtimeMs >= since) out.push({ file, st });
    }
    return out.sort((a, b) => b.st.mtimeMs - a.st.mtimeMs);
  }

  walk(dir, depth, all, paths) {
    let was = this.dirs.get(dir);
    this.met.add(dir);
    try {
      const mtime = fs.statSync(dir).mtimeMs;
      if (!was || all || was.mtime !== mtime) {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        was = {
          mtime,
          dirs: depth ? entries.filter(e => e.isDirectory()).map(e => path.join(dir, e.name)) : [],
          files: depth ? [] : entries.filter(e => e.isFile() && this.wanted(e.name)).map(e => path.join(dir, e.name)),
        };
        this.dirs.set(dir, was);
      }
    } catch { this.dirs.delete(dir); return; }
    for (const d of was.dirs) this.walk(d, depth - 1, all, paths);
    paths.push(...was.files);
  }
}

/** A source that cannot be read says why in words a person can use. */
export function sourceTrouble(e, tool, where) {
  if (e?.code === 'ENOENT' || e?.code === 'ENOTDIR') return { state: 'none', note: `No ${tool} sessions on this computer yet. Looked in ${where}` };
  if (e?.code === 'EACCES' || e?.code === 'EPERM') return { state: 'error', note: `${tool} is here, but this computer did not let Swarm Cam read its sessions` };
  return { state: 'error', note: `The ${tool} sessions could not be read right now. Swarm Cam will try again` };
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/** The line under the tool's name. */
export function sourceNote(tool, { found, shown = found, foreign = 0, agents = 0, programs = 0, locked = 0 }) {
  if (!found && foreign) return { state: 'error', note: `${tool} saves its sessions in a new way that this version of Swarm Cam cannot read yet. Look for a newer Swarm Cam` };
  if (!found && locked) return { state: 'error', note: `${tool} sessions are here, but they could not be opened. Swarm Cam will try again` };
  const extra = [];
  if (found > shown) extra.push(`${found - shown} with older activity ${found - shown === 1 ? 'is' : 'are'} not shown`);
  if (agents) extra.push(`${plural(agents, 'session', 'sessions')} started by other agents left out`);
  if (programs) extra.push(`${plural(programs, 'small background session', 'small background sessions')} left out`);
  if (foreign + locked) extra.push(`${foreign + locked} could not be read`);
  const head = found ? `${plural(found, 'session', 'sessions')} in the last 24 hours` : `No ${tool} sessions in the last 24 hours`;
  return { state: found ? 'ok' : 'none', note: [head, ...extra].join('. ') };
}
