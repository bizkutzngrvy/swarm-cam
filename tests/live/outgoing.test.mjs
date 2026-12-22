// Everything that leaves for the page, looked at as a whole: every place where words come in, for both tools.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { outgoing } from '../../live/feed.mjs';
import { clean, endingQuestion } from '../../live/text.mjs';
import { MIN, SLASH_HOME, WIN_HOME, c, claude, codex, helper, uuid, world, x } from './make.mjs';

const clock12 = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s/g, ' ');
const walk = (v, see, at = '') => { if (typeof v === 'string') see(v, at); else if (v && typeof v === 'object') for (const [k, y] of Object.entries(v)) walk(y, see, `${at}.${k}`); };

/** One text put into every place there is, in both tools. Gives back the feed. */
async function everywhere(t, text) {
  const n = Date.now(), w = world(t), dir = w.project('kite'), ask = { questions: [{ id: 'a', header: 'x', question: text, options: [{ label: text, description: text }, { label: 'Leave it' }] }] };
  const a = claude(w, dir, [c.user(n - 9 * MIN, 'Go on'), c.use(n - 4 * MIN, 'AskUserQuestion', ask)], { name: text });
  helper(w, a, [c.user(n - 3 * MIN, 'Part'), c.use(n - 2 * MIN, 'Read', { file_path: dir + '/a.js' })], { job: text });
  claude(w, dir, [c.user(n - 9 * MIN, 'Go on'), c.say(n - MIN, `Done.\n\n${text}\n\nShall I go on with this part now?`)], { name: null });
  claude(w, dir, [c.user(n - 9 * MIN, 'Go on'), c.say(n - MIN, `Done.\n\n${text} - shall I go on with this part now?`)], { name: null });
  const begin = [x.start(n - 9 * MIN), x.user(n - 9 * MIN, 'Go on')];
  const b = codex(w, dir, [...begin, x.call(n - 4 * MIN, 'request_user_input', ask, 'q')], { name: text });
  codex(w, dir, [x.start(n - 5 * MIN), x.call(n - MIN, 'shell', {})], { name: null, meta: { source: { subagent: { thread_spawn: { parent_thread_id: b.id, agent_role: text } } } } });
  codex(w, dir, [...begin, x.end(n - MIN, `Done.\n\n${text} - shall I go on with this part now?`)], { name: null });
  const feed = await w.read();
  assert.equal(feed.threads.length, 5);
  assert.equal(feed.threads.flatMap(r => r.helpers).length, 2);
  assert.equal(feed.threads.filter(r => r.question?.options.length).length, 2);
  return feed;
}
const never = async (t, texts, gone) => {
  for (const text of texts) walk(await everywhere(t, text), (v, at) => assert.ok(!gone.test(v), `${text}\n${at}: ${v}`));
};

test('a labelled secret goes, whatever label, mark or word stands before it', async t => {
  await never(t, ['The cookie is Winter845', 'The credentials are Orchard765', '**API key**: Saffron315', '**API key:** Saffron315', '__Token__ = Saffron315', '*Passcode*: Saffron315', '_api_key_: Saffron315', '`API key`: Saffron315', 'API\\_KEY: Saffron315', '<b>API key</b>: Saffron315', '[API key](https://example.com/a): Saffron315'], /Winter|Orchard|Saffron/);
  const labels = ['password', 'passwords', 'passcode', 'passphrase', 'PIN', 'PINs', 'secret', 'secrets', 'token', 'tokens', 'API key', 'API keys', 'api_key', 'access key', 'private key', 'cookie', 'cookies', 'session cookie', 'credential', 'credentials'];
  for (const l of labels) for (const mark of ['', '**', '__', '*', '_', '`', '~~']) for (const link of [' is ', ' are ', ' = ', '=', ': ', ':', ' is: ']) {
    const out = clean(`The ${mark}${l}${mark}${link}Orchard${/ $/.test(link) ? ' Winter' : ''}`, 300);
    assert.ok(!/Orchard|Winter/.test(out) && out.includes('[hidden]'), `${mark}${l}${link}: ${out}`);
  }
  for (const s of ['The credentials are sam, Orchard765', 'The PINs are 1234, 5678 and 9012', 'The passwords are "red fox" and "blue elephant"', 'credentials: sam / Orchard765']) assert.ok(!/Orchard|5678|9012|elephant|sam/.test(clean(s)), clean(s));
  assert.equal(clean('The first pass is done, and the pass is open'), 'The first pass is done, and the pass is open');
  assert.ok(!/Winter/.test(clean('The pass is Winter845')));
});

test('pasted and quoted words go everywhere, not only in a closing question', async t => {
  await never(t, ['Look here <pasted_content>RiverHawk</pasted_content>', 'Look here <pasted_content id="1">\nRiverHawk\n</pasted_content>', '<blockquote>RiverHawk</blockquote> looks good', 'It says\n> RiverHawk\n', '- > RiverHawk\n- fine', 'Look <document>a <quote>b</quote> RiverHawk</document>', 'Look here <pasted_content>RiverHawk'], /RiverHawk/);
  const feed = await everywhere(t, 'Look here <pasted_content>RiverHawk</pasted_content>');
  assert.deepEqual(feed.threads.map(r => r.title).filter(s => !s.startsWith('Session')), ['Look here', 'Look here']);
  assert.deepEqual(feed.threads.flatMap(r => r.helpers.map(h => h.job)), ['Look here', 'Look here']);
  assert.deepEqual(feed.threads.filter(r => r.question.options.length).map(r => [r.question.text, r.question.options]), Array(2).fill(['Look here', ['Look here', 'Leave it']]));
  // The beginning of a pasted part can lie outside of what is read.
  assert.equal(clean('RiverHawk</pasted_content> Shall I go on?'), 'Shall I go on?');
  assert.ok(!/RiverHawk/.test(endingQuestion('<pasted_content>' + 'RiverHawk '.repeat(900) + '</pasted_content>\nShall I go on with this part now?')));
  assert.equal(endingQuestion('Shall I use `<blockquote>` for the words of the king?'), 'Shall I use some code for the words of the king?');
  assert.equal(clean('Red > blue'), 'Red > blue');
});

test('a path in quotes or with escaped spaces keeps only its last part', async t => {
  const parts = ['Dove Studio', 'BayBranch', 'Final Proof', 'file.pdf'], home = SLASH_HOME, win = WIN_HOME;
  const paths = [home + '/' + parts.join('/'), '~/' + parts.join('/'), '/Volumes/' + parts.join('/'), '/srv/' + parts.join('/'), win + '\\' + parts.join('\\'), win.replaceAll('\\', '/') + '/' + parts.join('/'), win.replaceAll('\\', '\\\\') + '\\\\' + parts.join('\\\\'), '\\\\server\\' + parts.join('\\'), 'file://' + home + '/' + parts.join('/')];
  const texts = [];
  for (const p of paths) for (const [q, r] of ['""', "''", '``', '\u201c\u201d', '\u2018\u2019']) texts.push(`Open ${q}${p}${r} next`);
  for (const p of paths.filter(p => p.includes('/') && !/^[A-Z]:|^file/.test(p))) texts.push(`Open ${p.replaceAll(' ', '\\ ')} next`);
  for (const s of texts) assert.equal(clean(s, 300).replace(/["'\u201c\u201d\u2018\u2019]/g, ''), 'Open file.pdf next', s);
  assert.equal(clean(`Open ${win}\\Dove Studio\\Bay Branch\\file.pdf next`), 'Open file.pdf next');
  await never(t, [texts[0], texts[20], texts.at(-1)], /Dove|Studio|BayBranch|Proof|Final|sam/i);
  assert.equal(clean(`Open "${home}/Dove Studio/Bay`), 'Open "Bay');
  assert.equal(clean(`Open '${home}/Dove's Studio/a b/file.pdf' next`), "Open 'file.pdf' next");
  assert.equal(clean('Type "/film a short one" and/or "red / blue"'), 'Type "/film a short one" and/or "red / blue"');
});

test('plain words between backticks stay, code and commands do not', async t => {
  for (const s of ['Paper Station', 'Paper Station, Blue', 'Save & Exit', 'Level 2 (part one)', "Dove's Nest", 'Final Proof.pdf', '\u6e38\u620f \u6865', 'player.js']) assert.equal(endingQuestion(`Is \`${s}\` the right name for this one?`), `Is ${s} the right name for this one?`);
  for (const s of ['git status', 'npm run ship', 'make deploy', 'rm -rf build', 'docker compose up', 'pytest tests', '/usr/bin/env node x', '/usr/bin/python3 a.py --x', 'ls && pwd']) assert.equal(endingQuestion(`Is \`${s}\` the right thing for this one?`), 'Is a command the right thing for this one?', s);
  for (const s of ['const a = 1;', 'foo(bar, 2)', 'SELECT name FROM people', '{ "a": 1 }', 'if (x) return y']) assert.equal(endingQuestion(`Is \`${s}\` the right thing for this one?`), 'Is some code the right thing for this one?', s);
  const feed = await everywhere(t, 'Rename it to `Paper Station` here');
  assert.equal(feed.threads.filter(r => r.title === 'Rename it to Paper Station here').length, 2);
  walk(feed, v => assert.ok(v === 'Running a command' || !/some code|a command/.test(v), v));
});

test('a session whose folder is gone keeps the name of its project', async t => {
  const n = Date.now(), w = world(t), dir = w.project('paper boat'), at = n - 60 * MIN;
  claude(w, dir, [c.user(at, 'TYPED'), c.say(n - MIN, 'Done.')], { name: null });
  codex(w, dir, [x.start(n - 9 * MIN), x.user(n - 9 * MIN, 'TYPED'), x.end(n - 2 * MIN, 'Ok.')], { name: null, meta: { timestamp: new Date(at - 5 * MIN).toISOString() } });
  fs.rmSync(dir, { recursive: true });
  const feed = await w.read();
  assert.deepEqual(feed.threads.map(r => [r.project, r.title]), [['paper boat', `Session in paper boat, ${clock12(at)}`], ['paper boat', `Session in paper boat, ${clock12(at - 5 * MIN)}`]]);
});

test('nothing passes the last gate as it came, also not a field that is new', async t => {
  const bad = `The cookie is Winter845 <quote>RiverHawk</quote> "${SLASH_HOME}/Dove Studio/a.pdf"`;
  walk(outgoing({ brand_new: bad, deep: [{ id: bad, src: bad, at: bad, title: bad, project: bad, state: bad }] }), (v, at) => assert.ok(!/Winter|RiverHawk|Dove|sam/.test(v), at + ': ' + v));
  assert.deepEqual(outgoing({ title: '> RiverHawk', n: 5, no: null, yes: true, options: ['Red', '> RiverHawk'] }), { title: 'Session', n: 5, no: null, yes: true, options: ['Red'] });
  // A reader that brings its words as they are gets them cleaned too, and what is clean already does not change.
  const raw = { tool: 'Claude Code', poll: async () => ({ left: {}, sessions: [{ key: uuid(), tool: 'Claude Code', cwd: null, started: null, activity: Date.now(), title: bad, model: bad, view: { state: 'asks', since_min: 1, doing: bad, question: { text: bad, options: [bad], since_min: 1 } }, helpers: [{ id: bad, job: bad, tool: 'Claude Code', model: bad, state: 'done', doing: bad, areas: null }], claims: [] }] }) };
  const w = world(t), feed = await w.read(w.feed({ readers: [raw] }));
  assert.equal(feed.threads.length, 1);
  walk(feed, (v, at) => assert.ok(!/Winter|RiverHawk|Dove|sam/.test(v), at + ': ' + v));
  walk(await everywhere(t, 'Rename it to `Paper Station` in player.js'), (v, at) => assert.equal(outgoing({ [at.split('.').pop()]: v })[at.split('.').pop()], v));
  const none = await world(t).feed().read();
  assert.match(none.sources[0].note, /Looked in ~\/\.claude$/);
});
