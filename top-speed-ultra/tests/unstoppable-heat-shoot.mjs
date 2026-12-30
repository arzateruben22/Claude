// Unstoppable Heat in the real game, seen and checked: the comic page as the drive freezes, then the jets, the planes and the wide view.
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
await until(() => document.querySelector('.comic')); await page.evaluate(() => { window.__game.comicT = 60; const c = document.querySelector('.comic'); c.style.animation = 'none'; }); await page.waitForTimeout(900);
const s0 = await page.evaluate(() => window.__game.phys.s); await page.screenshot({ path: `${out}/${name}-comic.png` });
expect((await page.evaluate(() => window.__game.phys.s)) === s0, 'the drive stands still behind the page');
await page.evaluate(() => window.__game.setPaused(true)); await page.waitForTimeout(400); expect(!(await page.$('.comic')), 'the page is away from the pause screen');
await page.evaluate(() => { window.__game.setPaused(false); }); await page.waitForTimeout(400); expect(!!(await page.$('.comic')), 'and back after it'); let all = await words();
await page.evaluate(() => { window.__game.comicT = 0.01; }); await until(() => !document.querySelector('.comic')); expect(true, 'the page goes and the game is back');
// (stepped by hand after that: a software renderer draws too few frames a second to fly in)
for (const [k, secs] of [['coming', 1.5], ['over', 7]]) {
  await page.evaluate(async (secs) => { const g = window.__game; g.paused = false; for (let i = 0; i < secs * 30; i++) { g.pur.bust = 0; g.over = false; g.pur.free = 5; g.traffic.cars.splice(0, 1e9, ...g.traffic.cars.filter((c) => c.cop)); g.fastForward(1 / 30 - 1e-6, {}, 101); g.updateCamera(1 / 30); g.car.root.position.y += 0; g.airFrame(1 / 30); } }, secs);
  const f = await page.evaluate(() => window.__game.frames); await until((f) => window.__game.frames > f + 2, f); await page.screenshot({ path: `${out}/${name}-${k}.png` });
}
all += await words();
const s = await page.evaluate(() => { const g = window.__game, q = document.querySelector('.hud-heat'), S = g.airShow.six; return { six: g.chase.six, icon: q.querySelector('.heat-pips').getClientRects().length + q.querySelector('b').getClientRects().length, min: g.floorMph, fov: g.camera.fov, planes: S?.planes?.filter((p) => p.here).length, mph: Math.round(g.phys.vx * 2.236936) }; });
expect(s.six && s.icon === 0, `the five-level icon is gone`); expect(s.min === 225 && /225/.test(all), `the minimum on the screen is ${s.min}`); expect(!/heat (6|six)/i.test(all), 'no "Heat 6" on the screen'); expect(s.planes === 5, `${s.planes} aircraft hold over you`);
console.log(name, JSON.stringify(s)); await browser.close(); process.exit(bad ? 1 : 0);
