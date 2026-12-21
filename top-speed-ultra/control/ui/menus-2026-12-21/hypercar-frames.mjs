// Frames of the OC Hypercar's Founders' Road progress (menus pass, 2026-12-21): the home page at 390 × 844 and
// 1280 × 720, and the compact garage card at 390 × 844, at 87 / 400 mi and a 3:10 chase (the economy group's numbers).
// Run from top-speed-ultra after npm run build: node control/ui/menus-2026-12-21/hypercar-frames.mjs before|after
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const SET = process.argv[2] || 'after';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
const OUT = path.join(ROOT, 'control/ui/menus-2026-12-21');
const GAME = pathToFileURL(path.join(ROOT, 'dist/top-speed-ultra.html')).href;
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const lines = [];
async function open(viewport, phone) {
  const ctx = await browser.newContext(phone ? { viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { if (!localStorage.getItem('tsu.settings')) localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'standard', v: 6, adaptive: false, qualityChosen: true, density: 'moderate', time: 'day', weather: 'clear' })); });
  const p = await ctx.newPage();
  p.setDefaultTimeout(240000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto(GAME);
  await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 300000 });
  await p.evaluate(() => { const g = window.__game; g.progress.s.miles = 87; g.progress.s.hyper.chase = 190; g.progress.s.announced = ['rossini-gt', 'rossini-brio']; g.profile.setEarnedCars(g.progress.earnedCars()); });
  await p.waitForFunction(() => /87 \/ 400 mi/.test(document.querySelector('[data-pg="hypercar-text"]')?.textContent ?? ''));
  await p.addStyleTag({ content: '.pg-bar i, .pg-bar { transition: none !important; }' });
  return { ctx, p, errors };
}
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
const box = (p, sel) => p.evaluate((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? `${Math.round(r.width)}x${Math.round(r.height)}` : 'none'; }, sel);
const shot = async (p, name, sel) => { await p.waitForTimeout(800); await p.screenshot({ path: path.join(OUT, `${SET}-${name}.png`) }); lines.push(`${SET}-${name}.png wide=${await wide(p)} card=${await box(p, sel)}`); };
try {
  const m = await open({ width: 390, height: 844 }, true);
  await m.p.evaluate(() => document.querySelector('[data-pg="hypercar"]')?.scrollIntoView({ block: 'center' }));
  await shot(m.p, 'home-hypercar-390x844', '[data-pg="hypercar"]');
  await m.p.locator('.mp-carline').click();
  await m.p.waitForSelector('.gcell[data-car="oc-hyper"]');
  await m.p.locator('.gcell[data-car="oc-hyper"]').click();
  await m.p.waitForSelector('.gcell.centred[data-car="oc-hyper"]');
  await m.p.evaluate(() => document.querySelector('.gcell[data-car="oc-hyper"] [data-pg="hypercar"]')?.scrollIntoView({ block: 'center' }));
  await shot(m.p, 'garage-hypercar-390x844', '.gcell[data-car="oc-hyper"] [data-pg="hypercar"]');
  lines.push('390 page errors: ' + m.errors.length);
  await m.ctx.close();
  const d = await open({ width: 1280, height: 720 }, false);
  await shot(d.p, 'home-hypercar-1280x720', '[data-pg="hypercar"]');
  lines.push('1280 page errors: ' + d.errors.length);
  await d.ctx.close();
} finally { await browser.close(); }
console.log(lines.join('\n'));
