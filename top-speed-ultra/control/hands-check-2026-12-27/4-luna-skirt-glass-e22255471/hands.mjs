// hands.mjs <worktree> <out> <who> <quality> <time> [stand|seat|walk,...]: a person's hands at Vega & Vinnie's, close up, from where their finger bones are
import { mkdirSync, writeFileSync } from 'node:fs'; import { pathToFileURL } from 'node:url';
const [wt, OUT, who, quality, time, P0 = ''] = process.argv.slice(2), parts = P0.split(','), R = `${process.env.WORKTREES ?? '.'}/${wt}/top-speed-ultra`;
const { venueBrowser } = await import(R + '/tests/venue-browser.mjs'), { fresh } = await import(R + '/src/ultra/rules.ts'); mkdirSync(OUT, { recursive: true });
const b = await venueBrowser(), cx = await b.newContext({ viewport: { width: 390, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }), pg = await cx.newPage(); pg.setDefaultTimeout(900000);
let bad = 0; pg.on('pageerror', (e) => { bad++; console.log('pageerror', String(e).slice(0, 300)); }); pg.on('console', (m) => { if (m.type() === 'error' && /shader|program|THREE/i.test(m.text())) { bad++; console.log('console', m.text().slice(0, 400)); } });
await pg.addInitScript(([l, s]) => {
  localStorage.setItem('ocu.store.session', JSON.stringify({ test: true, userId: 'luna-check', email: '', since: Date.now() })); const k = 'oc.ultra.sandbox.v1';
  for (const x of [k, k + '.luna-check']) localStorage.setItem(x, JSON.stringify(l)); localStorage.setItem(k + '.eligibility', JSON.stringify({ age: 18, country: 'US' })); localStorage.setItem('ocu.store.age', JSON.stringify({ ok13: true }));
  localStorage.setItem('tsu.settings', JSON.stringify(s)); localStorage.setItem('lot57.seen', '1');
}, [{ ...fresh(Date.now() - 60000), owned: ['luna'] }, { quality, style: quality === 'low' ? 'retro' : 'standard', qualityChosen: true, v: 9, adaptive: false, density: 'none', time, weather: 'clear', handling: 0.35, character: who, packTest: true, presentation: /luna|leila|jas|kate/.test(who) ? 'f' : 'm', start: 'I-405 North' }]);
const u = pathToFileURL(R + '/dist/top-speed-ultra.html'); u.searchParams.set('venue', 'stoppage'); u.searchParams.set('stills', '1'); await pg.goto(u.href);
await pg.waitForFunction(() => window.__onfootError || (window.__game?.venue()?.phase === 'foot' && window.__onfoot?.ready), null, { polling: 500 });
console.log(await pg.evaluate(() => {
  const o = window.__onfoot; o.view('third'); o.sim(2.5);
  const seen = new Set(), get = WeakMap.prototype.get; WeakMap.prototype.get = function (k) { if (k?.isScene) seen.add(k); return get.call(this, k); }; o.render(); WeakMap.prototype.get = get;
  let scene = null, bones = null; const p = o.pos();
  for (const s of seen) s.traverse((x) => { if (x.isBone && /^index0/.test(x.name)) { scene ??= s; (bones ??= []).push(x); } });
  let P = scene; while (!Object.hasOwn(P, 'updateMatrixWorld')) P = Object.getPrototypeOf(P); let cam = null; const um = P.updateMatrixWorld; P.updateMatrixWorld = function (f) { if (this.isPerspectiveCamera) cam = this; return um.call(this, f); }; o.camera([p.x, 1, p.z + 2, p.x, 1, p.z]); o.render(); P.updateMatrixWorld = um;
  const raf = window.requestAnimationFrame; window.requestAnimationFrame = (f) => { (window.__held ??= []).push(f); return 0; };   // (the page's own frames stand still)
  window.__H = { bones, cam, at(side, deg, el, d, zoom, look = 0.45) {
    const V = cam.position.constructor, own = (n) => { const r = bones.find((x) => x.name.endsWith(side) && x.name.startsWith('index0')).parent.parent; let f = null; r.traverse((x) => { if (x.name === n + side) f ??= x; }); return f?.getWorldPosition(new V()); };
    const a = own('index0'), c = own('ring0'), t = own('middle1'), m = a.clone().add(c).multiplyScalar(0.5).lerp(t, look), p = o.pos(), ox = p.x - p.lx, oz = p.z - p.lz, h = (p.heading ?? 0) + deg * Math.PI / 180, e = el * Math.PI / 180;
    const q = [m.x - Math.sin(h) * Math.cos(e) * d, m.y + Math.sin(e) * d, m.z - Math.cos(h) * Math.cos(e) * d]; cam.zoom = zoom; cam.updateProjectionMatrix();
    o.camera([q[0] + ox, q[1], q[2] + oz, m.x + ox, m.y, m.z + oz]); o.stepFrames(1, 0.0005); o.render(); window.__lod = o.cast().you;
    const g = [...document.querySelectorAll('canvas')].filter((k) => k.width > 300 && k.getClientRects().length).at(-1), k = document.createElement('canvas'); k.width = k.height = 780; k.getContext('2d').drawImage(g, 0, 0, 780, 780); return k.toDataURL('image/jpeg', 0.93); } };
  return JSON.stringify({ names: bones.map((x) => x.name), cam: !!cam, pos: p, avatar: o.cast().avatar, clock: o.clock?.() });
}));
const save = async (n, ...a) => writeFileSync(`${OUT}/${n}.jpg`, Buffer.from((await pg.evaluate((a) => window.__H.at(...a), a)).split(',')[1], 'base64'));
// sides: L stands at +90 of the way they face or -90: both are taken from outside (the body is behind) and from the front
const rnd = async (n) => { for (const s of ['L', 'R']) { const out = s === 'L' ? -90 : 90; await save(`${n}-${s}-out`, s, out, 8, 0.6, 3.2); await save(`${n}-${s}-front`, s, 0, 8, 0.6, 3.2); await save(`${n}-${s}-quarter`, s, out / 2, 25, 0.6, 3.2); await save(`${n}-${s}-back`, s, out * 1.6, 8, 0.6, 3.2); } };
if (parts.includes('stand')) await rnd('stand');
if (parts.includes('walk')) for (let i = 0; i < 12; i++) { await pg.evaluate(() => window.__onfoot.stepFrames(1, 1 / 30, { x: 0, y: 0.75 })); for (const s of ['L', 'R']) await save(`walk${String(i).padStart(2, '0')}-${s}`, s, s === 'L' ? -60 : 60, 12, 0.6, 3.2); }
if (parts.includes('play')) { await pg.evaluate(() => { const o = window.__onfoot, c = window.__H.cam; c.zoom = 1; c.updateProjectionMatrix(); o.camera(null); o.look(o.pos().yaw * 180 / Math.PI + 160, -8); o.stepFrames(3); o.render(); }); await pg.screenshot({ path: OUT + '/play.png' }); }
if (parts.includes('glassstand')) { await pg.evaluate(() => { const o = window.__onfoot, a = o.seats()[0].approach; window.__H.cam.zoom = 1; o.camera(null); o.go(a.x, a.z); o.sim(1); }); await (async (k) => { console.log(k, await pg.evaluate(() => { const o = window.__onfoot, h = o.giveYou('lime-soda'); o.sim(1.5, false, true); o.stepFrames(60, 1 / 30); return JSON.stringify(h); })); for (const [n, deg, el] of [['front', 180, 15], ['out', 90, 15], ['back', 0, 15], ['in', 225, 20], ['frontout', 135, 35], ['low', 160, -15]]) await save(`glass-${k}-${n}`, 'R', deg, el, 0.6, 2.6); })('stand'); }
if (parts.includes('seat')) {
  console.log(await pg.evaluate(() => { const o = window.__onfoot; o.camera(null); for (const s of o.seats()) { const a = s.approach; if (a?.x == null) continue; o.go(a.x, a.z); if (!o.actions().includes('Sit')) continue; const r = o.press ? o.press('Sit') : o.act(); if (r?.did === 'sit') { o.sim(3, false, true); return JSON.stringify({ seat: s.id, kind: s.kind, h: o.pos().heading }); } } return 'no seat'; }));
  for (const s of ['L', 'R']) for (const [n, deg, el] of [['above', 0, 65], ['back', 180, 60], ['out', s === 'L' ? -90 : 90, 35]]) await save(`seat-${s}-${n}`, s, deg, el, 0.45, 2.6);
}
const glass = async (k) => { console.log(k, await pg.evaluate(() => { const o = window.__onfoot, h = o.giveYou('lime-soda'); o.sim(1.5, false, true); o.stepFrames(60, 1 / 30); return JSON.stringify(h); }));
  for (const [n, deg, el] of [['front', 180, 15], ['out', 90, 15], ['back', 0, 15], ['in', 225, 20], ['frontout', 135, 35], ['low', 160, -15]]) await save(`glass-${k}-${n}`, 'R', deg, el, 0.6, 2.6); };
if (parts.includes('glassseat')) await glass('seat');
if (parts.includes('settle')) { let t = 0; for (const n of [0, 5, 10, 15, 30, 60]) { if (n) await pg.evaluate((n) => { const o = window.__onfoot; window.__H.cam.zoom = 1; o.camera(null); o.stepFrames(n, 1 / 30); }, n); t += n;
  for (const [k, deg, el] of [['front', 180, 60], ['side', 100, 35], ['otherside', -100, 35]]) await save(`settle-${k}-${String(t).padStart(3, '0')}f`, 'R', deg, el, 0.8, 1.6); } }
if (parts.includes('lap')) {
  const shot = async (n, f) => { await pg.evaluate(f); await pg.screenshot({ path: `${OUT}/lap-${n}.png` }); };
  await pg.addStyleTag({ content: 'body *:not(canvas):not(:has(canvas)){visibility:hidden!important}' });
  for (const [n, deg, el, d] of [['eyes', 180, 60, 0.75], ['eyes2', 170, 45, 0.7], ['front', 25, 40, 0.8], ['side', 100, 35, 0.8], ['otherside', -100, 35, 0.8]]) await save(`lap-${n}`, 'R', deg, el, d, 1.6);
  await shot('third', () => { const o = window.__onfoot, c = window.__H.cam; c.zoom = 1; c.updateProjectionMatrix(); o.camera(null); o.view('third'); o.stepFrames(5); o.render(); });
  await shot('first', () => { const o = window.__onfoot; o.view('first'); o.stepFrames(5); o.render(); });
  await shot('first-down', () => { const o = window.__onfoot; o.look(o.pos().yaw * 180 / Math.PI, -60); o.stepFrames(3); o.render(); });
}
console.log('drawn', JSON.stringify(await pg.evaluate(() => window.__lod))); await b.close(); console.log(bad ? `BAD ${bad}` : 'no page errors');
