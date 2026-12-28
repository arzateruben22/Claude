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
globalThis.window ??= globalThis; globalThis.Image ??= class { decode() { return new Promise(() => {}); } }; globalThis.ImageData ??= class { constructor(d, w, h) { const n = typeof d === 'number'; this.data = n ? new Uint8ClampedArray(d * w * 4) : d; this.width = n ? d : w; this.height = n ? w : h; } };

// (Chad's and Luna's hands ask again for as long as their picture has not decoded, and the stand-in above never does: a wait for that doesn't hold this page open)
for (const k of ['setTimeout', 'setInterval']) { const f = globalThis[k]; globalThis[k] = (...a) => { const t = f(...a); t.unref?.(); return t; }; }
const { outputFiles } = await build({
  stdin: { contents: `export * from './src/ultra/halo'; export * as B from './src/ultra/halo-body'; export { LEVELS } from './src/ultra/halo-mats'; export { Hover } from './src/game/vehicle/hover';
    export { BODIES, parkedCoach } from './src/ultra/atelier'; export { CARS } from './src/game/cars'; export { DONOR as HALO_DONOR } from './src/ultra/halo'; export { MIRROR_LAYER } from './src/game/anaheim/Mirror';
    export { seatDriver, LEG } from './src/ultra/halo-driver'; export { POD, podFrame } from './src/ultra/halo-parts'; export { LOOKS } from './src/onfoot/blocky/spec';
    export { SPAWN_SIDE, SPAWN_BACK } from './src/onfoot/engine/lot-arrival'; export { Box3, Vector3 } from 'three';`, resolveDir: process.cwd() },
  bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'error', loader: { '.webp': 'empty', '.png': 'empty', '.jpg': 'empty', '.m4a': 'empty', '.mp3': 'empty', '.css': 'empty', '.html': 'empty', '.glb': 'empty', '.woff2': 'empty' },
  define: { 'import.meta.env': '{}', __IOS_APP__: 'false', __PRIVATE_GARAGE__: 'true', __HALO__: 'true' },
});
const M = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
const meshes = (root) => { const l = []; root.traverse((o) => { if (!o.isMesh || !(o.layers.mask & 1)) return; for (let p = o; p; p = p.parent) if (!p.visible) return; l.push(o); }); return l; };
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
    const h = M.buildHalo(high, !!drive, !!parked); if (drive) h.lamps(true, 1, true, 0); const l = [...meshes(h.group), ...(drive ? meshes(h.ground) : [])], n = tris(l);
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

// ---------------------------------------------------------------------------------------------------- the float (hover.ts)
const drive = (o = {}) => { const h = M.buildHalo(false, true), v = new M.Hover(M.HOVER, h, !!o.parked); v.calm = !!o.calm; return { h, v, p: { s: 1000, vx: o.v ?? 0, airborne: false }, sus: { p: 0, r: 0, h: 0 }, t: 0,
  run(sec, each, dt = 1 / 60) { for (let e = 0; e < sec - 1e-9; e += dt) { this.t += dt; this.p.s += this.p.vx * dt; each?.(this, e); v.step(dt, this.t, this.p, o.path?.height(this.p.s) ?? 0, o.path ? Math.atan(o.path.slope(this.p.s)) : 0, this.sus, o.path, this.door ?? 0, 1, 0); this.seen?.(v); } } }; };
test('the float: 0.16 to 0.22 m up with a small bob, a still one with reduced motion, the eye under 5 mm of it', () => {
  const c = drive(); let lo = 9, hi = 0, e0 = 9, e1 = -9; c.seen = (v) => { lo = Math.min(lo, v.keel); hi = Math.max(hi, v.keel); e0 = Math.min(e0, v.sink); e1 = Math.max(e1, v.sink); }; c.run(20);
  console.log(`  keel ${lo.toFixed(4)} to ${hi.toFixed(4)} m, the seat moves ${((e1 - e0) * 1000).toFixed(1)} mm`); assert.ok(lo >= .16 && hi <= .22 && hi - lo > .008); assert.ok(e1 - e0 < .01);
  const r = drive({ calm: true }); let same = true; r.run(3); const k = r.v.keel; r.seen = (v) => { same &&= v.keel === k; }; r.run(5); assert.ok(same, 'it bobs with reduced motion'); c.h.dispose(); r.h.dispose();
});
test('Park and Drive on: down in about 1 s, up in 1.2 s, and from any point of either without a step or a kick', () => {
  const c = drive(); c.run(2); c.v.parked = true; let n = 0; while (c.v.up > 0) { c.run(1 / 60); n++; } assert.ok(n / 60 > .9 && n / 60 < 1.1, `settles in ${n / 60}`);
  assert.ok(c.v.keel >= .02 && c.v.keel <= .04, `rests at ${c.v.keel}`); c.v.parked = false; c.door = 1; c.run(1); assert.equal(c.v.up, 0, 'it lifts with the door open'); c.door = 0; n = 0; while (c.v.up < 1) { c.run(1 / 60); n++; } assert.ok(n / 60 > 1.1 && n / 60 <= 1.5, `lifts in ${n / 60}`);
  let worst = 0, kick = 0; for (const at of [.1, .3, .5, .7, .9]) for (const first of [true, false]) {
    const m = drive({ parked: !first }); m.run(.5); m.v.parked = first; m.run(at); let y = m.v.sink, s = null; m.v.parked = !first; m.seen = (v) => { const w = (v.sink - y) * 60; if (s !== null) kick = Math.max(kick, Math.abs(w - s) * 60); worst = Math.max(worst, Math.abs(w)); s = w; y = v.sink; }; m.run(1.6); assert.equal(m.v.up, first ? 1 : 0); m.h.dispose(); }
  console.log(`  cut short anywhere: at most ${worst.toFixed(2)} m/s and ${kick.toFixed(1)} m/s2`); assert.ok(worst < .5 && kick < 6);
});
test('over hills, ramps, kerbs and bridges at 5 to 230 mph with the body diving and rolling: never into the road, never a pop', () => {
  const roads = { hills: (s) => 6 * Math.sin(s / 40), ramp: (s) => { const u = Math.abs(s % 400 - 200), x = Math.min(1, Math.max(0, (u - 100) / 30)); return x * x * (3 - 2 * x) * 5; }, kerb: (s) => { const x = Math.min(1, Math.max(0, (s % 60 - 20) / 3)); return .15 * x * x * (3 - 2 * x) * (s % 60 < 40 ? 1 : (1 + Math.cos(Math.PI * Math.min(1, (s % 60 - 40) / 3))) / 2); }, bridge: (s) => .06 * Math.abs(Math.sin(s / 15)) ** 8 };
  for (const [name, f] of Object.entries(roads)) for (const mph of name === 'kerb' ? [5, 25] : [5, 70, 230]) {
    const path = { height: f, slope: (s) => (f(s + .3) - f(s - .3)) / .6 }, c = drive({ v: mph * .44704, path }); let air = 9, pop = 0, was = null; c.seen = (v) => { air = Math.min(air, v.air); if (was !== null) pop = Math.max(pop, Math.abs(v.lift - was)); was = v.lift; };
    c.run(12, (q, t) => { q.sus.p = .055 * Math.sin(t * 2.1); q.sus.r = .04 * Math.sin(t * 1.3); q.sus.h = .02 * Math.sin(t * 5); }); c.h.dispose();
    console.log(`  ${name} at ${mph} mph: at least ${air.toFixed(3)} m of air, the lift moves at most ${(pop * 1000).toFixed(1)} mm a frame`); assert.ok(air > .015, `${name} ${mph} ${air}`); assert.ok(pop < .03, `${name} ${mph} pops ${pop}`);
  }
});

// (findings.md, "Checks a builder should add")
test("the donor's own car: only looks in the body's row, its shadow under it, the door leaf its own on its own hinge", () => {
  const row = M.BODIES.oc_halo, car = M.CARS.find((c) => c.id === row.donor); assert.equal(row.donor, 'vela-e'); assert.ok(car);
  assert.deepEqual(Object.keys(row).sort(), ['build', 'donor', 'door', 'doorRear', 'driver', 'hover', 'name', 'paint', 'patch', 'sill', 'wheel'], 'something that is not a look in the row');   // (sill: where the near hand rests on the way out, a look too)
  assert.ok(!M.CARS.some((c) => c.id === 'oc_halo'), 'the Halo is a body, never a car of its own');
  for (const high of [true, false]) for (const parked of [false, true]) {
    const h = M.buildHalo(high, !parked, parked), names = []; h.group.traverse((o) => names.push(o.name));
    assert.ok(h.ground.getObjectByName('halo-pool')?.visible, 'no shadow under it');
    assert.equal(names.filter((n) => n === 'left-coach-door').length, 1); let up = h.group.getObjectByName('left-coach-door'); while (up.parent) up = up.parent; assert.equal(up, h.group);
    h.dispose();
  }
});
test("two more views, in the drive only: the driver's own bonnet over the shell's buffers, and the wet street's mirror", () => {
  for (const high of [true, false]) {
    const h = M.buildHalo(high, true), shown = meshes(h.seat), src = new Set(meshes(h.group).map((m) => m.geometry.attributes.position)), twins = [];
    assert.ok(shown.length <= 6, `${shown.length} calls from the seat`); assert.ok(tris(shown) < (high ? 90e3 : 30e3), `${tris(shown)} triangles from the seat`);
    assert.ok(shown.filter((m) => src.has(m.geometry.attributes.position)).length >= shown.length - 1, 'copied buffers');
    // both door mirrors whole: the pod's housing, its stalk down to the door and its glass; the left one on the door, and it swings with it
    for (const s of [-1, 1]) { const v = new M.Vector3(), pod = M.podFrame(s).invert(); let shell = 0, face = 0, stalk = 0; h.seat.updateMatrixWorld(true);
      for (const m of shown) if (m.name === 'trim') { const p = m.geometry.attributes.position, ix = m.geometry.index; for (let i = 0; i < ix.count; i++) { v.fromBufferAttribute(p, ix.getX(i)).applyMatrix4(m.matrixWorld); if (v.x * s > .88 && v.x * s < .95 && v.y > .9 && v.y < .97 && v.z < -.6) stalk++; v.applyMatrix4(pod); if (Math.abs(v.x) < M.POD.w + .002 && Math.abs(v.y) < M.POD.h + .002 && Math.abs(v.z) < M.POD.d / 2 + .004) { shell++; if (v.z > M.POD.d / 2 - .004) face++; } } }
      assert.ok(shell > 300 && face > 60 && stalk > 20, `${s < 0 ? 'left' : 'right'} mirror from the seat: ${shell} corners of the pod, ${face} at its glass, ${stalk} of the stalk`); }
    { const left = () => { const b = new M.Box3(); h.seat.updateMatrixWorld(true); for (const m of shown) if (m.name === 'trim' && m.parent !== h.seat) b.expandByObject(m, true); return b.min.x; }, shut = left(); h.door.set(1); assert.ok(left() < shut - .3, 'the left mirror stays behind when the door opens'); h.door.set(0); }
    // the bonnet reaches from the glass to the nose, and nothing of the cabin or the canopy is in it
    let nose = 9; for (const m of shown) { const p = m.geometry.attributes.position, ix = m.geometry.index; for (let i = 0; i < ix.count; i++) { const k = ix.getX(i); nose = Math.min(nose, p.getZ(k)); } } assert.ok(nose < -2.3, `it ends at ${nose}`);
    h.group.traverse((o) => { if (o.isMesh && !(o.layers.mask & 1)) twins.push(o); }); assert.ok(twins.length && twins.every((o) => o.layers.mask === 1 << M.MIRROR_LAYER && o.name === 'halo-mirror'));
    console.log(`  ${high ? 'high' : 'phone'}: ${shown.length} calls and ${tris(shown)} triangles from the seat, ${twins.length} calls in the mirror`); h.dispose();
    const still = M.buildHalo(high); assert.equal(still.seat, null); still.group.traverse((o) => assert.notEqual(o.name, 'halo-mirror')); still.dispose();
  }
});
// (2026-12-24: it was built from the waist up; the review saw a torso on an empty cushion through the open door)
test('somebody at the yoke: every character fits under the glass, sat down to the shoes on the pedals, one mesh, no arms of their own', () => {
  const ids = [null, ...Object.keys(M.LOOKS)], got = [], most = [0, 0];
  for (const character of ids) for (const high of [true, false]) {
    const d = M.seatDriver({ character, look: { skin: 0xb98460, sleeve: null }, presentation: 'm', high }), m = d.group.children[0], p = m.geometry.attributes.position, ix = m.geometry.index, q = new M.Vector3(); let over = -9, top = 0, low = 9, fore = 9, knee = 0; m.updateMatrixWorld(true);
    assert.equal(d.group.children.length, 1); assert.ok(d.tris > 40 && d.tris < 9000, `${character}: ${d.tris} triangles`);
    for (let i = 0; i < ix.count; i++) { q.fromBufferAttribute(p, ix.getX(i)).applyMatrix4(m.matrixWorld); if (q.y > .92) over = Math.max(over, q.y - M.B.canY(q.x, q.z)); top = Math.max(top, q.y); if (q.z < -.5) low = Math.min(low, q.y); fore = Math.min(fore, q.z); if (q.z < -.3 && q.z > -.45) knee = Math.max(knee, q.y); }
    assert.ok(over < 0, `${character}: ${over} m through the glass`); assert.ok(top > 1.05, `${character}: sits too low, ${top}`);
    assert.ok(low > M.B.ROOM.floor - .004 && low < M.B.ROOM.floor + .09, `${character}: the shoes at ${low}, the floor at ${M.B.ROOM.floor}`); assert.ok(fore < -.72 && fore > -.93, `${character}: the toes at ${fore}`); assert.ok(knee > .55 && knee < .69, `${character}: the knees at ${knee}, under the yoke`); got.push(+d.size.toFixed(2)); most[+high] = Math.max(most[+high], d.tris); d.dispose();
  }
  // (with the phone's own body in the drive, within its 45 thousand)
  const h = M.buildHalo(false, true), all = tris(meshes(h.group)) + most[0]; assert.ok(all <= 45e3, `${all} triangles with the driver`); h.dispose();
  console.log(`  ${ids.length} drivers, ${Math.min(...got)} to ${Math.max(...got)} of full size; at most ${most[1]} triangles, ${most[0]} on a phone`);
});
