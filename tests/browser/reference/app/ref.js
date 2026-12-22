/* Bare reference pages for testing checks/page-checks.js. Not the product.
   ?bug=<name> switches on one deliberate fault, so a test can prove the checks catch it.
   ?alt=<name> builds the same page another correct way (split names, names in display: contents, a frozen hub,
   a saved look in another form): the checks must still pass. */
(function () {
  'use strict';
  var q = new URLSearchParams(location.search);
  var KIND = document.body.dataset.kind;
  var BUG = q.get('bug') || '';
  var ALT = q.get('alt') || '';
  var WORD = { working: 'Working', asks: 'Needs you', done: 'Done', stuck: 'Stuck', unknown: 'Not known' };
  var STILL = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var hub = window.CC = window.CC || {};
  /* A call counts for the script that is running at that moment. */
  ['onair', 'settings', 'looks'].forEach(function (k) {
    hub[k] = function (v) { var s = document.currentScript; if (s && s.ccRec && s.ccKey === k) s.ccRec.push(v); };
  });
  if (ALT === 'frozen-hub') { Object.freeze(hub); Object.defineProperty(window, 'CC', { value: hub, writable: false, configurable: false }); }

  /* Load one file, with its own record and a 2 second limit. It counts only if it called its function exactly once. */
  function load(src, key) {
    return new Promise(function (ok) {
      var s = document.createElement('script'), over = false;
      s.ccRec = []; s.ccKey = key;
      function end(v) { if (over) return; over = true; s.remove(); ok(v); }
      s.onload = function () {
        if (BUG === 'onair-twice' && key === 'onair' && s.ccRec.length) end(s.ccRec[s.ccRec.length - 1]);
        else end(s.ccRec.length === 1 ? s.ccRec[0] : undefined);
      };
      s.onerror = function () { end(undefined); };
      if (BUG !== 'keep-on-stall') setTimeout(function () { end(undefined); }, 2000);
      s.src = src + '?t=' + Date.now();
      document.head.appendChild(s);
    });
  }
  function el(tag, attrs, text) {
    var e = document.createElement(tag);
    for (var k in attrs || {}) if (attrs[k] !== null && attrs[k] !== undefined) e.setAttribute(k, attrs[k]);
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }
  /* Put these children in this order, moving as few as possible, so nothing that stays starts over. */
  function place(parent, kids) {
    Array.prototype.slice.call(parent.children).forEach(function (c) { if (kids.indexOf(c) < 0) c.remove(); });
    kids.forEach(function (k, i) { if (parent.children[i] !== k) parent.insertBefore(k, parent.children[i] || null); });
  }
  function setText(e, t) { if (e.textContent !== t) e.textContent = t; }

  /* ----- states and ages ----- */
  function state(s) { return WORD[s] ? s : 'unknown'; }
  function toolOf(v) { return typeof v === 'string' && v.trim() ? v.trim() : null; }
  function age(t, now) {
    if (t.seen_at) return Math.max(0, (now - Date.parse(t.seen_at)) / 1000);
    if (typeof t.seen_sec === 'number') return t.seen_sec;
    return null;
  }
  function ageWords(a) {
    if (a === null) return 'age not known';
    if (a < 60) return 'just now';
    if (a < 3600) return Math.floor(a / 60) + ' min ago';
    return Math.floor(a / 3600) + ' h ago';
  }
  function stale(a, o) { return a === null || a > o.stale_min * 60; }
  function projectState(ts) {
    var s = ts.map(function (t) { return state(t.state); });
    if (!s.length) return 'unknown';
    if (s.indexOf('asks') >= 0) return 'asks';
    if (s.indexOf('stuck') >= 0) return 'stuck';
    if (s.indexOf('working') >= 0) return 'working';
    if (s.every(function (x) { return x === 'done'; })) return 'done';
    return 'unknown';
  }
  function projectStale(ts, o) {
    var known = ts.map(function (t) { return age(t, o.now); }).filter(function (a) { return a !== null; });
    if (!known.length) return true;
    return Math.min.apply(null, known) > o.stale_min * 60;
  }
  function helperWords(list) {
    if (BUG === 'zero-helpers' && list === null) return '0 helpers working';
    if (!Array.isArray(list)) return 'helpers not known';
    var n = list.filter(function (h) { return h && h.state === 'working'; }).length;
    return n === 1 ? '1 helper working' : n + ' helpers working';
  }
  function projectHelpers(ts) {
    if (!ts.length || ts.some(function (t) { return !Array.isArray(t.helpers); })) return null;
    return ts.reduce(function (a, t) { return a.concat(t.helpers); }, []);
  }
  function group(feed) {
    var order = [], by = new Map();
    (feed && feed.threads || []).forEach(function (t) {
      if (!by.has(t.project)) { by.set(t.project, []); order.push(t.project); }
      by.get(t.project).push(t);
    });
    return { order: order, by: by, get: function (n) { return by.get(n) || []; } };
  }
  /* Two texts as one key, never joined into one text: "a" + "b c" must differ from "a b" + "c". */
  function pair(a, b, bug) { return BUG === bug ? a + '\u0001' + b : JSON.stringify([a, b]); }

  /* ----- looks ----- */
  var LOOKS = ['blaze'], settings = { name: 'Swarm Cam', look: 'blaze', stale_min: 10, refresh_sec: 3,
    pieces: { popout: ['needs-you', 'rooms', 'traffic', 'queue', 'air-preview', 'float'], overlay: ['header', 'helpers', 'pictures', 'lines'] },
    overlay: { corner: 'top-left', x: 0, y: 0, width: 460 } };
  /* The pop-out saves a look only when the person picks one. */
  function setLook(id, picked) {
    if (LOOKS.indexOf(id) < 0) return;
    document.documentElement.setAttribute('data-look', id);
    var stored = ALT === 'v1-look' ? 'v1:' + id : ALT === 'index-look' ? String(LOOKS.indexOf(id)) : id;
    if (KIND === 'popout' && picked && BUG !== 'look-not-saved') { try { localStorage.setItem('cc-look', stored); } catch (e) { /* storage closed */ } }
    var hide = document.getElementById('bug-style');
    if (BUG === 'look-hides-lines' || BUG === 'look-hides-header' || BUG === 'chat-missing-grape') {
      if (!hide) { hide = el('style', { id: 'bug-style' }); document.head.appendChild(hide); }
      var rule = BUG === 'look-hides-header' ? '.panel header,.row small{visibility:hidden}' : '[data-lines]{display:none}';
      hide.textContent = id === (BUG === 'chat-missing-grape' ? 'grape' : 'slime') ? rule : '';
    }
  }

  /* ----- pop-out ----- */
  var root = el('main');
  var problems = [], openName = null, lastFeed = null, lastOpts = null;
  function cssVar(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '#000'; }
  function newest(ts, o) {
    var best = null, bestAge = Infinity;
    ts.forEach(function (t) { var a = age(t, o.now); if (a !== null && a < bestAge) { bestAge = a; best = t; } });
    return best || ts[0];
  }
  /* One path rule for every picture: a picture folder, then a plain file name of at most 80 characters, no .. anywhere. */
  var PICNAME = /^(pictures|sample\/pictures|board\/pictures)\/([A-Za-z0-9][A-Za-z0-9._-]{0,79})$/, PICEND = /\.(png|jpe?g|gif|webp|svg|webm|mp4)$/i;
  function picPath(v, folders) {
    var m = typeof v === 'string' ? PICNAME.exec(v) : null;
    return m && folders.indexOf(m[1]) >= 0 && PICEND.test(m[2]) && v.indexOf('..') < 0 ? v : null;
  }
  function isClip(src) { return /\.(webm|mp4)$/i.test(src); }
  /* Caption age and monitor source are independent. Name only the private source thread. */
  function roomPicture(ts, o, canvas) {
    function usable(m) { return m && picPath(m.src, ['board/pictures', 'sample/pictures']); }
    var illustrated = ts.filter(function (t) { return Array.isArray(t.makes) && t.makes.some(usable); });
    var t = newest(BUG === 'room-newest-empty' ? ts : illustrated, o);
    var list = t && Array.isArray(t.makes) ? t.makes.filter(usable) : [];
    canvas.setAttribute('data-monitor-thread', list.length ? t.id : '');
    return list.length ? list[list.length - 1].src : null;
  }
  var pics = new Map();
  function picture(src) {
    var im = pics.get(src);
    if (!im && isClip(src)) {
      im = document.createElement('video');
      im.muted = true; im.loop = true; im.playsInline = true; im.preload = 'auto';
      im.src = src;
      if (!STILL) { var p = im.play(); if (p && p.catch) p.catch(function () { /* no frame yet */ }); }
      pics.set(src, im);
    } else if (!im) { im = new Image(); im.src = src; pics.set(src, im); }
    return im;
  }
  function ready(im) { return im.tagName === 'VIDEO' ? im.readyState >= 2 : im.complete && im.naturalWidth > 0; }
  /* Without reduced motion, a monitor that shows a clip draws its frame again a few times a second. */
  if (!STILL) setInterval(function () {
    Array.prototype.forEach.call(document.querySelectorAll('canvas[data-room-canvas][data-clip]'), function (c) { if (c.ccRedraw) c.ccRedraw(); });
  }, 200);
  function drawRoom(c, st, staleNow, helpers, src) {
    var w = c.width = 320, h = c.height = 200, g = c.getContext('2d');
    var pose = BUG === 'no-pose' ? 'working' : st;
    c.setAttribute('data-pose', pose);
    if (BUG === 'blank-canvas') return;
    var look = BUG === 'pose-same-drawing' ? 'working' : pose;
    g.fillStyle = cssVar('--cc-panel'); g.fillRect(0, 0, w, h);
    g.fillStyle = cssVar('--cc-deep'); g.fillRect(0, 150, w, 50);
    g.fillStyle = cssVar('--cc-line'); g.fillRect(0, 40, w, 2); g.fillRect(0, 100, w, 2);
    if (look !== 'unknown') { g.fillStyle = cssVar('--cc-accent'); g.fillRect(60, 0, 4, 30); g.fillRect(44, 30, 36, 6); }
    g.fillStyle = cssVar('--cc-line'); g.fillRect(20, 130, 280, 10);
    g.fillStyle = cssVar('--cc-deep'); g.fillRect(170, 60, 110, 66);
    c.ccRedraw = src && isClip(src) ? function () { drawRoom(c, st, staleNow, helpers, src); } : null;
    if (src && isClip(src)) c.setAttribute('data-clip', ''); else c.removeAttribute('data-clip');
    if (src) {
      var im = picture(src);
      if (ready(im)) g.drawImage(im, 173, 63, 104, 60);
      else im.addEventListener(im.tagName === 'VIDEO' ? 'loadeddata' : 'load', function () { if (c.isConnected) drawRoom(c, st, staleNow, helpers, src); }, { once: true });
    }
    if (look !== 'unknown') { g.fillStyle = cssVar('--cc-text'); g.fillRect(110, look === 'stuck' ? 110 : look === 'done' ? 70 : 80, 30, 50); }
    if (look === 'asks') { g.fillRect(104, 50, 6, 34); }
    var sign = { asks: ['?', '--cc-ask'], stuck: ['!', '--cc-bad'], done: ['ok', '--cc-good'] }[look];
    if (sign) { g.fillStyle = cssVar(sign[1]); g.font = 'bold 28px sans-serif'; g.fillText(sign[0], 112, 60); }
    (helpers || []).slice(0, 8).forEach(function (x, i) { g.fillStyle = cssVar(x.state === 'working' ? '--cc-accent' : '--cc-muted'); g.fillRect(200 + i * 12, 112, 8, 18); });
    if (helpers === null) { g.strokeStyle = cssVar('--cc-muted'); g.setLineDash([3, 3]); g.strokeRect(190, 112, 8, 18); }
    if (staleNow) { g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, 0, w, h); }
  }
  if (BUG === 'rooms-move-reduced') {
    setInterval(function () {
      Array.prototype.forEach.call(document.querySelectorAll('canvas[data-room-canvas]'), function (c) {
        var g = c.getContext('2d'); g.fillStyle = 'rgb(' + Math.floor(Math.random() * 255) + ',0,0)'; g.fillRect(0, 0, 12, 12);
      });
    }, 100);
  }
  function agents(feed, o) {
    var out = [];
    (feed ? feed.threads : []).forEach(function (t, i) {
      var old = stale(age(t, o.now), o);
      out.push({ project: t.project, thread: i, label: t.title || 'title not known', tool: toolOf(t.tool), state: state(t.state),
        areas: Array.isArray(t.areas) ? t.areas : null, stale: old, helper: false });
      (Array.isArray(t.helpers) ? t.helpers : []).forEach(function (x) {
        out.push({ project: t.project, thread: i, label: x.job || 'job not known', tool: BUG === 'traffic-helper-tools' ? null : toolOf(x.tool),
          state: state(x.state), areas: Array.isArray(x.areas) ? x.areas : null, stale: old, helper: true });
      });
    });
    return out;
  }
  function active(a) {
    if (BUG === 'collide-done') return a.state !== 'unknown';
    if (BUG === 'collide-only-working') return a.state === 'working';
    return a.state === 'working' || a.state === 'asks' || a.state === 'stuck';
  }
  function drawTraffic(feed, o) {
    var box = el('section', { 'data-traffic': '', class: 'strip' }), list = agents(feed, o), tools = [], count = new Map();
    var hide = BUG === 'traffic-unknown';
    list.forEach(function (a) {
      var k = a.tool || '';
      if (!count.has(k)) { tools.push(k); count.set(k, { working: 0, asks: 0, stuck: 0, unknown: 0, stale: 0 }); }
      if (a.state === 'done' || (hide && a.state === 'unknown')) return;
      count.get(k)[a.state]++;
      if (a.stale && !hide) count.get(k).stale++;
    });
    tools.forEach(function (k, i) {
      var c = count.get(k), parts = [];
      var n = function (x) { return BUG === 'traffic-double-digit' && x === 1 ? '11' : String(x); };
      if (c.working) parts.push(n(c.working) + ' running');
      if (c.asks) parts.push(c.asks + ' waiting');
      if (c.stuck) parts.push(c.stuck + ' stuck');
      if (c.unknown) parts.push(c.unknown + ' not known');
      if (!parts.length) { if (BUG === 'traffic-zero-tool') return; parts.push('0 running'); }
      if (c.stale) parts.push(c.stale + ' stale');
      if (BUG === 'traffic-extra-count' && i === 0) parts.push('99 stuck');
      box.appendChild(el('p', { 'data-tool': k, style: BUG === 'tool-row-hidden' && i === 0 ? 'visibility:hidden' : null }, (k || 'Tool not known') + ': ' + parts.join(', ')));
    });
    /* One warning per project and area, each agent once. */
    var by = new Map(), order = [];
    list.filter(active).forEach(function (a) {
      if (!Array.isArray(a.areas) || (BUG === 'collide-helpers-ignored' && a.helper)) return;
      var mine = [];
      a.areas.forEach(function (ar) {
        var n = String(ar).trim().toLowerCase();
        if (!n || (mine.indexOf(n) >= 0 && BUG !== 'collide-repeat-agent')) return;
        mine.push(n);
        var key = pair(BUG === 'collide-across-projects' ? '' : a.project, n, 'joined-area-keys');
        if (!by.has(key)) { by.set(key, { area: n, on: [] }); order.push(key); }
        by.get(key).on.push(a);
      });
    });
    var found = 0;
    order.forEach(function (key) {
      var w = by.get(key), threads = w.on.map(function (a) { return a.thread; }).filter(function (x, i, l) { return l.indexOf(x) === i; });
      if ((BUG === 'collide-helpers' ? w.on.length : threads.length) < 2) return;
      found++;
      var d = el('div', { 'data-collision': w.area, style: BUG === 'warning-hidden' ? 'display:none' : null });
      d.appendChild(el('b', {}, 'Same area: ' + w.area));
      var on = w.on.slice();
      if (BUG === 'collide-extra-agent') { var other = list.filter(function (a) { return a.project !== w.on[0].project; })[0]; if (other) on.push(other); }
      on.forEach(function (a) { d.appendChild(el('p', {}, a.project + ' / ' + a.label + ' (' + (a.tool || 'tool not known') + ')')); });
      box.appendChild(d);
    });
    var unknown = list.filter(active).filter(function (a) { return !Array.isArray(a.areas); }).length;
    if (BUG === 'areas-zero') unknown = 0;
    if (unknown) box.appendChild(el('p', {}, 'Areas not known for ' + unknown + (unknown === 1 || BUG === 'areas-plural' ? ' agent.' : ' agents.')));
    var proof = !unknown && !list.some(function (a) { return a.state === 'unknown' || (active(a) && a.stale); });
    if (BUG === 'areas-allclear') proof = !unknown;
    if (!found) box.appendChild(el('p', {}, proof ? 'No two agents on the same area.' : 'Not known if two agents are on the same area.'));
    return box;
  }
  function drawQueue(feed) {
    var box = el('section', { 'data-queue': '', class: 'strip' });
    var open = (feed ? feed.threads : []).filter(function (t) { return state(t.state) !== 'done'; });
    if (BUG === 'queue-three-only') open = open.slice(0, 3);
    open.forEach(function (t) {
      var n = Array.isArray(t.next) ? t.next : null, say;
      if (n === null) say = BUG === 'queue-null-empty' ? 'nothing queued' : 'queue not known';
      else if (!n.length) say = 'nothing queued';
      else {
        var two = n.slice(0, 2), more = n.length - 2 + (BUG === 'queue-more-wrong' ? 1 : 0);
        if (BUG === 'queue-swap') two.reverse();
        say = two.join(', ') + (more > 0 ? ' +' + more + ' more' : '');
      }
      var head = (BUG === 'queue-no-project' ? '' : t.project + ' / ') + (t.title || 'title not known') + ' / ' + (toolOf(t.tool) || 'tool not known');
      var entry = el('p', { 'data-next': t.id }, head + ': ');
      entry.appendChild(el('span', { style: BUG === 'queue-words-hidden' ? 'visibility:hidden' : null }, say));
      box.appendChild(entry);
    });
    return box;
  }
  function threadRow(t, o) {
    var a = age(t, o.now), old = stale(a, o), row = el('div', { 'data-thread': t.id, 'data-state': state(t.state), 'data-stale': String(old) });
    row.appendChild(el('b', {}, BUG === 'view-no-title' ? '' : t.title || 'title not known'));
    row.appendChild(el('span', {}, ' ' + (toolOf(t.tool) || 'tool not known') + ' ' + WORD[state(t.state)] + ' ' + ageWords(a) + (old ? ' stale' : '') + ' ' + helperWords(t.helpers)));
    var hs = Array.isArray(t.helpers) ? t.helpers : [];
    hs.forEach(function (x, i) {
      var j = (i ^ 1) < hs.length ? (i ^ 1) : i, shownState = BUG === 'helper-state-swap' ? hs[j].state : x.state;
      row.appendChild(el('p', { style: BUG === 'view-helper-hidden' ? 'display:none' : null },
        (x.job || 'job not known') + ' ' + (toolOf(x.tool) || 'tool not known') + (BUG === 'view-no-helper-state' ? '' : ' ' + WORD[state(shownState)])));
    });
    if (BUG !== 'view-no-doing') { row.appendChild(el('p', {}, t.doing || 'doing not known')); row.appendChild(el('p', {}, t.said || 'order not known')); }
    if (t.question) row.appendChild(el('p', {}, t.question.text + (BUG === 'view-no-options' ? '' : ' ' + (t.question.options || []).join(', '))));
    var list = Array.isArray(t.makes) ? t.makes : null;
    var last = list && list.length ? list[BUG === 'view-first-result' ? 0 : list.length - 1] : null;
    if (!list) row.appendChild(el('p', {}, 'picture not known'));
    else if (!last) row.appendChild(el('p', {}, 'no picture yet'));
    else row.appendChild(el('p', {}, last.label || 'label not known'));
    if (BUG === 'view-shows-next') row.appendChild(el('p', {}, (t.next || []).concat(t.areas || []).join(', ')));
    return row;
  }
  function openView(name) { openName = name; drawPopout(lastFeed, null, lastOpts || opts()); }
  function closeView(focus) {
    var was = openName;
    openName = null;
    drawPopout(lastFeed, null, lastOpts || opts());
    if (focus === false) return;
    var r = was !== null && Array.prototype.slice.call(document.querySelectorAll('[data-project]')).filter(function (x) { return x.getAttribute('data-project') === was; })[0];
    if (r) r.focus();
  }
  document.addEventListener('keydown', function (e) { if (KIND === 'popout' && e.key === 'Escape' && openName !== null) closeView(); });
  function drawPopout(feed, onair, o) {
    lastFeed = feed; lastOpts = o;
    root.replaceChildren();
    var bar = el('div', { class: 'bar' });
    bar.appendChild(el('h1', {}, settings.name));
    document.title = settings.name;
    if (feed && feed.sample) bar.appendChild(el('span', { 'data-sample-label': '' }, 'Sample'));
    var menu = el('span', { 'data-look-menu': '' });
    menu.appendChild(el('button', { type: 'button' }, 'Look: ' + document.documentElement.getAttribute('data-look')));
    bar.appendChild(menu);
    root.appendChild(bar);
    var g = group(feed), pieces = settings.pieces.popout;
    if (openName !== null && !g.by.has(openName)) openName = null;
    if (pieces.indexOf('needs-you') >= 0) {
      var strip = el('section', { 'data-needs-you': '', class: 'strip' });
      var waiting = g.order.filter(function (n) { var s = projectState(g.get(n)); return s === 'asks' || s === 'stuck'; });
      waiting.forEach(function (n) {
        var item = el('div', { 'data-needs': n });
        item.appendChild(el('b', {}, n));
        item.appendChild(el('span', {}, ' ' + WORD[projectState(g.get(n))] + ' '));
        g.get(n).forEach(function (t) { if (t.question) item.appendChild(el('span', {}, t.question.text + ' ' + (t.question.options || []).join(', '))); });
        strip.appendChild(item);
      });
      if (!waiting.length) {
        var every = feed ? feed.threads : [];
        var calm = every.length && every.every(function (t) { return state(t.state) !== 'unknown' && !stale(age(t, o.now), o); });
        var say = !every.length ? 'No reports yet.' : calm ? 'Nothing needs you.' : 'Not known if anything needs you.';
        if (BUG === 'nothing-on-empty' && !every.length) say = 'Nothing needs you.';
        strip.appendChild(el('p', {}, say));
      }
      root.appendChild(strip);
    }
    if (pieces.indexOf('rooms') >= 0) {
      var grid = el('section', { class: 'grid' });
      g.order.forEach(function (n, idx) {
        var ts = g.get(n), s = projectState(ts), st = projectStale(ts, o), nw = BUG === 'room-oldest-age' ? ts[0] : newest(ts, o), a = nw ? age(nw, o.now) : null;
        var hs = projectHelpers(ts), gaps = '';
        var nk = ts.filter(function (t) { return state(t.state) === 'unknown'; }).length;
        var ns = ts.filter(function (t) { return stale(age(t, o.now), o); }).length;
        if (BUG !== 'room-hides-gaps') gaps = (s !== 'unknown' && nk ? ', ' + nk + ' not known' : '') + (!st && ns ? ', ' + ns + ' stale' : '');
        var label = BUG === 'label-no-helpers' ? n + ', ' + WORD[s] + (st ? ', stale' : '') + gaps
          : n + ', ' + WORD[s] + ', ' + helperWords(hs) + ', ' + ageWords(a) + (st ? ', stale' : '') + gaps;
        var room = el('button', { type: 'button', class: 'room' + (BUG === 'ask-frame-top' ? ' bug-top' : ''), 'data-project': n, 'data-state': s,
          'data-stale': String(st), 'aria-label': label });
        var c = el('canvas', { 'data-room-canvas': '' });
        drawRoom(c, s, st, hs, roomPicture(ts, o, c));
        room.appendChild(c);
        var cap = el('span', { class: 'cap' });
        if (BUG !== 'caption-no-name') cap.appendChild(el('b', { class: 'name', style: BUG === 'caption-hidden' ? 'visibility:hidden' : null }, n));
        cap.appendChild(el('span', { class: 'chip' }, WORD[s]));
        cap.appendChild(el('small', {}, ageWords(a) + (st ? ' stale' : '') + gaps));
        room.appendChild(cap);
        room.addEventListener('click', function () { openView(n); });
        grid.appendChild(room);
        if (BUG === 'two-rooms' && idx === 0) grid.appendChild(room.cloneNode(true));
      });
      root.appendChild(grid);
      if (openName !== null) {
        var ts = BUG === 'view-all-threads' ? (feed ? feed.threads : []) : g.get(openName);
        var view = el('section', { 'data-project-view': openName, class: 'view' });
        view.appendChild(el('h2', { class: 'name' }, openName));
        if (BUG !== 'view-no-close') {
          var close = el('button', { type: 'button' }, 'Close');
          close.addEventListener('click', function () { closeView(BUG !== 'view-close-no-focus'); });
          view.appendChild(close);
        }
        ts.forEach(function (t) { view.appendChild(threadRow(t, o)); });
        root.appendChild(view);
      }
    }
    if (pieces.indexOf('traffic') >= 0 || BUG === 'piece-traffic-always') root.appendChild(drawTraffic(feed, o));
    if (pieces.indexOf('queue') >= 0) root.appendChild(drawQueue(feed));
    if (problems.length) root.appendChild(el('p', {}, problems.join(' ')));
    if (!feed || !feed.threads.length) {
      var hint = el('p', {}, 'The board is empty. ');
      hint.appendChild(el('a', { href: 'popout.html?sample=1' }, 'Show the sample'));
      root.appendChild(hint);
    }
  }

  /* ----- overlay ----- */
  /* Rows, lines and last states live per shown project: its board project and its on-air name together. */
  var air = { panel: null, header: null, label: null, box: null, rows: new Map(), lines: [], last: new Map() }, live = true, flashed = false, briefed = false;
  function airPic(v) {
    if (typeof v !== 'string') return null;
    if (BUG === 'dotdot-picture') return /^(pictures|sample\/pictures|board\/pictures)\/.+\.(png|jpe?g|gif|webp|svg|webm|mp4)$/i.test(v) ? v : null;
    return picPath(v, ['pictures', 'sample/pictures', 'board/pictures']);
  }
  /* A name as text, or (?alt=split-names) one span per word: both read the same. */
  function nameInto(e, name) {
    if (ALT !== 'split-names' && ALT !== 'contents-names') { setText(e, name); return; }
    if (e.textContent === name) return;
    var kids = [];
    name.split(' ').forEach(function (w, i) { if (i) kids.push(document.createTextNode(' ')); kids.push(el('span', {}, w)); });
    e.replaceChildren.apply(e, kids);
  }
  function key(p) { return BUG === 'name-reuse' ? p.name : pair(p.project, p.name, 'joined-air-keys'); }
  function release(onair) {
    if (!onair || typeof onair !== 'object' || !Array.isArray(onair.projects)) return null;
    var names = [], list = [];
    onair.projects.forEach(function (p) {
      if (!p || typeof p !== 'object' || typeof p.project !== 'string' || typeof p.name !== 'string' || !p.name.trim()) return;
      if (!p.project.trim() && BUG !== 'blank-project') return;
      var at = names.indexOf(p.name);
      if (at >= 0) {
        if (BUG === 'dup-names') list.push(p);
        if (BUG === 'dup-helpers') list[at] = Object.assign({}, list[at], { helpersFrom: p.project });
        return;
      }
      names.push(p.name);
      list.push(p);
    });
    return list.length ? { title: typeof onair.title === 'string' ? onair.title : null, projects: list } : null;
  }
  function chat(name) {
    if (BUG === 'line-color') return 1;
    if (BUG === 'line-color-look' && document.documentElement.getAttribute('data-look') === 'grape') return 1;
    var n = 0;
    for (var i = 0; i < name.length; i++) n += name.charCodeAt(i);
    return n % 6 + 1;
  }
  function media(src) {
    var box = el('span', { class: 'pic' }), moving = !STILL || BUG === 'motion-ignores-reduce';
    var clip = BUG === 'mp4-as-img' ? /\.webm$/i.test(src) : /\.(webm|mp4)$/i.test(src);
    if (clip) {
      var v = document.createElement('video');
      v.setAttribute('loop', ''); v.setAttribute('playsinline', ''); v.setAttribute('preload', 'auto');
      if (moving && BUG !== 'clip-no-autoplay') v.setAttribute('autoplay', '');
      if (BUG !== 'clip-sound') { v.setAttribute('muted', ''); v.muted = true; } else v.muted = false;
      if (BUG === 'clip-hidden') v.style.visibility = 'hidden';
      if (BUG === 'clip-unmute-later') setTimeout(function () { v.muted = false; }, 400);
      if (BUG === 'clip-unmute-blip') setTimeout(function () { v.muted = false; setTimeout(function () { v.muted = true; }, 500); }, 200);
      v.src = src;
      box.appendChild(v);
    } else if (/\.gif$/i.test(src) && STILL && BUG !== 'gif-moves-reduced') {
      /* With reduced motion a .gif would still move: its first frame, drawn once on a canvas. */
      var c = el('canvas', { width: 64, height: 36 }), gi = new Image();
      gi.onload = function () { try { c.getContext('2d').drawImage(gi, 0, 0, 64, 36); } catch (e) { /* no frame */ } };
      gi.src = src;
      box.appendChild(c);
    } else {
      var im = el('img', { src: src, alt: '' });
      if (moving && BUG !== 'still-static') im.className = 'drift';
      box.appendChild(im);
    }
    return box;
  }
  function newLine(k, name, word) {
    var d = el('div', { 'data-line': '' });
    var hide = BUG === 'chat-name-hidden' ? '; visibility: hidden' : '';
    var box = ALT === 'split-names' ? '; display: inline-block' : ALT === 'contents-names' ? '; display: contents' : '';
    var nm = el('b', { 'data-line-name': '', style: 'color: var(--cc-chat-' + chat(name) + ')' + box + hide });
    nameInto(nm, name);
    d.appendChild(nm);
    d.appendChild(document.createTextNode(': ' + word));
    if (BUG === 'lines-slide-reduced' || (!STILL && BUG !== 'lines-no-slide')) d.className = 'enter';
    if (BUG === 'lines-hidden') d.style.visibility = 'hidden';
    return { key: k, el: d };
  }
  function clearAir() { root.replaceChildren(); air.panel = null; }
  function drawOverlay(feed, onair, o) {
    if (!feed) { clearAir(); return; } /* nothing until the first board or sample reading */
    var rel = release(onair), pieces = settings.pieces.overlay, g = group(feed);
    var keys = rel ? rel.projects.map(key) : [];
    if (BUG !== 'keep-revoked-lines') {
      var gone = air.lines.some(function (l) { return keys.indexOf(l.key) < 0; });
      air.lines = BUG === 'lines-clear-all' && gone ? [] : air.lines.filter(function (l) { return keys.indexOf(l.key) >= 0; });
      if (BUG !== 'lines-keep-state') Array.from(air.last.keys()).forEach(function (k) { if (keys.indexOf(k) < 0) air.last.delete(k); });
    }
    Array.from(air.rows.keys()).forEach(function (k) { if (keys.indexOf(k) < 0) air.rows.delete(k); });
    root.classList.toggle('bug-gen', BUG === 'generated-panel' && !rel);
    if (BUG === 'leak-live-attr' && live && feed.threads[0] && feed.threads[0].next) root.setAttribute('title', feed.threads[0].next[0]);
    if (!rel) {
      clearAir();
      if (BUG === 'painted-empty') root.appendChild(el('div', { style: 'width:100px;height:40px;background:red' }));
      if (BUG === 'leak-initial' && live) feed.threads.forEach(function (t) { root.appendChild(el('div', { 'data-project': t.project }, t.project)); });
      return;
    }
    if (!air.panel) air.panel = el('section', { 'data-overlay-panel': '', class: 'panel' });
    var kids = [];
    if (pieces.indexOf('header') >= 0 || BUG === 'piece-header-always') {
      air.header = air.header || el('header');
      setText(air.header, (rel.title ? rel.title + ' ' : '') + rel.projects.length + (rel.projects.length === 1 ? ' project' : ' projects'));
      kids.push(air.header);
    }
    if (feed.sample) { air.label = air.label || el('span', { 'data-sample-label': '' }, 'Sample'); kids.push(air.label); }
    rel.projects.forEach(function (p) {
      var k = key(p), ts = g.get(p.project), s = projectState(ts), r = air.rows.get(k);
      if (!r) {
        r = { row: el('div', { class: 'row' }), pic: null, src: null, name: el('span', { class: 'name' }), help: el('small'), chip: el('span', { class: 'chip' }), word: el('b'), old: el('small', {}, 'stale'), extra: el('small') };
        air.rows.set(k, r);
      }
      var row = r.row;
      row.setAttribute('data-project', BUG === 'leak-board-name' ? p.project : p.name);
      row.setAttribute('data-state', s);
      row.setAttribute('data-stale', String(projectStale(ts, o)));
      if (s === 'asks' && BUG !== 'no-ping') {
        if (BUG === 'ping-restart' && row.getAttribute('data-ping') === 'true') { row.removeAttribute('data-ping'); void row.offsetWidth; }
        row.setAttribute('data-ping', 'true');
      } else if (!(BUG === 'ping-stays' && row.hasAttribute('data-ping'))) {
        if (BUG === 'ping-false-attr') row.setAttribute('data-ping', 'false'); else row.removeAttribute('data-ping');
      }
      row.classList.toggle('bug-static-ping', BUG === 'ping-static');
      row.classList.toggle('bug-red', BUG === 'ping-red-text');
      row.classList.toggle('bug-reduced-flash', BUG === 'ping-reduced-flash');
      row.classList.toggle('bug-chip-flash', BUG === 'ping-chip-hidden');
      if (BUG === 'invisible-rows') row.style.opacity = '0';
      if (BUG === 'leak-ids' && ts[0]) row.setAttribute('data-id', ts[0].id);
      var src = airPic(p.picture);
      if (BUG === 'picture-fallback' && !src && ts[0] && ts[0].makes && ts[0].makes[0]) src = ts[0].makes[0].src;
      if (pieces.indexOf('pictures') < 0 || (BUG === 'drop-live-picture' && live)) src = null;
      /* Keep the picture or clip while its file stays the same, so it never starts over. */
      var redo = BUG === 'clip-restart' || (BUG === 'mp4-recreate' && /\.mp4$/i.test(src || '')) || (BUG === 'still-recreate' && src && !isClip(src));
      if (r.src !== src || redo) { r.pic = src ? media(src) : null; r.src = src; }
      nameInto(r.name, p.name);
      var help = BUG === 'dup-helpers' && p.helpersFrom ? g.get(p.helpersFrom) : ts;
      setText(r.help, helperWords(projectHelpers(help)));
      setText(r.word, WORD[s]);
      place(r.chip, projectStale(ts, o) ? [r.word, r.old] : [r.word]);
      var extra = '';
      if (BUG === 'leak-title' && ts[0]) extra = ts[0].title;
      if (BUG === 'leak-live-title' && live && ts[0]) extra = ts[0].title;
      if (BUG === 'extra-word') extra = 'LIVE';
      if (BUG === 'leak-live-short' && live && ts[0]) extra = [ts[0].tool, (ts[0].areas || [])[0], (ts[0].next || [])[0]].join(' ');
      if (BUG === 'leak-live-split' && live && ts[0] && ts[0].title) {
        var cut = ts[0].title.indexOf('&') + 1 || 3;
        r.extra.replaceChildren(el('span', {}, ts[0].title.slice(0, cut)), el('span', {}, ts[0].title.slice(cut).trim()));
      } else setText(r.extra, extra);
      if (BUG === 'leak-live-flash' && live && !flashed && ts[0] && ts[0].next && ts[0].next[0]) {
        flashed = true;
        var x = el('i', {}, ts[0].next[0]);
        document.body.appendChild(x);
        setTimeout(function () { x.remove(); }, 1800);
      }
      place(row, [r.pic, r.name, pieces.indexOf('helpers') >= 0 || BUG === 'piece-helpers-always' ? r.help : null, r.chip,
        r.extra.childNodes.length ? r.extra : null].filter(Boolean));
      /* A board value shown for 320 ms on the first live drawing, then gone. */
      if (/^brief-/.test(BUG) && live && !briefed && ts[0]) {
        briefed = true;
        var t0 = ts[0], made = t0.makes && t0.makes[0] && typeof t0.makes[0].src === 'string' ? t0.makes[0].src.split('/').pop().replace(/\.[^.]+$/, '') : '';
        var said = { 'brief-tool': t0.tool, 'brief-since': String(t0.since_min), 'brief-file': made, 'brief-next': (t0.next || [])[(t0.next || []).length - 1],
          'brief-time': t0.seen_at ? new Date(t0.seen_at).toISOString().slice(11, 16) : '' }[BUG];
        var x = el('small', {}, said || '');
        row.appendChild(x);
        setTimeout(function () { x.remove(); }, 320);
      }
      kids.push(row);
      if (air.last.has(k) && air.last.get(k) !== s) air.lines.push(newLine(k, p.name, WORD[s]));
      air.last.set(k, s);
    });
    air.lines = air.lines.slice(BUG === 'lines-four' ? -4 : -3);
    if (pieces.indexOf('lines') >= 0 || BUG === 'piece-lines-always') {
      air.box = air.box || el('div', BUG === 'lines-no-list' ? { class: 'chat' } : { 'data-lines': '' });
      place(air.box, air.lines.map(function (l) { return l.el; }));
      kids.push(air.box);
    }
    place(air.panel, kids);
    place(root, [air.panel]);
    if (BUG === 'delayed-leak' && ts0(feed)) setTimeout(function () { if (air.panel) air.panel.appendChild(el('i', {}, ts0(feed).doing)); }, 300);
  }
  function ts0(feed) { return feed && feed.threads && feed.threads[0]; }

  /* ----- live data ----- */
  var reader = null, timer = null, player = null, current = null, onairNow = null;
  function opts() { return { now: Date.now(), stale_min: settings.stale_min }; }
  function draw(feed, onair, o) {
    (KIND === 'popout' ? drawPopout : drawOverlay)(feed, onair, o);
    if (feed && feed.threads && feed.threads.length) late();
  }
  /* The checks load first and are waited for, so they see the first drawing. The fault late-checks loads them after it. */
  var checking = q.get('check') === '1', lateChecks = checking && BUG === 'late-checks', lateDone = false;
  function loadChecks() {
    return new Promise(function (ok) {
      var s = el('script', { src: 'checks/page-checks.js' });
      s.onload = s.onerror = function () { ok(); };
      document.head.appendChild(s);
    });
  }
  function late() { if (lateChecks && !lateDone) { lateDone = true; setTimeout(loadChecks, 300); } }
  function stopAll() {
    if (reader) { reader.stop(); reader = null; }
    clearInterval(timer); clearInterval(player); timer = player = null;
  }
  function play(feed) {
    var start = Date.now(), base = JSON.stringify(feed), f = JSON.parse(base), done = {};
    clearInterval(player);
    player = setInterval(function () {
      var t = (Date.now() - start) / 1000;
      if (t > feed.loop_sec) { start = Date.now(); f = JSON.parse(base); done = {}; t = 0; }
      f.threads.forEach(function (x) { if (typeof x.seen_sec === 'number') x.seen_sec += 1; });
      feed.events.forEach(function (e, i) {
        if (!done[i] && e.t <= t) {
          done[i] = true;
          var th = f.threads.filter(function (x) { return x.id === e.thread; })[0];
          if (th) { for (var k in e.set) th[k] = e.set[k]; th.seen_sec = 0; }
        }
      });
      current = f;
      draw(f, onairNow, opts());
    }, 1000);
  }

  async function start() {
    if (checking && !lateChecks) await loadChecks();
    if (lateChecks) setTimeout(late, 3000);
    document.body.appendChild(root);
    if (KIND === 'overlay') root.setAttribute('data-overlay', '');
    var s = await load('settings.js', 'settings');
    if (s && typeof s === 'object') for (var k in s) settings[k] = s[k];
    if (q.get('pieces') && KIND === 'overlay' && BUG !== 'pieces-ignore-query') settings.pieces.overlay = q.get('pieces').split(',');
    var l = await load('looks/looks.js', 'looks');
    if (Array.isArray(l) && l.length) LOOKS = l.map(function (x) { return x.id; });
    LOOKS.forEach(function (id) { document.head.appendChild(el('link', { rel: 'stylesheet', href: 'looks/' + id + '.css' })); });
    var saved = null;
    if (KIND === 'popout') { try { saved = localStorage.getItem('cc-look'); } catch (e) { saved = null; } }
    if (ALT === 'v1-look' && saved) saved = saved.replace(/^v1:/, '');
    if (ALT === 'index-look' && saved) saved = /^\d+$/.test(saved) ? LOOKS[Number(saved)] || null : null;
    var pick = [q.get('look'), saved, settings.look, LOOKS[0]].filter(function (x) { return LOOKS.indexOf(x) >= 0; })[0];
    if (BUG === 'start-wrong-look' && !q.get('look')) pick = LOOKS[LOOKS.length - 1];
    setLook(pick, false);
    var sample = q.get('sample') === '1';
    var busy = false;
    var readAir = async function () {
      if (KIND !== 'overlay' || busy) return;
      busy = true;
      var v = await load(sample ? 'sample/onair.js' : 'onair.js', 'onair');
      busy = false;
      if (!live) return;
      onairNow = v === undefined ? null : v;
      /* Live or sample, draw right after every reading: clearing sample/onair.js clears the sample rows too. */
      if (BUG !== 'slow-withdraw') draw(current, onairNow, opts());
    };
    await readAir();
    reader = CCReader.start({ source: sample ? 'sample' : 'board', refresh: settings.refresh_sec,
      onfeed: function (f) { current = f; if (sample) play(f); else draw(f, onairNow, opts()); },
      onproblem: function (n) { problems = KIND === 'popout' ? n : []; } });
    if (!sample || BUG !== 'sample-keeps-onair') timer = setInterval(readAir, settings.refresh_sec * 1000);
    draw(current, onairNow, opts());
  }

  window.CCPage = {
    kind: KIND,
    get looks() { return LOOKS.slice(); },
    get pieces() { return (KIND === 'popout' ? settings.pieces.popout : settings.pieces.overlay).slice(); },
    show: function (feed, onair, o) { live = false; stopAll(); draw(feed, onair, o); },
    setLook: function (id) { setLook(id, true); if (KIND === 'popout' && lastFeed) drawPopout(lastFeed, null, lastOpts || opts()); },
    open: function (name) { if (KIND !== 'popout') return; if (name === null) closeView(); else openView(name); }
  };
  start();
})();
