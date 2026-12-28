// The OC Monarch's body (owner-refs/oc-ultra-master-2026-12-16/.../vehicles/hover/art/OC_Monarch.png and Monarch_Arrival.png;
// owner-refs/briefs/prize-cars-2026-12-21.md build 2), in the donor's frame: x right, y up, the nose at -z.
// THE DONOR IS THE VELA E, for the Halo's reasons (halo-body.ts): electric, the longest wheelbase, earned by driving. Its
// physics, its row in cars.ts and its collision box are untouched; this body keeps to its length and width and is taller.
//
// A jewel-cut box, not a soft shell: the walls are flat panes that meet at narrow rounded edges. Everything is laid over two
// surfaces with one shared walk round the car, `s` (0 the nose's middle, 10 the tail's; the knots of PLAN are the corners):
//   wall(s, l)   the body, `l` climbing from the keel (0) through the plinth and the flank to the belt and in to the glass's foot (8)
//   house(s, h)  the glasshouse, `h` 0 at the glass's foot .. 1 at the roof's edge; top(s, k) closes it with the roof
// so a pillar stands on the door's own line below it, and the bonnet's crease runs from the mask's corner to the pillar's foot.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { clamp, Kit, mat, tubeGeo, type V3 } from '../preview/car-kit';
import { EYE, WHEEL_AT, WHEEL_TILT } from '../preview/spec';
import { cut, facing, gridGeo, moved, Raster, rim, two, type CutLine, type Field, type P2 } from './surf';
import { podFrame } from './halo-parts';
import { plateUV, tone, type Cell } from './monarch-mats';

export const MONARCH = 'oc_monarch';
export const DONOR = 'vela-e' as const;
/** The Monarch's people sit higher than the donor's: from outside its cabin, its driver, the wheel and the arms are drawn this
 *  much up. The driver's own eye stays the donor's (it is where every camera, sign and mirror expects it), so the seat's
 *  view of the body is drawn as much down: from the seat both are the same car */
export const RAISE = .27;
export const SEAT = { eye: EYE, x: EYE.x, hip: [EYE.x, .45, .16] as const, wheel: WHEEL_AT, tilt: WHEEL_TILT };
/** how it stands: the keel's and the pads' height over the road while it floats; `parked` the body's y once it rests on its pads */
export const HOVER = { keel: .19, sole: .115, float: 0, parked: -.111, bob: .012, settle: 1.05, lift: 1.3 } as const;
/** the room, in the SEAT's frame (add RAISE for the car's): for the cockpit and the cabin seen through the glass alike */
export const ROOM = { belt: .9, halfW: .84, floor: .3, roof: 1.5, screenFoot: -1.12, header: -.62, doorGlass: [-.86, .46], dash: { top: .87, faceZ: -.62, halfW: .78, lineY: .8 } } as const;

export const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
export const SIDES = [-1, 1] as const;
export const lin = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);
export const sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// ------------------------------------------------------------------------------------------------ polylines with rounded corners
/** a walk along corners K(0..n-1): straight between them, each corner rounded within a share of the stretch before and after it */
function walk(n: number, K: (i: number) => V3, R: (i: number) => P2, t: number, o = new T.Vector3()): V3 {
  const i = Math.min(n - 2, Math.max(0, Math.floor(t))), f = t - i;
  const bend = (j: number, u: number) => { const [b, a] = R(j), k = K(j), p = K(j - 1).clone().lerp(k, 1 - b), q = k.clone().lerp(K(j + 1), a), w = 1 - u; return o.set(0, 0, 0).addScaledVector(p, w * w).addScaledVector(k, 2 * w * u).addScaledVector(q, u * u); };
  if (i > 0) { const a = R(i)[1]; if (f < a) return bend(i, .5 + .5 * f / a); }
  if (i + 1 < n - 1) { const b = R(i + 1)[0]; if (f > 1 - b) return bend(i + 1, .5 * (f - 1 + b) / b); }
  return o.copy(K(i)).lerp(K(i + 1), f);
}
// the plan, at the walls' widest: nose's middle, the mask's edge, the front corner's two facets, the front door's edge, the
// pillars B and C, the rear corner's facets, the tail's middle (x, z, and how far the corner is rounded, m)
const PLAN: [number, number, number][] = [[0, -2.35, 0], [.63, -2.335, .02], [.9, -2.215, .014], [.994, -1.95, .035], [1.006, -.93, .3], [1.008, .5, .3], [1.004, 1.38, .2], [.988, 1.98, .04], [.898, 2.22, .014], [.67, 2.318, .025], [0, 2.335, 0]];
// the glass's foot and the roof's edge at the same corners
const FOOT: [number, number, number][] = [[0, -1.2, 0], [.6, -1.17, .06], [.82, -1.09, .05], [.893, -.985, .04], [.908, -.88, .04], [.918, .5, .3], [.912, 1.38, .2], [.892, 1.98, .05], [.83, 2.12, .03], [.62, 2.17, .05], [0, 2.18, 0]];
const EDGE: [number, number, number][] = [[0, -.68, 0], [.57, -.66, .05], [.72, -.62, .03], [.785, -.55, .03], [.802, -.46, .04], [.82, .475, .3], [.817, 1.34, .2], [.8, 1.88, .04], [.745, 2.0, .02], [.56, 2.05, .04], [0, 2.06, 0]];
const len = (L: [number, number, number][], i: number) => Math.hypot(L[i + 1][0] - L[i][0], L[i + 1][1] - L[i][1]);
const plan = (L: [number, number, number][]) => {
  const K = L.map(([x, z]) => v(x, 0, z)), R = L.map((p, i): P2 => (i && i < L.length - 1 ? [Math.min(.45, p[2] / len(L, i - 1)), Math.min(.45, p[2] / len(L, i))] : [0, 0])), at = (s: number) => walk(L.length, (i) => K[i], (i) => R[i], s), N = K.slice(1).map((k, i) => v(k.z - K[i].z, 0, -(k.x - K[i].x)).normalize()),
    // (standing the walls in or out moves each corner along its own mitre, so a sharp corner stays one however far in it goes)
    X = K.map((_k, i) => { const a = i ? N[i - 1] : v(0, 0, -1), b = i < N.length ? N[i] : v(0, 0, 1); return i && i < N.length ? a.clone().add(b).divideScalar(1 + a.dot(b)) : v(0, 0, i ? 1 : -1); }), had = new Map<number, { p: V3; n: V3 }>();
  return { R, at: (s: number) => { let o = had.get(s); if (!o) had.set(s, o = { p: at(s), n: walk(L.length, (q) => X[q], (q) => R[q], s) }); return o; } };
};
const P = plan(PLAN), F = plan(FOOT), E = plan(EDGE);

// ------------------------------------------------------------------------------------------------ the walls
/** height, and how far out of PLAN it stands at the nose, the flank and the tail; how far each edge is rounded (a share) */
const LEVEL: [number, number, number, number, number][] = [[.19, -.21, -.2, -.2, 0], [.25, -.12, -.105, -.115, .1], [.385, .046, .01, .034, .05], [.458, .034, .006, .026, .1], [.49, -.012, -.007, -.01, .16], [1.045, -.012, -.009, -.012, .018], [1.112, -.045, -.038, -.042, .1], [1.15, -.125, -.074, -.1, .12]];
const endOf = (s: number): [number, number, number] => { const f = 1 - sm(1.6, 3.4, s), r = sm(6.9, 8.4, s); return [f, 1 - f - r, r]; };
/** the bonnet: lower toward the nose, its middle a plane raised between two creases that run from the mask's corners to the glass */
const bonnet = (s: number) => (s < 1 ? 1 : 1 - sm(1, 1.35, s));
const wallKnot = (s: number, j: number) => {
  const { p, n } = P.at(s);
  if (j === 8) { const q = F.at(s).p; return v(q.x, 1.172 + .012 * bonnet(s), q.z); }
  const [y, a, b, c] = LEVEL[j], [f, m, r] = endOf(s), o = a * f + b * m + c * r;
  return v(Math.max(0, p.x + n.x * o), y - (j > 4 ? .04 * sm(-.9, -2.3, p.z) : 0) + (j === 7 ? .016 * bonnet(s) : 0), p.z + n.z * o);
};
const wallR = (j: number): P2 => { const r = LEVEL[j]?.[4] ?? 0; return j === 7 ? [.45, .06] : j === 5 ? [r, .25] : j === 4 ? [.45, .03] : j === 2 ? [r, .4] : [Math.min(.45, r * 1.6), Math.min(.45, r * 1.6)]; };
const flipS = (s: number): [number, number] => (s < 0 ? [-s, -1] : s > 10 ? [20 - s, -1] : [s, 1]);
type Surf = (s: number, l: number) => V3;
export const wall: Surf = (s0, l) => {
  const [s, m] = flipS(s0), p = walk(9, (j) => wallKnot(s, j), wallR, clamp(l, 0, 8));
  // (no pane is dead flat: the flank and the bonnet are drawn out a finger's width in their middles)
  if (l > 4 && l < 5) { const { n } = P.at(s), k = .013 * Math.sin((l - 4) * Math.PI); p.addScaledVector(n, k); }
  if (l > 7) p.y += .03 * Math.sin((l - 7) * Math.PI) * (1 - sm(2.2, 3.6, s));
  p.x *= m; return p;
};
/** the level a height is at on the flank (between the plinth and the shoulder) */
const levelAt = (s: number, y: number) => { let a = 4, b = 5; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (wall(s, m).y < y) a = m; else b = m; } return (a + b) / 2; };

// ------------------------------------------------------------------------------------------------ the glasshouse and the roof
const footY = (s: number) => 1.172 + .012 * bonnet(s), edgeY = (s: number) => { const z = E.at(s).p.z; return 1.84 + .014 * sm(-.5, .1, z) - .035 * sm(.6, 1.95, z); };
export const house: Surf = (s0, h) => {
  const [s, m] = flipS(s0), a = F.at(s), b = E.at(s), k = .024 * 4 * h * (1 - h), x = mix(a.p.x, b.p.x, h) + a.n.x * k, z = mix(a.p.z, b.p.z, h) + a.n.z * k;
  return v(m * Math.max(0, x), mix(footY(s), edgeY(s), h), z);
};
const topKnot = (s: number, k: number) => {
  const e = E.at(s), y = edgeY(s); if (k === 0) return house(s, .9); if (k === 1) return v(e.p.x, y, e.p.z);
  if (k === 2) return v(Math.max(0, e.p.x - e.n.x * .012), y + .042, e.p.z - e.n.z * .012); if (k === 3) return v(Math.max(0, e.p.x - e.n.x * .05), y + .054, e.p.z - e.n.z * .05);
  const zc = clamp(e.p.z, .05, 1.35); return v(0, y + .078, zc);
};
/** k 0 .. 4: a little under the roof's edge, the edge, the blade's top, its inner edge, the spine */
export const top: Surf = (s0, k) => { const [s, m] = flipS(s0), p = walk(5, (j) => topKnot(s, j), (j) => (j === 1 ? [.12, .3] : j === 2 ? [.25, .35] : j === 3 ? [.3, .02] : [0, 0]), clamp(k, 0, 4)); if (k > 3) p.y += .012 * Math.sin((k - 3) * Math.PI); p.x *= m; return p; };

// ------------------------------------------------------------------------------------------------ patches
/** where the walk is sampled between two places: every corner's rounding, and no stretch longer than `step` */
function stations(L: [number, number, number][], R: P2[], a: number, b: number, step: number, bend: number): number[] {
  const out = [a, b];
  for (let i = Math.floor(a); i <= Math.ceil(b); i++) { if (i > 0 && i < 10) for (let q = 0; q <= bend; q++) out.push(i + R[i][1] * q / bend, i - R[i][0] * q / bend); else out.push(i); }
  let s = [...new Set(out.filter((x) => x >= a - 1e-9 && x <= b + 1e-9).map((x) => +x.toFixed(6)))].sort((x, y) => x - y); const full: number[] = [];
  s.forEach((x, i) => { full.push(x); if (i + 1 === s.length) return; const n = Math.floor((s[i + 1] - x) * len(L, Math.min(9, Math.floor((x + s[i + 1]) / 2))) / step); for (let q = 1; q <= n; q++) full.push(x + (s[i + 1] - x) * q / (n + 1)); });
  return full;
}
const wallS = (a: number, b: number, high: boolean, k = 1) => stations(PLAN, P.R, a, b, (high ? .07 : .22) * k, high ? 3 : 1);
const houseS = (a: number, b: number, high: boolean, k = 1) => stations(FOOT, F.R, a, b, (high ? .09 : .28) * k, high ? 3 : 1);
function wallL(high: boolean, a = 0, b = 8) {
  const out = [a, b], n = high ? 3 : 1, inner = [0, 1, high ? 2 : 1, 1, 0, high ? 8 : 4, 1, 1, high ? 8 : 4];
  for (let j = 0; j <= 8; j++) { const [p, q] = wallR(j); if (j > 0 && j < 8) for (let i = 0; i <= n; i++) out.push(j - p * i / n, j + q * i / n); else out.push(j); if (j) { const x0 = j - 1 + (j > 1 ? wallR(j - 1)[1] : 0), x1 = j - (j < 8 ? p : 0), m = inner[j]; for (let i = 1; i <= m; i++) out.push(x0 + (x1 - x0) * i / (m + 1)); } }
  return [...new Set(out.filter((x) => x >= a - 1e-9 && x <= b + 1e-9).map((x) => +x.toFixed(6)))].sort((x, y) => x - y);
}
/** a piece of a surface on one side of the car, its normals the surface's own, so pieces meet without a seam in the light */
export function patch(f: Surf, S: number[], L: number[] | ((s: number) => number[]), side: 1 | -1, out = 0): T.BufferGeometry {
  const ls = S.map((s) => (typeof L === 'function' ? L(s) : L)), nj = ls[0].length, pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [], e = .0015, a = new T.Vector3(), b = new T.Vector3();
  S.forEach((s, i) => ls[i].forEach((l) => {
    const p = f(s, l); a.copy(f(s + e, l)).sub(f(s - e, l)); b.copy(f(s, l + e)).sub(f(s, l - e));
    if (b.lengthSq() < 1e-14) b.copy(f(s, l)).sub(f(s, l - .02)); const n = b.cross(a).normalize();
    pos.push(side * (p.x + n.x * out), p.y + n.y * out, p.z + n.z * out); nor.push(side * n.x, n.y, n.z); uv.push(s, l);
  }));
  for (let i = 0; i + 1 < S.length; i++) for (let j = 0; j + 1 < nj; j++) { const p = i * nj + j, q = p + nj; if (side > 0) idx.push(p, p + 1, q, q, p + 1, q + 1); else idx.push(p, q, p + 1, q, q + 1, p + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}

// ------------------------------------------------------------------------------------------------ what other parts ask of it
interface Skin { side: Raster; topR: Raster; under: Raster }
let skinOf: Skin | null = null;
const skin = () => { if (skinOf) return skinOf; const S = wallS(0, 10, true, 2), L = wallL(false), rows = S.map((s) => L.map((l) => wall(s, l))); return skinOf = { side: new Raster(-2.45, .15, 2.45, 1.2).add(rows, (p) => [p.z, p.y], (p) => p.x, (p) => p.x > .3), topR: new Raster(0, -2.45, 1.08, 2.45).add(rows, (p) => [p.x, p.z], (p) => p.y, (p) => p.y > .9), under: new Raster(0, -2.45, 1.08, 2.45).add(rows, (p) => [p.x, p.z], (p) => -p.y, (p) => p.y < .45) }; };
/** the body's half-width at (z, y); its top at (x, z) outside the glass; its underside at (x, z) */
export const bodySide = (z: number, y: number) => skin().side.at(z, y);
export const bodyTop = (x: number, z: number) => { const y = skin().topR.at(Math.abs(x), z); return y > 0 ? y : 1.17; };
export const bodyUnder = (x: number, z: number) => { const y = -skin().under.at(Math.abs(x), z); return y < 1 ? y : HOVER.keel; };
/** the inside of the glasshouse: its half-width at (z, y), and its height over (x, z) (far below outside it) */
export const roomX = (z: number, y: number) => { const h = clamp((y - 1.172) / .67, 0, 1), zf = mix(-1.17, -.66, h), zr = mix(2.17, 2.05, h); if (z < zf || z > zr) return -1; return mix(.912, .815, h) - .15 * Math.pow(clamp(1 - Math.min(z - zf, zr - z) / .22, 0, 1), 2); };
export const canY = (x: number, z: number) => { const a = Math.abs(x); if (z < -1.17 || z > 2.17 || a > .915) return -9; const slope = z < -.66 ? mix(1.172, 1.83, (z + 1.17) / .51) : z > 2.05 ? mix(1.83, 1.172, (z - 2.05) / .12) : 9, side = a > .81 ? mix(1.83, 1.172, (a - .81) / .105) : 9; return Math.min(1.895, slope, side); };

// ------------------------------------------------------------------------------------------------ the lines on it
/** where the shell is parted: the front door's front, the pillars' middles, all on `s` below and above the belt alike */
const DOOR = { a: 4, b: 5, c: 6, sill: .508, frameA: 3.55, h: .925 }, GAP = .0045;
/** the two light lines: their heights and half-height, how far they run round each end */
export const LINE = { y: [.905, .832], half: .0125, nose: [.965, 3.4], tail: [6.62, 10] } as const;
const MASK = { x: .592, y0: .505, y1: .985, cut: .05 };
const maskF: Field = (p) => (p.z > -2 ? 1 : Math.max(Math.abs(p.x) - MASK.x, MASK.y0 - p.y, p.y - MASK.y1, (Math.abs(p.x) - MASK.x + Math.max(p.y - MASK.y1, MASK.y0 - p.y) + MASK.cut) * .7071));
export const PLATE = { y: .6, z: 2.338, tilt: 0 };
const plateF: Field = (p) => (p.z < 2 ? 1 : Math.hypot(Math.max(0, Math.abs(p.x) - .2), Math.max(0, Math.abs(p.y - PLATE.y) - .042)) - .018);
const zDoor = { a: -.93, b: .5, c: 1.38 };
const doorF: Field = (p) => (Math.abs(p.x) < .6 ? 1 : Math.max(zDoor.a - p.z, p.z - zDoor.b, DOOR.sill - p.y));
const rearDoorF: Field = (p) => (Math.abs(p.x) < .6 ? 1 : Math.max(zDoor.b - p.z, p.z - zDoor.c, DOOR.sill - p.y));
const hoodF: Field = (p) => (p.y < 1.055 || p.z > -.95 ? 1 : Math.max(-2.19 - p.z, p.z + 1.235, Math.abs(p.x) - .64 - .1 * sm(-2.2, -1.2, p.z)));
const gateF: Field = (p) => (p.z < 2.05 ? 1 : Math.max(Math.abs(p.x) - .73, .508 - p.y));

// ------------------------------------------------------------------------------------------------ tools
export interface Shell { body: Kit; leaf: Record<-1 | 1, Kit>; panel: Record<-1 | 1, T.BufferGeometry | null> }
export const cell = (k: Kit, c: Cell, g: T.BufferGeometry | null, m?: T.Matrix4 | null) => tone(k, c, g, m);
let seg = 2;
export const rbox = (w: number, h: number, d: number, r: number, n = seg) => new RoundedBoxGeometry(w, h, d, n, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3));
export const full = (g: T.BufferGeometry, u = .02) => { const n = g.attributes.position.count, a = new Float32Array(n * 2); for (let i = 0; i < n; i++) { a[i * 2] = u; a[i * 2 + 1] = .5; } g.setAttribute('uv', new T.BufferAttribute(a, 2)); return g; };
/** how far the door's card stands in from its skin */
export const cardIn = (y: number) => .1 - .03 * T.MathUtils.smoothstep(y, .85, 1.12);
const inward = (d: number) => (_p: V3, n: V3) => v(-n.x, -n.y, -n.z).multiplyScalar(d);
/** a prism's rows: closed eight-cornered outlines (half sizes x, z and the corner's cut) at heights, flat faces with sharp edges */
export function cutBlock(rows: [number, number, number, number][], m: T.Matrix4, faces = true): T.BufferGeometry {
  const ring = ([w, d, c]: number[]): P2[] => [[-w + c, -d], [w - c, -d], [w, -d + c], [w, d - c], [w - c, d], [-w + c, d], [-w, d - c], [-w, -d + c]], pos: number[] = [], idx: number[] = [], q = v(0, 0, 0), put = (p: P2, y: number) => { q.set(p[0], y, p[1]).applyMatrix4(m); pos.push(q.x, q.y, q.z); return pos.length / 3 - 1; };
  for (let i = 0; i + 1 < rows.length; i++) { const a = ring(rows[i]), b = ring(rows[i + 1]); for (let j = 0; j < 8; j++) { const k = (j + 1) % 8, p = put(a[j], rows[i][3]), r = put(a[k], rows[i][3]), s = put(b[j], rows[i + 1][3]), t = put(b[k], rows[i + 1][3]); idx.push(p, s, r, r, s, t); } }
  if (faces) for (const [r, up] of [[rows[0], false], [rows[rows.length - 1], true]] as const) { const o = ring(r).map((p) => put(p, r[3])); for (let j = 1; j < 7; j++) idx.push(...(up ? [o[0], o[j + 1], o[j]] : [o[0], o[j], o[j + 1]])); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); g.computeVertexNormals();
  { const c = v(0, 0, 0).applyMatrix4(m), n = g.attributes.normal; let d = 0; for (let i = 0; i < n.count; i++) d += n.getX(i) * (pos[i * 3] - c.x) + n.getZ(i) * (pos[i * 3 + 2] - c.z); if (d < 0) { const x = g.index!; for (let i = 0; i < x.count; i += 3) { const a = x.getX(i + 1); x.setX(i + 1, x.getX(i + 2)); x.setX(i + 2, a); } g.computeVertexNormals(); } }
  return g;
}
/** the same sheet seen from behind: a pillar's inside is matt (glossy, it threw the sun back white through the glass) */
const back = (g: T.BufferGeometry) => { const o = g.clone(), n = o.attributes.normal, x = o.index!; for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); for (let i = 0; i < x.count; i += 3) { const a = x.getX(i + 1); x.setX(i + 1, x.getX(i + 2)); x.setX(i + 2, a); } return o; };
/** triangles, each with its own flat normal */
export function flat(tri: V3[][]): T.BufferGeometry { const pos: number[] = []; for (const t of tri) for (const p of t) pos.push(p.x, p.y, p.z); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex([...Array(pos.length / 3).keys()]); g.computeVertexNormals(); return g; }

// ------------------------------------------------------------------------------------------------ the shell
export function buildShell(high: boolean): Shell {
  seg = high ? 2 : 1;
  const body = new Kit(), leaf = { [-1]: new Kit(), 1: new Kit() } as Record<-1 | 1, Kit>, panel = { [-1]: null, 1: null } as Shell['panel'], gap = high ? GAP : .006, panes: T.BufferGeometry[] = [];
  const seam = (s: T.BufferGeometry, d: Field) => { const q = s.attributes.position, p = v(0, 0, 0); return s.setAttribute('seam', new T.BufferAttribute(Float32Array.from({ length: q.count }, (_, i) => Math.max(0, 1 - Math.max(0, d(p.fromBufferAttribute(q as T.BufferAttribute, i))) / .8)), 1)); };
  for (const s of SIDES) {
    let g: T.BufferGeometry | null = patch(wall, wallS(0, 10, high), wallL(high), s);
    // the dark hull under the plinth's own edge
    const hull = cut(g, (p) => p.y - .3); cell(body, 'hull', hull.inside); g = hull.outside;
    // the mask's and the plate's recesses
    for (const [f, d] of [[maskF, .02], [plateF, .016]] as const) { const c = cut(g, f); g = c.outside; cell(body, 'black', rim(c.line, (_p, n) => v(0, 0, -Math.sign(n.z) * d))); }
    const lift = (f: Field) => { const c = cut(g, f), p = cut(c.inside, (q) => f(q) + gap); cell(body, 'matt', rim(c.line, inward(.05))); g = c.outside; return p; };
    const door = lift(doorF), fixed: [ReturnType<typeof lift>, Field][] = [[lift(rearDoorF), rearDoorF], [lift(hoodF), hoodF], [lift(gateF), gateF]];
    for (const [p, f] of fixed) { if (p.inside) body.add('paint', seam(p.inside, (q) => -gap - f(q))); const r = rim(p.line, inward(.012)); if (r) body.add('paint', r); }
    if (g) body.add('paint', seam(g, (p) => Math.min(doorF(p), rearDoorF(p), hoodF(p), gateF(p))));
    panel[s] = door.inside; if (door.inside) leaf[s].add('paint', seam(door.inside.clone(), (p) => -gap - doorF(p)));
    const r = rim(door.line, inward(.034)); if (r) leaf[s].add('paint', r);
    cell(leaf[s], 'leather', rim(door.line, (p) => v(-s * cardIn(p.y), 0, 0)));
    // the flush handles, a brushed gold blade each in its own shallow pocket
    for (const [k, z] of [[leaf[s], .3], [body, 1.18]] as const) { const y = 1.0, x = bodySide(z, y), m = mat(s * (x + .001), y, z, 0, 0, s * .03); cell(k, 'black', rbox(.004, .034, .19, .0015, 1), m); cell(k, 'gold', rbox(.013, .016, .172, .004), m); }
    glasshouse(panes, body, leaf[s], s, high); lines(body, s, high); cell(body, 'blade', patch(wall, wallS(0, 10, high), [2.86, 2.93, 3], s, .002)); mirror(leaf[s], s, high);   // (a fine bright line along the sill too, all the way round)
  }
  // (the far side's panes are drawn before the near side's: they lie behind them)
  for (const g of panes) body.add('glass', within(g)); for (const g of panes) body.add('glass', g);
  mask(body, high); tail(body, high); under(body, high); floorpan(body);
  return { body, leaf, panel };
}
/** a pane seen from within the car (u below 0 tells the glass's shader so) */
const within = (g: T.BufferGeometry) => { const o = back(g), u = o.attributes.uv as T.BufferAttribute; for (let i = 0; i < u.count; i++) u.setX(i, -1); return o; };
function glasshouse(panes: T.BufferGeometry[], body: Kit, leaf: Kit, side: 1 | -1, high: boolean) {
  const S = (a: number, b: number) => houseS(a, b, high), H = (a: number, b: number, n = high ? 6 : 2) => lin(n).map((t) => a + (b - a) * t);
  const dark = (k: Kit, a: number, b: number, h0: number, h1: number, c: Cell = 'black', o = 0) => { const g = patch(house, S(a, b), H(h0, h1), side, o); cell(k, 'matt', back(g)); cell(k, c, g); };
  const glaze = (k: Kit, g: T.BufferGeometry) => { if (k === body) panes.push(g); else { k.add('glass', within(g)); k.add('glass', g); } };
  const pane = (k: Kit, a: number, b: number, h0: number, h1: number) => glaze(k, patch(house, S(a, b), H(h0, h1, high ? 8 : 2), side));
  const g = .0035, foot = .03, hd = DOOR.h;
  // the windscreen, its dark surround, the A pillar
  pane(body, 0, 2.62, foot, .93); dark(body, 0, 2.62, 0, foot); dark(body, 0, 2.62, .93, .985); dark(body, 2.62, DOOR.frameA - g * 4, 0, .985);
  // a door's glass in its frame: the driver's (and the other front one) a leaf, the rear one still
  for (const [k, a, b, ga, gb] of [[leaf, DOOR.frameA, 5 - g / 1.4, 3.97, 4.945], [body, 5 + g / 1.4, 6 - g, 5.055, 5.95]] as const) {
    dark(k, a, ga, 0, hd - .008); dark(k, gb, b, 0, hd - .008); dark(k, ga, gb, 0, foot + .012); dark(k, ga, gb, hd - .04, hd - .008); pane(k, ga, gb, foot + .012, hd - .04);
  }
  dark(body, DOOR.frameA - g * 4, 6 + g, hd, .985);
  // (what the gaps round the doors' frames show: the dark rebate behind them)
  for (const [a, b, h0, h1] of [[DOOR.frameA - .06, DOOR.frameA + .05, 0, .96], [4.95, 5.05, 0, .96], [5.96, 6.04, 0, .96], [DOOR.frameA, 6.1, hd - .03, hd + .02]]) dark(body, a, b, h0, h1, 'matt', -.012);
  // the quarter glass, and the champagne pillar: the roof's rail turned down to the belt
  // (as in the owner's picture: whole in champagne from the rail to the belt, wider toward the belt, a round turn where it leaves the rail)
  const inner = (h: number) => 6.7 - .12 * (1 - h) - .24 * clamp((h - .66) / .3, 0, 1) ** 2, outer = (h: number) => 7.3 - .1 * (1 - h);
  const slant = (a: (h: number) => number, b: (h: number) => number, h0: number, h1: number, n: number, m: number, o = 0) => { const f: Surf = (t, h) => house(a(h) + (b(h) - a(h)) * t, h); return patch(f, lin(n), H(h0, h1, m), side, o); };
  dark(body, 6 + g, 6.06, 0, hd); glaze(body, slant(() => 6.06, inner, foot, hd, high ? 8 : 3, high ? 8 : 4)); cell(body, 'black', two(slant(() => 6.06, inner, 0, foot, high ? 8 : 3, 1))); dark(body, 6 + g, 6.5, hd, .985);
  cell(body, 'champagne', slant(inner, outer, 0, .985, high ? 26 : 8, high ? 16 : 5, .003)); cell(body, 'matt', two(slant(inner, outer, 0, .985, high ? 16 : 6, high ? 8 : 3, -.016)));
  for (const [e, d] of [[inner, -1], [outer, 1]] as const) cell(body, 'blade', two(gridGeo(H(0, .985, high ? 12 : 3).map((h) => [.003, -.012].map((o) => { const p = house(e(h), h); p.x *= side; void d; const n = v(side * .9, .2, .3 * (e(h) - 6.9)).normalize(); return p.addScaledVector(n, o); })))));
  // the tailgate's glass
  { const g = slant(outer, () => 8.15, 0, .985, high ? 12 : 4, high ? 6 : 2, .003); cell(body, 'matt', back(g)); cell(body, 'champagne', g); } pane(body, 8.15, 10, foot + .03, .9); dark(body, 8.15, 10, 0, foot + .03); dark(body, 8.15, 10, .9, .985);
  // a fine bright line along the glass's foot, the doors' part of it on the doors
  for (const [k, a, b] of [[leaf, DOOR.frameA + .02, 5 - g], [body, 5 + g, 6 - g], [body, 6 + g, inner(0)]] as const) cell(k, 'blade', patch(house, S(a, b), [.003, .011, .019], side, .004));
  // the roof: the car's signature, a wide rail of satin champagne from the top of the windscreen's pillar along the whole side
  // and round the tail, turned down into the rear pillar (about a tenth of the glasshouse's height; across the windscreen a fine
  // line); under it a thin dark gap, over it the dark crown
  const wide = (s: number) => sm(2.3, 3.15, s), low = (s: number) => mix(1.0, .4, wide(s)), blade = houseS(0, 10, high), up = (s: number) => mix(1.62, 2.16, wide(s));
  cell(body, 'black', patch(top, blade, (s) => [.35, Math.max(.4, (low(s) + .37) / 2), low(s) + .03], side, .001));
  cell(body, 'champagne', patch(top, blade, (s) => { const a = low(s), b = up(s); return (high ? [0, .12, .25, .36, .46, .56, .66, .76, .88, 1] : [0, .34, .62, 1]).map((t) => a + (b - a) * t); }, side, .003));
  cell(body, 'gold', patch(top, blade, (s) => [up(s) - .1, up(s) + .03], side, .0045));
  body.add('paint', patch(top, blade, (s) => { const b = up(s); return [b, ...(high ? [2.2, 2.45, 2.7, 3, 3.02, 3.15, 3.3, 3.5, 3.7, 3.85] : [2.7, 3.02, 3.5]).map((x) => Math.max(b, x)), 3.985]; }, side));
}
/** the two crisp lines round the corners: white in front, red behind, each a lit bar in its own dark groove */
function lines(k: Kit, side: 1 | -1, high: boolean) {
  for (const [end, [a, b]] of [['head', LINE.nose], ['tail', LINE.tail]] as const) for (const [i, y] of LINE.y.entries()) {
    const S = wallS(a, b, high), put = (h: number, o: number, bow: number, key: string, n: number, u: (q: number) => number) => {
      const L = (s: number) => { const l = levelAt(s, y), p = wall(s, 4.99).y - wall(s, 4.01).y; return lin(n).map((q) => l + (2 * q - 1) * h / p); }, g = patch(wall, S, L, side, o), pa = g.attributes.position, na = g.attributes.normal, uv = g.attributes.uv;
      for (let j = 0; j < pa.count; j++) { const q = (j % (n + 1)) / n, e = 1 - (2 * q - 1) ** 2; pa.setXYZ(j, pa.getX(j) + na.getX(j) * bow * e, pa.getY(j), pa.getZ(j) + na.getZ(j) * bow * e); uv.setXY(j, u(q), .5); }
      if (key === 'black') cell(k, 'black', g); else k.add(key, g);
    };
    put(LINE.half + .009, .0012, 0, 'black', 1, () => .5); put(LINE.half, .003, .0045, end, high ? 4 : 2, (q) => .02 + .36 * Math.abs(2 * q - 1) ** 2);
    // the lines' own ends turn signal; the tail's middle is the brake
    const at = (s0: number, s1: number, key: string) => { const l = (s: number) => { const m = levelAt(s, y), p = wall(s, 4.99).y - wall(s, 4.01).y; return [-1, 0, 1].map((q) => m + q * (LINE.half + .001) / p); }; k.add(key, full(patch(wall, wallS(s0, s1, high), l, side, .0088))); };
    if (end === 'head') at(2.05, b, side < 0 ? 'sigL' : 'sigR'); else { at(a, 8, side < 0 ? 'sigL' : 'sigR'); at(8.0, 10, 'brake'); if (i === 1) { const l = (s: number) => { const m = levelAt(s, y - .062); return [m - .02, m + .02]; }; cell(k, 'black', patch(wall, wallS(8.6, 9.35, high), l, side, .001)); k.add('reverse', full(patch(wall, wallS(8.62, 9.33, high), (s) => l(s).map((q, n) => q + (n ? -.006 : .006)), side, .003))); } }
  }
}
/** the front mask: no slats, nothing upright. A field of broad cut stones, as wide as they are tall, dark on dark, each four flat
 *  faces to a point level with the skin (long narrow ones caught a low sun from ahead as bright bars, 2026-12-28) */
function mask(k: Kit, high: boolean) {
  const nx = 8, X = MASK.x - .004, zAt = (x: number, y: number) => wall(clamp(Math.abs(x) / .63, 0, .999), levelAt(.5, clamp(y, .51, .99))).z, back = .017, tri: V3[][] = [], up: V3[][] = [], inside = (p: P2): P2 => { const x = clamp(p[0], -X, X), y = clamp(p[1], MASK.y0 + .003, MASK.y1 - .003), lim = MASK.y1 - .003 - Math.max(0, Math.abs(x) - (X - MASK.cut)), low = MASK.y0 + .003 + Math.max(0, Math.abs(x) - (X - MASK.cut)); return [x, clamp(y, low, lim)]; };
  const w = 2 * X / nx, mid = (MASK.y0 + MASK.y1) / 2, q = (MASK.y1 - MASK.y0) / 6, rows = lin(7).map((t) => MASK.y0 - q / 2 + 7 * q * t);
  const pt = (p: P2, d: number) => { const [x, y] = inside(p); return v(x, y, zAt(x, y) + d); };
  // a stone between four corners (left, right, above, below) round a ridge point off its middle
  for (let i = 0; i <= nx; i++) for (let j = 0; j + 1 < rows.length; j++) {
    const odd = j % 2, cx = -X + (i + (odd ? 0 : .5)) * w, y0 = rows[j], y1 = rows[j + 1], h = (y1 - y0), cy = (y0 + y1) / 2; if (cx > X + w * .01) continue;
    const L: P2 = [cx - w / 2, cy], R: P2 = [cx + w / 2, cy], U: P2 = [cx, cy + h], D: P2 = [cx, cy - h], c: P2 = [cx - w * .1, cy + h * .12];
    for (const [a, b] of [[L, U], [U, R], [R, D], [D, L]] as const) { const to = !high && a === L ? up : tri; const t = [pt(a, back), pt(b, back), pt(c, .003)]; if (t[0].distanceTo(t[1]) > .004 && t[1].distanceTo(t[2]) > .004 && t[2].distanceTo(t[0]) > .004) { const n = t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0])); if (n.length() > 1e-6) to.push(n.z > 0 ? [t[0], t[2], t[1]] : t); } }
  }
  // (the phone's: the face that looks up and out has a lighter colour of its own. Retro's light has two steps, and at night the nose was one black hole)
  cell(k, 'stone', flat(tri)); if (up.length) cell(k, 'stoneUp', flat(up));
  // (a sheet behind them, so no gap shows the inside)
  cell(k, 'black', facing(gridGeo(lin(12).map((a) => [MASK.y0, mid, MASK.y1].map((y) => { const x = X * (2 * a - 1); return v(x, y, zAt(x, y) + back + .002); }))), v(0, 0, -1)));
  monogram(k, .86, zAt(0, .86) - .006, -1, 1.25, high);
}
/** our O and C, drawn with one leaning pen: broad down, fine across */
function monogram(k: Kit, y: number, z: number, dir: 1 | -1, size: number, high: boolean) {
  const n = high ? 44 : 14, letter = (cx: number, a0: number, a1: number) => { const path = lin(n).map((t) => { const p = (a0 + (a1 - a0) * t) * Math.PI, py = .036 * Math.sin(p); return v(-dir * -1 * (cx + .031 * Math.cos(p) + py * .32) * size, y + py * size, z); }); cell(k, 'gold', tubeGeo(path, (i) => (.0016 + .0036 * Math.abs(Math.cos((a0 + (a1 - a0) * i / n) * Math.PI)) ** 1.5) * size, high ? 8 : 4, { rb: () => .0035 * size, up: v(1, 0, 0) })); };
  letter(-.036, 0, 2); letter(.04, .24, 1.74);
}
function tail(k: Kit, high: boolean) {
  const z = wall(10, 4.3).z;
  cell(k, 'black', rbox(.45, .13, .006, .002, 1), mat(0, PLATE.y, z - .014)); k.add('print', plateUV(new T.PlaneGeometry(.36, .085)), mat(0, PLATE.y, PLATE.z, PLATE.tilt));
  monogram(k, .735, wall(10, levelAt(10, .735)).z + .004, 1, 1.05, high);
}
/** the four pads it floats over and stands on: square, cut at the corners, a frame of gold light round a paler middle */
export const PADS = ([[-1, -1.42], [1, -1.42], [-1, 1.42], [1, 1.42]] as const).map(([s, z]) => ({ s, at: v(s * .54, HOVER.sole, z), w: .33, d: .27 }));
function under(k: Kit, high: boolean) {
  for (const p of PADS) {
    const m = mat(p.at.x, 0, p.at.z), y = HOVER.sole, { w, d } = p;
    cell(k, 'graphite', cutBlock([[w * .98, d * .98, .05, .24], [w, d, .055, .2], [w, d, .055, y + .012], [w - .008, d - .008, .05, y]], m, false));
    cell(k, 'gold', cutBlock([[w + .0025, d + .0025, .0555, y + .03], [w + .0025, d + .0025, .0555, y + .022]], m, false));
    // the light: a frame set up into the sole, and the soft plate inside it
    const ring = (a: number, ya: number, b: number, yb: number) => cutBlock([[w - a, d - a, .05 - a * .4, ya], [w - b, d - b, .05 - b * .4, yb]], m, false);
    cell(k, 'black', two(ring(.008, y, .02, y + .002))); k.add('lift', full(two(ring(.02, y + .002, .05, y + .004)))); cell(k, 'graphite', two(ring(.05, y + .003, .066, y + .012)));
    k.add('lift', full(facing(flat((() => { const o: P2[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]], q = o.map(([a, b]) => v(p.at.x + a * (w - .062), y + .0125, p.at.z + b * (d - .062))); return [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]; })()), v(0, -1, 0)), .6)); void high;
  }
}
function floorpan(k: Kit) {
  // the belly: one dark sheet between the keel's edges, and two long shallow ribs so it is a finished panel
  const S = lin(24).map((t) => 10 * t), rows = S.map((s) => { const p = wall(s, 0); return [v(-p.x, p.y, p.z), v(-p.x * .5, p.y - .002, p.z * .99), v(0, p.y - .003, p.z * .985), v(p.x * .5, p.y - .002, p.z * .99), v(p.x, p.y, p.z)]; });
  cell(k, 'hull', facing(gridGeo(rows), v(0, -1, 0))); for (const x of [-.2, .2]) cell(k, 'graphite', rbox(.05, .016, 3.4, .006, 1), mat(x, .212, 0));
}
/** the door mirrors: a cut wedge on a short arm, its lower edge a gold blade. It hangs exactly where the Halo's does for the
 *  driver (halo-parts.ts podFrame, RAISE higher from outside), so the live glass has its place already */
export const podAt = (s: -1 | 1) => new T.Matrix4().makeTranslation(0, RAISE, 0).multiply(podFrame(s));
function mirror(k: Kit, s: -1 | 1, high: boolean) {
  const M = podAt(s), W = .106, H = .056, D = .06, at = (x: number, y: number, z: number) => v(x, y, z).applyMatrix4(M), rect = (w: number, h: number, z: number, c: number, dy = 0) => ([[-w + c, h], [w - c, h], [w, h - c], [w, -h + c], [w - c, -h], [-w + c, -h], [-w, -h + c], [-w, h - c]] as P2[]).map(([x, y]) => at(x, y + dy, z));
  const loft = (rs: V3[][]) => { const t: V3[][] = []; for (let i = 0; i + 1 < rs.length; i++) for (let j = 0; j < 8; j++) { const n = (j + 1) % 8; t.push([rs[i][j], rs[i + 1][j], rs[i][n]], [rs[i][n], rs[i + 1][j], rs[i + 1][n]]); } return flat(t); };
  cell(k, 'black', two(loft([rect(.001, .001, -D - .013, .0004, .008), rect(.045, .018, -D - .012, .008, .008), rect(.086, .042, -D * .6, .016, .004), rect(W, H, D * .35, .018), rect(W, H, D, .018), rect(W - .008, H - .008, D + .001, .014), rect(W - .01, H - .01, D - .008, .014)])));
  const face = rect(W - .01, H - .01, D - .008, .014), mid = at(0, 0, D - .008), look = v(0, 0, 1).transformDirection(M); cell(k, 'mirror', facing(flat(face.map((p, i) => [mid, p, face[(i + 1) % 8]])), look));
  cell(k, 'gold', two(flat([[at(-W, -H - .001, D * .9), at(W, -H - .001, D * .9), at(W * .8, -H * .72, -D * .62)], [at(-W, -H - .001, D * .9), at(W * .8, -H * .72, -D * .62), at(-W * .8, -H * .72, -D * .62)]])));
  // the arm, from the door's shoulder out under the pod
  const y0 = bodyTop(.93, -.7), arm = [v(s * .905, y0 - .01, -.7), v(s * .95, y0 + .02, -.695), v(s * .995, y0 + .055, -.68)]; cell(k, 'black', tubeGeo(arm, () => .012, high ? 10 : 5, { rb: () => .034, up: v(0, 1, 0) }));
}
export { mat, moved, two, tubeGeo, gridGeo, facing, type CutLine };
