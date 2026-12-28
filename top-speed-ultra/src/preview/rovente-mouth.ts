// The Rovente's lower face (the owner, 2026-12-27: one smooth skin, the openings cut out of it): the wide mouth and the corner
// intake each side as clean outlines in the front view, their rolled painted edges, tunnels and honeycomb, and the thin
// carbon lip from arch to arch with its closed underside. rovente-nose.ts places it all.
import * as THREE from 'three';
import { Kit, V3, v3, clamp, lerp, sstep, gridGeo } from './car-kit';

type Loop = number[][];
/** a closed outline through `pts` ([|x| or x, y, corner radius]), counter-clockwise: corners rounded, then the whole line
 *  eased so its bend changes gradually; points about `step` apart */
function outline(pts: number[][], step = 0.019, ease = 0.02): Loop {
  const n = pts.length, raw: Loop = [];
  for (let i = 0; i < n; i++) {
    const [x, y, r] = pts[i], [ax, ay] = pts[(i + n - 1) % n], [bx, by] = pts[(i + 1) % n];
    const la = Math.hypot(ax - x, ay - y), lb = Math.hypot(bx - x, by - y), ua = [(ax - x) / la, (ay - y) / la], ub = [(bx - x) / lb, (by - y) / lb];
    const half = Math.acos(clamp(ua[0] * ub[0] + ua[1] * ub[1], -1, 1)) / 2, d = Math.min(r / Math.tan(half), la * 0.48, lb * 0.48);
    for (let k = 0; k <= 12; k++) { const t = k / 12, a = (1 - t) ** 2, b = t * t; raw.push([x + d * (a * ua[0] + b * ub[0]), y + d * (a * ua[1] + b * ub[1])]); }
  }
  const even = (l: Loop): Loop => {
    const cum = [0]; for (let i = 1; i <= l.length; i++) { const p = l[i - 1], q = l[i % l.length]; cum.push(cum[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1])); }
    const L = cum[l.length], m = Math.round(L / step), o: Loop = []; let k = 0;
    for (let i = 0; i < m; i++) { const s = (i / m) * L; while (cum[k + 1] < s) k++; const f = (s - cum[k]) / Math.max(1e-9, cum[k + 1] - cum[k]), p = l[k], q = l[(k + 1) % l.length]; o.push([lerp(p[0], q[0], f), lerp(p[1], q[1], f)]); }
    return o;
  };
  let l = even(raw);
  for (let it = 0; it < Math.round((ease / step) ** 2 * 2); it++) l = l.map(([x, y], i) => { const p = l[(i + l.length - 1) % l.length], q = l[(i + 1) % l.length]; return [x / 2 + (p[0] + q[0]) / 4, y / 2 + (p[1] + q[1]) / 4]; });
  return even(l);
}
// (front view: |x|, y in metres, the owner's picture measured with the same camera)
const M = [[0.2, 0.262, 0.5], [0.43, 0.281, 0.05], [0.69, 0.066, 0.014]];
const MOUTH = outline([...M.map(([x, y, r]) => [-x, y, r]), ...M.slice().reverse().map(([x, y, r]) => [x, y, r]), [0, 0.24, 0.5]]);
const CORNER = outline([[0.515, 0.298, 0.035], [0.65, 0.19, 0.6], [0.9, 0.09, 0.05], [0.945, 0.2, 0.5], [0.89, 0.308, 0.08]]);

/** over 0 inside the outline, under 0 outside it: the distance to it in the front view */
const inside = (l: Loop) => {
  const xs = l.map((p) => p[0]), ys = l.map((p) => p[1]), b = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return (x: number, y: number) => {
    const far = Math.max(b[0] - x, x - b[1], b[2] - y, y - b[3]); if (far > 0.09) return -far;
    let d = 1e9, w = false;
    for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
      const [x0, y0] = l[j], [x1, y1] = l[i], ex = x1 - x0, ey = y1 - y0, t = clamp(((x - x0) * ex + (y - y0) * ey) / (ex * ex + ey * ey), 0, 1);
      d = Math.min(d, Math.hypot(x - x0 - ex * t, y - y0 - ey * t));
      if ((y0 > y) !== (y1 > y) && x < x0 + (ex * (y - y0)) / ey) w = !w;
    }
    return w ? d : -d;
  };
};
export const mouthCut = inside(MOUTH), cornerCut = inside(CORNER);

/** the height the skin ends at, on the lip's upper face */
export const lipLine = (ax: number) => 0.084 - drop(ax);
const drop = (ax: number) => 0.014 * sstep(0, 0.9, ax);
// (what lies down a tunnel: short normals, which car.ts's aoFor reads as the dark there)
const deep = (g: THREE.BufferGeometry) => { const q = g.attributes.normal; for (let k = 0; k < q.count; k++) q.setXYZ(k, q.getX(k) * 0.9, q.getY(k) * 0.9, q.getZ(k) * 0.9); return g; };

export function lowerFace(kit: Kit, skinAt: (ax: number, y: number) => number, high: boolean) {
  // (the skin's own rows end at about 0.08: under that its depth there, straight down)
  const skin = (ax: number, y: number) => skinAt(ax, Math.max(y, 0.086));
  const at = (x: number, y: number) => v3(x, y, skin(Math.abs(x), y));
  const nrm = (x: number, y: number) => { const e = 0.006; return v3((skin(Math.abs(x + e), y) - skin(Math.abs(x - e), y)) / (2 * e), (skin(Math.abs(x), y + e) - skin(Math.abs(x), y - e)) / (2 * e), -1).normalize(); };
  // one opening: its edge rolls in off the skin (r), runs back as a painted wall, then black, to the honeycomb
  const opening = (loop: Loop, r0: number, soft: number, wall: number, depth: number, aim: V3, narrow: number) => {
    const n = loop.length, P = loop.map(([x, y]) => at(x, y)), N = loop.map(([x, y]) => nrm(x, y));
    // (the edge's normals eased along it, so the roll is even)
    for (let it = 0; it < 6; it++) { const c = N.map((v) => v.clone()); N.forEach((v, i) => v.multiplyScalar(2).add(c[(i + n - 1) % n]).add(c[(i + 1) % n]).normalize()); }
    const In = P.map((_, i) => { const t = P[(i + 1) % n].clone().sub(P[(i + n - 1) % n]).normalize(); return N[i].clone().cross(t).normalize(); });
    if (In[0].dot(v3(loop[Math.floor(n / 2)][0] - loop[0][0], loop[Math.floor(n / 2)][1] - loop[0][1], 0)) < 0) In.forEach((v) => v.negate());
    const rows: V3[][] = [], nor: V3[][] = [];
    const push = (f: (i: number) => [V3, V3]) => { const a: V3[] = [], b: V3[] = []; for (let i = 0; i <= n; i++) { const [q, m] = f(i % n); a.push(q); b.push(m); } rows.push(a); nor.push(b); };
    push((i) => [P[i].clone().addScaledVector(In[i], -0.0035).addScaledVector(N[i], -0.0002), N[i].clone()]);
    // (soft: how much rounder the edge is along the strut)
    const R = In.map((v) => r0 + soft * sstep(0.2, 0.95, v.x * 0.48 + v.y * 0.88));
    const K = high ? 3 : 2;
    for (let k = 0; k <= K; k++) { const a = (k / K) * Math.PI / 2; push((i) => [P[i].clone().addScaledVector(In[i], R[i] * Math.sin(a)).addScaledVector(N[i], 0.0007 - R[i] * (1 - Math.cos(a))), N[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(In[i], Math.sin(a))]); }
    const e = rows[rows.length - 1], back = (d: number) => (i: number): [V3, V3] => {
      const s = sstep(0, 0.03, d); return [e[i].clone().addScaledVector(N[i], -d * (1 - s)).addScaledVector(aim, d * s).addScaledVector(In[i], narrow * d), In[i].clone()];
    };
    push(back(wall));
    const add = (key: string, a: V3[][], m: V3[][] | null, uv: number) => {
      for (const mirror of loop === MOUTH ? [1] : [1, -1]) {
        const g = gridGeo(a.map((row) => row.map((q) => v3(q.x * mirror, q.y, q.z))), { flip: false }), q = g.attributes.normal;
        // the winding from the normals wanted
        const ref = m ?? nor.slice(-1), i0 = loop.reduce((b, q, i) => (q[1] > loop[b][1] ? i : b), 0), w = v3(q.getX(i0), q.getY(i0), q.getZ(i0)), want = v3(ref[0][i0].x * mirror, ref[0][i0].y, ref[0][i0].z);
        const bad = w.dot(want) < 0; if (bad) { const ix = g.index!; for (let k = 0; k < ix.count; k += 3) { const t = ix.getX(k + 1); ix.setX(k + 1, ix.getX(k + 2)); ix.setX(k + 2, t); } }
        if (m) m.forEach((row, i) => row.forEach((v, j) => q.setXYZ(i * (n + 1) + j, v.x * mirror, v.y, v.z)));
        else if (bad) for (let k = 0; k < q.count; k++) q.setXYZ(k, -q.getX(k), -q.getY(k), -q.getZ(k));
        kit.add(key, key === 'paint' ? g : deep(g), null, uv);
      }
    };
    // (nothing hangs out under the lip)
    for (const row of rows) for (const q of row) q.y = Math.max(q.y, 0.081 - drop(Math.abs(q.x)));
    add('paint', rows, nor, 1);
    const dark = [back(wall), back(depth + 0.02)].map((f) => Array.from({ length: n + 1 }, (_, i) => f(i % n)[0]));
    add('liner', dark, [nor[nor.length - 1], nor[nor.length - 1]], 0.15);
    // the honeycomb: the tunnel's end filled in, a little larger than it
    const end = Array.from({ length: n }, (_, i) => back(depth - 0.006)(i)[0].addScaledVector(In[i], -0.012));
    return end;
  };
  const comb = (end: V3[], z: (x: number, y: number) => number) => {
    const xs = end.map((q) => q.x), ys = end.flatMap((q) => [q.y, q.y + 0.008]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), nx = Math.ceil((x1 - x0) / 0.09), grid = (d: number) => [y1, (y0 + y1) / 2, y0].map((y) => { /* (each row only as wide as the opening there, so neither end shows through the other opening) */ const l = end.filter((q) => Math.abs(q.y - y) < 0.06).map((q) => q.x), a = Math.min(...l) - 0.015, b = Math.max(...l) + 0.015; return Array.from({ length: nx + 1 }, (_, i) => { const x = lerp(a, b, i / nx); return v3(x, y, z(x, y) + d); }); });
    for (const mirror of x0 < 0 ? [1] : [1, -1]) for (const [key, d] of [['mouthMesh', 0], ['rubber', 0.012]] as [string, number][]) {
      const g = gridGeo(grid(d).map((row) => row.map((q) => v3(q.x * mirror, q.y, q.z))), { flip: false }), q = g.attributes.normal, ix = g.index!;
      if (q.getZ(0) > 0) { for (let k = 0; k < ix.count; k += 3) { const t = ix.getX(k + 1); ix.setX(k + 1, ix.getX(k + 2)); ix.setX(k + 2, t); } for (let k = 0; k < q.count; k++) q.setXYZ(k, -q.getX(k), -q.getY(k), -q.getZ(k)); }
      const p = g.attributes.position, uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, p.getX(k) * 1.5, p.getY(k) * 1.5);
      kit.add(key, deep(g), null, 'keep');
    }
  };
  // (the tunnel's end at x: the mean depth of its points there)
  const fit = (end: V3[], e = 0.0004) => (x: number) => { let s = 0, w = 0; for (const q of end) { const k = 1 / (e + (q.x - x) ** 2); s += q.z * k; w += k; } return s / w; };
  const m = opening(MOUTH, 0.01, 0, 0.005, 0.085, v3(0, 0, 1), 0.05), c = opening(CORNER, 0.011, 0.008, 0.006, 0.085, v3(-0.35, 0, 1).normalize(), 0.05);
  comb(m, fit(m)); comb(c, fit(c, 0.004));
}

/** how far ahead of the hub the bodywork may stand at height y: clear of the front tyre at every steering angle, also with
 *  the nose risen 3 cm on its springs, and on an even gap round it when it stands straight (tyre 0.35 m by 0.275 m, a little over its full lock) */
const tyreGap = (dy: number) => { const L = Math.sqrt(Math.max(0, 0.35 ** 2 - Math.max(0, dy - 0.027) ** 2)); let g = Math.sqrt(Math.max(0, 0.385 ** 2 - dy * dy)); for (let a = 0; a <= 38; a += 2) { const t = (a * Math.PI) / 180; g = Math.max(g, L * Math.cos(t) + 0.1375 * Math.sin(t) + 0.014); } return g; };

/** the foot of the face: the pillar ahead of the wheel, drawn back round the tyre under the hub, and the lip.
 *  side(z, y): the body's half-width; hub: the front wheel's centre; ze: the arch's upright edge */
export function faceFoot(kit: Kit, skin: (ax: number, y: number) => number, side: (z: number, y: number) => number, hub: V3, ze: number, high: boolean) {
  // the pillar: the side's own surface carried on past the upright edge to the tyre's gap, its rear edge rounded in
  const yb = 0.066, yt = hub.y + 0.02, ny = high ? 12 : 7, nx = high ? 7 : 4, rear = (y: number) => Math.max(ze + 0.002, hub.z - tyreGap(hub.y - y));
  // (it starts 1 cm ahead of the edge, a hair over the skin, so no seam opens between them)
  const z0 = ze - 0.01, F = (u: number, y: number) => {
    const w = rear(y) - z0, R = Math.min(0.05, w), a = u * (w - R + (R * Math.PI) / 2), b = a - (w - R), t = Math.max(0, b) / Math.max(R, 1e-6), z = z0 + Math.min(a, w - R) + R * Math.sin(t);
    return v3(side(z, y) + 0.0006 - R * 0.7 * (1 - Math.cos(t)), y, z);
  };
  for (const sd of [1, -1]) {
    const rows = Array.from({ length: ny + 1 }, (_, i) => { const y = lerp(yb, yt, i / ny), l = Array.from({ length: nx + 1 }, (_, k) => F(k / nx, y)); l.push(l[nx].clone().add(v3(-0.03, 0, 0))); return l; });
    const g = gridGeo(rows.map((l) => l.map((q) => v3(q.x * sd, q.y, q.z))), { flip: false }), q = g.attributes.normal;
    const mid = (Math.floor(ny / 3)) * (nx + 2) + 1; if (q.getX(mid) * sd < 0) { const ix = g.index!; for (let k = 0; k < ix.count; k += 3) { const t = ix.getX(k + 1); ix.setX(k + 1, ix.getX(k + 2)); ix.setX(k + 2, t); } }
    for (let i = 0; i <= ny; i++) for (let k = 0; k <= nx + 1; k++) {
      const y = lerp(yb, yt, i / ny), u = Math.min(k, nx) / nx, e = 0.004, du = F(Math.min(1, u + e), y).sub(F(Math.max(0, u - e), y)), dy = F(u, y + e).sub(F(u, y - e)), m = k > nx ? v3(0, 0, 1) : dy.cross(du).normalize();
      if (k <= nx && m.x < 0 && k < nx) m.negate(); if (k === nx) m.set(0.25, 0, 0.97);
      q.setXYZ(i * (nx + 2) + k, m.x * sd, m.y, m.z);
    }
    kit.add('paint', g, null, 1);
  }

  // the lip: a thin carbon blade, its top running in under the face, its edge rounded, its underside closed back to the floor
  // (one wide arc of its own from arch to arch, not the nose's point: a hyperbola across the front, clear of the skin at the
  // corner, then along the side to the tyre)
  const zEnd = hub.z - tyreGap(hub.y - 0.077), yl = 0.09, tip = skin(0, yl), arc = (x: number) => tip - 0.014 + 0.735 * (Math.hypot(x, 0.27) - 0.27);
  const half: V3[] = Array.from({ length: 24 }, (_, i) => { const x = (0.92 * i) / 23; return v3(x, 0, Math.min(arc(x), skin(x, yl) - 0.024)); });
  half.push(v3(0.965, 0, skin(0.95, yl) - 0.012), v3(0.995, 0, -1.83));
  for (let k = 0; k <= 6; k++) { const z = lerp(-1.79, zEnd, k / 6); half.push(v3(side(Math.max(z, -1.75), yl) + lerp(0.022, 0.016, k / 6), 0, z)); }
  const curve = new THREE.CatmullRomCurve3([...half.slice(1).reverse().map((q) => v3(-q.x, 0, q.z)), ...half], false, 'centripetal');
  curve.arcLengthDivisions = 400;
  let full = curve.getSpacedPoints(160);
  for (let it = 0; it < 14; it++) full = full.map((q, i) => (i === 0 || i === 160 ? q : q.clone().multiplyScalar(2).add(full[i - 1]).add(full[i + 1]).multiplyScalar(0.25)));
  const nOf = (l: V3[]) => l.map((_, i) => { const t = l[Math.min(i + 1, l.length - 1)].clone().sub(l[Math.max(i - 1, 0)]).normalize(); return v3(t.z, 0, -t.x); });
  // (closer points round the two corners, where it turns)
  full = full.filter((q, i) => i % (Math.abs(q.x) > 0.8 && q.z < -1.76 ? 2 : high ? 4 : 10) === 0 || i === 160);
  const out = nOf(full);
  const line = (d: number, y: number) => full.map((q, i) => { const w = v3(q.x - out[i].x * d, y - drop(Math.abs(q.x)), q.z - out[i].z * d); w.z = Math.min(w.z, zEnd); return w; });
  const prof = [[0.11, 0.091], [0.004, 0.0905], [0.001, 0.0895], [0, 0.087], [0, 0.081], [0.002, 0.079], [0.03, 0.078]];
  kit.add('liner', gridGeo([line(0.18, 0.093), line(0.1, 0.0905)], { flip: true }), null, 0.24);
  // (the weave laid along the blade by hand: box-mapped, one facet at 45 degrees lost it and drew white)
  const blade = gridGeo(prof.map(([d, y]) => line(d, y)), { flip: true }), bu = blade.attributes.uv; let s = 0;
  for (let j = 0; j < full.length; j++) { if (j) s += full[j].distanceTo(full[j - 1]); for (let i = 0, w = 0; i < prof.length; i++) { if (i) w += Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]); bu.setXY(i * full.length + j, s / 0.3, w / 0.3); } }
  kit.add('carbon', blade, null, 'keep');
  // (its two ends closed, square to the car at the arch's edge)
  for (const k of [0, full.length - 1]) { const e = prof.map(([d, y]) => line(d, y)[k]), m = e.map((q) => v3(q.x, 0.078 - drop(Math.abs(q.x)), q.z)); kit.add('dark', gridGeo([e, m], { flip: k === 0 }), null, 0.5); }
  const under = [line(0.028, 0.078), full.map((q) => v3(q.z > ze ? q.x - Math.sign(q.x) * 0.06 : clamp(q.x, -0.95, 0.95), 0.078 - drop(Math.abs(q.x)), Math.max(q.z, ze)))];
  kit.add('dark', gridGeo(under, { flip: true }), null, 0.5);
}
