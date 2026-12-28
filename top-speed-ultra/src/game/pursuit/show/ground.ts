// The ground show of the hotter Pursuit (owner, 2026-12-22: "NEW NEON HUD AND HOTTER PURSUIT MODE!!"; the brief's sections
// 2 to 4): what each heat's police wear, spike strips with burning flares you can read in time, the sparks and the
// wobble of lost tyres, the nitro canister, its pickup and its burn, and the smoke of a wreck. Looks only: it reads the
// rules (Chase, Traffic) and never changes them.
//
// Draw calls: the light bars, black-and-white marks and the units that are only seen (convoy.ts) 1, the SUVs' gear 1, the armoured truck's 1, the strips 1,
// the canisters 1, the SWAT wall 1 (swat.ts), all fire, light and smoke 1; each only while there is something of it on the road. Everything is made
// once with the game and drawn once, folded to nothing, in a run's first frames, so no shader is built in the middle of
// a run. Red and blue change three times a second at most, softly; with reduced motion they are steady, nothing stretches
// and nothing rushes by. The numbers of the look are here; the rules' numbers are in ../table.ts.

import * as THREE from 'three';
import { ORIGIN, type Path } from '../../world/Path';
import type { PlayerView, Traffic, TrafficCar } from '../../traffic/Traffic';
import { clamp } from '../../util';
import { HERO_REACH } from '../../traffic/hero';
import { GLINT } from '../../road/surfaces';
import { TRAFFIC_SPECS } from '../../../preview/traffic';
import { CHASE } from '../table';
import type { Chase } from '../Chase';
import { canGeometry, stripGeometry, suvGeometry, triangles, truckGeometry } from './groundModels';
import { FADE_M, FIRE, GLOW, GroundFx, JET, LINE, NOZZLE_M, PLUME, POOL, SMOKE, SPARK } from './groundFx';
import { SwatShow } from './swat';
import { WAVE } from '../../traffic/toss';
import { BIG, Convoy, ROOF, unitGeometry, unitMaterial, type SceneCtx, type SceneUnit } from './convoy';
import type { Network } from '../../world/Network';
import type { StreetGraph } from '../../anaheim/StreetGraph';

const UNITS = 12, SEEN = 30, STRIPS = 24, CANS = 5;
const SIREN_HZ = 1.5;                      // red to blue and back this often: three changes a second
const FLARE_GAP = 9;                       // m between the flares that lead up to a strip
const POP = 0.35;                          // s: a taken canister bursts (Cans.ts lets it go after as long)
export const LOOK = {
  fov: [0, 7, 8.5, 10] as const,           // degrees the view opens while a nitro burns, by its place in a chain
  seat: [0, 11, 13, 15] as const,          // and from the driver's seat, where it is all you see of it
  roll: 0.011,                             // rad the view leans with the wobble of lost tyres
};
export interface GroundCtx {
  dt: number; time: number; day: number; retro: boolean; low: boolean; still: boolean;      // still: reduced motion
  height: number;                          // the picture's height (CSS px)
  root: THREE.Vector3; psi: number; vx: number; vy: number; traffic: Traffic; eye: THREE.Vector3;
  wide?: boolean;                          // the picture is wider than high
  roof?: THREE.Vector3;                    // the rear-view mirror on it: its left, right and lower edge, -1..1; z 9 without one
  side?: number;                           // the tangent from its middle to its side edge
  seat?: boolean;                          // the camera is in the car (or on its hood), looking ahead
  back?: boolean;                          // the big picture looks at what is behind you (looking back, the photo camera)
  floats?: boolean;                        // the body on it has no wheels (ultra/atelier.ts): no sparks off its rims
  lock?: number;                           // Locked In, 0..1: green light under your tyres
  wave?: number;                           // Clear Path: s since it was used, -1 without
  net?: Network | null; streets?: StreetGraph | null;      // the freeways, and Anaheim's streets while you are on them
}

const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), OFF = new THREE.Matrix4();
const AT = { x: 0, y: 0, z: 0, h: 0 };
const NONE = new THREE.Matrix4().makeScale(0, 0, 0);

const LOW_BODIES = 22, LOW_SOLID = 2870, LOW_GROUND = 3240, LOW_NEAR = 60, GO_S = 0.4, BLACK = new THREE.Color(0x101318), UNIT = { brake: 0, left: 0, right: 0, cop: true, red: 0, blue: 0, seed: 0, blur: 0 };
export class GroundShow {
  readonly group = new THREE.Group();
  readonly fx: GroundFx;
  readonly convoy = new Convoy();          // the police that are only seen
  readonly swat: SwatShow;                 // the SWAT wall
  private readonly bar: THREE.InstancedMesh; private readonly suv: THREE.InstancedMesh; private readonly truck: THREE.InstancedMesh;
  private readonly strip: THREE.InstancedMesh; private readonly can: THREE.InstancedMesh; private readonly all: THREE.InstancedMesh[];
  private readonly flash: THREE.InstancedBufferAttribute; private readonly what: THREE.InstancedBufferAttribute;
  private readonly tris: number[];
  private readonly seen: SceneCtx = { dt: 0, low: false, traffic: null as unknown as Traffic };
  private nSeen = 0; private nBar = 0; private nSuv = 0; private nTruck = 0;
  private readonly units: (TrafficCar | null)[] = Array.from({ length: UNITS }, () => null);
  private readonly barAt = new Float32Array(UNITS * 3);    // where each unit's light bar is, in the scene
  private prime = 4;                                       // frames left in which every program is drawn once
  private time = 0; private still = false;
  private smokeT = 0; private sparkT = 0; private rushT = 0; private streakT = 0; private brakeT = 0; private dustT = 0;
  private wasFlat = 0; private wasTaken = 0; private open = 0; private lean = 0; private leanT = 0;
  private lift = 0; private crowd = 0; private px = 0; private pz = 0; private gear = 130;

  constructor() {
    const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.35, ...o });
    const gear = std({}), steel = std({ roughness: 0.4, metalness: 0.45, emissive: 0x2a1008 }), blue = std({ roughness: 0.24, metalness: 0.3, emissive: 0x0634b8, emissiveIntensity: 0.55 });
    const inst = (g: THREE.BufferGeometry, m: THREE.Material, n: number, name: string) => {
      const x = new THREE.InstancedMesh(g, m, n); x.count = 0; x.visible = false; x.frustumCulled = false; x.name = name; x.castShadow = false; x.receiveShadow = false;
      x.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(x); return x;
    };
    const ug = unitGeometry(), many = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array((UNITS + SEEN) * n), n).setUsage(THREE.DynamicDrawUsage);
    ug.setAttribute('aFlash', (this.flash = many(2))); ug.setAttribute('aUnit', (this.what = many(4)));
    this.bar = inst(ug, unitMaterial(), UNITS + SEEN, 'ground-units');
    this.suv = inst(suvGeometry(), gear, UNITS, 'ground-suv'); this.truck = inst(truckGeometry(), gear, 4, 'ground-truck');
    this.strip = inst(stripGeometry(CHASE.spikes.deep), steel, STRIPS, 'ground-strip'); this.can = inst(canGeometry(), blue, CANS, 'ground-nitro');
    this.fx = new GroundFx(520, 120); this.swat = new SwatShow(inst, this.fx.u);
    this.all = [this.bar, this.suv, this.truck, this.strip, this.can, this.swat.mesh];
    this.tris = this.all.map((m) => triangles(m.geometry));
    this.group.add(this.fx.mesh);
    this.group.name = 'ground-show';
  }

  /** a run begins: nothing left over, every program drawn once in its first frames */
  reset() {
    this.fx.clear(); this.convoy.clear(); this.swat.reset(); this.prime = 4; this.smokeT = this.sparkT = this.rushT = this.streakT = this.brakeT = 0; this.wasFlat = this.wasTaken = 0; this.open = this.lean = this.leanT = this.crowd = 0;
  }

  // -------------------------------------------------------------------------------- the units (Traffic.render calls these)
  /** a traffic render begins */
  begin() { this.nBar = this.nSuv = this.nTruck = 0; }
  /** one unit, at its place in the scene; `roof`: where its light bar's foot stands (m); `steady`: both halves lit (the intro's still) */
  unit(c: TrafficCar, at: THREE.Matrix4, roof: number, barZ: number, steady: boolean, whole = false) {
    const i = this.nBar; if (i >= UNITS) return;
    this.nBar++; this.units[i] = c;
    this.bar.setMatrixAt(i, whole ? NONE : at); this.what.setXYZW(i, c.cls === 1 ? 1 : 0, c.cls > 1 ? 2 : 1, roof, barZ);
    M.multiplyMatrices(at, OFF.makeTranslation(0, roof, barZ)); this.barAt[i * 3] = M.elements[12]; this.barAt[i * 3 + 1] = M.elements[13] + 0.13; this.barAt[i * 3 + 2] = M.elements[14];
    const f = steady || this.still ? 0.75 : this.beat(c.id), g = steady || this.still ? 0.75 : 1 - f;
    this.flash.setXY(i, f, g); if (whole) return;      // (a detailed body has its own bar, marks and gear: hero.ts)
    // (what the big ones wear is drawn near you: further off it is under a pixel)
    const e = at.elements, r = Math.hypot(e[12] - this.px, e[14] - this.pz);
    if (c.cls === 1) { if (r < this.gear) this.suv.setMatrixAt(this.nSuv++, at); }
    else if (c.cls === 5 && this.nTruck < 4) this.truck.setMatrixAt(this.nTruck++, at);
  }
  /** what a unit's bar shines now, red and blue (hero.ts's bodies) */
  beats(id: number, steady: boolean, out: { red: number; blue: number }) { const s = steady || this.still; out.red = s ? 0.75 : this.beat(id); out.blue = s ? 0.75 : 1 - out.red; }
  // red's share now, 0..1, eased over a tenth of a second: half the units are on the other beat, so the whole is steadier
  beat(id: number) { const s = clamp(Math.sin(2 * Math.PI * SIREN_HZ * this.time) * 2.2, -1, 1); return 0.5 + (id % 2 ? 0.5 : -0.5) * s; }

  // -------------------------------------------------------------------------------- what the view does (Game.updateCamera)
  /** degrees the field of view opens */
  get fov() { return this.open; }
  /** 0..1: a unit is right behind you, where the chase camera flies: it backs up and climbs, so the unit stands in the picture under it */
  get room() { return this.crowd; }
  /** rad the view leans */
  get roll() { return this.lean; }

  private put(m: THREE.InstancedMesh, i: number, p: Path, s: number, d: number, up: number, w: number) {
    p.at(s, d, AT); P.set(AT.x - ORIGIN.x, AT.y + this.lift + up, AT.z - ORIGIN.z); E.set(0, AT.h + Math.PI, 0); Q.setFromEuler(E); S.set(w, 1, 1);
    m.setMatrixAt(i, M.compose(P, Q, S));
  }

  // one burning flare: its foot on the road at (x, y, z), `near` m ahead of you
  flare(x: number, y: number, z: number, near: number, day: number, sd: number, smoke: boolean) {
    const F = this.fx;
    if (near < 170) F.add(POOL, x, y, z, 0, 0, 5.2, 5.2, 0, 1.15 - 0.5 * day, 0.16, 0.05, 0.22 * day);
    F.add(FIRE, x, y, z, 0.1 * (sd - 0.5), 0.95, 0.06, 0.6, 4.4, 2.8, 0.5, 0.12, 0.55 + 0.4 * day, 0, sd);
    F.add(GLOW, x, y + 0.2, z, 0, 0, 0, 1.5, 9, 1.9, 0.22, 0.06, 0.1 + 0.5 * day);
    if (near < 95 && smoke) F.add(PLUME, x, y + 0.5, z, 0.7, 3.4, 0.4, 1.5, 0, 0.7, 0.16, 0.05, 0.42, 0, sd);
  }

  // one closed lane (or shoulder) of a strip: the mat, its burning edge, the flares that lead up to it
  private rows = 0; private solid = 190;             // pieces of strip that lie on the road, seen as such yet or not; m within which they are
  private row(p: Path, s: number, a: number, b: number, i: number, away: number, day: number, seed: number) {
    const w = b - a - 0.12; if (w < 0.3 || i >= STRIPS) return i;
    const mid = (a + b) / 2, F = this.fx;
    this.put(this.strip, i, p, s, mid, 0.01, w); this.rows++; if (away > this.solid) i--;            // (further off only its light is seen, but its room is kept from the start)
    const x = P.x, y = P.y, z = P.z, cs = Math.cos(AT.h), sn = Math.sin(AT.h);       // (across the road: cs, -sn)
    F.add(LINE, x + cs * w * 0.5, y + 0.2, z - sn * w * 0.5, -cs * w, 0, sn * w, 0.34, 3, 2.3, 0.22, 0.06, 0.35 + 0.4 * day);
    // the glint that runs along the teeth, once every two seconds
    const g = this.still ? 0.5 : (this.time * 0.5 + seed * 0.37) % 1, gx = (g - 0.5) * w;
    F.add(GLOW, x + cs * gx, y + 0.24, z - sn * gx, 0, 0, 0, 0.55, 3, 1.1, 1.1, 1.05, 0);
    for (let k = 1; k <= CHASE.spikes.flares; k++) {
      const near = away - 4 - k * FLARE_GAP; if (near < -12) continue;
      p.at(Math.max(1, s - 4 - k * FLARE_GAP), mid, AT);
      this.flare(AT.x - ORIGIN.x, AT.y + this.lift + 0.05, AT.z - ORIGIN.z, near, day, (seed * 0.31 + k * 0.23) % 1, k % 2 === 1);
    }
    return i + 1;
  }

  /** once a frame, after the traffic is drawn. `show`: a Pursuit on screen */
  frame(X: Chase, v: PlayerView, show: boolean, c: GroundCtx) {
    const F = this.fx, day = c.day, night = 1 - day, dt = Math.min(c.dt, 0.05);
    this.time = c.time; this.still = c.still; this.px = c.root.x; this.pz = c.root.z; this.gear = c.low ? 42 : 130;
    F.u.uTime.value = c.still ? c.time * 0.2 : c.time % 600; F.u.uH.value = Math.max(200, c.height); if (c.roof) F.u.uRoof.value.copy(c.roof); F.u.uSky.value = 0.4 + 0.5 * day; F.u.uBands.value = c.retro ? 1 : 0;
    F.begin();
    let nStrip = 0, nCan = 0; const S0 = this.convoy; this.nSeen = 0;
    if (show || S0.any) { if (!show) this.lift = 0; this.seen.dt = dt; this.seen.low = c.low; this.seen.traffic = c.traffic; this.seen.net = c.net; this.seen.streets = c.streets; const e = 0.96 * (c.side ?? (c.wide ? 1.1 : 0.42)); this.seen.edge = e; this.seen.edgeL = c.seat ? e * 0.85 : e; this.seen.back = c.seat ? 0 : c.side ? clamp((c.root.x - c.eye.x) * Math.sin(c.psi) + (c.root.z - c.eye.z) * Math.cos(c.psi), 0, 14) : c.wide ? 7.8 : 9.4; S0.frame(v, show ? X.heat : 0, this.seen); this.scenery(c, v); }
    if (show) {
      const fx = Math.sin(c.psi), fz = Math.cos(c.psi), wx = fx * c.vx + fz * c.vy, wz = fz * c.vx - fx * c.vy;    // forward; the car's speed in the world
      const X0 = c.root.x + ORIGIN.x, Y0 = c.root.y, Z0 = c.root.z + ORIGIN.z;
      this.lift = v.y - v.altitude - v.path.at(v.s, v.d, AT).y;
      this.wrecks(c, dt, v);
      this.tyres(X, c, dt, X0, Y0, Z0, fx, fz, wx, wz);
      this.nitro(X, v.len / 2, c, dt, X0, Y0, Z0, fx, fz, wx, wz);
      if (c.lock) this.locked(c, dt, X0, Y0, Z0, fx, fz, wx, wz);
      if (c.wave! >= 0) this.wave(c, v);
      this.spins(c, dt, v);
      F.particles(dt, wx, wz, Y0);
      // the strips and their flares
      this.rows = 0;
      for (const k of X.strips.list) {
        if (!k.live || !k.path) continue; const p = k.path, away = k.s - v.s; let n = 0; this.solid = c.low && X.t - k.born < GO_S ? 120 : 190;      // (Low: just laid, far off, it waits till the ones that make room for it are gone)
        if (k.left) nStrip = this.row(p, k.s, p.paveL, p.edgeL, nStrip, away, day, k.id * 7);
        for (let i = 0; i < p.lanes; i++) if (k.mask & (1 << i)) { nStrip = this.row(p, k.s, p.edgeL + i * p.laneWidth, p.edgeL + (i + 1) * p.laneWidth, nStrip, away, day, k.id * 7 + ++n); }
        if (k.right) nStrip = this.row(p, k.s, p.edgeR, p.paveR, nStrip, away, day, k.id * 7 + 6);
      }
      // the canisters: a bottle that turns slowly over its lane, a halo, a shaft of light to be seen from far off, a pool under it
      for (const o of X.cans.list) {
        if (!o.live || !o.path || nCan >= CANS) continue;
        o.path.at(o.s, o.d, AT); const x = AT.x - ORIGIN.x, y = AT.y + this.lift, z = AT.z - ORIGIN.z;
        if (o.gone >= 0) {                                     // taken, or gone out: it opens into a ring of light and is not there any more
          const u = clamp((X.t - o.gone) / POP, 0, 1), f = (1 - u) * (1 - u); if (u < 1) F.add(GLOW, x, y + 1.1, z, 0, 0, 0, 1.6 + 4 * u, 0, 0.25 * f, 0.9 * f, 2 * f);
          continue;
        }
        const up = Math.min(1, (X.t - o.born) * 2.5) * clamp((o.s - v.s - 2.5) / 6, 0, 1), bob = c.still ? 0 : 0.08 * Math.sin(this.time * 2.1 + o.id);
        P.set(x, y + 1.12 + bob, z); E.set(0.2, c.still ? 0.6 : this.time * 1.9 + o.id, 0.16); Q.setFromEuler(E); S.setScalar(up); this.can.setMatrixAt(nCan++, M.compose(P, Q, S));
        F.add(POOL, x, y + 0.05, z, 0, 0, 3.4, 3.4, 0, 0.05 * up, (0.5 - 0.2 * day) * up, (1.3 - 0.5 * day) * up);
        F.add(LINE, x, y + 0.2, z, 0, 7.5 * up, 0, 0.62, 2.2, 0.06, 0.55, 1.5, 0.25 * day);
        F.add(GLOW, x, y + 1.12 + bob, z, 0, 0, 0, 3.1 * up, 11, 0.03, 0.4, 1.4, 0.45 * day);
      }
      this.swat.frame(X.wall, v, c, this, this.lift, X.t);
      this.lights(c, night, v);
    } else { this.open = this.lean = this.crowd = this.swat.n = 0; }
    F.end();
    // what is on the road is drawn; in a run's first frames everything is, folded to nothing, so its program is ready
    const priming = show && this.prime > 0; if (priming) this.prime--;
    if (priming && !F.n) { F.add(GLOW, 0, -900, 0, 0, 0, 0, 0, 0, 0, 0, 0); F.end(); }
    this.set(this.bar, this.nBar + this.nSeen, priming); this.set(this.suv, this.nSuv, priming); this.set(this.truck, this.nTruck, priming); this.set(this.strip, nStrip, priming); this.set(this.can, nCan, priming); this.set(this.swat.mesh, this.swat.n, priming);
    if (this.nBar + this.nSeen) this.flash.needsUpdate = this.what.needsUpdate = true;
  }
  private set(m: THREE.InstancedMesh, n: number, priming: boolean) {
    if (!n && priming) { m.setMatrixAt(0, NONE); // (nothing yet)
      n = 1; }
    m.count = n; m.visible = n > 0; if (n) m.instanceMatrix.needsUpdate = true;
  }

  // a light bar's glow and the colour it throws on the road round the unit: red on its left, blue on its right (`cs, -sn` is
  // across the road, from its right to its left), its lamps `roof` m over the road
  beacon(x: number, y: number, z: number, cs: number, sn: number, f: number, g: number, roof: number, far: number, day: number, soft = 1, wide = 1) {
    const F = this.fx, night = 1 - day, s = 1.25 + 0.35 * night, w = (2.7 + 1.1 * night) * wide, o = 0.8 * day;
    F.add(GLOW, x + cs * 0.38, y, z - sn * 0.38, 0, 0, 0, w * (0.55 + 0.45 * f), 15, 2.3 * s * f, 0.1 * f, 0.07 * f, o * f);
    F.add(GLOW, x - cs * 0.38, y, z + sn * 0.38, 0, 0, 0, w * (0.55 + 0.45 * g), 15, 0.08 * g, 0.36 * g, 2.5 * s * g, o * g);
    if (far > 170) return;
    const k = (0.55 + 0.55 * night) * soft, a = 0.5 * day * soft, gy = y - roof;
    F.add(POOL, x + cs * 2.1, gy, z - sn * 2.1, sn * 12, 0, cs * 12, 7.4, 0, k * f, 0.03 * f, 0.02 * f, a * f, 0, FADE_M);
    F.add(POOL, x - cs * 2.1, gy, z + sn * 2.1, sn * 12, 0, cs * 12, 7.4, 0, 0.02 * g, 0.12 * g, k * 1.15 * g, a * g, 0, FADE_M);
  }

  // the units that are only seen (convoy.ts): their bodies in the bars' own draw call, their light in the sprites'
  private scenery(c: GroundCtx, v: PlayerView) {
    const F = this.fx, day = c.day, night = 1 - day, lift = c.streets ? this.lift : 0;
    // (Low: at most LOW_BODIES are drawn, yours and these, and with what the SUVs and trucks wear at most LOW_SOLID triangles; over that the farthest show their lights alone, none nearer than 60 m for the second)
    // (and with a SWAT wall in the picture never more than LOW_GROUND in all, whatever the air show has up: the wall, the lights, strips and canisters count too)
    const T = this.tris, wall = c.low && (this.swat.n > 0 || this.swat.soon), worn = c.traffic.driverTris + this.nSuv * T[1] + this.nTruck * T[2]; let most = Math.min(LOW_BODIES, Math.floor((LOW_SOLID - worn) / T[0]));
    if (wall) most = Math.min(most, Math.floor((LOW_GROUND - worn - this.swat.room - (this.fx.last + 12) * 2 - this.rows * T[3] - (this.can.visible ? this.can.count * T[4] : 0)) / T[0]));
    if (c.low) this.thin(most, wall, !!c.back, c.dt);
    const hero = c.traffic.hero; let hk = 0;
    for (const o of this.convoy.list) {
      if (!o.on) continue;
      const x = o.x - ORIGIN.x, y = o.y + lift, z = o.z - ORIGIN.z, cs = Math.cos(o.h), sn = Math.sin(o.h), k = o.suv ? 1 : 0, big = o.big ? BIG : 1; let roof = ROOF[k] * big; const far = Math.abs(o.u);
      const b0 = this.still ? 0.75 : this.beat(o.id), f = b0 * o.lit, g = (this.still ? 0.75 : 1 - b0) * o.lit;
      // (near you on High and Ultra: the same bodies as the units that chase you, at this one's own size)
      const near = Math.hypot(x - c.root.x, z - c.root.z), kind = hero && o.body && near < HERO_REACH ? hero.takes(k ? 'suv' : 'sedan') : null;
      if (hero && kind) {
        const H = TRAFFIC_SPECS[kind], sc = (k ? 4.6 : 4.88) * big / H.len; roof = H.roof * sc; hk++;
        P.set(x, y + 0.01, z); E.set(o.pitch, o.h + Math.PI, 0); Q.setFromEuler(E); S.setScalar(sc); UNIT.red = f; UNIT.blue = g; UNIT.seed = o.id; UNIT.blur = clamp((o.v - 8) / 18, 0, 1); UNIT.brake = o.leaving || o.ends ? 1 : 0;
        hero.car(kind, M.compose(P, Q, S), BLACK, UNIT, (o.s * o.dir / (H.r * sc)) % (2 * Math.PI), near); hero.siren(x, y + roof + 0.2, z, near, f, g);
        F.add(POOL, x, y + 0.03, z, sn * 6.6 * big, 0, cs * 6.6 * big, 3.1 * big, 0, 0, 0, 0, 0.85);
      } else if (o.body && (c.low ? o.show > 0 : far < 320)) {
        const i = this.nBar + this.nSeen++;
        P.set(x, y + 0.02, z); E.set(o.pitch, o.h + Math.PI, 0); Q.setFromEuler(E); S.setScalar(c.low ? big * o.show : big); this.bar.setMatrixAt(i, M.compose(P, Q, S));
        this.what.setXYZW(i, k, o.big ? -1 : 0, ROOF[k], 0); this.flash.setXY(i, f, g);
        if (far < 140 && (!c.low || o.show === 1)) F.add(POOL, x, y + 0.03, z, sn * 6.6 * big, 0, cs * 6.6 * big, 3.1 * big, 0, 0, 0, 0, 0.85);                          // (its own shade under it)
      }
      if (o.lit > 0.01) this.beacon(x, y + roof + 0.13 * big, z, cs, sn, f, g, roof + 0.1, far, day, 1, o.big ? 1.4 + 0.8 * clamp((far - 12) / 25, 0, 1) : 1);      // (a bigger glow, more so further off: it is what you see first)
      if (o.v > 2 && far < 110 && (o.med || (o.kind === 'wait' && o.v < 26))) {         // (it pulls out hard, or tears along the dirt: a plume off its tyres)
        this.dustT -= c.dt; if (this.dustT <= 0 && c.dt > 0) { this.dustT = c.low ? 0.07 : 0.045; F.emit(SMOKE, o.x - sn * 2.4 * big, y + 0.4, o.z - cs * 2.4 * big, sn * o.v * 0.35 + Math.random() - 0.5, 1.2 + Math.random(), cs * o.v * 0.35 + Math.random() - 0.5, 1.2 + 0.5 * Math.random(), 1, 4.4, 0.92, 0.76, 0.54, 0.6); }
      }
      const fx = sn * 2.4 * big, fz = cs * 2.4 * big;
      if (o.kind === 'back' || o.kind === 'wait' || (o.kind === 'mouth' && o.hot)) for (let e = -1; e <= 1; e += 2) F.add(GLOW, x + fx + cs * e * 0.6, y + 0.68, z + fz - sn * e * 0.6, 0, 0, 0, 0.55 + 0.35 * night, 3.2, 1.5, 1.42, 1.25, 0);
      for (let e = 1; e <= o.flares; e++) { const b = 3 + e * 7; this.flare(x - sn * b + cs * 0.75, y + 0.05, z - cs * b - sn * 0.75, far, day, (o.id * 0.37 + e * 0.23) % 1, e === 2); }
    }
    if (hk) hero!.end();
    if (hero && !c.still && GLINT.wet > 0.3 && c.dt > 0) this.spray(c, v);
  }

  // Low: which of them have a body in this picture, `most` with yours. The farthest go first. With a SWAT wall up: those well behind you, only
  // ever small in the mirror, before any other, then those that race along far ahead before one that stands there and will be near you soon; these shrink away, small as
  // they are, stay so until you are past the wall, and grow back. Their lights are always there
  private thin(most: number, wall: boolean, back: boolean, dt: number) {
    const L = this.convoy.list, step = dt / GO_S; let reach = 1e9, n = most + 1, drawn = this.nBar; if (wall && !this.swat.coming || !wall) for (const o of L) o.rest = false;
    const mirror = (o: SceneUnit) => wall && !back && o.u < -35, rank = (o: SceneUnit) => Math.abs(o.u) * (wall && o.v < 8 && o.u > 0 ? 0.5 : 1) + (mirror(o) ? 115 : 0);
    while (n > most) {
      let far = 0, u = 0; n = this.nBar;
      for (const o of L) if (o.on && o.body && !o.rest && Math.abs(o.u) < (o.u > 0 ? (wall && o.v < 8 ? 160 : 115) : 85)) { const k = rank(o); if (k < reach) { n++; if (k > far) { far = k; u = Math.abs(o.u); } } }
      if (n > most) { if (!far || (u < (wall ? LOW_NEAR - 15 : LOW_NEAR) && far < 115 && (wall || n <= LOW_BODIES))) break; reach = far; }
    }
    for (const o of L) {
      if (!o.on || !o.body || Math.abs(o.u) >= (o.u > 0 ? 115 : 85)) { o.show = -1; continue; }
      const stay = rank(o) < reach && !o.rest; if (!stay && wall && o.kind === 'run') o.rest = true;
      if (o.show < 0) o.show = stay && !wall ? 1 : 0; else if (!stay) o.show = wall || o.show < 1 ? Math.max(0, o.show - step) : 0;
      if (o.show > 0) drawn++;
    }
    for (const o of L) if (o.on && o.show >= 0 && o.show < 1 && !o.rest && rank(o) < reach && (o.show > 0 || drawn < most)) { if (!o.show) drawn++; o.show = Math.min(1, o.show + Math.max(step, 0.01)); }
  }

  // High and Ultra in the rain: water thrown up behind the wheels of the cars near you and your own, thin and low
  private wetT = 0; private wetI = 0;
  private spray(c: GroundCtx, v: PlayerView) {
    this.wetT -= c.dt; if (this.wetT > 0) return; this.wetT = 0.05;
    const L = c.traffic.cars; let o: TrafficCar | null = null;
    for (let i = 0; i < L.length && !o; i++) { const q = L[(this.wetI = (this.wetI + 1) % L.length)]; if (q.v > 13 && (q.x - v.x) ** 2 + (q.z - v.z) ** 2 < 45 * 45) o = q; }
    const e = Math.random() < 0.5 ? -1 : 1, W = GLINT.wet;
    if (o) { const l = c.traffic.classes[o.cls].len * 0.5 - 0.3, sn = Math.sin(o.h), cs = Math.cos(o.h); this.fx.emit(SMOKE, o.x - sn * l + cs * e * 0.75, o.y + 0.25, o.z - cs * l - sn * e * 0.75, sn * o.v * 0.72, 0.9 + Math.random() * 0.7, cs * o.v * 0.72, 0.7, 0.45, 2.3, 0.62, 0.66, 0.7, 0.2 * W); }
    if (v.v > 16 && !c.seat && !v.altitude) { const sn = Math.sin(v.psi), cs = Math.cos(v.psi); this.fx.emit(SMOKE, v.x - sn * 2 + cs * e * 0.85, v.y + 0.2, v.z - cs * 2 - sn * e * 0.85, sn * v.v * 0.8, 0.7 + Math.random() * 0.5, cs * v.v * 0.8, 0.45, 0.35, 1.5, 0.62, 0.66, 0.7, 0.16 * W); }
  }

  // the light of the units' own bars, and the truck's brake lamps
  private lights(c: GroundCtx, night: number, v: PlayerView) {
    const F = this.fx, B = this.barAt; let wash = 0, red = 0, close = false; const hs = Math.sin(c.psi), hc = Math.cos(c.psi);
    for (let i = 0; i < this.nBar; i++) {
      const o = this.units[i]!, x = B[i * 3], y = B[i * 3 + 1], z = B[i * 3 + 2], cs = Math.cos(o.h), sn = Math.sin(o.h);
      const f = this.still ? 0.75 : this.beat(o.id), g = this.still ? 0.75 : 1 - f, far = Math.hypot(o.x - v.x, o.z - v.z);
      if (o.cls === 5 && o.acc < -1.2 && far < 220) {           // the armoured truck brakes: two broad red lamps, and its tyres smoke
        const bx = -sn * 4.14, bz = -cs * 4.14, gy = y - 3.5;
        for (let e = -1; e <= 1; e += 2) F.add(GLOW, x + bx + cs * e * 0.86, gy + 1.28, z + bz - sn * e * 0.86, 0, 0, 0, 1.25, 7, 2.6, 0.1, 0.05, 0.5);
        this.brakeT -= c.dt; if (this.brakeT <= 0 && far < 110) { this.brakeT = 0.07; for (let e = -1; e <= 1; e += 2) this.puff(x + ORIGIN.x - sn * 2.3 + cs * e, gy + 0.25, z + ORIGIN.z - cs * 2.3 - sn * e, sn * o.v * 0.5, cs * o.v * 0.5, 0.7, 2.6, 1.1, 0.4); }
      }
      const back = -(o.x - v.x) * hs - (o.z - v.z) * hc, side = Math.abs((o.x - v.x) * hc - (o.z - v.z) * hs); if (back > 2 && back < (this.crowd > 0.5 ? 16 : 13) && side < 2.4 && o.cls < 2) close = true;      // (a patrol car or an SUV: the armoured truck only ever falls behind)
      this.beacon(x, y, z, cs, sn, f, g, o.cls === 5 ? 3.5 : o.cls === 1 ? 1.75 : 1.5, far, c.day, back > 0 && side < 4 ? clamp(0.4 + (back - 7) / 20, 0.4, 1) : 1);      // (on your bumper its light on the road is under your own camera: softer)
      if (o.s < v.s + 6 && far < 45) { const k = 1 - far / 45; if (k > wash) { wash = k; red = f; } }
    }
    this.crowd += ((close ? 1 : 0) - this.crowd) * (1 - Math.exp(-c.dt * (close ? 3 : 1.1))); if (!close && this.crowd < 0.002) this.crowd = 0;
    // one right behind you: its red and blue on the road beside your own car
    if (wash > 0) {
      const k = wash * (0.1 + 0.34 * night), sn = Math.sin(c.psi), cs = Math.cos(c.psi), x = c.root.x, y = c.root.y + 0.05, z = c.root.z;
      F.add(POOL, x + cs * 3.1, y, z - sn * 3.1, sn * 11, 0, cs * 11, 4.6, 0, k * red, 0.02 * k * red, 0.02 * k * red);
      F.add(POOL, x - cs * 3.1, y, z + sn * 3.1, sn * 11, 0, cs * 11, 4.6, 0, 0.02 * k * (1 - red), 0.12 * k * (1 - red), k * 1.1 * (1 - red));
    }
  }

  private puff(x: number, y: number, z: number, vx: number, vz: number, w0: number, w1: number, life: number, over: number, shade = 0.78, up = 0) {
    const a = Math.random() * 6.283, j = 0.5 + Math.random();
    this.fx.emit(SMOKE, x, y, z, vx + Math.cos(a) * j, 0.7 + up + Math.random() * 0.8, vz + Math.sin(a) * j, life * (0.8 + Math.random() * 0.4), w0, w1, shade, shade, shade * 1.02, over);
  }

  // a car that has been hit stands smoking from its bonnet till it drives on (two at a time)
  private wrecks(c: GroundCtx, dt: number, v: PlayerView) {
    this.smokeT -= dt; if (this.smokeT > 0 || dt <= 0) return;
    this.smokeT = c.low ? 0.15 : 0.09; let n = 0;
    for (const o of c.traffic.cars) {
      if (o.stopT <= 0 || o.toss || n >= 2 || Math.abs(o.x - v.x) > 130 || Math.abs(o.z - v.z) > 130) continue;
      n++; const L = c.traffic.classes[o.cls].len * 0.36, sn = Math.sin(o.h), cs = Math.cos(o.h);
      this.puff(o.x + sn * L, o.y + 1.1, o.z + cs * L, sn * o.v * 0.4 + 0.6, cs * o.v * 0.4, 1.1, 6, 2.6, 0.5 + 0.45 * Math.random(), 0.42 + 0.25 * Math.random(), 3);
    }
  }

  // Clear Path: a bow of light that runs out along the road ahead of you, one every WAVE.every s; with reduced motion a still one, that fades
  private wave(c: GroundCtx, v: PlayerView) {
    const F = this.fx, p = v.path, t = c.wave!, N = 6, day = c.day, L = p.paveL + 0.3, W = (p.paveR - p.paveL - 0.6) / N;
    for (let k = Math.max(0, Math.floor((t - 2.2) / WAVE.every)); k * WAVE.every <= t && k < 4; k++) {
      const u = t - k * WAVE.every, m = c.still ? 60 : 4 + WAVE.speed * u * (0.45 + 0.55 * Math.min(1, u)), a = (c.still ? Math.max(0, 1 - u / 0.8) : Math.min(1, u * 8) * clamp(1 - m / WAVE.far, 0, 1)) * (k ? 0.6 : 1); if (a < 0.02) continue;
      for (let e = 0; e < 2; e++) {                              // (its front, and an echo behind it)
        let x = 0, y = 0, z = 0; const s0 = v.s + m - e * (5 + m * 0.06), b = a * (e ? 0.45 : 1); if (s0 > p.len - 12) continue;
        for (let i = 0; i <= N; i++) {
          const q = (i / N) * 2 - 1; p.at(clamp(s0 - q * q * 9, 0, p.len), L + W * i, AT); const X = AT.x - ORIGIN.x, Y = AT.y + this.lift + 0.35, Z = AT.z - ORIGIN.z;
          if (i) { F.add(LINE, x - (X - x) * 0.14, y, z - (Z - z) * 0.14, (X - x) * 1.28, Y - y, (Z - z) * 1.28, 1.5, e ? 2 : 5, 0.5 * b, 2 * b, 2.5 * b, 0.55 * day * b); if (!e && m < 170) F.add(POOL, (x + X) / 2, y - 0.3, (z + Z) / 2, (X - x) * 1.5, 0, (Z - z) * 1.5, 9, 0, 0.1 * b, 0.55 * b, 0.75 * b, 0.1 * day * b); }
          x = X; y = Y; z = Z;
        }
      }
    }
  }

  // the cars it threw: smoke off their tyres while they slide (toss.ts), from the ones near enough to see it
  private spins(c: GroundCtx, dt: number, v: PlayerView) {
    if (dt <= 0) return; let n = 0;
    for (const o of c.traffic.cars) {
      const q = o.toss; if (!q || q.rest || o.v < 3 || q.t > q.T * 1.7 || n >= (c.low ? 3 : 6)) continue; const m = o.s - v.s; if (o.path !== v.path || m < -8 || m > 230) continue; n++;
      q.smoke -= dt; if (q.smoke > 0) continue; q.smoke = c.low ? 0.07 : 0.045;
      const k = c.traffic.classes[o.cls], sn = Math.sin(o.h), cs = Math.cos(o.h), h = o.h + q.yaw, vx = Math.sin(h) * o.v, vz = Math.cos(h) * o.v;
      for (let e = -1; e <= 1; e += 2) { const l = -k.len * 0.32, w = e * k.wid * 0.42, g = 0.62 + 0.2 * Math.random(); this.fx.emit(SMOKE, o.x + sn * l - cs * w, o.y + 0.35, o.z + cs * l + sn * w, vx * 0.35 + Math.random() - 0.5, 0.7 + Math.random(), vz * 0.35 + Math.random() - 0.5, 0.75 + 0.4 * Math.random(), 0.8, 3.8, g, g, g + 0.03, 0.5); }
    }
  }

  // Locked In: two bands of green light out of your tyres along the road, before them and behind, and green sparks off the edges of the tread
  private lockT = 0;
  private locked(c: GroundCtx, dt: number, x: number, y: number, z: number, fx: number, fz: number, wx: number, wz: number) {
    const F = this.fx, k = c.lock!, day = c.day, r = c.root, sp = clamp(c.vx / 30, 0.25, 1), w = c.still ? 1 : 0.88 + 0.12 * Math.sin(this.time * 9), a = k * w;
    for (let e = -1; e <= 1; e += 2) {
      const X = r.x + fz * e * 0.86, Z = r.z - fx * e * 0.86, Y = y + 0.05, l = 13 * sp, f = 9 * sp;
      F.add(LINE, X - fx * 1.2, Y, Z - fz * 1.2, -fx * l, 0, -fz * l, 0.34, 2, 0.35 * a, 2.1 * a, 0.75 * a, 0.45 * day * a, 0, -1);
      F.add(LINE, X + fx * 1.7, Y, Z + fz * 1.7, fx * f, 0, fz * f, 0.2, 1.6, 0.25 * a, 1.5 * a, 0.55 * a, 0.35 * day * a, 0, -1);
      F.add(POOL, X, Y, Z, fx * 5, 0, fz * 5, 2.6, 0, 0.08 * a, 0.75 * a, 0.28 * a, 0.12 * day * a, 0, -1);
    }
    if (c.still || dt <= 0 || c.floats) return;
    this.lockT -= dt; const gap = (c.low ? 0.03 : 0.018) / sp;
    while (this.lockT <= 0) {
      this.lockT += gap; const e = Math.random() < 0.5 ? -1 : 1, front = Math.random() < 0.4, l = front ? 1.4 : -1.4, out = e * (0.8 + 2.6 * Math.random()), keep = front ? 0.9 + 0.12 * Math.random() : 0.55 + 0.3 * Math.random();
      F.emit(SPARK, x + fx * l + fz * e * 0.98, y + 0.08, z + fz * l - fx * e * 0.98, wx * keep + fz * out, 0.8 + 2.6 * Math.random(), wz * keep - fx * out, 0.22 + 0.25 * Math.random(), 0.05, 0.03, 0.6, 2.4, 1, 0.5);
    }
  }

  // the tyres are gone: a burst at the strip, then rims on the road: sparks off all four, their light under the car, a lean
  private tyres(X: Chase, c: GroundCtx, dt: number, x: number, y: number, z: number, fx: number, fz: number, wx: number, wz: number) {
    const T = X.tyres, F = this.fx, flat = T.flat;
    if (flat > 0 && this.wasFlat <= 0 && dt > 0 && !c.floats) {
      for (let i = 0; i < (c.low ? 12 : 26); i++) this.rim(i % 4, x, y, z, fx, fz, wx, wz, 1.5);
      for (let i = 0; i < 6; i++) { const e = i % 2 ? 1 : -1, l = i < 4 ? 1.5 : -1.4; this.puff(x + fx * l + fz * e, y + 0.3, z + fz * l - fx * e, wx * 0.75, wz * 0.75, 0.5, 2.2, 0.9, 0.5, 0.5); }
    }
    this.wasFlat = flat;
    if (flat > 0) {
      const sp = clamp(c.vx / 25, 0, 1), k = Math.min(1, flat * 1.5) * sp;
      if (!c.floats) { this.sparkT -= dt; const gap = c.low ? 0.013 : 0.009;
      while (this.sparkT <= 0 && dt > 0 && sp > 0.15) { this.sparkT += gap / sp; this.rim(Math.floor(Math.random() * 4), x, y, z, fx, fz, wx, wz, 1); }
      for (let e = -1; e <= 1; e += 2) F.add(POOL, c.root.x + fz * e * 1.05, y + 0.06, c.root.z - fx * e * 1.05, fx * 5.4, 0, fz * 5.4, 2, 0, 1.3 * k, 0.55 * k, 0.12 * k); }
      this.leanT += dt; const S = CHASE.spikes;
      this.lean = c.still ? 0 : LOOK.roll * k * Math.sin(2 * Math.PI * S.wobbleHz * this.leanT);
    } else { this.leanT = 0; this.lean *= Math.exp(-dt * 10); if (Math.abs(this.lean) < 1e-5) this.lean = 0; }
  }
  // one spark off a rim (0, 1 the front pair): the front ones are thrown out and up past the bonnet, where the seat sees them
  private rim(w: number, x: number, y: number, z: number, fx: number, fz: number, wx: number, wz: number, hard: number) {
    const e = w % 2 ? 1 : -1, front = w < 2, l = front ? 1.45 : -1.4, r = Math.random(), out = e * (1 + 3.4 * r) * hard, keep = front ? 0.86 + 0.2 * Math.random() : 0.45 + 0.4 * Math.random();
    this.fx.emit(SPARK, x + fx * l + fz * e * 0.98, y + 0.08, z + fz * l - fx * e * 0.98, wx * keep + fz * out, (1.2 + 4.2 * Math.random()) * hard, wz * keep - fx * out,
      0.3 + 0.35 * Math.random(), 0.06, 0.03, 2.6, 1.5, 0.5, 0.6);
  }

  // the nitro: the burst as you take it, then the flames, their light on the road, the air rushing by, the view opening
  private nitro(X: Chase, half: number, c: GroundCtx, dt: number, x: number, y: number, z: number, fx: number, fz: number, wx: number, wz: number) {
    const B = X.burn, F = this.fx, on = B.left > 0 && X.tyres.flat <= 0;
    if (B.taken !== this.wasTaken) {
      if (B.taken > this.wasTaken && dt > 0) for (let i = 0; i < (c.low ? 10 : 22); i++) {
        const a = Math.random() * 6.283, up = 1.5 + Math.random() * 5, e = Math.cos(a) < 0 ? -1 : 1, out = e * (3 + Math.random() * 6), lead = 5 + Math.random() * 15;
        F.emit(SPARK, x + fx * 2.4 + fz * e * 1.1, y + 0.7 + Math.random() * 0.6, z + fz * 2.4 - fx * e * 1.1, wx + fx * lead + fz * out, up, wz + fz * lead - fx * out, 0.35 + Math.random() * 0.3, 0.05, 0.02, 0.5, 1.4, 2.6, 0.4);
      }
      this.wasTaken = B.taken;
    }
    const link = clamp(B.link || 1, 1, 3), want = on && !c.still ? (c.seat ? LOOK.seat : LOOK.fov)[link] * Math.min(1, B.left * 2.5) : 0;
    this.open += (want - this.open) * (1 - Math.exp(-dt * (want > this.open ? 9 : 4))); if (!want && this.open < 0.01) this.open = 0;
    if (!on) return;
    const k = Math.min(1, B.left * 4), hot = 0.85 + 0.2 * link, len = (2.5 + 0.7 * link) * k, day = c.day;
    const lick = c.still ? 0 : 0.1 * (Math.sin(this.time * 31) * 0.6 + Math.sin(this.time * 47) * 0.4);          // (its length licks a little; its light is steady)
    for (let e = -1; e <= 1; e += 2) {
      const nx = c.root.x - fx * half + fz * e * 0.24, ny = y + 0.42, nz = c.root.z - fz * half - fx * e * 0.24, l = len * (1 + lick * e), sd = e > 0 ? 0.3 : 0.7;
      F.add(JET, nx, ny, nz, -fx * l, -0.04 * l, -fz * l, 0.62, 5, 0.12 * hot, 0.5 * hot, 2.3 * hot, 0.6 * day, 0, sd);                  // the blue flame
      F.add(JET, nx, ny, nz, -fx * l * 0.55, -0.02 * l, -fz * l * 0.55, 0.3, 3, 1.5 * hot, 1.9 * hot, 2.4 * hot, 0.7 * day, 0, 1 - sd);     // the white heart of it
      F.add(GLOW, nx - fx * 0.1, ny, nz - fz * 0.1, 0, 0, 0, 0.62 + 0.08 * link, 0, 0.5 * hot, 1.0 * hot, 2.2 * hot, 0, 0, NOZZLE_M);
    }
    // its light on the road: short, soft, under the tail only
    F.add(POOL, c.root.x - fx * (half + 0.7), y + 0.05, c.root.z - fz * (half + 0.7), fx * 4.6, 0, fz * 4.6, 2.7, 0, 0.05 * k, (0.34 - 0.12 * day) * k, (1.05 - 0.4 * day) * k, 0.12 * day, 0, NOZZLE_M);
    if (c.seat) this.cabin(c, fx, fz, k, hot, day);
    // streaks of it left on the road, gone under you in a blink
    if (!c.still && dt > 0) {
      this.streakT -= dt;
      while (this.streakT <= 0) {
        this.streakT += c.low ? 0.034 : 0.022; const e = Math.random() * 2 - 1, off = Math.sign(e) * (0.35 + 0.75 * Math.abs(e)), b = half + 1.2 + Math.random() * 2;
        F.emit(LINE, x - fx * b + fz * off, y + 0.04, z - fz * b - fx * off, wx * 0.45, 0, wz * 0.45, 0.14 + Math.random() * 0.1, 0.05, 0.02, 0.25 * hot, 0.75 * hot, 2 * hot, 0, 1.6 + Math.random() * 2.2);
      }
    }
    // the rush: thin lines of air well to either side and over the car, none in the lane you look down
    if (!c.still && dt > 0) {
      this.rushT -= dt;
      while (this.rushT <= 0) {
        this.rushT += (c.low ? (c.seat ? 0.03 : 0.05) : (c.seat ? 0.018 : 0.026)) / (0.7 + 0.3 * link);
        const e = Math.random() < 0.5 ? -1 : 1, off = e * (4.4 + Math.random() * (c.seat ? 4.6 : 6.5)), up = 0.7 + Math.random() * 4.4, ahead = (c.seat ? 17 : 26) + Math.random() * 26, a = 0.26 + 0.12 * link + 0.2 * day;
        // (from the seat, by day too: broader, longer, and white enough to stand on a bright road)
        if (c.seat) F.emit(LINE, x + fx * ahead + fz * off, y + up, z + fz * ahead - fx * off, -fx * 14, 0, -fz * 14, 0.62, 0.07, 0.1, 0.7 * a + 0.35 * day, 1.1 * a + 0.4 * day, 1.6 * a + 0.5 * day, 0.6 * day, 8 + Math.random() * 9);
        else F.emit(LINE, x + fx * ahead + fz * off, y + up, z + fz * ahead - fx * off, -fx * 14, 0, -fz * 14, 0.62, 0.035, 0.05, 0.4 * a, 0.8 * a, 1.3 * a, 0, 5 + Math.random() * 7);
      }
    }
  }

  // from the seat you never see the flames: their light comes up over the hood and along the dash's edge instead
  private cabin(c: GroundCtx, fx: number, fz: number, k: number, hot: number, day: number) {
    const F = this.fx, e = c.eye, a = k * hot * (0.55 + 0.35 * day), X = (f: number, r: number) => e.x + fx * f - fz * r, Z = (f: number, r: number) => e.z + fz * f + fx * r;
    // (across: -fz, fx is your right; the band lies over the hood, its bright line where the glass meets the dash)
    const band = (f: number, up: number, w: number, h: number, g: number) => F.add(GLOW, X(f, 0.2 - w / 2), e.y + up, Z(f, 0.2 - w / 2), -fz * w, 0, fx * w, h, 0, 0.3 * g, 0.75 * g, 1.7 * g, 0.35 * day * g, 0, -1);
    band(1.5, -0.37, 4.2, 0.6, a); band(0.6, -0.178, 1.5, 0.12, 0.7 * a);
  }

  /** units with their lights drawn now */
  get lit() { return this.nBar + this.nSeen; }
  /** (tests) what this frame drew: calls, triangles, sprites, particles, units */
  get stats() {
    let calls = this.fx.mesh.visible ? 1 : 0, t = this.fx.n * 2;
    this.all.forEach((m, i) => { if (m.visible) { calls++; t += (m === this.swat.mesh ? this.swat.tris : this.tris[i]) * m.count; } });
    return { calls, tris: t, sprites: this.fx.n, dropped: this.fx.dropped, sparks: this.fx.sparks, smokes: this.fx.smokes, bars: this.nBar, seen: this.nSeen, suvs: this.nSuv, trucks: this.nTruck, strips: this.strip.visible ? this.strip.count : 0, cans: this.can.visible ? this.can.count : 0, walls: this.swat.mesh.visible ? this.swat.mesh.count : 0, priming: this.prime };
  }
}
