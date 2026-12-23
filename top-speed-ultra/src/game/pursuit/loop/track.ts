// The ribbon's shape, as numbers: its own shape first (Shape: how far along the road, how far to the right of it and how high over
// it each ring is, and which way is up), made once behind the loading screen; then laid over a stretch of a real freeway (Laid), a
// few rings a step while you drive towards it. No drawing here: loop-look.ts draws it, LoopTrack.ts drives it.
//
// Because every ring hangs on the road itself, the foot lies on the lane and the end comes down on the same lane further on, however
// the freeway bends in between: that is why there is no cut in either.
import type { Path } from '../../world/Path';
import { clamp, smoothstep } from '../../util';
import { LOOP } from './loop-table';

const S = LOOP.shape, G = LOOP.gentle, TAU = Math.PI * 2;
export type Piece = 'foot' | 'climb' | 'loop' | 'link' | 'cork' | 'join' | 'spiral' | 'kick' | 'gap' | 'dive' | 'out';
const PIECES: [Piece, number][] = [['foot', S.foot], ['climb', S.peel + S.hold + S.crest], ['loop', S.loop], ['link', S.link], ['cork', S.cork], ['join', S.join], ['spiral', S.spiral], ['kick', S.kick], ['gap', S.gap], ['dive', S.dive], ['out', S.out]];

/** 0..1 that starts and stops softly over the first and last `a` of the way and runs evenly in between */
export function glide(t: number, a: number) {
  t = clamp(t, 0, 1);
  const v = 1 / (1 - a);
  if (t < a) return v * a * ramp(t / a);
  if (t > 1 - a) return 1 - v * a * ramp((1 - t) / a);
  return v * (a / 2 + t - a);
}
const ramp = (u: number) => u * u * u - (u * u * u * u) / 2;                         // (what a smoothstep has covered at u)

/** the shape by itself: f along the road, r to its right, y over it; up = (ur, uy, uf); w half the deck */
export class Shape {
  readonly n: number; readonly f: Float32Array; readonly r: Float32Array; readonly y: Float32Array;
  readonly ur: Float32Array; readonly uy: Float32Array; readonly uf: Float32Array; readonly w: Float32Array;
  readonly from = {} as Record<Piece, number>; readonly to = {} as Record<Piece, number>;     // rings
  readonly long: number;                   // m of road from the foot to the end of it (its cruise not counted)
  readonly towerF: number; readonly towerR: number;
  constructor(readonly gentle: boolean) {
    let L = 0;
    for (const [k, len] of PIECES) { this.from[k] = Math.round(L / S.step); L += len; this.to[k] = Math.round(L / S.step); }
    const n = this.n = this.to.out + 1, A = () => new Float32Array(n);
    this.f = A(); this.r = A(); this.y = A(); this.ur = A(); this.uy = A(); this.uf = A(); this.w = A();
    // the dive's steepness is whatever brings it down to the road again
    this.make(0.4, 0);
    let lo = 0, hi = 1.2;
    for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (this.make(m, this.from.dive) > 0) lo = m; else hi = m; }
    this.make(hi, this.from.dive);
    const y1 = this.y[n - 1];
    for (let i = this.from.dive; i < n; i++) this.y[i] -= y1 * smoothstep(this.from.dive, this.from.out, i);   // (the last millimetres)
    for (let i = this.from.out; i < n; i++) this.y[i] = 0;
    this.long = this.f[n - 1];
    let a = 0, b = 0, c = 0; for (let i = this.from.spiral; i <= this.to.spiral; i++) { a += this.f[i]; b += this.r[i]; c++; }
    this.towerF = a / c; this.towerR = b / c;
  }
  private top = { f: 0, r: 0, y: 0 };      // where the dive begins
  private make(steep: number, first: number) {
    const sub = 5, h = S.step / sub, n = this.n, T = this.top;
    let f = first ? T.f : 0, r = first ? T.r : 0, y = first ? T.y : 0;
    for (let i = first; i < n; i++) {
      if (!first && i === this.from.dive) { T.f = f; T.r = r; T.y = y; }
      const at = this.pose(i, steep), roll = at.bank;
      const ct = Math.cos(at.th), st = Math.sin(at.th), cp = Math.cos(at.ps), sp = Math.sin(at.ps), cb = Math.cos(roll), sb = Math.sin(roll);
      // N: over the deck when it isn't banked; R: to its right, level
      const nr = -st * sp, ny = ct, nf = -st * cp, rr = cp, rf = -sp;
      this.ur[i] = nr * cb + rr * sb; this.uy[i] = ny * cb; this.uf[i] = nf * cb + rf * sb;
      this.f[i] = f + nf * at.n + rf * at.o; this.r[i] = r + nr * at.n + rr * at.o + at.r; this.y[i] = y + ny * at.n;
      this.w[i] = this.wide(i);
      if (i < n - 1) for (let k = 0; k < sub; k++) {
        const m = this.pose(i + (k + 0.5) / sub, steep), c = Math.cos(m.th) * h;
        f += c * Math.cos(m.ps); r += c * Math.sin(m.ps); y += Math.sin(m.th) * h;
      }
    }
    return y;
  }
  private wide(i: number) {
    const e = (this.n - 1 - i) * S.step, a = i * S.step, [x0, x1] = S.widen, [z0, z1] = S.narrow;
    return S.slim + (S.wide - S.slim) * Math.min(smoothstep(x0, x1, a), smoothstep(z0, z1, e));
  }
  // at ring i (a fraction too): th the climb, ps the turn, bank (towards the right), o and n how far off its own line to the right and
  // up (the corkscrew), r how far aside
  private p = { th: 0, ps: 0, bank: 0, o: 0, n: 0, r: 0 };
  private pose(i: number, steep: number) {
    const p = this.p, u = (k: Piece) => clamp((i - this.from[k]) / (this.to[k] - this.from[k]), 0, 1), g = this.gentle;
    p.th = p.ps = p.bank = p.o = p.n = 0;
    // up: a long even pull, straight, and level again
    const m = u('climb') * (S.peel + S.hold + S.crest);
    p.th = S.climb * (glide(m / S.peel, 0.3) - glide((m - S.peel - S.hold) / S.crest, 0.3));
    // the loop: slow to begin and to end, tightest over the top
    const l = u('loop');
    if (g) p.th += G.hill * Math.sin(TAU * l) * smoothstep(0, 0.12, l) * smoothstep(1, 0.88, l);
    else p.th += TAU * glide(l, 0.22);
    p.r = S.side * (smoothstep(0.12, 0.88, l) - smoothstep(0.1, 0.9, u('spiral')));
    // the corkscrew
    const c = u('cork');
    if (c > 0 && c < 1) {
      if (g) { const e = smoothstep(0, 0.2, c) * smoothstep(1, 0.8, c); p.o = -G.weave * Math.sin(TAU * 1.5 * c) * e; p.bank = G.bank * Math.sin(TAU * 1.5 * c) * e; }
      else { const a = TAU * glide(c, 0.17); p.o = S.heart * Math.sin(a); p.n = S.heart * (1 - Math.cos(a)); p.bank = -a; }
    }
    // round the tower, to the left, climbing
    const s = u('spiral');
    if (s > 0) {
      if (g) { if (s < 1) { p.ps = -G.bend * Math.sin(TAU * s) * smoothstep(0, 0.15, s) * smoothstep(1, 0.85, s); p.bank = -G.bank * Math.cos(TAU * s) * smoothstep(0, 0.15, s) * smoothstep(1, 0.85, s); } }
      else { p.ps = -TAU * glide(s, 0.16); p.bank = -S.bank * smoothstep(0, 0.17, s) * smoothstep(1, 0.83, s); }
      p.th += S.rise * smoothstep(0, 0.15, s) * smoothstep(1, 0.85, s);
    }
    // the lip, the flight (it falls as anything thrown does), the dive
    const k = u('kick'), j = u('gap'), d = u('dive');
    p.th += S.lip * smoothstep(0, 1, k);
    p.th -= S.lip * 2 * j;
    p.th += (S.lip - steep) * glide(d / 0.26, 0.35) + steep * glide((d - 0.6) / 0.4, 0.3);
    return p;
  }
}

const mix = (p: Float32Array, i: number, t: number) => p[i] + (p[i + 1] - p[i]) * t;

/** where the car is on it: its place in the world, forward and up (unit), the road under it */
export interface Spot { x: number; y: number; z: number; tx: number; ty: number; tz: number; ux: number; uy: number; uz: number; w: number; s: number; h: number; high: number }
export const spot = (): Spot => ({ x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 1, ux: 0, uy: 1, uz: 0, w: 0, s: 0, h: 0, high: 0 });

/** a Shape over a freeway: `s0` the foot, `d` the lane's middle, `more` m of cruise */
export class Laid {
  readonly n: number;
  // (world metres off the anchor; T forward, U up)
  readonly px: Float32Array; readonly py: Float32Array; readonly pz: Float32Array;
  readonly tx: Float32Array; readonly ty: Float32Array; readonly tz: Float32Array;
  readonly ux: Float32Array; readonly uy: Float32Array; readonly uz: Float32Array;
  readonly at: Float32Array;                // m from the foot, along it
  readonly road: Float32Array;              // s of the road under it
  readonly high: Float32Array; readonly h: Float32Array;    // over the road; the road's heading
  path: Path | null = null; s0 = 0; d = 0; more = 0; s1 = 0; ax = 0; az = 0;
  made = 0;                                 // rings placed so far; done when made === n + 1
  tower = { x: 0, y: 0, z: 0 };
  private c = { ax: 0, ay: 0, az: 0, hx: 0, hz: 0, sa: 0, bx: 0, by: 0, bz: 0, kx: 0, kz: 0, sb: 0, fa: 0, fb: 0 };
  private q = { x: 0, y: 0, z: 0, h: 0 }; private b = { x: 0, y: 0, z: 0, h: 0 };

  constructor(public shape: Shape) {
    const n = this.n = shape.n, A = () => new Float32Array(n);
    this.px = A(); this.py = A(); this.pz = A(); this.tx = A(); this.ty = A(); this.tz = A(); this.ux = A(); this.uy = A(); this.uz = A(); this.at = A(); this.road = A(); this.high = A(); this.h = A();
  }
  get done() { return this.made > this.n; }
  begin(shape: Shape, path: Path, s0: number, d: number, more: number) {
    this.shape = shape; this.path = path; this.s0 = s0; this.d = d; this.more = more; this.s1 = s0 + shape.long + more; this.made = 0;
    const a = path.at(s0, d, this.q); this.ax = a.x; this.az = a.z;
    // high up it leaves the road's own bends alone and follows one long easy curve from where it left to where it comes back
    const c = this.c, fa = c.fa = 330, fb = c.fb = this.s1 - s0 - 330;
    const A = path.at(s0 + fa, d, this.q); c.ax = A.x; c.ay = A.y; c.az = A.z; c.hx = Math.sin(A.h); c.hz = Math.cos(A.h); c.sa = path.sample(s0 + fa).slope;
    const B = path.at(s0 + fb, d, this.q); c.bx = B.x; c.by = B.y; c.bz = B.z; c.kx = Math.sin(B.h); c.kz = Math.cos(B.h); c.sb = path.sample(s0 + fb).slope;
    const t = this.base(shape.towerF + this.cruised(shape.towerF), this.b), rx = -Math.cos(t.h), rz = Math.sin(t.h);
    this.tower.x = t.x + rx * shape.towerR - this.ax; this.tower.y = t.y; this.tower.z = t.z + rz * shape.towerR - this.az;
  }
  /** the line it hangs on, f m from the foot */
  private base(f: number, o: { x: number; y: number; z: number; h: number }) {
    const c = this.c, P = this.path!, wide = c.fb - c.fa, w = smoothstep(110, c.fa, f) * smoothstep(this.s1 - this.s0 - 110, c.fb, f);
    let x = 0, y = 0, z = 0, dx = 0, dz = 0;
    if (w > 0) {
      if (f <= c.fa) { const e = f - c.fa; x = c.ax + c.hx * e; z = c.az + c.hz * e; y = c.ay + c.sa * e; dx = c.hx; dz = c.hz; }
      else if (f >= c.fb) { const e = f - c.fb; x = c.bx + c.kx * e; z = c.bz + c.kz * e; y = c.by + c.sb * e; dx = c.kx; dz = c.kz; }
      else {
        const t = (f - c.fa) / wide, t2 = t * t, t3 = t2 * t, h0 = 2 * t3 - 3 * t2 + 1, h1 = t3 - 2 * t2 + t, h2 = -2 * t3 + 3 * t2, h3 = t3 - t2;
        x = h0 * c.ax + h1 * wide * c.hx + h2 * c.bx + h3 * wide * c.kx; z = h0 * c.az + h1 * wide * c.hz + h2 * c.bz + h3 * wide * c.kz; y = h0 * c.ay + h2 * c.by + (h1 * c.sa + h3 * c.sb) * wide * 0.3;
        const g0 = 6 * t2 - 6 * t, g1 = 3 * t2 - 4 * t + 1, g3 = 3 * t2 - 2 * t;
        dx = g0 * (c.ax - c.bx) / wide + g1 * c.hx + g3 * c.kx; dz = g0 * (c.az - c.bz) / wide + g1 * c.hz + g3 * c.kz;
      }
    }
    if (w < 1) {
      const q = P.at(this.s0 + f, this.d, this.q);
      x = q.x + (x - q.x) * w; y = q.y + (y - q.y) * w; z = q.z + (z - q.z) * w;
      dx = Math.sin(q.h) + (dx - Math.sin(q.h)) * w; dz = Math.cos(q.h) + (dz - Math.cos(q.h)) * w;
    }
    o.x = x; o.y = y; o.z = z; o.h = Math.atan2(dx, dz);
    return o;
  }
  private cruised(f: number) { const A = this.shape; return this.more * clamp((f - A.f[A.from.join]) / (A.f[A.to.join] - A.f[A.from.join]), 0, 1); }
  /** the next `k` rings; true once it is all there */
  build(k: number) {
    const A = this.shape, n = this.n;
    for (; k > 0 && this.made <= n; k--, this.made++) {
      const i = this.made;
      if (i < n) {
        const cr = i <= A.from.join ? 0 : i >= A.to.join ? this.more : this.more * (i - A.from.join) / (A.to.join - A.from.join);
        const f = A.f[i] + cr, b = this.base(f, this.b), rx = -Math.cos(b.h), rz = Math.sin(b.h), fx = Math.sin(b.h), fz = Math.cos(b.h);
        this.px[i] = b.x + rx * A.r[i] - this.ax; this.py[i] = b.y + A.y[i]; this.pz[i] = b.z + rz * A.r[i] - this.az;
        this.ux[i] = rx * A.ur[i] + fx * A.uf[i]; this.uy[i] = A.uy[i]; this.uz[i] = rz * A.ur[i] + fz * A.uf[i];
        this.road[i] = this.s0 + f; this.high[i] = A.y[i]; this.h[i] = b.h;
        this.at[i] = i ? this.at[i - 1] + Math.hypot(this.px[i] - this.px[i - 1], this.py[i] - this.py[i - 1], this.pz[i] - this.pz[i - 1]) : 0;
      }
      if (i > 0) {                          // (the ring before: both its neighbours are there now)
        const j = i - 1, a = Math.max(0, j - 1), c = Math.min(n - 1, j + 1);
        let x = this.px[c] - this.px[a], y = this.py[c] - this.py[a], z = this.pz[c] - this.pz[a]; const L = Math.hypot(x, y, z); x /= L; y /= L; z /= L;
        this.tx[j] = x; this.ty[j] = y; this.tz[j] = z;
        const dot = this.ux[j] * x + this.uy[j] * y + this.uz[j] * z; let ux = this.ux[j] - dot * x, uy = this.uy[j] - dot * y, uz = this.uz[j] - dot * z; const U = Math.hypot(ux, uy, uz);
        ux /= U; uy /= U; uz /= U; this.ux[j] = ux; this.uy[j] = uy; this.uz[j] = uz;
      }
    }
    return this.done;
  }
  get length() { return this.at[this.n - 1]; }
  ring(l: number, near = 0) {                // the ring at or before l m
    let i = clamp(near, 0, this.n - 2);
    while (i > 0 && this.at[i] > l) i--;
    while (i < this.n - 2 && this.at[i + 1] <= l) i++;
    return i;
  }
  private hint = 0;
  /** the place `l` m along it, `u` m to the right of its middle and `o` over the deck */
  spot(l: number, u: number, over: number, s: Spot) {
    const i = this.hint = this.ring(l, this.hint), j = i + 1, L = this.at[j] - this.at[i], t = clamp((l - this.at[i]) / L, 0, 1), t2 = t * t, t3 = t2 * t;
    const a = 2 * t3 - 3 * t2 + 1, b = (t3 - 2 * t2 + t) * L, c = 1 - a, d = (t3 - t2) * L;
    let x = a * this.px[i] + b * this.tx[i] + c * this.px[j] + d * this.tx[j], y = a * this.py[i] + b * this.ty[i] + c * this.py[j] + d * this.ty[j], z = a * this.pz[i] + b * this.tz[i] + c * this.pz[j] + d * this.tz[j];
    let tx = mix(this.tx, i, t), ty = mix(this.ty, i, t), tz = mix(this.tz, i, t), ux = mix(this.ux, i, t), uy = mix(this.uy, i, t), uz = mix(this.uz, i, t), k = Math.hypot(tx, ty, tz); tx /= k; ty /= k; tz /= k;
    k = ux * tx + uy * ty + uz * tz; ux -= k * tx; uy -= k * ty; uz -= k * tz; k = Math.hypot(ux, uy, uz); ux /= k; uy /= k; uz /= k;
    // right = forward x up
    const rx = ty * uz - tz * uy, ry = tz * ux - tx * uz, rz = tx * uy - ty * ux;
    x += rx * u + ux * over; y += ry * u + uy * over; z += rz * u + uz * over;
    s.x = x + this.ax; s.y = y; s.z = z + this.az; s.tx = tx; s.ty = ty; s.tz = tz; s.ux = ux; s.uy = uy; s.uz = uz;
    s.w = this.shape.w[i] + (this.shape.w[j] - this.shape.w[i]) * t; s.s = mix(this.road, i, t); s.high = mix(this.high, i, t); s.h = mix(this.h, i, t);
    return s;
  }
  /** m along it where a share of a piece is */
  where(k: Piece, share: number) { const i = this.shape.from[k] + (this.shape.to[k] - this.shape.from[k]) * share, a = Math.floor(i), b = Math.min(this.n - 1, a + 1); return this.at[a] + (this.at[b] - this.at[a]) * (i - a); }
}
