// The realistic hand (hands-live.ts) closed round a steering wheel's rim: any rim, given as its line and its section, so the shared
// rim, the Rovente's own and the OC Vespera's thin wooden one are each really held. The palm lies on the rim at a slant, each
// finger bends joint by joint until its pad meets the leather, and the thumb is solved to lie along the front face toward twelve
// (hands-sdf.ts buildAnatomy's method, for any build and any rim).
//
//   rimTable(at)                       the rim near the grip in its frame G: mm, x along it toward twelve, y out from the hub, z
//                                      toward the driver, the origin on its middle line at the grip
//   gripped(hand, rim, how, eye)       { bones (H), H, o, ax }: the closed hand in its own frame and where that frame sits in G
//   gripQ                              the thumb's solved place per person and rim, pinned (a search takes a second or two)
import { Bones, Digit, Other, V3, buildAnatomy, thumbQ, thumbScore, thumbTerms, add, cross, dot, len, lerp3, madd, mul, norm, perp, rot, sub } from './hands-sdf';
import type { LiveHand } from './hands-live';
const DEG = Math.PI / 180;

export interface RimSection { p: V3; t: V3; n: V3; a: number; b: number; roll: number }
export interface RimG {
  at(s: number): { c: V3; t: V3; n: V3; a: number; b: number; cr: number; sr: number };
  sdf(x: number, y: number, z: number): number;
  /** a point on the section at x along the rim, phi round it from straight out toward the driver, lifted off the leather */
  point(x: number, phi: number, lift: number): { p: V3; n: V3 };
  angle(p: V3): number;
  /** G (mm) to the wheel's frame (mm), points and directions */
  toW(p: V3): V3; dirToW(d: V3): V3; fromW(p: V3): V3;
}
const N = 160, SPAN = 160;   // mm either way
/** `at`: the rim s millimetres along it from the grip's middle, in the wheel's frame (mm) */
export function rimTable(at: (s: number) => RimSection): RimG {
  const r0 = at(0), O = r0.p, ex = norm(r0.t), ey = norm(r0.n), ez: V3 = [0, 0, 1], T = new Float64Array((N + 1) * 9);
  const g = (v: V3): V3 => [dot(v, ex), dot(v, ey), dot(v, ez)];
  for (let i = 0; i <= N; i++) { const r = at(-SPAN + (2 * SPAN * i) / N), c = g(sub(r.p, O)), t = g(r.t), n = g(r.n); T.set([c[0], c[1], t[0], t[1], n[0], n[1], r.a, r.b, r.roll], i * 9); }
  const S = (s: number, k: number) => { const u = Math.max(0, Math.min(N - 1e-6, ((s + SPAN) / (2 * SPAN)) * N)), i = u | 0, f = u - i; return T[i * 9 + k] * (1 - f) + T[i * 9 + 9 + k] * f; };
  const near = (x: number, y: number) => { let s = x; for (let k = 0; k < 3; k++) s = Math.max(-SPAN, Math.min(SPAN, s + (x - S(s, 0)) * S(s, 2) + (y - S(s, 1)) * S(s, 3))); return s; };
  const local = (x: number, y: number, z: number) => { const s = near(x, y), r = (x - S(s, 0)) * S(s, 4) + (y - S(s, 1)) * S(s, 5), w = S(s, 8), cr = Math.cos(w), sr = Math.sin(w); return [r * cr - z * sr, z * cr + r * sr, S(s, 6), S(s, 7)]; };
  const where = (x: number) => { let s = x; for (let k = 0; k < 4; k++) s += (x - S(s, 0)) / Math.max(0.3, S(s, 2)); return s; };
  const at2 = (s: number) => { const w = S(s, 8); return { c: [S(s, 0), S(s, 1), 0] as V3, t: norm([S(s, 2), S(s, 3), 0]), n: norm([S(s, 4), S(s, 5), 0]), a: S(s, 6), b: S(s, 7), cr: Math.cos(w), sr: Math.sin(w) }; };
  return {
    at: (x) => at2(where(x)),
    sdf(x, y, z) { const [u, v, a, b] = local(x, y, z), k0 = Math.sqrt((u * u) / (a * a) + (v * v) / (b * b)), k1 = Math.sqrt((u * u) / (a ** 4) + (v * v) / (b ** 4)); return k1 < 1e-9 ? -Math.min(a, b) : (k0 * (k0 - 1)) / k1; },
    point(x, phi, lift) {
      const R = at2(where(x)), u = R.a * Math.cos(phi), v = R.b * Math.sin(phi), nu = Math.cos(phi) / R.a, nv = Math.sin(phi) / R.b, l = Math.hypot(nu, nv);
      const w = (a: number, b: number): V3 => { const r = a * R.cr + b * R.sr; return [R.n[0] * r, R.n[1] * r, b * R.cr - a * R.sr]; }, n = w(nu / l, nv / l);
      return { p: madd(add(R.c, w(u, v)), n, lift), n };
    },
    angle(p) { const [u, v, a, b] = local(p[0], p[1], p[2]); return (Math.atan2(v / b, u / a) * 180) / Math.PI; },
    toW: (p) => add(O, add(add(mul(ex, p[0]), mul(ey, p[1])), mul(ez, p[2]))), dirToW: (d) => add(add(mul(ex, d[0]), mul(ey, d[1])), mul(ez, d[2])), fromW: (p) => g(sub(p, O)),
  };
}

export interface GripSpec {
  /** where on the section the palm meets the rim (deg from straight out toward the driver), how the rim crosses the palm (deg), the palm's roll (deg) */
  alpha: number; slant: number; roll: number;
  /** the knuckles' line above the palm's skin and how far round from that contact the middle knuckle stands (mm) */
  lift: number; reach: number;
  /** how far each knuckle turns on round the rim (deg), how much of the knuckles' line follows the rim, how far the fingers draw together (deg) */
  cup: [number, number, number, number]; line: number; conv: [number, number, number, number];
  squeeze: number;
  /** the thumb: where its tip rests (section angle, deg), how far past the index knuckle along the rim (mm) */
  thumb: { phi: [number, number]; dx: number; /** how its last bone runs: 90 along the rim, less across it toward the hub (deg); how far its end joint bends (deg) */ psi: number; bend: number; /** how far its root may lie from where anatomy has it: up the arm, toward the thumb, out of the back, and how much shorter its first bone reaches (mm, each from and to) */ box?: number[][]; /** how far its knuckle keeps from the first finger's own bone in the palm, so the web between them is open (mm) */ web?: number; /** how high its knuckle stands off the leather (mm) */ high?: number };
  /** the first finger not closed round the rim but laid along it toward twelve, as a light hand's is: how much its joints turn with the rim, how far it opens toward the thumb (deg) */
  index?: { turn: number; open: number };
  /** the second finger likewise */
  middle?: { turn: number; open: number };
  /** how much the thumb's root staying where anatomy has it counts, and how far (deg) its two hinges may disagree */
  root: number; twist: number;
  /** the hand moved along the rim (mm, toward twelve) */
  along?: number;
}
export const GRIP_SPEC: GripSpec = { alpha: 28, slant: 50, roll: -10, lift: 13, reach: 20, cup: [4, 2, 6, 12], line: 0.55, conv: [2, 0, -3, -5], squeeze: 5, thumb: { phi: [94, 106], dx: 26, psi: 76, bend: 22, web: 20, high: 14 }, root: 0.15, twist: 40 };

/** how each holds a wheel: his hand closed round it; hers lighter and further round toward her, the first two fingers laid along the rim toward twelve, so her rings face her. Both thumbs lie over its near face, pad down, pointing along it, in and up a little */
export const HOLD: Record<'luna' | 'chad', GripSpec> = { luna: { ...GRIP_SPEC, alpha: 50, reach: 4, slant: 60, index: { turn: 0, open: 15 }, middle: { turn: 0, open: 8 }, thumb: { phi: [97, 110], dx: 30, psi: 80, bend: 20, web: 25, high: 18 } }, chad: GRIP_SPEC };
/** ... and what is different on a rim: her hand a little further out where the rim is slim, so her thumb has room to lie along it; all her fingers round the OC Halo's open grip, which ends before a finger laid along it would */
const ON_RIM: Partial<Record<string, Partial<GripSpec>>> = {
  'luna scarlatta': { alpha: 42, reach: 6, thumb: { ...HOLD.luna.thumb, high: 20 } }, 'luna thin': { alpha: 44, reach: 8, thumb: { ...HOLD.luna.thumb, high: 22 } },
  'luna halo': { alpha: 36, reach: 14, slant: 54, index: undefined, middle: undefined, thumb: { ...HOLD.luna.thumb, high: 18 } },
};
export const holdOf = (id: 'luna' | 'chad', rim: string): GripSpec => ({ ...HOLD[id], ...ON_RIM[`${id} ${rim}`] });

export interface Grip { bones: Bones; /** the hand's frame in G: its origin (the wrist) and axes x (thumb side), y (back), z (arm) */ o: V3; ax: [V3, V3, V3]; score: number; q: number[]; terms: Record<string, number> }

function closeOn(rim: RimG, J: V3, d: V3, axis: V3, L: number, D: (t: number) => number, lo: number, hi: number, s1 = 1) {
  for (let a = lo; a <= hi; a += 0.75) { const e = rot(d, axis, a * DEG); for (let i = 1; i <= 10; i++) { const t = 0.1 + ((s1 - 0.1) * i) / 10, p = madd(J, e, L * t); if (rim.sdf(p[0], p[1], p[2]) <= D(Math.min(1, t))) return a; } }
  return hi;
}

/** the hand closed round the rim. `eye` is the driver's, in G: the thumb's nail turns to it. `pin`: the thumb's place, from an earlier search */
export function gripped(hand: LiveHand, rim: RimG, how: GripSpec, eye: V3, pin?: number[]): Grip {
  const d = hand.d, fem = hand.fem, x0 = how.along ?? 0, contact = rim.point(x0, how.alpha * DEG, 0), X = rim.at(x0).t;
  let Nn = contact.n, P = norm(cross(X, Nn)); if (P[2] < 0) P = mul(P, -1);
  P = rot(P, Nn, how.slant * DEG); if (dot(P, X) > 0) P = rot(P, Nn, -2 * how.slant * DEG);
  let R = perp(X, P); Nn = norm(cross(P, R)); if (dot(Nn, contact.n) < 0) Nn = mul(Nn, -1);
  R = rot(R, P, how.roll * DEG); Nn = rot(Nn, P, how.roll * DEG);
  const O = madd(madd(contact.p, Nn, how.lift * fem), P, -how.reach * fem), K = norm(lerp3(R, perp(X, Nn), how.line));
  const base: V3[] = [], mcp: V3[] = [], Nk: V3[] = [], digits: Digit[] = [], D0 = hand.rest.digits;
  for (let i = 0; i < 4; i++) {
    const M0 = madd(madd(madd(O, K, d.spread[i] - d.spread[1]), P, d.prox[i]), Nn, d.arch[i]), B0 = madd(M0, rot(P, Nn, -d.fan[i] * DEG), d.mc[i]);
    const rc = rim.at(M0[0]), cu = -how.cup[i] * DEG, M = madd(B0, norm(sub(add(rc.c, rot(sub(M0, rc.c), rc.t, cu)), B0)), d.mc[i]), back = norm(sub(B0, M)), Ni = perp(rot(Nn, rc.t, cu), back);
    base.push(B0); mcp.push(M); Nk.push(Ni);
    const laid = i === 0 ? how.index : i === 1 ? how.middle : undefined, dm = rot(mul(back, -1), Ni, (laid ? -laid.open : how.conv[i]) * DEG), natural = norm(cross(dm, mul(Ni, -1))), tr = dot(natural, rc.t) < 0 ? mul(rc.t, -1) : rc.t, axis = norm(lerp3(natural, tr, laid ? laid.turn : 0.85));
    let dir = perp(dm, axis), n = norm(cross(axis, dir)); if (dot(n, Ni) < 0) n = mul(n, -1);
    const J: V3[] = [M], dirs: V3[] = [], dorsal: V3[] = [], flex: number[] = [], lim = [[0, 92], [4, 108], [10, 74]];
    for (let k = 0; k < 3; k++) {
      const sq = how.squeeze * [1.2, 1, 0.8][k], pad = d.palm[i][k], a = closeOn(rim, J[k], dir, axis, d.len[i][k], (t) => pad * (0.8 + 0.2 * Math.sin(Math.PI * t)) - sq, lim[k][0], k === 2 ? Math.min(lim[2][1], flex[1] * 0.8 + 14) : lim[k][1], k === 2 ? 0.8 : 1);
      dir = rot(dir, axis, a * DEG); n = rot(n, axis, a * DEG); flex.push(a); dirs.push(dir); dorsal.push(n); J.push(madd(J[k], dir, d.len[i][k]));
    }
    digits.push({ ...D0[i], joints: J, dirs, dorsal, flexAxis: axis, flex });
  }

  // ---- the thumb: its base where the anatomy has it, its pad on the front face, its nail to the driver; for each place of the tip
  // the last joint sits a phalanx back and the knuckle on the circle both bones reach; the most natural of them is taken
  const tl = d.thumb.len, tp = d.thumb.palm, hw = d.thumb.halfW, sq = how.squeeze, cmc0 = madd(madd(madd(base[0], R, 7 * fem), Nn, -15 * fem), P, 12 * fem), xi = mcp[0][0];
  const segD = (p: V3, a: V3, b: V3) => { const ab = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / dot(ab, ab))); return len(sub(p, madd(a, ab, t))); };
  const segS = (a: V3, b: V3, c: V3, e: V3) => { let m = 1e9; for (let i = 0; i <= 5; i++) m = Math.min(m, segD(lerp3(a, b, i / 5), c, e), segD(lerp3(c, e, i / 5), a, b)); return m; };
  const ang = (a: V3, b: V3) => Math.acos(Math.max(-1, Math.min(1, dot(a, b)))) / DEG, sd = (p: V3) => rim.sdf(p[0], p[1], p[2]);
  const rimN = (p: V3): V3 => { const c = sd(p), e = 0.05; return norm([rim.sdf(p[0] + e, p[1], p[2]) - c, rim.sdf(p[0], p[1] + e, p[2]) - c, rim.sdf(p[0], p[1], p[2] + e) - c]); };
  type Sol = { j: V3[]; d: V3[]; u: V3[]; s: number; q: number[]; f: number[]; t: Record<string, number> };
  let best: Sol | null = null; const ix = digits[0];
  const tryAt = (q: number[]) => {
    const [dx, pt, psi, incl, c0, c1, c2, c3] = q, L0 = tl[0] - c3 * fem, ti = rim.point(xi + dx * fem, pt * DEG, tp[2] - sq * 0.6), st = norm(sub(rim.point(xi + dx * fem, (pt + 1) * DEG, 0).p, rim.point(xi + dx * fem, (pt - 1) * DEG, 0).p)), ax = perp(X, ti.n);
    const head = norm(add(mul(st, Math.cos(psi * DEG)), mul(ax, Math.sin(psi * DEG))));
    let ip = madd(ti.p, norm(madd(mul(head, Math.cos(incl * DEG)), ti.n, -Math.sin(incl * DEG))), -tl[2]);
    for (let k = 0; k < 6; k++) { const want = tp[1] - sq * 0.3, c = sd(ip); if (c >= want - 0.2) break; ip = madd(ti.p, norm(sub(madd(ip, rimN(ip), want - c), ti.p)), tl[2]); }
    if (ip[0] > ti.p[0] + 2) return;
    const d2 = norm(sub(ti.p, ip)), C = madd(madd(madd(cmc0, P, c0), R, c1), Nn, c2), to = sub(ip, C), D = len(to); if (D > L0 + tl[1] - 1 || D < Math.abs(L0 - tl[1]) + 1) return;
    const u = mul(to, 1 / D), a = (L0 * L0 - tl[1] * tl[1] + D * D) / (2 * D), h = Math.sqrt(Math.max(0, L0 * L0 - a * a)), cen = madd(C, u, a), e1 = perp(norm(sub(eye, cen)), u), e2 = cross(u, e1);
    for (let th = 0; th < 360; th += 10) {
      const m = madd(madd(cen, e1, h * Math.cos(th * DEG)), e2, h * Math.sin(th * DEG)), hM = sd(m); if (m[0] > ip[0] - 2 || hM < tp[0] - sq) continue;
      const d0 = norm(sub(m, C)), d1 = norm(sub(ip, m)), fM = ang(d0, d1), fI = ang(d1, d2); if (fI > 62 || fM > 66) continue;
      const u2 = perp(ti.n, d2), kI = fI > 4 ? norm(cross(d1, d2)) : norm(cross(d1, mul(u2, -1))), kM = fM > 4 ? norm(cross(d0, d1)) : kI, tw = ang(kM, kI); if (fI > 6 && fM > 6 && tw > 60) continue;
      const u1 = perp(lerp3(u2, rimN(m), 0.3), d1), u0 = perp(lerp3(u1, Nn, 0.5), d0); if (dot(sub(d1, d2), u2) < -0.05) continue;
      const clash = Math.max(0, hw[1] + ix.halfW[0] - 2.5 - Math.min(segS(m, ip, ix.joints[0], ix.joints[1]), segS(m, ip, ix.joints[1], ix.joints[2]), segS(ip, ti.p, ix.joints[1], ix.joints[2]), segS(ip, ti.p, ix.joints[0], ix.joints[1]), segS(ip, ti.p, base[0], mcp[0]), segS(m, ip, base[0], mcp[0]) + 1));
      let sink = 0; for (const t of [0.4, 0.7]) sink += Math.max(0, tp[2] - sq - 1 - sd(lerp3(ip, ti.p, t))); for (const t of [0, 0.35, 0.7, 1]) sink += Math.max(0, tp[1] - sq * 0.5 - sd(lerp3(m, ip, t))); for (const t of [0.6, 1]) sink += Math.max(0, tp[0] - sq * 0.5 - sd(lerp3(C, m, t)));
      const nail = dot(u2, norm(sub(eye, ti.p))), web = segD(m, base[0], mcp[0]);
      const s = how.root * Math.hypot(c0, c1, c2) + 0.04 * c3 + 0.05 * Math.abs(fM - 35) + 0.4 * Math.max(0, fM - 50) + 0.5 * Math.abs(fI - how.thumb.bend) + 1.2 * Math.max(0, how.thumb.bend - 7 - fI) + 0.4 * Math.abs(psi - how.thumb.psi) + Math.max(0, tw - how.twist) * (fI > 6 && fM > 6 ? 0.6 : 0) + 4 * Math.max(0, -dot(u0, Nn) - 0.2) + 8 * Math.max(0, 0.45 - nail) + 3 * sink + 2 * clash + 2 * Math.max(0, (how.thumb.web ?? 24) * fem - web) + 0.5 * Math.abs(dx - how.thumb.dx) + 0.9 * Math.max(0, Math.abs(hM - (how.thumb.high ?? 16) * fem) - 2);
      if (!best || s < best.s) best = { j: [C, m, ip, ti.p], d: [d0, d1, d2], u: [u0, u1, u2], s, q, f: [0, fM, fI], t: { fM, fI, tw, sink, clash, nail, web, hM } };
    }
  };
  if (pin) tryAt(pin);
  if (!best) {
    const starts = new Map<string, Sol>(), G = how.thumb, box = how.thumb.box ?? [[-6, 6], [-3, 6], [-7, 5], [0, 6]], th = (b: number[]) => [b[0], (b[0] + b[1]) / 2, b[1]], cl = (v: number, i: number) => Math.max(box[i][0], Math.min(box[i][1], v));
    for (const c0 of th(box[0])) for (const c1 of th(box[1])) for (const c2 of th(box[2])) for (const c3 of th(box[3])) for (let dx = G.dx - 9; dx <= G.dx + 9; dx += 6) for (let pt = G.phi[0]; pt <= G.phi[1]; pt += 10) for (let psi = 40; psi <= 115; psi += 15) for (const incl of [0, 12, 24]) { best = null; tryAt([dx, pt, psi, incl, c0, c1, c2, c3]); const b = best as Sol | null; if (b) { const k = `${dx},${pt},${psi},${c0},${c1},${c2}`, o = starts.get(k); if (!o || b.s < o.s) starts.set(k, b); } }
    // (then down the hill from each of the best dozen places that are not neighbours: each number tried a step either way, the step halved)
    const from: Sol[] = []; for (const c of [...starts.values()].sort((a, b) => a.s - b.s)) { if (from.length > 11) break; if (from.every((o) => Math.abs(o.q[0] - c.q[0]) > 6 || Math.abs(o.q[1] - c.q[1]) > 9 || Math.abs(o.q[2] - c.q[2]) > 14 || Math.abs(o.q[4] - c.q[4]) + Math.abs(o.q[5] - c.q[5]) + Math.abs(o.q[6] - c.q[6]) > 11)) from.push(c); }
    let top: Sol | null = null; for (const f of from) {
      best = f; for (let hh = 4; hh > 0.3; hh /= 2) for (let k = 0; k < 6; k++) { const s0 = (best as Sol).s; for (let i = 0; i < 8; i++) for (const g of [-hh, hh]) { const q = (best as Sol).q.slice(); q[i] += g; if (i > 3) q[i] = cl(q[i], i - 4); if (i === 1) q[1] = Math.max(G.phi[0], Math.min(G.phi[1], q[1])); if (i === 3) q[3] = Math.max(0, q[3]); tryAt(q); } if ((best as Sol).s >= s0 - 1e-3) break; }
      if (!top || (best as Sol).s < top.s) top = best as Sol;
    }
    best = top;
  }
  if (!best) throw new Error('hands: no thumb place on this rim');
  const bt = best as Sol;
  digits.push({ ...D0[4], joints: bt.j, dirs: bt.d, dorsal: bt.u, flexAxis: norm(cross(bt.d[1], bt.u[1])), flex: bt.f });

  // ---- into the hand's own frame
  const mid = lerp3(base[1], base[2], 0.5), o = madd(madd(mid, P, d.carpus), Nn, -7.5 * fem), h = (p: V3): V3 => { const q = sub(p, o); return [dot(q, R), dot(q, Nn), dot(q, P)]; }, hd = (v: V3): V3 => [dot(v, R), dot(v, Nn), dot(v, P)];
  const bones: Bones = { d, fem, base: base.map(h), mcp: mcp.map(h), Nk: Nk.map(hd), digits: digits.map((g) => ({ ...g, joints: g.joints.map(h), dirs: g.dirs.map(hd), dorsal: g.dorsal.map(hd), flexAxis: hd(g.flexAxis) })), O: h(O), P: [0, 0, 1], R: [1, 0, 0], N: [0, 1, 0], baseMid: h(mid), wrist: [0, 0, 0], fd: [0, 0, 1], fu: [0, 1, 0], fl: [1, 0, 0] };
  return { bones, o, ax: [R, Nn, P], score: bt.s, q: bt.q, terms: bt.t };
}
/** the first versions' own grip (hands-sdf.ts buildAnatomy), word for word, for this hand's build and on this rim */
export function first(hand: LiveHand, rim: RimG, eye: V3, how: Pick<Other, 'pose' | 'q' | 'thumb' | 'laid' | 'fist'> = {}): Grip {
  const s = rim.at(0), A = buildAnatomy('m', { d: hand.d, fem: hand.fem, rim, eye, ab: [s.a, s.b], ...how }), B = A.bones, o = B.wrist, ax: [V3, V3, V3] = [B.R, B.N, B.P];
  const hd = (v: V3): V3 => [dot(v, ax[0]), dot(v, ax[1]), dot(v, ax[2])], h = (p: V3) => hd(sub(p, o));
  const bones: Bones = { ...B, base: B.base.map(h), mcp: B.mcp.map(h), Nk: B.Nk.map(hd), digits: B.digits.map((g) => ({ ...g, joints: g.joints.map(h), dirs: g.dirs.map(hd), dorsal: g.dorsal.map(hd), flexAxis: hd(g.flexAxis) })), O: h(B.O), P: [0, 0, 1], R: [1, 0, 0], N: [0, 1, 0], baseMid: h(B.baseMid), wrist: [0, 0, 0], fd: [0, 0, 1], fu: [0, 1, 0], fl: [1, 0, 0] };
  return { bones, o, ax, score: thumbScore, q: thumbQ, terms: thumbTerms };
}
/** how each of them holds each rim: the first versions' own hold; hers with the first two fingers opened a little along the rim, so her rings
 *  are seen. `q` is the thumb's place there, found once (null: search for it) */
// (owner, 2026-12-27, "Thumbs still need fixing on everyone's hands": the thumb's root lay 2 cm under the wrist and its first bone was drawn 15 mm
// short, so it stood off the wrist as a knob with a stub on it. Now its root is where a hand has it, beside the wrist, the bone whole, and the
// thumb lies long on the rim's face past the index knuckle, the way a relaxed driver's does. 2026-12-28: his on the OC Halo less long. That grip ends 98 mm from its
// middle and his thumb's tip lay at 105, the whole nail joint in the air like a peg; now it ends at 89, its pad on the metal cap; hers ended at 80, just under it: now 85)
const LAID = [{ turn: 0, open: 13 }, { turn: 0.2, open: 5 }], ROOT: NonNullable<Other['thumb']> = { cmcBox: [[-14, -6], [-4, 6], [-2, 8], [0, 3]], tipPhi: [80, 120], mcpHigh: 28, mcpFlex: [4, 40, 20], twistMax: 60 }, HER = { ...ROOT, tipDx: 44 }, HIS = { ...ROOT, tipDx: 48 };
// (owner, 2026-12-28, a picture: "Hands should look like this": the hand closes on the rim like a fist. The palm lies on the side of the rim that faces the driver, so the
// broad back of the hand does too; the knuckles stand near its top and the fingers go over and round behind; the thumb hooks round the rim's inner side beside it. It
// replaces the thumb laid along the near face toward twelve. The shared rim so far; the others still have the older hold)
const FIST_POSE = { alpha: 65 * DEG, ulnar: 61 * DEG, mcpDist: -9, roll: -16 * DEG, broad: 0.06, cup: [4, 0, 3, 5] };
const HOOK = { lean: [-9, 8, 0.25], tipPhi: [138, 176], tipDx: 21, web: 24, webW: 1, w: [0.4, 8], mcpFlex: [0, 55, 25], mcpHigh: 44, ipFlex: [2, 70, 30], ipPhi: [60, 175], nail: 0.5, mxGap: 30, twistMax: 100, roll: 40, sep: 0, cmcBox: [[-16, 4], [-9, 6], [-6, 8], [0, 8]], grid: { dx: [-10, 10, 5], pt: 8, psi: [-10, 80, 15], incl: [0, 60, 15] } };
const FIST = { pose: FIST_POSE, thumb: HOOK, fist: 0.75 };
const FIST_MEN = { ...FIST, pose: { ...FIST_POSE, broad: 0.15 } };   // (a man's row of knuckles stands broader)
export const HELD: Record<'luna' | 'chad', Record<string, Pick<Other, 'pose' | 'q' | 'thumb' | 'laid' | 'fist'>>> = {
  luna: { shared: { ...FIST, q: [21.75, 138, 33.5, 42, -0.5, 6, 6.5, 1.5] }, scarlatta: { q: [44, 81.5, 64.5, 22, -6, -4, 2.5, 1.5], laid: LAID, thumb: HER }, thin: { q: [44, 81.5, 74.5, 32, -6, -4, -2, 3], laid: LAID, thumb: HER }, halo: { q: [49.8, 108.3, 51.8, 18, -7.3, -1.4, 6.9, 0.7], thumb: { ...HER, tipDx: 49.8 } } },
  chad: { shared: { ...FIST_MEN, q: [21, 138, 39.5, 40.5, -0.5, 0, 5.5, 0] }, scarlatta: { q: [48, 100, 50, 5, -14, -3, 4.5, 0], thumb: HIS }, thin: { q: [48, 83, 67, 13, -6, 6, 1, 0], thumb: HIS }, halo: { q: [38.3, 96, 54, 18.5, -6, -2.5, 5.5, 0], thumb: { ...HIS, tipDx: 36 } } },
};
/** the arm's way out of the wrist (H), set once the elbow's place is known */
export function withArm(b: Bones, fd: V3): Bones { const f = norm(fd), fu = perp([0, 1, 0], f); return { ...b, fd: f, fu, fl: norm(cross(fu, f)) }; }
/** the rim's distance in the hand's frame */
export const rimInHand = (g: Grip, rim: RimG) => { const [x, y, z] = g.ax, o = g.o; return (a: number, b: number, c: number) => rim.sdf(o[0] + x[0] * a + y[0] * b + z[0] * c, o[1] + x[1] * a + y[1] * b + z[1] * c, o[2] + x[2] * a + y[2] * b + z[2] * c); };
export const handToG = (g: Grip, p: V3): V3 => add(g.o, add(add(mul(g.ax[0], p[0]), mul(g.ax[1], p[1])), mul(g.ax[2], p[2])));
export const dirHandToG = (g: Grip, p: V3): V3 => add(add(mul(g.ax[0], p[0]), mul(g.ax[1], p[1])), mul(g.ax[2], p[2]));
