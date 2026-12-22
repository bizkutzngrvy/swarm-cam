// node tests/browser/studio.mjs [path to the Playwright index.mjs]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';

const pw = await import(process.argv[2] ? pathToFileURL(process.argv[2]).href : 'playwright');
const studio = new URL('../../package/studio.html',import.meta.url);
const browser = await (pw.chromium || pw.default.chromium).launch();
try {
  for (const width of [1440, 768, 390, 320]) {
    const page = await browser.newPage({offline:true, viewport:{width,height:900}, reducedMotion:'reduce'});
    const errors = [];
    page.on('pageerror',e => errors.push(e.message));
    page.on('request',r => { if (!/^(file|data|blob):/.test(r.url())) errors.push(r.url()); });
    page.setDefaultTimeout(6000);
    await page.goto(studio.href+'?sample');
    await page.waitForSelector('#scene video');
    assert.equal(await page.locator('#rail button').count(),5);
    assert.equal(await page.locator('#scene video').first().evaluate(v=>v.paused),true);
    assert.equal(await page.inputValue('#face'),'Handheld');
    assert.equal(await page.innerText('#expand'),'Full screen');
    await page.click('#motion');
    await page.waitForFunction(()=>document.querySelector('#scene video').currentTime>.1);
    for(const view of ['focus','wall','compare','queue','lanes']) {
      await page.click('#rail [data-view='+view+']');
      assert.equal(await page.locator('#scene').getAttribute('data-view'),view);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      assert.ok(await page.locator('#scene a[href*="pick="]').count()>0);
      if (view==='wall') assert.equal(await page.locator('#scene .tile').count(),8);
      if ((width<=480 && view==='wall') || (width<=640 && view==='lanes')) {
        assert.ok(await page.locator('#scene').evaluate(s=>s.children[1].offsetTop>s.children[0].offsetTop));
      }
      if (view==='compare') {
        const selects = page.locator('#scene select');
        assert.equal(await selects.count(),2);
        assert.notEqual(await selects.nth(0).inputValue(),await selects.nth(1).inputValue());
      }
      if (view==='queue') assert.equal(await page.locator('#scene .request').count(),2);
      if (view==='lanes') assert.equal(await page.locator('#scene .lane').count(),5);
    }
    await page.selectOption('#group','tool');
    assert.equal(await page.textContent('#current'),'By platform');
    await page.focus('#rail button:last-child');
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.getAttribute('#scene','data-view'),'focus');
    await page.fill('#name','My workshop');
    await page.selectOption('#accent','sky');
    for (const face of ['Signal','Handheld','Circuit','Panel','Index']) {
      await page.selectOption('#face',face);
      assert.equal(await page.getAttribute('#logotype','src'),'name.svg');
      assert.ok(await page.locator('#logotype').evaluate(img=>img.naturalWidth>0 && img.alt==='Swarm Cam'));
      assert.ok(await page.evaluate(async name=>{
        const styles=await Promise.all([400,700].map(w=>document.fonts.load(w+' 16px "Swarm '+name+'"')));
        return styles.every(f=>f.length===1&&f[0].status==='loaded') &&
          getComputedStyle(document.querySelector('h1')).fontFamily.includes(name) &&
          document.documentElement.scrollWidth<=innerWidth;
      },face));
    }
    await page.click('#save');
    await page.reload();
    await page.waitForSelector('#scene video');
    assert.equal(await page.inputValue('#name'),'My workshop');
    assert.equal(await page.inputValue('#accent'),'sky');
    assert.equal(await page.inputValue('#group'),'tool');
    assert.equal(await page.inputValue('#face'),'Index');
    assert.ok(await page.evaluate(()=>[...document.querySelectorAll('#rail img')].every(i=>i.naturalWidth>0)));
    const [result]=await Promise.all([page.waitForEvent('download'),page.click('#export')]);
    const text=fs.readFileSync(await result.path(),'utf8');
    assert.doesNotMatch(text,/Breakwater|board\/|Spillway|Night test|Gemini|sample\/|seen_at/i);
    const config=JSON.parse(text);
    assert.equal(config.name,'My workshop');
    await page.fill('#name','Replace me');
    const load = content => page.setInputFiles('#file',{name:'test.json',mimeType:'application/json',buffer:Buffer.from(content)});
    await load(JSON.stringify({...config,src:'bad'}));
    await page.waitForFunction(()=>document.querySelector('#message').textContent.includes('Invalid'));
    assert.equal(await page.inputValue('#name'),'Replace me');
    const legacy={...config,name:'Legacy'};
    delete legacy.face; delete legacy.group;
    await load(JSON.stringify(legacy));
    await page.waitForFunction(()=>document.querySelector('#name').value==='Legacy');
    assert.equal(await page.inputValue('#face'),'Handheld');
    await load(text);
    await page.waitForFunction(()=>document.querySelector('#name').value==='My workshop');
    await page.click('#expand');
    assert.equal(await page.locator('#controls').isVisible(),false);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#controls').isVisible(),true);
    const custom='?sample&board=1&name=Night%20shift&view=wall&face=Handheld&columns=2&accent=sky&features=true&credits=true&asks=true';
    await page.goto(studio.href+custom);
    await page.waitForSelector('#scene .tile');
    assert.equal(await page.innerText('#boardName'),'Night shift');
    assert.equal(await page.getAttribute('body','data-accent'),'sky');
    assert.equal(await page.getAttribute('#scene','data-columns'),'2');
    assert.equal(await page.locator('#controls').isVisible(),false);
    const visible=await page.locator('#scene .tile').first().innerText();
    for (const term of ['Codex','Opening sky','Dawn or dusk?','Gemini CLI','Spillway visibility']) assert.ok(visible.includes(term),term);
    await page.goto(studio.href+'?sample&name=Invalid&columns=9&board=1');
    assert.equal(await page.inputValue('#name'),'My workshop');
    assert.ok(await page.isVisible('#controls'));
    assert.ok(await page.isVisible('.link-warning'));
    await page.goto(studio.href);
    await page.waitForSelector('#scene .empty');
    assert.notEqual(await page.inputValue('#name'),'My workshop');
    assert.deepEqual(errors,[]);
    console.log('PASS',width,'5 layouts, media, keyboard, local save, clean export, legacy import, custom board URL, invalid settings, board mode, empty workspace, offline');
    await page.close();
  }
} finally { await browser.close(); }
