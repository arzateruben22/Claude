import { sim, DT, MPH, M } from './sim.mjs';
import { Bot0 } from './bot0.mjs';
const g = await sim({ seed: 11 });
const m = g.path;
for (let r = 0; r < 8; r++) {
  // reset in place
  g.over = false; g.steps = 0; g.time = 0; g.path = m; g.phys.placeAt(m, m.len * 0.12, m.laneCenter(1), 30);
  g.traffic.reseed(11 + r); g.traffic.fill(g.view());
  Object.assign(g.pur, { on: true, heat: 1, t: 0, bust: 0, spawnT: 3, near: -1, tail: -1, warnT: 0, left: 0, block: 0, lane: 0, blockHeat: 0, under: 0, free: 0, cause: '' }); g.traffic.heatPace = 1; g.copTune(); g.pickups.reset(true, 5 + r);
  const bot = new Bot0(g); const t0 = performance.now(); const c0 = process.cpuUsage(); let n = 0;
  for (; n < 7200 && !g.over; n++) { bot.controls(g.input.c); g.time += DT; g.simulate(DT); }
  const cu = process.cpuUsage(c0);
  console.log('run', r, 'steps', n, 'us/step wall', ((performance.now() - t0) / n * 1000).toFixed(0), 'cpu', ((cu.user + cu.system) / n).toFixed(0), 'end', g.endReason ?? '-');
}
