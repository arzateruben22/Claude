// The OC Halo on a phone, in the game built with its switch on: the garage card, its page, the Cases page, buying it, the case that
// brings it and the menu. Presses the real buttons, checks the words against the ledger and saves a picture of each.
//   node --experimental-strip-types --no-warnings tests/halo-shoot.mjs <on-build.html> <folder> [--wide] [--part=buy|case|paid]     (393 x 739, or 844 x 390)
import { mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fresh, ODDS } from '../src/ultra/rules.ts';
import { promises } from './cases-wording.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [html, dir] = process.argv.slice(2), wide = process.argv.includes('--wide'), out = resolve(dir), tag = wide ? 'wide' : 'phone'; mkdirSync(out, { recursive: true });
// (over http: a new browser context forgets a local file's storage at its first reload)
const file = readFileSync(resolve(html)), server = createServer((_q, r) => { r.setHeader('Content-Type', 'text/html'); r.end(file); }); await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const part = process.argv.find((a) => a.startsWith('--part='))?.slice(7);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const SIX = ['prism_garage_lighting', 'prism_street_set', 'santa_ana_set', 'tempesta', 'luna', 'oc_halo'];
const box = { id: 'shot/0', version: 1, cost: 0, source: 'earned', pool: { common: ['coastal_plate_frame', 'coastline_tee', 'orange_grove_tee'], rare: ['pacific_tide_underglow', 'nightwave_bomber', 'pier_club_jacket', 'rooftop_key'], epic: SIX, ultra: ['aurora_wrap', 'aurora_shift_set', 'high_tide_set'] }, odds: ODDS };
const text = (p, s) => p.locator(s).first().evaluate((e) => e.textContent.replace(/\s+/g, ' '));
async function open(ledger, miles = 0, signed = false) {
  const ctx = await browser.newContext({ viewport: wide ? { width: 844, height: 390 } : { width: 393, height: 739 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, reducedMotion: 'reduce' }), p = await ctx.newPage(); p.errors = [];
  p.setDefaultTimeout(40000); p.on('pageerror', (e) => p.errors.push(e.message));
  await p.addInitScript(({ l, miles, signed }) => { if (localStorage.getItem('halo-shoot')) return; localStorage.setItem('halo-shoot', '1');
    localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'retro', v: 6, adaptive: false, qualityChosen: true, owner: false }));
    localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
    localStorage.setItem('ocu.store.age', JSON.stringify({ ok13: true, at: Date.now() })); localStorage.setItem('oc.ultra.sandbox.v1.eligibility', JSON.stringify({ age: 18, country: 'US' }));
    if (miles) localStorage.setItem('tsu.progress', JSON.stringify({ v: 1, miles }));
    if (signed) localStorage.setItem('ocu.store.session', JSON.stringify({ test: true, userId: 'shots', email: '', since: Date.now() }));
    localStorage.setItem('oc.ultra.sandbox.v1' + (signed ? '.shots' : ''), JSON.stringify(l)); }, { l: { ...fresh(Date.now() - 60000), claims: ['tutorial', 'career', 'achievement'], ...ledger }, miles, signed });
  await p.goto(`http://127.0.0.1:${server.address().port}/`); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu')); return p;
}
const settle = (p, ms = 700) => p.waitForTimeout(ms), shot = async (p, n) => { await settle(p); const gone = await p.evaluate(() => [...document.images].filter((i) => i.complete && !i.naturalWidth && i.src).map((i) => i.className + ' ' + i.src.slice(0, 60))); assert.deepEqual(gone, [], n + ': a picture that does not load'); await p.screenshot({ path: `${out}/${tag}-${n}.png` }); };
const garage = async (p) => { await p.locator('.nx-t [data-tab="garage"]').first().evaluate((b) => b.click()); await p.waitForSelector('#gx .car-info'); await settle(p, 900); };
const card = (p) => p.locator('#gx .car-info:has([data-halo="speed"])').first();
const toCard = async (p) => { await card(p).evaluate((e) => { let c = e; while (c.parentElement && c.parentElement.scrollWidth <= c.parentElement.clientWidth + 4) c = c.parentElement; c.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'instant' }); }); await settle(p, 1500); };
const equipped = (p) => p.evaluate(() => { const g = window.__game, l = JSON.parse(localStorage.getItem('oc.ultra.sandbox.v1')); return { body: l.equipped.body ?? '', car: g.driving, name: g.carName, gems: l.gems, owned: l.owned }; });
try {
  // not owned: card, its page, buy it with gems, drive it
  let p, t, e;
  if (!part || part === 'buy') {
  p = await open({ gems: 1000, earned: 1000, styleCredits: 0 });
  await garage(p); await toCard(p); await shot(p, '1-card-locked'); t = await card(p).evaluate((e) => e.textContent); assert.deepEqual(promises(t), []); assert.match(t, /1\.5%/);
  await card(p).getByText('What changes its speed').evaluate((x) => x.scrollIntoView({ block: 'center', behavior: 'instant' })); await shot(p, '1b-card-locked-end');
  await card(p).getByRole('button', { name: 'Ways to get it' }).click(); await p.waitForSelector('.ur [data-halo-speed]'); await shot(p, '2-page');
  await p.locator('.ur .ur-main').first().scrollIntoViewIfNeeded(); await shot(p, '2b-page-end');
  await p.getByRole('button', { name: /Get directly · 675 gems/ }).click(); await shot(p, '3-review'); t = await text(p, '.ur'); assert.match(t, /It drives like the Rossini GT\. Earn the Vela E at 300 active miles.*buying it adds no speed\./); assert.match(t, /Balance 1000 → 325/);
  const ok = p.locator('.ur .ur-main').last(); await ok.scrollIntoViewIfNeeded(); await ok.click(); await settle(p, 900); e = await equipped(p); assert.deepEqual([e.gems, e.owned], [325, ['oc_halo']]); await shot(p, '4-bought');
  await p.getByRole('button', { name: 'See it in the Garage' }).first().click(); await p.waitForSelector('#gx .car-info'); await toCard(p); await shot(p, '5-card-owned');
  await p.locator('#gx [aria-label="Drive the OC Halo"]').first().click(); await settle(p, 900); e = await equipped(p); assert.deepEqual([e.body, e.car, e.name], ['oc_halo', 'rossini-gt', 'OC Halo']); await shot(p, '6-card-driving');
  // the car's own card takes it off again, and the Halo's puts it back
  const own = p.locator('#gx [aria-label="Drive the Rossini GT"]').first(); await own.evaluate((b) => b.click()); await settle(p, 700); e = await equipped(p); assert.deepEqual([e.body, e.name], ['', 'Rossini GT']);
  await p.locator('#gx [aria-label="Drive the OC Halo"]').first().evaluate((b) => b.click()); await settle(p, 700); assert.equal((await equipped(p)).body, 'oc_halo');
  await p.reload(); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu')); await shot(p, '7-menu'); e = await equipped(p); assert.deepEqual([e.body, e.car, e.name], ['oc_halo', 'rossini-gt', 'OC Halo']); assert.deepEqual(p.errors, []); await p.context().close();
  }
  if (!part || part === 'case') {
  // with the Vela E earned; the Cases page and the case that brings it
  p = await open({ owned: ['oc_halo'], equipped: { body: 'oc_halo' } }, 320); await garage(p); await toCard(p); t = await card(p).evaluate((x) => x.textContent); assert.match(t, /It drives like the Vela E/); await shot(p, '8-card-vela'); assert.deepEqual(p.errors, []); await p.context().close();
  p = await open({ cases: [box] }); await p.locator('.nx-t [data-tab="rewards"]').first().evaluate((b) => b.click()); await p.waitForSelector('.ur nav'); await p.locator('.ur nav button', { hasText: 'Cases' }).click(); await settle(p);
  await p.locator('.ur :text-is("OC Halo")').first().evaluate((x) => x.scrollIntoView({ block: 'center', behavior: 'instant' })); await shot(p, '9-cases');
  await p.getByRole('button', { name: 'Review open · Free' }).first().click(); await shot(p, '10-open-review'); t = await text(p, '.ur'); console.log('[open review]', t.slice(0, 1500)); assert.match(t, /two cars, the Tempesta and the OC Halo/); assert.match(t, /OC Halo ?1\.5%/);
  // (the roll: 9,000 of 10,000 is an Epic, the sixth of six is the Halo)
  await p.evaluate(() => { const r = crypto.getRandomValues.bind(crypto); let n = 0; crypto.getRandomValues = (a) => { if (a instanceof Uint32Array && a.length === 1) { a[0] = n++ ? 5 : 9000; return a; } return r(a); }; });
  const go = p.locator('.ur .ur-main').last(); await go.scrollIntoViewIfNeeded(); await go.click(); await p.waitForSelector('.ur-reveal', { timeout: 15000 }); await settle(p, 1500); t = await text(p, '.ur-reveal'); console.log('[reveal]', t); assert.match(t, /The OC Halo is yours for good/); await shot(p, '11-reveal'); assert.ok(await p.locator('.ur-won-car').evaluate((x) => { const b = x.getBoundingClientRect(); return b.width > 200 && document.elementsFromPoint(b.x + b.width / 2, b.y + b.height / 2).includes(x) && getComputedStyle(x).opacity === '1'; }), 'the car is not shown'); await p.locator('.ur-reveal .ur-main').evaluate((x) => x.scrollIntoView({ block: 'center', behavior: 'instant' })); await shot(p, '11b-reveal-end');
  assert.deepEqual(p.errors, []); }
  if (!part || part === 'paid') {
  // a case bought with gems: its cost in gems and dollars and the whole table stand before the button that spends them
  p = await open({ gems: 1500, earned: 1500 }, 0, true); await p.locator('.nx-t [data-tab="rewards"]').first().evaluate((b) => b.click()); await p.waitForSelector('.ur nav'); await p.locator('.ur nav button', { hasText: 'Cases' }).click(); await settle(p);
  await p.locator('.ur button', { hasText: /^.*1 case · 150 gems · ≈\$1\.50/ }).first().click(); await p.waitForSelector('.ur [data-confirm]'); await shot(p, '12-paid-review');
  t = await p.locator('.ur').first().evaluate((x) => { const c = x.querySelector('[data-confirm]'), r = document.createRange(); r.setStart(x, 0); r.setEndBefore(c); return r.toString().replace(/\s+/g, ' '); });
  for (const w of [/Use 150 gems · ≈\$1\.50 · Balance 1500 → 1350/, /OC Halo ?1\.5%/, /Common ?60%/, /Rare ?30%/, /Epic ?9%/, /Ultra ?1%/, /two cars, the Tempesta and the OC Halo/]) assert.match(t, w);
  await p.locator('.ur [data-confirm]').scrollIntoViewIfNeeded(); await shot(p, '12b-paid-review-end'); await p.locator('.ur [data-confirm]').click(); await settle(p, 900);
  const l = await p.evaluate(() => JSON.parse(localStorage.getItem('oc.ultra.sandbox.v1.shots'))); assert.deepEqual([l.gems, l.cases.length, l.cases[0].pool.epic], [1350, 1, SIX]); assert.deepEqual(l.cases[0].odds, ODDS); assert.deepEqual(p.errors, []); await p.context().close(); }
  console.log('PASS halo-shoot', tag, part ?? '');
} catch (e) { const pg = browser.contexts().at(-1)?.pages()[0]; await pg?.screenshot({ path: `${out}/${tag}-${part}-fail.png` }).catch(() => {}); throw e; } finally { await browser.close(); server.close(); }
