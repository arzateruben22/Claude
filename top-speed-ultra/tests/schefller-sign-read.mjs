// THE SCHEFLLER read from the car (owner-refs/briefs/schefller-from-the-car-2026-12-22.md, fix 1): drive Orangewood
// both ways at 35 mph with the ordinary forward camera, from chase and from the seat, and count for how long the
// whole name is on screen, large enough, and clear of trees, palms, masts and signs.
//   node tests/schefller-sign-read.mjs [game.html] [outDir] [quality=low] [cams=chase,cockpit] [lanes=inner,kerb] [step=5] [min=3] [keep=N]
// Each station: the car is put in its lane at 35 mph, the game runs on for the camera to settle, the frame is
// captured and every letter's cell (its four corners through the game's own camera) is scanned. A pixel belongs to
// the sign when it is red, magenta or the tube's pale core; a letter is clear when at least 72% of its cell is the
// sign (a slim palm trunk may cross it; a crown or a banner may not). The name is readable at a station when all
// twelve letters are on screen clear of the HUD's corners, at least 9 px tall, and clear. The readable stretch is
// the longest run of stations in a row; seconds = its length / 15.65 m/s. The sign lies flat along the street, so the
// test also reports for how long the word SCHEFLLER is 40 px wide or more (it is a geometric limit of a flat sign 17 to
// 27 m from the lanes in a 50-degree view, not something a tree decides).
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
const V = 35 * 0.44704, ORIGIN = { x: -5100, z: -8350 };
// the letters' cells, from the plan (src/onfoot/schefller/plan.ts: the sign box and tubes())
const cells = [];
{ const z = -91 + 1.2 + 0.17, b0 = -40, wide = 34;
  const row = (text, y, w, h, gap) => { let x = b0 + (wide - text.length * w - (text.length - 1) * gap) / 2; for (const ch of text) { cells.push({ ch, x0: ORIGIN.x + x, x1: ORIGIN.x + x + w, y0: y, y1: y + h, z: ORIGIN.z + z }); x += w + gap; } };
  row('SCHEFLLER', 4.8 + 1.05, 1.93, 2.92, 1.16); row('THE', 4.8 + 4.64, 0.97, 1.22, 0.81); }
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

const scan = (png, quads) => reader.evaluate(async ({ data, quads }) => {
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
    let n = 0, hit = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!inside(x + 0.5, y + 0.5)) continue;
      const i = 4 * (y * im.width + x), r = px[i], gg = px[i + 1], b = px[i + 2]; n++;
      if ((r > 95 && r > 1.45 * gg && r > 1.12 * b) || (r > 215 && gg > 150 && b > 110 && r >= gg && gg >= b - 8 && r - b > 28)) hit++;
    }
    return n ? hit / n : 0;
  });
}, { data: png.toString('base64'), quads });

const runs = [];
// east: on the south side heading east, the sign ahead on the left. west: on the north side, the sign ahead on the right.
for (const dir of ['west', 'east']) for (const lane of lanes) for (const cam of cams) {
  const rows = [];
  for (let k = 0; k * STEP <= 165; k++) {
    const x = dir === 'east' ? -5290 + k * STEP : -4960 - k * STEP;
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
      // (the scene floats: its origin follows the car, so take the offset from the car's own root; the street is level)
      const r = g.car.root.position, ox = r.x - g.phys.x, oz = r.z - g.phys.z, y = r.y - (g.phys.y - (g.net.ground ? g.net.ground(g.phys.x, g.phys.z) : g.phys.y));
      return { x: g.phys.x, z: g.phys.z, quads: cells.map((c) => [P(c.x0 + ox, c.y0 + y, c.z + oz), P(c.x1 + ox, c.y0 + y, c.z + oz), P(c.x1 + ox, c.y1 + y, c.z + oz), P(c.x0 + ox, c.y1 + y, c.z + oz)]), dbg: [r.y, g.phys.y, ox, oz] };
    }, cells);
    const png = await page.screenshot({ type: 'png' });
    let ok = true, why = '', frac = [], px = 0;
    if (at.quads.some((q) => q.some((p) => !p))) { ok = false; why = 'behind'; }
    else {
      px = Math.round(Math.abs(at.quads[4][3][1] - at.quads[4][0][1]) * 10) / 10;
      for (const q of at.quads) {
        const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]);
        if (Math.min(...xs) < 4 || Math.max(...xs) > W - 4 || Math.min(...ys) < 118 || Math.max(...ys) > H * 0.72) { ok = false; why = 'off screen'; break; }
        if (Math.abs(q[3][1] - q[0][1]) < 9 * (cells[at.quads.indexOf(q)].ch === cells[10].ch && at.quads.indexOf(q) > 8 ? 0.42 : 1)) { ok = false; why = 'small'; break; }
      }
      if (ok) { frac = await scan(png, at.quads); if (frac.some((f) => f < 0.72)) { ok = false; why = 'covered ' + frac.map((f, i) => f < 0.72 ? cells[i].ch + Math.round(f * 100) : '').filter(Boolean).join(' '); } }
    }
    const word = at.quads[0].every(Boolean) && at.quads[8].every(Boolean) ? Math.round(Math.abs(at.quads[8][1][0] - at.quads[0][0][0])) : 0;
    rows.push({ x: at.x, z: at.z, ok, why, px, word, w: at.quads[4].every(Boolean) ? Math.round(Math.abs(at.quads[4][1][0] - at.quads[4][0][0]) * 10) / 10 : 0, min: frac.length ? Math.min(...frac) : null });
    if (keep && (keep === 'all' || k % +keep === 0)) writeFileSync(path.join(out, `${dir}-${lane}-${cam}-${String(k).padStart(3, '0')}${ok ? '-ok' : ''}.png`), png);
    if (k === 0) console.log(dir, lane, cam, JSON.stringify(info));
  }
  // the longest run of readable stations in a row
  let bestRun = 0, from = 0, to = 0, i0 = -1;
  rows.forEach((r, i) => { if (r.ok) { if (i0 < 0) i0 = i; const len = Math.abs(rows[i].x - rows[i0].x) + STEP; if (len > bestRun) { bestRun = len; from = rows[i0].x; to = r.x; } } else i0 = -1; });
  const secs = bestRun / V;
  // and the part of it where the word is at least 40 px wide (a letter and its gap 4.4 px): the sign lies flat along
  // the street, so from the lane its letters are squeezed until the car is close
  let wideRun = 0; i0 = -1;
  rows.forEach((r, i) => { if (r.ok && r.word >= 40) { if (i0 < 0) i0 = i; wideRun = Math.max(wideRun, Math.abs(rows[i].x - rows[i0].x) + STEP); } else i0 = -1; });
  runs.push({ dir, lane, cam, metres: Math.round(bestRun), seconds: Math.round(secs * 10) / 10, wideSeconds: Math.round(wideRun / V * 10) / 10, from: Math.round(from), to: Math.round(to), rows });
  console.log(`${dir} ${lane} lane ${cam}: readable ${Math.round(bestRun)} m = ${secs.toFixed(1)} s at 35 mph (x ${Math.round(from)} to ${Math.round(to)}); word 40 px or wider for ${(wideRun / V).toFixed(1)} s`);
  console.log('   ' + rows.map((r) => r.ok ? '#' : r.why.startsWith('cov') ? 'c' : r.why.startsWith('small') ? 's' : r.why.startsWith('off') ? '.' : '-').join(''));
  console.log('   letter px tall x wide at each station: ' + rows.map((r) => `${r.px}x${r.w}/${r.word}`).join(' '));
  for (const r of rows) if (r.why.startsWith('cov')) console.log('   x', Math.round(r.x), r.why);
}
writeFileSync(path.join(out, `sign-read-${quality}.json`), JSON.stringify({ quality, step: STEP, runs, errors }, null, 1));
await browser.close();
let failed = 0;
for (const r of runs) { if (r.seconds < MIN) { failed++; console.log(`FAIL  ${r.dir} ${r.lane} ${r.cam}: ${r.seconds} s < ${MIN} s`); } else console.log(`PASS  ${r.dir} ${r.lane} ${r.cam}: ${r.seconds} s`); }
if (errors.length) { console.log('page errors', errors.slice(0, 3)); failed++; }
process.exit(failed ? 1 : 0);
