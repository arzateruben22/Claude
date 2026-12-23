// node tests/pursuit-loop.mjs [--n=200] [--only=rides,rare,pay,runs,alloc] [--seed=1] [--one=N] [--why]
// The Golden Ribbon's proof (owner-refs/briefs/pursuit-drops-2026-12-21.md section 2), in the real game without a browser
// (headless-game.mjs), and by the wallet's own rules:
//   rides   n seeded rides from a chase at Heat 5, on every freeway it can stand on, four cars, placed by the game's own choice of place:
//           no jump and no turn from one step to the next on the way up, round and back, nothing driven into, back in the same lane,
//           clear ahead, at the speed it came down with, still Heat 5, the chase's clock stopped meanwhile, and the police back on you
//   rare    100,000 runs, their time at Heat 5 taken from the average driver's real runs (tests/max-heat-runs.mjs --json)
//   pay     40 for a full ride and never twice: restart, quit, a second tab, a changed clock, the day's change, a closed page, an ad
//   alloc   what the approach, the ride and the landing leave for the garbage collector, by whose code made it
//   runs    whole runs with it due: it comes where it should, once, and a run that does not meet it is not touched by it
import assert from 'node:assert/strict';
import { headlessGame } from './headless-game.mjs';
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const N = +arg('n', 200), ONLY = arg('only', 'rides,rare,pay,runs,alloc').split(','), SEED = +arg('seed', 1), ONE = +arg('one', -1), WHY = process.argv.includes('--why');
const MPH = 2.236936, DT = 1 / 120;
const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const day = (iso) => Date.parse(iso);
const { M, source } = await headlessGame({ extra: `export { cleanStretch } from './src/game/pursuit/ring'; export { LOOP } from './src/game/pursuit/loop/loop-table'; export * as rare from './src/game/pursuit/loop/rare'; export { LoopLook } from './src/game/pursuit/loop/loop-look'; export { LoopTrack } from './src/game/pursuit/loop/LoopTrack'; export { Shape, Laid, spot } from './src/game/pursuit/loop/track'; export { CHASE } from './src/game/pursuit/table'; export { FOUND, calendar } from './src/ultra/rules'; export { Finds, BOX_KEY } from './src/game/pursuit/finds'; export { Gems } from './src/game/pursuit/gems'; export { Path } from './src/game/world/Path'; export { GANTRY_AHEAD } from './src/game/world/Network';` });
const L = M.LOOP;
assert.equal(L.gems.reduce((a, q) => a + q[2], 0), M.FOUND.ride, 'a full ride has exactly the gems a day may pay');

const ev = Object.fromEntries(['hud', 'over', 'stage', 'loading', 'graphics', 'hudToggle', 'corner', 'toast'].map((k) => [k, () => {}]));
const host = document.createElement('div'); host.parentElement = document.createElement('div');
const g = new M.Game(host, { ...M.loadSettings(), quality: 'low', style: 'standard', adaptive: false, owner: true }, ev);
await g.init();
g.roads.gantryAt = (sign, i) => ({ s: sign.s - M.GANTRY_AHEAD[i] });         // (where the guide signs stand, near enough: the drawn roads are not here)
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
  g.car.root.rotation.order = 'YXZ';      // (as PlayerCar sets it: a stand-in here)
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
    const wander = i % 2 === 1; let steer = 0, st = 0, n = 0, last = null, jump = 0, turn = 0, turnAt = 0, roll = 0, block = '';
    const look = () => { // the car's body as it is drawn: how far it moved against its speed, and how far it turned, step to step
      root.rotation.set(Math.atan(p.slope), p.psi + Math.PI, 0); Q.pose(1, root);
      fwd.set(0, 0, -1).applyQuaternion(root.quaternion); up.set(0, 1, 0).applyQuaternion(root.quaternion);
      const X = root.position.x + M.ORIGIN.x, Y = Q.riding ? root.position.y : p.y, Z = root.position.z + M.ORIGIN.z, x = Q.riding ? X : p.x, y = Y, z = Q.riding ? Z : p.z;
      if (last) { const d = Math.hypot(x - last.x, y - last.y, z - last.z); jump = Math.max(jump, d - Math.max(last.v, p.vx, 1) * DT * 1.02); { const q = fwd.angleTo(fw) / DT; if (q > turn) { turn = q; turnAt = Q.l; } } roll = Math.max(roll, up.angleTo(uw) / DT); }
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
    // and driven on for three seconds by the lane follower, easing off as a driver does (with its brakes full on at 240 mph it drifts
    // wide): still going, still nothing touched
    g.apLane = g1.lane; const hit0 = touches; let j2 = 0, afterT = ''; { let q = { x: p.x, z: p.z }; for (let q2 = 0; q2 < 360 && !g.over; q2++) { g.fastForward(DT, {}, Math.max(70, landV - 5 * q2 * DT)); if (WHY && ONE >= 0 && q2 % 24 === 0) console.log(`  after ${(q2 * DT).toFixed(1)} s: ${(p.vx * MPH).toFixed(0)} mph, d ${p.d.toFixed(2)}, bend ${(1e4 * wrap(g.path.heading(p.s + 14) - g.path.heading(p.s - 14)) / 28).toFixed(1)}e-4, steer ${g.input.c.steer.toFixed(2)}, brake ${g.input.c.brake}, ${touches - hit0} touched, slope ${p.slope.toFixed(3)}`); if (g.over) { const c = T.cars.filter((c) => c.path === g.path).sort((a, b) => Math.abs(a.s - p.s) - Math.abs(b.s - p.s))[0]; afterT = `${(q2 * DT).toFixed(2)} s at ${(p.vx * MPH).toFixed(0)} mph, d ${p.d.toFixed(1)}, lane's ${G.d.toFixed(1)}; ${c?.cop ? 'unit' : 'car'} v ${c?.v.toFixed(0)} d ${c?.d.toFixed(1)} lane ${c?.lane} of ${g.path.lanes} t ${c?.t.toFixed(2)} lean ${(c?.leanBy ?? 0).toFixed(1)}`; } j2 = Math.max(j2, Math.hypot(p.x - q.x, p.z - q.z) - p.vx * DT * 1.05); q = { x: p.x, z: p.z }; } }
    const over = g.over, after = touches - hit0; g.chase.rules.waves = true; let unit = -1; for (let s = 3; s < 14 && !g.over && unit < 0; s += 0.25) { if (g.traffic.cops.some((c) => c.path === g.path && Math.abs(c.s - p.s) < 160)) unit = s; else g.fastForward(0.25, {}, 60); }
    const why = [];
    if (g1.end !== 'landed') why.push('ended ' + g1.end);
    if (secs < 26 || secs > 40) why.push('secs ' + secs.toFixed(1));
    if (Math.max(...J) > 0.05) why.push('jump ' + J.map((x) => x.toFixed(3)));
    if (turn > 2.2 || roll > 2.4) why.push(`turned ${(turn * 57.3).toFixed(0)} rolled ${(roll * 57.3).toFixed(0)} deg/s, ${turnAt.toFixed(0)} of ${G.length.toFixed(0)} m`);
    if (block) why.push('in the way: ' + block);
    if (touches - was0 - after > 0) why.push('touched');
    if (offLane > 0.6 || rel > 0.02) why.push(`off the lane ${offLane.toFixed(2)} ${rel.toFixed(3)}`);
    if (clear < landV * 1.2) why.push('car ' + clear.toFixed(0) + ' m ahead');
    if (Math.abs(clock) > 0.02 || !h5) why.push('clock ' + clock.toFixed(2) + ' heat ' + g.pur.heat);
    if (j2 > 0.05) why.push('jump after ' + j2.toFixed(3));
    if (after || over) why.push(`after: ${g.why || 'touched'} ${afterT}`);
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

// ------------------------------------------------------------------------------------------------ whole runs, and how rare it is
const DATA = new URL('./data/loop-runs.json', import.meta.url);
if (ONLY.includes('runs')) {
  // the average driver's own runs (tests/max-heat-bots.mjs), each allowed to meet it: how long he holds Heat 5, and whether the road
  // has a place for it before his run ends. (A run that is not allowed to is, step for step, the run it always was: checked here too)
  const { bundle, load, makeGame } = await import('./max-heat-sim.mjs'), { playRun } = await import('./max-heat-runs.mjs');
  await bundle(); const S = await load(), many = +arg('runs', 200), rows = []; let same = 0, taken = 0, missed = 0; const bad = [];
  const s = await makeGame(S); s.structureOver = S.Game.prototype.structureOver;
  const arm = (yes, seed) => {
    const finds = { open: true, rideLeft: () => 40, ride() {}, holdRide() {} };
    s.roads = yes ? { gantryAt: (sign, i) => ({ s: sign.s - S.GANTRY_AHEAD[i] }), rebase() {} } : undefined;
    s.loop = new S.LoopTrack(null, s.drops.gems, finds, () => '2026-12-21'); s.loopSound = null; s.loop.begin(true, seed, false); s.loop.chosen = yes; if (yes) s.loop.ready(false);
    s.loop.on = (e, n) => { if (e !== 'gem' && e !== 'silver') s.loopEvent(e, n); };
  };
  s.hopBuf = []; s.hopProj = { s: 0, d: 0 }; s.hopAt = { x: 0, y: 0, z: 0, h: 0 }; s.soundtrack.duck ??= () => {}; s.audio.gem ??= () => {}; s.loopAt = null; s.dropsQuiet = 0; s.ringOff = 0;
  for (let i = 0; i < many; i++) {
    const seed = 1 + i;
    arm(false, seed); const plain = await playRun(S, s, { bot: 'average', seed });
    if (i < 20) { const was = s.loop; s.loop = undefined; const without = await playRun(S, s, { bot: 'average', seed }); s.loop = was; assert.deepEqual(plain, without, `run ${seed}: the same to the last number with the ribbon in the game and not chosen`); same++; }
    let came = -1;
    if (plain.held >= L.held) {
      arm(true, seed); const on = s.loop.on; let heldAt = 0; s.loop.on = (e, n) => { if (e === 'come') { came = +s.pur.t.toFixed(1); heldAt = s.chase.bar.held; } on(e, n); };
      const r = await playRun(S, s, { bot: 'average', seed }), g1 = s.loop.log[0];
      if (WHY) console.log(seed, plain.t, plain.held, came, g1?.end ?? '', JSON.stringify(s.loop.why), JSON.stringify(s.loop.waits));
      if (came >= 0) { assert.ok(heldAt >= L.held && s.loop.log.length === 1); if (g1.end === 'landed') { taken++; if (!s.over && r.t < came + 0.1) bad.push(seed); } else missed++; }
    }
    rows.push([plain.t, plain.held, came]);
  }
  const long = rows.filter((r) => r[1] >= L.held), got = rows.filter((r) => r[2] >= 0);
  console.log(`runs: ${many} of the average driver; Heat 5 held a minute in ${long.length}; a place for it before the run ended in ${got.length} of those; he drove onto it himself in ${taken}, past it in ${missed}`);
  console.log(`  ${same} runs played twice, with the ribbon's code in the game and without: the same to the last number`);
  if (process.argv.includes('--write')) { const { writeFileSync, mkdirSync } = await import('node:fs'); mkdirSync(new URL('./data/', import.meta.url), { recursive: true }); writeFileSync(DATA, JSON.stringify({ what: 'the average driver of tests/max-heat-bots.mjs, seeds 1 up: [s the run lasts, s Heat 5 is held, s at which the ribbon came when the run was allowed one (-1: it did not)]; made by tests/pursuit-loop.mjs --only=runs --write', rows }) + '\n'); }
  assert.deepEqual(bad, []); assert.equal(same, Math.min(20, many)); assert.ok(got.length >= long.length * 0.7, 'the road has a place for it in most runs');
}
if (ONLY.includes('rare')) {
  const { readFileSync } = await import('node:fs');
  const { rows } = JSON.parse(readFileSync(DATA, 'utf8')), RUNS = 100_000, r = rng(SEED * 7 + 3), F = M.rare;
  // players who drive 1 to 20 runs a day, day after day (one in ten also changes the clock, a day back or on, now and then); the
  // game's own three questions: is it this run, has it earned it, is the day still open
  let runs = 0, long = 0, came = 0, twice = 0, best = 0; const players = [];
  while (runs < RUNS) {
    const store = new Map(), box = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, perDay = new Map(), cheat = r() < 0.1, a = 1 + Math.floor(r() * 20); let now = day('2026-12-21T20:00:00Z');
    let mine = 0;
    for (let d = 0; d < 60 && runs < RUNS; d++, now += 86_400_000) for (let i = 0; i < a && runs < RUNS; i++) {
      const row = rows[Math.floor(r() * rows.length)], seed = 1 + Math.floor(r() * 1e6) + 29, today = M.calendar(now + (cheat && r() < 0.3 ? (r() < 0.5 ? -1 : 1) * 86_400_000 : 0)).day; runs++;
      if (row[1] >= L.held) long++;
      if (!F.rolls(seed) || !F.earned(5, row[1]) || row[2] < 0 || !F.dayOpen(box, today)) continue;
      assert.ok(F.stamp(box, today)); came++; mine++; perDay.set(today, (perDay.get(today) ?? 0) + 1); if (perDay.get(today) > 1) twice++;
      assert.equal(F.dayOpen(box, today), false);
    }
    players.push(mine); best = Math.max(best, ...perDay.values(), 0);
  }
  console.log(`rare: ${runs} runs, Heat 5 held a minute in ${long} (${(100 * long / runs).toFixed(1)}%); it came in ${came}: 1 in ${(long / came).toFixed(1)} of those, 1 in ${(runs / came).toFixed(0)} of all; most in one day ${best}`);
  assert.equal(twice, 0); assert.ok(best <= 1); assert.ok(long / came > 20 && long / came < 31, 'about one in twenty-five');
  // nothing opens the day again
  const store = new Map(), box = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  assert.ok(F.dayOpen(box, '2026-12-21')); F.stamp(box, '2026-12-21'); for (const d of ['2026-12-21', '2026-12-20', '2020-01-01', '']) assert.equal(F.dayOpen(box, d), false, d); assert.ok(F.dayOpen(box, '2026-12-22'));
  store.set(F.STAMP_KEY, 'not json'); assert.equal(F.lastDay(box), ''); store.set(F.STAMP_KEY, '{"day":5}'); assert.equal(F.lastDay(box), '');
  // and the die is fair, whichever way the seeds come
  let n = 0; for (let s = 1; s <= 1e6; s++) if (F.rolls(s + 29)) n++; assert.ok(Math.abs(n / 1e6 - 1 / L.odds) < 0.001, String(n)); console.log(`  over every seed the game can draw: 1 in ${(1e6 / n).toFixed(2)}`);
}

// ------------------------------------------------------------------------------------------------ what it pays
if (ONLY.includes('pay')) {
  const { build } = await import('esbuild');
  const { outputFiles: [js] } = await build({ bundle: true, write: false, platform: 'node', format: 'cjs', define: { 'import.meta.env': '{}' }, stdin: { resolveDir: process.cwd(), contents: `
    export {startWallet} from './src/ultra/wallet'; export {findsLeft} from './src/ultra/bridge'; export {found} from './src/ultra/events'; export {Finds,BOX_KEY} from './src/game/pursuit/finds';` } });
  const KEY = 'oc.ultra.sandbox.v1', tick = async () => { for (let i = 0; i < 40; i++) await null; await new Promise((r) => setTimeout(r, 0)); for (let i = 0; i < 40; i++) await null; };
  // one browser (its storage and its lock) with any number of tabs, as tests/pursuit-gems.mjs has it; in each tab the game's own
  // LoopTrack, Gems and Finds over a straight road, the real wallet behind them
  const ctrl = new Float64Array(3 * 201); for (let i = 0; i <= 200; i++) { ctrl[i * 3] = 0; ctrl[i * 3 + 1] = i * 60; ctrl[i * 3 + 2] = 0; }
  const road = new M.Path(1, 'm', 5, ctrl); road.label = 'Test';
  function browser(now) {
    const store = new Map(), tabs = [], queue = new Map(), clock = { now };
    const locks = { request(name, fn) { const run = (queue.get(name) ?? Promise.resolve()).then(fn); queue.set(name, run.catch(() => {})); return run; } };
    const B = { store, clock, ledger: () => JSON.parse(store.get(KEY) ?? 'null'), box: () => [...store.keys()].filter((k) => k.startsWith('tsu.finds.')).length, rides: () => (B.ledger()?.history ?? []).filter((e) => e.label === 'Found on the loop track').map((e) => e.gems) };
    B.open = async () => {
      const window = new EventTarget(), mod = {}, tab = { window, cash: 0, closed: false };
      const localStorage = { get length() { return store.size; }, key: (i) => [...store.keys()][i] ?? null, getItem: (k) => store.get(k) ?? null, removeItem: (k) => store.delete(k), setItem: (k, v) => { store.set(k, String(v)); for (const t of tabs) if (t !== tab && !t.closed) { const e = new Event('storage'); e.key = k; t.window.dispatchEvent(e); } } };
      class Clock extends Date { constructor(...a) { if (a.length) super(...a); else super(clock.now); } static now() { return clock.now; } }
      new Function('module', 'window', 'localStorage', 'navigator', 'Date', js.text)(mod, window, localStorage, { locks }, Clock);
      const W = mod.exports; tab.finds = new W.Finds(localStorage, (c, done) => W.found(c, (n) => { if (!tab.closed) done(n); }), W.findsLeft, (n) => { tab.cash += n; });
      tab.gems = new M.Gems(); tab.loop = new M.LoopTrack(localStorage, tab.gems, tab.finds, () => M.calendar(clock.now).day);
      tabs.push(tab); W.startWallet(); await tick(); tab.finds.flush(); await tick();
      tab.world = { net: { near: () => [] }, T: { cops: [], cars: [], part() {} }, busy: false, open: () => true, top: 90, X: { heat: 5, bar: { held: 99 }, squad: { phase: 'free' }, strips: { list: [] }, jets: { called: false, open: 0 }, gold: 0, tyres: { flat: 0 } } };
      const p = tab.p = new (Object.getPrototypeOf(g.phys).constructor)(); p.auto = true;
      tab.view = () => ({ path: road, s: p.s, d: p.d, v: p.vx, altitude: p.air.alt, psi: p.psi });
      // a run in which it is due: true if it came (`shy`: the day is asked first, as always)
      tab.run = () => { tab.loop.off(); tab.finds.begin(true); tab.loop.begin(true, 1, false); tab.loop.chosen = true; tab.loop.ready(false); p.placeAt(road, 200, road.laneCenter(2), 70); for (let i = 0; i < 200 && !tab.loop.live; i++) tab.loop.tick(DT * 4, tab.view(), tab.world); return tab.loop.live; };
      tab.mount = () => { for (let i = 0; i < 4000 && !tab.loop.riding; i++) { p.s += p.vx * DT; if (tab.loop.tick(DT, tab.view(), tab.world)) tab.loop.take(p, tab.world); } return tab.loop.riding; };
      // the ride: `skill` 1 goes for every stone; stops after `secs`
      tab.ride = (secs = 99) => { const Q = tab.loop, G = Q.laid, sp = M.spot(); for (let t = 0; t < secs && Q.riding; t += DT) { let want = 0, near = 1e9; for (const s of tab.gems.list) if (s.gone < 0) { if (s.alongX !== s.x) { s.alongX = s.x; s.along = along(G, s, sp); } const l = s.along; if (l.l > Q.l + 2 && l.l < near) { near = l.l; want = l.u; } } if (near > Q.l + 260) want = Q.u; const e = (want - Q.u) / Math.max(0.12, Math.min(0.5, (near - Q.l) / Q.v)); Q.step(DT, Math.max(-1, Math.min(1, e / L.ride.side)), p, tab.world); } return Q.log.at(-1); };
      return tab;
    };
    return B;
  }
  const along = (G, s, sp) => { let best = null, d0 = 1e9; for (let l = 0; l < G.length; l += 2) { G.spot(l, 0, 0, sp); const dx = s.x - sp.x, dy = s.y - sp.y, dz = s.z - sp.z, d = dx * dx + dy * dy + dz * dz; if (d < d0) { d0 = d; const rx = sp.ty * sp.uz - sp.tz * sp.uy, ry = sp.tz * sp.ux - sp.tx * sp.uz, rz = sp.tx * sp.uy - sp.ty * sp.ux; best = { l, u: dx * rx + dy * ry + dz * rz }; } } return best; };
  const NOON = day('2026-12-21T20:00:00Z'), DAYMS = 86_400_000; let n = 0; const check = (name, got, want) => { assert.deepEqual(got, want, name); n++; };
  { // the whole of it
    const B = browser(NOON), t = await B.open(); assert.ok(t.run() && t.mount()); const l = t.ride(); await tick();
    check('all forty can be had by driving, and are paid', [l.end, l.gold, B.rides(), B.ledger().gems, t.cash], ['landed', 40, [40], 40, 0]);
    t.loop.off(); t.loop.off(); t.finds.settle(); await tick(); check('ending again adds nothing', B.rides(), [40]);
    check('no second one that day', [t.run(), t.run()], [false, false]);
    B.clock.now += 3 * 3600_000; check('nor later that day', t.run(), false);
    B.clock.now = NOON - 2 * DAYMS; check('nor with the clock set back', t.run(), false);
    B.clock.now = NOON + DAYMS; assert.ok(t.run() && t.mount()); t.ride(); await tick(); check('the next day, another', B.rides(), [40, 40]);
    B.clock.now = NOON; check('and back again: none', t.run(), false);
  }
  { // restarted, or left, in the middle
    const B = browser(NOON), t = await B.open(); assert.ok(t.run() && t.mount()); t.ride(16); const had = t.loop.gold; assert.ok(had > 5 && had < 40); const again = t.run(); await tick();
    check('a restart in the middle writes what was found, once, and the day has had its ribbon', [again, B.rides()], [false, [had]]);
    t.loop.off(); await tick(); check('and never again', B.rides(), [had]);
  }
  { // a day the wallet has paid already (another phone): silver
    const B = browser(NOON), t = await B.open(); t.run(); t.mount(); t.ride(); await tick(); B.store.delete('tsu.loop'); assert.ok(t.run() && t.mount()); const l = t.ride(); await tick();
    check('a second ride the same day is silver', [l.gold, l.silver, B.rides(), t.cash], [0, 40, [40], 400]);
  }
  { // two tabs up there at once, neither having heard of the other
    const B = browser(NOON), a = await B.open(), b = await B.open(); assert.ok(a.run()); check('the second tab finds the day written', b.run(), false);
    B.store.delete('tsu.loop'); assert.ok(b.run()); assert.ok(a.mount() && b.mount()); a.ride(); b.ride(); await tick(); await tick();
    check('two rides at once: one is paid, the other turns to cash', [B.rides(), a.cash + b.cash], [[40], 400]);
  }
  { // the page goes away in the middle: for good
    const B = browser(NOON), a = await B.open(); a.run(); a.mount(); a.ride(16); const had = a.loop.gold; a.loop.save(); a.loop.save(); await tick(); check('put by, not written', [B.rides(), B.box()], [[], 1]);
    a.closed = true; await B.open(); check('the next page writes it', [B.rides(), B.box()], [[had], 0]); await B.open(); check('once', B.rides(), [had]);
  }
  { // it only went to the background, and the ride goes on
    const B = browser(NOON), a = await B.open(); a.run(); a.mount(); a.ride(16); a.loop.save(); a.ride(); await tick(); check('the whole ride, once', [B.rides(), B.box(), a.cash], [[40], 0, 0]);
  }
  { // it went to the background, another tab opened and wrote it, and then the ride went on
    const B = browser(NOON), a = await B.open(); a.run(); a.mount(); a.ride(16); const had = a.loop.gold; a.loop.save(); await B.open(); await tick(); check('written by the other', B.rides(), [had]); a.ride(); await tick();
    check('what was still to come has no room any more: cash', [B.rides(), a.cash], [[had], (40 - had) * 10]);
  }
  { // midnight passes while you are up there
    const B = browser(day('2026-12-22T07:59:50Z')), t = await B.open(); assert.equal(M.calendar(B.clock.now).day, '2026-12-21'); t.run(); t.mount(); t.ride(16); B.clock.now += 40_000; t.ride(); await tick();
    check('paid once, on the day it ends', B.rides(), [40]); const again = t.run(); if (again) { t.mount(); t.ride(); await tick(); } check('a ride of the new day finds it spent', [again, B.rides(), t.cash], [true, [40], 400]);
  }
  { // a run an ad continued, and the runs that find nothing
    const B = browser(NOON), t = await B.open(); t.finds.begin(true); t.finds.close(); t.loop.begin(true, 1, false); t.loop.chosen = true; t.loop.ready(false); t.p.placeAt(road, 200, road.laneCenter(2), 70); for (let i = 0; i < 600; i++) t.loop.tick(DT * 4, t.view(), t.world);
    check('it does not come in a run an ad continued', [t.loop.live, B.store.get('tsu.loop') ?? null], [false, null]);
    t.loop.begin(false, 1, false); let k = 0; for (let s = 0; s < 1000; s++) { t.loop.begin(false, s, false); if (t.loop.chosen) k++; } check('nor in Free Drive, Cops & Robbers or a street chase', k, 0);
    t.run(); for (let i = 0; i < 1; i++) { t.p.d = road.laneCenter(0); for (let q = 0; q < 4000 && t.loop.live; q++) { t.p.s += t.p.vx * DT; t.loop.tick(DT, t.view(), t.world); } } check('missed: gone, and gone for the day', [t.loop.log.at(-1).end, t.run()], ['passed', false]);
  }
  console.log(`pay: ${n} checks hold`);
}

// ------------------------------------------------------------------------------------------------ nothing made while driving
if (ONLY.includes('alloc')) {
  // (no function is folded into its caller here, or what the traffic makes in a step would be put down to the hook that called it)
  (await import('node:v8')).setFlagsFromString('--no-turbo-inlining'); (await import('node:v8')).setFlagsFromString('--no-maglev-inlining');
  // V8's own sampling of every allocation (the short-lived ones too), each put down to the function that made it: the ribbon's files,
  // the game's hooks for it, and everything else; the picture's writing (loop-look.ts) and the frame's share included
  const { Session } = await import('node:inspector/promises'), { readFileSync } = await import('node:fs');
  const S = new Session(); S.connect(); await S.post('HeapProfiler.enable');
  await chase(11, 'rossini-gt', g.net.mains.find((m) => m.label === 'I-405 North')); const Q = g.loop, p = g.phys;
  g.placeCar(g.path, 5200, 2, 75); g.apLane = 2; g.fastForward(2, {}, 72);
  Q.off(); Q.look = null; Q.chosen = true; Q.ready(false, () => new M.LoopLook(Q.laid?.n ?? 0));
  const drive = (stop, most) => { let n = 0; for (; n < most * 60 && !stop(); n++) { g.fastForward(1 / 60 - 1e-6, {}, 72); g.loopFrame(1 / 60); g.loop.pose(1, g.car.root); g.loop.view(1 / 60, true, false, false, g.car.root, g.wantP, g.wantQ, 60); if (Q.look) for (const a of [Q.look.A, Q.look.B]) for (let i = 0; i < a.length; i++) a[i].clearUpdateRanges(); } return n; };
  const lines = {}; const owner = (f) => { if (!f.url.includes('headless')) return ''; const L = lines[f.url] ??= src; let i = f.lineNumber; while (i >= 0 && !L[i].startsWith('// src/') && !L[i].startsWith('// node_modules/')) i--; return i < 0 ? '' : L[i].slice(3); };
  const src = source.split('\n');
  // (each allocation down to V8's smallest, 16 bytes: a number put in a box, which the engine does by itself wherever a number crosses
  // from one function to another. Anything larger is something the code made: an object, an array, a function)
  const rows = [], sample = async (name, frames) => {
    await S.post('HeapProfiler.startSampling', { samplingInterval: 8, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    const n = drive(() => false, frames / 60), { profile } = await S.post('HeapProfiler.stopSampling'), nodes = new Map(), by = {}, each = new Map(); let made = 0, once = 0, boxes = 0, all = 0;
    const walk = (q) => { nodes.set(q.id, q); q.children.forEach(walk); }; walk(profile.head);
    for (const x of profile.samples) { all += x.size; const c = nodes.get(x.nodeId).callFrame, w = owner(c); if (!w.includes('pursuit/loop/') && !/^loop[A-Z]/.test(c.functionName)) continue; if (x.size <= 16) { boxes += x.size; continue; } const k = `${c.functionName} (${w.split('/').pop()}), ${x.size} bytes`; each.set(k, (each.get(k) ?? 0) + 1); once += x.size; }
    // (made every frame: the same function, the same size, at least as often as there were frames. What comes once is the engine's own
    // compiled code for a function that has just become warm, or a thing that happens once: the landing's claim)
    for (const [k, c] of each) if (c >= n) { by[k] = c; made += c * parseInt(k.split(', ')[1]); once -= c * parseInt(k.split(', ')[1]); }
    rows.push({ name, n, once, made: made / n, boxes: boxes / n, all: all / n, by }); console.log(`  ${name}: ${n} frames; the ribbon made ${(made / n).toFixed(0)} bytes a frame, ${(once / 1024).toFixed(1)} kB once (and boxed numbers ${(boxes / n / 1024).toFixed(1)} kB), the whole game ${(all / n / 1024).toFixed(0)} kB a frame ${made ? JSON.stringify(by) : ''}`);
  };
  const place = () => { g.loop.off(); g.placeCar(g.findMain('I-405 North'), 5200, 2, 75); g.apLane = 2; Q.since = 0; g.traffic.cars.length = 0; g.fastForward(1, {}, 72); };
  const put = () => { if (!g.loopNow(520)) throw Error('no room'); g.apLane = Q.log.at(-1).lane; };
  const at = (k, x) => () => !Q.riding || Q.l >= Q.laid.where(k, x);
  console.log('alloc:');
  // (three rounds first: what is measured is the compiled code, not its warming up)
  for (let i = 0; i < 3; i++) { place(); put(); drive(() => Q.riding, 20); assert.ok(Q.riding, `driven onto: ${JSON.stringify(Q.log.at(-1))} ${g.path.label} ${p.s.toFixed(0)} ${p.d.toFixed(1)} ${p.vx.toFixed(0)} ${g.over}`); drive(() => !Q.riding, 60); drive(() => false, 3); }
  place(); await sample('road, no ribbon', 12); put(); await sample('it unrolls', 20); await sample('approach', 12); drive(() => p.s > Q.laid.s0 - 120, 20); await sample('at its foot', 12); drive(() => Q.riding, 20); assert.ok(Q.riding);
  await sample('driven onto', 12); for (const [k, x] of [['climb', 0.4], ['loop', 0.3], ['cork', 0.3], ['spiral', 0.5], ['gap', 0.3], ['dive', 0.6]]) { drive(at(k, x), 60); await sample(k, 12); }
  drive(() => !Q.riding || Q.laid.length - Q.l < 9, 60); await sample('landing', 12); assert.ok(!Q.riding); await sample('after', 12);
  for (const r of rows) assert.equal(r.made, 0, `${r.name}: ${JSON.stringify(r.by)}`);
}
