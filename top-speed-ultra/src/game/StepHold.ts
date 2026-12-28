// The step out of the car and back in: one soft change of light between the two scenes (2026-12-27).
// Both draw the same place from the same point at the swap, but not in the same light: the asphalt and the open cabin beside
// you jumped a shade by day, and at night went from the street's blue to near black in one frame. (A grey lift over both used to
// hide it, and was itself seen.) So the last picture of the one stays over the first pictures of the other and lets go within
// HOLD seconds, in the last pass each of them has anyway (no program of its own). One texture of one frame, for that long.
// The view turns and moves on under it at once, so the held picture is drawn as seen from where the eye is now (laid on the
// ground beside the car, or far off above the horizon): held flat to the screen it hung over the car as a double exposure.
// (2026-12-28) Retro too, since its lift is no grey veil any more: that had hidden the same difference there.
import { LinearFilter, Matrix3, Matrix4, MirroredRepeatWrapping, Texture, Vector3, type PerspectiveCamera, type WebGLRenderer } from 'three';

const HOLD = 0.09;   // (at 0.2 s the car, nearer than the plane, still showed a second edge by day; at 0.12 for a frame or two, the door and its mirror twice)
/** where the first picture after the change starts: a sixtieth of a second in. From nought it was the last picture once more,
 *  a frame that stood still (tests/anaheim-park.mjs, 'repeated image') */
const FIRST = 1 / 60;
/** the plane the held picture lies on, under the eye: between the ground (about 1.25 m) and the sill of the open door */
const PLANE = 1.1;
export const STEP_HOLD_GLSL = `uniform sampler2D uHold; uniform float uHoldK; uniform mat3 uHoldA; uniform vec3 uHoldB; uniform vec3 uHoldN;
vec3 stepHold( vec3 c, vec2 at ) {
  if ( uHoldK <= 0.0 ) return c;
  vec3 u = vec3( at, 1.0 ), q = uHoldA * u + uHoldB * max( 0.0, - dot( uHoldN, u ) );
  if ( q.z <= 0.0 ) return c;
  vec2 p = q.xy / q.z, off = max( vec2( 0.0 ), abs( p - 0.5 ) - 0.5 );
  return mix( c, texture2D( uHold, p ).rgb, uHoldK * ( 1.0 - smoothstep( 0.0, 0.06, max( off.x, off.y ) ) ) );
}`;
/** after everything else in a last pass, in display colour; `c` the pass's colour */
export const stepHoldMix = (c: string) => `${c} = stepHold( ${c}, vUv );`;

type Side = 'drive' | 'walk';
/** (uv, 1) to a direction before the camera, and back */
const rays = (cam: PerspectiveCamera, m: Matrix3) => { const e = cam.projectionMatrixInverse.elements; return m.set(2 * e[0], 0, e[12] - e[0], 0, 2 * e[5], e[13] - e[5], 0, 0, -1); };
const turn = new Matrix4(), a = new Matrix3(), b = new Matrix3(), eye = new Vector3();
const from = { k: new Matrix3(), at: new Vector3(), set: false };
export const STEP_HOLD = {
  map: null as Texture | null, side: 'walk' as Side, t: 0,
  /** each scene's own renderer, while it is there (two contexts: a texture belongs to one) */
  into: { drive: null, walk: null } as Record<Side, WebGLRenderer | null>,
  /** worn by both last passes; aim() sets them before each scene's draw */
  uniforms: { uHold: { value: null as Texture | null }, uHoldK: { value: 0 }, uHoldA: { value: new Matrix3() }, uHoldB: { value: new Vector3() }, uHoldN: { value: new Vector3() } },
  /** right after a scene's last draw, in the same tick (its canvas still has the picture): kept for `side`'s first frames.
   *  The canvas goes straight into the other context's texture on the graphics card: nothing is read back */
  take(canvas: HTMLCanvasElement, side: Side) {
    if (this.map && this.side === side) return;
    this.clear();
    const r = this.into[side]; if (!r) return;
    const map = new Texture(canvas);
    map.generateMipmaps = false; map.minFilter = map.magFilter = LinearFilter; map.wrapS = map.wrapT = MirroredRepeatWrapping;   // (past its border: more of the same ground, without streaks)
    map.needsUpdate = true;
    r.initTexture(map);
    this.map = map; this.side = side; this.t = FIRST; from.set = false;
  },
  /** `side` is about to draw its first picture under the held one */
  starts(side: Side) { return !!this.map && side === this.side && !from.set; },
  /** the pose the held picture was taken from, in `side`'s own world: the turn and the way since are measured from there */
  taken(cam: PerspectiveCamera) {
    cam.updateMatrixWorld(); from.set = true; from.at.setFromMatrixPosition(cam.matrixWorld);
    from.k.setFromMatrix4(turn.extractRotation(cam.matrixWorld)).multiply(rays(cam, b)).invert();
  },
  /** before each draw of `side`: the held picture's share, and where each of its points lies now. Unless taken() has said
   *  otherwise its first frame stands at the pose the picture was taken from */
  aim(side: Side, cam: PerspectiveCamera) {
    const u = this.uniforms, on = this.map && side === this.side;
    u.uHold.value = on ? this.map : null;
    if (!on) { u.uHoldK.value = 0; return; }
    const x = Math.min(1, this.t / HOLD); u.uHoldK.value = (1 - x) ** 1.5;   // (most of it goes at once: what is left while the view turns on would show double)
    cam.updateMatrixWorld(); eye.setFromMatrixPosition(cam.matrixWorld);
    a.setFromMatrix4(turn.extractRotation(cam.matrixWorld)).multiply(rays(cam, b));      // (uv, 1) to a direction in the world
    if (this.starts(side)) { from.set = true; from.k.copy(a).invert(); from.at.copy(eye); }
    const e = a.elements; u.uHoldN.value.set(e[1], e[4], e[7]);
    u.uHoldA.value.multiplyMatrices(from.k, a); u.uHoldB.value.copy(eye).sub(from.at).divideScalar(PLANE).applyMatrix3(from.k);
  },
  /** after each frame `side` has drawn */
  shown(side: Side, dt: number) { if (!this.map || side !== this.side) return; this.t += Math.min(1 / 16, Math.max(1 / 144, dt)); if (this.t >= HOLD) this.clear(); },
  clear() { this.map?.dispose(); this.map = null; this.uniforms.uHold.value = null; this.uniforms.uHoldK.value = 0; },
  /** a scene goes: its renderer with it */
  leave(side: Side, r: WebGLRenderer) { if (this.into[side] !== r) return; if (this.side === side) this.clear(); this.into[side] = null; },
};
