// Frames of the Rewards sheet (all five tabs) at 390 × 844 and the Cases tab at 844 × 390, for the menus pass of
// 2026-12-21 ("Make the menus more aesthetic"). One earned case in stock, no gems, a US adult, fresh counters.
// Run from top-speed-ultra after npm run build: node control/ui/menus-2026-12-21/frames.mjs before|after
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const SET = process.argv[2] || 'after';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
const OUT = path.join(ROOT, 'control/ui/menus-2026-12-21');
const GAME = pathToFileURL(path.join(ROOT, 'dist/top-speed-ultra.html')).href;
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const POOL = { common: ['coastal_plate_frame', 'coastline_tee'], rare: ['pacific_tide_underglow', 'nightwave_bomber'], epic: ['prism_garage_lighting', 'prism_street_set', 'tempesta'], ultra: ['aurora_wrap', 'aurora_shift_set'] };
const ledger = (x) => ({ version: 1, revision: 0, clock: Date.now() - 1000, gems: 0, earned: 0, purchased: 0, styleCredits: 0, owned: [], equipped: {}, history: [], pinned: '', milestones: 0, projects: {}, cases: [], epicMisses: 0, ultraMisses: 0, tempestaMisses: 0, reveal: null, starter: false, firstPack: false, clubUntil: 0, clubRenew: false, goals: {}, seasons: {}, claims: [], retired: [], refunds: [], ...x });
const lines = [];
async function rewards(viewport) {
  const ctx = await browser.newContext({ viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { if (!localStorage.getItem('tsu.settings')) localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'standard', v: 6, adaptive: false, qualityChosen: true, density: 'moderate', time: 'day', weather: 'clear' })); });
  const p = await ctx.newPage();
  p.setDefaultTimeout(240000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto(GAME);
  await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 300000 });
  await p.evaluate((l) => { localStorage.setItem('ocu.store.age', JSON.stringify({ ok13: true, at: Date.now() })); localStorage.setItem('oc.ultra.sandbox.v1.eligibility', JSON.stringify({ age: 18, country: 'US' })); localStorage.setItem('oc.ultra.sandbox.v1', JSON.stringify(l)); window.dispatchEvent(new Event('ocu:authority')); }, ledger({ cases: [{ id: 'f/0', version: 1, cost: 0, source: 'earned', pool: POOL }] }));
  await p.getByRole('button', { name: 'More', exact: true }).click();
  await p.getByRole('button', { name: 'Store', exact: true }).click();
  await p.waitForSelector('.store-panel');
  await p.locator('.ur-enter').click();
  await p.waitForSelector('.ur nav');
  return { ctx, p, errors };
}
const tab = async (p, t) => { await p.locator('.ur nav button').filter({ hasText: t }).click(); await p.waitForTimeout(600); };
const top = (p) => p.evaluate(() => { document.querySelector('.ur-scroll').scrollTop = 0; });
const to = (p, sel, block = 'start') => p.evaluate(([s, b]) => document.querySelector(s)?.scrollIntoView({ block: b }), [sel, block]);
const wide = (p) => p.evaluate(() => [...document.querySelectorAll('.ur, .ur-scroll')].some((n) => n.scrollWidth > n.clientWidth + 1));
const shot = async (p, name) => { await p.waitForTimeout(300); await p.screenshot({ path: path.join(OUT, `${SET}-${name}.png`) }); lines.push(`${SET}-${name}.png wide=${await wide(p)} under12=${JSON.stringify(await p.evaluate(() => (() => { const out = new Set(); const root = document.querySelector('.ur') || document.querySelector('.overlay.menu') || document.body;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) { const t = n.textContent.trim(); if (!t) continue; const e = n.parentElement; const cs = getComputedStyle(e);
    if (parseFloat(cs.fontSize) >= 12 || cs.visibility === 'hidden') continue; const r = e.getBoundingClientRect(); if (r.width <= 2 || r.height <= 2 || r.bottom < 0 || r.top > innerHeight) continue;
    if (e.closest('[aria-hidden="true"] svg')) continue; out.add(cs.fontSize + ' ' + t.slice(0, 22)); }
  return [...out].slice(0, 12); })()))}`); };
try {
  const m = await rewards({ width: 390, height: 844 });
  const p = m.p;
  await tab(p, 'Tonight'); await top(p); await shot(p, 'tonight-390x844');
  await tab(p, 'Projects'); await top(p); await shot(p, 'projects-390x844');
  await tab(p, 'Cases'); await top(p); await shot(p, 'cases-top-390x844');
  await to(p, '.ur-tempesta'); await shot(p, 'cases-tempesta-390x844');
  await to(p, '.ur-odds', 'end'); await shot(p, 'cases-guarantees-390x844');
  await p.getByRole('button', { name: /^1 case · 150 gems/ }).click();
  await p.waitForSelector('.ur-tempesta');
  await to(p, '.ur-tempesta'); await shot(p, 'cases-review-tempesta-390x844');
  await to(p, '.ur-odds', 'end'); await shot(p, 'cases-review-guarantees-390x844');
  await p.getByRole('button', { name: 'Cancel', exact: true }).click();
  await tab(p, 'Pass'); await top(p); await shot(p, 'pass-390x844');
  await tab(p, 'Wallet'); await top(p); await shot(p, 'wallet-390x844');
  lines.push('390 page errors: ' + m.errors.length);
  await m.ctx.close();
  const l = await rewards({ width: 844, height: 390 });
  await tab(l.p, 'Cases'); await top(l.p); await shot(l.p, 'cases-top-844x390');
  await to(l.p, '.ur-tempesta'); await shot(l.p, 'cases-tempesta-844x390');
  lines.push('844 page errors: ' + l.errors.length);
  await l.ctx.close();
} finally { await browser.close(); }
console.log(lines.join('\n'));
