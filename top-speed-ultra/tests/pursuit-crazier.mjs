// Pursuit, crazier with every heat: every rule of owner-refs/briefs/pursuit-crazier-2026-12-21.md, one by one, in Node
// (no browser): the heat bar, holding Heat 5 and cooling, the far left's clock, spikes and the way back, nitro and
// chaining, the waves (always a lane open, a breath after), the searchlight, the jets, the radio line, Founders' Road's
// 4:00. The rules themselves (src/game/pursuit/*.ts) and the real game around them (tests/max-heat-sim.mjs).
//   node tests/pursuit-crazier.mjs [--only=<words of a check's name>] [--nobuild]
// The 200-run proofs with the three drivers are tests/max-heat-runs.mjs.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DT, MPH, bundle, load, makeGame, startRun, startStreet, step } from './max-heat-sim.mjs';
import { Bot } from './max-heat-bots.mjs';
import { playStreet } from './max-heat-street.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const only = (process.argv.find((a) => a.startsWith('--only=')) ?? '').slice(7).toLowerCase();
if (!process.argv.includes('--nobuild')) await bundle();
const M = await load(), C = M.CHASE, g = await makeGame(M);
let pass = 0, fail = 0;
const check = async (name, fn) => {
  if (only && !name.toLowerCase().includes(only)) return;
  try { const note = await fn(); pass++; console.log(`  PASS  ${name}${note ? `: ${note}` : ''}`); }
  catch (e) { fail++; console.log(`  FAIL  ${name}: ${e.message}`); }
};
const expect = (c, msg) => { if (!c) throw new Error(msg); };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const f1 = (x) => x.toFixed(1), f2 = (x) => x.toFixed(2);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const src = (f) => readFileSync(join(root, f), 'utf8');

// ---------------------------------------------------------------------------------------------- driving in the game
// a run with nothing on the road but what the check puts there: no traffic, the tail held off, no minimum speed
const NONE = { perKmLane: 0, bold: 0, speed: 1 };
function quietRun({ seed = 5, heat = 1, v = 40, lane = 2, density = NONE, at = 0.12, rules = {}, floor = false, start = 'I-405 North' } = {}) {
  startRun(M, g, { seed, heat, v, lane, density, at, start });
  g.floorRule = floor;
  const X = g.chase; for (const k of Object.keys(X.rules)) X.rules[k] = rules[k] ?? false;
  X.opened = true;                                                 // (the run's first line on the radio has its own check)
  return X;
}
// a plain driver: holds the offset `d` (m across the road) and the speed `v` (m/s); the steering law of the bots
function driver() {
  let i = 0, stick = 0, rWant = 0, n = 0;
  return (d, v, { gas = null, brake = 0 } = {}) => {
    const p = g.phys, path = g.path, c = g.input.c, sp = Math.max(10, p.vx);
    if (n++ % 4 === 0) {
      const s1 = Math.min(path.len, p.s + sp * 0.1), s2 = Math.min(path.len, p.s + sp * 0.35);
      let dh = path.heading(s2) - path.heading(s1); dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      const kappa = s2 > s1 + 1 ? dh / (s2 - s1) : 0; let rel = p.psi - p.roadH; rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      rWant = sp * kappa + 4 * (clamp(1.35 * (p.d - d), -5, 5) / sp - rel);
    }
    const er = rWant - p.r; i = clamp(i + 20 * er * DT, -0.5, 0.5);
    const u = clamp(7 * er + i, -1, 1); stick += clamp(u - stick, -8 * DT, 8 * DT);
    c.steer = -stick; c.brake = brake; c.handbrake = false;
    c.throttle = brake ? 0 : gas ?? (p.vx < v ? 1 : p.vx < v + 1 ? 0.4 : 0);
  };
}
// `secs` of the game with the plain driver; `each` is called after every step (return true to stop)
function run(secs, d, v, each, opts) {
  const drive = driver(), X = g.chase;
  for (let n = Math.round(secs / DT); n > 0 && !g.over; n--) {
    X.squad.spawnT = Math.max(X.squad.spawnT, 9);                 // (nobody joins the tail unless the check lets them)
    drive(typeof d === 'function' ? d() : d, typeof v === 'function' ? v() : v, opts); step(g);
    if (each && each()) break;
  }
}
const events = (X) => { const ev = [], base = X.on; X.on = (e, info) => { base(e, info); ev.push({ t: X.t, e, info }); }; return ev; };
const laneD = (L) => g.path.laneCenter(L);
// a lane for the plain driver to be in with cars about: its own while that is open for 4 s, or the one beside it with the most road
function openLane() {
  let L = g.path.laneOf(g.phys.d), n = 0;
  const room = (k) => { let most = 400; for (const o of g.traffic.cars) if (o.path === g.path && (Math.abs(o.d - laneD(k)) < 2.4 || (o.t >= 0 && o.to === k))) { const ds = o.s - g.phys.s; if (ds > -(k === L ? 0 : 14) && ds < most) most = ds < 11 ? 0 : ds; } return most; };
  return () => {
    if (n++ % 12 === 0 && Math.abs(g.phys.d - laneD(L)) < 1) { const now = room(L); if (now < g.phys.vx * 4) { let best = now + 15, k = L; for (const j of [L - 1, L + 1]) if (j >= 0 && j < g.path.lanes && room(j) > best) { best = room(j); k = j; } L = k; } }
    return laneD(L);
  };
}
// a pure view of a car on a road, for the rules that read one
const view = (path, s, d, v, o = {}) => ({ path, s, d, v, vd: 0, rel: 0, len: 4.6, wid: 1.98, x: 0, z: 0, y: 0, psi: 0, wx: 0, wz: 0, altitude: 0, ...o });

console.log('Pursuit, crazier: the rules');

// ================================================================================================ the table
await check('the table holds the brief\'s numbers; the floors are 75, 100, 125, 150, 175 mph (the owner, 2026-12-25: 25 more than before)', () => {
  expect(M.FLOOR_MPH.join() === '0,75,100,125,150,175', `floors ${M.FLOOR_MPH}`);
  const S = C.spikes, N = C.nitro, J = C.jets, H = C.hold, W = C.waves, R = C.radio;
  expect(S.sit === 6 && S.sum === 10 && S.of === 20, `the far left's clock ${S.sit}/${S.sum}/${S.of}`);
  expect(S.ahead[0] === 200 && S.ahead[1] === 280 && S.flat === 4 && near(S.top, 0.6, 0.05), `spikes ${S.ahead} m, ${S.flat} s, top ${S.top}`);
  expect(S.shoulderFrom === 4, `the shoulder from Heat ${S.shoulderFrom}`);
  expect(N.burn === 3 && N.mph === 60 && N.every[0] === 12 && N.every[1] === 16, `nitro ${N.burn} s, +${N.mph} mph, every ${N.every}`);
  expect(J.every[0] === 35 && J.every[1] === 50 && J.warn === 3, `jets every ${J.every}, ${J.warn} s ahead`);
  expect(H.follow === 60 && H.cool === 12 && H.warn > 0 && H.warn < H.cool, `holding: ${H.follow} m, ${H.cool} s, warning at ${H.warn}`);
  expect(W.breath[0] === 4 && W.breath[1] === 6, `breath ${W.breath}`);
  expect(R.show <= 2 && R.gap >= 8, `radio ${R.show} s, one in ${R.gap} s`);
  expect(C.bar.slow === 90 && C.bar.back === 12 && C.bar.arrive === 3, `the bar: ${C.bar.slow} s at the slowest, units within ${C.bar.arrive} s`);
  return `spikes ${S.sit} s (or ${S.sum} of ${S.of}), ${S.ahead.join('-')} m ahead, ${S.flat} s at ${S.top * 100}% · nitro ${N.burn} s +${N.mph} mph every ${N.every.join('-')} s · jets every ${J.every.join('-')} s, called ${J.warn} s ahead · cools after ${H.cool} s`;
});

// ================================================================================================ 1. the heat bar
const climb = (over, feats = () => {}, near = 30) => {
  const b = new M.HeatBar(); b.reset(1); const at = [0, 0, 0, 0, 0, 0];
  for (let t = 0; t < 200 && b.heat < 5; t += DT) { feats(b, t); if (b.tick(DT, t + DT, over, near) > 0) at[b.heat] = t + DT; }
  return { b, at };
};
await check('heat bar: time alone takes it to Heat 5 in 90 s, never slower, however slowly you drive', () => {
  const stopped = climb(-22), under = climb(-0.1);
  expect(near(stopped.at[5], C.bar.slow, 0.1) && near(under.at[5], C.bar.slow, 0.1), `Heat 5 at ${f1(stopped.at[5])} s standing, ${f1(under.at[5])} s just under the floor`);
  const steps = stopped.at.slice(2).map((t, i) => t - (stopped.at[i + 1] || 0));
  expect(steps.every((s) => near(s, C.bar.slow / 4, 0.1)), `each heat ${steps.map(f1)} s`);
  return `Heat 2/3/4/5 at ${stopped.at.slice(2).map(f1).join(' / ')} s`;
});
await check('heat bar: over the floor it fills faster, and faster again the further over (to 30 mph over)', () => {
  const at0 = climb(0).at[5], at15 = climb(15 / MPH).at[5], at30 = climb(30 / MPH).at[5], at60 = climb(60 / MPH).at[5];
  expect(at0 < C.bar.slow - 5 && at15 < at0 - 2 && at30 < at15 - 2 && near(at60, at30, 0.05), `${f1(at0)} / ${f1(at15)} / ${f1(at30)} / ${f1(at60)} s`);
  return `Heat 5 at ${f1(at0)} s at the floor, ${f1(at15)} s at 15 mph over, ${f1(at30)} s at 30 mph over (no more past it: ${f1(at60)} s)`;
});
await check('heat bar: clean and fast (30 mph over, a pass every 2 s, a near miss every 6 s, a nitro every 14 s) is at Heat 5 in 48 to 60 s', () => {
  let n = 0;
  const r = climb(30 / MPH, (b, t) => { const k = Math.floor(t / DT + 0.5); if (k % 240 === 120) b.feat('pass'); if (k % 720 === 360) b.feat('near'); if (k % 1680 === 1000) { b.feat('nitro'); n++; } });
  expect(r.at[5] >= 48 && r.at[5] <= 60, `Heat 5 at ${f1(r.at[5])} s`);
  return `Heat 2/3/4/5 at ${r.at.slice(2).map(f1).join(' / ')} s (${n} nitro)`;
});
// (the owner, 2026-12-25: "make each heat level like 20% longer to reach until you get to the next") against the bar as it was
await check('heat bar: every heat takes 1.2 times as long as before, for a slow driver, one at the floor, one 15 mph over it, a good one and the best there can be', () => {
  const B = C.bar, WAS = { slow: 75, over: 0.0115, overMore: 0.012, pass: 0.015, near: 0.045, thread: 0.08, nitro: 0.1, chain: 0.16, minHeat: 7.5 }, now = { ...B };
  // (a good driver's passes, near misses, gaps and nitros come when they come: the mean of 140 drives whose feats start 0.1 s apart, so one that falls just before or after a heat's end does not decide it)
  const good = (from) => (b, t) => { const k = Math.floor((t + from) / DT + 0.5); if (k % 240 === 120) b.feat('pass'); if (k % 720 === 360) b.feat('near'); if (k % 1440 === 1000) b.feat('thread'); if (k % 1680 === 1000) b.feat('nitro'); };
  const many = (over) => { const at = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < 140; i++) climb(over, good(i * 0.1)).at.forEach((t, h) => { at[h] += t / 140; }); return { at }; };
  const DRIVERS = [['stopped', -22], ['at the floor', 0], ['15 mph over', 15 / MPH], ['good', 30 / MPH, 'many'], ['the best', 40 / MPH, (b) => b.feat('chain')]];
  const go = () => DRIVERS.map(([, over, feats]) => (feats === 'many' ? many(over) : climb(over, feats)).at), after = go(); Object.assign(B, WAS); let before; try { before = go(); } finally { Object.assign(B, now); }
  const out = DRIVERS.map(([name], i) => { const step = (at, h) => at[h] - (h > 2 ? at[h - 1] : 0), x = [2, 3, 4, 5].map((h) => step(after[i], h) / step(before[i], h)); expect(x.every((q) => near(q, 1.2, 0.06)) && near(after[i][5] / before[i][5], 1.2, 0.02), `${name}: each heat x${x.map(f2).join(' / x')}, Heat 5 at ${f1(before[i][5])} s, now ${f1(after[i][5])}`); return `${name} ${f1(before[i][5])} -> ${f1(after[i][5])} s`; });
  return out.join(', ');
});
await check('heat bar: every feat moves it (pass < near miss < threading two cars < nitro < a chained nitro), none past Heat 5', () => {
  const B = C.bar, gain = (f) => { const b = new M.HeatBar(); b.reset(1); b.bar = 1.2; b.since = 99; b.feat(f); return b.bar - 1.2; };
  const g5 = ['pass', 'near', 'thread', 'nitro', 'chain'].map(gain);
  expect(g5.every((x, i) => near(x, [B.pass, B.near, B.thread, B.nitro, B.chain][i], 1e-9)), `gains ${g5.map(f2)}`);
  expect(g5.every((x, i) => i === 0 || x > g5[i - 1]), `not in order: ${g5.map(f2)}`);
  const b = new M.HeatBar(); b.reset(5); b.feat('chain'); b.feat('nitro');
  expect(b.bar === 5 && b.heat === 5 && b.frac === 1, `at Heat 5 the bar is ${b.bar}`);
  return `+${g5.map(f2).join(' / +')} of a heat`;
});
await check('heat bar: each step is felt: a heat lasts at least its shortest time however well you drive', () => {
  const r = climb(40 / MPH, (b) => { b.feat('chain'); });
  const steps = r.at.slice(2).map((t, i) => t - (r.at[i + 1] || 0));
  expect(steps.every((s) => s >= C.bar.minHeat - 0.02), `heats lasted ${steps.map(f2)} s`);
  expect(near(r.at[5], 4 * C.bar.minHeat, 0.2), `Heat 5 at ${f1(r.at[5])} s with a chained nitro every step`);
  // and the bar never jumps a heat: a feat at the end of a heat stops at the next heat's start
  const b = new M.HeatBar(); b.reset(1); b.bar = 1.95; b.since = 99; b.feat('chain');
  expect(b.bar <= 2 + 1e-9, `the bar jumped to ${b.bar}`);
  return `no heat shorter than ${C.bar.minHeat} s: Heat 5 no sooner than ${f1(r.at[5])} s`;
});
await check('heat bar: the game\'s heat, floor and unit numbers follow it (a run driven at the floor: 75, 100, 125, 150, 175 mph)', () => {
  const X = quietRun({ v: 25, lane: 2 }), seen = [];
  run(96, () => laneD(2), () => M.FLOOR_MPH[g.pur.heat] / MPH + 1.5, () => {
    if (g.pur.heat !== X.heat) throw new Error(`the game is at Heat ${g.pur.heat}, the bar at ${X.heat}`);
    if (!seen[X.heat]) seen[X.heat] = { t: X.t, floor: g.floorState.floor };
    return X.heat >= 5 && X.bar.held > 1;
  });
  expect(!g.over && X.heat === 5, `ended at Heat ${X.heat}${g.over ? ' (' + g.endReason + ')' : ''}`);
  expect(seen.slice(1).map((s) => s.floor).join() === '75,100,125,150,175', `floors ${seen.slice(1).map((s) => s.floor)}`);
  expect(seen[5].t > 40 && seen[5].t < C.bar.slow, `Heat 5 at ${f1(seen[5].t)} s`);
  return `Heat 2/3/4/5 at ${seen.slice(2).map((s) => f1(s.t)).join(' / ')} s driving just over each floor`;
});

await check('every car holds the Heat 5 floor in Pursuit: at it, flat out, it still gains speed on the level and all the way up the steepest 300 m and the steepest km of the map', async () => {
  const floor = M.FLOOR_MPH[5] / MPH, climbs = [[300, 0], [1000, 0]].map(([w]) => { let best = null; for (const p of g.net.mains) for (let s = 200; s + w < p.end - 500; s += 50) { const k = (p.at(s + w, 0, {}).y - p.at(s, 0, {}).y) / w; if (!best || k > best.k) best = { w, p, s, k }; } return best; }), out = [];
  for (const car of M.CARS) {
    const q = await makeGame(M, { car: car.id }), top = M.topSpeed(q.carDef);
    const from = climbs.map((c) => {
      startRun(M, q, { start: c.p.label, at: c.s / c.p.len, v: floor, lane: 2, density: NONE }); q.floorRule = false; for (const k of Object.keys(q.chase.rules)) q.chase.rules[k] = false;
      const s0 = q.phys.s; let least = 1e9;
      // (kept on its lane: the climb is asked about, not the steering)
      for (let n = 0; n < 4000 && q.phys.s < s0 + c.w && !q.over; n++) { q.chase.squad.spawnT = 9; const a = q.path.at(q.phys.s, q.path.laneCenter(2), {}); q.phys.x = a.x; q.phys.z = a.z; q.phys.psi = a.h; q.phys.vy = q.phys.r = 0; q.input.c.throttle = 1; q.input.c.brake = 0; step(q); least = Math.min(least, q.phys.vx); }
      expect(!q.over && least > floor - 0.5 && q.phys.vx > floor + 3, `${car.name} up ${f1(c.k * 100)}% for ${c.w} m: ${f1(least * MPH)} mph at the least, ${f1(q.phys.vx * MPH)} at the top`);
      return q.phys.vx * MPH;
    });
    expect(top > floor * 1.25, `${car.name} tops ${f1(top * MPH)} mph in Pursuit`); out.push(`${car.name} ${Math.round(top * MPH)} (${from.map(Math.round).join(', ')})`);
  }
  await makeGame(M);                                                       // (the physics back to the car of the other checks)
  return `from ${M.FLOOR_MPH[5]} mph; top on the level (after ${climbs.map((c) => `${f1(c.k * 100)}% over ${c.w} m`).join(', ')}): ${out.join(', ')} mph`;
});

// ================================================================================================ holding Heat 5, cooling
await check('holding Heat 5: the clock runs, and each second is worth more while a unit is within 60 m behind (to x5), less again when not', () => {
  const b = new M.HeatBar(), H = C.hold; b.reset(5);
  for (let t = 0; t < 10; t += DT) b.tick(DT, t, 5, 40);
  const w10 = b.worth, r10 = b.rate; expect(near(w10, 1 + H.grow * 10, 0.01) && near(b.held, 10, 0.01), `worth ${f2(w10)} after 10 s followed, clock ${f2(b.held)}`);
  expect(near(r10, H.points * 5 * w10, 0.01), `rate ${r10}`);
  for (let t = 0; t < 60; t += DT) b.tick(DT, t, 5, H.follow - 1);
  expect(near(b.worth, H.most, 1e-6), `worth ${b.worth} after 70 s followed`);
  for (let t = 0; t < 4; t += DT) b.tick(DT, t, 5, H.follow + 5);          // (in sight, not close: not lost, not worth more)
  expect(near(b.worth, H.most - H.fade * 4, 0.01) && b.lost === 0, `worth ${f2(b.worth)} 4 s after they fell back to ${H.follow + 5} m, lost ${b.lost}`);
  expect(M.clock(84) === '1:24' && M.clock(0) === '0:00' && M.clock(725.9) === '12:05', `the clock reads ${M.clock(84)}`);
  return `x${f2(w10)} after 10 s, x${H.most} at most, ${H.points * 5} to ${H.points * 5 * H.most} points a second; "Heat 5 · ${M.clock(84)}"`;
});
await check('cooling: nobody within 150 m for 12 s cools it to Heat 4, with the warning first; it climbs back fast', () => {
  const b = new M.HeatBar(), H = C.hold; b.reset(5);
  for (let t = 0; t < 20; t += DT) b.tick(DT, t, 5, 30);
  let went = 0, t = 0, warnAt = -1;
  for (; t < 30 && !went; t += DT) { went = b.tick(DT, t, 5, -1); if (warnAt < 0 && b.losing >= 0) warnAt = t; }
  expect(went === -1 && near(t, H.cool, 0.02), `cooled ${went} at ${f2(t)} s`);
  expect(near(warnAt, H.warn, 0.02), `the warning came at ${f2(warnAt)} s`);
  expect(b.heat === 4 && near(b.bar, C.bar.backFrom, 1e-9) && b.cools === 1 && b.cooled && b.peak === 5, `after: Heat ${b.heat}, bar ${b.bar}, peak ${b.peak}`);
  expect(near(b.held, 20 + H.cool, 0.05) && b.worth === 1 && b.stretch === 0 && near(b.best, 20 + H.cool, 0.05), `the clock ${f1(b.held)}, stretch ${b.stretch}, best ${f1(b.best)}`);
  // back up on time alone in `back` s, sooner for driving
  let up = 0; for (; up < 30 && b.heat < 5; up += DT) b.tick(DT, up, -5, -1);
  expect(near(up, C.bar.back, 0.1), `back at Heat 5 after ${f1(up)} s`);
  const held = b.held; for (let k = 0; k < 5; k += DT) b.tick(DT, k, 5, 20);
  expect(near(b.held, held + 5, 0.02) && !b.cooled, `the clock went on from ${f1(held)} to ${f1(b.held)}`);
  return `warning at ${f1(warnAt)} s, Heat 4 at ${f1(t)} s, back at Heat 5 ${f1(up)} s later; the clock waited at ${f1(held)} s and went on`;
});
await check('cooling: a unit back in sight inside the 12 s stops it; while the warning is up `losing` counts the seconds left', () => {
  const b = new M.HeatBar(), H = C.hold; b.reset(5);
  for (let t = 0; t < H.cool - 1; t += DT) b.tick(DT, t, 5, -1);
  expect(near(b.losing, 1, 0.02), `losing ${b.losing}`);
  expect(b.tick(DT, 0, 5, H.lose - 1) === 0 && b.lost === 0 && b.losing === -1, `after a unit came back: lost ${b.lost}`);
  for (let t = 0; t < H.cool - 0.5; t += DT) expect(b.tick(DT, t, 5, H.lose + 30) === 0, 'it cooled early');
  expect(b.heat === 5, `Heat ${b.heat}`);
  return `1 s from cooling a unit at ${H.lose - 1} m resets it; one at ${H.lose + 30} m does not count`;
});
await check('cooling in the game: outrun every unit at Heat 5 and it cools after 12 s, the floor drops to 150 mph, the peak stays 5', () => {
  const X = quietRun({ heat: 5, v: 70, lane: 2 }), ev = events(X);
  run(14, () => laneD(2), 72, () => X.heat < 5);
  expect(X.heat === 4 && g.pur.heat === 4 && g.floorState.floor === 150, `Heat ${X.heat}, the game's ${g.pur.heat}, floor ${g.floorState.floor}`);
  const names = ev.map((e) => e.e);
  expect(names.includes('losing') && names.includes('cooled') && names.indexOf('losing') < names.indexOf('cooled'), `events ${names}`);
  expect(near(ev.find((e) => e.e === 'cooled').t - ev.find((e) => e.e === 'losing').t, C.hold.cool - C.hold.warn, 0.05), 'the warning was not 8 s before');
  expect(X.bar.peak === 5, `peak ${X.bar.peak}`);
  return `warned at ${f1(ev.find((e) => e.e === 'losing').t)} s, cooled at ${f1(ev.find((e) => e.e === 'cooled').t)} s; radio "${M.LINES.losing.text}" then "${M.LINES.lost.text}"`;
});

// ================================================================================================ 3. the far left's clock
const farLeft = () => { const f = new M.FarLeft(); f.reset(); return f; };
await check('the left lane clock: 6 s there at a stretch and spikes are due', () => {
  const f = farLeft(); let t = 0, due = false;
  for (; t < 10 && !due; t += DT) due = f.tick(DT, true, false);
  expect(due && near(t, C.spikes.sit, 0.02), `due at ${f2(t)} s`);
  const p = g.net.mains.find((m) => m.label === 'I-405 North');
  expect(M.FarLeft.in(p.laneCenter(0), p.edgeL) && M.FarLeft.in(p.edgeL - 1.2, p.edgeL) && !M.FarLeft.in(p.laneCenter(1), p.edgeL), 'the far left is the first lane and the shoulder beside it');
  expect(M.FarLeft.shoulder(p.edgeL - 0.3, p.edgeL) && !M.FarLeft.shoulder(p.laneCenter(0), p.edgeL), 'the shoulder is left of the edge line');
  return `after ${f2(t)} s`;
});
await check('the left lane clock: or ten of the last twenty seconds, in and out', () => {
  const f = farLeft(); let t = 0, due = false, inS = 0;
  // 3 s in, 2 s out: never 6 s at a stretch
  for (; t < 40 && !due; t += DT) { const inside = t % 5 < 3; if (inside) inS += DT; due = f.tick(DT, inside, false); expect(f.at < C.spikes.sit, 'six seconds at a stretch'); }
  expect(due && near(inS, C.spikes.sum, 0.3) && t < C.spikes.of, `due at ${f1(t)} s after ${f1(inS)} s inside`);
  // one second in every four is not hiding
  const h = farLeft(); let ever = false; for (let k = 0; k < 120; k += DT) ever = h.tick(DT, k % 4 < 1, false) || ever;
  expect(!ever, 'a quarter of the time there laid spikes');
  return `due at ${f1(t)} s with ${f1(inS)} s inside`;
});
await check('the left lane clock: each time back the next set comes sooner (never under 3 s); staying away gives it back', () => {
  const f = farLeft(), S = C.spikes, waits = [];
  for (let k = 0; k < 6; k++) { let t = 0; while (!f.tick(DT, true, false)) t += DT; waits.push(t); for (let a = 0; a < 2; a += DT) f.tick(DT, false, false); }
  expect(waits.every((w, i) => near(w, Math.max(S.soonest, S.sit * S.sooner ** i), 0.03)), `waits ${waits.map(f2)}`);
  expect(waits[1] < waits[0] && waits[2] < waits[1] && Math.min(...waits) >= S.soonest - 0.02, `waits ${waits.map(f2)}`);
  const lv = f.level; for (let a = 0; a < S.forgive + 0.1; a += DT) f.tick(DT, false, false);
  expect(f.level === lv - 1, `level ${lv} -> ${f.level} after ${S.forgive} s away`);
  return `waits ${waits.map(f1).join(', ')} s; ${S.forgive} s away gives one step back`;
});
await check('the left lane clock: it waits while no strip may go down (a roadblock ahead, the tyres gone), then fires', () => {
  const f = farLeft(); let fired = false;
  for (let t = 0; t < 9; t += DT) fired = f.tick(DT, true, true) || fired;
  expect(!fired, 'fired while held');
  expect(f.tick(DT, true, false), 'did not fire once free');
  return 'held 9 s, laid the step after';
});

// ================================================================================================ 3. spikes
await check('spikes: hide in the far left lane and a strip goes down 200 to 280 m ahead, across that lane only', () => {
  const X = quietRun({ v: 45, lane: 0, rules: { spikes: true } }), ev = events(X);
  run(9, () => laneD(0), 45, () => ev.some((e) => e.e === 'spikes'));
  const e = ev.find((x) => x.e === 'spikes'), k = X.strips.list.find((x) => x.live);
  expect(e && k, 'no strip in 9 s');
  const ahead = k.s - g.phys.s;
  expect(near(e.t, C.spikes.sit, 0.1), `laid at ${f2(e.t)} s`);
  expect(ahead >= C.spikes.ahead[0] - 1 && ahead <= C.spikes.ahead[1] + 1, `${f1(ahead)} m ahead`);
  expect(k.mask === 1 && !k.left && !k.right && k.why === 'hide', `mask ${k.mask}, shoulder ${k.left}`);
  const hz = X.hazard(g.view(), g.traffic);
  expect(hz && hz.kind === 'strip' && hz.lanes[0] === '1' && !hz.lanes.slice(1).includes('1'), `the HUD's lane arrow: ${JSON.stringify(hz)}`);
  expect(X.radio.id === 'spikes', `radio "${X.radio.id}"`);
  return `at ${f1(e.t)} s, ${Math.round(ahead)} m ahead, lanes ${hz.lanes} (1: spikes)`;
});
await check('spikes: on the shoulder the strip is across the shoulder; at Heat 4 and 5 across the lane and the shoulder', () => {
  const sh = () => (g.path.edgeL + g.path.paveL) / 2;
  let X = quietRun({ v: 45, lane: 0, rules: { spikes: true } });
  g.phys.placeAt(g.path, g.phys.s, sh(), 45);
  run(9, sh, 45, () => X.strips.laid > 0);
  let k = X.strips.list.find((x) => x.live);
  expect(k && k.mask === 0 && k.left, `Heat 1 on the shoulder: mask ${k?.mask}, shoulder ${k?.left}`);
  const out = [];
  for (const heat of [4, 5]) for (const where of ['lane', 'shoulder']) {
    X = quietRun({ v: 60, lane: 0, heat, rules: { spikes: true } });
    if (where === 'shoulder') g.phys.placeAt(g.path, g.phys.s, sh(), 60);
    run(9, where === 'lane' ? () => laneD(0) : sh, 62, () => { X.bar.lost = 0; return X.strips.laid > 0; });
    k = X.strips.list.find((x) => x.live);
    expect(k && k.mask === 1 && k.left, `Heat ${heat} in the ${where}: mask ${k?.mask}, shoulder ${k?.left}`);
    out.push(`Heat ${heat} ${where}`);
  }
  return `Heat 1: the shoulder alone; ${out.join(', ')}: both`;
});
await check('spikes: over them the tyres go for 4 s, top speed about 60%, a wobble that can be held; then they come back', () => {
  const X = quietRun({ v: 80, lane: 2, rules: {} }), ev = events(X), top = X.top;
  run(4, () => laneD(2), 80);                                       // up to speed (held at 179 mph: flat out this driver is a metre wide in the curve before the strip)
  const v0 = g.phys.vx;
  X.strips.lay(g.path, g.phys.s + 60, 1 << 2, false, false, 'wave', g.view(), X.t);
  let minV = 1e9, maxOff = 0, vAt4 = 0, hitT = -1, backT = -1, maxYaw = 0;
  run(14, () => laneD(2), 99, () => {
    if (hitT < 0 && X.tyres.flat > 0) hitT = X.t;
    if (hitT >= 0 && backT < 0) { minV = Math.min(minV, g.phys.vx); maxOff = Math.max(maxOff, Math.abs(g.phys.d - laneD(2))); maxYaw = Math.max(maxYaw, Math.abs(g.phys.r)); if (X.tyres.flat <= 0) { backT = X.t; vAt4 = g.phys.vx; } }
  });
  expect(hitT > 0 && ev.some((e) => e.e === 'hit'), 'the strip did not bite');
  expect(near(backT - hitT, C.spikes.flat, 0.03), `tyres back after ${f2(backT - hitT)} s`);
  expect(vAt4 <= top * C.spikes.top * 1.08 && minV >= top * C.spikes.top * 0.9, `speed fell from ${f1(v0 * MPH)} to ${f1(minV * MPH)} mph (60% of the car's top ${f1(top * MPH)} is ${f1(top * 0.6 * MPH)})`);
  expect(maxOff < 1.2 && maxOff > 0.02 && maxYaw < 0.35, `the wobble took the car ${f2(maxOff)} m off its line (yaw ${f2(maxYaw)} rad/s)`);
  expect(!g.over && g.phys.vx > v0 * 0.9, `10 s after: ${f1(g.phys.vx * MPH)} mph${g.over ? ', run over: ' + g.endReason : ''}`);
  expect(ev.some((e) => e.e === 'tyres'), 'no "tyres back" event');
  return `${f1(v0 * MPH)} mph -> ${f1(minV * MPH)} mph (top ${f1(top * MPH)}), ${f2(maxOff)} m of wobble held, back to ${f1(g.phys.vx * MPH)} mph`;
});
await check('spikes: a strip bites only the lanes it lies across, only on the ground, once; the tyres can\'t go twice', () => {
  const p = g.net.mains.find((m) => m.label === 'I-405 North'), S = new M.Strips(), T = new M.Tyres();
  const pass = (mask, left, d, alt = 0) => { S.reset(); S.lay(p, 1000, mask, left, false, 'wave', view(p, 900, d, 50), 0); S.tick(view(p, 990, d, 50, { altitude: alt })); return S.tick(view(p, 1001, d, 50, { altitude: alt })); };
  expect(pass(1 << 2, false, p.laneCenter(2)) && !pass(1 << 2, false, p.laneCenter(3)) && !pass(1 << 2, false, p.laneCenter(1)), 'the lane beside it was hit, or its own was not');
  expect(!pass(1 << 2, false, p.laneCenter(3) - 1.1), 'a wheel over the line is a hit');           // 0.26 m of the car over the line: a near thing
  expect(pass(1 << 2, false, p.laneCenter(3) - 1.4), 'half a metre of the car over the strip is not a hit');
  expect(pass(1, true, p.edgeL - 1) && !pass(1, false, p.edgeL - 1.2), 'the shoulder: only when the strip covers it');
  expect(!pass(1 << 2, false, p.laneCenter(2), 0.6), 'a car in the air was hit');
  S.reset(); const k = S.lay(p, 1000, 4, false, false, 'wave', view(p, 900, p.laneCenter(2), 50), 0);
  S.tick(view(p, 999, p.laneCenter(2), 50)); const a = S.tick(view(p, 1000.5, p.laneCenter(2), 50)), b = S.tick(view(p, 1001, p.laneCenter(2), 50));
  expect(a === k && b === null && S.hits === 1, 'a strip bit twice');
  T.reset(); expect(T.hit() && !T.hit(), 'the tyres went twice at once');
  for (let t = 0; t < C.spikes.flat + 0.01; t += DT) T.tick(DT);
  expect(T.flat === 0 && T.immune > 0 && !T.hit(), 'new rubber was hit at once');
  for (let t = 0; t < C.spikes.immune + 0.01; t += DT) T.tick(DT);
  expect(T.hit() && T.hits === 2, 'the tyres never go again');
  expect(M.stripAhead(10) === C.spikes.ahead[0] && M.stripAhead(200) === C.spikes.ahead[1] && near(M.stripAhead(65), 65 * C.spikes.lead, 1e-9), 'how far ahead a strip goes down');
  return `a strip bites from ${0.4} m of the car over it; ${C.spikes.immune} s of new rubber after`;
});
await check('the Busted meter: just under the pace with a unit on you it ends a run in about 3 s at every heat under 4, never slower; the pace is never over the floor; a beginner who hides is warned three times before a strip may end it, at Heat 5 once', () => {
  const secs = [1, 2, 3, 4, 5].map((h) => 3 / C.bust[h]);
  expect(secs.slice(0, 3).every((t) => t <= 3.4 && t >= 2.6) && secs[3] <= 3 && secs[4] <= 3, `s to a bust: ${secs.map(f2)}`);
  // (the pace went up with the minimum speeds, 2026-12-25: 25 mph more at each heat than its 60, 60, 70, 80 and 100. At the old
  // pace a unit on you was no danger any more at the new speeds: the average bot was caught in 15% of its runs instead of 40%)
  expect(M.PACE_MPH === C.pace && C.pace.slice(1).join() === [60, 60, 70, 80, 100].map((v) => v + 25).join() && C.pace.every((v, h) => h < 2 || v <= M.FLOOR_MPH[h]), `the pace ${C.pace}`);
  const at = (h) => { const X = quietRun({ v: 40, lane: 0, heat: h, rules: { spikes: true } }); let n = 0; for (; n < 9 && !X.caught; n++) { X.setHeat(h); X.tyres.reset(); X.strips.lay(g.path, g.phys.s + 12, 1, false, false, 'hide', g.view(), X.t); const hits = X.tyres.hits; run(1.2, () => laneD(0), 40, () => X.tyres.hits > hits); X.bar.set(h); } return n; };
  const n = [1, 2, 3, 4, 5].map(at); expect(n.join() === C.spikes.again.slice(1).join(), `the strip that may end it, by heat: ${n} (the table: ${C.spikes.again.slice(1)})`);
  return `${secs.map(f1).join(' / ')} s; pace ${C.pace.slice(1).join('/')} mph; the strip that may end it: ${n.join('/')}`;
});
await check('the rims put no power down: whatever an engine pulls (to 2.2 g), a car is at its share of the speed within the 4 s and stays there; on Anaheim\'s streets too', () => {
  const out = [];
  for (const pull of [0, 5, 10, 16, 22]) for (const [v, top, share] of [[71, 114, C.spikes.top], [31, C.street.spikes.mph / MPH, 1]]) {
    const T = new M.Tyres(), car = { vx: v, r: 0, grip: 1, airborne: false, ext: { fx: 0 } }; T.hit();
    for (let t = 0; t < C.spikes.flat - 0.5; t += DT) { car.ext.fx = 0; T.drive(DT, car, 1500, top, share); const was = car.vx; car.vx += (pull + car.ext.fx / 1500) * DT; expect(car.vx - was > -(C.spikes.drag + 0.5) * DT - pull * DT * (t < 0.02 ? 1 : 0), `slowed at ${f1((was - car.vx) / DT)} m/s2`); }
    expect(car.vx < top * share * 1.03 + 0.3, `an engine of ${pull} m/s2: ${f1(car.vx * MPH)} mph where ${f1(top * share * MPH)} is the most`);
    if (v > 60) out.push(f1(car.vx * MPH));
  }
  return `engines of 0/5/10/16/22 m/s2, from 159 mph: ${out.join('/')} mph (the most: ${f1(114 * C.spikes.top * MPH)})`;
});
await check('spikes never end a run by themselves: no minimum speed for 7 s, and with a unit on you the Busted meter stops at 62%', () => {
  const X = quietRun({ v: 70, lane: 2, heat: 5, floor: true });
  g.pur.t = 30; X.bar.lost = 0;
  X.strips.lay(g.path, g.phys.s + 40, 1 << 2, false, false, 'wave', g.view(), X.t);
  let under = 0, maxBust = 0, free = 0;
  // (he drives at 139 mph from here)
  run(C.spikes.free - 0.2, () => laneD(2), 62, () => { X.bar.lost = 0; if (X.tyres.hits && g.phys.vx < M.FLOOR_MPH[5] / MPH) under += DT; if (X.tyres.hits && g.floorState.off) free += DT; maxBust = Math.max(maxBust, g.pur.bust); });
  expect(X.tyres.hits === 1 && under > 3 && maxBust === 0 && !g.over, `under ${M.FLOOR_MPH[5]} mph for ${f1(under)} s, meter ${f2(maxBust)}${g.over ? ', over: ' + g.endReason : ''}`);
  expect(free > C.spikes.free - 1, `the floor was off for ${f1(free)} s`);
  // the meter with a unit on you and the tyres gone: it creeps up to its share and stops there
  let bust = 0; X.tyres.reset(); X.tyres.hit();
  for (let t = 0; t < 10; t += DT) bust = X.meter(DT, bust, 12, 3, 25);
  expect(near(bust, 3 * C.spikes.meterMost, 1e-6), `meter ${f2(bust)} of 3`);
  expect(X.meter(DT, 0.5, 40, 3, 25) === 0.5 && X.meter(DT, 0.5, -1, 3, 25) === 0.5, 'it rose with no unit on you');
  X.tyres.reset(); expect(X.meter(DT, 0.5, 12, 3, 25) === 0.5, 'it rose with the tyres on');
  return `${f1(under)} s under the floor after the hit, meter ${f2(maxBust)}; on the rims with a unit at 12 m it stops at ${f2(bust)} of 3`;
});

await check('going back to hide: the second strip hit while hiding cuts the speed you had by 40%, whatever the car can do, and only then may the Busted meter fill; strips of a wave never do that; a minute later it is forgotten', () => {
  const A = C.spikes, X = new M.Chase(); X.reset({ seed: 1, heat: 2, top: 94, mass: 1480 });
  X.tyres.hit(); expect(!X.caught, 'an ordinary strip counts as a repeat');
  let b = 0; for (let t = 0; t < 10; t += DT) b = X.meter(DT, b, 12, 3, 25); expect(near(b, 3 * A.meterMost, 1e-6), `ordinary strip: meter ${f2(b)}`);
  X.tyres.reset(); X.tyres.hit(undefined, 40 * A.againTop); expect(X.caught, 'the repeat is not one');
  b = 0; for (let t = 0; t < 10; t += DT) b = X.meter(DT, b, 12, 3, 25); expect(near(b, 3 * A.againMost, 1e-6), `repeat: meter ${f2(b)}`);
  const car = { vx: 40, r: 0, grip: 1, airborne: false, ext: { fx: 0 } }; for (let t = 0; t < 3; t += DT) { car.ext.fx = 0; car.grip = 1; X.tyres.drive(DT, car, 1480, 94); car.vx += car.ext.fx / 1480 * DT; }
  expect(car.vx < 40 * A.againTop * 1.05, `40 m/s fell to ${f1(car.vx)}`);
  X.tyres.reset(); expect(!X.caught, 'reset keeps it');
  return `40 m/s to ${f1(car.vx)} m/s; the meter stops at ${f2(3 * A.meterMost)} of 3 after one strip, may fill after a repeat`;
});
await check('hiding pays nothing: after the first strip for it, 3 s in the far left and the points, the worth and the clock stop, a pass counts for nothing, the HUD says so; out of it they run again', () => {
  const X = quietRun({ heat: 5, v: 70, lane: 0, rules: {} }), sh = () => (g.path.edgeL + g.path.paveL) / 2; g.phys.placeAt(g.path, g.phys.s, sh(), 70);
  const keep = () => { X.bar.lost = 0; };
  let s0 = g.score; run(5, sh, 70, keep); expect(!X.idle && g.score - s0 > 5 * C.hold.points * 5 * 0.95 && X.bar.held > 4.9, `before any strip: ${f1(g.score - s0)} points, clock ${f1(X.bar.held)}`);
  X.strips.byWhy.hide = 1; run(0.1, sh, 70, keep); s0 = g.score; const h0 = X.bar.held; X.bar.worth = 3;
  run(4, sh, 70, keep); expect(X.idle && g.score === s0 && X.bar.held === h0 && X.worth === 0 && X.bar.worth < 3 && g.hudChase().idle, `hiding: ${f1(g.score - s0)} points, clock +${f2(X.bar.held - h0)}, idle ${X.idle}`);
  run(3, () => laneD(2), 70, keep); expect(!X.idle && g.score > s0 && X.bar.held > h0 + 1, `back in the traffic: ${f1(g.score - s0)} points`);
  const F = farLeft(); for (let t = 0; t < 60; t += DT) F.tick(DT, t % 4 < 1.4, true); expect(F.stay < C.spikes.idle, `1.4 s of every 4 there is no hiding: ${f1(F.stay)}`);
  expect(/this\.chase\.idle \|\|/.test(src('src/game/Game.ts')) && /Hiding: 0 points/.test(src('src/ui/HUD.tsx')), 'a pass still counts, or the HUD is silent');
  return `0 points and no clock while hiding, both back once out of it`;
});
await check('hiding costs more each time: every repeat leaves you longer on the rims and slower, and from the second a unit within 120 m is on you', () => {
  const X = quietRun({ heat: 5, v: 50, lane: 0 }), A = C.spikes, out = [];
  for (let n = 1; n <= 6; n++) {
    X.tyres.reset(); X.tyres.immune = 0; const v = g.phys.vx; X.strips.lay(g.path, g.phys.s + 20, 1, true, false, 'hide', g.view(), X.t);
    let flat = 0, cap = 0, on = 0; run(1, () => laneD(0), 50, () => { if (X.tyres.flat > flat) { flat = X.tyres.flat; cap = X.tyres.cap; on = X.onYou(25); } });
    out.push({ flat, k: cap / v, on }); run(3, () => laneD(0), 50, () => { X.tyres.reset(); });
  }
  expect(near(out[0].flat, A.flat, 0.05) && out[0].k === 0 && out[0].on === 25, `the first: ${JSON.stringify(out[0])}`);
  for (let n = 1; n < 6; n++) { const w = Math.min(A.longest, A.flat + A.longer * n); expect(near(out[n].flat, w, 0.05) && near(out[n].k, Math.max(A.lowest, A.againTop - A.lower * (n - 1)), 0.03) && out[n].on === A.againM, `strip ${n + 1}: ${JSON.stringify(out[n])}`); }
  return `s on the rims ${out.map((o) => f1(o.flat)).join(', ')}; of the speed left ${out.slice(1).map((o) => Math.round(o.k * 100) + '%').join(', ')}`;
});
await check('the far left has a little life: now and then a fast car uses it, and keeps it', () => {
  const X = quietRun({ v: 50, lane: 3, density: { perKmLane: 2, bold: 0, speed: 1 }, rules: { fast: true } }), ev = events(X);
  run(40, () => laneD(3), 50, () => ev.filter((e) => e.e === 'fast').length >= 2);
  const fast = ev.filter((e) => e.e === 'fast'), car = g.traffic.cars.find((c) => c.fast);
  expect(fast.length >= 1 && car, `fast cars: ${fast.length}`);
  expect(car.lane === 0 && car.v0 * MPH >= C.fast.mph[0] - 0.5 && car.v0 * MPH <= C.fast.mph[1] + 0.5, `lane ${car.lane} at ${f1(car.v0 * MPH)} mph`);
  expect(!car.cop, 'it is a police car');
  return `${fast.length} in ${f1(X.t)} s, the first at ${fast[0].info} mph in the far left lane`;
});

// ================================================================================================ 4. nitro
await check('nitro: swing through the canister and it fires at once: 3 s of push, 60 mph over the car\'s own top', () => {
  const X = quietRun({ v: 90, lane: 2 }), ev = events(X), top = X.top;
  run(14, () => laneD(2), 999);                                     // (as long as the quicker cars take to their own top)
  const v0 = g.phys.vx; expect(v0 > top * 0.93, `only ${f1(v0 * MPH)} mph before it (top ${f1(top * MPH)})`);
  X.cans.put(g.view(), 50, 2, X.t);
  let fired = -1, out = -1, vmax = 0, a0 = 0;
  run(8, () => laneD(2), 999, () => {
    if (fired < 0 && X.burn.left > 0) { fired = X.t; }
    if (fired >= 0 && out < 0) { vmax = Math.max(vmax, g.phys.vx); if (X.t - fired > 0.3 && X.t - fired < 0.3 + DT * 1.5) a0 = (g.phys.vx - v0) / 0.3; if (X.burn.left <= 0) out = X.t; }
  });
  expect(fired > 0 && ev.some((e) => e.e === 'nitro') && X.cans.stats.taken === 1, 'it did not fire');
  expect(near(out - fired, C.nitro.burn, 0.03), `it burned ${f2(out - fired)} s`);
  expect(vmax > top + 30 / MPH && vmax <= top + (C.nitro.mph + 1) / MPH, `it took the car to ${f1(vmax * MPH)} mph (its own top ${f1(top * MPH)})`);
  expect(a0 > 4, `the push in the first 0.3 s: ${f1(a0)} m/s2`);
  expect(X.burn.most(top) === top + C.nitro.mph / MPH, 'the most it may give');
  return `${f1(v0 * MPH)} -> ${f1(vmax * MPH)} mph in ${f1(out - fired)} s (${f1(a0)} m/s2 at first); the car's own top is ${f1(top * MPH)} mph`;
});
await check('nitro: only by swinging through it (1.85 m either side); a lane away it stays on the road and is passed', () => {
  let X = quietRun({ v: 60, lane: 2 });
  X.cans.put(g.view(), 60, 3, X.t);
  run(2.5, () => laneD(2), 60);
  expect(X.cans.stats.taken === 0 && X.cans.stats.passed === 1 && X.burn.left === 0, `taken ${X.cans.stats.taken}, passed ${X.cans.stats.passed}`);
  X = quietRun({ v: 60, lane: 2 });
  X.cans.put(g.view(), 60, 2, X.t);
  run(2.5, () => laneD(2) + 1.5, 60);
  expect(X.cans.stats.taken === 1, `1.5 m off its middle: taken ${X.cans.stats.taken}`);
  expect(C.nitro.take === 1.85, `take ${C.nitro.take}`);
  return 'a lane away: passed; 1.5 m off its middle: taken';
});
await check('nitro: two in a row chain and burn hotter (a third hotter still); after 2.5 s cold the chain is over', () => {
  const B = new M.Burn(), N = C.nitro, top = 90; B.reset();
  expect(B.fire() === false && B.link === 1 && B.left === N.burn, 'the first is no chain');
  for (let t = 0; t < 2; t += DT) B.tick(DT);
  expect(B.fire() === true && B.link === 2 && near(B.left, N.burn + 1, 0.02), `the second: link ${B.link}, ${f2(B.left)} s left`);
  const p = { vx: 80, ext: { fx: 0 } }; B.drive(p, 1000, top); const f2nd = p.ext.fx;
  expect(near(f2nd, 1000 * (N.push + N.more), 1e-6) && B.most(top) === top + (N.mph + N.moreMph) / MPH, `push ${f2nd / 1000} m/s2, top +${(B.most(top) - top) * MPH} mph`);
  for (let t = 0, n = B.left + 2; t < n; t += DT) B.tick(DT);                 // burned out, then 2 s cold: still in the chain's time
  expect(B.left === 0 && B.fire() === true && B.link === 3, `a third 2 s after: link ${B.link}`);
  expect(B.fire() === true && B.link === N.links && B.left <= 2 * N.burn, `the most links ${B.link}, ${f2(B.left)} s`);
  for (let t = 0; t < 2 * N.burn + N.chain + 0.1; t += DT) B.tick(DT);
  expect(B.link === 0 && B.fire() === false && B.link === 1 && B.chains === 3 && B.taken === 5, `after ${N.chain} s cold: link ${B.link}, chains ${B.chains}`);
  // in the game: the second canister of a pair chains
  const X = quietRun({ v: 85, lane: 2 }), ev = events(X);
  X.cans.put(g.view(), 60, 2, X.t); X.cans.put(g.view(), 60 + 92 * N.pairS, 3, X.t);
  let vmax = 0; run(7, () => (X.burn.taken === 1 ? laneD(2) + 2.2 : laneD(2)), 999, () => { vmax = Math.max(vmax, g.phys.vx); });
  expect(ev.map((e) => e.e).join().includes('nitro,chain') && X.burn.chains === 1, `events ${ev.map((e) => e.e)}; at ${X.t.toFixed(1)} s, d ${g.phys.d.toFixed(1)}; ${JSON.stringify(X.cans.stats)}`);
  expect(vmax > X.top + 45 / MPH, `the chain took it to ${f1(vmax * MPH)} mph`);
  { const F = new M.Burn(), q = { vx: 80, ext: { fx: 0 }, grip: 1 }; F.reset(); F.fire(); F.drive(q, 1000, top, undefined, undefined, 1); expect(q.ext.fx === 0, 'it pushes against the brake'); q.grip = 1; F.drive(q, 1000, top); expect(q.ext.fx > 0 && q.grip === N.grip, 'it pushes when the brake is off, planted'); }
  return `link 2: ${N.push + N.more} m/s2 to +${N.mph + N.moreMph} mph; in the game a pair took the car to ${f1(vmax * MPH)} mph (top ${f1(X.top * MPH)})`;
});
await check('nitro feeds the heat bar; with the tyres gone it does not fire; the three items you hold are untouched', () => {
  const X = quietRun({ v: 60, lane: 2 }), b0 = (X.bar.since = 99, X.bar.bar);
  X.cans.put(g.view(), 40, 2, X.t); run(1.5, () => laneD(2), 60);
  expect(X.burn.taken === 1 && X.bar.bar - b0 > C.bar.nitro * 0.99, `the bar moved ${f2(X.bar.bar - b0)}`);
  const Y = quietRun({ v: 60, lane: 2 }); Y.tyres.hit();
  Y.cans.put(g.view(), 40, 2, Y.t); run(1.5, () => laneD(2), 60);
  expect(Y.cans.stats.taken === 1 && Y.burn.taken === 0 && Y.burn.left === 0, `on the rims: burn ${Y.burn.left}`);
  expect(Object.keys(M.ABILITIES).length === 3, `items: ${Object.keys(M.ABILITIES)}`);
  return `+${f2(X.bar.bar - b0)} of a heat; items in hand: ${Object.values(M.ABILITIES).map((a) => a.name).join(', ')}`;
});
await check('nitro: a straight is chosen before a bend: the push does not fire you into one you cannot hold', () => {
  const m = g.net.mains.find((p) => p.label === 'I-405 North'), X = new M.Cans(), v = 60 + C.nitro.fast; let easy = 0, tight = 0;
  for (let s = 400; s < m.len - 800; s += 200) { let k = 0; for (let a = s + 40; a <= s + v * C.nitro.burn; a += 40) { const dh = m.heading(a) - m.heading(a - 40); k = Math.max(k, Math.abs(Math.atan2(Math.sin(dh), Math.cos(dh))) / 40); }
    const cost = X.bend(m, s, v), g2 = v * v * k; if (g2 < C.nitro.bendG) { easy++; expect(cost === 0, `an easy road (${f1(g2)} m/s2) costs ${f2(cost)}`); } else if (g2 > C.nitro.bendG + 4) { tight++; expect(cost > 3, `a bend of ${f1(g2)} m/s2 costs only ${f2(cost)}`); } }
  expect(easy > 20 && tight > 20, `${easy} easy, ${tight} tight`);
  return `${easy} easy stretches cost nothing; ${tight} bends cost more than the best dare is worth`;
});
await check('nitro: one comes along every 12 to 16 s, never on a spot a car will be on, and one a car moves onto goes out', () => {
  const X = quietRun({ seed: 11, v: 50, lane: 2, density: { perKmLane: 5, bold: 0.04, speed: 1 }, rules: { nitro: true } });
  const seen = new Map(); let bad = 0;
  run(150, openLane(), 46, () => {
    for (const c of X.cans.list) if (c.live && c.gone < 0 && !seen.has(c.id)) {
      seen.set(c.id, c.dare);
      // nobody stands on it as it is set down
      for (const o of g.traffic.cars) if (o.path === c.path && Math.abs(o.d - c.d) < 1.8 && Math.abs(o.s - c.s) < 5) bad++;
    }
  }, { gas: null });
  const gaps = X.cans.comes.slice(1).map((x, i) => x - X.cans.comes[i]);
  expect(gaps.length >= 5, `only ${gaps.length + 1} came in ${f1(X.t)} s`);
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  expect(mean >= C.nitro.every[0] - 1 && mean <= C.nitro.every[1] + 1.5, `one every ${f1(mean)} s (${gaps.map(f1)})`);
  expect(bad === 0, `${bad} set down on a car`);
  expect(X.cans.stats.placed >= gaps.length + 1, `placed ${X.cans.stats.placed}`);
  return `${gaps.length + 1} in ${Math.round(X.t)} s, one every ${f1(mean)} s (${f1(Math.min(...gaps))} to ${f1(Math.max(...gaps))}); dares: ${[...new Set(seen.values())].join(', ')}; ${X.cans.stats.out} went out`;
});

// ================================================================================================ 2. who comes at each heat
await check('each heat\'s units: one patrol car at Heat 1, three at Heat 2, SUVs from Heat 3, never more than the table\'s number', () => {
  const out = [];
  for (const heat of [1, 2, 3, 4, 5]) {
    const X = quietRun({ seed: 3, heat, v: M.FLOOR_MPH[heat] / MPH + 4, lane: 2, rules: {} }); let most = 0, suv = 0, tailMost = 0;
    const drive = driver();
    for (let n = 0; n < 14 / DT && !g.over; n++) {
      X.bar.bar = heat; X.bar.lost = 0;                                  // (the heat held where it is)
      drive(laneD(2), M.FLOOR_MPH[heat] / MPH + 4); step(g);
      most = Math.max(most, g.traffic.cops.length); tailMost = Math.max(tailMost, X.squad.tail);
      for (const c of g.traffic.cops) if (c.cls === 1) suv = 1;
    }
    expect(most <= C.units[heat] && tailMost <= C.tail[heat] + 1, `Heat ${heat}: ${most} units out (${C.units[heat]} allowed), ${tailMost} on the tail`);
    expect(tailMost >= Math.min(C.tail[heat], heat === 1 ? 1 : 2), `Heat ${heat}: only ${tailMost} on the tail in 14 s`);
    if (heat < 3) expect(!suv, `an SUV at Heat ${heat}`);
    out.push(`${tailMost}${suv ? ' (SUVs)' : ''}`);
  }
  expect(C.units.join() === '0,1,3,5,6,8' || C.units.every((u, i) => i === 0 || u >= C.units[i - 1]), `units ${C.units}`);
  return `on the tail inside 14 s at Heat 1 to 5: ${out.join(', ')}; out at once at most ${C.units.slice(1).join(', ')}`;
});
await check('a new heat\'s units are on the road within 3 s, also when you lose the tail just as the heat rises (that breather holds back the others only)', () => {
  const out = [];
  for (const lost of [false, true]) for (const heat of [2, 3, 4, 5]) {
    const X = quietRun({ seed: 4, heat: heat - 1, v: M.FLOOR_MPH[heat] / MPH, lane: 2, rules: {} });
    const drive = driver(); let had = new Set(), came = -1;
    for (let n = 0; n < 6 / DT; n++) { X.bar.bar = heat - 1; drive(laneD(2), M.FLOOR_MPH[heat] / MPH); step(g); }
    for (const c of g.traffic.cops) had.add(c.id);
    X.bar.bar = heat - 0.001; X.bar.since = 99; const t0 = X.t; let told = !lost; if (lost) g.highlights.evade = () => !told && X.heat === heat && (told = true);
    for (let n = 0; n < 5 / DT && came < 0; n++) { drive(laneD(2), M.FLOOR_MPH[heat] / MPH); step(g); X.bar.lost = 0; for (const c of g.traffic.cops) if (!had.has(c.id)) came = X.t - t0; }
    delete g.highlights.evade; expect(told, 'the tail was not lost');
    expect(X.heat === heat, `the heat is ${X.heat}`);
    expect(came >= 0 && came <= C.bar.arrive, `Heat ${heat}: its first new unit after ${came < 0 ? 'more than 5' : f2(came)} s`);
    out.push(f2(came));
  }
  return `Heat 2, 3, 4, 5: ${out.join(', ')} s`;
});

// ================================================================================================ 2. the waves
// one wave after another at a heat, with the strong driver of the bots at the wheel; every row is walked as it is met. A crash
// does not end it here (the subject is what the police send, and it must go on long enough to see all of it)
function waves(heat, secs, seed, density = { perKmLane: 4, bold: 0.04, speed: 1 }) {
  const X = quietRun({ seed, heat, v: M.FLOOR_MPH[heat] / MPH + 6, lane: 2, density, rules: { waves: true } });
  const bot = new Bot(M, g, 'strong', seed), seen = new Set(), rows = [], end = g.endRun; let crashed = 0;
  g.endRun = () => { crashed++; g.pur.bust = 0; };
  for (let n = 0; n < secs / DT && !g.over; n++) {
    X.bar.bar = heat; X.bar.lost = 0; X.squad.spawnT = 9;
    bot.steer(g.input.c); step(g); const P = g.path;
    for (const w of X.squad.log) for (const k of w.rows) if (k.metAt >= 0 && !seen.has(k)) {
      seen.add(k);
      // the widest opening on the ground beside what the police have out here, the shoulders included
      const bars = [];
      for (const c of g.traffic.cops) if (c.path === P && Math.abs(c.s - g.phys.s) < 9) { const w2 = g.traffic.classes[c.cls].wid / 2; bars.push([c.d - w2, c.d + w2]); }
      if (k.kind === 'strip') { for (let i = 0; i < P.lanes; i++) if (k.mask & (1 << i)) bars.push([P.edgeL + 3.66 * i, P.edgeL + 3.66 * (i + 1)]); if (k.left) bars.push([P.paveL - 1, P.edgeL]); }
      bars.sort((a, b) => a[0] - b[0]); let x = P.wallL, best = 0; for (const [a, b] of bars) { best = Math.max(best, a - x); x = Math.max(x, b); }
      rows.push({ ...k, wave: w.id, free: Math.max(best, P.wallR - x), t: X.t });
    }
  }
  g.endRun = end;
  return { X, rows, log: X.squad.log.slice(), crashed, t: X.t };
}
await check('waves: every row of every wave leaves a lane open (Heat 3, 4 and 5, walked row by row)', () => {
  const out = []; let all = 0;
  for (const heat of [3, 4, 5]) {
    let rows = 0, kinds = {}, tight = 1e9;
    for (const seed of [2, 9]) {
      const r = waves(heat, 110, seed);
      for (const k of r.rows) {
        rows++; kinds[k.kind] = (kinds[k.kind] ?? 0) + 1; tight = Math.min(tight, k.free);
        const closed = M.ahead.count(k.mask & M.ahead.all(k.lanes));
        expect(closed < k.lanes, `Heat ${heat}, wave ${k.wave}: a ${k.kind} closed all ${k.lanes} lanes`);
        expect(k.ways >= 1, `Heat ${heat}, wave ${k.wave}: no lane open at the ${k.kind} (ways ${k.ways})`);
        expect(k.free >= 2.6, `Heat ${heat}, wave ${k.wave}: the widest opening at the ${k.kind} was ${f2(k.free)} m`);
      }
    }
    expect(rows >= 6, `Heat ${heat}: only ${rows} rows met`);
    all += rows; out.push(`Heat ${heat}: ${rows} rows (${Object.entries(kinds).map(([k, v]) => `${v} ${k}`).join(', ')}), the narrowest way ${f1(tight)} m`);
  }
  return out.join('; ');
});
await check('waves: what each heat sends: Heat 3 roadblocks and strips; Heat 4 adds the armoured truck and the wedge; Heat 5 all of it, in rows', () => {
  const kinds = (heat) => { const s = new Set(), per = []; for (const seed of [2, 9, 14]) { const r = waves(heat, 100, seed); for (const w of r.log) { per.push(w.rows.length); for (const k of w.rows) s.add(k.kind); } } return { s, per }; };
  const k3 = kinds(3), k4 = kinds(4), k5 = kinds(5);
  expect(k3.s.has('block') && k3.s.has('strip') && !k3.s.has('truck') && !k3.s.has('wedge'), `Heat 3: ${[...k3.s]}`);
  expect(k4.s.has('truck') && k4.s.has('wedge') && k4.s.has('strip'), `Heat 4: ${[...k4.s]}`);
  expect(['block', 'truck', 'wedge', 'strip'].every((k) => k5.s.has(k)), `Heat 5: ${[...k5.s]}`);
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  expect(mean(k5.per) > mean(k3.per), `rows a wave: Heat 3 ${f2(mean(k3.per))}, Heat 5 ${f2(mean(k5.per))}`);
  let none = true; for (const heat of [1, 2]) { const r = waves(heat, 40, 2); if (r.log.length) none = false; }
  expect(none, 'a wave at Heat 1 or 2');
  return `Heat 3: ${[...k3.s].join(', ')}; Heat 4: ${[...k4.s].join(', ')}; Heat 5: ${[...k5.s].join(', ')}; rows a wave ${f1(mean(k3.per))} / ${f1(mean(k4.per))} / ${f1(mean(k5.per))}`;
});
await check('waves: after a hard moment 4 to 6 s of air: nothing new reaches you and the tail hangs back', () => {
  const out = [];
  for (const heat of [3, 5]) {
    const r = waves(heat, 120, 6), gaps = [];
    for (let i = 1; i < r.log.length; i++) { const a = r.log[i - 1], b = r.log[i]; if (a.ended < 0) continue; const first = b.rows.find((k) => k.metAt >= 0); if (first) gaps.push(first.metAt - a.ended); }
    expect(gaps.length >= 3, `Heat ${heat}: ${gaps.length} gaps`);
    expect(Math.min(...gaps) >= C.waves.breath[0] - 0.05, `Heat ${heat}: ${f2(Math.min(...gaps))} s between a wave's end and the next row (${gaps.map(f1)})`);
    out.push(`Heat ${heat}: ${f1(Math.min(...gaps))} to ${f1(Math.max(...gaps))} s`);
  }
  // the air itself: 4 to 6 s, and the tail hangs back meanwhile
  const S = new M.Squad(); S.reset(1, 5); S.breathe(4);
  expect(S.air === 4, 'the jets\' breath');
  return `from a wave's end to the next row met: ${out.join('; ')}`;
});

await check('waves: on another road than yours a row is nobody\'s: its seconds stay honest, it is dropped after half a second, and nothing is counted as passed when your road changes', () => {
  const S = new M.Squad(), A = g.net.mains[0], B = g.net.mains[1], T = { keep: {}, cars: [], cops: [], classes: g.traffic.classes, cop: {} }; S.reset(1, 5);
  const unit = { path: A, s: 1300, d: A.laneCenter(1), v: 50, cls: 0, order: { v: 50, d: A.laneCenter(1), lat: 3 } }, k = S.rows[0];
  Object.assign(k, { kind: 'block', live: true, out: true, met: false, mask: 2, eta: 5, age: 0, n: 4, lost: 0, units: [unit] }); S.phase = 'wave';
  const at = (p) => S.tick(DT, 1, view(p, 1000, p.laneCenter(1), 60), T, new M.Strips(), g.pickups, false, 0, 0, true);
  at(A); at(B); expect(k.eta < 5.3 && k.live && !k.met, `one step on another road: ${k.eta} s`);
  at(A); expect(k.eta < 5.3 && k.lost < 0.02, `back: ${k.eta} s`);
  for (let t = 0; t < 0.6; t += DT) at(B); expect(!k.live && !unit.order, 'the row goes on without its road');
  // the traffic: cars ahead of you on another road that you have the higher metres on, then your road becomes theirs
  const X = quietRun({ seed: 6, v: 50, lane: 2, density: { perKmLane: 8, bold: 0, speed: 1 } }), P = g.path, Q = g.net.mains.find((m) => m !== P), ps = [];
  void X; for (const c of g.traffic.cars) if (c.path === P) c.side = 1;
  const far = view(Q, 1e5, 0, 50, { x: g.phys.x, z: g.phys.z }), mine = g.view(); let ahead = 0, passed = 0;
  g.traffic.step(DT, { ...far, s: 0 }, 1, ps); g.traffic.step(DT, { ...far, s: Q.len }, 1, ps); passed += ps.length;
  for (const c of g.traffic.cars) if (c.path === P && c.s < mine.s) ahead++;
  g.traffic.step(DT, mine, 1, ps); passed += ps.length;
  expect(ahead > 0 && passed === 0, `${passed} passes counted by a change of road (${ahead} cars behind you there)`);
  return `5 s stay ${f1(5)} s; ${ahead} cars behind you on the new road, none counted`;
});
await check('waves: the HUD\'s lane bar tells where the wedge\'s cars are: three lanes shut at first, only the middle once they have moved in; a lane is always shown open', () => {
  const X = quietRun({ heat: 4, v: 60, lane: 2 }), P = g.path, U = (L, o = 0) => ({ path: P, s: g.phys.s + 200, d: P.laneCenter(L) + o, v: 40, cls: 0, order: null }), k = X.squad.rows[0];
  Object.assign(k, { kind: 'wedge', live: true, out: true, met: false, mask: 1 << 2, eta: 6, n: P.lanes, units: [U(1), U(3)] });
  const bar = () => X.hazard(g.view(), g.traffic).lanes, wide = bar(); k.units = [U(2, -1.25), U(2, 1.25)]; const shut = bar(); k.units = []; k.live = false;
  expect(wide.slice(1, 4) === '111' && wide.includes('0'), `apart: ${wide}`); expect(shut[2] === '1' && [...shut].filter((c) => c === '1').length === 1, `closed: ${shut}`);
  return `${wide} as they wait, ${shut} once closed (1: shut)`;
});
await check('waves: never on an item you could pick up, never when you are slow, never at a road\'s end', () => {
  const S = 1000, P = g.net.mains.find((m) => m.label === 'I-405 North'), A = M.ahead, item = (s, lane, gone = -1) => ({ path: P, s, lane, gone });
  expect(A.onItem([item(S, 2)], P, S + 5, 4) && !A.onItem([item(S, 2)], P, S + 5, 2) && !A.onItem([item(S, 2, 3)], P, S, 4) && !A.onItem([item(S, 2)], P, S + 20, 4), 'onItem');
  expect(A.offItems([item(S, 2)], P, S, 4, false) === S + 20 && A.offItems([item(S, 2)], P, S, 4, true) === S - 20 && A.offItems([], P, S, 4, true) === S, 'offItems');
  // the hiding strip in the game: an item where it would go, and it goes down beside it
  let X = quietRun({ v: 45, lane: 0, rules: { spikes: true } }), ahead = M.stripAhead(45), put = false;
  run(9, () => laneD(0), 45, () => { if (!put && X.far.at > C.spikes.sit - 0.03) { put = true; g.pickups.list.push({ ...(g.pickups.list[0] ?? {}), kind: 'clear', path: g.path, s: g.phys.s + ahead + 1, lane: 0, x: 0, y: 0, z: 0, born: 0, gone: -1, reached: -1, through: false, log: {} }); } return X.strips.laid > 0; });
  const k = X.strips.list.find((q) => q.live), it = g.pickups.list.find((q) => q.path === g.path && q.gone < 0 && Math.abs(q.s - k.s) < 14 && q.lane === 0);
  expect(put && k && !it, `a strip ${k ? f1(k.s - g.phys.s) : '-'} m ahead lies on an item`); g.pickups.list.length = 0;
  // real waves, every formation and strip against every item on the road as it is put down
  let laid = 0, on = 0; const seen = new Set(), T = g.traffic, add = T.addKind;
  T.addKind = function (...a) { const c = add.apply(this, a); if (c && c.path.main && a[5]) { laid++; if (A.onItem(g.pickups.list, c.path, c.s, 1 << c.lane)) on++; } return c; };
  const lay = M.Strips.prototype.lay; M.Strips.prototype.lay = function (p, s, mask, ...r) { const q = lay.call(this, p, s, mask, ...r); if (q) { laid++; seen.add(q.id); if (A.onItem(g.pickups.list, p, s, mask)) on++; } return q; };
  try { for (const heat of [4, 5]) for (const seed of [2, 9]) waves(heat, 90, seed); } finally { T.addKind = add; M.Strips.prototype.lay = lay; }
  expect(laid > 40 && on === 0, `${on} of ${laid} put down on an item`);
  // slow, and at a road's end
  const none = (o, v) => { const Y = quietRun({ heat: 4, lane: 2, v, rules: { waves: true }, ...o }); run(12, () => laneD(2), v, () => { Y.bar.bar = 4; Y.bar.lost = 0; if (o.stay) g.phys.s = Math.min(g.phys.s, o.stay); return Y.squad.waves > 0; }); return Y.squad.waves; };
  expect(none({}, 20) === 0 && none({}, 60) > 0, 'a wave at 45 mph, or none at 134 mph');
  const e = quietRun({ heat: 4, v: 60, lane: 2, rules: { waves: true } }), P2 = g.path; g.phys.placeAt(P2, P2.end - 420, P2.laneCenter(2), 60);
  run(2.5, () => laneD(2), 60, () => { e.squad.air = 0; e.bar.bar = 4; return g.path !== P2 || e.squad.waves > 0; });
  expect(e.squad.waves === 0 && e.strips.laid === 0, 'a row at the end of the road');
  return `${laid} units and strips put down, none on an item; none under 54 mph, none in a road's last metres`;
});

// ================================================================================================ 2. overhead: the searchlight
await check('the searchlight: off below Heat 4; it finds you, locks, and inside it the units close in quicker', () => {
  const L = new M.Searchlight(), p = g.net.mains.find((m) => m.label === 'I-405 North'), T = { cars: [], classes: g.traffic.classes };
  L.reset(); L.tick(DT, 3, view(p, 500, 0, 50), T, null);
  expect(L.state === 'off' && L.close === 1, `at Heat 3: ${L.state}`);
  let t = 0; for (; t < 20 && L.state !== 'locked'; t += DT) L.tick(DT, 4, view(p, 500 + 50 * t, 0, 50), T, null);
  expect(L.state === 'locked' && L.locks === 1 && L.close === C.light.close && C.light.close > 1, `Heat 4: ${L.state} after ${f1(t)} s, units x${L.close}`);
  const L5 = new M.Searchlight(); L5.reset(); let t5 = 0; for (; t5 < 20 && L5.state !== 'locked'; t5 += DT) L5.tick(DT, 5, view(p, 500 + 60 * t5, 0, 60), T, null);
  expect(L5.state === 'locked' && t5 <= t && C.light.r[5] >= C.light.r[4], `Heat 5 locks in ${f1(t5)} s (Heat 4: ${f1(t)} s)`);
  return `Heat 4: locked after ${f1(t)} s (radius ${C.light.r[4]} m); Heat 5: ${f1(t5)} s (${C.light.r[5]} m); units close x${C.light.close} inside it`;
});
await check('the searchlight: a hard weave, an underpass or a truck\'s shadow shakes it off for a while; then it hunts again', () => {
  const p = g.net.mains.find((m) => m.label === 'I-405 North'), cls = g.traffic.classes, T = { cars: [], classes: cls };
  const lock = (heat) => { const L = new M.Searchlight(); L.reset(); for (let t = 0; t < 20 && L.state !== 'locked'; t += DT) L.tick(DT, heat, view(p, 500, 0, 50), T, null); return L; };
  // a hard weave: two lanes over in a second
  let L = lock(4), d = 0, t = 0;
  for (; t < 3 && L.state === 'locked'; t += DT) { d = Math.min(7.3, d + 7 * DT); L.tick(DT, 4, view(p, 500, d, 50), T, null); }
  expect(L.state === 'lost' && L.why === 'weave' && L.close === C.light.dark && C.light.dark < 1, `after the weave: ${L.state} (${L.why})`);
  let back = 0; for (; back < 30 && L.state === 'lost'; back += DT) L.tick(DT, 4, view(p, 500, d, 50), T, null);
  expect(near(back, C.light.lost[4], 0.05) && L.state === 'hunting', `it was lost for ${f1(back)} s`);
  // a lane and a half, hard, is enough at both heats; one plain lane change is not
  const move = (heat, wide, rate) => { const Q = lock(heat); let y = 0; for (let k = 0; k < 3 && Q.state === 'locked'; k += DT) { y = Math.min(wide, y + rate * DT); Q.tick(DT, heat, view(p, 500, y, 50), T, null); } return Q.state === 'lost'; };
  for (const heat of [4, 5]) { expect(move(heat, 1.5 * M.LANE_W, 5.5), `Heat ${heat}: a hard weave of a lane and a half did not shake it`); expect(!move(heat, M.LANE_W, 4), `Heat ${heat}: one lane change shook it`); }
  // a slow drift across a lane does not shake it
  L = lock(4); d = 0; for (let k = 0; k < 4; k += DT) { d = Math.min(3.66, d + 1.2 * DT); L.tick(DT, 4, view(p, 500, d, 50), T, null); }
  expect(L.state === 'locked', `a lane change at 1.2 m/s lost it (${L.state})`);
  // a truck's shadow
  L = lock(5); const truck = { path: p, cls: 5, cop: false, s: 500, d: 3.66 }, Tt = { cars: [truck], classes: cls };
  let sh = 0; for (; sh < 3 && L.state === 'locked'; sh += DT) L.tick(DT, 5, view(p, 500, 0, 50), Tt, null);
  expect(L.state === 'lost' && L.why === 'truck' && near(sh, C.light.truck, 0.05), `beside a truck: ${L.state} (${L.why}) after ${f2(sh)} s`);
  // an underpass
  L = lock(5); const o = g.net.overpasses[0];
  const under = view(p, 500, 0, 50, { x: (o.ax + o.bx) / 2, z: (o.az + o.bz) / 2, y: o.y - 6 });
  for (let k = 0; k < 0.3 && L.state === 'locked'; k += DT) L.tick(DT, 5, under, T, g.net);
  expect(L.state === 'lost' && L.why === 'bridge', `under a bridge: ${L.state} (${L.why})`);
  expect(C.light.lost[5] < C.light.lost[4] && C.light.shake[5] > C.light.shake[4], 'at Heat 5 it is back sooner and harder to shake');
  return `a weave: lost ${f1(back)} s at Heat 4 (${C.light.lost[5]} s at Heat 5), units x${C.light.dark} meanwhile; a truck's shadow after ${f1(sh)} s; an underpass at once`;
});
await check('the searchlight in the game: at Heat 4 and 5 the units\' closing speed is the light\'s; below Heat 4 it is their own', () => {
  let X = quietRun({ heat: 3, v: 50, lane: 2, rules: { light: true } });
  run(6, () => laneD(2), 50, () => { X.bar.bar = 3; });
  expect(X.light.state === 'off' && g.traffic.cop.mul === 1, `Heat 3: ${X.light.state}, x${g.traffic.cop.mul}`);
  X = quietRun({ heat: 5, v: 70, lane: 2, rules: { light: true } }); const ev = events(X);
  run(6, () => laneD(2), 70, () => { X.bar.lost = 0; return X.light.state === 'locked'; });
  expect(X.light.state === 'locked' && g.traffic.cop.mul === C.light.close && ev.some((e) => e.e === 'light'), `Heat 5: ${X.light.state}, x${g.traffic.cop.mul}`);
  expect(g.hudNow?.pursuit?.lit ?? true, 'the HUD does not know');
  return `locked ${f1(X.t)} s into Heat 5, units x${g.traffic.cop.mul}`;
});

// ================================================================================================ 2. overhead: the jets
await check('the jets: only at Heat 5, the first 12 to 18 s in, then every 35 to 50 s, each called 3 s ahead', () => {
  const J = new M.Jets(), ev = []; J.reset(5); J.arm(0, true);
  for (let t = 0; t < 400; t += DT) { const e = J.tick(DT, t, false); if (e) ev.push({ e, t }); }
  const calls = ev.filter((x) => x.e === 'call'), booms = ev.filter((x) => x.e === 'boom');
  expect(booms.length >= 8 && (calls.length === booms.length || calls.length === booms.length + 1), `${calls.length} calls, ${booms.length} passes`);
  expect(booms[0].t >= C.jets.first[0] && booms[0].t <= C.jets.first[1] + 0.05, `the first at ${f1(booms[0].t)} s`);
  expect(booms.every((b, i) => near(b.t - calls[i].t, C.jets.warn, 0.02)), `called ${booms.map((b, i) => f2(b.t - calls[i].t))} s ahead`);
  const gaps = booms.slice(1).map((b, i) => b.t - booms[i].t);
  expect(gaps.every((x) => x >= C.jets.every[0] - 0.05 && x <= C.jets.every[1] + 0.05), `gaps ${gaps.map(f1)}`);
  const N = new M.Jets(); N.reset(5); N.arm(0, false); let any = false; for (let t = 0; t < 120; t += DT) any = !!N.tick(DT, t, false) || any;
  expect(!any, 'a pass below Heat 5');
  // a wave at its worst: they wait, and are still called 3 s ahead
  const W = new M.Jets(), wv = []; W.reset(5); W.arm(0, true); for (let t = 0; t < 60; t += DT) { const e = W.tick(DT, t, t < 30); if (e) wv.push({ e, t }); }
  expect(wv.length === 2 && wv[0].t >= 30 && near(wv[1].t - wv[0].t, C.jets.warn, 0.3), `held back by a wave: ${wv.map((x) => x.e + ' ' + f1(x.t))}`);
  return `first at ${f1(booms[0].t)} s, then every ${f1(Math.min(...gaps))} to ${f1(Math.max(...gaps))} s, each called ${C.jets.warn} s ahead; held back while a wave is at its worst`;
});
await check('the jets\' pass in the game: the radio calls it, the boom sends the traffic to the shoulders for 6 s, the units back off, nobody is hurt', () => {
  const X = quietRun({ seed: 8, heat: 5, v: 70, lane: 2, density: { perKmLane: 5, bold: 0, speed: 1 }, rules: { jets: true } }), ev = events(X);
  X.jets.next = X.t + 5;
  const mid = () => g.traffic.cars.filter((c) => c.path === g.path && !c.cop && c.s > g.phys.s + 20 && c.s < g.phys.s + 500 && Math.abs(c.d) < 3.6).length;
  let before = -1, least = 1e9, parted = 0, collisions0 = g.collisions, lineAt = -1, kicked = 0;
  run(16, () => laneD(2), () => (X.jets.open > 0 ? 80 : 70), () => {
    X.bar.lost = 0;
    if (lineAt < 0 && X.radio.id === 'jets') lineAt = X.t;
    if (!ev.some((e) => e.e === 'boom')) { before = mid(); return false; }
    if (g.traffic.parting) { parted += DT; least = Math.min(least, mid()); }
    kicked = Math.max(kicked, Math.abs(g.phys.r));
  });
  const call = ev.find((e) => e.e === 'call'), boom = ev.find((e) => e.e === 'boom');
  expect(call && boom && near(boom.t - call.t, C.jets.warn, 0.05), `call ${call?.t}, boom ${boom?.t}`);
  expect(near(lineAt, call.t, 0.05) && M.LINES.jets.from === 'Dispatch' && /^Falcon flight, cleared/.test(M.LINES.jets.text), `the radio line at ${f1(lineAt)} s`);
  expect(near(parted, C.jets.open, 0.1), `the traffic kept to the shoulders ${f1(parted)} s`);
  expect(least === 0 || least < before, `cars in the two middle lanes ahead: ${before} before, ${least} at the least`);
  expect(X.squad.air > 0 || ev.length > 0, 'no breath');
  expect(g.collisions === collisions0 && !g.over, `collisions ${g.collisions - collisions0}${g.over ? ', run over: ' + g.endReason : ''}`);
  expect(kicked < 0.5, `the boom's twitch: ${f2(kicked)} rad/s`);
  return `called at ${f1(call.t)} s ("${M.LINES.jets.from}: ${M.LINES.jets.text}"), over at ${f1(boom.t)} s; middle lanes ${before} cars -> ${least}; the road open ${f1(parted)} s`;
});

await check('the golden run: over the floor with a unit near from the call to the boom, and for 6 s each second is worth the most, the HUD\'s label too; one line after it; a slip spoils it', () => {
  const go = (v, tail) => {
    const X = quietRun({ seed: 8, heat: 5, v, lane: 2, rules: { jets: true } }), ev = events(X); X.jets.next = X.t + 4; let most = 0, secs = 0, pts = 0, other = 1; const s = () => g.score; let last = s();
    X.bar.worth = 1; const tick = X.squad.tick; X.squad.tick = function (...a) { tick.apply(this, a); this.near = tail; };
    run(14, () => laneD(2), v, () => { X.bar.lost = 0; const d = s() - last; last = s(); if (X.gold > 0) { secs += DT; pts += d; most = Math.max(most, X.worth); expect(g.hudChase().worth === X.worth, 'the HUD shows another worth'); } else other = X.worth; });
    delete X.squad.tick; return { X, ev, most, secs, pts, said: X.radio.log.filter((l) => l.id === 'outran') };
  };
  const fast = M.FLOOR_MPH[5] / MPH + 5, a = go(fast, 40), J = C.jets;
  expect(a.X.golds === 1 && a.most === C.hold.most && near(a.secs, J.open, 0.05) && a.pts > J.open * C.hold.points * 5 * C.hold.most * 0.97, `golds ${a.X.golds}, worth ${a.most} for ${f2(a.secs)} s, ${f1(a.pts)} points`);
  const boom = a.ev.find((e) => e.e === 'boom'); expect(a.said.length === 1 && near(a.said[0].t - boom.t, J.open, 0.1), `the line: ${JSON.stringify(a.said)}`);
  expect(!go(fast - 11, 40).X.golds && !go(fast, J.near + 10).X.golds && !go(fast, -1).X.golds, 'under the floor, or with nobody near, it was golden too');
  return `x${a.most} for ${f1(a.secs)} s (${Math.round(a.pts)} points), then "${M.LINES.outran.from}: ${M.LINES.outran.text}"; not under ${M.FLOOR_MPH[5]} mph, not with nobody within ${J.near} m`;
});

// ================================================================================================ 5. the radio line (its rule; the voice comes later)
await check('the radio line: at most 2 s on screen, at most one every 8 s; a heat\'s own line may cut in; one too many is dropped, not queued', () => {
  const R = new M.RadioLine(); R.reset();
  expect(R.say('block', 0) && R.id === 'block' && R.left === C.radio.show, 'the first');
  for (let t = 0; t < C.radio.show + 0.01; t += DT) R.tick(DT);
  expect(R.id === '' && !R.say('spikes', 2), 'a second inside the gap');
  expect(R.say('heat4', 2.5, true) && R.id === 'heat4', 'a heat\'s own line did not cut in');
  for (let t = 0; t < C.radio.gap - 0.05; t += DT) R.tick(DT);
  expect(!R.say('truck', 10.4), 'the gap did not start again');
  for (let t = 0; t < 0.1; t += DT) R.tick(DT);
  expect(R.say('truck', 10.6) && R.log.length === 3, `log ${R.log.map((l) => l.id)}`);
  // the jets' call is kept a place: nothing else takes the line just before it
  for (let t = 0; t < C.radio.gap + 0.1; t += DT) R.tick(DT);
  R.reserve(1); expect(!R.say('wedge', 20) && R.say('jets', 20, false, true), 'the booked line');
  for (const [id, l] of Object.entries(M.LINES)) expect(l.from && l.text && `${l.from}: ${l.text}`.length <= 48, `line ${id} is too long to read in 2 s: "${l.from}: ${l.text}"`);
  return `${Object.keys(M.LINES).length} lines, the longest ${Math.max(...Object.values(M.LINES).map((l) => `${l.from}: ${l.text}`.length))} characters`;
});

await check('the radio opens the run: Unit 12 at Heat 1 on the freeway, "surface streets" in Anaheim, once, after control; the jets are cleared by Dispatch; street spikes are "in your lane"', () => {
  let X = quietRun({ v: 30, lane: 2 }); X.opened = false; run(3, () => laneD(2), 30);
  expect(X.radio.log.length === 1 && X.radio.log[0].id === 'heat1' && near(X.radio.log[0].t, C.radio.first, 0.05), JSON.stringify(X.radio.log));
  X = quietRun({ heat: 4, v: 60, lane: 2 }); X.opened = false; run(3, () => laneD(2), 60); expect(!X.radio.log.length, 'a run that starts hotter says Heat 1\'s line');
  startStreet(M, g, { seed: 3, route: 1 }); for (let n = 0; n < 3 / DT; n++) { g.input.c.throttle = 0.5; step(g); }
  expect(g.chase.radio.log[0]?.id === 'street' && g.chase.radio.log.length === 1, JSON.stringify(g.chase.radio.log));
  const said = []; let strips = 0;
  for (let seed = 3; seed < 9; seed++) { strips += playStreet(M, g, { bot: 'average', seed, route: 1, heat: 3 }).strips; said.push(...g.chase.radio.log.map((l) => l.id)); }
  expect(strips > 0 && said.includes('lane') && !said.includes('spikes'), `on the street: ${said}`);
  expect(M.LINES.jets.from === 'Dispatch' && M.LINES.lane.text === 'Spikes in your lane.', 'the lines');
  const list = src('owner-refs/briefs/police-radio-lines-2026-12-21.md'); for (const [id, l] of Object.entries(M.LINES)) expect(list.includes(`\`${id}.mp3\` | ${l.from} | "${l.text}"`), `the owner's list of lines has another ${id}`);
  return `"${M.LINES.heat1.text}" / "${M.LINES.street.text}" ${C.radio.first} s in; the owner's list matches all ${Object.keys(M.LINES).length}`;
});
await check('Heat 3 on the radio: its first wave is a roadblock and is called one; its own line, about the spikes, comes with its first spikes', () => {
  const out = [];
  for (const seed of [1, 4]) {
    const X = quietRun({ seed, heat: 2, v: 60, lane: 2, rules: { waves: true } }), ev = []; X.bar.bar = 2.999; X.bar.since = 99; let n = 0;
    run(170, () => laneD(X.squad.next?.open ?? 2), 60, () => { g.pur.bust = 0; g.over = false; if (X.bar.heat === 3) X.bar.bar = 3.2; for (; n < X.radio.log.length; n++) { const w = X.squad.log.at(-1); ev.push([X.radio.log[n].id, w?.rows[0].kind ?? 'none', X.bar.heat]); } return ev.some((e) => e[0] === 'heat3') || X.bar.heat > 3; });
    expect(ev[0]?.[0] === 'block' && ev[0][1] === 'block', `seed ${seed}: ${JSON.stringify(ev)}`);
    expect(ev.every(([id, kind]) => id !== 'heat3' || kind === 'strip'), `seed ${seed}: the spikes' line with something else: ${JSON.stringify(ev)}`);
    out.push(ev.map((e) => e[0]).join(' '));
  }
  expect(out.some((o) => o.includes('heat3')), `the line never came: ${out}`);
  return out.join(' | ');
});
await check('a gem from the driver\'s seat never fills the windscreen: gone before the glass, no bigger than a sixth of the view at any distance; from outside it is as it was', () => {
  const G = g.drops.gems, keep = [...G.list], L = G.ready(), put = L.put, eye = { x: 0, y: 0, z: 0 }, o = { x: 0, z: 0 }; let size = 0, most = 0, last = 1e9; G.list.length = 0;
  L.put = (n, kind, x, y, z, s) => { size = s; o.x = x; o.z = z; };      // (o: the first one's place, laid at 0, 0: where the drawing counts from)
  try {
    G.lay(0, 0, 0, true).born = -9; G.frame(1, true, 0, true); const from = { x: -o.x, z: -o.z };
    const at = (m, e) => { G.list.length = 0; const q = G.lay(from.x, 0, from.z + m, true); q.big = 1.5; q.born = -9; size = 0; G.frame(1, true, 0, true, e); return size; };
    for (let m = 40; m > 0.5; m -= 0.25) { const s = at(m, eye); if (s) { most = Math.max(most, Math.atan(1.12 * s / m) * 2 * 57.3); last = m; } }
    expect(most < 9, `up to ${f1(most)} degrees high`); expect(last > 3, `still there at ${last} m`); expect(at(4, null) === at(40, null) && at(40, eye) === at(40, null), 'changed from outside, or far off');
  } finally { L.put = put; G.list.length = 0; G.list.push(...keep); }
  return `at most ${f1(most)} degrees high, gone ${last} m from the eye`;
});
await check('nobody is too slow while the nitro burns: no meter, no toast, no grace running; after it the rule is back', () => {
  const X = quietRun({ heat: 3, v: 20, lane: 2, floor: true }); g.pur.t = 40; g.notices.length = 0; g.pur.under = 0; g.pur.bust = 0;
  run(2, () => laneD(2), 20, () => { X.burn.left = 1; X.burn.link = 0; g.phys.vx = Math.min(g.phys.vx, 20); return false; }, { gas: 0 });
  expect(g.pur.bust === 0 && g.pur.under === 0 && !g.notices.some((n) => /slow|busted/i.test(n.text)) && g.floorState.grace === -1, `burning at 45 mph: meter ${g.pur.bust}, ${JSON.stringify(g.notices)}`);
  X.burn.left = 0; run(M.FLOOR_GRACE_S[3] + 1, () => laneD(2), 20); expect(g.pur.bust > 0 && g.notices.some((n) => /^Hold \d+\+ mph · Too slow/.test(n.text)), 'the rule did not come back');
  return `2 s at 45 mph under a floor of ${M.FLOOR_MPH[3]} with the nitro on: nothing; without it the meter fills`;
});
await check('a red light that holds you is no time to be caught: on the rims with a unit on you the meter does not rise, a repeat hider\'s neither', () => {
  startStreet(M, g, { seed: 3, route: 1 }); const X = g.chase, S = g.streetChase; X.rules.waves = false; let wait = true;
  Object.defineProperty(S, 'waiting', { get: () => wait, set() {}, configurable: true }); g.pur.t = 30;
  const go = (cap) => { g.pur.bust = 1; let up = 0; X.tyres.reset(); X.tyres.hit(4, cap); for (let n = 0; n < 1 / DT; n++) { const b = g.pur.bust; const c = g.traffic.cops[0]; if (c) { c.path = g.path; const w = g.path.at(Math.max(1, g.phys.s - 8), g.phys.d); c.x = w.x; c.z = w.z; c.y = g.phys.y; } g.pursuitTick(DT, g.view()); if (g.pur.bust > b) up += g.pur.bust - b; } return up; };
  const held = go(0), hider = go(5); wait = false; const free = go(0);
  expect(held === 0 && hider === 0, `it rose ${f2(held)} / ${f2(hider)} at the red`); expect(free > 0.2, `and not on a green either: ${f2(free)}`);
  return `at the red 0, on the green +${f2(free)} in a second`;
});
await check('a called SWAT wall shuts the far left lane in the Heat card until you are past it, alone and with a roadblock\'s lanes at once', () => {
  const X = quietRun({ heat: 5, v: 60, lane: 2 }), p = g.path, W = X.wall, V = g.view(), was = [W.next, X.squad.shut, Object.getOwnPropertyDescriptor(X.squad, 'next')]; let w = null, row = null;
  W.next = () => w; Object.defineProperty(X.squad, 'next', { configurable: true, get: () => row, set() {} }); X.squad.shut = () => row.mask;
  const at = (m) => ({ s: V.s + m, called: true }), block = (m, mask) => ({ kind: 'block', mask, eta: m / V.v, units: [{ path: p, s: V.s + m }] }), all = '1'.repeat(p.lanes), open = (...i) => [...all].map((c, k) => (i.includes(k) ? '0' : c)).join(''), one = '1'.padEnd(p.lanes, '0');
  const say = () => { const z = X.hazard(V, g.traffic); return z && `${z.kind} ${z.lanes}`; }, got = {};
  try {
    w = at(900); got.far = say(); w = at(200); got.near = say(); const m = (1 << p.lanes) - 1;
    row = block(150, m & ~1 & ~4); w = at(200); got.together = say(); w = at(700); got.later = say(); w = null; got.past = say();
    row = null; w = { ...at(200), called: false }; got.quiet = say();
  } finally { W.next = was[0]; X.squad.shut = was[1]; delete X.squad.next; if (was[2]) Object.defineProperty(X.squad, 'next', was[2]); }
  expect(got.far === `swat ${one}` && got.near === `swat ${one}` && got.together === `block ${open(2)}` && got.later === `block ${open(2)}` && got.past === `block ${open(0, 2)}` && !got.quiet, JSON.stringify(got));
  return JSON.stringify(got);
});
await check('the HUD: the heat label carries the second\'s worth; one set of the chase\'s styles, the siren still under reduced motion, the pips pulse at Heat 5 only', () => {
  const css = src('src/ui/styles.css'), hud = src('src/ui/HUD.tsx'), n = (r) => (css.match(r) ?? []).length;
  expect(/x\$\{pu\.worth\.toFixed\(1\)\}/.test(hud) && !/Speed up:/.test(hud) && /\+ mph!/.test(hud), 'the label');
  expect(n(/^\.heat-haz \{/gm) === 1, 'the block is in more than once');
  expect(css.includes('@media (prefers-reduced-motion: reduce) { .hud-siren, .hud-heat[data-heat="5"] .heat-pips i.on { animation: none; } }'), 'reduced motion');
  expect(n(/animation: heat-pulse/g) === 1 && css.includes('.hud-heat[data-heat="5"] .heat-pips i.on { animation: heat-pulse'), 'the pulse');
  return 'x1.0 to x5.0 beside the clock';
});

// ================================================================================================ Anaheim's streets: the same ladder, scaled
await check('the streets: the same ladder: one unit, two, three, four at Heat 5; spikes from Heat 3, the truck and the light from Heat 4, the jets at Heat 5; a free lane at every row', () => {
  const S = C.street, sum = { rows: 0, strips: 0, trucks: 0, jets: 0, locks: 0, cans: 0, most: [0, 0, 0, 0, 0, 0] }, done = [];
  for (const heat of [1, 3, 5]) for (const route of [0, 1]) for (const seed of [3, 8]) {
    const r = playStreet(M, g, { bot: 'average', seed, route, heat });
    expect(r.noWay === 0, `Heat ${heat}, route ${route}, seed ${seed}: ${r.noWay} rows with no free lane`);
    expect(r.fast === 0, `${r.fast} radio lines inside 8 s`);
    r.most.forEach((n, h) => { sum.most[h] = Math.max(sum.most[h], n); });
    for (const e of r.ev) if (e[1] === 'row') { const h = Math.max(...[1, 2, 3, 4, 5].filter((k) => k === heat || (r.h[k] && r.h[k] <= e[0]))); expect(h >= (e[2] === 'truck' ? S.truck.from : S.spikes.from), `a ${e[2]} at Heat ${h}`); }
    sum.rows += r.rows; sum.strips += r.strips; sum.trucks += r.trucks; sum.jets += r.jets; sum.locks += r.locks; sum.cans += r.cans; done.push(r.end);
  }
  for (let h = 1; h <= 5; h++) expect(sum.most[h] <= S.units[h] + 1 + (h > 1 ? 1 : 0), `Heat ${h}: ${sum.most[h]} units`);
  expect(sum.strips > 0 && sum.trucks > 0 && sum.locks > 0 && sum.jets > 0 && sum.cans > 0, JSON.stringify(sum));
  return `${done.length} chases (${[...new Set(done)].join(', ')}): ${sum.strips} strips, ${sum.trucks} trucks, ${sum.jets} jet passes, ${sum.locks} locks of the light, ${sum.cans} nitro; units at most ${sum.most.slice(1).join('/')} (a truck in front counted)`;
});
await check('the streets: spikes take the speed to about 20 mph for 3 s and the tyres come back; nitro gives a small push and lets go at a red light', () => {
  startStreet(M, g, { seed: 3, route: 1 }); const X = g.chase; X.rules.waves = false;
  const hold = (secs, th) => { for (let n = secs / DT; n > 0; n--) { g.city.time = 3; g.city.traffic.partT = 0; g.traffic.cars.length = 0; g.traffic.cops.length = 0; g.input.c.steer = 0; g.input.c.throttle = th; g.input.c.brake = 0; step(g); } };
  hold(3, 0.7); const v0 = g.phys.vx; X.tyres.hit(C.street.spikes.flat); hold(2.6, 1); const flat = g.phys.vx; hold(0.6, 1);
  expect(flat * MPH < C.street.spikes.mph + 6 && X.tyres.flat === 0, `${f1(v0 * MPH)} -> ${f1(flat * MPH)} mph, ${X.tyres.flat} s left`);
  X.burn.reset(); X.fired = g.phys.vx; X.burn.fire(C.street.nitro.burn);
  Object.defineProperty(g.streetChase, 'braking', { value: true, configurable: true }); hold(DT, 1);
  expect(X.burn.left === 0, 'it burned on at a red light');
  return `${f1(v0 * MPH)} mph -> ${f1(flat * MPH)} mph on the rims`;
});

// ================================================================================================ Founders' Road
await check('Founders\' Road still asks for one run of 4:00 that has reached Heat 5; a run that cooled to Heat 4 since still counts', () => {
  expect(M.FOUNDERS.chaseSecs === 240 && M.FOUNDERS.chaseHeat === 5, `${M.FOUNDERS.chaseSecs} s at Heat ${M.FOUNDERS.chaseHeat}`);
  // the game reports the run's time with the highest heat it has reached
  const X = quietRun({ heat: 5, v: 70, lane: 2 }), calls = []; g.progress.chase = (t, heat) => { calls.push([t, heat]); };
  run(14, () => laneD(2), 72, () => X.heat < 5); run(1, () => laneD(2), 72);
  expect(X.heat === 4 && calls.length > 100 && calls[calls.length - 1][1] === 5, `cooled to Heat ${X.heat}; the game reported Heat ${calls[calls.length - 1][1]}`);
  const Y = quietRun({ heat: 1, v: 30, lane: 2 }), low = []; g.progress.chase = (t, heat) => { low.push(heat); };
  run(3, () => laneD(2), 30); expect(low.every((h) => h === 1) && Y.heat === 1, 'a run at Heat 1 reported more');
  // progress.ts keeps the longest such run
  const store = new Map(); globalThis.localStorage ??= { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); } };
  const P = new M.Progress();
  P.chase(300, 4); expect(P.founders().chase === 0, 'a run that never reached Heat 5 counted');
  P.chase(239.5, 5); expect(!P.founders().chaseDone && P.founders().chaseText === 'Heat 5 chase 3:59 / 4:00', P.founders().chaseText);
  P.chase(240, 5); expect(P.founders().chaseDone, 'four minutes did not do it');
  P.chase(100, 5); expect(P.founders().chase === 240, 'a shorter run replaced it');
  // its sentence no longer says "two minutes in"
  const ui = src('src/ui/progress.tsx'), prog = src('src/game/progress.ts');
  expect(!/two minutes in/.test(ui) && !/reaches 5 at 2:00/.test(prog), 'the old sentence is still there');
  expect(/there in about a minute/.test(ui), 'the new sentence is not there');
  return `4:00 in one run that has reached Heat 5 ("${P.founders().chaseText}")`;
});
await check('the menu no longer promises the old 30-second steps', () => {
  const app = src('src/ui/App.tsx');
  expect(!/every 30 s/.test(app), 'App.tsx still says "every 30 s"');
  const m = /className="heat-one">([^<]+)</.exec(app);
  expect(m && /Heat 5/.test(m[1]), `the Pursuit tile says "${m?.[1]}"`);
  return `"${m[1]}"`;
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
