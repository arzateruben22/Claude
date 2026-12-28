// The garage cars' cockpits: everything the driver sees from the seat, in the car's frame (spec.ts).
//
//   buildCockpit({ car?, paint?, quality?, mirrors?, body?, stitch? }): Cockpit
//     car: 'rossini-gt' (default) | 'rossini-brio' | 'rossini-corsa' | 'vela-e' | 'oc-hyper'. Each has its own trim
//       (THEMES below): GT black Alcantara and Nappa with cognac seats; Brio navy leather, aluminium trim, an
//       all-leather wheel; Corsa carbon buckets in Alcantara with red four-point harnesses, a roll hoop, carbon door
//       cards, an Alcantara wheel with a yellow centre stripe; Vela E ivory leather, a round two-spoke wheel with the
//       V badge and a wide display in place of the tachometer; the OC Hypercar the Corsa's buckets, hoop and wheel
//       with ice-blue stitching and rim stripe, blue harnesses, an ice-blue ambient line along the dash and the door
//       cards, the OC badge on the boss, its own live driver display (car-dash hyperDash) in place of the tach,
//       and a gauge pod kept for the Cold Thrust tank (gaugeAt). Its
//       driver sits lower, further in and further forward (car-shape seatOffset): the eye, wheel, binnacle, dash, console and seats
//       move with the seat; it has no rear-view mirror (its low header), only the door mirrors.
//       The steering wheels, by tier (Theme wheelTier, 2026-11-16): the OC Hypercar the luxury wheel, the premium sport
//       wheel of wheel-sport.ts with live dials (setInstruments profile, tank, tcs) and shift lights; the GT and the Corsa
//       the default sport wheel in their own trims (three solid spokes, no dials or shift lights); the Brio and the
//       Vela E their own wheels with its thumb pads; see 'the steering wheel' below. Every wheel's centre (2026-11-12,
//       wheel-sport addSportCentre / addSimpleCentre) carries the car's badge in a machined cup with a ring in the
//       car's accent; the luxury wheel's a pillowed cover in the trim with stitching and a carbon chevron.
//       The clusters (2026-11-12, car-dash.ts) are live: speed, gear, a rev arc whose redline lights with the red
//       shift lights, the profile, TCS and ABS, trip and top speed, the clock and temperature (sim), Go To's next turn
//       and destination, the hypercar's tune and Thrust tank, the power in use; nothing the game doesn't simulate.
//     paint: sRGB hex for the body seen through the glass (bonnet, wings, mirror housings; default the car's).
//     quality: 'phone' | 'high' (default 'high': finer meshes, anisotropic carbon and aluminium, 512 maps).
//     mirrors: 'env' (default: the sky's environment map in the rear-view and door mirrors, no extra renders) or
//       'live' (render-target reflections of the scene in the rear-view and the driver's door mirror, cut to each
//       glass's outline; they alternate, so one extra low-resolution scene render a frame. That render re-draws
//       whatever of the world the mirror sees, which is over the cockpit's draw-call budget in a full scene: opt in;
//       the game does on High and Ultra, and leaves its own car out of the rear-view's render, see CarMirror.hide).
//       With body false the door mirror's glass sits a hair proud of the exterior's own glass (the game's PlayerCar
//       builds the body separately), so it draws over it.
//     body: include the front of the car's body seen through the windscreen and the door mirrors (default true).
//     stitch: thread colour (default cognac).
//     plaque: the OC Hypercar's Founder Edition plaques' number line (default src/game/founder.ts plaqueNumber(): "No. 0000 ·
//       TEST" until the store assigns real numbers); one on the driver's door sill cap, one on the console lid.
//     serial: the founder's number the wheel's 1-of-1 emblem is grown from (founder-emblem.ts; default
//       src/game/founder.ts founderSerial(); null: the TEST pattern). The Founder Edition's wheel alone has one.
//   returns { group, wheel, update(dt), setInstruments({ rpm }), mirrors, rearView?, gaugeAt? }
//     group: the interior in the car's frame. wheel: the steering-wheel mount at spec WHEEL_AT, rotation.x =
//     WHEEL_TILT; its rotation.z steers, and hands added to it turn with it (the rim follows spec rimAt/rimA/rimB).
//     update(dt): the needle's idle flutter. setInstruments: move the tach needle. mirrors: the live CarMirrors
//     (empty with 'env'), to switch off (active = false) or dispose.
//
// What it is made of: Alcantara (dash top, pillars, headliner, door inserts), black Nappa with cognac double
// stitching (fascia, binnacle, door cards, wheel grips perforated), cognac Nappa seats, 2x2 twill carbon under a
// clear coat, brushed and anodised aluminium (vents, paddles, trim), a tachometer and two displays drawn in code,
// and a windscreen with a faint ghost of the dashboard reflected in it and a film of dust with the wiper sweeps.
// No hands: another part builds them on the rim.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Kit, V3, v3, gridGeo, sweepGeo, tubeGeo, latheGeo, extrude, roundRect, mat, clamp, sstep, lerp, between, boxUV, bakeAO, patch } from './car-kit';
import * as M from './car-mats';
import { bodyFor } from './car-body';
import { carMaterials, aoFor } from './car';
import { CarId, shapeFor, seatOffset, STANDARD_LED, type Edition } from './car-shape';
import { EYE, WHEEL_AT, WHEEL_TILT, rimAt, rimA, rimB } from './spec';
import * as G from './car-gauges';
import * as DS from './car-dash';
import { windscreenDust, badgeTex, plaqueTex, once } from './car-tex';
import { plaqueNumber, founderSerial } from '../game/founder';
import { buildEmblem, type FounderEmblem } from './founder-emblem';
import { CarMirror } from './car-mirror';
import { sportRimAt, hyperRimAt, roundRimAt, addSportHub, addSportCentre, bladeMat, hornMat, addSimpleCentre, addSportSpokes, addDefaultSpokes, addThumbPads, paddleTip, wheelDials, knurlMat, padMat, WheelDials } from './wheel-sport';
import { addScarlattaWheel, addScarlattaPaddles, scarlattaWheelMats } from './scarlatta-wheel';
import { scarlattaCabinMats } from './scarlatta-cabin';
import { cabinFill, CABIN_FILL_NIGHT, CABIN_DAY_LEVEL } from './cabin-light';

export interface CockpitOptions { car?: CarId; paint?: number; quality?: 'phone' | 'high'; mirrors?: 'live' | 'env'; body?: boolean; stitch?: number; plaque?: string; edition?: Edition; serial?: number | null }
// each car's trim: seat colour and kind, thread, the dash top's material, the fascia band, the wheel, the binnacle
// wheelTier (owner, 2026-11-16: "I just want the hypercar and Chad car to only have it and the other cars have default
// sports steering wheel"): 'luxury' the premium sport wheel of wheel-sport.ts (dials, knurled rings, shift lights, the
// premium centre), only the OC Hypercar today and the Scarlatta M1 (the Chad car) when it is built; 'sport' the default
// sport wheel (the GT and the Corsa); 'own' the car's own wheel (the Brio, the Vela E). wheel picks the trim within it.
interface Theme { seat: number; seatKind: 'leather' | 'buckets'; stitch: number; dash: 'alc' | 'nappa'; band: 'carbon' | 'alu'; wheel: 'gt' | 'brio' | 'corsa' | 'vela'; wheelTier: 'luxury' | 'sport' | 'own'; binnacle: 'tach' | 'screen'; door: 'nappa' | 'carbon'; head: number; stripe?: number; belt?: number; disp: string; accent: number }
const THEMES: Record<string, Theme> = {
  gt: { seat: 0x7a3f1c, seatKind: 'leather', stitch: 0xc58a52, dash: 'alc', band: 'carbon', wheel: 'gt', wheelTier: 'sport', binnacle: 'tach', door: 'nappa', head: 0x3a3a3e, stripe: 0xb8773f, disp: '#e89a3c', accent: 0xc8874c },
  brio: { seat: 0x1c2740, seatKind: 'leather', stitch: 0x8fb0e0, dash: 'nappa', band: 'alu', wheel: 'brio', wheelTier: 'own', binnacle: 'tach', door: 'nappa', head: 0x55565b, disp: '#8fb0e0', accent: 0x8fb0e0 },
  corsa: { seat: 0x2b2b2e, seatKind: 'buckets', stitch: 0xe8b81c, dash: 'alc', band: 'carbon', wheel: 'corsa', wheelTier: 'sport', binnacle: 'tach', door: 'carbon', head: 0x29292b, disp: '#f2c230', accent: 0xf0c020 },
  vela: { seat: 0xbdb5a5, seatKind: 'leather', stitch: 0x7d7870, dash: 'nappa', band: 'alu', wheel: 'vela', wheelTier: 'own', binnacle: 'screen', door: 'nappa', head: 0xa39e93, disp: '#4fb3ff', accent: 0x4fb3ff },
  // the OC Hypercar: the Corsa's carbon buckets, roll hoop and Alcantara wheel, with ice-blue stitching, an ice-blue
  // centre stripe on the rim, deep blue harnesses, an ice-blue ambient line along the dash and the door cards, the OC
  // badge on the wheel's boss (the car's brand), a gauge pod on the dash kept for M5's Cold Thrust tank gauge, and
  // its own driver display (the Vela's display geometry, centred on its driver, with car-dash hyperDash)
  // Its door card is black Nappa, not carbon: in the narrow canopy the card sits a hand's width from the eye, where
  // a clear coat at that grazing angle mirrored the bright sky as a grey slab across the left of the seat view.
  hyper: { seat: 0x2b2b2e, seatKind: 'buckets', stitch: 0x8fd0ff, dash: 'alc', band: 'carbon', wheel: 'corsa', wheelTier: 'luxury', binnacle: 'screen', door: 'nappa', head: 0x29292b, stripe: 0x7cc8ff, belt: 0x1f3f66, disp: '#5eb8ff', accent: 0x7cc8ff },
  // the Rossini Scarlatta (the Chad car), picked by the car's id: the hypercar's cabin for now (its shape's interior is
  // 'hyper') with bronze thread, oxblood harnesses and a red accent. Its steering wheel is its own (scarlatta-wheel.ts,
  // to the owner's wheel reference), and its cluster the hypercar's display in red without the hypercar's own readouts
  scarlatta: { seat: 0x2b2b2e, seatKind: 'buckets', stitch: 0xc58a52, dash: 'alc', band: 'carbon', wheel: 'corsa', wheelTier: 'luxury', binnacle: 'screen', door: 'nappa', head: 0x29292b, stripe: 0xff2a1e, belt: 0x5a1014, disp: '#ff4a3c', accent: 0xff3a2c },
};
export interface Cockpit {
  group: THREE.Group;
  wheel: THREE.Object3D;
  // held: the game is paused. Every display is looked at each frame then (no taking turns), so what the pause itself
  // changes is drawn at once and nothing after (2026-12-21)
  update?(dt: number, held?: boolean): void;
  // rpm moves the tachometer's needle; every car's live cluster takes the rest (car-dash.ts)
  // profile (settings profileOf), tank (0..1) and tcs feed the sport wheel's two displays (wheel-sport wheelDials)
  // and every car's live cluster (car-dash.ts) takes the whole readout: the game sends what moves each frame (revs,
  // speed, gear, power, profile, assists, acceleration) and the rest ten times a second (trip, top speed, clock,
  // temperature, tune, tank, Go To)
  setInstruments?(o: Partial<DS.DashReadout>): void;
  rearView?: { at: THREE.Vector3; normal: THREE.Vector3; w: number; h: number };   // the rear-view mirror's face: centre, normal, size
  mirrors: CarMirror[];
  // the Founder Edition's 1-of-1 emblem on the wheel's cushion (founder-emblem.ts); no other car's wheel has one
  emblem?: FounderEmblem;
  /** the driver's door card and side glass (and the live door mirror), in their own group in the car's frame, so the
   *  game can swing them with the door's leaf (preview/car-doors.ts follow; 2026-12-21) */
  door: THREE.Group;
  // the hypercar's gauge pod on the dash, kept for M5's Cold Thrust tank gauge: the face's centre, its normal (toward
  // the driver) and radius, in the car's frame
  gaugeAt?: { at: THREE.Vector3; normal: THREE.Vector3; r: number };
  // (a prize car's own cockpit, cockpits.ts) the hour, 1 day .. 0 night: the bulbs behind its dials; and its needles'
  // swing at start-up (reduced motion: none)
  setHour?(day: number): void;
  wake?(reduced?: boolean): void;
}

const CENTRE = v3(-0.1, 0.85, -0.2);            // a point in the middle of the cabin: "inward" is toward it

// ------------------------------------------------------------------------------------------------ helpers
// a loft along x: prof(x) gives the section's (z, y) points
export function loftX(xs: number[], prof: (x: number) => [number, number][], flip = false) {
  return gridGeo(xs.map((x) => prof(x).map(([z, y]) => v3(x, y, z))), { flip });
}
// a loft along z: prof(z) gives the section's (x, y) points
export function loftZ(zs: number[], prof: (z: number) => [number, number][], flip = false) {
  return gridGeo(zs.map((z) => prof(z).map(([x, y]) => v3(x, y, z))), { flip });
}
export const range = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * (i / n));
// a ribbon of stitches along a path: across gives the width direction at each point, lift pushes it off the surface
function stitchRow(path: V3[], across: V3[], lift: V3[], w = 0.0018) {
  const rows: V3[][] = path.map((p, i) => {
    const c = p.clone().addScaledVector(lift[i], 0.0006);
    return [c.clone().addScaledVector(across[i], -w / 2), c.clone().addScaledVector(across[i], w / 2)];
  });
  const g = gridGeo(rows);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  let len = 0;
  for (let i = 0; i < path.length; i++) { if (i) len += path[i].distanceTo(path[i - 1]); uv.setXY(i * 2, len / 0.032, 0); uv.setXY(i * 2 + 1, len / 0.032, 1); }
  return g;
}
// split a grid's quads into a border (frit) and a middle
export function splitGrid(g: THREE.BufferGeometry, ni: number, nj: number, isFrit: (i: number, j: number) => boolean) {
  const idx = g.index!.array, a: number[] = [], b: number[] = [];
  for (let i = 0; i < ni - 1; i++) for (let j = 0; j < nj - 1; j++) {
    const k = (i * (nj - 1) + j) * 6;
    (isFrit(i, j) ? b : a).push(...Array.from(idx.slice(k, k + 6)));
  }
  const ga = g.clone(); ga.setIndex(a); const gb = g.clone(); gb.setIndex(b);
  return [ga, gb];
}
// The hypercar's frit, a band of fixed width round the windscreen (sides 20 mm, header 30 mm, base 10 mm) instead of the
// grid's outer cells: its narrow canopy puts the glass's edge a hand's width from the eye, where a whole 50 mm cell
// (Low's 18 columns) drew a black A-pillar across a third of the portrait seat view, and the base row stood over the cowl
// and hid the bonnet (owner, 2026-11-16: "the hood being more presented")
function slimFrit(wsPoint: (s: number, t: number, off?: number) => V3, WS: { xb: number; xt: number }, nt: number) {
  const off = -0.0068, hw = (t: number) => WS.xb + (WS.xt - WS.xb) * t, len = wsPoint(0, 0).distanceTo(wsPoint(0, 1));
  const ts = range(0, 1, nt), ss = range(-1, 1, 24), parts: THREE.BufferGeometry[] = [];
  parts.push(gridGeo(ts.map((t) => [wsPoint(-1, t, off), wsPoint(-1 + 0.02 / hw(t), t, off)]), { flip: true }));
  parts.push(gridGeo(ts.map((t) => [wsPoint(1 - 0.02 / hw(t), t, off), wsPoint(1, t, off)]), { flip: true }));
  parts.push(gridGeo([0, 0.01 / len].map((t) => ss.map((s) => wsPoint(s, t, off))), { flip: true }));
  parts.push(gridGeo([1 - 0.03 / len, 1].map((t) => ss.map((s) => wsPoint(s, t, off))), { flip: true }));
  return parts;
}
// the reflection of a geometry in a plane (point p0, normal n)
export function reflectMatrix(p0: V3, n: V3) {
  const d = n.dot(p0), m = new THREE.Matrix4();
  m.set(1 - 2 * n.x * n.x, -2 * n.x * n.y, -2 * n.x * n.z, 2 * d * n.x,
    -2 * n.x * n.y, 1 - 2 * n.y * n.y, -2 * n.y * n.z, 2 * d * n.y,
    -2 * n.x * n.z, -2 * n.y * n.z, 1 - 2 * n.z * n.z, 2 * d * n.z,
    0, 0, 0, 1);
  return m;
}
export const clean = (g: THREE.BufferGeometry) => { const x = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(x.attributes)) if (k !== 'position' && k !== 'normal') x.deleteAttribute(k); return x; };

// rim frames (as the game's cockpit): path, outward normal in the wheel plane, +z toward the driver
// (at: the rim's path, spec.ts rimAt or the sport wheel's flatter-bottomed sportRimAt, the same wherever the hands are)
function rimFrames(a0: number, a1: number, n: number, at: (a: number) => V3 = rimAt) {
  const path: V3[] = [], N: V3[] = [], B: V3[] = [], as: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = a0 + (a1 - a0) * (i / (n - 1));
    const p = at(a), t = at(a + 0.002).sub(at(a - 0.002)).normalize();
    N.push(p.clone().sub(t.clone().multiplyScalar(p.dot(t))).normalize()); path.push(p); B.push(v3(0, 0, 1)); as.push(a);
  }
  return { path, N, B, as };
}

// ------------------------------------------------------------------------------------------------ the cockpit
export function buildCockpit(o: CockpitOptions = {}): Cockpit {
  const q = o.quality ?? 'high', high = q === 'high';
  const id = o.car ?? 'rossini-gt', P = shapeFor(id), B = bodyFor(id), scar = id === 'rossini-scarlatta', T = THEMES[scar ? 'scarlatta' : P.interior];
  // the driver's frame: the shared one (spec.ts), moved for a car whose driver sits lower, further in and further
  // forward (the hypercar: car-shape seatOffset). The eye, the wheel and the binnacle move with the driver; the dash,
  // the console and the gauge pod move down and forward with them across the car (the dash's front edge stays on the glass); the seats drop less (the floor stays above the sills, so
  // the driver reclines a little more); the glass, pillars, headliner, doors and hoop stay fitted to the body.
  const [sX, sY, sZ] = seatOffset(P), hyper = P.interior === 'hyper';
  const seatY = Math.max(sY, -0.12), floorY = Math.max(sY, -0.04);
  const eye = EYE.clone().add(v3(sX, sY, sZ)), wheelAt = WHEEL_AT.clone().add(v3(sX, sY, sZ));
  // file what kit.add takes inside fn moved by (dx, dy, dz)
  const moved = (dx: number, dy: number, dz: number, fn: () => void) => {
    if (!dx && !dy && !dz) { fn(); return; }
    // (an outer warp, the hypercar's dash squeeze below, applies after the move)
    const w = kit.warp; kit.warp = (p) => { p.x += dx; p.y += dy; p.z += dz; if (w) w(p); return true; };
    try { fn(); } finally { kit.warp = w; }
  };
  const { body, wsPoint, wsXZ, WS, sgPoint, SG, MIRROR, mirrorParts, mirrorGlassPlacement } = B;
  const D = P.cabinW;                                // the door cards' inner face (half-width)
  const paint = o.paint ?? P.paint;
  const live = (o.mirrors ?? 'env') === 'live';
  const group = new THREE.Group(); group.name = 'cockpit';
  const kit = new Kit(), wk = new Kit(), bk = new Kit();       // the interior, the steering wheel, the body outside
  // (2026-12-21) the driver's door card and side glass, apart, so they open with the door (Cockpit.door)
  const dk = new Kit();
  const ghost: THREE.BufferGeometry[] = [];         // dash surfaces that the windscreen reflects
  const stitchC = o.stitch ?? T.stitch;

  // ---------------------------------------------------------------- materials
  const ext = carMaterials(paint, q, P.caliper, id, o.edition);
  const tachT = G.tachTextures(high ? 1024 : 512, P.brand === 'oc' ? 'O C' : undefined);
  const mats: Record<string, THREE.Material> = {
    ...(ext.scoop ? { scoop: ext.scoop } : {}),   // (the hypercar's side scoop, M1b repair; seen in the mirrors)
    paint: ext.paint, mirrorPaint: ext.mirrorPaint, trim: ext.trim, dark: ext.dark, lamp: ext.lamp, tail: ext.tail, grille: ext.grille, liner: ext.liner, rubber: ext.rubber, badge: ext.badge,
    mirror: M.chrome(0.02, 0x6a6e74), exhaust: ext.exhaust, mirrorDim: M.chrome(0.03, 0x4a4d52), carbonX: ext.carbon, frit: M.gloss(0x040404),
    // black Nappa reflects about 3-4 % (sRGB ~0x33 before the grain map's ~0.86); black Alcantara a little less
    alc: M.alcantara(q, 0x2c2c2f), nappa: M.leather(q, 0x333336, { tile: 0.12 }),
    nappaPerf: M.leather(q, 0x2f2f32, { perforated: true, tile: 0.09, worn: true }), wheelNappa: M.leather(q, 0x2f2f32, { tile: 0.08, worn: true }),
    tan: T.seatKind === 'buckets' ? M.alcantara(q, T.seat, 0.07) : M.leather(q, T.seat, { tile: 0.12, sheen: 0.45 }),
    tanPerf: T.seatKind === 'buckets' ? M.alcantara(q, 0x232326, 0.06) : M.leather(q, T.seat, { perforated: true, tile: 0.1, sheen: 0.45 }),
    carbon: M.carbon(q), alu: M.brushed(q, 0xc6cace), anod: M.brushed(q, 0x3c3f45, { rough: 1.25, aniso: 0.6, key: 'anod' }),
    chrome: M.chrome(0.08), plastic: M.softPlastic(q), gloss: M.gloss(), carpet: M.carpet(q),
    stitch: M.stitch(stitchC), stitchDark: M.stitch(0x2b1a10),
    glass: M.glass('cabin', 0.04, { env: 0.3 }), // the hypercar's side windows are smoked: its front fenders crest level with the low eye, and through clear
    // glass their silver paint and the sky's reflection filled the left of the seat view as a bright wall
    sideGlass: hyper ? M.glass('cabinSideHyper', 0.35, { env: 0.25, color: 0x05080c }) : M.glass('cabinSide', 0.1, { env: 0.45 }), gaugeGlass: M.glass('gauge', 0.0, { env: 0.9 }),
    roofGlass: M.glass('roofIn', 0.72, { env: 0.35, color: 0x05080c }),
    belt: once('m.belt' + (T.belt ?? 0x8a1216), () => new THREE.MeshStandardMaterial({ color: T.belt ?? 0x8a1216, roughness: 0.82 })),
    hoop: once('m.hoop', () => new THREE.MeshPhysicalMaterial({ color: 0x1c1c1e, roughness: 0.55, metalness: 0.2, clearcoat: 0.3 })),
    stripe: once('m.stripe' + (T.stripe ?? 0xe8b81c), () => new THREE.MeshStandardMaterial({ color: T.stripe ?? 0xe8b81c, roughness: 0.6 })),
    // the live clusters (car-dash.ts): the Vela's and the hypercar's wide displays, the Rossinis' side displays
    screenV: once('m.scrV2' + q, () => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: DS.velaDash(q).tex, emissiveIntensity: 0.95, roughness: 0.12 })),
    // (the hypercar's portrait console screen and its climate knobs' faces: car-dash hyperConsole)
    consoleScreen: once('m.scrC2' + q, () => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: DS.hyperConsole(q).tex, emissiveIntensity: 0.95, roughness: 0.12 })),
    screenH: once('m.scrH2' + q, () => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: DS.hyperDash(q).tex, emissiveIntensity: 1.0, roughness: 0.3, envMapIntensity: 0.12 })),   // (a calm reflection: sunk under its hood, the sky's mirror image lit its face as a grey wedge)
    tach: once('m.tach' + q + P.brand, () => new THREE.MeshStandardMaterial({ map: tachT.map, emissiveMap: tachT.emissiveMap, emissive: 0xffffff, emissiveIntensity: 0.85, roughness: 0.55 })),
    screenL: once('m.scrL2' + T.disp + q, () => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: DS.rossiniDash(T.disp, q).left.tex, emissiveIntensity: 0.9, roughness: 0.18 })),
    screenR: once('m.scrR2' + T.disp + q, () => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: DS.rossiniDash(T.disp, q).right.tex, emissiveIntensity: 0.9, roughness: 0.18 })),
    start: once('m.start', () => new THREE.MeshPhysicalMaterial({ map: G.startTex(), roughness: 0.3, clearcoat: 0.6 })),
    red: once('m.red', () => new THREE.MeshPhysicalMaterial({ color: 0xb3151b, roughness: 0.35, clearcoat: 0.5 })),
    dial: once('m.dial', () => new THREE.MeshStandardMaterial({ map: G.modeDialTex(), transparent: true, alphaTest: 0.4, roughness: 0.5 })),
    dust: once('m.dust', () => new THREE.MeshBasicMaterial({ map: windscreenDust(1024, 512, 1.53, 1.05, [[0.705, 0.0], [1.365, 0.0]], 0.58), color: 0x6e665e, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })),
  };
  for (const k of ['alc', 'nappa', 'tan', 'tanPerf', 'carpet', 'plastic']) (mats[k] as THREE.Material).side = THREE.DoubleSide;
  // the screen binnacle's display: the Vela's atlas, or the hypercar's own
  // (the Scarlatta's: the hypercar's display in red, car-dash hyperDash 'red'; and the bronze its paddles are cast in)
  if (scar) {
    mats.screenS = once('m.scrS' + q, () => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: DS.hyperDash(q, 'red').tex, emissiveIntensity: 1.0, roughness: 0.3, envMapIntensity: 0.12 }));
    mats.consoleScreen = once('m.scrCS' + q, () => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: DS.hyperConsole(q, 'red').tex, emissiveIntensity: 0.95, roughness: 0.12 }));
    mats.bronze = scarlattaWheelMats(q).bronze; mats.scarMark = scarlattaWheelMats(q).scarMark; mats.scarBlade = scarlattaWheelMats(q).scarBlade;
  }
  // Retro's sun used to turn the printed dial grey. Its self-lit numerals keep their own luminance.
  mats.tach.userData.retroAlbedo = 0.32;
  const scrK = scar ? 'screenS' : hyper ? 'screenH' : 'screenV';
  mats.cluster = mats[scrK];   // the driver's display, built as its own mesh (one draw call more) so it can be found by name
  // the wheel's badge. The OC mark's enamel is near black, so the white mark and silver ring light a touch from their
  // own picture (an emissive map of the same texture, the black stays black): in the centre's cup it read grey and soft
  // against v15's (the review of 2026-11-12)
  mats.badgeHub = once('m.badgehub2' + P.brand, () => {
    const map = badgeTex(256, P.brand);
    return new THREE.MeshPhysicalMaterial({ map, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.03, metalness: 0.1,
      ...(P.brand === 'oc' ? { emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.28 } : {}) });
  });
  // the dash top and the fascia band, per car
  mats.dashTop = T.dash === 'alc' ? mats.alc : mats.nappa;
  mats.band = T.band === 'carbon' ? mats.carbon : mats.alu;
  mats.doorLow = T.door === 'carbon' ? mats.carbon : mats.nappa;
  // (the cars 2026-12-16 garage pass, the audit's item 3: from the seat the free cars were one charcoal cabin, each
  // theme's colour on seats the camera never sees. By materials only, the theme carried onto what the seat sees: the GT's
  // dash top in cognac Nappa, a shade under its seats; the Folata's Nappa (the dash, its lip and fascia, the binnacle's
  // cowl, the door cards) in its navy; the Vela E's in its cream, the dash top kept dark so the windscreen keeps no
  // glare. The same leather maps, recoloured: no new texture. (The Tempesta's fascia in carbon was tried and dropped:
  // on Retro its clear coat's hard glints drew white streaks along the cowl and the dash's left end; it keeps its black
  // Alcantara and yellow stitching)
  // (two-sided as the theme's own Nappa is; only these new leathers: the Tempesta's door cards share the exterior's carbon,
  // whose roof scoop drew its inside through its mouth as a pale blue box when that went two-sided)
  if (!hyper) {
    const two = (m: THREE.Material) => { m.side = THREE.DoubleSide; return m; };
    // (the GT's cognac a step lighter since the free cars' round 2, 0x6a3418 before: on Ultra from the seat it drew a muted
    // pinkish brown that ran into the red bonnet beyond it, dash box (74, 53, 51) to (93, 63, 54))
    if (P.interior === 'gt') mats.dashTop = two(M.leather(q, 0x8c4a24, { tile: 0.12, sheen: 0.45 }));
    else if (P.interior === 'brio') { mats.nappa = two(M.leather(q, 0x1f2b49, { tile: 0.12, sheen: 0.4 })); mats.dashTop = mats.nappa; mats.doorLow = mats.nappa; }
    else if (P.interior === 'vela') { mats.dashTop = mats.nappa; mats.nappa = two(M.leather(q, 0xb3aa98, { tile: 0.12, sheen: 0.4 })); mats.doorLow = mats.nappa; }
  }
  // the hypercar after the owner's interior reference (2026-11-23, part 2): white leather for the panels that flow from
  // the dash's ends into the doors and for the seats' side bolsters, and carbon door cards under a calm clear coat (the
  // M2 card's full gloss, a hand's width from the eye at a grazing angle, mirrored the sky as a grey slab: this one takes
  // a third of the sky's reflection, under a rougher coat, so it stays dark)
  if (hyper) {
    mats.white = M.leather(q, 0xd4d7dc, { tile: 0.12, sheen: 0.45 }); (mats.white as THREE.Material).side = THREE.DoubleSide;
    // (the cockpit repair, 2026-11-23: the door card's carbon darker and both faces drawn: from the matched camera the
    // left card's lower part faced away and was culled, and the road showed through it as a pale grey wedge)
    mats.doorLow = M.carbon(q, 0.045, { tint: 0x4a4f56, env: 0.16, cc: 0.3, weave: 3 }); (mats.doorLow as THREE.Material).side = THREE.DoubleSide;
    // the cabin's carbon (the spine, the lower dash, the sill caps, the plinth, the console): a dark twill, its weave
    // reading in the light, a calm satin coat (the exterior's tinted weave read mid grey inside, where the reference's
    // carbon stays a dark grey twill)
    mats.carbon = M.carbon(q, 0.04, { tint: 0x5a6068, env: 0.22, cc: 0.22, weave: 3 }); mats.band = mats.carbon;
    // (both faces: from the iPhone seat the sill cap's and the dash end's carbon at the left A-pillar's foot faced away
    // and was culled, and the fender's paint behind showed through as torn pink and white shards)
    (mats.carbon as THREE.Material).side = THREE.DoubleSide;
    // the cabin's suede: a deep black Alcantara (the dash top and its hood, the door tops, the lip, the armrest)
    mats.alc = M.alcantara(q, 0x1d1d20); (mats.alc as THREE.Material).side = THREE.DoubleSide; mats.dashTop = mats.alc;
  }
  // the sport wheels' Alcantara grips (a shade lighter than the dash's, so the grips and their stitching still read on
  // a phone at night)
  mats.alcW = M.alcantara(q, 0x353539, 0.05);
  // (the hypercar's grips black leather since the owner's wheel.png, 2026-11-23: the mesh keeps its name 'alcW')
  if (hyper) mats.alcW = M.leather(q, 0x262629, { tile: 0.07, worn: true, sheen: 0.4 });
  // the steering wheel's knurled rotary rings and its thumb pads (wheel-sport.ts); the dials' displays are added with the wheel
  mats.swKnurl = knurlMat(q); mats.swPad = padMat(q, hyper);
  // the wheel's centre (wheel-sport addSportCentre / addSimpleCentre): the cover in the trim (the GT soft-touch Nappa,
  // the Corsa and the Hypercar Alcantara), the machined bezel and cup, the gloss-carbon chevron, the accent (a ring
  // round the badge and the chevron's line: GT cognac, Corsa yellow, Hypercar ice blue, Brio its pale blue, Vela E its
  // display's blue: anodised, lit a touch so it reads at night), the brushed inserts of the Brio and the Vela E
  mats.hubCover = T.wheel === 'gt' ? M.leather(q, 0x2c2c2f, { tile: 0.06, sheen: 0.5 }) : M.alcantara(q, 0x313135);
  mats.hubBezel = M.brushed(q, 0xc2c6cc, { key: 'hubBezel', tile: 0.05, env: 0.9 });
  mats.hubCarbon = M.carbon(q, 0.026, { env: 0.8, cc: 1 });
  // (cars pass 1, the owner's wheel-ref-1 and his seat screenshots, 2026-12-01: "it should be carbon fiber at the
  // bottom". The hypercar's rim carbon (the rim's top and its flat bottom) as a clear twill on both looks: 5 mm tows (12 a
  // 6 cm tile), the weft's tows lighter than the warp's (car-tex carbonMaps split) under a light steel tint, so the weave
  // reads from the seat on Ultra as light and dark blocks and Retro Low keeps the map, posterized, where it drew the
  // shared twill flat grey and black; the shared 4 cm twill read plain black at the bottom on Ultra)
  // (cars pass 2, the owner, 2026-12-02, owner-refs/images/hypercar-wheel-2026-12-02: "I just need carbon fiber at the
  // bottom of the steering wheel like the flat part, not the connecting part": the rim's flat bottom keeps this carbon;
  // the bottom spoke that joins it to the hub ('hubCarbon', wheel-sport addSportSpokes) is the hub's gloss black again,
  // as it was before cars pass 1)
  // (Sunday pass A, the owner's wheel render of 2026-12-03, owner-refs/images/hypercar-hood-2026-12-03/
  // 01-wheel-reference.webp: a blue-grey twill, its weft tows a clear mid blue over a navy warp: the tint blue, the weft
  // lighter; on the rim's top a gloss coat whose highlight the render shows, on its flat bottom the same weave under a
  // satin coat (rimCarbonLow, below))
  // (the owner, 2026-12-06 ~9:15 PM PT, looking at round 2 of the hood from the seat: "make the blue carbon fiber more
  // black or closer looing to actual carbon fiber": the tint is now a cool charcoal, so the rim reads black with a grey
  // twill like real carbon; 0x3e4148 was tried too and lost the weave on Retro Low. control/gfx/wheel-carbon-2026-12-06/)
  const rimCarbonMat = hyper ? M.carbon(q, 0.06, { tint: 0x5c6068, env: 0.5, cc: 0.3, weave: 3, tows: 12, split: 0.26 }) : null;
  // (Sunday pass A, item 6, the owner's iPhone: "the white line when steering left at the bottom of the steering wheel":
  // found by switching parts and shader terms off from the seat on Retro Low with the wheel turned left (caps hidden:
  // the line stays; the carbon's hard specular spot off: it goes): Retro's hard sun spot on the rim carbon's clear coat
  // (render/style.ts draws one where a material's clear coat is over 0.3), which on a round tube is a thin bright line
  // along it wherever the tube faces the sun's half-angle; the flat bottom, turned left, lies along it. The bottom's
  // carbon now has its own material, its clear coat at 0.3 (not 0.55), so Retro draws no spot on it and Ultra a calmer
  // sheen, as the render's satin bottom; one draw call more)
  const rimCarbonLow = rimCarbonMat ? (() => { const m = (rimCarbonMat as THREE.MeshPhysicalMaterial).clone(); m.clearcoat = 0.3; m.name = 'carbon'; return m; })() : null;
  mats.hubAccent = once('m.hubAccent' + T.accent, () => new THREE.MeshPhysicalMaterial({ color: T.accent, metalness: 0.55, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05, emissive: T.accent, emissiveIntensity: 0.16, name: 'hub-accent' }));
  mats.hubInsert = mats.hubBezel;
  // the hypercar's hub: the owner's chrome blade emblem in place of the OC mark (owner, 2026-11-23: wheel.png, "use that
  // as the new logo for the center of the wheel"), and its accent the lit ice strip under the hub
  // (2026-11-24, "look sharper": a polished chrome bezel round a dark leather cover, as wheel.png's)
  if (hyper) { mats.hubBezel = M.chrome(0.06, 0xdfe3e8); mats.hubCover = M.leather(q, 0x1a1b1e, { tile: 0.06, sheen: 0.45 }); }
  if (hyper) { mats.badgeHub = bladeMat(q); mats.hubAccent = once('m.hubAccentH', () => new THREE.MeshPhysicalMaterial({ color: T.accent, metalness: 0.2, roughness: 0.3, clearcoat: 1, emissive: T.accent, emissiveIntensity: 1.6, name: 'hub-accent' })); }
  // (Sunday pass A, the owner's wheel render of 2026-12-03, "we can take off the sign in the middle for now and we'll add
  // a new one later": the hub a smooth gloss-black cushion in a slim gloss frame with only the small horn mark low on
  // it (no blade emblem, no chrome bezel, no stitching, no light under it); the bottom spoke a dark grey satin with its
  // two light lines in a V; the end caps gloss white; the ice accent now the knobs' lit rings (wheel-sport))
  if (hyper) {
    mats.hubCover = M.gloss(0x0b0c0e); mats.hubBezel = M.gloss(0x141518); mats.badgeHub = hornMat(q);
    mats.hubCarbon = M.softPlastic(q, 0x3a3c41, 0.06);
    mats.rimCapW = M.gloss(0xe9ecef);
  }
  // a dark machined ring between the badge's chrome bead and the accent ring, so the accent stands apart from a bright
  // badge (the Rossinis' yellow R: the review of 2026-11-12)
  mats.hubGap = once('m.hubGap', () => new THREE.MeshPhysicalMaterial({ color: 0x141518, metalness: 0.85, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.1, name: 'hub-gap' }));
  // the sport wheel's 12 o'clock stripe: Alcantara in the trim colour; its shift lights: three banks (green, amber, red)
  // whose dark lenses light with the revs (update below); its paddles: brushed metal with a calm reflection
  // (brighter than the trim colour, up to 1.4 times in linear light, as far as its brightest channel allows so the hue
  // holds: the Alcantara's nap darkens it)
  const stripeC = new THREE.Color(T.stripe ?? 0xe8b81c);
  mats.stripeW = M.alcantara(q, stripeC.multiplyScalar(Math.min(1.4, 1 / Math.max(stripeC.r, stripeC.g, stripeC.b, 1e-3))).getHex(), 0.05);
  // (Sunday pass A, the owner's wheel render of 2026-12-03: no lights on the rim's carbon. The hypercar's shift lights
  // are hidden until lit, a dead front: the lens fully clear (opacity 0, nothing drawn over the carbon) while dark and
  // opaque while lit (update below), drawn every frame either way so no shader is compiled mid-drive)
  const shiftLeds = (['ledG', 'ledA', 'ledR'] as const).map((k, i) => once('m.' + k + (hyper ? 'H' : ''), () => new THREE.MeshPhysicalMaterial({
    color: 0x0b0c0d, roughness: 0.15, clearcoat: 1, emissive: [0x2bff6a, 0xffb21e, 0xff2a24][i], emissiveIntensity: 0,
    ...(hyper ? { transparent: true, opacity: 0, depthWrite: false } : {}) })));
  [mats.led, mats.ledA, mats.ledR] = shiftLeds;
  mats.paddleW = hyper ? M.brushed(q, 0x9ea3aa, { key: 'paddleH', env: 0.45 }) : M.brushed(q, 0x80858c, { key: 'paddle', env: 0.18 });   // (the cockpit interiors pass: 0.4 before: with the roof's cut, cabin-light.ts, the blades read as dark satin metal)
  // the default sport wheel's spokes (wheel-sport addDefaultSpokes): brushed graphite (metal: its colour is what it
  // reflects, so a mid tone reads as satin metal against the dark dash without outshining the badge)
  mats.spokeW = M.brushed(q, 0x9097a0, { key: 'spokeW', env: 0.9 });
  // the headliner, pillars and visors: one Alcantara per car (dark grey, grey, black, ivory)
  mats.head = M.alcantara(q, T.head, 0.08); (mats.head as THREE.Material).side = THREE.DoubleSide;
  // (the free cars' round 2, audit item 12: the Vela E's ivory headliner round its glass roof, in the cabin's shade,
  // filled the top of the seat view on Retro as an olive-brown band, (51, 45, 32); there it is never darker than the
  // sky's light on it (style.ts RETRO_SKY_SHADE), so ivory stays ivory in shade. Its colour is the Vela's own)
  if (P.interior === 'vela') (mats.head as THREE.Material).userData.retroSkyShade = 0.9;
  // the hypercar's ambient line: its LED, dimmed to a cabin accent
  if (hyper && P.led) { const led = o.edition === 'standard' ? STANDARD_LED : P.led; mats.amb = once('m.amb' + q + (o.edition === 'standard' ? '-std' : ''), () => { const m = M.led(led.color, led.halo, q, led.edge).clone(); m.emissiveIntensity = q === 'high' ? 1.25 : 0.9; m.side = THREE.DoubleSide;   // (a touch softer since the polish round)
    // (the cockpit repair, 2026-11-23: added light, not an opaque strip, so a strip 1.5-3 cm wide reads as a soft glow on
    // the suede and carbon round a bright core, the owner's reference's ambient light, not a 4 mm wire; the texture's
    // black edges add nothing)
    // (2026-12-28: the offset is fixed, hundredths of a millimetre, and every strip lies clear of its panel by itself. It grew with the slope, -2 / -2: a strip seen edge-on came centimetres forward, over the driver's hand.
    // It stays switched on: Retro puts an additive film without one away)
    m.color.set(0x000000); m.transparent = true; m.blending = THREE.AdditiveBlending; m.depthWrite = false; m.fog = false; m.polygonOffset = true; m.polygonOffsetFactor = 0; m.polygonOffsetUnits = -8;
    return m; }); }
  // the Scarlatta's own trim over the hypercar's shell (scarlatta-cabin.ts): oxblood and burgundy leather, cream
  // perforated seat centres, brushed bronze for the bright trim, a black headliner, an amber ambient line
  if (scar) Object.assign(mats, scarlattaCabinMats(q));

  // ambient occlusion inside: dark low down and under the dash, the headliner lit only by bounce
  const aoIn = (p: V3, n: V3) => {
    if (p.z < -1.12 || Math.abs(p.x) > 0.97) return clamp((0.62 + 0.38 * sstep(0.08, 0.7, p.y)) * (n.y < -0.4 ? 0.55 : 1), 0.2, 1);
    let a = 0.32 + 0.68 * sstep(0.18, 1.0, p.y);
    if (n.y > 0.4) a += 0.14 * n.y;
    if (p.z < -0.6 && p.y < 0.78) a *= 0.55;
    if (n.y < -0.5 && p.y > 1.0) a = 0.6;
    if (p.y < 0.3) a *= 0.75;
    return clamp(a, 0.15, 1);
  };
  const aoP = new THREE.Vector3();
  kit.ao = sY ? (p, n) => aoIn(aoP.copy(p).setY(p.y - sY), n) : aoIn;
  dk.ao = kit.ao;
  wk.ao = (p) => clamp(0.85 + p.z * 4, 0.6, 1);
  bk.ao = aoFor(B);

  // ---------------------------------------------------------------- windscreen: glass, frit, dust
  // (the hypercar's screen runs up over its driver's head: more rows, so its top row of frit, the band under the
  // header, stays as narrow as the others' and above the seat camera's frame, portrait included)
  const NS = high ? 30 : 18, NT = hyper ? (high ? 28 : 18) : high ? 18 : 10;
  // (the cars 2026-12-16 garage pass: the other cars' frit along the screen's base is its first row of cells, a tenth of
  // the glass on Low (about 9 cm up the rake) and an eighteenth on high: from the seat it stood over the cowl as a black bar
  // across the bottom of the screen and hid the bonnet's rear. Its row now ends 2.5 cm up the glass, as the hypercar's
  // slim frit keeps its base thin; the rows above are where they were)
  const wsLen = wsPoint(0, 0).distanceTo(wsPoint(0, 1)), wsT = (i: number) => (!hyper && i === 1 ? Math.min(1 / NT, 0.025 / wsLen) : i / NT);
  const wsRows: V3[][] = [];
  for (let i = 0; i <= NT; i++) { const r: V3[] = []; for (let j = 0; j <= NS; j++) r.push(wsPoint(-1 + 2 * (j / NS), wsT(i), -0.006)); wsRows.push(r); }
  {
    const g = gridGeo(wsRows, { flip: true });
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i <= NT; i++) for (let j = 0; j <= NS; j++) uv.setXY(i * (NS + 1) + j, j / NS, wsT(i));
    const [clear, frit] = splitGrid(g, NT + 1, NS + 1, (i, j) => !hyper && (i === 0 || j === 0 || i === NT - 1 || j === NS - 1 || (i >= NT - 3 && Math.abs(j - NS / 2 - 1) <= 1)));
    kit.add('glass', clear);
    for (const f of hyper ? slimFrit(wsPoint, WS, NT) : [frit]) kit.add('frit', f);
    // the dust film, just inside the glass (UV 0..1 across and up, as the dust texture expects)
    const dRows = wsRows.map((r, i) => r.map((_, j) => wsPoint(-1 + 2 * (j / NS), wsT(i), -0.0075)));
    const d = gridGeo(dRows, { flip: true });
    const duv = d.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i <= NT; i++) for (let j = 0; j <= NS; j++) duv.setXY(i * (NS + 1) + j, j / NS, wsT(i));
    kit.add('dust', d);
  }

  // ---------------------------------------------------------------- the dashboard
  const xs = range(-(D - 0.001), D - 0.001, high ? 48 : 26);
  const glassBase = (x: number): [number, number] => {
    const s = clamp(x / WS.xb, -1, 1), zb = wsXZ(s, 0)[1] + 0.012;
    return [zb, body.top(zb, Math.min(Math.abs(x), WS.xb - 0.005)) - 0.016];
  };
  // (the dash's own profile moves with the driver's frame; its front edge stays on the glass)
  const sh = (pts: [number, number][]): [number, number][] => pts.map(([z, y]) => [z + sZ, y + sY]);
  const dashTop = (x: number, close = true): [number, number][] => {
    const [zb, yb] = glassBase(x);
    // (the hypercar's falls from its crest straight to the glass: from its seat the others' shelf stood over the cowl
    // and hid the bonnet's rear half)
    // (and, 2026-11-24, a closing panel 13 cm on, 2 cm under the cowl's skin and following it over the humps: between
    // the dash's front edge, 1.6 cm under the skin, and the glass, 0.6 cm under it, the iPhone seat's rays down through
    // the glass's foot passed into the body and showed the road under it, a grey slab along the cowl, and by the
    // A-pillar's foot the front wheel well's dark liner)
    if (hyper) { const ax = Math.abs(x), z1 = zb - 0.13, z2 = zb - 0.07; return [...(close ? [[z1, body.top(z1, ax) - 0.02], [z2, body.top(z2, ax) - 0.02]] as [number, number][] : []), [zb, yb], [zb + 0.06, Math.min(yb + 0.004, 0.85 + sY)], ...sh([[-0.78, 0.861], [-0.73, 0.858], [-0.69, 0.847]])]; }
    return [[zb, yb], [zb + 0.06, Math.min(yb + 0.006, 0.85 + sY)], ...sh([[-0.93, 0.855], [-0.81, 0.861], [-0.73, 0.858], [-0.69, 0.847]])];
  };
  const LIP = sh([[-0.69, 0.847], [-0.674, 0.836], [-0.664, 0.818], [-0.665, 0.795]]);
  const FASCIA = sh([[-0.665, 0.795], [-0.659, 0.75], [-0.646, 0.69], [-0.628, 0.62]]);
  const LOWER = sh([[-0.628, 0.62], [-0.632, 0.555], [-0.67, 0.495], [-0.78, 0.445], [-0.96, 0.41]]);
  // (the hypercar's dash, 2026-11-24: built door to door at cabinW 0.8 m, but its canopy is 0.47-0.5 m wide at the dash,
  // so the outer 0.3 m each side lay pressed under the fender humps by the build's last step and showed through the
  // side glass at the A-pillar's foot as stepped dark and white shards. Outboard of 0.38 m the dash, its ends, lip,
  // fascia, stitching and band are squeezed in to 1.2 cm inside the canopy's flank (ahead of it, to the windscreen's
  // foot's half-width, so the cowl's closing panel reaches under the glass's corners, clear of the wheel wells), so the white ends and the end
  // caps stand inside the cabin)
  // (the flank's half-width at the dash's height, 0.74 m, tabled along z every centimetre and read linearly, so the
  // warp is smooth for the normals' finite differences)
  const kwDash = kit.warp, SQ0 = 0.38, SQZ0 = -1.5, SQN = 130, sqT: number[] = [];
  if (hyper) for (let i = 0; i <= SQN; i++) { const f = body.flankX(SQZ0 + i * 0.01, 0.74); sqT.push(Math.min(f < 0.3 ? 1 : f - 0.012, WS.xb - 0.002)); }   // (over the sunken bonnet, where no flank stands at 0.74 m, the windscreen's)
  const sqW = (z: number) => { const f = clamp((z - SQZ0) / 0.01, 0, SQN - 1e-6), i = Math.floor(f); return sqT[i] + (sqT[i + 1] - sqT[i]) * (f - i); };
  const dashSq = (p: V3) => {
    const a = Math.abs(p.x); if (a <= SQ0) return false;
    const W = sqW(p.z); if (W <= SQ0 + 0.01) return false;
    p.x = Math.sign(p.x) * (SQ0 + (Math.min(a, D) - SQ0) * (W - SQ0) / (D - SQ0)); return true;
  };
  if (hyper) kit.warp = dashSq;
  const top = loftX(xs, dashTop, true);
  kit.add('dashTop', top); ghost.push(top);
  // (the hypercar, after the owner's interior reference: the lip and fascia white leather at each end, where the dash
  // flows into the white panels along the doors, black Nappa between; its lower dash carbon, door to door)
  const XW: [number, number] = [-0.6, 0.58];
  const xsSeg: [number[], string][] = hyper ? [
    [[...xs.filter((x) => x < XW[0]), XW[0]], 'white'],
    [[XW[0], ...xs.filter((x) => x > XW[0] && x < XW[1]), XW[1]], 'nappa'],
    [[XW[1], ...xs.filter((x) => x > XW[1])], 'white'],
  ] : [[xs, 'nappa']];
  // (the cockpit repair: between the white ends the hypercar's lip is the dash top's suede rolling over, and its fascia
  // under the ice line dark carbon twill, as the reference's)
  for (const [xx, k] of xsSeg) {
    kit.add(hyper && k === 'nappa' ? 'alc' : k, loftX(xx, () => LIP, true));
    kit.add(hyper && k === 'nappa' ? 'carbon' : k, loftX(xx, () => FASCIA, true));
  }
  kit.add(hyper ? 'carbon' : 'plastic', loftX(xs, () => LOWER, true));
  // dash ends against the doors
  for (const sd of [-1, 1]) {
    const x = sd * (D - 0.001), pts = [...dashTop(x, false), ...LIP.slice(1), ...FASCIA.slice(1), ...LOWER.slice(1)];
    const sh = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
    const cap = new THREE.ShapeGeometry(sh, 1); cap.rotateY(-Math.PI / 2); cap.translate(x, 0, 0);
    kit.add(hyper ? 'white' : 'nappa', cap, null, 0.1);
  }
  // the defrost slot along the base of the glass, and the twin stitch lines where the lip meets the top
  {
    const rows: V3[][] = [];
    for (const x of range(-0.62, 0.62, 24)) { const [zb, yb] = glassBase(x); rows.push([v3(x, yb + 0.0025, zb + 0.03), v3(x, yb + 0.0035, zb + 0.048)]); }
    // (not the hypercar's, since the cockpit repair: its dash top's front row goes under the skin at the build's last
    // step, the slot's strip did not follow it, and from the iPhone seat the two crossed in a black saw-tooth along the
    // hood's edge)
    if (!hyper) kit.add('gloss', gridGeo(rows, { flip: true }), null, 0.1);
    moved(0, sY, sZ, () => {
    for (const off of [-0.0035, 0.0035]) {
      const path = xs.map((x) => v3(x, 0.847 + off * 0.55, -0.69 - off * 0.83));
      kit.add('stitch', stitchRow(path, path.map(() => v3(0, 0.55, -0.83).normalize()), path.map(() => v3(0, 0.83, 0.55))));
    }
    // a carbon band across the fascia, with a fine aluminium line under it
    const band = (x0: number, x1: number) => {
      const b = new RoundedBoxGeometry(x1 - x0, 0.026, 0.012, 2, 0.004); b.rotateX(-0.12); b.translate((x0 + x1) / 2, 0.75, -0.655);
      kit.add('band', b, null, T.band === 'alu' ? 0.12 : 'keep');
      const l = new THREE.BoxGeometry(x1 - x0, 0.0025, 0.004); l.rotateX(-0.12); l.translate((x0 + x1) / 2, 0.735, -0.655); kit.add('alu', l, null, 0.05);
    };
    // (the hypercar's: none across its white ends)
    if (!hyper) band(-(D - 0.006), -0.64);
    band(T.binnacle === 'screen' ? 0.06 : -0.1, hyper ? XW[1] : D - 0.006);
    });
  }
  kit.warp = kwDash;
  // (the hypercar's dash-end cheeks, a dark suede panel each side at the squeezed dash's end up to the side glass's
  // foot, added 2026-11-24, were retired in the polish round the same day: the corner shroud built after keepInside,
  // below, closes that corner from the dash top up to the glass's foot, and the cheeks' tops stood 4-5 cm up through
  // its inner edge as a black bar)
  // round vents: brushed bezel, dark throat, five vanes, a knob (and the centre stack under them)
  moved(0, sY, sZ, () => {
  // (the hypercar, after the owner's interior reference: a slim horizontal slot left of the cluster and one at the
  // passenger's end, no centre vent (its climate knobs sit there, on the centre spine below))
  if (hyper) for (const [x, w] of [[-(D - 0.115), 0.15], [D - 0.105, 0.13]] as [number, number][]) {
    const m = mat(x, 0.712, -0.66, -0.12);
    const rim = roundRect(w + 0.012, 0.034, 0.012); rim.holes.push(roundRect(w, 0.022, 0.008));
    const bz = extrude(rim, 0.008, 0.0015, 6); bz.translate(0, 0, -0.004); kit.add('alu', bz, m, 0.05);
    const throat = new RoundedBoxGeometry(w, 0.022, 0.05, 2, 0.006); throat.translate(0, 0, -0.027); kit.add('gloss', throat, m, 0.05);
    for (const y of [-0.005, 0.002]) { const v = new THREE.BoxGeometry(w - 0.006, 0.0018, 0.014); v.rotateX(0.25); v.translate(0, y, -0.008); kit.add('alu', v, m, 0.05); }
  }
  else for (const [x, y, s] of [[-(D - 0.086), 0.705, 0.95], [0.03, 0.7, 1.0], [D - 0.076, 0.705, 0.95]] as [number, number, number][]) {
    const m = mat(x, y, -0.652, -0.12, 0, 0, s);
    kit.add('alu', latheGeo([[0.04, -0.004], [0.046, 0.006], [0.053, 0.011], [0.0565, 0.008], [0.057, -0.004]], high ? 48 : 28, 'z', { flip: true, uRepeat: 1, vScale: 0.05 }), m);
    kit.add('gloss', latheGeo([[0.0405, -0.004], [0.04, -0.05]], 32, 'z', { flip: true }), m, 0.05);
    const back = new THREE.CircleGeometry(0.041, 24); back.translate(0, 0, -0.05); kit.add('plastic', back, m, 0.05);
    for (let i = -2; i <= 2; i++) { const w = 2 * Math.sqrt(Math.max(0, 0.04 * 0.04 - (i * 0.0135) ** 2)); const v = new THREE.BoxGeometry(w, 0.0022, 0.02); v.rotateX(0.3); v.translate(0, i * 0.0135, -0.012); kit.add('alu', v, m, 0.05); }
    const knob = new THREE.CylinderGeometry(0.0065, 0.0065, 0.012, 16); knob.rotateX(Math.PI / 2); kit.add('chrome', knob, m, 0.02);
  }
  // centre stack: a carbon panel under the centre vent with three knobs and a hazard switch
  // (the hypercar's: its carbon centre spine, below)
  if (!hyper) {
    const p = new RoundedBoxGeometry(0.22, 0.2, 0.014, 2, 0.006); p.rotateX(-0.45); p.translate(0, 0.565, -0.6);
    kit.add(T.band === 'alu' ? 'gloss' : 'carbon', p);
    if (T.binnacle === 'screen') {
      // the Vela's centre touchscreen (the lower part of its display atlas)
      const sc = new THREE.PlaneGeometry(0.19, 0.17); const su = sc.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < su.count; i++) su.setXY(i, 0.7 + 0.3 * su.getX(i), su.getY(i) * 0.5);
      sc.rotateX(-0.45); sc.translate(0, 0.567, -0.592); kit.add(scrK, sc);
    } else for (const x of [-0.06, 0, 0.06]) { const k = latheGeo([[0.0, 0.016], [0.012, 0.016], [0.014, 0.012], [0.014, 0.0]], 24, 'z', { flip: true, vScale: 0.02 }); kit.add('alu', k, mat(x, 0.585, -0.585, -0.45)); }
  }
  });
  // the hypercar: an ice-blue line under the dash's lip, door to door, and a gauge pod on the dash top right of the
  // binnacle, kept for M5's Cold Thrust tank gauge (a bezel and a dark face with a faint ring; M5 draws the gauge)
  let gaugeAt: Cockpit['gaugeAt'];
  const ambLine = (path: V3[], across: V3, w: number) => {
    const rows = path.map((p) => [p.clone().addScaledVector(across, -w / 2), p.clone().addScaledVector(across, w / 2)]);
    const g = gridGeo(rows, { flip: true }), uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < rows.length; i++) for (let j = 0; j < 2; j++) uv.setXY(i * 2 + j, i / (rows.length - 1), j);
    return g;
  };
  if (hyper && mats.amb) {
    const [lz, ly] = LIP[LIP.length - 1];
    // (the polish round, 2026-11-24, the owner: "softer, thinner, curved" strips: 1 cm, not 1.8; squeezed with the dash,
    // whose ends it had run past under the humps, where the build's last step bent its ends into angular hooks; and its
    // ends sweep down 1.5 cm toward the doors, as the reference's line curves into the door's)
    { const w = kit.warp; kit.warp = dashSq;
      kit.add('amb', ambLine(range(-(D - 0.012), D - 0.012, 48).map((x) => v3(x, ly - 0.008 - 0.015 * Math.pow(Math.abs(x) / D, 3), lz + 0.0035)), v3(0, 1, 0), 0.01));
      kit.warp = w; }
    // (x 0.16: clear of the live driver display's right end, which reaches x 0.01 now that it is centred on the driver)
    const gm = mat(0.16, 0.87 + sY, -0.74 + sZ, -0.62), r = 0.046;
    kit.add('alu', latheGeo([[r - 0.002, 0.004], [r + 0.003, 0.009], [r + 0.008, 0.006], [r + 0.009, -0.03]], high ? 48 : 28, 'z', { flip: true, vScale: 0.05 }), gm);
    const face = new THREE.CircleGeometry(r, 40); face.translate(0, 0, -0.002); kit.add('gloss', face, gm, 0.05);
    const ring = new THREE.RingGeometry(r * 0.8, r * 0.83, 48, 1); ring.translate(0, 0, -0.0012); kit.add('amb', ring, gm);
    const gl = new THREE.CircleGeometry(r + 0.002, 40); gl.translate(0, 0, 0.003); kit.add('gaugeGlass', gl, gm);
    const pod = new RoundedBoxGeometry(0.12, 0.11, 0.07, 3, 0.02); pod.translate(0, -0.004, -0.04); kit.add('nappa', pod, gm);
    gaugeAt = { at: v3(0, 0, 0.003).applyMatrix4(gm), normal: v3(0, 0, 1).transformDirection(gm), r };
  }

  // ---------------------------------------------------------------- the hypercar's carbon centre spine
  // (after the owner's interior reference, 2026-11-23): a carbon spine arches down from under the dash's lip into the
  // tunnel between the seats, ice-blue lines along its edges; on it, top to bottom, three climate knobs (knurled
  // aluminium rims with ice-blue rings round dark faces with their icons: fan, temperature, seat; icons only, no climate
  // is simulated), the portrait screen (car-dash hyperConsole: the game's own data), a row of five toggle switches and
  // a red start button in a brushed bezel; behind them, on the console, a padded Alcantara armrest. In the car's frame
  // (the spine's path runs in y, z down the middle; the console below sits with the seats)
  if (hyper) {
    const sp = (t: number) => {   // a cubic from under the lip (y 0.64, z -0.77) down and back onto the console (0.345, -0.40)
      const P = [[0.64, -0.772], [0.47, -0.765], [0.36, -0.62], [0.352, -0.4]], u = 1 - t;
      const y = u * u * u * P[0][0] + 3 * u * u * t * P[1][0] + 3 * u * t * t * P[2][0] + t * t * t * P[3][0];
      const z = u * u * u * P[0][1] + 3 * u * u * t * P[1][1] + 3 * u * t * t * P[2][1] + t * t * t * P[3][1];
      return v3(0, y, z);
    };
    const tan = (t: number) => sp(Math.min(1, t + 0.01)).sub(sp(Math.max(0, t - 0.01))).normalize();
    const nrm = (t: number) => { const d = tan(t); return v3(0, -d.z, d.y).multiplyScalar(d.y < 0 ? -1 : 1); };   // toward the driver and up
    // (the cockpit repair: flared at its top, 34 cm across under the lip, narrowing round the screen to the tunnel, as the
    // reference's spine flows up into the dash)
    const hw = (t: number) => lerp(0.17, 0.084, sstep(0, 0.62, t));
    const ts = range(0, 1, high ? 28 : 14), floor0 = 0.12 + floorY;
    // the face: a slight crown across, its edges rolling down into the side walls, which drop to the floor
    kit.add('carbon', gridGeo(ts.map((t) => {
      const c = sp(t), n = nrm(t), w = hw(t);
      return [[-1.0, -0.05], [-1.0, -0.012], [-0.94, 0.0], [-0.5, 0.005], [0, 0.007], [0.5, 0.005], [0.94, 0.0], [1.0, -0.012], [1.0, -0.05]]
        .map(([a, d]) => { const p = c.clone().addScaledVector(n, d); p.x = a * w; return p; });
    }), { flip: true }), null, 0.1);
    for (const sd of [-1, 1]) {
      // the side walls down to the floor, and the ice line along each edge
      kit.add('carbon', gridGeo(ts.map((t) => { const c = sp(t), w = hw(t); return [v3(sd * w, c.y - 0.03, c.z), v3(sd * w, floor0, c.z)]; }), { flip: sd < 0 }), null, 0.1);
      if (mats.amb) kit.add('amb', ambLine(ts.map((t) => sp(t).addScaledVector(nrm(t), -0.004).setX(sd * (hw(t) + 0.0015))), v3(0, 0, 0).set(0, 1, 0), 0.008));
    }
    // a frame on the spine at t: x across, y up the spine (against its tangent), z out of its face
    const onSpine = (t: number, lift: number, x = 0) => { const n = nrm(t), d = tan(t).negate(); return new THREE.Matrix4().makeBasis(v3(1, 0, 0), d, n).setPosition(sp(t).setX(x).addScaledVector(n, lift)); };
    // the three knobs (their faces in the console canvas's strip, CONSOLE_SPLIT below the screen)
    const KS = DS.CONSOLE_SPLIT;
    // (the cockpit repair: a fifth larger and further apart, chrome-rimmed, in a row across the spine's flared top)
    [-0.076, 0, 0.076].forEach((x, i) => {
      const m = onSpine(0.12, 0.006, x); m.multiply(new THREE.Matrix4().makeScale(1.2, 1.2, 1.2));
      kit.add('alu', latheGeo([[0.0255, -0.004], [0.0265, 0.0], [0.0265, 0.017], [0.0245, 0.02], [0.021, 0.02]], high ? 40 : 20, 'z', { flip: true, uRepeat: 36, vScale: 0.004 }), m);
      const f = new THREE.CircleGeometry(0.021, high ? 32 : 16), fu = f.attributes.uv as THREE.BufferAttribute;
      for (let k = 0; k < fu.count; k++) fu.setXY(k, (i + 0.5 + (fu.getX(k) - 0.5) * 128 / 171) / 3, (1 - KS) * fu.getY(k));
      f.translate(0, 0, 0.0195); kit.add('consoleScreen', f, m);
      if (mats.amb) { const ring = new THREE.RingGeometry(0.0212, 0.0232, high ? 40 : 20, 1); ring.translate(0, 0, 0.0198); kit.add('amb', ring, m); }
    });
    // the portrait screen, standing a little proud of the spine on a gloss frame
    {
      const m = onSpine(0.42, 0.012), sw = 0.13, sh2 = 0.19;
      const fr = new RoundedBoxGeometry(sw + 0.014, sh2 + 0.014, 0.014, 2, 0.006); fr.translate(0, 0, -0.008); kit.add('gloss', fr, m, 0.05);
      const sc = new THREE.PlaneGeometry(sw, sh2), su = sc.attributes.uv as THREE.BufferAttribute;
      for (let k = 0; k < su.count; k++) su.setY(k, 1 - KS + KS * su.getY(k));
      sc.translate(0, 0, -0.0005); kit.add('consoleScreen', sc, m);
      if (mats.amb) { const o2 = roundRect(sw + 0.018, sh2 + 0.018, 0.009); o2.holes.push(roundRect(sw + 0.012, sh2 + 0.012, 0.007)); const gl = new THREE.ShapeGeometry(o2, 4); gl.translate(0, 0, -0.006); kit.add('amb', gl, m); }
    }
    // the toggle switches, five in a gloss strip, and the start button in its brushed bezel
    {
      const m = onSpine(0.66, 0.004);
      const strip = new RoundedBoxGeometry(0.15, 0.034, 0.01, 2, 0.004); strip.translate(0, 0, -0.002); kit.add('gloss', strip, m, 0.05);
      for (let k = 0; k < 5; k++) {
        const x = -0.056 + k * 0.028;
        const base = new RoundedBoxGeometry(0.018, 0.022, 0.006, 2, 0.002); base.translate(x, 0, 0.004); kit.add('alu', base, m, 0.05);
        const lever = new RoundedBoxGeometry(0.009, 0.016, 0.01, 2, 0.003); lever.rotateX(-0.35); lever.translate(x, 0.002, 0.011); kit.add('alu', lever, m, 0.02);
      }
      const b = onSpine(0.84, 0.004);
      const bz = new RoundedBoxGeometry(0.05, 0.034, 0.01, 2, 0.004); kit.add('alu', bz, b, 0.05);
      const well = new RoundedBoxGeometry(0.038, 0.024, 0.006, 2, 0.003); well.translate(0, 0, 0.004); kit.add('gloss', well, b, 0.05);
      const btn = new RoundedBoxGeometry(0.03, 0.017, 0.008, 2, 0.003); btn.translate(0, 0, 0.006); kit.add('red', btn, b, 0.05);
    }
    // the armrest: a padded Alcantara cushion on the console behind the Founder Edition's plaque, stitched along its top
    {
      const Z0 = -0.17, Z1 = 0.22, ax = range(-0.07, 0.07, 8), az = range(Z0, Z1, high ? 14 : 8), y0 = 0.343;
      const top = (x: number, z: number) => { const e = Math.min(1, (0.07 - Math.abs(x)) / 0.03), f = Math.min(1, Math.min(z - Z0, Z1 - z) / 0.04); return y0 + 0.05 * Math.sqrt(Math.max(0, e * f)); };
      kit.add('alc', gridGeo(az.map((z) => ax.map((x) => v3(x, top(x, z), z))), { flip: true }), null, 0.1);
      for (const sd of [-1, 1]) { const path = az.slice(1, -1).map((z) => v3(sd * 0.05, top(sd * 0.05, z) + 0.0008, z)); kit.add('stitch', stitchRow(path, path.map(() => v3(1, 0, 0)), path.map(() => v3(0, 1, 0)))); }
    }
  }

  // ---------------------------------------------------------------- the binnacle: tach, two displays, the cowl
  const binnacle = mat(-0.37 + sX, 0.835 + sY, -0.62 + sZ, -0.41);
  // Keep the cowl and side screens full-size. The centre dial, its glass,
  // needle and lit overlays share a smaller mount under the rim.
  // Aim the upper scale below the swept thumb, including the lateral
  // shift of the driver's eye. Leave the speed window above the hub.
  const clM = binnacle.clone().multiply(mat(0, -0.007, 0, 0, 0, 0, 0.77));
  if (T.binnacle === 'screen') {
    // Driver-centred digital displays. The Vela's speed is right of centre
    // in its artwork, so its panel sits to the left of the steering column.
    // Move the bezel, glass and plinth together. Preserve the Scarlatta mount.
    const displayX = hyper ? -0.37 : -0.421;
    const ds = scar ? 0.8 : hyper ? 0.62 : 0.60;
    const dy = scar ? -0.05 : hyper ? -0.063 : -0.040;
    const vM = mat(displayX + sX, 0.862 + dy + sY, -0.635 + sZ, -0.36);
    // (Sunday's cars pass B, the owner 2026-12-03: "fix the digital dashboard as well too to fully show it accurately and
    // not get warped into the car". The Rovente's rim has a flat carbon bar 13.7 cm over its hub: from the seat camera it
    // crossed the display's top third (the speed), the column's shroud hid its lower edge and its left end ran 3 cm into
    // the door. Measured from the eye (control/gfx/sunday-cars window-probe.mjs), the rim leaves a window about 22 by 6 cm
    // on the display's plane under the bar: its display, bezel and hood are scaled into it (0.425 of the hypercar's, a
    // 21 cm screen) and set 2.7 cm lower in that plane; its hood wraps both ends (no sweep across the dash))
    if (scar) vM.multiply(mat(0, -0.027, 0, 0, 0, 0, 0.425));
    if (hyper) {
      // the hypercar (after the owner's interior reference, 2026-11-23): a wide curved screen, its ends 2.5 cm nearer the
      // driver than its middle, in a gloss-black frame, under a cluster hood in the dash's Alcantara whose brow stands
      // over the screen and whose right end sweeps across the dash top toward the passenger, down onto the dash's lip;
      // blue stitching along the brow and an ice-blue line under it
      const w = 0.62 * ds, h = 0.15 * ds, BEND = 0.025, bend = (x: number) => BEND * Math.min(1.3, (2 * x / w) ** 2);
      const bent = (g: THREE.BufferGeometry, dz = 0) => { const pa = g.attributes.position; for (let i = 0; i < pa.count; i++) pa.setZ(i, pa.getZ(i) + bend(pa.getX(i)) + dz); g.computeVertexNormals(); return g; };
      const scr = new THREE.PlaneGeometry(w, h, high ? 32 : 16, 1); const su = scr.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < su.count; i++) su.setY(i, 0.5 + 0.5 * su.getY(i));
      kit.add('cluster', bent(scr, -0.0018), vM);   // the driver's display: its own mesh, named 'cluster'
      const bez = bent(new THREE.BoxGeometry(w + 0.018, h + 0.016, 0.014, high ? 32 : 16, 1, 1), -0.0095); kit.add('gloss', bez, vM, 0.05);
      ghost.push(bez.clone().applyMatrix4(vM));
      // the hood: a loft across the screen (s from -1 at its left end to +1 at its right), its section (local y, z: z toward
      // the driver) from the dash behind, over the crest, out to the brow's lip and back under it; past the left end it
      // wraps down the screen's side, past the right end it runs on as the sweep, settling onto the dash's lip by x 0.38 m
      const yT = h / 2, dly = 0.052, dlz = -0.039;   // (dly, dlz: the dash's lip in the screen's frame)
      const sec = (s: number): [number, number][] => {
        const x = s * w / 2, b = bend(Math.min(Math.abs(x), w / 2 + 0.01)), wrap = sstep(0.98, 1.1, scar ? Math.abs(s) : -s), tail = scar ? 0 : sstep(1.04, 2.45, s);
        const down = wrap * (h + 0.012);
        const P: [number, number][] = [[yT + 0.018, -0.1], [yT + 0.035, -0.04], [yT + 0.032 - down * 0.4, 0.03], [yT + 0.026 - down, 0.055], [yT + 0.008 - down, 0.052], [yT + 0.004 - down, 0.01]];
        return P.map(([y, z], k) => [lerp(y, dly + (k < 2 ? 0.004 : 0), tail), lerp(z + b * (k > 1 ? 1 : 0.4), dlz - 0.01 * (k < 2 ? 1 : 0), tail)]);
      };
      const ss = range(-1.12, scar ? 1.12 : 2.45, high ? 64 : 32);
      const hood = gridGeo(ss.map((s) => sec(s).map(([y, z]) => v3(s * w / 2, y, z))), { flip: true });
      kit.add('dashTop', hood, vM); ghost.push(hood.clone().applyMatrix4(vM));
      // (the cockpit repair: a suede cheek closing the screen's right end, under the hood's sweep, so the cluster sits
      // sunk in the hood at both ends, not a gloss slab's corner standing out over the dash)
      // (not the Rovente's: its hood wraps its right end as its left)
      if (!scar) { const cheek = new RoundedBoxGeometry(0.016, h + 0.022, 0.06, 2, 0.006); cheek.translate(w / 2 + 0.01, 0.008, 0.012 + BEND * 1.1); kit.add('dashTop', cheek, vM); }
      // stitching along the brow, and the ice line under its lip, across the screen
      const sb = range(-1.0, 1.0, high ? 40 : 20);
      for (const off of [-0.0035, 0.0035]) {
        const path = sb.map((s) => { const q = sec(s); return v3(s * w / 2, q[2][0] * 0.5 + q[3][0] * 0.5 + 0.0012, q[2][1] * 0.5 + q[3][1] * 0.5 + off); });
        kit.add('stitch', stitchRow(path, path.map(() => v3(0, 0, 1)), path.map(() => v3(0, 1, 0))), vM);
      }
      // (2026-12-28: on the lip's own face, at its lower edge, 0.6 mm clear of it. It lay on the brow's underside, which the driver doesn't see: what showed were torn pieces, pulled through the lip by the offset that grew with its slope)
      if (mats.amb) kit.add('amb', ambLine(sb.map((s) => { const [, , , [y1, z1], [y, z]] = sec(s), l = Math.hypot(y1 - y, z1 - z), dy = (y1 - y) / l, dz = (z1 - z) / l; return v3(s * w / 2, y + dy * 0.0016 - dz * 0.0006, z + dz * 0.0016 + dy * 0.0006); }), v3(0, 0.018, 0.003).normalize(), scar ? 0.004 : 0.0028), vM);
    } else {
    const bez = extrude(roundRect(0.64 * ds, 0.168 * ds, 0.018), 0.014, 0.003); bez.translate(0, 0, -0.0165); kit.add('gloss', bez, vM, 0.05);
    const scr = new THREE.PlaneGeometry(0.62 * ds, 0.15 * ds); const su = scr.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < su.count; i++) su.setY(i, 0.5 + 0.5 * su.getY(i));
    scr.translate(0, 0, -0.0018); kit.add('cluster', scr, vM);   // the driver's display: its own mesh, named 'cluster'
    ghost.push(bez.clone().applyMatrix4(vM));
    }
    // (the Rovente's under its smaller display, as much lower)
    const plinth = new RoundedBoxGeometry(0.34 * ds * (scar ? 0.425 : 1), 0.07, 0.1, 3, 0.02); plinth.translate(displayX + sX, 0.81 + dy + sY + (scar ? -0.025 : 0), -0.68 + sZ + (scar ? 0.01 : 0)); kit.add(hyper ? 'carbon' : 'nappa', plinth);
  } else {
    const plate = extrude(roundRect(0.47, 0.18, 0.02), 0.012, 0.002); plate.translate(0, 0, -0.03);
    kit.add('gloss', plate, binnacle, 0.05);
    kit.add('gloss', latheGeo([[0.077, -0.022], [0.077, 0.011]], 64, 'z', { flip: true }), clM, 0.05);
    kit.add('alu', latheGeo([[0.0768, 0.011], [0.082, 0.0155], [0.0865, 0.0125], [0.0875, 0.002], [0.092, -0.004]], 72, 'z', { flip: true, vScale: 0.05 }), clM);
    const face = new THREE.CircleGeometry(0.072, 96); face.translate(0, 0, -0.004); kit.add('tach', face, clM);
    const cap = new THREE.SphereGeometry(0.0085, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2); cap.rotateX(Math.PI / 2); cap.translate(0, 0, 0.004); kit.add('anod', cap, clM, 0.02);
    const gl = new THREE.CircleGeometry(0.078, 48); gl.translate(0, 0, 0.0105); kit.add('gaugeGlass', gl, clM);
    for (const sd of [-1, 1]) {
      const sm = binnacle.clone().multiply(mat(sd * 0.138, -0.020, -0.008, 0, -sd * 0.2, 0));
      const scr = new THREE.PlaneGeometry(0.118, 0.0738); kit.add(sd < 0 ? 'screenL' : 'screenR', scr, sm);
      const bez = extrude(roundRect(0.128, 0.084, 0.007), 0.006, 0.0015); bez.translate(0, 0, -0.0062); kit.add('gloss', bez, sm, 0.05);
    }
    // the cowl: black Nappa, stitched along its lip
    const PROF: [number, number][] = [[0.045, -0.092], [-0.03, -0.097], [-0.11, -0.09], [-0.135, -0.03], [-0.13, 0.06], [-0.09, 0.106], [-0.02, 0.125], [0.04, 0.121], [0.067, 0.107], [0.074, 0.097], [0.064, 0.09], [0.02, 0.088]];
    const cx = range(-0.255, 0.255, 24);
    const cowl = gridGeo(cx.map((x) => PROF.map(([z, y]) => v3(x, y * (1 - 0.06 * (x / 0.255) ** 4), z))), { flip: true });
    kit.add('nappa', cowl, binnacle); ghost.push(cowl.clone().applyMatrix4(binnacle));
    for (const sd of [-1, 1]) {
      const sh = new THREE.Shape(PROF.map(([z, y]) => new THREE.Vector2(z, y * 0.94)));
      const c = new THREE.ShapeGeometry(sh, 1); c.rotateY(-Math.PI / 2); c.translate(sd * 0.255, 0, 0);
      kit.add('nappa', c, binnacle, 0.1);
    }
    for (const off of [-0.003, 0.003]) {
      const path = cx.map((x) => v3(x, 0.1145 + off * 0.45, 0.0535 + off * 0.89));
      kit.add('stitch', stitchRow(path, path.map(() => v3(0, -0.45, -0.89)), path.map(() => v3(0, 0.89, -0.45))), binnacle);
    }
  }
  // the needle (it moves): a tapered blade, lit, on its own mesh in the binnacle's frame (not on the Vela)
  const needleMat = new THREE.MeshStandardMaterial({ color: 0x220800, emissive: 0xff4a12, emissiveIntensity: 2.2, roughness: 0.4 });
  const needleShape = new THREE.Shape([new THREE.Vector2(-0.0023, -0.016), new THREE.Vector2(0.0023, -0.016), new THREE.Vector2(0.0009, 0.064), new THREE.Vector2(-0.0009, 0.064)]);
  const needle = new THREE.Mesh(new THREE.ShapeGeometry(needleShape), needleMat);
  const needlePivot = new THREE.Group(); needlePivot.applyMatrix4(clM); needlePivot.add(needle); needle.position.z = 0.0025;
  if (T.binnacle === 'tach') group.add(needlePivot);
  let rpm = 3150, rpmShown = rpm, flutter = 0;
  const setNeedle = (r: number) => { needle.rotation.z = G.tachAngle(r) - Math.PI / 2; };
  setNeedle(rpm);
  // the Rossinis' live cluster parts on the tach (car-dash.ts rossiniDash): the digital window, gear and speed, laid
  // over the printed one (wider and deeper, in the gap under the scale: 0.6 R x 0.52 R of the face's 69 mm radius), and
  // the redline band's glow, an additive arc over the printed band from 8,500 to 10,000 r/min, lit while the wheel's
  // red shift lights are (update below: only its opacity changes)
  const rossini = T.binnacle === 'tach' ? DS.rossiniDash(T.disp, q) : null;
  let tachRed: THREE.MeshBasicMaterial | null = null;
  if (rossini) {
    const R = 0.48 * 0.144;
    const winM = once('m.tachWin' + T.disp + q, () => new THREE.MeshStandardMaterial({ color: 0x000000, map: rossini.window.tex, emissive: 0xffffff, emissiveMap: rossini.window.tex, emissiveIntensity: 0.95, roughness: 0.3, alphaTest: 0.5 }));
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.6 * R, 0.6 * R * (224 / 256)), winM);
    win.geometry.translate(0, -0.52 * R, -0.0034); win.geometry.applyMatrix4(clM); win.name = 'tach-window';
    group.add(win);
    const redM = once('m.tachRed', () => new THREE.MeshBasicMaterial({ color: 0xff2a1e, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    const a0 = G.tachAngle(G.TACH.max), a1 = G.tachAngle(G.TACH.red);
    // always drawn, lit by its opacity alone (0 when dark): a mesh first shown mid-drive would compile its shader
    // then, a hitch the first time the revs reach the redline
    const glow = new THREE.Mesh(new THREE.RingGeometry(0.765 * R, 0.83 * R, high ? 32 : 16, 1, a0, a1 - a0), redM);
    glow.geometry.translate(0, 0, -0.0033); glow.geometry.applyMatrix4(clM); glow.name = 'tach-redline';
    redM.opacity = 0; tachRed = redM;
    group.add(glow);
  }

  // ---------------------------------------------------------------- the steering wheel (spec.ts rim)
  const wheelMount = new THREE.Group(); wheelMount.name = 'steering-wheel';
  wheelMount.position.copy(wheelAt); wheelMount.rotation.x = WHEEL_TILT;
  group.add(wheelMount);
  const wheelM = mat(wheelAt.x, wheelAt.y, wheelAt.z, WHEEL_TILT);
  let dials: WheelDials | null = null;
  const crest = id === 'oc-hyper' && o.edition !== 'standard';
  const emblem = crest ? buildEmblem(o.serial !== undefined ? o.serial : founderSerial(), q) : undefined;
  if (emblem) wheelMount.add(emblem.group);
  // (the Scarlatta: its own wheel, scarlatta-wheel.ts: no rotary widgets, so no dials and no shift lights; dials and
  // leds stay null, as on the default sport wheel)
  if (scar) addScarlattaWheel(wk, { high });
  else {
    const segs = high ? 22 : 12;
    // each car's wheel, by its tier (Theme wheelTier). 'luxury' (the OC Hypercar; the Scarlatta M1 when built): the
    // premium sport wheel (wheel-sport.ts), a flat bottom, 2x2 twill carbon top and bottom, black Alcantara grips with
    // double contrast stitching and a 12 o'clock Alcantara stripe in the car's trim colour (Hypercar ice blue), slim
    // gloss-black spokes with brushed edges and a thumb pad each, twin lower legs each carrying a rotary dial round a
    // live display and a toggle, shift lights across the top that light with the revs, brushed paddles, the premium
    // centre. 'sport' (the GT and the Corsa, 2026-11-16): the default sport wheel, a fully round rim (wheel-sport roundRimAt) in
    // smooth Nappa top and bottom, grips in the car's trim (the GT perforated Nappa, the Corsa Alcantara) with double
    // stitching in its thread and the 12 o'clock stripe in its colour (GT cognac, Corsa yellow), three solid brushed
    // graphite spokes (wheel-sport addDefaultSpokes) with the thumb pads, brushed paddles, a Nappa hub with the simpler
    // centre; no dials, knurled rings, shift lights, premium cover or carbon. 'own': Brio: all Nappa (perforated
    // grips) with aluminium spokes, its start button and mode dial, and the thumb pads; Vela: smooth Nappa on a round
    // hub with two slim brushed spokes, the V badge and the thumb pads.
    const ws = T.wheel, lux = T.wheelTier === 'luxury', sport = T.wheelTier !== 'own';
    const at = lux ? (hyper ? hyperRimAt : sportRimAt) : sport ? roundRimAt : rimAt;   // the default sport wheel: a round rim (owner, 2026-11-16)
    // grow: how far the zone stands proud of the rim (a factor on its section), or per point along it (0..1)
    const zone = (a0: number, a1: number, key: string, n: number, grow: number | ((t: number) => number) = 1) => {
      const f = rimFrames(a0, a1, n, at), gr = typeof grow === 'number' ? () => grow : (i: number) => grow(i / (n - 1));
      wk.add(key, sweepGeo(f.path, f.N, f.B, (i) => rimA(f.as[i]) * gr(i), (i) => rimB(f.as[i]) * gr(i), segs, { around: 0.13, flip: true }));
      return f;
    };
    // (the hypercar's rim: carbon across the top and the bottom again, black leather grips with ice stitching, after the
    // owner's wheel reference of 2026-11-23, owner-ref-2026-11-23/wheel.png, which replaces interior.png's suede rim)
    const rimTop = lux ? 'carbon' : 'wheelNappa';
    const gripK = lux ? 'alcW' : sport ? (ws === 'gt' ? 'nappaPerf' : 'alcW') : ws === 'vela' ? 'wheelNappa' : 'nappaPerf';
    const spokeK = 'alu';
    // The grips run from 46 degrees below to 52 above each side, so a hand at spec GRIP (32 and 148 degrees, about
    // +-16 degrees of rim under the palm and fingers) sits wholly on leather or Alcantara: no seam, ring or step
    // under the fingers. Carbon only across the top (the shift lights) and the bottom (the sport wheel's flat).
    const G0 = 0.91, G1 = Math.PI - G0, B0 = Math.PI + 0.8, B1 = Math.PI * 2 - 0.8;
    zone(G0, G1, rimTop, high ? 56 : 30);
    zone(B0, B1, hyper ? 'carbonLow' : rimTop, high ? 52 : 28);   // (the hypercar's flat bottom: its own satin-coated carbon, Sunday pass A)
    const grips = [zone(B1 - Math.PI * 2, G0, gripK, high ? 64 : 34), zone(G1, B0, gripK, high ? 64 : 34)];
    // (cars pass 1, the owner's wheel-ref-1, 2026-12-01: "it should be carbon fiber at the bottom": the hypercar's carbon
    // ends in a polished silver cap, 9 mm of the carbon's end 5 % proud of it, where the carbon meets each grip; all four
    // are on the carbon's side of the join, clear of the hands, which hold at most 48 and from 132 degrees)
    // (Sunday pass A, the owner's wheel render of 2026-12-03: the caps gloss white and a little wider, 12.5 mm (still on
    // the carbon's side, 52 to 56 and 124 to 128 degrees above, clear of the hands))
    // (the owner, 2026-12-06 ~9:40 PM PT, on the seat view turned left: "fix the white lline at the bottom left": the
    // two bottom caps were round rings on the flat bottom's D-shaped section, so their white stood out of it as a
    // jagged sliver at each end, brightest turning left. The bottom's carbon now meets the grips with no cap; the two
    // top caps, on the round section, stay. control/gfx/wheel-carbon-2026-12-06/)
    if (hyper) for (const [a0, a1] of [[G0, G0 + 0.07], [G1 - 0.07, G1]]) zone(a0, a1, 'rimCap', 8, (t) => 1.05 - 0.012 * Math.abs(2 * t - 1));
    // the perforation stops short of the edges: a plain Nappa band where each grip meets the top and bottom (1.5 %
    // proud of the grip it lies on, about 0.3 mm: at the same size its 8 segments and the grip's 34 crossed each other
    // along the band, a depth fight the seat's ray probe found in the GT and the Brio)
    if (gripK === 'nappaPerf') for (const [a0, a1] of [[G0 - 0.09, G0], [B1 - Math.PI * 2, B1 - Math.PI * 2 + 0.09], [G1, G1 + 0.09], [B0 - 0.09, B0]]) zone(a0 - 0.002, a1 + 0.002, 'wheelNappa', 8, 1.015);
    // the centre marker: a 25 mm Alcantara band at the top in the trim colour, a hair proud, its edges rolled down
    // toward the rim over 3 mm (a sleeve of trim, not a painted band)
    // (the hypercar's 32 mm, the owner's wheel render of 2026-12-03)
    if (sport) zone(Math.PI / 2 - (hyper ? 0.09 : 0.07), Math.PI / 2 + (hyper ? 0.09 : 0.07), 'stripeW', 12, (t) => { const e = Math.min(1, Math.min(t, 1 - t) / 0.13); return 1.006 + 0.022 * e * (2 - e); });
    // double stitching on the inside of each grip, toward the driver
    for (const f of grips) for (const th of [Math.PI * 0.69, Math.PI * 0.81]) {
      const path: V3[] = [], across: V3[] = [], lift: V3[] = [];
      f.path.forEach((p, i) => {
        const a = rimA(f.as[i]), b = rimB(f.as[i]), N = f.N[i], B = f.B[i];
        const pos = p.clone().addScaledVector(N, Math.cos(th) * a).addScaledVector(B, Math.sin(th) * b);
        const nrm = N.clone().multiplyScalar(Math.cos(th) / a).addScaledVector(B, Math.sin(th) / b).normalize();
        const tang = rimAt(f.as[i] + 0.002).sub(rimAt(f.as[i] - 0.002)).normalize();
        path.push(pos); lift.push(nrm); across.push(tang.clone().cross(nrm).normalize());
      });
      wk.add('stitch', stitchRow(path, across, lift, 0.0016));
    }
    // (no brushed rings at the joins: the hands cover the upper ones in the seat view and the lower ones never read;
    // the material change is the join)
    // shift lights across the top, on the driver's face of the rim: four green, three amber, three red, left to right
    if (lux) for (let i = 0; i < 10; i++) {
      const a = 2.0 - (i / 9) * 0.88, p = hyper ? at(a) : rimAt(a);
      const led = new RoundedBoxGeometry(0.0085, 0.0042, 0.003, 1, 0.001);
      led.rotateZ(hyper ? Math.atan2(at(a + 0.002).y - at(a - 0.002).y, at(a + 0.002).x - at(a - 0.002).x) - Math.PI : a - Math.PI / 2); led.translate(p.x - Math.cos(a) * 0.004, p.y - Math.sin(a) * 0.004, rimB(a) + 0.0006);
      wk.add(i < 4 ? 'led' : i < 7 ? 'ledA' : 'ledR', led, null, 0.02);
    }
    // the hypercar's lit tab at the bottom of the rim, in a gloss bezel on the carbon's face (owner's wheel.png)
    if (hyper && mats.amb) {
      const a = -Math.PI / 2, p = at(a), z = rimB(a);
      const bz = new RoundedBoxGeometry(0.046, 0.011, 0.004, 2, 0.0018); bz.translate(0, p.y + 0.003, z - 0.0012); wk.add('gloss', bz, null, 0.02);
      const tab = new RoundedBoxGeometry(0.038, 0.0055, 0.002, 1, 0.0009); tab.translate(0, p.y + 0.003, z + 0.0008); wk.add('amb', tab, null, 0.02);
    }
    // hub: the luxury wheel's slim sculpted hub (wheel-sport addSportHub) with its premium centre (addSportCentre: a
    // pillowed cover in the trim, a machined bezel, stitching, a carbon chevron, the badge in a raised machined cup with
    // a ring in the car's accent), the others' Nappa airbag cover with a simpler centre (addSimpleCentre; the default
    // sport wheel's a slimmer cover than the Brio's, with its brushed bars). The badge: R, V or the OC mark
    // (the hypercar's since Sunday pass A: a plain gloss cushion with the small horn mark, no emblem, wheel-sport 'plain')
    // (the paid Founder Edition's, 2026-12-21: the same cushion with its 1-of-1 crest on it, founder-emblem.ts, and the horn
    // mark smaller and lower to make room; the earned standard car's cushion stays plain)
    if (lux) { addSportHub(wk, { high, plain: hyper }); addSportCentre(wk, { high, emblem: hyper ? 'plain' : undefined, crest }); }
    else if (sport) {
      const hub = extrude(roundRect(0.154, 0.104, 0.034, 0, -0.004), 0.034, 0.012); hub.translate(0, 0, -0.036);
      wk.add('wheelNappa', hub);
      const seam = new THREE.TorusGeometry(1, 0.012, 4, high ? 64 : 32); seam.scale(0.058, 0.039, 1); seam.translate(0, -0.004, -0.001);
      wk.add('gloss', seam, null, 0.05);
      addSimpleCentre(wk, { high, kind: 'brio' });
    } else {
      const hub = ws === 'vela' ? extrude(roundRect(0.13, 0.13, 0.065, 0, -0.004), 0.034, 0.012) : extrude(roundRect(0.154, 0.104, 0.034, 0, -0.004), 0.034, 0.012);
      hub.translate(0, 0, -0.036);
      wk.add('wheelNappa', hub);
      const seam = new THREE.TorusGeometry(1, 0.012, 4, 64); if (ws === 'vela') seam.scale(0.05, 0.05, 1); else seam.scale(0.058, 0.039, 1); seam.translate(0, -0.004, -0.001);
      wk.add('gloss', seam, null, 0.05);
      addSimpleCentre(wk, { high, kind: ws === 'vela' ? 'vela' : 'brio' });
    }
    if (lux) {
      // the luxury wheel's spokes, legs, widget sets and chin, its thumb pads, and its two live displays
      addSportSpokes(wk, { high, lower: hyper ? 'carbon' : undefined, upper: hyper ? 'silver' : undefined });
      addThumbPads(wk, 0.113, -0.006, -0.0012);
      // (the cockpit repair, 2026-11-23: the hypercar's thumb pads each with a knurled roller wheel outboard, in a gloss
      // slot, as the reference's button pads; no new material: the dials' knurl and the gloss)
      if (hyper) for (const sd of [-1, 1]) {
        const slot = new RoundedBoxGeometry(0.017, 0.02, 0.005, 2, 0.002); slot.translate(sd * 0.1505, -0.006, -0.0035); wk.add('gloss', slot, null, 0.05);
        const roll = new THREE.CylinderGeometry(0.0062, 0.0062, 0.011, high ? 24 : 12); roll.rotateZ(Math.PI / 2); roll.translate(sd * 0.1505, -0.006, -0.0012); wk.add('swKnurl', roll, null, 0.05);
      }
      dials = wheelDials(hyper ? 'hyper' : 'std', hyper ? 0x5eb8ff : T.accent, q);
      mats.swDialL = dials.left; mats.swDialR = dials.right;
    } else if (sport) {
      // the default sport wheel's three solid spokes and the thumb pads on the side ones (no dials: setInstruments and
      // update leave the wheel alone, dials and leds stay null)
      addDefaultSpokes(wk, { high });
      addThumbPads(wk, 0.113, -0.006, -0.0012);
    } else {
      // the Brio's three and the Vela's two: the car's own spokes, each with a thumb pad
      for (const sd of [-1, 1]) {
        const sp = ws === 'vela' ? new RoundedBoxGeometry(0.11, 0.03, 0.016, 3, 0.007) : new RoundedBoxGeometry(0.082, 0.052, 0.02, 3, 0.008);
        sp.translate(sd * (ws === 'vela' ? 0.12 : 0.13), -0.006, -0.012); wk.add(spokeK, sp);
        // the Brio's brushed inlay along its spoke's foot (the Vela's slim spoke has none: at its height the bar hung
        // 9 mm below the spoke, in the air)
        if (ws !== 'vela') { const inlay = new THREE.BoxGeometry(0.07, 0.003, 0.002); inlay.translate(sd * 0.13, -0.03, -0.0015); wk.add('alu', inlay, null, 0.02); }
      }
      addThumbPads(wk, ws === 'vela' ? 0.12 : 0.128, -0.006, ws === 'vela' ? -0.0038 : -0.0012);
    }
    if (ws === 'brio') {
    const bot = new RoundedBoxGeometry(0.058, 0.07, 0.02, 3, 0.008); bot.translate(0, -0.102, -0.012); wk.add(spokeK, bot);
    const binl = new THREE.BoxGeometry(0.003, 0.05, 0.002); binl.translate(0, -0.104, -0.0015); wk.add('alu', binl, null, 0.02);
    // (the cockpit interiors pass, 2026-12-07; the owner's call on the car pass's note: the design kept, a little detail.
    // From the seat the spoke was a flat pale square. Now a dark anodised inset panel sunk in its face under a slim
    // gloss frame, the brushed line down its middle as before, and two small polished fixings at its foot: the brushed
    // block reads as a machined spoke with a pocket in it. The wheel's own materials: no new draw call)
    // (phone quality: two plain boxes, 24 triangles, and no fixings, so Retro Low's count stays level)
    const bfr = high ? new RoundedBoxGeometry(0.044, 0.056, 0.0016, 2, 0.0008) : new THREE.BoxGeometry(0.044, 0.056, 0.0016); bfr.translate(0, -0.102, -0.0022); wk.add('gloss', bfr, null, 0.05);
    const bin = high ? new RoundedBoxGeometry(0.039, 0.051, 0.0016, 2, 0.0008) : new THREE.BoxGeometry(0.039, 0.051, 0.0016); bin.translate(0, -0.102, -0.0018); wk.add('anod', bin, null, 0.05);
    for (const sx of high ? [-1, 1] : []) { const fx = new THREE.CylinderGeometry(0.0022, 0.0022, 0.0016, 12); fx.rotateX(Math.PI / 2); fx.translate(sx * 0.013, -0.122, -0.0008); wk.add('chrome', fx, null, 0.02); }
    // engine start (lower left) and the drive-mode dial (lower right)
    const st = new THREE.CylinderGeometry(0.0135, 0.0142, 0.008, 32); st.rotateX(Math.PI / 2); st.translate(-0.06, -0.05, 0.002); wk.add('red', st);
    const stf = new THREE.CircleGeometry(0.0128, 32); stf.translate(-0.06, -0.05, 0.0062); wk.add('start', stf);
    const sring = new THREE.TorusGeometry(0.0145, 0.0014, 6, 40); sring.translate(-0.06, -0.05, 0.003); wk.add('chrome', sring, null, 0.02);
    const dial = latheGeo([[0.0, 0.009], [0.012, 0.009], [0.0165, 0.007], [0.0175, 0.0], [0.0175, -0.004]], 40, 'z', { flip: true, vScale: 0.03 });
    dial.translate(0.06, -0.05, 0.0); wk.add('anod', dial);
    const ptr = new THREE.BoxGeometry(0.003, 0.012, 0.0015); ptr.translate(0, 0.006, 0.0098); ptr.rotateZ(0.6); ptr.translate(0.06, -0.05, 0); wk.add('red', ptr, null, 0.02);
    const scale = new THREE.RingGeometry(0.019, 0.032, 40, 1); scale.translate(0.06, -0.05, -0.0005);
    const suv = scale.attributes.uv as THREE.BufferAttribute, sp2 = scale.attributes.position;
    for (let i = 0; i < suv.count; i++) suv.setXY(i, (sp2.getX(i) - 0.06) / 0.07 + 0.5, (sp2.getY(i) + 0.05) / 0.07 + 0.5);
    wk.add('dial', scale);
    }
  }
  // the column, its shroud and the paddles: fixed to the car, not the wheel
  {
    const col = new THREE.CylinderGeometry(0.03, 0.042, 0.26, 24); col.rotateX(Math.PI / 2); col.translate(0, -0.005, -0.17); kit.add('plastic', col, wheelM, 0.05);
    const shroud = new RoundedBoxGeometry(0.13, 0.09, 0.17, 3, 0.022); shroud.translate(0, -0.008, -0.13); kit.add('nappa', shroud, wheelM);
    // (the Scarlatta's paddles are its own: scarlatta-wheel.ts)
    if (scar) addScarlattaPaddles(kit, wheelM, { high });
    for (const sd of scar ? [] : [-1, 1]) {
      // Mirror the stock blade's profile before extrusion so both pull faces point
      // toward the driver. The luxury blade keeps its own bevel and separate tip.
      const s = new THREE.Shape(), side = hyper ? 1 : sd;
      s.moveTo(0, -0.024); s.lineTo(side * 0.098, -0.034);
      s.quadraticCurveTo(side * 0.142, -0.02, side * 0.138, 0.012);
      s.quadraticCurveTo(side * 0.13, 0.05, side * 0.09, 0.046);
      s.lineTo(0, 0.026); s.closePath();
      const p = extrude(s, 0.006, hyper ? 0.0018 : 0, 16);
      if (!hyper) {
        // Recess the back perimeter by about 3 mm. The exposed top edge was
        // thinner than one pixel and caught the sun in isolated white dots.
        const v = p.attributes.position;
        for (let i = 0; i < v.count; i++) if (v.getZ(i) < 0.003) {
          v.setXY(i, 0.96 * v.getX(i) + sd * 0.0028, 0.92 * v.getY(i) + 0.0004);
        }
        p.computeVertexNormals();
      }
      // (the hypercar's a lighter silver and 38 % slimmer, as the owner's interior reference's: the full blades covered
      // the cluster's lower corners through the rim)
      // (the cockpit repair, 2026-11-23: the hypercar's set further out and swung up toward half past two and half past nine, so the brushed
      // blades show inside the rim beside the cluster as the reference's, not hidden behind the spokes)
      const PK = hyper ? 0.86 : 1, PY = hyper ? 0.02 : 0.028, PH = hyper ? 0.52 : 1, PX = hyper ? 0.075 : 0.045;
      p.applyMatrix4(new THREE.Matrix4().makeScale(hyper ? sd * PK : PK, PK * PH, 1));
      p.translate(sd * PX, PY, -0.052);
      const bu = p.attributes.uv as THREE.BufferAttribute, bp = p.attributes.position; for (let i = 0; i < bu.count; i++) bu.setXY(i, bp.getX(i) / 0.12, bp.getY(i) / 0.12);
      const pm = wheelM.clone().multiply(mat(0, 0, 0, 0, 0, sd * (hyper ? 0.36 : 0.1)));
      // the sport wheel's: the whole blade brushed metal in a mid tone with a calm reflection (a bright, fully
      // reflective blade was the brightest thing inside the rim, seen through the wheel), and a brighter brushed pull
      // face at its outer end, toward the driver; the others' stay dark anodised
      // (the default sport wheel's: the same brushed blade, without the bright pull face)
      const sportP = T.wheelTier !== 'own';
      kit.add(sportP ? 'paddleW' : 'anod', p, pm);
      if (T.wheelTier === 'luxury') { const tip = paddleTip(sd); tip.applyMatrix4(new THREE.Matrix4().makeScale(PK, PK * PH, 1)); tip.translate(sd * PX, PY, -0.052); kit.add('alu', tip, pm, 0.02); }
    }
  }

  // ---------------------------------------------------------------- A-pillars, header, headliner, rails
  const sgInner = (u: number, v: number, sd: 1 | -1, d = 0.006) => { const p = sgPoint(u, v, sd); p.x -= sd * d; return p; };
  for (const sd of [-1, 1] as const) {
    const rows: V3[][] = [];
    for (const t of range(0, 1.02, 16)) {
      const pw = wsPoint(sd, Math.min(1, t), -0.006), ps = sgInner(0, Math.min(1, t), sd, 0.008);
      const mid = pw.clone().lerp(ps, 0.5), D = CENTRE.clone().sub(mid).normalize();
      const r: V3[] = [];
      for (const u of range(-0.12, 1.12, 10)) {
        const b = Math.sin(Math.PI * clamp(u, 0, 1));
        r.push(pw.clone().lerp(ps, clamp(u, 0, 1)).addScaledVector(D, 0.008 + 0.03 * b + (u < 0 || u > 1 ? -0.004 : 0)).addScaledVector(pw.clone().sub(ps).normalize(), u < 0 ? -u * 0.08 : u > 1 ? -(u - 1) * 0.08 : 0));
      }
      rows.push(r);
    }
    kit.add('head', gridGeo(rows, { flip: sd > 0 }));
  }
  // header beam along the top of the glass, and the headliner back to the bulkhead
  {
    // the header: a slim padded lip that wraps the glass's top edge into the headliner (kept tight to the roof so
    // the driver's view up the road stays open: its lower edge sits ~18 degrees above the eye line)
    {
      const hs = range(-1.04, 1.04, high ? 40 : 20), rows: V3[][] = [];
      for (const s of hs) {
        const sc = clamp(s, -1, 1), p0 = wsPoint(sc, 0.955, -0.007), p1 = wsPoint(sc, 0.985, -0.016), p2 = wsPoint(sc, 1, -0.02);
        const [hx, hz0] = wsXZ(sc, 1), hz = hz0 + 0.03, ph = v3(hx * 0.99, body.top(hz, Math.abs(hx)) - 0.024, hz);
        const out = (s - sc) * 0.6;
        rows.push([p0, p1, p2, ph].map((p) => p.clone().add(v3(Math.sign(s) * Math.abs(out) * 0.4, -Math.abs(out) * 0.1, Math.abs(out) * 0.4))));
      }
      kit.add('head', gridGeo(rows, { flip: true }));
    }
    const zBack = 0.565, NZ = high ? 16 : 8, NX = high ? 24 : 12;
    const edgeX = (z: number) => {
      if (z <= SG.ft[0]) return Math.abs(sgPoint(0, 1, 1).x);
      if (z >= SG.rt[0]) return body.flankX(z, SG.rt[1] - (z - SG.rt[0]) * 0.25) - 0.01;
      return Math.abs(sgPoint((z - SG.ft[0]) / (SG.rt[0] - SG.ft[0]), 1, 1).x);
    };
    const rows: V3[][] = [];
    for (let i = 0; i <= NZ; i++) {
      const w = i / NZ, r: V3[] = [];
      for (let j = 0; j <= NX; j++) {
        const s = -1 + 2 * (j / NX), z0 = wsXZ(clamp(s, -1, 1), 1)[1] + 0.025, z = lerp(z0, zBack, w), x = s * (edgeX(z) - 0.012);
        r.push(v3(x, body.top(z, Math.abs(x)) - 0.024 - 0.004 * Math.sin(Math.PI * w), z));
      }
      rows.push(r);
    }
    // the Vela's glass roof: the headliner stops round it, the glass (tinted, seen from below) fills the gap
    const RF = P.roofGlass;
    const inRoof = (p: V3) => !!RF && Math.abs(p.x) < RF.x * 0.93 && p.z > RF.z0 + 0.035 && p.z < RF.z1 - 0.035;
    const hl = gridGeo(rows, { flip: true });
    if (RF) {
      const [lining, hole] = splitGrid(hl, NZ + 1, NX + 1, (i, j) => inRoof(rows[i][j].clone().add(rows[i + 1][j + 1]).multiplyScalar(0.5)));
      kit.add('head', lining);
      const gl = hole.clone(); const gp = gl.attributes.position;
      // (the Vela's glass sits 12 mm up in its opening; the hypercar's stays level with the lining, because from its
      // lowered seat the step showed as a strip of open sky between the header's lining and the glass)
      if (!hyper) for (let k = 0; k < gp.count; k++) gp.setY(k, gp.getY(k) + 0.012);
      kit.add('roofGlass', gl);
    } else kit.add('head', hl);
    // sun visors folded up against the headliner, hinged outboard, clipped inboard (not in the hypercar's narrow
    // canopy: its header sits just over the driver's eye line)
    if (!hyper) for (const sd of [-1, 1] as const) {
      const xc = sd * 0.4, z0 = wsXZ(sd * 0.5, 1)[1] + 0.04, z1 = z0 + 0.175;
      const y0 = body.top(z0, Math.abs(xc)) - 0.024 - 0.013, y1 = body.top(z1, Math.abs(xc)) - 0.024 - 0.013;
      const Z = v3(0, y1 - y0, z1 - z0).normalize(), X = v3(1, 0, 0), Y = Z.clone().cross(X).normalize();
      const m = new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(v3(xc, (y0 + y1) / 2, (z0 + z1) / 2));
      kit.add('head', new RoundedBoxGeometry(0.4, 0.02, 0.172, 3, 0.0095), m);
      // a stitched welt round the edge, and the hinge rod and clip (satin black)
      const edge: V3[] = [];
      for (let k = 0; k <= 40; k++) { const a = (k / 40) * Math.PI * 2, c = Math.cos(a), s2 = Math.sin(a); edge.push(v3(Math.sign(c) * Math.pow(Math.abs(c), 0.25) * 0.192, -0.0102, Math.sign(s2) * Math.pow(Math.abs(s2), 0.25) * 0.078).applyMatrix4(m)); }
      const nY = Y.clone().negate(), acr = edge.map((_, k) => edge[Math.min(40, k + 1)].clone().sub(edge[Math.max(0, k - 1)]).normalize().cross(nY).normalize());
      kit.add('stitchDark', stitchRow(edge, acr, edge.map(() => nY), 0.0014));
      const rod = new THREE.CylinderGeometry(0.0055, 0.0055, 0.06, 10); rod.rotateZ(Math.PI / 2); rod.translate(sd * 0.215, 0.006, -0.06); kit.add('plastic', rod, m, 0.05);
      const clip = new RoundedBoxGeometry(0.03, 0.014, 0.02, 2, 0.005); clip.translate(-sd * 0.215, 0.006, -0.05); kit.add('plastic', clip, m, 0.05);
    }
    for (const sd of [-1, 1] as const) {
      const rail = range(0, 1, 18).map((u) => { const p = sgInner(u, 1, sd, 0.016); p.y -= 0.012; return p; });
      rail.push(v3(sd * (edgeX(zBack) - 0.018), body.top(zBack, edgeX(zBack)) - 0.05, zBack));
      kit.add('head', tubeGeo(rail, () => 0.017, high ? 10 : 6));
    }
    // the hypercar's roof rail, roof console and rear-view mirror (the polish round, 2026-11-24, the owner: "no roof rail
    // or mirror", the open-top look; his interior.png has a dark roof with a slim lit console and a frameless mirror under
    // it). Its canopy's glass runs on over the driver's head, so from the seat the sky filled the frame's top. A padded
    // rail crosses under the glass 9 cm ahead of the eye (from the iPhone's portrait seat it shows across the frame's top,
    // about 20-23 degrees up, in the sky, clear of the road), the roof behind it lined; a slim console runs back from it
    // down the middle with two ice lines, and the frameless mirror hangs from its front on a short stem, at the car's
    // middle: from the seat that is about 70 degrees right of the eye, out of the windscreen's sight line (and of the
    // portrait frame). No live reflection (the environment's, dimmed, as the other cars' without one): it costs no
    // extra scene render
    if (hyper) {
      // (pressed close under the glass, 1.3 cm: the canopy is only 5-7 cm over the driver's eye there, and a rail and
      // lining hung 2.4 cm under it, as the headliner is, crossed the view a few degrees over the horizon)
      const zr = -0.195, ry = (z: number, x: number) => body.top(z, Math.abs(x)) - 0.011;
      // (the padded rail across the glass and the lined roof behind it were removed at the owner's call, 2026-11-24: from
      // the iPhone's portrait seat they showed as a black band over the top of the frame; he keeps the open sky. The
      // mirror stays: to the right, out of the portrait frame)
      // (the roof console went with the rail, the owner's call: 5-7 cm over the eye it covered the frame's top too)
      // the frameless mirror: a slim gloss-black back with a polished edge, its glass facing the driver, on a stem
      const mb = v3(0, ry(zr + 0.04, 0) - 0.055, zr + 0.03), nrmM = eye.clone().sub(mb).normalize().add(v3(0, 0, 1)).normalize();
      const look = new THREE.Object3D(); look.position.copy(mb); look.lookAt(mb.clone().add(nrmM)); look.updateMatrix();
      const back = extrude(roundRect(0.22, 0.058, 0.026), 0.012, 0.003, 8); back.translate(0, 0, -0.013); back.applyMatrix4(look.matrix); kit.add('gloss', back, null, 0.05);
      const gl = new THREE.ShapeGeometry(roundRect(0.214, 0.052, 0.023), 6); gl.translate(0, 0, 0.0005); gl.applyMatrix4(look.matrix); kit.add('mirrorDim', gl, null, 0.2);
      const stem = new THREE.CylinderGeometry(0.006, 0.007, 1, 10); // (2026-12-28: from behind it: it came down in front of the glass, over the middle of the picture)
      const hang = mb.clone().addScaledVector(nrmM, -0.018); stem.applyMatrix4(between(v3(hang.x, ry(hang.z, hang.x) - 0.004, hang.z), hang)); kit.add('gloss', stem, null, 0.02);
    }
  }
  // ---------------------------------------------------------------- side glass (inside) with frit
  // (the frit is the grid's first column, last column and next-to-top row; the hypercar's long, raked front edge
  // made a first column 6 cm wide at its foot, which from the seat doubled the A-pillar's width in a black band beside
  // its trim: its grid has twice the columns, so the frit is the others' width)
  for (const sd of [-1, 1] as const) {
    const nu = (high ? 22 : 12) * (hyper ? 2 : 1), nv = high ? 9 : 5, rows: V3[][] = [];
    for (let i = 0; i <= nv; i++) { const r: V3[] = []; for (let j = 0; j <= nu; j++) r.push(sgInner(j / nu, i / nv, sd)); rows.push(r); }
    const [clear, frit] = splitGrid(gridGeo(rows, { flip: sd > 0 }), nv + 1, nu + 1, (i, j) => i === nv - 1 || j === 0 || j === nu - 1);
    dk.warp = kit.warp; (sd < 0 ? dk : kit).add('sideGlass', clear); (sd < 0 ? dk : kit).add('frit', frit); dk.warp = null;
  }

  // ---------------------------------------------------------------- doors
  const sill = (z: number) => lerp(SG.fb[1], SG.rb[1], clamp((z - SG.fb[0]) / (SG.rb[0] - SG.fb[0]), 0, 1)) - 0.004;
  // the cabin's side wall: the door cards' face at 0.866 m; in the hypercar's narrow canopy, 15 mm inside its flank
  // just under the glass (0.39 to 0.49 m), so nothing of the tub stands out over the sidepods
  // (cached by z: the door's warp asks it for every vertex, and the loft's rows share their z)
  const wallC = new Map<number, number>();
  const wallX = (z: number) => {
    if (!hyper) return 0.866;
    let w = wallC.get(z); if (w === undefined) { w = body.flankX(z, sill(z) - 0.02) - 0.015; wallC.set(z, w); }
    return w;
  };
  for (const sd of [-1, 1] as const) {
    const K = sd < 0 ? dk : kit;
    if (sd < 0) dk.warp = kit.warp;
    // (the hypercar's in finer steps: its canopy's foot turns in sharply by the windscreen, and the door's front rows,
    // 10 cm apart, cut across the skin there; the build's last step keeps the finer rows inside it)
    const zs = range(-0.94, 0.5, hyper ? 72 : high ? 26 : 14);
    // (the hypercar: every door part below is moved in to its wall, and its heights scaled so the insert's top meets
    // the glass; the sill cap is built in place)
    const kw = K.warp;
    if (hyper) K.warp = (p) => { p.x = Math.sign(p.x) * (Math.abs(p.x) - 0.866 + wallX(p.z)); p.y = 0.2 + (p.y - 0.2) * (sill(p.z) - 0.012 - 0.2) / 0.61; return true; };
    // the armrest's bulge off the card along z. The hypercar's door is 0.22 m from its driver and its wheel's rim 5 cm
    // from the door: its armrest starts behind the rim and the hands and stands a third as proud (it ran 8 cm out of
    // the card beside them, through the rim and the left wrist, and drew over the left forearm whenever the wheel
    // turned left; owner, 2026-11-17, v23). The left forearm runs inside it (car-shape armRoom)
    const arm = hyper ? (z: number) => 0.35 * sstep(-0.34, -0.18, z) * (1 - sstep(0.22, 0.4, z)) : (z: number) => sstep(-0.62, -0.42, z) * (1 - sstep(0.22, 0.4, z));
    const X = (x: number) => sd * x;
    const flip = sd > 0;
    // lower panel up to the armrest, the armrest (cognac), the Alcantara insert, the sill cap to the glass
    const LOW = (a: number): [number, number][] => [[0.866, 0.2], [0.862, 0.36], [0.858, 0.5], [0.85 - 0.02 * a, 0.545], [0.85 - 0.055 * a, 0.585]], REST = (a: number): [number, number][] => [[0.85 - 0.055 * a, 0.585], [0.85 - 0.068 * a, 0.618], [0.85 - 0.06 * a, 0.646], [0.856 - 0.03 * a, 0.664], [0.858, 0.676]];
    K.add('doorLow', loftZ(zs, (z) => LOW(arm(z)).map(([x, y]) => [X(x), y]), flip));
    K.add('tan', loftZ(zs, (z) => REST(arm(z)).map(([x, y]) => [X(x), y]), flip));
    // (the hypercar's: a band of white leather, flowing back from the dash's white ends, over a carbon card, under a
    // dark Alcantara top: the owner's interior reference)
    // (the cockpit repair, 2026-11-23: the white is the door's upper panel, 10 cm tall and sculpted, 6 mm
    // proud at its crown; toward the dash it sweeps down over the card, standing just proud of it, as the reference's
    // white flows from the dash's end down into the door)
    const yL = (z: number) => 0.676 - 0.1 * (1 - sstep(-0.9, -0.42, z)), xW = (z: number) => 0.858 - 0.013 * (1 - sstep(-0.9, -0.42, z));
    if (hyper) {
      K.add('white', loftZ(zs, (z) => range(0, 1, 7).map((u) => [X(xW(z) * (1 - u) + 0.86 * u - 0.006 * Math.sin(Math.PI * u)), lerp(yL(z), 0.775, u)] as [number, number]), flip));
      K.add('alc', loftZ(zs, () => [[X(0.86), 0.775], [X(0.858), 0.81]], flip));
    }
    else K.add('alc', loftZ(zs, () => [[X(0.858), 0.676], [X(0.86), 0.74], [X(0.858), 0.81]], flip));
    if (!hyper) K.add('nappa', loftZ(zs, (z) => { const ys = sill(z), gx = body.canopyX(z, ys + 0.012) - 0.008; return [[X(0.858), 0.81], [X(0.856), ys - 0.05], [X(0.845), ys - 0.012], [X(Math.min(0.84, gx + 0.006)), ys + 0.002], [X(gx - 0.002), ys + 0.006]]; }, flip));
    // stitches along the armrest's top edge
    for (const off of [0, 0.004]) {
      const path = zs.filter((z) => arm(z) > 0.05).map((z) => { const a = arm(z); return v3(X(0.856 - 0.03 * a - 0.0015), 0.664 - off, z); });
      if (path.length > 2) K.add('stitchDark', stitchRow(path, path.map(() => v3(0, 1, 0)), path.map(() => v3(-sd, 0, 0))));
    }
    // the hypercar's ambient lines (after the owner's interior reference): one along the white panel's lower edge, and
    // one sweeping down the carbon card from its front top to its rear foot, under the armrest
    if (hyper && mats.amb) {
      // (2026-12-28: 1.5 mm proud of the lower panel and the armrest as well, wherever a line crosses them. On its way down to the dash the first one ran up to 4 mm deep inside the armrest, and only the offset that grew with
      // its slope still showed it, torn at its end; that same offset drew the dash's line through the driver's hand)
      const proud = (y: number, z: number, half: number) => { const P = [...LOW(arm(z)), ...REST(arm(z)).slice(1)], at = (h: number) => { let i = 0; while (i < P.length - 2 && h > P[i + 1][1]) i++; return lerp(P[i][0], P[i + 1][0], clamp((h - P[i][1]) / (P[i + 1][1] - P[i][1]), 0, 1)); }; return Math.min(at(y - half), at(y), at(y + half)) - 0.0015; };
      K.add('amb', ambLine(zs.map((z) => v3(X(Math.min(xW(z) - 0.0015, 0.856 - 0.03 * arm(z) - 0.002, proud(yL(z) - 0.004, z, 0.005))), yL(z) - 0.004, z)), v3(0, 1, 0), 0.01));
      const faceX = (y: number) => y < 0.36 ? lerp(0.866, 0.862, (y - 0.2) / 0.16) : lerp(0.862, 0.858, clamp((y - 0.36) / 0.14, 0, 1));
      const sw = range(-0.92, 0.3, 40).map((z) => { const t = (z + 0.92) / 1.22, y = 0.6 - 0.36 * (1 - (1 - t) ** 2); return v3(X(Math.min(faceX(y) - 0.0016, proud(y, z, 0.0036))), y, z); });
      K.add('amb', ambLine(sw, v3(0, 0.8, 0.6).normalize(), 0.009));
      // the window switches: a gloss pad on the card's face ahead of the armrest, four brushed rockers on it (nearly
      // flush, 6 mm proud at most: the left forearm passes over them to the rim)
      const pad = new RoundedBoxGeometry(0.006, 0.05, 0.085, 2, 0.0025); pad.translate(X(0.8525), 0.53, -0.43); K.add('gloss', pad, null, 0.05);
      // (2026-11-24: the pad floated on the bare black card: a white leather door-card panel behind it, the reference's
      // white flowing down the door, with an ice line along its foot)
      const back = new RoundedBoxGeometry(0.005, 0.13, 0.34, 3, 0.0024); back.translate(X(0.8558), 0.525, -0.4); K.add('white', back, null, 0.08);
      if (mats.amb) K.add('amb', ambLine(range(-0.565, -0.235, 12).map((z) => v3(X(0.8528), 0.459, z)), v3(0, 1, 0), 0.008));
      for (const [dz, dy] of [[-0.02, 0.011], [0.02, 0.011], [-0.02, -0.011], [0.02, -0.011]]) {
        const r = new RoundedBoxGeometry(0.006, 0.014, 0.026, 2, 0.002); r.translate(X(0.849), 0.53 + dy, -0.43 + dz); K.add('alu', r, null, 0.02);
      }
    }
    // a carbon strip under the sill, the pull strap, the release, a speaker
    if (!hyper) { const strip = new RoundedBoxGeometry(0.012, 0.022, 1.36, 2, 0.004); strip.translate(X(0.853), 0.8, -0.22); K.add('carbon', strip); }
    // the pull strap: a loop of cognac leather, flat in section, its ends in small aluminium clamps
    // (the hypercar's lies a third as proud: at 5 cm off its card it hung inside the rim beside the left hand)
    const pr = (x: number) => hyper ? 0.862 - (0.866 - x) * 0.35 : x;   // (4 mm further in since the cockpit repair: over the white panel's crown)
    const sp = [v3(X(pr(0.852)), 0.71, -0.66), v3(X(pr(0.83)), 0.707, -0.635), v3(X(pr(0.818)), 0.703, -0.58), v3(X(pr(0.82)), 0.699, -0.5), v3(X(pr(0.85)), 0.695, -0.45)];
    K.add('tan', tubeGeo(sp, () => 0.012, 8, { rb: () => 0.0028, up: v3(0, 1, 0) }));
    for (const e of [sp[0], sp[sp.length - 1]]) { const c = new RoundedBoxGeometry(0.014, 0.03, 0.022, 2, 0.004); c.translate(e.x - sd * 0.004, e.y, e.z); K.add('alu', c); }
    const rel = new RoundedBoxGeometry(0.012, 0.016, 0.06, 2, 0.004); rel.translate(X(0.85), 0.77, -0.72); K.add('alu', rel);
    const spk = latheGeo([[0.0, 0.0], [0.06, 0.0], [0.068, -0.004]], 32, 'z', { flip: true, vScale: 0.05 });
    spk.applyMatrix4(mat(X(0.858), 0.43, -0.7, 0, -sd * Math.PI / 2)); K.add('alu', spk);
    K.warp = kw;
    // the hypercar's sill cap: carbon, from the wall's top to the glass
    // (its front half 1.4 cm lower since the cockpit repair: by the A-pillar's foot the cap lay within a centimetre of the
    // shoulder's paint and the two fought through the side glass in torn shards; lower, it tucks under the shoulder)
    if (hyper) K.add('carbon', loftZ(zs, (z) => {
      const ys = sill(z) - 0.014 * (1 - sstep(-0.62, -0.4, z)), w = wallX(z), gx = body.flankX(z, ys + 0.012) - 0.008;
      return [[X(w - 0.002), ys - 0.014], [X(w + 0.002), ys - 0.009], [X(lerp(w, gx, 0.5)), ys - 0.003], [X(gx + 0.002), ys + 0.002], [X(gx - 0.002), ys + 0.006]];
    }, flip), null, 0.1);
  }

  // ---------------------------------------------------------------- bulkhead behind the seats, with its window
  {
    const z = 0.565, sh = new THREE.Shape();
    // (the other cars' bulkhead meets the door cards' face at 0.866 m as before; the hypercar's, 12 mm outside its wall)
    const xw = hyper ? wallX(z) + 0.012 : 0.866, pts: [number, number][] = [[xw, 0.2], [xw, sill(z) - 0.01]];
    for (const a of range(body.canopyX(z, sill(z)) - 0.01, 0, 14)) pts.push([a, body.top(z, a) - 0.035]);
    const all = [...pts, ...pts.slice(0, -1).reverse().map(([x, y]) => [-x, y] as [number, number])];
    sh.moveTo(all[0][0], all[0][1]); for (const p of all.slice(1)) sh.lineTo(p[0], p[1]); sh.closePath();
    // (the hypercar: a small slot under its low roof)
    const winY = hyper ? body.top(z, 0) - 0.15 : 1.065, win = hyper ? roundRect(0.4, 0.09, 0.03, 0, winY) : roundRect(0.86, 0.22, 0.05, 0, winY);
    sh.holes.push(win);
    const g = new THREE.ShapeGeometry(sh, 4); g.rotateY(Math.PI); g.translate(0, 0, z);
    kit.add('alc', g, null, 0.08);
    const glassW = new THREE.ShapeGeometry(win, 4); glassW.rotateY(Math.PI); glassW.translate(0, 0, z + 0.006); kit.add('sideGlass', glassW);
    const ring = new THREE.Shape((hyper ? roundRect(0.44, 0.13, 0.045, 0, winY) : roundRect(0.9, 0.26, 0.07, 0, winY)).getPoints(6)); ring.holes.push(new THREE.Path(win.getPoints(6)));
    const rg = new THREE.ShapeGeometry(ring, 4); rg.rotateY(Math.PI); rg.translate(0, 0, z - 0.002); kit.add('frit', rg, null, 0.05);
  }

  // ---------------------------------------------------------------- seats: cognac Nappa bolsters, perforated centres, carbon shells
  // (the hypercar's buckets: 18 % narrower, at its seats' x, lower: seatWarp)
  const seatWarp = (cx: number, fn: () => void) => {
    if (!hyper) { fn(); return; }
    const w = kit.warp, wS = 0.82, dx = -Math.sign(cx) * sX;
    kit.warp = (p) => { p.x = cx + (p.x - cx) * wS + dx; p.y += seatY; p.z += sZ; return true; };
    try { fn(); } finally { kit.warp = w; }
  };
  for (const cx of [-0.37, 0.37]) seatWarp(cx, () => {
    const U = [-0.27, -0.26, -0.22, -0.17, -0.13, -0.07, 0, 0.07, 0.13, 0.17, 0.22, 0.26, 0.27];
    const bol = (u: number) => { const a = Math.abs(u); return a > 0.13 ? 0.095 * Math.sin(Math.PI * clamp((a - 0.13) / 0.14, 0, 1) * 0.92) + (a > 0.25 ? -0.06 * (a - 0.25) / 0.02 : 0) : -0.006 * Math.cos(a / 0.13 * Math.PI / 2); };
    // cushion along z: from the front edge back to the backrest
    const cz = range(-0.2, 0.28, 10);
    const cush = (key: string, us: number[]) => kit.add(key, gridGeo(cz.map((z) => { const f = sstep(-0.2, -0.12, z); return us.map((u) => v3(cx + u, 0.25 + 0.06 * f + bol(u) * f + 0.02 * (1 - f) * 0, z)); }), { flip: true }));
    // (the hypercar's side bolsters white leather round black Alcantara centres, the owner's interior reference)
    const bk = hyper ? 'white' : 'tan';
    cush(bk, U.slice(0, 5)); cush('tanPerf', U.slice(4, 9)); cush(bk, U.slice(8));
    const front = new RoundedBoxGeometry(0.54, 0.14, 0.06, 3, 0.025); front.translate(cx, 0.22, -0.2); kit.add('tan', front);
    // backrest, reclined 22 degrees, with a head section
    const up = v3(0, Math.cos(0.38), Math.sin(0.38)), fwd = v3(0, -Math.sin(0.38), Math.cos(0.38)).negate(), base = v3(cx, 0.3, 0.28);
    const hs = range(0, 0.8, 14);
    const back = (key: string, us: number[], d = 0) => kit.add(key, gridGeo(hs.map((h) => {
      const head = sstep(0.52, 0.6, h), narrow = 1 - 0.42 * head;
      return us.map((u) => base.clone().addScaledVector(up, h).add(v3(u * narrow, 0, 0)).addScaledVector(fwd, (bol(u) * (1 - 0.5 * head) - d) + 0.02 * Math.sin(Math.PI * h / 0.8)));
    }), { flip: true }));
    back(bk, U.slice(0, 5)); back('tanPerf', U.slice(4, 9)); back(bk, U.slice(8));
    back('carbon', [U[0], -0.2, -0.1, 0, 0.1, 0.2, U[12]].map((u) => u * 1.02), 0.075);
    // the hypercar's ice-blue stitching: along each bolster's seam and twin lines down the centre, cushion and back
    if (hyper) for (const u of [-0.13, -0.022, 0.022, 0.13]) {
      const cp = cz.slice(1).map((z) => { const f = sstep(-0.2, -0.12, z); return v3(cx + u, 0.25 + 0.06 * f + bol(u) * f + 0.0025, z); });
      kit.add('stitch', stitchRow(cp, cp.map(() => v3(1, 0, 0)), cp.map(() => v3(0, 1, 0)), 0.003));
      const bp = hs.slice(1, -1).map((h) => { const head = sstep(0.52, 0.6, h); return base.clone().addScaledVector(up, h).add(v3(u * (1 - 0.42 * head), 0, 0)).addScaledVector(fwd, bol(u) * (1 - 0.5 * head) + 0.02 * Math.sin(Math.PI * h / 0.8) + 0.0025); });
      kit.add('stitch', stitchRow(bp, bp.map(() => v3(1, 0, 0)), bp.map(() => fwd), 0.003));
    }
  });
  // ---------------------------------------------------------------- the Corsa: a roll hoop behind the seats, a four-point harness on the passenger seat
  if (P.interior === 'corsa' || hyper) {
    const z = 0.535, yTop = body.top(z, 0) - 0.085, Xm = hyper ? wallX(z) - 0.04 : D - 0.11, hoop: V3[] = [];
    for (let k = 0; k <= 40; k++) {
      const sx = -1 + 2 * (k / 40), y = 0.16 + (yTop - 0.16) * Math.pow(Math.max(0, 1 - Math.abs(sx) ** 5), 1 / 5);
      let x = sx * Xm; if (y > 0.8) x = Math.sign(sx) * Math.min(Math.abs(x), body.canopyX(z, y) - 0.06);
      hoop.push(v3(x, y, z));
    }
    kit.add('hoop', tubeGeo(hoop, () => 0.021, high ? 12 : 8), null, 0.1);
    // the harness: two shoulder straps out of the backrest's slots, down the seat to a turn-buckle, two lap belts
    seatWarp(0.37, () => {
    const cx = 0.37, upV = v3(0, Math.cos(0.38), Math.sin(0.38)), fwdV = v3(0, Math.sin(0.38), -Math.cos(0.38)), base = v3(cx, 0.3, 0.28);
    const onBack = (h: number, u: number) => base.clone().addScaledVector(upV, h).add(v3(u, 0, 0)).addScaledVector(fwdV, 0.02 * Math.sin(Math.PI * h / 0.8) + 0.006);
    const buckle = v3(cx, 0.322, 0.03);
    for (const sd of [-1, 1]) {
      const path: V3[] = [];
      for (let k = 0; k <= 8; k++) { const h = 0.6 - 0.46 * (k / 8); path.push(onBack(h, sd * (0.075 - 0.03 * (k / 8)))); }
      path.push(v3(cx + sd * 0.04, 0.33, 0.17), v3(cx + sd * 0.02, 0.326, 0.08), buckle.clone().add(v3(sd * 0.01, 0, -0.01)));
      kit.add('belt', tubeGeo(path, () => 0.019, 6, { rb: () => 0.0022, up: v3(1, 0, 0) }), null, 0.1);
      const lap = [v3(cx + sd * 0.235, 0.36, 0.2), v3(cx + sd * 0.17, 0.335, 0.12), v3(cx + sd * 0.08, 0.327, 0.05), buckle.clone().add(v3(sd * 0.02, 0, 0))];
      kit.add('belt', tubeGeo(lap, () => 0.019, 6, { rb: () => 0.0022, up: v3(0, 0, 1) }), null, 0.1);
      // adjusters on the shoulder straps
      const adj = new RoundedBoxGeometry(0.05, 0.008, 0.03, 2, 0.003); adj.applyMatrix4(new THREE.Matrix4().makeBasis(v3(1, 0, 0), fwdV, upV.clone().negate()).setPosition(onBack(0.36, sd * 0.06).addScaledVector(fwdV, 0.004)));
      kit.add('alu', adj, null, 0.05);
    }
    const bk2 = new THREE.CylinderGeometry(0.034, 0.034, 0.014, 32); bk2.translate(buckle.x, buckle.y + 0.004, buckle.z); kit.add('alu', bk2, null, 0.05);
    });
  }

  // ---------------------------------------------------------------- console, floor
  {
    // (the hypercar's console: narrower between its closer seats, and lower with them)
    const cw = hyper ? 0.7 : 1, w = kit.warp;
    if (hyper) kit.warp = (p) => { p.x *= cw; p.y += seatY; p.z += sZ; return true; };
    const con = new RoundedBoxGeometry(0.24, 0.36, 1.0, 3, 0.03); con.translate(0, 0.27, -0.13); kit.add(hyper ? 'carbon' : 'nappa', con);   // (the hypercar's carbon, the cockpit repair)
    const lid = new RoundedBoxGeometry(0.21, 0.014, 0.94, 2, 0.005); lid.translate(0, 0.452, -0.13); kit.add('carbon', lid);
    // (not the hypercar's: its carbon centre spine comes down onto the console there)
    const bridge = new RoundedBoxGeometry(0.08, 0.04, 0.3, 4, 0.016); bridge.translate(0, 0.475, -0.38); if (!hyper) kit.add('alu', bridge);
    kit.warp = w;
    // (the hypercar's in a grid, so its edges can follow its skirts' skin: the build's last step keeps them inside)
    const floor = hyper ? new THREE.PlaneGeometry(1.74, 1.6, 12, 16) : new THREE.PlaneGeometry(1.74, 1.6); floor.rotateX(-Math.PI / 2); floor.translate(0, 0.12 + floorY, -0.25); kit.add('carpet', floor);
    const toe = hyper ? new THREE.PlaneGeometry(1.74, 0.42, 12, 3) : new THREE.PlaneGeometry(1.74, 0.42); toe.rotateX(-0.85); toe.translate(0, 0.27 + floorY, -1.12); kit.add('carpet', toe);
  }

  // The other cars' footwells. Three alloy faces with raised black rubber grips in existing batches.
  // Leave the hypercar family's own drilled pedals and floor lighting alone.
  if (!hyper) {
    const pedal = (x: number, y: number, z: number, w: number, h: number, slots: number) => {
      const m = mat(wheelAt.x + x, y + floorY, z, -0.72);
      kit.add('alu', new THREE.BoxGeometry(w, h, 0.007), m, 0.05);
      for (let i = 1; i <= slots; i++) {
        const grip = new THREE.PlaneGeometry(0.006, h * 0.74);
        grip.translate(w * (i / (slots + 1) - 0.5), 0, 0.0045);
        kit.add('gloss', grip, m, 0.05);
      }
    };
    pedal(-0.135, 0.184, -0.954, 0.06, 0.17, 3);
    pedal(-0.036, 0.234, -0.936, 0.086, 0.064, 5);
    pedal(0.092, 0.184, -0.936, 0.05, 0.17, 3);
    const arm = new THREE.CylinderGeometry(0.007, 0.009, 1, 4, 1, true);
    arm.applyMatrix4(between(v3(wheelAt.x - 0.036, 0.234 + floorY, -0.938), v3(wheelAt.x - 0.036, 0.344 + floorY, -1.05)));
    kit.add('gloss', arm, null, 0.05);
  }

  // ---------------------------------------------------------------- the hypercar's footwell, console light, roof console
  // (after the owner's interior reference, 2026-11-23): drilled aluminium pedals on the dark floor (a tall footrest, a
  // short wide brake hung from under the dash, a tall floor-hinged throttle, each a brushed plate with dark slots), an
  // ice-blue line round each footwell's mat and under the dash's lower edge, the console's top edges lit back to the
  // armrest, and a roof console behind the windscreen's header with two ice lines in a V and a frameless rear-view
  // mirror on a short stem. The mirror's face is the environment map dimmed (no extra render, no live mirror: the
  // seat camera sits ahead of the header, so from the seat it is beside the driver's head, out of the frame, and the
  // view ahead stays clear in portrait). In the car's frame; the pedals stand on the floor (floorY) under the dash's
  // lower edge (the driver's frame's y and z)
  if (hyper) {
    const xD = -0.37 + sX, up = v3(0, 0.75, -0.66).normalize(), nP = v3(1, 0, 0).cross(up).normalize();
    const pedal = (x: number, y0: number, z0: number, w: number, h: number, slots: number) => {
      const m = new THREE.Matrix4().makeBasis(v3(1, 0, 0), up, nP).setPosition(v3(x, y0 + floorY, z0).addScaledVector(up, h / 2));
      kit.add('alu', new RoundedBoxGeometry(w, h, 0.007, 2, 0.003), m, 0.05);
      for (let k = 0; k < slots; k++) {
        const sl = new RoundedBoxGeometry(0.0055, h * 0.72, 0.0016, 1, 0.0007); sl.translate((k - (slots - 1) / 2) * (w * 0.72 / Math.max(1, slots - 1)), 0, 0.0034); kit.add('gloss', sl, m, 0.05);
      }
      return m;
    };
    pedal(xD - 0.135, 0.14, -0.9, 0.05, 0.17, 3);                                    // the footrest (inboard of the wheel's well)
    pedal(xD + 0.1, 0.13, -0.9, 0.05, 0.17, 4);                                      // the throttle
    const bm = pedal(xD - 0.04, 0.21, -0.93, 0.085, 0.062, 5);                       // the brake
    const arm = new THREE.CylinderGeometry(0.007, 0.009, 1, 8); arm.applyMatrix4(between(v3(0, 0, -0.01).applyMatrix4(bm), v3(xD - 0.04, 0.29 + floorY, -1.03))); kit.add('gloss', arm, null, 0.05);
    const hinge = new RoundedBoxGeometry(0.05, 0.016, 0.03, 2, 0.005); hinge.translate(xD + 0.1, 0.13 + floorY, -0.905); kit.add('gloss', hinge, null, 0.05);
    if (mats.amb) {
      // each footwell's mat outlined at its front: its front edge across and the first 15 cm of its sides (35 cm until the
      // cockpit repair: the long side lines crossed the floor as wires)
      const fy = 0.122 + floorY;
      // (the polish round, 2026-11-24: one soft rounded U each, 1.2 cm, its corners 7 cm round, in place of three
      // 2 cm straight bars meeting at square corners, which read from the seat as big angular outlines)
      for (const [x0, x1] of [[-0.42, -0.125], [0.125, 0.42]]) {
        const R = 0.07, zf = -0.95, zb = -0.8, path: V3[] = [];
        for (const z of range(zb, zf + R, 3)) path.push(v3(x0, fy, z));
        for (let k = 1; k < 8; k++) { const a = Math.PI / 2 * (k / 8); path.push(v3(x0 + R - R * Math.cos(a), fy, zf + R - R * Math.sin(a))); }
        for (const x of range(x0 + R, x1 - R, 6)) path.push(v3(x, fy, zf));
        for (let k = 1; k < 8; k++) { const a = Math.PI / 2 * (k / 8); path.push(v3(x1 - R + R * Math.sin(a), fy, zf + R - R * Math.cos(a))); }
        for (const z of range(zf + R, zb, 3)) path.push(v3(x1, fy, z));
        // (across: the path's own normal in the floor's plane, so the strip keeps its width round the corners)
        const g = ambLine(path, v3(0, 0, 0), 0), pos = g.attributes.position as THREE.BufferAttribute;
        path.forEach((p, i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], t = b.clone().sub(a).normalize(), n = v3(-t.z, 0, t.x).multiplyScalar(0.006);
          pos.setXYZ(i * 2, p.x - n.x, p.y, p.z - n.z); pos.setXYZ(i * 2 + 1, p.x + n.x, p.y, p.z + n.z); });
        g.computeVertexNormals(); kit.add('amb', g);
      }
      // under the dash's lower edge, each side of the spine
      const [lz, ly] = LOWER[LOWER.length - 1];
      for (const [x0, x1] of [[-(D - 0.03), -0.13], [0.13, D - 0.03]]) kit.add('amb', ambLine(range(x0, x1, 16).map((x) => v3(x, ly - 0.003, lz + 0.004)), v3(0, 0, 1), 0.009));
      // the console's top edges, from the spine's foot back past the armrest
      for (const sd of [-1, 1]) kit.add('amb', ambLine(range(-0.4, 0.22, 12).map((z) => v3(sd * 0.0858, 0.318 + seatY + 0.12, z)), v3(0, 1, 0), 0.008));
    }
    // the front wheels' wells in the footwells (the wheels sit back under the footwells' sides, car-body ARCHES): a
    // carpeted arch each side, its face 3.5 mm inboard of the well's liner (|x| 0.44 m after the build's keepInside), so
    // the footwells read as carpet to the arch, not the liner's paint behind the toe board's pushed-in edges
    {
      const A = { z: P.axle.zF, yc: P.axle.r, R: P.arch[0] + 0.1 }, y0 = 0.12 + floorY, zt = -1.25;
      const f0 = Math.asin(clamp((zt - A.z) / A.R, -1, 1)), f1 = Math.acos(clamp((y0 - A.yc) / A.R, -1, 1));
      const pts: [number, number][] = [[zt, y0]];
      for (const f of range(f0, f1, 14)) pts.push([A.z + A.R * Math.sin(f), A.yc + A.R * Math.cos(f)]);
      for (const sd of [-1, 1]) {
        const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), 1);
        g.rotateY(-Math.PI / 2); g.translate(sd * 0.4365, 0, 0); kit.add('carpet', g, null, 0.05);
        // (the cockpit repair, 2026-11-23: each footwell's side closed in carpet up to the dash's lower edge, from the
        // toe board back to 64 cm ahead of the axle line, and a panel across from there to the door card: the wheel
        // well's grey liner showed through between the arch and the door as broken dark polygons)
        const ZB = -0.64, yT = 0.47 + floorY, side = new THREE.PlaneGeometry(ZB - zt, yT - y0);
        side.rotateY(-sd * Math.PI / 2); side.translate(sd * 0.4362, (y0 + yT) / 2, (zt + ZB) / 2); kit.add('carpet', side, null, 0.05);
        const xo = wallX(ZB) + 0.01, cap = new THREE.PlaneGeometry(xo - 0.4362, yT - y0);
        cap.translate(sd * (0.4362 + xo) / 2, (y0 + yT) / 2, ZB); kit.add('carpet', cap, null, 0.05);
      }
    }
    // the roof console: a slim panel in the headliner's Alcantara behind the header, a gloss-black lens in its middle,
    // its edges lit in a V that opens toward the back
    const zc = wsXZ(0, 1)[1] + 0.11, yc = body.top(zc, 0) - 0.024 - 0.006;
    const pod = new RoundedBoxGeometry(0.12, 0.012, 0.17, 2, 0.005); pod.translate(0, yc, zc); kit.add('head', pod, null, 0.05);
    const lens = new RoundedBoxGeometry(0.06, 0.004, 0.09, 2, 0.0018); lens.translate(0, yc - 0.006, zc + 0.01); kit.add('gloss', lens, null, 0.05);
    if (mats.amb) for (const sd of [-1, 1]) kit.add('amb', ambLine(range(0, 1, 6).map((t) => v3(sd * lerp(0.034, 0.054, t), yc - 0.0064, zc - 0.07 + 0.14 * t)), v3(1, 0, 0), 0.01));
    // (2026-12-28: no mirror of its own any more: the frameless one under the canopy, above, is the only one. The two stood
    // through each other, 5 cm apart, and since both show the road behind, each cut the other's picture off)
  }

  // ---------------------------------------------------------------- the Founder Edition's numbered plaques
  // (the OC Hypercar only): brushed aluminium, engraved, on a thin carbon plinth; one material for both, so one draw
  // call. The console's sits on the lid behind the bridge, its lettering reading from the driver's seat and tilted to
  // it; the sill's lies on the driver's door sill cap ahead of the shoulder, reading front to back as the driver looks
  // down to the left. Both carry the same number line.
  // (the standard OC Hypercar, earned on Founders' Road, has no plaques: they are the paid Founder Edition's)
  if (P.brand === 'oc' && o.edition !== 'standard') {
    const number = o.plaque ?? plaqueNumber();
    mats.plaque = once('m.plaque' + number + q, () => new THREE.MeshPhysicalMaterial({ map: plaqueTex(number, high ? 1024 : 512), metalness: 0.65, roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.08, envMapIntensity: 0.9 }));
    const put = (w: number, m: THREE.Matrix4, to = kit) => {
      const face = new THREE.PlaneGeometry(w, w / 4); face.translate(0, 0, 0.0052); to.add('plaque', face, m);
      const base = new RoundedBoxGeometry(w + 0.01, w / 4 + 0.01, 0.006, 2, 0.002); base.translate(0, 0, 0.002); to.add('carbon', base, m, 0.05);
    };
    // the console: the plate's normal tilted 0.3 rad back toward the driver, its lettering's top toward the nose. The
    // hypercar's own console (interior 'hyper') is 30 % narrower and sits lower and further forward with its seats
    // (the console's warp above), so its plate follows the lid down and is sized to its narrower top
    const cy = hyper ? seatY : 0, cz = hyper ? sZ : 0;
    put(hyper ? 0.13 : 0.18, mat(0, 0.467 + cy, -0.1 + cz, -Math.PI / 2 + 0.3));
    // the sill cap at z -0.3: across the cap, laid on it and tilted 0.25 rad inboard; the lettering runs forward, its top outboard
    // (the hypercar's since the cockpit repair, 2026-11-23: 36 cm further back, beside the seat's cushion, where it no
    // longer sits in the view ahead over the dash's left end (owner: the plaque must not compete with the dashboard))
    const zs = hyper ? 0.06 : -0.3, ys = sill(zs), gx = body.canopyX(zs, ys + 0.012) - 0.008, xm = (0.845 + gx) / 2;
    // (the hypercar's sill cap is a strip a centimetre wide between its door card and its glass, and the plate laid
    // across the others' 35 cm cap stood 18 cm out through its door top, a dark slot on the paint (2026-11-22): it
    // stands on the door card's Alcantara insert instead, just under the cap, facing the driver, the lettering running
    // forward)
    const hw = hyper ? wallX(zs) - 0.008 : 0, hy = hyper ? ys - 0.045 : 0;
    const sm = hyper ? new THREE.Matrix4().makeBasis(v3(0, 0, -1), v3(0, 1, 0), v3(1, 0, 0)).setPosition(-hw + 0.001, hy, zs)
      : new THREE.Matrix4().makeTranslation(-xm, ys + 0.006, zs)
        .multiply(new THREE.Matrix4().makeRotationZ(-0.25)).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2));
    // (and it swings with that door: left in the cabin it hung in the air as the door rose, across the eye's way out)
    put(0.14, sm, hyper ? dk : kit);
    group.userData.plaques = { number, sill: hyper ? { x: -hw, y: hy, z: zs, capW: Math.abs(wallX(zs) - gx) } : { x: -xm, y: ys + 0.006, z: zs, capW: 0.845 - gx }, console: { x: 0, y: 0.459 + cy, z: -0.1 + cz } };
  }

  // ---------------------------------------------------------------- the car's body seen through the glass
  if (o.body ?? true) {
    // the whole shell (no glass: the cockpit has its own): the bonnet and wings through the windscreen, the door
    // tops and the haunches through the side glass and in the door mirrors, the engine cover in the rear-view
    B.buildBody(bk, { q, glass: false, mirrors: false });
    for (const sd of [-1, 1] as const) mirrorParts(bk, sd, !live || sd > 0);
  }

  // ---------------------------------------------------------------- the dashboard's ghost in the windscreen
  {
    const p0 = wsPoint(0, 0.3, -0.006), p1 = wsPoint(-0.8, 0.3, -0.006), p2 = wsPoint(0, 0.7, -0.006);
    const n = p1.clone().sub(p0).cross(p2.clone().sub(p0)).normalize(); if (n.y < 0) n.negate();
    const src = mergeGeometries(ghost.map(clean))!;
    // brightness: surfaces facing up see the sky through the glass; the reflection keeps that, dimly
    const P = src.attributes.position, N = src.attributes.normal, col = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) { const k = 0.25 + 0.75 * Math.max(0, N.getY(i)); col[i * 3] = k; col[i * 3 + 1] = k * 0.97; col[i * 3 + 2] = k * 0.93; }
    src.setAttribute('color', new THREE.BufferAttribute(col, 3));
    src.applyMatrix4(reflectMatrix(p0, n));
    // keep only what the driver sees through the windscreen
    const d = n.dot(p0), E = eye, keepIdx: number[] = [];
    const C = new THREE.Vector3(), Pp = new THREE.Vector3();
    for (let t = 0; t < P.count; t += 3) {
      C.set(0, 0, 0); for (let k = 0; k < 3; k++) C.add(v3(P.getX(t + k), P.getY(t + k), P.getZ(t + k))); C.multiplyScalar(1 / 3);
      const dir = C.clone().sub(E), den = n.dot(dir); if (Math.abs(den) < 1e-6) continue;
      const s = (d - n.dot(E)) / den; if (s <= 0 || s >= 1) continue;
      Pp.copy(E).addScaledVector(dir, s);
      const tt = (Pp.z - WS.zb) / (WS.zt - WS.zb), half = WS.xb + (WS.xt - WS.xb) * tt;
      if (tt > 0.03 && tt < 0.95 && Math.abs(Pp.x) < half - 0.04) keepIdx.push(t, t + 1, t + 2);
    }
    src.setIndex(keepIdx);
    // (the hypercar: from its forward seat its long screen showed the reflection's far edge as a hard line across the
    // sky, so the ghost fades out up the glass, from 30 to 60 % of the way to the header, and stays low as glare)
    if (hyper) for (let i = 0; i < P.count; i++) {
      const dir = v3(P.getX(i), P.getY(i), P.getZ(i)).sub(E), den = n.dot(dir); if (Math.abs(den) < 1e-6) continue;
      const tt = (E.z + (dir.z * (d - n.dot(E))) / den - WS.zb) / (WS.zt - WS.zb), k = 1 - sstep(0.3, 0.6, tt);
      col[i * 3] *= k; col[i * 3 + 1] *= k; col[i * 3 + 2] *= k;
    }
    const gm = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0x2a2622, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const gh = new THREE.Mesh(src, gm); gh.name = 'windscreen-reflection'; gh.renderOrder = 3;
    group.add(gh);
    group.userData.ghost = { mesh: gh, mat: gm, base: gm.color.clone() };   // (cabin-light setCabinDay: brighter with the sun on the dash top)
  }

  // ---------------------------------------------------------------- build
  const built = kit.build(mats, group, { shadow: (k) => ['alc', 'nappa', 'tan', 'paint', 'carbon', 'plastic'].includes(k) });
  const doorGroup = new THREE.Group(); doorGroup.name = 'cockpit-door'; group.add(doorGroup);
  const doorBuilt = dk.build(mats, doorGroup, { shadow: (k) => ['alc', 'nappa', 'tan', 'paint', 'carbon', 'plastic'].includes(k) });
  // the hypercar's cabin kept under its skin (car-body keepInside): its narrow canopy stands on wide sidepods, and the
  // parts sized for the others' wide tubs came out through its paint, seen from outside (2026-11-22): the seats'
  // head sections behind the side windows (a tan speck on the rear flank since v22), the dash's ends and the door
  // cards' lower fronts by the windscreen's foot and at the door's leading edge, the carpet's edges along the
  // skirts. Each vertex outside the skin goes 3 cm inside it (the skin is drawn in flat facets, which cut inside its curve); one already inside stays put, so nothing the driver
  // sees inside the cabin moves. (The glass and frit lie on the skin itself; the plaque is placed on the door above)
  if (hyper) {
    const q = new THREE.Vector3();
    // (2026-11-24: the door's layers under the sill cap go further in than the cap, so two layers near the skin are
    // never pressed onto the same depth: by the A-pillar's foot the door top's suede and the cap's carbon were both moved
    // to 1.2 cm under it and fought in a jagged comb along the glass's foot, seen from the seat and the wheel frame)
    const UNDER = new Set(['alc', 'white', 'tan', 'doorLow', 'amb', 'stitchDark', 'gloss', 'alu']);
    // (the polish round, 2026-11-24: and no two keys are pressed onto one depth at all. Every key pressed to the same
    // offset surface under the skin met its neighbour there coplanar: the dash top and the lower dash's carbon, the
    // door top's suede and the white panel, which from the iPhone seat interleaved in a flickering comb along the cowl
    // and the A-pillar's foot. Each key now has its own depth, 2.5 mm apart, the sill cap's carbon nearest under
    // the glass and the door's layers further in behind it, an applied strip (amb) just in front of what it lies on;
    // and a point outside goes in on a ramp (body.keepInside ramp), so a face across the skin is never torn in a step)
    const STAG: Record<string, number> = { head: 0, dashTop: 1, carbon: 2, nappa: 3, plastic: 4, carpet: 5, liner: 6, band: 7, amb: 0, alc: 1, white: 2, tan: 3, doorLow: 4, stitchDark: 5, gloss: 6, alu: 7 };
    for (const [k, m] of [...Object.entries(built), ...Object.entries(doorBuilt)]) {   // (the driver's door card too, now that it is apart)
      if (/glass|frit|dust/i.test(k)) continue;
      const under = UNDER.has(k), st = 0.0025 * (STAG[k] ?? 8), mm = (under ? 0.04 : 0.03) + st, cl = (under ? 0.022 : 0.012) + st;
      const pa = m.geometry.attributes.position as THREE.BufferAttribute; let moved = false;
      for (let i = 0; i < pa.count; i++) {
        q.fromBufferAttribute(pa, i);
        // (the middle of the cabin is nowhere near the skin; but at the windscreen's foot the sunken bonnet's middle is,
        // 2026-11-23: the dash's carbon and nappa stood out over it ahead of the glass, from the owner's crop)
        if (Math.abs(q.x) < 0.25 && q.y < 0.95 && q.z > WS.zb + 0.3) continue;
        // (and out of the front wheels' wells, which the wheels' move back brought under the footwells' nappa; and a
        // point inside but within 1.2 cm of the skin goes 1.2 cm in, as a face between two such points crossed the
        // skin's flat facets: the dash's carbon and the headliner's edges along the shoulder and the pillars' feet)
        if (body.keepInside(q, mm, { wells: true, clear: cl, ramp: 0.02 })) { pa.setXYZ(i, q.x, q.y, q.z); moved = true; }
      }
      if (moved) { pa.needsUpdate = true; m.geometry.computeBoundingSphere(); }
    }
    // the corner shroud (the polish round, 2026-11-24, the owner's v29 iPhone frame): at the A-pillar's foot the dash's
    // end, its cheek, the door's front ends (the door top's suede, the white panel, the sill cap's carbon) and the
    // pillar's foot all met within a few centimetres of the skin, each cut off on its own line, and from the seat they
    // read as a cluster of dark stepped shapes against the hump's white seen through the side glass, crawling as the
    // head moved. One shaped panel in the dash top's suede now closes the corner over them: it stands on the dash top
    // (found by casting down onto the built dash), rolls up to the windscreen's foot, the pillar's foot and the side
    // glass's foot, and tapers out along the door top, so the driver sees one clean edge where the glass meets the cabin.
    if (built.dashTop) {
      const rc = new THREE.Raycaster(), dn = v3(0, -1, 0);
      built.dashTop.updateMatrixWorld(true);
      const inv = built.dashTop.matrixWorld.clone().invert();
      const dashY = (x: number, z: number, fall: number) => {
        rc.set(v3(x, 1.2, z).applyMatrix4(built.dashTop.matrixWorld), dn.clone().transformDirection(built.dashTop.matrixWorld));
        const h = rc.intersectObject(built.dashTop, false)[0];
        return h ? h.point.applyMatrix4(inv).y : fall;
      };
      const parts: THREE.BufferGeometry[] = [];
      const NV = high ? 28 : 18, NU = high ? 8 : 6, ZR = -0.62;
      const sgY = (z: number) => lerp(SG.fb[1], SG.rb[1], clamp((z - SG.fb[0]) / (SG.rb[0] - SG.fb[0]), 0, 1));
      for (const sd of [-1, 1] as const) {
        const cw = wsPoint(sd, 0), cs = sgPoint(0, 0, sd), zc = cw.z + 0.012, xIn0 = 0.3, zIn0 = glassBase(sd * xIn0)[0] + 0.008;
        // the outer edge: up the pillar's foot from the windscreen's corner to the side glass's front-bottom corner, then
        // along the side glass's foot, 8 mm inside the flank and 1.5 mm under the glass's lower edge (behind its frit)
        const outer = (v: number) => {
          const z = lerp(zc, ZR, v);
          if (z < cs.z) { const t = (z - zc) / (cs.z - zc); return v3(lerp(Math.abs(cw.x) - 0.014, Math.abs(cs.x) - 0.01, t), lerp(cw.y - 0.006, sgY(cs.z) - 0.0015, t), z); }
          return v3(body.flankX(z, sgY(z) - 0.0015) - 0.01, sgY(z) - 0.0015, z);
        };
        // the inner edge: on the dash top, 37 cm out at the windscreen's foot, swinging out to meet the outer edge as a
        // 2.5 cm tongue over the door top at the rear
        const inner = (v: number) => {
          const o = outer(v), z = lerp(zIn0, ZR, v), w = lerp(Math.abs(o.x) - xIn0, 0.025, sstep(0.45, 1, v));
          return [Math.abs(o.x) - w, z] as [number, number];
        };
        const rows: V3[][] = [];
        for (let i = 0; i <= NV; i++) {
          const v = i / NV, o = outer(v), [xi, zi] = inner(v);
          const yi = dashY(sd * xi, zi, o.y - 0.02);
          const r: V3[] = [];
          // a skirt 6 mm down into the dash, then the panel 5 mm proud of it rolling up to the glass's foot
          r.push(v3(sd * xi, yi - 0.006, zi));
          for (let j = 0; j <= NU; j++) {
            const u = j / NU, s = sstep(0, 1, u);
            const x = lerp(xi, Math.abs(o.x), u), z = lerp(zi, o.z, u);
            const y = lerp(yi + 0.005, o.y, Math.pow(s, 1.5));
            r.push(v3(sd * x, y, z));
          }
          rows.push(r);
        }
        // (kept 6-8 mm under the skin like the rest of the cabin: ahead of the side glass its outer edge, set by the
        // glass's foot, stood 4 mm over the valley between the canopy and the hump, on the suite's front-left skin check)
        for (const r of rows) for (const p of r) body.keepInside(p, 0.008, { clear: 0.006, ramp: 0.02, wells: true });
        // (cars round 2, 2026-12-16, the audit's item 2: from the seat the panel's edges read ragged, notched and stepped
        // where keepInside had pressed each point onto the skin's facets on its own. Each line of points down the panel's
        // length is now smoothed (three passes of a 1-2-1 average, its two ends held), then kept inside again: a chord
        // between points under the skin stays under it, so the second pass moves little and the edge runs as one curve)
        for (let k = 0; k < 3; k++) for (let j = 0; j < rows[0].length; j++) {
          const col = rows.map((r) => r[j].clone());
          for (let i = 1; i < rows.length - 1; i++) rows[i][j].copy(col[i]).multiplyScalar(0.5).addScaledVector(col[i - 1], 0.25).addScaledVector(col[i + 1], 0.25);
        }
        for (const r of rows) for (const p of r) body.keepInside(p, 0.008, { clear: 0.006, ramp: 0.02, wells: true });
        parts.push(gridGeo(rows, { flip: sd < 0 }));
      }
      const g = mergeGeometries(parts, false);
      if (g) {
        g.computeVertexNormals(); boxUV(g, 0.1); bakeAO(g, kit.ao);
        // (Sunday's cars pass B: the Rovente's in its headliner's near-black, as the hypercar's dark suede, not its oxblood
        // dash top, whose sheen drew the panel's folds at the windscreen's foot beside the bonnet as a crumpled lump)
        // (the cockpit interiors pass, 2026-12-07: the Rovente's in a matte suede of its dash top's oxblood, scarlatta-cabin
        // `shroud`, its normals turned four fifths of the way to straight up so the folds the skin presses into it take
        // one even tone: the black panel's outline against the oxblood dash read as a torn rag at the windscreen's foot)
        if (scar && mats.shroud) { const nn = g.attributes.normal as THREE.BufferAttribute, t = new THREE.Vector3(); for (let i = 0; i < nn.count; i++) { t.fromBufferAttribute(nn, i).lerp(v3(0, 1, 0), 0.8).normalize(); nn.setXYZ(i, t.x, t.y, t.z); } }
        const sm = new THREE.Mesh(g, scar ? mats.shroud ?? mats.head : mats.dashTop); sm.name = 'cornerShroud'; sm.castShadow = false; sm.receiveShadow = true;
        group.add(sm); built.cornerShroud = sm;
      }
    }
  }
  // (the luxury wheel's rim carbon: the same weave with a calmer reflection, so its top and bottom stay dark at night)
  // (and a finer weave than the dash's, 4 cm a repeat, so the rim reads as twill at phone size; the thread glows a
  // little so the double stitching reads at night: the default sport wheel's too)
  const wStitch = M.stitch(stitchC, 0.25);
  // (cars pass 1: the hypercar's rim in its rim carbon, rimCarbonMat above; the end caps polished silver, its hub
  // bezel's chrome)
  // (Sunday pass A: the caps gloss white, the flat bottom its own satin-coated carbon, carbonLow)
  const rimCarbon = rimCarbonMat ? { carbon: rimCarbonMat, carbonLow: rimCarbonLow!, rimCap: mats.rimCapW } : {};
  // (the cars pass, 2026-12-16: the hypercar's wheel keeps its own brushed silver, the same material as the cabin's
  // 'alu' under its own key, so its upper spokes, their edges and the toggles can be told apart on Retro Low: there a
  // metal has no reflection, only its albedo under the toon's light, and the spokes, the wheel's biggest metal faces,
  // drew as flat white slabs (sRGB 192, 193, 194 with the wheel turned) where Ultra's mirror the dark cabin (47, 62, 73).
  // On Retro their albedo is a third (render/style.ts userData.retroAlbedo): a mid grey with a lit and a shaded band and
  // the hard glint. Ultra reads none of it. No new mesh: the wheel's 'alu' parts were already their own draw.)
  // (cars round 2: the OC Hypercar's own; the Rovente shares its 'hyper' interior but wears its own wheel
  // (scarlattaWheelMats), so it no longer makes this material for nothing)
  const wheelAlu = id === 'oc-hyper' ? M.brushed(q, 0xc6cace, { key: 'hyperWheel' }) : null;
  if (wheelAlu) { wheelAlu.userData.retroAlbedo = 0.35; mats.wheelAlu = wheelAlu; }   // (filed for PlayerCar.trimMaterials: Ultra's probe lights it as the cabin's 'alu')
  // (cars round 2, 2026-12-16: at night on Retro Low the spokes went a flat dark periwinkle, (28,34,49) with the wheel turned:
  // the night's cool floor light on a mid-grey metal is all a toon twin has, where Ultra's cabin fill lays a warm brushed
  // streak along them (62,42,23). At night (uRetroFloor, the night's own: zero by day) the toon twin takes its own light's
  // luminance in the displays' warm white (cabin-light CABIN_FILL_NIGHT) times uAluNight, so the spokes read as brushed
  // silver lit by the cabin, with the toon's own lit and shaded bands. By day and on Ultra the material is as it was)
  if (wheelAlu && !wheelAlu.userData.aluNight) {
    const u = { value: 2.2 }, c = CABIN_FILL_NIGHT.color;
    wheelAlu.userData.aluNight = u;
    patch(wheelAlu, 'aluNight', (sh) => {
      sh.uniforms.uAluNight = u;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uAluNight;')
        .replace('#include <opaque_fragment>', `#ifndef STANDARD
          outgoingLight = mix( outgoingLight, vec3( dot( outgoingLight, vec3( 0.2126, 0.7152, 0.0722 ) ) * uAluNight ) * vec3( ${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)} ), clamp( uRetroFloor.b * 4.0, 0.0, 1.0 ) );
          #endif
          #include <opaque_fragment>`);
    });
  }
  const wMats = scar ? { ...mats, ...scarlattaWheelMats(q) }
    : T.wheelTier === 'luxury' ? { ...mats, carbon: M.carbon(q, 0.04, { env: 0.55, cc: 0.09 }), stitch: wStitch, hubStitch: wStitch, ...rimCarbon, ...(wheelAlu ? { alu: wheelAlu } : {}) } : T.wheelTier === 'sport' ? { ...mats, stitch: wStitch } : mats;
  wk.build(wMats, wheelMount, { shadow: (k) => ['nappaPerf', 'wheelNappa', 'carbon', 'carbonLow'].includes(k) });
  // the sport wheel's parts by name (the suite looks for them): the dials' displays, the knurled rings, the thumb pads,
  // the 12 o'clock stripe
  // and the centre's parts
  for (const [k, n] of [['swDialL', 'wheel-dial-left'], ['swDialR', 'wheel-dial-right'], ['swKnurl', 'wheel-knurl'], ['swPad', 'wheel-thumb-pads'], ['stripeW', 'wheel-stripe'],
    ['hubCover', 'wheel-hub-cover'], ['hubBezel', 'wheel-hub-bezel'], ['hubStitch', 'wheel-hub-stitch'], ['hubCarbon', 'wheel-hub-insert'], ['hubInsert', 'wheel-hub-insert'], ['hubAccent', 'wheel-hub-accent'], ['hubGap', 'wheel-hub-gap'], ['badgeHub', 'wheel-hub-badge']]) {
    const m = wheelMount.getObjectByName(k); if (m) m.name = n;
  }
  const outside = new THREE.Group(); outside.name = 'body'; group.add(outside);
  bk.build(mats, outside, { shadow: (k) => k === 'paint' || k === 'mirrorPaint' || k === 'dark' });
  for (const k of ['glass', 'sideGlass', 'gaugeGlass', 'dust']) for (const g of [group, doorGroup]) { const m = g.children.find((c) => c.name === k); if (m) { m.renderOrder = k === 'dust' ? 4 : 2; m.castShadow = false; } }
  // names the HUD and the suite look for: the cluster (the driver's display, or the tach's face) and the windscreen
  mats.gaugeGlass.userData.retroNoSpot = true;   // (Retro: flat over the dial, its hard spot of sun covered all of it)
  { const t = T.binnacle === 'tach' ? group.getObjectByName('tach') : null; if (t) t.name = 'cluster'; const w = group.getObjectByName('glass'); if (w) w.name = 'windscreen'; }

  // ---------------------------------------------------------------- mirrors with reflections
  let rearView: Cockpit['rearView'];
  const mirrors: CarMirror[] = [];
  {
    // rear-view: frameless, hung from the top of the windscreen over the driver's side (x ~ -0.22, about 24 degrees
    // right of the eye: at the centre of the glass it sits 45 degrees out and more than half of it is off screen at
    // the game's 58-degree cockpit view), its face turned so the driver looks straight back along the car
    // With the environment map ('env': phones, Low and Medium) the glass keeps its old place just left of centre
    // and its old aim through the bulkhead window: moved over the driver's side it covered the road in portrait.
    const mount = wsPoint(live ? -0.36 : -0.05, 0.935, -0.008), inward = body.topNormal(mount.x, mount.z).negate();
    const mb = mount.clone().addScaledVector(inward, 0.03).add(v3(0, -0.034, 0.012));
    // aimed straight back, the centre of the glass 2.5 degrees below level: the horizon sits in the upper half and a
    // car twenty metres behind fills the middle (the glass sees 7.5 degrees top to bottom from the driver's eye).
    // The game's rear-view renders the world without the player's car (PlayerCar), so the aim ignores the bulkhead
    // window and the engine cover behind it.
    const nrm = eye.clone().sub(mb).normalize().add((live ? v3(0, mb.y - 30 * Math.tan(2.5 * Math.PI / 180), 30) : v3(0, 0.75, 2.3)).sub(mb).normalize()).normalize();
    // (the hypercar has no rear-view mirror: under its low header it would hang across the road ahead, and its
    // canopy's narrow spine leaves nothing to see behind; its door mirrors do the work)
    if (!hyper) rearView = { at: mb.clone(), normal: nrm.clone(), w: 0.262, h: 0.07 };
    const look = new THREE.Object3D(); look.position.copy(mb); look.lookAt(mb.clone().add(nrm)); look.updateMatrix();
    const housing = extrude(roundRect(0.262, 0.07, 0.03), 0.026, 0.006, 8); housing.translate(0, 0, -0.03); housing.applyMatrix4(look.matrix);
    const stem = new THREE.CylinderGeometry(0.0065, 0.0075, 1, 12); stem.applyMatrix4(between(mount, mb.clone().addScaledVector(nrm, -0.03)));
    const extra = new Kit(); extra.add('gloss', housing); extra.add('plastic', stem, null, 0.02);
    const base = new RoundedBoxGeometry(0.05, 0.012, 0.035, 2, 0.004); base.applyMatrix4(new THREE.Matrix4().makeBasis(v3(1, 0, 0), inward.clone().negate(), v3(1, 0, 0).cross(inward.clone().negate()).normalize()).setPosition(mount.clone().addScaledVector(inward, 0.005)));
    extra.add('plastic', base);
    // without a live reflection the rear-view shows the environment map dimmed, as a mirror facing a dark cabin does
    if (!live) { const g = new THREE.PlaneGeometry(0.248, 0.058); g.applyMatrix4(look.matrix); extra.add('mirrorDim', g, null, 0.2); }
    if (!hyper) extra.build(mats, group, { shadow: () => false });
    if (live) {
      // both mirrors see 400 m: the road, the walls and the traffic behind draw, the far road chunks (most of the
      // draw calls) do not, and the backdrop beyond it is the sky. The targets cost draw calls, not pixels, so the
      // desktop build gets sharp ones (the rear-view spans a third of a 1440-wide frame).
      if (!hyper) {
        const rv = new CarMirror(0.248, 0.058, { res: high ? [512, 128] : [192, 48], tint: 0xc4c4c4, every: 2, phase: 0, far: 400 });
        rv.position.copy(mb).addScaledVector(nrm, 0.0008); rv.lookAt(rv.position.clone().add(nrm)); rv.name = 'rear-view-mirror';
        group.add(rv); mirrors.push(rv);
      }
      // the driver's door mirror: flush in the cockpit's own housing, or 0.8 mm proud of the exterior's glass
      const { p, q: qq } = mirrorGlassPlacement(-1, (o.body ?? true) ? 0.006 : 0.0052);
      const dm = new CarMirror(MIRROR.glass[0], MIRROR.glass[1], { res: high ? [256, 112] : [128, 56], tint: 0xc9ccd2, every: 2, phase: 1, dim: 0.35, far: 400 });
      dm.position.copy(p); dm.quaternion.copy(qq); dm.name = 'door-mirror-left';
      doorGroup.add(dm); mirrors.push(dm);
    }
  }

  // the live cluster (car-dash.ts): one readout, looked at 15 times a second on High (8 on phones) and each display
  // redrawn only when what it shows changed. The hypercar's and the Vela's wide displays, or the Rossinis' tach window
  // and two side displays.
  const dash = DS.dashReadout();
  const painters: DS.DashPainter[] = hyper ? [DS.hyperDash(q, scar ? 'red' : 'ice'), DS.hyperConsole(q, scar ? 'red' : 'ice')] : T.binnacle === 'screen' ? [DS.velaDash(q)] : rossini ? [rossini.window, rossini.left, rossini.right] : [];
  // one display a tick, in turn: each is looked at dashEvery apart, never two on the same frame (a redraw and its
  // texture upload each), so the Rossinis' three don't stack their work on one frame
  const dashEvery = high ? 1 / 15 : 1 / 8, dashStep = dashEvery / Math.max(1, painters.length);
  let dashT = 1, dashI = 0;
  const hT = { main: 1, con: 0.5, settle: 0 };
  group.userData.dash = hyper ? { main: painters[0], console: painters[1] } : T.binnacle === 'screen' ? { main: painters[0] } : rossini;
  // the sport wheel's displays: the latest profile, gear, TCS, tank and tune, looked at 10 times a second and drawn
  // only when one of them changed (wheel-sport wheelDials)
  const wd = { t: 1 };
  // the shift lights' banks: green from 62 % of the redline, amber from 76 %, red from 88 %, all three flashing at the
  // limiter (only the intensities change: no allocation, no shader change). The cluster's redline lights with the red
  // bank, by the same test (every car's, wheel lights or not)
  const leds = dials ? shiftLeds : null;
  wheelMount.userData.dials = dials?.shown ?? null;
  const setInstruments = (s: Partial<DS.DashReadout>) => {
    if (s.rpm !== undefined) rpm = s.rpm;
    Object.assign(dash, s);
  };
  const update = (dt: number, held = false) => {
    flutter += dt;
    emblem?.update(held ? 0 : dt, wheelMount, dash.rpmFrac);
    if (dials && (wd.t += dt) >= 0.1) { wd.t = 0; dials.set(dash.profile, dash.gear, dash.tcs, dash.tank, dash.mode); }
    if (rossini) {
      // The inside wrist crosses one screen near full lock. Move that reading
      // into the clear outer wedge. Hysteresis avoids redraws near the threshold.
      const angle = wheelMount.rotation.z;
      if (Math.abs(angle) > 0.54) dash.wrist = Math.sign(angle);
      else if (Math.abs(angle) < 0.46) dash.wrist = 0;
    }
    if (hyper && !scar) {
      // Change layout before the raised wrist reaches the opposite corner. Keep
      // the stack steady while the driver's head settles after unwinding the turn.
      const angle = wheelMount.rotation.z, old = dash.wrist ?? 0;
      hT.settle = Math.abs(angle) < 0.06 ? hT.settle + dt : 0;
      if (Math.abs(angle) > 0.10) dash.wrist = Math.sign(angle);
      else if (hT.settle >= 0.26) dash.wrist = 0;
      if ((dash.wrist ?? 0) !== old) hT.main = dashEvery;
    }
    const f = dash.rpmFrac, flash = f >= 0.985 && Math.sin(flutter * 50) < 0;
    dash.redline = f >= 0.88 && !flash;
    if (leds) {
      leds[0].emissiveIntensity = f >= 0.62 && !flash ? 2.2 : 0;
      leds[1].emissiveIntensity = f >= 0.76 && !flash ? 2.2 : 0;
      leds[2].emissiveIntensity = dash.redline ? 2.6 : 0;
      if (hyper) for (const l of leds) l.opacity = l.emissiveIntensity > 0 ? 1 : 0;
    }
    if (tachRed) tachRed.opacity = dash.redline ? 0.9 : 0;
    // (the hypercar's: its driver's display looked at every dashEvery as the others' main display, its console's portrait
    // screen every other time, on a tick when the driver's display isn't drawn, so the cluster follows the game as
    // before the console was added: taking turns, the speed, the gear and the redline updated at half the rate)
    // (2026-12-21) paused: each display every frame. Taking turns at the running rate, the pause's own last changes (the
    // throttle let go, the HUD's last send) reached the console up to four slow frames into the pause, and on the suite's
    // software renderer that drew once more after the phone check's three settling frames
    if (held && painters.length) { for (const p of painters) p.update(dash, !high); hT.main = 0; hT.con = 0; dashT = 0; }
    else if (hyper) {
      hT.main += dt; hT.con += dt;
      if (hT.main >= dashEvery) { hT.main = 0; painters[0].update(dash, !high); }
      else if (hT.con >= dashEvery * 2) { hT.con = 0; painters[1].update(dash, !high); }
    } else if (painters.length && (dashT += dt) >= dashStep) { dashT = 0; painters[dashI].update(dash, !high); dashI = (dashI + 1) % painters.length; }
    rpmShown += (rpm - rpmShown) * Math.min(1, dt * 8);
    setNeedle(rpmShown + Math.sin(flutter * 23) * 12 + Math.sin(flutter * 7.3) * 18);
  };
  group.userData.materials = mats;
  // (the cars and cabins at night, 2026-12-07) the cabin's own faint light after dusk on the realistic looks: the
  // displays' spill from ahead of the driver at the gauges' height, on the trim only (cabin-light.ts; off but from the
  // seat at night). Not on the outside's materials (the paint, the lamps, the glass), the cabin's carbon excepted
  group.userData.cabinFillAt = eye.clone().add(v3(0.15, -0.2, -0.65));
  group.userData.cabinFill = CABIN_FILL_NIGHT;
  group.userData.cabinTint = CABIN_FILL_NIGHT.color.clone().lerp(new THREE.Color(T.disp), 0.25);
  if (scar) group.userData.cabinOcc = 0;   // (the Rovente's bronze mirrors its own picture of the cabin, scarlatta-cabin.ts: no cut on top of it)
  if (hyper) group.userData.cabinDayK = scar ? 0.5 : 0.6;   // (the hypercar's white panels and the Rovente's oxblood leather read at the start: under the wheel 26 and 60 where the Rossinis' was 3)
  group.userData.cabinDay = CABIN_DAY_LEVEL;   // (the cabin's daylight levels, for the probes and the render check)
  cabinFill(group, new Set(Object.values(ext).filter((m) => m !== mats.carbon)));
  return { group, wheel: wheelMount, update, setInstruments, rearView, mirrors, gaugeAt, door: doorGroup, emblem };
}
