// Every sheet that opens from inside another one (2026-12-22): it is in front, a tap on each of its controls lands on it, and
// closing it (its button, Escape, the phone's Back) goes back to where it came from. And the driving HUD with the police
// radio's line, the closed lanes, the "too slow" tag and the End-of-try card: none lies over another or off the screen.
//   node tests/menu-layers.mjs <game.html> <pictures dir> <390x844|844x390> [ultra,store,homes,founder,hud,end]
import { chromium } from 'playwright'; import { pathToFileURL } from 'node:url'; import { mkdirSync } from 'node:fs';
const [file, out, size, part = 'all'] = process.argv.slice(2), [w, h] = size.split('x').map(Number); mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0; const say = (ok, n, t = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', n, t); };
const at = '2026-12-22T00:00:00.000Z', row = (entitlement, sku) => ({ entitlement, sku, granted_at: at });
async function boot(disk = {}, search = '?ultra=locked') {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); p.setDefaultTimeout(60000); p.on('pageerror', (e) => say(false, 'page error', String(e)));
  await ctx.addInitScript((d) => { if (sessionStorage.t) return; sessionStorage.t = '1'; localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: 'low', style: 'retro', qualityChosen: true, adaptive: false, density: 'light', time: 'day', weather: 'clear', start: 'I-405 North' })); for (const [k, v] of Object.entries(d)) localStorage.setItem(k, JSON.stringify(v)); }, disk);
  await p.goto(pathToFileURL(file).href + search); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.loadbar,.loading-screen'), null, { timeout: 200000, polling: 300 });
  return { ctx, p };
}
// all visible controls of `sel`, scrolled to: is the control itself what a tap in its middle would hit; small ones and ones off the screen too
const audit = async (p, sel, name) => {
  await p.waitForTimeout(500);
  const r = await p.evaluate(async (sel) => { const R = [...document.querySelectorAll(sel)].at(-1); if (!R) return ['no ' + sel]; const bad = [];
    for (const e of R.querySelectorAll('button, input, select, a[href], [role="switch"], [role="checkbox"]')) { if (!e.checkVisibility?.({ visibilityProperty: true, opacityProperty: true })) continue; if (e.disabled) continue;
      e.scrollIntoView({ block: 'center' }); await new Promise((f) => requestAnimationFrame(f)); const q = (e.closest('label') ?? e).getBoundingClientRect(); const n = (e.getAttribute('aria-label') || e.textContent || e.type).trim().slice(0, 40);
      if (!q.width) continue; const x = (q.left + q.right) / 2, y = (q.top + q.bottom) / 2; if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) { bad.push(`${n}: off the screen ${x | 0},${y | 0}`); continue; }
      const t = document.elementFromPoint(x, y); if (!(t && (e.contains(t) || t.contains(e) && t.closest('label') || e.closest('label')?.contains(t)))) bad.push(`${n}: under ${t?.className || t?.tagName}`);
      if (q.height < 43.5 && !(e.tagName === 'A' && getComputedStyle(e).display === 'inline')) bad.push   /* (a link inside a sentence is as tall as its line) */ (`${n}: ${q.height.toFixed(0)} px high`); if (q.left < -0.5 || q.right > innerWidth + 0.5) bad.push(`${n}: cut at the side`); }
    if (document.documentElement.scrollWidth > innerWidth) bad.push('sideways scroll'); return bad; }, sel);
  await p.evaluate((sel) => { const R = [...document.querySelectorAll(sel)].at(-1); R && [R, ...R.querySelectorAll('*')].forEach((e) => { if (e.scrollTop) e.scrollTop = 0; }); }, sel);
  await p.screenshot({ path: `${out}/${name.replace(/\W+/g, '-')}-${size}.png` }); say(!r.length, `${name}: in front, every control can be tapped`, r.join(' | '));
};
const gone = async (p, sel, name, back) => { await p.waitForTimeout(450); const r = await p.evaluate(([a, b]) => [document.querySelectorAll(a).length, !b || !!document.querySelector(b)], [sel, back]); say(r[0] === 0 && r[1], `${name}: closes, back to ${back ?? 'the page'}`, r.join(',')); };
const tap = (p, s) => p.locator(s).last().click();
const more = async (p) => { await tap(p, '.nx-t [data-tab="more"]'); await p.waitForTimeout(500); };
const bench = { v: 1, quality: 'ultra', scale: 1, target: 60, at: '2026-12-21', rounds: [] };
const run = async (n, f) => { if (part !== 'all' && !part.split(',').includes(n)) return; try { await f(); } catch (e) { say(false, n + ': stopped', String(e).slice(0, 400)); } };
const graphics = async (p) => { await p.locator('button[aria-label="Settings"]:visible').first().click(); const t = p.locator('.s-tab:has-text("Graphics"):visible'); if (await t.count()) await t.click(); await p.locator('.seg[data-ultra="locked"]').waitFor(); };
await run('ultra', async () => { const { ctx, p } = await boot({ 'tsu.bench': bench }); await graphics(p); await audit(p, '.panel.settings', 'Settings with Ultra locked');
  await p.locator('.seg[data-ultra="locked"] button').nth(1).click(); await audit(p, '.ultra-ov', 'the Ultra sheet');
  await p.locator('.u-restore').click(); await p.waitForTimeout(600); await audit(p, '.ultra-ov', 'Ultra sheet, restore: the age question'); 
  const sheet = p.locator('.u-sheet'); if (await sheet.locator('select').count()) { await sheet.locator('select').selectOption('6'); await sheet.locator('input[inputmode=numeric]').fill('1990'); await sheet.getByRole('button', { name: 'Continue' }).click(); await audit(p, '.ultra-ov', 'Ultra sheet, restore: sign in'); }
  await sheet.getByRole('button', { name: /^Buy Ultra/ }).click(); await audit(p, '.store-sheet', 'Ultra checkout from its sheet');
  await p.keyboard.press('Escape'); await gone(p, '.store-sheet', 'checkout, Escape', '.u-sheet');
  await p.goBack(); await gone(p, '.u-sheet', 'the Ultra sheet, the phone\'s Back', '.panel.settings'); await p.locator('.seg[data-ultra="locked"] button').nth(1).click(); await p.locator('.u-sheet').waitFor();
  await tap(p, '.u-x'); await gone(p, '.u-sheet', 'the Ultra sheet', '.panel.settings'); await ctx.close(); });
await run('store', async () => { const { ctx, p } = await boot({ 'tsu.bench': bench }); await more(p); await p.getByRole('button', { name: 'Store', exact: true }).click(); await audit(p, '.overlay.store', 'the Store');
  await p.evaluate(() => window.__store.open('hypercar-founder')); await audit(p, '.store-sheet', 'checkout: the age question'); const c = p.locator('.store-sheet');
  await c.locator('select').first().selectOption('6'); await c.locator('input[inputmode=numeric]').first().fill('2010'); await c.getByRole('button', { name: 'Continue' }).click(); await audit(p, '.store-sheet', 'checkout: sign in');
  await c.locator('input[type=email]').fill('test@example.com'); await c.getByRole('button', { name: /sign-in link/ }).click(); await c.getByRole('checkbox').first().waitFor(); await audit(p, '.store-sheet', 'checkout: card and a parent says yes');
  await c.getByRole('button', { name: 'Cancel' }).last().click(); await gone(p, '.store-sheet', 'the checkout', '.overlay.store');
  for (const [n, f] of [['Escape', () => p.keyboard.press('Escape')], ['the phone\'s Back', () => p.goBack()]]) { await p.evaluate(() => window.__store.open('hypercar-founder')); await c.waitFor(); await f(); await gone(p, '.store-sheet', `the checkout, ${n}`, '.overlay.store'); }
  const u = p.locator('.store-ultra button').first(); if (await u.count()) { const t = await u.innerText(); await u.click(); await audit(p, '.ultra-ov, .store-sheet', `from the Store's Ultra card (${t.trim()})`); }
  await ctx.close(); });
await run('homes', async () => { const { ctx, p } = await boot(); await more(p); await p.getByRole('button', { name: 'Homes', exact: true }).click(); await audit(p, '.homes-page', 'Homes');
  await p.locator('.home-list').getByRole('button', { name: 'On the map' }).first().click(); await audit(p, '.worldmap', 'World Map from Homes'); await p.keyboard.press('Escape'); await gone(p, '.worldmap', 'World Map from Homes', '.homes-page');
  await p.keyboard.press('Escape'); await gone(p, '.homes-page', 'Homes', '.mp-more'); await ctx.close(); });
await run('founder', async () => { const uid = 'test-founder'; const { ctx, p } = await boot({ 'ocu.store.owned': { [uid]: { items: ['car-oc-hyper', 'plaque-founder-edition', 'paint-oc-founder-silver', 'graphics-ultra'].map((e) => row(e, 'hypercar-founder')), at: 1 } }, 'ocu.store.age': { ok13: true }, 'ocu.store.session': { userId: uid, email: 'test@example.com', test: true, since: 1 } }, '?ultra=locked&owner=0');
  await p.locator('button[aria-label="Settings"]:visible').first().click(); const t = p.locator('.s-tab:has-text("Graphics"):visible'); if (await t.count()) await t.click(); const sw = p.getByRole('switch', { name: 'Founder flames' }); say(await sw.count() === 1, 'the Founder flames toggle is there');
  await sw.scrollIntoViewIfNeeded(); await p.screenshot({ path: `${out}/founder-flames-${size}.png` }); await audit(p, '.panel.settings', 'Settings with Founder flames'); const a = await sw.isChecked(); await sw.click(); await p.waitForTimeout(200); say(await sw.isChecked() !== a && await p.evaluate(() => JSON.parse(localStorage['tsu.settings']).founderFlames) === !a, 'Founder flames switches and is kept'); await ctx.close(); });
// the driving HUD with its new lines, all at once
const hud = async (p, name) => { await p.waitForTimeout(700); const r = await p.evaluate(() => { const box = (s) => [...document.querySelectorAll(s)].filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 2).map((e) => { const q = e.getBoundingClientRect(); return [s, q.left, q.top, q.right, q.bottom]; });
    const all = ['.heat-radio', '.heat-haz', '.ultra-end', '.hud-heat', '.hud-plate', '.hud-rear', '.hud-map', '.hud-floor[data-under]', '.pc-dock', '.hud-card', '.pedal', '.nx-steer', '.touch button', '.tbtn', '.hud-ability', '.hud-bests', '.notices > *'].flatMap(box), bad = [];
    for (const q of all) if (q[1] < -1 || q[2] < -1 || q[3] > innerWidth + 1 || q[4] > innerHeight + 1) bad.push(`${q[0]} off the screen ${q.slice(1).map(Math.round)}`);
    for (const a of all.filter((q) => /radio|haz|ultra-end|hud-heat/.test(q[0]))) for (const c of all) { if (a === c || (a[0] === '.heat-haz' && c[0] === '.hud-heat') || (a[0] === '.hud-heat' && c[0] === '.heat-haz')) continue; const x = Math.min(a[3], c[3]) - Math.max(a[1], c[1]), y = Math.min(a[4], c[4]) - Math.max(a[2], c[2]); if (x > 1 && y > 1) bad.push(`${a[0]} over ${c[0]} by ${x | 0}x${y | 0}`); }
    return { bad, all: all.map((q) => q[0] + ' ' + q.slice(1).map(Math.round).join(',')) }; });
  await p.screenshot({ path: `${out}/${name.replace(/\W+/g, '-')}-${size}.png` }); say(!r.bad.length && r.all.length > 3, name, r.bad.join(' | ')); console.log('   ', r.all.join(' · ')); };
await run('hud', async () => { const { ctx, p } = await boot({ 'tsu.bench': bench });
  // (2026-12-23: the chosen tile's ring was a masked gradient; on the owner's iPhone the mask failed and it covered the picture)
  const ring = await p.evaluate(() => ['.mp-car.on', '.mode-cell.on'].map((q) => { const c = getComputedStyle(document.querySelector(q), '::after'); return [c.zIndex, c.webkitMaskImage]; })); say(ring.every((r) => r[0] === '-1' && r[1] === 'none'), 'the chosen tiles: their ring lies under the picture, with no mask', JSON.stringify(ring));
  await p.locator('.mode-cell.pursuit > [role="radio"]').click(); await p.getByRole('button', { name: /^Start (run|pursuit)$/ }).click(); await p.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar,.loading-screen'), null, { timeout: 200000, polling: 300 });
  await p.evaluate(() => { const g = window.__game; g.skipIntro?.(); g.endRun = () => { g.over = false; }; const o = g.ev.hud; window.__put = null; g.ev.hud = (h) => o(h.pursuit && window.__put ? { ...h, pursuit: { ...h.pursuit, ...window.__put } } : h); }); await p.waitForTimeout(4000);
  const long = 'Dispatch: roadblock at the next overpass, all units hold the two right lanes';
  await p.evaluate((radio) => { window.__put = { radio, haz: { kind: 'block', lanes: '11011', left: false, dist: 200, secs: 6 }, floorGrace: -1, bust: 0 }; }, long); await hud(p, 'Pursuit: radio line and closed lanes');
  await p.evaluate(() => { window.__put = { ...window.__put, floorUnder: true, floorGrace: 4, bust: 0.4 }; }); await hud(p, 'Pursuit: radio, lanes, and too slow');
  await p.evaluate(() => { window.__game.input.c.lookBack = true; }); await hud(p, 'Pursuit: the same, looking back'); await ctx.close(); });
await run('end', async () => { const { ctx, p } = await boot({ 'tsu.bench': bench }); await graphics(p); await p.locator('.seg[data-ultra="locked"] button').nth(1).click(); await p.getByRole('button', { name: /Try it free/ }).click(); await p.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar,.loading-screen') && !window.__game.switching, null, { timeout: 400000, polling: 300 });
  await p.waitForTimeout(1500); await p.evaluate(() => window.__ultra.spend(400, false)); await p.locator('.ultra-end').waitFor({ timeout: 200000 }); await p.waitForFunction(() => !window.__game.switching, null, { timeout: 200000 }); await hud(p, 'the End-of-try card over the drive'); await audit(p, '.ultra-end', 'End-of-try card');
  await p.locator('.ultra-end .btn').click(); await audit(p, '.ultra-ov', 'Ultra sheet over the drive'); await tap(p, '.u-x'); await gone(p, '.u-sheet', 'Ultra sheet over the drive', '.pause-ov, .hud-plate'); await ctx.close(); });
await b.close(); console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
