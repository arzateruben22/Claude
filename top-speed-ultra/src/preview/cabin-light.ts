// The cabin's own faint light at night (the cars and cabins at night, 2026-12-07; brief
// owner-refs/briefs/cars-night-recheck-2026-12-07.md item 1).
//
// WHY: on the realistic looks the cabin's trim is lit by the sky's environment map and the hemisphere light, as the
// outside is. Freeway pass 4 took the map's tan ground away at night (it lit everything from below as if by day), so
// the map is now black below the horizon after dark and the cabin went with it: the headliner 21,18,14 -> black, the
// wheel's lower rim 9 -> 5, the dash under the wheel and the console a black hole from the seat. A real cabin at night
// is lit faintly by its own displays and gauges, and that is what this adds back, on the cabin's materials only: no
// new light in the scene (every other material's shader is as it was), no new pass, no new draw call.
//
// WHAT: one soft source in the cabin, the displays' spill: a warm white, at a point ahead of the driver at the gauges'
// height (the cockpit's userData.cabinFillAt, in its own frame), falling off with distance (1 / (1 + d^2 / R^2), and
// nothing past 2.2 m, so the bonnet and the car outside are untouched), with a wrapped facing term (a face turned away
// keeps a quarter), most of it kept off the roof (the displays' hoods) and pale trim taking it as a dark one would,
// added to the trim's ambient light (diffuse only) before the baked AO takes it down in the creases.
// Ultra and the standard looks only (STANDARD): the Retro style's toon twins carry the hook but compile without it
// (Retro's cabins have their own floor light, style.ts uRetroFloor). Its strength is 0 except from the seat after
// dusk (PlayerCar.setCabinLight), so the garage, the menu and every outside camera draw exactly as before.
import * as THREE from 'three';
import { patch } from './car-kit';
import { EYE } from './spec';

/** the source's colour x strength (linear) and its reach R (m); the world position of the source */
export const CABIN_FILL = {
  uCabinFill: { value: new THREE.Vector4(0, 0, 0, 0.9) },
  uCabinFillAt: { value: new THREE.Vector3() },
};
/** the light at full night (strength x the warm white of the displays), and its reach */
export const CABIN_FILL_NIGHT = { color: new THREE.Color(1.0, 0.9, 0.78), strength: 3, reach: 0.9 };
// the displays sit under the dash's hoods, which keep most of their light off the roof: 0.75 of it is gone 0.45 m over the
// source (the first frames: the Vela E's pale headliner 7 -> 54 and its left pillar 7 -> 48 without it, the GT's 7 -> 12)
const CABIN_HOOD = 0.75;
// and it lifts the dark trim, not the pale: a trim's colour counts up to this much (linear; black leather is about 0.03),
// so the Vela E's beige headliner and pillars and the hypercar's white door panels don't read as under a dome lamp (the
// landscape frames, which show more of the roof: the Vela's roof and pillars a bright beige band without it)
const CABIN_CAP = 0.06;

// ------------------------------------------------------------------------------------------------ the cabin by day
// (the cockpit interiors pass, 2026-12-07; brief owner-refs/briefs/cockpit-interiors-2026-12-07.md, audit items 1, 2, 4)
// THE CABIN'S DAYLIGHT. WHY: by day and at sunset the Rossini cabins were black below the dash's lip (inside the wheel's
// lower half 2 of 255, under the wheel 3, with the road outside at 160) and looked the same at every heading: the
// cabin's trim is lit by the sky's map and the hemisphere light under a baked occlusion, and nothing stands for the
// light a real cabin is full of: the sky's through the glass, and the sun's, bounced off the dash top, the seats, the
// doors and the driver onto everything that faces into the cabin. The eye, adapted inside, reads that as a lit room.
// WHAT: two soft terms on the cabin's materials (the same hook as the night's fill: no light, pass or draw call):
//   the glass: the sky's colour, on what faces the windscreen (a squared half-Lambert about the direction up and
//     forward through it), and a broad sheen of it on smooth trim where the surface mirrors the glass (what makes
//     leather read as leather: its sheen turns with the form);
//   the roof: what a smooth trim mirrors of the sky's map is cut (by `occ`) unless its reflection leaves through the
//     windscreen or the side glass: paddles, bezels, spokes and gloss facing the driver mirror the cabin, not open sky;
//   the bounce: the sun's colour and strength by how much of it the glass lets in for the car's heading (most with
//     the sun ahead or abeam and low, least with it overhead or behind), from the side of the cabin the sun lights
//     (opposite the sun, and a little from below), wrapped so nothing it reaches is black, and stronger low down
//     (up to 1 + low times, half a metre under the gauges: the driver's lap and the seat cushions, the nearest lit
//     things to the dash's underside and the footwell, which were a featureless black at any one level).
// Both fade out 1.2-1.7 m from the cabin's source point (the bonnet, the mirrors' housings and the car outside are
// untouched), go under the square root of the baked AO (the creases stay darker, the footwell reads) and are 0 except
// from the seat (PlayerCar.setCabinLight).
// Ultra and the standard looks only (STANDARD); Retro's toon twins compile without them.
export const CABIN_DAY = {
  uCabinSky: { value: new THREE.Vector3() }, uCabinSkyDir: { value: new THREE.Vector3(0, 0.6, -0.8) },
  uCabinBounce: { value: new THREE.Vector3() }, uCabinBounceDir: { value: new THREE.Vector3(0, -0.3, 1) },
  uCabinSheen: { value: 0 }, uCabinFloor: { value: 0.035 }, uCabinAo: { value: 0.5 }, uCabinLow: { value: 0 }, uCabinOcc: { value: 0 }, uCabinRight: { value: new THREE.Vector3(1, 0, 0) },
};
/** the day terms' levels (tuned from the seat on the six cabins, the notes' table): sky x the hemisphere light's colour
 *  and strength, bounce x the sun's by how much enters plus `road` x the sky's (the lit road and bonnet through the
 *  glass, whatever the heading), the sheen's strength, and the least colour a trim counts as (linear; black leather's
 *  grain map takes it under 3 %, where it returns nothing) */
export const CABIN_DAY_LEVEL = { sky: 2.0, bounce: 0.45, road: 1.2, sheen: 0.15, floor: 0.04, ao: 0.25, low: 4, occ: 0.75, ghost: 1 };
const DAY_UNIFORMS = 'uniform vec3 uCabinSky;\nuniform vec3 uCabinSkyDir;\nuniform vec3 uCabinBounce;\nuniform vec3 uCabinBounceDir;\nuniform float uCabinSheen;\nuniform float uCabinFloor;\nuniform float uCabinAo;\nuniform float uCabinLow;\nuniform float uCabinOcc;\nuniform vec3 uCabinRight;';
const DAY_GLSL = `#ifdef STANDARD
        if ( uCabinSky.r + uCabinSky.g + uCabinSky.b + uCabinBounce.r + uCabinBounce.g + uCabinBounce.b > 0.0 ) {
          float dD0 = 1.0 - smoothstep( 1.2, 1.7, length( uCabinFillAt - vCabinW ) );
          float dD = dD0 * DAY_AO;
          if ( dD0 > 0.0 ) {
            vec3 dN = inverseTransformDirection( normal, viewMatrix );
            float dG = 0.5 + 0.5 * dot( dN, uCabinSkyDir );
            float dB = 0.6 + 0.4 * dot( dN, uCabinBounceDir );
            vec3 dE = uCabinSky * dG * dG + uCabinBounce * dB * ( 1.0 + uCabinLow * smoothstep( 0.05, 0.5, uCabinFillAt.y - vCabinW.y ) );
            reflectedLight.indirectDiffuse += dD * dE * BRDF_Lambert( max( material.diffuseColor, vec3( uCabinFloor ) ) );
            vec3 dR = reflect( - inverseTransformDirection( normalize( vViewPosition ), viewMatrix ), dN );
            float dS = pow( max( dot( dR, uCabinSkyDir ), 0.0 ), 5.0 ) * ( 1.0 - material.roughness ) * ( 1.0 - material.roughness );
            // what a smooth trim mirrors: the sky only where its reflection leaves through the glass (the windscreen, up
            // and forward; the side glass, abeam), the dark cabin elsewhere: the sky map knows no roof, and every
            // driver-facing metal and gloss part mirrored open sky as a flat blue-grey plate
            float dV = max( smoothstep( 0.15, 0.7, dot( dR, uCabinSkyDir ) ), smoothstep( 0.6, 0.92, abs( dot( dR, uCabinRight ) ) ) );
            reflectedLight.indirectSpecular *= 1.0 - uCabinOcc * dD0 * ( 1.0 - dV );
            reflectedLight.indirectSpecular += dD * uCabinSheen * dS * uCabinSky;
          }
        }
        #endif`;

// ------------------------------------------------------------------------------------------------ the street's neon
// (neon pass 5, 2026-12-23) THE SIGNS' LIGHT IN THE CABIN: three soft sources (each side window, sliding along the car as
// its signs go by, and one over the dash top), set each frame by game/anaheim/CabinNeon.ts and off (0) everywhere but
// from the seat in Anaheim after dark. On the cabin's materials and the driver's arms, on every preset (Retro's toon
// twins too: a few sums, and nothing at all while it is off). Dark trim counts as a little less dark than it is, pale
// trim and skin as less pale, so black leather shows the colour and a beige pillar isn't a lamp.
export const CABIN_NEON = {
  uCabinNeonOn: { value: 0 },
  uCabinNeon: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
  uCabinNeonAt: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
};
const NEON_PARS = 'uniform float uCabinNeonOn;\nuniform vec3 uCabinNeon[3];\nuniform vec3 uCabinNeonAt[3];';
const neonGlsl = (W: string) => `if ( uCabinNeonOn > 0.0 ) {
          vec3 nN = inverseTransformDirection( normal, viewMatrix ), nV = inverseTransformDirection( normalize( vViewPosition ), viewMatrix ), nSum = vec3( 0.0 ), nShine = vec3( 0.0 );
          for ( int i = 0; i < 3; i ++ ) {
            vec3 nL = uCabinNeonAt[ i ] - ${W};
            float nD = max( length( nL ), 1e-3 ), nK = clamp( 0.8 * dot( nN, nL / nD ) + 0.2, 0.0, 1.0 ), nF = ( 1.0 - smoothstep( 1.1, 2.0, nD ) ) / ( 1.0 + nD * nD * 2.8 );
            nSum += uCabinNeon[ i ] * nK * nF;
            nShine += uCabinNeon[ i ] * nF * pow( max( dot( nN, normalize( nL / nD + nV ) ), 0.0 ), 16.0 );
          }
          vec3 nA = clamp( material.diffuseColor, vec3( 0.03 ), vec3( 0.16 ) );
          // (half by its lightness alone: a brown sleeve under a cyan sign must show cyan, not go black)
          nA = mix( nA, vec3( dot( nA, vec3( 0.3, 0.5, 0.2 ) ) ), 0.5 );
          reflectedLight.indirectDiffuse += nSum * BRDF_Lambert( nA ) + nShine * 0.05;
        }`;

// a soft point light in the shader of the materials given it (prefix P: its uniforms u<P>Fill, u<P>FillAt, so two can sit on
// one material): [colour x strength, reach R] and its world position; nothing past 1.8R .. 2.4R. albedo: what the light
// is multiplied by (the diffuse colour; or the base colour, diffuseColor.rgb, so a rough metal returns it as well).
// hood: this much of it kept off what is above the source, fading in over 0.45 m (a binnacle's hood over the displays)
type Fill = Record<string, { value: THREE.Vector4 | THREE.Vector3 }>;
const done = new Map<string, WeakSet<THREE.Material>>();
function fill(m: THREE.Material, P: string, U: Fill, albedo = 'material.diffuseColor', hood = 0) {
  const seen = done.get(P) ?? new WeakSet<THREE.Material>(); done.set(P, seen);
  // (2026-12-23: or a copy of one that has it. The Vespera's rug is the other cars' carpet copied with its hooks, so driven after any of them it got this
  // twice, its shader didn't compile and its floor wasn't drawn)
  if (seen.has(m) || m.customProgramCacheKey().includes(`|${P}Fill`)) return;
  seen.add(m);
  // (a copy of a material that has it already carries it over with its hook: twice would not compile, and the part would not draw)
  if (m.customProgramCacheKey().includes(`|${P}Fill`)) return;
  const F = `u${P}Fill`, A = `u${P}FillAt`, W = `v${P}W`;
  patch(m, P + 'Fill', (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 ${W};`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        #ifdef USE_INSTANCING
          ${W} = ( modelMatrix * instanceMatrix * vec4( transformed, 1.0 ) ).xyz;
        #else
          ${W} = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 ${W};\nuniform vec4 ${F};\nuniform vec3 ${A};`)
      // (userData.fillWrap, picture-hands.ts: the back of a hand that lies as the owner's picture has it faces the driver, away from the display, and took a twelfth
      // of this light that the hands before it took: dark red-brown beside a white cuff at night. For it the light comes round further. Said here and not in the
      // shader, whose text for everything else stays to the letter what it was)
      .replace('#include <aomap_fragment>', `#ifdef STANDARD
        if ( ${F}.r + ${F}.g + ${F}.b > 0.0 ) {
          vec3 cL = ${A} - ${W};
          float cD = max( length( cL ), 1e-3 );
          // The broad cluster bounces some light back onto the near side of the steering rim.
          float cN = ${P === 'Cabin' ? '0.69 + 0.31' : m.userData.fillWrap ? '0.74 + 0.26' : '0.5 + 0.5'} * dot( inverseTransformDirection( normal, viewMatrix ), cL / cD );
          float cK = cN * cN / ( 1.0 + cD * cD / ( ${F}.w * ${F}.w ) ) * ( 1.0 - smoothstep( 1.8 * ${F}.w, 2.4 * ${F}.w, cD ) );
          ${hood > 0 ? `cK *= 1.0 - ${hood.toFixed(2)} * smoothstep( 0.0, 0.45, ${W}.y - ${A}.y );` : ''}
          reflectedLight.indirectDiffuse += ${F}.rgb * cK * BRDF_Lambert( ${albedo} );
        }
        #endif
        #include <aomap_fragment>`);
    // (the day terms go in after the baked AO has taken the rest down, under a softer one of their own: its square root,
    // so the footwell and the dash's underside, 0.13-0.3 in the bake, keep a third to a half of this light and read)
    if (P === 'Cabin') {
      Object.assign(sh.uniforms, CABIN_NEON);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${NEON_PARS}`)
        .replace('#include <aomap_fragment>', `${neonGlsl(W)}\n#include <aomap_fragment>`);
      Object.assign(sh.uniforms, CABIN_DAY);
      const ao = sh.fragmentShader.includes('varying float vAo') ? 'pow( clamp( vAo, 0.0, 1.0 ), uCabinAo )' : '1.0';
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${DAY_UNIFORMS}`)
        .replace('vec3 totalDiffuse =', `${DAY_GLSL.replace('DAY_AO', ao)}\n\tvec3 totalDiffuse =`);
    }
  });
}

/** give the cabin's trim the night fill: every lit, opaque material in the cockpit's group except those in `skip`
 *  (the paint: the bonnet and the door tops' paint are the outside's) */
export function cabinFill(group: THREE.Object3D, skip: Set<THREE.Material>) {
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const s = m as THREE.MeshStandardMaterial;
      if (!s.isMeshStandardMaterial || s.transparent || s.blending !== THREE.NormalBlending || skip.has(m)) continue;
      fill(m, 'Cabin', CABIN_FILL, `min( material.diffuseColor, vec3( ${CABIN_CAP.toFixed(3)} ) )`, CABIN_HOOD);
    }
  });
}

/** (2026-12-23) give every driver's hands skin, nails, rings and watch are fine work, and on the freeway after dark
 *  there was nothing to see them by (the cabin's trim had this light, the arms never did). The same source, the same hour, a share of it: dim, but every finger reads.
 *  On the realistic looks only, as the cabin's is; nothing at all by day */
export const ARMS_SHARE = 0.75;
/** (2026-12-28) ...but not from the same place. The displays' point is a hand's width in front of the RIGHT hand and off the wheel's middle: from the
 *  seat you saw that hand's dark side with its own forearm lit behind it (Kate's in the GT at 0.57 of it), as if they were two people's. What
 *  reaches the backs of a driver's hands is that light come back off the driver and the cabin: from over the wheel, in the driver's own middle,
 *  `up` and `back` of the displays (m), and `level` of it: about as bright as the brighter hand was */
export const ARMS_FROM = { up: 0.29, back: 0.4, level: 0.52 };
const ARMS_FILL = { uArmsFill: { value: new THREE.Vector4(0, 0, 0, 0.9) }, uArmsFillAt: { value: new THREE.Vector3() } };
export function armsFill(group: THREE.Object3D) {
  group.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (!m?.isMeshStandardMaterial || m.transparent) return;
    fill(m, 'Arms', ARMS_FILL, `( min( material.diffuseColor, vec3( 0.5 ) ) * ${ARMS_SHARE.toFixed(2)} )`);
    if (m.userData.bareSkin) darkSkin(m); });
}
/** (2026-12-24) DARK SKIN READS AT NIGHT. A light times the skin's own colour gives the darkest skin the least of it: Tyrone's hands were 4 to 9
 *  of 255 in the GT at night beside trim at 10 to 27. So the darker a driver's skin, the lighter it counts to this one light: up to about
 *  `to` (linear) where it is `full` or darker, less from there, and as it is from `none` up (Jordy, Leila, Kate, Danny, Jessica, Luna and Chad:
 *  nothing is added). Its own hue, creases and nails stay, it never counts as light as Jordy's, and it falls off with the display's distance and
 *  the way the skin faces, softer than the trim's, so the back of the hand and the forearm read and not only their lit edge. On every look,
 *  Retro's too (`uArmsFill` is 0 but from the seat after dusk: by day nothing at all) */
export const DARK_SKIN = { full: 0.06, none: 0.21, to: 0.074 };
const dark = new WeakSet<THREE.Material>();
function darkSkin(m: THREE.Material) {
  if (dark.has(m)) return; dark.add(m);
  const D = DARK_SKIN, f = (x: number) => x.toFixed(3), L = 'vec3( 0.2126, 0.7152, 0.0722 )';
  patch(m, 'darkSkin', (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', `if ( uArmsFill.r + uArmsFill.g + uArmsFill.b > 0.0 ) {
          float sK = 1.0 - smoothstep( ${f(D.full)}, ${f(D.none)}, dot( diffuse, ${L} ) );
          if ( sK > 0.0 ) {
            vec3 sL = uArmsFillAt - vArmsW;
            float sD = max( length( sL ), 1e-3 ), sN = 0.68 + 0.32 * dot( inverseTransformDirection( normal, viewMatrix ), sL / sD );
            float sA = max( dot( material.diffuseColor, ${L} ), 1e-3 ), sT = sqrt( sA * sA + ${f(D.to * D.to)} ) - sA;
            // (most of it in the skin's own hue; a part toward a paler brown, or so dark a red-brown lights up brick red)
            vec3 sC = mix( material.diffuseColor / sA, vec3( 1.62, 0.87, 0.5 ), 0.5 );
            reflectedLight.indirectDiffuse += uArmsFill.rgb * ( sK * sT * sN / ( 1.0 + sD * sD / ( uArmsFill.w * uArmsFill.w ) ) ) * BRDF_Lambert( sC );
          }
        }
        #include <aomap_fragment>`);
  });
}

/** give the driver's arms the street's neon (they are not the cabin's group: hands.ts, hands-blocky) */
export function armsNeon(group: THREE.Object3D) {
  const seen = done.get('Neon') ?? new WeakSet<THREE.Material>(); done.set('Neon', seen);
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (!(m as THREE.MeshStandardMaterial).isMeshStandardMaterial || m.transparent || seen.has(m)) continue;
      seen.add(m);
      patch(m, 'cabinNeon', (sh) => {
        Object.assign(sh.uniforms, CABIN_NEON);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vNeonW;')
          .replace('#include <project_vertex>', '#include <project_vertex>\n\tvNeonW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vNeonW;\n${NEON_PARS}`)
          .replace('#include <aomap_fragment>', `${neonGlsl('vNeonW')}\n#include <aomap_fragment>`);
      });
    }
  });
}

const at = new THREE.Vector3();
/** the fill for the hour from the seat: k 0 (off: day, or any view but the seat) .. 1 (full night); `cockpit` is the
 *  cockpit's group, whose userData.cabinFillAt places the source */
export function setCabinFill(k: number, cockpit?: THREE.Object3D | null) {
  const u = CABIN_FILL.uCabinFill.value, N = CABIN_FILL_NIGHT;
  const src = cockpit?.userData.cabinFillAt as THREE.Vector3 | undefined;
  if (!(k > 0) || !src || !cockpit) { u.set(0, 0, 0, N.reach); ARMS_FILL.uArmsFill.value.copy(u); return; }
  const tint = (cockpit.userData.cabinTint as THREE.Color | undefined) ?? N.color;
  u.set(tint.r * N.strength * k, tint.g * N.strength * k, tint.b * N.strength * k, N.reach);
  CABIN_FILL.uCabinFillAt.value.copy(cockpit.localToWorld(at.copy(src)));
  // (a pale cabin dims its own light, or its trim reads as under a dome lamp; the driver's arms are not pale: `armsGlow` of the usual light besides)
  const L = ARMS_FROM.level, G = ((cockpit.userData.armsGlow as number | undefined) ?? 0) * N.strength * k;
  ARMS_FILL.uArmsFill.value.set((u.x + N.color.r * G) * L, (u.y + N.color.g * G) * L, (u.z + N.color.b * G) * L, u.w);
  ARMS_FILL.uArmsFillAt.value.copy(cockpit.localToWorld(at.set(EYE.x, src.y + ARMS_FROM.up, src.z + ARMS_FROM.back)));
}

// the dash top's ghost in the windscreen (cockpit.ts 'windscreen-reflection'): its colour x this
function ghostLevel(cockpit: THREE.Object3D | null | undefined, f: number) {
  const g = cockpit?.userData.ghost as { mat: THREE.MeshBasicMaterial; base: THREE.Color } | undefined;
  if (g) g.mat.color.copy(g.base).multiplyScalar(f);
}
const dq = new THREE.Quaternion(), dqi = new THREE.Quaternion(), dv = new THREE.Vector3(), dw = new THREE.Vector3();
export interface CabinSun { dir: THREE.Vector3; color: THREE.Color; intensity: number; sky: THREE.Color; skyIntensity: number }
/** the cabin's daylight for the hour and the car's heading, from the seat: k 0 (off: night, or any view but the seat)
 *  .. 1 (day); `sun` the scene's sun (its direction, toward it, in the world) and sky (the hemisphere light's) */
export function setCabinDay(k: number, cockpit?: THREE.Object3D | null, sun?: CabinSun | null) {
  const U = CABIN_DAY, L = CABIN_DAY_LEVEL;
  const src = cockpit?.userData.cabinFillAt as THREE.Vector3 | undefined;
  if (!(k > 0) || !src || !cockpit || !sun) { U.uCabinSky.value.set(0, 0, 0); U.uCabinBounce.value.set(0, 0, 0); U.uCabinSheen.value = 0; U.uCabinOcc.value = 0; ghostLevel(cockpit, 1); return; }
  CABIN_FILL.uCabinFillAt.value.copy(cockpit.localToWorld(at.copy(src)));
  cockpit.getWorldQuaternion(dq);
  // the sun in the car's frame (x right, y up, the car faces -z)
  const s = dv.copy(sun.dir).applyQuaternion(dqi.copy(dq).invert());
  // how much of it the glass lets in: through the windscreen (its normal up and forward), or low through the side glass
  const ws = Math.max(0, s.y * 0.5 - s.z * 0.866), side = Math.abs(s.x) * (1 - Math.max(0, s.y)) * 0.8;
  const enter = Math.min(1, Math.max(ws, side)) * Math.max(0, Math.min(1, (s.y + 0.02) / 0.12));
  // (a cabin that already reads, by its pale or coloured trim and its ambient lines, takes less: cockpit.ts cabinDayK)
  const sk = sun.skyIntensity * k * ((cockpit.userData.cabinDayK as number | undefined) ?? 1);
  U.uCabinSky.value.set(sun.sky.r, sun.sky.g, sun.sky.b).multiplyScalar(sk * L.sky);
  U.uCabinBounce.value.set(sun.color.r, sun.color.g, sun.color.b).multiplyScalar(sun.intensity * enter * L.bounce * k * ((cockpit.userData.cabinDayK as number | undefined) ?? 1))
    .add(dw.set(sun.sky.r, sun.sky.g, sun.sky.b).multiplyScalar(sk * L.road));
  U.uCabinSheen.value = L.sheen; U.uCabinFloor.value = L.floor; U.uCabinAo.value = L.ao; U.uCabinLow.value = L.low; U.uCabinOcc.value = L.occ * k * ((cockpit.userData.cabinOcc as number | undefined) ?? 1);
  U.uCabinRight.value.set(1, 0, 0).applyQuaternion(dq);
  // the dash top's ghost in the glass: brighter with the sun on the dash top (through the windscreen), up to `ghost` times
  ghostLevel(cockpit, 1 + (L.ghost - 1) * Math.min(1, ws * 1.4) * Math.min(1, sun.intensity / 3) * k);
  U.uCabinSkyDir.value.set(0, 0.6, -0.8).applyQuaternion(dq).normalize();
  // the bounce comes from the side of the cabin the sun lights (opposite it), a little from below, and from behind the
  // wheel (the driver and the seats) whatever the heading
  U.uCabinBounceDir.value.set(-s.x * 0.8, -0.3, 0.5 - s.z * 0.8).normalize().applyQuaternion(dq);
}

// ------------------------------------------------------------------------------------------------ the Rovente's tail
// (the cars and cabins at night, item 2) THE TAIL LAMPS' SPILL ON THE ROVENTE'S LOWER: from the chase camera at night on
// the realistic looks its black lower, the metal grille across it and the diffuser under it went black once the
// environment map's ground went dark (freeway pass 4): a face looking back and down mirrors the night road, which is
// near black, and nothing else lights it. A car's tail lamps light the panels just under them red; the Rovente's
// chevrons now do, a red glow from a point between them, behind the tail, on the grille's mesh, the carbon lower and
// the diffuser (by their base colour: the satin grille's wires return it as a rough metal does; before the baked AO).
// The same shader light as the cabin's, with its own uniforms; 0 by day and on every other car (PlayerCar, with the
// lamps' night level), so the garage and the store's car are as sold.
export const TAIL_FILL = {
  uTailFill: { value: new THREE.Vector4(0, 0, 0, 0.4) },
  uTailFillAt: { value: new THREE.Vector3() },
};
/** the spill with the lamps on (the chevrons' red x strength), on the brakes this many times as strong, and its reach */
export const TAIL_FILL_NIGHT = { color: new THREE.Color(1.0, 0.14, 0.08), strength: 3, brake: 1.6, reach: 0.4 };
/** give these materials the tail lamps' spill (the Rovente's exterior: its grille, carbon and diffuser) */
export function tailFill(mats: (THREE.Material | undefined)[]) {
  for (const m of mats) if (m && (m as THREE.MeshStandardMaterial).isMeshStandardMaterial) fill(m, 'Tail', TAIL_FILL, 'diffuseColor.rgb');
}
/** k: the lamps' level (0 by day, 1 at night; x TAIL_FILL_NIGHT.brake on the brakes); `body` the car's exterior group,
 *  whose userData.tailFillAt places the source (none: off) */
export function setTailFill(k: number, body?: THREE.Object3D | null) {
  const u = TAIL_FILL.uTailFill.value, N = TAIL_FILL_NIGHT;
  const src = body?.userData.tailFillAt as THREE.Vector3 | undefined;
  if (!(k > 0) || !src || !body) { u.set(0, 0, 0, N.reach); return; }
  u.set(N.color.r * N.strength * k, N.color.g * N.strength * k, N.color.b * N.strength * k, N.reach);
  TAIL_FILL.uTailFillAt.value.copy(body.localToWorld(at.copy(src)));
}
