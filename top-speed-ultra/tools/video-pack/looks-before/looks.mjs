// Before pictures for the Pursuit looks job: node looks.mjs <game.html> <out> --look=retro|ultra --time=day|night --size=WxH --do=faults|heli|chase
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const [file, out] = process.argv.slice(2), opt = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const look = opt('look', 'retro'), time = opt('time', 'day'), [w, h] = opt('size', '393x739').split('x').map(Number), job = opt('do', 'faults'), S = opt('s', '13750');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], executablePath: '/opt/pw-browsers/chromium' });
const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: +opt('dpr', 1) });
await ctx.addInitScript((s) => localStorage.setItem('tsu.settings', JSON.stringify(s)), { quality: look === 'ultra' ? 'ultra' : 'low', style: look === 'retro' ? 'retro' : 'standard', v: 6, adaptive: false, qualityChosen: true, time, weather: 'clear', music: 0, volume: 0 });
const page = await ctx.newPage(); page.setDefaultTimeout(600000);
let bad = 0; page.on('pageerror', (e) => { bad++; console.log('PAGE ERROR', String(e)); });
await page.goto(pathToFileURL(file).href);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'));
await page.locator('.mode-cell.pursuit > [role="radio"]').click();
await page.getByRole('button', { name: /^Start (run|pursuit)$/ }).click();
await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { polling: 300 });
await page.evaluate((S) => {
  const g = window.__game; g.skipIntro?.(); cancelAnimationFrame(g.raf); const raf = window.requestAnimationFrame; window.requestAnimationFrame = (f) => (f === g.frame ? 0 : raf(f));
  g.endRun = () => { g.over = false; }; g.floorRule = false; const draw = g.draw, X = g.chase, p = g.net.mains.find((m) => m.label === 'CA-91 East'); let now = performance.now();
  window.__one = (real) => { g.draw = real ? draw : () => {}; now += 1000 / 30; g.last = now - 1000 / 30; g.frame(now); };
  // staged: `heat`, the car held in `L` at v; units: [kind, ahead, lane, v]
  window.__stage = ({ heat, cam, v = 50, L = 1, secs = 1, units = [], back = false, strip = null, air = false, eye = null }) => {
    for (const k of Object.keys(X.rules)) X.rules[k] = air && k === 'light'; g.input.held.delete('back'); g.setCam(cam); g.camBlend = 1; g.over = false;
    g.placeCar(p, S, L, v); X.reset({ seed: 5, heat, top: X.top, mass: 1480 }); g.pur.heat = heat; g.pur.t = 60; g.pur.spawnT = 999; g.traffic.clear(); for (const k of X.strips.list) k.live = false;
    const got = units.map(([kind, ahead, lane, uv]) => { const c = g.traffic.addKind(kind, p, S + ahead, lane, uv ?? v); if (c) c.order = { v: uv ?? v, d: p.laneCenter(lane), lat: 3 }; return c; });
    const log = []; let str = null; if (strip) { str = X.strips.lay(p, S + strip.at, strip.mask, false, false, 'wave', g.view(), 0); }
    const N = Math.round(secs * 30), up = g.updateCamera;
    for (let k = 0; k < N; k++) { g.pur.bust = 0; g.pur.spawnT = 999; g.pickups.list.length = 0; if (back) g.input.held.add('back'); g.phys.placeAt(p, g.phys.s, p.laneCenter(L), v); g.input.c.steer = 0;
      if (!air) for (let i = g.traffic.cars.length - 1; i >= 0; i--) { const c = g.traffic.cars[i]; if (!got.includes(c)) { c.lane = c.from = c.to = p.lanes - 1; } }
      if (eye && k === N - 2) { const c = got[0]; g.updateCamera = function (dt) { up.call(g, dt); const m = g.car.root.position, ox = g.phys.x - m.x, oz = g.phys.z - m.z, sx = Math.sin(c.h), cz = Math.cos(c.h), a = eye[0], r = eye[1]; g.camera.position.set(c.x - ox + sx * a - cz * r, c.y + eye[2], c.z - oz + cz * a + sx * r); g.camera.lookAt(c.x - ox + sx * (eye[4] ?? 0), c.y + eye[3], c.z - oz + cz * (eye[4] ?? 0)); g.camera.updateMatrixWorld(); }; }
      window.__one(k > N - 4 || k < 2); if (strip && got[0]) log.push([+(got[0].s - str.s).toFixed(1), +got[0].v.toFixed(1), got[0].stopT]); }
    g.updateCamera = up; const r = { n: got.filter(Boolean).length, log: log.filter((_, i) => i % 6 === 0) };
    if (air) { const a = g.airShow, c = g.camera; for (const n of ['cop', 'news']) { const q = a[n]; if (!q.here) continue; const o = { x: g.phys.x - g.car.root.position.x, z: g.phys.z - g.car.root.position.z }, V = c.position.clone().set(q.x - o.x, q.y, q.z - o.z).project(c); r[n] = [Math.round((V.x + 1) / 2 * innerWidth), Math.round((1 - V.y) / 2 * innerHeight)]; } const b = document.querySelector('.hud-heat')?.getBoundingClientRect(); r.card = b && [b.left, b.top, b.right, b.bottom].map(Math.round); }
    return r;
  };
  window.__chase = (heat) => {
    for (const k of Object.keys(X.rules)) X.rules[k] = true; g.input.held.clear?.(); g.setCam('chase'); g.camBlend = 1; g.over = false; g.placeCar(p, S - 6000, 2, 55); X.reset({ seed: 7, heat, top: X.top, mass: 1480 }); g.pur.heat = heat; g.pur.t = 60; g.pur.spawnT = 0; g.traffic.fill(g.view());
    if (!window.__auto) { window.__auto = true; const sim = g.simulate; g.input.update = () => {}; g.simulate = function (dt) { g.autopilot(g.input.c, 62); return sim.call(g, dt); }; }
  };
  window.__sec = (heat) => { for (let i = 0; i < 30; i++) { g.pur.bust = 0; if (X.bar) X.bar.lost = Math.min(X.bar.lost, 2); window.__one(i > 27); } if (X.heat < heat) { X.setHeat(heat); g.pur.heat = heat; } const k = g.chaseMarks.ground.stats; return { heat: X.heat, mph: Math.round(g.phys.vx * 2.237), s: Math.round(g.phys.s), path: g.path.label, wall: !!X.wall?.list?.some((w) => w.live), show: k, rows: X.squad.rows.filter((r) => r.live).map((r) => r.kind), jets: g.airShow.jets.state, over: g.over }; };
}, +S);
for (let i = 0; i < 2; i++) await page.evaluate(() => { for (let i = 0; i < 20; i++) window.__one(i > 17); });
const pic = async (n) => { await page.waitForTimeout(60); await page.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 86 }); };
const st = async (n, o) => { try { const r = await page.evaluate((o) => window.__stage(o), o); await pic(n); console.log(n, JSON.stringify(r)); } catch (e) { bad++; console.log('FAIL', n, String(e).slice(0, 300)); } };
if (job === 'faults') {
  await st('heli-chase', { heat: 4, cam: 'chase', air: true, secs: 9 });
  await st('heli-seat', { heat: 4, cam: 'cockpit', air: true, secs: 9 });
  await st('driver-front', { heat: 3, cam: 'chase', units: [['patrol', -9, 1]], secs: 1.5, eye: [6.5, -1.6, 1.5, 1.0] });
  await st('driver-side', { heat: 3, cam: 'chase', units: [['patrol', 4, 0]], secs: 1.5, eye: [-0.6, 4.2, 1.35, 1.1, -0.4] });
  await st('driver-play', { heat: 3, cam: 'chase', units: [['patrol', 7, 0], ['suv', 10, 2]], secs: 1.5 });
  await st('driver-back', { heat: 3, cam: 'chase', units: [['patrol', -9, 1], ['suv', -12, 2]], secs: 1.5, back: true });
  for (const [n, t] of [['strip-before', 1.0], ['strip-after', 1.7]]) await st(n, { heat: 4, cam: 'chase', v: 50, units: [['patrol', 12, 1], ['patrol', 16, 2]], strip: { at: 76, mask: 6 }, secs: t });
  await st('truck-play', { heat: 4, cam: 'chase', units: [['truck', 10, 2]], secs: 1.5 });
  await st('truck-close', { heat: 4, cam: 'chase', units: [['truck', 10, 2]], secs: 1.5, eye: [-2, -6, 1.3, 1.0] });
} else if (job === 'sun') {
  await st('truck-sun-play', { heat: 4, cam: 'chase', L: 2, units: [['truck', 9, 0]], secs: 1.5 });
  await st('truck-sun-close', { heat: 4, cam: 'chase', L: 2, units: [['truck', 10, 0]], secs: 1.5, eye: [-1, 6, 1.3, 1.0] });
  await st('truck-sun-wheel', { heat: 4, cam: 'chase', L: 2, units: [['truck', 10, 0]], secs: 1.5, eye: [-2.3, 3.4, 0.8, 0.6, -2.0] });
  await st('driver-close', { heat: 3, cam: 'chase', units: [['patrol', -9, 1]], secs: 1.5, eye: [3.1, -0.9, 1.45, 1.1] });
  await st('driver-close-side', { heat: 3, cam: 'chase', units: [['patrol', 9, 0]], secs: 1.5, eye: [0.8, -2.6, 1.35, 1.15, -0.1] });
} else if (job === 'heli') {
  await st('wide-heli-chase', { heat: 4, cam: 'chase', air: true, secs: 9 });
  await st('wide-heli-seat', { heat: 4, cam: 'cockpit', air: true, secs: 9 });
} else if (job === 'cross') {
  for (const heat of [3, 4, 5]) { await page.evaluate((h) => window.__chase(h), heat); console.log(heat, JSON.stringify(await page.evaluate((secs) => { const g = window.__game, X = g.chase, was = new Map(), hits = []; let laid = 0; const T0 = X.strips.laid;
    for (let i = 0; i < secs * 30; i++) { g.pur.bust = 0; X.bar.lost = Math.min(X.bar.lost, 2); window.__one(false); for (const h of hits) if (h.t === i - 30) h.v1 = +(g.traffic.cars.find((c) => c.id === h.id)?.v ?? -1).toFixed(1);
      for (const k of X.strips.list) if (k.live) for (const c of g.traffic.cars) { if (c.path !== k.path) continue; const key = k.id + ':' + c.id, ds = c.s - k.s, q = was.get(key); was.set(key, ds); if (q !== undefined && q < 0 && ds >= 0 && c.v > 1) { const m = X.strips.constructor.over(k, c.path, c.d, g.traffic.classes[c.cls].wid); if (m >= 0.4) hits.push({ t: i, id: c.id, cop: !!c.cop, v0: +c.v.toFixed(1) }); } } }
    return { laid: X.strips.laid - T0, cops: hits.filter((h) => h.cop).length, others: hits.filter((h) => !h.cop).length, hits: hits.filter((h) => h.cop).slice(0, 6) }; }, 60)));
  }
} else {
  const rows = [], secs = +opt('secs', 60);
  for (const heat of [3, 4, 5]) { await page.evaluate((h) => window.__chase(h), heat); for (let i = 1; i <= secs; i++) { const r = await page.evaluate((h) => window.__sec(h), heat); const n = `h${heat}-${String(i).padStart(2, '0')}`; await pic(n); rows.push({ n, ...r }); if (i % 10 === 0) console.log(n, JSON.stringify(r)); } }
  writeFileSync(`${out}/log.json`, JSON.stringify(rows));
}
console.log('done, errors', bad); await browser.close(); process.exit(bad ? 1 : 0);
