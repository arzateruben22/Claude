// What lies on the driver's skin and sleeves (owner, 2026-12-28, with a picture: "Hands should look like this"): the fine furrows and pores,
// veins and tendons, redder knuckles, a man's light arm hair; a suit's weave, a knit's stitches, the folds of a sleeve.
//
// None of it is geometry, a file or a draw call: three small tiles are made here the first time they are asked for, and the arms' own two
// materials read them (arms.ts). Every point of an arm carries where it is on the arm at rest (`aRest`, mm: x toward the thumb, y out of the
// back of the hand, z up the arm, the wrist unbent), so the detail stays on the skin as the hand opens and turns. Where the veins, the tendons
// and the red of the knuckles lie is worked out from that hand's own knuckles, whatever its shape and its grip.
// The Low look (TOON, and the `phone` quality) reads none of it.
import * as THREE from 'three';
import { patch } from '../../preview/car-kit';
import type { V3 } from './geo';

const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
/** a small repeatable stream of numbers 0..1 */
const stream = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return ((seed ^ (seed >>> 15)) >>> 0) / 4294967296; };
const tex = (d: Uint8Array, w: number, h: number, wrap: THREE.Wrapping) => {
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat); t.wrapS = t.wrapT = wrap; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
};
/** smooth noise that repeats every `n` cells each way */
const noise = (n: number, m: number, seed: number) => {
  const r = stream(seed), G = Float32Array.from({ length: n * m }, () => r());
  return (u: number, v: number) => { const x = u * n, y = v * m, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, f = a * a * (3 - 2 * a), g = b * b * (3 - 2 * b), at = (p: number, q: number) => G[(((q % m) + m) % m) * n + (((p % n) + n) % n)]; return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g; };
};
/** heights (mm) over a square of `mm` a side to slopes, red and green, half grey level ground */
const slopes = (H: Float32Array, w: number, h: number, sx: number, sy: number, d: Uint8Array, wrap: boolean, gain = 1) => {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const at = (p: number, q: number) => H[(wrap ? (q + h) % h : Math.min(h - 1, Math.max(0, q))) * w + (wrap ? (p + w) % w : Math.min(w - 1, Math.max(0, p)))];
    d[(j * w + i) * 4] = byte(0.5 + (0.5 * gain * (at(i + 1, j) - at(i - 1, j))) / (2 * sx)); d[(j * w + i) * 4 + 1] = byte(0.5 + (0.5 * gain * (at(i, j + 1) - at(i, j - 1))) / (2 * sy));
  }
};

// ------------------------------------------------------------------------------------------------ the skin's own tile
/** how much skin the tile covers, and how much the hairs' (mm) */
const SKIN_MM = 34, HAIR_MM = 57;
let skinT: THREE.DataTexture | null = null;
/** red, green: the slope of the skin's fine relief; blue: how deep in a furrow (0) or up on its island (1); alpha: hairs */
export function skinTile(): THREE.DataTexture {
  if (skinT) return skinT;
  const N = 256, H = new Float32Array(N * N), d = new Uint8Array(N * N * 4), mm = SKIN_MM / N;
  /** the furrows round islands of skin, longer across the hand than along it: how far a place is from the nearest one (0..1) */
  const cells = (nx: number, ny: number, seed: number) => {
    const r = stream(seed), P = Float32Array.from({ length: nx * ny * 2 }, () => 0.12 + 0.76 * r());
    return (u: number, v: number) => { const x = u * nx, y = v * ny, i0 = Math.floor(x), j0 = Math.floor(y); let a = 9, b = 9; for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) { const k = (((j + ny) % ny) * nx + ((i + nx) % nx)) * 2, e = i + P[k] - x, f = j + P[k + 1] - y, l = e * e + f * f; if (l < a) { b = a; a = l; } else if (l < b) b = l; } return Math.sqrt(b) - Math.sqrt(a); };
  };
  const big = cells(11, 34, 7), small = cells(24, 58, 19), soft = noise(6, 7, 3), wob = noise(9, 9, 5);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N, w = (wob(u, v) - 0.5) * 0.035, a = Math.min(1, big(u + w, v - w) / 0.3), b = Math.min(1, small(u - w, v + w) / 0.34), k = 0.55 + 0.75 * soft(u, v), s = (t: number) => t * t * (3 - 2 * t);
    H[j * N + i] = (0.105 * s(a) + 0.05 * s(b)) * k; d[(j * N + i) * 4 + 2] = byte(0.7 * s(a) + 0.3 * s(b));
  }
  slopes(H, N, N, mm, mm, d, true);
  // hairs: thin, a little bent, most of them lying the same way: down the arm toward the hand and across it, away from the thumb
  const A = new Float32Array(N * N), r = stream(91), px = N / HAIR_MM;
  for (let h = 0; h < 92; h++) {
    let x = r() * N, y = r() * N, a = -Math.PI / 2 - 0.55 + (r() - 0.5) * 1.0; const L = (6 + 9 * r()) * px, turn = ((r() - 0.5) * 0.9) / L, dark = 0.55 + 0.45 * r();
    for (let s = 0; s < L; s += 0.5) { const t = s / L, w = dark * Math.min(1, 6 * t) * (1 - t) ** 0.6, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j; for (const [p, q, g] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) { const k = ((((j + q) % N) + N) % N) * N + ((((i + p) % N) + N) % N); A[k] = Math.max(A[k], w * Math.sqrt(g)); } x += Math.cos(a) * 0.5; y += Math.sin(a) * 0.5; a += turn * 0.5; }
  }
  for (let k = 0; k < N * N; k++) d[k * 4 + 3] = byte(A[k]);
  return (skinT = tex(d, N, N, THREE.RepeatWrapping));
}

// ------------------------------------------------------------------------------------------------ one person's hand and forearm
/** the map's place on the arm at rest: 128 mm across, 256 mm along, from 112 mm past the wrist */
const MAP = { w: 128, h: 256, x0: -64, z0: -112 };
export interface ArmBuild { /** the four knuckles, index first (mm, the hand's own frame) */ kn: V3[]; tendon: number; vein: number; soft: number; /** half the wrist's width (mm) */ wrist: number }
/** red, green: the slope of what lies under the skin (veins, tendons, the knuckles' slack skin); blue: how much of a vein (over half) or a hollow
 *  between tendons (under half) shows there; alpha: how red it is */
export function armMap(b: ArmBuild): THREE.DataTexture {
  const { w, h, x0, z0 } = MAP, H = new Float32Array(w * h), Ve = new Float32Array(w * h), Te = new Float32Array(w * h), d = new Uint8Array(w * h * 4), r = stream(47), K = b.kn;
  const knuckle = (u: number): [number, number] => { const s = Math.max(0, Math.min(2.999, u * 3)), i = Math.floor(s), f = s - i, A = K[i], B = K[i + 1]; return [A[0] + (B[0] - A[0]) * f + (u < 0 ? -u * 26 : 0), A[2] + (B[2] - A[2]) * f]; };
  /** a place on the back of the hand: `u` from the first knuckle (0) to the little finger's (1), `v` from the knuckles (0) to the wrist (1) */
  const P = (u: number, v: number, narrow = 1): [number, number] => { const k = knuckle(u), wx = (0.5 - u) * 1.5 * b.wrist * narrow, t = Math.min(1, v), s = t * t * (3 - 2 * t) * 0.6 + t * 0.4; return [k[0] + (wx - k[0]) * s, k[1] * (1 - v)]; };
  /** a cord through places: `M` keeps the highest there; its half width goes from `w0` to `w1` */
  const cord = (M: Float32Array, pts: [number, number][], w0: number, w1: number, wander: number, ends = 0.12) => {
    const n = pts.length - 1, ph = r() * 6; let L = 0; for (let i = 0; i < n; i++) L += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); const N = Math.ceil(L / 0.7);
    for (let q = 0; q <= N; q++) {
      const t = (q / N) * n, i = Math.min(n - 1, Math.floor(t)), f = t - i, a = pts[Math.max(0, i - 1)], p = pts[i], e = pts[i + 1], g = pts[Math.min(n, i + 2)], cr = (k: 0 | 1) => 0.5 * (2 * p[k] + (e[k] - a[k]) * f + (2 * a[k] - 5 * p[k] + 4 * e[k] - g[k]) * f * f + (3 * p[k] - a[k] - 3 * e[k] + g[k]) * f * f * f);
      const s = q / N, x = cr(0) + wander * (Math.sin(ph + s * L * 0.19) + 0.6 * Math.sin(ph * 2 + s * L * 0.41)), z = cr(1), hw = w0 + (w1 - w0) * s, amp = Math.min(1, s / ends, (1 - s) / ends) * (0.8 + 0.2 * Math.sin(ph + s * L * 0.11)), R = Math.ceil(hw * 2.6), ci = Math.round(x - x0), cj = Math.round(z - z0);
      for (let j = cj - R; j <= cj + R; j++) for (let k = ci - R; k <= ci + R; k++) if (j >= 0 && j < h && k >= 0 && k < w) { const l = ((k + x0 - x) ** 2 + (j + z0 - z) ** 2) / (hw * hw), o = amp * Math.exp(-l); if (o > M[j * w + k]) M[j * w + k] = o; }
    }
  };
  if (b.vein > 0) {
    const up = (x: number, z: number): [number, number] => [x * b.wrist / 28, z];
    cord(Ve, [P(0.17, 0.06), P(0.2, 0.33), P(0.3, 0.6), P(0.2, 0.9), up(17, 34), up(11, 82), up(16, 134)], 1.5, 2.1, 0.7);
    cord(Ve, [P(0.5, 0.08), P(0.5, 0.3), P(0.38, 0.48), P(0.3, 0.6)], 1.3, 1.5, 0.6);
    cord(Ve, [P(0.83, 0.1), P(0.79, 0.36), P(0.68, 0.62), P(0.76, 0.95), up(-17, 38), up(-10, 86), up(-18, 138)], 1.4, 2, 0.8);
    cord(Ve, [P(0.5, 0.3), P(0.6, 0.46), P(0.68, 0.62)], 1.2, 1.3, 0.5);
    cord(Ve, [P(-0.28, 0.5), P(-0.1, 0.74), P(0.06, 1), up(17, 34)], 1.4, 1.6, 0.6);
    cord(Ve, [up(11, 82), up(-2, 104), up(-10, 128)], 1.3, 1.6, 0.8);
  }
  for (let i = 0; i < 4; i++) cord(Te, [P(i / 3, 0.02), P(i / 3, 0.35), P(0.5 + (i / 3 - 0.5) * 0.85, 0.8, 0.55)], 2.3, 1.6, 0.15, 0.2);
  const mott = noise(9, 18, 11), fine = noise(26, 52, 13), slack = noise(16, 90, 17), firm = 1 - b.soft * 0.7;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const o = j * w + i, x = i + x0, z = j + z0; let near = 0; for (const k of K) near = Math.max(near, Math.exp(-((x - k[0]) ** 2) / 95 - (z - k[2]) ** 2 / 130));
    const back = z > -96 && z < 0 ? 1 : 0;
    H[o] = Ve[o] * 0.9 * b.vein + Te[o] * 0.6 * b.tendon * firm + near * (slack(i / w, j / h) - 0.5) * 0.9;
    d[o * 4 + 2] = byte(0.5 + 0.5 * Ve[o] * b.vein - 0.28 * (1 - Te[o]) * back * b.tendon * firm * Math.max(0, 1 - Math.abs(z + 50) / 52));
    d[o * 4 + 3] = byte(0.3 + 0.5 * near + 0.34 * (mott(i / w, j / h) - 0.5) + 0.2 * (fine(i / w, j / h) - 0.5));
  }
  slopes(H, w, h, 1, 1, d, false); return tex(d, w, h, THREE.ClampToEdgeWrapping);
}

export interface SkinLook { map: THREE.DataTexture; /** 0 none .. 1 a man's dark arm hair */ hair: number; hairTone: number; /** how deep the skin's own colour is (0 pale .. 1 the deepest) */ deep: number; /** 0..1: how much the furrows show (a woman's skin is finer) */ rough: number; female: boolean }
/** the skin's detail on the arms' own material (points' `aRest`: where on the arm, mm, and how far past the edge of what is worn there; `aRestN`: the way the skin faces, in the same frame) */
export function skinDetail(m: THREE.MeshStandardMaterial, o: SkinLook) {
  const U = { tSkin: { value: skinTile() }, tArm: { value: o.map }, uHairC: { value: new THREE.Color(o.hairTone) }, uSkinK: { value: new THREE.Vector4(o.hair, o.deep, o.rough, o.female ? 1 : 0) } };
  patch(m, `real${o.hair > 0 ? 'h' : ''}`, (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n#ifndef TOON\nattribute vec4 aRest; attribute vec3 aRestN;\nvarying vec4 vRest; varying vec3 vRestN;\n#endif').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifndef TOON\nvRest = aRest; vRestN = aRestN;\n#endif');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n#ifndef TOON\nuniform sampler2D tSkin, tArm; uniform vec3 uHairC; uniform vec4 uSkinK;\nvarying vec4 vRest; varying vec3 vRestN;\nvec3 armG = vec3( 0.0 ); float armR = 0.0, armAo = 1.0;\n#endif')
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
#ifndef TOON
{
  float deep = uSkinK.y, skin = 1.0 - step( 0.5, vHand.z ), back = smoothstep( 0.0, 0.55, vRestN.y ), wy = smoothstep( 0.25, 0.75, vRestN.y * vRestN.y );
  // the furrows and pores, laid on from the back of the hand and from its side
  vec4 s1 = texture2D( tSkin, vRest.xz * ${(1 / SKIN_MM).toFixed(5)} ), s2 = texture2D( tSkin, vRest.yz * ${(1 / SKIN_MM).toFixed(5)} + 0.37 );
  vec2 g1 = s1.xy * 2.0 - 1.0, g2 = s2.xy * 2.0 - 1.0; float isle = mix( s2.z, s1.z, wy ), fold = clamp( vHand.y, 0.0, 1.0 );
  armG = vec3( g1.x * wy, g2.x * ( 1.0 - wy ), mix( g2.y, g1.y, wy ) ) * uSkinK.z * skin;
  // what lies under it: veins, tendons, the red over the bones
  vec4 mp = texture2D( tArm, ( vRest.xz - vec2( ${MAP.x0.toFixed(1)}, ${MAP.z0.toFixed(1)} ) ) * vec2( ${(1 / MAP.w).toFixed(6)}, ${(1 / MAP.h).toFixed(6)} ) );
  armG.xz += ( mp.xy * 2.0 - 1.0 ) * back * skin;
  float vein = max( 0.0, mp.z - 0.5 ) * 2.0 * back, hollow = max( 0.0, 0.5 - mp.z ) * 2.0 * back, red = mix( 0.3, mp.w, back );
  // (over a finger's own joints: from the folds the hand carries there; and its tip)
  red = max( red, 0.3 + 0.55 * fold * exp( - vHand.x * vHand.x / 60.0 ) );
  vec3 c = diffuseColor.rgb;
  c *= mix( vec3( 0.92, 0.9, 0.86 ), vec3( 1.62, 1.72, 1.82 ), deep );                                  // (the paint is a picture's colour, lit once already: as skin in daylight it came out like wax)
  c *= mix( vec3( 1.05, 1.08, 1.06 ), mix( vec3( 0.99, 0.70, 0.62 ), vec3( 0.80, 0.68, 0.64 ), deep ), clamp( red, 0.0, 1.0 ) );
  c *= mix( vec3( 1.0 ), mix( vec3( 0.80, 0.90, 0.96 ), vec3( 0.80, 0.80, 0.84 ), deep ), vein * 0.75 );
  c *= mix( vec3( 1.0 ), vec3( 0.87, 0.80, 0.75 ), hollow );
  c *= mix( vec3( 1.0 ), mix( vec3( 0.82, 0.74, 0.68 ), vec3( 0.62, 0.55, 0.52 ), deep ), ( 1.0 - isle ) * uSkinK.z * 0.62 );
  float hair = 0.0;
  if ( uSkinK.x > 0.0 ) {
    float h1 = texture2D( tSkin, vRest.xz * ${(1 / HAIR_MM).toFixed(5)}, - 0.7 ).w, h2 = texture2D( tSkin, vRest.yz * ${(1 / HAIR_MM).toFixed(5)} + 0.61, - 0.7 ).w;
    hair = mix( h2, h1, wy ) * uSkinK.x * smoothstep( - 0.55, 0.25, vRestN.y ) * smoothstep( - 72.0, - 30.0, vRest.z ) * ( 1.0 - 0.7 * fold );
    c = mix( c, uHairC, hair * 0.72 );
  }
  // (in the shade of a cuff, a bracelet or a band, close by it)
  armAo = 1.0 - 0.5 * exp( - max( vRest.w, 0.0 ) * 0.42 );
  diffuseColor.rgb = mix( diffuseColor.rgb * mix( vec3( 0.88, 0.74, 0.72 ), vec3( 0.86 ), deep ), c, skin ) * armAo;
  // (skin is oily where it is stretched over bone, dry in its furrows)
  armR = skin * ( mix( 0.0, - 0.12, clamp( red, 0.0, 1.0 ) ) + ( 1.0 - isle ) * 0.16 + hair * 0.1 - 0.1 * deep );
}
#endif`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n#ifndef TOON\nroughnessFactor = clamp( roughnessFactor - 0.05 + armR, 0.34, 0.9 );\n#endif')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n#ifndef TOON\nnormal = armRelief( normal, armG, vRest.xyz, - vViewPosition );\n#endif')
      .replace('void main() {', `#ifndef TOON\n${RELIEF}\n#endif\nvoid main() {`)
      // (light goes a little way into skin: past the edge of the lit side it is red, not grey)
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', `reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	#ifndef TOON
	reflectedLight.directDiffuse += max( saturate( ( dot( geometryNormal, directLight.direction ) + 0.35 ) / 1.35 ) - dotNL, 0.0 ) * directLight.color * BRDF_Lambert( material.diffuseColor ) * vec3( 0.46, 0.2, 0.12 );
	#endif`));
  });
}
/** a normal leaned by a slope (mm in mm, in the frame of `q`, mm) at `p` (m, view) */
const RELIEF = /* glsl */ `vec3 armRelief( vec3 n, vec3 g, vec3 q, vec3 p ) {
  vec3 sx = dFdx( p ), sy = dFdy( p ), r1 = cross( sy, n ), r2 = cross( n, sx ); float det = dot( sx, r1 );
  vec3 v = abs( det ) * n - sign( det ) * 0.001 * ( dot( g, dFdx( q ) ) * r1 + dot( g, dFdy( q ) ) * r2 ); float l = dot( v, v );
  vec3 b = l > 1e-30 ? v * inversesqrt( l ) : n; return dot( b, n ) > 0.25 ? b : n;
}`;

// ------------------------------------------------------------------------------------------------ cloth
export type Weave = 'suit' | 'knit' | 'rib' | 'plain';
/** what a point of the sleeves' mesh is (`aRest.w`, plus how much it folds, 0..0.9) */
export const CLOTH = { none: 0, weave: 1, shirt: 2, rib: 3, strap: 4, mesh: 5, polished: 6 } as const;
/** how much cloth a tile covers round the arm and along it (mm) */
// (the rib: 12 mm a repeat of six ribs, 2 mm a rib. It was 20, and beside the owner's picture of Leila's sleeve, 2026-12-28, its ribs were twice as broad as hers and as deep as corduroy)
const CLOTH_MM: Record<Weave, number> = { suit: 22, knit: 20, rib: 12, plain: 16 };
const clothT = new Map<Weave, THREE.DataTexture>(); let foldT: THREE.DataTexture | null = null;
/** red, green: slope; blue: its thread's tone (half: the cloth's own); alpha: how much light a thread's top takes */
function clothTile(k: Weave): THREE.DataTexture {
  const hit = clothT.get(k); if (hit) return hit;
  const N = 256, H = new Float32Array(N * N), d = new Uint8Array(N * N * 4), mm = CLOTH_MM[k] / N, warp = noise(72, 24, 21), weft = noise(24, 72, 23), big = noise(9, 9, 29), nep = noise(34, 34, 31), TAU = Math.PI * 2;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N; let h = 0, t = 0.5;
    if (k === 'suit' || k === 'plain') {
      // a worsted: threads over and under each other in short slanting steps, some of them a little lighter or thicker
      const n = k === 'suit' ? 22 : 30, x = u * n, y = v * n, tw = k === 'suit' ? 0.5 + 0.5 * Math.sin(TAU * (x + y)) : 0.5 + 0.5 * Math.cos(TAU * x) * Math.cos(TAU * y), a = warp(u, v), b = weft(u, v);
      h = (k === 'suit' ? 0.12 : 0.05) * (0.45 * tw + 0.45 * (a + b)); t = 0.5 + (k === 'suit' ? 0.5 : 0.08) * ((a + b - 1) * 0.75 + 0.42 * (tw - 0.5) + 0.12 * (big(u, v) - 0.5) + 0.28 * (nep(u, v) - 0.5));
    } else {
      // stitches: columns of V's; a rib's columns stand up in rows
      const n = k === 'rib' ? 12 : 14, m = k === 'rib' ? 18 : 20, x = u * n, c = x - Math.floor(x) - 0.5, leg = Math.abs(c) * 2, y = v * m + leg * 0.62, st = 0.5 + 0.5 * Math.cos(TAU * y), leg1 = Math.sin(Math.PI * Math.min(1, leg * 0.94 + 0.03)) ** 0.7;
      const up = k === 'rib' ? Math.cos(TAU * u * 6) : 0; h = 0.13 * leg1 * (0.55 + 0.45 * st) + 0.26 * up; t = 0.5 + 0.2 * (leg1 - 0.75) + 0.12 * (st - 0.5) + 0.09 * up + 0.12 * (warp(u, v) - 0.5);
    }
    H[j * N + i] = h; d[(j * N + i) * 4 + 2] = byte(t); d[(j * N + i) * 4 + 3] = byte(0.5 + 1.2 * (h - 0.05));
  }
  slopes(H, N, N, mm, mm, d, true); const T = tex(d, N, N, THREE.RepeatWrapping); clothT.set(k, T); return T;
}
/** a sleeve's folds, once round the arm and 190 mm along it: long soft creases across it, slanting. Red, green: slope; blue: the shade in them */
function foldTile(): THREE.DataTexture {
  if (foldT) return foldT;
  const w = 96, h = 128, H = new Float32Array(w * h), d = new Uint8Array(w * h * 4), r = stream(5), across = 150, along = 190;
  for (let q = 0; q < 15; q++) {
    const x0 = r() * across, y0 = r() * along, L = 26 + 44 * r(), sl = (r() - 0.5) * 1.3, wd = 3.2 + 3.6 * r(), a = (0.6 + 0.8 * r()) * (q % 3 ? 1 : -0.7), bow = (r() - 0.5) * 0.02;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let x = (i / w) * across - x0, y = (j / h) * along - y0; x -= Math.round(x / across) * across; y -= Math.round(y / along) * along; const c = Math.cos(sl), s = Math.sin(sl), p = x * c + y * s, o = y * c - x * s + bow * p * p; H[j * w + i] += a * Math.exp(-((p / L) ** 2) * 2.2 - (o / wd) ** 2); }
  }
  for (let k = 0; k < w * h; k++) { d[k * 4 + 2] = byte(0.55 + 0.3 * H[k]); d[k * 4 + 3] = 255; }
  slopes(H, w, h, across / w, along / h, d, true, 1.4); return (foldT = tex(d, w, h, THREE.RepeatWrapping));
}
/** a sleeve's cloth on the arms' own material (points' `aRest`: across the arm, along it and across it, mm; what it is) */
export function clothDetail(m: THREE.MeshStandardMaterial, weave: Weave, dark: boolean) {
  const U = { tCloth: { value: clothTile(weave) }, tFold: { value: foldTile() } }, mm = CLOTH_MM[weave];
  patch(m, `cloth-${weave}${dark ? 'd' : ''}`, (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n#ifndef TOON\nattribute vec4 aRest;\nvarying vec4 vRest;\n#endif').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifndef TOON\nvRest = aRest;\n#endif');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n#ifndef TOON\nuniform sampler2D tCloth, tFold;\nvarying vec4 vRest;\nvec3 armG = vec3( 0.0 ); float armR = 0.0, armM = 0.0;\n#endif')
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
#ifndef TOON
if ( vRest.w > 3.5 ) {
  // a watch's band and case: a woven strap, fine metal mesh (rows of links, each half a link on from the last; gone to its even tone where a pixel holds more than one), polished metal
  armM = vRest.w > 4.5 ? 0.82 : 0.0;
  if ( vRest.w < 6.0 ) {
    float r3 = max( dot( vRest.xz, vRest.xz ), 1.0 ); vec3 bx = dFdx( vRest.xyz ), by = dFdy( vRest.xyz ); float mm = vRest.w > 5.0 ? 0.62 : 0.5;
    vec2 q = vec2( atan( vRest.x, vRest.z ) * sqrt( r3 ), vRest.y ) * mm; float px = mm * max( length( bx ), length( by ) );
    armR = 0.04; diffuseColor.rgb *= 1.0 + 0.5 * ( 1.0 - smoothstep( 0.3, 0.8, px ) ) * cos( 6.2832 * q.x ) * cos( 6.2832 * q.y );
  }
} else if ( vRest.w > 0.5 ) {
  // round the arm by its angle (a whole number of tiles, so it closes), along it by its length; the change from pixel to pixel is worked out, not taken from the angle, which jumps once round
  float r2 = max( dot( vRest.xz, vRest.xz ), 1.0 ), rr = sqrt( r2 ), an = atan( vRest.x, vRest.z ) * 0.1591549, kind = floor( vRest.w ), ply = fract( vRest.w ) * 1.111;
  vec3 qx = dFdx( vRest.xyz ), qy = dFdy( vRest.xyz ); vec2 da = vec2( vRest.z * qx.x - vRest.x * qx.z, vRest.z * qy.x - vRest.x * qy.z ) * 0.1591549 / r2;
  const float N = ${Math.round(170 / mm).toFixed(1)}; vec2 uv = vec2( an * N, vRest.y * ${(1 / mm).toFixed(5)} ), ux = vec2( da.x * N, qx.y * ${(1 / mm).toFixed(5)} ), uy = vec2( da.y * N, qy.y * ${(1 / mm).toFixed(5)} );
  float fine = kind > 1.5 && kind < 2.5 ? 0.12 : 1.0; vec4 t = textureGrad( tCloth, uv, ux * 0.8, uy * 0.8 ), f = textureGrad( tFold, vec2( an, vRest.y / 190.0 ), vec2( da.x, qx.y / 190.0 ), vec2( da.y, qy.y / 190.0 ) );
  vec2 g = ( t.xy * 2.0 - 1.0 ) * fine + ( f.xy * 2.0 - 1.0 ) * ply;
  armG = vec3( vRest.z / rr * g.x, g.y, - vRest.x / rr * g.x );
  float tone = ( t.z - 0.5 ) * 2.0 * fine;
  ${dark
    ? 'diffuseColor.rgb = kind < 1.5 ? max( diffuseColor.rgb, vec3( 0.0135, 0.0135, 0.0148 ) ) * max( 0.25, 1.0 + 1.5 * tone ) * ( 0.62 + 0.7 * mix( 0.55, f.z, ply ) ) : diffuseColor.rgb * ( 1.0 + 0.4 * tone );'
    : 'diffuseColor.rgb *= ( 1.0 + 0.55 * tone ) * mix( 1.0, 0.7 + 0.55 * f.z, ply );'}
  armR = 0.14;
}
#endif`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n#ifndef TOON\nroughnessFactor = min( 1.0, roughnessFactor + armR );\n#endif')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n#ifndef TOON\nmetalnessFactor = max( metalnessFactor, armM );\n#endif')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n#ifndef TOON\nif ( vRest.w > 0.5 && vRest.w < 3.5 ) normal = armRelief( normal, armG, vRest.xyz, - vViewPosition );\n#endif')
      .replace('void main() {', `#ifndef TOON\n${RELIEF}\n#endif\nvoid main() {`);
  });
}
