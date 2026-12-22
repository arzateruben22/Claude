import { sim, DT, MPH, M } from './sim.mjs';
import { Bot0 } from './bot0.mjs';
const g = await sim({ seed: 11 }); const m = g.path;
for (const force of [undefined, 0, 1, 2]) {
  const occ = Array(6).fill(0), near = Array(6).fill(0); let n = 0, t0 = 0, ends = [];
  for (let r = 0; r < 4; r++) {
    g.over = false; g.steps = 0; g.time = 0; g.path = m; g.phys.placeAt(m, m.len * 0.12, m.laneCenter(force ?? 1), 45); g.collisions = 0;
    g.traffic.reseed(31 + r); g.traffic.fill(g.view());
    Object.assign(g.pur, { on: true, heat: 4, t: 0, bust: 0, spawnT: 1e9, under: 0, free: 1e9, warnT: 0 }); g.pickups.reset(false); g.floorRule = false; g.endReason = '';
    const bot = new Bot0(g, 20); bot.force = force;
    for (let i = 0; i < 120 * 60 && !g.over; i++) {
      g.pur.t = 95; g.pur.heat = 4; g.pur.spawnT = 99; bot.controls(g.input.c); g.time += DT; g.simulate(DT);
      if (i > 600 && i % 24 === 0) { n++; const p = g.phys, path = g.path; if (path.lanes === 5) for (const c of g.traffic.cars) if (c.path === path && c.s > p.s && c.s < p.s + 600) { occ[c.lane]++; if (c.s < p.s + 200) near[c.lane]++; } }
    }
    ends.push(g.endReason || 'ok');
  }
  console.log('player lane', force ?? 'free', 'cars in 600 m ahead per lane (0 = far left):', occ.map((x) => (x / n).toFixed(2)).join(' '), '| in 200 m:', near.map((x) => (x / n).toFixed(2)).join(' '), 'ends', ends.join(','));
}
