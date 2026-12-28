// node tests/monarch-drive.mjs [dist/artifact.html]
// The OC Monarch on the Vela E in the built game (the owner's test build): never power, never into the road.
//   1. the same drives with the body on and off give the same trace to the last bit (city streets, a freeway at 230 mph);
//   2. over the real roads on those drives, the city's kerb lanes and a freeway's ramps the shell keeps air under it and its
//      lift never jumps; the eye's height is the donor's but for the bob; with reduced motion it is the donor's exactly;
//   3. Park, half down, Drive on, half up, Park: one motion, no jump; the wheels are gone and the ground sheet stays on the road.
// It draws no frames (Game's loop is held): the physics, the car's own update and the path are the game's.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const html = process.argv[2] ?? 'dist/artifact.html', args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
const page = await browser.newPage({ viewport: { width: 195, height: 422 }, isMobile: true, hasTouch: true }), errors = [];
page.setDefaultTimeout(900000); page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  localStorage.setItem('tsu.settings', JSON.stringify({ v: 6, quality: 'low', style: 'retro', adaptive: false, qualityChosen: true, owner: true, start: 'Anaheim: Harbor Blvd', density: 'light', time: 'night', weather: 'clear' }));
  localStorage.setItem('tsu.ownerCar', 'vela-e');
  localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
});
try {
  await page.goto(pathToFileURL(resolve(html)).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
  await page.getByRole('radio', { name: /Free Drive/ }).click(); await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
  const drives = await page.evaluate(async () => {
    const g = window.__game; await g.warmIdle(); g.paused = true;           // (the loop draws on, but steps nothing: the drives below are stepped by hand)
    const rnd = Math.random, out = { runs: {}, body: {}, rest: {} };
    const seed = () => { let r = 12345; Math.random = () => { r = (r * 16807) % 2147483647; return r / 2147483647; }; };
    const links = g.city.graph.links, fwy = [...g.net.paths].filter((p) => p.len > 4000 && !/Blvd|Ave|St$/.test(p.label)).sort((a, b) => (a.id > b.id ? 1 : -1));
    // the freeway stretch with the sharpest bends in its profile, by height at 8 m steps
    const bend = (p) => { let m = 0, at = 0; for (let s = 400; s < p.len - 1800; s += 24) { const k = Math.abs(p.height(s + 16) - 2 * p.height(s) + p.height(s - 16)); if (k > m) { m = k; at = s; } } return { p, m, at }; };
    const steep = fwy.map(bend).sort((a, b) => b.m - a.m)[0];
    const D = [
      { name: 'streets', path: links[880].path(), s: 20, lane: 1, v: 8, cruise: 16, t: 24 }, { name: 'kerb lane', path: links[745].path(), s: 20, lane: 1, v: 6, cruise: 9, t: 18 },
      { name: '230 mph', path: fwy[0], s: 500, lane: 1, v: 102.8, cruise: 104, t: 16 }, { name: 'the sharpest bend in a road\'s profile', path: steep.p, s: Math.max(60, steep.at - 260), lane: 0, v: 60, cruise: 60, t: 9 }];
    // what the last drive left in the car's physics, the autopilot and the controls (smoothed forces, timers) is put back
    // before each: two drives start from the same numbers
    const plain = (v) => typeof v === 'number' || typeof v === 'boolean' || ArrayBuffer.isView(v) || (v && typeof v === 'object' && (Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype) && Object.values(v).every((x) => typeof x === 'number' || typeof x === 'boolean'));
    const hold = (o) => Object.fromEntries(Object.entries(o).filter(([k, v]) => plain(v) && !['raf', 'frames'].includes(k)).map(([k, v]) => [k, structuredClone(v)]));
    const put = (o, h) => { for (const [k, v] of Object.entries(h)) if (typeof v === 'object') { if (ArrayBuffer.isView(v)) o[k].set(v); else Object.assign(o[k], v); } else { const d = Object.getOwnPropertyDescriptor(o, k); if (d?.writable) o[k] = v; } };
    let held = null;
    const run = (d, body) => {
      g.tryBody(body); if (!held) held = [g, g.phys, g.input.c].map((o) => [o, hold(o)]); for (const [o, h] of held) put(o, h);
      seed(); const car = g.car; g.traffic.reseed(7); g.placeCar(d.path, d.s, d.lane, d.v); g.stream(300); g.acc = 0; g.steps = 0; g.time = 100;
      const trace = [], H = { air: 9, lift: 0, pop: 0, gapLo: 9, gapHi: 0, eye: 0, sheet: 0, wheels: car.wheels.length }; let was = null; const P = car.root.position.constructor, e = new P();
      for (let i = 0; i < d.t * 60; i++) {
        g.fastForward(1 / 60, {}, d.cruise); g.time += 1 / 60; car.rest(false, .85, false); car.update(1 / 60, 1, g.phys, false, g.time, g.path);
        const p = g.phys; trace.push([p.s, p.d, p.vx, p.vy, p.psi, p.r, p.y, p.gear, p.rpm, g.path.id].join());
        car.root.updateMatrixWorld(true); car.eye.getWorldPosition(e); trace.eye ??= []; trace.eye.push(e.y - car.root.position.y);
        const h = car.hover; if (!h || i < 30) continue;
        H.air = Math.min(H.air, h.air); H.lift = Math.max(H.lift, h.lift); H.gapLo = Math.min(H.gapLo, h.keel - h.lift); H.gapHi = Math.max(H.gapHi, h.keel - h.lift);
        if (was !== null) H.pop = Math.max(H.pop, Math.abs(h.lift - was)); was = h.lift;
        car.shell.ground.children[0].getWorldPosition(e); H.sheet = Math.max(H.sheet, Math.abs(e.y - p.y));
      }
      return { trace, H, top: Math.max(...trace.map((x) => +x.split(',')[2])) * 2.23694 };
    };
    // Park and Drive on, each cut short
    const car = g.car, step = (parked, calm = false, n = 1) => { for (let i = 0; i < n; i++) { g.time += 1 / 60; car.rest(parked, .85, calm); car.update(1 / 60, 1, g.phys, false, g.time, g.path); } };
    g.tryBody('oc_monarch'); g.placeCar(D[0].path, 40, 1, 0); g.fastForward(.1, { brake: 1 }); step(false, false, 90);
    let y = car.hover.sink, sp = null, jump = 0, fast = 0; const ups = [];
    for (const [parked, n] of [[true, 30], [false, 40], [true, 25], [false, 12], [true, 90], [false, 110]]) { for (let i = 0; i < n; i++) { step(parked); const v = (car.hover.sink - y) * 60; if (sp !== null) jump = Math.max(jump, Math.abs(v - sp)); fast = Math.max(fast, Math.abs(v)); sp = v; y = car.hover.sink; } ups.push(+car.hover.up.toFixed(3)); }
    out.rest = { ups, jump: +jump.toFixed(4), fast: +fast.toFixed(3) };
    step(true, true, 90); out.rest.keel = +car.hover.keel.toFixed(4); step(false, true, 100); const s0 = car.hover.sink, b0 = car.hover.bob; step(false, true, 45); out.rest.still = car.hover.sink === s0 && car.hover.bob === b0 && s0 === 0;
    for (const d of D) {
      if (d.v > 40 && g.city) { g.paused = false; await g.start('free', 'I-405 North', null, { explicitStart: true }); g.paused = true; held = null; }
      run(d, ''); const c = run(d, ''), a = run(d, ''), b = run(d, 'oc_monarch'), again = a.trace.filter((x, i) => x !== c.trace[i]).length;
      // (the first is thrown away: each of the two compared follows a plain one)
      let diff = 0, eye = 0; a.trace.forEach((x, i) => { if (x !== b.trace[i]) diff++; eye = Math.max(eye, Math.abs(a.trace.eye[i] - b.trace.eye[i])); });
      out.runs[d.name] = { road: d.path.label, steps: a.trace.length, again, diff, top: +b.top.toFixed(1), eyeMm: +(eye * 1000).toFixed(1), donorWheels: a.H.wheels, ...Object.fromEntries(Object.entries(b.H).map(([k, v]) => [k, +v.toFixed(4)])) };
    }
    Math.random = rnd; g.paused = false; return out;
  });
  for (const [n, r] of Object.entries(drives.runs)) console.log(' ', n, JSON.stringify(r)); console.log('  parking', JSON.stringify(drives.rest));
  for (const [n, r] of Object.entries(drives.runs)) {
    assert.equal(r.again, 0, `${n}: the drive itself does not repeat, so nothing is proved`); assert.equal(r.diff, 0, `${n}: the body changed the drive`); assert.equal(r.wheels, 0); assert.equal(r.donorWheels, 4);
    assert.ok(r.air >= .015, `${n}: ${r.air} m of air`); assert.ok(r.pop <= .03, `${n}: the lift jumps ${r.pop} m in a frame`); assert.ok(r.eyeMm <= 5, `${n}: the eye ${r.eyeMm} mm off the donor's`); assert.ok(r.sheet <= .06, `${n}: its light ${r.sheet} m off the road`);
    assert.ok(r.gapLo >= .16 && r.gapHi <= .22, `${n}: floats at ${r.gapLo} to ${r.gapHi}`);
  }
  assert.ok(drives.runs['230 mph'].top >= 225, `only ${drives.runs['230 mph'].top} mph`);
  assert.ok(drives.rest.jump < .06 && drives.rest.fast < .5, 'a jump in the settle or the lift'); assert.equal(drives.rest.ups[4], 0); assert.equal(drives.rest.ups[5], 1); assert.ok(drives.rest.keel >= .075 && drives.rest.keel <= .095, 'its pads (0.075 m under the keel) are not on the road'); assert.ok(drives.rest.still, 'it bobs with reduced motion');
  assert.deepEqual(errors, []); console.log('PASS monarch-drive');
} finally { await browser.close(); }
