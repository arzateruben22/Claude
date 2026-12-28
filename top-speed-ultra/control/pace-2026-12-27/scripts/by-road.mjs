// node control/pace-2026-12-27/scripts/by-road.mjs <folder of all-<v116|new>-<bot>.json> "I-405 North|I-5 South|CA-91 East|I-405 South|I-5 North": the five freeways of --roads=all one by one
import { readFileSync } from 'node:fs';
const R = process.argv[2], roads = process.argv[3].split('|'), seed0 = 3001;
const med = (a) => { a = [...a].sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : 0; };
for (const bot of ['strong', 'average', 'weak']) for (const w of ['v116', 'new']) { let J; try { J = JSON.parse(readFileSync(`${R}/all-${w}-${bot}.json`)); } catch { continue; }
  console.log(`${w}, ${bot}: ` + roads.map((n, k) => { const S = J.runs.filter((_, i) => _.seed % roads.length === k); return `${n} ${S.filter((r) => r.peak >= 5 && r.t >= 240).length} of ${S.length} at 4:00, held ${med(S.filter((r) => r.h5 >= 0).map((r) => r.held)).toFixed(0)} s`; }).join('; ')); }
