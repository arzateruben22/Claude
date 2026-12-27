// node tests/cops-robbers-frames.mjs [dist/top-speed-ultra.html] [--size=390x844] [--time=day] [--only=menu,seat] [--style=standard]
// Cops & Robbers' proof frames in first person at deviceScaleFactor 2: the menu, the seat with the mitt up, a ball in the
// air, a splash landing, the bag loose, the swap, splashed yourself, the last 15 s and the result card. By default at
// 390 x 844 and 844 x 390, by day and by night. Writes control/ui/cops-robbers-2026-12-21/pov/ and prints the HUD's boxes
// against everything already on screen (any overlap is listed). One browser, one page at a time.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const flag = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const GAME = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? path.join(ROOT, 'dist', 'top-speed-ultra.html'));
const OUT = path.join(ROOT, 'control', 'ui', 'cops-robbers-2026-12-21', 'pov');
mkdirSync(OUT, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const only = flag('only', '').split(',').filter(Boolean), STYLE = flag('style', 'standard');

// the round's HUD, button and result card against the speed, map, pedals and buttons already on screen
const boxes = () => {
  const R = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
  const shown = (e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const mine = [...document.querySelectorAll('.tag-pill, .tag-row, .tag-line-ws, .tag-splash, .tag-result')].filter(shown);
  const theirs = [...document.querySelectorAll('.corner, .hud-speed, .hud-top button, .pedal, .hud-plate, .hud-street, .tbar button, .tbtn, .hud-pause, .hud-view, .hud-bests, .notice:not(.notice-live), .tag-pill, .tag-row, .tag-line-ws, .tag-splash')].filter(shown);
  const hits = new Set();
  for (const m of mine) for (const o of theirs) {
    if (m === o || m.contains(o) || o.contains(m)) continue;
    const a = R(m), b = R(o);
    if (a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1) hits.add(`${m.className} × ${o.className}`);
  }
  return { hits: [...hits], clipped: mine.filter((m) => { const a = R(m); return a.l < 0 || a.t < 0 || a.r > innerWidth || a.b > innerHeight; }).map((m) => m.className) };
};

for (const size of flag('size', '390x844,844x390').split(',')) for (const time of flag('time', 'day,night').split(',')) {
  const [w, h] = size.split('x').map(Number), tag = `${size}-${time}`;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await ctx.addInitScript((s) => localStorage.setItem('tsu.settings', JSON.stringify(s)), { quality: 'low', style: STYLE, v: 6, adaptive: false, density: 'moderate', time, weather: 'clear', qualityChosen: true });
  await ctx.addInitScript(() => { window.__copsOpen = true; });
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(900000);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(pathToFileURL(GAME).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.loadbar, .loading-screen'), null, { timeout: 900000, polling: 500 });
  const want = (name) => !only.length || only.includes(name);
  const save = async (name) => { const b = await page.evaluate(boxes); console.log(`${tag} ${name}: ${b.clipped.length ? 'CLIPPED ' + b.clipped.join(', ') + ' ' : ''}${b.hits.length ? 'overlaps ' + b.hits.join(', ') : 'clear'}`); await page.screenshot({ path: path.join(OUT, `${name}-${tag}.png`), timeout: 900000 }); };
  // one drawn frame of the game's own loop at a time, with its clock held between them: the picture is the moment staged
  const show = async (name, frames = 3, ms = 1) => { if (!want(name)) return; await page.evaluate(async ([n, ms]) => { const g = window.__game; for (let i = 0; i < n; i++) { const t = performance.now(); g.last = t - ms; g.frame(t); cancelAnimationFrame(g.raf); g.raf = 0; await new Promise(requestAnimationFrame); } g.sendHud?.(); await new Promise(requestAnimationFrame); }, [frames, ms]); await page.waitForTimeout(name === 'splashed' ? 30 : 400);
    if (name === 'splashed') console.log(`${tag} paint on the view: ${await page.evaluate(() => { const v = document.querySelector('.tag-view'); for (const a of document.getAnimations()) if (v?.contains(a.effect?.target)) { a.pause(); a.currentTime = 200; } return !!v; })}`);
    await save(name); };
  if (time === 'day' && want('menu')) { await page.locator('.tag-cell').scrollIntoViewIfNeeded(); await page.waitForTimeout(1500); await save('menu'); }
  await page.locator('.tag-cell > [role="radio"]').tap();
  await page.waitForFunction(() => !window.__game.inAttract && window.__game.tagState() && document.querySelector('.tag-hud'), null, { timeout: 900000, polling: 250 });
  await page.evaluate(() => { const g = window.__game; g.hold(true); g.camBlend = 1; const at = g.city.graph.locate(-5480, -8780, Math.PI); void at; });
  await show('seat', 30, 33);
  // the gold car 15 m ahead in the same lane, both rolling
  const stage = (m, v = 12) => page.evaluate(([m, v]) => { const g = window.__game, q = g.tag.bot.unit; g.tag.bot.hold = 1e9; g.placeCar(q.path, q.s - m, q.path.laneOf(q.d), v); }, [m, v]);
  await stage(15, 0); await page.evaluate(() => window.__game.fastForward(0.3, { throttle: 0, brake: 0 }));
  await show('reach', 8, 33);
  await page.evaluate(() => window.__game.tagEvent({ kind: 'shake', by: 0 })); await show('moment', 3); await page.evaluate(() => { window.__game.tag.moment = null; });
  await page.evaluate(() => { const g = window.__game; g.splashTap(); g.fastForward(0.17, { throttle: 0, brake: 0 }); });
  await show('ball', 3);
  await page.evaluate(() => { const g = window.__game; for (let i = 0; i < 40 && !g.tag.paint.landed[0]; i++) g.fastForward(1 / 60, { throttle: 0, brake: 0 }); });
  await show('splash', 3, 30);
  await page.evaluate(() => { const g = window.__game; const q = g.tag.bot.unit; for (let k = 0; k < 9 && !g.tag.paint.bag.on; k++) { if (k) g.placeCar(q.path, q.s - 15, q.path.laneOf(q.d), q.v); g.tag.rules.grace = 0; g.splashTap(); for (let i = 0; i < 90 && !g.tag.paint.bag.on; i++) g.fastForward(1 / 60, { throttle: 0, brake: 0 }); } g.fastForward(0.7, { throttle: 0, brake: 0 }); });
  await show('loose', 4, 20);
  await page.evaluate(() => { const g = window.__game; for (let i = 0; i < 60 && g.tag.paint.bag.on; i++) g.fastForward(0.1, { throttle: 0.4 }); g.fastForward(0.3, { throttle: 0.6 }); });
  await show('swap', 6, 33);
  await page.evaluate(() => { const g = window.__game; g.tag.bot.hold = 0; for (let i = 0; i < 400 && !g.tag.onMe; i++) g.fastForward(0.1, { throttle: 0, brake: 0 }); });
  await show('splashed', 2, 10);
  await page.evaluate(() => { const g = window.__game; g.tag.manual = 61; g.tag.rules.t = 89.95; g.fastForward(0.3, { brake: 1 }); g.sendHud(); });   // (the drive is held here, so its HUD tick is asked for)
  await page.waitForSelector('.tag-result', { timeout: 900000 });
  await show('result', 20, 33);
  console.log(`${tag} page errors: ${errors.length ? errors.slice(0, 3).join(' | ') : 'none'}`);
  await ctx.close();
}
await browser.close();
