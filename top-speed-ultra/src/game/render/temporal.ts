// Temporal reconstruction (Ultra graphics, the second leap, step 1, 2026-12-27;
// owner-refs/briefs/ultra-graphics-fable-plan-2026-12-27.md).
//
// WHY. On the owner's iPhone (393 x 852 points at 3x) Ultra drew 590 x 1278 with 2x MSAA and the browser stretched it to
// 1179 x 2556: stair-steps on every pillar, rim and wire, soft gauges, lane lines and far cars that crawl. MSAA calms
// only the edges of triangles, never what a shader or a thin thing does, and its target was the costliest thing in the frame.
//
// WHAT. The scene is drawn once, without MSAA, each frame a fraction of a pixel aside (`begin`, a 16-step Halton walk),
// and this pass, the composer's last, rebuilds the picture over time into a buffer finer than the scene's (the screen's:
// 786 x 1704 on that phone, 1.78 times the pixels): every output pixel takes this frame's samples that fell near it and
// what it already knew of that point of the world, found by where that point was on the screen last frame:
//   - the world: from the depth buffer and the last frame's camera (exact for everything that stands still);
//   - the player's car and cabin: one rigid box in the car's own frame (exact for the body, the dash, the wheel's hub);
//   - the nearest vehicles (MOVERS of them): each a rigid box in its own frame, the same way (`mover`);
//   - whatever else moves (far traffic, the hands, rain, glows): the history is held inside what this frame's samples around
//     the pixel allow (a variance clip in YCoCg), so a wrong guess is forgotten at once: no ghost, only less smoothing.
// The history is the finished, tone-mapped picture (8 bits, dithered so it still converges): 2 x 4 bytes a screen pixel.
// Then one small pass puts it on the screen, crisped (never past its neighbours: no halo) and with the film's grain.
//
// COST against what it replaces: no MSAA target and no resolve; AO reads the scene's own depth, so the near scene is no
// longer drawn a second time for its normals. Two full-screen passes at the screen's size are new.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/** the walk: Halton (2, 3), 16 steps, each in -0.5 .. 0.5 of a scene pixel */
const halton = (i: number, b: number) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
export const JITTER: readonly (readonly [number, number])[] = Array.from({ length: 16 }, (_v, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5] as const);

/** the player's car as a box in its own frame (m): a little larger than any body, clear of the road under it */
export const CAR_BOX = { min: new THREE.Vector3(-1.25, 0.09, -2.9), max: new THREE.Vector3(1.25, 1.75, 2.9) };
/** a view that moved this far in one frame (m), or turned this much (cosine), is a cut: the history starts again */
const CUT_M = 14, CUT_COS = 0.86;
/** how many vehicles besides the player's get their own exact motion (the nearest), and how many are remembered a frame */
export const MOVERS = 6;
const KEPT = 64, MOVER_REACH = 160;

const VERT = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const RESOLVE = /* glsl */`
precision highp float;
uniform sampler2D tCurrent, tHistory;
uniform highp sampler2D tDepth;
uniform vec2 inSize, outSize, jitter;
uniform mat4 invVP, prevVP, carInv, carPrevVP;
uniform vec3 carMin, carMax;
uniform mat4 boxInv[6], boxPrev[6];
uniform vec3 boxSize[6];
uniform int boxes;
uniform vec4 vpW;
uniform vec3 eyeMove;
uniform float fresh, frame, hasCar;
uniform vec2 lively;
uniform float young;
varying vec2 vUv;
vec3 toY(vec3 c) { return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
vec3 fromY(vec3 c) { return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// the history, read with a Catmull-Rom filter in five taps (a plain bilinear read blurs a little more every frame it moves)
vec4 past(vec2 uv) {
  vec2 p = uv * outSize, c = floor(p - 0.5) + 0.5, f = p - c;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2, t0 = (c - 1.0) / outSize, t3 = (c + 2.0) / outSize, t12 = (c + w2 / w12) / outSize;
  vec4 s = vec4(texture2D(tHistory, vec2(t12.x, t0.y)).rgb, 1.0) * (w12.x * w0.y)
         + vec4(texture2D(tHistory, vec2(t0.x, t12.y)).rgb, 1.0) * (w0.x * w12.y)
         + vec4(texture2D(tHistory, t12).rgb, 1.0) * (w12.x * w12.y)
         + vec4(texture2D(tHistory, vec2(t3.x, t12.y)).rgb, 1.0) * (w3.x * w12.y)
         + vec4(texture2D(tHistory, vec2(t12.x, t3.y)).rgb, 1.0) * (w12.x * w3.y);
  // (alpha: how far away the surface was that this history belongs to, see below)
  return vec4(max(s.rgb / s.a, 0.0), texture2D(tHistory, t12).a);
}
void main() {
  // where this pixel of the screen lies in the scene's picture (in its pixels): the picture was drawn 'jitter' aside
  vec2 pin = vUv * inSize + jitter, c0 = floor(pin) + 0.5, px = 1.0 / inSize;
  // this frame: the nine samples round it, weighed by how near each fell (a narrow bell), and what they span
  vec3 sum = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0), lo = vec3(9.0), hi = vec3(-9.0); float wsum = 0.0, wc = 0.0, cnt = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = c0 + vec2(float(i), float(j));
    // (a sample that is no number, a division by nothing somewhere before this pass, is left out here: let in, it would
    // spoil the mean of all nine and stand in the picture's memory for as long as that is kept)
    vec3 r = texture2D(tCurrent, c * px).rgb; float ok = any(isnan(r)) || any(isinf(r)) ? 0.0 : 1.0;
    vec3 s = toY(ok > 0.5 ? r : vec3(0.0));
    vec2 d = c - pin; float w = exp(-3.0 * dot(d, d)) * ok;
    sum += s * w; wsum += w; if (i == 0 && j == 0) wc = w;
    m1 += s * ok; m2 += s * s * ok; cnt += ok; if (ok > 0.5) { lo = min(lo, s); hi = max(hi, s); }
  }
  if (cnt < 0.5) { lo = vec3(0.0); hi = vec3(0.0); }
  vec3 cur = sum / max(wsum, 1e-6);
  // the nearest surface at or beside the pixel (an edge moves with what is in front), and where its sample really lies on
  // the screen: the point is rebuilt THERE, not at this pixel's own place (on a road seen at a low angle the next sample
  // down is a good deal nearer, and a point rebuilt with its depth at this pixel's place hangs in the air and seems to
  // move faster than the road does: every frame the history slid a little further along the motion)
  vec2 cz = c0; float z = texture2D(tDepth, c0 * px).x, zn;
  zn = texture2D(tDepth, (c0 + vec2(1.0, 0.0)) * px).x; if (zn < z) { z = zn; cz = c0 + vec2(1.0, 0.0); }
  zn = texture2D(tDepth, (c0 - vec2(1.0, 0.0)) * px).x; if (zn < z) { z = zn; cz = c0 - vec2(1.0, 0.0); }
  zn = texture2D(tDepth, (c0 + vec2(0.0, 1.0)) * px).x; if (zn < z) { z = zn; cz = c0 + vec2(0.0, 1.0); }
  zn = texture2D(tDepth, (c0 - vec2(0.0, 1.0)) * px).x; if (zn < z) { z = zn; cz = c0 - vec2(0.0, 1.0); }
  vec2 uvz = (cz - jitter) * px;
  // where that point of the world was on the screen a frame ago; this pixel moved as it did
  vec4 w = invVP * vec4(uvz * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); w /= w.w;
  // (the sky follows the eye and writes no depth: rebuilt on the far plane it would seem to slide as the car moves, a
  // pixel of smear at speed; it is carried along with the eye instead, so only a turn of the view moves it)
  vec4 pc = prevVP * (z >= 0.999999 ? vec4(w.xyz + eyeMove, 1.0) : w);
  float inCar = 0.0;
  if (hasCar > 0.5) { vec4 l = carInv * w; if (all(greaterThan(l.xyz, carMin)) && all(lessThan(l.xyz, carMax))) { pc = carPrevVP * l; inCar = 1.0; } }
  // (a vehicle's box: x and z about its middle, y from just over the road to over its roof)
  for (int i = 0; i < 6; i++) {
    if (i >= boxes) break;
    vec4 l = boxInv[i] * w; vec3 b = boxSize[i];
    // (and the road just under and beside it, where its shadow lies: carried with the car, the shadow keeps its edge;
    // carried with the road it trailed a ragged rim under every car that is passed)
    if (abs(l.x) < b.x + 0.2 && abs(l.z) < b.z + 0.3 && l.y > -0.12 && l.y < b.y) { pc = boxPrev[i] * l; break; }
  }
  vec2 huv = vUv + (pc.xy / max(pc.w, 1e-4) * 0.5 + 0.5 - uvz);
  float known = fresh > 0.5 || pc.w <= 1e-4 || any(lessThan(huv, vec2(0.0))) || any(greaterThan(huv, vec2(1.0))) ? 0.0 : 1.0;
  vec3 col = cur;
  if (known > 0.5) {
    vec4 was = past(huv);
    // Is the history that of the same surface? It carries how far off its surface was (alpha, 13 steps to a doubling),
    // and the point's own distance a frame ago is known (pc.w). The same: it is trusted far outside what this frame's
    // nine samples span, or a line thinner than a scene pixel (a lane line in the distance, a wire) is forgotten in every
    // frame that happens to miss it. Not the same (something has moved away from in front, or moves on its own): it is
    // held strictly inside them and gives way faster, which is what keeps a ghost from forming.
    // (compared as stored, so the sky and whatever lies past the scale's end, 52 km, are the same surface too: at 16 the
    // scale ended at 3.3 km, and the clouds and the far hills were never the same and never settled)
    float same = step(abs(clamp(log2(max(pc.w, 0.05) / 0.05) / 20.0, 0.0, 1.0) - was.a) * 20.0, 0.25);
    vec3 mu = m1 / max(cnt, 1.0), sd = sqrt(max(m2 / max(cnt, 1.0) - mu * mu, 0.0));
    vec3 bmin = mix(max(lo, mu - 1.25 * sd), min(lo, mu - 3.0 * sd), same), bmax = mix(min(hi, mu + 1.25 * sd), max(hi, mu + 3.0 * sd), same);
    // (colour is always held strictly: a thin line lives by its brightness, and under a light that changes colour, a
    // patrol car's red then blue, the wide allowance kept the last colour as a rim along every bright edge)
    bmin.yz = max(lo.yz, mu.yz - 1.25 * sd.yz); bmax.yz = min(hi.yz, mu.yz + 1.25 * sd.yz);
    vec3 hy = toY(was.rgb), h = clamp(hy, bmin, bmax);
    // how hard the memory had to be cut back, against the room it was given (1: by all of it)
    float cut = length(hy - h) / (length(bmax - bmin) + 0.03);
    // a sample that fell on the pixel counts for more than one that fell beside it
    // ... and more where the picture moves (a history read between its pixels every frame softens; a fresher one does
    // not), less where it stands (nothing softens there, and a quarter of each new frame made a standing edge wobble)
    // (full only from four pixels a frame: creeping at one or two, the higher share let each frame's own stair-steps through)
    float mv = smoothstep(0.3, 4.0, length((huv - vUv) * outSize));
    float a = max(mix(mix(0.04, 0.10, wc), mix(0.10, 0.25, wc), mv), 0.3 * (1.0 - same));
    // (rain, and the streaks of speed at the two sides of the view: thin lines that are somewhere else every frame. The
    // history gives way faster where they are, bright and dark alike: favouring what is brighter washed the road out)
    // (rain at 0.8, from 0.45, 2026-12-28: under half of each new streak, its old places kept, read as thinner rain)
    // (not in the car's own box: the cabin is dry, and with the memory given up there its edges, which have no other
    // smoothing, changed 13 to 23 levels a frame in rain against 1 to 2 dry. Outside 0.6: 0.8 made every edge crawl)
    a = max(a, max(0.6 * lively.x * (1.0 - inCar), 0.35 * lively.y * smoothstep(0.2, 0.42, abs(vUv.x - 0.5))));
    // (cut back hard, what is left of the memory is the edge of a range that changes in steps a scene pixel wide: a faint
    // grid wherever the light itself changes every frame, a patrol car's halo close by. There this frame speaks)
    a = max(a, 0.8 * smoothstep(0.25, 1.0, cut));
    a = max(a, young);
    col = mix(h, cur, a);
  }
  col = fromY(col);
  // (8 bits: without this a slow change smaller than half a step never arrives)
  // (the same pattern every frame: one that changed was half a level of flicker by itself, and the crisping doubled it;
  // neighbours round at different points, so a slow change still arrives across them)
  col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), clamp(log2(max(dot(vpW, w), 0.05) / 0.05) / 20.0, 0.0, 1.0));
}`;

const PRESENT = /* glsl */`
precision highp float;
uniform sampler2D tPicture;
uniform vec2 outSize;
uniform float sharp, grain, time;
varying vec2 vUv;
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 px = 1.0 / outSize;
  vec3 c = texture2D(tPicture, vUv).rgb;
  vec3 a = texture2D(tPicture, vUv + vec2(px.x, 0.0)).rgb, b = texture2D(tPicture, vUv - vec2(px.x, 0.0)).rgb,
       e = texture2D(tPicture, vUv + vec2(0.0, px.y)).rgb, f = texture2D(tPicture, vUv - vec2(0.0, px.y)).rgb;
  // crisp: away from the mean of its four neighbours, at most an eighth of their span past the brightest or the darkest of them (no halo to see)
  float l = luma(c), la = luma(a), lb = luma(b), le = luma(e), lf = luma(f);
  float mn = min(l, min(min(la, lb), min(le, lf))), mx = max(l, max(max(la, lb), max(le, lf)));
  float k = clamp(l + (l - 0.25 * (la + lb + le + lf)) * sharp, mn - 0.12 * (mx - mn), mx + 0.12 * (mx - mn));
  c *= l > 0.002 ? k / l : 1.0;
  float n = hash(gl_FragCoord.xy + vec2(fract(time * 7.31) * 977.0, fract(time * 3.17) * 613.0)) * 2.0 - 1.0;
  c *= 1.0 + n * grain;
  gl_FragColor = vec4(c, 1.0);
}`;

export class TemporalPass extends Pass {
  /** the scene's depth, as the first buffer of the composer holds it */
  depth: THREE.Texture | null = null;
  /** the player's car (its root): what is inside CAR_BOX of it moves with it. null: nothing does */
  car: THREE.Object3D | null = null;
  /** frames since the history last started again (tests) */
  age = 0;
  /** (tests) the pass draws this frame's samples only: what the picture is without its memory */
  bypass = false;
  /** false: the view is not set aside (with bypass, the plain picture the checks compare against) */
  walk = true;
  readonly jitter = new THREE.Vector2();
  /** 0..1: rain is falling or the streaks of speed are out (thin bright lines that are new every frame) */
  /** x: rain is falling (0..1); y: the streaks of speed are showing (0..1) */
  readonly lively = { value: new THREE.Vector2() };
  readonly sharp = { value: 1.2 }; readonly grain = { value: 0.03 }; readonly time = { value: 0 };
  private history: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private flip = 0; private fresh = true; private n = 0;
  private resolve: THREE.ShaderMaterial; private present: THREE.ShaderMaterial; private quad: FullScreenQuad;
  private vp = new THREE.Matrix4(); private prevVP = new THREE.Matrix4(); private havePrev = false;
  private carNow = new THREE.Matrix4(); private carPrev = new THREE.Matrix4(); private haveCar = false;
  private proj = new THREE.Matrix4(); private projInv = new THREE.Matrix4(); private jittered = false;
  private eye = new THREE.Vector3(); private fwd = new THREE.Vector3(); private eyeWas = new THREE.Vector3(); private fwdWas = new THREE.Vector3();
  private m = new THREE.Matrix4(); private about = new THREE.Matrix4(); private vpE = new THREE.Matrix4();
  // the vehicles near the eye: last frame's (ids, matrices) and this frame's, and which of this frame's are the nearest
  private was = { n: 0, id: new Int32Array(KEPT), m: new Float32Array(KEPT * 16) };
  private now = { n: 0, id: new Int32Array(KEPT), m: new Float32Array(KEPT * 16) };
  private size = new Float32Array(KEPT * 3); private near = new Int32Array(MOVERS); private nearD = new Float32Array(MOVERS); private nearN = 0;

  private out = new THREE.Vector2(2, 2); private scene = new THREE.Vector2(2, 2);   // the screen's buffer and the scene's, in pixels

  constructor() {
    super();
    const out = this.out;
    this.needsSwap = false;
    const target = () => { const t = new THREE.WebGLRenderTarget(Math.max(1, out.x), Math.max(1, out.y), { depthBuffer: false, stencilBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); t.texture.name = 'temporal.history'; return t; };
    this.history = [target(), target()];
    this.resolve = new THREE.ShaderMaterial({
      name: 'temporal.resolve', vertexShader: VERT, fragmentShader: RESOLVE, depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: {
        tCurrent: { value: null }, tHistory: { value: null }, tDepth: { value: null },
        inSize: { value: this.scene.clone() }, outSize: { value: this.out.clone() }, jitter: { value: new THREE.Vector2() },
        invVP: { value: new THREE.Matrix4() }, prevVP: { value: new THREE.Matrix4() }, carInv: { value: new THREE.Matrix4() }, carPrevVP: { value: new THREE.Matrix4() },
        carMin: { value: CAR_BOX.min }, carMax: { value: CAR_BOX.max }, fresh: { value: 1 }, young: { value: 1 }, frame: { value: 0 }, hasCar: { value: 0 },
        vpW: { value: new THREE.Vector4() }, eyeMove: { value: new THREE.Vector3() }, lively: this.lively,
        boxInv: { value: Array.from({ length: MOVERS }, () => new THREE.Matrix4()) }, boxPrev: { value: Array.from({ length: MOVERS }, () => new THREE.Matrix4()) },
        boxSize: { value: Array.from({ length: MOVERS }, () => new THREE.Vector3()) }, boxes: { value: 0 },
      },
    });
    this.present = new THREE.ShaderMaterial({
      name: 'temporal.present', vertexShader: VERT, fragmentShader: PRESENT, depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: { tPicture: { value: null }, outSize: { value: this.out.clone() }, sharp: this.sharp, grain: this.grain, time: this.time },
    });
    this.quad = new FullScreenQuad(this.resolve);
  }

  /** the composer's size is the scene's (Pass.setSize): the history keeps the screen's, set here */
  setSize(w: number, h: number) { this.scene.set(Math.max(1, Math.floor(w)), Math.max(1, Math.floor(h))); }
  setScreen(w: number, h: number) {
    w = Math.max(1, Math.floor(w)); h = Math.max(1, Math.floor(h));
    if (w === this.out.x && h === this.out.y) return;
    this.out.set(w, h);
    for (const t of this.history) t.setSize(w, h);
    this.restart();
  }
  /** bytes of the two histories, as the memory model counts them */
  get bytes() { return 2 * 4 * this.out.x * this.out.y; }
  get screen(): Readonly<THREE.Vector2> { return this.out; }
  /** the history starts again with the next frame (a cut, a new size, a lost context) */
  restart() { this.fresh = true; this.havePrev = false; this.haveCar = false; this.age = 0; this.was.n = 0; }
  /** the world's origin moved by (dx, dz) under everything (Game.recentre): the last frame's matrices follow, so nothing is lost */
  shift(dx: number, dz: number) {
    this.prevVP.multiply(this.m.makeTranslation(dx, 0, dz));
    this.carPrev.premultiply(this.m.makeTranslation(-dx, 0, -dz));
    this.eyeWas.x -= dx; this.eyeWas.z -= dz;
    for (let k = 0; k < this.was.n; k++) { this.was.m[k * 16 + 12] -= dx; this.was.m[k * 16 + 14] -= dz; }
  }

  /** before the scene is drawn: this frame's view kept as it is, then the camera set a fraction of a scene pixel aside */
  begin(camera: THREE.PerspectiveCamera) {
    if (this.jittered) this.end(camera);
    camera.updateMatrixWorld();
    this.vp.multiplyMatrices(camera.projectionMatrix, this.m.copy(camera.matrixWorld).invert());
    this.eye.setFromMatrixPosition(camera.matrixWorld); camera.getWorldDirection(this.fwd);
    if (this.havePrev && (this.eye.distanceTo(this.eyeWas) > CUT_M || this.fwd.dot(this.fwdWas) < CUT_COS)) this.restart();
    if (this.car) { this.car.updateWorldMatrix(true, false); this.carNow.copy(this.car.matrixWorld); }
    const j = JITTER[this.n % JITTER.length];
    if (this.walk) this.jitter.set(j[0], j[1]); else this.jitter.set(0, 0);
    this.proj.copy(camera.projectionMatrix); this.projInv.copy(camera.projectionMatrixInverse);
    const e = camera.projectionMatrix.elements;
    e[8] -= (2 * this.jitter.x) / this.scene.x; e[9] -= (2 * this.jitter.y) / this.scene.y;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    this.jittered = true;
    this.now.n = 0; this.nearN = 0;
  }
  /** between begin() and the frame: a vehicle as it is drawn this frame (its id, the 16 numbers of its matrix at `at` of
   * `m`, its width, height and length). The nearest MOVERS that were also given last frame move exactly. Nothing is allocated. */
  mover(id: number, m: ArrayLike<number>, at: number, wid: number, height: number, len: number) {
    const N = this.now; if (N.n >= KEPT) return;
    const dx = m[at + 12] - this.eye.x, dy = m[at + 13] - this.eye.y, dz = m[at + 14] - this.eye.z, d = dx * dx + dy * dy + dz * dz;
    if (d > MOVER_REACH * MOVER_REACH || !(m[at] * m[at] + m[at + 1] * m[at + 1] + m[at + 2] * m[at + 2] > 0.5)) return;   // (far off, or still growing into the distance)
    // (wholly behind the eye: in Pursuit half of the few boxes went to cars that follow, and cars ahead went without)
    if (dx * this.fwd.x + dy * this.fwd.y + dz * this.fwd.z < -(len / 2 + 1)) return;
    const k = N.n++; N.id[k] = id; for (let i = 0; i < 16; i++) N.m[k * 16 + i] = m[at + i];
    this.size[k * 3] = wid / 2 + 0.2; this.size[k * 3 + 1] = height + 0.25; this.size[k * 3 + 2] = len / 2 + 0.25;
    let j: number;
    if (this.nearN < MOVERS) j = this.nearN++; else if (d < this.nearD[MOVERS - 1]) j = MOVERS - 1; else return;
    while (j > 0 && this.nearD[j - 1] > d) { this.near[j] = this.near[j - 1]; this.nearD[j] = this.nearD[j - 1]; j--; }
    this.near[j] = k; this.nearD[j] = d;
  }

  /** after the frame: the camera as it was, and this frame's view remembered as the last */
  end(camera: THREE.PerspectiveCamera) {
    if (!this.jittered) return;
    camera.projectionMatrix.copy(this.proj); camera.projectionMatrixInverse.copy(this.projInv);
    this.jittered = false;
    this.prevVP.copy(this.vp); this.havePrev = true;
    this.eyeWas.copy(this.eye); this.fwdWas.copy(this.fwd);
    if (this.car) { this.carPrev.copy(this.carNow); this.haveCar = true; } else this.haveCar = false;
    { const t = this.was; this.was = this.now; this.now = t; this.now.n = 0; }
    this.n++;
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    const u = this.resolve.uniforms, into = this.history[this.flip], from = this.history[1 - this.flip];
    const fresh = this.fresh || !this.havePrev || this.bypass || !this.depth;
    u.tCurrent.value = readBuffer.texture; u.tHistory.value = from.texture; u.tDepth.value = this.depth;
    // (the composer hands on sizes that are not whole, 589.5: the buffer the driver makes is 589 wide)
    u.inSize.value.set(Math.floor(readBuffer.width), Math.floor(readBuffer.height)); u.outSize.value.copy(this.out);
    // (a frame drawn without begin(): no walk, and nothing to find the past with)
    if (this.jittered) u.jitter.value.copy(this.jitter); else u.jitter.value.set(0, 0);
    // Everything the look-up uses is built about the eye, here, in doubles: the shader's 32 bits then hold metres from the
    // eye, not from the map's origin. In the world's own coordinates a cabin point that had not moved was looked up 0.15 of
    // a pixel off 300 m from the origin and 0.6 off at 1,480 m, and the gauges softened and trembled until the world was
    // centred again. (T moves a point given from the eye into the world; the shader's `w` is from the eye now)
    const T = this.about.makeTranslation(this.eye.x, this.eye.y, this.eye.z);
    this.vpE.multiplyMatrices(this.vp, T);
    u.invVP.value.copy(this.vpE).invert(); u.prevVP.value.multiplyMatrices(this.prevVP, T);
    { const e = this.vpE.elements; u.vpW.value.set(e[3], e[7], e[11], e[15]); }
    u.eyeMove.value.subVectors(this.eyeWas, this.eye);
    const car = !!this.car && this.haveCar;
    u.hasCar.value = car ? 1 : 0;
    if (car) { u.carInv.value.copy(this.carNow).invert().multiply(T); u.carPrevVP.value.multiplyMatrices(this.prevVP, this.carPrev); }
    let boxes = 0;
    if (!fresh) for (let j = 0; j < this.nearN; j++) {
      const k = this.near[j], id = this.now.id[k]; let p = -1;
      for (let q = 0; q < this.was.n; q++) if (this.was.id[q] === id) { p = q; break; }
      if (p < 0) continue;
      (u.boxInv.value[boxes] as THREE.Matrix4).fromArray(this.now.m, k * 16).invert().multiply(T);
      (u.boxPrev.value[boxes] as THREE.Matrix4).fromArray(this.was.m, p * 16).premultiply(this.prevVP);
      (u.boxSize.value[boxes] as THREE.Vector3).fromArray(this.size, k * 3);
      boxes++;
    }
    u.boxes.value = boxes;
    u.young.value = 1 / (this.age + 2);   // (after a cut each frame counts as one of those there are: the first raw one is not kept 24 frames)
    u.fresh.value = fresh || !this.jittered ? 1 : 0; u.frame.value = this.n % 64;
    this.quad.material = this.resolve;
    renderer.setRenderTarget(into); this.quad.render(renderer);
    this.present.uniforms.tPicture.value = into.texture; this.present.uniforms.outSize.value.copy(this.out);
    this.quad.material = this.present;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.quad.render(renderer);
    this.flip = 1 - this.flip; this.fresh = false; this.age = fresh ? 0 : this.age + 1;
  }

  /** the two histories let go (three makes them again at the next frame) */
  release() { for (const t of this.history) t.dispose(); this.restart(); }
  dispose() { this.release(); this.resolve.dispose(); this.present.dispose(); this.quad.dispose(); }
}
