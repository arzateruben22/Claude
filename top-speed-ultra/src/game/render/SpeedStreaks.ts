// Wind and road streaks (owner, 2026-12-21: "I feel like physics need to be faster when accelerating and make a higher
// speed limit"; owner-refs/briefs/speed-2026-12-21.md: "wind and road streaks build with speed ... gentle, off or
// reduced with reduced motion, never over the steering or the readouts"). The cars now run to 240, 286 and 402 mph, and
// past 200 the picture had nothing left to show it with: the field of view is at its stop there (Game.updateCamera).
//
// A small pool of hairlines round the camera, in the frame of the car's travel. Each one stands still in the air (two in
// three) or lies on the road (one in three) and the car drives past it, so the length it draws is the speed itself:
// FROM m/s shows the first one, FULL all of them; a hard pull brings a few on sooner. They keep to the sides (NEAR m and
// more from the eye's own line, so never in the lane ahead, where the traffic is read), fade in from the distance and out
// as they pass, and are lines in the scene: the cabin, the wheel and the dials stand in front of them, and the HUD is
// drawn over the picture. One draw call, no texture, nothing allocated after the constructor.
import * as THREE from 'three';
import { rng, smoothstep } from '../util';

const N = 60;                             // the pool (every third one lies on the road)
const AHEAD = 120, BEHIND = 14;           // the box along the travel, metres from the eye
const NEAR = 2.4, FAR = 11;               // metres to either side of the eye's line
export const STREAKS_FROM = 40, STREAKS_FULL = 160;   // m/s: 90 mph, the first streak; 358 mph, all of them
const EXPOSURE = 0.03;                    // a streak's length: this many seconds of the travel (2.7 m at 200 mph, 5.4 m at 400)
const DAY = 0.2, NIGHT = 0.06;            // the most a streak's head adds to the picture (linear), by day and at night
export const STREAK_LAYER = 7;            // only the driver's camera draws them (never the reflection probe, a mirror or a corner view)

export class SpeedStreaks {
  readonly lines: THREE.LineSegments;
  shown = 0;                              // how many were drawn last frame (the suite reads it)
  private a = new Float32Array(N); private h = new Float32Array(N); private z = new Float32Array(N); private k = new Float32Array(N);
  private pos: THREE.BufferAttribute; private col: THREE.BufferAttribute;
  private r = rng(2026_12_21);

  constructor() {
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(N * 6), 3); this.pos.setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.BufferAttribute(new Float32Array(N * 6), 3); this.col.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos); g.setAttribute('color', this.col);
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
    this.lines.name = 'speed-streaks'; this.lines.frustumCulled = false; this.lines.visible = false; this.lines.layers.set(STREAK_LAYER);
    for (let i = 0; i < N; i++) this.place(i, this.r() * (AHEAD + BEHIND) - BEHIND);
  }

  private place(i: number, z: number) {
    const r = this.r;
    this.a[i] = (r() < 0.5 ? -1 : 1) * (NEAR + (FAR - NEAR) * r() * r());   // more of them close by the car than far out
    this.h[i] = i % 3 === 0 ? 0.05 : 0.45 + 2.6 * r();                      // on the road, or in the air up to 3 m
    this.z[i] = z; this.k[i] = 0.45 + 0.55 * r();
  }

  /** How much of the effect a speed and a pull show, 0..1 (the count of streaks and their brightness both follow it). */
  static strength(v: number, pull: number) { return Math.min(1, smoothstep(STREAKS_FROM, STREAKS_FULL, v) + 0.3 * pull * smoothstep(25, 60, v)); }

  // `eye`: the camera in the scene; `ground`: the road's height under it and `slope` its rise per metre along the travel;
  // (fx, fz): the travel's direction; `v`: the speed (m/s); `pull`: 0..1, a hard pull; `light`: 0 night .. 1 day.
  // `on` false (reduced motion, a menu, a photo): nothing is drawn.
  update(dt: number, eye: THREE.Vector3, ground: number, slope: number, fx: number, fz: number, v: number, pull: number, light: number, on: boolean) {
    const s = on ? SpeedStreaks.strength(v, pull) : 0;
    if (s < 0.02) { this.lines.visible = false; this.shown = 0; return; }
    this.lines.visible = true;
    const P = this.pos.array as Float32Array, C = this.col.array as Float32Array;
    const rx = fz, rz = -fx, len = Math.max(0.8, v * EXPOSURE), move = v * dt;
    const level = (NIGHT + (DAY - NIGHT) * light) * (0.5 + 0.5 * s);
    let shown = 0;
    for (let i = 0; i < N; i++) {
      let z = this.z[i] - move;
      if (z < -BEHIND) { this.place(i, AHEAD * (0.62 + 0.38 * this.r())); z = this.z[i]; } else this.z[i] = z;
      const o = i * 6;
      if ((i + 0.5) / N > s) { P[o + 1] = P[o + 4] = -1e4; C[o] = C[o + 1] = C[o + 2] = 0; continue; }   // not yet: parked out of sight
      const a = this.a[i], x = eye.x + fx * z + rx * a, y = ground + slope * z + this.h[i], zz = eye.z + fz * z + rz * a;
      P[o] = x; P[o + 1] = y; P[o + 2] = zz;                                         // where it is: the bright end
      P[o + 3] = x + fx * len; P[o + 4] = y + slope * len; P[o + 5] = zz + fz * len;  // where it was on the screen: fades to nothing
      const c = level * this.k[i] * (1 - smoothstep(AHEAD * 0.45, AHEAD * 0.95, z)) * smoothstep(-BEHIND, 3, z);
      if (i % 3 === 0) { C[o] = c * 0.8; C[o + 1] = c * 0.77; C[o + 2] = c * 0.7; }   // the road's: a little warmer and dimmer
      else { C[o] = c * 0.86; C[o + 1] = c * 0.93; C[o + 2] = c; }
      shown++;
    }
    this.pos.needsUpdate = true; this.col.needsUpdate = true; this.shown = shown;
  }
}
