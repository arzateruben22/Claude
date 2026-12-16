// Renders the house card art (cards-b: freeway-signs, orange-groves, golden-hour, night-drive).
// Run from the game folder (top-speed-ultra):
//   node control/gfx/house-2026-12-16/cards-b/render.mjs check <collection> <out.png>
//     one page: the collection at 240 px and 64 px on #030915 and on #E8ECEF
//   node control/gfx/house-2026-12-16/cards-b/render.mjs sheet <out.jpg> [collections...]
//     contact sheet: per collection a 240 px row and a 64 px row, labelled with name and rarity
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';

const root = process.cwd();
const data = JSON.parse(readFileSync(resolve(root, 'src/game/house/data.json'), 'utf8'));
const names = Object.fromEntries(data.collections.map((c) => [c.id, c.name]));
const art = (c) => pathToFileURL(resolve(root, 'src/game/house/art', c.col, c.id.split('.')[1] + '.svg')).href;
const cardsOf = (col) => data.cards.filter((c) => c.col === col);
const css = `body{margin:0;font:13px/1.3 system-ui,sans-serif}
.p{padding:16px 20px}.d{background:#030915;color:#cfd8e3}.l{background:#E8ECEF;color:#223}
.row{display:flex;gap:10px;margin:6px 0 12px}.c{width:240px}.c small{display:block;opacity:.75;height:30px}
img{display:block}.s{display:flex;gap:16px;align-items:flex-end}.s img{width:64px;height:64px}
.big img{width:240px;height:240px}h2{margin:4px 0;font-size:16px}`;
const label = (c) => `${c.name} · ${c.r} ${c.fam}`;

const [mode, ...args] = process.argv.slice(2);
let html, out, full = true;
if (mode === 'check') {
  const [col, o] = args; out = o;
  const cs = cardsOf(col);
  const panel = (cls) => `<div class="p ${cls}"><h2>${names[col]} (${cls === 'd' ? '#030915' : '#E8ECEF'})</h2>
  <div class="row big" style="flex-wrap:wrap;width:1250px">${cs.map((c) => `<div class="c"><img src="${art(c)}"><small>${label(c)}</small></div>`).join('')}</div>
  <div class="s">${cs.map((c) => `<img src="${art(c)}" title="${c.name}">`).join('')}</div></div>`;
  html = `<style>${css}</style>${panel('d')}${panel('l')}`;
} else if (mode === 'sheet') {
  const [o, ...cols] = args; out = o;
  const list = cols.length ? cols : ['freeway-signs', 'orange-groves', 'golden-hour', 'night-drive'];
  html = `<style>${css}</style><div class="p d">${list.map((col) => { const cs = cardsOf(col); return `<h2>${names[col]}</h2>
  <div class="row big">${cs.map((c) => `<div class="c"><img src="${art(c)}"><small>${label(c)}</small></div>`).join('')}</div>
  <div class="row" style="gap:186px;padding-left:88px">${cs.map((c) => `<img src="${art(c)}" style="width:64px;height:64px">`).join('')}</div>`; }).join('')}</div>`;
} else { console.error('usage: render.mjs check <collection> <out.png> | sheet <out.jpg> [collections...]'); process.exit(1); }

const page$ = resolve(tmpdir(), `house-cards-b-${process.pid}.html`);
writeFileSync(page$, `<!doctype html><meta charset="utf-8">${html}`);
const flags = ['--use-angle=swiftshader', '--allow-file-access-from-files'];
const browser = await chromium.launch({ args: flags }).catch(() => chromium.launch({ args: flags, executablePath: '/opt/pw-browsers/chromium' }));
const page = await browser.newPage({ viewport: { width: mode === 'sheet' ? 2560 : 1290, height: 800 } });
await page.goto(pathToFileURL(page$).href);
await page.waitForLoadState('load');
const bad = await page.evaluate(() => [...document.images].filter((i) => !i.naturalWidth).map((i) => i.src));
if (bad.length) console.error('MISSING/BROKEN:', bad.join('\n'));
await page.screenshot({ path: out, fullPage: full, ...(out.endsWith('.jpg') ? { type: 'jpeg', quality: 86 } : {}) });
await browser.close();
console.log('wrote', out);
