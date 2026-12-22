// What one record says: is a turn running, did it end, does it ask. Both readers feed this.
import { own } from './tail.mjs';
import { clean, endingQuestion, fileName, modelName, prompt } from './text.mjs';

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
  constructor() { this.reset(); }

  reset() {
    Object.assign(this, {
      open: null, openAt: null, endAt: null, error: null, last: null, act: null, tools: false, model: null,
      activity: null, said: null, people: 0, prompts: 0, first: null, asks: new Map(), claims: new Map(), known: 0,
    });
  }

  says(text) { this.last = own(text.slice(-6000)); }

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
    if (this.claims.get(path) === 'made') how = 'made';
    this.claims.delete(path);
    this.claims.set(own(path), how);
    if (this.claims.size > CLAIMS) this.claims.delete(this.claims.keys().next().value);
  }

  mentions(text) { for (const p of picturePaths(text)) if (!this.claims.has(p)) this.claim(p, 'named'); }

  /** moved: when anything of this session was last written. note: what its open program says, if it says anything. */
  view(now, { moved = this.activity, note = null, helper = false } = {}) {
    // Counted up to the last sign of life. The page adds the time since then.
    const mins = t => (t ? Math.max(0, Math.floor(((moved ?? now) - t) / MINUTE)) : null);
    const out = { state: 'unknown', since_min: null, question: null, doing: null };
    const ask = (text, options, t) => Object.assign(out, { state: 'asks', since_min: mins(t), question: { text, options, since_min: mins(t) } });
    if (this.asks.size && !helper) {
      const a = [...this.asks.values()].pop();
      return ask(a.text, a.options, a.at);
    }
    if (this.open) {
      if (note?.waiting && !helper) return ask(this.act ? `It is waiting for your permission: ${this.act}` : 'It is waiting for you.', [], note.at ?? this.activity);
      if (note?.idle && note.at > (this.activity ?? 0) + 2000) return out;
      if (moved && now - moved <= FRESH) Object.assign(out, { state: 'working', since_min: mins(this.openAt), doing: this.act ?? 'Thinking' });
      return out;
    }
    if (this.open === null) return out;
    if (this.error) return Object.assign(out, { state: 'stuck', since_min: mins(this.endAt), doing: this.error });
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
