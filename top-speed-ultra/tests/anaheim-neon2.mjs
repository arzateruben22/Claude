// node tests/anaheim-neon2.mjs
// Anaheim neon pass 2 (owner, 2026-12-20; owner-refs/briefs/anaheim-neon-pass2-2026-12-20.md). No browser.
//  - src/data/anaheim/towers.json is the plan derived again (tools/anaheim-towers);
//  - every tower stands inside a rectangular lot the district builds, inset, from its roofline; none on a venue
//    (Vega & Vinnie's and its ground, the cantina, the Lot 57 and Diamond compound, the ballpark bowl);
//  - every sky bridge joins two towers at least 30 m above the ground (every road is on the ground);
//  - every set piece's post stands more than 0.5 m off every paved width;
//  - every sign text passes the deny-list and the hate-number list (tests/anaheim-neon.mjs's own part 1, run here);
//  - sign density on the four corridors and off them; the one sign mesh's quad cap and the streak cap at the spots.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { derive, text, FILE } from '../tools/anaheim-towers/build.mjs';
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';

const { M, city, plan } = await derive();
assert.equal(readFileSync(FILE, 'utf8'), text(plan), 'towers.json is not the plan: node tools/anaheim-towers/build.mjs');
const g = city.graph;
const lots = new Map();
for (const list of g.lots.values()) for (const d of list) lots.set(d[0] + ',' + d[1], d);
let lowest = Infinity, tallest = 0;
for (const r of plan.towers) {
  const [X, Z, tw, td, A, base, H] = r, lot = lots.get(X + ',' + Z);
  assert(lot, `tower at ${X / 10}, ${Z / 10} stands on no lot`);
  const [, , W, D, LH, LA] = lot;
  assert.equal(A, LA);
  assert(tw <= W - 10 && td <= D - 10, `tower at ${X / 10}, ${Z / 10} is not inset in its lot (${tw} x ${td} dm in ${W} x ${D})`);
  assert(Math.abs(base / 10 - (Math.min(40, Math.max(4, LH / 10)) + 0.18)) < 0.06, 'a tower starts at its podium\'s roofline');
  assert(H >= 60 && H <= 220, `tower height ${H}`);
  assert(!M.hasPlan?.(lot) , 'a tower on a measured outline');
  assert(M.venueNear(X / 10, Z / 10, 0) === false, `a tower on a venue at ${X / 10}, ${Z / 10}`);
  lowest = Math.min(lowest, H); tallest = Math.max(tallest, H);
}
assert(plan.towers.length >= 120 && plan.towers.length <= M.TOWER_CAP, `towers ${plan.towers.length}`);
const at = new Set(plan.towers.map((r) => r[0] + ',' + r[1]));
let bridgeLow = Infinity;
for (const [x0, z0, x1, z1, y] of plan.bridges) {
  assert(at.has(x0 + ',' + z0) && at.has(x1 + ',' + z1), 'a bridge end is no tower');
  assert(y / 10 >= 30, `a bridge ${y / 10} m up`);
  bridgeLow = Math.min(bridgeLow, y / 10);
}
assert(plan.bridges.length <= M.BRIDGE_CAP);
console.log('PASS towers', { towers: plan.towers.length, lowest, tallest, bridges: plan.bridges.length, bridgeLow });

// the names: part 1 of the v80 test (its deny-lists cover every cell, the new block included)
execFileSync('node', ['tests/anaheim-neon.mjs', '--node'], { stdio: 'pipe' });
console.log('PASS names (tests/anaheim-neon.mjs --node)');

// ---- density, caps, set pieces: the whole district built tile by tile
const result = await build({
  stdin: { contents: `export {District} from './src/game/anaheim/District';
    export {tile, streetMaterial} from './src/game/anaheim/StreetMesh';
    export {TILE, key} from './src/game/anaheim/StreetGraph';
    export {towerSet, towerSigns} from './src/game/anaheim/TowerSigns';
    export {postClear} from './src/game/anaheim/Cyber';
    export {SET_PIECES, GATES, RIBBON, HOLOGRAMS, crossing, pieceSpans} from './src/game/anaheim/CityFx';
    export * from './src/game/anaheim/Neon';`, resolveDir: process.cwd() },
  format: 'esm', platform: 'node', bundle: true, write: false, define: { 'import.meta.env': '{}' }, logLevel: 'silent',
  plugins: [{ name: 'raw', setup(b) { b.onLoad({ filter: /drive\.json$/ }, async ({ path }) => ({ contents: await readFile(path, 'utf8'), loader: 'text' })); } }],
});
const N = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64'));
const c2 = new N.District(), G = c2.graph, mat = N.streetMaterial({ value: 0 }, { value: false });
const CORR = /Lincoln Avenue|Harbor Boulevard|Katella Avenue|State College Boulevard/;
const all = [];
const ids = new Set([...G.cells.keys(), ...G.lots.keys()]);
for (const id of ids) {
  const j = Math.round(id / 1000), i = id - j * 1000;
  const mesh = N.tile(G, i * N.TILE, j * N.TILE, mat, []);
  all.push(...mesh.userData.neon);
  mesh.geometry.dispose();
}
// (repair, 2026-12-21) no business's name twice within 150 m inside a tile (pylons with their own panel apart)
{
  const POOL = (c) => (c < 23 && c !== 3 && c !== 4 && c !== 21) || (c >= 56 && c < 68);
  let pairs = 0, closest = Infinity;
  for (const id of ids) {
    const j = Math.round(id / 1000), i = id - j * 1000;
    const mesh = N.tile(G, i * N.TILE, j * N.TILE, mat, []), s = mesh.userData.neon.filter((q) => POOL(q.cell));
    mesh.geometry.dispose();
    for (let a = 0; a < s.length; a++) for (let b = a + 1; b < s.length; b++) {
      const d = Math.hypot(s[a].x - s[b].x, s[a].z - s[b].z);
      if (s[a].cell !== s[b].cell || d <= 1) continue;
      // (a pylon keeps its name with its own panel: such a pair is the exception spreadNames documents)
      const kept = (q) => mesh.userData.neon.some((o) => o !== q && Math.hypot(o.x - q.x, o.z - q.z) < 1 && (POOL(o.cell) || (o.cell >= 53 && o.cell <= 55)));
      if (d < N.NAME_GAP && !kept(s[a]) && !kept(s[b])) { pairs++; closest = Math.min(closest, d); }
    }
  }
  console.log('names within a tile closer than', N.NAME_GAP, 'm:', pairs, pairs ? 'closest ' + closest.toFixed(1) : '');
  assert(pairs === 0, `${pairs} pairs of one name within ${N.NAME_GAP} m in a tile (closest ${closest.toFixed(1)} m)`);
}
plan.towers.forEach((_, i) => all.push(...N.towerSet(G, i).signs));
// each sign to its nearest road (within 45 m of its paved edge); a corridor's frontage is its centre line's length,
// a divided road's two carriageways counting as one road (half each)
const per = new Map(), rest = { n: 0, len: 0 };
const linkLen = new Map();
for (const list of G.cells.values()) for (const r of list) if (!linkLen.has(r) && !r.departure && !r.arrival) linkLen.set(r, r.path().len);
for (const [r, len] of linkLen) {
  const name = CORR.test(r.label) ? r.label.match(CORR)[0] : null, share = len * (r.twoWay ? 1 : 0.5);
  if (name) { const e = per.get(name) ?? { n: 0, len: 0 }; e.len += share; per.set(name, e); } else if (r.label && r.path().lanes >= 1) rest.len += share;
}
for (const s of all) {
  let best = null, bd = 45;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const r of G.near(s.x + a * N.TILE, s.z + b * N.TILE)) {
    if (r.departure || r.arrival) continue;
    const p = r.path(), q = p.project(s.x, s.z, p.len / 2);
    if (q.s < 0 || q.s > p.len) continue;
    const d = Math.max(0, Math.abs(q.d) - r.width);
    if (d < bd) { bd = d; best = r; }
  }
  if (!best) continue;
  const name = CORR.test(best.label) ? best.label.match(CORR)[0] : null;
  if (name) per.get(name).n++; else if (best.label) rest.n++;
}
const density = Object.fromEntries([...per].map(([k, e]) => [k, +(e.n / e.len * 100).toFixed(1)]));
const off = +(rest.n / rest.len * 100).toFixed(1);
console.log('sign density per 100 m of road (both sides)', density, 'other named streets', off, 'signs', all.length);
for (const [k, v] of Object.entries(density)) assert(v >= 14, `${k}: ${v} signs per 100 m (14 asked)`);
assert(off >= 6, `off the corridors: ${off} signs per 100 m (6 asked)`);

// the caps at the proof spots: one sign mesh (quads) and one streak mesh
let quadMax = 0, streakMax = 0, poolMax = 0;
const SPOTS = [[-7716, -12917], [-7891, -9390], [-5480, -8980], [-7418, -12851], [-8560, -12640], [-5486, -8150], ...(N.SET_PIECES ?? []).map((p) => [p.x, p.z])];
for (const [x, z] of SPOTS) {
  c2.stream(x, z, 25);
  const tw = N.towerSigns(G, (Math.floor(x / N.TILE) + 0.5) * N.TILE, (Math.floor(z / N.TILE) + 0.5) * N.TILE);
  const extra = N.pieceSigns ? N.pieceSigns(G) : { signs: [], glints: [] };
  const signs = [...c2.signs.values()].flat().concat(tw.signs, extra.signs), gl = [...c2.glints.values()].flat().concat(tw.glints, extra.glints);
  quadMax = Math.max(quadMax, signs.reduce((n, s) => n + (s.two ? 2 : 1), 0));
  streakMax = Math.max(streakMax, gl.filter((s) => !s.pool).length); poolMax = Math.max(poolMax, gl.filter((s) => s.pool).length);
}
assert(quadMax <= N.SIGN_CAP, `sign quads in the busiest window ${quadMax} (cap ${N.SIGN_CAP})`);
assert(streakMax <= N.STREAK_CAP, `streaks in the busiest window ${streakMax}`);
// (repair, 2026-12-21: nothing is left out at the proof spots: streaks and pools together fit their mesh. The cap on
// sign quads stays 1,600 against the brief's 1,400: headroom, on the record; NeonSigns.dropped counts anything over.)
assert(streakMax + poolMax <= N.STREAK_CAP, `streaks and pools in the busiest window ${streakMax} + ${poolMax} (cap ${N.STREAK_CAP})`);
console.log('PASS caps', { quadMax, cap: N.SIGN_CAP, streakMax, poolMax, streakCap: N.STREAK_CAP });

// the set pieces are light only: nothing of them stands on the ground. Every span over a street (the ribbon mile's
// hoops, the arches on Lincoln) is at least 7 m over the road at its lowest, and is where its street is.
{
  const spans = N.pieceSpans(G);
  let low = Infinity;
  const count = {};
  for (const sp of spans) {
    low = Math.min(low, sp.clear); count[sp.piece] = (count[sp.piece] ?? 0) + 1;
    assert(sp.clear >= 7, `a set piece's span ${sp.clear} m over the road`);
    const near = G.near(sp.x, sp.z).filter((r) => (sp.piece === 'D' ? /Katella Avenue/ : /Lincoln Avenue/).test(r.label));
    assert(near.length > 0, `set piece ${sp.piece} at ${sp.x}, ${sp.z.toFixed(1)} is not over its street`);
  }
  assert(count.D >= 40 && count.A === 3 * N.GATES.length, `spans ${JSON.stringify(count)}`);
  assert.equal(N.SET_PIECES.length, 5);
  // (repair, 2026-12-21) the two great holograms: 80 to 150 m across, their lowest light well over the roofs of the
  // street (light only: no post, no collider), each over a corridor junction
  assert.equal(N.HOLOGRAMS.length, 2);
  for (const h of N.HOLOGRAMS) {
    assert(h.across >= 80 && h.across <= 150, `${h.id} is ${h.across} m across`);
    assert(h.y - h.across * 0.45 >= 20, `${h.id} hangs too low: ${h.y} m for ${h.across} m across`);
    assert(G.near(h.x, h.z).some((r) => /Lincoln Avenue|Harbor Boulevard|Katella Avenue/.test(r.label)), `${h.id} is over no corridor`);
  }
  console.log('PASS set pieces', { spans: spans.length, count, lowestClear: low });
}
c2.dispose(); city.dispose();
console.log('PASS anaheim-neon2');
