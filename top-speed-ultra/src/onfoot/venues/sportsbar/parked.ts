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
//     its shape at Low; (2026-12-09) the paint, glass and trim are the bar's own materials since, below
// The fill rule, its seed and draws are Lot 57's (L6), so the same day and hour park the same kinds in the same stalls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rand } from '../../engine/geom';
import { Collider, box } from '../../engine/collide';
import type { Stall } from '../../engine/lot';
import { trafficParts, TrafficKind, TrafficParts } from '../../../preview/traffic';
import { contactShadow } from '../../../preview/car-tex';

const KINDS: { kind: TrafficKind; w: number }[] = [{ kind: 'sedan', w: 34 }, { kind: 'suv', w: 30 }, { kind: 'coupe', w: 10 }, { kind: 'pickup', w: 16 }, { kind: 'van', w: 5 }];
/** Lot 57's sixteen paints, the darkest five lifted (0x111214 x2 and 0x1c1d20 to charcoal, 0x23395f, 0x2c4a3a) */
export const PARKED_PAINTS = [0xf2f2f0, 0xf2f2f0, 0xe9e9e6, 0x3a3e44, 0x3a3e44, 0x464a50, 0x8d9196, 0x8d9196, 0xb5b8bc, 0x5d6168, 0x5d6168, 0x2f4a78, 0x7f1416, 0xb7a68c, 0x36584a, 0x3f4a59];
/** Lot 57's stall depth (the cars are pulled in toward the wheel stop from it, as there) */
const STALL_D = 5.5;
/** at most this many parked cars get the detailed model (per kind, the instance buffers are this big) */
const NEAR_CAP = 40;

// (2026-12-09 ~1:00 AM PT, the owner's iPhone at Low, owner-refs/images/vv-legs-passport-2026-12-09/lot-mycar-button.png:
// "keep rendering the graphics in the parking lot there too") Until then the parked cars wore the driving game's traffic
// materials. Low's Toon (lot57/retro.ts) turns every lit material into a toon one with no reflection and no specular,
// so the paint lost all its highlights (the game's clearcoat paint has a shader hook the toon can't carry, but its
// colour is all that survived), the glass (0x0b0d10) posterized to pure black (the white car's "big black patch" in the
// ref is its side glass, seen from above at 2 m, its edge stepping along the loft's cells), and the bumpers, grille
// and sills (0.03 linear) went to solid black slabs. At HD the paint's metalness 0.62 left little diffuse, so a
// charcoal or navy car was a dark grey shape with no definition. The bar's own materials, shared by every parked car
// (no draw added; the driving game's own cars keep the game's materials, preview/traffic.ts is unchanged):
//   - a clearcoat drawn into the emissive term (so it fits the toon shader and reaches Low): the sky's colour from the
//     hemisphere light mirrored over a crisp horizon (a car's shoulder line and its panels' curvature read as a light
//     band over a darker lower body), the ground's darker colour below it, both by Fresnel, and the sun's highlight (a
//     hard-edged spot under the toon, a tight lobe at HD). It follows the clock (the lights dim after dark).
//   - paint: non-metallic base coat (metalness 0, roughness 0.4) under that coat, so dark colours keep their diffuse
//   - glass: a smoked blue-grey (0x27313b) with a strong coat: the sky shows in the windows, so they read as glass
//   - trim: the black plastic lifted from 0.03 to 0.07 and the tyres from 0.035 to 0.05 (the door cuts, liners and
//     window pillars stay dark: they are the panel lines), and a light coat on the plastic
/** the coat per material: x the Fresnel floor (head-on reflectance), y the sky reflection's gain, z the sun highlight's */
const COAT = {
  low: { paint: [0.05, 1.0, 0.5], glass: [0.2, 1.4, 0.9], trim: [0.03, 0.4, 0.2] },
  // (HD and Ultra also have the sky's environment map on these standard materials: the coat is lighter there)
  hd: { paint: [0.04, 0.45, 0.5], glass: [0.15, 0.9, 0.8], trim: [0.03, 0.3, 0.15] },
} as const;
const COAT_FRAG = /* glsl */ `
#include <emissivemap_fragment>
{
  vec3 cN = normalize( normal ), cV = normalize( vViewPosition );
  float cNV = clamp( dot( cN, cV ), 0.0, 1.0 );
  float cF = uCoat.x + ( 1.0 - uCoat.x ) * pow( 1.0 - cNV, 5.0 );
  vec3 cR = reflect( -cV, cN ), cUp = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
  float cY = dot( cR, cUp );
  vec3 cSky = vec3( 0.0 ), cGnd = vec3( 0.0 );
  #if NUM_HEMI_LIGHTS > 0
    cSky = hemisphereLights[ 0 ].skyColor; cGnd = hemisphereLights[ 0 ].groundColor;
  #endif
  float cH = smoothstep( -0.03, 0.05, cY );
  totalEmissiveRadiance += mix( cGnd * 0.3, cSky * ( 0.7 + 0.6 * clamp( cY, 0.0, 1.0 ) ), cH ) * cF * uCoat.y;
  #if NUM_DIR_LIGHTS > 0
  {
    vec3 cL = directionalLights[ 0 ].direction;
    float cNH = max( dot( cN, normalize( cL + cV ) ), 0.0 );
    #ifdef TOON
      float cS = smoothstep( 0.95, 0.96, cNH );
    #else
      float cS = pow( cNH, 120.0 ) + 0.25 * pow( cNH, 16.0 );
    #endif
    totalEmissiveRadiance += directionalLights[ 0 ].color * ( cS * uCoat.z * step( 0.0, dot( cN, cL ) ) );
  }
  #endif
}`;
function coated<T extends THREE.MeshStandardMaterial>(m: T, coat: readonly number[], key: string): T {
  const u = { value: new THREE.Vector3(coat[0], coat[1], coat[2]) };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uCoat = u;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uCoat;').replace('#include <emissivemap_fragment>', COAT_FRAG);
  };
  m.customProgramCacheKey = () => 'parked-coat-' + key;
  return m;
}
/** the parked cars' materials (Low: low, which the toon look converts, keeping the coat) */
function parkedMaterials(low: boolean) {
  const C = low ? COAT.low : COAT.hd;
  return {
    paint: coated(new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0, roughness: 0.4 }), C.paint, 'paint'),
    glass: coated(new THREE.MeshStandardMaterial({ color: 0x27313b, metalness: 0, roughness: 0.12 }), C.glass, 'glass'),
    trim: coated(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.5 }), C.trim, 'trim'),
  };
}
/** lift the trim's black plastic and tyres (by their exact vertex colours, preview/traffic.ts TRIM.black and .tyre) */
function liftTrim(g: THREE.BufferGeometry) {
  const c = g.attributes.color as THREE.BufferAttribute | undefined; if (!c) return;
  const a = c.array as Float32Array;
  for (let i = 0; i < a.length; i += 3) {
    const r = a[i];
    if (Math.abs(r - 0.03) < 1e-4 && Math.abs(a[i + 2] - 0.032) < 1e-4) { a[i] = a[i + 1] = 0.07; a[i + 2] = 0.075; }
    else if (Math.abs(r - 0.035) < 1e-4 && Math.abs(a[i + 2] - 0.037) < 1e-4) { a[i] = a[i + 1] = 0.05; a[i + 2] = 0.052; }
  }
  c.needsUpdate = true;
}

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
  private mats: ReturnType<typeof parkedMaterials>;
  private lastX = Infinity; private lastZ = Infinity;
  /**
   * quality: the nearest cars' models ('phone' at Low, 'high' at HD and Ultra). farDetail: the rest as the phone
   * model (true: HD and Ultra) or as its far level ('lod': Low).
   */
  constructor(private stalls: Stall[], readonly quality: 'phone' | 'high', nearCount: number, readonly farDetail: true | 'lod') {
    this.group.name = 'parked-cars';
    this.near = nearCount;
    const max = stalls.length;
    const mats = this.mats = parkedMaterials(farDetail === 'lod');
    const build = (p: TrafficParts, n: number, tag: string, shadow: boolean) => {
      const out: THREE.InstancedMesh[] = [];
      // the lamps ride with the trim (both vertex-coloured; parked, the lamps are off)
      const trim = p.lamps.attributes.position.count ? mergeGeometries([p.trim, p.lamps]) ?? p.trim : p.trim;
      liftTrim(trim);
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
      const parts = build(p, Math.min(max, NEAR_CAP), `${kind}-`, true);
      const far = build(trafficParts(kind, 'phone', { wheels: true, lod: farDetail === 'lod' ? 'far' : undefined }), max, `${kind}-far-`, false);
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
  /** free the instance buffers, the contact patch's material and the set's own paint, glass and trim (the geometries
   *  are this set's own too: the page disposes them, main.ts disposeParked) */
  dispose() {
    this.group.traverse((o) => { if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); });
    (this.contact.material as THREE.Material).dispose();
    for (const m of Object.values(this.mats)) m.dispose();
  }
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
