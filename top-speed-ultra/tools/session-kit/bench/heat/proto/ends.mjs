// where runs end: a table of (heat, cause) from a json of max-heat-runs
import { readFileSync } from 'node:fs';
const j = JSON.parse(readFileSync(process.argv[2], 'utf8'));
for (const bot of [...new Set(j.runs.map((r) => r.bot))]) {
  const R = j.runs.filter((r) => r.bot === bot && !r.camp), by = {};
  for (const r of R) { const k = `H${r.heat}`; (by[k] ??= {})[r.end + (r.why.includes('(') ? ' ' + r.why.match(/\((.*)\)/)[1] : '')] = (by[k][r.end + (r.why.includes('(') ? ' ' + r.why.match(/\((.*)\)/)[1] : '')] ?? 0) + 1; }
  console.log(bot, R.length, 'runs'); for (const k of Object.keys(by).sort()) console.log('  ', k, JSON.stringify(by[k]));
}
