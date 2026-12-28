// One broken pixel in a frame (no number, or endless light: a glint the half-float target can't hold) and the glow's blur spread
// it over everything within its reach: a black block over half the picture for one frame, on foot beside the open door
// (2026-12-28; under the step's old grey it was a grey block). What goes into the glow is a number, or nothing.
// And no more than 32 times white: at 1000 one endless pixel, blurred down to the smallest of the glow's pictures (1/32 of the
// width and height, about a thousand pixels to one), was still a white flash over half the picture (Vega & Vinnie's by night).
import type { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

const READ = 'vec4 texel = texture2D( tDiffuse, vUv );';
export function guardGlow(pass: UnrealBloomPass) {
  const m = pass.materialHighPassFilter;
  m.fragmentShader = m.fragmentShader.replace(READ, READ + ' if ( any( isnan( texel ) ) ) texel = vec4( 0.0 ); texel = min( texel, vec4( 32.0 ) );');
  m.needsUpdate = true;
}
