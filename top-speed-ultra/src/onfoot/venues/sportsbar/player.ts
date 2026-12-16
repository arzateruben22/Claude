// You, on foot in the bar (the module map's player.ts row): Lot 57's Player, unchanged, with two members overridden.
//   indoors: inside the unit by the venue's own predicate (walking only inside, as at Lot 57's Shed);
//   camera:  Lot 57's camera, then, indoors in third person, pulled toward the head along the same line until it's at
//            most 3.3 m above the floor (0.3 m under the 3.6 m ceiling), keeping Lot 57's look target; and (2026-11-16,
//            the owner's "the bar exit goes to the parking lot accurately and seamlessly") the third-person camera's
//            distance from your head eased back out after a wall pulled it in (it pulls in at once, so it never shows
//            the inside of a wall, and lets out over about half a second), so the doorway's jambs don't pop it; and
//            (2026-11-23) a short head-follow through the doorways and a 0.32 m clearance from every wall face.
import type * as THREE from 'three';
import { Player } from '../../engine/player';
import { distTo, type ColliderSet, type Collider, type Hit } from '../../engine/collide';
/** a tall collider that isn't a pole or a trunk (glass is a wall to the camera) */
const wallTall = (c: Collider) => c.tall && c.tag !== 'pole' && c.tag !== 'tree';
import type { WalkGrid } from '../../engine/walkgrid';
import type { Frame } from '../../engine/frame';
import type { VenueDef } from '../../engine/venue-def';
import { pointInPoly } from '../../engine/geom';

export class BarPlayer extends Player {
  private def: VenueDef; private frame: Frame;
  private cset: ColliderSet;
  constructor(set: ColliderSet, grid: WalkGrid, roadAt: (x: number, z: number) => boolean, def: VenueDef, frame: Frame) {
    super(set, grid, roadAt);
    this.cset = set;
    this.def = def; this.frame = frame;
  }
  /** roofs outside (frame rings) and the height the third-person camera stays under beneath them */
  canopies: { poly: [number, number][]; capY: number }[] = [];
  /** the frame's time step for the camera's easing (the page sets it before each camera() call) */
  camDt = 1 / 60;
  /** the eased distance from your head to the third-person camera (-1: not yet placed) */
  private camEase = -1;
  /** forget the eased distance (a jump, a seat, a view change) */
  resetCamEase() { this.camEase = -1; this.camSide = 1; this.doorK = 0; this.talkK = this.attention = 0; }
  /** (2026-12-08) the head of the guest you're talking with (the page sets it before each camera() call; null: nobody).
   *  While set, the third-person camera eases to a conversation's over-the-shoulder framing: further to the side, a
   *  touch back and up, aimed between the two heads, so your own head no longer covers theirs */
  talkAt: THREE.Vector3 | null = null;
  /** the conversation blend: 0 the usual orbit, 1 the conversation's framing (eased both ways; at once with reduced motion) */
  private talkK = 0;
  private orbitYaw = 0;
  private closeTalk = 0;
  private attention = 0;
  private guest = { x: 0, y: 0, z: 0 };
  /** the conversation blend now (the hooks) */
  get talkBlend() { return this.talkK; }
  /** this frame's look target in third person standing (the ceiling cap re-aims at it) */
  private lookT = { x: 0, y: 0, z: 0, on: false };
  /** the third-person camera's shoulder: 1 right (Lot 57's), -1 left, eased between */
  private camSide = 1;
  /** the doorways (local x, z) near which the glass round them pulls the camera in eased */
  doorways: [number, number][] = [];
  override get indoors() { const [u, v] = this.frame.toFrame(this.x, this.z); return this.def.indoor(u, v); }
  /** the doorway blend: 0 away from the doors, 1 at a door's centre (eased, so it never pops) */
  private doorK = 0;
  private hit: Hit = { d: 0, nx: 0, nz: 0 };
  private qNear: Collider[] = [];
  /** the clearance from (x, z) to the nearest tall collider (a wall, glass, a closed door, the hedge wall), up to 1 m */
  tallClear(x: number, z: number) {
    const near = this.cset.query(x - 1, z - 1, x + 1, z + 1, this.qNear);
    let d = 1;
    for (let i = 0; i < near.length; i++) { const o = near[i]; if (!o.tall || o.tag === 'pole' || o.tag === 'tree') continue; distTo(o, x, z, this.hit); if (this.hit.d < d) d = this.hit.d; }
    return d;
  }
  override camera(cam: THREE.PerspectiveCamera) {
    this.glideOn();
    const out = this.barCamera(cam);
    this.glideOff();
    return out;
  }
  private barCamera(cam: THREE.PerspectiveCamera) {
    this.lookT.on = false;
    if (this.view !== 'third' || this.seat) { this.camEase = -1; this.talkK = this.attention = 0; return this.capped(cam); }
    const out = super.camera(cam);
    // third person, standing: Lot 57's orbit, with four changes so walking out of the door and along the front never
    // shows a wall pressed against the lens (the owner's seamless exit; the 2026-11-23 art review: at the threshold the
    // camera grazed the door's jamb and half the frame was a black slab):
    //   - near a door (within 1.9 m of its centre) the orbit eases from Lot 57's over-the-shoulder (2.4 m back, 0.45 m
    //     to the right) to a short head-follow (1.15 m back, centred), so it goes through the opening behind you;
    //   - the camera's shoulder swaps sides (over about a third of a second) when its side is walled in and the other
    //     isn't;
    //   - it never sits closer than 0.32 m to a wall, glass or the hedge wall: it slides toward your head until it
    //     doesn't (at the closest it's at your head, and your body is hidden, as Lot 57 hides it under 0.7 m);
    //   - it pulls in at once and lets back out over about a quarter of a second
    const hx = this.x, hy = this.y + this.eye, hz = this.z, dt = Math.min(0.1, this.camDt);
    // Accepting a Talk immediately faces the character toward the guest. Turn
    // the orbit along the short arc, before evaluating the usual wall clearance.
    const ta = this.talkAt;
    if (ta && this.camEase >= 0 && !this.reducedMotion) {
      const d = this.yaw - this.orbitYaw;
      const delta = Math.atan2(Math.sin(d), Math.cos(d));
      const step = Math.min(0.065, dt * 3.9);
      this.orbitYaw += Math.max(-step, Math.min(step, delta));
    } else this.orbitYaw = this.yaw;
    const fx = Math.sin(this.orbitYaw), fz = Math.cos(this.orbitYaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    let dd = Infinity; for (const d of this.doorways) dd = Math.min(dd, Math.hypot(d[0] - hx, d[1] - hz));
    const nearT = Math.min(1, Math.max(0, (1.9 - dd) / 0.9)), wantK = nearT * nearT * (3 - 2 * nearT);
    this.doorK = this.camEase < 0 ? wantK : this.doorK + (wantK - this.doorK) * (1 - Math.exp(-dt * 6));
    // (2026-12-08) a conversation (a Talk's exchange, or the few seconds after any of your interactions): the orbit
    // eases to an over-the-shoulder framing, about 42 degrees off the line behind you (1.65 m back, 1.5 m to the side,
    // 0.2 m higher) and aimed between your head and theirs, so both faces show. Only while you face them (it fades as
    // you turn the look away), and the walls' clearance below applies
    // to it as to the usual orbit. Over about a second each way; with reduced motion it cuts
    let face = 0;
    if (ta) {
      const dx = ta.x - hx, dz = ta.z - hz, dl = Math.hypot(dx, dz);
      if (dl > 1e-3) {
        const c = (dx * fx + dz * fz) / dl;
        face = c > 0 ? c * c : 0;
      }
      // Close guests overlap the player's head in portrait. Bring the
      // camera around the shoulder, keeping the same clearance checks.
      // Keep the last distance during the ease back to the normal orbit.
      this.closeTalk = Math.max(0, Math.min(1, (1.06 - dl) / 0.4));
    }
    // Eyes shift as a guest speaks. Allow about 14 degrees around their
    // centre before fading the conversation out as the player looks away.
    const wantT = Math.min(1, face / 0.94);
    const blendDt = Math.min(dt, 0.055);
    this.talkK = this.camEase < 0 || this.reducedMotion ? wantT : this.talkK + (wantT - this.talkK) * (1 - Math.exp(-blendDt * 2.5));
    // (a conversation by a door, say just inside it, takes over from the door's head-follow: that is for walking through
    // the opening, and a talk is stood still; the wall clearance below still keeps the lens off the jambs)
    const tk = this.talkK, dk = this.doorK * (1 - tk);
    const back = (2.4 - 1.25 * dk) * (1 - tk) + (1.65 - this.closeTalk * 0.88) * tk, right = 0.45 * (1 - dk) * (1 - tk) + 1.5 * tk, up = 1.75 - this.eye + 0.2 * tk, oy = up - back * sp;
    // (the frame's orbit, in scratch fields: offset() and keepAt() allocate nothing per frame)
    const o = this.orb; o.hx = hx; o.hz = hz; o.fx = fx; o.fz = fz; o.back = back * cp; o.right = right;
    const kR = this.keepAt(1), kL = this.keepAt(-1);
    const wantSide = kL > kR + 0.15 ? -1 : kR > kL + 0.15 ? 1 : this.camSide >= 0 ? 1 : -1;
    this.camSide += (wantSide - this.camSide) * (1 - Math.exp(-dt * 3));
    const side = this.camSide;
    const want = this.keepAt(side);
    this.offset(side); const ox = this.offX, oz = this.offZ;
    if (this.camEase < 0 || want < this.camEase) this.camEase = want;
    else this.camEase += (want - this.camEase) * (1 - Math.exp(-dt * 4));
    const keep = this.camEase;
    cam.position.set(hx + ox * keep, Math.max(0.35, hy + oy * (0.4 + 0.6 * keep)), hz + oz * keep);
    // the look target: Lot 57's (4 m ahead), or in a conversation the point between the two heads, a touch low
    let tx = hx + fx * 4 * cp, ty = hy - 0.35 + sp * 4, tz = hz + fz * 4 * cp;
    // The conversation starts while the shoulder orbit is still turning.
    // Aim toward both faces first, so the reply stays in portrait bounds.
    // Equal angular space on either side also works for a closer guest.
    let focus = 0;
    const g = this.guest;
    if (ta) {
      g.x = ta.x; g.y = ta.y; g.z = ta.z;
      const d = Math.atan2(g.x - hx, g.z - hz) - this.yaw;
      const facing = Math.max(0, Math.cos(d));
      focus = Math.min(1, facing * facing / 0.94);
    }
    const speed = focus > this.attention ? 14 : 5;
    this.attention = this.reducedMotion ? focus : this.attention + (focus - this.attention) * (1 - Math.exp(-dt * speed));
    if (this.attention > 0.001) {
      const cp = cam.position;
      const a = Math.hypot(cp.x - hx, cp.z - hz);
      const ratio = a / Math.max(0.1, a + Math.hypot(cp.x - g.x, cp.z - g.z));
      tx += (hx + (g.x - hx) * ratio - tx) * this.attention;
      ty += (hy + (g.y - hy) * ratio - 0.12 - ty) * this.attention;
      tz += (hz + (g.z - hz) * ratio - tz) * this.attention;
    }
    const L = this.lookT; L.x = tx; L.y = ty; L.z = tz; L.on = true;
    cam.lookAt(tx, ty, tz);
    const dist = Math.hypot(cam.position.x - this.x, cam.position.z - this.z);
    out.dist = dist; out.hide = dist < 0.7;
    return this.applyCap(cam, out);
  }
  /** this frame's orbit (head, facing, the offset's back and right lengths), set by camera() */
  private orb = { hx: 0, hz: 0, fx: 0, fz: 1, back: 0, right: 0 };
  /** offset()'s result: the camera's offset from your head on the given shoulder */
  private offX = 0; private offZ = 0;
  private offset(side: number) {
    const o = this.orb, rx = -o.fz, rz = o.fx;
    this.offX = -o.fx * o.back + rx * o.right * side; this.offZ = -o.fz * o.back + rz * o.right * side;
  }
  /** how far along the offset (0.1-1) the camera may sit: short of the first tall thing by 0.3 m, then in until it's
   *  0.32 m clear of every wall face. The walk-in is a bisection (7 clearance queries at most, to within 1/128 of the
   *  offset), not a fixed 0.04 step (up to 22 queries a shoulder) */
  private keepAt(side: number) {
    this.offset(side);
    const o = this.orb, ox = this.offX, oz = this.offZ, len = Math.hypot(ox, oz), t = this.cset.ray(o.hx, o.hz, o.hx + ox, o.hz + oz, wallTall);
    const k0 = t < 1 ? Math.max(0.1, (t * len - 0.3) / len) : 1;
    if (k0 <= 0.1 || this.tallClear(o.hx + ox * k0, o.hz + oz * k0) >= 0.32) return Math.max(0.1, k0);
    // k0 is too close to a wall face: find the furthest k in [0.1, k0] that's clear (the clearance grows toward the head)
    let lo = 0.1, hi = k0;
    for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (this.tallClear(o.hx + ox * m, o.hz + oz * m) >= 0.32) lo = m; else hi = m; }
    return lo;
  }
  private capped(cam: THREE.PerspectiveCamera) { return this.applyCap(cam, super.camera(cam)); }
  /** under the ceiling inside, and under the patio's ceiling and the front's awning outside, the third-person camera
   *  slides toward the head until it's under the cap */
  private applyCap(cam: THREE.PerspectiveCamera, out: { dist: number; hide: boolean }) {
    if (this.view !== 'third') return out;
    // the frame's (u, v) inline, for the camera and for you: no arrays made per frame (frame.toFrame returns one)
    const A = this.frame.A, B = this.frame.B, cx = cam.position.x, cz = cam.position.z;
    const u = cx * A[0] + cz * A[1], v = cx * B[0] + cz * B[1];
    const pu = this.x * A[0] + this.z * A[1], pv = this.x * B[0] + this.z * B[1];
    let cap = Infinity;
    if (this.def.indoor(u, v) || this.def.indoor(pu, pv)) cap = (this.def.ceilingM ?? 3.6) - 0.3;
    // (Vega & Vinnie's) the roofs outside: the patio's ceiling and the front's awning, the same rule under each
    for (const c of this.canopies) if (pointInPoly(u, v, c.poly) || pointInPoly(pu, pv, c.poly)) cap = Math.min(cap, c.capY);
    if (cam.position.y <= cap) return out;
    // the head (Lot 57's orbit centre) and the camera: slide the camera toward the head until it's under the cap
    const hy = this.y + (this.seat ? this.seat.y + 0.62 : this.eye);
    const k = cam.position.y - hy > 1e-6 ? Math.max(0, (cap - hy) / (cam.position.y - hy)) : 0;
    // the look target stays: three.js keeps the camera's orientation, so re-aim at Lot 57's target
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const L = this.lookT, tx = L.on ? L.x : this.x + fx * 4 * cp, ty = L.on ? L.y : hy - 0.35 + sp * 4, tz = L.on ? L.z : this.z + fz * 4 * cp;
    cam.position.set(this.x + (cam.position.x - this.x) * k, hy + (cam.position.y - hy) * k, this.z + (cam.position.z - this.z) * k);
    cam.lookAt(tx, ty, tz);
    const dist = Math.hypot(cam.position.x - this.x, cam.position.z - this.z);
    out.dist = dist; out.hide = dist < 0.7;
    return out;
  }
}
