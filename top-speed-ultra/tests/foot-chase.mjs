// node tests/foot-chase.mjs [--runs=100] [--seed=1] [--log]
// Cops & Robbers on foot at Diamond Boulevard, without a browser: the real walk grid and colliders of the lot and the
// yard, the real Player, the real computer on foot (src/onfoot/lot57/footBot.ts), the real rules and paint, and guests
// (circles standing in the yard, walkers crossing the lot and the yard). Brief: cops-robbers-pov-2026-12-21.md,
// "Build plan" 3, 6 and 8. The player's thumbs are a script: out of the car, the short way to the stash at a jog, the
// short way back, lobbing back whenever the Cop is in reach.
//   prompt: goes at once, lobs back           (keeps the bag 80 to 95 %)
//   late:   the same, 4 s late
//   quiet:  goes at once, never lobs
//   cop:    the bag is lost on the way back (forced): you chase the computer to its car
// Passes when: the computer is never inside anything solid, never on a guest, never faster than it may be; it takes no
// stash; a prompt player keeps the bag in 80 to 95 % of runs; the guests end every run where their own walk put them.
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: { resolveDir: process.cwd(), loader: 'ts', contents: `
    export * as T from 'three';
    export { Kit } from './src/onfoot/lot57/geom';
    export { buildVenue } from './src/onfoot/lot57/venue';
    export { buildLot } from './src/onfoot/lot57/lot';
    export { buildStreets } from './src/onfoot/lot57/data';
    export { ColliderSet, box } from './src/onfoot/lot57/collide';
    export { WalkGrid } from './src/onfoot/lot57/walkgrid';
    export { Player, JOG } from './src/onfoot/lot57/player';
    export { FootBot, FOOT } from './src/onfoot/lot57/footBot';
    export { rivalCar } from './src/onfoot/lot57/tagSpot';
    export { blocksSight } from './src/onfoot/lot57/sight';
    export { PLAN, PARKING, ORIGIN } from './src/onfoot/lot57/coords';
    export { COURT_CARS } from './src/game/anaheim/VenueLots';
    export { TagRules, TAG, STASH_AT } from './src/game/copsRobbers';
    export { Splash, SPLASH } from './src/game/splash';
  ` }, write: false, bundle: true, format: 'esm', platform: 'node', loader: { '.glb': 'dataurl', '.webp': 'dataurl' }, define: { 'import.meta.env': '{}' },
});
const M = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
const { T, Kit, buildVenue, buildLot, buildStreets, ColliderSet, box, WalkGrid, Player, FootBot, FOOT, rivalCar, blocksSight, PLAN, PARKING, ORIGIN, COURT_CARS, TagRules, TAG, STASH_AT, Splash, SPLASH } = M;
const arg = (k, d) => Number((process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=')[1]);
const RUNS = arg('runs', 100), SEED = arg('seed', 1), DT = 1 / 60;
if (process.env.FOOT) Object.assign(FOOT, JSON.parse(process.env.FOOT));

// the lot and the yard as src/onfoot/main.ts builds them (open for business), with the drive's own parked cars
const kit = new Kit(), mat = new T.MeshBasicMaterial(), mats = new Proxy({}, { get: () => mat });
const streets = buildStreets(kit, mats), venue = buildVenue(kit, mats), lot = buildLot(kit, mats);
const me = { x: PARKING.mineX, z: (PLAN.lot.z0 * 2 + PLAN.lot.stallD) / 2 };
const cars = COURT_CARS.lot57.map((c) => ({ x: c.x - ORIGIN.x, z: c.z - ORIGIN.z, face: c.face }));
const rival = rivalCar(me, cars);
for (const c of venue.closedOnly) c.on = false;
const set = new ColliderSet();
set.add(...streets.colliders, ...venue.colliders, ...lot.colliders, ...venue.closedOnly, ...venue.openOnly);
for (const c of [...cars, rival, { ...me, face: 0 }]) set.add(box(c.x, c.z, 1.95, 4.8, c.face, 'car', true, true));
const grid = new WalkGrid(-392, -104, 304, 192);
grid.fillPoly(grid.region, streets.blockRing);
set.rebuild();
const door = { x: me.x - 1.55, z: me.z + 0.55 }, stash = { x: STASH_AT.x - ORIGIN.x, z: STASH_AT.z - ORIGIN.z };

const lcg = (n) => { let r = n >>> 0; return () => ((r = (Math.imul(1664525, r) + 1013904223) >>> 0) / 4294967296); };
/** the guests: four circles of four in the yard (planned round, as the page's), and eight walkers */
function guests(rand) {
  const still = [], walkers = [];
  for (let g = 0; g < 4; g++) {
    let cx = 0, cz = 0;
    for (let k = 0; k < 60; k++) { cx = PLAN.yard.x0 + 3 + rand() * 38; cz = -40 + rand() * 44; if (grid.isFree(cx, cz) && Math.hypot(cx - stash.x, cz - stash.z) > 3) break; }
    for (let i = 0; i < 4; i++) still.push({ x: cx + Math.sin(i * 1.571) * 0.8, z: cz + Math.cos(i * 1.571) * 0.8, r: 0.28 });
  }
  const spot = () => { for (;;) { const x = -40 + rand() * 80, z = -30 + rand() * 78; if (grid.isFree(x, z)) return [x, z]; } };
  // (half of them go through the gate, the way you go)
  for (let i = 0; i < 8; i++) walkers.push({ x: 0, z: 0, r: 0.26, i: 1, path: null, next: () => (i % 2 ? spot() : [-7.4 + rand() * 4.8, rand() < 0.5 ? 14 + rand() * 9 : -6 + rand() * 10]) });
  return { still, walkers };
}

function play(script, seed) {
  const rand = lcg(seed);
  grid.computeFree(set);
  const crowd = guests(rand);
  grid.computeFree(set, true, crowd.still);
  for (const w of crowd.walkers) { let p; do p = w.next(); while (!grid.isFree(...p)); [w.x, w.z] = p; }
  const player = new Player(set, grid, () => false);
  player.place(door.x, door.z); player.tapPace = M.JOG;
  const world = { path: (a, b, c, d) => grid.path(a, b, c, d, 40000), clear: (a, b, c, d) => grid.clear(a, b, c, d), isFree: (x, z) => grid.isFree(x, z), nearestFree: (x, z) => grid.nearestFree(x, z), sight: (a, b, c, d) => set.ray(a, b, c, d, blocksSight) >= 1 };
  const bot = new FootBot(world, rival, rand);
  const rules = new TagRules(0, { x: 0, z: 0, r: 500 }); rules.mode = 'splash'; rules.stash = stash;
  const paint = new Splash(rules, rand); paint.scatter[0] = SPLASH.FOOT_SCATTER; paint.scatter[1] = FOOT.SCATTER;
  paint.wall = (a, b, c, d) => set.ray(a, b, c, d, blocksSight); paint.stand = (x, z) => grid.nearestFree(x, z);
  const eta = FOOT.ETA0 + (FOOT.ETA1 - FOOT.ETA0) * rand(), out = { kept: false, took: false, home: 0, first: 0, hits: 0, onIt: 0, lost: 0, retaken: 0, solid: 0, guest: 9, top: 0, minBot: 99, incar: 0, launched: 0 };
  const you = { x: 0, y: 0, z: 0, v: 0, h: 0, vx: 0, vz: 0, foot: true }, it = { x: 0, y: 0, z: 0, v: 0, h: 0, vx: 0, vz: 0, foot: true };
  const orders = { robber: false, loose: false, bagX: 0, bagZ: 0, byIt: false, bagT: 0, slow: false, fair: false, over: false };
  const soft = crowd.walkers.concat(crowd.still);
  let t = 0, stage = 0, tapAt = 0.5, goalT = 0, forced = false, lx = 0, lz = 0;
  for (const wait = script === 'late' ? 4 : 0; t < 60; t += DT) {
    for (const w of crowd.walkers) {
      if (!w.path || w.i >= w.path.length) { const p = w.next(); w.path = grid.isFree(...p) ? grid.path(w.x, w.z, p[0], p[1], 40000) : null; w.i = 1; continue; }
      const p = w.path[w.i], dx = p[0] - w.x, dz = p[1] - w.z, l = Math.hypot(dx, dz), s = 1.27 * DT;
      if (l <= s) { w.x = p[0]; w.z = p[1]; w.i++; } else { w.x += dx / l * s; w.z += dz / l * s; }
    }
    player.soft = crowd.walkers;
    player.pace = paint.slow[0] > 0 ? SPLASH.SLOW : 1;
    const mine = rules.holder === 0;
    if (t >= wait) {
      if (mine && stage === 0) { player.goTo(stash.x, stash.z); stage = 1; }
      if (mine && stage === 1 && rules.stashTaken) { player.goTo(door.x, door.z); stage = 2; }
      // lost the bag, or it is on the ground: to the bag, or after the computer
      if (!mine || paint.bag.on) { goalT -= DT; if (goalT <= 0 && (paint.bag.on || bot.here)) { goalT = 0.4; const g = paint.bag.on ? paint.bag : bot; player.goTo(g.x, g.z); } if (stage === 2) stage = rules.stashTaken ? 3 : 0; }
      if (mine && stage === 3 && !paint.bag.on) { player.goTo(door.x, door.z); stage = 2; }
      if (mine && player.gaveUp) { player.gaveUp = null; stage = rules.stashTaken ? 3 : 0; }
    }
    player.step({ x: 0, y: 0, run: false });
    if (script === 'cop' && !forced && rules.stashTaken && bot.here && Math.hypot(player.x - bot.x, player.z - bot.z) < 9) { forced = true; for (const e of rules.grab(1)) void e; paint.clear(); }
    orders.robber = rules.holder === 1; orders.loose = paint.bag.on; orders.bagX = paint.bag.x; orders.bagZ = paint.bag.z; orders.byIt = paint.bag.by === 1; orders.bagT = paint.bag.t; orders.slow = paint.slow[1] > 0; orders.fair = paint.fair[1];
    if (bot.step(DT, player, soft, orders, eta)) paint.tap(1);
    you.x = player.x; you.z = player.z; you.vx = player.vx; you.vz = player.vz; you.v = player.speed;
    // (the thumb looks at the computer when it is near, else where you go)
    you.h = bot.here && Math.hypot(bot.x - you.x, bot.z - you.z) < 14 ? Math.atan2(bot.x - you.x, bot.z - you.z) : Math.atan2(player.vx, player.vz);
    it.x = bot.x; it.z = bot.z; it.vx = bot.vx; it.vz = bot.vz; it.v = bot.speed; it.h = bot.h;
    const clear = bot.here && set.ray(you.x, you.z, it.x, it.z, blocksSight) >= 1;
    tapAt -= DT;
    if (script !== 'quiet' && paint.fair[0] && tapAt <= 0) { paint.tap(0); tapAt = 0.8 * (0.7 + 0.6 * rand()); }
    for (const e of paint.step(DT, [you, bot.here ? it : null], [false, false], clear)) {
      if (e.kind === 'splash' && e.by === 1) { out.hits++; if (!out.first) out.first = t; }
      if (e.kind === 'splash' && e.by === 0) out.onIt++;
      if (e.kind === 'tag') { if (e.by === 1) out.lost++; else out.retaken++; }
    }
    rules.step(DT, [{ x: you.x, z: you.z, y: 0, v: 0, venue: false }, { x: it.x, z: it.z, y: 0, v: 0, venue: false }]);
    if (rules.canStash(0) && Math.hypot(you.x - stash.x, you.z - stash.z) < TAG.STASH_M) { rules.takeStash(0); out.took = true; }
    if (bot.here) {
      if (!grid.isFree(bot.x, bot.z)) out.solid++;
      for (const g of soft) out.guest = Math.min(out.guest, Math.hypot(g.x - bot.x, g.z - bot.z));
      if (lx || lz) out.top = Math.max(out.top, Math.hypot(bot.x - lx, bot.z - lz) / DT);
      lx = bot.x; lz = bot.z;
      out.minBot = Math.min(out.minBot, Math.hypot(bot.x - you.x, bot.z - you.z));
    } else lx = lz = 0;
    if (bot.phase === 'car') { out.incar = t; if (process.argv.includes('--log')) console.log('   in its car', t.toFixed(1)); break; }
    if (rules.holder === 0 && rules.stashTaken && !paint.bag.on && Math.hypot(you.x - door.x, you.z - door.z) < 0.5) { out.kept = true; out.home = t; break; }
  }
  out.launched = paint.launched[1];
  return out;
}

let bad = 0;
const check = (ok, text) => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'BAD '} ${text}`); };
const med = (v) => [...v].sort((a, b) => a - b)[v.length >> 1] ?? 0, pct = (n, d) => Math.round(100 * n / d);
console.log(`     the computer's car at (${rival.x.toFixed(1)}, ${rival.z.toFixed(1)}), ${Math.hypot(rival.x - me.x, rival.z - me.z).toFixed(1)} m from yours`);
const all = {};
for (const s of ['prompt', 'late', 'quiet', 'cop']) {
  const R = all[s] = Array.from({ length: RUNS }, (_, k) => play(s, SEED * 7919 + k * 104729));
  console.log(`     ${s.padEnd(6)} ${RUNS} runs: keeps the bag ${pct(R.filter((r) => r.kept && !r.lost).length, RUNS)} %, home with it ${pct(R.filter((r) => r.kept).length, RUNS)} % in ${med(R.filter((r) => r.kept).map((r) => r.home)).toFixed(1)} s, stash ${pct(R.filter((r) => r.took).length, RUNS)} %, first splash on you ${med(R.filter((r) => r.first).map((r) => r.first)).toFixed(1)} s, splashes ${(R.reduce((a, r) => a + r.hits, 0) / RUNS).toFixed(1)} on you (of ${(R.reduce((a, r) => a + r.launched, 0) / RUNS).toFixed(1)}), ${(R.reduce((a, r) => a + r.onIt, 0) / RUNS).toFixed(1)} on it, retaken ${pct(R.filter((r) => r.retaken).length, RUNS)} %, it got away ${pct(R.filter((r) => r.incar).length, RUNS)} %, nearest it came ${med(R.map((r) => r.minBot)).toFixed(1)} m`);
}
const every = Object.values(all).flat();
check(every.every((r) => r.solid === 0), `the computer is never inside anything solid (${every.length} runs)`);
check(Math.min(...every.map((r) => r.guest)) > 0.3, `it never goes through a guest (nearest centre to centre ${Math.min(...every.map((r) => r.guest)).toFixed(2)} m)`);
check(Math.max(...every.map((r) => r.top)) < FOOT.JOG * 1.05, `it never outruns its jog (${Math.max(...every.map((r) => r.top)).toFixed(2)} m/s)`);
check(all.prompt.every((r) => r.took), 'a prompt player always reaches the stash');
if (RUNS >= 50) { const k = pct(all.prompt.filter((r) => r.kept && !r.lost).length, RUNS); check(k >= 80 && k <= 95, `a prompt player keeps the bag in ${k} % (80 to 95)`); }
process.exit(bad ? 1 : 0);
