// Exercise a disposable folder. Supply an optional second directory for screenshots.
import {fileURLToPath, pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const pw = await import(process.argv[2] ? pathToFileURL(process.argv[2]).href : 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'swarm-air-'));
const kit = path.join(scratch, 'package');
const shots = process.argv[3];
const word = {add:'CedarProject815', reply:'AmberAnswer710', order:'OceanOrder729', path:'Raven800.jpg'};
const steps = {
  autoplay:'restore saved selection, open desk and audience, wait without approval',
  filename:'choose rain.webm, review, release, inspect player and messages',
  add:'enable What is behind a change, add second project with earlier order',
  reply:'type answer on desk while details are on',
  order:'receive changed report order while details are on',
  path:'choose still from vault970 and release its pixels'
};
const browser = await (pw.chromium || pw.default.chromium).launch({ignoreDefaultArgs:[
  '--disable-background-timer-throttling','--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding'
]});
try {
  fs.cpSync(path.join(root,'package'), kit, {recursive:true});
  fs.copyFileSync(path.join(root,'type.css'),path.join(scratch,'type.css'));
  fs.cpSync(path.join(root,'brand'),path.join(scratch,'brand'),{recursive:true});
  const file = p => path.join(kit,p);
  const url = p => pathToFileURL(file(p)).href;
  const save = (f,text) => fs.writeFileSync(file(f),text);
  const selection = 'CC.onair({"projects":[{"picture":"pictures/rain.webm"}]});';
  fs.copyFileSync(file('sample/pictures/iron-meridian.webm'),file('pictures/rain.webm'));
  fs.mkdirSync(file('vault970'));
  fs.copyFileSync(file('sample/pictures/iron-meridian.jpg'),file('vault970/Raven800.jpg'));
  save('onair.js',selection);
  save('board/agents.js','CC.agents(["one.js","two.js"]);');
  const one = {id:'a',project:'One',title:'Dawn',tool:'Studio',model:'Model A',state:'asks',
    said:'Harbor',question:{text:'Which dock?',options:['East','West']},
    makes:[{kind:'picture',src:'board/pictures/Raven800.jpg',label:'PrivateMake827'}]};
  const two = {id:'b',project:'Two',title:'Dusk',state:'working',said:word.add};
  const report = (name,t) => save('board/'+name+'.js','CC.thread('+JSON.stringify(t)+');');
  report('one',one);
  report('two',two);
  const ctx = await browser.newContext({offline:true, viewport:{width:1440,height:960}});
  ctx.setDefaultTimeout(8000);
  const errors = [], external = [];
  ctx.on('page',p => p.on('pageerror',e => errors.push(e.message)));
  ctx.on('request',r => { if (!/^(file|data|blob):/.test(r.url())) external.push(r.url()); });
  await ctx.addInitScript(() => {
    if (!location.pathname.endsWith('/stream.html')) return;
    window.received = [];
    const log = e => {
      if (window.received.length < 1000) window.received.push(JSON.stringify(e.data));
      if (e.data?.image) {
        window.framesSeen = (window.framesSeen || 0)+1;
        if (!(e.data.image instanceof ImageBitmap)) window.wrongType = true;
      }
    };
    window.addEventListener('message', log);
    const Native = window.MessageChannel;
    window.MessageChannel = class extends Native {
      constructor() { super(); this.port1.addEventListener('message', log); }
    };
  });
  // Headless shell can keep the Page Visibility API "visible" even with
  // the window minimized. Verify the native window state and, in that
  // case, also hold the desk's intervals to model intensive throttling.
  save('onair.js','CC.onair({"projects":[]});');
  const d = await ctx.newPage();
  await d.addInitScript(() => {
    const interval = window.setInterval;
    window.setInterval = (fn,delay,...args) => interval(()=>{
      if (!window.holdTimers) fn(...args);
    },delay);
  });
  await d.goto(url('desk.html'));
  const [a] = await Promise.all([d.waitForEvent('popup'),d.click('#open')]);
  await d.locator('#file').setInputFiles(file('vault970/Raven800.jpg'));
  await d.click('#review');
  await d.click('#release');
  await a.waitForSelector('canvas');
  // A transient read failure must not withdraw a file chosen by hand.
  await d.waitForFunction(()=>document.querySelector('#legacy').textContent.length>0);
  fs.renameSync(file('onair.js'),file('empty.js'));
  await a.waitForTimeout(1700);
  assert.equal(await a.locator('canvas').count(),1);
  assert.equal(await d.locator('#stage img[alt="Private preview"]').count(),1);
  save('onair.js',selection);
  const session = await ctx.newCDPSession(d);
  const {windowId} = await session.send('Browser.getWindowForTarget');
  await session.send('Emulation.setFocusEmulationEnabled',{enabled:false});
  await session.send('Browser.setWindowBounds',{windowId,bounds:{windowState:'minimized'}});
  const minimized = async ()=>assert.equal((await session.send('Browser.getWindowForTarget')).bounds.windowState,'minimized');
  await minimized();
  const hidden = await d.evaluate(()=>{
    window.holdTimers = !document.hidden;
    return document.hidden;
  });
  assert.equal(await a.evaluate(()=>document.visibilityState),'visible');
  console.log('Desk minimized. Page hidden:',hidden);
  await a.waitForTimeout(71000);
  await minimized();
  assert.equal(await a.locator('main canvas').count(),1,'a minimized desk must keep an approved still on air');
  await session.send('Browser.setWindowBounds',{windowId,bounds:{windowState:'normal'}});
  await d.evaluate(()=>{window.holdTimers=false;});
  await d.click('#cut');
  await a.waitForFunction(()=>!document.querySelector('main > *'));
  await d.close();
  await a.close();
  console.log('PASS approved still survives 71 seconds minimized and Clear wins');
  const desk = await ctx.newPage();
  await desk.goto(url('desk.html'));
  const click = name => desk.locator('#'+name).click();
  const screenshot = async (p,name) => {
    if (shots) {
      await p.evaluate(()=>document.fonts.ready);
      await p.screenshot({path:path.join(shots,name+'.png'),fullPage:true});
    }
  };
  const fits = p => p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
  await desk.locator('#legacy').waitFor();
  assert.match(await desk.locator('#legacy').innerText(), /rain\.webm.*review.*release/i);
  const [air] = await Promise.all([desk.waitForEvent('popup'),click('open')]);
  await desk.waitForFunction(()=>document.querySelector('#lamp').innerText.toLowerCase()==='blank');
  const blank = () => air.waitForFunction(()=>!document.querySelector('main > *'));
  const words = () => air.locator('main').textContent();
  const audit = async () => air.evaluate(()=> JSON.stringify({
    page:document.documentElement.outerHTML, address:location.href, storage:[localStorage,sessionStorage],
    messages:window.received, resources:performance.getEntriesByType('resource').map(r=>r.name)
  }));
  async function privateCheck(which,planted) {
    const data = await audit();
    assert.ok(!data.includes(planted),which+' leaked '+planted);
    console.log('PASS',which,'| planted',planted,'|',steps[which],'| received: absent');
  }
  async function send() {
    const exact = await desk.locator('#words').textContent();
    await click('release');
    await air.waitForFunction(value=>document.querySelector('main').textContent===value,exact);
    await desk.waitForFunction(()=>document.querySelector('#lamp').hasAttribute('data-on') &&
      !document.querySelector('#review').disabled);
    assert.equal(await words(),exact);
  }
  await air.waitForTimeout(1300);
  await blank();
  assert.equal(fs.readFileSync(file('onair.js'),'utf8'),selection);
  assert.ok(await air.evaluate(()=>Array.isArray(window.received) && window.received.some(x=>x.includes('clear'))));
  await privateCheck('autoplay','pictures/rain.webm');
  const standalone = await ctx.newPage();
  await standalone.goto(url('stream.html'));
  await standalone.waitForTimeout(1100);
  assert.equal(await standalone.locator('main > *').count(),0);
  assert.equal(await standalone.locator('iframe').count(),0);
  await standalone.close();
  // The release gate must be shut at dialog open, even on a warm cache.
  await desk.evaluate(()=>{
    const show = HTMLDialogElement.prototype.showModal;
    window.gates = [];
    HTMLDialogElement.prototype.showModal = function () {
      window.gates.push(document.querySelector('#release').disabled);
      show.call(this);
    };
  });
  await desk.locator('#file').setInputFiles(file('pictures/rain.webm'));
  await click('review');
  await blank();
  await desk.evaluate(()=>document.getElementById('release').click());
  assert.ok(await desk.locator('dialog').isVisible());
  await blank();
  await click('cancel');
  await blank();
  await click('review');
  await desk.waitForSelector('#release:enabled');
  assert.ok(await desk.locator('#proof video').evaluate(v=>v.readyState>=2));
  await air.evaluate(()=>{
    const capture = HTMLCanvasElement.prototype.captureStream;
    HTMLCanvasElement.prototype.captureStream = function () {
      HTMLCanvasElement.prototype.captureStream = capture;
      throw Error('capture unavailable');
    };
  });
  await click('release');
  await desk.getByText(/could not display/).waitFor();
  await blank();
  await click('review');
  await desk.setViewportSize({width:390,height:844});
  await desk.locator('#stage video').evaluate(v=>v.pause());
  await send();
  assert.ok(await desk.locator('#stage video').evaluate(v=>!v.paused),'release must explicitly start the clip');
  await desk.evaluate(()=>scrollTo(0,document.body.scrollHeight));
  await air.waitForFunction(()=>document.querySelector('video')?.currentTime>.25 && window.framesSeen>1);
  assert.ok(await air.locator('video').evaluate(v=>v.muted && !v.currentSrc && v.srcObject.getAudioTracks().length===0));
  await privateCheck('filename','rain.webm');
  await desk.locator('#stage video').evaluate(v=>v.pause());
  await desk.getByText(/holding the last frame/i).waitFor();
  assert.match(await desk.innerText('#lamp'),/held/i);
  assert.equal(await air.locator('main video').count(),1);
  const heldFrames = await air.evaluate(()=>window.framesSeen);
  await air.waitForTimeout(450);
  assert.equal(await air.evaluate(()=>window.framesSeen),heldFrames);
  await screenshot(desk,'clip-held');
  await desk.locator('#stage video').evaluate(v=>v.play());
  await desk.getByText('On air',{exact:true}).waitFor();
  await air.waitForFunction(n=>window.framesSeen>n,heldFrames);
  await desk.setViewportSize({width:1440,height:960});
  await desk.locator('#file').setInputFiles(file('vault970/Raven800.jpg'));
  await desk.locator('#stage img[alt="Private preview"]').waitFor();
  const before = await air.evaluate(()=>window.framesSeen);
  await air.waitForFunction(n=>window.framesSeen>n+2,before);
  await click('review');
  await click('stop');
  await blank();
  console.log('PASS changed private draft keeps video running, cut works during review');
  await desk.locator('#threads').selectOption('a');
  await click('add');
  await click('behind');
  await click('review');
  const proof = await desk.locator('#proof canvas').evaluate(c=>c.toDataURL());
  assert.ok(await desk.evaluate(()=>window.gates.every(Boolean)));
  await send();
  await air.locator('canvas').waitFor();
  assert.ok(await air.locator('canvas').evaluate((c,expected)=>c.toDataURL()===expected,proof));
  console.log('PASS release gated until review, identical still, recovery after failed video capture');
  // A different draft or release has no connection to the old saved clip.
  save('onair.js','CC.onair({"projects":[]});');
  await desk.waitForFunction(()=>!document.querySelector('#legacy').textContent.includes('rain.webm'));
  assert.equal(await air.locator('canvas').count(),1);
  assert.equal(await desk.locator('#stage img[alt="Private preview"]').count(),1);
  const first = await words();
  assert.match(first,/Project: One[\s\S]*Platform: Studio[\s\S]*Model: Model A[\s\S]*Last prompt: Harbor/);
  await privateCheck('path',word.path);
  assert.doesNotMatch(await audit(),/vault970|PrivateMake827|Which dock|\/board\/|\/sample\/|\/pictures\/|onair\.js|stream-reader/);
  await screenshot(desk,'desk-desktop');
  await click('review');
  await screenshot(desk,'review-desktop');
  await click('cancel');
  await screenshot(air,'audience-desktop');
  await desk.locator('#threads').selectOption('b');
  await click('add');
  await privateCheck('add',word.add);
  await desk.waitForFunction(()=>document.querySelector('#chosen').children.length===2);
  await desk.locator('#answer').fill(word.reply);
  await privateCheck('reply',word.reply);
  await desk.locator('#order').fill('PrivateDraft821');
  await click('review');
  const frozen = await desk.locator('#words').textContent();
  assert.ok(frozen.includes(word.reply) && frozen.includes(word.add));
  report('two',{...two,said:word.order,title:'Updated'});
  await desk.waitForFunction(()=>document.querySelector('#threads').textContent.includes('Updated'));
  await privateCheck('order',word.order);
  assert.doesNotMatch(await audit(),/PrivateDraft821|CedarProject815|OceanOrder729|AmberAnswer710/);
  assert.equal(await words(),first);
  await send();
  assert.equal(await words(),frozen);
  await privateCheck('order',word.order);
  await click('review');
  assert.ok((await desk.locator('#words').textContent()).includes(word.order));
  await click('cancel');
  assert.equal(await words(),frozen);
  await desk.locator('#order').fill('vault970/Raven800.jpg');
  await click('review');
  await desk.getByText(/paths and media filenames/).waitFor();
  assert.equal(await words(),frozen);
  await desk.locator('#order').fill('New draft for review');
  await click('pause');
  await air.getByText('Back in a moment').waitFor();
  await click('review');
  assert.equal(await words(),'Back in a moment');
  await send();
  assert.ok((await words()).includes(word.order));
  await click('cut');
  await blank();
  await click('sample');
  await desk.waitForFunction(()=>document.querySelector('#threads').textContent.includes('Breakwater'));
  await click('add');
  await click('review');
  assert.match(await desk.locator('#words').textContent(),/^Example/);
  await send();
  for (const width of [390,320]) {
    for (const p of [desk,air]) {
      await p.setViewportSize({width,height:844});
      assert.ok(await fits(p),'horizontal overflow at '+width);
    }
    // The bar that stays in reach never covers what the keyboard is on.
    await desk.bringToFront();
    for (const key of ['Tab','Shift+Tab']) for (let i=0;i<45;i++) {
      await desk.keyboard.press(key);
      assert.equal(await desk.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>{
        const e=document.activeElement,r=e.getBoundingClientRect(),bar=document.querySelector('.bar');
        done(e!==document.body&&!bar.contains(e)&&r.height>0&&r.top<bar.getBoundingClientRect().bottom&&bar.getBoundingClientRect().top<=0?e.id||e.tagName:'');
      }))),'','the bar covers the control in focus at '+width);
    }
    if (width===390) {
      await screenshot(desk,'desk-phone');
      await screenshot(air,'audience-phone');
      await click('review');
      await screenshot(desk,'review-phone');
      await click('cancel');
    }
  }
  assert.equal(await air.evaluate(()=>!!window.wrongType),false);
  assert.doesNotMatch(await audit(),/Raven800|rain\.webm|vault970|PrivateMake827|\/board\/|\/pictures\/|onair\.js/);
  // Closing the desk ends the current release.
  await desk.close();
  await air.getByText('Back in a moment').waitFor();
  assert.equal(await words(),'Back in a moment');
  await air.reload();
  await blank();
  const again = await ctx.newPage();
  // Simulate loss of heartbeats while both windows are still running.
  await again.addInitScript(() => {
    const send = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function (data,...args) {
      if (window.dropBeats && data?.kind==='beat') return;
      return send.call(this,data,...args);
    };
  });
  await again.goto(url('desk.html'));
  const [second] = await Promise.all([again.waitForEvent('popup'),again.locator('#open').click()]);
  await again.locator('#behind').check();
  await again.locator('#order').fill('A new draft');
  await again.locator('#review').click();
  await again.locator('#release').click();
  await second.getByText(/A new draft/).waitFor();
  await blank();
  await again.evaluate(()=>{ window.dropBeats = true; });
  await second.getByText('Back in a moment').waitFor({timeout:9500});
  assert.equal(await second.locator('main').textContent(),'Back in a moment');
  assert.ok(!again.isClosed());
  await again.close();
  console.log('PASS silent desk expires and a reloaded window stays blank');
  for (const side of ['desk','audience']) {
    const d = await ctx.newPage();
    await d.goto(url('desk.html'));
    const [a] = await Promise.all([d.waitForEvent('popup'),d.click('#open')]);
    await d.check('#behind');
    await d.fill('#order','Clock test');
    await d.click('#review');
    await d.click('#release');
    await a.getByText(/Clock test/).waitFor();
    await (side==='desk' ? d : a).evaluate(()=>{
      const now = Date.now;
      Date.now = ()=>now()-3600000;
    });
    await a.waitForFunction(()=>!document.querySelector('main > *'));
    await d.waitForSelector('#open:visible',{timeout:10000});
    await d.close();
    await a.close();
  }
  console.log('PASS rollback in either window withdraws the release');
  assert.deepEqual(external,[]);
  assert.deepEqual(errors,[]);
  console.log('PASS review freeze, cancellation, explicit release, cut, break, resume, sample, desk close, reload, offline and narrow widths');
} finally {
  await browser.close();
  fs.rmSync(scratch,{recursive:true,force:true});
}
