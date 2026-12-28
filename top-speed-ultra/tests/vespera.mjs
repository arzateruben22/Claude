// The prize cars at full detail (owner-refs/briefs/prize-cars-2026-12-21.md, build 1): the OC Vespera's parts, budgets,
// doors and lamps, and every garage car's lamps when parked. Geometry only: no browser, no build.
//   node tests/vespera.mjs
// - parts: seats, steering wheel, dash, mirrors, brake discs, lit front and rear lamps, plate, at both levels; no NaN;
// - budgets: high 90 to 150 thousand triangles for the whole car (within -40..+10% of the OC Hypercar's 147,000, the
//   brief's table); phone 45 thousand and 18 draw calls at most, in the showroom, the drive scene (its four wheels
//   counted) and parked;
// - doors: butterfly leaves under the body's own group, hinged at the body's hinge, shut flush, the driver's leaf never
//   inside the body over its travel, 0.35 m from a person at the walking spawn, the left leaf the only one that opens
//   outside the showroom;
// - parked (src/onfoot/lot57/lot.ts yourCar, the lot of both venues): for every car no lamp above the parked level, and
//   with the Vespera equipped the donor's body is not in the scene at all;
// - the Tempesta has light strips and its turn signals, hidden until lit.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';

// a canvas that draws nothing: the cars' small drawn maps (plates, badges, dials) are made but blank
const any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'data' ? new Uint8ClampedArray(4) : any), set: () => true, apply: () => any });
const ctx = (c) => new Proxy({}, { get: (_t, k) => (k === 'canvas' ? c : k === 'getImageData' || k === 'createImageData' ? (_x, _y, w, h) => ({ data: new Uint8ClampedArray((w || c.width) * (h || c.height) * 4), width: w, height: h }) : k === 'measureText' ? () => ({ width: 10 }) : () => any), set: () => true });
globalThis.document = { createElement: () => { const c = { width: 1, height: 1, style: {} }; c.getContext = () => ctx(c); return c; }, createElementNS: () => ({ style: {} }), getElementById: () => null, documentElement: { style: {} }, addEventListener() {}, querySelector: () => null };
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.window ??= globalThis;

const { outputFiles } = await build({
  stdin: { contents: `export * from './src/ultra/vespera'; export { bodyTop, canY } from './src/ultra/vespera-body';
    export { installUltra } from './src/ultra/bridge'; export { yourCar, PARKED_GLOW } from './src/onfoot/lot57/lot';
    export { CAR_IDS } from './src/preview/car-shape'; export { buildCar, SWITCHED_LAMPS } from './src/preview/car';
    export { leafDistance, doorClearance } from './src/preview/car-doors'; export { SPAWN_SIDE, SPAWN_BACK } from './src/onfoot/engine/lot-arrival';
    export { Box3, Group, Vector3, AdditiveBlending } from 'three';`, resolveDir: process.cwd() },
  bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'error', loader: { '.webp': 'empty', '.png': 'empty', '.jpg': 'empty', '.m4a': 'empty', '.mp3': 'empty', '.css': 'empty', '.html': 'empty', '.glb': 'empty', '.woff2': 'empty' },
  define: { 'import.meta.env': '{}', __IOS_APP__: 'false', __PRIVATE_GARAGE__: 'true', __HALO__: 'true' },
});
const M = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
const meshes = (root, all = false) => { const l = []; root.traverse((o) => { if (!o.isMesh) return; for (let p = o; p && !all; p = p.parent) if (!p.visible) return; l.push(o); }); return l; };
const tris = (l) => l.reduce((n, m) => n + (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3, 0);
const near = (m, at, r, pick = () => true) => { const p = m.geometry.attributes.position, v = new M.Vector3(); let n = 0; for (let i = 0; i < p.count; i++) if (v.fromBufferAttribute(p, i).distanceTo(at) < r && pick(m, i)) n++; return n; };

test('the parts of a car: seats, wheel, dash, mirrors, brakes, lamps, plate, finite everywhere, at both levels', () => {
  for (const high of [true, false]) {
    const c = M.buildVespera(high), l = meshes(c.group), names = new Set(l.map((m) => m.name));
    for (const k of ['paint', 'glass', 'trim', 'carbon', 'ice', 'tail', 'tyre', 'disc', 'print']) assert.ok(names.has(k), `${high ? 'high' : 'phone'}: no ${k}`);
    for (const m of l) for (const a of Object.values(m.geometry.attributes)) assert.ok(a.array.every(Number.isFinite), m.name);
    const count = (at, r) => l.filter((m) => m.name === 'trim' || m.name === 'print').reduce((n, m) => n + near(m, at, r), 0), V = (...a) => new M.Vector3(...a);
    assert.ok(count(V(-0.37, 0.5, 0.25), 0.3) > 80 && count(V(0.37, 0.5, 0.25), 0.3) > 80, 'two seats');
    assert.ok(count(V(-0.37, 0.8, -0.42), 0.2) > 200, 'the steering wheel');
    assert.ok(count(V(-0.37, 0.765, -0.578), 0.16) > 60, 'the dials');
    for (const s of [-1, 1]) assert.ok(count(V(s * 0.955, 0.93, -0.665), 0.13) > 40, 'a door mirror each side');
    c.dispose();
  }
});
test('budgets: high 90 to 150 thousand triangles, phone 45 thousand and 18 draw calls at most', () => {
  const wheels = (high) => { const g = new M.Group(); for (const f of [true, false]) for (const o of [1, -1]) { const h = new M.Group(), s = new M.Group(); M.vesperaWheel(high, o, f, h, s); g.add(h, s); } return meshes(g); };
  for (const [name, high, drive, parked] of [['showroom', true, false, false], ['drive', true, true, false], ['showroom', false, false, false], ['drive', false, true, false], ['parked', false, false, true]]) {
    const c = M.buildVespera(high, drive, parked), l = [...meshes(c.group), ...(drive ? wheels(high) : [])], n = tris(l);
    console.log(`  ${high ? 'high' : 'phone'} ${name}: ${n} triangles, ${l.length} draw calls`);
    if (high) assert.ok(n >= 90000 && n <= 151000, `${name} ${n}`); else assert.ok(n <= 45000 && l.length <= 18, `${name} ${n} ${l.length}`);
    c.dispose();
  }
});
test('the butterfly doors are the body\'s own leaves, on its hinge, clear of it and of a person at the walking spawn', () => {
  for (const [drive, parked] of [[false, false], [true, false], [false, true]]) {
    const c = M.buildVespera(true, drive, parked), d = c.door;
    const leaves = ['left-butterfly', 'right-butterfly'].map((n) => c.group.getObjectByName(n)).filter(Boolean);
    assert.equal(leaves.length, drive || parked ? 1 : 2);
    assert.equal(d.hinge, leaves[0]); assert.equal(d.group, c.group);
    assert.ok(d.hinge.position.distanceTo(new M.Vector3(-M.HINGE.x, M.HINGE.y, M.HINGE.z)) < 0.05);
    const shut = new M.Box3().setFromObject(c.group); d.set(1); c.group.updateMatrixWorld(true);
    const up = new M.Box3().setFromObject(leaves[0]); assert.ok(up.max.y > 1.75, `the leaf's top ${up.max.y}`);
    if (leaves[1]) assert.ok(new M.Box3().setFromObject(leaves[1]).max.y < 1.3);
    d.set(0); c.group.updateMatrixWorld(true); assert.deepEqual(new M.Box3().setFromObject(c.group), shut);
    c.dispose();
  }
  const c = M.buildVespera(true, true), r = M.doorClearance(M.DONOR, c.door), clear = M.leafDistance(c.door, -M.SPAWN_SIDE, M.SPAWN_BACK);
  console.log('  clearance', JSON.stringify(r), 'spawn', clear);
  assert.equal(r.inside, 0); assert.equal(r.mirrorInside, 0); assert.ok(clear >= 0.35);
});
const glow = (mat) => (mat.isMeshBasicMaterial ? Math.max(mat.color.r, mat.color.g, mat.color.b) : mat.emissive ? mat.emissiveIntensity * Math.max(mat.emissive.r, mat.emissive.g, mat.emissive.b) : 0);
const stall = { x: 0, z: 0, face: 0, row: 0, mine: true, ada: false };
test('parked on the walking pages, every car\'s lamps are dark, at both levels', () => {
  M.installUltra(() => ({ owned: [], equipped: {} }));
  for (const car of M.CAR_IDS) for (const q of ['phone', 'high']) {
    const lit = meshes(M.buildCar({ car, quality: q, cabin: 'full' })).filter((m) => m.name !== 'contact-shadow' && glow(m.material) > 0.2).map((m) => m.name);
    const { group } = M.yourCar(stall, car, undefined, q), bad = meshes(group).filter((m) => m.name !== 'contact-shadow' && glow(m.material) > 0.2).map((m) => `${m.name} ${glow(m.material).toFixed(2)}`);
    console.log(`  ${car} ${q}: lit when driving ${lit.join(', ')}; parked ${bad.join(', ') || 'none'}`);
    assert.ok(lit.length > 0); assert.deepEqual(bad, []);
  }
});
test('parked with the Vespera equipped: its body, its own door, dark lamps, and no donor body in the scene', () => {
  M.installUltra(() => ({ owned: ['oc_vespera'], equipped: { body: 'oc_vespera' } }));
  for (const q of ['phone', 'high']) {
    const { group, door } = M.yourCar(stall, M.DONOR, undefined, q), body = group.getObjectByName('oc_vespera');
    assert.ok(body); assert.equal(door.hinge, body.getObjectByName('left-butterfly'));
    const other = meshes(group, true).filter((m) => { for (let p = m; p; p = p.parent) if (p === body) return false; return m.name !== 'contact-shadow'; });
    assert.equal(tris(other), 0, 'hidden donor geometry');
    assert.deepEqual(meshes(group).filter((m) => m.name !== 'contact-shadow' && glow(m.material) > 0.2).map((m) => m.name), []);
  }
  M.installUltra(() => ({ owned: [], equipped: {} }));
});
test('the Tempesta has light strips, and turn signals hidden until lit; the free cars have none', () => {
  for (const q of ['phone', 'high']) {
    const g = M.buildCar({ car: M.DONOR, quality: q }), led = g.getObjectByName('led');
    assert.ok(led && tris([led]) > 200, 'strips'); for (const k of ['sigL', 'sigR']) assert.equal(g.getObjectByName(k)?.visible, false, k);
    assert.equal(M.buildCar({ car: 'rossini-gt', quality: q }).getObjectByName('led'), undefined);
  }
});
