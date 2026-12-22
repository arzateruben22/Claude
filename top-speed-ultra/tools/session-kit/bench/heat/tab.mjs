// cross-tab of a runs json: heat x cause, and lists of seeds: node tab.mjs file.json
import { readFileSync } from 'node:fs';
const j = JSON.parse(readFileSync(process.argv[2], 'utf8'));
for (const bot of [...new Set(j.runs.map((r) => r.bot))]) {
  const R = j.runs.filter((r) => r.bot === bot && !r.camp), by = {};
  for (const r of R) { const k = `H${r.heat}`; const c = r.end + (r.fail ? ':' + r.fail : '') + (r.nitroCrash ? '+nitro' : '') + (r.spikeEnd ? '+spike' : ''); ((by[k] ??= {})[c] ??= []).push(`${r.seed}@${Math.round(r.t)}`); }
  console.log(bot, R.length, 'runs');
  for (const k of Object.keys(by).sort()) for (const [c, v] of Object.entries(by[k]).sort((a, b) => b[1].length - a[1].length)) console.log('  ', k, c.padEnd(24), String(v.length).padStart(3), v.slice(0, 14).join(' '));
}
