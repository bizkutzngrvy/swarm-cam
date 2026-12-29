// The page side of the board reader, run without a browser: what it records for each file.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const CODE = fs.readFileSync(new URL('../../package/reader/use-reader.js', import.meta.url), 'utf8');

function reader() {
  const p = { at: 1000, feeds: [], notes: [], timers: [] };
  let listen;
  const world = {
    Set, Map, URL, Date: { now: () => p.at, parse: Date.parse },
    location: { protocol: 'http:', hostname: '127.0.0.1' },
    setTimeout: f => { p.timers.push(f); return p.timers.length; }, clearTimeout() {},
    document: { body: { appendChild() {} }, createElement: () => {
      const frame = { setAttribute() {}, remove() {}, contentWindow: { postMessage() {} }, addEventListener: (_, load) => { p.load = load; } };
      p.frame = frame; return frame;
    } },
    addEventListener: (_, f) => { listen = f; }, removeEventListener() {},
  };
  world.window = world;
  vm.runInNewContext(CODE, world);
  world.CCReader.start({ source: 'board', onfeed: f => p.feeds.push(f), onproblem: (notes, apart) => p.notes.push(JSON.parse(JSON.stringify([notes, apart]))) });
  p.say = data => listen({ source: p.frame.contentWindow, data });
  p.start = () => { p.load(); p.say({ cc: 'started' }); };
  p.board = (files, agents = Object.keys(files)) => p.say({ cc: 'board', agents, skipped: 0, files: Object.entries(files).map(([file, thread]) => ({ file, thread, error: thread ? null : 'could not be read' })) });
  // Through JSON: arrays from the page's own world are not the same kind as these.
  p.reads = () => JSON.parse(JSON.stringify(p.feeds.at(-1).threads.map((t, i) => [t.id, p.feeds.at(-1).reads[i].at, p.feeds.at(-1).reads[i].ok])));
  p.start();
  return p;
}

test('each file has its own record, and only a good read of it makes it current again', () => {
  const p = reader();
  p.board({ 'a.js': { id: 'a' }, 'b.js': { id: 'b' } });
  p.at = 2000; p.board({ 'a.js': null, 'b.js': { id: 'b' } });
  assert.deepEqual(p.reads(), [['a', 1000, false], ['b', 2000, true]]);
  p.at = 3000; p.say({ cc: 'board', agents: null, files: [], error: 'could not be read' });
  assert.deepEqual(p.reads(), [['a', 1000, false], ['b', 2000, false]]);
  assert.equal(p.notes.at(-1)[0].length, 1);
  assert.deepEqual(p.notes.at(-1)[1], [], 'a note on the whole board is told apart');
  p.at = 4000; p.board({ 'a.js': null, 'b.js': { id: 'b' } });
  assert.deepEqual(p.reads(), [['a', 1000, false], ['b', 4000, true]]);
  assert.deepEqual(p.notes.at(-1)[1], p.notes.at(-1)[0], 'a note on one file stays');
});

test('a problem, or a reader that does not come back, leaves no file current', () => {
  const p = reader();
  p.board({ 'a.js': { id: 'a' } });
  p.say({ cc: 'problem', error: 'the data could not be copied' });
  assert.deepEqual(p.reads(), [['a', 1000, false]]);
  p.board({ 'a.js': { id: 'a' } });
  const gone = { cc: 'board', agents: null, files: [] };
  p.say(gone); p.say(gone);            // two in a row: the frame is made again
  p.board({ 'a.js': { id: 'a' } });    // ignored: the new frame has not started
  p.feeds.length = 0; p.timers.at(-1)();
  assert.deepEqual(p.reads(), [['a', 1000, false]]);
  assert.deepEqual(p.notes.at(-1), [['Cannot read manual reports. Trying again.'], []]);
});

test('a board file cannot set its own record', () => {
  const p = reader();
  p.board({ 'a.js': { id: 'a', old: false, read_at: 9, reads: [], ok: true, at: 9 } });
  p.board({ 'a.js': null });
  assert.deepEqual(p.reads(), [['a', 1000, false]]);
  for (const key of ['old', 'read_at', 'reads', 'ok', 'at']) assert.ok(!(key in p.feeds.at(-1).threads[0]), key);
});
