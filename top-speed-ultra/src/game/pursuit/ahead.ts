// The road ahead as the chase sees it: where the traffic will be when you get there (each car carried on at its own
// speed in its own lane), so a spike strip, a roadblock's open lane and a nitro are never put where they can't be driven.
// Reads the traffic, writes nothing, allocates nothing.

import type { Path } from '../world/Path';
import type { PlayerView, Traffic, TrafficCar } from '../traffic/Traffic';

const inLane = (c: TrafficCar, lane: number) => c.lane === lane || c.to === lane;

/** a car within `half` m of (s, lane) in `t` seconds from now: how many of them are not police */
export function crowd(T: Traffic, p: Path, lane: number, s: number, t: number, half: number, pace = 1) {
  let n = 0;
  for (const c of T.cars) if (c.path === p && !c.cop && inLane(c, lane) && Math.abs(c.s + c.v * t * pace - s) < half + T.classes[c.cls].len / 2) n++;
  return n;
}
/** anyone at all there (police too) */
export function busy(T: Traffic, p: Path, lane: number, s: number, t: number, half: number, pace = 1) {
  for (const c of T.cars) if (c.path === p && inLane(c, lane) && Math.abs(c.s + c.v * t * pace - s) < half + T.classes[c.cls].len / 2) return true;
  return false;
}
/** seconds of open road in `lane` from `s`, `t` seconds from now, for a car then doing `v`: until it is on the next one's bumper */
export function open(T: Traffic, p: Path, lane: number, s: number, t: number, v: number, pace = 1) {
  let best = 99;
  for (const c of T.cars) {
    if (c.path !== p || !inLane(c, lane)) continue;
    const cv = c.v * pace, gap = c.s + cv * t - T.classes[c.cls].len / 2 - 2.5 - s;
    if (gap < -8) continue;
    best = Math.min(best, Math.max(0, gap) / Math.max(0.5, v - cv));
  }
  return best;
}
/** the lane is clear beside you, from `back` m behind to `front` m ahead */
export function beside(T: Traffic, v: PlayerView, lane: number, back: number, front: number) {
  if (lane < 0 || lane >= v.path.lanes) return false;
  for (const c of T.cars) if (c.path === v.path && inLane(c, lane)) { const ds = c.s - v.s, h = T.classes[c.cls].len / 2; if (ds > -back - h && ds < front + h) return false; }
  return true;
}
/** how many lanes a driver can cross in `t` seconds, given `lane` s for each and 0.8 s to see it */
export const reach = (t: number, lane: number) => Math.max(0, Math.floor((t - 0.8) / lane + 1e-6));
/** one of the items to pick up lies in the lanes of `mask` within `m` of `s`: nothing of the police is put on it */
export function onItem(list: readonly { path: Path; s: number; lane: number; gone: number }[], p: Path, s: number, mask: number, m = 14) {
  for (const k of list) if (k.path === p && k.gone < 0 && mask & (1 << k.lane) && Math.abs(k.s - s) < m) return true;
  return false;
}
/** `s`, or the nearest place short of or past it (up to 40 m) with no item under a strip across `mask`; -1 none */
export function offItems(list: Parameters<typeof onItem>[0], p: Path, s: number, mask: number, back: boolean) {
  for (let k = 0; k <= 4; k++) { const q = s + (back ? -10 : 10) * k; if (!onItem(list, p, q, mask)) return q; }
  return -1;
}
/** the bits of the lanes 0..n-1 */
export const all = (n: number) => (1 << n) - 1;
export const count = (m: number) => { let k = 0; for (; m; m &= m - 1) k++; return k; };
/** the lanes a driver can be in when a row that closes `mask` comes, from the lanes in `from`, with `k` lanes of reach */
export function through(from: number, mask: number, k: number, n: number) {
  let r = from;
  for (let i = 0; i < k; i++) r |= (r << 1) | (r >> 1);
  return r & all(n) & ~mask;
}
