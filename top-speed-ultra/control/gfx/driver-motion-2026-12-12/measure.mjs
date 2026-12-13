// Run with a frozen build. Compare the JSON for two builds at the same daytime
// I-405 North cockpit position. No network, live traffic or rendering loop.
// node control/gfx/driver-motion-2026-12-12/measure.mjs path/to/top-speed-ultra.html
import { open, close } from '../freeway-pass4/scripts/lib.mjs';
import { basename, dirname, join, resolve } from 'node:path';
import { capture } from './cockpit.mjs';

try {
  const { page, errors } = await open({ game: resolve(process.argv[2]), dpr: 1, settings: { style: 'standard', time: 'day', fov: 10 } });
  const report = await page.evaluate(() => {
    const g = window.__game;
    g.hold(true); g.attract = g.paused = false;
    g.placeCar(g.findMain('I-405 North'), 1000, 1, 0);
    g.cam = 'cockpit'; g.camBlend = 1;
    const p = g.phys, a = g.input, car = g.car;
    const result = {};
    for (const speed of [5, 30, 60, 90]) {
      const step = (x, n) => {
        a.touch.active = true; a.touch.steer = x;
        for (let i = 0; i < n; i++) a.update(1 / 60, speed);
        return a.c.steer;
      };
      step(0, 60);
      const nudge = step(0.1, 10), half = step(0.5, 10), lock = step(1, 12);
      let release = 0;
      while (Math.abs(a.c.steer) > 1e-8 && release < 60) { step(0, 1); release++; }
      p.vx = speed;
      for (let i = 0; i < 120; i++) g.updateCamera(1 / 60);
      result['speed' + speed] = { nudge, half, lock, releaseMs: release * 1000 / 60, fov: g.camera.fov };
    }
    // A fixed 8 m/s² braking and cornering load. Measure the time to 90% of
    // the requested pitch and roll, and the peak before it settles.
    const s = car.sus;
    for (const hz of [30, 60, 120]) {
      Object.assign(s, { p: 0, pv: 0, r: 0, rv: 0, h: 0, hv: 0 });
      car.lastJoint = Math.floor(p.s / 15);
      p.ax = -8; p.ay = 8; p.vx = 30;
      let pt = 0, rt = 0, peakP = 0, peakR = 0;
      for (let i = 1; i <= hz; i++) {
        car.update(1 / hz, 1, p, true, i / hz);
        if (!pt && -s.p >= 0.9 * 0.0336) pt = i / hz;
        if (!rt && -s.r >= 0.9 * 0.0272) rt = i / hz;
        peakP = Math.max(peakP, -s.p); peakR = Math.max(peakR, -s.r);
      }
      result['spring' + hz] = { pitch90: pt, roll90: rt, peakPitch: peakP, peakRoll: peakR };
    }
    // Freeze the body pose, then isolate impact movement and the optional
    // Ultra shake separately. Seed the old build's per-frame random jitter.
    p.vx = p.ax = p.ay = 0; g.head.x = g.head.z = 0; g.dip.t = 1; g.shake = 0; g.time = 1;
    g.updateCamera(1 / 60);
    const q = g.camera.position.clone();
    const stats = (points) => {
      const jumps = points.map((v, i) => v.distanceTo(points[i - 1] ?? q) * 1000);
      return {
        maxStepMm: Math.max(...jumps), rmsStepMm: Math.sqrt(jumps.reduce((t, v) => t + v * v, 0) / jumps.length),
        peakMm: Math.max(...points.map((v) => v.distanceTo(q) * 1000)), lastMm: points.at(-1).distanceTo(q) * 1000,
      };
    };
    const random = Math.random;
    let seed = 0x5e7;
    Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (const amplitude of [1, 0.4]) for (const hz of [30, 60, 120]) {
      g.time = 1; g.shake = amplitude;
      const pts = [];
      for (let i = 1; i <= hz * 0.5; i++) { g.time += 1 / hz; g.updateCamera(1 / hz); pts.push(g.camera.position.clone()); }
      result[(amplitude === 1 ? 'impact' : 'scrape') + hz] = stats(pts);
    }
    Math.random = random;
    g.settings.ultra = true; g.profile.p.xp = 3200; g.settings.ultraShake = true; p.vx = 90;
    for (const hz of [30, 60, 120]) {
      const pts = [];
      for (let i = 1; i <= hz; i++) { g.time = i / hz; g.updateCamera(1 / hz); pts.push(g.camera.position.clone()); }
      result['shake' + hz] = stats(pts);
    }
    if (!g.ultraOn() || !result.shake60.maxStepMm) throw Error('Ultra road vibration not active');
    return result;
  });
  const out = process.argv[3] ?? join('tests', 'out', 'driver-motion', basename(dirname(resolve(process.argv[2]))));
  await capture(page, out);
  console.log(JSON.stringify({ report, errors }, null, 2));
  if (errors.length) process.exitCode = 1;
} finally { await close(); }
