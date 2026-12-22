import { sim, DT, MPH, M, fast } from './sim.mjs';
import { Bot0 } from './bot0.mjs';
const g = await sim({ seed: 11 }), bot = new Bot0(g);
console.log('fast?', %HasFastProperties(g), Object.keys(g).length, 'traffic', %HasFastProperties(g.traffic), 'phys', %HasFastProperties(g.phys));
for (let i = 0; i < 2400; i++) { bot.controls(g.input.c); g.time += DT; g.simulate(DT); }
console.log('fast?', %HasFastProperties(g), Object.keys(g).length);
const time = (name, f) => { const t = performance.now(); f(); console.log(name, (performance.now() - t).toFixed(0), 'ms'); };
const T = g.traffic, v = g.view();
time('view x 120k', () => { for (let i = 0; i < 120000; i++) g.view(); });
time('trackPath x 12k', () => { for (let i = 0; i < 12000; i++) { g.steps++; g.trackPath(); } });
time('traffic.step x 12k', () => { for (let i = 0; i < 12000; i++) T.step(0.0001, v, 0, []); });
time('collide x 12k', () => { for (let i = 0; i < 12000; i++) T.collide(v, DT, DT); });
time('pursuitTick x 12k', () => { const a = { ...g.pur }; for (let i = 0; i < 12000; i++) { Object.assign(g.pur, a); g.pursuitTick(0.0001, v); } });
time('phys.step x 12k', () => { for (let i = 0; i < 12000; i++) g.phys.step(DT, g.input.c, g.path, g.net); });
