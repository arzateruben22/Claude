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
await check('the HUD: from the call on it is what comes next, with only its own lane shut, until you are past', () => {
  const X = chase({ seed: 3 }), seen = { n: 0, gone: 0 };
  rails(3, 78, 2, () => { const z = X.hazard(g.view(), g.traffic), w = X.wall.next(g.view()); if (z?.kind === 'swat') { seen.n++; expect(w?.called && z.lanes === '1'.padEnd(g.path.lanes, '0') && z.left, `${z.lanes} ${z.left}`); } else if (w?.called && w.s > g.phys.s) seen.gone++; });
  expect(seen.n > 300 && !seen.gone, `${seen.n} steps shown, ${seen.gone} missing`); return `${f1(seen.n * DT)} s shown in 3 miles`;
});

// ================================================================================================ touch it
const wallAhead = (m, o) => { const X = chase({ start: 'CA-91 East', at: 0.1, ...o }), p = g.path; let s = g.phys.s + 300; while (X.wall.fit(p, s, g.net)) s += 25; X.wall.arm(true); const w = X.wall.put(X.wall.list[0], p, s, 0, s - g.phys.s); return { X, w, p, s0: s - m }; };
// straight down the road at `d` from `from` to `to` metres of the wall's front, `dt` a step; true when it ended the run
const straight = (w, p, d, v, dt, drift = 0) => { g.over = false; g.endReason = ''; g.walled = false; g.phys.placeAt(p, w.s - 30 - v * dt * Math.random(), d, v); w.hit = w.passed = false; w.gap = 99; let D = d; for (let i = 0; g.phys.s < w.s + W.long + 12 && !g.over && i < 4000; i++) { D += drift * dt; g.phys.placeAt(p, g.phys.s, D, v); Object.assign(g.input.c, { steer: 0, throttle: 0.3, brake: 0 }); g.pur.bust = 0; g.simulate(dt); g.time += dt; } return g.over; };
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
  for (const mph of [60, 175, 300]) {                              // (0.75 m behind its front the first shields stand)
    const { w, p } = wallAhead(30, {}); g.diff = { ...g.diff, forgiving: true }; g.over = false; g.walled = false; let ends = 0; const base = g.endRun; g.endRun = (why) => { ends++; g.over = true; g.endReason = why; };
    g.phys.placeAt(p, w.s - 25, w.d + 0.4, mph / MPH); let most = -99; Object.assign(g.input.c, { steer: 0, throttle: 1, brake: 0 });
    for (let i = 0; i < 1.5 / DT; i++) { g.input.c.throttle = g.over ? 0 : 1; step(g); most = Math.max(most, g.phys.s + M.SPEC.halfL - w.s); }
    g.endRun = base; expect(ends === 1 && g.endReason === 'Stopped by SWAT', `${mph} mph: ended ${ends} times (${g.endReason})`); expect(most < 0.75 && Math.abs(g.phys.vx) < 2, `${mph} mph: ${f2(most)} m into it, still at ${f1(g.phys.vx * MPH)} mph`); rows.push(`${mph} mph: ${f2(Math.max(0, most))} m into the steel, ${f1(Math.abs(g.phys.vx) * MPH)} mph after 1.5 s`);
  }
  return rows.join(', ');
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
await check('everything else at Heat 5 keeps clear of it: rows, spikes and jets 2.5 s away at least (they aim for 3, and in the 4 s before it no row leaves the far left as its way through), nothing to pick up in its lane, no spikes at it', () => {
  let met = 0, least = 99, jets = 99, kind = ''; const bad = [];
  for (const [start, at, seed] of [['I-5 North', 0.05, 11], ['CA-91 East', 0.05, 12], ['I-405 North', 0.05, 13], ['I-5 South', 0.3, 14], ['CA-91 West', 0.1, 15], ['I-5 North', 0.5, 16]]) {
    const X = chase({ start, at, seed, density: { perKmLane: 5, bold: 0.04, speed: 1 }, rules: true, v: 74 }), T = g.traffic; let boomAt = -99, passAt = -99; const passed = new Map(), on = X.on; X.on = (e, i) => { on(e, i); if (e === 'boom') { boomAt = X.t; if (X.t - passAt < 3) jets = Math.min(jets, X.t - passAt); } };
    const lane = () => X.squad.next?.open ?? 1 + seed % 3;      // (the way a row leaves open, as a driver takes it: rails would shove its units along)
    rails(12, 74, lane, () => { g.over = false; X.wall.list.forEach((w) => { if (!w.live || w.path !== g.path) return;
        if (g.phys.s > w.s && !passed.has(w.id)) { passed.set(w.id, X.t); met++; passAt = X.t; if (X.t - boomAt < 3) jets = Math.min(jets, X.t - boomAt); }
        for (const k of X.strips.list) if (k.live && k.path === w.path && k.s > w.s - 74 * 2.5 && k.s < w.s + W.long + 74 * 2.5) bad.push(`spikes ${Math.round(k.s - w.s)} m from it`);
        for (const o of X.cans.list) if (o.live && o.path === w.path && o.gone < 0 && o.d < w.path.edgeL + 3.66 && o.s > w.s - 400 && o.s < w.s + W.long + 40) bad.push(`nitro in its lane ${Math.round(o.s - w.s)} m from it`);
        for (const o of g.pickups.list) if (o.path === w.path && o.d < w.path.edgeL + 3.66 && o.s > w.s - 400 && o.s < w.s + W.long + 40) bad.push(`a pickup in its lane ${Math.round(o.s - w.s)} m from it`); });
    });
    X.on = on; for (const wave of X.squad.log) for (const r of wave.rows) if (r.metAt >= 0) for (const t of passed.values()) { if (r.open === 0 && r.metAt > t - 4 && r.metAt < t + 1.5) bad.push(`a ${r.kind} ${f1(t - r.metAt)} s before it leaves only the far left open`); if (Math.abs(r.metAt - t) < least) { least = Math.abs(r.metAt - t); kind = `${r.kind} at ${f1(r.metAt)}, wall at ${f1(t)}, ${start}`; } }
  }
  expect(met >= 30, `only ${met} walls met`); expect(!bad.length, `${bad.length}: ${[...new Set(bad)].slice(0, 5).join('; ')}`); expect(least >= 2.5, `a row ${f2(least)} s from it (${kind})`); expect(jets >= 2.5, `the jets ${f2(jets)} s from it`);
  return `${met} walls with everything on: the nearest row ${f1(least)} s from one, the nearest jets ${jets > 90 ? 'over 3' : f1(jets)} s`;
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
