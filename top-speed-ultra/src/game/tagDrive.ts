// One thumb can keep the chase going. Ease the same pedals and wheel as the
// driver. No change to tyres, power, position or time spent on the controls.
import type { Controls } from './input';
import type { Splash } from './splash';
import type { TrafficCar } from './traffic/Traffic';
import type { CarPhysics } from './vehicle/Physics';
import type { Path } from './world/Path';
import { clamp } from './util';

export class TagDrive {
  private stalled = 0;
  private backing = 0;
  private jamX = Infinity;
  private jamZ = Infinity;
  private turn = 1;
  // A nudge toward the coin chooses the lane. A harder steer, braking, or
  // steering back cancels it, and holding Splash alone never chooses it.
  private choice = 0;
  private coin?: { x: number; z: number };
  private readonly eased = {} as Controls;
  played = false;
  nextDrop = 0;
  assist = 0; // Side of an automatic pass or a lane selected by the driver.

  step(dt: number, input: Controls, p: CarPhysics, road: Path, twoWay: boolean, traffic: readonly TrafficCar[],
       rival: TrafficCar | undefined, paint: Splash, cop: boolean) {
    const v = p.vx;
    this.assist = 0;
    if ((input.gas ?? input.throttle) > .1 || Math.abs(input.steer) > .1 || paint.launched[0]) this.played = true;
    if (input.throttle < .2 || input.brake > .05 || input.handbrake || p.airborne) {
      this.choice = this.stalled = this.backing = 0;
      return input;
    }
    const c = Object.assign(this.eased, input);
    const h = road.heading(Math.min(road.len, p.s + Math.max(4, v * .6)));
    const angle = Math.atan2(Math.sin(p.psi - h), Math.cos(p.psi - h));
    // A two-way link shares one path for both directions. Lane zero
    // can be oncoming traffic, even at the very first intersection.
    const first = twoWay ? Math.floor(road.lanes / 2) : 0;
    const lane = Math.max(first, road.laneOf(p.d));
    const centre = road.laneCenter(lane);
    // A bumper against a wall: use the car's normal reverse for a short arc,
    // then drive out in the other lock. Brake or lift always cancels.
    if (this.backing > 0) {
      this.backing -= dt;
      c.steer = -this.turn; c.throttle = c.gas = 0; c.brake = .88;
      return c;
    }
    this.stalled = v > -1 && v < 1.8 && p.gear > 0 ? this.stalled + dt : 0;
    if (p.auto && this.stalled > .95) {
      // A shallow arc can bring us right back to a stop at the closed end of a connector.
      // On a repeat, or already at the end, give the front wheels enough room to clear it.
      const corner = p.s > road.len - 3 || Math.hypot(p.x - this.jamX, p.z - this.jamZ) < 7;
      this.jamX = p.x; this.jamZ = p.z;
      this.stalled = 0; this.backing = corner ? 2.4 : 1.52;
      this.turn = Math.sign(Math.abs(angle) > .3 ? angle : centre - p.d) || 1;
    }
    if (p.gear < 0 || v < 0) { c.steer = this.turn; return c; }

    // Let go of the wheel to settle in the lane. Full lock always wins.
    const outside = Math.abs(centre - p.d) > road.laneWidth * .7;
    let offset = centre - p.d;
    let limit = 22;
    const at = paint.bag.on ? paint.bag : cop ? rival : null;
    if (at) {
      const dx = at.x - p.x, dz = at.z - p.z;
      const ahead = dx * Math.sin(p.psi) + dz * Math.cos(p.psi);
      const side = dz * Math.sin(p.psi) - dx * Math.cos(p.psi);
      // On a clear straight, close the empty space sooner. Still use
      // the normal throttle and start easing off well before paint range.
      if (at === rival && !outside && ahead > 45 && Math.abs(angle) < .26 && Math.abs(input.steer) < .35)
        limit += Math.min(8, (ahead - 45) * .16);
      if (!outside && ahead > 0 && ahead < 48 && Math.abs(side) < 8) {
        offset = offset * .55 + side * .45;
        // Sit close enough to lob three times without driving straight through.
        if (at === rival && Math.abs(side) < 5 && Math.cos(p.psi - rival.h) > .65)
          limit = clamp(rival.v + (ahead - 14) * .62, 6, 23);
      }
    }
    // When the bag changes hands right behind the Cop, break alongside
    // instead of pushing the Cop along for the rest of the block.
    if (!cop && rival && !outside && road.lanes > first + 1) {
      const dx = rival.x - p.x, dz = rival.z - p.z;
      const ahead = dx * Math.sin(p.psi) + dz * Math.cos(p.psi);
      const side = dz * Math.sin(p.psi) - dx * Math.cos(p.psi);
      if (ahead > 0 && ahead < 14 && Math.abs(side) < 2.5 && Math.cos(p.psi - rival.h) > .65) {
        const blocked = road.laneOf(p.d + side);
        offset = road.laneCenter(blocked <= first ? first + 1 : blocked - 1) - p.d;
      }
    }
    // A short drag is easier to place than a sustained turn. Aim along the
    // signed road, even if the next piece of this street has a different id.
    const cash = !cop && !paint.bag.on ? paint.rules.drop : null;
    if (cash !== this.coin) { this.coin = cash ?? undefined; this.choice = 0; }
    this.choice = Math.max(0, this.choice - dt);
    if (cash?.lane && Math.abs(angle) < .5 && !outside && v > 3) {
      const dx = cash.x - p.x, dz = cash.z - p.z;
      const along = dx * Math.sin(h) + dz * Math.cos(h);
      const across = dz * Math.sin(h) - dx * Math.cos(h);
      if (Math.abs(c.steer) > .63 || c.steer * Math.sign(across) < -.13 || along <= 0) this.choice = 0;
      else if (along < 145 && c.steer * Math.sign(across) > .12) this.choice = 2.4;
      if (this.choice > 0) {
        const aim = cash.roadId === road.id && cash.laneIndex !== undefined
          ? road.laneCenter(cash.laneIndex) : clamp(p.d + across, road.laneCenter(first), road.laneCenter(road.lanes - 1));
        offset = aim - p.d;
        c.steer *= .12;
      }
    }
    // Check the next lane as well as our own. A nudge has priority over
    // passing traffic. Never ask a player to swerve into a second queue.
    if (!outside && road.lanes > first + 1 && Math.abs(angle) < .5 && Math.abs(c.steer) < .13) {
      const left = lane > first ? road.laneCenter(lane - 1) : -Infinity;
      const right = lane + 1 < road.lanes ? road.laneCenter(lane + 1) : Infinity;
      let canLeft = lane > first, canRight = lane + 1 < road.lanes;
      let gap = Infinity, speed = 0;
      for (const car of traffic) {
        if (car.path !== road) continue;
        const ds = car.s - p.s, closing = v - car.v;
        if (ds < Math.min(-7, closing - 5) || ds > Math.max(12, v * 1.45, closing + 6)) continue;
        if (Math.abs(car.d - left) < 2.3) canLeft = false;
        if (Math.abs(car.d - right) < 2.3) canRight = false;
        if (car !== rival && ds > 0 && ds < gap && Math.abs(car.d - p.d) < 2.3 && closing >= -1) {
          gap = ds; speed = car.v;
        }
      }
      if (gap < Infinity) {
        // Prefer the driver's chosen cash lane whenever it's free.
        if (canRight && (!canLeft || offset > .5)) offset = right - p.d;
        else if (canLeft) offset = left - p.d;
        else {
          offset = centre - p.d;
          limit = Math.min(limit, Math.max(3, speed + (gap - 7) * .6));
        }
      } else if ((offset > 2 && !canRight) || (offset < -2 && !canLeft)) {
        offset = centre - p.d;
      }
      if (Math.abs(offset) > 1.8) this.assist = Math.sign(offset);
    }
    // Fade the opposing correction first. A deliberate swipe must always
    // turn the wheel in the direction the driver asked for.
    const free = 1 - Math.abs(c.steer);
    const assist = clamp(angle * 1.22 + offset * .065 + p.r * .14, -.78, .78);
    const yieldToHand = clamp((Math.abs(c.steer) - .05) * 4, 0, 1);
    const mix = assist * c.steer < 0 ? free * (1 - yieldToHand) ** 2 : free;
    c.steer = clamp(c.steer * (1 - mix * .48) + assist * mix, -1, 1);
    if (outside && Math.abs(angle) < 1.4) {
      // Keep a small correction from carrying the car up onto a median.
      c.steer += (assist - c.steer) * Math.min(.83, Math.abs(offset) / 7) * (1 - yieldToHand);
      limit = Math.min(15, limit);
    }
    if (Math.abs(input.steer) >= .13 && input.steer * c.steer <= 0) c.steer = input.steer;
    limit -= Math.min(limit * .3, Math.abs(c.steer) * 8);
    c.throttle *= clamp((limit + .45 - v) / 3, 0, 1);
    if (v > limit + .45) c.brake = clamp((v - limit) * .12, 0, .88);
    return c;
  }
}
