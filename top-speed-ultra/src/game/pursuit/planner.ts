// The Autopilot's eyes and judgement (owner-refs/briefs/pursuit-drops-2026-12-21.md section 1): given the road ahead, everything
// moving or lying on it and the car's own state, the line to drive for the next five and a half seconds.
//
// The game's Auto-drive (Game.autopilot) follows a lane, looks at the car in front and changes one lane when it is clear: at
// 200 mph it would brake for every car. This one plans the whole way through:
//   1. where everything will be. Each car is run forward along the road (its speed, its braking, the lane change it has
//      signalled), so a gap that is not there yet but will be is a gap, and one that is closing is not.
//   2. how fast. The car's own motion is run forward flat out, held to what the bends ahead allow. If no way through exists
//      at that speed, the same with a lift, a touch of brake, a hard brake, and last following the car in front.
//   3. which gaps. Every way across the road (a foot at a time, its sideways speed included) is priced a quarter second at a
//      time, and the cheapest chain of them is found exactly (dynamic programming: about 60,000 steps, under a millisecond).
//      Free road ahead is worth most; passing close is worth a little, a needless swerve costs a little.
//   4. the line itself. That chain is then pulled tight like a string through the gaps it chose, so the car starts each move
//      early, sweeps once and passes corners close, the way a very good driver does, and never jerks from lane to lane.
//   5. checked. The finished line is measured against every car again; if it is not clear, the next speed is tried.
// No three.js, no allocation after construction, nothing random: tests/pursuit-autopilot.mjs drives it for hours in Node.
//
// The frame: `s` metres along the road from the car, `d` metres to the right of the road's middle, `t` seconds from now.
import { clamp } from '../util';
import type { Path, RoadPoint } from '../world/Path';
import { LANE_W } from '../world/Path';
import { DROPS } from './drops-table';

const P = DROPS.autopilot.plan;
const MAXO = 64;                                   // things in the way, at most
export const H = 0.125, N = 44;                    // the line: a point every H s, N of them (5.5 s)
const F = 2, K = N / F, DT = H * F;                // the search: a step every DT s, K of them
const CELL = LANE_W / 12;                          // ... across the road in twelfths of a lane (0.305 m)
const VM = 4, NV = 2 * VM + 1, UM = 2;             // sideways speed in cells a step (1.22 m/s each), and how much a step may change it
const MAXJ = 200, BLOCK = 1e6, BIG = 1e9;
const MAXE = MAXO * 14;
const FOLLOW = P.speeds.findIndex((s) => s.follow > 0);
/** a car on another road is given by where it will be at these moments (s): addAlong */
export const KNOTS = [0, 0.6, 1.2, 2, 3, 4.4];
const VL = 100, VSTEP = 10;                        // the speed the road allows, sampled every 10 m for 1 km
// the room wanted beside something at the line's step `f`: all of it from a second on, little of it now (the car is where it is)
const room = (m: number, f: number) => m * Math.min(1, 0.15 + f * H * 0.95);

/** what the line is wanted for, now */
export interface Wish {
  /** the player leans: -1 left, 1 right, 0 not */
  lean: number;
  /** seconds until the wheel goes back to the player: the line must end straight, in a lane that stays clear */
  left: number;
  /** gems worth passing through, at stations of the road; `at`: the car's own */
  gems: { s: number; d: number }[];
  at: number;
}

/** the road's bend at `s`, over `r` m either side: the map's own samples wander by a few feet from one to the next, which at 200 mph
 *  would be a hand shaking the wheel */
export function sweep(path: Path, s: number, r: number, tmp: RoadPoint) {
  const a = clamp(s - r, 0, path.len), b = clamp(s + r, 0, path.len), h = path.sample(b, tmp).h;
  return b - a > 1 ? (h - path.sample(a, tmp).h) / (b - a) : 0;
}

export class Planner {
  // the road in this frame: its usable width and lanes at the car
  dMin = 0; dMax = 0; lanes = 1; lane0 = 0;        // (lane0: the middle of the leftmost lane that is ours)
  kap = new Float32Array(VL + 1);                  // the road's curve ahead, every VSTEP m
  vmax = new Float32Array(VL + 1);                 // and the speed it allows
  // the obstacles
  n = 0;
  private os = new Float32Array(MAXO); private ov = new Float32Array(MAXO); private oa = new Float32Array(MAXO);
  private oF = new Float32Array(MAXO); private oT = new Float32Array(MAXO); private oP = new Float32Array(MAXO); private oR = new Float32Array(MAXO); private oW8 = new Float32Array(MAXO);
  private okn = new Int8Array(MAXO); private okS = new Float32Array(MAXO * KNOTS.length); private okD = new Float32Array(MAXO * KNOTS.length);
  private oVd = new Float32Array(MAXO); private ol = new Float32Array(MAXO); private ow = new Float32Array(MAXO); private flat = new Uint8Array(MAXO);
  // the profile being tried
  private ps = new Float32Array(N + 1); private pv = new Float32Array(N + 1);
  // where the road is taken: entry e blocks d within `eW` of `eC` during the line's interval `eF` (thing `eI`)
  private ne = 0; private eF = new Uint8Array(MAXE); private eI = new Uint8Array(MAXE); private eC = new Float32Array(MAXE); private eW = new Float32Array(MAXE); private eX = new Uint8Array(MAXE);
  // the search
  private J = 0;
  private base = new Float32Array(MAXJ); private rest = new Float32Array(MAXJ); private cost = new Float32Array(K * MAXJ); private end = new Float32Array(MAXJ);
  private cur = new Float32Array(MAXJ * NV); private nxt = new Float32Array(MAXJ * NV); private from = new Int8Array(K * MAXJ * NV);
  private way = new Float32Array(K + 1);
  private kEnd = K; private until = 99;            // from this step on the line holds its lane; what is in the way later than this is the player's
  // the string
  private x = new Float32Array(N + 1); private lo = new Float32Array(N + 1); private hi = new Float32Array(N + 1); private aim = new Float32Array(N + 1); private tug = new Float32Array(N + 1);
  private m0 = new Float64Array(N + 1); private m1 = new Float64Array(N + 1); private m2 = new Float64Array(N + 1); private m3 = new Float64Array(N + 1);
  private rhs = new Float64Array(N + 1); private z = new Float64Array(N + 1); private w = new Float64Array(N + 1); private y = new Float64Array(N + 1);
  private spareX = new Float32Array(N + 1);
  private bend = new Float32Array(N + 1);          // the bend's own sideways pull along the way (m/s2, + to the left)

  /** the plan in force: the line (d at each H s), how far along it the car is by then and how fast */
  private ad0 = 0;                                 // the car's own sideways push as the plan began
  readonly d = new Float32Array(N + 1); readonly s = new Float32Array(N + 1); readonly v = new Float32Array(N + 1);
  ready = false;
  lag = 0.26;                                      // s the car's path follows its wheel by (Autopilot.lag)
  private short = 0;                               // what the finished line lacks in room or grip (under 0: it will not do)
  hands = true;                                    // it is this car's driver (false: only the hand on the wheel, the pedals are the player's)
  profile = 0;                                     // which speed it took (0 flat out ... FOLLOW behind somebody)
  gap = 9;                                         // the closest it passes anything (m, side to side)
  price = 0;
  plans = 0; tries = 0; pulls = 0;                 // (tests) how many, how many speeds were tried, how often the string was pulled

  private rp: RoadPoint = { x: 0, y: 0, z: 0, h: 0, k: 0, slope: 0 };

  // ------------------------------------------------------------------------------------------------- the situation
  /** the road: `at` gives its curve at a station ahead (m from the car) */
  road(dMin: number, dMax: number, lane0: number, lanes: number, curve: (ahead: number) => number, vTop: number) {
    this.dMin = dMin; this.dMax = dMax; this.lane0 = lane0; this.lanes = lanes;
    const { kap, vmax } = this;
    for (let i = 0; i <= VL; i++) { kap[i] = curve(i * VSTEP); vmax[i] = Math.min(vTop, Math.sqrt(P.bend / Math.max(1e-6, Math.abs(kap[i])))); }
    for (let i = VL - 1; i >= 0; i--) vmax[i] = Math.min(vmax[i], Math.sqrt(vmax[i + 1] * vmax[i + 1] + 2 * P.slow * VSTEP));
    this.n = 0;
  }
  /** one road for the whole way: a freeway's carriageway */
  carriageway(path: Path, s: number, vTop: number) {
    this.road(path.edgeL + P.edge, path.edgeR - P.edge, path.laneCenter(0), path.lanes, (a) => sweep(path, s + a, P.sweep, this.rp), vTop);
  }
  /** something ahead or beside: its middle `s` m ahead and at `d`; its speed along the road, its braking or pulling, half its
   *  length and width; a lane change under way (`to`, how far through 0..1, the seconds before it moves, its length in seconds)
   *  or a plain sideways speed. `lying`: it lies on the road (a spike strip): nothing to pass close to */
  add(s: number, d: number, v: number, a: number, hl: number, hw: number, to = d, through = 0, wait = 0, takes = 0, vd = 0, lying = false) {
    if (this.n >= MAXO) return;
    const i = this.n++;
    this.os[i] = s; this.ov[i] = v; this.oa[i] = a; this.ol[i] = hl; this.ow[i] = hw; this.flat[i] = lying ? 1 : 0;
    this.oF[i] = d; this.oT[i] = to; this.oP[i] = through; this.oW8[i] = wait; this.oR[i] = takes > 0 ? 1 / takes : 0; this.oVd[i] = vd;
    this.okn[i] = 0;
  }
  /** a car another road is bringing onto this one, or taking off it: its place in this road's frame at each of KNOTS */
  addAlong(s: ArrayLike<number>, d: ArrayLike<number>, hl: number, hw: number) {
    if (this.n >= MAXO) return;
    const i = this.n, m = KNOTS.length;
    this.add(s[0], d[0], (s[1] - s[0]) / KNOTS[1], 0, hl, hw);
    for (let j = 0; j < m; j++) { this.okS[i * m + j] = s[j]; this.okD[i * m + j] = d[j]; }
    this.okn[i] = 1;
  }
  private knot(a: Float32Array, i: number, t: number) {
    const m = KNOTS.length;
    let j = 0;
    while (j < m - 2 && t > KNOTS[j + 1]) j++;
    return a[i * m + j] + ((a[i * m + j + 1] - a[i * m + j]) * (t - KNOTS[j])) / (KNOTS[j + 1] - KNOTS[j]);
  }
  private alongOf(i: number, t: number) {
    if (this.okn[i]) return this.knot(this.okS, i, t);
    const a = this.oa[i], v = this.ov[i];
    if (a >= 0) { const u = Math.min(t, 1); return this.os[i] + v * t + a * u * (t - u / 2); }     // pulls for a second, then holds
    const stop = Math.min(P.lookBrake, -v / a), u = Math.min(t, stop);                              // brakes for a while, or to a stop
    return this.os[i] + v * u + 0.5 * a * u * u + Math.max(0, v + a * stop) * (t - u);
  }
  private sideOf(i: number, t: number) {
    if (this.okn[i]) return this.knot(this.okD, i, t);
    const r = this.oR[i];
    if (!r) return this.oF[i] + this.oVd[i] * Math.min(t, P.lookSide);
    const a = clamp(this.oP[i], 0, 1), b = clamp(this.oP[i] + Math.max(0, t - this.oW8[i]) * r, 0, 1), sm = (x: number) => x * x * (3 - 2 * x);
    // (oF is where it is now: from there on by the rest of its curve)
    const left = 1 - sm(a);
    return left < 1e-3 ? this.oT[i] : this.oF[i] + (this.oT[i] - this.oF[i]) * ((sm(b) - sm(a)) / left);
  }
  private speedOf(i: number, t: number) { const a = this.oa[i]; return Math.max(0, this.ov[i] + a * Math.min(t, a >= 0 ? 1 : P.lookBrake)); }

  // ------------------------------------------------------------------------------------------------- the plan
  /** plan from here: the car at `d0` moving sideways at `vd0` with `ad0`, `v0` along the road, `pull(v, t)` its acceleration flat
   *  out, `t` s from now. `mine`: half its length and width. Returns whether a clear line was found (if not, the best brake it has) */
  plan(d0: number, vd0: number, ad0: number, v0: number, pull: (v: number, t: number) => number, hl: number, hw: number, wish: Wish, age = -1) {
    this.plans++;
    this.kEnd = clamp(Math.floor((wish.left - P.quiet) / DT), 0, K); this.until = wish.left + P.after;
    const lead = this.leadSpeed(d0, hl, hw), B = P.speeds.length - 1;
    this.ad0 = ad0; this.best = BIG; this.doubt = P.doubt;
    // (with the hand-over in sight nobody's lean starts another move)
    const calm = this.calm; calm.left = wish.left; calm.at = wish.at;
    let w = wish.lean && wish.left < P.settleLean ? calm : wish;
    this.columns(d0, w);
    for (let p = 0; p < P.speeds.length; p++) {
      if (this.best <= P.speeds[p].fee) break;                   // no slower one can be cheaper
      this.attempt(p, lead, P.speeds[p].fee, d0, vd0, ad0, v0, pull, hl, hw, w);
    }
    // nothing, with the player's wishes: once more without them
    if (this.best >= BIG && (w.lean || w.gems.length)) {
      w = calm; this.columns(d0, w);
      for (let p = 0; p <= B && this.best >= BIG; p++) this.attempt(p, lead, P.speeds[p].fee, d0, vd0, ad0, v0, pull, hl, hw, w);
    }
    // nor so: past the hand-over the way may go on to another lane (`string`)
    if (this.best >= BIG && this.kEnd < K && this.anyLying()) {
      this.on = true;
      for (let p = 0; p <= B && this.best >= BIG; p++) this.attempt(p, lead, P.speeds[p].fee, d0, vd0, ad0, v0, pull, hl, hw, w);
      this.on = false;
    }
    // the way it was already on may still be good: what looked safe from further off is not given up for a doubt
    this.doubt = P.sure;
    if (this.best >= BIG && age >= 0 && this.ready) {
      const o = this.old, s0 = this.at(age, o).s;
      for (let i = 0; i <= N; i++) { this.at(age + i * H, o); this.x[i] = o.d; this.ps[i] = o.s - s0; this.pv[i] = o.v; }
      for (let i = 1, a = age / H; i <= N; i++) if (i + a > N) { this.x[i] = this.x[i - 1]; this.pv[i] = this.pv[i - 1]; this.ps[i] = this.ps[i - 1] + this.pv[i] * H; }
      this.bends(); this.blocks(hl, hw);
      const g = this.check();
      if (this.short + P.least > P.hair) { this.best = P.speeds[FOLLOW].fee; this.keep(this.profile, g, this.best); }
    }
    // still nothing: fall in behind somebody, whoever it is, and go through where he goes (the only open lane past a strip is often his)
    for (let i = 0; i < this.n && this.best >= BIG; i++) {
      if (this.flat[i] || this.os[i] < -12 || this.os[i] > P.joinIn || this.ov[i] > v0 - 1.5) continue;
      let had = false;
      for (let j = 0; j < i; j++) if (!this.flat[j] && this.os[j] > -12 && this.os[j] < P.joinIn && Math.abs(this.ov[j] - this.ov[i]) < 1.5) had = true;
      if (!had) this.attempt(FOLLOW, this.ov[i], P.speeds[FOLLOW].fee, d0, vd0, ad0, v0, pull, hl, hw, w, P.speeds[B].lift);
    }
    const found = this.best < BIG;
    if (!found) {
      // nothing is clear at any speed: brake hard, along the least bad way across or straight on, whichever stays clear longer
      const p = P.speeds.length - 1, { x } = this;
      this.motion(p, v0, pull, 0); this.blocks(hl, hw); this.price1(w, true);
      this.search(d0, vd0); this.string(d0, vd0, ad0);
      const across = this.free();
      for (let i = 0; i <= N; i++) this.spareX[i] = x[i];
      for (let i = 0; i <= N; i++) x[i] = clamp(d0 + vd0 * 0.35 * (1 - Math.exp((-i * H) / 0.35)), this.dMin, this.dMax);
      if (this.free() < across) for (let i = 0; i <= N; i++) x[i] = this.spareX[i];
      this.keep(p, this.check(), BLOCK);
    }
    this.ready = true;
    return found;
  }
  // one speed tried: the cheapest way at it, pulled tight and checked; kept if it is the best yet
  private attempt(p: number, lead: number, fee: number, d0: number, vd0: number, ad0: number, v0: number, pull: (v: number, t: number) => number, hl: number, hw: number, wish: Wish, lift = P.speeds[p].lift) {
    this.tries++;
    this.motion(p, v0, pull, lead, lift);
    this.blocks(hl, hw);
    this.price1(wish);
    const c = this.search(d0, vd0);
    if (c >= BLOCK) return;
    this.string(d0, vd0, ad0, this.on);
    const g = this.check(), total = c + fee;
    if (this.short >= 0 && total < this.best) { this.best = total; this.keep(p, g, total); }
  }
  private old = { d: 0, vd: 0, ad: 0, jd: 0, v: 0, s: 0 };
  private on = false;
  private anyLying() { for (let i = 0; i < this.n; i++) if (this.flat[i]) return true; return false; }
  private best = BIG; private doubt = P.doubt;
  private readonly calm: Wish = { lean: 0, left: 0, gems: [], at: 0 };      // the ride with nobody asking for anything
  private keep(p: number, g: number, c: number) {
    for (let i = 0; i <= N; i++) { this.d[i] = this.x[i]; this.s[i] = this.ps[i]; this.v[i] = this.pv[i]; }
    this.profile = p; this.gap = g; this.price = c;
  }
  // the slowest thing within reach ahead of the car (what following means)
  private leadSpeed(d0: number, hl: number, hw: number) {
    let near = 1e9, v = 0;
    for (let i = 0; i < this.n; i++) {
      const s = this.os[i] - this.ol[i] - hl;
      if (this.flat[i] || s < 0 || s > near || Math.abs(this.sideOf(i, 1) - d0) > this.ow[i] + hw + 1.2) continue;
      near = s; v = this.ov[i];
    }
    return near < 1e9 ? v : 30;
  }
  // the car's own motion at speed `p` of the table
  private motion(p: number, v0: number, pull: (v: number, t: number) => number, lead: number, lift = P.speeds[p].lift) {
    const { secs, follow } = P.speeds[p], { ps, pv, vmax } = this;
    ps[0] = 0; pv[0] = v0;
    for (let i = 0; i < N; i++) {
      const v = pv[i], t = i * H, g = Math.min(VL - 1, ps[i] / VSTEP), k = g | 0;
      let a = t < secs ? -lift : pull(v, t);
      if (follow && v > lead - follow) a = Math.min(a, clamp((lead - follow - v) / 0.4, -lift, 2));
      // (given back in a bend, a car that is at its tyres there would be crooked: it has eased for it by then)
      if (this.hands && t > this.until - P.after - P.handSoon) { const v2 = P.handBend / Math.max(1e-6, Math.abs(this.kap[k])); if (v * v > v2) a = Math.min(a, Math.max(-P.handSlow, (Math.sqrt(v2) - v) / H)); }
      let v1 = Math.max(0, v + a * H);
      const cap = vmax[k] + (vmax[k + 1] - vmax[k]) * (g - k);
      if (v1 > cap) v1 = Math.max(cap, v - P.hard * H);
      pv[i + 1] = v1; ps[i + 1] = ps[i] + (v + v1) * 0.5 * H;
    }
    this.bends();
  }
  private bends() {
    const { ps, pv } = this;
    for (let i = 0; i <= N; i++) { const g = Math.min(VL - 1e-3, ps[i] / VSTEP), k = g | 0; this.bend[i] = (this.kap[k] + (this.kap[k + 1] - this.kap[k]) * (g - k)) * pv[i] * pv[i]; }
  }
  // which parts of the road are taken, and when
  private blocks(hl: number, hw: number) {
    const { ps, pv } = this;
    this.ne = 0;
    for (let i = 0; i < this.n; i++) {
      const reach0 = this.ol[i] + hl + P.nose, flat = this.flat[i];
      let r0 = this.alongOf(i, 0) - ps[0], d0 = this.sideOf(i, 0);
      for (let f = 0; f < N && f * H < this.until; f++) {
        const t = (f + 1) * H, r1 = this.alongOf(i, t) - ps[f + 1], d1 = this.sideOf(i, t);
        const reach = reach0 + this.doubt * t * t * (flat ? 0 : 1);
        if ((r0 < reach && r0 > -reach) || (r1 < reach && r1 > -reach) || r0 * r1 < 0) {
          if (this.ne < MAXE) {
            const e = this.ne++;
            this.eF[e] = f; this.eI[e] = i; this.eC[e] = (d0 + d1) / 2; this.eW[e] = this.ow[i] + hw + Math.abs(d1 - d0) / 2;
            // passed close by here (once): the moment the two are level, and quick enough to be felt
            this.eX[e] = !flat && r0 > 0 && r1 <= 0 && pv[f] - this.speedOf(i, t) > P.brush ? 1 : 0;
          }
        }
        r0 = r1; d0 = d1;
      }
    }
  }
  // the price of being at each place across the road that does not change with time
  private columns(d0: number, wish: Wish) {
    const J = this.J = clamp(Math.floor((this.dMax - this.dMin) / CELL) + 1, 1, MAXJ);
    for (let j = 0; j < J; j++) {
      const d = this.dMin + j * CELL, l = (d - this.lane0) / LANE_W, off = Math.abs(l - Math.round(l));       // lanes from the nearest lane's middle
      let c = P.middle * off * off * 4;
      if (l < 0.5) c += P.farLeft;                                 // the free ride: spikes live there
      if (wish.lean) c -= P.lean * wish.lean * clamp((d - d0) / LANE_W, -1.3, 1.3);
      this.base[j] = c; this.rest[j] = P.settle * off * off * 4;
    }
  }
  private price1(wish: Wish, last = false) {
    const { J, base, rest, cost, ps, dMin, kEnd } = this;
    for (let k = 0; k < K; k++) for (let j = 0; j < J; j++) cost[k * MAXJ + j] = k >= kEnd ? base[j] + rest[j] : base[j];
    const cell = (d: number) => Math.round((d - dMin) / CELL);
    for (const g of wish.gems) {
      const a = g.s - wish.at;
      if (a <= 0) continue;
      for (let k = 0; k < K; k++) if (ps[k * F] < a && ps[(k + 1) * F] >= a) {
        for (let j = Math.max(0, cell(g.d - P.gemReach)), b = Math.min(J - 1, cell(g.d + P.gemReach)); j <= b; j++) cost[k * MAXJ + j] -= P.gem;
        break;
      }
    }
    for (let e = 0; e < this.ne; e++) {
      const k = (this.eF[e] / F) | 0, c = this.eC[e], w = this.eW[e] + (last ? 0 : room(P.side, this.eF[e])), lying = this.flat[this.eI[e]];
      const j0 = Math.max(0, cell(c - w - P.shy)), j1 = Math.min(J - 1, cell(c + w + P.shy));
      for (let j = j0; j <= j1; j++) {
        const o = Math.abs(dMin + j * CELL - c) - w, q = k * MAXJ + j;
        if (o < 0) cost[q] = last ? cost[q] + 200 - 40 * Math.min(4, -o) : BLOCK;
        else if (!lying && cost[q] < BLOCK) cost[q] += this.eX[e] && o < P.close ? -P.thrill : P.shyFee * (1 - o / P.shy) * 0.5;
      }
    }
    // the end: a lane that stays free after the plan runs out is worth more than one that ends behind a truck
    // (with the hand-over in sight: a lane that stays free from the moment the player has the car)
    const nE = kEnd === K ? N : clamp(Math.round(wish.left / H), 0, N), vN = this.pv[nE], T = nE * H;
    for (let j = 0; j < J; j++) this.end[j] = 0;
    for (let i = 0; i < this.n; i++) {
      // (a SWAT wall's lane is no lane to end in from further off: nobody gets the car back with one coming up in it)
      const wall = this.flat[i] && this.ol[i] > 5, need = P.clear + (wall ? P.wall : 0);
      const rel = this.alongOf(i, T) - ps[nE] - this.ol[i] - 2.4, dv = vN - this.speedOf(i, T);
      if (rel < 0 || (dv <= 1 && rel > 12)) continue;
      const free = rel / Math.max(1, dv), c = this.sideOf(i, T), w = this.ow[i] + 1 + P.side;
      if (free >= need) continue;
      const fee = P.shut * (1 - free / need) * (wall ? P.wallFee : 1 - free / need);
      for (let j = Math.max(0, cell(c - w)), b = Math.min(J - 1, cell(c + w)); j <= b; j++) this.end[j] = Math.max(this.end[j], fee);
    }
  }
  // the cheapest way across, exactly: over place and sideways speed, a quarter second at a time
  private search(d0: number, vd0: number) {
    const { J, cost, from, way, dMin, kEnd, bend } = this, PUSH = CELL / (DT * DT);
    let cur = this.cur, nxt = this.nxt;
    cur.fill(BIG, 0, J * NV);
    const j0 = clamp(Math.round((d0 - dMin) / CELL), 0, J - 1), w0 = clamp(Math.round((vd0 * DT) / CELL), -VM, VM);
    cur[j0 * NV + w0 + VM] = 0;
    for (let k = 0; k < K; k++) {
      nxt.fill(BIG, 0, J * NV);
      // a push the tyres have not got left in this bend is no push (outwards the bend helps, inwards it is in the way)
      const g = bend[k * F + 1];
      let uL = -UM, uR = UM;
      while (uL < 0 && g - uL * PUSH > P.grip) uL++;
      while (uR > 0 && g - uR * PUSH < -P.grip) uR--;
      const row = k * MAXJ, back = k * MAXJ * NV, push = k >= kEnd ? P.push * P.still : P.push, slide = k >= kEnd ? P.slide * P.still : P.slide;
      for (let j = 0; j < J; j++) for (let w = -VM; w <= VM; w++) {
        const c0 = cur[j * NV + w + VM];
        if (c0 >= BLOCK) continue;
        for (let u = uL; u <= uR; u++) {
          const w1 = w + u;
          if (w1 < -VM || w1 > VM) continue;
          const j1 = j + w1;
          if (j1 < 0 || j1 >= J) continue;
          const a = cost[row + j], b = cost[row + j1];
          if (b >= BLOCK || a >= BLOCK || ((w1 > 1 || w1 < -1) && cost[row + ((j + j1) >> 1)] >= BLOCK)) continue;
          const c = c0 + (a + b) * 0.5 + push * u * u + slide * (w1 < 0 ? -w1 : w1), q = j1 * NV + w1 + VM;
          if (c < nxt[q]) { nxt[q] = c; from[back + q] = u; }
        }
      }
      const t = cur; cur = nxt; nxt = t;
    }
    let best = BIG, bj = -1, bw = 0;
    for (let j = 0; j < J; j++) for (let w = -VM; w <= VM; w++) {
      const c = cur[j * NV + w + VM] + this.end[j] + P.stray * w * w;
      if (c < best) { best = c; bj = j; bw = w; }
    }
    if (bj < 0 || best >= BLOCK) return BLOCK;
    for (let k = K; k > 0; k--) {
      way[k] = dMin + bj * CELL;
      const u = from[(k - 1) * MAXJ * NV + bj * NV + bw + VM];
      bj -= bw; bw -= u;
    }
    way[0] = dMin + bj * CELL;
    return best;
  }
  // the way found, pulled tight: the smoothest line that stays on the same side of everything
  private string(d0: number, vd0: number, ad0: number, on = false) {
    const { x, lo, hi, aim, tug, way } = this, last = this.kEnd < K ? this.lane0 + LANE_W * clamp(Math.round((way[K] - this.lane0) / LANE_W), 0, this.lanes - 1) : 0;
    for (let i = 0; i <= N; i++) {
      const k = Math.min(K - 1, (i / F) | 0), u = i / F - k;
      aim[i] = x[i] = way[k] + (way[k + 1] - way[k]) * u; tug[i] = P.pull;
      lo[i] = this.dMin; hi[i] = this.dMax;
    }
    for (let e = 0; e < this.ne; e++) {
      const f = this.eF[e], c = this.eC[e], w = this.eW[e] + room(P.pass, f), right = aim[f] + aim[f + 1] > 2 * c;
      for (let i = f; i <= f + 1; i++) if (right) { if (c + w > lo[i]) lo[i] = c + w; } else if (c - w < hi[i]) hi[i] = c - w;
    }
    // no bound asks for more than the car could do from how it is moving now (it may start off the lanes, or close beside somebody)
    for (let i = 0; i <= N; i++) {
      const t = i * H, m = d0 + vd0 * t, r = 0.5 * P.first * t * t;
      if (lo[i] > m + r) lo[i] = m + r;
      if (hi[i] < m - r) hi[i] = m - r;
    }
    // where the way found passes somebody close, the line does too, at the moment the two are level
    for (let e = 0; e < this.ne; e++) if (this.eX[e]) {
      const f = this.eF[e], c = this.eC[e], w = this.eW[e] + P.pass, m = (aim[f] + aim[f + 1]) / 2 - c, o = Math.abs(m) - w;
      if (o < P.close) { aim[f] = aim[f + 1] = c + Math.sign(m) * (w + P.graze); tug[f] = tug[f + 1] = P.grip2; }
    }
    // the last stretch before the hand-over: the middle of its lane. `on`: that would not do, the way found has to move on even then
    // (another strip a few seconds later: pulled to the far one's lane from the start it could not pass the near one): of each it is in
    if (this.kEnd < K) for (let i = this.kEnd * F; i <= N; i++) {
      const lane = !on ? last : this.lane0 + LANE_W * clamp(Math.round((aim[i] - this.lane0) / LANE_W), 0, this.lanes - 1);
      if (!on || Math.abs(aim[i] - lane) < P.homeIn) { aim[i] = lane; tug[i] = P.home; }
    }
    for (let i = 0; i <= N; i++) if (lo[i] > hi[i]) lo[i] = hi[i] = (lo[i] + hi[i]) / 2;
    this.tighten(d0, vd0, ad0);
  }
  // The smoothest line between the bounds: least change of sideways push (what a passenger feels), then least push, held gently to
  // the way found. A small quadratic problem with one bound a point: its matrix has three bands beside the middle one, so it is
  // factored once and solved a few dozen times while the bounds settle (ADMM), some 30,000 multiplications in all.
  private tighten(d0: number, vd0: number, ad0: number) {
    const { x, lo, hi, aim, tug, m0, m1, m2, m3, rhs, z, w, y } = this, R = P.rho, A = P.even, B = P.jerk;
    for (let i = 0; i <= N; i++) { m0[i] = tug[i] + R; m1[i] = m2[i] = m3[i] = 0; rhs[i] = tug[i] * aim[i]; }
    // (each squared difference adds its own small square to the matrix)
    for (let i = 1; i < N; i++) { m0[i - 1] += A; m0[i] += 4 * A; m0[i + 1] += A; m1[i - 1] -= 2 * A; m1[i] -= 2 * A; m2[i - 1] += A; }
    for (let i = 0; i + 3 <= N; i++) {
      m0[i] += B; m0[i + 1] += 9 * B; m0[i + 2] += 9 * B; m0[i + 3] += B;
      m1[i] -= 3 * B; m1[i + 1] -= 9 * B; m1[i + 2] -= 3 * B; m2[i] += 3 * B; m2[i + 1] += 3 * B; m3[i] -= B;
    }
    // it starts as the car is moving now: its place, its sideways speed, its push
    const p0 = d0, p1 = d0 + vd0 * H + 0.5 * ad0 * H * H, a0 = ad0 * H * H;
    m0[0] += P.start; rhs[0] += P.start * p0; m0[1] += P.start; rhs[1] += P.start * p1;
    m0[0] += B; m0[1] += 4 * B; m0[2] += B; m1[0] -= 2 * B; m1[1] -= 2 * B; m2[0] += B;       // (x2 - 2 x1 + x0 - a0)^2
    rhs[0] += B * a0; rhs[1] -= 2 * B * a0; rhs[2] += B * a0;
    m0[N] += P.start * 0.02; m0[N - 1] += P.start * 0.02; m1[N - 1] -= P.start * 0.02;          // and ends without drifting
    lo[0] = lo[1] = -1e6; hi[0] = hi[1] = 1e6;
    // factor: L D L' in place (m0 the middle, m1..m3 the bands under it)
    for (let i = 0; i <= N; i++) {
      const d = m0[i], a = m1[i], b = m2[i], c = m3[i];
      if (i + 1 <= N) { const l = a / d; m0[i + 1] -= l * a; m1[i + 1] -= l * b; m2[i + 1] -= l * c; m1[i] = l; }
      if (i + 2 <= N) { const l = b / d; m0[i + 2] -= l * b; m1[i + 2] -= l * c; m2[i] = l; }
      if (i + 3 <= N) { const l = c / d; m0[i + 3] -= l * c; m3[i] = l; }
    }
    for (let i = 0; i <= N; i++) { z[i] = x[i] < lo[i] ? lo[i] : x[i] > hi[i] ? hi[i] : x[i]; w[i] = 0; }
    for (let r = 0; r < P.rounds; r++) {
      for (let i = 0; i <= N; i++) y[i] = rhs[i] + R * (z[i] - w[i]);
      for (let i = 0; i < N; i++) { const v = y[i]; y[i + 1] -= m1[i] * v; if (i + 2 <= N) y[i + 2] -= m2[i] * v; if (i + 3 <= N) y[i + 3] -= m3[i] * v; }
      for (let i = 0; i <= N; i++) y[i] /= m0[i];
      for (let i = N - 1; i >= 0; i--) { let v = y[i] - m1[i] * y[i + 1]; if (i + 2 <= N) v -= m2[i] * y[i + 2]; if (i + 3 <= N) v -= m3[i] * y[i + 3]; y[i] = v; }
      let move = 0;
      for (let i = 0; i <= N; i++) { const q = y[i] + w[i], v = q < lo[i] ? lo[i] : q > hi[i] ? hi[i] : q, m = Math.abs(v - z[i]) + Math.abs(y[i] - v); if (m > move) move = m; z[i] = v; w[i] = q - v; }
      this.pulls++;
      if (move < 0.004) break;
    }
    for (let i = 0; i <= N; i++) x[i] = y[i];
  }
  // the line's first step that touches something (N: none)
  private free() {
    let f = N;
    for (let e = 0; e < this.ne; e++) if (this.eF[e] < f && Math.abs((this.x[this.eF[e]] + this.x[this.eF[e] + 1]) / 2 - this.eC[e]) < this.eW[e] + 0.1) f = this.eF[e];
    return f;
  }
  // the closest the finished line comes to anything (m, side to side); under P.least it will not do. A line that would need
  // more grip than the car keeps for this counts as none
  private check() {
    const { x } = this;
    let g = 9, short = 9;
    for (let e = 0; e < this.ne; e++) {
      const f = this.eF[e], near = Math.min(Math.abs(x[f] - this.eC[e]), Math.abs(x[f + 1] - this.eC[e])), cross = (x[f] - this.eC[e]) * (x[f + 1] - this.eC[e]) < 0;
      const o = (cross ? 0 : near) - this.eW[e];
      if (o < g) g = o;
      if (o - room(P.least, f) < short) short = o - room(P.least, f);
    }
    this.short = short;
    // (a move that only just fits is not planned for later: by then it would not fit)
    // (what the wheel is asked for: the push, and the turning in early for its change)
    let a = this.ad0;
    for (let i = 1; i < N; i++) {
      const b = (x[i + 1] - 2 * x[i] + x[i - 1]) / (H * H);
      if (Math.abs(this.bend[i] - b - (this.lag * (b - a)) / H) > (this.doubt < P.doubt || i * H < 0.8 ? P.limit : P.later)) this.short = Math.min(short, -1);
      a = b;
    }
    return g;
  }

  // ------------------------------------------------------------------------------------------------- reading it
  /** the line at `t` seconds into the plan: place, sideways speed and acceleration, into `out` */
  at(t: number, out: { d: number; vd: number; ad: number; jd: number; v: number; s: number }) {
    const f = clamp(t / H, 0, N - 1e-3), i = f | 0, u = f - i, { d, s, v } = this;
    // a smooth curve through the points (uniform cubic B-spline of the second differences: place, speed and push all continuous)
    const p1 = d[i], p2 = d[i + 1];
    const a1 = i ? (d[i - 1] - 2 * p1 + p2) / (H * H) : this.ad0, a2 = i + 2 <= N ? (p1 - 2 * p2 + d[i + 2]) / (H * H) : 0;
    out.ad = a1 + (a2 - a1) * u; out.jd = (a2 - a1) / H;
    out.vd = (p2 - p1) / H + (H / 6) * ((-3 * (1 - u) * (1 - u) + 1) * a1 + (3 * u * u - 1) * a2);
    out.d = p1 + (p2 - p1) * u + ((H * H) / 6) * (((1 - u) * (1 - u) * (1 - u) - (1 - u)) * a1 + (u * u * u - u) * a2);
    out.v = v[i] + (v[i + 1] - v[i]) * u; out.s = s[i] + (s[i + 1] - s[i]) * u;
    return out;
  }
  /** (tests) seconds until the line's lane is shut ahead, from its end */
  get reachS() { return this.s[N]; }
}
