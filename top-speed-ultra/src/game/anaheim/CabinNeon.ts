// The street's neon in the cabin, from the seat after dark (neon pass 5, 2026-12-23).
//
// The signs near the car (the street kit's lit boxes) are gathered every few metres into a short fixed list; each frame
// they are summed into three soft sources in the cabin's own frame: one at each side window, sliding from the
// windscreen's edge to behind the driver as its signs go by, and one over the dash top for the signs ahead. The cabin's
// materials and the driver's arms take them (cabin-light.ts CABIN_NEON): no light in the scene, no pass, no draw call.
// Nothing is allocated while driving.
import * as THREE from 'three';
import { CABIN_NEON } from '../../preview/cabin-light';
import { TILE } from './StreetGraph';
import { F_BLOCK, K, REC_C, REC_I, REC_M, type TileKit } from './Kit';

const HOLD = 160, REACH = 52, EVERY = 5;   // signs kept, how far they count (m), how far the car goes between two looks (m)
// each source's place from the driver's eye (x right, y up, z back), and how far it slides along the car
const PLACE = [[-0.62, 0.02, -0.25, 1.15], [1.35, 0.1, -0.35, 1.2], [0.45, 0.2, -1.35, 0]];
/** the sources' strength at full night, and how fast they follow (1/s) */
export const CABIN_NEON_LEVEL = { side: 72, front: 190, follow: 8 };

export class CabinNeon {
  private readonly list = new Float32Array(HOLD * 7);   // x, y, z, size, r, g, b
  private readonly weight = new Float32Array(HOLD);
  private n = 0; private lit = false;
  private x = Infinity; private z = Infinity; private tiles = -1;
  private readonly to = new THREE.Matrix4();
  private readonly eye = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly now = [0, 1, 2].map(() => ({ r: 0, g: 0, b: 0, at: 0 }));
  /** (tests) */
  get signs() { return this.n; }

  /** the strongest signs round the car, from the near tiles' own records: what is beside or behind the view counts too */
  private gather(tiles:ReadonlyMap<number, THREE.Mesh>, x:number, z:number) {
    const L = this.list, W = this.weight, ci = Math.floor(x / TILE), cj = Math.floor(z / TILE);
    let n = 0, worst = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const kit = tiles.get(ci + a + 1000 * (cj + b))?.userData.kit as TileKit | undefined; if (!kit) continue;
      const r = kit[F_BLOCK], M = r.m, C = r.c, I = r.i, all = r.n[0] + r.n[1];
      for (let k = 0; k < all; k++) {
        const kind = I[k * REC_I]; if (kind !== K.SIGN && kind !== K.LED && kind !== K.LIGHTBOX && kind !== K.SHOPBACK) continue;
        const o = k * REC_M, dx = M[o + 12] - x, dz = M[o + 14] - z, d2 = dx * dx + dz * dz;
        if (d2 >= REACH * REACH) continue;
        const size = Math.min(14, Math.hypot(M[o], M[o + 2]) * Math.abs(M[o + 5])) * (kind === K.SHOPBACK ? 0.35 : 1), w = size / (0.3 * d2 + 115) * (1 - Math.sqrt(d2) / REACH);
        let at = n;
        if (n < HOLD) n++; else if (w > W[worst]) at = worst; else continue;
        const q = at * 7; W[at] = w;
        L[q] = M[o + 12]; L[q + 1] = M[o + 13]; L[q + 2] = M[o + 14]; L[q + 3] = size;
        L[q + 4] = C[k * REC_C]; L[q + 5] = C[k * REC_C + 1]; L[q + 6] = C[k * REC_C + 2];
        if (n === HOLD) { worst = 0; for (let i = 1; i < HOLD; i++) if (W[i] < W[worst]) worst = i; }   // (full: the weakest goes when a stronger one comes)
      }
    }
    this.n = n; this.x = x; this.z = z; this.tiles = tiles.size;
  }

  /** the light for this frame's render; `night` 0..1 (the district's own night), `cockpit` the cabin's group; off() after it */
  update(tiles:ReadonlyMap<number, THREE.Mesh>, district:THREE.Object3D, cockpit:THREE.Object3D, night:number, dt:number) {
    const src = cockpit.userData.cabinFillAt as THREE.Vector3 | undefined;
    if (!src || !(night > 0.01)) { this.lit = false; return; }
    cockpit.updateWorldMatrix(true, false);
    this.to.copy(cockpit.matrixWorld).invert().multiply(district.matrixWorld);
    // (the eye: the cabin's own source stands 0.15 m right of it, 0.2 m under it and 0.65 m ahead)
    this.eye.set(src.x - 0.15, src.y + 0.2, src.z + 0.65);
    const c = this.p.copy(this.eye).applyMatrix4(cockpit.matrixWorld), e = district.matrixWorld.elements;
    // (the district's group is only moved, never turned or scaled)
    const x = c.x - e[12], z = c.z - e[14];
    if (Math.hypot(x - this.x, z - this.z) > EVERY || tiles.size !== this.tiles) this.gather(tiles, x, z);
    const L = this.list, U = CABIN_NEON, ease = this.lit ? 1 - Math.exp(-dt * CABIN_NEON_LEVEL.follow) : 1;   // (whole on the first frame: no swell from black)
    for (let s = 0; s < 3; s++) {
      let sum = 0, sq = 0, r = 0, g = 0, b = 0, slide = 0;
      for (let k = 0; k < this.n; k++) {
        const q = k * 7, v = this.p.set(L[q], L[q + 1], L[q + 2]).applyMatrix4(this.to).sub(this.eye), d2 = v.lengthSq(), d = Math.sqrt(d2) + 1e-3;
        const way = s === 0 ? -v.x / d : s === 1 ? v.x / d : -v.z / d; if (way <= 0) continue;
        // (a main street's signs stand twice as far off as a side street's: the fall-off is slow, or Lincoln's cabin stays black;
        // at the sides a sign counts mostly while it is abeam, so its light comes, crosses the arms and goes)
        const beam = s < 2 ? way * way * way * way : way * way, w = L[q + 3] * beam / (0.3 * d2 + 115) * Math.max(0, 1 - d / REACH), w2 = w * w * w;
        sum += w; sq += w2; r += w2 * L[q + 4]; g += w2 * L[q + 5]; b += w2 * L[q + 6]; slide += w2 * v.z / d;
      }
      // (the strongest one's own light, nearly: a sign going by is a swell of its colour, not one more part of a grey mean)
      const N = this.now[s], level = sum > 0 ? Math.min(1, (0.75 * Math.sqrt(sq / sum) + 0.05 * sum) * 9) : 0, i = sq > 0 ? level / sq : 0;
      // (signs of three colours at once sum to a brown: most of what the three channels share is taken out)
      r *= i; g *= i; b *= i; const grey = 0.7 * Math.min(r, g, b), top = Math.max(r, g, b, 1e-6), up = level / top;
      N.r += ((r - grey) * up - N.r) * ease; N.g += ((g - grey) * up - N.g) * ease; N.b += ((b - grey) * up - N.b) * ease;
      if (sq > 0) N.at += (slide / sq - N.at) * ease;
      const P = PLACE[s], k = night * (s === 2 ? CABIN_NEON_LEVEL.front : CABIN_NEON_LEVEL.side);
      U.uCabinNeon.value[s].set(N.r * k, N.g * k, N.b * k);
      U.uCabinNeonAt.value[s].set(P[0], P[1], P[2] + P[3] * N.at).add(this.eye).applyMatrix4(cockpit.matrixWorld);
    }
    U.uCabinNeonOn.value = 1; this.lit = true;
  }
  off() { CABIN_NEON.uCabinNeonOn.value = 0; }
}
