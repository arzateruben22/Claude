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

// a soft point light in the shader of the materials given it (prefix P: its uniforms u<P>Fill, u<P>FillAt, so two can sit on
// one material): [colour x strength, reach R] and its world position; nothing past 1.8R .. 2.4R. albedo: what the light
// is multiplied by (the diffuse colour; or the base colour, diffuseColor.rgb, so a rough metal returns it as well).
// hood: this much of it kept off what is above the source, fading in over 0.45 m (a binnacle's hood over the displays)
type Fill = Record<string, { value: THREE.Vector4 | THREE.Vector3 }>;
const done = new Map<string, WeakSet<THREE.Material>>();
function fill(m: THREE.Material, P: string, U: Fill, albedo = 'material.diffuseColor', hood = 0) {
  const seen = done.get(P) ?? new WeakSet<THREE.Material>(); done.set(P, seen);
  if (seen.has(m)) return;
  seen.add(m);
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
      .replace('#include <aomap_fragment>', `#ifdef STANDARD
        if ( ${F}.r + ${F}.g + ${F}.b > 0.0 ) {
          vec3 cL = ${A} - ${W};
          float cD = max( length( cL ), 1e-3 );
          float cN = 0.5 + 0.5 * dot( inverseTransformDirection( normal, viewMatrix ), cL / cD );
          float cK = cN * cN / ( 1.0 + cD * cD / ( ${F}.w * ${F}.w ) ) * ( 1.0 - smoothstep( 1.8 * ${F}.w, 2.4 * ${F}.w, cD ) );
          ${hood > 0 ? `cK *= 1.0 - ${hood.toFixed(2)} * smoothstep( 0.0, 0.45, ${W}.y - ${A}.y );` : ''}
          reflectedLight.indirectDiffuse += ${F}.rgb * cK * BRDF_Lambert( ${albedo} );
        }
        #endif
        #include <aomap_fragment>`);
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

const at = new THREE.Vector3();
/** the fill for the hour from the seat: k 0 (off: day, or any view but the seat) .. 1 (full night); `cockpit` is the
 *  cockpit's group, whose userData.cabinFillAt places the source */
export function setCabinFill(k: number, cockpit?: THREE.Object3D | null) {
  const u = CABIN_FILL.uCabinFill.value, N = CABIN_FILL_NIGHT;
  const src = cockpit?.userData.cabinFillAt as THREE.Vector3 | undefined;
  if (!(k > 0) || !src || !cockpit) { u.set(0, 0, 0, N.reach); return; }
  u.set(N.color.r * N.strength * k, N.color.g * N.strength * k, N.color.b * N.strength * k, N.reach);
  CABIN_FILL.uCabinFillAt.value.copy(cockpit.localToWorld(at.copy(src)));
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
