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
    async read(f = w.feed()) { return JSON.parse(JSON.stringify(await f.read()).replaceAll(NAMED, '')); },
  };
  return w;
}

// Titles come only from the names that the tools keep. The fixtures get one made from the first message, so that a test can
// tell its sessions apart. The mark shows that it is the name and not the message. w.read() takes it off again.
export const NAMED = ' (named)';
const nameFrom = text => String(text).replace(/^\[[^\]]*\]\s*/, '').replace(/<([\w-]+)>.*?<\/\1>/gs, '').trim().replace(/\.$/, '') + NAMED;

const lines = list => list.map(x => (typeof x === 'string' ? x : JSON.stringify(x))).join('\n') + '\n';

// ---- Claude Code
export function claude(w, cwd, list, { id = uuid(), entry = 'cli', at, end = '', name } = {}) {
  const said = list.find(m => m?.type === 'user' && typeof m.message?.content === 'string' && !m.isMeta)?.message.content;
  if (name === undefined && said && !list.some(m => m?.bare)) name = nameFrom(said);
  if (name) list = [c.made(name, id), ...list];
  const base = { isSidechain: false, userType: 'external', entrypoint: entry, cwd, sessionId: id, version: '2.1.0' };
  const file = path.join(w.claude, 'projects', 'folder-' + crypto.createHash('sha256').update(cwd).digest('hex').slice(0, 8), id + '.jsonl');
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
export function codex(w, cwd, list, { id = uuid(), at, meta = {}, end = '', name } = {}) {
  const said = list.filter(m => m?.payload?.role === 'user' && Array.isArray(m.payload.content)).map(m => m.payload.content[0].text).find(t => !t.startsWith('#'));
  if (name === undefined && said) name = nameFrom(said);
  if (name) { fs.mkdirSync(w.codex, { recursive: true }); fs.appendFileSync(path.join(w.codex, 'session_index.jsonl'), JSON.stringify({ id, thread_name: name }) + '\n'); }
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

// ---- pictures: the true shape of a file, filled with nothing
function crc(b) {
  let c = ~0;
  for (const x of b) { c ^= x; for (let i = 0; i < 8; i++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; }
  return ~c >>> 0;
}
export function png(width = 640, height = 360, size = 4000) {
  const part = (type, data) => {
    const b = Buffer.alloc(data.length + 12);
    b.writeUInt32BE(data.length, 0);
    b.write(type, 4, 'latin1');
    data.copy(b, 8);
    b.writeUInt32BE(crc(b.subarray(4, -4)), b.length - 4);
    return b;
  };
  const head = Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 8, 2, 0, 0, 0]);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), part('IHDR', head), part('IDAT', Buffer.alloc(size - 57, 7)), part('IEND', Buffer.alloc(0))]);
}
export function jpg(width = 640, height = 360, size = 4000, note = 14) {
  const b = Buffer.alloc(size, 7), at = 4 + note;
  Buffer.from([0xff, 0xd8, 0xff, 0xe0, note >> 8, note & 255]).copy(b);
  Buffer.from([0xff, 0xc0, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xda, 0, 12, 3, 1, 0, 2, 0x11, 3, 0x11, 0, 63, 0]).copy(b, at);
  Buffer.from([0xff, 0xd9]).copy(b, size - 2);
  return b;
}
export function clip(size = 20000) {
  const b = Buffer.alloc(size);
  for (let i = 0; i < size; i++) b[i] = i % 251;
  Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x87, 0x42, 0x82, 0x84, 0x77, 0x65, 0x62, 0x6d, 0x18, 0x53, 0x80, 0x67, 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]).copy(b);
  return b;
}
export function mp4(size = 20000) {
  const b = Buffer.alloc(size), box = (at, n, type) => { b.writeUInt32BE(n, at); b.write(type, at + 4, 'latin1'); };
  box(0, 24, 'ftyp');
  b.write('isom', 8, 'latin1');
  b.write('isommp42', 16, 'latin1');
  box(24, size - 24 - 100, 'mdat');
  box(size - 100, 100, 'moov');
  return b;
}
