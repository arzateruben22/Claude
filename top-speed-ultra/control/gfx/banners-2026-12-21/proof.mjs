// Proof frames of the menu with the mode-card pictures, and the labels' contrast measured on the real pixels.
//   node control/gfx/banners-2026-12-21/proof.mjs <game.html> [--out=control/gfx/banners-2026-12-21]
// Frames: menu-390x844@1x/@2x and menu-1440x900@1x/@2x (PNG), Free Drive picked, then Pursuit picked at 390 x 844.
// Contrast: for each card's label, the text is made transparent (shadow off too, so the shadow's help is not counted),
// the label's box is screenshotted at DPR 1 and every pixel's relative luminance is read; the ratio is the label colour
// against the brightest pixel in the box (the worst case) and against the 95th percentile. 4.5:1 is the floor.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { inflateSync } from 'node:zlib';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..', '..');
const { chromium } = createRequire(path.join(ROOT, 'package.json'))('playwright');
const game = process.argv[2];
const OUT = path.resolve((process.argv.find((a) => a.startsWith('--out=')) ?? `--out=${path.join(ROOT, 'control/gfx/banners-2026-12-21')}`).slice(6));
mkdirSync(OUT, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));

// a minimal PNG reader (8-bit RGB/RGBA, no interlace), enough for Chromium's screenshots
function png(buf) {
  let o = 8, w = 0, h = 0, ct = 0; const idat = [];
  while (o < buf.length) {
    const len = buf.readUInt32BE(o), type = buf.toString('ascii', o + 4, o + 8), d = buf.subarray(o + 8, o + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; }
    if (type === 'IDAT') idat.push(d);
    o += 12 + len;
  }
  const bpp = ct === 6 ? 4 : 3, raw = inflateSync(Buffer.concat(idat)), px = Buffer.alloc(w * h * bpp), st = w * bpp;
  for (let y = 0; y < h; y++) {
    const f = raw[y * (st + 1)], line = raw.subarray(y * (st + 1) + 1, (y + 1) * (st + 1));
    for (let x = 0; x < st; x++) {
      const a = x >= bpp ? px[y * st + x - bpp] : 0, b = y ? px[(y - 1) * st + x] : 0, c = x >= bpp && y ? px[(y - 1) * st + x - bpp] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const pred = f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : f === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? b : c) : 0;
      px[y * st + x] = (line[x] + pred) & 255;
    }
  }
  return { w, h, bpp, px };
}
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

async function menu(w, h, dpr) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, isMobile: w < 600, hasTouch: w < 600 });
  await ctx.addInitScript(() => {
    localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', v: 6, qualityChosen: true }));
    localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-12-21', rounds: [] }));
    localStorage.setItem('tsu.founderReveal', '1');
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(600000);
  await page.goto(pathToFileURL(path.resolve(game)).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu .mode-pic img'), null, { timeout: 600000 });
  await page.waitForFunction(() => [...document.querySelectorAll('.mode-pic img')].every((i) => i.complete && i.naturalWidth > 0));
  await page.waitForTimeout(1500);
  return { ctx, page };
}

async function contrast(page, tag) {
  const out = [];
  for (const t of ['free', 'pursuit']) {
    const info = await page.evaluate((t) => {
      const b = document.querySelector(`.mode-cell[data-tile="${t}"] .mode-text b`), color = getComputedStyle(b).color, r = b.getBoundingClientRect();
      const prev = [b.style.color, b.style.textShadow];
      b.style.color = 'transparent'; b.style.textShadow = 'none';
      window.__prev = prev;
      return { color, box: [r.x, r.y, r.width, r.height], on: b.closest('.mode-cell').classList.contains('on') };
    }, t);
    await page.waitForTimeout(150);
    const [x, y, w, h] = info.box;
    const shot = png(await page.screenshot({ clip: { x: Math.max(0, x - 2), y: Math.max(0, y - 2), width: w + 4, height: h + 4 }, scale: 'css' }));
    await page.evaluate((t) => { const b = document.querySelector(`.mode-cell[data-tile="${t}"] .mode-text b`); [b.style.color, b.style.textShadow] = window.__prev; }, t);
    const ls = [];
    for (let i = 0; i < shot.w * shot.h; i++) ls.push(lum(shot.px[i * shot.bpp], shot.px[i * shot.bpp + 1], shot.px[i * shot.bpp + 2]));
    ls.sort((a, b) => a - b);
    const [r, g, b] = info.color.match(/\d+/g).map(Number), lt = lum(r, g, b);
    const res = { tag, card: t, picked: info.on, label: info.color, box: info.box.map(Math.round), worst: +ratio(lt, ls.at(-1)).toFixed(2), p95: +ratio(lt, ls[Math.floor(ls.length * 0.95)]).toFixed(2) };
    console.log(JSON.stringify(res));
    out.push(res);
  }
  return out;
}

const results = [];
try {
  for (const [w, h] of [[390, 844], [1440, 900]]) {
    for (const dpr of [1, 2]) {
      const { ctx, page } = await menu(w, h, dpr);
      await page.screenshot({ path: path.join(OUT, `menu-${w}x${h}@${dpr}x.png`) });
      console.log(`menu-${w}x${h}@${dpr}x.png`, JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.mode-cell')].map((c) => { const r = c.getBoundingClientRect(), i = c.querySelector('img'); return { tile: c.dataset.tile, card: [r.x, r.y, r.width, r.height].map(Math.round), img: i.currentSrc.length }; }))));
      if (dpr === 1) {
        results.push(...await contrast(page, `${w}x${h} Free Drive picked`));
        await page.evaluate(() => document.querySelector('.mode-cell[data-tile="pursuit"] .mode').click());
        await page.waitForTimeout(800);
        await page.screenshot({ path: path.join(OUT, `menu-${w}x${h}-pursuit@1x.png`) });
        results.push(...await contrast(page, `${w}x${h} Pursuit picked`));
      }
      await ctx.close();
    }
  }
} finally {
  writeFileSync(path.join(OUT, 'contrast.json'), JSON.stringify(results, null, 1));
  await browser.close();
}
const low = results.filter((r) => r.worst < 4.5);
console.log(low.length ? `BELOW 4.5:1 (worst pixel): ${JSON.stringify(low)}` : `all ${results.length} labels 4.5:1 or better against the brightest pixel behind them`);
process.exitCode = low.length ? 1 : 0;
