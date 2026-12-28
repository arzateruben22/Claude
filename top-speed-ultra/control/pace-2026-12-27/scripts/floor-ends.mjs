// node control/pace-2026-12-27/scripts/floor-ends.mjs new=<file.json> ...: every run the minimum speed ended: the heat, and how long after that heat came
import { readFileSync } from 'node:fs';
for (const a of process.argv.slice(2)) { const i = a.indexOf('='), J = JSON.parse(readFileSync(a.slice(i + 1))); console.log(a.slice(0, i), J.runs[0].bot, J.runs.filter((r) => /floor|both/.test(r.why)).map((r) => `seed ${r.seed} ${r.why.slice(8)} H${r.at.reduce((m, x, k) => (x > 0 ? k : m), 1)} ${(r.t - r.last).toFixed(1)} s after${r.wall ? ' WALL' : ''}${r.boxed ? ' BOXED' : ''}`).join(' | ')); }
