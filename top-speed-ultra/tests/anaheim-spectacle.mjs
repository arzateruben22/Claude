// node tests/anaheim-spectacle.mjs <game.html> [--start=<the START build>] [--json=<file>]
// Anaheim neon pass 2 (owner, 2026-12-20; owner-refs/briefs/anaheim-neon-pass2-2026-12-20.md), in the browser.
//  1. Ultra at night on Lincoln: no shader error; the skyline, the city's light mesh and the wet street's mirror are
//     there and drawn (the mirror is a handful of calls); the sign field is the distance field.
//  2. The picture: the frame's colour (mean chroma) and its share of bright pixels, against the START build's when
//     one is given (the night must be richer, not just brighter: chroma x1.25 at least).
//  3. Motion: with reduced motion the district's motion term is 0 (every new shader multiplies its clock by it).
//     The picture differences with and without it are logged, not asserted (see the note at the check).
//  4. Retro Low: the mirror is off and holds no render target; the skyline and the lights are drawn.
//  5. The freeway is untouched: away from the district the city's haze, grade and bloom terms are all zero.
//  6. Streaming: the time stream() takes moving the tile window across the district (five hops), against START's
//     when given (no more than 1.25x and never more than 12 ms over it).
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';
import { launch, close } from '../control/gfx/freeway-pass4/scripts/lib.mjs';
import { gpuMemInit } from './gpu-mem.mjs';

const game = process.argv[2];
const arg = (k, d = '') => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
if (!game) throw Error('usage: anaheim-spectacle.mjs <game.html> [--start=<start.html>]');
const GRAPHICS = { ultra: { quality: 'ultra', style: 'standard', look: 'hd' }, retro: { quality: 'low', style: 'retro', look: 'ultra' } };
const SPOT = { x: -7716, z: -12917, h: 1.85 }, HOPS = [[-7891, -9390, Math.PI], [-5480, -8980, Math.PI], [-8560, -12640, 1.57], [-5486, -8150, Math.PI], [-7716, -12917, 1.85]];

async function session(file, g, reduced = false, freeway = false) {
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await ctx.addInitScript(gpuMemInit);
  await ctx.addInitScript((s) => {
    localStorage.setItem('tsu.settings', JSON.stringify(s));
    localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: s.quality, scale: 1, target: 60, skipped: true, at: '2026-12-16', rounds: [] }));
  }, { ...GRAPHICS[g], v: 6, qualityChosen: true, adaptive: false, ...(freeway ? {} : { start: 'Anaheim: Harbor Blvd' }), density: 'light', time: 'night', weather: 'clear', handling: 0.35 });
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(1200000);
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' || /shader|program info|WebGLProgram/i.test(m.text())) errors.push(m.text().slice(0, 400)); });
  await page.goto(pathToFileURL(path.resolve(file)).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 1200000 });
  await page.addStyleTag({ content: '.toasts{display:none!important} .overlay:has(.panel.paused){display:none!important}' });
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction((fw) => (fw || window.__game.inAnaheim) && !window.__game.inAttract && !document.querySelector('.overlay.menu, .loadbar'), freeway, { timeout: 1200000, polling: 500 });
  return { browser, page, errors };
}
const frames = async (page, n) => { const f0 = await page.evaluate(() => window.__game.frames); await page.waitForFunction((t) => window.__game.frames >= t, f0 + n, { timeout: 1200000, polling: 250 }); };
async function place(page, spot) {
  await page.evaluate((spot) => {
    const g = window.__game;
    g.setPaused(true);
    g.env.set('night', 'clear', true); g.env.flushEnv();
    const q = g.city.graph.locate(spot.x, spot.z, spot.h);
    g.traffic.cars.length = 0;
    g.placeCar(q.path, Math.max(2, Math.min(q.s, q.path.len - 2)), q.path.laneOf(q.d), 0);
    g.stream(25); g.setCam('chase');
    g.setPaused(false); g.fastForward(1.5, {}, 0); g.setPaused(true);
    g.stream(25);
    g.env.set('night', 'clear', true); g.env.flushEnv();
  }, spot);
  await frames(page, 8);
}
// the picture's numbers, from a PNG of the canvas decoded in the page (no image library here)
async function picture(page) {
  const png = (await page.screenshot({ type: 'png' })).toString('base64');
  return page.evaluate(async (b64) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let chroma = 0, bright = 0, luma = 0, n = d.length / 4, sum = 0;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      chroma += mx - mn; luma += l; if (mx > 200) bright++; sum = (sum + r * 3 + g * 5 + b * 7 + (i & 1023)) % 1000000007;
    }
    return { chroma: +(chroma / n).toFixed(2), luma: +(luma / n).toFixed(2), bright: +(100 * bright / n).toFixed(2), sum, bytes: Array.from(d.filter((_, i) => i % 4096 < 3)) };
  }, png);
}
const diff = (a, b) => { let s = 0; for (let i = 0; i < a.bytes.length; i++) s += Math.abs(a.bytes[i] - b.bytes[i]); return s / a.bytes.length; };
// (three rounds, the best time of each hop: other builders' browsers share this machine and one round is noise)
async function hops(page) {
  const best = HOPS.map(() => Infinity);
  for (let round = 0; round < 3; round++) for (let k = 0; k < HOPS.length; k++) {
    const [x, z, h] = HOPS[k];
    best[k] = Math.min(best[k], await page.evaluate(({ x, z, h }) => {
      const g = window.__game, q = g.city.graph.locate(x, z, h);
      g.setPaused(true); g.traffic.cars.length = 0;
      g.placeCar(q.path, Math.max(2, Math.min(q.s, q.path.len - 2)), q.path.laneOf(q.d), 0);
      const t0 = performance.now(); g.stream(25); return performance.now() - t0;
    }, { x, z, h }));
  }
  const out = best.slice().sort((a, b) => a - b);
  return { median: +out[2].toFixed(1), max: +out[4].toFixed(1) };
}
async function ultra(file, isStart) {
  const { browser, page, errors } = await session(file, 'ultra');
  await place(page, SPOT);
  const pic = await picture(page);
  const state = await page.evaluate(() => {
    const g = window.__game, c = g.city, names = g.renderer.info.programs.map((p) => p.name);
    return {
      skyline: !!c.skyline, fx: !!c.fx, fxTris: c.fx?.triangles ?? 0, mirror: c.mirror?.on.value ?? null, mirrorCalls: c.mirror?.calls ?? 0, mirrorTris: c.mirror?.tris ?? 0,
      mirrorSize: c.mirror?.target ? [c.mirror.target.width, c.mirror.target.height] : null,
      atlas: c.neon?.atlas ? [c.neon.atlas.image.width, c.neon.atlas.image.height, c.neon.atlas.format] : null,
      programs: names.filter((n) => /anaheim/.test(n)), calls: g.perfCalls, tris: g.perfTris, gpu: window.__gpuMem.snap().total,
    };
  });
  // (base: two pictures with the light clock where it is, whatever else still settles; moved: the clock half a second on)
  let moved = null, base = null;
  if (!isStart) {
    // (repair, 2026-12-21: the film grain is held at 0 for the motion pictures, here and in the reduced-motion
    // session, so two pictures of the paused game differ only by what the light does)
    await page.evaluate(() => { const g = window.__game; if (g.grade?.grain) g.grade.grain.value = 0; });
    await frames(page, 30);
    const a = await picture(page); await frames(page, 4);
    const b = await picture(page); base = diff(a, b);
    await page.evaluate(() => window.__game.advanceFx(0.5)); await frames(page, 4);
    moved = diff(b, await picture(page));
  }
  const stream = await hops(page);
  await close(browser);
  return { pic: { chroma: pic.chroma, luma: pic.luma, bright: pic.bright }, state, moved, base, stream, errors: errors.filter((e) => !/KHR_parallel|favicon|net::ERR/.test(e)) };
}

const out = {};
if (arg('start')) { out.start = await ultra(arg('start'), true); console.log('START', JSON.stringify(out.start.pic), JSON.stringify(out.start.stream), out.start.state.calls, out.start.state.tris); }
const U = out.ultra = await ultra(game, false);
console.log('ultra', JSON.stringify(U.pic), JSON.stringify(U.state), 'moved', U.moved, 'base', U.base, JSON.stringify(U.stream));
assert.deepEqual(U.errors, [], 'shader or page errors: ' + U.errors.join(' | '));
assert(U.state.skyline && U.state.fx && U.state.mirror === 1, 'the skyline, the light mesh and the mirror are on in Ultra at night');
assert(U.state.mirrorCalls >= 3 && U.state.mirrorCalls <= 8, `the mirror is ${U.state.mirrorCalls} draw calls`);
assert(U.state.atlas && U.state.atlas[0] >= 1024, 'the sign field');
for (const n of ['anaheim-towers', 'anaheim-far-ring', 'anaheim-city-fx']) assert(U.state.programs.includes(n), `no program ${n}`);
// (the light clock runs on real time, paused or not: `base` already holds its motion; the still picture it is compared
// with is the reduced-motion session's, below)
if (out.start) {
  assert(U.pic.chroma >= out.start.pic.chroma * 1.25, `chroma ${U.pic.chroma} against START ${out.start.pic.chroma}`);
  assert(U.pic.bright >= out.start.pic.bright, `bright share ${U.pic.bright} against START ${out.start.pic.bright}`);
  assert(U.stream.median <= Math.max(out.start.stream.median * 1.25, out.start.stream.median + 12), `stream() ${U.stream.median} ms against START ${out.start.stream.median}`);
}
console.log('PASS ultra');

// reduced motion: the light stands still
{
  const { browser, page, errors } = await session(game, 'ultra', true);
  await place(page, SPOT);
  await page.evaluate(() => { const g = window.__game; if (g.grade?.grain) g.grade.grain.value = 0; });
  await frames(page, 30);
  const a = await picture(page); await frames(page, 4);
  const b = await picture(page), base = diff(a, b);
  const motion = await page.evaluate(() => window.__game.city.look.motion.value);
  await page.evaluate(() => window.__game.advanceFx(0.5)); await frames(page, 4);
  const still = diff(b, await picture(page));
  await close(browser);
  out.reduced = { still, base, motion };
  console.log('reduced motion', JSON.stringify(out.reduced));
  assert.equal(motion, 0, 'reduced motion: the district\'s motion term is 0');
  // (measured 2026-12-20: two pictures of the paused game differ by about 1.1 to 1.6 on this sparse sample with or
  // without motion (grain and the mirror's jitter), so the picture cannot tell the two apart here: the numbers are
  // logged, and what is asserted is the term itself, which every new shader multiplies its clock by)
  // (repair, 2026-12-21: and by the picture. With the grain held at 0 the reduced-motion picture half a second of
  // light clock on must be as still as two pictures at one instant, and the same step with motion on must show)
  assert(still <= Math.max(base * 1.5, base + 0.15), `reduced motion: the picture moved ${still} with the light clock (two pictures at one instant: ${base})`);
  assert(U.moved > Math.max(still * 2, still + 0.3), `motion on: half a second of light moved the picture ${U.moved}, reduced motion ${still}`);
  assert.deepEqual(errors.filter((e) => !/KHR_parallel|favicon|net::ERR/.test(e)), []);
  console.log('PASS reduced motion');
}
// Retro Low: no mirror, no extra target; and the freeway terms
{
  const { browser, page, errors } = await session(game, 'retro');
  await place(page, SPOT);
  const st = await page.evaluate(() => {
    const g = window.__game, c = g.city;
    return { mirror: c.mirror?.on.value ?? null, target: !!c.mirror?.target, skyline: !!c.skyline, fx: !!c.fx, atlas: c.neon?.atlas ? [c.neon.atlas.image.width, c.neon.atlas.image.height] : null, calls: g.perfCalls, tris: g.perfTris, gpu: window.__gpuMem.snap().total, city: g.style?.pass.mat.uniforms.uCity.value };
  });
  const pic = await picture(page);
  out.retro = { st, pic: { chroma: pic.chroma, luma: pic.luma, bright: pic.bright }, stream: await hops(page) };
  console.log('retro', JSON.stringify(out.retro));
  assert(st.mirror === 0 && !st.target, 'Retro has no mirror and no target for one');
  assert(st.skyline && st.fx && st.city > 0.5);
  assert(st.atlas && st.atlas[0] === 1024, 'Retro keeps the small sign field');
  assert.deepEqual(errors.filter((e) => !/KHR_parallel|favicon|net::ERR/.test(e)), []);
  await close(browser);
  console.log('PASS retro');
}
// the freeway is untouched: a run that starts on the mainline has none of the district's terms
{
  const { browser, page } = await session(game, 'ultra', false, true);
  await frames(page, 10);
  const st = await page.evaluate(() => {
    const g = window.__game;
    return { city: !!g.city, inAnaheim: !!g.inAnaheim, glow: g.env.cityAmount, grade: g.grade?.cityGrade.value ?? 0, bloom: g.bloom ? [g.bloom.strength, g.bloomBase, g.bloom.radius] : null };
  });
  await close(browser);
  out.freeway = st;
  console.log('freeway', JSON.stringify(st));
  if (!st.inAnaheim && !st.city) {
    assert(!st.glow && !st.grade, 'the district\'s haze or grade is on away from it');
    if (st.bloom) assert(Math.abs(st.bloom[0] - st.bloom[1]) < 1e-6 && Math.abs(st.bloom[2] - 0.45) < 1e-6, 'bloom changed on the freeway');
    console.log('PASS freeway');
  } else console.log('NOTE the default start is inside the district: the freeway terms were not read');
}
if (arg('json')) writeFileSync(arg('json'), JSON.stringify(out, null, 1));
console.log('PASS anaheim-spectacle');
