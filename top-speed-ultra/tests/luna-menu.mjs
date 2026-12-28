// Luna in the real menus: the built game at 390 x 844. Make the pages first:  node tests/luna-build.mjs <folder> [--off]
//   LUNA_HTML=<on>/dist/top-speed-ultra.html [LUNA_OFF_HTML=<off>/dist/top-speed-ultra.html] [LUNA_OUT=<folder>] node --experimental-strip-types --no-warnings tests/luna-menu.mjs
// On: the locked card and its figures, Rewards from the card, her page, Cases and its review with an older case waiting,
// the purchase, choosing her, owned after a reload, no second purchase, the case reveal. Off: she is nowhere.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { venueBrowser } from './venue-browser.mjs';
import { fresh, HALO, ODDS } from '../src/ultra/rules.ts';
import { promises } from './cases-wording.mjs';
import { EACH, nowRe } from './each-epic.mjs';
const OUT = resolve(process.env.LUNA_OUT || 'tests/out/luna'); mkdirSync(OUT, { recursive: true });
const OLD = { common: ['coastal_plate_frame', 'coastline_tee'], rare: ['pacific_tide_underglow', 'nightwave_bomber'], epic: ['prism_garage_lighting', 'prism_street_set', 'tempesta'], ultra: ['aurora_wrap', 'aurora_shift_set'] };
const NEW = { common: [...OLD.common, 'orange_grove_tee'], rare: [...OLD.rare, 'pier_club_jacket', 'rooftop_key'], epic: ['prism_garage_lighting', 'prism_street_set', 'santa_ana_set', 'tempesta', 'luna', ...(HALO.on ? [HALO.item] : [])], ultra: [...OLD.ultra, 'high_tide_set'] };
const box = (pool) => ({ id: 'box/1', version: 1, cost: 0, source: 'earned', pool, odds: ODDS });
const plain = async (pg, at, what) => assert.deepEqual(promises(await pg.locator(at).first().innerText()), [], what);   // (no guarantee, no counter: owner, 2026-12-23)
const TERMS = `Cosmetics, one place key, one character, Luna, and ${HALO.on ? 'two cars, the Tempesta and the OC Halo' : 'one car, the Tempesta'}.`;
const KEY = 'oc.ultra.sandbox.v1';
const browser = await venueBrowser(), errors = [];
// Over http, as players have it: opened from disk, Chromium now and then starts a reload with an empty storage (2026-12-23:
// 6 of 36 reloads here, half of them v101's own page; 0 of 28 over http), and the check after the reload then finds nobody's save.
const servers = [];
async function served(file) {
  const dir = dirname(file), kinds = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp' };
  const srv = createServer((q, r) => { const f = join(dir, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(dir) || !existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': kinds[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)); });
  servers.push(srv); await new Promise((d) => srv.listen(0, '127.0.0.1', d)); return `http://127.0.0.1:${srv.address().port}/${basename(file)}`;
}
async function open(html, ledger, { age = 18, country = 'US', settings = {} } = {}) {
  const cx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  const pg = await cx.newPage(); pg.setDefaultTimeout(180000);
  pg.on('pageerror', (e) => errors.push(String(e)));
  await pg.addInitScript(([k, l, a, st]) => {
    if (localStorage.getItem('luna.seeded')) return;
    localStorage.setItem('luna.seeded', '1');
    const guest = k, user = k + '.luna-check';
    localStorage.setItem('ocu.store.session', JSON.stringify({ test: true, userId: 'luna-check', email: '', since: Date.now() }));
    for (const x of [guest, user]) localStorage.setItem(x, JSON.stringify(l));
    localStorage.setItem(k + '.eligibility', JSON.stringify(a));
    localStorage.setItem('ocu.store.age', JSON.stringify({ ok13: a.age >= 13 }));
    if (st) localStorage.setItem('tsu.settings', JSON.stringify(st));
  }, [KEY, ledger, { age, country }, { v: 9, quality: 'low', ...settings }]);
  await pg.goto(await served(resolve(html)));
  await pg.waitForFunction(() => window.__game && [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'More' || b.getAttribute('aria-label') === 'More'), null, { timeout: 600000 });
  return pg;
}
const picker = async (pg) => {
  await pg.getByRole('button', { name: 'More', exact: true }).click(); await pg.locator('.mp-more .cast-pick-btn').click();
  await pg.waitForSelector('.cast-card');
};
const wallet = (pg) => pg.evaluate((k) => JSON.parse(localStorage.getItem(k + '.luna-check') ?? localStorage.getItem(k)), KEY);
const shot = (pg, name) => pg.screenshot({ path: join(OUT, name + '.png') });
const base = { ...fresh(Date.now() - 60000), gems: 1000, earned: 1000 };
const wide = (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
try {
  if (process.env.LUNA_OFF_HTML) {
    const pg = await open(process.env.LUNA_OFF_HTML, { ...base, owned: ['luna'], cases: [box(NEW)] }, { settings: { character: 'luna' } });
    await picker(pg);
    assert.equal(await pg.locator('.cast-case, [data-cast=luna], .luna-gate').count(), 0);
    assert.doesNotMatch(await pg.locator('.panel').first().innerText(), /Luna/);
    await pg.context().close(); console.log('PASS off: she is not in the character menu, even for a save that names her');
  }
  const on = process.env.LUNA_HTML; assert.ok(on, 'LUNA_HTML');
  const pg = await open(on, { ...base, cases: [box(OLD)] });
  await picker(pg);
  const card = pg.locator('[data-cast=luna]'); await card.scrollIntoViewIfNeeded(); await card.click();
  assert.match(await card.innerText(), /Luna[\s\S]*26 · 170 cm[\s\S]*Locked/);
  let gate = await pg.locator('.luna-gate').innerText();
  assert.match(gate, /Not in your next case: it was issued before she joined/); assert.match(gate, /675 gems, or 225 Style Credits/);
  const drive = pg.locator('.cast-pick ~ .row .btn.primary');
  assert.equal((await drive.textContent()).trim(), 'Luna is locked'); assert.equal(await drive.isDisabled(), true);
  assert.ok(await wide(pg), 'no sideways scroll'); await pg.locator('.cast-case').scrollIntoViewIfNeeded(); await shot(pg, '1-menu-locked');
  await pg.locator('#luna-ways').click(); await pg.waitForSelector('[data-luna-chance]'); await plain(pg, '.ur', 'her page'); assert.ok(await wide(pg)); await shot(pg, '2-her-page');
  // her page to the character menu and back
  await pg.getByRole('button', { name: 'See her in the Character menu' }).click(); await pg.waitForSelector('[data-cast=luna][aria-checked=true]');
  await pg.getByRole('button', { name: /^Back to / }).first().click(); await pg.waitForSelector('[data-luna-chance]');
  // the case purchase: the old case's odds and today's, both from the table
  await pg.getByRole('button', { name: 'Cases', exact: true }).last().click(); await pg.getByRole('button', { name: /^1 case ·/ }).click();
  await plain(pg, '.ur', 'the purchase step'); assert.ok((await pg.locator('.ur-scroll').innerText()).includes(TERMS), 'the terms name her and the Tempesta');
  const review = await pg.locator('.ur-odds').innerText();
  assert.match(review, nowRe(/Tempesta\s+3%[\s\S]*a new case[\s\S]*Prism lighting\s+1\.8%[\s\S]*Santa Ana\s+1\.8%[\s\S]*Tempesta\s+1\.8%[\s\S]*Luna\s+1\.8%/i)); assert.equal(await pg.locator('[data-new-case]').count(), 1);
  assert.match(await pg.locator('[data-older-case]').innerText(), HALO.on ? /bring Orange Grove, Pier Club, Rooftop Key, Santa Ana, Luna, OC Halo, or High Tide: it was issued before they joined/ : /bring Orange Grove, Pier Club, Rooftop Key, Santa Ana, Luna, or High Tide: it was issued before they joined/);
  await pg.locator('[data-older-case]').scrollIntoViewIfNeeded(); await shot(pg, '3-review-older-case');
  assert.equal(await pg.locator('[data-confirm]').count(), 1);
  await pg.getByRole('button', { name: 'Cancel', exact: true }).click();
  // direct purchase, once
  await pg.locator('[data-look=luna]').first().click(); await pg.getByRole('button', { name: /^Get directly · 675 gems/ }).click(); await pg.locator('[data-confirm]').click();
  await pg.waitForFunction(() => /Yours for good/.test(document.querySelector('.ur-scroll')?.textContent ?? ''));
  let s = await wallet(pg); assert.deepEqual([s.gems, s.owned], [325, ['luna']]);
  assert.equal(await pg.getByRole('button', { name: /Get directly|Redeem/ }).count(), 0);
  await pg.getByRole('button', { name: 'See her in the Character menu' }).click(); await pg.waitForSelector('[data-cast=luna][aria-checked=true]');
  assert.equal(await pg.locator('[data-cast=luna] .lock').count(), 0); await pg.locator('.cast-case').scrollIntoViewIfNeeded(); await shot(pg, '4-menu-owned');
  await drive.click();
  assert.equal(await pg.evaluate(() => window.__game.settings.character), 'luna');
  await pg.reload(); await pg.waitForFunction(() => window.__game && [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'More' || b.getAttribute('aria-label') === 'More'), null, { timeout: 600000 });
  await picker(pg); assert.match(await pg.locator('[data-cast=luna]').innerText(), /Driving now/);
  await pg.context().close();
  console.log('PASS on: locked card and its figures, her page and back, both odds tables on a case purchase, one purchase at 675 gems, chosen, kept after a reload');
  // the next case can hold her: 1.8% on the card and the table
  const p2 = await open(on, { ...base, cases: [box(NEW)] });
  await picker(p2); assert.match(await p2.locator('.luna-gate').innerText(), nowRe(/1\.8% on your next case, no guarantee/)); await plain(p2, '.cast-case', 'her card'); await p2.locator('#luna-ways').click(); await p2.waitForSelector('[data-luna-chance]'); await plain(p2, '.ur', 'her page, in the next case'); await shot(p2, '5-her-page');
  await p2.getByRole('button', { name: 'Cases', exact: true }).last().click(); assert.match(await p2.locator('.ur-odds').innerText(), nowRe(/Luna\s+1\.8%/i)); await plain(p2, '.ur', 'the Cases page');
  assert.equal(await p2.locator('[data-new-case],[data-older-case]').count(), 0); assert.ok(await wide(p2)); await p2.locator('.ur-odds').scrollIntoViewIfNeeded(); await shot(p2, '5-cases-odds');
  await p2.context().close();
  // the reveal (the wallet as a case left it, before Continue)
  const p3 = await open(on, { ...base, reveal: { tier: 'epic', item: 'luna', bonus: 0 } });
  await picker(p3); await p3.locator('#luna-ways').click(); await p3.getByRole('button', { name: 'Cases', exact: true }).last().click();
  // (the words themselves: the styles show the tier in capitals)
  assert.match(await p3.locator('.ur-reveal').textContent(), /Epic[\s\S]*Luna[\s\S]*yours for good/); await p3.waitForFunction(() => document.querySelector('.ur-reveal .fit-reveal.on') && window.__castStage?.id === 'luna' && window.__castStage.tris > 0, null, { timeout: 180000 }); await p3.waitForTimeout(2500); await shot(p3, '6-reveal');
  await p3.context().close();
  console.log(`PASS on: ${EACH} on the card and in the table; the reveal`);
  assert.deepEqual(errors, []);
  console.log('pictures in ' + OUT);
} finally { await browser.close(); for (const x of servers) x.close(); }
