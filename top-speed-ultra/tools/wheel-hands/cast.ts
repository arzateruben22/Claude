// Everybody else's hands at the wheel (owner, 2026-12-23): each person's own hand (real-hands.ts) closed round each rim by the same method
// as Luna's and Chad's (bake.ts), but only its bones written down; cast-hands.ts lays the finished skin over them on the phone. Also
// written: which digit each point of the two finished hands belongs to, and the fingers' outlines under the plain rings. Then checked
// against the anatomy each person would have had carved for them.
import { writeFileSync } from 'node:fs';
import { ALL_HANDS, CAST_HANDS, HANDS, REAL_HANDS, type CastHandsId, type HandsId } from '../../src/onfoot/blocky/real-hands';
import { elbowFor } from '../../src/onfoot/blocky/arms';
import { rimOf } from '../../src/onfoot/blocky/rims';
import { castBones, castHeldHand, castMovingHand, packBones, rimSeen, type CastGrip } from '../../src/onfoot/blocky/cast-hands';
import { heldHand, heldOf, movingHand, type RimKind } from '../../src/onfoot/blocky/wheel-hands';
import { Bones, V3, add, carToW, cross, dot, madd, mul, norm, rot, sub, wToCar, G_FINGER, G_PALM, G_THUMB } from '../../src/preview/hands-sdf';
import { bonesOf, dimsOf, fieldOf, RELAXED, type LiveHand } from '../../src/preview/hands-live';
import { dirHandToG, first, Grip, HELD as HOW } from '../../src/preview/hands-wheel';
import { EYE } from '../../src/preview/spec';

export const PEOPLE = ALL_HANDS;
const RIMS: RimKind[] = ['shared', 'scarlatta', 'thin', 'halo'], r5 = (x: number) => +x.toFixed(5);
const handOf = (id: HandsId) => { const s = HANDS[id].shape, d = dimsOf(s), fem = (s.breadth + s.depth) / 2; return { shape: s, d, fem, rest: bonesOf(d, fem, RELAXED) } as unknown as LiveHand; };
const womans = (id: HandsId) => id === 'luna' || HANDS[id].from === 'luna';

function gripOf(id: HandsId, kind: RimKind, q0?: number[] | null): Grip {
  const R = rimOf(kind), eye = R.fromW(carToW([EYE.x, EYE.y, EYE.z])), H = handOf(id), how = HOW[HANDS[id].from ?? (id as 'luna' | 'chad')][kind];
  return first(H, R, eye, q0 !== undefined ? { ...how, q: q0 } : how);
}
/** thumbs whose place no search found well, each chosen by eye from the seat (2026-12-28; the numbers are `first`'s q). Leila's on the shared rim: Luna's own place has no answer for her longer bones, so the whole rim was searched,
 *  and what scored best lay 35 degrees further round it, her nail turned 29 degrees off the driver onto the thumb's lower side. The men's on the OC Halo: with Chad's their tips lay 5 to 12 mm past the grip's end (hands-wheel.ts HELD);
 *  Danny's, which ended on it, is held where it was. Jessica's and Leila's there ended 3 and 6 mm onto the metal cap, and read as stopping below it: now 7 and 12. Kate's stays where it was when Luna's moved up, Chadaline's went with it */
const PLACED: Partial<Record<string, number[]>> = {
  'kate-morgan halo': [44, 110, 48.5, 22, -6, -2.5, 3, 1.5], 'chadaline halo': [47.1, 102.3, 53.8, 24.2, -8.6, 0.5, 3.3, 1.2],
  'jas-cruz halo': [48.7, 110.6, 57.8, 32.3, -9.2, -2.6, 3.4, 1.2],
  'leila-farahani shared': [46.5, 90, 68, 36, -6, -4, -2, 3], 'leila-farahani halo': [52.5, 115.2, 49.5, 22, -6.9, -3, 5.9, 0],
  'mateo-reyes halo': [32, 96, 59.5, 24.5, -6, -2.5, 6, 3], 'danny-tran halo': [48, 105, 60, 32, -6, -4, -0.5, 3], 'marcus-bell halo': [36.5, 100, 62, 20, 3, -2.5, -2, 3], 'driver-m halo': [40, 92.5, 55, 21.5, -6, -0.5, 7.5, 0],
};
/** fingers that closed badly by themselves, each set by eye from the seat (2026-12-28): how much further the knuckle turns than it closed, the bend of the middle joint and of the last, and how far the finger leans over towards its
 *  neighbour (deg). Danny's first finger on the thin rim: its last joint closed to 0.4 mm from the wood, so its pad was pressed flat there, with a corner below the rim; the bone 1.4 mm and more off it, it is round. Jessica's on the
 *  Rovente's thick grip: short fingers reach furthest round it with the last joint bent more than the middle one, 65 and 76, 55 and 85, where Luna's, whose skin they wear, bend 100 and 30, 94 and 52: a knob beside the paddle and a
 *  thin bone below it. The lean keeps her middle and ring fingertips together: on Luna's hand their skin is one there.
 *  Her first finger there, and Leila's on the shared rim, lay with the bones on the leather and half the flesh in it: beside the hand on top at full lock only a thin spike of the finger was left. Lifted out, the middle joint bent more.
 *  Her smallest on the OC Halo closed onto her own palm, and the skin beside its nail tore open there, a dark spot of 8 pixels: closed 5 degrees further it is whole */
const BENT: Partial<Record<string, Record<number, [number, number, number, number?]>>> = { 'danny-tran thin': { 0: [-4, 106, 49] }, 'jas-cruz halo': { 3: [5, 66, 70] }, 'jas-cruz scarlatta': { 0: [-10, 52, 56, 6], 1: [-11, 82, 30, 8], 2: [-17, 74, 43, -7], 3: [-13, 55, 56] }, 'leila-farahani shared': { 0: [-16, 62, 65] } };
function bent(g: Grip, f: number, [first, middle, last, lean = 0]: [number, number, number, number?]) {
  const D = g.bones.digits[f], rad = Math.PI / 180, over = (v: V3) => rot(v, D.dorsal[0], lean * rad), axis = over(norm(cross(D.dirs[0], D.dirs[1]))), J: V3[] = [D.joints[0]], dirs: V3[] = [], dorsal: V3[] = []; let d = over(D.dirs[0]), n = D.dorsal[0];
  [first, middle, last].forEach((a, k) => { d = rot(d, axis, a * rad); n = rot(n, axis, a * rad); dirs.push(d); dorsal.push(n); J.push(madd(J[k], d, Math.hypot(...sub(D.joints[k + 1], D.joints[k])))); });
  g.bones.digits[f] = { ...D, joints: J, dirs, dorsal, flex: [D.flex[0] + first, middle, last] };
}
/** the thumb's place walked downhill from the approved one, every step away from it counted against it: the finished skin follows a small move and tears in a big one */
function near(id: HandsId, kind: RimKind, g0: Grip, q0: number[]): Grip {
  const cost = (g: Grip) => g.score + 0.35 * Math.hypot(...g.q.map((x, i) => (x - q0[i]) * (i > 0 && i < 4 ? 0.5 : 1))); let best = g0, c = cost(g0);
  for (let h = 4; h > 0.4; h /= 2) for (let k = 0; k < 5; k++) { const c0 = c; for (let i = 0; i < 8; i++) for (const s of [-h, h]) { const q = best.q.slice(); q[i] += s; if (i === 7) q[7] = Math.max(0, q[7]); const g = gripOf(id, kind, q); if (g.q.some((x, j) => Math.abs(x - q[j]) > 1e-6)) continue; const e = cost(g); if (e < c) { c = e; best = g; } } if (c > c0 - 0.05) break; }
  return best;
}
/** on the OC Halo's yoke, where a thumb has room beside the grip as well as on it: one whose approved place does not fit was put wherever it scores best, up to 52
 *  degrees round, and the web of the finished skin tore open there (Leila's, a black hole from the seat). It is looked for again near the approved way it points */
function laidAs(id: HandsId, kind: RimKind, g0: Grip, q0: number[]): Grip {
  if (Math.abs(g0.q[2] - q0[2]) < 15) return g0;
  const R = rimOf(kind), how = HOW[HANDS[id].from!][kind], G = { dx: [-6, 12, 6], pt: 5, psi: [q0[2] - 8.5, q0[2] + 3.5, 6], incl: [0, 40, 8] };
  return first(handOf(id), R, R.fromW(carToW([EYE.x, EYE.y, EYE.z])), { ...how, q: null as unknown as undefined, thumb: { ...how.thumb, tipPhi: [100, 120], grid: G } });
}
function placed(id: HandsId, kind: RimKind, g: Grip): CastGrip {
  const R = rimOf(kind), W = R.toW(g.o), E = elbowFor(wToCar(W), womans(id) ? 0.9 : 1), way = norm(sub(R.fromW(carToW(E)), g.o)), axis = (d: V3) => R.dirToW(dirHandToG(g, d)).map(r5) as V3;
  return { o: W.map((x) => +x.toFixed(3)) as V3, ax: [axis([1, 0, 0]), axis([0, 1, 0]), axis([0, 0, 1])], fd: [dot(way, g.ax[0]), dot(way, g.ax[1]), dot(way, g.ax[2])].map(r5) as V3, b: packBones(g.bones) };
}
/** whose flesh each point is: the digit (4 the thumb, 5 the palm) and how much it is the digit's */
function ownOf(b: Bones, P: ArrayLike<number>, n: number, rim?: (x: number, y: number, z: number) => number) {
  const f = fieldOf(b, rim, 1e4, false); let s = '';
  for (let v = 0; v < n; v++) { const p: V3 = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], dp = f.groupDist(G_PALM, ...p); let g = 5, gd = 1e9; for (let i = 0; i < 5; i++) { const q = f.groupDist(i === 4 ? G_THUMB : G_FINGER + i, ...p); if (q < gd) { gd = q; g = i; } } const t = Math.min(1, Math.max(0, (dp - gd + 5) / 10)), k = Math.round(10 * t * t * (3 - 2 * t)); s += String.fromCharCode(48 + (k ? g * 11 + k : 55)); }
  return s;
}
function outline(b: Bones, i: number, at: number) {
  const f = fieldOf(b), g = b.digits[i], L = Math.hypot(...sub(g.joints[1], g.joints[0])), o = madd(g.joints[0], g.dirs[0], L * at), side = cross(g.dirs[0], g.dorsal[0]);
  return Array.from({ length: 24 }, (_, j) => { const q = (j / 24) * Math.PI * 2, d = add(mul(g.dorsal[0], Math.cos(q)), mul(side, Math.sin(q))); let a = 0, c = 14; for (let k = 0; k < 20; k++) { const m = (a + c) / 2, p = madd(o, d, m); if (f.groupDist(G_FINGER + i, p[0], p[1], p[2]) < 0) a = m; else c = m; } return +a.toFixed(2); });
}

/** the grips of these people on every rim (each person on their own, so cast.mjs has several found at once), and where the thumb lies in each */
export function castGrips(ids: readonly HandsId[]) {
  const grip = {} as Record<HandsId, Record<RimKind, CastGrip>>, q0: Record<string, number[]> = {}, s0: Record<string, number> = {};
  for (const id of [...new Set<HandsId>([...ids.map((i) => (HANDS[i].from ?? i) as HandsId), ...ids])]) { grip[id] = {} as Record<RimKind, CastGrip>; for (const kind of RIMS) {
    // (the thumb lies where the approved one does; one it does not suit moves it as little as it can: near)
    const from = HANDS[id].from, own = PLACED[`${id} ${kind}`]; let g = gripOf(id, kind, own ?? (from ? q0[from + kind] : undefined)); s0[id + kind] = g.score;
    if (own && g.q.some((x, i) => Math.abs(x - own[i]) > 1e-6)) throw new Error(`${id} ${kind}: the thumb can't lie where it is put`);
    if (from && !own && g.score > Math.max(9, s0[from + kind])) g = near(id, kind, g, q0[from + kind]);
    if (from && !own && kind === 'halo') g = laidAs(id, kind, g, q0[from + kind]);
    for (const [f, b] of Object.entries(BENT[`${id} ${kind}`] ?? {})) bent(g, +f, b);
    q0[id + kind] ??= g.q; grip[id][kind] = placed(id, kind, g);
    if (!from) { const H = heldOf(id, kind), d = Math.hypot(...sub(H.o, grip[id][kind].o)), e = Math.hypot(...sub(H.fd, grip[id][kind].fd)); if (d > 0.01 || e > 1e-3) throw new Error(`${id} ${kind}: not the finished hand's own grip (${d}, ${e})`); }
    console.log(id, kind, 'score', g.score.toFixed(1), 'flex', g.bones.digits.map((x) => x.flex.map(Math.round).join('/')).join(' '), Object.entries(g.terms).map(([k, x]) => `${k} ${x.toFixed(1)}`).join(' '));
  } }
  return { grip, q0 };
}

export async function bakeCast(file: string, found: ReturnType<typeof castGrips>) {
  const { grip, q0 } = found, own = {} as Record<string, Record<string, string>>, round: Record<string, Record<string, number[]>> = {};
  const withFd = (b: Bones, fd: V3): Bones => { const f = norm(fd), fu = norm(madd([0, 1, 0], f, -f[1])); return { ...b, fd: f, fu, fl: norm(cross(fu, f)) }; };
  for (const id of REAL_HANDS) { own[id] = {}; for (const kind of RIMS) { const G = heldHand(id, kind); own[id][kind] = ownOf(withFd(gripOf(id, kind, q0[id + kind]).bones, grip[id][kind].fd), G.pos, G.n); } const M = movingHand(id), H = handOf(id); own[id].move = ownOf(H.rest, M.places.relaxed, M.n); }
  for (const id of CAST_HANDS) if (id === 'chadaline' || id.startsWith('driver')) { const b = handOf(id).rest; round[id] = { 0: outline(b, 0, 0.42), 1: outline(b, 1, 0.5) }; }
  const text = `// made by tools/wheel-hands/cast.mjs: do not edit. Where everybody's bones lie on each rim (real-hands.ts has what the hands are, cast-hands.ts lays the skin over them)\nimport type { WheelCast } from './cast-hands';\nexport const WHEEL_CAST = ${JSON.stringify({ grip, own, round })} as unknown as WheelCast;\n`;
  writeFileSync(file, text); console.log('wrote', (text.length / 1024).toFixed(0), 'KB');
}

/** how far each hand's skin is from the anatomy of its own bones (mm), and from the rim */
export async function checkCast(json?: string) {
  const all: Record<string, unknown> = {}, pc = (a: number[], q: number) => a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))] : 0;
  for (const id of [...REAL_HANDS, ...CAST_HANDS]) for (const kind of RIMS) {
    const t0 = performance.now(), G = REAL_HANDS.includes(id as never) ? heldHand(id, kind) : castHeldHand(id as CastHandsId, kind), ms = performance.now() - t0, b = castBones(id, kind, true), rim = rimSeen(id, kind), f = fieldOf(b, rim, 1e4, false), off: number[] = [], on: number[] = []; let sunk = 0;
    for (let v = 0; v < G.skin; v++) { const p: V3 = [G.pos[v * 3], G.pos[v * 3 + 1], G.pos[v * 3 + 2]], r = rim(...p); sunk = Math.max(sunk, -r); if (r < 0.6) on.push(r); if (r > 1) off.push(Math.abs(f.free(p[0], p[1], p[2], null, 0))); }
    const line = { mean: +(off.reduce((t, x) => t + x, 0) / off.length).toFixed(2), p95: +pc(off, 0.95).toFixed(2), most: +pc(off, 1).toFixed(2), onRim: on.length, sunk: +sunk.toFixed(2), ms: +ms.toFixed(0) }; all[`${id} ${kind}`] = line; console.log(id, kind, JSON.stringify(line));
  }
  for (const id of CAST_HANDS) { const t0 = performance.now(), M = castMovingHand(id); void M.places.relaxed; void M.places.shared; console.log(id, 'moving, two places', (performance.now() - t0).toFixed(0), 'ms'); }
  if (json) writeFileSync(json, JSON.stringify(all, null, 1));
}
