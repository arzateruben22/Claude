// The traffic's look close up on the realistic tiers (2026-12-23). Shading only: no triangles, textures or draws.
//
// The cars' paint and glass take the reflection probe, and the probe is drawn from YOUR car: what lies under it is your
// own shadow and dark asphalt. Every other car took that for the ground beside it, so whatever faced the road or leaned
// back toward you (a tailgate, a bumper, the lower doors) was black by day, white cars too. `bounce` gives the ground
// back: light from below is never less than a road's share of what the same map holds overhead. It is read from the
// map, so it follows the hour, is gone under a deck and leaves the neon's colours alone after dark.
//
// `glass`: the windows' reflectance. A near-black metal reflects about 1 % of what faces it; two faces of glass, 8 %.
// `crown`: the nose and the tail are flat caps; their light is worked out as if they were pressed panels, a little crowned,
// so the top takes the sky, the foot the road and the sides what stands beside them.
// `lines`: the tail's own shut lines (the boot lid or tailgate over the bumper), as the doors have theirs.
//
// Everything here stands behind STANDARD, or in a chunk only the physical shader has: Retro's toon twins (render/style.ts)
// are drawn as they were.
import * as THREE from 'three';
import { patch } from '../../preview/car-kit';

export const BOUNCE = `#include <lights_fragment_maps>
#if defined( STANDARD ) && defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV ) && defined( RE_IndirectSpecular )
  {
    vec3 upV = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
    vec3 ground = getIBLIrradiance( upV ) * 0.46;
    iblIrradiance = max( iblIrradiance, ground * ( 0.55 - 0.45 * dot( geometryNormal, upV ) ) );
    float dn = smoothstep( 0.12, -0.2, dot( reflect( - geometryViewDir, geometryNormal ), upV ) );
    radiance = max( radiance, ground * RECIPROCAL_PI * dn );
    #ifdef USE_CLEARCOAT
      dn = smoothstep( 0.04, -0.2, dot( reflect( - geometryViewDir, geometryClearcoatNormal ), upV ) );
      clearcoatRadiance = max( clearcoatRadiance, ground * RECIPROCAL_PI * dn );
    #endif
  }
#endif`;

export function roadShade(m: THREE.Material, o: { glass?: boolean; body?: boolean } = {}) {
  // (the paint is kept for the page's life, car-mats.ts: a second Traffic gets the same one, already done)
  if (m.userData.roadShade) return m;
  m.userData.roadShade = true;
  return patch(m, 'road-shade' + (o.glass ? '+glass' : '') + (o.body ? '+body' : ''), (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_maps>', BOUNCE);
    if (o.glass) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      material.specularColor = max( material.specularColor, vec3( 0.082, 0.088, 0.092 ) );`);
    // (the paint's own varyings: vOP and vON, the car's frame, z back)
    if (!o.body) return;
    // (two faces of lacquer over the flake: a dark car is read by what it mirrors)
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      material.clearcoatF0 = vec3( 0.06 );`);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCrown;')
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
      vCrown = abs( objectNormal.z ) > 0.95 ? vec3( position.x * 0.3, clamp( position.y - 0.72, - 0.5, 0.5 ) * 0.9, 0.0 ) : vec3( 0.0 );
      #ifdef USE_INSTANCING
      vCrown = mat3( instanceMatrix ) * vCrown;
      #endif
      vCrown = normalMatrix * vCrown;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCrown;')
      .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
      #ifdef USE_CLEARCOAT
      normal = normalize( normal + vCrown ); clearcoatNormal = normalize( clearcoatNormal + vCrown );
      #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      #ifdef STANDARD
      diffuseColor.rgb = max( diffuseColor.rgb, vec3( 0.016, 0.0165, 0.018 ) );   // (black paint is charcoal in the open air)
      vec2 tw = fwidth( vOP.xy ) * 0.7 + 1e-5;
      if ( vON.z > 0.7 ) {
        vec2 td = vec2( abs( abs( vOP.x ) - 0.66 ), abs( vOP.y - 0.6 ) );
        // a gap 9 mm wide, kept as faint as it is thin once it is under a pixel
        vec2 tl = ( 1.0 - smoothstep( vec2( 0.0045 ), vec2( 0.0045 ) + tw, td ) ) * min( vec2( 1.0 ), 0.009 / tw );
        float gap = max( tl.x * step( 0.6, vOP.y ), tl.y * step( abs( vOP.x ), 0.86 ) );
        diffuseColor.rgb *= 1.0 - 0.8 * gap;
      }
      #endif`);
  });
}

/** the wheel's face: five twin spokes over a dark barrel, a rim lip and a hub, where the vertex colours make a pale disc
 *  (the wheel's own frame: x along the axle, a radius of 1) */
export function wheelShade(m: THREE.Material) {
  return patch(m, 'road-wheel', (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWh;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWh = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWh;').replace('#include <color_fragment>', `#include <color_fragment>
      #ifdef STANDARD
      if ( abs( vWh.x ) > 0.111 ) {
        float r = length( vWh.yz ), w = fwidth( r ) * 0.7 + 1e-4;
        vec2 u = vWh.yz / max( r, 1e-3 );
        // cos( 5 a ), without the seam an angle has
        float c2 = u.x * u.x, c5 = u.x * ( 16.0 * c2 * c2 - 20.0 * c2 + 5.0 );
        float e = clamp( w * 6.0 / max( r, 0.1 ), 0.08, 1.2 );
        float spoke = smoothstep( 0.1 - e, 0.1 + e, c5 ) * ( 1.0 - 0.45 * smoothstep( 0.9 - e, 0.9 + e, c5 ) );
        float lip = smoothstep( 0.585 - w, 0.585 + w, r ), hub = 1.0 - smoothstep( 0.15 - w, 0.15 + w, r );
        diffuseColor.rgb = mix( vec3( 0.045 ), vec3( 0.5, 0.51, 0.53 ), max( max( spoke, lip ), hub ) );
      }
      #endif`);
  });
}
/** the lamps on the realistic tiers (uLampReal; Retro's stay as they were): ribs in the lens, about their own mean, gone
 *  before they are under a pixel; and the night glow a hot core in a soft halo, where a straight fall to the rim drew a
 *  ball. vLens: x along the car's width, and how near the glow's middle (1 there, 0 at the rim) */
export function lampShade(sh: { vertexShader: string; fragmentShader: string; uniforms: Record<string, { value: unknown }> }, real: { value: number }) {
  sh.uniforms.uLampReal = real;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLens;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLens = vec2( position.x, step( 0.01, color.r ) );');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vLens;\nuniform float uLampReal;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      vec2 lampW = fwidth( vLens );
      // (a glow far off is a few pixels: its old fall there, so a car is seen from as far as it was)
      float lampK = vColor.a > 0.5 ? 1.0 + 0.32 * cos( vLens.x * 157.0 ) * ( 1.0 - smoothstep( 0.008, 0.02, lampW.x ) )
        : mix( 0.26 + 2.4 * vLens.y * vLens.y * vLens.y, 1.0, smoothstep( 0.07, 0.24, lampW.y ) );
      // (Retro: close to, a small bright middle and a soft edge, or the glow is a pale slab with eight corners over the car's whole nose)
      float lampR = vColor.a > 0.5 ? 1.0 : mix( 0.06 + 0.8 * vLens.y * vLens.y, 1.0, smoothstep( 0.07, 0.24, lampW.y ) );
      diffuseColor.rgb *= mix( lampR, lampK, uLampReal );`);
}
