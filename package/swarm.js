'use strict';
/* Swarm Cam, the page side.
   The workspace bridge sends validated data and reader notices.
   Every word of a report goes in as a text node. A picture path is used only when it passes the check for its source. */
(() => {
const $ = id => document.getElementById(id), body = document.body;
const STATES = ['working', 'asks', 'done', 'stuck', 'unknown'], STALL = 20 * 60;
const still = matchMedia('(prefers-reduced-motion:reduce)'), phone = matchMedia('(max-width:1000px)');

/* ---- words ---- */
// Only the platform field uses aliases. Preserve authors' words and model names.
const say = String;
const watching = CCWorkspace.live;
const sample = !watching && !new URLSearchParams(location.search).has('mine');
const assets = new URL('.', document.currentScript.src);
const scope = 'swarm.v1.' + assets.pathname + (sample ? '.example' : watching ? '.live' : '.mine');
const txt = (v, max) => typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null;
const num = v => typeof v === 'number' && Number.isFinite(v) ? v : null;
const list = (v, max, each) => Array.isArray(v) ? v.slice(0, max).map(each).filter(x => x !== null) : null;
const toolName = v => {
  const t = txt(v, 80);
  if (watching) return t;
  return t && /^(?:openai\s+)?(?:codex(?:\s+(?:cli|app))?|chat\s?gpt)$/i.test(t) ? 'ChatGPT' : t;
};
const modelName = v => txt(v, 80);
const many = (n, one, more) => n + ' ' + (n === 1 ? one : more || one + 's');
const span = s => CCPreviews.span(s / 60);
const ago = s => s < 60 ? 'just now' : span(s) + ' ago';

/* ---- one feed, checked again here so the page never leans on its caller ---- */
const isClip = src => /\.(mp4|webm)$/i.test(src);
function clean(t) {
  const id = t && typeof t === 'object' && !Array.isArray(t) && typeof t.id === 'string' && t.id.trim() ? t.id : null;
  if (!id || id.length > (watching ? 87 : 80)) return null;
  const q = t.question && typeof t.question === 'object' && txt(t.question.text, 300);
  const seen = typeof t.seen_at === 'string' ? Date.parse(t.seen_at) / 1000 : NaN;
  const words = (v, max, len) => list(v, max, w => txt(w, len));
  const out = {id, old: watching && t.old === true, readAt: num(t.read_at), project: t.project?.length <= 80 && typeof t.project === 'string' ? t.project : null, type: txt(t.project_type, 48), stack: txt(t.stack, 80), feature: txt(t.feature, 120), title: txt(t.title, 160),
    tool: toolName(t.tool), model: modelName(t.model), state: STATES.includes(t.state) ? t.state : 'unknown', said: txt(t.said, 300), doing: txt(t.doing, 200),
    seen: Number.isFinite(seen) ? seen : null, sec: num(t.seen_sec), since: num(t.since_min), areas: words(t.areas, 20, 80), next: words(t.next, 10, 120),
    question: q ? {text: q, options: words(t.question.options, 10, 80) || [], since: num(t.question.since_min)} : null,
    helpers: list(t.helpers, 50, h => h && typeof h === 'object' ? {job: txt(h.job, 120), tool: toolName(h.tool), model: modelName(h.model), state: STATES.includes(h.state) ? h.state : 'unknown', doing: txt(h.doing, 200), areas: words(h.areas, 20, 80)} : null),
    makes: list(t.makes, 50, m => m && typeof m === 'object' ? {kind: txt(m.kind, 10) || 'file', src: typeof m.src === 'string' ? m.src : null, label: txt(m.label, 120), at: num(m.at_min)} : null) || []};
  out.name = out.title || out.feature || 'Untitled thread';
  out.shots = CCPreviews.media([{makes:out.makes}]);
  return out;
}

/* ---- what a report means now ---- */
const now = () => Date.now() / 1000;
const age = t => t.seen !== null ? now() - t.seen : t.sec;      // null: the report has no time. Below zero: its clock is wrong
const late = t => age(t) !== null && age(t) >= STALL;
const unverified = t => t.old || age(t) === null || age(t) < -90 || late(t);
const seenWord = t => { const a = age(t); return a === null ? 'time not known' : a < -90 ? 'time not right' : ago(Math.max(0, a)); };
const since = (t, min) => min === null || min < 0 ? null : min * 60 + (t.seen !== null ? Math.max(0, age(t)) : 0);      // minutes counted when the report was written
// An old "was stuck" is a length of time, not a time ago: it ends at the last good reading.
const stuckFor = t => t.old && t.readAt !== null && t.since !== null && t.since >= 0 && t.seen !== null ? t.since * 60 + Math.max(0, t.readAt / 1000 - t.seen) : since(t, t.since);
const kind = t => t.question || t.state === 'asks' ? 'asks' : t.state === 'stuck' ? 'stuck' : t.state === 'working' ? late(t) ? 'stall' : unverified(t) ? 'unknown' : 'works' : t.state;
const WORD = {asks: 'Asks you', stuck: 'Stuck', stall: 'Working', works: 'Working', done: 'Done', unknown: 'Unknown'};
// after Swarm Cam stopped, the last thing known
const LAST = {asks: 'Asked you', stuck: 'Was stuck', done: 'Done'};
const helping = t => (t.helpers || []).filter(h => h.state === 'working');
// at work, as told by a report under 20 minutes old. An older one no longer says who works now
const atWork = t => unverified(t) || t.state === 'done' ? [] : [...(t.state === 'working' && !t.question ? [{lead: true, tool: t.tool}] : []), ...helping(t).map(h => ({lead: false, tool: h.tool}))];
const todo = t => { const at = ' in the original app'; return t.question ? t.question.text : t.old ? kind(t) === 'stuck' ? 'It said it was stuck.' + (t.doing ? ' ' + t.doing : '') : 'It asked you something. The question is not in the report.' : kind(t) === 'stuck' ? 'Look at it' + at + '. It says it is stuck.' + (t.doing ? ' ' + t.doing : '') : 'Open it' + at + ' and answer. The question is not in the report.'; };

/* ---- small builders. Text goes in through textContent only ---- */
const el = (tag, cls, text, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== null && text !== undefined) e.textContent = say(text); e.append(...kids.filter(Boolean)); return e; };
const put = (e, text) => { const s = say(text); if (e.textContent !== s) e.textContent = s; };
const hint = (e, text) => { const s = say(text); if (e.title !== s) e.title = s; };
const svg = (box, d) => { const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', box); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '1.5'); s.append(p); return s; };
const paper = () => svg('0 0 18 18', 'M4 2h7l3 3v11H4zM11 2v3h3');
function mark(tool) {
  const code = { 'Codex':'CX', 'ChatGPT':'CG', 'Claude Code':'CC', 'Gemini CLI':'GE', 'Grok Bot':'GB', 'T3 Code':'T3', 'Antigravity':'AG' };
  const letters = Object.hasOwn(code, tool) ? code[tool] : tool ? [...tool][0].toUpperCase() : '?';
  const badge = el('span', 'mark', letters);
  badge.dataset.key = Object.hasOwn(code, tool) ? letters : 'unknown';
  badge.title = tool || 'Platform not reported';
  return badge;
}

/* ---- pictures ---- */
const failed = new Map();
function expireFailures() {
  const time = performance.now();
  for (const [src,until] of failed) {
    if (until > time) break;
    failed.delete(src);
  }
}
const opens = m => !failed.has(m.src);
function show(m, big) {
  const clip = isClip(m.src), e = el(clip ? 'video' : 'img');
  if (clip) { e.muted = true; e.playsInline = true; e.preload = 'metadata'; if (big) { e.loop = true; e.controls = big === 'large'; e.autoplay = !still.matches; } } else { e.alt = big ? say(m.label || 'Picture from the report') : ''; e.decoding = 'async'; }
  e.onerror = () => {
    failed.delete(m.src);
    failed.set(m.src, performance.now() + 30000);
    if (failed.size > 512) failed.delete(failed.keys().next().value);
    later();
  };
  CCPreviews.load(e,m.src,assets); return e;
}
still.addEventListener('change',()=>{
  if (still.matches) for (const v of document.querySelectorAll('video')) v.pause();
});
const newest = l => l.reduce((best, m) => !best || (m.at ?? 0) >= (best.at ?? 0) ? m : best, null);
const ordered = t => t.shots.filter(opens).map((m, i) => [m, i]).sort((a, b) => (a[0].at ?? 0) - (b[0].at ?? 0) || a[1] - b[1]).map(x => x[0]);

/* ---- what the person did here. Kept in this browser only ---- */
const keep = (box, key, value) => { try { if (value === undefined) return JSON.parse(box().getItem(key)); box().setItem(key, JSON.stringify(value)); } catch { return null; } };
const LOCAL = () => localStorage;
const read = keep(LOCAL, scope + '.marks'), marks = new Map(read && typeof read === 'object' ? Object.entries(read) : []);
// Acknowledgements can contain sensitive text. Keep them only in this page.
const seen = new Set();
const markOf = id => { const m = marks.get(id); return {watch: m?.watch === true, pri: ['high', 'low'].includes(m?.pri) ? m.pri : 'normal'}; };
const setMark = (id, m) => { marks.set(id, m); keep(LOCAL, scope + '.marks', Object.fromEntries(marks)); render(); };

let feed = null, threads = [], notes = [], view = 'live', sort = null, pinned = null, hover = null, chosen = null, shown = null, aim = 0;
const rows = new Map();
const byId = id => threads.find(t => t.id === id);
const live = () => threads.filter(t => kind(t) !== 'done'), done = () => threads.filter(t => kind(t) === 'done');

/* ---- order: what needs the person, then high, watched, the rest, low. A press on a heading sorts by that lane ---- */
const RANK = {asks: 0, stuck: 1, works: 2, stall: 3, unknown: 4, done: 5};
const worth = {project: t => t.project, name: t => t.name, model: t => t.model, tool: t => t.tool, agents: t => t.helpers === null ? null : -helping(t).length, state: t => RANK[kind(t)]};
function order(l) {
  const at = new Map(l.map((t, i) => [t.id, i])), usual = t => { const k = kind(t), m = markOf(t.id); return k === 'asks' ? 0 : k === 'stuck' ? 1 : m.pri === 'high' ? 2 : m.watch ? 3 : m.pri === 'low' ? 5 : 4; };
  return l.sort((a, b) => {
    if (sort) { const x = worth[sort.by](a), y = worth[sort.by](b), c = x === y ? 0 : x === null ? 1 : y === null ? -1 : (typeof x === 'number' ? x - y : x.localeCompare(y, undefined, {numeric: true})) * sort.way; if (c) return c; }
    return usual(a) - usual(b) || at.get(a.id) - at.get(b.id);
  });
}

/* ---- the top of the page ---- */
function top() {
  const l = live(), work = threads.flatMap(atWork), leads = work.filter(w => w.lead).length, dark = threads.some(t => t.state === 'unknown' || t.state !== 'done' && unverified(t));
  const blind = !feed || feed.off === true;
  const onlyOld = feed?.stopped && threads.every(t => t.old);
  put($('total'), onlyOld ? 'Last known reports' : blind || !work.length && dark ? watching ? 'Activity unknown' : '? active agents' : many(work.length, 'active agent'));
  hint($('total'), 'Main agents and helpers whose last report says they are at work and is under 20 minutes old');
  put($('leads'), onlyOld ? 'Waiting to reconnect' : !feed ? 'Not known yet' : blind ? 'Not known' : many(leads, 'main agent') + ' at work');
  hint($('leads'), blind ? '' : many(leads, 'main agent') + ' and ' + many(work.length - leads, 'helper') + ' at work');
  // Who asks now and who asked before Swarm Cam lost touch are told apart.
  for (const [go, word, past] of [['asks', n => n === 1 ? 'asks you' : 'ask you', () => 'asked you'], ['stuck', () => 'stuck', n => n === 1 ? 'was stuck' : 'were stuck'], ['stall', n => n === 1 ? 'stall' : 'stalls']]) {
    const b = $('counts').querySelector('[data-go=' + go + ']'), all = l.filter(t => kind(t) === go), was = all.filter(t => t.old).length, now = all.length - was;
    put(b, [now ? now + ' ' + word(now) : '', was ? was + ' ' + (past || word)(was) : ''].filter(Boolean).join(' / ')); b.hidden = !all.length; }
  put($('n-live'), blind ? '?' : l.length); put($('n-done'), blind ? '?' : done().length); put($('n-threads'), blind ? '? threads' : many((view === 'live' ? l : done()).length, 'thread'));
  put($('tab-live').firstChild, onlyOld ? 'Last seen ' : feed?.stopped ? 'Open ' : 'Live ');
  const s = $('source'); put(s, watching ? 'My agents' : !feed ? 'Connecting' : feed.sample ? 'Example' : 'My reports'); s.classList.toggle('sample', feed?.sample === true);
  put($('news'), notes.length ? notes[0] + (notes.length > 1 ? ' +' + (notes.length - 1) + ' more' : '') : ''); hint($('news'), notes.join('\n'));
  systems(work); const calls = l.filter(t => !t.old && RANK[kind(t)] < 2).length; document.title = (calls ? '(' + calls + ') ' : '') + 'Swarm Cam | ' + s.textContent;
}
let tiles = '';
function systems(work) {      // one tile for each tool that the reports name. Both names of ChatGPT stand in one tile
  const m = new Map(), tile = tool => { const key = tool === null ? '' : 'tool ' + tool.toLowerCase(); if (!m.has(key)) m.set(key, {tool, n: 0, all: 0, dark: 0, old: 0, waiting: 0, stuck: 0, waited: 0, halted: 0, finished: 0}); return m.get(key); };
  for (const t of threads) { const lead = tile(t.tool); lead.all++; if (t.old) lead.old++; if (kind(t) === 'asks') lead[t.old ? 'waited' : 'waiting']++; if (kind(t) === 'stuck') lead[t.old ? 'halted' : 'stuck']++; if (kind(t) === 'done') lead.finished++; if (t.state === 'unknown' || t.state !== 'done' && unverified(t)) lead.dark++; for (const h of t.helpers || []) { const x = tile(h.tool); x.all++; if (h.state === 'unknown' || h.state === 'working' && unverified(t)) x.dark++; } }
  for (const w of work) tile(w.tool).n++;
  let l = [...m.values()].sort((a, b) => (a.tool === null) - (b.tool === null) || b.n - a.n || b.all - a.all || a.tool.localeCompare(b.tool));
  const room = innerWidth >= 2800 ? 6 : innerWidth >= 1700 ? 5 : 4;
  if (l.length > room) { const rest = l.slice(room - 1); l = l.slice(0, room - 1); l.push({more: rest, old: rest.reduce((s,x)=>s+x.old,0), waiting: rest.reduce((s,x)=>s+x.waiting,0), stuck: rest.reduce((s,x)=>s+x.stuck,0), waited: rest.reduce((s,x)=>s+x.waited,0), halted: rest.reduce((s,x)=>s+x.halted,0), finished: rest.reduce((s,x)=>s+x.finished,0), n: rest.reduce((s, x) => s + x.n, 0), dark: rest.reduce((s, x) => s + x.dark, 0)}); }
  const cells = l.map(x => ({x, name: x.more ? x.more.length + ' more tools' : x.tool ?? 'Tool not told', n: !x.n && x.dark ? '?' : String(x.n) + (x.dark ? '+' : ''), wide: Math.round(100 * x.n / Math.max(1, work.length)),
    say: x.more ? x.more.map(y => (y.tool ?? 'Tool not told') + ' ' + (!y.n && y.dark ? '?' : y.n + (y.dark ? '+' : ''))).join(', ') : 'Main agents and helpers at work' + (x.dark ? '. Some reports are old or do not tell, so there may be more' : '')}));
  if (watching) {
    for (const cell of cells) {
      const {x} = cell;
      const parts = [];
      if (x.n) parts.push(x.n + ' working');
      if (x.waiting) parts.push(x.waiting + ' waiting');
      if (x.stuck) parts.push(x.stuck + ' stuck');
      if (x.waited) parts.push(x.waited + ' waited');
      if (x.halted) parts.push(x.halted + (x.halted === 1 ? ' was stuck' : ' were stuck'));
      if (x.finished && !parts.length) parts.push(x.finished + ' done');
      if (x.old) parts.push('Old');
      cell.n = parts.join(' / ') || 'Idle';
      cell.say = cell.n;
    }
  }
  const key = JSON.stringify(cells.map(c => [c.name, c.n, c.wide, c.say])); if (key === tiles) return; tiles = key;
  $('systems').replaceChildren(...cells.map(c => { const bar = el('i'); bar.style.width = c.wide + '%'; const e = el('div', 'system', null, el('div', 'sys', null, c.x.more ? el('span', 'mark', '+') : mark(c.x.tool), el('b', '', c.name), el('strong', '', c.n)), el('span', 'meter', null, bar)); hint(e, c.name + ': ' + c.say); return e; }));
}

/* ---- the bar: the thing to do is the biggest ---- */
const alertKey = t => t.id + ' ' + kind(t) + ' ' + (t.question?.text || '');
let told = '';
function alertBar() {
  const waits = t => { const s = t.question ? since(t, t.question.since ?? t.since) : kind(t) === 'stuck' ? stuckFor(t) : since(t, t.since); return s === null ? Infinity : s; };
  const l = threads.filter(t => ['asks', 'stuck'].includes(kind(t))).sort((a, b) => a.old - b.old || seen.has(alertKey(a)) - seen.has(alertKey(b)) || RANK[kind(a)] - RANK[kind(b)] || (waits(a) === waits(b) ? 0 : waits(a) - waits(b)));
  const t = l[0], box = $('alert'); box.hidden = !t; if (!t) { told = ''; put($('tell'), ''); return; }
  const w = waits(t), key = alertKey(t), asks = kind(t) === 'asks'; box.classList.toggle('seen', seen.has(key)); box.dataset.id = t.id;
  put($('a-more'), l.length > 1 ? '+' + (l.length - 1) + ' more' : ''); put($('a-word'), t.old ? 'Last known' : 'Needs you now'); put($('a-name'), t.name); put($('a-when'), (asks ? 'asked you' : t.old ? 'was stuck' : 'is stuck') + (w === Infinity ? '' : asks ? ' ' + ago(w) : ', ' + span(w))); put($('a-todo'), todo(t));
  $('answer-where').hidden = !asks || t.old;
  const o = t.question?.options || [], sig = JSON.stringify(o); if ($('a-options').dataset.sig !== sig) { $('a-options').dataset.sig = sig; $('a-options').replaceChildren(...o.map(x => el('span', 'opt', x))); }
  hint($('a-seen'), t.old ? 'Quiets the alert.' : 'Quiets the alert. Answer in the original conversation.');
  $('a-seen').hidden = seen.has(key);
  const say = t.old ? 'Last known' : 'Needs you now'; if (box.getAttribute('aria-label') !== say) box.setAttribute('aria-label', say);
  if (told !== key + t.old) { told = key + t.old; put($('tell'), (t.old ? 'Last known: ' : 'Needs you now. ') + t.name + '. ' + todo(t)); }
}

/* ---- the rows ---- */
function buildRow(id) {
  const star = el('button', 'star', null, svg('0 0 20 20', 'M10 1.8l2.5 5.3 5.8.7-4.3 4 1.1 5.7L10 14.7l-5.1 2.8 1.1-5.7-4.3-4 5.8-.7z')), pri = el('button', 'pri'), label = el('button', 'label'), dir = el('span', 'dir'), spot = el('span', 'spot', null, el('span', 'mark'), dir);
  const r = {id, star, pri, label, dir, spot, thumb: el('span', 'thumb', null, paper()), model: el('span', 'clip'), platform: el('span','clip platform'), doing: el('span', 'clip'), next: el('span', 'clip'), n: el('b'), more: el('small'), agents: el('span', 'agents'), strong: el('strong'), small: el('small'), stall: el('em'), using: el('span', 'using'), tool: undefined, pic: undefined, use: ''};
  r.agents.append(r.n, r.more); r.cell = el('span', 'thread', null, el('span', 'ctl', null, star, pri), spot, r.thumb, label);
  r.el = el('div', 'row', null, r.cell, el('span', 'lead', null, r.model, r.platform), el('span', 'doing', null, r.doing), el('span', 'next', null, r.next), r.agents, el('span', 'status', null, el('span', 'word', null, r.strong, r.small, r.stall), r.using));
  r.el.setAttribute('role', 'listitem');
  star.onclick = e => { e.stopPropagation(); const m = markOf(id); setMark(id, {...m, watch: !m.watch}); };
  pri.onclick = e => { e.stopPropagation(); const p = ['normal', 'high', 'low'], m = markOf(id); setMark(id, {...m, pri: p[(p.indexOf(m.pri) + 1) % 3]}); };
  r.el.onclick = () => pin(id); look(r.el, id);
  label.onfocus = () => { if (label.matches(':focus-visible')) { hover = id; panel(); } };
  rows.set(id, r); return r;
}
function look(e, id) {      // a short rest of the hand on a row shows it in the panel
  e.onpointermove = ev => { if (ev.pointerType !== 'mouse') return; clearTimeout(aim); aim = setTimeout(() => { if (hover !== id) { hover = id; panel(); } }, 120); };
  e.onpointerleave = () => leave(1200);
}
const leave = ms => { clearTimeout(aim); aim = setTimeout(() => { if (!document.querySelector('aside').matches(':hover')) { hover = null; panel(); } }, ms); };
const pin = id => { pinned = id; hover = null; panel(); if (phone.matches) showDetails(); };      // in a narrow window the panel stands under the list
function thumb(old, m, cls) { const e = m ? show(m) : el('span', '', null, paper()); e.classList.add(cls); old.replaceWith(e); return e; }
const still1 = t => { const l = ordered(t); return newest(l.filter(m => !isClip(m.src))) || newest(l); };
function fill(r, t) {
  const k = kind(t), m = markOf(t.id), h = helping(t);
  const c = 'row st-' + k + (t.old ? ' old' : '') + (m.pri === 'high' ? ' high' : '') + (t.id === shown ? ' active' : ''); if (r.el.className.replace(' tilting', '') !== c) r.el.className = c;
  r.star.setAttribute('aria-pressed', String(m.watch)); r.star.setAttribute('aria-label', 'Watch ' + say(t.name)); hint(r.star, m.watch ? 'Watched. Press to stop watching' : 'Watch this thread');
  r.pri.dataset.p = m.pri; put(r.pri, {high: 'High', normal: 'Normal', low: 'Low'}[m.pri]); hint(r.pri, 'Priority. Press to change');
  if (r.tool !== t.tool) { r.tool = t.tool; r.spot.firstChild.replaceWith(mark(t.tool)); }
  put(r.dir, t.project || 'No project'); hint(r.spot, (t.tool || 'Tool not told') + ', ' + (t.project || 'no project')); put(r.label, t.name); hint(r.cell, [t.name, t.feature, t.project].filter(Boolean).join(' / '));
  const pic = still1(t), src = pic?.src ?? null; if (r.pic !== src) { r.pic = src; r.thumb = thumb(r.cell.querySelector('.thumb') || r.thumb, pic, 'thumb'); }
  put(r.platform, t.tool || 'Unknown app'); hint(r.platform, t.tool || 'Platform not reported');
  put(r.model, t.model || (watching ? '' : '?')); hint(r.model, t.model ? 'Model: ' + t.model : 'The report does not name the model');
  const doing = t.question ? t.question.text : t.doing; put(r.doing, doing || (watching ? '' : 'Not told')); r.doing.classList.toggle('none', !doing); hint(r.doing, doing || 'The report does not say');
  const next = t.next?.[0]; put(r.next, next || (watching ? '' : t.next ? 'Nothing queued' : 'Not told')); r.next.classList.toggle('none', !next); hint(r.next, t.next?.length ? t.next.join('\n') : 'The report names no next step');
  // how many helpers: null means the report does not tell. Zero is only shown when it says none
  put(r.n, t.helpers === null || unverified(t) && h.length ? watching ? '' : '?' : h.length); const total = t.helpers?.length; if (r.of !== total) { r.of = total; r.more.replaceChildren(...(total ? [document.createTextNode('/ ' + total), el('i', '', ' in all')] : [])); }
  r.agents.classList.toggle('zero', t.helpers !== null && !h.length); hint(r.agents, t.helpers === null ? 'The report does not tell of helpers' : many(h.length, 'helper') + ' at work in the last report, ' + total + ' in all');
  put(r.strong, t.old ? k === 'unknown' ? 'Old' : LAST[k] : WORD[k]); const s = since(t, t.question ? t.question.since ?? t.since : t.since);
  put(r.small, t.old || k === 'stall' ? '' : k === 'unknown' ? 'seen ' + seenWord(t) : s === null ? age(t) === null ? '' : 'seen ' + seenWord(t) : k === 'asks' ? ago(s) : 'for ' + span(s)); r.stall.hidden = k !== 'stall'; if (k === 'stall') { put(r.stall, 'Stall, ' + span(age(t))); hint(r.stall, 'It says Working, but no report came for ' + span(age(t)) + '. The rule: 20 minutes'); }
  const tools = [...new Set(atWork(t).map(w => w.tool))], use = JSON.stringify(tools); if (r.use !== use) { r.use = use; r.using.replaceChildren(...tools.slice(0, 3).map(mark)); hint(r.using, tools.length ? 'At work now: ' + tools.map(x => x ?? 'tool not told').join(', ') : ''); }
  const label = say([t.name, t.project || 'no project', t.tool || 'tool not told', t.old ? k === 'unknown' ? 'Old' : LAST[k] : WORD[k], doing].filter(Boolean).join(', ')); if (r.label.getAttribute('aria-label') !== label) r.label.setAttribute('aria-label', label);
}
function settle(box, want) {      // moves only what stands in the wrong place, so a pressed button and the keyboard keep theirs
  const had = document.activeElement; for (const e of [...box.children]) if (!want.includes(e)) e.remove();
  want.forEach((e, i) => { if (box.children[i] !== e) box.insertBefore(e, box.children[i] || null); });
  if (had !== document.activeElement && had?.isConnected) had.focus({preventScroll: true});
}
const rests = new Map();
function restRow(t) {
  let r = rests.get(t.id); if (!r) { r = {el: el('button', 'rest-row'), p: el('span', 'p', null, paper()), dir: el('span', 'dir'), mark: el('span', 'mark'), label: el('span', 'label'), model: el('span', 'clip'), said: el('span', 'clip'), using: el('span', 'using')}; r.spot = el('span', 'spot', null, r.mark, r.dir); r.el.append(el('span', 'thread', null, r.spot, r.p, r.label), el('span', 'lead', null, r.model), el('span', 'said', null, r.said), el('span', 'status', null, el('span', '', 'Done'), r.when = el('small', 'when'), r.using)); r.el.onclick = () => pin(t.id); look(r.el, t.id); rests.set(t.id, r); }
  if (r.tool !== t.tool) { r.tool = t.tool; r.spot.firstChild.replaceWith(mark(t.tool)); }
  const pic = still1(t), src = pic?.src ?? null; if (r.pic !== src) { r.pic = src; r.p = thumb(r.el.querySelector('.p') || r.p, pic, 'p'); }
  put(r.dir, t.project || 'No project'); put(r.label, t.name); put(r.model, t.model || (watching ? '' : '?')); put(r.when, seenWord(t)); put(r.said, 'Finished ' + seenWord(t) + (t.doing ? '. ' + t.doing : '')); hint(r.el, [t.name, t.project].filter(Boolean).join(' / ')); r.el.classList.toggle('active', t.id === shown); return r.el;
}

/* ---- the fit: the rows share the height of the board. When there are too many it scrolls ---- */
let restHead = null, helpKey = '';
function layout(l, d) {
  const n = l.length, tall = innerHeight, c = body.classList, set = (k, on) => c.toggle(k, !!on);
  const u = phone.matches ? 1 : Math.max(1, Math.min(innerWidth / 1920, 2)), css = document.documentElement.style; css.setProperty('--u', u.toFixed(3));      // a very wide window: everything grows with the type
  if (phone.matches) { for (const k of ['tight', 'low', 'mid']) set(k, false); return; }
  set('tight', n > tall / 125 || tall < 940);
  const H = $('board').clientHeight, gap = c.contains('tight') ? 2 : 4, cap = Math.max(62, Math.min(tall * .0595, 130)), fit = k => ((H - (k ? 30 * u + 4 + k * (40 * u + 4) : 0)) / Math.max(1, n) - gap);
  let k = Math.min(3, d.length);
  while (k > 0 && fit(k) < 30) k--;
  const type = Math.max(14, Math.min(innerWidth * .0086, 30)), row = Math.max(30, type * 1.45, Math.min(cap, fit(k)));      // the type grows with the window, so the lowest row does too
  css.setProperty('--row', row + 'px'); const one = Math.max(38, type * 2.4); set('low', row < one && n); set('mid', row >= one && row < Math.max(56, type * 3.4));
}
function extra(t) {      // spare room under the lists belongs to the helpers of the thread in view
  const box = $('extra'), l = t && view === 'live' && !phone.matches ? helping(t) : [], free = $('board').clientHeight - $('rows').offsetHeight - $('rest').offsetHeight - 10, u = Math.max(1, Math.min(innerWidth / 1920, 2)), ok = l.length && free >= 46 * u + l.length * 36 * u;
  const size = ok ? Math.min(innerHeight < 900 ? 42 : 52 * u, Math.floor((free - 46 * u) / l.length)) : 0, key = ok ? JSON.stringify([t.name, l, size]) : ''; if (key === helpKey) return; helpKey = key; if (!ok) return box.replaceChildren();
  box.style.setProperty('--helper', size + 'px');
  box.replaceChildren(el('div', 'bar', null, el('b', '', 'Helpers at work'), el('span', '', t.name)), ...l.map(h => { const e = el('div', 'helper', null, el('span', '', null, mark(h.tool), el('span', 'clip', h.job || 'Job not told')), el('span', '', null, el('span', 'clip', h.model || '?')), el('span', '', null, el('span', 'clip', h.doing || 'Step not told')), el('span', 'where', null, el('span', 'clip', h.areas?.length ? h.areas.join(', ') : ''))); hint(e, [h.job, h.doing].filter(Boolean).join(' / ')); return e; }));
}

/* ---- the panel ---- */
function pick() {
  const inside = document.querySelector('aside').matches(':hover'), l = view === 'done' ? done() : live(), recent = l.reduce((b, t) => { const a = age(t), c = b && age(b); return a === null || a < -90 ? b : !b || a < c ? t : b; }, null);
  return byId(pinned) || byId(hover) || inside && l.find(t => t.id === shown) || recent || l[0] || null;
}
let drawn = '', picKey = '', large = null;
function panel() {
  const visible = id => byId(id) && (view === 'live' || kind(byId(id)) === 'done');
  if (pinned !== null && !visible(pinned)) pinned = null;
  if (hover !== null && !visible(hover)) hover = null;
  const t = pick(), was = shown; $('back').hidden = !t; shown = t?.id ?? null; if (was !== shown) chosen = null;
  for (const m of [rows, rests]) for (const [id, r] of m) r.el.classList.toggle('active', id === shown);
  put($('p-name'), t ? t.name : 'No thread yet'); const f = $('follow'); f.hidden = !t; f.setAttribute('aria-pressed', String(pinned !== null)); put(f, pinned !== null ? 'Pinned' : hover !== null ? 'Preview' : 'Following newest'); hint(f, pinned !== null ? 'Press to follow the newest report again' : 'Press to keep this thread in view');
  shot(t); detail(t); extra(t);
}
function shot(t) {
  const l = t ? ordered(t) : [], m = l.find(x => x.src === chosen) || l.at(-1) || null, at = l.indexOf(m), key = m ? t.id + ' ' + m.src : t ? 'none' : ''; large = m;
  if (key !== picKey) { picKey = key; $('picture').disabled = !m; $('picture').setAttribute('aria-label', m ? 'See it large: ' + say(m.label || t.name) : 'No picture'); $('picture').replaceChildren(m ? show(m, true) : el('span', '', t ? t.shots.length ? 'The picture did not open' : 'No picture yet' : '')); }
  document.querySelector('.shot').classList.toggle('empty', !m); document.querySelector('.shot').classList.toggle('bare', !t);
  const s = m && (t.seen !== null || t.sec !== null) && m.at !== null ? Math.max(0, age(t)) - Math.min(0, m.at) * 60 : null; put($('age'), t?.old || s === null ? '' : ago(s)); put($('what'), m?.label || '');
  $('caption').hidden = !m; $('older').hidden = $('newer').hidden = l.length < 2; $('older').disabled = at < 1; $('newer').disabled = at >= l.length - 1;
}
function detail(t) {
  const box = $('detail'); if (!t) { if (drawn) { drawn = ''; box.replaceChildren(); } return; }
  const k = kind(t), s = since(t, t.since), wait = t.old ? null : since(t, t.question?.since ?? t.since) ?? (age(t) === null ? null : Math.max(0, age(t))), working = helping(t).length, key = JSON.stringify([t, k, feed?.stopped, seenWord(t), s === null ? null : span(s), wait === null ? null : span(wait)]); if (key === drawn) return; const same = box.dataset.id === t.id, at = box.scrollTop; drawn = key; box.dataset.id = t.id;
  const part = (title, ...kids) => el('section', '', null, el('h3', '', title), ...kids), out = [];
  const head = t.old ? 'Old report' : t.helpers === null ? 'Helpers unknown' : !working ? 'No helper at work' : unverified(t) ? many(working, 'helper') + ' in its last report' : many(working, 'helper') + (working === 1 ? ' is' : ' are') + ' working on this';
  const field = (label, value) => watching && !value ? null : el('span', '', null, el('small', '', label), el('b', '', value || 'Unreported'));
  out.push(el('div', 'identity', null, field('Project', t.project), field('Feature', t.feature),
    field('Platform', t.tool), field('Model', t.model)));
  out.push(el('div', 'd-top', null, watching && !t.old && !t.helpers ? null : el('b', '', head), t.old ? null : el('small', '', age(t) === null || age(t) < -90 ? 'Report ' + seenWord(t) : 'Last report ' + seenWord(t))));
  if (k === 'asks' || k === 'stuck') out.push(el('div', 'd-you on' + (k === 'stuck' ? ' stuck' : ''), null, el('h3', '', t.old ? 'Last known' : 'For you'), el('p', '', todo(t)), t.question?.options.length ? el('div', 'd-opts', null, ...t.question.options.map(o => el('span', 'opt', o))) : null, wait === null ? null : el('small', '', (k === 'asks' ? 'Waiting ' : 'Stopped ') + span(wait) + (k === 'asks' ? '.' : ' ago.')), t.question && !t.old ? el('small', '', 'Reply in the original conversation.') : null));
  else out.push(el('div', 'd-you', t.old ? feed?.stopped ? 'Updates paused until Swarm Cam reconnects.' : 'This report cannot be read right now. Showing its last good version.' : k === 'unknown' ? 'Status unknown' : k === 'stall' ? 'No report for ' + span(age(t)) + '. Look if it still works' : 'Nothing for you to do right now'));
  if (!watching || t.doing) out.push(part(t.old ? 'Last known activity' : k === 'done' ? 'What it did last:' : 'The job right now:', el('p', '', t.doing || 'Not told'), s === null || t.old ? null : el('small', '', {works: 'Working for ', stall: 'Working for ', asks: 'Waiting for ', stuck: 'Stuck for ', done: 'Done for ', unknown: 'In this state for '}[k] + span(s) + '.')));
  if (t.next?.length) out.push(part('Next:', el('ol', '', null, ...t.next.map(x => el('li', '', null, el('span', '', x))))));
  if (t.said) out.push(part('What you asked for:', el('p', '', t.said)));
  if (t.helpers?.length) out.push(part('Helpers:', el('ul', '', null, ...[...t.helpers].sort((a, b) => (b.state === 'working') - (a.state === 'working')).map(h => el('li', 'd-helper', null, mark(h.tool), el('span', '', h.job || 'Job not told'), el('em', h.state, {working: 'Working', asks: 'Asks', stuck: 'Stuck', done: 'Done', unknown: 'Unknown'}[h.state]), h.doing || h.model ? el('small', '', [h.doing, h.model].filter(Boolean).join(' / ')) : null)))));
  if (t.areas?.length) out.push(part('Works in:', el('div', 'd-tags', null, ...t.areas.map(a => el('span', '', a)))));
  const other = t.makes.filter(m => !t.shots.some(x => x.src === m.src)); if (other.length) out.push(part('Also made:', el('ul', '', null, ...other.map(m => el('li', '', (m.label || 'No name') + ' (' + m.kind + ')')))));
  const about = [t.type, t.stack].filter(Boolean); out.push(el('section', 'd-foot', null, el('b', '', t.project || 'No project'), about.length ? el('span', '', about.join(' / ')) : null, el('span', '', watching ? t.id.startsWith('manual/') ? 'Manual report' : 'Detected on this computer' : 'Thread ' + t.id)));
  box.replaceChildren(...out); box.scrollTop = same ? at : 0;
}

/* ---- one redraw. While the hand moves over the board nothing jumps under it: at most twelve seconds ---- */
let moved = -1e9, held = 0, wait = 0;
$('board').addEventListener('pointermove', e => { if (e.pointerType === 'mouse') moved = performance.now(); }, {passive: true});
function later() { clearTimeout(wait); wait = setTimeout(render, 60); }
function busy() { const t = performance.now(); if (t - moved < 1500 && $('board').matches(':hover')) { held ||= t; if (t - held < 12000) return true; } held = 0; return false; }
function render() {
  expireFailures();
  const l = order(live()), d = done(), ids = new Set(threads.map(t => t.id));
  body.classList.toggle('manual-empty', !watching && !sample && !!feed && !feed.off && !threads.length);
  body.classList.toggle('no-next', watching && !l.some(t=>t.next?.length));
  body.classList.toggle('no-helpers', watching && !l.some(t=>t.helpers?.length));
  top(); alertBar();
  body.classList.toggle('done-only', view === 'done'); $('tab-live').setAttribute('aria-pressed', String(view === 'live')); $('tab-done').setAttribute('aria-pressed', String(view === 'done'));
  layout(l, d);
  for (const m of [rows, rests]) for (const id of [...m.keys()]) if (!ids.has(id)) { m.get(id).el.remove(); m.delete(id); }
  settle($('rows'), l.map(t => { const r = rows.get(t.id) || buildRow(t.id); fill(r, t); return r.el; }));
  if (!restHead) restHead = el('div', 'bar', null, el('b', '', 'Done'), el('span', '', 'They say their work is finished'));
  settle($('rest'), d.length ? [restHead, ...d.map(restRow)] : []);
  const none = view === 'live' ? !l.length : !d.length, off = feed?.off === true; $('none').hidden = !none;
  $('start-empty').hidden = watching || sample || !feed || off || threads.length > 0 || view !== 'live';
  $('try-example').hidden = $('start-empty').hidden;
  if (none) { put($('none').firstChild, !feed ? 'Reading the reports' : off ? 'The reports cannot be read' : view === 'done' ? 'Nothing is done yet' : d.length ? 'All threads are done' : 'No reports yet'); put($('none').querySelector('p'), !feed || off ? '' : view === 'done' ? 'A thread comes here when its report says done.' : d.length ? 'Choose Done to see the finished work.' : 'When an agent writes its first report, its thread shows up here.'); }
  for (const b of document.querySelectorAll('.head [data-sort]')) { const on = sort?.by === b.dataset.sort; b.setAttribute('aria-pressed', String(on)); if (on) b.dataset.dir = sort.way > 0 ? 'up' : 'down'; else delete b.dataset.dir; }
  panel();
}
function draw(next) {
  const f = next && typeof next === 'object' ? next : {}, ids = new Set(), l = [];
  for (const x of Array.isArray(f.threads) ? f.threads.slice(0, 200) : []) { const t = clean(x); if (t && !ids.has(t.id)) { ids.add(t.id); l.push(t); } }
  const take = () => {
    const first = !threads.length, lost = f.stopped && !feed?.stopped;
    feed = {sample:f.sample === true, off:f.off === true, stopped:f.stopped === true};
    threads = l;
    if (watching && (first || automaticTab || lost)) {
      automaticTab = Boolean(l.length && !live().length);
      view = automaticTab ? 'done' : 'live';
    }
    render();
  };
  clearTimeout(draw.timer); if (!sample && feed && !f.off && !f.stopped && !feed.stopped && busy()) { const again = () => { if (busy()) draw.timer = setTimeout(again, 300); else take(); }; draw.timer = setTimeout(again, 300); } else take();
}
function problems(l) { notes = (Array.isArray(l) ? l : []).map(n => txt(n, 200)).filter(Boolean).slice(0, 50); top(); }

/* ---- presses and keys ---- */
let automaticTab = false;
function changeView(tab) {
  automaticTab = false;
  clearTimeout(aim);
  pinned = hover = chosen = null;
  view = tab;
  render();
  $('board').scrollTop = 0;
}
$('tab-live').onclick = () => changeView('live');
$('tab-done').onclick = () => changeView('done');
function showDetails() {
  const pane = document.querySelector('aside');
  pane.focus({preventScroll:true});
  pane.scrollIntoView({block:'start'});
}
function goTo(id) {
  view = 'live'; pinned = id; hover = null; render();
  if (phone.matches) { showDetails(); return; }
  const r = rows.get(id);
  r?.el.scrollIntoView({block:'nearest'});
  r?.label.focus({preventScroll:true});
}
$('a-go').onclick = () => { const t = byId($('alert').dataset.id); if (!t) return; seen.add(alertKey(t)); goTo(t.id); };
$('a-seen').onclick = () => { const t = byId($('alert').dataset.id); if (!t) return; seen.add(alertKey(t)); render(); };
$('counts').onclick = e => { const go = e.target.closest('[data-go]')?.dataset.go; if (!go) return; const l = order(live()).filter(t => kind(t) === go), i = l.findIndex(t => t.id === pinned); if (l.length) goTo(l[(i + 1) % l.length].id); };
document.querySelector('.head').onclick = e => { const by = e.target.closest('[data-sort]')?.dataset.sort; if (!by) return; sort = sort?.by !== by ? {by, way: 1} : sort.way > 0 ? {by, way: -1} : null; render(); };
$('follow').onclick = () => { if (pinned !== null) { pinned = null; hover = null; } else pinned = shown; panel(); };
$('back').onclick = () => { const r = byId(shown) && kind(byId(shown)) === 'done' ? rests.get(shown) : rows.get(shown); r?.el.scrollIntoView({block: 'center'}); (r?.label.tagName === 'BUTTON' ? r.label : r?.el)?.focus({preventScroll: true}); };
$('older').onclick = () => step(-1); $('newer').onclick = () => step(1);
function step(d) { const t = byId(shown), l = t ? ordered(t) : [], i = l.findIndex(m => m.src === large?.src); chosen = l[i + d]?.src ?? chosen; shot(t); }
const enlarge = () => { if (!large) return; $('big-media').replaceChildren(show(large, 'large')); $('big').showModal(); };
$('picture').onclick = $('large').onclick = enlarge; $('big-close').onclick = () => $('big').close(); $('big').onclose = () => $('big-media').replaceChildren(); $('big').onclick = e => { if (e.target === $('big')) $('big').close(); };
document.querySelector('aside').addEventListener('pointerenter', () => clearTimeout(aim)); document.querySelector('aside').addEventListener('pointerleave', () => { if (hover !== null) leave(300); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && pinned !== null && !$('big').open && !$('setup').open) { pinned = hover = null; panel(); return; }
  const at = e.target.closest?.('.row,.rest-row'), d = {ArrowDown: 1, ArrowUp: -1}[e.key]; if (!at || !d) return;
  const l = [...document.querySelectorAll('.row,.rest-row')].filter(x => x.offsetParent), to = l[l.indexOf(at) + d]; if (!to) return;
  e.preventDefault(); (to.querySelector('button.label') || to).focus(); to.scrollIntoView({block: 'nearest'});
});
// the glass leans toward the hand and the light follows it. A long pane only leans forward and back
let lit = null;
const calm = () => { lit?.classList.remove('tilting'); lit = null; };
document.addEventListener('pointermove', e => {
  if (still.matches || e.pointerType !== 'mouse') return calm();
  const t = e.target.closest?.('.system,.row,.rest-row,#alert,.caption .btn,#tabs button'); if (lit !== t) calm(); if (!t) return; lit = t;
  const b = t.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height, wide = Math.min(1, 220 / b.width), long = wide < .3, s = t.style;
  t.classList.add('tilting'); s.setProperty('--mx', (x * 100).toFixed(1) + '%'); s.setProperty('--my', (y * 100).toFixed(1) + '%');
  s.setProperty('--rx', ((.5 - y) * 14.4 * (long ? 1.35 : 1)).toFixed(2) + 'deg'); s.setProperty('--ry', long ? '0deg' : ((x - .5) * (14 * wide + 2.2) * 1.6).toFixed(2) + 'deg');
}, {passive: true});
document.documentElement.addEventListener('pointerleave', calm);
let sized = 0; addEventListener('resize', () => { cancelAnimationFrame(sized); sized = requestAnimationFrame(() => { tiles = ''; render(); }); });
document.fonts?.ready.then(() => render());
setInterval(() => { if (feed && !busy()) render(); }, 15000);      // the words for the time go on between two feeds

window.SwarmView = {draw, problems};
render();
// These links are constants. Never build a URL or command from a report.
if (!sample) {
  $('setup-studio').href = 'package/studio.html' + (watching ? '?live' : '');
  for (const id of ['overview', 'setup-overview']) $(id).href = 'package/overview.html' + (watching ? '?live' : '');
  for (const id of watching ? ['switch'] : ['switch', 'setup-switch']) { $(id).href = 'index.html'; put($(id), 'Example'); }
  $('threads').href = 'package/projects.html' + (watching ? '?live' : '');
  $('launch').hidden = watching;
  $('one-line').hidden = !watching;
  if (watching) $('stream').href = 'package/desk.html?live';
} else {
  $('switch').href = 'index.html' + CCWorkspace.mine;
  if (!CCWorkspace.local) put($('switch'), 'My reports');

  $('stream').href = 'package/desk.html?sample';
}
$('workspace').onclick = () => { put($('copied'), ''); $('setup').showModal(); };
$('start-empty').onclick = () => $('workspace').click();
$('dismiss').onclick = () => $('setup').close();
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('prompt').textContent);
    put($('copied'), 'Message copied');
  } catch {
    const range = document.createRange();
    range.selectNodeContents($('prompt'));
    const selection = window.getSelection();
    selection.removeAllRanges(); selection.addRange(range);
    put($('copied'), 'Text selected. Choose Copy.');
  }
};
if (location.hash === '#setup') $('workspace').click();

// The reader has already validated the events and dropped unrecognized fields.
// Step through a copy of the fictional workspace. Live reports never run events.
let original, example, stepIndex = 0;
const next = $('next-update');
function resetExample() {
  stepIndex = 0;
  $('changed').hidden = true;
  put($('progress'), original.events.length + ' example updates.');
  pinned = hover = chosen = null;
  seen.clear();
  example = structuredClone(original);
  view = 'live';
  put(next, 'Next update');
  draw(example);
}
$('changed').onclick = () => {
  pinned = $('changed').dataset.thread;
  hover = chosen = null;
  panel();
  showDetails();
};
next.onclick = () => {
  if (!sample || !example?.events?.length) return;
  if (stepIndex === example.events.length) { resetExample(); return; }
  const event = example.events[stepIndex++];
  const target = example.threads.find(t => t.id === event.thread);
  if (target) {
    Object.assign(target, event.set);
    pinned = target.id; hover = chosen = null;
    view = target.state === 'done' ? 'done' : 'live';
    const label = target.title || target.feature || 'thread';
    const change = $('changed');
    change.dataset.thread = target.id;
    change.hidden = false;
    put(change, 'View update ' + stepIndex + ' / ' + label + ' \u2193');
    put($('progress'), 'Updated ' + label);
    moved = -1e9;
  }
  draw(example);
  put(next, stepIndex === example.events.length ? 'Replay' : 'Next ' + stepIndex + '/' + example.events.length);
  put($('tell'), 'Update ' + stepIndex + ' of ' + example.events.length + '. ' + $('progress').textContent);
};
CCWorkspace.start({
  source: sample ? 'sample' : 'board', refresh: 3, onproblem: problems,
  onfeed(data) {
    if (!sample || data.off) { next.hidden = true; draw(data); return; }
    original = data;
    next.hidden = !data.events.length;
    resetExample();
  }
});
})();
