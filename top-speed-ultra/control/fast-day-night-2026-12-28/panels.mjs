// The Paused panels at 390 x 844: Diamond Boulevard's, Vega & Vinnie's settings, the drive's Settings, the credits.
//   node control/fast-day-night-2026-12-28/panels.mjs <game.html> <out-prefix, e.g. panel/after>
import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const [file, out] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const url = pathToFileURL(resolve(file)).href, errors = [];
const open = async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  page.setDefaultTimeout(240000); page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: 'low', style: 'retro', adaptive: false, qualityChosen: true, owner: true, start: 'Anaheim: Harbor Blvd', density: 'light', time: 'day', weather: 'clear' }));
    localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-12-22', rounds: [] }));
  });
  await page.goto(url); await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu')); return page;
};
const shot = async (p, n) => { await p.waitForTimeout(700); await p.screenshot({ path: `${out}-${n}.jpg`, type: 'jpeg', quality: 80 }); console.log(n); };
{ const p = await open();
  await p.locator('.nx-t [data-tab="more"]').click(); await p.waitForSelector('.mp-more'); await shot(p, 'more');
  await p.locator('[data-row="settings"] button').click(); await p.waitForSelector('#set-graphics'); await shot(p, 'settings');
  await p.locator('.s-pick select').selectOption('credits'); await p.waitForSelector('#set-credits'); await shot(p, 'credits'); await p.close(); }
for (const v of ['lot57', 'stoppage']) { const p = await open();
  await p.evaluate((id) => void window.__game.jumpToVenue(id), v);
  await p.waitForFunction(() => window.__game.venueState?.phase === 'foot' && window.__onfoot?.ready); await p.waitForTimeout(3000);
  await p.evaluate(() => document.querySelector('#onfoot-host #menu').click()); await shot(p, v);
  if (v === 'stoppage') { await p.evaluate(() => document.querySelector('#onfoot-host [data-open="cam"]').click()); await shot(p, v + '-graphics'); }
  console.log(v, JSON.stringify(await p.evaluate(() => ({ q: [...document.querySelectorAll('#onfoot-host #segQ button')].map((b) => [b.textContent, b.getAttribute('aria-pressed')]), scrolls: (() => { const e = document.querySelector('#onfoot-host #pause .panel'); return e && [e.scrollHeight, e.clientHeight]; })() }))));
  await p.close(); }
console.log('page errors', JSON.stringify(errors)); await browser.close();
