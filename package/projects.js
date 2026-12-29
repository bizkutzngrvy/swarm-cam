'use strict';
const mark = document.querySelector('.brand img');
mark.onerror = () => { mark.hidden = true; };
if (mark.complete && !mark.naturalWidth) mark.hidden = true;
const watching = CCWorkspace.live;
const sample = new URLSearchParams(location.search).has('sample');
if (sample) {
  document.getElementById('studio').href='studio.html?sample';
  for (const a of document.querySelectorAll('a[href="desk.html"]')) a.href='desk.html?sample';
}
const el = id => document.getElementById(id);
if (!sample) {
  document.querySelector('a.brand').href = '../index.html?mine';
  document.querySelector('footer a[href$="#setup"]').href = '../index.html?mine#setup';
}
const node = (tag, text, cls) => {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (cls) item.className = cls;
  return item;
};
const states = {asks:'Needs you', stuck:'Stuck', working:'Working', done:'Done', unknown:'Unknown'};
const needs = t => !!t.question || t.state === 'asks' || t.state === 'stuck';
const isStuck = t => CCPreviews.kind(t) === 'stuck';
const latest = t => t.question?.text || t.doing || t.next?.[0] || 'No next step reported';
const origin = t => 'Platform ' + (t.tool || 'not reported') + '   /   Model ' + (t.model || 'not reported');
const identity = t => (t.feature ? 'Feature ' + t.feature + '   /   ' : '') + 'Thread ' + (t.title || 'not reported');
const description = t => [identity(t),origin(t),age(t)].join('   /   ');
const {media, latest: newestPreview} = CCPreviews;
function age(t) {
  if (sample) return 'Example report';
  if (!t.seen_at) return 'Update time unknown';
  return CCPreviews.elapsed(CCPreviews.from(t),t.old ? 'old' : CCPreviews.kind(t));
}
let reports = [], events = [], original = [], step = 0, project = '', thread = '', only = false;
const fileKey = a => a ? JSON.stringify([a.owner.id,a.src,a.id]) : '';      // two threads may show the same file
let selectedFile = '', signature = '', revealed = null;
const incoming = new URLSearchParams(location.search);
let requested = incoming.get('pick'), initial = true;
only = incoming.get('needs') === '1';
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let paused = reduced.matches;
reduced.onchange = () => {
  if (reduced.matches) { paused=true; el('image').querySelector('video')?.pause(); }
};
const isVideo = a => /\.(webm|mp4)$/i.test(a.src);
function showPreview(files) {
  const slide = files.find(a => fileKey(a) === selectedFile) || newestPreview(files);
  const box = el('image');
  if (slide?.src !== box.dataset.source || !slide) {
    box.replaceChildren();
    box.dataset.source = slide?.src || '';
    el('play').hidden = true;
    if (!slide) {
      box.textContent = 'No preview yet';
    } else {
      const movie = isVideo(slide);
      const item = node(movie ? 'video' : 'img');
      box.append(item);
      if (movie) {
        item.loop = item.muted = item.playsInline = true;
        item.autoplay = !paused;
        item.setAttribute('aria-label', slide.label || project);
        const syncPlayback = () => {
          if (!box.contains(item)) return;
          el('play').classList.toggle('stopped', item.paused);
          el('play').textContent = item.paused ? 'Play' : 'Pause';
        };
        item.onplaying = item.onpause = syncPlayback;
        syncPlayback();
        el('play').hidden = false;
      } else item.alt = slide.label || project;
      item.onerror = () => {
        if (box.contains(item)) {
          delete box.dataset.source;
          box.textContent = 'Preview unavailable';
          el('play').hidden = true;
        }
      };
      CCPreviews.load(item,slide.src);
    }
  }
  const shown = box.querySelector('img,video,canvas'), words = slide?.label || project;
  if (shown?.tagName === 'IMG') shown.alt = words; else shown?.setAttribute('aria-label',words);
  CCPreviews.swap(el('gallery'),files.map((a, i) => {
    const b = node(files.length > 1 ? 'button' : 'div');
    b.append(node('strong', a.label || 'Preview ' + (i + 1)), node('small',
      'Thread ' + (a.owner.title || 'not reported')),node('small',origin(a.owner)));
    if (files.length === 1) return b;
    b.dataset.key = fileKey(a);
    b.setAttribute('aria-pressed', String(a === slide));
    b.onclick = () => { selectedFile = fileKey(a); draw(); el('gallery').querySelector('[aria-pressed=true]')?.focus(); };
    return b;
  }));
}
function draw() {
  const term = el('search').value.toLowerCase().trim();
  const filter = el('models').value;
  const platform = el('platforms').value;
  const matching = reports.filter(t => (!filter || t.model === filter) && (!platform || t.tool === platform) &&
    [t.project, t.project_type, t.stack, t.feature, t.title, t.tool, t.model, t.question?.text, t.doing].some(x => x?.toLowerCase().includes(term)));
  const groups = new Map();
  for (const t of matching) {
    if (only && !needs(t)) continue;
    if (!groups.has(t.project)) groups.set(t.project, []);
    groups.get(t.project).push(t);
  }
  el('all').setAttribute('aria-pressed', String(!only));
  el('needs').setAttribute('aria-pressed', String(only));
  const pending = matching.filter(needs), before = pending.filter(t => t.old).length;
  el('needs').classList.toggle('pending', pending.length > 0);
  el('needs').textContent = CCPreviews.mine(pending.length - before,before);
  el('count').textContent = groups.size + (groups.size === 1 ? ' project' : ' projects');
  const sum = [...groups.values()].flat().length;
  el('total').textContent = sum + (sum === 1 ? ' thread' : ' threads');
  el('library').hidden = !groups.size;
  document.body.classList.toggle('empty', !reports.length && !sample);
  if (!groups.has(project)) project = groups.keys().next().value || '';
  const cards = [];
  for (const [key, group] of groups) {
    const b = node('button'); b.dataset.key = key;
    const files = media(reports.filter(t => t.project === key));
    const still = files.find(a => !isVideo(a)) || newestPreview(files);
    if (still) {
      const pic = node(isVideo(still) ? 'video' : 'img');
      if(isVideo(still)) {
        pic.preload='metadata'; pic.muted=true; pic.playsInline=true;
        pic.setAttribute('aria-hidden','true');
      } else pic.alt='';
      CCPreviews.loadWithRetry(pic,still.src,node('span', [...key][0].toUpperCase(), 'empty-pic'),()=>{}); b.append(pic);
    } else b.append(node('span', [...key][0].toUpperCase(), 'empty-pic'));
    const left = node('span'), blocked = group.filter(needs), was = blocked.filter(t => t.old).length;
    left.append(node('strong', key), node('small', blocked.length ? CCPreviews.waits(blocked.length - was,was) :
      group.length + (group.length === 1 ? ' thread' : ' threads'), blocked.length ? 'waiting' + (blocked.every(isStuck) ? ' stuck' : '') : ''));
    b.append(left); b.title = key; b.setAttribute('aria-pressed', String(key === project));
    b.onclick = () => {
      project = key; thread = selectedFile = ''; draw();
      el('list').querySelector('[aria-pressed=true]').focus({preventScroll:true});
    };
    cards.push(b);
  }
  CCPreviews.swap(el('list'),cards);
  const selected = el('list').querySelector('[aria-pressed=true]');
  const moved = revealed !== project; revealed = project;      // an update never pulls back a list that the person scrolled
  if (moved && selected && el('list').scrollHeight > el('list').clientHeight) {
    const box = el('list');
    const dy = selected.getBoundingClientRect().top - box.getBoundingClientRect().top;
    if (dy < 0 || dy + selected.clientHeight > box.clientHeight) box.scrollTop += dy;
  }
  if (moved && selected && el('list').scrollWidth > el('list').clientWidth) {
    el('list').scrollLeft = selected.offsetLeft - el('list').firstElementChild.offsetLeft;
  }
  el('prevProject').disabled = !selected?.previousElementSibling;
  el('nextProject').disabled = !selected?.nextElementSibling;
  el('stage').hidden = el('work').hidden = !groups.size;
  el('zero').hidden = !!groups.size;
  if (!groups.size) {
    showPreview([]);
    el('zero').replaceChildren();
    if (!reports.length && watching) return;
    if (!reports.length && !sample) {
      const a = node('a', 'Explore the example projects'); a.href = '?sample';
      const setup = node('a', 'Set up my projects \u2192', 'primary'); setup.href = '../index.html?mine#setup';
      el('zero').append(node('h2', 'Your first project'), node('p','Ask your AI to add a project and a preview. Updates will appear here as it works.'), setup, a);
    } else {
      const clear = node('button', 'Show all projects'); clear.onclick = resetFilters;
      el('zero').append(node('h2', 'No matches'), node('p','Try another project, model or status.'),clear);
    }
    return;
  }
  const rows = groups.get(project).sort((a,b) => Number(needs(b)) - Number(needs(a)));
  const t = rows.find(x => x.id === thread) || rows[0];
  thread = t.id;
  el('project').textContent = project;
  const previews = media(reports.filter(row => row.project === project));
  el('stack').textContent = [t.project_type, t.stack].filter(Boolean).join(' / ');
  // Prefer the selected thread. A decision with no media may use another
  // thread's project preview. Each file retains the reporter's attribution.
  if (!previews.some(a => fileKey(a) === selectedFile)) {
    const own = media([t]);
    const filtered = media(rows);
    selectedFile = fileKey(newestPreview(own) || newestPreview(filtered) || newestPreview(previews));
  }
  showPreview(previews);
  const helpers = t.helpers?.length;
  el('question').classList.toggle('waiting', needs(t)); el('question').classList.toggle('stuck', needs(t) && isStuck(t));
  el('question').replaceChildren(node('span', needs(t) ? CCPreviews.need(t,t.model||undefined) : t.old && t.state !== 'done' ? 'Old' : states[t.state], 'kicker'),
    node('p',latest(t)),node('small', description(t)));
  el('threads').textContent = 'Threads (' + rows.length + ')';
  el('sources').textContent = helpers ? helpers + (helpers === 1 ? ' helper' : ' helpers') : '';
  CCPreviews.swap(el('tasks'),rows.map(row => {
    const b = node('button'), head = node('span', '', 'meta');
    b.dataset.key = row.id; b.setAttribute('aria-pressed',String(row === t)); b.classList.toggle('old',!!row.old);
    const feature = node('span'), said = CCPreviews.kind(row) === 'asks' ? 'asks' : row.state;      // a question comes first, as on the board
    if (row.feature) feature.append(node('span','Feature','key'),node('span',row.feature));
    head.append(feature,node('b',row.old ? needs(row) ? CCPreviews.need(row,'It') : row.state === 'done' ? 'Done' : 'Old' : states[said],said));
    const title = node('span',null,'thread');
    title.append(node('span','Thread','key'),node('strong',row.title || 'not reported'));
    b.append(head,title,node('small',origin(row),'by'),node('small',latest(row)));
    if (!sample) b.append(CCPreviews.ageLabel(row));
    b.onclick = () => {
      thread = row.id; selectedFile = ''; draw();
      el('tasks').querySelector('[aria-pressed=true]').focus({preventScroll:true});
    };
    return b;
  }));
}
function resetFilters() {
  only = false;
  el('search').value = el('platforms').value = el('models').value = '';
  thread = selectedFile = '';
  draw();
}
function update(rows) {
  const focus = document.activeElement;
  const restore = focus?.closest('#tasks,#list,#gallery')?.id;
  reports = rows;
  for (const [id,key] of [['model','model'],['platform','tool']]) {
    const menu = el(id + 's');
    const last = initial ? incoming.get(id) : menu.value;
    const names = [...new Set(rows.map(t=>t[key]).filter(Boolean))].sort();
    // An open menu stays open while reports come in.
    if (JSON.stringify([...menu.options].slice(1).map(o => o.value)) !== JSON.stringify(names)) menu.replaceChildren(new Option('All ' + id + 's',''),...names.map(m => new Option(m,m)));
    menu.value = last && reports.some(t => t[key] === last) ? last : '';
  }
  if (rows.length || !watching) initial = false;
  draw();
  if (restore && !el(restore).contains(document.activeElement)) el(restore).querySelector('button[aria-pressed=true]')?.focus({preventScroll:true});
}
const currentProject = () => el('list').querySelector('[aria-pressed=true]');
el('prevProject').onclick = () => currentProject()?.previousElementSibling?.click();
el('nextProject').onclick = () => currentProject()?.nextElementSibling?.click();
el('play').onclick = async () => {
  const v = el('image').querySelector('video');
  if (!v) return;
  paused = !v.paused;
  if (paused) v.pause();
  else try { await v.play(); } catch { el('play').textContent = 'Retry'; }
};
el('search').oninput = el('platforms').onchange = el('models').onchange = () => { thread = selectedFile = ''; draw(); };
el('needs').onclick = () => { only = true; thread = selectedFile = ''; draw(); };
el('all').onclick = resetFilters;
if (watching) {
  document.querySelector('.brand').href = '../index.html?live';
  document.querySelector('footer a[href$="#setup"]').href = '../index.html?live#setup';
  el('studio').href = 'studio.html?live';
  for (const a of document.querySelectorAll('a[href="desk.html"]')) a.href='desk.html?live';
} else if (sample && CCWorkspace.local) {
  el('switch').href = '?live'; el('switch').textContent = 'My agents';
}
el('mode').textContent = sample ? 'Example' : watching ? 'My agents' : 'My reports';
el('summary').textContent = sample || watching ? 'Select a thread to see its latest update.' : 'Only projects your agents report appear here.';
if (!sample) {
  el('switch').textContent = 'Example'; el('switch').href = '?sample';
}
el('next').onclick = () => {
  if (step === events.length) {
    project = ''; step = 0; reports = structuredClone(original);
    el('summary').textContent = 'Back at the first report.';
  } else {
    const event = events[step++];
    const t = reports.find(x => x.id === event.thread);
    Object.assign(t,event.set); project = t.project;
    el('summary').textContent = 'Update ' + step + ' of ' + events.length + ' / ' + project;
    thread = t.id; selectedFile = fileKey(media([t]).findLast(a => a.src === event.set.makes?.at(-1)?.src));
  }
  only = false;
  el('platforms').value = el('models').value = el('search').value = '';
  if (!step) thread = selectedFile = '';
  update(reports);
  el('next').textContent = step === events.length ? 'Replay' : 'Next update \u2192';
};
CCWorkspace.start({
  source:sample ? 'sample' : 'board', refresh:3,
  onproblem(notes) { el('error').textContent = notes.join(' '); },
  onfeed(feed) {
    if (feed.off) { el('zero').textContent = 'The reader stopped. Try a supported browser.'; return; }
    const key = JSON.stringify(feed.threads);
    if (key === signature) {
      const t = reports.find(t => t.id === thread);
      // Retry only a failed preview, without replacing a healthy player.
      if (t && el('image').dataset.source === undefined) {
        showPreview(media(reports.filter(row => row.project === project)));
      }
      if (t && !sample && el('question').lastChild) {
        el('question').lastChild.textContent = description(t);
      }
      return;
    }
    signature = key;
    original = structuredClone(feed.threads);
    events = feed.events;
    el('next').hidden = !events.length;
    if (requested) {
      const first = feed.threads.find(t => t.id === requested);
      if (first) { project = first.project; thread = first.id; requested = null; }
    }
    update(feed.threads);
  }
});
