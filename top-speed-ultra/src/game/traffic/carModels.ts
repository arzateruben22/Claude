// Traffic vehicles: the realism preview's lofted bodies (src/preview/traffic.ts: sedan, coupe, SUV, pickup, van, box
// truck, and the tractor-trailer semi, with the glass band and vertex-coloured trim) plus the game's own instanced
// wheels and lamps. Model frame: -z forward, +x right, y up, origin on the ground at the middle.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { trafficParts, TrafficKind } from '../../preview/traffic';
import { Build } from '../pursuit/show/groundModels';

export interface CarClass {
  id: string; len: number; wid: number; height: number; mass: number; weight: number; lanes: number[];   // height: the roof (a semi: its trailer's top)
  body: THREE.BufferGeometry; glass: THREE.BufferGeometry; tail: THREE.BufferGeometry; head: THREE.BufferGeometry;
  trim?: THREE.BufferGeometry;       // grille, bumpers, mirrors, box, bed: vertex-coloured, one shared material
  wheels: [number, number, number][]; wheelR: number; blink: [number, number, number][];
  speed: [number, number];           // m/s range they like
  fixedColor?: number[];             // trucks: white, a few fleet colours
}
function box(w: number, h: number, l: number, x: number, y: number, z: number, r = 0.04) {
  const g = new RoundedBoxGeometry(w, h, l, 2, r); g.translate(x, y, z); return g.index ? g.toNonIndexed() : g;
}
const clean = (gs: THREE.BufferGeometry[]) => mergeGeometries(gs.map((g) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k); return n; }))!;
// A vehicle's lamps: the lenses (opaque: alpha 1), and round each a glow for the dark (freeway pass 1): a fan in the
// lamp's own plane, its colour falling to nothing at the rim, alpha 0. Traffic's lamp material adds what has alpha 0
// to the picture and covers with what has alpha 1, so both are one mesh and one draw call; it scales the glow by the
// dark and folds it away by day. glow: [radius, strength], facing: +1 back (tail lamps), -1 front (headlamps).
function lights(spots: [number, number, number, number, number][], color: [number, number, number], glow: [number, number], facing: 1 | -1) {
  const gs = spots.map(([w, h, x, y, z]) => box(w, h, 0.05, x, y, z, 0.012));
  const g = clean(gs), lens = g.attributes.position.count;
  const N = 8, pos: number[] = [], col: number[] = [];
  const [R, K] = glow, hot = [color[0] * K, color[1] * K, color[2] * K];
  for (const [, , x, y, z] of spots) {
    const zz = z + facing * 0.04;
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
      // (wound to face out of the car: +z for the tail lamps, -z for the headlamps)
      const A = [x + Math.cos(a0) * R, y + Math.sin(a0) * R * 0.8, zz], B = [x + Math.cos(a1) * R, y + Math.sin(a1) * R * 0.8, zz];
      pos.push(x, y, zz, ...(facing > 0 ? A : B), ...(facing > 0 ? B : A));
      col.push(hot[0], hot[1], hot[2], 0, 0, 0, 0, 0, 0, 0, 0, 0);
    }
  }
  const p = new Float32Array(lens * 3 + pos.length), c = new Float32Array(lens * 4 + col.length), nrm = new Float32Array(lens * 3 + pos.length);
  p.set(g.attributes.position.array as Float32Array); p.set(pos, lens * 3);
  nrm.set(g.attributes.normal.array as Float32Array); for (let i = lens * 3 + 2; i < nrm.length; i += 3) nrm[i] = facing;
  for (let i = 0; i < lens; i++) { c[i * 4] = color[0]; c[i * 4 + 1] = color[1]; c[i * 4 + 2] = color[2]; c[i * 4 + 3] = 1; }
  c.set(col, lens * 4);
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(p, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); out.setAttribute('color', new THREE.BufferAttribute(c, 4));
  return out;
}

// a class from the preview's traffic bodies, with the game's own wheels (they turn) and lamps (they brake and blink)
function fromPreview(id: string, kind: TrafficKind, opts: { mass: number; weight: number; speed: [number, number]; lanes?: number[]; fixedColor?: number[] }): CarClass {
  const p = trafficParts(kind, 'phone', { wheels: false }), S = p.spec, L = S.len / 2, W2 = S.wid / 2;
  const tailY = S.box ? 1.0 : S.rig ? S.rig.trailerY[0] - 0.08 : S.deck - 0.14, headY = S.hood - 0.12;
  const tail = lights([[0.36, 0.11, -W2 * 0.78, tailY, L + 0.005], [0.36, 0.11, W2 * 0.78, tailY, L + 0.005]], [0.55, 0.04, 0.05], [0.62, 1.5], 1);
  const head = lights([[0.32, 0.09, -W2 * 0.7, headY, -L - 0.005], [0.32, 0.09, W2 * 0.7, headY, -L - 0.005]], [0.9, 0.9, 0.85], [0.8, 1.1], -1);
  return {
    id, len: S.len, wid: S.wid, height: S.rig ? S.rig.trailerY[1] : S.roof, lanes: opts.lanes ?? [0, 1, 2, 3], body: p.paint, glass: p.glass, trim: p.trim, tail, head, wheelR: S.r,
    wheels: S.axles.flatMap((z) => [[-S.track, S.r, z], [S.track, S.r, z]] as [number, number, number][]),
    blink: [[-W2 + 0.08, tailY + 0.1, L + 0.01], [W2 - 0.08, tailY + 0.1, L + 0.01]],
    mass: opts.mass, weight: opts.weight, speed: opts.speed, fixedColor: opts.fixedColor,
  };
}

export function buildClasses(): CarClass[] {
  const sedan = fromPreview('sedan', 'sedan', { mass: 1550, weight: 34, speed: [27, 36] });
  const suv = fromPreview('suv', 'suv', { mass: 2150, weight: 28, speed: [26, 34] });
  const sports = fromPreview('sports', 'coupe', { mass: 1500, weight: 8, speed: [31, 40] });
  const pickup = fromPreview('pickup', 'pickup', { mass: 2400, weight: 12, speed: [26, 33] });
  const van = fromPreview('van', 'van', { mass: 2300, weight: 8, speed: [25, 32], lanes: [1, 2, 3], fixedColor: [0xf2f2f0, 0xe8e8e2, 0xf4f4f2, 0x2c4f8a, 0x8d9196] });
  const bt = fromPreview('truck', 'boxTruck', { mass: 7500, weight: 7, speed: [24, 28], lanes: [2, 3], fixedColor: [0xf2f2ef, 0xe8e8e2, 0xf4f4f2, 0x2c4f8a, 0xc9302c] });
  const semi = fromPreview('semi', 'semi', { mass: 16000, weight: 8, speed: [24, 28], lanes: [2, 3], fixedColor: [0xf4f4f2, 0xf0f0ec, 0xdedcd6, 0xb8bcc2, 0x8a1c1c, 0x1e3a8a] });
  return [sedan, suv, sports, pickup, van, bt, semi];
}

// one wheel: dark tyre, a silver face with darker spoke gaps so you can see it turn
export function wheelGeometry() {
  const tyre = new THREE.CylinderGeometry(1, 1, 0.22, 20).rotateZ(Math.PI / 2);
  const face = new THREE.CircleGeometry(0.66, 20).rotateY(Math.PI / 2);
  face.translate(0.112, 0, 0);
  const face2 = face.clone(); face2.rotateY(Math.PI);
  const g = clean([tyre, face, face2]);
  const pos = g.attributes.position, c = new Float32Array(pos.count * 3);
  // (a colour a triangle, not a point: shared points ran the spokes together into one pale disc, and lit the tyre's side from its middle)
  for (let i = 0; i < pos.count; i += 3) {
    const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3, z = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const onFace = Math.abs(pos.getX(i)) > 0.111 && Math.abs(pos.getX(i + 1)) > 0.111;
    const spoke = Math.floor(((Math.atan2(z, y) + Math.PI) / (Math.PI * 2)) * 10) % 2 === 0;
    c.fill(onFace ? (spoke ? 0.5 : 0.1) : 0.06, i * 3, i * 3 + 9);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

/** a lorry's wheel (the box truck, and the armoured truck of a Pursuit): a deep steel rim. A tyre with a sidewall, a bright lip, a
 * dark well, a dished disc with eight hand holes and a hub that stands out of it. Every face keeps its own flat colour, so it is a rim
 * from any distance and seen to turn. (Nothing past x 0.111: from there wheelShade paints a car's five spokes.) */
export function lorryWheelGeometry() {
  type C = readonly [number, number, number];
  const b = new Build(), N = 16, g = (k: number): C => [k, k * 1.01, k * 1.04], TYRE = g(0.045), WALL = g(0.075), LIP = g(0.46), WELL = g(0.05), DISC = g(0.27), DISC2 = g(0.22), HUB = g(0.36), CAP = g(0.24);
  const at = (x: number, r: number, k: number) => { const a = (k / N) * 2 * Math.PI; return [x, r * Math.sin(a), r * Math.cos(a)]; };
  const band = (s: number, x0: number, r0: number, x1: number, r1: number, col: (k: number) => C) => {
    for (let k = 0; k < N; k++) { const p = at(s * x0, r0, k), q = at(s * x0, r0, k + 1), u = at(s * x1, r1, k + 1), v = at(s * x1, r1, k), c = col(k); if (s > 0) b.quad(p, v, u, q, c); else b.quad(p, q, u, v, c); }
  };
  for (let k = 0; k < N; k++) b.quad(at(-0.1, 1, k), at(0.1, 1, k), at(0.1, 1, k + 1), at(-0.1, 1, k + 1), TYRE);
  for (const s of [1, -1]) {
    band(s, 0.1, 1, 0.11, 0.72, () => WALL); band(s, 0.11, 0.72, 0.108, 0.64, () => LIP); band(s, 0.108, 0.64, 0.01, 0.56, () => WELL);
    band(s, 0.01, 0.56, 0.03, 0.36, (k) => (k % 2 ? WELL : DISC)); band(s, 0.03, 0.36, 0.045, 0.24, (k) => (k % 2 ? DISC2 : DISC)); band(s, 0.045, 0.24, 0.11, 0.17, () => HUB);
    for (let k = 0; k < N; k++) { const o = [s * 0.11, 0, 0], p = at(s * 0.11, 0.17, k), q = at(s * 0.11, 0.17, k + 1); if (s > 0) b.tri(o, q, p, CAP); else b.tri(o, p, q, CAP); }
  }
  return b.done();
}

export const PAINTS = [0xf2f2f0, 0xf2f2f0, 0xe9e9e6, 0x111214, 0x111214, 0x1c1d20, 0x8d9196, 0x8d9196, 0xb5b8bc, 0x5d6168, 0x5d6168, 0x23395f, 0x7f1416, 0xb7a68c, 0x2c4a3a, 0x3f4a59];
