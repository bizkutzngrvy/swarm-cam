// What one record says: is a turn running, did it end, does it ask. Both readers feed this.
import { own } from './tail.mjs';
import { clean, endingQuestion, fileName, modelName, prompt, withoutBlocks, withoutQuotes } from './text.mjs';

export const MINUTE = 60000, FRESH = 20 * MINUTE, DAY = 24 * 60 * MINUTE;
const PICTURE_END = /\.(?:png|jpe?g|webp|gif|webm|mp4)(?![A-Za-z0-9])/gi;
const CLAIMS = 300;

export const when = v => {
  const t = typeof v === 'number' ? (v < 1e11 ? v * 1000 : v) : typeof v === 'string' ? Date.parse(v) : NaN;
  return Number.isFinite(t) ? t : null;
};

/** Picture paths named in a command or its result. Only the paths leave here, never the text. */
export function picturePaths(text) {
  const out = [];
  if (typeof text !== 'string') return out;
  const s = text.length > 60000 ? text.slice(0, 30000) + '\n' + text.slice(-30000) : text;
  PICTURE_END.lastIndex = 0;
  for (let m; (m = PICTURE_END.exec(s)) && out.length < 60;) {
    const end = m.index + m[0].length;
    const quote = /["'`]/.test(s[end] ?? '') ? s[end] : null;
    let from = m.index;
    const stop = quote ? new RegExp(`[${quote}\\n]`) : /[\s"'`<>|*?()[\]{},;=]/;
    while (from > 0 && m.index - from < 400 && !stop.test(s[from - 1])) from--;
    const path = s.slice(from, end);
    if (!/:\/\//.test(path)) out.push(path);
  }
  return out;
}

export class Track {
  constructor() { this.now = null; this.reset(); }

  reset() {
    Object.assign(this, {
      open: null, openAt: null, endAt: null, error: null, last: null, act: null, tools: false, model: null,
      activity: null, said: null, people: 0, prompts: 0, first: null, odd: false, asks: new Map(), claims: new Map(), known: 0,
    });
  }

  /** The time of an event, or null when it lies in the future: a wrong clock must not keep a session at work. */
  when(v) {
    const t = when(v);
    if (t === null || t <= (this.now ?? Date.now()) + 2 * MINUTE) return t;
    this.odd = true;
    return null;
  }

  /** Is this event from the future? It is passed over before it changes anything. */
  ahead(v) { return this.when(v) === null && when(v) !== null; }

  /** What is known now, to be put back when a newer reading finds nothing at all. */
  keep() { const was = { ...this }; return () => Object.assign(this, was); }

  says(text) { this.last = own(withoutQuotes(withoutBlocks(text.slice(-60000))).slice(-6000)); }

  touch(t) { if (t && t > (this.activity ?? 0)) this.activity = t; }

  /** A new message to the agent. `person` is false when a program wrote it. */
  begin(t, raw, person = true) {
    const p = prompt(raw);
    if (p && p.text !== this.said) {              // some records write one message twice
      this.said = p.text;
      this.prompts++;
      this.first ??= p;
      if (person && !p.byAgent) this.people++;
    }
    this.start(t);
    this.asks.clear();
  }

  start(t) {
    this.open = true;
    this.openAt = t;
    this.error = this.last = this.act = null;
  }

  running(t) {
    if (this.open) return;
    // A step after an end belongs to a turn whose start is not in view.
    this.open = true;
    this.openAt = this.endAt ? t : null;
    this.error = null;
  }

  end(t, error = null) {
    if (this.open !== false || error) this.endAt = t ?? this.endAt;
    this.open = false;
    this.error = error;
  }

  does(act) { this.tools = true; if (act) this.act = act; }

  asked(id, text, options, t) {
    this.asks.set(id, {
      text: clean(text, 300) ?? 'It has a question for you.',
      options: (Array.isArray(options) ? options : []).slice(0, 10).map(o => clean(typeof o === 'string' ? o : o?.label, 80)).filter(Boolean),
      at: t,
    });
  }

  claim(path, how) {
    if (typeof path !== 'string' || !path || path.length > 1000) return;
    const was = this.claims.get(path);            // the strongest word stands: made, then named, then only seen
    if (was === 'made' || was === 'named' && how === 'seen') how = was;
    this.claims.delete(path);
    this.claims.set(own(path), how);
    if (this.claims.size > CLAIMS) this.claims.delete([...this.claims].find(c => c[1] === 'seen')?.[0] ?? this.claims.keys().next().value);
  }

  mentions(text, how = 'named') { for (const p of picturePaths(text)) this.claim(p, how); }

  /** Does it wait for a person? Such a session is never left out. */
  get waits() { return this.asks.size > 0 || this.open === false && !this.error && endingQuestion(this.last) !== null; }

  /** moved: when anything of this session was last written. note: what its open program says, if it says anything. */
  view(now, { moved = this.activity, note = null, helper = false } = {}) {
    // Counted up to the last sign of life. The page adds the time since then.
    const mins = t => (t ? Math.max(0, Math.floor(((moved ?? now) - t) / MINUTE)) : null);
    const out = { state: 'unknown', since_min: null, question: null, doing: null };
    const ask = (text, options, t) => Object.assign(out, { state: 'asks', since_min: mins(t), question: { text, options, since_min: mins(t) } });
    const a = helper ? null : [...this.asks.values()].pop();
    const failed = this.open === false && this.error;
    if (a && !(failed && (this.endAt ?? Infinity) >= (a.at ?? 0))) return ask(a.text, a.options, a.at);
    if (this.open) {
      if (note?.waiting && !helper && note.at >= (this.activity ?? 0) - 2000) return ask(this.act ? `It is waiting for your permission: ${this.act}` : 'It is waiting for you.', [], note.at);
      if (note?.idle && note.at > (this.activity ?? 0) + 2000) return out;
      if (moved && now - moved <= FRESH) Object.assign(out, { state: 'working', since_min: mins(this.openAt), doing: this.act ?? 'Thinking' });
      return out;
    }
    if (this.open === null) return out;
    if (failed) return Object.assign(out, { state: 'stuck', since_min: mins(this.endAt), doing: this.error });
    const q = helper ? null : endingQuestion(this.last);
    if (q) return ask(q, [], this.endAt);
    return Object.assign(out, { state: 'done', since_min: mins(this.endAt) });
  }

  get name() { return modelName(this.model); }
}

/** "Editing player.js": a word for the kind of step and at most a bare file name. */
export function step(word, path, otherwise) {
  const f = path ? fileName(path) : null;
  return f ? `${word} ${f}` : otherwise;
}

export function errorWords(kind) {
  const k = String(kind ?? '').toLowerCase();
  if (/rate|limit|quota|billing|credit|budget|overload/.test(k)) return /overload/.test(k) ? 'Stopped: the service was too busy' : 'Stopped by a usage limit';
  if (/auth|login|unauthori|forbidden/.test(k)) return 'Stopped: it needs you to sign in again';
  if (/context|token|length|too_long/.test(k)) return 'Stopped: the conversation got too long';
  if (/network|connect|stream|timeout/.test(k)) return 'Stopped: the connection was lost';
  return 'Stopped by an error';
}
