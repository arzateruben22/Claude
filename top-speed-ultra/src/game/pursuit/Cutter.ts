// Heat 5's interceptor (owner, 2026-12-31: "invent new ways of making it more difficult"): in the quiet after a wave one patrol car comes
// past you flat out in the next lane, swings in front of you and stands on its brakes. It follows your lane until it brakes; it never brakes
// unless a lane beside you is free. Afterwards it is one more of the units behind you. Deterministic from its own seed.

import type { PlayerView, Traffic, TrafficCar } from '../traffic/Traffic';
import { clamp, lerp, rng } from '../util';
import { beside } from './ahead';
import type { Squad } from './Squad';
import { CHASE } from './table';

const C = CHASE.cut;
export class Cutter {
  unit: TrafficCar | null = null;
  phase: 'past' | 'in' | 'brake' = 'past';
  count = 0; done = 0;                     // how many came, and how many got as far as the brakes
  private wait = 0; private tried = 0; private age = 0; private lane = 0; private side = 0; private r = rng(1);

  reset(seed: number) { this.r = rng(seed); this.unit = null; this.count = this.done = 0; this.arm(); this.wait *= 0.5; }
  private arm() { this.tried = this.side = 0; this.wait = lerp(C.every[0], C.every[1], this.r()); }
  /** let go: it joins the chase */
  off(T: Traffic) { const u = this.unit; if (!u) return; u.order = null; u.ramT = Math.max(u.ramT ?? 0, 3); this.unit = null; if (T.keep.path) T.keep.path = null; this.arm(); }
  /** s until you are on its bumper, as it goes now */
  secs(v: PlayerView, T: Traffic) { const u = this.unit!; return Math.max(0, u.s - v.s - (T.classes[u.cls].len + v.len) / 2) / Math.max(6, v.v - u.v); }

  /** one step; `on`: one may come now. True in the step it sets off */
  tick(dt: number, v: PlayerView, T: Traffic, squad: Squad, on: boolean, wall: number): boolean {
    const p = v.path, u = this.unit;
    if (!u) {
      this.wait -= dt;
      if (!on || this.wait > 0 || squad.phase !== 'free' || wall < C.wall || !p.main || p.lanes < 4 || v.s > p.end - 900 || v.v < 45) return false;
      // (the next wave lets it go first; the lane beside you is cleared for it meanwhile)
      this.tried += dt; if (this.tried > C.look) { T.keep.path = null; this.arm(); this.wait *= 0.5; return false; }
      squad.hold(0.1); return this.send(v, T, squad);
    }
    this.age += dt;
    if (u.v < 0 || u.toss || u.path !== p || !T.cars.includes(u)) { this.unit = null; T.keep.path = null; this.arm(); return false; }
    const o = u.order!, gap = u.s - v.s - (T.classes[u.cls].len + v.len) / 2, keep = T.keep;
    if (this.phase === 'past') {
      o.v = v.v + C.faster; keep.path = p; keep.lane = this.lane; keep.a = Math.max(v.s, u.s); keep.b = u.s + 260;
      if (gap > C.front) this.phase = 'in';
      else if (this.age > C.give) this.off(T);                 // (held up behind somebody: it stays behind you)
    } else if (this.phase === 'in') {
      // into your lane, whichever it is by then, at your own speed
      // (its brakes are on as it swings in; it stays at your speed for as long as you have no way round it)
      const mine = p.laneOf(v.d), way = beside(T, v, mine - 1, 7, C.side) || beside(T, v, mine + 1, 7, C.side);
      keep.path = null; o.v = u.v > v.v + 1 || way ? this.slow(u.v) : v.v + 1; o.d = clamp(v.d, p.laneCenter(0), p.laneCenter(p.lanes - 1)); o.lat = C.lat;
      if (this.age > C.give + 4 || gap > C.front + 45) { this.off(T); return false; }
      if (Math.abs(u.d - v.d) < 1 && way) { this.phase = 'brake'; this.age = 0; this.done++; o.d = p.laneCenter(mine); }
    } else {
      o.v = this.slow(u.v);
      if (this.age > C.brake || gap < -8) this.off(T);
    }
    return false;
  }

  // (the driver model's own braking law, solved for g, as for the armoured truck)
  private slow(v: number) { return Math.max(8, v / Math.pow(1 + C.g / 8, 0.25)); }

  // the lane beside yours that is open all the way past you
  private send(v: PlayerView, T: Traffic, squad: Squad) {
    const p = v.path, mine = p.laneOf(v.d), secs = (C.back + C.front) / C.faster, first = this.r() < 0.5 ? -1 : 1;
    for (const k of [first, -first]) {
      const lane = mine + k; if (lane < 1 || lane >= p.lanes) continue;
      let free = true;
      for (const c of T.cars) {
        if (c.path !== p || (c.lane !== lane && c.to !== lane)) continue;
        const ds = c.s - v.s; if (ds < -C.back - 25) continue;
        if (ds + (c.v - v.v) * secs < C.front + 22) { free = false; break; }
      }
      if (!free) continue;
      const u = T.addKind('patrol', p, v.s - C.back, lane, v.v + C.faster, 0); if (!u) continue;
      u.order = { v: v.v + C.faster, d: p.laneCenter(lane), lat: 3 };
      this.unit = u; this.lane = lane; this.phase = 'past'; this.age = 0; this.count++; squad.joined++; squad.hold(C.hold); squad.air = Math.max(squad.air, C.air); return true;
    }
    const k = mine + first >= 1 && mine + first < p.lanes ? first : -first; T.keep.path = p; T.keep.lane = clamp(mine + (this.side ||= k), 1, p.lanes - 1); T.keep.a = v.s - 20; T.keep.b = v.s + 220;
    return false;
  }
}
