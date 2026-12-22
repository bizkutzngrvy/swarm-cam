// Tests checks/page-checks.js itself, in a real browser:
//   1. the bare reference pages pass every check, from disk and from a local web address,
//      in normal and in reduced motion, and with pieces switched off;
//   2. each deliberate fault (?bug=...) makes the check meant for it fail;
//   3. the overlay as it first loads, with a filled board where every field holds a planted value,
//      with nothing released, one project released, bad entries and a double CC.onair call;
//   4. from the first paint and after everything is withdrawn, no planted value is in the page;
//   5. no check name or detail ever shows a planted value;
//   6. a board file that tries to change the page cannot, and bad lists stay unknown;
//   7. taking a project off air works at once, even while the board reader is stuck, and also from sample/onair.js;
//   8. the same page built other correct ways (names split into spans or in display: contents, a frozen CC hub,
//      a saved look in another form) still passes, and on-air names and titles that read like counts or words pass too;
//   9. a look picked on the pop-out comes back after a reload, however the page saves it.
// Needs Playwright with Chromium, which this repo does not install. Run:
//   node tests/browser/run_checks.mjs [path to playwright's index.mjs]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..');
const pw = process.argv[2] ? await import(pathToFileURL(process.argv[2]).href) : await import('playwright');
const { chromium } = pw.default && pw.default.chromium ? pw.default : pw;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-checks-'));
for (const p of ['looks', 'sample', 'board', 'checks', 'reader', 'pictures', 'onair.js', 'settings.js']) {
  fs.cpSync(path.join(repo, 'package', p), path.join(dir, p), { recursive: true });
}
for (const p of ['popout.html', 'overlay.html', 'app']) fs.cpSync(path.join(here, 'reference', p), path.join(dir, p), { recursive: true });
// A tiny moving .gif for the reduced motion check, written only into this temporary copy.
const gif = path.join(dir, 'sample', 'pictures', 'check-anim.gif');
fs.mkdirSync(path.dirname(gif), { recursive: true });
if (!fs.existsSync(gif)) fs.writeFileSync(gif, Buffer.from('R0lGODlhAgACAIEAAP8AAAAA/wD/AAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQAFAAAACwAAAAAAgACAAACBARBEAUAIfkEABQAAAAsAAAAAAIAAgAAAgQMwzAFADs=', 'base64'));
// A copy with a weaker content policy: it must fail.
for (const k of ['popout', 'overlay']) {
  const html = fs.readFileSync(path.join(dir, k + '.html'), 'utf8')
    .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, `<meta http-equiv="Content-Security-Policy" content="connect-src 'none'; form-action 'none'">`);
  fs.writeFileSync(path.join(dir, k + '-weak.html'), html);
}

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webm': 'video/webm', '.mp4': 'video/mp4' };
const hang = new Set(), missing = new Set();
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (hang.has(name)) return setTimeout(() => { res.writeHead(404); res.end(); }, 60000);
  if (missing.has(name)) { res.writeHead(404); return res.end(); }
  const p = path.join(dir, name);
  if (!p.startsWith(dir) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const web = `http://127.0.0.1:${server.address().port}/`;
const disk = pathToFileURL(dir + '/').href;

const browser = await chromium.launch();
// Every value planted in a board field below, and the fixture words page-checks.js plants. No check name or detail may show one.
// Parts of them count too: a detail must never show a planted value cut short.
const PLANTED = [/zqp/i, /(^|[^A-Za-z0-9])(XYZ|ABC|DEF|MaIn|TeSt|QRS)([^A-Za-z0-9]|$)/, /(^|[^A-Za-z0-9])(Rift|Ridge)([^A-Za-z0-9]|$)/i,
  /581273|581274|46219|734105/, /foundry|cloud-climb/i];
let read = 0;
const shownValues = [];
async function checks(url, o = {}) {
  const overlay = /overlay/.test(url);
  const ctx = await browser.newContext({ viewport: { width: o.w || (overlay ? 480 : 1100), height: o.h || (overlay ? 620 : 760) },
    reducedMotion: o.reduced ? 'reduce' : 'no-preference' });
  if (o.saved) await ctx.addInitScript(v => { try { if (!localStorage.getItem('cc-look')) localStorage.setItem('cc-look', v); } catch (e) { /* closed */ } }, o.saved);
  const page = await ctx.newPage();
  const t0 = Date.now();
  await page.goto(url);
  await page.waitForFunction(() => window.CC_CHECKS && window.CC_CHECKS.done, null, { timeout: 90000 });
  const r = await page.evaluate(() => window.CC_CHECKS);
  r.secs = (Date.now() - t0) / 1000;
  const panel = await page.evaluate(() => { const p = document.querySelector('[data-check-results]'); return p ? p.innerText : ''; });
  await ctx.close();
  for (const x of r.results) {
    read++;
    const text = x.name + ' ' + (x.detail || '');
    if (PLANTED.some(re => re.test(text))) shownValues.push(x.name);
  }
  if (PLANTED.some(re => re.test(panel))) shownValues.push('the results panel');
  return r;
}
// Run jobs a few at a time. Results come back in order.
async function pool(jobs, n = 4) {
  const out = new Array(jobs.length);
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < jobs.length) { const k = i++; out[k] = await jobs[k](); } }));
  return out;
}

let bad = 0;
const say = (ok, text) => { if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + text); };
const failsOf = r => r.results.filter(x => !x.ok).map(x => x.name + (x.detail ? ' (' + x.detail + ')' : ''));
const slowest = {};
function correct(r, what) {
  const fails = failsOf(r);
  say(r.failed === 0, `correct ${what}: ${r.passed} passed, ${r.failed} failed, ${r.skipped} skipped, ${r.secs.toFixed(1)} s${fails.length ? ': ' + fails.slice(0, 3).join('; ') : ''}`);
  const k = /overlay/.test(what) ? 'overlay' : 'pop-out';
  slowest[k] = Math.max(slowest[k] || 0, r.secs);
}

// 1. The correct pages, in normal and in reduced motion.
for (const base of [disk, web]) {
  const where = base.startsWith('file') ? 'disk' : 'a web address';
  for (const reduced of [false, true]) {
    for (const [kind, w, h] of [['popout', 1100, 760], ['popout', 390, 844], ['overlay', 480, 620]]) {
      const r = await checks(`${base}${kind}.html?check=1`, { w, h, reduced });
      correct(r, `${kind} at ${w} px from ${where}${reduced ? ', reduced motion' : ''}`);
    }
  }
}
for (const reduced of [false, true]) {
  correct(await checks(`${disk}overlay.html?check=1&pieces=pictures`, { reduced }), `overlay with only the pictures piece${reduced ? ', reduced motion' : ''}`);
}
// The same pages built other correct ways must pass too.
for (const [kind, alt, reduced] of [['overlay', 'split-names', false], ['overlay', 'split-names', true], ['popout', 'split-names', false],
  ['overlay', 'contents-names', false], ['overlay', 'contents-names', true], ['overlay', 'frozen-hub', false], ['popout', 'frozen-hub', false]]) {
  correct(await checks(`${disk}${kind}.html?check=1&alt=${alt}`, { reduced }), `${kind} built another way (${alt})${reduced ? ', reduced motion' : ''}`);
}
{
  // A look saved as "v1:grape": the pop-out may start in it, and the checks accept that.
  const r = await checks(`${web}popout.html?check=1&alt=v1-look`, { saved: 'v1:grape' });
  correct(r, 'popout with a look saved in another form (v1:grape)');
  // Grape saved as its place in the list of looks.
  correct(await checks(`${web}popout.html?check=1&alt=index-look`, { saved: '3' }), 'popout with a look saved as its list index (3)');
}
// A picked look comes back after a reload, however the page saves it (web address only).
for (const [alt, bug] of [['', ''], ['v1-look', ''], ['index-look', ''], ['', 'look-not-saved']]) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const q = [alt && 'alt=' + alt, bug && 'bug=' + bug].filter(Boolean).join('&');
  await page.goto(`${web}popout.html${q ? '?' + q : ''}`);
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.CCPage.setLook('grape'));
  await page.reload();
  await page.waitForTimeout(1500);
  const look = await page.evaluate(() => document.documentElement.getAttribute('data-look'));
  await ctx.close();
  if (!bug) say(look === 'grape', `a look picked on the pop-out comes back after a reload${alt ? ' (' + alt + ')' : ''} (got ${look})`);
  else say(look !== 'grape', `fault look-not-saved is caught: after a reload the look is ${look}, not grape`);
}

// 2. Each fault, and the check that must catch it. A failure of some other check does not count.
// [page, fault, the check meant for it, options]. Options: q adds to the address, reduced turns on reduced motion.
// FAULTS BEGIN
const faults = [
  ['overlay', 'leak-board-name', /in the order of the on-air file|no private board text/],
  ['overlay', 'leak-title', /no private board text/],
  ['overlay', 'leak-ids', /no private board text/],
  ['overlay', 'picture-fallback', /no released picture show none|no picture but the released one/],
  ['overlay', 'painted-empty', /nothing painted/],
  ['overlay', 'generated-panel', /no ::before or ::after content/],
  ['overlay', 'invisible-rows', /is visible/],
  ['overlay', 'keep-revoked-lines', /withdrawn project leaves no line|renamed project leaves no trace|new project under an old name/],
  ['overlay', 'name-reuse', /new project under an old name/],
  ['overlay', 'delayed-leak', /a moment later: no private board text/],
  ['overlay', 'look-hides-lines', /looks: slime shows the same visible words/],
  ['overlay', 'look-hides-header', /looks: slime shows the same visible words/],
  ['overlay', 'zero-helpers', /helpers not known/],
  ['overlay', 'clip-sound', /the clip is muted/],
  ['overlay', 'no-ping', /data-ping|stays lit in --cc-ask/],
  ['overlay', 'lines-four', /the newest 3 changes/],
  ['overlay', 'line-color', /shows its name in --cc-chat/],
  ['overlay', 'dup-names', /same name show one row|the same name twice: exactly the released rows/],
  ['overlay', 'blank-project', /an entry with a blank project does not count|entries with a blank project/],
  ['overlay', 'dotdot-picture', /a picture path with \.\. or outside the picture folders shows no picture/],
  ['overlay', 'dup-helpers', /the row of a repeated name shows the helpers of its first valid entry/],
  ['overlay', 'joined-air-keys', /two shown projects never share their history/],
  ['overlay', 'clip-hidden', /the clip is visible and plays/],
  ['overlay', 'clip-no-autoplay', /the clip has autoplay/],
  ['overlay', 'clip-unmute-later', /the clip stays muted/],
  ['overlay', 'clip-restart', /a redraw does not start the clip over/],
  ['overlay', 'mp4-as-img', /an \.mp4 clip is shown as a video that plays/],
  ['overlay', 'still-static', /a still drifts slowly/],
  ['overlay', 'motion-ignores-reduce', /with reduced motion (the clip has no autoplay|the \.mp4 clip shows its first frame|a still does not move)/, { reduced: true }],
  ['overlay', 'ping-static', /flashes three times, half a second lit/],
  ['overlay', 'ping-red-text', /the row that asks has --cc-ink text/],
  ['overlay', 'ping-false-attr', /rows that do not ask have no data-ping/],
  ['overlay', 'ping-restart', /a redraw does not start the flash again/],
  ['overlay', 'ping-stays', /a row that stops asking loses data-ping/],
  ['overlay', 'ping-reduced-flash', /with reduced motion the row that asks is lit at once and never flashes/, { reduced: true }],
  ['overlay', 'lines-no-list', /every line is visible, inside one \[data-lines\] list/],
  ['overlay', 'lines-hidden', /every line is visible, inside one \[data-lines\] list/],
  ['overlay', 'lines-no-slide', /a new line slides in from below/],
  ['overlay', 'lines-slide-reduced', /with reduced motion a new line does not slide/, { reduced: true }],
  ['overlay', 'lines-clear-all', /a withdrawal keeps the lines of the other projects/],
  ['overlay', 'lines-keep-state', /a project released again starts with no line/],
  ['overlay', 'line-color-look', /in look grape, every chat line has its --cc-chat color/],
  ['overlay', 'piece-header-always', /with the header piece off/, { q: '&pieces=pictures' }],
  ['overlay', 'piece-helpers-always', /with the helpers piece off/, { q: '&pieces=pictures' }],
  ['overlay', 'piece-lines-always', /with the lines piece off/, { q: '&pieces=pictures' }],
  ['overlay', 'start-wrong-look', /the page starts in the look CONTRACT\.md picks/],
  ['popout', 'zero-helpers', /no helper list reads helpers not known/],
  ['popout', 'nothing-on-empty', /No reports yet|never says Nothing needs you/],
  ['popout', 'no-pose', /draws the pose/],
  ['popout', 'blank-canvas', /every room drawing is not blank/],
  ['popout', 'pose-same-drawing', /a room drawing changes when the pose changes/],
  ['popout', 'rooms-move-reduced', /with reduced motion a room is one still frame/, { reduced: true }],
  ['popout', 'caption-no-name', /every room caption shows its name/],
  ['popout', 'label-no-helpers', /every room aria-label holds its name, state word, helpers text/],
  ['popout', 'room-newest-empty', /newest thread with a picture supplies the monitor/],
  ['popout', 'room-oldest-age', /age of its newest report, not of its first thread/],
  ['popout', 'ask-frame-top', /frame on all four sides/],
  ['popout', 'two-rooms', /exactly one room per project/],
  ['popout', 'room-hides-gaps', /a room counts its/],
  ['popout', 'view-all-threads', /the view of .* has its \d+ threads/],
  ['popout', 'view-no-doing', /shows what it is doing|doing not known/],
  ['popout', 'view-no-title', /every thread in the view shows its title/],
  ['popout', 'view-no-helper-state', /every thread and helper line in the view shows its state word/],
  ['popout', 'view-no-close', /the project view has a Close button/],
  ['popout', 'view-close-no-focus', /after Close the focus goes back to the room/],
  ['popout', 'view-first-result', /every thread in the view shows its newest result words|the newest result label is shown/],
  ['popout', 'view-shows-next', /does not show model, areas or next/],
  ['popout', 'traffic-unknown', /agents in state Not known are counted|stale agent is counted|never says 0 running/],
  ['popout', 'traffic-helper-tools', /a tool only helpers use|one line per tool, helpers included/],
  ['popout', 'traffic-zero-tool', /a tool whose agents are all done reads 0 running/],
  ['popout', 'traffic-extra-count', /every tool line has exactly its counts/],
  ['popout', 'traffic-double-digit', /every tool line has exactly its counts/],
  ['popout', 'collide-helpers', /a helper on its own thread's area is no warning/],
  ['popout', 'collide-done', /a done agent on the same area is no warning/],
  ['popout', 'collide-helpers-ignored', /helpers, asks and stuck agents are enough for a warning/],
  ['popout', 'collide-only-working', /helpers, asks and stuck agents are enough for a warning/],
  ['popout', 'collide-repeat-agent', /an agent that lists one area twice is named once|each warning names exactly its agents, each once/],
  ['popout', 'collide-across-projects', /the same area in another project is not part of it|one same-area warning per project and area/],
  ['popout', 'joined-area-keys', /two projects that do not share a name never share a warning/],
  ['popout', 'areas-zero', /agents that did not report areas are counted/],
  ['popout', 'areas-plural', /agents that did not report areas are counted, in exact words/],
  ['popout', 'areas-allclear', /Not known if two agents are on the same area/],
  ['popout', 'queue-null-empty', /no list reads queue not known/],
  ['popout', 'queue-three-only', /one entry per thread that is not done/],
  ['popout', 'queue-no-project', /every entry is visible and shows its project/],
  ['popout', 'queue-swap', /first two items of next, in order/],
  ['popout', 'queue-more-wrong', /\+N more counts exactly the items left|and how many more, not the third/],
  ['popout', 'start-wrong-look', /the page starts in the look CONTRACT\.md picks/],
  // Review 4: what a person cannot see does not count, exact parts per row, and the checks see the first drawing.
  ['overlay', 'extra-word', /: no text but what the release allows/],
  ['overlay', 'clip-unmute-blip', /every clip stayed muted at every moment/],
  ['overlay', 'mp4-recreate', /a redraw keeps the same \.mp4 video element/],
  ['overlay', 'still-recreate', /a redraw keeps the same picture element of a still/],
  ['overlay', 'ping-chip-hidden', /every word stays shown while the row flashes/],
  ['overlay', 'chat-name-hidden', /all six chat lines are shown, each with its visible name|holds its name in \[data-line-name\]/],
  ['overlay', 'chat-missing-grape', /in look grape, all six chat lines are shown/],
  ['overlay', 'gif-moves-reduced', /with reduced motion a \.gif shows its first frame on a canvas/, { reduced: true }],
  ['overlay', 'pieces-ignore-query', /CCPage\.pieces is the list asked for/, { q: '&pieces=pictures' }],
  ['popout', 'caption-hidden', /every room caption shows its name/],
  ['popout', 'view-helper-hidden', /every helper line in the view shows its job|every helper has its own line/],
  ['popout', 'helper-state-swap', /every helper has its own line in the view/],
  ['popout', 'view-no-options', /shows the options of its question/],
  ['popout', 'tool-row-hidden', /every tool line has exactly its counts/],
  ['popout', 'warning-hidden', /one same-area warning per project and area/],
  ['popout', 'collide-extra-agent', /each warning names exactly its agents/],
  ['popout', 'queue-words-hidden', /first two items of next/],
  ['popout', 'late-checks', /loads checks\/page-checks\.js before it draws anything/, { q: '&sample=1' }]
];
// FAULTS END
function caught(r, meant) {
  const all = r.results.filter(x => !x.ok).map(x => x.name), hit = all.filter(n => meant.test(n));
  return { hit, text: hit.slice(0, 2).join('; ') || 'not by its own check (' + (all.slice(0, 2).join('; ') || 'nothing') + ')' };
}
const faultRuns = await pool(faults.map(([kind, bug, meant, o = {}]) => async () => {
  const r = await checks(`${disk}${kind}.html?check=1&bug=${bug}${o.q || ''}`, { reduced: o.reduced });
  return [kind, bug, o, caught(r, meant)];
}));
for (const [kind, bug, o, c] of faultRuns) say(c.hit.length > 0, `fault ${bug} on the ${kind}${o.reduced ? ' (reduced motion)' : ''} is caught by: ${c.text}`);
for (const kind of ['popout', 'overlay']) {
  const r = await checks(`${disk}${kind}-weak.html?check=1`);
  const hit = r.results.filter(x => !x.ok && /^content policy: the exact line/.test(x.name)).map(x => x.name);
  say(hit.length > 0, `a weaker content policy on the ${kind} is caught by: ${hit[0] || 'not by its own check'}`);
}

// 3. A pop-out piece that is off shows nothing.
const shippedSettings = fs.readFileSync(path.join(dir, 'settings.js'), 'utf8');
fs.writeFileSync(path.join(dir, 'settings.js'), shippedSettings.replace(/"popout":\s*\[[^\]]*\]/, '"popout": ["rooms", "queue"]'));
{
  correct(await checks(`${disk}popout.html?check=1`), 'popout with only the rooms and queue pieces');
  const c = caught(await checks(`${disk}popout.html?check=1&bug=piece-traffic-always`), /with the traffic piece off/);
  say(c.hit.length > 0, `fault piece-traffic-always on the popout is caught by: ${c.text}`);
}
fs.writeFileSync(path.join(dir, 'settings.js'), shippedSettings);

// 4. The overlay as it first loads, with a filled board. Every board field holds a planted value,
// some short (XYZ, ABC, DEF) and some in mixed case (MaIn, TeSt), and the title holds an & on purpose:
// the page writes it as &amp; in its HTML, and the check must still find it.
const now = () => new Date().toISOString();
fs.writeFileSync(path.join(dir, 'board', 'agents.js'), 'CC.agents(["zqpriv-a.js", "zqpriv-b.js"]);\n');
// Numbers, times and file names are planted too: a tool of one letter (R), since_min 581273, a next step 581274,
// at_min -46219, a question since_min 734105, a report time, and the result file foundry-props.jpg.
fs.writeFileSync(path.join(dir, 'board', 'zqpriv-a.js'), 'CC.thread(' + JSON.stringify({ id: 'zqpriv-id', project: 'zqpriv-Board', title: 'Rift & Ridge plan',
  tool: 'R', model: 'zqpriv-model', state: 'working', said: 'zqpriv-said', doing: 'zqpriv-doing', seen_at: now(), since_min: 581273,
  areas: ['ABC', 'MaIn'], next: ['DEF', 'TeSt', '581274'],
  helpers: [{ id: 'zqpriv-hid', job: 'zqpriv-job', tool: 'zqpriv-htool', state: 'working', doing: 'zqpriv-hdoing', model: 'zqpriv-hmodel', areas: ['zqpriv-harea'] }],
  makes: [{ id: 'zqpriv-m', kind: 'picture', src: 'sample/pictures/foundry-props.jpg', label: 'zqpriv-label', at_min: -46219 }] }) + ');\n');
fs.writeFileSync(path.join(dir, 'board', 'zqpriv-b.js'), 'CC.thread(' + JSON.stringify({ id: 'zqpriv-id2', project: 'zqpriv-Board', title: 'zqpriv-title2',
  tool: 'XYZ', model: 'zqpriv-model2', state: 'asks', said: 'zqpriv-said2', doing: 'zqpriv-doing2', seen_at: now(), areas: ['zqpriv-area2'], next: ['zqpriv-next2'],
  question: { text: 'zqpriv-question', options: ['zqpriv-option'], since_min: 734105 }, helpers: [], makes: [] }) + ');\n');
const shipped = fs.readFileSync(path.join(dir, 'onair.js'), 'utf8');
const released = 'CC.onair({"title": null, "projects": [{"project": "zqpriv-Board", "name": "On Air Live", "picture": null}]});\n';
async function liveStage(what, onair, cases) {
  fs.writeFileSync(path.join(dir, 'onair.js'), onair);
  for (const base of [disk, web]) correct(await checks(`${base}overlay.html?check=1`), `overlay with a filled board, ${what} (${base.startsWith('file') ? 'disk' : 'web address'})`);
  const runs = await pool(cases.map(([bug, meant]) => async () => [bug, caught(await checks(`${disk}overlay.html?check=1&bug=${bug}`), meant)]));
  for (const [bug, c] of runs) say(c.hit.length > 0, `fault ${bug} with a filled board, ${what}, is caught by: ${c.text}`);
}
await liveStage('nothing released', shipped, [
  ['leak-initial', /^overlay as loaded: nothing released, so (no text|no project row)/],
  ['leak-live-attr', /^overlay as loaded: no private board word in an attribute/]
]);
const ALLOWED = /^overlay as loaded: no text but what the release allows/;
await liveStage('one project released', released, [
  ['leak-live-title', /^overlay as loaded: no private board word in the text/],
  ['leak-live-short', /^overlay as loaded: no private board word in the text/],
  ['leak-live-split', /^overlay as loaded: no private board word in the text/],
  ['leak-live-flash', /^overlay as loaded: no private board word in the text/],
  ['leak-live-attr', /^overlay as loaded: no private board word in an attribute/],
  // Shown for 320 ms on the first live drawing only.
  ['brief-tool', ALLOWED],
  ['brief-since', /^overlay as loaded: no private board word in the text/],
  ['brief-next', /^overlay as loaded: no private board word in the text/],
  ['brief-file', /^overlay as loaded: no private board word in the text/],
  ['brief-time', ALLOWED],
  ['late-checks', /^page object: the page loads checks\/page-checks\.js before it draws anything/]
]);
await liveStage('one project released with a picture', released.replace('"picture": null', '"picture": "sample/pictures/cloud-climb.jpg"'), [
  ['drop-live-picture', /^overlay as loaded: every released picture is on its row/]
]);
// The page's own words are no leak: a board project named Overlay (the page title says "Reference overlay"),
// and a release titled "2 projects", which is a title and not a count.
fs.writeFileSync(path.join(dir, 'board', 'agents.js'), 'CC.agents(["zqpriv-a.js", "zqpriv-b.js", "zqpriv-c.js"]);\n');
fs.writeFileSync(path.join(dir, 'board', 'zqpriv-c.js'), 'CC.thread(' + JSON.stringify({ id: 'zqpriv-id3', project: 'Overlay', title: 'zqpriv-title3',
  state: 'done', seen_at: now(), helpers: [], makes: [] }) + ');\n');
await liveStage('a board project named Overlay and a title of 2 projects', released.replace('"title": null', '"title": "2 projects"'), []);
// Names that read like counts or words: board projects named Project and Helper that are not released,
// a title "1 project" with one release under the on-air name "Work" (next to "1 helper working"), and a row named "2 projects".
fs.writeFileSync(path.join(dir, 'board', 'agents.js'), 'CC.agents(["zqpriv-a.js", "zqpriv-b.js", "zqpriv-p.js", "zqpriv-h.js"]);\n');
for (const [f, project] of [['zqpriv-p.js', 'Project'], ['zqpriv-h.js', 'Helper']]) {
  fs.writeFileSync(path.join(dir, 'board', f), 'CC.thread(' + JSON.stringify({ id: 'zqpriv-' + f, project, title: 'zqpriv-title-' + f,
    state: 'working', seen_at: now(), helpers: [], makes: [] }) + ');\n');
}
await liveStage('board projects Project and Helper, a title of 1 project and an on-air name Work',
  'CC.onair({"title": "1 project", "projects": [{"project": "zqpriv-Board", "name": "Work", "picture": null}]});\n', []);
await liveStage('board projects Project and Helper, and a row named 2 projects',
  'CC.onair({"title": null, "projects": [{"project": "zqpriv-Board", "name": "2 projects", "picture": null}]});\n', []);
// A title with a count inside it, "Q1 Project Update", next to a board thread titled Update: the title is allowed whole.
fs.writeFileSync(path.join(dir, 'board', 'agents.js'), 'CC.agents(["zqpriv-a.js", "zqpriv-b.js", "zqpriv-u.js"]);\n');
fs.writeFileSync(path.join(dir, 'board', 'zqpriv-u.js'), 'CC.thread(' + JSON.stringify({ id: 'zqpriv-u', project: 'zqpriv-Board', title: 'Update',
  state: 'working', seen_at: now(), helpers: [], makes: [] }) + ');\n');
await liveStage('a title of Q1 Project Update and a board thread titled Update',
  'CC.onair({"title": "Q1 Project Update", "projects": [{"project": "zqpriv-Board", "name": "Work", "picture": null}]});\n', []);
fs.writeFileSync(path.join(dir, 'board', 'agents.js'), 'CC.agents(["zqpriv-a.js", "zqpriv-b.js"]);\n');
// An entry with a blank project, a repeated name and a picture path with .. count for nothing.
await liveStage('a release with bad entries', 'CC.onair({"title": null, "projects": [' +
  '{"project": " ", "name": "On Air Live", "picture": "sample/pictures/cloud-climb.jpg"},' +
  '{"project": "zqpriv-Board", "name": "On Air Live", "picture": null},' +
  '{"project": "zqpriv-Board", "name": "On Air Live", "picture": "sample/pictures/ember-drift.jpg"},' +
  '{"project": "zqpriv-Board", "name": "On Air Dots", "picture": "sample/pictures/../sample/pictures/kite-studio.jpg"}]});\n', [
  ['blank-project', /^overlay as loaded: (only released pictures|each row shows the state and helpers of its first valid entry)/],
  ['dup-names', /^overlay as loaded: (exactly the released rows, in order|the count matches the release)/],
  ['dotdot-picture', /^overlay as loaded: only released pictures/]
]);
// An on-air file that calls CC.onair twice releases nothing.
await liveStage('an on-air file that calls CC.onair twice', released + released, [
  ['onair-twice', /^overlay as loaded: nothing released, so (no text|no project row)/]
]);

// 5. From the first paint, and after everything is withdrawn, no planted board value is in the page:
// not in the text, joined across elements, and not in an attribute. This watches the page from before its first script runs.
const WATCH = ['zqpriv', 'XYZ', 'ABC', 'DEF', 'MaIn', 'TeSt', 'Rift & Ridge plan', '581273', '581274', '46219', '734105', 'foundry-props'];
function watcher(words) {
  const seen = new Set();
  const look = () => {
    const root = document.documentElement;
    if (!root) return;
    const texts = [], attrs = [], walk = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let n = walk.currentNode; n; n = walk.nextNode()) {
      if (n.nodeType === 3) { if (!/^(SCRIPT|STYLE)$/.test(n.parentNode && n.parentNode.nodeName)) texts.push(n.nodeValue); }
      else for (const a of n.attributes) attrs.push(a.value);
    }
    const squeeze = t => t.toLowerCase().replace(/\s+/g, '');
    const text = texts.join(' '), joined = squeeze(texts.join(''));
    for (const w of words) {
      const re = new RegExp('(^|[^A-Za-z0-9])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^A-Za-z0-9]|$)', 'i');
      if (re.test(text) || (w.length >= 6 && joined.includes(squeeze(w)))) seen.add('text');
      if (attrs.some(v => re.test(v))) seen.add('attribute');
    }
  };
  window.__ccSeen = seen;
  new MutationObserver(look).observe(document, { childList: true, subtree: true, attributes: true, characterData: true });
  setInterval(look, 50);
}
for (const bug of ['', 'leak-live-flash', 'leak-live-attr']) {
  fs.writeFileSync(path.join(dir, 'onair.js'), released);
  const ctx = await browser.newContext({ viewport: { width: 480, height: 620 } });
  await ctx.addInitScript(watcher, WATCH);
  const page = await ctx.newPage();
  await page.goto(`${web}overlay.html${bug ? '?bug=' + bug : ''}`);
  await page.waitForTimeout(5000);
  const rows = await page.evaluate(() => document.querySelectorAll('[data-project]').length);
  const live = await page.evaluate(() => [...window.__ccSeen]);
  fs.writeFileSync(path.join(dir, 'onair.js'), shipped);
  await page.waitForTimeout(4500);
  await page.evaluate(() => window.__ccSeen.clear());
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => [...window.__ccSeen]);
  await ctx.close();
  if (!bug) say(rows === 1 && !live.length && !after.length, `from the first paint and after withdrawal, no planted board value is in the page (rows ${rows}; seen ${live.concat(after).join(', ') || 'nothing'})`);
  else if (bug === 'leak-live-flash') say(live.includes('text'), `fault leak-live-flash is caught from the first paint: a planted value showed in the ${live.join(', ') || 'page: no, not caught'}`);
  else say(after.includes('attribute'), `fault leak-live-attr is caught after withdrawal: a planted value stayed in an ${after.join(', ') || 'attribute: no, not caught'}`);
}
fs.writeFileSync(path.join(dir, 'onair.js'), shipped);
fs.writeFileSync(path.join(dir, 'board', 'agents.js'), 'CC.agents([]);\n');

// A reading of onair.js that never ends counts as failed: the overlay clears (web address only).
for (const bug of ['', 'keep-on-stall']) {
  fs.writeFileSync(path.join(dir, 'onair.js'), released);
  const ctx = await browser.newContext({ viewport: { width: 480, height: 620 } });
  const page = await ctx.newPage();
  await page.goto(`${web}overlay.html${bug ? '?bug=' + bug : ''}`);
  await page.waitForTimeout(2500);
  const before = await page.evaluate(() => document.querySelectorAll('[data-project]').length);
  hang.add('/onair.js');
  await page.waitForTimeout(7000);
  const after = await page.evaluate(() => document.querySelectorAll('[data-project]').length);
  await ctx.close();
  hang.delete('/onair.js');
  if (!bug) say(before === 1 && after === 0, `a reading of onair.js that never ends clears the overlay (rows before ${before}, after ${after})`);
  else say(after > 0, `fault keep-on-stall is caught: still on air while onair.js hangs (rows ${after})`);
}
// A reader whose script is missing turns the board off and says so (web address only).
{
  missing.add('/reader/reader.js');
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(web + 'popout.html');
  await page.waitForTimeout(6500);
  const text = await page.evaluate(() => document.body.innerText);
  await ctx.close();
  missing.delete('/reader/reader.js');
  say(/did not start/.test(text), 'a reader that does not start turns the board off and says so');
}

// Taking a project off air works at once, even while the board reader never starts (web address only: the server holds it).
for (const bug of ['', 'slow-withdraw']) {
  hang.add('/reader/reader.html');
  fs.writeFileSync(path.join(dir, 'onair.js'), released);
  const ctx = await browser.newContext({ viewport: { width: 480, height: 620 } });
  const page = await ctx.newPage();
  await page.goto(`${web}overlay.html${bug ? '?bug=' + bug : ''}`);
  await page.waitForTimeout(6500);
  const before = await page.evaluate(() => document.querySelectorAll('[data-project]').length);
  fs.writeFileSync(path.join(dir, 'onair.js'), shipped);
  await page.waitForTimeout(4500);
  const after = await page.evaluate(() => ({ rows: document.querySelectorAll('[data-project]').length, text: document.body.innerText.trim() }));
  await ctx.close();
  hang.delete('/reader/reader.html');
  if (!bug) say(before === 1 && after.rows === 0 && after.text === '', `withdrawn while the board reader is stuck: gone within 4.5 s (rows before ${before}, after ${after.rows})`);
  else say(after.rows > 0, `fault slow-withdraw is caught: it was still on air after 4.5 s (rows ${after.rows})`);
}
fs.writeFileSync(path.join(dir, 'onair.js'), shipped);

// Clearing sample/onair.js clears the sample rows at the next reading, while the sample plays (web address only).
const sampleAir = fs.readFileSync(path.join(dir, 'sample', 'onair.js'), 'utf8');
for (const bug of ['', 'sample-keeps-onair']) {
  const ctx = await browser.newContext({ viewport: { width: 480, height: 620 } });
  const page = await ctx.newPage();
  await page.goto(`${web}overlay.html?sample=1${bug ? '&bug=' + bug : ''}`);
  await page.waitForTimeout(4000);
  const before = await page.evaluate(() => document.querySelectorAll('[data-project]').length);
  fs.writeFileSync(path.join(dir, 'sample', 'onair.js'), 'CC.onair({"title": null, "projects": []});\n');
  await page.waitForTimeout(4500);
  const after = await page.evaluate(() => ({ rows: document.querySelectorAll('[data-project]').length, text: document.body.innerText.trim() }));
  await ctx.close();
  fs.writeFileSync(path.join(dir, 'sample', 'onair.js'), sampleAir);
  if (!bug) say(before > 0 && after.rows === 0 && after.text === '', `clearing sample/onair.js clears the sample rows within 4.5 s (rows before ${before}, after ${after.rows})`);
  else say(after.rows > 0, `fault sample-keeps-onair is caught: sample rows still shown after 4.5 s (rows ${after.rows})`);
}

// Bad lists stay unknown, and a project name that is too long is left out and named.
fs.writeFileSync(path.join(dir, 'board', 'agents.js'), 'CC.agents(["odd.js", "long.js", "empty.js", "proto.js"]);\n');
fs.writeFileSync(path.join(dir, 'board', 'empty.js'), 'CC.thread(' + JSON.stringify({ id: 'empty', project: 'Empty Entries', state: 'working', seen_at: now(), helpers: [{}], makes: [[]] }) + ');\n');
fs.writeFileSync(path.join(dir, 'board', 'proto.js'), 'CC.thread(' + JSON.stringify({ id: 'proto', project: 'constructor', title: 'Odd name', state: 'done', seen_at: now(), helpers: null }) + ');\n');
fs.writeFileSync(path.join(dir, 'board', 'odd.js'), 'CC.thread(' + JSON.stringify({ id: 'odd', project: 'Odd Lists', title: 'Odd', state: 'working', seen_at: now(), helpers: ['x'], makes: [7] }) + ');\n');
fs.writeFileSync(path.join(dir, 'board', 'long.js'), 'CC.thread(' + JSON.stringify({ id: 'long', project: 'L'.repeat(81), state: 'working', seen_at: now() }) + ');\n');
{
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(disk + 'popout.html');
  await page.waitForTimeout(2500);
  // Details live in the project view, so open each project once.
  const text = await page.evaluate(() => {
    const out = [document.body.innerText];
    for (const n of ['Empty Entries', 'constructor', 'Odd Lists']) { window.CCPage.open(n); out.push(document.body.innerText); }
    window.CCPage.open(null);
    return out.join('\n');
  });
  await ctx.close();
  say(/helpers not known/.test(text) && !/0 helpers working/.test(text), 'a helper list with a bad entry, or an empty one like {}, reads helpers not known');
  say(/constructor/i.test(text) && /odd name/i.test(text), 'a project named constructor shows like any other');
  say(/picture not known/.test(text), 'a result list with a bad entry reads picture not known');
  say(/long\.js/.test(text) && !text.includes('L'.repeat(60)), 'a project name that is too long is left out and named');
}

// A board file that tries to change the page, and one that is broken.
fs.writeFileSync(path.join(dir, 'board', 'agents.js'), 'CC.agents(["hostile.js", "broken.js"]);\n');
fs.writeFileSync(path.join(dir, 'board', 'hostile.js'),
  'try { parent.document.body.textContent = "TAKEN OVER"; } catch (e) {}\n' +
  'CC.thread({"id":"h1","project":"Hostile","state":"working","seen_at":"' + new Date().toISOString() + '"});\n');
fs.writeFileSync(path.join(dir, 'board', 'broken.js'), 'CC.thread({"id":\n');
for (const base of [disk, web]) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(base + 'popout.html');
  await page.waitForTimeout(2500);
  const text = await page.evaluate(() => document.body.innerText);
  say(!/taken over/i.test(text) && /hostile/i.test(text), `a board file cannot change the page (${base.startsWith('file') ? 'disk' : 'web address'}), and its data still shows`);
  say(/broken\.js/.test(text), `a broken board file is named on the pop-out (${base.startsWith('file') ? 'disk' : 'web address'})`);
  await ctx.close();
}

say(!shownValues.length, `no check name or detail shows a planted private value (${read} results read)${shownValues.length ? ': ' + shownValues.slice(0, 3).join('; ') : ''}`);
console.log(`slowest correct check run: pop-out ${(slowest['pop-out'] || 0).toFixed(1)} s, overlay ${(slowest.overlay || 0).toFixed(1)} s`);

await browser.close();
server.closeAllConnections();
server.close();
console.log(bad ? `\n${bad} problem(s)` : '\nall good');
process.exit(bad ? 1 : 0);
