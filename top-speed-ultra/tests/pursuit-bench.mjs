// The Pursuit bench without a browser: the game's own simulate() (physics, roads, traffic, patrol cars, contacts, the
// Busted meter, the floors) on the real network at 120 Hz, driven by the same bot as tests/max-heat.mjs --only=run
// (max-heat-lib.mjs heatRun). Nothing is drawn and no sound is made; everything the rules read is the game's, on a Game
// made without its constructor (as tests/drive-retirement.mjs does). A browser run gives two or three ends in two
// minutes; "a run lasts as long as today within 15 %" (owner-refs/briefs/speed-2026-12-21.md) needs hundreds.
//   node tests/pursuit-bench.mjs [--cars=rossini-gt,...] [--heat=1,2,3,4,5] [--runs=60] [--max=180] [--h=0.15]
//                                [--src=dir] [--json=path] [--seed=100] [--samepedal]
// --src: another checkout's top-speed-ultra, for the before column (Pursuit's rules, traffic, roads and cars are all that
// tree's own; only the bot is this one's). --samepedal: the bot holds its old pedal instead of its old speeds.
// Also, per car and heat: how a unit 45 m behind follows a flat-out pull from 60 to 150 mph on an empty road (the most it
// drops back, and when it is back within 45 m), so "police keep up" is a number too.
import { build } from 'esbuild';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { heatRun } from './max-heat-lib.mjs';

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '..'), out = join(here, 'out');
mkdirSync(out, { recursive: true });
const arg = (k, d) => { const a = process.argv.find((a) => a.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const src = resolve(arg('src', root)), CARS = arg('cars', 'rossini-gt,rossini-corsa').split(','), HEATS = arg('heat', '1,2,3,4,5').split(',').map(Number);
const RUNS = Number(arg('runs', 60)), MAX = Number(arg('max', 180)), H = Number(arg('h', 0.15)), SEED = Number(arg('seed', 100)), SAME = process.argv.includes('--samepedal');
const file = join(out, `pursuit-bench.${src === root ? 'cur' : 'src'}.${process.pid}.mjs`);
await build({
  stdin: { resolveDir: src, loader: 'ts', contents: `
    export { Game } from './src/game/Game'; export { Network } from './src/game/world/Network'; export { Traffic } from './src/game/traffic/Traffic';
    export { CarPhysics, SPEC } from './src/game/vehicle/Physics'; export * from './src/game/cars';
    export { Effects } from './src/game/drivers'; export { Pickups } from './src/game/pickups'; export { RunHighlights } from './src/game/runHighlights';
    export { HyperAbility } from './src/game/vehicle/HyperAbility'; export { MinuteMeter, DriftTracker } from './src/game/bests'; export { DENSITY, assistsFor } from './src/game/settings';
    ${existsSync(join(src, 'src/game/pursuit/Chase.ts')) ? "export { Chase } from './src/game/pursuit/Chase';" : ''}
    ${existsSync(join(src, 'src/game/pursuit/Drops.ts')) ? "export { Drops } from './src/game/pursuit/Drops';" : ''}` },
  define: { 'import.meta.env': '{}' }, bundle: true, write: true, outfile: file, platform: 'node', format: 'esm', logLevel: 'error', nodePaths: [join(root, 'node_modules')],
  loader: { '.webp': 'empty', '.m4a': 'empty', '.html': 'empty', '.css': 'empty', '.glb': 'empty' },
});
const M = await import(pathToFileURL(file).href);
const net = await M.Network.load();
const nil = () => {}, quiet = new Proxy({}, { get: () => nil });
// one game, reused: a run resets what start('survival') resets
const traffic = new M.Traffic(net); traffic.viewAhead = 900 * 0.95;                 // (max-heat.mjs runs on Low)
const D = M.DENSITY.light;
const g = Object.create(M.Game.prototype);
const put = (o) => { for (const k in o) Object.defineProperty(g, k, { value: o[k], writable: true, configurable: true, enumerable: true }); };   // (over a getter too)
put({
  net, traffic, phys: new M.CarPhysics(), settings: { handling: H, density: 'light', camera: 'chase', ultra: false }, govTraffic: 0,
  input: { c: { throttle: 0, brake: 0, steer: 0, handbrake: false, lookBack: false, lookYaw: 0, lookPitch: 0, analog: true, thrust: 0 }, steerAsked: false, brakeAsked: false, gasAsked: 0 },
  env: { grip: 1, wet: 0, visibility: 1, daylight: 1 }, car: quiet, audio: new Proxy({}, { get: (_, k) => (k === 'abilitySting' ? () => [] : nil) }), chase: M.Chase ? new M.Chase() : undefined, drops: M.Drops ? new M.Drops(null, nil, () => ({ road: 0, ride: 0, wallet: '' }), nil) : undefined, cam: 'cockpit', soundtrack: quiet, ev: { toast: nil, loading: nil }, hyper: new M.HyperAbility(), jets: quiet,
  profile: { add: () => ({}), setEarnedCars: nil, p: {} }, rewardsDrive: { drive: nil }, earned: nil,
  progress: { s: { miles: 0 }, tick: nil, chase: nil, earnedCars: () => [], recentDriverInput: false }, highlights: new M.RunHighlights(),
  fx: new M.Effects(), fxEnded: [], pickups: Object.assign(Object.create(M.Pickups.prototype), { list: [], tick: () => null }), held: null, cands: [], passEvents: [], visited: new Set(), route: [], routeTarget: null,
  gripBoost: 1, carGrip: 1, worldScale: 1, earnCap: 0, steps: 0, switches: 0, time: 0, autoDrive: false, attract: false, deviceRun: null, paused: true, photo: null, intro: null,
  hopLog: { apex: 0, air: 0 }, dip: { a: 0, t: 1 }, head: { x: 0, y: 0, z: 0, set: nil }, prof: { t: 0, dist: 0, paid: 0, flush: 0 }, pin: {}, pace: 0, top: 0, cashMult: 1, tileOwed: false,
  bests: { minute: new M.MinuteMeter(), drift: new M.DriftTracker(), diff: 'medium', board: 'race', stored: 1e9, toasted: true, eased: false, crashes: 0, forgiven: 0, forgiveUntil: 0, banked: false },
  poseT: 0, abilityEndHeld: false, focusOnLand: false, ghostOut: null, cam: 'chase', camBlend: 1, mode: 'survival', runDiff: 'medium', scoreHot: false, driving: 'rossini-gt',
  floorRule: true, heat5Traffic: undefined, heat4Traffic: undefined, floorGrace: undefined, apLane: 1,
});
// what a Game's fields hold that its constructor would have set, read off the class's own api; nothing here is a copy
const api = g.api;
g.heat5Traffic = api.HEAT5_TRAFFIC; g.heat4Traffic = api.HEAT4_TRAFFIC; g.floorGrace = api.FLOOR_GRACE_S.slice();
put({ stream: nil, setPaused: nil, recentre: nil, stopMile: nil, navNow: nil, endIntro: nil });
let reason = null;
g.endRun = (r) => { g.over = true; reason = r; };
globalThis.window = { __game: g };

// the hotter Pursuit's own state (src/game/pursuit/Chase.ts), as Game.start and tests/max-heat-sim.mjs set it; a tree without it has none
function chaseFrom(tune, heat, seed) {
  if (!g.chase) return;
  g.beginChase(); g.chase.reset({ seed, heat, top: M.topSpeed(tune), mass: tune.mass });
  for (const k of Object.keys(g.chase.rules)) g.chase.rules[k] = true;
}

function run(car, heat, seed) {
  const tune = M.tuneFor(M.carById(car), 'survival');
  g.driving = car; g.carGrip = M.applyCar(tune); g.phys = new M.CarPhysics(); g.phys.auto = true;
  g.over = false; reason = null; globalThis.window.__mh = undefined; globalThis.window.__reason = null;
  g.collisions = 0; g.steps = 0; g.streak = 0; g.bestStreak = 0; g.overtakes = 0; g.nearMisses = 0; g.combo = 1; g.comboT = 0; g.score = 0; g.distance = 0; g.shake = 0; g.shakeTime = 0; g.scrape = 0;
  g.fx.reset(); g.held = null; g.route = []; g.highlights = new M.RunHighlights();
  g.traffic.level = { perKmLane: D.perKmLane, bold: D.bold, speed: D.speed }; g.traffic.heatPace = 1; g.traffic.scale = 1;
  g.pur = { on: true, heat, t: 0, bust: 0, spawnT: 3, near: -1, tail: -1, warnT: 0, left: 0, block: 0, lane: 0, blockHeat: 0, under: 0, free: 0, cause: '' };
  chaseFrom(tune, heat, seed);
  let r = null, first = true;
  for (let left = MAX; left > 0.01 && !(r && r.over); left -= 20) { r = heatRun({ secs: Math.min(20, left), seed, first, heat, samePedal: SAME }); first = false; }
  return { t: r.t, ended: r.over ? reason + (/Busted/.test(reason) ? ` (${g.pur.cause})` : '') : null, under: r.under, mean: r.mean, vmax: r.vmax, changes: r.changes, walls: r.walls, hits: r.hits, slip: r.slipMax, cops: r.cops, near: g.pur.near };
}

// the nearest unit, looked at every step of a run: the share of the time one is within 60 m and within BUST_M (25 m) of you
const near = { n: 0, on: 0, close: 0 };
const ff = M.Game.prototype.fastForward;
put({ fastForward(dt, c) { ff.call(g, dt, c); if (g.pur.t > 8) { near.n++; if (g.pur.near >= 0 && g.pur.near < 60) near.close++; if (g.pur.near >= 0 && g.pur.near < 25) near.on++; } } });

// a unit 45 m behind and a flat-out pull from 60 mph to 150, then 150 held, on a straight with no traffic
function pull(car, heat) {
  const MPH = 2.236936, DT = 1 / 120;
  g.driving = car; g.carGrip = M.applyCar(M.tuneFor(M.carById(car), 'survival')); g.phys = new M.CarPhysics(); g.phys.auto = true; g.over = false; reason = null;
  g.traffic.level = { perKmLane: 0, bold: 0, speed: 1 }; g.traffic.reseed(5); g.traffic.heatPace = 1;
  g.pur = { on: true, heat, t: 60, bust: 0, spawnT: 1e9, near: -1, tail: -1, warnT: 0, left: 0, block: 0, lane: 0, blockHeat: heat, under: 0, free: 1e9, cause: '' };
  chaseFrom(M.tuneFor(M.carById(car), 'survival'), heat, 5); if (g.chase) for (const k of Object.keys(g.chase.rules)) g.chase.rules[k] = false;   // (nothing of the police on this road but the unit)
  g.copTune(); g.floorRule = false;
  const m = g.findMain('I-405 North'); g.placeCar(m, m.len * 0.12, 1, 60 / MPH);
  g.traffic.spawnCop(g.view(), 45, 1); const c = g.traffic.cars[0]; c.v = c.v0 = 60 / MPH;
  let most = 0, back = -1, t150 = -1;
  for (let t = 0; t < 60 && back < 0; t += DT) {
    // (the lane held by the autopilot, the pedal the bench's)
    const v = g.phys.vx; if (t150 < 0 && v >= 150 / MPH) t150 = t;
    g.autopilot(g.input.c, 200); g.input.c.throttle = t150 < 0 ? 1 : Math.max(0, Math.min(1, 0.5 + (150 / MPH - v))); g.input.c.brake = 0;
    g.simulate(DT); const gap = g.phys.s - c.s; if (gap > most) most = gap; else if (t150 >= 0 && gap < 45) back = t;
  }
  g.floorRule = true;
  return { t150: +t150.toFixed(1), most: +most.toFixed(0), back: +back.toFixed(1) };
}

const res = [];
for (const car of CARS) for (const heat of HEATS) {
  const t0 = Date.now(), rows = [], P = pull(car, heat); near.n = near.on = near.close = 0;
  if (!RUNS) { console.log(`${car.padEnd(18)} heat ${heat}: a pull to 150 (${P.t150} s) leaves a unit ${P.most} m back, on you again at ${P.back} s`); res.push({ car, heat, pull: P }); continue; }
  for (let i = 0; i < RUNS; i++) rows.push(run(car, heat, SEED + i));
  const driven = rows.reduce((a, r) => a + r.t, 0), ends = rows.filter((r) => r.ended), crash = ends.filter((r) => /Crash|wall/i.test(r.ended)).length, bust = ends.length - crash;
  // the mean time to an end, from the ends per second driven (runs still going at --max count their seconds): the
  // figure "a run lasts as long as today" is judged on; its standard error is about the figure over sqrt(ends)
  const why = {}; for (const r of ends) { const k = r.ended.replace(/Crashed into an? /, '').replace('Busted ', 'bust '); why[k] = (why[k] ?? 0) + 1; }
  const life = driven / Math.max(1, ends.length), sorted = rows.map((r) => r.t).sort((a, b) => a - b);
  const row = { car, heat, runs: rows.length, driven: +driven.toFixed(0), ends: ends.length, crash, bust, life: +life.toFixed(1), se: +(life / Math.sqrt(Math.max(1, ends.length))).toFixed(1), median: +sorted[sorted.length >> 1].toFixed(1),
    mph: +(rows.reduce((a, r) => a + r.mean * r.t, 0) / driven).toFixed(0), underShare: +(rows.reduce((a, r) => a + r.under, 0) / driven).toFixed(3), changes: +(rows.reduce((a, r) => a + r.changes, 0) / driven * 60).toFixed(1), walls: rows.reduce((a, r) => a + r.walls, 0), slip: +Math.max(...rows.map((r) => r.slip)).toFixed(1), close: +(near.close / Math.max(1, near.n)).toFixed(3), on: +(near.on / Math.max(1, near.n)).toFixed(3), pull: P, why };
  res.push({ ...row, each: rows.map((r) => ({ t: +r.t.toFixed(1), ended: r.ended })) });
  console.log(`${car.padEnd(18)} heat ${heat}: a run lasts ${String(row.life).padStart(6)} s (±${row.se}), median ${row.median}; ${row.ends} ends in ${row.driven} s (${crash} crashes, ${bust} busts); mean ${row.mph} mph, under the floor ${(row.underShare * 100).toFixed(1)} %, ${row.changes} lane changes a minute, slip ${row.slip}°; a unit within 60 m ${(row.close * 100).toFixed(0)} %, 25 m ${(row.on * 100).toFixed(0)} % of the time; a pull to 150 (${P.t150} s) leaves a unit ${P.most} m back, on you again at ${P.back} s  [${((Date.now() - t0) / 1000).toFixed(0)} s]\n    ends: ${Object.entries(why).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${k}`).join(', ')}`);
}
const j = arg('json', ''); if (j) writeFileSync(j, JSON.stringify(res));
const { rmSync } = await import('node:fs'); rmSync(file, { force: true });
