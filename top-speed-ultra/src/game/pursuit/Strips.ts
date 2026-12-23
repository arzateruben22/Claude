// Spike strips on the road (the brief's section 3). A strip lies across some of the lanes (and a shoulder), at one
// station; you hit it when a good part of the car crosses it on the ground. Laid for hiding in the far left (FarLeft.ts)
// and by the waves from Heat 3 (Squad.ts). The rest of the traffic never meets one: they are pulled back for it.
// A pool of strips, nothing allocated while driving. Drawn as plain shapes for now (marks.ts).

import type { Path } from '../world/Path';
import type { PlayerView } from '../traffic/Traffic';
import { CHASE } from './table';

export type StripWhy = 'hide' | 'wave';
export interface Strip {
  live: boolean; path: Path | null; s: number; mask: number;   // mask: bit i for lane i
  left: boolean; right: boolean;                               // the shoulders too
  why: StripWhy; born: number; was: number; passed: boolean; hit: boolean; id: number;
}
const BITE = 0.4;                      // m of the car that must be over it: a grazed end is a near thing, not a hit

export class Strips {
  readonly list: Strip[] = Array.from({ length: 5 }, () => ({ live: false, path: null, s: 0, mask: 0, left: false, right: false, why: 'hide' as StripWhy, born: 0, was: 0, passed: false, hit: false, id: 0 }));
  laid = 0; hits = 0; byWhy = { hide: 0, wave: 0 };
  reset() { for (const k of this.list) k.live = false; this.laid = this.hits = 0; this.byWhy.hide = this.byWhy.wave = 0; }

  lay(p: Path, s: number, mask: number, left: boolean, right: boolean, why: StripWhy, v: PlayerView, t: number): Strip | null {
    const k = this.list.find((x) => !x.live); if (!k) return null;
    k.live = true; k.path = p; k.s = s; k.mask = mask; k.left = left; k.right = right; k.why = why; k.born = t; k.was = s - v.s; k.passed = k.hit = false; k.id = ++this.laid;
    this.byWhy[why]++;
    return k;
  }
  /** how much of a car of width `wid` with its middle at `d` lies over the strip (m) */
  static over(k: Strip, p: Path, d: number, wid: number) {
    const a = d - wid / 2, b = d + wid / 2; let m = 0;
    const add = (x: number, y: number) => { m += Math.max(0, Math.min(b, y) - Math.max(a, x)); };
    if (k.left) add(p.paveL - 1, p.edgeL);
    for (let i = 0; i < p.lanes; i++) if (k.mask & (1 << i)) add(p.edgeL + i * p.laneWidth, p.edgeL + (i + 1) * p.laneWidth);
    if (k.right) add(p.edgeR, p.paveR + 1);
    return m;
  }
  /** one step: the strip you just drove over, if any (its spikes can bite once) */
  tick(v: PlayerView): Strip | null {
    let got: Strip | null = null;
    for (const k of this.list) {
      if (!k.live) continue;
      if (k.path !== v.path) { k.live = false; continue; }          // another road: they pull it back
      const ds = k.s - v.s;
      if (!k.passed && k.was > 0 && ds <= 0) {
        k.passed = true;
        if (v.altitude < 0.3 && Strips.over(k, v.path, v.d, v.wid) >= BITE) { k.hit = true; this.hits++; got = k; }
      }
      k.was = ds;
      if (ds < -70) k.live = false;
    }
    return got;
  }
  /** the next one ahead of you, or null */
  next(v: PlayerView) {
    let best: Strip | null = null;
    for (const k of this.list) if (k.live && !k.passed && k.path === v.path && k.s > v.s && (!best || k.s < best.s)) best = k;
    return best;
  }
  /** the lanes closed by strips within `m` of `s` */
  maskAt(p: Path, s: number, m: number) { let r = 0; for (const k of this.list) if (k.live && k.path === p && Math.abs(k.s - s) < m) r |= k.mask; return r; }
}
/** how far ahead a strip goes down at this speed (m) */
export const stripAhead = (v: number) => { const [a, b] = CHASE.spikes.ahead; return Math.max(a, Math.min(b, v * CHASE.spikes.lead)); };
