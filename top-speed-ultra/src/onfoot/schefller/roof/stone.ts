// The deck's paving: pale stone slabs, 1.2 by 0.6 m in a running bond, drawn by the shader (no texture, so no memory).
// Each slab has a shade of its own and a fine joint that fades before it can shimmer. It takes the page's lights and
// night glow like every other surface, and Low's Retro look carries it over (lot57/retro.ts keeps a patch like this).
import * as THREE from 'three';
import { glowify } from '../../lot57/mats';

/** how far the light has gone to low amber (0 to 1; water.ts sets it with the pools'): the stone keeps its pale rose-grey */
export const AMBER = { value: 0 };
/** `plain`: no grain in the stone (Low's few colour steps would turn it into speckle) */
export function slabs(plain: boolean): THREE.MeshStandardMaterial {
  const m = glowify(new THREE.MeshStandardMaterial({ name: 'roof-slabs', vertexColors: true, roughness: 0.78 })), glow = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    glow.call(m, sh, r); sh.uniforms.uAmber = AMBER;
    // (the batch's uv is in metres: Batch(1))
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSlab;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSlab = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vSlab; uniform float uAmber;
float slabHash( vec2 p ) { p = fract( p * vec2( 123.34, 345.45 ) ); p += dot( p, p + 34.345 ); return fract( p.x * p.y ); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec2 g = vSlab / vec2( 1.2, 0.6 ); g.x += 0.5 * mod( floor( g.y ), 2.0 );
  vec2 id = floor( g ), w = fwidth( vSlab ), e = ( 0.5 - abs( fract( g ) - 0.5 ) ) * vec2( 1.2, 0.6 );
  float far = clamp( 1.0 - max( w.x, w.y ) * 9.0, 0.0, 1.0 );
  float joint = 1.0 - min( smoothstep( 0.004, 0.012 + w.x, e.x ), smoothstep( 0.004, 0.012 + w.y, e.y ) );
  float grain = ${plain ? '0.0' : 'slabHash( floor( vSlab * 28.0 ) ) - 0.5'};
  diffuseColor.rgb *= ( ${plain ? '0.97 + 0.06' : '0.93 + 0.14'} * slabHash( id + 3.7 ) ) * ( 1.0 + 0.05 * grain * far ) * ( 1.0 - 0.42 * joint * far );
  diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( ${plain ? '0.42, 0.58, 1.3' : '0.86, 1.1, 1.75'} ), uAmber );
}`);
  };
  m.customProgramCacheKey = () => (plain ? 'roof-slabs-plain' : 'roof-slabs');
  return m;
}
