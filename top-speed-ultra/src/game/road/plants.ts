// The Ultra leap, step 3: the roadside's trees and bushes on High and Ultra. A crown is a few dark leaf-mass cores with
// sprays of leaves on cards standing off them (T.leaves, cut out by alpha test). The cards' normals point out of the
// crown, not out of the card, so the sun side lights and the far side shades as one round mass. Trunk and limbs are in
// the same mesh: a tree is one draw, about 300 triangles where the old crown alone had 1,600.

import * as THREE from 'three';
import * as T from '../textures';
import { rng } from '../util';

const memo = new Map<string, unknown>();
function once<V>(key: string, make: () => V): V { if (!memo.has(key)) memo.set(key, make()); return memo.get(key) as V; }
type Box = readonly number[];
type Blob = [number, number, number, number];     // x, y, z, radius

class Plant {
  private pos: number[] = []; private nor: number[] = []; private uv: number[] = []; private col: number[] = []; private idx: number[] = [];
  private r: () => number;
  constructor(seed: number, private reach: number) { this.r = rng(seed); }
  private vert(p: THREE.Vector3, n: THREE.Vector3, b: Box, u: number, v: number, c: number) {
    this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.col.push(c, c, c);
    this.uv.push((b[0] + 3 + u * (b[2] - 6)) / 512, 1 - (b[1] + 3 + (1 - v) * (b[3] - 6)) / 512);
  }
  // a card at p facing `face`, its up turned by roll
  card(p: THREE.Vector3, face: THREE.Vector3, w: number, h: number, b: Box, n: THREE.Vector3, shade: (y: THREE.Vector3) => number, roll: number) {
    const x = new THREE.Vector3(0, 1, 0).cross(face); if (x.lengthSq() < 0.01) x.set(1, 0, 0); x.normalize();
    const y = face.clone().normalize().cross(x).normalize(), c = Math.cos(roll), s = Math.sin(roll), X = x.clone().multiplyScalar(c).addScaledVector(y, s), Y = y.multiplyScalar(c).addScaledVector(x, -s);
    const at = this.pos.length / 3, corners = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => ({ u, v, q: p.clone().addScaledVector(X, (u - 0.5) * w).addScaledVector(Y, (v - 0.5) * h) }));
    // never past the footprint kept clear of the road: the whole card moves in, unbent
    const over = Math.max(...corners.map((c) => Math.hypot(c.q.x, c.q.z))) - this.reach, d = Math.hypot(p.x, p.z) || 1;
    for (const { u, v, q } of corners) { if (over > 0) { q.x -= (p.x / d) * over; q.z -= (p.z / d) * over; } this.vert(q, n, b, u, v, shade(q)); }
    this.idx.push(at, at + 1, at + 2, at + 2, at + 1, at + 3);
  }
  core([cx, cy, cz, q]: Blob, k: number, c: number, detail = 0) {
    const g = new THREE.IcosahedronGeometry(q * k, detail), p = g.attributes.position, at = this.pos.length / 3;
    for (let i = 0; i < p.count; i++) {
      const n = new THREE.Vector3().fromBufferAttribute(p, i), v = n.clone().add(new THREE.Vector3(cx, cy, cz)), y = n.y / (q * k); n.normalize();
      const a = Math.floor(i / 3) % 2 ? 0.5 : 0; this.vert(v, n, T.LEAVES.mass, [0, 0.5, 0.25][i % 3] + a, [0, 0, 0.9][i % 3], c * (0.7 + 0.3 * y)); this.idx.push(at + i);
    }
    g.dispose();
  }
  // a limb from a to b
  limb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, sides: number, pale = 1) {
    const d = b.clone().sub(a).normalize(), x = new THREE.Vector3(0.3, 0, 1).cross(d).normalize(), z = d.clone().cross(x), at = this.pos.length / 3;
    for (const [p, q, v] of [[a, r0, 0], [b, r1, 1]] as const) for (let i = 0; i <= sides; i++) {
      const t = (i / sides) * Math.PI * 2, n = x.clone().multiplyScalar(Math.cos(t)).addScaledVector(z, Math.sin(t));
      this.vert(p.clone().addScaledVector(n, q), n, T.LEAVES.bark, i / sides, v, pale * (v ? 0.55 : 0.9));
    }
    for (let i = 0; i < sides; i++) { const p = at + i, q = p + sides + 1; this.idx.push(p, q, p + 1, p + 1, q, q + 1); }
  }
  // sprays over each blob, spread evenly round it; the light in the crown falls off down and inward
  crown(blobs: Blob[], per: number, size: number, b: Box, o: { low: number; high: number; hang?: number; tilt?: number }) {
    const mid = new THREE.Vector3(); let W = 0; for (const q of blobs) { mid.addScaledVector(new THREE.Vector3(q[0], q[1], q[2]), q[3]); W += q[3]; } mid.divideScalar(W);
    for (const [cx, cy, cz, q] of blobs) for (let i = 0; i < per; i++) {
      const y = 1 - (2 * (i + 0.5)) / per, a = i * 2.39996 + this.r(), s = Math.sqrt(1 - y * y), out = new THREE.Vector3(Math.cos(a) * s, y, Math.sin(a) * s);
      const p = new THREE.Vector3(cx, cy, cz).addScaledVector(out, q * (0.72 + this.r() * 0.2)), k = size * (0.8 + this.r() * 0.4);
      const face = out.clone().add(new THREE.Vector3((this.r() - 0.5) * (o.tilt ?? 1.1), (this.r() - 0.5) * (o.tilt ?? 1.1), (this.r() - 0.5) * (o.tilt ?? 1.1))).normalize();
      const n = out.clone().multiplyScalar(0.55).add(p.clone().sub(mid).normalize().multiplyScalar(0.6)).add(new THREE.Vector3(0, 0.12, 0)).normalize();
      this.card(p, face, k, k, b, n, (v) => { const h = Math.min(1, Math.max(0, (v.y - o.low) / (o.high - o.low))); return 0.42 + 0.6 * h; }, o.hang ? (this.r() - 0.5) * o.hang : this.r() * 6.28);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setIndex(this.idx);
    return g;
  }
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// A round street tree or live oak, and a tall open eucalyptus: the freeways' two. `reach`: the old canopy's own.
export const tree = (kind: 0 | 1, reach: number) => once('tree' + kind, () => {
  if (kind === 0) {
    const p = new Plant(41, reach), blobs: Blob[] = [[0.2, 6.4, 0.1, 1.9], [1.5, 5.3, 0.5, 1.65], [-1.4, 5.2, 0.8, 1.7], [0.1, 5.0, -1.5, 1.75], [-0.6, 4.4, 0.4, 1.6]];
    for (const b of blobs) p.core(b, 0.74, 0.5);
    p.limb(V(0, 0, 0), V(0.05, 2.6, 0), 0.3, 0.2, 6); p.limb(V(0.05, 2.4, 0), V(1.1, 4.7, 0.4), 0.16, 0.07, 4); p.limb(V(0, 2.3, 0), V(-1.0, 4.6, 0.5), 0.15, 0.07, 4); p.limb(V(0, 2.5, 0), V(0.1, 4.8, -1.1), 0.15, 0.07, 4);
    p.crown(blobs, 13, 2.05, T.LEAVES.broad, { low: 2.9, high: 7.6 });
    return p.geometry();
  }
  const p = new Plant(43, reach), blobs: Blob[] = [[0.3, 11.2, 0.1, 1.35], [-0.9, 9.6, 0.5, 1.25], [1.1, 9.0, -0.3, 1.3], [-0.2, 7.5, -1.1, 1.2], [0.9, 6.7, 0.9, 1.1], [-1.2, 6.3, -0.2, 1.05]];
  for (const b of blobs) p.core(b, 0.6, 0.42);
  p.limb(V(0, 0, 0), V(0.15, 5.2, 0.05), 0.27, 0.17, 6, 1.5); p.limb(V(0.15, 5.1, 0.05), V(0.2, 10.6, 0.1), 0.17, 0.05, 5, 1.5);
  p.limb(V(0.1, 4.6, 0), V(-1.0, 8.8, 0.4), 0.1, 0.04, 4, 1.4); p.limb(V(0.1, 5.4, 0), V(1.0, 8.3, -0.2), 0.1, 0.04, 4, 1.4); p.limb(V(0.1, 3.9, 0), V(0.8, 6.2, 0.8), 0.08, 0.03, 4, 1.4);
  p.crown(blobs, 10, 1.9, T.LEAVES.gum, { low: 4.6, high: 12, hang: 0.9, tilt: 0.8 });
  return p.geometry();
});
// an oleander, wider than tall, with dry grass round its foot
export const bush = (reach: number) => once('bush', () => {
  const p = new Plant(47, reach), blobs: Blob[] = [[0.35, 0.75, 0.1, 0.8], [-0.5, 0.62, 0.25, 0.7], [0, 0.6, -0.5, 0.7]];
  for (const b of blobs) p.core(b, 0.78, 0.45);
  p.crown(blobs, 8, 1.15, T.LEAVES.bush, { low: -0.1, high: 1.5 });
  for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.3, x = Math.cos(a) * 1.05, z = Math.sin(a) * 1.05; p.card(V(x, 0.42, z), V(Math.cos(a), 0.25, Math.sin(a)), 1.3, 0.72, T.LEAVES.grass, V(Math.cos(a) * 0.4, 0.9, Math.sin(a) * 0.4).normalize(), (v) => 0.4 + 0.75 * Math.max(0, v.y), 0); }
  return p.geometry();
});
// a clump of dry grass: three cards crossed
export const tuft = () => once('tuft', () => {
  const p = new Plant(53, 9);
  for (let i = 0; i < 3; i++) { const a = i * 1.047 + 0.2, d = V(Math.sin(a), 0.12, Math.cos(a)); p.card(V(d.x * 0.12, 0.33, d.z * 0.12), d, 1.5, 0.75, T.LEAVES.grass, V(d.x * 0.25, 0.95, d.z * 0.25).normalize(), (v) => 0.42 + 0.75 * Math.max(0, v.y), 0); }
  return p.geometry();
});

// The leaves' light: sun through the blades when you look toward it, no flipped normals on a card's back, and the cut
// kept as full far off as it is close (a mip's averaged alpha would thin the crown to nothing).
function lit(m: THREE.MeshStandardMaterial, bent: boolean) {
  m.onBeforeCompile = (sh) => {
    let f = sh.fragmentShader;
    if (bent) f = f.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n\tdiffuseColor.a *= 1.0 + 0.3 * max( 0.0, 0.5 * log2( max( dot( dFdx( vMapUv ), dFdx( vMapUv ) ), dot( dFdy( vMapUv ), dFdy( vMapUv ) ) ) * 262144.0 + 1e-6 ) );');
    f = f.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
	{
		float thru = max( dot( - normalize( vViewPosition ), directLight.direction ), 0.0 ); thru *= thru;
		reflectedLight.directDiffuse += diffuseColor.rgb * vec3( 1.15, 1.2, 0.45 ) * directLight.color * ( 0.05 + 0.3 * thru * thru );
	}
#endif`);
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => (bent ? 'leaves-bent' : 'leaves');
  return m;
}
export const plantMats = {
  leaf: () => once('m.leaf', () => lit(new THREE.MeshStandardMaterial({ map: T.leaves(), alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, roughness: 0.72, envMapIntensity: 0.6 }), true)),
  frond: () => once('m.frondlit', () => lit(new THREE.MeshStandardMaterial({ map: T.frond(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.7, vertexColors: true, envMapIntensity: 0.8 }), false)),
};
