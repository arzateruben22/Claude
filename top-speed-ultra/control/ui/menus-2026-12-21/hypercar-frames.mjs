// Frames of the OC Hypercar's Founders' Road card (menus pass, 2026-12-21; the owner's "Founders road still needs to look
// way more better ... and take off the eta for days on it too"). Home card at 390 × 844 in five states (no progress, part
// way 87 / 400 mi and 3:10, one meter done, earned, no still available), the garage's full card at 390 × 844, and the
// home card part way at 844 × 390 and 1280 × 720 (ALL_STATES=1 adds no progress, one meter done and no still). Each frame also reports: horizontal scroll, the card's size, whether the
// picture is on it, the smallest font in the card, any label that wraps, the lowest text contrast over the card's real
// pixels (text hidden, the background sampled under each text box), and START RUN's gap above the tab bar.
// Run from top-speed-ultra after npm run build: node control/ui/menus-2026-12-21/hypercar-frames.mjs before|after
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const SET = process.argv[2] || 'after';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
const OUT = path.join(ROOT, 'control/ui/menus-2026-12-21');
const GAME = pathToFileURL(path.join(ROOT, 'dist/top-speed-ultra.html')).href;
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const lines = [];
const STATES = {
  none: { miles: 0, chase: 0 },
  part: { miles: 87, chase: 190 },
  'one-done': { miles: 400, chase: 190 },
  earned: { miles: 412, chase: 240, earned: true },
};
async function open(viewport, phone) {
  const ctx = await browser.newContext(phone ? { viewport, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport, deviceScaleFactor: 2 });
  await ctx.addInitScript(() => { if (!localStorage.getItem('tsu.settings')) localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'standard', v: 6, adaptive: false, qualityChosen: true, density: 'moderate', time: 'day', weather: 'clear' })); });
  const p = await ctx.newPage();
  p.setDefaultTimeout(240000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto(GAME);
  await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 300000 });
  await p.addStyleTag({ content: '.pg-bar i, .pg-bar { transition: none !important; }' });
  return { ctx, p, errors };
}
async function state(p, k) {
  const s = STATES[k];
  await p.evaluate((s) => {
    const g = window.__game; g.progress.s.miles = s.miles; g.progress.s.hyper.chase = s.chase;
    g.progress.s.hyper.earnedAt = s.earned ? Date.now() : 0;
    g.progress.s.announced = ['rossini-gt', 'rossini-brio']; g.profile.setEarnedCars(g.progress.earnedCars());
  }, s);
  await p.waitForTimeout(1300);
}
// the picture: wait for the still (up to 60 s), unless this frame is the one with none
async function still(p, want) {
  if (!want) { await p.evaluate(() => { window.__game.founderStillUrl = () => null; }); await p.waitForTimeout(1300); return; }
  await p.waitForFunction(() => !!document.querySelector('[data-pg="hypercar"] .pgx-car img')?.complete, null, { timeout: 60000 }).catch(() => {});
  await p.waitForTimeout(400);
}
// text contrast over the card's real pixels: hide the text, shoot the card, take the worst (closest) background pixel under
// each text box against that text's colour
async function contrast(p, sel) {
  const boxes = await p.evaluate((sel) => {
    const card = document.querySelector(sel), cb = card.getBoundingClientRect(), out = [];
    const walk = (el) => { for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent.trim()) {
      const e = n.parentElement; if (e.closest('.pg-sr, details:not([open]) > :not(summary), .pg-open')) continue;
      const host = e.closest('[data-pg="miles"]'); if (host && host.getBoundingClientRect().width <= 2) continue;
      const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(); if (b.width <= 2 || b.height <= 2) continue;
      out.push({ t: n.textContent.trim().slice(0, 28), c: getComputedStyle(e).color, x: b.x - cb.x, y: b.y - cb.y, w: b.width, h: b.height, fs: parseFloat(getComputedStyle(e).fontSize) });
    } else if (n.nodeType === 1) walk(n); };
    walk(card);
    const st = document.createElement('style'); st.id = 'hide-text'; st.textContent = sel + ' *, ' + sel + ' *::before { color: transparent !important; text-shadow: none !important; } ' + sel + ' h3::before { opacity: 0; }';
    document.head.append(st);
    return out;
  }, sel);
  const buf = await p.locator(sel).first().screenshot();
  await p.evaluate(() => document.getElementById('hide-text')?.remove());
  return p.evaluate(async ({ b64, boxes }) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
    const k = img.width / document.querySelector('[data-pg="hypercar"]').getBoundingClientRect().width || 2;
    const lum = (r, gg, bb) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(gg) + 0.0722 * f(bb); };
    let worst = { ratio: 99 };
    for (const b of boxes) {
      const [r, gg, bb] = b.c.match(/\d+(\.\d+)?/g).map(Number), lt = lum(r, gg, bb);
      const d = g.getImageData(Math.max(0, Math.floor(b.x * k)), Math.max(0, Math.floor(b.y * k)), Math.max(1, Math.floor(b.w * k)), Math.max(1, Math.floor(b.h * k))).data;
      let ratio = 99;
      for (let i = 0; i < d.length; i += 4) { const lb = lum(d[i], d[i + 1], d[i + 2]); const cr = (Math.max(lt, lb) + 0.05) / (Math.min(lt, lb) + 0.05); if (cr < ratio) ratio = cr; }
      if (ratio < worst.ratio) worst = { ratio, t: b.t };
    }
    return { worst: `${worst.ratio.toFixed(2)}:1 ("${worst.t}")`, minFont: Math.min(...boxes.map((b) => b.fs)) };
  }, { b64: buf.toString('base64'), boxes });
}
async function report(p, sel) {
  return p.evaluate((sel) => {
    const c = document.querySelector(sel), r = c.getBoundingClientRect();
    const wrap = [...c.querySelectorAll('.pg-meter-label, h3, .pg-hyper-name, .pg-chip')].filter((e) => e.getClientRects().length > 1 || e.getBoundingClientRect().height > parseFloat(getComputedStyle(e).fontSize) * 2.1).map((e) => e.textContent);
    const clipped = [...c.querySelectorAll('*')].filter((e) => !e.closest('.pg-sr, .pgx-car') && e.getBoundingClientRect().width > 2 && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible').map((e) => e.className);
    const go = document.querySelector('.btn.go')?.getBoundingClientRect(), tabs = document.querySelector('.mp-tabs')?.getBoundingClientRect();
    return `wide=${document.documentElement.scrollWidth > innerWidth + 1} card=${Math.round(r.width)}x${Math.round(r.height)} picture=${!!c.querySelector('.pgx-car img')} wraps=${JSON.stringify(wrap)} clipped=${JSON.stringify(clipped)}`
      + (go && tabs && tabs.height ? ` startGap=${Math.round(tabs.top - go.bottom)}` : '') + ` text="${c.querySelector('[data-pg="hypercar-text"]')?.textContent}"`;
  }, sel);
}
async function shot(p, name, sel) {
  if (!(await p.$(sel))) { lines.push(`${SET}-${name}.png: no ${sel}`); return; }
  await p.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: 'center' }), sel);
  await p.waitForTimeout(500);
  await p.screenshot({ path: path.join(OUT, `${SET}-${name}.png`) });
  const c = await contrast(p, sel).catch((e) => ({ worst: 'n/a ' + String(e).slice(0, 80), minFont: 0 }));
  lines.push(`${SET}-${name}.png ${await report(p, sel)} contrast=${c.worst} minFont=${c.minFont}`);
}
const HOME = '.mp-slot [data-pg="hypercar"]';
try {
  const m = await open({ width: 390, height: 844 }, true);
  for (const k of (process.env.ALL_STATES ? ['none', 'part', 'one-done'] : ['part'])) { await state(m.p, k); await still(m.p, true); await m.p.evaluate(() => scrollTo(0, 0)); await shot(m.p, `home-hypercar-${k}-390x844`, HOME); }
  await m.p.locator('.mp-carline').click();
  await m.p.waitForSelector('.gcell[data-car="oc-hyper"]');
  await m.p.locator('.gcell[data-car="oc-hyper"]').click();
  await m.p.waitForSelector('.gcell.centred[data-car="oc-hyper"]');
  await still(m.p, true);
  lines.push('garage cards with the road: ' + await m.p.evaluate(() => [...document.querySelectorAll('[data-pg="hypercar"]')].map((e) => e.parentElement.className + ' < ' + e.closest('[data-car]')?.dataset.car).join(' | ')));
  await shot(m.p, 'garage-hypercar-390x844', '.gcell[data-car="oc-hyper"] [data-pg="hypercar"]');
  lines.push('390 page errors: ' + m.errors.length);
  await m.ctx.close();
  const e = await open({ width: 390, height: 844 }, true);
  await state(e.p, 'earned'); await still(e.p, true); await e.p.evaluate(() => scrollTo(0, 0));
  await shot(e.p, 'home-hypercar-earned-390x844', HOME);
  lines.push('390 (earned) page errors: ' + e.errors.length);
  await e.ctx.close();
  if (process.env.ALL_STATES) {
  const n = await open({ width: 390, height: 844 }, true);
  await state(n.p, 'part'); await still(n.p, false);
  await shot(n.p, 'home-hypercar-no-still-390x844', HOME);
  lines.push('390 (no still) page errors: ' + n.errors.length);
  await n.ctx.close();
  }
  const s = await open({ width: 844, height: 390 }, true);
  await state(s.p, 'part'); await still(s.p, true);
  await shot(s.p, 'home-hypercar-844x390', HOME);
  lines.push('844 page errors: ' + s.errors.length);
  await s.ctx.close();
  const d = await open({ width: 1280, height: 720 }, false);
  await state(d.p, 'part'); await still(d.p, true);
  await shot(d.p, 'home-hypercar-1280x720', '[data-pg="hypercar"]');
  lines.push('1280 page errors: ' + d.errors.length);
  await d.ctx.close();
} finally { await browser.close(); }
console.log(lines.join('\n'));
