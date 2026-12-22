import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { MIN, SLASH_HOME, WIN_HOME, c, claude, helper, note, png, uuid, world } from './make.mjs';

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
  assert.deepEqual(r.feed.sources[0], { tool: 'Claude Code', state: 'ok', found: 1, shown: 1, note: '1 session in the last 24 hours' });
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

const clock12 = (t, second) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', second }).replace(/\s/g, ' ');
test('titles: the given name, then the made one, then the project and the time. Never the message', async t => {
  const n = now(), at = n - 9 * MIN, list = [c.user(at, 'TYPED words of a person, please'), c.say(n - MIN, 'Done.')], plain = `Session in bridge-game, ${clock12(at)}`;
  const names = async (...more) => { const r = await one(t, [...list, ...more], { name: null }); assert.ok(!JSON.stringify(r.feed).includes('TYPED')); return r.t.title; };
  assert.equal(await names(), plain);
  assert.equal(await names(c.made('Bridge game')), 'Bridge game');
  assert.equal(await names(c.title('My lava game'), c.made('Bridge game')), 'My lava game');
  assert.equal(await names(c.title('git push origin TESTBRANCH'), c.made('Bridge game')), 'Bridge game');
  assert.equal(await names(c.title('TYPED words of a person, please')), plain);
  assert.equal(await names(c.made('TYPED words of a person\u2026')), plain);
  assert.equal(await names(c.made('npm run ship-synthetic')), plain);
});

test('sessions without a name can be told apart', async t => {
  const n = now(), w = world(t), dir = w.project('shoe store'), at = new Date(n - 90 * MIN).setSeconds(10, 0);
  for (const s of [at, at + 20000, at + 20000, at + 5 * MIN]) claude(w, dir, [c.user(s, 'TYPED'), c.say(n - MIN, 'Done.')], { name: null });
  const s = (await w.read()).threads.map(x => x.title).sort(), sec = 'numeric';
  assert.deepEqual(s, [`Session in shoe store, ${clock12(at, sec)}`, `Session in shoe store, ${clock12(at + 20000, sec)}`, `Session in shoe store, ${clock12(at + 20000, sec)} (2)`, `Session in shoe store, ${clock12(at + 5 * MIN)}`].sort());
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
  assert.deepEqual(feed.sources[0], { tool: 'Claude Code', state: 'ok', found: 70, shown: 60, note: '70 sessions in the last 24 hours. 10 with older activity are not shown' });
});

test('a file that cannot be opened is said, not thrown', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, async t => {
  const n = now(), w = world(t), dir = w.project('p');
  const s = claude(w, dir, [c.user(n - 3 * MIN, 'Make a level')]);
  fs.chmodSync(s.file, 0);
  const feed = await w.read();
  assert.equal(feed.sources[0].state, 'error');
  assert.match(feed.sources[0].note, /could not be opened/);
});

const POSIX = { skip: process.platform === 'win32' };
const pipe = file => { fs.mkdirSync(path.dirname(file), { recursive: true }); assert.equal(spawnSync('mkfifo', [file]).status, 0); };
/** Runs the check in a program of its own: a reader that waits on a pipe would hold the tests as well. */
const check = w => spawnSync(process.execPath, [path.join(import.meta.dirname ?? path.dirname(new URL(import.meta.url).pathname), '..', '..', 'bin', 'swarm-cam.mjs'), '--check'],
  { env: { ...process.env, CLAUDE_CONFIG_DIR: w.claude, CODEX_HOME: w.codex }, timeout: 8000, encoding: 'utf8' });

test('notes beside a record are not read through a link', POSIX, async t => {
  const n = now(), w = world(t), dir = w.project('p');
  const s = claude(w, dir, [c.user(n - 9 * MIN, 'Build a game'), c.use(n - 4 * MIN, 'Bash', { command: 'x' })]);
  helper(w, s, [c.use(n - MIN, 'Bash', { command: 'x' })], { id: 'one' });
  const meta = path.join(s.file.slice(0, -6), 'subagents', 'agent-one.meta.json'), session = path.join(w.claude, 'sessions', process.pid + '.json');
  const out = w.file(path.join(w.dir, 'elsewhere.json'), JSON.stringify({ description: 'LINKED-WORDS', pid: process.pid, sessionId: s.id, status: 'waiting', statusUpdatedAt: n }));
  fs.rmSync(meta);
  fs.symlinkSync(out, meta);
  fs.mkdirSync(path.dirname(session), { recursive: true });
  fs.symlinkSync(out, session);
  const feed = await w.read();
  assert.ok(!JSON.stringify(feed).includes('LINKED-WORDS'));
  assert.equal(feed.threads[0].state, 'working');
});

test('a pipe in the place of a record or a note holds nothing up', POSIX, async t => {
  const n = now(), w = world(t), dir = w.project('p');
  const s = claude(w, dir, [c.user(n - 9 * MIN, 'Build a game'), c.use(n - MIN, 'Bash', { command: 'x' })]);
  helper(w, s, [c.use(n - MIN, 'Bash', { command: 'x' })], { id: 'one' });
  const meta = path.join(s.file.slice(0, -6), 'subagents', 'agent-one.meta.json');
  fs.rmSync(meta);
  for (const f of [meta, path.join(w.claude, 'sessions', process.pid + '.json'), path.join(w.codex, 'session_index.jsonl'), path.join(path.dirname(s.file), uuid() + '.jsonl'), path.join(w.codex, 'sessions', '2030', '01', '02', 'rollout-x.jsonl')]) pipe(f);
  const tree = path.join(w.work, 'tree');
  pipe(path.join(tree, '.git'));
  claude(w, tree, [c.user(n - 9 * MIN, 'Build a tree'), c.say(n - MIN, 'Done.')]);
  const r = check(w);
  assert.equal(r.signal, null);
  assert.match(r.stdout, /Claude Code: 2 sessions in the last 24 hours/);
});

test('a note that is far too long is not read', async t => {
  const n = now(), w = world(t), dir = w.project('p');
  const s = claude(w, dir, [c.user(n - 9 * MIN, 'Build a game'), c.use(n - MIN, 'Bash', { command: 'x' })]);
  helper(w, s, [c.use(n - MIN, 'Bash', { command: 'x' })], { id: 'one' });
  const big = JSON.stringify({ description: 'LONG-WORDS' }) + ' '.repeat(16 << 20);
  w.file(path.join(s.file.slice(0, -6), 'subagents', 'agent-one.meta.json'), big);
  const real = fs.readFileSync, sizes = [];
  t.mock.method(fs, 'readFileSync', (...a) => { const r = real(...a); sizes.push(r.length); return r; });
  const feed = await w.read();
  assert.equal(feed.threads[0].helpers[0].job, null);
  assert.ok(Math.max(0, ...sizes) < 1 << 20);
});

test('a record that is replaced or cut short leaves nothing behind', async t => {
  const n = now(), w = world(t), a = w.project('first-game'), b = w.project('second-game');
  w.file(path.join(a, 'old.png'), png(), n - 20 * MIN);
  const s = claude(w, a, [c.user(n - 30 * MIN, 'Build the first'), c.title('First name'), c.use(n - 21 * MIN, 'Bash', { command: 'render old.png' }), c.say(n - 19 * MIN, 'x'.repeat(4000))]);
  helper(w, s, [c.use(n - 20 * MIN, 'Bash', { command: 'x' })], { id: 'one', at: n - 20 * MIN });
  const next = (words, more = '') => [c.user(n - 3 * MIN, words), c.say(n - 2 * MIN, 'Done.' + more)].map(m => JSON.stringify({ ...m, cwd: b, sessionId: s.id, entrypoint: 'cli' })).join('\n') + '\n';
  let clock = n;
  const f = w.feed({ now: () => clock });
  const look = async () => { clock += 3000; const x = (await w.read(f)).threads[0]; return [x.title.split(' in ')[0], x.project, x.makes.length]; };
  assert.deepEqual(await look(), ['First name', 'first-game', 1]);
  fs.writeFileSync(s.file, next('Build the second'));                         // cut short and written again
  assert.deepEqual(await look(), ['Session', 'second-game', 0]);
  assert.equal((await w.read(f)).threads[0].helpers.length, 0);       // the helper belonged to the first record
  fs.writeFileSync(s.file, next('Build the third', 'y'.repeat(9000)));       // written again, and longer than before
  assert.deepEqual(await look(), ['Session', 'second-game', 0]);
  fs.writeFileSync(s.file + '.new', next('Build the fourth', 'z'.repeat(20000)));
  fs.renameSync(s.file + '.new', s.file);                                     // another file in its place
  assert.deepEqual(await look(), ['Session', 'second-game', 0]);
});

const huge = (at, mb) => JSON.stringify(c.result(at, 'big', 'A'.repeat(mb << 20))) + '\n';
test('a very long last line does not lose the session', async t => {
  const n = now(), w = world(t), dir = w.project('p');
  const s = claude(w, dir, [c.user(n - 9 * MIN, 'Build a game'), c.use(n - 4 * MIN, 'Bash', { command: 'x' }, 'big')]);
  let clock = n;
  const f = w.feed({ now: () => clock });
  const look = async g => { clock += 3000; const x = (await w.read(g)).threads[0]; return [x?.title, x?.state, x?.doing]; };
  await look(f);
  fs.appendFileSync(s.file, huge(n - MIN, 9));
  assert.deepEqual(await look(f), ['Build a game', 'working', 'Running a command']);
  assert.deepEqual(await look(w.feed({ now: () => clock })), ['Build a game', 'working', 'Running a command']);
  fs.appendFileSync(s.file, huge(n - MIN, 9) + huge(n - MIN, 9) + '{"type":"file-history-snapshot","snapshot":{}}\n');
  assert.deepEqual(await look(f), ['Build a game', 'working', 'Running a command']);
  const cold = w.feed({ now: () => clock });
  assert.deepEqual(await look(cold), ['Build a game', 'working', 'Running a command']);
  fs.appendFileSync(s.file, JSON.stringify(c.say(n, 'All done.')) + '\n');
  assert.deepEqual(await look(cold), ['Build a game', 'done', null]);
});

test('an opening message that is too long to read still gives a row', async t => {
  const n = now(), w = world(t), dir = w.project('p');
  const s = claude(w, dir, [c.user(n - 9 * MIN, [{ type: 'image', source: { data: 'A'.repeat(9 << 20) } }, { type: 'text', text: 'Build this' }]), c.use(n - MIN, 'Bash', { command: 'x' })]);
  assert.ok(s.id);
  const [x] = (await w.read()).threads;
  assert.match(x.title, /^Session in p, \d+:\d\d [AP]M$/);
  assert.equal(x.state, 'working');
});

test('an error after a question is an error', async t => {
  const n = now(), ask = c.use(n - 5 * MIN, 'AskUserQuestion', { questions: [{ question: 'Red or blue?', options: [] }] }, 'q');
  const limit = await one(t, [c.user(n - 9 * MIN, 'Build a game'), ask, c.fail(n - 2 * MIN, 'rate_limit', 'You have hit your session limit')]);
  assert.deepEqual([limit.t.state, limit.t.doing, limit.t.question], ['stuck', 'Stopped by a usage limit', null]);
  const net = await one(t, [c.user(n - 9 * MIN, 'Build a game'), c.say(n - 5 * MIN, 'Shall I make the lava red or blue?'), c.fail(n - 2 * MIN, 'unknown', 'API Error: Connection error.')]);
  assert.deepEqual([net.t.state, net.t.doing], ['stuck', 'Stopped: the connection was lost']);
  const again = await one(t, [c.user(n - 9 * MIN, 'Build a game'), c.fail(n - 6 * MIN, 'rate_limit', 'limit'), ask]);
  assert.equal(again.t.state, 'asks');
});

test('a waiting note from before the last step says nothing', async t => {
  const n = now();
  const r = await one(t, [c.user(n - 9 * MIN, 'Build a game'), c.use(n - MIN, 'Bash', { command: 'x' })], {}, (w, s) => note(w, s, 'waiting', n - 5 * MIN));
  assert.deepEqual([r.t.state, r.t.question], ['working', null]);
});

test('an event from the future does not keep a session working', async t => {
  const n = now(), w = world(t), dir = w.project('p');
  claude(w, dir, [c.user(n - 9 * MIN, 'Build a game'), c.use(n - 5 * MIN, 'Bash', { command: 'x' }), c.use(n + 600 * MIN, 'Bash', { command: 'x' })]);
  let clock = n;
  const f = w.feed({ now: () => clock }), a = (await w.read(f)).threads[0];
  assert.deepEqual([a.state, a.seen_at], ['working', new Date(n - 5 * MIN).toISOString()]);
  clock = n + 60 * MIN;
  assert.equal((await w.read(f)).threads[0].state, 'unknown');
});

test('a real request is never taken for an errand', async t => {
  const n = now(), w = world(t), dir = w.project('p'), words = ['Create a title screen for my game', 'Write a summary of my book', 'Suggest names for my dragon', 'Summarize the title fight of last night', 'Write a short summary of the interview transcript for the film crew', 'Generate a summary of this transcript for the film crew'];
  for (const [i, text] of words.entries()) claude(w, dir, [c.user(n - 9 * MIN, text), c.say(n - (i + 1) * MIN, i % 2 ? 'Here it is.' : 'I can do that. Which colors do you want to see?')]);
  claude(w, dir, [c.user(n - 9 * MIN, 'Plan my trip'), c.say(n - MIN, 'Which city do you want to start in?')], { entry: 'sdk-ts' });
  claude(w, dir, [c.user(n - 9 * MIN, 'Light it'), c.title('Kite (background lighting)'), c.say(n - MIN, 'Lit.')]);
  claude(w, dir, [c.user(n - 9 * MIN, 'Hello'), c.say(n - MIN, 'Hi')], { entry: 'sdk-cli' });
  const feed = await w.read();
  assert.deepEqual(feed.threads.map(x => x.title).sort(), [...words, 'Plan my trip', 'Kite (background lighting)'].sort());
  assert.equal(feed.sources[0].note, '8 sessions in the last 24 hours. 1 small background session left out');
});

test('the newest are picked by what happened in them, not by the time of the file', async t => {
  const n = now(), w = world(t), dir = w.project('p');
  for (let i = 0; i < 65; i++) claude(w, dir, [c.user(n - 300 * MIN, `Old ${i}`), c.say(n - (200 + i) * MIN, 'Done.')], { at: n });
  claude(w, dir, [c.user(n - 9 * MIN, 'Build a game'), c.say(n - 2 * MIN, 'Shall I make the lava red or blue?')], { at: n - 60 * MIN });
  const feed = await w.read();
  assert.deepEqual([feed.threads.length, feed.threads[0].title, feed.threads[0].state], [60, 'Build a game', 'asks']);
  assert.deepEqual([feed.sources[0].found, feed.sources[0].shown], [66, 60]);
  assert.ok(!feed.threads.some(x => ['Old 59', 'Old 64'].includes(x.title)) && feed.threads.some(x => x.title === 'Old 58'));
});

test('a last line longer than anything that is read never drops the row', async t => {
  const n = now(), w = world(t), dir = w.project('p');
  const s = claude(w, dir, [c.user(n - 9 * MIN, 'Build a game'), c.use(n - 4 * MIN, 'Bash', { command: 'x' }, 'big')]);
  let clock = n;
  const f = w.feed({ now: () => clock });
  const look = async g => { clock += 3000; return (await w.read(g)).threads.map(x => [x.title, x.state]); };
  await look(f);
  const fd = fs.openSync(s.file, 'a'), part = Buffer.alloc(10 << 20, 65);
  fs.writeSync(fd, '{"type":"user","message":{"role":"user","content":[{"type":"tool_result","tool_use_id":"big","content":"');
  for (let i = 0; i < 7; i++) fs.writeSync(fd, part);
  fs.writeSync(fd, '"}]}}\n');
  assert.deepEqual(await look(f), [['Build a game', 'working']]);
  const cold = w.feed({ now: () => clock });
  assert.deepEqual(await look(cold), [['Build a game', 'unknown']]);
  fs.writeSync(fd, JSON.stringify(c.say(n, 'All done.')) + '\n');
  fs.closeSync(fd);
  assert.deepEqual(await look(f), [['Build a game', 'done']]);
  assert.deepEqual(await look(cold), [['Build a game', 'done']]);
});

test('events and notes from the future change nothing', async t => {
  const n = now(), far = n + 600 * MIN;
  const r = await one(t, [c.user(n - 9 * MIN, 'Build a game'), c.use(n - MIN, 'Edit', { file_path: 'a.js' }), c.say(far, 'Shall I stop now or go on with it?')], {}, (w, s) => note(w, s, 'waiting', far));
  assert.deepEqual([r.t.state, r.t.doing], ['working', 'Editing a.js']);
});

test('one session in two folders is one row, the newest', async t => {
  const n = now(), w = world(t), id = uuid();
  claude(w, w.project('a'), [c.user(n - 9 * MIN, 'Part'), c.say(n - 5 * MIN, 'Done.')], { id });
  claude(w, w.project('b'), [c.user(n - 9 * MIN, 'Part'), c.say(n - 2 * MIN, 'Shall I go on with the next part?')], { id, at: n - 30 * MIN });
  const feed = await w.read();
  assert.deepEqual([feed.threads.map(x => [x.project, x.state]), feed.sources[0].found], [[['b', 'asks']], 1]);
});
