// node tests/pursuit-loop.mjs [--n=200] [--only=rides,rare,pay,runs] [--seed=1] [--one=N] [--why]
// The Golden Ribbon's proof (owner-refs/briefs/pursuit-drops-2026-12-21.md section 2), in the real game without a browser
// (headless-game.mjs), and by the wallet's own rules:
//   rides   n seeded rides from a chase at Heat 5, on every freeway it can stand on, four cars, placed by the game's own choice of place:
//           no jump and no turn from one step to the next on the way up, round and back, nothing driven into, back in the same lane,
//           clear ahead, at the speed it came down with, still Heat 5, the chase's clock stopped meanwhile, and the police back on you
//   rare    100,000 runs, their time at Heat 5 taken from the average driver's real runs (tests/max-heat-runs.mjs --json)
//   pay     40 for a full ride and never twice: restart, quit, a second tab, a changed clock, the day's change, a closed page, an ad
//   runs    whole runs with it due: it comes where it should, once, and a run that does not meet it is not touched by it
import assert from 'node:assert/strict';
import { headlessGame } from './headless-game.mjs';
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const N = +arg('n', 200), ONLY = arg('only', 'rides,rare,pay,runs').split(','), SEED = +arg('seed', 1), ONE = +arg('one', -1), WHY = process.argv.includes('--why');
const MPH = 2.236936, DT = 1 / 120;
const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const { M } = await headlessGame({ extra: `export { cleanStretch } from './src/game/pursuit/ring'; export { LOOP } from './src/game/pursuit/loop/loop-table'; export * as rare from './src/game/pursuit/loop/rare'; export { Shape, Laid, spot } from './src/game/pursuit/loop/track'; export { CHASE } from './src/game/pursuit/table'; export { FOUND } from './src/ultra/rules'; export { Finds, BOX_KEY } from './src/game/pursuit/finds';` });
const L = M.LOOP;
assert.equal(L.gems.reduce((a, g) => a + g[3], 0), M.FOUND.ride, 'a full ride has exactly the gems a day may pay');

const ev = Object.fromEntries(['hud', 'over', 'stage', 'loading', 'graphics', 'hudToggle', 'corner', 'toast'].map((k) => [k, () => {}]));
const host = document.createElement('div'); host.parentElement = document.createElement('div');
const g = new M.Game(host, { ...M.loadSettings(), quality: 'low', style: 'standard', adaptive: false, owner: true }, ev);
await g.init();
const purse = { road: 1e9, ride: 40, wallet: 'w', claims: [], cash: 0 };
g.drops.finds.left = () => ({ road: purse.road, ride: purse.ride, wallet: purse.wallet });
g.drops.finds.send = (c, done) => { purse.claims.push(c); done(Math.min(c.gems, purse.ride)); };
g.drops.finds.pay = (n) => { purse.cash += n; };
const MAINS = g.net.mains.filter((m) => m.lanes >= L.at.lanes && m.lanes <= L.at.most), CARS = ['rossini-gt', 'rossini-brio', 'rossini-corsa', 'vela-e'];
const heard = []; { const on = g.loop.on; g.loop.on = (e, n) => { heard.push(e); on(e, n); }; }

// a chase at Heat 5 on some freeway, the police on you, driven along its lane
async function chase(seed, car, road = null) {
  const r = rng(seed); Math.random = rng(seed + 7); heard.length = 0;
  localStorage.removeItem(M.rare.STAMP_KEY);
  localStorage.setItem('tsu.ownerCar', car); g.ownerPick = car;
  await g.start('survival', 'I-405 North', 'medium');
  g.why = ''; g.endRun = (why) => { g.over = true; g.why = why; };
  g.drops.quietRing = true; g.floorRule = false;
  const m = road ?? MAINS[Math.floor(r() * MAINS.length)], v0 = (150 + r() * 70) / MPH, lane = Math.floor(r() * m.lanes);
  g.placeCar(m, 400 + r() * (m.end - 7000), lane, v0); g.apLane = lane;
  g.traffic.reseed(seed); g.chase.reset({ seed, heat: 1, top: g.chase.top, mass: M.SPEC.mass }); g.traffic.share = M.CHASE.thin[5]; g.traffic.fill(g.view());
  for (const c of g.traffic.cars) c.v = c.v0 * g.heat5Traffic;
  Object.assign(g.pur, { t: 60, bust: 0, spawnT: 0, free: 99, under: 0 }); g.chase.setHeat(5); g.pur.heat = 5; g.copTune(); g.traffic.share = g.chase.thin;
  g.chase.rules.waves = g.chase.rules.jets = false;               // (the lane follower that drives up to it knows no way round a roadblock)
  g.fastForward(4, {}, v0);
  return r;
}
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

if (ONLY.includes('rides')) {
  const bad = [], sum = { secs: [], jumpUp: 0, jumpDown: 0, turn: 0, roll: 0, pitch: 0, clear: 1e9, lane: 0, v: [], gems: [], units: [], late: 0, blockUp: 0, blockDown: 0, touches: 0, places: new Set(), end: 0 };
  let touches = 0; { const T = g.traffic, col = T.collide.bind(T); T.collide = (...a) => { const n = col(...a); touches += n; return n; }; }
  const root = g.car.root, p = g.phys, fwd = root.position.clone(), up = root.position.clone(), fw = root.position.clone(), uw = root.position.clone();
  const t0 = performance.now(); let done = 0, skipped = 0;
  for (let i = ONE >= 0 ? ONE : 0; done < (ONE >= 0 ? 1 : N) && skipped < 60 * N; i++) {
    const seed = SEED * 100003 + i, r = await chase(seed, CARS[i % 4]), Q = g.loop;
    if (g.over) { skipped++; if (ONE >= 0) break; continue; }
    // the game places it itself, within the next forty seconds of road; every other ride with the hands of somebody who wanders
    Q.chosen = true; Q.ready(i % 8 === 7); g.chase.bar.held = L.held; const road = g.path, b0 = g.chase.bar;
    let k = 0; while (!Q.live && !g.over && k++ < 40 && g.path.main) { b0.held = Math.max(b0.held, L.held); g.fastForward(1, {}, 60); }
    if (!Q.live) { skipped++; if (ONE >= 0) { console.log('no place', Q.why, g.why); break; } continue; }
    // drive to it: the player turns into its lane
    const T = g.traffic, G = Q.laid; g.apLane = Q.log.at(-1).lane; let blocked = false;
    while (Q.live && !g.over && g.path === G.path) { g.fastForward(DT, {}, Math.max(45, Math.min(72, p.vx))); if (g.apLane !== Q.log.at(-1).lane) g.apLane = Q.log.at(-1).lane; }
    if (!Q.riding) { skipped++; if (WHY) console.log(i, 'not taken', Q.log.at(-1), g.why, p.d.toFixed(1), G.d.toFixed(1)); if (ONE >= 0) break; continue; }
    done++; sum.places.add(road.label + ' ' + Math.round(G.s0 / 100));
    const at = { x: p.x, y: p.y, z: p.z, v: p.vx, t: g.pur.t, held: b0.held, score: g.score, dist: g.distance }, was0 = touches;
    const wander = i % 2 === 1; let steer = 0, st = 0, n = 0, last = null, jump = 0, turn = 0, roll = 0, block = '';
    const look = () => { // the car's body as it is drawn: how far it moved against its speed, and how far it turned, step to step
      g.car.root.rotation.set(0, p.psi + Math.PI, 0); Q.pose(1, root);
      fwd.set(0, 0, -1).applyQuaternion(root.quaternion); up.set(0, 1, 0).applyQuaternion(root.quaternion);
      const X = root.position.x + M.ORIGIN.x, Y = Q.riding ? root.position.y : p.y, Z = root.position.z + M.ORIGIN.z, x = Q.riding ? X : p.x, y = Y, z = Q.riding ? Z : p.z;
      if (last) { const d = Math.hypot(x - last.x, y - last.y, z - last.z); jump = Math.max(jump, d - Math.max(last.v, p.vx, 1) * DT * 1.02); turn = Math.max(turn, fwd.angleTo(fw) / DT); roll = Math.max(roll, up.angleTo(uw) / DT); }
      last = { x, y, z, v: Math.max(p.vx, Q.v) }; fw.copy(fwd); uw.copy(up);
    };
    look();
    const J = [0, 0, 0];
    while (Q.riding && n < 60 * 120) {
      if (wander && (st -= DT) <= 0) { steer = [-1, 0, 1, 0.5][Math.floor(r() * 4)]; st = 0.4 + r() * 1.6; }
      g.input.c.steer = steer; g.simulate(DT); g.time += DT; n++;
      jump = 0; look(); J[Q.t < 6 ? 0 : G.length - Q.l < 700 ? 2 : 1] = Math.max(J[Q.t < 6 ? 0 : G.length - Q.l < 700 ? 2 : 1], jump);
      // nothing of the traffic stands in the ribbon where it is low
      for (const c of T.cars) if (c.path === G.path && Math.abs(p.air.alt) < 3.2 && Math.abs(c.d - p.d) < 1.9 && Math.abs(c.s - p.s) < (T.classes[c.cls].len + 4.6) / 2) block = `${c.cop ? 'unit' : 'car'} at ${(c.s - p.s).toFixed(1)}, ${Q.t.toFixed(1)} s`;
    }
    const g1 = Q.log.at(-1), secs = n * DT, clear = Math.min(...T.cars.filter((c) => c.path === g.path && c.s > p.s - 3 && Math.abs(c.d - p.d) < 2.1).map((c) => c.s - p.s), 999), rel = Math.abs(wrap(p.psi - g.path.heading(p.s)));
    const offLane = Math.abs(p.d - G.d), landV = p.vx, clock = g.pur.t - at.t, h5 = g.pur.heat === 5;
    // and driven on for three seconds by the lane follower: still going, still nothing touched
    g.apLane = g1.lane; const hit0 = touches; let j2 = 0; { let q = { x: p.x, z: p.z }; for (let q2 = 0; q2 < 360 && !g.over; q2++) { g.fastForward(DT, {}, 70); j2 = Math.max(j2, Math.hypot(p.x - q.x, p.z - q.z) - p.vx * DT * 1.05); q = { x: p.x, z: p.z }; } }
    const over = g.over, after = touches - hit0; g.chase.rules.waves = true; let unit = -1; for (let s = 3; s < 14 && !g.over && unit < 0; s += 0.25) { if (g.traffic.cops.some((c) => c.path === g.path && Math.abs(c.s - p.s) < 160)) unit = s; else g.fastForward(0.25, {}, 60); }
    const why = [];
    if (g1.end !== 'landed') why.push('ended ' + g1.end);
    if (secs < 26 || secs > 40) why.push('secs ' + secs.toFixed(1));
    if (Math.max(...J) > 0.05) why.push('jump ' + J.map((x) => x.toFixed(3)));
    if (turn > 2.2 || roll > 2.4) why.push(`turned ${(turn * 57.3).toFixed(0)} rolled ${(roll * 57.3).toFixed(0)} deg/s`);
    if (block) why.push('in the way: ' + block);
    if (touches - was0 - after > 0) why.push('touched');
    if (offLane > 0.6 || rel > 0.02) why.push(`off the lane ${offLane.toFixed(2)} ${rel.toFixed(3)}`);
    if (clear < landV * 1.2) why.push('car ' + clear.toFixed(0) + ' m ahead');
    if (Math.abs(clock) > 0.02 || !h5) why.push('clock ' + clock.toFixed(2) + ' heat ' + g.pur.heat);
    if (j2 > 0.05) why.push('jump after ' + j2.toFixed(3));
    if (after || over) why.push('after: ' + (g.why || 'touched'));
    if (unit < 0) why.push('no unit within 14 s');
    if (g1.laid !== 40) why.push('laid ' + g1.laid);
    const claim = purse.claims.at(-1); if (g1.gold && (!claim || claim.from !== 'ride' || claim.gems !== g1.gold)) why.push('claim ' + JSON.stringify(claim));
    if (why.length) { bad.push([i, road.label, Math.round(G.s0), ...why].join('; ')); if (WHY || bad.length < 12) console.log('  ', bad.at(-1)); }
    sum.secs.push(secs); sum.jumpUp = Math.max(sum.jumpUp, J[0]); sum.jumpDown = Math.max(sum.jumpDown, J[2], j2); sum.turn = Math.max(sum.turn, turn); sum.roll = Math.max(sum.roll, roll); sum.clear = Math.min(sum.clear, clear); sum.lane = Math.max(sum.lane, offLane); sum.v.push(landV * MPH); sum.gems.push(g1.gold); sum.units.push(unit);
  }
  const mm = (a) => `${Math.min(...a).toFixed(1)} to ${Math.max(...a).toFixed(1)}`;
  console.log(`rides: ${done} (${skipped} starts without a place or a taker), ${sum.places.size} places, ${((performance.now() - t0) / 1000).toFixed(0)} s`);
  console.log(`  ${mm(sum.secs)} s; largest step off the speed: up ${(sum.jumpUp * 100).toFixed(1)} cm, down ${(sum.jumpDown * 100).toFixed(1)} cm; fastest turn ${(sum.turn * 57.3).toFixed(0)}, roll ${(sum.roll * 57.3).toFixed(0)} deg/s`);
  console.log(`  down within ${sum.lane.toFixed(2)} m of the lane's middle, ${sum.clear.toFixed(0)} m clear ahead at the least, at ${mm(sum.v)} mph; gems ${mm(sum.gems)}; a unit within ${mm(sum.units)} s`);
  assert.equal(done, ONE >= 0 ? 1 : N, 'rides driven'); assert.deepEqual(bad, [], `${bad.length} rides`);
}
