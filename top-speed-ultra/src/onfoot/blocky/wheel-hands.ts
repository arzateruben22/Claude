// The real hands at the wheel. Luna's and Chad's are read from what tools/wheel-hands/bake.ts made (wheel-hand-data.ts): for each rim
// the hand closed round it, and one lighter hand that moves when it leaves the wheel (arms.ts blends its places on the way); the numbers
// are unpacked once per person and rim, a few milliseconds. Everybody else's (owner, 2026-12-23, "let's give everyone fixed hands") are
// cut from one of those two to their own build (cast-hands.ts). Everything arms.ts asks goes through here, whoever it is.
//
// The hand's own frame H (preview/hands-live.ts): millimetres, the origin at the wrist, x toward the thumb, y out of the back of the
// hand, z up the arm; here it is the RIGHT hand, and arms.ts mirrors it for the left.
import type { V3 } from './geo';
import { seatOf, type CastHandsId, type HandsId, type RealHandsId, type RingSpec } from './real-hands';
import { flatBone, laidFlat, castBone, castBones, castHeld, castHeldHand, castMovingHand, castRound } from './cast-hands';
import { WHEEL_HANDS } from './wheel-hand-data';

export type RimKind = 'shared' | 'scarlatta' | 'thin' | 'halo';
export type MoveKey = RimKind | 'relaxed' | 'open' | 'loose' | 'flat';
/** (and `relaxed-half`, `open-half`: half way there from the shared rim) */
/** as it is packed */
export interface Held {
  n: number; t: number; nn: number; nt: number;
  /** the hand's frame in the wheel's (right hand, wheel straight): the wrist (mm) and the axes; the arm's way out of the wrist (H) */
  o: V3; ax: [V3, V3, V3]; fd: V3;
  /** the knuckles; each finger's first bone, then the four fingers' second ones, then their last (where it starts, its way, its back, its length); the forearm's outline, ring by ring from the wrist up */
  kn: V3[]; bone: number[][]; arm: V3[][]; data: string;
}
export interface WheelHands { unit: number; held: Record<RimKind, Held | /** the same as on that one */ RimKind>; move: { n: number; t: number; nn: number; nt: number; keys: MoveKey[]; bone: number[][][]; data: string }; /** how far the skin is from the bone under each ring (real-hands.ts seatOf), 24 places from the finger's back toward the thumb (mm) */ round: Record<string, number[]> }

/** a hand's points: `look` per point the tone's multiplier (3), mm along the finger from the nearest fold, how deep the fold is, mm across; `part` 0 skin, 1..2 the nail from its cuticle to its free edge, 3 past it */
export interface HandPoints { n: number; pos: Float32Array; look: Float32Array; part: Float32Array; idx: Uint16Array; nrm?: Float32Array; /** how many of the points, and of the triangles' corners, are skin (the nails come after them) */ skin: number; skinIdx: number }

function reader(s: string) {
  const b = atob(s), n = b.length; let i = 0;
  const vi = () => { let u = 0, k = 1, c = 0; do { c = b.charCodeAt(i++); u += (c & 127) * k; k *= 128; } while (c > 127 && i < n); return u & 1 ? -(u + 1) / 2 : u / 2; };
  return (count: number, stride: number, scale: number, out: Float32Array | Uint16Array, from = 0) => { for (let c = 0; c < stride; c++) { let p = 0; for (let k = 0; k < count; k++) { p += vi(); out[from + k * stride + c] = p * scale; } } };
}
const heldCache = new Map<string, HandPoints>(), moveCache = new Map<string, HandPoints & { places: Record<string, Float32Array> }>();
/** a nail's points: where each is across it (-1..1), in the skin's place for mm across the finger */
const across = (r: ReturnType<typeof reader>, look: Float32Array, n: number, nn: number) => { const s = new Float32Array(nn); r(nn, 1, 0.02, s); for (let v = 0; v < nn; v++) look[(n + v) * 6 + 5] = s[v]; };
const LOOK = [1 / 200, 1 / 200, 1 / 200, 0.1, 0.01, 0.2];
const looks = (look: Float32Array, n: number) => { for (let v = 0; v < n; v++) for (let c = 0; c < 6; c++) look[v * 6 + c] *= LOOK[c]; };

/** Luna's and Chad's hands are finished ones; the rest are cut from them */
const finished = (id: HandsId): id is RealHandsId => id === 'luna' || id === 'chad';
export const heldOf = (id: HandsId, rim: RimKind): Held => { if (!finished(id)) return castHeld(id, rim); const h = WHEEL_HANDS[id].held[rim]; return typeof h === 'string' ? heldOf(id, h) : h; };
export function heldHand(id: HandsId, rim: RimKind): HandPoints {
  if (!finished(id)) return castHeldHand(id, rim);
  const key = id + rim, hit = heldCache.get(key); if (hit) return hit;
  const W = WHEEL_HANDS[id], h = heldOf(id, rim), N = h.n + h.nn, r = reader(h.data), idx = new Uint16Array((h.t + h.nt) * 3), pos = new Float32Array(N * 3), oct = new Float32Array(N * 2), nrm = new Float32Array(N * 3), look = new Float32Array(N * 6).fill(0), part = new Float32Array(N);
  r(h.t * 3, 1, 1, idx); r(h.nt * 3, 1, 1, idx, h.t * 3); for (let i = h.t * 3; i < idx.length; i++) idx[i] += h.n;
  r(N, 3, W.unit, pos); r(N, 2, 1 / 127, oct); r(N, 6, 1, look); looks(look, N); r(h.nn, 1, 0.02, part, h.n); across(r, look, h.n, h.nn);
  for (let v = 0; v < N; v++) { let x = oct[v * 2], y = oct[v * 2 + 1]; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) { const t = x; x = (1 - Math.abs(y)) * (t < 0 ? -1 : 1); y = (1 - Math.abs(t)) * (y < 0 ? -1 : 1); } const l = Math.hypot(x, y, z) || 1; nrm[v * 3] = x / l; nrm[v * 3 + 1] = y / l; nrm[v * 3 + 2] = z / l; }
  const out = { n: N, pos, nrm, look, part, idx, skin: h.n, skinIdx: h.t * 3 }; heldCache.set(key, out); return out;
}
/** the hand that moves: the same points in every place it can be */
export function movingHand(id: HandsId): HandPoints & { places: Record<string, Float32Array> } {
  if (!finished(id)) return castMovingHand(id);
  const hit = moveCache.get(id); if (hit) return hit;
  const W = WHEEL_HANDS[id], h = W.move, N = h.n + h.nn, r = reader(h.data), idx = new Uint16Array((h.t + h.nt) * 3), part = new Float32Array(N), places: Record<string, Float32Array> = {}; let look = new Float32Array(N * 6);
  r(h.t * 3, 1, 1, idx); r(h.nt * 3, 1, 1, idx, h.t * 3); for (let i = h.t * 3; i < idx.length; i++) idx[i] += h.n; r(h.nn, 1, 0.02, part, h.n); const side = new Float32Array(h.nn); r(h.nn, 1, 0.02, side);
  h.keys.forEach((k) => { const pos = new Float32Array(N * 3); r(N, 3, W.unit, pos); places[k] = pos; if (k === 'shared' || k === 'relaxed') { look = new Float32Array(N * 6); r(N, 6, 1, look); } });
  looks(look, N); for (let v = h.n; v < N; v++) look[v * 6 + 5] = side[v - h.n];
  // (the push's flat palm is no skin of its own: the open hand's, over the flat one's bones, made when it is first asked for)
  let flat: Float32Array | null = null; Object.defineProperty(places, 'flat', { enumerable: true, get: () => flat ??= laidFlat(id, places.open, N, h.n) });
  const out = { n: N, pos: places.relaxed, look, part, idx, skin: h.n, skinIdx: h.t * 3, places }; moveCache.set(id, out); return out;
}
/** where a finger's first bone (`joint` 1: its second, 2: its last) is with the hand closed on that rim, or in one of its other places */
export const boneOf = (id: HandsId, key: MoveKey, finger: number, joint = 0): { o: V3; d: V3; n: V3; l: number } => {
  const i = finger + [0, 5, 9][joint], b = finished(id) ? key === 'flat' ? flatBone(id, own(id, 'open')[i], finger, joint) : own(id, key)[i] : castBone(castBones(id, key), finger, joint);
  return { o: [b[0], b[1], b[2]], d: [b[3], b[4], b[5]], n: [b[6], b[7], b[8]], l: b[9] };
};
const own = (id: RealHandsId, key: MoveKey): number[][] => { const W = WHEEL_HANDS[id]; return key === 'shared' || key === 'scarlatta' || key === 'thin' || key === 'halo' ? heldOf(id, key).bone : W.move.bone[W.move.keys.indexOf(key)]; };
export const roundOf = (id: HandsId, r: RingSpec) => finished(id) ? WHEEL_HANDS[id].round[seatOf(r)] : castRound(id as CastHandsId, r.finger, r.joint);
