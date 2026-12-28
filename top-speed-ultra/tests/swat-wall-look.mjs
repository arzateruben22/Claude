// Pictures of the SWAT wall in the real game, HUD and all, the same places on the same road each time (so a build without it gives
// the picture before), and what it costs: draw calls, triangles, and that no shader is built when it comes into view.
//   node tests/swat-wall-look.mjs <game.html or url> <out dir> [--look=retro|ultra] [--time=day,night] [--size=393x739] [--dpr=1]
//     [--shots=far:chase:160,near:chase:45,seat:cockpit:40,past:chase:-14:back] [--lane=1] [--name=prefix-] [--reduced] [--end]
// a shot is name:camera:metres before its front (negative: past it)[:back (looking back)|lane (the car in the lane it shuts)].
// --end: drives into it, and takes the crash and the card at the end; then the menu and a Free Drive, where nothing of it may be left on the screen
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const [file, out] = process.argv.slice(2), opt = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const look = opt('look', 'retro'), times = opt('time', 'day').split(','), [w, h] = opt('size', '393x739').split('x').map(Number), name = opt('name', '');
const shots = opt('shots', 'far:chase:160,near:chase:45,seat:cockpit:40,past:chase:-16:back').split(',').filter(Boolean).map((s) => { const [n, cam, m, how = ''] = s.split(':'); return { n, cam, m: +m, how }; });
mkdirSync(out, { recursive: true });
let known = null;      // (the programs of the first shot)
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], executablePath: '/opt/pw-browsers/chromium' });
const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: +opt('dpr', 1), reducedMotion: process.argv.includes('--reduced') ? 'reduce' : 'no-preference' });
await ctx.addInitScript((s) => { localStorage.setItem('tsu.settings', JSON.stringify(s)); }, { quality: look === 'ultra' ? 'ultra' : 'low', style: look === 'retro' ? 'retro' : 'standard', v: 6, adaptive: false, qualityChosen: true, time: times[0], weather: 'clear', music: 0, volume: 0 });
const page = await ctx.newPage(); page.setDefaultTimeout(600000);
let bad = 0; page.on('pageerror', (e) => { bad++; console.log('PAGE ERROR', String(e)); }); page.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) { bad++; console.log('CONSOLE', m.text().slice(0, 1600)); } });
await page.goto(/^https?:/.test(file) ? file : pathToFileURL(path.resolve(file)).href);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'));
await page.locator('.mode-cell.pursuit > [role="radio"]').click();
await page.getByRole('button', { name: /^Start (run|pursuit)$/ }).click();
await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { polling: 300 });
await page.evaluate(([lane, S]) => {
  const g = window.__game; g.skipIntro?.(); cancelAnimationFrame(g.raf); const raf = window.requestAnimationFrame; window.requestAnimationFrame = (f) => (f === g.frame ? 0 : raf(f));
  window.__end = g.endRun; g.endRun = () => { g.over = false; };
  const draw = g.draw, X = g.chase, p = g.net.mains.find((m) => m.label === 'CA-91 East'); let now = performance.now();
  window.__one = (real) => { g.draw = real ? draw : () => {}; now += 1000 / 30; g.last = now - 1000 / 30; g.frame(now); };
  let s = S; if (X.wall && X.wall.fit(p, s, g.net)) throw new Error('no wall may stand there: ' + X.wall.fit(p, s, g.net));
  // the chase at Heat 5 with nothing in it but the police behind, the car held in its lane at 175 mph from 6 s before the spot: it is
  // called as in a run, and its radio line has been and gone
  window.__at = (cam, m, how) => {
    const L = how === 'lane' ? 0 : lane, v = 78, t = 6; for (const k of Object.keys(X.rules)) X.rules[k] = false; g.input.held.delete('back');
    g.setCam(cam); g.camBlend = 1; g.placeCar(p, s - m - v * t, L, v); X.reset({ seed: 3, heat: 5, top: X.top, mass: 1480 }); g.pur.heat = 5; g.pur.t = 60; if (X.wall) { const w = X.wall.put(X.wall.list[0], p, s, 0, m + v * t); w.seen = true; }
    g.traffic.reseed?.(5); g.traffic.walls = X.wall?.list ?? []; g.traffic.fill(g.view()); for (const c of g.traffic.cars) if (c.path === p && c.lane === L && Math.abs(c.s - s) < 260) { c.lane = c.from = c.to = p.lanes - 1; c.d = c.pd = p.laneCenter(c.lane); }
    for (let k = 0; k < t * 30; k++) { g.pur.bust = 0; X.bar.lost = 0; g.pickups.list.length = 0; if (how === 'back') g.input.held.add('back'); g.phys.placeAt(p, g.phys.s, p.laneCenter(L), v); g.input.c.steer = 0; window.__one(k > t * 30 - 5 || k < 2); }
    g.hudT = 0; window.__one(true); const i = g.renderer.info; return { left: Math.round(s - g.phys.s), mph: Math.round(g.phys.vx * 2.237), calls: g.perfCalls, tris: g.perfTris, programs: i.programs.length, keys: i.programs.map((q) => `${q.name} ${q.cacheKey}`), show: g.chaseMarks.ground.stats };
  };
}, [+opt('lane', 1), +opt('s', 13750)]);
for (const time of times) { await page.evaluate((time) => { const g = window.__game; g.updateSettings({ ...g.settings, time }); for (let i = 0; i < 40; i++) window.__one(i > 36); }, time);
for (const s of shots) {
  const t0 = Date.now(), c = await page.evaluate(async ([cam, m, how]) => { const r = window.__at(cam, m, how); await new Promise((k) => setTimeout(k, 150)); return r; }, [s.cam, s.m, s.how]);
  await page.screenshot({ path: `${out}/${name}${time}-${s.n}.jpg`, type: 'jpeg', quality: 88 }); if (known) for (const k of c.keys) if (!known.has(k)) console.log('  a new program:', k.split(' ')[0], k.replace(/\s+/g, ' ').slice(-160)); known = new Set([...(known ?? []), ...c.keys]);
  console.log(`${name}${time}-${s.n}: ${c.left} m, ${c.mph} mph, ${c.calls} calls, ${c.tris} triangles, ${c.programs} programs, the show ${JSON.stringify(c.show)}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
} }
if (process.argv.includes('--end')) {
  const r = await page.evaluate(async () => { const g = window.__game; g.endRun = window.__end; g.over = false; const card = g.ev.over; g.ev.over = (r) => { window.__card = () => card(r); };      // (1.2 s after it on a phone; here the pictures come first)
     const p = window.__at('chase', 60, 'lane'); for (let i = 0; i < 40 && !g.over; i++) window.__one(i % 2 === 0); for (let i = 0; i < 3; i++) window.__one(true); delete p.keys; return { over: g.over, v: g.phys.vx, p }; });
  await page.screenshot({ path: `${out}/${name}hit.jpg`, type: 'jpeg', quality: 88 });
  await page.evaluate(async () => { for (let i = 0; i < 60; i++) { window.__one(i % 10 === 0); if (i % 10 === 0) await new Promise((k) => setTimeout(k, 60)); } });
  await page.waitForFunction(() => window.__card, null, { polling: 100 }); await page.evaluate(() => window.__card()); await page.waitForTimeout(1500); await page.screenshot({ path: `${out}/${name}end.jpg`, type: 'jpeg', quality: 88 });
  console.log('end', JSON.stringify(r), (await page.locator('h2').allTextContents()).join(' | '));
  // (its tab is up as the run ends; the next drive has no police)
  const up = await page.evaluate(() => !document.querySelector('.hud-swat').hidden);
  await page.evaluate(() => { let t = performance.now(); setInterval(() => { t += 50; window.__game.last = t - 50; window.__one(false); }, 60); });      // (the page's own frames are held: these keep the menu going)
  await page.locator('.result').getByRole('button', { name: 'Main menu' }).click(); await page.waitForFunction(() => document.querySelector('.overlay.menu') && window.__game.inAttract, null, { polling: 300 });
  await page.getByRole('radio', { name: /Free Drive/ }).click(); await page.getByRole('button', { name: /^Start/ }).first().click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { polling: 300 }); await page.waitForTimeout(2500);
  const left = await page.evaluate(() => { const e = document.querySelector('.hud-swat'); return !!e && !e.hidden && getComputedStyle(e).display !== 'none'; });
  if (left || !up) bad++; console.log(`${left || !up ? 'FAIL' : 'PASS'} the SWAT tab: ${up ? 'up' : 'NOT up'} as the run ends, ${left ? 'STILL THERE' : 'gone'} in the next Free Drive`);
  await page.screenshot({ path: `${out}/${name}free.jpg`, type: 'jpeg', quality: 80 });
}
await browser.close(); process.exit(bad ? 1 : 0);
