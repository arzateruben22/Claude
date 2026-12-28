// Everyone's hands at the wheel but Luna's and Chad's (owner, 2026-12-23: "let's give everyone fixed hands"): cut from Chad's finished
// hand or from Luna's (real-hands.ts `from`), bone by bone, to each person's own build, so nine people cost a few hundred numbers each
// and not nine more sets of skin. tools/wheel-hands/cast.ts closed every one of these hands on every rim by itself, with its own bones,
// and wrote down only where the bones ended up (wheel-cast-data.ts); here the finished skin goes over those bones: each bone's flesh is
// made as long, as wide and as deep as that person's, and what lay on the rim is laid on it again, neither in it nor off it.
//
// It is done once per person and rim, when the arms are built. The frame is the finished hands' own (wheel-hands.ts H, mm).
import { Bones, V3, add, cross, dot, len, madd, mul, norm, perp, sub } from '../../preview/hands-sdf';
import { bonesOf, dimsOf, FLAT, frames, LOOSE, mixed, OPEN, RELAXED, type D2 } from '../../preview/hands-live';
import { HANDS, type CastHandsId, type HandsId, type RealHandsId, type RingSpec } from './real-hands';
import { WHEEL_CAST } from './wheel-cast-data';
import { rimOf } from './rims';
import { boneOf, heldHand, heldOf, movingHand, roundOf, type HandPoints, type Held, type MoveKey, type RimKind } from './wheel-hands';

/** where a hand lies on a rim: its frame in the wheel's (the wrist, mm, and the axes), the arm's way out of it, and its bones as `packBones` writes them */
export interface CastGrip { o: V3; ax: [V3, V3, V3]; fd: V3; b: number[] }
export interface WheelCast {
  grip: Record<HandsId, Record<RimKind, CastGrip>>;
  /** per point of each finished hand whose flesh it is: a character, 48 + 11 x the digit (4 the thumb, 5 the palm) + how much it is the digit's (0..10) */
  own: Record<RealHandsId, Record<RimKind | 'move', string>>;
  /** how far the skin is from the bone round each ringed finger, 24 places (mm) */
  round: Partial<Record<CastHandsId, Record<string, number[]>>>;
}

const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const build = new Map<HandsId, { d: D2; fem: number }>();
const buildOf = (id: HandsId) => { let b = build.get(id); if (!b) { const s = HANDS[id].shape; build.set(id, b = { d: dimsOf(s), fem: (s.breadth + s.depth) / 2 }); } return b; };

/** a closed hand's bones as numbers: what cannot be worked out again from the person's build */
export const packBones = (b: Bones): number[] => [...b.base.flat(), ...b.mcp.flat(), ...b.Nk.flat(), ...b.digits[4].joints[0], len(sub(b.digits[4].joints[1], b.digits[4].joints[0])), ...b.digits.flatMap((g) => [...g.dirs.flat(), ...g.dorsal.flat()])].map((x) => +x.toFixed(4));
function unpack(id: HandsId, g: CastGrip): Bones {
  const { d, fem } = buildOf(id), B = bonesOf(d, fem, RELAXED), at = (i: number): V3 => [g.b[i], g.b[i + 1], g.b[i + 2]], three = (i: number) => [at(i), at(i + 3), at(i + 6)], base = [0, 3, 6, 9].map(at), mcp = [12, 15, 18, 21].map(at), Nk = [24, 27, 30, 33].map(at);
  const digits = B.digits.map((q, i) => { const dirs = three(40 + i * 18).map(norm), dorsal = three(49 + i * 18).map(norm), L = i === 4 ? [g.b[39], d.thumb.len[1], d.thumb.len[2]] : d.len[i], joints = [i === 4 ? at(36) : mcp[i]]; for (let k = 0; k < 3; k++) joints.push(madd(joints[k], dirs[k], L[k])); return { ...q, joints, dirs, dorsal, flexAxis: norm(cross(dirs[1], dorsal[1])) }; });
  return { ...B, base, mcp, Nk, digits };
}
const withArm = (b: Bones, way: V3): Bones => { const fd = norm(way), fu = perp([0, 1, 0], fd); return { ...b, fd, fu, fl: norm(cross(fu, fd)) }; };
const bonesAt = new Map<string, Bones>();
/** the bones of a person's hand in any place it can be (`arm`: with the forearm the way it goes from that rim) */
export function castBones(id: HandsId, key: MoveKey | `${string}-half`, arm = false): Bones {
  const k = `${id} ${key} ${arm}`, hit = bonesAt.get(k); if (hit) return hit;
  const { d, fem } = buildOf(id), G = WHEEL_CAST.grip[id] as Partial<Record<string, CastGrip>>, pose = { relaxed: RELAXED, open: OPEN, loose: LOOSE, flat: FLAT }[key.replace('-half', '')];
  let b = pose ? bonesOf(d, fem, pose) : unpack(id, G[key]!); if (key.endsWith('-half')) b = mixed(castBones(id, 'shared'), b, 0.5); if (arm) b = withArm(b, G[key]!.fd);
  bonesAt.set(k, b); return b;
}

type Rim = (x: number, y: number, z: number) => number;
const rims = new Map<string, Rim>();
/** the rim's distance in a hand's own frame */
export function rimSeen(id: HandsId, kind: RimKind): Rim {
  const k = id + kind, hit = rims.get(k); if (hit) return hit;
  const R = rimOf(kind), { o, ax } = WHEEL_CAST.grip[id][kind], z = R.fromW([0, 0, 0]), dir = (v: V3) => sub(R.fromW(v), z), c = R.fromW(o), [x, y, w] = ax.map(dir);
  const f: Rim = (a, b, d) => R.sdf(c[0] + x[0] * a + y[0] * b + w[0] * d, c[1] + x[1] * a + y[1] * b + w[1] * d, c[2] + x[2] * a + y[2] * b + w[2] * d);
  rims.set(k, f); return f;
}

/** points in a hand's own frame (mm) that a rim is in the way of, laid on it: the underside of a ring on a closed finger */
export function offRim(id: HandsId, kind: RimKind, P: number[], from: number, to: number) {
  const R = rimSeen(id, kind), e = 0.05;
  for (let i = from; i < to; i += 3) for (let k = 0; k < 4; k++) { const [x, y, z] = [P[i], P[i + 1], P[i + 2]], d = R(x, y, z); if (d >= -0.1) break; const gx = R(x + e, y, z) - d, gy = R(x, y + e, z) - d, gz = R(x, y, z + e) - d, l = Math.hypot(gx, gy, gz) || 1; P[i] -= (gx / l) * d; P[i + 1] -= (gy / l) * d; P[i + 2] -= (gz / l) * d; }
}

/** Luna's rings lie on her skin as it is in that place: flesh gives, against a rim, between two fingers and as a thumb opens, by up to 5 mm. So her hand as it lies there is cut across the bone
 *  under the ring's middle and both its edges, 24 places round (mm); where the finger's own skin does not close (at its root) it is the outline of the hand at rest. `moves`: on a rim, the
 *  hand that is about to leave it, whose points are other ones; where the rim has pressed all its flesh off the bone's one side (a thumb's inner side), the ring sets out flat there too */
const cuts = new Map<string, number[]>();
function skinRound(id: RealHandsId, key: MoveKey, r: RingSpec, moves = false): number[] {
  const k = `${id} ${key} ${moves} ${r.finger} ${r.joint ?? 0} ${r.at} ${r.wide}`, hit = cuts.get(k); if (hit) return hit;
  const rimmed = key !== 'relaxed' && key !== 'open' && key !== 'loose' && key !== 'flat', onRim = rimmed && !moves, G: HandPoints & { places?: Record<string, Float32Array> } = onRim ? heldHand(id, key as RimKind) : movingHand(id), own = ownIn(id, onRim ? key as RimKind : 'move', G), pos = G.places?.[key] ?? G.pos, b = boneOf(id, key, r.finger, r.joint), rest = roundOf(id, r), N = rest.length, TAU = Math.PI * 2, side = cross(b.d, b.n), P = new Float32Array(G.skin * 3), on = new Uint8Array(G.skin);
  for (let v = 0; v < G.skin; v++) if (Math.floor((own.charCodeAt(v) - 48) / 11) === r.finger) { const w: V3 = [pos[v * 3] - b.o[0], pos[v * 3 + 1] - b.o[1], pos[v * 3 + 2] - b.o[2]]; on[v] = 1; P[v * 3] = dot(w, side); P[v * 3 + 1] = dot(w, b.d) - b.l * r.at; P[v * 3 + 2] = dot(w, b.n); }
  const across = [-r.wide / 2, 0, r.wide / 2].map((y) => {
    const R = new Float32Array(N);
    for (let i = 0; i < G.skinIdx; i += 3) {
      const t = [G.idx[i], G.idx[i + 1], G.idx[i + 2]]; if (!on[t[0]] || !on[t[1]] || !on[t[2]]) continue; const e: number[] = [];
      for (let q = 0; q < 3; q++) { const a = t[q] * 3, c = t[(q + 1) % 3] * 3; if (P[a + 1] > y !== P[c + 1] > y) { const f = (y - P[a + 1]) / (P[c + 1] - P[a + 1]); e.push(P[a] + (P[c] - P[a]) * f, P[a + 2] + (P[c + 2] - P[a + 2]) * f); } }
      if (e.length < 4) continue; const [x0, z0, x1, z1] = e, q0 = Math.atan2(x0, z0); let dq = Math.atan2(x1, z1) - q0; dq -= TAU * Math.round(dq / TAU);
      for (let j = Math.ceil((Math.min(q0, q0 + dq) / TAU) * N); j <= (Math.max(q0, q0 + dq) / TAU) * N; j++) { const q = (j / N) * TAU, u = Math.sin(q) * (z1 - z0) - Math.cos(q) * (x1 - x0), n = ((j % N) + N) % N; if (Math.abs(u) > 1e-6) { const x = (x0 * (z1 - z0) - z0 * (x1 - x0)) / u; if (x < rest[n] + 7) R[n] = Math.max(R[n], x); } }   // (further out it is the root of the same curled finger)
    }
    return R;
  });
  const out = Array.from({ length: N }, (_, i) => { const [a, m, c] = across.map((R) => R[i]); return m ? Math.min(rest[i] + 1.5, Math.max(m, a && c ? (a + c) / 2 : 0)) : rimmed && moves ? 1 : rest[i]; }); cuts.set(k, out); return out;
}
const angle = (N: number, y: number, z: number) => { const u = ((Math.atan2(z, y) / (Math.PI * 2) + 1) % 1) * N, i = Math.floor(u) % N; return [i, (i + 1) % N, u - Math.floor(u)] as const; };
/** a ring made for the hand at rest (`rest`: its points in that place's frame, mm) as it lies on the skin in that place */
export function fitRing(id: RealHandsId, key: MoveKey, r: RingSpec, P: number[] | Float32Array, from: number, to: number, moves = false) {
  const b = boneOf(id, key, r.finger, r.joint), side = cross(b.d, b.n), even = (R: ArrayLike<number>) => { const N = R.length; return Array.from({ length: N }, (_, i) => { let s = 0; for (let k = -4; k <= 4; k++) s += (5 - Math.abs(k)) * R[(i + k + N) % N]; return Math.max(s / 25, R[i] - 0.12); }); }, A = even(roundOf(id, r)), B = even(skinRound(id, key, r, moves));
  for (let i = from; i < to; i += 3) { const w: V3 = [P[i] - b.o[0], P[i + 1] - b.o[1], P[i + 2] - b.o[2]], y = dot(w, b.n), z = dot(w, side), l = Math.hypot(y, z), [p, q, f] = angle(A.length, y, z), g = ((B[p] - A[p]) * (1 - f) + (B[q] - A[q]) * f) / (l || 1); for (let k = 0; k < 3; k++) P[i + k] += (b.n[k] * y + side[k] * z) * g; }
}
/**
 * and what of it (its points in the hand's own frame, mm) the rim or the next finger is in the way of on that rim gives way. No point leaves the ring's own plane, so it never runs into the
 * ring beside it; and between two fingers each ring keeps to its own side, so those never go through each other either
 */
export function pressRing(id: RealHandsId, kind: RimKind, r: RingSpec, P: number[] | Float32Array, from: number, to: number) {
  interface Leg { o: V3; d: V3; n: V3; s: V3; l: number; on: { at: number; round: ArrayLike<number> }[] }
  const rim = rimSeen(id, kind), worn = HANDS[id].rings.filter((q) => q.hand === r.hand), e = 0.05;
  /** a finger's bone with its outline where rings are worn on it (one that wears none has its finger's next one's) */
  const leg = (f: number, j: number): Leg => { const b = boneOf(id, kind, f, j), its = worn.filter((q) => q.finger === f), k = Math.min(...its.map((q) => Math.abs((q.joint ?? 0) - j))); return { ...b, s: cross(b.d, b.n), on: its.filter((q) => Math.abs((q.joint ?? 0) - j) === k).map((q) => ({ at: q.at * b.l, round: (q.joint ?? 0) === j ? skinRound(id, kind, q) : roundOf(id, q) })) }; };
  const own = leg(r.finger, r.joint ?? 0), c = madd(own.o, own.d, r.at * own.l), next = r.finger === 4 ? [] : [r.finger - 1, r.finger + 1].filter((f) => f >= 0 && f < 4 && worn.some((q) => q.finger === f)).flatMap((f) => [0, 1, 2].map((j) => leg(f, j))).filter((B) => segT(c, B.o, madd(B.o, B.d, B.l)).d < 24);
  /** how far a point is off that bone's skin, and the way out there; none far from it */
  const off = (B: Leg, p: V3): [number, V3] | null => { const w = sub(p, B.o), a = dot(w, B.d), y = dot(w, B.n), z = dot(w, B.s), l = Math.hypot(y, z); if (l > 14 || a < -1 || a > B.l + 1) return null; let R = B.on[0]; for (const q of B.on) if (Math.abs(q.at - a) < Math.abs(R.at - a)) R = q; const [i, k, f] = angle(R.round.length, y, z); return [l - R.round[i] * (1 - f) - R.round[k] * f, mul(add(mul(B.n, y), mul(B.s, z)), 1 / (l || 1))]; };
  for (let i = from; i < to; i += 3) {
    let p: V3 = [P[i], P[i + 1], P[i + 2]], clear = false; const m = madd(c, own.d, dot(sub(p, c), own.d));
    // (the shortest way out of what is in the way, across the finger and never away from it; `c` how far in, `g` which way it lessens)
    const go = (c: number, g: V3) => { const v = norm(sub(p, m)), f = madd(g, own.d, -dot(g, own.d)), h = madd(f, v, -Math.max(0, dot(f, v) + 0.2)); p = madd(p, h, Math.min(1.5, c / Math.max(0.2, dot(h, g))) / Math.max(1, len(h))); clear = false; };
    for (let k = 0; k < 16 && !clear; k++) {
      clear = true; const d = rim(...p); if (d < 0.02) go(0.04 - d, mul([rim(p[0] + e, p[1], p[2]) - d, rim(p[0], p[1] + e, p[2]) - d, rim(p[0], p[1], p[2] + e) - d], 1 / e));
      for (const B of next) { const b = off(B, p), a = b && b[0] < 1.8 && off(own, p); if (!b || !a) continue; const h = Math.min(a[0] + 0.12, 1.8) - b[0]; if (h > 0.01) go(h + 0.01, a[0] + 0.12 < 1.8 ? sub(b[1], a[1]) : b[1]); }
    }
    [P[i], P[i + 1], P[i + 2]] = p;
  }
}

/** how one bone's flesh goes over to the other person's: along it, out of its back, across it, and how the ways its skin faces turn with it */
interface Move { a: V3; m: number[]; n: number[]; t: V3 }
const move = (A: { o: V3; m: V3[] }, B: { o: V3; m: V3[] }, s: V3): Move => { const m: number[] = [], n: number[] = []; for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) { let x = 0, y = 0; for (let i = 0; i < 3; i++) { x += B.m[i][r] * s[i] * A.m[i][q]; y += (B.m[i][r] / s[i]) * A.m[i][q]; } m.push(x); n.push(y); } return { a: A.o, m, n, t: B.o }; };
const FORE = 19;
interface Flesh { A: Bones; moves: Move[]; fore(up: number): Move }
/** from the finished hand `from` on bones A to person `id` on bones B */
function fleshOf(from: RealHandsId, id: HandsId, A: Bones, B: Bones): Flesh {
  const a = buildOf(from), b = buildOf(id), FA = frames(A), FB = frames(B), W = b.fem / a.fem, moves: Move[] = [];
  for (let i = 0; i < 4; i++) moves.push(move(FA[i], FB[i], [len(sub(B.mcp[i], B.base[i])) / len(sub(A.mcp[i], A.base[i])), W, W]));
  for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) {
    const p = i === 4 ? a.d.thumb : { halfW: a.d.halfW[i], dors: a.d.dors[i] }, q = i === 4 ? b.d.thumb : { halfW: b.d.halfW[i], dors: b.d.dors[i] }, g = A.digits[i], h = B.digits[i];
    moves.push(move(FA[4 + i * 3 + k], FB[4 + i * 3 + k], [len(sub(h.joints[k + 1], h.joints[k])) / len(sub(g.joints[k + 1], g.joints[k])), q.dors[k] / p.dors[k], q.halfW[k] / p.halfW[k]]));
  }
  // the wrist and the arm above it: each place up it by its own measure (hands-sdf.ts flesh: the carpus runs into the forearm's one tube)
  const wide = (i: 0 | 1, up: number) => { const w = b.d.wrist[i] / a.d.wrist[i], f0 = b.d.forearm[0][i] / a.d.forearm[0][i], f1 = b.d.forearm[4][i] / a.d.forearm[4][i], u = Math.min(1, Math.max(0, up / a.d.foreLen)); return w + (f0 + (f1 - f0) * u - w) * sm(0, 40, up); }, step = 6, T: Move[] = [];
  for (let i = 0; i < 60; i++) { const up = i * step - 30; T.push(move(FA[FORE], FB[FORE], [1, wide(1, up), wide(0, up)])); }
  return { A, moves, fore: (up) => T[Math.min(59, Math.max(0, Math.round((up + 30) / step)))] };
}

const segT = (p: V3, a: V3, b: V3) => { const e = sub(b, a), l = dot(e, e), t = dot(sub(p, a), e) / l, c = Math.min(1, Math.max(0, t)), q = sub(p, madd(a, e, c)); return { d: len(q), t: c * Math.sqrt(l), over: (t - c) * Math.sqrt(l) }; };
/** the bones a point of the hand (`c`: whose flesh it is, CastHands.own) lies on, and how much of it is each one's (frames' numbers in `B`, the shares in `w`) */
function lies(A: Bones, c: number, skin: boolean, p: V3, B: number[], w: number[]) {
  const add1 = (b: number, x: number) => { if (x > 0.004) { B.push(b); w.push(x); } };
  const g = Math.floor(c / 11), share = skin ? (c % 11) / 10 : 1; B.length = w.length = 0;
  const up = dot(p, A.fd), arm = skin ? sm(-14, 24, up) : 0; let back: V3 = A.N, side: V3 = A.N, onF = 0;
  if (g < 5) {
    const J = A.digits[g].joints, S = [0, 1, 2].map((k) => segT(p, J[k], J[k + 1])); let k = 0; if (S[1].d < S[0].d) k = 1; if (S[2].d < S[k].d) k = 2;
    // (over a joint one bone hands over to the next, half and half on the line between them)
    const r = g === 4 ? 6 : 4.5, L = len(sub(J[k + 1], J[k])), x = (1 - arm) * share, lo = k > 0 ? 0.5 - 0.5 * sm(0, r, S[k].t) : 0, hi = k < 2 ? 0.5 * sm(L - r, L, S[k].t) : 0, root = k === 0 && g < 4 ? 1 - sm(-8, 8, S[0].t + S[0].over) : 0;
    add1(4 + g * 3 + k, x * (1 - lo - hi) * (1 - root)); if (lo) add1(3 + g * 3 + k, x * lo); if (hi) add1(5 + g * 3 + k, x * hi * (1 - root)); if (root) add1(g, x * root);
    back = A.digits[g].dorsal[k]; onF = 1 - sm(9, 13, S[k].d);
    // (what is the back there: over a joint it goes over from the one bone's to the next one's, at a knuckle from the hand's own. A curled finger's knuckle faces out of the back of the hand and yet away from
    // its first bone's back: until 2026-12-28 it was given the palm's tone, a light orange patch on Tyrone's)
    const D = A.digits[g].dorsal, before = k > 0 ? 0.5 - 0.5 * sm(0, 11, S[k].t) : 0, after = k < 2 ? 0.5 * sm(L - 11, L, S[k].t) : 0, hand = k === 0 && g < 4 ? 1 - sm(-8, 14, S[0].t + S[0].over) : 0;
    side = mul(back, (1 - before - after) * (1 - hand)); if (before) side = madd(side, D[k - 1], before); if (after) side = madd(side, D[k + 1], after); if (hand) side = madd(side, A.N, hand);
  }
  if (share < 1 && arm < 1) { const m = [0, 0, 0, 0]; let t = 0; for (let i = 0; i < 4; i++) { const q = segT(p, A.base[i], A.mcp[i]).d; t += m[i] = 1 / (q * q * q + 40); } for (let i = 0; i < 4; i++) add1(i, (m[i] / t) * (1 - share) * (1 - arm)); }
  if (arm) add1(FORE, arm);
  return { up, back, side, onF, its: g < 5 ? share : 0, web: g === 4 || g === 0 ? 1 - sm(24, 36, segT(p, A.base[0], A.mcp[0]).d) : 0 };
}
/** each point carried over by the bones it lies on; `N` the ways it faces, or null. Returns how palm-side each point is: `palm` for its tone, `inner` by its own bone alone (what `worn` leaves as it is) */
function carry(F: Flesh, own: string, P: Float32Array, N: Float32Array, n: number, skin: number) {
  const { A, moves } = F, out = new Float32Array(n * 3), nn = new Float32Array(n * 3), palm = new Float32Array(n), inner = new Float32Array(n), B: number[] = [], w: number[] = [], p: V3 = [0, 0, 0];
  for (let v = 0; v < n; v++) {
    const o = v * 3; p[0] = P[o]; p[1] = P[o + 1]; p[2] = P[o + 2]; const { up, back, side, onF, its, web } = lies(A, own.charCodeAt(v) - 48, v < skin, p, B, w);
    let s = 0; for (const x of w) s += x; let x = 0, y = 0, z = 0, a = 0, b = 0, d = 0; const nx = N[o], ny = N[o + 1], nz = N[o + 2];
    for (let i = 0; i < w.length; i++) { const M = B[i] === FORE ? F.fore(up) : moves[B[i]], q = w[i] / s, px = p[0] - M.a[0], py = p[1] - M.a[1], pz = p[2] - M.a[2], m = M.m, k = M.n; x += q * (M.t[0] + m[0] * px + m[1] * py + m[2] * pz); y += q * (M.t[1] + m[3] * px + m[4] * py + m[5] * pz); z += q * (M.t[2] + m[6] * px + m[7] * py + m[8] * pz); a += q * (k[0] * nx + k[1] * ny + k[2] * nz); b += q * (k[3] * nx + k[4] * ny + k[5] * nz); d += q * (k[6] * nx + k[7] * ny + k[8] * nz); }
    const l = Math.hypot(a, b, d) || 1; out[o] = x; out[o + 1] = y; out[o + 2] = z; nn[o] = a / l; nn[o + 1] = b / l; nn[o + 2] = d / l;
    if (v < skin) { const of = (b: V3) => { const ud = norm(add(mul(A.N, 1 - onF), mul(b, onF))); return sm(0.05, 0.75, -(nx * ud[0] + ny * ud[1] + nz * ud[2])) * (1 - sm(-10, 12, up)); }; inner[v] = of(back);
      // (a finger's outside is its back however thick its flesh there; and in the web between thumb and first finger, what faces out of the back of the hand is back)
      palm[v] = Math.min(inner[v], of(side), 1 - its * (1 - sm(0.05, 0.75, -(nx * side[0] + ny * side[1] + nz * side[2]))), 1 - web * sm(0, 0.35, nx * A.N[0] + ny * A.N[1] + nz * A.N[2])); }
  }
  return { P: out, N: nn, palm, inner };
}
/** every point's neighbours' mean of `F` (3 numbers a point), into `S` */
function mean(F: Float32Array, idx: ArrayLike<number>, last: number, S: Float32Array, c: Uint16Array) {
  S.fill(0); c.fill(0);
  for (let t = 0; t < last; t += 3) for (let e = 0; e < 3; e++) { const a = idx[t + e], b = idx[t + (e + 1) % 3], i = a * 3, j = b * 3; c[a]++; S[i] += F[j]; S[i + 1] += F[j + 1]; S[i + 2] += F[j + 2]; }
}
const faces = (P: ArrayLike<number>, idx: ArrayLike<number>, n: number) => { const N = new Float32Array(n * 3); for (let t = 0; t < idx.length; t += 3) { const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], w = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], q = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; for (const v of [a, b, c]) for (let i = 0; i < 3; i++) N[v + i] += q[i]; } for (let v = 0; v < n; v++) { const l = Math.hypot(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]) || 1; for (let i = 0; i < 3; i++) N[v * 3 + i] /= l; } return N; };

/** whose flesh each point of a finished hand is, by its place in it. The table goes by what is nearest: where two fingers press together half a nail's points were the next
 *  one's, and the nail was torn between two fingers' bones. A nail's are its own finger's: they come after the skin, finger by finger and the thumb last (hands-nails.ts setNails) */
const NAIL = [113, 113, 113, 113, 241], NAILS = NAIL.map((n, g) => String.fromCharCode(58 + 11 * g).repeat(n)).join(''), owns = new Map<string, string>();
function ownIn(from: RealHandsId, key: RimKind | 'move', G: HandPoints): string {
  const k = from + key; let s = owns.get(k); if (!s) { const t = WHEEL_CAST.own[from][key]; owns.set(k, s = G.n - G.skin === NAILS.length ? t.slice(0, G.skin) + NAILS : t); } return s;
}
/** how much of the evening below each point of the skin takes: none under a nail and close round it, all of it from 6.5 mm off (once per finished hand: a finger's tip keeps its shape in every place) */
const offs = new Map<string, Float32Array>();
function offNails(own: string, P: Float32Array, n: number, sk: number) {
  const hit = offs.get(own); if (hit) return hit;
  const digit = (v: number) => Math.floor((own.charCodeAt(v) - 48) / 11), nails: number[][] = [[], [], [], [], [], []], out = new Float32Array(sk); for (let v = sk; v < n; v++) nails[digit(v)].push(v * 3);
  for (let v = 0; v < sk; v++) { const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; let q = 1e9; for (const i of nails[digit(v)]) q = Math.min(q, (P[i] - x) ** 2 + (P[i + 1] - y) ** 2 + (P[i + 2] - z) ** 2); out[v] = sm(1.5, 6.5, Math.sqrt(q)); }
  offs.set(own, out); return out;
}
/** where the skin round a nail lies under the nail's own surface (all of that but its outermost ring, which sinks into the skin): places on the edges between the skin's points,
 *  with how much each of the two points gives to move it (the nearer the nail the more), and the face over it. Found once per finished hand, as above */
interface Bed { e: Uint16Array; k: Float32Array; f: Uint16Array }
const beds = new Map<string, Bed>();
function bedOf(own: string, P: Float32Array, G: HandPoints, much: Float32Array): Bed {
  const hit = beds.get(own); if (hit) return hit;
  const digit = (v: number) => Math.floor((own.charCodeAt(v) - 48) / 11), at = (v: number): V3 => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], over: { i: number[]; a: V3; u: V3; w: V3; n: V3; c: V3; r: number; uu: number; uw: number; ww: number; D: number }[][] = [[], [], [], [], []], e: number[] = [], k: number[] = [], f: number[] = [], seen = new Set<number>();
  for (let t = G.skinIdx; t < G.idx.length; t += 3) {
    const i = [G.idx[t], G.idx[t + 1], G.idx[t + 2]], g = digit(i[0]), v0 = G.skin + g * 113, m = g === 4 ? 24 : 14; if (Math.min(...i) < v0 + m) continue;
    const a = at(i[0]), u = sub(at(i[1]), a), w = sub(at(i[2]), a), n = norm(cross(u, w)); if (dot(n, norm(sub(at(v0 + 5 * m), at(v0 + 5.5 * m)))) > 0.4) continue;   // (nor its free edge's own front, that looks out over the fingertip)
    const uu = dot(u, u), uw = dot(u, w), ww = dot(w, w); over[g].push({ i, a, u, w, n, c: madd(madd(a, u, 1 / 3), w, 1 / 3), r: (Math.max(len(u), len(w), len(sub(u, w))) + 1) ** 2, uu, uw, ww, D: uu * ww - uw * uw });
  }
  for (let t = 0; t < G.skinIdx; t += 3) for (let q = 0; q < 3; q++) {
    const x = G.idx[t + q], y = G.idx[t + (q + 1) % 3], g = digit(x), key = Math.min(x, y) * 65536 + Math.max(x, y); if (g > 4 || digit(y) !== g || Math.min(much[x], much[y]) > 0.5 || seen.has(key)) continue; seen.add(key);
    const A = at(x), d = sub(at(y), A), n = Math.min(9, Math.ceil(len(d) / 0.5));
    for (let j = 0; j < n; j++) {
      const s = (j + 0.5) / n, p = madd(A, d, s); let best = 1, T: typeof over[0][0] | null = null;
      for (const F of over[g]) { const cx = p[0] - F.c[0], cy = p[1] - F.c[1], cz = p[2] - F.c[2]; if (cx * cx + cy * cy + cz * cz > F.r) continue; const z = sub(p, F.a), h = Math.abs(dot(z, F.n)); if (h > best) continue; const zu = dot(z, F.u), zw = dot(z, F.w), m = (F.ww * zu - F.uw * zw) / F.D, o = (F.uu * zw - F.uw * zu) / F.D; if (m < 0 || o < 0 || m + o > 1) continue; best = h; T = F; }
      if (T) { const gx = (1 - s) * (1.02 - much[x]), gy = s * (1.02 - much[y]), all = (1 - s) * gx + s * gy; e.push(x, y); k.push(s, gx / all, gy / all); f.push(...T.i); }
    }
  }
  const out = { e: Uint16Array.from(e), k: Float32Array.from(k), f: Uint16Array.from(f) }; beds.set(own, out); return out;
}
/** a nail and its fold lie over the skin they are set in all the way round: what of it is less than 0.06 mm under them is drawn in below. (Luna's and Chad's own have a few such
 *  places, up to 0.3 mm on her little finger as it moves; what is far over a nail is another finger pressed on it, and stays) */
function bedded(B: Bed, Q: Float32Array) {
  const { e, k, f } = B;
  for (let turn = 0; turn < 5; turn++) for (let j = 0; j < f.length / 3; j++) {
    const x = e[j * 2] * 3, y = e[j * 2 + 1] * 3, o = j * 3, s = k[o], a = f[j * 3] * 3, b = f[j * 3 + 1] * 3, c = f[j * 3 + 2] * 3, ux = Q[b] - Q[a], uy = Q[b + 1] - Q[a + 1], uz = Q[b + 2] - Q[a + 2], vx = Q[c] - Q[a], vy = Q[c + 1] - Q[a + 1], vz = Q[c + 2] - Q[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1, h = ((Q[x] + (Q[y] - Q[x]) * s - Q[a]) * nx + (Q[x + 1] + (Q[y + 1] - Q[x + 1]) * s - Q[a + 1]) * ny + (Q[x + 2] + (Q[y + 2] - Q[x + 2]) * s - Q[a + 2]) * nz) / l + 0.06; if (h < 0.001 || h > 0.8) continue;
    const p = (-h / l) * k[o + 1], q = (-h / l) * k[o + 2]; Q[x] += nx * p; Q[x + 1] += ny * p; Q[x + 2] += nz * p; Q[y] += nx * q; Q[y + 1] += ny * q; Q[y + 2] += nz * q;
  }
}
/** the finished hand's skin (P, N) on bones A, as person `id`'s on bones B; `ra`, `rb` the rim as each of them holds it */
/** how deep the palm may lie in a rim (mm): not at all under its heel on the Rovente's grip, whose section thins there faster than our measure of it */
const HEEL: Partial<Record<RimKind, number>> = { scarlatta: 0.45 };
/** (tests/hands-cover.mjs) how many hands and places have been cut since the page opened */
export const CUTS = { n: 0 };
function worn(id: CastHandsId, own: string, A: Bones, B: Bones, G: HandPoints, P: Float32Array, N: Float32Array, ra?: Rim, rb?: Rim, heel = -0.2) {
  CUTS.n++;
  const from = HANDS[id].from!, soft = HANDS[id].soft ?? 0, n = G.n, sk = G.skin, C = carry(fleshOf(from, id, A, B), own, P, N, n, sk), Q = C.P, S = new Float32Array(n * 3), cnt = new Uint16Array(n);
  // how far each point has gone, evened over the skin, so nothing shows where one bone's flesh hands over to the next. Not round a nail: it and the skin
  // it is set in lie on the finger's last bone alone and go over with it as one. (Until 2026-12-28 they were evened too: at the edge of the opening
  // under a nail a point's neighbours are all on one side of it, so on a thumb turned from the finished one's, Kate's by 26 degrees along it and 52
  // round it, Leila's by 26 and 62, the skin there rose half a millimetre and lay over the nail's rim here and there: a torn edge)
  const D = new Float32Array(n * 3), much = offNails(own, G.pos, n, sk) /* (from the moving hand's relaxed place whichever is cut first: its fingers are apart there) */; for (let i = 0; i < n * 3; i++) D[i] = Q[i] - P[i];
  for (let k = 0; k < 4; k++) { mean(D, G.idx, G.skinIdx, S, cnt); for (let v = 0; v < sk; v++) if (cnt[v] > 3 && much[v]) for (let i = v * 3; i < v * 3 + 3; i++) D[i] += 0.6 * much[v] * (S[i] / cnt[v] - D[i]); }
  for (let i = 0; i < sk * 3; i++) Q[i] = P[i] + D[i];
  // more flesh over the bones: the back of the hand and the roots of the fingers lose their cords and hollows and fill a little
  if (soft) {
    const w = new Float32Array(sk); for (let v = 0; v < sk; v++) { const c = own.charCodeAt(v) - 48, g = Math.floor(c / 11), o = v * 3, tip = g < 5 ? len(sub([Q[o], Q[o + 1], Q[o + 2]], B.digits[g].joints[3])) : 99; w[v] = soft * (1 - C.inner[v]) * sm(20, 34, tip) * (rb ? sm(3, 9, rb(Q[o], Q[o + 1], Q[o + 2])) : 1) * (1 - sm(20, 34, dot([Q[o], Q[o + 1], Q[o + 2]], B.fd))); }
    for (let k = 0; k < 14; k++) { mean(Q, G.idx, G.skinIdx, S, cnt); for (let v = 0; v < sk; v++) if (w[v] > 0.01 && cnt[v] > 3) for (let i = v * 3; i < v * 3 + 3; i++) Q[i] += (k & 1 ? -0.34 : 0.5) * w[v] * (S[i] / cnt[v] - Q[i]); }
    for (let v = 0; v < sk; v++) for (let i = v * 3; i < v * 3 + 3; i++) Q[i] += C.N[i] * w[v] * 0.9;
    const F = faces(Q, G.idx, n); for (let v = 0; v < sk; v++) if (w[v] > 0.01) { const i = v * 3, k = Math.min(1, w[v] * 1.6), x = C.N[i] * (1 - k) + F[i] * k, y = C.N[i + 1] * (1 - k) + F[i + 1] * k, z = C.N[i + 2] * (1 - k) + F[i + 2] * k, l = Math.hypot(x, y, z) || 1; C.N[i] = x / l; C.N[i + 1] = y / l; C.N[i + 2] = z / l; }
  }
  // what lay on the rim lies on it again, as far off it as it was on the finished hand; what was clear of it stays clear
  if (ra && rb) {
    const own5 = (v: number) => Math.floor((own.charCodeAt(v) - 48) / 11), go = new Float32Array(15), all = [0, 0, 0, 0, 0];
    const lay = (v: number, near: number, a: number, least: number, b: number) => {
      const i = v * 3, e = 0.05; let x = Q[i], y = Q[i + 1], z = Q[i + 2];
      for (let k = 0; k < 4; k++) { const to = Math.max(least, b + (a - b) * near), m = to - b; if (Math.abs(m) < (k < 2 ? 0.01 : 0.3)) break; const gx = rb(x + e, y, z) - b, gy = rb(x, y + e, z) - b, gz = rb(x, y, z + e) - b, l = Math.hypot(gx, gy, gz) || 1, q = (m / l) * Math.min(1, e / l); x += gx * q; y += gy * q; z += gz * q; if (k < 3) b = rb(x, y, z); }   // (the yoke's distances run up to 1.7 times too fast near its ends: a full step went right through it)
      return [x, y, z];
    };
    // (the nails first: how far each goes in the mean, which it and the skin it is set in go as one. Each point by itself, a nail bent and parted from its skin)
    for (const nail of [true, false]) {
      for (let v = nail ? sk : 0; v < (nail ? n : sk); v++) {
        const i = v * 3, g = own5(v), b = rb(Q[i], Q[i + 1], Q[i + 2]), mine = nail ? 0 : much[v]; if (nail) all[g]++; if (b > 9 && mine === 1) continue;
        const a = b > 9 ? 9 : ra(P[i], P[i + 1], P[i + 2]), least = nail ? Math.min(a, 0.3) : g === 5 ? heel : -0.2, to = b > 9 ? [Q[i], Q[i + 1], Q[i + 2]] : lay(v, 1 - sm(1.2, 6, a), a, least, b);
        if (nail) for (let k = 0; k < 3; k++) go[g * 3 + k] += to[k] - Q[i + k]; else for (let k = 0; k < 3; k++) Q[i + k] = mine === 1 ? to[k] : to[k] * mine + (Q[i + k] + go[g * 3 + k]) * (1 - mine);
      }
      if (nail) { for (let g = 0; g < 5; g++) for (let k = 0; k < 3; k++) go[g * 3 + k] /= all[g] || 1; for (let v = sk; v < n; v++) for (let k = 0; k < 3; k++) Q[v * 3 + k] += go[own5(v) * 3 + k]; }
    }
    // (and none of it in the leather after that)
    for (let v = 0; v < n; v++) { if (v < sk && much[v] === 1) continue; const i = v * 3, b = rb(Q[i], Q[i + 1], Q[i + 2]); if (b > 0.3) continue; const least = v < sk ? -0.2 : Math.min(ra(P[i], P[i + 1], P[i + 2]), 0.3); if (b < least) { const to = lay(v, 0, 0, least, b); for (let k = 0; k < 3; k++) Q[i + k] = to[k]; } }
  }
  bedded(bedOf(own, G.pos, G, much), Q);
  return C;
}

/** the hollow on the back of the hand between the thumb's root and the first finger's stays shallow on everyone (the owner's round of
 *  2026-12-23, "a little too deep"): cut to a smaller or a slimmer hand, what is left of it on the finished one draws in to a pit. The skin is
 *  drawn out over it like a stretched sheet, only outward and only there, and its baked shade is eased to that of the skin round it
 *  (tools/wheel-hands/hollow.ts did the same to the finished two). Changes P and N; returns the look with the shade eased */
function eased(b: Bones, G: HandPoints, P: Float32Array, N: Float32Array, rim: Rim): Float32Array {
  const T = b.digits[4].joints, a = mul(add(T[0], b.base[0]), 0.5), c = mul(add(T[1], b.mcp[0]), 0.5), size = len(sub(c, a)) / 40, w = new Float32Array(G.skin), S: number[] = [], nb: Set<number>[] = [], look = Float32Array.from(G.look), p: V3 = [0, 0, 0];
  const wide = new Float32Array(G.skin); const gate = new Float32Array(G.skin);
  for (let v = 0; v < G.skin; v++) { const o = v * 3; p[0] = P[o]; p[1] = P[o + 1]; p[2] = P[o + 2]; const q = segT(p, a, c).d; if (q > 27 * size) continue; const x = (1 - sm(13 * size, 27 * size, q)) * sm(2, 6, rim(p[0], p[1], p[2])); if (x > 0) { wide[v] = x; gate[v] = sm(-0.5, 0, N[o + 1]); nb[v] = new Set(); S.push(v); } }
  for (let t = 0; t < G.skinIdx; t += 3) for (let e = 0; e < 3; e++) { const x = G.idx[t + e], y = G.idx[t + (e + 1) % 3]; nb[x]?.add(y); nb[y]?.add(x); }
  for (let i = S.length; i--;) if (!nb[S[i]].size) S.splice(i, 1);     // (a point the thinning left without a face: it has no neighbours to go by)
  const L = S.map((v) => [...nb[v]]), h = new Float32Array(G.n), n0 = Float32Array.from(N);
  // (the steep wall down to the thumb faces partly away and would be left as a slit: such a hole is closed, three steps out and three back, and evened)
  const turn = (f: (q: number, x: number) => number, even = false) => { const o = Float32Array.from(gate); S.forEach((v, i) => { let q = o[v], m = 1; for (const x of L[i]) if (wide[x]) { q = f(q, o[x]); m++; } gate[v] = even ? q / m : q; }); };
  for (const f of [Math.max, Math.min]) for (let k = 0; k < 3; k++) turn(f);
  for (let k = 0; k < 6; k++) turn((q, x) => q + x, true);
  for (const v of S) w[v] = wide[v] * gate[v];
  for (let k = 0; k < 90; k++) S.forEach((v, i) => { let g = 0; const o = v * 3; for (const x of L[i]) { const q = x * 3; for (let j = 0; j < 3; j++) g += (P[q + j] + n0[q + j] * h[x] - P[o + j]) * n0[o + j]; } h[v] = Math.max(0, (g / L[i].length) * Math.min(1, w[v] * 1.02)); });
  const was = faces(P, G.idx, G.n); for (const v of S) for (let j = v * 3; j < v * 3 + 3; j++) P[j] += n0[j] * h[v];
  const is = faces(P, G.idx, G.n); for (const v of S) { const o = v * 3, x = N[o] + is[o] - was[o], y = N[o + 1] + is[o + 1] - was[o + 1], z = N[o + 2] + is[o + 2] - was[o + 2], l = Math.hypot(x, y, z) || 1; N[o] = x / l; N[o + 1] = y / l; N[o + 2] = z / l; }
  // (and the light over it evened: the points are far apart for so slight a slope)
  for (let k = 0; k < 6; k++) { const o = Float32Array.from(N); S.forEach((v, i) => { const m = [0, 0, 0]; for (const x of L[i]) for (let j = 0; j < 3; j++) m[j] += o[x * 3 + j] / L[i].length; let l = 0; for (let j = 0; j < 3; j++) { m[j] = o[v * 3 + j] + (m[j] - o[v * 3 + j]) * 0.8 * Math.min(1, w[v] * 2); l += m[j] * m[j]; } l = Math.sqrt(l) || 1; for (let j = 0; j < 3; j++) N[v * 3 + j] = m[j] / l; }); }
  for (const v of S) for (let j = v * 6; j < v * 6 + 3; j++) { const x = look[j]; if (x < 1) look[j] = 1 - (1 - x) * (1 - 0.8 * w[v]); }
  return look;
}

/** where smooth skin is folded over itself, a triangle faces away and is not drawn: a pinhole, a dark speck a pixel wide from the seat. Its corners
 *  are drawn to the middle of their neighbours until it faces out again. (Only on smooth skin: two fingers pressed together, or a crease, are no fold.)
 *  Changes P and N; returns how many are left */
export function unfold(P: Float32Array, N: Float32Array, idx: ArrayLike<number>, last: number, n: number): number {
  const bad = new Uint8Array(n), S = new Float32Array(n * 6), c = new Uint16Array(n); let left = 0;
  for (let round = 0; round < 12; round++) {
    bad.fill(0); left = 0;
    for (let t = 0; t < last; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, d = idx[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[d] - P[a], vy = P[d + 1] - P[a + 1], vz = P[d + 2] - P[a + 2];
      const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx, nx = N[a] + N[b] + N[d], ny = N[a + 1] + N[b + 1] + N[d + 1], nz = N[a + 2] + N[b + 2] + N[d + 2];
      const l = Math.hypot(nx, ny, nz); if (l > 2.4 && fx * nx + fy * ny + fz * nz < 0.03 * Math.hypot(fx, fy, fz) * l) { bad[idx[t]] = bad[idx[t + 1]] = bad[idx[t + 2]] = 1; left++; }
    }
    if (!left) break;
    S.fill(0); c.fill(0);
    for (let t = 0; t < last; t += 3) for (let e = 0; e < 3; e++) { const a = idx[t + e]; if (!bad[a]) continue; const i = a * 6, j = idx[t + (e + 1) % 3] * 3; c[a]++; for (let k = 0; k < 3; k++) { S[i + k] += P[j + k]; S[i + 3 + k] += N[j + k]; } }
    for (let v = 0; v < n; v++) if (bad[v] && c[v] > 2) {
      const i = v * 6, o = v * 3; let l = 0; for (let k = 0; k < 3; k++) { P[o + k] += 0.55 * (S[i + k] / c[v] - P[o + k]); N[o + k] = 0.5 * N[o + k] + S[i + 3 + k] / c[v]; l += N[o + k] * N[o + k]; }
      l = Math.sqrt(l) || 1; for (let k = 0; k < 3; k++) N[o + k] /= l;
    }
  }
  return left;
}

/** A hand on its way from one place to another (a rim, and where it goes from there): every finger turns about its own joints, each bone from
 *  where the one before it is, so a finger that opens from a tight fist (more than half a turn at its tip) comes round the way it bends and keeps
 *  its thickness. Until 2026-12-27 each point went along a curve through the place half way there, whose own bones turned the short way round:
 *  the fingers drew out to thin stalks with their tips as beads. `skin`: the hand's points at `k` (0 the rim .. 1 there), exactly the two places
 *  at its ends; `ring`: a point (or, `dir`, a way) that is fast to one bone */
export interface Turning { at(k: number): void; /** (its table made, before a drive asks) */ lay(A: ArrayLike<number>, B: ArrayLike<number>): void; skin(A: ArrayLike<number>, B: ArrayLike<number>, out: Float32Array): void; ring(bone: number, a: V3, b: V3, dir: boolean): V3 }
const ROOT = -1, PARENT = Array.from({ length: 20 }, (_, i) => i < 4 || i === FORE || i === 16 ? ROOT : (i - 4) % 3 ? i - 1 : (i - 4) / 3);
type Q = [number, number, number, number];
const quat = (m: V3[]): Q => { // (the axes are the columns)
  const [a, b, c] = m, t = a[0] + b[1] + c[2]; let q: Q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(b[2] - c[1]) / s, (c[0] - a[2]) / s, (a[1] - b[0]) / s, s / 4]; }
  else if (a[0] > b[1] && a[0] > c[2]) { const s = Math.sqrt(1 + a[0] - b[1] - c[2]) * 2; q = [s / 4, (a[1] + b[0]) / s, (c[0] + a[2]) / s, (b[2] - c[1]) / s]; }
  else if (b[1] > c[2]) { const s = Math.sqrt(1 + b[1] - a[0] - c[2]) * 2; q = [(a[1] + b[0]) / s, s / 4, (b[2] + c[1]) / s, (c[0] - a[2]) / s]; }
  else { const s = Math.sqrt(1 + c[2] - a[0] - b[1]) * 2; q = [(c[0] + a[2]) / s, (b[2] + c[1]) / s, s / 4, (a[1] - b[0]) / s]; }
  return q;
};
const qmul = (a: Q, b: Q): Q => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qinv = (a: Q): Q => [-a[0], -a[1], -a[2], a[3]];
const qrot = (q: Q, v: V3): V3 => { const u: V3 = [q[0], q[1], q[2]], t = mul(cross(u, v), 2); return add(add(v, mul(t, q[3])), cross(u, t)); };
const qslerp = (a: Q, b: Q, t: number): Q => { let c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const f = c < 0 ? -1 : 1; c = Math.min(1, c * f); const w = Math.acos(c), s = Math.sin(w), x = s < 1e-4 ? 1 - t : Math.sin((1 - t) * w) / s, y = (s < 1e-4 ? t : Math.sin(t * w) / s) * f; return [0, 1, 2, 3].map((i) => a[i] * x + b[i] * y) as Q; };
/** one of a finished hand's own bones (boneOf's numbers), taken from the open hand to the flat one */
export function flatBone(id: RealHandsId, b: number[], finger: number, joint: number): number[] {
  const f = 4 + finger * 3 + (finger === 4 && !joint ? 1 : joint), A = frames(castBones(id, 'open'))[f], B = frames(castBones(id, 'flat'))[f];
  const way = (v: V3): V3 => { const l = A.m.map((a) => dot(v, a)); return add(add(mul(B.m[0], l[0]), mul(B.m[1], l[1])), mul(B.m[2], l[2])); };
  return [...add(B.o, way(sub([b[0], b[1], b[2]], A.o))), ...way([b[3], b[4], b[5]]), ...way([b[6], b[7], b[8]]), b[9]];
}
/** the open hand's skin `P` over the flat hand's bones: every point goes with the bones it lies on */
export function laidFlat(id: RealHandsId, P: ArrayLike<number>, n: number, skinN: number): Float32Array {
  const A = castBones(id, 'open'), FA = frames(A), FB = frames(castBones(id, 'flat')), own = WHEEL_CAST.own[id].move, B: number[] = [], w: number[] = [], out = new Float32Array(n * 3);
  for (let v = 0; v < n; v++) {
    const i = v * 3, p: V3 = [P[i], P[i + 1], P[i + 2]]; lies(A, own.charCodeAt(v) - 48, v < skinN, p, B, w); let s = 0; for (const x of w) s += x;
    B.forEach((c, j) => { const d = sub(p, FA[c].o), a = FA[c].m, b = FB[c]; for (let e = 0; e < 3; e++) out[i + e] += (w[j] / s) * (b.o[e] + b.m[0][e] * dot(d, a[0]) + b.m[1][e] * dot(d, a[1]) + b.m[2][e] * dot(d, a[2])); });
  }
  return out;
}
export function turning(id: HandsId, rim: RimKind, key: MoveKey, n: number, skinN: number): Turning {
  const A = castBones(id, rim), FA = frames(A), FB = frames(castBones(id, key)), qa = FA.map((f) => quat(f.m)), qb = FB.map((f) => quat(f.m)), own = WHEEL_CAST.own[HANDS[id].from ?? id as RealHandsId].move, l3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const rel = (F: typeof FA, q: Q[]) => F.map((f, i) => { const p = PARENT[i]; return p === ROOT ? { o: f.o, q: q[i] } : { o: qrot(qinv(q[p]), sub(f.o, F[p].o)), q: qmul(qinv(q[p]), q[i]) }; }), ra = rel(FA, qa), rb = rel(FB, qb);
  const o: V3[] = FA.map((f) => f.o), q: Q[] = [...qa], R = new Float32Array(20 * 9); let kk = 0, L: { from: Uint32Array; bone: Uint8Array; w: Float32Array; a: Float32Array; b: Float32Array } | null = null, ofA: ArrayLike<number> | null = null, ofB: ArrayLike<number> | null = null;
  const loc = (i: number, F: typeof FA, p: V3): V3 => { const d = sub(p, F[i].o), m = F[i].m; return [dot(d, m[0]), dot(d, m[1]), dot(d, m[2])]; };
  return {
    at(k) { kk = k; for (let i = 0; i < 20; i++) { const p = PARENT[i], x = l3(ra[i].o, rb[i].o, k), y = qslerp(ra[i].q, rb[i].q, k); o[i] = p === ROOT ? x : add(o[p], qrot(q[p], x)); q[i] = p === ROOT ? y : qmul(q[p], y); [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach((e, c) => { const v = qrot(q[i], e as V3); R[i * 9 + c] = v[0]; R[i * 9 + 3 + c] = v[1]; R[i * 9 + 6 + c] = v[2]; }); } },
    lay(PA, PB) {
      if (L && ofA === PA && ofB === PB) return;
      const from = new Uint32Array(n + 1), bone: number[] = [], ws: number[] = [], a: number[] = [], b: number[] = [], B: number[] = [], w: number[] = [];
      for (let v = 0; v < n; v++) { const i = v * 3, pa: V3 = [PA[i], PA[i + 1], PA[i + 2]], pb: V3 = [PB[i], PB[i + 1], PB[i + 2]]; lies(A, own.charCodeAt(v) - 48, v < skinN, pa, B, w); let s = 0; for (const x of w) s += x; B.forEach((c, j) => { bone.push(c); ws.push(w[j] / s); a.push(...loc(c, FA, pa)); b.push(...loc(c, FB, pb)); }); from[v + 1] = bone.length; }
      L = { from, bone: Uint8Array.from(bone), w: Float32Array.from(ws), a: Float32Array.from(a), b: Float32Array.from(b) }; ofA = PA; ofB = PB;
    },
    skin(PA, PB, out) {
      this.lay(PA, PB);
      const { from, bone, w, a, b } = L!;
      for (let v = 0; v < n; v++) { let x = 0, y = 0, z = 0; for (let j = from[v]; j < from[v + 1]; j++) { const c = bone[j], m = c * 9, i = j * 3, p = a[i] + (b[i] - a[i]) * kk, r = a[i + 1] + (b[i + 1] - a[i + 1]) * kk, s = a[i + 2] + (b[i + 2] - a[i + 2]) * kk, g = w[j], O = o[c]; x += g * (O[0] + R[m] * p + R[m + 1] * r + R[m + 2] * s); y += g * (O[1] + R[m + 3] * p + R[m + 4] * r + R[m + 5] * s); z += g * (O[2] + R[m + 6] * p + R[m + 7] * r + R[m + 8] * s); } const i = v * 3; out[i] = x; out[i + 1] = y; out[i + 2] = z; }
    },
    ring(c, a, b, dir) { const f = (F: typeof FA, p: V3) => dir ? [dot(p, F[c].m[0]), dot(p, F[c].m[1]), dot(p, F[c].m[2])] as V3 : loc(c, F, p), x = qrot(q[c], l3(f(FA, a), f(FB, b), kk)); return dir ? norm(x) : add(o[c], x); },
  };
}

/** the faces across the wrist, so that it can bend. A long thin one along the arm has its third point almost on the line between its two ends; the wheel at full lock bends the wrist, that point leaves the line, and the face turns over: a slit on the
 *  back of Danny's wrist on the thin rims (2026-12-28). Where two faces meet along such an edge they meet along the other diagonal instead: as many faces, and no point moves. `up`: how far up the arm a point lies (mm) */
export function supple(P: ArrayLike<number>, idx: ArrayLike<number>, last: number, up: (v: number) => number): number[] {
  const I = Array.from({ length: idx.length }, (_, i) => idx[i]), zone: number[] = [], v3 = (v: number): V3 => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const way = (a: number, b: number, c: number) => cross(sub(v3(b), v3(a)), sub(v3(c), v3(a))), angle = (at: number, a: number, b: number) => { const x = sub(v3(a), v3(at)), y = sub(v3(b), v3(at)); return Math.acos(Math.max(-1, Math.min(1, dot(x, y) / (Math.hypot(...x) * Math.hypot(...y) || 1)))); };
  for (let t = 0; t < last; t += 3) { const h = [0, 1, 2].map((k) => up(I[t + k])); if (Math.max(...h) > -16 && Math.min(...h) < 28) zone.push(t); }
  for (let round = 0; round < 8; round++) {
    const edge = new Map<number, number>(), done = new Set<number>(); let n = 0; for (const t of zone) for (let e = 0; e < 3; e++) edge.set(I[t + e] * 65536 + I[t + (e + 1) % 3], t);
    for (const t of zone) for (let e = 0; e < 3 && !done.has(t); e++) {
      const a = I[t + e], b = I[t + (e + 1) % 3], c = I[t + (e + 2) % 3], s = edge.get(b * 65536 + a); if (s === undefined || done.has(s)) continue; const d = [I[s], I[s + 1], I[s + 2]].find((v) => v !== a && v !== b)!;
      if (d === c || edge.has(c * 65536 + d) || edge.has(d * 65536 + c) || angle(c, a, b) + angle(d, a, b) < Math.PI + 0.35) continue;
      const A = way(a, b, c), B = way(b, a, d), m: V3 = [A[0] + B[0], A[1] + B[1], A[2] + B[2]], x = way(a, d, c), y = way(d, b, c), l = Math.hypot(...m); if (dot(x, m) < 0.5 * Math.hypot(...x) * l || dot(y, m) < 0.5 * Math.hypot(...y) * l) continue;
      I[t] = a; I[t + 1] = d; I[t + 2] = c; I[s] = d; I[s + 1] = b; I[s + 2] = c; done.add(t); done.add(s); n++;
    }
    if (!n) break;
  }
  return I;
}

/** what `unfold` moved lies no deeper in the rim than it did */
function offAgain(was: Float32Array, P: Float32Array, n: number, rim: Rim) {
  const e = 0.05;
  for (let i = 0; i < n * 3; i += 3) {
    if (P[i] === was[i] && P[i + 1] === was[i + 1] && P[i + 2] === was[i + 2]) continue;
    const least = Math.min(-0.2, rim(was[i], was[i + 1], was[i + 2]));
    for (let k = 0; k < 3; k++) { const [x, y, z] = [P[i], P[i + 1], P[i + 2]], d = rim(x, y, z), m = least - d; if (m < 0.01) break; const gx = rim(x + e, y, z) - d, gy = rim(x, y + e, z) - d, gz = rim(x, y, z + e) - d, l = Math.hypot(gx, gy, gz) || 1; P[i] += (gx / l) * m; P[i + 1] += (gy / l) * m; P[i + 2] += (gz / l) * m; }
  }
}

const lin = (h: number) => [h >> 16, (h >> 8) & 255, h & 255].map((x) => { const c = x / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
/** the skin's look for this person: the finished hand's, the palm's own tone in it (as a share of the back's, which is the material's) */
export function castLook(look: Float32Array, palm: Float32Array, skin: number, palmTone: number, n: number): Float32Array {
  const L = Float32Array.from(look), a = lin(skin), b = lin(palmTone), r = b.map((x, i) => x / a[i]);
  for (let v = 0; v < n; v++) for (let i = 0; i < 3; i++) L[v * 6 + i] *= 1 + (r[i] - 1) * palm[v];
  return L;
}
export interface CastPoints extends HandPoints { /** how palm-side each point is (0 the back .. 1) */ palm: Float32Array }

const heldCache = new Map<string, CastPoints>(), moveCache = new Map<CastHandsId, CastPoints & { places: Record<string, Float32Array> }>();
export function castHeldHand(id: CastHandsId, rim: RimKind): CastPoints {
  const k = id + rim, hit = heldCache.get(k); if (hit) return hit;
  const from = HANDS[id].from!, G = heldHand(from, rim), C = worn(id, ownIn(from, rim, G), castBones(from, rim, true), castBones(id, rim, true), G, G.pos, G.nrm!, rimSeen(from, rim), rimSeen(id, rim), HEEL[rim]);
  const look = eased(castBones(id, rim, true), G, C.P, C.N, rimSeen(id, rim));
  const was = C.P.slice(0, G.skin * 3); unfold(C.P, C.N, G.idx, G.skinIdx, G.skin); offAgain(was, C.P, G.skin, rimSeen(id, rim));
  const out: CastPoints = { ...G, pos: C.P, nrm: C.N, look, palm: C.palm }; heldCache.clear(); heldCache.set(k, out); return out;   // (one driver at a time)
}
/** the moving hand; each of its places is made when it is first asked for */
export function castMovingHand(id: CastHandsId): CastPoints & { places: Record<string, Float32Array> } {
  const hit = moveCache.get(id); if (hit) return hit;
  const from = HANDS[id].from!, G = movingHand(from), own = ownIn(from, 'move', G), places = {} as Record<string, Float32Array>, made = new Map<string, ReturnType<typeof worn>>();
  // (cut one at a time in quiet moments once the arms are up, so the first wave of a drive finds them ready: `ahead`)
  const at = (k: string) => { let C = made.get(k); if (!C) { const P = G.places[k], rim = (['shared', 'scarlatta', 'thin', 'halo'] as string[]).includes(k) ? k as RimKind : null; made.set(k, C = worn(id, own, castBones(from, k as MoveKey), castBones(id, k as MoveKey), G, P, faces(P, G.idx, G.n), ...((rim ? [rimSeen(from, rim), rimSeen(id, rim), HEEL[rim]] : []) as [Rim?, Rim?, number?]))); } return C; };
  for (const k of Object.keys(G.places)) Object.defineProperty(places, k, { enumerable: true, get: () => at(k).P });
  const out = { ...G, places, get palm() { return (made.values().next().value ?? at('shared')).palm; }, get pos() { return at('relaxed').P; } } as CastPoints & { places: Record<string, Float32Array> }; moveCache.clear(); moveCache.set(id, out); return out;
}

/** the places a drive will ask for, one every quarter second from now (the menu's quiet moments; what is left when a drive starts or goes on is
 *  cut first, behind its cover: arms.ts `ready`); returns how to call it off */
export function ahead(id: CastHandsId, rim: RimKind): () => void {
  const todo = ['shared', rim, 'relaxed', 'loose', 'open', 'flat']; let timer: ReturnType<typeof setTimeout> | undefined;
  const next = () => { const k = todo.shift(); if (!k || !moveCache.has(id)) return; void castMovingHand(id).places[k]; again(); }, again = () => { timer = setTimeout(next, 250); (timer as { unref?: () => void }).unref?.(); };
  again(); return () => clearTimeout(timer);
}

/** what arms.ts asks of a held hand besides its skin: its frame, its knuckles, its bones and the forearm's outline, that one carried over ring by ring */
const heldInfo = new Map<string, Held>();
export function castHeld(id: CastHandsId, rim: RimKind): Held {
  const k = id + rim, hit = heldInfo.get(k); if (hit) return hit;
  const from = HANDS[id].from!, H = heldOf(from, rim), g = WHEEL_CAST.grip[id][rim], A = castBones(from, rim, true), B = castBones(id, rim, true), F = fleshOf(from, id, A, B);
  const arm = H.arm.map((r) => r.map((p): V3 => { const M = F.fore(dot(p, A.fd)), q = sub(p, M.a); return [0, 1, 2].map((i) => M.t[i] + M.m[i * 3] * q[0] + M.m[i * 3 + 1] * q[1] + M.m[i * 3 + 2] * q[2]) as V3; }));
  const out: Held = { ...H, o: g.o, ax: g.ax, fd: g.fd, kn: B.mcp, bone: Array.from({ length: 9 }, (_, n) => castBone(B, n % 5, n > 4 ? 1 : 0)), arm }; heldInfo.set(k, out); return out;
}
/** a finger's first bone (`joint` 1: its second; the thumb's is the one past its knuckle): where it starts, its way, its back, its length */
export const castBone = (b: Bones, finger: number, joint: number): number[] => { const g = b.digits[finger], k = finger === 4 || joint ? 1 : 0; return [...g.joints[k], ...g.dirs[k], ...g.dorsal[k], len(sub(g.joints[k + 1], g.joints[k]))]; };
export const castRound = (id: CastHandsId, finger: number, joint = 0) => WHEEL_CAST.round[id]?.[`${finger}${joint ? 'b' : ''}`] ?? [];
