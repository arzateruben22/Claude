// The real game's Pursuit in Node, without a browser: Game.simulate() itself (the physics, the roads, the traffic, the
// contacts, Pursuit's tick and everything in src/game/pursuit/), on a Game made without its constructor, so nothing is
// drawn and nothing makes a noise. Used by tests/max-heat-runs.mjs (the bots' 200-run proofs) and
// tests/pursuit-crazier.mjs (the rules one by one). About 0.1 ms of CPU a step here.
//   import { bundle, load, makeGame, startRun, step } from './max-heat-sim.mjs'
import { build } from 'esbuild';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const DT = 1 / 120, MPH = 2.236936;
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), out = join(root, 'tests', 'out');
// (each command builds its own copy and removes it, so that several can run at once and an edit meanwhile changes none of them;
// its worker processes inherit the name)
const own = !process.env.HEAT_FILE && !process.argv.includes('--nobuild');
export const FILE = (process.env.HEAT_FILE ??= join(out, own ? `heat-sim.${process.pid}.mjs` : 'heat-sim.bundle.mjs'));
if (own) process.on('exit', () => rmSync(FILE, { force: true }));

export async function bundle(file = FILE) {
  mkdirSync(out, { recursive: true });
  const empty = Object.fromEntries(['webp', 'png', 'jpg', 'css', 'mp3', 'm4a', 'wav', 'ogg', 'woff2', 'glb', 'svg', 'webm', 'mp4'].map((k) => ['.' + k, 'empty']));
  const r = await build({
    stdin: { resolveDir: root, loader: 'ts', contents: `export { Game, FLOOR_MPH, PACE_MPH, FLOOR_GRACE_S, HEAT4_TRAFFIC, HEAT5_TRAFFIC } from './src/game/Game';
      export { Network } from './src/game/world/Network'; export { Path, LANE_W } from './src/game/world/Path'; export { Traffic } from './src/game/traffic/Traffic';
      export { CarPhysics, SPEC } from './src/game/vehicle/Physics'; export { CARS, applyCar, tuneFor, carById, topSpeed } from './src/game/cars';
      export { Pickups } from './src/game/pickups'; export { Effects, ABILITIES } from './src/game/drivers'; export { HyperAbility } from './src/game/vehicle/HyperAbility';
      export { RunHighlights } from './src/game/runHighlights'; export { MinuteMeter, DriftTracker } from './src/game/bests';
      export { Progress, FOUNDERS } from './src/game/progress'; export { District } from './src/game/anaheim/District'; export { StreetChase, STREET_CHASES } from './src/game/anaheim/StreetChase'; export { CITY_STARTS } from './src/game/settings';
      export * from './src/game/pursuit/table'; export * from './src/game/pursuit/heat'; export * from './src/game/pursuit/farLeft'; export * from './src/game/pursuit/drive'; export * from './src/game/pursuit/Strips'; export * from './src/game/pursuit/Wall';
      export * from './src/game/pursuit/Cans'; export * from './src/game/pursuit/Squad'; export * from './src/game/pursuit/Air'; export * from './src/game/pursuit/radio'; export * from './src/game/pursuit/Chase'; export * as ahead from './src/game/pursuit/ahead'; export { Drops } from './src/game/pursuit/Drops'; export { LoopTrack } from './src/game/pursuit/loop/LoopTrack'; export * as loopRare from './src/game/pursuit/loop/rare'; export { LOOP } from './src/game/pursuit/loop/loop-table'; export { GANTRY_AHEAD } from './src/game/world/Network';` },
    define: { 'import.meta.env': '{}' }, format: 'esm', platform: 'node', bundle: true, write: false, logLevel: 'error', loader: empty,
    plugins: [{ name: 'raw', setup(b) {
      b.onLoad({ filter: /drive\.json$/ }, async ({ path }) => ({ contents: await readFile(path, 'utf8'), loader: 'text' }));
      b.onResolve({ filter: /\?(raw|url|inline)$/ }, (a) => (/drive\.json/.test(a.path) ? undefined : { path: a.path, namespace: 'q' })); b.onLoad({ filter: /.*/, namespace: 'q' }, () => ({ contents: 'export default ""', loader: 'js' }));
    } }],
  });
  writeFileSync(file, r.outputFiles[0].text);
  return file;
}
export async function load(file = FILE) {
  // the few things of a page the pickups' textures ask for as they are made (never drawn)
  const ctx = new Proxy({}, { set: () => true, get: (_, k) => (k === 'createImageData' || k === 'getImageData' ? (a, b, w, h) => ({ data: new Uint8ClampedArray((w ?? a) * (h ?? b) * 4) }) : /Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 10 }) : () => {}) });
  globalThis.document ??= { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => ctx, toDataURL: () => '' }), addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  globalThis.Path2D ??= class {};
  return import(pathToFileURL(file).href);
}

// an object with a do-nothing function for everything Game.ts asks of `name` (plain, so the steps stay quick)
const SRC = readFileSync(join(root, 'src', 'game', 'Game.ts'), 'utf8');
const quiet = (name, extra = {}) => { const o = {}; for (const m of SRC.matchAll(new RegExp(`this\\.${name}[?!]?\\.(\\w+)`, 'g'))) o[m[1]] ??= () => {}; return Object.assign(o, extra); };

/** one game, reused for every run (V8 keeps its steps quick that way) */
export async function makeGame(M, { car = 'rossini-gt', viewAhead = 900 * 0.95 } = {}) {
  const net = await M.Network.load(), g = Object.create(M.Game.prototype), phys = new M.CarPhysics(), notices = [];
  const def = M.tuneFor(M.carById(car), 'survival'), grip = M.applyCar(M.carById(car), 'survival');
  Object.assign(g, {
    settings: { handling: 0.15, quality: 'low' }, mode: 'survival', attract: false, over: false, paused: false, net, phys, path: net.mains[0], city: null, streetChase: undefined, approach: undefined, departure: undefined,
    outing: undefined, venueState: null, ghostRun: null, deviceRun: undefined, runDiff: 'medium', route: [], routeTarget: null, routeVenue: null, autoDrive: false, photo: null, intro: null,
    traffic: new M.Traffic(net), pickups: new M.Pickups(), chase: new M.Chase(), drops: new M.Drops(null, () => {}, () => ({ road: 0, ride: 0, wallet: '' }), () => {}), hyper: new M.HyperAbility(), highlights: new M.RunHighlights(), fx: new M.Effects(), fxEnded: [], held: null,
    input: { c: { throttle: 1, brake: 0, steer: 0, handbrake: false, lookBack: false, lookYaw: 0, lookPitch: 0, analog: true, thrust: 0 }, recenter() {}, clear() {} },
    ev: quiet('ev', { toast: (text, kind = 'info') => notices.push({ t: g.pur.t, text, kind }) }),
    audio: quiet('audio', { abilitySting: () => [] }), soundtrack: quiet('soundtrack'), menuMusic: quiet('menuMusic'), car: quiet('car'), jets: quiet('jets'), roads: undefined, terrain: undefined,
    camera: { position: { x: 0, y: 0, z: 0 }, getWorldDirection: (v) => v.set(Math.sin(phys.psi), 0, Math.cos(phys.psi)) }, cam: 'cockpit', camBlend: 1,
    env: { grip: 1, daylight: 1, wet: 0, visibility: 1 }, head: { set() {} }, chasePos: { x: 0, z: 0 }, camFrom: { p: { x: 0, z: 0 } }, dip: { a: 0, t: 1 },
    profile: quiet('profile', { add: () => ({ levelUp: null, unlocked: [] }), setEarnedCars() {}, choose() {}, p: { credits: 0, messages: [], vehicles: [], car }, level: 1 }),   // (2026-12-28: Game.earnedCars() reads the garage, for the OC Halo)
    progress: quiet('progress', { recentDriverInput: false, chases: { t: 0, heat: 0 }, chase(t, heat) { this.chases.t = t; this.chases.heat = heat; }, earnedCars: () => [], s: { miles: 0 } }),
    rewardsDrive: quiet('rewardsDrive'), errand: null, pendingErrand: null, wardrobe: quiet('wardrobe'), passEvents: [], cands: [], visited: new Set(), lastMain: null,
    bests: { minute: new M.MinuteMeter(), drift: new M.DriftTracker(), diff: 'medium', board: 'open', stored: 0, toasted: true, eased: false, crashes: 0, forgiven: 0, forgiveUntil: 0, banked: false },
    pur: null, steps: 0, time: 0, distance: 0, score: 0, combo: 1, comboT: 0, overtakes: 0, top: 0, pace: 0, streak: 0, bestStreak: 0, nearMisses: 0, collisions: 0, scrape: 0, shake: 0, shakeTime: 0, switches: 0, reroutes: 0,
    gripBoost: 1, carGrip: grip, worldScale: 1, abilityEndHeld: false, focusOnLand: false, poseT: 0, ghostOut: null, wrongWay: false, earnCap: 0, govTraffic: 0, prof: { t: 0, dist: 0, paid: 0, flush: 0 }, pin: {}, hopLog: {}, abilityLog: [],
    fovKickT: -1, abilityFlash: 0, floorRule: true, heat5Traffic: M.HEAT5_TRAFFIC, heat4Traffic: M.HEAT4_TRAFFIC, floorGrace: M.FLOOR_GRACE_S.slice(), scoreHot: false, starts: 1, driving: car, endReason: '', endCause: '', notices, carDef: def, manualUntil: 0, apPush: 0, lastKick: 0,
  });
  // the run's end, without the end card: just why
  g.drops.join(g.chase); g.drops.on = (e, n) => g.dropEvent(e, n);
  g.endRun = (reason) => { g.over = true; g.endReason = reason; g.endCause = reason === 'Busted' ? g.pur.cause : ''; };
  g.traffic.viewAhead = viewAhead;
  const F = function () {}; F.prototype = g; new F();          // (an object with this many fields stays quick once it has been a prototype)
  return g;
}
const PUR = () => ({ on: true, heat: 1, t: 0, bust: 0, spawnT: 3, near: -1, tail: -1, warnT: 0, left: 0, block: 0, lane: 0, under: 0, free: 0, cause: '' });

/** a Pursuit run from the same place and state Game.start gives it */
export function startRun(M, g, { seed = 7, start = 'I-405 North', at = 0.12, heat = 1, v = 30, lane = 1, rings = process.env.HEAT_RINGS === 'lay', density = { perKmLane: 5, bold: 0.04, speed: 1 } } = {}) {
  const T = g.traffic, m = g.net.mains.find((p) => p.label === start), b = g.bests;
  Object.assign(g, { over: false, steps: 0, time: 0, distance: 0, score: 0, combo: 1, comboT: 0, overtakes: 0, top: 0, pace: 0, streak: 0, bestStreak: 0, nearMisses: 0, collisions: 0, scrape: 0, shake: 0, switches: 0, held: null, worldScale: 1, gripBoost: 1,
    abilityEndHeld: false, focusOnLand: false, wrongWay: false, endReason: '', endCause: '', path: m, lastMain: m, city: null, streetChase: undefined, highlights: new M.RunHighlights(), route: [], routeTarget: null, scoreHot: false });
  g.notices.length = 0; g.fx.reset(); b.minute.reset(); Object.assign(b, { forgiven: 0, forgiveUntil: 0, crashes: 0, eased: false });
  Object.assign(g.input.c, { throttle: 1, brake: 0, steer: 0, handbrake: false });
  const p = g.phys; p.impacts.length = 0;
  p.placeAt(m, m.len * at, m.laneCenter(Math.min(lane, m.lanes - 1)), v); p.handling = 0.15; p.abs = p.tc = true; p.auto = true; p.ext.fx = p.ext.fz = 0;
  p.slope = 0; p.fastG = 0; p.slipF = p.slipR = 0;          // (what placeAt leaves from the run before: a run is the same whatever ran before it)
  T.level = density; T.scale = 1; T.heatPace = T.share = 1; T.reseed(1000 + seed); T.fill(g.view());
  g.pur = Object.assign(g.pur ?? {}, PUR(), { heat });
  g.copTune(); g.beginChase();
  g.chase.reset({ seed, heat, top: M.topSpeed(g.carDef), mass: g.carDef.mass });
  for (const k of Object.keys(g.chase.rules)) g.chase.rules[k] = true;
  g.pickups.reset(true, seed + 1);
  g.drops.begin(!!rings, seed + 17); if (process.env.HEAT_RINGS === 'lay') g.drops.take = () => { g.drops.unused = (g.drops.unused ?? 0) + 1; };      // (rings on the road and nobody drives itself: the run must be the same as without them)                         // (the drops: off unless a run asks for them)
  return g;
}
/** a chase on Anaheim's streets from the state Game.start gives it: `route` 0 Platinum Triangle, 1 Harbor Blvd */
export function startStreet(M, g, { seed = 7, route = 0, heat = 1, density = { perKmLane: 5, bold: 0.04, speed: 1 } } = {}) {
  startRun(M, g, { seed, heat, density });
  const R = M.STREET_CHASES[route], T = g.traffic, doc = globalThis.document;
  globalThis.document = undefined;                         // (the district then builds its streets and traffic only, no pictures)
  let city; try { city = new M.District(); } finally { globalThis.document = doc; }
  let n = seed * 7919 | 0; city.traffic.random = () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  T.clear();
  const at = city.start(M.CITY_STARTS.find((a) => a.label === R.label));
  g.city = city; g.path = at.path; g.lastMain = null; g.phys.placeAt(at.path, at.s, at.path.laneCenter(at.lane), 0); g.phys.handling = 0.15;
  g.input.c.throttle = 0;
  g.streetChase = new M.StreetChase(city, R);
  g.chase.reset({ seed, heat, top: M.topSpeed(g.carDef), mass: g.carDef.mass });
  for (const k of Object.keys(g.chase.rules)) g.chase.rules[k] = true;
  g.streetChase.patrol(T, g.view(), heat, true);
  return g;
}
/** one 1/120 s step of the game with the controls in g.input.c */
export function step(g) { g.simulate(DT); g.time += DT; }
