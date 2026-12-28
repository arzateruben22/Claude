// node census.mjs <url or file> <out.json> [char] [quality] [style]: every live canvas's bytes: menu, drive, walk (Diamond Boulevard), drive, walk (V&V), drive
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url'; import { writeFileSync } from 'node:fs';
const [src, out, who = 'chad', quality = 'low', style = 'retro'] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const c = await b.newContext({ viewport: { width: 393, height: 739 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
await c.addInitScript(() => {
  const all = (window.__cv = []), mk = Document.prototype.createElement, gc = HTMLCanvasElement.prototype.getContext;
  const note = (c) => { const e = new Error(); Error.stackTraceLimit = 30; all.push({ ref: new WeakRef(c), at: e.stack.split('\n').slice(3, 12).map((s) => s.trim().replace(/^at /, '').replace(/\(?(file|http)[^)]*\/([^/)]*)\)?$/, '$2').slice(0, 80)) }); };
  Document.prototype.createElement = function (n, ...r) { const e = mk.call(this, n, ...r); if (String(n).toLowerCase() === 'canvas') note(e); return e; };
  HTMLCanvasElement.prototype.getContext = function (k, ...r) { const g = gc.call(this, k, ...r); if (g) this.__kind = k; return g; };
  window.__census = () => { const rows = []; for (const a of all) { const c = a.ref.deref(); if (!c || !c.width || !c.height) continue; rows.push({ w: c.width, h: c.height, kind: c.__kind ?? 'none', dom: c.isConnected, at: a.at }); } return rows; };
});
const p = await c.newPage(); p.setDefaultTimeout(280000); p.on('pageerror', (e) => console.log('ERR', String(e.stack ?? e).slice(0, 400)));
await p.addInitScript(([q, st, who]) => { localStorage.setItem('lot57.seen', '1'); localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: q, style: st, qualityChosen: true, adaptive: false, density: 'light', time: 'day', weather: 'clear', start: 'I-405 North', character: who, packTest: true })); }, [quality, style, who]);
const t0 = Date.now(), say = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', ...a);
await p.goto(/^http/.test(src) ? src : pathToFileURL(src).href);
await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.loadbar,.loading-screen'), null, { polling: 300 });
const cdp = await p.context().newCDPSession(p); await cdp.send('HeapProfiler.enable'); const R = {};
const take = async (name) => { await p.waitForTimeout(2500); for (let i = 0; i < 3; i++) await cdp.send('HeapProfiler.collectGarbage'); const h = await cdp.send('Runtime.getHeapUsage'); const rows = await p.evaluate(() => window.__census());
  const mb = (f) => +(rows.filter(f).reduce((s, r) => s + r.w * r.h * 4, 0) / 1048576).toFixed(1); R[name] = { flat: mb((r) => r.kind === '2d'), gl: mb((r) => /webgl/.test(r.kind)), none: mb((r) => r.kind === 'none'), n: rows.length, heap: +(h.usedSize / 1048576).toFixed(1), ext: +((h.backingStorageSize ?? 0) / 1048576).toFixed(1), rows };
  const { rows: _, ...s } = R[name]; say(name, JSON.stringify(s)); writeFileSync(out, JSON.stringify(R)); };
await take('menu');
await p.evaluate(async () => { const g = window.__game; await g.start('free', 'Anaheim: ' + g.venues[0], null, { explicitStart: true }); }); await p.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar,.loading-screen'), null, { polling: 300 });
await take('drive');
for (const v of ['lot57', 'stoppage']) {
  const arr = await p.evaluate((id) => { const g = window.__game; if (!g.progress.hasAccess('stoppage')) g.progress.s.access.push('stoppage'); g.placeCar(g.city.graph.links[id === 'lot57' ? 880 : 745].path(), id === 'lot57' ? 58 : 152, 1, 0); g.stream(300); return g.arriveVenue(); }, v); if (!arr) throw Error('no park');
  await p.evaluate(() => window.__game.getOut()); await p.waitForFunction(() => window.__onfoot?.ready, null, { polling: 300 }); await p.evaluate(() => { const o = window.__onfoot; o.view?.('third'); });
  await take(v); await p.screenshot({ path: out.replace('.json', '-' + v + '.png') });
  await p.evaluate(() => window.__game.drive()); await p.waitForFunction(() => !document.getElementById('onfoot-host'), null, { polling: 200 }); await take('after ' + v);
}
await b.close();
