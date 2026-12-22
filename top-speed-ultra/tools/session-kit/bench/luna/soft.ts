// A software renderer for the figures (scratch, not shipped): no browser, so no machine slot; approximate light, true shapes.
import * as THREE from 'three';
import { deflateSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';
import { buildPerson } from '@game/onfoot/people';
import { castPerson } from '@game/onfoot/cast';
import { LOOKS } from '@game/onfoot/blocky/spec';

type View = { yaw: number; pitch?: number; dist?: number; fov?: number; dy?: number; dx?: number; light?: string; label?: string; shot?: string; pose?: string; t?: number; row?: number };
type Job = { w: number; h: number; cols: number; views: View[]; lod?: 0 | 1 | 2; who?: string; over?: Record<string, unknown>; out: string; ss?: number; pose?: string; t?: number; flat?: boolean };
const merge = (a: Record<string, unknown>, b: Record<string, unknown>) => { for (const k of Object.keys(b)) { const v = b[k]; if (v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object') merge(a[k] as never, v as never); else a[k] = v; } };
const lin = (c: number) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
const LIN = Float32Array.from({ length: 256 }, (_, i) => lin(i));
const B0D = '/tmp/claude-0/s/578810119474/scratchpad/luna/bench/';
const atlas = readFileSync(B0D + 'atlas.raw'), AW = 2048, AH = atlas.length / 3 / AW, PG = readFileSync(B0D + 'page.raw'), TL = readFileSync(B0D + 'tile.raw');
import { TONES } from '@game/onfoot/blocky/luna-body';
const TH = new THREE.Color(TONES.lace), SKR = new THREE.Color(TONES.skin).r, LNR = new THREE.Color(TONES.lining).r, sst = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bil = (T: Buffer, W: number, H: number, u: number, v: number, rep: boolean, f: (n: number) => number): number[] => { const x = u * W - 0.5, y = v * H - 0.5, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, w = (n: number, N: number) => (rep ? ((n % N) + N) % N : Math.max(0, Math.min(N - 1, n))); const out = [0, 0, 0, 0]; for (const [p, q, k] of [[i, j, (1 - a) * (1 - b)], [i + 1, j, a * (1 - b)], [i, j + 1, (1 - a) * b], [i + 1, j + 1, a * b]]) { const o = (w(q, H) * W + w(p, W)) * 4; for (let c = 0; c < 4; c++) out[c] += k * f(T[o + c]); } return out; };
/** luna.ts's shader: the colour, the height, the roughness's share */
function luna(U: number, V: number, c: number[]): [number, number, number, number, number] {
  const k = Math.floor(U / 64 + 0.5); if (k < 0.5) { const p = bil(PG, 1024, 512, U, V, false, (n) => LIN[n]); return [c[0] * p[0], c[1] * p[1], c[2] * p[2], 0, 1]; }
  if (k === 4) return [c[0], c[1], c[2], 0, 1]; const t = bil(TL, 256, 256, U, V, true, (n) => n / 255);
  if (k === 2) { const m = 0.6 + 0.8 * t[2]; return [c[0] * m, c[1] * m, c[2] * m, 0.0005 * t[2], 1.18 - 0.36 * t[2]]; }
  const bord = k === 3, lm = bord ? sst(0.02, 0.4, t[3]) : t[0], lh = bord ? Math.max(0, t[3] * 1.6 - 0.6) : t[1], ls = Math.min(1.1, c[0] / (k < 1.5 ? SKR : LNR)), un = 1 - 0.34 * sst(0, 0.5, lm), w = sst(0.3, 0.75, lm), th = ls * (0.7 + 0.36 * lh);
  return [c[0] * un * (1 - w) + TH.r * th * w, c[1] * un * (1 - w) + TH.g * th * w, c[2] * un * (1 - w) + TH.b * th * w, lm * (0.0006 + 0.0011 * lh), 1];
}
let IS_LUNA = false; const SP = 0.3;

function png(file: string, w: number, h: number, rgb: Uint8Array) {
  const crcT = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b: Buffer) => { let c = 0xffffffff; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t: string, d: Buffer) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const b = Buffer.concat([Buffer.from(t), d]), c = Buffer.alloc(4); c.writeUInt32BE(crc(b)); return Buffer.concat([l, b, c]); };
  const raw = Buffer.alloc(h * (w * 3 + 1)); for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; raw.set(rgb.subarray(y * w * 3, (y + 1) * w * 3), y * (w * 3 + 1) + 1); }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw, { level: 4 })), chunk('IEND', Buffer.alloc(0))]));
}
interface Geo { pos: Float32Array; nrm: Float32Array; col: Float32Array; uv: Float32Array; lod: Float32Array; idx: ArrayLike<number>; n: number }
/** the person's mesh, skinned on the CPU as it stands */
function skin(group: THREE.Object3D): Geo {
  group.updateMatrixWorld(true);
  let m: THREE.SkinnedMesh | null = null; group.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh && o.parent!.visible) m = o as THREE.SkinnedMesh; });
  const M = m! as THREE.SkinnedMesh, g = M.geometry, P = g.attributes.position, N = g.attributes.normal, S = g.attributes.skinIndex, K = g.attributes.skinWeight, n = P.count, sk = M.skeleton;
  const mats = sk.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, sk.boneInverses[i]).elements);
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3);
  for (let v = 0; v < n; v++) {
    const x = P.getX(v), y = P.getY(v), z = P.getZ(v), a = N.getX(v), b = N.getY(v), c = N.getZ(v);
    for (let k = 0; k < 4; k++) {
      const w = K.getComponent(v, k); if (!w) continue; const e = mats[S.getComponent(v, k)];
      pos[v * 3] += w * (e[0] * x + e[4] * y + e[8] * z + e[12]); pos[v * 3 + 1] += w * (e[1] * x + e[5] * y + e[9] * z + e[13]); pos[v * 3 + 2] += w * (e[2] * x + e[6] * y + e[10] * z + e[14]);
      nrm[v * 3] += w * (e[0] * a + e[4] * b + e[8] * c); nrm[v * 3 + 1] += w * (e[1] * a + e[5] * b + e[9] * c); nrm[v * 3 + 2] += w * (e[2] * a + e[6] * b + e[10] * c);
    }
  }
  return { pos, nrm, col: g.attributes.color.array as Float32Array, uv: g.attributes.uv.array as Float32Array, lod: g.attributes.aLod.array as Float32Array, idx: g.index!.array, n };
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** visible triangles of a view: the nearest's index and its barycentrics a pixel */
function raster(G: Geo, vp: THREE.Matrix4, W: number, H: number, cull: number) {
  const zb = new Float32Array(W * H).fill(1e9), tri = new Int32Array(W * H).fill(-1), B0 = new Float32Array(W * H), B1 = new Float32Array(W * H), e = vp.elements, n = G.n;
  const sx = new Float32Array(n), sy = new Float32Array(n), sz = new Float32Array(n), sw = new Float32Array(n);
  for (let v = 0; v < n; v++) { const x = G.pos[v * 3], y = G.pos[v * 3 + 1], z = G.pos[v * 3 + 2], w = e[3] * x + e[7] * y + e[11] * z + e[15]; sw[v] = 1 / w; sx[v] = ((e[0] * x + e[4] * y + e[8] * z + e[12]) / w * 0.5 + 0.5) * W; sy[v] = (0.5 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / w * 0.5) * H; sz[v] = (e[2] * x + e[6] * y + e[10] * z + e[14]) / w; if (w <= 0) sw[v] = -1; }
  for (let t = 0; t < G.idx.length; t += 3) {
    const a = G.idx[t], b = G.idx[t + 1], c = G.idx[t + 2]; if (sw[a] < 0 || sw[b] < 0 || sw[c] < 0) continue;
    const ar = (sx[b] - sx[a]) * (sy[c] - sy[a]) - (sy[b] - sy[a]) * (sx[c] - sx[a]); if (ar * cull >= 0) continue;
    const x0 = Math.max(0, Math.floor(Math.min(sx[a], sx[b], sx[c]))), x1 = Math.min(W - 1, Math.ceil(Math.max(sx[a], sx[b], sx[c]))), y0 = Math.max(0, Math.floor(Math.min(sy[a], sy[b], sy[c]))), y1 = Math.min(H - 1, Math.ceil(Math.max(sy[a], sy[b], sy[c])));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5, u = ((sx[b] - px) * (sy[c] - py) - (sy[b] - py) * (sx[c] - px)) / ar, v = ((sx[c] - px) * (sy[a] - py) - (sy[c] - py) * (sx[a] - px)) / ar, w = 1 - u - v;
      if (u < 0 || v < 0 || w < 0) continue;
      const z = u * sz[a] + v * sz[b] + w * sz[c], k = y * W + x; if (z >= zb[k]) continue;
      zb[k] = z; tri[k] = t; const pu = u * sw[a], pv = v * sw[b], pw = w * sw[c], s = pu + pv + pw; B0[k] = pu / s; B1[k] = pv / s;
    }
  }
  return { tri, B0, B1, zb };
}
interface L { dir: THREE.Vector3; c: [number, number, number] }
/** the room round it: soft boxes overhead and at the sides, by direction and roughness */
function room(kind: string) {
  const k = kind === 'bar' ? 0.09 : kind === 'sun' ? 0.75 : 1;
  const lamps: [THREE.Vector3, number, [number, number, number]][] = kind === 'bar' ? [[V(-0.7, 0.6, 0.4).normalize(), 0.28, [1.5, 0.35, 0.9]], [V(0.8, 0.55, -0.3).normalize(), 0.25, [0.3, 0.9, 1.9]], [V(0.1, 1, 0.2).normalize(), 0.3, [1.6, 1.05, 0.6]]] : [[V(0, 1, 0), 0.62, [2.6, 2.6, 2.6]], [V(-0.9, 0.35, 0.5).normalize(), 0.24, [3, 3, 3.1]], [V(0.8, 0.3, 0.7).normalize(), 0.2, [2.4, 2.4, 2.4]], [V(0.2, 0.3, -1).normalize(), 0.3, [2, 2, 2]]];
  return (x: number, y: number, z: number, rough: number): [number, number, number] => {
    const base = k * (0.38 + 0.34 * y); let r = base, g = base, b = base * (kind === 'sun' ? 1.15 : 1);
    for (const [d, size, c] of lamps) { const dot = x * d.x + y * d.y + z * d.z, w = 0.06 + rough * 0.9, a = Math.max(0, Math.min(1, (dot - (1 - size - w)) / w)), q = a * a * (3 - 2 * a) * (size / (size + rough * 0.7)); r += c[0] * q; g += c[1] * q; b += c[2] * q; }
    return [r, g, b];
  };
}
function view(G: Geo, v: View, job: Job, head: THREE.Vector3, hand: THREE.Vector3, height: number, out: Uint8Array, OW: number, ox: number, oy: number) {
  const ss = job.ss ?? 2, W = job.w * ss, H = job.h * ss, r = (-v.yaw * Math.PI) / 180, pt = ((v.pitch ?? 0) * Math.PI) / 180, d = v.dist ?? 2.4;
  const cam = new THREE.PerspectiveCamera(v.fov ?? 16, job.w / job.h, 0.05, 100), ty = (v as {abs?:number}).abs ?? head.y + (v.dy ?? 0.02);
  if (v.shot === 'portrait') { cam.fov = 24; cam.position.set(head.x + Math.sin(0.42) * 2.15, head.y + 0.04, head.z + Math.cos(0.42) * 2.15); cam.lookAt(head.x, head.y - 0.13, head.z); }
  else if (v.shot === 'at') { cam.fov = d < 2 ? 72 : 60; cam.position.set(Math.sin(r) * d, d < 2 ? 1.75 : 1.6, Math.cos(r) * d); cam.lookAt(0, d < 2 ? height * 0.79 : height * 0.5, 0); }
  else if (v.shot === 'hand') { cam.position.set(hand.x + Math.sin(r) * d * Math.cos(pt), hand.y + d * Math.sin(pt), hand.z + Math.cos(r) * d * Math.cos(pt)); cam.lookAt(hand.x, hand.y + (v.dy ?? 0), hand.z); }
  else { cam.position.set(Math.sin(r) * d * Math.cos(pt), ty + d * Math.sin(pt), Math.cos(r) * d * Math.cos(pt)); cam.lookAt((v.dx ?? 0) * Math.cos(r), ty, -(v.dx ?? 0) * Math.sin(r)); }
  cam.updateProjectionMatrix(); cam.updateMatrixWorld(); const vp = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), R = raster(G, vp, W, H, 1);
  const c = Math.cos(r), s = Math.sin(r), kind = v.light ?? 'view', T = (x: number, y: number, z: number) => V(x * c + z * s, y, -x * s + z * c).normalize();
  const lights: L[] = kind === 'bar' ? [{ dir: V(0.8, 6, 1.5).normalize(), c: [0.55, 0.36, 0.16] }, { dir: V(-1.6, 0.9, 0.9).normalize(), c: [1.6, 0.25, 0.65] }, { dir: V(1.7, 0.8, -0.8).normalize(), c: [0.1, 0.75, 1.9] }] : kind === 'sun' ? [{ dir: T(3, 6, 3), c: [4.6, 4.1, 3.1] }] : [{ dir: T(2, 4, 5), c: [2, 1.8, 1.6] }, { dir: T(-4, 2, -3), c: [0.55, 0.6, 0.7] }];
  const amb = kind === 'bar' ? 0.1 : 0.62, env = room(kind);
  // the key light's shadow
  const key = lights[0].dir, SZ = 1024, sc = new THREE.OrthographicCamera(-1.15, 1.15, 1.15, -1.15, 0.1, 12); sc.position.copy(key).multiplyScalar(6).add(V(0, 0.95, 0)); sc.lookAt(0, 0.95, 0); sc.updateMatrixWorld(); sc.updateProjectionMatrix();
  const svp = new THREE.Matrix4().multiplyMatrices(sc.projectionMatrix, sc.matrixWorldInverse), S = raster(G, svp, SZ, SZ, 1), se = svp.elements;
  const lit = (x: number, y: number, z: number) => { const u = ((se[0] * x + se[4] * y + se[8] * z + se[12]) * 0.5 + 0.5) * SZ, q = (0.5 - (se[1] * x + se[5] * y + se[9] * z + se[13]) * 0.5) * SZ, dz = se[2] * x + se[6] * y + se[10] * z + se[14] - 0.0016; let h = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const X = Math.round(u + i * 1.4), Y = Math.round(q + j * 1.4); if (X < 0 || Y < 0 || X >= SZ || Y >= SZ || S.zb[Y * SZ + X] >= dz) h++; } return h / 9; };
  const bg = kind === 'grey' ? [175,175,185] : kind === 'bar' ? [20, 18, 24] : kind === 'sun' ? [159, 196, 234] : v.shot === 'portrait' ? [213, 214, 220] : [159, 161, 166];
  const acc = new Float32Array(job.w * job.h * 3), exp = v.shot === 'portrait' ? 0.7 : 1, C = cam.position;
  const aces = (x: number) => { x *= 0.6 * 1.0; const y = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14); return Math.max(0, Math.min(1, y)); };
  const srgb = (x: number) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055) * 255;
  const HB = new Float32Array(IS_LUNA ? W * H : 0), CB = new Float32Array(IS_LUNA ? W * H * 4 : 0), PB = new Float32Array(IS_LUNA ? W * H * 3 : 0);
  if (IS_LUNA) for (let k = 0; k < W * H; k++) { const t = R.tri[k]; if (t < 0) continue; const a = G.idx[t], b = G.idx[t + 1], q = G.idx[t + 2], u = R.B0[k], w = R.B1[k], z = 1 - u - w, I = (A: ArrayLike<number>, n: number, i: number) => A[a * n + i] * u + A[b * n + i] * w + A[q * n + i] * z, r = luna(I(G.uv, 2, 0), I(G.uv, 2, 1), [I(G.col, 3, 0), I(G.col, 3, 1), I(G.col, 3, 2)]); CB.set([r[0], r[1], r[2], r[4]], k * 4); HB[k] = r[3]; PB.set([I(G.pos, 3, 0), I(G.pos, 3, 1), I(G.pos, 3, 2)], k * 3); }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = y * W + x, t = R.tri[k], o = (Math.floor(y / ss) * job.w + Math.floor(x / ss)) * 3; let cr = bg[0], cg = bg[1], cb = bg[2];
    if (t >= 0) {
      const a = G.idx[t], b = G.idx[t + 1], q = G.idx[t + 2], u = R.B0[k], w = R.B1[k], z = 1 - u - w, I = (A: ArrayLike<number>, n: number, i: number) => A[a * n + i] * u + A[b * n + i] * w + A[q * n + i] * z;
      let nx = I(G.nrm, 3, 0), ny = I(G.nrm, 3, 1), nz = I(G.nrm, 3, 2); const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      const px = I(G.pos, 3, 0), py = I(G.pos, 3, 1), pz = I(G.pos, 3, 2), rough = Math.max(0.05, Math.min(1, I(G.lod, 2, 0) * (IS_LUNA ? CB[k * 4 + 3] : 1))), wrapK = I(G.lod, 2, 1), U = I(G.uv, 2, 0), Vv = I(G.uv, 2, 1);
      const ax = Math.min(AW - 1, Math.max(0, Math.floor(U * AW))), ay = Math.min(AH - 1, Math.max(0, Math.floor((1 - Vv) * AH))), ai = (ay * AW + ax) * 3;
      let dr = I(G.col, 3, 0) * LIN[atlas[ai]], dg = I(G.col, 3, 1) * LIN[atlas[ai + 1]], db = I(G.col, 3, 2) * LIN[atlas[ai + 2]];
      if (IS_LUNA) { dr = CB[k * 4]; dg = CB[k * 4 + 1]; db = CB[k * 4 + 2]; const X = x + 1 < W && R.tri[k + 1] >= 0 ? k + 1 : k, Y = y > 0 && R.tri[k - W] >= 0 ? k - W : k, dd = (n: number) => Math.hypot(PB[n * 3] - px, PB[n * 3 + 1] - py, PB[n * 3 + 2] - pz);
        if (X !== k && Y !== k && dd(X) < 0.02 && dd(Y) < 0.02) { const sx = V(PB[X * 3] - px, PB[X * 3 + 1] - py, PB[X * 3 + 2] - pz), sy = V(PB[Y * 3] - px, PB[Y * 3 + 1] - py, PB[Y * 3 + 2] - pz), N = V(nx, ny, nz), r1 = sy.clone().cross(N), r2 = N.clone().cross(sx), det = sx.dot(r1), g = r1.multiplyScalar(HB[X] - HB[k]).addScaledVector(r2, HB[Y] - HB[k]).multiplyScalar(Math.sign(det)), lg = g.length(), top = 0.9 * Math.abs(det); if (lg > top) g.multiplyScalar(top / lg); N.multiplyScalar(Math.abs(det)).sub(g).normalize(); if (Number.isFinite(N.x)) { nx = N.x; ny = N.y; nz = N.z; } } }
      let vx = C.x - px, vy = C.y - py, vz = C.z - pz; const vl = Math.hypot(vx, vy, vz); vx /= vl; vy /= vl; vz /= vl;
      const nv = Math.max(0.02, nx * vx + ny * vy + nz * vz), A2 = (rough * rough) ** 2; let Lr = 0, Lg = 0, Lb = 0;
      const sh = lit(px + nx * 0.004, py + ny * 0.004, pz + nz * 0.004);
      lights.forEach((l, i) => {
        const nd = nx * l.dir.x + ny * l.dir.y + nz * l.dir.z; if (wrapK > 0) { const wr = Math.max(0, Math.min(1, (nd + 0.5) / 1.5) - Math.max(0, nd)) * 0.7 * wrapK / Math.PI * (i === 0 ? 0.4 + 0.6 * sh : 1); Lr += l.c[0] * wr * dr; Lg += l.c[1] * wr * dg * 0.4; Lb += l.c[2] * wr * db * 0.28; } if (nd <= 0) return; const f = nd * (i === 0 ? sh : 1);
        let hx = vx + l.dir.x, hy = vy + l.dir.y, hz = vz + l.dir.z; const hl = Math.hypot(hx, hy, hz); hx /= hl; hy /= hl; hz /= hl;
        const nh = Math.max(0, nx * hx + ny * hy + nz * hz), D = A2 / (Math.PI * ((nh * nh * (A2 - 1) + 1) ** 2)), kk = (rough + 1) ** 2 / 8, vis = 1 / (4 * (nv * (1 - kk) + kk) * (nd * (1 - kk) + kk)), F = 0.04 + 0.96 * (1 - Math.max(0, hx * vx + hy * vy + hz * vz)) ** 5, sp = Math.min(20, D * vis * F);
        Lr += l.c[0] * f * (dr / Math.PI + sp); Lg += l.c[1] * f * (dg / Math.PI + sp); Lb += l.c[2] * f * (db / Math.PI + sp);
      });
      const e0 = env(nx, ny, nz, 1), rx = 2 * nv * nx - vx, ry = 2 * nv * ny - vy, rz = 2 * nv * nz - vz, e1 = env(rx, ry, rz, rough), F = 0.04 + (Math.max(1 - rough, 0.04) - 0.04) * (1 - nv) ** 5, ao = amb;
      Lr += dr * e0[0] * ao + e1[0] * F * SP; Lg += dg * e0[1] * ao + e1[1] * F * SP; Lb += db * e0[2] * ao + e1[2] * F * SP;
      cr = srgb(aces(Lr * exp)); cg = srgb(aces(Lg * exp)); cb = srgb(aces(Lb * exp));
    }
    acc[o] += cr; acc[o + 1] += cg; acc[o + 2] += cb;
  }
  const q = 1 / (ss * ss);
  for (let y = 0; y < job.h; y++) for (let x = 0; x < job.w; x++) for (let i = 0; i < 3; i++) out[((oy + y) * OW + ox + x) * 3 + i] = acc[(y * job.w + x) * 3 + i] * q;
}
const window0 = { hip(p: { group: THREE.Object3D }) { const j = (n: string) => p.group.getObjectByName(n)!; const set = (n: string, x: number, y: number, z: number) => j(n).quaternion.setFromEuler(new THREE.Euler(x, y, z, 'XYZ')); const H = JSON.parse(process.env.HIP ?? 'null') ?? { armR: [0.35, 0.3, -0.62], foreR: [-0.35, 0.6, 1.95], handR: [0.2, 0.5, -0.5] }; for (const k in H) set(k, ...(H[k] as [number, number, number])); } };
const jobs: Job[] = JSON.parse(readFileSync(process.argv[2], 'utf8'));
for (const job of jobs) {
  const t0 = performance.now(), who = job.who ?? 'luna', LK = LOOKS as unknown as Record<string, Record<string, unknown>>, keep = LK[who]; IS_LUNA = who === 'luna';
  if (job.over) { const c = structuredClone(keep); merge(c, job.over as never); LK[who] = c; }
  const people = new Map<string, { G: Geo; head: THREE.Vector3; hand: THREE.Vector3; h: number }>();
  const rows = Math.ceil(job.views.length / job.cols), OW = job.cols * job.w, OH = rows * job.h, out = new Uint8Array(OW * OH * 3); let tris = 0;
  job.views.forEach((v, i) => {
    const pose = v.pose ?? job.pose ?? 'idle', at = v.t ?? job.t ?? 0, key = pose + at;
    if (!people.has(key)) {
      const p = buildPerson({ ...castPerson(who as never), quality: 'high', lod: job.lod ?? 0 }); p.update(0.016);
      const own = pose.startsWith('x'); if (pose !== 'rest' && !own && !['walkon','runon','seat'].includes(pose)) p.play(pose as never); const j = (n: string) => p.group.getObjectByName(n)!; if (!['walkon','runon','seat'].includes(pose)) for (let k = 0; k < (at ? Math.round(at * 60) : 0); k++) p.update(1 / 60); p.update(0);
      if (pose === 'xturn') j('head').rotateY(0.8); if (pose === 'xturnR') j('head').rotateY(-0.8); if (pose === 'xdown') j('head').rotateX(0.42); if (pose === 'xup') j('head').rotateX(-0.35);
      if (pose === 'xphone') { for (const [a, f, s] of [['armL', 'foreL', 1], ['armR', 'foreR', -1]] as const) { j(a).rotateX(-1.25); j(f).rotateX(-1.1); j(a).rotateZ(-0.25 * s); } j('head').rotateX(0.15); }
      if (pose === 'xarms') for (const [a, s] of [['armL', 1], ['armR', -1]] as const) j(a).rotateZ(2.2 * s);
      if (pose === 'xhip') { const T = (window0 as never as { hip: (p: unknown) => void }).hip; T(p); }
      if (pose === 'walkon' || pose === 'runon') { p.play('walk'); const sp = pose === 'runon' ? 3 : 1.24; for (let k = 0; k < Math.round((at || 1.5) * 60); k++) { p.group.position.z += sp / 60; p.update(1 / 60); } p.group.position.z = 0; p.group.updateMatrixWorld(true); }
      if (pose === 'seat') { for (let k = 0; k < 30; k++) p.update(1 / 60); p.play('sit'); p.group.userData.floor = 0; for (let k = 0; k < Math.round((at || 3) * 60); k++) p.update(1 / 60); }
      p.group.updateMatrixWorld(true);
      const head = V(0, 0, 0), hand = V(0, 0, 0); p.eyes(head); hand.setFromMatrixPosition(p.group.getObjectByName('handL')!.matrixWorld);
      people.set(key, { G: skin(p.group), head, hand, h: p.options.body.height }); tris = p.stats().tris;
    }
    const q = people.get(key)!; view(q.G, v, job, q.head, q.hand, q.h, out, OW, (i % job.cols) * job.w, Math.floor(i / job.cols) * job.h);
  });
  LK[who] = keep;
  png(job.out, OW, OH, out); console.log(job.out.split('/').pop(), OW + 'x' + OH, tris + ' tris', Math.round(performance.now() - t0) + ' ms');
}
