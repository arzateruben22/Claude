// Card art proof renders (house card book, agent A's four collections).
// Run from the game folder:
//   node control/gfx/house-2026-12-16/cards-a/render.mjs review <collection> [out.png]
//   node control/gfx/house-2026-12-16/cards-a/render.mjs sheet [out.jpg]
//   node control/gfx/house-2026-12-16/cards-a/render.mjs zoom <collection> <out.png> [name,name]
// review: the collection's 10 SVGs at 240 px and 64 px on #030915 and on #E8ECEF (two PNGs: -dark, -light).
// sheet:  all four collections, a 240 px row and a 64 px row each, labelled with name and rarity (JPEG).
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const game = resolve(here, '../../../..');
const artDir = resolve(game, 'src/game/house/art');
const data = JSON.parse(readFileSync(resolve(game, 'src/game/house/data.json'), 'utf8'));
const MINE = ['tyre-shop', 'diamond-nights', 'game-night', 'coast-patrol'];
const [mode = 'review', a1, a2] = process.argv.slice(2);

const cardsOf = (col) => data.cards.filter((c) => c.col === col);
const fileOf = (c) => resolve(artDir, c.col, c.id.split('.')[1] + '.svg');
const src = (c) => existsSync(fileOf(c))
  ? 'data:image/svg+xml;base64,' + readFileSync(fileOf(c)).toString('base64')
  : '';
const colName = (id) => data.collections.find((c) => c.id === id).name;

function reviewHtml(col, bg, fg) {
  const cs = cardsOf(col);
  const big = (list) => `<div class="row">${list.map((c) => `<figure><img width="240" height="240" src="${src(c)}"><figcaption>${c.name} · ${c.r}</figcaption></figure>`).join('')}</div>`;
  return `<!doctype html><html><body style="margin:0;background:${bg};color:${fg};font:13px system-ui,sans-serif;padding:16px;width:1300px">
<style>.row{display:flex;gap:12px;margin-bottom:12px}figure{margin:0}figcaption{margin-top:4px;opacity:.8}.s img{width:64px;height:64px}</style>
<div style="margin-bottom:8px;font-weight:700">${colName(col)} on ${bg}</div>
${big(cs.slice(0, 5))}${big(cs.slice(5))}
<div class="row s">${cs.map((c) => `<img src="${src(c)}">`).join('')}</div></body></html>`;
}

function sheetHtml() {
  const block = (col) => {
    const cs = cardsOf(col);
    return `<section><h2>${colName(col)}</h2>
<div class="row">${cs.map((c) => `<figure><img width="240" height="240" src="${src(c)}"><figcaption><b>${c.name}</b><br>${c.fam} · ${c.r}</figcaption></figure>`).join('')}</div>
<div class="row small">${cs.map((c) => `<figure><img width="64" height="64" src="${src(c)}"><figcaption>${c.r}</figcaption></figure>`).join('')}</div></section>`;
  };
  return `<!doctype html><html><body style="margin:0;background:#030915;color:#DDE9F3;font:14px system-ui,sans-serif;padding:20px;width:2600px">
<style>h2{margin:8px 0;font-size:22px}.row{display:flex;gap:12px;margin-bottom:10px}figure{margin:0;width:240px}figcaption{margin-top:4px;line-height:1.3}.small figure{width:240px;display:flex;align-items:center;gap:8px}.small figcaption{opacity:.7}section{margin-bottom:18px}</style>
<div style="font-size:16px;opacity:.8">House card book, cards A (tyre-shop, diamond-nights, game-night, coast-patrol): 240 px and 64 px</div>
${MINE.map(block).join('')}</body></html>`;
}

const launchArgs = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args: launchArgs })
  .catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: launchArgs }));
const page = await browser.newPage({ viewport: { width: 1340, height: 900 }, deviceScaleFactor: 1 });
if (mode === 'review') {
  const col = a1;
  const out = a2 || resolve(here, `review-${col}`);
  for (const [bg, fg, tag] of [['#030915', '#DDE9F3', 'dark'], ['#E8ECEF', '#1A1F26', 'light']]) {
    await page.setContent(reviewHtml(col, bg, fg));
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${out}-${tag}.png`, fullPage: true });
  }
  // the 64 px row alone, enlarged x3 (nearest) to judge the phone thumbnail
  await page.setViewportSize({ width: 2000, height: 300 });
  const cs = cardsOf(col);
  await page.setContent(`<!doctype html><body style="margin:0;background:#030915;padding:10px;display:flex;gap:12px">${cs.map((c) => `<img style="width:64px;height:64px" src="${src(c)}">`).join('')}</body>`);
  await page.waitForTimeout(150);
  const shot = await page.screenshot({ clip: { x: 0, y: 0, width: 10 * 76 + 10, height: 84 } });
  const p2 = await browser.newPage({ viewport: { width: 2400, height: 260 } });
  await p2.setContent(`<!doctype html><body style="margin:0;background:#000"><img style="width:${(10 * 76 + 10) * 3}px;image-rendering:pixelated" src="data:image/png;base64,${shot.toString('base64')}">`);
  await p2.waitForTimeout(100);
  await p2.screenshot({ path: `${out}-64x3.png`, fullPage: true });
} else if (mode === 'zoom') {
  // zoom <collection> <out.png> name,name,... : chosen cards at 480 px
  const names = (process.argv[5] || '').split(',');
  const cs = cardsOf(a1).filter((c) => !names[0] || names.includes(c.id.split('.')[1]));
  await page.setViewportSize({ width: 1000, height: 500 });
  await page.setContent(`<!doctype html><body style="margin:0;background:#030915;display:flex;flex-wrap:wrap;gap:8px;padding:8px;width:984px">${cs.map((c) => `<img width="480" height="480" src="${src(c)}">`).join('')}</body>`);
  await page.waitForTimeout(150);
  await page.screenshot({ path: a2, fullPage: true });
} else {
  const out = a1 || resolve(here, 'sheet.jpg');
  await page.setViewportSize({ width: 2640, height: 1200 });
  await page.setContent(sheetHtml());
  await page.waitForTimeout(300);
  await page.screenshot({ path: out, fullPage: true, type: 'jpeg', quality: 86 });
}
await browser.close();
console.log('ok');
