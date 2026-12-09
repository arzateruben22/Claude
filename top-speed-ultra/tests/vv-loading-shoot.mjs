// Vega & Vinnie's: the new loading screen, the passport off the HUD, the 1st/3rd one-tap toggle (owner, 2026-12-09;
// owner-refs/briefs/vv-loading-hud-2026-12-09.md). Phone shots at 390 x 844:
//   --part=bar   the bar's own page (dist/sportsbar/sportsbar.html, or BAR_HTML): the loading screen at a mid percent,
//                the toggle before and after a tap (with its tag), and a short night's wall audit
//   --part=game  the driving game (dist/top-speed-ultra.html, or --game=): Get out at Vega & Vinnie's, the HUD inside with
//                no passport pill, Tonight's sheet with the Passport row, the card opened from it
// Writes tests/out/vv-loading/<shot>.png and <part>.json (OUT= another folder).
//   npx vite build --config src/onfoot/vite.sportsbar.config.ts && node tests/vv-loading-shoot.mjs --part=bar
//   npm run build && node tests/vv-loading-shoot.mjs --part=game
import { chromium } from 'playwright';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).split('=').slice(1).join('=');
const PART = arg('part', 'bar');
const OUT = process.env.OUT ? path.resolve(process.env.OUT) : path.join(ROOT, 'tests', 'out', 'vv-loading');
mkdirSync(OUT, { recursive: true });
const EXE = ['/opt/pw-browsers/chromium-1194/chrome-linux/chrome', '/opt/pw-browsers/chromium'].find((p) => existsSync(p));
const browser = await chromium.launch({ executablePath: EXE, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const page = await ctx.newPage(); page.setDefaultTimeout(1800000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
const shot = async (name) => { const p = path.join(OUT, name); await page.screenshot({ path: p }); return p; };
const out = { part: PART, shots: [] };

if (PART === 'bar') {
  const PAGE = process.env.BAR_HTML ? path.resolve(process.env.BAR_HTML) : path.join(ROOT, 'dist', 'sportsbar', 'sportsbar.html');
  await page.goto(pathToFileURL(PAGE).href + '?quality=low&day=Sat&hour=21&hint=0');
  // the loading screen at a mid percent (the real build's steps move the bar)
  await page.waitForFunction(() => { const t = document.getElementById('pct')?.textContent ?? ''; return parseInt(t, 10) >= 40 || window.__onfoot?.ready; }, null, { polling: 50 });
  out.loading = await page.evaluate(() => { const L = document.getElementById('loading'); if (!L) return null; const art = L.querySelector('.vvl-art'), fill = L.querySelector('#bar i'); return { pct: document.getElementById('pct').textContent, status: document.getElementById('status').textContent, fill: fill.style.width, art: getComputedStyle(art).backgroundImage.slice(0, 30), mark: !!L.querySelector('.vvl-mark svg'), h1: L.querySelector('h1').textContent, where: L.querySelector('.vvl-where').textContent }; });
  out.shots.push(await shot('loading-390x844.png'));
  await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { polling: 500 });
  await page.waitForFunction(() => !document.getElementById('loading'), null, { polling: 200 });
  // the toggle: first person, then one tap (on the lit half) and the tag
  await page.evaluate(() => { window.__onfoot.pose('tv-east'); window.__onfoot.view('first'); });
  await page.waitForTimeout(1500);
  const st = () => page.evaluate(() => { const g = document.getElementById('viewBtn'), t = document.getElementById('viewTag'); return { view: window.__onfoot.settings().view, lit: [...g.querySelectorAll('[data-pv]')].filter((b) => b.dataset.on === 'true').map((b) => b.textContent).join(), tag: t.classList.contains('on') ? t.textContent : '', label: g.getAttribute('aria-label') }; });
  out.before = await st();
  out.shots.push(await shot('toggle-before-1st-390x844.png'));
  // (a SwiftShader frame here takes longer than the tag's 1.4 s, so the screenshot's own frame came after it had gone:
  // for the shots only, the tag's 1.4 s hide timer is not started; the checks in tests/sportsbar.mjs read it live)
  await page.evaluate(() => { const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => (ms === 1400 ? 0 : st(f, ms, ...a)); });
  await page.tap('#viewBtn [data-pv="first"]');
  await page.waitForTimeout(600);
  out.after = await st();
  out.shots.push(await shot('toggle-after-3rd-390x844.png'));
  await page.tap('#viewBtn');
  await page.waitForTimeout(600);
  out.back = await st();
  out.shots.push(await shot('toggle-back-1st-390x844.png'));
  // the wall audit over a short night (the sportsbar suite's walks group runs the full one)
  await page.evaluate(() => window.__onfoot.resetAudits());
  out.walls = await page.evaluate(() => { window.__onfoot.fastForward(120); return window.__onfoot.wallReport(); });
} else {
  const GAME = arg('game', path.join(ROOT, 'dist', 'top-speed-ultra.html'));
  await ctx.addInitScript((s) => { localStorage.setItem('tsu.settings', JSON.stringify(s)); }, { quality: 'low', style: 'standard', v: 6, adaptive: false, density: 'moderate', time: 'night', weather: 'clear', hudStyle: 'modern' });
  await page.goto(pathToFileURL(GAME).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { polling: 500 });
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { polling: 500 });
  await page.evaluate(() => window.__game.skipIntro?.());
  await page.evaluate(() => { const g = window.__game; if (!g.progress.hasAccess('stoppage')) g.progress.s.access.push('stoppage'); g.placeCar(g.net.paths[124], 200, 0, 0); window.__arr = g.arriveVenue(); });
  await page.waitForSelector('.venue-park .getout', { timeout: 300000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { window.__go = window.__game.getOut(); });
  // the venue's loading screen as the game shows it
  await page.waitForFunction(() => { const t = document.getElementById('pct')?.textContent ?? ''; return parseInt(t, 10) >= 40 || window.__onfoot?.ready; }, null, { polling: 50 });
  out.shots.push(await shot('game-loading-390x844.png'));
  await page.waitForFunction(() => window.__onfoot?.ready && document.querySelector('[data-passport]'), null, { polling: 500 });
  await page.waitForTimeout(4000);
  const hud = () => page.evaluate(() => { const vis = (e) => { if (!e) return false; const b = e.getBoundingClientRect(), cs = getComputedStyle(e); return b.width > 0 && cs.display !== 'none' && cs.visibility !== 'hidden'; }; return { pill: vis(document.querySelector('[data-passport-pill]')), row: vis(document.querySelector('[data-passport-row]')), rowText: document.querySelector('[data-passport-row]')?.textContent ?? null, panel: vis(document.querySelector('[data-passport-panel]')), text: document.getElementById('onfoot-host').innerText.includes('Passport ·') }; });
  out.arrive = await hud();
  out.shots.push(await shot('game-hud-arrive-no-passport-390x844.png'));
  // inside, by the south window onto the patio (where the owner's shot was), first person
  await page.evaluate(() => { window.__onfoot.pose('tv-east'); window.__onfoot.view('first'); });
  await page.waitForTimeout(3000);
  out.inside = await hud();
  out.shots.push(await shot('game-hud-inside-no-passport-390x844.png'));
  await page.tap('#onfoot-host #tonight'); await page.waitForTimeout(800);
  out.tonight = await hud();
  out.shots.push(await shot('game-tonight-passport-row-390x844.png'));
  await page.tap('[data-passport-row]'); await page.waitForTimeout(800);
  out.card = await hud();
  out.shots.push(await shot('game-passport-card-390x844.png'));
  await page.evaluate(() => document.querySelector('[data-passport-close]')?.click()); await page.waitForTimeout(400);
  out.closed = await hud();
}
out.errors = errors;
writeFileSync(path.join(OUT, `${PART}.json`), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await browser.close().catch(() => {});
process.exit(0);
