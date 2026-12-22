// The neon menu (2026-12-22, owner's look B): every page has its tab and a named way back, everything the old menu held is
// still reachable, words are 12 px or more and 4.5:1, targets are 44 px, START RUN is in the first view, the picture behind
// Race is a still in the player's own paint (the live freeway isn't drawn under it), and reduced motion stops the rain.
//   node tests/menu-map.mjs [game.html] [out dir]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const game = path.resolve(process.argv[2] ?? process.env.GAME_HTML ?? 'dist/top-speed-ultra.html'), out = path.resolve(process.argv[3] ?? 'tests/out/menu-map');
mkdirSync(out, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const expect = (ok, msg) => { if (!ok) throw Error(msg); };
let bad = 0, n = 0;
const errors = [];
const check = async (name, fn) => { n++; const e0 = errors.length; try { const say = (await fn()) ?? ''; expect(errors.length === e0, `page error: ${errors[e0]}`); console.log(`ok   ${name}: ${say}`); } catch (e) { bad++; console.log(`FAIL ${name}: ${String(e?.message ?? e).slice(0, 1200)}`); } };
async function open(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, ...opts });
  await ctx.addInitScript(() => {
    if (!localStorage.getItem('tsu.settings')) localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'retro', look: 'ultra', v: 9, qualityChosen: true, adaptive: false, density: 'light', time: 'day', weather: 'clear', handling: 0.35, start: 'I-405 North' }));
    localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-12-22', rounds: [] }));
  });
  const page = await ctx.newPage(); page.setDefaultTimeout(120000);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(pathToFileURL(game).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.loading-screen'), null, { timeout: 900000, polling: 250 });
  return page;
}
const tab = async (page, t) => { await page.locator(`.nx-t [data-tab="${t}"]`).click(); await page.waitForTimeout(350); };
const at = (page) => page.evaluate(() => document.querySelector('.nx-t [aria-current="page"]')?.dataset.tab);
// words under 12 px or under 4.5:1 on the solid colour behind them (words over a picture are checked by eye), and buttons under 44 px
const audit = (page) => page.evaluate(() => {
  const rgb = (v) => (v.match(/[\d.]+/g) ?? []).map(Number), lum = (c) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const over = (a, b) => { const k = a[3] ?? 1; return [0, 1, 2].map((i) => a[i] * k + b[i] * (1 - k)); };
  const hidden = (e) => { for (let p = e; p; p = p.parentElement) { const s = getComputedStyle(p), r = p.getBoundingClientRect(); if (s.display === 'none' || s.visibility === 'hidden' || (r.width <= 2 && s.overflow !== 'visible') || p.classList.contains('sheet-ghost')) return true; } return false; };
  const small = [], dim = [], tiny = [];
  const roots = [...document.querySelectorAll('.overlay')].slice(-1).concat([...document.querySelectorAll('.nx-t')]);
  for (const root of roots) {
    for (const e of root.querySelectorAll('*')) {
      if (e.closest('svg') || ![...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()) || hidden(e)) continue;
      const s = getComputedStyle(e), px = parseFloat(s.fontSize), t = e.textContent.trim().slice(0, 28);
      if (px > 0 && px < 12) small.push(`${px} "${t}"`);
      let bg = null, layers = [], pic = false;
      for (let p = e; p; p = p.parentElement) { const q = getComputedStyle(p); if (q.backgroundImage !== 'none' && p !== root) pic = true; const b = rgb(q.backgroundColor); if (b.length && (b[3] ?? 1) > 0) { layers.push(b); if ((b[3] ?? 1) === 1) break; } if (p === root) break; }
      if (pic || e.closest('.mp-hero, .mp-loc, .mode-cell, .btn, .disabled, [disabled], [aria-disabled="true"], .paint-stage, .car-stage, .ur-hero, .pgx')) continue;
      bg = layers.reverse().reduce((b, a) => over(a, b), [3, 3, 8]);
      const f = over(rgb(s.color), bg), a = lum(f), b = lum(bg), k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      if (px > 0 && k < 4.5) dim.push(`${k.toFixed(1)} "${t}"`);
    }
    for (const e of root.querySelectorAll('button, a, select, summary')) { if (hidden(e)) continue; const r = e.getBoundingClientRect(); if (r.width && (r.height < 43.5 || r.width < 43.5) && !e.closest('p')) tiny.push(`${Math.round(r.width)}x${Math.round(r.height)} "${(e.getAttribute('aria-label') || e.textContent).trim().slice(0, 28)}"`); }
  }
  return { small: [...new Set(small)], dim: [...new Set(dim)], tiny: [...new Set(tiny)], side: document.documentElement.scrollWidth - innerWidth };
});
try {
  const page = await open();
  await check('five tabs, and each opens its page and says where you are', async () => {
    const want = { race: '.mp-home .btn.go', garage: '.panel.garage', driver: '.cast-grid', rewards: '.ur', more: '.mp-more' }, seen = [];
    const words = await page.locator('.nx-t button').allTextContents();
    expect(JSON.stringify(words.map((w) => w.trim())) === JSON.stringify(['Race', 'Garage', 'Driver', 'Rewards', 'More']), words.join());
    for (const [t, sel] of Object.entries(want)) { await tab(page, t); await page.waitForSelector(sel); expect(await at(page) === t, `${t}: the bar marks ${await at(page)}`); expect(!(await page.locator('.back').count()), `${t}: a Back button on a tab's own page`); seen.push(t); }
    await tab(page, 'race');
    return seen.join(', ');
  });
  await check('everything the old menu held is reachable, and Back names the tab it goes to', async () => {
    const got = [];
    await tab(page, 'more');
    const rows = await page.evaluate(() => [...document.querySelectorAll('.mp-more .nx-row')].map((r) => r.dataset.row));
    for (const k of ['activities', 'map', 'homes', 'profile', 'goals', 'cast', 'store', 'settings', 'feedback']) expect(rows.includes(k), `no ${k} in More (${rows})`);
    const step = async (from, open, sel, back) => {
      await tab(page, from); await open(); await page.waitForSelector(sel); await page.waitForTimeout(300);
      const b = await page.locator('.back').getAttribute('aria-label').catch(() => null);
      expect(b === `Back to ${back}`, `${sel}: Back says "${b}", not "Back to ${back}"`);
      expect((await at(page)) === back.toLowerCase(), `${sel}: the bar marks ${await at(page)}`);
      await page.locator('.back').click(); await page.waitForTimeout(300);
      expect((await at(page)) === back.toLowerCase() && !(await page.locator('.back').count()), `${sel}: Back did not land on ${back}`); got.push(sel);
    };
    await step('race', () => page.locator('.mp-loc').click(), '.grid.roads', 'Race');
    await step('race', () => page.locator('[data-pg="open-goals"]').click(), '[data-pg="passport"]', 'Race');
    await step('race', () => page.locator('.mp-pb').click(), '.panel.bests', 'Race');
    await step('more', () => page.locator('.mp-more [data-row="profile"] button').click(), '#pname', 'More');
    await step('more', () => page.locator('.mp-more [data-row="feedback"] button').click(), '.panel textarea', 'More');
    return `${rows.length} rows in More; ${got.length} pages with a named Back`;
  });
  // the way back (2026-12-22): Back, Done and Escape each land on the page you came from, and Back's words say which
  const where = () => page.evaluate(() => { const q = (s) => !!document.querySelector(s); return q('.worldmap') ? 'map' : q('.homes-page') ? 'homes' : q('.ur') ? 'rewards' : q('.store-panel') ? 'store' : document.querySelector('#nx').dataset.panel; });
  const land = async (want, how) => { await page.waitForTimeout(450); const w = await where(); expect(w === want, `${how}: landed on ${w}, not ${want}`); };
  const row = (k) => page.locator(`.sheet-body .mp-more [data-row="${k}"] button`).click();
  const backTo = async (sel, word, want, how) => { const b = page.locator(sel), t = `${(await b.getAttribute('aria-label')) ?? ''} ${(await b.textContent()) ?? ''}`; expect(t.includes(word), `${how}: Back says "${t.trim()}", not ${word}`); await b.click(); await land(want, how); };
  const row0 = async (t, sel) => { await tab(page, t); await page.locator(sel).first().click(); };
  const MAPB = '.worldmap .wm-side .btn:text-matches("^Back")';
  await check('Back, Done and Escape land where you came from: World Map, Homes, Settings, Goals, Profile, Store', async () => {
    const esc = async (want, how) => { await page.keyboard.press('Escape'); await land(want, how); };
    await tab(page, 'more'); await row('map'); await land('map', 'More > World Map'); await backTo(MAPB, 'More', 'more', 'More > World Map > Back');
    await row('map'); await land('map', 'map'); await esc('more', 'More > World Map > Escape');
    await row('homes'); await land('homes', 'homes'); await page.locator('.homes-page').getByRole('button', { name: 'On the map' }).first().click(); await land('map', 'Homes > On the map');
    await backTo(MAPB, 'Homes', 'homes', 'Homes > On the map > Back'); await backTo('.homes-page .nx-back', 'More', 'more', 'Homes > Back');
    await row('homes'); await land('homes', 'homes'); await esc('more', 'Homes > Escape');
    await row('settings'); await land('settings', 'settings'); await page.locator('.panel.settings .set-foot .done').click(); await land('more', 'More > Settings > Done');
    await row('settings'); await land('settings', 'settings'); await esc('more', 'More > Settings > Escape');
    await tab(page, 'race'); await page.locator('.mp-bar').getByRole('button', { name: 'Settings', exact: true }).click(); await land('settings', 'the top bar'); await page.locator('.panel.settings .set-foot .done').click(); await land('home', 'Race > Settings > Done');
    await row0('driver', '.nx-links [data-row="goals"]'); await land('goals', 'Driver > Goals'); expect(await at(page) === 'driver', `Goals from Driver marks ${await at(page)}`); await backTo('.back', 'Driver', 'cast', 'Driver > Goals > Back');
    await row0('driver', '.nx-links [data-row="profile"]'); await land('profile', 'Driver > Profile'); await page.locator('.panel [data-goals]').click(); await land('goals', 'Profile > Goals');
    await backTo('.back', 'Profile', 'profile', 'Profile > Goals > Back'); await backTo('.back', 'Driver', 'cast', 'Driver > Profile > Back');
    await tab(page, 'more'); for (const k of ['profile', 'feedback', 'goals', 'store']) { await row(k); await land(k, k); await esc('more', `More > ${k} > Escape`); }
    await row('store'); await land('store', 'store'); await backTo('.store-panel .nx-back', 'More', 'more', 'Store > Back');
    await tab(page, 'race'); await page.locator('.mp-carline').click(); await land('garage', 'Race > the car'); await backTo('.back', 'Race', 'home', 'Race > Garage > Back');
    await page.locator('.mp-carline').click(); await land('garage', 'garage'); await tab(page, 'driver'); await tab(page, 'garage'); expect(!(await page.locator('.back').count()), 'a tab tap kept the old way back');
  });
  await check('the phone\'s own Back steps the same way, and does nothing of ours once no page is open', async () => {
    const back = async (want, how) => { await page.evaluate(() => history.back()); await land(want, how); };
    await tab(page, 'more'); await row('profile'); await land('profile', 'profile'); await page.locator('.panel [data-goals]').click(); await land('goals', 'goals');
    await back('profile', 'Goals, phone Back'); await back('more', 'Profile, phone Back');
    const n0 = await page.evaluate(() => history.length);
    for (let i = 0; i < 4; i++) { await row('homes'); await land('homes', 'homes'); await page.locator('.homes-page .nx-back').click(); await land('more', 'Homes > Back'); }
    const n1 = await page.evaluate(() => history.length); expect(n1 <= n0 + 1, `the history grew from ${n0} to ${n1}`);
    await row('store'); await land('store', 'store'); await page.evaluate(() => { location.hash = 'store-terms'; }); await land('store', 'a # link in the Store is not Back');
    await page.evaluate(() => history.back()); await land('store', 'back off the # link'); await back('more', 'Store, phone Back');
    return `${n1} entries after nine pages`;
  });
  await check('on its side: the Wardrobe opens at its top and its Back can be tapped', async () => {
    await page.setViewportSize({ width: 844, height: 390 }); await tab(page, 'driver'); await page.locator('#wardrobe-open').click(); await page.waitForTimeout(600);
    const r = await page.evaluate(() => { const b = document.querySelector('.sheet-body .crumb-back'), q = b.getBoundingClientRect(), e = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return { top: document.querySelector('.sheet-scroll').scrollTop, hit: !!e?.closest('.crumb-back'), box: [q.left, q.top, q.width, q.height].map(Math.round) }; });
    await page.screenshot({ path: path.join(out, 'wardrobe-844.png') });
    expect(r.top === 0 && r.hit && r.box[3] >= 43.5, JSON.stringify(r));
    await page.keyboard.press('Escape'); await page.waitForTimeout(400); expect(!(await page.locator('.sheet-body .crumb-back').count()) && await where() === 'cast', 'Escape in the Wardrobe did not go to the character');
    await page.setViewportSize({ width: 390, height: 844 }); await tab(page, 'race');
    return `at ${r.box}`;
  });
  // (2026-12-22: More drew its rows before App had made them, and the whole menu went black)
  await check('every row in More opens its page, the menu still up behind it, and More opens again', async () => {
    const got = [];
    await tab(page, 'more'); await page.waitForSelector('.mp-more .nx-row');
    for (const k of await page.evaluate(() => [...document.querySelectorAll('.mp-more .nx-row:has(button)')].map((r) => r.dataset.row))) {
      await page.locator(`.mp-more [data-row="${k}"] button`).click(); await page.waitForTimeout(500);
      const r = await page.evaluate(() => ({ up: !!document.querySelector('#root > *'), more: !!document.querySelector('.mp-more'), said: (([...document.querySelectorAll('.overlay')].pop())?.textContent ?? '').trim().length }));
      expect(r.up && !r.more && r.said > 20, `${k}: ${JSON.stringify(r)}`); got.push(k);
      if (!(await page.locator('.nx-t').count())) { await page.keyboard.press('Escape'); await page.waitForTimeout(400); }
      if (!(await page.locator('.nx-t').count())) await page.locator('.overlay button').filter({ hasText: /^(Done|Close|Menu|Back|‹.*)$/ }).first().click();
      await tab(page, 'more'); await page.waitForSelector('.mp-more .nx-row');
    }
    return got.join(', ');
  });
  await check('Race: the picked car stands first in the strip, the others you do not have are dimmed; each mode says its line inside its card', async () => {
    await tab(page, 'race');
    const r = await page.evaluate(() => {
      const cars = [...document.querySelectorAll('.mp-car')], op = (c) => Number(getComputedStyle(c.querySelector('.mp-car-img > *')).opacity);
      const inside = [...document.querySelectorAll('.mode-cell')].map((c) => { const a = c.getBoundingClientRect(), t = c.querySelector('.mode-text').getBoundingClientRect(); return t.bottom <= a.bottom && t.top >= a.top; });
      return { first: cars[0].dataset.car, on: cars[0].getAttribute('aria-checked'), drives: window.__game.carId, dim: cars.filter((c) => c.classList.contains('locked')).every((c) => op(c) < 0.7), lit: op(cars[0]), inside, tick: getComputedStyle(document.querySelector('.mode-cell.on .mode-check')).display };
    });
    expect(r.first === r.drives && r.on === 'true' && r.dim && r.lit === 1 && r.inside.every(Boolean) && r.tick !== 'none', JSON.stringify(r));
  });
  await check('Rewards opens on its tab, the Store from More, and Rewards again from there', async () => {
    await tab(page, 'more'); await page.locator('[data-row="store"] button').click(); await page.waitForSelector('.store-panel');
    expect(await at(page) === 'more', `the Store from More marks ${await at(page)}`);
    await tab(page, 'rewards'); await page.waitForSelector('.ur'); expect(await at(page) === 'rewards', await at(page));
    expect(!(await page.locator('[data-ultra-back]').count()), 'a Back button on the Rewards tab\'s own page');
    await tab(page, 'race'); expect(!(await page.locator('.ur, .store-panel').count()), 'the Store stayed up');
  });
  await check('the picture on Race: the player\'s car in the player\'s paint, and the live freeway isn\'t drawn under it', async () => {
    const read = () => page.evaluate(() => ({ car: document.querySelector('.nx-street').dataset.car, drives: window.__game.carId, paint: getComputedStyle(document.querySelector('.nx-ride')).getPropertyValue('--paint').trim(), covered: window.__game.isCovered, pics: [...document.querySelectorAll('.nx-street img')].every((i) => i.complete && i.naturalWidth > 300) }));
    const a = await read(); expect(a.car === a.drives && a.covered && a.pics, JSON.stringify(a));
    await page.evaluate(() => window.__updateSettings({ paints: { 'rossini-gt': 0x1d4f9c } })); await page.waitForTimeout(200);
    const b = await read(); expect(b.paint === '#1d4f9c', `repainted: ${JSON.stringify(b)}`);
    await page.evaluate(() => window.__updateSettings({ paints: {} }));
    return `${a.car} in ${a.paint}; repainted ${b.paint} at once`;
  });
  await check('START RUN is in the first view, clear of the tab bar, in both modes at five sizes; the page never scrolls sideways', async () => {
    const got = [];
    for (const [w, h] of [[390, 844], [375, 667], [390, 715], [844, 390], [1280, 720]]) {
      await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(300);
      for (const m of ['pursuit', 'free']) {
        await page.locator(`.mode-cell.${m} .mode`).click();
        const r = await page.evaluate(() => { document.querySelector('.sheet-scroll').scrollTop = 0; const g = document.querySelector('.btn.go').getBoundingClientRect(), t = document.querySelector('.nx-t').getBoundingClientRect(); return { go: [g.top, g.bottom, g.left].map(Math.round), tabs: [t.top, t.right].map(Math.round), vh: innerHeight, side: document.documentElement.scrollWidth - innerWidth, hit: !!document.elementFromPoint(g.left + g.width / 2, g.bottom - 4)?.closest('.btn.go') }; });
        const rail = r.tabs[1] < 120, clear = rail ? r.go[1] <= r.vh && r.go[2] >= r.tabs[1] : r.go[1] <= r.tabs[0] - 4;
        expect(clear && r.hit && r.side <= 0, `${w}x${h} ${m}: ${JSON.stringify(r)}`); got.push((rail ? r.vh : r.tabs[0]) - r.go[1]);
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    return `${Math.min(...got)} to ${Math.max(...got)} px to spare`;
  });
  for (const t of ['race', 'garage', 'driver', 'rewards', 'more']) await check(`${t}: words 12 px or more and 4.5:1, targets 44 px`, async () => {
    await tab(page, t); await page.waitForTimeout(700);
    const r = await audit(page); await page.screenshot({ path: path.join(out, `${t}.png`) });
    expect(!r.small.length && !r.dim.length && !r.tiny.length && r.side <= 0, JSON.stringify(r));
  });
  await check('Start leaves the menu: the scene is drawn again and the tab bar is gone', async () => {
    await tab(page, 'race'); await page.locator('.btn.go').click();
    await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu, .loadbar'), null, { timeout: 600000, polling: 100 });
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({ covered: window.__game.isCovered, tabs: document.querySelectorAll('.nx-t').length }));
    expect(!r.covered && r.tabs === 0, JSON.stringify(r));
  });
  await check('paused Settings on its side: nothing shows through the foot, and the rows stop above it', async () => {
    await page.setViewportSize({ width: 844, height: 390 }); await page.evaluate(() => window.__game.setPaused(true)); await page.waitForSelector('.panel.paused');
    await page.locator('.panel.paused').getByRole('button', { name: 'Settings', exact: true }).click(); await page.waitForSelector('.panel.settings'); await page.waitForTimeout(500);
    const r = await page.evaluate(() => { const b = (q) => { const x = document.querySelector('.panel.settings ' + q).getBoundingClientRect(); return [x.top, x.bottom].map(Math.round); }; return { foot: b('.set-foot'), card: Math.round(document.querySelector('.panel.settings').getBoundingClientRect().bottom), rail: b('.s-rail'), main: b('.s-main'), ground: getComputedStyle(document.querySelector('.set-foot')).backgroundColor }; });
    await page.screenshot({ path: path.join(out, 'paused-settings-844.png') });
    expect(r.rail[1] <= r.foot[0] + 1 && r.main[1] <= r.foot[0] + 1 && r.foot[1] <= r.card + 1 && /^rgb\(/.test(r.ground), JSON.stringify(r));
    await page.locator('.panel.settings .set-foot .done').click(); await page.waitForSelector('.panel.paused');
    return JSON.stringify(r);
  });
  await page.context().close();
  const calm = await open({ reducedMotion: 'reduce' });
  await check('reduced motion: nothing on the Race page moves', async () => {
    const r = await calm.evaluate(() => document.querySelector('#nx').getAnimations({ subtree: true }).filter((a) => a.playState === 'running').map((a) => a.animationName ?? 'transition'));
    expect(r.length === 0, r.join());
  });
  await check('no page errors', () => { expect(!errors.length, errors.slice(0, 3).join(' | ')); });
} finally { await browser.close(); }
console.log(`${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
