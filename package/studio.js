'use strict';
const el = id => document.getElementById(id);
const options = new URLSearchParams(location.search);
const watching = CCWorkspace.live;
const sample = options.has('sample');
const storage = 'swarmcam.studio.v1:' + location.pathname + (sample ? ':example' : watching ? ':live' : ':local');
const views = [
  ['focus','Focus','Watch one build and switch projects without leaving the board.'],
  ['wall','Project wall','See the newest preview from every project.'],
  ['compare','Compare','Pick two outputs and inspect them side by side.'],
  ['queue','Decisions','Find questions and blocked threads across projects.'],
  ['lanes','By model','See which projects each model is working on.']
];
const defaults = {version:1, face:'Handheld', name:'Command center',view:'focus',group:'model',accent:'gold',columns:'4',credits:true,features:true,asks:true};
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const scene = el('scene');
const pending = t => !!t.question || t.state === 'asks' || t.state === 'stuck';
const lamp = waiting => waiting.every(t => CCPreviews.kind(t) === 'stuck') ? 'stuck' : '';      // orange only when nobody asks
const unknown = 'Not reported';
const preview = rows => CCPreviews.latest(CCPreviews.media(rows));
const url = t => {
  const link = new URL(el('all').href);
  link.searchParams.set('pick',t.id);
  return link.href;
};
const nameOf = t => t.title || 'Untitled thread';
const validView = x => views.some(([v])=>v===x);
let config = {...defaults}, playing = !reduced.matches, active = '', rows = [], projects = new Map();
let pair = ['', ''], signature = '';
function node(tag,cls,text) {
  const n=document.createElement(tag);
  if(cls) n.className=cls;
  if(text) n.textContent=text;
  return n;
}
function validate(data) {
  if (data?.version===1) {
    if (data.face===undefined || data.face==='Pocket') data.face='Handheld';
    if (data.group===undefined) data.group='model';
  }
  if (!data || typeof data !== 'object' || Array.isArray(data) ||
      Object.keys(data).some(k=>!Object.hasOwn(defaults,k)) ||
      data.version!==1 || typeof data.name!=='string' || !data.name.trim() || data.name.length>48 ||
      !['Signal','Handheld','Circuit','Panel','Index'].includes(data.face) || !validView(data.view) || !['model','tool'].includes(data.group) || !['lime','sky','gold','paper'].includes(data.accent) ||
      !['2','3','4'].includes(data.columns) ||
      !['credits','features','asks'].every(k=>typeof data[k]==='boolean')) throw Error('Invalid layout');
  return {...data};
}
function message(s){ el('message').textContent=s; }
try {
  const saved=localStorage.getItem(storage);
  if (saved) config=validate(JSON.parse(saved));
} catch {message('Storage unavailable or invalid. You can import a layout.');}
// A file-capable assistant can compose a local URL. Nothing writes to storage on open.
function applyLink() {
  const candidate={...config};
  for(const key of ['name','view','face','accent','group','columns']) {
    if(options.has(key)) candidate[key]=options.get(key);
  }
  for(const key of ['credits','features','asks']) {
    if(options.has(key)) {
      const value=options.get(key);
      if(!['true','false'].includes(value)) throw Error('Invalid setting');
      candidate[key]=value==='true';
    }
  }
  if (candidate.accent==='blue') candidate.accent='sky';
  config=validate(candidate);
}
let validLink=true;
try { applyLink(); }
catch {
  validLink=false;
  const warning=node('p','link-warning','This link has an invalid setting. Showing your current layout.');
  warning.setAttribute('role','alert');
  el('canvas').prepend(warning);
  message(warning.textContent);
}
el(sample?'sample':'mine').setAttribute('aria-current','page');
if (CCWorkspace.local) {
  el('mine').href = '?live'; el('mine').textContent = 'My agents';
}
if (watching) {
  el('home').href='../index.html?live';
  el('all').href='projects.html?live';
  document.querySelector('footer a[href$="#setup"]').href='../index.html?live#setup';
} else if (sample) el('all').href='projects.html?sample';
else {
  el('home').href='../index.html?mine';
  document.querySelector('footer a[href$="#setup"]').href='../index.html?mine#setup';
}
function settings() {
  el('boardName').textContent=config.name.trim() || defaults.name;
  document.title=el('boardName').textContent+' | Swarm Cam';
  document.body.dataset.accent=config.accent;
  document.body.dataset.face=config.face;
  scene.dataset.columns=config.columns;
  for (const key of ['features','credits','asks']) document.body.classList.toggle('without-'+key,!config[key]);
}
function loadControls() {
  for(const key of ['accent','columns','name','group','face']) el(key).value=config[key];
  for(const key of ['credits','features','asks']) el(key).checked=config[key];
  settings();
}
for (const key of ['name','face','accent','columns','features','credits','asks']) {
  el(key).oninput = e => {
    const input=e.target;
    config[key]=input.type==='checkbox' ? input.checked : input.value;
    settings();
    if (key==='columns' && config.view!=='wall') selectView('wall');
    message('Previewing changes. Save to keep them.');
  };
}
function snapshot() {return {...config,name:config.name.trim()||defaults.name};}
el('save').onclick=()=>{
  try {
    localStorage.setItem(storage,JSON.stringify(snapshot()));
    message('Saved for '+(sample?'the example':watching?'My agents':'My reports')+' in this browser.');
  } catch {message('Browser storage is unavailable. Export a layout instead.');}
};
el('reset').onclick=()=>{
  config={...defaults}; active=''; pair=['','']; loadControls();draw();
  message('Defaults restored. Save to keep them.');
};
el('export').onclick=()=>{
  const link=node('a');
  const object=URL.createObjectURL(new Blob([JSON.stringify(snapshot(),null,2)+'\n'],{type:'application/json'}));
  link.href=object;link.download='swarm-cam-layout.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(object),2000);
};
el('load').onclick=()=>el('file').click();
el('file').onchange=async e=>{
  const file=e.target.files[0]; e.target.value='';
  if (!file) return;
  try {
    if (file.size>8192) throw Error();
    config=validate(JSON.parse(await file.text()));
    loadControls(); draw();message('Layout imported. Save to keep it.');
  } catch {message('Invalid layout. Choose a Swarm Cam layout file.');}
};
function expand(value) {
  document.body.classList.toggle('expanded',value);
  el('expand').textContent=value ? 'Edit layout' : 'Full screen';
  if(value) window.scrollTo(0,0);
}
el('expand').onclick=()=>expand(!document.body.classList.contains('expanded'));
document.addEventListener('keydown',e=>{if(e.key==='Escape')expand(false);});

function syncMotion() {
  const videos=scene.querySelectorAll('video:not([data-still])');
  el('motion').hidden=!videos.length;
  el('motion').classList.toggle('paused',!playing);
  el('motion').textContent=playing?'Pause previews':'Play previews';
  for (const v of videos) {
    if(!playing) v.pause();
    else if(v.paused) v.play().catch(()=>{
      if(v.isConnected && !v.error && v.paused && playing) {playing=false;syncMotion();}
    });
  }
}
el('motion').onclick=()=>{playing=!playing;syncMotion();};
reduced.onchange=()=>{playing=!reduced.matches;syncMotion();};
let parts=[];      // what the next drawing of the scene is made of
function frame(item,compact=false) {
  const box=node('span','frame');
  const fallback=node('span','missing','No preview');
  if (!item) {box.append(fallback);return box;}
  const movie=/\.(webm|mp4)$/i.test(item.src);
  const pic=node(movie?'video':'img');
  if (movie) {
    pic.playsInline=pic.loop=pic.muted=true;
    pic.setAttribute('aria-label',item.label||item.owner.project);
    if(compact) {pic.preload='metadata';pic.dataset.still='true';}
  } else pic.alt=item.label || item.owner.project;
  CCPreviews.loadWithRetry(pic,item.src,fallback,syncMotion);
  box.append(pic);
  return box;
}
function credit(t) {
  const block=node('span','credit');
  block.append(node('span','features',(watching && !t.feature ? '' : 'Feature  '+(t.feature||unknown)+'   /   ')+'Thread  '+nameOf(t)),
    node('span','credits','Platform  '+(t.tool||unknown)+'   /   Model  '+(t.model||unknown)));
  if (!sample) block.append(CCPreviews.ageLabel(t));
  return block;
}
function labels(t) {
  const box=node('span','identity');
  box.append(node('strong','',t.project),node('span','stack',[t.project_type,t.stack].filter(Boolean).join(' / ')));
  return box;
}
function askLink(t) {
  const link=node('a','ask');
  link.href=url(t);
  link.append(node('b',lamp([t]),CCPreviews.need(t,t.model||undefined)),
    node('span','',t.question?.text || t.doing || nameOf(t)),node('span','go','\u2197'));
  link.title='Open thread / '+nameOf(t);
  return link;
}
function tile(list,item,hero=false) {
  const t=item?.owner||list[0], box=node('article',hero?'hero':'tile');box.dataset.part=t.project;
  const link=node('a','visual');link.href=url(t);link.dataset.part='visual';
  link.append(frame(item),labels(t),credit(t));
  box.append(link);
  for (const ask of list.filter(pending)) {
    const question=askLink(ask);
    if(t.id!==ask.id) {
      const source=node('span','ask-source');
      source.append(node('span','credits','Platform  '+(ask.tool||unknown)),
        node('span','features','Thread  '+nameOf(ask)));
      if (!sample) source.append(CCPreviews.ageLabel(ask));
      question.prepend(source);
    }
    box.append(question);
  }
  return box;
}
function focusScene() {
  const list=projects.get(active);
  parts.push(tile(list,preview(list),true));
  const picker=node('div','picker');picker.dataset.part='picker';picker.setAttribute('aria-label','Switch project');
  for (const [name,group] of projects) {
    const b=node('button','pick');
    const media=CCPreviews.media(group);
    const still=media.find(m=>!/\.(mp4|webm)$/i.test(m.src));
    b.append(frame(still||preview(group),true),node('span','',name));
    b.dataset.key=name;
    b.setAttribute('aria-pressed',String(name===active));
    b.onclick=()=>{active=name;draw();};
    b.title=name;
    if (group.some(pending)) b.append(node('span','dot '+lamp(group.filter(pending)),'\u25cf'));
    picker.append(b);
  }
  parts.push(picker);
}
function compareScene() {
  const files=[...new Map(CCPreviews.media(rows).map(m=>[m.src,m])).values()];
  if (files.length<2) {parts.push(node('p','empty','Add at least two previews to compare.'));return;}
  const key=m=>JSON.stringify([m.owner.id,m.src,m.id]);
  const primary=preview(projects.get(active));
  const left=files.find(f=>key(f)===pair[0]) || files.find(f=>f.src===primary?.src) || files[0];
  const alternate=[...projects.values()].map(preview).find(m=>m && m.owner.project!==left.owner.project && m.src!==left.src);
  const right=files.find(f=>key(f)===pair[1] && key(f)!==key(left)) || alternate || files.find(f=>key(f)!==key(left));
  pair=[key(left),key(right)];
  [left,right].forEach((item,index)=>{
    const group=node('div','take');
    const select=node('select');select.dataset.value=pair[index];select.setAttribute('aria-label',index?'Right preview':'Left preview');
    for(const file of files) {
      const choice=new Option(file.owner.project+' / '+(file.label || nameOf(file.owner)),key(file));
      choice.selected=choice.value===pair[index];
      choice.disabled=choice.value===pair[1-index];
      select.add(choice);
    }
    select.onchange=()=>{pair[index]=select.value;draw();scene.querySelectorAll('select')[index].focus({preventScroll:true});};
    group.append(select,tile([item.owner],item));parts.push(group);
  });
}
function queueScene() {
  const waiting=rows.filter(pending);
  if (!waiting.length) {parts.push(node('p','empty','No open questions or blocked threads.'));return;}
  for(const t of waiting) {
    const group=projects.get(t.project), item=preview([t])||preview(group);
    const card=node('article','request');card.dataset.part=t.id;
    const view=node('a','visual');view.href=url(item?.owner||t);view.dataset.part='visual';
    view.append(frame(item),node('span','credits','Preview   /   '+(item?nameOf(item.owner)+' \xb7 '+(item.owner.model||unknown):'Not available')));
    const info=node('div','answer');
    info.append(labels(t),askLink(t),credit(t));
    card.append(view,info);parts.push(card);
  }
}
function lanesScene() {
  const byTool=el('group').value==='tool';
  const groups=groupBy(rows,byTool?'tool':'model');
  for (const [name,items] of groups) {
    const lane=node('section','lane');lane.dataset.part=name;
    const title=node('h3','',name);title.append(node('span','',String(items.length)));lane.append(title);
    for (const t of items.sort((a,b)=>Number(pending(b))-Number(pending(a)))) {
      const link=node('a','job');link.href=url(t);link.dataset.part='job';
      const image=preview([t]);
      if (image) link.append(frame(image));
      link.append(node('strong','',t.project),...(watching && !t.feature ? [] : [node('span','features','Feature  '+(t.feature||unknown))]),node('span','features','Thread  '+nameOf(t)),
        node('span','credits',(byTool?'Model  ':'Platform  ')+(byTool?t.model||unknown:t.tool||unknown)));
      if (!sample) link.append(CCPreviews.ageLabel(t));
      if (pending(t)) link.append(node('span','flag '+lamp([t]),t.old?CCPreviews.need(t,'It'):CCPreviews.kind(t)==='stuck'?'Stuck':'Needs you'));
      lane.append(link);
    }
    parts.push(lane);
  }
}
function groupBy(list,key) {
  const groups=new Map();
  for(const t of list) {
    const label=t[key]||unknown;
    if (!groups.has(label)) groups.set(label,[]);
    groups.get(label).push(t);
  }
  return groups;
}
function draw() {
  const index=views.findIndex(([v])=>config.view===v);
  el('position').textContent=(index+1)+' / '+views.length;
  const tools=config.view==='lanes' && config.group==='tool';
  el('current').textContent=tools?'By platform':views[index][1];
  el('caption').textContent=tools?'See work grouped by the tool reporting it.':views[index][2];
  el('rail').lastElementChild.lastElementChild.textContent=config.group==='tool'?'By platform':'By model';
  for (const b of el('rail').children) b.setAttribute('aria-pressed',String(b.dataset.view===config.view));
  el('group').hidden=config.view!=='lanes';
  el('asks').parentElement.title=config.view==='queue'?'Decisions are always shown in this view':'';
  el('asks').disabled=config.view==='queue';
  el('columns').title='Change columns and switch to Project wall';
  const waiting=rows.filter(pending), past=waiting.filter(t=>t.old).length;
  const count=(n,label)=>n+' '+label+(n===1?'':'s');
  el('count').textContent=count(projects.size,'project')+'   /   '+count(rows.length,'thread')+'   /   '+CCPreviews.waits(waiting.length-past,past);
  if (!projects.has(active)) active=projects.keys().next().value;
  const prev=scene.querySelector('.picker');
  const offset=prev?[prev.scrollTop,prev.scrollLeft]:[0,0];
  const before=new Set(scene.querySelectorAll('video'));
  const time=new Map([...before].map(v=>[v.src,v.currentTime]));
  const same=scene.dataset.view===config.view;
  const scroll=same?[scene.scrollLeft,scene.scrollTop]:[0,0];
  parts=[];scene.dataset.view=config.view;
  if (!rows.length && watching) {scene.replaceChildren();return;}
  if (!rows.length) {
    const empty=node('div','empty');
    const link=node('a','',sample?'Back to examples':'Set up with AI \u2197');link.href=sample?'../index.html':'../index.html?mine#setup';
    empty.append(node('h2','',sample?'Example unavailable':'No projects yet'),
      node('p','','Have your AI report a project to this folder.'),link);
    parts.push(empty);
  } else if(config.view==='focus') focusScene();
  else if(config.view==='wall') for(const group of projects.values()) parts.push(tile(group,preview(group)));
  else if(config.view==='compare') compareScene();
  else if(config.view==='queue') queueScene();
  else lanesScene();
  CCPreviews.swap(scene,parts);
  for(const v of scene.querySelectorAll('video')) if(!before.has(v) && time.has(v.src)) v.currentTime=time.get(v.src);
  const picker=scene.querySelector('.picker');
  if(picker) picker.scrollTo(offset[1],offset[0]);
  scene.scrollTo(...scroll);
  syncMotion();
  if(!same) revealSelection();
}
function revealSelection(){
  const rail=el("rail"), b=rail.querySelector("[aria-pressed=true]");
  const dx=b.getBoundingClientRect().left-rail.getBoundingClientRect().left;
  if(dx<0 || dx+b.offsetWidth>rail.clientWidth) rail.scrollLeft+=dx;
}
function selectView(view,focus=false) {
  config.view=view;draw();
  message('Previewing changes. Save to keep them.');
  const b=el('rail').querySelector('[aria-pressed=true]');
  if(focus) b.focus({preventScroll:true});
}
function step(delta,focus) {
  const i=views.findIndex(([v])=>v===config.view);
  selectView(views[(i+delta+views.length)%views.length][0],focus);
}
for(const [key,label] of views) {
  const b=node('button');b.dataset.view=key;
  const thumb=node('img');thumb.alt='';thumb.src='sample/pictures/layout-'+key+'.jpg';
  b.append(thumb,node('span','',label));b.onclick=()=>selectView(key);
  el('rail').append(b);
}
el('rail').onkeydown=e=>{
  const delta={ArrowRight:1,ArrowLeft:-1}[e.key];
  if(delta){e.preventDefault();step(delta,true);}
};
el('prev').onclick=()=>step(-1,false);
el('next').onclick=()=>step(1,false);
el('group').onchange=()=>{
  config.group=el('group').value;
  draw();message('Previewing changes. Save to keep them.');
};
loadControls();
if(validLink && options.get('board')==='1') expand(true);
CCWorkspace.start({source:sample?'sample':'board',refresh:3,
  onproblem:notes=>{el('problem').textContent=notes.join(' ');},
  onfeed:feed=>{
    const mark=JSON.stringify(feed.threads);
    if(signature===mark)return;
    signature=mark;rows=feed.threads;projects=groupBy(rows,'project');draw();
  }
});
