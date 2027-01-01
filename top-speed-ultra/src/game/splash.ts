// Cops & Robbers' paint (owner, 2026-12-21: "a pov type of video game pursuit ... the gun isn't actually a gun";
// owner-refs/briefs/cops-robbers-pov-2026-12-21.md). Both sides lob slow, glowing paint balls from a padded mitt. Three
// splashes on the Robber pop the cash bag loose; grab it and the roles flip. A splashed Cop slows down for a moment.
// Nobody is hurt and nothing but the other side of the round is ever tested, so paint cannot touch traffic or guests.
//
// One set of rules for the player (side 0) and the computer (side 1). Pure: no three.js, no DOM, no clock of its own.
// Fixed pools: nothing is allocated a frame, only a small object when something happens.
//
// A ball flies to where its mark will be if it holds its speed and heading, and never bends: a turn or a brake dodges it.
import { TAG, type Side, type TagEvent, type TagRules } from './copsRobbers';

export const SPLASH = {
  REACH: 40, CONE: 40 * Math.PI / 180, T0: 0.25, TV: 50, SCATTER: 0.6,              // in the car
  FOOT_REACH: 12, FOOT_CONE: 60 * Math.PI / 180, FOOT_T0: 0.3, FOOT_TV: 20, FOOT_SCATTER: 0.45, FOOT_R: 0.55,
  FOOT_NEAR: 4.9,              // m: someone walking up to you stops short of you, so the lead never brings a ball nearer than this
  GRAVITY: 12,                 // m/s^2: the arc (1.7 m high at full reach)
  HALF_L: 2.3, HALF_W: 0.95, GROW: 0.5,   // the car's box and how much bigger it is for paint
  TANK: 4, GAP: 0.5, REFILL: 0.9,
  NEED: 3, FADE_S: 15,         // splashes that pop the bag; the count drops one after this long without one
  DROP: 8, FOOT_DROP: 4,       // m from the holder, toward the splasher, that the bag lands
  GRAB: 6, FOOT_GRAB: 1.6, SETTLE: 0.4,
  PULL_M: 12, PULL_V: 8,       // the bag slides to the splasher once this near
  LOCK_S: 3, LOOSE_S: 5,       // the old holder cannot take it back for 3 s; after 5 s it goes to the splasher
  SLOW: 0.8, SLOW_S: 1, FREE_S: 5,   // a splashed Cop: 80 % speed for 1 s, then cannot be slowed for 5 s
  BUFFER: 0.35,                // s a tap waits for the next ball
  LOB: 24, FOOT_LOB: 7,        // m ahead a tap with nobody in reach lobs
  BALLS: 8, MARKS: 12, MARK_S: 9,
} as const;

/** one side this step. `v` is along `h`. sx/sy/sz: where its mitt is (left out: over the car, or at the shoulder) */
export interface Body { x: number; y: number; z: number; v: number; h: number; foot?: boolean; sx?: number; sy?: number; sz?: number;
  /** its velocity where that is not `v` along `h` (on foot you can walk one way and look another) */
  vx?: number; vz?: number }
export interface Ball { on: boolean; gold: boolean; by: Side; t: number; T: number; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; x: number; y: number; z: number }
/** paint left behind: on the ground (`on` -1, world coordinates) or on a side's car or body (its own frame: x right, z ahead) */
export interface Mark { life: number; gold: boolean; by: Side; on: -1 | Side; x: number; y: number; z: number; turn: number; size: number }
export type SplashEvent =
  | { kind: 'launch'; by: Side; fair: boolean }
  | { kind: 'land'; by: Side }                              // on the road, nobody splashed
  | { kind: 'splash'; by: Side; count: number; slow: boolean } // the other side was splashed; count: 0 unless it holds the bag
  | { kind: 'pop'; by: Side }
  | { kind: 'back'; by: Side }                              // the old holder took the bag back: nobody is paid
  | TagEvent;

export class Splash {
  readonly tank: [number, number] = [SPLASH.TANK, SPLASH.TANK];
  readonly slow: [number, number] = [0, 0];
  readonly free: [number, number] = [0, 0];
  /** each side's scatter (m, standard deviation); the computer driver sets its own */
  readonly scatter: [number, number] = [SPLASH.SCATTER, SPLASH.SCATTER];
  readonly balls: Ball[] = Array.from({ length: SPLASH.BALLS }, () => ({ on: false, gold: false, by: 0 as Side, t: 0, T: 1, x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, x: 0, y: 0, z: 0 }));
  readonly marks: Mark[] = Array.from({ length: SPLASH.MARKS }, () => ({ life: 0, gold: false, by: 0 as Side, on: -1 as -1 | Side, x: 0, y: 0, z: 0, turn: 0, size: 1 }));
  readonly bag = { on: false, x: 0, y: 0, z: 0, t: 0, by: 0 as Side };
  /** splashes on the bag holder so far (0..2; the third pops it) */
  count = 0;
  /** whether each side has the other in reach and in its cone now */
  readonly fair: [boolean, boolean] = [false, false];
  readonly launched: [number, number] = [0, 0];
  readonly landed: [number, number] = [0, 0];
  pops = 0;
  /** Keep the colour at launch when the bag changes hands mid-flight. */
  readonly lastGold = [false, false];
  private since = 0;
  private readonly cool: [number, number] = [0, 0];
  private readonly want: [number, number] = [0, 0];
  private nextMark = 0;
  /** the mark made last (where the last ball landed) */
  lastMark = 0;
  private readonly out: SplashEvent[] = [];
  constructor(readonly rules: TagRules, private readonly random: () => number) {}
  /** on foot: how far of the way from a to b a ball gets before something solid (1: all of it). Set by the walking page */
  wall: ((ax: number, az: number, bx: number, bz: number) => number) | null = null;
  /** on foot: the nearest place to (x, z) you can stand, where the bag lands */
  stand: ((x: number, z: number) => readonly [number, number] | null) | null = null;

  /** a tap: lobs now, or as soon as the next ball is ready (within SPLASH.BUFFER) */
  tap(side: Side) { this.want[side] = SPLASH.BUFFER; }

  private gauss() { return Math.sqrt(-2 * Math.log(1 - this.random() * 0.999999)) * Math.cos(2 * Math.PI * this.random()); }
  static flight(d: number, foot = false) { return foot ? SPLASH.FOOT_T0 + d / SPLASH.FOOT_TV : SPLASH.T0 + d / SPLASH.TV; }
  /** `a` can splash `b`: in reach and inside the cone ahead (the bag holder's also covers straight behind) */
  static inReach(a: Body, b: Body, holder: boolean) {
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
    if (d > (a.foot ? SPLASH.FOOT_REACH : SPLASH.REACH) || Math.abs(a.y - b.y) > 4) return false;
    if (d < 0.5) return true;
    const c = (dx * Math.sin(a.h) + dz * Math.cos(a.h)) / d, k = Math.cos(a.foot ? SPLASH.FOOT_CONE : SPLASH.CONE);
    return c >= k || (holder && c <= -k);
  }
  /** a ball landing at (x, z) splashes `b` */
  static hits(b: Body, x: number, z: number) {
    const dx = x - b.x, dz = z - b.z;
    if (b.foot) return Math.hypot(dx, dz) <= SPLASH.FOOT_R;
    const fx = Math.sin(b.h), fz = Math.cos(b.h);
    return Math.abs(dx * fx + dz * fz) <= SPLASH.HALF_L + SPLASH.GROW && Math.abs(dx * fz - dz * fx) <= SPLASH.HALF_W + SPLASH.GROW;
  }

  private launch(by: Side, a: Body, b: Body | null) {
    let ball: Ball | undefined;
    for (const q of this.balls) if (!q.on) { ball = q; break; }
    if (!ball) return false;
    const foot = !!a.foot, s = this.scatter[by], fx = Math.sin(a.h), fz = Math.cos(a.h);
    ball.x0 = a.sx ?? a.x; ball.y0 = a.sy ?? a.y + 1.35; ball.z0 = a.sz ?? a.z;
    // (behind you: over the car's roof, not through the cabin)
    if (b && !foot && (b.x - a.x) * fx + (b.z - a.z) * fz < 0) { ball.x0 = a.x - fx * 0.8; ball.y0 = a.y + 1.6; ball.z0 = a.z - fz * 0.8; }
    if (b) {
      const T = Splash.flight(Math.hypot(b.x - a.x, b.z - a.z), foot);
      let lx = b.x + (b.vx ?? Math.sin(b.h) * b.v) * T, lz = b.z + (b.vz ?? Math.cos(b.h) * b.v) * T;
      if (foot) {
        const d0 = Math.min(SPLASH.FOOT_NEAR, Math.hypot(b.x - a.x, b.z - a.z)), d1 = Math.hypot(lx - a.x, lz - a.z), ux = b.x - lx, uz = b.z - lz, L = Math.hypot(ux, uz);
        if (d1 < d0 && L > 1e-3) {   // back along its way to where it is `d0` from you
          const px = lx - a.x, pz = lz - a.z, B = (px * ux + pz * uz) / L, q = Math.min(L, -B + Math.sqrt(Math.max(0, B * B + d0 * d0 - d1 * d1)));
          lx += ux / L * q; lz += uz / L * q;
        }
      }
      ball.T = T; ball.x1 = lx + this.gauss() * s; ball.z1 = lz + this.gauss() * s;
      ball.y1 = b.y + (b.foot ? 1.1 : 0.85);
    } else {
      const d = foot ? SPLASH.FOOT_LOB : SPLASH.LOB, T = Splash.flight(d, foot);
      ball.T = T; ball.x1 = a.x + fx * d + (a.vx ?? fx * a.v) * T; ball.z1 = a.z + fz * d + (a.vz ?? fz * a.v) * T; ball.y1 = a.y + 0.05;
    }
    // (on foot a ball stops at the first wall, fence or truck: it never lands on the far side of one)
    const k = foot && this.wall ? this.wall(ball.x0, ball.z0, ball.x1, ball.z1) : 1;
    if (k < 1) { const q = k * 0.95; ball.x1 = ball.x0 + (ball.x1 - ball.x0) * q; ball.z1 = ball.z0 + (ball.z1 - ball.z0) * q; ball.T = Math.max(0.12, ball.T * q); }
    ball.on = true; ball.by = by; ball.gold = this.rules.holder === by; ball.t = 0; ball.x = ball.x0; ball.y = ball.y0; ball.z = ball.z0;
    this.tank[by]--; this.cool[by] = SPLASH.GAP; this.want[by] = 0; this.launched[by]++;
    this.out.push({ kind: 'launch', by, fair: !!b });
    return true;
  }
  private mark(ball: Ball, on: -1 | Side, x: number, y: number, z: number) {
    const m = this.marks[this.lastMark = this.nextMark]; this.nextMark = (this.nextMark + 1) % SPLASH.MARKS;
    m.life = SPLASH.MARK_S; m.by = ball.by; m.gold = ball.gold; m.on = on; m.x = x; m.y = y; m.z = z; m.turn = this.random() * 6.283; m.size = 0.85 + 0.4 * this.random();
  }
  /** the bag left its holder some other way (out of bounds, the lot): the count and a loose bag start over */
  clear() { this.count = 0; this.since = 0; this.bag.on = false; this.rules.loose = false; }

  /** you stepped out of the car, or back in: the paint in the air and on things stays with the page it was on. The count
   *  on the bag and the tanks carry over */
  fresh() { for (const q of this.balls) q.on = false; for (const m of this.marks) m.life = 0; }

  /**
   * one step. `bodies[1]` may be null (the computer's car is between streets). `hold`: that side keeps its button down,
   * which lobs whenever the other side is in reach; a tap always lobs. `clear`: nothing solid stands between the two.
   * The returned list is reused by the next step.
   */
  step(dt: number, bodies: readonly [Body, Body | null], hold: readonly [boolean, boolean], clear = true): readonly SplashEvent[] {
    const out = this.out; out.length = 0;
    const r = this.rules;
    if (r.done) { this.bag.on = false; r.loose = false; }
    if (dt <= 0) return out;
    for (let i = 0; i < 2; i++) {
      this.tank[i] = Math.min(SPLASH.TANK, this.tank[i] + dt / SPLASH.REFILL);
      this.cool[i] = Math.max(0, this.cool[i] - dt);
      this.slow[i] = Math.max(0, this.slow[i] - dt); this.free[i] = Math.max(0, this.free[i] - dt);
    }
    for (const m of this.marks) if (m.life > 0) m.life = Math.max(0, m.life - dt);
    if (this.count > 0 && (this.since += dt) >= SPLASH.FADE_S) { this.count--; this.since = 0; }
    if (this.bag.on) this.stepBag(dt, bodies);

    for (let i = 0; i < 2; i++) {
      const side = i as Side, a = bodies[side], b = bodies[side === 0 ? 1 : 0];
      const fair = this.fair[side] = !r.done && !this.bag.on && clear && !!a && !!b && Splash.inReach(a, b, r.holder === side);
      this.want[side] = Math.max(0, this.want[side] - dt);
      if (r.done || !a || this.cool[side] > 0 || this.tank[side] < 1) continue;
      if (this.want[side] > 0 || (hold[side] && fair)) this.launch(side, a, fair ? b : null);
    }

    for (const q of this.balls) {
      if (!q.on) continue;
      q.t += dt;
      const k = Math.min(1, q.t / q.T);
      q.x = q.x0 + (q.x1 - q.x0) * k; q.z = q.z0 + (q.z1 - q.z0) * k;
      q.y = q.y0 + (q.y1 - q.y0) * k + 0.5 * SPLASH.GRAVITY * q.T * q.T * k * (1 - k);
      if (k < 1) continue;
      q.on = false;
      const on = (q.by === 0 ? 1 : 0) as Side, b = bodies[on];
      if (!b || r.done || !Splash.hits(b, q.x1, q.z1)) {
        this.mark(q, -1, q.x1, (b && Math.hypot(q.x1 - b.x, q.z1 - b.z) < 60 ? b.y : q.y1) + 0.03, q.z1);
        out.push({ kind: 'land', by: q.by });
        continue;
      }
      this.landed[q.by]++; this.lastGold[q.by] = q.gold;
      const dx = q.x1 - b.x, dz = q.z1 - b.z, fx = Math.sin(b.h), fz = Math.cos(b.h);
      this.mark(q, on, dx * fz - dz * fx, q.y1 - b.y, dx * fx + dz * fz);
      if (on !== r.holder) {
        const slow = this.free[on] <= 0;
        if (slow) { this.slow[on] = SPLASH.SLOW_S; this.free[on] = SPLASH.SLOW_S + SPLASH.FREE_S; }
        out.push({ kind: 'splash', by: q.by, count: 0, slow });
      } else if (r.grace > 0 || this.bag.on) out.push({ kind: 'splash', by: q.by, count: 0, slow: false });   // (paint, but it does not count yet)
      else {
        this.count++; this.since = 0;
        out.push({ kind: 'splash', by: q.by, count: this.count, slow: false });
        if (this.count >= SPLASH.NEED) this.pop(q.by, b, bodies[q.by]);
      }
    }
    return out;
  }

  private pop(by: Side, holder: Body, splasher: Body | null) {
    this.count = 0; this.pops++;
    const g = this.bag, c = splasher ?? holder, dx = c.x - holder.x, dz = c.z - holder.z, d = Math.hypot(dx, dz) || 1;
    const m = Math.min(holder.foot ? SPLASH.FOOT_DROP : SPLASH.DROP, d) / d, roll = holder.foot ? 0 : holder.v * 0.5;   // (it rolls on a little)
    g.on = true; g.t = 0; g.by = by; g.y = holder.y;
    g.x = holder.x + dx * m + Math.sin(holder.h) * roll; g.z = holder.z + dz * m + Math.cos(holder.h) * roll;
    const at = holder.foot && this.stand ? this.stand(g.x, g.z) : null;
    if (at) { g.x = at[0]; g.z = at[1]; }
    this.rules.loose = true;
    this.out.push({ kind: 'pop', by });
  }
  private stepBag(dt: number, bodies: readonly [Body, Body | null]) {
    const g = this.bag, by = g.by, old = (by === 0 ? 1 : 0) as Side;
    g.t += dt;
    if (g.t < SPLASH.SETTLE) return;
    const c = bodies[by], o = bodies[old];
    if (c) {
      const dx = c.x - g.x, dz = c.z - g.z, d = Math.hypot(dx, dz);
      if (d < (c.foot ? SPLASH.FOOT_GRAB : SPLASH.GRAB) && Math.abs(c.y - g.y) < 4) { this.take(by); return; }
      if (!c.foot && d < SPLASH.PULL_M) { const k = Math.min(1, SPLASH.PULL_V * dt / d); g.x += dx * k; g.z += dz * k; }
    }
    if (o && g.t >= SPLASH.LOCK_S && Math.hypot(o.x - g.x, o.z - g.z) < (o.foot ? SPLASH.FOOT_GRAB : SPLASH.GRAB)) {
      this.clear(); this.rules.grace = TAG.GRACE;
      this.out.push({ kind: 'back', by: old });
      return;
    }
    if (g.t >= SPLASH.LOOSE_S) this.take(by);
  }
  private take(by: Side) {
    this.clear();
    for (const e of this.rules.grab(by)) this.out.push(e);
  }
}
