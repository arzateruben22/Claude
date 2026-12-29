// A clip of the running clock: half a day at the wheel on the freeway, a get-out at dusk, then half a day at the venue on foot.
//   node control/fast-day-night-2026-12-28/clip.mjs <game.html> <frames dir> [low|ultra]   (then ffmpeg -framerate 10 -i %04d.jpg)
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const [file, out, q = 'low'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); page.setDefaultTimeout(400000);
await page.addInitScript((q) => {
  localStorage.setItem('tsu.settings', JSON.stringify({ v: 10, quality: q, style: q === 'low' ? 'retro' : 'standard', adaptive: false, qualityChosen: true, owner: true, start: 'I-405 North', density: 'light', time: 'live', weather: 'clear', character: 'chad' }));
  localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-12-22', rounds: [] }));
}, q);
await page.goto(pathToFileURL(resolve(file)).href); await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
await page.evaluate(() => document.querySelector('.mp-home .btn.go').click());
await page.waitForFunction(() => { const g = window.__game; return !g.inAttract && !g.starting && g.phys && !document.querySelector('.loading-screen'); });
let n = 0; const take = async (count, skip) => { for (let i = 0; i < count; i++) { await page.evaluate(async (s) => { window.__game.clock.skip(s); for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame); }, skip); await page.screenshot({ path: `${out}/${String(n++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 85 }); } };
await page.evaluate(() => { const g = window.__game; g.autoDrive = true; g.clock.speed(0); g.clock.set(18.6); });
await take(300, 4.8);
await page.evaluate(() => { const g = window.__game; g.autoDrive = false; void g.jumpToVenue('lot57'); });
await page.waitForFunction(() => window.__game.venueState?.phase === 'foot' && window.__onfoot?.ready); await page.evaluate(async () => { const g = window.__game; g.clock.speed(0); g.clock.set(18.6); for (let i = 0; i < 20; i++) await new Promise(requestAnimationFrame); });
await take(300, 4.8); console.log('frames', n); await browser.close();
