// Ultra leap 4 (owner, 2026-12-22), by day on High and Ultra: real crowns for the street palms, shrubs and
// flowers in the beds, and their shade on the ground. Alpha-tested leaf cards, normals bent outward, drawn as one
// instanced mesh a kind over the whole tile window. The tiles keep their old crowns (Retro, dusk and night draw those);
// the street shader folds them away while the cards are in. Two small textures made in code, freed after dark.
import * as THREE from 'three';
import { STREETS_CLOSED } from '../streets-open';
import { shoots } from './city-v2/HarborGarden';
import { ownMade, paintCanvas, pixelsOf } from '../render/own-pixels';

export const PALM = 1, SHRUB = 2;   // (0 was the shade tree: Trees.ts draws those, day and night)
// (what a plant puts in Batch.plants: kind, x, y, z, size (tree and palm: the height), seed)
export const PLANT = 6;

const rnd = (seed: number) => () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

// ---- the street's grain, 256 px, tiling: R aggregate, G slow clouds, B cracks, A blotches. All in one read.
let grain: THREE.DataTexture | null = null, leaves: THREE.DataTexture | null = null;
export function grainTexture() {
  if (grain) return grain;
  const N = 256, r = rnd(7), out = new Uint8Array(N * N * 4);
  const lattice = (n: number) => { const g = Float32Array.from({ length: n * n }, r); return (x: number, y: number) => {
    const u = x / N * n, v = y / N * n, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    const s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), at = (p: number, q: number) => g[(p % n) + (q % n) * n];
    return (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t;
  }; };
  const c = [4, 9, 19, 41].map(lattice), m = [13, 29, 63].map(lattice), wx = lattice(11), wy = lattice(11), f = lattice(128);
  const cells = 7, P = Array.from({ length: cells * cells }, () => [r(), r()]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = (x + y * N) * 4, stone = r();
    out[o] = 255 * Math.min(1, 0.30 * f(x, y) + 0.45 * stone + (stone > 0.93 ? 0.3 : 0) + 0.1);
    out[o + 1] = 255 * Math.min(1, Math.max(0, 0.5 + 1.5 * (0.45 * c[0](x, y) + 0.27 * c[1](x, y) + 0.17 * c[2](x, y) + 0.11 * c[3](x, y) - 0.5)));
    // a crack runs where two cells of a warped Voronoi net meet
    const u = (x + 14 * (wx(x, y) - 0.5) + 5 * (m[1](x, y) - 0.5)) / N * cells, v = (y + 14 * (wy(x, y) - 0.5) + 5 * (m[2](x, y) - 0.5)) / N * cells;
    let d1 = 9, d2 = 9;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const p = Math.floor(u) + i, q = Math.floor(v) + j, g = P[(p + cells) % cells + ((q + cells) % cells) * cells];
      const d = Math.hypot(p + g[0] - u, q + g[1] - v);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    out[o + 2] = 255 * Math.max(0, 1 - (d2 - d1) * 11);
    const b = 0.5 * m[0](x, y) + 0.3 * m[1](x, y) + 0.2 * m[2](x, y);
    out[o + 3] = 255 * Math.min(1, Math.max(0, (b - 0.5) * 2.6 + 0.5));
  }
  grain = new THREE.DataTexture(out, N, N, THREE.RGBAFormat);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.minFilter = THREE.LinearMipmapLinearFilter; grain.magFilter = THREE.LinearFilter;
  grain.generateMipmaps = true; grain.anisotropy = 2; grain.needsUpdate = true;
  return grain;
}

// ---- the leaves: four 128 px cells (R coverage, G shade): a spray of leaves, a palm frond, blades, blossoms.
const leafTexture = () => (leaves ??= ownMade(paintLeaves));
function paintLeaves() {
  const N = 256, [cv, c] = paintCanvas(N, N), r = rnd(31);
  const leaf = (x: number, y: number, a: number, l: number, w: number, s: number) => {
    c.save(); c.translate(x, y); c.rotate(a);
    const g = Math.round(255 * s), path = () => { c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(l * 0.45, -w, l, 0); c.quadraticCurveTo(l * 0.45, w, 0, 0); };
    c.fillStyle = `rgb(${g},${g},${g})`; path(); c.fill();
    const h = Math.round(g * 0.72); c.fillStyle = `rgb(${h},${h},${h})`; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(l * 0.45, w, l, 0); c.fill();
    c.restore();
  };
  const cell = (i: number, j: number, draw: () => void) => { c.save(); c.beginPath(); c.rect(i * 128, j * 128, 128, 128); c.clip(); c.translate(i * 128, j * 128); draw(); c.restore(); };
  cell(0, 0, () => { for (let k = 0; k < 120; k++) {
    const d = 55 * Math.sqrt(1 - k / 128), a = r() * 6.283, q = d * (0.35 + 0.65 * r());
    leaf(64 + q * Math.cos(a), 64 + q * Math.sin(a), a + (r() - 0.5) * 2.2, 11 + 6 * r(), 4 + 2 * r(), 0.34 + 0.5 * (k / 120) + 0.16 * r());
  } });
  cell(1, 0, () => {
    // root at the left, tip at the right: leaflets swept forward off the rib
    for (let k = 0; k < 30; k++) for (const s of [-1, 1]) {
      const t = k / 30, x = 6 + 112 * t, l = 58 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + 0.84 * t)), 0.55) + 6;
      leaf(x, 64, s * (1.15 - 0.75 * t + 0.16 * (r() - 0.5)), Math.min(l, 126 - x + 34), 1.45, 0.5 + 0.45 * r());
    }
    c.fillStyle = 'rgb(225,225,225)'; c.fillRect(0, 62.6, 118, 2.8);
  });
  cell(0, 1, () => { for (let k = 0; k < 46; k++) {
    const a = -Math.PI / 2 + (r() - 0.5) * 1.9;
    leaf(64 + (r() - 0.5) * 40, 126, a, 60 + 60 * r() * Math.cos(a + Math.PI / 2), 2.6 + 2 * r(), 0.35 + 0.6 * r());
  } });
  cell(1, 1, () => { for (let k = 0; k < 34; k++) {
    const x = 14 + 100 * r(), y = 14 + 100 * r(), q = 6 + 4 * r(), s = 0.7 + 0.3 * r(), t = r() * 6;
    for (let p = 0; p < 6; p++) leaf(x, y, t + p * 1.047, q, q * 0.42, s);
    c.fillStyle = 'rgb(110,110,110)'; c.beginPath(); c.arc(x, y, 1.7, 0, 7); c.fill();
  } });
  // Keep the RNG sequence and the three original active cells unchanged.
  if (!STREETS_CLOSED) cell(0, 1, () => shoots(c, leaf));
  const px = pixelsOf(cv, 0).data, out = new Uint8Array(N * N * 2);
  for (let i = 0; i < N * N; i++) { out[i * 2] = px[i * 4 + 3]; out[i * 2 + 1] = px[i * 4 + 3] ? px[i * 4] : 130; }
  const leaves = new THREE.DataTexture(out, N, N, THREE.RGFormat);
  leaves.minFilter = THREE.LinearMipmapLinearFilter; leaves.magFilter = THREE.LinearFilter; leaves.generateMipmaps = true;
  leaves.needsUpdate = true;
  return leaves;
}
// The card textures leave graphics memory while nothing reads them (after dark, in Retro); three uploads them again.
// (neon pass 4: the leaves stay while the look draws them, after dark too; the grain is the day's)
export const releaseDay = (leaf = true) => { grain?.dispose(); if (leaf) leaves?.dispose(); };

// ---- the shapes. A card: centre, half axes, the bent normal, its cell and shade (0..1, dark inside the crown).
class Cards {
  readonly pos: number[] = []; readonly nor: number[] = []; readonly uv: number[] = []; readonly idx: number[] = [];
  put(p: number[], n: number[], u: number, v: number, shade: number, cell: number) { this.pos.push(...p); this.nor.push(...n); this.uv.push(u, v, shade, cell); return this.pos.length / 3 - 1; }
  card(o: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, n: THREE.Vector3, shade: number, cell: number) {
    const f = this.pos.length / 3;
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = o.clone().addScaledVector(a, s).addScaledVector(b, t);
      this.put([p.x, p.y, p.z], [n.x, n.y, n.z], (s + 1) / 2, (t + 1) / 2, shade, cell);
    }
    this.idx.push(f, f + 1, f + 2, f, f + 2, f + 3);
  }
  // a tapered limb of k sides (cell 4: bark)
  limb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, k: number) {
    const d = b.clone().sub(a).normalize(), u = new THREE.Vector3(d.y, -d.x, 0.3).cross(d).normalize(), v = d.clone().cross(u), f = this.pos.length / 3;
    for (let i = 0; i <= k; i++) {
      const t = i / k * Math.PI * 2, n = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v, Math.sin(t));
      for (const [q, r, y] of [[a, r0, 0], [b, r1, 1]] as [THREE.Vector3, number, number][]) this.put([q.x + n.x * r, q.y + n.y * r, q.z + n.z * r], [n.x, n.y, n.z], i / k, y, 0.8, 4);
      if (i < k) this.idx.push(f + 2 * i, f + 2 * i + 2, f + 2 * i + 3, f + 2 * i, f + 2 * i + 3, f + 2 * i + 1);
    }
  }
  geometry() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('card', new THREE.Float32BufferAttribute(this.uv, 4)); g.setIndex(this.idx); g.instanceCount = 0;
    return g;
  }
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
function palmShape() {
  const c = new Cards();
  for (let i = 0; i < 22; i++) {
    // from upright spears in the middle to old fronds hanging against the trunk
    const t = i / 21, a = i * 2.4, up = 1.25 - 1.75 * t, L = 2.75 + 0.55 * Math.sin(i * 1.7), dx = Math.cos(a), dz = Math.sin(a);
    const row = [0, 0.5, 1].map(s => { const lift = Math.sin(up) * s - (0.42 + 0.35 * t) * s * s; return [L * s * Math.max(0.3, Math.cos(up)), L * lift] as const; });
    const f = c.pos.length / 3;
    row.forEach(([d, y], k) => { const s = k / 2, w = 0.56, drop = 0.26 * Math.min(1, 3 * s);
      for (const e of [-1, 0, 1]) {
        const n = V(dx * 0.35 + dz * e * -0.45, 0.8 - 0.5 * t, dz * 0.35 + dx * e * 0.45).normalize();
        c.put([dx * d - dz * e * w, y - Math.abs(e) * drop + 0.05, dz * d + dx * e * w], [n.x, n.y, n.z], s, (e + 1) / 2, (0.55 + 0.45 * s) * (1 - 0.42 * t), i > 19 ? 5 : 1);
      }
      if (k) for (const e of [0, 1]) { const q = f + 3 * (k - 1) + e; c.idx.push(q, q + 3, q + 4, q, q + 4, q + 1); }
    });
  }
  return c.geometry();
}
function shrubShape() {
  const c = new Cards();
  for (let i = 0; i < 4; i++) {
    const a = i * 1.571 + 0.3, n = V(Math.cos(a), 0.7, Math.sin(a)).normalize(), u = V(-Math.sin(a), 0, Math.cos(a));
    c.card(V(0.30 * Math.cos(a), 0.30, 0.30 * Math.sin(a)), u.multiplyScalar(0.62), V(-0.35 * Math.cos(a), 0.40, -0.35 * Math.sin(a)), n, 0.72, 0);
  }
  c.card(V(0, 0.55, 0), V(0.6, 0.05, 0.1), V(-0.1, 0.06, 0.6), V(0, 1, 0), 1, 0);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094, n = V(0.5 * Math.cos(a), 0.9, 0.5 * Math.sin(a)).normalize();
    c.card(V(0.24 * Math.cos(a), 0.52, 0.24 * Math.sin(a)), V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.46), V(-0.34 * Math.cos(a), 0.30, -0.34 * Math.sin(a)), n, 1, 3);
  }
  return c.geometry();
}

export interface PlantLook { dusk: { value: number }; leaf: { readonly value: number }; day: { readonly value: number }; sun: { value: THREE.Vector3 }; sunColor: { value: THREE.Color }; clock: { value: number }; motion: { value: number } }

export class Planting {
  readonly group = new THREE.Group();
  clipFrom: (() => THREE.Plane[] | null) | null = null;
  private readonly kinds: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.Material>[] = [];
  private readonly shade: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  constructor(private readonly look: PlantLook) {
    const map = { get value() { return look.leaf.value > 0 ? leafTexture() : null; } };
    [palmShape(), shrubShape()].forEach((g, i) => this.kinds.push(this.add(g, this.leaf(i + PALM, map), ['anaheim-palms', 'anaheim-shrubs'][i])));
    const q = new THREE.InstancedBufferGeometry(); q.instanceCount = 0;
    q.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 0, 1, -1, 0, 1], 3)); q.setIndex([0, 1, 2, 0, 2, 3]);
    this.shade = this.add(q, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, clipping: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      uniforms: { uDay: look.day, uSun: look.sun, uSunColor: look.sunColor, uLeaf: map },
      // along: metres from the trunk's foot down the sun's shadow; the crown's disc is drawn out by the sun's height
      vertexShader: `attribute vec4 plant; attribute float seed; uniform vec3 uSun; varying vec3 vP; varying vec4 vC; varying float vD;
        #include <clipping_planes_pars_vertex>
        void main() {
          vec2 dir = -normalize(uSun.xz + 1e-5); float cot = min(length(uSun.xz) / max(uSun.y, 0.05), 3.2);
          bool palm = seed < 0.; float R = palm ? 2.5 : 2.55, top = palm ? plant.w - 0.3 : plant.w + 0.5;
          float mid = top * cot, half_ = R * sqrt(1. + (palm ? 0.12 : 0.5) * cot * cot);
          vP = vec3(position.x * R, mix(-0.3, mid + half_, position.z), abs(seed)); vC = vec4(mid, half_, R, palm ? 1. : 0.);
          vec2 at = plant.xz + dir * vP.y + vec2(-dir.y, dir.x) * vP.x;
          vec4 mvPosition = modelViewMatrix * vec4(at.x, 0.075, at.y, 1.); vD = -mvPosition.z;
          if (distance((modelViewMatrix * vec4(plant.x, 0., plant.z, 1.)).xyz, vec3(0.)) > 155.) mvPosition = vec4(0., 0., 1., 1.);
          gl_Position = projectionMatrix * mvPosition;
          #include <clipping_planes_vertex>
        }`,
      fragmentShader: `uniform sampler2D uLeaf; uniform float uDay; uniform vec3 uSun, uSunColor; varying vec3 vP; varying vec4 vC; varying float vD;
        #include <clipping_planes_pars_fragment>
        void main() {
          #include <clipping_planes_fragment>
          vec2 e = vec2(vP.x / vC.z, (vP.y - vC.x) / vC.y); float r = length(e), a = atan(e.y, e.x) + vP.z;
          float s;
          if (vC.w > 0.5) s = smoothstep(0.05, 0.35, 1. - r) * smoothstep(-0.5, 0.5, cos(a * 11.) + 1.0 - 1.5 * r);
          else {
            vec2 q = e * mat2(cos(vP.z), sin(vP.z), -sin(vP.z), cos(vP.z));
            // (two sprays at two scales: patches of sun come through between them)
            float l = max(texture2D(uLeaf, (q * 0.5 + 0.5) * 0.46 + 0.02, 0.8).r, texture2D(uLeaf, (abs(fract(q * 1.1 + 0.3) * 2. - 1.)) * 0.46 + 0.02, 0.6).r);
            s = l * (1. - smoothstep(0.72 + 0.16 * sin(a * 5.), 1., r));
          }
          s = max(s, (1. - smoothstep(0.12, 0.2, abs(vP.x))) * step(vP.y, vC.x));
          // (no sun, no shade: under cloud and in rain it goes)
          s *= 0.62 * smoothstep(0.12, 0.6, uSunColor.r) * uDay * smoothstep(0.06, 0.2, uSun.y) * (1. - smoothstep(90., 140., vD));
          if (s < 0.01) discard;
          gl_FragColor = vec4(0.004, 0.007, 0.016, s);
        }`,
    }), 'anaheim-tree-shade');
    Object.defineProperty(this.shade, 'visible', { get: () => look.day.value > 0, set: () => { /* the day's own */ } });
    this.group.name = 'anaheim-planting';
    // (nothing at all after dark or in Retro, whoever draws)
    Object.defineProperty(this.group, 'visible', { get: () => look.leaf.value > 0, set: () => { /* the look's own */ } });
  }
  private add<M extends THREE.Material>(g: THREE.InstancedBufferGeometry, m: M, name: string) {
    const mesh = new THREE.Mesh(g, m); m.name = mesh.name = name;
    mesh.renderOrder = 1;   // (after the tiles, before the sky: what a front hides costs nothing)
    mesh.frustumCulled = false; mesh.userData.noAO = true; mesh.userData.retroSkip = true;
    mesh.onBeforeRender = () => { const p = this.clipFrom?.() ?? null; if (m.clippingPlanes !== p) m.clippingPlanes = p; };
    this.group.add(mesh);
    return mesh;
  }
  private leaf(kind: number, map: { readonly value: THREE.Texture | null }) {
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaToCoverage: true });
    m.defines = { PLANT: kind };
    m.customProgramCacheKey = () => 'anaheim-plant-' + kind;
    const garden=STREETS_CLOSED || kind!==SHRUB ? '' : `
            vec2 nearBed = abs(plant.xz + vec2(7879.2,8413.75));
            if(max(nearBed.x,nearBed.y) <= 183.) {
              if(card.w < .5) vCard.y += .5/.488;
              else if(card.w > 2.5) {
                // Keep clusters within the crown and expose the stems.
                transformed.xz *= .77;
                transformed.y = transformed.y * .71 + .12;
                vCard.z *= .74;
              }
            }`;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uLeaf: map, uDay: this.look.leaf, uDusk: this.look.dusk, uSunW: this.look.sun, uClock: this.look.clock, uMotion: this.look.motion });
      s.vertexShader = `attribute vec4 plant, card; attribute float seed; uniform float uClock, uMotion; varying vec4 vCard; varying vec2 vPlant; varying vec3 vUp;\n` + s.vertexShader
        .replace('#include <beginnormal_vertex>', `float pa = abs(seed) * 6.2831, ca = cos(pa), sa = sin(pa); mat2 turn = mat2(ca, sa, -sa, ca);
          vec3 objectNormal = normal; objectNormal.xz = turn * objectNormal.xz;`)
        .replace('#include <begin_vertex>', `vec3 transformed = position; vCard = card; vUp = vec3(plant.xz, objectNormal.y); vPlant = vec2(fract(abs(seed) * 7.13), fract(seed * 3.7));
          float gust = sin(uClock * 1.3 + plant.x * 0.13 + position.y) * uMotion;
          #if PLANT == 2
            // (a bed's plants: seed's whole part says blossom or none; gone by 170 m)
            float far = 1. - smoothstep(120., 170., length((modelViewMatrix * vec4(plant.xyz, 1.)).xyz));
            if (card.w > 2.5 && fract(abs(seed) * 7.13) < 0.45) far = 0.;
            ${garden}transformed *= plant.w * far; transformed.x += gust * 0.02 * position.y;
            transformed.xz = turn * transformed.xz; transformed += plant.xyz;
          #else
            transformed.xz = turn * transformed.xz; if (card.w < 3.5) transformed.xz += gust * 0.03 * (0.4 + card.x);
            transformed += vec3(plant.x, plant.y + plant.w, plant.z);
            // (past the haze's end: nothing to draw)
            if (length((modelViewMatrix * vec4(plant.xyz, 1.)).xyz) > 330.) transformed = plant.xyz;
          #endif`);
      s.fragmentShader = `uniform sampler2D uLeaf; uniform float uDay, uDusk; uniform vec3 uSunW; varying vec4 vCard; varying vec2 vPlant; varying vec3 vUp;\n` + s.fragmentShader
        .replace('#include <color_fragment>', `
          float leafA = 1.;
          float dith = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          float bark = step(3.5, vCard.w) * step(vCard.w, 4.5), dry = step(4.5, vCard.w), bloom = step(2.5, vCard.w) * step(vCard.w, 3.5);
          vec2 cellAt = dry > 0.5 || (vCard.w > 0.5 && vCard.w < 1.5) ? vec2(0.5, 0.) : bloom > 0.5 ? vec2(0.5) : vec2(0.);
          vec2 lt = vec2(1., 0.8);
          if (bark < 0.5) {
            vec2 uvL = vCard.xy * 0.488 + 0.006;
            lt = texture2D(uLeaf, cellAt + uvL).rg;
            // (the mips thin a leaf out: lift the coverage as the card shrinks, so a far crown stays full)
            float tex = max(length(dFdx(uvL)), length(dFdy(uvL))) * 256.;
            float cover = lt.r * (1. + (PLANT == 1 ? 0.16 : 0.35) * max(0., log2(max(tex, 1.))));
            // (the multisampled target takes the leaf's edge as coverage: no stair steps. The derivative before any discard)
            leafA = clamp((cover - 0.42) / max(fwidth(cover), 0.02) + 0.5, 0., 1.);
            if (cover < 0.36) discard;
          }
          if (dith >= uDay * 2.) discard;
          #if PLANT == 1
            vec3 lo = vec3(0.035, 0.085, 0.022), hi = vec3(0.20, 0.30, 0.075);
          #else
            vec3 lo = vec3(0.028, 0.070, 0.018), hi = mix(vec3(0.15, 0.25, 0.06), vec3(0.24, 0.27, 0.07), vPlant.y);
          #endif
          vec3 leafC = mix(lo, hi, lt.g * lt.g * 1.15) * (0.35 + 0.75 * vCard.z);
          if (dry > 0.5) leafC = vec3(0.26, 0.17, 0.08) * (0.4 + 0.7 * lt.g);
          if (bloom > 0.5) leafC = (vPlant.x < 0.62 ? vec3(0.85, 0.52, 0.03) : vPlant.x < 0.75 ? vec3(0.80, 0.76, 0.68) : vPlant.x < 0.9 ? vec3(0.62, 0.05, 0.16) : vec3(0.42, 0.14, 0.58)) * (0.35 + 0.65 * lt.g);
          if (bark > 0.5) leafC = vec3(0.17, 0.13, 0.10) * (0.7 + 0.5 * fract(sin(floor(vCard.x * 14.)) * 43.7));
          diffuseColor.rgb = leafC;`)
        .replace('#include <normal_fragment_begin>', `vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;`)
        .replace('#include <opaque_fragment>', `
          #if NUM_DIR_LIGHTS > 0
            // the sun through the leaf: seen against the light, a yellow-green glow
            vec3 sunV = directionalLights[0].direction;
            float through = max(dot(-normalize(vViewPosition), sunV), 0.) * 0.55 + 0.35 * max(-dot(normal, sunV), 0.) + 0.10;
            outgoingLight += (1. - bark) * diffuseColor.rgb * vec3(1.15, 1.2, 0.45) * directionalLights[0].color * RECIPROCAL_PI * through * vCard.z;
          #endif
          {
            // (neon pass 4) after dark: lit from the street below in its colours, most on the hanging fronds; one colour a
            // patch of 24 m, as the low planting takes it (StreetMesh)
            vec2 pc = floor(vUp.xy / 24.); float hk = fract(sin(dot(pc + 3., vec2(41.31, 289.17))) * 43758.5453);
            vec3 upC = hk < 0.3 ? vec3(0.10, 0.85, 0.80) : hk < 0.55 ? vec3(0.95, 0.25, 0.75) : hk < 0.75 ? vec3(0.55, 0.35, 1.0) : vec3(1.0, 0.62, 0.25);
            float under = clamp(0.62 - 0.5 * vUp.z, 0.08, 1.);
            outgoingLight += diffuseColor.rgb * (upC * 1.35 * under + vec3(0.05, 0.08, 0.13)) * uDusk * (0.45 + 0.55 * vCard.z);
          }
          #include <opaque_fragment>
          gl_FragColor.a = leafA;    // (that chunk makes an opaque material's alpha 1)`);
    };
    return m;
  }
  // The window's plants: palms of every tile, shrubs of the nine round the car (they are small by then).
  update(tiles: Map<number, THREE.Mesh>, cx: number, cz: number) {
    const lists: number[][] = [[], [], []], seeds: number[][] = [[], [], []];
    for (const [id, mesh] of tiles) {
      const p = mesh.userData.plants as number[] | undefined, j = Math.round(id / 1000), i = id - j * 1000;
      if (!p) continue;
      const near = Math.max(Math.abs(i - cx), Math.abs(j - cz)) < 2;
      for (let k = 0; k < p.length; k += PLANT) {
        const kind = p[k]; if (kind === SHRUB && !near) continue;
        lists[kind].push(p[k + 1], p[k + 2], p[k + 3], p[k + 4]); seeds[kind].push(p[k + 5]);
      }
    }
    const fill = (g: THREE.InstancedBufferGeometry, a: number[], s: number[]) => {
      let plant = g.getAttribute('plant') as THREE.InstancedBufferAttribute | undefined, seed = g.getAttribute('seed') as THREE.InstancedBufferAttribute;
      if (!plant || plant.count < s.length) {
        // (room to grow, so a tile change is an upload and not a new buffer)
        const n = Math.ceil(s.length * 1.3) + 16; g.dispose();
        g.setAttribute('plant', plant = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute('seed', seed = new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
      }
      plant.array.set(a); seed.array.set(s); plant.needsUpdate = seed.needsUpdate = true; g.instanceCount = s.length;
    };
    this.kinds.forEach((m, k) => fill(m.geometry, lists[k + PALM], seeds[k + PALM]));
    fill(this.shade.geometry, lists[PALM], seeds[PALM].map(s => -s - 0.001));
  }
  dispose() { this.group.removeFromParent(); for (const m of [...this.kinds, this.shade]) { m.geometry.dispose(); m.material.dispose(); } }
}
