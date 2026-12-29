// The cars on the menu look HD, also while the player swipes from car to car (owner, 2026-12-21: "And make sure they look
// HD on the main menu as well too when navigating between cars"; owner-refs/briefs/menu-cars-hd-2026-12-21.md, "Proof").
//
//   node tests/menu-cars-hd.mjs [game.html]          every check, on dist/top-speed-ultra.html unless named
//     --only=shipped,shape,swipe,handover,strip,own,repaint,taps,body,visit,memory   some of them
//     --numbers       print the numbers and assert nothing (a build from before the pictures is measured this way)
//     --live=folder   the live full model's frames everything is held against: a build with the full model on every setting keeps
//                     them there, and a build from before it is then measured against the same ones
//     --bad=blur|small   proof that this test still sees a bad build: every picture blurred by 2 of the phone's pixels, or the
//                     live car 6% smaller than its picture; the swipe and the strip, or the hand-over and the body, must then fail
//     --out=folder    keep pictures: the home page, the garage settled, the garage in the middle of a swipe, contact strips
//
// An iPhone-sized page (393 x 852, three pixels a point) as a new player has it (Retro Low). The swipe is filmed a 60th of a
// second at a time (tests/film-lib.mjs: the page's clock is turned by hand), every frame a screenshot at full resolution, and
// in each one every card that shows its car is measured over the car's box against the same car LIVE: drawn by the game's
// own showroom stage at the card's real pixels, in the same place on the same page. `edge`: the edge energy; `fine`: the
// finest detail, what a stretched picture loses first. Both are shares of the live car's.
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gpuMemInit } from './gpu-mem.mjs';
import { FILM, png, sharpness, meanColour, difference, sizeChange } from './film-lib.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const opt = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const GAME = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? path.join(ROOT, 'dist', 'top-speed-ultra.html'));
const only = (opt('only') ?? '').split(',').filter(Boolean), numbers = process.argv.includes('--numbers'), OUT = opt('out') && path.resolve(opt('out')), LIVE = opt('live') && path.resolve(opt('live')), BAD = opt('bad');
if (!existsSync(GAME)) { console.error(`No build at ${GAME}. Run \`npm run build\` first.`); process.exit(2); }
if (OUT) mkdirSync(OUT, { recursive: true });
if (LIVE) mkdirSync(LIVE, { recursive: true });
const DPR = 3, VIEW = { width: 393, height: 852 };
// a moving card, frame by frame: at least this share of the live car's edge energy and finest detail
const SHARP = 0.9;
// a shipped picture is made crisper than the car (tools/car-pictures.mjs), to be as sharp once it is scaled to a card
const CRISP = 1.2;
// the hand-over from the picture to the live car: no size or colour jump over 3 %
const JUMP = 0.03;
// the canvas memory (MB) of the build from before the pictures, 1908419ea (this file with --numbers on it, 2026-12-21): every
// canvas on the page but the game's own drawing buffer and this test's, and of them those that showed or held the cars; the
// most in any frame of the swipe, at rest on the last car, and after resting on all six (2026-12-22). Each is held against its own
const BEFORE = { swipe: { total: 56.49, cars: 8.29 }, rest: { total: 59.64, cars: 10.06 }, visit: { first: { total: 59.64, cars: 10.06 }, repainted: { total: 59.64, cars: 10.06 } } };
// the car's box on the stage (left, top, right, bottom, as shares of a 16:9 picture): where a picture with the car differs
// from the same stage without it
const BOX = { 'rossini-brio': [0.19, 0.223, 0.849, 0.72], 'rossini-gt': [0.153, 0.22, 0.87, 0.729], 'vela-e': [0.146, 0.223, 0.879, 0.731], 'rossini-corsa': [0.129, 0.197, 0.881, 0.734], 'rossini-scarlatta': [0.14, 0.253, 0.881, 0.736], 'oc-hyper': [0.112, 0.26, 0.881, 0.736] };
BOX['oc-hyper-standard'] = BOX['oc-hyper']; BOX.oc_vespera = [0.12, 0.2, 0.86, 0.75]; BOX.oc_halo = [0.136, 0.21, 0.842, 0.625];
const PAINT = { 'rossini-gt': 0xa80d10, 'rossini-brio': 0x1d4f9c, 'rossini-corsa': 0xf5c518, 'vela-e': 0xf3f1ec, 'rossini-scarlatta': 0x9c0c1a, 'oc-hyper': 0xaeb6bf };

const MB = (b) => Math.round((b / 1048576) * 100) / 100, r2 = (v) => Math.round(v * 100) / 100, pct = (v) => `${(v * 100).toFixed(1)}%`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
function expect(ok, msg) { if (!ok && !numbers) throw new Error(msg); if (!ok) console.log(`        (would fail: ${msg})`); }
async function check(id, name, fn) {
  if (only.length && !only.includes(id)) return;
  const t0 = Date.now();
  try { const note = await fn(); results.push(true); console.log(`  ${numbers ? 'DONE' : 'PASS'}  ${name}  ${note ?? ''}  (${((Date.now() - t0) / 1000).toFixed(0)} s)`); }
  catch (e) { results.push(false); console.log(`  FAIL  ${name}  ${e.message}  (${((Date.now() - t0) / 1000).toFixed(0)} s)`); }
}
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));

// (a blank file:// page first: this Chromium can lose what the first file:// document of a context writes to storage)
const WARM = path.join(ROOT, 'tests', 'out', 'warm.html');
mkdirSync(path.dirname(WARM), { recursive: true }); if (!existsSync(WARM)) writeFileSync(WARM, '<!doctype html><meta charset="utf-8"><title>warm</title>');
// iOS past its total canvas memory: no 2D context for a canvas that has none yet (off until a check turns window.__full on)
const NO_CANVAS = () => { const gc = HTMLCanvasElement.prototype.getContext, has = new WeakSet(); window.__no = 0; HTMLCanvasElement.prototype.getContext = function (t, o) { if (t === '2d' && window.__full && !has.has(this)) { window.__no++; return null; } const c = gc.call(this, t, o); if (t === '2d' && c) has.add(this); return c; }; };
/** the game at an iPhone's size, on its menu; `storage`: what an earlier visit left on the phone */
async function open(storage = {}, { gpu = false } = {}) {
  const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: DPR, isMobile: true, hasTouch: true });
  await ctx.addInitScript((s) => { if (location.pathname.endsWith('/warm.html') || sessionStorage.getItem('hd')) return; sessionStorage.setItem('hd', '1'); localStorage.setItem('tsu.founderReveal', '1'); for (const k in s) localStorage.setItem(k, typeof s[k] === 'string' ? s[k] : JSON.stringify(s[k])); }, storage);
  // (which of the garage's cards a look is on: the OC Vespera is a card of its own since 2026-12-27, a body on the Tempesta)
  await ctx.addInitScript(() => { window.__cardOf = (show) => show?.body ?? show?.car ?? 'oc-hyper'; });
  await ctx.addInitScript(NO_CANVAS); await ctx.addInitScript(FILM); if (gpu) await ctx.addInitScript(gpuMemInit);
  const page = await ctx.newPage(); page.setDefaultTimeout(600000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(pathToFileURL(WARM).href); await page.goto(pathToFileURL(GAME).href);
  await until(page, () => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'), null, 900000);
  // (the Replay button and the caption over the hypercar's stage are not the car)
  // (nor are the name, the car's state and the count, which the garage lays over the foot of the picture since 2026-12-22: only the
  // middle card has them, so a card passing by would be held against its car with the words printed on it. The shade under them stays;
  // the same for the badge's plate and the Replay and doors buttons since 2026-12-27)
  await page.addStyleTag({ content: '.fe-replay, .fe-cap, .car-track .carhead, .car-track .carhead *, .car-track .car-lock, .car-track em.driving, .car-rail-head, .car-rail-head *, .car-track .gx-pill, .car-track .gx-tab, .car-track .gx-tab * { visibility: hidden !important; }' });
  if (BAD) await page.addStyleTag({ content: BAD === 'blur' ? `.car-still, .car-under { filter: blur(${2 / DPR}px) !important; }` : '.car-live { scale: 0.94; }' });
  return { ctx, page, errors };
}
async function until(page, fn, arg, ms = 600000, every = 250) { const t0 = Date.now(); for (;;) { if (await page.evaluate(fn, arg)) return Date.now() - t0; if (Date.now() - t0 > ms) throw new Error(`waited ${ms / 1000} s for ${String(fn).slice(0, 160)}`); await sleep(every); } }
const shot = (page, clip) => page.screenshot({ ...(clip ? { clip } : {}), animations: 'allow', caret: 'initial', scale: 'device' });
const step = (page, ms = 1000 / 60) => page.evaluate((ms) => window.__film.step(ms), ms);
const save = (name, buf) => { if (OUT) writeFileSync(path.join(OUT, name), buf); };

// in the page: a car drawn live by the game's own stage, w x h, as a canvas kept in window.__live[car]. On a build from before
// the pictures: the stage opened for it on a canvas of its own, with the build's own choice of model
const liveInPage = async ([car, paint, w, h, card]) => {
  const g = window.__game, keep = (window.__live ??= {});
  if (g.drawShipped) { keep[car] = await g.drawShipped(card && car === 'oc-hyper' && g.hypercarEdition !== 'founder' ? 'oc-hyper-standard' : car, w, h);   // (on a card: the edition the player sees)
    keep[car].__test = true; return; }
  const had = new Map(g.showStills), wait = (ms) => new Promise((r) => setTimeout(r, ms)), was = g.isCovered;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0.01;pointer-events:none'; document.body.append(cv);
  g.showStills.clear(); g.setCovered(true);
  try {
    g.openReveal(cv, false, { car, paint: car === 'oc-hyper' ? g.founder.paint.hex : paint });
    while (!(g.rv?.stage && g.rv.compiled && !g.rv.dirty && g.rv.shown > 0)) await wait(60);
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(cv, 0, 0); c.__test = true; keep[car] = c;
  } finally { g.closeReveal(); g.setCovered(was); g.showStills.clear(); for (const [k, s] of had) g.showStills.set(k, s); cv.remove(); }
};
/** the same, by way of --live's folder: written there by the build that draws the full model, read from it by one that doesn't */
async function liveCar(page, car, w, h, card = false) {
  const file = LIVE && path.join(LIVE, `${car}-${w}x${h}.png`), full = await page.evaluate(() => !!window.__game.drawShipped);
  if (LIVE && !full) {
    if (!existsSync(file)) throw new Error(`${file} is missing: run the newer build with the same --live first`);
    await page.evaluate(async ([car, src]) => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); c.__test = true; (window.__live ??= {})[car] = c; }, [car, 'data:image/png;base64,' + readFileSync(file).toString('base64')]);
    return;
  }
  await page.evaluate(liveInPage, [car, PAINT[car], w, h, card]);
  if (LIVE) writeFileSync(file, Buffer.from((await page.evaluate((car) => window.__live[car].toDataURL('image/png'), car)).split(',')[1], 'base64'));
}
// (the reference's size: the card's real pixels, and whole, even points high. At 198.56 points the browser squeezed the reference
// itself by a hair, which took half its finest detail and made this test too easy, 2026-12-22.)
const refSize = (g) => { const w = Math.round(g.pic.w * DPR); return [w, 2 * Math.floor((w / DPR) * 9 / 32 + 0.01) * DPR]; };
const carsOf = (page) => page.evaluate(() => [...document.querySelectorAll('.mp-car')].map((c) => c.dataset.car));
// the garage also has a card for each body that is on: the OC Vespera, and since 2026-12-28 the OC Halo (its switch: src/ultra/rules.ts HALO)
const { HALO } = await import('../src/ultra/rules.ts'), BODIES = ['oc_vespera', ...(HALO.on ? ['oc_halo'] : [])];
const cardIds = (page) => page.evaluate(() => [...document.querySelectorAll('.car-track > .gcell.car')].map((c) => c.dataset.car));
const picturesReady = (page) => until(page, () => window.__game.showroomQueue === 0 && document.querySelectorAll('.mp-car .car-still').length > 2 && [...document.querySelectorAll('.mp-car .car-still')].every((c) => c.dataset.ready === '1'));

// ---- the garage's carousel
async function openGarage(page) {
  // (the garage's first frames: every card's picture is there before the first of them is painted)
  await page.evaluate(() => { const seen = window.__opened = []; const see = () => { const t = document.querySelector('.car-track'); if (t) seen.push([...t.querySelectorAll('.car-still, .car-under')].filter((i) => i.tagName === 'IMG' && i.complete && i.naturalWidth > 0).length); if (seen.length < 4) requestAnimationFrame(see); }; requestAnimationFrame(see); });
  await page.locator('.mp-carline').click();
  await until(page, () => !!document.querySelector('.panel.garage .car-rail .gcell.car.centred') && window.__game.revealState.open);
  await page.waitForTimeout(700);   // (the panel's own entrance)
  return page.evaluate(() => {
    const t = document.querySelector('.car-track'), s = t.querySelector('.car-stage, .fe-stage').getBoundingClientRect(), r = t.getBoundingClientRect();
    t.style.scrollSnapType = 'none';     // (a finger on the track: nothing snaps until it lets go)
    // (the picture itself: 16:9, laid in its box as its object-fit says; the garage's box is wider than that and crops it, so the
    // car's box is a share of `pic`, not of the card. `cut`: the part of it the card shows. Both from the stage's top left)
    const b = t.querySelector('.car-still, .car-under'), q = b.getBoundingClientRect(), fit = getComputedStyle(b).objectFit, k = b.tagName !== 'IMG' || fit === 'fill' ? 0 : Math[fit === 'cover' ? 'max' : 'min'](q.width / 16, q.height / 9), W = k ? 16 * k : q.width, H = k ? 9 * k : q.height;
    const pic = { x: q.left - s.left + (q.width - W) / 2, y: q.top - s.top + (q.height - H) / 2, w: W, h: H }, cut = { l: Math.max(0, q.left - s.left), t: Math.max(0, q.top - s.top), r: Math.min(s.width, q.right - s.left), b: Math.min(s.height, q.bottom - s.top) };
    // (the row runs under the page's own margins: what shows of it ends where the first box around it that clips does)
    let left = r.left, right = r.right; for (let e = t; e && e !== document.body; e = e.parentElement) if (getComputedStyle(e).overflowX !== 'visible') { const o = e.getBoundingClientRect(); left = Math.max(left, o.left + e.clientLeft); right = Math.min(right, o.left + e.clientLeft + e.clientWidth); }
    return { pic, cut, top: s.top, w: s.width, h: s.height, left, right, mid: r.left + (r.width - s.width) / 2, xs: [...t.children].map((e) => t.scrollLeft + e.getBoundingClientRect().left - (r.left + (r.width - e.offsetWidth) / 2)) };   // (from where each card is: offsetLeft counts from the track itself or from a box around it, as the CSS has it)
  });
}
const scrollTo = (page, x) => page.evaluate((x) => { document.querySelector('.car-track').scrollLeft = x; }, x);
const cardsNow = (page) => page.evaluate(() => [...document.querySelectorAll('.car-track > .gcell.car')].map((c) => {
  const s = c.querySelector('.car-stage, .fe-stage'), r = s.getBoundingClientRect(), v = window.__game.rv, cv = s.querySelector('canvas:not(.car-still)');
  return { car: c.dataset.car, x: r.left, op: Number(getComputedStyle(c).opacity), canvas: !!cv, live: !!cv && !!v && v.canvas === cv && (v.live ?? (v.shown ?? 0) > 0) };
}));
// the part of a card's car on screen, in the screenshot's pixels (null: too little of it to measure)
function carArea(g, clip, car, x, share = 0.25) {
  const b = BOX[car], P = g.pic, C = g.cut, top = g.top - clip.y, px = (v) => Math.round(v * DPR), l = x + P.x + b[0] * P.w, r = x + P.x + b[2] * P.w;
  const x0 = px(Math.max(g.left, x + C.l, l)), x1 = px(Math.min(g.right, x + C.r, r)), y0 = px(top + Math.max(C.t, P.y + b[1] * P.h)), y1 = px(top + Math.min(C.b, P.y + b[3] * P.h));
  return x1 - x0 < share * (r - l) * DPR ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0, dx: x0 - px(x) };
}
// in the page: a reference car laid in the middle card just where its picture is: the same box, the same crop, under the same shade
const layRef = (car) => {
  const s = document.querySelector('.car-track > .gcell.car.centred').querySelector('.car-stage, .fe-stage'), i = s.querySelector('.car-still, .car-under'), c = window.__live[car];
  // (to the fraction of a point: rounded to whole ones it is drawn between the phone's pixels, and softer than the live car it stands for)
  const o = s.getBoundingClientRect(), q = i.getBoundingClientRect(), css = { position: 'absolute', left: `${q.left - o.left - s.clientLeft}px`, top: `${q.top - o.top - s.clientTop}px`, width: `${q.width}px`, height: `${q.height}px`, display: 'block', 'object-fit': getComputedStyle(i).objectFit };
  for (const [k, v] of Object.entries(css)) c.style.setProperty(k, v, 'important'); s.append(c);
};
/** the settled card of each car with the live car drawn into it at the card's real pixels: what every frame is held against */
async function liveCards(page, g, clip, cars) {
  const out = {}, settled = {};
  for (const [i, car] of cars.entries()) {
    await page.evaluate(() => window.__game.liveSeen?.clear());   // (each car's live car comes up again, as on its first visit)
    await scrollTo(page, g.xs[(i + 1) % cars.length]); await page.waitForTimeout(700); await scrollTo(page, g.xs[i]);
    await until(page, (car) => document.querySelector('.car-track > .gcell.car.centred')?.dataset.car === car && Number(getComputedStyle(document.querySelector('.car-track > .gcell.car.centred')).opacity) > 0.999, car);
    await until(page, (car) => { const g = window.__game, s = g.revealState; return s.open && window.__cardOf(g.revealShow) === car && (g.rv?.shown ?? 0) > 0 && !g.rv?.dirty && (s.live ?? true); }, car, 300000);
    await page.waitForTimeout(250);
    settled[car] = png(await shot(page, clip));
    await page.evaluate(layRef, car);
    await page.waitForTimeout(120);
    const buf = await shot(page, clip); save(`swipe-reference-${car}.png`, buf); out[car] = png(buf);
    await page.evaluate((car) => window.__live[car].remove(), car);
  }
  return { live: out, settled };
}

try {
  // ------------------------------------------------------------------------------ the pictures that ship with the game
  await check('shipped', 'each shipped picture is the car as the full model draws it now: same shape, same colour, as sharp; about 50 KB each', async () => {
    const dir = path.join(ROOT, 'src', 'ui', 'assets', 'cars'), files = readdirSync(dir).filter((f) => f.endsWith('.webp')).sort(), sizes = files.map((f) => statSync(path.join(dir, f)).size), total = sizes.reduce((a, b) => a + b, 0);
    const { ctx, page, errors } = await open();
    const out = [];
    try {
      const ids = await page.evaluate(() => window.__game.shippedCars);
      expect(ids.length === files.length && ids.every((id) => files.includes(`${id}.webp`)), `the pictures in ${dir} (${files.join()}) are not the game's (${ids.join()})`);
      for (const id of ids) {
        const u = await page.evaluate(async (id) => {
          const g = window.__game, cv = await g.drawShipped(id), i = await g.shippedImage(id), c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0);
          return { live: cv.toDataURL('image/png'), pic: c.toDataURL('image/png') };
        }, id);
        const a = png(Buffer.from(u.live.split(',')[1], 'base64')), b = png(Buffer.from(u.pic.split(',')[1], 'base64')), x = [Math.round(BOX[id][0] * a.w), Math.round(BOX[id][1] * a.h), Math.round((BOX[id][2] - BOX[id][0]) * a.w), Math.round((BOX[id][3] - BOX[id][1]) * a.h)];
        const d = difference(a, b, ...x), s = sizeChange(a, b, ...x), A = sharpness(a, ...x), B = sharpness(b, ...x), ca = meanColour(a, ...x), cb = meanColour(b, ...x), col = Math.max(...ca.map((v, k) => Math.abs(v - cb[k]) / 255));
        out.push(`${id} ${Math.round(statSync(path.join(dir, `${id}.webp`)).size / 1024)} KB: difference ${pct(d)}, colour ${pct(col)}, size ${pct(s.across)}/${pct(s.down)}, edge ${r2(B.edge / A.edge)}, fine ${r2(B.fine / A.fine)}`);
        expect(a.w === b.w && a.h === b.h, `${id}: ${b.w} x ${b.h}, not ${a.w} x ${a.h}`);
        expect(d <= JUMP && col <= JUMP && Math.abs(s.across) <= JUMP && Math.abs(s.down) <= JUMP && B.edge / A.edge >= CRISP, `${out.at(-1)}: out of date? \`node tools/car-pictures.mjs\``);
      }
      expect(!errors.length, errors.slice(0, 3).join(' | '));
    } finally { await ctx.close(); }
    expect(Math.max(...sizes) < 72 * 1024 && total < 460 * 1024, `the pictures weigh ${Math.round(total / 1024)} KB, the largest ${Math.round(Math.max(...sizes) / 1024)} KB`);
    return `${files.length} pictures, ${Math.round(total / 1024)} KB (${Math.round((total * 4) / 3 / 1024)} KB in the single file); ${out.join('; ')}`;
  });

  // the car at its true shape on every card, upright and sideways: a picture stretched to its box by more than 1 % is a squashed car
  await check('shape', 'the garage: the picture and the live car at their true shape, in a stage that is there, upright and sideways', async () => {
    const out = [];
    for (const [width, height] of [[375, 667], [393, 852], [440, 956], [667, 375], [844, 390]]) {
      const { ctx, page, errors } = await open();
      try {
        await page.setViewportSize({ width, height }); await page.waitForTimeout(500); await page.locator('.mp-carline').click();
        await until(page, () => !!document.querySelector('.car-track > .gcell.car.centred .car-under')); await page.waitForTimeout(900);
        const r = await page.evaluate(() => [...document.querySelectorAll('.car-track .car-still, .car-track .car-under')].map((i) => { const b = i.getBoundingClientRect(), s = i.closest('.car-stage, .fe-stage').getBoundingClientRect(); return { fit: getComputedStyle(i).objectFit, off: Math.abs((b.width / b.height) / (i.naturalWidth / i.naturalHeight) - 1), h: s.height }; }));
        const bad = Math.max(...r.map((x) => (x.fit === 'fill' ? x.off : 0))), low = Math.min(...r.map((x) => x.h));
        out.push(`${width}x${height}: ${r.length} cards, ${r[0].fit}, stretched ${pct(bad)}, stage ${Math.round(low)} points high`);
        expect(r.length === 7 + (HALO.on ? 1 : 0) && bad <= 0.01 && low > 100 && !errors.length, `${out.at(-1)} ${errors.slice(0, 2).join(' | ')}`);
      } finally { await ctx.close(); }
    }
    return out.join('; ');
  });

  // ------------------------------------------------------------------------------ the swipe, the hand-over, the home strip
  if (!only.length || ['swipe', 'handover', 'strip'].some((k) => only.includes(k))) {
    const { ctx, page, errors } = await open();
    try {
      let cars = await carsOf(page);
      const first = await page.evaluate(() => [...document.querySelectorAll('.mp-car .car-still')].map((c) => ({ ready: c.dataset.ready === '1', up: c.tagName === 'IMG' ? c.complete && c.naturalWidth > 0 : false })));
      const waited = await picturesReady(page);
      const home = await page.evaluate(() => window.__canvasMemory());
      console.log(`  (cards with their car's picture as the menu came up: ${first.filter((c) => c.ready).length} of ${first.length}; all of them ${(waited / 1000).toFixed(1)} s later here; canvases on the home page: ${MB(home.total)} MB, ${MB(home.cars)} of them the cars')`);
      save('home.png', await shot(page));
      const g = await openGarage(page), clip = { x: 0, y: Math.floor(g.top), width: VIEW.width, height: Math.ceil(g.h) + 2 }, opened = await page.evaluate(() => window.__opened);
      // (Home's row starts with the car you drive, the garage's order is its own, 2026-12-22: g.xs follows the garage's)
      // (and the garage has the OC Vespera beside the Tempesta since 2026-12-27, the owner's "the ultra cars should be in rotation with the rest")
      const row = await cardIds(page), home1 = cars; if (row.filter((id) => !BODIES.includes(id)).sort().join() !== [...cars].sort().join() || BODIES.some((id) => !row.includes(id))) throw new Error(`Home shows ${cars.join()}, the garage ${row.join()}`); cars = row;
      // the swipe: from the first car to the last, 0.4 s a card with the least of a rest between, as a player flicks through
      const film = []; let peak = { total: 0, cars: 0 };
      if (!only.length || only.includes('swipe') || only.includes('handover')) {
        await scrollTo(page, g.xs[0]); await page.waitForTimeout(1500);
        await page.evaluate(() => window.__film.start());
        const xs = []; for (let i = 0; i + 1 < g.xs.length; i++) { for (let k = 1; k <= 24; k++) { const u = k / 24; xs.push(Math.round(g.xs[i] + (g.xs[i + 1] - g.xs[i]) * u * u * (3 - 2 * u))); } for (let k = 0; k < 5; k++) xs.push(g.xs[i + 1]); }
        for (const [n, x] of xs.entries()) {
          await scrollTo(page, x); await step(page);
          const buf = await shot(page, clip); film.push({ n, buf, cards: await cardsNow(page) });
          if (n % 6 === 0) { const m = await page.evaluate(() => window.__canvasMemory()); peak = { total: Math.max(peak.total, m.total), cars: Math.max(peak.cars, m.cars), n: m.n }; }
          if (n === 40) save('garage-mid-swipe.png', await shot(page));
        }
        await page.evaluate(() => window.__film.stop());
        // (and at rest on the last car, once its live car is up)
        // (which car that is is read from the row: by rarity since 2026-12-28 it is the Rovente, Ultra, for a player without the Founder Edition; until then the OC Hypercar)
        await until(page, (last) => { const g = window.__game, s = g.revealState; return s.open && (!g.revealShow || window.__cardOf(g.revealShow) === last) && (g.rv?.shown ?? 0) > 0 && !g.rv.dirty && (s.live ?? true); }, cars.at(-1), 300000);   // (the regular Hypercar for a player who has none, 2026-12-22: a card like the others, no reveal)
        const m = await page.evaluate(() => window.__canvasMemory()); peak.rest = m.total; peak.restCars = m.cars;
      }
      // what each frame is held against: the live car in the settled card, drawn at the card's real pixels
      for (const car of cars) await liveCar(page, car, ...refSize(g), true);
      const ref = await liveCards(page, g, clip, cars), cx = g.mid;
      await scrollTo(page, g.xs[1]); await until(page, (car) => document.querySelector('.car-track > .gcell.car.centred')?.dataset.car === car, cars[1]); await page.waitForTimeout(2500);
      save('garage-settled.png', await shot(page));
      await check('swipe', `a swipe through all ${cars.length} cars, every frame: each card in it as sharp as the settled live car (${SHARP * 100}% of its edge energy and finest detail or more), never blank; canvas memory under the old build's`, async () => {
        const rows = [];
        for (const f of film) {
          const im = png(f.buf);
          for (const c of f.cards) {
            const a = carArea(g, clip, c.car, c.x); if (!a) continue;
            const at = Math.round(cx * DPR) + a.dx, s = sharpness(im, a.x, a.y, a.w, a.h), r = sharpness(ref.live[c.car], at, a.y, a.w, a.h, c.op);   // (a card beside the middle one is dimmed: the live car dimmed the same)
            rows.push({ n: f.n, car: c.car, op: r2(c.op), live: c.live, x: c.x, edge: s.edge / r.edge, fine: s.fine / r.fine });
          }
        }
        const worst = (k) => rows.reduce((m, r) => (r[k] < m[k] ? r : m)), mean = (k) => rows.reduce((s, r) => s + r[k], 0) / rows.length, say = (r, k) => `${r2(r[k])} (frame ${r.n}, ${r.car} at ${r.op} opacity)`;
        const st = Object.entries(ref.settled).map(([car, im]) => { const a = carArea(g, clip, car, cx), s = sharpness(im, a.x, a.y, a.w, a.h), r = sharpness(ref.live[car], a.x, a.y, a.w, a.h); return `${car} ${r2(s.edge / r.edge)}/${r2(s.fine / r.fine)}`; });
        const blank = rows.filter((r) => r.edge < 0.1).length, note = `cards with their car's image as the garage opens, frame by frame: ${opened.join(', ')} of ${cars.length}; ${film.length} frames, ${rows.length} cards in them: edge mean ${r2(mean('edge'))}, least ${say(worst('edge'), 'edge')}; fine mean ${r2(mean('fine'))}, least ${say(worst('fine'), 'fine')}; blank ${blank}; settled cards edge/fine: ${st.join(', ')}; canvas memory at its most ${MB(peak.total)} MB in ${peak.n} canvases, ${MB(peak.cars)} MB of it the cars'; at rest on the last one ${MB(peak.rest)} and ${MB(peak.restCars)} MB (before: ${BEFORE.swipe.total} and ${BEFORE.swipe.cars} moving, ${BEFORE.rest.total} and ${BEFORE.rest.cars} at rest)`;
        if (OUT) { writeFileSync(path.join(OUT, 'swipe.json'), JSON.stringify({ g, rows, peak })); for (const k of ['edge', 'fine']) save(`swipe-worst-${k}.png`, film.find((f) => f.n === worst(k).n).buf); }
        expect(film.length > 100 && rows.length > 150, `too little filmed: ${note}`);
        expect(opened.length && opened.every((k) => k === cars.length), `an empty card as the garage opened: ${note}`);
        expect(!blank && worst('edge').edge >= SHARP && worst('fine').fine >= SHARP, note);
        expect(MB(peak.total) < BEFORE.swipe.total && MB(peak.cars) < BEFORE.swipe.cars && MB(peak.rest) < BEFORE.rest.total && MB(peak.restCars) < BEFORE.rest.cars, note);
        return note;
      });
      // the hand-over: the first car again from the start of a visit (the page's looks forgotten), filmed as the live car comes
      await check('handover', 'the live car takes over from the picture without a jump: under 3% in size and in colour, on every car, in a short cross-fade', async () => {
        const out = [], bad = [];
        for (const [i, car] of cars.entries()) {
          await scrollTo(page, g.xs[(i + 1) % cars.length]);
          await until(page, (car) => document.querySelector('.car-track > .gcell.car.centred')?.dataset.car !== car && !window.__game.rv?.dirty, car);
          await page.evaluate(() => { window.__game.liveSeen?.clear(); window.__film.start(); });
          await scrollTo(page, g.xs[i]);
          let before = null, fade = 0, t = 0, last = null, most = 0, built = false;
          for (;;) {
            await step(page); t += 1000 / 60;
            const s = await page.evaluate((car) => { const g = window.__game, r = g.rv, c = document.querySelector('.car-track > .gcell.car.centred'); const mine = c?.dataset.car === car && !!r && window.__cardOf(r.show ?? r.reveal) === car; return { op: c?.dataset.car === car ? Number(getComputedStyle(c).opacity) : 0, fade: mine ? (r.fade ?? 0) : 0, live: mine && !!(g.revealState.live ?? (r.shown ?? 0) > 0) }; }, car);   // (revealState.live: false until the live car is what the card shows; a build from before it has a still there and nothing else)
            if (!s.fade && !s.live) { if (s.op > 0.999 && !before) { const buf = await shot(page, clip); save(`handover-${car}-picture.png`, buf); before = png(buf); } }
            else { const im = png(await shot(page, clip)), a = carArea(g, clip, car, cx); most = Math.max(most, last || before ? difference(last ?? before, im, a.x, a.y, a.w, a.h) : 0); last = im; fade++; }
            if (s.live) { built = await page.evaluate(() => { const r = window.__game.revealState; return r.built && r.frames > 0; }); break; }
            if (t > 20000) throw new Error(`${car}: no live car after ${Math.round(t / 1000)} s of the film`);
          }
          await page.evaluate(() => window.__film.stop());
          const a = carArea(g, clip, car, cx), z = sizeChange(before, last, a.x, a.y, a.w, a.h), c0 = meanColour(before, a.x, a.y, a.w, a.h), c1 = meanColour(last, a.x, a.y, a.w, a.h);
          const col = Math.max(...c0.map((v, k) => Math.abs(v - c1[k]) / Math.max(1, (c0[0] + c0[1] + c0[2]) / 3))), d = difference(before, last, a.x, a.y, a.w, a.h);
          out.push(`${car}: size ${pct(z.across)}/${pct(z.down)}, colour ${pct(col)} of its own, difference ${pct(d)}, ${fade} frames, at most ${pct(most)} between two`);
          if (Math.abs(z.across) > JUMP || Math.abs(z.down) > JUMP || col > JUMP || d > JUMP || most > JUMP || fade < 3 || !built) bad.push(out.at(-1) + (built ? '' : ' (no live car was built)'));
          save(`handover-${car}-live.png`, await shot(page, clip));
        }
        expect(!bad.length, bad.join('; '));
        return out.join('; ');
      });
      if (!only.length || only.includes('strip')) {
        await page.locator('.nx-t [data-tab="race"]').click();
        await until(page, () => !!document.querySelector('.mp-cars')); await picturesReady(page);
      }
      await check('strip', 'the home page\'s strip of cars, every frame of a swipe: each picture as sharp as the live car drawn at its size', async () => {
        const s0 = await page.evaluate(() => { const t = document.querySelector('.mp-cars'), i = t.querySelector('.mp-car-img').getBoundingClientRect(), r = t.getBoundingClientRect(); t.style.scrollSnapType = 'none'; return { max: t.scrollWidth - t.clientWidth, y: i.top, h: i.height, left: r.left, right: r.right }; });
        const c2 = { x: 0, y: Math.floor(s0.y), width: VIEW.width, height: Math.ceil(s0.h) + 1 };
        // the same strip with the live car in every card, in the picture's own frame at its real pixels
        const live = (on) => page.evaluate(async (on) => {
          for (const c of document.querySelectorAll('.mp-car')) {
            const p = c.querySelector('.car-still'), b = c.querySelector('.mp-car-img'); let r = b.querySelector('.ref');
            if (!on) { r?.remove(); p.style.visibility = ''; continue; }
            const L = window.__liveBig[c.dataset.car], w = Math.round(p.offsetWidth * devicePixelRatio), h = Math.round(p.offsetHeight * devicePixelRatio), fill = p.tagName !== 'IMG', k = Math[getComputedStyle(p).objectFit === 'cover' ? 'max' : 'min'](w / L.width, h / L.height), dw = fill ? w : L.width * k, dh = fill ? h : L.height * k;
            r = document.createElement('canvas'); r.__test = true; r.className = 'ref'; r.width = w; r.height = h; const g = r.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(L, (w - dw) / 2, (h - dh) / 2, dw, dh);
            r.style.cssText = `position:absolute;left:${p.offsetLeft}px;top:${p.offsetTop}px;width:${p.offsetWidth}px;height:${p.offsetHeight}px`; b.append(r); p.style.visibility = 'hidden';
          }
          await window.__film.settle();
        }, on);
        for (const car of home1) await liveCar(page, car, 1200, 675);
        await page.evaluate(() => { window.__liveBig = window.__live; });
        await page.evaluate(() => window.__film.start());
        const rows = [], N = 36;
        for (let n = 0; n <= N; n++) {
          const u = n / N; await page.evaluate((x) => { document.querySelector('.mp-cars').scrollLeft = x; }, Math.round(s0.max * u * u * (3 - 2 * u))); await step(page);
          const a = png(await shot(page, c2)); await live(true); const b = png(await shot(page, c2)); await live(false);
          const at = await page.evaluate(() => [...document.querySelectorAll('.mp-car')].map((c) => { const i = c.querySelector('.mp-car-img').getBoundingClientRect(), p = c.querySelector('.car-still').getBoundingClientRect(), fill = c.querySelector('.car-still').tagName !== 'IMG', k = Math[getComputedStyle(c.querySelector('.car-still')).objectFit === 'cover' ? 'max' : 'min'](p.width / 16, p.height / 9), w = fill ? p.width : 16 * k, h = fill ? p.height : 9 * k; return { car: c.dataset.car, l: i.left, r: i.right, t: i.top, b: i.bottom, x: p.left + (p.width - w) / 2, y: p.top + (p.height - h) / 2, w, h }; }));
          for (const c of at) {
            const B = BOX[c.car], x0 = Math.max(s0.left, c.l, c.x + B[0] * c.w), x1 = Math.min(s0.right, c.r, c.x + B[2] * c.w), y0 = Math.max(c.t, c.y + B[1] * c.h), y1 = Math.min(c.b, c.y + B[3] * c.h); if (x1 - x0 < 30) continue;
            const q = [Math.round(x0 * DPR), Math.round((y0 - c2.y) * DPR), Math.round((x1 - x0) * DPR), Math.round((y1 - y0) * DPR)], s = sharpness(a, ...q), r = sharpness(b, ...q); rows.push({ n, car: c.car, edge: s.edge / r.edge, fine: s.fine / r.fine });
          }
        }
        await page.evaluate(() => window.__film.stop());
        const m = await page.evaluate(() => { window.__live = null; window.__liveBig = null; return window.__canvasMemory(); });
        const worst = (k) => rows.reduce((m, r) => (r[k] < m[k] ? r : m)), mean = (k) => rows.reduce((s, r) => s + r[k], 0) / rows.length;
        const note = `${N + 1} frames, ${rows.length} cards in them: edge mean ${r2(mean('edge'))}, least ${r2(worst('edge').edge)} (frame ${worst('edge').n}, ${worst('edge').car}); fine mean ${r2(mean('fine'))}, least ${r2(worst('fine').fine)} (${worst('fine').car}); the strip's own canvases ${MB(m.cars)} MB`;
        expect(rows.length > 60 && worst('edge').edge >= SHARP && worst('fine').fine >= SHARP, note);
        return note;
      });
      if (errors.length) { results.push(false); console.log(`  FAIL  page errors  ${errors.slice(0, 3).join(' | ')}`); }
    } finally { await ctx.close(); }
  }

  // ------------------------------------------------------------------------------ a repainted car, a fitted body, a phone short of memory
  // in the page: the strip's cards: what each shows, and whether it is the car's own picture
  const strip = (page) => page.evaluate(() => [...document.querySelectorAll('.mp-car')].map((c) => { const i = c.querySelector('.car-still'); return { car: c.dataset.car, up: i?.tagName === 'IMG' && i.complete && i.naturalWidth > 0, own: i?.dataset.own === '1' && i.dataset.ready === '1', w: i?.naturalWidth ?? 0, src: i?.src ?? '' }; }));
  // in the page: a look drawn live now by the stage at a picture's own size, against the picture the card has
  const against = async (page, look) => {
    const u = await page.evaluate(async (look) => {
      const g = window.__game, stage = g.buildStage(g.lookShow(look)); await g.renderer.compileAsync(stage.scene, stage.camera);
      let cv = null; for (let i = 0; i < 40 && !(cv = g.pictureOf(stage, 1.7, 'wake')); i++) await new Promise((r) => setTimeout(r, 30));
      stage.dispose();
      const i = new Image(); i.src = g.carPicture(look).src; await i.decode(); const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
      return { live: cv.toDataURL('image/png'), pic: c.toDataURL('image/png'), w: i.naturalWidth, kb: Math.round((i.src.length * 3) / 4 / 1024) };
    }, look);
    const a = png(Buffer.from(u.live.split(',')[1], 'base64')), b = png(Buffer.from(u.pic.split(',')[1], 'base64')), B = look.fit ? BOX.oc_vespera : BOX[look.car], x = [Math.round(B[0] * a.w), Math.round(B[1] * a.h), Math.round((B[2] - B[0]) * a.w), Math.round((B[3] - B[1]) * a.h)];
    return { d: difference(a, b, ...x), edge: sharpness(b, ...x).edge / sharpness(a, ...x).edge, w: u.w, kb: u.kb };
  };
  await check('own', 'repainted cars: every card has a sharp car from the first frame, its own picture as soon as it is made, the cars next to the middle one first', async () => {
    const paints = { 'rossini-brio': 0x2fa99a, 'vela-e': 0x6a3fcf, 'rossini-corsa': 0xff6a13, 'rossini-scarlatta': 0x7a4a22 };
    const { ctx, page, errors } = await open({ 'tsu.settings': { v: 9, paints } });
    try {
      const at0 = await strip(page);
      const landed = await page.evaluate(() => new Promise((done) => {
        const g = window.__game, order = [], see = () => { for (const k of g.showStills.keys()) { const id = k.split('|')[0]; if (!order.includes(id)) order.push(id); } if (g.showroomQueue === 0 && order.length >= 4) { clearInterval(t); done(order); } }, t = setInterval(see, 60);
      }));
      await picturesReady(page);
      const at1 = await strip(page), out = [];
      for (const [car, paint] of Object.entries(paints)) { const r = await against(page, { car, paint }); out.push(`${car} ${r.w} px wide, ${r.kb} KB, difference ${pct(r.d)}, edge ${r2(r.edge)}`); expect(r.d <= JUMP && r.edge >= SHARP && r.w >= 963, out.at(-1)); }
      const mem = await page.evaluate(() => window.__canvasMemory());
      expect(at0.length === 6 && at0.every((c) => c.up && c.w >= 1200), `as the menu came up: ${JSON.stringify(at0.map(({ src, ...c }) => c))}`);
      expect(at1.every((c) => c.own) && at1.every((c, i) => (c.car in paints) === (c.src.slice(0, 16) === 'data:image/jpeg;')), `once made: ${JSON.stringify(at1.map(({ src, ...c }) => ({ ...c, src: src.slice(0, 16) })))}`);
      const near = landed.map((id) => Math.abs(at1.findIndex((c) => c.car === id) - at1.findIndex((c) => c.car === 'rossini-gt')));
      expect(near.every((d, i) => !i || d >= near[i - 1]), `made in the order ${landed.join(', ')} (${near.join(', ')} from the car in the middle)`);
      expect(mem.cars === 0, `${MB(mem.cars)} MB of canvases still hold a car`);
      expect(!errors.length, errors.slice(0, 3).join(' | '));
      return `at first ${at0.filter((c) => c.own).length} of 6 cards had their own picture and the rest the shipped one of the same car; made in the order ${landed.join(', ')}; ${out.join('; ')}; no canvas left holding a car`;
    } finally { await ctx.close(); }
  });
  // ---- Paint & Wheels: the stage's band, its card's box, and what it shows
  const paintTab = async (page, on = true) => { await page.locator('.seg[aria-label="Garage"]').getByRole('button', { name: on ? 'Paint & Wheels' : 'Cars', exact: true }).click(); await until(page, (on) => !!document.querySelector(on ? '.paint-stage canvas' : '.car-track > .gcell.car.centred'), on); };
  const liveUp = (page) => until(page, () => { const g = window.__game, s = g.revealState; return s.built && s.frames > 0 && !g.rv.dirty; }, null, 300000);
  // the look's own picture made, the tab left and opened again: the picture stands in and no stage is built
  const standsIn = async (page) => {
    await until(page, () => { const i = document.querySelector('.paint-stage .car-under'); return window.__game.showroomQueue === 0 && i?.dataset.own === '1' && i.dataset.ready === '1'; }, null, 300000);
    await paintTab(page, false); await page.waitForTimeout(600); await paintTab(page); await page.waitForTimeout(1200);
    const s = await page.evaluate(() => { const g = window.__game, i = document.querySelector('.paint-stage .car-under'), c = document.querySelector('.paint-stage canvas'); return { built: g.revealState.built, own: i.dataset.own, canvas: c.width * c.height }; });
    if (s.built || s.own !== '1' || s.canvas) throw new Error(`the picture does not stand in for the live car: ${JSON.stringify(s)}`);
  };
  await check('repaint', 'Paint & Wheels: a new paint, and new wheels, on a repainted car whose picture stands in: never the factory paint in between', async () => {
    const { ctx, page, errors } = await open({ 'tsu.settings': { v: 9, paints: { 'rossini-gt': 0x1d4f9c } } });
    try {
      await openGarage(page); await liveUp(page); await page.evaluate(() => window.__game.liveSeen.clear()); await paintTab(page); await liveUp(page); await standsIn(page);
      const s = await page.evaluate(() => { const r = document.querySelector('.paint-stage').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }), k = Math.min(s.w / 16, s.h / 9), W = 16 * k, H = 9 * k, B = BOX['rossini-gt'];
      const clip = { x: Math.floor(s.x), y: Math.floor(s.y), width: Math.floor(s.w), height: Math.floor(s.h) }, a = [(s.x - clip.x + (s.w - W) / 2 + B[0] * W), (s.y - clip.y + (s.h - H) / 2 + B[1] * H), (B[2] - B[0]) * W, (B[3] - B[1]) * H].map((v) => Math.round(v * DPR));
      const look = async () => png(await shot(page, clip));
      // the shipped picture (the factory paint) in the same place
      const src = await page.evaluate(async () => (await window.__game.shippedImage('rossini-gt')).src);
      await page.evaluate(async (src) => { const i = new Image(); i.src = src; await i.decode(); i.className = 'car-under'; i.id = 'factory'; i.style.zIndex = '5'; document.querySelector('.paint-stage').append(i); }, src); await page.waitForTimeout(100);
      const factory = await look(); await page.evaluate(() => document.getElementById('factory').remove());
      const out = [], bad = [];
      const pick = async (what, sel) => {
        const was = await look(), film = [];
        await page.evaluate(() => window.__film.start());
        await page.evaluate((sel) => [...document.querySelectorAll('.paint-chip')].find((c) => sel.wheel ? c.classList.contains('wheel-chip') && !c.classList.contains('on') : c.querySelector('b').textContent === sel.name).click(), sel);
        for (let t = 0, more = 0; more < 3; t += 1000 / 60) {
          await step(page); const buf = await shot(page, clip); film.push(png(buf)); if (film.length % 6 === 1) save(`repaint-${sel.wheel ? 'wheels' : 'paint'}-${String(film.length).padStart(3, '0')}.png`, buf);
          if (await page.evaluate(() => { const g = window.__game, s = g.revealState; return s.built && s.frames > 0 && !g.rv.dirty; })) more++;
          if (t > 20000) throw new Error(`${what}: no live car after 20 s of the film`);
        }
        await page.evaluate(() => window.__film.stop());
        const now = film.at(-1), d = film.map((f) => ({ factory: difference(f, factory, ...a), was: difference(f, was, ...a), now: difference(f, now, ...a) }));
        const wrong = d.filter((x) => x.factory < Math.min(x.was, x.now)).length, nearest = Math.min(...d.map((x) => x.factory)), far = Math.max(...d.map((x) => Math.min(x.was, x.now)));
        if (OUT) writeFileSync(path.join(OUT, `repaint-${sel.wheel ? 'wheels' : 'paint'}.json`), JSON.stringify(d.map((x) => Object.values(x).map((v) => Math.round(v * 1e4) / 1e4))));
        const mix = d.filter((x) => x.was > 0.002 && x.now > 0.002).length;
        out.push(`${what}: ${film.length} frames, ${wrong} nearer the factory paint, never closer to it than ${pct(nearest)} (from the old look or the new at most ${pct(far)}), ${mix} frames of fade`);
        if (wrong || difference(was, factory, ...a) < 0.02 || difference(now, factory, ...a) < 0.02) bad.push(out.at(-1));
      };
      await pick('Laguna Blue to Bianco', { name: 'Bianco' });
      await liveUp(page); await standsIn(page);
      await pick('the other wheels on it', { wheel: true });
      expect(!bad.length, bad.join('; '));
      expect(!errors.length, errors.slice(0, 3).join(' | '));
      return out.join('; ');
    } finally { await ctx.close(); }
  });
  await check('taps', 'Paint & Wheels: six paints tapped 100 ms apart: only the one the player ends on is made, no car built for the others', async () => {
    const { ctx, page, errors } = await open();
    try {
      await openGarage(page); await liveUp(page); await page.evaluate(() => window.__game.liveSeen.clear()); await paintTab(page); await liveUp(page); await until(page, () => window.__game.showroomQueue === 0); await page.waitForTimeout(800);
      const r = await page.evaluate(async () => {
        const g = window.__game, build = g.buildStage, wait = (ms) => new Promise((r) => setTimeout(r, ms)); let built = 0, most = 0; g.buildStage = function (...a) { built++; return build.apply(this, a); };
        for (const n of ['Sunset Orange', 'Laguna Blue', 'Canyon Bronze', 'Bianco', 'Nero', 'Sunset Orange']) { [...document.querySelectorAll('.paint-chip')].find((c) => c.querySelector('b').textContent === n).click(); await wait(100); }
        const after = g.showroomQueue, t0 = performance.now();
        while (performance.now() - t0 < 4000 || g.showroomQueue || g.rv.dirty) { most = Math.max(most, g.showroomQueue); await wait(50); if (performance.now() - t0 > 240000) break; }
        delete g.buildStage; const i = document.querySelector('.paint-stage .car-under');
        return { after, most, built, own: i.dataset.own, on: document.querySelector('.paint-chip.on b').textContent };
      });
      expect(r.after <= 1 && r.most <= 1 && r.built <= 1 && r.own === '1' && r.on === 'Sunset Orange', JSON.stringify(r));
      expect(!errors.length, errors.slice(0, 3).join(' | '));
      return `${r.after} picture waiting after the last tap, at most ${r.most} from then on, ${r.built} cars built; the card has the picture of ${r.on}`;
    } finally { await ctx.close(); }
  });
  // the same state in both builds: every car in the garage rested on until it is up, its live car where the build draws one
  await check('visit', 'a whole look round the garage, resting on every car, in their first paints and all repainted: canvas memory under the old build\'s; the decoded pictures and the graphics memory counted', async () => {
    const all = { 'rossini-gt': 0x1d4f9c, 'rossini-brio': 0x2fa99a, 'vela-e': 0x6a3fcf, 'rossini-corsa': 0xff6a13, 'rossini-scarlatta': 0x7a4a22, 'oc-hyper': 0x9cc8ff }, notes = [];
    for (const [what, storage] of [['first', {}], ['repainted', { 'tsu.settings': { v: 9, paints: all } }]]) {
      const { ctx, page, errors } = await open(storage, { gpu: true });
      try {
        const gpu = () => page.evaluate(() => { const s = window.__gpuMem.snap(); return { total: s.total, peak: s.peak }; });
        const canvases = () => page.evaluate(() => window.__canvasMemory());
        // (decoded: every picture an <img> on the page shows and every one held, each address once, 4 bytes a pixel)
        const decoded = () => page.evaluate(() => { const m = new Map(); for (const i of document.querySelectorAll('.car-still, .car-under, .pgx-car img')) if (i.tagName === 'IMG' && i.naturalWidth) m.set(i.src, i.naturalWidth * i.naturalHeight * 4); const on = m.size, p = window.__game.pictureMemory; for (const s of p?.srcs ?? []) if (!m.has(s)) m.set(s, 1200 * 675 * 4); return { on, n: m.size, bytes: [...m.values()].reduce((a, b) => a + b, 0), kept: p?.kept ?? 0, keptBytes: p?.keptBytes ?? 0 }; });
        await picturesReady(page); await page.waitForTimeout(1500);
        const home = await gpu(), g = await openGarage(page), cars = await cardIds(page), up = async (car) => {
          await until(page, (car) => { const g = window.__game, s = g.revealState; return s.open && document.querySelector('.car-track > .gcell.car.centred')?.dataset.car === car && window.__cardOf(g.revealShow) === car && (g.rv?.shown ?? 0) > 0 && !g.rv.dirty && (s.live ?? true) && g.showroomQueue === 0; }, car, 300000);
          await page.waitForTimeout(1200);
        };
        const first = await page.evaluate(() => document.querySelector('.car-track > .gcell.car.centred').dataset.car); await up(first);
        const one = await gpu(); await page.evaluate(() => window.__gpuMem.resetPeak());
        const each = [];
        for (const [i, car] of cars.entries()) { await scrollTo(page, g.xs[i]); if (car !== first) await up(car); else await page.waitForTimeout(1500); each.push((await gpu()).total); }
        const rest = await gpu(), cv = await canvases(), pics = await decoded();
        await page.locator('.nx-t [data-tab="race"]').click(); await page.waitForTimeout(3000);
        const back = await gpu(), was = BEFORE.visit[what];
        const note = `${what === 'first' ? 'first paints' : 'all repainted'}: canvases ${MB(cv.total)} MB (${MB(cv.cars)} the cars'; before ${was.total} and ${was.cars}); decoded pictures ${pics.n}, ${MB(pics.bytes)} MB (${pics.on} of them on the cards), kept encoded ${pics.kept}, ${MB(pics.keptBytes)} MB; GPU (model) home ${home.total}, the garage at rest on one car ${one.total}, the look round's peak ${rest.peak}, on each car ${each.join('/')}, back on the menu ${back.total} MB`;
        console.log(`        ${note}`); notes.push(note);
        expect(MB(cv.total) < was.total && MB(cv.cars) < was.cars, note);
        expect(numbers || pics.n <= 14, note);
        expect(!errors.length, errors.slice(0, 3).join(' | '));
      } finally { await ctx.close(); }
    }
    return notes.length + ' visits';
  });
  await check('body', 'the OC Vespera fitted to the Tempesta shows on the Tempesta\'s home card, on a garage card of its own (2026-12-27), on its live car and on the car behind the menu; on the Paint tab the paint picked shows', async () => {
    const { ctx, page, errors } = await open({ 'oc.ultra.sandbox.v1': { version: 1, revision: 0, clock: Date.now() - 1000, gems: 0, earned: 0, purchased: 0, styleCredits: 0, owned: ['tempesta', 'oc_vespera', 'aurora_wrap', 'aurora_shift_set'], equipped: { body: 'oc_vespera' }, history: [], pinned: '', milestones: 0, projects: {}, cases: [], epicMisses: 0, ultraMisses: 0, tempestaMisses: 0, reveal: null, starter: false, firstPack: false, clubUntil: 0, clubRenew: false, goals: {}, seasons: {}, claims: [], retired: [], refunds: [] } });
    try {
      const c = (await strip(page)).find((x) => x.car === 'rossini-corsa');
      const ship = await page.evaluate(async () => (await window.__game.shippedImage('oc_vespera')).src);
      expect(c.up && c.own && c.src === ship, `the Tempesta's card on the home page: ${JSON.stringify({ ...c, src: c.src === ship })}`);
      await page.evaluate(() => { const g = window.__game; g.profile.choose('rossini-corsa'); g.applyCarChoice(); });
      const hero = await page.evaluate(() => { const g = window.__game; return { car: g.carId, body: !!g.car.root.getObjectByName('oc_vespera'), model: g.menuModel.hero }; });
      expect(hero.car === 'rossini-corsa' && hero.body, `the car behind the menu: ${JSON.stringify(hero)}`);
      const g = await openGarage(page), clip = { x: 0, y: Math.floor(g.top), width: VIEW.width, height: Math.ceil(g.h) + 2 }, i = (await cardIds(page)).indexOf('oc_vespera');
      // (from another card and by the test's clock, so the first shot is the picture alone and the second the live car alone, the cross-fade over)
      await scrollTo(page, g.xs[(i + 1) % g.xs.length]);
      await until(page, () => document.querySelector('.car-track > .gcell.car.centred')?.dataset.car !== 'oc_vespera' && !window.__game.rv?.dirty);
      await page.evaluate(() => { window.__game.liveSeen?.clear(); window.__film.start(); });
      await scrollTo(page, g.xs[i]);
      const now = () => page.evaluate(() => { const g = window.__game, c = document.querySelector('.car-track > .gcell.car.centred'), mine = c?.dataset.car === 'oc_vespera' && g.revealShow?.body === 'oc_vespera'; return { up: c?.dataset.car === 'oc_vespera' && Number(getComputedStyle(c).opacity) > 0.999, fade: mine ? g.rv?.fade ?? 0 : 0, live: mine && !!g.revealState.live }; });
      let at = await now(); for (let n = 0; !at.up; n++) { if (n > 1200) throw new Error('the card never came up'); await step(page); at = await now(); }
      expect(!at.fade && !at.live, `the live car was there before the picture could be shot: ${JSON.stringify(at)}`);
      const pic = await page.evaluate((ship) => { const i = document.querySelector('.car-track > .gcell.car.centred :is(.car-still, .car-under)'); return { up: i.complete && i.naturalWidth > 0, ship: i.src === ship }; }, ship);
      const before = png(await shot(page, clip));
      for (let n = 0; !at.live; n++) { if (n > 1200) throw new Error('no live car after 20 s of the film'); await step(page); at = await now(); }
      await page.evaluate(() => window.__film.stop());
      const stage = await page.evaluate(() => { const s = window.__game.rv.stage; return { body: !!s?.car.getObjectByName('oc_vespera'), under: s?.car.getObjectByName('paint')?.visible }; }), after = png(await shot(page, clip));
      const v = carArea(g, clip, 'oc_vespera', g.mid), a = [v.x, v.y, v.w, v.h], d = difference(before, after, ...a);
      save('vespera-card.png', await shot(page));
      expect(pic.up && pic.ship && stage.body && !stage.under && d <= JUMP, `the garage card: ${JSON.stringify({ pic, stage, d: pct(d) })}`);
      await page.locator('.seg[aria-label="Garage"]').getByRole('button', { name: 'Paint & Wheels', exact: true }).click();
      await until(page, () => !!window.__game.cardShows && !!document.querySelector('.paint-stage canvas'));
      const paint = await page.evaluate(() => window.__game.revealShow.body ?? '');
      expect(!paint, `the Paint tab shows the body, not the paint picked: ${paint}`);
      expect(!errors.length, errors.slice(0, 3).join(' | '));
      return `home card, garage card and live car the OC Vespera (picture to live car ${pct(d)}), the car behind the menu too (${hero.model} model); the Paint tab the Tempesta in its paint`;
    } finally { await ctx.close(); }
  });
  await check('memory', 'the full model on every setting; a phone that could not hold it keeps the simpler model and the sharp pictures; a drive starts with no canvas to be had', async () => {
    const state = (page) => page.evaluate(() => ({ ...window.__game.menuModel, setting: window.__game.settings.quality, mark: localStorage.getItem('tsu.fullModel') }));
    // the mark an earlier visit left: the page closed on it
    const a = await open({ 'tsu.fullModel': { trying: Date.now() - 60000 } });
    let short;
    try {
      const s = await state(a.page), g = await openGarage(a.page); await a.page.waitForTimeout(3000);
      const clip = { x: 0, y: Math.floor(g.top), width: VIEW.width, height: Math.ceil(g.h) + 2 };
      const card = await a.page.evaluate(() => { const c = document.querySelector('.car-track > .gcell.car.centred'), i = c.querySelector('.car-still, .car-under'); return { car: c.dataset.car, up: i.complete && i.naturalWidth >= 1200, built: window.__game.revealState.built, shows: window.__game.cardShows }; });
      const im = png(await shot(a.page, clip)); await a.page.evaluate(liveInPage, [card.car, PAINT[card.car], ...refSize(g)]);
      await a.page.evaluate(layRef, card.car); const ref = png(await shot(a.page, clip));
      const area = carArea(g, clip, card.car, g.mid), q = [area.x, area.y, area.w, area.h], edge = sharpness(im, ...q).edge / sharpness(ref, ...q).edge;
      short = `with the mark: ${s.model} model (${s.why}), the car behind the menu ${s.hero}, no live car built, the card's picture at ${r2(edge)} of the live car's edge energy`;
      expect(s.model === 'phone' && s.hero === 'phone' && !card.built && card.shows === 'picture' && card.up && edge >= SHARP && /died/.test(s.mark ?? ''), `${short} ${JSON.stringify({ s, card })}`);
      expect(!a.errors.length, a.errors.slice(0, 3).join(' | '));
    } finally { await a.ctx.close(); }
    const b = await open(); let s, drive, drove;
    try {
      s = await state(b.page);
      // (2026-12-22, the neon menu: its pictures and the garage's live car show the full model; the live scene behind it is
      // covered, so its car stays the drive's own and Start has nothing to rebuild)
      expect(s.setting === 'low' && s.model === 'high' && s.hero === 'phone', `Retro Low: ${JSON.stringify(s)}`);
      await until(b.page, () => !localStorage.getItem('tsu.fullModel'), null, 60000);   // (it held: the mark goes)
      // no canvas to be had (iOS past its canvas memory), and a drive started: the setting's own model goes on, the drive runs
      await b.page.evaluate(() => { window.__full = true; });
      await b.page.getByRole('button', { name: /^Start (run|pursuit)$/ }).click();
      await until(b.page, () => !window.__game.inAttract && !document.querySelector('.loadbar'), null, 900000, 500);
      drive = await b.page.evaluate(() => { const g = window.__game, f = g.frames; return new Promise((r) => setTimeout(() => r({ outside: g.car.config.outside ?? null, quality: g.car.config.quality, frames: g.frames - f, refused: window.__no }), 4000)); });
      expect(!drive.outside && drive.quality === 'phone' && drive.frames > 0 && !b.errors.length, `the drive: ${JSON.stringify(drive)} ${b.errors.slice(0, 3).join(' | ')}`);
      // the menu's pictures, about 3 MB each decoded, are let go for the drive; back on the menu every card has its car from its first frame
      const held = await b.page.evaluate(() => window.__game.pictureMemory);
      expect(held.srcs.length === 0 && held.bytes === 0, `the drive holds ${held.srcs.length} decoded pictures, ${MB(held.bytes)} MB`);
      await b.page.evaluate(() => { window.__full = false; const seen = window.__back = [], see = () => { const c = document.querySelectorAll('.mp-car'); if (c.length) seen.push([...document.querySelectorAll('.mp-car .car-still')].filter((i) => i.complete && i.naturalWidth > 0).length); if (seen.length < 6) requestAnimationFrame(see); }; requestAnimationFrame(see); window.__game.setPaused(true); });
      await b.page.locator('.panel.paused').getByRole('button', { name: 'End drive', exact: true }).click();
      await b.page.locator('.result').getByRole('button', { name: 'Main menu', exact: true }).click();
      await until(b.page, () => window.__back.length >= 6, null, 120000);
      const back = await b.page.evaluate(() => window.__back);
      expect(back.every((k) => k === 6), `back from the drive, cards with a picture frame by frame: ${back.join(', ')} of 6`);
      drove = `no decoded picture held in it; back on the menu ${back.join(', ')} of 6 cards had their picture, frame by frame`;
    } finally { await b.ctx.close(); }
    // the graphics context lost just after a full model was built: the simpler model on this visit and on the next one
    const c = await open(); let lost;
    try {
      // (the loss is armed before the garage opens: waiting for the whole garage first took a loaded machine past fullModel.ts's LOST_MS)
      await c.page.evaluate(() => { window.__lostNow = new Promise((done) => { const t = setInterval(() => { if (!window.__game.rv?.stage) return; clearInterval(t); window.__game.renderer.getContext().getExtension('WEBGL_lose_context').loseContext(); setTimeout(() => done({ ...window.__game.menuModel, mark: localStorage.getItem('tsu.fullModel') }), 1500); }, 20); }); });
      await c.page.locator('.mp-carline').click();
      const m = await c.page.evaluate(() => window.__lostNow);
      await c.page.reload(); await until(c.page, () => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'), null, 900000);
      const n = await state(c.page);
      expect(m.model === 'phone' && n.model === 'phone' && n.hero === 'phone' && /graphics memory/.test(n.why), `the context lost with a full model just built: ${JSON.stringify({ m, n })}`);
      lost = `the context lost just after a full model was built: ${m.model} model, and on the next visit too (${n.why})`;
    } finally { await c.ctx.close(); }
    {
      return `Retro Low: ${s.model} model on the menu, its mark gone once it held; ${short}; a drive started with ${drive.refused} canvases refused: the setting's own model, ${drive.frames} frames, no errors; ${drove}; ${lost}`;
    }
  });
} finally { await browser.close(); }
console.log(`\n${results.filter(Boolean).length} of ${results.length} ${numbers ? 'measured' : 'passed'}`);
process.exit(results.every(Boolean) ? 0 : 1);
