// Memory over venue trips (2026-12-22): park, Get out, Drive, five times over, reading the JS heap after full collections.
// The first trip loads things every later one shares, so growth counts from the end of trip 1: at most 3 MB a trip.
// (2026-12-27: the page's canvases too, with the buffers: Diamond Boulevard kept 25 MB of painted pictures a visit, in canvases until v116,
// which nothing here counted)
//   node tests/venue-memory.mjs dist/top-speed-ultra.html lot57|stoppage [trips] [folder for heap snapshots]
//   CAR=rossini-scarlatta (any car of the garage; the first one otherwise)  Q=low|high|ultra  STYLE=retro|standard  INSIDE=1 (lot57: also into The Schefller each trip: lobby, a floor, the roof, out again)
import { chromium } from 'playwright'; import { pathToFileURL } from 'node:url'; import { createWriteStream } from 'node:fs';
const [file, id = 'lot57', n = 5, dir] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 })).newPage(); p.setDefaultTimeout(300000); p.on('pageerror', (e) => console.log('ERR', String(e)));
await p.addInitScript(([q, st, car]) => localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: q, style: st, qualityChosen: true, adaptive: false, density: 'light', time: 'sunset', weather: 'clear', start: 'I-405 North', ...(car && { owner: true }) })), [process.env.Q ?? 'low', process.env.STYLE ?? 'retro', process.env.CAR]);
await p.addInitScript(() => { const all = [], make = Document.prototype.createElement; Document.prototype.createElement = function (n, ...r) { const e = make.call(this, n, ...r); if (/^canvas$/i.test(n)) all.push(new WeakRef(e)); return e; }; window.__canvasMB = () => all.reduce((s, r) => { const c = r.deref(); return s + (c ? c.width * c.height * 4 : 0); }, 0) / 1048576; });
await p.goto(pathToFileURL(file).href); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.loadbar,.loading-screen'), null, { polling: 300 });
const cdp = await p.context().newCDPSession(p); await cdp.send('HeapProfiler.enable');
const mb = [], ext = [], pic = [], errs = []; p.on('pageerror', (e) => errs.push(String(e)));
const read = async () => { await p.waitForTimeout(1500); for (let i = 0; i < 3; i++) await cdp.send('HeapProfiler.collectGarbage'); const h = await cdp.send('Runtime.getHeapUsage'), d = await cdp.send('Memory.getDOMCounters'); mb.push(h.usedSize / 1048576); ext.push((h.backingStorageSize ?? 0) / 1048576); const cv = await p.evaluate(() => window.__canvasMB()); pic.push(ext.at(-1) + cv); return `${(h.usedSize / 1048576).toFixed(1)} MB  ext ${((h.backingStorageSize ?? 0) / 1048576).toFixed(1)}  canvases ${cv.toFixed(1)}  embed ${((h.embedderHeapUsedSize ?? 0) / 1048576).toFixed(1)}  nodes ${d.nodes} listeners ${d.jsEventListeners} docs ${d.documents}`; };
const snap = async (name) => { const f = createWriteStream(`${dir}/${name}.heapsnapshot`); const h = (e) => f.write(e.chunk); cdp.on('HeapProfiler.addHeapSnapshotChunk', h); await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false }); cdp.off('HeapProfiler.addHeapSnapshotChunk', h); await new Promise((r) => f.end(r)); };
await p.evaluate(async (car) => { const g = window.__game; if (car) { g.chooseOwnerCar(car); g.takeCar(); } await g.start('free', 'Anaheim: ' + g.venues[0], null, { explicitStart: true }); if (car && g.driving !== car) throw Error('driving ' + g.driving); }, process.env.CAR); await p.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar,.loading-screen'), null, { polling: 300 });
console.log('start', await read());
for (let i = 1; i <= +n; i++) {
  const t0 = Date.now(), v = id === 'both' ? (i % 2 ? 'lot57' : 'stoppage') : id;
  const arr = await p.evaluate((id) => { const g = window.__game; if (!g.progress.hasAccess('stoppage')) g.progress.s.access.push('stoppage'); g.placeCar(g.city.graph.links[id === 'lot57' ? 880 : 745].path(), id === 'lot57' ? 58 : 152, 1, 0); g.stream(300); return g.arriveVenue(); }, v); if (!arr) throw Error('no park');
  const ok = await p.evaluate(() => window.__game.getOut()); await p.waitForFunction(() => window.__onfoot?.ready, null, { polling: 300 }); await p.waitForTimeout(800);
  if (process.env.INSIDE) for (const l of ['L', '5', 'R', 'street']) { await p.evaluate((l) => { const f = window.__onfoot; if (l === 'street') f.go(-5100, -8360); else f.schefllerTest.put(l); if (l === 'R') f.look(-90, 0); f.stepFrames(6, 1 / 30, null, 99); f.freeze(false); const at = f.schefller(); if (at.id !== l || (l !== 'street' && !at.built)) throw Error('The Schefller: at ' + at.id + ', wanted ' + l); }, l); await p.waitForTimeout(400); }
  const back = await p.evaluate(() => window.__game.drive()); await p.waitForFunction(() => !document.getElementById('onfoot-host'), null, { polling: 200 }); await p.waitForTimeout(2500);
  console.log(`trip ${i} ${v}`, ok, back, await read(), `${((Date.now() - t0) / 1000).toFixed(0)} s`); if (dir && (i === 2 || i === +n)) await snap('t' + i);
}
await b.close();
const grew = (a) => (a.at(-1) - a[1]) / (a.length - 2), ok = grew(mb) <= 3 && grew(pic) <= 3 && !errs.length && mb.length === +n + 1;
console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}: ${grew(mb).toFixed(2)} MB of heap and ${grew(pic).toFixed(2)} MB of buffers and canvases a trip after the first, ${errs.length} page errors`); process.exit(ok ? 0 : 1);
