// The standalone bar requires npx vite build --config src/onfoot/vite.sportsbar.config.ts. The game link uses npm run build.
// Vega & Vinnie's: the new loading screen, the passport off the HUD, the 1st/3rd one-tap toggle (owner, 2026-12-09;
// owner-refs/briefs/vv-loading-hud-2026-12-09.md). Phone shots at 390 x 844:
//   --part=bar   the bar's own page (dist/sportsbar/sportsbar.html, or BAR_HTML): the loading screen at a mid percent,
//                the toggle before and after a tap (with its tag), and a short night's wall audit
//   --part=game  the driving game (dist/top-speed-ultra.html, or --game=): direct landing at Vega & Vinnie's, the HUD inside with
//                no passport pill, Tonight's sheet with the Passport row, the card opened from it
// Writes tests/out/vv-loading/<shot>.png and <part>.json (OUT= another folder).
//   npx vite build --config src/onfoot/vite.sportsbar.config.ts && node tests/vv-loading-shoot.mjs --part=bar
//   npm run build && node tests/vv-loading-shoot.mjs --part=game
import { venueBrowser } from './venue-browser.mjs';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).split('=').slice(1).join('=');
const PART = arg('part', 'bar');
const BAR = process.env.BAR_HTML ? path.resolve(process.env.BAR_HTML) : path.join(ROOT, 'dist', 'sportsbar', 'sportsbar.html');
if (PART === 'bar' && !existsSync(BAR)) throw Error('The standalone bar requires npx vite build --config src/onfoot/vite.sportsbar.config.ts. Missing ' + BAR);
const OUT = process.env.OUT ? path.resolve(process.env.OUT) : path.join(ROOT, 'tests', 'out', 'vv-loading');
mkdirSync(OUT, { recursive: true });
const browser = await venueBrowser();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const page = await ctx.newPage(); page.setDefaultTimeout(1800000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
const shot = async (name) => { const p = path.join(OUT, name); await page.screenshot({ path: p }); return p; };
const out = { part: PART, shots: [] };

if (PART === 'bar') {
  await page.goto(pathToFileURL(BAR).href + '?quality=low&day=Sat&hour=21&hint=0');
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
  // Only a direct link owns a title. The hidden walk build must never show
  // its own loading card between the title and the first walking frame.
  const url = pathToFileURL(GAME);
  url.searchParams.set('venue', 'stoppage');
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => {
    if (window.__onfootError || window.__game?.venue()?.phase === 'foot') throw Error('Missed the direct landing title');
    return parseInt(document.querySelector('[data-vv-pct]')?.textContent ?? '', 10) >= 40;
  });
  out.shots.push(await shot('game-loading-390x844.png'));
  await page.waitForFunction(() => {
    if (window.__onfootError) throw Error(window.__onfootError);
    return window.__game?.venue()?.phase === 'foot' && window.__onfoot?.ready && document.querySelector('[data-passport]');
  });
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
