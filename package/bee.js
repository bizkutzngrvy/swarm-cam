// The original hover swarm uses the same rendered mascot as the header.
(() => {
const logo = document.getElementById('logo'); if (!logo) return;
const mark = logo.querySelector('img'), still = matchMedia('(prefers-reduced-motion:reduce)');
const N = 110, TAU = Math.PI * 2, clamp = v => Math.max(0, Math.min(1, v)), ease = v => v * v * (3 - 2 * v), mix = (a, b, k) => a + (b - a) * k;
let dice = 7; const R = () => (dice = dice * 16807 % 2147483647) / 2147483647;
// Where bee0.webp is solid, 41 rows of 52 dots, lowest bit left. A page opened from disk may not read a picture's dots.
const SHAPE = '0 0 178000 60 2000000e1000 3800000c7f20 3e00009cdc36 1c000019b840 2000137f984 17ffe38 6ff8f0 f88ff3a0 1f87fce80 fe3077ba00 7ffc0ff0800 3ffff9fc6000 3fffffff80000 7fffffffe0000 fffffffff8000 fffffffffc000 fffffffffe000 ffffffffff000 7fffffffff000 7fffffffff800 7fffffffff800 3fffffffffc00 3fffffffffc00 1fffffdfffc00 fffff87ff800 3fffc80ff800 7fc0801f800 8003800 8000800 8000000 8000000 38000000 7fe000000 3fff800000 ffe000000 3c0000000 0';
let bees = null, sprites = [], back, front, box, e = 0, on = false, run = 0, last = 0, time = 0;
const layer = (z, into = document.body) => { const c = document.createElement('canvas'); c.setAttribute('aria-hidden', 'true'); c.style.cssText = `position:fixed;left:0;top:0;pointer-events:none;z-index:${z};display:none`; into.append(c); return c; };
const picture = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const make = async () => {
  await mark.decode();
  for (const turn of [0,1,2]) sprites.push(await picture('package/hall/bee'+turn+'.webp'));
  const inside = [];
  SHAPE.split(' ').forEach((row, y) => { for (let x = 0, bits = BigInt('0x' + row); bits; x++, bits >>= 1n) if (bits & 1n) inside.push([x / 52 - .5, y / 41 - .5]); });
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
const start = async () => { on = true; if (still.matches || matchMedia('(max-width:1000px)').matches) return; back ??= layer(1, logo.parentElement); front ??= layer(60); if (!bees) { try { await (start.made ??= make()); } catch { return; } } if (!on || run) return; back.style.display = front.style.display = ''; fit(); last = performance.now(); run = requestAnimationFrame(frame); };
const stop = () => { on = false; };
// Keep the swarm within the brand strip and out of alerts and buttons.
still.addEventListener('change', () => { if (still.matches) { on = false; e = 0; } });
addEventListener('scroll', stop, {passive:true});
logo.addEventListener('pointerenter', start); logo.addEventListener('pointerleave', stop); logo.addEventListener('focus', start); logo.addEventListener('blur', stop); addEventListener('resize', () => { if (run) fit(); });
window.BEE = {get flying() { return run !== 0; }, get how() { return e; }};
})();
