// prototype: the real Game's simulate() in Node
export const M = await (async () => {
  const g2d = new Proxy({}, { get: (_, k) => k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : k === 'measureText' ? () => ({ width: 10 }) : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => {}, set: () => true });
  globalThis.document ??= { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => g2d, toDataURL: () => '' }), addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], hidden: false };
  globalThis.Path2D ??= class {};
  return import('./game.mjs');
})();
export const DT = 1 / 120, MPH = 2.236936;
let net = null;
import { readFileSync } from 'node:fs';
const SRC = readFileSync(process.cwd() + '/src/game/Game.ts', 'utf8');
const stub = (name, extra = {}) => { const o = {}; for (const m of SRC.matchAll(new RegExp(`this\\.${name}[?!]?\\.(\\w+)`, 'g'))) o[m[1]] ??= () => {}; return Object.assign(o, extra); };
export async function sim({ car = 'rossini-gt', seed = 7, start = 'I-405 North', at = 0.12, viewAhead = 900 * 0.95, density = { perKmLane: 5, bold: 0.04, speed: 1 } } = {}) {
  net ??= await M.Network.load();
  const g = Object.create(M.Game.prototype), log = [];
  const def = M.tuneFor(M.carById(car), 'survival');
  const phys = new M.CarPhysics(), grip = M.applyCar(M.carById(car), 'survival');
  Object.assign(g, {
    settings: { handling: 0.15, quality: 'low' }, mode: 'survival', attract: false, over: false, net, phys, city: null, streetChase: undefined, approach: undefined, departure: undefined,
    outing: undefined, venueState: null, ghostRun: null, deviceRun: undefined, runDiff: 'medium', route: [], routeTarget: null, autoDrive: false, photo: null,
    traffic: new M.Traffic(net), pickups: new M.Pickups(), hyper: new M.HyperAbility(), highlights: new M.RunHighlights(), fx: new M.Effects(), fxEnded: [], held: null,
    input: { c: { throttle: 1, brake: 0, steer: 0, handbrake: false, lookBack: false, lookYaw: 0, lookPitch: 0, analog: true, thrust: 0 }, recenter() {}, clear() {} },
    ev: stub('ev', { toast: (text, kind) => log.push({ t: g.pur.t, text, kind }) }),
    audio: stub('audio'), soundtrack: stub('soundtrack'), menuMusic: stub('menuMusic'), car: stub('car'), jets: stub('jets'), camera: { position: { x: 0, y: 0, z: 0 }, getWorldDirection: (v) => v.set(Math.sin(phys.psi), 0, Math.cos(phys.psi)) },
    env: { grip: 1, daylight: 1, wet: 0, visibility: 1 }, head: { set() {} }, chasePos: {}, camFrom: { p: {} },
    profile: stub('profile', { add: () => ({ levelUp: null, unlocked: [] }), p: { credits: 0, messages: [] }, level: 1 }),
    progress: stub('progress', { recentDriverInput: false, chaseLog: [], chase(t, h) { this.t = t; this.h = h; }, earnedCars: () => [], s: { miles: 0 }, runDelta: () => ({ miles: 0, points: 0, cash: 0 }), founders: () => ({ text: '' }), badges: () => [] }),
    rewardsDrive: stub('rewardsDrive'), errand: null, pendingErrand: null, wardrobe: stub('wardrobe'), passEvents: [], cands: [], visited: new Set(), lastMain: null,
    bests: { minute: new M.MinuteMeter(), drift: new M.DriftTracker(), diff: 'medium', board: 'open', stored: 0, toasted: true, eased: false, crashes: 0, forgiven: 0, forgiveUntil: 0, banked: false },
    steps: 0, time: 0, distance: 0, score: 0, combo: 1, comboT: 0, overtakes: 0, top: 0, pace: 0, streak: 0, bestStreak: 0, nearMisses: 0, collisions: 0, scrape: 0, shake: 0, shakeTime: 0, dip: { a: 0, t: 1 }, switches: 0, reroutes: 0,
    gripBoost: 1, carGrip: grip, worldScale: 1, abilityEndHeld: false, focusOnLand: false, poseT: 0, ghostOut: null, wrongWay: false, earnCap: 0, govTraffic: 0, prof: { t: 0, dist: 0, paid: 0, flush: 0 }, pin: {}, hopLog: {}, abilityLog: [], fovKickT: -1, abilityFlash: 0,
    floorRule: true, heat5Traffic: 1.6, heat4Traffic: 1.3, floorGrace: M.FLOOR_GRACE_S.slice(), scoreHot: false, starts: 1, driving: car,
  });
  g.endRun = (reason) => { g.over = true; g.endReason = reason + (reason === 'Busted' ? ` (${g.pur.cause})` : ''); };
  g.log = log;
  const T = g.traffic; T.level = density; T.viewAhead = viewAhead;
  const m = net.mains.find((p) => p.label === start);
  g.path = m; g.lastMain = m;
  phys.placeAt(m, m.len * at, m.laneCenter(1), 30); phys.handling = 0.15; phys.abs = true; phys.tc = true;
  T.reseed(seed); T.fill(g.view());
  g.pur = { on: true, heat: 1, t: 0, bust: 0, spawnT: 3, near: -1, tail: -1, warnT: 0, left: 0, block: 0, lane: 0, blockHeat: 0, under: 0, free: 0, cause: '' };
  T.heatPace = 1; g.copTune();
  g.pickups.reset(true, seed + 1); fast(g);
  return g;
}
// V8 keeps an object with this many properties in dictionary mode; as a prototype it is made fast again
export function fast(o) { function F() {} F.prototype = o; const x = new F(); return x && o; }
