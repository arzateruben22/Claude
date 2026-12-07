// Freeway pass 5, item 3: where the freeways have no street lamps. Works out every light standard's pool as
// Roads.buildChunk places them (every 66 m on a main road's right where it has a wall, not over another road), then
// walks each main road every 50 m and reports the stretches whose nearest lamp (any road's) is farther than that.
//   node control/gfx/freeway-pass5/scripts/lampscan.mjs <game.html> <out.json> [no lamp within, m: 250] [run, m: 600] [all: walk every road, ramps and connectors too]
import { open, close } from './lib.mjs';
import { writeFileSync } from 'node:fs';
const [game, out] = process.argv.slice(2);
const { page } = await open({ game });
const DMIN = +(process.argv[4] ?? 250), RUN = +(process.argv[5] ?? 600), ALL = process.argv[6] === 'all';
const r = await page.evaluate(([DMIN, RUN, ALL]) => {
  const g = window.__game, net = g.net, lamps = [], AT = { x: 0, y: 0, z: 0, h: 0 }, C = 100, grid = new Map();
  for (const p of net.mains) {
    for (let s = 0; s < p.len; s += 66) {
      const idx = Math.min(p.n - 1, Math.round(s / 2));
      if (!net.hasWall(p, idx, 'R')) continue;
      const a = p.at(s, p.wallR + 0.9, AT);
      if (net.pavedAt(a.x, a.z, a.y - 2.5, a.y + 12.5, p, 0.4)) continue;
      lamps.push([a.x, a.z]);
      const k = Math.floor(a.x / C) + ',' + Math.floor(a.z / C); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([a.x, a.z]);
    }
  }
  const near = (x, z) => {
    let best = 1e9; const cx = Math.floor(x / C), cz = Math.floor(z / C);
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (const [lx, lz] of grid.get((cx + i) + ',' + (cz + j)) ?? []) best = Math.min(best, Math.hypot(lx - x, lz - z));
    return best;
  };
  const dark = [];
  for (const p of (ALL ? net.paths : net.mains)) {
    let run = null;
    for (let s = 0; s < p.len; s += 50) {
      const a = p.at(s, (p.paveL + p.paveR) / 2, AT), d = near(a.x, a.z);
      if (d > DMIN) { if (!run) run = { label: p.label ?? ('path ' + p.id), id: p.id, main: !!p.main, len: Math.round(p.len), s0: s, s1: s, minD: d }; run.s1 = s; run.minD = Math.min(run.minD, d); }
      else if (run) { if (run.s1 - run.s0 >= RUN) dark.push(run); run = null; }
    }
    if (run && run.s1 - run.s0 >= RUN) dark.push(run);
  }
  return { lamps: lamps.length, mains: net.mains.length, walked: (ALL ? net.paths : net.mains).length, dark };
}, [DMIN, RUN, ALL]);
writeFileSync(out, JSON.stringify(r, null, 1));
console.log(r.lamps, 'lamps on', r.mains, 'mains;', r.walked, 'roads walked;', r.dark.length, `dark stretches of ${RUN} m or more (no lamp within ${DMIN} m)`);
for (const d of r.dark.slice(0, 40)) console.log(d.label, 'id ' + d.id, d.main ? 'main' : 'ramp/connector', d.len + ' m long:', d.s0, '-', d.s1, 'nearest lamp at least', Math.round(d.minD), 'm');
await close();
