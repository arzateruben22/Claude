import { DT, MPH } from './sim.mjs';
// the max-heat bot (tests/max-heat.mjs heatRun), one step at a time
export class Bot0 {
  constructor(g, over = 15) { this.g = g; this.over = over; this.stick = 0; this.i = 0; this.lane = -1; this.k = 0; this.rWant = 0; this.dSign = 1; this.changes = 0;
    const p = g.phys, d0 = p.d; }
  controls(c) {
    const g = this.g, p = g.phys, path = g.path, lanes = path.lanes, v = Math.max(10, p.vx);
    const FLOOR = [0, 50, 75, 100, 125, 150][g.pur.heat] / MPH, CRUISE = FLOOR + this.over / MPH;
    if (this.k++ % 4 === 0) {
      const cur = path.laneOf(p.d), gap = [], vAhead = [], side = [];
      for (let L = 0; L < lanes; L++) { gap.push(600); vAhead.push(v); side.push(false); }
      for (const t of g.traffic.cars) {
        if (t.path !== path) continue;
        const len = g.traffic.classes[t.cls].len, ds = t.s - p.s; if (ds < -(len / 2 + 14) || ds > 600) continue;
        const ls = t.t >= 0 ? [t.from, t.to] : [t.lane];
        for (const L of ls) {
          const free = ds - len / 2 - 2.4;
          if (free < 6 + Math.max(0, v - t.v) * 0.25) { side[L] = true; if (ds > 0 && free < gap[L]) { gap[L] = Math.max(0, free); vAhead[L] = t.v; } }
          else if (free < gap[L]) { gap[L] = free; vAhead[L] = t.v; }
        }
      }
      const need = (L) => 12 + Math.max(0, v - vAhead[L]) * 1.7;
      if (this.lane < 0 || this.lane >= lanes) this.lane = cur;
      let best = this.lane, bs = -1e9;
      for (let L = 0; L < lanes; L++) {
        let ok = true; const dir = Math.sign(L - cur);
        for (let q = cur + dir; dir && q !== L + dir; q += dir) if (side[q] || gap[q] < need(q)) { ok = false; break; }
        if (!ok) continue;
        const sc = Math.min(gap[L] / Math.max(4, v - vAhead[L]), 12) - 0.5 * Math.abs(L - cur) + (L === this.lane ? 0.8 : 0);
        if (sc > bs) { bs = sc; best = L; }
      }
      if (this.force !== undefined) best = this.force;
      if (best !== this.lane) { this.lane = best; this.changes++; }
      const tl = cur + Math.sign(this.lane - cur), tgt = path.laneCenter(Math.max(0, Math.min(lanes - 1, tl === cur ? this.lane : tl)));
      const s1 = Math.min(path.len, p.s + v * 0.1), s2 = Math.min(path.len, p.s + v * 0.35);
      let dh = path.heading(s2) - path.heading(s1); dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      const kappa = s2 > s1 + 1 ? dh / (s2 - s1) : 0;
      let rel = p.psi - p.roadH; rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      const e = (tgt - p.d) * -1, vLat = Math.max(-5.5, Math.min(5.5, 1.3 * e));
      this.rWant = v * kappa + 4 * (vLat / v - rel);
      let room = 600, cl = 0;
      for (let L = 0; L < lanes; L++) if (Math.abs(path.laneCenter(L) - p.d) < 2.9 && gap[L] < room) { room = gap[L]; cl = Math.max(0, v - vAhead[L]); }
      const boxed = this.lane === cur && room < need(cur) && v < FLOOR, stop = (boxed ? 28 : 6) + cl * 0.3 + (cl * cl) / 24;
      c.brake = room < stop ? 1 : 0; c.throttle = c.brake ? 0 : v < CRUISE ? 1 : 0.35;
    }
    const er = this.rWant - p.r; this.i = Math.max(-0.5, Math.min(0.5, this.i + 20 * er * DT));
    const u = Math.max(-1, Math.min(1, 7 * er + this.i)), st = 8 * DT;
    this.stick = this.stick < u ? Math.min(u, this.stick + st) : Math.max(u, this.stick - st);
    c.steer = -this.stick;
  }
}
