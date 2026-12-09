// The bar's parked cars (owner, 2026-12-08 ~7:50 PM PT, on the iPhone at Low: "Render the outside cars too and make
// them look more hd and crisp"). Until 2026-12-09 the bar used Lot 57's ParkedCars as it is: the nearest few cars as
// the game's traffic models and every other car, at Low, as a 140-triangle stand-in (a prism of the car's side profile,
// its glasshouse and bumper bands tinted to 7% and 16%, flat 8-sided wheels). Through Low's Retro look (flat toon
// light, 9-step posterize, ink round silhouettes) those stand-ins read as slabs, and the third of the paint list that
// is black or near-black (0x111214, 0x1c1d20, navy, bottle green) posterized to solid black: the owner's "black
// shapes" in the far rows. This is the same idea built for the bar (Lot 57's file stays as it is, engine/lot.ts):
//   - no stand-ins: every car is the game's own traffic model (preview/traffic.ts: sedan, SUV, coupe, pickup, van),
//     the nearest ones at the mode's quality with five-spoke rims, the rest at HD and Ultra the phone model and at Low
//     the same model's far level (trafficParts lod 'far': the loft at 24 x 12 sections, plainer wheels, ~1,250
//     triangles). Glass, mirrors, door cuts, handles, arch liners, plates and lamps in every level.
//   - instanced: per kind and level, paint (instance colour), glass and trim with the lamps (they're off while parked):
//     at most 5 kinds x 3 parts x 2 levels + 1 = 31 calls, an empty set hidden (no empty call)
//   - a soft contact shadow under every car (the game's contact patch, one instanced call), at every mode
//   - the paint list as Lot 57's but its five darkest entries lifted (0x3a3e44 charcoal, not 0x111214), so a black car keeps
//     its shape at Low; HD and Ultra paint is the game's clearcoat paint, lit by the sky's environment map
// The fill rule, its seed and draws are Lot 57's (L6), so the same day and hour park the same kinds in the same stalls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rand } from '../../engine/geom';
import { Collider, box } from '../../engine/collide';
import type { Stall } from '../../engine/lot';
import { trafficParts, trafficMaterials, TrafficKind, TrafficParts } from '../../../preview/traffic';
import { contactShadow } from '../../../preview/car-tex';

const KINDS: { kind: TrafficKind; w: number }[] = [{ kind: 'sedan', w: 34 }, { kind: 'suv', w: 30 }, { kind: 'coupe', w: 10 }, { kind: 'pickup', w: 16 }, { kind: 'van', w: 5 }];
/** Lot 57's sixteen paints, the darkest five lifted (0x111214 x2 and 0x1c1d20 to charcoal, 0x23395f, 0x2c4a3a) */
export const PARKED_PAINTS = [0xf2f2f0, 0xf2f2f0, 0xe9e9e6, 0x3a3e44, 0x3a3e44, 0x464a50, 0x8d9196, 0x8d9196, 0xb5b8bc, 0x5d6168, 0x5d6168, 0x2f4a78, 0x7f1416, 0xb7a68c, 0x36584a, 0x3f4a59];
/** Lot 57's stall depth (the cars are pulled in toward the wheel stop from it, as there) */
const STALL_D = 5.5;
/** at most this many parked cars get the detailed model (per kind, the instance buffers are this big) */
const NEAR_CAP = 40;

interface Kind { kind: TrafficKind; parts: THREE.InstancedMesh[]; far: THREE.InstancedMesh[]; len: number; wid: number }

export class ParkedCars {
  group = new THREE.Group();
  colliders: Collider[] = [];
  count = 0;
  /** detailed models for the nearest cars, the far level for the rest */
  near = 0;
  /** detailed models only within this many metres of the point update() is given */
  nearDist = Infinity;
  private meshes: Kind[] = [];
  private cars: { k: number; m: THREE.Matrix4; c: THREE.Color; x: number; z: number }[] = [];
  private contact: THREE.InstancedMesh;
  private lastX = Infinity; private lastZ = Infinity;
  /**
   * quality: the nearest cars' models ('phone' at Low, 'high' at HD and Ultra). farDetail: the rest as the phone
   * model (true: HD and Ultra) or as its far level ('lod': Low).
   */
  constructor(private stalls: Stall[], readonly quality: 'phone' | 'high', nearCount: number, readonly farDetail: true | 'lod') {
    this.group.name = 'parked-cars';
    this.near = nearCount;
    const max = stalls.length;
    const build = (p: TrafficParts, q: 'phone' | 'high', n: number, tag: string, shadow: boolean) => {
      const mats = trafficMaterials(0xffffff, q), out: THREE.InstancedMesh[] = [];
      // the lamps ride with the trim (both vertex-coloured; parked, the lamps are off)
      const trim = p.lamps.attributes.position.count ? mergeGeometries([p.trim, p.lamps]) ?? p.trim : p.trim;
      for (const [geo, mat, name] of [[p.paint, mats.paint, 'paint'], [p.glass, mats.glass, 'glass'], [trim, mats.trim, 'trim']] as [THREE.BufferGeometry, THREE.Material, string][]) {
        if (!geo.attributes.position.count) continue;
        const im = new THREE.InstancedMesh(geo, mat, n);
        im.name = `parked-${tag}${name}`; im.count = 0; im.visible = false; im.castShadow = shadow && name !== 'glass'; im.receiveShadow = true;
        if (name === 'paint') im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
        this.group.add(im); out.push(im);
      }
      return out;
    };
    let wheels: [number, number][] = [];
    for (const { kind } of KINDS) {
      const p = trafficParts(kind, quality, { wheels: true, rims: true });
      const parts = build(p, quality, Math.min(max, NEAR_CAP), `${kind}-`, true);
      const far = build(trafficParts(kind, 'phone', { wheels: true, lod: farDetail === 'lod' ? 'far' : undefined }), 'phone', max, `${kind}-far-`, false);
      if (!wheels.length) wheels = p.spec.axles.flatMap((z) => [[-p.spec.track, z], [p.spec.track, z]] as [number, number][]);
      this.meshes.push({ kind, parts, far, len: p.spec.len, wid: p.spec.wid });
    }
    // one soft patch (the game's contact shadow, drawn for the sedan), scaled to each car's footprint
    const S = this.meshes[0];
    const cm = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: contactShadow(S.len, S.wid, wheels), transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
    this.contact = new THREE.InstancedMesh(g, cm, max);
    this.contact.name = 'parked-contact'; this.contact.count = 0; this.contact.visible = false; this.contact.renderOrder = 1; this.contact.castShadow = false; this.contact.receiveShadow = false;
    this.group.add(this.contact);
  }
  /** free the instance buffers and the contact patch's material (the models' materials are the game's, shared; the
   *  geometries are this set's own: the page disposes them, main.ts disposeParked) */
  dispose() { this.group.traverse((o) => { if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); }); (this.contact.material as THREE.Material).dispose(); }
  /** fill a share of the stalls (seeded by the day and hour, so a test can reproduce it); your own stall stays yours.
   *  Lot 57's rule and draws (L6), so the same seed parks the same kinds and paints in the same stalls */
  fill(share: number, seed: number) {
    const r = rand(seed), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    this.colliders.length = 0; this.cars.length = 0;
    const total = KINDS.reduce((s, k) => s + k.w, 0);
    for (const s of this.stalls) {
      if (s.mine) continue;
      // nearer the gate fills first: people park close
      const near = Math.max(0, 1 - Math.hypot(s.x + 5, s.z - 20) / 90);
      if (r() > share * (0.75 + 0.5 * near)) continue;
      let pick = r() * total, ki = 0;
      while (pick > KINDS[ki].w) { pick -= KINDS[ki].w; ki++; }
      if (s.low && KINDS[ki].kind !== 'sedan' && KINDS[ki].kind !== 'coupe') ki = 0;   // (after the draw, so every other stall's car is as before)
      const k = this.meshes[ki];
      const face = s.face + (r() - 0.5) * 0.06, dx = (r() - 0.5) * 0.3, dz = (r() - 0.5) * 0.25;
      const back = (STALL_D - k.len) / 2 - 0.2;            // pulled in toward the wheel stop
      const zz = s.z + (s.face === 0 ? -back : back) + dz;
      q.setFromAxisAngle(up, face);
      const m = new THREE.Matrix4().compose(new THREE.Vector3(s.x + dx, 0, zz), q, new THREE.Vector3(1, 1, 1));
      this.cars.push({ k: ki, m, c: new THREE.Color().setHex(PARKED_PAINTS[Math.floor(r() * PARKED_PAINTS.length)]), x: s.x + dx, z: zz });
      this.colliders.push(box(s.x + dx, zz, k.wid + 0.1, k.len + 0.1, face, 'car', true, true));
    }
    this.count = this.cars.length;
    // the contact patches don't change with where you stand: set once a fill
    const s = new THREE.Matrix4();
    this.cars.forEach((c, j) => { const k = this.meshes[c.k]; s.makeScale(k.wid + 1.2, 1, k.len + 1.2).premultiply(c.m); s.elements[13] += 0.014; this.contact.setMatrixAt(j, s); });
    this.contact.count = this.cars.length; this.contact.visible = this.cars.length > 0;
    this.contact.instanceMatrix.needsUpdate = true; this.contact.computeBoundingSphere();
    this.lastX = Infinity;
  }
  /** detailed models for the cars nearest (x, z); re-sorted when you've moved a few metres */
  update(x: number, z: number, force = false) {
    if (!force && Math.hypot(x - this.lastX, z - this.lastZ) < 3) return;
    this.lastX = x; this.lastZ = z;
    for (const k of this.meshes) { for (const im of k.parts) im.count = 0; for (const im of k.far) im.count = 0; }
    const order = this.cars.map((c, i) => ({ i, d: Math.hypot(c.x - x, c.z - z) })).sort((a, b) => a.d - b.d);
    order.forEach(({ i, d }, rank) => {
      const c = this.cars[i], k = this.meshes[c.k];
      for (const im of rank < Math.min(this.near, NEAR_CAP) && d < this.nearDist ? k.parts : k.far) { const j = im.count++; im.setMatrixAt(j, c.m); if (im.instanceColor) im.setColorAt(j, c.c); }
    });
    // (a set with no instances is hidden: no empty call)
    for (const k of this.meshes) for (const im of [...k.parts, ...k.far]) { im.visible = im.count > 0; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); }
  }
}
