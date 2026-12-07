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
// keeps a quarter), added to the trim's ambient light (diffuse only) before the baked AO takes it down in the creases.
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

const done = new WeakSet<THREE.Material>();
function fill(m: THREE.Material) {
  if (done.has(m)) return;
  done.add(m);
  patch(m, 'cabinFill', (sh) => {
    Object.assign(sh.uniforms, CABIN_FILL);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCabW;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        #ifdef USE_INSTANCING
          vCabW = ( modelMatrix * instanceMatrix * vec4( transformed, 1.0 ) ).xyz;
        #else
          vCabW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCabW;\nuniform vec4 uCabinFill;\nuniform vec3 uCabinFillAt;')
      .replace('#include <aomap_fragment>', `#ifdef STANDARD
        if ( uCabinFill.r + uCabinFill.g + uCabinFill.b > 0.0 ) {
          vec3 cL = uCabinFillAt - vCabW;
          float cD = max( length( cL ), 1e-3 );
          float cN = 0.5 + 0.5 * dot( inverseTransformDirection( normal, viewMatrix ), cL / cD );
          float cK = cN * cN / ( 1.0 + cD * cD / ( uCabinFill.w * uCabinFill.w ) ) * ( 1.0 - smoothstep( 1.6, 2.2, cD ) );
          reflectedLight.indirectDiffuse += uCabinFill.rgb * cK * BRDF_Lambert( material.diffuseColor );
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
      fill(m);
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
