// Room for one more in a standing circle (2026-12-27: a recording showed three guests round a barrel table changing
// places when you pressed Join: each was given a new place a third of the way round and slid there in a straight line,
// through the table and through each other). Now whoever has room stays where they stand; you get the free side; and if
// the free side is tight, the ones beside it shuffle round the outside, never across.
// Pure (no three.js): lot57/npcs.ts uses it, tests/join-walk.mjs measures it.
const TAU = Math.PI * 2;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const up = (a: number) => ((a % TAU) + TAU) % TAU;

/** you stand this far outside their ring (the whole circle in view in first person); clear of the nearest by at least
 *  `room`, by `like` where the free side is that wide (nearer, a head fills the first-person view); two of them side by side by at least `side` (m) */
export const CIRCLE = { out: 0.35, room: 0.85, like: 1.1, side: 0.6 };

/** the angle between a point on a ring of `r` and one on a ring of `R` that puts them `d` apart */
const apart = (r: number, R: number, d: number) => Math.acos(Math.max(-1, Math.min(1, (r * r + R * R - d * d) / (2 * r * R))));

/** your place in a circle of radius r whose people stand at `angles`, coming from the bearing `from`: the free side
 *  nearest to you (`free` says whether a spot at that angle can be stood on). `to`: where each of them stands then */
export function makeRoom(r: number, angles: readonly number[], from: number, free: (a: number) => boolean = () => true): { a: number; to: number[] } {
  const n = angles.length, R = r + CIRCLE.out, need = apart(r, R, CIRCLE.room), like = apart(r, R, CIRCLE.like), side = apart(r, r, CIRCLE.side);
  if (!n) return { a: from, to: [] };
  const order = angles.map((_, i) => i).sort((i, j) => up(angles[i]) - up(angles[j]));
  let best: { a: number; k: number; cost: number } | null = null;
  for (let k = 0; k < n; k++) {
    // the gap after the k-th of them: as near your side of it as leaves room, its middle when it's tight
    const a0 = angles[order[k]], gap = n === 1 ? TAU : up(angles[order[(k + 1) % n]] - a0), mid = a0 + gap / 2, play = Math.max(0, gap / 2 - like);
    for (const a of play > 0.02 ? [mid + Math.max(-play, Math.min(play, wrap(from - mid))), mid] : [mid]) {
      const cost = Math.abs(wrap(a - from)) + Math.max(0, need - gap / 2) * 4 + (free(a) ? 0 : 100);
      if (!best || cost < best.cost - 1e-6) best = { a: wrap(a), k, cost };
    }
  }
  const { a, k } = best!, to = angles.slice();
  // tight: the ones beside you give way, each no further than it takes, and those after them only if they'd be crowded:
  // their places in order round from yours, none under its least, then none over its most
  const near = order.map((_, j) => order[(k + 1 + j) % n]), off = near.map((i) => up(angles[i] - a));
  for (let j = 0; j < n; j++) off[j] = Math.max(off[j], j ? off[j - 1] + Math.min(side, up(angles[near[j]] - angles[near[j - 1]])) : need);
  for (let j = n - 1; j >= 0; j--) off[j] = Math.min(off[j], j < n - 1 ? off[j + 1] - Math.min(side, up(angles[near[j + 1]] - angles[near[j]])) : TAU - need);
  near.forEach((i, j) => { if (Math.abs(off[j] - up(angles[i] - a)) > 1e-6) to[i] = wrap(a + off[j]); });
  return { a, to };
}

/** one step (at most `go` m) round the outside from where they are to (tx, tz), both about `r` from the centre: true
 *  while there's still way to go */
export function stepRound(n: { x: number; z: number }, cx: number, cz: number, tx: number, tz: number, go: number): boolean {
  const d = Math.hypot(tx - n.x, tz - n.z);
  if (d <= Math.max(go, 1e-4)) { n.x = tx; n.z = tz; return false; }
  const r0 = Math.hypot(n.x - cx, n.z - cz), r1 = Math.hypot(tx - cx, tz - cz), a0 = Math.atan2(n.x - cx, n.z - cz), da = wrap(Math.atan2(tx - cx, tz - cz) - a0);
  // (out to the ring first when they're inside it, so the way is never across the middle)
  const r = r0 + Math.max(-go, Math.min(go, r1 - r0)), left = Math.max(0, go - Math.abs(r - r0) * 0.5), R = Math.max(r0, r1, 1e-3), a = a0 + Math.max(-left / R, Math.min(left / R, da));   // (from further out, by where they are: never faster than `go`)
  n.x = cx + Math.sin(a) * r; n.z = cz + Math.cos(a) * r;
  return true;
}
