// Was there a way through? The last seconds on the road driven again by somebody who knows what every car is about to do:
// the yardstick of "hard but fair" for the runs of tests/max-heat-runs.mjs. It keeps what was on your road for the last ten
// seconds and asks, for a moment in them: from where the car was, at this speed, crossing no quicker than a good driver
// does, is there any line past everything? The right shoulder counts as road; the left one does not (spikes, and at Heat 5
// the barricades, stand there). The units on your tail are left out: where they are is up to where you go.
import { DT } from './max-heat-sim.mjs';

const EVERY = 12, KEEP = 100, STEP = EVERY * DT;       // a look every 0.1 s, ten seconds of them
const CELL = 0.15, LAT = 5, PULL = 7.5;                // across the road: cells (m), the most sideways speed (m/s) and how quickly it comes
export class Ways {
  /** long: a SWAT wall's length along the road, m (CHASE.swat.long) */
  constructor(g, long = 22) { this.g = g; this.long = long; this.log = []; this.n = 0; }
  /** once a step, after it */
  note() {
    if (this.n++ % EVERY) return;
    const g = this.g, p = g.phys, P = g.path, cars = [];
    if (this.log.length && this.log[this.log.length - 1].path !== P) this.log.length = 0;      // (another road: its cars are others)
    for (const c of g.traffic.cars) { const ds = c.s - p.s; if (c.path === P && ds > -25 && ds < 520 && (!c.cop || c.order || c.blockFor)) { const k = g.traffic.classes[c.cls]; cars.push({ id: c.id, s: c.s, d: c.d, v: c.v, hl: k.len / 2, hw: k.wid / 2 }); } }
    // (the SWAT wall stands in the far left lane: something to get past like a parked car, from its front `s` on)
    for (const w of g.chase.wall?.list ?? []) if (w.live && w.path === P && w.s - p.s < 520 && w.s + this.long - p.s > -25) cars.push({ id: -w.id, s: w.s + this.long / 2, d: w.d, v: 0, hl: this.long / 2, hw: w.wid / 2 });
    this.log.push({ path: P, s: p.s, d: p.d, v: p.vx, cars }); if (this.log.length > KEEP) this.log.shift();
  }
  /** a line from `back` s ago to `on` s after that, the speed changing by `a` m/s2 up to `most` (or down to 0); null: not that much is kept */
  open(back, on, a = 0, most = 1e9) {
    const L = this.log, i0 = L.length - 1 - Math.round(back / STEP); if (i0 < 0) return null;
    const P = L[i0].path, lo = P.edgeL + 1, n = Math.floor((P.paveR - 1 - lo) / CELL) + 1, N = Math.round(on / STEP);
    let at = new Uint8Array(n), to = new Uint8Array(n), s = L[i0].s, v = L[i0].v, vl = 0;
    const c0 = Math.max(0, Math.min(n - 1, Math.round((L[i0].d - lo) / CELL))); at[c0] = 1;
    for (let k = 1; k <= N; k++) {
      v = a > 0 ? Math.max(v, Math.min(most, v + a * STEP)) : Math.max(0, v + a * STEP); s += v * STEP; vl = Math.min(LAT, vl + PULL * STEP);
      const w = Math.floor((vl * STEP) / CELL + 0.5), late = i0 + k - (L.length - 1), snap = L[Math.min(L.length - 1, i0 + k)];
      to.fill(0); for (let j = 0; j < n; j++) if (at[j]) for (let q = Math.max(0, j - w); q <= Math.min(n - 1, j + w); q++) to[q] = 1;
      for (const c of snap.cars) {
        if (Math.abs(c.s + (late > 0 ? c.v * late * STEP : 0) - s) > c.hl + 2.6) continue;
        const r = c.hw + 1.09; for (let q = Math.max(0, Math.ceil((c.d - r - lo) / CELL)); q <= Math.min(n - 1, Math.floor((c.d + r - lo) / CELL)); q++) to[q] = 0;
      }
      let any = false; for (let j = 0; j < n; j++) if (to[j]) { any = true; break; }
      if (!any) return false;
      const x = at; at = to; to = x;
    }
    return true;
  }
}
