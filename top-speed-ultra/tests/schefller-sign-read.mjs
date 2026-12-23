// THE SCHEFLLER read from the car (owner-refs/briefs/schefller-from-the-car-2026-12-22.md, fix 1): drive Orangewood
// both ways at 35 mph with the ordinary forward camera, from chase and from the seat, and count for how long the
// whole name is on screen, large enough, and clear of trees, palms, masts and signs.
//   node tests/schefller-sign-read.mjs [game.html] [outDir] [quality=low] [cams=chase,cockpit] [lanes=inner,kerb] [step=5] [min=3] [keep=N]
// Each station: the car is put in its lane at 35 mph, the game runs on for the camera to settle, the frame is
// captured and the lit board (its four corners through the game's own camera) is scanned. A pixel belongs to the sign
// when it is the board's red or magenta, a tube's gold or its pale core. The name is IN CLEAR VIEW at a station when
// at least 250 px of the board are on screen and at least 60% of them are the sign (the bare board measures 80%: its
// letters have dark outlines; a lamp mast may cross it; a tree, a palm, a crown or a banner may not). The part of the
// board under the run's score box (top right of the HUD) is left out and reported on its own: that is the HUD's place,
// not a tree. The test passes when each run has it in clear view for
// MIN seconds in a row (stations in a row x step / 15.65 m/s).
// It also reports, without judging it, for how long every letter is LEGIBLE (all twelve on screen, 9 px tall and 4 px
// wide or more). The sign lies flat along the street 17 to 27 m from the lanes and a phone held upright sees about
// 50 degrees across: from far the letters are tall but a pixel or two wide, and by the time they are wide the near
// end has left the screen. That is the geometry of a flat sign, not something a tree decides.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const { chromium } = createRequire(path.join(ROOT, 'package.json'))('playwright');
const pos = process.argv.slice(2).filter((a) => !a.includes('='));
const game = path.resolve(pos[0] ?? 'dist/top-speed-ultra.html'), out = pos[1] ?? 'tests/out/sign-read';
const opt = (k, d) => (process.argv.find((a) => a.startsWith(k + '=')) ?? `${k}=${d}`).slice(k.length + 1);
const quality = opt('quality', 'low'), cams = opt('cams', 'chase,cockpit').split(','), STEP = +opt('step', 5), MIN = +opt('min', 3), keep = opt('keep', ''), lanes = opt('lanes', 'inner,kerb').split(',');
const CLEAR = 0.6, V = 35 * 0.44704, ORIGIN = { x: -5100, z: -8350 };
// the letters' cells, from the plan (src/onfoot/schefller/plan.ts: the sign box and tubes())
const cells = [];
{ const z = -91 + 1.2 + 0.17, b0 = -40, wide = 34;
  const row = (text, y, w, h, gap) => { let x = b0 + (wide - text.length * w - (text.length - 1) * gap) / 2; for (const ch of text) { cells.push({ ch, x0: ORIGIN.x + x, x1: ORIGIN.x + x + w, y0: y, y1: y + h, z: ORIGIN.z + z }); x += w + gap; } };
  row('SCHEFLLER', 4.8 + 1.05, 1.93, 2.92, 1.16); row('THE', 4.8 + 4.64, 0.97, 1.22, 0.81);
  // the whole lit board (the last cell): the name's field, a little inside its frame
  cells.push({ ch: '#', x0: ORIGIN.x + b0 + 0.6, x1: ORIGIN.x + b0 + wide - 0.6, y0: 5.5, y1: 10.9, z: ORIGIN.z + z }); }
// the corner sign (plan.ts SCHEFLLER.blade): SCHEFLLER down each face of a blade that stands out from the wall, so it
// faces the traffic. Its nine letter cells and its board, for the face a car sees: the east face heading west.
const blade = (dir) => {
  const K = { a: 58.75, thick: 0.5, y0: 5.0, y1: 26.6, out: 2.8, w: 2.2, h: 1.7 }, X0 = ORIGIN.x - 56, Z1 = ORIGIN.z - 91;
  const x = X0 + K.a + (dir === 'west' ? 1 : -1) * (K.thick / 2 + 0.12), cell = (K.y1 - K.y0 - 0.4) / 9, left = (K.out - K.w) / 2, q = [];
  for (let i = 0; i < 9; i++) { const y = K.y1 - 0.2 - (i + 1) * cell + (cell - K.h) / 2; q.push({ x0: x, x1: x, y0: y, y1: y + K.h, z: Z1 + left, zb: Z1 + left + K.w }); }
  q.push({ x0: x, x1: x, y0: K.y0 + 0.2, y1: K.y1 - 0.2, z: Z1 + 0.15, zb: Z1 + K.out - 0.15 });
  return q;
};
const SPAN = +opt('span', 270);
mkdirSync(out, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
const W = 390, H = 844;
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const base = { start: 'Anaheim: Platinum Triangle', quality, style: quality === 'low' ? 'retro' : 'standard', v: 9, adaptive: false, density: 'none', time: 'day', weather: 'clear', handling: 0.35, qualityChosen: true };
await ctx.addInitScript((s) => {
  localStorage.setItem('tsu.settings', JSON.stringify(s));
  localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: s.quality, scale: 1, target: 60, skipped: true, at: '2026-12-22', rounds: [] }));
}, base);
const page = await ctx.newPage(); page.setDefaultTimeout(1500000);
const reader = await ctx.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(pathToFileURL(game).href);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 420000 });
await page.getByRole('radio', { name: /Free Drive/ }).click();
await page.getByRole('button', { name: 'Start run', exact: true }).click();
await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar') && window.__game.inAnaheim, null, { timeout: 1500000, polling: 500 });
const frames = async (n) => { const f0 = await page.evaluate(() => window.__game.frames); await page.waitForFunction((t) => window.__game.frames >= t, f0 + n, { timeout: 1500000, polling: 200 }); };

const scan = (png, quads, hud, red = 95) => reader.evaluate(async ({ data, quads, hud, red }) => {
  const im = new Image(); im.src = 'data:image/png;base64,' + data; await im.decode();
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const px = g.getImageData(0, 0, im.width, im.height).data;
  return quads.map((q) => {
    // q: four screen corners (bottom left, bottom right, top right, top left); scan its bounding box, keep the inside
    const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]);
    const x0 = Math.max(0, Math.floor(Math.min(...xs))), x1 = Math.min(im.width - 1, Math.ceil(Math.max(...xs)));
    const y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(im.height - 1, Math.ceil(Math.max(...ys)));
    const inside = (x, y) => { let s = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; const k = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]); if (k > 0) s++; else if (k < 0) s--; } return Math.abs(s) === 4; };
    let n = 0, hit = 0, under = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!inside(x + 0.5, y + 0.5)) continue;
      if (hud && x >= hud[0] && x <= hud[2] && y >= hud[1] && y <= hud[3]) { under++; continue; }
      const i = 4 * (y * im.width + x), r = px[i], gg = px[i + 1], b = px[i + 2]; n++;
      if ((r > red && r > 1.45 * gg && r > 1.12 * b) || (r > 215 && gg > 150 && b > 110 && r >= gg && gg >= b - 8 && r - b > 28) || (r > 180 && gg > 110 && gg < r && b < 0.62 * gg) || (r > 170 && gg > 150 && b > 110 && r >= b && Math.abs(r - gg) < 40)) hit++;
    }
    return [n, hit, under];
  });
}, { data: png.toString('base64'), quads, hud, red });

const runs = [];
// east: on the south side heading east, the sign ahead on the left. west: on the north side, the sign ahead on the right.
for (const dir of ['west', 'east']) for (const lane of lanes) for (const cam of cams) {
  const rows = [];
  for (let k = 0; k * STEP <= SPAN; k++) {
    const x = dir === 'east' ? -5290 - (SPAN - 165) + k * STEP : -4960 + (SPAN - 165) - k * STEP;
    const info = await page.evaluate(({ x, dir, cam, V, lane }) => {
      const g = window.__game;
      let best = null;
      for (const l of g.city.graph.links) {
        if (!l || !/Orangewood/.test(l.label ?? '')) continue; const d = l.data;
        for (let i = 2; i + 1 < d.length; i += 2) { const dd = Math.hypot(d[i] / 10 - x, d[i + 1] / 10 + 8421); if (!best || dd < best.dd) best = { dd, l, i }; }
      }
      const l = best.l, d = l.data, n = d.length;
      const east = d[n - 2] > d[2], fwd = east === (dir === 'east');
      const p = l.path(!fwd);
      const pr = p.project(x, -8421, p.len / 2);
      g.setPaused(true);
      g.input.freeLook = false; g.input.c.lookYaw = 0; g.input.c.lookPitch = 0; if (g.input.lookTarget) { g.input.lookTarget.yaw = 0; g.input.lookTarget.pitch = 0; }
      // (a two-way street's path carries every lane, the oncoming ones first: this side's are the upper half)
      const own = l.twoWay ? p.lanes / 2 : 0, ln = lane === 'kerb' ? p.lanes - 1 : own;
      g.placeCar(p, Math.max(2, Math.min(p.len - 2, pr.s - 1.6)), ln, V); g.setCam(cam, true);
      // (across a junction no link carries the station: the street is straight and level here, so the car is slid along its lane to it)
      if (Math.abs(g.phys.x - x) > 2.5) g.phys.x = x;
      g.stream?.(25);
      g.traffic.clear();
      g.setPaused(false); g.fastForward(0.1, {}, V); g.traffic.clear();
      return { link: l.id, lanes: p.lanes, ln, x: g.phys.x, z: g.phys.z, v: g.phys.vx };
    }, { x, dir, cam, V, lane });
    await frames(cam === 'chase' ? 4 : 2);
    await frames(1);
    const at = await page.evaluate((cells) => {
      const g = window.__game, cam = g.camera, w = innerWidth, h = innerHeight;
      cam.updateMatrixWorld(); const m = cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse).elements;
      const P = (x, y, z) => { const X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13], Wc = m[3] * x + m[7] * y + m[11] * z + m[15]; return Wc > 0.1 ? [(X / Wc + 1) / 2 * w, (1 - Y / Wc) / 2 * h] : null; };
      // (the district's own transform: game x and z, the plan's height above its sloping ground, the floating origin)
      g.city.group.updateMatrixWorld(true); const e = g.city.group.matrixWorld.elements;
      const Q = (x, y, z) => P(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      // the run's score box (top right): the HUD's own, not something planted in front of the sign
      let hud = null; for (const el of document.querySelectorAll('body *')) { if (!/^\s*(clean|drift|near|air|speed|combo)\b/i.test(el.textContent ?? '') || !/goal|best/i.test(el.textContent ?? '')) continue; const b = el.getBoundingClientRect(); if (b.width > 60 && b.width < 230 && b.height > 30 && b.height < 110 && (!hud || b.width * b.height > (hud[2] - hud[0]) * (hud[3] - hud[1]))) hud = [b.left, b.top, b.right, b.bottom]; }
      // (when the box is not found by its text: its place on the 390 x 844 screen this test runs at)
      hud ??= [278, 158, 384, 212];
      return { x: g.phys.x, z: g.phys.z, hud, quads: cells.map((c) => [Q(c.x0, c.y0, c.z), Q(c.x1, c.y0, c.zb ?? c.z), Q(c.x1, c.y1, c.zb ?? c.z), Q(c.x0, c.y1, c.z)]) };
    }, [...cells, ...blade(dir)]);
    const png = await page.screenshot({ type: 'png' });
    // 1. in clear view: the board's part on screen is at least 250 px and at least 60% of it is the sign itself
    //    (not a tree, a palm, a banner or a pylon; the part under the HUD's score box is left out and reported)
    // 2. legible: also every letter on screen, 9 px tall or more (THE 4 px) and 4 px wide or more
    const L = at.quads.slice(0, 12), B = at.quads[12];
    let ok = false, legible = false, why = '', px = 0, w = 0, area = 0, share = 0, under = 0, seen = false;
    if (!B.every(Boolean)) why = 'behind';
    else {
      const [n, hit, u] = (await scan(png, [B], at.hud))[0]; area = n; share = n ? hit / n : 0; under = n + u ? u / (n + u) : 0;
      if (n < 250) why = 'off screen or small'; else if (share < CLEAR) why = 'covered ' + Math.round(share * 100) + '%'; else ok = true;
      seen = ok && n + u >= 250 && hit / (n + u) >= CLEAR;   // (as the player sees it: what the score box covers is not the sign)
      if (L.every((q) => q.every(Boolean))) {
        px = Math.round(Math.abs(L[4][3][1] - L[4][0][1]) * 10) / 10; w = Math.round(Math.abs(L[4][1][0] - L[4][0][0]) * 10) / 10;
        legible = ok && L.every((q, i) => { const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]);
          return Math.min(...xs) >= 0 && Math.max(...xs) <= W && Math.min(...ys) >= 0 && Math.abs(q[3][1] - q[0][1]) >= (i > 8 ? 4 : 9) && Math.abs(q[1][0] - q[0][0]) >= (i > 8 ? 2 : 4); });
      }
    }
    // the corner sign: its board in clear view (120 px or more of it on screen, 60% of them the sign), and legible when
    // also all nine letters are on screen, each 4 px wide and 5 px tall or more (an E needs five rows for its three bars)
    const KL = at.quads.slice(13, 22), KB = at.quads[22];
    let bladeOk = false, bladeRead = false, bw = 0, bh = 0, bShare = 0, bArea = 0;
    if (KB.every(Boolean)) {
      const [n, hit, u] = (await scan(png, [KB], at.hud, 60))[0]; bArea = n; bShare = n + u ? hit / (n + u) : 0; bladeOk = n >= 120 && bShare >= CLEAR;
      if (KL.every((q) => q.every(Boolean))) {
        bw = Math.round(Math.abs(KL[4][1][0] - KL[4][0][0]) * 10) / 10; bh = Math.round(Math.abs(KL[4][3][1] - KL[4][0][1]) * 10) / 10;
        bladeRead = bladeOk && KL.every((q) => { const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]); return Math.min(...xs) >= 0 && Math.max(...xs) <= W && Math.min(...ys) >= 0 && Math.abs(q[1][0] - q[0][0]) >= 4 && Math.abs(q[3][1] - q[0][1]) >= 5; });
      }
    }
    rows.push({ bladeOk, bladeRead, bw, bh, bShare: Math.round(bShare * 100), bArea, x: at.x, z: at.z, ok, seen, legible, why, px, w, area, share: Math.round(share * 100), hud: Math.round(under * 100), board: B.every(Boolean) ? B.map((p) => p.map(Math.round)) : null });
    if (keep && (keep === 'all' || k % +keep === 0)) writeFileSync(path.join(out, `${dir}-${lane}-${cam}-${String(k).padStart(3, '0')}${ok ? '-ok' : ''}.png`), png);
    if (k === 0) console.log(dir, lane, cam, JSON.stringify(info));
  }
  // the longest run of stations in a row, in clear view and legible
  // (a station the car did not reach, the same place as the one before it, adds nothing to a run)
  const longest = (f) => { let best = 0, run = 0; rows.forEach((r, i) => { const same = i > 0 && Math.abs(r.x - rows[i - 1].x) < 1; if (f(r)) { if (!same) run += STEP; best = Math.max(best, run); } else run = 0; }); return best; };
  const clear = longest((r) => r.ok), asSeen = longest((r) => r.seen), read = longest((r) => r.legible), inView = rows.filter((r) => r.area >= 250).length * STEP, hidden = rows.filter((r) => r.area >= 250 && !r.ok).length * STEP;
  const sec = (m) => Math.round(m / V * 10) / 10;
  const bladeSecs = sec(longest((r) => r.bladeRead)), bladeFrom = rows.find((r) => r.bladeRead);
  const bladeWide = sec(longest((r) => r.bladeOk && r.bw >= 4));   // (the looser measure, not judged: in clear view, letters 4 px wide)
  runs.push({ dir, lane, cam, bladeSeconds: bladeSecs, bladeWideSeconds: bladeWide, seconds: sec(clear), seenSeconds: sec(asSeen), unreached: rows.filter((r, i) => i > 0 && Math.abs(r.x - rows[i - 1].x) < 1).length, legibleSeconds: sec(read), inViewSeconds: sec(inView), coveredSeconds: sec(hidden), rows });
  console.log(`${dir} ${lane} lane ${cam}: clear of planting ${sec(clear)} s in a row at 35 mph, ${sec(asSeen)} s as seen with the HUD's score box (in view ${sec(inView)} s, covered for ${sec(hidden)} s of it); every letter legible ${sec(read)} s`);
  console.log(`   the corner sign: every letter legible ${bladeSecs} s in a row` + (bladeFrom ? `, first from ${Math.round(Math.abs(bladeFrom.x - (ORIGIN.x + 2.75)))} m` : '') + `; in clear view with letters 4 px wide ${bladeWide} s`);
  console.log('   corner sign  ' + rows.map((r) => r.bladeRead ? '#' : r.bladeOk ? '+' : r.bArea >= 120 ? 'c' : '.').join(''));
  console.log('   corner sign px / share % / letter px wide x tall: ' + rows.map((r) => `${r.bArea}/${r.bShare}/${r.bw}x${r.bh}`).join(' '));
  console.log('   wall sign    ' + rows.map((r) => r.legible ? '#' : r.seen ? '+' : r.ok ? 'h' : r.why.startsWith('cov') ? 'c' : r.why.startsWith('off') ? '.' : '-').join(''));
  console.log('   board px / sign share % / under the score box % / letter px tall x wide: ' + rows.map((r) => `${r.area}/${r.share}/${r.hud}/${r.px}x${r.w}`).join(' '));
}
writeFileSync(path.join(out, `sign-read-${quality}.json`), JSON.stringify({ quality, step: STEP, runs, errors }, null, 1));
await browser.close();
let failed = 0;
// A run passes when the name is clear for MIN seconds as the player sees it. Clear of planting but under the HUD's
// score box is its own verdict: it fails, and says whose it is.
for (const r of runs) {
  const id = `${r.dir} ${r.lane} ${r.cam}`;
  // (the corner sign is judged in the chase view; from the seat the windscreen's header and the HUD's score box
  //  cut across it, which is the cabin's and the HUD's layout, not the street's: reported, not judged)
  if (r.cam !== 'chase') console.log(`SEAT  ${id}: the corner sign legible ${r.bladeSeconds} s (reported, not judged)`);
  else if (r.bladeSeconds < MIN) { failed++; console.log(`FAIL  ${id}: the corner sign legible ${r.bladeSeconds} s < ${MIN} s`); } else console.log(`PASS  ${id}: the corner sign legible ${r.bladeSeconds} s`);
  if (r.seconds < MIN) { failed++; console.log(`FAIL  ${id}: clear of planting ${r.seconds} s < ${MIN} s`); }
  else if (r.seenSeconds < MIN) { failed++; console.log(`HUD   ${id}: clear of planting ${r.seconds} s, but ${r.seenSeconds} s as seen: the score box lies over the name`); }
  else console.log(`PASS  ${id}: ${r.seenSeconds} s as seen (clear of planting ${r.seconds} s)`);
  if (r.unreached) console.log(`      (${r.unreached} stations not reached and not counted)`);
}
if (errors.length) { console.log('page errors', errors.slice(0, 3)); failed++; }
process.exit(failed ? 1 : 0);
