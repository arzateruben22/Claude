// The Golden Ribbon, run by one hand (owner-refs/briefs/pursuit-drops-2026-12-21.md section 2). Game calls it in a few places and
// keeps nothing itself:
//
//   begin()   a run starts: is it one of the few that may meet it (rare.ts)? Only then is anything made, behind the loading screen
//   tick()    on Pursuit's own clock: when it is due, looks for a place; builds the ribbon a few rings a step while you come; gone
//             once you are past it. True as the car drives onto it
//   step()    a physics step up there: the ribbon carries the car, you choose where across it. False once it has set you down
//   pose()    the car's body on the ribbon, this frame          view()   the camera
//   frame()   the drawing: four draw calls, and the gems' own
//   halt()    the run ends up there: written, once, and it all stands still
//   off()     anything else happened (a restart, another road): what the ride found is written, once
//
// There is no cut in it: the ribbon starts in your own lane at your own speed and ends in the same lane further down the same
// freeway (track.ts), the car is the same car, the traffic drives on below, and the chase's clock waits.
import * as THREE from 'three';
import type { Path } from '../../world/Path';
import { ORIGIN } from '../../world/Path';
import type { Network } from '../../world/Network';
import type { PlayerView, Traffic } from '../../traffic/Traffic';
import { SPEC, type CarPhysics } from '../../vehicle/Physics';
import { clamp, lerp, smoothstep } from '../../util';
import { cleanStretch } from '../ring';
import { CHASE } from '../table';
import type { Chase } from '../Chase';
import type { Gems, Stone } from '../gems';
import type { Finds } from '../finds';
import { LMPH, LOOP } from './loop-table';
import { Laid, Shape, glide, spot, type Piece, type Spot } from './track';
import { dayOpen, earned, rolls, stamp } from './rare';
import type { LoopLook } from './loop-look';

const A = LOOP.at, R = LOOP.ride, K = LOOP.look, C = LOOP.cam;
export type LoopEvent = 'come' | 'take' | 'miss' | 'gem' | 'silver' | 'pad' | 'fly' | 'land' | 'still' | 'off';
/** what a run lends it (Game's own; nothing of it is kept in here) */
export interface LoopWorld { net: Network; T: Traffic; X: Chase; busy: boolean; open: (path: Path, s: number, d: number, len: number) => boolean; top: number }
type Mode = '' | 'live' | 'ride' | 'gone';

export class LoopTrack {
  readonly group = new THREE.Group();
  mode: Mode = '';
  /** this run is one of the few (or a test's) */
  chosen = false;
  /** the owner's test ride (Game.rideLoop): it comes at once, leaves the day alone, comes again if you miss it, and its gems are gold to look at */
  free = false;
  on: (e: LoopEvent, n: number) => void = () => {};
  laid: Laid | null = null; look: LoopLook | null = null;
  l = 0; u = 0; v = 0; t = 0;              // m along it, m right of its middle, m/s, s of the ride
  gold = 0; silver = 0;                    // taken on this ride
  since = 0;                               // s since you were set down (the lane is still kept clear)
  readonly log: { at: number; road: string; s0: number; s1: number; lane: number; ahead: number; end: string; secs: number; gold: number; silver: number; laid: number }[] = [];
  readonly why = { road: 0, busy: 0, turn: 0, clean: 0, over: 0 };
  private wasL = 0; private wasU = 0; private vu = 0; private leanK = 0; private tilt = 0;
  private v0 = 0; private retry = 0; private tip = 0; private sky = 0; private edge = 0; private blend = 0; private fade = 0; private clock = 0; private fresh = false; private flew = false; private padAt = 0;
  private sp: Spot = spot(); private cs: Spot = spot(); private was = { x: 0, y: 0, z: 0 };
  private upS = new THREE.Vector3(0, 1, 0); private fwdS = new THREE.Vector3(0, 0, 1);
  private X = new THREE.Vector3(); private Y = new THREE.Vector3(); private Z = new THREE.Vector3(); private M = new THREE.Matrix4(); private P = new THREE.Vector3(); private Q = new THREE.Quaternion(); private E = new THREE.Euler();
  private shapes: (Shape | null)[] = [null, null];
  private profile: { l: number; v: number }[] = [];

  constructor(private box: Pick<Storage, 'getItem' | 'setItem'> | null, private gems: Gems, private finds: Finds, private today: () => string) { this.group.name = 'loop'; }

  get riding() { return this.mode === 'ride'; }
  /** it stands on the road: nothing else new comes along on it */
  get live() { return this.mode === 'live'; }
  /** the road is wanted for it, or it stands there: no Autopilot ring */
  get calm() { return this.mode === 'live' || this.hold > 0 || this.due; }
  /** a few seconds at most, no new wave, spikes or jets: the road fits it and only they were in its way (Chase.clear) */
  get seeking() { return this.hold > 0 || this.due; }
  /** no new SWAT wall now: it would still stand in the ribbon's way when that is due */
  bare(heat: number, held: number) { return !this.free && this.chosen && this.mode === '' && this.finds.open && heat >= LOOP.heat && held >= A.bare[0] && held < A.bare[1]; }
  private get due() { return this.free && this.chosen && this.mode === ''; }
  /** its light on your car (0 on the road, 1 a little way up) */
  get gleam() { return this.mode === 'ride' ? smoothstep(0.4, 9, this.sp.high) : 0; }
  /** the run ended up there: it all stands still behind the card */
  halted = false;
  /** the speed at which you drove onto it, until you are back at it by yourself: the rest of your speed is the ribbon's (0: none is) */
  private lent = 0;
  /** what counts as your own of a speed `v` */
  own(v: number) { if (this.lent) { if (v > this.lent || this.mode === 'ride') return Math.min(v, this.lent); this.lent = 0; } return v; }
  /** the ribbon set you down faster than you came, and you still are */
  get borrowed() { return this.lent > 0; }
  private hold = 0; private rest = 0; private kept = false;
  /** the radio is all music: from the moment it comes until you are down */
  get hush() { return this.mode === 'live' || this.mode === 'ride'; }
  /** the sky's share (0..1) */
  get violet() { return this.sky; }
  /** how high up you are, for the light (0 on the road .. 1 over the roofs) */
  get aloft() { return this.mode === 'ride' ? smoothstep(10, 60, this.sp.high) : 0; }

  /** a run starts. `make`: the picture (Game's own loader, so a run that never meets it never even has the code of it) */
  begin(on: boolean, seed: number, still: boolean, look?: () => LoopLook, free = false) {
    this.off();
    this.free = free; this.chosen = on && (free || rolls(seed));
    this.lent = 0; this.mode = ''; this.retry = this.hold = this.rest = 0; this.sky = this.edge = this.blend = this.fade = this.tip = this.since = 0; this.log.length = 0; this.group.visible = false;
    if (free) this.retry = 2;                                        // (you are on your way first)
    if (this.chosen) this.ready(still, look);
    else if (this.look) { this.look.dispose(); this.look = null; this.laid = null; this.shapes[0] = this.shapes[1] = null; }      // (a run without it holds nothing of it)
  }
  /** everything it needs, made before the drive (and by the tests' hook) */
  ready(still: boolean, look?: () => LoopLook) {
    const g = still ? 1 : 0, A = this.shapes[g] ??= new Shape(still);
    if (!this.laid || this.laid.n !== A.n) this.laid = new Laid(A);
    this.laid.shape = A;
    if (look && !this.look) { this.look = look(); this.group.add(this.look.group); this.look.clear(A); }
  }

  /** behind the loading screen, for one hidden frame: everything of it in the picture (empty still), so its programs are there and
   *  finished before the drive. True if there is anything of it */
  warm(on: boolean) {
    if (!this.look || !this.chosen || this.mode) return false;
    this.look.show(on); this.group.visible = on;
    return on;
  }
  // a unit's orders, from a few made once (nothing is made while you drive)
  private orders = Array.from({ length: 32 }, () => ({ v: 0, d: 0, lat: 0 })); private nth = 0;
  /** a unit without orders keeps where it is: `v` m/s, `lat` m/s sideways */
  stay(c: Traffic['cops'][number], v: number, lat: number) { const o = this.orders[this.nth = (this.nth + 1) % 32]; o.v = v; o.d = c.d; o.lat = lat; return c.order = o; }

  // ------------------------------------------------------------------------------------------------ it comes, or not
  tick(dt: number, v: PlayerView, w: LoopWorld): boolean {
    if (this.since > 0) { this.since -= dt; if (this.laid?.path === v.path) this.keep(v, w.T, 0.4, A.clear * v.v); }
    if (!this.chosen) return false;
    if (this.mode === '') {
      if (this.hold > 0 && (this.hold -= dt) <= 0) this.rest = LOOP.at.rest;
      if (this.rest > 0) this.rest -= dt;
      if (!this.free && (!earned(w.X.heat, w.X.bar.held) || !this.finds.open) || (this.retry -= dt) > 0) return false;
      this.retry = LOOP.retry;
      const day = this.today();
      if (!this.free && !dayOpen(this.box, day)) { this.chosen = false; return false; }
      // (where the road has room for it and only the chase is in its way, that starts no new wave, spikes or jets for a few seconds;
      // the units on you, the nitro and the fast cars go on. Then it all goes on as ever for a while before it is asked again)
      if (this.place(v, w)) { if (!this.free) stamp(this.box, day); } else if (this.kept && this.hold <= 0 && this.rest <= 0) this.hold = A.lull;
      return false;
    }
    if (this.mode !== 'live') return false;
    const L = this.laid!, was = L.made; this.cops = w.T.cops;
    this.clock += dt; this.tip = Math.min(this.tip + K.grow * dt, L.done ? 1e6 : L.at[Math.max(0, Math.min(L.n, L.made) - 2)]);
    if (!L.done) { L.build(K.slice); this.look?.write(L, Math.max(0, was - 1), Math.min(L.made - 1, L.n));   // (a ring is whole once the next one is there)
      if (L.done) this.sweep(); }
    if (v.path !== L.path) { this.gone('road'); return false; }
    // (the lane it stands in is kept free, as the jets keep one free)
    this.keep(v, w.T, 0.5, L.s0 - v.s + 420);
    const past = v.s - L.s0;
    if (past > -A.yield) this.yield(w.T, L, v.s, v.v);
    if (past >= 0 && past < A.past && L.done && v.altitude < 1 && Math.abs(v.d - L.d) < A.take && v.v > 15) return true;
    if (past > A.past) this.gone('passed');
    return false;
  }
  // the traffic keeps out of the lane for so many s, as far ahead as `reach`, and nobody there starts to cross it
  private keep(v: PlayerView, T: Traffic, secs: number, reach: number) {
    T.part(v, secs, CHASE.jets.slow, reach);
    for (let i = 0; i < T.cars.length; i++) { const c = T.cars[i]; if (!c.cop && c.path === v.path && c.t < 0 && c.s > v.s - 60 && c.s < v.s + reach) c.decide = Math.max(c.decide, 1.7); }
  }
  // the units beside or before you leave the ribbon's lane as you come to its foot
  private yield(T: Traffic, L: Laid, s: number, speed: number) {
    const p = L.path!;
    for (let i = 0; i < T.cops.length; i++) {
      const c = T.cops[i]; if (c.path !== p || c.s < s - A.past || c.s > s + 260) continue;
      const side = c.d - L.d, o = c.order ?? this.stay(c, 0, 9);
      o.v = Math.max(20, speed * 0.85); if (Math.abs(side) < A.aside - 0.1) o.d = clamp(L.d + (side < 0 ? -A.aside : A.aside), p.paveL + 1.1, p.paveR - 1.1); c.blockFor = 0; this.told = true;
    }
  }
  private told = false; private cops: Traffic['cops'] | null = null;
  private gone(why: string) { this.mode = 'gone'; if (this.told) { this.told = false; if (this.cops) for (const c of this.cops) c.order = null; } this.gems.drop(); this.chosen = this.free; const g = this.log[this.log.length - 1]; if (g) g.end = why; this.on('miss', 0); }

  private bendy(p: Path, a: number, b: number, most: number = A.bend) { for (let s = a; s <= b; s += 20) if (Math.abs(p.heading(s + 14) - p.heading(s - 14)) / 28 > most) return true; return false; }
  private place(v: PlayerView, w: LoopWorld) {
    const p = v.path, X = w.X, W = this.why, S = this.laid!.shape; this.kept = false;
    if (!p.main || p.id < 0 || p.lanes < A.lanes || p.lanes > A.most || v.v < 30) { W.road++; return false; }
    // the lane that is always kept open when the traffic pulls over (Traffic.part)
    const lane = Math.floor((p.lanes - 1) / 2), d = p.laneCenter(lane), from = clamp(v.v * A.lead[0], A.near, A.far - A.along), to = clamp(v.v * A.lead[1], A.near + A.along, A.far);
    const [f0, f1] = A.foot, [d0, d1] = A.down, [[o0, o1], [q0, q1]] = A.over;
    if (v.s + from + S.long + d1 > p.end) { W.road++; return false; }
    for (let lead = from; lead <= to; lead += A.along) {
      const s0 = v.s + lead;
      if (this.bendy(p, s0 + f0, s0 + f1)) { W.turn++; continue; }
      if (!w.open(p, s0 + o0, d, o1 - o0)) { W.over++; continue; }
      if (!cleanStretch(w.net, p, s0 + f0, f1 - f0)) { W.clean++; continue; }
      for (let more = 0; more <= LOOP.shape.cruise; more += A.along) {
        const s1 = s0 + S.long + more;
        if (s1 + d1 > p.end) break;
        if (Math.abs(p.heading(s1) - p.heading(s0)) > A.turn || this.bendy(p, s1 + d0, s1) || this.bendy(p, s1, s1 + A.straight, A.after)) { W.turn++; continue; }
        if (!w.open(p, s1 + q0, d, q1 - q0)) { W.over++; continue; }
        if (!cleanStretch(w.net, p, s1 + d0, d1 - d0)) { W.clean++; continue; }
        // (nothing of the chase's own may be in its way: no wave, no spikes near the foot, no SWAT wall, no jets, no golden run, no lost tyres)
        const no = w.busy ? 'hands' : X.squad.phase !== 'free' ? 'wave' : X.strips.list.some((k) => k.live && k.path === p && k.s > s0 - A.spikes) ? 'spikes' : X.wall.list.some((k) => k.live && !k.passed && k.path === p && k.s < s1 + d1 + A.spikes) ? 'swat' : X.jets.called || X.jets.open > 0 || X.gold > 0 ? 'jets' : X.tyres.flat > 0 ? 'tyres' : '';
        if (no) {
          this.waits[no] = (this.waits[no] ?? 0) + 1; W.busy++; this.kept = no !== 'hands';
          return false;
        }
        this.hold = 0;
        this.put(p, s0, lane, more, lead);
        return true;
      }
    }
    return false;
  }
  /** (tests) what of the chase's own was in the way, how often */
  readonly waits: Record<string, number> = {};
  /** there it stands (the game's own placing, and the tests') */
  put(p: Path, s0: number, lane: number, more: number, ahead = 0) {
    const L = this.laid!;
    L.begin(L.shape, p, s0, p.laneCenter(lane), more); this.look?.clear(L.shape); this.gems.clear();
    this.mode = 'live'; this.tip = 0; this.clock = 0; this.fade = 1; this.gold = this.silver = 0; this.group.visible = true;
    this.log.push({ at: Date.now(), road: p.label, s0: Math.round(s0), s1: Math.round(L.s1), lane, ahead: Math.round(ahead), end: '', secs: 0, gold: 0, silver: 0, laid: 0 });
    this.on('come', 0);
  }
  // the gems, in one sweep after another; gold, or silver once the day's ride is had
  private sweep() {
    const L = this.laid!, gold = this.free ? 1e3 : this.finds.rideLeft(); let n = 0;
    for (let q = 0; q < LOOP.gems.length; q++) for (let i = 0, Q = LOOP.gems[q], k = Q[0], a = Q[1], many = Q[2], u0 = Q[3], u1 = Q[4]; i < many; i++) {
      const l = L.where(k as Piece, a) + i * LOOP.apart, s = L.spot(l, lerp(u0, u1, smoothstep(0, 1, i / (many - 1))) * R.lanes, LOOP.up, this.cs);
      const g = this.gems.lay(s.x, s.y + this.lift(l), s.z, n < gold); if (g) { g.big = LOOP.big; n++; }
    }
    this.log[this.log.length - 1].laid = n;
  }
  /** (over the gap the car flies a little higher than the ribbon would have gone) */
  private lift(l: number) { const L = this.laid!, a = L.where('gap', 0), b = L.where('gap', 1); return l > a && l < b ? 1.6 * Math.sin(Math.PI * (l - a) / (b - a)) ** 2 : 0; }

  // ------------------------------------------------------------------------------------------------ the ride
  /** the car has driven onto it */
  take(p: CarPhysics, w: LoopWorld) {
    const L = this.laid!, V = R.mph;
    this.mode = 'ride'; this.halted = false; this.lent = Math.max(1, p.vx); this.finds.rideOn(); this.t = 0; this.v0 = this.v = p.vx; this.u = clamp(p.d - L.d, -A.take, A.take); this.vu = 0; this.leanK = 0; this.tilt = Math.sin(p.psi - L.path!.heading(p.s));
    this.l = this.wasL = Math.max(0, p.s - L.s0); this.wasU = this.u; this.flew = false; this.padAt = 0; this.fresh = true;
    const s = L.spot(this.l, this.u, 0, this.sp); this.was.x = s.x; this.was.y = s.y + 0.9; this.was.z = s.z;
    this.profile.length = 0;
    const land = Math.min(V.out * LMPH, w.top * R.land);
    for (const k of ['foot', 'climb', 'loop', 'link', 'cork', 'join', 'spiral', 'kick', 'gap'] as const) this.profile.push({ l: L.where(k, 1), v: V[k] * LMPH });
    // (the fastest half way down; from there it eases, to set you down at a speed the car itself can hold)
    this.profile.push({ l: L.where('dive', 0.42), v: V.dive * LMPH }, { l: L.where('out', 0.4), v: land * 1.04 }, { l: L.length, v: land });
    // the police stop at the foot of it; one that is beside or before you gets out of the way first (step)
    this.yield(w.T, L, p.s, p.vx); this.told = false;
    for (let i = 0; i < w.T.cops.length; i++) { const c = w.T.cops[i]; if (c.order) continue; this.stay(c, 0, 0); c.blockFor = 0; }
    this.on('take', 0);
  }
  private speedAt(l: number) {
    let l0 = 0, v0 = R.mph.foot * LMPH;
    for (let i = 0; i < this.profile.length; i++) { const k = this.profile[i]; if (l < k.l) return lerp(v0, k.v, (l - l0) / (k.l - l0)); l0 = k.l; v0 = k.v; }
    return v0;
  }
  /** how fast time runs here: slower in the air over the gap */
  private slow(l: number) {
    const L = this.laid!, a = L.where('gap', 0), b = L.where('gap', 1), e = (b - a) * R.slowIn;
    return 1 - (1 - R.slow) * smoothstep(a - e, a + e, l) * smoothstep(b + e, b - e, l);
  }
  step(dt: number, steer: number, p: CarPhysics, w: LoopWorld): boolean {
    if (this.halted) return true;
    const L = this.laid!, end = L.length;
    this.t += dt; this.clock += dt; this.tip += K.grow * dt * 1.6; this.fresh = false;
    if (this.t > 3 && this.t - dt <= 3) for (let i = 0; i < w.T.cops.length; i++) { const o = w.T.cops[i].order; if (o) o.v = 0; }
    this.wasL = this.l; this.wasU = this.u;
    this.v = lerp(this.v0, this.speedAt(this.l), glide(this.t / R.pull, 0.4));
    const time = this.slow(this.l);
    this.l += this.v * time * dt;
    // across it: you steer; hands off, it drifts to the middle of the nearest lane
    const s0 = this.sp, room = Math.max(0, s0.w - R.edge), want = Math.abs(steer) > 0.08 ? steer * R.side : clamp((Math.round(this.u / R.lanes) * R.lanes - this.u) * R.settle, -2, 2);
    this.vu += clamp(want - this.vu, -R.sideUp * dt, R.sideUp * dt);
    this.u += this.vu * time * dt;
    if (Math.abs(this.u) > room) { const to = Math.sign(this.u) * room; this.u += (to - this.u) * Math.min(1, dt * (this.t < 1.5 ? 2.5 : 14)); if (this.vu * to > 0) this.vu *= Math.max(0, 1 - dt * 20); }
    this.leanK += (this.vu / R.side - this.leanK) * Math.min(1, dt * 7); this.tilt *= Math.max(0, 1 - dt * 2.5);
    const done = this.l >= end; if (done) this.l = end;
    const s = L.spot(this.l, this.u, this.lift(this.l), this.sp);
    // the gems: the car's middle, a wheel's height up
    const hx = s.x + s.ux * 0.9, hy = s.y + s.uy * 0.9, hz = s.z + s.uz * 0.9;
    this.gems.take(dt, this.was.x, this.was.y, this.was.z, hx, hy, hz, this.got, null, LOOP.reach);
    this.was.x = hx; this.was.y = hy; this.was.z = hz;
    const pads = L.where('climb', 0.36);                              // (the first pad; the rest are light only)
    if (!this.padAt && this.l > pads) { this.padAt = 1; this.on('pad', 0); }
    if (!this.flew && this.l > L.where('gap', 0)) { this.flew = true; this.on('fly', 0); }
    // the same car, all the way: what everything else reads of it
    p.x = s.x; p.y = s.y; p.z = s.z; p.psi = s.h; p.s = s.s; p.d = L.d + this.u; p.vx = this.v; p.vy = 0; p.r = 0; p.slope = 0; p.ax = p.ay = 0; p.px = p.x; p.pz = p.z; p.ppsi = p.psi;
    p.air.alt = s.high; p.airborne = false; p.impacts.length = 0; p.delta = -this.leanK * 0.03; p.wheelRot += (this.v * dt) / SPEC.wheelR; p.wheelRotR += (this.v * dt) / SPEC.wheelR;
    p.rpm = lerp(p.rpm, SPEC.redline * lerp(0.7, 0.93, clamp(this.v / (520 * LMPH), 0, 1)), Math.min(1, dt * 4));
    // from the flight on, the lane you come down in is kept clear
    if (this.l > L.where('spiral', 0.8)) this.keep(this.eye(p, L), w.T, 0.5, L.s1 - s.s + 700);
    if (!done) return true;
    // down: the same lane, the same speed, the same way it was pointing
    const gear = p.gear, rpm = p.rpm, rot = p.wheelRot, rr = p.wheelRotR;
    p.placeAt(L.path!, L.s1, L.d + this.u, this.v); p.slope = L.path!.sample(L.s1).slope; p.gear = gear; p.rpm = rpm; p.wheelRot = rot; p.wheelRotR = rr;
    this.end('landed'); this.since = LOOP.after.clear;
    this.on('land', this.gold);
    return false;
  }
  private pv = { path: null as unknown as Path, s: 0 } as PlayerView;
  private eye(p: CarPhysics, L: Laid) { this.pv.path = L.path!; this.pv.s = p.s; return this.pv; }
  private got = (g: Stone) => { if (g.gold) this.gold++; else this.silver++; this.on(g.gold ? 'gem' : 'silver', this.gold + this.silver); };

  // the ride is over, one way or another: written once
  private end(why: string) {
    if (this.mode !== 'ride') return;
    if (!this.halted) this.write(why);
    this.mode = 'gone'; this.halted = false; this.gems.drop();
  }
  private write(why: string) {
    this.chosen = false;
    const g = this.log[this.log.length - 1]; g.end = why; g.secs = +this.t.toFixed(2); g.gold = this.gold; g.silver = this.silver;
    this.finds.ride(this.gold, this.silver);
    this.gold = this.silver = 0;
  }
  /** the run ends. Up there: what the ride found is written and the picture stands still, car, ribbon and sky, until the next run or
   *  the menu (off). On the road: it goes as one you missed does, or as it was going already */
  halt() {
    if (this.mode === 'live') this.gone('left');
    if (this.mode !== 'ride') return;
    if (this.halted) return;
    this.write('ended'); this.halted = true; this.wasL = this.l; this.wasU = this.u;
    this.on('still', 0);
  }
  /** the page may go away: what the ride has so far is put where the next page finds it */
  save() { if (this.mode === 'ride') this.finds.holdRide(this.gold); }
  /** anything else happened: a restart, another place */
  off() {
    const was = this.mode;
    this.end('left');
    if (was === 'live') this.gone('left');
    // (the units it told to stand still, or to make way, drive on)
    if (was === 'ride' && this.cops) for (let i = 0; i < this.cops.length; i++) { const c = this.cops[i]; if (c.order && this.orders.includes(c.order as (typeof this.orders)[number])) c.order = null; }
    this.mode = ''; this.fade = 0; this.sky = this.edge = this.blend = this.since = 0; this.group.visible = false; this.fresh = false;
    if (was) this.on('off', 0);
  }

  // ------------------------------------------------------------------------------------------------ the picture
  /** the car's body: on the ribbon, whichever way up that is. `alpha`: this frame, between the last two steps */
  pose(alpha: number, root: THREE.Object3D) {
    if (this.mode !== 'ride') { if (this.turned) { this.turned = false; root.rotation.z = 0; } return false; }
    const L = this.laid!, l = this.fresh ? this.l : lerp(this.wasL, this.l, alpha), s = L.spot(l, lerp(this.wasU, this.u, alpha), this.lift(l), this.cs);
    root.position.set(s.x - ORIGIN.x, s.y, s.z - ORIGIN.z);
    this.Y.set(s.ux, s.uy, s.uz); this.Z.set(-s.tx, -s.ty, -s.tz); this.X.crossVectors(this.Y, this.Z);
    root.quaternion.setFromRotationMatrix(this.M.makeBasis(this.X, this.Y, this.Z));
    const lean = this.leanK * smoothstep(L.length, L.length - 90, l);                       // (upright again by the time it is on the road)
    root.quaternion.multiply(this.Q.setFromEuler(this.E.set(0, this.tilt - lean * R.yaw, -lean * R.lean)));
    this.turned = true;
    return true;
  }
  private turned = false;
  /** the camera: from behind it follows the ribbon round, its roll a little late so nothing jerks; from the seat it is the car's own.
   *  `behind`: the view is from outside. Returns the field of view */
  view(dt: number, behind: boolean, still: boolean, portrait: boolean, root: THREE.Object3D, wantP: THREE.Vector3, wantQ: THREE.Quaternion, fov: number) {
    const up = this.mode === 'ride';
    if (!up && this.blend <= 0) return fov;
    const first = this.blend <= 0;
    this.blend = clamp(this.blend + (up ? dt / C.in : -dt / C.out), 0, 1);
    const k = this.blend * this.blend * (3 - 2 * this.blend), fast = up && !still ? smoothstep(250 * LMPH, 520 * LMPH, this.v) : 0;
    this.wide += ((fast * (behind ? C.fov : C.fovSeat)) - this.wide) * (1 - Math.exp(-dt * 2));
    const Y = this.Y.set(0, 1, 0).applyQuaternion(root.quaternion), F = this.Z.set(0, 0, -1).applyQuaternion(root.quaternion);
    if (first) { this.upS.copy(Y); this.fwdS.copy(F); }
    this.upS.lerp(Y, 1 - Math.exp(-dt * C.turn)).normalize(); this.fwdS.lerp(F, 1 - Math.exp(-dt * 11)).normalize();
    if (behind) {
      this.P.copy(root.position).addScaledVector(this.fwdS, -C.back * (portrait ? 1.08 : 0.86)).addScaledVector(this.upS, C.up * (portrait ? 1.1 : 0.9));
      const look = this.X.copy(root.position).addScaledVector(this.fwdS, C.ahead).addScaledVector(this.upS, 1);
      this.Q.setFromRotationMatrix(this.M.lookAt(this.P, look, this.upS));
      wantP.lerp(this.P, k); wantQ.slerp(this.Q, k);
    }
    return fov + this.wide;
  }
  private wide = 0;

  /** once a frame. `far`: the camera's far plane; `night` 0..1; `show`: the freeways' Pursuit */
  frame(dt: number, far: number, night: number, retro: boolean, still: boolean, show: boolean) {
    const G = this.look, L = this.laid;
    if (!G || !L || this.mode === '') { this.group.visible = false; return; }
    if (this.halted) dt = 0;
    const down = this.mode === 'gone', up = this.mode === 'ride';
    if (down) this.fade = Math.max(0, this.fade - dt / K.fade);
    this.sky = clamp(this.sky + (up ? dt / K.sky[0] : -dt / K.sky[1]), 0, 1); this.edge = clamp(this.edge + (down ? -dt : dt) / 1.6, 0, 1);
    this.group.visible = show && (this.fade > 0 || this.sky > 0);
    if (!this.group.visible) { if (down && this.fade <= 0 && this.sky <= 0) this.mode = this.since > 0 ? 'gone' : ''; return; }
    G.group.visible = true; G.group.position.set(L.ax - ORIGIN.x, 0, L.az - ORIGIN.z);
    const u = G.u; u.uT.value = still ? 0 : this.clock; u.uTip.value = this.tip; u.uFade.value = this.fade; u.uFar.value = far; u.uRetro.value = retro ? 1 : 0; u.uNight.value = night;
    u.uSky.value = this.sky * this.sky * (3 - 2 * this.sky); u.uSkyFar.value = this.edge * K.skyFar; u.uUp.value = smoothstep(0, 1, this.sky * 1.4 + (L.done ? this.edge * 0.5 : 0));
    u.uFirst.value = up ? Math.max(0, u.uFirst.value - dt * 1.4) : L.done && !down ? smoothstep(0, 1, this.edge * 1.2) : u.uFirst.value;
    // the city lies on the ground under you, lit by how high you are
    u.uHigh.value = up ? smoothstep(16, 110, this.sp.high) : 0; G.city.visible = up && u.uHigh.value > 0.01; u.uO.value.set(ORIGIN.x, ORIGIN.z);
    if (G.city.visible) G.city.position.set(this.sp.x - L.ax, this.sp.y - this.sp.high - 1, this.sp.z - L.az);
    G.ribbon.visible = this.fade > 0 && L.made > 1; G.glow.visible = this.fade > 0 && L.done; G.sky.visible = this.sky > 0 || this.edge > 0;
  }
}
