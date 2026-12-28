// The middle mirror where it has no live picture of its own (phones, Low and Medium: preview/cockpit.ts 'env'). Its glass
// was dark chrome that mirrored the dark cabin, so from the seat it was a black strip. It shows, on that same face:
//   - while the game's own rear view is on the screen (Pursuit), that picture, turned over as a mirror turns it. It is
//     copied off the finished frame, every other frame: nothing of the scene is drawn a second time;
//   - otherwise a dim sky and road, 128 x 32, painted again only when the hour or the weather has moved on.
// One material and one program, made with the cockpit; one draw call, as before. The live mirrors (a computer on High and
// Ultra) are preview/car-mirror.ts and have nothing to do with this.
import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../util';

const W = 128, H = 32, DIM = 0.55;                // the painted picture's size; how much of the view a dimming mirror gives back
const HOLD = 0.35;                               // s the copied view stays once the rear view is off the screen

/** the hour's colours, linear: the haze at the horizon and the sky over it; day 0 night .. 1 */
/** `lot`: 1 where the car stands in a car park and no road runs away behind it (Ultra asks; elsewhere it stays unset) */
export interface RearLight { haze: THREE.Color; sky: THREE.Color; day: number; wet: number; lot?: number }

export class CabinMirror {
  private readonly px = new Uint8Array(W * H * 4);
  private readonly still = new THREE.DataTexture(this.px, W, H);
  private live: THREE.FramebufferTexture | null = null;
  private readonly screen = { value: 0 };
  private readonly at = new THREE.Vector2();
  private readonly was = new Int16Array(7).fill(-1); private seen = 0; private idle = 0; private odd = false;
  private readonly c = new THREE.Color(); private readonly haze = new THREE.Color(); private readonly high = new THREE.Color(); private readonly line = new THREE.Color();
  /** (tests) pictures painted and copied */
  painted = 0; copied = 0;
  readonly material = new THREE.MeshBasicMaterial({ name: 'cabin-mirror', map: this.still, fog: false });

  constructor() {
    this.still.colorSpace = THREE.NoColorSpace;  // (its square root is stored: the shader squares it, so the night's dark steps are fine ones)
    this.still.minFilter = this.still.magFilter = THREE.LinearFilter;
    this.material.onBeforeCompile = (sh) => {
      sh.uniforms.uScreen = this.screen;
      // the copied view is as the screen shows it: back to light, and turned over left for right, its middle band
      sh.fragmentShader = 'uniform float uScreen;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
        vec2 mUv = mix( vMapUv, vec2( 1.0 - vMapUv.x, 0.2 + 0.6 * vMapUv.y ), uScreen );
        vec3 mC = texture2D( map, mUv ).rgb;
        vec2 mE = abs( vMapUv - 0.5 ) * 2.0;
        diffuseColor.rgb *= mix( mC * mC, pow( mC, vec3( 2.2 ) ) * 1.1, uScreen ) * ( 1.0 - 0.3 * smoothstep( 0.8, 1.0, max( mE.x, mE.y ) ) );`);
    };
    this.material.customProgramCacheKey = () => 'cabin-mirror';
    this.paint({ haze: new THREE.Color(0.4, 0.5, 0.65), sky: new THREE.Color(0.03, 0.16, 0.5), day: 1, wet: 0 });
  }

  /** put it on a cockpit's middle mirror, wherever that car has it; false if there is none (or it is a live one) */
  fit(cockpit: THREE.Object3D): boolean {
    const mesh = cockpit.getObjectByName('mirrorDim') as THREE.Mesh | undefined;
    if (!mesh?.isMesh) return false;
    // the picture upright on the glass, left for the driver's left: measured from the face itself, as each car's is another shape
    const g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, n = new THREE.Vector3(), v = new THREE.Vector3();
    for (let i = 0; i < N.count; i++) if (v.fromBufferAttribute(N, i).z > 0.5) n.add(v);      // (its front: the glass faces back, to the driver)
    n.normalize();
    const x = new THREE.Vector3(0, 1, 0).cross(n).normalize(), y = n.clone().cross(x), uv = new Float32Array(P.count * 2);
    const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); [v.dot(x), v.dot(y)].forEach((a, k) => { uv[2 * i + k] = a; lo[k] = Math.min(lo[k], a); hi[k] = Math.max(hi[k], a); }); }
    for (let i = 0; i < uv.length; i++) uv[i] = (uv[i] - lo[i & 1]) / Math.max(1e-6, hi[i & 1] - lo[i & 1]);
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    mesh.material = this.material;
    return true;
  }

  /** each frame from the seat, before the picture is drawn */
  update(l: RearLight) {
    // (by the clock, not by frames from the seat: nobody asks while the menu or the chase view is up, and the last chase then stood in it
    // for the first third of a second of the next drive; and never on the first frame after a copy, which is what Resume draws)
    if (this.screen.value && this.idle++ > 0 && performance.now() - this.seen > HOLD * 1000) { this.screen.value = 0; this.material.map = this.still; }
    if (this.screen.value) return;
    // (the six numbers it is painted from, compared as they are: nothing is made on a frame that changes nothing)
    const w = this.was; let same = true;
    for (let i = 0; i < 7; i++) { const n = i === 0 ? l.haze.r : i === 1 ? l.haze.g : i === 2 ? l.haze.b : i === 3 ? l.sky.b : i === 4 ? l.day : i === 5 ? l.wet : l.lot ?? 0, k = Math.round(Math.sqrt(Math.max(0, n)) * 40); if (w[i] !== k) { w[i] = k; same = false; } }
    if (!same) this.paint(l);
  }

  /** a new drive begins: the last one's chase is gone from it before the first frame (Resume does not pass here) */
  forget() { this.screen.value = 0; this.material.map = this.still; }

  /** the rear view just drawn on the screen, at (x, y) from its bottom left, w x h: device pixels */
  copy(r: THREE.WebGLRenderer, x: number, y: number, w: number, h: number) {
    this.seen = performance.now(); this.idle = 0;
    if ((this.odd = !this.odd) && this.screen.value) return;
    if (this.live && (this.live.image.width !== w || this.live.image.height !== h)) { this.live.dispose(); this.live = null; }
    if (!this.live) { this.live = new THREE.FramebufferTexture(w, h); this.live.minFilter = this.live.magFilter = THREE.LinearFilter; }
    r.copyFramebufferToTexture(this.at.set(x, y), this.live);
    this.material.map = this.live; this.screen.value = 1; this.copied++;
  }

  // the sky from the haze up, and the road running away under it: its verges, its edge lines and its lanes
  private paint(l: RearLight) {
    // (after dark both kept a little over black: the mirror is a picture then too, not a hole)
    const c = this.c, dark = 1 - l.day, haze = this.haze.copy(l.haze), sky = this.high.copy(l.sky), horizon = 0.52, road = lerp(0.3, 0.16, l.wet) * (0.16 + 0.84 * l.day), light = 0.09 + 0.91 * l.day, paint = 0.3 + 0.7 * l.day;
    haze.r = Math.max(haze.r, 0.055 * dark); haze.g = Math.max(haze.g, 0.066 * dark); haze.b = Math.max(haze.b, 0.1 * dark);
    sky.r = Math.max(sky.r, 0.012 * dark); sky.g = Math.max(sky.g, 0.018 * dark); sky.b = Math.max(sky.b, 0.042 * dark);
    const lot = (l.lot ?? 0) > 0.5;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const u = ((i + 0.5) / W - 0.5) * 2, v = (j + 0.5) / H;
      if (v >= horizon) {
        c.copy(haze).lerp(sky, 0.8 * smoothstep(horizon, 1.15, v));
        // (a car park: what stands round it, low and dim against the sky; an uneven line of roofs and trees, no road)
        if (lot) { const top = horizon + 0.07 + 0.05 * Math.sin(u * 5.3 + 1.1) + 0.035 * Math.sin(u * 17 + 0.4) + (Math.sin(u * 2.9 - 0.7) > 0.35 ? 0.06 : 0); if (v < top) c.lerp(this.line.setRGB(0.2 * light, 0.2 * light, 0.19 * light), 0.72); }
      } else if (lot) {
        // its ground, with no lanes and no verge: plain asphalt, and the stall lines of the row behind, across
        const d = (horizon - v) / horizon;
        c.setRGB(road * 0.92, road * 0.92, road * 0.96);
        if (d > 0.18 && d < 0.3 && Math.abs(((u * 3.2 / (0.35 + d)) % 1 + 1) % 1 - 0.5) < 0.05) c.lerp(this.line.setRGB(0.7, 0.7, 0.68).multiplyScalar(paint), 0.5);
        c.lerp(haze, 0.5 * (1 - smoothstep(0, 0.35, d)) * (1 - 0.4 * dark));
      } else {
        const d = (horizon - v) / horizon, half = 0.06 + 1.5 * d, a = Math.abs(u) / half, line = clamp(2.6 / W / half, 0.03, 0.4);
        if (a > 1) c.setRGB(0.3 * light, 0.26 * light, 0.17 * light); else c.setRGB(road, road, road * 1.04);
        const lane = Math.min(Math.abs(a - 0.28), Math.abs(a - 0.94));
        if (d > 0.12) c.lerp(this.line.setRGB(0.75, 0.75, 0.72).multiplyScalar(paint), 0.6 * (1 - smoothstep(0, line, lane)));
        c.lerp(haze, 0.75 * (1 - smoothstep(0, 0.35, d)) * (1 - 0.4 * dark));
      }
      const k = (j * W + i) * 4;
      this.px[k] = 255 * Math.sqrt(clamp(c.r * DIM, 0, 1)); this.px[k + 1] = 255 * Math.sqrt(clamp(c.g * DIM, 0, 1)); this.px[k + 2] = 255 * Math.sqrt(clamp(c.b * DIM, 0, 1)); this.px[k + 3] = 255;
    }
    this.still.needsUpdate = true; this.painted++;
  }

  dispose() { this.still.dispose(); this.live?.dispose(); this.live = null; this.material.dispose(); }
}
