// The nearest cars on High and Ultra (owner, 2026-12-23: "ultra graphics on pursuit need to be smoother and more polished"):
// real bodies. A loft whose sections are the same named lines all along the car (rocker, shoulder crease, waistline, glass,
// roof rail), so a crease is a crease from lamp to lamp; a shaped nose and tail; and patches on them for the lamps, the
// grille, the glass and the plate, which hero.ts draws in the shader. One geometry and one material for each class.
// Same length, width, height and wheels as the class it stands in for (TRAFFIC_SPECS): the hit boxes are what they were.
// Frame as the traffic's: -z forward, +x right, y up, origin on the ground at the middle. No real maker's shape or badge.
import * as THREE from 'three';
import { mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TRAFFIC_SPECS } from '../../preview/traffic';

/** what a triangle is made of (the attribute aMat; hero.ts has the same numbers) */
export const MAT = { paint: 0, trim: 1, glass: 2, chrome: 3, head: 4, tail: 5, grille: 6, plate: 7, dark: 8, red: 9, blue: 10, door: 11, roof: 12, tyre: 13, rim: 14, white: 15, disc: 16, steel: 17 } as const;
type V = [number, number, number];
export type HeroKind = 'sedan' | 'coupe' | 'suv' | 'pickup' | 'van';
export const HERO_KINDS: HeroKind[] = ['sedan', 'coupe', 'suv', 'pickup', 'van'];
interface Look {
  lead: number; cowl: number; sh: [number, number]; tail: number;            // bonnet's leading edge, its height at the glass, the shoulder crease front and back, the tail's top
  nose: number; corner: number; back: number; roofW: number; wF: number; wR: number;   // how far the nose leans, its corners' sweep in plan, the tail's lean, half the roof, the ends' share of the width
  cuts: number[]; gz: [number, number]; pillars: [number, number][]; bulge: number; lampH: number; lampW: number; grille: [number, number, number]; tailH: number; tailW: number;
}
const LOOK: Record<HeroKind, Look> = {
  sedan: { lead: 0.74, cowl: 0.93, sh: [0.7, 0.84], tail: 1.0, nose: 0.13, corner: 0.36, back: 0.09, roofW: 0.56, wF: 0.8, wR: 0.86, cuts: [-0.97, 0.08, 0.98], gz: [-0.72, 1.12], pillars: [[0.08, 0.05], [0.93, 0.03]], bulge: 0.022, lampH: 0.115, lampW: 0.42, grille: [0.42, 0.4, 0.66], tailH: 0.13, tailW: 0.44 },
  coupe: { lead: 0.66, cowl: 0.86, sh: [0.64, 0.79], tail: 0.93, nose: 0.15, corner: 0.4, back: 0.07, roofW: 0.54, wF: 0.8, wR: 0.88, cuts: [-0.8, 0.5], gz: [-0.55, 0.82], pillars: [[0.5, 0.05]], bulge: 0.03, lampH: 0.09, lampW: 0.4, grille: [0.5, 0.3, 0.5], tailH: 0.1, tailW: 0.62 },
  suv: { lead: 0.95, cowl: 1.1, sh: [0.86, 0.99], tail: 1.1, nose: 0.08, corner: 0.26, back: 0.05, roofW: 0.62, wF: 0.86, wR: 0.9, cuts: [-1.02, 0.1, 1.0], gz: [-0.8, 1.72], pillars: [[0.1, 0.05], [1.0, 0.05]], bulge: 0.026, lampH: 0.12, lampW: 0.36, grille: [0.52, 0.56, 0.86], tailH: 0.24, tailW: 0.24 },
  pickup: { lead: 1.17, cowl: 1.33, sh: [1.06, 1.16], tail: 1.3, nose: 0.06, corner: 0.18, back: 0.02, roofW: 0.68, wF: 0.9, wR: 0.96, cuts: [-1.14, -0.18, 0.4], gz: [-0.9, 0.4], pillars: [[-0.18, 0.06]], bulge: 0.034, lampH: 0.16, lampW: 0.3, grille: [0.58, 0.72, 1.06], tailH: 0.34, tailW: 0.14 },
  van: { lead: 1.02, cowl: 1.22, sh: [0.96, 1.06], tail: 2.45, nose: 0.1, corner: 0.26, back: 0.02, roofW: 0.86, wF: 0.86, wR: 0.95, cuts: [-1.82, -0.95, 0.35], gz: [-1.8, -1.0], pillars: [], bulge: 0.016, lampH: 0.2, lampW: 0.3, grille: [0.46, 0.6, 0.86], tailH: 0.52, tailW: 0.13 },
};
export const HERO_LOOK = LOOK;

/** triangles, each with what it is made of, a place on its patch (uv) and its distance to the nearest shut line (m) */
class Mesh {
  p: number[] = []; m: number[] = []; uv: number[] = []; cut: number[] = [];
  tri(a: V, b: V, c: V, mat: number, ua: number[] = [0, 0], ub: number[] = [0, 0], uc: number[] = [0, 0], ca = 1, cb = 1, cc = 1) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) < 1e-8) return;
    this.p.push(...a, ...b, ...c); this.m.push(mat, mat, mat); this.uv.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]); this.cut.push(ca, cb, cc);
  }
  /** corners in order round the face, seen from outside anticlockwise */
  quad(a: V, b: V, c: V, d: V, mat: number, u: number[][] = [[0, 0], [1, 0], [1, 1], [0, 1]], k: number[] = [1, 1, 1, 1]) {
    this.tri(a, b, c, mat, u[0], u[1], u[2], k[0], k[1], k[2]); this.tri(a, c, d, mat, u[0], u[2], u[3], k[0], k[2], k[3]);
  }
  /** a box by its corners, its top drawn in by tx, tz; `bev`: its edges read as rounded only by the crease angle */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mat: number, tx = 0, tz = 0) {
    const A: V = [x0, y0, z1], B: V = [x1, y0, z1], C: V = [x1, y0, z0], D: V = [x0, y0, z0], E: V = [x0 + tx, y1, z1 - tz], F: V = [x1 - tx, y1, z1 - tz], G: V = [x1 - tx, y1, z0 + tz], H: V = [x0 + tx, y1, z0 + tz];
    this.quad(A, B, F, E, mat); this.quad(B, C, G, F, mat); this.quad(C, D, H, G, mat); this.quad(D, A, E, H, mat); this.quad(E, F, G, H, mat); this.quad(D, C, B, A, mat);
  }
  /** a round bar from a to b */
  bar(a: V, b: V, r: number, mat: number, n = 8, caps = true) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A).normalize(), s = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), t = d.clone().cross(s);
    const at = (o: THREE.Vector3, k: number): V => { const g = (k / n) * Math.PI * 2, c = Math.cos(g) * r, q = Math.sin(g) * r; return [o.x + s.x * c + t.x * q, o.y + s.y * c + t.y * q, o.z + s.z * c + t.z * q]; };
    for (let k = 0; k < n; k++) { this.quad(at(A, k), at(A, k + 1), at(B, k + 1), at(B, k), mat); if (caps) { this.tri(at(B, k), at(B, k + 1), b, mat); this.tri(at(A, k + 1), at(A, k), a, mat); } }
  }
  done(crease = 0.62) {
    let g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.m.flatMap((m, i) => [m, this.cut[i]]), 2));      // (what it is made of, m to the nearest shut line)
    g = toCreasedNormals(g, crease); g = mergeVertices(g, 1e-4);
    return g;
  }
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k, cl = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ss = (a: number, b: number, x: number) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const path = (q: [number, number][]) => (z: number) => { if (z <= q[0][0]) return q[0][1]; for (let i = 1; i < q.length; i++) if (z <= q[i][0]) { const [a, b] = [q[i - 1], q[i]]; return mix(a[1], b[1], (z - a[0]) / Math.max(1e-6, b[0] - a[0])); } return q[q.length - 1][1]; };

/** where the wheels stand along the car, as the traffic's own (preview/traffic.ts zA) */
export const axlesOf = (kind: HeroKind): [number, number] => { const S = TRAFFIC_SPECS[kind], o = kind === 'van' ? -0.35 : -0.15; return [-S.wb / 2 + o, S.wb / 2 + o]; };

export function heroBody(kind: HeroKind): THREE.BufferGeometry {
  const S = TRAFFIC_SPECS[kind], K = LOOK[kind], g = new Mesh(), W = S.wid / 2, zF = -S.len / 2, zR = S.len / 2, axles = axlesOf(kind), R = S.r + 0.058;
  const van = kind === 'van', bed = kind === 'pickup', wag = kind === 'suv';
  // ---- the lines along the car
  const half = (z: number) => { const f = cl((z - zF) / 0.75), b = cl((zR - z) / 0.7); return W * Math.min(mix(K.wF, 1, 1 - (1 - f) ** 2.6), mix(K.wR, 1, 1 - (1 - b) ** 2.4)); };
  const sh = (z: number) => mix(K.sh[0], K.sh[1], ss(zF, zR, z));
  const deckY = van ? S.roof : bed ? S.belt : K.tail;
  // the middle line: bonnet, glass, roof, glass, deck (rounded where they meet)
  const raw = path([[zF, K.lead], [zF + 0.28, K.lead + (K.cowl - K.lead) * 0.42], [zF + 0.8, K.lead + (K.cowl - K.lead) * 0.78], [S.ws0, K.cowl], [S.ws1, S.roof - 0.035], [mix(S.ws1, S.bl0, 0.4), S.roof], [S.bl0 - (van ? 0.12 : 0.06), S.roof - (wag || van ? 0.03 : 0.045)],
    ...(van ? [[zR, S.roof - 0.09]] : wag ? [[S.bl0 + 0.05, S.roof - 0.1], [zR, K.tail]] : [[S.bl1, deckY + 0.012], [zR - 0.1, deckY], [zR, deckY - 0.012]]) as [number, number][]]);
  const mid = (z: number) => { let s = 0; for (let k = -2; k <= 2; k++) s += raw(cl(z + k * 0.03, zF, zR)); return s / 5; };
  // the waistline: the bonnet's edge, then rising along the glass to the deck
  const belt = (z: number) => Math.min(mid(z) - 0.012, z < S.ws0 ? mid(z) - 0.03 - 0.02 * cl((z - zF) / 0.6) : mix(K.cowl - 0.05, van ? S.belt + 0.05 : bed ? S.belt - 0.012 : K.tail - 0.03, ss(S.ws0, Math.min(zR, S.bl1), z)));
  const sill = (z: number) => S.sill + 0.05 * (1 - cl((z - zF) / 0.5)) + 0.09 * (1 - cl((zR - z) / 0.6));
  // how far the nose and the tail stand back at a height and a distance from the middle
  const front = (x: number, y: number) => zF + 0.02 + K.corner * Math.pow(cl(Math.abs(x) / (W * K.wF)), 3.4) * 0.8 + K.nose * Math.pow(cl((y - 0.44) / Math.max(0.1, K.lead - 0.44)), 1.7) + 0.07 * Math.pow(cl((0.42 - y) / 0.25), 1.5);
  const rear = (x: number, y: number) => zR - 0.02 - K.corner * 0.5 * Math.pow(cl(Math.abs(x) / (W * K.wR)), 3.6) - K.back * Math.pow(cl((y - 0.5) / Math.max(0.1, (van ? S.roof : deckY) - 0.5)), wag || van ? 1.2 : 0.8) - 0.1 * Math.pow(cl((0.46 - y) / 0.28), 1.4);
  const N = 16;                                   // the lines of a half section, 0 (under the rocker) to 15 (the middle)
  const section = (z: number, arch = true): [number, number][] => {
    const w = half(z), yS = sill(z), yH = Math.min(sh(z), belt(z) - 0.05), yB = belt(z), yT = mid(z), up = cl((yT - yB) / (S.roof - yB)), cab = Math.pow(ss(0.02, 0.5, up), 0.6);
    const base = w - 0.075, xr = mix(base, van ? K.roofW : K.roofW + 0.02, up), hx = [0.985, 0.96, 0.925, 0.88, 0.63, 0.32, 0], at = (k: number) => mix(hx[k] * base, k < 3 ? mix(base, xr, [0.05, 0.5, 0.9][k]) : k === 3 ? xr : xr * [0.73, 0.38, 0][k - 4], cab);
    const hoodY = (x: number) => yT - (yT - yB) * Math.pow(cl(Math.abs(x) / base), 3.2);
    const lift = z < S.ws0 + 0.1 ? K.bulge * cl((z - zF) / 0.4) : 0, y = (k: number) => mix(hoodY(hx[k] * base) + (k >= 4 && k < 6 ? lift : 0) * (k === 4 ? 1 : 0.8), k < 3 ? mix(yB + 0.008, yT - 0.055, [0.05, 0.5, 0.96][k]) : yT - [0.03, 0.009, 0.002, 0][k - 3], cab);
    const o: [number, number][] = [[w - 0.11, yS], [w - 0.02, yS + 0.012], [w - 0.012, yS + 0.085], [w - 0.03, yS + 0.125], [w - 0.018, mix(yS + 0.125, yH, 0.55)], [w - 0.002, yH - 0.045], [w - 0.004, yH], [w - 0.026, mix(yH, yB, 0.45)], [w - 0.05, yB],
      ...[0, 1, 2, 3, 4, 5, 6].map((k) => [at(k), y(k)] as [number, number])];
    if (arch) for (const za of axles) {
      const dz = Math.abs(z - za), Q = R + 0.12; if (dz >= Q) continue;
      const ya = dz < R ? S.r + Math.sqrt(R * R - dz * dz) : -1;
      for (let i = 0; i < 7; i++) {
        if (ya > yS && i < 6) o[i][1] = i < 2 ? ya : Math.max(o[i][1], mix(ya, yH, [0, 0, 0.14, 0.34, 0.62, 0.9][i]));
        const d = Math.hypot(dz, Math.max(0, o[i][1] - S.r)) - R; if (i) o[i][0] += 0.026 * Math.exp(-((d / 0.075) ** 2)) * (i > 5 ? 0.5 : 1);
      }
    }
    return o;
  };
  // ---- where the sections stand
  const zs: { z: number; arch: boolean }[] = [], add = (z: number, arch = true) => { if (z > zF + 0.001 && z < zR - 0.001) zs.push({ z, arch }); };
  for (let i = 1, n = Math.round(S.len / 0.17); i < n; i++) add(zF + (S.len * i) / n);
  for (const za of axles) { for (let k = 0; k <= 12; k++) add(za - R * Math.cos((Math.PI * k) / 12) * 0.99999); add(za - R - 0.001); add(za + R + 0.001); }
  const cuts = K.cuts; for (let i = 0; i < cuts.length; i++) { add(cuts[i]); add(cuts[i] - 0.04); add(cuts[i] + 0.04); }
  for (const [z, w] of K.pillars) { add(z - w); add(z + w); }
  for (const z of [S.ws0, S.ws0 + 0.05, S.ws1 - 0.03, S.ws1 + 0.03, S.bl0 - 0.05, S.bl0 + 0.02, S.bl1 - 0.04, S.bl1 + 0.03, K.gz[0], K.gz[1]]) add(z);
  zs.sort((a, b) => a.z - b.z);
  const keep = zs.filter((s, i) => !i || s.z - zs[i - 1].z > 0.0015 && (s.z - zs[i - 1].z > 0.012 || [...cuts, S.ws0, K.gz[0], K.gz[1]].some((c) => Math.abs(c - s.z) < 1e-6) || axles.some((a) => Math.abs(Math.abs(s.z - a) - R) < 0.05)));
  // the ends are not flat: their sections lean with the nose and the tail, and the next few follow less and less
  const rowAt = (z: number, end: -1 | 0 | 1): V[] => section(end < 0 ? zF : end > 0 ? zR : z).map(([x, y]) => {
    const f = front(x, y), b = rear(x, y); let q = end < 0 ? f : end > 0 ? b : z;
    if (!end) { const u = cl((z - zF) / 0.62), v = cl((zR - z) / 0.62); q = z + (f - zF) * (1 - u) ** 1.6 * 0.98 - (zR - b) * (1 - v) ** 1.6 * 0.98; }
    return [x, y, q];
  });
  const rows: { z: number; r: V[] }[] = [{ z: zF, r: rowAt(zF, -1) }, ...keep.map((s) => ({ z: s.z, r: rowAt(s.z, 0) })), { z: zR, r: rowAt(zR, 1) }];
  // ---- the skin
  const cutZ = (z: number) => Math.min(1, ...cuts.map((c) => Math.abs(z - c)));
  const glassEnd = K.gz[1], ws = (z: number) => z > S.ws0 + 0.045 && z < S.ws1 - 0.005, bl = (z: number) => !van && z > S.bl0 - (wag ? -0.02 : 0.02) && z < (wag ? zR - 0.02 : S.bl1 - 0.02);
  for (let i = 0; i + 1 < rows.length; i++) {
    const a = rows[i], b = rows[i + 1], z = (a.z + b.z) / 2, door = z > cuts[0] && z < cuts[cuts.length - 1];
    for (let j = 0; j + 1 < N; j++) {
      let m: number = MAT.paint;
      const cabin = z > S.ws0 && z < (van ? zR : S.bl1);
      if (j < 2) m = MAT.trim;
      else if (j >= 9 && j < 11 && cabin && z > K.gz[0] - 0.001 && z < glassEnd) m = K.pillars.some(([q, w]) => Math.abs(z - q) < w) ? MAT.dark : MAT.glass;
      else if (j >= 12 && (ws(z) || bl(z))) m = MAT.glass;
      else if (j === 8 && cabin && z > K.gz[0] - 0.2 && z < glassEnd + 0.05) m = MAT.dark;                 // the rubber along the glass's foot
      else if (bed && j >= 11 && z > S.bl1 + 0.06 && z < zR - 0.12) m = MAT.trim;                        // a soft cover over the bed
      else if (j >= 2 && j < 8 && door) m = MAT.door;
      else if (j >= 12 && z > S.ws1 && z < S.bl0 - 0.05) m = MAT.roof;
      // the shut lines: doors, the bonnet's edge, the boot's
      const col = (q: V[], n: number) => { const e = z < S.ws0 - 0.02 ? 12 : !van && !wag && !bed && z > S.bl1 + 0.02 ? 12 : -1; if (e < 0 || n < 10 || n > 14) return 1; return Math.hypot(q[n][0] - q[e][0], q[n][1] - q[e][1]); };
      const cut = (q: { z: number; r: V[] }, n: number) => Math.min(n >= 2 && n <= 8 ? cutZ(q.z) : 1, col(q.r, n));
      const P = [a.r[j], b.r[j], b.r[j + 1], a.r[j + 1]], k = [cut(a, j), cut(b, j), cut(b, j + 1), cut(a, j + 1)];
      // (glass: how far each point is from the pane's edge, for the dark band round it)
      const uv = m === MAT.glass ? [[j < 11 ? 0 : 1, 0], [j < 11 ? 0 : 1, 0], [j < 11 ? 0 : 1, 0], [j < 11 ? 0 : 1, 0]] : [[0, 0], [0, 0], [0, 0], [0, 0]];
      g.quad(P[0], P[3], P[2], P[1], m, [uv[0], uv[3], uv[2], uv[1]], [k[0], k[3], k[2], k[1]]);
      const F = (p: V): V => [-p[0], p[1], p[2]];
      g.quad(F(P[0]), F(P[1]), F(P[2]), F(P[3]), m, uv, k);
    }
  }
  // ---- the nose and the tail: from the end section's side edges across, its top edge the bonnet's (the deck's) own
  for (const end of [-1, 1] as const) {
    const e = end < 0 ? rows[0].r : rows[rows.length - 1].r, f = end < 0 ? front : rear, top = 8, xs = e.slice(top).map((p) => p[0] / e[top][0]), us = [...xs, ...xs.slice(0, -1).reverse().map((x) => -x)];
    const yTop = e.slice(top).map((p) => p[1]), yt = [...yTop, ...yTop.slice(0, -1).reverse()], M = 12, grid: V[][] = [];
    for (let r = 0; r <= M; r++) {
      const t = (r / M) * top, i = Math.min(top - 1, Math.floor(t)), k = t - i, ex = mix(e[i][0], e[i + 1][0], k), ey = mix(e[i][1], e[i + 1][1], k), s = r / M;
      grid.push(us.map((u, n) => { const x = u * ex, y = ey + (yt[n] - e[top][1]) * s * s; return r === M ? [u * e[top][0], yt[n], f(u * e[top][0], yt[n])] : [x, y, f(x, y)]; }));
    }
    for (let r = 0; r < M; r++) for (let n = 0; n + 1 < us.length; n++) {
      const A = grid[r][n], B = grid[r][n + 1], C = grid[r + 1][n + 1], D = grid[r + 1][n], m = r < 2 ? MAT.trim : MAT.paint;
      if (end < 0) g.quad(A, B, C, D, m); else g.quad(B, A, D, C, m);
    }
  }
  // ---- patches laid on the ends: `off` proud of the skin (negative: let in)
  const patch = (end: -1 | 1, x0: number, x1: number, y0: (u: number) => number, y1: (u: number) => number, m: number, off = 0.005, n = 8, rowsN = 2, flip = false) => {
    const f = end < 0 ? front : rear, P = (i: number, j: number): V => { const u = i / n, x = mix(x0, x1, u), y = mix(y0(u), y1(u), j / rowsN); return [x, y, f(x, y) + end * off]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < rowsN; j++) {
      const q: V[] = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], w = (a: number, b: number) => [flip ? 1 - a / n : a / n, b / rowsN], u = [w(i, j), w(i + 1, j), w(i + 1, j + 1), w(i, j + 1)];
      if ((x1 > x0) === (end > 0)) g.quad(q[0], q[1], q[2], q[3], m, u); else g.quad(q[1], q[0], q[3], q[2], m, [u[1], u[0], u[3], u[2]]);
    }
  };
  const flat = (y: number) => () => y, wF = W * K.wF, wR = W * K.wR, top = K.lead - 0.035;
  const [gw, g0, g1] = K.grille;
  for (const s of [1, -1]) {
    // lamps: from beside the grille out round the corner, sweeping up a little
    const x0 = Math.max(gw * W * 0.98, wF - K.lampW) + 0.02, y1 = (u: number) => top - 0.012 + 0.012 * u, y0 = (u: number) => top - 0.012 - K.lampH * (1 - 0.35 * u) + (van || bed ? 0 : 0.02 * u);
    patch(-1, s * x0, s * (wF - 0.02), y0, y1, MAT.head, 0.006, 10, 3);
    patch(-1, s * (x0 - 0.012), s * (wF - 0.008), (u) => y0(u) - 0.012, (u) => y1(u) + 0.01, MAT.dark, 0.003, 10, 3);
    // the lower corner ducts
    patch(-1, s * wF * 0.62, s * wF * 0.93, flat(sill(zF) + 0.12), (u) => sill(zF) + 0.2 + 0.05 * u, MAT.grille, 0.004, 5, 1);
    const ty = van ? 1.25 : bed || wag ? K.tail - 0.1 : deckY - 0.075, tx = wR - 0.03;
    patch(1, s * (tx - K.tailW), s * tx, flat(ty - K.tailH), (u) => ty + (van || bed ? 0 : 0.012 * u), MAT.tail, 0.006, 8, 3);
    patch(1, s * (tx - K.tailW - 0.012), s * (tx + 0.012), flat(ty - K.tailH - 0.012), flat(ty + 0.022), MAT.dark, 0.003, 8, 3);
    patch(1, s * (wR * 0.66), s * (wR * 0.86), flat(sill(zR) + 0.15), flat(sill(zR) + 0.175), MAT.tail, 0.005, 3, 1);                 // a reflector (red with no light in it)
    if (!van && !bed) { const x = s * wR * 0.6, y = sill(zR) + 0.075, z = rear(x, y); g.bar([x, y, z - 0.12], [x, y, z + 0.018], 0.042, MAT.chrome, 12, false); g.bar([x, y, z - 0.1], [x, y, z - 0.05], 0.036, MAT.dark, 12); }
  }
  // the grille, its frame, the lower intake, the plates
  const gx = gw * W;
  patch(-1, -gx, gx, flat(g0), flat(Math.min(g1, top - 0.03)), MAT.grille, 0.005, 12, 3);
  for (const [a, b] of [[g0 - 0.014, g0], [Math.min(g1, top - 0.03), Math.min(g1, top - 0.03) + 0.014]]) patch(-1, -gx - 0.012, gx + 0.012, flat(a), flat(b), kind === 'coupe' ? MAT.dark : MAT.chrome, 0.012, 12, 1);
  for (const s of [1, -1]) patch(-1, s * gx, s * (gx + 0.012), flat(g0), flat(Math.min(g1, top - 0.03)), kind === 'coupe' ? MAT.dark : MAT.chrome, 0.012, 1, 3);
  patch(-1, -wF * 0.56, wF * 0.56, flat(sill(zF) + 0.08), flat(sill(zF) + 0.17), MAT.grille, 0.004, 10, 1);
  patch(-1, -0.155, 0.155, flat(g0 - 0.09), flat(g0 + 0.06), MAT.plate, 0.022, 2, 1);
  const py = van ? 0.72 : bed ? 0.66 : wag ? 0.74 : deckY - 0.36;
  patch(1, -0.27, 0.27, flat(py - 0.05), flat(py + 0.17), MAT.dark, 0.002, 4, 2); patch(1, -0.155, 0.155, flat(py - 0.03), flat(py + 0.122), MAT.plate, 0.008, 2, 1, false);
  patch(1, -wR * 0.8, wR * 0.8, flat(sill(zR) + 0.012), flat(sill(zR) + 0.12), MAT.trim, 0.012, 10, 1);
  // the tail's shut line under the lamps (a tailgate's, a boot's), a third lamp under the glass
  if (!van) patch(1, -wR * 0.86, wR * 0.86, flat(bed ? 0.62 : 0.56), flat(bed ? 0.627 : 0.567), MAT.dark, 0.002, 10, 1); else patch(1, -0.005, 0.005, flat(0.6), flat(2.3), MAT.dark, 0.004, 1, 10);
  if (kind === 'coupe') patch(1, -(wR - 0.03 - K.tailW), wR - 0.03 - K.tailW, flat(deckY - 0.1), flat(deckY - 0.088), MAT.tail, 0.006, 6, 1);      // (a thin bar of light joins the lamps)
  { const z = wag ? S.bl0 + 0.03 : van ? zR - 0.1 : S.bl0 + 0.04, y = mid(z); g.box(-0.16, 0.16, y - 0.012, y + 0.012, z - 0.03, z + 0.03, MAT.tail); }
  // ---- door mirrors, handles, the roof's rails, the wipers
  for (const s of [1, -1]) {
    const z = S.ws0 + (van ? 0.35 : 0.3), y = belt(z) + 0.035, x = half(z) - 0.05, big = van || bed || wag ? 1.25 : 1, P = (dx: number, dy: number, dz: number): V => [s * (x + dx * big), y + dy * big, z + dz];
    g.bar(P(-0.03, 0, 0), P(0.09, 0.015, 0.01), 0.016, MAT.dark, 6);
    // the pod: a rounded wedge, its glass to the back
    const ring = (dx: number, h: number, d: number, dz: number): V[] => [P(dx, 0.045 - h, dz + d), P(dx, 0.045 - h, dz - d * 0.4), P(dx, 0.045 - h * 0.4, dz - d), P(dx, 0.045 + h * 0.6, dz - d * 0.8), P(dx, 0.045 + h, dz - d * 0.2), P(dx, 0.045 + h, dz + d)];
    const rr = [ring(0.055, 0.03, 0.03, 0.01), ring(0.075, 0.055, 0.048, 0.005), ring(0.15, 0.062, 0.052, 0.01), ring(0.215, 0.05, 0.042, 0.03), ring(0.23, 0.025, 0.02, 0.04)];
    for (let i = 0; i + 1 < rr.length; i++) for (let k = 0; k < 6; k++) { const a = rr[i][k], b = rr[i][(k + 1) % 6], c = rr[i + 1][(k + 1) % 6], d = rr[i + 1][k], m = k === 5 ? MAT.chrome : MAT.paint; if (s > 0) g.quad(a, d, c, b, m); else g.quad(a, b, c, d, m); }
    for (let i = 0; i + 1 < cuts.length; i++) {
      if (van && i > 0) break; const hz = cuts[i + 1] - 0.16, hy = mix(sh(hz), belt(hz), 0.2), hx = half(hz) - 0.004;
      if (s > 0) g.box(hx - 0.02, hx + 0.02, hy - 0.013, hy + 0.013, hz - 0.1, hz + 0.1, MAT.door, 0.008, 0.02); else g.box(-hx - 0.02, -hx + 0.02, hy - 0.013, hy + 0.013, hz - 0.1, hz + 0.1, MAT.door, 0.008, 0.02);
    }
    if (wag) g.bar([s * (K.roofW - 0.03), S.roof + 0.035, S.ws1 + 0.25], [s * (K.roofW - 0.03), S.roof + 0.02, S.bl0 - 0.2], 0.014, MAT.dark, 6);
    // the wells: a dark tunnel over each wheel, shut on the inside
    for (const za of axles) {
      const n = 10, xo = half(za) - 0.03, xi = xo - 0.34, q = (k: number, x: number): V => { const a = (Math.PI * k) / n, rr2 = R * 0.995; return [s * x, S.r + rr2 * Math.sin(a), za - rr2 * Math.cos(a)]; };
      for (let k = 0; k < n; k++) { const a = q(k, xi), b = q(k, xo), c = q(k + 1, xo), d = q(k + 1, xi); if (s > 0) g.quad(a, d, c, b, MAT.dark); else g.quad(a, b, c, d, MAT.dark); const m: V = [s * xi, S.r * 0.6, za]; if (s > 0) g.tri(q(k, xi), m, q(k + 1, xi), MAT.dark); else g.tri(q(k, xi), q(k + 1, xi), m, MAT.dark); }
    }
  }
  // the floor, so no light comes up under the doors
  { const x = W - 0.13, y = S.sill + 0.03, xw = W - 0.42; g.quad([-x, y, axles[1] - R], [-x, y, axles[0] + R], [x, y, axles[0] + R], [x, y, axles[1] - R], MAT.dark); for (const [a, b] of [[zF + 0.3, axles[0] + R], [axles[1] - R, zR - 0.2]]) g.quad([-xw, y, b], [-xw, y, a], [xw, y, a], [xw, y, b], MAT.dark); }
  const out = g.done(); out.name = 'hero-' + kind; return out;
}

/** one wheel, a radius of 1 and 1 m wide along x (scaled by the instance): a tyre with a shoulder and a sidewall, a rim lip, five split spokes over a brake disc */
export function heroWheel(): THREE.BufferGeometry {
  const g = new Mesh(), n = 28, side: [number, number, number][] = [[0.0, 0.985, MAT.tyre], [0.075, 1, MAT.tyre], [0.1, 0.975, MAT.tyre], [0.115, 0.9, MAT.tyre], [0.118, 0.8, MAT.tyre], [0.105, 0.735, MAT.tyre], [0.112, 0.725, MAT.rim], [0.112, 0.69, MAT.rim], [0.085, 0.665, MAT.rim], [-0.03, 0.63, MAT.dark]];
  const at = (x: number, r: number, k: number, s: number): V => { const a = (k / n) * Math.PI * 2; return [s * x, r * Math.sin(a), r * Math.cos(a)]; };
  for (const s of [1, -1]) {
    for (let i = 0; i + 1 < side.length; i++) for (let k = 0; k < n; k++) {
      const [x0, r0, m] = side[i], [x1, r1] = side[i + 1], a = at(x0, r0, k, s), b = at(x0, r0, k + 1, s), c = at(x1, r1, k + 1, s), d = at(x1, r1, k, s);
      if (s > 0) g.quad(a, d, c, b, m); else g.quad(a, b, c, d, m);
    }
    // the brake disc, then the spokes: ten arms in pairs from the hub to the lip
    for (let k = 0; k < n; k++) { const a = at(-0.02, 0.6, k, s), b = at(-0.02, 0.6, k + 1, s), o: V = [s * -0.02, 0, 0]; if (s > 0) g.tri(o, b, a, MAT.disc, [0, 0], [1, 0], [1, 0]); else g.tri(o, a, b, MAT.disc, [0, 0], [1, 0], [1, 0]); }
    for (let q = 0; q < 5; q++) for (const e of [-1, 1]) {
      const a0 = (q / 5) * Math.PI * 2 + e * 0.13, a1 = (q / 5) * Math.PI * 2 + e * 0.21, w0 = 0.055, w1 = 0.042;
      const P = (r: number, a: number, w: number, x: number): V => [s * x, r * Math.sin(a) + w * Math.cos(a), r * Math.cos(a) - w * Math.sin(a)];
      const A = P(0.12, a0, -w0, 0.075), B = P(0.12, a0, w0, 0.075), C = P(0.7, a1, w1, 0.1), D = P(0.7, a1, -w1, 0.1), Ab = P(0.12, a0, -w0 * 1.3, 0.01), Bb = P(0.12, a0, w0 * 1.3, 0.01), Cb = P(0.68, a1, w1 * 1.4, 0.03), Db = P(0.68, a1, -w1 * 1.4, 0.03);
      const f = (p: V, r: V, t: V, u: V) => { if (s > 0) g.quad(p, r, t, u, MAT.rim); else g.quad(u, t, r, p, MAT.rim); };
      f(A, D, C, B); f(Ab, Db, D, A); f(B, C, Cb, Bb);
    }
    for (let k = 0; k < 12; k++) { const h = (r: number, x: number, j: number): V => { const a = (j / 12) * Math.PI * 2; return [s * x, r * Math.sin(a), r * Math.cos(a)]; }, a = h(0.17, 0.07, k), b = h(0.17, 0.07, k + 1), c = h(0.12, 0.092, k + 1), d = h(0.12, 0.092, k), o: V = [s * 0.094, 0, 0]; if (s > 0) { g.quad(a, d, c, b, MAT.rim); g.tri(o, c, d, MAT.dark); } else { g.quad(a, b, c, d, MAT.rim); g.tri(o, d, c, MAT.dark); } }
  }
  const out = g.done(0.7); out.name = 'hero-wheel'; return out;
}

/** what Coast Patrol's cars wear over the body: the light bar, the push bar, the spotlight, two aerials. y of the bar from the roof under it */
export function heroGear(kind: 'sedan' | 'suv', roof: number): THREE.BufferGeometry {
  const S = TRAFFIC_SPECS[kind], K = LOOK[kind], g = new Mesh(), F = -S.len / 2, y = roof, z = -0.1, wag = kind === 'suv';
  // the bar: low, swept back at its ends, on two feet; twelve cells of light a side, white ones in the middle
  for (const s of [1, -1]) g.box(s * 0.42 - 0.05, s * 0.42 + 0.05, y - 0.02, y + 0.045, z - 0.06, z + 0.06, MAT.dark, 0.01, 0.01);
  const bow = (x: number) => z + 0.1 * Math.pow(Math.abs(x) / 0.64, 2.4), D = 0.135, n = 7;
  const xs = Array.from({ length: n * 2 + 1 }, (_, i) => ((i - n) / n) * 0.64);
  for (let i = 0; i < n * 2; i++) {
    const a = xs[i], b = xs[i + 1], za = bow(a), zb = bow(b), mid = (a + b) / 2, m = Math.abs(mid) < 0.09 ? MAT.white : mid < 0 ? MAT.red : MAT.blue, u0 = i / (n * 2), u1 = (i + 1) / (n * 2);
    const ring = (x: number, q: number): V[] => [[x, y + 0.045, q + D], [x, y + 0.062, q + D + 0.012], [x, y + 0.115, q + D], [x, y + 0.135, q + D * 0.62], [x, y + 0.135, q - D * 0.62], [x, y + 0.115, q - D], [x, y + 0.062, q - D - 0.012], [x, y + 0.045, q - D]];
    const A = ring(a, za), B = ring(b, zb);
    for (let k = 0; k < 7; k++) { const lens = k === 1 || k === 5 || k === 2 || k === 4, mat = lens ? m : MAT.dark; g.quad(A[k], B[k], B[k + 1], A[k + 1], mat, [[u0 * 14, k === 1 || k === 4 ? 0 : 0.6], [u1 * 14, k === 1 || k === 4 ? 0 : 0.6], [u1 * 14, k === 1 || k === 4 ? 0.6 : 1], [u0 * 14, k === 1 || k === 4 ? 0.6 : 1]]); }
    g.quad(A[7], B[7], B[0], A[0], MAT.dark);
  }
  for (const s of [1, -1]) { const x = s * 0.64, q = bow(x), c: V[] = [[x, y + 0.045, q + D], [x, y + 0.115, q + D], [x, y + 0.135, q + D * 0.6], [x, y + 0.135, q - D * 0.6], [x, y + 0.115, q - D], [x, y + 0.045, q - D]], o: V = [x + s * 0.03, y + 0.09, q + 0.02], m = s < 0 ? MAT.red : MAT.blue; for (let k = 0; k < 6; k++) { const a = c[k], b = c[(k + 1) % 6]; if (s > 0) g.tri(o, b, a, m, [0.5, 0.5], [0.2, 0.2], [0.8, 0.8]); else g.tri(o, a, b, m, [0.5, 0.5], [0.2, 0.2], [0.8, 0.8]); } }
  // the push bar: two uprights with a rolled head, three rails, wings round the lamps
  const h = wag ? 1.02 : 0.8, lo = wag ? 0.38 : 0.3, f = F - 0.1;
  for (const s of [1, -1]) {
    g.box(s * 0.3 - 0.028, s * 0.3 + 0.028, lo, h, f - 0.05, f + 0.03, MAT.steel, 0, 0.012);
    g.bar([s * 0.3, h * 0.72, f], [s * 0.3, h * 0.72, F + 0.2], 0.022, MAT.steel, 6); g.bar([s * 0.3, lo + 0.06, f], [s * 0.3, lo + 0.06, F + 0.16], 0.022, MAT.steel, 6);
    g.bar([s * 0.3, h - 0.05, f - 0.01], [s * (S.wid / 2 - 0.12), h - 0.1, F + 0.08], 0.021, MAT.steel, 8); g.bar([s * 0.3, lo + 0.1, f - 0.01], [s * (S.wid / 2 - 0.12), lo + 0.13, F + 0.08], 0.021, MAT.steel, 8); g.bar([s * (S.wid / 2 - 0.12), h - 0.1, F + 0.08], [s * (S.wid / 2 - 0.12), lo + 0.13, F + 0.08], 0.021, MAT.steel, 8);
    g.box(s * 0.16 - 0.075, s * 0.16 + 0.075, h - 0.13, h - 0.085, f - 0.075, f - 0.045, s < 0 ? MAT.red : MAT.blue);                 // two lamps in it
  }
  for (const q of [h - 0.05, mix(lo, h, 0.5), lo + 0.07]) g.bar([-0.3, q, f - 0.01], [0.3, q, f - 0.01], 0.024, MAT.steel, 8, false);
  // the spotlight on the driver's pillar, two aerials on the back
  { const zs = S.ws0 + 0.3, ys = K.cowl + 0.12, xs2 = -(S.wid / 2 - 0.1); g.bar([xs2 + 0.06, ys - 0.02, zs + 0.03], [xs2 - 0.03, ys + 0.03, zs - 0.02], 0.012, MAT.dark, 6); g.bar([xs2 - 0.04, ys + 0.05, zs - 0.1], [xs2 - 0.04, ys + 0.05, zs + 0.03], 0.062, MAT.chrome, 12); }
  for (const [x, l] of [[-0.42, 0.42], [0.36, 0.3]] as const) { const za = wag ? 1.35 : 1.75, ya = wag ? S.roof - 0.01 : K.tail; g.bar([x, ya, za], [x, ya + 0.04, za], 0.022, MAT.dark, 6); g.bar([x, ya + 0.03, za], [x, ya + l, za + 0.05], 0.0045, MAT.dark, 4); }
  const out = g.done(0.7); out.name = 'hero-gear-' + kind; return out;
}

/** where a class's lamps shine from: a headlamp's and a tail lamp's middle (x, y, z; the other side is -x) */
export function heroLamps(kind: HeroKind): { head: [number, number, number]; tail: [number, number, number] } {
  const S = TRAFFIC_SPECS[kind], K = LOOK[kind], W = S.wid / 2, wR = W * K.wR, ty = kind === 'van' ? 1.25 : kind === 'pickup' || kind === 'suv' ? K.tail - 0.1 : K.tail - 0.075;
  return { head: [W * K.wF - K.lampW * 0.5, K.lead - 0.05 - K.lampH * 0.5, -S.len / 2 - 0.04], tail: [wR - 0.03 - K.tailW * 0.5, ty - K.tailH * 0.5, S.len / 2 + 0.03] };
}
