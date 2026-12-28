// meshes the field, thins it to two weights, gives every point its bones, and paints the two sheets (its back, its palm). See field.ts
import { MeshoptSimplifier } from 'meshoptimizer';
import { writeFileSync } from 'node:fs';
import { setNails } from '../../src/preview/hands-nails'; import { HANDS } from '../../src/onfoot/blocky/real-hands';
import { drivers, digits, solid, skin, detail, near, on, palmDist, ease, NAIL, field, V3, add, madd, sub, norm, dot, cross, len } from './field';
const OUT = process.argv[2], STEP = Number(process.argv[3] ?? 1.1), T0 = Date.now();
const lo: V3 = [-54, -30, -48], hi: V3 = [72, 196, 24], N = [0, 1, 2].map((d) => Math.ceil((hi[d] - lo[d]) / STEP) + 1), id = (i: number, j: number, k: number) => i + N[0] * (j + N[1] * k);
const D = new Float32Array(N[0] * N[1] * N[2]);
// (coarse first: the far blocks need no more than their middle)
// (and here the gap between two fingers is wider than a cell is across its corners, 1.73 of a step. At its own 1.07 mm it slipped through the grid where it fell between two of its points: one cell then
// had both fingers in it, and beside the index's middle joint a bridge of skin joined it to the middle finger, on every weight; as Luna's fingers part it was drawn out to a strand. The points are
// drawn onto the skin after this, so the fingers keep their shape and the gap its hair's width)
const GAP = 0.7 * 1.9 * STEP;
const Bk = 6; for (let k = 0; k < N[2]; k += Bk) for (let j = 0; j < N[1]; j += Bk) for (let i = 0; i < N[0]; i += Bk) {
  const c: V3 = [lo[0] + (i + Bk / 2) * STEP, lo[1] + (j + Bk / 2) * STEP, lo[2] + (k + Bk / 2) * STEP], d = skin(...c), far = Math.abs(d) > Bk * STEP * 1.9 + 3;
  for (let c2 = k; c2 < Math.min(N[2], k + Bk); c2++) for (let b = j; b < Math.min(N[1], j + Bk); b++) for (let a = i; a < Math.min(N[0], i + Bk); a++) D[id(a, b, c2)] = far ? d : solid([lo[0] + a * STEP, lo[1] + b * STEP, lo[2] + c2 * STEP], GAP);
}
// ---- surface nets, then every point drawn onto the surface
const at = new Int32Array(D.length).fill(-1), P: V3[] = [], I: number[] = [];
for (let k = 0; k < N[2] - 1; k++) for (let j = 0; j < N[1] - 1; j++) for (let i = 0; i < N[0] - 1; i++) {
  let n = 0; const s: V3 = [0, 0, 0], v = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => D[id(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]); const neg = v.filter((q) => q < 0).length; if (!neg || neg === 8) continue;
  for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); n++; for (const [d, sh] of [[0, 0], [1, 1], [2, 2]]) s[d] += ((a >> sh) & 1) * (1 - t) + ((b >> sh) & 1) * t; }
  at[id(i, j, k)] = P.length; P.push([lo[0] + (i + s[0] / n) * STEP, lo[1] + (j + s[1] / n) * STEP, lo[2] + (k + s[2] / n) * STEP]);
}
for (let k = 1; k < N[2] - 1; k++) for (let j = 1; j < N[1] - 1; j++) for (let i = 1; i < N[0] - 1; i++) {
  const a = D[id(i, j, k)] < 0; const q = (A: number, B: number, C: number, E: number, flip: boolean) => { if (Math.min(A, B, C, E) < 0) return; if (flip) I.push(A, C, B, A, E, C); else I.push(A, B, C, A, C, E); };
  if (a !== D[id(i + 1, j, k)] < 0) q(at[id(i, j - 1, k - 1)], at[id(i, j, k - 1)], at[id(i, j, k)], at[id(i, j - 1, k)], !a);
  if (a !== D[id(i, j + 1, k)] < 0) q(at[id(i - 1, j, k - 1)], at[id(i - 1, j, k)], at[id(i, j, k)], at[id(i, j, k - 1)], !a);
  if (a !== D[id(i, j, k + 1)] < 0) q(at[id(i - 1, j - 1, k)], at[id(i, j - 1, k)], at[id(i, j, k)], at[id(i - 1, j, k)], !a);
}
const grad = (p: V3, e = 0.35, f: (q: V3) => number = solid): V3 => norm([0, 1, 2].map((d) => { const a = [...p] as V3, b = [...p] as V3; a[d] += e; b[d] -= e; return f(a) - f(b); }) as V3);
for (let it = 0; it < 3; it++) for (const p of P) { const d = solid(p), g = grad(p), m = Math.max(-0.5, Math.min(0.5, d * 0.9)); for (let c = 0; c < 3; c++) p[c] -= g[c] * m; }
/** the way the skin faces, its folds left to the paint */
const smoothN = (p: V3) => grad(p, 0.7, (q) => skin(...q));
console.log('meshed', P.length, I.length / 3, Date.now() - T0);
// (its open end is cut square, up the arm)
const CUT = -24, keep = I.length / 3, J: number[] = []; for (let t = 0; t < keep; t++) if (Math.max(P[I[t * 3]][1], P[I[t * 3 + 1]][1], P[I[t * 3 + 2]][1]) > CUT) J.push(I[t * 3], I[t * 3 + 1], I[t * 3 + 2]);
await MeshoptSimplifier.ready;
const flat = new Float32Array(P.flat());
/** past the web between two fingers (it ends at 0.72 of their first bones, field.ts `apart`) each point is one finger's: the one whose tip it is joined to, going over the skin */
const WEB = [0.5, 0.72], along = (f: number, p: V3) => on(digits[f][0], p)[0] / digits[f][0].L, who = new Int8Array(P.length).fill(-1);
{ const nb: number[][] = P.map(() => []); for (let i = 0; i < J.length; i += 3) for (let e = 0; e < 3; e++) { nb[J[i + e]].push(J[i + (e + 1) % 3]); nb[J[i + (e + 1) % 3]].push(J[i + e]); }
  for (let f = 0; f < 4; f++) { const s = digits[f][2], go: number[] = []; P.forEach((p, v) => { if (nb[v].length && on(s, p)[0] > s.L * 0.8 && near(p).f === f) { who[v] = f; go.push(v); } });
    while (go.length) for (const v of nb[go.pop()!]) if (who[v] !== f && along(f, P[v]) > WEB[1]) { if (who[v] >= 0) throw Error(`two fingers are joined past the web: ${who[v]} and ${f} at ${P[v].map((x) => x.toFixed(1))}`); who[v] = f; go.push(v); } } }
/** a point's bones: 0 the hand; 1 + 3 f + k the k-th of digit f (4 the thumb); `own`: the finger it is on, where that is known */
export function bonesOf(p: V3, own = -1): [number, number][] {
  const w = new Float64Array(16), gd = digits.map((_, f) => field.groupDist(f === 4 ? 1 : 2 + f, p[0], p[1], p[2])), pd = palmDist(p);
  const fing = gd.slice(0, 4), m = Math.min(...fing), e = fing.map((d) => Math.exp(-(d - m) / 1.5)), es = e.reduce((a, b) => a + b, 0); let used = 0;
  // (two fingers lie a millimetre apart: by that alone the side of each went a third of the way with the other as they part. It does so in the web between them and no further)
  { const f = own < 0 ? fing.indexOf(m) : own, t = ease(WEB[0], WEB[1], along(f, p)); for (let i = 0; i < 4; i++) e[i] = e[i] * (1 - t) + (i === f ? es * t : 0); }
  // the thumb: with its own bone past the ball of it, less and less into the palm
  { const S = digits[4], a0 = on(S[0], p)[0], own = ease(5, -6, gd[4] - Math.min(pd, m)) * ease(-4, 30, a0) * (a0 > 30 ? 1 : 0.9), a1 = on(S[1], p)[0], a2 = on(S[2], p)[0], q = ease(-8, 8, a1), r = ease(-6, 6, a2) * q; const k = p[0] > 20 && p[1] < 128 ? own : 0; w[13] = k * (1 - q); w[14] = k * (q - r); w[15] = k * r; used = k; }
  for (let f = 0; f < 4; f++) { const S = digits[f], a = on(S[0], p)[0], q0 = ease(-9, 10, a) * (e[f] / es) * (1 - used), q1 = ease(-5.5, 5.5, on(S[1], p)[0]), q2 = ease(-4.5, 4.5, on(S[2], p)[0]) * q1; w[1 + 3 * f] += q0 * (1 - q1); w[2 + 3 * f] += q0 * (q1 - q2); w[3 + 3 * f] += q0 * q2; }
  w[0] = Math.max(0, 1 - w.slice(1).reduce((a, b) => a + b, 0));
  const L = [...w].map((v, i): [number, number] => [i, v]).filter((x) => x[1] > 0.012).sort((a, b) => b[1] - a[1]).slice(0, 4), s = L.reduce((a, b) => a + b[1], 0); return L.map(([i, v]) => [i, v / s]);
}
/** the shape the thinning is measured on: the thumb and the fingers' ends stand rounder there, so more of the faces go where an outline shows */
const standing = (thumb: number, tip: number) => { const seen2 = new Float32Array(flat); P.forEach((p, v) => { let g = 1e9, f = 0; for (let i = 0; i < 5; i++) { const d = field.groupDist(i === 4 ? 1 : 2 + i, p[0], p[1], p[2]); if (d < g) { g = d; f = i; } } if (g > 4) return; const T = f === 4, s = digits[f][2], q = T && on(s, p)[0] < 0 ? digits[f][1] : s, a = on(q, p)[0], w = (T ? ease(-4, 8, on(digits[4][1], p)[0]) : ease(2, 9, on(s, p)[0])) * ease(4, 0, g), c = madd(q.at, q.d, Math.max(0, Math.min(q.L * 0.62, a))); for (let k = 0; k < 3; k++) seen2[v * 3 + k] = c[k] + (p[k] - c[k]) * (1 + (T ? thumb : tip) * w); }); return seen2; }, even = standing(1.2, 1.1), keen = standing(3.4, 1.5);
/** the coarsest are thinned on a hand with its fingers apart: lying together, a face across two of them costs nothing, and the web crept up between them past their middle joints */
const open = new Float32Array(flat); P.forEach((p, v) => { if (p[1] < 60) return; for (const [b, w] of bonesOf(p, who[v])) { const f = Math.floor((b - 1) / 3); if (b < 1 || f > 3) continue; const a = [30, 10, -10, -30][f] * Math.PI / 180, m = digits[f][0].at, x = p[0] - m[0], y = p[1] - m[1]; open[v * 3] += w * (x * Math.cos(a) + y * Math.sin(a) - x); open[v * 3 + 1] += w * (y * Math.cos(a) - x * Math.sin(a) - y); } });
/** the two sheets, side by side: the hand seen from behind, and the palm (its lines are read there) */
const TX = 512, TY = 512, W2 = TX / 2, SX = 128, SY = 220, uvOf = (p: V3, back: boolean): [number, number] => [((p[0] + 55) / SX) * 0.5 + (back ? 0 : 0.5), (p[1] + 27) / SY];
interface Out { pos: number[]; nrm: number[]; uv: number[]; kind: number[]; b: number[]; idx: number[] }
function level(target: number): Out {
  const [ix, err] = MeshoptSimplifier.simplify(new Uint32Array(J), target > 1800 ? even : target > 600 ? keen : open, 3, target * 3, target < 200 ? 0.4 : 0.08, target < 200 ? [] : ['LockBorder']); console.log('target', target, 'got', ix.length / 3, 'error', err.toFixed(4));
  for (let t = 0; t < ix.length; t += 3) if (new Set([ix[t], ix[t + 1], ix[t + 2]].map((v) => who[v]).filter((f) => f >= 0)).size > 1) throw Error(`the ${target}: a face from one finger to another past the web, at ${P[ix[t]].map((x) => x.toFixed(1))}`);
  const o: Out = { pos: [], nrm: [], uv: [], kind: [], b: [], idx: [] }, seen = new Map<number, number>();
  const put = (p: V3, n: V3, uv: [number, number], kind: number, L: [number, number][]) => { o.pos.push(...p); o.nrm.push(...n); o.uv.push(...uv); o.kind.push(kind); for (let i = 0; i < 4; i++) o.b.push(L[i]?.[0] ?? 0, L[i]?.[1] ?? 0); return o.pos.length / 3 - 1; };
  // (fewer, flatter faces cut inside a round finger: each point moves out until its faces lie on the skin again on the whole)
  const V = [...new Set(ix)], home = V.map((v) => P[v]);   // (and back again after: the next weights are cut from the same points)
  if (target < 1500) { const at = new Map<number, number[]>(), out = new Map<number, number>(); for (let t = 0; t < ix.length; t += 3) for (let k = 0; k < 3; k++) { const L = at.get(ix[t + k]) ?? []; L.push(t); at.set(ix[t + k], L); }
    for (let r = 0; r < 4; r++) { const M = V.map((v) => { let d = 0, n = 0; for (const t of at.get(v)!) { const T = [0, 1, 2].map((k) => P[ix[t + k]]), o = [0, 1, 2].map((k) => P[ix[t + k]]).filter((q) => q !== P[v]); for (const w of [[1 / 3, 1 / 3, 1 / 3]]) { const c = [0, 1, 2].map((k) => T[0][k] * w[0] + T[1][k] * w[1] + T[2][k] * w[2]) as V3; d += skin(...c); n++; } for (const q of o) { d += skin((q[0] + P[v][0]) / 2, (q[1] + P[v][1]) / 2, (q[2] + P[v][2]) / 2); n++; } } return Math.max(-0.6, Math.min(0.6, -d / n)); });
      V.forEach((v, i) => { if (P[v][1] < -20) return; const g = grad(P[v], 1.6); const k = Math.max(-0.3, Math.min(1.1 - (out.get(v) ?? 0), M[i] * 0.6)); out.set(v, (out.get(v) ?? 0) + k); P[v] = madd(P[v], g, k); }); } }
  for (let t = 0; t < ix.length; t += 3) {
    const [a, b, c] = [ix[t], ix[t + 1], ix[t + 2]].map((v) => P[v]), n = cross(sub(b, a), sub(c, a)), back = n[2] > 0;
    for (let q = 0; q < 3; q++) { const v = ix[t + q], key = v * 2 + (back ? 1 : 0); if (!seen.has(key)) seen.set(key, put(P[v], target > 1500 ? smoothN(P[v]) : grad(P[v], 1.6), uvOf(P[v], back), 0, bonesOf(P[v], who[v]))); o.idx.push(seen.get(key)!); }
  }
  V.forEach((v, i) => { P[v] = home[i]; });
  if (target > 1500) return o; // (near, each of them has their own, below)
  // the nails from afar: a curved plate each
  const us = [-1, -0.5, 0.5, 1], vs = [0, 0.95];
  for (let f = 0; f < 5; f++) {
    const s = digits[f][2], n = NAIL[f], id0 = o.pos.length / 3, hAt = (a: number, c: number) => { const q = madd(madd(s.at, s.d, Math.min(a, n.to - 1.2)), s.l, c); let h = s.dors + 5; for (let i = 0; i < 40; i++) { const d = skin(...(madd(q, s.u, h) as V3)); if (d < 0.02) break; h -= d * 0.9; if (h < -2) break; } return h; };
    const mid = hAt((n.from + n.to) / 2, 0), pt = (u: number, v: number): V3 => {
      const vv = Math.min(1, v), a0 = n.from + n.half * 0.42 * u * u, tip = n.to + 1.1 - 1.7 * u * u, a = a0 + (tip - a0) * vv + Math.max(0, v - 1) * 8, c = u * n.half, arc = mid - n.half * 0.62 * (1 - Math.sqrt(Math.max(0.05, 1 - 0.82 * u * u))), drop = 0.62 * ((a - (n.from + n.to) / 2) / 9) ** 2, k = v === 0 ? 0.75 : Math.abs(u) === 1 ? 0.5 : 0.12;
      return madd(madd(madd(s.at, s.d, a), s.l, c), s.u, Math.min(arc, hAt(a, c) + 0.5) - drop * 0.6 - k - (v > 1 ? 0.75 : 0));
    };
    const g = us.map((u) => vs.map((v) => pt(u, v)));
    g.forEach((r, i) => r.forEach((p, j) => { const du = sub(g[Math.min(us.length - 1, i + 1)][j], g[Math.max(0, i - 1)][j]), dv = sub(g[i][Math.min(vs.length - 1, j + 1)], g[i][Math.max(0, j - 1)]); let nn = norm(cross(du, dv)); if (dot(nn, s.u) < 0) nn = nn.map((x) => -x) as V3; put(p, nn, [0.985, 0.985], 10 + Math.round(vs[j] * 100), [[3 + 3 * f, 1]]); }));
    for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < vs.length - 1; j++) { const a = id0 + i * vs.length + j, q = [a, a + vs.length, a + vs.length + 1, a + 1], A = g[i][j], n0 = cross(sub(g[i + 1][j], A), sub(g[i + 1][j + 1], A)); if (dot(n0, s.u) > 0) o.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); else o.idx.push(q[0], q[2], q[1], q[0], q[3], q[2]); }
  }
  return o;
}
/** near, their own nails, set in a little of the skin round them: 1 skin, 2 the fold's bottom, 10 and on the plate from its root (its free edge past 107) */
function own(id: 'luna' | 'chad', grain: 0 | 1): Out {
  const N = setNails(drivers, (f, x, y, z) => field.groupDist(f === 4 ? 1 : 2 + f, x, y, z), HANDS[id].shape.nail.set, null, grain), o: Out = { pos: N.pos, nrm: N.nrm, uv: [], kind: [], b: [], idx: N.idx }, n = N.part.length;
  for (let v = 0; v < n; v++) { let f = 0; while (f < 4 && v >= N.from[f + 1]) f++; const p = [N.pos[v * 3], N.pos[v * 3 + 1], N.pos[v * 3 + 2]] as V3, k = N.part[v], row = Math.floor((v - N.from[f]) / (grain ? (f === 4 ? 16 : 10) : f === 4 ? 12 : 8)); o.kind.push(k ? Math.round(10 + ((k - 1) / 0.9) * 97) : row === (grain ? 3 : 2) ? 2 : 1); o.uv.push(...(k ? [0.985, 0.985] as [number, number] : uvOf(p, true))); o.b.push(3 + 3 * f, 1, 0, 0, 0, 0, 0, 0); }
  console.log(id, 'nails', o.idx.length / 3); return o;
}
const enc = (o: Out) => {
  const n = o.kind.length, B = Buffer.alloc(8 + n * 22 + o.idx.length * 2); B.writeUInt32LE(n, 0); B.writeUInt32LE(o.idx.length, 4); let w = 8;
  for (let v = 0; v < n; v++) { for (let d = 0; d < 3; d++) { B.writeInt16LE(Math.round(o.pos[v * 3 + d] * 150), w); w += 2; } for (let d = 0; d < 3; d++) B.writeInt8(Math.round(o.nrm[v * 3 + d] * 127), w++); B.writeUInt8(o.kind[v], w++); for (let d = 0; d < 2; d++) { B.writeUInt16LE(Math.round(o.uv[v * 2 + d] * 65535), w); w += 2; } for (let i = 0; i < 4; i++) B.writeUInt8(o.b[v * 8 + i * 2], w++); for (let i = 0; i < 4; i++) B.writeUInt8(Math.round(o.b[v * 8 + i * 2 + 1] * 255), w++); }
  for (const i of o.idx) { B.writeUInt16LE(i, w); w += 2; } return B.toString('base64');
};
const hi1 = level(Number(process.argv[4] ?? 3060)), mid1 = level(248), far1 = level(48), room = level(680), slim = level(1575), slimMid = level(150);
const J3 = digits.map((S) => S.map((s) => [s.at, s.d, s.u, s.l].map((v) => v.map((x) => +x.toFixed(4))).concat([[s.L, s.w, s.dors, s.palm]])));
writeFileSync(`${OUT}/hand-data.ts`, `// Made by tools/figure-hands (node tools/figure-hands/bake.mjs): everyone's hand at rest, in millimetres, near, across a room and far; a rounder one across a room; a lighter one near and across a room; then her nails and his near, and hers for the lighter one. Do not edit.\n// Each point: its place, the way it faces, what it is (0 skin, 10 and on a nail, from its root), its place on decals/hand.webp, its bones.\n/** the joints: index, middle, ring, little, thumb; each bone's place, way, back, side toward the thumb, and [length, half width, back, palm] */\nexport const BONES_MM = ${JSON.stringify(J3)} as number[][][][];\nexport const HAND = [${[hi1, mid1, far1, room, slim, slimMid, own('luna', 1), own('chad', 1), own('luna', 0), own('chad', 0)].map((o) => `'${enc(o)}'`).join(',\n')}];\n`);
// ---- the paint: every point of the two sheets, from the fine mesh
const acc = new Float32Array(TX * TY * 3).fill(NaN), zb = new Float32Array(TX * TY).fill(-1e9);
for (let t = 0; t < J.length; t += 3) {
  const A = [P[J[t]], P[J[t + 1]], P[J[t + 2]]], n = cross(sub(A[1], A[0]), sub(A[2], A[0])), back = n[2] > 0, U = A.map((p) => { const u = uvOf(p, back); return [u[0] * TX, u[1] * TY]; });
  const x0 = Math.floor(Math.min(...U.map((u) => u[0])) - 0.5), x1 = Math.ceil(Math.max(...U.map((u) => u[0])) + 0.5), y0 = Math.floor(Math.min(...U.map((u) => u[1])) - 0.5), y1 = Math.ceil(Math.max(...U.map((u) => u[1])) + 0.5), den = (U[1][1] - U[2][1]) * (U[0][0] - U[2][0]) + (U[2][0] - U[1][0]) * (U[0][1] - U[2][1]); if (Math.abs(den) < 1e-9) continue;
  for (let y = Math.max(0, y0); y <= Math.min(TY - 1, y1); y++) for (let x = Math.max(back ? 0 : W2, x0); x <= Math.min(back ? W2 - 1 : TX - 1, x1); x++) {
    const px = x + 0.5, py = y + 0.5, a = ((U[1][1] - U[2][1]) * (px - U[2][0]) + (U[2][0] - U[1][0]) * (py - U[2][1])) / den, b = ((U[2][1] - U[0][1]) * (px - U[2][0]) + (U[0][0] - U[2][0]) * (py - U[2][1])) / den, c = 1 - a - b; if (Math.min(a, b, c) < -0.02) continue;
    const p = [0, 1, 2].map((d) => A[0][d] * a + A[1][d] * b + A[2][d] * c) as V3, z = back ? p[2] : -p[2], i = y * TX + x; if (z <= zb[i]) continue; zb[i] = z; acc.set(p, i * 3);
  }
}
const h3 = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const vn = (x: number, y: number, z: number) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = [x - i, y - j, z - k].map((t) => t * t * (3 - 2 * t)); let s = 0; for (let c = 0; c < 8; c++) s += h3(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2)) * ((c & 1 ? f[0] : 1 - f[0]) * ((c >> 1) & 1 ? f[1] : 1 - f[1]) * (c >> 2 ? f[2] : 1 - f[2])); return s; };
const img = Buffer.alloc(TX * TY * 3), has = new Uint8Array(TX * TY);
for (let i = 0; i < TX * TY; i++) {
  if (Number.isNaN(acc[i * 3])) continue; has[i] = 1; const p = [acc[i * 3], acc[i * 3 + 1], acc[i * 3 + 2]] as V3, e = detail(p), n = grad(p, 0.8, (q) => skin(...q));
  let ao = 0; for (const [h, w] of [[2, 0.5], [5, 0.3], [10, 0.2]]) ao += w * Math.max(0, 1 - skin(...madd(p, n, h)) / h); const m = vn(p[0] * 0.12, p[1] * 0.12, p[2] * 0.12) - 0.5, m2 = vn(p[0] * 0.45 + 9, p[1] * 0.45, p[2] * 0.45) - 0.5, fade = ease(-20, 2, p[1]);
  const pal = ease(0.15, -0.5, n[2]);
  const shade = 1 - fade * (0.34 * e.line + 0.5 * ao + 0.05 * e.h - 0.07 * m - 0.04 * m2 - 0.05 * pal), red = fade * Math.max(0, Math.min(1, e.red + 0.22 * m + 0.12 * m2 + 0.4 * ao + 0.22 * e.line - 0.2 * e.h)), hh = 0.5 + fade * (-0.36 * e.line + 0.16 * e.h + 0.05 * m2 + 0.05 * (vn(p[0] * 1.5, p[1] * 1.5, p[2] * 1.5) - 0.5));
  img[i * 3] = Math.max(0, Math.min(255, Math.round(shade * 200))); img[i * 3 + 1] = Math.round(red * 255); img[i * 3 + 2] = Math.max(0, Math.min(255, Math.round(hh * 255)));
}
// (the paint runs on past its edges, so no smaller copy of it mixes with nothing)
for (let it = 0; it < 24; it++) { const add2: number[][] = []; for (let y = 0; y < TY; y++) for (let x = 0; x < TX; x++) { const i = y * TX + x; if (has[i]) continue; let n = 0; const s = [0, 0, 0]; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= TX || b >= TY || (a < W2) !== (x < W2)) continue; const q = b * TX + a; if (has[q]) { n++; for (let c = 0; c < 3; c++) s[c] += img[q * 3 + c]; } } if (n) add2.push([i, s[0] / n, s[1] / n, s[2] / n]); } for (const [i, a, b, c] of add2) { has[i] = 1; img[i * 3] = a; img[i * 3 + 1] = b; img[i * 3 + 2] = c; } }
for (let i = 0; i < TX * TY; i++) if (!has[i]) { img[i * 3] = 200; img[i * 3 + 1] = 0; img[i * 3 + 2] = 128; }
for (let y = TY - 16; y < TY; y++) for (let x = TX - 16; x < TX; x++) { const i = (y * TX + x) * 3; img[i] = 200; img[i + 1] = 0; img[i + 2] = 128; }
writeFileSync(`${OUT}/hand.rgb`, img); console.log('done', Date.now() - T0);
