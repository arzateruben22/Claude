// The realistic hands on foot (owner, 2026-12-23: "give her more realistic hands like we had in the first versions, and apply that to
// Chad as well too"; the same evening, "let's give everyone fixed hands excerpt chad will have a diamond watch etc"). Every character a
// player can be has them. There is one sculpted hand (tools/figure-hands, the first versions' own field) at three weights, cut to each
// person as their figure is built by real-hands.ts, which the hands at the wheel read too: the build, the skin, the palm, the nails,
// which ring is on which finger. So a person more costs a few numbers, no mesh and no picture. It is part of the figure's one mesh, so
// no draw call is added.
//   figureHand   puts a hand, its nails and its rings on the end of an arm
//   HandRig      fifteen finger bones a hand under the shared skeleton's own, and how they lie: at rest, on a hip, on a lap, round a
//                glass, a phone, a cue. The shared animations still turn `fingL` and `fingR`; the fingers close by what those say
//   handed       the skin's creases, its warmth and its relief (decals/hand.webp), and the stones' and the gold's light, on the
//                figure's own material
// Guests, staff, the crowd and televised players keep their blocky hands (the owner's rule for them), and nothing here runs for them.
import * as THREE from 'three';
import { B } from '../people/body';
import type { MeshBuild, V3 } from './geo';
import { HANDS, toneOf, type HandsId, type RingSpec } from './real-hands';
import type { HandPoseName } from './grip';
import { CLOSED } from './hand-closed';
import { BONES_MM, HAND } from './hand-data';
import handUrl from './decals/hand.webp';

type RGB = [number, number, number];
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a: number, b: number, f: number) => a + (b - a) * f;
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const rgb = (h: number): RGB => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, mul = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k], mix = (a: RGB, b: RGB, f: number): RGB => [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a: V3, b: V3): V3 => add(a, b, -1), dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** where a point's paint says it is on a hand, in a glove, a cut stone, polished metal (both materials' paint is far below these) */
export const PAINT = { hand: 384, glove: 448, stone: 512, metal: 576 } as const;

// ------------------------------------------------------------------------------------------------ the sculpted hand, unpacked once
interface Level { n: number; pos: Float32Array; nrm: Float32Array; kind: Uint8Array; uv: Float32Array; bi: Uint8Array; bw: Float32Array; idx: Uint16Array }
const levels: (Level | null)[] = [];
function level(l: number): Level {
  if (levels[l]) return levels[l]!;
  const s = atob(HAND[l]), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); const d = new DataView(b.buffer), n = d.getUint32(0, true), m = d.getUint32(4, true);
  const L: Level = { n, pos: new Float32Array(n * 3), nrm: new Float32Array(n * 3), kind: new Uint8Array(n), uv: new Float32Array(n * 2), bi: new Uint8Array(n * 4), bw: new Float32Array(n * 4), idx: new Uint16Array(m) }; let w = 8;
  for (let v = 0; v < n; v++) { for (let k = 0; k < 3; k++, w += 2) L.pos[v * 3 + k] = d.getInt16(w, true) / 150; for (let k = 0; k < 3; k++) L.nrm[v * 3 + k] = d.getInt8(w++) / 127; L.kind[v] = d.getUint8(w++); for (let k = 0; k < 2; k++, w += 2) L.uv[v * 2 + k] = d.getUint16(w, true) / 65535; for (let k = 0; k < 4; k++) L.bi[v * 4 + k] = d.getUint8(w++); for (let k = 0; k < 4; k++) L.bw[v * 4 + k] = d.getUint8(w++) / 255; }
  for (let i = 0; i < m; i++, w += 2) L.idx[i] = d.getUint16(w, true); return (levels[l] = L);
}

// ------------------------------------------------------------------------------------------------ each one's own build
/** a hand's own bones: 0 the hand, then three a digit (index, middle, ring, little, thumb), in millimetres of the sculpted frame */
interface OwnBone { from: V3; at: V3; d: V3; u: V3; l: V3; L: number; w: number; dors: number; palm: number; sl: number; sw: number; sd: number; /** its place in its digit; the hand itself -1 */ k: number; L0: number }
interface Build { bones: OwnBone[]; size: number; free: number; nail: number; fold: number; /** how much slimmer over the fingers' joints than the sculpted hand */ slim: number }
/** a stylised body carries a hand a little bigger than a real one's: how much, and how much broader again */
const SIZE: Partial<Record<HandsId, [number, number]>> = { luna: [0.97, 0.98], chad: [1.12, 1.13] };
/** everybody else's body is blocks, with arms to match: the same for all of them, so what differs from one to the next is their own build */
const BLOCKS: [number, number] = [1.36, 1.14];
/** on foot, among block arms, a slim hand and an athletic one of a length look alike: his is slimmer still, hers longer in the finger and broader
 *  (their breadth, their fingers' thickness, their fingers' length) */
const APART: Partial<Record<HandsId, [number, number, number]>> = { 'danny-tran': [0.96, 0.94, 0.98], 'kate-morgan': [1.03, 1.02, 1.03] };
/** whose finished hand somebody's is cut from: Chad's (a short nail), Luna's (a longer one) */
const like = (id: HandsId) => HANDS[id].from ?? (id as 'luna' | 'chad');
const builds = new Map<string, Build>();
export function buildOf(id: HandsId, grow = 1): Build {
  const had = builds.get(id + grow); if (had) return had;
  const own = HANDS[id].shape, ap = APART[id], h = ap ? { ...own, breadth: own.breadth * ap[0], finger: own.finger * ap[1], reach: (own.reach ?? 1) * ap[2] } : own, [size, broad] = SIZE[id] ?? BLOCKS, reach = HANDS[id].from ? h.reach ?? 1 : 1, X: V3 = [1, 0, 0], Y: V3 = [0, 1, 0], Z: V3 = [0, 0, 1], bones: OwnBone[] = [{ from: [0, 0, 0], at: [0, 0, 0], d: Y, u: Z, l: X, L: 80, w: 40, dors: 12, palm: 14, sl: h.length, sw: h.breadth * broad, sd: h.depth * broad, k: -1, L0: 80 }];
  BONES_MM.forEach((S, f) => {
    const p0 = S[0][0] as V3; let at: V3 = [p0[0] * bones[0].sw, p0[1] * bones[0].sl, p0[2] * bones[0].sd];
    S.forEach((b, k) => { const t = Math.pow(h.taper, k), [L, w, dors, palm] = b[4], sl = h.length * (f < 4 ? reach : k ? Math.sqrt(reach) : 1); const o: OwnBone = { from: b[0] as V3, at, d: b[1] as V3, u: b[2] as V3, l: b[3] as V3, L: L * sl, w: w * h.breadth * broad * h.finger * t, dors: dors * h.depth * broad * h.finger * t, palm: palm * h.depth * broad * h.finger * t, sl, sw: h.breadth * broad * h.finger * t, sd: h.depth * broad * h.finger * t, k, L0: L }; bones.push(o); at = add(at, o.d, o.L); });
  });
  const b: Build = { bones, size: (size * grow) / 1000, free: h.nail.free, nail: h.nail.width, fold: h.fold, slim: like(id) === 'luna' ? 0.1 : 0.05 }; builds.set(id + grow, b); return b;
}
/** a point of the sculpted hand on this one's: each of its bones takes it, by its share */
const _p: V3 = [0, 0, 0];
function warp(b: Build, L: Level, v: number): V3 {
  _p[0] = _p[1] = _p[2] = 0; const x = L.pos[v * 3], y = L.pos[v * 3 + 1], z = L.pos[v * 3 + 2];
  for (let k = 0; k < 4; k++) { const w = L.bw[v * 4 + k]; if (!w) continue; const o = b.bones[L.bi[v * 4 + k]], qx = x - o.from[0], qy = y - o.from[1], qz = z - o.from[2], y0 = qx * o.d[0] + qy * o.d[1] + qz * o.d[2], m = o.k < 0 ? 1 : 1 - b.slim * ((o.k > 0 ? Math.exp(-((y0 / 8) ** 2)) : 0) + (o.k < 2 ? Math.exp(-(((y0 - o.L0) / 8) ** 2)) : 0)), a = (qx * o.d[0] + qy * o.d[1] + qz * o.d[2]) * o.sl, c = (qx * o.l[0] + qy * o.l[1] + qz * o.l[2]) * o.sw * m, e = (qx * o.u[0] + qy * o.u[1] + qz * o.u[2]) * o.sd * m; for (let j = 0; j < 3; j++) _p[j] += w * (o.at[j] + o.d[j] * a + o.l[j] * c + o.u[j] * e); }
  return [_p[0], _p[1], _p[2]];
}

/** how far up the arm from the wrist's joint a hand's own skin begins (m): what is above it runs on a little way under it */
export const handFrom = (id: HandsId, grow = 1) => 22.5 * buildOf(id, grow).bones[0].sl * buildOf(id, grow).size;

/** where an arm is: t down it from the shoulder's joint, o out from its line (the hand's back), z forward (the thumb's side) */
export interface HandArm { P(t: number, o: number, z: number): V3; N: V3; W: V3; sd: number }
export interface HandOn {
  id: HandsId; /** bigger by this much again (his block outfits' wide sleeves) */ grow?: number; lod: 0 | 1 | 2; /** a rounder hand across a room, where the figure's weight leaves room for it */ round?: boolean; /** the lighter hands, where an outfit leaves the figure less room */ slim?: boolean; /** how far down the arm the wrist's joint is (m) */ wr: number;
  /** the bones: the hand, and the first of this hand's fifteen */
  hand: number; first: number; /** the forearm's: the skin above the wrist's crease stays with it */ fore: number;
  skin: number; nail: number; glove?: number | null; /** the outfit's own work on its gloves */ trim?: 'race' | 'santa'; /** no strap: a watch is there */ bare?: boolean;
  /** the arm's own section where it meets the hand: half across the back's way, half across the thumb's, and its middle there (m) */
  wrist: (t: number) => { a: number; b: number; o?: number; z?: number; p?: number };
  /** the arm's own share of its colour at the wrist, and how much light goes through it */
  tone?: number; soft?: number; rough?: number;
}
/** a sliver left between two fingers past their middle joints, which a longer or slimmer finger draws out into a thread */
const strand = (L: Level, i: number) => { let y = 1e3, one = -1, two = false; for (let k = 0; k < 3; k++) { const v = L.idx[i + k], d = Math.floor((L.bi[v * 4] - 1) / 3); y = Math.min(y, L.pos[v * 3 + 1]); if (one >= 0 && d !== one) two = true; one = d; } return two && y > 122; };
export function figureHand(M: MeshBuild, A: HandArm, o: HandOn) {
  const b = buildOf(o.id, o.grow), which = o.lod === 1 && o.round ? 3 : o.slim && o.lod < 2 ? 4 + o.lod : o.lod, S = b.size, gl = o.glove ?? null, D = unit(sub(A.P(1, 0, 0), A.P(0, 0, 0))), base = M.verts;
  const place = (p: V3): V3 => A.P(o.wr + p[1] * S, p[2] * S, p[0] * S), turn = (n: V3): V3 => unit([0, 1, 2].map((k) => A.W[k] * n[0] + D[k] * n[1] + A.N[k] * n[2]) as V3), mirrored = dot(cross(A.W, D), A.N) < 0;
  const flared = !!HANDS[o.id].from /* (the arm widens above the wrist, and its light with it) */, skin = rgb(gl ?? o.skin), lum = skin[0] * 0.21 + skin[1] * 0.72 + skin[2] * 0.07, own = HANDS[o.id].shape.nail, set = flared ? { ...own, bed: own.bed + 0.24 * smooth(0.16, 0.03, lum) } : own /* (a darker hand's nail bed is deeper too) */, nail = rgb(o.nail), palm = HANDS[o.id].from && gl === null ? rgb(HANDS[o.id].palm ?? toneOf(o.skin).palm) : null;
  // the hand, and near, their own nails set in it (none under a glove)
  for (const L of which === 0 || which === 4 ? (gl === null ? [level(which), level((which ? 8 : 6) + (like(o.id) === 'chad' ? 1 : 0))] : [level(which)]) : [level(which)]) { const at = new Int32Array(L.n).fill(-1), near = L.n < 500 && L.kind[0] === 1;
  for (let v = 0; v < L.n; v++) {
    const k = L.kind[v]; if (k && (gl !== null || o.lod === 2)) continue;
    let p = warp(b, L, v), n: V3 = [L.nrm[v * 3], L.nrm[v * 3 + 1], L.nrm[v * 3 + 2]], c = mul(skin, lerp(o.tone ?? 1, 1, smooth(-10, 14, p[1]))), rough = (o.rough ?? 0.54) + (flared ? 0.07 * smooth(0.16, 0.03, lum) : 0);
    // (a palm is paler and warmer than the back of its hand, the more so the darker the skin: by the way each point faces from its own bones, and round
    // the end of each finger to its nail)
    if (palm && !k) { let up = 0; for (let i = 0; i < 4; i++) if (L.bw[v * 4 + i]) { const f = L.bi[v * 4 + i], B = b.bones[f]; up += L.bw[v * 4 + i] * (dot(n, B.u) - (f && f % 3 === 0 ? 0.55 * Math.max(0, dot(n, B.d)) : 0)); } c = mix(c, palm, smooth(-0.05, 0.7, -up) * smooth(-8, 14, p[1])); }
    if (near && k < 3) { if (k === 2) c = mul(c, 0.8); /* (the skin's fold round the nail, darkest where they meet) */ } else if (near) { const e = (k - 10) / 100; c = mix(mix(nail, skin, set.bed), [0.93, 0.85, 0.79], smooth(0.95, 1.03, e) * Math.max(set.tip, 0.35)); if (e < 0.14) c = mix(c, [1, 0.9, 0.84], 0.14); rough = b.free > 1 ? 0.24 : 0.36; }
    else if (k) { // the nail from afar: to its own width, its free edge as long as hers
      const f = b.bones[L.bi[v * 4]], e = (k - 10) / 100, out = smooth(0.8, 1.12, e), q = sub(p, f.at), aside = dot(q, f.l); p = add(add(add(p, f.l, aside * (b.free > 1 ? lerp(1.04, 0.86, out) - 1 : 0.05 * (1 - out))), f.d, b.free * (L.bi[v * 4] === 15 && b.free > 1 ? 0.8 : 1.25) * out - 0.55 * (1 - smooth(0, 0.3, e))), f.u, 0.28 * (1 - smooth(0.9, 1.1, e)));
      c = mix(mix(nail, skin, set.bed), [0.93, 0.85, 0.79], e > 0.97 ? set.tip : 0); if (e < 0.02) c = mul(c, 0.86); else if (e < 0.12) c = mix(c, [1, 0.9, 0.84], 0.2); rough = b.free > 1 ? 0.24 : 0.36;
    } else {
      // up the arm the hand turns into the wrist it is on: the same outline, facing the same way
      const y = p[1] * S, j = smooth(16, -13, p[1]); if (j > 0) { const s = o.wrist(o.wr + y), zc = (s.o ?? 0), xc = (s.z ?? 0), x = p[0] * S, z = p[2] * S, l = Math.hypot(x, z) || 1, cx = x / l, cz = z / l, e = s.p ?? 2.2, r = Math.pow(Math.pow(Math.abs(cx) / s.b, e) + Math.pow(Math.abs(cz) / s.a, e), -1 / e); p = [lerp(x, xc + cx * r, j) / S, p[1], lerp(z, zc + cz * r, j) / S]; const flare = flared ? (() => { const g = o.wrist(o.wr + y - 0.004); return (Math.hypot(cx * g.b, cz * g.a) - Math.hypot(cx * s.b, cz * s.a)) / 0.004; })() : 0, nn = unit([Math.sign(cx) * Math.pow(Math.abs(cx) / s.b, e - 1) / s.b, flare / Math.hypot(cx * s.b, cz * s.a), Math.sign(cz) * Math.pow(Math.abs(cz) / s.a, e - 1) / s.a]); n = unit([lerp(n[0], nn[0], j), lerp(n[1], nn[1], j), lerp(n[2], nn[2], j)]); }
      if (gl !== null) { p = add(p, n, 1.1 / 1000 / S); rough = 0.42; }
    }
    at[v] = M.verts; const q = place(p), m = turn(n); M.pos.push(q[0], q[1], q[2]); M.nrm.push(m[0], m[1], m[2]); M.col.push(c[0], c[1], c[2]);
    const far = o.lod === 2 || k > (near ? 2 : 0); M.uv.push((gl !== null ? PAINT.glove : PAINT.hand + (flared ? 1 : 0)) + (far ? 0.985 : L.uv[v * 2]), far ? 0.985 : L.uv[v * 2 + 1]); M.lod.push(rough, gl !== null ? 0 : o.soft ?? 0);
    const J: [number, number][] = []; for (let i = 0; i < 4; i++) if (L.bw[v * 4 + i]) J.push([L.bi[v * 4 + i] === 0 ? o.hand : o.first + L.bi[v * 4 + i] - 1, L.bw[v * 4 + i]]); const up = k ? 0 : smooth(11, -13, p[1]); if (up > 0.01) { for (const e of J) e[1] *= 1 - up; J.push([o.fore, up]); J.sort((e, g) => g[1] - e[1]); if (J.length > 4) J.length = 4; } M.bone.push(J[0][0]); M.joints.push([at[v], J]);
  }
  for (let i = 0; i < L.idx.length; i += 3) { const x = at[L.idx[i]], y = at[L.idx[i + 1]], z = at[L.idx[i + 2]]; if (x < 0 || y < 0 || z < 0 || (flared && strand(L, i))) continue; if (mirrored) M.idx.push(x, z, y); else M.idx.push(x, y, z); } }
  if (gl !== null) gloveTrim(M, b, o, place, turn, mirrored);
  if (gl === null && o.lod < 2) for (const r of HANDS[o.id].rings) if ((r.hand === 'L') === (A.sd > 0) && !(r.joint && o.lod)) /* (the slim ones high on a finger: under a pixel across a room) */ ring(M, b, r, o, place, turn, mirrored);
  return base;
}

// ------------------------------------------------------------------------------------------------ the gloves' own work
/** the race glove: a strap of silver over a dark band at the wrist, a steel cap on each knuckle; the Santa Ana's: a turned leather wrist, brass-pinned, a row of small brass studs */
function gloveTrim(M: MeshBuild, b: Build, o: HandOn, place: (p: V3) => V3, turn: (n: V3) => V3, mirrored: boolean) {
  const race = o.trim !== 'santa', near = o.lod === 0, m = [30, 14, 6][o.lod], TAU = Math.PI * 2, S = b.size;
  const put = (p: V3, n: V3, c: RGB, kind: number, rough: number, bone: number) => { const q = place(p), k = turn(n); M.pos.push(...q); M.nrm.push(...k); M.col.push(c[0], c[1], c[2]); M.uv.push(kind + 0.985, kind === PAINT.metal ? 0.5 : 0.985); M.lod.push(rough, 0); M.bone.push(bone); return M.verts - 1; }, tri = (x: number, y: number, z: number) => { if (mirrored) M.idx.push(x, z, y); else M.idx.push(x, y, z); };
  // (a band round the wrist, lying on the arm's own section there)
  const band = (rows: [number, number][], c: RGB, kind: number, rough: number) => { const id = rows.map(([y, h], i) => Array.from({ length: m + 1 }, (_, j) => { const s = o.wrist(o.wr + y * S), q = (j / m) * TAU, e = 2 / (s.p ?? 2.2), cx = Math.cos(q), cz = Math.sin(q), x = Math.sign(cx) * Math.abs(cx) ** e * (s.b / S + h), z = Math.sign(cz) * Math.abs(cz) ** e * (s.a / S + h), t = i === 0 ? -0.8 : i === rows.length - 1 ? 0.8 : 0; return put([x, y, z], unit([cx / s.b, t / s.a, cz / s.a]), c, kind, rough, o.fore); })); for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < m; j++) { tri(id[i][j], id[i + 1][j], id[i + 1][j + 1]); tri(id[i][j], id[i + 1][j + 1], id[i][j + 1]); } };
  /** a low dome on the back of the hand: across it, along it, how high */
  const dome = (c: V3, d: V3, u: V3, w: number, l: number, h: number, col: RGB, kind: number, bone: number) => { const s = cross(d, u), rows = near ? 4 : 2, seg = near ? 14 : 8, id: number[][] = []; for (let i = 0; i <= rows; i++) { const a = (i / rows) * Math.PI * 0.5; id.push(Array.from({ length: seg + 1 }, (_, j) => { const q = (j / seg) * TAU, x = Math.sin(a) * Math.cos(q), y = Math.sin(a) * Math.sin(q), z = Math.cos(a); return put(add(add(add(c, s, x * w), d, y * l), u, z * h), unit(add(add(add([0, 0, 0], s, x / w), d, y / l), u, z / h)), col, kind, 0.3, bone); })); } for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) for (const T of [[id[i][j], id[i + 1][j], id[i + 1][j + 1]], [id[i][j], id[i + 1][j + 1], id[i][j + 1]]]) { const [A, B2, C] = T.map((v) => [M.pos[v * 3], M.pos[v * 3 + 1], M.pos[v * 3 + 2]] as V3), n = cross(sub(B2, A), sub(C, A)), g: V3 = [M.nrm[T[0] * 3], M.nrm[T[0] * 3 + 1], M.nrm[T[0] * 3 + 2]]; if (dot(n, g) > 0) M.idx.push(T[0], T[1], T[2]); else M.idx.push(T[0], T[2], T[1]); } };
  if (o.lod === 2) { if (o.id !== 'luna') band([[-27, 1], [-18, 2.6], [-9, 1]], rgb(race ? 0x80868f : 0x6b4228), PAINT.glove, 0.5); }
  else if (o.bare) { /* (his watch is over it) */ } else if (race) { band([[-26, 0.4], [-25, 2.6], [-9, 2.6], [-8, 0.6]], rgb(0x2c2e38), PAINT.glove, 0.55); band([[-20.5, 2.4], [-20, 3.8], [-14, 3.8], [-13.5, 2.4]], rgb(0xb9c0ca), PAINT.metal, 0.35); }
  else { band([[-27, 0.4], [-26, 3], [-10, 3.2], [-9, 0.8]], rgb(0x6b4228), PAINT.glove, 0.5); }
  if (o.lod === 2) return;
  const T = level(0), high = (s: OwnBone, a0: number) => { let h = 0; for (let v = 0; v < T.n; v++) { if (T.kind[v]) continue; const q = sub(warp(b, T, v), s.at); if (Math.abs(dot(q, s.d) - a0) < 3 && Math.abs(dot(q, s.l)) < 3) h = Math.max(h, dot(q, s.u)); } return h; };
  for (let f = 0; f < 4; f++) { const s = b.bones[1 + f * 3], w = race ? 5.2 : 2.3; dome(add(add(s.at, s.u, high(s, race ? -1 : -9) + (race ? 0.2 : 0.7)), s.d, race ? -1 : -9), s.d, s.u, f === 3 ? w * 0.88 : w, race ? 7 : 2.3, race ? 2.4 : 1.6, rgb(race ? 0x5d646f : 0xb98a3e), PAINT.metal, o.hand); }
}

// ------------------------------------------------------------------------------------------------ the rings
/** how far out of the bone's line the skin is at a turn round it (0 its back, a quarter the thumb's side), `a` along it: measured on the sculpted hand itself */
function skinAt(b: Build, bone: number, a: number, half: number): (q: number) => number {
  const L = level(0), N = 40, r = new Float32Array(N), o = b.bones[bone];
  for (let v = 0; v < L.n; v++) { if (L.kind[v] || L.bi[v * 4] !== bone || L.bw[v * 4] < 0.6) continue; const q = sub(warp(b, L, v), o.at), s = dot(q, o.d); if (Math.abs(s - a) > half + 2.4) continue; const x = dot(q, o.l), z = dot(q, o.u), i = Math.round((Math.atan2(x, z) / (2 * Math.PI)) * N + N) % N; for (const j of [i - 1, i, i + 1]) r[(j + N) % N] = Math.max(r[(j + N) % N], Math.hypot(x, z)); }
  for (let i = 0; i < N; i++) if (!r[i]) { let k = 1; while (k < N && !r[(i + k) % N]) k++; let j = 1; while (j < N && !r[(i - j + N) % N]) j++; r[i] = lerp(r[(i - j + N) % N], r[(i + k) % N], j / (j + k)); }
  // (a ring is stiff: an even round over the finger, nowhere inside it)
  const f = Array.from({ length: 3 }, (_, k) => { let c = 0, s = 0; for (let i = 0; i < N; i++) { const q = (i / N) * 2 * Math.PI * k; c += r[i] * Math.cos(q); s += r[i] * Math.sin(q); } return [c / N * (k ? 2 : 1), s / N * (k ? 2 : 1)]; }), even = (q: number) => f.reduce((t, [c, s], k) => t + c * Math.cos(k * q) + s * Math.sin(k * q), 0); let over = -9; for (let i = 0; i < N; i++) over = Math.max(over, r[i] - even((i / N) * 2 * Math.PI)); const lift = Math.min(0.45, over * 0.55);
  return (q) => even(q) + lift;
}
const seats = new Map<string, (q: number) => number>();
/** a stone's facets in turn, bright and deep side by side (the light on them moves in `handed`) */
const FIRE: RGB[] = [[0.96, 0.98, 1], [0.34, 0.42, 0.56], [0.72, 0.8, 0.92], [0.16, 0.21, 0.32], [0.9, 0.93, 1], [0.48, 0.57, 0.72], [0.86, 0.76, 0.62], [0.24, 0.31, 0.45]];
function ring(M: MeshBuild, b: Build, r: RingSpec, o: HandOn, place: (p: V3) => V3, turn: (n: V3) => V3, mirrored: boolean) {
  const bi = 1 + r.finger * 3 + (r.finger === 4 || r.joint ? 1 : 0) /* (the thumb's own first bone lies in the palm) */, f = b.bones[bi], bone = o.first + bi - 1, near = o.lod === 0, key = `${o.id}|${bi}|${r.at}`; if (!seats.has(key)) seats.set(key, skinAt(b, bi, f.L * r.at, r.wide / 2)); const seat = seats.get(key)!, metal = rgb(r.metal), a0 = f.L * r.at, TAU = Math.PI * 2;
  const on = (q: number, a: number, h: number): V3 => { const R = seat(q) + h, x = Math.sin(q) * R, z = Math.cos(q) * R; return add(add(add(f.at, f.d, a0 + a), f.l, x), f.u, z); };
  const vert = (p: V3, n: V3, c: RGB, kind: number, v: number, rough: number) => { const q = place(p), m = turn(n); M.pos.push(...q); M.nrm.push(...m); M.col.push(c[0], c[1], c[2]); M.uv.push(kind + 0.5, v); M.lod.push(rough, 0); M.bone.push(bone); return M.verts - 1; };
  const tri = (x: number, y: number, z: number) => { if (mirrored) M.idx.push(x, z, y); else M.idx.push(x, y, z); };
  /** a surface of metal over a grid, its normals its own, facing away from `mid` */
  const sheet = (P: V3[][], mid: (p: V3) => V3, c: (i: number, j: number) => RGB, wrapI = false, wrapJ = false) => {
    const ni = P.length, nj = P[0].length, id = P.map((row, i) => row.map((p, j) => { const i0 = wrapI && i === 0 ? ni - 2 : Math.max(0, i - 1), i1 = wrapI && i === ni - 1 ? 1 : Math.min(ni - 1, i + 1), j0 = wrapJ && j === 0 ? nj - 2 : Math.max(0, j - 1), j1 = wrapJ && j === nj - 1 ? 1 : Math.min(nj - 1, j + 1); let n = unit(cross(sub(P[i1][j], P[i0][j]), sub(P[i][j1], P[i][j0]))); if (dot(n, sub(p, mid(p))) < 0) n = [-n[0], -n[1], -n[2]]; return vert(p, n, c(i, j), PAINT.metal, 0.5, 0.22); }));
    for (let i = 0; i < ni - 1; i++) for (let j = 0; j < nj - 1; j++) { const p0 = P[i][j], nn = cross(sub(P[i + 1][j + 1], p0), sub(P[i][j + 1], P[i + 1][j])), out = dot(nn, sub(p0, mid(p0))) > 0, q = [id[i][j], id[i + 1][j], id[i + 1][j + 1], id[i][j + 1]]; if (out) { tri(q[0], q[1], q[2]); tri(q[0], q[2], q[3]); } else { tri(q[0], q[2], q[1]); tri(q[0], q[3], q[2]); } }
  };
  const facet = (P: V3[], deep: V3, c: RGB, s: number) => { let n = unit(cross(sub(P[1], P[0]), sub(P[P.length - 1], P[0]))); const out = dot(n, sub(P[0], deep)) > 0; if (!out) n = [-n[0], -n[1], -n[2]]; const v = P.map((p) => vert(p, n, c, PAINT.stone, s, 0.08)); for (let k = 1; k < v.length - 1; k++) if (out) tri(v[0], v[k], v[k + 1]); else tri(v[0], v[k + 1], v[k]); };
  let seed = r.finger * 7 + (r.hand === 'L' ? 3 : 0);
  /** a round brilliant standing on `c`, out along `up`: a girdle, a crown in two rows and its table, held by claws of metal */
  const stone = (c: V3, up: V3, along: V3, R: number, claws: number, high = 0.62) => {
    if (!near && R < 1.2) return;
    const n = near ? (R > 1.6 ? 10 : 5) : 4, side = cross(up, along), s = seed++, circle = (k: number, h: number, t: number) => Array.from({ length: n }, (_, i): V3 => { const q = ((i + t) / n) * TAU; return add(add(add(c, along, Math.cos(q) * k * R), side, Math.sin(q) * k * R), up, h * R); }), deep = add(c, up, -R * 3);
    const g0 = circle(0.82, -0.32, 0), g = circle(1, 0, 0), m = circle(0.8, high * 0.62, 0.5), t = circle(0.52, high, 0), fire = (i: number) => FIRE[(i * 3 + s * 5) % FIRE.length], ph = (i: number) => ((s * 7 + i) * 0.61803) % 1;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (near && R > 1.6) { facet([g[i], g[j], m[i]], deep, fire(i), ph(i)); facet([g[j], m[j], m[i]], deep, fire(i * 2 + 1), ph(i + 9)); facet([m[i], m[j], t[j]], deep, fire(i + 3), ph(i + 17)); facet([m[i], t[j], t[i]], deep, fire(i * 2 + 4), ph(i + 29)); } else facet([g[i], g[j], t[j], t[i]], deep, fire(i), ph(i)); if (near && R > 1.6) facet([g0[i], g0[j], g[j], g[i]], add(c, up, 0), mul(fire(i + 2), 0.5), ph(i + 3)); }
    facet(t, deep, [0.8, 0.87, 1], ph(41));
    // (its setting: a cup under it, and the claws over its edge)
    if (claws && near) { const k = 8; sheet(Array.from({ length: k + 1 }, (_, i) => { const q = (i / k) * TAU, w = add(add([0, 0, 0], along, Math.cos(q)), side, Math.sin(q)); return [[0.5, -0.95], [0.72, -0.5], [0.96, -0.16], [0.9, -0.06]].map(([a, h]) => add(add(c, w, a * R), up, h * R)); }), (p) => add(c, up, dot(sub(p, c), up)), () => mul(metal, 0.92), true);
      if (near) for (let i = 0; i < claws; i++) { const q = ((i + 0.5) / claws) * TAU, w = add(add([0, 0, 0], along, Math.cos(q)), side, Math.sin(q)), tt = cross(up, w), e = Math.max(0.22, R * 0.12); sheet([-1, 0, 1].map((x) => [[1.0, -0.3], [1.1, 0.05], [0.98, 0.24], [0.86, 0.26]].map(([a, h]) => add(add(add(c, w, a * R + (x ? 0 : e * 0.5)), tt, x * e), up, h * R + (x ? 0 : e * 0.3)))), () => c, () => metal); } }
  };
  // ---- the band: a real hoop, inside and out, a little domed; each design cuts its top its own way
  // (across a room only the half of it that shows, over the back of the finger)
  const n = near ? (r.stone ? 18 : 20) : 4, w = r.wide / 2, T = r.thick, prof = (q: number): [number, number][] => {
    const top = Math.max(0, Math.cos(q)), slim = r.kind === 'solitaire' || r.kind === 'halo' || r.kind === 'trio' ? 1 - 0.22 * top ** 3 : 1, W = w * slim;
    if (r.kind === 'knife') return near ? [[-W, -0.25], [-W, T * 0.35], [-W * 0.72, T * 0.58], [0, T * 1.12], [W * 0.72, T * 0.58], [W, T * 0.35], [W, -0.25]] : [[-W, -0.1], [0, T * 1.1], [W, -0.1]];
    return near ? [[-W, -0.25], [-W, T * 0.55], [-W * 0.74, T * 0.88], [0, T], [W * 0.74, T * 0.88], [W, T * 0.55], [W, -0.25]] : [[-W, -0.1], [0, T * 1.1], [W, -0.1]];
  };
  if (r.kind === 'twist' && near) { // two cords of gold laid round each other
    const m = 5, N = 36, turns = 5, cr = r.wide * 0.27; for (const ph of [0, Math.PI]) { const path = Array.from({ length: N + 1 }, (_, i) => { const q = (i / N) * TAU, e = q * turns + ph; return { q, a: Math.cos(e) * cr * 0.95, h: cr * 0.8 + Math.sin(e) * cr * 0.55 }; }), mids = path.map((p) => on(p.q, p.a, p.h)); sheet(path.map((p, i) => { const c = mids[i], out = unit(sub(on(p.q, 0, 5), on(p.q, 0, 0))), al = f.d; return Array.from({ length: m + 1 }, (_, j) => { const e = (j / m) * TAU; return add(add(c, out, Math.sin(e) * cr), al, Math.cos(e) * cr); }); }), (p) => { let best = mids[0], bd = 1e9; for (const c of mids) { const e = sub(p, c), d2 = dot(e, e); if (d2 < bd) { bd = d2; best = c; } } return best; }, (_i, j) => mul(metal, j === 0 || j === m ? 0.8 : 1), true, true); }
  } else sheet(Array.from({ length: n + 1 }, (_, i) => { const q = near ? (i / n) * TAU : (i / n - 0.5) * 4; return prof(q).map(([a, h]) => on(q, a, h)); }), (p) => { const q = sub(p, f.at), s = dot(q, f.d); return add(add(f.at, f.d, a0 + (s - a0) * 0.3), f.u, 0); }, (i, j) => near ? mul(metal, [0.5, 0.86, 1.04, 1, 1.04, 0.86, 0.5][j]) : r.kind === 'eternity' ? (i % 2 ? [0.5, 0.56, 0.66] : [0.95, 0.97, 1]) : mul(metal, j === 1 ? 1 : 0.7), near);
  const upAt = (q: number): V3 => unit(add(add([0, 0, 0], f.u, Math.cos(q)), f.l, Math.sin(q))), R = r.stone ?? 0;
  if (r.kind === 'solitaire') stone(on(0, 0, T + R * 0.62), f.u, f.d, R, 6);
  if (r.kind === 'halo') { const h = T + R * 0.62, c = on(0, 0, h); stone(c, f.u, f.d, R, 4); const m = near ? 14 : 6, rr = R * 1.42, s = (Math.PI * rr) / m * 0.95; sheet(Array.from({ length: (near ? 28 : 6) + 1 }, (_, i) => { const q = (i / (near ? 28 : 6)) * TAU, d = add(add([0, 0, 0], f.d, Math.cos(q)), f.l, Math.sin(q)); return [[R * 0.9, -R * 0.1], [rr + s * 1.15, -R * 0.12], [rr + s * 1.1, -R * 0.42], [R * 0.6, -R * 0.75]].slice(0, near ? 4 : 2).map(([a, k]) => add(add(c, d, a), f.u, k)); }), () => add(c, f.u, -R * 0.3), (_i, j) => near ? mul(metal, j ? 0.8 : 0.95) : j ? metal : [0.85, 0.88, 0.95], true); if (near) for (let i = 0; i < m; i++) { const q = (i / m) * TAU, d = add(add([0, 0, 0], f.d, Math.cos(q)), f.l, Math.sin(q)); stone(add(add(c, d, rr), f.u, -R * 0.06), f.u, d, s, 0, 0.7); } }
  if (r.kind === 'trio') for (const k of [-1, 0, 1]) { const q = k * ((R * 1.95) / (seat(0) + T)), z = k ? R * 0.84 : R; stone(on(q, 0, T + z * 0.5), upAt(q), f.d, z, 4); }
  if (r.kind === 'spaced') for (let k = -2; k <= 2; k++) { const q = k * ((R * 3.1) / (seat(0) + T)); stone(on(q, 0, T + R * 0.3), upAt(q), f.d, R, 0, 0.6); }
  if (r.kind === 'eternity') { const m = Math.max(8, Math.floor((TAU * (seat(0) + T)) / (R * 2.12))); for (let i = 0; i < m; i++) { const q = (i / m) * TAU; stone(on(q, 0, T * 0.86), upAt(q), f.d, R, 0, 0.6); } }
}

// ------------------------------------------------------------------------------------------------ the bones, and how a hand lies
/** degrees each finger is bent past the sculpted rest at its three joints and turned aside (+ toward the thumb); the thumb: in across the palm, bent at its two joints, rolled in, and let down off the hand's side to stand before the palm */
export interface HandPose { f: [number, number, number, number][]; t: [number, number, number, number, number?] }
export const POSES: Record<HandPoseName, HandPose> = {
  rest: { f: [[6, 9, 4, -1], [10, 12, 6, 0], [14, 16, 8, 1], [18, 19, 9, 2]], t: [4, 10, 16, 8, -8] },
  open: { f: [[-7, -4, -3, 3], [-5, 0, -2, 0], [-2, 3, 0, -2], [0, 5, 1, -5]], t: [-6, -2, 2, 0] },
  hip: { f: [[-5, 1, 2, 1], [-5, 2, 3, 0], [-5, 3, 4, -1], [-11, 0, 2, -2]], t: [-8, 0, 8, 0, -20] },
  lap: { f: [[-13, -7, -3, 1], [-13, -8, -4, 0], [-13, -8, -4, -1], [-13, -6, -3, -3]], t: [-8, -4, 2, -6, -14] },
  // (round a glass, a cue, and shut: worked out for each of them, hand-closed.ts; what is here is what that starts from)
  cup: { f: [[36, 34, 16, 2], [40, 38, 19, 0], [44, 40, 20, -1], [48, 40, 20, -3]], t: [12, 16, 20, 26] },
  bowl: { f: [[-4, 6, 8, 4], [-3, 8, 9, 0], [-2, 8, 9, -3], [-2, 6, 8, -7]], t: [-8, 4, 10, 0] },
  phone: { f: [[34, 30, 16, 2], [42, 42, 20, 0], [46, 46, 22, 0], [50, 46, 22, 0]], t: [4, 6, 10, 20] },
  stick: { f: [[48, 62, 34, 0], [54, 68, 38, 0], [58, 70, 40, 0], [62, 68, 40, 0]], t: [22, 26, 34, 34] },
  pinch: { f: [[38, 46, 16, 2], [44, 48, 18, 0], [54, 56, 26, 0], [58, 56, 28, 0]], t: [12, 14, 16, 26] },
  fist: { f: [[64, 80, 48, 0], [68, 82, 50, 0], [70, 82, 50, 0], [72, 78, 48, 0]], t: [24, 30, 40, 36] },
  point: { f: [[-6, -4, -2, 0], [54, 74, 44, 0], [60, 76, 46, 0], [64, 74, 44, 0]], t: [20, 24, 34, 30] },
};
const DEG = Math.PI / 180, _q = new THREE.Quaternion(), _x = new THREE.Vector3();
export interface Side { len: number[]; pad: number[]; sd: 1 | -1; hand: number; fing: number; bones: THREE.Bone[]; flex: THREE.Vector3[]; aside: THREE.Vector3[]; long: THREE.Vector3[]; now: Float32Array; want: HandPoseName; set: boolean }
export class HandRig {
  readonly bones: THREE.Bone[] = []; readonly sides: Side[] = [];
  /** the first of a hand's fifteen in the whole skeleton (`from`: how many come before these) */
  first = (sd: number) => this.from + (sd > 0 ? 0 : 15);
  constructor(readonly id: HandsId, readonly sk: THREE.Bone[], joints: V3[], armAngle: number, private from: number, grow = 1) {
    const b = buildOf(id, grow), sn = Math.sin(armAngle), cs = Math.cos(armAngle);
    for (const sd of [1, -1] as const) {
      const D: V3 = [sd * sn, -cs, 0], N: V3 = [sd * cs, sn, 0], W: V3 = [0, 0, 1], wr = joints[sd > 0 ? B.handL : B.handR], at = (p: V3): V3 => [0, 1, 2].map((k) => (W[k] * p[0] + D[k] * p[1] + N[k] * p[2]) * b.size) as V3, way = (p: V3) => new THREE.Vector3(...([0, 1, 2].map((k) => W[k] * p[0] + D[k] * p[1] + N[k] * p[2]) as V3)).normalize();
      void wr; const s: Side = { len: [], pad: [], sd, hand: sd > 0 ? B.handL : B.handR, fing: sd > 0 ? B.fingL : B.fingR, bones: [], flex: [], aside: [], long: [], now: new Float32Array(21), want: 'rest', set: false };
      for (let f = 0; f < 5; f++) for (let k = 0; k < 3; k++) {
        const o = b.bones[1 + f * 3 + k], bone = new THREE.Bone(), P = k ? b.bones[f * 3 + k] : null, p = at(P ? sub(o.at, P.at) : o.at); bone.name = `${['index', 'middle', 'ring', 'little', 'thumb'][f]}${k}${sd > 0 ? 'L' : 'R'}`; bone.position.set(...p); (k ? s.bones[f * 3 + k - 1] : sk[s.hand]).add(bone); s.bones.push(bone); this.bones.push(bone); s.len.push(o.L * b.size); s.pad.push(((o.palm + o.w) / 2) * b.size);
        const d = way(o.d), u = way(o.u); s.flex.push(new THREE.Vector3().crossVectors(d, u).negate().normalize()); s.long.push(d); s.aside.push(u.clone().multiplyScalar(new THREE.Vector3().crossVectors(u, d).dot(way(o.l)) > 0 ? 1 : -1));
      }
      this.sides.push(s); const h = sk[s.hand]; h.userData.side = sd; h.userData.palm = (b.bones[4].palm + 6) * b.size; h.userData.palmWay = way([0, 0, -1]); h.userData.palmAt = way([0, 1, 0]).multiplyScalar(b.bones[4].at[1] * b.size * 1.1);
    }
  }
  /** lay a hand a certain way from now on ('rest': as the animation has it) */
  pose(side: 'L' | 'R', p: HandPoseName) { this.sides[side === 'L' ? 0 : 1].want = p; }
  /** the thumb: its root swings down before the palm and in over it, its own two joints bend */
  thumb(s: Side, t: ArrayLike<number | undefined>, i = 0) { s.bones[12].quaternion.setFromAxisAngle(_x.set(0, 0, 1), -s.sd * (t[i + 4] ?? 0) * DEG).multiply(_q.setFromAxisAngle(_x.copy(s.long[3]), -s.sd * t[i + 3]! * 1.3 * DEG)).multiply(_q.setFromAxisAngle(s.flex[12], t[i]! * DEG)); s.bones[13].quaternion.setFromAxisAngle(s.flex[13], t[i + 1]! * DEG); s.bones[14].quaternion.setFromAxisAngle(s.flex[14], t[i + 2]! * DEG); }
  /** a hand's bones by its degrees: four a finger, five for the thumb */
  lay(s: Side, d: ArrayLike<number>) {
    for (let f = 0; f < 4; f++) for (let j = 0; j < 3; j++) { const i = f * 3 + j, b = s.bones[i]; b.quaternion.setFromAxisAngle(s.flex[i], d[f * 4 + j] * DEG); if (!j) b.quaternion.premultiply(_q.setFromAxisAngle(s.aside[i], d[f * 4 + 3] * DEG)); }
    this.thumb(s, d, 16);
  }
  /** after the animation (and whatever a venue does to the arms): the fingers, `dt` on; what is in a hand says so on its bone (`userData.holds`, good for two frames) */
  update(dt: number, t = performance.now() / 1000) {
    for (const s of this.sides) {
      const h = this.sk[s.hand], held = h.userData.holds as { as: HandPoseName; left: number } | undefined; let name = s.want; if (held && held.left > 0) { held.left--; name = held.as; }
      // (how far the shared animation closes the hand: 14 degrees as it hangs, less as it opens in talk)
      const q = this.sk[s.fing].quaternion, curl = 2 * Math.atan2(q.x * s.flex[3].x + q.y * s.flex[3].y + q.z * s.flex[3].z, q.w) / DEG, a = CLOSED[this.id]?.[name] ?? POSES[name], e = name === 'rest' ? clamp((14 - curl) / 20, -0.6, 1) : 0, k = !s.set || dt <= 0 ? 1 : 1 - Math.exp(-dt / 0.11); s.set = true;
      for (let i0 = 0; i0 < 21; i0++) { const f = Math.min(4, i0 >> 2), j = i0 - f * 4, v = f < 4 ? a.f[f][j] : a.t[j] ?? 0, w = f < 4 ? POSES.open.f[f][j] : POSES.open.t[j] ?? 0, life = name === 'rest' && j < 2 && f < 4 ? 1.6 * Math.sin(t * 0.5 + f * 1.1 + s.sd) : 0, i = f * 4 + j; s.now[i] += (lerp(v, w, e) + life - s.now[i]) * k; }
      this.lay(s, s.now);
    }
  }
}

// ------------------------------------------------------------------------------------------------ the paint
let sheet: THREE.Texture | null = null;
export let handsReady: Promise<void> = Promise.resolve();
/** the hand's one picture (512 x 256 of its back beside its palm, both 512 tall): how dark, how warm, how high the skin is */
function handSheet() {
  if (sheet) return sheet; const t = (sheet = new THREE.Texture()); t.name = 'hand'; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 2;
  // (until it is read, plain skin)
  if (typeof document === 'undefined') return t;
  const c = document.createElement('canvas'); c.width = c.height = 4; const g = c.getContext('2d')!; g.fillStyle = 'rgb(200,0,128)'; g.fillRect(0, 0, 4, 4); t.image = c; t.needsUpdate = true;
  handsReady = new Promise((ok) => { const i = new Image(); i.onload = () => { t.dispose(); t.image = i; t.needsUpdate = true; ok(); }; i.onerror = () => ok(); i.src = handUrl; });
  return t;
}
export function handed<M extends THREE.MeshStandardMaterial>(m: M, deep = 1): M {
  const own = m.onBeforeCompile; let key = m.customProgramCacheKey; const u = { value: handSheet() };
  m.onBeforeCompile = (sh, r) => {
    own.call(m, sh, r); sh.uniforms.tHand = u;
    let f = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D tHand; float handOn = 0.0, handH = 0.0, handStone = 0.0, handMetal = 0.0; vec2 handG = vec2( 0.0 );`);
    const mine = /* glsl */ `if ( vMapUv.x > 352.0 ) {
  vec2 hu = vec2( fract( vMapUv.x ), vMapUv.y ), hx = dFdx( hu ), hy = dFdy( hu ); float hk = floor( vMapUv.x / 64.0 + 0.001 );
  if ( hk < 7.5 ) {
    vec3 ht = textureGrad( tHand, hu, hx, hy ).rgb; float near = 1.0 - smoothstep( 0.002, 0.007, max( length( hx ), length( hy ) ) ), glove = step( 6.5, hk );
    float sh = ht.r * 1.275, evened = ( 1.0 - glove ) * step( 1.0, mod( vMapUv.x, 64.0 ) );
    // (everyone but Luna and Chad, PAINT.hand + 1: the hair-line where the thumb's own piece of the sheet meets the palm's shows on their skins: evened out)
    float rim = 0.0; if ( evened > 0.5 ) { sh = min( sh, 1.015 ); if ( hu.x > 0.5 ) ht.g *= 0.55; } if ( glove > 0.5 && near > 0.0 && hu.x < 0.5 ) {
      // (a glove's own seams: three raised points sewn down its back)
      vec2 hp = vec2( hu.x * 256.0 - 55.0, hu.y * 220.0 - 27.0 ); float gt = clamp( ( hp.y - 14.0 ) / 56.0, 0.0, 1.0 ), gd = min( min( abs( hp.x - mix( 9.0, 15.0, gt ) ), abs( hp.x - mix( -2.0, -5.0, gt ) ) ), abs( hp.x - mix( -12.0, -22.0, gt ) ) ), gi = smoothstep( 8.0, 14.0, hp.y ) * smoothstep( 72.0, 66.0, hp.y ) * near;
      diffuseColor.rgb = diffuseColor.rgb * ( 1.0 + gi * ( 0.9 * smoothstep( 1.0, 0.3, gd ) - 0.5 * smoothstep( 1.0, 0.0, abs( gd - 1.5 ) ) ) ) + gi * 0.035 * smoothstep( 1.0, 0.3, gd ) * step( 0.35, fract( hp.y * 0.45 ) );
    }
    diffuseColor.rgb *= mix( 1.0, sh, ${(0.95 * deep).toFixed(2)} * ( 1.0 - 0.7 * glove ) );
    diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 1.04, 0.8, 0.76 ), ht.g * 0.62 * ( 1.0 - glove ) );
    if ( near > 0.0 ) { float st = 1.0 / 512.0, a = textureGrad( tHand, hu + vec2( st, 0.0 ), hx, hy ).b - ht.b, b = textureGrad( tHand, hu + vec2( 0.0, st ), hx, hy ).b - ht.b; vec2 dh = vec2( a, b ) / st * 0.0011 * near * ${deep.toFixed(2)}; if ( evened > 0.5 && hu.x > 0.33 ) rim = smoothstep( 0.525, 0.55, max( ht.b, ht.b + max( a, b ) ) ); handG = vec2( dot( dh, hx ), dot( dh, hy ) ) * ( 1.0 - rim ); }
    handOn = 1.0 - glove; HAND_SKIN
  } else if ( hk < 8.5 ) handStone = 0.25 + 0.75 * vMapUv.y; else handMetal = 1.0;
} else `;
    const lunar = f.includes('if ( lk < 0.5 ) {');
    f = lunar ? f.replace('if ( lk < 0.5 ) {', mine.replace('HAND_SKIN', 'lunaSkin = handOn; lunaL = 0.6 * handOn; lunaS = mix( 0.8, 0.36, handOn ); lunaR = mix( 1.0, 0.84, handOn );') + 'if ( lk < 0.5 ) {')
      : f.replace('#include <map_fragment>', `#ifdef USE_MAP\n${mine.replace('HAND_SKIN', '')} {\n#include <map_fragment>\n}\n#endif`);
    // (Retro's flat steps come in with this chunk: skin this finely shaded breaks into islands under them, so the hand keeps its own)
    f = f.replace('#include <alphamap_fragment>', 'vec3 handKeep = diffuseColor.rgb;\n#include <alphamap_fragment>\nif ( handOn > 0.5 ) diffuseColor.rgb = handKeep;');
    f = f.replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
if ( handG != vec2( 0.0 ) ) { vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition ), r1 = cross( sy, normal ), r2 = cross( normal, sx ); float det = dot( sx, r1 ); vec3 g = sign( det ) * ( handG.x * r1 + handG.y * r2 ); float lg = length( g ), top = 0.8 * abs( det ); if ( lg > top ) g *= top / lg; normal = normalize( abs( det ) * normal - g ); }
if ( handStone + handMetal > 0.0 ) {
  // cut stone and gold: what each face of it looks at, as the hand turns. A stone's face is lit when it throws the light above back at you,
  // deep when it does not; it never burns past a fixed white, so it glints and does not glow
  vec3 hv = normalize( vViewPosition ), hup = normalize( ( viewMatrix * vec4( 0.25, 1.0, 0.3, 0.0 ) ).xyz ), hr = reflect( - hv, normal ); float hs = dot( hr, hup );
  if ( handStone > 0.0 ) { float ph = handStone * 6.2832, gl = 0.5 + 0.5 * sin( hs * 7.0 + dot( hr, vec3( 4.1, 2.3, 3.7 ) ) + ph ); diffuseColor.rgb = mix( diffuseColor.rgb * 0.5, min( vec3( 1.9 ), diffuseColor.rgb * 1.5 + 0.25 ), gl * gl ); }
  else diffuseColor.rgb *= 0.5 + 0.62 * smoothstep( -0.35, 0.5, hs ) + 1.15 * smoothstep( 0.62, 0.93, hs );
}`);
    sh.fragmentShader = f;
  };
  Object.defineProperty(m, 'customProgramCacheKey', { configurable: true, enumerable: true, get: () => { const k = key; return () => k.call(m) + '|hands'; }, set: (g: () => string) => { key = g; } });
  return m;
}

/** the turn that takes a part's way down and its front onto two others */
export const turnTo = (from: THREE.Vector3, front: THREE.Vector3, to: THREE.Vector3, now: THREE.Vector3) => { const m = (p: THREE.Vector3, q: THREE.Vector3) => { const f = q.clone().addScaledVector(p, -q.dot(p)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(p, f, new THREE.Vector3().crossVectors(p, f))); }; return m(to, now).multiply(m(from, front).invert()); };

/** seated, each hand at rest on its own thigh (Chad: the shared pose left them in the air beside his knees): the wrist `along` the
 *  thigh and `up` off its middle line, the fingers along it, a little in. `w` 0 to 1, after the figure's own pose */
export function handsOnThighs(b: THREE.Bone[], w: number, at: { along: number; up: number; out: number; /** the heel of the hand stands off the leg, the fingers come down to it */ dip: number }) {
  if (w <= 0) return; const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), inv = new THREE.Matrix4(), q = new THREE.Quaternion();
  // (his arms are short for his height: he leans in over them, his head up)
  for (const [i, a] of [[B.spine, 7], [B.chest, 7], [B.head, -12]]) b[i].quaternion.multiply(q.setFromAxisAngle(v(1), a * DEG * w));
  for (const [s, A, E, H, T, K] of [[1, B.armL, B.foreL, B.handL, B.thighL, B.shinL], [-1, B.armR, B.foreR, B.handR, B.thighR, B.shinR]] as const) {
    b[K].updateWorldMatrix(true, false); b[A].updateWorldMatrix(true, false); inv.copy(b[A].parent!.matrixWorld).invert(); q.setFromRotationMatrix(inv);
    const hip = b[T].getWorldPosition(v()), F = b[K].getWorldPosition(v()).sub(hip).normalize(), side = v(s, 0, 0).applyQuaternion(b[B.hips].getWorldQuaternion(new THREE.Quaternion())), up = v().crossVectors(F, side).multiplyScalar(s).normalize(), into = (p: THREE.Vector3) => p.applyQuaternion(q).normalize(); if (up.y < 0) up.negate();
    const wrist = hip.addScaledVector(F, at.along).addScaledVector(up, at.up).addScaledVector(side, at.out).applyMatrix4(inv), fingers = into(F.clone().addScaledVector(side, -0.2).addScaledVector(up, -at.dip)), back = into(up.clone().addScaledVector(side, 0.1).addScaledVector(F, at.dip));
    const l1 = b[E].position.length(), l2 = b[H].position.length(), t = wrist.sub(b[A].position), d = Math.min(t.length(), l1 + l2 - 0.002); t.normalize(); const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), pole = v(s * 0.8, -0.3, -1);
    const J = t.clone().multiplyScalar(a).addScaledVector(pole.addScaledVector(t, -pole.dot(t)).normalize(), h), d1 = J.clone().normalize(), d2 = t.clone().multiplyScalar(d).sub(J).normalize(), f1 = d2.clone().addScaledVector(d1, -d2.dot(d1)).normalize(), D = b[E].position.clone().normalize(), Z = v(0, 0, 1), out = v(s, 0, 0);
    const q1 = turnTo(D, Z, d1, f1), q3 = turnTo(D, out, fingers, back), q2 = turnTo(D, Z, d2, f1.clone().addScaledVector(d1, -1)).slerp(turnTo(D, out, d2, back), 0.6);
    b[A].quaternion.slerp(q1, w); b[E].quaternion.slerp(q1.clone().invert().multiply(q2), w); b[H].quaternion.slerp(q2.clone().invert().multiply(q3), w);
  }
}
