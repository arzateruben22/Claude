// node tests/anaheim-frontage.mjs
// Anaheim neon pass 4, steps 2 and 3 (owner-refs/briefs/anaheim-neon-pass4-2026-12-21.md). No browser. The whole district
// is built tile by tile (StreetMesh.tile) and checked:
//  - the fronts (Frontage.ts): LED hoardings, shelters, stalls and lit blocks are on the streets, only on named streets,
//    never on a venue's road; every slot planned on a corridor or a street has its fronts clear of every building, of
//    every driveway (3 m more than its mouth), of the parking aisles, 1.5 m off every paved width, 14 m off the venues;
//  - the kinds this step adds stand where no driver coming out of a driveway looks: none within the mouth + 1.5 m;
//  - nothing of it stands in the strip THE SCHEFLLER's name is read across, and from no lane of Orangewood within 420 m
//    does a front or a lit block stand on the line to the big R;
//  - what the wet street's mirror draws of a tile (Shine.shineOf): only upright faces above the ground, its arrays 20
//    bytes a corner, and the busiest window fits the one preallocated buffer.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';

const result = await build({
  stdin: { contents: `export {District} from './src/game/anaheim/District';
    export {tile, streetMaterial, Batch} from './src/game/anaheim/StreetMesh';
    export {TILE} from './src/game/anaheim/StreetGraph';
    export {K, F_BLOCK} from './src/game/anaheim/Kit';
    export {pavedGap, inBuilding} from './src/game/anaheim/KitRules';
    export {planFrontage, settledWalls, wallRect, meet, signGround, FRONT, DEEP} from './src/game/anaheim/Frontage';
    export {drivewayAt} from './src/game/anaheim/Forecourts';
    export {shineOf, SHINE_CAP} from './src/game/anaheim/Shine';
    export {isVenueRoad} from './src/game/venue-names';
    export {venueNear} from './src/game/anaheim/TowerPlan';
    export {R_SIGN, SIGN_VIEW, inSignView} from './src/onfoot/schefller/plan';
    export {CLAUDINA} from './src/game/anaheim/Claudina';`, resolveDir: process.cwd() },
  format: 'esm', platform: 'node', bundle: true, write: false, define: { 'import.meta.env': '{}' }, logLevel: 'silent',
  plugins: [{ name: 'raw', setup(b) { b.onLoad({ filter: /drive\.json$/ }, async ({ path }) => ({ contents: await readFile(path, 'utf8'), loader: 'text' })); } }],
});
const N = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64'));
const city = new N.District(), G = city.graph, mat = N.streetMaterial({ value: 0 }, { value: false });
const ids = [...new Set([...G.cells.keys(), ...G.lots.keys()])];
const NEW = [N.K.LED, N.K.BLOCK, N.K.GLASS], kinds = {}, faces = new Map(), fails = [];
const fail = (m) => { if (fails.length < 20) fails.push(m); };
const roofAt = (x, z) => { let top = 0; const i0 = Math.floor(x / N.TILE), j0 = Math.floor(z / N.TILE);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const l of G.lots.get(i0 + a + 1000 * (j0 + b)) ?? []) {
    const c = Math.cos(-l[5] / 1000), s = Math.sin(-l[5] / 1000), dx = x - l[0] / 10, dz = z - l[1] / 10;
    if (Math.abs(dx * c - dz * s) < l[2] / 20 + 1 && Math.abs(dx * s + dz * c) < l[3] / 20 + 1) top = Math.max(top, Math.max(4, l[4] / 10));
  } return top || Infinity; };
// (the canyon: no wall through another, across tiles, at corners and on bends; its foot in no building, on no driveway)
const WALL = new Map(), cellOf = (r) => Math.floor(r.x / 40) + 10000 * Math.floor(r.z / 40), canyon = [];
for (const id of ids) for (const [k, f] of N.settledWalls(G, id)) {
  const r = N.wallRect(f.road, f.side, f.s, f.wall.air, f.wall.deep); r.key = k; r.f = f; canyon.push(r);
  assert(f.runs.every(([a, b]) => a >= f.wall.air[0] - 0.01 && b <= f.wall.air[1] + 0.01), 'a shop floor beyond its wall');
  const c = cellOf(r); if (!WALL.has(c)) WALL.set(c, []); WALL.get(c).push(r);
}
for (const r of canyon) {
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const o of WALL.get(cellOf(r) + a + 10000 * b) ?? [])
    if (o.key < r.key && N.meet(r, o, 0.2)) fail(`a wall through another at ${r.x.toFixed(1)}, ${r.z.toFixed(1)}`);
  for (const [a, b] of r.f.runs) for (let d = a; d <= b + 1e-6; d += (b - a) / 6) for (let o = 0; o <= r.f.wall.deep + 0.01; o += r.f.wall.deep / 4) {
    const q = r.f.road.path().at(r.f.s + d, r.f.side * (r.f.road.width + N.FRONT + o));
    if (N.inBuilding(G, q.x, q.z, 0)) fail(`a wall's shops in a building at ${q.x.toFixed(1)}, ${q.z.toFixed(1)}`);
    if (N.drivewayAt(q.x, q.z, 0.5)) fail(`a wall's shops on a driveway at ${q.x.toFixed(1)}, ${q.z.toFixed(1)}`);
  }
}
console.log('canyon walls', canyon.length); assert(canyon.length > 7000, 'the canyon has gaps');
const LOT = { x: -5100, z: -8350 }, solids = [];
let slots = 0, near = Infinity, blockNear = Infinity, metres = 0, small = 0;
const streets = new Set();
for (const id of ids) {
  const j = Math.round(id / 1000), i = id - j * 1000;
  const plan = N.planFrontage(new N.Batch(), G, id);
  if (id === N.CLAUDINA) assert.equal(plan.size, 0, 'a front on Vega & Vinnie\'s tile');
  for (const { road, side, s, runs } of plan.values()) {
    slots++; streets.add(road.label);
    assert(road.label && !N.isVenueRoad(road.label) && !road.arrival && !road.departure, 'a front on a road that is no named street');
    for (const [a, b] of runs) {
      metres += b - a; if (b - a < 4) small++;
      for (let d = a; d <= b + 1e-6; d += (b - a) / 6) for (const o of [N.FRONT, N.FRONT + N.DEEP]) {
        const q = road.path().at(s + d, side * (road.width + o)), g = N.pavedGap(G, q.x, q.z);
        near = Math.min(near, g);
        if (g < 1) fail(`a front ${g.toFixed(2)} m off a paved width at ${q.x.toFixed(1)}, ${q.z.toFixed(1)}`);
        if (N.inBuilding(G, q.x, q.z, 0)) fail(`a front in a building at ${q.x.toFixed(1)}, ${q.z.toFixed(1)}`);
        if (N.drivewayAt(q.x, q.z, 1.5)) fail(`a front in a driveway's sight at ${q.x.toFixed(1)}, ${q.z.toFixed(1)}`);
        if (N.venueNear(q.x, q.z, 14)) fail(`a front at a venue at ${q.x.toFixed(1)}, ${q.z.toFixed(1)}`);
      }
    }
  }
  const mesh = N.tile(G, i * N.TILE, j * N.TILE, mat, []), k = mesh.userData.kit[N.F_BLOCK], n = k.n[0] + k.n[1] + k.n[2];
  // (no wall's signs without its house behind them)
  const houses = []; for (let r = 0; r < k.n[0]; r++) if (k.i[r * 4] === N.K.BLOCK) houses.push([k.m[r * 16 + 12], k.m[r * 16 + 14]]);
  for (const f of plan.values()) if (f.wall) { const r = N.wallRect(f.road, f.side, f.s, f.wall.air, f.wall.deep); if (!houses.some(([x, z]) => Math.hypot(x - r.x, z - r.z) < 2)) fail(`a wall without its house at ${r.x.toFixed(1)}, ${r.z.toFixed(1)}`); }
  for (let r = 0; r < n; r++) {
    const kind = k.i[r * 4];
    if (!NEW.includes(kind)) continue;
    kinds[kind] = (kinds[kind] ?? 0) + 1;
    const m = k.m.subarray(r * 16, r * 16 + 16);
    if (N.signGround(m[12], m[14])) fail(`kind ${kind} on the big signs' ground at ${m[12].toFixed(1)}, ${m[14].toFixed(1)}`);
    if (N.inSignView(m[12] - LOT.x, m[14] - LOT.z)) fail(`kind ${kind} in front of The Schefller's name`);
    if (Math.hypot(m[12] - LOT.x - N.R_SIGN.x, m[14] - LOT.z - N.R_SIGN.z) < 460) solids.push(Array.from(m));
    for (const [a, b] of [[0, 0], [-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) {
      const x = m[12] + a * m[0] + b * m[8], z = m[14] + a * m[2] + b * m[10];
      const g = N.pavedGap(G, x, z); if (kind === N.K.BLOCK) blockNear = Math.min(blockNear, g);
      if (m[13] - m[5] / 2 < 5.5 && N.drivewayAt(x, z, 0.5)) fail(`kind ${kind} on a driveway at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      // (the canyon: an old low house may grow storeys on its own roof; then the block's foot is that roof, never lower)
      if (kind === N.K.BLOCK && N.inBuilding(G, x, z, 0) && m[13] - m[5] / 2 < roofAt(x, z) - 0.61) fail(`a lit block in a building at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    }
  }
  const sh = N.shineOf(mesh.geometry);
  assert(sh.pos.length === sh.n * 12 && sh.col.length === sh.n * 16 && sh.pav.length === sh.n * 8);
  for (let q = 0; q < sh.n; q++) if (Math.max(sh.pos[q * 12 + 1], sh.pos[q * 12 + 4], sh.pos[q * 12 + 7], sh.pos[q * 12 + 10]) < 0.3) fail('the ground in the mirror\'s faces');
  faces.set(id, sh.n);
  mesh.geometry.dispose();
}
{ // the lines from Orangewood's lanes to the R (its foot, middle and top, both ends of the letter)
  const t = N.R_SIGN.bearing * Math.PI / 180, seen = new Set(); let lines = 0, cut = 0;
  const hit = (m, a, b) => {   // does the segment a-b meet the upright box m?
    const w = Math.hypot(m[0], m[2]), d = Math.hypot(m[8], m[10]), loc = (p) => { const x = p[0] - m[12], z = p[2] - m[14]; return [(x * m[0] + z * m[2]) / w / w, (p[1] - m[13]) / m[5], (x * m[8] + z * m[10]) / d / d]; };
    const A = loc(a), B = loc(b); let lo = 0, hi = 1;
    for (let k = 0; k < 3; k++) { const v = B[k] - A[k]; if (Math.abs(v) < 1e-9) { if (Math.abs(A[k]) > 0.5) return false; continue; } const p = (-0.5 - A[k]) / v, q = (0.5 - A[k]) / v; lo = Math.max(lo, Math.min(p, q)); hi = Math.min(hi, Math.max(p, q)); }
    return lo < hi;
  };
  for (const rs of G.cells.values()) for (const r of rs) {
    if (seen.has(r) || !/Orangewood/.test(r.label)) continue; seen.add(r);
    const p = r.path();
    for (let s = 0; s <= p.len; s += 8) for (const o of [-r.width * 0.5, 0, r.width * 0.5]) {
      const q = p.at(s, o); if (Math.hypot(q.x - LOT.x - N.R_SIGN.x, q.z - LOT.z - N.R_SIGN.z) > 420) continue;
      for (const y of [9, 22, 38]) for (const u of [-17, 0, 17]) {
        const to = [LOT.x + N.R_SIGN.x - Math.cos(t) * u, y, LOT.z + N.R_SIGN.z - Math.sin(t) * u]; lines++;
        if (solids.some((m) => hit(m, [q.x, 1.6, q.z], to))) cut++;
      }
    }
  }
  console.log('lines from Orangewood to the big R', lines, 'cut by a front', cut, '| fronts within 460 m of it', solids.length);
  assert(lines > 1000 && solids.length > 50, 'the R\'s surroundings were not looked at'); assert.equal(cut, 0, 'a front in front of the big R');
}
let most = 0;
for (const id of ids) {
  const j = Math.round(id / 1000), i = id - j * 1000; let n = 0;
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) n += faces.get(i + a + 1000 * (j + b)) ?? 0;
  most = Math.max(most, n);
}
console.log('slots with fronts', slots, 'on', streets.size, 'streets,', Math.round(metres), 'm of front | closest to a paved width', +near.toFixed(2), 'm, a lit block', +blockNear.toFixed(2), 'm');
console.log('LED', kinds[N.K.LED], 'lit blocks', kinds[N.K.BLOCK], 'shelters', kinds[N.K.GLASS]);
console.log('mirror faces in the busiest 5x5 window', most, 'cap', N.SHINE_CAP);
assert(slots > 400 && NEW.every((k) => kinds[k] > 50), 'the streets are not lined');
assert.equal(small, 0, 'a front shorter than 4 m');
if (fails.length) { console.log(fails.join('\n')); assert.fail(`${fails.length}+ failures`); }
assert(most <= N.SHINE_CAP, 'the mirror\'s faces overflow');
city.dispose();
console.log('PASS anaheim-frontage');
process.exit(0);
