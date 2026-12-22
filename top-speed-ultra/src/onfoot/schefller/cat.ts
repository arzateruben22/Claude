// Mezz, the building's cat (short for Mezzanine). An orange tabby in a magenta collar, seven rigid parts, no
// skeleton, one draw call: the parts' matrices are uniforms, set here from five poses that ease into each other.
// Each visit she is somewhere else, from the lobby to the fifth floor; you can pet her, and she purrs. She only ever
// moves house while you are on another storey, so nobody sees her go.
import * as THREE from 'three';
import { LEVEL } from './room';
import type { LevelId } from './levels';

export const CAT_NAME = 'Mezz';
export type Pose = 'sit' | 'loaf' | 'sleep' | 'groom' | 'stretch';
export interface CatSpot { level: LevelId; x: number; z: number; /** above the storey's floor (a sill, a sofa) */ y: number; turn: number; pose: Pose; /** for the concierge: "by the mail" */ where: string }
/** fourteen spots: four in the lobby, two or three on each storey, and the stair windows */
export const SPOTS: CatSpot[] = [
  { level: 'L', x: -21.15, z: -101.45, y: 1.1, turn: 0.35, pose: 'loaf', where: 'right here on my desk' }, { level: 'L', x: -30.05, z: -100.78, y: 0.47, turn: 0.5, pose: 'sleep', where: 'on the good sofa' },
  { level: 'L', x: -12.2, z: -93.1, y: 0, turn: 0.2, pose: 'sit', where: 'at the front glass, watching the traffic' }, { level: 'L', x: -7.0, z: -101.9, y: 0, turn: -0.5, pose: 'groom', where: 'by the mail' },
  { level: '2', x: -2.0, z: -112.4, y: 0, turn: 0.15, pose: 'stretch', where: 'on two, up the long hall' }, { level: '2', x: 12.75, z: -98.28, y: 0.53, turn: Math.PI, pose: 'sleep', where: 'on two, on the window bench' },
  { level: '2', x: -14.6, z: -98.45, y: 0, turn: Math.PI, pose: 'loaf', where: 'on two, outside eleven' }, { level: '3', x: -6.3, z: -99.55, y: 0, turn: 0.1, pose: 'sit', where: 'on three, waiting for the lift' },
  { level: '3', x: 14.12, z: -98.75, y: 0.42, turn: 1.35, pose: 'sit', where: 'on three, in the window' }, { level: '3', x: -1.4, z: -121.6, y: 0, turn: -1.4, pose: 'groom', where: 'on three, by number seven' },
  { level: '4', x: 11.75, z: -98.28, y: 0.53, turn: Math.PI, pose: 'loaf', where: 'on four, on the bench' }, { level: '4', x: -19.0, z: -99.3, y: 0, turn: 1.4, pose: 'stretch', where: 'on four, down the west hall' },
  { level: '5', x: 14.12, z: -99.2, y: 0.42, turn: 1.6, pose: 'loaf', where: 'on five, looking at the ballpark' }, { level: '5', x: -2.5, z: -127.2, y: 0, turn: 1.5, pose: 'sleep', where: 'on five, outside four' },
];

type T = [number, number, number, number, number, number, number?, number?, number?];   // x y z, rx ry rz, sx sy sz
//            torso                         head                          fore left                    fore right                  haunches                      tail                          tail's tip
const POSES: Record<Pose, T[]> = {
  sit:     [[0, .205, -.01, -1.02, 0, 0], [0, .405, .105, 0, 0, 0], [.045, .235, .105, .04, 0, 0], [-.045, .235, .105, .04, 0, 0], [0, .085, -.075, 0, 0, 0], [.03, .035, -.2, 0, -1.9, 0], [.215, .035, -.13, 0, -.55, 0]],
  loaf:    [[0, .115, 0, -.05, 0, 0, 1.12, 1.05, 1], [0, .225, .205, .05, 0, 0], [.05, .07, .19, 1.45, 0, 0, 1, .42, 1], [-.05, .07, .19, 1.45, 0, 0, 1, .42, 1], [0, .085, -.11, 0, 0, 0, 1.05, .95, 1], [.06, .035, -.22, 0, -1.5, 0], [.2, .035, -.1, 0, -.2, 0]],
  sleep:   [[-.02, .088, -.01, 0, .25, 0, 1.3, .82, .92], [.115, .075, .13, .15, 1.75, .3], [.1, .04, .1, 1.5, .9, 0, 1, .5, 1], [.03, .035, .15, 1.5, 1.3, 0, 1, .5, 1], [-.05, .075, -.1, 0, -.4, 0, 1.15, .82, 1], [-.12, .035, -.14, 0, -.55, 0], [-.18, .035, .055, 0, .75, 0]],
  groom:   [[0, .2, -.01, -.95, 0, 0], [.01, .375, .13, .5, .25, .1], [.05, .28, .12, -1.35, -.35, 0], [-.045, .235, .105, .04, 0, 0], [0, .085, -.075, 0, 0, 0], [-.03, .035, -.2, 0, 1.9, 0], [-.215, .035, -.13, 0, .55, 0]],
  stretch: [[0, .19, -.02, .33, 0, 0, 1, 1, 1.12], [0, .19, .27, -.25, 0, 0], [.05, .115, .2, -.95, 0, 0, 1, .95, 1], [-.05, .115, .2, -.95, 0, 0, 1, .95, 1], [0, .2, -.18, .5, 0, 0, .8, 1.15, .85], [0, .3, -.24, .95, 0, 0], [0, .455, -.35, 1.75, 0, 0]],
};

function build() {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], part: number[] = [], idx: number[] = [];
  const O = [0.80, 0.40, 0.13], C = [0.95, 0.87, 0.72], N = [0.72, 0.30, 0.30], M = [0.72, 0.05, 0.28], K = [0.03, 0.035, 0.03], E = [0.72, 0.74, 0.22];
  // an ellipsoid; `paint` picks a colour from where on it a corner is; tag 1 marks an eye (it can shut)
  const blob = (p: number, x: number, y: number, z: number, rx: number, ry: number, rz: number, seg: number, rows: number, paint: number[] | ((dx: number, dy: number, dz: number) => number[]), tag = 0) => {
    const b = pos.length / 3;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2, e = (j / rows - 0.5) * Math.PI, dx = Math.sin(a) * Math.cos(e), dy = Math.sin(e), dz = Math.cos(a) * Math.cos(e);
      pos.push(x + dx * rx, y + dy * ry, z + dz * rz); const l = Math.hypot(dx / rx, dy / ry, dz / rz); nor.push(dx / rx / l, dy / ry / l, dz / rz / l); col.push(...(typeof paint === 'function' ? paint(dx, dy, dz) : paint)); part.push(p, tag);
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const q = b + j * (seg + 1) + i, s = q + seg + 1; if (j) idx.push(q, q + 1, s + 1); if (j < rows - 1) idx.push(q, s + 1, s); }
  };
  blob(0, 0, 0, 0, .088, .098, .2, 12, 8, (_x, y, z) => (y < -.35 || (z > .7 && y < .3) ? C : O));
  blob(1, 0, 0, 0, .074, .066, .07, 12, 8, (_x, y, z) => (z > .55 && y < .05 ? C : O)); blob(1, 0, -.022, .052, .034, .024, .03, 8, 5, C); blob(1, 0, -.008, .08, .009, .006, .006, 5, 3, N);
  for (const s of [-1, 1]) {
    blob(1, s * .029, .012, .0605, .0135, .0125, .006, 8, 4, E, 1); blob(1, s * .029, .012, .0645, .0045, .0105, .004, 6, 4, K, 1);
    // ears: a cone each, cream inside
    const b = pos.length / 3, ex = s * .042, tip = [ex + s * .014, .118, -.004]; for (const [x, y, z, c] of [[ex - s * .024, .052, .018, C], [ex + s * .028, .036, .012, C], [ex + s * .004, .04, -.026, O]] as [number, number, number, number[]][]) { pos.push(x, y, z); nor.push(s * .3, .4, .86); col.push(...c); part.push(1, 0); }
    pos.push(...tip); nor.push(s * .3, .8, .5); col.push(...O); part.push(1, 0); for (const [i, j] of [[0, 1], [1, 2], [2, 0]]) { idx.push(b + i, b + j, b + 3, b + j, b + i, b + 3); }
    blob(s > 0 ? 2 : 3, 0, -.1, 0, .027, .125, .03, 7, 6, (_x, y) => (y < -.6 ? C : O)); blob(s > 0 ? 2 : 3, 0, -.215, .016, .028, .02, .04, 7, 4, C);
    blob(4, s * .062, 0, .01, .052, .085, .105, 8, 6, O); blob(4, s * .07, -.066, .1, .027, .02, .055, 7, 4, C);
  }
  blob(1, 0, -.058, -.012, .058, .012, .056, 10, 3, M); blob(1, 0, -.07, .046, .011, .012, .005, 6, 4, [0.9, 0.72, 0.25]);
  blob(5, 0, 0, .1, .021, .021, .118, 7, 6, O); blob(6, 0, 0, .085, .019, .019, .105, 7, 6, (_x, _y, z) => (z > .5 ? C : O));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 2)); g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.2, 0), 0.6); return g;
}

export class Cat {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  spot = SPOTS[0]; spotI = 0;
  /** seconds of petting left; how pleased she is (0..1); how often she has been petted this visit */
  petting = 0; joy = 0; pets = 0;
  private bones = Array.from({ length: 7 }, () => new THREE.Matrix4()); private now: number[][]; private t = 0; private gaze = 0;
  private e = new THREE.Euler(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3();
  constructor() {
    this.now = POSES.sit.map(full);
    this.mesh = new THREE.Mesh(build(), new THREE.ShaderMaterial({
      name: 'schefller-cat', uniforms: { ...LEVEL, uBones: { value: this.bones }, uLit: { value: new THREE.Vector2(1, 0.3) }, uOpen: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute vec3 aCol; attribute vec2 aPart; uniform mat4 uBones[7]; uniform float uOpen; varying vec3 vC, vN, vL; varying float vPart;
        void main() { vec3 p = position; if ( aPart.y > 0.5 ) p.y = 0.012 + ( p.y - 0.012 ) * max( uOpen, 0.12 ); int i = int( aPart.x + 0.5 ); mat4 b = uBones[ i ];
          vL = position; vC = aCol; vPart = aPart.x; vN = normalize( mat3( modelMatrix ) * mat3( b ) * normal ); gl_Position = projectionMatrix * modelViewMatrix * b * vec4( p, 1.0 ); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uLamp, uDay; uniform vec2 uLit; uniform float uGain; varying vec3 vC, vN, vL; varying float vPart;
        void main() {
          vec3 c = vC; float fur = step( 0.6, c.r ) * step( c.b, 0.3 ) * step( c.g, 0.6 );
          float s = vPart < 0.5 ? sin( vL.z * 78.0 + sin( vL.y * 30.0 ) * 0.8 ) : vPart < 1.5 ? sin( vL.x * 120.0 ) * step( 0.028, vL.y ) : vPart < 3.5 ? sin( vL.y * 90.0 ) : sin( vL.z * 85.0 );
          c *= 1.0 - fur * 0.42 * smoothstep( 0.25, 0.6, s );
          vec3 n = normalize( vN ); float k = 0.62 + 0.38 * n.y;
          gl_FragColor = vec4( c * ( uLamp * uLit.x + uDay * uLit.y ) * k * uGain, 1.0 );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.name = 'schefller-cat';
  }
  /** go to a spot; `lit` is the baked light there (lamps, daylight) */
  place(i: number, floorY: number, lit: [number, number]) {
    this.spotI = i; const s = this.spot = SPOTS[i]; this.mesh.position.set(s.x, floorY + s.y, s.z); this.mesh.rotation.y = s.turn; this.now = POSES[s.pose].map(full); this.petting = 0; this.joy = 0;
    this.mesh.material.uniforms.uLit.value.set(lit[0], lit[1]); this.mesh.updateMatrixWorld(); this.update(0, null, false);
  }
  pet() { this.petting = 3.6; this.pets++; }
  /** once a frame while she is in view. `you`: where to look (local metres) */
  update(dt: number, you: { x: number; z: number } | null, still: boolean) {
    this.t += dt; this.petting = Math.max(0, this.petting - dt); this.joy += ((this.petting > 0 ? 1 : 0) - this.joy) * Math.min(1, dt * 3);
    // petted, a sleeper wakes into a loaf and the busy ones sit up; then she goes back to what she was doing
    const rest = this.spot.pose, pose = this.petting > 0 ? (rest === 'sleep' || rest === 'loaf' ? 'loaf' : 'sit') : rest;
    const target = POSES[pose], k = 1 - Math.exp(-dt * 4.5), t = this.t, w = still ? 0 : 1, breath = Math.sin(t * (pose === 'sleep' ? 1.5 : 2.3)) * 0.02 * w;
    let look = 0; if (you && pose !== 'sleep') { const a = Math.atan2(you.x - this.spot.x, you.z - this.spot.z) - this.spot.turn, d = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.hypot(you.x - this.spot.x, you.z - this.spot.z) < 5 && Math.abs(d) < 1.9) look = Math.max(-1.05, Math.min(1.05, d)); }
    this.gaze += (look - this.gaze) * Math.min(1, dt * 3.2);
    for (let i = 0; i < 7; i++) {
      const a = this.now[i], b = target[i]; for (let j = 0; j < 9; j++) a[j] += ((b[j] ?? 1) - a[j]) * k;
      let [x, y, z, rx, ry, rz, sx, sy, sz] = a;
      if (i === 0) { sx += breath; sy += breath * 0.7; } if (i === 1) { ry += this.gaze + this.joy * 0.18 * Math.sin(t * 2.1) * w; rx -= this.joy * 0.32; y += breath * 0.12 + this.joy * 0.012; if (pose === 'groom') rx += 0.12 * Math.sin(t * 6) * w; }
      if (i === 2 && pose === 'groom') rx += 0.14 * Math.sin(t * 6) * w; if (i > 4) { const f = Math.sin(t * (1.1 + this.joy) + i) * (pose === 'sleep' ? 0.02 : 0.09 + 0.1 * this.joy) * w; if (pose === 'stretch') rz += f * 2; else ry += f; }
      this.bones[i].compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz)), this.s.set(sx, sy, sz));
    }
    const blink = still ? 1 : Math.sin(t * 0.9) > 0.985 ? 0.1 : 1; this.mesh.material.uniforms.uOpen.value = pose === 'sleep' ? 0 : Math.min(blink, 1 - 0.85 * this.joy);
  }
  get triangles() { return this.mesh.geometry.index!.count / 3; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
const full = (v: T) => Array.from({ length: 9 }, (_, j) => v[j] ?? 1);
