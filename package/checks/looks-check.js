/* Loads every look, tests each one with only its own sheet switched on, and tests contrast.
   Result: the page, and window.CC_LOOKS_CHECK = {done, failed, problems, looks}. */
(function () {
  var NAMES = ['--cc-bg', '--cc-panel', '--cc-deep', '--cc-line', '--cc-text', '--cc-muted', '--cc-accent', '--cc-ask',
    '--cc-good', '--cc-bad', '--cc-ink', '--cc-air', '--cc-air-text', '--cc-chat-1', '--cc-chat-2', '--cc-chat-3',
    '--cc-chat-4', '--cc-chat-5', '--cc-chat-6', '--cc-title-font', '--cc-body-font',
    '--cc-title-case', '--cc-title-spacing'];
  var PAIRS = [['--cc-text', '--cc-bg'], ['--cc-text', '--cc-panel'], ['--cc-muted', '--cc-bg'], ['--cc-muted', '--cc-panel'],
    ['--cc-ink', '--cc-accent'], ['--cc-ink', '--cc-ask'], ['--cc-ink', '--cc-good'], ['--cc-ink', '--cc-bad'],
    ['--cc-accent', '--cc-bg']];
  var out = document.getElementById('out');
  var list = [];
  window.CC_LOOKS_CHECK = { done: false };

  function rgba(c) {
    var probe = document.createElement('i');
    probe.style.color = c;
    document.body.appendChild(probe);
    var m = getComputedStyle(probe).color.match(/[\d.]+/g) || [];
    probe.remove();
    return { r: +m[0] || 0, g: +m[1] || 0, b: +m[2] || 0, a: m[3] === undefined ? 1 : +m[3] };
  }
  function over(top, under) {
    return { r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 };
  }
  function lum(c) {
    var f = function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  }
  function ratio(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function el(tag, text, cls) { var e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }

  var problems = [];
  function problem(text) { problems.push(text); out.appendChild(el('p', text, 'fail')); }
  function load(src, done) {
    var s = document.createElement('script');
    s.src = src;
    s.onload = function () { done(true); };
    s.onerror = function () { problem('Could not load ' + src); done(false); };
    document.head.appendChild(s);
  }
  function css(id, done) {
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = '../looks/' + id + '.css';
    l.setAttribute('data-look-sheet', id);
    l.onload = function () { done(l); };
    l.onerror = function () { problem('Could not load looks/' + id + '.css'); done(null); };
    document.head.appendChild(l);
  }
  function finish(failed, report) {
    failed += problems.length;
    out.insertBefore(el('p', failed ? failed + ' problem(s) found.' : 'All looks pass.', failed ? 'fail' : 'pass'), out.firstChild);
    window.CC_LOOKS_CHECK = { done: true, failed: failed, problems: problems.slice(), looks: report };
  }

  var called = 0;
  window.CC = { looks: function (l) { called++; list = l; } };
  load('../looks/looks.js', function () {
    if (called !== 1) problem('looks/looks.js must call CC.looks exactly once (it called it ' + called + ' times)');
    if (!Array.isArray(list)) { problem('CC.looks was not given a list'); list = []; }
    list = list.filter(function (look) {
      var good = look && /^[a-z0-9][a-z0-9-]{0,40}$/.test(look.id) && typeof look.name === 'string' && look.name.trim();
      if (!good) problem('A look in looks/looks.js needs an id of small letters, digits and dashes, and a name');
      return good;
    });
    if (!list.length) { problem('looks/looks.js lists no looks'); finish(0, []); return; }
    if (list[0].id !== 'blaze') problem('Blaze must be the first look in looks/looks.js');
    var left = list.length, sheets = {};
    list.forEach(function (look) { css(look.id, function (l) { sheets[look.id] = l; if (--left === 0) test(); }); });
    function test() {
      var failed = 0, report = [];
      list.forEach(function (look) {
        if (!sheets[look.id]) { report.push({ id: look.id, fails: ['could not load'] }); return; }
        Object.keys(sheets).forEach(function (id) { if (sheets[id]) sheets[id].disabled = id !== look.id; });
        document.documentElement.setAttribute('data-look', look.id);
        var cs = getComputedStyle(document.documentElement), v = {};
        NAMES.forEach(function (n) { v[n] = cs.getPropertyValue(n).trim(); });
        var box = el('section'), fails = [];
        box.appendChild(el('h2', look.name + ' (' + look.id + ')'));
        var row = el('div', '', 'row');
        NAMES.forEach(function (n) {
          var sw = el('div', n + ' ' + (v[n] || 'MISSING'), 'sw');
          if (/^#|^rgb/.test(v[n])) { sw.style.background = v[n]; sw.style.color = lum(rgba(v[n])) > 0.3 ? '#111' : '#fff'; }
          row.appendChild(sw);
          if (!v[n]) fails.push(n + ' is missing');
        });
        box.appendChild(row);
        var ul = el('ul');
        PAIRS.forEach(function (p) {
          if (!v[p[0]] || !v[p[1]]) return;
          /* The color is laid over its background first, so a see-through color cannot pass. */
          var under = over(rgba(v[p[1]]), { r: 0, g: 0, b: 0, a: 1 });
          var r = ratio(over(rgba(v[p[0]]), under), under);
          var good = r >= 4.5;
          ul.appendChild(el('li', (good ? 'PASS ' : 'FAIL ') + p[0] + ' on ' + p[1] + ': ' + r.toFixed(2), good ? 'pass' : 'fail'));
          if (!good) fails.push(p[0] + ' on ' + p[1]);
        });
        ['--cc-ask', '--cc-bad', '--cc-good'].forEach(function (s) {
          if (!v[s] || !v['--cc-panel']) return;
          var panel = over(rgba(v['--cc-panel']), { r: 0, g: 0, b: 0, a: 1 });
          var r = ratio(over(rgba(v[s]), panel), panel);
          var good = r >= 3;
          ul.appendChild(el('li', (good ? 'PASS ' : 'FAIL ') + s + ' sign in a room on --cc-panel: ' + r.toFixed(2) + ' (3 needed)', good ? 'pass' : 'fail'));
          if (!good) fails.push(s + ' sign on --cc-panel');
        });
        [['black', { r: 0, g: 0, b: 0, a: 1 }], ['white', { r: 255, g: 255, b: 255, a: 1 }]].forEach(function (u) {
          if (!v['--cc-air']) return;
          ['--cc-air-text', '--cc-chat-1', '--cc-chat-2', '--cc-chat-3', '--cc-chat-4', '--cc-chat-5', '--cc-chat-6'].forEach(function (t) {
            if (!v[t]) return;
            var back = over(rgba(v['--cc-air']), u[1]);
            var r = ratio(over(rgba(v[t]), back), back);
            var good = r >= 4.5;
            ul.appendChild(el('li', (good ? 'PASS ' : 'FAIL ') + t + ' on --cc-air over ' + u[0] + ': ' + r.toFixed(2), good ? 'pass' : 'fail'));
            if (!good) fails.push(t + ' on the air panel over ' + u[0]);
          });
        });
        var a = rgba(v['--cc-air'] || '#000');
        if (a.a >= 1) fails.push('--cc-air is not see-through (alpha 1)');
        box.appendChild(ul);
        if (fails.length) { failed += fails.length; box.appendChild(el('p', 'FAIL: ' + fails.join('; '), 'fail')); }
        report.push({ id: look.id, fails: fails });
        out.appendChild(box);
      });
      document.documentElement.removeAttribute('data-look');
      Object.keys(sheets).forEach(function (id) { if (sheets[id]) sheets[id].disabled = false; });
      finish(failed, report);
    }
  });
})();
