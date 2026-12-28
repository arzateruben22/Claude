// The realistic hand of the first versions (hands-sdf.ts), made so it can move: one skin per person, meshed once with the hand
// open, then laid over the bones of any pose. Luna's and Chad's are the two finished ones, and everybody a player can be has
// their own cut from them (owner, 2026-12-23: "let's give everyone fixed hands"), at the wheel (hands-wheel.ts, blocky/arms.ts) and
// on foot; every build is data (blocky/real-hands.ts).
//
//   makeHand(shape, h)            a hand of that build (HandShape), its skin's cells about h mm: { rest, mesh, ... }. Cached
//   posed(hand, spec)             the bones of a pose given as joint angles (PoseSpec): RELAXED, OPEN, LOOSE below, or your own
//   gripped(hand, rim, how)       the bones of the hand closed round a rim (any section, any curve: rimOf)
//   mixed(hand, a, b, t)          the bones part way between two poses
//   skinned(hand, bones, rim?)    the skin on those bones: { pos, nrm, shade }, one place per vertex of hand.mesh, same triangles
//   nailsOf(hand, bones, ...)     the five nail plates; ringOf(...) in hands-rings.ts sits on any of the bones
//
// Everything is in millimetres in the hand's own frame H: the origin at the wrist, x toward the thumb, y out of the back of the
// hand, z up the arm (the fingers run toward -z). Seen in the game's right-handed space that is a LEFT hand; the right one is
// its mirror image (x -> -x, triangles turned).
//
// How a pose keeps its flesh: the vertices ride the bones (smooth weights), then each is put back on the true surface of the
// posed anatomy with a few Newton steps, against its own finger and the palm only, so fingers pressed together keep a skin each
// and the pads lie flat on what they hold. Knuckles, tendons and creases are where the bent hand has them.
import { Bones, Digit, Dims, Field, V3, add, cross, dims, dot, flesh, len, lerp3, madd, mul, norm, perp, rot, sub, G_FINGER, G_PALM, G_THUMB, POSE } from './hands-sdf';
import { meshField, Box } from './hands-mesh';

const DEG = Math.PI / 180;
/** a hand's build (blocky/real-hands.ts has the same shape as data) */
export interface HandShape { length: number; breadth: number; depth: number; finger: number; taper: number; /** the fingers' and the thumb's length against the palm's, and the wrist's width against its breadth (1) */ reach?: number; wrist?: number; /** the forearm's width above the wrist against a man's at that wrist (1) */ fore?: number; nail: { length: number; width: number; free: number }; tendon: number; vein: number; fold: number }

export function dimsOf(s: HandShape): Dims & { nailW: number[] } {
  const m = dims('m'), L = s.length, FL = L * (s.reach ?? 1), WR = s.wrist ?? 1, W = s.breadth, D = s.depth, F = W * s.finger, FD = D * (0.5 + 0.5 * s.finger), tp = [1, (1 + s.taper) / 2, s.taper];
  return {
    len: m.len.map((a) => a.map((x) => x * FL)), halfW: m.halfW.map((a) => a.map((x, k) => x * F * tp[k])),
    dors: m.dors.map((a) => a.map((x, k) => x * FD * tp[k])), palm: m.palm.map((a) => a.map((x, k) => x * FD * tp[k])),
    mc: m.mc.map((x) => x * L), spread: m.spread.map((x) => x * (0.35 + 0.65 * W)), prox: m.prox.map((x) => x * L), arch: m.arch.map((x) => x * W),
    knuckle: m.knuckle.map((x) => x * W * (0.8 + 0.2 * s.tendon)), fan: m.fan,
    thumb: { len: m.thumb.len.map((x, k) => x * (k ? (L + FL) / 2 : L)), halfW: m.thumb.halfW.map((x, k) => x * F * tp[k]), dors: m.thumb.dors.map((x, k) => x * FD * tp[k]), palm: m.thumb.palm.map((x, k) => x * FD * tp[k]) },
    wrist: [m.wrist[0] * W * WR, m.wrist[1] * D * (0.5 + 0.5 * WR)], carpus: m.carpus * L, foreLen: m.foreLen * L, upperLen: m.upperLen * L, tendon: m.tendon * (0.5 + 0.5 * s.tendon) * W,
    nail: m.nail.map((x) => x * s.nail.length), nailFree: s.nail.free,
    foreK: s.fore ? 4 : 16,
    forearm: m.forearm.map(([a, b], i) => { const k = (WR + (1 - WR) * i / 4) * (s.fore ?? 1); return [a * W * k, b * D * k] as [number, number]; }),
    nailW: [...[11.0, 11.6, 10.8, 9.2].map((x) => x * F * tp[2] * s.nail.width), m.thumb.halfW[2] * F * tp[2] * 2 * 0.74],   // (the thumb's: well inside its own width)
  };
}

// ------------------------------------------------------------------------------------------------ poses
/** one finger's bends (degrees): the knuckle, the middle joint, the last one, and how far it is spread toward the thumb */
export type Flex = [number, number, number, number];
export interface PoseSpec {
  fingers: [Flex, Flex, Flex, Flex];
  /** the thumb: which way its metacarpal runs and its nail side faces (H), and how far its two joints bend */
  thumb: { dir: V3; up: V3; mcp: number; ip: number };
  /** how far the palm is cupped (0 flat, 1 as in a grip); the hand's bend at the wrist: up (+) or down, and toward the thumb (+) */
  cup: number; bend?: number; side?: number;
}
/** hanging, or lying on something: every finger a little more bent than the one before it */
export const RELAXED: PoseSpec = { fingers: [[20, 26, 12, 2], [25, 31, 15, 0], [29, 35, 17, -1], [31, 36, 18, -4]], thumb: { dir: [0.5, -0.3, -0.81], up: [0.62, 0.72, 0.1], mcp: 14, ip: 16 }, cup: 0.35 };
/** open, as in a wave: straight but not stiff */
export const OPEN: PoseSpec = { fingers: [[2, 9, 5, 7], [0, 8, 5, 1], [3, 10, 6, -5], [6, 14, 8, -12]], thumb: { dir: [0.76, -0.14, -0.63], up: [0.5, 0.85, 0.12], mcp: 8, ip: 4 }, cup: 0.05 };
/** a loose fist: held up to read a watch */
/** a push: the palm flat, the four fingers side by side, the thumb out beside them */
export const FLAT: PoseSpec = { fingers: [[0, 4, 3, -7], [-1, 4, 3, -1], [0, 5, 3, 4], [1, 6, 4, 8]], thumb: { dir: [0.66, -0.18, -0.73], up: [0.55, 0.8, 0.12], mcp: 8, ip: 4 }, cup: 0 };
export const LOOSE: PoseSpec = { fingers: [[48, 62, 34, 1], [56, 68, 38, 0], [62, 70, 40, -1], [66, 68, 38, -3]], thumb: { dir: [0.42, -0.52, -0.75], up: [0.75, 0.6, 0.05], mcp: 22, ip: 26 }, cup: 0.6 };
/** the skin is made in this one: fingers apart, every joint a little bent, so no pose is far from it */
const REST: PoseSpec = { fingers: [[22, 32, 22, 9], [22, 32, 22, 2], [22, 32, 22, -5], [22, 32, 22, -13]], thumb: { dir: [0.7, -0.24, -0.68], up: [0.56, 0.8, 0.1], mcp: 14, ip: 16 }, cup: 0.25 };

export type D2 = ReturnType<typeof dimsOf>;
const NAMES = ['index', 'middle', 'ring', 'little', 'thumb'];
const digit = (d: D2, i: number, joints: V3[], dirs: V3[], dorsal: V3[], flex: number[]): Digit => {
  const t = i === 4;
  return { name: NAMES[i], joints, dirs, dorsal, flexAxis: norm(cross(dirs[1], dorsal[1])), halfW: t ? d.thumb.halfW : d.halfW[i], dors: t ? d.thumb.dors : d.dors[i], palm: t ? d.thumb.palm : d.palm[i], flex, nail: { len: (t ? d.thumb.len[2] : d.len[i][2]) * d.nail[i], width: d.nailW[i], free: d.nailFree } };
};
const R0: V3 = [1, 0, 0], N0: V3 = [0, 1, 0], P0: V3 = [0, 0, 1];

export function bonesOf(d: D2, fem: number, s: PoseSpec): Bones {
  const M0: V3[] = [], B0: V3[] = [];
  for (let i = 0; i < 4; i++) { const m: V3 = [d.spread[i] - d.spread[1], d.arch[i] * (0.5 + 0.5 * s.cup), d.prox[i]]; M0.push(m); B0.push(madd(m, rot(P0, N0, -d.fan[i] * DEG), d.mc[i])); }
  const bm = lerp3(B0[1], B0[2], 0.5), shift = sub([0, 7.5 * fem, -d.carpus], bm), O = shift;
  const base = B0.map((p) => add(p, shift)), cup = [8, 4, 10, 18], mcp: V3[] = [], Nk: V3[] = [], digits: Digit[] = [];
  for (let i = 0; i < 4; i++) {
    // (the palm cups: the outer metacarpals drop, each about the knuckles' own line)
    const M = add(base[i], rot(sub(add(M0[i], shift), base[i]), R0, -cup[i] * 0.5 * s.cup * DEG)), m = norm(sub(M, base[i])), Ni = perp(rot(N0, R0, -cup[i] * 0.5 * s.cup * DEG), m), [f0, f1, f2, sp] = s.fingers[i];
    let dir = rot(m, Ni, -sp * DEG), n: V3 = Ni; const ax = norm(cross(dir, mul(n, -1))), J: V3[] = [M], dirs: V3[] = [], dor: V3[] = [];
    [f0, f1, f2].forEach((a, k) => { dir = rot(dir, ax, a * DEG); n = rot(n, ax, a * DEG); J.push(madd(J[k], dir, d.len[i][k])); dirs.push(dir); dor.push(n); });
    mcp.push(M); Nk.push(Ni); digits.push(digit(d, i, J, dirs, dor, [f0, f1, f2]));
  }
  const cmc = add(base[0], [5 * fem, -14 * fem, 13 * fem]), t = s.thumb;
  let dir = norm(t.dir), n = perp(t.up, dir); const ax = norm(cross(dir, mul(n, -1))), J: V3[] = [cmc], dirs: V3[] = [], dor: V3[] = [];
  [0, t.mcp, t.ip].forEach((a, k) => { dir = rot(dir, ax, a * DEG); n = rot(n, ax, a * DEG); J.push(madd(J[k], dir, d.thumb.len[k])); dirs.push(dir); dor.push(n); });
  digits.push(digit(d, 4, J, dirs, dor, [0, t.mcp, t.ip]));
  // (the arm as the hand sees it: bent up at the wrist, the arm drops)
  const fd = rot(rot(P0, R0, (s.bend ?? 0) * DEG), N0, (s.side ?? 0) * DEG), fu = perp(N0, fd);
  return { d, fem, base, mcp, Nk, digits, O, P: P0, R: R0, N: N0, baseMid: lerp3(base[1], base[2], 0.5), wrist: [0, 0, 0], fd, fu, fl: norm(cross(fu, fd)) };
}

const slerp = (a: V3, b: V3, t: number): V3 => { const c = Math.max(-1, Math.min(1, dot(a, b))), w = Math.acos(c); if (w < 1e-3) return norm(lerp3(a, b, t)); const s = Math.sin(w); return norm(add(mul(a, Math.sin((1 - t) * w) / s), mul(b, Math.sin(t * w) / s))); };
/** part way between two poses: every bone turns the short way and keeps its length */
export function mixed(a: Bones, b: Bones, t: number): Bones {
  const base = a.base.map((p, i) => lerp3(p, b.base[i], t)), mcp: V3[] = [], Nk: V3[] = [];
  const digits = a.digits.map((g, i) => {
    const h = b.digits[i], th = i === 4; let J: V3;
    if (th) J = lerp3(g.joints[0], h.joints[0], t);
    else { const m = slerp(norm(sub(a.mcp[i], a.base[i])), norm(sub(b.mcp[i], b.base[i])), t); J = madd(base[i], m, a.d.mc[i]); mcp.push(J); Nk.push(perp(slerp(a.Nk[i], b.Nk[i], t), m)); }
    const joints = [J], dirs: V3[] = [], dorsal: V3[] = [];
    for (let k = 0; k < 3; k++) { const dir = slerp(g.dirs[k], h.dirs[k], t); dirs.push(dir); dorsal.push(perp(slerp(g.dorsal[k], h.dorsal[k], t), dir)); joints.push(madd(joints[k], dir, len(sub(g.joints[k + 1], g.joints[k])))); }
    return { ...g, joints, dirs, dorsal, flexAxis: norm(lerp3(g.flexAxis, h.flexAxis, t)), flex: g.flex.map((f, k) => f + (h.flex[k] - f) * t) };
  });
  const fd = slerp(a.fd, b.fd, t), fu = perp(slerp(a.fu, b.fu, t), fd);
  return { ...a, base, mcp, Nk, digits, O: lerp3(a.O, b.O, t), baseMid: lerp3(base[1], base[2], 0.5), wrist: lerp3(a.wrist, b.wrist, t), fd, fu, fl: norm(cross(fu, fd)) };
}

/** the anatomy over a pose's bones, as a field in H */
export function fieldOf(b: Bones, rim?: (x: number, y: number, z: number) => number, cut = 1e4, steady = true): Field {
  const f = new Field(); f.kFF = POSE.kFF; f.kWeb = POSE.kWeb; f.kThumb = POSE.web.kThumb + 2; f.steady = steady; f.oval = true; f.bony = Math.min(1, b.d.tendon / 2.2); f.rim = !!rim; if (rim) f.rimD = rim;
  flesh(f, b);
  const c = madd(b.wrist, b.fd, cut); f.cap = [c[0], c[1], c[2], b.fd[0], b.fd[1], b.fd[2]]; f.finalize();
  return f;
}

// ------------------------------------------------------------------------------------------------ the skin
/** how far up the arm the hand's own skin goes (mm): under a cuff, or into the forearm's (armSkin) */
export const CUT = 46;
export interface HandMesh {
  n: number; pos: Float32Array; nrm: Float32Array; idx: Uint32Array;
  /** which digit a vertex belongs to (0..3, 4 the thumb; 5 the palm) and the primitives its surface is made of */
  own: Uint8Array; act: Int32Array[];
  /** up to 5 bones a vertex: bone, weight */
  bone: Uint8Array; w: Float32Array;
  /** twice the triangles round a vertex; 0 on the open edge at the arm */
  ring: Uint16Array;
  /** what the skin is there, the same in every pose: redness, how much palm (0 back .. 1 palm), how far up the arm (mm) */
  red: Float32Array; palmar: Float32Array; along: Float32Array;
  /** the nearest joint's folds: mm along the finger from it, mm across, how strong (0 none), 0 a finger's joint, 1 a knuckle, 2 the wrist */
  fold: Float32Array;
}
export interface LiveHand { shape: HandShape; d: D2; fem: number; rest: Bones; mesh: HandMesh; h: number; ms: number }

interface Fr { o: V3; m: V3[] }
const NB = 20, FORE = 19;   // 0..3 metacarpals, 4..15 the fingers' bones, 16..18 the thumb's, 19 the forearm
export function frames(b: Bones): Fr[] {
  const f = (o: V3, x: V3, up: V3): Fr => { const y = perp(up, x); return { o, m: [x, y, cross(x, y)] }; }, out: Fr[] = [];
  for (let i = 0; i < 4; i++) out.push(f(b.base[i], norm(sub(b.mcp[i], b.base[i])), b.Nk[i]));
  for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) out.push(f(b.digits[i].joints[k], b.digits[i].dirs[k], b.digits[i].dorsal[k]));
  out.push(f(b.wrist, b.fd, b.fu));
  return out;
}
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const segD = (p: V3, a: V3, b: V3) => { const ab = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / dot(ab, ab))); return len(sub(p, madd(a, ab, t))); };

/** how much of the light reaches each place (1 open .. 0.42 deep between fingers) */
function shadeOf(M: HandMesh, f: Field, pos: Float32Array, nrm: Float32Array, rim?: (x: number, y: number, z: number) => number) {
  const n = M.n, sh = new Float32Array(n);
  // (what can darken it: its own digit, its neighbours, the palm's big forms; the tendons and knuckles are too small to)
  const lists = [0, 1, 2, 3, 4, 5].map((o) => { const l: number[] = []; for (let i = 0; i < f.n; i++) { const g = f.group[i], t = f.tag[i]; if (g === G_PALM ? t < 50 && !(t >= 20 && t < 24) && t !== 41 && t !== 45 && t !== 46 && t !== 47 : o === 5 ? t < 110 : g === G_THUMB ? o === 4 || o === 0 : o === 4 ? g === G_FINGER : Math.abs(g - G_FINGER - o) < 2) l.push(i); } return Int32Array.from(l); });
  for (let v = 0; v < n; v++) {
    const L = lists[M.own[v]]; let occ = 0, w = 1; for (const s of [2.5, 6, 13]) { const x = pos[v * 3] + nrm[v * 3] * s, y = pos[v * 3 + 1] + nrm[v * 3 + 1] * s, z = pos[v * 3 + 2] + nrm[v * 3 + 2] * s; let q = f.free(x, y, z, L, L.length); if (rim) q = Math.min(q, rim(x, y, z)); occ += w * Math.max(0, (s - q) / s); w *= 0.6; }
    sh[v] = Math.max(0.42, 1 - occ * 0.55);
  }
  // (relaxed over the skin: a vertex that fell into a crease of its own is a dark speck from the seat)
  const I = M.idx, sum = new Float32Array(n), cnt = new Uint16Array(n);
  for (let pass = 0; pass < 2; pass++) { sum.fill(0); cnt.fill(0); for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { const a = I[t + e], c = I[t + (e + 1) % 3]; sum[a] += sh[c]; cnt[a]++; sum[c] += sh[a]; cnt[c]++; } for (let v = 0; v < n; v++) if (cnt[v]) sh[v] = 0.45 * sh[v] + 0.55 * sum[v] / cnt[v]; }
  return sh;
}

/** the anatomy's surface as triangles, open where the arm goes on */
function carve(f: Field, fem: number, h: number, cut = CUT, fd: V3 = P0) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const s of f.bounds()) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], s.c[i] - s.r); hi[i] = Math.max(hi[i], s.c[i] + s.r); }
  hi[2] = Math.min(hi[2], cut * fd[2] + 45 * fem * Math.hypot(fd[0], fd[1])); const half = 60 * fem + cut; lo[0] = Math.max(lo[0], -half); hi[0] = Math.min(hi[0], half + 40); lo[1] = Math.max(lo[1], -half); hi[1] = Math.min(hi[1], half);
  const pad = 2 * h + 1; for (let i = 0; i < 3; i++) { lo[i] -= pad; hi[i] += pad; }
  const box: Box = { o: [lo[0], lo[1], lo[2]], ax: R0, ay: N0, az: P0, nx: Math.ceil((hi[0] - lo[0]) / h), ny: Math.ceil((hi[1] - lo[1]) / h), nz: Math.ceil((hi[2] - lo[2]) / h) };
  const m = meshField(f, box, h), nAll = m.stats.verts;
  // (the flat cut across the arm is never seen: its triangles go, and the vertices nothing uses with them)
  const keep = new Int32Array(nAll).fill(-1), idx: number[] = []; let n = 0;
  const cutAt = (v: number) => m.pos[v * 3] * fd[0] + m.pos[v * 3 + 1] * fd[1] + m.pos[v * 3 + 2] * fd[2] > cut - 0.5 && m.nrm[v * 3] * fd[0] + m.nrm[v * 3 + 1] * fd[1] + m.nrm[v * 3 + 2] * fd[2] > 0.7;
  for (let t = 0; t < m.idx.length; t += 3) { const q = [m.idx[t], m.idx[t + 1], m.idx[t + 2]]; if (q.some(cutAt)) continue; for (const v of q) { if (keep[v] < 0) keep[v] = n++; idx.push(keep[v]); } }
  return { m, nAll, keep, idx, n };
}
/** what the skin is at a place on a pose's hand: how red, how much palm, and the nearest joint's folds (HandMesh) */
function skinAt(b: Bones, fem: number) {
  const joints: { p: V3; ax: V3; up: V3; r: number; s: number; kind: number }[] = [];
  b.digits.forEach((g, gi) => { for (let k = gi === 4 ? 1 : 0; k < 3; k++) joints.push({ p: g.joints[k], ax: norm(add(k ? g.dirs[k - 1] : gi < 4 ? norm(sub(b.mcp[gi], b.base[gi])) : g.dirs[0], g.dirs[k])), up: norm(add(k ? g.dorsal[k - 1] : N0, g.dorsal[k])), r: g.halfW[k] + 4, s: gi === 4 ? (k === 2 ? 0.45 : 0.1) : k === 1 ? 1 : k === 2 ? 0.75 : 0.45, kind: k === 0 || (gi === 4 && k === 1) ? 1 : 0 }); });
  const tips = b.digits.map((g) => g.joints[3]);
  return (p: V3, nn: V3) => {
    // ---- what it is made of
    let bd = 1e9, up: V3 = N0; b.digits.forEach((q, qi) => { for (let k = qi === 4 ? 1 : 0; k < 3; k++) { const e = segD(p, q.joints[k], q.joints[k + 1]); if (e < bd) { bd = e; up = q.dorsal[k]; } } });
    const onF = 1 - sm(9, 13, bd), ud = norm(lerp3(N0, up, onF)); const pal = sm(0.05, 0.75, -dot(nn, ud));
    const g3 = (q: V3, s: number) => Math.exp(-(len(sub(p, q)) ** 2) / (s * s)); let r = pal * onF * 0.3;
    for (let i = 0; i < 4; i++) { const q = b.digits[i]; r = Math.max(r, g3(madd(b.mcp[i], b.Nk[i], 6 * fem), 9 * fem) * 0.5, g3(madd(q.joints[1], q.dorsal[1], 4 * fem), 7 * fem) * 0.45 * (1 - pal), g3(madd(q.joints[2], q.dorsal[2], 3 * fem), 5.5 * fem) * 0.35 * (1 - pal)); }
    for (const t of tips) r = Math.max(r, g3(t, 9 * fem) * 0.6); r = Math.max(r, g3(madd(b.digits[4].joints[2], b.digits[4].dorsal[2], 4), 6.5 * fem) * 0.4 * (1 - pal)); 
    let best = 1e9, fold = [0, 0, 0, 0];
    for (const q of joints) {
      const e = sub(p, q.p), x = dot(e, q.ax); if (Math.abs(x) > 11) continue;
      const y = dot(e, cross(q.ax, q.up)), z = dot(e, q.up); if (Math.hypot(y, z) > q.r + 3 || Math.abs(x) >= best) continue;
      best = Math.abs(x); fold = [x, y, q.s * Math.max(0, Math.min(1, dot(nn, q.up) * 1.6 + 0.2)), q.kind];
    }
    return { red: r, palmar: pal, fold };
  };
}
/** where the skin meets the leather its outline is evened: a surface cut that sharply off a grid comes out in small teeth */
function evenEdge(pos: Float32Array, idx: ArrayLike<number>, n: number, rim: (x: number, y: number, z: number) => number) {
  const near = new Uint8Array(n); for (let v = 0; v < n; v++) near[v] = +(rim(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]) < 3.2);
  const s = new Float32Array(n * 3), c = new Uint16Array(n);
  for (const k of [0.55, -0.35, 0.55, -0.35, 0.5, -0.3, 0.5]) { // (out and in by turns: the teeth go, the round stays)
    s.fill(0); c.fill(0); for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = idx[t + e], b = idx[t + (e + 1) % 3]; if (near[a]) { for (let i = 0; i < 3; i++) s[a * 3 + i] += pos[b * 3 + i]; c[a]++; } }
    for (let v = 0; v < n; v++) if (near[v] && c[v] > 2) for (let i = 0; i < 3; i++) pos[v * 3 + i] += k * (s[v * 3 + i] / c[v] - pos[v * 3 + i]);
  }
}
/** a pose's hand cut straight from its own anatomy: the best skin there is, for a pose that is held (the grip) and made ahead of time */
export function carved(hand: LiveHand, b: Bones, rim?: (x: number, y: number, z: number) => number, h = 1.6, cut = CUT): { mesh: HandMesh; shade: Float32Array } {
  const f = fieldOf(b, rim, cut, false), { m, nAll, keep, idx, n } = carve(f, hand.fem, h, cut, b.fd), what = skinAt(b, hand.fem);
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), own = new Uint8Array(n), red = new Float32Array(n), palmar = new Float32Array(n), along = new Float32Array(n), fold = new Float32Array(n * 4);
  for (let v0 = 0; v0 < nAll; v0++) {
    const v = keep[v0]; if (v < 0) continue; const p: V3 = [m.pos[v0 * 3], m.pos[v0 * 3 + 1], m.pos[v0 * 3 + 2]], nn: V3 = [m.nrm[v0 * 3], m.nrm[v0 * 3 + 1], m.nrm[v0 * 3 + 2]];
    pos.set(p, v * 3); nrm.set(nn, v * 3); along[v] = dot(p, b.fd); let gi = 5, gd = f.groupDist(G_PALM, p[0], p[1], p[2]); for (let i = 0; i < 5; i++) { const q = f.groupDist(i === 4 ? G_THUMB : G_FINGER + i, p[0], p[1], p[2]); if (q < gd) { gd = q; gi = i; } } own[v] = gi;
    const q = what(p, nn); red[v] = q.red; palmar[v] = q.palmar; fold.set(q.fold, v * 4);
  }
  if (rim) evenEdge(pos, idx, n, rim);
  const mesh: HandMesh = { n, pos, nrm, idx: Uint32Array.from(idx), own, act: [], bone: new Uint8Array(0), w: new Float32Array(0), ring: new Uint16Array(0), red, palmar, along, fold };
  return { mesh, shade: shadeOf(mesh, f, pos, nrm, rim) };
}

const made = new Map<string, LiveHand>();
export function makeHand(shape: HandShape, h = 2.6): LiveHand {
  const key = JSON.stringify([shape, h]), hit = made.get(key); if (hit) return hit;
  const t0 = performance.now(), d = dimsOf(shape), fem = (shape.breadth + shape.depth) / 2, rest = bonesOf(d, fem, REST), f = fieldOf(rest, undefined, CUT);
  const { m, nAll, keep, idx, n } = carve(f, fem, h);
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), own = new Uint8Array(n), act: Int32Array[] = new Array(n), W = new Float32Array(n * NB);
  const red = new Float32Array(n), palmar = new Float32Array(n), along = new Float32Array(n), fold = new Float32Array(n * 4);
  const what = skinAt(rest, fem);
  for (let v0 = 0; v0 < nAll; v0++) {
    const v = keep[v0]; if (v < 0) continue;
    const p: V3 = [m.pos[v0 * 3], m.pos[v0 * 3 + 1], m.pos[v0 * 3 + 2]], nn: V3 = [m.nrm[v0 * 3], m.nrm[v0 * 3 + 1], m.nrm[v0 * 3 + 2]];
    pos.set(p, v * 3); nrm.set(nn, v * 3); along[v] = p[2];
    // ---- whose it is
    const dp = f.groupDist(G_PALM, p[0], p[1], p[2]); let gi = 5, gd = 1e9;
    for (let i = 0; i < 5; i++) { const q = f.groupDist(i === 4 ? G_THUMB : G_FINGER + i, p[0], p[1], p[2]); if (q < gd) { gd = q; gi = i; } }
    const share = sm(-5, 5, dp - gd); own[v] = dp < gd ? 5 : gi;
    // the primitives that can shape its surface: near it, the palm's and its own digit's
    // (round the thumb's root the big forms move against each other from pose to pose: there all of them count)
    { const g0 = gi === 4 ? G_THUMB : G_FINGER + gi, a0 = m.act[m.vblock[v0]]!, root = gi === 4 || dp < gd, l: number[] = []; for (let i = 0; i < f.n; i++) { const g = f.group[i], t = f.tag[i]; if ((g === G_PALM && (a0.includes(i) || root) || g === g0) && (f.prim(i, p[0], p[1], p[2]) < Math.max(f.k[i], g === G_PALM ? 0 : 4) + 4 || (root && p[2] < 6 && (t < 24 || (t >= 30 && t < 40) || t === 60 || t === 48) && f.prim(i, p[0], p[1], p[2]) < 34 * fem))) l.push(i); } act[v] = Int32Array.from(l); }
    // ---- the bones it rides
    const o = v * NB, fw = sm(-14, 24, p[2]);
    let sum = 0; const mw = [0, 0, 0, 0]; for (let i = 0; i < 4; i++) { const q = segD(p, rest.base[i], rest.mcp[i]); mw[i] = 1 / (q * q * q + 40); sum += mw[i]; }
    const g = rest.digits[gi], j = (k: number, r: number) => { const pd = k ? g.dirs[k - 1] : norm(sub(rest.mcp[Math.min(3, gi)], rest.base[Math.min(3, gi)])); return sm(-r, r, dot(sub(p, g.joints[k]), norm(add(pd, g.dirs[k])))); };
    if (gi < 4) {
      const s0 = share * j(0, 8), s1 = j(1, 4.5), s2 = j(2, 3.8);
      for (let i = 0; i < 4; i++) W[o + i] += (mw[i] / sum) * (1 - share); W[o + gi] += share - s0;
      W[o + 4 + gi * 3] += s0 * (1 - s1); W[o + 5 + gi * 3] += s0 * s1 * (1 - s2); W[o + 6 + gi * 3] += s0 * s1 * s2;
    } else {
      const s1 = j(1, 7), s2 = j(2, 5);
      for (let i = 0; i < 4; i++) W[o + i] += (mw[i] / sum) * (1 - share);
      W[o + 16] += share * (1 - s1); W[o + 17] += share * s1 * (1 - s2); W[o + 18] += share * s1 * s2;
    }
    for (let i = 0; i < FORE; i++) W[o + i] *= 1 - fw; W[o + FORE] = fw;
    const q = what(p, nn); red[v] = q.red; palmar[v] = q.palmar; fold.set(q.fold, v * 4);
  }
  // ---- the weights, relaxed over the skin, so no seam shows where one bone hands over to the next; then the five largest
  { const cnt = new Uint16Array(n), next = new Float32Array(n * NB), Id = Uint32Array.from(idx); let cur = W;
    for (let t = 0; t < Id.length; t++) cnt[Id[t]] += 2;
    for (let pass = 0; pass < 3; pass++) { next.fill(0); for (let t = 0; t < Id.length; t += 3) for (let e = 0; e < 3; e++) { const a = Id[t + e] * NB, b = Id[t + (e + 1) % 3] * NB, c = Id[t + (e + 2) % 3] * NB; for (let i = 0; i < NB; i++) next[a + i] += cur[b + i] + cur[c + i]; }
      for (let v = 0; v < n; v++) for (let i = 0; i < NB; i++) next[v * NB + i] = 0.5 * cur[v * NB + i] + 0.5 * next[v * NB + i] / Math.max(1, cnt[v]); cur.set(next); } }
  const ring = new Uint16Array(n); for (const v of idx) ring[v] += 2; for (let v = 0; v < n; v++) if (pos[v * 3 + 2] > CUT - h * 1.6) ring[v] = 0;
  const bone = new Uint8Array(n * 5), w = new Float32Array(n * 5);
  for (let v = 0; v < n; v++) { let t = 0; for (let k = 0; k < 5; k++) { let b = 0, q = -1; for (let i = 0; i < NB; i++) if (W[v * NB + i] > q) { q = W[v * NB + i]; b = i; } bone[v * 5 + k] = b; w[v * 5 + k] = q; W[v * NB + b] = -1; t += Math.max(0, q); } for (let k = 0; k < 5; k++) w[v * 5 + k] = Math.max(0, w[v * 5 + k]) / t; }
  const out: LiveHand = { shape, d, fem, rest, h, ms: performance.now() - t0, mesh: { n, pos, nrm, idx: Uint32Array.from(idx), own, act, bone, w, ring, red, palmar, along, fold } };
  made.set(key, out);
  return out;
}

export const posed = (hand: LiveHand, spec: PoseSpec) => bonesOf(hand.d, hand.fem, spec);

/** how far the pressed skin stands off the rim (mm): a hair into the leather, so no slit of light shows */
const PRESS = -0.25;
export interface Skinned { pos: Float32Array; nrm: Float32Array; /** how much of the light reaches the skin there (1 open .. 0.4 deep between fingers) */ shade?: Float32Array; field: Field }
/** the skin on a pose's bones; `rim` (H) presses the pads flat on what the hand holds; `shade` works out where it is dark */
export function skinned(hand: LiveHand, b: Bones, rim?: (x: number, y: number, z: number) => number, shade = true): Skinned {
  const M = hand.mesh, f = fieldOf(b, rim), A = frames(hand.rest), B = frames(b), n = M.n, pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), T: { m: number[]; t: V3 }[] = [];
  for (let i = 0; i < NB; i++) { const a = A[i], c = B[i], m: number[] = []; for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) m.push(c.m[0][r] * a.m[0][q] + c.m[1][r] * a.m[1][q] + c.m[2][r] * a.m[2][q]); T.push({ m, t: [0, 1, 2].map((r) => c.o[r] - (m[r * 3] * a.o[0] + m[r * 3 + 1] * a.o[1] + m[r * 3 + 2] * a.o[2])) as V3 }); }
  for (let v = 0; v < n; v++) {
    const x0 = M.pos[v * 3], y0 = M.pos[v * 3 + 1], z0 = M.pos[v * 3 + 2]; let x = 0, y = 0, z = 0;
    for (let k = 0; k < 5; k++) { const w = M.w[v * 5 + k]; if (w < 1e-3) continue; const { m, t } = T[M.bone[v * 5 + k]]; x += w * (m[0] * x0 + m[1] * y0 + m[2] * z0 + t[0]); y += w * (m[3] * x0 + m[4] * y0 + m[5] * z0 + t[1]); z += w * (m[6] * x0 + m[7] * y0 + m[8] * z0 + t[2]); }
    pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z;
  }
  // back onto the posed surface; then evened out over it (where a joint or the thumb's web has stretched the skin) and back again
  const onto = (its: number) => { for (let v = 0; v < n; v++) {
    let x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], gx = 0, gy = 1, gz = 0; const l = M.act[v], nl = l.length, e = 0.06;
    for (let it = 0; it <= its; it++) {
      const s = f.free(x, y, z, l, nl); if (it === its || Math.abs(s) < 0.03) { if (it && Math.abs(s) >= 0.03) { const st = s / Math.max(0.2, gx * gx + gy * gy + gz * gz); x -= gx * st; y -= gy * st; z -= gz * st; } if (it) break; }
      gx = (f.free(x + e, y, z, l, nl) - s) / e; gy = (f.free(x, y + e, z, l, nl) - s) / e; gz = (f.free(x, y, z + e, l, nl) - s) / e;
      const st = Math.max(-4, Math.min(4, s)) / Math.max(0.2, gx * gx + gy * gy + gz * gz); x -= gx * st; y -= gy * st; z -= gz * st;
    }
    const gl = Math.hypot(gx, gy, gz) || 1; pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z; nrm[v * 3] = gx / gl; nrm[v * 3 + 1] = gy / gl; nrm[v * 3 + 2] = gz / gl;
  } };
  onto(3);
  { const I = M.idx, S = new Float32Array(n * 3), c = M.ring; for (let pass = 0; pass < 3; pass++) { S.fill(0);
    for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { const a = I[t + e] * 3, b = I[t + (e + 1) % 3] * 3, q = I[t + (e + 2) % 3] * 3; S[a] += pos[b] + pos[q]; S[a + 1] += pos[b + 1] + pos[q + 1]; S[a + 2] += pos[b + 2] + pos[q + 2]; }
    // (along the surface only: a finger's roundness is not worn down; the open edge at the arm stays)
    for (let v = 0; v < n; v++) { if (!c[v]) continue; const o = v * 3, dx = S[o] / c[v] - pos[o], dy = S[o + 1] / c[v] - pos[o + 1], dz = S[o + 2] / c[v] - pos[o + 2], d = dx * nrm[o] + dy * nrm[o + 1] + dz * nrm[o + 2]; pos[o] += 0.6 * (dx - nrm[o] * d); pos[o + 1] += 0.6 * (dy - nrm[o + 1] * d); pos[o + 2] += 0.6 * (dz - nrm[o + 2] * d); } } }
  onto(2);
  // what presses on the rim lies flat on it, the flesh beside it swelling a little
  if (rim) for (let v = 0; v < n; v++) {
    const o = v * 3, e = 0.06; let x = pos[o], y = pos[o + 1], z = pos[o + 2]; const r = rim(x, y, z); if (r >= 5) continue;
    let gx = nrm[o], gy = nrm[o + 1], gz = nrm[o + 2]; const c = rim(x + e, y, z) - r, g = rim(x, y + e, z) - r, h = rim(x, y, z + e) - r, k = Math.hypot(c, g, h) || 1, nx = c / k, ny = g / k, nz = h / k, t = 1 - r / 5, out = r < PRESS ? PRESS - r : 0, bulge = out ? 0 : 0.5 * t * t;
    x += nx * out + gx * bulge; y += ny * out + gy * bulge; z += nz * out + gz * bulge; if (out > 2) { const q = rim(x, y, z); if (q < PRESS) { x += nx * (PRESS - q); y += ny * (PRESS - q); z += nz * (PRESS - q); } }
    const w = sm(0, 2.5, out); gx = gx * (1 - w) - nx * w; gy = gy * (1 - w) - ny * w; gz = gz * (1 - w) - nz * w; const gl = Math.hypot(gx, gy, gz) || 1;
    pos[o] = x; pos[o + 1] = y; pos[o + 2] = z; nrm[o] = gx / gl; nrm[o + 1] = gy / gl; nrm[o + 2] = gz / gl;
  }
  return { pos, nrm, shade: shade ? shadeOf(M, f, pos, nrm, rim) : undefined, field: f };
}

/** rings of the forearm's skin, from `from` mm above the wrist to the elbow: on the hand's own surface where they meet */
export function armRings(f: Field, b: Bones, zs: number[], m: number): { p: V3; n: V3 }[][] {
  return zs.map((s) => Array.from({ length: m }, (_, i) => {
    const q = (i / m) * Math.PI * 2, o = madd(b.wrist, b.fd, s), dir = add(mul(b.fl, Math.cos(q)), mul(b.fu, Math.sin(q))); let a = 0, c = 70;
    for (let k = 0; k < 16; k++) { const h = (a + c) / 2, p = madd(o, dir, h); if (f.free(p[0], p[1], p[2], null, 0) < 0) a = h; else c = h; }
    const p = madd(o, dir, a), e = 0.3, g = (x: number, y: number, z: number) => f.free(p[0] + x, p[1] + y, p[2] + z, null, 0), g0 = g(0, 0, 0);
    return { p, n: norm([g(e, 0, 0) - g0, g(0, e, 0) - g0, g(0, 0, e) - g0]) };
  }));
}
