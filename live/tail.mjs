// Reading long records lightly: a bounded look at the start, a bounded look at the end, then only what is new.
import fs from 'node:fs';

export const KB = 1024, MB = 1024 * KB;
const LINE_MAX = 4 * MB;                          // a longer line holds a picture or a dump, never a short event

const { O_RDONLY, O_NOFOLLOW = 0, O_NONBLOCK = 0 } = fs.constants;
/**
 * The one way this program opens a file it did not bring along: a plain file, never a link, a pipe or a device, and never
 * one longer than `max`. Returns { fd, st }. The caller closes `fd`. Throws when the file is something else.
 */
export function openPlain(path, max = Infinity) {
  const no = () => Object.assign(new Error('not a plain file'), { code: 'ENOTPLAIN' });
  const seen = fs.lstatSync(path);
  if (!seen.isFile() || seen.size > max) throw no();
  const fd = fs.openSync(path, O_RDONLY | O_NOFOLLOW | O_NONBLOCK);   // a pipe put there in between does not hold us up
  try {
    const st = fs.fstatSync(fd);
    if (!st.isFile() || st.ino !== seen.ino || st.dev !== seen.dev || st.size > max) throw no();
    return { fd, st };
  } catch (e) { fs.closeSync(fd); throw e; }
}

/** The text of a small file. */
export function readSmall(path, max) {
  const { fd, st } = openPlain(path, max);
  try {
    const buf = Buffer.alloc(st.size);
    return buf.toString('utf8', 0, fs.readSync(fd, buf, 0, buf.length, 0));
  } finally { fs.closeSync(fd); }
}

let room = Buffer.alloc(0);
/** The piece is good until the next call: every reading shares one room, so memory stays flat. */
export function readAt(path, from, length) {
  const { fd } = openPlain(path);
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

const FAR = 8;                                    // how many times `most` is read in one go before older parts are given up

/**
 * Follows the end of one record. `reset` and `line` belong to the reader that owns it. `seen` tells whether anything of use
 * was read. `keep` remembers what is known and gives back the way to restore it. `anew` is called when another record lies in
 * the same place, so that nothing of the old one stays.
 */
export class Tail {
  constructor(path, { line, reset, skip, enough, seen, keep = () => () => {}, anew = () => {}, first = 512 * KB, most = 8 * MB }) {
    Object.assign(this, { path, line, reset, skip, enough, seen, keep, anew, first, most, at: 0, mark: null, start: null, cut: false, lines: 0, good: 0 });
  }

  /** Reads what is new. Returns true when something was read. */
  read(st) {
    const mark = `${st.ino}:${st.size}:${st.mtimeMs}`;
    if (mark === this.mark) return false;
    // A record only ever grows. Another file, a shorter one or another beginning is another record.
    const start = Buffer.from(readAt(this.path, 0, Math.min(st.size, 256)));
    const other = this.start !== null && (this.ino !== st.ino || st.size < this.size || !start.subarray(0, this.start.length).equals(this.start));
    if (other) { this.mark = null; this.anew(); }
    if (this.mark === null || st.size - this.at > this.most * FAR) {
      const restore = this.mark === null ? null : this.keep();
      this.begin(st.size);
      if (!this.seen()) { restore?.(); this.forward(st.size); }     // one endless line: the last state stands
    }
    else this.forward(st.size);
    Object.assign(this, { mark, start, ino: st.ino, size: st.size });
    return true;
  }

  from(at) {
    this.reset();
    this.lines = this.good = 0;
    this.at = at;
    this.cut = at > 0;
  }

  begin(size) {
    for (let back = this.first; ; back *= 4) {
      const span = Math.min(back, this.most, size);
      this.from(size - span);
      this.go(size);
      if (span === size || this.enough()) return;
      if (span === this.most) break;
    }
    // Nothing but the end of one very long line: look further back for the last line that says something.
    for (let n = 2; !this.seen() && size > this.most && n <= FAR; n++) {
      const start = Math.max(0, size - n * this.most);
      this.from(start);
      this.go(size);
      if (this.seen() || start === 0) return this.forward(size);
    }
  }

  forward(size) { while (this.go(size)); }

  /** One piece. Returns true when it moved on and more is left. */
  go(size) {
    if (size <= this.at) return false;
    const buf = readAt(this.path, this.at, Math.min(size - this.at, this.most));
    const r = eachRecord(buf, this.line, { skip: this.skip, cut: this.cut });
    this.lines += r.lines; this.good += r.good;
    if (r.used) { this.at += r.used; this.cut = false; }
    else if (buf.length >= this.most) { this.at += buf.length; this.cut = true; }
    else return false;
    return this.at < size;
  }
}
