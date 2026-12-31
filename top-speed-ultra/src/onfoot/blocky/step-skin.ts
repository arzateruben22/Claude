// Chad's skin on the way out of the car and back in (owner, 2026-12-28, of his hand on the sill: "Hand need tone fixed").
// At the wheel the cabin's shade and the sun through the glass light his hand. Out over the sill the whole open sky does, and
// that bright grey-blue light washed the same skin out: pale pink, (214, 178, 155) by day where his face, a step away, is a warm
// tan, (173, 121, 98). Here, by `out` (0 seated .. 1 out of the seat):
//   - its colour comes from the skin itself and not from the light's, a little deeper and warmer;
//   - strong light is held back and weak light brought up a little, as on the face: by day, at sunset and by night it stays the same warm tan;
//   - the sides of the fingers, turned away from you, lie in a little shade, so four fingers side by side read as four.
// It works on the light that falls on whatever hand is drawn: nothing here knows its shape.
import * as THREE from 'three';
import { patch } from '../../preview/car-kit';

/** how much of the light's own colour is taken out; the light at which the hand has half its brightness, and the most it can have; how much
 *  deeper the skin is, and a little less pink (the owner's pictures of it, 13-exit-hands, 2026-12-28); the shade between the fingers */
const OWN = 0.95, HALF = 0.06, MOST = 0.24, DEEP = 0.8, HUE = [1, 1.08, 0.95], SHADE = 0.5;
const f = (x: number) => x.toFixed(2);

export function stepSkin(m: THREE.Material, out: { value: number }) {
  patch(m, 'stepSkin', (sh) => {
    sh.uniforms.uStepSkin = out;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uStepSkin;')
      .replace('#include <opaque_fragment>', `if ( uStepSkin > 0.0 ) {
  const vec3 seen = vec3( 0.2126, 0.7152, 0.0722 );
  float lit = dot( outgoingLight, seen ), held = lit / ( lit + ${f(HALF)} );
  vec3 own = pow( max( diffuseColor.rgb, vec3( 0.0 ) ), vec3( ${f(1 + DEEP)} ) ) * vec3( ${HUE.map(f).join(', ')} );
  own *= ${f(MOST)} * held / max( dot( own, seen ), 0.001 );
  own *= mix( ${f(1 - SHADE)}, 1.0, smoothstep( 0.1, 0.8, dot( normalize( normal ), normalize( vViewPosition ) ) ) );
  outgoingLight = mix( outgoingLight, own, ${f(OWN)} * uStepSkin );
}
#include <opaque_fragment>`);
  });
}

/** one of his long sleeves in the cloth's mesh: its points, the elbow, the forearm's way and length, the upper arm's */
/** (`was`: the block style's forearm sleeve against this one at the wheel, where this one is wider there: picture-arms.ts. Out of the seat both are the same sleeve) */
export interface Sleeve { from: number; to: number; e: THREE.Vector3; f: THREE.Vector3; l: number; u: THREE.Vector3; m: number; was?: number }
/** how much wider the sleeve is out of the seat: at the cuff, at the elbow, at the shoulder (owner, 2026-12-28: "Chads arms look skinny").
 *  At the wheel it is slim so that it leaves the dials to be read; on the sill there is nothing to read behind it */
const CUFF = 1.28, ELBOW = 1.7, SHOULDER = 1.4;

/** where each of the sleeves' points goes, from where the wheel has it (0 for everything else in the mesh: the watch) */
export function fuller(M: { pos: number[]; bone: number[]; verts: number }, list: Sleeve[]) {
  const A = new Float32Array(M.verts * 3), p = new THREE.Vector3();
  for (const s of list) for (let v = s.from; v < s.to; v++) {
    const fore = M.bone[v] % 3 === 1, way = fore ? s.f : s.u; p.fromArray(M.pos, v * 3).sub(s.e);
    const t = p.dot(way), k = Math.min(1, Math.max(0, fore ? t / s.l : -t / s.m)); p.addScaledVector(way, -t);
    p.multiplyScalar((ELBOW + ((fore ? CUFF : SHOULDER) - ELBOW) * k) * (fore ? s.was ?? 1 : 1) - 1).toArray(A, v * 3);
  }
  return new THREE.BufferAttribute(A, 3);
}
export function fullSleeve(m: THREE.Material, out: { value: number }) {
  patch(m, 'fullSleeve', (sh) => {
    sh.uniforms.uFull = out;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aFull;\nuniform float uFull;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += aFull * uFull;');
  });
}

/** the wrist under his watch: skin from the hand up into the sleeve (the hand's own stops in a notch there, which the slim cuff
 *  at the wheel covers). At the wheel it lies folded on the arm's middle line, nothing to see; out of the seat it fills the band */
const WRIST = 1.06;
export function foldIn(M: { pos: number[]; verts: number }, from: number, e: THREE.Vector3, way: THREE.Vector3, out: number[][]) {
  const p = new THREE.Vector3(), c = new THREE.Vector3();
  for (let v = from; v < M.verts; v++) {
    p.fromArray(M.pos, v * 3); c.copy(e).addScaledVector(way, p.clone().sub(e).dot(way));
    out.push([v, ...p.sub(c).multiplyScalar(WRIST).toArray()]); c.toArray(M.pos, v * 3);
  }
}
export function unfold(M: { verts: number }, list: number[][]) {
  const A = new Float32Array(M.verts * 3); for (const [v, x, y, z] of list) A.set([x, y, z], v * 3);
  return new THREE.BufferAttribute(A, 3);
}
