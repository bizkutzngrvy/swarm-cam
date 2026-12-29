// Codex sessions, read only. A sub-agent has a record of its own that names its parent.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Records, sourceTrouble } from './records.mjs';
import { DAY, Track, errorWords, step, when } from './session.mjs';
import { KB, MB, Tail, eachRecord, readAt, readHead } from './tail.mjs';
import { clean, firstName, modelName, prompt } from './text.mjs';

const TOOL = 'Codex';
const KINDS = new Set(['session_meta', 'turn_context', 'event_msg', 'response_item', 'token_usage_record']);
const skip = type => !KINDS.has(type);
const HELPERS = 50;
const PATCHED = /^\*\*\* (?:Update|Add) File: (.+)$/m;

function act(name, input) {
  const text = typeof input === 'string' ? input.slice(0, 20000) : '';
  const patched = /patch|exec|shell/.test(name) ? PATCHED.exec(text.replace(/\\n/g, '\n'))?.[1]?.trim() : null;
  if (patched) return step('Editing', patched, 'Editing a file');
  if (/^(?:shell|shell_command|local_shell|container\.exec|exec|exec_command|write_stdin|unified_exec)$/.test(name)) return 'Running a command';
  if (name === 'apply_patch') return 'Editing a file';
  if (name === 'wait') return 'Waiting for a command to finish';
  if (/^(?:spawn_agent|delegate_task|resume_agent)$/.test(name)) return 'Starting a helper';
  if (/^(?:wait_agent|send_input|send_message|followup_task|close_agent|list_agents)$/.test(name)) return 'Working with its helpers';
  if (name === 'update_plan') return 'Planning the next steps';
  if (/image_?gen/.test(name)) return 'Making a picture';
  if (name === 'view_image') return 'Looking at a picture';
  if (/web_?search/.test(name)) return 'Searching the web';
  return 'Using a connected tool';
}

/** The words of a message from the user's side, without the notes that Codex adds. */
function said(p) {
  const kinds = p.internal_chat_message_metadata_passthrough?.content_item_kinds;
  const texts = (Array.isArray(p.content) ? p.content : []).map((c, i) => {
    const kind = Array.isArray(kinds) ? kinds[i] : null;
    return typeof c?.text === 'string' && (!kind || kind === 'user.text' || kind === 'unknown') ? c.text : null;
  }).filter(x => x && !/^\s*\[Historical (?!user\b)/.test(x));
  return texts.find(x => prompt(x)) ?? null;
}

export function codexLine(t, m) {
  const p = m.payload;
  if (!KINDS.has(m.type) || !p || typeof p !== 'object') return;
  const at = t.when(m.timestamp);
  if (m.type === 'session_meta') { t.known++; return; }
  if (m.type === 'turn_context' || m.type === 'token_usage_record') { t.known++; if (typeof p.model === 'string') t.model = p.model; return; }
  if (typeof p.type !== 'string') return;
  t.known++;
  if (m.type === 'event_msg') {
    switch (p.type) {
      case 'task_started': case 'turn_started':
        t.trouble = null;
        t.touch(at);
        { const asks = t.asks; t.start(at); t.asks = asks; }   // a question asked on the side stays open until a reply
        return;
      case 'task_complete': case 'turn_complete': {
        t.touch(at);
        if (typeof p.last_agent_message === 'string') t.says(p.last_agent_message);
        const failed = p.error ? [p.error.codex_error_info, p.error.message].map(x => (typeof x === 'string' ? x : JSON.stringify(x ?? ''))).join(' ') : null;
        return t.end(at, failed ? errorWords(failed) : t.trouble ?? null);
      }
      case 'turn_aborted':
        t.touch(at);
        t.asks.clear();
        t.last = null;
        return t.end(at, /limit|budget|error|fail/.test(String(p.reason)) ? errorWords(p.reason) : t.trouble ?? null);
      case 'error': {
        t.touch(at);
        const why = errorWords([p.codex_error_info, p.message].map(x => (typeof x === 'string' ? x : JSON.stringify(x ?? ''))).join(' '));
        t.trouble = why;
        return t.end(at, why);
      }
      case 'thread_settings_applied':
        if (typeof p.thread_settings?.model === 'string') t.model = p.thread_settings.model;
        return;
      case 'user_message':
        t.trouble = null;
        t.touch(at);
        return t.begin(at, p.message);
      case 'agent_message':
        t.trouble = null;                         // it went on after the error
        t.touch(at);
        if (typeof p.message === 'string') t.says(p.message);
        return;
      case 'item_started': case 'item_completed': return item(t, p.item, at);
      default: return;
    }
  }
  switch (p.type) {
    case 'message':
      if (p.role === 'user') {
        const text = said(p);
        if (!text) return;
        t.trouble = null;
        t.touch(at);
        t.begin(at, text);
      } else if (p.role === 'assistant') {
        const text = (Array.isArray(p.content) ? p.content : []).map(c => c?.text).filter(x => typeof x === 'string').join('\n');
        t.trouble = null;
        t.touch(at);
        if (text) t.says(text);
      }
      return;
    case 'function_call': case 'custom_tool_call': case 'local_shell_call': case 'web_search_call': case 'image_generation_call': {
      t.trouble = null;
      t.touch(at);
      const name = String(p.name ?? p.type.replace(/_call$/, '')), input = p.arguments ?? p.input;
      t.running(at);
      if (/^request_user_input/.test(name)) {
        let q = null;
        try { q = JSON.parse(input).questions?.find(x => typeof (x?.question ?? x?.title) === 'string'); } catch { /* it still waits */ }
        t.asked(/async/.test(name) ? 'side' : p.call_id, q?.question ?? q?.title, q?.options, at);
        return;
      }
      t.does(act(name, input));
      t.mentions(input);
      return;
    }
    case 'function_call_output': case 'custom_tool_call_output': {
      t.touch(at);
      t.asks.delete(p.call_id);
      const out = Array.isArray(p.output) ? p.output.map(x => x?.text).filter(x => typeof x === 'string').join('\n') : p.output;
      t.mentions(out, 'seen');
      return;
    }
    default:
  }
}

function item(t, x, at) {
  if (!x || typeof x !== 'object') return;
  t.touch(at);
  const local = p => (typeof p === 'string' ? p.replace(/^file:\/\//, '') : null);
  if (x.type === 'ImageView') { t.claim(local(x.path), 'seen'); t.does(step('Looking at', x.path, 'Looking at a picture')); }
  else if (x.type === 'FileChange' && x.changes && typeof x.changes === 'object') {
    const files = Object.keys(x.changes);
    for (const f of files) if (/\.(?:png|jpe?g|webp|gif|webm|mp4)$/i.test(f)) t.claim(f, 'made');
    if (files.length) t.does(step('Editing', files.at(-1), 'Editing a file'));
  } else if (typeof x.savedPath === 'string') { t.claim(local(x.savedPath), 'made'); t.does('Making a picture'); }
}

function readHeadOf(file, st) {
  const h = { id: null, parent: null, side: false, cwd: null, exec: false, started: null, first: null, job: null, model: null, known: 0, size: st.size };
  const r = readHead(file, st.size, m => {
    if (KINDS.has(m.type) && m.payload) h.known++;
    const p = m.payload ?? {};
    if (m.type === 'session_meta' && !h.id) {     // a copied record holds the first line of its parent too: only the first counts
      h.id = typeof p.id === 'string' ? p.id : typeof p.session_id === 'string' ? p.session_id : path.basename(file);
      const sub = p.source && typeof p.source === 'object' ? p.source.subagent : null;
      const spawn = sub && typeof sub === 'object' ? sub.thread_spawn : null;
      h.parent = p.parent_thread_id ?? spawn?.parent_thread_id ?? null;
      h.side = !!sub || !!h.parent || typeof p.thread_source === 'string' && p.thread_source !== 'user';
      h.exec = p.source === 'exec';
      h.cwd = typeof p.cwd === 'string' ? p.cwd : null;
      h.started = when(p.timestamp) ?? when(m.timestamp);
      const role = String(p.agent_path ?? spawn?.agent_path ?? '').split('/').pop().replace(/[_-]+/g, ' ');
      h.job = clean(role && role !== 'root' ? role : p.agent_role ?? spawn?.agent_role ?? p.agent_nickname ?? spawn?.agent_nickname, 120);
      return true;
    }
    if (m.type === 'turn_context' && typeof p.model === 'string') h.model = p.model;
    if (m.type === 'response_item' && p.type === 'message' && p.role === 'user') h.first ??= prompt(said(p));
    if (m.type === 'event_msg' && p.type === 'user_message') h.first ??= prompt(p.message);
    return !(h.id && h.first && h.model);
  }, { skip });
  h.lines = r.lines;
  return h;
}

class Session {
  constructor(file) {
    this.file = file;
    this.track = new Track();
    this.tail = new Tail(file, {
      skip,
      line: m => { if (!this.track.ahead(m.timestamp)) codexLine(this.track, m); },
      keep: () => this.track.keep(),
      reset: () => { this.track.reset(); this.track.trouble = null; },
      anew: () => { this.head = null; },
      seen: () => this.track.activity !== null || this.track.odd,
      enough: () => this.track.open === false || this.track.openAt !== null,
    });
  }

  read(st, now) {
    this.track.now = now;
    this.tail.read(st);
    this.blind = this.track.activity === null && st.size > this.tail.most;
    if (this.track.odd || this.blind) this.track.activity ??= Math.min(st.mtimeMs, now);
    if (!this.head || !this.head.first && !this.head.parent && this.head.size !== st.size && this.head.size < 4 * MB) this.head = readHeadOf(this.file, st);
    if (this.head.started > now) this.head.started = st.birthtimeMs || null;
  }
}

export class Codex {
  constructor({ folder = process.env.CODEX_HOME || path.join(os.homedir(), '.codex'), env = !!process.env.CODEX_HOME } = {}) {
    this.tool = TOOL;
    this.folder = folder;
    this.where = env ? 'the folder set in CODEX_HOME' : '~/.codex';
    this.records = new Records(path.join(folder, 'sessions'), 3, n => /^rollout-.*\.jsonl$/.test(n));
    this.sessions = new Map();
    this.titles = new Map();
  }

  /** Where a change can be seen the moment it happens. */
  places() {
    return [
      { dir: this.records.root, deep: true, wanted: n => n.endsWith('.jsonl'), folders: () => this.records.folders() },
      { dir: this.folder, deep: false, wanted: n => n === 'session_index.jsonl' },
    ];
  }
  touch(file) { this.records.touch(file); }

  /** Codex keeps the names of its threads in one growing list. The last line for a thread wins. */
  readTitles() {
    try {
      const file = path.join(this.folder, 'session_index.jsonl'), st = fs.lstatSync(file), mark = `${st.size}:${st.mtimeMs}`;
      if (mark === this.titlesMark) return;
      const from = Math.max(0, st.size - 2 * MB);
      this.titles = new Map();
      eachRecord(readAt(file, from, st.size - from), m => {
        if (typeof m.id === 'string' && typeof m.thread_name === 'string') this.titles.set(m.id, m.thread_name);
      }, { cut: from > 0 });
      this.titlesMark = mark;
    } catch (e) { if (e.code === 'ENOENT') { this.titles.clear(); this.titlesMark = null; } }      // without the list a thread has no name
  }

  async poll(now, breathe = async () => {}) {
    const since = now - DAY;
    let files;
    try { files = this.records.recent(now, since); } catch (e) { return { source: sourceTrouble(e, TOOL, this.where), sessions: [] }; }
    this.readTitles();
    const left = { found: 0, foreign: 0, agents: 0, programs: 0, locked: 0 };
    const rows = [], kids = [], all = new Map(), keep = new Set();
    for (const { file, st } of files) {
      keep.add(file);
      let s = this.sessions.get(file);
      const fresh = !s;
      if (!s) {
        this.sessions.set(file, s = new Session(file));
        Object.assign(s.tail, { first: 256 * KB });
      }
      try { s.read(st, now); } catch { if (!s.head || !s.track.activity) { left.locked++; continue; } }
      if (fresh) await breathe();
      const { head, track } = s;
      if (!head.known && !track.known) { if (head.lines) left.foreign++; continue; }
      if (!head.id || (track.activity ?? 0) < since) continue;
      // Taken up again, a thread can have two files. The one where more happened last stands for it.
      const other = all.get(head.id);
      if (!other || track.activity > other.track.activity) all.set(head.id, s);
    }
    for (const s of all.values()) {
      const { head, track } = s;
      if (head.parent) { kids.push(s); continue; }
      const first = head.first ?? track.first;
      if (!first && !track.tools && !track.last && !s.blind) continue;           // opened, and nothing asked yet
      if ((first?.worker || head.side) && !track.asks.size && track.people <= (first?.byAgent ? 0 : 1)) { left.agents++; continue; }
      if (!track.tools && track.prompts < 2 && !track.waits && !s.blind && head.exec) { left.programs++; continue; }
      rows.push(s);
    }
    for (const f of this.sessions.keys()) if (!keep.has(f)) this.sessions.delete(f);
    const under = new Map(rows.map(s => [s, []]));
    for (const k of kids) {                       // a helper of a helper belongs to the thread at the top
      let up = all.get(k.head.parent);
      for (let i = 0; up?.head.parent && i < 20; i++) up = all.get(up.head.parent);
      under.get(up)?.push(k);
    }
    const sessions = rows.map(s => {
      const mine = under.get(s).sort((a, b) => (b.track.activity ?? 0) - (a.track.activity ?? 0)).slice(0, HELPERS);
      const moved = Math.max(s.track.activity ?? 0, ...mine.map(k => k.track.activity ?? 0));
      return {
        key: 'codex:' + s.head.id, tool: TOOL, cwd: s.head.cwd, started: s.head.started, activity: moved,
        title: firstName([this.titles.get(s.head.id)], (s.head.first ?? s.track.first)?.text),
        model: s.track.name ?? modelName(s.head.model), view: s.track.view(now, { moved }),
        helpers: mine.map(k => {
          const v = k.track.view(now, { helper: true });
          return { id: String(k.head.id).slice(-12), job: k.head.job, tool: TOOL, state: v.state, doing: v.doing, model: k.track.name ?? modelName(k.head.model), areas: null };
        }),
        claims: [s, ...mine].flatMap(k => [...k.track.claims]),
      };
    });
    left.found = sessions.length;
    return { left, sessions };
  }
}
