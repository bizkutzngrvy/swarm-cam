/* Board reader. Copy this file as it is.
   It runs in a hidden frame. It waits until the page says go, which the page does only after it checked that the
   browser keeps this frame apart from it. Then it loads the board files (or the sample) and posts what they said to
   the page as plain data. Board files run here, never in your pages. The page tests the data with use-reader.js.
   Address: reader.html?source=board&refresh=3  or  reader.html?source=sample */
(function () {
  'use strict';
  var q = new URLSearchParams(location.search);
  var source = q.get('source') === 'sample' ? 'sample' : 'board';
  var refresh = Math.max(1, Math.min(60, parseInt(q.get('refresh'), 10) || 3));
  var NAME = /^[a-z0-9][a-z0-9-]{0,62}\.js$/;
  var WAIT = 4000;
  var started = false;

  /* A call counts for the file whose script is running at that moment. A call made later, from a timer, counts for none. */
  var hub = {};
  ['feed', 'agents', 'thread'].forEach(function (name) {
    hub[name] = function (v) {
      var s = document.currentScript;
      if (s && s.ccCalls) s.ccCalls.push([name, v]);
    };
  });
  Object.defineProperty(window, 'CC', { value: Object.freeze(hub), writable: false, configurable: false });

  /* Load files at the same time. Each counts only if it called the wanted function exactly once and nothing else.
     done gets one { value, error } per file, in the same order, after all loaded or after WAIT ms. */
  function loadAll(srcs, want, done) {
    var left = srcs.length, out = new Array(srcs.length), over = false, scripts = [];
    if (!left) return done([]);
    function finish() {
      if (over) return;
      over = true;
      scripts.forEach(function (s, i) {
        s.remove();
        if (!out[i]) out[i] = { value: undefined, error: 'took too long to read' };
      });
      done(out);
    }
    srcs.forEach(function (src, i) {
      var s = document.createElement('script');
      s.ccCalls = [];
      function end(loaded) {
        if (over || out[i]) return;
        var mine = s.ccCalls.filter(function (c) { return c[0] === want; });
        if (!loaded) out[i] = { value: undefined, error: 'could not be read' };
        else if (!s.ccCalls.length) out[i] = { value: undefined, error: 'has a typing error, or does not call CC.' + want + '(...)' };
        else if (s.ccCalls.length !== 1 || mine.length !== 1) out[i] = { value: undefined, error: 'must call CC.' + want + '(...) once, and nothing else' };
        else out[i] = { value: mine[0][1], error: null };
        if (--left === 0) finish();
      }
      s.onload = function () { end(true); };
      s.onerror = function () { end(false); };
      s.src = src + '?t=' + Date.now();
      scripts.push(s);
      document.head.appendChild(s);
    });
    setTimeout(finish, WAIT);
  }

  function post(m) {
    m.at = Date.now();
    var data;
    try { data = JSON.parse(JSON.stringify(m)); } catch (e) { data = { cc: 'problem', error: 'the data could not be copied' }; }
    parent.postMessage(data, '*');
  }

  function cycle() {
    if (source === 'sample') {
      loadAll(['../sample/feed.js'], 'feed', function (r) {
        post({ cc: 'sample', feed: r[0].value === undefined ? null : r[0].value, error: r[0].error });
      });
      return;
    }
    loadAll(['../board/agents.js'], 'agents', function (r) {
      var list = r[0].value;
      if (!Array.isArray(list)) {
        post({ cc: 'board', agents: null, files: [], error: r[0].error || 'agents.js holds no list' });
        return later();
      }
      var names = list.filter(function (n) { return typeof n === 'string' && NAME.test(n); }).slice(0, 100);
      loadAll(names.map(function (n) { return '../board/' + n; }), 'thread', function (res) {
        post({ cc: 'board', agents: names, skipped: list.length - names.length, error: null,
          files: names.map(function (n, i) { return { file: n, thread: res[i].value === undefined ? null : res[i].value, error: res[i].error }; }) });
        later();
      });
    });
  }
  function later() { setTimeout(cycle, refresh * 1000); }

  /* Start only when the page says go. */
  window.addEventListener('message', function (e) {
    if (started || e.source !== parent || !e.data || e.data.cc !== 'go') return;
    started = true;
    post({ cc: 'started' });
    cycle();
  });
  post({ cc: 'ready' });
})();
