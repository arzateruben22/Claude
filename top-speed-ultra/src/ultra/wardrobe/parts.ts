// The tailor's shelf: the shared parts every outfit is cut from (fronts, collars, cuffs, belts, piping, stitching, zips,
// chains, stones, drapes). All on the wearer's own measurements and the wearer's own bones, all into the figure's one mesh.
// Rest frame: metres, y up, the figure faces +z, x is its LEFT. The y numbers the sets use are shares of the height H.
import * as T from 'three';
import { B } from '../../onfoot/people/body';
import type { BoxOpts, MeshBuild, SheetPoint, V3 } from '../../onfoot/blocky/geo';
import type { Layout } from '../../onfoot/blocky/figure';
import { FAB } from './cloth';

export type P2 = [number, number];
export type Side = 1 | -1;
type Num = number | ((f: number) => number);
type Sway = number | ((x: number, y: number, z: number) => number);
const val = (n: Num, f: number) => typeof n === 'number' ? n : n(f);
export const mixN = (a: number, b: number, f: number) => a + (b - a) * f;
export const step = (a: number, b: number, x: number) => { const f = Math.max(0, Math.min(1, (x - a) / (b - a))); return f * f * (3 - 2 * f); };
export const col = (h: number, k = 1) => new T.Color(h).multiplyScalar(k);
const qz = (a: number) => new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), a);

/** a share of the way round the rounded body (by length, not by angle) to the angle there (0..1) */
const even = new Map<number, number[]>();
function evenly(f: number, flat: number) {
  let t = even.get(flat);
  if (!t) { const p = (i: number) => { const a = (i / 64) * Math.PI, c = Math.cos(a); return [1.7 * Math.pow(Math.sin(a), flat), Math.sign(c) * Math.pow(Math.abs(c), flat)]; }; t = [0]; for (let i = 1; i <= 64; i++) { const a = p(i - 1), b = p(i); t.push(t[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); } const l = t[64]; t = t.map((v) => v / l); even.set(flat, t); }
  let i = 1; while (i < 64 && t[i] < f) i++;
  return (i - 1 + Math.max(0, Math.min(1, (f - t[i - 1]) / (t[i] - t[i - 1] || 1)))) / 64;
}

export class Kit {
  readonly H: number; readonly fz: number; readonly near: boolean; readonly far: boolean; readonly lean: boolean;
  /** `heavy`: the head is a sculpted one (Chad's), which takes most of the middle distance's triangles: the trims there are cut plainer */
  constructor(readonly m: MeshBuild, readonly y: Layout, readonly lod: number, readonly angle: number, readonly heavy = false) {
    this.lean = heavy && lod === 1;
    this.H = y.H; this.fz = y.td / 2; this.near = lod === 0; this.far = lod === 2;
  }
  as(fab: number, f: () => void, sway: Sway = 0) { const from = this.m.verts; f(); this.m.tag(from, fab, sway); }
  sides(f: (sd: Side) => void) { f(1); f(-1); }
  /** half the body's width at a height (share of H), and the front there */
  half(yy: number) {
    const { y, H } = this, c0 = y.waistY - 0.01;
    if (yy * H >= c0) return mixN(y.twaist, y.tw, Math.min(1, (yy * H - c0) / (y.shoulderTop - c0))) / 2;
    return Math.max(y.thip, y.twaist) / 2;
  }
  box(b: number, p: V3, s: V3, c: number, fab: number, o: BoxOpts = {}) { 
    // (a thin trim needs no more than one cut on its edge close up, and none across a room)
    const thin = Math.min(...s) < 0.0135 * this.H, seg = this.near ? (thin ? 1 : 2) : this.lod === 1 && !this.lean && !thin && Math.max(...s) > 0.05 * this.H ? 1 : 0;
    this.as(fab, () => this.m.box(b, p, s, c, { ...o, seg: Math.min(o.seg ?? seg, seg) }));
   }
  /** a flat piece on the front (or the back), its corners as shares of H in any order round */
  plate(b: number, pts: P2[], lift: number, t: number, c: number, fab: number, o: { back?: boolean; edge?: number; r?: number; tone?: (x: number, y: number) => T.Color } = {}) {
    const H = this.H; let p = pts.map(([x, y]): P2 => [x * H, y * H]), a = 0;
    p.forEach((q, i) => { const n = p[(i + 1) % p.length]; a += q[0] * n[1] - n[0] * q[1]; });
    if (a < 0) p = p.reverse();
    const base = new T.Color(c), z = (this.fz + lift * H) * (o.back ? -1 : 1);
    if (this.far) { const zz = z + t * H * (o.back ? -1 : 1); this.as(fab, () => this.m.facet(b, p.map(([x, y]): V3 => [x, y, zz]), [p[0][0], p[0][1], 0], base, 0.6)); return; }
    this.as(fab, () => this.m.plate(b, p, z, t * H, (o.r ?? (this.near || o.edge !== undefined && t > 0.0055 ? Math.min(0.0018, t * 0.45) : 0)) * H, o.tone ?? (() => base), new T.Color(o.edge ?? c).multiplyScalar(o.edge === undefined ? 1.35 : 1), 0.6, o.back));
  }
  /** a flat strip along a line on the front or back (piping, a welt, a tape), `w` wide */
  strip(b: number, a: P2, e: P2, w: number, lift: number, c: number, fab: number, back = false) {
    const H = this.H, d = [e[0] - a[0], e[1] - a[1]], l = Math.hypot(d[0], d[1]), n = [(-d[1] / l) * w / 2, (d[0] / l) * w / 2], z = (this.fz + lift * H) * (back ? -1 : 1);
    const P = (p: number[], k: number): V3 => [(p[0] + n[0] * k) * H, (p[1] + n[1] * k) * H, z];
    this.as(fab, () => this.m.facet(b, [P(a, -1), P(e, -1), P(e, 1), P(a, 1)], [a[0] * H, a[1] * H, 0], new T.Color(c), 0.6));
  }
  path(b: number, pts: P2[], w: number, lift: number, c: number, fab: number, back = false) { for (let i = 0; i < pts.length - 1; i++) this.strip(b, pts[i], pts[i + 1], w, lift + i * 0.00004, c, fab, back); }
  /** a row of stitches, close up only */
  stitch(b: number, a: P2, e: P2, c: number, lift: number, back = false, gap = 0.0085) {
    if (!this.near) return;
    const n = Math.max(1, Math.round(Math.hypot(e[0] - a[0], e[1] - a[1]) / gap));
    for (let i = 0; i < n; i++) { const f = (i + 0.2) / n, g = (i + 0.75) / n; this.strip(b, [mixN(a[0], e[0], f), mixN(a[1], e[1], f)], [mixN(a[0], e[0], g), mixN(a[1], e[1], g)], 0.0019, lift, c, FAB.none, back); }
  }
  /** a zip: the tape, its two rows of teeth, the pull */
  zip(b: number, a: P2, e: P2, c: number, tape: number, lift: number, pull = false) {
    this.strip(b, a, e, 0.013, lift, tape, FAB.none);
    if (this.far) { this.strip(b, a, e, 0.006, lift + 0.001, c, FAB.none); return; }
    const l = Math.hypot(e[0] - a[0], e[1] - a[1]), n = Math.round(l / (this.near ? 0.0052 : 0.011)), dx = (e[0] - a[0]) / l, dy = (e[1] - a[1]) / l;
    for (let i = 0; i < n; i++) { const f = (i + 0.5) / n, s = i % 2 ? 0.0011 : -0.0011, x = mixN(a[0], e[0], f), y = mixN(a[1], e[1], f), h = this.near ? 0.0017 : 0.0036;
      this.strip(b, [x - dx * h - dy * s, y - dy * h + dx * s], [x + dx * h - dy * s, y + dy * h + dx * s], 0.006, lift + 0.0016, c, FAB.metal); }
    if (pull) { this.plate(b, [[a[0] - 0.0045, a[1] - 0.004], [a[0] + 0.0045, a[1] - 0.004], [a[0] + 0.0045, a[1] - 0.013], [a[0] - 0.0045, a[1] - 0.013]], lift + 0.002, 0.004, c, FAB.metal);
      this.plate(b, [[a[0] - 0.003, a[1] - 0.012], [a[0] + 0.003, a[1] - 0.012], [a[0] + 0.004, a[1] - 0.032], [a[0] - 0.004, a[1] - 0.032]], lift + 0.003, 0.0025, c, FAB.metal); }
  }
  /** a band round the body: a hem, a belt (y at its middle, h high, `out` proud of the body) */
  belt(yy: number, h: number, out: number, c: number, fab: number, o: BoxOpts & { bone?: number; /** proud of the sides, where no front lies under it */ side?: number } = {}) {
    const H = this.H; this.box(o.bone ?? (yy > 0.495 ? B.chest : B.hips), [0, yy * H, 0], [(this.half(yy) + (o.side ?? out) * H) * 2, h * H, this.y.td + out * 2 * H], c, fab, { r: 0.006, ...o });
  }
  bones(sd: Side) { return sd === 1 ? { arm: B.armL, fore: B.foreL, hand: B.handL, fing: B.fingL, thigh: B.thighL, shin: B.shinL, foot: B.footL } : { arm: B.armR, fore: B.foreR, hand: B.handR, fing: B.fingR, thigh: B.thighR, shin: B.shinR, foot: B.footR }; }
  /** a band round an arm from t0 to t1 (shares of H down from the shoulder's pivot; the elbow at 0.15, the wrist at 0.28) */
  cuff(sd: Side, t0: number, t1: number, out: number, c: number, fab: number, o: BoxOpts & { bone?: number; dx?: number; dz?: number; w?: number; d?: number } = {}) {
    const { y, H } = this, b = this.bones(sd), bone = o.bone ?? (t1 > 0.285 ? b.hand : t0 >= 0.149 ? b.fore : b.arm);
    this.box(bone, [sd * (y.armX + (o.dx ?? 0) * H), y.pivY - ((t0 + t1) / 2) * H, (o.dz ?? 0) * H], [(o.w ?? 1) * y.arm + 2 * out * H, (t1 - t0) * H, (o.d ?? 1) * y.armD + 2 * out * H], c, fab, { r: 0.006, ...o, q: qz(sd * this.angle), pivot: [sd * y.armX, y.pivY, 0] });
  }
  /** a place on an arm's outer face (front: 0 the side, 1 the front): where, and which way is out and down */
  onArm(sd: Side, t: number, across: number, front: boolean, out = 0) {
    const { y, H } = this, q = qz(sd * this.angle), piv = new T.Vector3(sd * y.armX, y.pivY, 0);
    const p = front ? new T.Vector3(across * H, -t * H, y.armD / 2 + out * H) : new T.Vector3(sd * (y.arm / 2 + out * H), -t * H, across * H);
    const v = (a: T.Vector3): V3 => [a.x, a.y, a.z];
    return { p: v(p.applyQuaternion(q).add(piv)), n: front ? [0, 0, 1] as V3 : v(new T.Vector3(sd, 0, 0).applyQuaternion(q)), d: v(new T.Vector3(0, -1, 0).applyQuaternion(q)) };
  }
  /** a band round a leg between two heights */
  leg(sd: Side, y0: number, y1: number, out: number, c: number, fab: number, o: BoxOpts & { dx?: number; dz?: number; w?: number; d?: number; bone?: number } = {}) {
    const { y, H } = this, b = this.bones(sd);
    this.box(o.bone ?? ((y0 + y1) / 2 * H > y.kneeY ? b.thigh : b.shin), [sd * (y.legX + (o.dx ?? 0) * H), (y0 + y1) / 2 * H, (o.dz ?? 0) * H], [(o.w ?? 1) * y.leg + 2 * out * H, (y1 - y0) * H, (o.d ?? 1) * y.legD + 2 * out * H], c, fab, { r: 0.006, ...o });
  }
  /** a round tube along a line of points (metres): a collar's roll, piping, a cord, a rolled hem */
  tube(b: number, pts: V3[], r: Num, sides: number, c: number | ((f: number) => T.Color), fab: number, o: { sway?: Sway; smooth?: number; closed?: boolean; flat?: number } = {}) {
    const n = this.far ? pts.length : Math.max(pts.length, o.smooth ?? pts.length * (this.near ? 3 : 2)), curve = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)), !!o.closed, 'centripetal');
    const s = this.far ? 3 : this.near ? sides : Math.max(4, sides - 3), rows = Array.from({ length: n + 1 }, (_, i) => curve.getPoint(i / n)), tan = rows.map((_, i) => curve.getTangent(i / n));
    let N = new T.Vector3(0, 0, 1); if (Math.abs(tan[0].z) > 0.8) N.set(0, 1, 0);
    const fr = tan.map((t) => { N = N.clone().addScaledVector(t, -N.dot(t)).normalize(); return [N.clone(), N.clone().cross(t)]; });
    const C = typeof c === 'number' ? (() => { const k = new T.Color(c); return () => k; })() : c;
    this.as(fab, () => this.m.sheet(b, Array.from({ length: s + 1 }, (_, i) => rows.map((p, j): SheetPoint => { const a = (i / s) * Math.PI * 2, R = val(r, j / n) * this.H, q = p.clone().addScaledVector(fr[j][0], Math.cos(a) * R * (o.flat ?? 1)).addScaledVector(fr[j][1], Math.sin(a) * R); return { p: [q.x, q.y, q.z], c: C(j / n), rough: 0.6 }; }))), o.sway);
  }
  /** a chain that hangs from a to b (metres), `sag` deep: links that turn a quarter each */
  chain(b: number, a: V3, e: V3, sag: number, r: number, c: number, sway = 0.5) {
    if (this.far) return;
    const A = new T.Vector3(...a), E = new T.Vector3(...e), at = (f: number) => A.clone().lerp(E, f).add(new T.Vector3(0, -sag * this.H * 4 * f * (1 - f), 0));
    let len = 0; for (let i = 0; i < 12; i++) len += at(i / 12).distanceTo(at((i + 1) / 12));
    const n = Math.max(3, Math.round(len / (r * this.H * (this.near ? 2.5 : 5.5))));
    for (let i = 0; i < n; i++) {
      const p = at(i / n), q = at((i + 1) / n), l = p.distanceTo(q), mid = p.clone().add(q).multiplyScalar(0.5), dir = q.sub(p).normalize(), w = r * this.H * (i % 2 ? 0.75 : 1.5), d = r * this.H * (i % 2 ? 1.5 : 0.75), f = (i + 0.5) / n;
      this.as(FAB.metal, () => this.m.box(b, [mid.x, mid.y, mid.z], [w, l * 1.12, d], c, { seg: this.near ? 1 : 0, q: new T.Quaternion().setFromUnitVectors(new T.Vector3(0, -1, 0), dir) }), sway * 4 * f * (1 - f));
    }
  }
  /** a cut stone in a metal cup: middle (metres), the way out, its radius (share of H) */
  stone(b: number, c: V3, up: V3, r: number, tint = 0xffffff, cup = 0xd5dbe6, sway = 0) {
    const R = r * this.H, U = new T.Vector3(...up).normalize(), A = new T.Vector3(0, 1, 0).addScaledVector(U, -U.y); if (A.lengthSq() < 0.01) A.set(1, 0, 0); A.normalize();
    const S = new T.Vector3().crossVectors(U, A), n = this.near ? 8 : 6, C = new T.Vector3(...c), base = new T.Color(tint);
    const ring = (k: number, h: number, turn: number): V3[] => Array.from({ length: n }, (_, i) => { const q = ((i + turn) / n) * Math.PI * 2, p = C.clone().addScaledVector(A, Math.cos(q) * k * R).addScaledVector(S, Math.sin(q) * k * R).addScaledVector(U, h * R); return [p.x, p.y, p.z]; });
    const inside: V3 = [c[0] - U.x * R * 3, c[1] - U.y * R * 3, c[2] - U.z * R * 3];
    if (this.far) { this.as(FAB.stone, () => this.m.facet(b, ring(1.2, 0.5, 0.5).filter((_, i) => n < 6 || i % 2 === 0 || n === 6), inside, base, 0.1), sway); return; }
    if (!this.near) { const g = ring(1.15, 0, 0), k = ring(0.6, 0.8, 0); this.as(FAB.stone, () => { for (let i = 0; i < n; i++) this.m.facet(b, [g[i], g[(i + 1) % n], k[(i + 1) % n], k[i]], inside, base.clone().multiplyScalar(i % 2 ? 1 : 0.6), 0.08); this.m.facet(b, k, inside, base, 0.06); }, sway); return; }
    const o = ring(1.28, 0, 0), t = ring(1.12, 0.38, 0), g = ring(1, 0.36, 0), k = ring(0.62, 0.82, 0.5), cc = new T.Color(cup);
    this.as(FAB.metal, () => { for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.m.facet(b, [o[i], o[j], t[j], t[i]], c, cc, 0.2); } }, sway);
    this.as(FAB.stone, () => {
      for (let i = 0; i < n; i++) { const j = (i + 1) % n, f = [0.55, 1.05, 0.72, 0.92][i % 4]; this.m.facet(b, [g[i], g[j], k[i]], inside, base.clone().multiplyScalar(f), 0.08); this.m.facet(b, [g[j], k[j], k[i]], inside, base.clone().multiplyScalar(1.45 - f), 0.08); }
      this.m.facet(b, k, inside, base, 0.06);
    }, sway);
  }
  /** one embroidered leaf: two raised facets about its spine, on the front or back (shares of H) */
  leaf(b: number, at: P2, a: number, l: number, w: number, lift: number, c: number, back = false, fab: number = FAB.thread) {
    const H = this.H, u = [Math.cos(a), Math.sin(a)], n = [-u[1], u[0]], sg = back ? -1 : 1, z = (this.fz + lift * H) * sg, C = new T.Color(c);
    const P = (f: number, s: number, h: number): V3 => [(at[0] + u[0] * l * f + n[0] * s) * H, (at[1] + u[1] * l * f + n[1] * s) * H, z + sg * h * H], root = P(0, 0, 0), tip = P(1, 0, 0.0008), rib = P(0.45, 0, 0.0034), L = P(0.42, w / 2, 0), R = P(0.42, -w / 2, 0), inside: V3 = [at[0] * H, at[1] * H, 0];
    this.as(fab, () => { if (this.near) { this.m.facet(b, [root, L, rib], inside, C, 0.3); this.m.facet(b, [rib, L, tip], inside, C, 0.3); this.m.facet(b, [root, rib, R], inside, col(c, 0.62), 0.3); this.m.facet(b, [rib, tip, R], inside, col(c, 0.62), 0.3); } else this.m.facet(b, [root, R, tip, L], inside, C, 0.3); });
  }
  /** a vine of leaves along a line on the front or back */
  vine(b: number, pts: P2[], n: number, size: number, lift: number, c: number, back = false, stem = true) {
    if (this.far) return;
    const cv = new T.CatmullRomCurve3(pts.map(([x, y]) => new T.Vector3(x, y, 0))), k = this.near ? n : Math.max(3, Math.round(n * 0.6)), s = this.near ? size : size * 1.35;
    if (stem) { const q = Array.from({ length: k + 1 }, (_, i) => cv.getPoint(i / k)); this.path(b, q.map((p): P2 => [p.x, p.y]), 0.0022, lift, c, FAB.thread, back); }
    for (let i = 0; i < k; i++) { const p = cv.getPoint((i + 0.3) / k), t = cv.getTangent((i + 0.3) / k), a = Math.atan2(t.y, t.x); for (const sd of [1, -1]) this.leaf(b, [p.x, p.y], a + sd * 0.72, s, s * 0.46, lift, c, back); }
  }
  /** a crown emblem (our own: three broad points on a jewelled band, a stone on each) at a place, `w` wide */
  crown(b: number, at: P2, w: number, lift: number, c: number, back = false, tint = 0xffffff) {
    const [x, y] = at, u = w / 2, sg = back ? -1 : 1, H = this.H;
    this.plate(b, [[x - u * 0.86, y], [x + u * 0.86, y], [x + u, y + u * 0.82], [x + u * 0.5, y + u * 0.45], [x, y + u * 1.12], [x - u * 0.5, y + u * 0.45], [x - u, y + u * 0.82]], lift, 0.0045, c, FAB.metal, { back });
    if (this.far) return;
    this.plate(b, [[x - u * 0.9, y - u * 0.2], [x + u * 0.9, y - u * 0.2], [x + u * 0.9, y + u * 0.12], [x - u * 0.9, y + u * 0.12]], lift, 0.007, c, FAB.metal, { back });
    const z = (h: number) => (this.fz + (lift + h) * H) * sg, S = (px: number, py: number, h: number, r: number) => this.stone(b, [px * H, py * H, z(h)], [0, 0, sg], r, tint, c);
    S(x, y + u * 1.16, 0.003, u * 0.15); S(x - u, y + u * 0.86, 0.003, u * 0.12); S(x + u, y + u * 0.86, 0.003, u * 0.12); if (this.near) for (const k of [-0.5, 0, 0.5]) S(x + k * u, y - u * 0.04, 0.007, u * 0.11);
  }
  button(b: number, x: number, yy: number, lift: number, r: number, c: number) { if (!this.far) this.as(FAB.metal, () => this.m.button(b, [x * this.H, yy * this.H, this.fz + lift * this.H], r * this.H, r * 0.7 * this.H, this.near ? 10 : 6, c, 0.2)); }
  /**
   * hanging cloth: a surface (u across from the front to the back on that side, v down) with its lining, moving with the legs
   * below the hips and freely by `sway`. `side` its leg; the last row is the hem
   */
  drape(side: Side, at: (u: number, v: number) => V3, nu: number, nv: number, c: number | ((u: number, v: number) => T.Color), fab: number, o: { lining?: number; liningFab?: number; follow?: number; /** the two halves meet at u = 1: they stay together there while the legs move */ seam?: boolean; sway?: (u: number, v: number) => number; band?: [number, number, number, number];
    /** a facing turned back along the front edge: how far across, its colour, its fabric */ facing?: [number, number, number];
    /** leaves worked on the cloth: along these (u, v), how many, how long (share of H), the colour */ leaves?: { path: P2[]; n: number; size: number; color: number }[] } = {}) {
    const { y, H } = this, b = this.bones(side), C = typeof c === 'number' ? (() => { const k = new T.Color(c); return () => k; })() : c;
    const follow = (p: V3) => (o.follow ?? 0.7) * step(y.hipY + 0.035 * H, y.hipY - 0.06 * H, p[1]);
    const put = (v0: number, v1: number, rows: number, off: number, cc: (u: number, v: number) => T.Color, fb: number, inner: boolean, u1 = 1, cols = nu) => {
      const G = Array.from({ length: cols + 1 }, (_, i) => Array.from({ length: rows + 1 }, (_, j) => { const u = (i / cols) * u1, v = mixN(v0, v1, j / rows), p = at(u, v);
        if (off) { const d = 0.01, pu = at(Math.min(1, u + d), v), pu0 = at(Math.max(0, u - d), v), a = pu[0] - pu0[0], z = pu[2] - pu0[2], l = Math.hypot(a, z) || 1; p[0] -= side * (z / l) * off * H; p[2] += side * (a / l) * off * H; }
        return { p, c: cc(u, v), rough: 0.6, w: follow(p) * (o.seam ? 1 - step(0.55, 0.95, u) : 1), s: o.sway?.(u, v) ?? 0 }; }));
      const from = this.m.verts, keys = new Map<string, number>(); for (const r of G) for (const q of r) keys.set(q.p.map((n) => n.toFixed(5)).join(), q.s);
      this.m.sheet(B.hips, G as SheetPoint[][], { flip: (side === -1) !== inner, bone2: b.thigh });
      this.m.tag(from, fb, (px, py, pz) => keys.get([px, py, pz].map((n) => n.toFixed(5)).join()) ?? 0);
    };
    put(0, 1, nv, 0, C, fab, false);
    if (o.lining !== undefined) { const L = new T.Color(o.lining); put(0, 1, nv, 0, () => L, o.liningFab ?? FAB.satin, true); }
    if (o.band) { const [v0, v1, bc, bf] = o.band, K = new T.Color(bc); put(v0, v1, 1, 0.0022, () => K, bf, false); }
    if (o.facing) { const K = new T.Color(o.facing[1]); put(0, o.band ? o.band[0] : 1, nv, 0.0016, () => K, o.facing[2], false, o.facing[0], this.near ? 3 : 1); }
    if (!this.far) for (const L of o.leaves ?? []) {
      const cv = new T.CatmullRomCurve3(L.path.map(([a, d]) => new T.Vector3(a, d, 0))), n = this.near ? L.n : Math.ceil(L.n * 0.6), s = L.size * H * (this.near ? 1 : 1.35), K = [new T.Color(L.color), new T.Color(L.color).multiplyScalar(0.6)];
      const on = (q: T.Vector3) => { const g = (a: number, d: number) => new T.Vector3(...at(Math.max(0, Math.min(1, a)), Math.max(0, Math.min(1, d)))), p = g(q.x, q.y), a = g(q.x + 0.02, q.y).sub(g(q.x - 0.02, q.y)).normalize(), d = g(q.x, q.y + 0.03).sub(g(q.x, q.y - 0.03)).normalize(), out = new T.Vector3().crossVectors(d, a).multiplyScalar(side).normalize(); return { p, a, d, out }; };
      for (let i = 0; i < n; i++) { const q = cv.getPoint((i + 0.3) / n), e = cv.getPoint(Math.min(1, (i + 0.8) / n)), { p, out } = on(q), dir = on(e).p.sub(p).normalize(), across = new T.Vector3().crossVectors(out, dir).normalize(), w0 = follow([p.x, p.y, p.z]), sw = o.sway?.(q.x, q.y) ?? 0;
        for (const sg of [1, -1]) { const ax = dir.clone().multiplyScalar(0.72).addScaledVector(across, 0.69 * sg), bx = across.clone().multiplyScalar(0.72 * sg).addScaledVector(dir, -0.69), P = (f: number, h: number, k: number): V3 => { const r = p.clone().addScaledVector(ax, f * s).addScaledVector(bx, h * s).addScaledVector(out, (0.0022 + k) * H); return [r.x, r.y, r.z]; };
          const root = P(0, 0, 0), tip = P(1, 0, 0.0006), rib = P(0.45, 0, 0.003), l = P(0.42, 0.24, 0), r = P(0.42, -0.24, 0), inside: V3 = [p.x - out.x, p.y - out.y, p.z - out.z], v0 = this.m.verts;
          for (const [tri, c] of (this.near ? [[[root, l, rib], 0], [[rib, l, tip], 0], [[root, rib, r], 1], [[rib, tip, r], 1]] : [[[root, r, tip, l], 0]]) as [V3[], number][]) this.m.facet(B.hips, tri, inside, K[c], 0.3);
          for (let v = v0; v < this.m.verts; v++) if (w0) this.m.mix.push([v, b.thigh, w0]);
          this.m.tag(v0, FAB.thread, sw); } } }
  }
  /** a point round the hips: f 0 the front's middle, 0.5 the side, 1 the back's middle; `out` proud of the body (share of H) */
  round(side: Side, f: number, out: number, yy: number, flat = 0.42): V3 {
    const { y, H } = this, a = evenly(f, flat) * Math.PI, s = Math.sin(a), k = Math.cos(a), w = this.half(Math.min(0.49, yy)) + out * H, d = y.td / 2 + out * H;
    return [side * w * Math.pow(Math.abs(s), flat), yy * H, d * Math.sign(k) * Math.pow(Math.abs(k), flat)];
  }
}
