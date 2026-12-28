// The Schefller's rooftop deck, proved in Node (no browser): you can get everywhere you should and nowhere you should
// not, the water's floors are where the plan puts them, every seat can be reached, the triangles fit the roof's
// budget, building goes in small steps, and everything is given back on release.
//   node tests/schefller-roof.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { readFileSync } from 'node:fs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
// three's canvas textures ask for a document; nothing here is drawn
const ctx = new Proxy({}, { get: (_t, k) => (k === 'createImageData' || k === 'getImageData' ? (w, h) => ({ data: new Uint8ClampedArray((w || 1) * (h || 1) * 4), width: w, height: h }) : k === 'measureText' ? () => ({ width: 10 }) : /Gradient|Pattern/.test(String(k)) ? () => ({ addColorStop() {} }) : () => undefined), set: () => true });
class HTMLCanvasElement { width = 1; height = 1; getContext() { return ctx; } }
globalThis.HTMLCanvasElement = HTMLCanvasElement;
globalThis.document = { createElement: () => new HTMLCanvasElement() };
const entry = `export * as plan from './src/onfoot/schefller/roof/plan'; export { makeRoof, HIDDEN_ON_ROOF } from './src/onfoot/schefller/roof'; export { roofKey } from './src/onfoot/schefller/roof/key';
  export { LIFT, STAIR_A, STAIR_B, ROOF_Y } from './src/onfoot/schefller/levels'; export * as THREE from 'three';`;
const out = await build({ stdin: { contents: entry, resolveDir: ROOT, loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error', loader: { '.webp': 'dataurl', '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl' }, define: { 'import.meta.env': '{}' } });
const M = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].contents).toString('base64'));
const { plan: P, THREE, ROOF_Y } = M;

const mats = new Proxy({}, { get: (t, k) => (t[k] ??= new THREE.MeshStandardMaterial({ name: String(k) })) });
const roof = (quality, day = 6, hour = 20) => M.makeRoof({ scene: new THREE.Scene(), mats, quality: () => quality, sun: new THREE.DirectionalLight(), hemi: new THREE.HemisphereLight(), clock: () => ({ day, hour }), key: () => null });
const R = roof('low'), G = R.level.grid, near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);

test('the pools are as deep as the plan says, and the Overlook as high', () => {
  near(G.height(-17, -110), ROOF_Y - 1.2); near(G.height(-16, -129), ROOF_Y - 0.25); near(G.height(-1, -118), ROOF_Y - 0.9); near(G.height(-30, -110), ROOF_Y + 4.8); near(G.height(5, -99), ROOF_Y);
  near(P.wade(-17, -110), 1.1); near(P.wade(5, -99), 0);
  assert.ok(P.POOL.z1 - P.POOL.z0 === 25 && P.POOL_WIDE.x1 - P.POOL.x0 === 7.5 && P.POOL_WIDE.z1 - P.POOL_WIDE.z0 === 7);
});
test('no step under your feet is a jolt: neighbouring free cells differ by a stair\'s slope at most', () => {
  let worst = 0, at = null;
  for (let j = 0; j < G.nz; j++) for (let i = 0; i < G.nx; i++) {
    const x = G.cx(i), z = G.cz(j); if (!G.isFree(x, z)) continue;
    for (const [dx, dz] of [[0.5, 0], [0, 0.5]]) if (G.isFree(x + dx, z + dz)) { const d = Math.abs(G.height(x, z) - G.height(x + dx, z + dz)); if (d > worst) { worst = d; at = [x, z, dx, dz]; } }
  }
  assert.ok(worst <= 0.5, `${worst.toFixed(2)} m at ${at}`);
});
const door = [-4.6, -99.2];                                              // where the lift lets you out
test('from the lift you can walk to every part of the deck, into both pools, up to the Overlook and to every seat', () => {
  const spots = { pool: [-17, -110], wide: [-13.4, -122.5], shelf: [-16.4, -127.5], jacuzzi: [-1.4, -118], overlook: [-30, -115], view: [-26.7, -100.2], lawn: [-28, -128], bar: [-18.4, -133.4], turf: [8, -118], cabana: [-11, -98], east: [13.2, -110], stairA: [-0.4, -97], stairB: [-2, -134.4], lift: [-4.6, -96.8] };
  for (const [n, [x, z]] of Object.entries(spots)) { const p = G.path(...door, x, z), e = p?.at(-1); assert.ok(e && Math.hypot(e[0] - x, e[1] - z) < 0.8, `${n}: no way there (${e})`); }
  for (const s of R.seats) { const p = G.path(...door, s.ax, s.az), e = p?.at(-1); assert.ok(e && Math.hypot(e[0] - s.ax, e[1] - s.az) < 0.6, `seat ${s.id} (${s.at}) at ${s.x}, ${s.z}: stand ${s.ax}, ${s.az}, got ${e}`); }
});
test('you cannot walk off the edge, into the gym, or over the pool\'s deep side', () => {
  for (let i = 0; i < G.nx; i++) for (let j = 0; j < G.nz; j++) if (G.isFree(G.cx(i), G.cz(j))) assert.ok(G.cx(i) > -34 && G.cx(i) < 14 && G.cz(j) > -139 && G.cz(j) < -91);
  for (const [x, z] of [[-14, -110], [-12.5, -122], [-17, -101], [-26, -114], [0.4, -118]]) assert.ok(!G.isFree(x, z), `${x}, ${z}`);
});
test('the doors stand where the lift and the stairs open (levels.ts)', () => {
  const d = P.DOORS; near(d.lift.x0, M.LIFT.dx0); near(d.lift.x1, M.LIFT.dx1); near(d.lift.z, M.LIFT.door);
  for (const [a, b] of [[d.stairA, M.STAIR_A], [d.stairB, M.STAIR_B]]) { near(a.x0, b.dx0); near(a.x1, b.dx1); near(a.z, b.door); }
});
test('ids and seats are the roof\'s own', () => { const ids = new Set(R.seats.map((s) => s.id)); assert.equal(ids.size, R.seats.length); assert.ok(Math.min(...ids) >= 9000); });
test('sitting down keeps the floor you stood on: in the jacuzzi you are on its bench with your eyes over the water, everywhere else above the deck', () => {
  const EYE = 0.68;                                                      // lot57/player.ts: a seated head over its seat
  const src = readFileSync(path.join(ROOT, 'src/onfoot/lot57/player.ts'), 'utf8'); assert.ok(src.includes('this.seat.y + 0.68'));
  const over = (s) => P.floorAt(s.ax, s.az) + s.y;
  const soak = R.seats.filter((s) => s.at === 'jacuzzi'); assert.equal(soak.length, 7);
  for (const s of soak) near(over(s), -P.JACUZZI.benchDepth);
  for (const s of R.seats) assert.ok(over(s) + EYE > P.WATER + 0.2, `seat ${s.id} (${s.at}): eyes at ${(over(s) + EYE).toFixed(2)}`);
  for (const s of R.seats) if (s.at !== 'jacuzzi') assert.ok(over(s) >= 0.05 && over(s) < 0.9, `seat ${s.id} (${s.at}) is ${over(s).toFixed(2)} over the deck`);
});

for (const [q, calls, tris] of [['low', 26, 60e3], ['hd', 28, 130e3]]) test(`${q}: the deck itself is under ${calls} calls and ${tris / 1e3}k triangles, built in small steps`, () => {
  const r = roof(q); let steps = 0, worst = 0;
  for (const it = r.level.prepare(); ;) { const t = performance.now(), n = it.next(); worst = Math.max(worst, performance.now() - t); steps++; if (n.done) break; }
  r.level.enter('5');
  let c = 0, t = 0, bytes = 0; const seen = new Set(), list = {};
  r.group.traverse((m) => { if (!m.isMesh) return; const g = m.geometry, n = (g.index?.count ?? g.attributes.position.count) / 3 * (m.count ?? 1); c++; t += n; list[m.name] = Math.round(n); if (!seen.has(g)) { seen.add(g); for (const a of [...Object.values(g.attributes), g.index]) if (a) bytes += a.array.byteLength; } for (const a of ['position', 'normal']) for (const v of g.attributes[a]?.array ?? []) if (!Number.isFinite(v)) assert.fail(m.name + ' has a bad number'); });
  console.log(`  ${q}: ${c} calls, ${Math.round(t)} triangles, ${(bytes / 1048576).toFixed(1)} MB of buffers, ${steps} steps, the longest ${worst.toFixed(0)} ms`, list);
  assert.ok(c <= calls && t <= tris, `${c} calls, ${t} triangles`);
  if (q === 'low') assert.ok(bytes < 9 * 1048576, 'buffers over 9 MB');
  // the match: tagged on every frame, and never called what it is not
  r.update(1); r.update(5); const s = r.stats().screen; assert.ok(s.frames > 0 && s.missingTag === 0 && s.liveWord === 0);
  let gone = 0; r.group.traverse((m) => m.geometry?.addEventListener('dispose', () => gone++)); const held = r.stats().held;
  r.level.leave('5'); r.level.release();
  assert.equal(r.group.children.length, 0); assert.ok(gone >= c - 2, `${gone} of ${c} given back`); assert.ok(held > 0 && r.stats().held === 0 && r.stats().built === null && !r.group.parent);
  // and it can be built again
  for (const it = r.level.prepare(); it && !it.next().done;); assert.equal(r.stats().built, q);
});
for (const q of ['low', 'hd']) test(`${q}: every triangle of the painted things has an area and a normal (2026-12-27: the mural palm's upright leaf had neither; one pixel of it came out 0 / 0 and Ultra's bloom made a black block of it)`, () => {
  const d = roof(q); for (const it = d.level.prepare(); !it.next().done;); const g = d.group.getObjectByName('roof-paint').geometry, p = g.attributes.position, n = g.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), bad = [], tot = g.index?.count ?? p.count;
  for (let k = 0; k < tot; k += 3) {
    const [i, j, l] = [0, 1, 2].map((e) => g.index ? g.index.getX(k + e) : k + e); a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, j).sub(a); c.fromBufferAttribute(p, l).sub(a);
    if (b.cross(c).length() / 2 < 1e-9 || [i, j, l].some((v) => !(Math.hypot(n.array[v * 3], n.array[v * 3 + 1], n.array[v * 3 + 2]) > 0))) bad.push(k / 3);
  }
  // the white block's mural looks south (+z): a triangle of it turned to the wall isn't drawn (four leaves ended cut off square until v119)
  let away = 0, front = 0; for (let k = 0; k < tot; k += 3) { const v = [0, 1, 2].map((e) => new THREE.Vector3().fromBufferAttribute(p, g.index ? g.index.getX(k + e) : k + e)); if (v.every((t) => t.z > P.MURAL.z1 + 0.003 && t.z < P.MURAL.z1 + 0.04 && t.x > P.MURAL.x0 && t.x < P.MURAL.x1)) (v[1].sub(v[0]).cross(v[2].sub(v[0])).z > 0) ? front++ : away++; }
  assert.ok(front > 60 && away === 0, `${away} of the mural's ${front + away} triangles face the wall`);
  assert.equal(bad.length, 0, `${bad.length} of ${tot / 3} triangles, the first ${bad.slice(0, 5)}`); d.level.release();
});
test('the key: whoever holds it comes up, and anyone else is told what it takes', () => {
  const asked = []; assert.equal(M.roofKey((id) => { asked.push(id); return true; }), null); assert.deepEqual(asked, ['rooftop_key']); assert.match(M.roofKey(() => false), /Rooftop Key/);
});
