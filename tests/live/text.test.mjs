import assert from 'node:assert/strict';
import os from 'node:os';
import test from 'node:test';
import { clean, cut, endingQuestion, fileName, modelName, prompt, sameWords, title } from '../../live/text.mjs';
import { SLASH_HOME, WIN_HOME } from './make.mjs';

const letters = 'aB3dE5fG7hJ9kL2mN4pQ6rS8tU1vW3xY5z';
const SECRETS = [
  'sk-' + 'ant-api03-' + letters, 'sk-' + 'proj-' + letters, 'gh' + 'p_' + letters, 'github' + '_pat_' + letters, 'AK' + 'IA' + 'ABCDEFGHIJKLMNOP',
  'xo' + 'xb-123456-' + letters, 'ey' + 'JhbGciOi.' + letters + '.' + letters, 'np' + 'm_' + letters, 'AI' + 'za' + letters, letters + letters,
  'd41d8cd98f00b204e9800998ecf8427e',
];

test('keys and tokens never come out', () => {
  for (const s of SECRETS) {
    for (const text of [`Use ${s} for this`, `key=${s}`, `"${s}"`, `(${s})`]) {
      const out = clean(text, 500);
      assert.ok(!out.includes(s) && !out.includes(s.slice(-12)), `${s.slice(0, 6)}: ${out}`);
    }
  }
  for (const [text, gone] of [['password: hunter2', 'hunter2'], ['DB_PASSWORD=tiger99', 'tiger99'], ['my api key is zebra77', 'zebra77'], ['Bearer abcdef123456', 'abcdef123456'], ['write to sam' + '@' + 'example.com', 'example.com']]) {
    assert.ok(!clean(text).includes(gone), clean(text));
  }
});

test('ordinary words stay as they are', () => {
  for (const s of ['Make the login token page nicer', 'Fix the password screen', 'a-very-long-branch-name-for-a-small-change', 'Level 12: The Big Bridge (part 2/3)', 'Is 3/4 of it done?', 'and/or', '\u6e38\u620f\u7684\u6865 \ud83c\udf09']) assert.equal(clean(s), s);
});

test('paths become bare names, whatever system wrote them', () => {
  for (const [text, want] of [
    [`Look at ${SLASH_HOME}/games/bridge/player.js please`, 'Look at player.js please'],
    [`Look at ${WIN_HOME}\\games\\bridge\\player.js please`, 'Look at player.js please'],
    [`Look at ${WIN_HOME.replaceAll('\\', '/')}/games/player.js`, 'Look at player.js'],
    ['See ~/notes/todo.md', 'See todo.md'],
    [`It is in ${SLASH_HOME}`, 'It is in the home folder'],
    ['Open file://' + SLASH_HOME + '/a/b.html now', 'Open b.html now'],
    ['Open https://user:pw' + '@' + 'example.com/a/b?token=1 now', 'Open example.com now'],
    ['Share \\\\server\\team\\plan.md', 'Share plan.md'],
  ]) assert.equal(clean(text), want);
  assert.ok(!clean(`In ${os.homedir()}/a b/c.txt`).includes(os.homedir()));
  assert.ok(!clean('-Users-' + 'sam-games').includes('sam'));
});

test('tags, code and control marks are taken out', () => {
  assert.equal(clean('<b>Hello</b> **there** `you`'), 'Hello there you');
  assert.equal(clean('Run `rm -rf build` now?'), 'Run a command now?');
  assert.equal(clean('Before\n```\nsecret code\n```\nafter'), 'Before after');
  assert.equal(clean('a\u202eb\u0000c\u200bd'), 'a b c d');
  assert.equal(clean('   \n '), null);
  assert.equal(clean(42), null);
});

test('cutting keeps whole characters', () => {
  const s = cut('\ud83d\ude80'.repeat(50), 21);
  assert.ok(s.isWellFormed?.() ?? true);
  assert.ok(s.length <= 21 && s.endsWith('\u2026'));
});

test('what an opening message is', () => {
  assert.equal(prompt('<system-reminder>note</system-reminder>Build me a site').text, 'Build me a site');
  assert.equal(prompt('<command-name>/clear</command-name>'), null);
  assert.equal(prompt('<command-message>film</command-message><command-name>/film</command-name><command-args>a short one</command-args>').text, '/film a short one');
  assert.equal(prompt('# AGENTS.md instructions for x'), null);
  assert.equal(prompt('[Request interrupted by user]'), null);
  assert.deepEqual((({ byAgent, worker }) => ({ byAgent, worker }))(prompt('[Tool: the agent in thread "x" sent this message, not the user.]\n\nAct as the review sub-agent for this task.')), { byAgent: true, worker: true });
});

test('only a question at the very end counts', () => {
  assert.equal(endingQuestion('The bridge is done.\n\nShould the lava glow at night as well?'), 'Should the lava glow at night as well?');
  assert.equal(endingQuestion('I can use red or blue. Which one?'), 'I can use red or blue. Which one?');
  assert.equal(endingQuestion('**Shall I start with the first level now?**'), 'Shall I start with the first level now?');
  assert.equal(endingQuestion('\u6211\u5e94\u8be5\u5f00\u59cb\u5417\uff1f'), '\u6211\u5e94\u8be5\u5f00\u59cb\u5417\uff1f');
  for (const s of ['Is it red? Yes, it is.', 'All done.', '```\nwhat?\n```', '', null]) assert.equal(endingQuestion(s), null);
  assert.ok(endingQuestion('Why ' + 'and why '.repeat(100) + '?').length <= 300);
});

test('models get the name people know', () => {
  for (const [id, name] of [
    ['claude-opus-5-6', 'Opus 5.6'], ['claude-opus-4-5-20251101', 'Opus 4.5'], ['claude-sonnet-4-20250514', 'Sonnet 4'], ['claude-3-5-haiku-20241022', 'Haiku 3.5'], ['claude-opus-5-6[1m]', 'Opus 5.6'],
    ['us.anthropic.claude-sonnet-4-5-20250929-v1:0', 'Sonnet 4.5'], ['gpt-6.3-astra', 'GPT-6.3 Astra'], ['gpt-5.1-codex-max', 'GPT-5.1 Codex Max'], ['gpt-5', 'GPT-5'], ['o3', 'o3'], ['brand-new-thing', 'brand-new-thing'], ['<synthetic>', null], [null, null],
    [SLASH_HOME + '/models/tiny.gguf', 'tiny.gguf'],
  ]) assert.equal(modelName(id), name);
});

test('a file name is only a name', () => {
  assert.equal(fileName(SLASH_HOME + '/a/player.js'), 'player.js');
  assert.equal(fileName(WIN_HOME + '\\a\\player.js'), 'player.js');
  assert.equal(fileName(SLASH_HOME), null);
  assert.equal(fileName('/x/' + letters + letters + '.txt'), null);
});

const ALEX = ['', 'home', 'alex', 'game'].join('/');

test('a name with real shell syntax is dropped', () => {
  for (const s of [`git -C${ALEX} pull`, '$ npm test', './deploy.sh prod', 'rm -rf build', 'python tool.py --level 3', 'DB_HOST=db.internal.acme npm start', 'export TOKEN_FILE=a.txt', 'cd game && ls', 'cat a.txt | grep b', 'node a.js > out.txt', 'echo $(whoami)',
    'deployctl push --prod acme', 'git push origin TESTBRANCH', 'npm run ship-synthetic', 'const TEST_FILE = 5;', '```js\nconst TEST_FILE = 5;\n```', '`npm run ship-synthetic`', 'SELECT name FROM people;']) assert.equal(title(s), null, s);
});

test('a plain name stays, also when it begins with the name of a program', () => {
  for (const s of ['make gallery', 'Git checkout flow needs onboarding', 'git checkout flow needs onboarding', 'Git push notifications', 'npm install page', 'make a bridge game', 'find the bug in the lava', 'go fix the jump', 'python game about snakes', 'Docker build docs', 'Echo chamber level',
    'Open player.js and fix the jump', 'Add --dark flag to the tool', 'Explain the curl request', 'Kite | level 2', 'Sort the list by name', 'Fire & ice', 'Red > blue']) assert.equal(title(s), s);
});

test('a name that only repeats the message is known', () => {
  assert.ok(sameWords('Kite game', 'kite game.'));
  assert.ok(sameWords('Please build the thing that I drew\u2026', 'Please build the thing that I drew on paper'));
  assert.ok(!sameWords('Kite game', 'Kite game with wind and a very long tail'));
  assert.ok(!sameWords('Kite game', undefined));
});

test('secrets in quotes, after flags and after a name', () => {
  for (const [text, want] of [
    ['Use password="blue elephant" for testing', 'Use password=[hidden] for testing'],
    ["Use password: 'blue elephant' for testing", 'Use password: [hidden] for testing'],
    ['Use {"password": "blue elephant"} here', 'Use {"password": [hidden]} here'],
    ['Use password="blue elephant', 'Use password=[hidden]'],
    ['Check --password hunter2?', 'Check --password [hidden]?'],
    ['Check --api-key=blue?', 'Check --api-key=[hidden]?'],
    ['Check --password "blue elephant" now', 'Check --password [hidden] now'],
    ['Use the password hunter2 here', 'Use the password [hidden] here'],
    ['Fire Bob from Acme payroll before Friday, password is blue elephant', 'Fire Bob from Acme payroll before Friday, password is [hidden]'],
    ['The password is blue elephant, use it', 'The password is [hidden], use it'],
    ['Set DB_HOST=db.internal.acme first', 'Set DB_HOST=[hidden] first'],
    ['Set DB_HOST = db.internal.acme first', 'Set DB_HOST = [hidden] first'],
    ['Set DB_HOST: "db internal" first', 'Set DB_HOST: [hidden] first'],
    ['password: blue elephant', 'password: [hidden]'], ['Use password=`blue elephant` here', 'Use password=[hidden] here'], ['Use password=(blue elephant) here', 'Use password=[hidden] here'],
    ['<password>blue elephant</password>', '[hidden]'], ['Log in with -p hunter2 please', 'Log in with -p [hidden] please'], ['Auth: rewrite the login', 'Auth: rewrite the login'], ['Is it on https://example.com/a?b=c?', 'Is it on example.com?'],
    ['Pass --host db.internal.acme along', 'Pass --host [hidden] along'],
  ]) assert.equal(clean(text), want);
});

test('paths stuck to a flag or a word lose their folders', () => {
  for (const [text, want] of [
    [`Look at -C${ALEX} please`, 'Look at -Cgame please'], [`Look at --prefix=${ALEX} please`, 'Look at --prefix=[hidden] please'], [`Look at dir:${ALEX}/a.js please`, 'Look at dir:a.js please'],
    ['Open clients/acme/plan.md now', 'Open plan.md now'],
  ]) assert.equal(clean(text), want);
});

test('a question keeps its sense and loses its commands', () => {
  for (const [text, want] of [
    ['Shall I set `DB_HOST=db.internal.acme` and run `rm -rf build`?', 'Shall I set DB_HOST=[hidden] and run a command?'],
    ['Shall I set DB_HOST=db.internal.acme and run rm -rf build?', 'Shall I set DB_HOST=[hidden] and run a command?'],
    [`Can I run git -C${ALEX} pull now?`, 'Can I run a command now?'],
    ['May I git push origin TESTBRANCH before the review?', 'May I run a command before the review?'],
    ['Should I run git commit -m "fix Acme and Bob" && git push, or wait for you?', 'Should I run a command, or wait for you?'],
    ['Should I run deployctl push --prod acme to finish?', 'Should I run a command to finish?'],
    ['Is `blue elephant` the right value here?', 'Is blue elephant the right value here?'],
    ['Is `const TEST_FILE = 5;` the right value here?', 'Is some code the right value here?'],
    ['Is `player.js` the right file for this one?', 'Is player.js the right file for this one?'],
    ['```\nconst a = 1;\n\nconst TEST_FILE = 5;\n```\nIs this the value that you wanted?', 'Is this the value that you wanted?'],
  ]) assert.equal(endingQuestion(text), want);
});

test('a secret in quotes goes as one unit', () => {
  for (const p of ['password="blue elephant x"', 'password=\\"blue elephant x\\"', 'password "blue elephant x"', 'the password is "blue, elephant x"', 'password="blue\nelephant x"', 'password="blue\n\nelephant x"', 'password to use: "blue elephant x"', 'password=""blue elephant x""',
    'password="blue \\"elephant x"', '"password" "blue elephant x"', 'password => "blue elephant x"', 'password="blue elephant? x"', 'DB_PASS="blue. Elephant x"', "password 'blue elephant x'", '`password="blue elephant x"`', 'API key: \u201cblue elephant x\u201d']) {
    const out = endingQuestion(`Done.\n\nShall I use ${p} for the test?`);
    assert.ok(out && !/blue|lephant|\bx\b/i.test(out), `${p}: ${out}`);
  }
  assert.equal(clean('Put the "password" and "email" fields first'), 'Put the "password" and "email" fields first');
});

test('odd text never holds up the board', () => {
  for (const part of ['/', '/.', '\\', 'pass_pass-', '--pass-', 'token_', 'a-', '"\\"', '<a ', '_a ']) {
    const text = part.repeat(Math.ceil(3900 / part.length)), start = performance.now();
    clean(text + '!'); title(text + 'x'); endingQuestion(text + '?'); fileName(text + ' x');
    assert.ok(performance.now() - start < 5000, `${JSON.stringify(part)} took too long`);
  }
  assert.equal(fileName(SLASH_HOME + '//./'), null);
  assert.ok(!/hunter2/.test(clean('Set my_app-db__password_main=hunter2 and --my-api-key hunter2')));
});

test('what was pasted or is code is never the question', () => {
  assert.equal(endingQuestion('The page now says:\n> Are you sure about PASTED?'), null);
  assert.equal(endingQuestion('Shall I keep this line as it is now?\n> PASTED words, yes?'), 'Shall I keep this line as it is now?');
  assert.equal(endingQuestion('May I run this on your computer now?\n```\nrm -rf CODE\n```'), 'May I run this on your computer now?');
  assert.equal(endingQuestion('I renamed it to `ready?`'), null);
  assert.equal(endingQuestion('All done.\n<pasted_content id="1">\nIs it PASTED?\n</pasted_content>'), null);
});
