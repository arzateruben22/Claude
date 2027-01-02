// Anaheim neon pass 3 (owner-refs/briefs/anaheim-neon-pass3-2026-12-21.md, section 2a): the people on the sidewalks.
// Pass 4, step 1 (owner-refs/briefs/anaheim-neon-pass4-2026-12-21.md) made them people: in pass 3 the nearest sign's
// colour painted the whole body, a cyan ghost with no face. Now each keeps the colours of its own clothes; the nearest
// signs only edge the side that faces them, falling off with distance; the lamp lights hair and shoulders; there is a
// face in the cast's own style, hair, a garment, hands and shoes.
//
// One instanced, vertex-animated blocky figure (the K4 family in Kit.ts), one draw call. Proportions are the blocky
// cast's (onfoot/blocky/figure.ts layout(): the head a fifth of the height and sitting on the shoulders, the torso as
// wide as it, thick arms with block hands, the crotch at 0.375, the knee at 0.265), and so are the eight looks its people
// start from (onfoot/blocky/spec.ts): a cap, glasses, a beard, long hair, a ponytail, a suit, a dress. Their colours
// are drawn from the palettes below by hash, so a street is never eight clones. The boxes are plain (12 triangles or
// fewer); the shader rounds their edges in the light, and draws the face and the clothes from each box's own local
// coordinates in metres, one pixel soft at any distance: no texture.
//
// Walking needs no JS per frame: a walker's record holds its sidewalk segment (the instance matrix: start and
// direction), the segment's length and a phase; the shader places it at a ping-pong along the segment with a short stand
// at each end that hides the turn, and turns the limbs with analytic cycles. With reduced motion (or the governor's
// first step) the clock is held: everyone stands still in a held pose.
//
// A record: kind data x = mode bits (crowdBits), y = the segment's length (m), z = phase x 4096, w = the nearest lamp
// (lampCode); the instance colour = the wardrobe (wardrobe().code), the nearest sign at the start and at the end of the
// walk (signCode). Every code is a whole number under 2^24, exact in a float.
import { HARBOR_WALKER, HARBOR_TRAVEL, HARBOR_POSE, HARBOR_HEM } from './city-v2/HarborStride';
import { MIRROR_OUT, MIRROR_PARS, mirrorUniforms } from './Mirror';
import * as THREE from 'three';
import type { CityLook } from './StreetMesh';
import { SIGN_HEX } from './Trees';

export function mergeParts(parts:THREE.BufferGeometry[]) {
  const names = Object.keys(parts[0].attributes);
  const out = new THREE.BufferGeometry();
  for (const n of names) {
    const size = parts[0].getAttribute(n).itemSize, arr:number[] = [];
    for (const g of parts) arr.push(...(g.getAttribute(n).array as Float32Array));
    out.setAttribute(n, new THREE.Float32BufferAttribute(arr, size));
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ the figure
const HEAD = 0, HAIRTOP = 1, HAIRBACK = 2, EXTRA = 3, TORSO = 4, HEM = 5, ARM = 6, FORE = 7, THIGH = 8, SHIN = 9, SHOE = 10, PROP = 11, BROLLY = 12, SHADOW = 13;
// bones: 0 body, 1 head, 2-3 upper arms (-x, +x), 4-5 forearms, 6-7 thighs, 8-9 shins, 10 the umbrella, 11 a prop
export const FIGURE_H = 1.75;
const TOP_Y = 1.375;                                // the shoulders, where the head sits
export function crowdGeometry() {
  const pos:number[] = [], nor:number[] = [], sgn:number[] = [], half:number[] = [], pb:number[] = [], idx:number[] = [];
  // a box about (x, y, z), hx hy hz its half sizes; the faces named in `skip` are always hidden and left out
  const box = (x:number, y:number, z:number, hx:number, hy:number, hz:number, bone:number, part:number, skip = '') => {
    for (const [name, a, s] of [['+x', 0, 1], ['-x', 0, -1], ['+y', 1, 1], ['-y', 1, -1], ['+z', 2, 1], ['-z', 2, -1]] as [string, number, number][]) {
      if (skip.includes(name)) continue;
      const b = (a + 1) % 3, c = (a + 2) % 3, first = pos.length / 3, h = [hx, hy, hz], o = [x, y, z];
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const k = [0, 0, 0]; k[a] = s; k[b] = u * s; k[c] = v;
        pos.push(o[0] + k[0] * h[0], o[1] + k[1] * h[1], o[2] + k[2] * h[2]);
        const n = [0, 0, 0]; n[a] = s; nor.push(...n); sgn.push(...k); half.push(...h); pb.push(part, bone);
      }
      idx.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
  };
  box(0, TOP_Y + 0.188, 0, 0.182, 0.188, 0.174, 1, HEAD, '-y');
  // (the hair's three blocks and the hem are placed by the shader, by the style: here only their order)
  box(0, 1.755, 0, 0.198, 0.06, 0.19, 1, HAIRTOP, '-y');
  box(0, 1.58, -0.16, 0.198, 0.15, 0.045, 1, HAIRBACK, '+z');
  box(0, 1.74, 0.17, 0.15, 0.045, 0.03, 1, EXTRA);
  box(0, 1.005, 0, 0.228, 0.365, 0.138, 0, TORSO, '-y');
  box(0, 0.71, 0, 0.234, 0.09, 0.145, 0, HEM, '-y');
  for (const s of [0, 1]) {
    const x = s ? 1 : -1;
    box(x * 0.316, 1.205, 0, 0.084, 0.162, 0.09, 2 + s, ARM, '-y');
    box(x * 0.316, 0.86, 0, 0.078, 0.205, 0.084, 4 + s, FORE);
    box(x * 0.112, 0.55, 0, 0.104, 0.125, 0.112, 6 + s, THIGH, '+y-y');
    box(x * 0.112, 0.265, 0, 0.099, 0.19, 0.106, 8 + s, SHIN, '+y-y');
    box(x * 0.112, 0.05, 0.035, 0.103, 0.05, 0.145, 8 + s, SHOE, '-y');
  }
  box(0, 1.1, -0.215, 0.165, 0.2, 0.075, 11, PROP);
  // plain pieces (no local box: half x = 0): the umbrella and the contact shadow
  const vert = (p:number[], n:number[], part:number, bone:number, k:number[]) => { pos.push(...p); nor.push(...n); sgn.push(...k); half.push(0, 0, 0); pb.push(part, bone); return pos.length / 3 - 1; };
  const tri = (a:number, b:number, c:number) => idx.push(a, b, c);
  // the canopy: eight panels in two rings under a tip, its underside, and a thin shaft down to the hand
  const cx = 0.17, cz = 0.13, rim = 1.95, R = 0.64;
  const at = (k:number, r:number, y:number):number[] => { const a = (k + 0.5) * Math.PI / 4; return [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r]; };
  for (let k = 0; k < 8; k++) {
    const m = k + 0.5, a = (m + 0.5) * Math.PI / 4, n1 = [Math.cos(a) * 0.35, 0.94, Math.sin(a) * 0.35], n2 = [Math.cos(a) * 0.72, 0.69, Math.sin(a) * 0.72];
    const e = [k % 2, 0, 0];
    const t = vert([cx, rim + 0.27, cz], n1, BROLLY, 10, [e[0], 0, 0]), p = vert(at(k, R * 0.58, rim + 0.17), n1, BROLLY, 10, [e[0], 0.58, 0]), q = vert(at(k + 1, R * 0.58, rim + 0.17), n1, BROLLY, 10, [e[0], 0.58, 1]);
    tri(t, q, p);
    const p2 = vert(at(k, R * 0.58, rim + 0.17), n2, BROLLY, 10, [e[0], 0.58, 0]), q2 = vert(at(k + 1, R * 0.58, rim + 0.17), n2, BROLLY, 10, [e[0], 0.58, 1]);
    const u = vert(at(k, R, rim), n2, BROLLY, 10, [e[0], 1, 0]), v = vert(at(k + 1, R, rim), n2, BROLLY, 10, [e[0], 1, 1]);
    tri(p2, q2, v); tri(p2, v, u);
    // (the underside, dark: sign x 2)
    const d = [0, -1, 0], t3 = vert([cx, rim + 0.2, cz], d, BROLLY, 10, [2, 0, 0]), u3 = vert(at(k, R * 0.99, rim), d, BROLLY, 10, [2, 1, 0]), v3 = vert(at(k + 1, R * 0.99, rim), d, BROLLY, 10, [2, 1, 1]);
    tri(t3, u3, v3);
  }
  const hand = [0.318, 1.2, 0.3], top = [cx, rim + 0.25, cz];
  const pole = [0, 1, 2].map((k) => { const a = k * 2 * Math.PI / 3, n = [Math.cos(a), 0, Math.sin(a)], o = [n[0] * 0.011, 0, n[2] * 0.011];
    return [vert([hand[0] + o[0], hand[1], hand[2] + o[2]], n, BROLLY, 10, [3, 0, 0]), vert([top[0] + o[0], top[1], top[2] + o[2]], n, BROLLY, 10, [3, 0, 0])]; });
  for (let k = 0; k < 3; k++) { const [a, b] = pole[k], [c, d] = pole[(k + 1) % 3]; tri(a, b, d); tri(a, d, c); }
  // the contact shadow: a square on the walk, cut to a soft disc by the shader
  const q = 0.42, sh = [[-q, -q], [q, -q], [q, q], [-q, q]].map(([x, z]) => vert([x, 0.004, z], [0, 1, 0], SHADOW, 0, [x / q, 0, z / q]));
  tri(sh[0], sh[2], sh[1]); tri(sh[0], sh[3], sh[2]);
  const g = new THREE.BufferGeometry();
  for (const [name, a, k] of [['position', pos, 3], ['normal', nor, 3], ['cSign', sgn, 3], ['cHalf', half, 3], ['cPart', pb, 2]] as [string, number[], number][]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, k));
  g.setIndex(idx);
  return g;
}

// ------------------------------------------------------------------------------------------------ the wardrobe
// The cast's own skins, hair, tops, trousers and shoes (spec.ts LOOKS; tests/anaheim-neon4.mjs holds them to it), and a
// street's worth more.
// (dressCode and crowdBits give 3 bits to skin, hair, inner and shoe and 4 to top and bottom: swap a colour, never add one)
export const PALETTE = {
  skin: [0xf3d7c1, 0xe3b893, 0xd9a67a, 0xc58a5f, 0xb77d55, 0x8f5d40, 0x6b4530, 0x4b2e1f],
  hair: [0x201c1b, 0x2a201c, 0x402d24, 0x6b4a34, 0xd8a650, 0x8c4524, 0x9a9da3, 0xc94f8e],
  top: [0xbec4ca, 0x6b7851, 0x8fb4d9, 0xb48a5d, 0x1e2a49, 0xa72a2a, 0xf3e7d5, 0xd99a2b, 0x2f8a82, 0x64245a, 0xd9694a, 0x3f6296, 0xf2f2f2, 0x5c636c, 0xe08fac, 0x2b2d31],
  inner: [0xffffff, 0x292a2d, 0xbec4ca, 0xf3e7d5, 0xa72a2a, 0xd99a2b, 0x1e2a49, 0x2f8a82],
  bottom: [0x273244, 0x4d6c93, 0xc7d8ea, 0x1d1d1f, 0x8a8f95, 0x6f7c57, 0xc9b184, 0x1e2a49, 0xeae4d6, 0x5b4636, 0x273244, 0x3b4048],
  shoe: [0x191a1d, 0x243657, 0x6b4a3b, 0x2b2c30, 0x3e2b22, 0x8d2424, 0xf2f2f2, 0x191a1d],
  brolly: [0x1a1c22, 0x23407a, 0xb8262c, 0xe0a52a, 0x1f7f86, 0xdedcd6, 0xcf5c90, 0x35684a],
} as const;
const OFF = (() => { let n = 0; const o:Record<string, number> = {}; for (const [k, v] of Object.entries(PALETTE)) { o[k] = n; n += v.length; } return { ...o, n } as Record<keyof typeof PALETTE | 'n', number>; })();
// hair: 0 short, 1 cap, 2 shaved, 3 long, 4 ponytail, 5 bun, 6 beanie, 7 a hood up
// garments: 0 tee, 1 open overshirt over a tee, 2 hoodie, 3 suit or blazer, 4 dress, 5 bomber, 6 buttoned shirt
// legs: 0 trousers, 1 shorts, 2 a skirt
// props: 0 none, 1 a phone, 2 a tote bag, 3 a backpack
// face: 0 plain, 1 glasses, 2 a beard, 3 lashes and lips, 4 stubble, 5 freckles, 6 lashes and glasses
const LOOK_HAIR = [[1, 1, 6, 0], [0, 0, 0, 1], [2, 2, 1, 6], [3, 3, 3, 5], [4, 5, 4, 3], [4, 3, 4, 6], [0, 0, 0, 2], [3, 3, 5, 3]];
const LOOK_GARMENT = [[0, 2, 0, 5], [1, 6, 1, 0], [6, 0, 6, 2], [3, 1, 4, 3], [5, 2, 0, 5], [1, 0, 2, 1], [3, 3, 6, 1], [4, 4, 3, 4]];
const LOOK_LEGS = [[0, 0, 1, 0], [0, 0, 0, 1], [1, 0, 1, 0], [0, 0, 0, 0], [0, 0, 1, 0], [0, 0, 1, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
const LOOK_FACE = [[0, 4, 0, 1], [1, 1, 0, 4], [2, 2, 4, 2], [3, 3, 6, 3], [3, 3, 3, 6], [5, 3, 5, 3], [4, 4, 0, 1], [3, 3, 3, 3]];
const LOOK_SKIN = [[4, 5, 6, 3], [2, 1, 2, 3], [7, 7, 6, 5], [4, 3, 5, 2], [2, 1, 3, 2], [3, 1, 2, 0], [0, 1, 0, 3], [2, 6, 4, 7]];
const LOOK_COLOUR = [[0, 0, 0, 1], [0, 0, 1, 2], [0, 0, 6, 0], [2, 1, 5, 0], [0, 0, 1, 7], [4, 4, 5, 3], [3, 2, 6, 0], [1, 0, 5, 7]];
const LOOK_TOP = [[15, 5, 11, 7, 8, 12], [1, 0, 11, 13, 2, 7], [0, 12, 8, 10, 6, 4], [3, 6, 13, 14, 9, 0], [15, 14, 9, 13, 5, 10], [2, 7, 10, 12, 8, 6], [4, 13, 4, 0, 3, 11], [5, 8, 7, 14, 9, 5]];
export interface Dress { look:number; hair:number; garment:number; legs:number; prop:number; skin:number; hairColour:number; bottom:number; shoe:number; top:number; inner:number; face:number }
const light = (hex:number) => 0.2126 * ((hex >> 16) / 255) ** 2.2 + 0.7152 * ((hex >> 8 & 255) / 255) ** 2.2 + 0.0722 * ((hex & 255) / 255) ** 2.2;
/** shoes darker than the sleeves, as they are drawn (a white pair only under a white top); black where they would not be */
export const shoesFor = (shoe:number, top:number) => 0.62 * light(PALETTE.shoe[shoe]) < 0.85 * light(PALETTE.top[top]) ? shoe : 0;
/** what one person wears, from a number of its own (h: a hash to 0..1 by salt) */
export function wardrobe(h:(salt:number) => number, look:number, prop:number):Dress {
  const pick = <T>(l:readonly T[], salt:number) => l[Math.floor(h(salt) * l.length) % l.length];
  const garment = pick(LOOK_GARMENT[look], 21), dress = garment === 4;
  let hair = pick(LOOK_HAIR[look], 22);
  const face = pick(LOOK_FACE[look], 24);
  // (a backpack over a dress reads as a hump: a bag in the hand instead)
  if (dress && prop === 3) prop = 2;
  if (hair === 2 && face === 3) hair = 5;
  const top = pick(LOOK_TOP[look], 30);
  return { look, hair, garment, legs: dress ? 2 : garment === 3 ? 0 : pick(LOOK_LEGS[look], 23), prop, skin: pick(LOOK_SKIN[look], 25), hairColour: pick(LOOK_COLOUR[look], 26),
    bottom: garment === 3 && h(27) < 0.6 ? (h(28) < 0.5 ? 3 : 7) : Math.floor(h(27) * 12) % 12, shoe: shoesFor(Math.floor(h(29) * 8) % 8, top), top, inner: Math.floor(h(31) * h(32) * 8) % 8, face };
}
/** the palette entry nearest a colour (a person whose skin and shirt are already given: the crossings' and the lots') */
export const nearestIn = (list:readonly number[], hex:number) => {
  let best = 0, bd = Infinity;
  list.forEach((c, k) => { const d = Math.abs((c >> 16) - (hex >> 16)) + Math.abs(((c >> 8) & 255) - ((hex >> 8) & 255)) + Math.abs((c & 255) - (hex & 255)); if (d < bd) { bd = d; best = k; } });
  return best;
};
export const dressCode = (d:Dress) => d.hair + 8 * (d.garment + 8 * (d.legs + 4 * (d.prop + 4 * (d.skin + 8 * (d.hairColour + 8 * (d.bottom + 16 * d.shoe))))));
/** the mode bits: anim (0 walk, 1 idle, 2 talk, 3 phone, 4 wait, 5 posed from outside: `len` is the swing of the
 * legs, -1 to 1), an umbrella in rain, out by day, stays out in rain, the
 * look, and the rest of the wardrobe (top, inner, face) */
export const crowdBits = (anim:number, umb:boolean, day:boolean, keep:boolean, d:Dress) =>
  anim + (umb ? 8 : 0) + (day ? 16 : 0) + (keep ? 32 : 0) + 64 * d.look + 512 * (d.top + 16 * (d.inner + 8 * d.face));
const step = (v:number, unit:number, from:number, n:number) => Math.max(0, Math.min(n - 1, Math.round((v - from) / unit)));
/** a sign, in the record's own frame (along the walk, across it to its right, up): a quarter of a metre a step along
 * -16..48 m and across -16..16 m, 0.75 m up. 0: none. */
export const signCode = (along:number, across:number, y:number, colour:number) =>
  1 + colour + 8 * (step(along, 0.25, -16, 256) + 256 * (step(across, 0.25, -16, 128) + 128 * step(y, 0.75, 0, 16)));
/** the nearest street lamp in the same frame (half a metre a step, along -48..80 m, across -32..32 m). 0: none. */
export const lampCode = (along:number, across:number) => 1 + step(along, 0.5, -48, 256) + 256 * step(across, 0.5, -32, 128);

// ------------------------------------------------------------------------------------------------ the shader
const c = (g:keyof typeof PALETTE, i:string) => `crowdPal[${OFF[g]} + int(${i} + 0.5)]`;
const RIG = /* glsl */ `
  attribute vec3 cSign, cHalf; attribute vec2 cPart;
  vec3 crowdPos, crowdNor, cBox, cSize; vec4 cRot; float cWalk; bool cGone, cBrolly;
  float cHash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  float cBit(float v, float at, float n) { return mod(floor(v / at), n); }
  // turn p about the x axis through the pivot (y, z) by angle a (negative: a hanging limb swings forward)
  void rotX(inout vec3 p, vec2 piv, float a) { float c = cos(a), s = sin(a); vec2 q = p.yz - piv; p.yz = piv + vec2(q.x * c - q.y * s, q.x * s + q.y * c); }
  void rotY(inout vec3 p, float a) { float c = cos(a), s = sin(a); p.xz = vec2(p.x * c + p.z * s, p.z * c - p.x * s); }
  void crowdApply() {
    float part = cPart.x, bone = cPart.y, bits = kitInfo.x, ph = kitInfo.z / 4096.;
    float anim = mod(bits, 8.), umb = cBit(bits, 8., 2.), day = cBit(bits, 16., 2.), keep = cBit(bits, 32., 2.);
    float dress = instanceColor.r, hair = mod(dress, 8.), garment = cBit(dress, 8., 8.), legs = cBit(dress, 64., 4.), prop = cBit(dress, 256., 4.);
    bool rain = urbanRain > 0.3;
    vec3 p = position, n = normal, h = cHalf;
    cBox = cSign * cHalf; cSize = cHalf; cRot = vec4(1., 0., 1., 0.); cWalk = 0.; cBrolly = rain && umb > 0.5;
    // not out now (by day half the night's people; in rain those who stay in): folded to a point
    cGone = (urbanNight < 0.5 && day < 0.5) || (rain && keep < 0.5);
    if (cGone || (part > 11.5 && part < 12.5 && !cBrolly)) { cGone = true; crowdPos = vec3(0.); crowdNor = n; return; }
    // a hoodie's hood goes up in the rain when there is no umbrella
    if (rain && !cBrolly && garment > 1.5 && garment < 2.5) hair = 7.;
    // the blocks whose place is the style's: hair, what stands on or behind it, the hem, the prop
    vec3 C = p - cBox, H = h;
    if (part > 0.5 && part < 1.5) {
      if (hair > 0.5 && hair < 1.5) { C = vec3(0., 1.758, 0.002); H = vec3(0.194, 0.066, 0.19); }
      else if (hair > 1.5 && hair < 2.5) H = vec3(0.);
      else if (hair > 2.5 && hair < 3.5) { C = vec3(0., 1.758, -0.008); H = vec3(0.206, 0.066, 0.196); }
      else if (hair > 5.5 && hair < 6.5) { C = vec3(0., 1.752, 0.); H = vec3(0.196, 0.092, 0.188); }
      else if (hair > 6.5) { C = vec3(0., 1.758, -0.012); H = vec3(0.212, 0.066, 0.2); }
    } else if (part > 1.5 && part < 2.5) {
      if ((hair > 1.5 && hair < 2.5) || (hair > 5.5 && hair < 6.5)) H = vec3(0.);
      else if (hair > 0.5 && hair < 1.5) { C = vec3(0., 1.55, -0.165); H = vec3(0.182, 0.1, 0.028); }
      else if (hair > 2.5 && hair < 3.5) { C = vec3(0., 1.45, -0.185); H = vec3(0.214, 0.29, 0.062); }
      else if (hair > 6.5) { C = vec3(0., 1.55, -0.175); H = vec3(0.216, 0.2, 0.05); }
    } else if (part > 2.5 && part < 3.5) {
      if (hair < 0.5) { C = vec3(0.028, 1.762, 0.172); H = vec3(0.15, 0.05, 0.036); }
      else if (hair < 1.5) { C = vec3(0., 1.712, 0.24); H = vec3(0.15, 0.012, 0.075); }
      else if (hair < 2.5) H = vec3(0.);
      else if (hair < 3.5) { C = vec3(-0.186, 1.46, 0.10); H = vec3(0.036, 0.25, 0.07); }
      else if (hair < 4.5) { C = vec3(0., 1.52, -0.262); H = vec3(0.056, 0.2, 0.05); }
      else if (hair < 5.5) { C = vec3(0., 1.872, -0.05); H = vec3(0.08, 0.066, 0.08); }
      else if (hair < 6.5) { C = vec3(0., 1.858, 0.); H = vec3(0.034, 0.03, 0.034); }
      else H = vec3(0.);
    } else if (part > 4.5 && part < 5.5) {
      if (garment > 3.5 && garment < 4.5) { C = vec3(0., 0.625, 0.); H = vec3(0.256, 0.185, 0.17); }
      else if (garment > 0.5 && garment < 3.5) { C = vec3(0., 0.715, 0.); H = vec3(0.233, 0.092, 0.1435); }
      else if (garment > 4.5 && garment < 5.5) { C = vec3(0., 0.755, 0.); H = vec3(0.234, 0.05, 0.1445); }
    } else if (part > 10.5 && part < 11.5) {
      if (anim > 2.5 && anim < 3.5) prop = 1.;
      if (prop < 0.5 || (prop < 2.5 && prop > 1.5 && anim > 1.5)) H = vec3(0.);
      else if (prop < 1.5) { C = vec3(anim > 2.5 && anim < 3.5 ? 0.316 : 0., 0.63, 0.094); H = anim > 2.5 && anim < 3.5 ? vec3(0.04, 0.078, 0.008) : vec3(0.); bone = 5.; }
      else if (prop < 2.5) { C = vec3(-0.33, 0.44, 0.); H = vec3(0.045, 0.185, 0.15); bone = 4.; }
      else bone = 0.;
    } else if (part > 5.5 && part < 6.5 && garment > 4.5 && garment < 5.5) H = vec3(0.096, 0.166, 0.102);
    if (part < 11.5) { cSize = H; cBox = cSign * H; p = C + cBox; }
    // how they move
    float t = urbanClock * urbanMotion + ph * 97., sc = length(instanceMatrix[0].xyz), len = kitInfo.y;
    bool harborWalker = ${HARBOR_WALKER};
    float hemY = 0., pace = 0., stride = 0., bounce = 0., rx = 0., ry = 0.;
    float walkS = 0., heading = 0., moving = 0.;
    if (anim < 0.5) {
      // the ping-pong: stand 1.2 s (turning round), walk the segment, stand and turn, walk back
      float v = 1.15 + 0.35 * cHash(ph * 31.), L = max(len, 0.5) / sc, T = L / v + 1.2, tau = mod(t, 2. * T);
      if (harborWalker) {
        ${HARBOR_TRAVEL}
      } else if (tau < 1.2) { walkS = 0.; heading = 3.14159 * (1. - smoothstep(0.3, 0.9, tau)); }
      else if (tau < T) { walkS = (tau - 1.2) * v; moving = 1.; }
      else if (tau < T + 1.2) { walkS = L; heading = 3.14159 * smoothstep(T + 0.3, T + 0.9, tau); }
      else { walkS = L - (tau - T - 1.2) * v; heading = 3.14159; moving = 1.; }
    }
    cWalk = walkS;
    float side = mod(bone, 2.) < 0.5 ? -1. : 1., sw = moving > 0.5 ? walkS / 1.35 * 6.2832 + (side > 0. ? 3.14159 : 0.) : 0.;
    float idle = sin(t * 0.7 + ph * 40.), headY = 0., headX = 0., bodyY = 0., up = 0., el = -0.16, hip = 0., knee = 0.;
    if (harborWalker) {
      ${HARBOR_POSE}
    } else if (moving > 0.5) {
      hip = -0.46 * sin(sw); knee = 0.12 + 0.85 * max(0., cos(sw - 0.25)) * step(0., cos(sw)); up = 0.36 * sin(sw); el = -0.42 + 0.22 * sin(sw);
    } else if (anim < 1.5) { headY = 0.45 * sin(t * 0.35 + ph * 9.) * smoothstep(0.2, 0.8, abs(idle)); bodyY = 0.06 * idle; up = 0.04 * idle * side; }
    else if (anim < 2.5) { headX = 0.10 * max(0., sin(t * 2.3 + ph * 20.)); headY = 0.12 * idle; if (side > 0.) { up = -0.42 - 0.22 * sin(t * 1.7 + ph * 13.); el = -1.15 - 0.4 * sin(t * 2.6 + ph * 17.); } else el = -0.3; }
    else if (anim < 3.5) { if (side > 0.) { up = -0.52; el = -1.62; } headX = 0.30; }
    else if (anim > 4.5) { hip = -0.44 * len * side; knee = 1.1 * max(0., hip); up = 0.36 * len * side; el = -0.16 - 0.24 * abs(len); }
    else { up = -0.22; el = -1.25 - 0.1 * side; headY = 0.5 * sin(t * 0.25 + ph * 5.); bodyY = 0.05 * idle; }
    if (cBrolly && side > 0.) { up = -0.35; el = -1.9; }
    if (bone > 7.5 && bone < 9.5) { rotX(p, vec2(0.455, 0.), knee); rx += knee; }
    if (bone > 5.5 && bone < 9.5) { rotX(p, vec2(0.66, 0.), hip); rx += hip; }
    if (bone > 3.5 && bone < 5.5) { rotX(p, vec2(1.05, 0.), el); rx = el; }
    if (bone > 1.5 && bone < 5.5) { rotX(p, vec2(1.30, 0.), up); rx += up; }
    if (bone > 0.5 && bone < 1.5) { rotX(p, vec2(1.375, -0.02), headX); rx = headX; rotY(p, headY); ry = headY; }
    ${HARBOR_HEM}
    if (part < 12.5) p.y += harborWalker ? bounce : moving * 0.022 * abs(cos(walkS / 1.35 * 6.2832));
    rotY(p, bodyY + heading); ry += bodyY + heading;
    p.z += walkS;
    // (the turn of this block in the district: its limb's, then the walk's: instanceMatrix[2] is the record's own z)
    float yaw = ry + atan(instanceMatrix[2].x, instanceMatrix[2].z);
    cRot = vec4(cos(yaw), sin(yaw), cos(rx), sin(rx));
    if (part > 11.5) { rotY(n, bodyY + heading); }
    else { float cx = cRot.z, sx = cRot.w; n = vec3(n.x, n.y * cx - n.z * sx, n.y * sx + n.z * cx); rotY(n, ry); }
    crowdPos = p; crowdNor = n;
  }
`;
const DRESS = /* glsl */ `
  uniform vec3 crowdPal[${OFF.n}], crowdNeon[8]; uniform float urbanDusk;
  // (eight rows of varyings: with three's own and the shadow's they stay under WebGL 2's floor of fifteen)
  varying vec4 vC0, vC1, vC2, vC3, vC4, vC5, vC6, vCR;
  // a sign's light where this person stands now: its colour, less with distance; xyz of the way to it is kept too
  vec4 crowdSign(float code, vec3 at, out vec3 dir) {
    dir = vec3(0., 1., 0.);
    if (code < 0.5) return vec4(0.);
    float v = code - 1.;
    vec3 L = vec3(mod(floor(v / 2048.), 128.) * 0.25 - 16., floor(v / 262144.) * 0.75, mod(floor(v / 8.), 256.) * 0.25 - 16.) - at;
    float d = length(L); dir = L / max(d, 0.1);
    return vec4(crowdNeon[int(mod(v, 8.) + 0.5)], (1. - smoothstep(9., 14., d)) / (2. + d * d / 7.));
  }
  void crowdDress() {
    float part = cPart.x, bits = kitInfo.x, ph = kitInfo.z / 4096., dress = instanceColor.r, seed = cHash(ph * 77. + 3.);
    float hair = mod(dress, 8.), garment = cBit(dress, 8., 8.), legs = cBit(dress, 64., 4.), prop = cBit(dress, 256., 4.), anim = mod(bits, 8.);
    bool rain = urbanRain > 0.3;
    vec3 skin = ${c('skin', 'cBit(dress, 1024., 8.)')}, hairC = ${c('hair', 'cBit(dress, 8192., 8.)')}, bottom = ${c('bottom', 'cBit(dress, 65536., 16.)')}, shoe = ${c('shoe', 'cBit(dress, 1048576., 8.)')};
    vec3 top = ${c('top', 'cBit(bits, 512., 16.)')}, inner = ${c('inner', 'cBit(bits, 8192., 8.)')};
    float face = cBit(bits, 65536., 8.);
    if (rain && !cBrolly && garment > 1.5 && garment < 2.5) hair = 7.;
    bool cap = (hair > 0.5 && hair < 1.5) || (hair > 5.5 && hair < 6.5);
    vec3 lid = cap ? (seed < 0.4 ? vec3(0.017, 0.018, 0.021) : ${c('inner', 'floor(seed * 7.99)')}) : hairC;
    if (hair > 6.5) { lid = top; hairC = top; }
    vec3 A = skin, B = skin;
    if (part < 0.5) { A = skin; B = hairC; }
    else if (part < 1.5) { A = lid; B = lid * 0.7; }
    else if (part < 2.5) A = hairC;
    else if (part < 3.5) { A = hair > 0.5 && hair < 1.5 ? mix(lid, vec3(0.18), 0.35) : cap ? lid * 1.5 + 0.05 : hairC; }
    else if (part < 4.5) { A = top; B = garment > 2.5 && garment < 3.5 ? vec3(0.80) : garment > 3.5 && garment < 4.5 ? skin : inner; }
    else if (part < 5.5) { A = garment < 0.5 || garment > 5.5 ? bottom : top; B = bottom; }
    else if (part < 6.5) { A = garment > 3.5 && garment < 4.5 ? skin : top; B = skin; }
    else if (part < 7.5) { A = garment < 0.5 || (garment > 3.5 && garment < 4.5) || garment > 5.5 || (garment > 0.5 && garment < 1.5 && seed > 0.55) ? skin : top; B = skin; }
    else if (part < 8.5) { A = legs > 1.5 ? skin : bottom; B = bottom; }
    else if (part < 9.5) { A = legs > 0.5 ? skin : bottom; B = legs > 0.5 && legs < 1.5 ? vec3(0.75) : A * 0.8; }
    else if (part < 10.5) { A = shoe; B = seed < 0.6 ? vec3(0.62) : shoe * 0.5; }
    else if (part < 11.5) { A = anim > 2.5 && anim < 3.5 ? vec3(0.012) : ${c('top', 'floor(cHash(ph * 19.) * 15.99)')}; B = A * 0.45; }
    else if (part < 12.5) { A = ${c('brolly', 'floor(cHash(ph * 11.) * 7.99)')}; B = seed > 0.62 ? mix(A, vec3(0.75), 0.6) : A; if (cSign.x > 1.5) A = B = cSign.x > 2.5 ? vec3(0.16) : A * 0.25; else if (cSign.x > 0.5) A = B; }
    // wet through: cloth and hair a step darker, skin hardly
    if (rain && part < 10.5) { A *= distance(A, skin) < 0.001 ? 0.94 : 0.80; B *= distance(B, skin) < 0.001 ? 0.94 : 0.84; }
    float shut = urbanMotion > 0.5 && fract(urbanClock * 0.21 + ph * 7.3) > 0.972 ? 1. : 0.;
    float talk = anim > 1.5 && anim < 2.5 ? max(0., sin(urbanClock * urbanMotion * 7. + ph * 90.)) : 0.;
    // the two colours with the part and the style that draws it; the place in the box and the box, with the person's own
    // number and face; how the block is turned
    vC0 = vec4(A, part); vC1 = vec4(B, part < 3.5 ? hair : part < 6.5 ? garment : part > 10.5 ? (anim > 2.5 && anim < 3.5 ? 1. : prop) : legs);
    vC2 = vec4(part > 11.5 ? cSign : cBox, seed); vC3 = vec4(part > 11.5 ? vec3(0.) : cSize, face); vCR = cRot;
    // the light where they stand: the nearest sign (of the two at the ends of the walk, the nearer now), the lamp
    float sc = length(instanceMatrix[0].xyz); mat3 im = mat3(instanceMatrix[0].xyz, instanceMatrix[1].xyz, instanceMatrix[2].xyz) / sc;
    vec3 at = vec3(0., 1.25, cWalk) * sc, d1, d2;   // (a chest's height)
    vec4 s1 = crowdSign(instanceColor.g, at, d1), s2 = crowdSign(instanceColor.b, at, d2);
    float w1 = s1.a * s1.a, w2 = s2.a * s2.a, ws = max(w1 + w2, 1e-6);
    vC4 = vec4((s1.rgb * s1.a * w1 + s2.rgb * s2.a * w2) / ws * urbanDusk, shut);
    vC5 = vec4(im * normalize(d1 * w1 + d2 * w2 + vec3(0., 1e-4, 0.)), talk);
    float lv = kitInfo.w - 1.;
    vec3 L = kitInfo.w > 0.5 ? vec3(floor(lv / 256.) * 0.5 - 32., 7.4, mod(lv, 256.) * 0.5 - 48.) - at : vec3(0., 30., 0.);
    float ld = length(L);
    // (a lamp overhead lights hair and shoulders; far from one, what comes down is the street's own glow)
    vC6 = vec4(im * normalize(vec3(L.x * 0.55, L.y, L.z * 0.55)) * (0.30 + 0.70 / (1. + dot(L.xz, L.xz) / 110.)),
      dot(im * vec3(crowdPos.x, 0., crowdPos.z - cWalk), vC5.xyz));   // (how far to the sign's side of the body this is)
  }
`;
const DRAW_PARS = /* glsl */ `
  varying vec4 vC0, vC1, vC2, vC3, vC4, vC5, vC6, vCR;
  uniform float urbanRain, crowdSoft;
  float cdBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
  float cdIn(float d, float aa) { return clamp(0.5 - d / aa, 0., 1.); }
  float cdLine(float d, float w, float aa) { return clamp(0.5 - (abs(d) - w) / aa, 0., 1.) * min(1., 3. * w / aa); }
  // the face, in head widths (x from the middle, y from the chin), in the cast's own style (onfoot/blocky/faces.ts): slab
  // brows, rounded square eyes with a dark rim, a big iris and its glint, a small nose, a smile
  vec3 cdFace(vec2 f, float aa, vec3 skin, vec3 hairC, float seed, float kind, float shut, float talk) {
    vec3 col = skin; float show = 1. - smoothstep(0.07, 0.2, aa);
    vec3 ink = vec3(0.011, 0.009, 0.009);
    bool lash = (kind > 2.5 && kind < 3.5) || kind > 5.5, specs = (kind > 0.5 && kind < 1.5) || kind > 5.5;
    float ax = abs(f.x), sx = f.x < 0. ? -1. : 1.;
    col = mix(col, col * vec3(1.06, 0.74, 0.68), 0.42 * smoothstep(0.13, 0.02, length(vec2(ax - 0.30, (f.y - 0.27) * 1.2))));
    // a beard: jaw and cheeks, round the mouth
    if (kind > 1.5 && kind < 2.5) {
      float b = max(cdIn(cdBox(vec2(f.x, f.y - 0.07), vec2(0.6, 0.155), 0.02), aa), cdIn(cdBox(vec2(ax - 0.46, f.y - 0.3), vec2(0.09, 0.26), 0.03), aa));
      b = max(b, cdIn(cdBox(vec2(f.x, f.y - 0.265), vec2(0.17, 0.026), 0.02), aa));
      col = mix(col, hairC, b * (1. - cdIn(cdBox(vec2(f.x, f.y - 0.185), vec2(0.105, 0.035), 0.03), aa)));
    }
    if (kind > 3.5 && kind < 4.5) col *= 1. - 0.28 * smoothstep(0.30, 0.16, f.y + 0.35 * max(0., 0.42 - ax) * step(f.y, 0.3));
    if (kind > 4.5 && kind < 5.5) { vec2 q = vec2(ax - 0.27, f.y - 0.30) * 21.; vec2 i = floor(q), g = fract(q) - 0.5; col *= 1. - 0.3 * show * step(length(i + 0.5), 2.6) * step(length(g), 0.26) * step(0.35, fract(sin(dot(i, vec2(12.9, 78.2)) + seed) * 437.5)); }
    // the eyes
    float ey = f.y - 0.445 - 0.02 * seed, ex = ax - 0.205, open = shut > 0.5 ? 0.12 : 1.;
    float eye = cdBox(vec2(ex, ey), vec2(0.084, 0.080 * open), 0.045 * open);
    float rim = cdIn(eye - 0.016, aa); if (lash) rim = max(rim, cdIn(cdBox(vec2(ex - 0.10, ey - 0.082) * mat2(0.88, -0.48, 0.48, 0.88), vec2(0.036, 0.012), 0.008), aa) * open);
    col = mix(col, ink, rim * show);
    col = mix(col, vec3(0.80, 0.82, 0.86), cdIn(eye, aa) * show * step(shut, 0.5));
    float gaze = (fract(seed * 13.7) - 0.5) * 0.05; vec2 ip = vec2(f.x - sx * 0.205 - gaze, ey);
    float iris = cdIn((length(ip / vec2(0.05, 0.068)) - 1.) * 0.057, aa) * cdIn(eye, aa) * step(shut, 0.5);
    col = mix(col, fract(seed * 5.3) < 0.7 ? vec3(0.030, 0.017, 0.010) : vec3(0.02, 0.09, 0.13), iris * show);
    col = mix(col, vec3(1.), cdIn(length(ip - vec2(-0.017, 0.026)) - 0.017, aa) * iris * show);
    // the brows: slabs, lower at the inner end
    vec2 bq = vec2(ax - 0.215, f.y - 0.622 - 0.02 * seed); bq.y -= bq.x * (lash ? 0.08 : 0.04 + 0.22 * fract(seed * 3.3)) - (lash ? 0.6 : 0.25) * bq.x * bq.x;
    col = mix(col, mix(ink, hairC, 0.45), cdIn(cdBox(bq, vec2(0.122, lash ? 0.016 : 0.027), 0.014), aa) * show);
    if (specs) { float g = min(abs(cdBox(vec2(ex, ey), vec2(0.128, 0.110), 0.05)), cdBox(vec2(f.x, ey - 0.02), vec2(0.075, 0.004), 0.)); col = mix(col, vec3(0.035), cdIn(g - 0.010, aa) * show); }
    // the nose, the mouth (a smile, a straight line, or open while talking)
    col = mix(col, skin * 0.55, cdLine(length(vec2(f.x, (f.y - 0.335) * 1.4)) - 0.034, 0.007, aa) * step(f.y, 0.325) * show);
    float mx = clamp(f.x, -0.115, 0.115), smile = 2.6 + 3.2 * fract(seed * 9.1), my = 0.168 + mx * mx * smile;
    vec3 lip = lash ? mix(skin, vec3(0.42, 0.045, 0.05), 0.75) : mix(ink, skin, 0.12);
    col = mix(col, lip, cdIn(length(vec2(f.x - mx, f.y - my)) - (lash ? 0.018 : 0.011), aa) * show);
    if (talk > 0.05) col = mix(col, vec3(0.05, 0.012, 0.012), cdIn(cdBox(vec2(f.x, f.y - 0.165), vec2(0.07, 0.012 + 0.04 * talk), 0.02), aa) * show);
    return col;
  }
`;
const DRAW = /* glsl */ `
  vec3 vCA = vC0.rgb, vCB = vC1.rgb, vCP = vC2.xyz, vCH = vC3.xyz, vCRim = vC4.rgb, vCSign = vC5.xyz, vCLamp = vC6.xyz;
  float cPt = vC0.a, cGs = vC1.a, cSeed = vC2.a, cFace = vC3.a, cAo = 1., cGloss = 0., cEmit = 0., cAlpha = 1., cCloth = 0.;
  vec3 cBase = vCA, cGlow = vec3(0.), cN;
  if (cPt > 12.5) {
    // the contact shadow: darkest under the shoes, soft to nothing at its edge (coverage where the target is
    // multisampled, an ordered dither where it is not: no blending)
    float r = length(vCP.xz), dth = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
    cAlpha = (0.30 + 0.56 * urbanNight) * smoothstep(1., 0.3, r);
    if (crowdSoft < 0.5) { if (cAlpha < 0.15 + 0.75 * dth) discard; cAlpha = 1.; } else { cAlpha += (dth - 0.5) * 0.22; if (cAlpha < 0.1) discard; }
    cBase = vec3(0.004); cN = vec3(0., 1., 0.);
  } else if (cPt > 11.5) {
    // the umbrella: taut panels between dark ribs, a hem, its underside in the dark
    cN = normalize(vNormal * mat3(viewMatrix));
    if (vCP.x < 1.5) {
      float ar = max(fwidth(vCP.z), 1e-4), rib = min(vCP.z, 1. - vCP.z) * max(vCP.y, 0.05);
      cBase = vCA * (1. - 0.45 * cdIn(rib - 0.012, ar)) * (0.86 + 0.28 * sin(vCP.z * 3.14159) * vCP.y);
      cBase *= 1. - 0.35 * cdIn(0.955 - vCP.y, max(fwidth(vCP.y), 1e-4));
      cGloss = 0.6;
    } else cAo = 0.75;
  } else {
    // the block's own rounded edges: the normal turns over the last few centimetres, so light runs along them
    vec3 P = vCP, H = vCH, a = abs(P) / max(H, vec3(1e-3)); float rr = min(cPt < 3.5 ? 0.05 : 0.034, 0.7 * min(H.x, min(H.y, H.z)));
    vec3 q = max(abs(P) - (H - rr), 0.) * sign(P), ln = normalize(q + 1e-5 * sign(P));
    // (2026-12-23, off Retro) lit as a body, not a card: across each face the normal leans out to its sides, as round a chest,
    // an arm or a cheek; and cloth has creases that catch the light, closest at the elbows, the waist and the knees. The
    // creases go before they are a few pixels wide.
    float real = urbanRetro > 0.5 ? 0. : 1., near = max(H.y - abs(P.y), 0.), crease = 0.;
    // cloth, not the bare skin the same blocks draw: a forearm and a hand, an arm under a short sleeve, legs under a skirt or shorts
    if (cPt > 3.5 && cPt < 9.5) cCloth = cPt < 5.5 ? 1. : cPt < 6.5 ? (cGs > 3.5 && cGs < 4.5 ? 0. : cGs < 0.5 || cGs > 5.5 ? step(-0.085, P.y) : 1.)
      : cPt < 7.5 ? step(0.001, distance(vCA, vCB)) * step(-0.030, P.y) : cGs > 1.5 || (cGs > 0.5 && cPt > 8.5) ? 0. : 1.;
    if (real > 0.5) {
      ln += (cPt < 0.5 ? 0.4 : 0.85) * vec3(P.x / H.x, 0., P.z / H.z) * (1. - abs(ln.y));
      float fw = fwidth(P.y) + 0.5 * (fwidth(P.x) + fwidth(P.z)), wa = P.y * 74. + (P.x - P.z) * 23. * (vC2.a > 0.5 ? 1. : -1.) + 2.2 * sin((P.x + P.z) * 21. + vC2.a * 40.) + vC2.a * 90.;
      crease = cCloth * smoothstep(0.020, 0.006, fw) * (0.25 + 0.75 * smoothstep(0.16, 0.02, near));
      ln.y += 0.34 * crease * cos(wa) * (1. - abs(ln.y));
      ln = normalize(ln);
    }
    vec3 lt = vec3(ln.x, ln.y * vCR.z - ln.z * vCR.w, ln.y * vCR.w + ln.z * vCR.z);
    cN = vec3(lt.x * vCR.x + lt.z * vCR.y, lt.y, lt.z * vCR.x - lt.x * vCR.y);
    bool front = a.z > a.x && a.z > a.y && P.z > 0., back = a.z > a.x && a.z > a.y && P.z < 0., flank = a.x > a.y && a.x > a.z;
    vec2 px = fwidth(P.xy) + fwidth(P.zy) * 0.5; float aa = max(max(px.x, px.y), 1e-4), ax = abs(P.x), y = P.y;
    // folds and wear: a slow unevenness, so no face is a flat card
    float fold = sin(y * 31. + sin((P.x + P.z) * 17. + cSeed * 20.) * 1.8 + cSeed * 40.);
    if (cPt < 0.5) {
      // the head: the face in front, hair down the sides and the back
      float hy = (y + H.y) / 0.364;
      if (front && !(cGs > 6.5 && (ax > 0.158 || hy > 0.93))) {
        cBase = cdFace(vec2(P.x / 0.364, hy), aa / 0.364, vCA, vCB, cSeed, cFace, vC4.a, vC5.a);
        if (cGs > 1.5 && cGs < 2.5) { } else {
          float brow = 0.86 + 0.05 * sin(P.x * 26. + cSeed * 9.) - (cGs > 2.5 && cGs < 5.5 ? 0.34 * max(0., ax / 0.182 - 0.72) : 0.);
          cBase = mix(cBase, vCB * 0.85, cdIn(brow - hy, aa / 0.364));
        }
      } else if (cGs > 6.5) cBase = vCB;
      else if (!(cGs > 1.5 && cGs < 2.5)) {
        float line = back ? 0.16 : P.z < 0.0 ? 0.42 : P.z < 0.06 ? (cGs > 2.5 && cGs < 3.5 ? 0.05 : 0.50) : 0.74;
        cBase = mix(vCA, vCB, cdIn(line - hy, aa / 0.364));
        if (flank && cGs < 2.5) { float ear = cdBox(vec2(P.z - 0.018, hy - 0.45), vec2(0.03, 0.095), 0.02); cBase = mix(cBase, vCA * 0.80, cdIn(ear, aa / 0.364)); cBase = mix(cBase, vCA * 0.5, cdLine(ear, 0.006, aa)); }
      } else if (cFace > 1.5 && cFace < 2.5 && !back) cBase = mix(vCA, vCB, cdIn(hy - 0.42 + (P.z < -0.02 ? 1. : 0.), aa / 0.364));
      cAo = 0.72 + 0.28 * smoothstep(0., 0.25, hy);
      if (cGs > 0.5 && cGs < 1.5 && front) cAo *= 1. - 0.45 * smoothstep(0.62, 0.92, hy);
    } else if (cPt < 3.5) {
      // hair, a cap, a beanie: strands or ribs, and a soft shine along the top
      float knit = cPt < 1.5 && cGs > 5.5 ? 1. : 0.;
      cBase *= 0.90 + 0.10 * sin((P.x + P.z * 0.6) * 95. + sin(y * 22.) * 1.2) * smoothstep(0.02, 0.006, aa);
      cGloss = 0.45; cAo = 0.80 + 0.20 * smoothstep(-1., 0.4, y / max(H.y, 0.01));
    } else if (cPt < 4.5) {
      float g = cGs; vec3 ink = cBase * 0.42;
      if (front) {
        if (g < 0.5) {
          // a tee: the neck band and a print on two in three
          cBase = mix(cBase, ink, cdLine(length(vec2(P.x, (y - 0.385) * 1.1)) - 0.115, 0.010, aa));
          float k = fract(cSeed * 6.7);
          if (k < 0.24) cBase = mix(cBase, vCB, max(cdIn(cdBox(vec2(P.x, y - 0.13), vec2(0.5, 0.022), 0.), aa), cdIn(cdBox(vec2(P.x, y - 0.06), vec2(0.5, 0.022), 0.), aa)));
          else if (k < 0.46) { float d = cdBox(vec2(P.x, y - 0.13), vec2(0.105, 0.075), 0.02); cBase = mix(cBase, vCB, cdIn(d, aa)); cBase = mix(cBase, vCA, max(cdIn(length(vec2(P.x + 0.035, y - 0.13)) - 0.038, aa), cdIn(cdBox(vec2(P.x - 0.05, y - 0.13), vec2(0.022, 0.045), 0.004), aa))); }
          else if (k < 0.64) cBase = mix(cBase, vCB, step(0.5, fract((y + 0.4) * 9.)) * smoothstep(0.03, 0.01, aa));
        } else if (g < 1.5 || (g > 4.5 && g < 5.5)) {
          // an open overshirt or bomber over a tee: the opening, its edges, a collar, pockets, buttons or a zip
          float gap = g < 1.5 ? 0.052 + 0.055 * smoothstep(-0.36, 0.36, y) : 0.040 + 0.03 * smoothstep(-0.36, 0.36, y);
          float in0 = cdIn(ax - gap, aa); cBase = mix(cBase, vCB * (0.80 + 0.2 * smoothstep(0., gap, gap - ax)), in0);
          cBase = mix(cBase, g < 1.5 ? ink : vec3(0.32), cdLine(ax - gap - 0.008, 0.007, aa));
          if (g < 1.5) {
            cBase = mix(cBase, ink, max(cdLine(cdBox(vec2(ax - 0.150, y - 0.115), vec2(0.042, 0.05), 0.008), 0.004, aa) * 0.8, cdIn(cdBox(vec2(ax - 0.150, y - 0.148), vec2(0.042, 0.004), 0.), aa) * 0.7));
            float bt = length(vec2(P.x - gap - 0.026, fract((y + 0.05) / 0.12) * 0.12 - 0.06)) - 0.009; cBase = mix(cBase, vec3(0.55), cdIn(bt, aa) * step(-0.3, y) * step(y, 0.3));
            cBase *= 1. + 0.16 * cdIn(cdBox(vec2(ax - gap - 0.045, y - 0.325), vec2(0.05, 0.035), 0.01), aa);
          }
        } else if (g < 2.5) {
          // a hoodie: the pouch, two cords, the hood's fold round the neck
          float po = max(cdBox(vec2(P.x, y + 0.21), vec2(0.150, 0.088), 0.02), (ax - 0.150) * 0.75 + (y + 0.17) * 0.6 - 0.0);
          cBase = mix(cBase, ink, cdLine(po, 0.005, aa) * 0.85);
          cBase = mix(cBase, vec3(0.62), cdIn(cdBox(vec2(ax - 0.042, y - 0.20), vec2(0.006, 0.085), 0.004), aa));
          cBase *= 1. - 0.30 * smoothstep(0.25, 0.36, y + 0.18 * ax);
        } else if (g < 3.5) {
          // a suit: the white shirt in the lapels' V, a tie on half, a button, a pocket square
          float v = ax - 0.30 * (y + 0.03), sh = cdIn(v, aa) * step(-0.03, y);
          cBase = mix(cBase, vCB, sh);
          if (cSeed < 0.55) cBase = mix(cBase, cSeed < 0.2 ? vec3(0.32, 0.02, 0.02) : cSeed < 0.38 ? vec3(0.02, 0.05, 0.16) : vec3(0.35, 0.22, 0.03), cdIn(ax - 0.020 - 0.014 * (0.36 - y), aa) * sh * step(y, 0.335));
          cBase = mix(cBase, ink, cdLine(v - 0.006, 0.005, aa) * step(-0.05, y));
          cBase = mix(cBase, ink, cdLine((v - 0.055) * 1., 0.004, aa) * step(0.10, y) * 0.7);
          cBase = mix(cBase, ink * 0.5, cdIn(length(vec2(P.x, y + 0.09)) - 0.011, aa)); cBase = mix(cBase, ink, cdLine(P.x, 0.003, aa) * step(y, -0.04) * 0.8);
          cBase = mix(cBase, vec3(0.75), cdIn(cdBox(vec2(P.x - 0.135, y - 0.135), vec2(0.026, 0.010), 0.002), aa));
        } else if (g < 4.5) {
          // a dress: a square neckline, a belt
          cBase = mix(cBase, vCB, cdIn(cdBox(vec2(P.x, y - 0.37), vec2(0.115, 0.095), 0.02), aa));
          cBase = mix(cBase, ink, cdIn(cdBox(vec2(P.x, y + 0.105), vec2(0.5, 0.020), 0.), aa));
        } else {
          // a buttoned shirt: collar, placket, pocket
          cBase = mix(cBase, ink, cdLine(ax - 0.022, 0.003, aa) * 0.7);
          cBase = mix(cBase, vec3(0.8), cdIn(length(vec2(P.x, fract((y + 0.03) / 0.115) * 0.115 - 0.0575)) - 0.008, aa) * step(y, 0.30));
          cBase = mix(cBase, ink, cdLine(ax * 0.75 - (0.375 - y), 0.006, aa) * step(0.27, y) * step(ax, 0.13));
          cBase = mix(cBase, ink, cdLine(cdBox(vec2(P.x - 0.125, y - 0.12), vec2(0.042, 0.048), 0.006), 0.0035, aa) * 0.7);
        }
        cBase *= 1. - 0.10 * smoothstep(0.17, 0.225, ax);
      } else if (back) { cBase = mix(cBase, ink, cdLine(y - 0.215 - 0.05 * ax, 0.004, aa) * 0.6); if (g > 3.5 && g < 4.5) cBase = mix(cBase, vCB, cdIn(cdBox(vec2(P.x, y - 0.37), vec2(0.10, 0.07), 0.02), aa)); }
      if (g > 4.5 && g < 5.5) cBase *= 0.88 + 0.16 * abs(sin(y * 30.));
      cBase *= 1. + 0.055 * fold;
      // shade under the chin, down the waist, between the arms
      cAo = (1. - 0.42 * smoothstep(0.24, 0.36, y) * smoothstep(0.26, 0.10, ax)) * (0.80 + 0.20 * smoothstep(-0.36, 0.1, y)) * (flank ? 0.62 : 1.);
    } else if (cPt < 5.5) {
      cBase *= (1. + 0.05 * fold) * (cGs > 3.5 && cGs < 4.5 ? 0.92 + 0.10 * sin(P.x * 52. + P.z * 40.) : 1.);
      if (cGs < 0.5 || cGs > 5.5) { cBase = mix(cBase, cBase * 0.45, cdIn(abs(y - 0.055) - 0.014, aa)); if (front) cBase = mix(cBase, vec3(0.42, 0.36, 0.22), cdIn(cdBox(vec2(P.x, y - 0.055), vec2(0.020, 0.013), 0.003), aa)); }
      else {
        // the coat's skirt: its opening carries on down (a suit's falls away to the sides), and a stitched hem
        if (front && cGs < 1.5) cBase = mix(cBase, vCB, cdIn(ax - 0.045, aa));
        if (front && cGs > 2.5 && cGs < 3.5) cBase = mix(cBase, vCB, cdIn(ax - 0.10 * (0.045 - y) / 0.13, aa));
        if (front && cGs > 4.5) cBase = mix(cBase, vCB, cdIn(ax - 0.034, aa));
        cBase = mix(cBase, cBase * 0.5, cdLine(y + H.y - 0.02, 0.003, aa) * 0.8);
      }
      cAo = 0.74 + 0.26 * smoothstep(-0.09, 0.06, y);
    } else if (cPt < 7.5) {
      bool lower = cPt > 6.5;
      if (!lower) {
        float cut = cGs < 0.5 || cGs > 5.5 ? -0.085 : -9.;                       // a short sleeve ends above the elbow
        cBase = mix(cBase, vCB, cdIn(y - cut, aa)); cBase = mix(cBase, vCA * 0.5, cdLine(y - cut, 0.006, aa));
        if (cGs > 4.5 && cGs < 5.5) cBase *= 0.86 + 0.18 * abs(sin(y * 30.));
        cAo = 0.80 + 0.20 * smoothstep(-0.1, 0.14, y);
      } else {
        // the hand: the block below the wrist, a step darker than the sleeve or the arm above it, fingers as dark lines
        float w = cdIn(y + 0.030, aa); vec3 hand = vCB * 0.74;
        cBase = mix(cBase, hand, w); cBase = mix(cBase, cBase * 0.45, cdLine(y + 0.028, 0.006, aa));
        if (front || back) cBase *= 1. - 0.32 * w * cdLine(fract((P.x + 0.078) / 0.052) * 0.052 - 0.026, 0.0035, aa) * step(y, -0.115);
        cAo = 0.88;
      }
      cBase *= 1. + 0.05 * fold;
    } else if (cPt < 9.5) {
      bool lower = cPt > 8.5;
      if (cGs > 0.5 && cGs < 1.5) {
        if (!lower) cBase = vCA; else { cBase = mix(cBase, vCB, cdIn(y + 0.115, aa)); }
      } else if (cGs < 0.5) {
        if (flank) cBase = mix(cBase, cBase * 0.55, cdLine(P.z, 0.003, aa));
        if (lower) cBase = mix(cBase, cBase * 0.6, cdLine(y + 0.165, 0.004, aa));
        cBase *= 1. + 0.06 * fold;
      }
      cAo = (lower ? 0.66 + 0.26 * smoothstep(-0.18, 0.1, y) : 0.76) * (flank ? 0.80 : 1.);
    } else if (cPt < 10.5) {
      cBase = mix(cBase, vCB, cdIn(y + 0.026, aa));                               // the sole
      if (a.y > a.x && a.y > a.z && P.y > 0.) { cBase = mix(cBase, vec3(0.45), cdLine(fract((P.z - 0.01) / 0.035) * 0.035 - 0.0175, 0.004, aa) * step(ax, 0.035) * step(0.0, P.z) * step(P.z, 0.085)); cBase *= 1. - 0.2 * cdLine(P.z - 0.095, 0.004, aa); }
      cAo = 0.62;
    } else if (cGs < 1.5) {
      // a phone: a lit screen toward the face
      if (front) { float s = cdIn(cdBox(P.xy, vec2(0.034, 0.07), 0.006), aa); cGlow = mix(vec3(0.35, 0.55, 0.95), vec3(0.9, 0.95, 1.), step(0.5, fract(y * 38.))) * s * 0.9; }
    } else {
      // a tote or a backpack: a flap, a seam, straps
      cBase = mix(cBase, cBase * 0.45, cdLine(y - (cGs < 2.5 ? 0.12 : 0.05), 0.005, aa));
      if (cGs > 2.5 && back) cBase = mix(cBase, cBase * 0.5, cdLine(cdBox(vec2(P.x, y + 0.075), vec2(0.115, 0.075), 0.02), 0.004, aa));
      cBase *= 1. + 0.04 * fold; cAo = 0.85;
    }
  }
  if (cPt < 11.5 && urbanRetro < 0.5) {
    // black cloth is a dark grey in the open air; a soft dark where one part of the body meets the next
    cBase = max(cBase, vec3(0.027, 0.028, 0.031) * cCloth);
    cAo *= 1. - 0.34 * cCloth * smoothstep(0.075, 0., vCH.y - abs(vCP.y));
  }
  diffuseColor.rgb = cBase * cAo;
  vec3 kSpill = vec3(0.), kGlow = vec3(0.);
  float kNight = urbanNight;
  if (cPt < 12.5) {
    vec3 V = normalize(vViewPosition * mat3(viewMatrix));
    float nv = clamp(dot(cN, V), 0., 1.), edge = pow(1. - nv, 2.0);
    // after dark, on their own colours: the night's cool sky, the lamp's warm light from above on hair and shoulders, a
    // little of the shop fronts' light on what faces you
    vec3 L0 = mix(vec3(0.050, 0.055, 0.080), vec3(0.110, 0.120, 0.170), 0.5 + 0.5 * cN.y);
    float lamp = max(dot(cN, vCLamp), 0.);
    if (urbanRetro > 0.5) lamp = floor(lamp * 3. + 0.5) / 3.;
    vec3 body = cBase * cAo * (L0 + vec3(1., 0.72, 0.43) * (0.85 * lamp + 0.045) + vec3(0.100, 0.086, 0.074) * nv);
    body += vec3(1., 0.8, 0.56) * cGloss * 0.10 * pow(max(dot(cN, normalize(vCLamp + V)), 0.), 14.) * length(vCLamp);
    // the nearest sign: only an edge on the side that faces it, never more than about a third of the body's own light
    float face = clamp(dot(cN, vCSign) * 1.15 - 0.10, 0., 1.);
    // (the body stands in the way of its own far side: an arm or a leg past the middle gets little)
    float rim = 0.75 * face * (0.12 + 1.55 * edge) * (0.10 + 0.90 * smoothstep(-0.26, 0.10, vC6.w));
    if (urbanRetro > 0.5) rim = step(0.26, rim) * 0.42 + step(0.62, rim) * 0.36;
    else rim *= 0.86;   // (a rounder body turns more of itself to the sign: its share stays under a third)
    vec3 sign1 = vCRim * rim * (0.185 + 1.60 * dot(cBase, vec3(0.3, 0.59, 0.11)) + 0.03 * urbanRain) * (0.5 + 0.5 * cAo);
    // by day the sunlit pavement's light comes back up on what is turned from the sky (a face in the shade still reads)
    vec3 bounce = (cBase + 0.012 + 0.03 * cGloss * max(cN.y, 0.)) * cAo * vec3(0.330, 0.300, 0.250) * (0.70 - 0.55 * cN.y) * (1. - kNight) * (1. - 0.6 * urbanRain) * (urbanRetro > 0.5 ? 0.35 : 1.);
    // (and the open sky's edges what is turned away: a figure in the shade stands clear of the wall behind it)
    if (urbanRetro < 0.5) bounce = bounce * 1.25 + (cBase * 0.8 + 0.018) * cAo * vec3(0.300, 0.360, 0.450) * edge * (0.55 + 0.45 * cN.y) * (1. - kNight);
    kSpill = body * kNight + sign1 + bounce;
    kGlow = cGlow * (0.25 + 0.75 * kNight);
  }
`;
const SOFT = { value: 0 };
export interface CrowdUniforms { night:{value:number}; look:CityLook }
const shared = (sh:THREE.WebGLProgramParametersWithUniforms, u:CrowdUniforms) => {
  Object.assign(sh.uniforms, { urbanNight: u.night, urbanRetro: u.look.retro, urbanClock: u.look.clock, urbanMotion: u.look.motion, urbanRain: u.look.rain, urbanDusk: u.look.dusk, crowdSoft: SOFT,
    crowdPal: { value: Object.values(PALETTE).flat().map((h) => new THREE.Color(h)) }, crowdNeon: { value: SIGN_HEX.map((h) => new THREE.Color(h)) } });
};
/** the crowd's material: Lambert's light on the figure's own rounded normals, everything else drawn above */
export function crowdMaterial(u:CrowdUniforms) {
  const mat = new THREE.MeshLambertMaterial();
  mat.name = 'anaheim-crowd';
  // (the contact shadow's soft edge, on a multisampled target; every other fragment covers its whole pixel)
  mat.alphaToCoverage = true;
  mat.onBeforeCompile = (sh) => {
    shared(sh, u);
    sh.vertexShader = 'attribute vec4 kitInfo; uniform float urbanClock, urbanMotion, urbanNight, urbanRain;\n' + RIG + DRESS + sh.vertexShader
      .replace('#include <beginnormal_vertex>', 'crowdApply(); vec3 objectNormal = crowdNor;')
      .replace('#include <begin_vertex>', 'vec3 transformed = crowdPos; crowdDress();')
      // (the shadow's disc lies on the walk: a hair nearer in depth than the paving under it)
      .replace('#include <project_vertex>', '#include <project_vertex>\n if (cPart.x > 12.5) gl_Position.z -= 0.00012 * gl_Position.w;');
    mirrorUniforms(sh);
    sh.fragmentShader = MIRROR_PARS + 'uniform float urbanNight, urbanRetro, urbanMotion;\n' + sh.fragmentShader
      .replace('#include <normal_pars_fragment>', '#include <normal_pars_fragment>\n' + DRAW_PARS)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + DRAW)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(mat3(viewMatrix) * cN); vec3 nonPerturbedNormal = normal;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += kSpill + kGlow;')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.a = cAlpha; if (urbanMirrorPass > 0.5 && cPt > 12.5) discard;' + MIRROR_OUT);
  };
  mat.customProgramCacheKey = () => 'anaheim-crowd-3';
  return mat;
}
/** the figure in the sun's shadow map (the same pose; the contact shadow and the umbrella's shaft fold away) */
export function crowdDepth(u:CrowdUniforms) {
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  mat.onBeforeCompile = (sh) => {
    shared(sh, u);
    sh.vertexShader = 'attribute vec4 kitInfo; uniform float urbanClock, urbanMotion, urbanNight, urbanRain;\n' + RIG + sh.vertexShader
      .replace('#include <begin_vertex>', 'crowdApply(); vec3 transformed = cPart.x > 12.5 ? vec3(0.) : crowdPos;');
  };
  mat.customProgramCacheKey = () => 'anaheim-crowd-depth';
  return mat;
}
/** before each draw: whether its target is multisampled */
export const crowdTarget = (r:THREE.WebGLRenderer) => { SOFT.value = (r.getRenderTarget()?.samples ?? 0) > 0 ? 1 : 0; };
