// One picture of everything: both tools, their sessions, and the pictures those sessions made.
import crypto from 'node:crypto';
import { Claude } from './claude.mjs';
import { Codex } from './codex.mjs';
import { Pictures, Projects } from './pictures.mjs';
import { sourceNote } from './records.mjs';
import { MINUTE } from './session.mjs';
import { clean, remember } from './text.mjs';

const MOST = 60, KEEP = 2000;
const breathe = () => new Promise(done => setImmediate(done));

// ---- the last gate. Every word of the feed goes through here, whatever brought it, so that a new field cannot pass by.
const DATE = /^\d{4}-\d\d-\d\dT[\d:.]+Z$/;
/** What the program makes itself, known by its form. In any other form it is cleaned like the rest. */
const OWN = { id: /^[\w-]{1,60}$/, src: /^live\/pictures\/[\w-]+\.\w+$/, at: DATE, seen_at: DATE };
const INSTEAD = { title: 'Session', project: 'Project not known', text: 'It has a question for you.' };
const words = remember((text, max) => clean(text, max), 4000), names = remember((text, max) => clean(text, max, false), 1000);
export function outgoing(value, key) {
  if (typeof value === 'string') return OWN[key]?.test(value) ? value : (key === 'title' || key === 'project' ? names : words)(value, 400) ?? INSTEAD[key] ?? null;
  if (Array.isArray(value)) return value.map(v => outgoing(v, key)).filter(v => v !== null);
  return value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, outgoing(v, k)])) : value;
}

export class Feed {
  constructor({ version = '0.0.0', readers = null, home, now = Date.now } = {}) {
    this.version = version;
    this.now = now;
    this.readers = readers ?? [new Claude(), new Codex()];
    this.projects = new Projects(home);
    this.pictures = new Pictures();
    this.last = null;
    this.going = null;
  }

  /** The feed as text. Pages that ask at the same time share one reading. */
  async json() {
    if (this.last && Math.abs(this.now() - this.last.at) < KEEP) return this.last.text;
    this.going ??= this.read().then(feed => {
      this.last = { at: this.now(), text: JSON.stringify(feed) };
      return this.last.text;
    }).finally(() => { this.going = null; });
    return this.going;
  }

  async read() {
    const now = this.now(), sources = [], all = [];
    for (const r of this.readers) {
      let got;
      // Each tool fails alone. The other one stays on the board.
      try { got = await r.poll(now, breathe); } catch {
        got = { source: { state: 'error', note: `The ${r.tool} sessions could not be read right now. Swarm Cam will try again` }, sessions: r.kept ?? [] };
      }
      r.kept = got.sessions;
      sources.push({ tool: r.tool, reader: got });
      all.push(...got.sessions);
    }
    all.sort((a, b) => b.activity - a.activity).splice(MOST);
    for (const s of all) s.project = this.projects.of(s.cwd, now);
    nameless(all);
    try { this.pictures.assign(all, now); } catch { for (const s of all) s.makes ??= null; }
    return outgoing({
      live: true, version: this.version, at: new Date(now).toISOString(),
      sources: sources.map(({ tool, reader }) => {
        // found: every session of the last day that is a person's own. shown: those that are on the board.
        const found = reader.sessions.length, shown = all.filter(s => s.tool === tool).length;
        const { state, note } = reader.source ?? sourceNote(tool, { ...reader.left, found, shown });
        return { tool, state, found, shown, note };
      }),
      threads: all.map(s => thread(s, now)),
    });
  }
}

const clock = (t, second) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second }).replace(/\s/g, ' ');
/** "Session in shoe store, 2:14 PM" for those that their tool gave no name. Seconds, then a number, when two are alike. */
function nameless(all) {
  const rows = all.filter(s => !s.title).sort((a, b) => (a.started ?? 0) - (b.started ?? 0) || (a.key < b.key ? -1 : 1));
  const name = (s, second) => (s.project.name && s.project.name !== INSTEAD.project ? `Session in ${s.project.name}` : 'Session') + (s.started ? ', ' + clock(s.started, second) : '');
  const count = list => { const n = new Map(); for (const x of list) n.set(x, (n.get(x) ?? 0) + 1); return n; };
  const short = count(rows.map(s => name(s))), used = new Map();
  for (const s of rows) {
    const t = short.get(name(s)) > 1 ? name(s, 'numeric') : name(s), i = (used.get(t) ?? 0) + 1;
    used.set(t, i);
    s.title = i > 1 ? `${t} (${i})` : t;
  }
}

function thread(s, now) {
  return {
    id: s.tool.split(' ')[0].toLowerCase() + '-' + crypto.createHash('sha256').update(s.key).digest('hex').slice(0, 16),
    project: s.project.name ?? INSTEAD.project, project_type: null, stack: null, feature: null,
    title: s.title, tool: s.tool, model: s.model, state: s.view.state, said: null, doing: s.view.doing,
    seen_at: new Date(Math.min(s.activity, now)).toISOString(), since_min: s.view.since_min,
    helpers: s.helpers, question: s.view.question,
    makes: s.makes && s.makes.map(({ at, ...m }) => ({ ...m, at_min: Math.min(0, Math.round((at - s.activity) / MINUTE * 10) / 10) })),
    areas: null, next: null,
  };
}
