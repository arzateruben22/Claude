// Nail plates for the driver's hands, laid on the fingertips' actual skin (sampled from the hand's distance field):
// tucked under the cuticle at the base and into the side folds, standing a fraction of a millimetre proud of the
// skin, curved across, and running on past the fingertip as the free edge (short on the male hands, longer and
// rounded on the female ones). Each plate is a thin closed shell so the free edge has a visible thickness.
// Built in the grip frame G (mm), like the hand.
import { Anatomy, Digit, V3, add, cross, dot, madd, mul, norm, sub, rimSdfG } from './hands-sdf';

// a point pushed out of the rim (G, mm) until it is `clear` off the leather
let rounded = false;   // a plate for the moulded hands (tools/wheel-hands): its base a half round, its sides standing clear of thinned skin, more rows at its ends
let rimNow: ((x: number, y: number, z: number) => number) | null = rimSdfG;   // (null: a hand that holds nothing)
function offRim(p: V3, clear: number): V3 {
  const rim = rimNow; if (!rim) return p;
  const d = rim(p[0], p[1], p[2]);
  if (d >= clear) return p;
  const e = 0.05;
  const g = norm([rim(p[0] + e, p[1], p[2]) - rim(p[0] - e, p[1], p[2]), rim(p[0], p[1] + e, p[2]) - rim(p[0], p[1] - e, p[2]), rim(p[0], p[1], p[2] + e) - rim(p[0], p[1], p[2] - e)]);
  return madd(p, g, clear - d);
}

export interface NailGeometry {
  pos: number[]; nrm: number[]; idx: number[];
  nail: number[];          // vec4 per vertex: mm from the cuticle, across (-1..1), where the free edge starts, length
}

// the distance along the ray from p in direction d to the skin (the field's zero), or -1
function hit(A: Pick<Anatomy, 'field' | 'digits'>, p: V3, d: V3, t0: number, t1: number) {
  const f = A.field;
  const at = (t: number) => { const q = madd(p, d, t); return f.eval(q[0], q[1], q[2], null, 0); };
  let a = t0, fa = at(a), b = t1, fb = at(b);
  if (fa > 0 || fb < 0) return -1;
  for (let i = 0; i < 22; i++) { const m = (a + b) / 2, fm = at(m); if (fm < 0) { a = m; fa = fm; } else { b = m; fb = fm; } }
  return (a + b) / 2;
}

export function buildNails(A: Pick<Anatomy, 'field' | 'digits'>, female: boolean, quality: 'phone' | 'high' | [number, number], rim: typeof rimNow = rimSdfG, set = false): NailGeometry {
  rimNow = rim; rounded = set;
  const out: NailGeometry = { pos: [], nrm: [], idx: [], nail: [] };
  const [nr, nc] = quality === 'high' ? [14, 9] : quality === 'phone' ? [9, 6] : quality;
  for (const g of A.digits) addNail(A, g, female, nr, nc, out);
  return out;
}

function addNail(A: Pick<Anatomy, 'field' | 'digits'>, g: Digit, female: boolean, nr: number, nc: number, out: NailGeometry) {
  const J2 = g.joints[2], J3 = g.joints[3], d = g.dirs[2], u = norm(sub(g.dorsal[2], mul(d, dot(g.dorsal[2], d))));
  const l = cross(d, u);
  const L3 = Math.hypot(...sub(J3, J2));
  const thumb = g.name === 'thumb';
  const Ln = g.nail.len, Wn = g.nail.width, Fe = g.nail.free * (thumb ? 0.85 : 1);
  const sh = L3 - (thumb ? 2.8 : 2.4);              // where the nail leaves the fingertip (the hyponychium)
  const s0 = sh - Ln;                                 // the cuticle
  const total = Ln + Fe;
  // top surface rows: attached part sampled on the skin, the free edge carried on past the fingertip
  const rows: { p: V3; n: V3; s: number; w: number }[][] = [];
  const T = female ? 0.42 : 0.3;                          // plate thickness (mm)
  const centre: V3[] = [];
  let prevR: number[] = [];
  for (let i = 0; i <= nr; i++) {
    const t = rounded ? 0.45 * (i / nr) + 0.55 * (0.5 - 0.5 * Math.cos((i / nr) * Math.PI)) : i / nr, s = s0 + t * total;
    const row: { p: V3; n: V3; s: number; w: number }[] = [];
    // outline: a rounded base, straight sides, and a rounded (female: oval) free edge
    const e0 = Math.min(1, (s - s0) / (Ln * 0.34)), base = rounded ? 0.4 + 0.6 * Math.sqrt(Math.max(0, 1 - (1 - e0) ** 2)) : 0.78 + 0.22 * Math.min(1, Math.sqrt(Math.max(0, (s - s0) / 2.6)));
    let hw = (Wn / 2) * base;
    if (s > sh) {
      const e = (s - sh) / (Fe + (female ? 0.4 : 0.9));
      // the female free edge an oval (no square corners), the male one a short rounded rim
      hw *= female ? Math.sqrt(Math.max(0.02, 1 - e * e)) : Math.pow(Math.max(0.02, 1 - Math.pow(e, 4)), 0.5);
    }
    if (i === nr) hw *= rounded ? 1 : female ? 0.35 : 0.6;
    // the skin under each column first: a ray that finds no skin (it ran on into a neighbouring finger, pressed
    // against this one) takes its neighbour's depth, not a fixed guess that left the plate's corner standing in the air
    const sa = Math.min(s, sh), ax = madd(J2, d, sa);
    const dirs: V3[] = [], rs: number[] = [];
    for (let j = 0; j <= nc; j++) {
      const w = (j / nc) * 2 - 1;
      // the plate is flatter across than the finger: aim the ray to the plate's own arch
      dirs.push(norm(add(mul(u, 7.5), mul(l, w * hw))));
      rs.push(hit(A, ax, dirs[j], 0, 16));
    }
    for (let j = 0; j <= nc; j++) if (rs[j] < 0) {
      let best = -1, bd = 1e9;
      for (let m = 0; m <= nc; m++) if (rs[m] >= 0 && Math.abs(m - j) < bd) { bd = Math.abs(m - j); best = m; }
      rs[j] = best >= 0 ? rs[best] : prevR[j] ?? 6;
    }
    prevR = rs;
    for (let j = 0; j <= nc; j++) {
      const w = (j / nc) * 2 - 1, dir = dirs[j], r = rs[j];
      // standing proud of the skin, tucked at the cuticle and into the side folds
      const lift = (0.38 * Math.min(1, Math.max(0, (s - s0 - 0.15) / 1.3)) - 0.16 * (1 - Math.min(1, (s - s0) / 1.3))) * (1 - (rounded ? 0.45 : 0.8) * Math.pow(Math.abs(w), 3)) + (rounded ? 0.12 : 0);
      let p = madd(ax, dir, r + lift);
      if (s > sh) {
        // past the fingertip: continue along the plate's line, drooping a little
        const e = s - sh;
        // (the female free edge bends 10-15 deg down to follow the fingertip, and curves across like a real plate)
        p = madd(madd(p, d, e), u, female ? -0.04 * e * e - 0.14 * e - 0.15 * Wn * w * w * Math.min(1, e / 1.5) * 0.5 : -0.022 * e * e - 0.05 * e);
      }
      // never into the leather: the long free edges of the fingertips curled round the inner edge ran into the rim,
      // and the plates' cut edges showed as white serrations (the clear coat reflecting the sky) along the fingers
      p = offRim(p, 0.35 + T);
      row.push({ p, n: dir, s: s - s0, w });
    }
    rows.push(row);
    centre.push(row[nc >> 1].p);
  }
  // normals of the top surface from the grid
  const base = out.pos.length / 3;
  const top: V3[][] = rows.map((row, i) => row.map((v, j) => {
    const a = rows[Math.min(nr, i + 1)][j].p, b = rows[Math.max(0, i - 1)][j].p, c = row[Math.min(nc, j + 1)].p, e = row[Math.max(0, j - 1)].p;
    let n = norm(cross(sub(c, e), sub(a, b)));
    if (dot(n, v.n) < 0) n = mul(n, -1);
    return n;
  }));
  // (rim vertices carry a negative length: the shader shades the plate's cut edge with the bed's colour, matte)
  const push = (p: V3, n: V3, s: number, w: number, rim = false) => { out.pos.push(...p); out.nrm.push(...n); out.nail.push(s, w, Ln, rim ? -total : total); return out.pos.length / 3 - 1; };
  const vt: number[][] = [], vb: number[][] = [];
  rows.forEach((row, i) => { vt.push(row.map((v, j) => push(v.p, top[i][j], v.s, v.w))); });
  rows.forEach((row, i) => { vb.push(row.map((v, j) => push(madd(v.p, top[i][j], -T), mul(top[i][j], -1), v.s, v.w))); });
  const quad = (a: number, b: number, c: number, e: number) => out.idx.push(a, b, c, a, c, e);
  for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) {
    quad(vt[i][j], vt[i + 1][j], vt[i + 1][j + 1], vt[i][j + 1]);
    quad(vb[i][j], vb[i][j + 1], vb[i + 1][j + 1], vb[i + 1][j]);
  }
  // the rim of the shell: its own vertices so the edge shades crisply
  const ring: [number, number][] = [];
  for (let j = 0; j <= nc; j++) ring.push([0, j]);
  for (let i = 1; i <= nr; i++) ring.push([i, nc]);
  for (let j = nc - 1; j >= 0; j--) ring.push([nr, j]);
  for (let i = nr - 1; i >= 1; i--) ring.push([i, 0]);
  const cen = centre[nr >> 1];
  // a short (male) free edge has no visible thickness: no rim at all (its outward normals caught the sky as a white
  // crescent round every fingertip)
  for (let k = 0; k < ring.length && Fe >= 0.5; k++) {
    const [i0, j0] = ring[k], [i1, j1] = ring[(k + 1) % ring.length];
    if (i0 === 0 && i1 === 0) continue;      // the base is tucked under the cuticle: no visible edge there
    const a = rows[i0][j0], b = rows[i1][j1];
    const ta = top[i0][j0], tb = top[i1][j1];
    const outward = norm(sub(lerpV(a.p, b.p), cen));
    const a0 = push(a.p, outward, a.s, a.w, true), b0 = push(b.p, outward, b.s, b.w, true);
    const a1 = push(madd(a.p, ta, -T), outward, a.s, a.w, true), b1 = push(madd(b.p, tb, -T), outward, b.s, b.w, true);
    quad(a0, a1, b1, b0);
  }
  // make every triangle face outward (the shell's winding depends on the finger's side)
  orient(out, base, cen);
}

function lerpV(a: V3, b: V3): V3 { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; }

// flip any triangle (of this nail's) whose winding disagrees with its vertices' normals
function orient(o: NailGeometry, firstVert: number, _c: V3) {
  for (let t = 0; t < o.idx.length; t += 3) {
    const a = o.idx[t], b = o.idx[t + 1], c = o.idx[t + 2];
    if (a < firstVert) continue;
    const pa: V3 = [o.pos[a * 3], o.pos[a * 3 + 1], o.pos[a * 3 + 2]], pb: V3 = [o.pos[b * 3], o.pos[b * 3 + 1], o.pos[b * 3 + 2]], pc: V3 = [o.pos[c * 3], o.pos[c * 3 + 1], o.pos[c * 3 + 2]];
    const fn = cross(sub(pb, pa), sub(pc, pa));
    const vn: V3 = [o.nrm[a * 3] + o.nrm[b * 3] + o.nrm[c * 3], o.nrm[a * 3 + 1] + o.nrm[b * 3 + 1] + o.nrm[c * 3 + 1], o.nrm[a * 3 + 2] + o.nrm[b * 3 + 2] + o.nrm[c * 3 + 2]];
    if (dot(fn, vn) < 0) { o.idx[t + 1] = c; o.idx[t + 2] = b; }
  }
}

// ------------------------------------------------------------------------------------------------ a nail set in its skin
/** the moulded hands' nails (tools/wheel-hands): rings round the nail's own outline, from the skin a little way off, over the fold it is set
 *  between, down into the line round it, and over the plate. `part` 0 is skin; on the plate 1 at the cuticle, 1.9 where it leaves the flesh, on to 3 */
export interface SetNails { pos: number[]; nrm: number[]; idx: number[]; part: number[]; across: number[]; /** points a digit (index .. little, thumb), and where each starts */ from: number[];
  /** is this place on the skin well inside a nail's outline (the plate lies over it)? `digit`: that one's nail alone */ under(p: V3, digit?: number): boolean }
export interface NailLook { /** the plate's length against the end segment's, its half width against the digit's */ long: number; wide: number; /** how far past the flesh it runs (mm); how round its end is (2 an ellipse, more squarer), how much it narrows there */ free: number; tip: number; narrow: number }
export function setNails(digits: Digit[], dist: (digit: number, x: number, y: number, z: number) => number, look: NailLook, rim: typeof rimNow = null, /** how finely: 2 at the wheel, 1 and 0 for the lighter hands on foot */ grain: 0 | 1 | 2 = 2): SetNails {
  rimNow = rim; const o: SetNails = { pos: [], nrm: [], idx: [], part: [], across: [], from: [], under: (p, digit) => digit === undefined ? tests.some((t) => t(p)) : !!tests[digit]?.(p) }, tests: ((p: V3) => boolean)[] = [];
  digits.forEach((g, gi) => {
    const T = gi === 4, na = [[12, 8], [16, 10], [24, 14]][grain][T ? 0 : 1], d = g.dirs[2], u = norm(sub(g.dorsal[2], mul(d, dot(g.dorsal[2], d)))), l = cross(d, u), J = g.joints[2], L = Math.hypot(...sub(g.joints[3], J)), v0 = o.pos.length / 3; o.from.push(v0);
    const at = L * (T ? 0.6 : 0.54), end = at + (L - at) * 0.66, a1 = end + look.free, a0 = end - L * look.long, am = (a0 + a1) / 2, la = (a1 - a0) / 2, W = g.halfW[2] * look.wide;
    const ray = (a: number, q: number) => { const c = madd(J, d, Math.min(a, L - 0.6)), dir = add(mul(u, Math.cos(q)), mul(l, Math.sin(q))); let lo = 0, hi = g.halfW[2] * 1.7; for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2, p = madd(c, dir, m); if (dist(gi, p[0], p[1], p[2]) < 0) lo = m; else hi = m; } return (lo + hi) / 2; };
    // how far round the digit a place `c` mm across it is
    const arc: number[] = [0], dq = 0.03; { let p = [0, ray(at, 0)]; for (let i = 1; i < 90; i++) { const q = i * dq, r = ray(at, q), n = [r * Math.sin(q), r * Math.cos(q)]; arc.push(arc[i - 1] + Math.hypot(n[0] - p[0], n[1] - p[1])); p = n; } }
    const turn = (c: number) => { const m = Math.abs(c); let i = 0; while (i < arc.length - 2 && arc[i + 1] < m) i++; return Math.sign(c) * (i + (m - arc[i]) / (arc[i + 1] - arc[i])) * dq; };
    // the plate runs on straighter than the flesh falls away to the tip
    const slope = Math.min(0, (ray(at + 1, 0) - ray(at - 1, 0)) / 2), over = (a: number, q: number) => { const r = ray(a, q); if (a <= at) return r; const e = a - at, want = ray(at, q) + slope * e - 0.011 * e * e, h = Math.max(0, 0.5 - Math.abs(r - want)) / 0.5; return Math.max(r, want) + h * h * 0.125 * Math.min(1, e / 3); };
    const place = (a: number, q: number, r: number) => offRim(madd(madd(J, d, a), add(mul(u, Math.cos(q)), mul(l, Math.sin(q))), r), 0.15);
    const line = (th: number) => { const c = Math.cos(th), s = Math.sin(th), e = c > 0 ? look.tip : 2.4, x = Math.sign(c) * Math.abs(c) ** (2 / e), y = Math.sign(s) * Math.abs(s) ** (2 / e); return [am + la * x, W * y * (1 - (c > 0 ? look.narrow * x * x : 0))]; };
    const put = (p: V3, part: number, across: number) => { o.pos.push(...p); o.part.push(part); o.across.push(across); };
    tests.push((p) => { const e = sub(p, J), a = dot(e, d), y = dot(e, u), z = dot(e, l); if (a < a0 || a > a1 || y < 0 || Math.hypot(y, z) > g.halfW[2] * 1.4) return false; const q = Math.abs(Math.atan2(z, y)), i = Math.min(arc.length - 1, Math.round(q / dq)), A = Math.abs(a - am) / (la * 0.9), C = arc[i] / (W * 0.9); return A ** 2.2 + C ** 2.2 < 1; });
    // ---- the skin round it: how far out, how high over the skin, at the sides and root; past the tip it is the plate's own edge turning down to the flesh
    const k = T ? 1 : 0.8, out = grain === 0 ? [[2.1, -0.25], [1.2, 0.2], [0, 0.18]] : grain === 1 ? [[2.5, -0.25], [1.6, 0.1], [0.75, 0.3], [0, 0.05]] : [[2.9, -0.25], [1.9, 0.05], [0.9, 0.22], [0.32, 0.18], [0, -0.05]], plate = grain < 2 ? [1, 0.58] : T ? [1, 0.95, 0.8, 0.55, 0.28] : [1, 0.88, 0.45];
    const ths = Array.from({ length: na }, (_, i) => (i / na) * Math.PI * 2);
    for (const [e, h] of out) ths.forEach((th) => {
      const [a, c] = line(th), [b0, b1] = line(th - 0.02), [c0, c1] = line(th + 0.02), nl = Math.hypot(c0 - b0, c1 - b1) || 1, nx = (c1 - b1) / nl, ny = -(c0 - b0) / nl, tip = Math.min(1, Math.max(0, (Math.cos(th) - 0.35) / 0.4)), root = Math.max(0, -Math.cos(th));
      const far = e * k * (1 - 0.72 * tip), A = a + nx * far, q = turn(c + ny * far), fold = h > 0 ? h * k * (1 - 0.3 * root) * (1 - tip) : h; put(place(A, q, (e ? ray(A, q) : ray(A, q) * (1 - tip) + (over(a, turn(c)) - 0.35) * tip) + fold - (e && tip ? 0.05 * tip : 0)), 0, 0);
    });
    for (const s of plate) ths.forEach((th) => {
      const [a, c] = line(th), A = am + (a - am) * s, C = c * s, q = turn(C), lift = 0.06 + 0.3 * (1 - s ** 4) + [0.28, 0.14, 0][grain];   /* (fewer, flatter faces cut inside a round finger) */ put(place(A, q, over(A, q) + lift), 1 + (0.9 * (A - a0)) / (end - 0.6 - a0) /* (even all the way, so the white of its end keeps one clean line from face to face) */, C / W);
    });
    put(place(am, 0, over(am, 0) + 0.36), 1 + (0.9 * (am - a0)) / (end - 0.6 - a0), 0);
    const row = (r: number, i: number) => v0 + r * na + (i % na), tri = (a: number, b: number, c: number) => o.idx.push(a, b, c), R = out.length + plate.length;
    for (let r = 0; r < R - 1; r++) for (let i = 0; i < na; i++) { tri(row(r, i), row(r, i + 1), row(r + 1, i + 1)); tri(row(r, i), row(r + 1, i + 1), row(r + 1, i)); }
    for (let i = 0; i < na; i++) tri(row(R - 1, i), row(R - 1, i + 1), v0 + R * na);
    // ---- which way they face: from the faces, the plate and the skin apart; the outermost as the skin there does
    const n = R * na + 1, N = new Float64Array(n * 3), P = (v: number): V3 => [o.pos[v * 3], o.pos[v * 3 + 1], o.pos[v * 3 + 2]], i0 = o.idx.length - (R - 1) * na * 6 - na * 3;
    let flip = 0; { const a = cross(sub(P(row(R - 1, 1)), P(row(R - 1, 0))), sub(P(v0 + R * na), P(row(R - 1, 0)))); flip = dot(a, u) < 0 ? -1 : 1; }
    if (flip < 0) for (let t = i0; t < o.idx.length; t += 3) { const x = o.idx[t + 1]; o.idx[t + 1] = o.idx[t + 2]; o.idx[t + 2] = x; }
    for (let t = i0; t < o.idx.length; t += 3) { const [a, b, c] = [o.idx[t], o.idx[t + 1], o.idx[t + 2]], f = cross(sub(P(b), P(a)), sub(P(c), P(a))), ring = Math.floor((Math.min(a, b, c) - v0) / na); if (ring === out.length - 1) continue; for (const v of [a, b, c]) for (let q = 0; q < 3; q++) N[(v - v0) * 3 + q] += f[q]; }
    for (let v = 0; v < n; v++) { let m: V3 = [N[v * 3], N[v * 3 + 1], N[v * 3 + 2]]; const p = P(v0 + v), e = 0.12; if (v < na * 2) m = [ /* (the outer two as the skin under them: where they sink into it no line shows) */ dist(gi, p[0] + e, p[1], p[2]) - dist(gi, p[0] - e, p[1], p[2]), dist(gi, p[0], p[1] + e, p[2]) - dist(gi, p[0], p[1] - e, p[2]), dist(gi, p[0], p[1], p[2] + e) - dist(gi, p[0], p[1], p[2] - e)]; o.nrm.push(...norm(m)); }
  });
  return o;
}
