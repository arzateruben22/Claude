// The SWAT wall at Heat 5 (owner, 2026-12-27: "for level 5 heat, let's make it where a swat team appears on the outer left side
// barricading as a swat team every mile or so to make the game mode harder and if they bump into it, game over"): its rules, one by
// one, in the real game without a browser (tests/max-heat-sim.mjs). What it looks like: tests/swat-wall-look.mjs.
//   node tests/swat-wall.mjs [--only=<words of a check's name>] [--nobuild]
// The bots' runs with it and without: tests/max-heat-runs.mjs [--off=swat].
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DT, MPH, bundle, load, makeGame, startRun, startStreet, step } from './max-heat-sim.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), MILE = 1609.344;
const only = (process.argv.find((a) => a.startsWith('--only=')) ?? '').slice(7).toLowerCase();
if (!process.argv.includes('--nobuild')) await bundle();
const M = await load(), g = await makeGame(M), W = M.CHASE.swat;
let pass = 0, fail = 0;
const check = async (name, fn) => {
  if (only && !name.toLowerCase().includes(only)) return;
  try { const note = await fn(); pass++; console.log(`  PASS  ${name}${note ? `: ${note}` : ''}`); }
  catch (e) { fail++; console.log(`  FAIL  ${name}: ${e.message}`); }
};
const expect = (c, msg) => { if (!c) throw new Error(msg); };
const f1 = (x) => x.toFixed(1), f2 = (x) => x.toFixed(2), clamp = (x, a, b) => (x < a ? a : x > b ? b : x), src = (f) => readFileSync(join(root, f), 'utf8');
const NONE = { perKmLane: 0, bold: 0, speed: 1 }, MAINS = g.net.mains.filter((p) => p.lanes >= 4);

// a chase at Heat 5 that nothing ends: the car held in its lane at its speed, the police never lose it
function chase({ seed = 5, start = 'I-5 North', at = 0.05, v = 78, lane = 2, density = NONE, rules = { swat: true }, heat = 5 } = {}) {
  startRun(M, g, { seed, start, at, heat, v, lane, density }); g.floorRule = false;
  const X = g.chase; for (const k of Object.keys(X.rules)) X.rules[k] = rules === true || !!rules[k];
  X.goSix = () => {};      // (Heat 5 is what is measured here; Unstoppable Heat has parked police and sooner walls, unstoppable-heat.mjs)
  return X;
}
function hold(v, lane) { const X = g.chase; g.pur.bust = 0; X.bar.lost = 0; X.tyres.reset(); const at = g.path.laneCenter(Math.min(lane, g.path.lanes - 1)), d = Math.max(g.phys.d - 6 * DT, Math.min(g.phys.d + 6 * DT, at)); g.phys.placeAt(g.path, g.phys.s, Math.abs(at - d) < 0.1 ? at : d, v); Object.assign(g.input.c, { steer: 0, throttle: 0, brake: 0 }); }
// `miles` of it on rails, `each` after every step; `lane`: the one it is in, or (a function) the one it goes to, at 6 m/s
function rails(miles, v, lane, each) { const p = g.path, end = Math.min(p.end - 750, g.phys.s + miles * MILE), s0 = g.phys.s; while (g.phys.s < end && !g.over && g.path === p) { hold(v, typeof lane === 'number' ? lane : lane()); step(g); if (each?.()) break; } return (g.phys.s - s0) / MILE; }

// ================================================================================================ where, and how often
await check('spacing: about every mile over 20 miles, 0.9 to 1.2 from one to the next wherever the road has room, never the same spots', () => {
  const rows = [], gaps = []; let spots = [], spotsSame = 0, spotsAll = 0;
  for (const [start, at] of [['I-5 North', 0.05], ['I-5 South', 0.3], ['CA-91 East', 0.05], ['CA-91 West', 0.4], ['I-405 North', 0.05]]) for (const seed of [5, 6]) {
    const X = chase({ start, at, seed }), far = rails(20, 78, 2);
    expect(!g.over, `the run ended: ${g.endReason}`);
    const L = X.wall.log, a = L.slice(1).map((l) => l.after / MILE); gaps.push(...a); rows.push(`${start} ${L.length} in ${f1(far)} mi`); spots.push(L.map((l) => Math.round(l.s)));
    if (seed === 6) { const [p, q] = spots.slice(-2), same = q.filter((s) => p.some((k) => Math.abs(k - s) < 13)).length; spotsSame += same; spotsAll += q.length; }
    const every = far / L.length; expect(every > 0.85 && every < 1.45, `${start}: one every ${f2(every)} miles`);
  }
  expect(spotsSame <= spotsAll * 0.35, `${spotsSame} of ${spotsAll} at the very spots of the other run from the same place`);
  gaps.sort((a, b) => a - b); const inside = gaps.filter((x) => x >= W.every[0] - 0.001 && x <= W.every[1] + 0.001).length / gaps.length, close = gaps[0], mid = gaps[gaps.length >> 1];
  expect(close > 0.77, `two only ${f2(close)} miles apart`); expect(inside >= 0.6 && mid <= W.every[1], `${Math.round(inside * 100)}% within ${W.every} miles, the middle one ${f2(mid)}`);
  return `${rows.join(', ')}; ${Math.round(inside * 100)}% within 0.9 to 1.2, the middle one ${f2(mid)}, 9 in 10 under ${f2(gaps[Math.floor(gaps.length * 0.9)])}, none under ${f2(close)}, the longest ${f2(gaps.at(-1))}; ${spotsSame} of ${spotsAll} at the very spots of another run from the same place`;
});
await check('place: from the barrier on the left over the shoulder into the far left lane, the lane beside it wholly free; 4 lanes or more, no ramp, bridge, bend, crest or overpass there', () => {
  let n = 0; const X = g.chase, why = {};
  for (const p of g.net.mains) for (let s = 100; s < p.end; s += 60) { const w = X.wall.fit(p, s, g.net); why[w || 'fit'] = (why[w || 'fit'] ?? 0) + 1; if (w) continue; n++;
    expect(p.lanes >= 4 && p.edgeL - p.paveL > 2, `${p.label}: ${p.lanes} lanes`);
    const a = p.wallL, b = p.edgeL + W.wide; expect(b <= p.edgeL + p.laneWidth - 0.4 && b - a > 5, `${p.label} ${Math.round(s)}: ${f2(b - a)} m wide, its right side ${f2(p.edgeL + p.laneWidth - b)} m from the next lane`);
    for (const j of [...p.out, ...p.inc]) expect(Math.abs(j.s - s) > W.clear.right - W.long, `${p.label} ${Math.round(s)}: a ramp ${Math.round(j.s - s)} m off`);
    expect(s + W.clear.end < p.end, 'the road ends'); }
  for (const p of g.net.paths) if (!p.main) expect(X.wall.fit(p, p.len / 2, g.net), `one may stand on ${p.label}`);
  for (const k of ['ramp', 'bridge', 'bend', 'crest', 'over', 'end', 'road', 'edge']) expect(why[k] > 0, `nothing refused for: ${k}`);
  return `${n} places of ${Object.values(why).reduce((a, b) => a + b, 0)} tried; refused: ${Object.entries(why).filter(([k]) => k !== 'fit').map(([k, v]) => `${k} ${v}`).join(', ')}`;
});

// ================================================================================================ the call
await check('sight: called at least 4 s ahead at 175 and 250 mph (a second earlier under 40 frames a second), on the radio, with nothing in the way of seeing it from there on', () => {
  const rows = [];
  for (const [mph, fps] of [[175, 60], [250, 60], [175, 30], [250, 30], [60, 60]]) {
    const X = chase({ start: 'CA-91 East', at: 0.1, seed: 9, v: mph / MPH }), calls = []; g.fps = fps; const on = X.on; X.on = (e, i) => { on(e, i); if (e === 'swat') { const w = X.wall.next(g.view()), p = g.path, m = w.s - g.phys.s; let seen = 1; for (let M0 = (fps < 40 ? 5 : 4) * g.phys.vx; M0 > 40; M0 -= 40) { const S0 = w.s - M0, y = p.height(S0) + 1.1; for (let q = 20; q < M0; q += 20) if (p.height(S0 + q) > y + (p.height(w.s) + 2 - y) * q / M0) seen = 0; } calls.push({ secs: m / g.phys.vx, seen, m }); } };
    rails(mph < 100 ? 4 : 9, mph / MPH, 2); g.fps = 0; X.on = on;
    const lines = X.radio.log.filter((l) => l.id === 'wall').length, least = Math.min(...calls.map((c) => c.secs));
    expect(calls.length >= 3 && lines === calls.length, `${mph} mph: ${calls.length} called, ${lines} said`);
    expect(least >= 4 + (fps < 40 ? 1 : 0) - 0.02 && calls.every((c) => c.seen), `${mph} mph at ${fps} frames: ${calls.map((c) => f1(c.secs) + (c.seen ? '' : ' hidden')).join(', ')} s`);
    rows.push(`${mph} mph${fps < 60 ? ` at ${fps} frames` : ''} ${f1(least)} s (${Math.round(calls[0].m)} m)`);
  }
  return rows.join(', ');
});
await check('the HUD: from the call on it is what comes next, with its own lane shut and those of a row met within 4 s of it, until you are past', () => {
  const X = chase({ seed: 3 }), seen = { n: 0, gone: 0 };
  rails(3, 78, 2, () => { const z = X.hazard(g.view(), g.traffic), w = X.wall.next(g.view()); if (z?.kind === 'swat') { seen.n++; expect(w?.called && z.lanes === '1'.padEnd(g.path.lanes, '0') && z.left, `${z.lanes} ${z.left}`); } else if (w?.called && w.s > g.phys.s) seen.gone++; });
  expect(seen.n > 300 && !seen.gone, `${seen.n} steps shown, ${seen.gone} missing`); return `${f1(seen.n * DT)} s shown in 3 miles`;
});

// ================================================================================================ touch it
const wallAhead = (m, o) => { const X = chase({ start: 'CA-91 East', at: 0.1, ...o }), p = g.path; let s = g.phys.s + 300; while (X.wall.fit(p, s, g.net)) s += 25; X.wall.arm(true); const w = X.wall.put(X.wall.list[0], p, s, 0, s - g.phys.s); return { X, w, p, s0: s - m }; };
// straight down the road at `d` from `from` to `to` metres of the wall's front, `dt` a step; true when it ended the run
// (nobody else on the road: once in some thirty runs of this a patrol SUV had come up in the way of a pass)
const straight = (w, p, d, v, dt, drift = 0) => { g.traffic.clear(); g.over = false; g.endReason = ''; g.walled = false; g.phys.placeAt(p, w.s - 30 - v * dt * Math.random(), d, v); w.hit = w.passed = false; w.gap = 99; let D = d; for (let i = 0; g.phys.s < w.s + W.long + 12 && !g.over && i < 4000; i++) { D += drift * dt; g.phys.placeAt(p, g.phys.s, D, v); Object.assign(g.input.c, { steer: 0, throttle: 0.3, brake: 0 }); g.pur.bust = 0; g.simulate(dt); g.time += dt; } return g.over; };
await check('touch: at 60 to 300 mph, at 120 and at 30 steps a second, every touch of its front, its corner or its side ends the run; half a metre clear never does', () => {
  const { w, p } = wallAhead(30, {}), half = M.SPEC.halfW, right = w.d + w.wid / 2; let hits = 0, clear = 0;
  for (let mph = 60; mph <= 300; mph += 20) for (const dt of [DT, 1 / 30]) {
    for (const d of [w.d - 1.5, w.d, w.d + 1, right - 0.5, right + half - 0.12, right + half - 0.04]) { expect(straight(w, p, d, mph / MPH, dt), `${mph} mph, ${f2(d - half - right)} m into it, ${Math.round(1 / dt)} steps: nothing`); expect(g.endReason === 'Stopped by SWAT', g.endReason); hits++; }
    expect(straight(w, p, right + half + 0.75, mph / MPH, dt, -Math.min(8, mph / MPH * 0.12)), `${mph} mph into its side: nothing`); hits++;
    for (const d of [right + half + 0.5, right + half + 0.75, p.laneCenter(1), p.laneCenter(2)]) { expect(!straight(w, p, d, mph / MPH, dt), `${mph} mph, ${f2(d - half - right)} m clear, ${Math.round(1 / dt)} steps: ended (${g.endReason})`); clear++; }
  }
  return `${hits} touches, all ended it; ${clear} passes, none did`;
});
await check('touch: the car stops dead (not through it), on Easy too, once; nobody of the team is reached', () => {
  const rows = [];
  for (const mph of [60, 175, 300]) {                              // (1 m behind its front the first shields stand)
    const { w, p } = wallAhead(30, {}); g.diff = { ...g.diff, forgiving: true }; g.over = false; g.walled = false; let ends = 0; const base = g.endRun; g.endRun = (why) => { ends++; g.over = true; g.endReason = why; };
    g.phys.placeAt(p, w.s - 25, w.d + 0.4, mph / MPH); let most = -99; Object.assign(g.input.c, { steer: 0, throttle: 1, brake: 0 });
    for (let i = 0; i < 1.5 / DT; i++) { g.input.c.throttle = g.over ? 0 : 1; step(g); most = Math.max(most, g.phys.s + M.SPEC.halfL - w.s); }
    g.endRun = base; expect(ends === 1 && g.endReason === 'Stopped by SWAT', `${mph} mph: ended ${ends} times (${g.endReason})`); expect(most < 0.75 && Math.abs(g.phys.vx) < 2, `${mph} mph: ${f2(most)} m into it, still at ${f1(g.phys.vx * MPH)} mph`); rows.push(`${mph} mph: ${f2(Math.max(0, most))} m into the steel, ${f1(Math.abs(g.phys.vx) * MPH)} mph after 1.5 s`);
  }
  return rows.join(', ');
});
// (what a crash there looks like: src/game/pursuit/wreck.ts. The team's shields stand 1.02 m behind the front's face, the front is 0.42 m deep)
const lie = (p) => { let r = g.phys.psi - p.heading(g.phys.s); r = Math.atan2(Math.sin(r), Math.cos(r)); return r; };
await check('the crash, driven into its front at 60 to 250 mph: nose down against a barrier that gives 0.25 to 0.5 m and stays short of the shields, back out of it a little, its tail round by 10 to 20 degrees, the same every time', () => {
  const rows = []; let nods = 0; const nod = g.car.nod; g.car.nod = (k) => { nods += k; };
  for (const mph of [60, 120, 175, 250]) for (const off of [-0.6, 0.4, 2.6]) { const seen = [];
    for (let again = 0; again < 2; again++) {
      const { w, p } = wallAhead(30, {}); nods = 0; g.over = false; g.walled = false; g.phys.placeAt(p, w.s - 12, w.d + off, mph / MPH); Object.assign(g.input.c, { steer: 0, throttle: 1, brake: 0 });
      let most = -99, last = 0, give = 0, t = -1; for (let i = 0; i < 1.2 / DT + 60 && t < 1.2; i++) { step(g); if (g.over) { t += t < 0 ? 1 : DT; most = Math.max(most, g.phys.s + M.SPEC.halfL - w.s); give = Math.max(give, g.wreck.give); last = g.phys.s + M.SPEC.halfL - w.s; } }
      const yaw = lie(p) * 57.3, W2 = g.wreck; expect(W2.on && !W2.side, `${mph} mph, ${off} m off its middle: not a hit of its front`); expect(give > 0.24 && give < 0.5 && give * 1.06 + 0.42 < 1.0, `${mph} mph: the barrier gives ${f2(give)} m`);
      expect(yaw > 10 && yaw < 20, `${mph} mph: its tail round ${f1(yaw)} degrees`); expect(most - last > 0.15 && most - last < 0.6 && last < 0.05, `${mph} mph: back ${f2(most - last)} m, its nose at ${f2(last)} m`); expect(nods > 0.9, `${mph} mph: the nose down by ${f2(nods)}`); seen.push(`${f2(give)} ${f1(yaw)} ${f2(last)}`); if (!again && off === 0.4) rows.push(`${mph} mph: gives ${f2(give)} m, back ${f2(most - last)} m, round ${f1(yaw)} degrees`);
    }
    expect(seen[0] === seen[1], `${mph} mph: ${seen.join(' and ')}`); }
  g.car.nod = nod; return rows.join(', ');
});
await check('the crash, brushed along its side at 100 to 250 mph, anywhere along it: the nose turns into the wall, it slides along the barriers and stands before they end within a second, never through them', () => {
  const rows = [];
  for (const mph of [100, 175, 250]) for (const at of [2.5, 8, 14, 19, 23]) {
    const { w, p } = wallAhead(30, {}), face = w.d + w.wid / 2; g.over = false; g.walled = false; g.phys.placeAt(p, w.s + at - M.SPEC.halfL, face + M.SPEC.halfW - 0.05, mph / MPH); Object.assign(g.input.c, { steer: 0, throttle: 1, brake: 0 });
    let t = 0, deep = 0, slid = 0, last = 0, stood = -1; for (let i = 0; i < 1.5 / DT; i++) { step(g); if (!g.over) continue; t += DT; const r = lie(p); deep = Math.max(deep, face - (g.phys.d - M.SPEC.halfW * Math.cos(r) - M.SPEC.halfL * Math.sin(r))); last = g.phys.s; if (stood < 0 && Math.abs(g.phys.vx) < 2) stood = t; if (t < DT * 1.5) slid = g.phys.s; }
    expect(g.over && g.wreck.side, `${mph} mph at ${at} m along it: ${g.over ? 'taken for its front' : 'not touched'}`); const yaw = lie(p) * 57.3, end = last - w.s;
    expect(end < W.long, `${mph} mph at ${at} m: its middle stands ${f1(end)} m along a wall ${W.long} m long`); expect(stood > 0 && stood < 1, `${mph} mph at ${at} m: still rolling after ${f1(stood)} s`); expect(deep < 0.25, `${mph} mph at ${at} m: ${f2(deep)} m into it`); expect(yaw > 7 && yaw < 20, `${mph} mph at ${at} m: turned ${f1(yaw)} degrees`);
    if (at === 8) rows.push(`${mph} mph, touched 8 m along: ${f1(last - slid)} m on, its middle ${f1(end)} m along, turned in ${f1(yaw)} degrees, stands after ${f2(stood)} s`);
  }
  return rows.join('; ');
});
// (the two boxes, how far they are in each other, m)
const inside = (a, b) => { let m = 9; for (const h of [a.h, a.h + Math.PI / 2, b.h, b.h + Math.PI / 2]) { const x = Math.sin(h), z = Math.cos(h), r = (o) => Math.abs(Math.sin(o.h) * x + Math.cos(o.h) * z) * o.l + Math.abs(Math.sin(o.h) * z - Math.cos(o.h) * x) * o.w; m = Math.min(m, r(a) + r(b) - Math.abs((a.x - b.x) * x + (a.z - b.z) * z)); } return m; };
await check('the crash, sliding at any angle (0 to 180 degrees, either way round) at 15, 30 and 70 m/s into its front, its side and, the wrong way, its far end: nothing jumps from one step to the next (heading 5 degrees, place 0.3 m past where its speed takes it), an end is an end, and none of the car is over 0.65 m in (the front gives 0.42 m, the first shields stand 1.02 m behind it)', () => {
  const l = M.SPEC.halfL, b = M.SPEC.halfW, bad = []; let turn = 0, jump = 0, deep = 0, n = 0; const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  for (const where of ['front', 'corner', 'side', 'far end']) for (const deg of [0, 20, 45, 60, 90, 135, 180]) for (const way of deg % 180 ? [1, -1] : [1]) for (const v of [15, 30, 70]) for (const back of where === 'side' ? [1, -1] : [1]) {
    const { w, p } = wallAhead(30, {}), a = deg * way / 57.29578, L = Math.abs(Math.cos(a)) * l + Math.abs(Math.sin(a)) * b, B = Math.abs(Math.sin(a)) * l + Math.abs(Math.cos(a)) * b, face = w.d + w.wid / 2, dir = where === 'far end' ? -1 : back, side = where === 'side', tag = `${where}, ${deg * way} degrees, ${v * dir} m/s`;
    g.over = false; g.walled = false; g.wreck?.stop(); const vd = side ? -4 : 0, d = side ? face + B + 0.1 : where === 'corner' ? face + B - 0.6 : w.d + 0.6, s = side ? w.s + 11 : dir > 0 ? w.s - L - v * 0.03 : w.s + W.long + L + v * 0.03;
    g.phys.placeAt(p, s, d, 0); g.phys.psi += a; g.phys.vx = v * dir * Math.cos(a) - vd * Math.sin(a); g.phys.vy = -v * dir * Math.sin(a) - vd * Math.cos(a); Object.assign(g.input.c, { steer: 0, throttle: 0, brake: 0 });
    let T = 0, J = 0, D = -9, hit = -1; for (let i = 0; i < 1.5 / DT; i++) {
      const q = g.phys, x = q.x, z = q.z, h = q.psi, V = g.view(); step(g); if (hit < 0 && g.walled) hit = i; if (hit < 0) { if (i > 60) break; continue; }
      const mx = q.x - x, mz = q.z - z, ux = V.wx * DT, uz = V.wz * DT, u2 = ux * ux + uz * uz, k = u2 > 1e-9 ? clamp((mx * ux + mz * uz) / u2, 0, 1) : 0;
      T = Math.max(T, Math.abs(wrap(q.psi - h)) * 57.3); J = Math.max(J, Math.hypot(mx - ux * k, mz - uz * k));
      const at = p.at(w.s + W.long / 2, w.d); D = Math.max(D, inside({ x: q.x, z: q.z, h: q.psi, l, w: b }, { x: at.x, z: at.z, h: at.h, l: W.long / 2, w: w.wid / 2 }));
    }
    n++; turn = Math.max(turn, T); jump = Math.max(jump, J); deep = Math.max(deep, D);
    if (hit < 0) bad.push(`${tag}: not touched`); else if (T > 5 || J > 0.3) bad.push(`${tag}: ${f1(T)} degrees, ${f2(J)} m`); else if (D > 0.65) bad.push(`${tag}: ${f2(D)} m into it`); else if (where !== 'corner' && g.wreck.side !== side) bad.push(`${tag}: taken for ${side ? 'an end' : 'its side'}`);
  }
  expect(!bad.length, `${bad.length} of ${n}: ${bad.slice(0, +(process.env.SHOW ?? 6)).join('; ')}`); return `${n} crashes, ${f1(turn)} degrees and ${f2(jump)} m from one step to the next at most, ${f2(deep)} m into it`;
});
await check('the crash: the police who come up behind stop behind your car, never in it, and it stays where it stands', () => {
  let met = 0, most = 0, moved = 0;
  for (const side of [false, true]) for (const kind of ['patrol', 'suv']) for (const v of [15, 40, 80]) for (const off of [-0.7, 0, 0.9]) {
    const { w, p } = wallAhead(30, {}); g.traffic.clear(); g.over = false; g.walled = false; g.phys.placeAt(p, side ? w.s + 6 : w.s - 6, side ? w.d + w.wid / 2 + M.SPEC.halfW - 0.05 : w.d + 0.4, 78); Object.assign(g.input.c, { steer: 0, throttle: 0, brake: 0 });
    for (let i = 0; i < 0.3 / DT; i++) step(g); expect(g.walled, 'not hit'); const c = g.traffic.addKind(kind, p, g.phys.s - 20, 1, v), at = g.phys.s; c.lane = c.from = c.to = side ? 1 : 0; c.d = c.pd = g.phys.d + off; let hit = 0;
    for (let i = 0; i < 1.6 / DT; i++) { c.order = { v, d: g.phys.d + off, lat: 3 }; step(g); if (!g.traffic.cars.includes(c)) break; const q = g.traffic.classes[c.cls], k = inside({ x: g.phys.x, z: g.phys.z, h: g.phys.psi, l: M.SPEC.halfL, w: M.SPEC.halfW }, { x: c.x, z: c.z, h: c.h, l: q.len / 2, w: q.wid / 2 }); if (k > -0.1) hit = 1; most = Math.max(most, k); }
    met += hit; if (!side) moved = Math.max(moved, Math.abs(g.phys.s - at)); }
  expect(met >= 20, `only ${met} of 36 came up to it`); expect(most < 0.25, `${f2(most)} m into your car`); expect(moved < 0.4, `your car is shoved ${f2(moved)} m`); return `${met} of 36 ran up to it at 34 to 179 mph, ${f2(Math.max(0, most))} m in it at most`;
});
await check('a near miss of it pays like any other near miss, a wide pass pays nothing', () => {
  const { w, p } = wallAhead(30, {}), right = w.d + w.wid / 2 + M.SPEC.halfW, one = (d) => { g.score = 0; g.combo = 2; g.comboT = 4; g.nearMisses = 0; g.phys.placeAt(p, w.s - 40, d, 78); w.passed = w.hit = false; w.gap = 99; for (let i = 0; i < 1.2 / DT && !g.over; i++) { g.phys.placeAt(p, g.phys.s, d, 78); step(g); } return { n: g.nearMisses, pts: g.score, over: g.over }; };
  const a = one(right + 0.6), b = one(right + 1.4); expect(!a.over && a.n === 1 && b.n === 0 && a.pts - b.pts > 480, `${JSON.stringify(a)} ${JSON.stringify(b)}`); return `0.6 m past it: 1 near miss, ${Math.round(a.pts - b.pts)} points at x2; 1.4 m: none`;
});

// ================================================================================================ the others on the road
await check('traffic: nobody drives into it, stands in its lane near it, or stops beside it; the lane beside it keeps moving', () => {
  let met = 0, seen = 0, slow = 99, first = 1e9, late = 0; const bad = [];
  for (const [start, at, seed] of [['I-5 North', 0.05, 1], ['I-405 South', 0.1, 2], ['CA-91 West', 0.4, 3], ['CA-55 South', 0.05, 4]]) {
    const X = chase({ start, at, seed, density: { perKmLane: 9, bold: 0.06, speed: 1 }, v: 70 }), T = g.traffic; let n = 0; const done = new Set();
    rails(8, 70, 2, () => { g.over = false; if (++n % 6) return;
      for (const w of X.wall.list) { if (!w.live) continue; if (!done.has(w.id)) { done.add(w.id); met++; }
        for (const c of T.cars) { if (c.path !== w.path) continue; const len = T.classes[c.cls].len / 2, wid = T.classes[c.cls].wid / 2, ahead = w.s - c.s;
          if (ahead - len < 0 && c.s - len < w.s + W.long && c.d - wid < w.d + w.wid / 2) bad.push(`${start}: a car in it (${f1(-ahead)} m, d ${f1(c.d - w.d)}${c.cop ? ', police' : ''}) at ${Math.round(w.s)}`);
          if (ahead > 0 && ahead < 60 && (c.lane === 0 && c.t < 0)) late++;
          if (ahead > -W.long && ahead < 250 && c.lane === 1 && c.v >= 0 && !c.crash && c.stopT <= 0 && Math.abs(c.s - g.phys.s) > 40) { seen++; slow = Math.min(slow, c.v); }
          if (ahead > 0 && ahead < 600 && c.lane === 0 && c.t < 0) first = Math.min(first, ahead); } } });
  }
  expect(met >= 12 && seen > 200, `${met} walls, ${seen} seen beside them`); expect(!bad.length, `${bad.length}: ${[...new Set(bad)].slice(0, 4).join('; ')}`); expect(late === 0, `${late} times a car still in its lane within 60 m of it`); expect(slow > 8, `a car at ${f1(slow * MPH)} mph beside it`);
  return `${met} walls in traffic at Heat 5: the last anyone was still in its lane ${Math.round(first)} m before it; the slowest beside it ${Math.round(slow * MPH)} mph`;
});
await check('everything else at Heat 5 keeps clear of it: no row beside it (1 s away at least, and none from 4 s before it to 1.5 s after leaves the far left as its way through), jets and lone spikes 2.5 s away, nothing to pick up in its lane, no spikes at it', () => {
  let met = 0, least = 99, jets = 99, kind = ''; const bad = [];
  for (const [start, at, seed] of [['I-5 North', 0.05, 11], ['CA-91 East', 0.05, 12], ['I-405 North', 0.05, 13], ['I-5 South', 0.3, 14], ['CA-91 West', 0.1, 15], ['I-5 North', 0.5, 16]]) {
    const X = chase({ start, at, seed, density: { perKmLane: 5, bold: 0.04, speed: 1 }, rules: true, v: 74 }), T = g.traffic; let boomAt = -99, passAt = -99; const passed = new Map(), on = X.on; X.on = (e, i) => { on(e, i); if (e === 'boom') { boomAt = X.t; if (X.t - passAt < 3) jets = Math.min(jets, X.t - passAt); } };
    const lane = () => X.squad.next?.open ?? 1 + seed % 3;      // (the way a row leaves open, as a driver takes it: rails would shove its units along)
    rails(12, 74, lane, () => { g.over = false; X.wall.list.forEach((w) => { if (!w.live || w.path !== g.path) return;
        if (g.phys.s > w.s && !passed.has(w.id)) { passed.set(w.id, X.t); met++; passAt = X.t; if (X.t - boomAt < 3) jets = Math.min(jets, X.t - boomAt); }
        for (const k of X.strips.list) if (k.live && k.path === w.path && k.s > w.s - 74 && k.s < w.s + W.long + 74) bad.push(`spikes ${Math.round(k.s - w.s)} m from it`);
        for (const o of X.cans.list) if (o.live && o.path === w.path && o.gone < 0 && o.d < w.path.edgeL + 3.66 && o.s > w.s - 400 && o.s < w.s + W.long + 40) bad.push(`nitro in its lane ${Math.round(o.s - w.s)} m from it`);
        for (const o of g.pickups.list) if (o.path === w.path && o.d < w.path.edgeL + 3.66 && o.s > w.s - 400 && o.s < w.s + W.long + 40) bad.push(`a pickup in its lane ${Math.round(o.s - w.s)} m from it`); });
    });
    X.on = on; for (const wave of X.squad.log) for (const r of wave.rows) if (r.metAt >= 0) for (const t of passed.values()) { if (r.open === 0 && r.metAt > t - 4 && r.metAt < t + 1.5) bad.push(`a ${r.kind} ${f1(t - r.metAt)} s before it leaves only the far left open`); if (Math.abs(r.metAt - t) < least) { least = Math.abs(r.metAt - t); kind = `${r.kind} at ${f1(r.metAt)}, wall at ${f1(t)}, ${start}`; } }
  }
  expect(met >= 30, `only ${met} walls met`); expect(!bad.length, `${bad.length}: ${[...new Set(bad)].slice(0, 5).join('; ')}`); expect(least >= 1, `a row ${f2(least)} s from it (${kind})`); expect(jets >= 2.5, `the jets ${f2(jets)} s from it`);
  return `${met} walls with everything on: the nearest row ${f1(least)} s from one, the nearest jets ${jets > 90 ? 'over 3' : f1(jets)} s`;
});

// what a driver has to do at each: he sees a row when it is out, waits 0.8 s, and takes `waves.lane` s for a lane; a wall alone he leaves when it is called
await check('a way through: at 175 and 242 mph, from every lane and the far left too, one lane is free through a wall and any row within 4 s of it, it is reached at the pace a driver is given, and the HUD shows it open', () => {
  const CHASE = M.CHASE, PER = CHASE.waves.lane[5] - 0.25, rows = []; let hud = 0;
  for (const mph of [175, 242]) { let pairs = 0, walls = 0, before = 0; const near = { truck: [0, 0], rest: [0, 0] }, far = { truck: [0, 0], rest: [0, 0] }, odd = []; const bad = [], v = mph / MPH;
    for (const [start, at, seed] of [['I-5 North', 0.05, 31], ['CA-91 East', 0.05, 32], ['I-405 North', 0.05, 33], ['I-5 South', 0.3, 34], ['CA-91 West', 0.1, 35], ['I-5 North', 0.5, 36], ['I-405 South', 0.2, 37]]) {
      const home = seed % 5, X = chase({ start, at, seed, rules: { swat: true, waves: true }, v, lane: home }), Q = X.squad, W0 = CHASE.swat.both; let want = home, saw = '', wait = 0; const past = [], lanes = [], seen = new Map(), shut = new Map();
      const p = g.path, end = Math.min(p.end - 750, g.phys.s + 16 * MILE);
      while (g.phys.s < end && g.path === p) {
        const V = g.view(), w = X.wall.next(V), k = Q.rows.filter((r) => r.live && !r.met && r.eta < 12).sort((a, b) => a.eta - b.eta)[0], dw = w ? (w.s - V.s) / v : 99;
        // the way to go: the row's open lane once it is planned (its lights are up ahead), else out of the far left once the wall is called, else back to his own lane
        // (a truck keeps to his lane till it has picked its own, some four seconds out: then he goes round it)
        const tk = k?.kind === 'truck', tl = tk ? p.laneOf(k.units[0]?.d ?? V.d) : -1, lo = dw < 12 ? 1 : 0, round = !tk || k.phase < 1 ? Math.max(lo, want) : want !== tl && want >= lo ? want : tl > lo ? tl - 1 : tl + 1;
        const go = tk ? round : k ? k.open : w?.called && home === 0 ? 1 : dw < 9 && home === 0 && want > 0 ? want : home, key = `${k && !tk ? k.rec.planned + k.kind : ''}${go}`;
        if (k && k.rec && !seen.has(k.rec)) seen.set(k.rec, Math.abs(g.phys.d - p.laneCenter(p.laneOf(g.phys.d))) > 0.5); if (key !== saw) { saw = key; wait = 0.8; } if ((wait -= DT) <= 0) want = go;
        g.pur.bust = 0; X.bar.lost = 0; X.tyres.reset(); const to = p.laneCenter(Math.min(want, p.lanes - 1)), stepD = 3.66 / PER * DT, d = Math.max(g.phys.d - stepD, Math.min(g.phys.d + stepD, to)); g.phys.placeAt(p, g.phys.s, d, v); g.input.c.steer = 0;
        const z = X.hazard(V, g.traffic); if (z && k && w && Math.abs((w.s - V.s) / Math.max(8, V.v) - (k.kind === 'strip' ? k.eta : Math.min(k.eta, (Math.min(...k.units.map((u) => u.s)) - V.s) / Math.max(8, V.v - 46)))) < W0 - 0.05 && (z.kind === 'swat' || (k.kind !== 'strip' && z.kind === k.kind))) { hud++; if (z.lanes[0] !== '1' || !z.left) bad.push(`the HUD leaves the far left open: ${z.kind} ${z.lanes}`); if (z.kind === 'swat' && k.kind !== 'strip') { const m = Q.shut(k, V, g.traffic); for (let i = 0; i < p.lanes; i++) if (m & (1 << i) && z.lanes[i] !== '1') bad.push(`the HUD shows lane ${i} open at the wall, the ${k.kind} shuts it`); } }
        for (const q of Q.rows) if (q.live && !q.met && q.rec) shut.set(q.rec, Q.shut(q, V, g.traffic));   // (a truck and a wedge move with you: what they shut when you are there)
        const s0 = V.s, had = X.wall.list.filter((q) => q.live && q.path === p && q.s > s0), was = Q.log.flatMap((l) => l.rows).filter((r) => r.metAt < 0);
        step(g); g.over = false;
        for (const q of had) if (g.phys.s >= q.s) { walls++; past.push({ t: X.t, lane: p.laneOf(g.phys.d), hit: g.phys.d < p.edgeL + W.wide + 1 }); }
        for (const r of was) if (r.metAt >= 0) lanes.push({ r, lane: p.laneOf(g.phys.d), ways: r.ways });
      }
      for (const q of past) { if (q.hit) bad.push(`${start} from lane ${home}: he is at the wall itself`); for (const { r, lane, ways } of lanes) { const dt = r.metAt - q.t; if (Math.abs(dt) >= W0) continue; pairs++; if (dt < 0) before++;
        if (r.open === 0 && dt > -4) bad.push(`a ${r.kind} ${f1(dt)} s from the wall leaves only the far left`); if (Math.abs(dt) < 1) bad.push(`a ${r.kind} ${f1(dt)} s from the wall itself`); if (ways < 1) bad.push(`a ${r.kind} ${f1(dt)} s from it with no way`);
      } }
      for (const { r, lane } of lanes) { const dt = Math.min(99, ...past.map((q) => Math.abs(r.metAt - q.t))), to = (dt < W0 ? near : far)[r.kind === 'truck' ? 'truck' : 'rest']; to[0]++; if ((shut.get(r) ?? r.mask) & (1 << lane)) { to[1]++; if (dt < W0 && r.kind !== 'truck') odd.push(`${start} from lane ${home}: ${r.kind} ${f1(dt)} s from the wall, he is in lane ${lane}, the open one is ${r.open}${seen.get(r) ? ' (he was between two lanes when it came up)' : ''}`); } }
    }
    expect(!bad.length, `${mph} mph, ${pairs} pairs, ${bad.length}: ${[...new Set(bad)].slice(0, 5).join('; ')}`); expect(pairs >= 8, `${mph} mph: only ${pairs} rows within 4 s of a wall`);
    // (rows at a wall are got round as well as those with no wall near: a truck brakes late for anyone at 242 mph, wall or not)
    const say = (n) => `${n[1]} of ${n[0]}`; for (const c of ['truck', 'rest']) expect(near[c][1] / Math.max(1, near[c][0]) <= far[c][1] / Math.max(1, far[c][0]) + (c === 'truck' ? 0.08 : 0.03), `${mph} mph, ${c}: not got round ${say(near[c])} at a wall, ${say(far[c])} elsewhere; ${odd.slice(0, 4).join('; ')}`);
    rows.push(`${mph} mph: ${walls} walls, ${pairs} rows within 4 s (${before} before it); not got round at that pace: at a wall ${say(near.rest)} rows and ${say(near.truck)} trucks, elsewhere ${say(far.rest)} and ${say(far.truck)}`);
  }
  expect(hud > 60, `only ${hud} steps with both on the HUD`); return `${rows.join('; ')}; both on the HUD as one for ${f1(hud * DT)} s`;
});

// ================================================================================================ only there
await check('none at Heat 1 to 4, while the loop track is up, in the streets\' chase or in Free Drive; it leaves when the heat cools', () => {
  for (const heat of [1, 2, 3, 4]) { const X = chase({ heat, seed: heat }); rails(5, 60, 2, () => { X.bar.bar = heat + 0.1; X.bar.since = 0; }); expect(X.wall.count === 0 && X.heat === heat, `Heat ${heat}: ${X.wall.count}`); }
  startStreet(M, g, { heat: 5, seed: 4 }); for (let i = 0; i < 20 / DT && !g.over; i++) { g.pur.bust = 0; g.input.c.throttle = g.phys.vx < 12 ? 0.6 : 0; g.input.c.steer = 0; step(g); } expect(g.chase.wall.count === 0, 'one in the streets'); g.city = null; g.streetChase = undefined;
  let X = chase({ seed: 21 }); X.clear = true; rails(0.2, 70, 2); const calm = /X\.clear = !!this\.loop\?\.seeking/.test(src('src/game/Game.ts')) && /X\.wall\.list/.test(src('src/game/pursuit/loop/LoopTrack.ts')); expect(calm, 'the loop track and the wall do not know of each other');
  X = chase({ seed: 22 }); g.pur.on = false; const p = g.path; for (let i = 0; i < 30 / DT; i++) { hold(78, 2); step(g); } expect(X.wall.count === 0, 'one without a Pursuit'); g.pur.on = true;
  // the heat cools with one placed and not in sight, and with one in sight: the first is gone, the second stays till you are past
  X = chase({ seed: 23 }); rails(3, 78, 2, () => X.wall.list.some((w) => w.live && !w.seen)); const w = X.wall.list.find((k) => k.live && !k.seen); expect(w && w.s - g.phys.s > W.see, 'no wall was placed out of sight'); X.setHeat(4); expect(!w.live, 'it still stands');
  X = chase({ seed: 24 }); rails(4, 78, 2, () => X.wall.list.some((k) => k.live && k.seen && !k.passed)); const q = X.wall.list.find((k) => k.live && k.seen); X.setHeat(4); expect(q.live, 'it left in plain view'); void p;
  return 'Heat 1 to 4: none in 20 miles; streets: none; no Pursuit: none; cooled: the ones out of sight leave, one in sight stays';
});
await check('the first comes well after the heat rises; a run is the same every time from the same seed', () => {
  const at = []; for (const seed of [5, 6, 7]) { const X = chase({ seed, start: 'CA-91 East' }); rails(4, 78, 2, () => X.wall.count > 0); const l = X.wall.log[0]; at.push(l.after / MILE); const L = [...X.wall.log.map((k) => k.s)]; const Y = chase({ seed, start: 'CA-91 East' }); rails(4, 78, 2, () => Y.wall.count > 0); expect(Y.wall.log[0].s === L[0], 'another place from the same seed'); }
  expect(at.every((x) => x >= W.first[0] - 0.001), `${at.map(f2)}`); return `first after ${at.map(f2).join(', ')} miles`;
});
await check('all of it is in the one table, and its line comes last', () => {
  expect(W && W.every[0] === 0.9 && W.every[1] === 1.2 && W.from === 5, JSON.stringify(W?.every)); const L = Object.keys(M.LINES); expect(L.at(-1) === 'wall' && M.LINES.wall.text === 'SWAT wall, far left.', L.join()); return `${Object.keys(W).length} numbers in CHASE.swat`;
});
console.log(`${pass} of ${pass + fail} passed`);
process.exit(fail ? 1 : 0);
