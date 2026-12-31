// The OC Halo's body (owner-refs/oc-ultra-master-2026-12-16/.../vehicles/hover/art/OC_Halo.png and Halo_Coast_Drive.png;
// owner-refs/briefs/prize-cars-2026-12-21.md build 2), in the donor's frame: x right, y up, the nose at -z.
//
// THE DONOR IS THE VELA E. Measured (preview/car.ts buildCar, the painted shell; preview/car-shape.ts; game/cars.ts):
//   car            length z            half-width  roof   seat offset        how a player gets it
//   Rossini GT     -2.298 .. 2.300     0.982       1.316  none               the first car, a petrol V8
//   Folata         -2.116 .. 2.100     0.936       1.306  none               50 miles, 38 cm shorter
//   Tempesta       -2.420 .. 2.360     1.011       1.307  none               cases; the OC Vespera's donor already
//   Vela E         -2.356 .. 2.400     0.990       1.313  none               300 miles; ELECTRIC, the longest wheelbase (2.80 m)
//   OC Hypercar    -2.392 .. 2.290     1.034       1.121  0.10, -0.15, -0.10 paid; roof 19 cm too low for this canopy
//   Rovente        -2.429 .. 2.290     1.034       1.121  0.125, -0.15, -0.1 paid
// The Halo is a long quiet coupe with no engine to hear and a tall glass canopy: the Vela E is the one electric car, the
// longest of the earnable ones, its seat and eye are the shared ones (preview/spec.ts EYE), and a player earns it by
// driving. Its row in cars.ts, its physics and its collision box (2.30 by 0.99 m half) are untouched.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { basis, clamp, curve, Kit, latheGeo, mat, tubeGeo, type V3 } from '../preview/car-kit';
import { cut, facing, gridGeo, loop, mirrored, net, Raster, rim, spline, two, type CutLine, type Field, type P2, type Pt } from './surf';
import { tone, plateUV, type Cell } from './halo-mats';
import { type Steps } from '../onfoot/engine/slices';
import { POD, podFrame, podRim } from './halo-parts';
import { EYE, WHEEL_AT, WHEEL_TILT } from '../preview/spec';

export const HALO = 'oc_halo';
export const DONOR = 'vela-e' as const;
/** the driver's seat, eye and yoke: the Vela E's own, which are the shared driver's (metres, the car's frame) */
export const SEAT = { eye: EYE, x: EYE.x, hip: [EYE.x, 0.45, 0.16] as const, yoke: WHEEL_AT, tilt: WHEEL_TILT };
/** How it stands. The body is drawn where it FLOATS: at y 0 the keel is `keel` above the road and the skids' soles `sole`,
 *  so the eye is the donor's while driving. `parked` is the body group's y once it has settled: soles on the ground
 *  (2 mm clear), the keel 37 mm up. `bob` is the soft bob's largest swing either way (none with reduced motion) */
export const HOVER = { keel: 0.185, sole: 0.15, float: 0, parked: -0.148, bob: 0.012, settle: 1.0, lift: 1.2 } as const;
/** The room, for the cockpit and the cabin seen through the glass alike. The canopy is one arc of glass: its height over
 *  the middle is canY(0, z), its foot runs at `belt`. The windscreen's foot, its header, the driver's door glass's ends;
 *  the dash's top and face, the one line of light from door to door, and the clear pane that carries the digits */
export const ROOM = {
  belt: 0.85, halfW: 0.8, floor: 0.3, roof: 1.335, screenFoot: -1.22, header: -0.3, doorGlass: [-0.86, 0.5],
  dash: { top: 0.852, faceZ: -0.62, halfW: 0.7, lineY: 0.806 }, pane: { at: [-0.37, 0.925, -0.73], w: 0.27, h: 0.085, tilt: -0.22 },
} as const;

// ------------------------------------------------------------------------------------------------ the skin
// One smooth skin (surf.ts net), a tube from the nose's opening to the tail's: its first row IS the rounded opening the
// ring of light sits in, its last row the tail's, and everything else is cut from it: the canopy's opening, the bright
// line and the champagne one, the bonnet, the lid and the doors, the plate's recess and the four lift wells below.

export const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
export const SIDES = [-1, 1] as const;
export const lin = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);
export const sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const smax = (a: number, b: number, k: number) => { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return a + (b - a) * h + k * h * (1 - h); };

const NOSE = -2.375, TAIL = 2.375;
// the faces' plan and lean: bowed back toward the corners, the nose leaning back a little, the tail tucking under
const bowN = (x: number) => 0.15 * Math.pow(Math.min(1.1, Math.abs(x) / 0.9), 2.5), bowT = (x: number) => 0.17 * Math.pow(Math.min(1.1, Math.abs(x) / 0.9), 2.4);
const leanN = (y: number) => 0.13 * (y - 0.44) + 1.05 * Math.max(0, 0.4 - y), leanT = (y: number) => 0.2 * (0.74 - y) + 0.42 * Math.max(0, 0.4 - y);
/** the nose's and the tail's faces: z at (x, y). The ring, the pane and everything behind them are laid from these */
export const noseZ = (x: number, y: number) => NOSE + bowN(x) + leanN(y);
export const tailZ = (x: number, y: number) => TAIL - bowT(x) - leanT(y);
const warp = (p: Pt): Pt => {
  const f = 1 - sm(-2.32, -1.35, p[2]), r = sm(1.35, 2.32, p[2]);
  return [p[0], p[1], p[2] + f * (bowN(p[0]) + leanN(p[1])) - r * (bowT(p[0]) + leanT(p[1]))];
};
// the section's numbers along the car
const Tc = curve([[-2.4, .775], [-2.2, .822], [-1.9, .862], [-1.5, .893], [-1.2, .9], [-.8, .87], [-.2, .845], [.4, .85], [1, .872], [1.5, .885], [1.85, .876], [2.15, .84], [2.4, .775]]);      // the middle
const Cc = curve([[-2.4, .77], [-2.2, .83], [-1.9, .88], [-1.45, .912], [-1, .895], [-.5, .862], [0, .85], [.5, .862], [1, .892], [1.4, .905], [1.8, .888], [2.15, .84], [2.4, .77]]);            // the fenders' crest
const Wc = curve([[-2.4, .925], [-2.1, .972], [-1.75, 1.003], [-1.4, 1.015], [-.95, 1.004], [-.4, .985], [.1, .982], [.6, .995], [1.05, 1.012], [1.4, 1.018], [1.8, .998], [2.15, .952], [2.4, .895]]);
export const lineY = curve([[-2.4, .386], [-2, .362], [-1.4, .343], [-.5, .334], [.5, .336], [1.4, .35], [2, .374], [2.4, .402]]);      // the bright line, a long shallow bow
const Kc = curve([[-2.4, .262], [-2.1, .222], [-1.75, .194], [-1.3, .185], [1.3, .185], [1.75, .196], [2.1, .215], [2.4, .235]]);
const section = (z: number): P2[] => {
  const t = Tc(z), c = Cc(z), w = Wc(z), l = lineY(z), k = Kc(z), q = .017 * Math.exp(-(((z + .1) / .75) ** 2));   // (q: the flank drawn in between the fenders)
  return [[0, t], [.22, t], [.46, t + (c - t) * .15], [.68, c - .002], [w * .88, c - .006], [w * .984, c - .056], [w * 1.004 - q * .1, c - .17], [w * 1.004 - q, l + .215], [w * .994 - q * .9, l + .1], [w * .962, l + .005], [w * .885, l - .085], [w * .73, k + .018], [.46, k], [.2, k], [0, k]];
};
const opening = (x1: number, y0: number, y1: number, r: number): P2[] => [[0, y1], [.22, y1], [.46, y1], [x1 - r * 1.35, y1], [x1 - r * .3, y1 - r * .06], [x1, y1 - r * .62], [x1 + .004, (y0 + y1) / 2 + .045], [x1 + .004, (y0 + y1) / 2 - .045], [x1, y0 + r * .62], [x1 - r * .3, y0 + r * .06], [x1 - r * 1.35, y0], [x1 * .72, y0], [.38, y0], [.18, y0], [0, y0]];
const OPEN_N = opening(.815, .452, .742, .115), OPEN_T = opening(.795, .476, .728, .105);
const NET: Pt[][] = (() => {
  const rows: Pt[][] = [], turn = [0, .2, .52, .82, .98];
  const cap = (O: P2[], z0: number, dir: number, deep: number) => turn.map((t) => { const z = z0 + dir * deep * (1 - Math.sqrt(1 - t * t)), s = section(z0 + dir * deep * (.35 + .65 * t)); return O.map((o, i): Pt => [o[0] + (s[i][0] - o[0]) * t, o[1] + (s[i][1] - o[1]) * t, z - (t > .1 && t < .4 ? dir * .006 : 0)]); });
  rows.push(...cap(OPEN_N, NOSE, 1, .2));
  for (const z of [-2.02, -1.8, -1.55, -1.3, -1.02, -.7, -.35, 0, .35, .7, 1.02, 1.3, 1.55, 1.8, 2.02]) rows.push(section(z).map(([x, y]): Pt => [x, y, z]));
  rows.push(...cap(OPEN_T, TAIL, -1, .2).reverse());
  return rows.map((r) => r.map(warp));
})();
const S = net(NET);

// ------------------------------------------------------------------------------------------------ the canopy: one arc
const CZ0 = -1.46, CZ1 = 2.06, CB = .72, CP = 2.35;
const CR = curve([[-1.46, .72], [-1.24, .875], [-1, 1.02], [-.72, 1.16], [-.42, 1.264], [-.1, 1.322], [.2, 1.336], [.5, 1.324], [.8, 1.285], [1.1, 1.216], [1.4, 1.115], [1.68, .985], [1.88, .868], [2.06, .72]]);
const CG = curve([[-1.46, .42], [-1.24, .64], [-1, .738], [-.6, .797], [-.1, .812], [.3, .806], [.7, .78], [1.1, .728], [1.5, .64], [1.8, .52], [2.06, .3]]);
/** the glass's height at (x, z), or far below outside it */
export const canY = (x: number, z: number) => {
  if (z <= CZ0 || z >= CZ1) return -9;
  const a = Math.abs(x) / CG(z); if (a >= 1) return -9;
  return CB + (CR(z) - CB) * Math.pow(1 - Math.pow(a, CP), 1 / CP);
};
/** the glass's half-width at (y, z) */
export const canX = (y: number, z: number) => { const a = clamp((y - CB) / Math.max(1e-6, CR(z) - CB), 0, 1); return CG(z) * Math.pow(1 - Math.pow(a, CP), 1 / CP); };
const canS = (p: V3) => { const h = Math.max(1e-6, CR(p.z) - CB), y = clamp((p.y - CB) / h, 0, 1), x = clamp(Math.abs(p.x) / CG(p.z), 0, 1); return Math.atan2(Math.pow(y, CP / 2), Math.pow(x, CP / 2)) / (Math.PI / 2); };
export const canPt = (th: number, z: number) => { const c = Math.cos(th), s = Math.sin(th); return v(Math.sign(c) * CG(z) * Math.pow(Math.abs(c), 2 / CP), CB + (CR(z) - CB) * Math.pow(Math.max(0, s), 2 / CP), z); };
/** the rail over the doors (the share of the way from the belt to the top), and the pillars' lines along it */
export const CANT = .57;
export const zA = (s: number) => -.99 + .66 * sm(.05, .66, s) + .04 * s;
const zB = (s: number) => .52 - .1 * clamp((s - .1) / .46, 0, 1.2);

// ------------------------------------------------------------------------------------------------ the cuts
const DOOR = { front: (y: number) => -.9 + .03 * sm(.35, .85, y), rear: (y: number) => .5 + .03 * sm(.35, .85, y), foot: (z: number) => lineY(z) + .0155 };
/** the doorway's rear edge at the belt: where the way out of the seat passes it (atelier.ts BodyRow.doorRear) */
export const DOOR_REAR = DOOR.rear(.9);
const doorSkin: Field = (p) => (Math.abs(p.x) < .55 || p.y < .3 ? 1 : smax(smax(DOOR.front(p.y) - p.z, p.z - DOOR.rear(p.y), .05), DOOR.foot(p.z) - p.y, .09));
const doorGlass: Field = (p) => { const s = canS(p); return smax(smax(zA(s) + .006 - p.z, p.z - zB(s), .03), (s - CANT) * .8, .05); };
const HOOD = loop([[-.52, -2.17], [0, -2.2], [.52, -2.17], [.655, -2.08], [.69, -1.65], [.7, -1.36], [.7, -1.14], [.6, -1], [0, -.96], [-.6, -1], [-.7, -1.14], [-.7, -1.36], [-.69, -1.65], [-.655, -2.08]], []);
const LID = loop([[-.6, 1.55], [0, 1.55], [.6, 1.55], [.665, 1.8], [.665, 2.05], [.58, 2.19], [0, 2.235], [-.58, 2.19], [-.665, 2.05], [-.665, 1.8]], []);
/** the four lift wells: centre, the way each faces (down and a little out), radius */
export const LIFT = ([[-1, -1.42], [1, -1.42], [-1, 1.42], [1, 1.42]] as const).map(([s, z]) => ({ s, at: v(s * .765, .244, z), dir: v(s * .52, -.87, 0).normalize(), r: .212 }));

interface Skin { rows: V3[][]; top: Raster; side: Raster; under: Raster }
const skins = new Map<boolean, Skin>();
function skin(high: boolean): Skin {
  const had = skins.get(high); if (had) return had;
  const rows = S.grid(lin(high ? 104 : 53), lin(high ? 56 : 26));
  const o: Skin = { rows, top: new Raster(0, -2.45, 1.08, 2.45).add(rows, (p) => [p.x, p.z], (p) => p.y, (p) => p.y > .5), side: new Raster(-2.45, .15, 2.45, 1).add(rows, (p) => [p.z, p.y], (p) => p.x, (p) => p.x > .45), under: new Raster(0, -2.45, 1.08, 2.45).add(rows, (p) => [p.x, p.z], (p) => -p.y, (p) => p.y < .5) };
  skins.set(high, o);
  return o;
}
/** the skin's height at (x, z), its half-width at (z, y), its underside at (x, z) */
export const bodyTop = (x: number, z: number, high = true) => skin(high).top.at(Math.abs(x), z);
export const bodySide = (z: number, y: number, high = true) => skin(high).side.at(z, y);
export const bodyUnder = (x: number, z: number, high = true) => -skin(high).under.at(Math.abs(x), z);

// ------------------------------------------------------------------------------------------------ tools
export interface Shell { body: Kit; leaf: Record<-1 | 1, Kit>; panel: Record<-1 | 1, T.BufferGeometry | null> }
export const cell = (k: Kit, c: Cell, g: T.BufferGeometry | null, m?: T.Matrix4 | null) => tone(k, c, g, m);
export const pipe = (pts: Pt[], r: number | ((t: number) => number), n: number, segs: number, rb?: number | ((t: number) => number), up?: V3) => {
  const path = spline(pts, n), f = (q: number | ((t: number) => number)) => (i: number) => (typeof q === 'number' ? q : q(i / n));
  return tubeGeo(path, f(r), segs, { rb: rb === undefined ? undefined : f(rb), up });
};
let boxSeg = 2;
export const rbox = (w: number, h: number, d: number, r: number, seg = boxSeg) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3));
/** a lamp's uv on the lights' map: full (halo-mats.ts lightMap) */
export const full = (g: T.BufferGeometry) => setUV(g, () => [.02, .03]);
/** a copy pushed along its own normals, which it keeps (a band standing out of the skin it was cut from) */
const push = (g: T.BufferGeometry | null, d: number) => { if (!g) return g; const o = g.clone(), p = o.attributes.position, n = o.attributes.normal; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * d, p.getY(i) + n.getY(i) * d, p.getZ(i) + n.getZ(i) * d); return o; };
const only = (l: CutLine, f: (p: V3) => boolean): CutLine => ({ p: l.p, n: l.n, segs: l.segs.filter(([a, b]) => f(l.p[a]) && f(l.p[b])) });
function setUV(g: T.BufferGeometry, f: (i: number) => P2) { const n = g.attributes.position.count, a = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const q = f(i); a[i * 2] = q[0]; a[i * 2 + 1] = q[1]; } g.setAttribute('uv', new T.BufferAttribute(a, 2)); return g; }

// ------------------------------------------------------------------------------------------------ the two faces
/** the opening's outline (closed, from the top centre round by +x), drawn in by d */
function outline(end: 0 | 1, high: boolean) {
  const h = lin(high ? 64 : 24).map((t) => S.at(end, t)), pts: P2[] = [...h.map((p): P2 => [p.x, p.y]), ...h.slice(1, -1).reverse().map((p): P2 => [-p.x, p.y])], n = pts.length;
  const nor = pts.map((_p, i): P2 => { const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
  return (d: number): P2[] => pts.map((p, i) => [p[0] + nor[i][0] * d, p[1] + nor[i][1] * d]);
}
interface Face { dir: 1 | -1; z: (x: number, y: number) => number; at: (d: number) => P2[]; mid: number; half: number }
const face = (end: 0 | 1, high: boolean): Face => ({ dir: end ? 1 : -1, z: end ? tailZ : noseZ, at: outline(end, high), mid: end ? .602 : .597, half: end ? .126 : .145 });
/** a band round the opening through [drawn in, set back] pairs; pick keeps a part of the way round (its points in order) */
function band(F: Face, prof: [number, number][], pick?: (p: P2) => boolean) {
  const loops = prof.map(([d]) => F.at(d)), n = loops[0].length, ids: number[] = [];
  if (pick) { const s = loops[0].findIndex((p, i) => pick(p) && !pick(loops[0][(i + n - 1) % n])); for (let i = 0; i < n && pick(loops[0][(s + i) % n]); i++) ids.push((s + i) % n); } else for (let i = 0; i <= n; i++) ids.push(i % n);
  const rows = prof.map(([, back], j) => ids.map((i) => { const [x, y] = loops[j][i]; return v(x, y, F.z(x, y) - F.dir * back); }));
  // (every band runs from its outer edge in, so one flat strip tells which way they all face)
  const flat = gridGeo([0, .01].map((d) => { const o = F.at(d); return [0, 1, 2].map((i) => v(o[i][0], o[i][1], 0)); }));
  return gridGeo(rows, { flip: flat.attributes.normal.getZ(0) * F.dir < 0 });
}
/** a sheet across the opening, drawn in by d and set back; bulge: the middle's own set back on top */
function sheet(F: Face, d: number, back: number, high: boolean, bulge = 0) {
  const O = F.at(d), half = O.slice(0, O.length / 2 + 1), nx = high ? 40 : 14, ny = high ? 8 : 4;
  // (columns across: the outline's own top and bottom at each x)
  const xm = Math.max(...half.map((p) => p[0])) - 1e-4, yAt = (x: number, up: boolean) => { let b: number | null = null; for (let i = 0; i + 1 < half.length; i++) { const p = half[i], q = half[i + 1]; if ((p[0] - x) * (q[0] - x) <= 0 && p[0] !== q[0]) { const y = p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0]); if (b === null || (up ? y > b : y < b)) b = y; } } return b ?? F.mid; };
  const rows = lin(nx).map((t) => { const u = 2 * t - 1, x = xm * (u < 0 ? -1 : 1) * Math.max(1e-6, 1 - Math.pow(1 - Math.abs(u), 1.7)), y1 = yAt(Math.abs(x), true), y0 = yAt(Math.abs(x), false); return lin(ny).map((q) => { const y = y0 + (y1 - y0) * q; return v(x, y, F.z(x, y) - F.dir * (back + bulge * (1 - (x / xm) ** 2))); }); });
  const g = facing(gridGeo(rows), v(0, 0, F.dir)), p = g.attributes.position;
  return setUV(g, (i) => [(p.getX(i) / xm + 1) / 2, clamp((p.getY(i) - F.mid) / (2 * F.half) + .5, 0, 1)]);
}
const RING = { in: .016, wide: .0125, back: .006 };
/** the ring of light: a bright core and the soft spill inside it (uv.x: the light's own small ramp, halo-mats.ts) */
function ringLight(F: Face, k: Kit, key: string, high: boolean) {
  const { in: a, wide: w, back: b } = RING;
  const core = band(F, high ? [[a, b + .003], [a + w * .22, b], [a + w * .5, b - .0015], [a + w * .78, b], [a + w, b + .003]] : [[a, b], [a + w, b]]), soft = band(F, [[a + w, b + .003], [a + w + .009, b + .009], [a + w + .024, b + .015]]), n = soft.attributes.position.count / 3;
  // (a tube of light behind a clear lens: full along its middle, falling to its edges, so it reads round and not as a painted band)
  const nc = core.attributes.position.count / 5; k.add(key, high ? setUV(core, (i) => [[.4, .12, .02, .12, .36][Math.floor(i / nc)], .03]) : full(core));
  k.add(key, setUV(soft, (i) => [[.52, .72, .98][Math.floor(i / n)], .03]));
}
/** our split O C monogram: two crescents (the study's, hoverStudy.ts signature), its middle at (0, y) on a face */
function monogram(k: Kit, F: Face, y: number, back: number, high: boolean, size = 1) {
  for (const x of [-.061, .061]) {
    // the O split by one slanted cut, the C open to the right
    const a0 = x < 0 ? .36 : .27, a1 = x < 0 ? 1.86 : 1.46, n = high ? 34 : 14, path = lin(n).map((t) => { const p = (a0 + t * a1) * Math.PI, px = (x + .05 * Math.cos(p) + .008 * Math.sin(p)) * size, py = y + .036 * Math.sin(p) * size; return v(F.dir * px, py, F.z(px, py) - F.dir * back); });
    // (a chisel section: broad where the letter's side is, fine at its ends, as a drawn O and C are)
    const tube = (d: number) => tubeGeo(path.map((p) => p.clone().add(v(0, 0, F.dir * d))), (i) => (.0028 + .0058 * Math.abs(Math.cos((a0 + (i / n) * a1) * Math.PI))) * size, high ? 8 : 5, { rb: () => .0045 * size, up: v(1, 0, 0) });
    cell(k, 'chrome', tube(0));
    // (lit with the slow light behind it, so the letters still read at night)
    if (high || F.dir < 0) k.add(F.dir < 0 ? 'slow' : 'tailSlow', full(tube(.0006)));
  }
}
function faces(k: Kit, high: boolean) {
  for (const end of [0, 1] as const) {
    const F = face(end, high), nose = end === 0, deep = nose ? .15 : .12;
    // the lip, the ring's seat, the wall behind the pane, the chamber's far wall
    cell(k, 'bright', (band(F, [[-.0015, -.001], [.004, -.0025], [.0065, .003]])));
    cell(k, 'black', (band(F, [[.0055, .003], [.011, .014], [.032, .016], [.056, .024], [.07, .03]])));
    ringLight(F, k, nose ? 'ring' : 'tail', high);
    k.add('smoke', sheet(F, .05, .022, high));
    cell(k, 'black', (band(F, [[.05, .026], [.062, .05], [.085, deep]])));
    cell(k, nose ? 'chamber' : 'chamberRed', sheet(F, .08, deep, high, .02));
    // the slow light: a low horizon that glows at the back of the chamber (its map is halo-mats.ts's)
    { const g = sheet(F, .088, deep - .004, high, .02), a = g.attributes.uv; k.add(nose ? 'slow' : 'tailSlow', setUV(g, (i) => [a.getX(i), .14 + .85 * a.getY(i)])); }
    monogram(k, F, F.mid + .002, .014, high, nose ? .95 : .86);
    // (standing on two pins, so it has a shadow gap to the pane)
    for (const s of SIDES) {
      if (nose) for (const [i, x] of [.49, .585, .675].entries()) {
        // the headlamps: three clear lenses in bright barrels, deep behind the pane
        const y = F.mid, r = .031 - .002 * i, m = mat(s * x, y, F.z(x, y) + .062, 0, Math.PI, 0), n = high ? 30 : 10;
        cell(k, 'graphite', two(latheGeo([[r * 1.42, -.05], [r * 1.42, .012], [r * 1.3, .02], [r * 1.16, .012], [r * 1.08, -.004]], n, 'z')), m);
        cell(k, 'bright', two(latheGeo([[r * 1.3, .0205], [r * 1.24, .0225], [r * 1.18, .019]], n, 'z')), m);
        // (the light stands in the middle of its lens and falls away to the barrel, with the lens's own thin rim lit)
        { const g = facing(latheGeo(high ? [[.0001, .012], [r * .34, .0108], [r * .5, .0095], [r * .8, .004], [r * .97, -.002], [r * 1.09, -.005]] : [[.0001, .01], [r * 1.09, -.004]], n, 'z'), v(0, 0, 1)), q = g.attributes.position; k.add('head', setUV(g, (j) => { const e = Math.hypot(q.getX(j), q.getY(j)) / r; return [!high ? .02 : e < .4 ? .02 : e < .6 ? .2 : e < .9 ? .52 : e < 1.02 ? .34 : .7, .03]; }), m); }
      }
      // the turn signals: the ring's own ends, amber over it
      k.add(s < 0 ? 'sigL' : 'sigR', full(band(F, [[RING.in - .003, .002], [RING.in + RING.wide * .5, -.001], [RING.in + RING.wide + .004, .003]], (p) => p[0] * s > .6)));
    }
    if (!nose) {
      // the brakes: one long bar across the chamber; reverse: a white blade low at each side
      const rows = (y0: number, y1: number, x0: number, x1: number, back: number) => lin(high ? 40 : 12).map((t) => { const x = x0 + (x1 - x0) * t; return lin(2).map((q) => { const y = y0 + (y1 - y0) * q; return v(x, y, F.z(x, y) - F.dir * (back - .006 * (1 - (2 * q - 1) ** 2))); }); });
      k.add('brake', full(facing(gridGeo(rows(F.mid + .036, F.mid + .048, -.58, .58, .042)), v(0, 0, 1))));
      for (const s of SIDES) k.add('reverse', full(facing(gridGeo(rows(F.mid - .05, F.mid - .034, s * .3, s * .56, .042)), v(0, 0, 1))));
      cell(k, 'rubyDark', facing(gridGeo(rows(F.mid + .032, F.mid + .052, -.59, .59, .05)), v(0, 0, 1)));
      for (const s of SIDES) cell(k, 'graphite', facing(gridGeo(rows(F.mid - .054, F.mid - .03, s * .29, s * .57, .05)), v(0, 0, 1)));
    }
  }
}

// ------------------------------------------------------------------------------------------------ the shell
/** how far the door's card stands in from its skin at a height: the leaf's edges are closed out to it */
export const cardIn = (y: number) => .095 - .035 * T.MathUtils.smoothstep(y, .5, .8);
const inward = (d: number) => (_p: V3, n: V3) => v(-n.x, -n.y, -n.z * .4).normalize().multiplyScalar(d);
/** the boxes' own detail, set again after every pause: a car of the other detail may have been built in it */
export const boxes = (high: boolean) => { boxSeg = high ? 2 : 1; };
export function* shellSteps(high: boolean): Steps<Shell> {
  const rest = function* (): Steps { yield; boxes(high); };
  boxes(high);
  const K = skin(high), body = new Kit(), leaf = { [-1]: new Kit(), 1: new Kit() } as Record<-1 | 1, Kit>, panel = { [-1]: null, 1: null } as Shell['panel'];
  const gap = high ? .0045 : .006;
  yield* rest();
  let g: T.BufferGeometry | null = gridGeo(mirrored(K.rows));
  g = cut(g, (p) => (p.y > .7 && p.z > CZ0 && p.z < CZ1 ? p.y + .012 - canY(p.x, p.z) : 1)).outside;
  yield* rest();
  // --- the bright line parts the silver from the dark hull
  // (a band is two single cuts, each an exact line whatever the grid's size)
  const LW = .0115, low = cut(g, (p) => p.y - lineY(p.z) + LW), high1 = cut(low.outside, (p) => p.y - lineY(p.z) - LW), hull = low.inside;
  cell(body, 'bright', push(high1.inside, .0035));
  for (const l of [low.line, high1.line]) cell(body, 'bright', rim(l, (_p, n) => n.clone().multiplyScalar(.0035)));
  // --- a panel cut out of the silver: its seat on the body turned in, the panel itself set in by the gap
  const lift = (s: T.BufferGeometry | null, f: Field) => {
    const c = cut(s, f), p = cut(c.inside, (q) => f(q) + gap);
    cell(body, 'matt', rim(c.line, inward(.03)));
    return { rest: c.outside, panel: p.inside, line: p.line };
  };
  const hoodF: Field = (p) => (p.y < .72 || p.z > -.9 ? 1 : HOOD.sd(p.x, p.z)), lidF: Field = (p) => (p.y < .72 || p.z < 1.4 ? 1 : LID.sd(p.x, p.z));
  // (each piece carries how near its own cut edge is, 1 at the edge to 0 at 0.8 m: the paint keeps the gaps whole lines from afar)
  const seam = (s: T.BufferGeometry, d: Field) => { const q = s.attributes.position, p = v(0, 0, 0); return s.setAttribute('seam', new T.BufferAttribute(Float32Array.from({ length: q.count }, (_, i) => Math.max(0, 1 - Math.max(0, d(p.fromBufferAttribute(q as T.BufferAttribute, i))) / .8)), 1)); };
  // (a panel's own turned-in edge, `d` deep: its first few millimetres are a dark seal, `seam` 2 at the edge down to 1, or the silver in the gap broke its line into dashes)
  const seal = (e: T.BufferGeometry | null, d: number) => e?.setAttribute('seam', new T.BufferAttribute(Float32Array.from({ length: e.attributes.position.count }, (_, i) => (i % 2 ? 2 - d / .8 : 2)), 1)) ?? null;
  yield* rest();
  const hood = lift(high1.outside, hoodF);
  yield* rest();
  const lid = lift(hood.rest, lidF);
  yield* rest();
  for (const [p, f] of [[hood, hoodF], [lid, lidF]] as const) { if (p.panel) body.add('paint', seam(p.panel, (q) => -gap - f(q))); body.add('paint', seal(rim(p.line, inward(.012)), .012)!); }
  yield* rest();
  const door = lift(lid.rest, doorSkin);
  yield* rest();
  // (the champagne line along the shoulder is in the paint itself: halo-mats.ts CHAMPAGNE)
  if (door.rest) body.add('paint', seam(door.rest, (p) => Math.min(hoodF(p), lidF(p), doorSkin(p))));
  for (const s of SIDES) {
    yield* rest();
    const mine = cut(door.panel, (p) => -p.x * s).inside; panel[s] = mine;
    if (mine) leaf[s].add('paint', seam(mine.clone(), (p) => -gap - doorSkin(p)));
    const r = seal(rim(only(door.line, (p) => p.x * s > 0), inward(.034)), .034); if (r) leaf[s].add('paint', r);
    cell(leaf[s], 'graphite', rim(only(door.line, (p) => p.x * s > 0), (p) => v(-s * cardIn(p.y) * (1 - .7 * T.MathUtils.smoothstep(p.y, .76, .84)), p.y < .42 ? .006 : 0, 0)));
    // the flush handle: a bright blade in its own shallow pocket
    const hz = .335, hy = .672, hx = K.side.at(hz, hy), hm = mat(s * (hx + .0005), hy, hz, 0, 0, s * .06);
    cell(leaf[s], 'black', rbox(.004, .03, .2, .0015, 1), hm);
    cell(leaf[s], 'bright', rbox(.011, .017, .188, .005), hm);
  }
  // --- the canopy
  const nz = high ? 78 : 33, nt = high ? 48 : 22;
  yield* rest();
  const can = gridGeo(lin(nz).map((t) => { const z = CZ0 + (CZ1 - CZ0) * t; return lin(nt).map((q) => canPt(Math.PI * (1 - q), z)); }));
  const foot = (p: V3) => K.top.at(Math.abs(p.x), p.z);
  const glass = cut(can, (p) => p.y - Math.max(CB + .004, foot(p) - .018)).outside;
  // the dark lines printed on the glass: the pillars, the rails over the doors that run on to the tail, the hem
  type Line = [f: Field, half: number, where: Field];
  const LINES: Line[] = [
    [(p) => p.z - zA(canS(p)) + .008, .017, () => -1], [(p) => (canS(p) - CANT) * .9, .0125, (p) => zA(canS(p)) - p.z],
    [(p) => p.z - zB(canS(p)) - .014, .019, (p) => canS(p) - CANT], [(p) => p.z - .74 + .12 * (canS(p) - 1) ** 2, .012, (p) => CANT - canS(p)],
  ];
  // (each line is two exact cuts of the whole pane, then trimmed to where it runs)
  const split = function* (geo: T.BufferGeometry | null, k: Kit): Steps {
    yield* rest();
    const hem = cut(geo, (p) => p.y - foot(p) - .03), bead = cut(hem.inside, (p) => p.y - foot(p) - .0055); cell(k, 'black', bead.outside);
    // (a bright bead where the glass meets the silver)
    cell(k, 'bright', push(bead.inside, .0035)); cell(k, 'bright', rim(bead.line, (_p, n) => n.clone().multiplyScalar(.0035)));
    let open = [hem.outside];
    for (const [f, w, where] of LINES) {
      yield* rest();
      const next: (T.BufferGeometry | null)[] = [];
      for (const o of open) { const a = cut(o, (p) => f(p) - w), b = cut(a.inside, (p) => f(p) + w), c = cut(b.outside, where); cell(k, 'black', c.inside); next.push(a.outside, b.inside, c.outside); }
      open = next.filter(Boolean);
    }
    yield* rest();
    // (the roof between the header and the back glass is the darker pane)
    for (const o of open) { const r = cut(o, (p) => (canS(p) > CANT && p.z > zA(canS(p)) - .008 && p.z < .74 ? -1 : 1)); if (r.inside) k.add('smoke', r.inside); if (r.outside) k.add('glass', r.outside); }
  };
  const dc = cut(glass, doorGlass), dl = cut(dc.inside, (p) => doorGlass(p) + gap * .8);
  yield* split(dc.outside, body);
  cell(body, 'matt', rim(dc.line, (_p, n) => n.clone().multiplyScalar(-.026)));
  for (const s of SIDES) {
    yield* split(cut(dl.inside, (p) => -p.x * s).inside, leaf[s]);
    // (the pane's cut edge: 9 mm of glass, its green-grey seen when the door is open)
    cell(leaf[s], 'glassEdge', rim(only(dl.line, (p) => p.x * s > 0), (_p, n) => n.clone().multiplyScalar(-.009)));
  }
  // the seal round the glass's foot, on the skin
  yield* rest();
  faces(body, high);
  yield* rest();
  yield* under(body, K, hull, high, rest);
  yield* rest();
  trims(leaf, K, high);
  return { body, leaf, panel };
}

// ------------------------------------------------------------------------------------------------ what a floating car shows
function* under(k: Kit, K: Skin, hull: T.BufferGeometry | null, high: boolean, rest: () => Steps): Steps {
  let h = hull;
  // the plate's recess in the hull's tail
  const pr = cut(h, (p) => (p.z < 1.9 ? 1 : Math.hypot(Math.max(0, Math.abs(p.x) - .185), Math.max(0, Math.abs(p.y - PLATE.y) - .032)) - .02));
  h = pr.outside;
  cell(k, 'matt', rim(pr.line, (p) => v(0, 0, PLATE.z + (p.y - PLATE.y) * Math.tan(PLATE.tilt) - .012 - p.z)));
  cell(k, 'black', rbox(.44, .12, .008, .003, 1), mat(0, PLATE.y, PLATE.z - .012, PLATE.tilt));
  k.add('print', plateUV(new T.PlaneGeometry(.36, .085)), mat(0, PLATE.y, PLATE.z, PLATE.tilt));
  for (const s of SIDES) cell(k, 'bright', rbox(.05, .006, .012, .002, 1), mat(s * .11, PLATE.y + .049, PLATE.z + .004, PLATE.tilt));
  // the four wells
  for (const L of LIFT) {
    yield* rest();
    const e1 = v(0, 0, 1), e2 = L.dir.clone().cross(e1).normalize(), rel = v(0, 0, 0);
    const c = cut(h, (p) => { rel.copy(p).sub(L.at); if (p.y > .36 || Math.abs(rel.z) > .4 || p.x * L.s < .2) return 1; return Math.hypot(rel.dot(e1), rel.dot(e2)) - L.r; });
    h = c.outside;
    const M = basis(L.at, e2.clone().cross(L.dir), e2, L.dir), n = high ? 42 : 18;
    cell(k, 'graphite', rim(c.line, (p) => { const d = rel.copy(p).sub(L.at).dot(L.dir); return L.dir.clone().multiplyScalar(-.03 - d); }));
    // the bright bead along the well's own edge on the hull
    const edge = lin(n).map((t) => { const a = t * Math.PI * 2, p = L.at.clone().addScaledVector(e1, Math.cos(a) * L.r).addScaledVector(e2, Math.sin(a) * L.r); for (let i = 0; i < 6; i++) { const y = -K.under.at(Math.abs(p.x), p.z); p.addScaledVector(L.dir, (p.y - y) * .8); } return p; });
    cell(k, 'bright', tubeGeo(edge, () => .0045, high ? 8 : 4));
    // the drum: stepped rings down to the hub; between them the vanes; the light: a ring at the mouth and the core
    const r = L.r, add = (c2: Cell, pr2: [number, number][]) => cell(k, c2, two(latheGeo(pr2, n, 'z')), M);
    add('graphite', [[r + .002, -.028], [r - .018, -.03], [r - .024, -.038], [r - .05, -.04], [r - .056, -.034]]);
    add('hull', [[r - .056, -.034], [r - .064, -.05], [r - .066, -.115]]);
    add('matt', [[r - .064, -.112], [.0001, -.118]]);
    k.add('lift', full(facing(latheGeo(high ? [[r - .0475, -.036], [r - .043, -.0315], [r - .035, -.0295], [r - .027, -.0315], [r - .0235, -.036]].map((q): [number, number] => [q[0], q[1] + .006]) : [[r - .046, -.03], [r - .025, -.03]], n, 'z'), v(0, 0, 1))), M);
    add('bright', [[.086, -.03], [.08, -.024], [.07, -.026], [.066, -.034], [.066, -.1]]);
    k.add('lift', full(facing(latheGeo(high ? [[.0001, -.03], [.03, -.031], [.052, -.038], [.0665, -.05]] : [[.0001, -.04], [.0665, -.05]], high ? 36 : 14, 'z'), v(0, 0, 1))), M);
    for (let i = 0, nv = high ? 15 : 7; i < nv; i++) {
      const a0 = (i / nv) * Math.PI * 2, rows = lin(high ? 6 : 2).map((t) => { const rr = .084 + (r - .066 - .084) * t, a = a0 + .5 * t, pitch = .5 - .18 * t, w = .038 + .016 * t; return [-1, 0, 1].map((q) => v(Math.cos(a) * rr - Math.sin(a) * q * w * .5 * Math.cos(pitch), Math.sin(a) * rr + Math.cos(a) * q * w * .5 * Math.cos(pitch), -.066 + q * w * .5 * Math.sin(pitch) + .003 * (1 - q * q))); });
      cell(k, 'steel', two(gridGeo(rows)), M);
    }
  }
  yield* rest();
  cell(k, 'hull', h);
  // the keel's own line: a shallow raised spine and a hatch either side of it, so the belly is a finished panel
  cell(k, 'graphite', pipe([[0, Kc(-1.95) + .004, -1.86], [0, .184, -1.5], [0, .182, 0], [0, .184, 1.5], [0, Kc(1.95) + .006, 1.86]], (t) => .03 * Math.sin(Math.PI * clamp(t, .02, .98)) ** .4, high ? 40 : 10, high ? 10 : 6, .006, v(1, 0, 0)));
  // two hatches in the belly, each a fine seam with a bright quarter-turn catch at its corners
  for (const [z0, z1] of [[-1.05, -.12], [.12, 1.05]]) {
    const w = .2, r = .05, P: P2[] = [[-w + r, z0], [0, z0], [w - r, z0], [w, z0 + r], [w, (z0 + z1) / 2], [w, z1 - r], [w - r, z1], [0, z1], [-w + r, z1], [-w, z1 - r], [-w, (z0 + z1) / 2], [-w, z0 + r], [-w + r, z0], [0, z0]];
    cell(k, 'matt', pipe(P.map(([x, z]): Pt => [x, .1845, z]), .004, high ? 40 : 12, 3, .002, v(1, 0, 0)));
    if (high) for (const x of [-w + .045, w - .045]) for (const z of [z0 + .045, z1 - .045]) cell(k, 'steel', new T.CylinderGeometry(.011, .011, .004, 14), mat(x, .1835, z));
  }
  // the two skids: a slim runner each, curled up at both ends, on two bladed feet; bright along the outer edge
  for (const s of SIDES) {
    const x = s * SKID.x, y = HOVER.sole + .011, run: Pt[] = [[x, .19, -1.32], [x, .172, -1.25], [x, y, -1.13], [x, y, -.6], [x, y, 0], [x, y, .6], [x, y, 1.13], [x, .172, 1.25], [x, .19, 1.32]];
    const end = (t: number) => Math.min(1, Math.min(t, 1 - t) / .035 + .02) ** .5;
    cell(k, 'graphite', pipe(run, (t) => .021 * end(t), high ? 60 : 12, high ? 12 : 6, (t) => .011 * end(t), v(1, 0, 0)));
    cell(k, 'bright', pipe(run.map(([a, b, c]): Pt => [a + s * .0195, b + .001, c]), .0032, high ? 60 : 12, high ? 6 : 4));
    for (const z of [-.78, .78]) cell(k, 'graphite', facing2(gridGeo(lin(high ? 8 : 3).map((t) => Array.from({ length: high ? 17 : 9 }, (_, j, ) => { const a = (j / (high ? 16 : 8)) * Math.PI * 2, f = 1 + .7 * (1 - t) ** 3 + .5 * t ** 4; return v(x + Math.cos(a) * .009 * f, y + .042 * (1 - t) - .002, z + Math.sin(a) * .085 * f); })))));
  }
}
const facing2 = (g: T.BufferGeometry) => two(g);
export const SKID = { x: .335, z: 1.2 };
/** the plate: its middle and its lean, in a recess of the hull's tail */
const tailHull = (y: number) => { let z = 0; for (let u = .8; u <= 1; u += .002) { const p = S.at(u, .97); if (p.y <= y) z = Math.max(z, p.z); } return z; };
const PLEAN = Math.atan((tailHull(.352) - tailHull(.284)) / .068);
export const PLATE = { y: .318, z: tailHull(.318) - .012, tilt: .8 * PLEAN };

// ------------------------------------------------------------------------------------------------ the mirrors
function trims(leaf: Record<-1 | 1, Kit>, K: Skin, high: boolean) {
  for (const s of SIDES) {
    // a small polished pod on a slim stalk out of the door's shoulder, turned to the driver as a set mirror is (the seat sees
    // this same pod, with the live glass in it: halo-parts.ts)
    const k = leaf[s], n = high ? 40 : 16, m = high ? 12 : 5, M = podFrame(s), at = (f: number, z: number, y0 = 0) => Array.from({ length: n + 1 }, (_, j) => { const [x, y] = podRim((j / n) * Math.PI * 2, f); return v(x, y + y0, z).applyMatrix4(M); });
    const rows = lin(m).map((t) => at(Math.max(.02, Math.pow(Math.sin(Math.PI * .5 * Math.min(1, t * 1.02 + .001)), .55)), -POD.d / 2 + POD.d * t, .006 * (1 - t)));
    cell(k, 'pod', two(gridGeo(rows))); const z = POD.d / 2, look = v(0, 0, 1).transformDirection(M);
    // (its lip toward the driver is the housing's own silver, a fine black line inside it round the glass: all black, it was lost against the street at night)
    cell(k, 'pod', two(gridGeo([rows[m], at(.955, z + .0025), at(.93, z + .0012)]))); cell(k, 'black', two(gridGeo([at(.93, z + .0012), at(POD.glass, z - .003)])));
    { const g = facing(gridGeo([at(POD.glass, z - .003), at(.001, z - .003)]), look), N = g.attributes.normal; for (let i = 0; i < N.count; i++) N.setXYZ(i, look.x, look.y, look.z); cell(k, 'mirror', g); }
    const st = K.top.at(.875, -.69);
    cell(k, 'pod', pipe([[s * .872, st - .012, -.7], [s * .884, st + .03, -.695], [s * .925, st + .066, -.68], [s * .985, st + .088, -.665]], (t) => .007 + .004 * Math.abs(t - .5) * 2, high ? 18 : 6, high ? 12 : 6, (t) => .024 - .006 * t, v(0, 1, 0)));
    cell(k, 'black', pipe([[s * .869, st + .0005, -.735], [s * .872, st + .001, -.7], [s * .869, st + .0005, -.665]], .02, high ? 8 : 3, high ? 10 : 5, .0035, v(1, 0, 0)));
  }
  // (no wipers: one clean pane. The first ones lay across the driver's view of the bonnet, behind the speed)
}
