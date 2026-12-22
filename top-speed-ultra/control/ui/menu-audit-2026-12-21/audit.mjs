// Menu audit: captures and DOM measurements. Writes only under this directory.
import { chromium } from '/home/user/Claude/top-speed-ultra/node_modules/playwright/index.mjs';
import { writeFileSync, mkdirSync, appendFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const DIR = '/tmp/claude-0/s/578810119474/scratchpad/menu-audit';
const RAW = path.join(DIR, 'raw'); mkdirSync(RAW, { recursive: true });
const GAME = pathToFileURL(path.join(DIR, 'top-speed-ultra.html')).href;
const LOG = path.join(DIR, 'log.txt'); writeFileSync(LOG, '');
const log = (...a) => { const s = `[${new Date().toISOString().slice(11, 19)}] ` + a.join(' '); console.log(s); appendFileSync(LOG, s + '\n'); };
const ONLY_PORTRAIT = new Set();
const meta = [];   // {n, id, taps, path, sizes:[]}
let N = 0;

const launchArgs = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const browser = await chromium.launch({ args: launchArgs }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: launchArgs }));
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await ctx.addInitScript(() => { if (!location.pathname.endsWith('/warm.html') && !localStorage.getItem('tsu.settings')) localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', adaptive: false, v: 9 })); });
const page = await ctx.newPage();
page.setDefaultTimeout(120000);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

const WARM = path.join(DIR, 'warm.html'); writeFileSync(WARM, '<!doctype html><title>warm</title>');
const t0 = Date.now();
await page.goto(pathToFileURL(WARM).href);
await page.goto(GAME);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 600000, polling: 1000 });
log('menu up after', ((Date.now() - t0) / 1000).toFixed(0), 's');
await page.waitForTimeout(4000);

// ---------------------------------------------------------------------------------------- measurement (in page)
const MEASURE = () => {
  const W = innerWidth, H = innerHeight;
  const parse = (c) => { const m = c && c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p[3] === undefined ? 1 : p[3]]; };
  const opac = (el) => { let o = 1; for (let e = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity); return o; };
  const hidden = (el) => { for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none') return true; } return false; };
  // clip rect from overflow ancestors
  const clipOf = (el) => { let r = { l: 0, t: 0, r: W, b: H }; for (let e = el.parentElement; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') { const b = e.getBoundingClientRect(); r = { l: Math.max(r.l, b.left), t: Math.max(r.t, b.top), r: Math.min(r.r, b.right), b: Math.min(r.b, b.bottom) }; } } return r; };
  const shows = (el, rc) => {
    // some point of rc hits el or its ancestor/descendant
    const pts = [[0.5, 0.5], [0.2, 0.5], [0.8, 0.5], [0.5, 0.25], [0.5, 0.75]];
    for (const [fx, fy] of pts) {
      const x = rc.left + rc.width * fx, y = rc.top + rc.height * fy;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const h = document.elementFromPoint(x, y);
      if (!h) continue;
      if (h === el || el.contains(h) || h.contains(el)) return true;
    }
    return false;
  };
  const bgOf = (el) => {
    const layers = []; let img = false, opaque = false;
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') img = true;
      const c = parse(cs.backgroundColor);
      if (c && c[3] > 0) { layers.push(c); if (c[3] >= 0.99) { opaque = true; break; } }
    }
    let base = [0, 0, 0];
    for (let i = layers.length - 1; i >= 0; i--) { const c = layers[i]; base = [0, 1, 2].map((k) => c[k] * c[3] + base[k] * (1 - c[3])); }
    return { bg: base, img, opaque };
  };
  const texts = [], sizes = new Set(), weights = new Set(), colors = new Set();
  let words = 0, under12 = 0, under14 = 0, minSize = 99, clipText = 0;
  const textEls = new Set();
  const notch = [];   // text or controls in the unsafe zone
  const landscape = W > H;
  const inUnsafe = (r) => landscape ? (r.left < 47 || r.right > W - 47 || r.bottom > H - 21) : (r.top < 47 || r.bottom > H - 34);
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const s = n.textContent.replace(/\s+/g, ' ').trim(); if (!s) continue;
    const el = n.parentElement; if (!el || hidden(el)) continue;
    if (el.closest('script,style,noscript,svg title,option')) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    const rects = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1);
    if (!rects.length) continue;
    const cl = clipOf(el);
    const vis = rects.filter((r) => r.right > Math.max(0, cl.l) && r.left < Math.min(W, cl.r) && r.bottom > Math.max(0, cl.t) && r.top < Math.min(H, cl.b));
    if (!vis.length) continue;
    const o = opac(el); if (o < 0.05) continue;
    if (!shows(el, vis[0]) && !vis.some((r) => shows(el, r))) continue;
    if (el.closest('[aria-hidden="true"]') && getComputedStyle(el).fontSize === '0px') continue;
    const cs = getComputedStyle(el);
    const fs = parseFloat(cs.fontSize);
    const col = parse(cs.color) ?? [0, 0, 0, 1];
    const fill = cs.webkitTextFillColor; const clipT = cs.backgroundClip === 'text' || cs.webkitBackgroundClip === 'text' || (fill && parse(fill)?.[3] === 0);
    const { bg, img, opaque } = bgOf(el);
    sizes.add(Math.round(fs * 10) / 10); weights.add(cs.fontWeight); colors.add(cs.color);
    if (fs < minSize) minSize = fs; if (fs < 12) under12++; if (fs < 14) under14++;
    words += s.split(' ').filter((w) => /\w/.test(w)).length;
    textEls.add(el);
    if (vis.some(inUnsafe)) notch.push('text:' + s.slice(0, 24));
    // ellipsis / clipped text
    if ((cs.textOverflow === 'ellipsis' || cs.overflow !== 'visible') && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) clipText++;
    texts.push({ s: s.slice(0, 40), fs, fw: cs.fontWeight, col: [col[0], col[1], col[2], col[3] * o], bg, img, opaque, clipT, rects: vis.map((r) => [r.left, r.top, r.width, r.height]) });
  }
  // controls
  const ctlSel = 'button,a[href],input:not([type=hidden]),select,textarea,summary,[role=button],[role=tab],[role=radio],[role=switch],[role=checkbox],[role=slider],[role=link],[tabindex="0"]';
  const ctls = []; const small = [];
  for (const el of document.querySelectorAll(ctlSel)) {
    if (hidden(el)) continue; const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
    const cl = clipOf(el); if (!(r.right > Math.max(0, cl.l) && r.left < Math.min(W, cl.r) && r.bottom > Math.max(0, cl.t) && r.top < Math.min(H, cl.b))) continue;
    if (opac(el) < 0.05) continue;
    if (!shows(el, r)) continue;
    if (el.parentElement?.closest(ctlSel) && el.matches('[tabindex="0"]')) continue;
    // a label wrapping an input: measure the label
    let box = r; const lab = el.closest('label'); if (lab && el.matches('input')) box = lab.getBoundingClientRect();
    const name = (el.getAttribute('aria-label') || el.innerText || el.value || el.title || el.className || el.tagName).replace(/\s+/g, ' ').trim().slice(0, 40);
    ctls.push({ name, x: Math.round(box.left), y: Math.round(box.top), w: Math.round(box.width), h: Math.round(box.height) });
    if (box.width < 44 || box.height < 44) small.push(`${name} ${Math.round(box.width)}x${Math.round(box.height)}`);
    if (inUnsafe(box)) notch.push('ctl:' + name.slice(0, 24));
  }
  // overlap between visible text rects of different elements
  const tr = []; texts.forEach((t, i) => t.rects.forEach((r) => tr.push([i, r])));
  const overlaps = [];
  for (let a = 0; a < tr.length; a++) for (let b = a + 1; b < tr.length; b++) {
    const [ia, A] = tr[a], [ib, B] = tr[b]; if (ia === ib) continue;
    const ix = Math.min(A[0] + A[2], B[0] + B[2]) - Math.max(A[0], B[0]), iy = Math.min(A[1] + A[3], B[1] + B[3]) - Math.max(A[1], B[1]);
    if (ix <= 2 || iy <= 2) continue;
    const area = ix * iy, sm = Math.min(A[2] * A[3], B[2] * B[3]);
    if (area > 0.25 * sm) overlaps.push(`${texts[ia].s.slice(0, 18)} / ${texts[ib].s.slice(0, 18)}`);
  }
  // overflow: text off the side of the viewport not inside a horizontal scroller
  const offside = [];
  for (const t of texts) for (const r of t.rects) if (r[0] < -1 || r[0] + r[2] > W + 1) offside.push(t.s.slice(0, 24));
  const se = document.scrollingElement; const hscroll = se.scrollWidth > W + 1;
  let hScrollers = 0, mainScroll = null;
  for (const el of document.querySelectorAll('*')) {
    const cs = getComputedStyle(el); if (hidden(el)) continue;
    const r = el.getBoundingClientRect(); if (r.width < 20 || r.height < 20 || r.bottom < 0 || r.top > H || r.right < 0 || r.left > W) continue;
    if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && el.scrollWidth > el.clientWidth + 2) hScrollers++;
    if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 2) {
      if (!mainScroll || el.clientHeight * el.clientWidth > mainScroll.a) mainScroll = { a: el.clientHeight * el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight, st: el.scrollTop, cls: (el.className + '').slice(0, 40) };
    }
  }
  const backs = ctls.filter((c) => /^(‹|<)?\s*(back|done|close|menu|cancel|×|‹)|back to|close |^race$/i.test(c.name) || /^(‹|<)\s*\w/.test(c.name)).map((c) => `${c.name.slice(0, 22)} @${c.x},${c.y} ${c.w}x${c.h}`);
  return { W, H, minSize: minSize === 99 ? null : minSize, nText: texts.length, under12, under14, sizes: [...sizes].sort((a, b) => a - b), weights: [...weights], nColors: colors.size, words, blocks: textEls.size, nCtl: ctls.length, small, overlaps: overlaps.slice(0, 12), nOverlap: overlaps.length, offside: offside.slice(0, 8), nOffside: offside.length, clipText, notch: notch.slice(0, 12), nNotch: notch.length, hscroll, hScrollers, mainScroll, backs, texts, ctls };
};

async function capture(id, size) {
  const [w, h] = size;
  const vp = page.viewportSize();
  if (vp.width !== w || vp.height !== h) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(1500); }
  const name = `${String(N).padStart(2, '0')}-${id}-${w}x${h}`;
  try {
    await page.screenshot({ path: path.join(RAW, name + '.png'), timeout: 180000, animations: 'disabled', caret: 'hide' });
    const m = await page.evaluate(MEASURE);
    writeFileSync(path.join(RAW, name + '.json'), JSON.stringify(m));
    log('  shot', name, `words ${m.words} ctl ${m.nCtl} min ${m.minSize}`);
    return name;
  } catch (e) { log('  FAIL shot', name, String(e).slice(0, 200)); return null; }
}
async function shot(id, taps, route, { portraitOnly = false } = {}) {
  N++;
  log('screen', N, id);
  const names = [];
  names.push(await capture(id, [390, 844]));
  if (!portraitOnly) { names.push(await capture(id, [844, 390])); await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(1200); }
  meta.push({ n: N, id, taps, route, names: names.filter(Boolean) });
  writeFileSync(path.join(DIR, 'meta.json'), JSON.stringify({ meta, errors, skipped }, null, 1));
}
const skipped = [];
async function step(label, fn) { try { await fn(); } catch (e) { log('SKIP', label, String(e).split('\n')[0].slice(0, 220)); skipped.push(label + ': ' + String(e).split('\n')[0].slice(0, 200)); } }
const domClick = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) throw Error('no ' + s); e.click(); }, sel);
const home = async () => { await page.evaluate(() => { const b = document.querySelector('.mp-tabs button'); b?.click(); }); await page.waitForTimeout(800); const open = await page.evaluate(() => !!document.querySelector('.mp-more')); if (open) await page.locator('.mp-ic[aria-label="More"]').click(); await page.waitForTimeout(400); };
const more = async (item) => { await page.locator('.mp-ic[aria-label="More"]').click(); await page.waitForTimeout(500); if (item) { await page.locator('.mp-more').getByRole('button', { name: item }).first().click(); await page.waitForTimeout(1500); } };
const scrollMain = async (frac) => page.evaluate((f) => {
  let best = null;
  for (const el of document.querySelectorAll('*')) { const cs = getComputedStyle(el); if (!(cs.overflowY === 'auto' || cs.overflowY === 'scroll') || el.scrollHeight <= el.clientHeight + 2) continue; const r = el.getBoundingClientRect(); if (r.width < 50 || r.bottom < 0 || r.top > innerHeight) continue; if (!best || r.width * r.height > best.a) best = { el, a: r.width * r.height }; }
  if (best) best.el.scrollTop = (best.el.scrollHeight - best.el.clientHeight) * f; else window.scrollTo(0, document.scrollingElement.scrollHeight * f);
  return !!best;
}, frac);

await shot('boot-menu', 0, 'boot');
// ---------------------------------------------------------------- home
await step('home-free', async () => { await page.locator('.mode-cell.free > [role="radio"]').click(); await page.waitForTimeout(800); await shot('home-free', 0, 'Race tab'); });
await step('home-free-scrolled', async () => { if (await scrollMain(1)) { await page.waitForTimeout(600); await shot('home-free-scrolled', 0, 'Race tab, scrolled', { portraitOnly: true }); await scrollMain(0); } });
await step('home-pursuit', async () => { await page.locator('.mode-cell.pursuit > [role="radio"]').click(); await page.waitForTimeout(800); await shot('home-pursuit', 1, 'Pursuit card'); await page.locator('.mode-cell.free > [role="radio"]').click(); });
await step('more', async () => { await more(); await shot('more-menu', 1, '... button'); await page.locator('.mp-ic[aria-label="More"]').click(); });
// ---------------------------------------------------------------- settings
await step('settings', async () => {
  await page.locator('.mp-ic[aria-label="Settings"]').click(); await page.waitForTimeout(1500);
  const secs = await page.evaluate(() => [...document.querySelectorAll('.s-rail .s-tab')].map((b) => b.textContent));
  log('sections', secs.join('|'));
  for (let i = 0; i < secs.length; i++) {
    await page.evaluate((i) => document.querySelectorAll('.s-rail .s-tab')[i].click(), i); await page.waitForTimeout(900);
    await shot('settings-' + secs[i].toLowerCase().replace(/[^a-z]+/g, ''), i ? 2 : 1, 'gear, ' + (i ? 'section picker, ' : '') + secs[i]);
    if (i === 0 && await scrollMain(1)) { await page.waitForTimeout(600); await shot('settings-graphics-scrolled', 1, 'gear, scrolled', { portraitOnly: true }); await scrollMain(0); }
  }
  await page.locator('.set-back').first().click(); await page.waitForTimeout(800);
});
// ---------------------------------------------------------------- garage
await step('garage', async () => {
  await page.locator('.mp-tabs button', { hasText: 'Garage' }).click(); await page.waitForTimeout(3000);
  await shot('garage-vehicles', 1, 'Garage tab');
  await page.getByRole('button', { name: 'Paint & Wheels' }).first().click(); await page.waitForTimeout(2500);
  await shot('garage-paint', 2, 'Garage > Paint & Wheels');
  if (await scrollMain(1)) { await page.waitForTimeout(600); await shot('garage-paint-scrolled', 2, 'Garage > Paint & Wheels, scrolled', { portraitOnly: true }); await scrollMain(0); }
  const go = page.locator('.oc-studio-go');
  if (await go.count()) { await go.first().scrollIntoViewIfNeeded(); await go.first().click(); await page.waitForTimeout(3000); await shot('garage-ultra-collection', 3, 'Garage > Paint & Wheels > Ultra collection'); }
  else skipped.push('ultra collection: .oc-studio-go not present');
  await home();
});
await step('bests', async () => { await page.locator('.mp-tabs button', { hasText: 'Bests' }).click(); await page.waitForTimeout(1500); await shot('bests', 1, 'Bests tab'); await home(); });
// ---------------------------------------------------------------- character
await step('character', async () => {
  await page.locator('.mp-who').click(); await page.waitForTimeout(4000);
  await shot('character', 1, 'portrait button (top right)');
  if (await scrollMain(1)) { await page.waitForTimeout(600); await shot('character-scrolled', 1, 'character, scrolled', { portraitOnly: true }); await scrollMain(0); }
  const w = page.locator('#wardrobe-open');
  if (await w.count()) { await w.scrollIntoViewIfNeeded(); await w.click(); await page.waitForTimeout(3000); await shot('wardrobe', 2, 'character > Wardrobe');
    if (await scrollMain(1)) { await page.waitForTimeout(600); await shot('wardrobe-scrolled', 2, 'wardrobe, scrolled', { portraitOnly: true }); await scrollMain(0); } }
  else skipped.push('wardrobe: #wardrobe-open not present (3D view may have failed)');
  await home();
});
// ---------------------------------------------------------------- profile and its tabs
await step('profile', async () => {
  await more('Profile'); await shot('profile', 2, '... > Profile');
  for (const t of ['Messages', 'Club']) { await page.locator('.club-tabs button', { hasText: t }).click(); await page.waitForTimeout(1500); await shot('profile-' + t.toLowerCase(), 3, '... > Profile > ' + t); }
  await page.locator('.club-tabs button', { hasText: 'Profile' }).click(); await page.waitForTimeout(800);
  const sc = page.locator('.sc-launch'); if (await sc.count()) { await sc.click(); await page.waitForTimeout(2500); await shot('showcase', 3, '... > Profile > Showcase'); }
  await home();
});
await step('goals', async () => { await more('Goals'); await shot('goals', 2, '... > Goals'); await home(); });
await step('map', async () => { await more('World Map'); await page.waitForTimeout(2500); await shot('world-map', 2, '... > World Map'); await home(); });
await step('homes', async () => { await more('Lifestyle'); await shot('lifestyle-homes', 2, '... > Lifestyle'); await home(); });
await step('activities', async () => { await more('Anaheim activities'); await shot('activities', 2, '... > Anaheim activities'); await home(); });
await step('feedback', async () => { await more('Feedback'); await shot('feedback', 2, '... > Feedback'); await home(); });
await step('start', async () => {
  await page.locator('.mp-loc').click(); await page.waitForTimeout(1500); await shot('start-on', 1, 'route chip');
  const r = page.locator('.grid.roads .gcell'); if (await r.count()) { await r.first().scrollIntoViewIfNeeded(); await r.first().click(); await page.waitForTimeout(1200); await shot('start-exit', 2, 'route chip > a road'); }
  await home();
});
// ---------------------------------------------------------------- store and rewards
await step('store', async () => {
  await page.locator('.mp-ic[aria-label="More"]').click(); await page.waitForTimeout(500); await page.locator('.mp-more .store-open').click(); await page.waitForTimeout(2500);
  await shot('store', 2, '... > Store');
  const fp = page.locator('.store-fpack, .store-item').first();
  if (await fp.count()) { await fp.scrollIntoViewIfNeeded(); await page.waitForTimeout(1500); await shot('store-item', 2, '... > Store, scrolled to an item');
    const buy = fp.getByRole('button', { name: /buy|get/i }).first();
    if (await buy.count()) { await buy.scrollIntoViewIfNeeded(); await buy.click(); await page.waitForTimeout(2000); await shot('store-checkout', 3, '... > Store > Buy'); await page.keyboard.press('Escape'); await page.waitForTimeout(800);
      const cl = page.locator('.overlay').getByRole('button', { name: /^(cancel|close|back|not now)/i }); if (await cl.count()) await cl.last().click().catch(() => {}); await page.waitForTimeout(800); }
    else skipped.push('checkout: no Buy button on the first store item'); }
  await scrollMain(0);
  await page.locator('.ur-enter').click(); await page.waitForTimeout(2000);
  const tabs = await page.evaluate(() => [...document.querySelectorAll('nav button')].filter((b) => b.closest('.ultra, [class*="ur"]') || true).map((b) => b.textContent));
  log('nav buttons', tabs.join('|'));
  for (const t of ['Tonight', 'Projects', 'Cases', 'Pass', 'Wallet']) {
    await page.getByRole('button', { name: t, exact: true }).first().click(); await page.waitForTimeout(1500);
    await shot('rewards-' + t.toLowerCase(), 4, '... > Store > Rewards > ' + t);
    if (await scrollMain(1)) { await page.waitForTimeout(700); await shot('rewards-' + t.toLowerCase() + '-scrolled', 4, 'Rewards > ' + t + ', scrolled', { portraitOnly: true }); await scrollMain(0); }
  }
  await page.getByRole('button', { name: 'Cases', exact: true }).first().click(); await page.waitForTimeout(1000);
  const tile = page.locator('.ur-tile').first();
  if (await tile.count()) { await tile.scrollIntoViewIfNeeded(); await tile.click(); await page.waitForTimeout(1500); await shot('rewards-item', 5, 'Rewards > a tile'); }
  else skipped.push('rewards item: no .ur-tile on Cases');
  await home();
});
// ---------------------------------------------------------------- a drive: radio, go to, radial, pause, result
await step('drive', async () => {
  await page.locator('.mode-cell.free > [role="radio"]').click();
  await page.getByRole('button', { name: /^Start (run|pursuit)$/ }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 1000 });
  await page.evaluate(() => window.__game.skipIntro?.()); await page.waitForTimeout(3000);
  await shot('drive-hud', 1, 'Start run (driving HUD, for reference)');
  await step('radio', async () => { await page.locator('.tbtn.radio').click(); await page.waitForTimeout(1500); await shot('radio-card', 2, 'drive > Radio button'); await page.locator('.tbtn.radio').click().catch(() => {}); await page.waitForTimeout(600); });
  await step('goto', async () => { await page.locator('.tbtn.goto').click(); await page.waitForTimeout(1500); await shot('drive-goto', 2, 'drive > Go to'); await page.getByRole('button', { name: 'Back', exact: true }).last().click(); await page.waitForTimeout(800); });
  await step('radial', async () => {
    const b = await page.locator('.tbtn.menu').boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(900);
    await shot('drive-radial', 2, 'drive > hold Pause', { portraitOnly: true }); await page.mouse.up(); await page.keyboard.press('Escape'); await page.waitForTimeout(800);
    await page.evaluate(() => window.__game.setPaused(false));
  });
  await page.evaluate(() => window.__game.setPaused(true)); await page.waitForTimeout(1500);
  await shot('pause', 2, 'drive > Pause');
  await step('pause-settings', async () => { await page.locator('.panel.paused .ptile', { hasText: 'Settings' }).click(); await page.waitForTimeout(1500); await shot('pause-settings', 3, 'Pause > Settings'); await page.locator('.set-back').first().click(); await page.waitForTimeout(800); });
  await step('pause-map', async () => { await page.locator('.panel.paused .ptile[aria-label="World map"]').click(); await page.waitForTimeout(2500); await shot('pause-map', 3, 'Pause > Map'); await page.getByRole('button', { name: 'Back', exact: true }).last().click(); await page.waitForTimeout(800); });
  await page.locator('.panel.paused').getByRole('button', { name: 'End drive', exact: true }).click();
  await page.waitForSelector('.result', { timeout: 120000 }); await page.waitForTimeout(1500);
  await shot('result', 3, 'Pause > End drive');
  if (await scrollMain(1)) { await page.waitForTimeout(600); await shot('result-scrolled', 3, 'result, scrolled', { portraitOnly: true }); }
  await page.locator('.result').getByRole('button', { name: 'Main menu', exact: true }).click();
  await page.waitForSelector('.overlay.menu', { timeout: 300000 });
});
writeFileSync(path.join(DIR, 'meta.json'), JSON.stringify({ meta, errors, skipped }, null, 1));
log('done; page errors', errors.length);
await browser.close();
