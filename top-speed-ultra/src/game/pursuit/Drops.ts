// The two finds of Pursuit, run by one hand (owner-refs/briefs/pursuit-drops-2026-12-21.md): the Autopilot (its ring on the road, the
// ride, its line of gems, the hand-over) and what a run has found. Game calls it in a few places and keeps nothing itself:
//
//   begin()   a run starts            settle()/close()  it ends, or an ad continued it
//   ask()     what the player's hands and foot want, every frame: a lean, or the car back
//   wheel()   before a physics step: true while the Autopilot has the wheel (it writes the controls)
//   tick()    after it, on Pursuit's own clock: the ring, the gems
//   frame()   the drawing: at most two draw calls more than without it
// What just happened is told once through `on` (Game makes the sounds, the police radio says the line).
//
// The loop track lays its sweeps with `gems.lay(...)`, passes the car's way to `gems.take(...)`, asks `finds.rideLeft()` before it lays
// them (gold, or silver when the day's ride is had) and writes the ride with `finds.ride(gold, silver)` as it ends.
import * as THREE from 'three';
import type { Controls } from '../input';
import type { Path } from '../world/Path';
import type { Network } from '../world/Network';
import type { PlayerView, Traffic } from '../traffic/Traffic';
import type { Pickups } from '../pickups';
import { SPEC, type CarPhysics } from '../vehicle/Physics';
import { RIM_R, rimB } from '../../preview/spec';
import { clamp, smoothstep } from '../util';
import { DROPS } from './drops-table';
import { Autopilot, type PilotEnd } from './autopilot';
import { Finds, type Box, type Send } from './finds';
import { GemLine, Gems, type Stone } from './gems';
import { Ring } from './ring';
import { wheelLight, type WheelLight } from './drops-look';
import type { FindsLeft } from '../../ultra/bridge';
import type { Planner } from './planner';
import type { Chase } from './Chase';

export type DropEvent = 'take' | 'gem' | 'silver' | 'hand' | PilotEnd;
/** the ride as the HUD shows it: how much is left (0..1), whether it is handing over, and its five stones: g taken, s silver taken, - not */
export interface PilotHud { left: number; secs: number; hand: boolean; line: string; got: string }

export class Drops {
  readonly group = new THREE.Group();
  readonly pilot = new Autopilot();
  readonly ring = new Ring();
  readonly gems = new Gems();
  readonly line = new GemLine(this.gems);
  readonly finds: Finds;
  on: (e: DropEvent, n: number) => void = () => {};
  /** the chase it is part of (Game's, once): the Autopilot reads its spikes and roadblocks, and it is told who drives */
  join(X: Chase) { this.pilot.X = X; }
  /** (tests) no rings come along by themselves */
  quietRing = false;
  quiet = false;                           // the Golden Ribbon stands on the road (Game): no ring meanwhile
  driven = 0;                              // s it has had the wheel in this run: not the player's own driving
  private got = '';
  private lean = 0; private want = 0; private ownSteer = false;
  private raw = 0; private held = 0; private heldT = 0;      // the lean as asked; the one that was already there as it let go, and for how long
  private pedal = false; private stale = false;              // the brake is down; it was already as the ring was driven through
  private handed = false;
  private firmT = 0; private firmWas = 0;                    // s the wheel has been pushed hard over while it drives; the side it already was on as it took over
  private was = { x: 0, y: 0, z: 0, ok: false };
  private light: WheelLight | null = null;

  constructor(box: Box | null, send: Send, left: () => FindsLeft, pay: (cash: number) => void) {
    this.finds = new Finds(box, send, left, pay);
    this.group.name = 'drops'; this.group.add(this.ring.group, this.gems.group);
  }

  /** a run starts (or the menu's drive: off). `on`: Pursuit on the freeways, the one place both finds are */
  begin(on: boolean, seed?: number) {
    this.off('off'); this.pilot.coast = -1;
    this.finds.begin(on); this.ring.reset(on, seed); this.gems.clear();
    // (everything it draws is made now, behind the loading screen: nothing is made or compiled while driving)
    if (on) { this.ring.ready(); this.gems.ready(); if (!this.light) { this.light = wheelLight(RIM_R - 0.012); this.light.mesh.visible = false; this.group.add(this.light.mesh); } }
    this.driven = 0; this.got = ''; this.want = this.lean = 0; this.ownSteer = false; this.held = this.raw = 0; this.pedal = this.stale = false; this.was.ok = false; this.mercy = 0;
  }
  /** the run is over, or stops being the player's own for a while: what it found is written, once */
  settle() { this.finds.settle(); }
  /** an ad continued the run: it finds nothing more */
  close() { this.finds.close(); }

  /** the player's own hands: `steer` -1..1 as asked, `brake` the pedal touched */
  ask(steer: number, brake: boolean) {
    this.want = Math.abs(steer) > 0.12 ? clamp(steer, -1, 1) : 0;
    const own = Math.abs(steer) > 0.05, h = this.held;
    this.raw = own ? clamp(steer, -1, 1) : 0;
    // (a lean from before the hand-over: gone once let go, a wish of his own once it moves on or the other way)
    if (h) {
      if (!own || steer * h < 0 || Math.abs(steer) > Math.abs(h) + DROPS.autopilot.heldMove) this.held = 0;
      else if (Math.abs(steer) < Math.abs(h)) this.held = this.raw;
    }
    this.ownSteer = own && !this.held;
    if (this.ownSteer) this.pilot.coast = -1;
    // (and a foot already on the brake at the ring asks for nothing: only a fresh press does)
    this.pedal = brake;
    if (!brake) this.stale = false;
    if (brake && !this.stale) this.pilot.give();
  }

  /** the ring driven through (or a test's hand): it has the wheel */
  take(T: Traffic) {
    const P = this.pilot;
    P.T = T; P.take();
    this.lean = 0; this.handed = false; this.got = ''; this.held = 0; this.stale = this.pedal;
    this.firmT = 0; this.firmWas = Math.abs(this.raw) >= DROPS.autopilot.takeAt ? Math.sign(this.raw) : 0;
    this.line.begin(this.finds.roadLeft(), !this.finds.open);
    this.on('take', 0);
  }
  /** it lets go at once (the car was put somewhere else, the run ended) */
  off(why: PilotEnd = 'off') { this.pilot.coast = -1; if (this.pilot.on) { this.pilot.stop(why); this.ended(why); } }
  private ended(why: PilotEnd) {
    this.line.end(); this.gems.hideThread();
    if (this.finds.open) this.ring.steered = 0;
    this.held = why === 'off' ? 0 : this.raw; this.heldT = why === 'steer' ? DROPS.autopilot.heldFor : 0;
    this.over = true; this.mercy = DROPS.autopilot.free;
    this.on(why, 0);
  }
  mercy = 0;                               // s still in which nobody is too slow: the car was only just given back (Game's Busted meter)
  /** the Autopilot has the wheel, or has only just given it back: no unit's meter fills */
  get spared() { return this.pilot.on || this.mercy > 0; }
  private over = false;                    // a ride just ended: the ring counts from here (tick)

  /** before a physics step. True while it drives: `c` is what it does */
  wheel(dt: number, c: Controls, p: CarPhysics, path: Path, T: Traffic, scale: number): boolean {
    const P = this.pilot;
    if (!P.on) {
      P.coasting(dt, c, p, path, T, scale);
      if (this.held && P.coast >= 0) {
        const A = DROPS.autopilot, w = smoothstep(A.heldFor, A.heldFor + A.heldIn, this.heldT += dt);
        c.steer += (this.raw - c.steer) * w;
        if (w >= 1) { this.held = 0; P.coast = -1; this.ownSteer = true; }
      } else this.held = 0;
      return false;
    }
    if (this.firm(dt)) { P.stop('steer'); this.ended('steer'); return this.wheel(dt, c, p, path, T, scale); }
    // (a lean is a wish, not a jerk: it comes and goes over a fifth of a second)
    this.lean += clamp(this.want - this.lean, -dt * 5, dt * 5);
    P.wish.lean = Math.abs(this.lean) < 0.05 ? 0 : this.lean;
    this.line.tell(P.wish);
    P.calm(T, path, p.s, p.d, p.vx);
    this.driven += dt;
    if (!P.drive(dt, c, p, path, T, scale)) { this.ended(P.ended); return false; }
    if (P.handing > 0 && !this.handed && P.giving < 0) { this.handed = true; this.on('hand', 0); }
    this.line.tick(P, path, p.s, (scout: Planner) => P.scan(scout, p, path, T, scale), SPEC.halfL, SPEC.halfW);
    return true;
  }

  /** the wheel pushed hard over, long enough: the player wants the car back */
  private firm(dt: number) {
    const A = DROPS.autopilot, on = Math.abs(this.raw) >= A.takeAt;
    if (!on || this.raw * this.firmWas < 0 || this.pilot.t >= A.secs) this.firmWas = 0;
    this.firmT = on && !this.firmWas ? this.firmT + dt : 0;
    return this.firmT >= A.takeFor;
  }

  /** after it, on Pursuit's clock */
  tick(dt: number, p: CarPhysics, v: PlayerView, T: Traffic, net: Network, pickups: Pickups, heat: number) {
    const X = this.pilot.X, near = this.ring.live || !this.pilot.on;
    if (this.mercy > 0) this.mercy -= dt;
    if (this.over) { this.over = false; this.ring.rideOver(pickups); }
    if (!this.quietRing && !this.quiet && this.ring.tick(dt, v, T, net, pickups, heat, this.ownSteer, this.pilot.on, near ? this.pilot.lying(v.path, p) : this.pilot.hazards, X)) this.take(T);
    const w = this.was, y = p.y + DROPS.gems.lift * 0.9;
    if (!w.ok || (p.x - w.x) ** 2 + (p.z - w.z) ** 2 > 400) { w.x = p.x; w.y = y; w.z = p.z; w.ok = true; }
    this.gems.take(dt, w.x, w.y, w.z, p.x, y, p.z, this.taken, T);
    w.x = p.x; w.y = y; w.z = p.z;
    // (one driven past fades behind)
    for (const g of this.gems.list) if (g.gone < 0 && g.path && (g.path !== v.path || g.s < v.s - 12)) this.gems.miss(g);
    if (this.pilot.on) this.gems.weave(dt, v.path, v.s, this.pilot.plan, this.pilot.age, 1);
  }
  private taken = (g: Stone) => {
    this.finds.take(g.gold); this.line.taken++;
    this.got += g.gold ? 'g' : 's';
    this.on(g.gold ? 'gem' : 'silver', this.line.taken);
  };

  /** the drawing. `wheel`: the steering wheel to light (the driver's seat), null from outside. `seat`: seen from it */
  frame(cam: THREE.Camera, night: number, show: boolean, still: boolean, s: number, wheel: THREE.Object3D | null, seat = false) {
    this.group.visible = show;
    const P = this.pilot, on = show && P.on && !!wheel;
    this.ring.frame(cam, night, show && !on, still);      // (from the seat it is behind you by now: never a third draw call)
    this.gems.frame(night, show, s, still, seat ? cam.position : null);
    const L = this.light;
    if (!L) return;
    L.mesh.visible = on;
    if (!on) return;
    // (a cabin built anew, another car or paint, has a new wheel)
    if (L.mesh.parent !== wheel) { wheel!.add(L.mesh); L.mesh.position.set(0, 0, rimB(0) + 0.002); }
    L.set(P.giving >= 0 ? 0 : P.left / DROPS.autopilot.secs, P.handing, still ? 0 : P.t, 1 - night);
  }

  get hud(): PilotHud | null {
    const P = this.pilot;
    if (!P.on) return null;
    const hand = P.handing > 0;
    return { left: clamp(P.left / DROPS.autopilot.secs, 0, 1), secs: Math.ceil(P.left), hand,
      line: hand ? 'Your wheel' : 'Autopilot',
      got: this.finds.open ? this.got.padEnd(DROPS.gems.line, '-') : '' };
  }
}
