// The reader keeps tool names whole and trimmed. Run: node tests/node/reader_tools.mjs package/reader/use-reader.js
import fs from 'node:fs'; import vm from 'node:vm';
const code = fs.readFileSync(process.argv[2], 'utf8');
const ctx = { window: {}, document: {}, console }; vm.createContext(ctx); vm.runInContext(code, ctx);
const c = ctx.window.CCReader.clean;
const long = 'T'.repeat(80), r = [];
const one = x => { const v = c.thread(x, false); return Array.isArray(v) ? v[0] : v; };
const a = one({ id: 'a', project: 'P', state: 'working', tool: '  Tool A  ', helpers: [{ id: 'h', state: 'working', tool: ' Tool B ' }] });
r.push(['trim thread tool', a && a.tool === 'Tool A'], ['trim helper tool', a && a.helpers[0].tool === 'Tool B']);
const b = one({ id: 'b', project: 'P', state: 'working', tool: long + 'X' });
r.push(['81 chars is not known', b && b.tool === null]);
const d = one({ id: 'd', project: 'P', state: 'working', tool: long });
r.push(['80 chars kept whole', d && d.tool === long]);
const e = one({ id: 'e', project: 'P', state: 'working', tool: '   ' });
r.push(['blank is not known', e && e.tool === null]);
for (const [n, ok] of r) console.log(ok ? 'ok  ' : 'FAIL', n);
process.exit(r.every(x => x[1]) ? 0 : 1);
