// The driver seen from outside through a clear canopy, gone or here over a few tenths of a second instead of in one frame
// (Get out and Drive on from the chase camera). Dots of the screen are left out in an even pattern, so nothing has to be
// sorted against the glass round it, no new pass, no new draw.
import type * as THREE from 'three';
import { patch } from '../../preview/car-kit';

/** how much of the driver is here: 1 all of them, 0 nobody */
export const DISSOLVE = { value: 1 };
const done = new WeakSet<THREE.Material>();
export function dissolvable(root: THREE.Object3D) {
  root.traverse((o) => { for (const m of [(o as THREE.Mesh).material ?? []].flat() as THREE.Material[]) {
    if (done.has(m)) continue; done.add(m);
    patch(m, 'dissolve', (sh) => {
      sh.uniforms.uHere = DISSOLVE;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uHere;
float hereAt( vec2 p ) { p = mod( floor( p ), 4.0 ); vec2 a = mod( p, 2.0 ), b = floor( p * 0.5 ); return ( 4.0 * mod( 2.0 * a.x + 3.0 * a.y, 4.0 ) + mod( 2.0 * b.x + 3.0 * b.y, 4.0 ) + 0.5 ) / 16.0; }`)
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif ( uHere < 1.0 && hereAt( gl_FragCoord.xy ) >= uHere ) discard;');
    });
  } });
}
