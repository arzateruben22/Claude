// node control/pace-2026-12-27/scripts/cmp.mjs v116=<file.json> new=<file.json> ...: one line a file (the --json of tests/max-heat-runs.mjs); the times of each
// heat against the first file's with the same bot
import { readFileSync } from 'node:fs'; import { report } from '../../../tests/max-heat-runs.mjs';
const p = (x) => (100 * x).toFixed(1) + '%', f = (x) => x.toFixed(1), base = {};
for (const a of process.argv.slice(2)) {
  const i = a.indexOf('='), J = JSON.parse(readFileSync(a.slice(i + 1))), by = {}; for (const r of J.runs) { r.radio ??= []; r.ev ??= []; r.last ??= Math.max(...r.h); r.at ??= [1, 1, 1, 1, 1, 1]; r.shut ??= [0, 0, 0, 0, 0, 0]; (by[r.bot] ??= []).push(r); }
  for (const [b, R] of Object.entries(by)) {
    const s = report(R), q = base[b] ??= s;
    console.log(`${a.slice(0, i)}, ${b}, ${s.n} runs\n  Heat 5 reached by ${p(s.reached)} at ${f(s.h5)} s (x${(s.h5 / q.h5).toFixed(2)}); each heat ${s.steps.map((x, k) => `${f(x)} s (x${(x / q.steps[k]).toFixed(2)})`).join(', ')}`
      + `\n  Heat 5 held: median ${f(s.heldq[1])} s, best tenth ${f(s.heldq[2])} s, mean ${f(s.held)} s; 4:00 in one run with Heat 5 reached ${p(s.four)}; mean ${f(s.mph)} mph`
      + `\n  ends: ${Object.entries(s.ends).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${p(v / s.n)}`).join(', ')}; at ${Object.entries(s.at).sort().map(([k, v]) => `${k} ${p(v / s.n)}`).join(', ')}`
      + `\n  by the floor ${p(s.slow)}, in the first 15 s of a heat ${p(s.slow15)}; at a wall of traffic with no line past it ${p(s.wall)}, slow behind one ${p(s.boxed)}; no line at the speed it had, Heat 1 to 5: ${s.shut.map(p).join(' / ')} of the time`);
  }
}
