// Chad's sculpted head (owner, 2026-12-21, fourth take: "Make Chad resemble this more", with a picture of one head from eight
// sides, then "Keep him realistic, I want him to stand out"). The other seven keep their blocks; the people of the crowd based
// on Chad keep the lighter block head too (person.ts). Our own character: no name, emblem or costume of anyone's.
//
// The picture is one drawing seen from known sides, so it is the ruler: every number here is in its pixels. x is out from the
// middle (his left +), y up from the chin's bottom, z forward from the neck's middle; the head with its hair is 355 of them
// tall (0.4 m on his 1.88 m). In one mesh with the body, one draw call:
//   the face     a mask lofted ring by ring from under the chin to the hairline: square jaw, flat chin, nose, brow, lips
//   the skull    one loft from the collar up the thick neck and the back of the head to the crown, dark where hair is; its
//                sides and back fade into the skin (painted: sculpt-skin.ts)
//   the hair     strands combed straight back from a side parting, each laid on the hair's outer shape (until round 3, 2026-12-28: thick overlapping
//                locks, each a curve traced over the picture; git 8eb176bf2)
//   the rest     slabs of brow, slim wide glasses, ears (square-cut stones in them until 2026-12-28, round 3: "Take off the diamond ear rings from Chad")
import * as THREE from 'three';
import type { MeshBuild, V3 } from './geo';
import { cellUV, lipLine } from './sculpt-skin';

type Lod = 0 | 1 | 2;
export interface SculptTones { skin: number; hair: number; sheen: number; frame: number; lens: number; pin: number; metal: number }
/** what the head hangs on: the head's bone, the neck's and the chest's, the head's bottom (m) and the size of one picture pixel (m) */
export interface SculptFit { head: number; neck: number; base: number; u: number }
/** the picture's height, chin to the top of the hair, in its pixels; and how tall that is on a figure 1 m tall */
export const HEAD_PX = 355, HEAD_SHARE = 0.4 / 1.88;

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, f: number) => a + (b - a) * f;
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** a table's row at y, smoothly between its rows (Catmull-Rom, columns after the first) */
function at(T: number[][], y: number, k: number): number {
  let i = 0; while (i < T.length - 2 && T[i + 1][0] < y) i++;
  const a = T[i], b = T[i + 1], t = clamp((y - a[0]) / (b[0] - a[0])), m = (p: number[], q: number[], h: number) => (q[k] - p[k]) / (q[0] - p[0]) * h;
  const h = b[0] - a[0], p = T[Math.max(0, i - 1)], q = T[Math.min(T.length - 1, i + 2)], m0 = i ? m(p, b, h) : m(a, b, h), m1 = i < T.length - 2 ? m(a, q, h) : m(a, b, h);
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * m1;
}

/**
 * A head's own shape, all in picture pixels (another character brings her own: `sculptedHead`'s last argument): the face's rings
 * and how square it is, the nose's rows, how far the lips stand out, the neck and the hair's outer shape, the locks traced over
 * a picture, a curl on the forehead, the brows; which of the glasses, the brows' slabs and the stones it has
 */
export interface HeadShape {
  mask: number[][]; faceSquare: number; nose: number[][]; lips: number; hull: number[][]; hairSquare: number; locks: Lock[]; curl: V3[] | null; brows: number[][]; glasses: boolean; studs: boolean;
  /** the hair combed straight back from a side parting, strand by strand (then `locks` and `curl` are not worn) */
  comb?: Comb;
}
/** the shape being built (set by sculptedHead) */
let S: HeadShape;

// ------------------------------------------------------------------------------------------------ the emitter
type RGB = [number, number, number];
type UV = (p: V3) => [number, number];
const rgb = (hex: number): RGB => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const mix = (a: RGB, b: RGB, f: number): RGB => [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];
const mul = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];
interface SurfOpts { flip?: boolean; bone: number | ((p: V3) => number); rough: number | ((i: number, j: number) => number); color: (i: number, j: number, p: V3) => RGB; uv?: (i: number, j: number) => UV; hide?: (i: number, j: number, p: V3) => boolean; face?: (i: number, j: number) => boolean; wrap?: boolean;
  /** the rows close too: the last lies on the first */
  wrapJ?: boolean;
  /** a second bone and its share, for a surface that bends over a joint */
  mix?: (p: V3) => [number, number] | null }
/** a grid of points in picture pixels as one smooth surface (its normals over the whole grid, whatever the paint) */
export function surf(M: MeshBuild, f: { base: number; u: number }, P: V3[][], o: SurfOpts) {
  const nc = P.length, nr = P[0].length, N = P.map((c) => c.map(() => new THREE.Vector3())), a = new THREE.Vector3(), b = new THREE.Vector3(), g = o.flip ? -1 : 1;
  for (let i = 0; i < nc - 1; i++) for (let j = 0; j < nr - 1; j++) {
    const p0 = P[i][j], p1 = P[i + 1][j], p2 = P[i + 1][j + 1], p3 = P[i][j + 1];
    a.set(p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]); b.set(p3[0] - p1[0], p3[1] - p1[1], p3[2] - p1[2]); a.cross(b);
    const l = a.length(); if (l < 1e-9) continue; a.multiplyScalar(g / Math.sqrt(l));
    N[i][j].add(a); N[i + 1][j].add(a); N[i + 1][j + 1].add(a); N[i][j + 1].add(a);
  }
  if (o.wrap) for (let j = 0; j < nr; j++) { N[0][j].add(N[nc - 1][j]); N[nc - 1][j].copy(N[0][j]); }
  if (o.wrapJ) for (let i = 0; i < nc; i++) { N[i][0].add(N[i][nr - 1]); N[i][nr - 1].copy(N[i][0]); }
  const at = new Map<string, number>(), ids = new Map<UV, number>();
  const put = (i: number, j: number, uv: UV | undefined, face: boolean) => {
    let id = -1; if (uv) { if (!ids.has(uv)) ids.set(uv, ids.size); id = ids.get(uv)!; }
    const k = `${i},${j},${id}`, had = at.get(k); if (had !== undefined) return had;
    const p = P[i][j], n = N[i][j].clone().normalize(), c = o.color(i, j, p), v = M.verts, t = uv ? uv(p) : null;
    M.pos.push(p[0] * f.u, f.base + p[1] * f.u, p[2] * f.u); M.nrm.push(n.x, n.y, n.z); M.col.push(c[0], c[1], c[2]);
    if (t) M.uv.push(t[0], t[1]); else M.uv.push(M.whiteUV[0], M.whiteUV[1]);
    if (t && face) { M.faceVerts.push(v); M.faceUV.push(t[0], t[1]); }
    M.lod.push(typeof o.rough === 'number' ? o.rough : o.rough(i, j), 0); M.bone.push(typeof o.bone === 'number' ? o.bone : o.bone(p));
    const m = o.mix?.(p); if (m && m[1] > 0.004) M.mix.push([v, m[0], Math.min(1, m[1])]);
    at.set(k, v); return v;
  };
  for (let i = 0; i < nc - 1; i++) for (let j = 0; j < nr - 1; j++) {
    const mid: V3 = [0, 1, 2].map((k) => (P[i][j][k] + P[i + 1][j][k] + P[i + 1][j + 1][k] + P[i][j + 1][k]) / 4) as V3;
    if (o.hide?.(i, j, mid)) continue;
    const uv = o.uv?.(i, j), fc = !!o.face?.(i, j), q = [put(i, j, uv, fc), put(i + 1, j, uv, fc), put(i + 1, j + 1, uv, fc), put(i, j + 1, uv, fc)];
    const same = (s: V3, t: V3) => Math.abs(s[0] - t[0]) + Math.abs(s[1] - t[1]) + Math.abs(s[2] - t[2]) < 1e-6;
    const p0 = P[i][j], p1 = P[i + 1][j], p2 = P[i + 1][j + 1], p3 = P[i][j + 1], t1 = !same(p0, p1) && !same(p1, p2), t2 = !same(p2, p3) && !same(p3, p0);
    if (o.flip) { if (t1) M.idx.push(q[0], q[2], q[1]); if (t2) M.idx.push(q[0], q[3], q[2]); } else { if (t1) M.idx.push(q[0], q[1], q[2]); if (t2) M.idx.push(q[0], q[2], q[3]); }
  }
}

// ------------------------------------------------------------------------------------------------ the face
/** (2026-12-28, the owner's picture of a man in place of a block) the face's sections: y; half its width; how far forward its front is; how round it is across
 *  (2 an ellipse, more: squarer). The first is the jaw's own line, which rises to the back (JAW): a chin in front, its corners under the ears */
const MASK = [[14, 65, 154, 1.72], [20, 70, 158, 1.9], [30, 76, 160, 2.08], [42, 84, 159.5, 2.22], [56, 90.5, 159.5, 2.3], [72, 95.5, 159.5, 2.34], [92, 100.5, 158, 2.36], [112, 104.5, 157, 2.4], [130, 106.5, 155, 2.4], [150, 105.5, 154, 2.55], [170, 104, 156, 2.75], [190, 103.5, 154.5, 2.9], [207, 103, 150.5, 3], [224, 102, 145.5, 3.1], [242, 100, 139, 3.1], [260, 90, 126, 3.1]];
const CHIN = MASK[0][0];
/** how much higher the jaw's line is by how far forward it is (z) */
const JAW = [[-30, 46], [-10, 42], [10, 37], [30, 32], [50, 26.5], [75, 19], [100, 12], [125, 6], [142, 2], [158, 0]];
/** the nose: y; how far it stands out; half its width */
const NOSE = [[88, 0, 21], [91.5, 5.5, 23.5], [94.5, 14, 23.5], [98, 22.5, 23.5], [102, 26, 22], [107, 24.5, 20], [116, 19.5, 16.5], [130, 14, 14.5], [146, 10.5, 14], [160, 8, 14], [174, 5.5, 15], [190, 2, 17], [204, 0, 18]];
const P_FACE = 2.4;
const bell = (v: number, w: number) => Math.exp(-((v / w) ** 2));
/** how round the face is across at y */
const square = (y: number) => (S.mask[0].length > 3 ? at(S.mask, y, 3) : S.faceSquare);
/** the line the lips meet on: how far up the head, how far forward (the head's own units) */
export const lipsAt = (): [number, number] => [lipLine(0), faceZ(0, lipLine(0))];
/** what stands out of the plain face at (x, y), forward: the nose, the lips, the chin, the brow */
function relief(x: number, y: number): number {
  const q = Math.abs(x); let z = 0;
  const w = at(S.nose, clamp(y, 88, 204), 2), h = y > 88 && y < 204 ? at(S.nose, y, 1) : 0;
  if (h > 0) z += h * (1 - smooth(0.22, 1.08, q / w));
  // its round tip, the wings of the nostrils and the crease behind them
  z += 4 * bell(q, 9) * bell(y - 101, 7) + 9 * bell(q - 20, 5.5) * bell(y - 97.5, 6) - 1.8 * bell(q - 25.5, 4) * bell(y - 98, 8);
  // the lips: full, meeting on their line, the upper one with its bow; the hollow over them and the one under
  const m = lipLine(x), lip = 1 - smooth(16, 43, q);
  z += S.lips * (lip * (5.4 * bell(y - m - 4.6, 3.8) + 6.6 * bell(y - m + 8, 7) - 2.6 * bell(y - m, 1.7)) + 2.4 * bell(q, 38) * bell(y - m, 15) - 0.9 * bell(q, 3.6) * bell(y - 85, 5) + 0.8 * bell(q - 7, 3) * bell(y - 84, 6));
  z -= 1.6 * bell(q - 44, 6) * bell(y - m, 7);
  z -= 2.6 * (1 - smooth(16, 44, q)) * bell(y - 51, 8);
  // the chin, squared off, with the least cleft
  z += 3.8 * (1 - smooth(10, 32, q)) * bell(y - 32, 12) - 1.1 * bell(q, 3.4) * bell(y - 29, 9);
  // the brow's ridge over the eyes, the hollow under it (behind the glasses)
  return z + 4 * (1 - smooth(60, 96, q)) * bell(y - 176, 10) - 1.2 * bell(q, 7) * bell(y - 178, 9) - 5 * smooth(12, 26, q) * (1 - smooth(66, 96, q)) * bell(y - 146, 15);
}
/** and out from its middle: the cheekbones, the hollow of the cheeks under them, the jaw's muscle, the temples */
const planes = (q: number, y: number) => 3 * bell(q - 76, 24) * bell(y - 114, 16) - 1.6 * bell(q - 72, 24) * bell(y - 82, 20) - 2.4 * bell(q - 100, 10) * bell(y - 178, 20);
/** the mask's surface straight ahead at (x, y) */
function faceZ(x: number, y: number): number {
  const a = at(S.mask, y, 1), zf = at(S.mask, y, 2), k = Math.min(0.999, Math.abs(x) / a);
  return zf * Math.pow(1 - Math.pow(k, square(y)), 1 / square(y)) + relief(x, y) + planes(Math.abs(x), y) * 0.8;
}
/** the columns: straight ahead by x, then on round to behind the ear in even turns (0 the last x, 1 the end) */
const FRONT_X: Record<Lod, number[]> = { 0: [0, 3.5, 7, 11, 15, 19, 23.5, 29, 35, 42], 1: [0, 8, 15, 22, 32, 43], 2: [0, 19, 42] };
const TURN: Record<Lod, number[]> = { 0: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.79, 0.87, 0.94, 1], 1: [0.18, 0.36, 0.5, 0.66, 0.82, 1], 2: [0.35, 0.7, 1] };
/** the last turn still painted with the face's front (the rest: the side's) */
const FRONT_TURN = 0.41;
const ROWS: Record<Lod, number[]> = {
  0: [-3, -2, -1, 14, 17, 21, 26, 32, 39, 46, 52, 57, 61.5, 65.5, 69, 71.5, 74, 77.5, 81.5, 86, 90, 93, 96, 99.5, 104, 111, 120, 131, 144, 158, 169, 177, 186, 197, 210, 226, 242, 258],
  1: [-3, -1, 14, 21, 32, 47, 58, 66, 71.5, 77, 84, 90, 96, 102, 112, 130, 150, 169, 180, 200, 224, 244, 258], 2: [-3, 14, 48, 90, 100, 135, 180, 242, 258],
};
/** the mouth's own patch of the mask, which is the part the expressions repaint */
const MOUTH = { x: 60, y0: 32, y1: 90 };

function mask(M: MeshBuild, f: SculptFit, lod: Lod, _t: SculptTones) {
  const cols: { x?: number; turn?: number; s: number }[] = [];
  for (const turn of [...TURN[lod]].reverse()) cols.push({ turn, s: -1 });
  for (const x of [...FRONT_X[lod]].reverse()) if (x) cols.push({ x, s: -1 });
  for (const x of FRONT_X[lod]) cols.push({ x, s: 1 });
  for (const turn of TURN[lod]) cols.push({ turn, s: 1 });
  const rows = ROWS[lod], xEnd = FRONT_X[lod][FRONT_X[lod].length - 1], pow = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
  const P = cols.map((c) => rows.map((y0): V3 => {
    const y = Math.max(CHIN, y0), a = at(S.mask, y, 1), zf = at(S.mask, y, 2), e = square(y), k = lerp(0.82, 1, smooth(CHIN, 60, y));
    let x: number, z: number;
    if (c.x !== undefined) { x = c.s * c.x * k; z = faceZ(x, y); }
    else {
      const t0 = Math.asin(Math.pow((xEnd * k) / a, e / 2)), t1 = Math.PI - Math.acos(Math.pow(26 / zf, e / 2)), t = lerp(t0, t1, c.turn!), sn = Math.sin(t), cs = Math.cos(t), q = a * pow(sn, 2 / e), o = planes(q, y);
      x = c.s * (q + o * sn); z = zf * pow(cs, 2 / e) + o * Math.max(0, cs) * 0.8 + relief(q, y) * smooth(0.1, 0.5, cs);
    }
    // the jaw's line: level under the chin, rising to its corner under the ear
    const w = Math.pow(1 - clamp((y - CHIN) / 100), 1.25); let yy = y + w * at(JAW, clamp(z, -30, 160), 1);
    // under it: rolled in, then up and back to the throat
    if (y0 < 0) { const u = y0 === -1 ? 0 : y0 === -2 ? 1 : 2, i = [0.93, 0.76, 0.5][u]; x *= i; z = lerp(z, 52, [0.05, 0.3, 0.62][u]); yy += [-3, -1.5, 9][u]; }
    // behind the jaw's corner the cheek rolls in to the neck (no edge there)
    if (z < 30 && c.x === undefined && y0 > 0) x = lerp(x, c.s * (at(S.hull, yy, 1) - 5), smooth(26, -20, z));
    // the cropped hair at the temples stands a little off the skin
    if (z < 90 && y > 186) x += c.s * 2.4 * smooth(186, 205, y);
    return [x, yy, z];
  }));
  const W: RGB = [1, 1, 1], ahead = (i: number) => cols[i].x !== undefined || cols[i].turn! < FRONT_TURN;
  const inMouth = (i: number, j: number) => { const x = Math.max(Math.abs(cols[i].x ?? 999), Math.abs(cols[i + 1].x ?? 999)); return x <= MOUTH.x && rows[j] >= MOUTH.y0 && rows[j + 1] <= MOUTH.y1; };
  // (the clippers' fade runs on over the temple into the skull's, which is wider there: painted as if on it)
  const temple = (p: V3) => cellUV.side([p[0] * lerp(1, Math.max(1, at(S.hull, p[1], 1) / Math.max(60, at(S.mask, clamp(p[1], CHIN, 260), 1))), smooth(100, 66, p[2]) * smooth(118, 150, p[1])), p[1], p[2]]);
  const v0 = M.verts;
  surf(M, f, P, {
    bone: f.head, rough: (i, j) => (rows[j] > 60 && rows[j] < 82 && Math.abs(cols[i].x ?? 999) < 40 ? 0.52 : 0.62),
    color: (_i, j, p) => mul(W, 1 + 0.3 * smooth(60, 106, p[2]) * smooth(140, 84, p[1]) - (rows[j] < 0 ? [0.17, 0.11, 0.05][-1 - rows[j] === 0 ? 2 : rows[j] === -2 ? 1 : 0] : 0.06 * smooth(24, 14, rows[j])) + 0.05 * smooth(99, 93, p[1]) * smooth(86, 91, p[1]) * (1 - smooth(14, 24, Math.abs(p[0])))),
    uv: (i, j) => (inMouth(i, j) ? cellUV.mouth : ahead(i) && ahead(i + 1) ? cellUV.front : temple), face: inMouth,
  });
  // (soft planes: under a light from above everything below the cheekbones went dark at once, like a block's underside. The skin's light is part the
  //  plain round head's, so the nose, the lips and the jaw still turn, but gently)
  const n = new THREE.Vector3(), o = new THREE.Vector3();
  for (let v = v0; v < M.verts; v++) {
    const x = M.pos[v * 3] / f.u, y = (M.pos[v * 3 + 1] - f.base) / f.u, z = M.pos[v * 3 + 2] / f.u, k = lerp(0.4, 0.62, smooth(118, 80, y)) * smooth(170, 120, y) * smooth(-6, 20, y - at(JAW, clamp(z, -30, 160), 1)) * smooth(-10, 40, z);
    n.fromArray(M.nrm, v * 3); if (n.y > 0.2) continue;
    o.set(x / 105, 0.22 + (y - 120) / 400, z / 160).normalize(); n.lerp(o, k).normalize().toArray(M.nrm, v * 3);
  }
}

// ------------------------------------------------------------------------------------------------ the neck, the skull, the hair's outer shape
/** y; half the width; how far forward; how far back: the neck and the nape from the picture's front, side and back (the rows up to the ears), then the hair's
 *  outer shape as he wears it from round 3 (owner, 2026-12-28: "make his hair more sleek and less poofy"), close to the skull: against the picture's big
 *  swept-back quiff (git 8eb176bf2) about 4 cm less wide a side, 3 cm less forward over the forehead, 1 to 2 cm less at the back, the top 3 cm lower */
const HULL = [[-60, 97, 92, -94], [-20, 94, 90, -93], [15, 92, 86, -93], [38, 93, 78, -93], [58, 95, 71, -94], [78, 97, 70, -98], [92, 99, 74, -102], [108, 99, 80, -110], [125, 102, 87, -119], [145, 106, 93, -130], [165, 109, 100, -135], [185, 111, 107, -138], [205, 113, 118, -139], [225, 115, 136, -136], [245, 116, 147, -129], [265, 112, 150, -118], [285, 101, 145, -102], [302, 83, 130, -80], [314, 63, 108, -56], [322, 36, 76, -22], [325, 6, 44, 24]];
const P_HAIR = 2.25;
/** how much slimmer than the picture he was traced from the hair is worn on the narrower face */
/** how far off the face's side the close hair stays, by level of detail (the coarser the mesh, the more its flats cut the corner) */
const CLEAR = [3, 3.5, 6];
let level: Lod = 0;
const SLIM = 0.045, slim = (y: number, z: number) => 1 - SLIM * smooth(170, 225, y) - 0.13 * smooth(40, 95, z) * smooth(245, 205, y) * smooth(150, 190, y);
const slimmer = (p: V3): V3 => {
  const [x0, y, z] = p, x = x0 * slim(y, z);
  if (!S.comb || y < 196 || y > 270 || z < -64 || z > 96) return [x, y, z];
  // (worn close, the hair's own shape would run inside the cropped hair of the temples, which is the face's side as the mask builds it, back to behind the
  //  ear: there it goes round the face, just off it)
  const ym = Math.min(y, 258), e = square(ym), side = at(S.mask, ym, 1) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(z) / at(S.mask, ym, 2), e)), 1 / e);
  const face = lerp(side, at(S.hull, y, 1) - 5, z < 30 ? smooth(26, -20, z) : 0) + 2.4 + CLEAR[level];
  const zf = at(S.hull, y, 2), zb = at(S.hull, y, 3), own = at(S.hull, y, 1) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(z - (zf + zb) / 2) / ((zf - zb) / 2), S.hairSquare)), 1 / S.hairSquare) * slim(y, z);
  const d = Math.max(0, face - own) * smooth(196, 210, y) * smooth(270, 256, y) * smooth(96, 84, z) * smooth(-64, -27, z) * smooth(0.55, 0.85, Math.abs(x) / Math.max(1, own));
  return [x + Math.sign(x) * d, y, z];
};
const hullF = (x: number, y: number, z: number, H = S.hull): number => {
  const top = H[H.length - 1][0] - 0.5; if (y > top) return 1 + (y - top) / 50;
  const a = at(H, y, 1), zf = at(H, y, 2), zb = at(H, y, 3), c = (zf + zb) / 2, b = (zf - zb) / 2;
  return Math.pow(Math.abs(x) / a, S.hairSquare) + Math.pow(Math.abs(z - c) / b, S.hairSquare) - 1;
};
const C0: V3 = [0, 225, 8];
/** the point of the hair's outer shape in a direction from inside the head, `off` off it, and the way out there */
function onHull(p: V3, off = 0, H = S.hull): { p: V3; n: V3 } {
  let d: V3 = [p[0] - C0[0], p[1] - C0[1], p[2] - C0[2]]; const l = Math.hypot(...d) || 1; d = [d[0] / l, d[1] / l, d[2] / l];
  let lo = 0, hi = 320; for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if (hullF(C0[0] + d[0] * m, C0[1] + d[1] * m, C0[2] + d[2] * m, H) < 0) lo = m; else hi = m; }
  const q: V3 = [C0[0] + d[0] * lo, C0[1] + d[1] * lo, C0[2] + d[2] * lo], e = 2.5, g: V3 = [hullF(q[0] + e, q[1], q[2], H) - hullF(q[0] - e, q[1], q[2], H), hullF(q[0], q[1] + e, q[2], H) - hullF(q[0], q[1] - e, q[2], H), hullF(q[0], q[1], q[2] + e, H) - hullF(q[0], q[1], q[2] - e, H)];
  const m = Math.hypot(...g) || 1, n: V3 = [g[0] / m * 0.75 + d[0] * 0.25, g[1] / m * 0.75 + d[1] * 0.25, g[2] / m * 0.75 + d[2] * 0.25];
  return { p: [q[0] + n[0] * off, q[1] + n[1] * off, q[2] + n[2] * off], n };
}

function skull(M: MeshBuild, f: SculptFit, lod: Lod, t: SculptTones) {
  // (the rows over the hairline keep their share of the way up to the hair's top, wherever that is: the picture's was 355)
  const crown = S.hull[S.hull.length - 1][0], up = (y: number) => (y <= 246 ? y : 246 + ((y - 246) * (crown - 251)) / 104);
  const n = [48, 26, 14][lod], ys = (lod === 0 ? [-34, -16, 0, 20, 42, 62, 80, 96, 112, 128, 145, 163, 182, 202, 222, 238, 246, 256, 272, 290, 308, 324, 337, 346, 350] : lod === 1 ? [-34, 0, 42, 80, 105, 130, 157, 182, 210, 236, 247, 262, 285, 310, 332, 348] : [-34, 75, 160, 205, 238, 250, 285, 325, 352]).map(up);
  const inset = lod === 2 ? 2 : 1.5;
  const P = Array.from({ length: n + 1 }, (_, i) => ys.map((y): V3 => {
    const q = (i / n) * Math.PI * 2, s = Math.sin(q), c = -Math.cos(q), pw = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 2 / S.hairSquare);
    const g = inset * smooth(168, 215, y), a = Math.max(4, at(S.hull, y, 1) - g), zb = at(S.hull, y, 3) + g; let zf = at(S.hull, y, 2) - g, yy = y;
    if (y > 200 && y <= 240) zf = Math.min(zf, 128);
    const x = pw(s) * a, z0 = pw(c), z = (zf + zb) / 2 + z0 * (zf - zb) / 2;
    // the front hairline: a dip where the hair parts, a rise either side of it
    if (z > 90 && y > 230 && y < 262) yy += (5 * Math.exp(-(((Math.abs(x - 8) - 72) / 30) ** 2)) - 7 * Math.exp(-(((x - 8) / 26) ** 2))) * smooth(90, 125, z);
    // the throat: the two cords from behind the jaw down to the pit between the collarbones, the apple, the pit
    if (y < 70 && z > 0 && lod < 2) { const q = Math.abs(x), o = (4.2 * bell(q - lerp(15, 78, clamp((y + 34) / 92)), 9) + 3.4 * bell(q, 9) * bell(y - 12, 12) - 3.4 * bell(q, 11) * bell(y + 30, 14)) * smooth(70, 48, y) * smooth(-34, 4, y), l = Math.hypot(x / a, z / zf) || 1; return [x + (x / a / l) * o, yy, z + (z / zf / l) * o]; }
    return slimmer([x, yy, z]);
  }));
  const dark = rgb(t.hair), top = ys.length - 1;
  // (the stubble ends at the jaw: the throat's front is painted from clean skin)
  const bare = (p: V3) => cellUV.side([p[0], lerp(p[1], Math.min(p[1], -4), smooth(-24, 16, p[2]) * smooth(96, 74, p[1])), p[2]]);
  surf(M, f, P, {
    bone: (p) => (p[1] < 10 ? f.neck : f.head), wrap: true, flip: true, rough: (_i, j) => (ys[j] > 190 ? HAIR_ROUGH + 0.06 : 0.6), uv: (_i, j) => (ys[j] >= 200 ? cellUV.strand : bare),
    color: (_i, j, p) => (ys[j] >= 200 ? mul(dark, 1.15) : mul([1, 1, 1], 1 - 0.3 * smooth(-10, 44, p[1]) * smooth(76, 60, p[1]) * smooth(20, 70, p[2]) - 0.1 * smooth(20, -20, p[1]) - 0.13 * smooth(60, 40, p[1]) * smooth(0, 60, p[2]))),
  });
  // the crown closed over
  const cap: V3[][] = P.map((col) => [col[top], [0, ys[top] + 3, (at(S.hull, crown, 2) + at(S.hull, crown, 3)) / 2 - 4]]);
  surf(M, f, cap, { bone: f.head, wrap: true, flip: true, rough: HAIR_ROUGH + 0.06, color: () => dark });
}

// ------------------------------------------------------------------------------------------------ the locks
/** a point traced from the picture: the view (f front, l his left side, r his right side, b the back, t from above in x and z)
 *  and its pixel there; then how far off the hair's outer shape it runs */
type Tr = ['f' | 'l' | 'r' | 'b' | 't', number, number, number?];
interface Lock { w: number; off?: number; p: Tr[]; tip?: number; near?: boolean; lit?: number;
  /** in place of traced points: the points it runs through, on the hair's shape; whether it starts on the front hairline */
  g?: V3[]; front?: boolean;
  /** not hair: the scalp that shows along a parting, as a thin flat band */
  scalp?: boolean }
function traced([v, a, b, off]: Tr): { p: V3; off: number } {
  let o: V3, d: V3;
  if (v === 'f') { o = [a - 208, 380 - b, 260]; d = [0, 0, -1]; } else if (v === 'l') { o = [230, 380 - b, 1582 - a]; d = [-1, 0, 0]; }
  else if (v === 'r') { o = [-230, 825 - b, a - 194]; d = [1, 0, 0]; } else if (v === 'b') { o = [671 - a, (825 - b) * 0.985, -260]; d = [0, 0, 1]; }
  else { o = [a, 400, b]; d = [0, -1, 0]; }
  let best = 1e9, q: V3 = o; const H = S.hull;
  for (let s = 0; s < 260; s += 2) { const p: V3 = [o[0] + d[0] * s, o[1] + d[1] * s, o[2] + d[2] * s], g = hullF(p[0], p[1], p[2], H); if (g < best) { best = g; q = p; } if (g < 0) break; }
  return { p: onHull(q, 0, H).p, off: off ?? 0 };
}
/** Hair combed straight back (HeadShape.comb; round 3's target pictures, owner-refs/images/chatgpt-launch-2026-12-28/11-chad-hair: "combed straight back from a
 *  clean side parting, low and tight to the skull with visible fine comb lines ... a sharp line where [the fade] meets the top ... no loose lock on the
 *  forehead"). `front` strands start along the front hairline, `temple` more down each temple's edge; each runs back over the hair's shape, falling `slope` for
 *  every unit back, so it lies level along the side and turns down the back of the head, and ends on the line over the fade (`edge`: its height at the temple,
 *  and the lowest it goes, behind the ear). The parting: `part` degrees round to his left one strand is left out from the hairline to the crown. `w`: a
 *  strand's half-width; `rise`: how high it stands for its width */
interface Comb { front: number; temple: number; slope: number; edge: [number, number]; part: number; w: number; rise: number }
// (the round's repair, the same day: 35 finer and flatter strands for 27 of w 6.4 standing 0.45, which read as ribs, not as combed hair; each ends on the
//  line itself and goes under the hair's shape over its last step, at its full width, so the ends make one even line and not a row of teeth; the temples'
//  strands start as wide as the front's; the parting's scalp a thinner and far darker band, which had read as an orange stripe)
const COMBED: Comb = { front: 35, temple: 5, slope: 0.16, edge: [205, 168], part: 28, w: 5.1, rise: 0.3 };
/** how wide the hair's outer shape is at a height and a depth */
const hullX = (y: number, z: number) => { const zf = at(S.hull, y, 2), zb = at(S.hull, y, 3); return at(S.hull, y, 1) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(z - (zf + zb) / 2) / ((zf - zb) / 2), S.hairSquare)), 1 / S.hairSquare); };
/** where the temple's edge of the hair is (z), and the front hairline's height */
const TEMPLE_Z = 92, HAIRLINE = 243;
function combed(c: Comb): Lock[] {
  /** how many steps back from the hairline the parting runs */
  const PART = 13;
  const out: Lock[] = [], edge = (z: number) => Math.max(c.edge[1], c.edge[0] - c.slope * (TEMPLE_Z - z)), STEP = 12;
  /** one strand from its root, as the points it runs through; `skip`: without its first steps */
  const run = (root: V3, skip = 0): V3[] => {
    const g: V3[] = []; let h = onHull(root);
    for (let k = 0; k < 64; k++) {
      // (it ends on the line itself, not a step past it: the ends of all of them make one even line)
      if (k && h.p[1] < edge(h.p[2]) && g.length) {
        const a = g[g.length - 1]; let lo = 0, hi = 1;
        for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2, q = onHull([lerp(a[0], h.p[0], m), lerp(a[1], h.p[1], m), lerp(a[2], h.p[2], m)]).p; if (q[1] < edge(q[2])) hi = m; else lo = m; }
        // (a short last step would make the curve through the points hook at its end: the point before moves there instead)
        const end = onHull([lerp(a[0], h.p[0], lo), lerp(a[1], h.p[1], lo), lerp(a[2], h.p[2], lo)]).p;
        if (lo < 0.5 && g.length > 2) g[g.length - 1] = end; else g.push(end);
        break;
      }
      if (k >= skip) g.push(h.p);
      if (k && h.p[1] < edge(h.p[2])) break;
      const l0 = Math.hypot(...h.n) || 1, n: V3 = [h.n[0] / l0, h.n[1] / l0, h.n[2] / l0];
      // (back along the hair's shape: up it where it faces forward, down it where it faces back, and falling a little all the way)
      const up = 1.3 * n[2] - c.slope, d = up * n[1] - n[2], t: V3 = [-d * n[0], up - d * n[1], -1 - d * n[2]], l = Math.hypot(...t) || 1;
      h = onHull([h.p[0] + (t[0] / l) * STEP, h.p[1] + (t[1] / l) * STEP, h.p[2] + (t[2] / l) * STEP]);
    }
    return g;
  };
  const lay = (g: V3[], front: boolean, i: number) => { if (g.length > 2) out.push({ w: c.w * (0.94 + 0.03 * ((i * 7) % 5)), off: i % 2 ? 0.7 : 0, p: [], g, front, tip: 1 }); };
  // the front hairline, from his right temple round to his left; the angle its ends are at
  const reach = Math.atan2(hullX(HAIRLINE, TEMPLE_Z), TEMPLE_Z - C0[2]), parted = Math.round((0.5 + (c.part * Math.PI) / 180 / (2 * reach)) * (c.front - 1));
  for (let i = 0; i < c.front; i++) {
    const a = lerp(-reach, reach, i / (c.front - 1));
    const root: V3 = [Math.sin(a) * 200, C0[1] + 0.125 * 200, C0[2] + Math.cos(a) * 200];
    lay(run(root, i === parted ? PART : 0), i !== parted, i);
    if (i === parted) out.push({ w: 1.7, off: -0.2, p: [], g: run(root).slice(0, PART + 2), front: true, tip: 0.2, scalp: true });
  }
  for (const sd of [1, -1]) for (let i = 0; i < c.temple; i++) { const y = lerp(HAIRLINE - 8, c.edge[0] + 4, c.temple > 1 ? i / (c.temple - 1) : 0); lay(run([sd * hullX(y, TEMPLE_Z), y, TEMPLE_Z]), false, c.front + i); }
  return out;
}

/** (round 3) how traced locks lie on hair worn close: how wide a lock is against the picture's and each of its two strands against the
 *  lock (they overlap a little), how far apart the two are (in a strand's half-widths), how high a strand stands for its width (the picture's: 0.5),
 *  what is left of a lock's own lift off the hair (times, less), and how deep its root and its end tuck in (the front's roots, the others', the ends) */
const COMB = { wide: 0.8, strand: 0.56, apart: 0.9, rise: 0.24, off: [0.3, 1.2], tuck: [6, 10, 6] };
/** how glossy the hair is (the picture's locks were 0.46) */
const HAIR_ROUGH = 0.34;
const crv = (P: V3[], t: number): V3 => {
  const n = P.length - 1, x = clamp(t) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i, p = (k: number) => P[clamp(k, 0, n)], a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2);
  return [0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f)) as V3;
};
function locks(M: MeshBuild, f: SculptFit, lod: Lod, t: SculptTones) {
  const dark = rgb(t.hair), lit = rgb(t.sheen), nAcross = [4, 2, 2][lod], arcs = Array.from({ length: nAcross + 1 }, (_, k) => -1 + (2 * k) / nAcross);
  /** one lock: its middle line, the way out along it, its half-width, how much it stands up */
  const lock = (n: number, mid: (s: number) => { p: V3; n: V3 }, w0: number, tip: number, root: number, seed: number, glow = 1, side = 0, rise = COMB.rise, paint?: RGB) => {
    const St = Array.from({ length: n + 1 }, (_, i) => mid(i / n)), grid: V3[][] = [], ks: number[][] = [];
    for (let i = 0; i <= n; i++) {
      const s = i / n, a = St[Math.max(0, i - 1)].p, b = St[Math.min(n, i + 1)].p, N = St[i].n, T: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...T) || 1;
      let B: V3 = [T[1] * N[2] - T[2] * N[1], T[2] * N[0] - T[0] * N[2], T[0] * N[1] - T[1] * N[0]]; const l = Math.hypot(...B) || 1; B = [B[0] / l, B[1] / l, B[2] / l]; void L;
      const w = w0 * lerp(root, 1, smooth(0, 0.28, s)) * lerp(tip, 1, Math.pow(1 - smooth(0.5, 1, s), 0.8)), h = Math.min(w, w0) * rise;
      // (`side`: one of the two strands a lock is combed into, half a lock to that side of its middle line)
      grid.push(arcs.map((v0) => { const v = v0 + side * COMB.apart, c = Math.pow(Math.max(0, 1 - v0 * v0), 0.62), o = h * c * (1 + 0.16 * v0) - h * 0.42; return slimmer([St[i].p[0] + B[0] * w * v + N[0] * o, St[i].p[1] + B[1] * w * v + N[1] * o, St[i].p[2] + B[2] * w * v + N[2] * o]); }));
      ks.push(arcs.map(() => s));
    }
    const shift = (seed * 0.37) % 1;
    surf(M, f, grid, {
      bone: f.head, flip: true, rough: HAIR_ROUGH,
      color: (i, j) => {
        const v = arcs[j], s = ks[i][0], crest = Math.pow(clamp(1 - Math.abs(v - 0.12) / 0.95), 0.9), sheen = 0.28 + 0.72 * Math.exp(-(((s - 0.42 - 0.18 * (shift - 0.5)) / 0.26) ** 2));
        return paint ?? mul(mix(dark, lit, crest * sheen * glow), 0.5 + 0.5 * Math.min(1, crest * 2.4));
      },
      uv: () => cellUV.lock(grid, ks, shift),
    });
  };
  (S.comb ? combed(S.comb) : S.locks).forEach((k, q) => {
    if (lod === 2 && q % (k.g ? 2 : 3) !== 0) return;
    const pts = k.g ? k.g.map((p) => ({ p, off: 0 })) : k.p.map(traced), P = pts.map((p) => p.p), O = pts.map((p): V3 => [p.off, 0, 0]), front = k.g ? !!k.front : k.p[0][0] === 'f';
    let len = 0; for (let i = 1; i < P.length; i++) len += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]);
    const n = lod === 0 ? clamp(Math.round(len / 11), 8, 26) : lod === 1 ? clamp(Math.round(len / 24), 5, 12) : 4, off = k.g ? k.off ?? 0 : (k.off ?? 4) * COMB.off[0] - COMB.off[1];
    // (a point's own lift off the hair, where the picture's lock flicked up, is combed down with the rest; where it tucks in, it still does)
    // (a combed strand goes under over its last step, whatever its length: so all of them go under on one line)
    const own = (s: number) => { const o = crv(O, s)[0]; return o > 0 ? o * COMB.off[0] / 0.85 : o; };
    const mid = (s: number) => onHull(crv(P, s), off + own(s) - (front ? COMB.tuck[0] : COMB.tuck[1]) * (1 - smooth(0, k.g ? Math.min(0.16, 40 / len) : 0.16, s)) - (k.g ? COMB.tuck[2] * smooth(1 - 1 / n, 1, s) : k.tip === undefined ? COMB.tuck[2] * smooth(0.6, 1, s) : 0));
    // (a combed strand: as it is, blunt where it ends over the fade; far: every other one, wider)
    if (k.scalp) { if (lod < 2) lock(n, mid, k.w, k.tip ?? 0.2, 0.9, q + 1, 1, 0, 0.1, mix(rgb(t.skin), dark, 0.9)); }
    else if (k.g) lock(n, mid, k.w * (lod === 2 ? 1.9 : 1), k.tip ?? 0.5, 0.95, q + 1, k.lit ?? 1, 0, S.comb?.rise);
    // (a traced lock, near and mid: two finer strands side by side; far: one)
    else if (lod === 2) lock(n, mid, k.w * 1.75 * COMB.wide, k.tip ?? 0.1, front ? 0.55 : 0.3, q + 1, k.lit ?? 1);
    else for (const side of [-1, 1]) lock(n, mid, k.w * 1.72 * COMB.wide * COMB.strand, k.tip ?? 0.1, front ? 0.55 : 0.3, q + 1 + (side > 0 ? 0.5 : 0), k.lit ?? 1, side);
  });
  if (S.curl && !S.comb) lock([22, 11, 5][lod], (s) => { const p = crv(S.curl!, s), n: V3 = [-0.25 * (1 - s), 0.12, 0.96]; return { p, n }; }, 8.5, 0.06, 0.6, 5, 0.6);
}

// ------------------------------------------------------------------------------------------------ brows, glasses, ears, stones
const sides = (g: (s: 1 | -1) => void) => { g(1); g(-1); };
function brows(M: MeshBuild, f: SculptFit, lod: Lod, t: SculptTones) {
  // (each station from the nose out: x, its bottom, its top)
  const B = S.brows, st = lod === 0 ? B : lod === 1 ? [B[0], B[1], B[3], B[4], B[6], B[7]] : [B[0], B[3], B[5], B[7]];
  const sec = lod === 0 ? [[0, -3], [0.02, 3.5], [0.16, 6.6], [0.5, 7.6], [0.84, 6.2], [0.98, 3], [1, -3]] : lod === 1 ? [[0, -3], [0.1, 6], [0.9, 6], [1, -3]] : [[0, 0], [0.5, 7], [1, 0]];
  const dark = rgb(t.hair), lit = mix(dark, rgb(t.sheen), 0.2);
  sides((sd) => surf(M, f, st.map(([x, y0, y1], i) => sec.map(([v, h]): V3 => { const y = lerp(y0, y1, v), e = i === 0 || i === st.length - 1 ? 0.35 : 1; return [sd * x, y, lerp(faceZ(x, y), faceZ(45, y), h > 0 ? 0.4 * smooth(50, 95, x) * 0.2 : 0) + h * e * 0.62]; })), { bone: f.head, flip: sd === 1 ? false : true, rough: 0.55, color: (_i, j) => mix(dark, lit, sec[j][0] > 0.4 ? 0.8 : 0.1) }));
}

/** the frame's half outline (x, y; anticlockwise from its top inner corner) with rounded corners, `n` points a corner */
function outline(c: [number, number, number][], n: number): [number, number][] {
  const out: [number, number][] = [];
  c.forEach(([x, y, r], i) => {
    const a = c[(i + c.length - 1) % c.length], b = c[(i + 1) % c.length], ua = Math.hypot(a[0] - x, a[1] - y), ub = Math.hypot(b[0] - x, b[1] - y);
    const p0 = [x + ((a[0] - x) / ua) * r, y + ((a[1] - y) / ua) * r], p1 = [x + ((b[0] - x) / ub) * r, y + ((b[1] - y) / ub) * r];
    for (let k = 0; k < n; k++) { const q = n === 1 ? 0.5 : k / (n - 1), m = 1 - q; out.push([m * m * p0[0] + 2 * m * q * x + q * q * p1[0], m * m * p0[1] + 2 * m * q * y + q * q * p1[1]]); }
  });
  return out;
}
/** the glasses' front plane: bowed back to the sides, leaning in at the bottom */
const glassZ = (x: number, y: number) => 176 - 9 * (x / 100) ** 2 - (170 - y) * 0.17;
const BROWS = [[9, 170, 175], [12, 169.5, 180.5], [30, 171.5, 184], [52, 174, 188], [70, 176.5, 192], [79, 176.5, 191.5], [87, 174, 184], [95, 171, 174]];
export const SCULPT_LENS: [number, number, number][] = [[11, 165.8, 4], [17, 128, 7], [86, 127.5, 9], [94.5, 149, 6], [99, 166, 4]];
const RIM: [number, number, number][] = [[4, 170.5, 1], [12, 121.5, 10], [93, 121, 13], [103.5, 147, 10], [110.5, 172, 4]];
/** the frame's and the lens's roughness (tests/chad-look.mjs tells the parts apart by them) */
export const SCULPT_FRAME = 0.24, SCULPT_LENS_ROUGH = 0.1;
function glasses(M: MeshBuild, f: SculptFit, lod: Lod, t: SculptTones) {
  const n = [5, 3, 1][lod], frame = rgb(t.frame), edge = rgb(0x303136), lens = rgb(t.lens), bone = f.head;
  const hole = outline(SCULPT_LENS, n), rim = outline(RIM, n), N = hole.length, inn = (k: number) => rim.map((p, i): [number, number] => [lerp(p[0], hole[i][0], k), lerp(p[1], hole[i][1], k)]);
  const tone = (up: number, k: number) => mix(frame, edge, clamp(0.12 + 0.5 * up) * k);
  sides((sd) => {
    const at3 = (p: [number, number], z: number): V3 => [sd * p[0], p[1], glassZ(p[0], p[1]) + z];
    const up = (i: number) => clamp(((rim[i % N][1] - 146) / 27) * 0.5 + 0.5);
    // the rim: its back, side, bevel, flat front, the step in to the lens
    const R: [[number, number][], number, number][] = lod === 2 ? [[rim, -14, 0.2], [rim, 0, 0.6], [hole, -1, 0]] : [[rim, -24, 0.1], [rim, -3, 0.25], [inn(0.05), -2.6, 1], [inn(0.24), 0, 1], [inn(0.3), 0, 0.25], [inn(0.78), 0, 0.2], [inn(0.95), -1.6, 0.7], [hole, -5, 0.05]];
    surf(M, f, R.map(([l, z]) => Array.from({ length: N + 1 }, (_, i) => at3(l[i % N], z * (z < -20 ? 0.45 + 0.55 * smooth(10, 90, l[i % N][0]) : 1)))), { bone, flip: sd === 1, rough: SCULPT_FRAME, color: (i, j) => tone(up(j), R[i][2]) });
    // the lens: near black, graded lighter to its foot
    const cx = 59, cy = 147, dz = lod === 2 ? -1 : -5;
    surf(M, f, [1, 0].map((k) => Array.from({ length: N + 1 }, (_, i): V3 => at3([lerp(cx, hole[i % N][0], k * 1.03), lerp(cy, hole[i % N][1], k * 1.03)], dz - 0.4 * k + 1.5 * (1 - k)))), { bone, flip: sd === 1, rough: SCULPT_LENS_ROUGH, color: (_i, _j, p) => mul(lens, lerp(4.4, 0.7, clamp((p[1] - 126) / 40))) });
    if (lod < 2) for (const [x0, y0, x1, y1, w] of [[36, 136, 76, 158.5, 1.5], [41, 134.5, 70, 151, 0.7]].slice(0, lod === 0 ? 2 : 1)) {
      // (the light across both lenses the same way, up to his left)
      const m = sd === 1 ? [x0, x1] : [118 - x0, 118 - x1], q = (x: number, y: number): V3 => at3([x, y], -3), c = new THREE.Color(0x191a1d);
      const a = q(m[0], y0 - w), b = q(m[1], y1 - w), d = q(m[1], y1 + w), e = q(m[0], y0 + w), S = (p: V3): V3 => [p[0] * f.u, f.base + p[1] * f.u, p[2] * f.u];
      M.facet(bone, [S(a), S(b), S(d), S(e)], [0, f.base + 140 * f.u, 0], c, 0.2);
    }
    // the end piece and the temple back to the ear: a deep, plain bar
    const st: [number, number, number, number, number, number][] = [[100.5, 157, 0.55, 0.83, 172, 150], [111, 150, 0.8, 0.6, 171, 150], [113.5, 137, 0.99, 0.12, 170, 149], [113, 110, 1, 0, 168, 149], [111, 60, 1, 0, 164.5, 148.5], [109, 30, 1, 0, 162, 148]];
    // (its underside reaches the skin: a gap there let a thread of light through, a faint line across the cheek)
    const sec = lod === 2 ? [[-1, 1], [1, 1], [1, -1], [-1, -1]] : [[-1, 1], [0.5, 1], [1, 0.8], [1, -0.8], [0.5, -1], [-5, -1]];
    surf(M, f, sec.map(([o, v]) => st.map(([x, z, nx, nz, y1, y0]): V3 => [sd * (x + nx * o * 3), (y0 + y1) / 2 + (v * (y1 - y0)) / 2, z + nz * o * 3])), { bone, flip: sd === -1, rough: SCULPT_FRAME, color: (i) => tone(sec[i][1] > 0 ? 0.6 : 0, sec[i][1] === 0.8 || sec[i][0] === 0.5 ? 1 : 0.35) });
    // the silver bar on it
    const y = 161, g = lod === 2 ? 0 : 1, bar = (z: number, yy: number, o: number): V3 => [sd * (lerp(111, 113.7, (z - 60) / 78) + 3 + o), yy, z], S = (p: V3): V3 => [p[0] * f.u, f.base + p[1] * f.u, p[2] * f.u], pin = new THREE.Color(t.pin), ins: V3 = [0, f.base + y * f.u, 122 * f.u];
    M.facet(bone, [bar(110, y - 2.4, 1.6), bar(134, y - 2.4, 1.6), bar(134, y + 2.4, 1.6), bar(110, y + 2.4, 1.6)].map(S), ins, pin, 0.25);
    if (g) { M.facet(bone, [bar(109, y + 3.4, 0), bar(135, y + 3.4, 0), bar(134, y + 2.4, 1.6), bar(110, y + 2.4, 1.6)].map(S), ins, pin.clone().multiplyScalar(1.25), 0.25); M.facet(bone, [bar(109, y - 3.4, 0), bar(135, y - 3.4, 0), bar(134, y - 2.4, 1.6), bar(110, y - 2.4, 1.6)].map(S), ins, pin.clone().multiplyScalar(0.55), 0.25); }
    if (lod < 2) M.facet(bone, [bar(135, y - 3.4, 0), bar(135, y + 3.4, 0), bar(134, y + 2.4, 1.6), bar(134, y - 2.4, 1.6)].map(S), [0, ins[1], 100 * f.u], pin, 0.25);
  });
  // the one bridge between them
  const bx = lod === 0 ? [-9, -5, 0, 5, 9] : [-9, 0, 9], arch = (x: number) => 152 - 5 * (x / 9) ** 2;
  const rows: [(x: number) => number, number, number][] = [[() => 168.8, -16, 0.2], [() => 168.8, -2.6, 0.6], [() => 167, 0, 1], [() => 166.4, 0, 0.3], [(x) => arch(x) + 2, 0, 0.2], [arch, -3, 0.1], [arch, -16, 0.1]];
  surf(M, f, bx.map((x) => rows.map(([y, z]): V3 => [x, y(x), glassZ(x, y(x)) + z])), { bone, flip: true, rough: SCULPT_FRAME, color: (_i, j) => tone(0.7, rows[j][2]) });
}

function ears(M: MeshBuild, f: SculptFit, lod: Lod, t: SculptTones) {
  const rings = lod === 0 ? [[0, 5.2], [0.3, 5.2], [0.5, 6], [0.62, 9], [0.8, 10.2], [0.93, 8.6], [1, 4.5], [1, -14]] : lod === 1 ? [[0, 5.4], [0.5, 6.2], [0.78, 10], [1, 4.5], [1, -14]] : [[0, 9], [1, 5], [1, -8]], n = [20, 12, 7][lod], c = rgb(t.skin);
  sides((sd) => surf(M, f, rings.map(([r, h]) => Array.from({ length: n + 1 }, (_, i): V3 => {
    const q = (i / n) * Math.PI * 2, pw = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.8), z = pw(Math.cos(q)), y = pw(Math.sin(q));
    // (the hollow sits high, over a full lobe; the ear leans back at the top)
    const inner = r < 0.75, yy = 130 + y * r * 34 + (inner ? 6 * (1 - r) : 0), w = 18 * (1 - 0.3 * smooth(122, 96, yy));
    return [sd * (103 + h * 1.05 + 9 * smooth(98, 158, yy) - 9 * z * r), yy, 18 + z * r * w - (yy - 130) * 0.12];
  })), { bone: f.head, flip: sd === 1, rough: 0.58, color: (i) => mul([c[0], c[1] * 0.94, c[2] * 0.89], rings[i][0] < 0.4 && lod < 2 ? 0.66 : rings[i][0] < 0.65 && lod < 2 ? 0.82 : 1) }));
}
/** a square-cut stone in each lobe: its table, four wide bevels split in two, its sides, in a thin setting */
function studs(M: MeshBuild, f: SculptFit, lod: Lod, t: SculptTones) {
  const metal = new THREE.Color(t.metal), S = (p: V3): V3 => [p[0] * f.u, f.base + p[1] * f.u, p[2] * f.u];
  sides((sd) => {
    const n = 0.5, out: V3 = [sd * Math.cos(n), 0, Math.sin(n)], al: V3 = [-sd * Math.sin(n), 0, Math.cos(n)], c: V3 = [sd * 113, 104.5, 20];
    const at3 = (a: number, y: number, h: number): V3 => S([c[0] + al[0] * a + out[0] * h, c[1] + y, c[2] + al[2] * a + out[2] * h]), ins = S([c[0] - out[0] * 20, c[1], c[2] - out[2] * 20]);
    const q = (r: number, h: number) => [[-r, -r], [r, -r], [r, r], [-r, r]].map(([a, y]) => at3(a, y, h)), r0 = q(6.9, -2), r1 = q(7.2, 3.6), r2 = q(4, 6.8), tones = [0.36, 1.5, 0.8, 0.26, 1.7, 0.55, 1.1, 0.42], W = (k: number) => new THREE.Color(0xeaf2ff).multiplyScalar(k);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, mid = r2[i].map((v, k) => (v + r2[j][k]) / 2) as V3;
      M.facet(f.head, [r0[i], r0[j], r1[j], r1[i]], ins, lod === 2 ? W(0.8) : metal.clone().multiplyScalar(i % 2 ? 0.8 : 1.05), 0.2);
      if (lod === 2) continue;
      M.facet(f.head, [r1[i], r1[j], mid], ins, W(tones[(i * 2 + (sd > 0 ? 1 : 0)) % 8]), 0.08); M.facet(f.head, [r1[i], mid, r2[i]], ins, W(tones[(i * 2 + 3) % 8]), 0.08); M.facet(f.head, [r1[j], r2[j], mid], ins, W(tones[(i * 2 + 6) % 8]), 0.08);
    }
    if (lod === 2) M.facet(f.head, r1, ins, W(1.25), 0.08); else { M.facet(f.head, [r2[0], r2[1], r2[2]], ins, W(1.5), 0.05); M.facet(f.head, [r2[0], r2[2], r2[3]], ins, W(0.62), 0.05); }
  });
}

/** Chad's (round 3, 2026-12-28: no stones in his ears; the hair combed straight back close to the skull, COMBED on HULL, no lock on the forehead) */
export const CHAD_HEAD: HeadShape = { mask: MASK, faceSquare: P_FACE, nose: NOSE, lips: 1, hull: HULL, hairSquare: P_HAIR, locks: [], curl: null, brows: BROWS, glasses: true, studs: false, comb: COMBED };
export { at as rowAt, smooth as ease, lerp as between };
export function sculptedHead(M: MeshBuild, f: SculptFit, lod: Lod, t: SculptTones, shape: HeadShape = CHAD_HEAD) {
  S = shape; level = lod;
  mask(M, f, lod, t); skull(M, f, lod, t); locks(M, f, lod, t); brows(M, f, lod, t); if (S.glasses) glasses(M, f, lod, t); ears(M, f, lod, t); if (S.studs) studs(M, f, lod, t);
}
