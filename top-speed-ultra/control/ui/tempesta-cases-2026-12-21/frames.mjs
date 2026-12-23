// Frames of the Tempesta's garage card at 1440 × 900 (locked, then just unlocked from a case) and the Cases tab with
// the Tempesta owned at 390 × 844. The Rewards disclosure frames come from the regression suite's store group.
// Run from top-speed-ultra after npm run build: node control/ui/tempesta-cases-2026-12-21/frames.mjs
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
const OUT = path.join(ROOT, 'control/ui/tempesta-cases-2026-12-21');
const GAME = pathToFileURL(path.join(ROOT, 'dist/top-speed-ultra.html')).href;
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const POOL = { common: ['coastal_plate_frame', 'coastline_tee'], rare: ['pacific_tide_underglow', 'nightwave_bomber'], epic: ['prism_garage_lighting', 'prism_street_set', 'tempesta'], ultra: ['aurora_wrap', 'aurora_shift_set'] };
const ledger = (x) => ({ version: 1, revision: 0, clock: Date.now() - 1000, gems: 0, earned: 0, purchased: 0, styleCredits: 0, owned: [], equipped: {}, history: [], pinned: '', milestones: 0, projects: {}, cases: [], epicMisses: 0, ultraMisses: 0, tempestaMisses: 0, reveal: null, starter: false, firstPack: false, clubUntil: 0, clubRenew: false, goals: {}, seasons: {}, claims: [], retired: [], refunds: [], ...x });
const lines = [];
async function page(viewport, phone) {
  const ctx = await browser.newContext(phone ? { viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport });
  await ctx.addInitScript(() => { if (!localStorage.getItem('tsu.settings')) localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'standard', v: 6, adaptive: false, qualityChosen: true, density: 'moderate', time: 'day', weather: 'clear' })); });
  const p = await ctx.newPage();
  p.setDefaultTimeout(240000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto(GAME);
  await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 300000 });
  return { ctx, p, errors };
}
const seed = (p, x) => p.evaluate((l) => { localStorage.setItem('ocu.store.age', JSON.stringify({ ok13: true, at: Date.now() })); localStorage.setItem('oc.ultra.sandbox.v1.eligibility', JSON.stringify({ age: 18, country: 'US' })); localStorage.setItem('oc.ultra.sandbox.v1', JSON.stringify(l)); window.dispatchEvent(new Event('ocu:authority')); }, ledger(x));
const garageCard = async (p, name) => {
  await p.locator('.mp-carline').click();
  await p.waitForSelector('.gcell[data-car="rossini-corsa"]');
  await p.locator('.gcell[data-car="rossini-corsa"]').click();
  await p.waitForSelector('.gcell.centred[data-car="rossini-corsa"]');
  await p.waitForTimeout(1500);
  const t = await p.evaluate(() => { const c = document.querySelector('.gcell[data-car="rossini-corsa"]'); return { lock: c.querySelector('.car-lock')?.textContent ?? null, gate: c.querySelector('[data-gate-text]')?.textContent ?? null, owned: window.__game.profile.p.vehicles.includes('rossini-corsa') }; });
  await p.screenshot({ path: path.join(OUT, name) });
  await p.locator('.panel').getByRole('button', { name: 'Done', exact: true }).click();
  await p.waitForSelector('.overlay.menu');
  return t;
};
try {
  const d = await page({ width: 1440, height: 900 }, false);
  await seed(d.p, { tempestaMisses: 2, epicMisses: 2, ultraMisses: 2 });
  lines.push('1440 locked: ' + JSON.stringify(await garageCard(d.p, 'garage-tempesta-locked-1440x900.png')));
  await seed(d.p, { owned: ['tempesta'], tempestaMisses: 0 });
  await d.p.waitForFunction(() => window.__game.profile.p.vehicles.includes('rossini-corsa'));
  lines.push('1440 from a case: ' + JSON.stringify(await garageCard(d.p, 'garage-tempesta-unlocked-1440x900.png')));
  lines.push('1440 page errors: ' + d.errors.length);
  await d.ctx.close();
  const m = await page({ width: 390, height: 844 }, true);
  await seed(m.p, { owned: ['tempesta'], tempestaMisses: 0, cases: [{ id: 'f/0', version: 1, cost: 0, source: 'earned', pool: POOL }] });
  await m.p.locator('button[aria-label=More]').first().click();
  await m.p.getByRole('button', { name: 'Store', exact: true }).click();
  await m.p.waitForSelector('.store-panel');
  await m.p.locator('.ur-enter').click();
  await m.p.locator('.ur nav button').filter({ hasText: 'Cases' }).click();
  await m.p.waitForSelector('.ur-tempesta[data-tempesta="owned"]');
  await m.p.evaluate(() => document.querySelector('.ur-tempesta').scrollIntoView({ block: 'center' }));
  lines.push('390 owned: ' + await m.p.locator('[data-tempesta-sr]').textContent());
  await m.p.screenshot({ path: path.join(OUT, 'cases-owned-390x844.png') });
  lines.push('390 page errors: ' + m.errors.length);
  await m.ctx.close();
} finally { await browser.close(); }
console.log(lines.join('\n'));
