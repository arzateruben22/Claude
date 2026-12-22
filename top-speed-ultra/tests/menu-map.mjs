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
const check = async (name, fn) => { n++; try { console.log(`ok   ${name}: ${(await fn()) ?? ''}`); } catch (e) { bad++; console.log(`FAIL ${name}: ${String(e?.message ?? e).slice(0, 1200)}`); } };
const errors = [];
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
  await check('Rewards opens on its tab, the Store from More, and Rewards again from there', async () => {
    await tab(page, 'more'); await page.locator('[data-row="store"] button').click(); await page.waitForSelector('.store-panel');
    expect(await at(page) === 'more', `the Store from More marks ${await at(page)}`);
    await tab(page, 'rewards'); await page.waitForSelector('.ur'); expect(await at(page) === 'rewards', await at(page));
    await tab(page, 'race'); expect(!(await page.locator('.ur, .store-panel').count()), 'the Store stayed up');
  });
  await check('the picture on Race: the player\'s car in the player\'s paint, and the live freeway isn\'t drawn under it', async () => {
    const read = () => page.evaluate(() => ({ car: document.querySelector('.nx-street').dataset.car, drives: window.__game.carId, paint: getComputedStyle(document.querySelector('.nx-ride')).getPropertyValue('--paint').trim(), covered: window.__game.isCovered, pics: [...document.querySelectorAll('.nx-street img')].every((i) => i.complete && i.naturalWidth > 300) }));
    const a = await read(); expect(a.car === a.drives && a.covered && a.pics, JSON.stringify(a));
    await page.evaluate(() => window.__updateSettings({ paints: { 'rossini-gt': 0x123456 } })); await page.waitForTimeout(200);
    const b = await read(); expect(b.paint === '#123456', `repainted: ${JSON.stringify(b)}`);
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
