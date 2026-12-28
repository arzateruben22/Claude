// The max-heat scenarios on the bare physics (Node, no browser): bundles Physics.ts and cars.ts with esbuild and runs
// tests/max-heat-lib.mjs on a 30 km straight with no barriers, so a held 0.7 g turn can run its full 4 s. Also each
// car's top speed and 100-150 mph time in its Pursuit (race) tune.
//   node tests/max-heat-bench.mjs [--cars=rossini-gt,...] [--h=0.15] [--only=turn,low,lane,doublet,flick,keys,jitter,brake,impulse,spin,arc,bend,perf] [--grip=0.8] [--tune=free] [--mph=200,300,400] [--json=path] [--src=dir]
// --mph: these speeds for the turns, lane changes, doublets, flicks, keys, thumb noise and spins (since 2026-12-21 the two
// Unleashed cars do 400 mph in Free Drive, the race tunes 286).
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
const src = resolve(arg('src', root)), H = Number(arg('h', 0.15)), ONLY = arg('only', 'turn,low,lane,doublet,flick,keys,jitter,brake,impulse,spin,arc,bend,perf').split(',');
const TUNE = arg('tune', 'race');                                     // race (Pursuit) or free (the two Unleashed cars differ)
const MPHS = arg('mph', '') ? arg('mph', '').split(',').map(Number) : undefined;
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
  const r = maxHeatScenarios(env, { only: ONLY, mph: MPHS });
  if (ONLY.includes('perf')) {
    // flat out from 60 mph: 100-150, and the top speed (no change over 3 s)
    env.place(60, 1); let t = 0, t100 = -1, t150 = -1, last = 0, still = 0, vmax = 0;
    for (; t < 200; t += DT) {
      env.step({ steer: 0, throttle: 1, brake: 0 });
      if (t100 < 0 && p.vx >= 100 / MPH) t100 = t; if (t150 < 0 && p.vx >= 150 / MPH) t150 = t;
      vmax = Math.max(vmax, p.vx);
      if (t > 20 && Math.abs(p.vx - last) < 0.0002) { still += DT; if (still > 3) break; } else still = 0; last = p.vx;
    }
    // what is left at 175, Heat 5's floor: the acceleration there, flat out
    env.place(175, 1); for (let i = 0; i < 240; i++) env.step({ steer: 0, throttle: 1, brake: 0 });
    const v1 = p.vx; for (let i = 0; i < 120; i++) env.step({ steer: 0, throttle: 1, brake: 0 });
    r.perf = { topMph: +(vmax * MPH).toFixed(1), t100to150: t150 < 0 ? null : +(t150 - t100).toFixed(2), accelAt175: +(p.vx - v1).toFixed(2) };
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
  if (ONLY.includes('bend')) {
    // the stick against a bend (review, 2026-12-21: with the line assist fading faster than the stick's lock came in,
    // a quarter stick turned harder than a half). A bend that needs more than the assist will give (0.35 to 0.9 g),
    // both ways, the stick held from 30 % out of the bend to full into it in steps of 5 %, 3 s each: how far inside
    // its starting line the car is then. More stick into the bend must never leave the car further outside.
    r.bend = [];
    for (const [mph, R, sign] of [[150, 500, 1], [150, 716, 1], [150, 716, -1], [150, 1500, 1], [200, 1250, 1], [200, 1250, -1], [120, 400, 1]]) {
      const arc = makeArc(M.Path, R, sign, 6000), v0 = mph / MPH, rows = []; let slip = 0;
      for (let k = -6; k <= 20; k++) {
        const s = k / 20; let sv = 0;
        p.placeAt(arc, 300, arc.laneCenter(1), v0); p.gear = 6; p.rpm = ((p.vx / M.SPEC.wheelR) * 30 / Math.PI) * p.ratio * M.SPEC.final;
        const d0 = p.d;
        for (let i = 0; i < 360; i++) { slip = Math.max(slip, Math.abs(Math.atan2(p.vy, Math.max(1, p.vx))) * 57.2958); sv = sv < s ? Math.min(s, sv + 8 * DT) : Math.max(s, sv - 8 * DT); c.steer = -sign * sv; c.throttle = Math.min(1, Math.max(0, 0.5 + 0.25 * (v0 - p.vx))); c.brake = 0; p.step(DT, c, arc, net); }
        rows.push({ s, d: p.d - d0 });
      }
      const k = Math.sign(rows[rows.length - 1].d - rows[0].d) || 1;      // which way d grows toward the inside of this bend
      let worst = 0, at = null;
      for (let i = 1; i < rows.length; i++) { const back = k * (rows[i - 1].d - rows[i].d); if (back > worst) { worst = back; at = rows[i].s; } }
      const ins = (s) => +(k * rows.find((x) => x.s === s).d).toFixed(2);
      r.bend.push({ mph, R: R * sign, needsG: +((v0 * v0) / R / 9.81).toFixed(2), in0: ins(0), in25: ins(0.25), in40: ins(0.4), in50: ins(0.5), in60: ins(0.6), in70: ins(0.7), in100: ins(1), worstStepBack: +worst.toFixed(3), atStick: at, slipMax: +slip.toFixed(1) });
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

// --check: the bounds this work is held to (Arcade; looser where noted for Sport, whose assist is about half; a dry
// road, the whole scenario set). Exits 1 on a miss. The build of c94556daa fails 100+ of them.
if (process.argv.includes('--check')) {
  const fails = []; let n = 0;
  const ok = (cond, msg) => { n++; if (!cond) fails.push(msg); };
  for (const [id, r] of Object.entries(res)) {
    for (const t of r.turn ?? []) if (t.frac === 1) { ok(t.g >= (H > 0.3 ? 0.85 : 0.9) && t.g <= 1.6, `${id}: full stick at ${t.mph} mph is ${t.g} g, not 0.9 to 1.6`); ok(t.slipMax <= 6, `${id}: ${t.slipMax} deg of body slip in a held turn at ${t.mph} mph`); }
    // Owner, 2026-12-20, after driving v82: the assist felt like auto-driving and ate the stick. LINE.g 0.45 -> 0.15,
    // LINE.road 0.3 -> 0, and it yields to the stick by 12 %. The bounds below follow: hands off, the car must now run
    // WIDE of a bend (it no longer follows the road), and taps and flicks settle more slowly than under the strong assist.
    for (const f of r.flick ?? []) { ok(f.tReach >= 1.2 && f.tReach <= 2.4, `${id}: one push at ${f.mph} mph reaches the next lane in ${f.tReach} s`); ok(Math.abs(f.driftAt3s) <= 0.15, `${id}: still drifting ${f.driftAt3s} m/s 3 s after one push at ${f.mph} mph`); ok(f.at5s >= 3 && f.at5s <= 4.2, `${id}: one push at ${f.mph} mph ends ${f.at5s} m over, not one lane`); }
    for (const k of r.keys ?? []) ok(Math.abs(k.driftLeft) <= 0.1, `${id}: a ${k.held} s key press at ${k.mph} mph leaves ${k.driftLeft} m/s of drift`);
    for (const x of r.jitter ?? []) ok(x.wandered <= (H > 0.3 ? 1.5 : 1), `${id}: a noisy thumb wanders ${x.wandered} m at ${x.mph} mph`);
    for (const b of r.brake ?? []) { if (b.steer === 0) ok(b.yawMax <= 0.2 && Math.abs(b.lateral) <= 0.1, `${id}: braking from ${b.mph} mph yaws ${b.yawMax} deg, ${b.lateral} m sideways`); ok(b.slipMaxOver80 <= (H > 0.3 ? 10 : 6), `${id}: ${b.slipMaxOver80} deg of slip above 80 mph braking from ${b.mph} with the stick at ${b.steer}`); }
    for (const x of r.impulse?.handsOff ?? []) { ok(Math.abs(x.headingEnd) <= 0.3 && !x.wall, `${id}: after a ${x.dv} m/s tap the car is still ${x.headingEnd} deg off the road 5 s on`); ok(Math.abs(x.driftedIn5s) <= (H > 0.3 ? 22 : x.dv >= 4 ? 14 : 5), `${id}: a ${x.dv} m/s tap, hands off, leaves the car ${x.driftedIn5s} m off its line`); }
    for (const x of r.impulse?.bot ?? []) ok(!x.wall && x.backInLane >= 0 && x.backInLane <= (H > 0.3 ? 4.5 : 3.5) && x.slipMax <= 6, `${id}: after a ${x.dv} m/s tap the bot is back in lane in ${x.backInLane} s (slip ${x.slipMax} deg)`);
    for (const l of r.lane ?? []) { ok(l.tReach >= 1.2 && l.tReach <= (H > 0.3 ? 1.9 : 1.7) && l.tSettled > 0 && l.tSettled <= (H > 0.3 ? 5.5 : 4.5), `${id}: the bot's lane change at ${l.mph} mph reaches in ${l.tReach} s, settles in ${l.tSettled} s`); ok(l.overshoot <= (H > 0.3 ? 1.2 : 1.0) && l.stickReversals <= 1 && l.slipMax <= 4 && !l.wall, `${id}: the bot's lane change at ${l.mph} mph overshoots ${l.overshoot} m, ${l.stickReversals} stick reversals, ${l.slipMax} deg of slip`); }
    for (const d of r.doublet ?? []) ok(Math.abs(d.headingLeft) <= 0.2 && Math.abs(d.yawLeft) <= 0.2 && d.moved >= 1.5 && d.moved <= 4 && d.slipMax <= 4 && !d.wall, `${id}: a left-right doublet at ${d.mph} mph moves ${d.moved} m and leaves ${d.headingLeft} deg, ${d.yawLeft} deg/s`);
    for (const b of r.bend ?? []) ok(b.worstStepBack <= 0.02 && b.slipMax <= (H > 0.3 ? 10 : 6), `${id}: on a ${b.R} m bend at ${b.mph} mph more stick leaves the car ${b.worstStepBack} m further outside (at stick ${b.atStick}); most slip ${b.slipMax} deg`);
    for (const s of r.spin ?? []) ok(Math.max(s.held, s.lift, s.brake, s.slalom05, s.slalom1, s.flick) <= (H > 0.3 ? 10 : 6), `${id}: a stick input at ${s.mph} mph reaches ${Math.max(s.held, s.lift, s.brake, s.slalom05, s.slalom1, s.flick)} deg of slip`);
    if (r.perf) ok(r.perf.topMph >= 195 && r.perf.accelAt175 >= 1, `${id}: top ${r.perf.topMph} mph, ${r.perf.accelAt175} m/s2 left at 175: cannot hold Heat 5's floor with margin`);
    // hands off on a bend: a 2 km radius (0.23 g at 150 mph) is inside what the assist follows, so the car keeps its lane
    // in Arcade (Sport has about half the assist and drifts 4 m); 900 m (0.51 g) is past LINE.road on purpose, the car
    // gives it about 0.3 g and the rest is the driver's: bounded here so the cap cannot move unnoticed
    for (const a of r.arc ?? []) { if (Math.abs(a.R) >= 2000) ok(Math.abs(a.at5s) >= 6 && Math.abs(a.at5s) <= 18, `${id}: hands off on a ${a.R} m bend the car is ${a.at5s} m off its lane in 5 s`); else ok(Math.abs(a.at5s) >= 30 && Math.abs(a.at5s) <= 60, `${id}: hands off on a ${a.R} m bend the car is ${a.at5s} m off its lane in 5 s (the assist's cap moved)`); }
  }
  console.log(`\n${n - fails.length}/${n} checks passed${fails.length ? '. Failed:\n  ' + fails.join('\n  ') : ''}`);
  if (fails.length) process.exit(1);
}
