// node tests/anaheim-neon3.mjs
// Anaheim neon pass 3 (owner, 2026-12-21; owner-refs/briefs/anaheim-neon-pass3-2026-12-21.md). No browser. The whole
// district is built tile by tile (StreetMesh.tile) and the street kit's records (Kit.ts, KitRules.ts) are checked:
//  - the kit is on the streets: every family has records, the kinds the brief lists are there;
//  - the records re-derive identically (a tile built twice gives the same numbers);
//  - the busiest window fits each family's capacity (Ultra: ring 0 on the 5x5, rings 0 to 2 on the 3x3; Retro: ring 0
//    on the 5x5, rings 0 and 1 on the 3x3), nothing dropped;
//  - clearances: every block piece and awning below 5.5 m stays 0.5 m off every link's paved width; every person stands
//    0.6 m off it, out of the buildings, with the whole walk segment clear; every parked car's corners 0.5 m off it;
//  - nothing on a venue (Vega & Vinnie's and its ground, the cantina, the Lot 57 and Diamond compound, the ballpark
//    bowl), on Vega & Vinnie's tile, or within 6 m of a venue's entrance (its ground's pad);
//  - nobody stands in a lane: no person within 0.6 m of the paved width of any link, routes included (the routes run on
//    the links), and no parked car on one.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';

const result = await build({
  stdin: { contents: `export {District} from './src/game/anaheim/District';
    export {tile, streetMaterial} from './src/game/anaheim/StreetMesh';
    export {TILE} from './src/game/anaheim/StreetGraph';
    export {KIT_CAP, FAMILIES, K, F_BLOCK, F_AWNING, F_CROWD, F_PARKED} from './src/game/anaheim/Kit';
    export {pavedGap, inBuilding, CLEAR, PEOPLE_CLEAR, HIGH} from './src/game/anaheim/KitRules';
    export {venueNear} from './src/game/anaheim/TowerPlan';
    export {CLAUDINA} from './src/game/anaheim/Claudina';`, resolveDir: process.cwd() },
  format: 'esm', platform: 'node', bundle: true, write: false, define: { 'import.meta.env': '{}' }, logLevel: 'silent',
  plugins: [{ name: 'raw', setup(b) { b.onLoad({ filter: /drive\.json$/ }, async ({ path }) => ({ contents: await readFile(path, 'utf8'), loader: 'text' })); } }],
});
const N = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64'));
const city = new N.District(), G = city.graph, mat = N.streetMaterial({ value: 0 }, { value: false });
const ids = [...new Set([...G.cells.keys(), ...G.lots.keys()])];
const per = new Map(), kinds = {}, total = [0, 0, 0, 0];
let worst = { block: Infinity, awning: Infinity, people: Infinity, parked: Infinity }, ms = 0;
const fails = [];
const fail = (m) => { if (fails.length < 20) fails.push(m); };
for (const id of ids) {
  const j = Math.round(id / 1000), i = id - j * 1000;
  const t0 = performance.now();
  const mesh = N.tile(G, i * N.TILE, j * N.TILE, mat, []);
  ms += performance.now() - t0;
  const kit = mesh.userData.kit;
  mesh.geometry.dispose();
  per.set(id, kit.map((f) => f.n));
  if (id === N.CLAUDINA) assert.equal(kit.reduce((s, f) => s + f.n[0] + f.n[1] + f.n[2], 0), 0, 'records on Vega & Vinnie\'s tile');
  kit.forEach((f, fi) => {
    const n = f.n[0] + f.n[1] + f.n[2];
    total[fi] += n;
    for (let r = 0; r < n; r++) {
      const m = f.m.subarray(r * 16, r * 16 + 16), x = m[12], y = m[13], z = m[14], kind = f.i[r * 4];
      if (fi === N.F_BLOCK) kinds[kind] = (kinds[kind] ?? 0) + 1;
      if (N.venueNear(x, z, 0)) fail(`a ${N.FAMILIES[fi]} record on a venue at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      // the piece's footprint corners at its own height (block and parked: a box about its centre; awning: from the
      // wall out to its reach; people: the walk line)
      if (fi === N.F_BLOCK || fi === N.F_PARKED) {
        const bottom = fi === N.F_PARKED ? 0 : y - m[5] / 2;
        if (bottom >= N.HIGH) continue;
        // (the parked shell is 4.4 m by 1.8 m at scale 1, the blocks a unit box)
        const ax = fi === N.F_PARKED ? 0.9 : 0.5, az = fi === N.F_PARKED ? 2.2 : 0.5;
        let g = Infinity;
        for (const [a, b] of [[-ax, -az], [ax, -az], [ax, az], [-ax, az]]) g = Math.min(g, N.pavedGap(G, x + a * m[0] + b * m[8], z + a * m[2] + b * m[10]));
        const key = fi === N.F_PARKED ? 'parked' : 'block';
        worst[key] = Math.min(worst[key], g);
        if (g < N.CLEAR - 0.02) fail(`${key} kind ${kind} ${g.toFixed(2)} m off a paved width at ${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)}`);
      } else if (fi === N.F_AWNING) {
        let g = Infinity;
        for (const [a, b] of [[-0.5, 1], [0.5, 1]]) g = Math.min(g, N.pavedGap(G, x + a * m[0] + b * m[8], z + a * m[2] + b * m[10]));
        worst.awning = Math.min(worst.awning, g);
        if (g < N.CLEAR - 0.02) fail(`awning ${g.toFixed(2)} m off a paved width at ${x.toFixed(1)}, ${z.toFixed(1)}`);
        if (y - m[5] * 1.32 < 2.59) fail(`awning bottom ${(y - m[5] * 1.32).toFixed(2)} m`);
      } else if (fi === N.F_CROWD) {
        const len = f.i[r * 4 + 1], s = Math.hypot(m[8], m[10]), dx = m[8] / s, dz = m[10] / s;
        for (let t = 0; t <= len + 1e-6; t += Math.max(0.5, len / 24 || 1)) {
          const px = x + dx * t, pz = z + dz * t, g = N.pavedGap(G, px, pz);
          worst.people = Math.min(worst.people, g);
          if (g < N.PEOPLE_CLEAR - 0.02) fail(`a person ${g.toFixed(2)} m off a paved width at ${px.toFixed(1)}, ${pz.toFixed(1)}`);
          if (N.inBuilding(G, px, pz, 0.2)) fail(`a person inside a building at ${px.toFixed(1)}, ${pz.toFixed(1)}`);
          if (N.venueNear(px, pz, 6)) fail(`a person at a venue's entrance at ${px.toFixed(1)}, ${pz.toFixed(1)}`);
          if (!len) break;
        }
      }
    }
  });
}
// re-derived identically
for (const id of ids.filter((_, k) => k % 37 === 0)) {
  const j = Math.round(id / 1000), i = id - j * 1000;
  const a = N.tile(G, i * N.TILE, j * N.TILE, mat, []), b = N.tile(G, i * N.TILE, j * N.TILE, mat, []);
  a.userData.kit.forEach((f, fi) => {
    const g = b.userData.kit[fi];
    assert.deepEqual([...f.n], [...g.n]);
    assert.ok(f.m.every((v, k) => v === g.m[k]) && f.i.every((v, k) => v === g.i[k]) && f.c.every((v, k) => v === g.c[k]), `tile ${id} family ${fi} differs on a rebuild`);
  });
  a.geometry.dispose(); b.geometry.dispose();
}
console.log('PASS determinism');
// the busiest window, by look
const best = { ultra: [0, 0, 0, 0], retro: [0, 0, 0, 0] };
for (const id of ids) {
  const j = Math.round(id / 1000), i = id - j * 1000, u = [0, 0, 0, 0], r = [0, 0, 0, 0];
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
    const n = per.get(i + a + 1000 * (j + b));
    if (!n) continue;
    const inner = Math.abs(a) <= 1 && Math.abs(b) <= 1;
    n.forEach((x, f) => { u[f] += inner ? x[0] + x[1] + x[2] : x[0]; r[f] += inner ? x[0] + x[1] : x[0]; });   // (review repair: Retro draws ring 0 on the 5x5 too)
  }
  for (let f = 0; f < 4; f++) { best.ultra[f] = Math.max(best.ultra[f], u[f]); best.retro[f] = Math.max(best.retro[f], r[f]); }
}
console.log('records in the district', Object.fromEntries(N.FAMILIES.map((n, f) => [n, total[f]])));
console.log('K1 kinds', Object.fromEntries(Object.entries(N.K).map(([k, v]) => [k, kinds[v] ?? 0])));
console.log('busiest window (records): Ultra', best.ultra, 'Retro', best.retro, 'caps', N.KIT_CAP);
console.log('closest to a paved width (m)', Object.fromEntries(Object.entries(worst).map(([k, v]) => [k, +v.toFixed(2)])));
console.log('tile build, every tile once', (ms / 1000).toFixed(2), 's for', ids.length, 'tiles');
for (let f = 0; f < 4; f++) assert(best.ultra[f] <= N.KIT_CAP[f], `${N.FAMILIES[f]}: ${best.ultra[f]} records in the busiest window, cap ${N.KIT_CAP[f]}`);
for (let f = 0; f < 4; f++) assert(best.retro[f] <= N.KIT_CAP[f], `Retro ${N.FAMILIES[f]}: ${best.retro[f]} records in the busiest window, cap ${N.KIT_CAP[f]}`);
for (const k of ['LEDGE', 'CORNICE', 'PILASTER', 'REVEAL', 'DOOR', 'LIGHTBOX', 'HOUSING', 'BRACKET', 'AC', 'METER', 'ROLLER', 'PIPE', 'CONDENSER', 'TANK', 'SCAFFOLD', 'SILL'])
  assert((kinds[N.K[k]] ?? 0) > 0, `no ${k} on the streets`);
assert(total[1] >= 200 && total[2] >= 2000 && total[3] >= 100, `families ${total}`);
if (fails.length) { console.log(fails.join('\n')); assert.fail(`${fails.length}+ clearance or venue failures`); }
console.log('PASS clearances and venues');
city.dispose();
console.log('PASS anaheim-neon3');
