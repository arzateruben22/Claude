// Pictures of the hotter Pursuit's ground show (src/game/pursuit/show/ground*.ts), from the real game with the road set for
// each: the units, the strips from the seat, lost tyres, the canister and its burn, a wreck, a real Heat 5; and what each
// draws (calls, triangles, the GPU model). Not a suite check: tests/ground-show.mjs holds the rules.
//   node tests/ground-show-shoot.mjs <game.html> <out dir> [--look=retro|ultra] [--time=day|night] [--size=390x844] [--at=I-405 North] [--only=units,strip,...] [--reduced]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { gpuMemInit } from './gpu-mem.mjs';
const [file, out] = process.argv.slice(2), opt = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const look = opt('look', 'retro'), time = opt('time', 'night'), [w, h] = opt('size', '390x844').split('x').map(Number), at = opt('at', 'I-405 North'), only = opt('only', '').split(',').filter(Boolean);
mkdirSync(out, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, reducedMotion: process.argv.includes('--reduced') ? 'reduce' : 'no-preference' });
await ctx.addInitScript(gpuMemInit);
await ctx.addInitScript((s) => { localStorage.setItem('tsu.settings', JSON.stringify(s)); }, { quality: look === 'ultra' ? 'ultra' : 'low', style: look === 'retro' ? 'retro' : 'standard', v: 6, adaptive: false, qualityChosen: true, time, weather: 'clear', density: 'light', music: 0, pursuitMusic: 0, start: 'I-405 North' });
const page = await ctx.newPage(); page.setDefaultTimeout(1500000);
let bad = 0; page.on('pageerror', (e) => { bad++; console.log('PAGE ERROR', String(e)); }); page.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) { bad++; console.log('CONSOLE', m.text().slice(0, 600)); } });
await page.goto(pathToFileURL(path.resolve(file)).href);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'));
const city = at.startsWith('Anaheim');
await page.evaluate(async (at) => {
  const g = window.__game; await g.start('survival', at, 'medium', { explicitStart: true }); g.skipIntro?.(); g.setPaused(true); g.floorRule = false;
  // the show runs with the frames; here the game is stepped by hand, so it is fed the same steps
  window.__go = (secs, cruise = 0, c = {}) => { const M = g.chaseMarks, n = Math.max(1, Math.round(secs * 30)); for (let i = 0; i < n; i++) { g.fastForward(1 / 30 - 1e-6, c, cruise); g.time += 1 / 30; g.traffic.render(1, g.time, g.car.root.position); g.car.root.position.set(g.phys.x - (window.__o?.x ?? 0), g.car.root.position.y, g.phys.z - (window.__o?.z ?? 0)); const x = g.showCtx(1 / 30); x.dt = 1 / 30; M.frame(g.chase, g.view(), true, x); g.updateCamera(1 / 30); } };
  // the scene's origin, as the car stands in it now
  window.__origin = () => { window.__o = { x: g.phys.x - g.car.root.position.x, z: g.phys.z - g.car.root.position.z }; };
  window.__quiet = (heat, mph, lane) => {
    const X = g.chase; for (const k of Object.keys(X.rules)) X.rules[k] = false; X.reset({ seed: 5, heat, top: X.top, mass: 1480 }); g.pur.heat = heat; g.pur.spawnT = 999; g.pur.bust = 0; g.over = false;
    for (const s of X.strips.list) s.live = false; for (const c of X.cans.list) c.live = false;
    g.traffic.clear(); if (lane !== undefined) g.phys.placeAt(g.path, g.phys.s, g.path.laneCenter(lane), mph / 2.236936); g.chaseMarks.ground.reset();
  };
  window.__unit = (kind, ahead, lane, v = g.phys.vx) => { const c = g.traffic.addKind(kind, g.path, g.phys.s + ahead, lane, v); if (c) c.order = { v, d: g.path.laneCenter(lane), lat: 3 }; return c; };
}, at);
const frames = (n = 3) => page.evaluate((n) => new Promise((r) => { const g = window.__game, f = g.frames; const t = setInterval(() => { if (g.frames >= f + n) { clearInterval(t); r(); } }, 50); }), n);
const rows = [];
const shot = async (name, setup, arg) => {
  if (only.length && !only.some((o) => name.startsWith(o))) return;
  await frames(1); await page.evaluate(() => window.__origin());
  await page.evaluate(setup, arg); await frames(3);
  const s = await page.evaluate(() => { const g = window.__game; return { ground: g.chaseMarks.ground.stats, calls: g.perfCalls, tris: g.perfTris, gpu: window.__gpuMem?.snap(1)?.total, mph: Math.round(g.phys.vx * 2.236936), fov: +g.camera.fov.toFixed(1), open: +g.chaseMarks.ground.fov.toFixed(1) }; });
  rows.push([name, s]); console.log(name, JSON.stringify(s));
  await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 88 });
};
if (!city) {
  await shot('units-chase', () => { const g = window.__game; g.setCam('chase'); g.camBlend = 1; __quiet(4, 110, 2); __unit('patrol', 11, 1); __unit('suv', 15, 3); const t = __unit('truck', 27, 2); __go(0.5, 49); if (t) { t.order.v = t.v - 9; } __go(0.35, 49); });
  await shot('units-seat', () => { const g = window.__game; g.setCam('cockpit'); g.camBlend = 1; __quiet(4, 110, 2); __unit('patrol', 14, 1); __unit('suv', 17, 3); const t = __unit('truck', 32, 2); __go(0.5, 49); if (t) t.order.v = t.v - 9; __go(0.35, 49); });
  await shot('tail-back', () => { const g = window.__game; g.setCam('chase'); g.camBlend = 1; __quiet(3, 110, 2); __unit('suv', -11, 1); __unit('patrol', -17, 3); __unit('suv', -26, 2); __go(0.6, 49); g.input.c.lookBack = true; __go(0.1, 49, { lookBack: true }); g.updateCamera(1); });
  await page.evaluate(() => { window.__game.input.c.lookBack = false; });
  for (const [n, m] of [['strip-150', 150], ['strip-70', 70], ['strip-22', 22]]) await shot(n, (m) => { const g = window.__game; g.setCam('cockpit'); g.camBlend = 1; __quiet(4, 120, 2); __go(0.3, 53); g.chase.strips.lay(g.path, g.phys.s + m + 1, 0b1101, true, false, 'wave', g.view(), 0); __go(0.03, 53); }, m);
  await shot('strip-chase-40', () => { const g = window.__game; g.setCam('chase'); g.camBlend = 1; __quiet(4, 120, 2); __go(0.3, 53); g.chase.strips.lay(g.path, g.phys.s + 41, 0b1101, true, false, 'wave', g.view(), 0); __go(0.03, 53); });
  for (const cam of ['cockpit', 'chase']) {
    await shot(`flat-${cam}`, (cam) => { const g = window.__game; g.setCam(cam); g.camBlend = 1; __quiet(4, 110, 2); __go(0.3, 49); g.chase.tyres.hit(); __go(0.7, 49); }, cam);
    await shot(`nitro-can-${cam}`, (cam) => { const g = window.__game; g.setCam(cam); g.camBlend = 1; __quiet(4, 120, 2); __go(0.3, 53); g.chase.cans.put(g.view(), 48, 2, g.chase.t); g.chase.cans.put(g.view(), 150, 1, g.chase.t); __go(0.5, 53); g.chase.cans.list.find((c) => c.live && c.lane === 2) && __go(0, 53); }, cam);
    await shot(`nitro-take-${cam}`, (cam) => { const g = window.__game; g.setCam(cam); g.camBlend = 1; __quiet(4, 120, 2); __go(0.3, 53); g.chase.burn.fire(); __go(0.13, 53); }, cam);
    await shot(`nitro-burn-${cam}`, (cam) => { const g = window.__game; g.setCam(cam); g.camBlend = 1; __quiet(4, 140, 2); __go(0.3, 62); g.chase.burn.fire(); g.chase.burn.fire(); __go(1.2, 0, { throttle: 1, steer: 0 }); }, cam);
  }
  await shot('wreck-seat', () => { const g = window.__game; g.setCam('cockpit'); g.camBlend = 1; __quiet(3, 90, 2); g.traffic.addKind('patrol', g.path, g.phys.s + 60, 1, 24); const c = g.traffic.cars[0]; c.cop = false; c.color.setHex(0xb5b8bc); c.stopT = 9; __go(1, 30); });
}
// a real chase at each heat, all rules on: the heaviest moment the ground show had, then the picture at the end
for (const heat of [1, 2, 3, 4, 5]) await shot(`real-heat${heat}`, async (heat) => {
  const g = window.__game; g.setCam(heat % 2 ? 'cockpit' : 'chase'); g.camBlend = 1; g.over = false; __quiet(heat); for (const k of Object.keys(g.chase.rules)) g.chase.rules[k] = true;
  if (!g.city) g.phys.vx = Math.max(g.phys.vx, 50); g.pur.spawnT = 0; g.traffic.fill(g.view()); g.pur.heat = heat;
  let best = null; for (let i = 0; i < 60 && !g.over; i++) { g.pur.bust = 0; __go(0.2, g.city ? 13 : 58); const s = g.chaseMarks.ground.stats; if (!best || s.tris > best.tris) best = s; if (i > 25 && (s.strips || s.trucks || s.bars > 3)) break; } window.__worst = best;
}, heat);
console.log(`errors ${bad}`); await browser.close(); process.exit(bad ? 1 : 0);
