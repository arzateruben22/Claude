// Luna's and Chad's hands at the wheel, made ahead of time so no phone ever has to work them out (blocky/arms.ts reads the result).
// For each of them and each rim: the hand closed round it, cut from its own anatomy (preview/hands-live.ts carved), its nails, the
// skin's shading and folds, the forearm's outline, and where its frame sits in the wheel's. And one lighter hand that moves, with a
// place for every point closed on each rim, relaxed, open and loose. Thinned by meshoptimizer, packed as small numbers.
// (Everybody else a player can be: cut from these two while the game runs, cast-hands.ts, from the bones cast.ts works out.)
import { writeFileSync } from 'node:fs';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { HANDS, REAL_HANDS, RealHandsId, seatOf } from '../../src/onfoot/blocky/real-hands';
import { elbowFor, rimOf } from '../../src/onfoot/blocky/arms';
import { Bones, V3, add, carToW, cross, dot, madd, mul, norm, sub, wToCar, G_FINGER, G_PALM, G_THUMB } from '../../src/preview/hands-sdf';
import { armRings, carved, fieldOf, HandMesh, LiveHand, LOOSE, makeHand, mixed, OPEN, posed, RELAXED, skinned } from '../../src/preview/hands-live';
import { dirHandToG, first, Grip, HELD as HOW, handToG, rimInHand, withArm } from '../../src/preview/hands-wheel';
import { SetNails, setNails } from '../../src/preview/hands-nails';
import { EYE } from '../../src/preview/spec';
import { Fill, fillHollow } from './hollow';
import { unfold } from '../../src/onfoot/blocky/cast-hands';

type Rim = (x: number, y: number, z: number) => number;
const RIMS = ['shared', 'scarlatta', 'thin', 'halo'] as const, SCALE: Record<RealHandsId, number> = { luna: 0.9, chad: 1 };
/** how far up the arm the hand goes (mm), the triangles of a held hand and of the moving one, the nails' rows and columns */
const CUT: Record<RealHandsId, number> = { luna: 46, chad: 66 }, HELD: Record<RealHandsId, number> = { luna: 6000, chad: 6800 }, MOVING = 4400;
/** the hollow beside the thumb's root, eased (hollow.ts): deepest by far on Luna's hand on the Rovente's rim */
const HOLLOW: Record<RealHandsId, Record<string, Fill>> = { luna: { scarlatta: { up: 1, light: 0.92 }, shared: { up: 0.7, light: 0.5 }, thin: { up: 0.85, light: 0.6 }, halo: { up: 0.85, light: 0.6 } }, chad: { scarlatta: { up: 0.45, light: 0.3 }, shared: { up: 0.45, light: 0.3 }, thin: { up: 0.5, light: 0.4 }, halo: { up: 0.5, light: 0.4 } } };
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
/** nails as more points of the hand, each set in a little of the skin round it: `part` 0 skin; the plate from its cuticle (1) to where it leaves the flesh (1.9) and its free edge (3) */
function nails(b: Bones, rim: Rim | undefined, set: Parameters<typeof setNails>[2], steady: boolean, drop = false): SetNails {
  const f = fieldOf(b, rim, 1e4, steady), n = setNails(b.digits, (i, x, y, z) => f.groupDist(i === 4 ? G_THUMB : G_FINGER + i, x, y, z), set, rim ?? null);
  // (round a thin rim a fingertip is pressed into the ball of the thumb: a nail in there does not come out the other side)
  if (rim && drop) for (let k = 0; k < 4; k++) {
    let q = 0; const e = n.from[k + 1]; for (let i = n.from[k]; i < e; i++) { const p: V3 = [n.pos[i * 3], n.pos[i * 3 + 1], n.pos[i * 3 + 2]]; q += +(Math.min(f.groupDist(G_PALM, ...p), f.groupDist(G_THUMB, ...p)) < 0.8); }
    if (q > (e - n.from[k]) * 0.2) { n.idx = n.idx.filter((_, i) => { const v = n.idx[i - (i % 3)]; return v < n.from[k] || v >= e; }); console.log('  a nail in the palm left out:', k); const under = n.under; n.under = (p, digit) => digit !== k && under(p, digit); /* (and the skin under it stays) */ }
  }
  return n;
}
/** the nails' own look: the skin's round them, the light that reaches the plate */
function nailLook(N: SetNails, pos: ArrayLike<number>, lk: (v: number) => number[]) {
  const out: number[] = [], n = pos.length / 3;
  for (let i = 0; i < N.part.length; i++) { let b = 0, bd = 1e9; for (let v = 0; v < n; v++) { const x = pos[v * 3] - N.pos[i * 3], y = pos[v * 3 + 1] - N.pos[i * 3 + 1], z = pos[v * 3 + 2] - N.pos[i * 3 + 2], q = x * x + y * y + z * z; if (q < bd) { bd = q; b = v; } } const l = lk(b); out.push(...(N.part[i] ? [l[0], l[0], l[0]] : [l[0], l[1], l[2]]).map((x) => Math.round(x * 200)), 0, 0, 0); }
  return out;
}
/** two faces back to back on the same three points, left over where thinning closed a gap: the dark one shows as a dot in the skin. Both go */
export function noFins(idx: Uint32Array) {
  const at = new Map<string, number[]>(); for (let t = 0; t < idx.length; t += 3) { const k = [idx[t], idx[t + 1], idx[t + 2]].sort((x, y) => x - y).join(); at.set(k, [...(at.get(k) ?? []), t]); }
  const out = new Set([...at.values()].filter((l) => l.length > 1).flat()); return idx.filter((_, i) => !out.has(i - (i % 3)));
}
/** thinned, but not evenly: the thumb and the fingers' ends keep their round outlines (`fine`: a triangle's share of the error it may make) */
function thin(idx: Uint32Array, pos: Float32Array, target: number, fine: (v: number) => boolean, gone: (v: number) => boolean) {
  const A: number[] = [], B: number[] = []; for (let t = 0; t < idx.length; t += 3) (fine(idx[t]) || fine(idx[t + 1]) || fine(idx[t + 2]) ? A : B).push(idx[t], idx[t + 1], idx[t + 2]);
  const mmAll = MeshoptSimplifier.getScale(pos, 3), cut = (I: number[], to: number, e: number) => { const q = MeshoptSimplifier.simplify(Uint32Array.from(I), pos, 3, Math.max(0, Math.floor(to)) * 3, e / mmAll, ['LockBorder']); return [q[0], q[1] * mmAll] as const; };
  const [a, ea] = cut(A, 0, 0.06), [b, eb] = cut(B, target - a.length / 3, 2), all = Uint32Array.from([...a, ...b]).filter((_, i, o) => { const t = i - (i % 3); return !(gone(o[t]) && gone(o[t + 1]) && gone(o[t + 2])); });
  const [map, n] = MeshoptEncoder.reorderMesh(all, true, true), from = new Int32Array(n); map.forEach((to, i) => { if (to !== 0xffffffff) from[to] = i; });
  return { idx: noFins(all), from, err: eb,       // (after the points have their order: the cast's data goes by it)
    note: `fine ${a.length / 3} (${ea.toFixed(3)} mm) rest ${b.length / 3} (${eb.toFixed(3)} mm)` };
}
/** where a pose has torn or folded the moving hand's skin over itself (the thumb's web, closed on a rim), it is evened out until no two neighbouring faces look away from each other */
function heal(pos: number[], idx: Uint32Array, n: number) {
  const nb: Set<number>[] = Array.from({ length: n }, () => new Set<number>()), E = new Map<string, number[]>(); let left = 0; const tried = new Map<number, number>();   // (a place that three rounds have not helped is left: two fingers pressed together, not a tear)
  for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = idx[t + e], b = idx[t + (e + 1) % 3]; nb[a].add(b); nb[b].add(a); const k = a < b ? `${a},${b}` : `${b},${a}`; E.set(k, [...(E.get(k) ?? []), t]); }
  const at = (v: number): V3 => [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]], face = (t: number) => norm(cross(sub(at(idx[t + 1]), at(idx[t])), sub(at(idx[t + 2]), at(idx[t]))));
  for (let round = 0; round < 14; round++) {
    let bad = new Set<number>(); for (const [k, f] of E) if (f.length === 2 && dot(face(f[0]), face(f[1])) < -0.1) k.split(',').forEach((v) => { const c = (tried.get(+v) ?? 0) + 1; tried.set(+v, c); if (c < 4) bad.add(+v); }); left = bad.size; if (!left) break;
    for (let r = 0; r < 2; r++) { const g = new Set(bad); for (const v of bad) for (const w of nb[v]) g.add(w); bad = g; }
    for (let p = 0; p < 4; p++) { const q = [...bad].map((v) => { const s: V3 = [0, 0, 0]; for (const w of nb[v]) for (let i = 0; i < 3; i++) s[i] += pos[w * 3 + i] / nb[v].size; return [v, s] as [number, V3]; }); for (const [v, s] of q) for (let i = 0; i < 3; i++) pos[v * 3 + i] += 0.6 * (s[i] - pos[v * 3 + i]); }
  }
  return left;
}
const mm = (p: V3) => p.map((x) => Math.round(x / UNIT));
const wrists = (g: Grip, R: ReturnType<typeof rimOf>) => wToCar(R.toW(g.o)) as V3;

/** a ring's bed: a finger's bone in the hand's frame (0 to 4 the first ones, the thumb's the one past its knuckle, 5 to 8 the four fingers' second, 9 to 12 their last), and the finger's outline round it at `at` (24 places from its back, toward the thumb) */
const BONES = Array.from({ length: 13 }, (_, n) => n), bone = (b: Bones, n: number) => { const i = n < 5 ? n : (n - 5) % 4, g = b.digits[i], k = n > 8 ? 2 : n > 3 ? 1 : 0; return [...g.joints[k], ...g.dirs[k], ...g.dorsal[k], Math.hypot(...sub(g.joints[k + 1], g.joints[k]))]; };
function outline(b: Bones, i: number, at: number, joint = 0) {
  const f = fieldOf(b), g = b.digits[i], q0 = i === 4 ? 1 : joint, L = Math.hypot(...sub(g.joints[q0 + 1], g.joints[q0])), o = madd(g.joints[q0], g.dirs[q0], L * at), side = cross(g.dirs[q0], g.dorsal[q0]), up = g.dorsal[q0], group = i === 4 ? G_THUMB : G_FINGER + i;
  return Array.from({ length: 24 }, (_, j) => { const q = (j / 24) * Math.PI * 2, d = add(mul(up, Math.cos(q)), mul(side, Math.sin(q))); let a = 0, c = 14; for (let k = 0; k < 20; k++) { const m = (a + c) / 2, p = madd(o, d, m); if (f.groupDist(group, p[0], p[1], p[2]) < 0) a = m; else c = m; } return +a.toFixed(2); });
}

export async function bake(file: string) {
  await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
  const out: Record<string, unknown> = {}; let total = 0;
  for (const id of REAL_HANDS) {
    const P = HANDS[id], H: LiveHand = makeHand(P.shape, 2.6), fold = P.shape.fold, held: Record<string, unknown> = {}, grips: { b: Bones; rim: Rim }[] = [];
    for (const kind of RIMS) {
      const R = rimOf(kind), g = first(H, R, R.fromW(carToW([EYE.x, EYE.y, EYE.z])), HOW[id][kind]), W = wrists(g, R), E = elbowFor(W.map((x) => x) as V3, SCALE[id]);
      // the arm's way in the hand's frame: the elbow, brought into it
      const e = R.fromW(carToW(E)), way = norm(sub(e, g.o)), fd: V3 = [dot(way, g.ax[0]), dot(way, g.ax[1]), dot(way, g.ax[2])], b = withArm(g.bones, fd), rim = rimInHand(g, R);
      const c = carved(H, b, rim, 1.5, CUT[id]), m = c.mesh, filled = fillHollow(b, m.pos, m.nrm, c.shade, m.idx, m.n, P.shape.breadth, HOLLOW[id][kind]), N = nails(b, rim, P.shape.nail.set, false, true), at = (v: number): V3 => [m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]], tips = b.digits.map((q) => q.joints[3]), t = thin(m.idx, m.pos, HELD[id], (v) => m.own[v] === 4 || (m.own[v] < 4 && Math.hypot(...sub(at(v), tips[m.own[v]])) < 17), /* (its own nail: the skin of the finger pressed against it lies within that outline too, and went with it until 2026-12-28: a hole beside the nail) */ (v) => N.under(at(v), m.own[v])), n = t.from.length, nn = N.pos.length / 3;
      const pos: number[] = [], nr: number[] = [], lk: number[] = [];
      // (thinning can fold smooth skin over itself: a pinhole)
      const TP = new Float32Array(n * 3), TN = new Float32Array(n * 3); t.from.forEach((v, i) => { for (let k = 0; k < 3; k++) { TP[i * 3 + k] = m.pos[v * 3 + k]; TN[i * 3 + k] = m.nrm[v * 3 + k]; } }); unfold(TP, TN, t.idx, t.idx.length, n);
      for (let i = 0; i < n; i++) { const v = t.from[i]; pos.push(...mm([TP[i * 3], TP[i * 3 + 1], TP[i * 3 + 2]])); nr.push(...oct([TN[i * 3], TN[i * 3 + 1], TN[i * 3 + 2]])); const l = look(m, c.shade, v, fold); lk.push(Math.round(l[0] * 200), Math.round(l[1] * 200), Math.round(l[2] * 200), Math.round(l[3] * 10), Math.round(l[4] * 100), Math.round(l[5] * 5)); }
      for (let v = 0; v < nn; v++) { pos.push(...mm([N.pos[v * 3], N.pos[v * 3 + 1], N.pos[v * 3 + 2]])); nr.push(...oct([N.nrm[v * 3], N.nrm[v * 3 + 1], N.nrm[v * 3 + 2]])); }
      lk.push(...nailLook(N, m.pos, (v) => look(m, c.shade, v, fold)));
      run(t.idx); run(N.idx); run(pos, 3); run(nr, 2); run(lk, 6); run(N.part.map((x) => Math.round(x * 50))); run(N.across.map((x) => Math.round(x * 50)));
      const data = take(), f = fieldOf(b); total += data.length;
      const zs = Array.from({ length: 12 }, (_, i) => CUT[id] - 6 + i * 22), rings = armRings(f, b, zs, 20).map((r) => r.map((q) => q.p.map((x) => +x.toFixed(1))));
      const axis = (d: V3) => { const q = R.dirToW(dirHandToG(g, d)); return q.map((x) => +x.toFixed(5)); };
      held[kind] = { n, t: t.idx.length / 3, nn, nt: N.idx.length / 3, o: R.toW(g.o).map((x) => +x.toFixed(3)), ax: [axis([1, 0, 0]), axis([0, 1, 0]), axis([0, 0, 1])], fd: fd.map((x) => +x.toFixed(5)), kn: g.bones.mcp.map((p) => p.map((x) => +x.toFixed(2))), bone: BONES.map((i) => bone(b, i).map((x) => +x.toFixed(4))), arm: rings, data };
      grips.push({ b: g.bones, rim });
      console.log(id, kind, 'q', g.q.join(','), 'score', g.score.toFixed(2), 'bend', (Math.acos(fd[2]) * 180 / Math.PI).toFixed(0) + ' deg', m.n, '->', n, 'verts', t.idx.length / 3, 'tris,', nn, 'nail verts,', (data.length / 1024).toFixed(0), 'KB,', t.note, 'hollow', filled.toFixed(2), 'mm');
    }
    for (const a of RIMS) for (const b of RIMS) if (a !== b && held[a] && held[b] && typeof held[a] !== 'string' && JSON.stringify(held[a]) === JSON.stringify(held[b])) held[RIMS.indexOf(a) > RIMS.indexOf(b) ? a : b] = RIMS.indexOf(a) > RIMS.indexOf(b) ? b : a;   // (the same grip on two rims is kept once, by the other's name)
    // ---- the hand that moves
    const keys: { name: string; b: Bones; rim?: Rim }[] = [...RIMS.map((k, i) => ({ name: k as string, ...grips[i] })), ...Object.entries({ relaxed: RELAXED, open: OPEN, loose: LOOSE }).map(([name, s]) => ({ name, b: posed(H, s) })), ...Object.entries({ relaxed: RELAXED, open: OPEN }).map(([name, s]) => ({ name: name + '-half', b: mixed(grips[0].b, posed(H, s), 0.5) }))];   // (half way there, or a finger that opens would pass through its own joints)
    const S = keys.map((k) => { const s = skinned(H, k.b, k.rim), f = HOLLOW[id][k.name]; if (f) fillHollow(k.b, s.pos, null, s.shade!, H.mesh.idx, H.mesh.n, P.shape.breadth, f); return s; }), N0 = nails(H.rest, undefined, P.shape.nail.set, true), M = H.mesh, at = (v: number): V3 => [M.pos[v * 3], M.pos[v * 3 + 1], M.pos[v * 3 + 2]], t = thin(M.idx, M.pos, MOVING, (v) => M.own[v] === 4, (v) => N0.under(at(v), M.own[v])), NK = keys.map((k) => nails(k.b, k.rim, P.shape.nail.set, true)), n = t.from.length, nn = NK[0].pos.length / 3;
    run(t.idx); run(NK[0].idx); run(NK[0].part.map((x) => Math.round(x * 50))); run(NK[0].across.map((x) => Math.round(x * 50)));
    keys.forEach((key, i) => {
      const raw: number[] = []; for (const v of t.from) raw.push(S[i].pos[v * 3], S[i].pos[v * 3 + 1], S[i].pos[v * 3 + 2]); const torn = heal(raw, t.idx, n); if (torn) console.log(id, keys[i].name, 'still folding at', torn);
      const pos: number[] = mm(raw as unknown as V3), lk: number[] = []; for (const v of t.from) { const l = look(H.mesh, S[i].shade!, v, fold); lk.push(Math.round(l[0] * 200), Math.round(l[1] * 200), Math.round(l[2] * 200), Math.round(l[3] * 10), Math.round(l[4] * 100), Math.round(l[5] * 5)); }
      for (let v = 0; v < nn; v++) pos.push(...mm([NK[i].pos[v * 3], NK[i].pos[v * 3 + 1], NK[i].pos[v * 3 + 2]]));
      if (key.name === 'shared' || key.name === 'relaxed') lk.push(...nailLook(NK[i], S[i].pos, (v) => look(H.mesh, S[i].shade!, v, fold)));
      run(pos, 3); if (key.name === 'shared' || key.name === 'relaxed') run(lk, 6);
    });
    const data = take(); total += data.length;
    const outs: Record<string, number[]> = {}; for (const r of P.rings) outs[seatOf(r)] ??= outline(H.rest, r.finger, r.at, r.joint);
    out[id] = { unit: UNIT, held, move: { n, t: t.idx.length / 3, nn, nt: NK[0].idx.length / 3, keys: keys.map((k) => k.name), bone: keys.map((k) => BONES.map((i) => bone(k.b, i).map((x) => +x.toFixed(4)))), data }, round: outs };
    console.log(id, 'moving', n, 'verts', t.idx.length / 3, 'tris', (data.length / 1024).toFixed(0), 'KB');
  }
  writeFileSync(file, `// made by tools/wheel-hands/bake.ts: do not edit. Luna's and Chad's hands on each rim, and moving (real-hands.ts has what they are)\nimport type { WheelHands } from './wheel-hands';\nexport const WHEEL_HANDS = ${JSON.stringify(out)} as unknown as Record<'luna' | 'chad', WheelHands>;\n`);
  console.log('total', (total / 1024).toFixed(0), 'KB of base64');
}
