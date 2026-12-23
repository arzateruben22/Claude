// A body that floats (ultra/atelier.ts BODIES, the OC Halo's row): looks only. The physics, the collision box and the root
// on the road stay the car's own; this moves the sprung body between its skids and its floating height, bobs the shell a
// little, keeps it off the road where the road bends up to meet it, and lights and lays what is under it.
//   - up: 0 settled .. 1 floating, one quintic from wherever it is and however fast it is moving, so a Park, a Get out cut
//     short and a drive off half way down all blend from there;
//   - the seat rides with the body (sink), so the view goes down as you settle and up as you leave; of the bob the seat
//     takes a third (under 5 mm) and the shell the rest; none with reduced motion;
//   - clearance: the sprung body dives, rolls and heaves as the donor's does, and a hill, a ramp or a kerb lip rises
//     under its long nose: the shell alone lifts, fast up and slow down, before anything touches.
import type { CoachBody, BodyRow } from '../../ultra/atelier';
import type { Path } from '../world/Path';
import type { CarPhysics } from './Physics';
import { clamp, smoothstep } from '../util';

/** where the shell is watched, along the car (m ahead of its middle) and across it; the least air under it floating */
const ALONG = [2.25, 1.2, 0, -1.2, -2.25], ACROSS = 0.8, AIR = 0.05;
/** how far ahead it reads the road (s), and how fast the shell may rise or sink over it, and
 *  how fast it counts on rising when it looks ahead (m/s: 1.6 is 27 mm a frame at 60) */
const AHEAD = [0.05, 0.1, 0.16, 0.24, 0.34, 0.46], RISE = 1.6, PLAN = 0.45;
export class Hover {
  up: number; private v = 0; private a = 0;
  private from = 0; private v0 = 0; private a0 = 0; private to: number; private t = 0; private T = 0;
  /** parked at a venue (Game): it settles; else it floats once the driver's door is nearly shut */
  parked = false;
  /** reduced motion: no bob, the ripples and the slow light still */
  calm = false;
  /** how wet the road under it is (Game) */
  wet = 0.2;
  /** the seat's height over (under) its floating one now, m */
  sink = 0;
  /** the shell's lift over the sprung body and its bob now, and the least air under it this frame (tests) */
  lift = 0; air = 0; bob = 0;
  /** the keel over the road, m */
  get keel() { return this.h.keel + this.sink + this.bob + this.lift; }
  constructor(private readonly h: NonNullable<BodyRow['hover']>, private readonly body: CoachBody, parked = false) { this.parked = parked; this.up = this.to = parked ? 0 : 1; }
  /** a new placement: at once where it should be */
  place() { this.up = this.to = this.parked ? 0 : 1; this.v = this.a = this.T = this.lift = 0; }
  private go(to: number) {
    this.from = this.up; this.v0 = this.v; this.a0 = this.a; this.to = to; this.t = 0;
    this.T = (to ? this.h.lift : this.h.settle) * clamp(Math.abs(to - this.up) + 0.25 * Math.abs(this.v), 0.5, 1);
  }
  private move(dt: number) {
    if (this.T <= 0) return;
    this.t = Math.min(this.T, this.t + dt);
    const T = this.T, x = this.t / T, x2 = x * x, x3 = x2 * x, d = this.to - this.from, v = this.v0 * T, a = this.a0 * T * T / 2;
    const c3 = 10 * d - 6 * v - 3 * a, c4 = -15 * d + 8 * v + 3 * a, c5 = 6 * d - 3 * v - a;
    this.up = clamp(this.from + v * x + a * x2 + c3 * x3 + c4 * x3 * x + c5 * x3 * x2, 0, 1);
    this.v = (v + 2 * a * x + 3 * c3 * x2 + 4 * c4 * x3 + 5 * c5 * x3 * x) / T;
    this.a = (2 * a + 6 * c3 * x + 12 * c4 * x2 + 20 * c5 * x3) / (T * T);
    if (this.t >= T) { this.up = this.to; this.v = this.a = this.T = 0; }
  }
  /** one frame. y, grade: the root's height and pitch; s: the springs; door: the driver's door's opening. Returns the
   *  sprung body's own offset (the seat's too) */
  step(dt: number, now: number, p: CarPhysics, y: number, grade: number, s: { p: number; r: number; h: number }, path: Path | undefined, door: number, night: number, gone: number) {
    const want = this.parked || door > 0.3 ? 0 : 1;
    if (want !== this.to) this.go(want);
    this.move(dt);
    const H = this.h, B = this.body, up = this.up, base = H.parked + (H.float - H.parked) * up;
    const k = this.calm ? 0 : up * up * (1 - 0.7 * smoothstep(2, 38, Math.abs(p.vx))) * H.bob;
    const bob = k * (0.8 * Math.sin(now * 1.45) + 0.2 * Math.sin(now * 2.63 + 1));
    this.sink = base + bob * 0.34;
    // the road under it, from the root's own plane, and the air left between the two
    const tan = Math.tan(grade), road = (d: number) => (path ? path.height(p.s + d) - y - tan * d : 0);
    let need = -1;
    const f = road(2.25), b = road(-2.25);
    for (const d of ALONG) {
      const g = d === 2.25 ? f : d === -2.25 ? b : road(d);
      need = Math.max(need, g + AIR * up - (H.sole + s.h + this.sink + d * s.p - Math.abs(s.r) * ACROSS));
    }
    // (the road it is about to meet, less what it can still rise on the way there: it starts up before a ramp's foot and
    // goes over it in one swell, where waiting for the foot moved it 4 cm in one frame at 230 mph)
    let soon = need; const hold = H.sole + s.h + this.sink - Math.abs(s.r) * ACROSS;
    if (path && !p.airborne && Math.abs(p.vx) > 1) for (const t of AHEAD) {
      const at = p.s + p.vx * t, h0 = path.height(at), k = (path.height(at + 0.3) - path.height(at - 0.3)) / 0.6;
      for (const d of ALONG) soon = Math.max(soon, path.height(at + d) - h0 - k * d + AIR * up - hold - d * s.p - PLAN * t);
    }
    const goal = Math.max(0, soon), step = RISE * dt;
    this.lift += clamp((goal - this.lift) * (1 - Math.exp(-dt * (goal > this.lift ? 26 : 2.5))), -step, step);
    this.lift = Math.max(this.lift, Math.max(0, need) - 0.7 * AIR * up);
    this.air = this.lift - need + AIR * up;
    const fr = B.frame!;
    this.bob = bob * 0.66;
    B.float!(up, false, this.bob + this.lift);
    fr.rotation.x = k * 0.16 * Math.sin(now * 1.13 + 0.7); fr.rotation.z = k * 0.13 * Math.sin(now * 0.97 + 2);
    B.glow!(up, night, gone); B.road!(this.wet, this.calm ? 0.4 : now % 600);
    // its light and shadow stay on the road, its bends followed; under a jump, down where the road is
    const g = B.ground!; g.position.y = p.airborne ? road(0) : (f + b) / 3; g.rotation.x = Math.atan((f - b) / 4.5);
    return this.sink;
  }
}
