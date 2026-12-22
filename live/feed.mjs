// One picture of everything: both tools, their sessions, and the pictures those sessions made.
import crypto from 'node:crypto';
import { Claude } from './claude.mjs';
import { Codex } from './codex.mjs';
import { Pictures, Projects } from './pictures.mjs';
import { sourceNote } from './records.mjs';
import { MINUTE } from './session.mjs';

const MOST = 60, KEEP = 2000;
const breathe = () => new Promise(done => setImmediate(done));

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
    try { this.pictures.assign(all, now); } catch { for (const s of all) s.makes ??= null; }
    return {
      live: true, version: this.version, at: new Date(now).toISOString(),
      sources: sources.map(({ tool, reader }) => {
        // found: every session of the last day that is a person's own. shown: those that are on the board.
        const found = reader.sessions.length, shown = all.filter(s => s.tool === tool).length;
        const { state, note } = reader.source ?? sourceNote(tool, { ...reader.left, found, shown });
        return { tool, state, found, shown, note };
      }),
      threads: all.map(s => thread(s, now)),
    };
  }
}

function thread(s, now) {
  return {
    id: s.tool.split(' ')[0].toLowerCase() + '-' + crypto.createHash('sha256').update(s.key).digest('hex').slice(0, 16),
    project: s.project.name ?? 'Project not known', project_type: null, stack: null, feature: null,
    title: s.title ?? (s.project.root ? `Session in ${s.project.name}` : 'Untitled session'), tool: s.tool, model: s.model, state: s.view.state, said: null, doing: s.view.doing,
    seen_at: new Date(Math.min(s.activity, now)).toISOString(), since_min: s.view.since_min,
    helpers: s.helpers, question: s.view.question,
    makes: s.makes && s.makes.map(({ at, ...m }) => ({ ...m, at_min: Math.min(0, Math.round((at - s.activity) / MINUTE * 10) / 10) })),
    areas: null, next: null,
  };
}
