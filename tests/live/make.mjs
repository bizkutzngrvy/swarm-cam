// Made-up sessions for the tests. Nothing here comes from a real record.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Claude } from '../../live/claude.mjs';
import { Codex } from '../../live/codex.mjs';
import { Feed } from '../../live/feed.mjs';

export const MIN = 60000;
export const SLASH_HOME = ['', 'Users', 'sam'].join('/');       // written in parts, so the privacy scan of this repo stays strict
export const WIN_HOME = ['C:', 'Users', 'Sam'].join('\\');
export const uuid = () => crypto.randomUUID();
export const iso = t => new Date(t).toISOString();

export function world(t) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'swarm-cam-test-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  const w = {
    dir, claude: path.join(dir, 'claude'), codex: path.join(dir, 'codex'), work: path.join(dir, 'work'),
    project(name, git = true) {
      const p = path.join(w.work, name);
      fs.mkdirSync(git ? path.join(p, '.git') : p, { recursive: true });
      return p;
    },
    file(p, data, at) {
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, data);
      if (at) fs.utimesSync(p, new Date(at), new Date(at));
      return p;
    },
    feed: (o = {}) => new Feed({ version: '9.9.9', home: path.join(dir, 'home'), readers: [new Claude({ folder: w.claude }), new Codex({ folder: w.codex })], ...o }),
    /** The feed at a moment, as the page gets it. */
    async read(f = w.feed()) { return JSON.parse(JSON.stringify(await f.read())); },
  };
  return w;
}

const lines = list => list.map(x => (typeof x === 'string' ? x : JSON.stringify(x))).join('\n') + '\n';

// ---- Claude Code
export function claude(w, cwd, list, { id = uuid(), entry = 'cli', at, end = '' } = {}) {
  const base = { isSidechain: false, userType: 'external', entrypoint: entry, cwd, sessionId: id, version: '2.1.0' };
  const file = path.join(w.claude, 'projects', 'folder-' + crypto.createHash('md5').update(cwd).digest('hex').slice(0, 8), id + '.jsonl');
  w.file(file, lines(list.map(x => (typeof x === 'string' || x.bare ? x.bare ?? x : { ...base, uuid: uuid(), ...x }))) + end, at);
  return { id, file };
}
export const c = {
  user: (at, content, more) => ({ type: 'user', message: { role: 'user', content }, timestamp: iso(at), ...more }),
  say: (at, text, stop = 'end_turn', more) => ({ type: 'assistant', message: { role: 'assistant', model: 'claude-opus-4-5-20251101', content: [{ type: 'text', text }], stop_reason: stop }, timestamp: iso(at), ...more }),
  use: (at, name, input, id = 'toolu_' + uuid()) => ({ type: 'assistant', message: { role: 'assistant', model: 'claude-opus-4-5-20251101', content: [{ type: 'tool_use', id, name, input }], stop_reason: 'tool_use' }, timestamp: iso(at) }),
  result: (at, id, content = 'ok') => ({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content }] }, toolUseResult: {}, timestamp: iso(at) }),
  fail: (at, error, text) => ({ type: 'assistant', isApiErrorMessage: true, error, message: { role: 'assistant', model: '<synthetic>', content: [{ type: 'text', text }], stop_reason: 'stop_sequence' }, timestamp: iso(at) }),
  title: (customTitle, id) => ({ bare: { type: 'custom-title', customTitle, sessionId: id } }),
  made: (aiTitle, id) => ({ bare: { type: 'ai-title', aiTitle, sessionId: id } }),
};
export function helper(w, session, list, { id = 'a' + crypto.randomBytes(6).toString('hex'), job = 'Draw the trees', at } = {}) {
  const dir = path.join(session.file.slice(0, -6), 'subagents');
  w.file(path.join(dir, `agent-${id}.meta.json`), JSON.stringify({ agentType: 'general-purpose', description: job }));
  w.file(path.join(dir, `agent-${id}.jsonl`), lines(list.map(x => ({ isSidechain: true, agentId: id, sessionId: session.id, ...x }))), at);
}
export function note(w, session, status, at, pid = process.pid) {
  w.file(path.join(w.claude, 'sessions', pid + '.json'), JSON.stringify({ pid, sessionId: session.id, status, statusUpdatedAt: at, kind: 'interactive' }));
  w.file(path.join(w.claude, 'sessions', pid + '.0000.key'), 'KEY-FILE-NEVER-READ');
}

// ---- Codex
export function codex(w, cwd, list, { id = uuid(), at, meta = {}, end = '' } = {}) {
  const file = path.join(w.codex, 'sessions', '2030', '01', '02', `rollout-2030-01-02T03-04-05-${id}.jsonl`);
  const first = { timestamp: iso(Date.now() - 60 * MIN), type: 'session_meta', payload: { id, timestamp: iso(Date.now() - 60 * MIN), cwd, originator: 'codex_cli_rs', source: 'cli', thread_source: 'user', ...meta } };
  w.file(file, lines([first, ...list]) + end, at);
  return { id, file };
}
const row = (type, at, payload) => ({ timestamp: iso(at), type, payload });
export const x = {
  row,
  model: (at, model = 'gpt-5.1-codex-max') => row('turn_context', at, { model }),
  start: at => row('event_msg', at, { type: 'task_started', turn_id: uuid() }),
  user: (at, text) => row('response_item', at, { type: 'message', role: 'user', content: [{ type: 'input_text', text }] }),
  call: (at, name, args, call_id = uuid()) => row('response_item', at, { type: 'function_call', name, arguments: JSON.stringify(args), call_id }),
  output: (at, call_id, output = 'ok') => row('response_item', at, { type: 'function_call_output', call_id, output }),
  item: (at, item) => row('event_msg', at, { type: 'item_completed', item }),
  end: (at, last_agent_message, error) => row('event_msg', at, { type: 'task_complete', last_agent_message, ...(error ? { error } : {}) }),
  abort: (at, reason) => row('event_msg', at, { type: 'turn_aborted', reason }),
};

// ---- pictures: true first bytes, then filling
export function png(width = 640, height = 360, size = 4000) {
  const b = Buffer.alloc(size, 7);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]).copy(b);
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b;
}
export function clip(size = 20000) {
  const b = Buffer.alloc(size);
  for (let i = 0; i < size; i++) b[i] = i % 251;
  Buffer.from([0x1a, 0x45, 0xdf, 0xa3]).copy(b);
  return b;
}
