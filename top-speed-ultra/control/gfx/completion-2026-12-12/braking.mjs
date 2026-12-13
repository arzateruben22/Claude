// After node tests/dynamics.mjs, run against the saved dynamics.bundle.mjs
// of each build. Reuse that build's car specs, tuning and tyre model.
import * as rig from '../../../tests/dynamics-lib.mjs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const m = await import(pathToFileURL(resolve(process.argv[2])));
const road = rig.makeStraight(m.Path, 30);
const rows = [];
for (const h of [0.15, 0.35, 0.5, 0.9, 1]) for (const speed of [18, 30, 40, 60]) {
  for (const steer of [0.4, 0.8, 1]) for (const car of m.CARS) {
    const p = rig.setup(m, car, h), input = rig.ctl();
    p.placeAt(road, 1000, 0, speed);
    input.steer = -steer;
    let yaw = 0, slip = 0, start = 0;
    for (let i = 0; i < 180; i++) {
      if (i === 60) { input.brake = 1; start = p.vx; }
      p.step(1 / 120, input, road, rig.net);
      if (i < 60) continue;
      slip = Math.max(Math.abs(p.drift.angle), slip);
      yaw += p.r / 120;
    }
    rows.push({ id: car.id, h, speed, steer, slip, yaw, shed: start - p.vx });
  }
}
function summary(samples) {
  const mean = key => samples.reduce((n, r) => n + r[key], 0) / samples.length;
  const values = { cases: samples.length, maxSlipDeg: Math.max(...samples.map(r => r.slip)),
    meanSlipDeg: mean('slip'), meanYawRad: mean('yaw'), meanShedMps: mean('shed') };
  if (!values.cases || !Object.values(values).every(Number.isFinite)) throw Error('Bad measurement');
  return values;
}
console.log(JSON.stringify({
  grid: summary(rows),
  corner: summary(rows.filter(r => r.h === 0.35 && r.speed === 40 && r.steer === 0.8)),
  sim: summary(rows.filter(r => r.h === 1)),
}, null, 2));
