// The hollow on the back of the hand between the thumb's root and the first finger's (owner's round of 2026-12-23: "a little too deep").
// On a rim that draws the thumb close, the skin there fell into a pit; a real hand has a muscle under it. Here the skin is drawn out
// over it like a stretched sheet, only outward and only there, and the baked shade in it is eased: every other place stays as it was.
import type { Bones, V3 } from '../../src/preview/hands-sdf';

/** how much of the way to a flat sheet the hollow is filled, and how much of its baked shade is taken off */
export interface Fill { up: number; light: number }
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** how much each point belongs to the hollow (0..1): near the line down its middle, on the back of the hand */
export function hollowOf(b: Bones, pos: ArrayLike<number>, nrm: ArrayLike<number>, n: number, size: number): Float32Array {
  const T = b.digits[4].joints, a = [0, 1, 2].map((i) => (T[0][i] + b.base[0][i]) / 2) as V3, c = [0, 1, 2].map((i) => (T[1][i] * 0.5 + b.mcp[0][i] * 0.5)) as V3, d = [0, 1, 2].map((i) => c[i] - a[i]), dd = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, w = new Float32Array(n);
  for (let v = 0; v < n; v++) { const p = [0, 1, 2].map((i) => pos[v * 3 + i] - a[i]), t = Math.min(1, Math.max(0, (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / dd)), q = Math.hypot(p[0] - d[0] * t, p[1] - d[1] * t, p[2] - d[2] * t); w[v] = (1 - sm(13 * size, 25 * size, q)) * sm(-0.5, 0, nrm[v * 3 + 1]); }
  return w;
}
/** fills it: `pos`, `nrm` and `shade` are changed in place; how far the skin moved at most (mm) */
export function fillHollow(b: Bones, pos: Float32Array | number[], nrm: Float32Array | null, shade: Float32Array, idx: ArrayLike<number>, n: number, size: number, by: Fill): number {
  const N0 = new Float32Array(n * 3), faces = (P: ArrayLike<number>, out: Float32Array) => { out.fill(0); for (let t = 0; t < idx.length; t += 3) { const [a, c, d] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3], u = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], w = [P[d] - P[a], P[d + 1] - P[a + 1], P[d + 2] - P[a + 2]], q = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; for (const v of [a, c, d]) for (let i = 0; i < 3; i++) out[v + i] += q[i]; } for (let v = 0; v < n; v++) { const l = Math.hypot(out[v * 3], out[v * 3 + 1], out[v * 3 + 2]) || 1; for (let i = 0; i < 3; i++) out[v * 3 + i] /= l; } };
  faces(pos, N0); const w = hollowOf(b, pos, nrm ?? N0, n, size), near = hollowOf(b, pos, new Float32Array(n * 3).fill(1), n, size), nb: Set<number>[] = [], S: number[] = [];
  for (let v = 0; v < n; v++) if (near[v] > 0) { nb[v] = new Set(); S.push(v); }
  for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = idx[t + e], c = idx[t + (e + 1) % 3]; nb[a]?.add(c); nb[c]?.add(a); }
  // (a steep wall inside the hollow faces partly away and would be left as a slit: such a hole is closed, eight steps out and eight back)
  const gate = Float32Array.from(w, (x, v) => near[v] > 0 ? x / near[v] : 0), turn = (f: (v: number, o: Float32Array) => number) => { const o = Float32Array.from(gate); for (const v of S) gate[v] = f(v, o); };
  for (const f of [Math.max, Math.min]) for (let k = 0; k < 8; k++) turn((v, o) => { let q = o[v]; for (const c of nb[v]) if (near[c] > 0) q = f(q, o[c]); return q; });
  for (let k = 0; k < 24; k++) turn((v, o) => { let q = o[v], m = 1; for (const c of nb[v]) if (near[c] > 0) { q += o[c]; m++; } return q / m; });
  for (const v of S) w[v] = near[v] * gate[v];
  // the sheet: each point's height over the skin, along its own way out, is what makes it lie among its neighbours; never below the skin
  const h = new Float32Array(n), P = Float32Array.from(pos); let most = 0;
  for (let k = 0; k < 500; k++) for (const v of S) { let g = 0, m = 0; for (const c of nb[v]) { m++; for (let i = 0; i < 3; i++) g += (P[c * 3 + i] + N0[c * 3 + i] * h[c] - P[v * 3 + i]) * N0[v * 3 + i]; } h[v] = Math.max(0, (g / m) * Math.min(1, w[v] * 1.02)); }
  for (const v of S) { const q = h[v] * by.up; most = Math.max(most, q); for (let i = 0; i < 3; i++) pos[v * 3 + i] = P[v * 3 + i] + N0[v * 3 + i] * q; shade[v] = 1 - (1 - shade[v]) * (1 - w[v] * by.light); }
  if (nrm) { const N1 = new Float32Array(n * 3); faces(pos, N1); for (const v of S) { const q = [0, 1, 2].map((i) => nrm[v * 3 + i] + N1[v * 3 + i] - N0[v * 3 + i]), l = Math.hypot(...q) || 1; for (let i = 0; i < 3; i++) nrm[v * 3 + i] = q[i] / l; } }
  return most;
}
