// Drive the actual audience page with independent clocks and a disposable port.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

function audience() {
  const surface = {
    children: [],
    get firstChild() { return this.children[0]; },
    replaceChildren() { this.children = []; },
    append(child) { this.children.push(child); }
  };
  const sent = [];
  const port = {postMessage: msg => sent.push(msg), close() { this.closed = true; }};
  let tick, wall = 10000000, mono = 100;
  class ImageBitmap { close() {} }
  const ctx = vm.createContext({
    location:{hash:'#'+'a'.repeat(32)}, opener:{postMessage() {}},
    Date:{now:()=>wall}, performance:{now:()=>mono}, ImageBitmap,
    MessageChannel:class { port1=port; port2={}; },
    document:{
      querySelector:()=>surface, fonts:{addEventListener() {}}, addEventListener() {},
      createElement:tag=>({tag,getContext:()=>({drawImage() {}}),captureStream() { throw Error('unavailable'); }})
    },
    addEventListener() {}, setInterval:fn=>{tick=fn;}
  });
  ctx.window = ctx;
  const read = name=>readFileSync(new URL('../../package/'+name,import.meta.url),'utf8');
  for (const [,src] of read('stream.html').matchAll(/<script defer src="([^"]+)"/g)) vm.runInContext(read(src),ctx);
  const send = data=>port.onmessage({data});
  const show = (id,movie=false)=>send({kind:'show',id,movie,image:new ImageBitmap(),words:''});
  send({kind:'beat'});
  show(1);
  assert.equal(surface.children[0].tag,'canvas');
  return {surface,port,sent,send,show,tick,advance(ms,wallMs=ms) { mono+=ms; wall+=wallMs; }};
}
for (const [name,mono,wall] of [['rollback',400,-3600000],['suspended timer',100,10000],['missing heartbeat',6100,6100]]) {
  test(name+' cannot renew a stale release',()=>{
    const a = audience();
    a.advance(mono,wall);
    a.send({kind:'beat'});
    a.tick();
    assert.ok(a.port.closed);
    if (wall !== mono) assert.equal(a.surface.children.length,0);
    assert.ok(!a.surface.children.some(e=>e.tag==='canvas'));
  });
}
test('clear wins even at the deadline',()=>{
  const a = audience();
  a.advance(6200);
  a.send({kind:'clear',id:2});
  a.tick();
  assert.equal(a.surface.children.length,0);
});
test('failed capture leaves a usable blank audience window',()=>{
  const a = audience();
  a.show(2,true);
  assert.equal(a.surface.children.length,0);
  assert.equal(a.sent.at(-1),'failed');
  a.send({kind:'clear',id:3});
  a.show(4);
  assert.equal(a.surface.children[0].tag,'canvas');
});

test('audience pings even if desk timers are throttled',()=>{
  const a = audience();
  a.sent.length = 0;
  a.advance(1600);
  a.tick();
  assert.ok(a.sent.includes('here'));
});
