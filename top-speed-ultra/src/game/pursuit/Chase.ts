// Pursuit, crazier with every heat (owner, 2026-12-21; owner-refs/briefs/pursuit-crazier-2026-12-21.md): the one object
// Game talks to. It holds the rules, each in its own file (heat, farLeft, Strips, Cans, drive, Squad, Air, radio), runs
// them once a step from Game.pursuitTick, and says what happened (`on`), so Game only has to make the noise and draw it.
//   Game.start           chase.reset(...)
//   Game.simulate        chase.drive(dt, phys) before the physics: the nitro's push, the lost tyres
//   Game.simulate        chase.passed(...) for every pass that counted
//   Game.pursuitTick     chase.tick(...), then reads heat, rate, tyres, burn ...
// Deterministic from its seed and the same driving, like the traffic. Nothing allocated while driving but the police
// cars themselves and the log (at events only).

import type { Network } from '../world/Network';
import type { PassEvent, PlayerView, Traffic } from '../traffic/Traffic';
import type { CarPhysics } from '../vehicle/Physics';
import type { Pickups } from '../pickups';
import { clamp, MPH, rng } from '../util';
import { CHASE } from './table';
import { HeatBar, type Feat } from './heat';
import { FarLeft } from './farLeft';
import { Burn, planted, Tyres } from './drive';
import { Strips, stripAhead, type Strip } from './Strips';
import { offItems } from './ahead';
import { Cans, type Can } from './Cans';
import { Squad, type Row } from './Squad';
import { Jets, Searchlight } from './Air';
import { SwatWall, type Wall } from './Wall';
import { Parked } from './Parked';
import { Cutter } from './Cutter';
import { StreetSquad } from './Street';
import type { StreetChase } from '../anaheim/StreetChase';
import { RadioLine, type LineId } from './radio';

export type ChaseEvent = 'heat' | 'cooled' | 'losing' | 'found' | 'spikes' | 'hit' | 'tyres' | 'nitro' | 'chain' | 'can' | 'call' | 'boom' | 'light' | 'dark' | 'wave' | 'row' | 'fast' | 'gold' | 'swat' | 'past' | 'six' | 'cut' | 'charge';
/** what the HUD draws of the next danger ahead: its lanes left to right, '1' closed, '0' a way through */
export interface Hazard { kind: 'strip' | 'block' | 'truck' | 'wedge' | 'swat' | 'parked' | 'cut' | 'charge'; lanes: string; left: boolean; dist: number; secs: number }
export interface ChaseStart { seed: number; heat: number; top: number; mass: number }

export class Chase {
  readonly bar = new HeatBar();
  readonly far = new FarLeft();
  readonly tyres = new Tyres();
  readonly burn = new Burn();
  readonly strips = new Strips();
  readonly cans = new Cans();
  readonly squad = new Squad();
  readonly streets = new StreetSquad();
  readonly light = new Searchlight();
  readonly jets = new Jets();
  readonly wall = new SwatWall();
  readonly parked = new Parked();          // Unstoppable Heat's rows of parked police
  readonly cut = new Cutter();             // Heat 5's interceptor
  private charged = false;                 // the wrong-way police have been called this run
  readonly radio = new RadioLine();
  /** what happened, the moment it does (Game: sound, shake, notices; tests: the timeline) */
  on: (e: ChaseEvent, info: string) => void = () => {};
  t = 0;
  seed = 1;                                         // this run's own
  // (tests) parts switched off, to measure the others
  rules = { spikes: true, nitro: true, waves: true, light: true, jets: true, fast: true, swat: true, cut: true };
  /** Heat 6 (CHASE.six): no brakes, 225 mph at least, and no way back; `sixT`: s of it so far */
  six = false; sixT = 0;
  private topOwn = 94; private mass = 1480;
  private fastT = 0;
  private r = rng(1);
  private side = 0; private sideT = 9; private sideGap = 9;
  private city = false; private fired = 0;          // on Anaheim's streets; the speed you had when the nitro there fired
  private cityPath: unknown = null; private cityD = 0;
  private warned = false;
  private hid = 0; private hidT = 0; private told = 9;                // strips hit while hiding, and s since the last
  private was = 0;                                  // the light's state last step
  idle = false;                                     // hiding in the far left after the lesson: nothing is earned there
  gold = 0; golds = 0; private miss = 0;            // s left of a golden run, how many, and s of the jets' call it was not one
  opened = false;                                   // the run's first line has been said
  // the Autopilot has the wheel (Game sets it, pursuit/Drops.ts): how it drives is not the player hiding, and nobody loses the
  // police by being driven: the far left's clock and the losing wait. False all through a run that never meets its ring
  pilot = false;

  reset(o: ChaseStart) {
    this.t = 0; this.six = false; this.sixT = 0; this.seed = o.seed; this.topOwn = o.top; this.mass = o.mass; this.r = rng(o.seed);
    this.bar.reset(o.heat); this.far.reset(); this.tyres.reset(); this.burn.reset(); this.strips.reset(); this.cans.reset(o.seed + 3);
    this.squad.reset(o.seed + 7, o.heat); this.light.reset(); this.jets.reset(o.seed + 11); this.radio.reset(); this.wall.reset(o.seed + 19); this.parked.reset(o.seed + 23); this.cut.reset(o.seed + 29); this.charged = false; this.wall.room = (p, s) => this.parked.free(p, s, CHASE.six.park.wall); this.due = this.beat = this.bare = this.net = this.named = false;
    this.streets.reset(o.seed + 13); this.city = false; this.cityPath = null; this.fired = 0; this.hid = this.hidT = 0; this.told = 9; this.cans.strict = true;
    if (o.heat >= 5) { this.jets.arm(0, true); this.wall.arm(true); }
    this.fastT = CHASE.fast.every[0] * 0.6; this.side = 0; this.sideT = 9; this.warned = false; this.was = 0;
    this.idle = false; this.gold = this.golds = this.miss = 0; this.opened = false;
  }
  get heat() { return this.bar.heat; }
  /** the heat set from outside (the suite's checks): the bar and the police follow */
  setHeat(h: number) { if (h < 5) this.six = false; const up = h > this.bar.heat; this.bar.set(h); this.squad.setHeat(h, up); this.jets.arm(this.t, h >= 5); this.wall.arm(h >= CHASE.swat.from); }
  get top() { return this.topOwn; }
  /** points a second */
  get rate() { return (this.six ? CHASE.six.worth : 1) * this.rate5; }
  private get rate5() { return this.idle ? 0 : this.gold > 0 ? CHASE.hold.points * this.bar.heat * CHASE.hold.most : this.bar.rate; }
  /** what a second of Heat 5 is worth now, as the HUD shows it */
  get worth() { return this.idle ? 0 : this.gold > 0 ? CHASE.hold.most : this.bar.worth; }

  /** before the physics, after the car's own systems have written its forces */
  drive(dt: number, p: CarPhysics, brake = 0) {
    if (this.city) {
      const S = CHASE.street;
      this.tyres.drive(dt, p, this.mass, S.spikes.mph / MPH, 1);
      if (this.tyres.flat <= 0) this.burn.drive(p, this.mass, this.fired, S.nitro.push, S.nitro.mph, brake);
      return;
    }
    if (this.tyres.flat > 0 || !this.burn.grips) p.grip *= planted(p.vx);
    p.bend = CHASE.planted.bend;
    // (Heat 6: the pedal is on the floor and the brakes are gone; every car gets to its minimum and a little over)
    if (this.six && !this.pilot && !this.ends && this.tyres.flat <= 0) { const S = CHASE.six; p.ext.fx += this.mass * S.push * clamp(((S.mph + S.over) / MPH - p.vx) / 4, 0, 1); }
    this.tyres.drive(dt, p, this.mass, this.topOwn);
    if (this.tyres.flat <= 0) this.burn.drive(p, this.mass, this.topOwn, undefined, undefined, brake);
  }

  /** a pass that counted (Game's own rule): it feeds the bar; one on each side within half a second is threading them */
  passed(ps: PassEvent, v: PlayerView) {
    const B = CHASE.bar, side = Math.sign(v.d - ps.car.d) || 1;
    let f: Feat = ps.close ? 'near' : 'pass';
    if (this.side && side !== this.side && this.sideT <= B.threadS && ps.gap < B.threadGap && this.sideGap < B.threadGap) { f = 'thread'; this.side = 0; }
    else { this.side = side; this.sideT = 0; this.sideGap = ps.gap; }
    this.bar.feat(f);
    return f;
  }

  /** on the rims for going back to hide once too often: this one can end the run */
  get caught() { return this.tyres.flat > 0 && this.tyres.cap > 0; }
  /** the road ahead is kept clear for the Golden Ribbon a few seconds: no new wave, spikes or jets; the units on you, the nitro and
   * the fast cars go on (Game sets it; false in a run that isn't due one) */
  clear = false;
  bare = false;                            // no new SWAT wall (Game: the Golden Ribbon may be due soon)
  /** how near a unit has to be to be on you while the tyres are gone (m) */
  onYou(m: number) { return this.caught ? Math.max(m, CHASE.spikes.againM) : m; }
  /** how much of the run's own traffic is still on the road */
  get thin() { return this.six ? CHASE.six.thin : CHASE.thin[this.bar.heat]; }
  /** near a road's end or on a ramp (the last step's `calm`): the brakes are there again, or no corner could be taken */
  ends = false;
  /** Heat 6 begins (the suite and the owner's preview call it too) */
  goSix() {
    if (this.six) return; this.six = true; this.sixT = 0; this.bar.lost = 0; this.warned = false; this.beat = false;
    this.jets.next = this.t + CHASE.six.roar + 6; this.jets.called = false;
    // (no spikes from here on (owner, 2026-12-29): you can't brake for them. Those on the road, and those on their way, are off)
    for (const k of this.strips.list) k.live = false; for (const k of this.squad.rows) if (k.live && k.kind === 'strip') k.met = true;
    this.wall.rush = true; this.radio.say('heat6', this.t, true); this.on('six', '');
  }
  // the traffic's own pace: as fast as the heat needs (Game's Heat 4 and Heat 5 numbers), easing in before the heat comes
  pace(p4: number, p5: number) {
    const b = this.bar.bar, k = CHASE.paceIn, u4 = clamp((b - (4 - k)) / k, 0, 1), u5 = clamp((b - (5 - k)) / k, 0, 1);
    const five = 1 + (p4 - 1) * u4 + (p5 - p4) * u5;
    return this.six ? five + (CHASE.six.pace - five) * clamp(this.sixT / CHASE.six.ease, 0, 1) : five;
  }

  /**
   * One step of the run, after the car and the traffic have moved. `floor`: m/s, 0 where none applies now; `held`: the
   * police held off (a test); `calm`: nothing new on the road here (a ramp, a road's end). Returns +1 when the heat rose,
   * -1 when it cooled.
   */
  tick(dt: number, v: PlayerView, T: Traffic, net: Network, roads: Pickups, floor: number, held: boolean, calm: boolean): number {
    const kept = calm || this.clear; this.ends = calm;
    if (this.six) { this.sixT += dt; this.bar.lost = 0; }
    else if (this.bar.heat >= 5 && this.bar.held >= CHASE.six.after && !kept && !held && !this.pilot && !this.idle && this.tyres.flat <= 0 && this.jets.open <= 0 && !this.jets.called && !this.wall.next(v)?.called) this.goSix();
    this.t += dt; this.sideT += dt;
    const t = this.t, bar = this.bar, R = this.rules;
    // hiding, once it has been answered with spikes: nothing is earned there (the clock of it is the far left's own, below)
    this.idle = !this.pilot && v.path.main && v.path.lanes >= 3 && this.strips.byWhy.hide > 0 && this.far.stay >= CHASE.spikes.idle && FarLeft.in(v.d, v.path.edgeL);
    this.opening(t, 'heat1');
    const back = this.squad.near, went = bar.tick(dt, t, v.v - floor, this.pilot && (back < 0 || back > CHASE.hold.lose) ? CHASE.hold.lose : back, this.idle);
    if (went) {
      this.squad.setHeat(bar.heat, went > 0);
      this.went(went, t);
    }
    this.losing(t);

    // the tyres, the nitro
    const flat = this.tyres.flat; this.tyres.tick(dt); this.burn.tick(dt);
    if (flat > 0 && this.tyres.flat <= 0) this.on('tyres', 'back');

    // the SWAT wall in the far left (Heat 5): it is where it is, so everything after this keeps clear of it
    const w = this.swat(dt, t, v, T, net, R.swat && bar.heat >= CHASE.swat.from && !held, kept || this.bare), wallS = w ? (w.s - v.s) / Math.max(20, v.v) : 99, by = CHASE.swat.calm;

    if (this.six) this.parked.tick(dt, this.sixT, v, T, roads, this.sixT >= CHASE.six.park.from && !kept && !held && !this.pilot, this.wall.list);

    // the jets first: what they do to the road decides what else may happen
    const jets = R.jets && bar.heat >= 5 && !held, soon = jets ? this.jets.in(t) : 1e9;
    if (soon < CHASE.jets.warn + CHASE.radio.gap && !this.jets.called) this.radio.reserve(0.2);
    if (jets) {
      const row = this.squad.next, busy = !!row && row.eta < CHASE.jets.warn + 1.5 || kept || this.radio.wait > 0 || Math.abs(wallS - CHASE.jets.warn) < by;
      const e = this.jets.tick(dt, t, busy);
      if (e === 'call') { this.radio.say('jets', t, false, true); this.miss = 0; this.on('call', ''); }
      else if (this.jets.called && (v.v < floor || this.idle || this.tyres.flat > 0 || this.squad.near < 0 || this.squad.near > CHASE.jets.near)) this.miss += dt;
      if (e === 'boom') {
        if (this.miss <= CHASE.jets.miss) { this.gold = CHASE.jets.open; this.golds++; this.on('gold', ''); }
        T.part(v, CHASE.jets.open, CHASE.jets.slow, CHASE.jets.reach); this.squad.breathe(CHASE.jets.hang);
        if (this.six) { const [a, b] = CHASE.six.jets; this.jets.next = t + a + (b - a) * this.r(); }
        this.cans.gift(t); this.on('boom', String(this.jets.passes));
      }
    } else if (this.jets.open > 0) this.jets.open = Math.max(0, this.jets.open - dt);

    if (this.gold > 0) {
      this.gold = bar.heat >= 5 ? this.gold - dt : 0; this.radio.reserve(0.2);
      if (this.gold <= 0) { this.gold = 0; this.beat = bar.heat >= 5; }
    }
    // (its line waits for the SWAT wall's, a second or two)
    if (this.beat && (bar.heat < 5 || (this.radio.left <= 0 && !this.due))) { this.beat = false; if (bar.heat >= 5) this.radio.say('outran', t, true); }

    // the searchlight, and what it does to the units
    if (R.light) this.light.tick(dt, held || this.six ? 0 : bar.heat, v, T, net);      // (Unstoppable Heat: Air One gives the sky to the jets)
    this.lit(t);
    T.still = CHASE.still[bar.heat];
    T.cop.hang = this.squad.air > 0 && bar.heat >= 2 ? CHASE.hang : 0;
    T.cop.cap = bar.heat >= 5 ? this.topOwn * CHASE.hold.outrun : 0;
    T.cop.mul = this.light.close; T.cop.tapFrom = 6.5; T.cop.see = CHASE.hold.see; T.cop.look = CHASE.hold.look;

    // the police
    const waves = this.squad.waves, hard = bar.heat >= 5 ? clamp(bar.held / CHASE.waves.hardAt, 0, 1) : 0;
    this.squad.tick(dt, t, v, T, this.strips, roads, held, hard, bar.heat >= 5 ? bar.lost : 0, kept || this.six || !R.waves || (jets && soon < 9) || this.jets.open > 2);
    // the interceptor, in the air between two waves
    if (this.cut.unit || bar.heat >= 5) {
      const ready = R.cut && !this.six && !kept && !held && !this.pilot && !this.idle && this.tyres.flat <= 0 && this.jets.open <= 1 && !this.jets.called && (!jets || soon > 6.5);
      if (this.cut.unit && (this.six || bar.heat < 5 || held)) this.cut.off(T);
      else if (this.cut.tick(dt, v, T, this.squad, ready, w && w.s > v.s ? wallS : 99)) { this.radio.say('cut', t); this.on('cut', ''); }
    }
    if (this.six && !this.charged) { const k = this.parked.next(v); if (k?.charge && k.s - v.s < 6 * v.v) { this.charged = true; this.radio.say('charge', t); this.on('charge', ''); } }
    if (this.squad.waves !== waves) {
      const rec = this.squad.log[this.squad.log.length - 1], first = rec.rows[0];
      this.on('wave', rec.rows.map((k) => k.kind).join(' '));
      // (Heat 3's own line is about its spikes, and its first wave is a roadblock: each is called as it comes)
      if (this.net) { const spikes = first.kind === 'strip', said = this.radio.say(spikes ? 'heat3' : first.kind, t, !this.named); this.named = true; if (spikes && said) this.net = false; }
      else if (bar.since > 2.5) this.radio.say(first.kind, t);
    }

    // hiding in the far left: spikes (not into a roadblock's own row, and not in a breath: they wait, and come after)
    const p = v.path, n = p.lanes;
    if (p.main && n >= 3 && !held && !this.pilot) {
      const inside = FarLeft.in(v.d, p.edgeL) && v.v > 12, row = this.squad.next;
      const secs = stripAhead(v.v) / Math.max(20, v.v), clash = (!!row && Math.abs(row.eta - secs) < 2.2) || wallS < secs + by;
      const wait = kept || this.six || !R.spikes || clash || this.squad.air > 0.6 || this.tyres.flat > 0 || this.jets.open > 0 || !!this.hiding || roads.byJunction(p, v.s + stripAhead(v.v));
      if (this.far.tick(dt, inside, wait)) this.layHere(v, t, roads);
    }
    const hit = this.strips.tick(v);
    this.hidT += dt; if (this.hidT > CHASE.spikes.againForget) { this.hid = 0; this.told = 9; }
    if (hit && hit.why === 'hide') this.told = Math.min(this.told, CHASE.spikes.again[this.bar.heat]);   // (the strictest heat you hid at: cooling off does not start it over)
    const A = CHASE.spikes, more = hit && hit.why === 'hide' ? this.hid + 1 - this.told : -1;      // (0 the first repeat, 1 the next ...)
    if (hit && this.tyres.hit(more < 0 ? undefined : Math.min(A.longest, A.flat + A.longer * (more + 1)), more < 0 ? 0 : v.v * Math.max(A.lowest, A.againTop - A.lower * more))) { if (hit.why === 'hide') { this.hid++; this.hidT = 0; } this.burn.left = 0; this.burn.link = 0; this.radio.say('hit', t); this.on('hit', hit.why); }

    // nitro
    const can = this.cans.tick(t, v, T, net, roads, this.strips, this.six ? this.shut6(v) : this.squad.closed, held || calm || !R.nitro);
    if (can) this.take(can);

    // a fast car in the far left lane now and then
    this.fastT -= dt;
    if (this.fastT <= 0 && R.fast && p.main && n >= 3 && !held && !calm) {
      const F = CHASE.fast, sp = clamp(v.v * F.share, F.mph[0] / MPH, F.mph[1] / MPH);
      if (T.spawnFast(p, v.s + T.viewAhead * F.ahead, sp)) { this.fastT = F.every[0] + (F.every[1] - F.every[0]) * this.r(); this.on('fast', (sp * MPH).toFixed(0)); }
      else this.fastT = 1.5;
    }
    this.radio.tick(dt);
    return went;
  }

  // the run's first line, once it is rolling (never over the intro: nothing of this runs until control)
  private opening(t: number, id: LineId) {
    if (this.opened || t < CHASE.radio.first) return;
    this.opened = true;
    if (id !== 'heat1' || this.bar.heat === 1) this.radio.say(id, t);
  }
  // Heat 3's line waits for what comes first (`net`: its spikes are still to be called; `named`: its first wave has been)
  private net = false; private named = false;
  // the heat went up or down: its line on the radio, the jets booked or called off
  private went(went: number, t: number) {
    const bar = this.bar;
    this.jets.arm(t, bar.heat >= 5 && this.rules.jets); this.wall.arm(bar.heat >= CHASE.swat.from);
    this.warned = false;
    this.net = went > 0 && bar.heat === 3 && this.rules.waves && !this.city; this.named = false;
    if (!this.net) this.radio.say(went > 0 ? (`heat${bar.heat}` as LineId) : 'lost', t, true);
    this.on(went > 0 ? 'heat' : 'cooled', String(bar.heat));
  }
  // the wall this step: the next one ahead, and what is said when it is called or shaved past
  private due = false; private beat = false;
  private view6: PlayerView | null = null; private readonly both6 = (a: number, b: number, follow = false) => this.squad.closed(a, b, follow) | this.parked.closed(this.view6!, a - 0.5, b + 0.5);
  private shut6(v: PlayerView) { this.view6 = v; return this.both6; }
  private swat(dt: number, t: number, v: PlayerView, T: Traffic, net: Network, on: boolean, calm: boolean): Wall | null {
    const X = this.wall; T.walls = X.list; T.strips = this.six ? this.parked.rows : this.strips.list;
    const w = X.tick(dt, t, v, T, net, on, calm, this.squad);
    if (w && !w.passed) { this.due = true; this.on('swat', w.secs.toFixed(1)); }
    else if (w && !w.hit) { if (w.gap < CHASE.swat.shave) this.bar.feat('near'); this.on('past', w.gap.toFixed(2)); }
    const n = this.squad.wall = X.next(v);
    // (its line: the air is kept free for it, and it waits only for the end of the one that is on)
    if (n && !n.called && n.s - v.s < v.v * (CHASE.swat.call + CHASE.radio.show + 0.3)) this.radio.reserve(0.2);
    if (this.due && this.radio.left <= 0) { this.due = false; if (n?.called) { this.radio.say('wall', t, true); this.radio.ease(CHASE.swat.quiet); } }
    return n;
  }
  private losing(t: number) {
    const bar = this.bar;
    if (bar.losing >= 0 && !this.warned) { this.warned = true; this.on('losing', bar.losing.toFixed(0)); this.radio.say('losing', t); }
    else if (this.warned && bar.lost === 0) { this.warned = false; this.on('found', ''); }
  }
  private lit(t: number) {
    const lit = this.light.state === 'locked' ? 1 : this.light.state === 'lost' ? 2 : 0;
    if (lit !== this.was) { this.was = lit; if (lit === 1) this.on('light', ''); else if (lit === 2) { this.on('dark', this.light.why); this.radio.say('dark', t); } }
  }

  /**
   * One step of the run on Anaheim's streets: the same ladder, scaled (Street.ts). `canSpawn`: a unit may join out of your
   * sight now; `held`: the police held off (a test). Returns +1 when the heat rose, -1 when it cooled.
   */
  tickStreet(dt: number, v: PlayerView, T: Traffic, net: Network, roads: Pickups, city: StreetChase, canSpawn: boolean, held: boolean): number {
    this.t += dt; const t = this.t, bar = this.bar, R = this.rules, S = CHASE.street, Q = this.streets;
    if (!this.city) { this.city = true; this.cans.strict = false; this.six = false; }
    T.strips = this.strips.list; T.aroundStrips(dt, v, city.first(v.path));
    this.opening(t, 'street');
    const went = bar.tick(dt, t, v.v - S.floor / MPH, Q.near);
    if (went) { Q.setHeat(went > 0); this.went(went, t); }
    this.losing(t);
    const flat = this.tyres.flat; this.tyres.tick(dt); this.burn.tick(dt);
    if (flat > 0 && this.tyres.flat <= 0) this.on('tyres', 'back');
    if (city.braking && this.burn.left > 0) { this.burn.left = 0; this.burn.cold = 0; }      // (a red light has the brakes)

    const jets = R.jets && bar.heat >= 5 && !held, soon = jets ? this.jets.in(t) : 1e9;
    if (soon < CHASE.jets.warn + CHASE.radio.gap && !this.jets.called) this.radio.reserve(0.2);
    if (jets) {
      const e = this.jets.tick(dt, t, this.radio.wait > 0);
      if (e === 'call') { this.radio.say('jets', t, false, true); this.on('call', ''); }
      else if (e === 'boom') { this.jets.open = S.jets.open; city.district.traffic.part(S.jets.open, S.jets.pull); Q.air = Math.max(Q.air, S.jets.open); this.on('boom', String(this.jets.passes)); }
    } else if (this.jets.open > 0) this.jets.open = Math.max(0, this.jets.open - dt);

    // (round a corner the offsets are another street's: the light comes round with you)
    if (this.cityPath !== v.path) { if (this.cityPath) this.light.shift(v.d - this.cityD); this.cityPath = v.path; }
    this.cityD = v.d;
    if (R.light) this.light.tick(dt, held ? 0 : bar.heat, v, T, null, S.light.r, S.light.shake);
    this.lit(t);

    const what = Q.tick(dt, t, bar.heat, v, T, city, this.strips, this.cans, this.light.close, canSpawn, held || !R.waves || (jets && soon < 5));
    if (what) { this.radio.say(what === 'truck' ? 'truck' : 'lane', t); this.on('row', what); }
    const hit = this.strips.tick(v);
    if (hit && this.tyres.hit(S.spikes.flat)) { this.burn.left = 0; this.burn.link = 0; this.radio.say('hit', t); this.on('hit', hit.why); }
    const can = this.cans.tick(t, v, T, net, roads, this.strips, this.squad.closed, true);
    if (can) { if (this.burn.left <= 0) this.fired = v.v; this.take(can); }
    this.radio.tick(dt);
    return went;
  }

  private take(c: Can) {
    const chained = this.tyres.flat > 0 ? false : this.burn.fire(this.city ? CHASE.street.nitro.burn : undefined);
    this.bar.feat(chained ? 'chain' : 'nitro');
    this.on(chained ? 'chain' : 'nitro', c.dare);
  }
  // a strip laid for hiding, still ahead
  private get hiding(): Strip | null { for (const k of this.strips.list) if (k.live && !k.passed && k.why === 'hide') return k; return null; }
  // across the lane you are hiding in: the far left lane, the shoulder if that is where you are; from Heat 4 both
  private layHere(v: PlayerView, t: number, roads: Pickups) {
    const p = v.path, on = FarLeft.shoulder(v.d, p.edgeL), both = this.bar.heat >= CHASE.spikes.shoulderFrom;
    const wide = this.far.level >= CHASE.spikes.wideFrom && p.lanes >= 4;    // (tick() has counted this one)
    const mask = wide ? 0b11 : on && !both ? 0 : 1, ahead = stripAhead(v.v), s = offItems(roads.list, p, v.s + ahead, mask, ahead > 240); if (s < 0 || s > p.end - 200) return;
    if (this.strips.lay(p, s, mask, on || both || wide, false, 'hide', v, t)) { this.radio.say('spikes', t); this.on('spikes', on ? 'shoulder' : 'lane'); }
  }

  /** the Busted meter after a strip: with a unit on you it creeps up, never past its share (Game's meter is `most` long) */
  meter(dt: number, bust: number, near: number, most: number, within: number) {
    if (this.tyres.flat <= 0 || near < 0 || near > within) return bust;
    const cap = most * (this.caught ? CHASE.spikes.againMost : CHASE.spikes.meterMost);
    return bust >= cap ? bust : Math.min(cap, bust + CHASE.spikes.meter * dt);
  }

  /** the next danger ahead, for the HUD's lane arrow (null: none in sight) */
  hazard(v: PlayerView, T: Traffic): Hazard | null {
    const p6 = this.six ? this.parked.next(v) : null, w6 = p6 && this.wall.next(v), m6 = p6 ? p6.s - v.s : 0;
    const c6 = p6 ? this.parked.closing(p6) : 0;
    if (p6 && m6 < CHASE.six.park.see * (v.v + c6) && !(w6?.called && w6.s < p6.s)) {
      let l = ''; for (let i = 0; i < p6.lanes; i++) l += p6.mask & (1 << i) ? '1' : '0'; return { kind: p6.charge ? 'charge' : 'parked', lanes: l, left: false, dist: Math.max(0, m6), secs: Math.max(0, m6) / Math.max(8, v.v + c6) };
    }
    const cu = this.cut.unit;
    if (cu && this.cut.phase !== 'past' && cu.path === v.path && cu.s > v.s) {
      let l = ''; const at = v.path.laneOf(cu.d); for (let i = 0; i < v.path.lanes; i++) l += i === at ? '1' : '0'; return { kind: 'cut', lanes: l, left: false, dist: cu.s - v.s, secs: this.cut.secs(v, T) };
    }
    const p = v.path; let k: Strip | null = this.strips.next(v), row: Row | null = this.squad.next;
    if (row && row.kind === 'strip') row = null;
    const front = this.city ? this.streets.truck : null;
    if (front && !k && front.path === p && front.s > v.s) {
      let l = ''; for (let i = this.streets.first; i < p.lanes; i++) l += i === front.lane ? '1' : '0';
      return { kind: 'truck', lanes: l, left: false, dist: front.s - v.s, secs: (front.s - v.s) / Math.max(4, v.v - front.v) };
    }
    const ds = k ? k.s - v.s : 1e9;
    let dr = 1e9; if (row) for (const u of row.units) if (u.path === p) dr = Math.min(dr, u.s - v.s);
    const w = this.wall.next(v), dw = w ? Math.max(0, w.s - v.s) : 1e9, sp = Math.max(8, v.v), called = !!w?.called;
    const none = ds === 1e9 && dr === 1e9, useStrip = ds <= dr, dist = Math.max(0, Math.min(ds, dr)), secs = useStrip ? ds / sp : row ? Math.min(row.eta, dr / Math.max(8, v.v - 46)) : 1e9;
    if (!called && (none || dist > 420)) return null;
    const swat = called && (dw < Math.min(ds, dr) || dist > 420);
    // (the SWAT wall and what comes a few seconds before or after it are one danger: a lane shown open is open through both)
    const both = !!w && !none && Math.abs(dw / sp - secs) < CHASE.swat.both, own = none || (swat && !both) ? 0 : useStrip ? k!.mask : this.squad.shut(row!, v, T), all = (1 << p.lanes) - 1, mask = called && !both && (own | 1) === all ? own : own | (called || both ? 1 : 0);      // (the far left lane is shut from the wall's call until you are past it, whatever else comes; only a row well before it whose one way through is that lane keeps its arrow)
   
    let lanes = ''; for (let i = this.city ? this.streets.first : 0; i < p.lanes; i++) lanes += mask & (1 << i) ? '1' : '0';
    if (swat) return { kind: 'swat', lanes, left: true, dist: dw, secs: dw / sp };
    return { kind: useStrip ? 'strip' : (row!.kind as Hazard['kind']), lanes, left: called || both || (useStrip && k!.left), dist, secs };
  }
}
