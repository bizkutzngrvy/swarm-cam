// Says at once when a session file changes. It only hints: the regular reading still finds whatever a hint missed.
import fs from 'node:fs';
import path from 'node:path';

const MOST = 256;                                 // folders watched one by one on Linux, newest first

/**
 * `places()` gives [{ dir, deep, wanted, folders }]: a folder, whether all below it counts, which file names count, and the known
 * folders below it. `hint(path or null)` is called for each change. `tend()` attaches what is new and lets go of what is gone.
 */
export class Watch {
  constructor(places, hint, { watch = fs.watch, whole = process.platform === 'darwin' || process.platform === 'win32' } = {}) {
    Object.assign(this, { places, hint, watch, whole, on: new Map() });
  }

  tend() {
    const want = new Map();
    for (const p of this.places()) {
      // Linux watches one folder at a time, so there the known folders are watched each by itself.
      if (this.whole || !p.deep) want.set(p.dir, p);
      else for (const dir of [p.dir, ...p.folders()].slice(0, MOST)) want.set(dir, p);
    }
    for (const [dir, w] of this.on) if (!want.has(dir) || inode(dir) !== w.inode) this.drop(dir);
    for (const [dir, p] of want) if (!this.on.has(dir)) this.attach(dir, p);
  }

  attach(dir, { deep, wanted }) {
    const id = inode(dir);
    if (id === null) return;                      // not there yet. The next round looks again
    try {
      const w = this.watch(dir, { recursive: deep && this.whole, persistent: false }, (_, name) => {
        // No name, or one without an ending, may be a folder that just came. That counts too.
        if (!name) this.hint(null);
        else if (wanted(path.basename(String(name))) || deep && !path.extname(String(name))) this.hint(path.join(dir, String(name)));
      });
      const mine = { w, inode: id };
      // A late error of a watcher that was replaced must not end the new one.
      w.on('error', () => { if (this.on.get(dir) === mine) this.drop(dir); });
      this.on.set(dir, mine);
    } catch { /* no room for more, or not allowed. The regular reading covers this folder */ }
  }

  drop(dir) {
    const was = this.on.get(dir);
    this.on.delete(dir);
    try { was?.w.close(); } catch { /* it is closed already */ }
  }

  close() { for (const dir of [...this.on.keys()]) this.drop(dir); }
}

function inode(dir) {
  try { const st = fs.statSync(dir); return st.isDirectory() ? `${st.dev}:${st.ino}` : null; } catch { return null; }
}
