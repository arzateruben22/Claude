// Shared by Orange Grove, Pier Club, Santa Ana and High Tide (owner, 2026-12-22: "Yes" to the four designs in
// control/onfoot/outfit-designs-2026-12-22): a neckline's roll, a pearl, round and leaf shapes.
import * as T from 'three';
import { B } from '../../onfoot/people/body';
import type { V3 } from '../../onfoot/blocky/geo';
import { FAB } from './cloth';
import { Kit, type P2, type Side } from './parts';

export const both = (k: Kit, f: (sd: Side, m: (p: P2[]) => P2[]) => void) => k.sides((sd) => f(sd, (p) => p.map(([x, y]): P2 => [sd * x, y])));
export const front = (k: Kit) => (x: number, y: number, l: number): V3 => [x * k.H, y * k.H, k.fz + l * k.H];
export function ring(k: Kit, r: number, c: number, fab: number, low = 0.752, open = 0) {
  const { H, fz } = k, P = (x: number, y: number, z: number): V3 => [x * H, y * H, z], h = (s: Side): V3[] => [P(s * Math.max(open, 0.0001), low, fz + 0.002 * H), P(s * Math.max(0.045, open + 0.012), low + 0.007, fz + 0.002 * H), P(s * 0.082, low + 0.021, fz - 0.001 * H), P(s * 0.106, 0.783, fz * 0.55), P(s * 0.108, 0.785, -fz * 0.5), P(s * 0.075, 0.777, -fz - 0.001 * H)];
  k.tube(B.chest, open ? [...h(1), P(0, 0.768, -fz - 0.002 * H), ...h(-1).reverse()] : [...h(1).slice(1), P(0, 0.768, -fz - 0.002 * H), ...h(-1).slice(1).reverse(), P(0, low, fz + 0.002 * H)], r, 8, c, fab, { closed: !open, smooth: k.near ? 44 : 16 });
}
/** a pearl: a round bead (across a room only the large ones are drawn) */
const beads = new Map<number, T.BufferGeometry>();
export function pearl(k: Kit, b: number, c: V3, r: number, sway = 0) {
  if (k.far) return;
  const n = k.near ? 10 : 5; if (!beads.has(n)) beads.set(n, new T.SphereGeometry(1, n, k.near ? 7 : 3));
  const R = r * 1.12 * k.H; k.as(FAB.satin, () => k.m.geo(b, beads.get(n)!, new T.Matrix4().makeScale(R, R, R).setPosition(...c), 0xfff6ea, 0.2), sway);
}
export const disc = (x: number, y: number, r: number, n = 24): P2[] => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * 6.2832) * r, y + Math.sin((i / n) * 6.2832) * r]);
/** a fat leaf printed or stitched flat */
export const leaf2 = (x: number, y: number, a: number, l: number, w: number): P2[] => [[0, 0], [0.25, 0.8], [0.55, 1], [1, 0], [0.55, -1], [0.25, -0.8]].map(([u, v]): P2 => [x + Math.cos(a) * u * l - Math.sin(a) * v * w, y + Math.sin(a) * u * l + Math.cos(a) * v * w]);
/** how far the head and its hair or cap reach in a band of heights: to the front within `half` of the middle, and the outline round it (x, z) */
export function headReach(k: Kit, y0: number, y1: number, half: number) {
  const { m } = k, pts: P2[] = []; let front = 0;
  // (long edges have no corner inside the band: where one crosses it counts too)
  for (let i = 0; i < m.idx.length; i += 3) for (let e = 0; e < 3; e++) {
    const a = m.idx[i + e], b = m.idx[i + (e + 1) % 3]; if (m.bone[a] !== B.head) continue;
    const A = m.pos.slice(a * 3, a * 3 + 3), C = m.pos.slice(b * 3, b * 3 + 3), d = C[1] - A[1];
    for (const y of [A[1], y0, (y0 + y1) / 2, y1]) { if (y < y0 || y > y1) continue; const f = y === A[1] ? 0 : (y - A[1]) / (d || 1); if (f < 0 || f > 1) continue; const x = A[0] + (C[0] - A[0]) * f, z = A[2] + (C[2] - A[2]) * f; pts.push([x, z]); if (Math.abs(x) <= half) front = Math.max(front, z); }
  }
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o: P2, a: P2, b: P2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), min = 1e-6 * k.H * k.H;
  const side = (list: P2[]) => { const h: P2[] = []; for (const p of list) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], p) <= min) h.pop(); h.push(p); } h.pop(); return h; };
  return { front, hull: [...side(pts), ...side([...pts].reverse())] };
}
