// Locked In can be felt (owner, 2026-12-28): the real physics and the real contacts in Node, the same thing done with it and without. The wheel answers
// quicker and turns the car harder, in the rain nothing slides, a brush with a car or a barrier costs a little speed and no line; and it
// is never faster or stronger: the same pull and the same top speed.
//   node tests/locked-in.mjs        about 5 s
import { DT, MPH, bundle, load, makeGame, startRun, step } from './max-heat-sim.mjs';
await bundle(); const M = await load(), g = await makeGame(M), p = g.phys;
let bad = 0; const say = (ok, t) => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${t}`); if (!ok) bad++; };
const road = g.net.mains.find((m) => m.label === 'CA-91 East');
function set(on, mph, { rain = 1, lane = 2, handling = 0.15 } = {}) {
  startRun(M, g, { seed: 3, start: 'CA-91 East', v: mph / MPH, lane }); g.traffic.level = { perKmLane: 0, bold: 0 }; g.traffic.clear(); g.traffic.addKind = () => null; for (const k of Object.keys(g.chase.rules)) g.chase.rules[k] = false;
  g.pickups.list.length = 0; g.pickups.tick = () => null; g.pur.spawnT = 999; g.floorRule = false; g.env.grip = rain; p.handling = handling; p.lock = 0; g.fx.reset(); g.gripBoost = 1;
  p.placeAt(road, 13000, road.laneCenter(lane), mph / MPH); if (on) { g.held = 'grip'; g.tryAbility(); }
}
const run = (s, f) => { for (let i = 0; i < s / DT; i++) { g.over = false; g.pur.bust = 0; f?.(i * DT); step(g); } };
const rel = () => { const r = p.psi - road.heading(p.s); return Math.atan2(Math.sin(r), Math.cos(r)); };
const x2 = (a, b) => `${a} without, ${b} with it`;
// how long half a stick takes to move it one lane across
const cross = (on, mph, o) => { set(on, mph, o); const d0 = p.d; let t = 0, slip = 0; while (Math.abs(p.d - d0) < 3.66 && t < 5) { run(DT, () => { g.input.c.steer = 0.6; g.input.c.throttle = 0.6; }); slip = Math.max(slip, Math.abs(Math.atan2(p.vy, p.vx))); t += DT; } g.input.c.steer = 0; return { t, slip: slip * 57.3 }; };
for (const mph of [100, 180, 250]) { const a = cross(false, mph), b = cross(true, mph); say(b.t < a.t * 0.9, `one lane across at ${mph} mph: ${x2(a.t.toFixed(2) + ' s', b.t.toFixed(2) + ' s')}`); }
// the wheel flung about in the rain on Simulation, on the gas
{ const wag = (on) => { set(on, 140, { rain: 0.72, handling: 0.9 }); let slip = 0; run(3.5, (t) => { g.input.c.throttle = 1; g.input.c.steer = t < 0.6 ? 0.9 : t < 1.3 ? -0.9 : t < 1.7 ? 0.7 : 0; slip = Math.max(slip, Math.abs(Math.atan2(p.vy, p.vx)) * 57.3); }); g.input.c.steer = 0; return slip; };
  const a = wag(false), b = wag(true); say(b < 5, `the wheel flung left and right in the rain at 140 mph, Simulation: the car stands ${x2(a.toFixed(1) + '°', b.toFixed(1) + '°')} across its way at most`); }
// a brush with a car beside it, its rear corner
const rub = (on) => { set(on, 160); const T = g.traffic; T.spawnFast(road, p.s + 60, p.vx - 5); const c = T.cars[0]; c.lane = c.from = c.to = 3; c.s = c.ps = p.s + 7; c.d = c.pd = p.d + 1.75; c.v = c.v0 = p.vx - 5; c.off = true; const v0 = p.vx; let most = 0, touched = 0; const d0 = p.d;
  run(2, () => { if (!(c.hitT > 0)) { c.d = c.pd = p.d + 1.75; c.v = p.vx - 5; } g.input.c.throttle = 0.3; g.input.c.steer = 0; if (g.traffic.contacts[0]?.car === c && c.touched > 0) touched = 1; most = Math.max(most, Math.abs(rel()) * 57.3); }); return { most, lost: (v0 - p.vx) * MPH, d: p.d - d0, touched: c.hitT > 0 || touched }; };
{ const a = rub(false), b = rub(true); say(b.touched && a.touched && b.most < 6 && b.most < a.most && b.lost < 15, `a brush with a car at 160 mph: turned ${x2(a.most.toFixed(1) + '°', b.most.toFixed(1) + '°')}; speed lost ${x2(a.lost.toFixed(0) + ' mph', b.lost.toFixed(0) + ' mph')}`); }
const wall = (on) => { set(on, 160, { lane: road.lanes - 1 }); p.psi -= 0.07; let most = 0; const v0 = p.vx; run(2, () => { g.input.c.throttle = 0.5; g.input.c.steer = 0; most = Math.max(most, Math.abs(rel()) * 57.3); }); return { lost: (v0 - p.vx) * MPH, most }; };
{ const a = wall(false), b = wall(true); say(b.most < 8 && b.lost < a.lost && b.lost < 15, `into the barrier at a shallow angle at 160 mph: speed lost ${x2(a.lost.toFixed(1) + ' mph', b.lost.toFixed(1) + ' mph')}; ${b.most.toFixed(1)}° off straight at most`); }
// never faster, never stronger
{ const pull = (on, from) => { set(on, from); run(4.5, () => { g.input.c.throttle = 1; }); return p.vx * MPH; }; for (const from of [60, 150, 205])      // (from 60 the tyres' grip decides, as it always has: x1.35)
    { const a = pull(false, from), b = pull(true, from); say(b <= a + (from < 100 ? 4 : 0.3), `full gas for 4.5 s from ${from} mph: ${x2(a.toFixed(1), b.toFixed(1))} mph`); } }
{ set(true, 120); run(5.5); say(p.lock === 0 && g.gripBoost === 1, 'after its 5 s the car is as it was'); }
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
