// The other side of a Cops & Robbers round, on foot at Diamond Boulevard (owner, 2026-12-21: "make it where you have to
// step off on foot as well too"; owner-refs/briefs/cops-robbers-pov-2026-12-21.md, build plan 3 and 6). The computer
// driver parks, gets out a few seconds after you and plays the same rules on the same ground: as the Cop it jogs after
// you round the guests and lobs paint when it has a clear line; with the bag it runs for its car.
//
// Pure: no three.js, no DOM, no clock of its own (tests/foot-chase.mjs runs it on the real walk grid). Local metres.
// It only ever stands on a free cell of the walk grid (walls, tables and cars less the body's radius), and it goes round
// people: nothing it does moves, touches or splashes a guest. It never takes the stash.
export const FOOT = {
  JOG: 2.7,                    // m/s, against your 3.0
  KEEP: 5,                     // m: the Cop stops this near with you in plain sight
  REPLAN: 0.5,                 // s between plans
  // (tuning on the real lot, tests/foot-chase.mjs, 2026-12-22: the brief's 4 to 12 s to get out, 0.8 m and a ball every
  // 1.6 s came from an open sketch; here a prompt player kept the bag 100 % and hardly met the Cop. The first round ever
  // keeps the brief's 0.8 m)
  ETA0: 2, ETA1: 6,            // s after you that it gets out: its distance on the street at 16 m/s, within these
  SCATTER: 0.5, EASY: 0.8, COP_EVERY: 1, ROBBER_EVERY: 3,
  OUT_S: 0.9,                  // s to step out of its car, or back in
  HOLD_S: 1.5,                 // s a new Cop waits after the bag moved
  BODY: 0.3,                   // m, its radius; a person's is 0.26
  LOST_S: 3,                   // s with no way to you before the round goes back to the Cop at the gate
  SLOW: 0.8,
} as const;

export interface Pt { x: number; z: number }
export interface FootWorld {
  path(ax: number, az: number, bx: number, bz: number): [number, number][] | null;
  clear(ax: number, az: number, bx: number, bz: number): boolean;
  isFree(x: number, z: number): boolean;
  nearestFree(x: number, z: number): [number, number] | null;
  /** nothing solid (a wall, a fence, a truck) between the two */
  sight(ax: number, az: number, bx: number, bz: number): boolean;
}
/** what the round says this step */
export interface FootOrders {
  robber: boolean;             // the computer holds the bag
  loose: boolean; bagX: number; bagZ: number; byIt: boolean; bagT: number;   // the bag on the ground, and who popped it
  slow: boolean; fair: boolean; over: boolean;
}
/** 'drive': on its way; 'out': stepping out; 'on': on foot; 'in': getting back in; 'car': in its car with the bag */
export type FootPhase = 'drive' | 'out' | 'on' | 'in' | 'car';

export class FootBot {
  x: number; z: number; h: number;
  vx = 0; vz = 0;
  phase: FootPhase = 'drive';
  /** 0 in the car .. 1 standing at its door */
  k = 0;
  /** no way to you for LOST_S */
  lost = false;
  readonly door: Pt;
  private t = 0; private hold = 0; private next = 1.2; private lostT = 0; private plan = 0; private keepT = 0;
  private route: [number, number][] | null = null; private i = 0;
  private robber = false;
  private gx = 0; private gz = 0;
  constructor(private readonly w: FootWorld, readonly car: Pt & { face: number }, private readonly random: () => number) {
    const c = Math.cos(car.face), s = Math.sin(car.face), dx = car.x - 1.5 * c + 0.4 * s, dz = car.z + 1.5 * s + 0.4 * c;
    const p = w.nearestFree(dx, dz) ?? [dx, dz];
    this.door = { x: p[0], z: p[1] };
    this.x = car.x; this.z = car.z; this.h = car.face + Math.PI;
  }
  get speed() { return Math.hypot(this.vx, this.vz); }
  /** it can be seen, and splashed */
  get here() { return this.phase === 'on'; }
  /** how long until it could be back in its car (Drive on: when its car is on the street again) */
  away() { return this.phase === 'car' ? 0 : 2 + Math.hypot(this.x - this.door.x, this.z - this.door.z) / FOOT.JOG; }

  /** one step; true: it lobs now. `eta`: seconds after you got out that it gets out. `people`: everyone on their feet */
  step(dt: number, you: Pt, people: readonly { x: number; z: number; r: number }[], o: FootOrders, eta: number): boolean {
    this.t += dt;
    if (o.robber !== this.robber) { this.robber = o.robber; this.hold = o.robber ? 0 : FOOT.HOLD_S; this.plan = 0; }
    if (this.phase === 'drive') { if (this.t >= eta && !o.over) { this.phase = 'out'; this.k = 0; } return false; }
    if (this.phase === 'car') return false;
    if (this.phase === 'out' || this.phase === 'in') {
      const s = this.phase === 'out' ? 1 : -1;
      this.k = Math.max(0, Math.min(1, this.k + s * dt / FOOT.OUT_S));
      this.x = this.car.x + (this.door.x - this.car.x) * this.k; this.z = this.car.z + (this.door.z - this.car.z) * this.k;
      this.vx = this.vz = 0;
      if (s > 0) this.turn(Math.atan2(you.x - this.x, you.z - this.z), dt * 6);
      if (s > 0 && this.k >= 1) { this.phase = 'on'; this.plan = 0; }
      if (s < 0 && this.k <= 0) this.phase = 'car';
      return false;
    }
    this.hold = Math.max(0, this.hold - dt); this.next -= dt; this.plan -= dt;
    const dx = you.x - this.x, dz = you.z - this.z, d = Math.hypot(dx, dz);
    // where to: the bag if it may take it, its car with the bag, else you
    let stop = o.over || this.hold > 0, tx = you.x, tz = you.z;
    if (o.loose) {
      if (o.byIt || o.bagT > 3) { tx = o.bagX; tz = o.bagZ; } else stop = true;
    } else if (o.robber) {
      tx = this.door.x; tz = this.door.z;
      if (Math.hypot(tx - this.x, tz - this.z) < 0.35) { this.phase = 'in'; this.k = 1; this.vx = this.vz = 0; return false; }
    } else if (d < FOOT.KEEP + (this.keepT > 0 ? 1 : 0) && this.w.sight(this.x, this.z, you.x, you.z)) { stop = true; this.keepT = 1; }
    else this.keepT = 0;
    let wx = 0, wz = 0;
    if (!stop) {
      if (this.plan <= 0 || Math.hypot(tx - this.gx, tz - this.gz) > 3) {
        this.plan = FOOT.REPLAN; this.gx = tx; this.gz = tz; this.i = 1;
        this.route = this.w.clear(this.x, this.z, tx, tz) ? [[this.x, this.z], [tx, tz]] : this.w.path(this.x, this.z, tx, tz);
      }
      const R = this.route;
      this.lostT = R ? 0 : this.lostT + dt;
      if (this.lostT >= FOOT.LOST_S) this.lost = true;
      if (R && R.length > 1) {
        while (this.i < R.length - 1 && Math.hypot(R[this.i][0] - this.x, R[this.i][1] - this.z) < 0.3) this.i++;
        const p = R[this.i], ex = p[0] - this.x, ez = p[1] - this.z, l = Math.hypot(ex, ez), last = this.i === R.length - 1;
        if (l > 0.05) { const v = Math.min(FOOT.JOG * (o.slow ? FOOT.SLOW : 1), last ? Math.max(0.4, l * 4) : 9); wx = ex / l * v; wz = ez / l * v; }
      }
    }
    // round people: lean to the open side of anyone in the way within a metre and a half
    const sp = Math.hypot(wx, wz);
    if (sp > 0.1) {
      const fx = wx / sp, fz = wz / sp; let side = 0;
      for (let i = 0; i <= people.length; i++) {
        const q = i < people.length ? people[i] : you, ax = q.x - this.x, az = q.z - this.z, along = ax * fx + az * fz, off = ax * fz - az * fx;
        if (along < -0.2 || along > 1.6 || Math.abs(off) > 0.75) continue;
        side += (off > 0 ? -1 : 1) * (1 - along / 2) * (1 - Math.abs(off) / 1.2);
      }
      if (side) { side = Math.max(-1.3, Math.min(1.3, side * 1.3)); const nx = fx + fz * side, nz = fz - fx * side, l = Math.hypot(nx, nz); wx = nx / l * sp; wz = nz / l * sp; }
    }
    const lim = 14 * dt, ex = wx - this.vx, ez = wz - this.vz, el = Math.hypot(ex, ez), q = el > lim ? lim / el : 1;
    this.vx += ex * q; this.vz += ez * q;
    this.move(this.vx * dt, this.vz * dt, people, you, dt);
    if (this.speed > 0.4) this.turn(Math.atan2(this.vx, this.vz), dt * 9); else this.turn(Math.atan2(dx, dz), dt * 7);
    if (!o.fair || this.next > 0 || this.hold > 0 || o.over || o.loose) return false;
    this.next = (this.robber ? FOOT.ROBBER_EVERY : FOOT.COP_EVERY) * (0.7 + 0.6 * this.random());
    return true;
  }

  private gap(x: number, z: number, people: readonly { x: number; z: number; r: number }[], you: Pt) {
    let g = Math.hypot(you.x - x, you.z - z) - 2 * FOOT.BODY;
    for (let i = 0; i < people.length; i++) g = Math.min(g, Math.hypot(people[i].x - x, people[i].z - z) - people[i].r - FOOT.BODY);
    return g;
  }
  // a step that keeps to free ground and out of people: the whole step, else along one side of it, else none
  private move(dx: number, dz: number, people: readonly { x: number; z: number; r: number }[], you: Pt, dt: number) {
    const x0 = this.x, z0 = this.z, g0 = this.gap(x0, z0, people, you);
    const ok = (x: number, z: number) => { if (!this.w.isFree(x, z)) return false; const g = this.gap(x, z, people, you); return g >= 0 || g > g0; };
    let mx = 0, mz = 0;
    if (dx || dz) {
      if (ok(x0 + dx, z0 + dz)) { mx = dx; mz = dz; }
      else if (Math.abs(dx) > 1e-5 && ok(x0 + dx, z0)) mx = dx;
      else if (Math.abs(dz) > 1e-5 && ok(x0, z0 + dz)) mz = dz;
      else if (ok(x0 + dz, z0 - dx)) { mx = dz; mz = -dx; }
      else if (ok(x0 - dz, z0 + dx)) { mx = -dz; mz = dx; }
      else this.plan = Math.min(this.plan, 0.1);
    }
    // someone walked up to it: it steps out of their way
    if (this.gap(x0 + mx, z0 + mz, people, you) < 0) {
      let best = this.gap(x0 + mx, z0 + mz, people, you), bx = mx, bz = mz;
      const s = FOOT.JOG * dt;
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6, ax = Math.sin(a) * s, az = Math.cos(a) * s;
        if (!this.w.isFree(x0 + ax, z0 + az)) continue;
        const g = this.gap(x0 + ax, z0 + az, people, you);
        if (g > best) { best = g; bx = ax; bz = az; }
      }
      mx = bx; mz = bz;
    }
    this.x += mx; this.z += mz;
    this.vx = mx / dt; this.vz = mz / dt;
  }
  private turn(to: number, k: number) { const d = Math.atan2(Math.sin(to - this.h), Math.cos(to - this.h)); this.h += d * Math.min(1, k); }
}
