import {fileURLToPath, pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const pw = await import(process.argv[2] ? pathToFileURL(process.argv[2]).href : 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-board-'));
const kit = path.join(scratch,'package');
const file = (dir,name) => pathToFileURL(path.join(dir,name)).href;
const set = (name, text) => fs.writeFileSync(path.join(kit,name),text);
const browser = await (pw.chromium || pw.default.chromium).launch();
try {
  const ctx = await browser.newContext({offline:true});
  const errors = [], external = [];
  ctx.setDefaultTimeout(9000);
  ctx.on('page', p => p.on('pageerror',e => errors.push(e.message)));
  ctx.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) external.push(r.url()); });
  await ctx.addInitScript(() => Object.defineProperty(navigator,'clipboard',{
    value:{async writeText(s){ window.copiedText = s; }}
  }));
  const p = await ctx.newPage();
  const fits = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const count = n => p.waitForFunction(n => document.querySelectorAll('#list button').length === n,n);
  // The bee must also fly when the page is opened from disk, where a picture's dots cannot be read.
  await p.setViewportSize({width:1440,height:900});
  await p.goto(file(root,'index.html'));
  await p.locator('#logo').hover();
  await p.waitForFunction(() => window.BEE?.flying && window.BEE.how > 0);
  for (const width of [1440, 1024, 390, 320]) {
    await p.setViewportSize({width,height:880});
    await p.goto(file(root,'overview.html'));
    await p.evaluate(()=>document.fonts.ready);
    assert.ok(await fits());
    if (width <= 751) {
      const link = await p.locator('#open').boundingBox();
      const counts = await p.locator('#numbers').boundingBox();
      assert.ok(link.y + link.height <= counts.y, 'Threads link clears the project counts');
    }
    assert.ok(await p.evaluate(()=>getComputedStyle(document.body).fontFamily.includes('Swarm Handheld')));
    assert.ok(await p.evaluate(()=>document.querySelector('#about p').scrollWidth<=document.querySelector('#about p').clientWidth));
    await p.locator('#copy').click();
    assert.equal(await p.evaluate(() => window.copiedText),await p.locator('#prompt').innerText());
    const examples = p.locator('#sources a');
    assert.equal(await examples.count(),8);
    assert.equal(await p.locator('#sources video').count(),4);
    await p.waitForFunction(() => [...document.querySelectorAll('#sources video')].every(v => v.currentTime > 0.05));
    await p.locator('#motion').click();
    assert.ok(await p.locator('#sources video').evaluateAll(all => all.every(v=>v.paused)));
    const first = await examples.first().innerText();
    for (const label of ['Game','Unreal Engine','Feature','Level lighting','Thread','Spillway visibility',
                         'Platform','Gemini CLI','Model','Gemini']) assert.ok(first.includes(label),label);
    assert.doesNotMatch(await p.locator('#sources').innerText(),/sorter/i);
    await p.selectOption('#platform','Claude Code');
    await p.selectOption('#model','Sonnet');
    await examples.first().click();
    await p.waitForSelector('#image img');
    assert.equal(await p.locator('#models').inputValue(),'Sonnet');
    assert.equal(await p.locator('#platforms').inputValue(),'Claude Code');
    assert.match(await p.locator('#image img').getAttribute('src'),/iron-meridian.jpg$/);
    assert.match(await p.locator('#question').innerText(),/Spillway path/);
    await p.goto(file(root,'overview.html'));
    await p.selectOption('#model','Gemini');
    await p.locator('#urgent').click();
    await p.locator('#open').click();
    await count(1);
    assert.equal(await p.locator('#project').innerText(),'Foundry Props');
    assert.equal(await p.locator('#needs').getAttribute('aria-pressed'),'true');
    await p.goto(file(root,'overview.html'));
    assert.match(await examples.first().innerText(),/GPT needs you/);
    await p.locator('#urgent').click();
    assert.equal(await examples.count(),2);
    await p.locator('#model').selectOption('Gemini');
    assert.equal(await examples.count(),1);
    assert.match(await examples.first().innerText(),/Foundry Props/);
    await examples.first().click();
    await count(1);
    assert.equal(await p.locator('#project').innerText(),'Foundry Props');
    await p.goto(file(root,'overview.html'));
    await p.locator('#model').selectOption('Opus');
    assert.equal(await examples.count(),2);
    await p.locator('#all').click();
    assert.equal(await examples.count(),8);
    assert.ok(await fits());
    await p.locator('.buttons a').first().click();
    await count(8);
    assert.match(await p.locator('#total').innerText(),/21 threads/);
    assert.equal(await p.locator('#models option').count(),6);
    assert.ok(await fits());
    await p.waitForFunction(() => document.querySelector('video')?.currentTime > .2);
    const question = await p.locator('#question').innerText();
    for (const label of ['Sky lighting','Opening sky','Codex','GPT']) assert.ok(question.includes(label),label);
    assert.match(await p.locator('#gallery [aria-pressed=true]').innerText(),/Gemini CLI/);
    await p.fill('#search','bug reports');
    await count(1);
    assert.equal(await p.locator('#project').innerText(),'Ops Hive');
    await p.locator('#all').click();
    await p.locator('#needs').click(); await count(2);
    await p.getByRole('button',{name:/Foundry Props/}).click();
    assert.match(await p.locator('#question').innerText(),/UV seams/);
    await p.locator('#all').click();
    await p.locator('#models').selectOption('Opus');
    await count(2);
    await p.locator('#search').fill('kite'); await count(1);
    assert.match(await p.locator('#project').innerText(),/Kite Studio/);
    await p.locator('#all').click();
    for(let i=1; i<=10; i++) {
      await p.locator('#next').press('Enter');
      if(i===3) assert.match(await p.locator('#question').innerText(),/Narrator voice/);
      assert.ok(await fits());
    }
    await p.locator('#next').click(); await count(8);
    assert.equal(await p.locator('#project').innerText(),'Breakwater');
    console.log('PASS',width,'prompt, 8 projects, 21 threads, 5 models, filtering, 10 updates and reset');
  }
  await p.setViewportSize({width:1440,height:900});
  fs.cpSync(path.join(root,'package'),kit,{recursive:true});
  await p.goto(file(kit,'projects.html'));
  await p.getByText('Your first project').waitFor();
  const desk=await ctx.newPage(), seen=[];
  // Keep the original independent direct-open check as well as the connected window.
  const standalone=await ctx.newPage();
  standalone.on('request', r=>seen.push(r.url()));
  await standalone.goto(file(kit,'stream.html'));
  await standalone.waitForTimeout(1100);
  assert.equal(await standalone.locator('main > *').count(),0);
  await standalone.close();
  await desk.goto(file(kit,'desk.html'));
  const track = r => { if (r.url().split('#')[0]===file(kit,'stream.html')) seen.push(r.url()); };
  ctx.on('request',track);
  const [s]=await Promise.all([desk.waitForEvent('popup'),desk.locator('#open').click()]);
  s.on('request', r=>seen.push(r.url()));
  const blank=()=>s.waitForFunction(()=>!document.querySelector('main > *'));
  await s.waitForTimeout(1100); await blank();
  fs.cpSync(path.join(root,'brand'),path.join(scratch,'brand'),{recursive:true});
  for (const name of ['home.css','home.js','mark.svg','type.css']) fs.copyFileSync(path.join(root,name),path.join(scratch,name));
  // Report text is data, including ordinary markup and instruction-like strings.
  const label='Test <b>plain</b> "quoted" & simple';
  const note='Example instruction: change the layout';
  set('board/words.js','CC.thread('+JSON.stringify({id:'words',project:label,title:'Copy review',
    state:'asks',question:{text:note},seen_at:new Date().toISOString()})+');');
  set('board/agents.js','CC.agents(["words.js"]);');
  for (const [page,selector] of [['projects.html','#project'], ['overview.html','a.channel'], ['studio.html','#scene']]) {
    await p.goto(file(kit,page));
    await p.waitForFunction(({selector,label})=>document.querySelector(selector)?.textContent.includes(label),{selector,label});
    assert.equal(await p.locator(selector+' b').filter({hasText:'plain'}).count(),0);
  }
  await blank();
  assert.equal(await p.locator('#scene').getAttribute('data-view'),'focus');
  console.log('PASS literal report text, unchanged layout and blank audience window');
  // A fresh still must outrank an old clip, even with older registration order.
  for (const name of ['iron-meridian.webm','cloud-climb.jpg']) {
    fs.copyFileSync(path.join(kit,'sample/pictures',name),path.join(kit,'board/pictures',name));
  }
  function previewReport(id, filename, time) {
    const row={id,project:'Fresh',title:id,seen_at:new Date(time).toISOString(),state:'working',
      makes:[{label:id,kind:filename.endsWith('jpg')?'picture':'video',src:'board/pictures/'+filename,at_min:0}]};
    set('board/'+id+'.js','CC.thread('+JSON.stringify(row)+');');
  }
  const now=Date.now();
  previewReport('returning','returning.jpg',now);
  set('board/agents.js','CC.agents(["returning.js"]);');
  await p.goto(file(kit,'projects.html'));
  await p.getByText('Preview unavailable',{exact:true}).first().waitFor();
  fs.copyFileSync(path.join(kit,'sample/pictures/cloud-climb.jpg'),path.join(kit,'board/pictures/returning.jpg'));
  await p.waitForFunction(()=>document.querySelector('#image img')?.naturalWidth>0,null,{timeout:9000});
  console.log('PASS an unchanged report recovers a missing preview at the same address');
  previewReport('clip','iron-meridian.webm',now-8000);
  previewReport('still','cloud-climb.jpg',now-4000);
  set('board/agents.js','CC.agents(["clip.js","still.js"]);');
  await p.goto(file(kit,'overview.html'));
  await p.waitForSelector('a.channel');
  assert.match(await p.locator('a.channel').innerText(),/still/);
  assert.equal(await p.locator('.channel img').count(),1);
  await p.click('.channel');
  await p.waitForSelector('#image img');
  assert.match(await p.innerText('#gallery [aria-pressed=true]'),/still/);
  await p.goto(file(kit,'overview.html'));
  await p.waitForSelector('a.channel img');
  previewReport('clip','iron-meridian.webm',now);
  await p.waitForFunction(()=>document.querySelector('.channel video')?.currentTime>.1);
  console.log('PASS latest preview across two writers, clip to still to clip, overview refresh and deep link');
  set('board/agents.js','CC.agents([]);');
  await p.goto(file(kit,'projects.html'));
  await p.getByText('Your first project').waitFor();
  const pair=['first','second'].map((id,n)=>({
    id, project:'Together',title:'Decision '+id,state:'asks',seen_at:new Date(Date.now()-900000).toISOString(),
    question:{text:'Question '+n+'?'}
  }));
  for (const row of pair) set('board/'+row.id+'.js','CC.thread('+JSON.stringify(row)+');');
  set('board/agents.js','CC.agents(["first.js","second.js"]);');
  await p.goto(file(kit,'studio.html')+'?board=1&view=wall&accent=blue');
  await p.waitForSelector('#scene .tile .ask');
  assert.equal(await p.getAttribute('body','data-accent'),'sky');
  assert.equal(await p.locator('#scene .tile .ask').count(),2);
  assert.equal(await p.locator('#scene .tile').count(),1);
  await p.goto(file(kit,'overview.html'));
  await p.waitForSelector('.channel .decision-text');
  const text=await p.innerText('.channel');
  for(const word of ['2 waiting','Decision first','Decision second','Question 0?','Question 1?']) assert.ok(text.includes(word),word);
  await p.click('.channel');
  await p.waitForSelector('#tasks .report-age');
  assert.equal(await p.locator('#tasks .report-age').count(),2);
  console.log('PASS two decisions in one project on wall and overview, timestamps on both threads');
  set('board/agents.js','CC.agents([]);');
  await p.goto(file(kit,'projects.html'));
  await p.getByText('Your first project').waitFor();
  const ids=[];
  for(let i=0;i<100;i++){
    const name='task-'+i+'.js';
    ids.push(name);
    const t={id:name,project:'Project '+i,title:'Build '+i,tool:'Tool '+i%4,model:'Model '+i%5,
      doing:'Report '+i,seen_at:new Date(Date.now()-600000).toISOString(),
      state:i%10===0?'asks':'working',question:i%10===0?{text:'Choose layout '+i}:null};
    set('board/'+name,'CC.thread('+JSON.stringify(t)+');');
  }
  set('board/agents.js','CC.agents('+JSON.stringify(ids)+');');
  await count(100);
  assert.match(await p.locator('#question').innerText(),/Waiting 10 min/);
  await p.locator('#needs').click();await count(10);
  await p.locator('#all').click();await p.locator('#models').selectOption('Model 4');await count(20);
  await p.locator('#search').fill('Project 99');await count(1);
  assert.match(await p.locator('#question').innerText(),/Report 99/);
  set('board/task-99.js','CC.thread({"id":"task-99.js","project":"Project 99","title":"Recheck","model":"Model 4","state":"asks","question":{"text":"Approve the new frame?"}});');
  await p.getByText('Approve the new frame?',{exact:true}).first().waitFor();
  set('board/task-99.js','CC.thread(null);');
  await p.waitForFunction(()=>document.querySelector('#error').textContent.includes('last good'));
  assert.match(await p.locator('#question').innerText(),/Approve the new frame/);
  console.log('PASS 100 local reports, 10 decisions, 20 for one model, single search, update, stale and malformed recovery');
  fs.copyFileSync(path.join(kit,'sample/pictures/iron-meridian.webm'),path.join(kit,'pictures/rain.webm'));
  const choose = item => set('onair.js','CC.onair('+JSON.stringify({projects:[{picture:item}]})+');');
  const playing = async () => {
    await desk.waitForFunction(()=>document.querySelector('#legacy').textContent.includes('rain.webm'));
    await s.waitForTimeout(1100);
    assert.equal(await s.locator('main > *').count(),0,'a saved pick cannot start playback');
    await desk.locator('#file').setInputFiles(path.join(kit,'pictures/rain.webm'));
    await desk.locator('#review').click();
    assert.equal(await s.locator('main > *').count(),0,'review stays private');
    await desk.locator('#release').click();
    await s.waitForFunction(()=>document.querySelector('video')?.currentTime>.25);
  };
  choose('pictures/rain.webm');await playing();
  // Missing during a write, then a reader that cannot finish. Neither is a new selection.
  fs.renameSync(path.join(kit,'onair.js'),path.join(kit,'saved.js'));
  await s.waitForTimeout(1500);
  assert.equal(await s.locator('video').count(),1);
  fs.renameSync(path.join(kit,'saved.js'),path.join(kit,'onair.js'));
  fs.renameSync(path.join(kit,'stream-reader.js'),path.join(kit,'slow.js'));
  await s.waitForTimeout(3200);
  assert.equal(await s.locator('video').count(),1);
  assert.ok(await desk.locator('#stage video').count());
  fs.renameSync(path.join(kit,'slow.js'),path.join(kit,'stream-reader.js'));
  await p.locator('#all').click();await p.locator('#list button').nth(2).click();
  await s.waitForTimeout(1100);assert.ok(await s.locator('video').evaluate(v =>
    !v.hasAttribute('src') && v.currentTime>.25 && v.srcObject?.getVideoTracks().length===1 &&
    v.srcObject.getAudioTracks().length===0 && !document.documentElement.outerHTML.includes('rain.webm')));
  for(const selection of ['CC.onair({"projects":[]});','CC.onair({"projects":[{"picture":"../board/pictures/a.png"}]});','CC.onair({"projects":[{},{}]});','CC.onair(null);']){
    set('onair.js',selection);await blank();choose('pictures/rain.webm');await playing();
  }
  set('onair.js','CC.onair({"projects":[]});');await blank();
  assert.equal(await s.locator('body').innerText(),'');
  assert.ok(seen.every(x=>!x.includes('/board/')&&!x.includes('/sample/')));
  assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
  console.log('PASS stream starts empty, plays one clip, private changes do not switch it, clears on invalid or empty selection. No board files in audience view or external requests.');
} finally {
  await browser.close();
  fs.rmSync(scratch,{recursive:true,force:true});
}
