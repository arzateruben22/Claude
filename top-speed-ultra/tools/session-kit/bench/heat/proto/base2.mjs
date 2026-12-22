import { sim, DT, MPH, M } from './sim.mjs';
import { Bot0 } from './bot0.mjs';
const secs = Number(process.argv[2] ?? 60), N = Number(process.argv[3] ?? 3);
let tot = 0, st = 0;
for (let r = 0; r < N; r++) {
  const g = await sim({ seed: 11 + r }), bot = new Bot0(g);
  const t0 = performance.now(); let n = 0;
  for (; n < 120 * secs && !g.over; n++) { bot.controls(g.input.c); g.time += DT; g.simulate(DT); }
  const ms = performance.now() - t0; tot += ms; st += n;
  console.log('run', r, 't', g.pur.t.toFixed(1), 'heat', g.pur.heat, 'end', g.endReason ?? 'ran out', 'us/step', (ms / n * 1000).toFixed(0), 'road', g.path.label, 'passes', g.overtakes, 'near', g.nearMisses, 'changes', bot.changes, 'v', (g.phys.vx * MPH).toFixed(0));
}
console.log('avg us/step', (tot / st * 1000).toFixed(0));
