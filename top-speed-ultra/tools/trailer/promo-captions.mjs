// The promo trailer's captions (control/trailer-promo-2026-12-16/PLAN.md, "Captions"): one transparent 1080x1920 PNG
// per shot, big and bold for a phone, in the game's Ultra tokens (PROJECT_OC_STYLE_GUIDE.md: #030915 / #DDE9F3 /
// #8BD6FF / #408CFF / #F6FBFF) and the v60 lower thirds' fonts: Big Shoulders Display 900 (the game's --f-display,
// skewed as the game's own titles are) for the words, DejaVu Sans Bold, widely tracked, for a sub-line or a label.
//   node tools/trailer/promo-captions.mjs --out=<dir> [--fonts=<dir with bsd900.ttf>] [--sheet]
// Writes <out>/cap-01.png ... cap-12.png (the names cut_promo.py reads) and, with --sheet, cap-sheet.jpg: every caption
// over a mid-grey frame with the 9:16 safe area drawn, to check by eye.
// The safe area: everything inside x 64-944, y 200-1520 of the frame, clear of the bottom 20 % (y over 1536) and the
// right 12 % (x over 950) where TikTok, Reels and Shorts draw their buttons and text, and of the top bar. The script
// measures every caption's box in the page and fails if any of it is outside.
// Without --fonts (or without bsd900.ttf there) Big Shoulders Display comes from Google Fonts, as the game loads it.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const opt = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const OUT = path.resolve(opt('out', '.')), FONTS = opt('fonts', '') && path.resolve(opt('fonts', ''));
mkdirSync(OUT, { recursive: true });
export const W = 1080, H = 1920;
export const SAFE = { x0: 64, x1: 944, y0: 200, y1: 1520 };

// at: 'top' (the plate's top at y 300, over the sky), 'low' (its bottom at y 1480, for the UI shot) or 'end' (the end
// card: no plate, centred on the safe area's middle). lines: the headline, one or two lines (the second in #8BD6FF);
// sub: a tracked sub-line under it. labels: the Retro / Ultra split's two tags.
export const CAPTIONS = [
  { n: 1, at: 'top', lines: ['Orange County.', 'But neon.'] },
  { n: 2, at: 'top', lines: ['Real OC', 'freeways'] },
  { n: 3, at: 'top', lines: ['Exit straight', 'into Anaheim'] },
  { n: 4, at: 'top', lines: ['Anaheim,', 'reimagined'] },
  { n: 5, at: 'top', lines: ['No loading', 'screens'] },
  { n: 6, at: 'top', lines: ['Park.', 'Walk in.'] },
  { n: 7, at: 'top', lines: ['The locals', 'talk back'] },
  { n: 8, at: 'top', lines: ["...and there's", 'always that', 'one guy'] },
  { n: 9, at: 'top', lines: ['Outrun', 'the heat'] },
  { n: 10, at: 'low', lines: ['Earn the', 'OC Hypercar'], sub: '400 miles + a 4:00 Heat 5 chase' },
  { n: 11, at: 'top', lines: ['Retro', 'or Ultra'], labels: [['Retro Low', 'left'], ['Ultra', 'right']] },
  { n: 12, at: 'end', lines: ['Coming soon'], sub: 'on iPhone' },
];

const fontCss = FONTS && existsSync(path.join(FONTS, 'bsd900.ttf'))
  ? `@font-face { font-family: 'Big Shoulders Display'; font-weight: 900; src: url('${pathToFileURL(path.join(FONTS, 'bsd900.ttf')).href}') format('truetype'); }`
  : '@import url("https://fonts.googleapis.com/css2?family=Big+Shoulders+Display:wght@900&display=block");';
const css = `${fontCss}
html, body { margin: 0; width: ${W}px; height: ${H}px; background: transparent; overflow: hidden; }
body.sheet { background: #6b7280; }
.cap { position: absolute; box-sizing: border-box; padding: 26px 40px 30px 46px; border-radius: 10px;
  background: rgba(3, 9, 21, 0.74); box-shadow: 0 10px 40px rgba(3, 9, 21, 0.45); }
.cap::before { content: ''; position: absolute; left: 0; top: 18px; bottom: 18px; width: 8px; border-radius: 0 4px 4px 0; background: #408CFF;
  box-shadow: 0 0 18px rgba(64, 140, 255, 0.7); }
.cap.end { background: none; box-shadow: none; padding: 0; text-align: center; }
.cap.end::before { display: none; }
.h { margin: 0; font: 900 140px/0.9 'Big Shoulders Display'; letter-spacing: 0.015em; text-transform: uppercase; white-space: nowrap;
  transform: skewX(-8deg); transform-origin: left bottom; color: #F6FBFF; text-shadow: 0 3px 0 rgba(3, 9, 21, 0.55); }
.h + .h { color: #8BD6FF; text-shadow: 0 0 22px rgba(64, 140, 255, 0.55), 0 3px 0 rgba(3, 9, 21, 0.55); }
.cap.end .h { transform-origin: center bottom; }
.sub { margin: 20px 0 0; font: 700 38px/1.15 'DejaVu Sans'; letter-spacing: 0.08em; text-transform: uppercase; color: #DDE9F3; white-space: nowrap; }
.cap.end .sub { margin-top: 26px; font-size: 44px; letter-spacing: 0.34em; color: #8BD6FF; text-shadow: 0 0 20px rgba(64, 140, 255, 0.5); }
.tag { position: absolute; box-sizing: border-box; padding: 16px 24px; border-radius: 10px; font: 700 44px/1 'DejaVu Sans'; letter-spacing: 0.14em;
  text-transform: uppercase; white-space: nowrap; }
/* Retro Low's tag in the LOW direction's own tokens (#18235D / #FFBD3D), Ultra's in Ultra's */
.tag.left { background: rgba(24, 35, 93, 0.9); color: #FFBD3D; border-radius: 4px; }
.tag.right { background: rgba(3, 9, 21, 0.82); color: #8BD6FF; box-shadow: inset 0 0 0 2px rgba(139, 214, 255, 0.55); }
.safe { position: absolute; left: ${SAFE.x0}px; top: ${SAFE.y0}px; width: ${SAFE.x1 - SAFE.x0}px; height: ${SAFE.y1 - SAFE.y0}px; outline: 3px dashed #ff3b3b; }
.zone { position: absolute; background: rgba(255, 59, 59, 0.25); }
`;

const browser = await chromium.launch({ executablePath: process.env.TRAILER_CHROME || '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage();
const HTML = path.join(OUT, 'promo-captions.html');
writeFileSync(HTML, `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body></body></html>`);
await page.goto(pathToFileURL(HTML).href);
await page.evaluate(async () => { await document.fonts.load("900 140px 'Big Shoulders Display'"); await document.fonts.load("700 31px 'DejaVu Sans'"); await document.fonts.ready; });
const bsd = await page.evaluate(() => document.fonts.check("900 140px 'Big Shoulders Display'"));
if (!bsd) { console.error('Big Shoulders Display 900 did not load (give --fonts=<dir with bsd900.ttf>)'); process.exit(2); }

const draw = (c, sheet) => page.evaluate(({ c, sheet, SAFE, W }) => {
  document.body.innerHTML = ''; document.body.className = sheet ? 'sheet' : '';
  const box = document.createElement('div'); box.className = 'cap' + (c.at === 'end' ? ' end' : '');
  for (const t of c.lines) { const h = document.createElement('p'); h.className = 'h'; h.textContent = t; box.appendChild(h); }
  if (c.sub) { const s = document.createElement('p'); s.className = 'sub'; s.textContent = c.sub; box.appendChild(s); }
  document.body.appendChild(box);
  // the headline's size: the largest from 150 px down that fits the safe width with the plate's padding (the skew
  // leans the tops right by tan(8 deg) of the line height: counted)
  const maxW = SAFE.x1 - SAFE.x0 - (c.at === 'end' ? 0 : 86) - 24;
  let size = c.at === 'end' ? 150 : 150;
  const fit = () => Math.max(...[...box.querySelectorAll('.h')].map((h) => h.scrollWidth + Math.tan(8 * Math.PI / 180) * h.offsetHeight));
  for (; size >= 84; size -= 2) { box.querySelectorAll('.h').forEach((h) => { h.style.fontSize = `${size}px`; }); if (fit() <= maxW) break; }
  const r = box.getBoundingClientRect();
  if (c.at === 'top') { box.style.left = `${SAFE.x0 + 8}px`; box.style.top = '300px'; }
  else if (c.at === 'low') { box.style.left = `${SAFE.x0 + 8}px`; box.style.top = `${1480 - r.height}px`; }
  else { box.style.left = `${(SAFE.x0 + SAFE.x1) / 2 - r.width / 2}px`; box.style.top = '1090px'; }
  for (const [text, side] of c.labels ?? []) {
    const t = document.createElement('div'); t.className = 'tag ' + side; t.textContent = text; document.body.appendChild(t);
    const tr = t.getBoundingClientRect();
    t.style.top = '1400px'; t.style.left = side === 'left' ? `${SAFE.x0 + 8}px` : `${SAFE.x1 - 8 - tr.width}px`;
  }
  if (sheet) {
    const s = document.createElement('div'); s.className = 'safe'; document.body.appendChild(s);
    for (const [l, t, w, h] of [[0, 1536, W, 384], [950, 0, 130, 1920]]) { const z = document.createElement('div'); z.className = 'zone'; Object.assign(z.style, { left: `${l}px`, top: `${t}px`, width: `${w}px`, height: `${h}px` }); document.body.appendChild(z); }
  }
  // every drawn piece's box, the skewed tops included (the glyphs' own ink is inside the plate's padding)
  const boxes = [box, ...document.querySelectorAll('.tag')].map((e) => { const b = e.getBoundingClientRect(); return [Math.floor(b.left), Math.floor(b.top), Math.ceil(b.right), Math.ceil(b.bottom)]; });
  // (a line's own box: getBoundingClientRect includes its skew)
  const lines = [...box.querySelectorAll('.h')].map((h) => { const b = h.getBoundingClientRect(); return [Math.floor(b.left), Math.ceil(b.right)]; });
  return { size, boxes, lines };
}, { c, sheet, SAFE, W });

const report = [];
for (const c of CAPTIONS) {
  const m = await draw(c, false);
  await page.waitForTimeout(150);
  const file = path.join(OUT, `cap-${String(c.n).padStart(2, '0')}.png`);
  await page.screenshot({ path: file, omitBackground: true });
  const out = m.boxes.filter(([l, t, r, b]) => l < SAFE.x0 || t < SAFE.y0 || r > SAFE.x1 || b > SAFE.y1).concat(m.lines.filter(([l, r]) => l < SAFE.x0 || r > SAFE.x1).map(([l, r]) => [l, 'ink', r]));
  report.push({ n: c.n, text: [...c.lines, c.sub ?? ''].join(' / ').replace(/ \/ $/, ''), size: m.size, boxes: m.boxes, safe: out.length === 0 });
  console.log(JSON.stringify(report[report.length - 1]));
}
if (process.argv.includes('--sheet')) {
  // every caption over grey with the safe area (dashed) and the platforms' zones (red), four across
  const tiles = [];
  for (const c of CAPTIONS) { await draw(c, true); await page.waitForTimeout(100); tiles.push((await page.screenshot({ type: 'png' })).toString('base64')); }
  const cols = 4, tw = 270, th = 480;
  await page.setViewportSize({ width: cols * tw, height: Math.ceil(tiles.length / cols) * th });
  await page.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},${tw}px);background:#000">${tiles.map((t) => `<img src="data:image/png;base64,${t}" width="${tw}" height="${th}">`).join('')}</body>`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(OUT, 'cap-sheet.jpg'), type: 'jpeg', quality: 88, fullPage: true });
}
await browser.close();
writeFileSync(path.join(OUT, 'captions.json'), JSON.stringify(report, null, 1));
if (report.some((r) => !r.safe)) { console.error('a caption leaves the safe area:', report.filter((r) => !r.safe).map((r) => r.n).join(', ')); process.exit(1); }
