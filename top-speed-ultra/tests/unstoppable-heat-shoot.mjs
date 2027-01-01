// Unstoppable Heat in the real game, seen and checked: the driver's thought while the drive goes on, then the jets, the planes and the wide view.
//   node tests/unstoppable-heat-shoot.mjs <game.html> <out dir> [--look=retro|ultra] [--size=390x844] [--time=day|night] [--cam=chase|cockpit] [--scale=1] [--who=chad] [--reduced]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const [file, out] = process.argv.slice(2), opt = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const look = opt('look', 'retro'), time = opt('time', 'day'), size = opt('size', '390x844'), [w, h] = size.split('x').map(Number), cam = opt('cam', 'chase'), name = `${look}-${size}-${time}-${cam}`;
mkdirSync(out, { recursive: true }); let bad = 0; const expect = (c, m) => { console.log(`  ${c ? 'PASS' : 'FAIL'}  ${name}: ${m}`); if (!c) bad++; };
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: +opt('scale', '1'), reducedMotion: process.argv.includes('--reduced') ? 'reduce' : 'no-preference' });
await ctx.addInitScript((s) => { localStorage.setItem('tsu.settings', JSON.stringify(s)); }, { quality: look === 'ultra' ? 'ultra' : 'low', style: look === 'retro' ? 'retro' : 'standard', v: 6, adaptive: false, qualityChosen: true, time, weather: 'clear', density: 'light', start: 'I-405 North', ...(opt('who', '') ? { character: opt('who', '') } : {}) });
const page = await ctx.newPage(); page.setDefaultTimeout(240000);
page.on('pageerror', (e) => { bad++; console.log('PAGE ERROR', String(e)); }); page.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) { bad++; console.log('CONSOLE', m.text().slice(0, 600)); } });
await page.goto(pathToFileURL(path.resolve(file)).href);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'));
await page.evaluate(async (cam) => {
  const g = window.__game; await g.start('survival', 'I-405 North', 'medium', { explicitStart: true }); g.skipIntro?.(); g.setCam(cam); g.floorRule = false;
  const X = g.chase; for (const k of ['waves', 'spikes']) if (k in X.rules) X.rules[k] = false;
  X.setHeat(5); g.pur.heat = 5; X.bar.held = 26; g.phys.vx = 90; g.traffic.cars.length = 0; g.fastForward(1, {}, 90); g.pur.bust = 0;
}, cam);
const until = (f, arg) => page.waitForFunction(f, arg, { polling: 50 }), words = () => page.evaluate(() => document.querySelector('.app').innerText);
await until(() => window.__game.hudT !== undefined && document.querySelector('.hud-heat:not([hidden])')); await page.waitForTimeout(1500);
expect(await page.evaluate(() => document.querySelector('.heat-pips').getClientRects().length > 0), 'before it, the five-level icon is there');
await page.evaluate(() => { const g = window.__game; g.over = false; g.pur.bust = 0; g.chase.goSix(); });
// (the words with the voice: each on its own, big and red, over the road; nothing else changes)
for (const [at, word] of [[0.6, 'UNSTOPPABLE'], [1.6, 'HEAT'], [3.4, 'BACK']]) {
  const q = await page.evaluate(async (at) => { const g = window.__game; g.pur.bust = 0; g.over = false; g.pur.free = 7; g.traffic.cars.splice(0, 1e9, ...g.traffic.cars.filter((c) => c.cop)); g.fastForward(Math.max(0.02, at - g.chase.sixT), {}, 101); g.paused = true; g.updateHud?.(); g.hudT = 0; return g.chase.sixT; }, at);
  await page.evaluate(() => { window.__game.paused = false; }); await page.waitForTimeout(120);
  const b = await page.evaluate(() => { const e = document.querySelector('.hud-word b'); if (!e) return null; const l = (innerWidth - e.offsetWidth) / 2; return { w: e.textContent, l, r: innerWidth - l, c: getComputedStyle(e).color }; });
  expect(b && b.w === word && b.l >= 0 && b.r <= w && /255, 26, 34/.test(b.c), `the word at ${q.toFixed(1)} s: ${JSON.stringify(b)} (${word} due)`); await page.screenshot({ path: `${out}/${name}-word-${word.toLowerCase()}.png` });
}
const s0 = await page.evaluate(() => { const g = window.__game, s = g.phys.s; g.pur.bust = 0; g.over = false; g.fastForward(Math.max(0.1, 5.3 - g.chase.sixT), {}, 101); return s; });
await until(() => document.querySelector('.hud-thought[data-on]')); await page.waitForTimeout(500); await page.screenshot({ path: `${out}/${name}-thought.png` }); let all = await words();
expect((await page.evaluate(() => window.__game.phys.s)) > s0 + 40, 'the drive goes on under it'); expect(/they've cut\s+my brakes!!/i.test(await page.evaluate(() => document.querySelector('.hud-thought').innerText)), 'the bubble says it'); expect(!(await page.$('.comic')), 'no comic page');
{ const b = await page.evaluate(() => { const r = document.querySelector('.hud-thought').getBoundingClientRect(), g = window.__game, at = g.car.root.position.clone(); at.x += Math.sin(g.phys.psi) * 160; at.z += Math.cos(g.phys.psi) * 160; at.project(g.camera); return [r.left, r.right, r.top, r.bottom, (0.5 - at.y / 2) * innerHeight]; });
  expect(b[0] > 4 && b[1] < w - 4 && b[2] > 4, `it is all on the screen: ${b.slice(0, 4).map(Math.round)}`); expect(b[3] < b[4] + 6, `it is over the road ahead: it ends at ${Math.round(b[3])}, the road 160 m on is at ${Math.round(b[4])}`);
  const hit = await page.evaluate(() => { const r = document.querySelector('.hud-thought').getBoundingClientRect(), out = []; for (const e of document.querySelectorAll('.hud-heat, .hud-rear, .hud-speed, .hud-top, .pedal, [class*="hud-pause"], .hud-cam, button')) { const q = e.getBoundingClientRect(); if (q.width && q.height && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top) out.push(e.className); } return out; }); expect(!hit.length, `it covers nothing on the display ${hit}`); }
// (a row of parked police, from the road)
{ const q = await page.evaluate(async () => { const g = window.__game, X = g.chase; for (let i = 0; i < 900; i++) { const k = X.parked.next(g.view()); if (k && k.s - g.phys.s < 75) return { m: k.s - g.phys.s, mask: k.mask, open: k.open, n: k.lanes, kinds: k.units.map((u) => u.cls), haz: X.hazard(g.view(), g.traffic)?.kind }; if (k) g.placeCar(g.path, g.phys.s, k.open, 101); g.pur.bust = 0; g.over = false; g.pur.free = 5; g.fastForward(1 / 30 - 1e-6, {}, 101); g.updateCamera(1 / 30); } return null; });
  expect(q && (q.haz === "parked" || q.haz === "charge"), `a row ahead: ${JSON.stringify(q)}`); const f = await page.evaluate(() => { const g = window.__game; g.traffic.cars.splice(0, 1e9, ...g.traffic.cars.filter((c) => c.parked)); g.phys.vx = 12; return g.frames; }); await until((f) => window.__game.frames > f + 1, f); await page.screenshot({ path: `${out}/${name}-parked.png` }); }
// (stepped by hand after that: a software renderer draws too few frames a second to fly in)
for (const [k, secs] of [['coming', 1.5], ['over', 7]]) {
  await page.evaluate(async (secs) => { const g = window.__game; g.paused = false; g.chase.parked.tick = () => {}; for (const k of g.chase.parked.rows) { k.live = false; for (const u of k.units) u.v = -1; } for (let i = 0; i < secs * 30; i++) { g.pur.bust = 0; g.over = false; g.pur.free = 5; g.traffic.cars.splice(0, 1e9, ...g.traffic.cars.filter((c) => c.cop)); g.fastForward(1 / 30 - 1e-6, {}, 101); g.updateCamera(1 / 30); g.car.root.position.y += 0; g.airFrame(1 / 30); } }, secs);
  const f = await page.evaluate(() => window.__game.frames); await until((f) => window.__game.frames > f + 2, f); await page.screenshot({ path: `${out}/${name}-${k}.png` });
}
all += await words(); expect(!(await page.$('.hud-thought[data-on]')), 'and it goes');
const s = await page.evaluate(() => { const g = window.__game, q = document.querySelector('.hud-heat'), S = g.airShow.six; return { six: g.chase.six, icon: q.querySelector('.heat-pips').getClientRects().length + q.querySelector('b').getClientRects().length, min: g.floorMph, fov: g.camera.fov, planes: S?.planes?.filter((p) => p.here).length, mph: Math.round(g.phys.vx * 2.236936) }; });
expect(s.six && s.icon === 0, `the five-level icon is gone`); expect(s.min === 225 && /225/.test(all), `the minimum on the screen is ${s.min}`); expect(!/heat (6|six)/i.test(all), 'no "Heat 6" on the screen'); expect(s.planes === 5, `${s.planes} aircraft hold over you`);
console.log(name, JSON.stringify(s)); await browser.close(); process.exit(bad ? 1 : 0);
