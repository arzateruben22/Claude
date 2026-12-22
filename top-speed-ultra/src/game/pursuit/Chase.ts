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
import { Burn, Tyres } from './drive';
import { Strips, stripAhead, type Strip } from './Strips';
import { Cans, type Can } from './Cans';
import { Squad, type Row } from './Squad';
import { Jets, Searchlight } from './Air';
import { RadioLine, type LineId } from './radio';

export type ChaseEvent = 'heat' | 'cooled' | 'losing' | 'found' | 'spikes' | 'hit' | 'tyres' | 'nitro' | 'chain' | 'can' | 'call' | 'boom' | 'light' | 'dark' | 'wave' | 'row' | 'fast';
/** what the HUD draws of the next danger ahead: its lanes left to right, '1' closed, '0' a way through */
export interface Hazard { kind: 'strip' | 'block' | 'truck' | 'wedge'; lanes: string; left: boolean; dist: number; secs: number }
export interface ChaseStart { seed: number; heat: number; top: number; mass: number }

export class Chase {
  readonly bar = new HeatBar();
  readonly far = new FarLeft();
  readonly tyres = new Tyres();
  readonly burn = new Burn();
  readonly strips = new Strips();
  readonly cans = new Cans();
  readonly squad = new Squad();
  readonly light = new Searchlight();
  readonly jets = new Jets();
  readonly radio = new RadioLine();
  /** what happened, the moment it does (Game: sound, shake, notices; tests: the timeline) */
  on: (e: ChaseEvent, info: string) => void = () => {};
  t = 0;
  // (tests) parts switched off, to measure the others
  rules = { spikes: true, nitro: true, waves: true, light: true, jets: true, fast: true };
  private topOwn = 94; private mass = 1480;
  private fastT = 0;
  private r = rng(1);
  private side = 0; private sideT = 9; private sideGap = 9;
  private warned = false;
  private was = 0;                                  // the light's state last step

  reset(o: ChaseStart) {
    this.t = 0; this.topOwn = o.top; this.mass = o.mass; this.r = rng(o.seed);
    this.bar.reset(o.heat); this.far.reset(); this.tyres.reset(); this.burn.reset(); this.strips.reset(); this.cans.reset(o.seed + 3);
    this.squad.reset(o.seed + 7, o.heat); this.light.reset(); this.jets.reset(o.seed + 11); this.radio.reset();
    if (o.heat >= 5) this.jets.arm(0, true);
    this.fastT = CHASE.fast.every[0] * 0.6; this.side = 0; this.sideT = 9; this.warned = false; this.was = 0;
  }
  get heat() { return this.bar.heat; }
  /** the heat set from outside (the suite's checks): the bar and the police follow */
  setHeat(h: number) { const up = h > this.bar.heat; this.bar.set(h); this.squad.setHeat(h, up); this.jets.arm(this.t, h >= 5); }
  get top() { return this.topOwn; }
  /** points a second */
  get rate() { return this.bar.rate; }

  /** before the physics, after the car's own systems have written its forces */
  drive(dt: number, p: CarPhysics) {
    this.tyres.drive(dt, p, this.mass, this.topOwn);
    if (this.tyres.flat <= 0) this.burn.drive(p, this.mass, this.topOwn);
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

  // the traffic's own pace: as fast as the heat needs (Game's Heat 4 and Heat 5 numbers), easing in before the heat comes
  pace(p4: number, p5: number) {
    const b = this.bar.bar, k = CHASE.paceIn, u4 = clamp((b - (4 - k)) / k, 0, 1), u5 = clamp((b - (5 - k)) / k, 0, 1);
    return 1 + (p4 - 1) * u4 + (p5 - p4) * u5;
  }

  /**
   * One step of the run, after the car and the traffic have moved. `floor`: m/s, 0 where none applies now; `held`: the
   * police held off (a test); `calm`: nothing new on the road here (a ramp, a road's end). Returns +1 when the heat rose,
   * -1 when it cooled.
   */
  tick(dt: number, v: PlayerView, T: Traffic, net: Network, roads: Pickups, floor: number, held: boolean, calm: boolean): number {
    this.t += dt; this.sideT += dt;
    const t = this.t, bar = this.bar, R = this.rules;
    const went = bar.tick(dt, t, v.v - floor, this.squad.near);
    if (went) {
      this.squad.setHeat(bar.heat, went > 0);
      this.jets.arm(t, bar.heat >= 5 && R.jets);
      this.warned = false;
      this.radio.say(went > 0 ? (`heat${bar.heat}` as LineId) : 'lost', t, true);
      this.on(went > 0 ? 'heat' : 'cooled', String(bar.heat));
    }
    if (bar.losing >= 0 && !this.warned) { this.warned = true; this.on('losing', bar.losing.toFixed(0)); this.radio.say('losing', t); }
    else if (this.warned && bar.lost === 0) { this.warned = false; this.on('found', ''); }

    // the tyres, the nitro
    const flat = this.tyres.flat; this.tyres.tick(dt); this.burn.tick(dt);
    if (flat > 0 && this.tyres.flat <= 0) this.on('tyres', 'back');

    // the jets first: what they do to the road decides what else may happen
    const jets = R.jets && bar.heat >= 5 && !held, soon = jets ? this.jets.in(t) : 1e9;
    if (soon < CHASE.jets.warn + CHASE.radio.gap && !this.jets.called) this.radio.reserve(0.2);
    if (jets) {
      const row = this.squad.next, busy = !!row && row.eta < CHASE.jets.warn + 1.5 || calm || this.radio.wait > 0;
      const e = this.jets.tick(dt, t, busy);
      if (e === 'call') { this.radio.say('jets', t, false, true); this.on('call', ''); }
      else if (e === 'boom') {
        T.part(v, CHASE.jets.open, CHASE.jets.slow, CHASE.jets.reach); this.squad.breathe(CHASE.jets.hang);
        this.cans.gift(t); this.on('boom', String(this.jets.passes));
      }
    } else if (this.jets.open > 0) this.jets.open = Math.max(0, this.jets.open - dt);

    // the searchlight, and what it does to the units
    if (R.light) this.light.tick(dt, held ? 0 : bar.heat, v, T, net);
    const lit = this.light.state === 'locked' ? 1 : this.light.state === 'lost' ? 2 : 0;
    if (lit !== this.was) { this.was = lit; if (lit === 1) this.on('light', ''); else if (lit === 2) { this.on('dark', this.light.why); this.radio.say('dark', t); } }
    T.cop.hang = this.squad.air > 0 && bar.heat >= 2 ? CHASE.hang : 0;
    T.cop.cap = bar.heat >= 5 ? this.topOwn * CHASE.hold.outrun : 0;
    T.cop.mul = this.light.close; T.cop.tapFrom = 6.5;

    // the police
    const waves = this.squad.waves, hard = bar.heat >= 5 ? clamp(bar.held / CHASE.waves.hardAt, 0, 1) : 0;
    this.squad.tick(dt, t, v, T, this.strips, roads, held, hard, bar.heat >= 5 ? bar.lost : 0, calm || !R.waves || (jets && soon < 9) || this.jets.open > 2);
    if (this.squad.waves !== waves) {
      const rec = this.squad.log[this.squad.log.length - 1], first = rec.rows[0];
      this.on('wave', rec.rows.map((k) => k.kind).join(' '));
      if (bar.since > 2.5) this.radio.say(first.kind, t);
    }

    // hiding in the far left: spikes (not into a roadblock's own row, and not in a breath: they wait, and come after)
    const p = v.path, n = p.lanes;
    if (p.main && n >= 3 && !held) {
      const inside = FarLeft.in(v.d, p.edgeL) && v.v > 12, row = this.squad.next;
      const secs = stripAhead(v.v) / Math.max(20, v.v), clash = !!row && Math.abs(row.eta - secs) < 2.2;
      const wait = calm || !R.spikes || clash || this.squad.air > 0.6 || this.tyres.flat > 0 || this.jets.open > 0 || !!this.hiding || roads.byJunction(p, v.s + stripAhead(v.v));
      if (this.far.tick(dt, inside, wait)) this.layHere(v, t);
    }
    const hit = this.strips.tick(v);
    if (hit && this.tyres.hit()) { this.burn.left = 0; this.burn.link = 0; this.radio.say('hit', t); this.on('hit', hit.why); }

    // nitro
    const can = this.cans.tick(t, v, T, net, roads, this.strips, this.squad.closed, held || calm || !R.nitro);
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

  private take(c: Can) {
    const chained = this.tyres.flat > 0 ? false : this.burn.fire();
    this.bar.feat(chained ? 'chain' : 'nitro');
    this.on(chained ? 'chain' : 'nitro', c.dare);
  }
  // a strip laid for hiding, still ahead
  private get hiding(): Strip | null { for (const k of this.strips.list) if (k.live && !k.passed && k.why === 'hide') return k; return null; }
  // across the lane you are hiding in: the far left lane, the shoulder if that is where you are; from Heat 4 both
  private layHere(v: PlayerView, t: number) {
    const p = v.path, on = FarLeft.shoulder(v.d, p.edgeL), both = this.bar.heat >= CHASE.spikes.shoulderFrom;
    const s = v.s + stripAhead(v.v); if (s > p.end - 200) return;
    if (this.strips.lay(p, s, on && !both ? 0 : 1, on || both, false, 'hide', v, t)) { this.radio.say('spikes', t); this.on('spikes', on ? 'shoulder' : 'lane'); }
  }

  /** the Busted meter after a strip: with a unit on you it creeps up, never past its share (Game's meter is `most` long) */
  meter(dt: number, bust: number, near: number, most: number, within: number) {
    if (this.tyres.flat <= 0 || near < 0 || near > within) return bust;
    const cap = most * CHASE.spikes.meterMost;
    return bust >= cap ? bust : Math.min(cap, bust + CHASE.spikes.meter * dt);
  }

  /** the next danger ahead, for the HUD's lane arrow (null: none in sight) */
  hazard(v: PlayerView): Hazard | null {
    const p = v.path; let k: Strip | null = this.strips.next(v), row: Row | null = this.squad.next;
    if (row && row.kind === 'strip') row = null;
    const ds = k ? k.s - v.s : 1e9;
    let dr = 1e9; if (row) for (const u of row.units) dr = Math.min(dr, u.s - v.s);
    if (ds === 1e9 && dr === 1e9) return null;
    const useStrip = ds <= dr, mask = useStrip ? k!.mask : row!.mask, dist = Math.max(0, Math.min(ds, dr));
    if (dist > 420) return null;
    let lanes = ''; for (let i = 0; i < p.lanes; i++) lanes += mask & (1 << i) ? '1' : '0';
    return { kind: useStrip ? 'strip' : (row!.kind as Hazard['kind']), lanes, left: useStrip ? k!.left : false, dist, secs: useStrip ? ds / Math.max(8, v.v) : row!.eta };
  }
}
