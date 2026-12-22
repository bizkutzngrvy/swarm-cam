// The logo: the bee. Under the hand it spins, breaks up into a swarm of itself that wraps around the name, and comes back together.
// The drawing stands in this file too, the same as bee.svg: a page opened from disk may not read another file, and nothing is fetched.
// Nothing on the page moves for it: two canvases lie behind and in front of the name and take no presses. It draws only while it flies.
(() => {
const logo = document.getElementById('logo'); if (!logo) return;
const mark = logo.querySelector('img'), still = matchMedia('(prefers-reduced-motion:reduce)');
const N = 110, TAU = Math.PI * 2, clamp = v => Math.max(0, Math.min(1, v)), ease = v => v * v * (3 - 2 * v), mix = (a, b, k) => a + (b - a) * k;
const DRAWING = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 410" width="1040" height="820">',
  '<title>Swarm Cam bee</title>',
  '<g stroke="#110f1b" stroke-linejoin="round" stroke-linecap="round">',
  '<path d="M186 197L94 59 112 14 189 21 263 123 265 191Z" fill="#fff7e2" stroke-width="17"/>',
  '<path d="M133 40L178 48 238 149 225 170Z" stroke="none" fill="#8edfe9"/>',
  '<path d="M212 184L66 83 16 90 36 158 145 215 221 224Z" fill="#fff9ea" stroke-width="17"/>',
  '<path d="M41 117L67 124 175 184 135 187 47 149Z" fill="#77c6d4" stroke="none"/>',
  '<path d="M112 99L187 139 141 121ZM163 28L181 30 198 62Z" stroke="none" fill="#fff"/>',
  '<path d="M81 380L131 303 162 355Z" fill="#110f1b" stroke-width="14"/>',
  '<path d="M102 339Q105 213 234 176L323 225 316 285Q223 395 102 339Z" fill="#ffb21e" stroke-width="21"/>',
  '<path d="M117 326Q212 348 274 252L301 279Q213 372 117 326Z" fill="#f16a17" stroke="none"/>',
  '<path d="M144 228Q129 307 206 358L242 344Q175 309 186 206ZM209 186Q190 266 269 325L305 297Q242 256 255 178Z" fill="#110f1b" stroke="none"/>',
  '<path d="M122 303L130 275M182 239L191 226" stroke="#ffe679" stroke-width="7"/>',
  '<path d="M326 134Q314 77 275 66M369 128Q381 62 431 40" fill="none" stroke-width="15"/>',
  '<path d="M266 48L290 56 290 76 263 83 250 65ZM417 34L460 15 453 49 422 55Z" fill="#110f1b" stroke-width="9"/>',
  '<path d="M228 201Q235 135 305 112L396 93 459 115 488 169 470 251 419 303 321 314 253 271Z" fill="#ffaf19" stroke-width="21"/>',
  '<path d="M253 168L306 126 392 104 429 115 342 128Z" stroke="none" fill="#ffeb86"/>',
  '<path d="M283 240L366 269 445 252 409 291 330 301Z" stroke="none" fill="#ee6518"/>',
  '<path d="M281 190L459 131 494 151 483 215 437 258 345 274 299 248Z" fill="#121320" stroke-width="14"/>',
  '<path d="M307 201L450 151 474 158 384 177Z" fill="#48546a" stroke="none"/>',
  '<path d="M343 197L382 210 353 243" fill="none" stroke="#fff8de" stroke-width="16" stroke-linejoin="miter" stroke-linecap="square"/>',
  '<path d="M401 231L441 220" stroke="#b5ff53" stroke-width="15" stroke-linecap="square"/>',
  '<path d="M267 222L283 245M261 234L278 255M395 275L382 289M410 272L398 285" stroke-width="5"/>',
  '</g></svg>'
].join('\n');
let dice = 7; const R = () => (dice = dice * 16807 % 2147483647) / 2147483647;
let bees = null, sprites = [], back, front, box, e = 0, on = false, run = 0, last = 0, time = 0;
const layer = (z, into = document.body) => { const c = document.createElement('canvas'); c.setAttribute('aria-hidden', 'true'); c.style.cssText = `position:fixed;left:0;top:0;pointer-events:none;z-index:${z};display:none`; into.append(c); return c; };
const picture = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
// the same drawing with its wings up, level and down: the first four shapes are the wings
const make = async () => {
  const text = DRAWING, at = text.indexOf('<path'); let end = at; for (let k = 0; k < 5; k++) end = text.indexOf('/>', end) + 2;
  for (const [turn, tall] of [[0, 1], [14, .72], [30, .4]]) {
    const svg = text.slice(0, at) + `<g transform="rotate(${turn} 235 195) translate(235 195) scale(1 ${tall}) translate(-235 -195)">` + text.slice(at, end) + '</g>' + text.slice(end);
    const img = await picture('data:image/svg+xml,' + encodeURIComponent(svg)), c = document.createElement('canvas'); c.width = 156; c.height = 123; c.getContext('2d').drawImage(img, 0, 0, 156, 123); sprites.push(c);
  }
  const g = document.createElement('canvas'); g.width = 52; g.height = 41; const x = g.getContext('2d'); x.drawImage(sprites[0], 0, 0, 52, 41); const d = x.getImageData(0, 0, 52, 41).data, inside = [];
  for (let k = 0; k < 52 * 41; k++) if (d[k * 4 + 3] > 200) inside.push([(k % 52) / 52 - .5, (k / 52 | 0) / 41 - .5]);
  bees = Array.from({length: N}, (_, i) => { const [hx, hy] = inside[Math.floor((i + R()) / N * inside.length)]; return {hx, hy, wait: R() * .22, way: TAU * (i / N + .09 * Math.sin(i * .9)) + R() * .3, fast: .92 + R() * .16, wide: .9 + R() * .22, tall: .72 + R() * .62, big: .62 + R() * .62, flap: R() * 3, bob: R() * TAU, px: 0, py: 0, dir: 1, lean: 0}; });
};
const fit = () => { const r = logo.getBoundingClientRect(), m = mark.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), w = Math.min(innerWidth, r.right + 12), h = Math.max(1, r.bottom + 2); box = {cx: (r.left + r.right) / 2, cy: (r.top + r.bottom) / 2, rx: r.width / 2 - 3, h: r.height, bx: m.left + m.width / 2, by: m.top + m.height / 2, bw: m.width, bh: m.height, d, w, H: h}; for (const c of [back, front]) { c.width = w * d; c.height = h * d; c.style.width = w + 'px'; c.style.height = h + 'px'; c.style.left = c.style.top = '0'; const o = c.getBoundingClientRect(); c.style.left = -o.left + 'px'; c.style.top = -o.top + 'px'; } };
const frame = now => {
  const dt = Math.min(.05, (now - last) / 1000 || 0); last = now; time += dt; e = clamp(e + (on ? dt / 1.25 : -dt / .95));
  const b = box, spin = TAU * 2.25 * ease(clamp(e / .42)), out = clamp((e - .2) / .2), g = [back, front].map(c => { const x = c.getContext('2d'); x.setTransform(b.d, 0, 0, b.d, 0, 0); x.clearRect(0, 0, b.w, b.H); return x; });
  const cs = Math.cos(spin), sn = Math.sin(spin), swell = 1 + .28 * Math.sin(Math.PI * clamp(e / .4));
  if (out < 1) { const x = g[1], k = swell * (1 - .2 * out); x.save(); x.globalAlpha = 1 - clamp(out * 1.7 - .7); x.translate(b.bx, b.by); x.rotate(spin); x.scale(k, k); x.drawImage(sprites[0], -b.bw / 2, -b.bh / 2, b.bw, b.bh); x.restore(); }
  if (out > 0) for (const p of bees) {
    const q = clamp((e - .24 - p.wait) / .5), k = ease(q), hx = p.hx * b.bw * swell, hy = p.hy * b.bh * swell, far = 1 + 4.6 * Math.sin(Math.PI * Math.min(1, q * 1.15)), turn = q * 2.6, c2 = Math.cos(turn), s2 = Math.sin(turn);
    let x0 = (hx * cs - hy * sn) * far, y0 = (hx * sn + hy * cs) * far; [x0, y0] = [b.bx + x0 * c2 - y0 * s2, b.by + (x0 * s2 + y0 * c2) * .9];
    const way = p.way + time * 1.75 * p.fast, z = Math.sin(way), x1 = b.cx + b.rx * p.wide * Math.cos(way), y1 = b.cy + (b.h * .46) * p.tall * z + 4 * Math.sin(time * 5 + p.bob) + 3;
    const x = mix(x0, x1, k), y = mix(y0, y1, k), depth = mix(1, .8 + .34 * z, k), w = mix(10, 17 * p.big * depth, ease(clamp(q * 2.4))), vx = x - p.px, vy = y - p.py; p.px = x; p.py = y;
    if (Math.abs(vx) > .25) p.dir = Math.sign(vx); p.lean = mix(p.lean, Math.max(-.7, Math.min(.7, Math.atan2(vy, Math.abs(vx) + .6))), .2);
    const c = g[k > .55 && z < 0 ? 0 : 1], h = w * .79; c.save(); c.globalAlpha = clamp(out * 2.2) * mix(1, z < 0 ? .72 : 1, k); c.translate(x, y); c.scale(p.dir, 1); c.rotate(p.lean + .25); c.drawImage(sprites[Math.floor(time * 26 + p.flap) % 3], -w / 2, -h / 2, w, h); c.restore();
  }
  mark.style.opacity = e > 0 ? 0 : '';
  if (e > 0 || on) run = requestAnimationFrame(frame); else { run = 0; back.style.display = front.style.display = 'none'; }
};
const start = async () => { on = true; if (still.matches) return; back ??= layer(1, logo.parentElement); front ??= layer(60); if (!bees) { try { await (start.made ??= make()); } catch { return; } } if (!on || run) return; back.style.display = front.style.display = ''; fit(); last = performance.now(); run = requestAnimationFrame(frame); };
const stop = () => { on = false; };
// Keep the swarm within the brand strip and out of alerts and buttons.
still.addEventListener('change', () => { if (still.matches) { on = false; e = 0; } });
addEventListener('scroll', stop, {passive:true});
logo.addEventListener('pointerenter', start); logo.addEventListener('pointerleave', stop); logo.addEventListener('focus', start); logo.addEventListener('blur', stop); addEventListener('resize', () => { if (run) fit(); });
window.BEE = {get flying() { return run !== 0; }, get how() { return e; }};
})();
