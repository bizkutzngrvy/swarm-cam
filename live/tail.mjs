// Reading long records lightly: a bounded look at the start, a bounded look at the end, then only what is new.
import fs from 'node:fs';

export const KB = 1024, MB = 1024 * KB;
const LINE_MAX = 4 * MB;                          // a longer line holds a picture or a dump, never a short event

let room = Buffer.alloc(0);
/** The piece is good until the next call: every reading shares one room, so memory stays flat. */
export function readAt(path, from, length) {
  const fd = fs.openSync(path, 'r');
  try {
    if (room.length < length) room = Buffer.allocUnsafeSlow(length);
    const buf = room;
    let got = 0;
    while (got < length) {
      const n = fs.readSync(fd, buf, got, length - got, from + got);
      if (!n) break;
      got += n;
    }
    return buf.subarray(0, got);
  } finally { fs.closeSync(fd); }
}

/** Lets go of the longer text that a short piece was cut from. */
export const own = text => Buffer.from(text, 'utf8').toString('utf8');

/**
 * Calls each(record) for every whole line that parses. Returns { used, lines, good }: the bytes up to the last line end,
 * the lines seen and the lines that were records. A line whose type is in `skip` is passed over before it is parsed.
 */
export function eachRecord(buf, each, { skip = null, cut = false } = {}) {
  let at = 0, lines = 0, good = 0;
  if (cut) {                                      // the first line began before this piece
    const nl = buf.indexOf(10);
    if (nl < 0) return { used: 0, lines, good };
    at = nl + 1;
  }
  for (;;) {
    const nl = buf.indexOf(10, at);
    if (nl < 0) break;
    const from = at, size = nl - at;
    at = nl + 1;
    if (size < 2) continue;
    lines++;
    if (size > LINE_MAX) continue;
    if (skip) {
      const type = /^\{(?:"timestamp":"[^"]{0,40}",)?(?:"ordinal":\d+,)?"type":"([^"]{1,60})"/.exec(buf.latin1Slice(from, Math.min(nl, from + 160)))?.[1];
      if (type && skip(type)) { good++; continue; }
    }
    let record;
    try { record = JSON.parse(buf.utf8Slice(from, nl)); } catch { continue; }
    if (!record || typeof record !== 'object' || Array.isArray(record)) continue;
    good++;
    let on;
    try { on = each(record); } catch { continue; }   // one odd record never costs the rest
    if (on === false) return { used: at, lines, good, stopped: true };
  }
  return { used: at, lines, good };
}

/** Reads the start piece by piece until each() returns false or `max` is reached. */
export function readHead(path, size, each, { skip, step = 256 * KB, max = 4 * MB } = {}) {
  let from = 0, lines = 0, good = 0;
  const end = Math.min(size, max);
  let want = step;
  while (from < end) {
    const buf = readAt(path, from, Math.min(want, end - from));
    if (!buf.length) break;
    const r = eachRecord(buf, each, { skip });
    lines += r.lines; good += r.good;
    if (r.stopped) break;
    if (r.used) { from += r.used; want = step; }
    else if (buf.length < want) break;
    else want *= 4;                               // one line longer than the piece
  }
  return { lines, good };
}

/** Follows the end of one record. `reset` and `line` belong to the reader that owns it. */
export class Tail {
  constructor(path, { line, reset, skip, enough, first = 512 * KB, most = 8 * MB }) {
    Object.assign(this, { path, line, reset, skip, enough, first, most, at: 0, mark: null, cut: false, lines: 0, good: 0 });
  }

  /** Reads what is new. Returns true when something was read. */
  read(st) {
    const mark = `${st.ino}:${st.size}:${st.mtimeMs}`;
    if (mark === this.mark) return false;
    const other = this.ino !== undefined && this.ino !== st.ino;
    if (this.mark === null || other || st.size < this.at || st.size - this.at > this.most) this.begin(st.size);
    else this.go(st.size);
    this.mark = mark;
    this.ino = st.ino;
    return true;
  }

  begin(size) {
    for (let back = this.first; ; back *= 4) {
      const span = Math.min(back, this.most, size);
      this.reset();
      this.lines = this.good = 0;
      this.at = size - span;
      this.cut = this.at > 0;
      this.go(size);
      if (span === size || span === this.most || this.enough()) return;
    }
  }

  go(size) {
    if (size <= this.at) return;
    const buf = readAt(this.path, this.at, Math.min(size - this.at, this.most));
    const r = eachRecord(buf, this.line, { skip: this.skip, cut: this.cut });
    this.lines += r.lines; this.good += r.good;
    if (r.used) { this.at += r.used; this.cut = false; }
    else if (buf.length >= this.most) { this.at += buf.length; this.cut = true; }
  }
}
