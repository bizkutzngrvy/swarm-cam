/* Command center page checks. Copy this file as it is. Never edit it to make a check pass.
   Open popout.html?check=1 or overlay.html?check=1. The page loads this file first, before it reads or draws anything,
   so the checks see the page from its first paint.
   The checks draw their own invented feeds with window.CCPage.show and test what the page shows.
   They take about 20 seconds. Results: a panel on the page, and
   window.CC_CHECKS = { done, passed, failed, skipped, reduced_motion, results }.
   A result never repeats text from the page or the board: it names fields and gives counts. */
(function ccChecks() {
  'use strict';

  var POLICY = "default-src 'self' file:; script-src 'self' file:; style-src 'self' file: 'unsafe-inline'; " +
    "img-src 'self' file: data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
  var NOW = Date.parse('2030-01-01T12:00:00Z');
  var OPTS = { now: NOW, stale_min: 10 };
  var PRIV = 'zqpriv';
  /* Files of the sample that the checks use as released pictures. check-clip.mp4 is there only for these checks. */
  var PIC = 'sample/pictures/foundry-props.jpg', PIC2 = 'sample/pictures/kite-studio.jpg';
  var CLIP = 'sample/pictures/iron-meridian.webm', MP4 = 'sample/pictures/check-clip.mp4', GIF = 'sample/pictures/check-anim.gif';
  /* Which of those files this browser could load. A missing file skips the checks that need it. */
  var media = { pic: true, clip: true, mp4: true, gif: false };
  /* A picture the browser could not load may leave an empty box with no picture in it, as CONTRACT.md allows. */
  function fileOk(p) { return p === PIC ? media.pic : p === CLIP ? media.clip : p === MP4 ? media.mp4 : p === GIF ? media.gif : true; }
  var WORD = { working: 'Working', asks: 'Needs you', done: 'Done', stuck: 'Stuck', unknown: 'Not known' };
  var REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  /* The look the page chose by itself, before any check changed it: read once the page has started. */
  var START_LOOK = null;
  /* Parts a page makes only from data. An empty frame written in the HTML does not count as drawn. */
  var DRAWN = '[data-project],[data-needs],[data-tool],[data-next],[data-collision],[data-thread],[data-line],[data-sample-label]';
  /* What this browser had saved before the page ran, and whether the page drew anything before these checks ran. */
  var STORED_AT_LOAD = storedCount(), DRAWN_BEFORE = !!document.querySelector(DRAWN);
  var OVERLAY_FILE = /overlay\.html$/i.test(location.pathname);
  var results = [], seen = [], hidden = [], stage = '', early = null, base = null, clips = null;

  /* ---------- helpers ---------- */
  function check(name, pass, detail) { results.push({ name: name, ok: !!pass, detail: pass ? '' : String(detail === undefined ? '' : detail) }); }
  function skip(name, why) { results.push({ name: name, ok: true, skipped: true, detail: why }); }
  /* The words the checks know: every word in their own quoted text, and the look ids. A detail keeps only those,
     numbers of up to 4 digits and signs. Anything else, from the page or the board, becomes [other text]. */
  var VOCAB = null;
  function vocab() {
    if (VOCAB) return VOCAB;
    VOCAB = new Set();
    var src = String(ccChecks), lit = src.match(/'(?:[^'\\\n]|\\.)*'/g) || [];
    lit.forEach(function (q) { (q.toLowerCase().match(/[\p{L}]+/gu) || []).forEach(function (w) { if (w !== PRIV) VOCAB.add(w); }); });
    try { (window.CCPage && window.CCPage.looks || []).forEach(function (id) { (String(id).toLowerCase().match(/[\p{L}]+/gu) || []).forEach(function (w) { VOCAB.add(w); }); }); } catch (e) { /* no looks */ }
    return VOCAB;
  }
  function safe(text) {
    var v = vocab(), t = String(text || '').replace(/[\p{L}\p{N}]+/gu, function (w) {
      if (/^\p{N}+$/u.test(w)) return w.length <= 4 ? w : '\u0000';
      return /^[\p{L}]+$/u.test(w) && v.has(w.toLowerCase()) ? w : /^\p{L}+\p{N}{1,3}$/u.test(w) && v.has(w.replace(/\p{N}+$/u, '').toLowerCase()) ? w : '\u0000';
    });
    return t.replace(/\u0000(?:[^\p{L}\p{N}]{0,3}\u0000)*/gu, '[other text]');
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  /* Let the browser draw: two animation frames, or 250 ms at most (a tab in the background gets no frames). */
  function settle() {
    return Promise.race([wait(250), new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); })]);
  }
  /* Wait until every stylesheet has loaded, 2 seconds at most. */
  async function sheetsReady() {
    for (var i = 0; i < 20; i++) {
      if (all('link[rel~="stylesheet"]').every(function (l) { return !!l.sheet; })) return true;
      await wait(100);
    }
    return false;
  }
  async function step(name, fn) {
    stage = name;
    try { await fn(); } catch (e) { check(name, false, 'error: ' + (e && e.message ? e.message : String(e))); }
  }
  function ago(min) { return new Date(NOW - min * 60000).toISOString(); }
  function one(s) { return document.querySelector(s); }
  function all(s) { return Array.prototype.slice.call(document.querySelectorAll(s)); }
  function inside(el, s) { return el ? Array.prototype.slice.call(el.querySelectorAll(s)) : []; }
  function sel(attr, v) { return '[' + attr + '="' + String(v).replace(/["\\]/g, '\\$&') + '"]'; }
  function norm(s) { return String(s === null || s === undefined ? '' : s).replace(/\s+/g, ' ').trim(); }
  /* The text a person can see in an element, as written (no text-transform), hidden parts left out.
     Between two separate boxes (a flex child, an inline-block, a box with margin or padding) it puts a space,
     so "<span>Room</span><span>Working</span>" in a flex row reads "Room Working". No space goes before
     a colon, comma, full stop or closing bracket, or after an opening bracket, so "Name" + ": Working" reads "Name: Working".
     words() reads with those spaces, straight() without them. */
  function readText(el, gaps, skip) {
    if (!el) return '';
    var out = [], memo = new Map();
    (function walk(n) {
      /* A space alone between two words, as in "<span>On</span> <span>Air</span>", still parts them. */
      if (n.nodeType === 3) {
        if (textSeen(n, memo)) out.push(n.nodeValue);
        else if (n.nodeValue && !/\S/.test(n.nodeValue) && n.parentElement && !hiddenBox(n.parentElement, memo)) out.push(' ');
        return;
      }
      if (n.nodeType !== 1 || /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT)$/.test(n.tagName)) return;
      if (n !== el && (hiddenBox(n, memo) || ours(n) || (skip && n.matches(skip)))) return;
      var gap = gaps && n !== el && (n.tagName === 'BR' || apart(n));
      if (gap) out.push(GAP);
      for (var c = n.firstChild; c; c = c.nextSibling) walk(c);
      if (gap) out.push(GAP);
    })(el);
    var text = '';
    out.forEach(function (x, i) {
      if (x !== GAP) { text += x; return; }
      var next = '';
      for (var j = i + 1; j < out.length && !next; j++) if (out[j] !== GAP) next = out[j].replace(/^\s+/, '').charAt(0) || (/^\s/.test(out[j]) ? ' ' : '');
      var prev = text.replace(/\s+$/, '') === text ? text.charAt(text.length - 1) : ' ';
      if (prev === ' ' || next === ' ' || /^[:,.;!?)\]}%]$/.test(next) || /^[(\[{]$/.test(prev)) return;
      text += ' ';
    });
    return norm(text);
  }
  var GAP = { gap: true };
  function words(el) { return readText(el, true); }
  function straight(el) { return readText(el, false); }
  function apart(e) {
    var s = getComputedStyle(e);
    if (s.display === 'contents') return false;
    if (s.display !== 'inline') return true;
    return ['marginLeft', 'marginRight', 'paddingLeft', 'paddingRight'].some(function (k) { return parseFloat(s[k]) > 0; });
  }
  /* A box that hides what is in it: not shown, see-through, clipped to nothing, or squeezed to one pixel or less. */
  function hiddenBox(el, memo) {
    if (memo && memo.has(el)) return memo.get(el);
    var out = false;
    /* display: contents has no box of its own, so it hides nothing: what counts is the box around it. */
    if (getComputedStyle(el).display === 'contents') out = !!el.parentElement && el.parentElement !== document.documentElement && hiddenBox(el.parentElement, memo);
    else if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, contentVisibilityAuto: true })) out = true;
    else {
      var s = getComputedStyle(el);
      if (s.display === 'none' || Number(s.opacity) === 0) out = true;
      else if (/^rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)$/.test(s.clip) || /^inset\((50|100)%\)$/.test(s.clipPath)) out = true;
      else if (s.display !== 'inline' && s.display !== 'contents' && s.overflow !== 'visible') {
        var r = el.getBoundingClientRect();
        if (r.width <= 1 || r.height <= 1) out = true;
      }
      if (!out && el.parentElement && el.parentElement !== document.documentElement) out = hiddenBox(el.parentElement, memo);
    }
    if (memo) memo.set(el, out);
    return out;
  }
  /* A text node a person can see: in a box that is not hidden, with a size, a color that is not clear and a place on the page. */
  function textSeen(n, memo) {
    var el = n.parentElement;
    if (!el || !/\S/.test(n.nodeValue) || hiddenBox(el, memo)) return false;
    var s = getComputedStyle(el);
    if (parseFloat(s.fontSize) <= 0 || s.visibility !== 'visible') return false;
    if (clear(s.color) && !/text/.test(s.backgroundClip || s.webkitBackgroundClip || '')) return false;
    var r = document.createRange();
    r.selectNodeContents(n);
    var b = r.getBoundingClientRect();
    return b.width > 0 && b.height > 0 && b.right + window.scrollX > 0 && b.bottom + window.scrollY > 0;
  }
  function has(el, w) { return words(el).toLowerCase().indexOf(String(w).toLowerCase()) >= 0; }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  /* A value read from the page, written in a result only when it is one of the expected words. */
  function known(v, list) { return v === null || v === undefined ? 'none' : list.indexOf(v) >= 0 ? v : 'another value'; }
  var MARKS = ['working', 'asks', 'done', 'stuck', 'unknown', 'true', 'false'];
  /* Where two lists of names differ, by position and count only. */
  function differ(got, want) {
    var at = [];
    for (var i = 0; i < Math.max(got.length, want.length); i++) if (got[i] !== want[i]) at.push(i + 1);
    return got.length + ' shown, ' + want.length + ' expected' + (at.length ? '; position ' + at.slice(0, 4).join(', ') + ' differs' : '');
  }
  function uniq(list) { return list.filter(function (x, i) { return list.indexOf(x) === i; }); }
  function clear(c) { return !c || c === 'transparent' || /^rgba\([^)]*,\s*0\s*\)$/.test(c); }
  function on(page, piece) { return Array.isArray(page.pieces) && page.pieces.indexOf(piece) >= 0; }
  function abs(u) { try { return new URL(u, document.baseURI).href; } catch (e) { return String(u); } }
  function ours(el) { return el.closest && el.closest('[data-check-results],[data-look-menu],[data-check-probe]'); }
  function notOurs(el) { return !ours(el); }
  function letter(c) { return !!c && /[\p{L}\p{N}]/u.test(c); }
  /* Every place where a phrase stands on its own in a text: not inside a longer word or number.
     Case is ignored unless exact is set. */
  function places(text, p, exact) {
    var t = exact ? norm(text) : norm(text).toLowerCase(), w = exact ? norm(p) : norm(p).toLowerCase(), out = [];
    if (!w) return out;
    for (var i = t.indexOf(w); i >= 0; i = t.indexOf(w, i + 1)) {
      if (letter(w.charAt(0)) && letter(t.charAt(i - 1))) continue;
      if (letter(w.charAt(w.length - 1)) && letter(t.charAt(i + w.length))) continue;
      out.push(i);
    }
    return out;
  }
  function holds(x, p, exact) { return places(typeof x === 'string' ? x : words(x), p, exact).length > 0; }
  function times(x, p, exact) { return places(typeof x === 'string' ? x : words(x), p, exact).length; }
  /* The counts a text gives, like "2 running", in lower case. */
  function countsIn(text, kinds) {
    var re = new RegExp('(?:^|[^\\p{L}\\p{N}])(\\d+) (' + kinds + ')(?![\\p{L}\\p{N}])', 'giu'), out = [], m, t = norm(text);
    while ((m = re.exec(t))) { out.push(m[1] + ' ' + m[2].toLowerCase()); re.lastIndex = m.index + m[0].length; }
    return out;
  }
  function visible(el) {
    if (!el || !el.isConnected) return false;
    /* An element with display: contents is visible when something in it is. */
    if (getComputedStyle(el).display === 'contents') {
      var memo = new Map();
      return Array.prototype.some.call(el.childNodes, function (n) { return n.nodeType === 1 ? visible(n) : n.nodeType === 3 && textSeen(n, memo); });
    }
    if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    for (var e = el; e && e.nodeType === 1; e = e.parentElement) {
      var s = getComputedStyle(e);
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
    }
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }
  /* At least part of it inside the window. */
  function onScreen(el) {
    if (!el) return false;
    var r = el.getBoundingClientRect();
    return r.right > 0 && r.bottom > 0 && r.left < window.innerWidth && r.top < window.innerHeight;
  }
  /* Text a person can see: text in visible elements, in a color that is not clear, outside the checks' own parts. */
  function seenText(root, screen) {
    var out = [], walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (var n = walk.nextNode(); n; n = walk.nextNode()) {
      var el = n.parentElement, t = n.nodeValue.replace(/\s+/g, ' ').trim();
      if (!t || !el || ours(el) || el.closest('script,style') || !visible(el) || clear(getComputedStyle(el).color)) continue;
      if (screen && !onScreen(el)) continue;
      out.push(t);
    }
    return out.join(' ');
  }
  function pseudo(el) {
    return ['::before', '::after'].map(function (x) {
      var c = getComputedStyle(el, x).content;
      return c && c !== 'none' && c !== 'normal' ? x + ' content' : null;
    }).filter(Boolean);
  }
  function painted(el) {
    var s = getComputedStyle(el), tag = el.tagName;
    if (/^(IMG|SVG|CANVAS|VIDEO|PICTURE|OBJECT|EMBED)$/i.test(tag)) return tag.toLowerCase();
    if (!clear(s.backgroundColor)) return 'background ' + s.backgroundColor;
    if (s.backgroundImage && s.backgroundImage !== 'none') return 'background image';
    if (s.boxShadow && s.boxShadow !== 'none') return 'shadow';
    if (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 && !clear(s.outlineColor)) return 'outline';
    var sides = ['Top', 'Right', 'Bottom', 'Left'];
    for (var i = 0; i < 4; i++) {
      if (s['border' + sides[i] + 'Style'] !== 'none' && parseFloat(s['border' + sides[i] + 'Width']) > 0 &&
        !clear(s['border' + sides[i] + 'Color'])) return 'border';
    }
    return null;
  }
  /* Every picture address the page uses: img, video, srcset, svg image, CSS backgrounds and generated content. */
  function pictures(root) {
    var out = [];
    var add = function (u, el) { if (u) out.push({ url: abs(u), el: el }); };
    Array.prototype.slice.call(root.querySelectorAll('*')).forEach(function (el) {
      if (ours(el)) return;
      if (el.tagName === 'IMG' || el.tagName === 'VIDEO' || el.tagName === 'SOURCE' || el.tagName === 'AUDIO') add(el.getAttribute('src'), el);
      if (el.tagName === 'VIDEO') add(el.getAttribute('poster'), el);
      if (el.getAttribute('srcset')) el.getAttribute('srcset').split(',').forEach(function (x) { add(x.trim().split(/\s+/)[0], el); });
      if (el.tagName && el.tagName.toLowerCase() === 'image') add(el.getAttribute('href') || el.getAttribute('xlink:href'), el);
      [null, '::before', '::after'].forEach(function (pseudo) {
        var s = getComputedStyle(el, pseudo);
        [s.backgroundImage, s.content, s.listStyleImage, s.borderImageSource].forEach(function (v) {
          (String(v || '').match(/url\(([^)]*)\)/g) || []).forEach(function (m) { add(m.slice(4, -1).replace(/^["']|["']$/g, ''), el); });
        });
      });
    });
    return out;
  }
  function generated() {
    return all('html, body, body *').map(function (el) {
      return ['::before', '::after'].map(function (x) { return getComputedStyle(el, x).content; }).join(' ');
    }).join(' ');
  }
  /* Style rules the page wrote itself, in <style> elements or from code. Files of the build are left out. */
  function sheetTexts() {
    var out = [], list = Array.prototype.slice.call(document.styleSheets || []).concat(Array.prototype.slice.call(document.adoptedStyleSheets || []));
    list.forEach(function (sh) {
      if (sh.href) return;
      try { out.push(Array.prototype.map.call(sh.cssRules, function (r) { return r.cssText; }).join(' ')); } catch (e) { /* not readable */ }
    });
    return out;
  }
  /* Every word in the page as written: text, comments, every attribute value, generated content, style rules and the title.
     Not the serialized HTML, where & becomes &amp;. */
  function pageWords() {
    var out = [document.title, generated()].concat(sheetTexts());
    all('html, html *').forEach(function (el) {
      if (ours(el)) return;
      for (var i = 0; i < el.attributes.length; i++) out.push(el.attributes[i].value);
    });
    var walk = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_COMMENT);
    for (var n = walk.nextNode(); n; n = walk.nextNode()) { if (n.parentElement && ours(n.parentElement)) continue; out.push(n.nodeValue); }
    return out.join(' \n ');
  }
  /* The color a CSS value gives, as the browser writes it, for example rgb(255, 216, 74). */
  function colorOf(value) {
    var e = document.createElement('span');
    e.style.color = value;
    document.body.appendChild(e);
    var c = getComputedStyle(e).color;
    e.remove();
    return c;
  }
  function watchLoads() {
    if (!window.PerformanceObserver) return;
    try {
      new PerformanceObserver(function (l) { l.getEntries().forEach(function (e) { seen.push(e.name); }); })
        .observe({ type: 'resource', buffered: true });
    } catch (e) { /* an older browser: the final list below still runs */ }
  }
  /* How many entries this browser had saved for the page, or -1 when storage cannot be read. */
  function storedCount() {
    var n = 0;
    try { n += window.localStorage.length; } catch (e) { return -1; }
    try { n += window.sessionStorage.length; } catch (e) { /* closed */ }
    return n;
  }
  /* Every moment a clip in the page is not muted: on every media event, and every 50 ms. */
  function watchClips() {
    var bad = [];
    function look(v) { if (v && v.tagName === 'VIDEO' && v.isConnected && !ours(v) && !v.muted) bad.push(stage || 'the start'); }
    ['volumechange', 'play', 'playing', 'loadeddata', 'timeupdate'].forEach(function (ev) {
      document.addEventListener(ev, function (e) { look(e.target); }, true);
    });
    setInterval(function () { Array.prototype.forEach.call(document.getElementsByTagName('video'), look); }, 50);
    return { count: function () { return bad.length; }, since: function (n) { return uniq(bad.slice(n)); } };
  }
  function homeDir() { var h = location.href.split('#')[0].split('?')[0]; return h.slice(0, h.lastIndexOf('/') + 1); }
  /* Load one of the person's files in a blank frame of our own, with its own CC, and record what it gives.
     The page's own CC is never touched, so a page may freeze it. */
  var TECH = 'rgb rgba px true false null none auto ms';
  function readHub(src, key) {
    return new Promise(function (done) {
      var f = document.createElement('iframe'), calls = [], over = false;
      f.setAttribute('data-check-probe', '');
      f.setAttribute('aria-hidden', 'true');
      f.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden';
      function end(ok) { if (over) return; over = true; f.remove(); done({ skip: false, ok: ok, calls: calls }); }
      (document.body || document.documentElement).appendChild(f);
      var w = f.contentWindow, d = f.contentDocument;
      if (!w || !d) { end(false); return; }
      w.CC = {};
      ['settings', 'onair', 'looks', 'agents', 'thread'].forEach(function (k) {
        w.CC[k] = k === key ? function (v) { calls.push(JSON.parse(JSON.stringify(v === undefined ? null : v))); } : function () {};
      });
      var s = d.createElement('script');
      s.onload = function () { end(true); };
      s.onerror = function () { end(false); };
      setTimeout(function () { end(false); }, 2000);
      s.src = new URL(src, homeDir()).href + '?t=' + Date.now();
      (d.head || d.documentElement).appendChild(s);
    });
  }
  /* Read the board with a reader of our own. */
  function readBoard(sample) {
    if (!window.CCReader || !window.CCReader.start) return Promise.resolve(null);
    return new Promise(function (done) {
      var r = null, over = false, t = setTimeout(function () { if (r) r.stop(); finish(null); }, 12000);
      function finish(v) { if (over) return; over = true; done(v); }
      r = window.CCReader.start({ source: sample ? 'sample' : 'board', refresh: 60, onproblem: function () {},
        onfeed: function (f) { clearTimeout(t); setTimeout(function () { if (r) r.stop(); }, 0); finish(f); } });
    });
  }
  /* Pixels of a canvas: blank or not, and a short sum to compare two drawings.
     A canvas that shows a picture from disk cannot be read; it is not blank. */
  function pixels(c) {
    if (!c || !c.width || !c.height) return { blank: true, sum: '0' };
    var g = null;
    try { g = c.getContext('2d'); } catch (e) { g = null; }
    if (!g) return { unknown: true };
    try {
      var d = g.getImageData(0, 0, c.width, c.height).data, h = 2166136261, first = 0, diff = false;
      for (var i = 0; i < d.length; i += 4) {
        var v = ((d[i] << 24) | (d[i + 1] << 16) | (d[i + 2] << 8) | d[i + 3]) >>> 0;
        if (i === 0) first = v; else if (v !== first) diff = true;
        h = Math.imul(h ^ v, 16777619) >>> 0;
      }
      return { blank: !diff, sum: String(h) };
    } catch (e) { return { tainted: true }; }
  }

  /* ---------- what CONTRACT.md says a page shows, worked out by the checks ---------- */
  function stateOf(s) { return WORD[s] ? s : 'unknown'; }
  function toolOf(v) { return typeof v === 'string' && v.trim() ? v.trim() : null; }
  function ageOf(t, o) {
    if (t && typeof t.seen_at === 'string' && !isNaN(Date.parse(t.seen_at))) return Math.max(0, (o.now - Date.parse(t.seen_at)) / 1000);
    if (t && typeof t.seen_sec === 'number' && isFinite(t.seen_sec)) return t.seen_sec;
    return null;
  }
  function ageWords(a) {
    if (a === null) return 'age not known';
    if (a < 60) return 'just now';
    if (a < 3600) return Math.floor(a / 60) + ' min ago';
    return Math.floor(a / 3600) + ' h ago';
  }
  function staleOf(t, o) { var a = ageOf(t, o); return a === null || a > o.stale_min * 60; }
  function projectState(ts) {
    var s = ts.map(function (t) { return stateOf(t.state); });
    if (s.indexOf('asks') >= 0) return 'asks';
    if (s.indexOf('stuck') >= 0) return 'stuck';
    if (s.indexOf('working') >= 0) return 'working';
    if (s.length && s.every(function (x) { return x === 'done'; })) return 'done';
    return 'unknown';
  }
  function projectStale(ts, o) {
    var known = ts.map(function (t) { return ageOf(t, o); }).filter(function (a) { return a !== null; });
    return !known.length || Math.min.apply(null, known) > o.stale_min * 60;
  }
  function helperWords(list) {
    if (!Array.isArray(list)) return 'helpers not known';
    var n = list.filter(function (h) { return h && h.state === 'working'; }).length;
    return n === 1 ? '1 helper working' : n + ' helpers working';
  }
  function projectHelpers(ts) {
    if (!ts.length || ts.some(function (t) { return !Array.isArray(t.helpers); })) return null;
    return [].concat.apply([], ts.map(function (t) { return t.helpers; }));
  }
  function groupBy(threads) {
    var order = [], by = new Map();
    threads.forEach(function (t) { if (!by.has(t.project)) { by.set(t.project, []); order.push(t.project); } by.get(t.project).push(t); });
    return { order: order, by: by };
  }
  /* The entries of an on-air file that count: a project and a name that are not blank, the first entry of each name. */
  function released(onair) {
    if (!onair || typeof onair !== 'object' || !Array.isArray(onair.projects)) return [];
    var names = [], out = [];
    onair.projects.forEach(function (x) {
      if (!x || typeof x !== 'object' || typeof x.project !== 'string' || !x.project.trim() || typeof x.name !== 'string' || !x.name.trim()) return;
      if (names.indexOf(x.name) >= 0) return;
      names.push(x.name);
      out.push(x);
    });
    return out;
  }
  /* An on-air picture path that counts, the rule of CONTRACT.md: checked as written, then the address it makes
     must still sit in that folder. One of the three folders, then a plain file name: a letter or digit first, then
     letters, digits, dots, dashes and underscores, at most 80 in all, with a picture or clip ending, no "..". */
  var AIRPIC = /^(pictures|sample\/pictures|board\/pictures)\/([A-Za-z0-9][A-Za-z0-9._-]{0,79})$/;
  var AIREND = /\.(png|jpe?g|gif|webp|svg|webm|mp4)$/i;
  function airPicture(v) {
    var m = typeof v === 'string' ? AIRPIC.exec(v) : null;
    if (!m || !AIREND.test(m[2]) || v.indexOf('..') >= 0) return null;
    try { if (new URL(v, homeDir()).href !== new URL(m[1] + '/', homeDir()).href + m[2]) return null; } catch (e) { return null; }
    return v;
  }
  /* Threads and helpers as agents. A helper's report is its thread's. */
  function agentsOf(feed, o) {
    var out = [];
    feed.threads.forEach(function (t, i) {
      var old = staleOf(t, o);
      out.push({ project: t.project, thread: i, label: t.title || 'title not known', tool: toolOf(t.tool), state: stateOf(t.state),
        areas: Array.isArray(t.areas) ? t.areas : null, stale: old });
      (Array.isArray(t.helpers) ? t.helpers : []).forEach(function (h) {
        out.push({ project: t.project, thread: i, label: h.job || 'job not known', tool: toolOf(h.tool), state: stateOf(h.state),
          areas: Array.isArray(h.areas) ? h.areas : null, stale: old });
      });
    });
    return out;
  }
  function active(a) { return a.state === 'working' || a.state === 'asks' || a.state === 'stuck'; }
  /* One warning per project and area (trimmed, lower case) that agents of two or more threads list. Each agent once. */
  function collisions(agents) {
    var byProject = new Map(), out = [];
    agents.filter(active).forEach(function (a) {
      if (!Array.isArray(a.areas)) return;
      var mine = [];
      a.areas.forEach(function (ar) {
        var n = typeof ar === 'string' ? ar.trim().toLowerCase() : '';
        if (!n || mine.indexOf(n) >= 0) return;
        mine.push(n);
        if (!byProject.has(a.project)) byProject.set(a.project, new Map());
        var m = byProject.get(a.project);
        if (!m.has(n)) m.set(n, []);
        m.get(n).push(a);
      });
    });
    byProject.forEach(function (m, project) {
      m.forEach(function (list, area) {
        if (uniq(list.map(function (a) { return a.thread; })).length >= 2) out.push({ project: project, area: area, agents: list });
      });
    });
    return out;
  }
  function who(a) { return a.project + ' / ' + a.label + ' (' + (a.tool || 'tool not known') + ')'; }

  /* ---------- privacy ---------- */
  /* Planted words are written zqpriv-<field>-<id>, so a result can name the field without the word. */
  var FIELDS = { id: 'thread id', project: 'board project name', title: 'title', tool: 'tool', model: 'model', said: 'said', doing: 'doing',
    area: 'areas', next: 'next', question: 'question', option: 'question option', hid: 'helper id', job: 'helper job', htool: 'helper tool',
    hdoing: 'helper doing', hmodel: 'helper model', harea: 'helper areas', make: 'result id', label: 'result label', picture: 'result picture' };
  function privFields(text) {
    var out = [];
    (String(text).toLowerCase().match(/zqpriv-[a-z]+/g) || []).forEach(function (m) {
      var f = FIELDS[m.slice(PRIV.length + 1)] || 'a board word';
      if (out.indexOf(f) < 0) out.push(f);
    });
    return out;
  }
  function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  /* A detail with every private word replaced: planted words by their field, board words read as loaded by [private]. */
  function redact(text) {
    var t = String(text || '').replace(/zqpriv[-a-z0-9_]*/gi, function (m) { return '[private ' + (privFields(m)[0] || 'word') + ']'; });
    hidden.forEach(function (w) {
      w = norm(w);
      if (w.length < 2) return;
      var edgeA = letter(w.charAt(0)) ? '(^|[^\\p{L}\\p{N}])' : '()', edgeB = letter(w.charAt(w.length - 1)) ? '(?![\\p{L}\\p{N}])' : '';
      t = t.replace(new RegExp(edgeA + escapeRe(w) + edgeB, 'giu'), '$1[private]');
    });
    return t;
  }
  /* Attributes that belong to the build (its classes, files, layout) and not to what it shows. Only long board words are looked for there. */
  var BUILD_ATTRS = /^(class|id|style|rel|type|charset|lang|dir|http-equiv|content|name|media|sizes|crossorigin|integrity|referrerpolicy|role|tabindex|width|height|viewbox|xmlns|sandbox|loading|decoding|preload|data-look|data-kind|data-state|data-stale|data-ping|data-overlay|aria-hidden|hidden|loop|muted|autoplay|playsinline|controls|disabled)$/i;
  function snapshot() {
    var got = { shown: [], text: [], attrs: [], comments: [], styles: [] };
    if (document.body) got.shown.push(document.body.innerText || '');
    var parts = [], walk = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_COMMENT);
    for (var n = walk.nextNode(); n; n = walk.nextNode()) {
      var pe = n.parentElement;
      if (pe && (ours(pe) || pe.closest('script,style'))) continue;
      if (n.nodeType === 8) got.comments.push(n.nodeValue); else parts.push(n.nodeValue);
    }
    got.text.push(parts.join(''));
    got.text.push(document.title);
    all('html, html *').forEach(function (el) {
      if (ours(el)) return;
      var tag = el.tagName.toLowerCase();
      for (var i = 0; i < el.attributes.length; i++) {
        var a = el.attributes[i];
        var build = BUILD_ATTRS.test(a.name) || tag === 'iframe' || (/^(script|link)$/.test(tag) && /^(src|href)$/i.test(a.name));
        got.attrs.push({ name: a.name, value: a.value, build: build });
      }
      ['::before', '::after'].forEach(function (x) {
        var c = getComputedStyle(el, x).content;
        if (c && c !== 'none' && c !== 'normal') got.styles.push({ value: c, made: true });
      });
    });
    sheetTexts().forEach(function (t) { got.styles.push({ value: t, made: false }); });
    return got;
  }
  /* What a person sees now: the whole page, and each row with its on-air name. */
  function seenNow() {
    return { page: document.body ? words(document.body) : '', rows: rowsNow().map(function (r) { return { name: r.getAttribute('data-project'), text: words(r) }; }) };
  }
  /* Words left once everything a release allows is taken out: the on-air names and title, the state words, stale,
     Sample, the helpers words and the project count. What is left came from somewhere else. */
  var FIXED = ['Working', 'Needs you', 'Done', 'Stuck', 'Not known', 'stale', 'Sample', 'helpers not known'];
  function leftOver(text, allow) {
    /* Every allowed phrase and count marks the letters it covers, only where it stands as whole words:
       the name "Work" does not cover the "work" in "1 helper working". Letters no phrase covers are left over. */
    var t = norm(text).toLowerCase(), cov = new Uint8Array(t.length);
    var mark = function (at, n) { for (var i = at; i < at + n; i++) cov[i] = 1; };
    allow.concat(FIXED).map(function (x) { return norm(x).toLowerCase(); }).filter(Boolean)
      .forEach(function (p) { places(t, p, true).forEach(function (at) { mark(at, p.length); }); });
    var re = /\d+ (helpers? working|projects?)/gu, m;
    while ((m = re.exec(t))) if (!letter(t.charAt(m.index - 1)) && !letter(t.charAt(m.index + m[0].length))) mark(m.index, m[0].length);
    var out = [], cur = '';
    for (var i = 0; i <= t.length; i++) {
      if (i < t.length && !cov[i] && letter(t.charAt(i))) cur += t.charAt(i);
      else if (cur) { out.push(cur); cur = ''; }
    }
    return out;
  }
  /* The rows and the page against one release: a row may hold only its own on-air name, the state words, stale and the helpers words;
     the page also the title, the count, Sample and the lines. */
  function extraWords(seen, onair) {
    var rel = released(onair), names = rel.map(function (x) { return x.name; });
    var title = onair && typeof onair.title === 'string' ? [onair.title] : [];
    var out = { page: leftOver(seen.page, names.concat(title)).length, rows: [] };
    seen.rows.forEach(function (r, i) {
      var n = leftOver(r.text, names.indexOf(r.name) >= 0 ? [r.name] : []).length;
      if (n) out.rows.push(i + 1);
    });
    return out;
  }
  function extraText(label, onair) {
    var x = extraWords(seenNow(), onair);
    check(label + ': no text but what the release allows', !x.page && !x.rows.length,
      x.page + ' word(s) on the page' + (x.rows.length ? ', and on row ' + x.rows.join(', ') : ''));
  }
  function watchEarly() {
    var got = { shown: [], text: [], attrs: [], comments: [], styles: [], seen: [] }, have = new Set();
    function grab() {
      var s;
      try { s = snapshot(); s.seen = [seenNow()]; } catch (e) { return; }
      Object.keys(got).forEach(function (k) {
        s[k].forEach(function (x) { var id = k + '|' + JSON.stringify(x); if (!have.has(id)) { have.add(id); got[k].push(x); } });
      });
    }
    grab();
    var mo = window.MutationObserver ? new MutationObserver(grab) : null;
    if (mo) mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    var poll = setInterval(grab, 100);
    return { stop: function () { grab(); if (mo) mo.disconnect(); clearInterval(poll); return got; } };
  }
  /* Board words the person did not type into onair.js, found in what the overlay put in the page, by field.
     The page as written in overlay.html (base) is not a leak: a word counts only where it shows up more often than there. */
  function boardLeaks(got, secrets, typed, pics, base) {
    var fixed = ['Working', 'Needs you', 'Done', 'Stuck', 'Not known', 'stale', 'Sample', 'helpers not known'];
    var allow = typed.concat(fixed).map(function (x) { return norm(x).toLowerCase(); }).filter(Boolean)
      .sort(function (a, b) { return b.length - a.length; });
    var paths = pics.map(function (p) { return p.toLowerCase(); });
    /* Counts, also where the page text is joined with no space between elements, as in "Work1 helper workingWorking".
       At most 3 digits after something that is not a digit, so a long number stuck to a count is not taken away. */
    var COUNTS = /(^|[^\p{N}])\d{1,3} (helpers? working|projects?)/gu, HAS_COUNT = /(^|[^\p{N}])\d{1,3} (helpers? working|projects?)/u;
    /* Typed text that holds a count, as in the title "Q1 Project Update", is taken out whole before the counts,
       so the count does not cut it apart and leave "update" behind. */
    var counted = allow.filter(function (p) { return HAS_COUNT.test(p); });
    function clean(v) {
      var t = norm(v).toLowerCase();
      paths.forEach(function (p) { t = t.split(p).join(' \u0000 '); });
      counted.forEach(function (p) { t = t.split(p).join(' \u0000 '); });
      t = t.replace(COUNTS, '$1\u0000');
      allow.forEach(function (p) { t = t.split(p).join(' \u0000 '); });
      return t;
    }
    function squeeze(s) { return s.replace(/\s+/g, ''); }
    function found(v, w) {
      var c = clean(v), n = places(c, w).length;
      var typedIn = allow.concat(paths).some(function (p) { return p.indexOf(w) >= 0; });
      /* The text as written, with only the counts taken out: a board project named Project is no leak in "1 project". */
      if (!typedIn) n = Math.max(n, places(norm(v).toLowerCase().replace(COUNTS, '$1 | '), w).length);
      if (squeeze(w).length >= 6) n = Math.max(n, squeeze(c).split(squeeze(w)).length - 1);
      return n;
    }
    base = base || { shown: [], text: [], attrs: [], comments: [], styles: [] };
    function most(list, w, pick) { return list.reduce(function (m, x) { return Math.max(m, found(pick ? pick(x) : x, w)); }, 0); }
    var out = { text: [], attrs: [], comments: [], styles: [], board: false };
    secrets.forEach(function (s) {
      var w = norm(s.value).toLowerCase();
      if (w.length < 2 || (!/\p{L}/u.test(w) && !/^\d{4,}$/.test(w))) return;
      var bt = most(base.shown.concat(base.text), w);
      if (got.shown.concat(got.text).some(function (v) { return found(v, w) > bt; })) out.text.push(s.field);
      got.attrs.forEach(function (a) {
        if (a.build && w.length < 8) return;
        var b = most(base.attrs.filter(function (x) { return x.name === a.name; }), w, function (x) { return x.value; });
        if (found(a.value, w) > b) out.attrs.push(s.field + ' in ' + a.name);
      });
      var bc = most(base.comments, w);
      if (w.length >= 6 && got.comments.some(function (v) { return found(v, w) > bc; })) out.comments.push(s.field);
      var bs = most(base.styles, w, function (x) { return x.value; });
      if (got.styles.some(function (x) { return (x.made || w.length >= 8) && found(x.value, w) > bs; })) out.styles.push(s.field);
    });
    var clip = function (v) { var t = String(v).toLowerCase(); paths.forEach(function (p) { t = t.split(p).join(' '); }); return t.split('board/').length - 1; };
    var all0 = function (g) { return g.shown.concat(g.text, g.comments, g.attrs.map(function (a) { return a.value; }), g.styles.map(function (x) { return x.value; })); };
    var bb = all0(base).reduce(function (m, v) { return Math.max(m, clip(v)); }, 0);
    out.board = all0(got).some(function (v) { return clip(v) > bb; });
    return out;
  }
  function boardSecrets(feed) {
    var out = [];
    function add(field, v) { if (typeof v === 'string' && v.trim()) out.push({ field: field, value: v }); }
    (feed && feed.threads || []).forEach(function (t, i) {
      var n = ' of thread ' + (i + 1);
      add('thread id' + n, t.id); add('board project name' + n, t.project); add('title' + n, t.title); add('tool' + n, t.tool);
      add('model' + n, t.model); add('said' + n, t.said); add('doing' + n, t.doing);
      (t.areas || []).forEach(function (a) { add('areas' + n, a); });
      (t.next || []).forEach(function (x) { add('next' + n, x); });
      if (t.question) { add('question' + n, t.question.text); (t.question.options || []).forEach(function (o) { add('question option' + n, o); }); }
      (t.helpers || []).forEach(function (h) {
        add('helper id' + n, h.id); add('helper job' + n, h.job); add('helper tool' + n, h.tool); add('helper doing' + n, h.doing);
        add('helper model' + n, h.model); (h.areas || []).forEach(function (a) { add('helper areas' + n, a); });
      });
      (t.makes || []).forEach(function (m) {
        add('result id' + n, m.id); add('result label' + n, m.label); add('result picture' + n, m.src);
        if (typeof m.src === 'string') { var f = m.src.split('/').pop(); add('result file name' + n, f); add('result file name' + n, f.replace(/\.[^.]+$/, '')); }
        num('result at_min' + n, m.at_min);
      });
      add('report time' + n, t.seen_at);
      num('since_min' + n, t.since_min);
      if (t.question) num('question since_min' + n, t.question.since_min);
    });
    return out;
    /* A number counts as a planted word when it has 4 digits or more, so a small real count is never taken for one. */
    function num(field, v) { if (typeof v === 'number' && isFinite(v) && String(Math.abs(Math.round(v))).length >= 4) out.push({ field: field, value: String(Math.abs(Math.round(v))) }); }
  }
  /* Watch every change to the overlay while the checks draw: a planted word that shows up even for a moment is caught. */
  function watchPriv() {
    var hits = [], mo = null;
    function nodeAll(n) {
      if (n.nodeType !== 1) return n.nodeValue || '';
      var out = [n.textContent || ''];
      [n].concat(Array.prototype.slice.call(n.querySelectorAll('*'))).forEach(function (el) {
        for (var i = 0; i < el.attributes.length; i++) out.push(el.attributes[i].value);
      });
      return out.join(' ');
    }
    function look(list) {
      list.forEach(function (m) {
        if (m.target && m.target.nodeType === 1 && ours(m.target)) return;
        var v = [];
        if (m.type === 'characterData') v.push(m.target.nodeValue);
        else if (m.type === 'attributes') v.push(m.target.getAttribute(m.attributeName));
        else Array.prototype.forEach.call(m.addedNodes, function (n) { v.push(nodeAll(n)); });
        var f = privFields(v.join(' '));
        if (f.length) hits.push(stage + ' (' + f.join(', ') + ')');
      });
    }
    if (window.MutationObserver) {
      mo = new MutationObserver(look);
      mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    }
    return function () { if (!mo) return []; look(mo.takeRecords()); mo.disconnect(); return uniq(hits); };
  }

  /* ---------- fixtures ---------- */
  function popoutFeed() {
    return { sample: false, events: [], threads: [
      { id: 'a1', project: 'Alpha Room', title: 'Light test', tool: 'Tool A', model: 'Model A', state: 'working', said: 'Order A', doing: 'Doing A',
        seen_at: ago(1), since_min: 3, question: null, areas: ['Art/Hero'], next: ['Next A1', 'Next A2', 'Next A3'],
        helpers: [{ id: 'h1', job: 'Art', tool: 'Tool B', state: 'working', doing: 'Art work', areas: [' art/hero '] },
          { id: 'h2', job: 'Map', state: 'done', doing: null },
          { id: 'h3', job: 'Alpha asks', tool: 'Tool H', state: 'asks', doing: null, areas: [] },
          { id: 'h4', job: 'Alpha stuck', tool: 'Tool H', state: 'stuck', doing: null, areas: [] }],
        makes: [{ id: 'm0', kind: 'picture', src: PIC2, label: 'Label Old', at_min: -5 }, { id: 'm1', kind: 'picture', src: PIC, label: 'Label A', at_min: -1 }] },
      { id: 'a2', project: 'Alpha Room', title: 'Hero art', tool: 'Tool D', state: 'working', seen_at: ago(1), helpers: [], question: null,
        makes: [{ id: 'm2', kind: 'picture', src: PIC2, label: null, at_min: -2 }], areas: ['art/hero '], next: ['Next A2a'] },
      { id: 'b1', project: 'Bravo Room', title: 'Sound pick', tool: 'Tool B', state: 'asks', seen_at: ago(2), helpers: [], areas: ['sound/menu'], next: [],
        question: { text: 'Question B', options: ['One', 'Two'], since_min: 1 }, makes: [] },
      { id: 'b2', project: 'Bravo Room', title: 'Second thread', state: 'done', seen_at: ago(2), helpers: [], question: null, makes: [], areas: ['sound/menu'] },
      { id: 'c1', project: 'Charlie Room', title: 'Old report', tool: 'Tool A', state: 'working', seen_at: ago(30), helpers: null, question: null, makes: [] },
      { id: 'd1', project: 'Delta Room', title: 'Quiet one', state: null, seen_at: null, helpers: null, question: null, makes: null },
      { id: 'e2', project: 'Echo Room', title: 'Not reported', state: 'unknown', seen_at: ago(1), helpers: [], question: null, makes: [] },
      { id: 'e3', project: 'Echo Room', title: 'Finished', state: 'done', seen_at: ago(1), helpers: [], question: null, makes: [] },
      { id: 'f1', project: 'Foxtrot Room', title: 'All done', state: 'done', seen_at: ago(1), helpers: [], question: null, makes: [] },
      { id: 'g1', project: 'Golf Room', title: 'Stuck one', tool: 'Tool C', state: 'stuck', seen_at: ago(1), question: null, makes: [],
        helpers: [{ id: 'gh1', job: 'Golf helper', tool: 'Tool C', state: 'working', doing: null, areas: ['golf/area'] }],
        areas: ['golf/area'], next: ['Next G1', 'Next G2'] },
      { id: 'hr1', project: 'Hotel Room', title: 'Map pass', tool: 'Tool E', state: 'working', seen_at: ago(1), helpers: [], areas: [], question: null, makes: [],
        next: ['Hotel step one', 'Hotel step two', 'Hotel step three', 'Hotel step four', 'Hotel step five'] },
      { id: 'hr2', project: 'Hotel Room', title: 'Old helper run', state: 'unknown', seen_at: ago(40), helpers: [], question: null, makes: [] },
      { id: 'x1', project: '<img src="x" data-cc-xss="1">', title: '<i data-cc-xss="2">t</i>', state: 'asks', seen_at: ago(1), helpers: [], areas: ['art/hero'],
        question: { text: '<b data-cc-xss="3">q</b>', options: [] }, makes: [] },
      { id: 'i1', project: 'India Room', title: 'Early pass', tool: 'Tool Z', state: 'done', seen_at: ago(25), question: null, makes: [], areas: [],
        helpers: [{ id: 'ih1', job: 'Zed', tool: 'Tool Z', state: 'done', doing: null, areas: [] }] },
      { id: 'i2', project: 'India Room', title: 'Late pass', tool: 'Tool I', state: 'working', seen_at: ago(3), helpers: [], question: null, makes: [],
        areas: ['india/map'], next: null }
    ] };
  }
  var POPOUT_EXPECT = {
    'Alpha Room': ['working', 'false'], 'Bravo Room': ['asks', 'false'], 'Charlie Room': ['working', 'true'],
    'Delta Room': ['unknown', 'true'], 'Echo Room': ['unknown', 'false'], 'Foxtrot Room': ['done', 'false'],
    'Golf Room': ['stuck', 'false'], 'Hotel Room': ['working', 'false'], '<img src="x" data-cc-xss="1">': ['asks', 'false'],
    'India Room': ['working', 'false']
  };
  /* A feed for the same-area warnings: helpers, asks and stuck as the only overlap, one area in two projects,
     inactive agents, null and empty areas, missing names and tools, and names that hold the joining character. */
  function areaFeed() {
    function T(id, project, title, tool, st, areas, more) {
      var t = { id: id, project: project, title: title, tool: tool, state: st, seen_at: ago(1), helpers: [], question: null, makes: [], next: [], areas: areas };
      for (var k in more || {}) t[k] = more[k];
      return t;
    }
    return { sample: false, events: [], threads: [
      T('k1', 'Kilo Room', 'Kilo main', 'Tool K', 'working', ['Shared/Area', ' shared/area '],
        { helpers: [{ id: 'kh1', job: 'Kilo helper', tool: 'Tool H', state: 'stuck', areas: ['helper/only'] }] }),
      T('k2', 'Kilo Room', 'Kilo second', 'Tool K', 'asks', ['shared/area'], { question: { text: 'Kilo question', options: [] } }),
      T('k3', 'Kilo Room', 'Kilo third', null, 'working', ['solo/area'],
        { helpers: [{ id: 'kh2', job: 'Kilo help two', tool: 'Tool K', state: 'asks', areas: ['HELPER/only'] }] }),
      T('k4', 'Kilo Room', 'Kilo done', 'Tool K', 'done', ['solo/area']),
      T('k5', 'Kilo Room', 'Kilo unknown', 'Tool K', 'unknown', ['solo/area']),
      T('l1', 'Lima Room', 'Lima one', 'Tool L', 'stuck', ['shared/area'],
        { helpers: [{ id: 'lh1', job: null, tool: null, state: 'working', areas: ['lima/helper'] }] }),
      T('l2', 'Lima Room', 'Lima two', 'Tool L', 'working', ['Shared/Area']),
      T('l3', 'Lima Room', 'Lima three', 'Tool L', 'working', null),
      T('l4', 'Lima Room', 'Lima four', 'Tool L', 'working', []),
      T('l5', 'Lima Room', null, 'Tool L', 'working', ['lima/helper'], { helpers: [{ id: 'lh2', job: 'Lima quiet', tool: 'Tool L', state: 'working' }] }),
      T('m1', 'Mike Room', 'Mike one', 'Tool M', 'working', ['mike/area'],
        { helpers: [{ id: 'mh1', job: 'Mike helper', tool: 'Tool M', state: 'working', areas: ['mike/area'] }] }),
      T('m2', 'Mike Room', 'Mike two', 'Tool M', 'done', ['mike/area'], { helpers: [{ id: 'mh2', job: 'Mike done helper', tool: 'Tool M', state: 'done' }] }),
      T('n1', 'Nov\u0001x', 'Nov one', 'Tool N', 'working', ['y']),
      T('n2', 'Nov', 'Nov two', 'Tool N', 'working', ['x\u0001y'])
    ] };
  }
  function poseFeed(st) {
    return { sample: false, events: [], threads: [{ id: 'pz1', project: 'Pose Room', title: 'Pose', tool: 'Tool P', state: st, seen_at: ago(1), helpers: [],
      question: st === 'asks' ? { text: 'Pose question', options: [] } : null, makes: [], areas: [], next: [] }] };
  }
  /* Overlay feed: every board text carries the private marker, so none of it may reach the page. */
  function P(field, id) { return PRIV + '-' + field + '-' + id; }
  var BOARD = { Alpha: P('project', 'Alpha'), Bravo: P('project', 'Bravo'), Charlie: P('project', 'Charlie'), Delta: P('project', 'Delta') };
  function airThread(id, project, state, more) {
    var t = { id: P('id', id), project: project, title: P('title', id), tool: P('tool', id), model: P('model', id), state: state,
      said: P('said', id), doing: P('doing', id), seen_at: ago(1), since_min: 581273, question: null, helpers: [],
      areas: [P('area', id)], next: [P('next', id), '581274'],
      makes: [{ id: P('make', id), kind: 'picture', src: 'sample/pictures/' + P('picture', id) + '.svg', label: P('label', id), at_min: -46219 }] };
    for (var k in more) t[k] = more[k];
    return t;
  }
  function airFeed(s) {
    s = s || {};
    var two = s.two || 'asks';
    return { sample: false, events: [], threads: [
      airThread('oa1', BOARD.Alpha, s.one || 'working', { helpers: [
        { id: P('hid', 'oh1'), job: P('job', 'oh1'), tool: P('htool', 'oh1'), state: 'working', doing: P('hdoing', 'oh1'), model: P('hmodel', 'oh1'), areas: [P('harea', 'oh1')] },
        { id: P('hid', 'oh2'), job: P('job', 'oh2'), state: 'done', doing: null, model: P('hmodel', 'oh2') }] }),
      airThread('ob1', BOARD.Bravo, two, { question: two === 'asks' ? { text: P('question', 'ob1'), options: [P('option', 'ob1')], since_min: 734105 } : null }),
      airThread('ob2', BOARD.Bravo, 'done', { helpers: null }),
      airThread('oc1', BOARD.Charlie, s.three || 'working', { seen_at: ago(30), helpers: null }),
      airThread('od1', BOARD.Delta, 'stuck', {})
    ] };
  }
  function air(names) {
    var map = { one: { project: BOARD.Alpha, name: 'On Air One', picture: PIC },
      two: { project: BOARD.Bravo, name: 'On Air Two', picture: null },
      three: { project: BOARD.Charlie, name: 'On Air Three', picture: null },
      four: { project: 'Missing Room', name: 'On Air Four', picture: null } };
    return { title: 'Check board', projects: (names || ['one', 'two', 'three', 'four']).map(function (n) {
      return typeof n === 'string' ? map[n] : n;
    }) };
  }
  var EMPTY = { title: null, projects: [] };

  /* ---------- checks for both pages ---------- */
  async function common(page) {
    await step('page object', function () {
      check('page object: CCPage.kind is popout or overlay', page.kind === 'popout' || page.kind === 'overlay', 'kind is ' + page.kind);
      check('page object: CCPage.show and CCPage.setLook are functions', typeof page.show === 'function' && typeof page.setLook === 'function');
      check('page object: CCPage.looks is a list', Array.isArray(page.looks) && page.looks.length >= 1);
      check('page object: CCPage.pieces is a list', Array.isArray(page.pieces), String(page.pieces));
    });
    await step('content policy', function () {
      var first = document.head && document.head.firstElementChild;
      var m = one('meta[http-equiv="Content-Security-Policy"]');
      check('content policy: the exact line from CONTRACT.md', m && m.getAttribute('content') === POLICY, m ? 'a different line' : 'missing');
      check('content policy: it is the first thing in <head>', !!m && first === m, first ? 'another element comes first' : 'empty head');
      check('content policy: only one policy line', all('meta[http-equiv="Content-Security-Policy"]').length === 1);
      var inline = all('script').filter(function (s) { return !s.src && s.textContent.trim(); });
      check('content policy: no script written inside the HTML', inline.length === 0, inline.length + ' inline script(s)');
      var away = all('a[href],area[href],form,meta[http-equiv="refresh"],base').filter(function (el) {
        return el.tagName === 'FORM' || el.tagName === 'BASE' || el.tagName === 'META' || /^(https?:|\/\/)/i.test(el.getAttribute('href'));
      });
      check('content policy: no form, base, refresh or link to the web', away.length === 0,
        away.length + ' found');
    });
    var conf = null;
    await step('looks registered', async function () {
      var got = await readHub('looks/looks.js', 'looks');
      var list = got.calls.length === 1 ? got.calls[0] : null;
      var ids = Array.isArray(list) ? list.map(function (l) { return l && l.id; }) : [];
      check('looks: looks/looks.js could be read', got.ok && ids.length > 0, 'no list');
      check('looks: CCPage.looks matches looks/looks.js', JSON.stringify(ids) === JSON.stringify(page.looks),
        JSON.stringify(page.looks) + ' vs ' + JSON.stringify(ids));
      var s = await readHub('settings.js', 'settings');
      conf = s.ok && s.calls.length === 1 ? s.calls[0] : null;
    });
    await step('start look', function () {
      var ids = page.looks, valid = function (x) { return typeof x === 'string' && ids.indexOf(x) >= 0; };
      var asked = new URLSearchParams(location.search).get('look');
      var want = valid(asked) ? asked : conf && valid(conf.look) ? conf.look : ids[0];
      /* The pop-out may start in a look the person picked before, saved in this browser in a form of its own.
         So with saved data, another known look is skipped, not failed. In a fresh browser the check is strict. */
      if (page.kind === 'popout' && !valid(asked) && START_LOOK !== want && STORED_AT_LOAD !== 0 && valid(START_LOOK)) {
        skip('looks: the page starts in the look CONTRACT.md picks', 'this browser has saved data, maybe a look picked before; open the page in a fresh browser to check');
        return;
      }
      check('looks: the page starts in the look CONTRACT.md picks', START_LOOK === want,
        'started in ' + START_LOOK + ', expected ' + want + (valid(asked) ? ' from ?look=' : ' from settings.js') +
        (STORED_AT_LOAD === 0 ? ', in a browser with nothing saved' : ''));
    });
    await piecesAsked(page, conf);
  }
  /* CCPage.pieces must be the pieces asked for: ?pieces= on the overlay, else settings.js.
     On the pop-out only in a browser with nothing saved, because the person's switches are saved there. */
  async function piecesAsked(page, conf) {
    await step('pieces', function () {
      var known = page.kind === 'overlay' ? ['header', 'helpers', 'pictures', 'lines'] : ['needs-you', 'rooms', 'traffic', 'queue', 'air-preview', 'float'];
      var pick = function (list) { return uniq((list || []).map(function (x) { return String(x).trim(); }).filter(function (x) { return known.indexOf(x) >= 0; })).sort(); };
      var q = new URLSearchParams(location.search).get('pieces'), want = null, from = '';
      if (page.kind === 'overlay' && q !== null) { want = pick(q.split(',')); from = '?pieces='; }
      else if (conf && conf.pieces && Array.isArray(conf.pieces[page.kind])) { want = pick(conf.pieces[page.kind]); from = 'settings.js'; }
      if (!want) { skip('pieces: CCPage.pieces is the list asked for', 'settings.js could not be read'); return; }
      if (page.kind === 'popout' && STORED_AT_LOAD !== 0) { skip('pieces: CCPage.pieces is the list asked for', 'this browser has saved switches; open the page in a fresh browser to check'); return; }
      var got = pick(page.pieces);
      check('pieces: CCPage.pieces is the list asked for', same(got, want) && (page.pieces || []).length === got.length,
        'pieces ' + (page.pieces || []).join(', ') + ', asked for in ' + from + ': ' + want.join(', '));
    });
  }
  async function looks(page, draw, area, onair) {
    await step('looks', async function () {
      await sheetsReady();
      draw();
      await settle();
      var start = document.documentElement.getAttribute('data-look');
      var sign = function () {
        var text = all(area).filter(notOurs).map(function (el) { return seenText(el, page.kind === 'overlay'); }).join('|');
        var vis = all(area + ' *, ' + area).filter(function (el) {
          return !ours(el) && el.matches('[data-project],[data-thread],[data-line],[data-needs],img');
        }).map(function (el) { return visible(el) ? 1 : 0; }).join('');
        return text + '#' + vis;
      };
      var first = null, accents = {};
      for (var i = 0; i < page.looks.length; i++) {
        var id = page.looks[i];
        page.setLook(id);
        await settle();
        check('looks: ' + id + ' sets data-look', document.documentElement.getAttribute('data-look') === id);
        accents[id] = getComputedStyle(document.documentElement).getPropertyValue('--cc-accent').trim();
        check('looks: ' + id + ' gives --cc-accent a value', !!accents[id]);
        var s = sign();
        if (page.kind === 'overlay') scan('looks: ' + id, onair);
        if (first === null) first = s;
        else check('looks: ' + id + ' shows the same visible words and the same parts', s === first, 'differs from ' + page.looks[0]);
      }
      page.setLook(start || page.looks[0]);
      await settle();
      if (page.kind === 'overlay') scan('looks: back to the first look', onair);
    });
  }

  async function width(draw, what) {
    await step('width', async function () {
      draw();
      await settle();
      var over = document.documentElement.scrollWidth - window.innerWidth;
      check('width: no sideways scrolling at ' + window.innerWidth + ' px' + (what || ''), over <= 1, 'too wide by ' + over + ' px');
    });
  }

  async function sampleLabel(page, f, onair) {
    await step('sample label', async function () {
      page.show(f(), onair, OPTS);
      check('sample label: none for a live feed', all('[data-sample-label]').filter(notOurs).length === 0);
      var s = f(); s.sample = true;
      page.show(s, onair, OPTS);
      await settle();
      var label = one('[data-sample-label]');
      check('sample label: shown for a sample', visible(label) && has(label, 'Sample'));
      if (page.kind === 'overlay') {
        scan('overlay, a sample', onair);
        page.show(s, EMPTY, OPTS);
        await settle();
        nothing('overlay, a sample with nothing released');
      }
    });
  }

  function localOnly() {
    var home = homeDir();
    var names = seen.concat(performance.getEntriesByType('resource').map(function (e) { return e.name; }));
    all('script[src],link[href],img[src],iframe[src],source[src],video[src],audio[src],embed[src],object[data]').forEach(function (el) {
      names.push(el.src || el.href || el.data);
    });
    var bad = names.filter(function (u) {
      if (!u || /^(data:|blob:|about:)/.test(u)) return false;
      return u.split('#')[0].split('?')[0].indexOf(home) !== 0;
    });
    check('local files only: every file loaded comes from this folder', bad.length === 0, bad.length + ' file(s) from elsewhere');
    var direct = names.filter(function (u) { return /\/(board\/[^/?#]+\.js|sample\/feed\.js)([?#]|$)/.test(u || ''); });
    check('board reader: no board file or sample feed ran inside the page itself (only in reader/reader.html)', direct.length === 0,
      direct.length + ' file(s)');
  }

  /* ---------- pop-out ---------- */
  /* A frame on all four sides of the element, at least 3 px, in the given color: a border, an outline or a box-shadow with a spread. */
  function framed(el, color) {
    if (!el) return false;
    var s = getComputedStyle(el);
    var border = ['Top', 'Right', 'Bottom', 'Left'].every(function (k) {
      return !/^(none|hidden)$/.test(s['border' + k + 'Style']) && parseFloat(s['border' + k + 'Width']) >= 3 && s['border' + k + 'Color'] === color;
    });
    var outline = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 3 && s.outlineColor === color;
    var shadow = (s.boxShadow || '').split(/,(?![^(]*\))/).some(function (x) {
      var c = (x.match(/rgba?\([^)]*\)/) || [''])[0], n = (x.replace(/rgba?\([^)]*\)/, '').match(/-?[\d.]+px/g) || []).map(parseFloat);
      return c === color && n.length >= 4 && n[0] === 0 && n[1] === 0 && n[3] >= 3;
    });
    return border || outline || shadow;
  }
  function verifyTraffic(label, feed) {
    var box = one('[data-traffic]');
    if (!box) return;
    var A = agentsOf(feed, OPTS), keys = [], count = {};
    A.forEach(function (a) {
      var k = a.tool || '';
      if (keys.indexOf(k) < 0) { keys.push(k); count[k] = { working: 0, asks: 0, stuck: 0, unknown: 0, stale: 0 }; }
      if (a.state === 'done') return;
      count[k][a.state]++;
      if (a.stale) count[k].stale++;
    });
    var lines = inside(box, '[data-tool]').filter(notOurs), got = lines.map(function (l) { return l.getAttribute('data-tool'); });
    var missing = keys.filter(function (k) { return got.indexOf(k) < 0; });
    var extra = got.filter(function (k, i) { return keys.indexOf(k) < 0 || got.indexOf(k) !== i; });
    var nameOf = function (k) { return k || 'Tool not known'; };
    check('traffic (' + label + '): one line per tool, helpers included, and no other', !missing.length && !extra.length,
      (missing.length ? 'missing ' + missing.map(nameOf).join(', ') : '') + (extra.length ? ' extra ' + extra.map(nameOf).join(', ') : ''));
    var wrong = [];
    keys.forEach(function (k) {
      var l = lines.filter(function (x) { return x.getAttribute('data-tool') === k; })[0];
      if (!l) return;
      var c = count[k], want = [];
      if (c.working) want.push(c.working + ' running');
      if (c.asks) want.push(c.asks + ' waiting');
      if (c.stuck) want.push(c.stuck + ' stuck');
      if (c.unknown) want.push(c.unknown + ' not known');
      if (!want.length) want.push('0 running');
      if (c.stale) want.push(c.stale + ' stale');
      var text = words(l), at = places(text, nameOf(k));
      var rest = at.length ? text.slice(0, at[0]) + ' | ' + text.slice(at[0] + nameOf(k).length) : text;
      var have = countsIn(rest, 'running|waiting|stuck|not known|stale');
      if (!at.length || !same(have.slice().sort(), want.slice().sort())) wrong.push(nameOf(k) + ' shows ' + (at.length ? '' : 'no name, ') + (have.join(', ') || 'no count') + ' (expected ' + want.join(', ') + ')');
    });
    check('traffic (' + label + '): every tool line has exactly its counts', !wrong.length, wrong.join('; '));
  }
  function verifyAreas(label, feed) {
    var box = one('[data-traffic]');
    if (!box) return;
    var A = agentsOf(feed, OPTS), W = collisions(A), els = inside(box, '[data-collision]').filter(notOurs), left = els.slice(), problems = [], wrong = [];
    W.forEach(function (w) {
      var hit = left.filter(function (e) { return e.getAttribute('data-collision') === w.area && words(e).indexOf(w.project + ' / ') >= 0; })[0];
      if (!hit) { problems.push('no warning for ' + w.project + ' on ' + w.area); return; }
      left.splice(left.indexOf(hit), 1);
      var text = words(hit), need = {};
      w.agents.forEach(function (a) { need[who(a)] = (need[who(a)] || 0) + 1; });
      /* Every agent of the feed: its own agents as often as they take part, all others never. */
      var bad = uniq(A.map(who)).filter(function (p) { return text.split(p).length - 1 !== (need[p] || 0); });
      var total = text.split(w.project + ' / ').length - 1;
      if (!has(hit, 'Same area: ' + w.area)) bad.push('no words Same area: ' + w.area);
      if (bad.length || total !== w.agents.length) wrong.push(w.project + ' on ' + w.area + ': ' + (bad.join(', ') || total + ' agents listed, expected ' + w.agents.length));
    });
    left.forEach(function (e) { problems.push('a warning that should not be there, on ' + e.getAttribute('data-collision')); });
    check('traffic (' + label + '): one same-area warning per project and area, and no other', !problems.length, problems.join('; '));
    check('traffic (' + label + '): each warning names exactly its agents, each once', !wrong.length, wrong.join('; '));
    var n = A.filter(active).filter(function (a) { return !Array.isArray(a.areas); }).length;
    var gap = n ? 'areas not known for ' + n + (n === 1 ? ' agent.' : ' agents.') : null;
    var gaps = (words(box).match(/areas not known for \d+ agents?\./gi) || []).map(function (x) { return x.toLowerCase(); });
    check('traffic (' + label + '): agents that did not report areas are counted, in exact words', same(gaps, gap ? [gap] : []),
      'shows ' + (gaps.join(' ') || 'none') + ', expected ' + (gap || 'none'));
    var proof = !n && !A.some(function (a) { return a.state === 'unknown' || (active(a) && a.stale); });
    var clearWords = W.length ? null : proof ? 'No two agents on the same area.' : 'Not known if two agents are on the same area.';
    var yes = has(box, 'No two agents on the same area.'), maybe = has(box, 'Not known if two agents are on the same area.');
    check('traffic (' + label + '): No two agents on the same area. only with proof, else Not known if two agents are on the same area.',
      yes === (clearWords === 'No two agents on the same area.') && maybe === (clearWords === 'Not known if two agents are on the same area.'),
      'expected ' + (clearWords || 'neither, because there is a warning'));
  }
  function verifyQueue(feed) {
    var open = feed.threads.filter(function (t) { return stateOf(t.state) !== 'done'; });
    var entries = all('[data-queue] [data-next]').filter(notOurs);
    var count = function (id) { return entries.filter(function (e) { return e.getAttribute('data-next') === id; }).length; };
    var off = open.filter(function (t) { return count(t.id) !== 1; }).map(function (t) { return t.id; });
    check('queue: one entry per thread that is not done, and no other', !off.length && entries.length === open.length,
      entries.length + ' entries for ' + open.length + ' threads' + (off.length ? '; wrong for ' + off.join(', ') : ''));
    var miss = { project: [], title: [], items: [], more: [] };
    open.forEach(function (t) {
      var e = entries.filter(function (x) { return x.getAttribute('data-next') === t.id; })[0];
      if (!e) return;
      var text = words(e);
      if (!visible(e) || !holds(text, t.project)) miss.project.push(t.id);
      if (!holds(text, t.title || 'title not known') || !holds(text, toolOf(t.tool) || 'tool not known')) miss.title.push(t.id);
      var n = Array.isArray(t.next) ? t.next : null, plus = text.match(/\+\d+ more/g) || [];
      if (n === null) { if (!holds(text, 'queue not known')) miss.items.push(t.id); }
      else if (!n.length) { if (!holds(text, 'nothing queued')) miss.items.push(t.id); }
      else {
        var i1 = places(text, n[0], true)[0], i2 = n.length > 1 ? places(text, n[1], true)[0] : null;
        if (i1 === undefined || (n.length > 1 && (i2 === undefined || i2 < i1)) || n.slice(2).some(function (x) { return holds(text, x, true); })) miss.items.push(t.id);
      }
      var more = n && n.length > 2 ? '+' + (n.length - 2) + ' more' : null;
      if (!same(plus, more ? [more] : [])) miss.more.push(t.id);
    });
    check('queue: every entry is visible and shows its project', !miss.project.length, 'wrong for ' + miss.project.join(', '));
    check('queue: every entry shows its thread title and tool', !miss.title.length, 'wrong for ' + miss.title.join(', '));
    check('queue: every entry shows the first two items of next, in order, or the queue words', !miss.items.length, 'wrong for ' + miss.items.join(', '));
    check('queue: +N more counts exactly the items left', !miss.more.length, 'wrong for ' + miss.more.join(', '));
  }
  /* Each helper on a line of its own: some element of the thread holds its job, its tool and its state word,
     and no other helper's job and not the thread title. */
  function helperLinesWrong(el, t) {
    var hs = Array.isArray(t.helpers) ? t.helpers : [], jobs = hs.map(function (h) { return h.job || 'job not known'; }), bad = 0;
    var boxes = [el].concat(inside(el, '*')).filter(notOurs).map(function (e) { return words(e); });
    hs.forEach(function (h, i) {
      var tool = toolOf(h.tool) || 'tool not known', word = WORD[stateOf(h.state)];
      var others = jobs.filter(function (j) { return j !== jobs[i]; });
      var ok = boxes.some(function (w) {
        return holds(w, jobs[i]) && holds(w, tool) && holds(w, word, true) && !holds(w, t.title || 'title not known') &&
          !others.some(function (j) { return holds(w, j); });
      });
      if (!ok) bad++;
    });
    return bad;
  }
  /* What the project view must show for one thread. */
  function viewGaps(el, t) {
    var text = words(el), gaps = [];
    var hs = Array.isArray(t.helpers) ? t.helpers : null, s = stateOf(t.state), a = ageOf(t, OPTS), old = staleOf(t, OPTS);
    var need = function (cat, phrase, n, exact) { if (times(text, phrase, exact) < (n || 1)) gaps.push([cat, phrase]); };
    need('title', t.title || 'title not known');
    var tools = {}, states = {};
    [toolOf(t.tool) || 'tool not known'].concat((hs || []).map(function (h) { return toolOf(h.tool) || 'tool not known'; }))
      .forEach(function (x) { tools[x] = (tools[x] || 0) + 1; });
    Object.keys(tools).forEach(function (x) { need('tool', x, tools[x]); });
    [s].concat((hs || []).map(function (h) { return stateOf(h.state); })).forEach(function (x) { states[x] = (states[x] || 0) + 1; });
    Object.keys(states).forEach(function (x) { need('state', WORD[x], states[x], true); });
    need('age', ageWords(a));
    var bare = places(text, 'stale').length - countsIn(text, 'stale').length;
    if (old ? bare < 1 : bare > 0) gaps.push(['age', old ? 'stale' : 'no stale']);
    need('helpers', helperWords(hs));
    var jobs = {};
    (hs || []).forEach(function (h) { var j = h.job || 'job not known'; jobs[j] = (jobs[j] || 0) + 1; });
    Object.keys(jobs).forEach(function (j) { need('job', j, jobs[j]); });
    need('doing', t.doing || 'doing not known');
    need('doing', t.said || 'order not known');
    if (s === 'asks' && t.question && t.question.text) need('question', t.question.text);
    if (s === 'asks' && t.question) (t.question.options || []).forEach(function (o) { if (typeof o === 'string' && o.trim()) need('options', o); });
    var lines = helperLinesWrong(el, t);
    if (lines) gaps.push(['helper line', lines + ' helper(s)']);
    var mk = !Array.isArray(t.makes) ? 'picture not known' : !t.makes.length ? 'no picture yet' : (t.makes[t.makes.length - 1].label || 'label not known');
    need('newest', mk);
    [t.model].concat(t.areas || [], t.next || []).forEach(function (x) {
      if (typeof x === 'string' && x.trim() && holds(text, x)) gaps.push(['private', x]);
    });
    return gaps;
  }
  async function popout(page) {
    var f = popoutFeed;
    var absent = function (piece, what, ok) { if (!on(page, piece)) check('pop-out: with the ' + piece + ' piece off, ' + what, ok()); };
    await step('pop-out pieces that are off', async function () {
      page.show(f(), null, OPTS);
      await settle();
      absent('needs-you', 'no [data-needs-you] strip', function () { return !all('[data-needs-you]').filter(notOurs).length; });
      absent('rooms', 'no room', function () { return !all('[data-project],canvas[data-room-canvas]').filter(notOurs).length; });
      absent('traffic', 'no [data-traffic] tower', function () { return !all('[data-traffic]').filter(notOurs).length; });
      absent('queue', 'no [data-queue] list', function () { return !all('[data-queue]').filter(notOurs).length; });
      absent('air-preview', 'no overlay preview', function () { return !all('iframe').filter(function (x) { return /overlay\.html/.test(x.getAttribute('src') || ''); }).length; });
      absent('float', 'no Float on top button', function () {
        return !all('button,[role="button"]').filter(function (b) { return !ours(b) && visible(b) && /float on top/i.test(b.textContent || ''); }).length;
      });
    });
    await step('pop-out needs you', function () {
      if (!on(page, 'needs-you')) { skip('pop-out: needs-you strip', 'the needs-you piece is off'); return; }
      page.show(f(), null, OPTS);
      var strip = one('[data-needs-you]');
      check('pop-out: the [data-needs-you] strip is there and visible', visible(strip));
      check('pop-out: the strip lists the project that asks', !!one('[data-needs-you] ' + sel('data-needs', 'Bravo Room')));
      check('pop-out: the strip lists the stuck project', !!one('[data-needs-you] ' + sel('data-needs', 'Golf Room')));
      check('pop-out: the strip leaves out a done project', !one('[data-needs-you] ' + sel('data-needs', 'Foxtrot Room')));
      check('pop-out: the strip leaves out a working project', !one('[data-needs-you] ' + sel('data-needs', 'Alpha Room')));
      check('pop-out: the strip shows the question', has(strip, 'Question B'));
      check('pop-out: the strip has no [data-project]', !one('[data-needs-you] [data-project]'));
      var calm = f(); calm.threads = calm.threads.filter(function (t) { return t.project === 'Foxtrot Room'; });
      page.show(calm, null, OPTS);
      check('pop-out: nothing waiting, all fresh and known: Nothing needs you.', has(one('[data-needs-you]'), 'Nothing needs you.'));
      var quiet = f(); quiet.threads = quiet.threads.filter(function (t) { return t.project === 'Delta Room' || t.project === 'Foxtrot Room'; });
      page.show(quiet, null, OPTS);
      check('pop-out: nothing waiting but one unknown: Not known if anything needs you.',
        has(one('[data-needs-you]'), 'Not known if anything needs you.'));
      var none = f(); none.threads = [];
      page.show(none, null, OPTS);
      check('pop-out: no threads at all: No reports yet.', has(one('[data-needs-you]'), 'No reports yet.'));
      check('pop-out: no threads never says Nothing needs you.', !has(one('[data-needs-you]'), 'Nothing needs you.'));
    });
    var R = function (n) { return one(sel('data-project', n)); };
    var shownView = function (n) { var v = one(sel('data-project-view', n)); return visible(v) ? v : null; };
    var anyView = function () { return all('[data-project-view]').filter(function (v) { return !ours(v) && visible(v); }); };
    if (!on(page, 'rooms')) skip('pop-out: rooms', 'the rooms piece is off');
    else await step('pop-out rooms', async function () {
      var feed = f();
      page.show(feed, null, OPTS);
      await settle();
      Object.keys(POPOUT_EXPECT).forEach(function (name) {
        var el = R(name), want = POPOUT_EXPECT[name];
        check('pop-out: room ' + name + ' is shown', visible(el));
        if (!el) return;
        check('pop-out: room ' + name + ' is a button', el.tagName === 'BUTTON');
        check('pop-out: room ' + name + ' state is ' + want[0], el.getAttribute('data-state') === want[0], 'got ' + known(el.getAttribute('data-state'), MARKS));
        check('pop-out: room ' + name + ' stale is ' + want[1], el.getAttribute('data-stale') === want[1], 'got ' + known(el.getAttribute('data-stale'), MARKS));
        check('pop-out: room ' + name + ' says ' + WORD[want[0]], has(el, WORD[want[0]]));
        var c = el.querySelector('canvas[data-room-canvas]');
        check('pop-out: room ' + name + ' has a drawn room', !!c && visible(c));
        check('pop-out: room ' + name + ' draws the pose ' + want[0], !!c && c.getAttribute('data-pose') === want[0], c ? 'got ' + known(c.getAttribute('data-pose'), MARKS) : 'no canvas');
        var label = (el.getAttribute('aria-label') || '').toLowerCase();
        check('pop-out: room ' + name + ' has an aria-label with its name and state', label.indexOf(name.toLowerCase()) >= 0 &&
          label.indexOf(WORD[want[0]].toLowerCase()) >= 0, el.getAttribute('aria-label'));
      });
      var g = groupBy(feed.threads), rooms = all('[data-project]').filter(notOurs);
      var off = g.order.filter(function (n) { return rooms.filter(function (r) { return r.getAttribute('data-project') === n; }).length !== 1; });
      check('pop-out: exactly one room per project, and no other', !off.length && rooms.length === g.order.length,
        rooms.length + ' rooms for ' + g.order.length + ' projects' + (off.length ? '; wrong for ' + off.join(', ') : ''));
      var cap = [], aria = [], blank = [];
      g.order.forEach(function (n) {
        var el = R(n), ts = g.by.get(n);
        if (!el) return;
        var s = projectState(ts), st = projectStale(ts, OPTS);
        var known = ts.map(function (t) { return ageOf(t, OPTS); }).filter(function (a) { return a !== null; });
        var age = ageWords(known.length ? Math.min.apply(null, known) : null);
        var nk = ts.filter(function (t) { return stateOf(t.state) === 'unknown'; }).length, ns = ts.filter(function (t) { return staleOf(t, OPTS); }).length;
        var want = [];
        if (s !== 'unknown' && nk) want.push(nk + ' not known');
        if (!st && ns) want.push(ns + ' stale');
        var gaps = function (text, withHelpers) {
          var miss = [];
          if (!holds(text, n)) miss.push('name');
          if (!holds(text, WORD[s], true)) miss.push('state word');
          if (!holds(text, age)) miss.push('age ' + age);
          if (withHelpers && !holds(text, helperWords(projectHelpers(ts)))) miss.push(helperWords(projectHelpers(ts)));
          var bare = places(text, 'stale').length - countsIn(text, 'stale').length;
          if (st ? bare < 1 : bare > 0) miss.push(st ? 'stale' : 'no stale');
          var counts = countsIn(text, 'not known|stale');
          if (!same(counts.slice().sort(), want.slice().sort())) miss.push('counts ' + (counts.join(', ') || 'none') + ' (expected ' + (want.join(', ') || 'none') + ')');
          return miss;
        };
        var c1 = gaps(words(el), false), c2 = gaps(el.getAttribute('aria-label') || '', true);
        if (c1.length) cap.push(n + ': ' + c1.join(', '));
        if (c2.length) aria.push(n + ': ' + c2.join(', '));
        var px = pixels(el.querySelector('canvas[data-room-canvas]'));
        if (px.blank) blank.push(n);
      });
      check('pop-out: every room caption shows its name, state word, newest age, stale mark and counts', !cap.length, cap.join('; '));
      check('pop-out: every room aria-label holds its name, state word, helpers text, newest age, stale mark and counts', !aria.length, aria.join('; '));
      check('pop-out: every room drawing is not blank', !blank.length, 'blank: ' + blank.join(', '));
      check('pop-out: a stale room says stale', has(R('Charlie Room'), 'stale'));
      check('pop-out: a fresh room does not say stale', R('Alpha Room') && !has(R('Alpha Room'), 'stale'));
      check('pop-out: a room shows the age of its newest report', has(R('Charlie Room'), '30 min ago'));
      check('pop-out: a room shows the age of its newest report, not of its first thread', holds(R('India Room'), '3 min ago') &&
        !holds(R('India Room'), '25 min ago'));
      check('pop-out: a room with no time says age not known', has(R('Delta Room'), 'age not known'));
      check('pop-out: a room counts its threads that are Not known', has(R('Hotel Room'), '1 not known'));
      check('pop-out: a room counts its stale threads', has(R('Hotel Room'), '1 stale'));
      check('pop-out: a room with every thread known and fresh has no counts', R('Alpha Room') && !has(R('Alpha Room'), 'not known'));
      check('pop-out: a stale room says stale in its aria-label', R('Charlie Room') && /stale/i.test(R('Charlie Room').getAttribute('aria-label') || ''),
        R('Charlie Room') ? R('Charlie Room').getAttribute('aria-label') : 'missing');
      check('pop-out: the grid keeps thread titles for the project view', R('Alpha Room') && !has(R('Alpha Room'), 'Light test'));
      var ask = colorOf('var(--cc-ask)');
      var asking = g.order.filter(function (n) { return projectState(g.by.get(n)) === 'asks'; });
      var unframed = asking.filter(function (n) { return !framed(R(n), ask); });
      check('pop-out: a room that asks has a thick --cc-ask frame on all four sides', !unframed.length, 'missing or not all around on ' + unframed.join(', '));
      // The newest report is deliberately empty. The next has a usable picture
      // followed by a text result. The oldest also has a picture.
      var monitor = poseFeed('working'), base = monitor.threads[0];
      monitor.threads.push(Object.assign({}, base, {id:'old-picture', seen_at:ago(9),
        makes:[{kind:'picture', label:'Old', src:'sample/pictures/iron-meridian.jpg'}]}));
      monitor.threads.push(Object.assign({}, base, {id:'good-picture', seen_at:ago(3),
        makes:[{kind:'picture', label:'New', src:'sample/pictures/the-lantern-keepers.jpg'}, {label:'Text only'}]}));
      page.show(monitor, null, OPTS);
      await settle();
      var screen = R('Pose Room') && R('Pose Room').querySelector('canvas[data-room-canvas]');
      check('pop-out: newest thread with a picture supplies the monitor after an empty report',
        screen && screen.getAttribute('data-monitor-thread') === 'good-picture', 'expected good-picture');
      /* The drawing must change when the pose changes. Beyond that, the drawing is checked by eye. */
      var sums = [], unread = false;
      for (var i = 0, poses = ['working', 'asks', 'stuck', 'done', 'unknown']; i < poses.length; i++) {
        page.show(poseFeed(poses[i]), null, OPTS);
        await settle();
        var px = pixels(R('Pose Room') && R('Pose Room').querySelector('canvas[data-room-canvas]'));
        if (px.tainted || px.unknown) unread = true;
        sums.push(px.blank ? 'blank' : px.sum);
      }
      if (unread) skip('pop-out: a room drawing changes when the pose changes', 'the canvas cannot be read in this browser');
      else check('pop-out: a room drawing changes when the pose changes', sums.every(function (x, j) { return x !== 'blank' && (j === 0 || x !== sums[j - 1]); }),
        sums.filter(function (x, j) { return j > 0 && x === sums[j - 1]; }).length + ' pose changes left the drawing the same');
      if (REDUCED) {
        page.show(poseFeed('working'), null, OPTS);
        await settle();
        var cv = R('Pose Room') && R('Pose Room').querySelector('canvas[data-room-canvas]'), p1 = pixels(cv);
        await wait(600);
        var p2 = pixels(R('Pose Room') && R('Pose Room').querySelector('canvas[data-room-canvas]'));
        if (p1.tainted || p1.unknown || p2.tainted || p2.unknown) skip('pop-out: with reduced motion a room is one still frame', 'the canvas cannot be read');
        else check('pop-out: with reduced motion a room is one still frame', p1.sum === p2.sum, 'the drawing changed without an update');
      }
    });
    if (!on(page, 'rooms')) skip('pop-out: project view', 'the rooms piece is off');
    else await step('pop-out project view', async function () {
      check('page object: CCPage.open is a function', typeof page.open === 'function');
      if (typeof page.open !== 'function') return;
      var feed = f();
      page.show(feed, null, OPTS);
      var byProject = {}, gaps = [];
      feed.threads.forEach(function (t) { (byProject[t.project] = byProject[t.project] || []).push(t); });
      for (var name in POPOUT_EXPECT) {
        page.open(name);
        await settle();
        var v = shownView(name);
        check('pop-out: the project view of ' + name + ' opens', !!v);
        if (!v) continue;
        check('pop-out: only one project view is open', anyView().length === 1, anyView().length + ' open');
        var rows = v.querySelectorAll('[data-thread]');
        check('pop-out: the view of ' + name + ' has its ' + byProject[name].length + ' threads', rows.length === byProject[name].length, rows.length + ' threads');
        byProject[name].forEach(function (t) {
          var el = v.querySelector(sel('data-thread', t.id)), want = stateOf(t.state);
          check('pop-out: thread ' + t.id + ' is shown in its view', visible(el));
          if (!el) return;
          check('pop-out: thread ' + t.id + ' state is ' + want, el.getAttribute('data-state') === want, 'got ' + known(el.getAttribute('data-state'), MARKS));
          check('pop-out: thread ' + t.id + ' stale is ' + staleOf(t, OPTS), el.getAttribute('data-stale') === String(staleOf(t, OPTS)), 'got ' + known(el.getAttribute('data-stale'), MARKS));
          viewGaps(el, t).forEach(function (x) { gaps.push([x[0], t.id + ': ' + x[1]]); });
        });
      }
      var about = function (cat) { return gaps.filter(function (x) { return x[0] === cat; }).map(function (x) { return x[1]; }); };
      var said = function (cat, text) { var g = about(cat); check(text, !g.length, 'missing ' + g.join('; ')); };
      said('title', 'pop-out: every thread in the view shows its title, or title not known');
      said('tool', 'pop-out: every thread and helper line in the view shows its tool, or tool not known');
      said('state', 'pop-out: every thread and helper line in the view shows its state word');
      said('age', 'pop-out: every thread in the view shows its age, and stale only when stale');
      said('helpers', 'pop-out: every thread in the view shows its helpers text');
      said('job', 'pop-out: every helper line in the view shows its job, or job not known');
      said('doing', 'pop-out: every thread in the view shows doing and said, or doing not known and order not known');
      said('question', 'pop-out: every thread that asks shows its question in the view');
      said('options', 'pop-out: every thread that asks shows the options of its question in the view');
      said('helper line', 'pop-out: every helper has its own line in the view, with its job, tool and state word');
      said('newest', 'pop-out: every thread in the view shows its newest result words');
      var leaked = about('private');
      check('pop-out: the project view does not show model, areas or next', !leaked.length, 'shows ' + leaked.join('; '));
      var T = async function (id) {
        var t = feed.threads.filter(function (x) { return x.id === id; })[0];
        page.open(t.project);
        await settle();
        var v = shownView(t.project);
        return v ? v.querySelector(sel('data-thread', id)) : null;
      };
      var el;
      el = await T('a1');
      check('pop-out: a fresh report is not stale', el && el.getAttribute('data-stale') === 'false');
      check('pop-out: a fresh report says 1 min ago', has(el, '1 min ago'));
      check('pop-out: one working helper reads 1 helper working', has(el, '1 helper working'));
      check('pop-out: the newest result label is shown', has(el, 'Label A'));
      check('pop-out: a thread shows its tool', has(el, 'Tool A'));
      check('pop-out: a helper line shows its job and tool', has(el, 'Art') && has(el, 'Tool B'));
      check('pop-out: a helper with no tool says tool not known', has(el, 'tool not known'));
      check('pop-out: a thread shows what it is doing', has(el, 'Doing A'));
      check('pop-out: a thread shows the person\'s order', has(el, 'Order A'));
      el = await T('a2');
      check('pop-out: a newest result with no label says label not known', has(el, 'label not known'));
      el = await T('c1');
      check('pop-out: no doing reads doing not known', has(el, 'doing not known'));
      check('pop-out: no order reads order not known', has(el, 'order not known'));
      check('pop-out: a 30 minute old report is stale', el && el.getAttribute('data-stale') === 'true');
      check('pop-out: the old report says 30 min ago', has(el, '30 min ago'));
      check('pop-out: the old report says stale', has(el, 'stale'));
      check('pop-out: no helper list reads helpers not known', has(el, 'helpers not known'));
      el = await T('d1');
      check('pop-out: a report with no time is stale', el && el.getAttribute('data-stale') === 'true');
      check('pop-out: a report with no time says age not known', has(el, 'age not known'));
      check('pop-out: an unknown thread says Not known', has(el, 'Not known'));
      check('pop-out: no result list reads picture not known', has(el, 'picture not known'));
      el = await T('b2');
      check('pop-out: an empty helper list reads 0 helpers working', has(el, '0 helpers working'));
      check('pop-out: an empty result list reads no picture yet', has(el, 'no picture yet'));
      check('pop-out: a thread with no tool says tool not known', has(el, 'tool not known'));
      el = await T('b1');
      check('pop-out: a thread that asks shows its question', has(el, 'Question B'));
      check('pop-out: a thread that asks says Needs you', has(el, 'Needs you'));
      page.open('Alpha Room');
      page.show(f(), null, OPTS);
      await settle();
      check('pop-out: an open view stays open after an update', !!shownView('Alpha Room'));
      var less = f(); less.threads = less.threads.filter(function (t) { return t.project !== 'Alpha Room'; });
      page.show(less, null, OPTS);
      await settle();
      check('pop-out: the view closes when its project leaves the feed', !shownView('Alpha Room'));
      page.show(f(), null, OPTS);
      page.open('Alpha Room');
      page.open(null);
      await settle();
      check('pop-out: CCPage.open(null) closes the view', anyView().length === 0, anyView().length + ' open');
      if (R('Bravo Room')) {
        R('Bravo Room').focus();
        R('Bravo Room').click();
        await settle();
        check('pop-out: clicking a room opens its view', !!shownView('Bravo Room'));
        (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        await settle();
        check('pop-out: Escape closes the view', anyView().length === 0, anyView().length + ' open');
        check('pop-out: the focus goes back to the room', document.activeElement === R('Bravo Room'));
        R('Bravo Room').click();
        await settle();
        var v = shownView('Bravo Room');
        var btn = inside(v, 'button,[role="button"]').filter(function (b) {
          return visible(b) && /(^|[^a-z])close([^a-z]|$)/i.test((b.textContent || '') + ' ' + (b.getAttribute('aria-label') || ''));
        })[0];
        check('pop-out: the project view has a Close button', !!btn);
        if (btn) {
          btn.focus();
          btn.click();
          await settle();
          check('pop-out: the Close button closes the view', anyView().length === 0, anyView().length + ' open');
          check('pop-out: after Close the focus goes back to the room', document.activeElement === R('Bravo Room'));
        }
      }
      page.open(null);
    });
    if (!on(page, 'traffic')) skip('pop-out: traffic', 'the traffic piece is off');
    else await step('pop-out traffic', async function () {
      var feed = f();
      page.show(feed, null, OPTS);
      await settle();
      var box = one('[data-traffic]');
      check('pop-out: the [data-traffic] tower is there and visible', visible(box));
      if (!box) return;
      var tool = function (n) { return box.querySelector(sel('data-tool', n)); };
      check('traffic: Tool A has 2 running', has(tool('Tool A'), '2 running'));
      check('traffic: a stale agent is counted and named stale', has(tool('Tool A'), '1 stale'));
      check('traffic: agents in state Not known are counted', has(tool(''), '3 not known'));
      check('traffic: stale agents of a tool are counted, done ones not', has(tool(''), '2 stale'));
      check('traffic: Tool B counts a helper and a thread: 1 running, 1 waiting', has(tool('Tool B'), '1 running') && has(tool('Tool B'), '1 waiting'));
      check('traffic: Tool C counts a stuck thread and its working helper', has(tool('Tool C'), '1 stuck') && has(tool('Tool C'), '1 running'));
      check('traffic: only counts above 0 are written', has(tool('Tool D'), '1 running') && !has(tool('Tool D'), 'waiting') && !has(tool('Tool D'), 'stuck'));
      check('traffic: agents with no tool are listed as Tool not known', has(tool(''), 'Tool not known') && has(tool(''), '1 waiting'));
      check('traffic: a tool only helpers use, with a waiting and a stuck helper', has(tool('Tool H'), '1 waiting') && has(tool('Tool H'), '1 stuck'));
      check('traffic: a tool whose agents are all done reads 0 running', has(tool('Tool Z'), '0 running'));
      verifyTraffic('main', feed);
      var col = box.querySelector(sel('data-collision', 'art/hero'));
      check('traffic: two threads of one project on the same area are flagged', !!col && has(col, 'Same area') && has(col, 'Alpha Room'));
      check('traffic: the warning names both agents and their tools', !!col && has(col, 'Light test') && has(col, 'Tool A') && has(col, 'Hero art') && has(col, 'Tool D'));
      check('traffic: the same area in another project is not part of it', !!col && !has(col, 'data-cc-xss'));
      check('traffic: a helper on its own thread\'s area is no warning', !box.querySelector(sel('data-collision', 'golf/area')));
      check('traffic: a done agent on the same area is no warning', !box.querySelector(sel('data-collision', 'sound/menu')));
      check('traffic: with a warning there is no all-clear', !has(box, 'No two agents on the same area.') && !has(box, 'Not known if two agents'));
      verifyAreas('main', feed);
      var areas = areaFeed();
      page.show(areas, null, OPTS);
      await settle();
      verifyTraffic('areas', areas);
      verifyAreas('areas', areas);
      box = one('[data-traffic]');
      check('traffic: helpers, asks and stuck agents are enough for a warning', !!box && inside(box, '[data-collision]').some(function (e) {
        return e.getAttribute('data-collision') === 'helper/only' && has(e, 'Kilo helper') && has(e, 'Kilo help two');
      }), 'no warning on helper/only');
      check('traffic: an agent that lists one area twice is named once', !!box && inside(box, '[data-collision]').filter(function (e) {
        return e.getAttribute('data-collision') === 'shared/area' && has(e, 'Kilo Room / ');
      }).every(function (e) { return words(e).split('Kilo Room / Kilo main (Tool K)').length === 2; }), 'Kilo main is named more than once');
      check('traffic: two projects that do not share a name never share a warning', !!box && !inside(box, '[data-collision]').some(function (e) {
        return has(e, 'Nov one') || has(e, 'Nov two');
      }), 'a warning joins Nov one and Nov two');
      var calm = f(); calm.threads = calm.threads.filter(function (t) { return t.project === 'Bravo Room'; });
      page.show(calm, null, OPTS);
      await settle();
      box = one('[data-traffic]');
      check('traffic: every active agent reported and none overlap: No two agents on the same area.', has(box, 'No two agents on the same area.'));
      check('traffic: then no areas-not-known line', !has(box, 'Areas not known'));
      verifyTraffic('calm', calm);
      verifyAreas('calm', calm);
      var unsure = f(); unsure.threads = unsure.threads.filter(function (t) { return t.project === 'Bravo Room' || t.project === 'Echo Room'; });
      page.show(unsure, null, OPTS);
      await settle();
      box = one('[data-traffic]');
      check('traffic: an agent in state Not known: Not known if two agents are on the same area.', has(box, 'Not known if two agents are on the same area.') &&
        !has(box, 'No two agents on the same area.'));
      var t0 = box.querySelector(sel('data-tool', ''));
      check('traffic: a tool with a Not known agent never says 0 running', !!t0 && has(t0, '1 not known') && !has(t0, '0 running'));
      verifyTraffic('unsure', unsure);
      var old = f(); old.threads = old.threads.filter(function (t) { return t.project === 'Bravo Room' || t.project === 'Charlie Room'; });
      old.threads.forEach(function (t) { if (t.id === 'c1') t.areas = ['old/area']; });
      page.show(old, null, OPTS);
      await settle();
      box = one('[data-traffic]');
      check('traffic: a stale active agent: Not known if two agents are on the same area.', has(box, 'Not known if two agents are on the same area.') &&
        !has(box, 'No two agents on the same area.') && !has(box, 'Areas not known'));
      verifyAreas('stale', old);
    });
    if (!on(page, 'queue')) skip('pop-out: queue', 'the queue piece is off');
    else await step('pop-out queue', function () {
      var feed = f();
      page.show(feed, null, OPTS);
      var Q = function (id) { return one('[data-queue] ' + sel('data-next', id)); };
      check('pop-out: the [data-queue] list is there and visible', visible(one('[data-queue]')));
      check('queue: an agent shows its next two items', has(Q('a1'), 'Next A1') && has(Q('a1'), 'Next A2'));
      check('queue: and how many more, not the third', has(Q('a1'), '+1 more') && !has(Q('a1'), 'Next A3'));
      check('queue: with its tool', has(Q('a1'), 'Tool A'));
      check('queue: with its thread title', has(Q('a1'), 'Light test'));
      check('queue: an empty list reads nothing queued', has(Q('b1'), 'nothing queued'));
      check('queue: no list reads queue not known', has(Q('c1'), 'queue not known'));
      check('queue: a list set to null reads queue not known', has(Q('i2'), 'queue not known'));
      check('queue: a done agent has no entry', !Q('b2') && !Q('f1'));
      verifyQueue(feed);
    });
    await step('pop-out text stays text', async function () {
      page.show(f(), null, OPTS);
      if (on(page, 'rooms') && typeof page.open === 'function') { page.open('<img src="x" data-cc-xss="1">'); await settle(); }
      check('text stays text: no HTML from the feed is built', all('[data-cc-xss]').length === 0);
      var body = words(document.body);
      if (on(page, 'rooms') || on(page, 'needs-you')) {
        check('text stays text: the project name is shown as written', body.indexOf('<img src="x" data-cc-xss="1">') >= 0);
        check('text stays text: the question is shown as written', body.indexOf('<b data-cc-xss="3">q</b>') >= 0);
      }
      else skip('text stays text: the text is shown as written', 'the rooms and needs-you pieces are off');
      if (typeof page.open === 'function') page.open(null);
    });
    await sampleLabel(page, f, null);
    await looks(page, function () { page.show(f(), null, OPTS); }, 'body');
    await width(function () { page.show(f(), null, OPTS); });
    if (on(page, 'rooms') && typeof page.open === 'function') {
      await width(function () { page.show(f(), null, OPTS); page.open('Alpha Room'); }, ', with a project open');
      page.open(null);
    }
  }

  /* ---------- overlay ---------- */
  function rowsNow() { return all('[data-project]').filter(notOurs); }
  function rowNamed(n) { return rowsNow().filter(function (r) { return r.getAttribute('data-project') === n; })[0] || null; }
  /* Pictures the release allows: on each row, only the valid picture of its own entry. */
  function wrongPictures(onair, root) {
    var page = window.CCPage, rel = released(onair);
    return pictures(root || document.body).filter(function (x) {
      var row = x.el.closest && x.el.closest('[data-project]'), n = row && row.getAttribute('data-project');
      var e = rel.filter(function (y) { return y.name === n; })[0], p = e && airPicture(e.picture);
      return !(p && on(page, 'pictures') && x.url === abs(p));
    });
  }
  function scan(label, onair) {
    var rel = released(onair), html = (document.documentElement.outerHTML + ' ' + pageWords()).toLowerCase();
    rel.map(function (x) { return airPicture(x.picture); }).filter(Boolean).forEach(function (p) {
      html = html.split(abs(p).toLowerCase()).join(' ').split(p.toLowerCase()).join(' ');
    });
    var priv = privFields(html);
    check(label + ': no private board text, name or path anywhere in the page', !priv.length, 'leaked: ' + priv.join(', '));
    var bad = wrongPictures(onair);
    check(label + ': no picture but the released one', bad.length === 0, bad.length + ' picture(s)');
    check(label + ': no board file name', html.indexOf('board/') < 0);
  }
  /* The project counts the page shows, outside the on-air title: a title like "2 projects" is not a count. */
  function countOf(onair) {
    var t = readText(document.body, true, '[data-project],[data-line],[data-lines]'), title = onair && typeof onair.title === 'string' ? norm(onair.title) : '';
    /* Rows and lines hold on-air names, which may read like a count. The title is taken out once: a title "1 project" leaves the count. */
    var at = title ? places(t, title, true)[0] : undefined;
    if (at !== undefined) t = t.slice(0, at) + ' | ' + t.slice(at + title.length);
    return countsIn(t, 'projects?');
  }
  function nothing(label) {
    var text = words(document.body);
    check(label + ': no text at all', text === '', 'shows ' + text.length + ' characters');
    check(label + ': no project row', rowsNow().length === 0, rowsNow().length + ' rows');
    var drawn = all('body, body *').filter(function (el) { return !ours(el) && visible(el); })
      .map(function (el) { var why = painted(el); return why ? el.tagName.toLowerCase() + ' ' + why : null; }).filter(Boolean);
    check(label + ': nothing painted (no panel, picture, border or shadow)', drawn.length === 0, drawn.slice(0, 3).join(', '));
    var made = all('html, body, body *').filter(notOurs)
      .map(function (el) { var g = pseudo(el); return g.length ? el.tagName.toLowerCase() + ' ' + g.join(' ') : null; }).filter(Boolean);
    check(label + ': no ::before or ::after content', made.length === 0, made.slice(0, 3).join(', '));
  }
  /* Every row the release asks for, in order, with the state, stale mark, helpers, picture and count of its first valid entry. */
  function verifyAir(label, feed, onair) {
    var page = window.CCPage, want = released(onair), rows = rowsNow(), names = rows.map(function (r) { return r.getAttribute('data-project'); });
    check(label + ': exactly the released rows, in order', same(names, want.map(function (x) { return x.name; })),
      differ(names, want.map(function (x) { return x.name; })));
    var g = groupBy(feed.threads), bad = { state: [], helpers: [], pictures: [] };
    want.forEach(function (x) {
      var row = rowNamed(x.name);
      if (!row) return;
      var ts = g.by.get(x.project) || [], s = projectState(ts), st = projectStale(ts, OPTS), text = words(row), written = text;
      var bare = places(written, 'stale').length - countsIn(written, 'stale').length;
      if (row.getAttribute('data-state') !== s || row.getAttribute('data-stale') !== String(st) || !holds(written, WORD[s], true) || (st ? bare < 1 : bare > 0)) bad.state.push(x.name);
      var forms = (text.match(/\d+ helpers? working|helpers not known/gi) || []);
      if (on(page, 'helpers') && (forms.length !== 1 || norm(forms[0]).toLowerCase() !== helperWords(projectHelpers(ts)))) bad.helpers.push(x.name);
      var p = airPicture(x.picture), urls = pictures(row).map(function (y) { return y.url; });
      var good = on(page, 'pictures') && p && !(REDUCED && /\.gif$/i.test(p)) ? urls.length >= (fileOk(p) ? 1 : 0) && urls.every(function (u) { return u === abs(p); }) : urls.length === 0;
      if (!good) bad.pictures.push(x.name);
    });
    check(label + ': every row has the state, stale mark and state word of its own project', !bad.state.length, 'wrong on ' + bad.state.join(', '));
    if (on(page, 'helpers')) check(label + ': every row shows the helpers text of its own project', !bad.helpers.length, 'wrong on ' + bad.helpers.join(', '));
    check(label + ': every row shows only the picture of its own entry', !bad.pictures.length, 'wrong on ' + bad.pictures.join(', '));
    if (on(page, 'header')) {
      var count = countOf(onair), n = want.length;
      check(label + ': the count matches the release', same(count, [n + (n === 1 ? ' project' : ' projects')]), count.join(', ') || 'no count');
    }
    extraText(label, onair);
  }
  /* The overlay as it first loaded, before the checks draw: nothing unless onair.js releases something,
     never more than it releases, and no board word, from the first moment these checks ran. */
  async function asLoaded(page) {
    await step('overlay as loaded', async function () {
      var sample = /[?&]sample=1/.test(location.search);
      var board = await readBoard(sample);
      if (!board) { if (early) early.stop(); early = null; check('overlay as loaded: the board could be read for this check', false, 'no reading within 12 seconds'); return; }
      /* The page started reading at the same time. Give it one more turn to draw. */
      await wait(1500);
      await settle();
      var rowEls = rowsNow(), fin = { rows: rowEls.map(function (r) { return r.getAttribute('data-project'); }),
        drawn: all('body, body *').filter(function (el) { return !ours(el) && visible(el) && painted(el); }).length,
        made: all('html, body, body *').filter(function (el) { return !ours(el) && pseudo(el).length; }).length,
        pics: pictures(document.body) };
      var src = sample ? 'sample/onair.js' : 'onair.js';
      var r1 = await readHub(src, 'onair'), r2 = r1.skip ? r1 : await readHub(src, 'onair');
      var board2 = await readBoard(sample);
      var got = early ? early.stop() : snapshot();
      early = null;
      var secrets = boardSecrets(board).concat(boardSecrets(board2));
      hidden = uniq(secrets.map(function (s) { return s.value; }));
      if (r1.skip) { skip('overlay as loaded', 'the page does not let the checks read onair.js through its CC.onair'); return; }
      /* A file counts only if it called CC.onair exactly once. */
      var v1 = r1.ok && r1.calls.length === 1 ? r1.calls[0] : undefined, v2 = r2.ok && r2.calls.length === 1 ? r2.calls[0] : undefined;
      if (JSON.stringify(v1) !== JSON.stringify(v2)) { skip('overlay as loaded', 'onair.js changed during the check; run it again'); return; }
      var rel = released(v1), names = rel.map(function (x) { return x.name; });
      var typed = names.concat(v1 && typeof v1.title === 'string' ? [v1.title] : []);
      var paths = [];
      rel.forEach(function (x) { var p = airPicture(x.picture); if (p) paths.push(p, abs(p)); });
      var leak = boardLeaks(got, secrets, typed, paths, base);
      check('overlay as loaded: no private board word in the text', !leak.text.length, 'leaked: ' + uniq(leak.text).join(', '));
      check('overlay as loaded: no private board word in an attribute', !leak.attrs.length, 'leaked: ' + uniq(leak.attrs).join(', '));
      check('overlay as loaded: no private board word in a comment', !leak.comments.length, 'leaked: ' + uniq(leak.comments).join(', '));
      check('overlay as loaded: no private board word in a style or generated content', !leak.styles.length, 'leaked: ' + uniq(leak.styles).join(', '));
      check('overlay as loaded: no board file name', !leak.board);
      if (!rel.length) {
        var said = got.shown.filter(function (t) { return norm(t); });
        check('overlay as loaded: nothing released, so no text at all', !said.length, 'text was shown ' + said.length + ' time(s)');
        check('overlay as loaded: nothing released, so no project row', fin.rows.length === 0, fin.rows.length + ' rows');
        check('overlay as loaded: nothing released, so nothing painted', fin.drawn === 0 && fin.made === 0, fin.drawn + ' painted, ' + fin.made + ' generated');
        check('overlay as loaded: nothing released, so no picture', fin.pics.length === 0, fin.pics.length + ' pictures');
        return;
      }
      check('overlay as loaded: exactly the released rows, in order', same(fin.rows, names), differ(fin.rows, names));
      var extra = got.seen.concat([seenNow()]).map(function (x) { return extraWords(x, v1); }).filter(function (x) { return x.page || x.rows.length; });
      check('overlay as loaded: no text but what the release allows, from the first drawing on', !extra.length, extra.length + ' moment(s) with other words');
      var badPics = wrongPictures(v1, document.body);
      check('overlay as loaded: only released pictures, each on its own row', !badPics.length, badPics.length + ' picture(s)');
      var loads = {};
      for (var li = 0; li < rel.length; li++) {
        var lp = airPicture(rel[li].picture);
        if (lp && !(lp in loads)) loads[lp] = await canLoad(lp, /\.(webm|mp4)$/i.test(lp));
      }
      var lacking = rel.filter(function (x) {
        var p = airPicture(x.picture), row = rowNamed(x.name);
        if (!p || !loads[p] || !on(page, 'pictures') || !row || (REDUCED && /\.gif$/i.test(p))) return false;
        return !pictures(row).some(function (y) { return y.url === abs(p); });
      }).length;
      check('overlay as loaded: every released picture is on its row', !lacking, lacking + ' row(s) without it');
      if (on(page, 'header')) {
        var count = countOf(v1), n = names.length;
        check('overlay as loaded: the count matches the release', same(count, [n + (n === 1 ? ' project' : ' projects')]), count.join(', ') || 'no count');
      }
      /* State and helpers only when the board stood still during the check. */
      var still = !sample && board2 && rel.every(function (x) {
        var a = board.threads.filter(function (t) { return t.project === x.project; }), b = board2.threads.filter(function (t) { return t.project === x.project; });
        return JSON.stringify(a) === JSON.stringify(b);
      });
      if (!still) { skip('overlay as loaded: each row shows the state and helpers of its first valid entry', sample ? 'the sample plays' : 'the board changed during the check'); return; }
      var wrong = [];
      rel.forEach(function (x) {
        var row = rowNamed(x.name);
        if (!row) return;
        var ts = board.threads.filter(function (t) { return t.project === x.project; });
        if (row.getAttribute('data-state') !== projectState(ts)) wrong.push('row ' + (rel.indexOf(x) + 1) + ' state');
        if (on(page, 'helpers') && !holds(words(row), helperWords(projectHelpers(ts)))) wrong.push('row ' + (rel.indexOf(x) + 1) + ' helpers');
      });
      check('overlay as loaded: each row shows the state and helpers of its first valid entry', !wrong.length, 'wrong: ' + wrong.join(', '));
    });
  }
  /* What the lines must be, worked out from the drawings: per shown project (board project and on-air name), its last state. */
  function lineModel() {
    var last = new Map(), lines = [];
    var key = function (x) { return JSON.stringify([x.project, x.name]); };
    return {
      draw: function (feed, onair) {
        var want = released(onair), keys = want.map(key), g = groupBy(feed.threads);
        lines = lines.filter(function (l) { return keys.indexOf(l.key) >= 0; });
        Array.from(last.keys()).forEach(function (k) { if (keys.indexOf(k) < 0) last.delete(k); });
        want.forEach(function (x) {
          var k = key(x), s = projectState(g.by.get(x.project) || []);
          if (last.has(k) && last.get(k) !== s) lines.push({ key: k, text: x.name + ': ' + WORD[s] });
          last.set(k, s);
        });
        lines = lines.slice(-3);
      },
      texts: function () { return lines.map(function (l) { return l.text; }); }
    };
  }
  function lineEls() { return all('[data-line]').filter(notOurs); }
  /* A line read straight through its text, so "<b>Name</b>: Word" in any boxes reads "Name: Word". */
  function lineTexts() { return lineEls().map(straight); }
  /* The colors of the visible text of a name inside an element: one per piece of text that is part of the name. */
  function nameInk(el, name) {
    var out = [], memo = new Map(), want = norm(name);
    if (!el || !want) return out;
    var walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (var n = walk.nextNode(); n; n = walk.nextNode()) {
      var t = norm(n.nodeValue).replace(/:$/, '').trim();
      if (!/[\p{L}\p{N}]/u.test(t) || want.indexOf(t) < 0 || !n.parentElement || ours(n.parentElement) || !textSeen(n, memo)) continue;
      out.push(getComputedStyle(n.parentElement).color);
    }
    return out;
  }
  /* Whether this browser can load one of the check files: a missing file skips its checks instead of failing them. */
  function canLoad(src, clip) {
    return new Promise(function (done) {
      var m = clip ? document.createElement('video') : new Image(), over = false;
      function end(ok) { if (over) return; over = true; if (clip) { m.removeAttribute('src'); m.load(); } done(ok); }
      if (clip) { m.muted = true; m.preload = 'auto'; m.onloadeddata = function () { end(true); }; } else m.onload = function () { end(true); };
      m.onerror = function () { end(false); };
      setTimeout(function () { end(false); }, 3000);
      m.src = src;
    });
  }
  function lineDiff(got, want) { return 'expected ' + (want.join(' / ') || 'no line') + '; ' + differ(got, want); }
  /* A short sign of how a picture looks now: its box and every transform up to its row. A still that drifts changes it. */
  function lookOf(el, stop) {
    if (!el) return null;
    var r = el.getBoundingClientRect(), out = [r.x, r.y, r.width, r.height].map(function (v) { return v.toFixed(2); });
    for (var e = el; e && e.nodeType === 1; e = e.parentElement) {
      var s = getComputedStyle(e);
      out.push(s.transform, s.scale, s.translate, s.rotate, s.objectPosition, s.backgroundPosition, s.backgroundSize);
      if (e === stop) break;
    }
    return out.join('|');
  }
  function pictureEl(row, url) { var p = row ? pictures(row).filter(function (x) { return x.url === abs(url); })[0] : null; return p ? p.el : null; }
  function videoIn(row) { return row ? row.querySelector('video') : null; }
  /* Light or not light, sampled from a list of { t, lit }: the runs it makes. */
  function runs(samples) {
    var out = [];
    samples.forEach(function (s) {
      var last = out[out.length - 1];
      if (last && last.lit === s.lit) last.to = s.t; else out.push({ lit: s.lit, from: s.t, to: s.t });
    });
    return out;
  }
  async function overlay(page) {
    var probe = await Promise.all([canLoad(PIC, false), canLoad(CLIP, true), canLoad(MP4, true), canLoad(GIF, false)]);
    media = { pic: probe[0], clip: probe[1], mp4: probe[2], gif: probe[3] };
    await asLoaded(page);
    var stopWatch = watchPriv();
    await step('overlay empty', async function () {
      check('overlay: the [data-overlay] root is there', !!one('[data-overlay]'));
      page.show(airFeed(), EMPTY, OPTS);
      await settle();
      nothing('overlay, nothing released');
      await wait(600);
      nothing('overlay, nothing released, a moment later');
      scan('overlay, nothing released', EMPTY);
      var cs = getComputedStyle(document.documentElement), bs = getComputedStyle(document.body);
      check('overlay: html background is transparent', clear(cs.backgroundColor) && cs.backgroundImage === 'none', cs.backgroundColor);
      check('overlay: body background is transparent', clear(bs.backgroundColor) && bs.backgroundImage === 'none', bs.backgroundColor);
      check('overlay: color-scheme is not set', !cs.colorScheme || cs.colorScheme === 'normal', 'got ' + cs.colorScheme);
      var cases = [[null, 'no on-air file'], [{ projects: 'x' }, 'a broken on-air file'], [{ title: 'Only a title', projects: [] }, 'a title and no projects'],
        [{ title: null, projects: [{ project: BOARD.Alpha }] }, 'an entry with no on-air name'],
        [{ title: null, projects: [{ project: '', name: 'On Air Blank', picture: PIC }, { project: ' ', name: 'On Air Space', picture: null }] }, 'entries with a blank project']];
      for (var i = 0; i < cases.length; i++) {
        page.show(airFeed(), cases[i][0], OPTS);
        await settle();
        nothing('overlay, ' + cases[i][1]);
        scan('overlay, ' + cases[i][1], cases[i][0]);
      }
    });
    await step('overlay released', async function () {
      var feed = airFeed(), rel = air();
      page.show(feed, rel, OPTS);
      await settle();
      var want = { 'On Air One': ['working', 'false'], 'On Air Two': ['asks', 'false'], 'On Air Three': ['working', 'true'], 'On Air Four': ['unknown', 'true'] };
      var rows = rowsNow();
      var order = rows.map(function (r) { return r.getAttribute('data-project'); }).join('|');
      check('overlay: exactly the 4 released projects', rows.length === 4, rows.length + ' rows');
      check('overlay: in the order of the on-air file', order === 'On Air One|On Air Two|On Air Three|On Air Four', differ(order.split('|'), ['On Air One', 'On Air Two', 'On Air Three', 'On Air Four']));
      Object.keys(want).forEach(function (name) {
        var el = rowNamed(name);
        check('overlay: ' + name + ' is visible', visible(el) && onScreen(el));
        check('overlay: ' + name + ' shows its name', el && holds(el, name));
        check('overlay: ' + name + ' state is ' + want[name][0], el && el.getAttribute('data-state') === want[name][0], el ? 'got ' + known(el.getAttribute('data-state'), MARKS) : 'missing');
        check('overlay: ' + name + ' stale is ' + want[name][1], el && el.getAttribute('data-stale') === want[name][1], el ? 'got ' + known(el.getAttribute('data-stale'), MARKS) : 'missing');
        check('overlay: ' + name + ' says ' + WORD[want[name][0]], el && holds(el, WORD[want[name][0]], true));
      });
      verifyAir('overlay, released', feed, rel);
      var asking = rowNamed('On Air Two');
      check('overlay: the row that asks has data-ping="true"', !!asking && asking.getAttribute('data-ping') === 'true', asking ? asking.getAttribute('data-ping') : 'missing');
      var pinged = rows.filter(function (r) { return r !== asking && r.hasAttribute('data-ping'); });
      check('overlay: rows that do not ask have no data-ping', !pinged.length, pinged.length + ' row(s) with data-ping');
      if (on(page, 'header')) {
        check('overlay: the count says 4 projects', has(document.body, '4 projects'));
        check('overlay: the title is shown', has(document.body, 'Check board'));
      } else skip('overlay: header', 'the header piece is off');
      if (on(page, 'helpers')) {
        check('overlay: One reads 1 helper working', has(rowNamed('On Air One'), '1 helper working'));
        check('overlay: Two has a thread with no helper list: helpers not known', has(rowNamed('On Air Two'), 'helpers not known'));
        check('overlay: Four has no report: helpers not known', has(rowNamed('On Air Four'), 'helpers not known'));
      } else skip('overlay: helpers', 'the helpers piece is off');
      var pics = pictures(document.body);
      if (on(page, 'pictures')) {
        var row = rowNamed('On Air One');
        var inOne = pics.filter(function (x) { return x.el.closest('[data-project]') === row; });
        check('overlay: One shows its released picture', inOne.length >= (media.pic ? 1 : 0) && inOne.every(function (x) { return x.url === abs(PIC); }),
          inOne.length + ' picture(s) in its row');
        check('overlay: rows with no released picture show none', pics.length === inOne.length, pics.length + ' pictures in all');
        var img = inOne.map(function (x) { return x.el; }).filter(function (el) { return el.tagName === 'IMG'; })[0];
        for (var i = 0; img && i < 20 && !(img.complete && img.naturalWidth > 0); i++) await wait(100);
        if (img && media.pic) check('overlay: the released picture loaded and is visible', img.complete && img.naturalWidth > 0 && visible(img));
      } else check('overlay: no picture while the pictures piece is off', pics.length === 0, pics.length + ' pictures');
      scan('overlay, released', rel);
      await wait(800);
      scan('overlay, released, a moment later', rel);
    });
    await step('overlay same name twice', async function () {
      var feed = airFeed(), rel = { title: null, projects: [
        { project: '', name: 'On Air One', picture: PIC2 },
        { project: '   ', name: 'On Air Blank', picture: PIC2 },
        { project: BOARD.Alpha, name: 'On Air One', picture: PIC },
        { project: BOARD.Bravo, name: 'On Air One', picture: PIC2 },
        { project: BOARD.Charlie, name: 'On Air Dots', picture: 'pictures/../' + PIC },
        { project: BOARD.Delta, name: 'On Air Far', picture: 'checks/game-backdrop.svg' }] };
      page.show(feed, rel, OPTS);
      await settle();
      var ones = rowsNow().filter(function (r) { return r.getAttribute('data-project') === 'On Air One'; });
      check('overlay: two entries with the same name show one row', ones.length === 1, ones.length + ' rows named On Air One');
      check('overlay: and that row is the first valid entry', !!ones[0] && ones[0].getAttribute('data-state') === 'working', ones[0] ? ones[0].getAttribute('data-state') : 'none');
      if (on(page, 'helpers')) check('overlay: the row of a repeated name shows the helpers of its first valid entry', !!ones[0] &&
        holds(ones[0], '1 helper working') && !holds(ones[0], 'helpers not known'));
      check('overlay: an entry with a blank project does not count', !rowNamed('On Air Blank') && !!ones[0] && ones[0].getAttribute('data-state') === 'working' &&
        (!on(page, 'pictures') || pictures(ones[0]).every(function (x) { return x.url === abs(PIC); })));
      if (on(page, 'pictures')) check('overlay: a picture path with .. or outside the picture folders shows no picture',
        !pictures(rowNamed('On Air Dots') || document.createElement('i')).length && !pictures(rowNamed('On Air Far') || document.createElement('i')).length);
      verifyAir('overlay, the same name twice', feed, rel);
      scan('overlay, the same name twice', rel);
    });
    if (!on(page, 'pictures')) skip('overlay: a clip', 'the pictures piece is off');
    else if (!media.clip) skip('overlay: a clip', 'sample/pictures/iron-meridian.webm could not be loaded here');
    else await step('overlay clip', async function () {
      var rel = air([{ project: BOARD.Alpha, name: 'On Air One', picture: CLIP }, 'two']);
      page.show(airFeed(), EMPTY, OPTS);
      page.show(airFeed(), rel, OPTS);
      await settle();
      var row = rowNamed('On Air One'), v = videoIn(row);
      check('overlay: a released clip is shown as a video', !!v);
      if (v) {
        check('overlay: the clip is muted', v.muted === true);
        check('overlay: the clip has no controls', !v.controls && !v.hasAttribute('controls'));
        check('overlay: the clip loops and plays inline', v.loop === true && v.hasAttribute('playsinline'));
        var urls = pictures(row).map(function (x) { return x.url; });
        check('overlay: the clip is the released file', urls.length >= 1 && urls.every(function (u) { return u === abs(CLIP); }), urls.length + ' picture(s) in its row');
        if (!REDUCED) check('overlay: the clip has autoplay', v.autoplay === true && v.hasAttribute('autoplay'));
        await wait(900);
        v = videoIn(rowNamed('On Air One'));
        if (!REDUCED) check('overlay: the clip is visible and plays', !!v && visible(v) && onScreen(v) && !v.paused && v.currentTime > 0,
          v ? (visible(v) ? '' : 'not visible, ') + (v.paused ? 'paused at ' : 'at ') + v.currentTime.toFixed(2) + ' s' : 'gone');
        else check('overlay: with reduced motion the clip has no autoplay and shows its first frame, paused', !!v && visible(v) && !v.autoplay &&
          v.paused && v.currentTime === 0 && v.readyState >= 2, v ? 'autoplay ' + v.autoplay + ', paused ' + v.paused + ' at ' + v.currentTime.toFixed(2) + ' s, ready ' + v.readyState : 'gone');
        check('overlay: the clip stays muted', !!v && v.muted === true);
        var t1 = v ? v.currentTime : 0;
        page.show(airFeed(), rel, OPTS);
        await settle();
        var v2 = videoIn(rowNamed('On Air One'));
        check('overlay: a redraw keeps the same video element', !!v2 && v2 === v);
        if (!REDUCED) check('overlay: a redraw does not start the clip over', !!v2 && !v2.paused && v2.currentTime >= t1 - 0.05,
          v2 ? 'at ' + v2.currentTime.toFixed(2) + ' s after ' + t1.toFixed(2) + ' s' : 'gone');
        check('overlay: the clip stays muted after a redraw', !!v2 && v2.muted === true);
      }
      scan('overlay, a clip', rel);
    });
    await step('overlay motion', async function () {
      /* One row with a short .mp4 clip, one that asks, one with a still. The ask row flashes from its first drawing. */
      var rel = { title: null, projects: [{ project: BOARD.Alpha, name: 'On Air One', picture: MP4 },
        { project: BOARD.Bravo, name: 'On Air Two', picture: null }, { project: BOARD.Charlie, name: 'On Air Three', picture: PIC }] };
      var ask = colorOf('var(--cc-ask)'), ink = colorOf('var(--cc-ink)');
      page.show(airFeed({ two: 'working' }), EMPTY, OPTS);
      var t0 = performance.now(), samples = [], redrawn = false, d1 = null, d2 = null, muted = true, vid0 = null, pic0 = null;
      var helpTwo = helperWords(projectHelpers(airFeed().threads.filter(function (x) { return x.project === BOARD.Bravo; })));
      page.show(airFeed(), rel, OPTS);
      var end = REDUCED ? 1500 : 3500;
      while (performance.now() - t0 < end) {
        var t = performance.now() - t0;
        if (!redrawn && t > 1200) { redrawn = true; page.show(airFeed(), rel, OPTS); }
        var row = rowNamed('On Air Two'), rw = row ? words(row) : '';
        samples.push({ t: t, lit: !!row && getComputedStyle(row).backgroundColor === ask,
          said: !!row && visible(row) && holds(rw, 'On Air Two') && holds(rw, 'Needs you', true) && (!on(page, 'helpers') || holds(rw, helpTwo)) });
        var three = rowNamed('On Air Three');
        if (!vid0 && t > 100) { vid0 = videoIn(rowNamed('On Air One')); pic0 = pictureEl(three, PIC); }
        if (d1 === null && t > 100) d1 = lookOf(pictureEl(three, PIC), three);
        if (d2 === null && t > 1100) d2 = lookOf(pictureEl(three, PIC), three);
        var vv = videoIn(rowNamed('On Air One'));
        if (vv && !vv.muted) muted = false;
        await wait(30);
      }
      var R = runs(samples);
      if (!REDUCED) {
        var flash = R.length >= 7 && R.slice(0, 7).every(function (r, i) { return r.lit === (i % 2 === 0); }) &&
          R.slice(1, 6).every(function (r, i) { var len = R[i + 2].from - r.from; return len >= 250 && len <= 750; }) && R[1].from >= 250 && R[1].from <= 750;
        var desc = R.map(function (r) { return (r.lit ? 'lit ' : 'not ') + Math.round(r.from) + '-' + Math.round(r.to); }).join(', ');
        check('overlay: the row that asks flashes three times, half a second lit and half a second not', flash, desc);
        check('overlay: the flashing ends within 3 seconds and the row stays lit', R.length === 7 && R[6].lit && R[6].from <= 3300, desc);
        check('overlay: every word stays shown while the row flashes', samples.every(function (s) { return s.said; }));
      } else {
        check('overlay: with reduced motion the row that asks is lit at once and never flashes', samples.every(function (s) { return s.lit; }),
          samples.filter(function (s) { return !s.lit; }).length + ' of ' + samples.length + ' moments not lit');
      }
      var lit = rowNamed('On Air Two');
      check('overlay: after its flashes, the row that asks stays lit in --cc-ask', !!lit && getComputedStyle(lit).backgroundColor === ask,
        (lit ? getComputedStyle(lit).backgroundColor : 'missing') + ' vs ' + ask);
      var nameColors = nameInk(lit, 'On Air Two');
      check('overlay: the row that asks has --cc-ink text', !!lit && getComputedStyle(lit).color === ink && nameColors.length > 0 &&
        nameColors.every(function (x) { return x === ink; }), !lit ? 'missing' : getComputedStyle(lit).color !== ink ? 'the row text has another color' :
        nameColors.length ? 'the name has another color' : 'no visible name');
      if (!REDUCED) {
        page.show(airFeed(), rel, OPTS);
        var after = [], t1 = performance.now();
        while (performance.now() - t1 < 900) { var r2 = rowNamed('On Air Two'); after.push(!!r2 && getComputedStyle(r2).backgroundColor === ask); await wait(40); }
        check('overlay: a redraw does not start the flash again', after.every(Boolean), after.filter(function (x) { return !x; }).length + ' moments not lit after a redraw');
      }
      if (on(page, 'pictures')) {
        var v = videoIn(rowNamed('On Air One'));
        if (media.mp4) check('overlay: a redraw keeps the same .mp4 video element', !!v && v === vid0);
        if (media.pic) check('overlay: a redraw keeps the same picture element of a still', !!pic0 && pic0 === pictureEl(rowNamed('On Air Three'), PIC));
        else skip('overlay: a still drifts, or stays still with reduced motion', 'sample/pictures/foundry-props.jpg could not be loaded here');
        if (!media.mp4) skip('overlay: the .mp4 clip plays, loops, or shows its first frame with reduced motion', 'sample/pictures/check-clip.mp4 could not be loaded here');
        if (!REDUCED) {
          if (media.mp4) check('overlay: an .mp4 clip is shown as a video that plays', !!v && visible(v) && v.autoplay && !v.paused && v.currentTime > 0,
            v ? (v.paused ? 'paused' : 'playing') + ' at ' + v.currentTime.toFixed(2) + ' s' : 'no video');
          if (media.mp4) check('overlay: the clip loops: it still plays after its end', !!v && v.loop && !v.ended && !v.paused, v ? 'ended ' + v.ended + ', paused ' + v.paused : 'no video');
          if (media.pic) check('overlay: a still drifts slowly', d1 !== null && d2 !== null && d1 !== d2, d1 === null ? 'no still found' : 'it did not move in one second');
        } else {
          if (media.mp4) check('overlay: with reduced motion the .mp4 clip shows its first frame, paused', !!v && visible(v) && !v.autoplay && v.paused && v.currentTime === 0 && v.readyState >= 2,
            v ? 'autoplay ' + v.autoplay + ', paused ' + v.paused + ' at ' + v.currentTime.toFixed(2) + ' s, ready ' + v.readyState : 'no video');
          if (media.pic) check('overlay: with reduced motion a still does not move', d1 !== null && d1 === d2, d1 === null ? 'no still found' : 'it moved');
        }
        check('overlay: the .mp4 clip stays muted the whole time', !!v && muted && v.muted);
      }
      page.show(airFeed({ two: 'working' }), rel, OPTS);
      await settle();
      var gone = rowNamed('On Air Two');
      check('overlay: a row that stops asking loses data-ping and the ask color', !!gone && !gone.hasAttribute('data-ping') &&
        getComputedStyle(gone).backgroundColor !== ask, gone ? 'data-ping ' + known(gone.getAttribute('data-ping'), MARKS) + ', ' + getComputedStyle(gone).backgroundColor : 'missing');
      scan('overlay, motion', rel);
    });
    if (on(page, 'pictures') && REDUCED) await step('overlay gif', async function () {
      if (!media.gif) { skip('overlay: with reduced motion a .gif shows its first frame on a canvas', 'sample/pictures/check-anim.gif is not there'); return; }
      var rel = air([{ project: BOARD.Alpha, name: 'On Air One', picture: GIF }]);
      page.show(airFeed(), EMPTY, OPTS);
      page.show(airFeed(), rel, OPTS);
      await settle();
      await wait(300);
      var row = rowNamed('On Air One');
      var moving = row ? pictures(row).filter(function (x) { return x.url === abs(GIF); }).length : 0;
      var still = row ? inside(row, 'canvas').filter(function (c) { return visible(c) && c.width > 0 && c.height > 0; }).length : 0;
      check('overlay: with reduced motion a .gif shows its first frame on a canvas', !!row && !moving && still >= 1,
        !row ? 'no row' : moving ? 'the moving .gif itself is shown' : 'no canvas with the first frame');
      scan('overlay, a gif', rel);
    });
    await step('overlay names like counts', async function () {
      /* A title "1 project" next to the count "1 project", an on-air name "Work" next to "1 helper working",
         and a row named "2 projects": all allowed, none of them a count. */
      var a = { title: '1 project', projects: [{ project: BOARD.Alpha, name: 'Work', picture: null }] };
      page.show(airFeed(), EMPTY, OPTS);
      page.show(airFeed(), a, OPTS);
      await settle();
      verifyAir('overlay, a title that reads like a count', airFeed(), a);
      scan('overlay, a title that reads like a count', a);
      var b = { title: null, projects: [{ project: BOARD.Alpha, name: '2 projects', picture: null }, { project: BOARD.Bravo, name: 'Helper', picture: null }] };
      page.show(airFeed(), EMPTY, OPTS);
      page.show(airFeed(), b, OPTS);
      await settle();
      verifyAir('overlay, names that read like counts', airFeed(), b);
      scan('overlay, names that read like counts', b);
    });
    await step('overlay withdraw', async function () {
      page.show(airFeed(), air(), OPTS);
      page.show(airFeed(), air(['one', 'three', 'four']), OPTS);
      await settle();
      check('overlay: a withdrawn project is gone at once', !rowNamed('On Air Two') && !has(document.body, 'On Air Two'));
      scan('overlay, after one was withdrawn', air(['one', 'three', 'four']));
      var ren = air(['one', { project: BOARD.Charlie, name: 'On Air Renamed', picture: null }, 'four']);
      page.show(airFeed(), ren, OPTS);
      await settle();
      check('overlay: a renamed project is gone under its old name', !has(document.body, 'On Air Three'));
      check('overlay: and shown under its new name', !!rowNamed('On Air Renamed'));
      scan('overlay, after a rename', ren);
    });
    if (!on(page, 'lines')) skip('overlay: lines', 'the lines piece is off');
    else await step('overlay lines', async function () {
      var M = lineModel(), wrong = {}, invisible = [];
      var note = function (name, ok, detail) { if (!wrong[name]) wrong[name] = []; if (!ok) wrong[name].push(detail); };
      async function draw(feed, onair, name) {
        page.show(feed, onair, OPTS);
        M.draw(feed, onair);
        await settle();
        var got = lineTexts(), want = M.texts();
        if (name) note(name, same(got, want), lineDiff(got, want));
        lineEls().forEach(function (l) {
          if (!visible(l) || !onScreen(l) || !l.closest('[data-lines]')) invisible.push('a line that is hidden or outside [data-lines]');
        });
        if (all('[data-lines]').filter(notOurs).length > 1) invisible.push('more than one [data-lines] list');
        scan('overlay, lines', onair);
      }
      var S = [{}, { two: 'done' }, { two: 'done', three: 'stuck' }, { one: 'done', two: 'done', three: 'stuck' },
        { one: 'done', two: 'working', three: 'stuck' }, { one: 'done', two: 'working', three: 'done' }];
      await draw(airFeed(), EMPTY);
      await draw(airFeed(S[0]), air(), 'overlay: no line for the first drawing');
      /* The first change: a new line slides in from below, unless reduced motion. */
      page.show(airFeed(S[1]), air(), OPTS);
      M.draw(airFeed(S[1]), air());
      var nl = lineEls().pop(), top0 = nl ? nl.getBoundingClientRect().top : null;
      await wait(350);
      var nl2 = lineEls().pop(), top1 = nl2 ? nl2.getBoundingClientRect().top : null;
      if (!REDUCED) check('overlay: a new line slides in from below', top0 !== null && top1 !== null && top0 - top1 > 2,
        top0 === null ? 'no line' : 'it moved ' + (top0 - top1).toFixed(1) + ' px up');
      else check('overlay: with reduced motion a new line does not slide', top0 !== null && top1 !== null && Math.abs(top0 - top1) < 0.5,
        top0 === null ? 'no line' : 'it moved ' + (top0 - top1).toFixed(1) + ' px');
      note('overlay: the newest 3 changes, newest at the bottom', same(lineTexts(), M.texts()), lineDiff(lineTexts(), M.texts()));
      for (var k = 2; k < S.length; k++) await draw(airFeed(S[k]), air(), 'overlay: the newest 3 changes, newest at the bottom');
      var wantLines = M.texts();
      lineEls().forEach(function (l, i) {
        var nm = l.querySelector('[data-line-name]'), w = wantLines[i] || '', name = w.slice(0, Math.max(0, w.lastIndexOf(': '))), n = 0;
        for (var c = 0; c < name.length; c++) n += name.charCodeAt(c);
        var tok = '--cc-chat-' + (n % 6 + 1), want = colorOf('var(' + tok + ')'), ink = nameInk(nm, name);
        check('overlay: line ' + (i + 1) + ' holds its name in [data-line-name]', !!nm && !!name && straight(nm).replace(/:\s*$/, '') === name, nm ? 'another name' : 'missing');
        check('overlay: line ' + (i + 1) + ' shows its name in ' + tok, ink.length > 0 && ink.every(function (x) { return x === want; }), ink.length ? 'another color' : 'no visible name');
      });
      await draw(airFeed(S[5]), air(), 'overlay: a drawing with no change adds no line');
      await draw(airFeed(S[5]), air(['one', 'three', 'four']), 'overlay: a withdrawal keeps the lines of the other projects');
      note('overlay: a withdrawn project leaves no line and no row', !has(document.body, 'On Air Two'), lineTexts().length + ' line(s)');
      await draw(airFeed({ one: 'done', two: 'done', three: 'done' }), air(), 'overlay: a project released again starts with no line');
      var other = { project: BOARD.Delta, name: 'On Air Three', picture: null };
      await draw(airFeed(S[5]), air(['one', 'two', other, 'four']), 'overlay: a new project under an old name starts with no line');
      note('overlay: a new project under an old name starts with no line', lineTexts().every(function (l) { return l.indexOf('On Air Three') !== 0; }), lineTexts().length + ' line(s)');
      await draw(airFeed(S[5]), air(['one', { project: BOARD.Charlie, name: 'On Air Renamed', picture: null }, 'four']), 'overlay: a renamed project leaves no trace of its old name');
      note('overlay: a renamed project leaves no trace of its old name', !has(document.body, 'On Air Three'), lineTexts().length + ' line(s)');
      check('overlay: the renamed project is shown under its new name', !!rowNamed('On Air Renamed'));
      /* Two shown projects whose names, joined with one character, would read the same. */
      var J = P('project', 'J'), jfeed = function (a, b) { return { sample: false, events: [], threads: [airThread('oj1', J, a, {}), airThread('oj2', J + '\u0001F', b, {})] }; };
      var j1 = { title: null, projects: [{ project: J, name: 'F\u0001G', picture: null }] }, j2 = { title: null, projects: [{ project: J + '\u0001F', name: 'G', picture: null }] };
      await draw(jfeed('working', 'working'), EMPTY);
      await draw(jfeed('working', 'working'), j1);
      await draw(jfeed('done', 'working'), j1);
      await draw(jfeed('done', 'working'), j2, 'overlay: two shown projects never share their history, whatever their names hold');
      Object.keys(wrong).forEach(function (name) { check(name, !wrong[name].length, wrong[name].slice(0, 2).join('; ')); });
      check('overlay: every line is visible, inside one [data-lines] list', !invisible.length, invisible.length + ' time(s): ' + uniq(invisible).join(', '));
      page.show(airFeed(S[5]), EMPTY, OPTS);
      await settle();
      nothing('overlay, after everything was withdrawn');
      scan('overlay, after everything was withdrawn', EMPTY);
      await wait(600);
      nothing('overlay, after everything was withdrawn, a moment later');
      scan('overlay, after everything was withdrawn, a moment later', EMPTY);
    });
    if (!on(page, 'lines')) skip('overlay: chat colors', 'the lines piece is off');
    else await step('overlay chat colors', async function () {
      /* Six names whose character codes give all six chat colors, in every look. */
      var names = ['Chat A', 'Chat B', 'Chat C', 'Chat D', 'Chat E', 'Chat F'];
      var feedC = function (n) { return { sample: false, events: [], threads: names.map(function (x, i) { return airThread('ol' + i, P('project', 'L' + i), i < n ? 'done' : 'working', {}); }) }; };
      var relC = { title: null, projects: names.map(function (x, i) { return { project: P('project', 'L' + i), name: x, picture: null }; }) };
      var start = document.documentElement.getAttribute('data-look');
      for (var i = 0; i < page.looks.length; i++) {
        var id = page.looks[i], bad = 0, lost = 0, tokens = [];
        page.setLook(id);
        page.show(feedC(0), EMPTY, OPTS);
        page.show(feedC(0), relC, OPTS);
        for (var n = 1; n <= 6; n++) {
          page.show(feedC(n), relC, OPTS);
          if (n !== 3 && n !== 6) continue;
          await settle();
          /* The newest 3: Chat A to C after three changes, Chat D to F after six. */
          var ls = lineEls();
          if (ls.length !== 3) lost++;
          names.slice(n - 3, n).forEach(function (name, k) {
            var l = ls[k], nm = l ? l.querySelector('[data-line-name]') : null, sum = 0;
            for (var c = 0; c < name.length; c++) sum += name.charCodeAt(c);
            var tok = sum % 6 + 1, ink = nameInk(nm, name);
            if (!l || !visible(l) || straight(l) !== name + ': Done' || !nm || straight(nm).replace(/:\s*$/, '') !== name) { lost++; return; }
            if (!ink.length || !ink.every(function (x) { return x === colorOf('var(--cc-chat-' + tok + ')'); })) { bad++; return; }
            if (tokens.indexOf(tok) < 0) tokens.push(tok);
          });
        }
        check('overlay: in look ' + id + ', all six chat lines are shown, each with its visible name', !lost, lost + ' line(s) missing, hidden or not as expected');
        check('overlay: in look ' + id + ', every chat line has its --cc-chat color', !bad && tokens.length === 6,
          bad ? bad + ' name(s) in another color' : 'only ' + tokens.length + ' of the 6 colors seen');
      }
      page.setLook(start || page.looks[0]);
      page.show(feedC(0), EMPTY, OPTS);
      await settle();
    });
    await step('overlay pieces that are off', async function () {
      page.show(airFeed(), EMPTY, OPTS);
      page.show(airFeed(), air(), OPTS);
      page.show(airFeed({ two: 'done' }), air(), OPTS);
      await settle();
      var body = words(document.body);
      if (!on(page, 'header')) check('overlay: with the header piece off, no title and no count', !countsIn(body, 'projects?').length && !holds(body, 'Check board'));
      if (!on(page, 'helpers')) check('overlay: with the helpers piece off, no helpers text', !/\d+ helpers? working|helpers not known/i.test(body));
      if (!on(page, 'lines')) check('overlay: with the lines piece off, no chat lines', !all('[data-line],[data-lines]').filter(notOurs).length && !holds(body, 'On Air Two: Done'));
      if (!on(page, 'pictures')) check('overlay: with the pictures piece off, no picture', !pictures(document.body).length);
      scan('overlay, pieces that are off', air());
    });
    await step('overlay text stays text', async function () {
      var odd = { title: '<b data-cc-xss="5">x</b>', projects: [{ project: BOARD.Alpha, name: '<img src="y" data-cc-xss="6">', picture: null }] };
      page.show(airFeed(), odd, OPTS);
      await settle();
      scan('overlay, odd text', odd);
      check('text stays text: no HTML from the on-air file is built', all('[data-cc-xss]').length === 0);
      check('text stays text: the on-air name is shown as written', words(document.body).indexOf('<img src="y" data-cc-xss="6">') >= 0);
    });
    await sampleLabel(page, airFeed, air());
    await looks(page, function () {
      page.show(airFeed(), EMPTY, OPTS);
      page.show(airFeed(), air(), OPTS);
      page.show(airFeed({ two: 'done' }), air(), OPTS);
    }, '[data-overlay]', air());
    await width(function () { page.show(airFeed(), air(), OPTS); });
    await step('overlay last drawing', async function () { await settle(); scan('overlay, the last drawing', air()); });
    var hits = stopWatch();
    check('overlay: no private board text showed up at any moment, also between the checks', !hits.length, hits.slice(0, 4).join('; '));
    check('overlay: every clip stayed muted at every moment', clips.count() === 0, 'not muted in ' + clips.since(0).length + ' step(s)');
  }

  /* ---------- report ---------- */
  function report() {
    results.forEach(function (r) { r.detail = safe(redact(r.detail)); });
    var skipped = results.filter(function (r) { return r.skipped; }).length;
    var passed = results.filter(function (r) { return r.ok && !r.skipped; }).length;
    var failed = results.filter(function (r) { return !r.ok; }).length;
    window.CC_CHECKS = { done: true, passed: passed, failed: failed, skipped: skipped, reduced_motion: REDUCED, results: results };
    var box = document.createElement('section');
    box.setAttribute('data-check-results', '');
    box.setAttribute('style', 'position:fixed;inset:12px;z-index:2147483647;overflow:auto;background:#fff;color:#111;' +
      'font:14px/1.4 Arial,sans-serif;padding:16px;border:3px solid ' + (failed ? '#b00020' : '#0a7a2f'));
    var h = document.createElement('h2');
    h.textContent = 'Checks: ' + passed + ' passed, ' + failed + ' failed, ' + skipped + ' skipped' + (REDUCED ? ' (reduced motion)' : '');
    box.appendChild(h);
    var list = document.createElement('ol');
    results.slice().sort(function (a, b) { return a.ok - b.ok; }).forEach(function (r) {
      var li = document.createElement('li');
      li.textContent = (r.skipped ? 'SKIP ' : r.ok ? 'PASS ' : 'FAIL ') + r.name + (r.detail ? ' (' + r.detail + ')' : '');
      if (!r.ok) li.style.color = '#b00020';
      list.appendChild(li);
    });
    box.appendChild(list);
    document.body.appendChild(box);
    if (window.console) console.log('CC_CHECKS ' + passed + ' passed, ' + failed + ' failed, ' + skipped + ' skipped');
  }

  async function run() {
    /* The page loads these checks before it starts. Give it up to 15 seconds to define CCPage, then a second to read its files. */
    for (var i = 0; i < 150 && !window.CCPage; i++) await wait(100);
    var page = window.CCPage;
    if (!page) { check('page object: window.CCPage is defined', false, 'window.CCPage is missing'); report(); return; }
    await wait(1000);
    START_LOOK = document.documentElement.getAttribute('data-look');
    check('page object: the page loads checks/page-checks.js before it draws anything', !DRAWN_BEFORE,
      'the page had drawn before the checks loaded, so its first paint was not watched');
    watchLoads();
    await common(page);
    if (page.kind === 'popout') await popout(page);
    if (page.kind === 'overlay') await overlay(page);
    await step('local files', localOnly);
    report();
  }

  window.CC_CHECKS = { done: false };
  /* The overlay is watched from the moment this file runs, before the page draws, so a board word shown for a moment is caught too.
     The first look is the page as written in overlay.html: its fixed text is not a leak. */
  clips = watchClips();
  if (OVERLAY_FILE || (window.CCPage && window.CCPage.kind === 'overlay')) {
    base = snapshot();
    early = watchEarly();
    /* Loaded in the head, the checks see the rest of overlay.html once it is read. It counts as the page's own text while nothing is drawn yet. */
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () {
      if (document.querySelector(DRAWN)) return;
      var more = snapshot();
      Object.keys(base).forEach(function (k) { base[k] = base[k].concat(more[k]); });
    });
  }
  var go = function () {
    setTimeout(function () { run().catch(function (e) { check('checks ran', false, e && e.message); report(); }); }, 300);
  };
  if (document.readyState === 'complete') go(); else window.addEventListener('load', go);
})();
