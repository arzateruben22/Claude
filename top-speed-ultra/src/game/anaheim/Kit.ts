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
import { ROOMS_GLSL } from './Rooms';
import * as THREE from 'three';
import type { CityLook } from './StreetMesh';
import { MIRROR_LAYER, MIRROR_OUT, MIRROR_PARS, mirrorUniforms } from './Mirror';
import { crowdDepth, crowdGeometry, crowdMaterial, crowdTarget, mergeParts } from './Crowd';

export const REC_M = 16, REC_C = 3, REC_I = 4;
export const FAMILIES = ['blocks', 'awnings', 'crowd', 'parked'] as const;
export const F_BLOCK = 0, F_AWNING = 1, F_CROWD = 2, F_PARKED = 3;
// capacities (records drawn at once); the busiest window measured is logged by tests/anaheim-neon3.mjs
export const RETRO_BLOCKS = 1060;   // (Retro: the most boxes drawn at once, see StreetKit.rank)
export const KIT_CAP = [16384, 512, 512, 128];   // (review repair: blocks 5,120 -> 7,168 for the bigger frontage; pass 4, step 3: 9,728 for the fronts and the kerb rails, +0.24 MB; the canyon: 16,384, +0.61 MB)
/** (pass 4) metres within which a person throws a shadow by day */
export const CROWD_NEAR = 40;
// K1's kinds (the first number of a record's kind data); the shader draws each one's detail
export const K = {
  LEDGE: 0, CORNICE: 1, PILASTER: 2, REVEAL: 3, DOOR: 4, LIGHTBOX: 5, HOUSING: 6, BRACKET: 7, AC: 8, METER: 9,
  ROLLER: 10, ROLLERBOX: 11, PIPE: 12, CONDENSER: 13, TANK: 14, MAST: 15, SCAFFOLD: 16, FENCE: 17, LAMPHEAD: 18,
  LAMPMAST: 19, STRIP: 20, SHOPBACK: 21, SILL: 22, BOLLARD: 23, CANOPY: 24, LED: 25, BLOCK: 26, GLASS: 27, RAIL: 28, SIGN: 29, AWNING: 32, MARQUEE: 33,
} as const;

// One tile's records while it is built: per family a list of 23 numbers a record (16 matrix, 3 colour, 4 kind data)
// and its ring.
export class KitBuilder {
  readonly rec: number[][][] = FAMILIES.map(() => [[], [], []]);
  slim = false;
  private static readonly paints = new Map<number, THREE.Color>();   // (a colour is turned to linear once a session)
  /** (pass 4) a person: its walk's start, height and heading, its size (1 = 1.75 m), and the seven codes of Crowd.ts */
  person(ring:number, x:number, y:number, z:number, size:number, yaw:number, dress:number, signA:number, signB:number, bits:number, len:number, phase:number, lamp:number) {
    const c = Math.cos(yaw) * size, s = Math.sin(yaw) * size;
    this.rec[F_CROWD][ring].push(c, 0, -s, 0, 0, size, 0, 0, s, 0, c, 0, x, y, z, 1, dress, signA, signB, bits, len, phase, lamp);
  }
  /** a box-like piece: centre, size along its own x (w), y (h) and z (d), turned `yaw` about y (Batch.box's angle) */
  put(f:number, ring:number, x:number, y:number, z:number, w:number, h:number, d:number, yaw:number, colour:number, kind:number, emit = 0, seed = 0, rim = 0) {
    // (neon pass 5: a side street's low house keeps its walls, signs and lit windows; its small parts only near by, its
    // pipes, brackets and sills not at all: the street's triangle and box limits)
    if (this.slim) { if (ring === 2) return; if (ring === 0 && kind !== K.BLOCK && kind !== K.SIGN && kind !== K.LED && kind !== K.LIGHTBOX && kind !== K.SHOPBACK) ring = 1; }
    const c = Math.cos(yaw), s = Math.sin(yaw);
    let col = KitBuilder.paints.get(colour); if (!col) KitBuilder.paints.set(colour, col = new THREE.Color(colour));
    // (column-major: local x -> (c, 0, -s), local z -> (s, 0, c), as THREE's rotation.y)
    this.rec[f][ring].push(c * w, 0, -s * w, 0, 0, h, 0, 0, s * d, 0, c * d, 0, x, y, z, 1,
      col.r, col.g, col.b, kind, emit, seed % 4096, rim);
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
/** (the canyon) a sign's seed: which word of the neon atlas it carries (0 to 71) and how it is made (Kit's SIGN shader) */
export const signSeed = (cell:number, make:number) => cell + 72 * (make % 56);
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
  float open26 = 0.;
  vec3 P = vKitP, S = vKitS, N = vKitN; float kind = vKit.x, emitK = vKit.y, seed = floor(vKit.z + 0.5);   // (pass 4: rounded, an interpolated seed is not exact and its hash came out as noise)

  vec3 rim = vKit.w > 0. ? kUnpack(floor(vKit.w + 0.5)) : vec3(0.45, 0.35, 0.95);
  // a soft bevel: every edge darkened over its last 4 cm (the pieces read as made, not as flat cards)
  vec3 e = S * 0.5 - abs(P);
  float edge = abs(N.x) > 0.5 ? min(e.y, e.z) : abs(N.y) > 0.5 ? min(e.x, e.z) : min(e.x, e.y);
  float shade = mix(0.72, 1., smoothstep(0.0, 0.05, edge));
  if (N.y < -0.5) shade *= 0.55;                  // undersides in their own shadow
  else if (N.y > 0.5) shade *= 1.08;
  float front = step(0.5, N.z);
  // (the shaded fronts by day) the black iron of the shop fronts is painted: one colour a stretch of 11 m, by day off Retro
  float dayS = (1. - urbanDusk) * (1. - urbanNight) * (1. - step(0.5, urbanRetro)), sp = vKitShop;
  vec3 paintD = sp < 0.18 ? vec3(0.055, 0.24, 0.26) : sp < 0.34 ? vec3(0.36, 0.085, 0.07) : sp < 0.52 ? vec3(0.62, 0.55, 0.42) : sp < 0.68 ? vec3(0.085, 0.14, 0.32) : sp < 0.84 ? vec3(0.12, 0.26, 0.14) : vec3(0.54, 0.32, 0.08);
  float iron = dayS * (1. - smoothstep(0.05, 0.11, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))));
  if ((kind > 1.5 && kind < 2.5) || (kind > 9.5 && kind < 11.5) || (kind > 21.5 && kind < 22.5) || (kind > 23.5 && kind < 24.5)) diffuseColor.rgb = mix(diffuseColor.rgb, kind > 9.5 && kind < 10.5 ? mix(paintD, vec3(0.42, 0.43, 0.44), 0.55) : paintD, 0.85 * iron);
  float glowK = 0.;
  vec3 glowC = diffuseColor.rgb, kitGlow = vec3(0.);
  if (kind < 1.5) {                               // ledge, cornice: a moulding line along the front, painted a step lighter
    shade *= 1. - 0.25 * front * kLine(abs(P.y + S.y * 0.18), 0.012);
    shade *= 1.06;
  } else if (kind < 2.5) {                        // pilaster: a recessed panel line
    shade *= 1. - 0.3 * front * kLine(abs(abs(P.x) - S.x * 0.32), 0.01);
    // (2026-12-23) the blind end wall of a stall or a low shop was one flat card by day: brick with a painted foot and a coping, and on
    // it a mural (a sun over hills, or broad bands) or two high barred windows. By day, off Retro; the night is unchanged
    // (the record's emit says which ends: 1 or -1 a stall's cheek, outside only; 2 + a bit an end that has a shop window: brick alone)
    float em = floor(emitK + 0.5), shopEnd = em < 1.5 ? 0. : N.x > 0. ? mod(em - 2., 2.) : floor((em - 2.) * 0.5);
    if (dayS > 0.01 && abs(N.x) > 0.5 && S.z > 2.2 && (abs(em) < 0.5 || em > 1.5 || em * N.x > 0.)) {
      vec2 q = vec2(P.z * sign(N.x), P.y + S.y * 0.5); float h1 = kHash(seed + floor(sp * 97.) + floor(S.x * 20. + 0.5)), h2 = fract(h1 * 7.31);
      vec3 base = diffuseColor.rgb, w = base; vec2 fw = max(fwidth(q), vec2(1e-4));
      vec2 bq = vec2(q.x / 0.40 + 0.5 * step(0.5, fract(q.y / 0.32)), q.y / 0.16); float near_ = 1. - smoothstep(0.03, 0.09, fw.y);
      w *= mix(1., (0.86 + 0.22 * kHash(floor(bq.x) + floor(bq.y) * 31.)) * (1. - 0.28 * max(step(fract(bq.y), 0.10), step(fract(bq.x), 0.05))), near_);
      vec2 m = vec2(q.x, q.y - 0.95), mh = vec2(S.z * 0.5 - 0.30, S.y - 1.45); vec3 hot = rim / max(max(rim.r, max(rim.g, rim.b)), 0.2);
      vec3 c1 = mix(paintD, vec3(0.60, 0.50, 0.36), 0.15), c2 = hot * 0.42 + 0.05, cream = vec3(0.66, 0.58, 0.45);
      float in_ = smoothstep(0., fw.x, mh.x - abs(m.x)) * smoothstep(0., fw.y, m.y) * smoothstep(0., fw.y, mh.y - m.y);
      if (shopEnd > 0.5) {}
      else if (h1 < 0.40) {     // a sun over two hills
        vec2 c = m - vec2(0.35 * (h2 - 0.5), mh.y * 0.52); float r = length(c), a = atan(c.y, c.x);
        vec3 art = mix(cream, c2, 0.45 * step(0.5, fract(a * 2.2282)) * step(0.62, r));
        art = mix(art, vec3(0.70, 0.30, 0.06), 1. - smoothstep(0.52, 0.52 + fw.x, r));
        float hill = mh.y * 0.40 + 0.22 * sin(m.x * 2.1 + h2 * 6.), hill2 = mh.y * 0.24 + 0.18 * sin(m.x * 1.6 + h2 * 9. + 2.);
        art = mix(art, c1 * 1.5, 1. - smoothstep(hill, hill + fw.y, m.y)); art = mix(art, c1 * 0.8, 1. - smoothstep(hill2, hill2 + fw.y, m.y));
        w = mix(w, art, in_ * 0.94);
      } else if (h1 < 0.68) {   // broad bands turning a corner
        float k = (m.y + abs(m.x) * 0.8 * (h2 < 0.5 ? 1. : -1.)) / 0.46 + h2 * 4., n = mod(floor(k), 4.);
        w = mix(w, n < 0.5 ? c1 : n < 1.5 ? cream : n < 2.5 ? c2 : base * 0.8, in_ * 0.94);
      } else {                  // two high windows, barred, the sky in them
        vec2 g = vec2(abs(q.x) - S.z * 0.22, q.y - S.y * 0.64), gh = vec2(0.36, 0.40);
        float fr = min(gh.x + 0.08 - abs(g.x), gh.y + 0.08 - abs(g.y)), pane = step(0., min(gh.x - abs(g.x), gh.y - abs(g.y)));
        float bars = step(abs(fract(g.x / 0.18) - 0.5), 0.10) * near_;
        w = mix(w, paintD, step(0., fr)); w = mix(w, mix(vec3(0.05, 0.08, 0.11), urbanSky * 0.45, 0.35 + 0.4 * g.y), pane * (1. - 0.8 * bars));
      }
      w = mix(w, paintD * 0.9 + 0.02, 1. - smoothstep(0.70, 0.70 + fw.y, q.y));            // the painted foot
      w = mix(w, cream * 0.95, smoothstep(S.y - 0.24, S.y - 0.24 + fw.y, q.y));               // the coping
      diffuseColor.rgb = mix(base, w, dayS);
    }
  } else if (kind < 3.5) {                        // a door's reveal: dark
    shade *= 0.45;
  } else if (kind < 4.5) {                        // a recessed door's back: dark glass, a lit transom by night
    float transom = step(S.y * 0.5 - 0.42, P.y);
    shade *= mix(0.35, 0.9, transom);
    glowK = front * (transom * 1.2 + 0.25 * (1. - transom) * step(0.06, abs(P.x)));
    glowC = vec3(1., 0.78, 0.5);
  } else if (kind < 5.5) {                        // a lightbox: a dark or a painted panel, a word or a picture in light
    // (pass 4, step 3: the old block letters read as codes on white cards.) A tall box carries a word off the neon atlas
    // stacked down it, a wide one a line of it, a square one a picture of ours (a bowl, a cup, a moon ...).
    float face = step(0.5, abs(N.z)), side_ = N.z < 0. ? -1. : 1.;
    vec2 q = vec2(P.x * side_, P.y);
    float pick = kHash(seed + 9.), dark_ = step(0.42, pick), asp = S.x / S.y;
    vec3 hue = diffuseColor.rgb;
    float mark, halo;
    if (asp < 0.5 || asp > 2.2) {
      vec2 fit = asp < 0.5 ? vec2(min(S.x, S.y * 0.25), min(S.y, S.x * 4.)) : vec2(min(S.x, S.y * 4.), min(S.y, S.x * 0.25));
      float id = asp < 0.5 ? 32. + floor(kHash(seed + 1.) * 16.) : (pick < 0.3 ? 28. : pick < 0.6 ? 29. : pick < 0.8 ? 26. : 25.);
      float sd = rWord(urbanSigns, id, q / fit + 0.5), aa = clamp(fwidth(sd), 0.01, 0.25);
      mark = smoothstep(0.5 - aa, 0.5 + aa, sd); halo = pow(clamp(sd * 2., 0., 1.), 2.4) * (1. - mark);
    } else {
      float d = rIcon(q / (min(S.x, S.y) * 0.86), floor(kHash(seed + 1.) * 8.)), aa = max(fwidth(d), 0.004);
      mark = 1. - smoothstep(-aa, aa, d); halo = exp(-max(d, 0.) * 16.) * (1. - mark) * step(d, 2.);
    }
    float rim_ = min(e.x, e.y), frame = kLine(abs(rim_ - 0.07), 0.022);
    vec3 pale = mix(vec3(1., 0.95, 0.86), hue, 0.12);
    vec3 field = dark_ > 0.5 ? vec3(0.02, 0.022, 0.034) + hue * 0.03 : hue * hue * 0.62 + 0.01;
    vec3 ink = dark_ > 0.5 ? mix(hue, vec3(1.), 0.18) : pale;
    // (step 4) by day the dark ones are painted panels too, most in their colour, some ivory with the word in it
    float dayB = 1. - urbanDusk, ivory = step(0.80, pick); vec3 dye = hue * min(1., 0.30 / max(dot(hue, vec3(0.2126, 0.7152, 0.0722)), 0.05));
    field = mix(field, mix(dye, vec3(0.74, 0.70, 0.61), ivory), dayB); ink = mix(ink, mix(vec3(0.95, 0.93, 0.88), dye * 0.55, ivory), dayB);
    diffuseColor.rgb = mix(hue * 0.35, mix(field, ink, max(mark, frame * 0.7)), face);
    // (a painted panel is lit from inside, brighter in its middle; a dark one only by its own strokes)
    glowC = mix(mix(field * (dark_ > 0.5 ? 0.6 : 1.5 - 0.5 * length(q / S.xy)), hue, frame * 0.9), ink, mark) + hue * halo * 0.55;
    glowK = face * (0.75 + 0.75 * mark * dark_);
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
  } else if (kind < 21.5) {                       // a lit shop window: the room behind it (Rooms.ts), its frame and mullions
    vec2 q = vec2(P.x + S.x * 0.5, P.y + S.y * 0.5);
    float far_ = length(vKitE), fine = 1. - smoothstep(25., 60., far_), nw = max(1., floor(S.x / 1.5 + 0.5));
    vec3 ry = normalize(-vKitE);
    vec3 room = rShop(q + vec2(0., 0.55), vec3(ry.x, ry.y, max(-ry.z, 0.08)), S.x, kHash(seed + 5.), rim, fine);
    room *= mix(vec3(1., 0.86, 0.70), rim * 1.5 + 0.08, mix(0.32, 0.10, dayS));   // (the canyon: rooms in warm and coloured light, not white ones)
    float bar = max(kLine(min(e.x, e.y), 0.05), max(kLine(abs(fract(q.x / S.x * nw + 0.5) - 0.5) * S.x / nw, 0.025), kLine(abs(q.y - S.y * 0.78), 0.022)));
    diffuseColor.rgb = mix(room * 0.35, mix(vec3(0.03, 0.034, 0.04), paintD, 0.8 * dayS), bar);
    // (by day the lights are up inside, and the pane carries the sunlit street over the way, more at a glance)
    float paneF = 0.05 + 0.75 * pow(1. - clamp(-ry.z, 0., 1.), 4.);
    glowK = front * (1. - bar) * 1.25; glowC = room * (1. + 0.9 * dayS) + dayS * paneF * 1.6 * mix(vec3(0.50, 0.42, 0.33), urbanSky, smoothstep(0.02, 0.25, ry.y));
  } else if (kind < 22.5) {                       // a sill and stall riser
    shade *= 1. - 0.25 * front * kLine(abs(P.y - S.y * 0.4), 0.01);
  } else if (kind < 23.5) {
    shade *= 0.9;
  } else if (kind > 28.5) {                       // (the canyon) a made sign: a box with a rim standing proud, its panel
    // 14 cm back inside it, the letters 6 cm off the panel: neon tubes, a lit colour panel, or cut letters. Everything
    // inside moves against the rim as the car passes, because the look-up follows the eye's own ray.
    float face = step(0.5, abs(N.z)), side_ = N.z < 0. ? -1. : 1.;
    float id = mod(seed, 72.), make = floor(seed / 72.), mk = mod(make, 7.), hs = kHash(seed + 3.);
    vec3 ry = normalize(-vKitE), hue = diffuseColor.rgb; vec2 sl = clamp(vec2(ry.x * side_, ry.y) / max(-ry.z * side_, 0.12), -4., 4.);
    float lip_ = min(0.10, min(S.x, S.y) * 0.09), sink = min(0.14, min(S.x, S.y) * 0.13);
    vec2 q = vec2(P.x * side_, P.y), half_ = S.xy * 0.5 - lip_, qb = q + sl * sink, qt = q + sl * sink * 0.55;
    float rimK = step(min(half_.x - abs(q.x), half_.y - abs(q.y)), 0.);              // the box's own rim
    float cheek = (1. - rimK) * step(min(half_.x - abs(qb.x), half_.y - abs(qb.y)), 0.);   // the inner side of that rim
    // the word, and on a sign with room to spare a second, smaller line or a run of bars
    bool tall_ = S.y > S.x; float a_ = tall_ ? 0.25 : 4.; vec2 box_ = half_ * 2. * 0.94; float second = 0.;
    vec2 off = vec2(0.);
    if (!tall_ && S.x / S.y < 3.1) { second = 1.; box_.y *= 0.64; off.y = S.y * 0.13; }
    if (tall_ && S.x / S.y < 0.2) { second = 2.; off.y = S.y * 0.5 - lip_ - box_.x * 2. - 0.1; }
    vec2 fit = box_.x / box_.y > a_ ? vec2(box_.y * a_, box_.y) : vec2(box_.x, box_.x / a_);
    float sd = rWord(urbanSigns, id, (qt - off) / fit + 0.5), sb = rWord(urbanSigns, id, (qb - off) / fit + 0.5);
    float aa = clamp(fwidth(sd), 0.012, 0.25);
    if (second > 1.5) {   // (a tall blade: bars of light down what the word leaves free)
      float y0 = qt.y + S.y * 0.5 - lip_, room_ = S.y - 2. * lip_ - fit.y - 0.2;
      float b = step(y0, room_) * step(0.12, y0) * step(abs(qt.x), half_.x * (0.72 - 0.4 * abs(fract(y0 * 0.9 + 0.5) - 0.5)));
      sd = max(sd, b * (0.5 + 0.35 * (1. - abs(fract(y0 * 2.6) - 0.5) * 3.2)));
    } else if (second > 0.5) {
      float hh = S.y * 0.25, id2 = hs < 0.35 ? 28. : hs < 0.7 ? 29. : 25.; vec2 f2 = vec2(hh * 4., hh);
      sd = max(sd, rWord(urbanSigns, id2, (qt + vec2(0., S.y * 0.28)) / f2 + 0.5));
    }
    float ink = smoothstep(0.5 - aa, 0.5 + aa, sd), core = smoothstep(0.60, 0.70 + aa, sd), halo = pow(clamp(sb * 2., 0., 1.), 2.2);
    vec2 pn = qb / half_; float wash = 0.72 + 0.28 * (1. - dot(pn, pn) * 0.5), er = min(half_.x - abs(qb.x), half_.y - abs(qb.y));
    float seam = kLine(abs(fract(qb.x / 1.2 + 0.5) - 0.5) * 1.2, 0.006) * step(1.6, S.x);
    float line_ = kLine(abs(min(half_.x - abs(qt.x), half_.y - abs(qt.y)) - lip_ * 0.9), max(0.014, lip_ * 0.16));
    vec3 pale = mix(vec3(1., 0.93, 0.82), hue, 0.25), glow_, paint_;
    if (mk < 2.5) {          // neon: the tube round and hot along its middle, its light on the dark panel behind
      paint_ = vec3(0.016, 0.018, 0.026) * (1. - 0.5 * seam);
      glow_ = hue * (0.55 * halo * (1. - ink) + 0.03) + mix(hue * 1.15, mix(hue, vec3(1.), 0.55) * 1.35, core) * ink;
      glow_ = mix(glow_, hue * 1.1, line_ * (1. - ink) * step(0.35, hs));
    } else if (mk < 4.5) {   // a panel lit from inside in its own colour, pale letters
      paint_ = mix(hue * 0.5, vec3(0.8), ink); vec3 deep_ = hue * hue * vec3(0.95, 0.9, 0.9);
      glow_ = mix(deep_ * wash * (0.85 + 0.25 * step(0.2, abs(pn.y))) * (1. - 0.35 * seam) * (1. - 0.45 * halo), pale * 1.15, ink);
    } else if (mk < 5.5) {   // cut metal letters on black, lit from behind
      paint_ = mix(vec3(0.012), vec3(0.25), ink); glow_ = mix(hue * halo * 0.9, pale * 0.95, ink) ;
      glow_ = mix(glow_, hue * 0.8, line_ * (1. - ink));
    } else {                 // a bright panel, dark letters
      paint_ = mix(hue * 0.6, vec3(0.02), ink); glow_ = mix(hue * wash * 0.95, vec3(0.01), ink);
    }
    // (by day the dark panels are enamel in the sign's own colour, the tubes and letters pale on it)
    vec3 enamel = hue * min(1., 0.13 / max(dot(hue, vec3(0.2126, 0.7152, 0.0722)), 0.04)) + 0.012;
    if (mk < 2.5 || (mk > 4.5 && mk < 5.5)) { paint_ = mix(paint_, mix(enamel, vec3(0.86, 0.82, 0.74), ink), 0.9 * dayS); glow_ = mix(glow_, enamel * 1.5 * (1. - ink) + mix(pale, hue, 0.25) * 2.2 * ink, 0.9 * dayS); }
    float shadeIn = smoothstep(0., 0.10, er) * 0.5 + 0.5;
    paint_ *= shadeIn; glow_ *= mix(shadeIn, 1., ink);
    glow_ = mix(glow_, hue * 0.35, cheek); paint_ = mix(paint_, vec3(0.05), cheek);
    // the rim: dark metal, a lit edge line; the box's own sides: folded metal with a vent and the colour's spill
    vec3 metal = vec3(0.045, 0.05, 0.058);
    diffuseColor.rgb = mix(metal * (1. - 0.4 * kLine(abs(fract((abs(N.x) > 0.5 ? P.y : P.x) * 1.7) - 0.5), 0.04)), mix(paint_, metal * 1.6, rimK), face);
    glowC = mix(hue * 0.10, mix(glow_, hue * 0.22, rimK), face); glowK = 1.;
  } else if (kind > 27.5) {                       // (pass 4, step 3) the kerb rail: a line of light along its street side
    glowK = (1. - step(0.5, abs(N.x))) * (abs(N.y) > 0.5 ? 0.9 : 1.); glowC = rim;
    diffuseColor.rgb = mix(diffuseColor.rgb, rim, 0.6);
  } else if (kind > 26.5) {                       // a shelter's glass: dark panes in a frame, the street's sheen across them
    float post = kLine(abs(fract(P.x / 1.5) - 0.5) * 1.5, 0.03), pane = step(0.04, min(e.x, e.y)) * (1. - post);
    float sheen = smoothstep(0.35, 0.5, fract((P.x + P.y * 0.6) * 0.31 + vKitE.x * 0.05)) * smoothstep(0.75, 0.6, fract((P.x + P.y * 0.6) * 0.31 + vKitE.x * 0.05));
    diffuseColor.rgb = mix(diffuseColor.rgb * 0.5, mix(vec3(0.035, 0.05, 0.06), urbanSky * 0.45, (0.25 + 0.5 * sheen) * (1. - urbanNight)), pane);
    glowK = 0.9 * kLine(P.y + S.y * 0.5, 0.05) + pane * (0.05 + 0.10 * sheen); glowC = rim;
  } else if (kind > 25.5) {                       // a lit block of the second row: walk-up flats, a slab with ribbon windows, or
    // a glass front; the wall brick, render, metal or stone; every window a set-back pane with its own room or the sky
    bool sideF = abs(N.x) > 0.5; float up = P.y + S.y * 0.5, sgn = sideF ? -sign(N.x) : sign(N.z);
    float wide = sideF ? S.z : S.x, al = (sideF ? P.z : P.x) * sgn + wide * 0.5, wallF = step(abs(N.y), 0.5);
    vec3 ry = normalize(-vKitE); vec3 ra = vec3((sideF ? ry.z : ry.x) * sgn, ry.y, max(-dot(ry, N), 0.08));
    float far_ = length(vKitE), type = floor(kHash(seed + 2.) * 3.), skin = kHash(seed + 6.);
    float bayW = type < 0.5 ? 2.5 : type < 1.5 ? 1.55 : 1.3; float nb = max(1., floor(wide / bayW + 0.5)); bayW = wide / nb;
    float bx = al / bayW, fy = up / 3.2; vec2 id = vec2(floor(bx), floor(fy)), g = vec2(fract(bx) * bayW, fract(fy) * 3.2);
    vec2 lo = type < 0.5 ? vec2(0.62, 0.85) : type < 1.5 ? vec2(0.03, 0.95) : vec2(0.04, 0.42), hi = vec2(bayW - lo.x, type < 0.5 ? 2.55 : type < 1.5 ? 2.70 : 3.12);
    if (type > 0.5 && type < 1.5 && mod(id.x, 4.) > 2.5) { lo.x = 0.3; hi.x = bayW - 0.3; }
    vec2 fwp = vec2(fwidth(al), fwidth(up)); float fw = max(fwp.x, fwp.y) + 1e-4, near_ = 1. - smoothstep(0.10, 0.45, fw);
    vec2 od = max(lo - g, g - hi); float d = max(od.x, od.y), open_ = (1. - smoothstep(0., fw, d)) * wallF;
    // the wall
    // (step 4) by day a block wears a colour of its own, by its material: glazed brick, pale render, ribbed metal
    float wk = kHash(seed + 31.); vec3 dayW = skin < 0.45 ? (wk < 0.25 ? vec3(0.42, 0.13, 0.09) : wk < 0.5 ? vec3(0.05, 0.25, 0.27) : wk < 0.75 ? vec3(0.50, 0.29, 0.07) : vec3(0.10, 0.14, 0.36))
      : skin < 0.7 ? (wk < 0.3 ? vec3(0.74, 0.72, 0.68) : wk < 0.55 ? vec3(0.70, 0.50, 0.46) : wk < 0.8 ? vec3(0.47, 0.64, 0.66) : vec3(0.70, 0.60, 0.40))
      : (wk < 0.35 ? vec3(0.12, 0.29, 0.35) : wk < 0.65 ? vec3(0.42, 0.21, 0.14) : vec3(0.25, 0.20, 0.40));
    vec3 wall = mix(diffuseColor.rgb, dayW, 0.82 * (1. - urbanDusk)) * (0.9 + 0.2 * kHash(id.y + seed));
    if (skin < 0.45) { vec2 b = vec2(al / 0.42 + 0.5 * mod(floor(up / 0.14), 2.), up / 0.14); float k = kHash(floor(b.x) + floor(b.y) * 57.); vec2 bf = fract(b);
      wall *= mix(1., (0.82 + 0.34 * k) * (1. - 0.35 * max(step(bf.x, 0.05), step(bf.y, 0.14))), 1. - smoothstep(0.02, 0.09, fw)); }
    else if (skin < 0.7) wall *= 1. - 0.30 * near_ * max(kLine(abs(fract(bx) - 0.5) * bayW - bayW * 0.5 + 0.0, 0.012), kLine(abs(g.y - 0.02), 0.02));
    else wall *= mix(1., 0.80 + 0.30 * abs(fract(al * 3.2) * 2. - 1.), near_);
    // a ledge a storey, its shade under it; rain stains; the plinth
    float ledge = kLine(abs(g.y - 0.09), 0.09); wall *= 1. + 0.25 * ledge; wall *= 1. - 0.38 * smoothstep(0.45, 0., 3.2 - g.y) * wallF;
    wall *= 1. - 0.22 * kHash(floor(al * 2.3) + seed) * smoothstep(0.5, 3.2, g.y);
    if (type < 0.5) {   // a sill, a lintel, a cooling box under one window in three
      wall *= 1. + 0.35 * step(abs(g.y - 0.78), 0.07) * step(abs(g.x - bayW * 0.5), bayW * 0.5 - lo.x + 0.12);
      float ac = step(0.66, kHash(id.x * 3.1 + id.y * 7.3 + seed)) * step(rBox(g - vec2(bayW * 0.5, 0.42), vec2(0.40, 0.26)), 0.);
      wall = mix(wall, vec3(0.42, 0.44, 0.45) * (0.6 + 0.4 * step(0.5, fract(g.y * 12.))), ac * near_);
    }
    // the window, 16 cm back: its reveal, its frame, the room or the drawn blind, and what the pane mirrors
    vec3 win = vec3(0.02), winGlow = vec3(0.);
    if (open_ > 0.) {
      float deep = type > 1.5 ? 0.06 : 0.17; vec2 gp = g + ra.xy / ra.z * deep, go = max(lo - gp, gp - hi);
      if (max(go.x, go.y) > 0. && near_ > 0.05) win = wall * (go.y > go.x && gp.y > hi.y ? 0.30 : 0.6);
      else {
        float k = kHash(id.x * 7.7 + id.y * 31.3 + seed + (sideF ? 5. : 0.) * N.x), k2 = fract(k * 57.), pairK = kHash(floor(id.x * 0.5) * 3.7 + id.y * 13.1 + seed);
        float on = step(type > 1.5 ? 0.58 : 0.64, type > 1.5 ? pairK : k);
        vec3 lamp = k2 < 0.62 ? vec3(1., 0.52, 0.18) : k2 < 0.72 ? vec3(0.20, 0.66, 0.72) : k2 < 0.90 ? mix(rim, vec3(1.), 0.06) : vec3(1., 0.68, 0.38);
        vec3 room = far_ < 90. ? 1.1 * rFlat(gp - vec2(0., 0.2), ra, vec2(bayW, 2.9), k, lamp) : lamp * (0.26 + 0.30 * smoothstep(0.8, 2.8, gp.y));
        room = mix(room, lamp * (0.26 + 0.30 * smoothstep(0.8, 2.8, gp.y)), smoothstep(60., 90., far_));
        float blind = hi.y - (hi.y - lo.y) * (k2 < 0.55 ? 0.6 * pow(fract(k2 * 9.), 2.) + 0.06 : 0.);
        room = mix(room, lamp * 0.22 * (0.8 + 0.2 * step(0.5, fract(gp.y * 14.)) * near_), step(blind, gp.y));
        float bars = max(kLine(-max(go.x, go.y), 0.045), kLine(abs(gp.x - bayW * 0.5), 0.028) * step(1.4, bayW)); bars *= mix(0.5, 1., near_);
        // the pane by day: the sky down to the roofs over the way, more of it at a glance; the low sun set on fire in it
        vec3 rf = reflect(ry, N); float fr = 0.12 + 0.88 * pow(1. - clamp(ra.z, 0., 1.), 4.);
        // (step 4) under the roofs a pane mirrors the fronts over the way: sunlit, each stretch its own colour, never black
        float ov = kHash(floor(id.x * 0.34 + seed) * 5.1 + 2.); vec3 over = mix(vec3(0.10, 0.11, 0.12), (ov < 0.25 ? vec3(0.62, 0.30, 0.20) : ov < 0.5 ? vec3(0.16, 0.46, 0.50) : ov < 0.75 ? vec3(0.62, 0.52, 0.36) : vec3(0.46, 0.26, 0.54)) * (0.85 + 0.4 * k), (1. - urbanNight) * (1. - urbanDusk));
        vec3 sky_ = mix(over, mix(urbanSky, urbanSky * vec3(0.42, 0.60, 0.95), clamp(rf.y * 1.6, 0., 1.)), smoothstep(-0.02, 0.10, rf.y + 0.10 * (k - 0.5)));
        // (step 4) at sunset the pane mirrors the low sky: gold by the sun, rose over it, violet the other way
        float sunS = urbanDusk * (1. - smoothstep(0.12, 0.5, urbanNight)), toS = dot(normalize(rf.xz + 1e-5), normalize(vKitSun.xz + 1e-5)) * 0.5 + 0.5;
        vec3 eve = mix(mix(vec3(0.34, 0.20, 0.62), vec3(1.30, 0.52, 0.16), toS * toS), vec3(0.86, 0.28, 0.52), smoothstep(0.02, 0.45, rf.y) * 0.8);
        sky_ = mix(sky_, eve, sunS * 0.85 * smoothstep(-0.04, 0.06, rf.y)); fr = mix(fr, 0.40 + 0.60 * fr, sunS);
        float sunK = pow(max(dot(rf, normalize(vKitSun)), 0.), 24.) * step(0.01, vKitSun.y);
        float dayK = 1. - urbanNight, fs = kHash(seed + 21.);
        // (step 4) the block's film: its colour in every pane by day, turning as you pass
        vec3 film = fs < 0.26 ? vec3(0.16, 0.92, 1.18) : fs < 0.46 ? vec3(0.14, 1.02, 0.74) : fs < 0.66 ? vec3(1.32, 0.40, 0.86) : fs < 0.82 ? vec3(1.42, 0.80, 0.26) : vec3(0.26, 0.46, 1.42);
        film = mix(film, film.zxy * 0.5 + film * 0.5, clamp(1. - ra.z, 0., 1.)); sky_ *= mix(vec3(1.), mix(film, vec3(1.), 0.7 * fr), 1. - urbanDusk); fr = mix(fr, 0.34 + 0.66 * fr, 1. - urbanDusk);
        win = mix(vec3(0.02, 0.028, 0.034) + room * 0.16 * dayK, vec3(0.05), bars);
        winGlow = (1. - bars) * (room * on * (0.35 + 0.65 * k2) * mix(0.10, 1.05, max(urbanNight, 0.7 * urbanDusk)) + dayK * (sky_ * fr * 1.5 * mix(1., 0.6, urbanDusk) + vec3(1., 0.55, 0.22) * sunK * 1.5) + urbanNight * fr * vec3(0.03, 0.05, 0.09));
      }
    }
    diffuseColor.rgb = mix(wall, win, open_);
    open26 = open_;
    // its neon: a tube down one corner of the street face, on some a line under the first ledge
    float tubeX = kHash(seed + 11.) < 0.5 ? 0.22 : wide - 0.22, tubeK = (sideF ? 0. : 1.) * wallF * step(3.4, up) * kLine(abs(al - tubeX), 0.05) * step(0.35, kHash(seed + 12.));
    tubeK = max(tubeK, wallF * kLine(abs(up - 3.12), 0.045) * step(0.4, kHash(seed + 13.)));
    winGlow = mix(winGlow * open_, vec3(0.), tubeK) + rim * tubeK * 1.7 * max(urbanDusk, 0.12);
    // the tube's light on the wall beside it
    kitGlow = winGlow + (1. - open_) * wallF * (sideF ? 0. : 1.) * wall * rim * 1.3 * exp(-abs(al - tubeX) * 1.1) * step(0.35, kHash(seed + 12.)) * urbanNight;
  } else if (kind > 24.5) {                       // an LED hoarding: a night picture of ours that moves, one of the game's own
    // names across it (the neon atlas's boards)
    float face = step(0.5, abs(N.z)), side_ = N.z < 0. ? -1. : 1.;
    vec2 px = P.xy * vec2(side_, 1.); float lw = fwidth(P.x) * 22.;
    px = mix((floor(px * 22.) + 0.5) / 22., px, smoothstep(0.3, 0.9, lw));   // (the wall's own lamps: 45 mm apart)
    vec2 q = px / S.y; float t = urbanClock * urbanMotion, pat = floor(kHash(seed + 4.) * 4.), asp = S.x / S.y;
    vec3 A = diffuseColor.rgb, B2 = rim, art;
    if (pat < 0.5) {   // a low sun in bars over a grid that comes toward the street
      vec2 c = q - vec2(asp * 0.24, -0.02); float r = length(c), hz = q.y + 0.12;
      art = mix(B2 * 0.10, A * 0.16, clamp(q.y + 0.5, 0., 1.));
      art = mix(art, mix(vec3(1., 0.62, 0.22), vec3(1., 0.16, 0.46), 0.5 - c.y * 2.), step(r, 0.30) * step(0.28, fract(c.y * 16.) + step(0.06, c.y)));
      if (hz < 0.) { float z = 0.10 / max(-hz, 0.02); art = A * 0.05 + B2 * 0.9 * max(smoothstep(0.10, 0.02, abs(fract((q.x - asp * 0.24) * z * 2.4) - 0.5)), smoothstep(0.12, 0.02, abs(fract(z * 1.4 + t * 0.4) - 0.5))) * smoothstep(0., 0.12, -hz); }
    } else if (pat < 1.5) {   // trails of light down a bend
      art = mix(vec3(0.010, 0.014, 0.035), A * 0.10, q.y + 0.5);
      for (int k = 0; k < 5; k++) { float fk = float(k), y = -0.32 + 0.13 * fk + 0.16 * sin(q.x * 1.7 + fk * 0.55 + 0.4) - 0.05 * fk * q.x;
        art += mix(A, B2, fk * 0.25) * (smoothstep(0.022, 0.006, abs(q.y - y)) * (0.45 + 0.9 * smoothstep(0.75, 1., fract(q.x * 0.35 - t * (0.16 + 0.04 * fk) + fk * 0.37))) + 0.10 * exp(-abs(q.y - y) * 22.)); }
    } else if (pat < 2.5) {   // rain on glass, a city's lamps out of focus behind it
      art = mix(vec3(0.012, 0.012, 0.03), B2 * 0.12, 0.5 - q.y);
      for (int k = 0; k < 2; k++) { vec2 g2 = q * (5.0 + 3.7 * float(k)) + vec2(t * 0.03, 3.7 * float(k)), i2 = floor(g2); float hk = kHash(i2.x * 7.1 + i2.y * 13.7 + seed);
        art += mix(A, mix(B2, vec3(1., 0.7, 0.35), step(0.6, hk)), step(0.3, hk)) * smoothstep(0.46, 0.05, length(fract(g2) - 0.5 - 0.12 * (hk - 0.5))) * step(0.55, fract(hk * 9.)) * (0.35 + 0.5 * fract(hk * 23.)); }
    } else {   // a city's towers in two depths, their windows on
      art = mix(A * 0.30, vec3(0.015, 0.012, 0.05), clamp(q.y * 1.3 + 0.55, 0., 1.));
      for (int k = 0; k < 2; k++) { float n = k == 0 ? 5. : 3.2, x = q.x * n + float(k) * 3.3 + t * 0.02 * float(k + 1), c2 = floor(x), ht = -0.30 + (k == 0 ? 0.62 : 0.42) * kHash(c2 + seed + float(k) * 17.); float in_ = step(q.y, ht) * step(0.06, fract(x));
        vec2 w2 = vec2(fract(x) * 5., q.y * 15.); art = mix(art, vec3(0.012, 0.012, 0.03) + mix(B2, vec3(1., 0.75, 0.4), kHash(c2 * 3. + 1.)) * step(0.55, kHash(floor(w2.x) + floor(w2.y) * 9. + c2 * 31.)) * step(0.3, fract(w2.x)) * step(0.4, fract(w2.y)) * (k == 0 ? 0.35 : 0.8), in_); }
    }
    float bw = min(0.62 * asp, 1.7), sd2 = rWord(urbanSigns, 48. + floor(kHash(seed + 8.) * 5.), (q - vec2(-asp * 0.5 + bw * 0.5 + 0.06, 0.06)) / vec2(bw, bw * 0.5) + 0.5);
    float aa2 = clamp(fwidth(sd2), 0.02, 0.25), word = smoothstep(0.5 - aa2, 0.5 + aa2, sd2);
    art = mix(art * (1. - 0.6 * smoothstep(0.15, 0.5, sd2)), mix(vec3(1.), A, 0.15) * 1.25, word);
    float grid = mix(smoothstep(0., 0.3, fract(P.x * 22.)) * smoothstep(0., 0.3, fract(P.y * 22.)), 0.8, smoothstep(0.25, 0.7, lw));
    float fr = 1. - step(0.09, min(e.x, e.y));
    diffuseColor.rgb = mix(vec3(0.03, 0.033, 0.04), art * 0.5 + 0.015, face * (1. - fr));
    glowC = art * grid; glowK = face * (1. - fr) * mix(3.4, 0.95, max(urbanNight, 0.62 * urbanDusk));   // (a screen: lit by day too)
  } else {                                        // a flat metal canopy: a lit lip at its front
    glowK = front * kLine(abs(P.y), 0.03) * 0.8; glowC = rim;
  }
  diffuseColor.rgb *= shade;
  // the street's light on the kit after dark: a little of its own colour and the nearest sign's
  float kNight = urbanNight;
  // (pass 4: the sign's light takes the paint it falls on; a flat sum of it made every pale piece a pink or a mint card)
  vec3 kSpill = (diffuseColor.rgb * (0.10 + rim * 0.62 * (0.4 + 0.6 * max(0., N.z))) + rim * 0.018) * kNight * (1. - urbanRetro * 0.3);
  if (kind > 25.5 && kind < 26.5) kSpill = diffuseColor.rgb * (0.11 + 0.20 * exp(-(P.y + S.y * 0.5) / 5.)) * mix(vec3(1.), rim * 1.6, 0.45) * kNight;   // (a block's wall: its own colour, lit from the street, dark above)
  // (pass 4, step 4) at sunset the signs and shops are on already: the sky is still light, so the night alone left them grey
  float lampK = max(kNight, 0.62 * urbanDusk);
  vec3 kGlow = kitGlow + glowC * glowK * emitK * mix(kind > 4.5 && kind < 5.5 ? 0.70 : kind > 20.5 && kind < 21.5 ? 0.50 : 0.16, 1.35, lampK);   // (step 4: a lightbox and a shop window are lit by day too)
  // and the last sun lies warm along the faces turned to it, full above the first storey, the street itself in shade
  float sunset = urbanDusk * (1. - smoothstep(0.12, 0.5, kNight)) * smoothstep(-0.06, 0.02, vKitSun.y);
  // (step 4) by day a front in the shade still has the sunlit street and the sky before it: its bounce, warm low, cool high
  if (kind > 25.5 && kind < 26.5) kGlow += (1. - open26) * diffuseColor.rgb * mix(vec3(1.00, 0.86, 0.68), vec3(0.62, 0.70, 0.84), smoothstep(2., 24., vKitH)) * max(vKitSun.y, 0.) * (1. - urbanDusk) * (urbanRetro > 0.5 ? 0.35 : 1.);
  else kGlow += diffuseColor.rgb * mix(vec3(0.46, 0.42, 0.40), vec3(0.95, 0.84, 0.70), dayS) * max(vKitSun.y, 0.) * (1. - urbanDusk) * (urbanRetro > 0.5 ? 0.25 : 1.) * step(abs(N.y), 0.7);
  vec2 sunH = normalize(vKitSun.xz + 1e-5); float warmK = max(0., dot(N.xz, sunH));
  warmK = (urbanRetro > 0.5 ? step(0.25, warmK) * 0.7 : warmK) * mix(0.35, 1., smoothstep(1.5, 6., vKitH));
  kGlow += sunset * warmK * (diffuseColor.rgb * 1.35 + 0.05) * vec3(1.0, 0.50, 0.20) * (1. - 0.6 * min(1., dot(kGlow, vec3(0.6))));   // (review repair: 1.0 -> 1.35 at night, so the lit pieces stand off the wall)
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
    + rim * step(32.5, kind) * kLine(abs(vKitL.y + 1.16), 0.07) * 1.6 * kNight
    // (by day the cloth lets the light through)
    + diffuseColor.rgb * mix(0.35, 0.8, under) * (1. - urbanDusk) * (1. - kNight) * (1. - step(0.5, urbanRetro));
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
export interface KitUniforms { night:{value:number}; detail:{value:boolean}; look:CityLook; signs?:{value:THREE.Texture | null} }
function kitMaterial(family:number, u:KitUniforms) {
  if (family === F_CROWD) return crowdMaterial(u);   // (pass 4: the people's own light, faces and clothes: Crowd.ts)
  const mat = new THREE.MeshLambertMaterial({ side: family === F_AWNING ? THREE.DoubleSide : THREE.FrontSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.urbanNight = u.night; sh.uniforms.urbanRetro = u.look.retro; sh.uniforms.urbanClock = u.look.clock;
    sh.uniforms.urbanMotion = u.look.motion; sh.uniforms.urbanRain = u.look.rain; sh.uniforms.urbanDetail = u.detail;
    sh.uniforms.urbanDusk = u.look.dusk; sh.uniforms.urbanSky = u.look.sky; sh.uniforms.urbanSun = u.look.sun; sh.uniforms.urbanSigns = u.signs ?? { value: null };
    mirrorUniforms(sh);
    sh.vertexShader = `attribute vec4 kitInfo; varying vec4 vKit; varying vec3 vKitP, vKitS, vKitN, vKitL, vKitE, vKitSun; varying float vPart, vKitH, vKitShop;
      uniform float urbanClock, urbanMotion, urbanNight, urbanRain; uniform vec3 urbanSun;
      ${family === F_PARKED ? 'attribute float part;' : ''}\n` + sh.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vKit = kitInfo; vKitN = normal; vKitL = position;
        vKitS = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vKitP = position * vKitS;
        ${family === F_BLOCK ? `{ mat4 kM = modelMatrix * instanceMatrix; vec3 kE = cameraPosition - (kM * vec4(position, 1.)).xyz, kX = normalize(kM[0].xyz), kY = normalize(kM[1].xyz), kZ = normalize(kM[2].xyz);
          vKitE = vec3(dot(kE, kX), dot(kE, kY), dot(kE, kZ)); vKitSun = vec3(dot(urbanSun, kX), dot(urbanSun, kY), dot(urbanSun, kZ)); }` : 'vKitE = vKitSun = vec3(0.);'}
        vKitH = (instanceMatrix * vec4(position, 1.)).y; { vec2 sh = floor(instanceMatrix[3].xz / 11.); vKitShop = fract(sin(dot(sh, vec2(12.9898, 78.233))) * 43758.5453); }
        ${family === F_PARKED ? 'vPart = part;' : 'vPart = 0.;'}`);
    sh.fragmentShader = MIRROR_PARS + `uniform float urbanNight, urbanRetro, urbanClock, urbanMotion, urbanDusk; uniform bool urbanDetail; uniform vec3 urbanSky; uniform sampler2D urbanSigns;
      varying vec4 vKit; varying vec3 vKitP, vKitS, vKitN, vKitL, vKitE, vKitSun; varying float vPart, vKitH, vKitShop;
      ${COMMON} ${family === F_BLOCK ? ROOMS_GLSL : ''}\n` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${family === F_BLOCK ? BLOCK_DETAIL : family === F_AWNING ? AWNING_DETAIL : PARKED_DETAIL}`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += kSpill * (1. - 0.6 * urbanMirrorPass) + kGlow;\n diffuseColor.rgb *= 1. - 0.75 * urbanMirrorPass;')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>' + MIRROR_OUT);
  };
  mat.customProgramCacheKey = () => 'anaheim-kit-day3-' + family;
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
  compact(tiles:Iterable<[number, TileKit]>, near:(id:number) => boolean, ultra:boolean, x = 0, z = 0) {
    const cut = ultra ? 0 : this.rank(tiles, near, x, z);
    let at = 0;   // (the block's place in the ranking's list)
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
        if (cut && f === F_BLOCK) {   // (Retro over its budget: the pieces that look largest from here)
          const M = m.instanceMatrix.array as Float32Array, C = m.instanceColor!.array as Float32Array, I = this.info[f].array as Float32Array;
          for (let k = 0; k < take; k++) {
            if (this.ranks[at++] < cut || n[f] >= KIT_CAP[f]) continue;
            const o = n[f]++; copied++;
            for (let j = 0; j < REC_M; j++) M[o * REC_M + j] = r.m[k * REC_M + j];
            for (let j = 0; j < REC_C; j++) C[o * REC_C + j] = r.c[k * REC_C + j];
            for (let j = 0; j < REC_I; j++) I[o * REC_I + j] = r.i[k * REC_I + j];
          }
          continue;
        }
        (m.instanceMatrix.array as Float32Array).set(r.m.subarray(0, room * REC_M), n[f] * REC_M);
        (m.instanceColor!.array as Float32Array).set(r.c.subarray(0, room * REC_C), n[f] * REC_C);
        (this.info[f].array as Float32Array).set(r.i.subarray(0, room * REC_I), n[f] * REC_I);
        n[f] += room; copied += room;
      }
    }
    for (let f = 0; f < FAMILIES.length; f++) if (f !== F_CROWD) this.show(f, n[f]);
    this.stats.compactions++; this.stats.copied = copied; this.stats.dropped = dropped;
  }
  private readonly ranks = new Uint8Array(KIT_CAP[F_BLOCK]);
  private readonly tally = new Uint16Array(256);
  /**
   * (the canyon) Retro's triangle budget is +15 % for the whole street, so of the tiles in view it draws RETRO_BLOCKS boxes at
   * most: those that look largest from the eye. Near by that is everything, further off the houses and the big signs.
   * Ranks each box by its face's area over its distance squared, in steps of an eighth of a doubling; returns the lowest rank that
   * still fits (0: they all do). Nothing is allocated.
   */
  private rank(tiles:Iterable<[number, TileKit]>, near:(id:number) => boolean, x:number, z:number) {
    const ranks = this.ranks, tally = this.tally.fill(0); let n = 0;
    for (const [id, kit] of tiles) {
      if (!near(id)) continue;
      const r = kit[F_BLOCK], take = r.n[0] + r.n[1];
      for (let k = 0; k < take && n < ranks.length; k++) {
        const a = k * REC_M, m = r.m, w = m[a] * m[a] + m[a + 2] * m[a + 2], d = m[a + 8] * m[a + 8] + m[a + 10] * m[a + 10], dx = m[a + 12] - x, dz = m[a + 14] - z;
        // (log2 of the area squared over the distance to the fourth)
        const v = Math.log2(Math.max(w, d) * m[a + 5] * m[a + 5]) - 2 * Math.log2(dx * dx + dz * dz + 25), q = Math.max(1, Math.min(255, Math.round(200 + v * 4)));
        ranks[n++] = q; tally[q]++;
      }
    }
    if (n <= RETRO_BLOCKS) return 0;
    let q = 255, sum = tally[255];
    while (q > 1 && sum + tally[q - 1] <= RETRO_BLOCKS) sum += tally[--q];
    return q;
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
