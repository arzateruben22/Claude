// Luna's and Chad's hands at the wheel, made ahead of time so no phone ever has to work them out (blocky/arms.ts reads the result).
// For each of them and each rim: the hand closed round it, cut from its own anatomy (preview/hands-live.ts carved), its nails, the
// skin's shading and folds, the forearm's outline, and where its frame sits in the wheel's. And one lighter hand that moves, with a
// place for every point closed on each rim, relaxed, open and loose. Thinned by meshoptimizer, packed as small numbers.
import { writeFileSync } from 'node:fs';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { HANDS, REAL_HANDS, RealHandsId } from '../../src/onfoot/blocky/real-hands';
import { elbowFor, rimOf } from '../../src/onfoot/blocky/arms';
import { Bones, V3, add, carToW, cross, dot, madd, mul, norm, sub, wToCar, G_FINGER } from '../../src/preview/hands-sdf';
import { armRings, carved, fieldOf, HandMesh, LiveHand, LOOSE, makeHand, OPEN, posed, RELAXED, skinned } from '../../src/preview/hands-live';
import { dirHandToG, Grip, GRIP_SPEC, gripped, handToG, rimInHand, withArm } from '../../src/preview/hands-wheel';
import { buildNails } from '../../src/preview/hands-nails';
import { EYE } from '../../src/preview/spec';

type Rim = (x: number, y: number, z: number) => number;
const RIMS = ['shared', 'scarlatta', 'thin'] as const, SCALE: Record<RealHandsId, number> = { luna: 0.9, chad: 1 };
/** how far up the arm the hand goes (mm), the triangles of a held hand and of the moving one, the nails' rows and columns */
const CUT: Record<RealHandsId, number> = { luna: 46, chad: 66 }, HELD: Record<RealHandsId, number> = { luna: 5600, chad: 6400 }, MOVING = 3400, NAIL: [number, number] = [8, 6];
export const UNIT = 0.02;   // mm a step

// ---- the packing: whole numbers as differences, 1 to 3 bytes each
const bytes: number[] = [];
const vi = (n: number) => { let u = n < 0 ? -n * 2 - 1 : n * 2; while (u > 127) { bytes.push((u & 127) | 128); u = Math.floor(u / 128); } bytes.push(u); };
const run = (a: ArrayLike<number>, stride = 1) => { for (let c = 0; c < stride; c++) { let p = 0; for (let i = c; i < a.length; i += stride) { vi(a[i] - p); p = a[i]; } } };
const oct = (n: V3): [number, number] => { const s = Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]) || 1; let x = n[0] / s, y = n[1] / s; if (n[2] < 0) { const t = (1 - Math.abs(y)) * (x < 0 ? -1 : 1); y = (1 - Math.abs(x)) * (y < 0 ? -1 : 1); x = t; } return [Math.round(x * 127), Math.round(y * 127)]; };
const take = () => { const b = Buffer.from(bytes); bytes.length = 0; return b.toString('base64'); };

/** the skin's look at each point: how the tone is multiplied (r, g, b), mm along the finger from the nearest fold, how deep that fold is, mm across the finger */
function look(m: HandMesh, shade: Float32Array, v: number, deep: number) {
  const s = shade[v], r = m.red[v], p = m.palmar[v], f = m.fold[v * 4], d = m.fold[v * 4 + 2] * Math.max(0, 1 - (Math.abs(f) / 9) ** 4) * deep;
  return [s * (1 + 0.03 * r), s * (1 - 0.15 * r + 0.02 * p), s * (1 - 0.17 * r + 0.03 * p), f, d, m.fold[v * 4 + 1]];
}
/** nails as more points of the hand: `part` 0 skin; the plate from its cuticle (1) to its free edge (2), and past that 3 */
function nails(b: Bones, rim: Rim | undefined, free: number) {
  const f = fieldOf(b, rim), n = buildNails({ field: f, digits: b.digits }, free >= 0.5, NAIL, rim ?? null);
  return { ...n, part: Array.from({ length: n.pos.length / 3 }, (_, i) => { const s = n.nail[i * 4], len = n.nail[i * 4 + 2]; return s > len - 0.05 ? 3 : 1 + Math.max(0, Math.min(1, s / len)); }) };
}
function thin(idx: Uint32Array, pos: Float32Array, target: number) {
  const [out, err] = MeshoptSimplifier.simplify(idx, pos, 3, target * 3, 0.05, ['LockBorder']);
  const [map, n] = MeshoptEncoder.reorderMesh(out, true, true), from = new Int32Array(n); map.forEach((to, i) => { if (to !== 0xffffffff) from[to] = i; });
  return { idx: out, from, err };
}
const mm = (p: V3) => p.map((x) => Math.round(x / UNIT));
const wrists = (g: Grip, R: ReturnType<typeof rimOf>) => wToCar(R.toW(g.o)) as V3;

/** a ring's bed: the first bone of a finger in the hand's frame, and the finger's outline round it at `at` (24 places from its back, toward the thumb) */
const bone = (b: Bones, i: number) => { const g = b.digits[i]; return [...g.joints[0], ...g.dirs[0], ...g.dorsal[0], Math.hypot(...sub(g.joints[1], g.joints[0]))]; };
function outline(b: Bones, i: number, at: number) {
  const f = fieldOf(b), g = b.digits[i], L = Math.hypot(...sub(g.joints[1], g.joints[0])), o = madd(g.joints[0], g.dirs[0], L * at), side = cross(g.dirs[0], g.dorsal[0]);
  return Array.from({ length: 24 }, (_, j) => { const q = (j / 24) * Math.PI * 2, d = add(mul(g.dorsal[0], Math.cos(q)), mul(side, Math.sin(q))); let a = 0, c = 14; for (let k = 0; k < 20; k++) { const m = (a + c) / 2, p = madd(o, d, m); if (f.groupDist(G_FINGER + i, p[0], p[1], p[2]) < 0) a = m; else c = m; } return +a.toFixed(2); });
}

export async function bake(file: string) {
  await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
  const out: Record<string, unknown> = {}; let total = 0;
  for (const id of REAL_HANDS) {
    const P = HANDS[id], H: LiveHand = makeHand(P.shape, 2.6), fold = P.shape.fold, held: Record<string, unknown> = {}, grips: { b: Bones; rim: Rim }[] = [];
    for (const kind of RIMS) {
      const R = rimOf(kind), g = gripped(H, R, GRIP_SPEC, R.fromW(carToW([EYE.x, EYE.y, EYE.z]))), W = wrists(g, R), E = elbowFor(W.map((x) => x) as V3, SCALE[id]);
      // the arm's way in the hand's frame: the elbow, brought into it
      const e = R.fromW(carToW(E)), way = norm(sub(e, g.o)), fd: V3 = [dot(way, g.ax[0]), dot(way, g.ax[1]), dot(way, g.ax[2])], b = withArm(g.bones, fd), rim = rimInHand(g, R);
      const c = carved(H, b, rim, 1.5, CUT[id]), m = c.mesh, t = thin(m.idx, m.pos, HELD[id]), N = nails(b, rim, P.shape.nail.free), n = t.from.length, nn = N.pos.length / 3;
      const pos: number[] = [], nr: number[] = [], lk: number[] = [];
      for (const v of t.from) { const p: V3 = [m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]]; pos.push(...mm(p)); nr.push(...oct([m.nrm[v * 3], m.nrm[v * 3 + 1], m.nrm[v * 3 + 2]])); const l = look(m, c.shade, v, fold); lk.push(Math.round(l[0] * 200), Math.round(l[1] * 200), Math.round(l[2] * 200), Math.round(l[3] * 10), Math.round(l[4] * 100), Math.round(l[5] * 5)); }
      for (let v = 0; v < nn; v++) { pos.push(...mm([N.pos[v * 3], N.pos[v * 3 + 1], N.pos[v * 3 + 2]])); nr.push(...oct([N.nrm[v * 3], N.nrm[v * 3 + 1], N.nrm[v * 3 + 2]])); }
      run(t.idx); run(N.idx); run(pos, 3); run(nr, 2); run(lk, 6); run(N.part.map((x) => Math.round(x * 50)));
      const data = take(), f = fieldOf(b); total += data.length;
      const zs = Array.from({ length: 12 }, (_, i) => CUT[id] - 6 + i * 22), rings = armRings(f, b, zs, 20).map((r) => r.map((q) => q.p.map((x) => +x.toFixed(1))));
      const axis = (d: V3) => { const q = R.dirToW(dirHandToG(g, d)); return q.map((x) => +x.toFixed(5)); };
      held[kind] = { n, t: t.idx.length / 3, nn, nt: N.idx.length / 3, o: R.toW(g.o).map((x) => +x.toFixed(3)), ax: [axis([1, 0, 0]), axis([0, 1, 0]), axis([0, 0, 1])], fd: fd.map((x) => +x.toFixed(5)), kn: g.bones.mcp.map((p) => p.map((x) => +x.toFixed(2))), bone: [0, 1, 2, 3].map((i) => bone(b, i).map((x) => +x.toFixed(4))), arm: rings, data };
      grips.push({ b: g.bones, rim });
      console.log(id, kind, 'q', g.q.join(','), 'score', g.score.toFixed(2), 'bend', (Math.acos(fd[2]) * 180 / Math.PI).toFixed(0) + ' deg', m.n, '->', n, 'verts', t.idx.length / 3, 'tris,', nn, 'nail verts,', (data.length / 1024).toFixed(0), 'KB, thinned to', t.err.toFixed(4));
    }
    // ---- the hand that moves
    const keys: { name: string; b: Bones; rim?: Rim }[] = [...RIMS.map((k, i) => ({ name: k as string, ...grips[i] })), ...Object.entries({ relaxed: RELAXED, open: OPEN, loose: LOOSE }).map(([name, s]) => ({ name, b: posed(H, s) }))];
    const S = keys.map((k) => skinned(H, k.b, k.rim)), t = thin(H.mesh.idx, H.mesh.pos, MOVING), NK = keys.map((k) => nails(k.b, k.rim, P.shape.nail.free)), n = t.from.length, nn = NK[0].pos.length / 3;
    run(t.idx); run(NK[0].idx); run(NK[0].part.map((x) => Math.round(x * 50)));
    keys.forEach((_k, i) => {
      const pos: number[] = [], lk: number[] = []; for (const v of t.from) { pos.push(...mm([S[i].pos[v * 3], S[i].pos[v * 3 + 1], S[i].pos[v * 3 + 2]])); const l = look(H.mesh, S[i].shade!, v, fold); lk.push(Math.round(l[0] * 200), Math.round(l[1] * 200), Math.round(l[2] * 200), Math.round(l[3] * 10), Math.round(l[4] * 100), Math.round(l[5] * 5)); }
      for (let v = 0; v < nn; v++) pos.push(...mm([NK[i].pos[v * 3], NK[i].pos[v * 3 + 1], NK[i].pos[v * 3 + 2]]));
      run(pos, 3); if (i === 0 || i === 3) run(lk, 6);
    });
    const data = take(); total += data.length;
    const outs: Record<string, number[]> = {}; for (const r of P.rings) outs[`${r.hand}${r.finger}`] = outline(H.rest, r.finger, r.at);
    out[id] = { unit: UNIT, held, move: { n, t: t.idx.length / 3, nn, nt: NK[0].idx.length / 3, keys: keys.map((k) => k.name), bone: keys.map((k) => [0, 1, 2, 3].map((i) => bone(k.b, i).map((x) => +x.toFixed(4)))), data }, round: outs };
    console.log(id, 'moving', n, 'verts', t.idx.length / 3, 'tris', (data.length / 1024).toFixed(0), 'KB');
  }
  writeFileSync(file, `// made by tools/wheel-hands/bake.ts: do not edit. Luna's and Chad's hands on each rim, and moving (real-hands.ts has what they are)\nimport type { WheelHands } from './wheel-hands';\nexport const WHEEL_HANDS = ${JSON.stringify(out)} as unknown as Record<'luna' | 'chad', WheelHands>;\n`);
  console.log('total', (total / 1024).toFixed(0), 'KB of base64');
}
