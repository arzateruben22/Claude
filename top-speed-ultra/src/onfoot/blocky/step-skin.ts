// Chad's skin on the way out of the car and back in (owner, 2026-12-28, of his hand on the sill: "Hand need tone fixed").
// At the wheel the cabin's shade and the sun through the glass light his hand. Out over the sill the whole open sky does, and
// that bright grey-blue light washed the same skin out: pale pink, (214, 178, 155) by day where his face, a step away, is a warm
// tan, (173, 121, 98). Here, by `out` (0 seated .. 1 out of the seat):
//   - its colour comes from the skin itself and not from the light's, a little deeper where the light is strong;
//   - strong light is held back and weak light brought up a little, as on the face: by day, at sunset and by night it stays near the face's tone;
//   - the sides of the fingers, turned away from you, lie in a little shade, so four fingers side by side read as four.
// It works on the light that falls on whatever hand is drawn: nothing here knows its shape.
import * as THREE from 'three';
import { patch } from '../../preview/car-kit';

/** how much of the light's own colour is taken out; the light at which the hand has half its brightness, and the most it can have; how much
 *  deeper the skin is there; the shade between the fingers */
const OWN = 0.95, HALF = 0.08, MOST = 0.19, DEEP = 0.65, SHADE = 0.5;
const f = (x: number) => x.toFixed(2);

export function stepSkin(m: THREE.Material, out: { value: number }) {
  patch(m, 'stepSkin', (sh) => {
    sh.uniforms.uStepSkin = out;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uStepSkin;')
      .replace('#include <opaque_fragment>', `if ( uStepSkin > 0.0 ) {
  const vec3 seen = vec3( 0.2126, 0.7152, 0.0722 );
  float lit = dot( outgoingLight, seen ), held = lit / ( lit + ${f(HALF)} );
  vec3 own = pow( max( diffuseColor.rgb, vec3( 0.0 ) ), vec3( 1.0 + ${f(DEEP)} * held ) );
  own *= ${f(MOST)} * held / max( dot( own, seen ), 0.001 );
  own *= mix( ${f(1 - SHADE)}, 1.0, smoothstep( 0.1, 0.8, dot( normalize( normal ), normalize( vViewPosition ) ) ) );
  outgoingLight = mix( outgoingLight, own, ${f(OWN)} * uStepSkin );
}
#include <opaque_fragment>`);
  });
}
