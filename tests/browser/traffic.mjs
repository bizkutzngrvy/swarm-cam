// Exercise the distributed entry point, including the real isolated file reader.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const pw = await import(process.argv[2] ? pathToFileURL(process.argv[2]).href : 'playwright');
const root = fileURLToPath(new URL('../../', import.meta.url));
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'swarm-traffic-'));
const browser = await (pw.chromium || pw.default.chromium).launch();
const url = base => pathToFileURL(path.join(base, 'index.html')).href;
const fixture = JSON.parse(fs.readFileSync(path.join(root, 'package/sample/feed.json')));
const errors = [], requests = [];
try {
  const context = await browser.newContext({offline:true, reducedMotion:'reduce'});
  context.setDefaultTimeout(9000);
  context.on('request', r => requests.push(r.url()));
  context.on('page', p => p.on('pageerror', e => errors.push(e.message)));
  await context.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    value:{async writeText(text) { window.messageCopied = text; }}
  }));
  const page = await context.newPage();
  const text = selector => page.textContent(selector);
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  for (const width of [1920, 1440, 1024, 866, 768, 390, 320]) {
    await page.setViewportSize({width, height:width===1920?1080:900});
    await page.goto(url(root));
    await page.waitForSelector('#rows .row');
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await text('#source'), 'Example');
    assert.equal(await text('#n-live'), '18');
    assert.equal(await text('#n-done'), '3');
    assert.equal(await text('#total'), '30 active agents');
    assert.equal(await page.locator('#systems .system').count(), 4);
    assert.match(await text('#systems'), /ChatGPT/);
    assert.doesNotMatch(await text('#systems'), /Codex/);
    assert.ok(await fits());
    await page.waitForFunction(() => document.querySelector('#picture img')?.naturalWidth > 0);
    if (width >= 1440) {
      assert.equal(await text('#p-name'), 'Spillway path');
      assert.equal(await text('#what'), 'Intake station');
      assert.ok(await page.locator('.row .mark').evaluateAll(list=>list.every(n=>parseFloat(getComputedStyle(n).fontSize)>=10.5)));
      assert.ok(await page.locator('.rest-row').evaluateAll(list=>list.every(n=>{
        const r=n.getBoundingClientRect(), edge=document.querySelector('#board').getBoundingClientRect().bottom;
        return r.top>=edge-1 || r.bottom<=edge+1;
      })));
      assert.deepEqual(await page.locator('#rows .doing .clip, #rows .next .clip, .row .dir, .rest-row .dir')
        .evaluateAll(cells=>cells.filter(c=>c.scrollWidth>c.clientWidth+1 || c.scrollHeight>c.clientHeight+1).map(c=>c.textContent)), []);
      assert.equal(await page.locator('#rows img.thumb:visible, #rows video.thumb:visible').count(), 8);
    }
    if(width===390) {
      assert.ok(await page.evaluate(()=>{
        const mid = id=>{const r=document.querySelector(id).getBoundingClientRect();return r.y+r.height/2;};
        return Math.abs(mid('#overview')-mid('#workspace'))<=1 &&
          document.querySelector('#a-options').getBoundingClientRect().bottom < document.querySelector('#answer-where').getBoundingClientRect().top;
      }));
    }
    assert.equal(await page.getAttribute('#logo','tabindex'),null);
    await page.click('#large');
    await page.waitForSelector('#big[open] img');
    await page.keyboard.press('Escape');
    await page.click('#workspace');
    await page.click('#copy');
    assert.equal(await page.evaluate(() => window.messageCopied),
      'Set up Swarm Cam. Show me my projects across models, their previews and what needs me.');
    assert.ok(await fits());
    await page.keyboard.press('Escape');
    await page.click('#a-go');
    if (width <= 1000) {
      assert.equal(await page.evaluate(() => document.activeElement.tagName), 'ASIDE');
      assert.ok(await page.evaluate(() => document.querySelector('#detail').getBoundingClientRect().top < innerHeight));
    }
    assert.equal(await text('#p-name'), 'Opening sky');
    assert.match(await text('.identity'), /ProjectBreakwaterFeature.+PlatformChatGPTModelGPT/);
    assert.equal(await page.locator('#picture img').count(), 0);
    await page.click('#tab-done');
    assert.equal(await page.getAttribute('#tab-done', 'aria-pressed'), 'true');
    const finished = await text('#p-name');
    assert.ok(fixture.threads.some(t => t.state === 'done' && t.title === finished),
      'Done must select a completed thread');
    const steps = structuredClone(fixture.threads);
    for (const [i,event] of fixture.events.entries()) {
      await page.click('#next-update');
      const item = steps.find(t => t.id === event.thread);
      Object.assign(item,event.set);
      const expected = item.makes?.at(-1)?.src;
      if (expected) {
        const picture = page.locator('#picture img');
        assert.ok((await picture.getAttribute('src')).endsWith(expected),expected);
        await picture.evaluate(img=>img.decode());
      } else assert.equal(await page.locator('#picture img, #picture video').count(),0);
      await page.evaluate(()=>Promise.all(Array.from(document.images,img=>img.decode())));
      assert.equal(await text('#p-name'), item.title);
      assert.ok(await fits());
      if (i === 0) {
        assert.equal(await text('#what'), 'Barrel with rust');
        if (width <= 1000) {
          await page.click('#changed');
          assert.equal(await page.evaluate(() => document.activeElement.tagName), 'ASIDE');
        }
      }
      if (i === 2) assert.match(await text('#detail'), /voice/i);
      if (i === 7) assert.equal(await text('#n-done'), '4');
    }
    assert.equal(await text('#next-update'), 'Replay');
    await page.click('#next-update');
    assert.equal(await text('#n-live'), '18');
    assert.equal(await text('#n-done'), '3');
    assert.equal(await text('#next-update'), 'Next update');
    assert.ok(await page.isHidden('#changed'));
    console.log('PASS', width, 'example, setup, preview, question, ten changes, replay');
  }
  assert.ok(!requests.some(x => x.includes('/board/')));
  for (const name of ['index.html','type.css','package','brand','mark.svg','home.css','home.js']) {
    fs.cpSync(path.join(root, name), path.join(scratch, name), {recursive:true});
  }
  const write = (name, data) => fs.writeFileSync(path.join(scratch,'package/board',name+'.js'),data);
  const report = t => write(t.id, 'CC.thread(' + JSON.stringify(t) + ');');
  await page.setViewportSize({width:1440,height:900});
  await page.goto(url(scratch)+'#setup');
  await page.waitForSelector('#setup[open]');
  await page.click('#dismiss');
  await page.click('#switch');
  await page.waitForSelector('#none:not([hidden])');
  await page.getByText('No reports yet').waitFor();
  assert.equal(await text('#source'), 'My reports');
  assert.ok(await page.isHidden('#next-update'));
  await page.click('#start-empty');
  await page.waitForSelector('#setup[open]');
  await page.keyboard.press('Escape');
  await page.click('#overview');
  await page.click('#switch');
  await page.getByText('No reports yet').waitFor();
  assert.ok(page.url().endsWith('index.html?mine'));
  for (const view of ['projects','studio']) {
    await page.goto(pathToFileURL(path.join(scratch,'package',view+'.html')).href);
    assert.equal(await page.getAttribute('footer a[href$="#setup"]','href'), '../index.html?mine#setup');
    if (view === 'projects') {
      await page.getByRole('link',{name:/Set up my projects/}).click();
    } else {
      await page.click('footer a[href$="#setup"]');
    }
    await page.waitForSelector('#setup[open]');
    assert.ok(page.url().endsWith('index.html?mine#setup'));
    await page.keyboard.press('Escape');
  }
  const time = new Date().toISOString();
  const title = 'Codex <b>text</b> & notes';
  const first = {id:'alpha', project:'Codex review', title, feature:'Codex view', model:'Custom Codex',
    tool:'Codex', state:'working', doing:'Test Codex output', seen_at:time};
  report(first);
  report({...first,id:'beta',tool:'ChatGPT',title:'Other task'});
  report({...first,id:'past',seen_at:new Date(Date.now()-1300000).toISOString(),title:'Old task'});
  write('agents','CC.agents(["alpha.js","beta.js","past.js"]);');
  await page.waitForFunction(() => document.querySelector('#n-live').textContent === '3');
  assert.equal(await text('#total'), '2 active agents');
  assert.equal(await page.locator('.system').count(), 1);
  assert.equal(await text('[data-go=stall]'), '1 stall');
  await page.getByText(title, {exact:true}).first().click();
  assert.equal(await text('#p-name'), title);
  assert.match(await text('#detail'), /Codex reviewFeatureCodex viewPlatformChatGPTModelCustom Codex/);
  assert.match(await text('#detail'), /Test Codex output/);
  assert.equal(await page.locator('#p-name b').count(), 0);
  await page.locator('.row.active .star').click();
  report({...first,state:'asks',question:{text:'Should Codex stay literal?'}});
  await page.waitForFunction(() => document.querySelector('#a-todo').textContent.includes('Codex'));
  await page.click('#a-seen');
  assert.equal(await page.evaluate(() => [...Object.values(localStorage),...Object.values(sessionStorage)]
    .some(value => value.includes('Should Codex'))), false);
  console.log('PASS empty board, refresh, stale report, tool alias, literal text, local settings');
  write('agents','CC.agents([]);');
  await page.getByText('No reports yet').waitFor();
  assert.equal(await page.locator('#rows .row').count(), 0);
  assert.equal(await text('#total'), '0 active agents');
  assert.deepEqual(errors, []);
  assert.deepEqual(requests.filter(x => !/^(file|blob|data):/.test(x)), []);
  console.log('PASS clearing reports, no external requests, no page errors');
} finally {
  await browser.close();
  fs.rmSync(scratch, {recursive:true,force:true});
}
