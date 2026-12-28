// The Schefller, inside: how a room is made (phase 2). A Room collects quads, boxes and cylinders, then bakes its own
// light into them once: the ceiling lamps with real shadows from the furniture, the daylight through the windows, and
// the soft darkening in corners. The result is one buffer and one small shader with no lights in it, so a whole
// floor costs a phone one or two draw calls, and the lamps can go up as the day goes down without baking again
// (two channels: lamps and daylight). `bake` is a generator: the page runs it a few milliseconds a frame.
import * as THREE from 'three';

/** a lamp: where, how strong, how far, how much it aims down (0 all round) */
export interface Lamp { x: number; y: number; z: number; i: number; reach?: number; down?: number }
/** daylight through an opening: a rectangle's corner, its two edges, and the way it faces (into the room) */
export interface Opening { p: number[]; u: number[]; v: number[]; n: number[]; i: number }
/** what the shader does with a face: plain; a floor-number plate (the storey's own numeral); a picture that changes
 *  with the storey; terrazzo; timber slats; carpet; polished; a letter or sign cut out of the atlas in cream */
export const PLAIN = 0, NUMERAL = 1, PICTURE = 2, TERRAZZO = 3, SLATS = 4, CARPET = 5, POLISH = 6, GLYPH = 7;
/** and the warm ones. WASH: plaster under a wall light, its uv the metres from that light (along, up), so the pool of
 *  light is drawn a pixel at a time and costs no triangles; PAPER the same with the storey's wallpaper in it, PLASTER the
 *  same without, both with a soft line where they meet floor and ceiling; BEAD painted tongue and groove. PLANK and WOOD
 *  timber (boards, or one piece), LINEN cloth, METAL brushed steel or brass: their uv is metres along and across.
 *  RUNNER the hall's woven runner (across, along); CEIL the hall's ceiling (across, along from its lamp); COVE a ceiling
 *  beside a hidden light (metres from it); STONE travertine slabs (metres from a glow at floor level); SHADE a lamp's */
export const WASH = 8, PAPER = 9, BEAD = 10, PLANK = 11, METAL = 12, RUNNER = 13, CEIL = 14, STONE = 15, LINEN = 16, COVE = 17, PLASTER = 18, WOOD = 19, SHADE = 20;
/** letters and numerals with the wall itself showing between them (GLYPH and NUMERAL carry their own plate) */
export const CUT = 21, CUT_NUMERAL = 22;
/** the wallpaper on a stair's walls: PAPER without the line at floor and ceiling */
export const FANS = 23;
/** far from any light (WASH, STONE, COVE) */
export const FAR_UV = [99, 0, 99, 0] as const;
const METRES = new Set([PLANK, WOOD, LINEN, METAL]), FAR = new Set([FANS, WASH, PAPER, BEAD, STONE, COVE, PLASTER]);
export interface Look {
  /** split so no piece is longer than this (the baked light needs corners to land on) */
  step?: number;
  /** the atlas rectangle (u0, v0, u1, v1); without it the face is plain paint */
  uv?: readonly number[];
  /** 1: painted in the storey's colour (hex then only shades it) */
  accent?: number;
  /** gives its own light (0..1), whatever the lamps do */
  emit?: number;
  kind?: number;
  /** timber, cloth and metal: the grain runs up the face, not along it */
  up?: boolean;
}
export type Faces = string;       // of 'udnsew': up, down, north (-z), south (+z), east (+x), west (-x)

const DIRS: number[][] = [];
for (let i = 0; i < 14; i++) { const y = 1 - (i + 0.5) / 14, r = Math.sqrt(1 - y * y), a = i * 2.39996; DIRS.push([Math.cos(a) * r, Math.sqrt(y) * 0.98 + 0.02, Math.sin(a) * r]); }

export class Room {
  private pos: number[] = []; private nor: number[] = []; private uv: number[] = []; private col: number[] = []; private aux: number[] = []; private idx: number[] = [];
  private lit: Float32Array | null = null;
  /** what blocks light: boxes x0, y0, z0, x1, y1, z1 */
  readonly solid: number[];
  readonly lamps: Lamp[];
  readonly openings: Opening[];
  /** a frame to draw in, inside the one you are in: moved to (x, y, z) and turned about y (0 faces south, PI/2 east, PI north, -PI/2 west) */
  private f = { x: 0, y: 0, z: 0, a: 0, c: 1, s: 0 };
  constructor(readonly name: string, /** the light that is everywhere in the room */ readonly ambient = 0.3, readonly ambientDay = 0.12, /** the same place as another Room (a second mesh of it): one light, one set of things that block it */ like?: Room) { this.solid = like?.solid ?? []; this.lamps = like?.lamps ?? []; this.openings = like?.openings ?? []; }

  at(x: number, y: number, z: number, turn: number, draw: () => void) {
    const was = this.f, p = this.w([x, y, z]), a = was.a + turn; this.f = { x: p[0], y: p[1], z: p[2], a, c: Math.cos(a), s: Math.sin(a) };
    draw(); this.f = was;
  }
  private w(p: readonly number[]) { const f = this.f; return [f.x + p[0] * f.c + p[2] * f.s, f.y + p[1], f.z - p[0] * f.s + p[2] * f.c]; }
  /** a point, or a direction, of the frame you are drawing in, in the room's own metres */
  world(p: readonly number[]) { return this.w(p); }
  turned(d: readonly number[]) { const f = this.f; return [d[0] * f.c + d[2] * f.s, d[1], -d[0] * f.s + d[2] * f.c]; }
  lampAt(x: number, y: number, z: number, i: number, reach = 7, down = 0) { const p = this.w([x, y, z]); this.lamps.push({ x: p[0], y: p[1], z: p[2], i, reach, down }); }
  get triangles() { return this.idx.length / 3; }
  get vertices() { return this.pos.length / 3; }
  /** where the next face will start in the index (draw ranges for things only one storey has) */
  get mark() { return this.idx.length; }

  /** a flat four-cornered face, counter-clockwise from its bottom left as you look at it */
  quad(a: number[], b: number[], c: number[], d: number[], hex: number, o: Look = {}) {
    const A = this.w(a), B = this.w(b), C = this.w(c), D = this.w(d);
    let nx = (B[1] - A[1]) * (D[2] - A[2]) - (B[2] - A[2]) * (D[1] - A[1]), ny = (B[2] - A[2]) * (D[0] - A[0]) - (B[0] - A[0]) * (D[2] - A[2]), nz = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]);
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const step = o.step ?? 0, len = (p: number[], q: number[]) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    const nu = step ? Math.max(1, Math.ceil(Math.max(len(A, B), len(D, C)) / step - 0.01)) : 1, nv = step ? Math.max(1, Math.ceil(Math.max(len(A, D), len(B, C)) / step - 0.01)) : 1;
    const base = this.pos.length / 3, emit = o.emit ?? 0, acc = o.accent ?? 0, kind = o.kind ?? 0, turn = !!o.up;
    // (cloth, timber and metal: in metres, each face starting somewhere else in the grain)
    const g0 = METRES.has(kind) && !o.uv ? (base * 0.137) % 7 : 0, t = o.uv ?? (METRES.has(kind) ? [g0, 0, g0 + (turn ? len(A, D) : len(A, B)), turn ? len(A, B) : len(A, D)] : FAR.has(kind) ? FAR_UV : kind === SHADE ? [0, 0, 1, 1] : WHITE_UV);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, k0 = (1 - u) * (1 - v), k1 = u * (1 - v), k2 = u * v, k3 = (1 - u) * v;
      this.pos.push(A[0] * k0 + B[0] * k1 + C[0] * k2 + D[0] * k3, A[1] * k0 + B[1] * k1 + C[1] * k2 + D[1] * k3, A[2] * k0 + B[2] * k1 + C[2] * k2 + D[2] * k3);
      this.nor.push(nx, ny, nz); this.uv.push(t[0] + (t[2] - t[0]) * (turn ? v : u), t[1] + (t[3] - t[1]) * (turn ? u : v));
      this.col.push((hex >> 16) & 255, (hex >> 8) & 255, hex & 255, Math.round(emit * 255)); this.aux.push(acc, kind);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = base + j * (nu + 1) + i, q = p + nu + 1; this.face(p, p + 1, q + 1); this.face(p, q + 1, q); }
  }
  /** twice the area of a triangle of the buffer, as a vector along its normal */
  private span(i: number, j: number, k: number) {
    const P = this.pos; i *= 3; j *= 3; k *= 3;
    const a = P[j] - P[i], b = P[j + 1] - P[i + 1], c = P[j + 2] - P[i + 2], d = P[k] - P[i], e = P[k + 1] - P[i + 1], f = P[k + 2] - P[i + 2];
    return [b * f - c * e, c * d - a * f, a * e - b * d];
  }
  /** a triangle of the index, unless it has no area (a ball's quads close to a point at each pole: one half of each is nothing) */
  private face(i: number, j: number, k: number) { const n = this.span(i, j, k); if (n[0] * n[0] + n[1] * n[1] + n[2] * n[2] > 4e-18) this.idx.push(i, j, k); }
  /** a level face looking up (or down) */
  flat(x0: number, z0: number, x1: number, z1: number, y: number, hex: number, o: Look = {}, up = true) {
    if (up) this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], hex, o); else this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], hex, o);
  }
  /** a box from corner to corner; `faces` picks which sides are drawn; it blocks light unless told not to */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, hex: number, o: Look & { faces?: Faces; light?: boolean } = {}) {
    const f = o.faces ?? 'udnsew', h = hex;
    if (f.includes('u')) this.flat(x0, z0, x1, z1, y1, h, o);
    if (f.includes('d')) this.flat(x0, z0, x1, z1, y0, h, o, false);
    if (f.includes('s')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], h, o);
    if (f.includes('n')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], h, o);
    if (f.includes('e')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], h, o);
    if (f.includes('w')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], h, o);
    if (o.light !== false) this.block(x0, y0, z0, x1, y1, z1);
  }
  /** something that only blocks light (a wall's thickness, the rooms behind the doors) */
  block(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
    const a = this.w([x0, y0, z0]), b = this.w([x1, y1, z1]);
    for (let k = 0; k < 3; k++) this.solid.push(Math.min(a[k], b[k]) + 0.004);
    for (let k = 0; k < 3; k++) this.solid.push(Math.max(a[k], b[k]) - 0.004);
  }
  /** an upright cylinder or cone; `cap` closes its top */
  cyl(x: number, z: number, y0: number, y1: number, r0: number, r1: number, seg: number, hex: number, o: Look & { cap?: boolean; light?: boolean } = {}) {
    const P = (k: number, r: number, y: number) => { const a = (k / seg) * Math.PI * 2; return [x + Math.sin(a) * r, y, z + Math.cos(a) * r]; };
    for (let k = 0; k < seg; k++) {
      this.quad(P(k, r0, y0), P(k + 1, r0, y0), P(k + 1, r1, y1), P(k, r1, y1), hex, o);
      if (o.cap !== false && r1 > 0) this.quad([x, y1, z], P(k, r1, y1), P(k + 0.5, r1, y1), P(k + 1, r1, y1), hex, o);
    }
    const r = Math.max(r0, r1) * 0.75; if (o.light !== false) this.block(x - r, y0, z - r, x + r, y1, z + r);
  }
  /** a level round, looking up or down; with an atlas rectangle it is that picture, cut round */
  disc(x: number, y: number, z: number, r: number, seg: number, hex: number, o: Look = {}, up = true) {
    const P = (k: number) => { const a = ((up ? k : -k) / seg) * Math.PI * 2; return [x + Math.sin(a) * r, y, z + Math.cos(a) * r]; }, t = o.uv;
    for (let k = 0; k < seg; k += 2) {
      const m = this.vertices; this.quad([x, y, z], P(k), P(k + 1), P(k + 2), hex, o);
      if (t) for (let i = 0; i < 4; i++) { const q = [[x, y, z], P(k), P(k + 2), P(k + 1)][i]; this.uv[(m + i) * 2] = t[0] + (t[2] - t[0]) * (0.5 + (q[0] - x) / (2 * r)); this.uv[(m + i) * 2 + 1] = t[1] + (t[3] - t[1]) * (0.5 - (q[2] - z) / (2 * r)); }
    }
  }
  /** a tree in a pot: bare stems and arching fronds, folded along the rib; `lift` metres of stem below the leaves */
  palm(x: number, z: number, y: number, lift: number, reach: number, fronds: number, seed = 1) {
    for (let t = 0; t < 2; t++) {
      const a = seed + t * 2.6, bx = x + Math.sin(a) * 0.07, bz = z + Math.cos(a) * 0.07, h = lift * (t ? 0.72 : 1), tx = bx + Math.sin(a) * h * 0.13, tz = bz + Math.cos(a) * h * 0.13;
      for (let k = 0; k < 5; k++) { const A = (j: number, X: number, Y: number, Z: number, q: number) => [X + Math.sin(j * 1.2566) * q, Y, Z + Math.cos(j * 1.2566) * q]; this.quad(A(k, bx, y, bz, 0.05), A(k + 1, bx, y, bz, 0.05), A(k + 1, tx, y + h, tz, 0.03), A(k, tx, y + h, tz, 0.03), 0x9c7a4e, { step: 0.9 }); }
      const n = t ? fronds - 2 : fronds; for (let k = 0; k < n; k++) {
        const b = seed * 3 + k * 6.283 / n + t, L = reach * (0.82 + 0.18 * Math.sin(k * 4.1 + seed)), dx = Math.sin(b), dz = Math.cos(b), w = L * 0.13, up = 0.34 + 0.5 * Math.abs(Math.sin(k * 2.3 + seed)), hex = [0x5b9a4c, 0x417f45, 0x74ad55][(k + t) % 3];
        const pt = (u: number, side: number, wide: number) => { const q = L * u; return [tx + dx * q + dz * side * wide * w, y + h + L * (up * u * 1.7 - u * u * (0.75 + up * 0.7)) - Math.abs(side) * wide * w * 0.45, tz + dz * q - dx * side * wide * w]; };
        const U = [0.03, 0.3, 0.66, 1], W = [0.25, 1, 0.85, 0.05];
        for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const p = pt(U[i], 0, 0), q = pt(U[i], s, W[i]), r = pt(U[i + 1], s, W[i + 1]), e = pt(U[i + 1], 0, 0); if (s > 0) { this.quad(p, e, r, q, hex); this.quad(p, q, r, e, hex); } else { this.quad(p, q, r, e, hex); this.quad(p, e, r, q, hex); } }
      }
    }
  }
  /** a ball (lamp globes, fruit, cushions' buttons) */
  ball(x: number, y: number, z: number, r: number, seg: number, hex: number, o: Look = {}, squash = 1) {
    const P = (i: number, j: number) => { const a = (i / seg) * Math.PI * 2, e = (j / 4 - 0.5) * Math.PI; return [x + Math.sin(a) * Math.cos(e) * r, y + Math.sin(e) * r * squash, z + Math.cos(a) * Math.cos(e) * r]; };
    for (let i = 0; i < seg; i++) for (let j = 0; j < 4; j++) this.quad(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), hex, o);
  }
  /** a leafy plant in a pot: blades that arch out, each turned a little on its rib (flat ones were a
   *  needle seen from the side), drawn from both sides */
  plant(x: number, z: number, y: number, tall: number, pot: number, leaves = 9, seed = 1) {
    const r = 0.13 + tall * 0.09;
    this.cyl(x, z, y, y + 0.32 + tall * 0.06, r * 0.8, r, 8, pot);
    this.cyl(x, z, y + 0.3 + tall * 0.06, y + 0.31 + tall * 0.06, r * 0.9, r * 0.9, 8, 0x3a2c22, { light: false });
    const top = y + 0.3 + tall * 0.06;
    for (let k = 0; k < leaves; k++) {
      const a = k * 2.4 + seed, h = tall * (0.62 + 0.38 * Math.abs(Math.sin(k * 5.3 + seed))), out = tall * (0.16 + 0.34 * Math.abs(Math.sin(k * 3.1 + seed * 2))), w = 0.055 + tall * 0.035;
      const dx = Math.sin(a), dz = Math.cos(a), px = dz * w, pz = -dx * w, hex = [0x3f7d46, 0x2f6a3c, 0x58934f][k % 3];
      const p0 = [x + dx * 0.03, top, z + dz * 0.03], p1 = [x + dx * out * 0.55, top + h * 0.72, z + dz * out * 0.55], p2 = [x + dx * out * 1.05, top + h * 0.8, z + dz * out * 1.05];
      const L = (p: number[], k2: number) => [p[0] - px * k2, p[1] - w * k2 * 0.6, p[2] - pz * k2], R = (p: number[], k2: number) => [p[0] + px * k2, p[1] + w * k2 * 0.6, p[2] + pz * k2];
      for (const [a0, k0, a1, k1] of [[p0, 0.35, p1, 1], [p1, 1, p2, 0.3]] as [number[], number, number[], number][]) {
        this.quad(L(a0, k0), R(a0, k0), R(a1, k1), L(a1, k1), hex); this.quad(R(a0, k0), L(a0, k0), L(a1, k1), R(a1, k1), hex);
      }
    }
  }

  // ------------------------------------------------------------------------------------------------- the light
  private hits(px: number, py: number, pz: number, dx: number, dy: number, dz: number, far: number) {
    const B = this.solid, ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
    let best = far;
    for (let i = 0; i < B.length; i += 6) {
      const tx0 = (B[i] - px) * ix, tx1 = (B[i + 3] - px) * ix, ty0 = (B[i + 1] - py) * iy, ty1 = (B[i + 4] - py) * iy, tz0 = (B[i + 2] - pz) * iz, tz1 = (B[i + 5] - pz) * iz;
      const t0 = Math.max(Math.min(tx0, tx1), Math.min(ty0, ty1), Math.min(tz0, tz1), 0), t1 = Math.min(Math.max(tx0, tx1), Math.max(ty0, ty1), Math.max(tz0, tz1));
      if (t0 < t1 && t0 < best) best = t0;
    }
    return best;
  }
  /** the light at a point facing n: lamps (x), daylight (y) */
  lightAt(p: readonly number[], n: readonly number[], out: [number, number] = [0, 0]): [number, number] {
    const [nx, ny, nz] = n, px = p[0] + nx * 0.02, py = p[1] + ny * 0.02, pz = p[2] + nz * 0.02;
    // the corners: how much of the half-sphere over this point is open within a metre or so
    const tx = Math.abs(ny) > 0.9 ? 1 : nz, tz = Math.abs(ny) > 0.9 ? 0 : -nx, tl = Math.hypot(tx, tz) || 1, ux = tx / tl, uz = tz / tl;
    const vx = -uz * ny, vy = uz * nx - ux * nz, vz = ux * ny;
    let open = 0;
    for (const d of DIRS) { const h = this.hits(px, py, pz, ux * d[0] + nx * d[1] + vx * d[2], ny * d[1] + vy * d[2], uz * d[0] + nz * d[1] + vz * d[2], 1.1); open += h / 1.1; }
    open = 0.38 + 0.62 * (open / DIRS.length);         // (a phone screen loses anything darker)
    let a = this.ambient * open * (0.86 + 0.14 * ny), b = this.ambientDay * open;
    for (const l of this.lamps) {
      const dx = l.x - px, dy = l.y - py, dz = l.z - pz, d = Math.hypot(dx, dy, dz), reach = l.reach ?? 7;
      if (d > reach || d < 1e-3) continue;
      const face = ((dx * nx + dy * ny + dz * nz) / d + 0.15) / 1.15; if (face <= 0) continue;
      let k = l.i * face * (1 - (d / reach) ** 2) / (d * d + 0.35);
      if (l.down) k *= Math.max(0.04, dy / d) ** l.down;
      if (k < 0.004) continue;
      if (this.hits(px, py, pz, dx / d, dy / d, dz / d, d - 0.12) < d - 0.13) continue;
      a += k * (0.35 + 0.65 * open);
    }
    for (const o of this.openings) for (const [u, v] of [[0.2, 0.3], [0.8, 0.3], [0.5, 0.75]]) {
      const dx = o.p[0] + o.u[0] * u + o.v[0] * v - px, dy = o.p[1] + o.u[1] * u + o.v[1] * v - py, dz = o.p[2] + o.u[2] * u + o.v[2] * v - pz, d = Math.hypot(dx, dy, dz) || 1;
      const face = ((dx * nx + dy * ny + dz * nz) / d + 0.1) / 1.1, from = -(dx * o.n[0] + dy * o.n[1] + dz * o.n[2]) / d; if (face <= 0 || from <= 0) continue;
      const k = o.i * face * from / (d * d + 0.8) / 3; if (k < 0.004) continue;
      if (this.hits(px, py, pz, dx / d, dy / d, dz / d, d - 0.05) < d - 0.06) continue;
      b += k;
    }
    out[0] = a; out[1] = b; return out;
  }
  /** bake it all, `n` corners a step */
  *bake(n = 40): Generator<void> {
    const count = this.vertices, L = this.lit = new Float32Array(count * 2), P = this.pos, N = this.nor, out: [number, number] = [0, 0];
    for (let i = 0; i < count; i++) {
      if (this.col[i * 4 + 3] < 250) { this.lightAt([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]], out); L[i * 2] = out[0]; L[i * 2 + 1] = out[1]; }
      if (i % n === n - 1) yield;
    }
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), n = this.vertices, L = this.lit ?? new Float32Array(n * 2).fill(1);
    const kind = new Uint8Array(n * 4), enc = (v: number) => Math.round(Math.sqrt(Math.min(1, v / 3)) * 255);
    for (let i = 0; i < n; i++) { kind[i * 4] = enc(L[i * 2]); kind[i * 4 + 1] = enc(L[i * 2 + 1]); kind[i * 4 + 2] = Math.round(this.aux[i * 2] * 255); kind[i * 4 + 3] = this.aux[i * 2 + 1] * 10; }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    // (a quad whose first two corners are one, at the foot of a ball, had no normal of its own: here it gets its triangle's. Its light was
    // baked without one and stays as it is, so nothing looks different)
    const N = this.nor; for (let k = 0; k < this.idx.length; k += 3) for (const v of this.idx.slice(k, k + 3)) if (!N[v * 3] && !N[v * 3 + 1] && !N[v * 3 + 2]) { const n = this.span(this.idx[k], this.idx[k + 1], this.idx[k + 2]), l = Math.hypot(...n); for (let i = 0; i < 3; i++) N[v * 3 + i] = n[i] / l; }
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.nor.map((v) => Math.round(v * 127))), 3, true));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(this.col), 4, true));
    g.setAttribute('aLit', new THREE.BufferAttribute(kind, 4, true));
    g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(this.idx) : new Uint32Array(this.idx), 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    // the working arrays go; the buffers stay
    this.pos = []; this.nor = []; this.uv = []; this.col = []; this.aux = []; this.idx = []; this.lit = null;
    return g;
  }
}
/** the atlas's white corner: plain paint samples it */
export const WHITE_UV = [0.03125, 1 - 992 / 1536, 0.03125, 1 - 992 / 1536] as const;

// ------------------------------------------------------------------------------------------------- the materials
/** shared by every room: how strong the lamps and the daylight are now, and the camera's exposure taken out */
export const LEVEL = {
  uLamp: { value: new THREE.Color(1, 0.9, 0.76) }, uDay: { value: new THREE.Color(1, 1, 1) }, uGain: { value: 1 },
  uGloss: { value: 0 }, uSky: { value: new THREE.Color(0.5, 0.7, 0.95) },
};
/** the lamps a polished floor mirrors: rectangles on the ceiling (x, z, half sizes), their height */
export const GLOSS_LAMPS = 8;
export function roomMaterial(atlas: THREE.Texture) {
  return new THREE.ShaderMaterial({
    name: 'schefller-room',
    uniforms: { ...LEVEL, uAtlas: { value: atlas }, uFloor: { value: 2 }, uAccent: { value: new THREE.Color(1, 1, 1) }, uRects: { value: Array.from({ length: GLOSS_LAMPS }, () => new THREE.Vector4(0, 0, 0, 0)) }, uCeil: { value: 3 } },
    vertexShader: /* glsl */ `
      attribute vec4 aCol; attribute vec4 aLit;
      uniform float uFloor;
      varying vec2 vUv; varying vec4 vCol; varying vec3 vLit; varying vec3 vP; varying float vKind; varying vec3 vN; varying float vY;
      void main() {
        vCol = aCol; vLit = vec3( aLit.xy * aLit.xy * 3.0, aLit.z ); vKind = floor( aLit.w * 255.0 / 10.0 + 0.5 ); vY = position.y;
        vUv = uv;
        if ( vKind == 1.0 || vKind == 22.0 ) vUv.x += uFloor * 0.125;          // the storey's own numeral
        if ( vKind == 2.0 ) vUv.x += ( uFloor - 2.0 ) * 0.25; // the storey's own pictures
        vec4 w = modelMatrix * vec4( position, 1.0 ); vP = w.xyz; vN = normalize( mat3( modelMatrix ) * normal );
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas; uniform vec3 uLamp, uDay, uAccent, uSky; uniform float uGain, uGloss, uCeil; uniform vec4 uRects[ ${GLOSS_LAMPS} ];
      varying vec2 vUv; varying vec4 vCol; varying vec3 vLit; varying vec3 vP; varying float vKind; varying vec3 vN; varying float vY;
      float hash( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
      float noise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( hash( i ), hash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( hash( i + vec2( 0.0, 1.0 ) ), hash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
      // a line w wide round 0, as sharp as the pixels allow
      float line( float d, float w ) { float a = fwidth( d ); return ( 1.0 - smoothstep( w - a * 0.5, w + a * 0.5 + 1e-4, abs( d ) ) ) * min( 1.0, 2.0 * w / max( a, 1e-4 ) ); }
      // a wall light that shines up and down: two soft cones and a halo, p metres from it
      float wash( vec2 p ) { float u = abs( p.y ), w = 0.13 + 0.52 * u; return 1.15 * exp( - p.x * p.x / ( w * w ) ) * smoothstep( 0.0, 0.16, u ) / ( 0.6 + 2.1 * u * u ) + 0.42 * exp( - dot( p, p ) * 2.4 ); }
      void main() {
        vec3 paint = pow( vCol.rgb, vec3( 2.2 ) ) * mix( vec3( 1.0 ), uAccent, vLit.z ), alb = paint, extra = vec3( 0.0 );
        float gloss = 0.0, glow = vCol.a, k = floor( vKind + 0.5 ), shade = 1.0;
        if ( k < 7.5 ) { vec3 tex = texture2D( uAtlas, vUv ).rgb; if ( k == 1.0 || k == 7.0 ) { alb = mix( paint, vec3( 0.93, 0.90, 0.82 ), tex.r ); glow *= tex.r; } else alb = paint * tex; }
        if ( k == 21.0 || k == 22.0 ) { float m = texture2D( uAtlas, vUv ).r; if ( m < 0.45 ) discard; alb = vec3( 0.93, 0.90, 0.82 ); extra = uLamp * 0.25; }
        if ( k == 3.0 ) {
          // terrazzo: chips of three stones in the binder, fading to the average where a pixel holds many
          vec2 c = vP.xz * 26.0, id = floor( c ); float w = max( fwidth( c.x ), fwidth( c.y ) ), h = hash( id ), t = hash( id + 7.3 ) * 6.283;
          vec2 o = fract( c ) - 0.5 - 0.16 * vec2( cos( t * 3.0 ), sin( t * 5.0 ) ), e = vec2( o.x * cos( t ) - o.y * sin( t ), o.x * sin( t ) + o.y * cos( t ) );
          float r = 0.16 + 0.17 * hash( id + 3.1 ), s = max( abs( e.x ) + 0.45 * abs( e.y ), abs( e.y ) * 1.35 );   // an uneven, turned chip
          vec3 stone = h > 0.90 ? vec3( 0.58, 0.20, 0.27 ) : h > 0.76 ? vec3( 0.26, 0.30, 0.33 ) : h > 0.52 ? vec3( 0.80, 0.66, 0.46 ) : h > 0.30 ? vec3( 0.80, 0.80, 0.78 ) : vec3( 1.0 );
          alb *= mix( mix( vec3( 1.0 ), stone, 1.0 - smoothstep( r - 0.5 * w, r + 0.5 * w + 0.02, s ) ), vec3( 0.93, 0.915, 0.90 ), clamp( w * 1.5 - 0.35, 0.0, 1.0 ) ); gloss = 0.85;
        } else if ( k == 4.0 ) {
          float s = ( abs( vN.y ) > 0.5 ? vP.x : dot( vP.xz, vec2( abs( vN.z ), abs( vN.x ) ) ) ) * 11.0, w = fwidth( s ), f = fract( s );
          float groove = smoothstep( 0.0, 0.10, f ) * ( 1.0 - smoothstep( 0.72, 0.80, f ) );
          alb *= mix( mix( 0.24, 0.90 + 0.18 * hash( vec2( floor( s ), 3.0 ) ), groove ), 0.74, clamp( w * 2.6 - 0.3, 0.0, 1.0 ) );
        } else if ( k == 5.0 ) {
          vec2 c = vP.xz * 46.0; float w = max( fwidth( c.x ), fwidth( c.y ) );
          alb *= mix( 0.80 + 0.36 * hash( floor( c ) ), 0.98, clamp( w - 0.1, 0.0, 1.0 ) );
        } else if ( k == 6.0 ) gloss = 0.55;
        else if ( k == 8.0 || k == 9.0 || k == 10.0 || k == 18.0 || k == 23.0 ) {
          float along = dot( vP.xz, vec2( abs( vN.z ), abs( vN.x ) ) );
          extra = uLamp * wash( vUv );
          if ( k == 9.0 || k == 23.0 ) {
            // the wallpaper: rows of fans, a shade of the storey's colour
            vec2 c = vec2( along, vY ) * vec2( 3.6, 7.2 ); float row = floor( c.y ), w = fwidth( c.y ); vec2 q = vec2( fract( c.x + 0.5 * mod( row, 2.0 ) ) - 0.5, fract( c.y ) * 0.5 );
            float r = length( q ), fan = max( line( r - 0.46, 0.022 ), max( line( r - 0.33, 0.014 ), line( r - 0.20, 0.014 ) ) );
            alb = mix( paint, paint * mix( vec3( 0.80 ), uAccent * 0.9 + 0.12, 0.55 ), fan * ( 1.0 - smoothstep( 0.35, 1.1, w ) ) * 0.62 );
          } else if ( k == 10.0 ) {
            float s = along * 9.0, w = fwidth( s ), f = abs( fract( s ) - 0.5 );
            alb *= mix( 1.0 - 0.42 * smoothstep( 0.42, 0.485, f ) + 0.10 * smoothstep( 0.36, 0.41, f ) * ( 1.0 - smoothstep( 0.41, 0.44, f ) ), 0.95, clamp( w * 1.8 - 0.3, 0.0, 1.0 ) );
          }
          if ( k > 8.5 && k < 20.0 ) { shade = 1.0 - 0.45 * exp( - vY * 9.0 ); if ( k != 10.0 ) { float up = max( uCeil - vY, 0.0 ); shade *= 1.0 - 0.22 * exp( - up * 9.0 ); extra += uLamp * 0.30 * exp( - up * 2.4 ); } }
        } else if ( k == 11.0 || k == 19.0 ) {
          // timber: boards 13 cm wide, each its own tone; the grain drawn out along them
          float b = k == 11.0 ? floor( vUv.y / 0.13 ) : 0.0, u = vUv.x + hash( vec2( b, 1.7 ) ) * 5.0, w = fwidth( vUv.y ) * 34.0, j = floor( u / 1.7 );
          float grain = mix( noise( vec2( u * 1.6, vUv.y * 34.0 + b * 7.0 ) ) * 0.65 + noise( vec2( u * 5.0, vUv.y * 90.0 ) ) * 0.35, 0.5, clamp( w - 0.4, 0.0, 1.0 ) );
          alb *= vec3( 0.74, 0.70, 0.66 ) + vec3( 0.46, 0.50, 0.54 ) * grain;
          if ( k == 11.0 ) { alb *= 0.84 + 0.32 * hash( vec2( b, j ) ); alb *= 1.0 - 0.5 * max( line( fract( vUv.y / 0.13 + 0.5 ) - 0.5, 0.03 ), line( ( fract( u / 1.7 + 0.5 ) - 0.5 ) * 13.0, 0.03 ) ); }
          gloss = 0.4;
        } else if ( k == 12.0 ) {
          // brushed metal: fine streaks along it, a soft reflection of the room that slides as you move
          float w = fwidth( vUv.y ) * 220.0, st = mix( noise( vec2( vUv.x * 2.0, vUv.y * 220.0 ) ), 0.5, clamp( w * 0.6 - 0.3, 0.0, 1.0 ) );
          vec3 v = normalize( vP - cameraPosition ), r = reflect( v, vN ); float sky = smoothstep( -0.25, 0.75, r.y + 0.10 * ( st - 0.5 ) ), hor = exp( - r.y * r.y * 60.0 );
          alb *= ( 0.42 + 0.10 * st ) * ( 0.80 + 0.20 * smoothstep( 0.0, 2.4, vY ) ); extra = uLamp * ( 0.12 + 1.7 * sky + 0.75 * hor ) * ( 0.88 + 0.24 * st ) * min( 1.0, vLit.x + vLit.y + 0.15 );
        } else if ( k == 13.0 ) {
          // the runner: a border of two lines, a chain of diamonds down the middle, woven
          float x = abs( vUv.x ), a = vUv.y / 0.92, f = abs( fract( a ) - 0.5 ) * 2.0, w = fwidth( a ), d = x / 0.44 + f, e = x / 0.44 + abs( fract( a + 0.5 ) - 0.5 ) * 2.0;
          vec3 cream = vec3( 0.80, 0.68, 0.47 ), ink = vec3( 0.045, 0.06, 0.085 ), deep = paint * 0.62, bright = paint * 1.15 + 0.02;
          vec3 mid = mix( deep, bright, 1.0 - smoothstep( 0.93, 0.95, d ) ); mid = mix( mid, cream, line( d - 0.94, 0.035 ) ); mid = mix( mid, ink, 1.0 - smoothstep( 0.55, 0.57, d ) ); mid = mix( mid, cream, 1.0 - smoothstep( 0.24, 0.26, d ) );
          mid = mix( mid, cream, ( 1.0 - smoothstep( 0.28, 0.31, e ) ) * 0.9 );
          alb = mix( mid, deep * 0.75 + cream * 0.20, clamp( w * 2.6 - 0.4, 0.0, 1.0 ) );
          alb = mix( alb, ink, smoothstep( 0.545, 0.55, x ) ); alb = mix( alb, cream, line( x - 0.585, 0.012 ) ); alb = mix( alb, bright, line( x - 0.65, 0.022 ) );
          vec2 c = vP.xz * 60.0; float n = max( fwidth( c.x ), fwidth( c.y ) ); alb *= mix( 0.84 + 0.30 * hash( floor( c ) ), 1.0, clamp( n - 0.1, 0.0, 1.0 ) );
        } else if ( k == 14.0 ) {
          float x = abs( vUv.x ); alb = mix( paint, uAccent * 0.80, smoothstep( 0.785, 0.79, x ) ); alb = mix( alb, vec3( 0.42, 0.24, 0.11 ), line( x - 0.775, 0.018 ) );
          extra = uLamp * ( 0.95 * exp( - dot( vUv, vUv ) * 2.6 ) + 0.16 ); shade = 1.0 - 0.30 * smoothstep( 0.72, 1.0, x );
        } else if ( k == 15.0 ) {
          // travertine: slabs 1.2 by 0.6 laid in a running bond, clouded along the bed
          vec2 c = vP.xz / vec2( 1.2, 0.6 ); float row = floor( c.y ); c.x += 0.5 * mod( row, 2.0 ); vec2 id = vec2( floor( c.x ), row ), f = abs( fract( c ) - 0.5 );
          float h = hash( id ), w = fwidth( vP.x ) + fwidth( vP.z ), n = noise( vec2( vP.x * 1.3 + h * 30.0, vP.z * 7.0 + h * 9.0 ) ) * 0.6 + noise( vec2( vP.x * 5.0, vP.z * 30.0 + h * 40.0 ) ) * 0.4;
          alb *= ( 0.90 + 0.14 * h ) * ( 0.84 + 0.30 * mix( n, 0.5, clamp( w * 9.0 - 0.3, 0.0, 1.0 ) ) ); alb *= mix( vec3( 1.0 ), vec3( 1.02, 0.97, 0.90 ), h );
          alb *= 1.0 - 0.36 * max( line( ( 0.5 - f.x ) * 1.2, 0.006 ), line( ( 0.5 - f.y ) * 0.6, 0.006 ) ); extra = uLamp * 1.5 * exp( - vUv.x * 3.4 ); gloss = 0.75;
        } else if ( k == 16.0 ) {
          vec2 c = vUv * 150.0; float w = max( fwidth( c.x ), fwidth( c.y ) ); alb *= mix( 0.86 + 0.24 * hash( floor( c ) ), 0.98, clamp( w - 0.1, 0.0, 1.0 ) ); alb *= 0.92 + 0.16 * noise( vUv * 5.0 );
        } else if ( k == 17.0 ) extra = uLamp * 1.25 * exp( - vUv.x * 1.9 );
        else if ( k == 20.0 ) { float m = 1.0 - abs( vUv.y - 0.45 ) * 1.5; alb = paint * mix( vec3( 0.86, 0.50, 0.20 ), vec3( 1.0 ), m ); glow *= 0.42 + 0.5 * m; }
        vec3 lit = alb * ( uLamp * vLit.x + uDay * vLit.y + extra ) * shade + alb * glow * 1.6;
        #ifdef GLOSSY
        if ( gloss > 0.0 && vN.y > 0.9 ) {
          vec3 v = normalize( vP - cameraPosition ); float f = 0.035 + 0.75 * pow( 1.0 - abs( v.y ), 5.0 );
          vec3 r = vec3( v.x, abs( v.y ), v.z ); vec2 hit = vP.xz + r.xz * ( ( uCeil - vY ) / max( r.y, 0.02 ) );
          float soft = 0.10 + 0.05 * length( hit - vP.xz ), sum = 0.0;
          for ( int i = 0; i < ${GLOSS_LAMPS}; i++ ) { vec2 d = abs( hit - uRects[ i ].xy ) - uRects[ i ].zw; sum += uRects[ i ].z > 0.0 ? 1.0 - smoothstep( -soft * 0.3, soft, max( d.x, d.y ) ) : 0.0; }
          lit += uGloss * gloss * f * ( uLamp * sum * 2.6 + uDay * vLit.y * 1.4 + uLamp * 0.22 );
        }
        #endif
        gl_FragColor = vec4( lit * uGain, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
/** window and shopfront glass: near clear straight on, the sky in it at a slant; `uShut` 1 is the outside's dark glass */
export function glassMaterial() {
  return new THREE.ShaderMaterial({
    name: 'schefller-glass', transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { ...LEVEL, uShut: { value: 0 } },
    vertexShader: 'varying vec3 vP; varying vec3 vN; void main() { vec4 w = modelMatrix * vec4( position, 1.0 ); vP = w.xyz; vN = normalize( mat3( modelMatrix ) * normal ); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      uniform vec3 uSky, uLamp, uDay; uniform float uGain, uShut; varying vec3 vP; varying vec3 vN;
      void main() {
        vec3 v = normalize( vP - cameraPosition ); float f = pow( 1.0 - abs( dot( v, vN ) ), 4.0 ), up = clamp( v.y * 1.5 + 0.35, 0.0, 1.0 );
        vec3 c = mix( vec3( 0.018, 0.026, 0.034 ), uSky, ( 0.12 + 0.88 * f ) * ( 0.35 + 0.65 * up ) );
        c += uShut * uLamp * 0.42 * ( 1.0 - clamp( uDay.r, 0.0, 1.0 ) );
        gl_FragColor = vec4( c * uGain, clamp( mix( 0.10 + 0.55 * f, 1.0, uShut ), 0.0, 1.0 ) );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
/** the soft dark round the foot of what stands on a floor: [x0, z0, x1, z1, how far it spreads], one mesh of all of them */
export function footShade(list: readonly (readonly number[])[], y = 0.019) {
  const P: number[] = [], Q: number[] = [], S: number[] = [], I: number[] = [];
  for (const [x0, z0, x1, z1, s] of list) { const n = P.length / 3, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2, hz = (z1 - z0) / 2; for (const [i, j] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { P.push(cx + i * (hx + s), y, cz + j * (hz + s)); Q.push(i * (hx + s), j * (hz + s)); S.push(hx, hz, s); } I.push(n, n + 1, n + 2, n, n + 2, n + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(Q, 2)); g.setAttribute('aSize', new THREE.Float32BufferAttribute(S, 3)); g.setIndex(I); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'schefller-foot', transparent: true, depthWrite: false,
    vertexShader: 'attribute vec3 aSize; varying vec2 vUv; varying vec3 vS; void main() { vUv = uv; vS = aSize; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: 'varying vec2 vUv; varying vec3 vS; void main() { vec2 q = abs( vUv ) - vS.xy + vS.z * 0.35; float d = length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ); float k = 1.0 - smoothstep( - vS.z * 0.2, vS.z * 1.3, d ); gl_FragColor = vec4( 0.05, 0.02, 0.0, 0.62 * k * k ); }' }));
  m.name = 'schefller-foot'; m.renderOrder = 1; return m;
}
/** the soft dark under whoever stands on a floor */
export function shadowMaterial() {
  return new THREE.ShaderMaterial({
    name: 'schefller-under', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( position, 1.0 ); }',
    fragmentShader: 'varying vec2 vUv; void main() { float d = length( vUv ); gl_FragColor = vec4( 0.0, 0.0, 0.0, 0.5 * ( 1.0 - smoothstep( 0.15, 1.0, d ) ) ); }',
  });
}
