// The bar's lot (the module map's lot.ts row): the asphalt over the lot S0-data derived (cut at LOT_CUT_X since
// 2026-12-09: def.ts), aisle 416 redrawn as ours
// (4.5 m, one-way, 6.0 m out from the front wall in front of the unit), the stall striping and wheel stops along
// aisle 415, the ride-share pick-up box opposite the door, and 6 m pole lights (ours; no lamps are mapped here). The
// parked cars are the bar's own ParkedCars (parked.ts, Lot 57's idea) on the bar's own stalls (local metres, every one facing 0 or pi) and your car is
// Lot 57's yourCar, plus our own 152-triangle stand-in of it, built the way Lot 57's stand-in is built (L5).
import { finish, type Steps } from '../../engine/slices';
import { courtMarks } from '../../../game/venueCourt';
import { BAR_POLES } from '../../../game/anaheim/VenueLots';
import * as THREE from 'three';
import { Batch, Kit, P2, offsetLine, rand } from '../../engine/geom';
import { Collider, circ } from '../../engine/collide';
import type { Stall } from '../../engine/lot';
import type { Frame } from '../../engine/frame';
import type { BarMats } from './mats';
import { decodeGame, SliceJson } from './def';
import { AISLE416_TAIL, FRONT, fd } from './layout';
import { lod, lodPart } from './lod';

export interface BarLot { colliders: Collider[]; aisle: P2[]; aisleRibbon: P2[]; door: { x: number; z: number }; spawn: { x: number; z: number } }

/** aisle 416 as we draw it (game coordinates): the mapped line round the tip, as far as (-6616.2, -9323.6), then ours */
export function aisle416(slice: SliceJson): P2[] {
  const mapped = decodeGame(slice.seg[416].p);
  const k = mapped.findIndex(([x, z]) => Math.hypot(x + 6616.2, z + 9323.6) < 0.2);
  return [...mapped.slice(0, k + 1), ...AISLE416_TAIL];
}
/** a polyline's ribbon as one ring (left side out, right side back) */
export function ribbonRing(pts: P2[], w: number): P2[] {
  const Lft = offsetLine(pts, w / 2), Rgt = offsetLine(pts, -w / 2);
  return [...Lft, ...Rgt.reverse()];
}

// A cast stop, ramped up to the light-catching top and open underneath. The two
// amber tabs stay readable at night in the same batch as the stall markings.
function wheelStop(concrete: Batch, mark: Batch, x: number, z: number, face: number) {
  const top = (side: number, end: number) => [x + end * 0.89, 0.139, z + side * 0.054];
  const foot = (side: number, end: number) => [x + end * 0.9, 0.012, z + side * 0.115];
  concrete.quad(top(-1, -1), top(1, -1), top(1, 1), top(-1, 1), 0xe4dfd1);
  for (const s of [-1, 1]) {
    concrete.quadTo(foot(s, -1), foot(s, 1), top(s, 1), top(s, -1), [0, 0, s], 0xcac2b4);
    concrete.quadTo(foot(-1, s), foot(1, s), top(1, s), top(-1, s), [s, 0, 0], 0xa9a092);
    const a = x + s * 0.61;
    mark.quadTo([a - 0.095, 0.064, z + face * 0.095], [a + 0.095, 0.064, z + face * 0.095],
      [a + 0.095, 0.12, z + face * 0.068], [a - 0.095, 0.12, z + face * 0.068], [0, 0, face], 0xffbd3d);
  }
}

// Dark, ragged drips where the engine rests. Match the underlying aggregate's
// UVs so the stain breaks up the repeat without covering the grain or cracks.
function oil(asphalt: Batch, x: number, z: number, r: () => number) {
  const size = 0.27 + r() * 0.31, tint = 0.19 + r() * 0.28;
  const point = (a: number, d: number) => {
    const u = x + Math.cos(a) * d, v = z - Math.sin(a) * d * 1.31;
    const k = d ? 0.9 : tint;
    asphalt.vert(u, 0.021, v, 0, 1, 0, k, k, k + 0.035, u / asphalt.uvScale, v / asphalt.uvScale);
  };
  const ring = Array.from({ length: 8 }, () => size * (0.55 + r() * 0.67));
  for (let i = 0; i < ring.length; i++) {
    point(0, 0); point(i * Math.PI / 4, ring[i]); point((i + 1) * Math.PI / 4, ring[(i + 1) % ring.length]);
  }
}

export function* buildBarLotSteps(kit: Kit, m: BarMats, F: Frame, slice: SliceJson, lotF: P2[], stalls: Stall[], yours: Stall): Steps<BarLot> {
  const asphalt = kit.get('lot-asphalt', m.asphalt, { uv: 6, ao: false });
  const mark = kit.get('venue-markings', m.marking, { ao: false });
  const concrete = kit.get('venue-concrete', m.concrete, { uv: 4, cast: true });
  const steel = kit.get('venue-steel', m.steel, { cast: true });
  const heads = kit.get('lot-heads', m.lampHead, { glow: false });
  const [concLo, concHi] = lod(concrete), [steelLo, steelHi] = lod(steel), [headsLo, headsHi] = lod(heads);
  const col: Collider[] = [];
  const toL = (g: P2): P2 => F.toLocal(g[0], g[1]);
  const lot = lotF.map(([u, v]) => F.fromFrame(u, v));
  // the lot's asphalt (laid a touch under the street ribbons), and aisle 416 as ours
  // Give the baked lamp cones samples across the lot, not just at its perimeter.
  asphalt.plane(lot, [], (x, z) => [x, 0.012, z], [0, 1, 0], 0xffffff, 6.5);
  const aisle = aisle416(slice).map(toL), ribbon = ribbonRing(aisle, FRONT.aisle.w);
  asphalt.ribbon(aisle, FRONT.aisle.w, 0.016, 0xffffff);
  // one-way arrows down its middle, and the ride-share pick-up box opposite the door (s 6 to 12)
  const box = [fd(FRONT.aisle.d0 + 0.3, FRONT.rideshare.s0), fd(FRONT.aisle.d1 - 0.3, FRONT.rideshare.s0), fd(FRONT.aisle.d1 - 0.3, FRONT.rideshare.s1), fd(FRONT.aisle.d0 + 0.3, FRONT.rideshare.s1)].map(([u, v]) => F.fromFrame(u, v));
  for (let i = 0; i < 4; i++) mark.ribbon([box[i], box[(i + 1) % 4]], 0.12, 0.03, 0xe8e2c8);
  for (let s = FRONT.rideshare.s0 + 0.8; s < FRONT.rideshare.s1 - 0.4; s += 0.9) { const a = F.fromFrame(...fd(FRONT.aisle.d0 + 0.4, s)), b = F.fromFrame(...fd(FRONT.aisle.d1 - 0.4, s + 0.6)); mark.ribbon([a, b], 0.1, 0.03, 0xe8e2c8); }
  for (const t of [0.35, 0.62]) {
    const i = Math.floor(t * (aisle.length - 1)), a = aisle[i], b = aisle[Math.min(aisle.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    const ux = dx / l, uz = dz / l, px = -uz, pz = ux, c: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    mark.ribbon([[c[0] - ux * 1.2, c[1] - uz * 1.2], [c[0] + ux * 0.6, c[1] + uz * 0.6]], 0.18, 0.03, 0xf2f0e8);
    mark.ribbon([[c[0] + ux * 1.2, c[1] + uz * 1.2], [c[0] + ux * 0.4 + px * 0.45, c[1] + uz * 0.4 + pz * 0.45]], 0.16, 0.03, 0xf2f0e8);
    mark.ribbon([[c[0] + ux * 1.2, c[1] + uz * 1.2], [c[0] + ux * 0.4 - px * 0.45, c[1] + uz * 0.4 - pz * 0.45]], 0.16, 0.03, 0xf2f0e8);
  }
  yield;
  // the stalls: lines between them and a wheel stop in each but yours (stalls face 0 or pi, 2.75 m x 5.5 m)
  const W = 2.75, D = 5.5, r = rand(415), striped = new Set<string>();
  for (const s of stalls) {
    const dir = s.face === 0 ? 1 : -1;
    // One coat per shared boundary. The end that tyres cross wears thin first.
    for (const x of [s.x - W / 2, s.x + W / 2]) {
      const key = s.row + '/' + x.toFixed(2);
      if (striped.has(key)) continue;
      striped.add(key);
      const edge = s.z + dir * (D / 2 - 0.06 * r()), join = edge - dir * (0.35 + 0.7 * r());
      mark.ribbon([[x, s.z - dir * D / 2], [x, join]], 0.1, 0.03, r() > 0.6 ? 0xd6d2c6 : 0xeeeae0);
      mark.ribbon([[x, join + dir * r() * 0.04], [x, edge]], 0.094, 0.03, r() > 0.6 ? 0xaaa69e : 0xc9c6ba);
    }
    // (none in your own: the stop would stand in the low nose of a fast car)
    if (!s.mine) wheelStop(concrete, mark, s.x, s.z - dir * (D / 2 - 0.65), dir);
    if (r() > 0.26) oil(asphalt, s.x + r() * 0.52 - 0.26, s.z + dir * (r() * 2.2 - 1.15), r);
    if (s.mine) for (let z = s.z - D / 2 + 0.6; z < s.z + D / 2 - 0.4; z += 1.1)
      mark.ribbon([[s.x - 0.25, z], [s.x + 0.25, z]], 0.12, 0.031, 0xc3f23a);
  }
  yield;
  // Paint the same crossing and lit wayfinding blades that a driver sees.
  // The lot is world aligned here, so its local origin is the only transform.
  const corner = ([gx, y, gz]: number[]) => {
    const [x, z] = F.toLocal(gx, gz);
    return [x, y || 0.038, z];
  };
  courtMarks((colour, lit, a, b, c, d) => {
    mark.emit = lit ? [0, 2.15, 0] : null;
    mark.quad(corner(a), corner(b), corner(c), corner(d), colour);
  });
  mark.emit = null;

  // A cut and repaved utility trench across the drive. Let the aggregate
  // show through the sealant and break up the tiled ground at a long scale.
  const trench = [[-6618.2,-9355.3],[-6616.7,-9358.5],[-6614.1,-9363.7],[-6613.8,-9366]] as P2[];
  // Keep Low's banded shadows clean. The tinted aggregate and thin joints
  // are only distinct in the continuous shading of HD and Ultra.
  const joints = trench.map(toL), repair = lodPart(asphalt, 'fine');
  repair.ribbon(joints, 0.96, 0.018, 0xced3d5);
  for (const side of [-1, 1]) repair.ribbon(offsetLine(joints, side * 0.46), 0.045, 0.02, 0x989491);

  // 6 m pole lights round the courtyard and by the front (ours)
  // (2026-12-09, the lot 30% smaller: it ends at LOT_CUT_X, -6640) the median's fourth pole (-6644) is gone with the
  // west end, and the drive's west pole moved in from -6645 to the end of the stall row, 4 m short of the bed's kerb
  for (const g of BAR_POLES) {
    const [x, z] = toL(g);
    // Low: the plain pole (a drum, a pipe, a square head); HD and Ultra (2026-12-08, the owner: the lot's light posts
    // more HD): a site-cast base with a chamfered top and its anchor bolts, a tapered round pole in dark bronze with
    // a hand-hole cover, a mast arm (two, back to back, on the courtyard's median) and flat LED shoebox heads, their
    // lens underneath. Same light, same collider
    concLo.cyl(x, 0, z, 0.3, 0.3, 0.45, 8, 0xb9b3a7);
    mark.cyl(x, 0.25, z, 0.306, 0.304, 0.13, 10, 0xf0ac39, false);
    steelLo.cyl(x, 0.45, z, 0.08, 0.06, 5.6, 8, 0x3a3d40, false);
    steelLo.box(x, 6.04, z, 1.85, 0.105, 0.34, 0x2b323a);
    headsLo.box(x, 5.97, z, 1.7, 0.06, 0.32, 0xffffff);
    concHi.cyl(x, 0, z, 0.3, 0.29, 0.62, 12, 0xbdb7ab, false);
    concHi.cyl(x, 0.62, z, 0.29, 0.21, 0.08, 12, 0xc4beb2);
    for (const [bx, bz] of [[0.13, 0.13], [-0.13, 0.13], [0.13, -0.13], [-0.13, -0.13]]) steelHi.cyl(x + bx, 0.62, z + bz, 0.022, 0.018, 0.09, 6, 0x56524c);
    steelHi.box(x, 0.715, z, 0.34, 0.03, 0.34, 0x34302b);
    steelHi.cyl(x, 0.73, z, 0.105, 0.07, 5.27, 14, 0x34302b, false);
    steelHi.box(x, 1.15, z + 0.095, 0.08, 0.16, 0.025, 0x3c3832);
    const twin = g[1] === -9383.5, arms = twin ? [1, -1] : [1];
    steelHi.cyl(x, 6.0, z, 0.075, 0.075, 0.12, 10, 0x2c2925);
    for (const sx of arms) {
      steelHi.box(x + sx * 0.38, 5.98, z, 0.62, 0.07, 0.07, 0x2c2925);
      steelHi.box(x + sx * 0.92, 5.95, z, 0.66, 0.09, 0.4, 0x2a2723);
      steelHi.box(x + sx * 0.92, 6.01, z, 0.56, 0.035, 0.3, 0x3a3631);
      headsHi.box(x + sx * 0.92, 5.9, z, 0.56, 0.018, 0.32, 0xffffff);
    }
    kit.light({ x, y: 6.0, z, i: 142, ch: 1, reach: 24, down: 1.65 });
    col.push(circ(x, z, 0.3, 'pole', true));
  }
  yield;
  // your car's driver door and the spawn, turned with your stall (the module map's lot.ts row, from L7 and L8)
  const f = yours.face, turn = (a: number, b: number): P2 => [a * Math.cos(f) + b * Math.sin(f), -a * Math.sin(f) + b * Math.cos(f)];
  const cx = yours.x, cz = yours.z - 0.15, [ox, oz] = turn(-1.25, 0.75), [sx, sz] = turn(0, -0.2);
  const door = { x: cx + ox, z: cz + oz }, spawn = { x: door.x + sx, z: door.z + sz };
  return { colliders: col, aisle, aisleRibbon: ribbon, door, spawn };
}
export const buildBarLot = (...a: Parameters<typeof buildBarLotSteps>) => finish(buildBarLotSteps(...a));

/**
 * The stalls between where you get out and the board on the courtyard wall take low cars only (Stall.low): a van or
 * a pickup parked there hid the board on a packed night (owner, 2026-11-30: getting out must face our name). A stall
 * counts when its centre lies in the wedge from `eye` to the board's two ends `a` and `b` (local metres), widened by
 * `margin` each side for the stall's own width and the step the lot can move you from the door.
 */
export function markSightStalls(stalls: Stall[], eye: P2, a: P2, b: P2, margin = 2.6): number {
  const ang = (p: P2) => Math.atan2(p[0] - eye[0], p[1] - eye[1]);
  const a0 = ang(a), a1 = ang(b), mid = Math.atan2(Math.sin(a0) + Math.sin(a1), Math.cos(a0) + Math.cos(a1));
  const half = Math.abs(Math.atan2(Math.sin(a0 - mid), Math.cos(a0 - mid))), far = Math.max(Math.hypot(a[0] - eye[0], a[1] - eye[1]), Math.hypot(b[0] - eye[0], b[1] - eye[1]));
  let n = 0;
  for (const s of stalls) {
    const d = Math.hypot(s.x - eye[0], s.z - eye[1]);
    if (s.mine || d < 0.5 || d > far) { s.low = false; continue; }
    const off = Math.abs(Math.atan2(Math.sin(ang([s.x, s.z]) - mid), Math.cos(ang([s.x, s.z]) - mid)));
    s.low = off < half + Math.atan2(margin, d);
    if (s.low) n++;
  }
  return n;
}

/** our own stand-in for your car: body, glasshouse and wheels in 152 triangles (vertex colour x paint), built the way
 *  Lot 57's private proxyGeometry builds a parked car's (L5) */
export function standInGeometry(len: number, wid: number, belt = 0.85, roof = 1.3, r = 0.33) {
  const parts: THREE.BufferGeometry[] = [];
  const tint = (g: THREE.BufferGeometry, v: number) => { const n = g.attributes.position.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(v), 3)); return g.index ? g.toNonIndexed() : g; };
  const body = new THREE.BoxGeometry(wid, belt - r * 0.6, len * 0.98); body.translate(0, r * 0.6 + (belt - r * 0.6) / 2, 0); parts.push(tint(body, 1));
  const cab = new THREE.BoxGeometry(wid * 0.86, roof - belt, len * 0.5); cab.translate(0, belt + (roof - belt) / 2, -len * 0.05); parts.push(tint(cab, 0.06));
  for (const z of [len * 0.33, -len * 0.33]) for (const s of [-1, 1]) { const w = new THREE.CylinderGeometry(r, r, 0.22, 8).rotateZ(Math.PI / 2); w.translate(s * (wid / 2 - 0.1), r, z); parts.push(tint(w, 0.04)); }
  const n = parts.reduce((a, g) => a + g.attributes.position.count, 0), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), colr = new Float32Array(n * 3);
  let o = 0;
  for (const g of parts) { pos.set(g.attributes.position.array as Float32Array, o * 3); nor.set(g.attributes.normal.array as Float32Array, o * 3); colr.set(g.attributes.color.array as Float32Array, o * 3); o += g.attributes.position.count; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(colr, 3));
  g.computeBoundingSphere();
  return g;
}
