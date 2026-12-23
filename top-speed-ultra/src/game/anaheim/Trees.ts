// Anaheim neon pass 4, step 1 (owner, 2026-12-21: "Yes closer to my reference"; owner-refs/briefs/anaheim-neon-pass4-
// 2026-12-21.md): the shade trees. Pass 3 drew each as four faceted lumps on a stick in the tile's batch. Now a tree is
// foliage: a trunk that splits into limbs, and a crown of leaf cards in clusters with the sky showing between them,
// dark inside, lit at the tips. The leaves are one texture made here in code (256 x 256, two bytes a texel: how much
// leaf, how light), shared by every tree and cut by its alpha.
//
// Two instanced meshes, preallocated once and never resized: `near` (Ultra, within TREE_NEAR metres of the eye) and
// `far` (everything else; every tree on the other looks). A tile's trees are twelve numbers each (plantTrees in
// KitRules.ts, at the places Blocks.verge always chose); District.kitView hands over the tiles in view and `place` sorts
// them by distance when that set changes or the eye has moved a few metres. Nothing is allocated on the way.
//
// Light. By day the sun and the sky on a crown lit as one round volume (each card carries the crown's normal, not its
// own), with the cards' depth in the crown baked as shade. After dark the leaves keep a deep green of their own under
// the night's sky glow; the nearest lamp warms the side toward it, and the two nearest signs tint only the leaves that
// face them, falling off with distance. Retro reads the same texture in square cells with flat steps of tone.
import * as THREE from 'three';
import type { CityLook } from './StreetMesh';

/** a tree's numbers: x, y, z, yaw; height (m), crown radius (m), seed 0..1, leaf hue 0..2; two signs, a lamp (codes), 0 */
export const TREE_STRIDE = 12;
export const TREE_NEAR = 44;                     // (Ultra) the close version up to here, swapped over TREE_BAND metres
export const TREE_BAND = 8, TREE_STEP = 5;       // re-sorted each TREE_STEP metres the eye moves
export const TREE_CAP = [48, 288] as const;      // near, far (tests/anaheim-neon4.mjs: the busiest window)
/** the crown's middle and half height, and the fork, for a tree this tall (the shader's own numbers) */
export const crownOf = (T:number) => { const half = T * 0.27, mid = T - half; return { half, mid, fork: mid - half * 0.78 }; };

// ------------------------------------------------------------------------------------------------ the signs' palette
// (the seven neon colours of Neon.ts and a warm white; the people's records use the same codes)
export const SIGN_HEX = [0x00e5ff, 0xff2bd6, 0x9a4dff, 0xffa733, 0x5cf2d0, 0x8bd6ff, 0xff3044, 0xffe2b8];
export const signIndex = (hex:number) => {
  const i = SIGN_HEX.indexOf(hex);
  if (i >= 0) return i;
  let best = 7, bd = Infinity;
  SIGN_HEX.forEach((s, k) => { const d = Math.abs((s >> 16) - (hex >> 16)) + Math.abs(((s >> 8) & 255) - ((hex >> 8) & 255)) + Math.abs((s & 255) - (hex & 255)); if (d < bd) { bd = d; best = k; } });
  return best;
};
const step = (v:number, unit:number, from:number, n:number) => Math.max(0, Math.min(n - 1, Math.round((v - from) / unit)));
/** a sign near a tree, packed exactly into one float: its colour, where it is from the tree's foot (district axes, a
 * quarter of a metre, 32 m either way), its height (0.75 m steps). 0: none. */
export const treeSignCode = (dx:number, dz:number, y:number, colour:number) =>
  1 + colour + 8 * (step(dx, 0.25, -32, 256) + 256 * (step(dz, 0.25, -32, 256) + 256 * step(y, 0.75, 0, 16)));
/** the nearest street lamp (its lens hangs at 7.5 m), half a metre a step, 64 m either way. 0: none. */
export const treeLampCode = (dx:number, dz:number) => 1 + step(dx, 0.5, -64, 256) + 256 * step(dz, 0.5, -64, 256);

// ------------------------------------------------------------------------------------------------ the leaves
export const LEAF_SIZE = 256;
export interface LeafLevel { data:Uint8Array; width:number; height:number }
let levels:LeafLevel[] | null = null;
/**
 * One spray of leaves: some three hundred pointed leaves on a few twigs, growing outward in three layers (dark ones
 * behind, light ones in front, each with its shadow on the one under it), an uneven outline and gaps. Red: how much of
 * the texel is leaf; green: how light. The smaller levels keep the share of the picture that is leaf (each is scaled
 * until as many texels pass the cut), so far trees do not thin out or fill in.
 */
export function leafLevels():LeafLevel[] {
  while (!levels) work().next();
  return levels;
}
// (painted a few leaves at a time, so the game can do it in idle moments long before the first street: leafWarm)
let job:Generator<void> | null = null;
const work = () => job ??= paint();
/** paint the leaves in idle slices of a few milliseconds from here on (Game, with the signs' field) */
export function leafWarm() {
  if (levels || job) return;
  const slice = () => {
    const t = performance.now();
    while (!levels && performance.now() - t < 4) work().next();
    if (levels) return;
    const idle = (globalThis as { requestIdleCallback?: (f:() => void, o?:{ timeout:number }) => void }).requestIdleCallback;
    if (idle) idle(slice, { timeout: 400 }); else setTimeout(slice, 30);
  };
  slice();
}
function* paint():Generator<void> {
  const N = LEAF_SIZE, cover = new Float32Array(N * N), tone = new Float32Array(N * N);
  let s = 20261222 >>> 0;
  const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const put = (x:number, y:number, a:number, v:number) => {
    if (a <= 0 || x < 2 || y < 2 || x >= N - 2 || y >= N - 2) return;
    const i = y * N + x, c = cover[i];
    tone[i] = (tone[i] * c * (1 - a) + v * a) / Math.max(1e-6, c * (1 - a) + a);
    cover[i] = c + (1 - c) * a;
  };
  // how far outside a pointed leaf (half length L, half width w, along (c, q)) a point is
  const edge = (dx:number, dy:number, c:number, q:number, L:number, w:number) => {
    const u = (dx * c + dy * q) / L, k = 1 - u * u;
    return k <= 0 ? 9 : Math.abs(dy * c - dx * q) - w * Math.sqrt(k * Math.sqrt(k)) * (1 - 0.28 * u);
  };
  const leaf = (px:number, py:number, a:number, L:number, w:number, v:number) => {
    const c = Math.cos(a), q = Math.sin(a), rx = Math.abs(c) * L + Math.abs(q) * w * 1.3 + 4, ry = Math.abs(q) * L + Math.abs(c) * w * 1.3 + 4;
    for (let y = Math.max(0, Math.floor(py - ry)); y <= Math.min(N - 1, py + ry); y++) for (let x = Math.max(0, Math.floor(px - rx)); x <= Math.min(N - 1, px + rx); x++) {
      const i = y * N + x, dx = x - px, dy = y - py;
      // the leaf's shadow on what is already there, a little down and to the side
      if (cover[i] > 0) { const sh = 0.5 - edge(dx - 1.5, dy + 2.2, c, q, L + 1.6, w + 1.6) / 2.4; if (sh > 0) tone[i] *= 1 - 0.38 * Math.min(1, sh); }
      const on = Math.min(1, 0.5 - edge(dx, dy, c, q, L, w));
      if (on <= 0) continue;
      const u = (dx * c + dy * q) / L, t = dy * c - dx * q;
      // a fold along the middle (one half in its own shade), a pale midrib, a lighter tip
      put(x, y, on, v * (t > 0 ? 1.08 : 0.86) * (1 + 0.14 * u) + 0.15 * Math.exp(-t * t / 0.6) * (u < 0.8 ? 1 : 0));
    }
  };
  // where the spray reaches in each direction (lobed, so no two sides match), and a few gaps
  const reach = (a:number) => 0.365 + 0.045 * Math.sin(3 * a + 1.1) + 0.035 * Math.sin(5 * a + 2.6);
  const gaps = [[0.30, 0.9, 0.045], [0.24, 2.9, 0.05], [0.32, 4.3, 0.045], [0.12, 5.5, 0.03], [0.34, 5.9, 0.04]].map(([d, a, g]) => [0.5 + d * Math.cos(a), 0.5 + d * Math.sin(a), g]);
  // the twigs, thin and dark, from the middle out
  for (let k = 0; k < 7; k++) {
    const a = k * 0.9 + 0.35 * Math.sin(k * 2.3), n = 90, len = reach(a) * N;
    for (let j = 0; j < n; j++) { const f = j / n, b = a + 0.25 * Math.sin(f * 2.5 + k); put(Math.round(N / 2 + Math.cos(b) * len * f), Math.round(N / 2 + Math.sin(b) * len * f), 0.9 * (1 - 0.5 * f), 0.16); }
  }
  for (const [count, lo, hi, far] of [[120, 0.22, 0.38, 0.95], [135, 0.42, 0.66, 1], [105, 0.68, 0.96, 1.03]]) {
    for (let k = 0; k < count; k++) {
      if (k % 12 === 11) yield;
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * reach(a) * far, x = 0.5 + d * Math.cos(a), y = 0.5 + d * Math.sin(a);
      const L = 8 + 3.8 * r(), v = lo + (hi - lo) * r(), turn = (r() - 0.5) * 2.2;
      if (gaps.some(([gx, gy, g]) => Math.hypot(x - gx, y - gy) < g)) continue;
      leaf(x * N, y * N, a + turn, L, L * (0.38 + 0.08 * r()), v);
    }
  }
  yield;
  const pack = (n:number, c:Float32Array, t:Float32Array, k = 1):LeafLevel => {
    const data = new Uint8Array(n * n * 2);
    for (let i = 0; i < n * n; i++) { data[2 * i] = Math.round(255 * Math.min(1, c[i] * k)); data[2 * i + 1] = Math.round(255 * Math.min(1, t[i])); }
    return { data, width: n, height: n };
  };
  const share = (c:Float32Array, k:number) => { let n = 0; for (let i = 0; i < c.length; i++) if (c[i] * k > 0.5) n++; return n / c.length; };
  const want = share(cover, 1), out = [pack(N, cover, tone)];
  let c = cover, t = tone;
  for (let n = N / 2; n >= 1; n /= 2) {
    yield;
    const c2 = new Float32Array(n * n), t2 = new Float32Array(n * n), m = 2 * n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const p = 2 * y * m + 2 * x, a = c[p] + c[p + 1] + c[p + m] + c[p + m + 1];
      const v = c[p] * t[p] + c[p + 1] * t[p + 1] + c[p + m] * t[p + m] + c[p + m + 1] * t[p + m + 1];
      c2[y * n + x] = a / 4; t2[y * n + x] = a > 1e-4 ? v / a : 0.5;
    }
    let lo = 0.5, hi = 4;
    if (n > 4) for (let j = 0; j < 12; j++) { const k = (lo + hi) / 2; if (share(c2, k) < want) lo = k; else hi = k; }
    out.push(pack(n, c2, t2, n > 4 ? (lo + hi) / 2 : 1.4));
    c = c2; t = t2;
  }
  levels = out; job = null;
}
let texture:THREE.DataTexture | null = null;
/** the shared texture (made on first use; about 171 KB with its levels) */
export function leafTexture() {
  if (texture) return texture;
  const l = leafLevels();
  texture = new THREE.DataTexture(l[0].data, LEAF_SIZE, LEAF_SIZE, THREE.RGFormat, THREE.UnsignedByteType);
  texture.mipmaps = l as unknown as ImageData[];
  texture.generateMipmaps = false; texture.flipY = false; texture.unpackAlignment = 1;
  texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter;
  texture.colorSpace = THREE.NoColorSpace; texture.name = 'anaheim-leaves';
  texture.needsUpdate = true;
  return texture;
}

// ------------------------------------------------------------------------------------------------ the tree
// Crown space: x and z in crown radii, y in half crown heights, from the crown's middle; trunk space: metres, y in
// shares of the fork's height. aTree.x says which (0 trunk, 1 crown), aTree.y how much light reaches the place, aTree.z
// the cluster (1 and up: the shader moves each tree's clusters a little, its limbs' ends with them).
// Wood: a ring of points, aOff from the centre line in metres. Leaves: a card, aCard its corner, size and roll, aOff
// the way it was grown to face; the shader turns each part of the way to the eye, so none is ever seen edge-on.
const CLUSTERS:[number, number, number, number][] = [   // x, y, z, size
  [0.06, 0.66, 0.02, 0.36],
  [0.58, 0.14, 0.12, 0.36], [0.10, 0.06, 0.62, 0.36], [-0.56, 0.20, 0.30, 0.34], [-0.44, 0.10, -0.48, 0.36], [0.24, 0.22, -0.60, 0.34],
  [0.44, -0.38, 0.40, 0.28], [-0.54, -0.36, -0.02, 0.28], [0.28, -0.41, -0.44, 0.26],
  [0.34, 0.50, 0.30, 0.30], [-0.30, 0.54, -0.18, 0.30], [-0.14, 0.40, 0.40, 0.28],
];
function treeGeometry(near:boolean) {
  const pos:number[] = [], nor:number[] = [], off:number[] = [], card:number[] = [], tree:number[] = [], idx:number[] = [];
  let s = near ? 771 : 1337;
  const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const add = (p:number[], n:number[], o:number[], c:number[], t:number[]) => { pos.push(...p); nor.push(...n); off.push(...o); card.push(...c); tree.push(...t); return pos.length / 3 - 1; };
  // a ring of `sides` points round a centre; `u` runs round it once
  const ring = (c:number[], rad:number, sides:number, space:number, light:number, id:number, turn = 0) => {
    const at:number[] = [];
    for (let k = 0; k <= sides; k++) {
      const a = turn + k * 2 * Math.PI / sides, x = Math.cos(a), z = Math.sin(a);
      at.push(add(c, [x, 0.12, z], [x * rad, 0, z * rad], [k / sides, 0, 0, 0], [space, light, id]));
    }
    return at;
  };
  const tube = (a:number[], b:number[]) => { for (let k = 0; k + 1 < a.length; k++) idx.push(a[k], b[k], a[k + 1], a[k + 1], b[k], b[k + 1]); };
  // the bole: flared at the foot, leaning a little, darker up under the crown
  const n = near ? 7 : 4;
  const foot = ring([0, 0, 0], 0.27, n, 0, 0.55, 0), knee = near ? ring([0.015, 0.14, 0.01], 0.17, n, 0, 0.95, 0) : foot;
  const waist = near ? ring([-0.02, 0.6, 0.03], 0.142, n, 0, 0.85, 0) : foot, fork = ring([0.03, 1, 0.02], near ? 0.15 : 0.13, n, 0, 0.5, 0);
  if (near) { tube(foot, knee); tube(knee, waist); tube(waist, fork); } else tube(foot, fork);
  // the limbs: from the fork out to the clusters, each with a branch of its own
  const limbs = near ? [[1, 0.075], [2, 0.07], [3, 0.07], [4, 0.075], [0, 0.08]] : [[1, 0.07], [3, 0.07], [5, 0.07]];
  for (const [c, rad] of limbs) {
    const [x, y, z] = CLUSTERS[c], m = near ? 5 : 3, id = c + 1;
    const a = ring([0.03, 0.965, 0.02], rad * 1.25, m, 0, 0.45, 0, c), end = [x * 0.74, y * 0.8 - 0.06, z * 0.74];
    if (!near) { tube(a, ring(end, rad * 0.5, m, 1, 0.3, id, c)); continue; }
    const mid = [x * 0.40 + 0.05 * Math.sin(c * 2.1), -0.62 + (end[1] + 0.62) * 0.56, z * 0.40 + 0.05 * Math.cos(c * 1.7)];
    const b = ring(mid, rad * 0.82, m, 1, 0.38, id, c);
    tube(a, b); tube(b, ring(end, rad * 0.42, m, 1, 0.34, id, c));
    // the branch: to the next cluster round
    const [bx, by, bz] = CLUSTERS[[9, 6, 11, 7, 8, 10][c]], bid = [9, 6, 11, 7, 8, 10][c] + 1;
    tube(ring(mid, rad * 0.55, 3, 1, 0.34, id, c + 1), ring([bx * 0.8, by * 0.85 - 0.05, bz * 0.8], rad * 0.24, 3, 1, 0.32, bid, c + 1));
  }
  // the leaves
  const leaf = (x:number, y:number, z:number, size:number, light:number, id:number, f:number[]) => {
    const l = Math.hypot(x, y, z) || 1, N = [x / l * 0.95, y / l * 0.8 + 0.22, z / l * 0.95], q = Math.hypot(...N), roll = r() * Math.PI * 2;
    const v = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => add([x, y, z], N.map((k) => k / q), f, [a, b, size, roll], [1, light, id]));
    idx.push(v[0], v[1], v[2], v[0], v[2], v[3]);
  };
  const dir = () => { const a = r() * Math.PI * 2, y = r() * 2 - 1, h = Math.sqrt(1 - y * y); return [h * Math.cos(a), y, h * Math.sin(a)]; };
  // the inside: a few big sprays in the dark, so the crown has a heart
  for (let k = 0; k < (near ? 9 : 3); k++) { const d = dir(); leaf(d[0] * 0.26, d[1] * 0.3 - 0.02, d[2] * 0.26, near ? 1.25 : 1.9, 0.12 + 0.1 * r(), 0, dir()); }
  CLUSTERS.forEach(([cx, cy, cz, cr], c) => {
    const per = near ? (c < 6 ? 9 : 7) : c < 6 ? 3 : c < 9 ? 2 : 1;
    for (let k = 0; k < per; k++) {
      // spread over the cluster's own round (a spiral), pushed toward the crown's outside
      const y = 1 - 2 * (k + 0.5) / per, a = k * 2.4 + c * 1.3 + r() * 0.5, h = Math.sqrt(1 - y * y), e = near ? 0.75 + 0.35 * r() : 0.55;
      const x = cx + h * Math.cos(a) * cr * e, yy = cy + y * cr * e, z = cz + h * Math.sin(a) * cr * e;
      const out = Math.hypot(x, yy * 0.9, z), up = Math.max(-1, Math.min(1, y));
      // how much light gets there: dark in the crown's heart and under each cluster, full at the outer tips
      const light = Math.min(1, Math.max(0.1, 0.18 + 0.82 * Math.pow(Math.min(1, out / 0.98), 1.8) * (0.74 + 0.26 * up) + (yy > 0.35 ? 0.08 : yy < -0.3 ? -0.12 : 0)));
      leaf(x, yy, z, (near ? 1.02 + 0.28 * r() : 1.75 + 0.3 * r()) * (c > 5 && c < 9 ? near ? 0.86 : 0.72 : 1), light, c + 1, dir());
    }
  });
  const g = new THREE.InstancedBufferGeometry();
  for (const [name, a, k] of [['position', pos, 3], ['normal', nor, 3], ['aOff', off, 3], ['aCard', card, 4], ['aTree', tree, 3]] as [string, number[], number][]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, k));
  g.setIndex(idx);
  return g;
}
export const treeGeometries = () => [treeGeometry(true), treeGeometry(false)];

// ------------------------------------------------------------------------------------------------ the shading
const VERT_PARS = /* glsl */ `
  attribute vec3 aOff, aTree; attribute vec4 aCard, aI0, aI1, aI2;
  uniform float urbanClock, urbanMotion, urbanRetro; uniform vec3 treeEye, treeLod;
  float tHash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  vec3 tP, tN;
  // the vertex in the district's frame (tP) and the normal it is lit by (tN)
  void treeApply() {
    float T = aI1.x, R = aI1.y, seed = aI1.z, cy = cos(aI0.w), sy = sin(aI0.w);
    float hs = T * 0.27, mid = T - hs, fork = mid - hs * 0.78;
    // the close and the far version hand over across a few metres: the one's leaves shrink as the other's open
    float d = distance(treeEye.xz, aI0.xz), k = treeLod.z < 0.5 ? 1. : smoothstep(treeLod.x, treeLod.y, d);
    if (treeLod.z < 1.5 && treeLod.z > 0.5) k = 1. - k;
    float leaf = step(0.01, aCard.z);
    if (leaf > 0.5 ? k < 0.02 : k < 0.5) { tP = aI0.xyz; tN = vec3(0., 1., 0.); return; }
    vec3 jig = (vec3(tHash(seed * 91. + aTree.z * 1.7), tHash(seed * 57. + aTree.z * 2.3), tHash(seed * 33. + aTree.z * 3.1)) - 0.5) * vec3(0.26, 0.24, 0.26) * step(0.5, aTree.z);
    vec3 C = aTree.x < 0.5 ? vec3(position.x * T * 0.2, position.y * fork, position.z * T * 0.2) : vec3((position.x + jig.x) * R, mid + (position.y + jig.y) * hs, (position.z + jig.z) * R);
    if (leaf < 0.5) C += aOff * (0.72 + 0.04 * T);
    // the wind: the crown leans and its sprays nod (still with reduced motion)
    float t = urbanClock * urbanMotion, up = C.y / T;
    C.xz += vec2(sin(t * 0.83 + seed * 40.), cos(t * 0.71 + seed * 23.)) * 0.05 * up * up;
    C += leaf * vec3(sin(t * 1.9 + aCard.w * 5.), 0.6 * sin(t * 2.3 + aCard.w * 9.), cos(t * 1.7 + aCard.w * 7.)) * 0.018;
    vec3 D = aI0.xyz + vec3(C.x * cy + C.z * sy, C.y, C.z * cy - C.x * sy);
    vec3 n = vec3(normal.x * cy + normal.z * sy, normal.y, normal.z * cy - normal.x * sy);
    if (leaf > 0.5) {
      // the eye in the district's frame (from the pass's own camera: the sun's in the shadow pass)
      vec3 eye = -vec3(dot(modelViewMatrix[0].xyz, modelViewMatrix[3].xyz), dot(modelViewMatrix[1].xyz, modelViewMatrix[3].xyz), dot(modelViewMatrix[2].xyz, modelViewMatrix[3].xyz));
      vec3 v = normalize(eye - D), g = vec3(aOff.x * cy + aOff.z * sy, aOff.y, aOff.z * cy - aOff.x * sy);
      // (Retro's cards face it square, turned by quarters, so their cells line up)
      bool flat1 = urbanRetro > 0.5;
      vec3 f = flat1 ? v : normalize(v + g * dot(g, v) * 1.5);
      vec3 a = normalize(cross(abs(f.y) > 0.97 ? vec3(1., 0., 0.) : vec3(0., 1., 0.), f)), b = cross(f, a);
      float roll = flat1 ? floor(aCard.w / 1.5708) * 1.5708 : aCard.w, c2 = cos(roll), s2 = sin(roll);
      vec3 q = (a * c2 + b * s2) * aCard.x + (b * c2 - a * s2) * aCard.y;
      D += q * aCard.z * 0.5 * (0.62 + 0.055 * T) * sqrt(k);
      n = normalize(n + 0.42 * q);
    }
    tP = D; tN = n;
  }
`;
const LIGHT_PARS = /* glsl */ `
  uniform vec3 treeNeon[8]; uniform float urbanDusk;
  varying vec4 vTree; varying vec2 vLeaf; varying vec3 vTreeN, vTint, vLamp;
  // a sign's light on the leaves that face it: soft at the edge of its side, gone on the far side, fading with distance
  vec3 treeSign(float code) {
    if (code < 0.5) return vec3(0.);
    float v = code - 1.;
    vec3 S = aI0.xyz + vec3(mod(floor(v / 8.), 256.) * 0.25 - 32., floor(v / 524288.) * 0.75, mod(floor(v / 2048.), 256.) * 0.25 - 32.);
    vec3 L = S - tP; float d = length(L), w = clamp(dot(tN, L / max(d, 0.1)) * 1.1 - 0.1, 0., 1.);
    return treeNeon[int(mod(v, 8.) + 0.5)] * w * sqrt(w) / (1. + d * d / 9.);
  }
  void treeLight() {
    // vTree: the card's uv (wood: round and up the trunk), 1 on a leaf, the light that reaches it; vLeaf: hue and seed
    float leaf = step(0.01, aCard.z);
    vTree = vec4(leaf > 0.5 ? aCard.xy * 0.5 + 0.5 : vec2(aCard.x, tP.y - aI0.y), leaf, aTree.y);
    vLeaf = vec2(aI1.w, aI1.z);
    vTreeN = tN;
    vTint = (treeSign(aI2.x) + treeSign(aI2.y)) * urbanDusk;
    vLamp = vec3(0.);
    if (aI2.z > 0.5) {
      float v = aI2.z - 1.;
      vec3 L = aI0.xyz + vec3(mod(v, 256.) * 0.5 - 64., 7.4, floor(v / 256.) * 0.5 - 64.) - tP; float d = length(L);
      vLamp = vec3(1., 0.74, 0.44) * pow(clamp(dot(tN, L / max(d, 0.1)) * 0.6 + 0.4, 0., 1.), 2.) / (1. + d * d / 40.) * urbanDusk;
    }
  }
`;
const FRAG_PARS = /* glsl */ `
  uniform sampler2D leafMap; uniform float urbanNight, urbanRetro, urbanDusk, urbanRain, leafSoft;
  varying vec4 vTree; varying vec2 vLeaf; varying vec3 vTreeN, vTint, vLamp;
  #if __VERSION__ >= 300
    #define TREE_LOD(uv, l) textureLod(leafMap, uv, l)
  #else
    #define TREE_LOD(uv, l) texture2D(leafMap, uv)
  #endif
  float bHash(vec2 p) { return fract(sin(dot(p, vec2(41.31, 289.17))) * 43758.5453); }
  float bNoise(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(bHash(i), bHash(i + vec2(1., 0.)), f.x), mix(bHash(i + vec2(0., 1.)), bHash(i + vec2(1., 1.)), f.x), f.y); }
`;
const CUT = /* glsl */ `
  float leafA = 1., leafT = 1.;
  if (vTree.z > 0.5) {
    vec2 lt;
    if (urbanRetro > 0.5) {
      // Retro's own cut: the spray in square cells, never under about three pixels (a power of two, so they hold still)
      float cells = exp2(floor(log2(clamp(0.3 / max(length(vec2(dFdx(vTree.x), dFdx(vTree.y))), 1e-5), 4., 34.))));
      lt = TREE_LOD((floor(vTree.xy * cells) + 0.5) / cells, log2(256. / cells)).rg;
      leafA = step(0.40, lt.r); leafT = lt.g;
    } else {
      lt = texture2D(leafMap, vTree.xy).rg;
      // one pixel soft where the target is multisampled (alpha to coverage), a clean cut where it is not
      leafA = clamp((lt.r - 0.5) / max(fwidth(lt.r), 1e-3) + 0.5, 0., 1.);
      if (leafSoft < 0.5) leafA = step(0.5, leafA);
      leafT = lt.g;
    }
    if (leafA < 0.03) discard;
  }
`;
const LEAVES = /* glsl */ `
  // A leaf card smaller than a pixel can be shaded outside its own triangle, where these run past their ends (and the
  // power below then has no answer): held to their range, so no far leaf turns into a glowing square under Ultra's bloom.
  float tHue = vLeaf.x, light = clamp(vTree.w, 0., 1.), leafUp = clamp(vTreeN.y, -1., 1.);
  vec3 tint = clamp(vTint, 0., 2.), lamp = clamp(vLamp, 0., 1.);
  vec3 kSpill = vec3(0.);
  if (vTree.z > 0.5) {
    vec3 deep = tHue < 0.5 ? vec3(0.018, 0.050, 0.012) : tHue < 1.5 ? vec3(0.014, 0.046, 0.020) : vec3(0.030, 0.052, 0.010);
    vec3 pale = tHue < 0.5 ? vec3(0.185, 0.330, 0.062) : tHue < 1.5 ? vec3(0.130, 0.280, 0.085) : vec3(0.280, 0.345, 0.060);
    // light: each leaf's own tone, darker the deeper it sits in the crown, new growth at the outer tips
    float tone = leafT * (0.30 + 0.70 * light);
    if (urbanRetro > 0.5) tone = (floor(tone * 3.2) + 0.5) / 3.2;
    diffuseColor.rgb = mix(deep, pale, clamp(tone * 1.05, 0., 1.)) * (0.24 + 0.76 * light) * (0.92 + 0.16 * vLeaf.y);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.35, 1.18, 0.7), smoothstep(0.62, 1., tone) * 0.5);
    diffuseColor.rgb *= 1. - 0.18 * urbanRain;
    // by day the ground's light comes back up into the shaded side
    kSpill = diffuseColor.rgb * vec3(0.17, 0.19, 0.12) * (0.75 - 0.45 * leafUp) * (1. - urbanNight);
    if (urbanNight > 0.01) {
      // after dark: the leaf's own green, sunk to a blue-green by the night's sky, black in the crown's heart; the lamp
      // warms the side toward it, and a sign's colour takes the place of the green only on the leaves that face it
      vec3 leafC = diffuseColor.rgb, sky = mix(vec3(0.025, 0.042, 0.06), vec3(0.24, 0.34, 0.46), pow(leafUp * 0.5 + 0.5, 1.7));
      float face = (0.10 + 0.90 * leafT) * light * (0.35 + 0.65 * light), t = max(tint.r, max(tint.g, tint.b));
      vec3 lit = leafC * (sky * 1.6 + lamp * 4.2 * face) + lamp * 0.034 * face;
      lit = mix(lit, lit * 0.45, clamp(t * 2.2, 0., 1.)) + tint * face * (0.17 + 0.70 * leafT * leafT);
      if (urbanRetro > 0.5) { float l = max(max(lit.r, lit.g), max(lit.b, 1e-4)), q = (floor(l * 26. + 0.6)) / 26.; lit *= clamp(q / l, 0.55, 1.6); }
      kSpill += lit * urbanNight;
    }
  } else {
    // bark: long broken ridges, warm grey, darker where the crown shades it
    float ridge = bNoise(vec2(vTree.x * 21., vTree.y * 2.3 + vLeaf.y * 9.)), fine = bNoise(vec2(vTree.x * 47., vTree.y * 7.));
    float b = mix(ridge, fine, 0.35);
    if (urbanRetro > 0.5) b = floor(b * 3.) / 2.4;
    diffuseColor.rgb = mix(vec3(0.050, 0.036, 0.026), vec3(0.235, 0.180, 0.130), b) * light * (1. - 0.3 * urbanRain);
    kSpill = diffuseColor.rgb * vec3(0.12, 0.11, 0.09) * (1. - urbanNight) + (diffuseColor.rgb * vec3(0.17, 0.20, 0.26) + (diffuseColor.rgb + 0.01) * lamp * 1.8 + (diffuseColor.rgb * 0.8 + 0.045) * tint * 1.5) * urbanNight;
  }
`;
export interface TreeUniforms { night:{value:number}; look:CityLook }
const SOFT = { value: 0 };
function hook(sh:THREE.WebGLProgramParametersWithUniforms, u:TreeUniforms, eye:{value:THREE.Vector3}, lod:{value:THREE.Vector3}, depth:boolean) {
  Object.assign(sh.uniforms, { urbanNight: u.night, urbanRetro: u.look.retro, urbanClock: u.look.clock, urbanMotion: u.look.motion, urbanRain: u.look.rain, urbanDusk: u.look.dusk,
    leafMap: { value: leafTexture() }, leafSoft: SOFT, treeEye: eye, treeLod: lod, treeNeon: { value: SIGN_HEX.map((h) => new THREE.Color(h)) } });
  sh.vertexShader = VERT_PARS + (depth ? 'varying vec4 vTree;\n' : LIGHT_PARS) + sh.vertexShader
    .replace('#include <beginnormal_vertex>', 'treeApply(); vec3 objectNormal = tN;')
    .replace('#include <project_vertex>', depth ? '#include <project_vertex>' : `#include <project_vertex>
      if (urbanRetro > 0.5 && aCard.z > 0.01) {
        // (Retro) the crown's depth pressed toward its middle: the ink from depth draws the crown's outline, not each leaf
        vec4 q = projectionMatrix * modelViewMatrix * vec4(aI0.x, aI0.y + aI1.x * 0.73, aI0.z, 1.);
        gl_Position.z = mix(q.z / q.w, gl_Position.z / gl_Position.w, 0.10) * gl_Position.w;
      }`)
    .replace('#include <begin_vertex>', depth ? 'treeApply(); vec3 transformed = tP; vTree = vec4(aCard.xy * 0.5 + 0.5, step(0.01, aCard.z), 1.);' : 'vec3 transformed = tP; treeLight();');
  if (depth) {
    sh.fragmentShader = 'uniform sampler2D leafMap; varying vec4 vTree;\n' + sh.fragmentShader
      .replace('#include <alphatest_fragment>', 'if (vTree.z > 0.5 && texture2D(leafMap, vTree.xy).r < 0.5) discard;');
    return;
  }
  sh.fragmentShader = FRAG_PARS + sh.fragmentShader
    .replace('#include <color_fragment>', '#include <color_fragment>\n' + CUT + LEAVES)
    // (the crown is lit as one round mass: the normal is the crown's, from either side of a card)
    .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += kSpill;')
    // sunlight through the leaves: the side away from the sun glows a yellow-green where the crown is thin
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        if (vTree.z > 0.5) reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.15, 1.25, 0.55) * directionalLights[0].color * (0.09 * light * (1. - urbanNight)) * clamp(0.6 - dot(normal, directionalLights[0].direction), 0., 1.);
      #endif`)
    .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a = leafA;');
}

export class Trees {
  readonly group = new THREE.Group();
  readonly near:THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshLambertMaterial>;
  readonly far:THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshLambertMaterial>;
  private readonly data:THREE.InstancedInterleavedBuffer[] = [];
  private readonly eye = { value: new THREE.Vector3() };
  private readonly depth:THREE.MeshDepthMaterial;
  readonly visible = [0, 0];
  /** how many sorts, and trees left out over a mesh's capacity (tests hold it at 0) */
  readonly stats = { sorts: 0, dropped: 0 };
  clipFrom:(() => THREE.Plane[] | null) | null = null;
  constructor(u:TreeUniforms) {
    this.group.name = 'anaheim-trees';
    // (the near mesh: 1; the far one: 2 on Ultra, 0, no hand-over, on the looks that draw every tree with it)
    this.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    const lods = [1, 2].map((m) => ({ value: new THREE.Vector3(TREE_NEAR - TREE_BAND, TREE_NEAR, m) }));
    this.farLod = lods[1].value;
    this.depth.onBeforeCompile = (sh) => hook(sh, u, this.eye, lods[0], true);
    this.depth.customProgramCacheKey = () => 'anaheim-trees-depth';
    const make = (geo:THREE.InstancedBufferGeometry, m:number) => {
      const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
      mat.name = 'anaheim-trees'; mat.alphaToCoverage = true;
      mat.onBeforeCompile = (sh) => hook(sh, u, this.eye, lods[m], false);
      mat.customProgramCacheKey = () => 'anaheim-trees';
      const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(TREE_CAP[m] * TREE_STRIDE), TREE_STRIDE);
      buf.setUsage(THREE.DynamicDrawUsage);
      for (let k = 0; k < 3; k++) geo.setAttribute('aI' + k, new THREE.InterleavedBufferAttribute(buf, 4, k * 4));
      geo.instanceCount = 0;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = m ? 'anaheim-trees-far' : 'anaheim-trees-near';
      // (cards cut by alpha and turned to the eye: the occlusion pass, which draws whole triangles, leaves them out)
      mesh.frustumCulled = false; mesh.userData.noAO = true;
      mesh.onBeforeRender = (r) => {
        SOFT.value = (r.getRenderTarget()?.samples ?? 0) > 0 ? 1 : 0;
        const p = this.clipFrom?.() ?? null, own = mesh.material as THREE.Material;
        if (own.clippingPlanes !== p) own.clippingPlanes = p;
      };
      this.data.push(buf); this.group.add(mesh);
      return mesh;
    };
    const [a, b] = treeGeometries();
    this.near = make(a, 0); this.far = make(b, 1);
    this.near.customDepthMaterial = this.depth;
  }
  private readonly farLod:THREE.Vector3;
  counts() { return { near: this.visible[0], far: this.visible[1] }; }
  /** the near trees throw the sun's shadow (Ultra, by day: the moon's is not worth a second draw) */
  set shadows(on:boolean) { this.near.castShadow = on; }

  /** Put the trees of the tiles in view into the two meshes by their distance from the eye (district metres). */
  place(tiles:readonly Float32Array[], x:number, z:number, detail:boolean) {
    this.eye.value.set(x, 0, z);
    this.farLod.z = detail ? 2 : 0;
    const A = this.data[0].array as Float32Array, B = this.data[1].array as Float32Array, S = TREE_STRIDE;
    // (each side of the hand-over keeps the trees the eye can reach before the next sort)
    const near = (TREE_NEAR + TREE_STEP + 1) ** 2, far = (TREE_NEAR - TREE_BAND - TREE_STEP - 1) ** 2;
    let a = 0, b = 0, dropped = 0;
    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i];
      for (let k = 0; k < t.length; k += S) {
        const d = (t[k] - x) ** 2 + (t[k + 2] - z) ** 2;
        if (detail && d < near) { if (a < TREE_CAP[0]) { for (let j = 0; j < S; j++) A[a * S + j] = t[k + j]; a++; } else dropped++; }
        if (!detail || d > far) { if (b < TREE_CAP[1]) { for (let j = 0; j < S; j++) B[b * S + j] = t[k + j]; b++; } else dropped++; }
      }
    }
    this.show(this.near, 0, a); this.show(this.far, 1, b);
    this.stats.sorts++; this.stats.dropped = dropped;
  }
  private show(m:THREE.Mesh<THREE.InstancedBufferGeometry>, k:number, n:number) {
    const buf = this.data[k];
    m.geometry.instanceCount = n; m.visible = n > 0; this.visible[k] = n;
    buf.clearUpdateRanges?.(); buf.addUpdateRange?.(0, Math.max(1, n) * TREE_STRIDE); buf.needsUpdate = true;
  }
  /** the eye between two sorts (the hand-over and the cards follow it every frame) */
  look(x:number, z:number) { this.eye.value.set(x, 0, z); }
  /** GPU bytes: the instance buffers and the leaves (the geometry is under 60 KB) */
  get bytes() { return (TREE_CAP[0] + TREE_CAP[1]) * TREE_STRIDE * 4 + leafLevels().reduce((s, l) => s + l.data.length, 0); }
  dispose() {
    this.group.removeFromParent();
    for (const m of [this.near, this.far]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    this.depth.dispose();
    texture?.dispose();
  }
}
