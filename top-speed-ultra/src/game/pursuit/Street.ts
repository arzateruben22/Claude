// The same ladder on Anaheim's streets, scaled to them (the brief's section 2; numbers in table.ts, `street`). The freeway's
// squad has no place here: units follow the streets, their turns and their lights (LocalTraffic), so what grows with the
// heat is how many are on you and how quick they are, and what they put in front of you:
//   Heat 2  a second unit          Heat 3  a third, SUVs, spikes across one of your two lanes
//   Heat 4  the searchlight, an armoured truck in front, slow, in your lane      Heat 5  a fourth, two jets over the towers
// One thing at a time, `breath` s between them, and only where your direction has two lanes and the other one is free: there
// is always a way through. Nitro is a small push here, and it lets go when a red light has the brakes.
// Pure rules over the city's traffic; nothing allocated while driving but the units.

import type { Path } from '../world/Path';
import type { PlayerView, Traffic, TrafficCar } from '../traffic/Traffic';
import type { StreetChase } from '../anaheim/StreetChase';
import { lerp, rng } from '../util';
import { CHASE } from './table';
import type { Strips } from './Strips';
import type { Cans } from './Cans';

export class StreetSquad {
  near = -1;                       // m to the nearest unit behind or beside you, whatever street it is on (-1 none)
  first = 0;                       // the first lane of your own direction here
  air = 0;                         // s until the next thing may be put in front of you
  joined = 0; strips = 0; trucks = 0; freshAt = -1;
  private r = rng(1);
  spawnT = 0; private stripT = 0; private truckT = 0; private canT = 0;
  truck: TrafficCar | null = null; private truckLeft = 0;
  private readonly order = { v: 0, d: 0, lat: 0 };
  private path: Path | null = null;

  reset(seed: number) {
    const S = CHASE.street;
    this.r = rng(seed); this.near = -1; this.air = 0; this.joined = this.strips = this.trucks = 0; this.freshAt = -1; this.spawnT = 3;
    this.stripT = 2; this.truckT = 3; this.canT = S.nitro.first; this.truck = null; this.truckLeft = 0; this.path = null; this.first = 0;
  }
  setHeat(up: boolean) { if (up) this.spawnT = Math.min(this.spawnT, 0.3); }

  /** nobody standing or driving in `lane` of `p` between a and b m along it */
  private free(T: Traffic, p: Path, lane: number, a: number, b: number) {
    if (lane < 0 || lane >= p.lanes) return false;
    const d = p.laneCenter(lane);
    for (const c of T.cars) if (c.path === p && c.s > a && c.s < b && Math.abs(c.d - d) < 2.6) return false;
    return true;
  }
  // the lane beside yours that is free from s-back to s+front, of your own direction; -1 none
  private other(T: Traffic, p: Path, mine: number, a: number, b: number) {
    if (mine - 1 >= this.first && this.free(T, p, mine - 1, a, b)) return mine - 1;
    return this.free(T, p, mine + 1, a, b) ? mine + 1 : -1;
  }

  tick(dt: number, t: number, heat: number, v: PlayerView, T: Traffic, city: StreetChase, strips: Strips, cans: Cans, quick: number, canSpawn: boolean, quiet: boolean) {
    const S = CHASE.street, p = v.path;
    if (p !== this.path) { this.path = p; this.first = city.first(p); }
    // who is on you: on the streets a unit round the corner still counts
    let near = 1e9;
    for (const c of T.cops) if (c !== this.truck) near = Math.min(near, Math.hypot(c.x - v.x, c.z - v.z));
    this.near = near < 1e8 ? near : -1;

    this.spawnT -= dt;
    const extra = this.truck ? 1 : 0, want = canSpawn && this.spawnT <= 0;
    if (city.patrol(T, v, heat, want, S.units[heat] + extra, this.r() < CHASE.suv[heat] ? 'suv' : 'patrol', quick, S.quicker * heat)) {
      this.joined++; this.freshAt = t; this.spawnT = S.every;
    } else if (want) this.spawnT = 0.5;
    if (this.truck) {
      this.truckLeft -= dt;
      const c = this.truck, gone = !T.cops.includes(c), behind = (c.x - v.x) * Math.sin(v.psi) + (c.z - v.z) * Math.cos(v.psi) < -4;
      if (gone || behind || this.truckLeft <= 0) { c.order = null; c.blockFor = 0; this.truck = null; this.air = S.breath; }
    }
    this.air -= dt; this.stripT -= dt; this.truckT -= dt; this.canT -= dt;
    if (quiet) return '';

    const mine = p.laneOf(v.d), own = p.lanes - this.first;
    const straight = v.v > 8 && Math.abs(v.rel) < 0.3 && mine >= this.first && !city.braking;
    if (this.canT <= 0 && straight) {
      const N = S.nitro, ahead = lerp(N.ahead[0], N.ahead[1], this.r()), s = v.s + ahead;
      this.canT = 0.5;
      if (city.room(p, s) > N.after) {
        let lane = this.other(T, p, mine, s - 12, s + N.after); if (lane < 0 && this.free(T, p, mine, s - 12, s + N.after)) lane = mine;
        let spikes = false; for (const k of strips.list) if (k.live && k.path === p && Math.abs(k.s - s) < 20) spikes = true;
        if (lane >= 0 && !spikes && cans.put(v, ahead, lane, t)) this.canT = lerp(N.every[0], N.every[1], this.r());
      }
    }
    if (this.air > 0 || own < 2 || !straight || this.truck) return '';
    if (heat >= S.truck.from && this.truckT <= 0 && T.cops.length <= S.units[heat]) {
      this.truckT = 0.5;
      for (const ahead of S.truck.ahead) {
        const s = v.s + ahead;
        if (city.room(p, s) < 20 || !this.free(T, p, mine, s - 14, s + 14) || this.other(T, p, mine, s - 30, s + 40) < 0) continue;
        const c = T.addKind('truck', p, s, mine, S.truck.mph / 2.236936, S.truck.secs);
        if (!c) continue;
        const o = this.order; o.v = S.truck.mph / 2.236936; o.d = c.d; o.lat = 0; c.order = o;
        this.truck = c; this.truckLeft = S.truck.secs; this.trucks++; this.joined++; this.truckT = lerp(S.truck.every[0], S.truck.every[1], this.r());
        return 'truck';
      }
    }
    if (heat >= S.spikes.from && this.stripT <= 0) {
      const K = S.spikes, s = v.s + Math.max(K.ahead[0], Math.min(K.ahead[1], v.v * 3));
      this.stripT = 0.5;
      if (city.room(p, s) < 12 || this.other(T, p, mine, s - K.clear, s + K.clear) < 0) return '';
      if (strips.lay(p, s, 1 << mine, false, false, 'wave', v, t)) { this.strips++; this.stripT = lerp(K.every[0], K.every[1], this.r()); this.air = S.breath; return 'strip'; }
    }
    return '';
  }
}
