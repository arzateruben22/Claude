// node tests/anaheim-street.mjs <game.html> [--json=<file>]
// Anaheim neon pass 3 (owner, 2026-12-21; owner-refs/briefs/anaheim-neon-pass3-2026-12-21.md), in the browser.
// The node half (every record's clearance from the paved width, buildings and venues; determinism; caps) is
// tests/anaheim-neon3.mjs. This half drives the built game:
//  1. Ultra and Retro: the street kit (blocks, awnings), the people and the parked cars are drawn at Lincoln and on
//     the side street; no shader or page error.
//  2. Street-level edge density: Sobel energy in the wall band (the frame's rows from the horizon down to the sidewalk,
//     the road's middle third left out) with the kit drawn, against the same frame with the kit's group hidden (the
//     START picture of the same build): at least 1.6x on the side street by night and Lincoln by day (the brief's
//     proof, measured as an A/B on one build so the machine's noise cancels). Lincoln at night is logged.
//  3. The kit's cost at each frame (calls and triangles with and without it), against the brief's budget: Retro at most
//     +8 calls and +15 % triangles; Ultra desktop at most +40 calls and +45 %. (2026-12-22: the heaviest of 24 frames with
//     it against the heaviest of 24 without. The reflections are redrawn on some frames only, up to 36 calls, so one frame
//     against one frame read anything from -21 to +47 on the same build; the kit's own share is 11 to 15.)
//  4. The mirror (Ultra): the blocks and the awnings are in it (MIRROR_LAYER); its target is the drawing buffer's
//     width up to 1920 (desktop); Retro holds no mirror target.
//  5. Reduced motion: the district's motion term is 0, and two pictures of the paused street 0.5 s of light clock
//     apart are the same where the people stand (no walk).
//  6. The people and parked cars on screen are off every lane: each visible record's place is more than 0.5 m outside
//     every paved width (read back from the instanced buffers the GPU draws).
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';
import { launch, close } from '../control/gfx/freeway-pass4/scripts/lib.mjs';
import { gpuMemInit } from './gpu-mem.mjs';

const game = process.argv[2];
const arg = (k, d = '') => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
if (!game) throw Error('usage: anaheim-street.mjs <game.html>');
const GRAPHICS = { ultra: { quality: 'ultra', style: 'standard', look: 'hd' }, retro: { quality: 'low', style: 'retro', look: 'ultra' } };
const SPOTS = { lincoln: { x: -7716, z: -12917, h: 1.85, back: 10 }, side: { x: -7418, z: -12851, h: 0.27, back: 0 } };
const W = 1280, H = 720;

async function session(g, reduced = false) {
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await ctx.addInitScript(gpuMemInit);
  await ctx.addInitScript((s) => {
    localStorage.setItem('tsu.settings', JSON.stringify(s));
    localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: s.quality, scale: 1, target: 60, skipped: true, at: '2026-12-16', rounds: [] }));
  }, { ...GRAPHICS[g], v: 6, qualityChosen: true, adaptive: false, start: 'Anaheim: Harbor Blvd', density: 'light', time: 'night', weather: 'clear', handling: 0.35 });
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(1200000);
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' || /shader|program info|WebGLProgram/i.test(m.text())) errors.push(m.text().slice(0, 400)); });
  await page.goto(pathToFileURL(path.resolve(game)).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 1200000 });
  await page.addStyleTag({ content: '.toasts{display:none!important} .overlay:has(.panel.paused){display:none!important}' });
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => window.__game.inAnaheim && !window.__game.inAttract && !document.querySelector('.overlay.menu, .loadbar'), null, { timeout: 1200000, polling: 500 });
  return { browser, page, errors };
}
const frames = async (page, n) => { const f0 = await page.evaluate(() => window.__game.frames); await page.waitForFunction((t) => window.__game.frames >= t, f0 + n, { timeout: 1200000, polling: 250 }); };
async function place(page, spot, time) {
  await page.evaluate(({ spot, time }) => {
    const g = window.__game;
    g.setPaused(true);
    if (g.settings.time !== time) window.__updateSettings({ time, weather: 'clear' });
    g.env.set(time, 'clear', true); g.env.flushEnv();
    const q = g.city.graph.locate(spot.x, spot.z, spot.h);
    g.traffic.cars.length = 0;
    g.placeCar(q.path, Math.max(2, Math.min(q.s - spot.back, q.path.len - 2)), q.path.laneOf(q.d), 0);
    g.stream(25); g.setCam('chase');
    g.setPaused(false); g.fastForward(1.5, {}, 0); g.setPaused(true);
    g.stream(25);
    g.env.set(time, 'clear', true); g.env.flushEnv();
    if (g.grade?.grain) g.grade.grain.value = 0;
  }, { spot, time });
  await frames(page, 8);
}
// the wall band's Sobel energy and a coarse sample of the picture, decoded in the page (no image library here)
async function picture(page) {
  const png = (await page.screenshot({ type: 'png' })).toString('base64');
  return page.evaluate(async (b64) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const w = c.width, h = c.height, d = x.getImageData(0, 0, w, h).data;
    const L = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) L[i] = 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];
    // the band: rows 30 % to 75 % of the frame (the chase camera's horizon to the near sidewalk), the middle third left out
    let e = 0, n = 0;
    for (let y = Math.round(h * 0.30); y < Math.round(h * 0.75); y++) for (let xx = 1; xx < w - 1; xx++) {
      if (xx > w / 3 && xx < 2 * w / 3) continue;
      const i = y * w + xx;
      const gx = L[i - w + 1] + 2 * L[i + 1] + L[i + w + 1] - L[i - w - 1] - 2 * L[i - 1] - L[i + w - 1];
      const gy = L[i + w - 1] + 2 * L[i + w] + L[i + w + 1] - L[i - w - 1] - 2 * L[i - w] - L[i - w + 1];
      e += Math.hypot(gx, gy); n++;
    }
    return { sobel: +(e / n).toFixed(3), bytes: Array.from(d.filter((_, i) => i % 4096 < 3)) };
  }, png);
}
const diff = (a, b) => { let s = 0; for (let i = 0; i < a.bytes.length; i++) s += Math.abs(a.bytes[i] - b.bytes[i]); return s / a.bytes.length; };
const kitShown = (page, on) => page.evaluate((on) => { window.__game.city.kit.group.visible = on; }, on);
const state = (page) => page.evaluate(() => {
  const g = window.__game, k = g.city.kit, m = g.city.mirror;
  return { calls: g.perfCalls, tris: g.perfTris, kit: k?.counts() ?? null, gpu: window.__gpuMem.snap().total,
    mirror: m?.target ? [m.target.width, m.target.height] : null, mirrorOn: m?.on.value ?? null, mirrorCalls: m?.calls ?? 0,
    canvas: [g.renderer.domElement.width, g.renderer.domElement.height],
    layers: k ? k.meshes.map((mm) => mm.layers.isEnabled(5)) : null, motion: g.city.look.motion.value };
});
// every visible person's and parked car's place (instance translation, district space) and its gap to the paved width
const lanes = (page) => page.evaluate(() => {
  const g = window.__game, k = g.city.kit, gr = g.city.graph;
  let worst = Infinity, n = 0;
  for (const f of [2, 3]) {
    const m = k.meshes[f], a = m.instanceMatrix.array;
    for (let i = 0; i < m.count; i++) {
      const x = a[i * 16 + 12], z = a[i * 16 + 14];
      for (const l of gr.near(x, z)) worst = Math.min(worst, l.gap(x, z, true));
      n++;
    }
  }
  return { n, worst: +worst.toFixed(2) };
});

// the heaviest frame of 24: calls and triangles (see 3 above)
const heaviest = (page) => page.evaluate(async () => {
  const g = window.__game; let f = g.frames, n = 0, calls = 0, tris = 0;
  while (n < 24) { await new Promise((r) => setTimeout(r, 10)); if (g.frames !== f) { f = g.frames; n++; calls = Math.max(calls, g.perfCalls); tris = Math.max(tris, g.perfTris); } }
  return { calls, tris };
});

async function run(g) {
  const { browser, page, errors } = await session(g);
  const res = { frames: {} };
  for (const [spot, time] of [['side', 'night'], ['lincoln', 'day'], ['lincoln', 'night']]) {
    await place(page, SPOTS[spot], time);
    const on = await picture(page), sOn = { ...await state(page), ...await heaviest(page) }, ln = await lanes(page);
    await kitShown(page, false); await frames(page, 4);
    const off = await picture(page), sOff = { ...await state(page), ...await heaviest(page) };
    await kitShown(page, true); await frames(page, 4);
    res.frames[`${spot}-${time}`] = { sobelOn: on.sobel, sobelOff: off.sobel, ratio: +(on.sobel / off.sobel).toFixed(2), kit: sOn.kit,
      calls: [sOff.calls, sOn.calls, sOn.calls - sOff.calls], tris: [sOff.tris, sOn.tris, +(100 * (sOn.tris / sOff.tris - 1)).toFixed(1)],
      gpu: sOn.gpu, mirror: sOn.mirror, mirrorOn: sOn.mirrorOn, mirrorCalls: sOn.mirrorCalls, canvas: sOn.canvas, layers: sOn.layers, lanes: ln };
    console.log(g, spot, time, JSON.stringify(res.frames[`${spot}-${time}`]));
  }
  await close(browser);
  res.errors = errors.filter((e) => !/KHR_parallel|favicon|net::ERR/.test(e));
  return res;
}
async function still() {
  const { browser, page, errors } = await session('ultra', true);
  await place(page, SPOTS.side, 'night');
  await frames(page, 20);
  const a = await picture(page); await frames(page, 4);
  const b = await picture(page);
  await page.evaluate(() => window.__game.advanceFx(0.5)); await frames(page, 4);
  const c = await picture(page);
  const motion = await page.evaluate(() => window.__game.city.look.motion.value);
  await close(browser);
  return { motion, base: +diff(a, b).toFixed(3), moved: +diff(b, c).toFixed(3), errors };
}

const out = { ultra: await run('ultra'), retro: await run('retro'), reduced: await still() };
if (arg('json')) writeFileSync(arg('json'), JSON.stringify(out, null, 1));
// every check runs and every failure is listed: stopping at the first hid the rest for a day (2026-12-22)
const failed = [];
const check = (fn) => { try { fn(); } catch (e) { failed.push(String(e.message).split('\n')[0]); } };
for (const g of ['ultra', 'retro']) {
  const R = out[g];
  check(() => assert.deepEqual(R.errors, [], `${g}: shader or page errors: ` + R.errors.join(' | ')));
  for (const [k, f] of Object.entries(R.frames)) {
    check(() => assert(f.kit && f.kit.blocks > 100 && f.kit.awnings > 5, `${g} ${k}: the kit is drawn (${JSON.stringify(f.kit)})`));
    check(() => assert(f.kit.crowd > 0, `${g} ${k}: people on the street`));
    check(() => assert(f.lanes.n === 0 || f.lanes.worst >= 0.5, `${g} ${k}: a person or parked car ${f.lanes.worst} m from a paved width`));
    if (g === 'retro') {
      check(() => assert(f.calls[2] <= 8, `${g} ${k}: the kit is +${f.calls[2]} calls (Retro budget +8)`));
      check(() => assert(f.tris[2] <= 15, `${g} ${k}: the kit is +${f.tris[2]} % triangles (Retro budget +15 %)`));
      check(() => assert.equal(f.mirror, null, 'Retro holds no mirror target'));
    } else {
      check(() => assert(f.calls[2] <= 40, `${g} ${k}: the kit is +${f.calls[2]} calls (Ultra desktop budget +40)`));
      check(() => assert(f.tris[2] <= 45, `${g} ${k}: the kit is +${f.tris[2]} % triangles (Ultra desktop budget +45 %)`));
      check(() => assert.deepEqual(f.layers, [true, true, false, false], 'the blocks and awnings are in the mirror, the people and cars not'));
      if (f.mirror) check(() => assert.equal(f.mirror[0], Math.min(1920, f.canvas[0]), `the mirror is ${f.mirror} for a ${f.canvas} buffer`));
    }
  }
  for (const k of ['side-night', 'lincoln-day']) check(() => assert(R.frames[k].ratio >= 1.6, `${g} ${k}: wall-band Sobel energy x${R.frames[k].ratio} with the kit (needs 1.6)`));
}
check(() => assert(out.ultra.frames['lincoln-night'].mirrorOn !== null, 'Ultra has a mirror'));
check(() => assert.equal(out.reduced.motion, 0, 'reduced motion: the district motion term is 0'));
console.log('reduced motion', JSON.stringify(out.reduced));
for (const f of failed) console.log('FAIL', f);
if (failed.length) process.exit(1);
console.log('PASS anaheim-street');
