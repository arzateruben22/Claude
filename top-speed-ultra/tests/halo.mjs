// The OC Halo's body (owner-refs/briefs/prize-cars-2026-12-21.md): its parts, its size inside the donor's, budgets, doors,
// lamps and hover. Geometry only: no browser, no build.
//   node tests/halo.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';

const any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'data' ? new Uint8ClampedArray(4) : any), set: () => true, apply: () => any });
const ctx = (c) => new Proxy({}, { get: (_t, k) => (k === 'canvas' ? c : k === 'getImageData' || k === 'createImageData' ? (_x, _y, w, h) => ({ data: new Uint8ClampedArray((w || c.width) * (h || c.height) * 4), width: w, height: h }) : k === 'measureText' ? () => ({ width: 10 }) : () => any), set: () => true });
globalThis.document = { createElement: () => { const c = { width: 1, height: 1, style: {} }; c.getContext = () => ctx(c); return c; }, createElementNS: () => ({ style: {} }), getElementById: () => null, documentElement: { style: {} }, addEventListener() {}, querySelector: () => null };
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.window ??= globalThis;

const { outputFiles } = await build({
  stdin: { contents: `export * from './src/ultra/halo'; export * as B from './src/ultra/halo-body'; export { LEVELS } from './src/ultra/halo-mats';
    export { SPAWN_SIDE, SPAWN_BACK } from './src/onfoot/engine/lot-arrival'; export { Box3, Vector3 } from 'three';`, resolveDir: process.cwd() },
  bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'error', loader: { '.webp': 'empty', '.png': 'empty', '.jpg': 'empty', '.m4a': 'empty', '.mp3': 'empty', '.css': 'empty', '.html': 'empty', '.glb': 'empty', '.woff2': 'empty' },
  define: { 'import.meta.env': '{}', __IOS_APP__: 'false', __PRIVATE_GARAGE__: 'true' },
});
const M = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
const meshes = (root) => { const l = []; root.traverse((o) => { if (!o.isMesh) return; for (let p = o; p; p = p.parent) if (!p.visible) return; l.push(o); }); return l; };
const tris = (l) => l.reduce((n, m) => n + m.geometry.index.count / 3, 0);
const box = (h) => { const b = new M.Box3(); h.group.updateMatrixWorld(true); for (const m of meshes(h.group)) if (m.name !== 'halo-pool') b.expandByObject(m); return b; };
const near = (h, at, r) => { const v = new M.Vector3(), a = new M.Vector3(...at); let n = 0; h.group.updateMatrixWorld(true); for (const m of meshes(h.group)) if (m.name === 'trim') { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) if (v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).distanceTo(a) < r) n++; } return n; };

test('the parts: paint, glass, lamps, seats, dash, yoke, mirrors, plate, four lifts; no wheel; finite everywhere', () => {
  for (const high of [true, false]) {
    const h = M.buildHalo(high), l = meshes(h.group), names = new Set(l.map((m) => m.name)), at = high ? 'high' : 'phone';
    for (const k of ['paint', 'glass', 'trim', 'ring', 'slow', 'head', 'tail', 'lift', 'halo-pool']) assert.ok(names.has(k), `${at}: no ${k}`);
    for (const k of ['tyre', 'disc', 'rim']) assert.ok(!names.has(k), `${at}: a ${k} on a car with no wheels`);
    for (const m of l) for (const a of Object.values(m.geometry.attributes)) assert.ok(a.array.every(Number.isFinite), `${at} ${m.name}`);
    for (const s of [-1, 1]) { assert.ok(near(h, [s * .37, .5, .25], .32) > 60, `${at}: a seat each side`); assert.ok(near(h, [s * 1.02, .93, -.7], .16) > 20, `${at}: a mirror each side`); }
    assert.ok(near(h, [0, M.B.PLATE.y, M.B.PLATE.z], .3) > 20, `${at}: the plate's recess`);
    h.dispose();
  }
});
test("size: inside the Vela E's own body to a few centimetres, mirrors apart; on its skids when parked", () => {
  for (const high of [true, false]) {
    const h = M.buildHalo(high), b = box(h), paint = new M.Box3(); for (const m of meshes(h.group)) if (m.name === 'paint') paint.expandByObject(m);
    assert.ok(paint.max.x <= 1.02 && paint.min.x >= -1.02, `half width ${paint.max.x}`); assert.ok(b.max.x <= 1.12, `mirrors ${b.max.x}`);
    assert.ok(b.min.z >= -2.4 && b.max.z <= 2.4, `length ${b.min.z} ${b.max.z}`); assert.ok(b.max.y <= 1.35, `roof ${b.max.y}`); assert.ok(b.min.y >= .12, `floats: ${b.min.y}`);
    h.dispose(); const p = M.buildHalo(high, false, true), y = box(p).min.y; assert.ok(Math.abs(y) < .01, `parked on its skids: ${y}`); p.dispose();
  }
});
test('budgets: high 90 to 150 thousand triangles, phone 45 thousand and 18 draw calls at most', () => {
  for (const [name, high, drive, parked] of [['showroom', true], ['drive', true, true], ['showroom', false], ['drive', false, true], ['parked', false, false, true]]) {
    const h = M.buildHalo(high, !!drive, !!parked); if (drive) h.lamps(true, 1, true, 0); const l = meshes(h.group), n = tris(l);
    console.log(`  ${high ? 'high' : 'phone'} ${name}: ${n} triangles, ${l.length} draw calls${drive ? ' (braking, signalling and reversing)' : ''}`);
    if (high) assert.ok(n >= 90000 && n <= 150000, `${name} ${n}`); else assert.ok(n <= 45000 && l.length <= 18, `${name} ${n} ${l.length}`);
    h.dispose();
  }
});
test("doors: the driver's leaf never inside the body, clear of a person at the walking spawn, rising as it opens", () => {
  const h = M.buildHalo(true, false, true), c = h.door.clearance(); assert.equal(c.inside, 0); assert.equal(c.mirrorInside, 0);
  let d = 9; for (let i = 0; i <= 20; i++) for (const p of h.door.surfaceAt(i / 20)) d = Math.min(d, Math.hypot(p.x + M.SPAWN_SIDE, p.z - M.SPAWN_BACK));
  console.log(`  nearest to the person: ${d.toFixed(3)} m`); assert.ok(d >= .35, `${d}`);
  h.door.set(1); assert.ok(h.door.state().rise > .03, 'the leaf drops'); h.dispose();
});
test('lamps: dark when parked, each level brighter than the last, signals hidden until lit', () => {
  const peak = (h, k) => { let m = 0; h.group.traverse((o) => { if (o.name === k) m = Math.max(m, ...o.material.color.toArray()); }); return m; }, seen = (h, k) => meshes(h.group).some((m) => m.name === k);
  for (const high of [true, false]) {
    const h = M.buildHalo(high); let last = -1;
    for (const l of ['off', 'parked', 'low', 'high']) { h.light(l); const p = peak(h, 'head'); assert.ok(p > last || (l === 'parked' && p >= last), `${l} ${p} ${last}`); last = p; }
    h.light('low'); h.lamps(false, 0, false, 0); for (const k of ['sigL', 'sigR', 'reverse']) assert.ok(!seen(h, k), `${k} lit at rest`);
    const t = peak(h, 'tail'); h.lamps(true, 0, false, 0); assert.ok(peak(h, 'tail') > t, 'the brake lamp'); h.lamps(false, 0, true, 0); assert.ok(seen(h, 'reverse'));
    h.dispose(); const p = M.buildHalo(high, false, true); for (const k of ['ring', 'slow', 'head', 'tail', 'lift']) assert.ok(peak(p, k) <= .35, `parked ${k} ${peak(p, k)}`); p.dispose();
  }
});
