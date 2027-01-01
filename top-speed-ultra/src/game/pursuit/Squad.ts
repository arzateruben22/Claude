// The police by heat (the brief's section 2): who is on your tail, and the waves that come at you from ahead.
//
// The tail is the patrol the game always had (Traffic.step: they close, box you in, tap your bumper), more of them with
// every heat and heavier: from Heat 3 the SUVs that nudge. The waves are new. A wave is one to three rows you meet one
// after the other, each closing some lanes and leaving a way through:
//   block   a moving roadblock: units side by side, one lane between them left open (kept clear of traffic)
//   truck   an armoured truck in your lane that brakes as you come up on it
//   wedge   two cars with your lane between them, closing it
//   strip   spikes across some of the lanes (Strips.ts)
// Every row is checked before it goes out: from the lanes you can be in, with the time you have, there is a lane to be in
// when you meet it. A formation shows up well ahead with its lights on and then falls back to you at a pace that puts it
// there on time whatever your own speed, so what differs between cars is only how fast the road goes by. After a wave
// there are 4 to 6 s of air: the tail hangs back and nothing new reaches you.
// Pure rules over Traffic; nothing allocated while driving but the units themselves.

import type { PlayerView, Traffic, TrafficCar, UnitKind } from '../traffic/Traffic';
import { clamp, lerp, rng } from '../util';
import type { Pickups } from '../pickups';
import { CHASE } from './table';
import { all, beside, count, crowd, offItems, onItem, reach, through } from './ahead';
import { stripAhead, type Strip, type Strips } from './Strips';
import type { Wall } from './Wall';

export type RowKind = 'block' | 'truck' | 'wedge' | 'strip';
export interface Row {
  kind: RowKind; live: boolean; out: boolean; met: boolean;     // out: on the road; met: you are past it
  mask: number; left: boolean; open: number;                    // the lanes it closes, the left shoulder too, the lane to take
  eta: number; age: number; phase: number; n: number; lost: number;   // eta: s until you meet it; lost: s none of its units has been on your road
  units: TrafficCar[]; strip: Strip | null; rec: RowRecord | null;
}
/** (tests and the runs' timeline) what a row was and what was open when you met it */
export interface RowRecord { kind: RowKind; mask: number; left: boolean; lanes: number; open: number; planned: number; metAt: number; ways: number; clear: number; from: number }
export interface WaveRecord { id: number; t: number; heat: number; rows: RowRecord[]; ended: number }

type Card = 'block' | 'truck' | 'wedge' | 'strip';
const FIRST: Card[][] = [[], [], [], ['block'], ['truck', 'strip'], ['block', 'strip']];      // each heat opens with its own
const DECK: Card[][][] = [[], [], [],
  [['block'], ['strip'], ['block'], ['strip', 'strip']],
  [['truck'], ['wedge'], ['strip', 'strip'], ['block'], ['truck', 'strip'], ['wedge', 'strip']],
  [['block', 'strip'], ['truck', 'strip'], ['wedge', 'strip'], ['strip', 'strip', 'strip'], ['truck', 'wedge'], ['wedge', 'block'], ['block', 'truck']],
];

export class Squad {
  phase: 'free' | 'wave' = 'free';
  ring = 0;                                // s from now in which no new wave may be met: the Autopilot's ring is up and nearly reached (ring.ts)
  air = 0;                                 // s of air left: the tail hangs back, nothing new reaches you
  private wait = 0;                        // s until the next wave goes out (its first row shows up far ahead, in the air)
  near = -1;                               // m to the nearest unit behind you or beside you (-1 none)
  tail = 0;                                // units behind or beside you
  readonly rows: Row[] = Array.from({ length: 3 }, () => ({ kind: 'block' as RowKind, live: false, out: false, met: false, mask: 0, left: false, open: 0, eta: 0, age: 0, phase: 0, n: 0, lost: 0, units: [], strip: null, rec: null }));
  log: WaveRecord[] = [];
  spawnT = 0;                              // s to the next reinforcement
  waves = 0;
  private owed = 0;                        // s the waves have waited for SWAT walls: what comes after them comes sooner by it (never sooner than the hottest Heat 5 brings it), so the walls come on top of the waves and not instead of them
  wall: Wall | null = null;                // the SWAT wall you come to next (Chase): the rows keep a few seconds away from it
  joined = 0;                              // units that joined the chase, ever (tests)
  freshAt = -1;                            // the run time the last new heat's first unit was on the road
  private heat = 1;
  private first = false;                   // the next wave is this heat's first
  private deck: Card[][] = [];
  private r = rng(1);
  private freshT = -1;                     // s since the heat rose, until its first unit is out
  get fresh() { return this.freshT >= 0; }
  private on = true; private turnT = 0; private mate = -1;   // a turn beside you is running; s left of it (or of the rest); whose it was
  private easy = 0;                        // s you have been slow enough for a lost tail to catch up

  reset(seed: number, heat = 1) {
    this.r = rng(seed); this.phase = 'free'; this.air = this.ring = 0; this.wait = 0; this.brakeT = 0; this.near = -1; this.tail = 0; this.spawnT = 2.5; this.waves = this.owed = 0; this.joined = 0; this.heat = heat; this.first = true;
    this.log = []; this.deck.length = 0; this.freshT = -1; this.freshAt = -1; this.easy = 0; this.on = true; this.turnT = 0; this.mate = -1; this.pick = 0;
    for (const k of this.rows) this.clearRow(k);
  }
  private clearRow(k: Row) {
    for (const u of k.units) if (u.order) { u.order = null; u.blockFor = 0; }
    k.units.length = 0; k.live = k.out = k.met = false; k.strip = null; k.rec = null; k.mask = 0; k.left = false;
  }
  /** everything called off: another road, a road's end, the run over */
  off(T: Traffic) { for (const k of this.rows) this.clearRow(k); T.keep.path = null; this.phase = 'free'; this.air = 2; this.wait = 2; }

  /** the heat changed: its new units are on the road within bar.arrive s, and its own wave comes first */
  setHeat(h: number, up: boolean) {
    this.heat = h;
    if (up) { this.first = true; this.freshT = 0; this.spawnT = Math.min(this.spawnT, 0.3); this.wait = Math.min(this.wait, 0.5); }
    this.deck.length = 0;
  }
  /** the next wave goes out no sooner than `secs` s from now (the interceptor is at work) */
  hold(secs: number) { this.wait = Math.max(this.wait, secs); }
  /** a breath from outside: the jets */
  breathe(secs: number) { this.air = Math.max(this.air, secs); this.wait = Math.max(this.wait, secs - 1); }
  /** the lanes hardware will be in when you are between `a` and `b` s on (the nitro asks); `follow`: a truck that still
   * keeps to your lane counts as every lane */
  readonly closed = (a: number, b: number, follow = false) => {
    let m = 0;
    for (const k of this.rows) if (k.live && !k.met && k.eta > a && k.eta < b) m |= follow && k.kind === 'truck' && k.phase === 0 ? -1 : k.mask;
    return m;
  };
  /** the lanes a row closes as it stands now, for the HUD: where its units are, and the lane a wedge is about to close.
   * A lane its cars have left is a way through again */
  shut(k: Row, v: PlayerView, T: Traffic) {
    let m = k.kind === 'wedge' ? k.mask : 0, any = false;
    for (const u of k.units) if (u.path === v.path) { any = true; for (let i = 0; i < k.n; i++) if (Math.abs(v.path.laneCenter(i) - u.d) < (T.classes[u.cls].wid + v.wid) / 2 + 0.1) m |= 1 << i; }
    return any ? m : k.mask;
  }
  /** the row you meet next, or null */
  /** (Wall.ts asks) nothing out now is met at `s` or in the seconds round it, or drives in the far left lane there */
  freeAt(v: PlayerView, s: number) { for (const k of this.rows) if (k.live && !k.met && v.s + v.v * k.eta > s - v.v * CHASE.swat.lane && (k.open === 0 || k.mask & 1)) return false; return true; }
  // the far left is no way through for what is met `eta` s on, and no unit drives there: a SWAT wall stands before it, or a few seconds after
  private shy(v: PlayerView, eta: number) { const w = this.wall; return !!w && v.s + Math.max(20, v.v) * (eta + CHASE.swat.lane) > w.s; }
  // it would be met too close to the SWAT wall: it waits
  private late(k: Row, v: PlayerView) { const w = this.wall; return !!w && k.eta > 1.2 && Math.abs(v.s + v.v * k.eta - w.s) < v.v * CHASE.swat.apart; }
  get next(): Row | null { let b: Row | null = null; for (const k of this.rows) if (k.live && k.out && !k.met && (!b || k.eta < b.eta)) b = k; return b; }

  /**
   * One step. `quiet`: no police now (off the freeway, near a road's end, held off by a test); `lane`: s a driver is given
   * for each lane; `hard`: 0..1, how long Heat 5 has been held; `losing`: s nobody has been on you; `held`: no wave may
   * start (the jets are coming).
   */
  tick(dt: number, t: number, v: PlayerView, T: Traffic, strips: Strips, roads: Pickups, quiet: boolean, hard: number, losing: number, held: boolean) {
    const h = this.heat, cops = T.cops; let out = cops.length; for (const c of cops) if (c.parked) out--;      // (those parked across the road chase nobody)
    // who is behind you, and how close
    let near = 1e9, tail = 0, back = 0; let last: TrafficCar | null = null;
    for (const c of cops) {
      if (c.path !== v.path || c.order) continue;
      const ds = v.s - c.s;
      if (ds < -40 || Math.abs(c.y - (v.y - v.altitude)) > 3) continue;
      tail++;
      if (ds > -20) near = Math.min(near, Math.hypot(c.x - v.x, c.z - v.z));
      if (ds > back) { back = ds; last = c; }
    }
    this.near = near < 1e8 ? near : -1; this.tail = tail;
    // the ones that fell too far back give up, and past the tail's number the last one peels off once it is out of the mirror
    if (last && (back > CHASE.drop || (tail > CHASE.tail[h] && back > 130))) this.drop(last);
    for (const c of cops) if (c.path !== v.path && !c.order && Math.hypot(c.x - v.x, c.z - v.z) > 520) this.drop(c);

    // whose turn it is beside you: the nearest `level` of them, for `turn` s, then a rest; the others wait behind
    this.turnT -= dt;
    if (this.turnT <= 0) { this.on = !this.on || !CHASE.rest[h]; this.turnT = this.on ? CHASE.turn[h] || 1e9 : CHASE.rest[h]; }
    let left = this.on || !CHASE.rest[h] ? CHASE.level[h] : 0;
    for (const c of cops) if (!c.order) c.wait = true;
    for (; left > 0; left--) {
      let n: TrafficCar | null = null, d = 1e9;
      for (const c of cops) { if (c.order || !c.wait || c.path !== v.path) continue; const ds = Math.abs(v.s - c.s) - (c.id === this.mate ? 14 : 0); if (ds < d) { d = ds; n = c; } }
      if (!n) break; n.wait = false; if (left === 1) this.mate = n.id;
    }

    // reinforcements on the tail
    this.spawnT -= dt;
    if (this.freshT >= 0) { this.freshT += dt; if (this.freshT > 6) this.freshT = -1; }
    this.easy = T.cop.cap && v.v > T.cop.cap * 0.97 ? 0 : this.easy + dt;
    const fresh = this.fresh;
    // a new heat's own unit comes whatever is out already, in the first free place behind you (the last of the old ones
    // peels off behind, as ever); the others while the tail is short of its number
    // (at Heat 5 nobody new turns up behind you while they are losing you, until you have been slow enough for 2 s)
    if (!quiet && this.spawnT <= 0 && (fresh ? out < CHASE.units[h] + 2 : tail < CHASE.tail[h] && out < CHASE.units[h] && (losing < 1 || this.easy > 2))) {
      const [a, b] = fresh || !cops.length ? CHASE.first : CHASE.behind, kind: UnitKind = this.r() < CHASE.suv[h] || (fresh && h === 3) ? 'suv' : 'patrol';
      if (this.join(kind, v, T, lerp(a, b, this.r()) + (losing >= 1 && !fresh ? 25 : 0), fresh)) { this.spawnT = CHASE.every[h]; if (fresh) { this.freshAt = t; this.freshT = -1; } }
      else this.spawnT = fresh ? 0.1 : 0.4;
    }

    // the waves
    this.air = Math.max(0, this.air - dt); this.ring = Math.max(0, this.ring - dt); this.wait -= dt;
    if (quiet) { if (this.phase === 'wave') this.off(T); return; }
    if (this.phase === 'wave') this.run(dt, t, v, T, strips, roads);
    else if (this.wait <= 0 && h >= 3 && !held && v.path.main && v.path.lanes >= 4 && v.v > 24 && v.d > v.path.paveL && v.d < v.path.paveR) this.launch(t, v, T, roads, hard);
  }

  private drop(c: TrafficCar) { c.v = -1; c.order = null; }     // (Traffic.step takes it off the road at its next step)
  // `sure`: any lane will do, and a little further back if it must be (a new heat's own unit)
  private join(kind: UnitKind, v: PlayerView, T: Traffic, back: number, sure = false) {
    const p = v.path, n = p.lanes, mine = p.laneOf(v.d), a = this.r(), first = clamp(mine + (a < 0.4 ? 0 : a < 0.7 ? -1 : 1), 0, n - 1);
    for (let k = 0; k < (sure ? 6 : 1); k++) {
      const s = v.s - back - k * 22; if (s < 5) return false;
      const shut = T.barred(p, s, v.v);                            // (never in a lane their own spikes lie across just ahead: in the open one nearest to it)
      for (let i = 0; i < (sure || shut ? 2 * n : 1); i++) {
        const lane = first + (i % 2 ? (i + 1) >> 1 : -(i >> 1)); if (lane < 0 || lane >= n || shut & (1 << lane)) continue;
        if (T.addKind(kind, p, s, lane, Math.max(0, v.v * 0.98))) { this.joined++; return true; }
      }
    }
    return false;
  }

  // ------------------------------------------------------------------------------------------------ a wave
  private launch(t: number, v: PlayerView, T: Traffic, roads: Pickups, hard: number) {
    const h = this.heat, W = CHASE.waves, n = v.path.lanes, per = W.lane[h] - 0.25 * hard;
    if (!this.deck.length) { this.deck = DECK[h].slice(); for (let i = this.deck.length - 1; i > 0; i--) { const j = Math.floor(this.r() * (i + 1)); const x = this.deck[i]; this.deck[i] = this.deck[j]; this.deck[j] = x; } }
    const cards = this.first ? FIRST[h] : this.deck.pop()!;
    const back = Math.min(this.owed, W.etaHard * (1 - hard)), eta0 = Math.max(W.eta[h] - W.etaHard * hard - back, this.air + W.read), sp = Math.max(20, v.v);
    // (spikes first: they go down only as the air ends)
    if (cards[0] === 'strip' && this.air > 1.4) { this.wait = this.air - 1.3; if (!this.first) this.deck.push(cards); return; }
    let free = CHASE.units[h] - T.cops.length, from = 1 << v.path.laneOf(v.d), eta = 0, ok = 0;
    const rec: WaveRecord = { id: this.waves + 1, t, heat: h, rows: [], ended: -1 };
    for (let i = 0; i < cards.length && ok < this.rows.length; i++) {
      const kind = cards[i], k = this.rows[ok];
      const gap = ok === 0 ? (kind === 'strip' ? stripAhead(sp) / sp : eta0) : kind === 'strip' ? Math.max(W.stripGap, 0.8 + per) : 3.4;
      eta += gap;
      // (none within a few seconds of the SWAT wall, and a row can take a little longer than planned: the wave waits and comes after it, or ends before it)
      const wall = this.wall ? (this.wall.s - v.s) / sp - eta : 99;
      if (wall > -CHASE.swat.apart && wall < CHASE.swat.apart + CHASE.swat.drag) { if (ok) break; this.wait = wall + CHASE.swat.apart + 0.3; this.owed += this.wait; if (!this.first) this.deck.push(cards); return; }
      // (nor in the Autopilot's first seconds, once its ring is right ahead: the wave comes that little later, and it is made up for)
      if (!ok && eta < this.ring) { this.wait = this.ring - eta + 0.05; this.owed += this.wait; if (!this.first) this.deck.push(cards); return; }
      this.first0 = this.shy(v, eta) ? 1 : 0;
      const s = v.s + sp * eta;
      if (s > v.path.end - 260) break;
      const lanes = reach(ok === 0 ? eta : gap, per);
      const m = kind === 'strip' ? this.stripMask(v, T, from, lanes, s, eta, h, ok > 0) : this.unitMask(kind, v, T, from, lanes, s, eta, free);
      if (m < 0) { eta -= gap; continue; }                      // (no safe way to do it now: leave it out)
      if (kind === 'strip' && (roads.byJunction(v.path, s) || (this.fair && !this.fair(m, s)))) { eta -= gap; continue; }
      // the promise: from where you can be, there is a lane to be in
      const can = through(from, m, lanes, n);
      if (!can) { eta -= gap; continue; }
      this.clearRow(k);
      k.live = true; k.kind = kind; k.mask = m; k.open = this.pick; k.left = kind === 'strip' && !!(m & 1) && h >= CHASE.spikes.shoulderFrom; k.eta = eta; k.age = k.lost = 0; k.phase = 0; k.n = n; k.met = false; k.out = false;
      k.rec = { kind, mask: m, left: k.left, lanes: n, open: this.pick, planned: +eta.toFixed(2), metAt: -1, ways: -1, clear: -1, from: v.path.laneOf(v.d) };
      if (kind !== 'strip') {
        if (!this.form(k, v, T, sp, ok * 70, roads)) { this.clearRow(k); eta -= gap; continue; }
        free -= k.units.length; k.out = true;
      }
      rec.rows.push(k.rec);
      from = can; ok++;
      // (a driver takes the lane that was left open; what comes next is planned from there and from its neighbours)
      from &= (1 << k.open) | (1 << (k.open + 1)) | (k.open > 0 ? 1 << (k.open - 1) : 0); if (!from) from = can;
    }
    if (!ok) { this.wait = 1.2; return; }
    this.first = false; this.phase = 'wave'; this.waves++; this.owed = Math.max(0, this.owed - Math.max(0, W.eta[h] - W.etaHard * hard - eta0));
    if (this.freshT >= 0) { this.freshAt = t; }
    this.log.push(rec); if (this.log.length > 60) this.log.shift();
  }

  // the Autopilot's say while it drives (null whenever the player does): may spikes over `mask` go down at `s`, or is every way past them
  // already somebody else's? Then that strip is left out, as one is that has no safe way round
  fair: ((mask: number, s: number) => boolean) | null = null;
  private pick = 0;                        // the lane *Mask() left open
  private first0 = 0;                      // the first lane it may use (1 near the SWAT wall)
  // the lanes a formation closes: all but one, as many as there are units for; -1: not now
  private unitMask(kind: RowKind, v: PlayerView, T: Traffic, from: number, lanes: number, s: number, eta: number, free: number) {
    const p = v.path, n = p.lanes, lo = this.first0, mine = p.laneOf(v.d), can = through(from, lo, lanes, n);
    if (kind === 'truck') {
      if (free < 1 || mine < lo) return -1;
      // the side with more room is the way round it
      const l = mine > lo ? crowd(T, p, mine - 1, s, eta, 45) : 9, r = mine < n - 1 ? crowd(T, p, mine + 1, s, eta, 45) : 9;
      this.pick = l < r || (l === r && this.r() < 0.5 && mine > lo) ? mine - 1 : mine + 1; if (this.pick < lo) this.pick = mine + 1; if (this.pick >= n) this.pick = n - 2;
      return 1 << mine;
    }
    if (kind === 'wedge') {
      if (free < 2) return -1;
      const m = clamp(mine, 1 + lo, n - 2);
      let best = 1e9;
      for (let g = 0; g < n; g++) { if (g === m || !(can & (1 << g))) continue; const c = crowd(T, p, g, s, eta, 45) * 3 + Math.abs(g - mine) * 0.5 + (Math.abs(g - m) === 1 ? 0.8 : 0) + this.r() * 0.6; if (c < best) { best = c; this.pick = g; } }
      return best > 1e8 ? -1 : 1 << m;
    }
    if (free < 2) return -1;
    let best = 1e9, g = -1;
    for (let i = 0; i < n; i++) {
      if (!(can & (1 << i))) continue;
      const c = crowd(T, p, i, s, eta, 55) * 4 + (i === mine ? 2.2 : 0.5 * Math.abs(i - mine)) + this.r() * 1.4;
      if (c < best) { best = c; g = i; }
    }
    if (g < 0) return -1;
    this.pick = g;
    // the lanes nearest you first, never the open one
    let m = 0, left = Math.min(n - 1 - (this.r() < CHASE.waves.gapTwo ? 1 : 0), free);
    for (let d = 0; d < n && left > 0; d++) for (const i of d ? [mine - d, mine + d] : [mine]) if (i >= lo && i < n && i !== g && left > 0) { m |= 1 << i; left--; }
    return count(m) >= 2 ? m : -1;
  }
  // the lanes a strip in a wave closes: more of them with the heat, the driver's own among them, one within reach open
  private stripMask(v: PlayerView, T: Traffic, from: number, lanes: number, s: number, eta: number, h: number, after: boolean) {
    const p = v.path, n = p.lanes, can = through(from, this.first0, Math.max(after ? 1 : 0, lanes), n), mine = after ? this.pick : p.laneOf(v.d);
    let best = 1e9, g = -1;
    for (let i = 0; i < n; i++) {
      if (!(can & (1 << i))) continue;
      const c = crowd(T, p, i, s, eta, 30) * 4 + (i === mine ? 2 : 0) + this.r() * 1.2;
      if (c < best) { best = c; g = i; }
    }
    if (g < 0) return -1;
    let m = 0, left = Math.min(n - 1, [0, 0, 0, 2, 3, 4][h] ?? 3);
    // (one lane is all that is ever left at Heat 5, on a road of five; elsewhere two or more)
    if (n - left < 2 && h < 5) left = n - 2;
    for (let d = 0; d < n && left > 0; d++) for (const i of d ? [mine - d, mine + d] : [mine]) if (i >= 0 && i < n && i !== g && left > 0) { m |= 1 << i; left--; }
    this.pick = g;
    return m;
  }

  // the units of a row, side by side `ahead` m on, their lights on; false when there is no room for them
  private form(k: Row, v: PlayerView, T: Traffic, sp: number, more: number, roads: Pickups) {
    const p = v.path, W = CHASE.waves, n = p.lanes;
    // (they drive 46 m/s at most: past some 195 mph they show up further ahead, or they would be there seconds before their time, the second row on the heels of the first)
    const ahead = Math.max(Math.min(W.ahead, Math.max(14, sp - W.slowest) * k.eta) + more, (sp - 46) * k.eta), v0 = clamp(sp - ahead / k.eta, 8, 46);
    const put = (kind: UnitKind, lane: number, ds: number) => {
      for (const o of [0, 16, -16, 32, -32]) {
        const s = v.s + ahead + ds + o; if (s > p.end - 300 || onItem(roads.list, p, s, 1 << lane)) continue;
        const c = T.addKind(kind, p, s, lane, v0, 40); if (!c) continue;
        c.order = { v: v0, d: p.laneCenter(lane), lat: 3 }; k.units.push(c); this.joined++;
        return true;
      }
      return false;
    };
    if (k.kind === 'truck') return put('truck', p.laneOf(v.d), 0);
    if (k.kind === 'wedge') {
      let m = 0; while (!(k.mask & (1 << m))) m++;
      const a = put('patrol', m - 1, 0), b = put('patrol', m + 1, 5);
      if (a && b) return true;
      for (const u of k.units) this.drop(u); k.units.length = 0; return false;
    }
    let got = 0; k.mask &= all(n);
    for (let i = 0; i < n; i++) if (k.mask & (1 << i)) { if (put(this.heat >= 3 && i % 2 ? 'suv' : 'patrol', i, (i % 2) * 4)) got++; else k.mask &= ~(1 << i); }
    if (k.rec) k.rec.mask = k.mask;
    if (got >= 2) return true;
    for (const u of k.units) this.drop(u); k.units.length = 0; return false;
  }

  private run(dt: number, t: number, v: PlayerView, T: Traffic, strips: Strips, roads: Pickups) {
    const p = v.path, keep = T.keep;
    let live = false; keep.path = null;
    for (const k of this.rows) {
      if (!k.live || k.met) continue;
      live = true; k.age += dt;
      if (k.kind === 'strip') {
        if (!k.out) {
          if (this.late(k, v)) continue;
          k.eta -= dt;
          // down it goes when you are its own distance away
          if (k.eta * v.v <= stripAhead(v.v) + 0.5 || k.eta < 1.2) {
            const at = v.s + Math.max(stripAhead(v.v) * 0.72, Math.min(stripAhead(v.v), k.eta * v.v)), s = offItems(roads.list, p, at, k.mask, at - v.s > 240);
            k.strip = s < 0 ? null : strips.lay(p, s, k.mask, k.left, false, 'wave', v, t); k.out = true;
            if (!k.strip) { this.clearRow(k); continue; }
          }
        } else {
          const ds = k.strip!.s - v.s; k.eta = ds / Math.max(6, v.v);
          if (k.strip!.passed) this.meet(k, t, v, T); else if (!k.strip!.live) k.met = true;   // (another road: it was never met)
        }
        continue;
      }
      this.steer(k, dt, v, T);
      if (k.age > 24) { this.release(k); k.met = true; continue; }
      // the open lane is kept clear of traffic
      if (!keep.path && k.eta < 7) { keep.path = p; keep.lane = k.open; keep.a = v.s + 6; keep.b = v.s + 60 + Math.max(0, k.eta) * Math.max(10, v.v); }
      let front = -1e9; for (const u of k.units) if (u.path === p) front = Math.max(front, u.s - v.s);
      // (gone, or you are on another road now: nobody met them. A step or two between two roads is not that)
      if (front < -1e8) { k.lost += dt; if (k.lost > 0.5) { this.release(k); k.met = true; } }
      else if (front < 2) this.meet(k, t, v, T);
    }
    if (!live) {
      const rec = this.log[this.log.length - 1]; if (rec && rec.ended < 0) rec.ended = t;
      for (const k of this.rows) this.clearRow(k);
      // the air after a hard moment; the next wave shows up far ahead before it is over, and reaches you `read` s after it
      const [a, b] = CHASE.waves.breath;
      keep.path = null; this.phase = 'free'; this.air = lerp(a, b, this.r()); if (this.owed > 0) this.air = a; this.wait = Math.max(0.3, this.air + CHASE.waves.read - CHASE.waves.eta[this.heat]);
    }
  }
  // you are level with it: what was open, for the record, and the units let go to join the chase
  private meet(k: Row, t: number, v: PlayerView, T: Traffic) {
    k.met = true;
    if (k.rec) {
      const n = k.n; let shut = k.kind === 'strip' ? k.mask : 0;
      if (k.kind !== 'strip') for (const u of k.units) for (let i = 0; i < n; i++) if (Math.abs(v.path.laneCenter(i) - u.d) < (T.classes[u.cls].wid + v.wid) / 2 + 0.1) shut |= 1 << i;
      let clear = 0; for (let i = 0; i < n; i++) if (!(shut & (1 << i)) && beside(T, v, i, 6, 12)) clear++;
      k.rec.metAt = +t.toFixed(2); k.rec.ways = n - count(shut & all(n)); k.rec.clear = clear;
    }
    this.release(k);
  }
  private release(k: Row) { for (const u of k.units) { u.order = null; u.blockFor = 0; u.ramT = Math.max(u.ramT ?? 0, 3); } }

  // the units of a row, this step: fall back to you so that you meet them at k.eta
  private steer(k: Row, dt: number, v: PlayerView, T: Traffic) {
    const p = v.path, W = CHASE.waves, [lo, hi] = W.close;
    let gapMin = 1e9;
    for (const u of k.units) if (u.v >= 0 && u.path === p) gapMin = Math.min(gapMin, u.s - v.s);
    const shy = this.shy(v, k.eta) ? 1 : 0; if (k.phase === 0 && this.late(k, v)) k.eta += dt;
    k.eta = gapMin < 1e8 ? Math.max(k.eta - dt, gapMin / hi) : Math.max(0, k.eta - dt);   // (none of them on your road this step: the clock just runs)
    for (const u of k.units) {
      const o = u.order; if (!o || u.path !== p) continue;
      const gap = u.s - v.s - (T.classes[u.cls].len + v.len) / 2;
      if (k.kind !== 'truck' || k.phase < 2) { if (gap > 30) o.v = clamp(v.v - clamp(gap / Math.max(0.6, k.eta), lo, hi), 7, 46); }
      if (k.kind === 'truck') {
        const away = Math.max(8, v.v - u.v), lane = p.laneOf(u.d);
        if (k.phase === 0) {
          // it keeps to your lane as well as a truck can, until it has picked the one it will brake in (truckSet s out):
          // from then on the lane it is in is the one to be out of
          o.d = clamp(v.d, p.laneCenter(shy), p.laneCenter(p.lanes - 1)); o.lat = W.truckTrack;
          if (k.eta < W.truckSet[this.heat] || gap < away * W.truckLead[this.heat]) { k.phase = 1; o.d = p.laneCenter(lane); k.n = p.lanes; k.mask = 1 << lane; if (k.rec) k.rec.mask = k.mask; }
        } else if (k.phase === 1) {
          k.mask = 1 << lane;
          if (gap < away * W.truckLead[this.heat]) {
            const l = lane > shy && beside(T, v, lane - 1, 7, 26 + away), r = beside(T, v, lane + 1, 7, 26 + away);
            if (l || r) { k.phase = 2; k.open = l && (!r || lane - 1 === k.open) ? lane - 1 : lane + 1; if (k.rec) { k.rec.mask = k.mask; k.rec.open = k.open; } this.brakeT = W.truckS; }
            else o.v = Math.max(o.v, v.v - 5);                   // (boxed in on both sides: it holds off until there is a way round)
          }
        } else if (this.brakeT > 0) { this.brakeT -= dt; o.v = Math.max(6, u.v / Math.pow(1 + W.truckG[this.heat] / 8, 0.25)); }   // (the driver model's own braking law, solved for truckG)
      } else if (k.kind === 'wedge') {
        if (k.phase === 0 && gap < Math.max(8, v.v - u.v) * W.wedgeLead[this.heat]) k.phase = 1;
        if (k.phase === 1) { let m = 0; while (!(k.mask & (1 << m))) m++; const mid = p.laneCenter(m); o.d = u === k.units[0] ? mid - 1.25 : mid + 1.25; o.lat = W.wedgeRate; }
      }
    }
  }
  private brakeT = 0;
}
