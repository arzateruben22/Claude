// Pictures of the prize cases as a phone shows them (390 x 844), in the built game: the locked Tempesta in the garage, the case page
// (nothing owned, some owned, an old case waiting), the purchase step and the reveals. It also checks, on every page, that nothing
// promises or counts toward a prize (no guarantee since 2026-12-23) and that nothing is wider than the panel.
//   node tests/cases-odds-shoot.mjs [game.html] [--out=control/ui/cases-fixed-odds-2026-12-23]     (after npm run build)
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { venueBrowser } from './venue-browser.mjs';
import { ODDS, POOL, fresh } from '../src/ultra/rules.ts';
const out = resolve(process.argv.find((a) => a.startsWith('--out='))?.slice(6) ?? 'control/ui/cases-fixed-odds-2026-12-23');
const url = pathToFileURL(resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'dist/top-speed-ultra.html')).href;
mkdirSync(out, { recursive: true });
const PROMISE = /guaranteed|by case \d|at most|most it can take|counter \d|misses/i;
const stock = (n, old = false) => Array.from({ length: n }, (_, i) => ({ id: 'shot/' + i, version: 1, cost: 0, source: 'earned', pool: POOL, ...(old ? {} : { odds: ODDS }) }));
const browser = await venueBrowser();
async function boot(ledger) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, reducedMotion: 'reduce' }), p = await ctx.newPage(), errors = [];
  p.setDefaultTimeout(240000); p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript((l) => {
    localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'retro', v: 6, adaptive: false, qualityChosen: true }));
    localStorage.setItem('ocu.store.session', JSON.stringify({ test: true, userId: 'shots', email: '', since: Date.now() }));
    localStorage.setItem('ocu.store.age', JSON.stringify({ ok13: true, at: Date.now() }));
    localStorage.setItem('oc.ultra.sandbox.v1.eligibility', JSON.stringify({ age: 18, country: 'US' }));
    if (!localStorage.getItem('oc.ultra.sandbox.v1.shots')) localStorage.setItem('oc.ultra.sandbox.v1.shots', JSON.stringify(l));
  }, { ...fresh(Date.now() - 1000), claims: ['tutorial', 'career', 'achievement'], ...ledger });
  await p.goto(url); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
  const shot = async (name, at) => {
    if (at) await p.evaluate((at) => { const e = [...document.querySelectorAll(at)].pop(), s = e.closest('.ur-scroll'); s.scrollTop += e.getBoundingClientRect().top - s.getBoundingClientRect().top - 8; }, at);
    await p.evaluate(() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(1))))));
    await p.screenshot({ path: `${out}/${name}.png` }); console.log('picture', name);
  };
  const page = async (what) => {
    const r = await p.evaluate(() => ({ text: document.querySelector('.ur').innerText, wide: document.querySelector('.ur-scroll').scrollWidth - document.querySelector('.ur-scroll').clientWidth }));
    assert.doesNotMatch(r.text, PROMISE, what); assert.ok(r.wide <= 1, `${what}: ${r.wide} px too wide`);
  };
  const cases = async () => {
    if (!await p.locator('.store-open').count()) await p.locator('.nx-t [data-tab="more"]').first().evaluate((b) => b.click());
    await p.locator('.store-open').first().evaluate((b) => b.click()); await p.locator('.ur-enter').evaluate((b) => b.click());
    await p.locator('.ur nav button').filter({ hasText: 'Cases' }).evaluate((b) => b.click());
  };
  const tap = (name) => p.locator('.ur-scroll').getByRole('button', { name }).first().evaluate((b) => b.click());
  return { p, shot, page, cases, tap, done: async () => { assert.deepEqual(errors, []); await ctx.close(); } };
}
try {
  let v = await boot({});
  await v.p.locator('.mp-carline').click(); await v.p.locator('.gcell[data-car="rossini-corsa"]').click();
  await v.p.waitForSelector('.gcell.centred[data-car="rossini-corsa"] [data-gate-text]'); await v.p.waitForTimeout(1500);
  await v.shot('garage-tempesta-locked'); await v.done();

  v = await boot({ cases: stock(1), gems: 400, earned: 400 });
  await v.cases(); await v.p.waitForSelector('.ur-odds'); await v.page('nothing owned');
  await v.shot('cases-nothing-owned-1', '.ur-case'); await v.shot('cases-nothing-owned-2', '.ur-tempesta[data-tempesta]'); await v.shot('cases-nothing-owned-3', '.ur-odds'); await v.shot('cases-nothing-owned-4', '[data-rooftop-key]');
  await v.tap(/^1 case ·/); await v.p.waitForSelector('[data-confirm]'); await v.page('the purchase step');
  await v.shot('purchase-1', '.ur-scroll h2'); await v.shot('purchase-2', '.ur-tempesta[data-tempesta]'); await v.shot('purchase-3', '[data-no-guarantee]');
  await v.p.locator('[data-confirm]').evaluate((b) => b.click()); await v.p.waitForFunction(() => document.querySelector('.ur-case-n')?.textContent === '2 unopened');
  assert.deepEqual(await v.p.evaluate(() => JSON.parse(localStorage.getItem('oc.ultra.sandbox.v1.shots')).cases[1].odds), [...ODDS]);
  await v.tap('Review open · Free'); await v.p.waitForSelector('[data-confirm]'); await v.page('the open step');
  await v.p.locator('[data-confirm]').evaluate((b) => b.click()); await v.p.waitForSelector('.ur-reveal'); await v.p.waitForTimeout(2500);
  await v.shot('reveal'); await v.done();

  v = await boot({ cases: stock(2), owned: ['coastline_tee', 'nightwave_bomber', 'prism_garage_lighting', 'santa_ana_set'] });
  await v.cases(); await v.p.waitForSelector('.ur-odds'); await v.page('some owned');
  assert.equal(await v.p.locator('[data-tempesta-chance]').textContent(), '4.5% on the next case');
  await v.shot('cases-some-owned-1', '.ur-tempesta[data-tempesta]'); await v.shot('cases-some-owned-2', '.ur-odds'); await v.done();

  v = await boot({ cases: [...stock(1, true), ...stock(1)], epicMisses: 3, ultraMisses: 3, tempestaMisses: 3 });
  await v.cases(); await v.p.waitForSelector('.ur-odds'); await v.page('an old case waiting');
  assert.equal(await v.p.locator('[data-tempesta-chance]').textContent(), '100% on the next case: the old promise it came with');
  await v.shot('cases-old-waiting-1', '.ur-tempesta[data-tempesta]'); await v.shot('cases-old-waiting-2', '.ur-odds'); await v.shot('cases-old-waiting-3', '[data-no-guarantee]');
  await v.tap('Review open · Free'); await v.p.waitForSelector('[data-confirm]'); await v.p.locator('[data-confirm]').evaluate((b) => b.click());
  await v.p.waitForSelector('.ur-reveal'); assert.equal(await v.p.locator('.ur-reveal h2').textContent(), 'Tempesta'); await v.p.waitForTimeout(2500);
  await v.shot('reveal-old-case-tempesta'); await v.done();
  console.log('PASS no promise on any page, nothing too wide, the old case kept its own');
} finally { await browser.close(); }
