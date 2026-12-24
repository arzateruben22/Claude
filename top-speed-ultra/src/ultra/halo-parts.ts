// What the OC Halo's cockpit (preview/cockpit-halo.ts, the driver's own view) and its body (halo-body.ts, halo-cabin.ts, the
// view from outside) must agree on, once: the yoke's grips, where the hands close, and the door mirror's pod, which is the
// body's own from both sides and carries the live glass from the seat.
import * as T from 'three';
import { clamp, sstep } from '../preview/car-kit';
import { EYE, RIM_R, THIN_RIM } from '../preview/spec';

/** the yoke, in the wheel's own plane: a grip's line at the angle `a` (radians from three o'clock, the right hand's; the left
 *  mirrors it), and its half-thickness. Between HOLD's two angles it is the thin rim the fists close on */
export const YOKE = { from: -0.74, to: 1.11, hold: [0.1, 0.985] as const, wing: -0.13 };
export function gripAt(a: number) { const up = sstep(YOKE.hold[1], YOKE.to, a), low = sstep(YOKE.hold[0], YOKE.from, a), r = RIM_R - 0.011 * up * up - 0.012 * low; return new T.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0.002 * up); }
export function gripR(a: number) {
  const end = (d: number, l: number) => Math.sqrt(Math.max(0, 1 - (1 - clamp(d / l, 0, 1)) ** 2)), body = THIN_RIM - 0.0012 * sstep(YOKE.hold[1], YOKE.hold[1] + 0.02, a) + 0.0008 * sstep(YOKE.hold[0], -0.3, a);
  return Math.max(0.0004, body * Math.min(end(a - YOKE.from, 0.07), end(YOKE.to - a, 0.055)));
}

/** the door mirrors: the pod's middle (right side), half-width, half-height and depth, and the glass's share of its back */
export const POD = { x: 1.012, y: 0.976, z: -0.665, w: 0.1, h: 0.05, d: 0.112, glass: 0.9 };
/** which way a pod looks: its glass halves the angle between the driver's eye and the road straight behind, as a driver sets it */
export function podFrame(s: -1 | 1) {
  const c = new T.Vector3(s * POD.x, POD.y, POD.z), n = EYE.clone().sub(c).normalize().add(new T.Vector3(s * 0.05, -0.02, 1).normalize()).normalize();
  const x = new T.Vector3(0, 1, 0).cross(n).normalize();
  return new T.Matrix4().makeBasis(x, n.clone().cross(x), n).setPosition(c);
}
/** the pod's outline at the angle `a`, in its own plane: a full, soft rectangle, `k` of its size */
export const podRim = (a: number, k = 1): [number, number] => { const c = Math.cos(a), s = Math.sin(a), e = 0.68; return [Math.sign(c) * Math.abs(c) ** e * POD.w * k, Math.sign(s) * Math.abs(s) ** e * POD.h * k * (s < 0 ? 0.94 : 1)]; };
/** where the live glass lies in the left pod: a hair in front of the pod's own */
export function podGlass() {
  const m = podFrame(-1).multiply(new T.Matrix4().makeTranslation(0, 0, POD.d / 2 - 0.0015)), p = new T.Vector3(), q = new T.Quaternion(); m.decompose(p, q, new T.Vector3());
  const w = 2 * POD.w * POD.glass, h = 2 * POD.h * POD.glass, sh = new T.Shape(Array.from({ length: 48 }, (_, i) => new T.Vector2(...podRim(i / 48 * Math.PI * 2, POD.glass)))), g = new T.ShapeGeometry(sh, 1), a = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < a.count; i++) uv.setXY(i, a.getX(i) / w + 0.5, a.getY(i) / h + 0.5);
  return { p, q, w, h, shape: g };
}
