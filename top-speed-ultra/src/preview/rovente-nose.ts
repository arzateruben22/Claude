// The Rovente's front, "Open nose": a race car for the road. A slim high beak floats over a full-width carbon wing; the
// air goes in under it, up a black ramp and out through two big openings in the hood. The fenders stand free either side
// as two tall sharp pods, their front edge one tall blade of light hooked inward at the bottom, three arrows beside it.
// rovente-tail.ts is the back. Car frame, metres, nothing here is warped. x below is always the half-width |x|.
import * as THREE from 'three';
import { curve, gridGeo, lerp, sstep, clamp, v3, type Kit, type V3 } from './car-kit';
import type { ShapeParams } from './car-shape';

type Strip = (path: V3[], normal: (i: number) => V3, width: number, lift?: number, key?: string, taper?: boolean) => void;
interface Body { shoulder(z: number): { Ws: number; Ys: number }; top(z: number, a: number): number; side(z: number, y: number): number }
type P2 = [number, number];

/** where the new front meets the old skin over the front wheels and at the cowl */
export const NOSE_JOIN = -1.2;
const Z0 = -2.12;   // the pods' first full section; ahead of it they draw in to a blade
const INNER = 0.462;   // the pods' inner walls stand just inside the wheel wells' own (0.47)

export function roventeNose(kit: Kit, P: ShapeParams, body: Body, arch: { z: number; cut: number }, high: boolean, led: Strip, beamAt: V3) {
  const ZA = arch.z - arch.cut - 0.0015, zW = arch.z - arch.cut + 0.0015;
  const N = high ? 1 : 0.6, cnt = (n: number) => Math.max(1, Math.round(n * N));
  const range = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * (i / n));

  // ------------------------------------------------------------------ the numbers
  const crestY = curve([[Z0, 0.725], [-1.9, 0.79], [-1.65, 0.85], [-1.4, 0.884], [NOSE_JOIN, body.top(NOSE_JOIN, 0.79)]]);
  const crestX = curve([[Z0, 0.8], [-1.7, 0.795], [NOSE_JOIN, 0.79]]);
  const innerX = curve([[Z0, 0.56], [-1.7, 0.575], [-1.4, 0.56], [NOSE_JOIN, 0.5]]);
  const blend = (z: number) => sstep(-1.5, NOSE_JOIN, z);
  const beakY = curve([[-2.5, 0.375], [-2.35, 0.415], [-2.1, 0.485], [-1.8, 0.56], [-1.5, 0.625], [-1.3, 0.655], [NOSE_JOIN, body.top(NOSE_JOIN, 0)]]);
  const beakX = curve([[-2.5, 0.012], [-2.44, 0.085], [-2.3, 0.135], [-2.05, 0.165], [-1.75, 0.195], [-1.45, 0.24], [NOSE_JOIN, 0.3]]);
  const lipZ = (x: number) => -1.5 + 0.13 * (x / INNER);   // the hood's front lip, swept back from the spine
  const hoodY = (z: number, x: number) => lerp(beakY(z) - 0.05 * Math.pow(x / INNER, 1.4), body.top(z, x), sstep(-1.4, NOSE_JOIN, z));
  // the pod's side ahead of the arch: from the skin's own section at the arch, in toward the front
  const sideX = (z: number, y: number) => body.side(Math.max(z, ZA), y) - 0.035 * sstep(ZA, Z0, z);
  const shoulder = (z: number) => {
    const s = body.shoulder(Math.max(z, ZA));
    return { x: s.Ws - 0.035 * sstep(ZA, Z0, z), y: lerp(crestY(z) - 0.115, s.Ys, z < ZA ? sstep(Z0, ZA, z) : 1) };
  };
  const sill = (z: number) => lerp(0.165, P.YSILL, sstep(Z0, ZA, z));

  // ------------------------------------------------------------------ the pod's front edge, bottom to top
  const EX = curve([[0, 0.655], [0.2, 0.668], [0.5, 0.728], [0.8, 0.81], [1, 0.862]]);
  const EY = (v: number) => lerp(0.155, 0.69, v);
  const EZ = curve([[0, -2.36], [0.2, -2.385], [0.5, -2.36], [0.8, -2.285], [1, -2.2]]);
  const E = (v: number) => v3(EX(v), EY(v), EZ(v));

  for (const sd of [-1, 1]) {
    const m = (p: V3) => v3(sd * p.x, p.y, p.z);
    // rows run front to back or bottom to top; the winding is taken from which way the face should look
    const sheet = (key: string, rows: V3[][], look: V3, uv = 0.24) => {
      const R = rows.map((r) => r.map(m)), i = Math.floor((R.length - 1) / 2), j = Math.floor((R[0].length - 1) / 2);
      const a = R[i][j], n = R[i + 1][j].clone().sub(a).cross(R[i][j + 1].clone().sub(a)).add(R[i + 1][j + 1].clone().sub(R[i][j + 1]).cross(R[i + 1][j + 1].clone().sub(R[i + 1][j])));
      const flip = n.dot(m(look)) < 0;
      kit.add(key, gridGeo(R, { flip }), null, uv);
    };
    const UP = v3(0, 1, 0), FRONT = v3(0, 0, -1), OUT = v3(1, 0, 0), IN = v3(-1, 0, 0), DOWN = v3(0, -1, 0);

    // ---------------------------------------------------------------- the pod's body
    const zs = [...range(Z0, ZA, cnt(12)), zW, ...range(zW, NOSE_JOIN, cnt(14)).slice(1)];
    const under = (z: number, p: V3) => { p.y = lerp(p.y, body.top(z, Math.min(p.x, body.shoulder(z).Ws)), blend(z)); return p; };
    const slope = (z: number, t: number) => {   // inner edge to crest, a hollow in it so the crest stays sharp
      const xi = innerX(z), xc = crestX(z), yc = crestY(z);
      return under(z, v3(lerp(xi, xc, t), yc - 0.075 * (1 - t) - 0.022 * Math.sin(Math.PI * t), z));
    };
    const brow = (z: number, t: number) => {    // crest to shoulder, a full curve over the tyre
      const xc = crestX(z), s = shoulder(z), a = t * Math.PI / 2;
      return under(z, v3(lerp(xc, s.x, Math.sin(a)), lerp(crestY(z), s.y, 1 - Math.cos(a)), z));
    };
    const flank = (z: number, t: number) => { const s = shoulder(z), y = lerp(sill(z), s.y, t); return v3(sideX(z, Math.min(y, body.shoulder(Math.max(z, ZA)).Ys)), y, z); };
    const wall = (z: number, t: number) => { const b = slope(z, 0), y = lerp(0.12, b.y, t); return v3(lerp(INNER, b.x, Math.pow(t, 1.6)), y, z); };
    const T = (n: number) => range(0, 1, cnt(n));
    sheet('paint', zs.map((z) => T(8).map((t) => slope(z, t))), UP, 1);
    sheet('paint', zs.map((z) => T(10).map((t) => brow(z, t))), UP, 1);
    sheet('paint', zs.filter((z) => z <= ZA + 1e-6).map((z) => T(12).map((t) => flank(z, t))), OUT, 1);
    sheet('paint', zs.map((z) => T(8).map((t) => wall(z, t))), IN, 1);

    // ---------------------------------------------------------------- the pod's front: drawn in to the blade edge
    const S = range(0, 1, cnt(9));
    const outer = (s: number, v: number) => {   // a full flank that closes on the edge like a hatchet
      const a = E(v * 0.86), b = flank(Z0, v), c = v3(b.x + 0.004, b.y, lerp(b.z, a.z, 0.62));
      return a.multiplyScalar((1 - s) ** 2).addScaledVector(c, 2 * s * (1 - s)).addScaledVector(b, s * s);
    };
    const cap = (s: number, k: number) => {     // the top: shoulder, crest and inner edge run to the edge's top
      const b = k < 0.5 ? brow(Z0, 1 - k * 2) : slope(Z0, 2 - k * 2), a = E(k < 0.5 ? 0.86 + 0.28 * k : 1 - 0.14 * (k - 0.5));
      const c = v3(b.x, b.y - 0.012, lerp(b.z, a.z, 0.5));
      return a.multiplyScalar((1 - s) ** 2).addScaledVector(c, 2 * s * (1 - s)).addScaledVector(b, s * s);
    };
    sheet('paint', T(14).map((v) => S.map((s) => outer(s, v))), OUT, 1);
    sheet('paint', range(0, 0.5, cnt(8)).map((k) => S.map((s) => cap(s, k))), UP, 1);
    sheet('paint', range(0.5, 1, cnt(8)).map((k) => S.map((s) => cap(s, k))), UP, 1);
    // the face turned to the middle: a red lip along the edge, then a step down into the lamp's black slot
    const VT = 0.93, LIP = 0.075;
    const face = (s: number, v: number, d = 0) => E(v * VT).lerp(wall(Z0, v), s).add(v3(0.35 * d, 0, d));
    const V = T(16);
    sheet('paint', V.map((v) => [0, LIP].map((s) => face(s, v))), FRONT, 1);
    sheet('rubber', V.map((v) => [face(LIP, v), face(LIP + 0.03, v, 0.03)]), IN);
    sheet('trim', V.map((v) => range(LIP + 0.03, 1, 6).map((s) => face(s, v, 0.03 * (1 - sstep(0.8, 1, s))))), FRONT, 0.05);
    // a red lid over the slot
    sheet('paint', [[0.985, -0.012], [1, -0.012], [1, 0.03]].map(([v, d]) => S.map((s) => face(s, v, d * (1 - s * 0.6)))), FRONT, 1);
    // the pod's floor
    sheet('carbon', [...S.map((s) => [face(s, 0), outer(s, 0)]), ...zs.filter((z) => z > Z0 && z <= ZA).map((z) => [wall(z, 0), flank(z, 0)])], DOWN, 0.4);

    // ---------------------------------------------------------------- the lamps, drawn in the front view on that face
    const onFace = (x: number, y: number, d: number) => {
      let v = 0.5, s = 0.5;
      for (let i = 0; i < 12; i++) {
        const lo = E(v * VT), hi = wall(Z0, v); s = (x - lo.x) / (hi.x - lo.x);
        v = clamp(v + (y - lerp(lo.y, hi.y, s)) / 0.53, -0.1, 1.1);
      }
      return face(s, v, d);
    };
    const stroke = (key: string, pts: P2[], w: (t: number) => number, d: number) => {
      const seg = high ? 0.008 : 0.016, q: P2[] = [], corner: boolean[] = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const [a, b] = [pts[i], pts[i + 1]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / seg));
        for (let k = 0; k < n; k++) { q.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]); corner.push(k === 0 && i > 0); }
      }
      q.push(pts[pts.length - 1]); corner.push(false);
      const cum = [0]; for (let i = 1; i < q.length; i++) cum.push(cum[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]));
      const dir = (i: number, j: number): P2 => { const x = q[j][0] - q[i][0], y = q[j][1] - q[i][1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
      const A: V3[] = [], B: V3[] = [];
      q.forEach((c, i) => {
        const din = dir(Math.max(0, i - 1), Math.max(1, i)), dout = dir(Math.min(i, q.length - 2), Math.min(i + 1, q.length - 1));
        let nx = -(din[1] + dout[1]), ny = din[0] + dout[0]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
        const h = w(cum[i] / cum[cum.length - 1]) / 2 * (corner[i] ? 1 / Math.max(0.35, nx * -dout[1] + ny * dout[0]) : 1);
        A.push(m(onFace(c[0] + nx * h, c[1] + ny * h, d))); B.push(m(onFace(c[0] - nx * h, c[1] - ny * h, d)));
      });
      let g = gridGeo([A, B]);
      if (g.attributes.normal.getZ(1) > 0) g = gridGeo([A, B], { flip: true });
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < q.length; i++) { uv.setXY(i, i / (q.length - 1), 0); uv.setXY(q.length + i, i / (q.length - 1), 1); }
      if (key !== 'lamp') g.setAttribute('across', new THREE.BufferAttribute(new Float32Array(q.length * 6), 3));
      kit.add(key, g);
    };
    // the blade: tall and slim, a point at the top; at the bottom it hooks inward to a claw's point
    const along = (v: number, off: number): P2 => { const e = E(v * VT); return [e.x - off, e.y]; };
    const blade: P2[] = [along(0.97, 0.03), along(0.8, 0.036), along(0.6, 0.042), along(0.42, 0.046), along(0.27, 0.05), [0.6, 0.243], [0.535, 0.228], [0.49, 0.25]];
    const bw = (t: number) => 0.034 * Math.pow(Math.min(1, t / 0.55 + 0.12), 0.8) * (1 - 0.88 * sstep(0.7, 1, t));
    stroke('lamp', blade, bw, 0.018);
    stroke(sd < 0 ? 'sigL' : 'sigR', blade.slice(0, 6), (t) => bw(t * 0.75) * 1.15, 0.013);
    [[0.665, 0.545, 1], [0.635, 0.455, 0.88], [0.605, 0.372, 0.76]].forEach(([x, y, k]) => {
      const h = 0.038 * k, w = 0.05 * k;
      stroke('lamp', [[x + w, y + h], [x - w * 0.6, y], [x + w * 0.75, y - h]], (t) => 0.018 * k * (0.35 + 0.65 * Math.sin(Math.PI * clamp(t, 0.04, 0.96))), 0.02);
    });
    if (sd > 0) beamAt.copy(onFace(...along(0.6, 0.042), 0)).add(v3(0, 0, -0.03));

    // ---------------------------------------------------------------- louvres on the pod's top, over the wheel
    for (let i = 0; i < 4; i++) {
      const z = -1.83 + i * 0.135, on = (t: number, dz: number, lift: number) => { const p = slope(z + dz + 0.05 * (1 - t), lerp(0.14, 0.86, t)); p.y += lift; return p; };
      const U = T(8);
      sheet('scoop', [U.map((t) => on(t, -0.032, 0.0035)), U.map((t) => on(t, 0.045, 0.0035))], UP);
      sheet('carbon', [U.map((t) => on(t, 0.045, 0.004)), U.map((t) => on(t, -0.012, 0.027 * Math.sin(Math.PI * lerp(0.12, 0.88, t))))], v3(0, 1, 0.2), 0.4);
    }

    // ---------------------------------------------------------------- the beak and the spine behind it
    const zb = [...range(-2.5, -2.3, cnt(8)), ...range(-2.3, -1.3, cnt(16)).slice(1)];
    const drop = (z: number) => lerp(0.022, 0.05, sstep(-2.5, -2.1, z));
    const ridge = (z: number, t: number) => v3(beakX(z) * t, beakY(z) - drop(z) * Math.pow(t, 1.5), z);
    const thick = (z: number) => lerp(0.018, 0.05, sstep(-2.5, -2.0, z));
    const cheek = (z: number, t: number) => { const p = ridge(z, 1); return v3(p.x * lerp(1, 0.94, t), p.y - thick(z) * t, z); };
    const keel = (z: number, t: number) => { const p = cheek(z, 1); return v3(p.x * (1 - t), p.y - 0.05 * t * sstep(-2.5, -2.2, z), z); };
    sheet('paint', zb.map((z) => T(6).map((t) => ridge(z, t))), UP, 1);
    sheet('paint', zb.map((z) => [0, 1].map((t) => cheek(z, t))), OUT, 1);
    sheet('carbon', zb.map((z) => [0, 0.5, 1].map((t) => keel(z, t))), DOWN, 0.4);

    // ---------------------------------------------------------------- the hood behind the openings, its lip rolled down
    const xh = range(0, INNER + 0.004, cnt(16));
    const hood = range(0, 1, cnt(10)).map((k) => xh.map((x) => { const z = lerp(lipZ(x), NOSE_JOIN, k); return v3(x, hoodY(z, x) + 0.001, z); }));
    sheet('paint', hood, UP, 1);
    const roll = (dy: number, dz: number) => xh.map((x) => { const z = lipZ(x); return v3(x, hoodY(z, x) + dy, z + dz); });
    sheet('paint', [roll(0.001, 0), roll(-0.008, -0.012), roll(-0.03, -0.012)], FRONT, 1);
    sheet('carbon', [roll(-0.03, -0.012), roll(-0.045, 0.02), roll(-0.09, 0.05)], FRONT, 0.4);

    // ---------------------------------------------------------------- the duct: a honeycomb mouth, a black ramp up and out
    const ramp = (t: number, x: number) => { const z1 = lipZ(x) + 0.05, y1 = hoodY(lipZ(x), x) - 0.07; return v3(x, lerp(0.1, y1, Math.pow(t, 0.85)), lerp(-2.02, z1, t ** 1.25)); };
    const xr = range(0, INNER + 0.01, 8);
    sheet('scoopMesh', range(0, 0.42, 6).map((t) => xr.map((x) => ramp(t, x))), FRONT, 1);
    sheet('rubber', range(0.42, 1, 8).map((t) => xr.map((x) => ramp(t, x))), v3(0, 1, -1));
    for (const x of [0.3, 0.385]) {   // two blades standing in each opening
      const rows = range(0.3, 0.97, cnt(10)).map((t) => { const p = ramp(t, x), h = 0.13 * Math.sin(Math.PI * Math.min(1, (t - 0.25) / 0.75 * 0.62)); return [p, v3(p.x, p.y + h, p.z - 0.06)]; });
      sheet('carbon', rows, IN, 0.4); sheet('carbon', rows, OUT, 0.4);
    }
    sheet('dark', [[v3(0, 0.095, -2.36), v3(0.93, 0.095, -2.36)], [v3(0, 0.075, -1.66), v3(0.93, 0.075, -1.66)]], UP);
    sheet('dark', [[v3(0, 0.09, -2.36), v3(0.93, 0.09, -2.36)], [v3(0, 0.07, -1.66), v3(0.93, 0.07, -1.66)]], DOWN);

    // ---------------------------------------------------------------- the wing, its flap, the pylons and the end plates
    const foil = (x0: number, x1: number, le: (x: number) => V3, chord: (x: number) => number, pitch: number, thick: number, n: number) => {
      const prof: P2[] = [[1, 0.05], [0.7, 0.55], [0.35, 1], [0.1, 0.8], [0, 0.1], [0.06, -0.45], [0.35, -0.3], [1, 0]];
      const xs = range(x0, x1, n);
      const at = (x: number, [u, w]: P2) => { const o = le(x), c = chord(x); return v3(x, o.y + u * c * Math.sin(pitch) + w * thick, o.z + u * c * Math.cos(pitch)); };
      sheet('carbon', prof.slice(0, 5).map((p) => xs.map((x) => at(x, p))), v3(0, 1, -0.4), 0.4);
      sheet('carbon', prof.slice(4).map((p) => xs.map((x) => at(x, p))), DOWN, 0.4);
    };
    const le = (x: number) => v3(x, 0.118 - 0.03 * sstep(0.1, 0.6, x), -2.545 + 0.17 * (x / 0.96) ** 2);
    foil(0, 0.965, le, (x) => lerp(0.3, 0.2, x), 0.02, 0.013, cnt(20));
    const fl = (x: number) => v3(x, 0.135 + 0.02 * sstep(0.2, 0.9, x), le(x).z + 0.13);
    foil(0.2, 0.955, fl, (x) => lerp(0.13, 0.1, x), 0.42, 0.01, cnt(14));
    const gold = range(0, 0.965, cnt(24)).map((x) => m(le(x).add(v3(0, 0.002, -0.003))));
    led(sd < 0 ? gold.reverse() : gold, () => v3(0, 0.25, -1).normalize(), 0.013, 0.001);
    const solid = (pts: P2[], x: number, t: number, lean = 0) => {   // a plate in the side view (z, y), t thick
      const f = (o: number) => pts.map(([z, y]) => v3(x + o + lean * (y - 0.1), y, z));
      for (const [o, look] of [[-t / 2, IN], [t / 2, OUT]] as [number, V3][]) {
        const r = f(o), c = r.reduce((a, p) => a.add(p), v3(0, 0, 0)).multiplyScalar(1 / r.length);
        sheet('carbon', [[...r, r[0]].map(() => c), [...r, r[0]]], look, 0.4);
      }
      const a = f(-t / 2), b = f(t / 2);
      a.forEach((p, i) => { const j = (i + 1) % a.length, e = a[j].clone().sub(p); sheet('carbon', [[p, a[j]], [b[i], b[j]]], v3(0, e.z, -e.y).multiplyScalar(area(pts) > 0 ? -1 : 1), 0.4); });
    };
    solid([[-2.4, 0.075], [-2.36, 0.2], [-2.2, 0.335], [-2.05, 0.35], [-2.12, 0.075]], 0.968, 0.012, 0.03);
    solid([[-2.42, 0.11], [-2.4, 0.3], [-2.2, 0.36], [-2.3, 0.11]], 0.075, 0.014);
    // the dive planes: two sharp blades rising back along each pod's flank
    for (const [y0, y1, za, zc, w] of [[0.29, 0.36, -2.31, -1.8, 0.075], [0.4, 0.475, -2.24, -1.76, 0.06]]) {
      const rows = (h: number) => range(0, 1, cnt(8)).map((t) => { const z = lerp(za, zc, t), y = lerp(y0, y1, t ** 1.5), x = z < Z0 ? outer(clamp((z + 2.33) / (Z0 + 2.33), 0, 1), clamp((y - 0.165) / 0.45, 0, 1)).x : sideX(z, y); return [v3(x - 0.03, y + h, z), v3(x + w * Math.pow(t, 0.6), y - 0.012 + h * 0.4, z)]; });
      sheet('carbon', rows(0.004), UP, 0.4); sheet('carbon', rows(-0.004), DOWN, 0.4);
      const a = rows(0.004), b = rows(-0.004);
      sheet('carbon', [a.map((r) => r[1]), b.map((r) => r[1])], OUT, 0.4);
      const n = a.length - 1; sheet('carbon', [a[n], b[n]], v3(0, 0, 1), 0.4);
    }
  }
  // the round gold R, on the beak
  const z = -2.2, n = v3(0, 1, -(beakY(z + 0.02) - beakY(z - 0.02)) / 0.04).normalize(), up = v3(0, 1, 0).addScaledVector(n, -n.y).normalize(), right = up.clone().cross(n).normalize();
  const disc = new THREE.CircleGeometry(0.05, 40);
  disc.applyMatrix4(new THREE.Matrix4().makeBasis(right, up, n)); disc.translate(0, beakY(z) + 0.004, z);
  kit.add('emblem', disc);
}
const area = (p: P2[]) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
