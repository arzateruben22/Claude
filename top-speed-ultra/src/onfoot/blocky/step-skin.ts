// Chad's skin on the way out of the car and back in (owner, 2026-12-28, of his hand on the sill: "Hand need tone fixed").
// At the wheel his hand is lit by the sun through the glass and keeps its warmth. Out over the sill only the open sky lights
// it, and that grey-blue light took the warmth out of the same skin: pale pink. Here it keeps the light it is in, as bright
// and as dark as it falls, and takes its colour from the skin itself again, by `out` (0 seated .. 1 out of the seat).
import * as THREE from 'three';
import { patch } from '../../preview/car-kit';

/** how much of the skin's own colour comes back, out of the seat */
const OWN = 0.85;

export function stepSkin(m: THREE.Material, out: { value: number }) {
  patch(m, 'stepSkin', (sh) => {
    sh.uniforms.uStepSkin = out;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uStepSkin;')
      .replace('#include <opaque_fragment>', `{
  const vec3 seen = vec3( 0.2126, 0.7152, 0.0722 );
  outgoingLight = mix( outgoingLight, diffuseColor.rgb * dot( outgoingLight, seen ) / max( dot( diffuseColor.rgb, seen ), 0.001 ), ${OWN.toFixed(2)} * uStepSkin );
}
#include <opaque_fragment>`);
  });
}
