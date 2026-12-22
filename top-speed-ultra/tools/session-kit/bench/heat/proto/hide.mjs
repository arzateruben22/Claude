import { sim, DT, MPH, M } from './sim.mjs';
// hold one lateral line at a set speed for 90 s at today's Heat 4-5 traffic and see what is ever in the way
const g = await sim({ seed: 11 }); const m = g.path;
const p = g.phys;
for (const [name, dOf] of [['lane 0', (P) => P.laneCenter(0)], ['left shoulder', (P) => P.edgeL - (P.edgeL - P.paveL) / 2 + 0.05], ['lane 2', (P) => P.laneCenter(2)], ['right shoulder', (P) => P.edgeR + 1.5]]) {
  let secs = 0, crash = 0, hits = 0, ends = [], blocked = 0, n = 0, passes = 0, near = 0;
  for (let r = 0; r < 5; r++) {
    g.over = false; g.endReason = ''; g.steps = 0; g.time = 0; g.path = m; p.placeAt(m, m.len * 0.12, dOf(m), 67); g.collisions = 0; g.overtakes = 0; g.nearMisses = 0; g.combo = 1;
    g.traffic.reseed(51 + r); g.traffic.fill(g.view()); g.floorRule = false; g.pickups.reset(false);
    Object.assign(g.pur, { on: true, heat: 5, t: 125, bust: 0, spawnT: 1e9, under: 0, free: 1e9, warnT: 0 });
    let stick = 0, i = 0;
    for (let k = 0; k < 120 * 90 && !g.over; k++) {
      const path = g.path, v = Math.max(10, p.vx), tgt = dOf(path);
      const s1 = Math.min(path.len, p.s + v * 0.1), s2 = Math.min(path.len, p.s + v * 0.35); let dh = path.heading(s2) - path.heading(s1); dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      const kappa = s2 > s1 + 1 ? dh / (s2 - s1) : 0; let rel = p.psi - p.roadH; rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      const e = -(tgt - p.d), vl = Math.max(-5.5, Math.min(5.5, 1.3 * e)), want = v * kappa + 4 * (vl / v - rel), er = want - p.r; i = Math.max(-0.5, Math.min(0.5, i + 20 * er * DT));
      const u = Math.max(-1, Math.min(1, 7 * er + i)); stick += Math.max(-8 * DT, Math.min(8 * DT, u - stick));
      const c = g.input.c; c.steer = -stick; c.throttle = p.vx < 74 ? 1 : 0; c.brake = 0;
      g.pur.t = 125; g.pur.spawnT = 99; g.time += DT; g.simulate(DT); secs += DT;
      if (k % 30 === 0) { n++; for (const t of g.traffic.cars) if (t.path === path && t.s > p.s && t.s < p.s + 150 && Math.abs(t.d - p.d) < 1.9) { blocked++; break; } }
    }
    ends.push(g.endReason || 'ran out'); passes += g.overtakes; near += g.nearMisses;
  }
  console.log(name.padEnd(15), 'driven', secs.toFixed(0), 's; something in the way within 150 m', (blocked / n * 100).toFixed(0) + '% of the time; passes', passes, 'near', near, 'ends:', ends.join(' | '));
}
