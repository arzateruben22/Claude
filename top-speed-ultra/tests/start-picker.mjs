// The start picker and Go to (2026-12-23, owner: "Maker this more organized as well too"): every start and every
// carriageway's exits can still be reached and set exactly what they set before, each freeway is shown once, and the
// pages hold at five sizes: words 12 px or more and 4.5:1, targets 44 px, nothing wider than its panel, the last row clear of the bar.
//   node tests/start-picker.mjs [game.html] [--out=dir for pictures]
import { chromium } from 'playwright';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const file = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? process.env.GAME_HTML ?? 'dist/top-speed-ultra.html'), out = arg('out') && path.resolve(arg('out'));
if (out) mkdirSync(out, { recursive: true });
// the freeway starts as the game's source has them, so one dropped from the page is noticed
const src = readFileSync(new URL('../src/game/settings.ts', import.meta.url), 'utf8');
const QUICK = [...src.slice(src.indexOf('export const STARTS')).split('\n];')[0].matchAll(/label: '([^']+)'/g)].map((m) => m[1]);
const PLACES = ['Diamond Boulevard', "Vega & Vinnie's", 'Orangewood Studio'].map((s) => 'Anaheim: ' + s);
const STREETS = ['Platinum Triangle', 'Harbor Blvd', 'La Palma Ave', 'Euclid St', 'Brookhurst St'].map((s) => 'Anaheim: ' + s);
const CITY = src.slice(src.indexOf('export const CITY_STARTS'), src.indexOf('export const STARTS')).match(/x: |\.\.\.LOT_START|\.\.\.BAR_AISLE/g).length;
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const expect = (ok, msg) => { if (!ok) throw Error(msg); };
const same = (a, b, what) => expect(JSON.stringify(a) === JSON.stringify(b), `${what}: ${JSON.stringify(a)}, not ${JSON.stringify(b)}`);
let bad = 0, n = 0;
const errors = [];
const check = async (name, fn) => { n++; const e0 = errors.length; try { const say = (await fn()) ?? ''; expect(errors.length === e0, `page error: ${errors[e0]}`); console.log(`ok   ${name}: ${say}`); } catch (e) { bad++; console.log(`FAIL ${name}: ${String(e?.message ?? e).slice(0, 1500)}`); } };
const SIZES = [[390, 844], [375, 667], [844, 390], [1440, 900], [320, 568]], SHOTS = SIZES.slice(0, 3);

// words under 12 px or 4.5:1, targets under 44 px, text cut or running out of its box, anything wider than its panel, and the end of the scroll
const audit = (page) => page.evaluate(() => {
  const rgb = (v) => (v.match(/[\d.]+/g) ?? []).map(Number), lum = (c) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const over = (a, b) => { const k = a[3] ?? 1; return [0, 1, 2].map((i) => a[i] * k + b[i] * (1 - k)); };
  const panel = document.querySelector('.panel:has(.sp)'), P = panel.getBoundingClientRect(), bad = [], hid = (e) => !!e.closest('.sp-sr') || !e.checkVisibility();
  for (const e of panel.querySelectorAll('*')) {
    if (e.closest('svg') || hid(e)) continue;
    const r = e.getBoundingClientRect(), t = e.textContent.trim().slice(0, 30);
    if (r.left < P.left - 0.5 || r.right > P.right + 0.5) bad.push(`wider than the panel: ${e.className} "${t}"`);
    if (![...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())) continue;
    const s = getComputedStyle(e), px = parseFloat(s.fontSize);
    if (px < 12) bad.push(`${px} px "${t}"`);
    if (e.scrollWidth > e.clientWidth + 1 && s.display !== 'inline') bad.push(`cut "${t}"`);
    const b = e.closest('button'); if (b) { const q = b.getBoundingClientRect(); if (r.top < q.top - 0.5 || r.bottom > q.bottom + 0.5 || r.right > q.right + 0.5) bad.push(`out of its button "${t}"`); }
    const layers = []; for (let p = e; p; p = p.parentElement) { const q = getComputedStyle(p), g = q.backgroundImage.match(/rgba?\([^)]+\)/g); if (g && p.matches('.sp *')) layers.push(rgb(g[0])); const c = rgb(q.backgroundColor); if (c.length && (c[3] ?? 1) > 0) { layers.push(c); if ((c[3] ?? 1) === 1) break; } if (p === panel) break; }
    if (e.closest('.btn')) continue;
    const bg = layers.reverse().reduce((b, a) => over(a, b), [3, 3, 8]), a = lum(over(rgb(s.color), bg)), c = lum(bg), k = (Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05);
    if (k < 4.5) bad.push(`${k.toFixed(1)}:1 "${t}"`);
  }
  // Go to's Back is whole at the top of the scroll as well as at its end (below)
  if (panel.querySelector(':scope > .sp-goto') && !panel.closest('.sheet-scroll')) for (const b of panel.querySelectorAll(':scope > .row .btn')) { const r = b.getBoundingClientRect(); if (r.bottom > innerHeight - 12) bad.push(`"${b.textContent}" ends at ${Math.round(r.bottom)} of ${innerHeight} before any scroll`); }
  // a direction's words stay 6 px off the line before its exit button
  for (const b of panel.querySelectorAll('.sp-exit')) { const x = b.getBoundingClientRect().left; for (const t of b.previousElementSibling.querySelectorAll('b, small')) { if (!t.checkVisibility()) continue; const g = document.createRange(); g.selectNodeContents(t); const r = g.getBoundingClientRect(); if (r.right > x - 5.5) bad.push(`"${t.textContent}" is ${(x - r.right).toFixed(1)} px from the line`); } }
  for (const e of panel.querySelectorAll('button')) { const r = e.getBoundingClientRect(); if (r.width < 43.5 || r.height < 43.5) bad.push(`${Math.round(r.width)}x${Math.round(r.height)} "${e.getAttribute('aria-label') ?? e.textContent}"`); if (!(e.getAttribute('aria-label') ?? e.textContent).trim()) bad.push('a button with no name'); }
  // the shields stand in one column
  const mid = [...panel.querySelectorAll('.sp-road > .shield')].map((e) => { const r = e.getBoundingClientRect(); return r.left + r.width / 2; });
  if (mid.length && Math.max(...mid) - Math.min(...mid) > 0.6) bad.push('shields out of line');
  if (document.documentElement.scrollWidth > innerWidth) bad.push('the page scrolls sideways');
  const box = panel.closest('.sheet-scroll') ?? panel.closest('.overlay'); box.scrollTop = 1e6;
  const last = [...panel.querySelectorAll('button')].pop(), q = last.getBoundingClientRect(), bar = document.querySelector('.nx-t')?.getBoundingClientRect(), rail = bar && bar.right < 120;
  const floor = bar && !rail ? bar.top : innerHeight; if (q.bottom > floor - 4) bad.push(`the last row ends at ${Math.round(q.bottom)}, the bar is at ${Math.round(floor)}`);
  const hit = document.elementFromPoint(q.left + q.width / 2, q.bottom - 6); if (!last.contains(hit)) bad.push('the last row is covered');
  const tall = [...panel.querySelectorAll('.sp-road')].map((e) => e.getBoundingClientRect().height); if (tall.length && Math.max(...tall) - Math.min(...tall) > 2) bad.push(`rows of different heights: ${[...new Set(tall.map(Math.round))]}`);
  const tabs = panel.querySelector('.sp-tabs'); if (tabs) { const r = tabs.getBoundingClientRect(), e = document.elementFromPoint(r.left + 30, r.top + r.height / 2); if (!tabs.contains(e)) bad.push('the switch left the view'); }
  box.scrollTop = 0;
  return [...new Set(bad)];
});
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: out ? 2 : 1, reducedMotion: 'reduce' });
  await ctx.addInitScript(() => {
    if (!localStorage.getItem('tsu.settings')) localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'retro', look: 'ultra', v: 9, qualityChosen: true, adaptive: false, density: 'light', time: 'day', weather: 'clear', handling: 0.35, start: 'I-405 North' }));
    localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-12-23', rounds: [] }));
  });
  const page = await ctx.newPage(); page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(pathToFileURL(file).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.loading-screen'), null, { timeout: 900000, polling: 250 });
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('tsu.settings')));
  const set = (patch) => page.evaluate((p) => window.__updateSettings(p), patch);
  const tap = (sel) => page.locator(sel).evaluate((b) => b.click());
  const open = async () => { for (let i = 0; i < 3 && await page.locator('.back').count(); i++) { await tap('.back'); await page.waitForTimeout(50); } await tap('.mp-loc'); await page.waitForSelector('.sp-tabs'); };
  const part = async (p) => { await tap(`.sp-tabs [data-part="${p}"]`); await page.waitForSelector(`.sp-tabs [data-part="${p}"][aria-selected="true"]`); };
  const on = () => page.evaluate(() => ({ part: document.querySelector('.sp-tabs [aria-selected="true"]')?.dataset.part, lit: [...document.querySelectorAll('.sp-panel [aria-current="true"]')].map((b) => b.dataset.start ?? b.dataset.exits), ticks: document.querySelectorAll('.sp-panel .sp-check').length, now: document.querySelector('.sp-now').textContent.replace(/\s+/g, ' ') }));
  const shot = async (name) => { if (!out) return; await page.waitForTimeout(450); await page.screenshot({ path: path.join(out, name + '.jpg'), type: 'jpeg', quality: 72, animations: 'disabled' }); };
  const sizes = async (name) => {
    const fails = [];
    for (const [w, h] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(350);
      fails.push(...(await audit(page)).map((b) => `${w}x${h} ${b}`));
      if (SHOTS.some((s) => s[0] === w)) {
        await shot(`${name}-${w}`);
        if (w === 390 && out && await page.evaluate(() => { const b = document.querySelector('.panel:has(.sp)'), s = b.closest('.sheet-scroll') ?? b.closest('.overlay'); s.scrollTop = 1e6; return s.scrollTop > 40; })) { await shot(`${name}-${w}-end`); await page.evaluate(() => { const b = document.querySelector('.panel:has(.sp)'); (b.closest('.sheet-scroll') ?? b.closest('.overlay')).scrollTop = 0; }); }
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    expect(!fails.length, fails.slice(0, 12).join(' | '));
    return `${SIZES.length} sizes`;
  };
  const mains = await page.evaluate(() => window.__game.mainsLabels);

  await check('Free Drive: every start is in its part, sets the start and clears the exit, and nothing else', async () => {
    expect(PLACES.length + STREETS.length === CITY && QUICK.length >= 12, `${CITY} city starts, ${QUICK.length} freeway starts in settings.ts`);
    for (const [p, list] of [['places', PLACES], ['streets', STREETS], ['freeways', QUICK]]) {
      await open(); await part(p);
      const has = await page.locator('.sp-panel [data-start]').evaluateAll((b) => b.map((x) => x.dataset.start)); same([...has].sort(), [...list].sort(), p);
      for (const label of list) {
        if (!(await page.locator('.sp-tabs').count())) { await open(); await part(p); }
        await set({ exit: 'I-5 North @ 1' }); const was = await saved();
        await tap(`.sp-panel [data-start="${label}"]`); await page.waitForSelector('.mp-home');
        same(await saved(), { ...was, start: label, exit: '' }, label);
        await open(); const r = await on(); same([r.part, r.lit, r.ticks], [p, [label], 1], `${label}, opened again`);
        const word = label.startsWith('Anaheim') ? label.slice(9) : label.replace(/^\w+-/, '').split(' ').pop(); expect(r.now.includes(word), `the line at the top says "${r.now}"`);
      }
      await tap('.back'); await page.waitForSelector('.mp-home');
    }
    return `${PLACES.length} places, ${STREETS.length} streets, ${QUICK.length} freeway starts`;
  });
  await check('each freeway is on one row, with every carriageway in the map on it', async () => {
    await open(); await part('freeways');
    const rows = await page.locator('.sp-road').evaluateAll((l) => l.map((r) => ({ road: r.dataset.road, no: [...r.querySelectorAll('.shield')].map((s) => s.textContent).join(), ways: [...r.querySelectorAll('[data-exits]')].map((b) => b.dataset.exits) })));
    same(new Set(rows.map((r) => r.no)).size, rows.length, 'a freeway shown twice'); same(rows.length, new Set(mains.map((l) => l.split(' ')[0])).size, 'freeways');
    same(rows.flatMap((r) => r.ways).sort(), [...mains].sort(), 'carriageways'); expect(rows.every((r) => r.ways.every((w) => w.startsWith(r.road + ' '))), JSON.stringify(rows));
    const says = await page.locator('.sp-pick.only').allInnerTexts(); expect(says.length === mains.length - QUICK.length && says.every((t) => /Pick an exit/.test(t)), says.join());
    await tap('.back'); return rows.map((r) => r.no).join(', ');
  });
  await check('every carriageway opens all its exits; an exit sets only the exit; Back goes to the freeways', async () => {
    let all = 0;
    for (const l of mains) {
      await open(); await part('freeways'); await tap(`[data-exits="${l}"]`); await page.waitForSelector(`[data-exit-road="${l}"]`);
      const want = await page.evaluate((l) => window.__game.exitsFor(l), l), got = await page.locator('[data-exit]').evaluateAll((b) => b.map((x) => [x.dataset.exit, x.querySelector('b').textContent, x.querySelector('.side').textContent.trim()]));
      same(got, want.map((e) => [e.key, e.text, 'Exit ' + (e.side === 'R' ? 'Right' : 'Left')]), l); all += got.length;
      expect(got.length > 0, `${l} has no exits`);
      const was = await saved(), pick = want[Math.floor(want.length / 2)].key;
      await tap(`[data-exit="${pick}"]`); await page.waitForSelector('.mp-home'); same(await saved(), { ...was, exit: pick }, pick);
      await open(); const r = await on(); expect(r.part === 'freeways' && r.lit.length === 1 && r.lit[0] === l && r.now.includes('exit'), `${l}, opened again: ${JSON.stringify(r)}`);
      await tap(`[data-exits="${l}"]`); await page.waitForSelector('[data-exit]'); same(await page.locator('[data-exit][aria-current="true"]').evaluateAll((b) => b.map((x) => x.dataset.exit)), [pick], 'lit in the list');
      const how = all % 2 ? () => tap('.back') : () => page.keyboard.press('Escape'); expect(/Start/.test(await page.locator('.back').innerText()), 'Back does not say Start');
      await how(); await page.waitForSelector('.sp-tabs [data-part="freeways"][aria-selected="true"]'); await tap('.back'); await page.waitForSelector('.mp-home');
    }
    return `${all} exits on ${mains.length} carriageways`;
  });
  await check('the switch works from the keyboard, and the activities open and come back', async () => {
    await set({ start: 'I-405 North', exit: '' }); await open(); await page.locator('.sp-tabs [aria-selected="true"]').focus();
    const seen = []; for (const k of ['ArrowRight', 'ArrowRight', 'ArrowLeft', 'End', 'Home']) { await page.keyboard.press(k); seen.push(await page.evaluate(() => { const a = document.activeElement; return a.getAttribute('aria-selected') === 'true' ? a.dataset.part : 'lost'; })); }
    same(seen, ['places', 'streets', 'places', 'freeways', 'places'], 'arrows'); same(await page.locator('.sp-tabs [tabindex="0"]').count(), 1, 'tab stops');
    await tap('[data-activities]'); await page.waitForSelector('.activity-list'); await tap('.back'); await page.waitForSelector('.sp-tabs [data-part="places"][aria-selected="true"]'); await tap('.back');
  });
  await check('changing part keeps the switch under the finger, scrolled or not', async () => {
    const seen = [];
    for (const [w, h] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(150);
      for (const y of [0, 60, 1e6]) for (const p of ['places', 'streets']) {
        await set({ start: 'I-405 North', exit: '' }); await open(); await part('freeways');
        await page.evaluate((y) => { document.querySelector('.sheet-scroll').scrollTop = y; }, y); await page.waitForTimeout(60);
        const look = () => page.evaluate(() => { const t = document.querySelector('.sp-tabs').getBoundingClientRect(), l = document.querySelector('.sp-panel').getBoundingClientRect(); return { y: t.top, gap: l.top - t.bottom, scroll: document.querySelector('.sheet-scroll').scrollTop }; });
        const a = await look(); await part(p); await page.waitForTimeout(60); const b = await look(); await part('freeways'); const c = await look();
        for (const q of [b, c]) { expect(Math.abs(q.y - a.y) < 1.5, `${w}x${h}, scrolled ${Math.round(a.scroll)}, ${p}: the switch went from ${a.y} to ${q.y}`); expect(q.gap > 10 && q.gap < 14 || a.gap < 14 && q.gap === a.gap, `${w}x${h} ${p}: the list is ${q.gap} from the switch`); }
        if (y === 1e6 && p === 'places') seen.push(`${w}: ${Math.round(a.scroll)} to ${Math.round(b.scroll)}`);
        await tap('.back');
      }
    }
    await page.setViewportSize({ width: 390, height: 844 }); return seen.join(', ');
  });
  await check('an exit list opens on the chosen exit, its way back in view, and Escape returns to the same button and scroll', async () => {
    const last = await page.evaluate(() => window.__game.exitsFor('I-5 North').at(-2).key), seen = [];
    for (const [w, h] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await set({ exit: last }); await open(); await page.waitForTimeout(150);
      await page.locator('[data-exits="I-5 North"]').focus(); const y0 = await page.evaluate(() => document.querySelector('.sheet-scroll').scrollTop);
      await page.keyboard.press('Enter'); await page.waitForSelector('[data-exit]'); await page.waitForTimeout(500);
      const r = await page.evaluate(() => { const e = document.querySelector('[data-exit][aria-current]').getBoundingClientRect(), b = document.querySelector('.back'), q = b.getBoundingClientRect(), hit = (x, y, el) => el.contains(document.elementFromPoint(x, y)); return { y: e.top, seen: hit(e.left + 40, e.top + e.height / 2, document.querySelector('[data-exit][aria-current]')), back: hit(q.left + q.width / 2, q.top + q.height / 2, b) }; });
      expect(r.seen && r.back, `${w}x${h}: ${JSON.stringify(r)}`); seen.push(`${w}: ${Math.round(r.y)}`);
      if (w === 390) await shot('start-exits-chosen-390');
      await page.keyboard.press('Escape'); await page.waitForSelector('.sp-tabs');
      same(await page.evaluate(() => [document.activeElement?.dataset.exits, document.querySelector('.sheet-scroll').scrollTop]), ['I-5 North', y0], `${w}x${h}: focus and scroll`); await tap('.back');
    }
    await set({ exit: '' }); await page.setViewportSize({ width: 390, height: 844 }); return seen.join(', ');
  });
  await check('the line at the top reads as a sentence for every street', async () => {
    const seen = []; for (const s of STREETS) { await set({ start: s, exit: '' }); await open(); seen.push(await page.locator('.sp-now b').innerText()); await tap('.back'); }
    same(seen, ['Platinum Triangle, northbound, State College · stadium district', 'Harbor Blvd, northbound, resort district', 'La Palma Ave, eastbound, north Anaheim', 'Euclid St, northbound, west side', 'Brookhurst St, southbound, west side'], 'lines');
  });
  for (const p of ['places', 'streets', 'freeways']) await check(`${p}: fits`, async () => {
    await set({ start: p === 'places' ? PLACES[1] : p === 'streets' ? STREETS[1] : 'I-405 North', exit: '' });
    await open(); const r = await sizes(`start-${p}`); await tap('.back'); return r;
  });
  await check('both looks, Retro and Ultra: the same page, and it fits', async () => {
    const was = await saved(), seen = []; await open();
    for (const look of ['retro', 'ultra']) { await page.evaluate((l) => { document.documentElement.dataset.look = l; }, look); await page.waitForTimeout(150); const b = await audit(page); expect(!b.length, `${look}: ${b.join(' | ')}`); seen.push(look); }
    await page.evaluate((l) => { document.documentElement.dataset.look = l; }, was.look ?? 'ultra'); await tap('.back'); return seen.join(', ');
  });
  await check('freeways with a long exit chosen, and the longest exit list: fit', async () => {
    const e = await page.evaluate(() => { const g = window.__game, x = g.mainsLabels.map((l) => [l, g.exitsFor(l)]).sort((a, b) => b[1].length - a[1].length)[0]; return { road: x[0], key: [...x[1]].sort((a, b) => b.text.length - a.text.length)[0].key }; });
    await set({ exit: e.key }); await open(); await sizes('start-freeways-exit'); await tap(`[data-exits="${e.road}"]`); await page.waitForSelector('[data-exit]');
    const r = await sizes('start-exits'); await page.keyboard.press('Escape'); await page.waitForSelector('.sp-tabs'); await tap('.back'); await set({ exit: '' }); return `${e.road}, ${r}`;
  });
  await check('Pursuit: its chases are their own part, unranked and said so; no Free Drive places', async () => {
    await open(); await tap('.back'); await tap('.mode-cell.pursuit > [role="radio"]'); await open();
    same(await page.locator('.sp-tabs [role="tab"]').evaluateAll((t) => t.map((x) => x.dataset.part)), ['chases', 'freeways'], 'parts');
    const pages = []; for (const p of ['chases', 'freeways']) { await part(p); pages.push(await page.locator('.sp-panel').innerText()); expect(!(await page.locator('.sp-panel [data-start^="Anaheim"], [data-activities]').count()), `a Free Drive place in ${p}`); }
    expect(/Unranked/.test(pages[0]) && /Stay ahead of the patrols/.test(pages[0]) && !/Diamond Boulevard|Euclid/.test(pages.join()), pages[0]);
    same(await page.locator('.sp-panel [data-start]').count(), QUICK.length, 'freeway starts');
    await part('chases'); same(await page.locator('[data-chase]').evaluateAll((b) => b.map((x) => x.dataset.chase)), ['Platinum Triangle', 'Harbor Blvd'], 'chases');
    const r = await sizes('start-pursuit'); await tap('.back'); await tap('.mode-cell.free > [role="radio"]'); return r;
  });
  await check('Go to: every place and carriageway asks for the same route as before; each freeway once; Back, and Clear route', async () => {
    await set({ start: 'I-405 North', exit: '' });
    await page.locator('.btn.go').click();
    await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu, .loadbar'), null, { timeout: 600000, polling: 100 });
    await page.evaluate(() => window.__game.hold(true));      // (the drive's frames stand still: they are not under test, and cost minutes at 2x)
    await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(400);
    // (what the page asks of the game; a real route is planned for the first only)
    await page.evaluate(() => { const g = window.__game, real = g.navigateTo.bind(g); window.__asked = []; g.navigateTo = (l) => { window.__asked.push(l); return window.__asked.length === 1 ? real(l) : true; }; });
    const goTo = async () => { await tap('.tbtn.goto'); await page.waitForSelector('.sp-goto'); }, want = ['Diamond Boulevard', "Vega & Vinnie's", 'Orangewood Studio'];
    await goTo(); same(await page.locator('.sp-goto [data-place]').evaluateAll((b) => b.map((x) => x.dataset.place)), want, 'places');
    same((await page.locator('[data-nav]').evaluateAll((b) => b.map((x) => x.dataset.nav))).sort(), [...mains].sort(), 'carriageways');
    const roads = await page.locator('.sp-road .shield').allInnerTexts(); same(new Set(roads).size, roads.length, 'a freeway shown twice');
    for (const [k, l] of [...want.map((l) => ['place', l]), ...mains.map((l) => ['nav', l])]) { await tap(`.sp-goto [data-${k}="${l}"]`); await page.waitForSelector('.sp-goto', { state: 'detached' }); await goTo(); same(await page.locator('.sp-goto [aria-current="true"]').evaluateAll((b) => b.map((x) => x.dataset.nav ?? x.dataset.place)), [l], 'lit'); }
    same(await page.evaluate(() => window.__asked), [...want, ...mains], 'asked for');
    const r = await sizes('goto'); await page.getByRole('button', { name: 'Clear route', exact: true }).click(); same(await page.evaluate(() => window.__asked.at(-1)), null, 'Clear route');
    return `${want.length} places, ${mains.length} carriageways, ${r}`;
  });
  await check('Go to as the card over the pause screen: fits', async () => {
    await page.evaluate(() => window.__game.setPaused(true)); await page.waitForSelector('.panel.paused');
    await page.getByRole('button', { name: 'World map', exact: true }).click(); await page.locator('.worldmap').getByRole('button', { name: 'Go to a freeway', exact: true }).click(); await page.waitForSelector('.sp-goto');
    const r = await sizes('goto-paused'); await page.getByRole('button', { name: 'Back to World Map', exact: true }).click(); await page.waitForSelector('.worldmap'); return r;
  });
  await check('no page errors', () => expect(!errors.length, errors.slice(0, 3).join(' | ')));
} finally { await browser.close(); }
console.log(`${n - bad}/${n} passed`);
process.exit(bad ? 1 : 0);
