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
const feed = (threads=[],claude=0,codex=0) => ({live:true,at:new Date().toISOString(),version:'0.1.0',threads,
  sources:[source('Claude Code',claude),source('Codex',codex)]});
let current = feed(), stopped = false, manual = false, calls = 0;
const requests = [], errors = [];
const server = createServer((req,res)=>{
  const name = new URL(req.url,'http://localhost').pathname.slice(1);
  if (name==='live/feed.json') {
    calls++;
    res.writeHead(stopped?503:200,{'content-type':'application/json'});
    const result = JSON.stringify(current);
    return setTimeout(()=>res.end(result), calls===1 ? 750 : 150);
  }
  res.setHeader('content-type',types[name.split('.').pop()]||'text/plain');
  if (name==='package/board/agents.js') return res.end(manual?'CC.agents(["manual.js"]);':'CC.agents([]);');
  if (name==='package/board/manual.js') return res.end('CC.thread('+JSON.stringify({...row,title:'Manual',project:'Garden',tool:'Other'})+');');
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
  await status('No sessions'); await capture('empty');
  assert.match(await page.innerText('#detection'),/\.claude\/projects.*\.codex\/sessions/s);
  assert.match(await page.innerText('#detection'),/Start a/);
  assert.equal(await page.innerText('#source'),'My agents');
  const bad = ['live/pictures/a.jpg','live/pictures/0123456789abcdef.svg','live/pictures/0123456789abcdef.jpg?x',
    '../'+picture,'board/pictures/bad.jpg','sample/pictures/bad.jpg','https://invalid.test/track.jpg'];
  current = feed([{...row,said:'hidden data',helpers:[{}],next:['ok',false],doing:'<b>literal</b>',
    makes:[...bad.map(src=>({src,label:'invalid'})),...row.makes]},row,{...row,id:'z',project:'x'.repeat(81)}],0,1);
  await rows(1); await status('Codex');
  assert.match(await page.innerText('#detection'),/Claude Code.*none|No Claude Code/i);
  assert.match(await page.innerText('#detail'),/<b>literal<\/b>/);
  assert.doesNotMatch(await page.innerText('#detail'),/hidden data|\bok\b/);
  assert.equal(await page.innerText('.agents b'),'?');
  await page.waitForFunction(()=>document.querySelector('#picture img')?.naturalWidth);
  assert.equal(await page.locator('#picture img').evaluate(e=>e.src),base+picture);
  await capture('partial');
  assert.equal(await page.evaluate(p=>CCReader.clean.picture(p),picture),null);
  assert.equal(await page.innerText('#systems b'),'ChatGPT');
  assert.ok(await page.evaluate(()=>{
    const clean=CCReader.clean;
    const path='live/pictures/0123456789abcdef.';
    return ['png','jpg','jpeg','webp','gif','webm','mp4'].every(ext=>{
      const src=path+ext;
      return clean.liveThread({id:'item',makes:[{src}]}).makes[0].src===src &&
        clean.thread({id:'item',makes:[{src}]}).makes===null;
    });
  }));
  current = feed([row,{...row,id:'two',project:'Snow',title:'Night',tool:'Claude Code',makes:[],state:'asks',question:{text:'Ready?'}}],1,1);
  manual=true;
  await rows(3); await status('Found 2'); await capture('found');
  assert.match(await page.innerText('#detection'),/Claude Code.*Codex/);
  assert.match(await page.innerText('#rows'),/Manual/);
  assert.equal(await page.locator('.row img').count(),1);
  assert.equal(await page.innerText('#a-todo'),'Ready?');
  assert.ok(calls>=3 && calls<=5);
  stopped=true;
  await status('stopped');await capture('stopped');
  assert.equal(await page.locator('.row.old').count(),3);
  assert.equal(await page.locator('#alert:visible').count(),0);
  stopped=false; current.sources[0]={tool:'Claude Code',state:'error',found:0,note:'Cannot read projects.'};
  current.threads=[row];
  await status('Cannot read projects');await rows(2);
  assert.equal(await page.locator('.row.old').count(),0);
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
  assert.ok(!requests.some(url=>url.includes('bad.jpg')||url.includes('/sample/')&&!url.includes('/pictures/layout-')||url.includes('/live/pictures/')&&url!==base+picture));
  assert.deepEqual(errors,[]);
  console.log('PASS looking, empty, partial, both, manual, stopped, recovery, tool error, strict fields, wall, threads, studio, 60 rows');
} finally {await browser.close();server.close();}
