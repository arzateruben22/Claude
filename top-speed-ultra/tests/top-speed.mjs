// The faster cars of 2026-12-21 in the built game (owner-refs/briefs/speed-2026-12-21.md, "Proof"):
//   minute  a minute flat out on the straightest 12 km of freeway in the Unleashed OC Hypercar, frame by frame at 60 (and 30) a second on the
//           game's own frame(): is the road, the ground and the traffic there before the car is, and what it costs
//   frames  the view at rest, under a hard pull at 80 and at 200 mph, and flat out, with and without reduced motion
//   node tests/top-speed.mjs dist/top-speed-ultra.html [--only=minute,frames] [--secs=60] [--fps=60,30] [--drive=rails|stick] [--quality=low] [--out=dir]
// --drive: no driver can hold 400 mph for a minute here. The stick turns the car at 1.5 g at most at any speed over 200 mph
// (Physics.maxDelta), which at 400 mph is a bend of 2.2 km radius; the gentlest 12 km in the county (I-405 South) has one of
// 0.9 km, and the longest stretch the stick can hold at 400 is 7 km, 39 s, on the CA-91. So:
//   rails (the default)  the car is kept on its lane's centre line, its speed its own (its engine, gears and drag, the pedal
//                        flat): what the world does at top speed for a minute. It says nothing about steering.
//   stick                the driver below steers, and lifts and brakes for the bends: what a minute flat out really is. It can't
//                        hold top speed there, so "it held top speed" is asked on the rails only, and the stick's minute
//                        is asked what a driver would be: past 330 mph where the road allows, in its lane through
//                        every bend, and never slowed below what the sharpest bend needs (2026-12-22; until then the
//                        car was also set down at 394 mph in a 1 km bend, ran 11 m wide into the barrier before the
//                        minute began, and its 102 mph was the start of the count)
// The clock is the test's: the game's requestAnimationFrame is held and frame() is called with the time of the next frame, so a slow
// machine loses nothing. In the minute one frame in six is drawn (every one is simulated and streamed) and contacts with the
// traffic are off (a hit at 400 mph would end the minute; what is measured is when each car is first there).
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import { gpuMemInit } from '../src/game/render/gpu-memory.mjs';
const GAME = process.argv[2], arg = (k, d) => { const a = process.argv.find((a) => a.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const ONLY = arg('only', 'minute,frames').split(','), SECS = Number(arg('secs', 60)), FPS = arg('fps', '60,30').split(',').map(Number), OUT = arg('out', 'tests/out/top-speed'), Q = arg('quality', 'low'), DRIVE = arg('drive', 'rails');
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] });
let failed = 0;
const check = (name, ok, detail) => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${detail}`); };

async function open(car, camera, reduced, density) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await ctx.addInitScript(gpuMemInit);
  await ctx.addInitScript(([car, density, camera, quality]) => { localStorage.setItem('tsu.ownerCar', car); localStorage.setItem('tsu.settings', JSON.stringify({ quality, style: 'standard', v: 6, adaptive: false, density, time: 'day', weather: 'clear', owner: true, camera })); }, [car, density, camera, Q]);
  const page = await ctx.newPage(); page.setDefaultTimeout(900000);
  const errors = []; page.on('pageerror', (e) => { errors.push(String(e)); console.log('pageerror', String(e).slice(0, 200)); });
  await page.goto(pathToFileURL(GAME).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
  // (the way a player starts: the menu leaves only for a tap on its own button)
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: /^Start (run|pursuit)$/ }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar, .overlay.menu'), null, { timeout: 900000, polling: 500 });
  await page.evaluate(() => {
    const g = window.__game; g.skipIntro?.();
    // the clock is ours from here
    // (only the game's own loop is held: the menu leaves and the HUD draws on the page's clock)
    const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (cb) => cb === g.frame ? 1 : raf(cb);
    const T = (window.__t = { now: performance.now() + 50 });
    window.tick = (fps) => { T.now += 1000 / fps; g.frame(T.now); };
    // the lane held by us, the pedal ours. Auto-drive looks at most 70 m ahead (its own fastest is 112 mph), which at 400 mph
    // is 0.4 s, and it runs wide: past 112 mph this is the bench's bot instead (max-heat-lib.mjs heatRun), a yaw rate for the
    // road's curve and the way back to the lane, held by the stick
    const S = { i: 0, stick: 0 };
    const steerFast = (g, c, dt) => {
      const p = g.phys, v = p.vx, q = g.path; if (v < 50) { S.i = S.stick = 0; return; }
      const a = q.at(p.s, 0, {}), ax = a.x, az = a.z, b = q.at(p.s, 1, {}), dSign = Math.sign((b.x - ax) * Math.cos(p.psi) - (b.z - az) * Math.sin(p.psi)) || 1;
      const s1 = Math.min(q.len, p.s + v * 0.1), s2 = Math.min(q.len, p.s + v * 0.35), wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
      const kappa = s2 > s1 + 1 ? wrap(q.heading(s2) - q.heading(s1)) / (s2 - s1) : 0, rel = wrap(p.psi - p.roadH);
      const vLat = Math.max(-5.5, Math.min(5.5, 1.3 * (q.laneCenter(Math.min(1, q.lanes - 1)) - p.d) * dSign)), er = v * kappa + 4 * (vLat / v - rel) - p.r;
      S.i = Math.max(-0.5, Math.min(0.5, S.i + 20 * er * dt));
      const u = Math.max(-1, Math.min(1, 7 * er + S.i)), st = 8 * dt; S.stick = S.stick < u ? Math.min(u, S.stick + st) : Math.max(u, S.stick - st);
      c.steer = -S.stick;
    };
    window.__pedal = null;
    const sim = g.simulate.bind(g);
    g.simulate = (dt) => { if (window.__pedal !== null && window.__rails) { const p = g.phys, q = g.path, c = g.input.c, a = q.at(p.s, q.laneCenter(Math.min(1, q.lanes - 1)), {}); p.x = a.x; p.z = a.z; p.psi = a.h; p.vy = p.r = 0; c.steer = 0; c.throttle = c.gas = window.__pedal; c.brake = 0; }
      else if (window.__pedal !== null) { const c = g.input.c; g.autopilot(c, 200); steerFast(g, c, dt); const lift = window.__bend?.(); c.throttle = c.gas = lift ? 0 : window.__pedal; c.brake = lift ? 0.7 : 0; if (lift && window.__m) window.__m.lifts = (window.__m.lifts ?? 0) + 1; } return sim(dt); };
  });
  return { ctx, page, errors };
}

if (ONLY.includes('minute')) for (const fps of FPS) {
  const { ctx, page, errors } = await open('oc-hyper', 'chase', false, 'light');
  await page.evaluate((rails) => {
    window.__rails = rails;
    // where a minute at 400 mph can be driven at all: the 12 km of one carriageway whose sharpest curve is the gentlest (on
    // the stick a player lifts for its bends, and so does this driver: 12 m/s² of turn, which it holds inside its lane)
    const g = window.__game, p = g.phys; let m = null, s0 = 0, kBest = 1e9;
    for (const q of g.net.paths) { if (!q.main || q.len < 12300) continue;
      for (let a = 100; a + 12000 < q.len; a += 400) { let k = 0; for (let x = a; x < a + 12000 && k < kBest; x += 20) k = Math.max(k, Math.abs(q.sample(x).k)); if (k < kBest) { kBest = k; m = q; s0 = a; } } }
    window.__bend = () => { const v = p.vx; let q = g.path, lift = false; for (let d = 0; d < 700; d += 20) { let x = p.s + d; if (x > q.len) break; if (v * v > 12 / Math.max(1e-6, Math.abs(q.sample(x).k)) + 2 * 9 * d) lift = true; } return lift; };
    g.placeCar(m, s0, 1, rails ? 176 : 80); g.apLane = 1; g.traffic.fill(g.view()); window.__pedal = 1; g.traffic.collide = () => 0;
    const R = (window.__m = { n: 0, vs: 0, vmin: 1e9, vmax: 0, road: [], ground: [], groundHere: 0, roadHere: 0, stream: [], cars: new Map(), first: [], lane: [], geo0: g.renderer.info.memory.geometries, tex0: g.renderer.info.memory.textures, heap0: performance.memory?.usedJSHeapSize ?? 0, gpu0: window.__gpuMem.snap(), geo: 0, off: 0, dist: 0, s: [], label: new Set() });
    const st = g.stream.bind(g); g.stream = (b) => { const t = performance.now(); st(b); R.stream.push(performance.now() - t); };
    const rn = g.renderer.render.bind(g.renderer); window.__draw = true; g.renderer.render = (a, b) => { if (window.__draw) rn(a, b); };
    window.look = () => {
      const path = g.path; R.n++; const v = p.vx * 2.236936; R.vs += v; R.vmin = Math.min(R.vmin, v); R.vmax = Math.max(R.vmax, v); if (v < 380 && !R.slow) R.slow = { t: +(R.n / window.__fps).toFixed(1), mph: +v.toFixed(0), s: +p.s.toFixed(0), d: +p.d.toFixed(1), lane: +path.laneCenter(1).toFixed(1), k: +path.sample(p.s).k.toFixed(6), over: g.over }; if (R.n % (window.__fps * 2) === 0) (R.trace ??= []).push([+v.toFixed(0), +p.d.toFixed(1), +(path.sample(p.s).k * 1e4).toFixed(1)]); R.kmax = Math.max(R.kmax ?? 0, Math.abs(path.sample(p.s).k)); R.dist += p.vx / window.__fps; R.label.add(path.label);
      // the road ahead: the first of its 160 m pieces, along this road and the next, that is not built
      let ahead = 0, q = path, k = Math.floor(p.s / 160), miss = 1e9;
      for (let i = 0; i < 40 && q; i++) { if (k >= Math.ceil(q.end / 160)) { const nx = q.next, j = nx && q.out.find((o) => o.to === nx && o.s >= q.len - 1); if (!j) break; q = nx; k = Math.floor(j.toS / 160); ahead += 1; continue; }
        if (!g.roads.built.has(q.id * 4096 + k)) { const at = q.at(Math.min(q.end, k * 160), 0); miss = Math.hypot(at.x - p.x, at.z - p.z); if (q === path && k * 160 <= p.s) miss = 0; break; } k++; }
      R.road.push(miss); if (miss < 1) R.roadHere++;
      // the ground: the nearest 480 m tile not there at all, in any direction
      let g0 = 1e9; for (let tx = Math.floor((p.x - 1200) / 480); tx <= Math.floor((p.x + 1200) / 480); tx++) for (let tz = Math.floor((p.z - 1200) / 480); tz <= Math.floor((p.z + 1200) / 480); tz++) {
        let has = false; for (const t of g.terrain.tiles.values()) if (t.tx === tx && t.tz === tz) { has = true; break; }
        if (!has) { const dx = Math.max(0, Math.abs((tx + 0.5) * 480 - p.x) - 240), dz = Math.max(0, Math.abs((tz + 0.5) * 480 - p.z) - 240); g0 = Math.min(g0, Math.hypot(dx, dz)); } }
      R.ground.push(g0); if (g0 < 1) R.groundHere++;
      // the traffic: how far off each car on this road was the first time it was there, ahead of you
      for (const c of g.traffic.cars) if (!R.cars.has(c.id)) { R.cars.set(c.id, 1); if (R.n > 1 && c.path === path && c.s > p.s) { R.first.push(c.s - p.s); if (c.lane === path.laneOf(p.d)) R.lane.push(c.s - p.s); } }
      R.geo = Math.max(R.geo, g.renderer.info.memory.geometries);
      const e = Math.abs(p.d - path.laneCenter(path.laneOf(p.d))); if (e > 1.85) R.off++; R.wide = Math.max(R.wide ?? 0, Math.abs(p.d - path.laneCenter(Math.min(1, path.lanes - 1))));
    };
  }, DRIVE === 'rails');
  await page.evaluate((fps) => { window.__fps = fps; for (let i = 0; i < fps * 6; i++) { window.__draw = i % 6 === 0; window.tick(fps); } window.__m.stream.length = 0; window.__m.gpu0 = window.__gpuMem.snap(); window.__m.heap0 = performance.memory?.usedJSHeapSize ?? 0; }, fps);
  for (let s = 0; s < SECS; s += 2) await page.evaluate((fps) => { for (let i = 0; i < fps * 2; i++) { window.__draw = i % 6 === 0; window.tick(fps); window.look(); } }, fps);
  await page.evaluate((fps) => { window.__draw = true; window.tick(fps); }, fps);
  const r = await page.evaluate(() => {
    const R = window.__m, g = window.__game, q = (a, f) => { const b = [...a].sort((x, y) => x - y); return b.length ? +b[Math.min(b.length - 1, Math.floor(b.length * f))].toFixed(1) : null; };
    return { frames: R.n, km: +(R.dist / 1000).toFixed(1), mph: +(R.vs / R.n).toFixed(0), vmin: +R.vmin.toFixed(0), vmax: +R.vmax.toFixed(0), roads: [...R.label], roadMissing: R.roadHere, roadAheadMin: q(R.road, 0), roadAheadMedian: q(R.road, 0.5), groundMissing: R.groundHere, groundMin: q(R.ground, 0), groundMedian: q(R.ground, 0.5),
      streamMs: { median: q(R.stream, 0.5), p95: q(R.stream, 0.95), p99: q(R.stream, 0.99), max: q(R.stream, 1) }, carsSeen: R.first.length, carFirstMin: q(R.first, 0), carFirstMedian: q(R.first, 0.5), laneFirstMin: q(R.lane, 0), geometries: [R.geo0, R.geo, g.renderer.info.memory.geometries], textures: [R.tex0, g.renderer.info.memory.textures],
      heapMB: [R.heap0, performance.memory?.usedJSHeapSize ?? 0].map((x) => +(x / 1e6).toFixed(0)), gpu0: R.gpu0, gpu1: window.__gpuMem.snap(), offLane: R.off, wide: +(R.wide ?? 0).toFixed(1), slow: R.slow ?? null, trace: R.trace, lifts: R.lifts ?? 0, sharpest: +(1 / R.kmax).toFixed(0), streaks: g.streaks.shown, viewAhead: g.traffic.viewAhead, draw: g.roads.q.drawDistance };
  });
  console.log(`minute ${fps} fps ${Q} ${DRIVE}: ` + JSON.stringify(r));
  writeFileSync(`${OUT}/minute-${Q}-${fps}-${DRIVE}.json`, JSON.stringify(r, null, 1));
  await page.screenshot({ path: `${OUT}/minute-end-${fps}-${DRIVE}.png` });
  if (DRIVE === 'stick') check(`${fps} fps: on the stick it stays in its lane, past 330 mph where the road allows and never under 220`, r.wide <= 2.6 && r.vmax > 330 && r.vmin > 220, `most ${r.wide} m from the lane's centre, mean ${r.mph}, least ${r.vmin}, most ${r.vmax} mph over ${r.km} km, sharpest bend ${r.sharpest} m`);
  else check(`${fps} fps: it held top speed`, r.mph > 385 && r.vmin > 330, `mean ${r.mph}, least ${r.vmin}, most ${r.vmax} mph over ${r.km} km`);
  check(`${fps} fps: the road was always there`, r.roadMissing === 0 && r.roadAheadMin >= r.draw * 0.6, `nearest missing piece ahead ${r.roadAheadMin} m at worst (drawn to ${r.draw} m), ${r.roadMissing} frames without the piece under the car`);
  check(`${fps} fps: the ground was always there`, r.groundMissing === 0 && r.groundMin >= r.draw * 0.6, `nearest missing tile ${r.groundMin} m at worst`);
  check(`${fps} fps: no car appeared close ahead`, r.carFirstMin === null || r.carFirstMin >= r.viewAhead * 0.7, `${r.carsSeen} cars, the nearest first there at ${r.carFirstMin} m (in your lane ${r.laneFirstMin} m)`);
  check(`${fps} fps: no page error`, !errors.length, `${errors.length}`);
  await ctx.close();
}

if (ONLY.includes('frames')) for (const reduced of [false, true]) for (const camera of ['cockpit', 'chase']) {
  const { ctx, page } = await open('rossini-corsa', camera, reduced, 'light');
  const tag = `${camera}${reduced ? '-reduced' : ''}`, rows = [];
  await page.evaluate(() => { const g = window.__game; g.setCam?.(g.settings.camera); });
  for (const [name, mph, warm, pedal] of [['rest', 0, 40, 0], ['pull-80', 68, 38, 1], ['coast-80', 80, 38, 0], ['pull-200', 190, 60, 1], ['coast-200', 201, 38, 0], ['flat-out', 284, 60, 1]]) {
    rows.push(await page.evaluate(([name, mph, warm, pedal]) => {
      const g = window.__game, m = g.findMain('I-405 North'), p = g.phys;
      window.__pedal = pedal; g.placeCar(m, m.len * 0.12, 1, mph / 2.236936); g.apLane = 1; g.traffic.reseed(11); g.traffic.fill(g.view());
      g.stream(60); if (mph === 0) { window.__pedal = null; }
      const rn = g.renderer.render; g.renderer.render = () => {}; for (let i = 0; i < warm - 1; i++) window.tick(60); g.renderer.render = rn; window.tick(60); 
      return { name, mph: +(p.vx * 2.236936).toFixed(0), gear: p.gear, fov: +g.camera.fov.toFixed(2), pull: +(g.pullK ?? 0).toFixed(2), streaks: g.streaks.shown };
    }, [name, mph, warm, pedal]));
    await page.waitForTimeout(400);   // (the HUD and its notices settle)
    await page.screenshot({ path: `${OUT}/${tag}-${name}.png` });
  }
  console.log(`frames ${tag}: ` + rows.map((r) => JSON.stringify(r)).join('\n  '));
  const by = Object.fromEntries(rows.map((r) => [r.name, r]));
  if (reduced) check(`${tag}: no widening from the pull and no streaks`, rows.every((r) => r.pull === 0 && r.streaks === 0), JSON.stringify(rows.map((r) => [r.pull, r.streaks])));
  else check(`${tag}: a hard pull widens the view a little; the streaks build with speed`, by['pull-80'].fov > by['coast-80'].fov - 0.7 && by['pull-80'].pull > 0.5 && by.rest.streaks === 0 && by['flat-out'].streaks > by['coast-200'].streaks, JSON.stringify(rows.map((r) => [r.name, r.fov, r.pull, r.streaks])));
  await ctx.close();
}
await browser.close();
console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);
