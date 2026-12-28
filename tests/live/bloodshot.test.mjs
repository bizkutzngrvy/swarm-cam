// Real files made by Bloodshot, saved by an agent in its project, must reach the board as they are.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { c, claude, MIN, world } from './make.mjs';

const sample = name => fs.readFileSync(new URL('../../package/sample/pictures/bloodshot-' + name, import.meta.url));

test('a still and a clip rendered with Bloodshot show up beside the thread that made them', async t => {
  const w = world(t), now = Date.now(), p = w.project('hall');
  claude(w, p, [
    c.user(now - 5 * MIN, 'Render the hall.'),
    c.use(now - 4 * MIN, 'Bash', { command: 'bash bloodshot/film.sh run frontpage --stills renders --at f330' }, 'toolu_1'),
    c.result(now - 2 * MIN, 'toolu_1'),
    c.say(now - 1 * MIN, 'Both are in the renders folder.'),
  ], { at: now - MIN });
  w.file(path.join(p, 'renders', 'f330.png'), sample('f330.png'), now - 3 * MIN);
  w.file(path.join(p, 'renders', 'dawn.mp4'), sample('dn-dawn.mp4'), now - 2 * MIN);
  const [s] = (await w.read()).threads;
  assert.deepEqual(s.makes.map(m => [m.kind, m.label]), [['picture', 'f330'], ['video', 'dawn']]);
});
