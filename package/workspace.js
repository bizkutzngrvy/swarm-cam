'use strict';
// Live data is only available on the launcher's loopback origin. A file
// or a hosted example cannot accidentally start looking for sessions.
window.CCWorkspace = (() => {
  const params = new URLSearchParams(location.search);
  const local = location.protocol === 'http:' && ['127.0.0.1','localhost'].includes(location.hostname);
  const live = local && params.has('live') && !params.has('sample');
  const mine = local ? '?live' : '?mine';
  const tools = ['Claude Code','Codex'];

  function clean(raw) {
    if (raw?.live !== true || !Array.isArray(raw.sources) || !Array.isArray(raw.threads) ||
        !Number.isFinite(Date.parse(typeof raw.at === 'string' ? raw.at : ''))) throw Error();
    const sources = tools.map(tool => {
      const item = raw.sources.slice(0,2).find(s => s?.tool === tool);
      if (!item || !['ok','none','error'].includes(item.state) ||
          !Number.isSafeInteger(item.found) || item.found < 0) {
        return {tool,state:'error',found:0,shown:0,note:'No status available.'};
      }
      const found = item.state === 'ok' ? item.found : 0;
      const shown = Number.isSafeInteger(item.shown) && item.shown >= 0 ? Math.min(item.shown,found) : found;
      return {tool,state:item.state,found,shown,
        note:typeof item.note === 'string' ? item.note.trim().slice(0,200) : ''};
    });
    const ids = new Set(), threads = [];
    for (const value of raw.threads.slice(0,60)) {
      const t = CCReader.clean.liveThread(value);
      if (!t || ids.has(t.id) || !tools.includes(t.tool)) continue;
      ids.add(t.id);
      threads.push({...t,id:'auto/'+t.id});
    }
    return {sources,threads};
  }

  function summary(data,stopped) {
    if (stopped) return ['Swarm Cam stopped responding.', 'Reopen the launcher or run the start command again.'];
    if (!data) return ['Looking for your agents...', 'Checking Claude Code and Codex on this computer.'];
    const found = data.sources.reduce((sum,s)=>sum+s.found,0);
    const parts = data.sources.map(s => {
      if (s.state === 'error') {
        if (s.note.includes(s.tool)) return s.note;
        return s.tool+' could not be read. '+(s.note || 'Check that the app can open your sessions.');
      }
      if (s.found) return s.tool+' ('+s.found+')';
      if (found) return 'No '+s.tool+' sessions found';
      return '';
    });
    const shown = data.sources.reduce((sum,s)=>sum+s.shown,0);
    if (found) return ['Found '+found+(found===1?' session':' sessions')+(shown<found?', showing the newest '+shown:''), ...parts];
    const failed = data.sources.some(s=>s.state==='error');
    return [failed?'Session check incomplete.':'No sessions in the last 24 hours.',
      failed ? '' : 'We checked Claude Code and Codex on this computer.', ...parts,
      failed ? '' : 'Start a task in Claude Code or Codex. This page updates automatically.'].filter(Boolean);
  }

  function start(options) {
    if (!live) return CCReader.start(options);
    const status = document.getElementById('detection');
    let data, failures = 0, manual = [], stopped = false, closed = false, request, lastMessage;
    document.body.classList.add('watching');
    function publish() {
      if (closed) return;
      const message = summary(data,stopped);
      const empty = !manual.length && !data?.threads.length;
      const key = JSON.stringify([message,empty]);
      if (lastMessage !== key) {
        lastMessage = key;
        status.replaceChildren(...message.map((line,i)=>{
          const node = document.createElement(i ? 'span' : 'strong');
          node.textContent = line;
          return node;
        }));
        if (empty && (data || stopped)) {
          const links = document.createElement('nav');
          links.className = 'empty-actions';
          const base = document.getElementById('brand') ? '' : '../';
          for (const [text,url] of [['See the example','index.html'],['Add another tool','index.html?live#setup']]) {
            const a = document.createElement('a');
            a.href = base + url;
            a.textContent = text;
            if (!base && url.includes('#setup')) a.onclick = event => {
              event.preventDefault();
              document.getElementById('workspace').click();
            };
            links.append(a);
          }
          status.append(links);
        }
      }
      const threads = (data?.threads || []).map(t=>stopped ?
        {...t,old:true,state:'unknown',question:null,helpers:null,since_min:null} : t).concat(manual);
      status.dataset.state = stopped ? 'stopped' : !data ? 'looking' :
        data.sources.some(s=>s.state==='error') ? 'error' : !data.threads.length ? 'empty' : 'found';
      document.body.classList.toggle('no-sessions',!threads.length);
      options.onfeed({threads,sample:false,events:[],stopped});
    }
    publish();
    // Keep the manual frame sandboxed. Its failure never clears the live feed.
    const board = CCReader.start({source:'board',refresh:3,
      onproblem: options.onproblem,
      onfeed(feed) {
        manual = feed.threads.map(t=>({...t,id:'manual/'+t.id}));
        publish();
      }
    });
    async function poll() {
      if (request || closed) return;
      request = new AbortController();
      const began = performance.now();
      // Let the first scan finish even if it takes longer than a poll.
      const timer = setTimeout(()=>request.abort(),!data && !failures ? 8500 : 2800);
      try {
        const response = await fetch('/live/feed.json',{cache:'no-store',redirect:'error',
          credentials:'omit',mode:'same-origin',signal:request.signal});
        if (!response.ok) throw Error();
        const raw = await response.json();
        take(raw,clean(raw),began);
      } catch {
        // The open line spoke while this was under way, so Swarm Cam is there.
        if (heard <= began && !closed) {
          failures++;
          stopped = failures >= (data ? 2 : 3);
          if (failures === 1) again = setTimeout(poll,1000);
          publish();
        }
      } finally {
        clearTimeout(timer);
        request = null;
      }
    }

    // ---- the open line. News comes down it at once. While it is silent, the page asks every 3 seconds.
    const QUIET = 7000;
    let heard = -Infinity, number = null, took = -Infinity, line = null, again = null, retry = 0;
    function alive() {
      failures = 0;
      if (!stopped) return false;
      stopped = false;
      board.reconnect();
      return true;
    }
    /** Shows a feed unless it is older than what is on the page. `began`: when it was asked for. */
    function take(raw,next,began) {
      const back = alive();
      const known = number && Number.isSafeInteger(raw.rev);
      // Another run began to count anew. An answer from before the last news cannot tell which run is newer.
      const old = known && (raw.run === number.run ? raw.rev <= number.rev : began < took);
      if (!old) {
        data = next;
        number = Number.isSafeInteger(raw.rev) ? {run:raw.run,rev:raw.rev} : null;
        took = performance.now();
      }
      if (!old || back) publish();
    }
    function hear(text) {
      if (closed) return;
      heard = performance.now();
      if (text === null) { if (alive()) publish(); return; }
      try { const raw = JSON.parse(text); take(raw,clean(raw),performance.now()); } catch { /* the next one may be whole */ }
    }
    // A browser opens only a few connections to one place. So one page holds the line and passes the news to the others.
    const others = typeof BroadcastChannel === 'function' ? new BroadcastChannel('swarm-cam-line') : null;
    function quiet() { if (!closed) { heard = -Infinity; poll(); } }
    // A text is news, null a sign of life, false says that the line broke.
    if (others) others.onmessage = event => event.data === false ? quiet() : hear(typeof event.data === 'string' ? event.data : null);
    let release = null;
    function open() {
      if (closed || line || typeof EventSource !== 'function') return;
      retry = performance.now();
      line = new EventSource('/live/events');
      const pass = text => { hear(text); others?.postMessage(text); };
      line.onmessage = event => pass(event.data);
      line.addEventListener('still',()=>pass(null));
      line.onerror = () => {
        if (line?.readyState === 2) line = null;       // refused. Asked again later, below
        quiet();
        others?.postMessage(false);
      };
    }
    if (others && navigator.locks) {
      navigator.locks.request('swarm-cam-line',()=>closed ? null : new Promise(done=>{ release = done; open(); })).catch(open);
    } else open();
    const holds = () => release || !others || !navigator.locks;
    poll();
    const loop = setInterval(()=>{
      if (performance.now()-heard > QUIET) poll();
      if (!line && holds() && performance.now()-retry > 15000) open();
    },3000);
    return {stop() {closed=true; clearInterval(loop); clearTimeout(again); request?.abort(); line?.close(); others?.close(); release?.(); board.stop();}};
  }
  return {live,local,mine,start};
})();
