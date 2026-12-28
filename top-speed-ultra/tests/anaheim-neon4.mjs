// node tests/anaheim-neon4.mjs
// Anaheim neon pass 4, step 1 (owner-refs/briefs/anaheim-neon-pass4-2026-12-21.md): the people and the shade trees. No
// browser. The whole district is built tile by tile (StreetMesh.tile) and checked:
//  - Blocks.verge asks for the exact pinned places, with a second digest outside the venue work (below). From that
//    list, every tree planted is one of them, and the ones left out are exactly those whose trunk is in a building's wall
//    or, since the canyon (2026-12-22), inside one of the tall walls built along the main streets (counted apart);
//  - on Vega & Vinnie's tile and the venues' grounds only the trees that were already there, none new;
//  - a tree's shape, worked out as the shader places it (Trees.ts treeApply): no leaf lower than 2.55 m, nothing past
//    3.7 m of the trunk, a crown well over the trunk's top, a dark inside and lit tips, a trunk that splits, every crown
//    clear of every paved width; nothing of it in the tile's own batch;
//  - the leaves: one texture, 256 px, two bytes a texel, gaps in it, and as much leaf in every smaller level (far trees
//    neither thin out nor fill in);
//  - the busiest window fits both meshes, nothing left out; sorting by distance writes into the same buffers;
//  - every sign and lamp kept with a tree or a person is a real one of the tile, where it stands and in its colour;
//  - the people: feet on the walk, codes in range, the wardrobe as varied as a street (few pairs alike in a window),
//    shoes darker than the sleeves, the palettes hold the blocky cast's own colours, and the figure costs what pass 3's did, within a tenth or so.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const result = await build({
  stdin: { contents: `export {District} from './src/game/anaheim/District';
    export {tile, streetMaterial} from './src/game/anaheim/StreetMesh';
    export {TILE} from './src/game/anaheim/StreetGraph';
    export {pavedGap} from './src/game/anaheim/KitRules';
    export {outlineOf} from './src/game/anaheim/Footprints';
    export {artOf} from './src/game/anaheim/Neon';
    export {venueNear} from './src/game/anaheim/TowerPlan';
    export {CLAUDINA} from './src/game/anaheim/Claudina';
    export * from './src/game/anaheim/Trees';
    export {K} from './src/game/anaheim/Kit';
    export {crowdGeometry, PALETTE} from './src/game/anaheim/Crowd';
    export {LOOKS} from './src/onfoot/blocky/spec';`, resolveDir: process.cwd() },
  format: 'esm', platform: 'node', bundle: true, write: false, define: { 'import.meta.env': '{}' }, logLevel: 'silent',
  plugins: [{ name: 'raw', setup(b) {
    b.onLoad({ filter: /drive\.json$/ }, async ({ path }) => ({ contents: await readFile(path, 'utf8'), loader: 'text' }));
    // (the places as Blocks.verge asks for them, before any is left out)
    b.onLoad({ filter: /anaheim\/Blocks\.ts$/ }, async ({ path }) => {
      const s = await readFile(path, 'utf8'), head = 'export function shadeTree(b:Batch,x:number,z:number,h:number,n:number) {';
      assert(s.includes(head), 'Blocks.shadeTree has another signature');
      // (v99 keeps the trees out of the view of The Schefller's name: they are recorded where they would have stood)
      const view = 'if (inSignView(pt.x-LOT57.x,pt.z-LOT57.z)) return;';
      assert(s.includes(view), 'Blocks.verge keeps the sign view clear another way');
      return { contents: s.replace(head, head + '\n  (globalThis as any).__trees?.push([x,z,h,n]);')
        .replace(view, 'if (inSignView(pt.x-LOT57.x,pt.z-LOT57.z)) { (globalThis as any).__trees?.push([pt.x,pt.z,h,n,1]); return; }'), loader: 'ts' };
    });
  } }],
});
const N = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64'));
const S = N.TREE_STRIDE, city = new N.District(), G = city.graph, mat = N.streetMaterial({ value: 0 }, { value: false });
const ids = [...new Set([...G.cells.keys(), ...G.lots.keys()])].sort((a, b) => a - b);
// (2026-12-22, the ten long streets, PR #60: pinned again on the larger map, 5,259 places before. Of those, half have a
// tree within 6 cm on the new map and 95 in 100 within 18 cm, the redrawn lane edges; the rest of the 8,672 are the new streets'.)
// (2026-12-22: 8,672 until then. Six went, none moved: five on East Orangewood Avenue when the evening's trial was joined
// (8ea042daa), one by Via Kona Drive when a street that turns back on itself found its own leg (Link.nearest, add4c0a9e))
// (2026-12-22, neon pass 4 joined: the list names the trees left out for The Schefller's sign too, nine now that its view
// is longer. The other 8,662 were compared one by one with v101's: none moved, none new.)
// 2026-12-25. 7c1672d6 had 8,671 requests (41c55de87234637f), nine in
// the sign view. Re-pin the full list after the curb moves, as for #60.
// Beyond a 40 m taper plus a bed and sidewalk, all 8,286 original positions,
// heights and seeds must also match the separate digest from 7c1672d6.
const PASS3_TREES = 8655, PASS3_DIGEST = '8505b8a7faa81902ed934561e63ffce0d2a173f53082181a3c8600f4cd08f8db';
const unchanged = createHash('sha256');
let outside = 0;
const SIGN_VIEW_TREES = 7;   // (of those, left out for The Schefller's name, v99)
const PASS3_VENUE = 9, PASS3_CLAUDINA = 10;

// whether a place is inside a building as it is drawn (its measured outline, or its fitted rectangle where it has none),
// or within `pad` metres of its wall
function inside(x, z, pad = 0) {
  if (pad) { for (let k = 0; k < 16; k++) if (inside(x + pad * Math.cos(k * Math.PI / 8), z + pad * Math.sin(k * Math.PI / 8))) return true; }
  const i0 = Math.floor(x / N.TILE), j0 = Math.floor(z / N.TILE);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const l of G.lots.get(i0 + i + 1000 * (j0 + j)) ?? []) {
    const [X, Z, W, D, , A] = l, dx = x - X / 10, dz = z - Z / 10, c = Math.cos(A / 1000), s = -Math.sin(A / 1000), o = N.outlineOf(l);
    if (!o) { if (Math.abs(dx * c - dz * s) < W / 20 && Math.abs(dx * s + dz * c) < D / 20) return true; continue; }
    let on = false;
    for (let p = 0, q = o.length - 2; p < o.length; q = p, p += 2) if ((o[p + 1] > z) !== (o[q + 1] > z) && x < (o[q] - o[p]) * (z - o[p + 1]) / (o[q + 1] - o[p + 1]) + o[p]) on = !on;
    if (on) return true;
  }
  return false;
}

// ------------------------------------------------------------------------------------------------ the tree as drawn
// the shader's placement (treeApply) of every vertex at rest, for a tree this tall and wide; the cards by their corners'
// furthest reach whichever way they turn to the eye
const [near, far] = N.treeGeometries();
const hash = (n) => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); };
function placed(geo, T, R, seed) {
  const a = geo.attributes, { half, mid, fork } = N.crownOf(T), out = { low: Infinity, wide: 0, top: 0, light: [Infinity, 0], wood: 0 };
  for (let i = 0; i < a.position.count; i++) {
    const [px, py, pz] = [a.position.getX(i), a.position.getY(i), a.position.getZ(i)], id = a.aTree.getZ(i), size = a.aCard.getZ(i), k = id > 0.5 ? 1 : 0;
    const jig = [hash(seed * 91 + id * 1.7), hash(seed * 57 + id * 2.3), hash(seed * 33 + id * 3.1)].map((v, j) => (v - 0.5) * [0.26, 0.24, 0.26][j] * k);
    const x = a.aTree.getX(i) < 0.5 ? px * T * 0.2 : (px + jig[0]) * R, y = a.aTree.getX(i) < 0.5 ? py * fork : mid + (py + jig[1]) * half, z = a.aTree.getX(i) < 0.5 ? pz * T * 0.2 : (pz + jig[2]) * R;
    if (size > 0.01) {
      // (the spray fills its card out to about 0.80 of the way to the corner circle: the texture's own reach, below)
      const r = size * 0.5 * (0.62 + 0.055 * T) * LEAF_REACH + 0.07;
      out.low = Math.min(out.low, y - r); out.top = Math.max(out.top, y + r); out.wide = Math.max(out.wide, Math.hypot(x, z) + r);
      out.light = [Math.min(out.light[0], a.aTree.getY(i)), Math.max(out.light[1], a.aTree.getY(i))];
    } else out.wood++;
  }
  return out;
}
// ---- the leaves
const levels = N.leafLevels();
assert.equal(levels[0].width, 256); assert.equal(levels.length, 9);
assert(levels.every((l, k) => l.width === 256 >> k && l.data.length === 2 * l.width * l.height));
const share = (l) => { let n = 0; for (let i = 0; i < l.data.length; i += 2) if (l.data[i] > 127) n++; return n / (l.width * l.height); };
const shares = levels.slice(0, 6).map(share);
console.log('leaf share by level', shares.map((v) => +v.toFixed(3)), 'bytes', levels.reduce((s, l) => s + l.data.length, 0));
assert(shares[0] > 0.22 && shares[0] < 0.55, 'a spray of leaves with the sky between them');
assert(shares.every((v) => Math.abs(v - shares[0]) < 0.05), 'the smaller levels keep the share of leaf');
let LEAF_REACH = 0;   // in half card sides, from the middle
for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) if (levels[0].data[2 * (y * 256 + x)] > 127) LEAF_REACH = Math.max(LEAF_REACH, Math.hypot(x - 127.5, y - 127.5) / 128);
for (const l of levels) for (let i = 0; i < l.width; i++) if (l.width > 16) for (const p of [i, (l.width - 1) * l.width + i, i * l.width, i * l.width + l.width - 1]) assert(l.data[2 * p] < 128, 'a leaf cut off at the edge of the texture');
const tones = []; for (let i = 0; i < levels[0].data.length; i += 2) if (levels[0].data[i] > 200) tones.push(levels[0].data[i + 1]);
tones.sort((a, b) => a - b);
assert(tones[Math.floor(tones.length * 0.9)] > 2 * tones[Math.floor(tones.length * 0.1)], 'light leaves over dark ones');
console.log('PASS leaves');

// ---- the shape, over the heights and the seeds there are
const tris = [near, far].map((g) => g.index.count / 3);
console.log('triangles a tree', { near: tris[0], far: tris[1] }, 'reach of a spray', +LEAF_REACH.toFixed(2));
assert(tris[0] <= 400 && tris[1] <= 90, `triangles ${tris}`);
let low = Infinity, wide = 0;
for (const g of [near, far]) for (let n = 0; n < 60; n++) {
  const h = 4.2 + (n % 5) * 0.6, T = h + 1.9, p = placed(g, T, 2.45 * (0.92 + 0.14 * (n / 59)), hash(n * 3.7));
  assert(p.top > h + 1.4, 'the crown stands over the trunk'); assert(p.light[1] > 2 * p.light[0], 'dark inside, lit tips');
  low = Math.min(low, p.low); wide = Math.max(wide, p.wide);
}
console.log('lowest leaf (m)', +low.toFixed(2), 'widest crown (m from the trunk)', +wide.toFixed(2));
assert(low >= 2.55, `low foliage ${low}`); assert(wide < 3.7, `beyond the verge ${wide}`);
{ // the trunk splits: at least three limbs leave the fork (rings of the crown whose cluster is their own)
  const a = near.attributes, limbs = new Set();
  for (let i = 0; i < a.position.count; i++) if (a.aCard.getZ(i) < 0.01 && a.aTree.getX(i) > 0.5) limbs.add(a.aTree.getZ(i));
  assert(limbs.size >= 3, 'a trunk that splits');
}
console.log('PASS shape');

// ------------------------------------------------------------------------------------------------ the district
const digest = createHash('sha256'), per = new Map(), PEOPLE_Y = -0.046;
let hidden = 0, asked = 0, planted = 0, left = 0, walled = 0, venue = 0, claudina = 0, clear = Infinity, signed = 0, lamped = 0, people = 0, edged = 0, lit = 0;
const fails = [], fail = (m) => { if (fails.length < 20) fails.push(m); };
// how light a colour is; a shoe is drawn at 0.62 of its own, a sleeve at about 0.85 (Crowd.ts)
const luma = (h) => [[16, 0.2126], [8, 0.7152], [0, 0.0722]].reduce((v, [s, k]) => v + k * ((h >> s & 255) / 255) ** 2.2, 0);
const outfits = new Map();
for (const id of ids) {
  const j = Math.round(id / 1000), i = id - j * 1000;
  globalThis.__trees = [];
  const mesh = N.tile(G, i * N.TILE, j * N.TILE, mat, []), want = globalThis.__trees, got = mesh.userData.trees, signs = mesh.userData.neon;
  mesh.geometry.dispose();
  asked += want.length;
  for (const t of want) {
    const row = t.slice(0, 4).map((v) => v.toFixed(3)).join(',') + ';';
    digest.update(row);
    const [x, z] = t;
    if (!G.near(x, z).some(r => {
      if (!r.boulevard) return false;
      const q = r.nearest(x, z);
      return Math.hypot(q.d, Math.max(0, -q.s, q.s - r.path().len)) <= 60;
    })) {
      unchanged.update(row);
      outside++;
    }
  }
  hidden += want.filter((t) => t[4]).length;
  const places = new Map(want.filter((t) => !t[4]).map((t) => [Math.fround(t[0]) + ',' + Math.fround(t[1]), t]));
  assert.equal(places.size, want.filter((t) => !t[4]).length, 'two trees in one place');
  const at = [];
  for (let k = 0; k < got.length; k += S) {
    const [x, y, z, , T, R, seed, hue, a, b, l] = got.subarray(k, k + S), w = places.get(x + ',' + z);
    assert(w, `a tree of its own at ${x}, ${z}`); places.delete(x + ',' + z); at.push([x, z]); planted++;
    assert(Math.abs(T - w[2] - 1.9) < 1e-3 && R >= 1.35 && R < 2.7 && y < 0 && y > -0.2 && seed >= 0 && seed < 1 && hue >= 0 && hue <= 2, 'a tree out of range');
    if (inside(x, z)) fail(`a tree in a building at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    const gap = N.pavedGap(G, x, z) - wide * R / 2.6; clear = Math.min(clear, gap);
    if (gap < 1) fail(`a crown ${gap.toFixed(1)} m off a paved width at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    if (N.venueNear(x, z, 0)) venue++;
    if (id === N.CLAUDINA) claudina++;
    // its signs and its lamp are real ones
    for (const code of [a, b]) if (code) {
      const v = code - 1, sx = x + Math.floor(v / 8) % 256 * 0.25 - 32, sz = z + Math.floor(v / 2048) % 256 * 0.25 - 32, sy = Math.floor(v / 524288) * 0.75;
      const hit = signs.find((s) => Math.abs(s.x - sx) < 0.13 && Math.abs(s.z - sz) < 0.13 && sy > s.y - s.t / 2 - 0.4 && sy < s.y + s.t / 2 + 0.4 && N.signIndex(N.artOf(s.cell).colour) === v % 8);
      if (!hit) fail(`a tree at ${x.toFixed(1)}, ${z.toFixed(1)} lit by a sign that is not there`);
      signed++;
    }
    if (l) lamped++;
  }
  const boxes = mesh.userData.kit[0], walls = [];
  for (let r = 0, m = boxes.n[0]; r < m; r++) if (boxes.i[r * 4] === N.K.BLOCK) walls.push(boxes.m.subarray(r * 16, r * 16 + 16));
  const inWall = (x, z) => walls.some((m) => { const dx = x - m[12], dz = z - m[14]; return Math.abs(dx * m[0] + dz * m[2]) / (m[0] ** 2 + m[2] ** 2) < 0.5 && Math.abs(dx * m[8] + dz * m[10]) / (m[8] ** 2 + m[10] ** 2) < 0.5; });
  for (const [, t] of places) { if (inWall(t[0], t[1])) { walled++; continue; } left++; if (!inside(t[0], t[1], 0.42)) fail(`a tree left out in the open at ${t[0].toFixed(1)}, ${t[1].toFixed(1)}`); }
  // ---- the people
  const f = mesh.userData.kit[2], n = f.n[0] + f.n[1] + f.n[2], mine = [];
  for (let r = 0; r < n; r++) {
    const M = f.m.subarray(r * 16, r * 16 + 16), I = f.i.subarray(r * 4, r * 4 + 4), D = f.c.subarray(r * 3, r * 3 + 3), bit = (v, at, m) => Math.floor(v / at) % m;
    people++;
    if (Math.abs(M[13] - PEOPLE_Y) > 1e-4) fail('a person off the walk');
    for (const v of [...D, I[0], I[3]]) assert(Number.isInteger(v) && v >= 0 && v < 2 ** 24, `a code that a float cannot hold: ${v}`);
    assert(bit(D[0], 8, 8) <= 6 && bit(D[0], 64, 4) <= 2 && bit(D[0], 65536, 16) < N.PALETTE.bottom.length && I[0] % 8 <= 4, 'a wardrobe out of range');
    if (luma(N.PALETTE.shoe[bit(D[0], 1048576, 8)]) * 0.62 >= luma(N.PALETTE.top[bit(I[0], 512, 16)]) * 0.85) fail('shoes lighter than the sleeves');
    const s = Math.hypot(M[8], M[10]), sin = M[8] / s, cos = M[10] / s;
    for (const code of [D[1], D[2]]) if (code) {
      const v = code - 1, al = bit(v, 8, 256) * 0.25 - 16, ac = bit(v, 2048, 128) * 0.25 - 16, sx = M[12] + sin * al + cos * ac, sz = M[14] + cos * al - sin * ac;
      if (!signs.some((q) => Math.hypot(q.x - sx, q.z - sz) < 0.2 && N.signIndex(N.artOf(q.cell).colour) === v % 8)) fail(`a person at ${M[12].toFixed(1)}, ${M[14].toFixed(1)} edged by a sign that is not there`);
      edged++;
    }
    if (I[3]) lit++;
    mine.push(D[0] + '/' + (I[0] - I[0] % 64));
  }
  outfits.set(id, mine); per.set(id, at);
}
const sum = digest.digest('hex');
assert.equal(outside, 8286);
assert.equal(unchanged.digest('hex'), 'de65e988a346f82d8cf47dd909a20b4bd56606755ac6469a406c8cb715bd6657');
console.log('shade trees: asked for', asked, 'kept out of the sign view', hidden, 'planted', planted, 'left out in buildings', left, 'inside the canyon walls', walled, 'digest', sum);
console.log('on the venues\' grounds', venue, 'on Vega & Vinnie\'s tile', claudina, '| crown to paved width at least', +clear.toFixed(2), 'm | signs kept', signed, 'lamps', lamped);
assert.equal(asked, PASS3_TREES); assert.equal(sum, PASS3_DIGEST, 'the shade trees\' places have moved');
assert.equal(hidden, SIGN_VIEW_TREES, 'trees kept out of the view of The Schefller\'s name'); assert.equal(planted + left + hidden + walled, asked); assert(walled < 3900, `${walled} trees inside walls`); assert(left < asked * 0.04, `${left} trees left out`);
assert(venue <= PASS3_VENUE && claudina <= PASS3_CLAUDINA, 'more trees at the venues than there were');
if (fails.length) { console.log(fails.join('\n')); assert.fail(`${fails.length}+ failures`); }
console.log('PASS places, signs and lamps');

// ---- the busiest window, and the sort
let most = 0, closest = 0, hot = null;
for (const id of ids) {
  const j = Math.round(id / 1000), i = id - j * 1000, all = [];
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) all.push(...per.get(i + a + 1000 * (j + b)) ?? []);
  if (all.length > most) { most = all.length; hot = [i, j]; }
  const reach = N.TREE_NEAR + N.TREE_STEP + 1;
  for (const [x, z] of per.get(id) ?? []) { let n = 0; for (const [a, b] of all) if (Math.hypot(a - x, b - z) < reach) n++; closest = Math.max(closest, n); }
}
console.log('busiest window: trees', most, 'within the close version\'s reach of one place', closest, 'capacities', N.TREE_CAP);
assert(most <= N.TREE_CAP[1] && closest <= N.TREE_CAP[0]);
{
  const trees = new N.Trees({ night: { value: 1 }, look: { retro: { value: 0 }, clock: { value: 0 }, motion: { value: 0 }, rain: { value: 0 }, dusk: { value: 1 } } });
  const list = []; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const m = N.tile(G, (hot[0] + a) * N.TILE, (hot[1] + b) * N.TILE, mat, []); list.push(m.userData.trees); m.geometry.dispose(); }
  const x = (hot[0] + 0.5) * N.TILE, z = (hot[1] + 0.5) * N.TILE, arrays = [trees.near, trees.far].map((m) => m.geometry.attributes.aI0.data.array);
  for (let k = 0; k < 60; k++) {
    const ex = x + 3 * k - 90, ez = z + 40 * Math.sin(k);
    trees.place(list, ex, ez, true);
    const [n, f] = trees.visible, d = (m, i) => Math.hypot(m.geometry.attributes.aI0.data.array[i * S] - ex, m.geometry.attributes.aI0.data.array[i * S + 2] - ez);
    for (let i = 0; i < n; i++) assert(d(trees.near, i) < N.TREE_NEAR + N.TREE_STEP + 1.01);
    for (let i = 0; i < f; i++) assert(d(trees.far, i) > N.TREE_NEAR - N.TREE_BAND - N.TREE_STEP - 1.01);
    assert.equal(trees.stats.dropped, 0); assert(n + f >= most, 'a tree between the two versions');
    assert.equal(trees.near.geometry.instanceCount, n); assert.equal(trees.far.geometry.instanceCount, f);
  }
  trees.place(list, x, z, false);
  assert.deepEqual(trees.visible, [0, most], 'every tree in one draw on the other looks'); assert.equal(trees.near.visible, false);
  assert([trees.near, trees.far].every((m, k) => m.geometry.attributes.aI0.data.array === arrays[k]), 'a new buffer on a sort');
  console.log('PASS capacity and sort, bytes', trees.bytes);
  trees.dispose();
}

// ---- the figure and the wardrobe
const fig = N.crowdGeometry(), figTris = fig.index.count / 3;
let alike = 0, window = 0;
for (const id of ids) {
  const j = Math.round(id / 1000), i = id - j * 1000, all = [];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) all.push(...outfits.get(i + a + 1000 * (j + b)) ?? []);
  if (all.length > window) { window = all.length; alike = all.length - new Set(all).size; }
}
console.log('people', people, 'edged by', edged, 'signs, under a lamp', lit, '| busiest 3x3', window, 'dressed alike', alike, '| triangles a person', figTris);
assert(people >= 6000 && edged > people * 0.4 && lit > people * 0.5);
assert(alike <= window * 0.05, 'a street of clones'); assert(figTris <= 212, `triangles ${figTris}`);
assert(fig.index.array.every((v) => v < fig.attributes.position.count));
const close = (hex, list) => Math.min(...list.map((h) => Math.max(...[16, 8, 0].map((s) => Math.abs(((hex >> s) & 255) - ((h >> s) & 255))))));
for (const [k, n] of Object.entries({ skin: 8, hair: 8, inner: 8, shoe: 8, top: 16, bottom: 16 })) assert(N.PALETTE[k].length <= n, `${k}: ${N.PALETTE[k].length} colours, the record holds ${n}`);
for (const [id, L] of Object.entries(N.LOOKS)) {
  const P = N.PALETTE;
  for (const [what, hex, list] of [['skin', L.skin, P.skin], ['hair', L.hair.color, P.hair], ['top', L.outer?.color ?? L.top.color, P.top], ['legs', L.bottom?.color ?? L.skirt, [...P.bottom, ...P.top]], ['shoes', L.shoes.color, P.shoe]])
    assert(close(hex, list) <= 28, `${id}'s ${what} ${hex.toString(16)} is not in the street's palette (off by ${close(hex, list)})`);
}
console.log('PASS people');
city.dispose();
console.log('PASS anaheim-neon4');
