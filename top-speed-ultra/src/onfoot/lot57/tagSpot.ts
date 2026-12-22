// Where the computer driver's car stands in Diamond Boulevard's lot while a Cops & Robbers round is on foot: a free bay
// across the aisle, about 25 m from yours, backed in with its nose to the aisle (cops-robbers-pov-2026-12-21.md, "On
// foot": local -30, 27; in the bay beside it, so it never blocks the aisle).
import { PARKING, PLAN } from './coords';

export function rivalCar(mine: { x: number; z: number }, cars: readonly { x: number; z: number }[]) {
  const row = PARKING.rows[1], z = (row.z0 + row.z1) / 2, W = PLAN.lot.stallW;
  let best = { x: PARKING.x0 + 7.5 * W, z, face: 0 }, top = Infinity;
  for (let bay = 3; bay < PARKING.n - 3; bay++) {
    const x = PARKING.x0 + (bay + 0.5) * W, d = Math.hypot(x - mine.x, z - mine.z);
    if (d < 12 || cars.some((c) => Math.hypot(c.x - x, c.z - z) < W * 1.9)) continue;   // (a free bay either side: its doors open)
    const k = Math.abs(d - 27) + (x > mine.x ? 6 : 0);
    if (k < top) { top = k; best = { x, z, face: 0 }; }
  }
  return best;
}
