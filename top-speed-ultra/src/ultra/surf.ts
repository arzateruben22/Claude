// Surface tools for a coach-built body (vespera.ts): smooth control-net surfaces, exact cuts and panel edges.
//   net()      a tensor cubic B-spline through a net of control points (C2: no kinks in the highlights)
//   cut()      splits a geometry along the zero line of a function of position: the part inside (f < 0), the part
//              outside, and the cut line itself. Doors, arches, lamp and vent openings are all cuts of one skin, so a
//              panel and its opening always share the same curve
//   rim()      the edge of a cut turned in by a depth (a panel's thickness, an arch's return, a recess's wall)
//   loop()     a closed smooth curve in a plane as a signed distance (negative inside)
//   Raster     the outermost surface seen along an axis, for laying parts on the skin
import * as T from 'three';
import { gridGeo, type V3 } from '../preview/car-kit';

export type Pt = [number, number, number];
export type P2 = [number, number];

const basis = (t: number): [number, number, number, number] => {
  const u = 1 - t;
  return [u * u * u / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (-3 * t * t * t + 3 * t * t + 3 * t + 1) / 6, t * t * t / 6];
};
// the weights of a clamped uniform cubic B-spline over n control points at t in 0..1 (ends reached by reflected points)
function weights(n: number, t: number): [number, number][] {
  const s = Math.min(n - 1 - 1e-9, Math.max(0, t * (n - 1))), i = Math.floor(s), b = basis(s - i), out = new Map<number, number>();
  const add = (k: number, w: number) => {
    if (k < 0) { add(0, 2 * w); add(-k, -w); } else if (k > n - 1) { add(n - 1, 2 * w); add(2 * (n - 1) - k, -w); } else out.set(k, (out.get(k) ?? 0) + w);
  };
  for (let k = 0; k < 4; k++) add(i - 1 + k, b[k]);
  return [...out];
}
/** a surface through a net[station][column] of control points; at(u along the stations, v along the columns) */
export function net(N: Pt[][]) {
  const nu = N.length, nv = N[0].length;
  const at = (u: number, v: number, out = new T.Vector3()) => {
    out.set(0, 0, 0);
    const wv = weights(nv, v);
    for (const [i, a] of weights(nu, u)) for (const [j, b] of wv) { const p = N[i][j], w = a * b; out.x += p[0] * w; out.y += p[1] * w; out.z += p[2] * w; }
    return out;
  };
  return { at, grid: (us: number[], vs: number[]) => us.map((u) => vs.map((v) => at(u, v))) };
}
/** a smooth open curve through control points (approximating, C2) */
export function spline(pts: Pt[], n: number): V3[] {
  return Array.from({ length: n + 1 }, (_, i) => { const p = new T.Vector3(); for (const [k, w] of weights(pts.length, i / n)) p.x += pts[k][0] * w, p.y += pts[k][1] * w, p.z += pts[k][2] * w; return p; });
}

export type Field = (p: V3) => number;
export interface CutLine { p: V3[]; n: V3[]; segs: [number, number][] }
export interface Cut { inside: T.BufferGeometry | null; outside: T.BufferGeometry | null; line: CutLine }
const pick = (pos: number[], nor: number[], uv: number[], idx: number[]) => {
  if (!idx.length) return null;
  const map = new Map<number, number>(), P: number[] = [], N: number[] = [], U: number[] = [], I: number[] = [];
  for (const k of idx) {
    let j = map.get(k);
    if (j === undefined) { j = map.size; map.set(k, j); P.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]); N.push(nor[k * 3], nor[k * 3 + 1], nor[k * 3 + 2]); U.push(uv[k * 2], uv[k * 2 + 1]); }
    I.push(j);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  return g;
};
/** split g along f = 0. The crossing on each triangle edge is found on the edge itself, so the cut is a clean curve
 *  through the triangles, and the normals along it are the uncut surface's */
export function cut(g: T.BufferGeometry | null, f: Field): Cut {
  const line: CutLine = { p: [], n: [], segs: [] };
  if (!g) return { inside: null, outside: null, line };
  const pos = Array.from(g.attributes.position.array), nor = Array.from(g.attributes.normal.array), uv = Array.from(g.attributes.uv.array), ix = g.index!.array;
  const q = new T.Vector3(), F: number[] = [];
  for (let i = 0; i < pos.length / 3; i++) { const v = f(q.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])); F.push(Math.abs(v) < 1e-7 ? 1e-7 : v); }
  const edges = new Map<string, number>(), lineAt = new Map<number, number>();
  const cross = (a: number, b: number) => {
    if (a > b) [a, b] = [b, a];
    const key = a + ',' + b, had = edges.get(key);
    if (had !== undefined) return had;
    let t0 = 0, t1 = 1, f0 = F[a], f1 = F[b], t = 0.5;
    for (let k = 0; k < 9; k++) {
      t = k < 6 ? t0 + (t1 - t0) * Math.min(0.9, Math.max(0.1, f0 / (f0 - f1))) : (t0 + t1) / 2;
      const v = f(q.set(pos[a * 3] + (pos[b * 3] - pos[a * 3]) * t, pos[a * 3 + 1] + (pos[b * 3 + 1] - pos[a * 3 + 1]) * t, pos[a * 3 + 2] + (pos[b * 3 + 2] - pos[a * 3 + 2]) * t));
      if (Math.abs(v) < 1e-5) break;
      if ((v < 0) === (f0 < 0)) { t0 = t; f0 = v; } else { t1 = t; f1 = v; }
    }
    const k = pos.length / 3;
    for (let m = 0; m < 3; m++) pos.push(pos[a * 3 + m] + (pos[b * 3 + m] - pos[a * 3 + m]) * t);
    q.set(nor[a * 3] + (nor[b * 3] - nor[a * 3]) * t, nor[a * 3 + 1] + (nor[b * 3 + 1] - nor[a * 3 + 1]) * t, nor[a * 3 + 2] + (nor[b * 3 + 2] - nor[a * 3 + 2]) * t).normalize();
    nor.push(q.x, q.y, q.z);
    for (let m = 0; m < 2; m++) uv.push(uv[a * 2 + m] + (uv[b * 2 + m] - uv[a * 2 + m]) * t);
    edges.set(key, k);
    lineAt.set(k, line.p.length);
    line.p.push(new T.Vector3(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2])); line.n.push(new T.Vector3(q.x, q.y, q.z));
    return k;
  };
  const I: number[] = [], O: number[] = [];
  for (let t = 0; t < ix.length; t += 3) {
    const v = [ix[t], ix[t + 1], ix[t + 2]], s = v.map((k) => F[k] < 0);
    if (s[0] === s[1] && s[1] === s[2]) { (s[0] ? I : O).push(...v); continue; }
    // the vertex alone on its side
    const m = s[0] === s[1] ? 2 : s[0] === s[2] ? 1 : 0, a = v[m], b = v[(m + 1) % 3], c = v[(m + 2) % 3], ab = cross(a, b), ca = cross(c, a);
    (s[m] ? I : O).push(a, ab, ca);
    (s[m] ? O : I).push(ab, b, c, ab, c, ca);
    // the segment runs with the inside on its left, as seen from outside the surface
    const x = lineAt.get(ab)!, y = lineAt.get(ca)!;
    line.segs.push(s[m] ? [x, y] : [y, x]);
  }
  return { inside: pick(pos, nor, uv, I), outside: pick(pos, nor, uv, O), line };
}
/** the cut line turned in: a strip from it along dir(p, n) (a vector, metres). Both faces are drawn */
export function rim(line: CutLine, dir: (p: V3, n: V3) => V3, steps = 1): T.BufferGeometry | null {
  if (!line.segs.length) return null;
  const P: number[] = [], U: number[] = [], I: number[] = [], w = steps + 1, at = new Map<number, number>();
  // (only the points the segments use: a caller may pass one side's segments of a line cut on both)
  const row = (i: number) => {
    let r = at.get(i);
    if (r === undefined) {
      at.set(i, r = at.size); const p = line.p[i], d = dir(p, line.n[i]), l = d.length();
      for (let k = 0; k <= steps; k++) { const t = k / steps; P.push(p.x + d.x * t, p.y + d.y * t, p.z + d.z * t); U.push(p.z + p.x, p.y + l * t); }
    }
    return r * w;
  };
  for (const s of line.segs) { const a = row(s[0]), b = row(s[1]); for (let k = 0; k < steps; k++) I.push(a + k, b + k, a + k + 1, b + k, b + k + 1, a + k + 1); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I);
  g.computeVertexNormals();
  return two(g);
}
/** a sheet drawn from both sides without a double-sided material */
export function two(g: T.BufferGeometry): T.BufferGeometry {
  const p = Array.from(g.attributes.position.array), n = Array.from(g.attributes.normal.array), u = Array.from(g.attributes.uv.array), ix = Array.from(g.index!.array), c = p.length / 3;
  const o = new T.BufferGeometry(), I = [...ix];
  for (let i = 0; i < ix.length; i += 3) I.push(ix[i] + c, ix[i + 2] + c, ix[i + 1] + c);
  o.setAttribute('position', new T.Float32BufferAttribute([...p, ...p], 3)); o.setAttribute('normal', new T.Float32BufferAttribute([...n, ...n.map((v) => -v)], 3)); o.setAttribute('uv', new T.Float32BufferAttribute([...u, ...u], 2));
  o.setIndex(I);
  return o;
}
/** a sheet drawn from the side `dir` points to (its triangles turned if they face the other way) */
export function facing(g: T.BufferGeometry, dir: V3): T.BufferGeometry {
  const n = g.attributes.normal; let s = 0;
  for (let i = 0; i < n.count; i++) s += n.getX(i) * dir.x + n.getY(i) * dir.y + n.getZ(i) * dir.z;
  if (s >= 0) return g;
  const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); }
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}
/** move a copy of a surface */
export function moved(g: T.BufferGeometry | null, d: (p: V3, n: V3) => V3): T.BufferGeometry | null {
  if (!g) return null;
  const o = g.clone(), p = o.attributes.position, n = o.attributes.normal, a = new T.Vector3(), b = new T.Vector3();
  for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i); const v = d(a, b.fromBufferAttribute(n, i)); p.setXYZ(i, a.x + v.x, a.y + v.y, a.z + v.z); }
  o.computeVertexNormals();
  return o;
}

/** a closed smooth curve in the plane (Catmull-Rom through the points, sharp: indices kept as corners) as a signed
 *  distance, negative inside; at(t) and edge(t) walk it */
export function loop(pts: P2[], sharp: number[] = [], per = 14) {
  const n = pts.length, poly: P2[] = [], start: number[] = [];
  for (let i = 0; i < n; i++) {
    const p1 = pts[i], p2 = pts[(i + 1) % n], a = pts[(i + n - 1) % n], d = pts[(i + 2) % n];
    const m1: P2 = sharp.includes(i) ? [p2[0] - p1[0], p2[1] - p1[1]] : [(p2[0] - a[0]) / 2, (p2[1] - a[1]) / 2];
    const m2: P2 = sharp.includes((i + 1) % n) ? [p2[0] - p1[0], p2[1] - p1[1]] : [(d[0] - p1[0]) / 2, (d[1] - p1[1]) / 2];
    start.push(poly.length);
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t, h = [2 * t3 - 3 * t2 + 1, t3 - 2 * t2 + t, -2 * t3 + 3 * t2, t3 - t2];
      poly.push([h[0] * p1[0] + h[1] * m1[0] + h[2] * p2[0] + h[3] * m2[0], h[0] * p1[1] + h[1] * m1[1] + h[2] * p2[1] + h[3] * m2[1]]);
    }
  }
  const N = poly.length;
  const sd = (x: number, y: number) => {
    let d = 1e9, inside = false;
    for (let i = 0, j = N - 1; i < N; j = i++) {
      const [ax, ay] = poly[j], [bx, by] = poly[i], ex = bx - ax, ey = by - ay, t = Math.min(1, Math.max(0, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1e-12)));
      d = Math.min(d, (x - ax - ex * t) ** 2 + (y - ay - ey * t) ** 2);
      if ((by > y) !== (ay > y) && x < (ax - bx) * (y - by) / (ay - by) + bx) inside = !inside;
    }
    return (inside ? -1 : 1) * Math.sqrt(d);
  };
  let area = 0; for (let i = 0, j = N - 1; i < N; j = i++) area += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
  const s = area > 0 ? 1 : -1;
  /** the polyline from control point i to control point j (going round), each with its inward normal */
  const edge = (i: number, j: number) => {
    const out: { p: P2; n: P2 }[] = [], a = start[i % n], len = ((start[j % n] - a + N) % N) || N;
    for (let k = 0; k <= len; k++) {
      const c = poly[(a + k) % N], q0 = poly[(a + k - 1 + N) % N], q1 = poly[(a + k + 1) % N], tx = (k ? c[0] - q0[0] : 0) + (k < len ? q1[0] - c[0] : 0), ty = (k ? c[1] - q0[1] : 0) + (k < len ? q1[1] - c[1] : 0), l = Math.hypot(tx, ty) || 1;
      out.push({ p: c, n: [-ty / l * s, tx / l * s] });
    }
    return out;
  };
  return { sd, poly, edge };
}

/** the outermost value along an axis on a 1 cm grid: value(p) kept where it is largest, looked up bilinearly */
export class Raster {
  private d: Float32Array; private w: number; private h: number;
  constructor(private x0: number, private y0: number, x1: number, y1: number, private r = 0.01) {
    this.w = Math.ceil((x1 - x0) / r) + 2; this.h = Math.ceil((y1 - y0) / r) + 2; this.d = new Float32Array(this.w * this.h).fill(-1e9);
  }
  tri(a: P2, b: P2, c: P2, va: number, vb: number, vc: number) {
    const { r, x0, y0, w, h, d } = this, den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(den) < 1e-12) return;
    const i0 = Math.max(0, Math.ceil((Math.min(a[0], b[0], c[0]) - x0) / r - 0.001)), i1 = Math.min(w - 1, Math.floor((Math.max(a[0], b[0], c[0]) - x0) / r + 0.001));
    const j0 = Math.max(0, Math.ceil((Math.min(a[1], b[1], c[1]) - y0) / r - 0.001)), j1 = Math.min(h - 1, Math.floor((Math.max(a[1], b[1], c[1]) - y0) / r + 0.001));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = x0 + i * r, y = y0 + j * r, u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / den, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / den, t = 1 - u - v;
      if (u < -1e-3 || v < -1e-3 || t < -1e-3) continue;
      const k = j * w + i, z = u * va + v * vb + t * vc; if (z > d[k]) d[k] = z;
    }
  }
  add(rows: V3[][], xy: (p: V3) => P2, val: (p: V3) => number, keep: (p: V3) => boolean = () => true) {
    for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < rows[i].length; j++) {
      const a = rows[i][j], b = rows[i][j + 1], c = rows[i + 1][j], e = rows[i + 1][j + 1];
      if (!keep(a) && !keep(e)) continue;
      this.tri(xy(a), xy(b), xy(c), val(a), val(b), val(c)); this.tri(xy(b), xy(e), xy(c), val(b), val(e), val(c));
    }
    return this;
  }
  at(x: number, y: number) {
    const { w, h, d } = this, fx = Math.min(w - 1.001, Math.max(0, (x - this.x0) / this.r)), fy = Math.min(h - 1.001, Math.max(0, (y - this.y0) / this.r));
    const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
    let s = 0, t = 0;
    for (const [k, q] of [[j * w + i, (1 - u) * (1 - v)], [j * w + i + 1, u * (1 - v)], [(j + 1) * w + i, (1 - u) * v], [(j + 1) * w + i + 1, u * v]]) if (d[k] > -1e8) { s += d[k] * q; t += q; }
    return t > 1e-6 ? s / t : -1e9;
  }
}
/** the grid as a geometry with a full (mirrored) half, so the normals run smoothly across the centre line */
export function mirrored(rows: V3[][]): V3[][] {
  return rows.map((r) => [...r.slice(1).reverse().map((p) => new T.Vector3(-p.x, p.y, p.z)), ...r]);
}
export { gridGeo };
