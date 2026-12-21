// The max-heat scenarios on the bare physics (Node, no browser): bundles Physics.ts and cars.ts with esbuild and runs
// tests/max-heat-lib.mjs on a 30 km straight with no barriers, so a held 0.7 g turn can run its full 4 s. Also each
// car's top speed and 100-150 mph time in its Pursuit (race) tune.
//   node tests/max-heat-bench.mjs [--cars=rossini-gt,...] [--h=0.15] [--only=turn,low,lane,doublet,flick,keys,jitter,brake,impulse,spin,arc,perf] [--grip=0.8] [--tune=free] [--json=path] [--src=dir]
// --src: another checkout's top-speed-ultra (a START worktree), for the before column.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { maxHeatScenarios } from './max-heat-lib.mjs';
import { makeStraight, makeArc, net } from './dynamics-lib.mjs';

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '..'), out = join(here, 'out');
mkdirSync(out, { recursive: true });
const arg = (k, d) => { const a = process.argv.find((a) => a.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const src = resolve(arg('src', root)), H = Number(arg('h', 0.15)), ONLY = arg('only', 'turn,low,lane,doublet,flick,keys,jitter,brake,impulse,spin,arc,perf').split(',');
const TUNE = arg('tune', 'race');                                     // race (Pursuit) or free (the two Unleashed cars differ)
const GRIP = Number(arg('grip', 1));                                  // the road: 0.8 is the rain
const tag = src === root ? 'cur' : 'src';
const entry = join(out, `max-heat.${tag}.entry.mjs`), file = join(out, `max-heat.${tag}.bundle.mjs`);
writeFileSync(entry, `export * from '${src}/src/game/vehicle/Physics.ts';\nexport { CARS, applyCar, tuneFor } from '${src}/src/game/cars.ts';\nexport { Path } from '${src}/src/game/world/Path.ts';\n`);
execFileSync(join(root, 'node_modules', '.bin', 'esbuild'), [entry, '--bundle', '--format=esm', '--platform=node', '--log-level=warning', `--outfile=${file}`], { stdio: 'inherit' });
const M = await import(pathToFileURL(file).href + `?t=${Date.now()}`);
const MPH = 2.236936, DT = 1 / 120;
const road = makeStraight(M.Path, 30);
const ids = arg('cars', M.CARS.map((c) => c.id).join(',')).split(',');
const res = {};
for (const id of ids) {
  const car = M.tuneFor(M.CARS.find((c) => c.id === id), TUNE === 'free' ? 'free' : 'survival');   // the Pursuit (race) tune, or Free Drive's
  const grip = M.applyCar(car);
  const p = new M.CarPhysics(); p.handling = H; p.grip = grip * GRIP; p.auto = true;
  const c = { throttle: 0, brake: 0, steer: 0, handbrake: false, lookBack: false, lookYaw: 0, lookPitch: 0, analog: true, thrust: 0 };
  const env = {
    p, walls: false, wall: () => false, laneCenter: (i) => road.laneCenter(i),
    place: (mph, lane) => { p.placeAt(road, 2000, road.laneCenter(lane), mph / MPH); const top = M.SPEC.gears.length; for (let g = 1; g <= top; g++) { p.gear = g; if (((p.vx / M.SPEC.wheelR) * 30 / Math.PI) * M.SPEC.gears[g - 1] * M.SPEC.final < 7200) break; } p.rpm = ((p.vx / M.SPEC.wheelR) * 30 / Math.PI) * p.ratio * M.SPEC.final; },
    step: (k) => { c.steer = k.steer; c.throttle = k.throttle; c.brake = k.brake; p.step(DT, c, road, net); },
  };
  const r = maxHeatScenarios(env, { only: ONLY });
  if (ONLY.includes('perf')) {
    // flat out from 60 mph: 100-150, and the top speed (no change over 3 s)
    env.place(60, 1); let t = 0, t100 = -1, t150 = -1, last = 0, still = 0, vmax = 0;
    for (; t < 200; t += DT) {
      env.step({ steer: 0, throttle: 1, brake: 0 });
      if (t100 < 0 && p.vx >= 100 / MPH) t100 = t; if (t150 < 0 && p.vx >= 150 / MPH) t150 = t;
      vmax = Math.max(vmax, p.vx);
      if (t > 20 && Math.abs(p.vx - last) < 0.0002) { still += DT; if (still > 3) break; } else still = 0; last = p.vx;
    }
    // what is left at 150: the acceleration there, flat out
    env.place(150, 1); for (let i = 0; i < 240; i++) env.step({ steer: 0, throttle: 1, brake: 0 });
    const v1 = p.vx; for (let i = 0; i < 120; i++) env.step({ steer: 0, throttle: 1, brake: 0 });
    r.perf = { topMph: +(vmax * MPH).toFixed(1), t100to150: t150 < 0 ? null : +(t150 - t100).toFixed(2), accelAt150: +(p.vx - v1).toFixed(2) };
  }
  if (ONLY.includes('arc')) {
    // hands off on a bend at 150 mph for 5 s: how far the car left its lane (a 2 km radius is 0.23 g there, 900 m 0.51 g)
    r.arc = [];
    for (const R of [2000, 900]) for (const sign of [1, -1]) {
      const arc = makeArc(M.Path, R, sign, 3000);
      p.placeAt(arc, 300, arc.laneCenter(1), 150 / MPH); p.gear = 6;
      const d0 = p.d; let dmax = 0;
      for (let i = 0; i < 600; i++) { c.steer = 0; c.throttle = Math.min(1, Math.max(0, 0.5 + 0.25 * (150 / MPH - p.vx))); c.brake = 0; p.step(DT, c, arc, net); dmax = Math.max(dmax, Math.abs(p.d - d0)); }
      r.arc.push({ R: R * sign, leftLaneBy: +dmax.toFixed(2), at5s: +(p.d - d0).toFixed(2), ay: +(p.ay / 9.81).toFixed(2) });
    }
  }
  res[id] = r;
}
const j = arg('json', ''); if (j) writeFileSync(j, JSON.stringify(res, null, 1));
const row = (o) => Object.entries(o).filter(([, v]) => v !== null && typeof v !== 'object').map(([k, v]) => `${k} ${v}`).join('  ');
for (const [id, r] of Object.entries(res)) {
  console.log(`\n== ${id} (${TUNE === 'free' ? 'Free Drive tune' : 'race tune'}, handling ${H}${GRIP !== 1 ? ', road grip ' + GRIP : ''})`);
  for (const [k, v] of Object.entries(r)) {
    if (Array.isArray(v)) for (const x of v) console.log(`${k}: ${row(x)}`);
    else if (k === 'impulse') { for (const x of v.handsOff) console.log(`impulse hands-off: ${row(x)}`); for (const x of v.bot) console.log(`impulse bot: ${row(x)}`); }
    else if (k === 'low') { console.log(`low turn40: ${row(v.turn40)}`); console.log(`low turn70: ${row(v.turn70)}`); console.log(`low corner: ${row(v.corner)}`); }
    else console.log(`${k}: ${row(v)}`);
  }
}
