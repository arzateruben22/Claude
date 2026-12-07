// Pursuit's intro: frames from each shot at chosen moments of its clock (Game.introHold), for the strips in
// control/pursuit-intro-2026-12-07/. The run is started the way a player starts it (the menu's Start run).
//   GAME_HTML=<build> node tests/pursuit-intro-shoot.mjs <out dir> [retro|ultra] [390x844|844x390] [cam] [reduced]
// Writes <out>/<preset>-<size>[-cam][-still]-<t>.jpg; tests/pursuit-intro-strips.py lays them out.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const GAME = path.resolve(process.env.GAME_HTML ?? 'dist/top-speed-ultra.html');
const [out = 'tests/out/intro', preset = 'retro', size = '390x844', cam = 'cockpit', reduced = ''] = process.argv.slice(2);
const [w, h] = size.split('x').map(Number);
const TIMES = reduced ? [0.2, 1.0] : [-0.2, 0.3, 0.75, 1.15, 1.25, 1.6, 1.95, 2.3, 2.65, 2.93];
mkdirSync(out, { recursive: true });
const settings = { ...(preset === 'ultra' ? { quality: 'ultra', style: 'standard', qualityChosen: true } : { quality: 'low', style: 'retro' }),
  v: 6, adaptive: false, density: 'moderate', time: process.env.INTRO_TIME ?? 'day', weather: 'clear', tile: 'medium', graphicsCheck: 'done' };

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, reducedMotion: reduced ? 'reduce' : 'no-preference' });
await ctx.addInitScript((s) => { localStorage.setItem('tsu.settings', JSON.stringify(s)); }, settings);
const page = await ctx.newPage();
page.setDefaultTimeout(900000);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(pathToFileURL(GAME).href);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.loading-screen'), null, { timeout: 900000 });
await page.evaluate(([cam, t0]) => { const g = window.__game; g.cam = cam; g.introHold(t0); }, [cam, TIMES[0]]);
await page.locator('.btn.primary.go').click();
await page.waitForFunction(() => window.__game.introState && !document.querySelector('.loading-screen'), null, { timeout: 900000 });
const tag = `${preset}-${size}${cam === 'cockpit' ? '' : '-' + cam}${reduced ? '-still' : ''}`;
const log = [];
for (const t of TIMES) {
  await page.evaluate((t) => window.__game.introHold(t), t);
  const f0 = await page.evaluate(() => window.__game.frames);
  await page.waitForFunction((f0) => window.__game.frames >= f0 + 3, f0, { timeout: 900000, polling: 200 });
  const st = await page.evaluate(() => ({ ...window.__game.introState, ui: document.querySelector('.app')?.dataset.intro ?? '', hud: getComputedStyle(document.querySelector('.hud')).opacity }));
  log.push({ t, ...st });
  await page.screenshot({ path: path.join(out, `${tag}-${t.toFixed(2)}.jpg`), type: 'jpeg', quality: 82 });
  console.log(tag, t, JSON.stringify(st));
}
// control: the driving view a moment after the intro's end
await page.evaluate(() => { const g = window.__game; g.introHold(null); });
await page.waitForFunction(() => !window.__game.introState, null, { timeout: 900000 });
await page.evaluate(() => window.__game.setPaused(true));
await page.evaluate(() => window.__game.setPaused(false));
const f1 = await page.evaluate(() => window.__game.frames);
await page.waitForFunction((f) => window.__game.frames >= f + 2, f1, { timeout: 900000, polling: 200 });
await page.screenshot({ path: path.join(out, `${tag}-control.jpg`), type: 'jpeg', quality: 82 });
log.push({ control: await page.evaluate(() => window.__game.introLog) });
writeFileSync(path.join(out, `${tag}.json`), JSON.stringify({ log, errors }, null, 1));
console.log(tag, 'done', JSON.stringify(log.at(-1)), 'errors', errors.length, errors.slice(0, 3));
await browser.close();
