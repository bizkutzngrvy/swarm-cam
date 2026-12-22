import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { MIN, SLASH_HOME, WIN_HOME, c, claude, helper, note, uuid, world } from './make.mjs';

const now = () => Date.now();
const one = async (t, list, o, extra) => {
  const w = world(t), dir = w.project('bridge-game');
  const s = claude(w, dir, list, o);
  extra?.(w, s);
  const feed = await w.read();
  return { w, s, feed, t: feed.threads[0] };
};

test('working: a turn is running and the file moved', async t => {
  const n = now();
  const r = await one(t, [c.user(n - 5 * MIN, 'Build a bridge game'), c.use(n - MIN, 'Edit', { file_path: SLASH_HOME + '/g/player.js', old_string: 'x', new_string: 'y' })]);
  assert.equal(r.t.state, 'working');
  assert.equal(r.t.doing, 'Editing player.js');
  assert.equal(r.t.since_min, 4);                   // when it was last seen, a minute ago
  assert.equal(r.t.title, 'Build a bridge game');
  assert.equal(r.t.project, 'bridge-game');
  assert.equal(r.t.tool, 'Claude Code');
  assert.equal(r.t.model, 'Opus 4.5');
  assert.equal(r.t.said, null);
  assert.deepEqual(r.t.helpers, []);
  assert.deepEqual(r.feed.sources[0], { tool: 'Claude Code', state: 'ok', found: 1, note: '1 session in the last 24 hours' });
});

test('a turn that has not moved for 20 minutes is not called working', async t => {
  const n = now();
  const r = await one(t, [c.user(n - 60 * MIN, 'Build a bridge game'), c.use(n - 30 * MIN, 'Bash', { command: 'make' })]);
  assert.equal(r.t.state, 'unknown');
  assert.equal(r.t.doing, null);
});

test('a program that says it is idle ends the guess', async t => {
  const n = now();
  const r = await one(t, [c.user(n - 6 * MIN, 'Build a game'), c.use(n - 5 * MIN, 'Bash', { command: 'make' })], {}, (w, s) => note(w, s, 'idle', n - MIN));
  assert.equal(r.t.state, 'unknown');
});

test('asks: an open question, with its choices', async t => {
  const n = now(), ask = { questions: [{ question: 'Red lava or blue lava?', header: 'Lava', options: [{ label: 'Red', description: 'hot' }, { label: 'Blue', description: 'cold' }] }] };
  const r = await one(t, [c.user(n - 90 * MIN, 'Build a game'), c.use(n - 40 * MIN, 'AskUserQuestion', ask, 'q1')]);
  assert.equal(r.t.state, 'asks');
  assert.deepEqual(r.t.question, { text: 'Red lava or blue lava?', options: ['Red', 'Blue'], since_min: 0 });
  const again = await one(t, [c.user(n - 9 * MIN, 'Build a game'), c.use(n - 4 * MIN, 'AskUserQuestion', ask, 'q1'), c.result(n - MIN, 'q1')]);
  assert.equal(again.t.state, 'working');
  assert.equal(again.t.question, null);
});

test('asks: a plan or a permission that waits', async t => {
  const n = now();
  const plan = await one(t, [c.user(n - 9 * MIN, 'Build a game'), c.use(n - 4 * MIN, 'ExitPlanMode', { plan: 'PLAN-TEXT' })]);
  assert.equal(plan.t.state, 'asks');
  assert.equal(plan.t.question.text, 'The plan is ready. Can it go ahead?');
  const may = await one(t, [c.user(n - 9 * MIN, 'Build a game'), c.use(n - 4 * MIN, 'Bash', { command: 'COMMAND-TEXT' })], {}, (w, s) => note(w, s, 'waiting', n - 3 * MIN));
  assert.equal(may.t.state, 'asks');
  assert.equal(may.t.question.text, 'It is waiting for your permission: Running a command');
  assert.equal(may.t.question.since_min, 0);
  assert.ok(!JSON.stringify(may.feed).includes('KEY-FILE'));
});

test('asks: the last message ends in a question. done: it does not', async t => {
  const n = now();
  const q = await one(t, [c.user(n - 9 * MIN, 'Build a game'), c.say(n - 2 * MIN, 'The bridge stands.\n\nShould I add a dragon at the end?')]);
  assert.equal(q.t.state, 'asks');
  assert.equal(q.t.question.text, 'Should I add a dragon at the end?');
  const d = await one(t, [c.user(n - 9 * MIN, 'Build a game'), c.say(n - 2 * MIN, 'The bridge stands.')]);
  assert.equal(d.t.state, 'done');
  assert.deepEqual([d.t.since_min, d.t.seen_at], [0, new Date(n - 2 * MIN).toISOString()]);
  assert.equal(d.t.question, null);
  const stop = await one(t, [c.user(n - 9 * MIN, 'Build a game'), c.use(n - 3 * MIN, 'Bash', { command: 'x' }), c.user(n - 2 * MIN, [{ type: 'text', text: '[Request interrupted by user]' }])]);
  assert.equal(stop.t.state, 'done');
});

test('stuck: an error or a limit, until it goes on', async t => {
  const n = now();
  const limit = await one(t, [c.user(n - 9 * MIN, 'Build a game'), c.fail(n - 2 * MIN, 'rate_limit', 'You have hit your session limit')]);
  assert.equal(limit.t.state, 'stuck');
  assert.equal(limit.t.doing, 'Stopped by a usage limit');
  const cutOff = await one(t, [c.user(n - 9 * MIN, 'Build a game'), c.say(n - 2 * MIN, 'And then', 'max_tokens')]);
  assert.equal(cutOff.t.state, 'stuck');
  const on = await one(t, [c.user(n - 9 * MIN, 'Build a game'), c.fail(n - 5 * MIN, 'server_error', 'API Error'), c.use(n - MIN, 'Read', { file_path: 'a.txt' })]);
  assert.equal(on.t.state, 'working');
});

test('titles: the given name, then the made one, then the first request', async t => {
  const n = now(), list = [c.user(n - 9 * MIN, 'Please build the thing I drew'), c.say(n - MIN, 'Done.')];
  assert.equal((await one(t, list)).t.title, 'Please build the thing I drew');
  assert.equal((await one(t, [...list, c.made('Bridge game')])).t.title, 'Bridge game');
  assert.equal((await one(t, [...list, c.title('My lava game'), c.made('Bridge game')])).t.title, 'My lava game');
  assert.equal((await one(t, [c.user(n, '<system-reminder>note</system-reminder>', { isMeta: true }), ...list])).t.title, 'Please build the thing I drew');
});

test('a half-written last line waits for its end', async t => {
  const n = now(), w = world(t), dir = w.project('p');
  const half = JSON.stringify(c.say(n - MIN, 'All finished.'));
  const s = claude(w, dir, [c.user(n - 5 * MIN, 'Build a game'), c.use(n - 2 * MIN, 'Bash', { command: 'x' })], { end: half.slice(0, 60) });
  let clock = n;
  const f = w.feed({ now: () => clock });
  assert.equal((await w.read(f)).threads[0].state, 'working');
  fs.appendFileSync(s.file, half.slice(60));
  clock += 3000;
  assert.equal((await w.read(f)).threads[0].state, 'working');
  fs.appendFileSync(s.file, '\n');
  clock += 3000;
  assert.equal((await w.read(f)).threads[0].state, 'done');
});

test('bad JSON, odd values and unknown kinds do no harm', async t => {
  const n = now();
  const r = await one(t, ['{"type":"user",', 'not json at all', '[]', 'null', '42', '{"type":"brand-new","x":1}', '{"type":"user"}', '{"type":"assistant","message":null}', '{"type":"assistant","message":{"content":[null,3,{"type":"tool_use"}]}}',
    c.user(n - 5 * MIN, 'Build a game'), '{"type":"custom-title","customTitle":7}', c.say(n - MIN, 'Ready.')]);
  assert.equal(r.t.state, 'done');
  assert.equal(r.t.title, 'Build a game');
});

test('a changed format is said in words, and the other tool stays', async t => {
  const w = world(t);
  w.file(path.join(w.claude, 'projects', 'p', uuid() + '.jsonl'), '{"kind":"v9","body":{"text":"PRIVATE"}}\n'.repeat(5));
  w.file(path.join(w.codex, 'sessions', '2030', '01', '02', 'rollout-x.jsonl'), 'binary\u0000stuff\n'.repeat(5));
  const feed = await w.read();
  assert.deepEqual(feed.threads, []);
  for (const s of feed.sources) { assert.equal(s.state, 'error'); assert.match(s.note, /new way .* cannot read yet/); }
  assert.ok(!JSON.stringify(feed).includes('PRIVATE'));
});

test('missing and empty folders are no error', async t => {
  const w = world(t);
  const feed = await w.read();
  assert.deepEqual(feed.threads, []);
  assert.deepEqual(feed.sources.map(s => [s.state, s.found]), [['none', 0], ['none', 0]]);
  assert.equal(feed.sources[0].note, 'No Claude Code sessions on this computer yet. Looked in ~/.claude');
  fs.mkdirSync(path.join(w.claude, 'projects', 'p'), { recursive: true });
  fs.mkdirSync(path.join(w.codex, 'sessions'), { recursive: true });
  assert.deepEqual((await w.read()).sources.map(s => s.note), ['No Claude Code sessions in the last 24 hours', 'No Codex sessions in the last 24 hours']);
});

test('sessions older than a day are left out, also when the file was only touched', async t => {
  const n = now(), old = n - 25 * 60 * MIN;
  const r = await one(t, [c.user(old, 'Old work'), c.say(old, 'Done.')]);
  assert.equal(r.feed.threads.length, 0);
  const r2 = await one(t, [c.user(old, 'Old work'), c.say(old, 'Done.')], { at: old });
  assert.equal(r2.feed.sources[0].note, 'No Claude Code sessions in the last 24 hours');
});

test('a huge record is read from its ends', async t => {
  const n = now(), w = world(t), dir = w.project('big');
  const s = claude(w, dir, [c.user(n - 60 * MIN, 'Build a very large world')]);
  const fd = fs.openSync(s.file, 'a');
  const filler = JSON.stringify(c.result(n - 50 * MIN, 'x', 'z'.repeat(1 << 20))) + '\n';
  for (let i = 0; i < 90; i++) fs.writeSync(fd, filler);
  fs.writeSync(fd, JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'pic', content: 'A'.repeat(9 << 20) }] }, timestamp: new Date(n - 9 * MIN).toISOString() }) + '\n');
  fs.writeSync(fd, JSON.stringify(c.user(n - 4 * MIN, 'Now add rain')) + '\n' + JSON.stringify(c.use(n - MIN, 'Write', { file_path: 'rain.js', content: 'x' })) + '\n');
  fs.closeSync(fd);
  const f = w.feed(), at = performance.now();
  const r = (await w.read(f)).threads[0];
  assert.ok(performance.now() - at < 3000);
  assert.deepEqual([r.title, r.state, r.doing, r.since_min], ['Build a very large world', 'working', 'Writing rain.js', 3]);
});

test('a record that was written anew is read anew', async t => {
  const n = now(), w = world(t), dir = w.project('p');
  const s = claude(w, dir, [c.user(n - 9 * MIN, 'Build a game'), c.say(n - 8 * MIN, 'x'.repeat(5000))]);
  let clock = n;
  const f = w.feed({ now: () => clock });
  await w.read(f);
  claude(w, dir, [c.user(n - 2 * MIN, 'Build a game'), c.use(n - MIN, 'Bash', { command: 'x' })], { id: s.id });
  clock += 3000;
  assert.equal((await w.read(f)).threads[0].state, 'working');
});

test('unicode, and folders written the Windows way', async t => {
  const n = now(), w = world(t);
  claude(w, WIN_HOME + '\\games\\Lava Run', [c.user(n - 3 * MIN, '\u505a\u4e00\u4e2a\u6e38\u620f \ud83c\udf0b'), c.use(n - MIN, 'Edit', { file_path: WIN_HOME + '\\games\\Lava Run\\src\\\u6865.js' })]);
  claude(w, WIN_HOME, [c.user(n - 4 * MIN, 'Tidy up'), c.say(n - 3 * MIN, 'Done.')]);
  claude(w, SLASH_HOME, [c.user(n - 4 * MIN, 'Tidy up here'), c.say(n - 3 * MIN, 'Done.')]);
  const feed = await w.read(), r = feed.threads.find(x => x.project === 'Lava Run');
  assert.deepEqual([r.title, r.doing], ['\u505a\u4e00\u4e2a\u6e38\u620f \ud83c\udf0b', 'Editing \u6865.js']);
  assert.equal(feed.threads.filter(x => x.project === 'Home folder').length, 2);
});

test('sub-agents are helpers, not rows', async t => {
  const n = now();
  const r = await one(t, [c.user(n - 50 * MIN, 'Build a game'), c.use(n - 40 * MIN, 'Agent', { description: 'Draw the trees', prompt: 'PROMPT-TEXT' })], {}, (w, s) => {
    helper(w, s, [c.user(n - 40 * MIN, 'PROMPT-TEXT'), c.use(n - MIN, 'Write', { file_path: 'tree.js' })], { id: 'one' });
    helper(w, s, [c.user(n - 40 * MIN, 'PROMPT-TEXT'), c.say(n - 5 * MIN, 'Finished. Shall I go on?')], { id: 'two', job: 'Check the ' + SLASH_HOME + '/x/bridge.js' });
  });
  assert.equal(r.feed.threads.length, 1);
  assert.equal(r.t.state, 'working');               // it waits for a helper that still moves
  const [a, b] = ['one', 'two'].map(id => r.t.helpers.find(h => h.id === id));
  assert.deepEqual(a, { id: 'one', job: 'Draw the trees', tool: 'Claude Code', model: 'Opus 4.5', state: 'working', doing: 'Writing tree.js', areas: null });
  assert.deepEqual([b.state, b.job], ['done', 'Check the bridge.js']);
  assert.ok(!JSON.stringify(r.feed).includes('PROMPT-TEXT'));
});

test('two sessions in one project, and a worktree of it, share its name', async t => {
  const n = now(), w = world(t), dir = w.project('bridge-game');
  fs.mkdirSync(path.join(dir, 'src'));
  const tree = path.join(w.work, 'wt-7');
  w.file(path.join(tree, '.git'), `gitdir: ${path.join(dir, '.git', 'worktrees', 'wt-7')}\n`);
  for (const [d, title] of [[dir, 'One'], [path.join(dir, 'src'), 'Two'], [tree, 'Three']]) claude(w, d, [c.user(n - 3 * MIN, title + ' part'), c.say(n - MIN, 'Done.')]);
  const feed = await w.read();
  assert.deepEqual(feed.threads.map(x => x.project), ['bridge-game', 'bridge-game', 'bridge-game']);
  assert.equal(new Set(feed.threads.map(x => x.id)).size, 3);
});

test('what programs and agents start for themselves is left out and counted', async t => {
  const n = now(), w = world(t), dir = w.project('p');
  const mark = '[Host: the agent in thread "9" sent this message, not the user.]\n\n';
  claude(w, dir, [c.user(n - 3 * MIN, 'Generate a short title for this conversation: x'), c.say(n - 3 * MIN, 'Title')], { entry: 'sdk-ts' });
  claude(w, dir, [c.user(n - 3 * MIN, 'Hello'), c.say(n - 3 * MIN, 'Hi')], { entry: 'sdk-cli' });
  claude(w, dir, [c.user(n - 3 * MIN, 'Build it'), c.title('Host (background compaction)'), c.say(n - 3 * MIN, 'Ok')]);
  claude(w, dir, [c.user(n - 3 * MIN, mark + 'Act as the review sub-agent for this task.'), c.use(n - MIN, 'Bash', { command: 'x' })]);
  claude(w, dir, [c.user(n - 3 * MIN, mark + 'You lead the film.'), c.use(n - MIN, 'Bash', { command: 'x' })]);
  claude(w, dir, [c.user(n - 3 * MIN, mark + 'Act as the review sub-agent for this task.'), c.say(n - 2 * MIN, 'Ok.'), c.user(n - MIN, 'Add a dragon too')]);
  claude(w, dir, [c.user(n - 3 * MIN, 'Make a level'), c.use(n - MIN, 'Bash', { command: 'x' })], { entry: 'sdk-ts' });
  const feed = await w.read();
  assert.deepEqual(feed.threads.map(x => x.title).sort(), ['Act as the review sub-agent for this task', 'Make a level', 'You lead the film']);
  assert.equal(feed.sources[0].note, '3 sessions in the last 24 hours. 1 session started by other agents left out. 3 small background sessions left out');
});

test('a continued copy stands for the session it came from', async t => {
  const n = now(), w = world(t), dir = w.project('p'), a = uuid();
  const first = c.user(n - 50 * MIN, 'Make a level');
  claude(w, dir, [first, c.say(n - 40 * MIN, 'Done.')], { id: a, at: n - 40 * MIN });
  claude(w, dir, [{ ...first, forkedFrom: { sessionId: a } }, c.user(n - 9 * MIN, 'More'), c.say(n - 5 * MIN, 'Done.')]);
  assert.equal((await w.read()).threads.length, 1);
});

test('no more than the 60 newest', async t => {
  const n = now(), w = world(t), dir = w.project('p');
  for (let i = 0; i < 70; i++) claude(w, dir, [c.user(n - i * MIN - 1000, `Part ${i}`), c.say(n - i * MIN, 'Done.')], { at: n - i * MIN });
  const feed = await w.read();
  assert.equal(feed.threads.length, 60);
  assert.equal(feed.threads[0].title, 'Part 0');
  assert.equal(feed.sources[0].found, 60);
});

test('a file that cannot be opened is said, not thrown', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, async t => {
  const n = now(), w = world(t), dir = w.project('p');
  const s = claude(w, dir, [c.user(n - 3 * MIN, 'Make a level')]);
  fs.chmodSync(s.file, 0);
  const feed = await w.read();
  assert.equal(feed.sources[0].state, 'error');
  assert.match(feed.sources[0].note, /could not be opened/);
});
