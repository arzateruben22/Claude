// The Splasher: Cops & Robbers' paint launcher (owner, 2026-12-21: "the gun isn't actually a gun";
// owner-refs/briefs/cops-robbers-pov-2026-12-21.md, build plan 5). A padded oven-mitt of a glove worn on the right hand:
// cream padding, coral finger pads and cuff, a clear globe of glowing paint on the back of the hand and a shallow open
// scoop over the knuckles with the next paint ball in it. The hand tosses the ball up and out, as you would a snowball.
// Round and soft all over: no tube, handle, trigger, sight or straight edge, from any side.
//
// Frame (metres): the middle of the fist at 0, the fingers toward -z, the back of the hand up (+y), the thumb toward -x.
// Two draw calls (the mitt, its colours in the vertices; the globe, glass and paint drawn by one small shader), under
// 2,000 triangles, no texture, no light. The ball in the scoop is one of the paint balls' own instances (splashView.ts).
import * as THREE from 'three';

export const PAINT = { cop: 0x2f8dff, robber: 0xffb51f } as const;   // blue and gold, as the round's two sides are everywhere
const CREAM = 0xfff2d4, CREAM2 = 0xffcf83, CORAL = 0xff5353, MINT = 0x16ecc5, SUN = 0xffcf45;

/** where the next ball sits, and how big it is there */
export const NEST = new THREE.Vector3(0, 0.099, -0.108), NEST_R = 0.034;
const GLOBE = new THREE.Vector3(0, 0.098, -0.004), GLOBE_R = 0.049;

/** `sleeve`: on foot there is no arm behind it, so a forearm in your jacket's colour runs from the cuff out of the view */
function merged(sleeve?: number): THREE.BufferGeometry {
  const pos: number[] = [], nrm: number[] = [], col: number[] = [], idx: number[] = [];
  const add = (g: THREE.BufferGeometry, m: THREE.Matrix4, hex: number, shade?: (x: number, y: number, z: number) => number) => {
    g.applyMatrix4(m);
    const base = pos.length / 3, P = g.attributes.position, N = g.attributes.normal, c = new THREE.Color(hex);
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = shade ? shade(x, y, z) : 1;
      pos.push(x, y, z); nrm.push(N.getX(i), N.getY(i), N.getZ(i)); col.push(c.r * k, c.g * k, c.b * k);
    }
    for (let i = 0; i < g.index!.count; i++) idx.push(base + g.index!.getX(i));
    g.dispose();
  };
  const at = (x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  const ball = (w: number, h: number) => new THREE.SphereGeometry(1, w, h);
  // the padding: a fat round mitt, quilted (three soft dark seams across its back), and its thumb
  add(ball(18, 11), at(0, 0.004, 0.002, 0.081, 0.066, 0.104), CREAM, (_x, y, z) => (y > -0.02 ? 1 - 0.16 * Math.pow(Math.max(0, Math.cos(z * 95)), 12) : 0.9));
  add(ball(10, 8), at(-0.076, 0.004, -0.018, 0.034, 0.034, 0.052, 0, 0.42, 0), CREAM2);
  add(ball(8, 6), at(-0.09, 0.004, -0.052, 0.024, 0.026, 0.026), CORAL);
  // four fat finger pads round the front
  for (let i = 0; i < 4; i++) add(ball(8, 6), at(-0.048 + i * 0.032, -0.004, -0.083 - (i === 1 || i === 2 ? 0.011 : 0), 0.0185, 0.032, 0.026), CORAL);
  // the cuff: two squashy rings
  const ring = (r: number, t: number, a = 6, b = 14) => new THREE.TorusGeometry(r, t, a, b);
  add(ring(0.057, 0.021), at(0, 0.002, 0.092, 1, 0.94, 0.9), CORAL);
  add(ring(0.052, 0.018), at(0, 0.002, 0.121, 1, 0.94, 0.85), MINT);
  // the globe's seat, and the scoop: an open dish, wider than it is deep, tipped up and away
  add(ring(0.037, 0.011, 5, 12), at(GLOBE.x, 0.064, GLOBE.z, 1, 1, 0.9, Math.PI / 2), MINT);
  const dish = at(0, 0.078, -0.106, 1, 1, 1, -0.3);
  const bowl = (r: number, flip: boolean) => {
    const g = new THREE.SphereGeometry(r, 14, 4, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38);
    g.translate(0, r * 0.36, 0); g.scale(1, 0.62, 1);
    g.computeVertexNormals();
    if (flip) { const I = g.index!; for (let i = 0; i < I.count; i += 3) { const t = I.getX(i + 1); I.setX(i + 1, I.getX(i + 2)); I.setX(i + 2, t); } const N = g.attributes.normal; for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i)); }
    return g;
  };
  add(bowl(0.05, false), dish, SUN); add(bowl(0.0485, true), dish, SUN, () => 0.92);
  const rim = new THREE.TorusGeometry(0.0475, 0.0085, 5, 14); rim.rotateX(Math.PI / 2);
  add(rim, dish, CORAL);
  if (sleeve !== undefined) {
    const arm = new THREE.CylinderGeometry(0.05, 0.075, 0.6, 12, 1, true); arm.rotateX(-Math.PI / 2);
    add(arm, at(0.02, -0.03, 0.42, 1, 0.94, 1, 0.12, 0.06), sleeve);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return g;
}

// the globe: clear glass with the paint in it, filled to `level` (0 empty .. 1 full), the surface level in the car's frame
const GLOBE_VS = `varying vec3 vP; varying vec3 vE; void main(){ vP = position; vE = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const GLOBE_FS = `uniform vec3 paint; uniform float level, r, time; varying vec3 vP; varying vec3 vE;
void main(){
  vec3 n = normalize(vP), d = normalize(vP - vE);
  float rim = pow(1. - abs(dot(n, d)), 2.5);
  float wave = sin(n.x * 4. + time * 3.) * .05 + cos(n.z * 9. + time * 2.) * .023;
  float y = (mix(-.88, .68, level) + wave) * r;
  vec3 c = mix(vec3(.05, .19, .31), vec3(.74, .98, 1.), rim); float a = .42 + rim * .55;
  if (vP.y < y) { float k = clamp((vP.y / r + 1.) * .5, 0., 1.); c = paint * (.45 + .94 * k) + rim * .18;
    c += vec3(.38) * smoothstep(y - .005, y, vP.y);
    a = .99; }
  else if (d.y < 0.) {
    float t = (y - vP.y) / d.y; vec3 q = vP + d * t;
    if (dot(q, q) < r * r) { c = mix(paint, vec3(1.), .28) * 1.15; a = .95; }
  }
  float shine = smoothstep(.93, .985, dot(n, normalize(vec3(-.45, .75, .5))));
  shine = max(shine, smoothstep(.989, .999, dot(n, normalize(vec3(.08, .8, .5)))));
  c = mix(c, vec3(.76,.96,1.), rim * .6 + shine * .92); a = max(a, shine * .96);
  gl_FragColor = vec4(c, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Splasher {
  readonly group = new THREE.Group();
  /** the ball in the scoop (splashView.ts draws it here) */
  readonly nest = new THREE.Object3D();
  private readonly hand = new THREE.Group();
  private readonly glass: THREE.ShaderMaterial;
  private readonly mitt: THREE.MeshStandardMaterial;
  private toss = 9; private level = 1; private up = 0;
  readonly tris: number;
  constructor(sleeve?: number) {
    const g = merged(sleeve), globe = new THREE.SphereGeometry(GLOBE_R, 16, 10);
    this.mitt = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.47, envMapIntensity: 0.62, emissive: 0xffffff, emissiveIntensity: 0 });
    // (a little of its own light at night, in its own colours, so the toy reads in a dark cabin)
    this.mitt.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor;'); };
    this.glass = new THREE.ShaderMaterial({ uniforms: { paint: { value: new THREE.Color(PAINT.cop) }, level: { value: 1 }, r: { value: GLOBE_R }, time: { value: 0 } }, vertexShader: GLOBE_VS, fragmentShader: GLOBE_FS, transparent: true, depthWrite: true });   // (on foot it hides the lines the page's outline draws round what is behind it)
    const a = new THREE.Mesh(g, this.mitt), b = new THREE.Mesh(globe, this.glass);
    a.name = 'splasher'; b.name = 'splasher-globe'; b.position.copy(GLOBE);
    b.userData.retroSkip = true; b.userData.noAO = true; b.renderOrder = 4;
    for (const m of [a, b]) { m.frustumCulled = false; m.castShadow = m.receiveShadow = false; m.userData.retroNoCast = true; }
    // Roll the scoop inwards over the palm. The cuff stays on the wrist.
    if (sleeve === undefined) { this.hand.rotation.set(0, .14, .16); this.hand.position.x = -.012; }
    this.nest.position.copy(NEST);
    this.hand.add(a, b, this.nest);
    this.group.add(this.hand); this.group.name = 'splasher-hand'; this.group.visible = false;
    this.tris = (g.index!.count + globe.index!.count) / 3;
  }
  /** the hand tossed a ball */
  flick() { this.toss = 0; }
  /** `worn` 0..1: the hand is off the wheel (0: the toy is away); `tank` 0..4 balls; reduced motion holds the hand still */
  frame(dt: number, worn: number, robber: boolean, tank: number, night: number, still: boolean) {
    this.group.visible = worn > 0.02;
    if (!this.group.visible) return;
    this.up = worn;
    this.group.scale.setScalar(0.35 + 0.65 * worn);
    this.toss += dt;
    const t = this.toss, k = still || t > 0.42 ? 0 : t < 0.09 ? t / 0.09 : 1 - (t - 0.09) / 0.33, e = k * k * (3 - 2 * k);
    this.hand.rotation.x = .38 * e; this.hand.position.y = .021 * e; this.hand.position.z = -.026 * e;
    this.level += (Math.min(1, tank / 4) - this.level) * (1 - Math.exp(-dt * 9));
    const u = this.glass.uniforms;
    (u.paint.value as THREE.Color).setHex(robber ? PAINT.robber : PAINT.cop);
    u.level.value = this.level; if (!still) u.time.value += dt;
    this.mitt.emissiveIntensity = 0.035 + 0.29 * night;
  }
  get worn() { return this.up; }
}
