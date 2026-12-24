// The steering wheels' rims under a hand: the shared one, the Rovente's own, the Vespera's thin wood, the Halo's open grips. The driving
// arms (arms.ts) and the realistic hands (cast-hands.ts, tools/wheel-hands) take the rim from here, so they close round the same thing.
import * as THREE from 'three';
import { GRIP, RIM_R, THIN_RIM, HALO_GRIP, rimAt, rimA, rimB } from '../../preview/spec';
import { RIM as SCAR_RIM, GRIP_U as SCAR_GRIP_U } from '../../preview/scarlatta-wheel';
import { rimTable, type RimG } from '../../preview/hands-wheel';
import type { V3 } from './geo';
import type { RimKind } from './wheel-hands';

// ------------------------------------------------------------------------------------------------ the rim's frame
/** the rim under the right hand, s metres along it from the grip's middle (s > 0 toward twelve): the centreline
 *  point, the direction along it, the outward normal in the wheel's plane, the section's half-sizes across the plane
 *  (a) and toward the driver (b) and its roll about the rim's line (the wheel's own frame: x right, y up, z toward the
 *  driver) */
export interface RimAt { p: THREE.Vector3; t: THREE.Vector3; n: THREE.Vector3; a: number; b: number; roll: number }
export type Rim = (s: number) => RimAt;
function sharedRim(): Rim {
  const a0 = (GRIP.right.deg * Math.PI) / 180;
  return (s) => {
    const ang = a0 + s / RIM_R;
    return { p: rimAt(ang), t: new THREE.Vector3(-Math.sin(ang), Math.cos(ang), 0), n: new THREE.Vector3(Math.cos(ang), Math.sin(ang), 0), a: rimA(ang), b: rimB(ang), roll: 0 };
  };
}
/** the OC Vespera's wood rim: the same circle, thin and round in section (preview/cockpit-vespera.ts THIN_RIM) */
function thinRim(): Rim {
  const at = sharedRim();
  return (s) => { const r = at(s), a = Math.atan2(r.n.y, r.n.x); r.p.set(Math.cos(a) * RIM_R, Math.sin(a) * RIM_R, 0); r.a = r.b = THIN_RIM; return r; };
}
/** the OC Halo's open yoke: the same thin round grip, drawn in a little and rounded off at each end (preview/cockpit-halo.ts gripAt, gripR) */
function haloRim(): Rim {
  const at = sharedRim(), G = HALO_GRIP, st = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, end = (d: number, l: number) => Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, Math.max(0, d / l))) ** 2));
  return (s) => { const r = at(s), a = Math.atan2(r.n.y, r.n.x), up = st(G.hold[1], G.to, a), low = st(G.hold[0], G.from, a), R = RIM_R - 0.011 * up * up - 0.012 * low; r.p.set(Math.cos(a) * R, Math.sin(a) * R, 0.002 * up);
    r.a = r.b = Math.max(0.0004, (THIN_RIM - 0.0012 * st(G.hold[1], G.hold[1] + 0.02, a) + 0.0008 * st(G.hold[0], -0.3, a)) * Math.min(end(a - G.from, 0.07), end(G.to - a, 0.055))); return r; };
}
export const rimFor = (kind?: RimKind): Rim => kind === 'scarlatta' ? scarlattaRim() : kind === 'thin' ? thinRim() : kind === 'halo' ? haloRim() : sharedRim();
function scarlattaRim(): Rim {
  // f: the share of the loop clockwise from twelve; the right grip's middle at GRIP_U / 2, toward twelve is down in f
  let len = 0;
  const q0 = new THREE.Vector3(), q1 = new THREE.Vector3();
  for (let i = 0; i < 1000; i++) { SCAR_RIM.at(i / 1000, q0); SCAR_RIM.at((i + 1) / 1000, q1); len += q0.distanceTo(q1); }
  const f0 = SCAR_GRIP_U / 2;
  return (s) => {
    const f = f0 - s / len, F = SCAR_RIM.frame(f), D = SCAR_RIM.dims(SCAR_RIM.uOf(f));
    const t = SCAR_RIM.at(f - 0.0015).sub(SCAR_RIM.at(f + 0.0015)).normalize();
    // (the section's thumb swell: hands.ts's thumb rest, a few % at the grip's upper end; taken as a bigger box)
    return { p: F.p, t, n: F.n, a: D.a * (1 + D.thumb), b: D.b * (1 + D.thumb), roll: D.roll };
  };
}

/** a rim as the realistic hands take it (preview/hands-wheel.ts), in millimetres */
export function rimOf(kind: RimKind): RimG {
  const r = rimFor(kind), mm = (v: THREE.Vector3, k = 1): V3 => [v.x * k, v.y * k, v.z * k];
  return rimTable((s) => { const q = r(s / 1000); return { p: mm(q.p, 1000), t: mm(q.t), n: mm(q.n), a: q.a * 1000, b: q.b * 1000, roll: q.roll }; });
}
