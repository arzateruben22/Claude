import { sim, DT, MPH, M } from './sim.mjs';
const g = await sim({ seed: 11 });
console.log('road', g.path.label, 'len', Math.round(g.path.len), 'lanes', g.path.lanes, 'cars', g.traffic.cars.length);
const t0 = performance.now(); let n = 0;
for (let i = 0; i < 120 * 20 && !g.over; i++) { g.time += DT; g.simulate(DT); n++; }
console.log('steps', n, ((performance.now() - t0) / n * 1000).toFixed(1), 'us/step', 'v', (g.phys.vx * MPH).toFixed(0), 'over', g.over, g.endReason, 'cars', g.traffic.cars.length);
console.log(g.log.slice(0, 12));
