// Cops & Robbers' paint in the world: the balls in the air, the drops a splash throws up, the paint it leaves on the road
// and on the other car, and the loose cash bag. Owner's brief: owner-refs/briefs/cops-robbers-pov-2026-12-21.md.
// The rules are splash.ts; this only draws what they say.
//
// Cost: three draw calls (balls and drops one instanced mesh, marks one, the bag one), fixed pools, one 128 px stamp, no light,
// nothing allocated a frame. The mitt and its globe are splasher.ts (two more).
import * as THREE from 'three';
import { ORIGIN } from './world/Path';
import { NEST_R, PAINT } from './splasher';
import { SPLASH, type Body, type Splash } from './splash';
import { ownTexture } from './render/own-pixels';

const DROPS = 28, BALL_R = 0.17, FOOT_BALL_R = 0.1;
// a ball: its paint lit from inside, a bright soft edge and one highlight, the same by day and night
const BALL_VS = `varying vec3 vN; varying vec3 vV; varying vec3 vC;
void main(){ vC = instanceColor; vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.); vN = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }`;
const BALL_FS = `varying vec3 vN; varying vec3 vV; varying vec3 vC;
void main(){ vec3 n = normalize(vN); float f = pow(1. - max(0., dot(n, normalize(vV))), 2.);
  vec3 c = vC * (.95 + .25 * n.y) + mix(vC, vec3(1.), .55) * f * .9; c = mix(c, vec3(1.), smoothstep(.9, .97, dot(n, normalize(vec3(-.35, .7, .62)))) * .9);
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`;
// a splat: a blob with lobes and flung drops, different for each (its seed), drawn in the shader
const MARK_VS = `attribute vec2 look; varying vec2 vP; varying vec3 vC; varying vec2 vL;
void main(){ vP = position.xy * 2.; vC = instanceColor; vL = look; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`;
const MARK_FS = `varying vec2 vP; varying vec3 vC; varying vec2 vL;
void main(){
  if (vL.y < 0.) {
    // The rival's running lights reflect on the pavement. The skirt and
    // wash share the paint batch, including on the low-detail city setting.
    vec2 p = abs(vP);
    float d = length(max(p - vec2(.36, .51), 0.));
    float strip = 1. - smoothstep(.05, .105, abs(d - .085));
    float wash = 1. - smoothstep(.08, .48, d);
    gl_FragColor = vec4(mix(vC, vec3(1.), .38 * strip), (wash * .67 + strip * .33) * vL.x);
    #include <colorspace_fragment>
    return;
  }
  float a = atan(vP.y, vP.x), r = length(vP), s = vL.y;
  float edge = .5 + .13 * sin(a * 5. + s) + .1 * sin(a * 3. - s * 2.) + .07 * sin(a * 11. + s * 3.);
  float in1 = 1. - smoothstep(edge - .03, edge + .03, r);
  for (int i = 0; i < 5; i++) { float k = float(i) * 1.257 + s; vec2 q = vec2(cos(k), sin(k)) * (.72 + .12 * sin(k * 3.)); in1 = max(in1, 1. - smoothstep(.07, .11, length(vP - q))); }
  float shine = (1. - smoothstep(.07, .22, length(vP - vec2(-.16, .2)))) * .7;
  shine += smoothstep(edge - .1, edge, r) * .32;
  float alpha = in1 * vL.x; if (alpha < .01) discard;
  gl_FragColor = vec4(mix(vC, vec3(1.), shine) * (.9 + .2 * (1. - r)), alpha);
  #include <colorspace_fragment>
}`;

// One draw in the car and on foot. A pleated neck, double cord and two
// opposite stamped medallions so the sack reads from either end of the street.
export function cashBag() {
  const profile = [[0,0],[.29,.012],[.39,.067],[.44,.18],[.43,.32],[.35,.45],[.23,.54],
    [.13,.595],[.17,.61],[.17,.645],[.125,.66],[.24,.79],[.18,.78],[0,.72]];
  const g = new THREE.LatheGeometry(profile.map(([x,y]) => new THREE.Vector2(x,y)), 32);
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const angle = uv.getX(i) * Math.PI * 2, y = pos.getY(i);
    const fold = 1 + Math.cos(8 * angle) * (y > .68 ? .18 : y < .605 ? Math.max(0, y - .34) * .42 : 0);
    pos.setXYZ(i, pos.getX(i) * fold, y + (y > .74 ? .033 * Math.sin(angle * 4) : 0), pos.getZ(i) * fold);
    uv.setY(i, y / .84);
  }
  g.computeVertexNormals();
  const map = ownTexture(128, 128, (x) => {
    const grad = x.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#ffbe20'); grad.addColorStop(.4, '#ffe466');
    grad.addColorStop(.8, '#ffb000'); grad.addColorStop(1, '#c96308');
    x.fillStyle = grad; x.fillRect(0, 0, 128, 128);
    x.fillStyle = '#743615'; x.fillRect(0, 28, 128, 8);
    x.fillStyle = '#ff8841'; x.fillRect(0, 30, 128, 2);
    for (const mid of [32,96]) {
      x.save(); x.translate(mid, 87); x.scale(.26, 1);
      x.beginPath(); x.arc(0,0,29,0,Math.PI*2); x.fillStyle = '#35231a'; x.fill();
      x.lineWidth = 3; x.strokeStyle = '#ffeb93'; x.stroke();
      x.font = 'bold 48px sans-serif'; x.textAlign = 'center'; x.fillStyle = '#ffd344'; x.fillText('$',0,16);
      x.restore();
    }
  });
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: .47, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: .58 }));
}

export class SplashView {
  readonly group = new THREE.Group();
  private readonly balls: THREE.InstancedMesh;
  private readonly marks: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly look: THREE.InstancedBufferAttribute;
  private readonly bag: THREE.Mesh;
  private readonly drops = Array.from({ length: DROPS }, () => ({ t: 1, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, gold: false, r: 0 }));
  private next = 0; private seed = 1; private t = 0;
  private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly p = new THREE.Vector3(); private readonly s = new THREE.Vector3();
  private readonly face = new THREE.Quaternion(); private readonly eye = new THREE.Vector3(); private readonly dir = new THREE.Vector3(); private readonly flat = new THREE.Quaternion();
  private readonly turn = new THREE.Quaternion(); private readonly up = new THREE.Vector3(0, 1, 0); private readonly out = new THREE.Vector3(0, 0, 1);
  private robber = 1;
  private readonly blue = new THREE.Color(PAINT.cop); private readonly gold = new THREE.Color(PAINT.robber);
  /** `origin`: what is taken off a game coordinate to draw it (the drive's own, or the walking page's) */
  constructor(private readonly origin: { x: number; z: number } = ORIGIN) {
    const mat = (vertexShader: string, fragmentShader: string, more: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, toneMapped: false, ...more });
    this.balls = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), mat(BALL_VS, BALL_FS), SPLASH.BALLS + 1 + DROPS);
    const quad = new THREE.PlaneGeometry(1, 1);
    this.look = new THREE.InstancedBufferAttribute(new Float32Array((SPLASH.MARKS + 1) * 2), 2); this.look.setUsage(THREE.DynamicDrawUsage);
    quad.setAttribute('look', this.look);
    this.marks = new THREE.InstancedMesh(quad, mat(MARK_VS, MARK_FS, { transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), SPLASH.MARKS + 1);
    this.marks.material.forceSinglePass = true;
    this.bag = cashBag();
    this.balls.name = 'splash-balls'; this.marks.name = 'splash-marks'; this.bag.name = 'splash-bag';
    for (const im of [this.balls, this.marks]) {
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.setColorAt(0, this.blue); im.instanceColor!.setUsage(THREE.DynamicDrawUsage); im.count = 0;
    }
    for (const o of [this.balls, this.marks, this.bag]) { o.frustumCulled = false; o.castShadow = o.receiveShadow = false; o.userData.retroSkip = true; o.userData.noAO = true; o.visible = false; }
    this.marks.renderOrder = 2;
    this.flat.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
    this.group.add(this.balls, this.marks, this.bag); this.group.name = 'splash-view';
  }
  private random() { this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0; return this.seed / 4294967296; }

  /** drops thrown up where a ball landed (world coordinates), carried on at the splashed car's speed */
  burst(x: number, y: number, z: number, by: number, vx = 0, vz = 0, n = 12) {
    for (let i = 0; i < n; i++) {
      const d = this.drops[this.next]; this.next = (this.next + 1) % DROPS;
      const a = this.random() * 6.283, v = 1.5 + 3 * this.random();
      d.t = 0; d.life = 0.45 + 0.35 * this.random(); d.x = x; d.y = y; d.z = z; d.gold = by === this.robber; d.r = 0.035 + 0.06 * this.random();
      d.vx = vx + Math.cos(a) * v; d.vz = vz + Math.sin(a) * v; d.vy = 2 + 3.2 * this.random();
    }
  }

  /**
   * each frame. `bodies`: the two sides as drawn now (marks on a car follow it; none are drawn on your own, which you
   * sit in). `roles`: which paint each side lobs. `nest`: the scoop in the mitt (null: the toy is away)
   */
  frame(cam: THREE.Camera, dt: number, splash: Splash, bodies: readonly [Body, Body | null], nest: THREE.Object3D | null, night = 0) {
    this.t += dt;
    cam.getWorldPosition(this.eye); cam.getWorldQuaternion(this.face);
    const robber = splash.rules.holder, foot = !!bodies[0].foot, full = foot ? FOOT_BALL_R : BALL_R;
    this.robber = robber;
    let n = 0;
    const put = (x: number, y: number, z: number, r: number, c: THREE.Color, stretch = 1, seated = false) => {
      this.p.set(x, y, z);
      if (!seated) {
        // A lob behind the driver can pass right through the camera. Limit
        // its apparent radius there, without changing its arc or contact.
        r = Math.min(r, .07 * (this.eye.distanceTo(this.p) - .12));
        if (r <= 0) return;
      }
      this.balls.setMatrixAt(n, this.m.compose(this.p, this.q, this.s.set(r, r * stretch, r)));
      this.balls.setColorAt(n++, c);
    };
    this.q.identity();
    for (const b of splash.balls) if (b.on) {
      // it leaves the scoop at the size it sat there and is full size a quarter second out (the computer's: at once)
      const k = b.by === 0 ? Math.min(1, b.t / 0.25) : 1;
      put(b.x - this.origin.x, b.y, b.z - this.origin.z, NEST_R + (full - NEST_R) * k, b.gold ? this.gold : this.blue, 1 + 0.08 * Math.sin(b.t * 30));
    }
    if (nest && splash.tank[0] >= 1 && !splash.rules.done) {
      nest.getWorldPosition(this.p);
      const k = nest.matrixWorld.elements, sc = Math.hypot(k[0], k[1], k[2]);
      put(this.p.x, this.p.y, this.p.z, NEST_R * sc, robber === 0 ? this.gold : this.blue, 1, true);
    }
    for (const d of this.drops) if (d.t < d.life) {
      d.t += dt; d.vy -= 9.8 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      put(d.x - this.origin.x, d.y, d.z - this.origin.z, d.r * Math.max(0, 1 - d.t / d.life), d.gold ? this.gold : this.blue);
    }
    this.balls.count = n; this.balls.visible = n > 0;
    if (n) { this.balls.instanceMatrix.needsUpdate = true; this.balls.instanceColor!.needsUpdate = true; }

    let k = 0;
    const other = bodies[1];
    if (other && !foot) {
      this.p.set(other.x - this.origin.x, other.y + .055, other.z - this.origin.z);
      this.q.setFromAxisAngle(this.up, other.h).multiply(this.flat);
      this.marks.setMatrixAt(k, this.m.compose(this.p, this.q, this.s.set(4.7, 8.3, 1)));
      this.marks.setColorAt(k, robber === 1 ? this.gold : this.blue);
      this.look.setXY(k++, .43 + .46 * night, -1);
    }
    for (const m of splash.marks) {
      if (m.life <= 0 || m.on === 0) continue;
      const age = SPLASH.MARK_S - m.life, grow = Math.min(1, 0.45 + age * 6), size = m.size * grow;
      if (m.on === 1) {
        const b = bodies[1]; if (!b) continue;
        if (b.foot) {
          // on a person: at the chest where it landed, turned to you, just off the clothes
          const fx = Math.sin(b.h), fz = Math.cos(b.h);
          this.p.set(b.x + 0.5 * (fz * m.x + fx * m.z) - this.origin.x, b.y + 1.12 + 0.22 * Math.sin(m.turn), b.z + 0.5 * (-fx * m.x + fz * m.z) - this.origin.z);
          this.dir.subVectors(this.eye, this.p).normalize(); this.p.addScaledVector(this.dir, 0.3);
          this.q.copy(this.face).multiply(this.turn.setFromAxisAngle(this.out, m.turn)); this.s.setScalar(size * 0.42);
          this.marks.setMatrixAt(k, this.m.compose(this.p, this.q, this.s)); this.marks.setColorAt(k, m.gold ? this.gold : this.blue);
          this.look.setXY(k, Math.min(1, m.life / 2) * 0.95, m.turn); k++;
          continue;
        }
        // on the car: at the box's side nearest where it landed, turned to you, a hand's width off the bodywork
        const fx = Math.sin(b.h), fz = Math.cos(b.h);
        this.p.set(b.x + fz * m.x + fx * m.z - this.origin.x, b.y + 0.85, b.z - fx * m.x + fz * m.z - this.origin.z);
        this.dir.subVectors(this.eye, this.p).normalize();
        const along = Math.abs(this.dir.x * fx + this.dir.z * fz), side = Math.abs(this.dir.x * fz - this.dir.z * fx);
        const reach = Math.min((SPLASH.HALF_L - Math.sign(this.dir.x * fx + this.dir.z * fz) * m.z) / Math.max(0.05, along), (SPLASH.HALF_W - Math.sign(this.dir.x * fz - this.dir.z * fx) * m.x) / Math.max(0.05, side));
        this.p.addScaledVector(this.dir, Math.min(3, Math.max(0, reach)) + 0.12);
        this.q.copy(this.face).multiply(this.turn.setFromAxisAngle(this.out, m.turn));
        this.s.setScalar(size * .9);
      } else {
        this.p.set(m.x - this.origin.x, m.y, m.z - this.origin.z);
        this.q.setFromAxisAngle(this.up, m.turn).multiply(this.flat);
        this.s.setScalar(size * (foot ? 0.8 : 1.7));
      }
      this.marks.setMatrixAt(k, this.m.compose(this.p, this.q, this.s));
      this.marks.setColorAt(k, m.gold ? this.gold : this.blue);
      this.look.setXY(k, Math.min(1, m.life / 2) * 0.95, m.turn); k++;
    }
    this.marks.count = k; this.marks.visible = k > 0;
    if (k) { this.marks.instanceMatrix.needsUpdate = true; this.marks.instanceColor!.needsUpdate = true; this.look.needsUpdate = true; }

    const g = splash.bag;
    this.bag.visible = g.on;
    if (g.on) {
      const hop = Math.abs(Math.sin(Math.min(g.t, 0.9) * 5.2)) * Math.max(0, 0.9 - g.t) * 1.6;
      this.bag.position.set(g.x - this.origin.x, g.y + .035 + hop, g.z - this.origin.z);
      this.bag.rotation.y = this.t * 2.4;
      const d = this.eye.distanceTo(this.bag.position);
      this.bag.scale.setScalar(Math.min(foot ? .85 : 1.7, d * .35));
    }
  }
  /** on foot: the bag on the back of the computer while it has it (after frame(); page coordinates) */
  carry(x: number, y: number, z: number, h: number) {
    this.bag.visible = true; this.bag.position.set(x - Math.sin(h) * 0.3, y + 0.82, z - Math.cos(h) * 0.3);
    this.bag.rotation.y = h; this.bag.scale.setScalar(0.62);
  }
  hide() {
    this.balls.visible = this.marks.visible = this.bag.visible = false;
    for (const d of this.drops) d.t = d.life;
  }
}
