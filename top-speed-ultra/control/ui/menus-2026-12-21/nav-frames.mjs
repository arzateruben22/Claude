// Frames of the garage and wardrobe navigation at 390 × 844 (menus pass, 2026-12-21: "make sure the wardrobe navigation
// and car navigation etc is easy to find looks great"): home, the car list, Paint & Wheels, the Ultra collection while its
// camera move plays and after it ends, the character screen, the Wardrobe and one Wardrobe tab.
// Run from top-speed-ultra after npm run build: node control/ui/menus-2026-12-21/nav-frames.mjs before|after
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
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await ctx.addInitScript(() => { if (!localStorage.getItem('tsu.settings')) localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'standard', v: 6, adaptive: false, qualityChosen: true, density: 'moderate', time: 'day', weather: 'clear' })); });
const p = await ctx.newPage();
p.setDefaultTimeout(240000);
const errors = [];
p.on('pageerror', (e) => errors.push(String(e)));
const wide = () => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
// every visible button's height under 44 px and every clipped label (text wider than its box)
const audit = () => p.evaluate(() => {
  const vis = (b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && getComputedStyle(b).visibility !== 'hidden'; };
  const bs = [...document.querySelectorAll('.overlay.menu button')].filter(vis);
  const small = bs.filter((b) => b.getBoundingClientRect().height < 43.5 || b.getBoundingClientRect().width < 43.5).map((b) => (b.getAttribute('aria-label') || b.textContent).trim().slice(0, 24) + ' ' + Math.round(b.getBoundingClientRect().width) + 'x' + Math.round(b.getBoundingClientRect().height));
  const clipped = bs.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent.trim().slice(0, 24));
  return { small, clipped };
});
const shot = async (name, wait = 900) => { await p.waitForTimeout(wait); await p.screenshot({ path: path.join(OUT, `${SET}-${name}.png`) }); const a = await audit(); lines.push(`${SET}-${name}.png wide=${await wide()} under44=${JSON.stringify(a.small)} clipped=${JSON.stringify(a.clipped)} under12=${JSON.stringify(await p.evaluate(() => (() => { const out = new Set(); const root = document.querySelector('.overlay.menu') || document.body;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) { const t = n.textContent.trim(); if (!t) continue; const e = n.parentElement; const cs = getComputedStyle(e);
    if (parseFloat(cs.fontSize) >= 12 || cs.visibility === 'hidden') continue; const r = e.getBoundingClientRect(); if (r.width <= 2 || r.height <= 2 || r.bottom < 0 || r.top > innerHeight) continue;
    if (e.closest('[aria-hidden="true"] svg')) continue; out.add(cs.fontSize + ' ' + t.slice(0, 22) + ' {' + e.tagName.toLowerCase() + '.' + String(e.className).trim().replace(/\s+/g, '.') + ' < ' + e.parentElement.tagName.toLowerCase() + '.' + String(e.parentElement.className).trim().replace(/\s+/g, '.') + '}'); }
  return [...out].slice(0, 12); })()))}`); };
try {
  await p.goto(GAME);
  await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 300000 });
  await shot('nav-home-390x844');
  await p.locator('.mp-tabs button').filter({ hasText: 'Garage' }).click();
  await p.waitForSelector('.panel.garage');
  await shot('nav-garage-cars-390x844');
  await p.locator('.seg[aria-label=Garage]').getByRole('button', { name: 'Paint & Wheels', exact: true }).click();
  await shot('nav-paint-wheels-390x844');
  await p.locator('.oc-studio-go').click();
  await p.waitForSelector('.oc-studio canvas');
  // the after set's "Skip animation" shows only while the 1.7 s move plays: shoot as soon as it is there
  if (SET === 'before') await p.waitForFunction(() => window.__game.revealState?.compiled, null, { timeout: 240000 });
  else await p.waitForSelector('.oc-skip', { timeout: 240000 });
  lines.push('move playing at shot: ' + await p.evaluate(() => window.__game.revealState?.playing) + ', skip control shown: ' + await p.evaluate(() => [...document.querySelectorAll('.oc-studio button')].some((b) => /Skip/.test(b.textContent))));
  await shot('nav-ultra-collection-moving-390x844', 0);
  await p.waitForFunction(() => window.__game.revealState && !window.__game.revealState.playing, null, { timeout: 240000 });
  await shot('nav-ultra-collection-still-390x844');
  lines.push('after the move, skip control shown: ' + await p.evaluate(() => [...document.querySelectorAll('.oc-studio button')].some((b) => /Skip/.test(b.textContent))));
  await p.locator('.oc-studio-bar button').first().click();
  await p.locator('.mp-tabs button').first().click();
  await p.waitForSelector('.overlay.menu[data-panel="home"]');
  await p.locator('.mp-who').click();
  await p.waitForSelector('#wardrobe-open');
  await shot('nav-character-390x844');
  await p.locator('#wardrobe-open').click();
  await p.waitForSelector('.wr-tabs');
  await shot('nav-wardrobe-390x844');
  await p.locator('.wr-tabs button').nth(1).click();
  await shot('nav-wardrobe-tab-390x844');
  lines.push('page errors: ' + errors.length);
} finally { await browser.close(); }
console.log(lines.join('\n'));
