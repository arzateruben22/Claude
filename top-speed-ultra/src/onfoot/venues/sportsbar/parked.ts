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
import { finish, type Steps } from '../../engine/slices';
import { GLOW } from '../../engine/mats';
import { COURT_CARS, type LotArrival, BAR_FRAME, BAR_POLES } from '../../../game/anaheim/VenueLots';
import { fillArrival, placements, type ParkedInstance } from '../../engine/lot-arrival';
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
// Second pass (2026-12-09, the owner on v55: "keep fixing it"; the first pass read as subtle): the cars pop at Low and HD.
//   - the coat stronger, with a bright band of sky just over the horizon (the classic streak along the roof and the
//     shoulder line) and a crisp sun glint; under Low's toon the horizon, the band, the glint and the top-light are
//     stepped (the Fresnel stays smooth: stepped, it broke into patches on the far level's coarse loft), so the reflections are bold flat bands, not noise
//   - a top-light: surfaces facing up take the sky's light in the paint's own colour (the roof, the hood and the deck read light even on a black
//     car), and the baked ambient occlusion the traffic models carry (preview/traffic.ts mergePart's 'ao': 0.6 at the
//     sills and underneath, 1 at the roof), unused by the first pass's materials, darkens the lower body and dims the coat
//     there: light top, mid sides, dark rocker and underside, so the silhouette reads for charcoal and black cars
//   - the trim's gloss per detail (a 'gloss' attribute from the vertex colours): the lamps, the rims, the chrome and the
//     mirrors' glass catch the sky and the sun, the plates a little, the tyres hardly; the rims lifted from 0.55 to 0.8
//     (bright against the 0.05 tyre), the tail lamps from 0.55 to 0.75 red
//   - a chrome strip along the side glass's lower edge (the window trim line), built from the glass's own boundary into
//     the trim (no draw added: about 2 triangles per edge, ~100-180 per car)
//   - the contact shadow darker and tighter (opacity 0.8 -> 1, the patch 1.2 m -> 0.8 m wider than the car)
/** the coat per material: x the Fresnel floor (head-on reflectance), y the sky reflection's gain, z the sun glint's;
 *  CAR: x the ambient occlusion's power on the base colour, y the horizon band's gain, z the top-light's gain */
const COAT = {
  low: { paint: [0.05, 1.1, 1.6], glass: [0.25, 1.8, 1.6], trim: [0.08, 1.4, 1.4] },
  // (HD and Ultra also have the sky's environment map on these standard materials)
  hd: { paint: [0.04, 0.8, 1.2], glass: [0.18, 1.3, 1.2], trim: [0.06, 0.9, 1.0] },
} as const;
const CAR = {
  low: { paint: [2.2, 2.4, 0.5], glass: [1.0, 1.6, 0.2], trim: [0.6, 1.2, 0.2] },
  hd: { paint: [2.0, 1.6, 0.3], glass: [1.0, 1.0, 0.1], trim: [0.6, 0.8, 0.15] },
} as const;
// Find the nearest pole from the instance centre, not each vertex. The visibility
// pass reorders instances, so reading their actual transforms keeps the glint on
// the correct car after every cull. No extra attributes, samplers or lights.
const LOT_HEADS = BAR_POLES.map(([x, z]) => new THREE.Vector2(...BAR_FRAME.toLocal(x, z)));
// Your car has the driving model's own paint and glass shaders. Keep those,
// including wraps and Retro, and add the nearest lamp without editing a
// shared garage material or adding a scene light. The stall is fixed.
export function lightParkedPlayer(car: THREE.Group) {
  const body = car.userData.materials as Record<string, THREE.Material>;
  const centre = new THREE.Vector2(car.position.x, car.position.z);
  const pole = LOT_HEADS.reduce((a,b) => a.distanceToSquared(centre) <= b.distanceToSquared(centre) ? a : b);
  const head = { value: new THREE.Vector3(pole.x, 6, pole.y) };
  const copies = new Map<THREE.Material, THREE.Material>();
  car.traverse(o => {
    const mesh = o as THREE.Mesh;
    const source = mesh.material;
    if (!mesh.isMesh || Array.isArray(source) ||
        (source !== body.paint && source !== body.mirrorPaint && source !== body.glass &&
         source.name !== 'aurora_wrap' && mesh.name !== 'cherry' && mesh.name !== 'glass')) return;
    let local = copies.get(source);
    if (!local) {
      local = source.clone(); (local as THREE.MeshStandardMaterial).envMap = null;   // (not the drive's own reflection map: lot57/lot.ts yourCar)
      const step = car.userData.stepPaints as THREE.Material[] | undefined;
      if (step?.includes(source)) step.push(local);
      const key = source.customProgramCacheKey();
      local.customProgramCacheKey = () => key + '|bar-pole';
      local.onBeforeCompile = (sh, renderer) => {
        source.onBeforeCompile(sh, renderer);
        sh.uniforms.uPlayerPole = head;
        sh.uniforms.uLotGlow = GLOW.b;
        sh.fragmentShader = /* glsl */ `
uniform vec3 uPlayerPole;
uniform vec3 uLotGlow;
` + sh.fragmentShader.replace('#include <opaque_fragment>', /* glsl */ `
if (uLotGlow.r > .001) {
  vec3 toLamp = (viewMatrix * vec4(uPlayerPole, 1.)).xyz + vViewPosition;
  float r2 = max(dot(toLamp,toLamp), 1.);
  vec3 L = toLamp * inversesqrt(r2);
  float f = max(dot(normal,L), 0.);
  float g = max(dot(reflect(-normalize(vViewPosition), normal), L), 0.);
  #ifdef TOON
    float spec = step(.82, g)*.15 + step(.965, g)*.8;
    f = step(.5, f);
  #else
    float spec = .22 * pow(g, 12.) + 1.5 * pow(g, 90.);
  #endif
  outgoingLight += uLotGlow * vec3(1., .87, .73) * (72. / (18. + r2))
    * (diffuseColor.rgb * (.28 + 1.1 * f) + spec);
}
#include <opaque_fragment>`);
      };
      copies.set(source, local);
    }
    mesh.material = local;
  });
}

const CAR_VERT_PARS = /* glsl */ `
#include <common>
attribute float ao;
uniform vec2 uLotHeads[${LOT_HEADS.length}];
uniform vec3 uLotGlow;
varying vec3 vLotLight;
varying float vCarAO;
#ifdef CAR_GLOSS
attribute float gloss;
varying float vGloss;
#endif`;
const CAR_VERT = /* glsl */ `
#include <begin_vertex>
vCarAO = ao;
vLotLight = vec3(0.);
#ifdef USE_INSTANCING
if (uLotGlow.r > 0.001) {
  vec2 centre = instanceMatrix[3].xz;
  float nearest = 1e6;
  vec2 pole = vec2(0.);
  for (int i=0; i<${LOT_HEADS.length}; ++i) {
    vec2 offset = uLotHeads[i] - centre;
    float d2 = dot(offset, offset);
    if (d2 < nearest) { nearest = d2; pole = uLotHeads[i]; }
  }
  vec3 lamp = vec3(pole.x, 6., pole.y);
  vLotLight = mat3(modelViewMatrix) * (lamp - (instanceMatrix * vec4(transformed, 1.)).xyz);
}
#endif
#ifdef CAR_GLOSS
vGloss = gloss;
#endif`;
const CAR_FRAG_PARS = /* glsl */ `
#include <common>
uniform vec3 uCoat;
uniform vec3 uLotGlow;
varying vec3 vLotLight;
uniform vec3 uCar;
varying float vCarAO;
#ifdef CAR_GLOSS
varying float vGloss;
#endif`;
// (before the toon's posterize, which runs at alphamap_fragment: the darker lower body lands on its own band)
const CAR_COLOR = /* glsl */ `
#include <color_fragment>
diffuseColor.rgb *= pow( clamp( vCarAO, 0.0, 1.0 ), uCar.x );`;
const COAT_FRAG = /* glsl */ `
#include <emissivemap_fragment>
{
  #ifdef CAR_GLOSS
    float cG = vGloss;
  #else
    float cG = 1.0;
  #endif
  vec3 cN = normalize( normal ), cV = normalize( vViewPosition );
  vec3 cUp = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
  float cNV = clamp( dot( cN, cV ), 0.0, 1.0 );
  float cF = uCoat.x + ( 1.0 - uCoat.x ) * pow( 1.0 - cNV, 5.0 );
  vec3 cR = reflect( -cV, cN );
  float cY = dot( cR, cUp ), cNU = dot( cN, cUp );
  vec3 cSky = vec3( 0.0 ), cGnd = vec3( 0.0 );
  #if NUM_HEMI_LIGHTS > 0
    cSky = hemisphereLights[ 0 ].skyColor; cGnd = hemisphereLights[ 0 ].groundColor;
  #endif
  // the coat fades toward the sills and underneath (the baked occlusion): a lit top, a darker lower body
  float cLow = smoothstep( 0.62, 0.95, vCarAO );
  #ifdef TOON
    float cH = step( 0.0, cY ), cB = step( 0.015, cY ) * ( 1.0 - step( 0.13, cY ) ), cT = step( 0.7, cNU );
    cLow = step( 0.5, cLow );
  #else
    float cH = smoothstep( -0.015, 0.02, cY ), cB = smoothstep( 0.0, 0.025, cY ) * ( 1.0 - smoothstep( 0.1, 0.16, cY ) ), cT = smoothstep( 0.55, 0.9, cNU );
  #endif
  vec3 cRef = mix( cGnd * 0.12, cSky * ( 0.8 + 0.6 * clamp( cY, 0.0, 1.0 ) ), cH ) + cSky * ( cB * uCar.y );
  totalEmissiveRadiance += cRef * ( cF * uCoat.y * cG * mix( 0.3, 1.0, cLow ) );
  totalEmissiveRadiance += cSky * ( cT * uCar.z ) * diffuseColor.rgb * 2.0;
  // Warm downlight on the roofs, a compact reflection on the shoulder,
  // chrome and glass. Keep the tires dark and let daylight take over at dawn.
  if (uLotGlow.r > 0.001) {
    float r2 = max(1., dot(vLotLight, vLotLight));
    vec3 L = vLotLight * inversesqrt(r2);
    float facing = max(0., dot(cN, L));
    float reflection = max(0., dot(cR, L));
    #ifdef TOON
      float highlight = step(.82, reflection)*.15 + step(.965, reflection)*.8;
    #else
      float highlight = .22 * pow(reflection, 12.) + 1.5 * pow(reflection, 90.);
    #endif
    vec3 local = uLotGlow * (72. / (18. + r2)) * vec3(1., .87, .73);
    totalEmissiveRadiance += local * (diffuseColor.rgb * (.28 + 1.1 * facing)
      + (highlight + .17 * facing * cF) * cG * (.35 + .65 * cLow));
  }
  #if NUM_DIR_LIGHTS > 0
  {
    vec3 cL = directionalLights[ 0 ].direction;
    float cNH = max( dot( cN, normalize( cL + cV ) ), 0.0 );
    // (2026-12-28: the broad glint goes with a sun near the horizon: level with a flat tail or side it filled the whole panel, white)
    float cHigh = smoothstep( 0.1, 0.3, cL.y );
    #ifdef TOON
      float cS = ( step( 0.975, cNH ) + 0.35 * step( 0.93, cNH ) ) * cHigh;
    #else
      float cS = 3.0 * pow( cNH, 600.0 ) + 0.5 * pow( cNH, 60.0 ) * cHigh;
    #endif
    totalEmissiveRadiance += directionalLights[ 0 ].color * ( cS * uCoat.z * cG * step( 0.0, dot( cN, cL ) ) );
  }
  #endif
}`;
function coated<T extends THREE.MeshStandardMaterial>(m: T, coat: readonly number[], car: readonly number[], key: string, gloss = false): T {
  const u = { value: new THREE.Vector3(coat[0], coat[1], coat[2]) }, uc = { value: new THREE.Vector3(car[0], car[1], car[2]) };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uLotHeads = { value: LOT_HEADS };
    sh.uniforms.uLotGlow = GLOW.b;
    sh.uniforms.uCoat = u; sh.uniforms.uCar = uc;
    // (the toon look sets its own defines on its copy, so the gloss define is written into the shader here as well)
    sh.vertexShader = (gloss ? '#define CAR_GLOSS\n' : '') + sh.vertexShader.replace('#include <common>', CAR_VERT_PARS).replace('#include <begin_vertex>', CAR_VERT);
    sh.fragmentShader = (gloss ? '#define CAR_GLOSS\n' : '') + sh.fragmentShader.replace('#include <common>', CAR_FRAG_PARS).replace('#include <color_fragment>', CAR_COLOR).replace('#include <emissivemap_fragment>', COAT_FRAG);
  };
  m.customProgramCacheKey = () => 'parked-coat3-' + key;
  return m;
}
/** the parked cars' materials (Low: low, which the toon look converts, keeping the coat) */
function parkedMaterials(low: boolean) {
  const C = low ? COAT.low : COAT.hd, K = low ? CAR.low : CAR.hd;
  return {
    paint: coated(new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0, roughness: 0.4 }), C.paint, K.paint, 'paint'),
    glass: coated(new THREE.MeshStandardMaterial({ color: 0x1f2832, metalness: 0, roughness: 0.1 }), C.glass, K.glass, 'glass'),
    trim: coated(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.45 }), C.trim, K.trim, 'trim', true),
  };
}
const near = (a: Float32Array, i: number, r: number, g: number, b: number) => Math.abs(a[i] - r) < 1e-4 && Math.abs(a[i + 1] - g) < 1e-4 && Math.abs(a[i + 2] - b) < 1e-4;
/** the trim's colours and gloss per detail, by their exact vertex colours (preview/traffic.ts TRIM and DETAIL): the
 *  black plastic and the tyres lifted, the rims and the tail lamps brighter, and how much each catches the coat */
function liftTrim(g: THREE.BufferGeometry) {
  const c = g.attributes.color as THREE.BufferAttribute | undefined; if (!c) return;
  const a = c.array as Float32Array, gl = new Uint8Array(c.count);
  const set = (i: number, r: number, gg: number, b: number) => { a[i] = r; a[i + 1] = gg; a[i + 2] = b; };
  for (let i = 0, v = 0; i < a.length; i += 3, v++) {
    let k = 0.5;
    if (near(a, i, 0.03, 0.03, 0.032)) { set(i, 0.07, 0.07, 0.075); k = 0.35; }           // black plastic, mirrors
    else if (near(a, i, 0.035, 0.035, 0.037)) { set(i, 0.05, 0.05, 0.052); k = 0; }      // tyres
    else if (near(a, i, 0.55, 0.57, 0.6)) { set(i, 0.8, 0.82, 0.85); k = 1; }           // rims
    else if (near(a, i, 0.75, 0.76, 0.78) || near(a, i, 0.85, 0.86, 0.88)) k = 1;        // chrome, the window line
    else if (near(a, i, 0.9, 0.92, 0.95) || near(a, i, 0.8, 0.35, 0.02)) k = 1;          // head lamps, indicators
    else if (near(a, i, 0.55, 0.02, 0.02)) { set(i, 0.75, 0.03, 0.03); k = 1; }          // tail lamps
    else if (near(a, i, 0.34, 0.38, 0.44)) k = 1;                                        // the mirrors' glass
    else if (near(a, i, 0.8, 0.81, 0.82) || near(a, i, 0.82, 0.83, 0.82)) k = 0.35;      // plates, a box body
    else if (a[i] < 0.1) k = 0.2;                                                         // door cuts, liners, sills, handles
    gl[v] = Math.round(k * 255);
  }
  c.needsUpdate = true;
  g.setAttribute('gloss', new THREE.BufferAttribute(gl, 1, true));
}
/** a chrome strip along the side glass's lower edge (its boundary edges that run about level, with the glass above):
 *  3 cm tall, 6 mm proud of the glass, in the trim's attributes (position, normal, uv, colour 0.85, ao 1) */
function beltChrome(glass: THREE.BufferGeometry): THREE.BufferGeometry | null {
  const P = glass.attributes.position, N = glass.attributes.normal, I = glass.index;
  const tri = I ? I.count : P.count, at = (k: number) => (I ? I.getX(k) : k);
  const key = (i: number) => `${P.getX(i).toFixed(3)},${P.getY(i).toFixed(3)},${P.getZ(i).toFixed(3)}`;
  const edges = new Map<string, { a: number; b: number; c: number; n: number }>();
  for (let t = 0; t < tri; t += 3) for (let e = 0; e < 3; e++) {
    const a = at(t + e), b = at(t + ((e + 1) % 3)), c = at(t + ((e + 2) % 3)), ka = key(a), kb = key(b);
    const k = ka < kb ? ka + '|' + kb : kb + '|' + ka, h = edges.get(k);
    if (h) h.n++; else edges.set(k, { a, b, c, n: 1 });
  }
  const pos: number[] = [], nor: number[] = [];
  const va = new THREE.Vector3(), vb = new THREE.Vector3(), na = new THREE.Vector3(), nb = new THREE.Vector3(), q = new THREE.Vector3();
  for (const { a, b, c, n } of edges.values()) {
    if (n !== 1) continue;
    va.fromBufferAttribute(P, a); vb.fromBufferAttribute(P, b);
    const dy = Math.abs(va.y - vb.y), dz = Math.abs(va.z - vb.z);
    if (dy > 0.3 * dz || P.getY(c) < Math.max(va.y, vb.y) + 0.01) continue;   // level, with the glass above it
    na.fromBufferAttribute(N, a); nb.fromBufferAttribute(N, b);
    if (Math.abs(na.x) < 0.5) continue;                                         // the side glass only
    const quad = [va.clone().addScaledVector(na, 0.006), vb.clone().addScaledVector(nb, 0.006), vb.clone().addScaledVector(nb, 0.006).setY(vb.y - 0.03), va.clone().addScaledVector(na, 0.006).setY(va.y - 0.03)];
    // wind it to face out (along the glass's normal)
    q.subVectors(quad[1], quad[0]).cross(new THREE.Vector3().subVectors(quad[3], quad[0]));
    if (q.dot(na) < 0) quad.reverse();
    for (const j of [0, 1, 2, 0, 2, 3]) { pos.push(quad[j].x, quad[j].y, quad[j].z); nor.push(na.x, na.y * 0.3, na.z); }
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry(), n = pos.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const nn = new THREE.Float32BufferAttribute(nor, 3); g.setAttribute('normal', nn); g.normalizeNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(0.85), 3));
  (g.attributes.color.array as Float32Array).forEach((_, i, arr) => { if (i % 3 === 1) arr[i] = 0.86; else if (i % 3 === 2) arr[i] = 0.88; });
  g.setAttribute('ao', new THREE.Float32BufferAttribute(new Float32Array(n).fill(1), 1));
  return g.setIndex([...Array(n).keys()]);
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
  private cars: ParkedInstance[] = [];
  private readonly origin = BAR_FRAME.origin;
  placements() { return placements(this.origin, this.meshes, this.cars); }
  private contact!: THREE.InstancedMesh;
  private mats!: ReturnType<typeof parkedMaterials>;
  private lastX = Infinity; private lastZ = Infinity;
  /**
   * quality: the nearest cars' models ('phone' at Low, 'high' at HD and Ultra). farDetail: the rest as the phone
   * model (true: HD and Ultra) or as its far level ('lod': Low).
   */
  constructor(private stalls: Stall[], readonly quality: 'phone' | 'high', nearCount: number, readonly farDetail: true | 'lod', private arrival?: LotArrival, inTurns = false) {
    this.group.name = 'parked-cars';
    this.near = nearCount;
    if (!inTurns) finish(this.steps());
  }
  /** the models, one at a time (engine/slices.ts; the constructor does it unless asked for `inTurns`) */
  *steps(): Steps {
    const { arrival, stalls, quality, farDetail } = this;
    const fixed = arrival && COURT_CARS[arrival.site];
    const max = fixed?.length ?? stalls.length;
    const mats = this.mats = parkedMaterials(farDetail === 'lod');
    const build = (p: TrafficParts, n: number, tag: string, shadow: boolean) => {
      const out: THREE.InstancedMesh[] = [];
      // the lamps ride with the trim (both vertex-coloured; parked, the lamps are off)
      // (and the window line's chrome, second pass)
      const belt = beltChrome(p.glass);
      const bits = [p.trim, ...(p.lamps.attributes.position.count ? [p.lamps] : []), ...(belt ? [belt] : [])];
      const trim = bits.length > 1 ? mergeGeometries(bits) ?? p.trim : p.trim;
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
      if (fixed && !fixed.some(c => c.kind === kind)) continue;
      yield;
      const p = trafficParts(kind, quality, { wheels: true, rims: true, fascia: 'full' });
      const parts = build(p, Math.min(max, NEAR_CAP), `${kind}-`, true);
      yield;
      const far = build(trafficParts(kind, 'phone', { wheels: true, lod: farDetail === 'lod' ? 'far' : undefined, fascia: 'light' }), max, `${kind}-far-`, false);
      if (!wheels.length) wheels = p.spec.axles.flatMap((z) => [[-p.spec.track, z], [p.spec.track, z]] as [number, number][]);
      this.meshes.push({ kind, parts, far, len: p.spec.len, wid: p.spec.wid });
    }
    // one soft patch (the game's contact shadow, drawn for the sedan), scaled to each car's footprint
    const S = this.meshes[0];
    const cm = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: contactShadow(S.len, S.wid, wheels), transparent: true, opacity: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
    this.contact = new THREE.InstancedMesh(g, cm, max);
    this.contact.name = 'parked-contact'; this.contact.count = 0; this.contact.visible = false; this.contact.renderOrder = 1; this.contact.castShadow = false; this.contact.receiveShadow = false;
    this.group.add(this.contact);
  }
  /** free the instance buffers, the contact patch's material and the set's own paint, glass and trim (the geometries
   *  are this set's own too: the page disposes them, main.ts disposeParked) */
  dispose() {
    this.group.traverse((o) => { if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); });
    (this.contact?.material as THREE.Material | undefined)?.dispose();   // (none yet: left half built)
    for (const m of Object.values(this.mats ?? {})) m.dispose();
  }
  /** fill a share of the stalls (seeded by the day and hour, so a test can reproduce it); your own stall stays yours.
   *  Lot 57's rule and draws (L6), so the same seed parks the same kinds and paints in the same stalls */
  fill(share: number, seed: number) {
    const r = rand(seed), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    this.colliders.length = 0; this.cars.length = 0;
    const total = KINDS.reduce((s, k) => s + k.w, 0);
    if (this.arrival) fillArrival(this.arrival, this.origin, this.meshes, this.cars, this.colliders);
    else for (const s of this.stalls) {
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
    this.cars.forEach((c, j) => { const k = this.meshes[c.k]; s.makeScale(k.wid + 0.8, 1, k.len + 0.8).premultiply(c.m); s.elements[13] += 0.014; this.contact.setMatrixAt(j, s); });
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
