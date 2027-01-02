// You, on foot (PROJECT_OC_ON_FOOT.md, "Camera" and "Movement and collisions"): a kinematic body of radius 0.3 m
// that reaches its speed in about 0.25 s and stops in 0.15 s, walks at 1.4 m/s on a short push and jogs at 3.0 m/s
// on a full one outdoors (walking only inside the Shed), and is pushed out of everything it overlaps, three passes a
// step, so it slides along walls. The edge of the walkable area (kerbs except at crosswalks, the end of the hangout
// area) is the walk grid's blocked cells, pushed out of as squares. If anything ever leaves you inside a collider
// you're moved to the nearest free cell. Tap to go follows an A* path; sitting snaps you to a seat.
import * as THREE from 'three';
import { ColliderSet, distTo, Hit, isTall } from './collide';
import { WalkGrid, CELL, RADIUS } from './walkgrid';
import { inShed } from './coords';
import type { P2 } from './geom';
import type { Seat } from './venue';
import { BENCH_SECONDS, benchPose, isStool, mountPose, MOUNT_SECONDS } from '../people/furniture';
import { boothDuration, boothPose } from '../people/booth';
import type { Person } from '../people';
import { BONES } from '../people/body';

export const WALK = 1.4, JOG = 3.0, ACCEL = JOG / 0.25, DECEL = JOG / 0.15;
/** (Vega & Vinnie's, owner 2026-12-09: "Make walking faster an option while inside too") the faster pace indoors: a
 *  brisk walk (a light jog for a blocky figure), not the 3 m/s jog outside, so it reads right among the tables */
export const BRISK = 2.2;
const STEP = 1 / 60;
const stepSample = () => ({ x:0, y:0, z:0, heading:0, walking:false });

export interface Stick { x: number; y: number; run: boolean }      // y forward, x right; |stick| <= 1
/** where a tap-to-go walk is headed: a seat to sit in, a group to join, a counter to order at */
export interface Goal { seat?: Seat; spot?: string; join?: number; counter?: string }
export type View = 'first' | 'third';

export class Player {
  x = 0; z = 0; y = 0;
  vx = 0; vz = 0;
  // At 30 Hz the renderer sees every other fixed step. Retain the intermediate
  // one so the gait can plant a shoe before a turn, even on the slower draw.
  // The player alone needs a clean pose for duplicated draws. Save the
  // root translation and one quaternion per bone, before venue overlays.
  // Two older samples also cover one missed 30 Hz draw. Write over
  // alternate slots as the fixed controller advances, with no allocation.
  readonly previousStep = { ...stepSample(), tick:0, recent:[stepSample(),stepSample()],
    drawn:new Float64Array(3 + 4 * BONES.length) };
  heading = 0;                       // which way the body faces (radians, atan2(dx, dz))
  yaw = 0; pitch = -0.05;            // the look
  view: View = 'first';
  seat: Seat | null = null;
  path: P2[] | null = null; pathI = 0; pathGoal: Goal | null = null;
  /** a tap-to-go walk that ends somewhere to do something (join a group, order at a counter): told on arrival */
  onArrive: (g: Goal) => void = () => {};
  /** people you ease past (NPCs are soft: they never block you, they slow and nudge you; PROJECT_OC_ON_FOOT.md,
   *  "Movement and collisions"). The page refreshes the list each frame. */
  soft: { x: number; z: number; r: number }[] = [];
  private stuckT = 0; private lastProgress = 0;
  /** the last thing that pushed you while following a tap-to-go path (cleared whenever the walk makes progress) */
  private pathBlock = '';
  /**
   * Set when a tap-to-go walk is given up (no progress for 2.5 s: something moved into the way after the path was
   * planned): what held you (a collider's tag, 'kerb' or 'edge'), where, and how much of the path was left. The page
   * toasts it and clears it; `lastGaveUp` keeps it for the test hooks.
   */
  gaveUp: { by: string; x: number; z: number; left: number } | null = null;
  lastGaveUp: { by: string; x: number; z: number; left: number } | null = null;
  eye = 1.6;                         // eye height from your driver
  bobPhase = 0;
  reducedMotion = false;
  /** the faster pace (Shift, the stick at its edge) works indoors too, at BRISK (Lot 57: off, a walk inside) */
  briskInside = false;
  /** the pace of a tap-to-go walk outdoors: a walk, or JOG for Cops & Robbers' stash, where the round's clock runs */
  tapPace = WALK;
  /** your pace, 1 but for a second after a splash in Cops & Robbers (splash.ts SLOW) */
  pace = 1;
  /** the last thing that held you, for the toasts: 'edge' (the end of the hangout area), 'kerb', or a collider tag */
  lastBlock = '';
  rescues = 0;
  person: Person | null = null;
  private h: Hit = { d: 0, nx: 0, nz: 0 };
  private near: import('./collide').Collider[] = [];
  /**
   * The camera's glide through a sit or a stand (the body is put on the seat in one step; the animator carries the
   * drawn body there, and the camera goes with it): the offset the view started with from where it ends, and how far
   * along it is. Timed as the animator's own sit and stand (people/anim.ts) so the two stay together.
   */
  private gl = { x: 0, y: 0, z: 0, yaw: 0, t: 1, d: 1, sit: true };
  private glideSeat: Seat | null = null;
  private glDepth = 0; private glSave = { x: 0, y: 0, z: 0, yaw: 0 };
  private headY() { return this.y + (this.seat ? this.seat.y + 0.68 : this.eye); }
  private glideFrom(x: number, y: number, z: number, yaw: number, sit: boolean, seat: Seat) {
    const d = Math.hypot(x - this.x, z - this.z);
    if (this.reducedMotion || d > 3.2) { this.gl.t = this.gl.d; return; }
    const g = this.gl; g.x = x - this.x; g.y = y - this.headY(); g.z = z - this.z; g.yaw = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw));
    this.glideSeat = seat;
    g.t = 0; g.sit = sit;
    g.d = seat.booth ? boothDuration(seat.booth) : isStool(seat.kind) ? MOUNT_SECONDS : seat.stepOver ? BENCH_SECONDS
      : sit ? Math.max(1, Math.min(2, 0.95 + 0.55 * d)) : Math.max(0.9, Math.min(1.8, 0.85 + 0.5 * d));
  }
  /** true while the camera is still on its way to a seat or off one */
  get gliding() { return this.gl.t < this.gl.d; }
  /** The booth is in use until the sitter has actually cleared its open end. */
  get passingSeat() { return this.gliding ? this.glideSeat : null; }
  /** for a camera placement: you, for a moment, where the glide has you (glideOff puts you back) */
  protected glideOn() {
    if (this.glDepth++ > 0 || this.gl.t >= this.gl.d) return;
    const g = this.gl, u = g.t / g.d, sm = (x: number) => { const c = x < 0 ? 0 : x > 1 ? 1 : x; return c * c * (3 - 2 * c); };
    const kh = g.sit ? 1 - sm(u / 0.55) : 1 - sm((u - 0.3) / 0.7), kv = g.sit ? 1 - sm((u - 0.38) / 0.62) : 1 - sm(u / 0.5), ky = g.sit ? 1 - sm(u / 0.47) : kh;
    const s = this.glSave; s.x = this.x; s.y = this.y; s.z = this.z; s.yaw = this.yaw;
    const seat = this.glideSeat;
    if (seat?.stepOver) {
      const p = benchPose(g.sit ? u : 1 - u);
      this.x += g.x * (g.sit ? 1 - p.step : p.step);
      this.z += g.z * (g.sit ? 1 - p.step : p.step);
      this.y += g.y * (g.sit ? 1 - p.sit : p.sit) + p.rise;
      this.yaw += g.yaw * (g.sit ? 1 - p.turn : p.turn);
      return;
    }
    if (seat && (seat.booth || isStool(seat.kind))) {
      const ax = g.sit ? this.x + g.x : this.x, az = g.sit ? this.z + g.z : this.z;
      const p = seat.booth
        ? boothPose(seat.booth, g.sit ? g.t : g.d - g.t, seat.x, seat.z, seat.face, ax, az)
        : mountPose(g.sit ? u : 1 - u, seat.x, seat.z, seat.face, ax, az);
      this.x = p.x; this.z = p.z;
      this.y += g.y * (g.sit ? 1 - p.sit : p.sit);
      this.yaw += g.yaw * (g.sit ? 1 - p.step : p.step);
      return;
    }
    this.x += g.x * kh; this.z += g.z * kh; this.y += g.y * kv; this.yaw += g.yaw * ky;
  }
  protected glideOff() {
    if (--this.glDepth > 0 || this.gl.t >= this.gl.d) return;
    const s = this.glSave; this.x = s.x; this.y = s.y; this.z = s.z; this.yaw = s.yaw;
  }
  // camera scratch (no allocation per frame)
  private cEye = new THREE.Vector3(); private cDir = new THREE.Vector3();

  constructor(private set: ColliderSet, private grid: WalkGrid, private roadAt: (x: number, z: number) => boolean) {}

  get sitting() { return this.seat !== null; }
  get speed() { return Math.hypot(this.vx, this.vz); }
  get indoors() { return inShed(this.x, this.z); }
  /** (2026-12-22, The Schefller's storeys, schefller/levels.ts) another level's walls and cells under the same feet, or
   *  null: the page's own again. `room`: its ceiling over your feet for the camera, and whether you go briskly at most */
  room: { head: number; indoors: boolean; low?: number } | null = null;
  private street: [ColliderSet, WalkGrid] | null = null;
  level(set: ColliderSet | null, grid: WalkGrid | null, room: Player['room']) {
    this.street ??= [this.set, this.grid];
    this.set = set ?? this.street[0]; this.grid = grid ?? this.street[1]; this.room = room;
  }
  /** the ground of the level you are on */
  readonly ground = (x: number, z: number) => this.grid.height(x, z);
  follow(path: P2[]) { this.path = path; this.pathI = 1; this.pathGoal = null; this.stuckT = 0; this.lastProgress = Infinity; this.gaveUp = null; this.pathBlock = ''; }

  place(x: number, z: number) {
    const p = this.grid.isFree(x, z) && this.clearance(x, z) >= RADIUS - 1e-3 ? [x, z] : this.grid.nearestFree(x, z);
    if (!p) return false;
    this.gl.t = this.gl.d;
    this.x = p[0]; this.z = p[1]; this.vx = this.vz = 0; this.seat = null; this.path = null;
    this.y = this.grid.height(this.x, this.z);
    return true;
  }

  /** the smallest clearance from the body's centre to any collider or blocked cell (negative = inside) */
  clearance(x: number, z: number) {
    let d = this.set.clearance(x, z, 1.2);
    const g = this.grid, i0 = g.ix(x) - 2, j0 = g.iz(z) - 2;
    for (let j = j0; j <= j0 + 4; j++) for (let i = i0; i <= i0 + 4; i++) {
      if (i >= 0 && j >= 0 && i < g.nx && j < g.nz && g.region[j * g.nx + i]) continue;
      const cx = g.x0 + (i + 0.5) * CELL, cz = g.z0 + (j + 0.5) * CELL;
      const dx = Math.max(Math.abs(x - cx) - CELL / 2, 0), dz = Math.max(Math.abs(z - cz) - CELL / 2, 0);
      d = Math.min(d, Math.hypot(dx, dz) || -0.01);
    }
    return d;
  }

  /** one fixed step of the simulation */
  step(stick: Stick) {
    const dt = STEP, prev = this.previousStep;
    const older = prev.recent[prev.tick & 1];
    older.x=prev.x; older.y=prev.y; older.z=prev.z;
    older.heading=prev.heading; older.walking=prev.walking;
    prev.x = this.x; prev.y = this.y; prev.z = this.z; prev.heading = this.heading; prev.tick++;
    prev.walking = this.vx*this.vx+this.vz*this.vz > .15*.15;
    if (this.gl.t < this.gl.d) this.gl.t = Math.min(this.gl.d, this.gl.t + dt);
    if (this.seat || this.passingSeat?.booth || this.passingSeat?.stepOver || isStool(this.passingSeat?.kind)) { this.vx = this.vz = 0; return; }
    let sx = stick.x, sy = stick.y;
    // tap to go: steer along the path (any stick input cancels it)
    if (Math.hypot(sx, sy) > 0.15) { this.path = null; this.pathGoal = null; }
    let tx = 0, tz = 0, want = 0;
    if (this.path) {
      let p = this.path[this.pathI], dx = p[0] - this.x, dz = p[1] - this.z, d = Math.hypot(dx, dz), last = this.pathI === this.path.length - 1;
      // a corner reached: straight on to the next leg, whose progress is counted afresh (the count used to carry the
      // corner's last few centimetres over, so any leg longer than about 3.5 m after a corner was dropped)
      while (!last && d < 0.35) {
        this.pathI++; this.lastProgress = Infinity; this.stuckT = 0;
        p = this.path[this.pathI]; dx = p[0] - this.x; dz = p[1] - this.z; d = Math.hypot(dx, dz); last = this.pathI === this.path.length - 1;
      }
      if (last && d < 0.12) { this.arrive(); return; }
      tx = dx / d; tz = dz / d;
      const pace = this.indoors ? WALK : this.tapPace;
      want = Math.min(pace, last ? Math.max(0.5, d * 2.2) : pace);
      // stuck on something that moved since the path was planned (a parked car, a gate): give up after 2.5 s with no
      // progress, and say what was in the way
      if (d < this.lastProgress - 0.05) { this.lastProgress = d; this.stuckT = 0; this.pathBlock = ''; } else this.stuckT += dt;
      if (this.stuckT > 2.5) {
        let left = d;
        for (let i = this.pathI + 1; i < this.path.length; i++) left += Math.hypot(this.path[i][0] - this.path[i - 1][0], this.path[i][1] - this.path[i - 1][1]);
        this.gaveUp = this.lastGaveUp = { by: this.pathBlock || 'unknown', x: this.x, z: this.z, left };
        this.path = null; this.pathGoal = null; tx = 0; tz = 0; want = 0;
      }
    } else {
      const mag = Math.min(1, Math.hypot(sx, sy));
      if (mag > 0.02) {
        const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = -fz, rz = fx;
        sx /= Math.max(mag, 1e-6); sy /= Math.max(mag, 1e-6);
        const dx = fx * sy + rx * sx, dz = fz * sy + rz * sx, l = Math.hypot(dx, dz) || 1;
        tx = dx / l; tz = dz / l;
        const run = stick.run || mag > 0.92;
        const inside = this.indoors || !!this.room?.indoors;
        want = run && !inside ? JOG : run && (this.briskInside || this.room) ? BRISK : mag >= 0.75 || stick.run ? WALK : WALK * (0.35 + 0.65 * mag / 0.75);
      }
    }
    // accelerate toward the wanted velocity (reach it in about 0.25 s, stop in 0.15 s)
    want *= this.pace;
    const wx = tx * want, wz = tz * want;
    let ex = wx - this.vx, ez = wz - this.vz;
    const el = Math.hypot(ex, ez), lim = (want > this.speed ? ACCEL : DECEL) * dt;
    if (el > lim) { ex *= lim / el; ez *= lim / el; }
    this.vx += ex; this.vz += ez;
    // move, then push out of everything, three passes, sliding along walls
    const ox = this.x, oz = this.z;
    let nx = ox + this.vx * dt, nz = oz + this.vz * dt;
    // people first, softly (a third of the overlap a step): you slide round them and can ease through a crowd; the
    // hard passes below always have the last word, so nobody can push you into a wall
    for (let i = 0; i < this.soft.length; i++) {
      const o = this.soft[i], dx = nx - o.x, dz = nz - o.z, d = Math.hypot(dx, dz), min = o.r + RADIUS;
      if (d < min && d > 1e-6) { const k = ((min - d) / d) * 0.34; nx += dx * k; nz += dz * k; }
    }
    this.lastBlock = '';
    for (let pass = 0; pass < 3; pass++) {
      const q = this.set.query(nx - 1, nz - 1, nx + 1, nz + 1, this.near);
      let moved = false;
      for (const o of q) {
        distTo(o, nx, nz, this.h);
        if (this.h.d < RADIUS) { const k = RADIUS - this.h.d + 1e-4; nx += this.h.nx * k; nz += this.h.nz * k; moved = true; this.lastBlock = o.tag; if (this.path) this.pathBlock = o.tag; }
      }
      // the walk grid's edge, as squares
      const g = this.grid, i0 = g.ix(nx) - 1, j0 = g.iz(nz) - 1;
      for (let j = j0; j <= j0 + 2; j++) for (let i = i0; i <= i0 + 2; i++) {
        if (i >= 0 && j >= 0 && i < g.nx && j < g.nz && g.region[j * g.nx + i]) continue;
        const cx = g.x0 + (i + 0.5) * CELL, cz = g.z0 + (j + 0.5) * CELL;
        const ddx = nx - cx, ddz = nz - cz, qx = Math.max(-CELL / 2, Math.min(CELL / 2, ddx)), qz = Math.max(-CELL / 2, Math.min(CELL / 2, ddz));
        let vx = ddx - qx, vz = ddz - qz, d = Math.hypot(vx, vz);
        if (d < 1e-6) {           // the centre is inside the square: out the nearest side
          const ex2 = CELL / 2 - Math.abs(ddx), ez2 = CELL / 2 - Math.abs(ddz);
          if (ex2 < ez2) { vx = Math.sign(ddx) || 1; vz = 0; d = -ex2; } else { vx = 0; vz = Math.sign(ddz) || 1; d = -ez2; }
          const k = RADIUS - d + 1e-4; nx += vx * k; nz += vz * k; moved = true;
        } else if (d < RADIUS) { const k = RADIUS - d + 1e-4; nx += (vx / d) * k; nz += (vz / d) * k; moved = true; }
        else continue;
        this.lastBlock = this.room ? 'wall' : this.roadAt(cx, cz) ? 'kerb' : 'edge';
        if (this.path) this.pathBlock = this.lastBlock;
      }
      if (!moved) break;
    }
    // never stuck: still inside something after three passes (a corner pinch) means stay put, and if even the old
    // spot is now inside (a gate shut on you, a car parked on you), go to the nearest free cell. (1.5 cm of overlap
    // at most, not 2: a pinch against a parked car's corner could end at 2.000 cm exactly, which the walk check, at
    // 2 cm in game coordinates, read as just over; P1d's random walks found two)
    if (this.clearance(nx, nz) < RADIUS - 0.015) {
      if (this.clearance(ox, oz) >= RADIUS - 0.015) { nx = ox; nz = oz; }
      else { const p = this.grid.nearestFree(ox, oz); if (p) { nx = p[0]; nz = p[1]; this.rescues++; } }
    }
    this.vx = (nx - ox) / dt; this.vz = (nz - oz) / dt;
    this.x = nx; this.z = nz;
    // the ground: sidewalks and the lot walk are 0.15 m up (one easy step); ease onto them
    const gy = this.grid.height(nx, nz);
    this.y += (gy - this.y) * Math.min(1, dt * 14);
    // the body turns to face where it's going (or where you look, in first person)
    const sp = this.speed;
    if (sp > 0.1) {
      // Walking manually, keep sight of what you backed away from. Let the
      // shoulders open a little on a sidestep. Running and pathfinding still
      // face the direction of travel, with no change to velocity.
      let target = Math.atan2(this.vx, this.vz);
      if (!this.path && !stick.run && Math.hypot(stick.x, stick.y) <= 0.92 && sy < 0.7) {
        const weight = Math.max(0, Math.min(1, (0.7 - sy) / 0.65));
        const d = this.yaw - 0.33 * sx - target;
        target += weight * Math.atan2(Math.sin(d), Math.cos(d));
      }
      this.turnTo(target, dt * 9);
    }
    else this.turnTo(this.yaw, dt * 6);          // standing: the body turns to face where you look
    if (sp > 0.1 && !this.reducedMotion) this.bobPhase += dt * Math.PI * 2 * (1.7 + 0.3 * sp);
  }
  private turnTo(target: number, k: number) {
    let d = target - this.heading; d = Math.atan2(Math.sin(d), Math.cos(d));
    this.heading += d * Math.min(1, k);
  }

  /** walk to (x, z) by a path round obstacles; returns the path or null when there's no way */
  goTo(x: number, z: number, goal: Goal | null = null, via?: P2[]): P2[] | null {
    if (this.seat) this.stand(true);
    // Intermediate points guide a walk through a particular door. Plan every leg on the same grid,
    // including people and opening hours. An inaccessible waypoint falls back to the ordinary route.
    let p: P2[] | null = null;
    if (via?.length) {
      p = [[this.x, this.z]];
      for (const [bx, bz] of [...via, [x, z]]) {
        const [ax, az] = p[p.length - 1];
        const leg = this.grid.path(ax, az, bx, bz);
        if (!leg) { p = null; break; }
        p.push(...leg.slice(1));
      }
    }
    p ??= this.grid.path(this.x, this.z, x, z);
    this.gaveUp = null; this.pathBlock = '';
    if (!p) { this.path = null; this.pathGoal = null; return p; }
    // already there (the goal is the cell you stand in): arrive at once, so a tapped seat still sits you down
    if (p.length < 2) { this.path = null; this.pathGoal = goal; this.arrive(); return p; }
    this.path = p; this.pathI = 1; this.pathGoal = goal; this.stuckT = 0; this.lastProgress = Infinity;
    return p;
  }
  private arrive() {
    const g = this.pathGoal;
    this.path = null; this.pathGoal = null; this.vx = this.vz = 0;
    if (g?.seat) this.sit(g.seat, true);
    else if (g) this.onArrive(g);
  }
  /** onto a seat, at once; with `glide` (a walk that arrives, the Sit button) the camera is carried there */
  sit(s: Seat, glide = false) {
    const x0 = this.x, y0 = this.headY(), z0 = this.z, yaw0 = this.yaw;
    this.seat = s; this.path = null; this.vx = this.vz = 0;
    this.x = s.x; this.z = s.z; this.heading = s.face; this.yaw = s.face; this.pitch = -0.08;
    if (glide) this.glideFrom(x0, y0, z0, yaw0, true, s); else this.gl.t = this.gl.d;
  }
  stand(glide = false) {
    const s = this.seat; if (!s) return;
    const x0 = this.x, y0 = this.headY(), z0 = this.z, yaw0 = this.yaw;
    this.seat = null;
    const p = this.clearance(s.ax, s.az) >= RADIUS && this.grid.isFree(s.ax, s.az) ? [s.ax, s.az] : this.grid.nearestFree(s.ax, s.az);
    if (p) { this.x = p[0]; this.z = p[1]; }
    if (glide) this.glideFrom(x0, y0, z0, yaw0, false, s); else this.gl.t = this.gl.d;
  }

  /** look by a delta (radians); sitting limits the look to about 100 degrees either side of the seat's facing */
  look(dyaw: number, dpitch: number) {
    this.yaw += dyaw;
    if (this.seat) {
      let d = this.yaw - this.seat.face; d = Math.atan2(Math.sin(d), Math.cos(d));
      const lim = (100 * Math.PI) / 180; d = Math.max(-lim, Math.min(lim, d)); this.yaw = this.seat.face + d;
    }
    this.yaw = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw));
    this.pitch = Math.max((-55 * Math.PI) / 180, Math.min((45 * Math.PI) / 180, this.pitch + dpitch));
  }

  /** where the eyes are now (world, local metres) */
  eyePos(out = new THREE.Vector3()) {
    const sitEye = this.seat ? this.seat.y + 0.68 : 1.15;      // about 1.15 m on a bench, higher on a bar stool
    const bob = this.reducedMotion || this.seat ? 0 : 0.015 * Math.sin(this.bobPhase * 2) * Math.min(1, this.speed / WALK);
    return out.set(this.x, this.y + (this.seat ? sitEye : this.eye) + bob, this.z);
  }
  lookDir(out = new THREE.Vector3()) {
    return out.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
  }

  /** place the camera: first person at the eyes; third person 2.4 m behind, 0.45 m right, 1.75 m up, pulled in by walls */
  camera(cam: THREE.PerspectiveCamera) {
    this.glideOn();
    const out = this.cameraNow(cam);
    this.glideOff();
    return out;
  }
  private cameraNow(cam: THREE.PerspectiveCamera) {
    const eye = this.eyePos(this.cEye), dir = this.lookDir(this.cDir);
    if (this.view === 'first') {
      cam.position.copy(eye);
      cam.lookAt(eye.x + dir.x, eye.y + dir.y, eye.z + dir.z);
      this.camOut.dist = 0; this.camOut.hide = true;
      return this.camOut;
    }
    const hx = this.x, hy = this.y + (this.seat ? this.seat.y + 0.62 : this.eye), hz = this.z;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = -fz, rz = fx;
    // the orbit: back and up by the pitch (looking down raises the camera)
    const back = 2.4, right = 0.45, up = 1.75 - this.eye;
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const ox = -fx * back * cp + rx * right, oz = -fz * back * cp + rz * right, oy = up - back * sp;
    // pull in so it never goes through a wall (a ray against the tall colliders)
    const t = this.set.ray(hx, hz, hx + ox, hz + oz, isTall);
    const len = Math.hypot(ox, oz), keep = t < 1 ? Math.max(0.25, (t * len - 0.25) / len) : 1;
    const px = hx + ox * keep, py = Math.min(this.room ? this.y + this.room.head - 0.22 : Infinity, Math.max(this.room ? Math.max(this.y + 0.35, this.room.low ?? -Infinity) : 0.35, hy + oy * (0.4 + 0.6 * keep))), pz = hz + oz * keep;
    cam.position.set(px, py, pz);
    // look past your driver at the world (they sit a little left of centre and low in the frame)
    cam.lookAt(hx + fx * 4 * cp, hy - 0.35 + sp * 4, hz + fz * 4 * cp);
    const dist = Math.hypot(px - this.x, pz - this.z);
    this.camOut.dist = dist; this.camOut.hide = dist < 0.7;
    return this.camOut;
  }
  private camOut = { dist: 0, hide: true };
}

export { STEP };
