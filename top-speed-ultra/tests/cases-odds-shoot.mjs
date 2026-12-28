// Pictures of the prize cases as a phone shows them (390 x 844), in the built game: the locked Tempesta in the garage, the case page
// (nothing owned, some owned, an old case waiting), the purchase step and the reveals. It also checks, on every page, that nothing
// promises or counts toward a prize (no guarantee since 2026-12-23) and that nothing is wider than the panel.
//   node tests/cases-odds-shoot.mjs [game.html] [--out=control/ui/cases-fixed-odds-2026-12-23]     (after npm run build)
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { venueBrowser } from './venue-browser.mjs';
import { promises } from './cases-wording.mjs';
import { EACH, EPICS } from './each-epic.mjs';
import { HALO, ODDS, POOL, TIERS, fresh } from '../src/ultra/rules.ts';
const out = resolve(process.argv.find((a) => a.startsWith('--out='))?.slice(6) ?? 'control/ui/cases-fixed-odds-2026-12-23');
const url = pathToFileURL(resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'dist/top-speed-ultra.html')).href;
mkdirSync(out, { recursive: true });
const TERMS = `Cosmetics, one place key, one character, Luna, and ${HALO.on ? 'two cars, the Tempesta and the OC Halo' : 'one car, the Tempesta'}. No cash value or trading.`;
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
    assert.deepEqual(promises(r.text), [], what); assert.ok(r.wide <= 1, `${what}: ${r.wide} px too wide`);
  };
  const cases = async () => {
    if (!await p.locator('.store-open').count()) await p.locator('.nx-t [data-tab="more"]').first().evaluate((b) => b.click());
    await p.locator('.store-open').first().evaluate((b) => b.click()); await p.locator('.ur-enter').evaluate((b) => b.click());
    await p.locator('.ur nav button').filter({ hasText: 'Cases' }).evaluate((b) => b.click());
  };
  const tap = (name) => p.locator('.ur-scroll').getByRole('button', { name }).first().evaluate((b) => b.click());
  // the garage's Tempesta card, brought to the centre
  const garage = async (name) => {
    await p.locator('.mp-carline').click(); await p.locator('.gcell[data-car="rossini-corsa"]').click();
    await p.waitForSelector('.gcell.centred[data-car="rossini-corsa"] [data-gate-text]'); await p.waitForTimeout(1500); await shot(name);
    return p.locator('.gcell[data-car="rossini-corsa"] [data-gate-text]').textContent();
  };
  return { p, shot, page, garage, cases, tap, done: async () => { assert.deepEqual(errors, []); await ctx.close(); } };
}
try {
  let v = await boot({});
  assert.equal(await v.garage('garage-tempesta-locked'), `From After Hours Cases · Epic · ${EACH} a case, no guarantee`); await v.done();

  v = await boot({ cases: stock(1), gems: 400, earned: 400 });
  await v.cases(); await v.p.waitForSelector('.ur-odds'); await v.page('nothing owned');
  // every case item's own page, whoever joins the cases next (Luna, the OC Halo): none may speak of a guarantee
  for (const id of TIERS.flatMap((t) => POOL[t])) {
    await v.p.locator(`[data-look="${id}"]`).first().evaluate((b) => b.click()); await v.p.waitForSelector('.ur-kicker'); await v.page(id + "'s page");
    await v.p.locator('[data-ultra-back]').evaluate((b) => b.click()); await v.p.waitForSelector('.ur-odds');
  }
  await v.shot('cases-nothing-owned-1', '.ur-case'); await v.shot('cases-nothing-owned-2', '.ur-tempesta[data-tempesta]'); await v.shot('cases-nothing-owned-3', '.ur-odds'); await v.shot('cases-nothing-owned-4', '[data-rooftop-key]');
  await v.tap(/^1 case ·/); await v.p.waitForSelector('[data-confirm]'); await v.page('the purchase step');
  const buy = await v.p.locator('.ur-scroll').innerText(); assert.equal(buy.split(TERMS).length, 3, 'both terms lines name the car and the character'); assert.doesNotMatch(buy, /place key only/);
  await v.shot('purchase-1', '.ur-scroll h2'); await v.shot('purchase-2', '.ur-tempesta[data-tempesta]'); await v.shot('purchase-3', '[data-no-guarantee]');
  await v.p.locator('[data-confirm]').evaluate((b) => b.click()); await v.p.waitForFunction(() => document.querySelector('.ur-case-n')?.textContent === '2 unopened');
  assert.deepEqual(await v.p.evaluate(() => JSON.parse(localStorage.getItem('oc.ultra.sandbox.v1.shots')).cases[1].odds), [...ODDS]);
  await v.tap('Review open · Free'); await v.p.waitForSelector('[data-confirm]'); await v.page('the open step');
  assert.ok((await v.p.locator('.ur-scroll').innerText()).includes(TERMS));
  await v.p.locator('[data-confirm]').evaluate((b) => b.click()); await v.p.waitForSelector('.ur-reveal'); await v.p.waitForTimeout(2500);
  await v.shot('reveal'); await v.done();

  v = await boot({ cases: stock(2), owned: ['coastline_tee', 'nightwave_bomber', 'prism_garage_lighting', 'santa_ana_set'] });
  await v.cases(); await v.p.waitForSelector('.ur-odds'); await v.page('some owned');
  assert.equal(await v.p.locator('[data-tempesta-chance]').textContent(), 9 / (EPICS - 2) + '% on the next case');
  await v.shot('cases-some-owned-1', '.ur-tempesta[data-tempesta]'); await v.shot('cases-some-owned-2', '.ur-odds'); await v.done();

  v = await boot({ cases: [...stock(1, true), ...stock(1)], epicMisses: 3, ultraMisses: 3, tempestaMisses: 3 });
  await v.cases(); await v.p.waitForSelector('.ur-odds'); await v.page('an old case waiting');
  assert.equal(await v.p.locator('[data-tempesta-chance]').textContent(), '100% on the next case: the old promise it came with');
  assert.match(await v.p.locator('[data-tempesta-never]').innerText(), /^Guarantee\s+None on a new case\s+Every new case has the same 9% for an Epic$/i);
  assert.equal(await v.p.locator('[data-old-cases]').textContent(), 'The old case you hold is sure to bring the Tempesta. Open it before you get more.');
  await v.shot('cases-old-waiting-1', '.ur-tempesta[data-tempesta]'); await v.shot('cases-old-waiting-2', '.ur-odds'); await v.shot('cases-old-waiting-3', '[data-no-guarantee]');
  await v.tap('Review open · Free'); await v.p.waitForSelector('[data-confirm]'); await v.p.locator('[data-confirm]').evaluate((b) => b.click());
  await v.p.waitForSelector('.ur-reveal'); assert.equal(await v.p.locator('.ur-reveal h2').textContent(), 'Tempesta'); await v.p.waitForTimeout(2500);
  await v.shot('reveal-old-case-tempesta'); await v.done();

  // four old cases, no misses: the Tempesta is certain inside them, and every page says so before anything is bought
  v = await boot({ cases: stock(4, true), epicMisses: 0, ultraMisses: 0, tempestaMisses: 0 });
  assert.equal(await v.garage('garage-old-cases'), `From After Hours Cases · Epic · ${EACH} on your next case, sure in the 4 old cases you hold · a new case: ${EACH}, no guarantee`);
  await v.p.keyboard.press('Escape'); await v.p.waitForSelector('.overlay.menu');
  const SURE = 'The 4 old cases you hold are sure to bring the Tempesta. Open them before you get more.';
  await v.cases(); await v.p.waitForSelector('.ur-odds'); await v.page('four old cases waiting');
  assert.equal(await v.p.locator('[data-old-cases]').textContent(), SURE);
  await v.shot('cases-old-four-1', '.ur-tempesta[data-tempesta]'); await v.shot('cases-old-four-2', '[data-no-guarantee]');
  await v.tap(/^1 case ·/); await v.p.waitForSelector('[data-old-cases]'); await v.page('buying with four old cases'); assert.equal(await v.p.locator('[data-old-cases]').textContent(), SURE);
  await v.p.locator('[data-ultra-back]').evaluate((b) => b.click()); await v.p.waitForSelector('.ur-odds');
  await v.p.locator('[data-look="tempesta"]').first().evaluate((b) => b.click()); await v.p.waitForSelector('.ur-kicker'); await v.page("the Tempesta's page, old cases waiting");
  const own = await v.p.locator('.ur-scroll').innerText();
  assert.ok(own.includes(SURE) && own.includes('No number of new cases is sure to bring it.') && !own.includes('No number of cases'), own);
  await v.shot('tempesta-page-old-four'); await v.done();

  // three old cases are one short of it: not sure, and said so
  v = await boot({ cases: [...stock(3, true), ...stock(1)], epicMisses: 0, ultraMisses: 0, tempestaMisses: 0 });
  await v.cases(); await v.p.waitForSelector('.ur-odds'); await v.page('three old cases waiting');
  assert.equal(await v.p.locator('[data-old-cases]').textContent(), '3 cases you hold came with the old rules and keep them. They aren’t sure to bring any item.'); await v.done();
  console.log('PASS no promise on any page, nothing too wide, the old case kept its own');
} finally { await browser.close(); }
