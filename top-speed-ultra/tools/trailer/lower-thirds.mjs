// The owner's lower thirds, re-set for the trailer update (control/trailer-update-2026-12-07/README.md). The owner's
// edit (owner-refs/video/trailer-2026-12-06/) set them in the game's own chrome word (src/ui/styles.css `.word`:
// Big Shoulders Display 900, skewX(-8deg), the chrome gradient with the brush and noise, the split copies a pixel
// either side) in the Rossini GT's palette, over a DejaVu Sans Bold sub-line with an orange rule. Sizes, tracking and
// places were fitted to the owner's own frames (IoU against the still pixels of his frames 129-173 and 436-526).
//   node tools/trailer/lower-thirds.mjs --fonts=<dir with bsd900.ttf> --out=<dir> [--shift=405:dx,dy;sun:dx,dy]
// Writes <out>/lt-405.png and <out>/lt-sun.png: 1920x1080, transparent, to overlay on the footage.
// Big Shoulders Display is the game's --f-display (index.html loads it from Google Fonts); the TTF is the same
// family from the same source, loaded locally so the render does not depend on the network.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const opt = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const FONTS = path.resolve(opt('fonts', 'fonts')), OUT = path.resolve(opt('out', '.'));
mkdirSync(OUT, { recursive: true });
const shift = Object.fromEntries(opt('shift', '').split(';').filter(Boolean).map((s) => { const [k, v] = s.split(':'); return [k, v.split(',').map(Number)]; }));

// the fitted type (headline: size px, tracking em; sub-line pieces: text and its pen x; one baseline each)
const LT = {
  // (fitted 2026-12-07: headline IoU 0.90 for the 405 and 0.77 for Sunrise against the owner's still pixels; the 405's
  // sub-line pieces 0.81 / 0.69 / 0.66. The owner's Sunrise sub-line read "FIVE CARS' ONE COAST' YOUR PACE'", its full
  // stops drawn as raised ticks; the brief's line, with full stops, is set at his place and size.)
  '405': { head: 'The real 405', size: 94, track: 0.05, x: 86, subs: [['Orange County', 155], ['/', 432], ['Built from open map data', 464]] },
  sun: { head: 'Sunrise to midnight', size: 81, track: 0.055, x: 91, subs: [['Six cars. One coast. Your pace.', 155]] },
  // (the v60 trailer, control/trailer-v60-2026-12-14: the same type, for the city, Pursuit and the two venues)
  anaheim: { head: 'Anaheim streets', size: 81, track: 0.055, x: 91, subs: [['Off the freeway. Into the city.', 155]] },
  pursuit: { head: 'Pursuit', size: 94, track: 0.05, x: 86, subs: [['Outrun the heat.', 155]] },
  venues: { head: 'Park. Walk in.', size: 81, track: 0.055, x: 91, subs: [["Vega & Vinnie's", 155], ['/', 432], ['Diamond Boulevard', 464]] },
};
// (--p405=size,track,x and --psun=size,track,x override the headline's fit, for the alignment search)
for (const id of Object.keys(LT)) { const v = opt(`p${id}`, ''); if (v) { const [size, track, x] = v.split(',').map(Number); Object.assign(LT[id], { size, track, x }); } }
const HEAD_BASE = 917, SUB_BASE = 971, SUB_PX = 24, SUB_TRACK = 0.08;
const RULE = { x: 91, y: 962, w: 48, h: 3 };

const css = `
@font-face { font-family: 'BSD'; font-weight: 900; src: url('${pathToFileURL(path.join(FONTS, 'bsd900.ttf')).href}') format('truetype'); }
html, body { margin: 0; width: 1920px; height: 1080px; background: transparent; overflow: hidden; }
:root {
  /* the Rossini GT's atmosphere (styles.css :root[data-car="rossini-gt"]) and the shared chrome tokens */
  --chrome-hi: #ffffff; --chrome: #d4cfe2; --chrome-lo: #6a6380; --chrome-deep: #2b2538; --sheen: rgba(255, 255, 255, 0.07); --clear: transparent;
  --ice-deep: #c24f00; --cyan: #febc31;
  --g-chrome: linear-gradient(180deg, var(--chrome-hi) 0%, var(--chrome) 34%, var(--chrome-lo) 49%, var(--chrome-deep) 52%, var(--chrome) 60%, var(--chrome-hi) 78%, var(--chrome) 100%);
  --g-brush: repeating-linear-gradient(90deg, var(--sheen) 0 1px, var(--clear) 1px 3px);
  --noise: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='140' height='140'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 .7 0 0 0 -.1'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
}
/* styles.css .word, as the game draws its chrome word */
.word { position: absolute; isolation: isolate; display: inline-block; margin: 0; font: 900 30px/0.9 'BSD'; letter-spacing: 0.06em; text-transform: uppercase;
  transform: skewX(-8deg); transform-origin: left bottom; white-space: nowrap; filter: drop-shadow(0 2px 1.5px rgba(0, 0, 0, 0.6)); }
.word span { position: relative; display: inline-block; padding-right: 0.04em; background: var(--noise), var(--g-brush), var(--g-chrome);
  -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: var(--clear); color: var(--clear); }
.word::before, .word::after { content: attr(data-text); position: absolute; left: 0; top: 0; z-index: -1; -webkit-text-fill-color: currentColor; pointer-events: none; }
.word::before { color: var(--ice-deep); transform: translate(-1px, 0); opacity: 0.85; }
.word::after { color: var(--cyan); transform: translate(1px, 0); opacity: 0.6; }
.sub { position: absolute; margin: 0; font: 700 ${SUB_PX}px/1 'DejaVu Sans'; letter-spacing: ${SUB_TRACK}em; text-transform: uppercase; color: #f6f7f8;
  white-space: nowrap; text-shadow: 0 2px 2px rgba(0, 0, 0, 0.55); }
.rule { position: absolute; left: ${RULE.x}px; top: ${RULE.y}px; width: ${RULE.w}px; height: ${RULE.h}px;
  background: linear-gradient(#f8985c 0 67%, rgba(248, 152, 92, 0.55) 67%); box-shadow: 0 2px 2px rgba(0, 0, 0, 0.45); }
`;

const browser = await chromium.launch({ executablePath: process.env.TRAILER_CHROME || '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })).newPage();
// (a file page, so it may load the local font file)
const HTML = path.join(OUT, 'lower-thirds.html');
writeFileSync(HTML, `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body></body></html>`);
await page.goto(pathToFileURL(HTML).href);
await page.evaluate(async () => { await document.fonts.load("900 94px 'BSD'"); await document.fonts.load("700 24px 'DejaVu Sans'"); });
for (const [id, lt] of Object.entries(LT)) {
  const [dx, dy] = shift[id] ?? [0, 0];
  await page.evaluate(({ lt, dx, dy, HEAD_BASE, SUB_BASE }) => {
    document.body.innerHTML = '';
    // the headline: placed by its baseline (measured from the font's own metrics in the page)
    const w = document.createElement('p'); w.className = 'word'; w.dataset.text = lt.head;
    w.style.fontSize = `${lt.size}px`; w.style.letterSpacing = `${lt.track}em`;
    const s = document.createElement('span'); s.textContent = lt.head; w.appendChild(s); document.body.appendChild(w);
    const probe = document.createElement('span'); probe.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'; s.appendChild(probe);
    const box = w.getBoundingClientRect(), base = probe.getBoundingClientRect().top;
    probe.remove();
    // (the skew is about the bottom of the box: x stays put at the bottom edge, so place by the unskewed left)
    w.style.left = `${lt.x + dx}px`; w.style.top = `${HEAD_BASE + dy - (base - box.top)}px`;
    const rule = document.createElement('div'); rule.className = 'rule'; rule.style.transform = `translate(${dx}px, ${dy}px)`; document.body.appendChild(rule);
    for (const [text, x] of lt.subs) {
      const p = document.createElement('p'); p.className = 'sub'; p.textContent = text; document.body.appendChild(p);
      const q = document.createElement('span'); q.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'; p.appendChild(q);
      const b = p.getBoundingClientRect(), bl = q.getBoundingClientRect().top; q.remove();
      p.style.left = `${x + dx}px`; p.style.top = `${SUB_BASE + dy - (bl - b.top)}px`;
    }
  }, { lt, dx, dy, HEAD_BASE, SUB_BASE });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  const fam = await page.evaluate(() => document.fonts.check("900 80px 'BSD'"));
  await page.screenshot({ path: path.join(OUT, `lt-${id}.png`), omitBackground: true });
  console.log(JSON.stringify({ id, file: path.join(OUT, `lt-${id}.png`), shift: [dx, dy], bigShouldersLoaded: fam }));
}
await browser.close();
