'use strict';
const el = id => document.getElementById(id);
const loopback = location.protocol === 'http:' && ['127.0.0.1','localhost'].includes(location.hostname);
const watching = Boolean(window.CCWorkspace?.live);
if (watching) {
  document.querySelector('.mast a[href="#setup"]').href = '../index.html?live#setup';
  for (const a of document.links) {
    const url = new URL(a.href);
    if (url.searchParams.has('sample')) continue;
    if (url.pathname.endsWith('/index.html') && url.searchParams.has('mine')) url.search = '?live';
    else if (/\/(studio|projects|desk)\.html$/.test(url.pathname)) url.searchParams.set('live','');
    else continue;
    a.href = url.href;
  }
} else if (!window.CCWorkspace && loopback) {
  for (const a of document.querySelectorAll('a[href="package/overview.html"]')) {
    a.href = 'package/overview.html?live';
    if (!a.closest('#access')) a.textContent = 'My agents';
  }
}
// The local program serves the application and guides, not root repository files.
if (loopback) {
  for (const a of document.querySelectorAll('footer a[href$=".md"]')) a.remove();
}
const personal = Boolean(window.CCWorkspace);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const workspace = el('open').href;
const base = new URL('.',el('open').href);
const wall = el('sources');
let playing = !reduced.matches;
let rows = [], urgent = false, fingerprint = '';

function setPlaying(wanted) {
  const screens = wall.querySelectorAll('video');
  el('motion').hidden = screens.length === 0;
  playing = wanted;
  el('motion').querySelector('span').textContent = playing ? 'Pause previews' : 'Play previews';
  el('motion').querySelector('use').setAttribute('href', playing ? '#pause' : '#play');
  for (const screen of screens) {
    if (playing) screen.play().catch(() => { if (screen.isConnected && screen.paused && playing) setPlaying(false); });
    else screen.pause();
  }
}
el('motion').onclick = () => setPlaying(!playing);
reduced.onchange = () => setPlaying(!reduced.matches);
el('copy').hidden = false;
el('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(el('prompt').textContent);
    el('status').textContent = 'Message copied';
  } catch {
    const range = document.createRange();
    range.selectNodeContents(el('prompt'));
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    el('status').textContent = 'Text selected. Choose Copy.';
  }
};

function part(kind, text, css) {
  const node = document.createElement(kind);
  if (text) node.textContent = text;
  if (css) node.className = css;
  return node;
}
const pending = t => t.question || t.state === 'stuck' || t.state === 'asks';
function preview(tasks) {
  return CCPreviews.latest(CCPreviews.media(tasks));
}
const isVideo = item => /\.(webm|mp4)$/i.test(item.src);
function fact(label,value) {
  const field = part('span',null,'fact');
  field.append(part('span',label,'label'),part('span',value || 'Not reported','value'));
  return field;
}
function channel(name, tasks) {
  const source = preview(tasks);
  const waitingRows = tasks.filter(pending).sort((a,b) => Boolean(a.old)-Boolean(b.old));
  const ask = waitingRows[0];
  const link = part('a',null,'channel');
  const url = new URL(el('open').href);
  url.searchParams.set('pick',(ask || source?.owner || tasks[0]).id);
  link.href = url.href;
  const frame = part('span',null,'plate');
  const fallback = part('span',null,'missing');
  const lead = tasks[0];
  fallback.append(part('strong',lead.doing || lead.title || name),part('span','No preview yet'));
  if (source) {
    const movie = isVideo(source);
    const picture = part(movie ? 'video' : 'img');
    if (movie) {
      picture.muted = true;
      picture.loop = picture.playsInline = true;
      picture.setAttribute('aria-label',source.label || name);
      const poster = CCPreviews.media([source.owner]).find(m=>/^(sample|board)\/pictures\/[\w-]+\.jpg$/.test(m.src));
      if (poster) picture.poster = new URL(poster.src,base).href;
    } else picture.alt = source.label || name;
    CCPreviews.loadWithRetry(picture,source.src,fallback,()=>setPlaying(playing),base);
    frame.append(picture);
  } else frame.append(fallback);
  const owner = source?.owner || tasks[0];
  const context = [owner.project_type,owner.stack].filter(Boolean).join(' / ');
  if (context) frame.append(part('ins',context));
  const title = part('span',null,'caption');
  title.append(part('strong',name));
  if (owner.old && !ask) title.append(part('span','Last known','state'));
  else if (waitingRows.length > 1) title.append(part('span',CCPreviews.waits(waitingRows.filter(t=>!t.old).length,waitingRows.filter(t=>t.old).length),'state'));
  else if (ask) title.append(part('span',ask.old ? CCPreviews.need(ask,ask.model||undefined) : CCPreviews.kind(ask) === 'stuck' ? 'Blocked' : (ask.model ? ask.model + ' needs you' : 'Needs you'),'state'));
  else title.append(part('span',count(tasks.length,'thread'),'total'));
  const details = part('span',null,'facts');
  if (owner.feature) details.append(fact('Feature',owner.feature));
  details.append(fact('Thread',owner.title));
  const origin = part('span',null,'byline');
  if (owner.tool) origin.append(fact('Platform',owner.tool));
  if (owner.model) origin.append(fact('Model',owner.model));
  details.append(origin);
  if (personal) {
    details.append(CCPreviews.ageLabel(owner));
    for (const row of waitingRows) {
      const waiting=part('span','Decision / '+(row.title||'Untitled')+' / ');
      waiting.append(CCPreviews.ageLabel(row));
      waiting.append(part('span',row.question?.text || row.doing || 'Open thread',CCPreviews.kind(row) === 'stuck' ? 'decision-text is-stuck' : 'decision-text'));
      details.append(waiting);
    }
  }
  const now = waitingRows.filter(t=>!t.old);
  link.classList.toggle('stuck',Boolean(ask) && (now.length ? now : waitingRows).every(t=>CCPreviews.kind(t) === 'stuck'));      // orange only when nobody asks
  link.classList.toggle('calls',now.length > 0);      // lights the lamp over the case
  link.append(frame,title,details);
  link.title = (source ? 'Preview by ' : 'Report by ') + (owner.model || 'unreported model') +
    ' on ' + (owner.tool || 'unreported platform') + ' / ' + (owner.title || 'untitled thread') +
    (ask ? '\n' + (ask.model || 'Agent') + (ask.old ? ' asked you in ' : ' needs you in ') + (ask.title || 'a separate thread') +
    ' - ' + (ask.question?.text || ask.doing || ask.title) : '');
  return link;
}
const count = (n,label) => n + ' ' + label + (n === 1 ? '' : 's');
function draw() {
  const model = el('model').value;
  const platform = el('platform').value;
  const url = new URL(workspace);
  if (urgent) url.searchParams.set('needs','1');
  if (model) url.searchParams.set('model',model);
  if (platform) url.searchParams.set('platform',platform);
  el('open').href = url.href;
  const matched = rows.filter(t=>(!model || t.model === model) && (!platform || t.tool === platform));
  const groups = new Map();
  for (const t of matched) {
    if (!groups.has(t.project)) groups.set(t.project,[]);
    groups.get(t.project).push(t);
  }
  const waiting = [...groups].filter(([,tasks])=>tasks.some(pending));
  const visible = urgent ? waiting : [...groups];
  const tasks = visible.flatMap(([,list]) => list);
  const models = new Set(tasks.map(t=>t.model).filter(Boolean));
  el('numbers').textContent = (watching ? 'My agents  /  ' : personal ? 'My reports  /  ' : 'Example  /  ') + [count(visible.length,'project'),count(tasks.length,'thread'),count(models.size,'model')].join('  /  ');
  el('all').setAttribute('aria-pressed',String(!urgent));
  el('urgent').setAttribute('aria-pressed',String(urgent));
  const now = waiting.filter(([,list]) => list.some(t => pending(t) && !t.old)).length;
  el('urgent').textContent = CCPreviews.mine(now,waiting.length-now);
  const selected = document.activeElement?.closest('.channel')?.querySelector('.caption strong')?.textContent;
  const prior = new Map([...wall.children].map(a=>[a.querySelector('.caption strong').textContent,a]));
  const links = visible.map(([name,list])=>{
    const key = JSON.stringify([list,el('open').href]);
    const before = prior.get(name);
    if (before?.reportKey===key) return before;
    const link = channel(name,list);
    link.reportKey = key;
    return link;
  });
  for (const link of prior.values()) if (!links.includes(link)) link.remove();
  links.forEach((link,i)=>{ if (wall.children[i]!==link) wall.insertBefore(link,wall.children[i] || null); });
  if (selected) [...wall.children].find(a=>a.querySelector('.caption strong')?.textContent===selected)?.focus({preventScroll:true});
  el('none').hidden = watching || rows.length !== 0;
  for (const selector of ['.tools .actions','.report','#numbers','.goto.phone']) {
    document.querySelector(selector).hidden = !rows.length;
  }
  el('hint').textContent = !visible.length && rows.length ? 'No matches. Choose All or change a filter.' :
    'Select a project to see its threads and questions.';
  setPlaying(playing);
}
el('urgent').onclick = () => { urgent = true; draw(); };
el('all').onclick = () => { urgent = false; el('platform').value = el('model').value = ''; draw(); };
el('model').onchange = el('platform').onchange = draw;
function update(feed) {
  const key = JSON.stringify(feed.threads);
  if (key === fingerprint) return;
  fingerprint = key;
  rows = feed.threads;
  for (const [id,key] of [['model','model'],['platform','tool']]) {
    const select = el(id), last = select.value;
    select.replaceChildren(new Option('All ' + id + 's',''));
    for (const m of [...new Set(rows.map(t=>t[key]).filter(Boolean))].sort()) select.add(new Option(m,m));
    if (rows.some(t=>t[key]===last)) select.value = last;
  }
  draw();
}
if (personal) {
  CCWorkspace.start({source:'board',refresh:3,onfeed:update,onproblem:notes=>{el('problem').textContent = notes.join(' ');}});
} else window.CC = {feed:update};
