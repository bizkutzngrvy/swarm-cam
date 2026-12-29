import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { report } from '../../live/start.mjs';
import { MIN, SLASH_HOME, WIN_HOME, c, claude, codex, uuid, world, x } from './make.mjs';

const n = Date.now();
const one = async (t, list, o) => {
  const w = world(t), s = codex(w, w.project('kite'), list, o), feed = await w.read();
  return { w, s, feed, t: feed.threads[0] };
};
const begin = [x.start(n - 9 * MIN), x.model(n - 9 * MIN), x.user(n - 9 * MIN, '# AGENTS.md instructions\nnotes'), x.user(n - 9 * MIN, 'Make a kite game')];

test('working, with a friendly model and a bare file name', async t => {
  const patch = '*** Begin Patch\n*** Update File: ' + SLASH_HOME + '/k/wind.js\n@@\n-SECRET-LINE\n';
  const r = await one(t, [...begin, x.call(n - MIN, 'apply_patch', { input: patch })]);
  assert.deepEqual([r.t.state, r.t.title, r.t.project, r.t.tool, r.t.model, r.t.doing, r.t.since_min], ['working', 'Make a kite game', 'kite', 'Codex', 'GPT-5.1 Codex Max', 'Editing wind.js', 8]);
  assert.ok(!JSON.stringify(r.feed).includes('SECRET-LINE'));
  assert.equal((await one(t, [...begin, x.call(n - MIN, 'exec_command', { cmd: 'COMMAND-TEXT' })])).t.doing, 'Running a command');
});

test('done, asks at the end, and unknown', async t => {
  assert.equal((await one(t, [...begin, x.end(n - MIN, 'The kite flies.')])).t.state, 'done');
  const q = (await one(t, [...begin, x.end(n - MIN, 'It flies. Should the wind get stronger later on?')])).t;
  assert.deepEqual([q.state, q.question.text], ['asks', 'Should the wind get stronger later on?']);
  assert.equal((await one(t, [x.start(n - 60 * MIN), x.user(n - 60 * MIN, 'Make a kite'), x.call(n - 40 * MIN, 'shell', {})])).t.state, 'unknown');
  assert.equal((await one(t, [...begin, x.abort(n - MIN, 'interrupted')])).t.state, 'done');
});

test('asks: an open question from a tool', async t => {
  const ask = x.call(n - 5 * MIN, 'request_user_input', { questions: [{ id: 'a', question: 'Day or night?', options: [{ label: 'Day', description: '' }, { label: 'Night', description: '' }] }] }, 'q');
  const r = (await one(t, [...begin, ask])).t;
  assert.deepEqual(r.question, { text: 'Day or night?', options: ['Day', 'Night'], since_min: 0 });
  assert.equal((await one(t, [...begin, ask, x.output(n - MIN, 'q')])).t.state, 'working');
  const side = x.call(n - 5 * MIN, 'request_user_input_async', { questions: [{ title: 'Day or night?', options: ['Day', 'Night'] }] }, 's');
  const open = [...begin, side, x.output(n - 5 * MIN, 's', '{"accepted":true}'), x.end(n - 4 * MIN, 'I asked you something.')];
  assert.equal((await one(t, open)).t.state, 'asks');
  assert.equal((await one(t, [...open, x.start(n - 2 * MIN), x.user(n - 2 * MIN, 'Night')])).t.state, 'working');
});

test('stuck: an error, a limit', async t => {
  const r = (await one(t, [...begin, x.end(n - MIN, null, { message: 'x', codex_error_info: 'usage_limit_exceeded' })])).t;
  assert.deepEqual([r.state, r.doing], ['stuck', 'Stopped by a usage limit']);
  assert.equal((await one(t, [...begin, x.row('event_msg', n - MIN, { type: 'error', message: 'stream lost' }), x.end(n - MIN, null)])).t.state, 'stuck');
  assert.equal((await one(t, [...begin, x.abort(n - MIN, 'budget_limited')])).t.state, 'stuck');
});

test('the name from the list of threads wins', async t => {
  const w = world(t), s = codex(w, w.project('kite'), [...begin, x.end(n - MIN, 'Ok.')]);
  w.file(path.join(w.codex, 'session_index.jsonl'), [{ id: s.id, thread_name: 'Old name' }, { id: s.id, thread_name: 'Kite over the sea' }].map(l => JSON.stringify(l)).join('\n') + '\n{"id":"' + s.id);
  assert.equal((await w.read()).threads[0].title, 'Kite over the sea');
});

test('sub-agents become helpers of the thread at the top', async t => {
  const w = world(t), dir = w.project('kite'), top = codex(w, dir, [...begin, x.call(n - 5 * MIN, 'spawn_agent', { message: 'PROMPT-TEXT' })]);
  const spawn = (parent, agent_path) => ({ thread_source: 'subagent', parent_thread_id: parent, agent_path, source: { subagent: { thread_spawn: { parent_thread_id: parent, depth: 1, agent_path } } } });
  const kid = codex(w, dir, [x.start(n - 5 * MIN), x.model(n - 5 * MIN), x.call(n - MIN, 'shell', {})], { meta: spawn(top.id, '/root/wind_check') });
  codex(w, dir, [x.start(n - 5 * MIN), x.end(n - 2 * MIN, 'Is it fine?')], { meta: spawn(kid.id, '/root/wind_check/sails') });
  codex(w, dir, [x.start(n - 5 * MIN), x.end(n - 2 * MIN, 'Alone.')], { meta: spawn(uuid(), '/root/lost') });
  const feed = await w.read();
  assert.equal(feed.threads.length, 1);
  assert.deepEqual(feed.threads[0].helpers.map(h => [h.job, h.state]).sort(), [['sails', 'done'], ['wind check', 'working']]);
  assert.equal(feed.sources[1].found, 1);
});

test('errands of programs are left out', async t => {
  const w = world(t), dir = w.project('kite');
  codex(w, dir, [x.start(n - MIN), x.user(n - MIN, 'Make a word for it'), x.end(n - MIN, 'Kite')], { meta: { source: 'exec' } });
  codex(w, dir, [x.start(n - MIN), x.user(n - MIN, 'Review this change'), x.end(n - MIN, 'Fine')], { meta: { thread_source: 'subagent', source: { subagent: 'review' } } });
  const feed = await w.read();
  assert.equal(feed.threads.length, 0);
  assert.equal(feed.sources[1].state, 'none');
  assert.equal(feed.sources[1].note, 'No Codex sessions in the last 24 hours. 1 session started by other agents left out. 1 small background session left out');
});

test('bad lines, a half line, odd payloads, Windows folders', async t => {
  const w = world(t);
  codex(w, WIN_HOME + '\\kites\\Red Kite', ['{oops', '{"type":"event_msg"}', '{"type":"event_msg","payload":7}', '{"type":"response_item","payload":{"type":"message","role":"user","content":"x"}}', '{"type":"event_msg","payload":{"type":"item_completed","item":null}}',
    ...begin, x.item(n - MIN, { type: 'FileChange', changes: { [WIN_HOME + '\\kites\\Red Kite\\sky.js']: { type: 'update' } } })], { end: '{"timestamp":"' });
  const r = (await w.read()).threads[0];
  assert.deepEqual([r.project, r.state, r.doing], ['Red Kite', 'working', 'Editing sky.js']);
});

test('a name from the list of threads is cleaned as well', async t => {
  const w = world(t), dir = w.project('kite'), names = ['Use password="blue elephant" for testing', 'git push origin TESTBRANCH'];
  const ids = names.map(() => codex(w, dir, [...begin, x.end(n - MIN, 'Ok.')]).id);
  w.file(path.join(w.codex, 'session_index.jsonl'), ids.map((id, i) => JSON.stringify({ id, thread_name: names[i] })).join('\n') + '\n');
  const started = JSON.parse(fs.readFileSync(path.join(w.codex, 'sessions', '2030', '01', '02', `rollout-2030-01-02T03-04-05-${ids[1]}.jsonl`), 'utf8').split('\n', 1)[0]).payload.timestamp;
  const feed = await w.read();
  assert.deepEqual(feed.threads.map(x => x.title).sort(), [`Session in kite, ${new Date(started).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s/g, ' ')}`, 'Use password=[hidden] for testing']);
  assert.ok(!/elephant|TESTBRANCH/.test(JSON.stringify(feed)));
});

test('the list of threads is not read through a link', { skip: process.platform === 'win32' }, async t => {
  const w = world(t), s = codex(w, w.project('kite'), [...begin, x.end(n - MIN, 'Ok.')]);
  const out = w.file(path.join(w.dir, 'list.jsonl'), JSON.stringify({ id: s.id, thread_name: 'LINKED-WORDS' }) + '\n');
  fs.rmSync(path.join(w.codex, 'session_index.jsonl'));
  fs.symlinkSync(out, path.join(w.codex, 'session_index.jsonl'));
  assert.match((await w.read()).threads[0].title, /^Session in kite, /);
});

test('an error after a question or an answer is an error', async t => {
  const limit = { message: 'x', codex_error_info: 'usage_limit_exceeded' }, error = x.row('event_msg', n - 2 * MIN, { type: 'error', message: 'stream lost' });
  const ask = x.call(n - 5 * MIN, 'request_user_input', { questions: [{ id: 'a', question: 'Day or night?', options: [] }] }, 'q');
  const state = async (...list) => { const r = (await one(t, [...begin, ...list])).t; return [r.state, r.doing]; };
  assert.deepEqual(await state(ask, x.end(n - MIN, null, limit)), ['stuck', 'Stopped by a usage limit']);
  assert.deepEqual(await state(ask, error), ['stuck', 'Stopped: the connection was lost']);
  assert.deepEqual(await state(x.row('event_msg', n - 5 * MIN, { type: 'agent_message', message: 'Shall I go on?' }), error, x.end(n - MIN, 'Shall I go on?')), ['stuck', 'Stopped: the connection was lost']);
  assert.deepEqual(await state(error, x.abort(n - MIN, 'interrupted')), ['stuck', 'Stopped: the connection was lost']);
  assert.deepEqual(await state(error, x.row('event_msg', n - MIN, { type: 'agent_message', message: 'It works again.' }), x.end(n - MIN, 'It works again.')), ['done', null]);
});

test('a record that is replaced leaves nothing behind', async t => {
  const w = world(t), a = w.project('kite'), b = w.project('boat'), s = codex(w, a, [...begin, x.end(n - MIN, 'x'.repeat(5000))]);
  let clock = n;
  const f = w.feed({ now: () => clock });
  assert.equal((await w.read(f)).threads[0].project, 'kite');
  codex(w, b, [x.start(n - 9 * MIN), x.user(n - 9 * MIN, 'Make a boat'), x.end(n - MIN, 'Ok.')], { id: s.id });
  clock += 3000;
  assert.deepEqual((await w.read(f)).threads.map(x => [x.title, x.project, x.model]), [['Make a boat', 'boat', null]]);
});

test('many helpers do not hide their thread', async t => {
  const w = world(t), dir = w.project('kite'), top = codex(w, dir, [...begin, x.end(n - 50 * MIN, 'Shall I go on with the kite now?')], { at: n - 50 * MIN });
  const meta = { thread_source: 'subagent', parent_thread_id: top.id, source: { subagent: { thread_spawn: { parent_thread_id: top.id, depth: 1 } } } };
  for (let i = 0; i < 410; i++) codex(w, dir, [x.start(n - 5 * MIN), x.end(n - MIN, 'Ok.')], { meta });
  const feed = await w.read();
  assert.deepEqual([feed.threads.length, feed.threads[0].state, feed.threads[0].helpers.length], [1, 'asks', 50]);
});

test('a real request is never taken for an errand', async t => {
  const w = world(t), dir = w.project('kite');
  codex(w, dir, [x.start(n - 9 * MIN), x.user(n - 9 * MIN, 'Create a title screen for my game'), x.end(n - MIN, 'Shall it be red or blue in the end?')]);
  codex(w, dir, [x.start(n - 9 * MIN), x.user(n - 9 * MIN, 'Generate a summary of this transcript for the film crew'), x.end(n - 3 * MIN, 'Here it is.')]);
  codex(w, dir, [x.start(n - 9 * MIN), x.user(n - 9 * MIN, 'Plan my trip'), x.end(n - 2 * MIN, 'Which city do you want to start in?')], { meta: { source: 'exec' } });
  assert.deepEqual((await w.read()).threads.map(x => x.title), ['Create a title screen for my game', 'Plan my trip', 'Generate a summary of this transcript for the film crew']);
});

test('found, shown and left out agree when both tools share the board', async t => {
  const w = world(t), dir = w.project('kite');
  for (let i = 0; i < 40; i++) {
    codex(w, dir, [x.start(n - 90 * MIN), x.user(n - 90 * MIN, `Kite ${i}`), x.end(n - (2 * i + 1) * MIN, 'Ok.')]);
    claude(w, dir, [c.user(n - 90 * MIN, `Boat ${i}`), c.say(n - (2 * i + 2) * MIN, 'Ok.')]);
  }
  const feed = await w.read(), out = report(feed).join('\n');
  assert.deepEqual(feed.sources.map(s => [s.found, s.shown, feed.threads.filter(t => t.tool === s.tool).length]), [[40, 30, 30], [40, 30, 30]]);
  for (const s of feed.sources) assert.equal(s.note, '40 sessions in the last 24 hours. 10 with older activity are not shown');
  assert.match(out, /Codex: 40 sessions in the last 24 hours\. 10 with older activity are not shown\.\n {2}Shown: 30 done\./);
});

test('a new turn forgets the error of the one before', async t => {
  const r = await one(t, [...begin, x.row('event_msg', n - 5 * MIN, { type: 'error', message: 'timeout' }), x.start(n - 3 * MIN), x.end(n - MIN, 'All is well.')]);
  assert.deepEqual([r.t.state, r.t.doing], ['done', null]);
});

test('one session in two files is one row, the newest', async t => {
  const w = world(t), dir = w.project('kite'), id = uuid();
  const old = codex(w, dir, [...begin, x.end(n - 7 * MIN, 'Ok.')], { id });
  fs.renameSync(old.file, old.file.replace('03-04-05', '03-04-06'));
  codex(w, dir, [...begin, x.end(n - MIN, 'Shall I go on with the kite now?')], { id, at: n - 30 * MIN });
  const feed = await w.read();
  assert.deepEqual([feed.threads.map(x => x.state), feed.sources[1].found], [['asks'], 1]);
});

test('names go when the list of threads goes', async t => {
  const w = world(t);
  codex(w, w.project('kite'), [...begin, x.end(n - MIN, 'Ok.')]);
  let clock = n;
  const f = w.feed({ now: () => clock });
  assert.equal((await w.read(f)).threads[0].title, 'Make a kite game');
  fs.rmSync(path.join(w.codex, 'session_index.jsonl'));
  clock += 3000;
  assert.match((await w.read(f)).threads[0].title, /^Session in kite, /);
});
