// Pursuit's pickups (owner, 2026-12-06: "drop the character skills and add just add mini-items to pick up while driving
// on the pursuit game mode to use the abilities instead"; owner-refs/briefs/pursuit-pickups-2026-12-06.md).
//
// Small tokens floating over a lane ahead of you in Pursuit, one kind per ability: Clear Path (a road running away, gold),
// Focus Time (a stopwatch, violet), Locked In (a tyre, green). Each is the HUD key's own icon in white on a dark disc in
// a ring of the kind's colour, turned to face you, with a soft glow and a light beam over it, so one reads at speed by
// day (the dark disc and its ring against the sky and the concrete) and at night (the ring, the icon and the beam lit;
// unlit materials, no fog). Drive through one to take it.
//
// One item is held at a time. Driving through another while holding one leaves the new one on the road and keeps the
// held one: an item you were saving is never lost to one you couldn't avoid at speed, and using it is what makes room for
// the next (while you hold one, the tokens on the road dim to say so). The item is used with the HUD's round key or F
// (Game.useAbility): the ability's own effect and duration (drivers.ts ABILITIES), no cooldown, the item spent.
//
// Where: on a freeway carriageway (a main path) only, in a lane, about PICKUP.min..max m ahead (your speed times
// PICKUP.lead seconds), never by a ramp's gore (from PICKUP.gore[0] m before an exit ramp leaves to PICKUP.gore[1] m after
// it, and the same mirrored for an on-ramp joining), never on or within PICKUP.clear m of another road's pavement, and
// never in a lane where a car is on the spot or would get there before you.
// When: spaced by when each comes along (its distance over your speed when placed). The next is aimed PICKUP.every s
// after the last, and a spot is taken only if it comes along PICKUP.gap s after the last at your speed: from the lead
// distance out, 40 m nearer and farther in turn, PICKUP.near..far m ahead, so a stretch of ramps or busy lanes moves it
// nearer or farther instead of later. With no spot in that window it tries again each second; once the window has
// closed (no free spot on the whole stretch), the first free one. The run's first is placed PICKUP.first s in. A car that still reaches one (a lane change into it, a patrol car overtaking you) takes it off
// the road, so a token never shows inside a car. Free Drive has none (Game.start turns them on in Pursuit only).
//
// Cost: at most MAX tokens alive, each two draw calls (the disc: 96 triangles; the glow and beam: one quad turned to the
// camera, 2), no shadows, three 128 px disc textures and one 64 x 256 glow made once. (The glow is a mesh, not a
// THREE.Sprite: Ultra's AO normal pass leaves out see-through additive meshes only, and drew a sprite there as a solid
// sheet, a dark column over the road by day, 2026-12-07.) The logic runs only in Pursuit's tick.

import * as THREE from 'three';
import { ownTexture } from './render/own-pixels';
import { Path, ORIGIN } from './world/Path';
import type { Network, Hit } from './world/Network';
import type { PlayerView, Traffic } from './traffic/Traffic';
import { AbilityId, ABILITY_IDS } from './drivers';
import { clamp, lerp, rng, smoothstep } from './util';

export const PICKUP = {
  // seconds from one coming along to the next: aimed for (`every`), and kept inside (`gap`, at your speed when placed).
  // (Placing a set time after the last and searching only farther out let a run of ramps on I-405 push one 42 s after
  // the last, 2026-12-06)
  every: [23, 31] as [number, number],
  gap: [21, 38] as [number, number],
  first: [12, 16] as [number, number],  // the run's first is placed this far in (it comes along after the free start)
  lead: 6,                              // aimed your speed times this many seconds ahead,
  min: 200, max: 420,                   // within these metres
  near: 120, far: 640,                  // and never nearer or farther than these
  // (2026-12-07, the owner on reading from 45-60 m by day: "use ur best judgment": the disc 2 m across, was 1.4 m, and
  // its glow and beam lit by day at 0.7, was 0.4)
  lift: 1.55,                           // the disc's centre over the lane (its foot 0.55 m up, its top 2.55 m)
  R: 1.0, T: 0.26,                      // the disc's radius and thickness (m)
  take: 2.2,                            // drive within this (centre to centre, in plan) to take it
  // metres clear of a ramp leaving (before, after its junction); mirrored for one joining. The ramp's own pavement is
  // kept PICKUP.clear m off besides (onOtherRoad). (At [60, 250], a run of three ramps on I-405 North near 11 km left
  // 60 m free in 900 m, 2026-12-06)
  gore: [40, 160] as [number, number],
  clear: 3,                             // metres clear of another road's pavement
  edge: 80,                             // metres clear of the road's start and end
  behind: 40,                           // off the road once this far behind you
  retry: 1,                             // no spot (a ramp, a busy road): try again this soon
};
const MAX = 3;
const NEAR = 16, GLASS = 3.5;           // m from the driver's eye, from the seat: where it starts to shrink as it comes, and where nothing of it is left
const POP_NEAR = 0.07;                  // (its pop as you take it, 2 m off and closing: its radius for each metre to the eye, so one size in the picture)
const GROW = 0.5, POP = 0.3;            // seconds: a new one grows in; a taken one pops up and out
const GLOW_C = 0.14;                    // the glow's centre, up from the glow texture's foot (the beam rises from it)
export const PICKUP_COLOR: Record<AbilityId, string> = { clear: '#ffd166', focus: '#b9a6ff', grip: '#7dffa8' };
// the HUD keys' icons (src/ui/Icons.tsx road, focus, grip; 24-unit box), circles written as arcs
const GLYPH: Record<AbilityId, string> = {
  clear: 'M9.2 4 5 20M14.8 4 19 20M12 4.5v2.5M12 10v3M12 16v3.5',
  focus: 'M19 13.5a7 7 0 1 1-14 0a7 7 0 1 1 14 0M12 13.5V9.6M10 2.8h4M12 2.8v3.7M18 6.6l1.3-1.3',
  grip: 'M20.5 12a8.5 8.5 0 1 1-17 0a8.5 8.5 0 1 1 17 0M15.4 12a3.4 3.4 0 1 1-6.8 0a3.4 3.4 0 1 1 6.8 0M12 3.5v3.1M12 17.4v3.1M3.5 12h3.1M17.4 12h3.1M6 6l2.2 2.2M15.8 15.8 18 18M6 18l2.2-2.2M15.8 8.2 18 6',
};

export interface Pickup {
  kind: AbilityId; path: Path; s: number; lane: number; x: number; y: number; z: number;
  born: number;            // run time placed
  gone: number;            // run time it left the road (taken, or a car reached it): the pop; -1 while on the road
  reached: number;         // run time you came level with it (taken or passed by), -1 before
  through: boolean;        // driven through while holding one (it stayed)
  log: PickupLog;
}
// (tests and the proof) every pickup this run: where, when, and how it ended
export interface PickupLog {
  kind: AbilityId; placedT: number; road: string; s: number; lane: number; ahead: number; junction: number;
  reachedT: number; end: '' | 'taken' | 'passed' | 'missed' | 'car'; by?: string;
}

export class Pickups {
  readonly group = new THREE.Group();
  list: Pickup[] = [];
  on = false;
  t = 0;                                // the run's time (s), Pursuit's steps only
  next = 0;                             // the run time the next one is due
  private due = [-1e9, 1e9];            // the run times the next may come along between (the last one's arrival + gap)
  private ds: number[] = [];
  log: PickupLog[] = [];
  stats = { placed: 0, taken: 0, through: 0, passed: 0, missed: 0, car: 0, retries: 0 };
  // (tests) why spots were turned down: off a freeway, by a junction, by another road, a car in the way
  why = { ramp: 0, junction: 0, road: 0, busy: 0 };
  private bag: AbilityId[] = [];
  private r = rng(1);
  private slots: { disc: THREE.Mesh; glow: THREE.Mesh }[] = [];
  private discMat = {} as Record<AbilityId, THREE.MeshBasicMaterial>;
  private glowMat = {} as Record<AbilityId, THREE.MeshBasicMaterial>;
  private hits: Hit[] = [];
  private eye = new THREE.Vector3();
  private face = new THREE.Quaternion();

  constructor() {
    const geo = discGeometry(PICKUP.R, PICKUP.T, 24), glow = glowTexture();
    const quad = new THREE.PlaneGeometry(1, 1); quad.translate(0, 0.5 - GLOW_C, 0);   // (its glow's centre at the origin)
    for (const k of ABILITY_IDS) {
      this.discMat[k] = new THREE.MeshBasicMaterial({ map: discTexture(k), toneMapped: false, fog: false });
      this.glowMat[k] = new THREE.MeshBasicMaterial({ map: glow, color: new THREE.Color(PICKUP_COLOR[k]), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, toneMapped: false });
    }
    for (let i = 0; i < MAX; i++) {
      const disc = new THREE.Mesh(geo, this.discMat.clear);
      disc.name = 'pickup'; disc.userData.retroSkip = true; disc.visible = false;
      const g = new THREE.Mesh(quad, this.glowMat.clear);
      g.name = 'pickup-glow'; g.userData.retroSkip = true; g.visible = false; g.renderOrder = 3;
      this.group.add(disc, g); this.slots.push({ disc, glow: g });
    }
    this.group.name = 'pickups';
  }

  /** a new run: on in Pursuit, off (none placed, none shown) anywhere else */
  reset(on: boolean, seed = Math.floor(Math.random() * 1e9)) {
    this.on = on; this.t = 0; this.list.length = 0; this.log = []; this.bag.length = 0;
    this.stats = { placed: 0, taken: 0, through: 0, passed: 0, missed: 0, car: 0, retries: 0 };
    this.why = { ramp: 0, junction: 0, road: 0, busy: 0 };
    this.r = rng(seed);
    this.next = lerp(PICKUP.first[0], PICKUP.first[1], this.r());
    this.due[0] = -1e9; this.due[1] = 1e9;
    for (const sl of this.slots) { sl.disc.visible = false; sl.glow.visible = false; }
  }

  /** Pursuit's step: places the next when it's due, takes one you drive through (returns its kind) unless you hold one
   * (`holding`), and takes off the road those passed, missed or reached by a car */
  tick(dt: number, v: PlayerView, T: Traffic, net: Network, holding: boolean): AbilityId | null {
    if (!this.on) return null;
    this.t += dt;
    if (this.t >= this.next) this.place(v, T, net);
    let took: AbilityId | null = null;
    const fx = Math.sin(v.psi), fz = Math.cos(v.psi);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const k = this.list[i];
      if (k.gone >= 0) { if (this.t - k.gone > POP) this.list.splice(i, 1); continue; }
      const dx = k.x - v.x, dz = k.z - v.z, along = dx * fx + dz * fz, across = Math.abs(dz * fx - dx * fz);
      const level = Math.abs(v.y + 0.6 - (k.y + PICKUP.lift)) < 2.5;     // (the car's body against the disc: not a deck above or below)
      if (k.reached < 0 && level && along <= 0 && across < 25) { k.reached = this.t; k.log.reachedT = +this.t.toFixed(2); }
      if (level && dx * dx + dz * dz < PICKUP.take * PICKUP.take) {
        if (!holding && !took) {
          took = k.kind; k.gone = this.t; this.stats.taken++; k.log.end = 'taken';
          if (k.reached < 0) { k.reached = this.t; k.log.reachedT = +this.t.toFixed(2); }
          continue;
        }
        if (!k.through) { k.through = true; this.stats.through++; }
      }
      if (along < -PICKUP.behind || dx * dx + dz * dz > 1500 * 1500) {
        if (k.reached >= 0) { this.stats.passed++; k.log.end = 'passed'; } else { this.stats.missed++; k.log.end = 'missed'; }
        this.list.splice(i, 1); continue;
      }
      const by = this.carOn(k, T);
      if (by) { k.gone = this.t; this.stats.car++; k.log.end = 'car'; k.log.by = by; }
    }
    return took;
  }

  /** draws them: facing the camera, a slow bob and sway, grown in, popped out; dimmed while you hold an item. `night`
   * 0..1 lifts the glow and beam; `show` false hides them all (the menu, Free Drive). `seat`: seen from the driver's seat: one that
   * comes up to the windscreen gets no bigger on it from NEAR m on and is gone before the glass (as the gems, pursuit/gems.ts);
   * how it is taken does not change, and its pop still shows, small */
  frame(cam: THREE.Camera, night: number, holding: boolean, show: boolean, seat = false) {
    const dim = holding ? 0.42 : 1, glow = (0.7 + 0.3 * clamp(night, 0, 1)) * (holding ? 0.35 : 1);
    for (const k of ABILITY_IDS) { this.discMat[k].color.setScalar(dim); this.glowMat[k].opacity = glow; }
    cam.getWorldPosition(this.eye); cam.getWorldQuaternion(this.face);
    let n = 0;
    if (show && this.on) for (const k of this.list) {
      if (n >= MAX) break;
      const sl = this.slots[n++];
      const pop = k.gone >= 0 ? clamp((this.t - k.gone) / POP, 0, 1) : 0, grow = smoothstep(0, GROW, this.t - k.born) * (1 - pop);
      sl.disc.material = this.discMat[k.kind]; sl.glow.material = this.glowMat[k.kind];
      const x = k.x - ORIGIN.x, z = k.z - ORIGIN.z, y = k.y + PICKUP.lift + Math.sin(this.t * 2.2 + k.s) * 0.08 + pop * 0.8;
      sl.disc.position.set(x, y, z); sl.glow.position.set(x, y, z); sl.glow.quaternion.copy(this.face);
      sl.disc.rotation.y = Math.atan2(this.eye.x - x, this.eye.z - z) + Math.sin(this.t * 1.7 + k.s) * 0.35;
      const far = seat ? Math.hypot(x - this.eye.x, y - this.eye.y, z - this.eye.z) : 0, size = grow * (seat ? clamp((far - GLASS) / (NEAR - GLASS), k.gone >= 0 ? Math.min(1, POP_NEAR * far) : 0, 1) : 1);
      sl.disc.scale.setScalar(Math.max(1e-3, size * (1 + pop * 0.4)));
      sl.glow.scale.set(Math.max(1e-3, 4.4 * size), Math.max(1e-3, 17.6 * size), 1);   // (with the disc: 1.375x)
      sl.disc.visible = sl.glow.visible = size > 2e-3;
    }
    for (; n < MAX; n++) { const sl = this.slots[n]; sl.disc.visible = false; sl.glow.visible = false; }
  }

  /** (tests and the proof script) one of `kind` placed `ahead` metres in front of you in `lane` on your road, with the
   * same checks as the game's own (returns false where it would not place one) */
  placeAhead(v: PlayerView, T: Traffic, net: Network, kind: AbilityId, ahead: number, lane = v.path.laneOf(v.d)) {
    const p = v.path, s = v.s + ahead, d = p.laneCenter(lane), at = p.at(s, d);
    if (!p.main || s < PICKUP.edge || s > p.len - PICKUP.edge || this.byJunction(p, s) || this.onOtherRoad(p, at, net) || this.laneBusy(p, s, lane, at, v, T)) return false;
    this.put(kind, p, s, lane, at, ahead);
    return true;
  }
  get live() { return this.list.filter((k) => k.gone < 0).length; }

  // ---------------------------------------------------------------------------------------------- placing
  private place(v: PlayerView, T: Traffic, net: Network) {
    this.next = this.t + PICKUP.retry;
    const p = v.path;
    if (!p.main || this.live >= MAX - 1) { this.stats.retries++; this.why.ramp++; return false; }
    // the distances at which it comes along inside the gap after the last (at this speed); once that has closed, any
    const sp = Math.max(10, v.v), lead = clamp(sp * PICKUP.lead, PICKUP.min, PICKUP.max);
    let lo = Math.max(PICKUP.near, (this.due[0] - this.t) * sp), hi = Math.min(PICKUP.far, (this.due[1] - this.t) * sp);
    if (hi < lo) { lo = PICKUP.near; hi = PICKUP.far; }
    // the spots: 40 m apart from the lead distance out, the nearest to it first, each lane in a random order
    const ds = this.ds; ds.length = 0;
    for (let d = lead - Math.floor((lead - lo) / 40) * 40; d <= hi; d += 40) ds.push(d);
    ds.sort((a, b) => Math.abs(a - lead) - Math.abs(b - lead));
    for (const d of ds) {
      const s = v.s + d;
      if (s < PICKUP.edge || s > p.len - PICKUP.edge) continue;
      if (this.byJunction(p, s)) { this.why.junction++; continue; }
      for (const lane of this.lanes(p.lanes)) {
        const at = p.at(s, p.laneCenter(lane));
        if (this.onOtherRoad(p, at, net)) { this.why.road++; continue; }
        if (this.laneBusy(p, s, lane, at, v, T) || (lane === 0 && T.bare(p, s))) { this.why.busy++; continue; }
        this.put(this.draw(), p, s, lane, at, d);
        const comes = this.t + d / sp;
        this.due[0] = comes + PICKUP.gap[0]; this.due[1] = comes + PICKUP.gap[1];
        this.next = Math.max(this.t + PICKUP.retry, comes + lerp(PICKUP.every[0], PICKUP.every[1], this.r()) - lead / sp);
        return true;
      }
    }
    this.stats.retries++;
    return false;
  }
  private put(kind: AbilityId, p: Path, s: number, lane: number, at: { x: number; y: number; z: number }, ahead: number) {
    if (this.list.length >= MAX) this.list.shift();
    const log: PickupLog = { kind, placedT: +this.t.toFixed(2), road: p.label, s: Math.round(s), lane, ahead: Math.round(ahead), junction: Math.round(this.junctionGap(p, s)), reachedT: -1, end: '' };
    this.list.push({ kind, path: p, s, lane, x: at.x, y: at.y, z: at.z, born: this.t, gone: -1, reached: -1, through: false, log });
    this.log.push(log); if (this.log.length > 40) this.log.shift();
    this.stats.placed++;
  }
  // the kinds come round in a shuffled bag of three: every kind once in each three
  private draw(): AbilityId {
    if (!this.bag.length) { this.bag = [...ABILITY_IDS]; for (let i = 2; i > 0; i--) { const j = Math.floor(this.r() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; } }
    return this.bag.pop()!;
  }
  private lanes(n: number) {
    const a: number[] = []; for (let i = 0; i < n; i++) a.push(i);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(this.r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  // by a ramp's gore: from gore[0] m before a ramp leaves to gore[1] m after (the ramp pulls away and its gore follows),
  // and from gore[1] m before a ramp joins to gore[0] m after
  byJunction(p: Path, s: number) {
    const [a, b] = PICKUP.gore;
    for (const j of p.out) if (s > j.s - a && s < j.s + b) return true;
    for (const j of p.inc) if (s > j.s - b && s < j.s + a) return true;
    return false;
  }
  // metres to the nearest junction on this road (a ramp leaving or joining it, or where it carries on): the log's
  junctionGap(p: Path, s: number) {
    let g = 1e9;
    for (const j of p.out) g = Math.min(g, Math.abs(j.s - s));
    for (const j of p.inc) g = Math.min(g, Math.abs(j.s - s));
    return g;
  }
  // on, or within PICKUP.clear m of, another road's pavement at about this height (a gore, a ramp alongside, a road
  // crossing it)
  onOtherRoad(p: Path, at: { x: number; y: number; z: number }, net: Network) {
    const m = PICKUP.clear;
    for (const h of net.near(at.x, at.z, m, this.hits)) {
      const q = h.path;
      if (q === p || h.s < 0 || h.s > q.len || h.d < q.paveL - m || h.d > q.paveR + m) continue;
      if (Math.abs(q.height(h.s) - at.y) < 4) return true;
    }
    return false;
  }
  // a car on the spot (any road), or one in that lane between you and it that gets there before you (with 1.5 s to spare)
  laneBusy(p: Path, s: number, lane: number, at: { x: number; y: number; z: number }, v: PlayerView, T: Traffic) {
    const tYou = (s - v.s) / Math.max(5, v.v);
    for (const c of T.cars) {
      const cl = T.classes[c.cls], half = cl.len / 2 + 2;
      if (c.path !== p) { if (Math.abs(c.x - at.x) < half + 2 && Math.abs(c.z - at.z) < half + 2 && Math.abs(c.y - at.y) < 3) return true; continue; }
      if (c.lane !== lane && c.to !== lane) continue;
      if (Math.abs(c.s - s) < half) return true;
      if (c.s < s && c.s > v.s - 10 && (s - half - c.s) / Math.max(1, c.v) < tYou + 1.5) return true;
    }
    return false;
  }
  // a car's box reaching the disc (1 m ahead of its nose, the disc's half width beside it, between its floor and roof):
  // which car (for the log), or null
  carOn(k: { x: number; y: number; z: number; path: Path | null }, T: Traffic): string | null {
    const ky = k.y + PICKUP.lift;
    for (const c of T.cars) {
      const dx = k.x - c.x, dz = k.z - c.z;
      if (dx > 14 || dx < -14 || dz > 14 || dz < -14) continue;
      const cl = T.classes[c.cls];
      if (ky + PICKUP.R < c.y || ky - PICKUP.R > c.y + cl.height + 0.3) continue;
      const hx = Math.sin(c.h), hz = Math.cos(c.h), al = dx * hx + dz * hz, ac = dz * hx - dx * hz;
      if (Math.abs(al) < cl.len / 2 + 1 && Math.abs(ac) < cl.wid / 2 + PICKUP.R) return `${cl.id}${c.cop ? ' (patrol)' : ''} ${c.path === k.path ? `lane ${c.from}>${c.to} at ${c.v.toFixed(1)} m/s` : 'from another road'}`;
    }
    return null;
  }
}

// ------------------------------------------------------------------------------------------------- the look
// the disc: a front face and a back face (the icon, read the right way round from either side) and the rim band; one
// draw call (the band's texture coordinates point at the texture's corner, the ring's colour)
export function discGeometry(R: number, T: number, n: number) {
  const P: number[] = [], U: number[] = [], I: number[] = [];
  const face = (z: number, mirror: number) => {
    const c = P.length / 3; P.push(0, 0, z); U.push(0.5, 0.5);
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, x = Math.cos(a) * R, y = Math.sin(a) * R; P.push(x, y, z); U.push(0.5 + (mirror * x) / (2 * R), 0.5 + y / (2 * R)); }
    for (let i = 0; i < n; i++) { if (mirror > 0) I.push(c, c + 1 + i, c + 2 + i); else I.push(c, c + 2 + i, c + 1 + i); }
  };
  face(T / 2, 1); face(-T / 2, -1);
  const b = P.length / 3;
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, x = Math.cos(a) * R, y = Math.sin(a) * R; P.push(x, y, T / 2, x, y, -T / 2); U.push(0.02, 0.02, 0.02, 0.02); }
  for (let i = 0; i < n; i++) { const f = b + 2 * i, k = b + 2 * i + 1, f1 = f + 2, k1 = k + 2; I.push(f, k, f1, f1, k, k1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  g.computeBoundingSphere();
  return g;
}
// the disc's picture: the kind's colour everywhere (the rim band and the ring), a dark disc inside the ring, and the HUD
// key's icon in white on it
function discTexture(k: AbilityId) {
  const S = 128, t = ownTexture(S, S, (x) => {
  x.fillStyle = PICKUP_COLOR[k]; x.fillRect(0, 0, S, S);
  x.beginPath(); x.arc(S / 2, S / 2, S * 0.4, 0, Math.PI * 2); x.fillStyle = '#0b0f1a'; x.fill();
  x.save(); x.translate(S / 2, S / 2); x.scale(S * 0.56 / 24, -S * 0.56 / 24); x.translate(-12, -12);   // (y flipped: the texture's v runs up)
  x.strokeStyle = '#ffffff'; x.lineWidth = 2.3; x.lineCap = 'round'; x.lineJoin = 'round';
  x.stroke(new Path2D(GLYPH[k]));
  x.restore();
  });
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.flipY = false;
  return t;
}
// the glow and the beam, in white (each kind's material tints it): a soft round glow at the disc and a narrow column of
// light rising 11 m from it, fading as it goes up
// (made once and shared: Cops & Robbers' beacons, tagMarks.ts, use the same texture)
let glowMade: THREE.Texture | null = null;
export function glowTexture() {
  if (glowMade) return glowMade;
  const t = ownTexture(64, 256, (x, W, H) => {
  const img = x.createImageData(W, H), cy = H * (1 - GLOW_C), sg = W * 0.28, edge = Math.exp(-((W / 2 - 1) ** 2) / (sg * sg));   // (nothing left at the sides: 3.7 % there drew the quad's edge)
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const dx = i + 0.5 - W / 2, dy = j + 0.5 - cy;
    const glow = Math.max(0, Math.exp(-(dx * dx + dy * dy) / (sg * sg)) - edge) / (1 - edge) * 0.9;
    const beam = j < cy ? Math.max(0, 1 - Math.abs(dx) / (W * 0.09)) * Math.pow(j / cy, 1.6) * 0.55 : 0;
    const a = Math.min(1, Math.max(glow, beam)), o = (j * W + i) * 4;
    img.data[o] = img.data[o + 1] = img.data[o + 2] = 255; img.data[o + 3] = Math.round(a * 255);
  }
  x.putImageData(img, 0, 0);
  });
  t.colorSpace = THREE.SRGBColorSpace;
  return (glowMade = t);
}
/** the glow quad's centre, up from its foot (tagMarks.ts places its quads the same way) */
export const GLOW_FOOT = GLOW_C;
