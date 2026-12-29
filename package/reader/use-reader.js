/* The page side of the board reader. Copy this file as it is. Load it in both pages.
   CCReader.start(options) puts reader.html in a hidden frame, checks that the browser keeps it apart, only then lets it
   read the board, takes only its messages, cleans every value, and hands you plain data:
     CCReader.start({
       source: 'board' or 'sample',
       refresh: seconds between two readings of the board (from settings.js),
       onfeed: function (feed) {},       // { sample, loop_sec, threads, events } cleaned; board: every reading
       onproblem: function (notes, apart) {}  // short notes for the pop-out only, never for the overlay; comes before onfeed
     });
   A board feed also has reads: [{ at, ok }], one for each thread in the same order: when its file was last read well
   (milliseconds) and whether the latest try worked. It is kept here, so a board file cannot set it.
   apart is the notes without those that only say that the board as a whole could not be read.
   It returns { stop() }. */
(function () {
  'use strict';
  // The entry page and nested views share this script. Resolve its companion
  // against the script itself, independent of the location of the host page.
  var readerScript = typeof document !== 'undefined' && document.currentScript;
  var readerPath = readerScript && readerScript.src ? new URL('reader.html', readerScript.src).href : 'reader/reader.html';
  var STATES = ['working', 'asks', 'done', 'stuck', 'unknown'];
  var KINDS = ['picture', 'sound', 'video', 'site', '3d', 'file'];
  var PICTURE = /^(board|sample)\/pictures\/[A-Za-z0-9][A-Za-z0-9._-]{0,80}\.(png|jpe?g|gif|webp|webm|mp4)$/i;

  function text(v, max) { return typeof v === 'string' && v.trim() ? v.slice(0, max || 300) : null; }
  function num(v) { return typeof v === 'number' && isFinite(v) ? v : null; }
  /* A list counts only when every entry is good and there are not too many. Otherwise it is not known (null). */
  function list(v, max, each) {
    if (!Array.isArray(v) || v.length > max) return null;
    var out = v.map(each);
    return out.indexOf(null) >= 0 ? null : out;
  }
  /* Text that must not be cut short: an id or a project name. */
  function name(v, max) { return typeof v === 'string' && v.trim() && v.length <= max ? v : null; }
  /* A tool name: trimmed, never cut short, so two tools never merge into one. Too long or blank: not known. */
  function toolName(v) { var t = typeof v === 'string' ? v.trim() : ''; return t && t.length <= 80 ? t : null; }
  function when(v) { return typeof v === 'string' && !isNaN(Date.parse(v)) ? v : null; }
  function picture(v) { return typeof v === 'string' && PICTURE.test(v) && v.indexOf('..') < 0 ? v : null; }
  /* A list of short texts: areas or next steps. One entry that is not short text makes the whole list not known. */
  function words(v, max, len) { return list(v, max, function (w) { return typeof w === 'string' && w.trim() && w.length <= len ? w : null; }); }

  /* A helper needs a state from the list. Anything else makes the whole list not known. */
  function helper(h) {
    if (!h || typeof h !== 'object' || Array.isArray(h) || STATES.indexOf(h.state) < 0) return null;
    return { id: text(h.id, 80), job: text(h.job, 120), tool: toolName(h.tool), state: STATES.indexOf(h.state) >= 0 ? h.state : 'unknown',
      doing: text(h.doing, 200), model: text(h.model, 80), areas: 'areas' in h ? words(h.areas, 20, 80) : null };
  }
  /* A result needs a label or a picture. Anything else makes the whole list not known. */
  function make(m, accept) {
    if (!m || typeof m !== 'object' || Array.isArray(m) || (!text(m.label, 120) && !accept(m.src))) return null;
    return { id: text(m.id, 80), kind: KINDS.indexOf(m.kind) >= 0 ? m.kind : 'file', src: accept(m.src),
      label: text(m.label, 120), at_min: num(m.at_min) };
  }
  function question(qn) {
    if (!qn || typeof qn !== 'object') return null;
    var t = text(qn.text, 300);
    if (!t) return null;
    var opts = Array.isArray(qn.options) ? qn.options.slice(0, 10).map(function (o) { return text(o, 80); }).filter(function (o) { return o !== null; }) : [];
    return { text: t, options: opts, since_min: num(qn.since_min) };
  }
  /* Only the fields named in CONTRACT.md, each checked. Anything else is dropped. */
  function fields(t, out, sample, accept = picture) {
    if ('project' in t) out.project = name(t.project, 80);
    if ('project_type' in t) out.project_type = text(t.project_type, 48);
    if ('stack' in t) out.stack = text(t.stack, 80);
    if ('feature' in t) out.feature = text(t.feature, 120);
    if ('title' in t) out.title = text(t.title, 160);
    if ('tool' in t) out.tool = toolName(t.tool);
    if ('model' in t) out.model = text(t.model, 80);
    if ('state' in t) out.state = STATES.indexOf(t.state) >= 0 ? t.state : 'unknown';
    if ('said' in t) out.said = text(t.said, 300);
    if ('doing' in t) out.doing = text(t.doing, 200);
    if ('seen_at' in t) out.seen_at = when(t.seen_at);
    if ('seen_sec' in t && sample) out.seen_sec = num(t.seen_sec);
    if ('since_min' in t) out.since_min = num(t.since_min);
    if ('helpers' in t) out.helpers = list(t.helpers, 50, helper);
    if ('question' in t) out.question = question(t.question);
    if ('makes' in t) out.makes = list(t.makes, 50, function (m) { return make(m, accept); });
    if ('areas' in t) out.areas = words(t.areas, 20, 80);
    if ('next' in t) out.next = words(t.next, 10, 120);
    return out;
  }
  /* Returns [thread, null] or [null, why]. */
  function check(t, sample, accept) {
    if (!t || typeof t !== 'object' || Array.isArray(t)) return [null, 'not a thread'];
    var id = name(t.id, 80);
    if (!id) return [null, 'needs an id of at most 80 characters'];
    if ('project' in t && t.project !== null && t.project !== undefined && !name(t.project, 80)) return [null, 'the project name must be text of at most 80 characters'];
    var out = fields(t, { id: id, project: null, title: null, tool: null, model: null, state: 'unknown', said: null, doing: null,
      seen_at: null, seen_sec: null, since_min: null, helpers: null, question: null, makes: null, areas: null, next: null }, sample, accept);
    if (!out.project) out.project = 'Project not known';
    return [out, null];
  }
  function thread(t, sample) { return check(t, sample)[0]; }
  // Only the loopback feed may supply these opaque paths. A board script
  // never gets this validator, even while the page also displays live rows.
  function livePicture(v) {
    return typeof v === 'string' && /^live\/pictures\/[a-f0-9]{16}\.(png|jpe?g|gif|webp|webm|mp4)$/.test(v) ? v : null;
  }
  function liveThread(value) {
    var t = check(value, false, livePicture)[0];
    if (t) t.said = null;
    return t;
  }
  function feed(f, sample) {
    if (!f || typeof f !== 'object') return null;
    var ids = new Set(), threads = [];
    (Array.isArray(f.threads) ? f.threads.slice(0, 200) : []).forEach(function (x) {
      var t = thread(x, sample);
      if (t && !ids.has(t.id)) { ids.add(t.id); threads.push(t); }
    });
    var events = [];
    (Array.isArray(f.events) ? f.events.slice(0, 200) : []).forEach(function (e) {
      if (!e || typeof e !== 'object' || num(e.t) === null || !ids.has(e.thread) || !e.set || typeof e.set !== 'object') return;
      events.push({ t: e.t, thread: e.thread, set: fields(e.set, {}, sample) });
    });
    return { sample: !!sample, loop_sec: num(f.loop_sec) || 60, threads: threads, events: sample ? events : [] };
  }

  function start(o) {
    var source = o.source === 'sample' ? 'sample' : 'board';
    var refresh = Math.max(1, Math.min(60, Math.round(num(o.refresh) || 3)));
    var frame, failures = 0, read = false, told = false;
    var local = source === 'board' && location.protocol === 'http:' && ['127.0.0.1','localhost'].includes(location.hostname);
    var good = new Map(), stopped = false, going = false, started = false, timer = null;

    function problem(notes, apart) { if (o.onproblem) o.onproblem(notes, apart || notes); }
    /* The last good report of each file, with its record. */
    function board(notes) {
      var ids = new Set(), threads = [], reads = [];
      good.forEach(function (g, file) {
        if (ids.has(g.thread.id)) { notes.push('board/' + file + ': the id ' + g.thread.id + ' is used twice, so it is left out'); return; }
        ids.add(g.thread.id);
        threads.push(g.thread);
        reads.push({ at: g.at, ok: g.ok });
      });
      return { sample: false, loop_sec: 60, threads: threads, events: [], reads: reads };
    }
    /* Nothing could be read, so no file is current until it is read again. */
    function lost() { good.forEach(function (g) { g.ok = false; }); }

    function off(note) {
      stop();
      problem([note]);
      if (o.onfeed) o.onfeed({ sample: source === 'sample', loop_sec: 60, threads: [], events: [], off: true });
    }
    // A launcher restart retires the sandbox's redirected address. Ask
    // for the original page again and check isolation before every reading.
    // Keep the last good reports while replacing the frame.
    function connect() {
      if (stopped) return;
      clearTimeout(timer);
      if (frame) frame.remove();
      going = started = false;
      failures = 0;
      var next = frame = document.createElement('iframe');
      next.hidden = true;
      next.title = 'Board reader';
      next.setAttribute('aria-hidden', 'true');
      // Chromium isolates local files already. Sandboxing those blocks disk reads.
      if (location.protocol !== 'file:') next.setAttribute('sandbox', 'allow-scripts');
      next.src = readerPath + '?source=' + source + '&refresh=' + refresh;
      next.addEventListener('load', function () {
        if (stopped || going || frame !== next) return;
        var apart;
        try { apart = !next.contentDocument; } catch (e) { apart = true; }
        if (!apart) return off('This browser does not keep the board apart from the page, so the board is off. Try Chrome.');
        going = true;
        next.contentWindow.postMessage({ cc: 'go' }, '*');
      });
      timer = setTimeout(function () {
        if (started || stopped || frame !== next) return;
        if (!local) return off('The board reader did not start, so the board is off.');
        // Nothing has been read yet, so say the board is off now. Keep trying.
        if (read) {
          problem(['Cannot read manual reports. Trying again.'], []);
          lost();
          if (o.onfeed) o.onfeed(board([]));
        } else {
          problem(['The board reader did not start, so the board is off. Trying again.']);
          if (!told && o.onfeed) {
            told = true;
            o.onfeed({ sample: false, loop_sec: 60, threads: [], events: [], off: true });
          }
        }
        if (!stopped) connect();
      }, 5000);
      document.body.appendChild(next);
    }

    function listen(e) {
      if (stopped || !going || (!started && e.data && e.data.cc !== 'started') || e.source !== frame.contentWindow || !e.data || typeof e.data !== 'object') return;
      var m = e.data, notes = [], out = null, whole = null;
      if (m.cc === 'started') { started = true; clearTimeout(timer); return; }
      if (source === 'sample' && m.cc === 'sample') {
        out = feed(m.feed, true);
        if (!out) notes.push('The sample could not be read: ' + (text(m.error, 120) || 'no data'));
      } else if (source === 'board' && m.cc === 'board') {
        failures = Array.isArray(m.agents) ? 0 : failures + 1;
        if (!failures) read = true;
        if (!Array.isArray(m.agents)) { notes.push(whole = 'board/agents.js: ' + (text(m.error, 120) || 'could not be read')); lost(); }
        var listed = new Set();
        (Array.isArray(m.files) ? m.files : []).slice(0, 100).forEach(function (x) {
          var file = text(x && x.file, 80);
          if (!file) return;
          listed.add(file);
          var r = x.thread === null || x.thread === undefined ? [null, null] : check(x.thread, false);
          if (r[0]) good.set(file, { thread: r[0], at: Date.now(), ok: true });
          else {
            if (good.has(file)) good.get(file).ok = false;
            notes.push('board/' + file + ': ' + (r[1] || text(x.error, 120) || 'not a thread') + (good.has(file) ? ', showing its last good report' : ''));
          }
        });
        if (Array.isArray(m.agents)) good.forEach(function (g, file) { if (!listed.has(file)) good.delete(file); });
        out = board(notes);
        if (m.skipped) notes.push('board/agents.js: ' + m.skipped + ' name(s) left out. A file name is lower case letters, numbers and dashes, ending in .js');
      } else if (m.cc === 'problem') {
        notes.push(text(m.error, 120) || 'The reader had a problem');
        if (source === 'board' && read) { lost(); out = board(notes); }
      }
      problem(notes, notes.filter(function (n) { return n !== whole; }));
      if (out && o.onfeed) o.onfeed(out);
      if (local && failures >= 2) connect();
    }
    function stop() {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener('message', listen);
      frame.remove();
    }
    window.addEventListener('message', listen);
    connect();
    return { stop: stop, get frame() { return frame; }, reconnect: function () { if (local) connect(); } };
  }

  window.CCReader = { start: start, clean: { liveThread: liveThread, livePicture: livePicture, thread: thread, feed: feed, picture: picture } };
})();
