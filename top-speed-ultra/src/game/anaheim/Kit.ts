// Anaheim neon pass 3 (owner, 2026-12-21: "Yes closer to my reference"; owner-refs/briefs/anaheim-neon-pass3-2026-12-21.md):
// the street-level kit. Each family is ONE InstancedMesh, created once at its capacity with a preallocated instance
// buffer (DynamicDrawUsage) and never resized. The tile build (StreetMesh.tile -> Batch.kit) makes the records: for
// each family three Float32Arrays (the instance matrix, the colour, four numbers of kind data), sorted by ring. When the
// tile window or the set of tiles in view changes, District calls Kit.compact, which copies only the visible tiles'
// records into the buffers with TypedArray.set (no allocation) and uploads one range. Nothing is allocated on the GPU
// after the constructor; no draw call is added per piece; the families are one draw each.
//
// Rings: 0 the whole 5x5 window on Ultra (frames, ledges, cornices, housings, awnings), and the 3x3 on the other looks;
// 1 the inner 3x3 tiles on every look; 2 the inner 3x3 on Ultra only (pipes, conduit, roof plant, the busier crowd).
// The kinds' detail (louvres, fan grilles, corrugation, mouldings, stripes, scallops) is drawn by the shader from each
// piece's own local coordinates: no texture. The materials are MeshLambertMaterial hooked with onBeforeCompile (as the
// tiles' streetMaterial), so Retro's Stylizer converts them as it converts the tiles (ink edges from depth for free).
import * as THREE from 'three';
import type { CityLook } from './StreetMesh';
import { MIRROR_LAYER, MIRROR_OUT, MIRROR_PARS, mirrorUniforms } from './Mirror';
import { crowdDepth, crowdGeometry, crowdMaterial, crowdTarget, mergeParts } from './Crowd';

export const REC_M = 16, REC_C = 3, REC_I = 4;
export const FAMILIES = ['blocks', 'awnings', 'crowd', 'parked'] as const;
export const F_BLOCK = 0, F_AWNING = 1, F_CROWD = 2, F_PARKED = 3;
// capacities (records drawn at once); the busiest window measured is logged by tests/anaheim-neon3.mjs
export const KIT_CAP = [8448, 512, 512, 128];   // (review repair: blocks 5,120 -> 7,168 for the bigger frontage; pass 4, step 3: 8,448 for the fronts, +0.12 MB)
/** (pass 4) metres within which a person throws a shadow by day */
export const CROWD_NEAR = 40;
// K1's kinds (the first number of a record's kind data); the shader draws each one's detail
export const K = {
  LEDGE: 0, CORNICE: 1, PILASTER: 2, REVEAL: 3, DOOR: 4, LIGHTBOX: 5, HOUSING: 6, BRACKET: 7, AC: 8, METER: 9,
  ROLLER: 10, ROLLERBOX: 11, PIPE: 12, CONDENSER: 13, TANK: 14, MAST: 15, SCAFFOLD: 16, FENCE: 17, LAMPHEAD: 18,
  LAMPMAST: 19, STRIP: 20, SHOPBACK: 21, SILL: 22, BOLLARD: 23, CANOPY: 24, LED: 25, BLOCK: 26, GLASS: 27, AWNING: 32, MARQUEE: 33,
} as const;

// One tile's records while it is built: per family a list of 23 numbers a record (16 matrix, 3 colour, 4 kind data)
// and its ring.
export class KitBuilder {
  readonly rec: number[][][] = FAMILIES.map(() => [[], [], []]);
  private col = new THREE.Color();
  /** (pass 4) a person: its walk's start, height and heading, its size (1 = 1.75 m), and the seven codes of Crowd.ts */
  person(ring:number, x:number, y:number, z:number, size:number, yaw:number, dress:number, signA:number, signB:number, bits:number, len:number, phase:number, lamp:number) {
    const c = Math.cos(yaw) * size, s = Math.sin(yaw) * size;
    this.rec[F_CROWD][ring].push(c, 0, -s, 0, 0, size, 0, 0, s, 0, c, 0, x, y, z, 1, dress, signA, signB, bits, len, phase, lamp);
  }
  /** a box-like piece: centre, size along its own x (w), y (h) and z (d), turned `yaw` about y (Batch.box's angle) */
  put(f:number, ring:number, x:number, y:number, z:number, w:number, h:number, d:number, yaw:number, colour:number, kind:number, emit = 0, seed = 0, rim = 0) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    this.col.setHex(colour);
    // (column-major: local x -> (c, 0, -s), local z -> (s, 0, c), as THREE's rotation.y)
    this.rec[f][ring].push(c * w, 0, -s * w, 0, 0, h, 0, 0, s * d, 0, c * d, 0, x, y, z, 1,
      this.col.r, this.col.g, this.col.b, kind, emit, seed % 4096, rim);
  }
  /** pack the lists: per family { m, c, i, n: [ring 0, ring 1, ring 2] } (ring 0 first, then 1, then 2) */
  pack() {
    return this.rec.map((rings) => {
      const n = rings.map((r) => r.length / 23), total = n[0] + n[1] + n[2];
      const m = new Float32Array(total * REC_M), c = new Float32Array(total * REC_C), i = new Float32Array(total * REC_I);
      let k = 0;
      for (const r of rings) for (let j = 0; j < r.length; j += 23, k++) {
        for (let a = 0; a < 16; a++) m[k * 16 + a] = r[j + a];
        c[k * 3] = r[j + 16]; c[k * 3 + 1] = r[j + 17]; c[k * 3 + 2] = r[j + 18];
        i[k * 4] = r[j + 19]; i[k * 4 + 1] = r[j + 20]; i[k * 4 + 2] = r[j + 21]; i[k * 4 + 3] = r[j + 22];
      }
      return { m, c, i, n };
    });
  }
}
export type TileKit = ReturnType<KitBuilder['pack']>;
/** a colour packed 5-6-5 (exact in a float; the shaders unpack it) */
export const pack565 = (hex:number) => (((hex >> 19) & 31) << 11) | (((hex >> 10) & 63) << 5) | ((hex >> 3) & 31);

// ------------------------------------------------------------------------------------------------ the families' geometry
// the awning: a sheet from the wall (z 0, y 0) out to z 1, curving down to y -1, a valance from y -1 to -1.32 at the
// front, two side cheeks. Local x -0.5..0.5 along the shopfront. 18 triangles.
function awningGeometry() {
  const pos:number[] = [], nor:number[] = [], idx:number[] = [];
  const v = (x:number, y:number, z:number, nx:number, ny:number, nz:number) => { pos.push(x, y, z); nor.push(nx, ny, nz); return pos.length / 3 - 1; };
  const prof = [0, 0.25, 0.5, 0.75, 1].map((t) => ({ z: t, y: -(0.55 * t + 0.45 * t * t) }));
  const row:number[][] = [];
  for (const p of prof) {
    const ny = 1, nz = 0.55 + 0.9 * p.z, l = Math.hypot(ny, nz);
    row.push([v(-0.5, p.y, p.z, 0, ny / l, nz / l), v(0.5, p.y, p.z, 0, ny / l, nz / l)]);
  }
  for (let k = 0; k < 4; k++) { const [a, b] = row[k], [c, d] = row[k + 1]; idx.push(a, c, b, b, c, d); }
  const f = [v(-0.5, -1, 1, 0, 0, 1), v(0.5, -1, 1, 0, 0, 1), v(0.5, -1.32, 1, 0, 0, 1), v(-0.5, -1.32, 1, 0, 0, 1)];
  idx.push(f[0], f[3], f[1], f[1], f[3], f[2]);
  for (const sx of [-0.5, 0.5]) {
    const top = prof.map((p) => v(sx, p.y, p.z, Math.sign(sx), 0, 0)), foot = v(sx, -1.0, 0.25, Math.sign(sx), 0, 0);
    for (let k = 0; k < 4; k++) idx.push(foot, top[k + 1], top[k]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}
// a parked car's shell for the far ring: body, a tapered cabin, four wheel blocks (local z the length, 1 unit = 1 m;
// the instance's scale sets the class's size). 60 triangles.
function parkedGeometry() {
  const parts:THREE.BufferGeometry[] = [];
  const box = (w:number, h:number, d:number, x:number, y:number, z:number, part:number) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.translate(x, y, z);
    g.setAttribute('part', new THREE.Float32BufferAttribute(new Array(g.getAttribute('position').count).fill(part), 1));
    g.deleteAttribute('uv'); parts.push(g);
  };
  box(1.8, 0.62, 4.4, 0, 0.55, 0, 0);          // body
  box(1.5, 0.52, 2.2, 0, 1.12, -0.15, 1);      // cabin (glass band drawn by the shader)
  for (const sx of [-0.78, 0.78]) for (const sz of [-1.35, 1.35]) box(0.26, 0.62, 0.62, sx, 0.31, sz, 2);
  const g = mergeParts(parts);
  // taper the cabin's top
  const p = g.getAttribute('position') as THREE.BufferAttribute, part = g.getAttribute('part') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) if (part.getX(i) === 1 && p.getY(i) > 1.2) { p.setX(i, p.getX(i) * 0.82); p.setZ(i, p.getZ(i) * 0.7 - 0.1); }
  g.computeVertexNormals();
  return g;
}
// ------------------------------------------------------------------------------------------------ the families' shading
const COMMON = `
  float kHash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  vec3 kUnpack(float v) { return vec3(floor(v / 2048.), mod(floor(v / 32.), 64.), mod(v, 32.)) / vec3(31., 63., 31.); }
  float kLine(float d, float w) { float aa = max(fwidth(d), 1e-4); return 1. - smoothstep(w - aa, w + aa, d); }
`;
// K1: detail per kind on a unit box (local coordinates in metres: vKitP; the face's own normal: vKitN)
const BLOCK_DETAIL = `
  vec3 P = vKitP, S = vKitS, N = vKitN; float kind = vKit.x, emitK = vKit.y, seed = floor(vKit.z + 0.5);   // (pass 4: rounded, an interpolated seed is not exact and its hash came out as noise)

  vec3 rim = vKit.w > 0. ? kUnpack(floor(vKit.w + 0.5)) : vec3(0.45, 0.35, 0.95);
  // a soft bevel: every edge darkened over its last 4 cm (the pieces read as made, not as flat cards)
  vec3 e = S * 0.5 - abs(P);
  float edge = abs(N.x) > 0.5 ? min(e.y, e.z) : abs(N.y) > 0.5 ? min(e.x, e.z) : min(e.x, e.y);
  float shade = mix(0.72, 1., smoothstep(0.0, 0.05, edge));
  if (N.y < -0.5) shade *= 0.55;                  // undersides in their own shadow
  else if (N.y > 0.5) shade *= 1.08;
  float front = step(0.5, N.z);
  float glowK = 0.;
  vec3 glowC = diffuseColor.rgb;
  if (kind < 1.5) {                               // ledge, cornice: a moulding line along the front, painted a step lighter
    shade *= 1. - 0.25 * front * kLine(abs(P.y + S.y * 0.18), 0.012);
    shade *= 1.06;
  } else if (kind < 2.5) {                        // pilaster: a recessed panel line
    shade *= 1. - 0.3 * front * kLine(abs(abs(P.x) - S.x * 0.32), 0.01);
  } else if (kind < 3.5) {                        // a door's reveal: dark
    shade *= 0.45;
  } else if (kind < 4.5) {                        // a recessed door's back: dark glass, a lit transom by night
    float transom = step(S.y * 0.5 - 0.42, P.y);
    shade *= mix(0.35, 0.9, transom);
    glowK = front * (transom * 1.2 + 0.25 * (1. - transom) * step(0.06, abs(P.x)));
    glowC = vec3(1., 0.78, 0.5);
  } else if (kind < 5.5) {                        // a lightbox: printed panel by day, lit by night, our own bars of lettering
    // (review repair: bold blocky letters, not noise) a coloured band top and bottom, and in the ivory field a word of
    // three to five heavy letters: each a filled block with a counter cut at the top, the bottom or the middle, so
    // it reads as lettering at a glance and never as a code. Read across the panel's long side.
    float face = step(0.5, abs(N.z));
    vec2 q = vec2(P.x / max(S.x, 0.01), P.y / max(S.y, 0.01));    // -0.5..0.5
    bool tallBox = S.y > S.x * 1.3;
    vec2 t = tallBox ? vec2(-q.y, q.x) * vec2(S.y / max(S.x, 0.01), 1.) : q;   // a stacked box's word runs down it
    float band = step(0.36, abs(q.y)) * (tallBox ? 0. : 1.) + (tallBox ? step(0.38, abs(q.x)) : 0.);
    float nL = 3. + floor(kHash(seed + 1.) * 3.);
    float span = tallBox ? 0.7 * S.y / max(S.x, 0.01) : 0.8;
    float lx = (t.x + span * 0.5) / span * nL, li = floor(lx), lf = fract(lx);
    float inWord = step(0., lx) * step(lx, nL) * step(abs(t.y), tallBox ? 0.3 : 0.24);
    float body = step(0.14, lf) * step(lf, 0.86);
    float cut = kHash(seed + li * 7.31);
    float ly = t.y / (tallBox ? 0.3 : 0.24);                        // -1..1 inside the letter
    float counter = step(0.36, lf) * step(lf, 0.64) * (cut < 0.33 ? step(0.15, ly) * step(ly, 0.6) : cut < 0.66 ? step(-0.6, ly) * step(ly, -0.15) : step(-0.25, ly) * step(ly, 0.25));
    float letters = inWord * body * (1. - counter);
    vec3 ink = mix(vec3(0.07), diffuseColor.rgb * 0.45, step(0.5, kHash(seed + 9.)));
    vec3 boxC = diffuseColor.rgb;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.93, 0.87), face * (1. - band));
    diffuseColor.rgb = mix(diffuseColor.rgb, ink, face * letters);
    glowK = face * (1.25 - 1.05 * letters - 0.25 * band);   // (its letters read through the glow on Ultra)
    glowC = mix(vec3(1., 0.96, 0.9), boxC, 0.35 + 0.4 * band);
  } else if (kind < 6.5) {                        // a sign's housing: dark metal, a lit edge in the sign's colour
    float lip = kLine(min(e.x, e.y), 0.03) * step(0.5, abs(N.z));
    glowK = lip * 1.2; glowC = rim;
  } else if (kind < 7.5) {                        // bracket
    shade *= 0.8;
  } else if (kind < 8.5) {                        // AC unit: a fan grille and louvres on its front
    vec2 q = P.xy - vec2(S.x * 0.18, 0.);
    float r = length(q), fan = step(r, S.y * 0.38);
    float rings = kLine(abs(fract(r * 22.) - 0.5), 0.12);
    float louvre = kLine(abs(fract(P.y * 18.) - 0.5), 0.14) * step(P.x, -S.x * 0.05);
    shade *= 1. - front * (fan * (0.35 + 0.4 * rings) + 0.35 * louvre);
  } else if (kind < 9.5) {                        // meter box: a seam
    shade *= 1. - 0.4 * front * kLine(abs(P.x), 0.006);
  } else if (kind < 10.5) {                       // roller door: corrugation
    shade *= 0.82 + 0.18 * abs(sin(P.y * 34.)) ;
    shade *= 1. - 0.3 * kLine(abs(P.y + S.y * 0.5 - 0.15), 0.02);
  } else if (kind < 11.5) {                       // the roller's housing
    shade *= 0.85;
  } else if (kind < 12.5) {                       // pipe and conduit: a bracket every 1.6 m
    shade *= 1. - 0.3 * kLine(abs(fract(P.y / 1.6) - 0.5) * 1.6, 0.03) * step(abs(N.y), 0.5);
  } else if (kind < 13.5) {                       // roof condenser: a grille on top, louvres round it
    shade *= N.y > 0.5 ? 0.6 + 0.4 * kLine(length(P.xz) - S.x * 0.3, 0.02) : 0.85 + 0.15 * step(0.5, fract(P.y * 14.));
  } else if (kind < 14.5) {                       // water tank: staves
    shade *= 0.85 + 0.15 * step(0.5, fract((P.x + P.z) * 4.));
  } else if (kind < 15.5) {                       // mast
    shade *= 0.9;
  } else if (kind < 16.5) {                       // a sign's scaffold: a lattice (the gaps cut out)
    float u = (abs(N.x) > 0.5 ? P.z : P.x), v = P.y;
    float lat = max(kLine(abs(fract((u + v) * 0.9) - 0.5), 0.07), kLine(abs(fract((u - v) * 0.9) - 0.5), 0.07));
    lat = max(lat, max(kLine(min(e.x, e.z), 0.06), kLine(e.y, 0.06)));
    if (lat < 0.5 && abs(N.y) < 0.5) discard;
    shade *= 0.7;
  } else if (kind < 17.5) {                       // lot fence: posts and bars
    float post = kLine(abs(fract(P.x / 2.5) - 0.5) * 2.5, 0.05), bar = kLine(abs(fract(P.x * 7.) - 0.5), 0.13);
    float rail = kLine(abs(P.y - S.y * 0.42), 0.03);
    if (max(max(post, bar), rail) < 0.5 && abs(N.y) < 0.5) discard;
  } else if (kind < 18.5) {                       // a lamp's head: the lens underneath
    glowK = step(N.y, -0.5) * 2.2; glowC = vec3(1., 0.88, 0.68);
  } else if (kind < 19.5) {
    shade *= 0.9;
  } else if (kind < 20.5) {                       // a strip light
    glowK = step(N.y, -0.5) * 2.; glowC = vec3(0.85, 0.95, 1.);
  } else if (kind < 21.5) {                       // a lit shop window's back: shelves and goods, lit by night
    float shelf = kLine(abs(fract(P.y * 1.6) - 0.5), 0.05);
    float goods = step(0.45, kHash(floor(P.x * 5.) + floor(P.y * 1.6) * 7. + seed)) * (1. - shelf);
    vec3 hue = mix(vec3(1., 0.8, 0.55), rim, emitK < 0.75 ? 0.6 : 0.35);   // (the fronts' shops take more of their own colour)
    diffuseColor.rgb = mix(vec3(0.16), hue, 0.35 + 0.4 * goods);
    glowK = front * (0.7 + 0.6 * goods - 0.4 * shelf); glowC = hue;
  } else if (kind < 22.5) {                       // a sill and stall riser
    shade *= 1. - 0.25 * front * kLine(abs(P.y - S.y * 0.4), 0.01);
  } else if (kind < 23.5) {
    shade *= 0.9;
  } else if (kind > 26.5) {                       // (pass 4, step 3) a shelter's glass: posts, a clear band, its lit foot
    float post = kLine(abs(fract(P.x / 1.5) - 0.5) * 1.5, 0.03), pane = step(0.03, min(e.x, e.y));
    if (post < 0.5 && pane > 0.5 && abs(N.y) < 0.5 && fract(gl_FragCoord.x * 0.5 + gl_FragCoord.y * 0.25) > 0.3) discard;
    glowK = 0.10 + 0.9 * kLine(P.y + S.y * 0.5, 0.05); glowC = rim;
  } else if (kind > 25.5) {                       // (pass 4, step 3) a lit block of the second row: three wall materials,
    // a storey each 3.2 m, a bay each 2.6 m or so, its windows' own light, a line under the parapet
    float fl = floor(S.y / 3.2 + 0.5), up = (P.y + S.y * 0.5) / S.y * fl, wide = abs(N.x) > 0.5 ? S.z : S.x, al = abs(N.x) > 0.5 ? P.z : P.x;
    float nb = floor(wide / 2.6 + 0.5), bx = (al / wide + 0.5) * nb;
    vec2 cell = vec2(floor(bx), floor(up)), q = vec2(fract(bx), fract(up));
    float aaW = max(fwidth(bx), fwidth(up)), mat3k = floor(kHash(seed + 2.) * 3.);
    float win = step(abs(N.y), 0.5) * smoothstep(0., aaW + 0.001, 0.33 - abs(q.x - 0.5)) * smoothstep(0., aaW + 0.001, 0.29 - abs(q.y - 0.52));
    float wr = kHash(seed + cell.x * 7.7 + cell.y * 31.3 + floor(N.x + 0.5) * 5.);
    if (mat3k < 0.5) shade *= 1. - 0.16 * step(0.5, fract(up * 8.)) * (1. - smoothstep(0.1, 0.4, fwidth(up) * 8.));         // brick courses
    else if (mat3k < 1.5) shade *= 0.93 + 0.12 * kLine(abs(fract(bx * 3.) - 0.5), 0.09);                                     // metal ribs
    shade *= 1. - 0.3 * kLine(abs(q.y - 0.02), 0.03) * step(abs(N.y), 0.5);
    vec3 paneC = mix(vec3(0.10, 0.15, 0.20), vec3(0.42, 0.55, 0.66), (0.35 + 0.65 * wr) * smoothstep(0.2, 0.8, q.y));
    diffuseColor.rgb = mix(diffuseColor.rgb, paneC, win);
    float lit = step(0.46, wr);
    vec3 wc = wr < 0.62 ? vec3(1., 0.74, 0.44) : wr < 0.8 ? vec3(0.62, 0.84, 1.) : wr < 0.9 ? vec3(1., 0.42, 0.78) : vec3(0.36, 0.95, 0.85);
    glowC = wc; glowK = win * lit * (0.26 + 0.34 * kHash(cell.x * 3.1 + cell.y * 17.7 + seed)) * (0.8 + 0.2 * step(0.1, abs(q.x - 0.5)));
  } else if (kind > 24.5) {                       // (pass 4, step 3) an LED hoarding: discs, bands and chevrons of our own that slide
    float face = step(0.5, abs(N.z));
    vec2 q = P.xy / S.y; float t = urbanClock * urbanMotion, pat = floor(kHash(seed + 4.) * 4.);
    vec2 px = floor(P.xy * 22.) / 22. / S.y;                        // (the wall's own lamps: 45 mm apart)
    q = mix(px, q, smoothstep(0.3, 0.9, fwidth(P.x) * 22.));
    vec3 A = diffuseColor.rgb, B2 = rim, art;
    if (pat < 0.5) { float r = length(q - vec2(0.7 * sin(seed), -0.08)); art = mix(mix(B2 * 0.35, A * 0.5, q.y + 0.5), mix(vec3(1., 0.86, 0.5), A, r * 2.6), step(r, 0.34) * step(0.35, fract(q.y * 11. + 0.4 * step(0., q.y)) + step(0.02, q.y))); }
    else if (pat < 1.5) { float w1 = sin(q.x * 5. + t * 0.5) * 0.12, d1 = q.y - w1; art = mix(A * 0.25, A, smoothstep(0.02, 0., abs(fract(d1 * 5. - t * 0.12) - 0.5) - 0.22)); art = mix(art, B2, smoothstep(0.02, 0., abs(d1) - 0.05)); }
    else if (pat < 2.5) { float ch = fract((q.x - abs(q.y) * 0.9) * 1.7 - t * 0.35); art = mix(B2 * 0.18, mix(A, B2, step(0.5, fract((q.x - abs(q.y) * 0.9) * 0.85 - t * 0.175))), step(ch, 0.45)); }
    else { float col2 = floor(q.x * 9.), ht = 0.15 + 0.75 * kHash(col2 + seed + floor(t * 2.) * 3.); art = mix(vec3(0.02, 0.03, 0.06), mix(A, B2, q.y + 0.5), step(q.y + 0.5, ht) * step(fract(q.x * 9.), 0.8) * step(0.18, fract(q.y * 12.))); }
    float fr = 1. - step(0.09, min(e.x, e.y));
    diffuseColor.rgb = mix(diffuseColor.rgb * 0.2, art * 0.8 + 0.03, face * (1. - fr));
    glowC = art; glowK = face * (1. - fr) * 0.85;
  } else {                                        // a flat metal canopy: a lit lip at its front
    glowK = front * kLine(abs(P.y), 0.03) * 0.8; glowC = rim;
  }
  diffuseColor.rgb *= shade;
  // the street's light on the kit after dark: a little of its own colour and the nearest sign's
  float kNight = urbanNight;
  vec3 kSpill = (diffuseColor.rgb * 0.10 + rim * 0.16 * (0.4 + 0.6 * max(0., N.z))) * kNight * (1. - urbanRetro * 0.3);
  if (kind > 25.5 && kind < 26.5) kSpill = diffuseColor.rgb * (0.11 + 0.20 * exp(-(P.y + S.y * 0.5) / 5.)) * mix(vec3(1.), rim * 1.6, 0.45) * kNight;   // (a block's wall: its own colour, lit from the street, dark above)
  vec3 kGlow = glowC * glowK * emitK * mix(0.12, 1.35, kNight);   // (review repair: 1.0 -> 1.35 at night, so the lit pieces stand off the wall)
`;
const AWNING_DETAIL = `
  vec3 P = vKitP, S = vKitS; float kind = vKit.x, seed = floor(vKit.z + 0.5);
  vec3 rim = vKit.w > 0. ? kUnpack(vKit.w) : vec3(1., 0.7, 0.4);
  float valance = step(vKitL.y, -0.99) * step(0.99, vKitL.z);
  // stripes on two awnings in three (ivory between), scallops on one in two (cut by discard)
  float striped = step(0.34, kHash(seed));
  // (review repair) the stripes antialiased, and faded to their mean where a stripe is under two pixels (no dotted line)
  float sx = P.x / 0.42, sw = max(fwidth(sx), 1e-4);
  float stripe = clamp((abs(fract(sx) - 0.5) - 0.25) / sw + 0.5, 0., 1.);
  stripe = mix(stripe, 0.5, smoothstep(0.25, 0.6, sw));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.9, 0.82), striped * stripe * 0.85);
  if (valance > 0.5 && kHash(seed + 3.) > 0.5) {
    float sc = 0.09 * abs(sin(P.x * 3.14159 / 0.42));
    if (vKitL.y < -1.32 + sc / max(S.y, 0.2)) discard;
  }
  float under = gl_FrontFacing ? 0. : 1.;
  diffuseColor.rgb *= mix(1., 0.5, under);
  float kNight = urbanNight;
  vec3 kSpill = diffuseColor.rgb * 0.12 * kNight;
  // the shop's light on the underside after dark, a marquee's lit edge
  vec3 kGlow = vec3(1., 0.8, 0.55) * under * 0.35 * vKit.y * kNight
    + rim * step(32.5, kind) * kLine(abs(vKitL.y + 1.16), 0.07) * 1.6 * kNight;
`;
const PARKED_DETAIL = `
  vec3 P = vKitL; float part = vPart;
  float glassBand = step(0.5, part) * step(part, 1.5) * step(0.92, P.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.07, 0.09), glassBand * 0.9);
  if (part > 1.5) diffuseColor.rgb = vec3(0.04);
  float kNight = urbanNight;
  vec3 kSpill = diffuseColor.rgb * 0.08 * kNight;
  // tail lamps on one car in ten (the record's emit)
  float tail = step(P.z, -2.19) * step(0.45, P.y) * step(P.y, 0.75) * step(0.45, abs(P.x)) * step(part, 0.5);
  vec3 kGlow = vec3(1., 0.08, 0.06) * tail * vKit.y * (0.2 + kNight);
`;

// While the wet street's mirror (Mirror.ts) draws, the blocks and awnings give their light (lit lightboxes, shop doors,
// marquee lips, the awnings' underside glow) and only a trace of their own paint (pass 4: a dark shape hides what is
// behind it), so the road mirrors every shop front's light at its foot.
export interface KitUniforms { night:{value:number}; detail:{value:boolean}; look:CityLook; }
function kitMaterial(family:number, u:KitUniforms) {
  if (family === F_CROWD) return crowdMaterial(u);   // (pass 4: the people's own light, faces and clothes: Crowd.ts)
  const mat = new THREE.MeshLambertMaterial({ side: family === F_AWNING ? THREE.DoubleSide : THREE.FrontSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.urbanNight = u.night; sh.uniforms.urbanRetro = u.look.retro; sh.uniforms.urbanClock = u.look.clock;
    sh.uniforms.urbanMotion = u.look.motion; sh.uniforms.urbanRain = u.look.rain; sh.uniforms.urbanDetail = u.detail;
    mirrorUniforms(sh);
    sh.vertexShader = `attribute vec4 kitInfo; varying vec4 vKit; varying vec3 vKitP, vKitS, vKitN, vKitL; varying float vPart;
      uniform float urbanClock, urbanMotion, urbanNight, urbanRain;
      ${family === F_PARKED ? 'attribute float part;' : ''}\n` + sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vKit = kitInfo; vKitN = normal; vKitL = position;
        vKitS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vKitP = position * vKitS;
        ${family === F_PARKED ? 'vPart = part;' : 'vPart = 0.;'}`);
    sh.fragmentShader = MIRROR_PARS + `uniform float urbanNight, urbanRetro, urbanClock, urbanMotion; uniform bool urbanDetail;
      varying vec4 vKit; varying vec3 vKitP, vKitS, vKitN, vKitL; varying float vPart;
      ${COMMON}\n` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${family === F_BLOCK ? BLOCK_DETAIL : family === F_AWNING ? AWNING_DETAIL : PARKED_DETAIL}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += kSpill * (1. - 0.6 * urbanMirrorPass) + kGlow;\n diffuseColor.rgb *= 1. - 0.75 * urbanMirrorPass;')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>' + MIRROR_OUT);
  };
  mat.customProgramCacheKey = () => 'anaheim-kit-' + family;
  return mat;
}

export class Kit {
  readonly group = new THREE.Group();
  readonly meshes:THREE.InstancedMesh[] = [];
  private readonly info:THREE.InstancedBufferAttribute[] = [];
  private readonly mats:THREE.Material[] = [];
  readonly visible = [0, 0, 0, 0];
  private depth:THREE.Material | null = null;
  /** (pass 4) how many of the people drawn are near enough to throw a shadow (they come first in the buffer) */
  crowdNear = 0;
  readonly reflected:THREE.InstancedMesh;
  /** the near people throw the sun's shadow: Ultra, by day (one draw more in the shadow pass) */
  set crowdShadows(on:boolean) { this.meshes[F_CROWD].castShadow = on; for (const m of this.others) m.castShadow = on; }
  private readonly others:THREE.InstancedMesh[] = [];
  /**
   * (pass 4) A second, small draw of the same figure for people somebody else moves (Crosswalks): its own instance
   * buffers, the crowd's geometry, material, light and shadow.
   */
  figures(cap:number) {
    const src = this.meshes[F_CROWD], geo = new THREE.BufferGeometry();
    for (const n of ['position', 'normal', 'cSign', 'cHalf', 'cPart']) geo.setAttribute(n, src.geometry.getAttribute(n));
    geo.setIndex(src.geometry.index);
    const mesh = new THREE.InstancedMesh(geo, src.material, cap), info = new THREE.InstancedBufferAttribute(new Float32Array(cap * REC_I), REC_I);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * REC_C), REC_C);
    for (const a of [mesh.instanceMatrix, mesh.instanceColor, info]) a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('kitInfo', info);
    mesh.name = 'anaheim-crossing-people'; mesh.count = 0; mesh.frustumCulled = false; mesh.receiveShadow = true;
    mesh.userData.noAO = true; mesh.customDepthMaterial = src.customDepthMaterial; mesh.onBeforeRender = src.onBeforeRender;
    this.others.push(mesh);
    return mesh;
  }
  clipFrom:(() => THREE.Plane[] | null) | null = null;
  /** how many compactions and records copied (tests) */
  readonly stats = { compactions: 0, copied: 0, dropped: 0 };
  constructor(u:KitUniforms) {
    this.group.name = 'anaheim-kit';
    const geos = [new THREE.BoxGeometry(1, 1, 1), awningGeometry(), crowdGeometry(), parkedGeometry()];
    geos[0].deleteAttribute('uv');
    FAMILIES.forEach((name, f) => {
      const mat = kitMaterial(f, u), cap = KIT_CAP[f];
      const mesh = new THREE.InstancedMesh(geos[f], mat, cap);
      mesh.name = 'anaheim-kit-' + name;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      const info = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
      info.setUsage(THREE.DynamicDrawUsage);
      geos[f].setAttribute('kitInfo', info);
      mesh.count = 0; mesh.frustumCulled = false;
      // the blocks, awnings and parked shells cast and take the sun's shadow (Ultra's shadow map); the people are animated
      // in the vertex shader, so they are kept out of the occlusion pass (which draws the rest pose), and by day the near
      // ones cast through a depth material that knows the pose (pass 4; `crowdShadows`, the first `crowdNear` records)
      mesh.castShadow = f === F_BLOCK || f === F_AWNING; mesh.receiveShadow = true;
      if (f === F_CROWD) {
        mesh.userData.noAO = true;
        mesh.customDepthMaterial = this.depth = crowdDepth(u);
        mesh.onBeforeShadow = () => { mesh.count = this.crowdNear; };
        mesh.onAfterShadow = () => { mesh.count = this.visible[F_CROWD]; };
      }
      // (pass 3, item 3) the blocks and awnings are in the mirror, as light only (KIT_MIRROR)
      const mirrored = f === F_BLOCK || f === F_AWNING;
      if (mirrored) mesh.layers.enable(MIRROR_LAYER);
      mesh.onBeforeRender = (r) => {
        if (f === F_CROWD) crowdTarget(r);
        const p = this.clipFrom?.() ?? null; if (mat.clippingPlanes !== p) mat.clippingPlanes = p;
      };
      this.meshes.push(mesh); this.info.push(info); this.mats.push(mat);
      this.group.add(mesh);
    });
    // (pass 4, step 2) the near people in the wet street's mirror: the crowd's own buffers drawn once more, in the mirror
    // only, up to the nearest `crowdNear` of them
    const src = this.meshes[F_CROWD], twin = this.reflected = new THREE.InstancedMesh(src.geometry, src.material, 1);
    twin.instanceMatrix = src.instanceMatrix; twin.instanceColor = src.instanceColor;
    twin.name = 'anaheim-crowd-reflected'; twin.count = 0; twin.frustumCulled = false; twin.layers.set(MIRROR_LAYER); twin.userData.noAO = true;
    twin.onBeforeRender = (r) => { crowdTarget(r); };
    this.group.add(twin);
  }
  /** visible counts and capacities by family (frame stats) */
  counts() { return Object.fromEntries(FAMILIES.map((n, f) => [n, this.visible[f]])); }

  /**
   * Copy the records of the tiles in view into the families' buffers. `near(id)`: whether a tile is in the inner 3x3;
   * `ultra`: whether ring 0 reaches the whole window and ring 2 is drawn.
   */
  compact(tiles:Iterable<[number, TileKit]>, near:(id:number) => boolean, ultra:boolean) {
    const n = [0, 0, 0, 0];
    let copied = 0, dropped = 0;
    for (const [id, kit] of tiles) {
      const inner = near(id);
      for (let f = 0; f < FAMILIES.length; f++) {
        if (f === F_CROWD) continue;   // (people() below: the near ones first)
        const r = kit[f];
        // ring 0 everywhere on Ultra and on the inner tiles elsewhere; ring 1 on the inner tiles; ring 2 Ultra's inner
        // (review repair: Retro's ring 0 on the whole window was tried and put Retro's triangles over its +15 % budget)
        const take = inner ? r.n[0] + r.n[1] + (ultra ? r.n[2] : 0) : ultra ? r.n[0] : 0;
        if (!take) continue;
        const room = Math.min(take, KIT_CAP[f] - n[f]);
        dropped += take - room;
        if (room <= 0) continue;
        const m = this.meshes[f];
        (m.instanceMatrix.array as Float32Array).set(r.m.subarray(0, room * REC_M), n[f] * REC_M);
        (m.instanceColor!.array as Float32Array).set(r.c.subarray(0, room * REC_C), n[f] * REC_C);
        (this.info[f].array as Float32Array).set(r.i.subarray(0, room * REC_I), n[f] * REC_I);
        n[f] += room; copied += room;
      }
    }
    for (let f = 0; f < FAMILIES.length; f++) if (f !== F_CROWD) this.show(f, n[f]);
    this.stats.compactions++; this.stats.copied = copied; this.stats.dropped = dropped;
  }
  private show(f:number, n:number) {
    const m = this.meshes[f];
    m.count = n; this.visible[f] = n;
    for (const [a, k] of [[m.instanceMatrix, REC_M], [m.instanceColor!, REC_C], [this.info[f], REC_I]] as [THREE.InstancedBufferAttribute, number][]) {
      a.clearUpdateRanges?.(); a.addUpdateRange?.(0, Math.max(1, n) * k); a.needsUpdate = true;
    }
    m.visible = n > 0;
  }
  /**
   * (pass 4) The people of the tiles in view, those within CROWD_NEAR metres of the eye first (their walk's nearest point),
   * so the shadow pass can stop at them. Again whenever the tiles in view change or the eye has moved a few metres.
   */
  people(tiles:Iterable<[number, TileKit]>, near:(id:number) => boolean, ultra:boolean, x:number, z:number) {
    const mesh = this.meshes[F_CROWD], M = mesh.instanceMatrix.array as Float32Array, C = mesh.instanceColor!.array as Float32Array, I = this.info[F_CROWD].array as Float32Array;
    const cap = KIT_CAP[F_CROWD];
    let n = 0, left = 0;
    for (let pass = 0; pass < 2; pass++) {
      for (const [id, kit] of tiles) {
        const r = kit[F_CROWD], take = near(id) ? r.n[0] + r.n[1] + (ultra ? r.n[2] : 0) : ultra ? r.n[0] : 0;
        for (let k = 0; k < take; k++) {
          const a = k * REC_M, s = Math.hypot(r.m[a + 8], r.m[a + 10]) || 1, dx = r.m[a + 8] / s, dz = r.m[a + 10] / s;
          const px = x - r.m[a + 12], pz = z - r.m[a + 14], t = Math.max(0, Math.min(r.i[k * REC_I + 1], px * dx + pz * dz));
          const close = (px - dx * t) ** 2 + (pz - dz * t) ** 2 < CROWD_NEAR * CROWD_NEAR;
          if (close !== (pass === 0)) continue;
          if (n >= cap) { left++; continue; }
          for (let j = 0; j < REC_M; j++) M[n * REC_M + j] = r.m[a + j];
          for (let j = 0; j < REC_C; j++) C[n * REC_C + j] = r.c[k * REC_C + j];
          for (let j = 0; j < REC_I; j++) I[n * REC_I + j] = r.i[k * REC_I + j];
          n++;
        }
      }
      if (pass === 0) this.crowdNear = n;
    }
    this.show(F_CROWD, n);
    this.reflected.count = this.crowdNear; this.reflected.visible = this.crowdNear > 0;
    this.stats.dropped += left;
  }
  /** GPU bytes of the instance buffers (the memory model counts them as buffers) */
  get bytes() { return KIT_CAP.reduce((s, c) => s + c * (REC_M + REC_C + REC_I) * 4, 0); }
  dispose() {
    this.group.removeFromParent();
    for (const m of [...this.others, ...this.meshes]) { m.geometry.dispose(); m.dispose(); }
    for (const m of this.mats) m.dispose();
    this.depth?.dispose();
  }
}
