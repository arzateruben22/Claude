// The Ultra graphics add-on in the real page (owner-refs/briefs/ultra-graphics-addon-2026-12-21.md): the locked routes at a
// real boot, Settings, the one sheet, the free try and its end, buying with the test card, all in place with no loading
// screen, and one seeded drive that comes out the same number for number in Retro Low and in Ultra.
//   npm run build:test, then:
//   node tests/ultra-addon-page.mjs [game.html] [--only=flow,wide,cant,founder,loss,trace] [--shots=control/ui/ultra-addon-2026-12-21]
//   node tests/ultra-addon-page.mjs [game.html] --capture=<dir>     the two pictures the sheet compares (one place, both looks)
// Software rendering: slow, so the waits are long. Pictures are at 390x844 and 844x390.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
{ const { readFileSync: r } = await import('node:fs'); if (!/ULTRA_SALE: boolean = true/.test(r(new URL('../src/store/catalog.ts', import.meta.url), 'utf8')) && !process.argv.includes('--anyway')) { console.log('NOT RUN: Ultra graphics is off sale (catalog.ts ULTRA_SALE, 2026-12-31). These are its checks for when it is back; --anyway runs them.'); process.exit(0); } }
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const GAME = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? path.join(ROOT, 'dist/top-speed-ultra.html'));
// These checks try Ultra, buy it with the demo checkout and read "Test mode" and "Restore purchases" on the sheet: that is the page
// of `npm run build:test` only. `npm run build` makes the owner's copy, which sells nothing (owner, 2026-12-28): its sheet has no Buy,
// no sign-in and so no Restore, and every check from the sheet on would fail for that reason alone. Said here, once, and not run.
if (!arg('capture') && !readFileSync(GAME, 'utf8').includes('data-checkout="demo"')) {
  console.error(`FAIL  ${path.basename(GAME)} is not our tests' page (it has no demo checkout, so its Ultra sheet has no Buy and no Restore).\n      Run: npm run build:test   (the sheet's Restore in the iPhone app's page: npm run build:ios, then node tests/iap-v1.mjs --only=sheet)`);
  process.exit(1);
}
const only = arg('only')?.split(','), OUT = path.resolve(arg('shots') ?? path.join(ROOT, 'tests/out/ultra-addon')), T = 420000;
mkdirSync(OUT, { recursive: true });
let passed = 0, failed = 0, dead = false, live = null;
// (the checks of one page follow on from each other: after a failure the rest of that page's are not run, and count as failed)
const check = async (name, fn) => { const t0 = Date.now(); if (dead) { failed++; console.log(`FAIL  ${name}  not run: the one before it failed`); return; } try { const n = await fn(); passed++; console.log(`PASS  ${name}${n ? `  ${n}` : ''}  (${Math.round((Date.now() - t0) / 1000)} s)`); } catch (e) { failed++; dead = true; console.log(`FAIL  ${name}  ${String(e.stack ?? e).split('\n').slice(0, 8).join(' | ')}`); await live?.screenshot({ path: path.join(OUT, 'failed.png'), timeout: 60000 }).catch(() => {}); } };
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
const PHONE = { width: 390, height: 844 }, SIDE = { width: 844, height: 390 };
const BASE = { v: 9, quality: 'ultra', style: 'standard', qualityChosen: true, adaptive: true, density: 'light', time: 'sunset', weather: 'clear', start: 'I-405 North' };
const BENCH = (quality) => ({ v: 1, quality, scale: 1, target: 60, at: '2026-12-21', rounds: [] });
async function boot({ size = PHONE, settings = {}, disk = {}, search = '?ultra=locked', dpr = 1, touch = true, seed = false } = {}) {
  const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: dpr, ...(touch ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.addInitScript(({ s, disk, seed }) => {
    if (seed) { let x = 0x6a31; window.__seed = (v) => { x = v; }; Math.random = () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296); }
    if (sessionStorage.getItem('t.put')) return; sessionStorage.setItem('t.put', '1');
    localStorage.setItem('tsu.settings', JSON.stringify(s)); for (const [k, v] of Object.entries(disk)) localStorage.setItem(k, JSON.stringify(v));
  }, { s: { ...BASE, ...settings }, disk, seed });
  const page = live = await ctx.newPage(); page.setDefaultTimeout(T); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(pathToFileURL(GAME).href + search); await menu(page);
  return { ctx, page, errors };
}
const menu = (page) => page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.loadbar,.loading-screen'), null, { polling: 500 });
const drawn = (page) => page.evaluate(() => ({ quality: window.__game.settings.quality, style: window.__game.settings.style, saved: JSON.parse(localStorage.getItem('tsu.settings')).quality, ...window.__ultra.state() }));
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '.png') });
const still = (page) => page.waitForFunction(() => !window.__game.switching, null, { polling: 250 });
/** from here on, note any loading screen, bar, fade or restart, and the longest time the drive stood under a held picture */
const watch = (page) => page.evaluate(() => {
  const w = window.__w = { seen: [], started: 0, held: 0 }, g = window.__game, start = g.start; g.start = function (...a) { w.started++; return start.apply(this, a); };
  let from = 0;
  new MutationObserver(() => { const s = document.querySelector('.loadbar,.loading-screen,.veil,.fade'); if (s && !w.seen.includes(s.className)) w.seen.push(s.className);
    const on = !!document.querySelector('.game-still'); if (on && !from) from = performance.now(); if (!on && from) { w.held = Math.max(w.held, performance.now() - from); from = 0; } }).observe(document.body, { childList: true, subtree: true });
});
const settingsAt = async (page) => { await page.locator('button[aria-label="Settings"]:visible, .ptile:has-text("Settings"):visible').first().click(); const tab = page.locator('.s-tab:has-text("Graphics"):visible'); if (await tab.count()) await tab.click(); else await page.locator('.s-pick select').selectOption('graphics'); await page.locator('.seg[aria-label="Graphics"]').waitFor(); };
const put = (page) => page.evaluate(async () => { const g = window.__game; g.setPaused(true); g.fastForward(3, {}, 28); const s = g.stats; g.setPaused(false); return { x: s.x, z: s.z, v: s.v, score: s.score }; });
const where = (page) => page.evaluate(() => { const s = window.__game.stats; return { x: s.x, z: s.z, v: s.v, frames: window.__game.frames, mode: window.__game.mode, paused: window.__game.paused, over: window.__game.over }; });
const frames = async (page, n) => { const f = await page.evaluate(() => window.__game.frames); await page.waitForFunction((t) => window.__game.frames >= t, f + n, { polling: 250 }); };

if (arg('capture')) {
  // the same place, light, car and camera, drawn twice: the 405 at sunset, from behind the car
  const dir = path.resolve(arg('capture')); mkdirSync(dir, { recursive: true }); const views = (arg('views') ?? 'I-5 South@0.3@sunset@chase,I-405 North@0.2@sunset@chase').split(',').map((v) => v.split('@'));
  for (const [name, settings] of [['off', { quality: 'low', style: 'retro' }], ['on', { quality: 'ultra', style: 'standard' }]]) {
    const { ctx, page } = await boot({ size: { width: 880, height: 550 }, touch: false, search: '', dpr: 1, seed: true, settings: { ...settings, adaptive: false, density: 'light', car: 'folata' } });
    await page.evaluate(() => window.__game.start('free', 'I-405 North')); await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar,.loading-screen'), null, { polling: 500 });
    for (const [i, [road, at, time, cam]] of views.entries()) {
      await page.evaluate(async ([road, at, time, cam]) => {
        const g = window.__game, m = g.findMain(road); g.setPaused(true); g.updateSettings({ ...g.settings, time, weather: 'clear' }); for (let i = 0; i < 150; i++) g.weatherTick(0.1);
        g.placeCar(m, m.len * Number(at), 1, 30); g.apLane = 1; window.__seed(77); g.traffic.reseed(77); g.traffic.fill(g.view()); g.fastForward(4, {}, 30); await g.prebuild('Placing'); g.ev.loading(false);
        const psi = g.phys.psi; g.setCam(cam); g.camBlend = 1; g.chaseFwd.set(Math.sin(psi), 0, Math.cos(psi));
g.renderer.domElement.id = 'only'; const st = document.createElement('style'); st.textContent = 'body *{visibility:hidden!important}#only{visibility:visible!important}*{filter:none!important;backdrop-filter:none!important}'; document.head.append(st);
      }, [road, at, time, cam]);
      await page.waitForFunction(() => !document.querySelector('.loadbar'), null, { polling: 500 }); await frames(page, 4);
      await page.screenshot({ path: path.join(dir, `${i}-${name}.png`) }); console.log(i, name, JSON.stringify(await where(page)));
    }
    await ctx.close();
  }
  await browser.close(); process.exit(0);
}

const want = (k) => { dead = false; return !only || only.includes(k); };
if (want('flow')) {
  const P = await boot(), { page, errors } = P;
  await check('locked, with Ultra saved: the page boots on Retro Low and keeps the choice; the address asks in vain', async () => {
    const d = await drawn(page); assert.deepEqual([d.quality, d.style, d.saved, d.allowed], ['low', 'retro', 'ultra', false]);
    await page.evaluate(() => window.__updateSettings({ quality: 'high', style: 'standard' })); assert.equal((await drawn(page)).quality, 'low', 'the internal High preset too');
    await page.evaluate(() => window.__updateSettings({ quality: 'ultra', style: 'standard' })); assert.equal((await drawn(page)).quality, 'low');
  });
  await check('Settings > Graphics: Ultra with its lock; a phone nothing is known about sees an add-on and no Buy; one tap opens the one sheet', async () => {
    await settingsAt(page); const seg = page.locator('.seg[data-ultra="locked"]'); assert.equal(await seg.locator('button[aria-pressed="true"]').textContent(), 'Retro Low'); assert.equal(await seg.locator('.u-lock').count(), 1); assert.match(await seg.innerText(), /Add-on/); assert.doesNotMatch(await seg.innerText(), /\$/);
    await shot(page, '1-settings-locked-390x844'); await seg.locator('button').nth(1).click(); const s = page.locator('.u-sheet'); await s.waitFor(); await page.waitForTimeout(400); const text = await s.innerText();
    assert.match(text, /Looks only/); assert.match(text, /Try it free for 3 minutes/); assert.match(text, /Restore purchases/); assert.match(text, /Ultra asks a lot of a phone[\s\S]*A paid add-on: \$9\.99 once, if it runs well here\.\s*Test mode · nothing is charged/, 'the warning, then what it costs, before the try is taken'); assert.doesNotMatch(text, /Buy ·|for good|longer view/); assert.equal(await s.getByRole('button', { name: /^Buy/ }).count(), 0); await shot(page, '2-sheet-first-390x844');
    assert.equal(await page.locator('.u-sheet img').evaluateAll((a) => a.every((i) => i.naturalWidth >= 800)), true);
  });
  await check('the free try starts a Free Drive in Ultra from the sheet', async () => {
    await page.getByRole('button', { name: /Try it free for 3 minutes/ }).click();
    await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar,.loading-screen') && !window.__game.switching, null, { polling: 500 }); await frames(page, 3);
    const d = await drawn(page); assert.deepEqual([d.quality, d.trying, d.allowed], ['ultra', true, false]); assert.ok(d.left <= 180 && d.left > 100, String(d.left)); assert.equal((await where(page)).mode, 'free'); return `${d.left.toFixed(1)} s left`;
  });
  await check('the try\'s seconds are the drive\'s: they run while it is driven and stand while it is paused', async () => {
    const a = (await drawn(page)).left; await frames(page, 4); const b = (await drawn(page)).left; assert.ok(b < a, `${a} ${b}`); await page.evaluate(() => window.__game.setPaused(true)); await page.waitForTimeout(3000); const c = (await drawn(page)).left; await page.waitForTimeout(3000); assert.equal((await drawn(page)).left, c); await page.evaluate(() => window.__game.setPaused(false));
  });
  await check('the end of the try: back on Retro Low in the same drive, no loading screen, fade or restart, and one quiet card', async () => {
    await put(page); await watch(page); const before = await where(page); await page.evaluate(() => { const l = window.__ultra.state().left; window.__ultra.spend(l + 1, false); });
    await page.locator('.ultra-end').waitFor(); await page.waitForTimeout(400); await still(page); await frames(page, 2); const d = await drawn(page), after = await where(page), w = await page.evaluate(() => window.__w);
    assert.deepEqual([d.quality, d.style, d.trying, d.saved], ['low', 'retro', false, 'ultra']); assert.deepEqual(w.seen, []); assert.equal(w.started, 0); assert.equal(after.mode, 'free'); assert.equal(after.paused, false); assert.ok(!after.over);
    assert.ok(Math.hypot(after.x - before.x, after.z - before.z) < 400 && after.v > 5, JSON.stringify([before, after])); await shot(page, '3-try-over-390x844'); return `the picture held ${Math.round(w.held)} ms while Retro Low was drawn (software rendering)`;
  });
  await check('from that card: the sheet, now with the price and Buy, over the same drive, paused', async () => {
    await page.locator('.ultra-end .btn').click(); const s = page.locator('.u-sheet'); await s.waitFor(); await page.waitForTimeout(400); const text = await s.innerText(); assert.match(text, /\$9\.99/); assert.match(text, /one payment, no subscription/); assert.match(text, /Test mode · nothing is charged/); assert.match(text, /The \$24\.99 Founder Edition includes it\./); assert.doesNotMatch(text, /for good|included free/i); assert.match(text, /13 and over\. Under 18, a parent or guardian says yes first/); assert.doesNotMatch(text, /Try it free|Carry on/); assert.equal((await where(page)).paused, true); await shot(page, '4-sheet-price-390x844');
  });
  await check('bought with the test card: Ultra at once, in place, in the drive the player was in', async () => {
    await page.locator('.u-sheet').getByRole('button', { name: /^Buy Ultra graphics/ }).click(); const c = page.locator('.store-sheet'); await c.waitFor();
    if (await c.locator('select').count()) { await c.getByLabel('Month', { exact: true }).selectOption('6'); await c.getByLabel('Year', { exact: true }).fill('1990'); await c.getByRole('button', { name: 'Continue' }).click(); await c.locator('input[type=email]').waitFor(); }
    if (await c.locator('input[type=email]').count()) { await c.locator('input[type=email]').fill('test@example.com'); await c.getByRole('button', { name: /sign-in link/ }).click(); }
    await c.getByLabel(/Card number/).waitFor(); await page.waitForTimeout(200); await shot(page, '5-checkout-390x844');
    await c.getByRole('checkbox').last().check(); await c.getByLabel(/Card number/).fill('4242 4242 4242 4242'); await c.getByLabel(/Expiry/).fill('12/39'); await c.getByLabel(/CVC/).fill('123'); await page.evaluate(() => { window.__w.held = 0; }); await c.getByRole('button', { name: /^Pay \$9\.99/ }).click();
    await c.getByText('yours to use').waitFor(); await still(page); const d = await drawn(page), w = await page.evaluate(() => window.__w); assert.deepEqual([d.quality, d.style, d.allowed], ['ultra', 'standard', true]); assert.deepEqual(w.seen, []); assert.equal(w.started, 0);
    await c.getByRole('button', { name: 'Done' }).click(); assert.equal(await page.locator('.u-sheet').count(), 0, 'nothing is left to say'); return `the picture held ${Math.round(w.held)} ms`;
  });
  await check('owned: Settings has the plain two-way choice, with no lock and no price, and either way is in place', async () => {
    await page.evaluate(() => window.__game.setPaused(true)); await settingsAt(page); const seg = page.locator('.seg[aria-label="Graphics"]'); assert.equal(await seg.getAttribute('data-ultra'), null); assert.doesNotMatch(await seg.innerText(), /\$/); assert.equal(await seg.locator('button[aria-pressed="true"]').textContent(), 'Ultra'); await shot(page, '6-settings-owned-390x844');
    await seg.getByRole('button', { name: 'Retro Low' }).click(); await still(page); assert.equal((await drawn(page)).quality, 'low'); await seg.getByRole('button', { name: 'Ultra' }).click(); await still(page); assert.equal((await drawn(page)).quality, 'ultra'); const w = await page.evaluate(() => window.__w); assert.deepEqual(w.seen, []); assert.equal(w.started, 0);
  });
  await check('a reload: still owned, still Ultra, and no second try; nothing threw', async () => {
    await page.reload(); await menu(page); const d = await drawn(page); assert.deepEqual([d.quality, d.allowed, d.left], ['ultra', true, 0]); assert.deepEqual(errors, []);
  });
  await P.ctx.close();
}
if (want('wide')) {
  const P = await boot({ size: SIDE, disk: { 'tsu.bench': BENCH('ultra') } }), { page } = P;
  await check('a phone on its side, one the graphics check passed: the price beside the lock, the sheet whole on the screen, no sideways scroll', async () => {
    await settingsAt(page); assert.match(await page.locator('.seg[data-ultra="locked"]').innerText(), /\$9\.99/); await shot(page, '1-settings-locked-844x390'); await page.locator('.seg[data-ultra="locked"] button').nth(1).click(); await page.locator('.u-sheet').waitFor(); await page.waitForTimeout(400); await shot(page, '4-sheet-price-844x390');
    const r = await page.evaluate(() => { const b = document.querySelector('.u-sheet').getBoundingClientRect(), a = [...document.querySelectorAll('.u-sheet button')].map((e) => { const q = e.getBoundingClientRect(); return [q.width, q.height, e.innerText || e.ariaLabel]; }); return { b: [b.left, b.top, b.right, b.bottom], w: innerWidth, h: innerHeight, sw: document.documentElement.scrollWidth, a }; });
    assert.ok(r.b[0] >= 0 && r.b[1] >= 0 && r.b[2] <= r.w && r.b[3] <= r.h, JSON.stringify(r.b)); assert.ok(r.sw <= r.w); for (const [w, h, t] of r.a) assert.ok(w >= 44 && h >= 44, `${t} ${w}x${h}`);
    await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.querySelector('.u-sheet')); assert.equal(await page.locator('.seg[aria-label="Graphics"]').count(), 1, 'Escape closes the sheet, not Settings');
  });
  await check('its try, ended on its side', async () => {
    await page.locator('.seg[data-ultra="locked"] button').nth(1).click(); await page.getByRole('button', { name: /Try it free for 3 minutes/ }).click(); await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar,.loading-screen') && !window.__game.switching, null, { polling: 500 }); await put(page); await frames(page, 2);
    await page.evaluate(() => { window.__ultra.spend(400, false); }); await page.locator('.ultra-end').waitFor(); await page.waitForTimeout(400); await still(page); await frames(page, 2); await shot(page, '3-try-over-844x390'); await page.locator('.ultra-end .u-no').click(); await page.waitForFunction(() => !document.querySelector('.ultra-end')); assert.equal((await where(page)).paused, false);
  });
  await P.ctx.close();
}
if (want('cant')) {
  await check('a game that closed once in Ultra: told so, its try still there, the price said and no Buy; put in the background first, nothing is held against the phone', async () => {
    let P = await boot({ disk: { 'tsu.gpuRisk': { quality: 'ultra', why: 'test', at: Date.now() } } }); let d = await drawn(P.page); assert.deepEqual([d.quality, d.fit, d.left], ['low', 'struggles', 180]);
    await settingsAt(P.page); await P.page.locator('.seg[data-ultra="locked"] button').nth(1).click(); const s = P.page.locator('.u-sheet'); await s.waitFor(); await P.page.waitForTimeout(400); const t = await s.innerText(); assert.match(t, /closed once while it drew Ultra[\s\S]*A paid add-on: \$9\.99 once/); assert.match(t, /Try it free for 3 minutes/); assert.equal(await s.getByRole('button', { name: /^Buy/ }).count(), 0); await shot(P.page, '7-closed-once-390x844');
    // the real page's own events: hidden while the mark is up, then killed (no pagehide is ever sent)
    const mark = await P.page.evaluate(() => { localStorage.setItem('tsu.gpuRisk', JSON.stringify({ quality: 'ultra', why: 'test', at: Date.now(), left: false })); Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange')); return JSON.parse(localStorage.getItem('tsu.gpuRisk')); }); assert.equal(mark.left, true); await P.ctx.close();
    P = await boot({ disk: { 'tsu.gpuRisk': mark } }); d = await drawn(P.page); assert.equal(d.fit, 'unchecked'); await P.ctx.close();
  });
  await check('a phone that can\'t run it: told so where the price would be, and there is no Buy, in Settings, the sheet or the Store', async () => {
    for (const [size, tag] of [[PHONE, '390x844'], [SIDE, '844x390']]) {
      const { ctx, page } = await boot({ size, disk: { 'tsu.gpuRisk': { quality: 'ultra', why: 'test', at: Date.now() }, 'tsu.ultraTry': { v: 1, spent: 0, crashes: 1, crashAt: '2026-12-22T00:00:00Z' }, 'tsu.bench': BENCH('ultra') } }), d = await drawn(page); assert.deepEqual([d.quality, d.fit], ['low', 'crashed'], 'the second time');
      await settingsAt(page); assert.doesNotMatch(await page.locator('.seg[data-ultra="locked"]').innerText(), /\$/); await page.locator('.seg[data-ultra="locked"] button').nth(1).click(); const s = page.locator('.u-sheet'); await s.waitFor(); await page.waitForTimeout(400); const t = await s.innerText(); assert.match(t, /ran out of graphics memory in Ultra, so we don.t sell it here/); assert.doesNotMatch(t, /\$|Buy|Try it/); await shot(page, `7-cant-run-it-${tag}`); await ctx.close();
    }
  });
}
if (want('founder')) {
  await check('the Store: the add-on\'s card; the Founder Edition says "Ultra graphics included", and tells a player who has Ultra so before they pay, at $24.99; a founder sees no price for Ultra anywhere', async () => {
    const uid = 'test-founder', at = '2026-12-22T00:00:00.000Z', row = (entitlement, sku) => ({ entitlement, sku, granted_at: at });
    const own = (items) => ({ 'ocu.store.owned': { [uid]: { items, at: 1 } }, 'ocu.store.age': { ok13: true }, 'ocu.store.session': { userId: uid, email: 'test@example.com', test: true, since: 1 }, 'tsu.bench': BENCH('ultra') });
    const openStore = async (page) => { await page.getByRole('button', { name: 'More', exact: true }).click(); await page.getByRole('button', { name: 'Store', exact: true }).click(); await page.locator('.store-ultra').waitFor(); };
    const card = async (page, sel, name) => { await page.locator(sel).scrollIntoViewIfNeeded(); await page.waitForTimeout(400); await shot(page, name); };
    // nobody's yet
    let P = await boot({ disk: own([]) }); await openStore(P.page); assert.match(await P.page.locator('.store-ultra').innerText(), /\$9\.99[\s\S]*Sold separately from the free game/); assert.match(await P.page.locator('.store-car.founder').innerText(), /Ultra graphics included[\s\S]*Founder Fire[\s\S]*emblem drawn from your number|Founder Fire[\s\S]*emblem drawn from your number[\s\S]*Ultra graphics included/); assert.equal(await P.page.locator('.store-includes').count(), 0); await card(P.page, '.store-ultra', '8-store-card-390x844'); await P.ctx.close();
    // Ultra by itself: told before paying
    P = await boot({ disk: own([row('graphics-ultra', 'ultra-graphics')]) }); assert.equal((await drawn(P.page)).quality, 'ultra'); await openStore(P.page); assert.doesNotMatch(await P.page.locator('.store-ultra').innerText(), /\$/); const f = P.page.locator('.store-car.founder'); assert.match(await f.innerText(), /already own Ultra graphics\. The Founder Edition includes that same Ultra, and its price stays \$24\.99/); await card(P.page, '.store-car.founder', '9-founder-card-has-ultra-390x844');
    const over = await f.evaluate((e) => { const k = [...e.children].map((c) => [c.className || c.tagName, c.getBoundingClientRect()]).filter(([, r]) => r.height); return k.flatMap(([n, a], i) => k.slice(i + 1).filter(([, b]) => a.bottom > b.top + 1 && b.bottom > a.top + 1).map(([m]) => n + ' over ' + m)); }); assert.deepEqual(over, [], 'nothing on the card is drawn over anything else'); await f.getByRole('button', { name: /^Buy/ }).click(); const c = P.page.locator('.store-sheet'); await c.waitFor(); assert.match(await c.innerText(), /Ultra graphics included/); assert.match(await c.locator('.store-includes').innerText(), /price stays \$24\.99/); await shot(P.page, '10-founder-checkout-has-ultra-390x844'); await P.ctx.close();
    // a founder from before the add-on: the car, the plaque and the paint, and no row for Ultra
    P = await boot({ disk: own(['car-oc-hyper', 'plaque-founder-edition', 'paint-oc-founder-silver'].map((e) => row(e, 'hypercar-founder'))) }); const d = await drawn(P.page); assert.deepEqual([d.quality, d.allowed], ['ultra', true]); await openStore(P.page); const u = await P.page.locator('.store-ultra').innerText(); assert.match(u, /Included with your Founder Edition/i); assert.doesNotMatch(u, /\$/); await card(P.page, '.store-ultra', '11-store-card-founder-390x844');
    await P.page.reload(); await menu(P.page); await settingsAt(P.page); const s = await P.page.locator('.seg[aria-label="Graphics"]').innerText(); assert.doesNotMatch(s, /\$/); assert.equal(await P.page.locator('.u-lock').count(), 0); await P.ctx.close();
  });
}
if (want('loss')) {
  const P = await boot(), { page } = P;
  await check('the picture lost with the sheet open: the "Graphics reset" card is over it, and the sheet is back when the picture is', async () => {
    await settingsAt(page); await page.locator('.seg[data-ultra="locked"] button').nth(1).click(); await page.locator('.u-sheet').waitFor(); await page.waitForTimeout(400);
    await page.evaluate(() => { window.__lose = window.__game.renderer.getContext().getExtension('WEBGL_lose_context'); window.__lose.loseContext(); });
    const c = page.locator('[aria-label="Graphics reset"]'); await c.waitFor(); await shot(page, '12-lost-over-sheet-390x844');
    assert.ok(await c.evaluate((e) => { const b = e.getBoundingClientRect(); return e.contains(document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2)); }), 'the card is behind the sheet');
    await page.evaluate(() => window.__lose.restoreContext()); await c.waitFor({ state: 'detached' }); assert.equal(await page.locator('.u-sheet').count(), 1);
  });
  await P.ctx.close();
}
if (want('trace')) {
  // (every run starts from the same car to the last field: placing one leaves the throttle, the slips and a few others as the menu's
  // drive had them, which differs from page to page by how long it ran)
  const starts = {};
  const run = async (settings) => {
      const { ctx, page } = await boot({ size: { width: 320, height: 240 }, touch: false, search: '', seed: true, settings: { ...settings, adaptive: false, density: 'moderate', time: 'day' } }), out = [];
      for (const mode of ['free', 'survival']) {
        // (no display frame runs, so the only clock is the drive's own steps)
        const r = await page.evaluate(async ({ mode, start }) => {
          const g = window.__game; g.hold(true); window.__seed(0x1234); await g.start(mode, 'I-405 North'); g.endIntro?.('test'); await g.warmIdle(); const m = g.findMain('I-405 North');
          const flat = (o) => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => typeof v === 'number' || typeof v === 'boolean')), nest = ['absP', 'ext', 'air', 'drift', 'proj', 'at'];
          start ??= { p: flat(g.phys), n: Object.fromEntries(nest.map((k) => [k, flat(g.phys[k])])), c: flat(g.input.c), h: flat(g.hyper) };
          Object.assign(g.phys, start.p); for (const k of nest) if (g.phys[k]) Object.assign(g.phys[k], start.n[k]); Object.assign(g.input.c, start.c); Object.assign(g.hyper, start.h); g.acc = 0; g.time = 100; g.steps = 0;
          g.placeCar(m, m.len * 0.2, 1, 30); await g.prebuild('Placing'); g.ev.loading(false); g.apLane = 1;
          window.__seed(0x51ed); g.traffic.reseed(5); g.traffic.fill(g.view()); const rows = [];
          for (let i = 0; i < 90; i++) { g.fastForward(1, { steer: i % 11 === 5 ? 0.12 : 0 }, 34); const s = g.stats; rows.push([s.x, s.z, s.v, s.score, g.pur?.heat ?? 0, g.pur?.t ?? 0, g.pur?.bust ?? 0, g.pur?.near ?? 0, g.overtakes, s.traffic, ...g.traffic.cars.slice(0, 12).flatMap((c) => [c.s, c.d, c.v])].map((v) => (typeof v === 'number' ? v : Number(v) || 0))); }
          const ahead = g.traffic.viewAhead; g.hold(false); return { q: g.settings.quality, mode: g.mode, rows, start, ahead };
        }, { mode, start: starts[mode] });
        starts[mode] ??= r.start; out.push(r);
      }
      await ctx.close(); return out;
  };
  const same = (retro, ultra) => { const said = []; for (const i of [0, 1]) { assert.deepEqual([retro[i].q, ultra[i].q], ['low', 'ultra']); const bad = retro[i].rows.findIndex((r, k) => r.some((v, j) => v !== ultra[i].rows[k][j])); assert.equal(bad, -1, `${retro[i].mode}: apart from second ${bad + 1} (traffic made up to ${retro[i].ahead} m ahead and ${ultra[i].ahead} m): ${JSON.stringify([retro[i].rows[bad]?.slice(0, 10), ultra[i].rows[bad]?.slice(0, 10)])}`); const l = retro[i].rows.at(-1); assert.ok(retro[i].rows.some((r) => r[2] > 20) && l.length > 20); said.push(`${retro[i].mode}: ${retro[i].rows.length} seconds, ${retro[i].rows.flat().length} numbers, end x ${l[0].toFixed(3)}, ${l[2].toFixed(3)} m/s, score ${l[3]}`); } return said.join('; '); };
  const RETRO = { quality: 'low', style: 'retro' }, ULTRA = { quality: 'ultra', style: 'standard' }, retro = await run(RETRO);
  await check('the same drive in both looks, number for number: the car, the traffic, the score, the heat and the police over 90 s of Free Drive and 90 s of Pursuit', async () => {
    const ultra = await run(ULTRA); writeFileSync(path.join(OUT, 'trace.json'), JSON.stringify({ retro, ultra }));
    return same(retro, ultra);
  });
}
await browser.close();
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
