// The blocky figures' geometry (owner, 2026-12-06: the eight as blocky toy figures; brief
// owner-refs/briefs/blocky-cast-build-2026-12-06.md). Every part is a softly bevelled box (or a ring), rigid on one bone
// of the people builder's skeleton, with its colour in the vertex colours. A level of detail is one indexed mesh: one
// draw call, one material (the people builder's own coarse-level material, people/lod.ts lodMaterial, with the face
// decals' atlas as its map). Body vertices sample the atlas's white row; the head's front samples the character's face.
// Frame: metres, y up, the figure faces +z, x is the figure's LEFT (as people/body.ts).
import * as THREE from 'three';

export type V3 = [number, number, number];

export interface BoxOpts {
  /** the bevel's radius (m); clamped to 45% of the smallest half-size */
  r?: number;
  /** bevel segments per side of an edge (0: a plain box, flat shaded) */
  seg?: number;
  /** the box's rotation in the rest frame, about its own centre */
  q?: THREE.Quaternion;
  /** turned about this point instead of the box's centre (with q) */
  pivot?: V3;
  /** roughness (the material reads it per vertex); 0.68 when unset: matte plastic */
  rough?: number;
  /** the +z face mapped to this rectangle of the atlas (u0, v0, u1, v1) over the face's own x0..x1, y0..y1 (box-local
   *  metres); its vertices are white so the atlas carries the colour. The other faces sample the white row */
  decal?: { rect: [number, number, number, number]; x: [number, number]; y: [number, number] };
  /** width (x) at the bottom and at the top as shares of `size[0]` (a tapered block: a jacket's V, a waist) */
  taperX?: [number, number];
  /** depth (z) at the bottom and the top as shares of `size[2]` */
  taperZ?: [number, number];
  /** the box's centre moves this far in z from bottom to top (a lean: a hair panel, a stiletto) */
  shearZ?: number;
  /** the flat faces cut at about this spacing (m), for a block bent afterwards (or per axis x, y, z; 0 uncut); unset:
   *  one span between the bevels */
  div?: number | V3;
  /** the colour the bevels run to at their middle: a soft line of light along every edge, so black cloth keeps its form in
   *  the dark (Chad's black suit); unset: the box's own colour all over */
  edge?: number;
}

/** a point of a sheet (MeshBuild.sheet): where it is (rest frame), its colour, its roughness; `n`: the way out there (a
 *  wall's normal); `m`: the second number of the `aLod` attribute (0 on the figures; the driving arms' watch: how metal) */
/** (`w`: the share of the sheet's second bone, `bone2`, in moving it) */
export interface SheetPoint { p: V3; c: THREE.Color; rough: number; n?: V3; m?: number; w?: number }

const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3(), _w = new THREE.Vector3();

/** an indexed geometry with the vertices that share a position merged (a sphere's seam and poles) */
function mergeClose(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const P = g.attributes.position, idx = g.index!, key = new Map<string, number>(), remap: number[] = [], pos: number[] = [];
  for (let i = 0; i < P.count; i++) {
    const k = `${Math.round(P.getX(i) * 1e5)},${Math.round(P.getY(i) * 1e5)},${Math.round(P.getZ(i) * 1e5)}`;
    let j = key.get(k);
    if (j === undefined) { j = pos.length / 3; key.set(k, j); pos.push(P.getX(i), P.getY(i), P.getZ(i)); }
    remap.push(j);
  }
  const out: number[] = [];
  for (let t = 0; t < idx.count; t += 3) {
    const a = remap[idx.getX(t)], b = remap[idx.getX(t + 1)], c = remap[idx.getX(t + 2)];
    if (a !== b && b !== c && a !== c) out.push(a, b, c);
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  m.setIndex(out);
  return m;
}
const lin = (hex: number) => new THREE.Color(hex);

/** the positions along one tangent axis of a face: the core coordinate and the tangent of the bevel's angle there;
 *  with a spacing `div` (m), the flat span between the bevels is cut at about that spacing (a block that is bent
 *  afterwards: the driving view's hands round the rim) */
function axis(core: number, n: number, div = 0): { c: number; t: number }[] {
  const mid: { c: number; t: number }[] = [];
  const cuts = div > 0 ? Math.max(0, Math.ceil((2 * core) / div) - 1) : 0;
  for (let i = 1; i <= cuts; i++) mid.push({ c: -core + (2 * core * i) / (cuts + 1), t: 0 });
  if (n <= 0) return [{ c: -core, t: 0 }, ...mid, { c: core, t: 0 }];
  const out: { c: number; t: number }[] = [];
  for (let k = n; k >= 0; k--) out.push({ c: -core, t: -Math.tan((Math.PI / 4) * (k / n)) });
  out.push(...mid);
  for (let k = 0; k <= n; k++) out.push({ c: core, t: Math.tan((Math.PI / 4) * (k / n)) });
  return out;
}

export class MeshBuild {
  pos: number[] = []; nrm: number[] = []; col: number[] = []; uv: number[] = []; lod: number[] = []; bone: number[] = []; idx: number[] = [];
  /** the vertices carrying the face decal and their base uvs (the expressions shift them a row down the atlas) */
  faceVerts: number[] = []; faceUV: number[] = [];
  /** the vertices that follow two bones (long hair, from the head to the body): vertex, second bone, its share */
  mix: [number, number, number][] = [];
  /** the vertices that follow up to four bones (a sculpted hand's fingers): vertex, its bones and their shares */
  joints: [number, [number, number][]][] = [];
  /** what each vertex is made of and how freely it moves (ultra/wardrobe/cloth.ts): only on a figure that wears an outfit */
  cloth: number[] = [];
  /** the vertices from `from` on are of this fabric; `sway` 0..1, one number or by place */
  tag(from: number, fab: number, sway: number | ((x: number, y: number, z: number) => number) = 0) {
    for (let v = from; v < this.verts; v++) { this.cloth[v * 2] = fab; this.cloth[v * 2 + 1] = typeof sway === 'number' ? sway : sway(this.pos[v * 3], this.pos[v * 3 + 1], this.pos[v * 3 + 2]); }
  }
  constructor(private white: [number, number]) {}
  /** where a vertex with no paint of its own samples the atlas */
  get whiteUV() { return this.white; }

  get verts() { return this.pos.length / 3; }
  get tris() { return this.idx.length / 3; }

  /** a softly bevelled box: centre c (rest frame), full size, colour (sRGB hex) */
  box(bone: number, c: V3, size: V3, color: number, o: BoxOpts = {}) {
    const hx = size[0] / 2, hy = size[1] / 2, hz = size[2] / 2;
    const n = Math.max(0, Math.round(o.seg ?? 1));
    const r = n === 0 ? 0 : Math.min(o.r ?? Math.min(hx, hy, hz) * 0.35, Math.min(hx, hy, hz) * 0.45);
    const core = [hx - r, hy - r, hz - r];
    const q = o.q ?? null;
    _m.identity();
    if (q) _m.makeRotationFromQuaternion(q);
    const pv = o.pivot;
    if (q && pv) {
      // rotate about the pivot: x' = R (x + c - p) + p
      _v.set(c[0] - pv[0], c[1] - pv[1], c[2] - pv[2]).applyQuaternion(q);
      _m.setPosition(_v.x + pv[0], _v.y + pv[1], _v.z + pv[2]);
    } else _m.setPosition(c[0], c[1], c[2]);
    _n.getNormalMatrix(_m);
    const cl = lin(color), white = lin(0xffffff), ed = o.edge !== undefined && n > 0 ? lin(o.edge) : null;
    const rough = o.rough ?? 0.68;
    const faces: [number, number, number, number][] = [[0, 1, 1, 2], [0, -1, 2, 1], [1, 1, 2, 0], [1, -1, 0, 2], [2, 1, 0, 1], [2, -1, 1, 0]];
    for (const [a, s, b, cc] of faces) {
      const dv = (k: number) => (typeof o.div === 'number' ? o.div : o.div ? o.div[k] : 0);
      const Lb = axis(core[b], n, dv(b)), Lc = axis(core[cc], n, dv(cc));
      const base = this.verts;
      const decal = o.decal && a === 2 && s === 1 ? o.decal : null;
      for (let j = 0; j < Lc.length; j++) for (let i = 0; i < Lb.length; i++) {
        const d = [0, 0, 0];
        d[a] = s; d[b] = Lb[i].t; d[cc] = Lc[j].t;
        const len = Math.hypot(d[0], d[1], d[2]);
        const nn = [d[0] / len, d[1] / len, d[2] / len];
        const p = [0, 0, 0];
        p[a] = s * core[a] + r * nn[a]; p[b] = Lb[i].c + r * nn[b]; p[cc] = Lc[j].c + r * nn[cc];
        // tapers and lean, by the height through the box (0 at the bottom, 1 at the top)
        const f = hy > 0 ? (p[1] + hy) / (2 * hy) : 0.5;
        if (o.taperX) p[0] *= o.taperX[0] + (o.taperX[1] - o.taperX[0]) * f;
        if (o.taperZ) p[2] *= o.taperZ[0] + (o.taperZ[1] - o.taperZ[0]) * f;
        if (o.shearZ) p[2] += o.shearZ * (f - 0.5);
        if (decal) {
          const u = decal.rect[0] + ((p[0] - decal.x[0]) / (decal.x[1] - decal.x[0])) * (decal.rect[2] - decal.rect[0]);
          const v = decal.rect[1] + ((p[1] - decal.y[0]) / (decal.y[1] - decal.y[0])) * (decal.rect[3] - decal.rect[1]);
          this.faceVerts.push(this.verts); this.faceUV.push(u, v);
          this.uv.push(u, v); this.col.push(white.r, white.g, white.b);
        } else {
          this.uv.push(this.white[0], this.white[1]);
          const e = ed ? Math.min(1, Math.max(Math.abs(Lb[i].t), Math.abs(Lc[j].t))) ** 2 : 0;
          if (ed && e > 0) this.col.push(cl.r + (ed.r - cl.r) * e, cl.g + (ed.g - cl.g) * e, cl.b + (ed.b - cl.b) * e); else this.col.push(cl.r, cl.g, cl.b);
        }
        _v.set(p[0], p[1], p[2]).applyMatrix4(_m);
        _w.set(nn[0], nn[1], nn[2]).applyMatrix3(_n).normalize();
        this.pos.push(_v.x, _v.y, _v.z); this.nrm.push(_w.x, _w.y, _w.z);
        this.lod.push(rough, 0); this.bone.push(bone);
      }
      const W = Lb.length;
      for (let j = 0; j < Lc.length - 1; j++) for (let i = 0; i < W - 1; i++) {
        const k = base + j * W + i;
        this.idx.push(k, k + 1, k + W + 1, k, k + W + 1, k + W);
      }
    }
  }

  /**
   * a soft rounded mass (a superellipsoid: a sphere's directions raised to the power e, 1 an ellipsoid, smaller boxier):
   * the sheets' sculpted hair and the fur. size is the full extent; seg its rings (the slices are twice as many)
   */
  blob(bone: number, c: V3, size: V3, color: number, o: { e?: number; seg?: number; q?: THREE.Quaternion; rough?: number } = {}) {
    const e = o.e ?? 0.6, rings = Math.max(3, o.seg ?? 6), slices = rings * 2;
    const g = new THREE.SphereGeometry(1, slices, rings);
    const P = g.attributes.position as THREE.BufferAttribute;
    const pw = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
    for (let i = 0; i < P.count; i++) P.setXYZ(i, pw(P.getX(i)) * size[0] / 2, pw(P.getY(i)) * size[1] / 2, pw(P.getZ(i)) * size[2] / 2);
    g.deleteAttribute('normal'); g.deleteAttribute('uv');
    // (the sphere's seam is welded so the normals are smooth all round)
    const welded = mergeClose(g);
    welded.computeVertexNormals();
    const m = new THREE.Matrix4().compose(new THREE.Vector3(c[0], c[1], c[2]), o.q ?? new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
    this.geo(bone, welded, m, color, o.rough ?? 0.7);
    g.dispose();
  }

  /** a three.js geometry (positions, normals, index) placed by m, in one colour on one bone */
  geo(bone: number, g: THREE.BufferGeometry, m: THREE.Matrix4, color: number, rough = 0.68) {
    const gi = g.index ? g : g;
    const P = gi.attributes.position, N = gi.attributes.normal;
    const base = this.verts, cl = lin(color);
    _n.getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(m); _w.fromBufferAttribute(N, i).applyMatrix3(_n).normalize();
      this.pos.push(_v.x, _v.y, _v.z); this.nrm.push(_w.x, _w.y, _w.z);
      this.col.push(cl.r, cl.g, cl.b); this.uv.push(this.white[0], this.white[1]); this.lod.push(rough, 0); this.bone.push(bone);
    }
    if (gi.index) for (let i = 0; i < gi.index.count; i++) this.idx.push(base + gi.index.getX(i));
    else for (let i = 0; i < P.count; i++) this.idx.push(base + i);
    g.dispose();
  }

  /**
   * a sheet of points, columns across and rows along (P[column][row]), its normals smooth over the sheet and split along
   * the `creases` (columns). With `wall`, a span one column wide is a step (from one lock of hair down to the next): painted
   * in the wall's colour and lit as the surface it cuts (its points' `n`): seen edge-on, a step with its own normal takes
   * the venues' rim light and draws a bright dashed line. `hide` leaves a quad out, `flip` turns the faces over
   */
  sheet(bone: number, P: SheetPoint[][], o: { creases?: number[]; wall?: { c: THREE.Color; rough: number }; hide?: (i: number, j: number) => boolean; flip?: boolean; bone2?: number } = {}) {
    const nc = P.length, nr = P[0].length, last = nc - 1;
    const cuts = [...new Set(o.creases ?? [])].filter((c) => c > 0 && c < last).sort((a, b) => a - b).concat(last);
    let a = 0;
    for (const b of cuts) {
      const w = b - a + 1, wall = w === 2 ? o.wall ?? null : null;
      const N = new Float64Array(w * nr * 3), at = new Int32Array(w * nr).fill(-1), quads: number[] = [];
      for (let i = 0; i < w - 1; i++) for (let j = 0; j < nr - 1; j++) {
        // (a face's normal from its diagonals, weighted by the root of its area: a narrow rim still turns its edge)
        const p0 = P[a + i][j].p, p1 = P[a + i][j + 1].p, p2 = P[a + i + 1][j + 1].p, p3 = P[a + i + 1][j].p;
        _v.set(p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]).cross(_w.set(p3[0] - p1[0], p3[1] - p1[1], p3[2] - p1[2]));
        const l = _v.length(); if (l < 1e-10) continue;
        _v.multiplyScalar((o.flip ? -1 : 1) / Math.sqrt(l));
        const k = i * nr + j, q = [k, k + 1, k + nr + 1, k + nr];
        for (const v of q) { N[v * 3] += _v.x; N[v * 3 + 1] += _v.y; N[v * 3 + 2] += _v.z; }
        if (!o.hide?.(a + i, j)) quads.push(...q);
      }
      const put = (k: number) => {
        if (at[k] >= 0) return at[k];
        const v = P[a + Math.floor(k / nr)][k % nr], c = wall ? wall.c : v.c;
        if (wall && v.n) _v.set(v.n[0], v.n[1], v.n[2]); else _v.set(N[k * 3], N[k * 3 + 1], N[k * 3 + 2]).normalize();
        this.pos.push(v.p[0], v.p[1], v.p[2]); this.nrm.push(_v.x, _v.y, _v.z); this.col.push(c.r, c.g, c.b);
        this.uv.push(this.white[0], this.white[1]); this.lod.push(wall ? wall.rough : v.rough, v.m ?? 0); this.bone.push(bone);
        if (o.bone2 !== undefined && v.w) this.mix.push([this.verts - 1, o.bone2, v.w]);
        return (at[k] = this.verts - 1);
      };
      for (let k = 0; k < quads.length; k += 4) {
        const [q0, q1, q2, q3] = [put(quads[k]), put(quads[k + 1]), put(quads[k + 2]), put(quads[k + 3])];
        // (where two corners meet, a fan's middle, the quad is one triangle)
        const same = (u: number, v: number) => this.pos[u * 3] === this.pos[v * 3] && this.pos[u * 3 + 1] === this.pos[v * 3 + 1] && this.pos[u * 3 + 2] === this.pos[v * 3 + 2];
        const t1 = !same(q0, q1) && !same(q1, q2), t2 = !same(q2, q3) && !same(q0, q3);
        if (o.flip) { if (t1) this.idx.push(q0, q2, q1); if (t2) this.idx.push(q0, q3, q2); } else { if (t1) this.idx.push(q0, q1, q2); if (t2) this.idx.push(q0, q2, q3); }
      }
      a = b;
    }
  }

  /** a flat facet: a convex polygon with its own corners, facing away from `inside` (cut stones, polished links) */
  facet(bone: number, pts: V3[], inside: V3, c: THREE.Color, rough: number, m = 0) {
    const [p0, p1] = pts, p2 = pts[pts.length - 1];
    _v.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]).cross(_w.set(p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2])).normalize();
    const turned = _v.x * (p0[0] - inside[0]) + _v.y * (p0[1] - inside[1]) + _v.z * (p0[2] - inside[2]) < 0; if (turned) _v.negate();
    const base = this.verts;
    for (const p of pts) { this.pos.push(p[0], p[1], p[2]); this.nrm.push(_v.x, _v.y, _v.z); this.col.push(c.r, c.g, c.b); this.uv.push(this.white[0], this.white[1]); this.lod.push(rough, m); this.bone.push(bone); }
    for (let k = 1; k < pts.length - 1; k++) if (turned) this.idx.push(base, base + k + 1, base + k); else this.idx.push(base, base + k, base + k + 1);
  }

  /**
   * a flat panel laid on a figure's front (or back: `back`): a polygon (x, y; anticlockwise as you face it) standing `t` off
   * the plane z0, its rim cut back by `r` all round. `tone` colours the face by place, `edge` the cut rim: a lapel, a pocket
   * flap, a collar's point in a few flat facets, each with an edge that takes the light
   */
  plate(bone: number, pts: [number, number][], z0: number, t: number, r: number, tone: (x: number, y: number) => THREE.Color, edge: THREE.Color, rough: number, back = false) {
    const n = pts.length, sg = back ? -1 : 1, P = (p: [number, number], z: number): V3 => [p[0], p[1], z0 + sg * z];
    // (the rim cut back: each corner moved in along both its sides by r)
    const inner = pts.map((p, i): [number, number] => {
      const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(u[0], u[1]), lv = Math.hypot(v[0], v[1]);
      const nu = [-u[1] / lu, u[0] / lu], nv = [-v[1] / lv, v[0] / lv], k = r / Math.max(0.35, 1 + nu[0] * nv[0] + nu[1] * nv[1]);
      return [p[0] + (nu[0] + nv[0]) * k, p[1] + (nu[1] + nv[1]) * k];
    });
    const dim = edge.clone().multiplyScalar(0.35);
    const quad = (q: V3[], nx: number, ny: number, nz: number, c: THREE.Color[]) => {
      const l = Math.hypot(nx, ny, nz), b = this.verts;
      q.forEach((v, i) => { this.pos.push(v[0], v[1], v[2]); this.nrm.push(nx / l, ny / l, (sg * nz) / l); this.col.push(c[i].r, c[i].g, c[i].b); this.uv.push(this.white[0], this.white[1]); this.lod.push(rough, 0); this.bone.push(bone); });
      for (let k = 1; k < q.length - 1; k++) if (back) this.idx.push(b, b + k + 1, b + k); else this.idx.push(b, b + k, b + k + 1);
    };
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = pts[i], b = pts[j], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l;
      // (the cut rim: lighter where it looks up, as polished cloth or card under a lamp)
      const up = edge.clone().multiplyScalar(0.45 + 0.55 * Math.max(0, Math.min(1, 0.5 + ny * 0.5)));
      quad([P(a, 0), P(b, 0), P(b, t - r), P(a, t - r)], nx, ny, 0, [dim, dim, up, up]);
      if (r > 0) quad([P(a, t - r), P(b, t - r), P(inner[j], t), P(inner[i], t)], nx, ny, 1, [up, up, up, up]);
    }
    const f = r > 0 ? inner : pts, tri = THREE.ShapeUtils.triangulateShape(f.map((p) => new THREE.Vector2(p[0], p[1])), []), b = this.verts;
    for (const p of f) { const c = tone(p[0], p[1]); this.pos.push(p[0], p[1], z0 + sg * t); this.nrm.push(0, 0, sg); this.col.push(c.r, c.g, c.b); this.uv.push(this.white[0], this.white[1]); this.lod.push(rough, 0); this.bone.push(bone); }
    for (const [i, j, k] of tri) {
      const ccw = (f[j][0] - f[i][0]) * (f[k][1] - f[i][1]) - (f[j][1] - f[i][1]) * (f[k][0] - f[i][0]) > 0;
      if (ccw === back) this.idx.push(b + i, b + k, b + j); else this.idx.push(b + i, b + j, b + k);
    }
  }

  /** a round button on the front (its middle on the surface): `n` sides, a bright cut rim round a slightly sunk face */
  button(bone: number, c: V3, r: number, h: number, n: number, color: number, rough = 0.22) {
    const at = (k: number, z: number, i: number): V3 => { const q = ((i + 0.5) / n) * Math.PI * 2; return [c[0] + Math.cos(q) * r * k, c[1] + Math.sin(q) * r * k, c[2] + z]; };
    const cl = lin(color), inside: V3 = [c[0], c[1], c[2] - r * 4];
    for (let i = 0; i < n; i++) {
      const q = ((i + 1) / n) * Math.PI * 2, up = 0.5 + 0.5 * Math.sin(q);
      this.facet(bone, [at(1, 0, i), at(1, 0, i + 1), at(1, h * 0.6, i + 1), at(1, h * 0.6, i)], [c[0], c[1], c[2]], cl.clone().multiplyScalar(0.3 + 0.4 * up), rough);
      this.facet(bone, [at(1, h * 0.6, i), at(1, h * 0.6, i + 1), at(0.74, h, i + 1), at(0.74, h, i)], inside, cl.clone().multiplyScalar(0.6 + 0.75 * up), rough);
    }
    // (close up its middle is dished, light at the bottom where the rim is light at the top: turned metal, not a white dot)
    const dish = n >= 10;
    if (dish) for (let i = 0; i < n; i++) this.facet(bone, [at(0.74, h, i), at(0.74, h, i + 1), at(0.5, h * 0.66, i + 1), at(0.5, h * 0.66, i)], inside, cl.clone().multiplyScalar(0.28 + 0.5 * (0.5 - 0.5 * Math.sin(((i + 1) / n) * Math.PI * 2))), rough);
    this.facet(bone, Array.from({ length: n }, (_, i) => at(dish ? 0.5 : 0.74, dish ? h * 0.66 : h, i)), inside, cl.clone().multiplyScalar(dish ? 0.55 : 0.82), rough);
  }

  /** the mesh's geometry: skinned rigidly (one bone a vertex), but for `mix` */
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), n = this.verts;
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aLod', new THREE.Float32BufferAttribute(this.lod, 2));
    if (this.cloth.length) g.setAttribute('aCloth', new THREE.Float32BufferAttribute(Float32Array.from({ length: n * 2 }, (_, i) => this.cloth[i] ?? 0), 2));
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let v = 0; v < n; v++) { si[v * 4] = this.bone[v]; sw[v * 4] = 1; }
    for (const [v, b, w] of this.mix) { si[v * 4 + 1] = b; sw[v * 4] = 1 - w; sw[v * 4 + 1] = w; }
    for (const [v, L] of this.joints) { let t = 0; for (const e of L) t += e[1]; for (let k = 0; k < 4; k++) { si[v * 4 + k] = L[k]?.[0] ?? 0; sw[v * 4 + k] = L[k] ? L[k][1] / t : 0; } }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    return g;
  }
}
