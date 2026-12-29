// Claude Code sessions, read only. The key files beside the notes in "sessions" are never opened.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Records, sourceTrouble } from './records.mjs';
import { DAY, MINUTE, Track, errorWords, step, when } from './session.mjs';
import { KB, MB, Tail, own, readHead, readSmall } from './tail.mjs';
import { clean, firstName, prompt } from './text.mjs';

const TOOL = 'Claude Code';
const KINDS = new Set(['user', 'assistant', 'system', 'custom-title', 'ai-title', 'summary']);
const skip = type => !KINDS.has(type);
const HELPERS = 50;                               // the page takes no longer list
const CHORE = / \(background compaction\)$/;         // the exact words that T3 Code puts behind the name of its own errand
const PICTURE = /\.(?:png|jpe?g|webp|gif|webm|mp4)$/i;

const firstText = c => (typeof c === 'string' ? c : Array.isArray(c) ? c.filter(x => x?.type === 'text' && typeof x.text === 'string').map(x => x.text).join('\n') || null : null);
const byPerson = m => !m.isMeta && !m.isCompactSummary && m.promptSource !== 'system' && (!m.origin || m.origin.kind === 'human');

function act(name, input) {
  const file = input.file_path ?? input.notebook_path ?? input.path;
  switch (name) {
    case 'Edit': case 'MultiEdit': case 'NotebookEdit': return step('Editing', file, 'Editing a file');
    case 'Write': return step('Writing', file, 'Writing a file');
    case 'Read': case 'NotebookRead': return PICTURE.test(file ?? '') ? step('Looking at', file, 'Looking at a picture') : step('Reading', file, 'Reading a file');
    case 'Bash': case 'BashOutput': case 'PowerShell': case 'Monitor': case 'KillShell': return 'Running a command';
    case 'Grep': case 'Glob': case 'LS': return 'Looking through files';
    case 'WebSearch': return 'Searching the web';
    case 'WebFetch': return 'Reading a web page';
    case 'Agent': case 'Task': case 'Workflow': return 'Starting a helper';
    case 'SendMessage': return 'Talking to a helper';
    case 'TodoWrite': case 'TaskCreate': case 'TaskUpdate': case 'EnterPlanMode': return 'Planning the next steps';
    case 'Skill': case 'ToolSearch': return 'Getting its tools ready';
    default: return 'Using a connected tool';
  }
}

/** Reads one line of a record into a track. */
export function claudeLine(t, m, { helper = false } = {}) {
  if (m.type === 'custom-title' || m.type === 'ai-title' || m.type === 'summary') {
    t.known++;
    if (typeof m.customTitle === 'string') t.custom = m.customTitle;
    else if (typeof m.aiTitle === 'string') t.made = m.aiTitle;
    else if (typeof m.summary === 'string') t.made ??= m.summary;
    return;
  }
  if (m.type !== 'user' && m.type !== 'assistant' || !m.message || typeof m.message !== 'object') return;
  if (m.isSidechain && !helper) return;
  t.known++;
  if (typeof m.cwd === 'string') t.cwd = own(m.cwd);
  const at = t.when(m.timestamp), con = m.message.content;
  const blocks = Array.isArray(con) ? con.filter(x => x && typeof x === 'object') : [];
  if (m.type === 'assistant') {
    t.touch(at);
    const model = m.message.model;
    if (typeof model === 'string' && model !== '<synthetic>') t.model = model;
    const text = firstText(con);
    if (m.isApiErrorMessage || model === '<synthetic>' && /\b(?:limit reached|hit your [\w -]*limit)\b/i.test(text ?? '')) {
      return t.end(at, errorWords([m.error, m.apiErrorStatus === 429 ? 'rate_limit' : '', /limit/i.test(text ?? '') ? 'limit' : '', /connection|network|timed? ?out|socket|ECONN|fetch failed/i.test(text ?? '') ? 'network' : ''].join(' ')));
    }
    t.running(at);
    for (const x of blocks) {
      if (x.type !== 'tool_use') continue;
      const input = x.input && typeof x.input === 'object' ? x.input : {};
      if (x.name === 'AskUserQuestion') {
        const q = (Array.isArray(input.questions) ? input.questions : []).find(q => typeof q?.question === 'string');
        t.asked(x.id, q?.question, q?.options, at);
      } else if (x.name === 'ExitPlanMode') t.asked(x.id, 'The plan is ready. Can it go ahead?', [], at);
      else t.does(act(String(x.name), input));
      const file = input.file_path;
      if (typeof file === 'string' && PICTURE.test(file)) t.claim(file, x.name === 'Write' ? 'made' : 'seen');
      for (const v of Object.values(input)) if (typeof v === 'string' && v !== file) t.mentions(v);
    }
    if (text) t.says(text);
    const stop = m.message.stop_reason;
    if (stop === 'end_turn' || stop === 'stop_sequence') t.end(at);
    else if (stop === 'max_tokens' || stop === 'model_context_window_exceeded') t.end(at, 'Stopped: the answer got too long');
    else if (stop === 'refusal') t.end(at, 'Stopped by an error');
    return;
  }
  const results = blocks.filter(x => x.type === 'tool_result');
  for (const r of results) {
    t.asks.delete(r.tool_use_id);
    t.mentions(typeof r.content === 'string' ? r.content : firstText(r.content), 'seen');
  }
  const text = firstText(con);
  if (/^\s*\[Request interrupted/.test(text ?? '')) { t.touch(at); t.asks.clear(); t.last = null; return t.end(at); }
  if (results.length) { t.touch(at); return t.running(at); }
  // The app's own notes begin no work. When they do, the next answer says so.
  if (m.isMeta || m.isCompactSummary || typeof text !== 'string' || /^\s*<(?:local-command|bash-)/.test(text)) return;
  if (/^\s*<command-name>/.test(text) && !prompt(text)) return;
  t.touch(at);
  t.begin(at, text, byPerson(m));
}

function readHeadOf(file, st, now) {
  const h = { cwd: null, entry: null, started: null, fork: null, first: null, custom: null, made: null, tools: false, known: 0, size: st.size };
  const r = readHead(file, st.size, m => {
    if (m.type === 'custom-title' && typeof m.customTitle === 'string') h.custom = m.customTitle;
    if (m.type === 'ai-title' && typeof m.aiTitle === 'string') h.made = m.aiTitle;
    if (m.type === 'summary' && typeof m.summary === 'string') h.made ??= m.summary;
    if (KINDS.has(m.type)) h.known++;
    if (typeof m.cwd === 'string') h.cwd ??= m.cwd;
    if (typeof m.entrypoint === 'string') h.entry ??= m.entrypoint;
    if (m.forkedFrom?.sessionId) h.fork ??= String(m.forkedFrom.sessionId);
    else if (m.timestamp && (m.type === 'user' || m.type === 'assistant')) h.started ??= when(m.timestamp);
    if (m.type === 'user' && !m.isSidechain && byPerson(m)) h.first ??= prompt(firstText(m.message?.content));
    return !(h.cwd && h.first && (h.started || h.fork) && (h.custom || h.made));
  }, { skip });
  h.lines = r.lines;
  h.good = r.good;
  if (!h.started || h.started > now) h.started = st.birthtimeMs || null;
  if (h.fork) h.started = Math.max(h.started ?? 0, st.birthtimeMs || 0) || null;
  return h;
}

class Session {
  constructor(file) {
    this.file = file;
    this.id = path.basename(file, '.jsonl');
    this.track = new Track();
    this.helpers = new Map();
    this.helpersAt = -Infinity;
    this.tail = new Tail(file, {
      skip,
      line: m => { if (!this.track.ahead(m.timestamp)) claudeLine(this.track, m); },
      keep: () => this.track.keep(),
      reset: () => { this.track.reset(); this.track.custom = this.track.made = this.track.cwd = null; },
      anew: () => { this.head = null; this.helpers.clear(); this.helpersAt = -Infinity; },
      seen: () => this.track.activity !== null || this.track.odd,
      enough: () => this.track.open === false || this.track.openAt !== null,
    });
  }

  read(st, now) {
    this.track.now = now;
    this.tail.read(st);
    this.blind = this.track.activity === null && st.size > this.tail.most;      // nothing in reach: the row stays, its state is not known
    if (this.track.odd || this.blind) this.track.activity ??= Math.min(st.mtimeMs, now);
    if (!this.head || !this.head.first && this.head.size !== st.size && this.head.size < 4 * MB) this.head = readHeadOf(this.file, st, now);
  }

  /** Which sub-agents worked in the last day. Their folder is looked at again after a while. */
  readHelpers(now, since) {
    const dir = path.join(this.file.slice(0, -6), 'subagents');
    const quiet = now - (this.track.activity ?? 0) > 60 * 60000;
    if (now - this.helpersAt >= (quiet ? 60000 : 5000)) {
      this.helpersAt = now;
      this.helperFiles = [];
      const walk = (d, depth) => {
        let entries;
        try { entries = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
        for (const e of entries) {
          if (e.isDirectory() && depth) walk(path.join(d, e.name), depth - 1);
          else if (e.isFile() && /^agent-.+\.jsonl$/.test(e.name)) this.helperFiles.push(path.join(d, e.name));
        }
      };
      try { if ([path.dirname(dir), dir].every(d => fs.lstatSync(d).isDirectory())) walk(dir, 3); } catch { /* no helpers */ }
    }
    const live = [];
    for (const file of this.helperFiles) {
      try { const st = fs.lstatSync(file); if (st.mtimeMs >= since) live.push({ file, st }); } catch { /* it is gone */ }
    }
    live.sort((a, b) => b.st.mtimeMs - a.st.mtimeMs).splice(HELPERS);
    const keep = new Set(live.map(x => x.file));
    for (const f of this.helpers.keys()) if (!keep.has(f)) this.helpers.delete(f);
    for (const { file, st } of live) {
      let h = this.helpers.get(file);
      if (!h) {
        const track = new Track();
        h = { track, tail: new Tail(file, { skip, first: 64 * KB, most: 2 * MB, line: m => { if (!track.ahead(m.timestamp)) claudeLine(track, m, { helper: true }); }, keep: () => track.keep(), reset: () => track.reset(), seen: () => track.activity !== null || track.odd, enough: () => track.open !== null }) };
        try {
          const about = JSON.parse(readSmall(file.slice(0, -6) + '.meta.json', 256 * KB));
          h.job = clean(about.description, 120) ?? clean(about.agentType, 120);
        } catch { h.job = null; }
        this.helpers.set(file, h);
      }
      h.track.now = now;
      try { h.tail.read(st); } catch { /* locked for a moment: the last look stands */ }
    }
  }
}

export class Claude {
  constructor({ folder = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), env = !!process.env.CLAUDE_CONFIG_DIR } = {}) {
    this.tool = TOOL;
    this.folder = folder;
    this.where = env ? 'the folder set in CLAUDE_CONFIG_DIR' : '~/.claude';
    this.records = new Records(path.join(folder, 'projects'), 1, n => n.endsWith('.jsonl') && !n.startsWith('agent-'));
    this.sessions = new Map();
  }

  /** Where a change can be seen the moment it happens. */
  places() {
    return [
      { dir: this.records.root, deep: true, wanted: n => n.endsWith('.jsonl'), folders: () => [...this.records.folders(), ...this.helperFolders()] },
      { dir: path.join(this.folder, 'sessions'), deep: false, wanted: n => /^\d+\.json$/.test(n) },
    ];
  }
  helperFolders() { return [...new Set([...this.sessions.values()].flatMap(s => [...s.helpers.keys()].map(f => path.dirname(f))))]; }
  touch(file) { this.records.touch(file); }

  /** The programs that are open now, by session. */
  notes(now) {
    const out = new Map(), dir = path.join(this.folder, 'sessions');
    let names;
    try { names = fs.readdirSync(dir).filter(n => /^\d+\.json$/.test(n)); } catch { return out; }
    for (const n of names) {
      try {
        const file = path.join(dir, n);
        const m = JSON.parse(readSmall(file, 256 * KB));
        try { process.kill(m.pid, 0); } catch (e) { if (e.code !== 'EPERM') continue; }   // 0 sends nothing, it only asks
        const at = when(m.statusUpdatedAt ?? m.updatedAt) ?? fs.lstatSync(file).mtimeMs;
        if (at <= now + 2 * MINUTE) out.set(m.sessionId, { waiting: m.status === 'waiting', idle: m.status === 'idle', at });
      } catch { /* half written, or gone again */ }
    }
    return out;
  }

  async poll(now, breathe = async () => {}) {
    const since = now - DAY;
    let files;
    try { files = this.records.recent(now, since); } catch (e) { return { source: sourceTrouble(e, TOOL, this.where), sessions: [] }; }
    const notes = this.notes(now), left = { found: 0, foreign: 0, agents: 0, programs: 0, locked: 0 };
    const keep = new Set(), byId = new Map();
    for (const { file, st } of files) {
      keep.add(file);
      let s = this.sessions.get(file);
      const fresh = !s;
      if (!s) this.sessions.set(file, s = new Session(file));
      try { s.read(st, now); } catch { if (!s.head || !s.track.activity) { left.locked++; continue; } }
      if (fresh) await breathe();
      const { head, track } = s;
      if (!head.known && !track.known && !s.blind) { if (head.lines) left.foreign++; continue; }
      if ((track.activity ?? 0) < since) continue;
      const first = head.first ?? track.first, tools = track.tools, person = track.people > (first?.byAgent ? 0 : 1);
      if (!first && !tools && !track.last && !s.blind) continue;                 // opened, and nothing asked yet
      if (first?.worker && !track.people && !track.asks.size) { left.agents++; continue; }
      if (!tools && !person && !track.waits && !s.blind && /^sdk/.test(head.entry ?? '')) { left.programs++; continue; }
      // A continued session is a copy with a new number. The copy stands for both, unless the old one works on as well.
      const name = track.custom ?? head.custom ?? track.made ?? head.made ?? null;
      if (CHORE.test(name ?? '') && !track.waits) { left.programs++; continue; }
      s.name = name;
      // Opened again from another folder, a session has two records. The one where more happened last stands for it.
      const other = byId.get(s.id);
      if (!other || track.activity > other.track.activity) byId.set(s.id, s);
    }
    const rows = [...byId.values()];
    for (const f of this.sessions.keys()) if (!keep.has(f)) this.sessions.delete(f);
    const sessions = [];
    const copied = s => rows.some(o => o.head.fork === s.id && o.name === s.name && o.track.activity >= s.track.activity) && s.track.view(now).state !== 'working';
    for (const s of rows) {
      if (copied(s)) continue;
      s.readHelpers(now, since);
      // A helper that ended before this record began belongs to the one that lay here before.
      const mine = [...s.helpers].filter(([, h]) => !(h.track.activity < s.head.started));
      const helpers = mine.map(([file, h]) => ({ id: path.basename(file, '.jsonl').slice(6), job: h.job, tool: TOOL, model: h.track.name, ...pick(h.track.view(now, { helper: true })) }));
      const moved = Math.max(s.track.activity ?? 0, ...mine.map(([, h]) => h.track.activity ?? 0));
      sessions.push({
        key: 'claude:' + s.id, tool: TOOL, cwd: s.head.cwd ?? s.track.cwd, started: s.head.started, activity: moved,
        title: firstName([s.track.custom ?? s.head.custom, s.track.made ?? s.head.made], (s.head.first ?? s.track.first)?.text),
        model: s.track.name, view: s.track.view(now, { moved, note: notes.get(s.id) }), helpers,
        claims: [s.track, ...mine.map(([, h]) => h.track)].flatMap(t => [...t.claims]),
      });
    }
    left.found = sessions.length;
    return { left, sessions };
  }
}

const pick = v => ({ state: v.state, doing: v.doing, areas: null });
