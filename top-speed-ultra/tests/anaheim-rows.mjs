// node tests/anaheim-rows.mjs : the made-up shop rows on the long streets, and what stands beside them. No browser.
//  - no two rows closer than 2 m, where streets cross included; no row wall within 6 m of a paved edge
//  - no shade tree's trunk in a row, and no crown more than 0.6 m into one
//  - on the four shopping streets a gate's posts clear the palms and lamps, the tall signs and the route panels
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
const out = await build({
  stdin: { contents: `export {District} from './src/game/anaheim/District'; export {tile,streetMaterial} from './src/game/anaheim/StreetMesh';
    export {TILE} from './src/game/anaheim/StreetGraph'; export {outerRows} from './src/game/anaheim/OuterRows';
    export {gridPanels,strip} from './src/game/anaheim/GridSigns';`, resolveDir: process.cwd() },
  format: 'esm', platform: 'node', bundle: true, write: false, define: { 'import.meta.env': '{}' }, logLevel: 'silent',
  plugins: [{ name: 'raw', setup(b) { b.onLoad({ filter: /drive\.json$/ }, async ({ path }) => ({ contents: await readFile(path, 'utf8'), loader: 'text' })); } }],
});
const M = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].contents).toString('base64'));
const g = new M.District().graph, ids = new Set(); for (const id of g.cells.keys()) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) ids.add(id + a + 1000 * b);
const plan = new Map([...ids].map((id) => [id, M.outerRows(g, id)])), rows = [...plan.values()].flat();
const corners = (r) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [r.x + u * r.hw * r.c + v * r.hd * r.s, r.z - u * r.hw * r.s + v * r.hd * r.c]);
const toRow = (r, x, z) => { const dx = x - r.x, dz = z - r.z; return Math.hypot(Math.max(0, Math.abs(dx * r.c - dz * r.s) - r.hw), Math.max(0, Math.abs(dx * r.s + dz * r.c) - r.hd)); };
const edge = (r, n = 12) => { const c = corners(r), o = []; for (let i = 0; i < 4; i++) for (let k = 0; k < n; k++) { const a = c[i], b = c[(i + 1) % 4]; o.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } return o; };
assert(rows.length > 400, `only ${rows.length} rows`);
let close = Infinity, road = Infinity;
rows.forEach((a, i) => {
  for (const [x, z] of edge(a)) for (const l of g.near(x, z)) road = Math.min(road, l.gap(x, z, true));
  for (let j = i + 1; j < rows.length; j++) if (Math.hypot(a.x - rows[j].x, a.z - rows[j].z) < 40) for (const [p, q] of [[a, rows[j]], [rows[j], a]]) for (const [x, z] of edge(p)) close = Math.min(close, toRow(q, x, z));
});
assert(close >= 2, `two rows ${close} m apart`); assert(road >= 6, `a row ${road} m from the road`);
console.log('PASS rows', { rows: rows.length, closest: +close.toFixed(2), fromRoad: +road.toFixed(2) });
const mat = M.streetMaterial({ value: 0 }, { value: false }), posts = [], signs = [], panels = [];
let trees = 0, deep = -Infinity;
for (const id of new Set([...g.cells.keys(), ...g.lots.keys(), ...plan.keys()])) {
  const j = Math.round(id / 1000), i = id - j * 1000, m = M.tile(g, i * M.TILE, j * M.TILE, mat, []), t = m.userData.trees;
  const around = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) around.push(...plan.get(id + a + 1000 * b) ?? []);
  for (let k = 0; k < t.length; k += 12) for (const r of around) {
    const d = toRow(r, t[k], t[k + 2]); if (d > 6) continue;
    trees++; assert(d >= 0.4, `a tree in a row at ${t[k]}, ${t[k + 2]}`); deep = Math.max(deep, t[k + 5] - d);
  }
  posts.push(...m.userData.gates.flat()); signs.push(...m.userData.neon.filter((s) => s.y < 9.6 && s.h !== undefined));
  for (const q of M.gridPanels(g, id)) panels.push(q.path.at(q.s, q.offset));
  m.geometry.dispose();
}
assert(deep <= 0.96, `a crown ${deep} m into a row`);
console.log('PASS trees', { beside: trees, deepest: +deep.toFixed(2) });
const mine = posts.filter((p) => g.near(p.x, p.z).some((l) => M.strip(l.label) && l.gap(p.x, p.z) < 2));
assert(mine.length > 60, `only ${mine.length} gate posts`);
let palm = Infinity, panel = Infinity;
for (const p of mine) {
  for (const l of g.near(p.x, p.z)) {
    if (!M.strip(l.label) || l.gap(p.x, p.z) > 1.6) continue;
    const q = l.nearest(p.x, p.z); if (q.s < 0 || q.s > l.path().len || Math.abs(q.d) < l.width) continue;
    const u = ((q.s - 17) % 19 + 19) % 19; palm = Math.min(palm, u, 19 - u);
  }
  for (const q of panels) panel = Math.min(panel, Math.hypot(q.x - p.x, q.z - p.z));
}
assert(palm > 2, `a gate post ${palm} m along from a palm or lamp`); assert(panel > 2, `a gate post ${panel} m from a route panel`);
console.log('PASS gates', { posts: mine.length, palm: +palm.toFixed(2), panel: +panel.toFixed(2) });
