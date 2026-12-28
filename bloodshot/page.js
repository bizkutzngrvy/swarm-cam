'use strict';
// Plays the hall. Every picture and clip was rendered ahead by Bloodshot from frontpage.blood; nothing is drawn here.
const $ = id => document.getElementById(id);
const PICTURES = '../package/sample/pictures/bloodshot-';
const tall = matchMedia('(max-aspect-ratio:1/1)'), still = matchMedia('(prefers-reduced-motion:reduce)').matches;
document.documentElement.classList.toggle('still', still);
const view = () => (tall.matches ? 'p' : 'd');
const clamp = x => Math.min(1, Math.max(0, x));
const show = (el, on) => { el.style.visibility = on ? 'visible' : 'hidden'; };

// Headings become rows of flaps. The words stay readable as one text for screen readers.
for (const h of document.querySelectorAll('.flap')) {
  const text = h.textContent;
  h.setAttribute('aria-label', text);
  h.replaceChildren(...text.split(' ').map(word => {
    const row = document.createElement('span');
    row.setAttribute('aria-hidden', 'true');
    row.append(...[...word].map(c => Object.assign(document.createElement('i'), { textContent: c })));
    return row;
  }));
}
if (!still) {
  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const seen = new IntersectionObserver(all => {
    for (const { isIntersecting, target } of all) if (isIntersecting) {
      seen.unobserve(target);
      [...target.querySelectorAll('i')].forEach((el, k) => {
        const end = el.textContent;
        let left = 4 + (k % 5);
        const turn = setInterval(() => {
          el.textContent = left-- ? LETTERS[(end.charCodeAt(0) + left * 7) % 26] : end;
          if (left < 0) clearInterval(turn);
        }, 55 + k * 3);
      });
    }
  }, { threshold: .6 });
  document.querySelectorAll('.flap').forEach(h => seen.observe(h));
}

/** The whole clip is fetched first, so moving through it never waits for the network or needs a server that can skip ahead. */
async function whole(src) {
  try { const r = await fetch(src); if (r.ok) return URL.createObjectURL(await r.blob()); } catch { /* opened as a file */ }
  return src;
}

/** A clip whose every frame can be shown on its own, moved by a number from 0 to 1. */
class Strip {
  constructor(el, name) { this.el = el; this.name = name; this.want = 0; this.at = -1; el.addEventListener('seeked', () => this.step()); }
  async load() {
    const src = PICTURES + view() + '-' + this.name + '.mp4';
    if (this.src === src) return this.ready;
    this.src = src;
    this.ok = false;
    this.ready = (async () => {
      const url = await whole(src);
      if (this.src !== src) return; // the phone was turned meanwhile, and a newer clip is on its way
      await new Promise((done, fail) => { this.el.onloadeddata = done; this.el.onerror = fail; this.el.src = url; this.el.preload = 'auto'; this.el.load(); });
      try { await this.el.play(); } catch { /* some phones draw a clip only after it has played once */ }
      if (this.src !== src) return;
      this.el.pause();
      this.ok = true;
      this.at = -1;
      this.step();
    })().catch(() => { /* the still picture stays */ });
    return this.ready;
  }
  to(x) { this.want = x; if (!this.el.seeking) this.step(); }
  step() {
    if (!this.ok || this.want === this.at) return;
    this.at = this.want;
    this.el.currentTime = clamp(this.at) * (this.el.duration - .04);
  }
}

// ---- the walk to the question
const walk = $('walk'), steps = new Strip($('steps'), 'walk'), arrive = $('arrive'), answer = $('answer'), near = $('near'), ask = $('ask'), say = $('say');
const FIRST = say.textContent;
let given = null, words = FIRST, where = 0, going = false;
const tell = text => { if (words !== text) { words = text; say.textContent = text; } };
const arrived = () => show(arrive, false);

function place() {
  const d = view();
  $('hold').closest('picture').querySelector('source').srcset = PICTURES + 'p-hold.jpg';
  near.src = PICTURES + d + 'n-hold.jpg';
  if (steps.src) steps.load();
  answer.pause();
  show(answer, false);
  if (still) { near.hidden = false; $('goto').hidden = true; }
  if (given) reply(given, true); // turning the phone keeps the answer
  else if (still) { ask.classList.add('on'); tell('Breakwater is a made-up game build. Its agent needs one answer from you. Dawn or dusk?'); }
}
let along = 0; // how far along the walk the visitor was, kept when the phone is turned
const reach = () => clamp(-walk.getBoundingClientRect().top / (walk.offsetHeight - innerHeight));
function draw() {
  along = reach();
  const goal = clamp(along / .82);
  where += (goal - where) * .16;
  if (Math.abs(goal - where) < .002) where = goal;
  const there = where > .985;
  if (where > .004) arrived();
  show($('steps'), steps.ok && where > .004);
  steps.to(where);
  near.hidden = !there;
  ask.classList.toggle('on', there && !given);
  $('goto').hidden = where > .02;
  if (!there && given) { given = null; answer.pause(); show(answer, false); }
  if (!given) tell(where < .3 ? FIRST : there ? 'Its agent needs one answer from you. Dawn or dusk?' : 'Breakwater is a made-up game build. Its agent stopped halfway to ask something.');
  going = where !== goal;
  if (going) requestAnimationFrame(draw);
}
const wake = () => { if (!going && !still) { going = true; requestAnimationFrame(draw); } };

ask.onclick = e => {
  const a = e.target.dataset.a;
  if (!a) return;
  given = a;
  ask.classList.remove('on');
  tell((a === 'dawn' ? 'Dawn' : 'Dusk') + ' it is. On your computer, you answer in Claude Code or Codex, and the picture updates in Swarm Cam.');
  say.tabIndex = -1;
  say.focus({ preventScroll: true });
  reply(a, still);
};
/** Plays the answer, or goes straight to its finished picture. */
async function reply(a, done) {
  const name = PICTURES + view() + 'n-' + a + '.mp4';
  const ready = () => { if (given === a) show(answer, true); };
  answer.onseeked = null;
  if (done) {
    answer.onloadeddata = () => { answer.currentTime = answer.duration - .05; };
    answer.onseeked = ready;
    answer.preload = 'auto';
  } else answer.onloadeddata = ready;
  const url = done ? await whole(name) : name;
  if (given !== a || name !== PICTURES + view() + 'n-' + a + '.mp4') return;
  answer.src = url;
  if (done) answer.load(); else answer.play().catch(() => {});
}
$('goto').onclick = e => {
  e.preventDefault();
  scrollTo({ top: walk.offsetTop + (walk.offsetHeight - innerHeight) * .9, behavior: 'smooth' });
};

place();
if (still) { // no walk: the question is shown up close at once
  arrived();
} else {
  arrive.poster = PICTURES + view() + '-first.jpg';
  arrive.src = PICTURES + view() + '-arrive.mp4';
  arrive.onended = arrive.onerror = arrived;
  arrive.play().catch(arrived);
  addEventListener('scroll', wake, { passive: true });
  addEventListener('resize', wake);
  addEventListener('load', () => steps.load());
  wake();
}
tall.addEventListener('change', () => {
  arrived();
  if (!still && along > 0 && along < 1) scrollTo({ top: walk.offsetTop + (walk.offsetHeight - innerHeight) * along, behavior: 'instant' });
  place();
  if (day.src) day.load();
  wake();
});

// ---- the sun
const day = new Strip($('day'), 'sun'), sun = $('sun');
sun.oninput = () => { $('dayv').textContent = Number(sun.value).toFixed(2); show($('day'), day.ok); day.to(Number(sun.value)); };
new IntersectionObserver((all, me) => { if (all.some(x => x.isIntersecting)) { me.disconnect(); day.to(.5); day.load().then(() => sun.oninput()); } }, { rootMargin: '600px' }).observe($('hall'));

// ---- copy buttons
const LINES = {
  start: 'npx --yes --allow-remote=root https://github.com/bizkutzngrvy/swarm-cam/releases/download/v0.1.1/swarm-cam.tgz',
  build: $('build').textContent,
};
for (const b of document.querySelectorAll('[data-copy]')) b.onclick = async () => {
  const line = LINES[b.dataset.copy];
  try { await navigator.clipboard.writeText(line); } catch {
    const t = Object.assign(document.createElement('textarea'), { value: line });
    document.body.append(t); t.select(); document.execCommand('copy'); t.remove();
  }
  b.textContent = 'Copied. Paste in your terminal';
};
