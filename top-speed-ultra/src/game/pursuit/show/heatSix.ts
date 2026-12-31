// The aircraft of Unstoppable Heat (Chase.six; owner, 2026-12-29: "fighter jets and black spy planes hover over you"): three
// fighters close over the road and two black spy planes higher and further on. They come over you from behind as the comic page
// goes, hold their places while it lasts, and climb away ahead when it ends. Our own shapes, no marking.
//
// One mesh, one draw call: the air show's own material again (airShader.ts), so nothing is compiled as they come; each has one of
// its part matrices. Their fires, lamps and shadows go into the air show's one buffer of light.

import * as THREE from 'three';
import { ORIGIN } from '../../world/Path';
import { clamp, lerp, smoothstep } from '../../util';
import { JET, SPY, sixGeometry } from './airModels';
import { airframeMaterial, K } from './airShader';
import { over, type Car } from './airFlight';

/** m ahead of you, m across the road (+ left), m over it; `size`; `wait`: s after the first; `spy`: a black one. Upright and on a phone's side */
interface Place { ahead: number; side: number; up: number; size: number; wait: number; spy: boolean }
export const FLEET: Record<'tall' | 'wide', readonly Place[]> = {
  tall: [
    { ahead: 58, side: 0, up: 25, size: 1.35, wait: 0, spy: false }, { ahead: 46, side: 14, up: 15.5, size: 1.2, wait: 0.35, spy: false }, { ahead: 46, side: -14, up: 15.5, size: 1.2, wait: 0.5, spy: false },
    { ahead: 100, side: 21, up: 60, size: 2.2, wait: 1.1, spy: true }, { ahead: 100, side: -21, up: 60, size: 2.2, wait: 1.35, spy: true },
  ],
  wide: [
    { ahead: 62, side: 0, up: 16.5, size: 1.2, wait: 0, spy: false }, { ahead: 48, side: 20, up: 11.5, size: 1.3, wait: 0.35, spy: false }, { ahead: 48, side: -20, up: 11.5, size: 1.3, wait: 0.5, spy: false },
    { ahead: 110, side: 88, up: 31, size: 2.3, wait: 1.1, spy: true }, { ahead: 110, side: -88, up: 31, size: 2.3, wait: 1.35, spy: true },
  ],
};
export const COME = 2.4, LEAVE = 3.2;                 // s from behind you to its place; s to be gone
const PART = [0, 1, 2, 5, 6];                         // whose matrix each uses (3 and 4 are the police helicopter's tail and lamp)
const E = new THREE.Euler(0, 0, 0, 'YXZ'), Q = new THREE.Quaternion(), S = new THREE.Vector3(), L = new THREE.Vector3(), F = new THREE.Vector3(), V = new THREE.Vector3(), W = new THREE.Vector3(), GONE = new THREE.Matrix4().makeScale(0, 0, 0);
const A = { x: 0, y: 0, z: 0, h: 0 }, B = { x: 0, y: 0, z: 0, h: 0 };

/** what the air show lends it */
export interface Lights {
  quad(kind: number, p: THREE.Vector3, x: THREE.Vector3, y: THREE.Vector3, r: number, g: number, b: number, a: number, seed?: number, par?: number): void;
  lamp(p: THREE.Vector3, eye: THREE.Vector3, size: number, r: number, g: number, b: number, a: number): void;
  lie(kind: number, ahead: number, d: number, long: number, wide: number, lift: number, r: number, g: number, b: number, a: number, seed?: number, par?: number): void;
}
export class SixPlane { here = false; x = 0; y = 0; z = 0; yaw = 0; roll = 0; pitch = 0; ahead = 0; t = 0; gone = 0; lag = 0; }

export class HeatSix {
  readonly planes = [0, 1, 2, 3, 4].map(() => new SixPlane());
  readonly mesh: THREE.Mesh; readonly body = airframeMaterial(); readonly tris: number; readonly bytes: number;
  private wide = 0; private t = 0;
  constructor() {
    const g = sixGeometry(PART); this.tris = g.index!.count / 3; this.bytes = g.getAttribute('position').count * 24 + g.index!.array.byteLength;
    this.mesh = new THREE.Mesh(g, this.body); this.mesh.name = 'air-six'; this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.userData.retroSkip = this.mesh.userData.noAO = true;
  }
  get here() { return this.planes.some((p) => p.here); }
  clear() { for (const p of this.planes) p.here = false; this.mesh.visible = false; }

  /** where they are this step. `on`: they are wanted; `still`: reduced motion: they hold without swaying */
  tick(dt: number, on: boolean, c: Car, wide: boolean, still: boolean) {
    const any = this.here; if (!on && !any) { this.mesh.visible = false; return; }
    this.t += dt; this.wide = any ? this.wide + ((wide ? 1 : 0) - this.wide) * (1 - Math.exp(-dt * 2)) : wide ? 1 : 0;
    for (let i = 0; i < 5; i++) {
      const o = this.planes[i], a = FLEET.tall[i], b = FLEET.wide[i], m = (k: 'ahead' | 'side' | 'up') => lerp(a[k], b[k], this.wide), side = Math.sign(a.side);
      if (on && !o.here) { o.here = true; o.t = -a.wait; o.gone = 0; o.lag = c.d; }
      o.t += dt; o.gone = on ? 0 : o.gone + dt; if (o.gone > LEAVE) { o.here = false; continue; }
      o.lag += (c.d - o.lag) * (1 - Math.exp(-dt * 1.6));                              // (it follows you across the lanes like a thing with weight)
      const u = clamp(o.t / COME, 0, 1), e = 1 - (1 - u) ** 3, g = o.gone, sway = still ? 0 : e, t = this.t + i * 2.1;
      o.ahead = lerp(-170, m('ahead'), e) + sway * 2.2 * Math.sin(t * 0.43) + 34 * g * g;
      over(c, o.ahead, lerp(side * 4, m('side'), e) + o.lag * 0.75 + sway * 1.3 * Math.sin(t * 0.61) + side * 7 * g * g, A); const h = A.h; over(c, o.ahead + 45, 0, B); const bend = Math.atan2(Math.sin(B.h - h), Math.cos(B.h - h));
      o.x = A.x; o.z = A.z; o.y = Math.max(A.y, c.y) + m('up') + (1 - e) * 10 + sway * 0.7 * Math.sin(t * 0.83) + 9 * g * g;
      o.yaw = h + bend * 0.4; o.pitch = 0.05 - 0.22 * Math.min(1, g) - (1 - e) * 0.05; o.roll = clamp(-bend * 2, -0.5, 0.5) + sway * 0.06 * Math.sin(t * 0.61 + 1.2) + side * (0.5 * Math.min(1, g) - 0.45 * e * (1 - e) * 2);
    }
  }

  /** into the picture, lit as the rest of the air show is (`from`: its material) */
  draw(from: THREE.ShaderMaterial, q: Lights, eye: THREE.Vector3, c: Car, lift: number, night: number, shade: number) {
    this.mesh.visible = this.here; if (!this.mesh.visible) return;
    const u = this.body.uniforms, f = from.uniforms; for (const k of ['uSun', 'uSunC', 'uSky', 'uGround', 'uFog', 'uFogR', 'uFlat', 'uRim', 'uCalm']) u[k].value = f[k].value;      // (the same objects: nothing is copied)
    u.uBurn.value = 5; u.uPool.value = 0;
    const s = Math.sin(c.psi), k0 = Math.cos(c.psi);
    for (let i = 0; i < 5; i++) {
      const o = this.planes[i], P = FLEET.tall[i], m = (u.uM.value as THREE.Matrix4[])[PART[i]]; if (!o.here) { m.copy(GONE); continue; }
      E.set(o.pitch, o.yaw, o.roll); Q.setFromEuler(E); m.compose(L.set(o.x - ORIGIN.x, o.y, o.z - ORIGIN.z), Q, S.setScalar(P.size)); F.set(0, 0, -1).applyQuaternion(Q);
      const M = P.spy ? SPY : JET, hot = 1 + 0.6 * (1 - smoothstep(0, COME, o.t)) + 0.6 * Math.min(1, o.gone), len = (P.spy ? 5 : 4.6) * hot;
      const at = (x: number, y: number, z: number) => L.set(x, y, z).applyMatrix4(m);
      for (const k of [1, -1]) {
        at(M.nozzle.x * k, M.nozzle.y, M.nozzle.z).addScaledVector(F, len * 0.96); W.copy(F).multiplyScalar(len); V.copy(L).sub(eye).cross(W); V.multiplyScalar((P.spy ? 0.9 : 1) / Math.max(1e-3, V.length()));
        q.quad(K.burner, L, V, W, 1, 1, 1, (0.8 + 0.35 * night) * hot);
        q.lamp(at(M.nozzle.x * k, M.nozzle.y, M.nozzle.z - 0.1), eye, 0.9 * hot, 1, P.spy ? 0.28 : 0.55, P.spy ? 0.16 : 0.26, 0.55 + 0.5 * night);
      }
      // its lamps: steady red and green on a fighter, two red ones on a black plane
      q.lamp(at(M.tip.x, M.tip.y, M.tip.z), eye, 0.45, 1, 0.06, 0.03, 0.4 + 0.6 * night); q.lamp(at(-M.tip.x, M.tip.y, M.tip.z), eye, 0.45, P.spy ? 1 : 0.05, P.spy ? 0.06 : 1, P.spy ? 0.03 : 0.3, 0.35 + 0.5 * night);
      // the fighters' shadows run along the road ahead of you
      if (!P.spy && shade > 0.02) { const dx = o.x - c.x, dz = o.z - c.z; q.lie(K.shadow, dx * s + dz * k0, clamp(-dx * k0 + dz * s + c.d, c.path.paveL, c.path.paveR), 6 * P.size, 5.6 * P.size, lift, 0, 0, 0, shade * smoothstep(0, 0.6, o.t), 0, 1); }
    }
  }
}
