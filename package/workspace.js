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
      // Let the first scan finish even if it takes longer than a poll.
      const timer = setTimeout(()=>request.abort(),!data && !failures ? 8500 : 2800);
      try {
        const response = await fetch('/live/feed.json',{cache:'no-store',redirect:'error',
          credentials:'omit',mode:'same-origin',signal:request.signal});
        if (!response.ok) throw Error();
        data = clean(await response.json());
        if (stopped) board.reconnect();
        failures = 0;
        stopped = false;
      } catch {
        failures++;
        stopped = Boolean(data) || failures >= 3;
      } finally {
        clearTimeout(timer);
        request = null;
      }
      publish();
    }
    poll();
    const loop = setInterval(poll,3000);
    return {stop() {closed=true; clearInterval(loop); request?.abort(); board.stop();}};
  }
  return {live,local,mine,start};
})();
