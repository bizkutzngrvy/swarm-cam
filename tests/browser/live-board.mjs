// A loopback fixture with fictional sessions. Never open the user's agent folders.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {pathToFileURL} from 'node:url';
const pw = await import(process.argv[2] ? pathToFileURL(process.argv[2]).href : 'playwright');
const root = new URL('../../',import.meta.url);
const types = {js:'text/javascript',html:'text/html',css:'text/css',svg:'image/svg+xml',jpg:'image/jpeg'};
const picture = 'live/pictures/0123456789abcdef.jpg';
const row = {id:'x',project:'Birdhouse',tool:'Codex',title:'Landing',state:'working',
  seen_at:new Date().toISOString(), makes:[{src:picture,kind:'picture'}]};
const source = (tool,found) => ({tool,found,state:found?'ok':'none',note:found?'':'Looked in '+(tool==='Codex'?'.codex/sessions':'.claude/projects')+'.'});
const feed = (threads=[],claude=0,codex=0) => ({live:true,at:new Date().toISOString(),version:'0.1.1',threads,
  sources:[source('Claude Code',claude),source('Codex',codex)]});
let missing = false;
let run = 1, manualTitle = 'Manual', manualAsk = false;
let current = feed(), stopped = false, manual = false, calls = 0;
const requests = [], errors = [];
const server = createServer((req,res)=>{
  let name = new URL(req.url,'http://localhost').pathname.slice(1);
  // The sandbox is redirected to an address valid for only one run.
  if (name==='package/reader/reader.html') {
    res.writeHead(302,{Location:'/frame/'+run+req.url,'Cache-Control':'no-store'});
    return res.end();
  }
  if (name.startsWith('frame/')) {
    if (!name.startsWith('frame/'+run+'/')) { res.writeHead(403); return res.end(); }
    name=name.slice(('frame/'+run+'/').length);
  }
  if (name==='live/feed.json') {
    calls++;
    res.writeHead(stopped?503:200,{'content-type':'application/json'});
    const result = JSON.stringify(current);
    return setTimeout(()=>res.end(result), calls===1 ? 3650 : 150);
  }
  res.setHeader('content-type',types[name.split('.').pop()]||'text/plain');
  if (name==='live/pictures/0123456789abcdef.gif') {
    res.setHeader('content-type','image/gif');
    return res.end(Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64'));
  }
  if (name==='package/board/agents.js') return res.end(manual?'CC.agents(["manual.js","broken.js"]);':'CC.agents([]);');
  if (name==='package/board/manual.js') return res.end('CC.thread('+JSON.stringify({...row,title:manualTitle,project:'Garden',tool:'Other',question:manualAsk?{text:'Keep the garden?'}:null})+');');
  if (missing && name===picture) { res.writeHead(404);return res.end(); }
  const path = name===picture?'package/sample/pictures/cloud-climb.jpg':name;
  if (/^package\/sample\/pictures\/layout-(?:focus|wall|lanes|queue|compare)\.jpg$/.test(name)) return res.end(readFileSync(new URL(name,root)));
  if (/^(?:package\/)?(?:reader\/)?[a-z-]+\.(?:js|css|svg|html)$/.test(path)||name===picture) {
    try {return res.end(readFileSync(new URL(path,root)));} catch {}
  }
  res.writeHead(404);res.end();
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base = 'http://127.0.0.1:'+server.address().port+'/';
const browser = await (pw.chromium||pw.default.chromium).launch();
try {
  const page = await browser.newPage({reducedMotion:'reduce',viewport:{width:1440,height:900}});
  page.setDefaultTimeout(9000);
  page.on('request',r=>requests.push(r.url()));
  page.on('pageerror',e=>errors.push(e.message));
  const status = term => page.waitForFunction(term=>document.querySelector('#detection')?.innerText.includes(term),term);
  const rows = n => page.waitForFunction(n=>document.querySelectorAll('#rows .row').length===n,n);
  const capture = async name=>{ if(process.argv[3]) {
    await page.evaluate(()=>Promise.all(Array.from(document.images,img=>img.decode().catch(()=>{}))));
    await page.screenshot({path:process.argv[3]+'/'+name+'.png'});
  } };
  await page.goto(base+'index.html?live',{waitUntil:'domcontentloaded'});
  await status('Looking'); await capture('looking');
  await page.waitForFunction(()=>performance.now()>=3100);
  assert.equal(await page.getAttribute('#detection','data-state'),'looking','slow initial scan');
  await status('No sessions'); await capture('empty');
  assert.match(await page.innerText('#detection'),/Claude Code and Codex on this computer/);
  assert.doesNotMatch(await page.innerText('#detection'),/\.claude|\.codex/);
  await page.getByRole('link',{name:'Add another tool'}).click();
  await page.waitForSelector('#setup[open]');
  assert.match(await page.innerText('#setup'),/Started with the one-line command.*Download Swarm Cam/);
  await capture('add-another-tool');
  await page.click('#dismiss');
  assert.equal(await page.getByRole('link',{name:'See the example'}).evaluate(a=>a.href),base+'index.html');
  assert.match(await page.innerText('#detection'),/Start a/);
  assert.equal(await page.innerText('#source'),'My agents');
  await page.click('#workspace');
  assert.equal(await page.getByRole('link',{name:'Manual reports'}).evaluate(a=>a.href),base+'index.html?mine');
  await page.click('#dismiss');
  const bad = ['live/pictures/a.jpg','live/pictures/0123456789abcdef.svg','live/pictures/0123456789abcdef.jpg?x',
    '../'+picture,'board/pictures/bad.jpg','sample/pictures/bad.jpg','https://invalid.test/track.jpg'];
  current = feed([{...row,said:'hidden data',helpers:[{}],next:['ok',false],doing:'<b>literal</b>',
    makes:[...bad.map(src=>({src,label:'invalid'})),...row.makes]},row,{...row,id:'z',project:'x'.repeat(81)}],0,1);
  await rows(1); await status('Codex');
  assert.match(await page.innerText('#detection'),/Claude Code.*none|No Claude Code/i);
  assert.match(await page.innerText('#detail'),/<b>literal<\/b>/);
  assert.doesNotMatch(await page.innerText('#detail'),/hidden data|\bok\b/);
  assert.equal(await page.textContent('.agents b'),'');
  assert.doesNotMatch(await page.innerText('main'),/Unreported|Not told|Helpers unknown/);
  await page.waitForFunction(()=>document.querySelector('#picture img')?.naturalWidth);
  assert.equal(await page.locator('#picture img').evaluate(e=>e.src),base+picture);
  await capture('partial');
  assert.equal(await page.evaluate(p=>CCReader.clean.picture(p),picture),null);
  assert.equal(await page.innerText('#systems b'),'Codex');
  assert.ok(await page.evaluate(()=>{
    const clean=CCReader.clean;
    const files=['board/pictures/a.gif','board/pictures/b.svg'].map(src=>({src}));
    if(clean.picture(files[1].src) || CCPreviews.media([{makes:files}]).map(m=>m.src).join()!==files[0].src) return false;
    const path='live/pictures/0123456789abcdef.';
    return ['png','jpg','jpeg','webp','gif','webm','mp4'].every(ext=>{
      const src=path+ext;
      return clean.liveThread({id:'item',makes:[{src}]}).makes[0].src===src &&
        clean.thread({id:'item',makes:[{src}]}).makes===null;
    });
  }));
  const gif='live/pictures/0123456789abcdef.gif';
  current=feed([{...row,makes:[{src:gif,kind:'picture'}]}],0,1);
  await page.waitForFunction(()=>document.querySelector('#picture img')?.src.startsWith('data:image/png'));
  current = feed([row,{...row,id:'two',project:'Snow',title:'Night',tool:'Claude Code',makes:[],state:'asks',question:{text:'Ready?'}}],1,1);
  manual=true;
  await rows(3); await status('Found 2'); await capture('found');
  assert.match(await page.innerText('#detection'),/Claude Code.*Codex/);
  assert.match(await page.innerText('#rows'),/Manual/);
  assert.equal(await page.locator('.row img').count(),1);
  assert.equal(await page.innerText('#a-todo'),'Ready?');
  assert.match(await page.innerText('#systems'),/Claude Code\s+1 waiting/);
  assert.ok(calls>=3 && calls<=6);
  manualAsk=true;
  stopped=true;
  await status('stopped');
  await page.waitForFunction(()=>document.querySelector('#a-todo').textContent==='Keep the garden?');
  await capture('stopped');
  assert.match(await page.innerText('#systems'),/Codex\s+Old/);
  assert.match(await page.innerText('#systems'),/Claude Code\s+1 waited/);
  assert.match((await page.locator('.row.old').allInnerTexts()).join(' '),/Asked you/);
  assert.match(await page.innerText('#rows'),/Ready\?/);
  assert.doesNotMatch(await page.innerText('#news'),/agents\.js/);
  assert.match(await page.innerText('#systems'),/Other\s+1 waiting/);
  assert.equal(await page.locator('.row.old').count(),2);
  assert.doesNotMatch((await page.locator('.row.old').allInnerTexts()).join(' '),/seen just now/);
  // One asks now, one asked before the stop: two counts, and only the first is a call.
  assert.equal(await page.innerText('#counts [data-go=asks]'),'1 asks you / 1 asked you');
  assert.match(await page.title(),/^\(1\)/);
  assert.match(await page.innerText('#news'),/broken.js/);
  assert.equal(await page.locator('#alert:visible').count(),1);
  manualAsk=false;
  run++;
  manualTitle='Garden after restart';
  stopped=false; current.sources[0]={tool:'Claude Code',state:'error',found:0,note:'Cannot read projects.'};
  current.threads=[row];
  await status('Cannot read projects');await rows(2);
  assert.equal(await page.locator('.row.old').count(),0);
  await page.getByText(manualTitle,{exact:true}).first().waitFor();
  // A restart between polls still changes the frame address.
  run++;
  manualTitle='Garden after quick restart';
  await page.getByText(manualTitle,{exact:true}).first().waitFor({timeout:14000});
  await page.click('#overview');await page.waitForSelector('.channel img');
  assert.ok(page.url().includes('?live'));
  assert.equal(await page.getByRole('link',{name:'Example',exact:true}).evaluate(a=>a.href),base+'index.html');
  assert.equal(await page.locator('#switch').evaluate(a=>a.href),base+'index.html?live');
  await capture('live-wall');
  assert.equal(await page.locator('.channel .missing').count(),1);
  await page.locator('.channel').first().press('Enter');
  await page.waitForSelector('#image img');
  assert.match(await page.innerText('#project'),/Birdhouse/);
  await capture('live-threads');
  await page.click('#studio');await page.waitForSelector('#scene img');
  assert.match(await page.innerText('#scene'),/Birdhouse/);
  await capture('live-studio');
  await page.fill('#name','My live layout');
  await page.click('#save');
  assert.ok(await page.evaluate(()=>localStorage.getItem('swarmcam.studio.v1:/package/studio.html:live')?.includes('My live layout') &&
    !localStorage.getItem('swarmcam.studio.v1:/package/studio.html:local')));
  await page.click('#home');await rows(2);
  manual=false;
  current=feed([{...row,state:'done'}],0,1);
  await page.reload();
  await page.waitForSelector('.rest-row.active');
  assert.equal(await page.getAttribute('#tab-done','aria-pressed'),'true');
  current=feed(Array.from({length:60},(_,i)=>({...row,id:'n'+i,project:'雪'.repeat(70)+i,title:'🚀'.repeat(75),
    state:i?'working':'asks',question:i?null:{text:'Long'.repeat(75)},makes:[]})),0,60);
  await rows(60);
  assert.equal(await page.getAttribute('#tab-live','aria-pressed'),'true');
  for(const width of [390,1440,2560]){
    await page.setViewportSize({width,height:width===390?844:width===1440?900:1440});
    await page.evaluate(()=>document.fonts.ready);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await capture('sixty-'+width);
  }
  await page.locator('.row .label').first().focus();await page.keyboard.press('ArrowDown');
  assert.ok(await page.locator('.row .label').nth(1).evaluate(e=>e===document.activeElement));
  assert.ok(requests.every(url=>url.startsWith(base)||url.startsWith('data:')));
  assert.ok(!requests.some(url=>url.includes('bad.jpg')||url.includes('/sample/')&&!url.includes('/pictures/layout-')||url.includes('/live/pictures/')&&url!==base+picture&&url!==base+gif));
  await page.close();
  const local = base.replace('127.0.0.1','localhost');
  const extra = await browser.newPage({reducedMotion:'reduce'});
  extra.on('pageerror',e=>errors.push(e.message));
  extra.setDefaultTimeout(6500);
  current=feed([{...row,title:'Session in Birdhouse, 2:14 PM'}],0,1);
  await extra.goto(local+'index.html?live');
  await extra.waitForSelector('#detection[data-state=found]');
  for (const width of [1440,390]) {
    await extra.setViewportSize({width,height:width===390?844:900});
    await extra.evaluate(()=>document.fonts.ready);
    if (process.argv[3]) await extra.screenshot({path:process.argv[3]+'/session-'+width+'.png'});
    const labels = await extra.locator('.row .label,#p-name').evaluateAll(list=>list.map(e=>[e.textContent,e.scrollWidth<=e.clientWidth+1 && e.scrollHeight<=e.clientHeight+1]));
    assert.deepEqual(labels,[['Session in Birdhouse, 2:14 PM',true],['Session in Birdhouse, 2:14 PM',true]],'title fits at '+width);
  }
  // Three counts stay inside their tile on a phone, and a wait reads the same on every page.
  const [fresh,old] = [0,90].map(min=>new Date(Date.now()-min*60000).toISOString());
  const crowd = doing => ['Codex','Claude Code'].flatMap(tool=>['working','working','working','asks','asks','asks','stuck','stuck'].map((state,i)=>
    ({...row,id:tool+i,tool,project:'P'+i%3,title:tool+' '+i,state,doing:i||tool!=='Codex'?'Same as before':doing,seen_at:state==='working'?fresh:old,
      question:state==='asks'?{text:'Which one?'}:null,makes:[]})));
  current=feed(crowd('First'),8,8);
  await extra.goto(local+'index.html?live');
  await extra.waitForFunction(()=>document.querySelectorAll('#rows .row').length===16);
  assert.deepEqual(await extra.locator('.system').evaluateAll(l=>l.map(e=>[e.querySelector('strong').textContent,
    e.querySelector('strong').getBoundingClientRect().right<=e.getBoundingClientRect().right])),Array(2).fill(['3 working / 3 waiting / 2 stuck',true]));
  assert.ok(await extra.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.match(await extra.locator('.row.st-asks .word').first().innerText(),/90 min ago/);
  // An update builds only what changed again. The keyboard and the pages' own lists stay where they were.
  await extra.setViewportSize({width:1440,height:900});
  for (const [path,box,view] of [['projects','#tasks'],['projects','#list'],['studio','#scene','focus'],['studio','#scene','wall'],['studio','#scene','queue'],['studio','#scene','lanes']]) {
    current=feed(crowd('First'),8,8);
    await extra.goto(local+'package/'+path+'.html?live');
    await extra.waitForSelector(box+' :is(a,button)');
    if (view) await extra.click('#rail [data-view='+view+']');
    const before = await extra.evaluate(box=>{
      const all=[...document.querySelectorAll(box+' :is(a,button)')];window.held=all.at(-1);held.focus();
      return held.textContent;
    },box);
    current=feed(crowd('Second'),8,8);
    const asked = calls;
    while (calls<asked+2) await extra.waitForTimeout(100);
    await extra.waitForTimeout(300);
    assert.ok(await extra.evaluate(()=>held.isConnected&&held===document.activeElement),path+' '+(view||box)+' keeps '+before);
  }
  // A project that ends hands the keyboard on. Who waits now and who waited before are two counts.
  await extra.goto(local+'package/studio.html?live');
  await extra.waitForSelector('.pick');
  assert.deepEqual(await extra.evaluate(()=>{
    const show=list=>{rows=list;projects=groupBy(rows,'project');draw();}, all=rows, name=()=>document.activeElement.textContent.replace(/^No preview|\u25cf$/g,'');
    selectView('focus');scene.querySelectorAll('.pick')[1].focus();
    const first=name();show([{...all.find(t=>t.project===first),id:'new'},...all]);
    const more=name()===first;show(all.filter(t=>t.project!==first));
    const gone=document.activeElement.className;show(all.map((t,i)=>({...t,old:i<8})));
    return [more,gone,el('count').textContent.split('   /   ').slice(2).join(' / ')];
  }),[true,'pick','5 waiting / 5 waited']);
  await extra.goto(local+'package/projects.html?live');
  await extra.waitForSelector('#tasks button');
  assert.deepEqual(await extra.evaluate(()=>{
    const same=reports.slice(0,3).map((t,i)=>({...t,project:'One',makes:[{label:'Shot '+i,src:'sample/pictures/cloud-climb.jpg'}]}));
    const on=()=>[el('gallery').querySelector('[aria-pressed=true] strong').textContent,el('image').firstChild.alt];
    update(same);el('gallery').children[1].click();const picked=on();update([...same].reverse());const turned=on();
    update(same.map((t,i)=>({...t,state:'asks',old:i>0})));
    return [picked,turned,el('needs').textContent,el('list').querySelector('small').textContent];
  }),[['Shot 1','Shot 1'],['Shot 1','Shot 1'],'Needs me (1) / before (2)','1 waiting / 2 waited']);
  current=feed([row],0,1);
  await extra.goto(local+'package/desk.html?live');
  await extra.getByText(/found sessions stay private/i).waitFor();
  await extra.clock.install();
  for (const [path,selector,none='.missing'] of [['overview.html','.channel'],['studio.html','#scene'],['projects.html','#list','.empty-pic']]) {
    missing = true;
    await extra.goto(local+'package/'+path+'?live');
    await extra.waitForSelector(selector+' '+none);
    missing = false;
    await extra.clock.fastForward(18000);
    assert.ok(await extra.locator(selector+' '+none).count());
    await extra.clock.fastForward(13000);
    await extra.waitForFunction(selector=>document.querySelector(selector+' img')?.naturalWidth>0,selector);
  }
  stopped=true;
  const before = calls;
  await extra.goto(local+'index.html?live');
  await extra.waitForSelector('#detection[data-state=looking]');
  await extra.waitForSelector('#detection[data-state=stopped]',{timeout:9000});
  assert.ok(calls>=before+3,'wait for three startup failures');
  // Each source is current only if it was read: the live feed and each board file have their own record.
  const down = {live:false,manifest:false,file:false};
  const told = (id,project,tool,more={}) => ({id,project,tool,title:id,state:'asks',question:{text:id+'?'},seen_at:new Date().toISOString(),...more});
  let answer = feed([told('oak','Oak','Codex'),told('ash','Ash','Claude Code'),told('elm','Elm','Codex')],1,2);
  let report = told('manual','Oak','Other');
  const sources = async () => {
    const ctx = await browser.newContext({reducedMotion:'reduce',viewport:{width:1440,height:900}});
    await ctx.addInitScript(()=>{window.EventSource=undefined;});      // asking only, so a failed answer is a failed answer
    const script = (route,fail,body) => route.fulfill({status:fail?503:200,contentType:'text/javascript',body:fail?'':body});
    await ctx.route('**/live/feed.json',r=>down.live?r.fulfill({status:503}):r.fulfill({json:answer}));
    await ctx.route('**/board/agents.js*',r=>script(r,down.manifest,'CC.agents(["extra.js"]);'));
    await ctx.route('**/board/extra.js*',r=>script(r,down.file,'CC.thread('+JSON.stringify(report)+');'));
    ctx.on('weberror',e=>errors.push(e.error().message));
    return ctx;
  };
  const table = await sources();
  const surfaces = await Promise.all(['index','package/projects','package/studio','package/overview'].map(async path => {
    const p = await table.newPage();
    await p.goto(base+path+'.html?live');
    return p;
  }));
  const look = () => Promise.all([
    surfaces[0].evaluate(()=>[document.title.match(/^\((\d+)\)/)?.[1]||'0',document.querySelector('#counts [data-go=asks]').textContent,
      document.getElementById('a-seen').title,document.getElementById('news').textContent.includes('agents.js')]),
    surfaces[1].evaluate(()=>document.getElementById('needs').textContent),
    surfaces[2].evaluate(()=>document.getElementById('count').textContent.split('   /   ').slice(2).join(' / ')),
    surfaces[3].evaluate(()=>[document.getElementById('urgent').textContent,
      [...document.querySelectorAll('.channel')].find(a=>a.querySelector('.caption strong').textContent==='Oak')?.querySelector('.caption .state')?.textContent]),
  ]);
  const full = 'Quiets the alert. Answer in the original conversation.';
  const wrong = [];
  for (const [state,set,board,needs,waits,urgent,oak] of [
    ['Healthy',{},['4','4 ask you',full,false],'Needs me (4)','4 waiting','Needs me (3)','2 waiting'],
    ['Only board/extra.js fails',{file:true},['3','3 ask you / 1 asked you',full,false],'Needs me (3) / before (1)','3 waiting / 1 waited','Needs me (3)','1 waiting / 1 waited'],
    ['Manual restored, live/feed.json fails',{file:false,live:true},['1','1 asks you / 3 asked you',full,false],'Needs me (1) / before (3)','1 waiting / 3 waited','Needs me (1) / before (2)','1 waiting / 1 waited'],
    ['board/agents.js also fails',{manifest:true},['0','4 asked you','Quiets the alert.',false],'Needed me (4)','4 waited','Needed me (3)','2 waited'],
    ['Only live restored',{live:false},['3','3 ask you / 1 asked you',full,true],'Needs me (3) / before (1)','3 waiting / 1 waited','Needs me (3)','1 waiting / 1 waited'],
    ['Both restored',{manifest:false},['4','4 ask you',full,false],'Needs me (4)','4 waiting','Needs me (3)','2 waiting'],
  ]) {
    Object.assign(down,set);
    const want = JSON.stringify([board,needs,waits,[urgent,oak]]);
    for (let i=0; i<24 && JSON.stringify(await look())!==want; i++) await surfaces[0].waitForTimeout(500);
    await surfaces[0].waitForTimeout(3500);      // and it stays so after the next readings
    const seen = JSON.stringify(await look()), ok = seen===want;
    console.log((ok?'ok    ':'WRONG ')+state+(ok?' '+seen:'\n      expected '+want+'\n      observed '+seen));
    if (!ok) wrong.push(state);
  }
  await table.close();
  // The time of an old "was stuck" stands at the last good reading, for either source.
  for (const source of ['live','file']) {
    Object.assign(down,{live:false,manifest:false,file:false});
    const stuck = told('stuck','Oak',source==='live'?'Codex':'Other',{state:'stuck',question:null,since_min:40});
    answer = feed(source==='live'?[stuck]:[],0,source==='live'?1:0);
    report = source==='live' ? {id:'idle',project:'Ash',state:'done'} : stuck;
    const ctx = await sources(), p = await ctx.newPage();
    await p.clock.install();
    await p.goto(base+'index.html?live');
    await p.waitForSelector('#alert:not([hidden])');
    down[source] = true;
    const words = () => p.evaluate(()=>[...['a-word','a-when'].map(id=>document.getElementById(id).textContent),document.getElementById('a-seen').title]);
    await p.waitForSelector('.row.old',{timeout:15000}).catch(()=>{});
    const first = await words();
    await p.clock.fastForward(125000);
    await p.waitForTimeout(500);
    const later = await words(), want = JSON.stringify(['Last known','was stuck, 40 min','Quiets the alert.']);
    const ok = JSON.stringify(first)===want && JSON.stringify(later)===want;
    console.log((ok?'ok    ':'WRONG ')+'stuck, '+source+' source lost: '+JSON.stringify(first)+' then, 125 s on, '+JSON.stringify(later));
    if (!ok) wrong.push('stuck '+source);
    await ctx.close();
  }
  // An old report says why: Swarm Cam stopped, or only its own file cannot be read.
  {
    Object.assign(down,{live:false,manifest:false,file:false});
    answer = feed([told('theirs','Ash','Codex',{state:'working',question:null})],0,1);
    report = told('mine','Oak','Other',{state:'working',question:null});
    const ctx = await sources(), p = await ctx.newPage();
    await p.goto(base+'index.html?live');
    const row = (title,old='') => p.locator('#rows .row'+old,{hasText:title});
    const note = () => p.evaluate(()=>document.querySelector('#detail .d-you').textContent);
    const paused = 'Updates paused until Swarm Cam reconnects.';
    const file = 'This report cannot be read right now. Showing its last good version.';
    await row('theirs').waitFor();
    await row('mine').waitFor();
    down.file = true;
    await row('mine','.old').waitFor({timeout:15000});
    await row('mine').locator('.label').click();
    for (const [state,set,title,want] of [
      ['only its file fails',{},'mine',file],
      ['then Swarm Cam stops, same report still open',{live:true},'mine',paused],
      ['Swarm Cam stopped, a live report',{},'theirs',paused],
    ]) {
      Object.assign(down,set);
      await row('theirs',down.live?'.old':':not(.old)').waitFor({timeout:15000});
      await row(title).locator('.label').click();
      const got = await note(), ok = got===want;
      console.log((ok?'ok    ':'WRONG ')+state+': '+JSON.stringify(got));
      if (!ok) wrong.push(state);
    }
    await ctx.close();
  }
  assert.deepEqual(wrong,[],'each source is current only if it was read');
  assert.deepEqual(errors,[]);
  console.log('PASS looking, empty, partial, both, manual, stopped, recovery, tool error, strict fields, wall, threads, studio, 60 rows');
} finally {await browser.close();server.close();}
