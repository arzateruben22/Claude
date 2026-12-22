// The front of Chad's black suit (owner, 2026-12-21: "Also make the suit black and white"): a double-breasted dinner jacket,
// black on black with a white shirt, open at the collar, and a white pocket square. Its lapels are satin, cut to a peak that
// points up at the shoulder; the collar runs up over the shoulders and round behind the neck; six silver buttons in two
// columns of three; the left front's edge, over the right, from under the last fold of the lapel down to the hem.
//
// Black cloth has no form of its own at phone size, so every piece here is cut: a bevel all round it in a lighter tone, and
// the satin a shade lighter and much glossier than the cloth it lies on. The rest of the suit gets its edges from the boxes'
// own bevels (geo.ts BoxOpts.edge). Pieces that cross the shoulders are laid on the torso's surface (up the front, round its
// rounded edge, back along the top, down the back), so nothing stands off it from the side.
import * as THREE from 'three';
import type { MeshBuild, SheetPoint, V3 } from './geo';

/** the torso the pieces are laid on: its bones, its width and depth, the radius of its rounded edges, the shoulders' line and
 *  the chest block's bottom; the hips' block (bottom, top); the figure's height and scale */
export interface Torso { chest: number; hips: number; w: number; d: number; r: number; top: number; bot: number; hip0: number; hip1: number; hipZ: number; H: number;
  /** the far level's plain box: its edges are sharp (r is still where the near one's start to round) */
  sharp?: boolean }
export interface SuitTones { cloth: number; satin: number; edge: number; shirt: number; skin: number; buttons: number; shirtButton?: number; square?: number }
/** the satin's and the cloth's roughness */
export const SATIN_ROUGH = 0.34;

type P2 = [number, number];
const lerp = (a: number, b: number, f: number) => a + (b - a) * f;

/** a place on the torso: x across, q up the front from where the shoulder starts to round (q 0), over it, back along the top
 *  and down the back; `lift` off the surface */
export function onTorso(T: Torso, x: number, q: number, lift = 0): { p: V3; n: V3 } {
  const { r, top, d } = T, arc = (Math.PI / 2) * r, flat = d - 2 * r;
  let y = top, z = 0, ny = 1, nz = 0;
  if (T.sharp && q > 0 && (q < arc || q > arc + flat)) {
    const back = q > arc, f = Math.min(1, (back ? q - arc - flat : q) / arc) * 2, up = back ? f <= 1 : f > 1;
    y = up ? top : back ? top - r * (f - 1) : top - r + r * f; z = (back ? -1 : 1) * (up ? d / 2 - r * (back ? 1 - f : f - 1) : d / 2); ny = up ? 1 : 0; nz = up ? 0 : back ? -1 : 1;
    if (back && q > 2 * arc + flat) y = top - r - (q - 2 * arc - flat);
  } else if (q <= 0) { y = top - r + q; z = d / 2; ny = 0; nz = 1; }
  else if (q < arc) { const f = q / r; ny = Math.sin(f); nz = Math.cos(f); y = top - r + r * ny; z = d / 2 - r + r * nz; }
  else if (q <= arc + flat) z = d / 2 - r - (q - arc);
  else if (q < 2 * arc + flat) { const f = (q - arc - flat) / r; ny = Math.cos(f); nz = -Math.sin(f); y = top - r + r * ny; z = -d / 2 + r + r * nz; }
  else { ny = 0; nz = -1; y = top - r - (q - 2 * arc - flat); z = -d / 2; }
  return { p: [x, y + ny * lift, z + nz * lift], n: [0, ny, nz] };
}

/** a piece of cloth laid on the torso: a four-sided patch, (u, v) from 0 to 1 to a place (x, q), cut into nu by nv, `t`
 *  thick, a bevel `c` round it (0: none), its rim down to the cloth below (t 0: no rim at all) */
function piece(M: MeshBuild, T: Torso, f: (u: number, v: number) => P2, nu: number, nv: number, t: number, c: number, tone: (u: number, v: number) => THREE.Color, rim: THREE.Color, rough: number, base = 0, joined = false) {
  const P = (u: number, v: number, l: number) => { const [x, q] = f(u, v); return onTorso(T, x, q, base + l).p; };
  // (how far in the bevel comes, as shares of the piece's own width and length there)
  const len = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const U = (i: number) => i / nu, V = (j: number) => j / nv;
  // (`joined`: its last edge meets its mirror image's: no rim and no bevel there)
  const inset = (u: number, v: number): P2 => {
    if (!(c > 0)) return [u, v];
    const wu = Math.max(1e-4, len(P(0, v, 0), P(0.5, v, 0)) + len(P(0.5, v, 0), P(1, v, 0))), wv = Math.max(1e-4, len(P(u, 0, 0), P(u, 0.5, 0)) + len(P(u, 0.5, 0), P(u, 1, 0)));
    const du = Math.min(0.4, c / wu), dv = Math.min(0.4, c / wv);
    return [Math.min(1 - du, Math.max(du, u)), Math.min(joined ? 1 : 1 - dv, Math.max(dv, v))];
  };
  const a = P(0.5, 0.5, 0), b = P(0.6, 0.5, 0), e = P(0.5, 0.6, 0), n = onTorso(T, ...f(0.5, 0.5)).n;
  const cr = [(b[1] - a[1]) * (e[2] - a[2]) - (b[2] - a[2]) * (e[1] - a[1]), (b[2] - a[2]) * (e[0] - a[0]) - (b[0] - a[0]) * (e[2] - a[2]), (b[0] - a[0]) * (e[1] - a[1]) - (b[1] - a[1]) * (e[0] - a[0])];
  // (sheet's faces turn by columns x rows: it lights the side its rows are to the left of)
  const flip = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] > 0;
  M.sheet(T.chest, Array.from({ length: nu + 1 }, (_, i) => Array.from({ length: nv + 1 }, (_, j): SheetPoint => { const [u, v] = inset(U(i), V(j)); return { p: P(u, v, t), c: tone(u, v), rough }; })), { flip });
  if (!(t > 0)) return;
  const dark = rim.clone().multiplyScalar(0.22);
  const side = (along: (k: number) => P2, m: number, fl: boolean) => {
    const at = (k: number) => along(k / m);
    const rows: SheetPoint[][] = [[], [], []];
    for (let k = 0; k <= m; k++) {
      const [u, v] = at(k), [iu, iv] = inset(u, v);
      rows[0].push({ p: P(u, v, 0), c: dark, rough }); rows[1].push({ p: P(u, v, t - c), c: rim, rough }); rows[2].push({ p: P(iu, iv, t), c: rim, rough });
    }
    M.sheet(T.chest, c > 0 ? rows : rows.slice(0, 2), { creases: [1], flip: fl });
  };
  side((k) => [0, k], nv, flip); side((k) => [1, k], nv, !flip);
  side((k) => [k, 0], nu, !flip); if (!joined) side((k) => [k, 1], nu, flip);
}

/** the jacket's front, the shirt and its collar, the pocket square, the buttons, the back seam */
export function dinnerJacket(M: MeshBuild, T: Torso, lod: 0 | 1 | 2, tones: SuitTones) {
  const { H, r, d } = T, C = (h: number) => new THREE.Color(h), near = lod === 0, far = lod === 2;
  const satin = C(tones.satin), sEdge = C(tones.edge), white = C(tones.shirt), skin = C(tones.skin), fz = d / 2, y0 = T.top - r;
  const mix = (a: THREE.Color, b: THREE.Color, f: number) => a.clone().lerp(b, Math.max(0, Math.min(1, f)));
  const arc = (Math.PI / 2) * r, flat = d - 2 * r;
  // the V: closed to a short one at the chest; half its width at the gorge (where collar and lapel meet); q is up from y0
  const qV = T.top - 0.12 * H - y0, qG = -0.0065 * H, vG = 0.0425 * H, half = (q: number) => (q <= qG ? vG * ((q - qV) / (qG - qV)) : q < arc ? lerp(vG, 0.052 * H, (q - qG) / (arc - qG)) : 0.05 * H);

  // ---- the shirt in the V, up over the edge to the neck; open at the throat; a placket and its buttons
  // (cut where the chest block's own facets turn over its edge, so that the cloth lies on them)
  const over = far ? [arc * 0.5] : near ? [0, arc * 0.25, arc * 0.5, arc * 0.75, arc] : [0, arc * 0.5, arc], shirtQ = far ? [qV, qG, ...over] : [qV, qG, ...over, arc + 0.022 * H];
  const strip = (hw: (q: number) => number, qs: number[], lift: number, tone: (q: number, x: number) => THREE.Color, rough: number) =>
    M.sheet(T.chest, [-1, 0, 1].map((x) => qs.map((q): SheetPoint => ({ p: onTorso(T, x * hw(q), q, lift).p, c: tone(q, x), rough }))), { flip: true });
  strip((q) => half(q) + 0.004, shirtQ, far ? 0.003 : 0.0018, (q) => mix(white, C(0xb4bac6), (q - qG) / (arc * 1.6)), 0.62);
  const qO = qV + 0.047 * H;                                                 // (where the opening closes)
  strip((q) => lerp(0.0012, 0.023 * H, Math.min(1, (q - qO) / (arc * 0.8 - qO))), far ? [qO, ...over] : [qO, ...over, arc + 0.018 * H], far ? 0.0045 : 0.0034, (q) => mix(skin, C(0x8d6a55), 0.2 + (q - qG) / (arc * 1.7)), 0.66);
  if (!far) {
    const ln = (x: number, qa: number, qb: number, wd: number, c: THREE.Color) => M.facet(T.chest, [[x - wd, y0 + qa, fz + 0.0026], [x + wd, y0 + qa, fz + 0.0026], [x + wd, y0 + qb, fz + 0.0026], [x - wd, y0 + qb, fz + 0.0026]], [0, y0, 0], c, 0.6);
    ln(-0.0055 * H, qV + 0.008 * H, qO + 0.01 * H, 0.0006 * H, C(0xb9bfcb));
    for (const k of near ? [0.012, 0.031] : [0.022]) M.button(T.chest, [0, y0 + qO - k * H, fz + 0.0022], 0.0026 * H, 0.0022, near ? 8 : 6, tones.shirtButton ?? 0x30333b, 0.25);
    // the shirt's collar: two crisp leaves from the throat to a point, their backs under the jacket's collar
    for (const sd of [1, -1]) {
      const N0: P2 = [0.021 * H, arc], N1: P2 = [0.05 * H, arc], O0: P2 = [0.0312 * H, -0.0265 * H], O1: P2 = [0.0545 * H, arc * 0.45];
      piece(M, T, (u, v) => [sd * lerp(lerp(O0[0], O1[0], u), lerp(N0[0], N1[0], u), v), lerp(lerp(O0[1], O1[1], u), lerp(N0[1], N1[1], u), v)], near ? 3 : 2, near ? 6 : 3, 0.0056, near ? 0.0018 : 0, (_u, v) => mix(white, C(0xc9ced8), v * 0.8), C(0xdfe3ea), 0.6);
    }
  }

  // ---- the lapels: satin, a peak that points at the shoulder; his left over his right where they cross
  // (x outward, q up; from the crossing round the outer edge to the peak's tip and back along the gorge)
  const lap: P2[] = near
    ? [[-0.0035, qV / H - 0.0055], [0.0175, qV / H + 0.004], [0.044, qV / H + 0.0245], [0.0655, qV / H + 0.05], [0.0745, qG / H - 0.0125], [0.0985, qG / H + 0.0085], [0.0565, qG / H - 0.0062], [0.0425, qG / H]]
    : [[-0.0035, qV / H - 0.0055], [0.034, qV / H + 0.0165], [0.0745, qG / H - 0.0125], [0.0985, qG / H + 0.0085], [0.0565, qG / H - 0.0062], [0.0425, qG / H]];
  const lt = 0.0048 * H, lb = near ? 0.0017 * H : 0;
  for (const sd of [-1, 1]) {
    const pts = lap.map(([x, q]): P2 => [sd * x * H, y0 + q * H]); if (sd < 0) pts.reverse();
    // (the satin's own sheen: lighter up the chest and toward the fold, where it rolls)
    const tone = (x: number, y: number) => { const q = y - y0, f = (Math.abs(x) - half(q)) / (0.04 * H); return mix(satin, sEdge, 0.05 + 0.34 * Math.max(0, 1 - f * 1.6) * Math.max(0, Math.min(1, (q - qV) / (qG - qV)))); };
    if (far) {
      const z = fz + (sd > 0 ? 0.0075 : 0.006), at = ([x, y]: P2): V3 => [x, y, z], L = lap.map(([x, q]): P2 => [sd * x * H, y0 + q * H]);
      M.facet(T.chest, [L[0], L[1], L[4], L[5]].map(at), [0, y0, 0], mix(satin, sEdge, 0.22), SATIN_ROUGH); M.facet(T.chest, [L[1], L[2], L[3], L[4]].map(at), [0, y0, 0], mix(satin, sEdge, 0.12), SATIN_ROUGH);
    } else M.plate(T.chest, pts, fz - (sd < 0 ? 0.0022 : 0), lt, lb, tone, sEdge, SATIN_ROUGH);
  }

  // ---- the jacket's collar: from the gorge up over the shoulder, along beside the neck, round behind it and a little down
  // the back
  const turn = arc + flat, qh = (q: number) => q / H, gorge: [P2, P2] = [[0.0425, qh(qG)], [0.0575, qh(qG) - 0.0052]];
  const rows: [P2, P2][] = [
    gorge, [[0.0455, qh(arc * 0.22)], [0.0755, qh(arc * 0.26)]], [[0.049, qh(arc * 0.5)], [0.08, qh(arc * 0.52)]], [[0.0515, qh(arc * 0.77)], [0.083, qh(arc * 0.77)]], [[0.0525, qh(arc)], [0.0842, qh(arc)]],
    [[0.051, qh(arc + flat * 0.5)], [0.0838, qh(arc + flat * 0.52)]], [[0.0435, qh(arc + flat * 0.85)], [0.079, qh(turn + arc * 0.2)]], [[0.034, qh(arc + flat * 0.93)], [0.0665, qh(turn + arc * 0.62)]],
    [[0.021, qh(arc + flat * 0.965)], [0.043, qh(turn + arc * 0.92)]], [[0.009, qh(arc + flat * 0.975)], [0.0185, qh(turn + arc) + 0.001]], [[0, qh(arc + flat * 0.977)], [0, qh(turn + arc) + 0.0022]],
  ];
  const use: [P2, P2][] = near ? rows : far ? [gorge, [[0.0485, qh(arc * 0.5)], [0.08, qh(arc * 0.5)]], [[0.05, qh(arc + flat * 0.9)], [0.078, qh(turn + arc * 0.5)]], [[0, qh(arc + flat * 0.9)], [0, qh(turn + arc * 0.5)]]]
    : [gorge, rows[1], rows[2], rows[4], rows[5], rows[6], rows[8], rows[10]], n = use.length - 1;
  for (const sd of [1, -1]) piece(M, T, (u, v) => {
    const k = Math.min(n - 1, Math.floor(v * n + 1e-9)), f = v * n - k, [a0, a1] = use[k], [b0, b1] = use[k + 1];
    return [sd * H * lerp(lerp(a0[0], b0[0], f), lerp(a1[0], b1[0], f), u), H * lerp(lerp(a0[1], b0[1], f), lerp(a1[1], b1[1], f), u)];
  }, near ? 4 : far ? 1 : 3, n, far ? 0 : 0.0033 * H, near ? 0.0013 * H : 0, (u, v) => mix(satin, sEdge, 0.1 + 0.2 * (1 - u) * Math.sin(Math.min(1, v * 1.6) * Math.PI)), sEdge, 0.5, far ? 0.006 : 0.0006, true);

  // ---- the pocket square and its welt, on his left
  const px = 0.0835 * H, py = y0 + qV + 0.044 * H;
  if (tones.square != null) {
    const sq = C(tones.square), S = (x: number, y: number): P2 => [px + x * H, py + y * H];
    if (far) M.facet(T.chest, [S(-0.0165, -0.002), S(0.0165, -0.002), S(0.0165, 0.0105), S(-0.002, 0.0145), S(-0.0165, 0.0085)].map(([x, y]): V3 => [x, y, fz + 0.006]), [0, y0, 0], sq, 0.6);
    else {
      const fold = (pts: P2[], z: number, k: number) => M.plate(T.chest, pts, fz + z, 0.0024 * H, near ? 0.0009 * H : 0, (_x, y) => mix(sq, C(0xb7becb), k + 0.35 * Math.max(0, 1 - (y - py) / (0.008 * H))), C(0xffffff), 0.6);
      fold([S(-0.004, -0.003), S(0.0168, -0.003), S(0.0168, 0.0068), S(0.0088, 0.0148), S(-0.004, 0.0035)], 0, 0.16);
      fold([S(-0.0168, -0.003), S(0.0098, -0.003), S(0.0098, 0.0022), S(-0.0046, 0.0188), S(-0.0168, 0.0052)], 0.0016 * H, 0);
    }
  }
  if (!far) M.plate(T.chest, [[px - 0.019 * H, py - 0.0052 * H], [px + 0.019 * H, py - 0.0035 * H], [px + 0.019 * H, py + 0.0015 * H], [px - 0.019 * H, py - 0.0002 * H]], fz, 0.0048 * H, near ? 0.001 * H : 0, () => satin, sEdge, SATIN_ROUGH);

  // ---- six buttons in two columns of three; the left front's edge over the right, from the lapel's foot to the hem
  const bx = 0.0455 * H, vy = y0 + qV;
  for (const sd of [1, -1]) for (let k = 0; k < 3; k++) M.button(T.chest, [sd * bx, vy - 0.0265 * H - k * 0.047 * H, fz], 0.0068 * H, far ? 0.006 : 0.0046 * H, near ? 10 : far ? 4 : 6, tones.buttons, 0.2);
  const ex = -(bx + 0.021 * H), ew = 0.0013 * H, line = mix(satin, sEdge, 0.75);
  if (!far) {
    // (a cord of light along the edge: down and out from the lapels' crossing, a soft corner, straight to the hem)
    const path: P2[] = near ? [[-0.001 * H, vy - 0.0045 * H], [ex * 0.62, vy - 0.0118 * H], [ex * 0.86, vy - 0.0195 * H], [ex * 0.975, vy - 0.031 * H], [ex, vy - 0.047 * H], [ex, T.bot + r * 0.5]] : [[-0.001 * H, vy - 0.0045 * H], [ex * 0.8, vy - 0.0155 * H], [ex, vy - 0.04 * H], [ex, T.bot + r * 0.5]];
    const nor = path.map((_, i): P2 => { const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
    const cord = (k: number, z: number, c: THREE.Color) => path.map((p, i): SheetPoint => ({ p: [p[0] + nor[i][0] * k * ew, p[1] + nor[i][1] * k * ew, fz + z], c, rough: 0.4 }));
    M.sheet(T.chest, [cord(-2.2, 0.0003, C(tones.cloth)), cord(-0.8, 0.0034, line), cord(0.8, 0.0034, line), cord(1.4, 0.0003, C(tones.cloth).multiplyScalar(0.5))], { creases: [1, 2], flip: false });
    // the same line on down the hips; at the back a seam down the middle and the two vents at the hem
    const seam = (bone: number, x: number, ya: number, yb: number, z: number, wd: number, c: THREE.Color) => { const p = (dx: number, y: number): V3 => [x + dx, y, z]; M.facet(bone, [p(-wd, ya), p(wd, ya), p(wd, yb), p(-wd, yb)], [x, ya, 0], c, 0.45); };
    const hz = T.hipZ + 0.0016, hy0 = T.hip0 + r * 0.42, hy1 = T.hip1 - r * 0.5, faint = mix(C(tones.cloth), sEdge, 0.42);
    seam(T.hips, ex, hy0, hy1, hz, ew * 1.1, line);
    seam(T.chest, 0, T.bot + r * 0.5, T.top - r - 0.012 * H, -d / 2 - 0.0016, ew * 0.8, faint);
    seam(T.hips, 0, hy0, hy1, -hz, ew * 0.8, faint);
    for (const sd of [1, -1]) seam(T.hips, sd * 0.088 * H, hy0, hy0 + 0.05 * H, -hz, ew, line);
  }
}

/** a sports top's scooped neck, as skin laid on it: a U at the front, over the shoulders to a shallower one behind, its edge
 *  bound. What is left either side are its wide straps */
export function scoop(M: MeshBuild, T: Torso, skin: number, bind: number, lod: 0 | 1 | 2) {
  const { H, r, d } = T, arc = (Math.PI / 2) * r, back = 2 * arc + d - 2 * r, near = lod === 0, S = new THREE.Color(skin), E = new THREE.Color(bind), m = near ? 6 : lod === 1 ? 3 : 2, a = near ? 4 : lod === 1 ? 2 : 1;
  const qF = -0.047 * H, qB = back + 0.02 * H, range = (n: number, x0: number, x1: number) => Array.from({ length: n + 1 }, (_, i) => x0 + ((x1 - x0) * i) / n);
  // (down the front the scoop is a U: half as wide as the chord at that depth; the same behind)
  const w0 = 0.052 * H, u = (q: number, end: number, from: number) => w0 * Math.sqrt(Math.max(0, 1 - Math.min(1, Math.abs((q - from) / (end - from))) ** 2.6));
  const qs = [...Array.from({ length: m + 1 }, (_, i) => qF * Math.cos((i / m) * (Math.PI / 2))), ...range(a, 0, arc).slice(1), ...range(a, back - arc, back), ...Array.from({ length: m }, (_, i) => back + (qB - back) * Math.sin(((i + 1) / m) * (Math.PI / 2)))];
  const half = (q: number) => (q < 0 ? u(q, qF, 0) : q > back ? u(q, qB, back) : w0);
  const lay = (f: (q: number, k: number) => number, list: number[], lift: number, c: THREE.Color, flip: boolean) => M.sheet(T.chest, [-1, 0, 1].map((k) => list.map((q): SheetPoint => ({ p: onTorso(T, f(q, k), q, lift).p, c, rough: 0.66 }))), { flip });
  if (lod < 2) lay((q, k) => k * (half(q) + 0.0032 * H), [qF - 0.0032 * H, ...qs.slice(1, -1), qB + 0.0032 * H], 0.0012, E, true);
  lay((q, k) => k * half(q), qs, lod === 2 ? 0.003 : 0.0024, S, true);
}
