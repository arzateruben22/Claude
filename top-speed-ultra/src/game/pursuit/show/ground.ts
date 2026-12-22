// The ground show of the hotter Pursuit (owner, 2026-12-22: "NEW NEON HUD AND HOTTER PURSUIT MODE!!"; the brief's sections
// 2 to 4): what each heat's police wear, spike strips with burning flares you can read in time, the sparks and the
// wobble of lost tyres, the nitro canister, its pickup and its burn, and the smoke of a wreck. Looks only: it reads the
// rules (Chase, Traffic) and never changes them.
//
// Draw calls: the light bars 1 (Traffic drew them with 4 before), the SUVs' gear 1, the armoured truck's 1, the strips 1,
// the canisters 1, all fire, light and smoke 1; each only while there is something of it on the road. Everything is made
// once with the game and drawn once, folded to nothing, in a run's first frames, so no shader is built in the middle of
// a run. Red and blue change three times a second at most, softly; with reduced motion they are steady, nothing stretches
// and nothing rushes by. The numbers of the look are here; the rules' numbers are in ../table.ts.

import * as THREE from 'three';
import { LANE_W, ORIGIN, type Path } from '../../world/Path';
import type { PlayerView, Traffic, TrafficCar } from '../../traffic/Traffic';
import { clamp } from '../../util';
import { CHASE } from '../table';
import type { Chase } from '../Chase';
import { barGeometry, canGeometry, stripGeometry, suvGeometry, triangles, truckGeometry } from './groundModels';
import { FIRE, GLOW, GroundFx, JET, LINE, PLUME, POOL, SMOKE, SPARK } from './groundFx';

const UNITS = 12, STRIPS = 24, CANS = 5;
const SIREN_HZ = 1.5;                      // red to blue and back this often: three changes a second
const FLARE_GAP = 9;                       // m between the flares that lead up to a strip
const POP = 0.35;                          // s: a taken canister bursts (Cans.ts lets it go after as long)
export const LOOK = {
  fov: [0, 7, 8.5, 10] as const,           // degrees the view opens while a nitro burns, by its place in a chain
  roll: 0.011,                             // rad the view leans with the wobble of lost tyres
};
export interface GroundCtx {
  dt: number; time: number; day: number; retro: boolean; low: boolean; still: boolean;      // still: reduced motion
  height: number;                          // the picture's height (CSS px)
  root: THREE.Vector3; psi: number; vx: number; vy: number; traffic: Traffic; eye: THREE.Vector3;
}

const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), OFF = new THREE.Matrix4();
const AT = { x: 0, y: 0, z: 0, h: 0 };
const NONE = new THREE.Matrix4().makeScale(0, 0, 0);

export class GroundShow {
  readonly group = new THREE.Group();
  readonly fx: GroundFx;
  private readonly bar: THREE.InstancedMesh; private readonly suv: THREE.InstancedMesh; private readonly truck: THREE.InstancedMesh;
  private readonly strip: THREE.InstancedMesh; private readonly can: THREE.InstancedMesh; private readonly all: THREE.InstancedMesh[];
  private readonly flash: THREE.InstancedBufferAttribute;
  private readonly tris: number[];
  private nBar = 0; private nSuv = 0; private nTruck = 0;
  private readonly units: (TrafficCar | null)[] = Array.from({ length: UNITS }, () => null);
  private readonly barAt = new Float32Array(UNITS * 3);    // where each unit's light bar is, in the scene
  private prime = 4;                                       // frames left in which every program is drawn once
  private time = 0; private still = false;
  private smokeT = 0; private sparkT = 0; private rushT = 0; private brakeT = 0;
  private wasFlat = 0; private wasTaken = 0; private open = 0; private lean = 0; private leanT = 0;
  private lift = 0;

  constructor() {
    const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.35, ...o });
    const gear = std({}), steel = std({ roughness: 0.4, metalness: 0.45, emissive: 0x2a1008 }), blue = std({ roughness: 0.24, metalness: 0.3, emissive: 0x0634b8, emissiveIntensity: 0.55 });
    const inst = (g: THREE.BufferGeometry, m: THREE.Material, n: number, name: string) => {
      const x = new THREE.InstancedMesh(g, m, n); x.count = 0; x.visible = false; x.frustumCulled = false; x.name = name; x.castShadow = false; x.receiveShadow = false;
      x.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(x); return x;
    };
    // the bar's own light: each half as bright as its beat says (aFlash: red, blue)
    const lamp = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    lamp.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aHalf;\nattribute vec2 aFlash;')
        .replace('#include <color_vertex>', '#include <color_vertex>\n\tif ( aHalf > 0.5 ) { float f = aHalf < 1.5 ? aFlash.x : aFlash.y; vColor.rgb = vColor.rgb * mix( 0.16, 1.5, f ) + vec3( 0.1 ) * f; }');
    };
    lamp.customProgramCacheKey = () => 'ground-bar';
    const bg = barGeometry(); this.flash = new THREE.InstancedBufferAttribute(new Float32Array(UNITS * 2), 2).setUsage(THREE.DynamicDrawUsage); bg.setAttribute('aFlash', this.flash);
    this.bar = inst(bg, lamp, UNITS, 'ground-bars'); this.bar.userData.retroSkip = true;
    this.suv = inst(suvGeometry(), gear, UNITS, 'ground-suv'); this.truck = inst(truckGeometry(), gear, 4, 'ground-truck');
    this.strip = inst(stripGeometry(CHASE.spikes.deep), steel, STRIPS, 'ground-strip'); this.can = inst(canGeometry(), blue, CANS, 'ground-nitro');
    this.all = [this.bar, this.suv, this.truck, this.strip, this.can];
    this.tris = this.all.map((m) => triangles(m.geometry));
    this.fx = new GroundFx(320, 120); this.group.add(this.fx.mesh);
    this.group.name = 'ground-show';
  }

  /** a run begins: nothing left over, every program drawn once in its first frames */
  reset() {
    this.fx.clear(); this.prime = 4; this.smokeT = this.sparkT = this.rushT = this.brakeT = 0; this.wasFlat = this.wasTaken = 0; this.open = this.lean = this.leanT = 0;
  }

  // -------------------------------------------------------------------------------- the units (Traffic.render calls these)
  /** a traffic render begins */
  begin() { this.nBar = this.nSuv = this.nTruck = 0; }
  /** one unit, at its place in the scene; `roof`: where its light bar's foot stands (m); `steady`: both halves lit (the intro's still) */
  unit(c: TrafficCar, at: THREE.Matrix4, roof: number, barZ: number, steady: boolean) {
    const i = this.nBar; if (i >= UNITS) return;
    this.nBar++; this.units[i] = c;
    this.bar.setMatrixAt(i, M.multiplyMatrices(at, OFF.makeTranslation(0, roof, barZ)));
    this.barAt[i * 3] = M.elements[12]; this.barAt[i * 3 + 1] = M.elements[13] + 0.13; this.barAt[i * 3 + 2] = M.elements[14];
    const f = steady || this.still ? 0.75 : this.beat(c.id), g = steady || this.still ? 0.75 : 1 - f;
    this.flash.setXY(i, f, g);
    if (c.cls === 1) this.suv.setMatrixAt(this.nSuv++, at);
    else if (c.cls === 5 && this.nTruck < 4) this.truck.setMatrixAt(this.nTruck++, at);
  }
  // red's share now, 0..1, eased over a tenth of a second: half the units are on the other beat, so the whole is steadier
  private beat(id: number) { const s = clamp(Math.sin(2 * Math.PI * SIREN_HZ * this.time) * 2.2, -1, 1); return 0.5 + (id % 2 ? 0.5 : -0.5) * s; }

  // -------------------------------------------------------------------------------- what the view does (Game.updateCamera)
  /** degrees the field of view opens */
  get fov() { return this.open; }
  /** rad the view leans */
  get roll() { return this.lean; }

  private put(m: THREE.InstancedMesh, i: number, p: Path, s: number, d: number, up: number, w: number) {
    p.at(s, d, AT); P.set(AT.x - ORIGIN.x, AT.y + this.lift + up, AT.z - ORIGIN.z); E.set(0, AT.h + Math.PI, 0); Q.setFromEuler(E); S.set(w, 1, 1);
    m.setMatrixAt(i, M.compose(P, Q, S));
  }

  // one closed lane (or shoulder) of a strip: the mat, its burning edge, the flares that lead up to it
  private row(p: Path, s: number, a: number, b: number, i: number, away: number, day: number, seed: number) {
    const w = b - a - 0.12; if (w < 0.3 || i >= STRIPS) return i;
    const mid = (a + b) / 2, F = this.fx;
    this.put(this.strip, i, p, s, mid, 0.01, w);
    const x = P.x, y = P.y, z = P.z, cs = Math.cos(AT.h), sn = Math.sin(AT.h);       // (across the road: cs, -sn)
    F.add(LINE, x + cs * w * 0.5, y + 0.2, z - sn * w * 0.5, -cs * w, 0, sn * w, 0.34, 3, 2.3, 0.22, 0.06, 0.35 + 0.4 * day);
    // the glint that runs along the teeth, once every two seconds
    const g = this.still ? 0.5 : (this.time * 0.5 + seed * 0.37) % 1, gx = (g - 0.5) * w;
    F.add(GLOW, x + cs * gx, y + 0.24, z - sn * gx, 0, 0, 0, 0.55, 3, 1.1, 1.1, 1.05, 0);
    for (let k = 1; k <= CHASE.spikes.flares; k++) {
      const near = away - 4 - k * FLARE_GAP; if (near < -12) continue;
      p.at(Math.max(1, s - 4 - k * FLARE_GAP), mid, AT);
      const fx = AT.x - ORIGIN.x, fy = AT.y + this.lift + 0.05, fz = AT.z - ORIGIN.z, sd = (seed * 0.31 + k * 0.23) % 1;
      if (near < 170) F.add(POOL, fx, fy, fz, 0, 0, 3.6, 3.6, 0, 1.15 - 0.75 * day, 0.13, 0.05);
      F.add(FIRE, fx, fy, fz, 0.1 * (sd - 0.5), 0.62, 0.06, 0.4, 3.4, 2.6, 0.34, 0.1, 0.5 + 0.4 * day, 0, sd);
      F.add(GLOW, fx, fy + 0.16, fz, 0, 0, 0, 0.95, 6.5, 1.6, 0.1, 0.04, 0.15 + 0.7 * day);
      if (near < 95 && k % 2) F.add(PLUME, fx, fy + 0.35, fz, 0.5, 2.7, 0.3, 1.5, 0, 0.5, 0.05, 0.02, 0.36, 0, sd);
    }
    return i + 1;
  }

  /** once a frame, after the traffic is drawn. `show`: a Pursuit on screen */
  frame(X: Chase, v: PlayerView, show: boolean, c: GroundCtx) {
    const F = this.fx, day = c.day, night = 1 - day, dt = Math.min(c.dt, 0.05);
    this.time = c.time; this.still = c.still;
    F.u.uTime.value = c.still ? c.time * 0.2 : c.time % 600; F.u.uH.value = Math.max(200, c.height); F.u.uSky.value = 0.26 + 0.64 * day; F.u.uBands.value = c.retro ? 1 : 0;
    F.begin();
    let nStrip = 0, nCan = 0;
    if (show) {
      const fx = Math.sin(c.psi), fz = Math.cos(c.psi), wx = fx * c.vx + fz * c.vy, wz = fz * c.vx - fx * c.vy;    // forward; the car's speed in the world
      const X0 = c.root.x + ORIGIN.x, Y0 = c.root.y, Z0 = c.root.z + ORIGIN.z;
      this.lift = v.y - v.altitude - v.path.at(v.s, v.d, AT).y;
      this.wrecks(c, dt, v);
      this.tyres(X, c, dt, X0, Y0, Z0, fx, fz, wx, wz);
      this.nitro(X, v.len / 2, c, dt, X0, Y0, Z0, fx, fz, wx, wz);
      F.particles(dt, wx, wz, Y0);
      // the strips and their flares
      for (const k of X.strips.list) {
        if (!k.live || !k.path) continue; const p = k.path, away = k.s - v.s; let n = 0;
        if (k.left) nStrip = this.row(p, k.s, p.paveL, p.edgeL, nStrip, away, day, k.id * 7);
        for (let i = 0; i < p.lanes; i++) if (k.mask & (1 << i)) { nStrip = this.row(p, k.s, p.edgeL + i * LANE_W, p.edgeL + (i + 1) * LANE_W, nStrip, away, day, k.id * 7 + ++n); }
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
        const up = Math.min(1, (X.t - o.born) * 2.5), bob = c.still ? 0 : 0.08 * Math.sin(this.time * 2.1 + o.id);
        P.set(x, y + 1.12 + bob, z); E.set(0.2, c.still ? 0.6 : this.time * 1.9 + o.id, 0.16); Q.setFromEuler(E); S.setScalar(up); this.can.setMatrixAt(nCan++, M.compose(P, Q, S));
        F.add(POOL, x, y + 0.05, z, 0, 0, 3.4, 3.4, 0, 0.05 * up, (0.5 - 0.2 * day) * up, (1.3 - 0.5 * day) * up);
        F.add(LINE, x, y + 0.2, z, 0, 7.5 * up, 0, 0.62, 2.2, 0.06, 0.55, 1.5, 0.25 * day);
        F.add(GLOW, x, y + 1.12 + bob, z, 0, 0, 0, 3.1 * up, 11, 0.03, 0.4, 1.4, 0.45 * day);
      }
      this.lights(c, night, v);
    } else { this.open = this.lean = 0; }
    F.end();
    // what is on the road is drawn; in a run's first frames everything is, folded to nothing, so its program is ready
    const priming = show && this.prime > 0; if (priming) this.prime--;
    if (priming && !F.n) { F.add(GLOW, 0, -900, 0, 0, 0, 0, 0, 0, 0, 0, 0); F.end(); }
    this.set(this.bar, this.nBar, priming); this.set(this.suv, this.nSuv, priming); this.set(this.truck, this.nTruck, priming); this.set(this.strip, nStrip, priming); this.set(this.can, nCan, priming);
    if (this.nBar) this.flash.needsUpdate = true;
  }
  private set(m: THREE.InstancedMesh, n: number, priming: boolean) {
    if (!n && priming) { m.setMatrixAt(0, NONE); n = 1; }
    m.count = n; m.visible = n > 0; if (n) m.instanceMatrix.needsUpdate = true;
  }

  // the glow of the light bars, their wash on the road, and the truck's brake lamps
  private lights(c: GroundCtx, night: number, v: PlayerView) {
    const F = this.fx, B = this.barAt; let wash = 0, red = 0;
    for (let i = 0; i < this.nBar; i++) {
      const o = this.units[i]!, x = B[i * 3], y = B[i * 3 + 1], z = B[i * 3 + 2], cs = Math.cos(o.h), sn = Math.sin(o.h);
      const f = this.still ? 0.75 : this.beat(o.id), g = this.still ? 0.75 : 1 - f, s = 0.75 + 0.35 * night, far = Math.hypot(o.x - v.x, o.z - v.z);
      // (red on its left, blue on its right: `cs, -sn` is across the road)
      F.add(GLOW, x + cs * 0.36, y, z - sn * 0.36, 0, 0, 0, 1.5, 6, 2 * s * f, 0.07 * f, 0.05 * f, 0.4 * c.day * f);
      F.add(GLOW, x - cs * 0.36, y, z + sn * 0.36, 0, 0, 0, 1.5, 6, 0.06 * g, 0.3 * g, 2.1 * s * g, 0.4 * c.day * g);
      if (night > 0.2 && far < 140) {
        const roof = o.cls === 5 ? 3.5 : o.cls === 1 ? 1.75 : 1.5, k = 0.5 * night;
        F.add(POOL, x + cs * 2.2, y - roof, z - sn * 2.2, sn * 8, 0, cs * 8, 5.5, 0, k * f, 0.02 * f, 0.015 * f);
        F.add(POOL, x - cs * 2.2, y - roof, z + sn * 2.2, sn * 8, 0, cs * 8, 5.5, 0, 0.015 * g, 0.09 * g, k * 1.1 * g);
      }
      if (o.cls === 5 && o.acc < -1.2 && far < 220) {           // the armoured truck brakes: two broad red lamps, and its tyres smoke
        const bx = -sn * 4.14, bz = -cs * 4.14, gy = y - 3.5;
        for (let e = -1; e <= 1; e += 2) F.add(GLOW, x + bx + cs * e * 0.86, gy + 1.28, z + bz - sn * e * 0.86, 0, 0, 0, 1.25, 7, 2.6, 0.1, 0.05, 0.5);
        this.brakeT -= c.dt; if (this.brakeT <= 0 && far < 110) { this.brakeT = 0.07; for (let e = -1; e <= 1; e += 2) this.puff(x + ORIGIN.x - sn * 2.3 + cs * e, gy + 0.25, z + ORIGIN.z - cs * 2.3 - sn * e, sn * o.v * 0.5, cs * o.v * 0.5, 0.7, 2.6, 1.1, 0.4); }
      }
      if (o.s < v.s + 6 && far < 45) { const k = 1 - far / 45; if (k > wash) { wash = k; red = f; } }
    }
    // one right behind you: its red and blue on the road beside your own car
    if (wash > 0) {
      const k = wash * (0.1 + 0.34 * night), sn = Math.sin(c.psi), cs = Math.cos(c.psi), x = c.root.x, y = c.root.y + 0.05, z = c.root.z;
      F.add(POOL, x + cs * 3.1, y, z - sn * 3.1, sn * 11, 0, cs * 11, 4.6, 0, k * red, 0.02 * k * red, 0.02 * k * red);
      F.add(POOL, x - cs * 3.1, y, z + sn * 3.1, sn * 11, 0, cs * 11, 4.6, 0, 0.02 * k * (1 - red), 0.12 * k * (1 - red), k * 1.1 * (1 - red));
    }
  }

  private puff(x: number, y: number, z: number, vx: number, vz: number, w0: number, w1: number, life: number, over: number, shade = 0.78) {
    const a = Math.random() * 6.283, j = 0.5 + Math.random();
    this.fx.emit(SMOKE, x, y, z, vx + Math.cos(a) * j, 0.7 + Math.random() * 0.8, vz + Math.sin(a) * j, life * (0.8 + Math.random() * 0.4), w0, w1, shade, shade, shade * 1.02, over);
  }

  // a car that has been hit stands smoking from its bonnet till it drives on (the three nearest)
  private wrecks(c: GroundCtx, dt: number, v: PlayerView) {
    this.smokeT -= dt; if (this.smokeT > 0 || dt <= 0) return;
    this.smokeT = c.low ? 0.2 : 0.12; let n = 0;
    for (const o of c.traffic.cars) {
      if (o.stopT <= 0 || n >= 3 || Math.abs(o.x - v.x) > 130 || Math.abs(o.z - v.z) > 130) continue;
      n++; const L = c.traffic.classes[o.cls].len * 0.36, sn = Math.sin(o.h), cs = Math.cos(o.h);
      this.puff(o.x + sn * L, o.y + 1, o.z + cs * L, sn * o.v * 0.4 + 0.6, cs * o.v * 0.4, 0.6, 3.1, 1.9, 0.72, (0.2 + 0.2 * Math.random()) * (1.6 - 0.6 * c.day));
    }
  }

  // the tyres are gone: a burst at the strip, then rims on the road: sparks off all four, their light under the car, a lean
  private tyres(X: Chase, c: GroundCtx, dt: number, x: number, y: number, z: number, fx: number, fz: number, wx: number, wz: number) {
    const T = X.tyres, F = this.fx, flat = T.flat;
    if (flat > 0 && this.wasFlat <= 0 && dt > 0) {
      for (let i = 0; i < (c.low ? 12 : 26); i++) this.rim(i % 4, x, y, z, fx, fz, wx, wz, 1.5);
      for (let i = 0; i < 6; i++) { const e = i % 2 ? 1 : -1, l = i < 4 ? 1.5 : -1.4; this.puff(x + fx * l + fz * e, y + 0.3, z + fz * l - fx * e, wx * 0.75, wz * 0.75, 0.5, 2.2, 0.9, 0.5, 0.5); }
    }
    this.wasFlat = flat;
    if (flat > 0) {
      const sp = clamp(c.vx / 25, 0, 1), k = Math.min(1, flat * 1.5) * sp;
      this.sparkT -= dt; const gap = c.low ? 0.03 : 0.014;
      while (this.sparkT <= 0 && dt > 0 && sp > 0.15) { this.sparkT += gap / sp; this.rim(Math.floor(Math.random() * 4), x, y, z, fx, fz, wx, wz, 1); }
      for (let e = -1; e <= 1; e += 2) F.add(POOL, c.root.x + fz * e * 1.05, y + 0.06, c.root.z - fx * e * 1.05, fx * 5.4, 0, fz * 5.4, 2, 0, 1.3 * k, 0.55 * k, 0.12 * k);
      this.leanT += dt; const S = CHASE.spikes;
      this.lean = c.still ? 0 : LOOK.roll * k * Math.sin(2 * Math.PI * S.wobbleHz * this.leanT);
    } else { this.leanT = 0; this.lean *= Math.exp(-dt * 10); if (Math.abs(this.lean) < 1e-5) this.lean = 0; }
  }
  // one spark off a rim (0, 1 the front pair): the front ones are thrown out and up past the bonnet, where the seat sees them
  private rim(w: number, x: number, y: number, z: number, fx: number, fz: number, wx: number, wz: number, hard: number) {
    const e = w % 2 ? 1 : -1, front = w < 2, l = front ? 1.45 : -1.4, r = Math.random(), out = e * (1 + 3.4 * r) * hard, keep = front ? 0.86 + 0.2 * Math.random() : 0.45 + 0.4 * Math.random();
    this.fx.emit(SPARK, x + fx * l + fz * e * 0.98, y + 0.08, z + fz * l - fx * e * 0.98, wx * keep + fz * out, (1.2 + 4.2 * Math.random()) * hard, wz * keep - fx * out,
      0.3 + 0.4 * Math.random(), 0.035, 0.02, 2.2, 1.25, 0.42, 0.5);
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
    const link = clamp(B.link || 1, 1, 3), want = on && !c.still ? LOOK.fov[link] * Math.min(1, B.left * 2.5) : 0;
    this.open += (want - this.open) * (1 - Math.exp(-dt * (want > this.open ? 9 : 4))); if (!want && this.open < 0.01) this.open = 0;
    if (!on) return;
    const k = Math.min(1, B.left * 4), hot = 0.8 + 0.25 * link, len = (1.5 + 0.55 * link) * k, day = c.day;
    const lick = c.still ? 0 : 0.12 * (Math.sin(this.time * 31) * 0.6 + Math.sin(this.time * 47) * 0.4);          // (its length licks a little; its light is steady)
    for (let e = -1; e <= 1; e += 2) {
      const nx = c.root.x - fx * half + fz * e * 0.3, ny = y + 0.42, nz = c.root.z - fz * half - fx * e * 0.3, l = len * (1 + lick * e);
      F.add(JET, nx, ny, nz, -fx * l, 0.05, -fz * l, 0.5, 5, 0.25 * hot, 0.75 * hot, 2.3 * hot, 0.75 * day, 0, e > 0 ? 0.3 : 0.7);
      F.add(GLOW, nx - fx * 0.12, ny, nz - fz * 0.12, 0, 0, 0, 0.95 + 0.1 * link, 0, 0.3 * hot, 0.8 * hot, 2.2 * hot, 0.25 * day);
    }
    F.add(POOL, c.root.x - fx * (half + 1.6), y + 0.05, c.root.z - fz * (half + 1.6), fx * 7, 0, fz * 7, 4.4, 0, 0.1 * k, (0.65 - 0.4 * day) * k, (1.7 - 1.1 * day) * k);
    // the light it throws past the bonnet: two thin pools beside the car, never on the lane ahead
    for (let e = -1; e <= 1; e += 2) F.add(POOL, c.root.x + fz * e * 1.9 + fx * 1.5, y + 0.05, c.root.z - fx * e * 1.9 + fz * 1.5, fx * 6, 0, fz * 6, 1.8, 0, 0.03 * k, (0.35 - 0.2 * day) * k, (0.95 - 0.6 * day) * k);
    // the rush: thin lines of air well to either side and over the car, none in the lane you look down
    if (!c.still && dt > 0) {
      this.rushT -= dt;
      while (this.rushT <= 0) {
        this.rushT += c.low ? 0.05 : 0.026 / (0.7 + 0.3 * link);
        const e = Math.random() < 0.5 ? -1 : 1, off = e * (4.4 + Math.random() * 6.5), up = 0.7 + Math.random() * 4.4, ahead = 26 + Math.random() * 26, a = 0.26 + 0.12 * link + 0.2 * day;
        F.emit(LINE, x + fx * ahead + fz * off, y + up, z + fz * ahead - fx * off, -fx * 14, 0, -fz * 14, 0.62, 0.035, 0.05, 0.4 * a, 0.8 * a, 1.3 * a, 0, 5 + Math.random() * 7);
      }
    }
  }

  /** units with their lights drawn now */
  get lit() { return this.nBar; }
  /** (tests) what this frame drew: calls, triangles, sprites, particles, units */
  get stats() {
    let calls = this.fx.mesh.visible ? 1 : 0, t = this.fx.n * 2;
    this.all.forEach((m, i) => { if (m.visible) { calls++; t += this.tris[i] * m.count; } });
    return { calls, tris: t, sprites: this.fx.n, dropped: this.fx.dropped, sparks: this.fx.sparks, smokes: this.fx.smokes, bars: this.nBar, suvs: this.nSuv, trucks: this.nTruck, strips: this.strip.visible ? this.strip.count : 0, cans: this.can.visible ? this.can.count : 0, priming: this.prime };
  }
}
