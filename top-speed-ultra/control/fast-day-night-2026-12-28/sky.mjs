// The owner's eight hours (owner-refs/images/chatgpt-launch-2026-12-28/14-sky) from the driver's seat on the freeway.
//   node control/fast-day-night-2026-12-28/sky.mjs <game.html> <out dir> [low|high|ultra] [I-405 North]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const [file, out, q = 'low', road = 'I-405 North'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); page.setDefaultTimeout(400000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.addInitScript(([q, road]) => {
  localStorage.setItem('tsu.settings', JSON.stringify({ v: 10, quality: q, style: q === 'low' ? 'retro' : 'standard', adaptive: false, qualityChosen: true, owner: true, start: road, density: 'light', time: 'live', weather: 'clear', character: 'chad' }));
  localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-12-22', rounds: [] }));
}, [q, road]);
await page.goto(pathToFileURL(resolve(file)).href); await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
await page.evaluate(() => document.querySelector('.mp-home .btn.go').click());
await page.waitForFunction(() => { const g = window.__game; return !g.inAttract && !g.starting && g.phys && !document.querySelector('.loading-screen'); });
const n = await page.evaluate(() => window.__game.renderer.info.programs.length);
for (const [i, [name, h]] of [['early-morning', 6.7], ['midday', 12.5], ['late-afternoon', 18.4], ['golden-hour', 19.4], ['sunset', 19.9], ['dusk', 20.35], ['deep-night', 1], ['first-light', 5.65]].entries()) {
  await page.evaluate(async (h) => { const g = window.__game; g.clock.speed(0); g.clock.set(h); for (let i = 0; i < 20; i++) await new Promise(requestAnimationFrame); if (g.env.film) g.env.flushEnv(); for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame); }, h);
  await page.screenshot({ path: `${out}/${q}-${i + 1}-${name}.jpg`, type: 'jpeg', quality: 88 });
}
console.log(q, 'programs', n, await page.evaluate(() => window.__game.renderer.info.programs.length), 'errors', JSON.stringify(errors.slice(0, 4))); await browser.close();
