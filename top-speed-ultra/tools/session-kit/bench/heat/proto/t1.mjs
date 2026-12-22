const S = await import(process.cwd() + '/tests/max-heat-sim.mjs');
import { Bot0 } from './bot0.mjs';
await S.bundle(); const M = await S.load();
const g = await S.makeGame(M);
for (let r = 0; r < 3; r++) {
  S.startRun(M, g, { seed: 5 + r });
  const ev = []; const base = g.chase.on; g.chase.on = (e, i) => { base(e, i); ev.push(`${g.chase.t.toFixed(1)} ${e}${i ? ' ' + i : ''}`); };
  const bot = new Bot0(g, 18); let n = 0; const t0 = performance.now(), c0 = process.cpuUsage();
  for (; n < 120 * 120 && !g.over; n++) { bot.controls(g.input.c); S.step(g); }
  const cu = process.cpuUsage(c0);
  console.log(`run ${r}: ${g.pur.t.toFixed(1)} s, heat ${g.pur.heat} held ${g.chase.bar.held.toFixed(1)} score ${Math.round(g.score)} end ${g.endReason} ${g.endCause}; cpu ${((cu.user + cu.system) / n).toFixed(0)} us/step`);
  console.log('  ' + ev.join(' | '));
  console.log('  waves', g.chase.squad.log.map((w) => `${w.t.toFixed(1)}:H${w.heat} ` + w.rows.map((k) => `${k.kind}[${[...Array(k.lanes)].map((_, i) => k.mask >> i & 1 ? 'x' : i === k.open ? 'O' : '-').join('')}]eta${k.planned} met${k.metAt} ways${k.ways} clear${k.clear}`).join(' + ')).join('\n        '));
}
