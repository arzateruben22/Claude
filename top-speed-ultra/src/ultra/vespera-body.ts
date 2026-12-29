// The OC Vespera's body (owner-refs/oc-ultra-master-2026-12-16/.../vehicles: oc-vespera.png, oc-vespera-rear.png and the
// fitting brief), in the Tempesta's frame: x right, y up, the nose at -z, the donor's axles and tyres.
//
// One smooth skin (surf.ts net: every highlight runs unbroken from the nose to the tail) from which everything is cut:
// the canopy's opening, the wheel arches, the two deep front channels under their crescent lamps, the teardrop tunnel
// behind each door, the deck's vent, and the doors, which are therefore the body's own panels and shut to a real gap.
// The canopy is one glass teardrop, cut the same way into windscreen, door glass, quarter lights, roof and rear screen.
import * as T from 'three';
import { Kit, curve, tubeGeo, latheGeo, mat, clamp, type V3 } from '../preview/car-kit';
import { shapeFor } from '../preview/car-shape';
import { boxUV } from '../preview/car-kit';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { cut, facing, gridGeo, loop, mirrored, moved, net, Raster, rim, spline, two, type P2, type Pt } from './surf';
import { PRINT, tone, type Cell } from './vespera-mats';
import type { Steps } from '../onfoot/engine/slices';

export const DONOR = 'rossini-corsa';
const A = shapeFor(DONOR).axle;
export const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const sm = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const smax = (a: number, b: number, k: number) => { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return a + (b - a) * h + k * h * (1 - h); };
export const SIDES = [-1, 1] as const;
const ARCH = [{ z: A.zF, R: 0.383 }, { z: A.zR, R: 0.386 }];

// ------------------------------------------------------------------------------------------------ the skin
// Columns, centre line to sill: the spear, its flank, the valley, the fender's inner slope, its crest, the shoulder, the
// widest point, the waist, the lower side, the sill, the turn under. Rows, nose to tail.
const NET: Pt[][] = [
  // the nose's lower edge, on the splitter: a point at the middle, sweeping back round each corner
  [[0, .142, -2.415], [.1, .142, -2.39], [.33, .143, -2.35], [.56, .145, -2.275], [.75, .148, -2.17], [.88, .15, -2.05], [.945, .15, -1.95], [.965, .15, -1.88], [.972, .145, -1.83], [.97, .135, -1.8], [.92, .11, -1.79]],
  [[0, .2, -2.4], [.085, .205, -2.355], [.33, .235, -2.325], [.56, .27, -2.25], [.75, .3, -2.15], [.885, .3, -2.03], [.95, .275, -1.94], [.968, .245, -1.87], [.974, .21, -1.82], [.972, .165, -1.79], [.92, .11, -1.78]],
  [[0, .3, -2.345], [.085, .3, -2.27], [.33, .36, -2.25], [.56, .44, -2.185], [.75, .5, -2.09], [.895, .49, -1.985], [.958, .42, -1.91], [.974, .345, -1.85], [.978, .27, -1.8], [.974, .19, -1.77], [.92, .11, -1.76]],
  [[0, .395, -2.23], [.09, .385, -2.13], [.33, .425, -2.1], [.56, .56, -2.05], [.755, .655, -1.975], [.905, .63, -1.9], [.968, .52, -1.845], [.982, .41, -1.8], [.982, .31, -1.76], [.976, .205, -1.735], [.92, .11, -1.73]],
  [[0, .475, -2.02], [.1, .455, -1.93], [.33, .47, -1.89], [.56, .645, -1.85], [.76, .765, -1.8], [.915, .735, -1.755], [.978, .605, -1.725], [.99, .475, -1.7], [.988, .345, -1.68], [.978, .215, -1.67], [.92, .11, -1.66]],
  [[0, .555, -1.72], [.12, .53, -1.66], [.34, .52, -1.63], [.565, .715, -1.6], [.765, .858, -1.58], [.925, .82, -1.56], [.99, .68, -1.55], [1, .535, -1.54], [.995, .38, -1.54], [.982, .225, -1.54], [.92, .11, -1.54]],
  [[0, .625, -1.42], [.14, .605, -1.38], [.35, .585, -1.36], [.57, .765, -1.34], [.765, .912, -1.33], [.93, .865, -1.33], [.998, .715, -1.33], [1.006, .56, -1.33], [1, .4, -1.33], [.985, .235, -1.33], [.92, .11, -1.33]],
  [[0, .68, -1.14], [.16, .67, -1.11], [.36, .65, -1.1], [.575, .77, -1.09], [.765, .905, -1.08], [.925, .855, -1.08], [.99, .705, -1.08], [.994, .55, -1.08], [.99, .39, -1.08], [.98, .23, -1.08], [.92, .11, -1.08]],
  [[0, .705, -.86], [.18, .7, -.86], [.38, .7, -.86], [.59, .755, -.86], [.765, .835, -.86], [.905, .795, -.86], [.958, .66, -.86], [.955, .505, -.86], [.958, .35, -.86], [.965, .215, -.86], [.92, .11, -.86]],
  [[0, .71, -.52], [.18, .71, -.52], [.38, .715, -.52], [.6, .74, -.52], [.765, .775, -.52], [.885, .74, -.52], [.928, .625, -.52], [.905, .475, -.52], [.915, .33, -.52], [.948, .205, -.52], [.92, .11, -.52]],
  [[0, .715, -.14], [.18, .715, -.14], [.38, .72, -.14], [.6, .745, -.14], [.77, .77, -.14], [.89, .74, -.14], [.93, .632, -.14], [.872, .485, -.14], [.88, .335, -.14], [.946, .205, -.14], [.92, .11, -.14]],
  [[0, .73, .24], [.18, .73, .24], [.38, .735, .24], [.6, .765, .24], [.775, .805, .24], [.91, .775, .24], [.955, .67, .24], [.862, .51, .24], [.87, .34, .24], [.95, .205, .24], [.92, .11, .24]],
  [[0, .745, .6], [.18, .745, .6], [.38, .75, .6], [.6, .785, .6], [.785, .86, .6], [.945, .835, .6], [1.004, .72, .6], [.94, .54, .6], [.925, .355, .6], [.958, .205, .6], [.92, .11, .6]],
  [[0, .755, .94], [.18, .755, .94], [.38, .76, .94], [.6, .805, .94], [.79, .915, .94], [.965, .89, .94], [1.036, .755, .94], [1.028, .57, .94], [1.012, .385, .94], [.98, .215, .94], [.92, .11, .94]],
  [[0, .77, 1.3], [.18, .77, 1.3], [.38, .775, 1.3], [.6, .825, 1.3], [.79, .945, 1.3], [.97, .915, 1.3], [1.048, .775, 1.3], [1.045, .6, 1.3], [1.03, .42, 1.3], [.995, .25, 1.3], [.92, .12, 1.3]],
  [[0, .79, 1.64], [.17, .79, 1.64], [.38, .795, 1.64], [.6, .84, 1.63], [.785, .93, 1.62], [.96, .9, 1.61], [1.04, .78, 1.6], [1.042, .62, 1.6], [1.03, .46, 1.59], [1.005, .31, 1.59], [.94, .18, 1.58]],
  [[0, .82, 1.94], [.16, .82, 1.94], [.38, .823, 1.93], [.6, .85, 1.92], [.77, .893, 1.9], [.925, .865, 1.87], [1, .765, 1.84], [1.012, .63, 1.82], [1.005, .495, 1.81], [.985, .365, 1.8], [.94, .26, 1.79]],
  [[0, .85, 2.17], [.15, .85, 2.17], [.37, .853, 2.16], [.585, .865, 2.14], [.755, .88, 2.11], [.895, .85, 2.06], [.958, .76, 2.01], [.97, .64, 1.975], [.963, .52, 1.955], [.948, .41, 1.945], [.915, .32, 1.935]],
  [[0, .89, 2.345], [.14, .89, 2.344], [.36, .894, 2.332], [.57, .898, 2.305], [.74, .892, 2.262], [.852, .85, 2.2], [.902, .765, 2.14], [.912, .65, 2.095], [.905, .54, 2.07], [.892, .44, 2.055], [.87, .36, 2.045]],
];
const S = net(NET);

// ------------------------------------------------------------------------------------------------ the canopy
const CZ0 = -1.2, CZ1 = 1.72, CB = 0.6, CP = 2.35;
const CR = curve([[-1.2, .6], [-1.08, .7], [-.9, .815], [-.65, .957], [-.4, 1.072], [-.15, 1.155], [.08, 1.198], [.3, 1.205], [.55, 1.178], [.85, 1.105], [1.15, 1.005], [1.45, .89], [1.72, .78]]);
const CG = curve([[-1.2, .56], [-1.05, .655], [-.8, .75], [-.5, .795], [-.1, .806], [.3, .785], [.65, .71], [1, .595], [1.35, .46], [1.72, .32]]);
/** the glass's height at (|x|, z), or far below outside it */
export const canY = (x: number, z: number) => {
  if (z <= CZ0 || z >= CZ1) return -9;
  const g = CG(z), a = Math.abs(x) / g; if (a >= 1) return -9;
  return CB + (CR(z) - CB) * Math.pow(1 - Math.pow(a, CP), 1 / CP);
};
const canS = (p: V3) => { const h = Math.max(1e-6, CR(p.z) - CB), y = clamp((p.y - CB) / h, 0, 1), x = clamp(Math.abs(p.x) / CG(p.z), 0, 1); return Math.atan2(Math.pow(y, CP / 2), Math.pow(x, CP / 2)) / (Math.PI / 2); };
const canPt = (th: number, z: number) => { const c = Math.cos(th), s = Math.sin(th); return v(Math.sign(c) * CG(z) * Math.pow(Math.abs(c), 2 / CP), CB + (CR(z) - CB) * Math.pow(Math.max(0, s), 2 / CP), z); };
const CANT = 0.56;
const zA = (s: number) => -0.8 + 0.6 * sm(0.1, 0.62, s) * (1 + 0.12 * Math.sin(Math.PI * clamp(s, 0, 1))) + 0.05 * s;       // the A-pillar and the header
const zB = (s: number) => 0.5 - 0.15 * clamp((s - 0.1) / 0.46, 0, 1.2);            // the door glass's rear edge
const zC = (s: number) => 1.02 - 0.5 * clamp((s - 0.1) / 0.46, 0, 1.2) ** 1.5;     // the quarter light's
// ------------------------------------------------------------------------------------------------ the cuts
/** the driver's or the passenger's door on the skin: the front edge follows the arch, the rear one leans with the tunnel */
const dF = (y: number) => -0.8 - 0.035 * Math.sin(Math.PI * clamp((y - 0.15) / 0.65, 0, 1)) + 0.05 * (1 - sm(0.17, 0.4, y));
const dR = (y: number) => 0.4 + 0.115 * sm(0.17, 0.8, y);
export const DOOR_FOOT = 0.186;
const doorSkin = (p: V3) => (Math.abs(p.x) < 0.45 ? 1 : smax(smax(dF(p.y) - p.z, p.z - dR(p.y), 0.05), DOOR_FOOT - p.y, 0.07));
const doorGlass = (p: V3) => { const s = canS(p); return smax(smax(zA(s) + 0.004 - p.z, p.z - zB(s), 0.03), (s - CANT) * 0.7, 0.05); };
const FACE = loop([[.135, .325], [.36, .375], [.63, .5], [.905, .66], [.888, .52], [.835, .375], [.7, .255], [.44, .205], [.2, .222]], [0, 3]);
const TAIL = loop([[.105, .762], [.34, .79], [.62, .793], [.8, .752], [.87, .66], [.856, .555], [.775, .478], [.53, .447], [.28, .44], [.045, .452]], [0, 6, 9]);
const TUNNEL = loop([[.535, .46], [.62, .625], [.765, .728], [.895, .69], [.922, .54], [.865, .385], [.735, .295], [.59, .275], [.512, .335]], []);
const DECK = loop([[-.0, 1.2], [.2, 1.2], [.33, 1.27], [.36, 1.55], [.33, 1.83], [.2, 1.9], [0, 1.9], [-.2, 1.9], [-.33, 1.83], [-.36, 1.55], [-.33, 1.27], [-.2, 1.2]], []);

const lin = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);
interface Skin { rows: V3[][]; top: Raster; side: Raster; front: Raster; back: Raster; cap: V3[][] }
/** the tail's face: a four-sided patch between the deck's lip, the sides' rear edges, its own foot and the spine */
function tailCap(ns: number, nt: number): V3[][] {
  const vc = 0.5, E = (t: number) => S.at(1, t);
  const foot = spline([[0, .375, 2.25], [.3, .375, 2.245], [.65, .37, 2.2], [.87, .36, 2.045]], 200);
  const mid = spline([[0, .89, 2.345], [0, .84, 2.345], [0, .74, 2.31], [0, .6, 2.31], [0, .46, 2.29], [0, .375, 2.25]], 200);
  const pick = (c: V3[], t: number) => { const s = clamp(t, 0, 1) * 200, i = Math.min(199, Math.floor(s)); return c[i].clone().lerp(c[i + 1], s - i); };
  return lin(nt).map((t) => lin(ns).map((s) => {
    const top = E(s * vc), bot = pick(foot, s), l = pick(mid, t), r = E(vc + (1 - vc) * t);
    const p = top.clone().multiplyScalar(1 - t).addScaledVector(bot, t).addScaledVector(l, 1 - s).addScaledVector(r, s);
    p.addScaledVector(E(0), -(1 - s) * (1 - t)).addScaledVector(E(vc), -s * (1 - t)).addScaledVector(pick(foot, 0), -(1 - s) * t).addScaledVector(E(1), -s * t);
    // the lip overhangs the face, and the painted spine stands out of it between the lamps
    p.z -= 0.035 * Math.sin(Math.PI * Math.min(1, t * 1.15)) * sm(0.03, 0.14, s) * (1 - sm(0.8, 1, s));
    return p;
  }));
}
const skins = new Map<boolean, Skin>();
function skin(high: boolean): Skin {
  const had = skins.get(high); if (had) return had;
  const rows = S.grid(lin(high ? 132 : 64), lin(high ? 44 : 23)), cap = tailCap(high ? 34 : 16, high ? 22 : 10);
  const xz = (p: V3): P2 => [p.x, p.z], zy = (p: V3): P2 => [p.z, p.y], xy = (p: V3): P2 => [p.x, p.y];
  const o: Skin = {
    rows, cap, top: new Raster(0, -2.45, 1.08, 2.4).add(rows, xz, (p) => p.y), side: new Raster(-2.45, 0.05, 2.4, 1).add(rows, zy, (p) => p.x, (p) => p.x > 0.5),
    front: new Raster(0, 0.08, 1.02, 0.95).add(rows, xy, (p) => -p.z, (p) => p.z < -1.4), back: new Raster(0, 0.3, 1.02, 1).add(cap, xy, (p) => p.z),
  };
  skins.set(high, o);
  return o;
}
/** the skin's height at (x, z), its half-width at (z, y): for the clipping checks and the parts laid on it */
export const bodyTop = (x: number, z: number, high = true) => skin(high).top.at(Math.abs(x), z);
export const bodySide = (z: number, y: number, high = true) => skin(high).side.at(z, y);
export { canPt, zA, zB, CANT, S as SKIN };

/** what a part leaf (a door) is made of: panel pieces filed into its own kit */
export interface Shell { body: Kit; leaf: Record<-1 | 1, Kit>; panel: Record<-1 | 1, T.BufferGeometry | null> }
const all = (g: T.BufferGeometry | null, k: Kit, key: string, uv: 'keep' | number = 'keep') => { if (g) k.add(key, g, null, uv); };
const cell = (k: Kit, c: Cell, g: T.BufferGeometry | null, m?: T.Matrix4 | null) => tone(k, c, g, m);
export const pipe = (pts: Pt[], r: number | ((t: number) => number), n: number, segs: number, rb?: number | ((t: number) => number), up?: V3) => {
  const path = spline(pts, n), f = (q: number | ((t: number) => number)) => (i: number) => (typeof q === 'number' ? q : q(i / n));
  return tubeGeo(path, f(r), segs, { rb: rb === undefined ? undefined : f(rb), up });
};
let box = 2;
export const rbox = (w: number, h: number, d: number, r: number, seg = box) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3));

/** a lit ribbon along the edge of an opening in the front or rear view: w(t) wide, set `inset` in from the edge and
 *  `deep` behind the skin; and its dark bezel */
function ribbon(edge: { p: P2; n: P2 }[], z: (x: number, y: number) => number, side: number, w: (t: number) => number, inset: number, deep: number, dir: number, nw: number) {
  const N = edge.length - 1, len = [0];
  for (let i = 1; i <= N; i++) len.push(len[i - 1] + Math.hypot(edge[i].p[0] - edge[i - 1].p[0], edge[i].p[1] - edge[i - 1].p[1]));
  const rows = edge.map((e, i) => lin(nw).map((c) => {
    const t = len[i] / len[N], d = inset + w(t) * c, x = e.p[0] + e.n[0] * d, y = e.p[1] + e.n[1] * d;
    return v(side * x, y, z(x, y) - dir * (deep + 0.006 * (2 * c - 1) ** 2));
  }));
  return facing(gridGeo(rows), v(0, 0, dir));
}

/** the boxes' own detail, set again after every pause: a car of the other detail may have been built in it */
export const boxes = (high: boolean) => { box = high ? 2 : 1; };
export function* shellSteps(high: boolean): Steps<Shell> {
  const rest = function* (): Steps { yield; boxes(high); };
  boxes(high);
  const K = skin(high), body = new Kit(), leaf = { [-1]: new Kit(), 1: new Kit() } as Record<-1 | 1, Kit>, panel = { [-1]: null, 1: null } as Shell['panel'];
  const gap = high ? 0.0055 : 0.007;
  // --- the skin, and what is cut out of it
  yield* rest();
  let g: T.BufferGeometry | null = gridGeo(mirrored(K.rows), { flip: false });
  yield* rest();
  const belt = cut(g, (p) => (p.y > 0.6 && p.z > CZ0 ? p.y + 0.014 - canY(p.x, p.z) : 1));
  g = belt.outside;
  yield* rest();
  const arch = cut(g, (p) => (Math.abs(p.x) < 0.78 || p.y > 0.8 ? 1 : Math.min(...ARCH.map((a) => Math.hypot(p.z - a.z, p.y - A.r) - a.R))));
  g = arch.outside;
  yield* rest();
  all(rim(arch.line, (p) => v(-Math.sign(p.x) * 0.05, 0, 0)), body, 'shell');
  const face = cut(g, (p) => (p.z > -1.6 ? 1 : FACE.sd(Math.abs(p.x), p.y)));
  g = face.outside;
  yield* rest();
  const tun = cut(g, (p) => (p.z < 0.4 || p.z > 1 || Math.abs(p.x) < 0.6 ? 1 : TUNNEL.sd(p.z, p.y)));
  g = tun.outside;
  yield* rest();
  const deck = cut(g, (p) => (p.z < 1 || p.y < 0.7 || Math.abs(p.x) > 0.45 ? 1 : DECK.sd(p.x, p.z)));
  g = deck.outside;
  yield* rest();
  const door = cut(g, doorSkin);
  all(door.outside, body, 'paint');
  yield* rest();
  // the doorway's edge on the body: dark jambs, turned in
  const inward = (d: number) => (_p: V3, n: V3) => v(-n.x, -n.y * 0.6, -n.z * 0.3).normalize().multiplyScalar(d);
  cell(body, 'matt', rim(door.line, inward(0.07)));
  // --- the doors' own panels: the piece the doorway lost, less the gap
  yield* rest();
  const dp = cut(door.inside, (p) => doorSkin(p) + gap);
  for (const s of SIDES) {
    yield* rest();
    const mine = cut(dp.inside, (p) => -p.x * s).inside; panel[s] = mine;
    all(mine && mine.clone(), leaf[s], 'shell');
    const ln = { p: dp.line.p, n: dp.line.n, segs: dp.line.segs.filter(([a]) => dp.line.p[a].x * s > 0) };
    all(rim(ln, inward(0.035)), leaf[s], 'shell');
  }
  // --- the canopy
  yield* rest();
  const nz = high ? 78 : 34, nt = high ? 52 : 24;
  const zs = lin(nz).map((t) => CZ0 + (CZ1 - CZ0) * t), can = gridGeo(zs.map((z) => lin(nt).map((t) => canPt(Math.PI * t, z))), { flip: false });
  let c: T.BufferGeometry | null = cut(can, (p) => p.y - Math.max(CB + 0.004, K.top.at(Math.abs(p.x), p.z) - 0.02)).outside;
  yield* rest();
  // (behind the rear screen the deck's vent takes over)
  c = cut(c, (p) => p.z - 1.34).inside;
  const w = 0.016;
  const clear = (p: V3) => {
    const s = canS(p), t = 0.7;
    const ws = Math.max(p.z - zA(s) + w, -1);
    const dg = Math.max(zA(s) + 0.022 - p.z, p.z - zB(s) + w, (s - CANT) * t + 0.012);
    const qg = Math.max(zB(s) + 0.03 - p.z, p.z - zC(s), (s - CANT) * t + 0.012);
    const rf = Math.max(zA(s) + 0.05 - p.z, p.z - 0.44, (CANT - s) * t + 0.016);
    const rg = Math.max(0.5 - p.z, p.z - 1.2, zC(Math.min(s, CANT)) + 0.05 + (CANT - s) * 0.6 - p.z, (0.42 - s) * t);
    return Math.min(ws, dg, qg, rf, rg);
  };
  yield* rest();
  const dc = cut(c, doorGlass), dl = cut(dc.inside, (p) => doorGlass(p) + gap * 0.8);
  const split = (geo: T.BufferGeometry | null, k: Kit) => { const r = cut(geo, clear); if (r.inside) k.add('glass', r.inside); cell(k, 'black', r.outside); };
  yield* rest();
  split(dc.outside, body);
  cell(body, 'matt', rim(dc.line, (_p, n) => n.clone().multiplyScalar(-0.03)));
  for (const s of SIDES) {
    yield* rest();
    split(cut(dl.inside, (p) => -p.x * s).inside, leaf[s]);
    const ln = { p: dl.line.p, n: dl.line.n, segs: dl.line.segs.filter(([a]) => dl.line.p[a].x * s > 0) };
    cell(leaf[s], 'black', rim(ln, (_p, n) => n.clone().multiplyScalar(-0.016)));
  }
  yield* rest();
  // --- the front channels: the wall turned in, the dark throat behind, the carbon vanes, and the crescent lamps
  const zf = (x: number, y: number) => -K.front.at(x, y);
  cell(body, 'black', rim(face.line, (p) => v(-p.x * 0.05, 0.012, 0.15), high ? 2 : 1));
  const throat = moved(face.inside, (p) => v(-p.x * 0.05, 0.012, 0.15));
  if (throat) { if (high) body.add('mesh', throat, null, 1); else cell(body, 'matt', throat); }
  for (const s of SIDES) {
    const step = high ? 1 : 3, thin = <X>(e: X[]) => e.filter((_x, i) => i % step === 0 || i === e.length - 1), top = thin(FACE.edge(0, 3)), low = thin(FACE.edge(3, 7)), nw = high ? 4 : 1;
    const wT = (t: number) => 0.004 + 0.036 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.04 + 0.9 * t)), 0.8) * (0.5 + 0.5 * t);
    const wL = (t: number) => 0.003 + 0.02 * Math.pow(Math.sin(Math.PI * clamp(1 - t * 0.98, 0, 1)), 0.7);
    cell(body, 'black', ribbon(top, zf, s, (t) => wT(t) + 0.018, 0.001, 0.02, -1, nw));
    body.add('ice', ribbon(top, zf, s, wT, 0.006, 0.008, -1, nw));
    cell(body, 'black', ribbon(low, zf, s, (t) => wL(t) + 0.014, 0.001, 0.02, -1, nw));
    body.add('ice', ribbon(low, zf, s, wL, 0.006, 0.008, -1, nw));
    // three small projector eyes in the housing under the blade, behind it, dark until you look for them
    for (const [x, y, r] of high ? [[.79, .5, .02], [.742, .47, .018], [.697, .442, .016]] : []) {
      const z = zf(x, y) + 0.055, m = mat(s * x, y, z, 0, Math.PI, 0);
      cell(body, 'graphite', latheGeo([[r, 0.03], [r * 1.02, 0.012], [r * 1.12, 0], [r * 1.2, -0.008]], high ? 16 : 10, 'z'), m);
      cell(body, 'graphite', latheGeo([[r * 1.2, -0.008], [r * 1.12, 0], [r * 1.02, 0.012], [r, 0.03]], high ? 16 : 10, 'z'), m);
      cell(body, 'iceOff', new T.SphereGeometry(r, high ? 14 : 8, high ? 6 : 4, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.6), mat(s * x, y, z + 0.004, 0, Math.PI, 0));
    }
    // two swept vanes across the channel
    for (const [x0, x1, y1] of high ? [[.6, .665, .452], [.44, .475, .382], [.3, .322, .34]] : [[.6, .665, .452]]) {
      const rows = lin(high ? 10 : 4).map((t) => { const x = x0 + (x1 - x0) * t ** 1.4, y = 0.2 + (y1 - 0.2) * t, z = zf(x, Math.min(y1, Math.max(.225, y))) + 0.035; return lin(3).map((q) => v(s * (x - 0.035 * q), y, z + 0.115 * q)); });
      body.add('carbon', two(gridGeo(rows)), null, 0.15);
    }
  }
  yield* rest();
  // --- the tail: the painted face, its recess, the split ruby arcs, the exhausts
  const cap = gridGeo(mirrored(K.cap), { flip: false });
  const tl = cut(cap, (p) => TAIL.sd(Math.abs(p.x), p.y));
  all(tl.outside, body, 'shell');
  const zb = (x: number, y: number) => K.back.at(x, y);
  cell(body, 'black', rim(tl.line, (p) => v(-p.x * 0.03, 0, -0.06)));
  const inner = moved(tl.inside, (p) => v(-p.x * 0.03, 0, -0.06 - 0.02 * sm(0.75, 0.5, p.y)));
  if (inner) { if (high) body.add('mesh', inner, null, 1); else cell(body, 'matt', inner); }
  for (const s of SIDES) {
    const e = TAIL.edge(0, 6).filter((_x, i, l) => high || i % 3 === 0 || i === l.length - 1), nw = high ? 4 : 1, wA = (t: number) => 0.0025 + 0.0165 * Math.pow(Math.sin(Math.PI * clamp(0.05 + 0.93 * t, 0, 1)), 0.55);
    cell(body, 'rubyDark', ribbon(e, zb, s, (t) => wA(t) + 0.03, 0.001, 0.022, 1, nw));
    body.add('tail', ribbon(e, zb, s, wA, 0.008, 0.006, 1, nw));
    // a high round tip each side of the spine, in burnt titanium with a rolled bright lip
    const m = mat(s * 0.225, 0.553, 2.175), hs = high ? 32 : 14;
    cell(body, 'titan', latheGeo([[.052, -.05], [.055, .06], [.0565, .115], [.0575, .124], [.0555, .129], [.0515, .127], [.049, .118]], hs, 'z'), m);
    cell(body, 'burnt', latheGeo([[.049, .118], [.0475, .06], [.045, -.03], [.02, -.032], [.0, -.032]], hs, 'z'), m);
    cell(body, 'graphite', latheGeo([[.075, -.02], [.07, .012], [.0535, .02]], hs, 'z'), m);
  }
  yield* rest();
  // --- the side tunnels: the wall, the dark duct and its vane, the champagne blade
  const duct = (p: V3) => v(-Math.sign(p.x) * (0.05 + 0.13 * sm(0.52, 0.72, p.z)), 0, 0.02);
  cell(body, 'black', rim(tun.line, duct, high ? 2 : 1));
  const dk = moved(tun.inside, duct);
  if (dk) { if (high) body.add('mesh', dk, null, 1); else cell(body, 'matt', dk); }
  const lay = (z: number, y: number, off = 0.003) => K.side.at(z, y) + off;
  for (const s of SIDES) {
    if (high) { const vane = lin(12).map((t) => { const y = 0.3 + 0.4 * t, z = 0.735 + 0.05 * Math.sin(Math.PI * t); return lin(3).map((q) => v(s * (lay(z, y, -0.045) - 0.08 * q), y, z + 0.03 * q)); });
    body.add('carbon', two(gridGeo(vane)), null, 0.15); }
    const bl: P2[] = [[-.915, .142], [-.7, .147], [-.3, .152], [.1, .158], [.42, .176], [.62, .235], [.78, .285], [.885, .4], [.918, .54]];
    const n = high ? 54 : 24, sp = spline(bl.map(([z, y]) => [0, y, z] as Pt), n).map((p) => v(s * lay(p.z, p.y, 0.002), p.y, p.z)), th = (i: number) => 0.0025 + 0.0085 * Math.sin(Math.PI * clamp(i / n, 0.03, 0.97)) ** 0.6;
    cell(body, 'champagne', tubeGeo(sp, (i) => th(i), high ? 8 : 4, { rb: () => 0.006, up: v(0, 1, 0) }));
    // the skirt under it, in carbon, out to a small foot at the rear
    const sk = lin(high ? 40 : 14).map((t) => { const z = -0.93 + 1.86 * t, x = K.side.at(z, 0.15) + 0.004 + 0.022 * sm(0.2, 0.95, t); return [v(s * (x - 0.05), 0.136, z), v(s * x, 0.13, z), v(s * (x + 0.012), 0.112, z), v(s * (x + 0.008), 0.1, z), v(s * (x - 0.09), 0.1, z)]; });
    body.add('carbon', two(gridGeo(sk)), null, 0.15);
  }
  yield* rest();
  // --- the flying buttresses: from the roof's edge down to the haunch, clear air underneath
  for (const s of SIDES) {
    const bt = high ? 48 : 22, half = (t: number) => 0.017 + 0.022 * sm(0.3, 0.45, t) + 0.034 * sm(0.5, 0.68, t) + 0.045 * sm(0.78, 1, t), thick = (t: number) => 0.0085 + 0.005 * sm(0.3, 0.45, t) + 0.013 * sm(0.5, 0.68, t);
    // (it is the windscreen pillar first, then the roof's cant rail over the door, and leaves the glass behind the seats)
    const on = (z: number): Pt => { const p = canPt(0.63 * Math.PI / 2, z); return [s * p.x, p.y + 0.002, p.z]; };
    const pillar = (u: number): Pt => { const p = canPt(u * Math.PI / 2, zA(u) - 0.006); return [s * p.x, p.y + 0.001, p.z]; };
    const path = spline([pillar(.16), pillar(.26), pillar(.36), pillar(.46), on(-.17), on(.08), on(.36), [s * .605, 1.112, .66], [s * .676, 1.056, 1], [s * .738, .982, 1.36], [s * .775, .907, 1.7], [s * .785, .852, 1.95]], bt);
    body.add('shell', tubeGeo(path, (i) => thick(i / bt), high ? 14 : 7, { rb: (i) => half(i / bt), up: v(s * 0.28, 1, 0).normalize() }));
    // (a champagne hairline along its inner edge)
    cell(body, 'champagne', pipe([[s * .53, 1.115, .5], [s * .565, 1.09, .76], [s * .612, 1.032, 1.08], [s * .665, .955, 1.42]], 0.0032, high ? 26 : 10, high ? 6 : 4));
  }
  // --- the deck's vent: the well and its blades
  cell(body, 'black', rim(deck.line, () => v(0, -0.05, 0)));
  cell(body, 'matt', moved(deck.inside, () => v(0, -0.05, 0)));
  for (let i = 0, n = high ? 8 : 5; i < n; i++) {
    const z = 1.3 + 0.52 * i / (n - 1), hw = 0.33 - 0.06 * Math.abs(i / (n - 1) - 0.5), rows = lin(high ? 14 : 5).map((t) => { const x = (2 * t - 1) * hw, y = K.top.at(Math.abs(x), z); return [v(x, y - 0.004, z - 0.026), v(x, y + 0.007, z), v(x, y - 0.012, z + 0.032)]; });
    body.add('carbon', two(gridGeo(rows)), null, 0.12);
  }
  cell(body, 'champagne', pipe(DECK.poly.filter((_p, i) => i % (high ? 4 : 12) === 0).concat([DECK.poly[0]]).map(([x, z]) => [x, K.top.at(Math.abs(x), z) + 0.001, z] as Pt), 0.0032, high ? 72 : 24, high ? 5 : 3));
  yield* rest();
  under(body, K, high);
  mirrors(leaf, high);
  return { body, leaf, panel };
}

// ------------------------------------------------------------------------------------------------ carbon and what is under
function under(k: Kit, K: Skin, high: boolean) {
  // the splitter: a thin blade under the nose, a hand's width proud of it, turned up into a small fence at each end
  const E = lin(high ? 40 : 18).map((t) => S.at(0, t * 0.72)), half = E.map((p, i) => { const q = E[Math.min(E.length - 1, i + 1)], o = E[Math.max(0, i - 1)], d = v(q.x - o.x, 0, q.z - o.z).normalize(); return v(p.x + d.z * 0.036, 0, p.z - d.x * 0.036); });
  half[0].x = 0;
  const plan = [...half.slice(1).reverse().map((p) => v(-p.x, 0, p.z)), ...half];
  const y1 = 0.122, y0 = 0.1, sheet = plan.map((p) => { const lip = 0.03 * sm(0.72, 0.98, Math.abs(p.x)); return [v(p.x * 0.8, y1, -1.72), v(p.x * 0.97, y1, p.z + 0.05), v(p.x, y1 - 0.004 + lip, p.z + 0.004), v(p.x * 1.002, y1 - 0.011 + lip, p.z), v(p.x, y0 + lip, p.z + 0.004), v(p.x * 0.97, y0, p.z + 0.06), v(p.x * 0.8, y0, -1.72)]; });
  k.add('carbon', two(gridGeo(sheet)), null, 0.15);
  cell(k, 'champagne', tubeGeo(plan.filter((p) => Math.abs(p.x) < 0.72).map((p) => v(p.x, y1 + 0.0015, p.z + 0.013)), () => 0.0028, high ? 6 : 4));
  // the floor, and a liner in each arch
  for (const [w, z0, z1] of [[0.98, -1.85, 1.75], [1.78, -.9, .9], [1.6, -1.85, -1.74]]) cell(k, 'matt', new T.BoxGeometry(w, 0.03, z1 - z0), mat(0, 0.115, (z0 + z1) / 2));
  for (const a of ARCH) for (const s of SIDES) {
    const R = a.R + 0.004, x1 = Math.min(...[-.3, 0, .3].map((d) => K.side.at(a.z + d, 0.72))) - 0.035, rows = lin(high ? 28 : 12).map((t) => { const an = -0.62 + (Math.PI + 1.24) * t, y = Math.max(0.1, A.r + Math.sin(an) * R), z = a.z + Math.cos(an) * R; return [v(s * x1, y, z), v(s * 0.7, y, z), v(s * 0.69, A.r, a.z)]; });
    cell(k, 'matt', two(gridGeo(rows)));
  }
  // the tail's lower half: the carbon shelf under the ruby lamps, the venturi, its fins, the plate
  const lip = (t: number) => { const x = 0.893 * t, z = 2.262 - 0.035 * t - 0.185 * t ** 5; return v(x, 0.385 - 0.02 * t, z); };
  const rows = lin(high ? 30 : 12).map((q) => { const t = 2 * q - 1, p = lip(Math.abs(t)), s = Math.sign(t) || 1, x = s * p.x, o = 1 - 0.8 * Math.abs(t) ** 8; return [v(x * 0.98, p.y + 0.055, p.z - 0.085), v(x, p.y + 0.02 * o, p.z + 0.012 * o), v(x, p.y, p.z + 0.03 * o), v(x, p.y - 0.022, p.z + 0.018 * o), v(x * 0.97, 0.27, p.z - 0.16), v(x * 0.95, 0.115, 1.76)]; });
  k.add('carbon', two(gridGeo(rows)), null, 0.15);
  cell(k, 'champagne', tubeGeo(lin(high ? 50 : 18).map((q) => { const t = 2 * q - 1, p = lip(Math.abs(t)); return v((Math.sign(t) || 1) * p.x, p.y + 0.004, p.z + 0.0305 * (1 - 0.8 * Math.abs(t) ** 8)); }), () => 0.0036, high ? 6 : 4));
  for (const x of high ? [.27, .46, .65, .835] : [.27, .55, .835]) for (const s of SIDES) {
    const p = lip(x / 0.893), f = lin(high ? 8 : 4).map((t) => { const y = p.y - 0.02 - 0.2 * t, z1 = p.z + 0.016 - 0.075 * t * t, lean = s * (0.02 * (1 - t)); return [v(s * x + lean, y, z1), v(s * x + lean, y, 1.95), v(s * x + lean, Math.max(y, 0.13), 1.8)]; });
    k.add('carbon', two(gridGeo(f)), null, 0.15);
    cell(k, 'champagne', tubeGeo(f.map((r) => r[0]), () => 0.0032, high ? 6 : 4));
  }
  cell(k, 'black', rbox(0.42, 0.112, 0.03, 0.012), mat(0, 0.312, 2.272, -0.06));
  const pl = new T.PlaneGeometry(0.38, 0.09), uv = pl.attributes.uv as T.BufferAttribute, [u0, v0, u1, v1] = PRINT.plate;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), v1 - (v1 - v0) * uv.getY(i));
  k.add('print', pl, mat(0, 0.312, 2.2885, -0.06));
}

// ------------------------------------------------------------------------------------------------ the door mirrors
// a slim teardrop on a curved stalk out of the door's shoulder: they open with the doors, as in the reference
function mirrors(leaf: Record<-1 | 1, Kit>, high: boolean) {
  for (const s of SIDES) {
    const k = leaf[s], c = v(s * 0.955, 0.93, -0.665), n = high ? 24 : 10, m = high ? 8 : 4;
    const rows = lin(m).map((t) => {
      const r = Math.pow(Math.sin(Math.PI * 0.5 * Math.min(1, t * 1.02 + 0.001)), 0.62);
      return Array.from({ length: n + 1 }, (_, j) => { const a = (j / n) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a); return v(c.x + 0.092 * r * x - s * 0.02 * (1 - t), c.y + (y > 0 ? 0.043 : 0.036) * r * y * (1 - 0.25 * s * x) + 0.012 * r * s * x, c.z - 0.06 + 0.115 * t); });
    });
    cell(k, 'black', two(gridGeo(rows)));
    const back = rows[m], mid = back.reduce((a, p) => a.add(p), v(0, 0, 0)).multiplyScalar(1 / back.length), ring = (f: number, z: number) => back.map((p) => p.clone().lerp(mid, f).setZ(p.z + z));
    cell(k, 'black', two(gridGeo([back, ring(0.06, 0.002), ring(0.1, -0.004)])));
    cell(k, 'mirror', two(gridGeo([ring(0.1, -0.004), ring(0.999, -0.004)])));
    cell(k, 'black', tubeGeo(spline([[s * .815, .765, -.6], [s * .85, .81, -.615], [s * .9, .86, -.64], [s * .945, .9, -.655]], high ? 14 : 6), (i) => 0.0075 + 0.003 * Math.abs(i / (high ? 14 : 6) - 0.5) * 2, high ? 10 : 6, { rb: () => 0.026, up: v(0, 1, 0) }));
    // the turn repeater in its leading edge (a dark amber line)
    cell(k, 'amberOff', pipe([[s * .885, .921, -.712], [s * .95, .933, -.722], [s * 1.02, .943, -.705]], 0.0035, high ? 10 : 4, 5));
  }
}
void boxUV;

/** the turn signals' lit parts: a stroke in each front lamp's lower horn, one inside each tail arc's outer curl */
export const FACE_LAMP = (high: boolean, s: number) => ribbon(FACE.edge(3, 5), (x, y) => -skin(high).front.at(x, y), s, (t) => 0.004 + 0.012 * Math.sin(Math.PI * t), 0.006, 0.002, -1, 2);
export const TAIL_LAMP = (high: boolean, s: number) => ribbon(TAIL.edge(3, 6), (x, y) => skin(high).back.at(x, y), s, (t) => 0.003 + 0.013 * Math.sin(Math.PI * t), 0.028, 0.004, 1, 2);
