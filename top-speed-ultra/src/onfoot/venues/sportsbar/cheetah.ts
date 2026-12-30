// The cheetah on the roof (owner, 2026-12-29: "make there be a cheetah silhouette but standing up, he has sunglasses too, and
// has like a long coat with his arms tucked in. He's just walking around across the rooftop and staring directly [at] you when
// you stare at him more than 5 seconds. you'll start automatically zooming in subtly when you focus ur attention on him too").
// and "make him kind of like an actually like a cheetah. I want people to be like \"wtf\"": the coat stays a black shape with a
// thin edge of light, and what comes out of it is a real cheetah, gold and spotted, in sunglasses, dead serious. He walks the roof corner to
// corner, from the street side to the lot side and back. Look at him and the view closes in a little at a time; keep looking for STARE_S and he stops,
// turns, and looks straight back until you look away.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const STARE_S = 5;
const ZOOM = 0.52, CLOSE = 0.27, CONE = 0.17, PACE = 0.95, TALL = 1.22;                  // (share of the view's angle left when he turns, and after he has looked back a while; radians; m/s; scale)
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (k: number) => k * k * (3 - 2 * k);
/** a walk along the roof's edge: points in the page's own metres; a pair at different heights is a step he jumps */
export type Beat = THREE.Vector3[];

/** a tube through points with its own radius at each, for the tail, the arms and the legs */
function limb(pts: number[][], r: number[], sides = 9, steps = 18) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]))), g = new THREE.TubeGeometry(c, steps, 1, sides, false), p = g.attributes.position, m = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps * (r.length - 1), k = Math.min(r.length - 2, Math.floor(t)), w = r[k] + (r[k + 1] - r[k]) * (t - k); c.getPointAt(i / steps, m);
    for (let j = 0; j <= sides; j++) { const n = i * (sides + 1) + j; p.setXYZ(n, m.x + (p.getX(n) - m.x) * w, m.y + (p.getY(n) - m.y) * w, m.z + (p.getZ(n) - m.z) * w); }
  }
  g.computeVertexNormals(); return g;
}
const ball = (x: number, y: number, z: number, rx: number, ry: number, rz: number) => new THREE.SphereGeometry(1, 18, 14).scale(rx, ry, rz).translate(x, y, z);
const join = (l: THREE.BufferGeometry[]) => mergeGeometries(l.map((g) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'part') n.deleteAttribute(k); return n; }))!;

/** the coat: rings from the shoulders to the hem, deeper than it is wide at the bottom, its folds cut into the skirt and open
 *  a hand's width down the front */
function coat() {
  const rings: [y: number, rx: number, rz: number][] = [[1.6, 0.1, 0.09], [1.55, 0.21, 0.13], [1.47, 0.275, 0.155], [1.42, 0.277, 0.16], [1.36, 0.272, 0.165], [1.3, 0.265, 0.17], [1.2, 0.243, 0.16], [1.08, 0.215, 0.15], [0.98, 0.21, 0.15], [0.8, 0.255, 0.19], [0.55, 0.3, 0.24], [0.3, 0.345, 0.29], [0.2, 0.36, 0.305]];
  const N = 48, pos: number[] = [], idx: number[] = [];
  rings.forEach(([y, rx, rz], i) => { const f = Math.max(0, (0.98 - y) / 0.78); for (let j = 0; j <= N; j++) {
    const a = 0.09 * f + (j / N) * (Math.PI * 2 - 0.18 * f), w = 1 + 0.085 * f * Math.sin(a * 9 + 0.6) + 0.03 * f * Math.sin(a * 17);
    pos.push(Math.sin(a) * rx * w, y + 0.012 * f * Math.sin(a * 3), Math.cos(a) * rz * w - 0.05 * f); if (i && j) { const q = i * (N + 1) + j; idx.push(q - N - 2, q - 1, q - N - 1, q - N - 1, q - 1, q); }
  } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** the collar, turned up round the back of the neck */
function collar() {
  const pos: number[] = [], idx: number[] = [], N = 20;
  for (let j = 0; j <= N; j++) { const a = 0.75 + (j / N) * (Math.PI * 2 - 1.5), up = 0.16 + 0.03 * Math.cos(a * 2); pos.push(Math.sin(a) * 0.115, 1.53, Math.cos(a) * 0.105 - 0.01, Math.sin(a) * 0.168, 1.53 + up, Math.cos(a) * 0.15 - 0.02); if (j) { const q = j * 2; idx.push(q - 2, q, q - 1, q - 1, q, q + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/** a narrow black walkway along the points, on posts down to the roof, with a thread of violet light along each edge */
function walkway(P: THREE.Vector3[]) {
  const pos: number[] = [], col: number[] = [], quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, h: number[]) => { for (const q of [a, b, c, a, c, d]) { pos.push(q.x, q.y, q.z); col.push(...h); } };
  const f = P[P.length - 1].clone().sub(P[0]).setY(0).normalize(), s = new THREE.Vector3(-f.z, 0, f.x).multiplyScalar(0.3), at = (p: THREE.Vector3, k: number, y: number) => p.clone().addScaledVector(s, k).setY(p.y + y), dark = [0.006, 0.005, 0.01], edge = [0.1, 0.045, 0.2];
  for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i];
    quad(at(a, -1, 0), at(b, -1, 0), at(b, 1, 0), at(a, 1, 0), dark); quad(at(a, -1, -0.16), at(b, -1, -0.16), at(b, 1, -0.16), at(a, 1, -0.16), dark);
    for (const k of [-1, 1]) { quad(at(a, k, -0.16), at(b, k, -0.16), at(b, k, -0.02), at(a, k, -0.02), dark); quad(at(a, k, -0.025), at(b, k, -0.025), at(b, k, 0), at(a, k, 0), edge); }
    if (i % 3 === 0 && i < P.length - 1) for (const k of [-0.8, 0.8]) for (const e of [f, s.clone().normalize()]) { const t = at(b, k, -0.1), w = e.clone().multiplyScalar(0.035); quad(t.clone().sub(w), t.clone().add(w), t.clone().add(w).setY(3.6), t.clone().sub(w).setY(3.6), dark); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }));
}

export class RoofCheetah {
  readonly group = new THREE.Group();
  /** how far the view has closed in, 0 to 1; how long you have been looking; whether he is looking back */
  zoom = 0; stare = 0; staring = false;
  private readonly body = new THREE.Group(); private readonly head = new THREE.Group(); private readonly legs: THREE.Group[] = []; private readonly tail = new THREE.Group(); private readonly skirt: THREE.Mesh;
  private readonly glint: THREE.MeshBasicMaterial; private readonly halo: THREE.Sprite;
  private held = 0; private done = false; private lookedOff = 0;
  private side = -1; private s = 0; private dir = 1; private t = 0; private wait = 0; private away = 0; private gone = 0; private yaw = 0; private headYaw = 0; private headPitch = 0; private stride = 0; private hold = 0;
  private readonly v = new THREE.Vector3(); private readonly d = new THREE.Vector3();
  /** beats: his walk over the roof (one for each side of the building, or one for both), in the page's own metres */
  constructor(private readonly beats: Beat[]) {
    this.group.name = 'roof-cheetah';
    // the coat is a black shape with a thin edge of light. The fur is a cheetah's: gold over cream, round black spots, the two
    // black lines from the eyes to the mouth, a black nose and black-backed ears, lit low and warm as if by the sign under him
    const rim = (fur: boolean) => { const m = new THREE.MeshBasicMaterial({ color: 0x040307, side: THREE.DoubleSide, fog: false });
      m.onBeforeCompile = (s) => {
        s.uniforms.uCatLit = this.lit;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float part; varying float vCatK; varying vec3 vCatN, vCatV, vCatP;').replace('#include <project_vertex>', '#include <project_vertex>\nvCatN = normalMatrix * normal; vCatV = - mvPosition.xyz; vCatP = position; vCatK = ' + (fur ? 'part' : '0.0') + ';');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          uniform float uCatLit; varying float vCatK; varying vec3 vCatN, vCatV, vCatP;
          vec3 catHash( vec3 p ) { return fract( sin( vec3( dot( p, vec3( 127.1, 311.7, 74.7 ) ), dot( p, vec3( 269.5, 183.3, 246.1 ) ), dot( p, vec3( 113.5, 271.9, 124.6 ) ) ) ) * 43758.5453 ); }
          float catSpots( vec3 p ) { vec3 c = floor( p ), f = fract( p ); float d = 9.0; for ( int i = - 1; i <= 1; i ++ ) for ( int j = - 1; j <= 1; j ++ ) for ( int k = - 1; k <= 1; k ++ ) { vec3 o = vec3( float( i ), float( j ), float( k ) ), h = 0.5 + 0.32 * ( catHash( c + o ) - 0.5 ); d = min( d, length( o + h - f ) ); } return 1.0 - smoothstep( 0.29, 0.36, d ); }`).replace('#include <opaque_fragment>', `
          vec3 cn = normalize( vCatN ), cv = normalize( vCatV ); float e = 1.0 - abs( dot( cn, cv ) );
          vec3 edge = mix( vec3( 0.26, 0.10, 0.62 ), vec3( 1.0, 0.62, 0.26 ), smoothstep( - 0.35, 0.55, cn.x ) );
          ${fur ? `vec3 q = vCatP; float x = abs( q.x ), head = step( vCatK, 0.5 ), ear = step( 0.5, vCatK ) * step( vCatK, 1.5 ), nose = step( 1.5, vCatK ) * step( vCatK, 2.5 ), body = step( 2.5, vCatK );
          float cream = head * max( smoothstep( 0.125, 0.165, q.z ) * smoothstep( 0.1, 0.06, q.y ), max( smoothstep( 0.02, - 0.02, q.y ) * smoothstep( 0.0, 0.08, q.z ), ( 1.0 - smoothstep( 0.012, 0.022, length( ( vec2( x - 0.052, q.y - 0.142 ) ) * vec2( 0.6, 1.0 ) ) ) ) * step( 0.06, q.z ) ) );
          vec3 pelt = mix( vec3( 0.80, 0.42, 0.10 ), vec3( 0.92, 0.80, 0.62 ), cream );
          float small = head * smoothstep( 0.02, 0.12, q.z );
          float sp = mix( catSpots( q * ( body > 0.5 ? 21.0 : 24.0 ) ), catSpots( q * 40.0 + 0.37 ), small ) * ( 1.0 - cream );
          float tear = head * step( 0.09, q.z ) * ( 1.0 - smoothstep( 0.0085, 0.0125, abs( x - mix( 0.056, 0.03, smoothstep( 0.0, 0.09, q.y ) ) ) ) ) * step( 0.005, q.y ) * step( q.y, 0.1 );
          // (a small smile that goes up further on one side, a line of teeth just showing there)
          float rise = max( q.x + 0.012, 0.0 ), lip = 0.027 + 3.2 * q.x * q.x + 4.2 * rise * rise, gap = 0.0062 * smoothstep( - 0.03, 0.03, q.x ) * smoothstep( 0.066, 0.05, q.x ), front = head * step( 0.13, q.z ) * step( - 0.046, q.x ) * step( q.x, 0.064 );
          float mouth = front * max( 1.0 - smoothstep( 0.0014, 0.0034, abs( q.y - lip ) ), 1.0 - smoothstep( 0.0012, 0.0028, abs( q.y - lip + gap ) ) ), teeth = front * step( q.y, lip ) * step( lip - gap, q.y ) * step( 0.004, gap ), tooth = abs( fract( q.x * 92.0 ) - 0.5 );
          pelt = mix( mix( pelt, vec3( 0.34, 0.24, 0.17 ), 0.55 ), vec3( 0.012 ), max( max( sp * 0.3, tear * 0.55 ), nose ) ); pelt = mix( pelt, mix( vec3( 1.6, 1.55, 1.4 ), vec3( 0.05 ), smoothstep( 0.4, 0.47, tooth ) ), teeth ); pelt = mix( pelt, vec3( 0.012 ), mouth );
          pelt = mix( pelt, q.z > 0.012 && length( vec2( x - 0.087, q.y - 0.16 ) ) < 0.021 ? vec3( 0.55, 0.38, 0.24 ) : mix( vec3( 0.02 ), vec3( 0.8, 0.5, 0.2 ), smoothstep( 0.172, 0.15, q.y ) ), ear );
          float lit = 0.17 + 0.3 * clamp( 0.45 - cn.y * 0.55 + cn.x * 0.25, 0.0, 1.0 ) * max( 0.0, dot( cn, cv ) ) * ( body > 0.5 ? 0.6 : 1.0 );
          outgoingLight = pelt * vec3( 1.0, 0.9, 0.86 ) * lit * uCatLit + edge * pow( e, 6.0 ) * 0.3;` : 'outgoingLight += edge * pow( e, 6.0 ) * 0.42;'}
          #include <opaque_fragment>`);
      };
      m.customProgramCacheKey = () => 'roof-cheetah' + (fur ? 1 : 0); return m; };
    const cloth = rim(false), fur = rim(true), as = (k: number, l: THREE.BufferGeometry[]) => l.map((g) => { g.setAttribute('part', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(k), 1)); return g; });
    this.skirt = new THREE.Mesh(coat(), cloth);
    // the arms: down from the shoulder, out at the elbow, the hands away in the coat's pockets
    const arms = join([-1, 1].flatMap((k) => [limb([[k * 0.225, 1.48, 0], [k * 0.325, 1.3, -0.035], [k * 0.355, 1.13, -0.03], [k * 0.27, 1.0, 0.045], [k * 0.14, 0.92, 0.06]], [0.085, 0.075, 0.068, 0.062, 0.05]), ball(k * 0.215, 1.475, 0, 0.09, 0.07, 0.095)]));
    this.body.add(this.skirt, new THREE.Mesh(arms, cloth), new THREE.Mesh(collar(), cloth));
    // the head: small and round, a short deep muzzle, round ears set wide, a long neck into the collar
    const skull = join([...as(3, [limb([[0, -0.24, -0.02], [0, -0.1, -0.008], [0, 0.02, 0.01]], [0.085, 0.078, 0.075])]),
      ...as(0, [ball(0, 0.083, 0.03, 0.115, 0.1, 0.118), ball(0, 0.112, 0.092, 0.05, 0.042, 0.055), ball(0, 0.052, 0.125, 0.056, 0.05, 0.085), ball(0, 0.014, 0.12, 0.045, 0.034, 0.068), ...[-1, 1].flatMap((k) => [ball(k * 0.029, 0.046, 0.168, 0.037, 0.032, 0.035), ball(k * 0.068, 0.04, 0.07, 0.048, 0.048, 0.056)])]),
      ...as(1, [-1, 1].map((k) => ball(k * 0.089, 0.163, 0.004, 0.034, 0.034, 0.018))), ...as(2, [ball(0, 0.079, 0.199, 0.021, 0.014, 0.014)])]);
    const whiskers = new THREE.Mesh(join([-1, 1].flatMap((k) => [-1, 0, 1].map((i) => new THREE.PlaneGeometry(0.13, 0.0022).translate(0.065, 0, 0).rotateZ(i * 0.16 - 0.08).rotateY(k > 0 ? 0.35 : Math.PI - 0.35).translate(k * 0.045, 0.045 + i * 0.008, 0.185)))), new THREE.MeshBasicMaterial({ color: 0x15131a, side: THREE.DoubleSide, fog: false }));
    const lens = (k: number) => { const s = new THREE.Shape(); s.moveTo(-0.043, 0.022); s.lineTo(0.043, 0.022); s.quadraticCurveTo(0.045, -0.024, 0.008, -0.027); s.quadraticCurveTo(-0.04, -0.027, -0.043, 0.022); const g = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.003, bevelSegments: 2 }); if (k < 0) g.scale(-1, 1, 1); return g.rotateY(k * 0.3).translate(k * 0.052, 0.1, 0.158); };
    const bar = [new THREE.BoxGeometry(0.03, 0.01, 0.012).translate(0, 0.114, 0.17), ...[-1, 1].map((k) => new THREE.BoxGeometry(0.008, 0.012, 0.16).translate(k * 0.112, 0.117, 0.075))];
    const glasses = new THREE.Mesh(join([lens(-1), lens(1), ...bar]), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false }));
    this.glint = new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.35, fog: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const streaks = new THREE.Mesh(join([-1, 1].flatMap((k) => [0, 1].map((i) => new THREE.PlaneGeometry(i ? 0.004 : 0.011, 0.036).rotateZ(-0.5).rotateY(k * 0.3).translate(k * 0.052 + (i ? 0.012 : -0.004), 0.101, 0.178)))), this.glint);
    this.head.position.set(0, 1.7, 0.02); this.head.add(new THREE.Mesh(skull, fur), whiskers, glasses, streaks); this.head.scale.setScalar(1.55); this.body.add(this.head);
    // the legs: a cat's, up on the toes, seen from the knee down under the coat
    for (const k of [-1, 1]) { const l = new THREE.Group(); l.position.set(k * 0.1, 0.86, -0.02); l.add(new THREE.Mesh(join(as(3, [limb([[0, 0, 0], [0, -0.36, 0.05], [0, -0.62, -0.055], [0, -0.79, 0.0]], [0.09, 0.066, 0.04, 0.036]), ball(0, -0.822, 0.055, 0.047, 0.036, 0.085)])), fur)); this.legs.push(l); this.body.add(l); }
    // the tail: out from under the coat, down and up again, thick to its tip
    this.tail.position.set(0, 0.62, -0.2); this.tail.add(new THREE.Mesh(as(3, [limb([[0, 0.1, 0.05], [0, -0.05, -0.2], [0, -0.2, -0.46], [0, -0.14, -0.74], [0, 0.1, -0.9], [0, 0.3, -0.88]], [0.032, 0.034, 0.034, 0.036, 0.042, 0.03], 9, 30)])[0], fur)); this.body.add(this.tail);
    // a breath of light in the haze behind him, so that black reads against a night sky
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(120,70,190,1)'); gr.addColorStop(0.35, 'rgba(90,50,150,.42)'); gr.addColorStop(0.7, 'rgba(40,20,80,.1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.2, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); this.halo.scale.set(6.5, 6, 1); this.halo.position.y = 1.15; this.halo.renderOrder = -1;
    this.body.scale.setScalar(TALL); this.group.add(this.halo, this.body);
    if (beats.length === 1) this.walkway = walkway(beats[0].slice(1));
    // (drawn after the sign's glow, which would wash over his legs: he stands in front of it)
    this.group.traverse((o) => { o.castShadow = o.receiveShadow = false; const m = (o as THREE.Mesh).isMesh ? (o as THREE.Mesh).material as THREE.Material : null; if (m) { o.renderOrder = m === this.glint ? 41 : 40; m.transparent = true; } });
  }
  /** put him `m` metres along his walk; the way he is going there (yaw), and whether he is in the air */
  private along(B: Beat, m: number) {
    let i = 0, L = 0; for (; i < B.length - 2; i++) { L = Math.hypot(B[i + 1].x - B[i].x, B[i + 1].z - B[i].z); if (m <= L) break; m -= L; }
    const a = B[i], b = B[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z), t = Math.min(1, Math.max(0, m / len)), up = Math.abs(b.y - a.y) > 0.5 * len; this.group.position.lerpVectors(a, b, t);
    if (up) this.group.position.y = a.y + (b.y - a.y) * ease(t) + Math.sin(Math.PI * t) * 0.3;
    this.hop = up; return Math.atan2(b.x - a.x, b.z - a.z);
  }
  /** (Low draws in a few flat tones: the haze would be a disc with an edge) */
  set haze(k: number) { (this.halo.material as THREE.SpriteMaterial).opacity = k; }
  /** how much of him the light finds: little while he walks, a bit more of the face once he looks at you */
  private readonly lit = { value: 0.015 };
  private hop = false;
  /** the steel he crosses the roof on (added to the scene beside him) */
  readonly walkway: THREE.Mesh | null = null;
  /** where to look for him */
  get chest() { return this.v.copy(this.group.position).setY(this.group.position.y + 1.3 * TALL); }
  /** once a frame, before the camera's lens is set. `watching`: this is a view he can be watched in; side 0 the street, 1 the lot */
  update(dt: number, cam: THREE.PerspectiveCamera, side: number, watching: boolean, reduced: boolean) {
    this.t += dt; this.group.visible = watching;
    if (this.side !== side) { if (this.side < 0 || this.beats.length > 1) this.s = 0.3; this.side = side; this.stare = 0; this.staring = false; }
    const B = this.beats[Math.min(side, this.beats.length - 1)], len = B.reduce((n, p, i) => n + (i ? Math.hypot(p.x - B[i - 1].x, p.z - B[i - 1].z) : 0), 0), along = this.along(B, Math.min(1, Math.max(0, this.s)) * len);
    // are you looking at him?
    const chest = this.chest, dist = chest.distanceTo(cam.position); cam.getWorldDirection(this.d); const ang = this.d.angleTo(chest.clone().sub(cam.position).normalize());
    const looking = watching && dist < 70 && ang < CONE;
    // (owner, 2026-12-29: "Make the cheetah walk back to normal after you've fully zoomed in on for 2-3 seconds": the view all the way in, 2.5 s of
    // that, and he is done with you: he turns and walks on, the view eases back, and he looks again only once you have looked away)
    this.held = this.staring && this.zoom > 0.97 && this.near > 0.97 ? this.held + dt : 0;
    if (this.held > 2.5) { this.done = true; this.staring = false; this.stare = 0; this.held = 0; this.lookedOff = 0; }
    if (this.done) { this.lookedOff = looking ? 0 : this.lookedOff + dt; if (this.lookedOff > 1.5) this.done = false; }
    const on = looking && !this.done;
    this.away = on ? 0 : this.away + dt; if (on) this.stare += dt; else if (this.away > 0.5) this.stare = Math.max(0, this.stare - dt * 4);
    if (!this.staring && this.stare > STARE_S) { this.staring = true; this.gone = 0; } if (this.staring && this.away > 1.6) { this.gone += dt; if (this.gone > 0.6) { this.staring = false; this.stare = 0; } }
    // the view closes in once you have looked for a moment, all the way by about the time he turns
    const want = !on ? 0 : ease(Math.min(1, Math.max(0, (this.stare - 0.7) / 5.5))); this.zoom += (want - this.zoom) * Math.min(1, dt * (want < this.zoom ? 2.6 : 3)); if (this.zoom < 1e-3) this.zoom = 0;
    this.near = Math.min(1, Math.max(0, this.near + (this.staring && on ? dt / 6 : -dt / 1.5)));
    // his walk: along the edge, a pause at each end, slower while he is watched, stopped while he looks back
    const pausing = this.wait > 0; if (pausing && !this.staring) this.wait -= dt;
    this.hold += (((this.staring || pausing) ? 0 : on ? 0.6 : 1) - this.hold) * Math.min(1, dt * 3.5);
    const v = this.hop ? PACE * 1.5 : PACE * this.hold; this.s += this.dir * v * dt / len; this.stride += v * dt * 3.5;
    if ((this.s > 1 && this.dir > 0) || (this.s < 0 && this.dir < 0)) { this.dir = -this.dir; this.wait = 2.4; }
    this.along(B, Math.min(1, Math.max(0, this.s)) * len);
    this.halo.position.copy(this.group.position).sub(cam.position).setY(0).normalize().multiplyScalar(1.6).setY(1.4);      // (behind him, never over him)
    const you = Math.atan2(cam.position.x - this.group.position.x, cam.position.z - this.group.position.z);
    const face = this.staring ? you : pausing ? along + (this.dir > 0 ? 1 : -1) * 0.2 + (this.dir > 0 ? 0 : Math.PI) : along + (this.dir > 0 ? 0 : Math.PI);
    this.yaw += wrap(face - this.yaw) * Math.min(1, dt * (this.staring ? 1.5 : 2.4)); this.body.rotation.y = this.yaw;
    const idle = Math.sin(this.t * 0.6) * 0.22 * (this.staring ? 0 : 1), hy = this.staring ? Math.max(-1.25, Math.min(1.25, wrap(you - this.yaw))) : idle, hp = this.staring ? Math.min(0.6, Math.atan2(this.group.position.y + 1.8 * TALL - cam.position.y, Math.hypot(cam.position.x - this.group.position.x, cam.position.z - this.group.position.z))) : 0.05;
    this.headYaw += (hy - this.headYaw) * Math.min(1, dt * 3.4); this.headPitch += (hp - this.headPitch) * Math.min(1, dt * 3.4); this.head.rotation.set(this.headPitch, this.headYaw, 0, 'YXZ');
    const w = this.stride, k = Math.min(1, this.hold), calm = reduced ? 0.3 : 1;
    this.legs[0].rotation.x = Math.sin(w) * 0.42 * k; this.legs[1].rotation.x = -Math.sin(w) * 0.42 * k; this.body.position.y = Math.abs(Math.cos(w)) * 0.022 * k; this.body.rotation.z = Math.sin(w) * 0.022 * k;
    this.skirt.rotation.y = Math.sin(w) * 0.05 * k; this.tail.rotation.set(0.1 * Math.sin(this.t * 1.1) * calm, 0.42 * Math.sin(this.t * 0.9) * calm, 0);
    this.lit.value += ((this.staring ? 0.045 : 0.015) - this.lit.value) * Math.min(1, dt * 1.5);
    const pulse = this.staring ? 0.95 : 0.3 + 0.12 * Math.sin(this.t * 1.7); this.glint.opacity += (pulse - this.glint.opacity) * Math.min(1, dt * 3);
  }
  /** the lens's angle for the view, closed in on him */
  fov(base: number) { return base * (1 - (1 - ZOOM + (ZOOM - CLOSE) * ease(this.near)) * this.zoom); }
  private near = 0;
  /** (tests) */
  report() { return { side: this.side, stare: +this.stare.toFixed(2), staring: this.staring, zoom: +this.zoom.toFixed(3), near: +this.near.toFixed(2), done: this.done, at: this.group.position.toArray().map((n) => +n.toFixed(2)), chest: this.chest.toArray() }; }
}
