// The aircraft over a Pursuit, made in code: the news helicopter (Heat 3), the police helicopter "Air One" (Heat 4) and
// the two jets of "Falcon flight" (Heat 5). Our own shapes: no real type, maker, agency or marking.
//
// All of them are ONE buffer, drawn by one mesh in one draw call. Each vertex says which moving part it belongs to
// (`part`: the shader moves it with that part's matrix) and how it is painted (`kind`: glass, panel lines and stripes are
// drawn by the shader from the place on the body, so they stay sharp and cost no triangles and no texture). They stand
// in the buffer in the order they join the chase (news, police, jets), so a heat draws only its own share of it.
// Metres; +z the nose, +y up, +x its left.

import * as THREE from 'three';

export const PART = { news: 0, newsTail: 1, cop: 2, copTail: 3, lamp: 4, jetA: 5, jetB: 6 } as const;
export const PARTS = 7;
export const KIND = { paint: 0, heli: 1, jet: 2, lit: 3, metal: 4, canopy: 5, black: 6 } as const;
/** how fine: how many sides a body has, and whether the small fittings are there */
export type Fine = 'high' | 'low';

/** places on the aircraft the lights, discs and trails are hung from */
export const HELI = { rotor: { y: 2.12, z: 0.1, r: 5.3 }, tail: { x: 0.34, y: 1.0, z: -6.75, r: 0.95 }, lamp: { x: 0.62, y: -1.0, z: 1.75 }, beacon: { y: 1.98, z: -6.95 }, belly: { y: -0.72, z: -0.4 }, side: { x: 1.02, y: 0.1, z: 0.1 } };
export const JET = { nozzle: { x: 0.62, y: 0.02, z: -7.45 }, tip: { x: 5.25, y: -0.02, z: -3.9 }, land: { y: -0.62, z: 2.6 }, len: 15.4 };

/** the black spy plane of Unstoppable Heat: the same places on it */
export const SPY = { nozzle: { x: 2.35, y: 0.12, z: -7.0 }, tip: { x: 6.3, y: 0.02, z: -6.1 } };

type V3 = [number, number, number];
type RGB = [number, number, number];
const C = {
  white: [0.86, 0.87, 0.88] as RGB, red: [0.62, 0.05, 0.04] as RGB, ink: [0.018, 0.021, 0.027] as RGB, navy: [0.022, 0.034, 0.07] as RGB,
  steel: [0.24, 0.25, 0.27] as RGB, dark: [0.03, 0.032, 0.036] as RGB, grey: [0.33, 0.36, 0.4] as RGB, pale: [0.5, 0.53, 0.56] as RGB, amber: [0.75, 0.28, 0.03] as RGB, nozzle: [0.09, 0.08, 0.078] as RGB,
};

class Build {
  pos: number[] = []; nor: number[] = []; col: number[] = []; tag: number[] = []; idx: number[] = [];
  part = 0; kind = 0;
  get n() { return this.pos.length / 3; }
  vert(p: V3, n: V3, c: RGB) {
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0] / l, n[1] / l, n[2] / l); this.col.push(c[0], c[1], c[2]); this.tag.push(this.part, this.kind);
    return this.n - 1;
  }
  tri(a: V3, b: V3, c: V3, col: RGB) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (Math.hypot(...n) < 1e-9) return;
    this.idx.push(this.vert(a, n, col), this.vert(b, n, col), this.vert(c, n, col));
  }
  quad(a: V3, b: V3, c: V3, d: V3, col: RGB) { this.tri(a, b, c, col); this.tri(a, c, d, col); }

  /**
   * A body lofted through stations from front to back, smooth all round. Each: z, the middle's height, the half width, the
   * height over and under the middle, and how square it is (1 round .. 3 boxy). `x`: moved sideways. Its ends are closed.
   */
  loft(st: { z: number; y: number; w: number; up: number; dn: number; sq?: number }[], sides: number, col: (z: number, a: number, y: number) => RGB, x = 0) {
    const at = (i: number, j: number): V3 => {
      const s = st[i], a = (j / sides) * Math.PI * 2, e = 1 / (s.sq ?? 1), c = Math.cos(a), k = Math.sin(a);
      return [x + s.w * Math.sign(c) * Math.abs(c) ** e, s.y + (k > 0 ? s.up : s.dn) * Math.sign(k) * Math.abs(k) ** e, s.z];
    };
    const base = this.n, m = st.length;
    for (let i = 0; i < m; i++) for (let j = 0; j < sides; j++) {
      const p = at(i, j), a = at(i, (j + 1) % sides), b = at(i, (j + sides - 1) % sides), f = at(Math.max(0, i - 1), j), r = at(Math.min(m - 1, i + 1), j);
      const u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], v = [f[0] - r[0], f[1] - r[1], f[2] - r[2]];
      this.vert(p, [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], col(p[2], (j / sides) * Math.PI * 2, p[1]));
    }
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < sides; j++) {
      const a = base + i * sides + j, b = base + i * sides + (j + 1) % sides, c = a + sides, d = b + sides;
      this.idx.push(a, c, b, b, c, d);
    }
    for (const [i, dir] of [[0, 1], [m - 1, -1]] as const) {
      const s = st[i], mid = this.vert([x, s.y + (s.up - s.dn) * 0.3, s.z + dir * 0.02], [0, 0, dir], col(s.z, 0, s.y));
      for (let j = 0; j < sides; j++) { const a = base + i * sides + j, b = base + i * sides + (j + 1) % sides; if (dir > 0) this.idx.push(mid, a, b); else this.idx.push(mid, b, a); }
    }
  }
  /** a wing, a fin or a blade: a flat outline [along, across] with a thin diamond section, set out from `o` along `side` */
  plate(o: V3, side: V3, root: [number, number], tip: [number, number], span: number, thick: number, col: RGB, tipCol = col) {
    const l = Math.hypot(...side), s: V3 = [side[0] / l, side[1] / l, side[2] / l];
    const nrm: V3 = [-s[1], s[0], 0];                                   // (every plate here lies along z: its flat faces look across `side`)
    const at = (t: number, z: number, h: number): V3 => [o[0] + s[0] * span * t + nrm[0] * h, o[1] + s[1] * span * t + nrm[1] * h, o[2] + z];
    const mr = root[0] * 0.6 + root[1] * 0.4, mt = tip[0] * 0.6 + tip[1] * 0.4, t2 = thick * 0.35;
    for (const k of [1, -1]) {
      const A = at(0, root[0], 0), B = at(1, tip[0], 0), M = at(0, mr, k * thick / 2), N = at(1, mt, k * t2 / 2), D = at(0, root[1], 0), E = at(1, tip[1], 0);
      const q = (a: V3, b: V3, c: V3, d: V3) => (k < 0 ? this.quad(a, b, c, d, col) : this.quad(d, c, b, a, col));
      q(M, N, B, A); q(D, E, N, M);
      if (tipCol !== col) {                                             // (a painted tip: the last fifth again, a hair proud)
        const g = 0.8, P = (r: number, t: number, h: number): V3 => at(g, r + (t - r) * g, h), h = k * (thick * 0.55), h2 = k * (t2 * 0.75);
        const a = P(root[0], tip[0], k * 0.004), m = P(mr, mt, h), d = P(root[1], tip[1], k * 0.004), n = at(1, mt, h2);
        if (k < 0) { this.quad(m, n, B, a, tipCol); this.quad(d, E, n, m, tipCol); } else { this.quad(a, B, n, m, tipCol); this.quad(m, n, E, d, tipCol); }
      }
    }
  }
  tube(a: V3, b: V3, r: number, sides: number, col: RGB, r2 = r) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), v = d.clone().cross(u);
    const base = this.n;
    for (let j = 0; j < sides; j++) {
      const t = (j / sides) * Math.PI * 2, n: V3 = [u.x * Math.cos(t) + v.x * Math.sin(t), u.y * Math.cos(t) + v.y * Math.sin(t), u.z * Math.cos(t) + v.z * Math.sin(t)];
      this.vert([a[0] + n[0] * r, a[1] + n[1] * r, a[2] + n[2] * r], n, col); this.vert([b[0] + n[0] * r2, b[1] + n[1] * r2, b[2] + n[2] * r2], n, col);
    }
    for (let j = 0; j < sides; j++) { const p = base + j * 2, q = base + ((j + 1) % sides) * 2; this.idx.push(p, q, p + 1, q, q + 1, p + 1); }
  }
  ball(o: V3, r: number, w: number, h: number, col: RGB) {
    const base = this.n;
    for (let i = 0; i <= h; i++) for (let j = 0; j < w; j++) {
      const p = (i / h) * Math.PI, t = (j / w) * Math.PI * 2, n: V3 = [Math.sin(p) * Math.cos(t), Math.cos(p), Math.sin(p) * Math.sin(t)];
      this.vert([o[0] + n[0] * r, o[1] + n[1] * r, o[2] + n[2] * r], n, col);
    }
    for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) { const a = base + i * w + j, b = base + i * w + (j + 1) % w; this.idx.push(a, b, a + w, b, b + w, a + w); }
  }
  box(o: V3, w: number, h: number, l: number, col: RGB) {
    const [x, y, z] = o, X = w / 2, Y = h / 2, Z = l / 2, p = (a: number, b: number, c: number): V3 => [x + a * X, y + b * Y, z + c * Z];
    this.quad(p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), col); this.quad(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), col);
    this.quad(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), col); this.quad(p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1), col);
    this.quad(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), col); this.quad(p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1), col);
  }
}

// a light helicopter: an egg of a cabin mostly glass, the engine's hump behind the mast, a thin boom, a fin, skids
function helicopter(B: Build, part: number, tail: number, fine: boolean, police: boolean) {
  const body = police ? C.navy : C.white, n = fine ? 16 : 10;
  B.part = part; B.kind = KIND.heli;
  const st = [
    { z: 3.18, y: -0.22, w: 0.12, up: 0.1, dn: 0.1 }, { z: 2.98, y: -0.2, w: 0.46, up: 0.36, dn: 0.3 }, { z: 2.45, y: -0.12, w: 0.8, up: 0.74, dn: 0.52 },
    { z: 1.65, y: 0, w: 1.0, up: 0.98, dn: 0.68, sq: 1.12 }, { z: 0.6, y: 0.04, w: 1.07, up: 1.04, dn: 0.74, sq: 1.25 }, { z: -0.5, y: 0.08, w: 1.03, up: 0.98, dn: 0.72, sq: 1.25 },
    { z: -1.4, y: 0.24, w: 0.74, up: 0.76, dn: 0.62, sq: 1.1 }, { z: -2.2, y: 0.46, w: 0.38, up: 0.46, dn: 0.4 }, { z: -3.0, y: 0.6, w: 0.23, up: 0.25, dn: 0.24 }, { z: -6.9, y: 0.82, w: 0.12, up: 0.13, dn: 0.13 },
  ];
  B.loft(fine ? st : st.filter((_, i) => i !== 1 && i !== 5), n, () => body);
  // the engine's hump, its intake and exhaust
  B.kind = KIND.paint;
  B.loft([{ z: 0.95, y: 1.06, w: 0.2, up: 0.1, dn: 0.2 }, { z: 0.55, y: 1.1, w: 0.42, up: 0.36, dn: 0.3, sq: 1.5 }, { z: -0.7, y: 1.08, w: 0.46, up: 0.4, dn: 0.4, sq: 1.6 }, { z: -1.75, y: 0.95, w: 0.3, up: 0.26, dn: 0.3, sq: 1.2 }], fine ? 10 : 6, () => body);
  B.tube([0.3, 1.02, -1.3], [0.42, 1.2, -1.95], 0.13, fine ? 8 : 5, C.nozzle, 0.16);
  // the mast and the rotor's head (the blades are the blur disc: airGlow)
  B.kind = KIND.metal;
  B.tube([0, 1.4, HELI.rotor.z], [0, HELI.rotor.y + 0.06, HELI.rotor.z], 0.075, fine ? 8 : 5, C.steel);
  B.box([0, HELI.rotor.y, HELI.rotor.z], 0.62, 0.1, 0.2, C.dark); B.box([0, HELI.rotor.y, HELI.rotor.z], 0.2, 0.1, 0.62, C.dark);
  // the fin over and under the boom, the little wing across it
  B.kind = KIND.paint;
  const fin = police ? C.white : C.red;
  B.plate([0, 0.8, 0], [0, 1, 0], [-6.05, -7.0], [-6.75, -7.35], 1.2, 0.12, fin); B.plate([0, 0.8, 0], [0, -1, 0], [-6.25, -7.0], [-6.75, -7.15], 0.75, 0.1, fin);
  for (const k of [1, -1]) { B.plate([0.1 * k, 0.74, 0], [k, 0, 0], [-4.7, -5.3], [-4.8, -5.3], 1.05, 0.08, body); if (fine) B.plate([1.13 * k, 0.5, 0], [0, 1, 0], [-4.75, -5.35], [-4.85, -5.4], 0.52, 0.05, fin); }
  // the skids
  B.kind = KIND.metal;
  const t = fine ? 6 : 4;
  for (const k of [1, -1]) {
    B.tube([1.12 * k, -1.36, 1.95], [1.12 * k, -1.36, -1.65], 0.055, t, C.steel); B.tube([1.12 * k, -1.36, 1.95], [1.12 * k, -1.14, 2.38], 0.055, t, C.steel);
    for (const z of [1.05, -0.75]) B.tube([0.5 * k, -0.62, z], [1.12 * k, -1.34, z], 0.05, t, C.steel);
  }
  // the tail rotor's hub
  B.part = tail; B.box([0, 0, 0], 0.16, 0.14, 0.14, C.dark);
  B.part = part;
  if (police) {
    B.tube([0.55, -0.6, 1.75], [HELI.lamp.x, HELI.lamp.y + 0.2, HELI.lamp.z], 0.05, t, C.dark);
    B.ball([-0.45, -0.95, 1.7], 0.2, fine ? 8 : 6, fine ? 6 : 4, C.dark);                              // the camera's ball
    // the searchlight: a drum on a yoke that turns to where its light falls (it looks along its own +z)
    B.part = PART.lamp;
    B.tube([0, 0, -0.26], [0, 0, 0.24], 0.23, fine ? 12 : 8, C.dark, 0.27);
    B.kind = KIND.lit; const c = B.vert([0, 0, 0.2], [0, 0, 1], [1, 1, 1]), m = fine ? 12 : 8, r0 = B.n;
    for (let j = 0; j < m; j++) { const a = (j / m) * Math.PI * 2; B.vert([Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0.22], [0, 0, 1], [1, 1, 1]); }
    for (let j = 0; j < m; j++) B.idx.push(c, r0 + j, r0 + (j + 1) % m);
    B.kind = KIND.metal; const e = B.vert([0, 0, -0.34], [0, 0, -1], C.dark), r1 = B.n;
    for (let j = 0; j < 6; j++) { const a = (j / 6) * Math.PI * 2; B.vert([Math.cos(a) * 0.23, Math.sin(a) * 0.23, -0.26], [0, 0, -1], C.dark); }
    for (let j = 0; j < 6; j++) B.idx.push(e, r1 + (j + 1) % 6, r1 + j);
  } else B.ball([0, -0.72, 2.35], 0.24, fine ? 8 : 6, fine ? 6 : 4, C.dark);                            // the news camera under the nose
}

// a jet of our own: a long blended body, foreplanes by the cockpit, swept wings, two leaning fins, two nozzles
function jet(B: Build, part: number, fine: boolean) {
  B.part = part; B.kind = KIND.jet;
  const st = [
    { z: 7.9, y: -0.12, w: 0.03, up: 0.03, dn: 0.03 }, { z: 7.1, y: -0.1, w: 0.2, up: 0.19, dn: 0.17 }, { z: 6.0, y: -0.05, w: 0.39, up: 0.38, dn: 0.34 }, { z: 4.4, y: 0, w: 0.58, up: 0.56, dn: 0.5, sq: 1.05 },
    { z: 2.9, y: 0, w: 1.02, up: 0.58, dn: 0.66, sq: 1.5 }, { z: 1.0, y: 0, w: 1.3, up: 0.62, dn: 0.66, sq: 1.7 }, { z: -3.0, y: 0.02, w: 1.36, up: 0.56, dn: 0.55, sq: 1.8 }, { z: -6.3, y: 0.02, w: 1.15, up: 0.46, dn: 0.44, sq: 1.7 },
  ];
  B.loft(fine ? st : st.filter((_, i) => i !== 1 && i !== 5), fine ? 16 : 10, (z, _a, y) => (z > 6.3 ? C.dark : y < -0.12 ? C.pale : C.grey));
  // the canopy, and a spine behind it
  B.kind = KIND.canopy;
  B.loft([{ z: 5.35, y: 0.3, w: 0.06, up: 0.05, dn: 0.1 }, { z: 4.7, y: 0.4, w: 0.34, up: 0.36, dn: 0.2 }, { z: 3.8, y: 0.45, w: 0.41, up: 0.5, dn: 0.2 }, { z: 2.7, y: 0.42, w: 0.34, up: 0.34, dn: 0.2 }], fine ? 10 : 6, () => C.ink);
  B.kind = KIND.jet;
  B.loft([{ z: 2.8, y: 0.42, w: 0.32, up: 0.32, dn: 0.2 }, { z: 0.6, y: 0.42, w: 0.3, up: 0.28, dn: 0.2 }, { z: -4.6, y: 0.36, w: 0.14, up: 0.12, dn: 0.1 }], fine ? 8 : 5, () => C.grey);
  B.kind = KIND.paint;
  for (const k of [1, -1]) {
    // the intakes' dark mouths
    B.quad([0.62 * k, -0.52, 3.02], [1.06 * k, -0.5, 2.98], [1.06 * k, 0.3, 3.1], [0.6 * k, 0.36, 3.14], C.dark); B.quad([0.6 * k, 0.36, 3.14], [1.06 * k, 0.3, 3.1], [1.06 * k, -0.5, 2.98], [0.62 * k, -0.52, 3.02], C.dark);
    B.kind = KIND.jet;
    B.plate([1.0 * k, -0.02, 0], [k, 0.0, 0], [1.9, -5.0], [-3.1, -4.75], 4.3, 0.24, C.grey, C.amber);
    B.plate([0.55 * k, 0.24, 0], [k, 0.12, 0], [4.35, 3.0], [3.0, 2.55], 1.5, 0.09, C.grey);             // the foreplane
    B.plate([0.92 * k, 0.3, 0], [0.42 * k, 1, 0], [-3.4, -6.4], [-5.5, -6.9], 2.35, 0.13, C.grey, C.amber);   // the fin, leaning out
    // the nozzle: petals drawing in, and the fire's mouth inside it
    B.kind = KIND.metal;
    B.tube([JET.nozzle.x * k, JET.nozzle.y, -6.2], [JET.nozzle.x * k, JET.nozzle.y, JET.nozzle.z], 0.52, fine ? 12 : 8, C.nozzle, 0.4);
    B.kind = KIND.lit;
    const c = B.vert([JET.nozzle.x * k, JET.nozzle.y, JET.nozzle.z + 0.35], [0, 0, -1], [1, 0.35, 0.08]), m = fine ? 12 : 8, r = B.n;
    for (let j = 0; j < m; j++) { const a = (j / m) * Math.PI * 2; B.vert([JET.nozzle.x * k + Math.cos(a) * 0.39, JET.nozzle.y + Math.sin(a) * 0.39, JET.nozzle.z + 0.06], [0, 0, -1], [1, 0.25, 0.04]); }
    for (let j = 0; j < m; j++) B.idx.push(c, r + (j + 1) % m, r + j);
    B.kind = KIND.paint;
  }
}

// a black spy plane of our own: a flat blade of a body that runs out into its wings, an engine in each, two small fins leaning in
function spy(B: Build, part: number) {
  B.part = part; B.kind = KIND.black; const k0: RGB = [0.008, 0.008, 0.011], k1: RGB = [0.016, 0.016, 0.021];
  B.loft([{ z: 12.5, y: 0, w: 0.04, up: 0.03, dn: 0.03 }, { z: 9.5, y: 0.02, w: 0.62, up: 0.3, dn: 0.2 }, { z: 5.0, y: 0.04, w: 1.25, up: 0.5, dn: 0.28 }, { z: 0, y: 0.06, w: 1.5, up: 0.5, dn: 0.3 }, { z: -4.5, y: 0.06, w: 1.1, up: 0.36, dn: 0.24 }, { z: -8.2, y: 0.08, w: 0.12, up: 0.08, dn: 0.08 }], 12, () => k1);
  B.kind = KIND.canopy; B.loft([{ z: 9.3, y: 0.22, w: 0.08, up: 0.06, dn: 0.05 }, { z: 8.3, y: 0.27, w: 0.3, up: 0.24, dn: 0.1 }, { z: 7.0, y: 0.34, w: 0.3, up: 0.2, dn: 0.1 }], 8, () => C.ink); B.kind = KIND.black;
  for (const k of [1, -1]) {
    B.plate([0.55 * k, 0.02, 0], [k, 0, 0], [8.6, -6.4], [0.6, -6.6], 1.9, 0.2, k0);                       // the blade's edge, running back into the wing
    B.plate([1.5 * k, 0.02, 0], [k, 0, 0], [2.6, -6.4], [-5.2, -6.9], 4.8, 0.22, k0);
    B.loft([{ z: 2.6, y: 0.12, w: 0.08, up: 0.08, dn: 0.08 }, { z: 1.4, y: 0.12, w: 0.5, up: 0.48, dn: 0.48 }, { z: -4.6, y: 0.12, w: 0.62, up: 0.6, dn: 0.58 }, { z: -6.5, y: 0.12, w: 0.5, up: 0.48, dn: 0.48 }], 10, () => k1, SPY.nozzle.x * k);
    B.plate([2.5 * k, 0.55, 0], [-0.3 * k, 1, 0], [-3.2, -6.3], [-5.2, -6.7], 1.7, 0.1, k0);
    B.kind = KIND.lit; const r0 = B.n; B.vert([SPY.nozzle.x * k, 0.12, -6.45], [0, 0, -1], [1, 0.2, 0.05]); for (let j = 0; j < 10; j++) { const a = (j / 10) * Math.PI * 2; B.vert([SPY.nozzle.x * k + Math.cos(a) * 0.38, 0.12 + Math.sin(a) * 0.38, -6.54], [0, 0, -1], [1, 0.12, 0.03]); }
    for (let j = 0; j < 10; j++) B.idx.push(r0, r0 + 1 + (j + 1) % 10, r0 + 1 + j); B.kind = KIND.black;
  }
}
/** Unstoppable Heat's five in one buffer (heatSix.ts): three fighters and two black planes, each moved by the part it is given */
export function sixGeometry(part: readonly number[]) { const B = new Build(); for (let i = 0; i < 5; i++) if (i < 3) jet(B, part[i], false); else spy(B, part[i]); return packed(B); }

export interface AirGeometry { geometry: THREE.BufferGeometry; news: number; cop: number; jets: number; bytes: number }
/** the whole fleet in one buffer; `news`, `cop`, `jets`: where each one's share of the index ends */
export function airGeometry(fine: Fine): AirGeometry {
  const B = new Build(), f = fine === 'high';
  helicopter(B, PART.news, PART.newsTail, false, false); const news = B.idx.length;      // (always far off: never the fine one)
  helicopter(B, PART.cop, PART.copTail, f, true); const cop = B.idx.length;
  jet(B, PART.jetA, f); jet(B, PART.jetB, f); const jets = B.idx.length, n = B.n;
  return { geometry: packed(B), news, cop, jets, bytes: n * 24 + B.idx.length * 2 };
}
function packed(B: Build) {
  const g = new THREE.BufferGeometry(), n = B.n;
  const nor = new Int8Array(n * 4), col = new Uint8Array(n * 4), tag = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) { nor[i * 4 + k] = Math.round(B.nor[i * 3 + k] * 127); col[i * 4 + k] = Math.round(Math.sqrt(B.col[i * 3 + k]) * 255); }   // (square-rooted: the shader squares it, so the darks keep their steps)
    tag[i * 4] = B.tag[i * 2]; tag[i * 4 + 1] = B.tag[i * 2 + 1];
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true));
  g.setAttribute('aTag', new THREE.BufferAttribute(tag, 4));
  g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(B.idx) : new Uint16Array(B.idx), 1));
  return g;
}

// the glass and the painted belly of the helicopters by the place on the body: the shader's rule (airShader.ts), kept here in
// step with it for the offline pictures. 1 glass, 2 belly, 0 paint
export function heliPaint(x: number, y: number, z: number) {
  const X = Math.abs(x);
  if (y < -0.4 + 0.05 * Math.max(0, -z) && z > -1.9 && !(z > 1.9 && y > -0.5)) return 2;
  const nose = z > 1.12 && y > -0.36 + 0.1 * (3.2 - z) && y < 0.86 && X > 0.035 && !(z < 1.2);
  const door = z < 1.02 && z > 0.12 && y > 0.02 && y < 0.8, back = z < 0.02 && z > -0.95 + Math.max(0, y - 0.3) && y > 0.1 && y < 0.78;
  return nose || ((door || back) && X > 0.45) ? 1 : 0;
}
