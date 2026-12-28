// Changing lanes in a freeway bend at very high speed in Pursuit (owner, 2026-12-23: "the steering sometimes gets hard to sway when on
// pursuit mode super fast"). Every car, four bends, a thumb at 60 % and at full: one lane toward the inside, the thumb's own curve and ease as
// src/game/input.ts has them. Before, 60 % took 2 to 5 s or never got there. And with the thumb off the help is nothing at all. Node only, about 2 s.
//   node tests/pursuit-sway.mjs
import { build } from 'esbuild'; import path from 'node:path'; import { tmpdir } from 'node:os'; import { mkdtempSync, rmSync } from 'node:fs'; import { fileURLToPath, pathToFileURL } from 'node:url'; import * as lib from './dynamics-lib.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), dir = mkdtempSync(path.join(tmpdir(), 'sway-')), out = path.join(dir, 'b.mjs');
await build({ stdin: { contents: "export * from './src/game/vehicle/Physics';export { applyCar, CARS } from './src/game/cars';export { Path } from './src/game/world/Path';export { planted } from './src/game/pursuit/drive';export { CHASE } from './src/game/pursuit/table';", resolveDir: ROOT, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' });
const M = await import(pathToFileURL(out)), hz = 120, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
rmSync(dir, { recursive: true });
let bad = 0; const say = (ok, n, t) => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', n, t); };
const go = (car, mph, R, x, on, secs = 6, off = false) => {
  const road = lib.makeArc(M.Path, R, 1, 6000), p = lib.setup(M, car, 0.15), g = p.grip, c = lib.ctl(); p.placeAt(road, 300, road.laneCenter(1), mph / lib.MPH);
  let at = null, slip = 0;
  for (let i = 0; i < hz * (3 + secs); i++) {
    const t = i / hz; p.grip = on ? g * M.planted(p.vx) : g; p.bend = on && (x || (t >= 3 && !off)) ? M.CHASE.planted.bend : 0; c.throttle = p.vx < mph / lib.MPH ? 1 : 0.3;
    if (t < 3) c.steer = Math.max(-1, Math.min(1, lib.pursuit(M, p, road, 1)));
    else { at ??= p.d; const a = -x * (1 - 0.32 * sm(10, 50, p.vx) * (1 - x * x)); c.steer += Math.max(-8 / hz, Math.min(8 / hz, a - c.steer)); }
    p.step(1 / hz, c, road, lib.net); slip = Math.max(slip, lib.bodySlip(p));
    if (at !== null && x && Math.abs(p.d - at) >= 3.6) return { t: t - 3, slip, d: p.d };
  }
  return { t: Infinity, slip, d: p.d };
};
for (const car of M.CARS) {
  let half = 0, full = 0, slip = 0, was = 0;
  for (const [mph, R] of [[130, 900], [160, 900], [160, 700], [190, 1200]]) { const a = go(car, mph, R, 0.6, true), b = go(car, mph, R, 1, true); half = Math.max(half, a.t); full = Math.max(full, b.t); slip = Math.max(slip, a.slip, b.slip); was = Math.max(was, go(car, mph, R, 0.6, false).t); }
  say(half <= 2.1 && full <= 1.25 && slip <= 5, `${car.id}: a lane in the worst bend`, `60 % thumb ${half.toFixed(2)} s (was ${was === Infinity ? 'never' : was.toFixed(2) + ' s'}), full ${full.toFixed(2)} s, most slide ${slip.toFixed(1)} deg`);
}
// (a few mm: the test driver's own last touch as it eases off)
{ const car = M.CARS[0], k = Math.abs(go(car, 150, 1500, 0, true, 1).d - go(car, 150, 1500, 0, true, 1, true).d); say(k < 0.02, 'thumb off: it does not steer for you', `${k.toFixed(4)} m of difference after a second`); }
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
