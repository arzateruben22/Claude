// The OC Vespera's own cockpit (src/preview/cockpit-vespera.ts, reached through src/preview/cockpits.ts). Geometry and
// behaviour only: no browser, no build.   node tests/vespera-cockpit.mjs
// - every needle, switch, window, tell-tale and the lever shows the value the game sends, for a stopped car, a fast one,
//   a chase, rain, a turn, the radio on each station and off; the needles' tips are measured on the mesh itself;
// - start-up: the needles swing to their stops and back, and do not with reduced motion (nor do the wipers);
// - paused: nothing moves; nothing redraws;
// - the driver's lines: each dial inside the wheel's rim, no spoke over a needle, the brow under the rim's top edge;
// - the thin rim: every fist closes on it (its inner faces a hair off the wood) at the grips, turned both ways;
// - its cost on phones is no higher than the Tempesta's cockpit it replaces (on High: fewer draw calls, 65,000 triangles at most);
// - the light strips of the OC Hypercar, the Rovente and the Halo: on what carries them, never drawn over a hand;
// - the other cars: the table gives each its own cockpit, and their meshes and arms are the ones filed in
//   tests/data/six-cockpits.json (made from the commit before this cockpit; --file writes a new one from this tree).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { build } from 'esbuild';

const any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'data' ? new Uint8ClampedArray(4) : any), set: () => true, apply: () => any });
const ctx = (c) => new Proxy({}, { get: (_t, k) => (k === 'canvas' ? c : k === 'getImageData' || k === 'createImageData' ? (a, b, w, h) => ({ data: new Uint8ClampedArray((k === 'getImageData' ? w * h : a * b) * 4) }) : any), set: () => true });
globalThis.document = { createElement: () => { const c = { width: 1, height: 1, style: {} }; c.getContext = () => ctx(c); return c; }, createElementNS: () => ({ style: {} }), getElementById: () => null };
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; globalThis.window ??= globalThis;
const { outputFiles } = await build({
  stdin: { contents: `export { buildCockpit } from './src/preview/cockpit'; export { cockpitFor } from './src/preview/cockpits'; export { DASH, DIALS, dialAngle, RADIO_FM } from './src/ultra/vespera-mats';
    export { CAR_IDS, shapeFor, seatOffset } from './src/preview/car-shape'; export * from './src/preview/spec'; export { buildBlockyArms, armLookOf } from './src/onfoot/blocky/arms'; export { lookFor } from './src/game/drivers'; export { STATIONS } from './src/game/audio/Radio'; export { PlayerCar } from './src/game/vehicle/PlayerCar'; export { Vector3, Matrix4, Euler, Raycaster } from 'three';`, resolveDir: process.cwd() },
  bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'error', loader: { '.webp': 'empty', '.png': 'empty', '.jpg': 'empty', '.m4a': 'empty', '.mp3': 'empty', '.css': 'empty', '.html': 'empty' },
  define: { 'import.meta.env': '{}', __IOS_APP__: 'false', __PRIVATE_GARAGE__: 'true', __HALO__: 'true' },
});
const M = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
/** the points a mesh draws: the hands keep a second pose in the same buffers, put away by the draw range until a hand moves */
const drawn = (g) => { const n = g.index ? Math.min(g.index.count, g.drawRange.count) : 0; return g.index ? new Set(g.index.array.subarray(0, n)) : null; };
/** the same for the hands alone (their `aHand`), whose other pose is in the buffers beside the drawn one; null for anything else */
const part = (g) => (g.attributes.aHand ? drawn(g) : null);
const make = (quality, mirrors = 'env') => M.cockpitFor('oc_vespera', { car: 'rossini-corsa', quality, mirrors, body: false });
const read = (ck) => ck.group.userData.vespera(), run = (ck, s, d) => { ck.setInstruments(d); for (let i = 0; i < Math.round(s * 60); i++) ck.update(1 / 60); return read(ck); };
const near = (a, b, e, w) => assert.ok(Math.abs(a - b) <= e, `${w}: ${a} for ${b}`);
const REST = { mph: 0, rpm: 900, rpmFrac: 900 / 8500, kw: 0, kwMax: 780, gear: 'N', clock: '3:30 PM', tempF: 71, tripMi: 0, tcs: true, abs: true, lamps: 0, wet: 0, signal: 0, blink: false, heat: 0, station: 0, call: '', turn: '', nextMi: 0 };
const cost = (g) => { let calls = 0, tris = 0; g.traverse((o) => { if (o.isMesh) { calls++; tris += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; } }); return { calls, tris }; };
// where a needle's tip stands on the built mesh: the corner of the movers furthest from the dial's middle, inside it
const tip = (ck, face) => {
  const [x, y, r] = M.DASH[face], p = ck.group.getObjectByName('movers').geometry.attributes.position, z = -0.655 - (y - 0.745) * Math.tan(0.28), v = new M.Vector3(), inv = new M.Matrix4().makeRotationX(0.28); let best = null, far = 0;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).sub(new M.Vector3(x, y, z)).applyMatrix4(inv); const d = Math.hypot(v.x, v.y); if (d < r * 1.02 && v.z < 0.022 && d > far) { far = d; best = Math.atan2(-v.y, v.x); } }
  return { a: (best + Math.PI * 2) % (Math.PI * 2), far: far / r };
};

test('every part shows the game\'s own value', () => {
  const ck = make('phone');
  let s = run(ck, 6, REST);
  near(s.needles.speed, 0, 0.2, 'speed at rest'); near(s.needles.revs, 0.9, 0.05, 'revs at rest'); assert.equal(s.windows.gear, 'N'); assert.equal(s.windows.station, 'RADIO OFF'); assert.equal(s.windows.route, '71 °F');
  near(s.needles.hour, 3.5, 0.01, 'the hour'); near(s.needles.minute, 30, 0.01, 'the minute'); assert.ok(s.tuner < 0.03, 'the tuning needle rests at its stop');
  assert.deepEqual(s.switches, { LAMPS: -1, WIPERS: -1, TURN: 0, TC: 1, ABS: 1, RADIO: -1 });
  for (const mph of [40, 142, 207, 290]) { s = run(ck, 2, { mph }); near(s.needles.speed, mph, 0.5, 'speed'); near(tip(ck, 'speed').a, M.dialAngle('speed', mph / 300) % (Math.PI * 2), 0.012, 'the speed needle on the mesh'); assert.ok(tip(ck, 'speed').far > 0.8, 'the needle reaches its marks'); }
  for (const rpm of [2200, 6100, 8400]) { s = run(ck, 2, { rpm, rpmFrac: rpm / 8500 }); near(s.needles.revs * 1000, rpm, 40, 'revs'); assert.equal(s.jewels.redline, rpm > 7480); }
  s = run(ck, 4, { rpm: 4000, rpmFrac: 4000 / 8500, kw: 390 }); near(s.needles.fuel, 0.5, 0.01, 'fuel use'); near(s.needles.oil, 0.24 + 0.66 * 4000 / 8500, 0.01, 'oil');
  for (const heat of [1, 3, 5, 0]) near(run(ck, 4, { heat }).needles.heat, heat, 0.02, 'heat');
  for (const st of M.STATIONS) { s = run(ck, 3, { station: +st.freq, call: st.call }); near(s.tuner, M.RADIO_FM(+st.freq), 0.003, st.call); assert.equal(s.windows.station, `${st.call} ${st.freq}`); assert.equal(s.switches.RADIO, 1); }
  for (const [g, at] of [['R', [0, -1]], ['1', [0, 1]], ['2', [1, -1]], ['3', [1, 1]], ['4', [2, -1]], ['5', [2, 1]], ['6', [3, -1]], ['7', [3, 1]]]) { s = run(ck, 1.2, { gear: g }); near(s.lever[0], at[0], 0.05, `gear ${g} across`); near(s.lever[1], at[1], 0.05, `gear ${g} along`); assert.equal(s.windows.gear, g); }
  s = run(ck, 1, { lamps: 1, signal: -1, blink: true, tcs: false, abs: false, tripMi: 123.44, turn: 'right', nextMi: 0.42 });
  assert.deepEqual([s.switches.LAMPS, s.switches.TURN, s.switches.TC, s.switches.ABS], [1, -1, -1, -1]); assert.deepEqual([s.jewels.lamps, s.jewels.left, s.jewels.right, s.jewels.tc, s.jewels.abs], [true, true, false, true, true]);
  assert.equal(s.windows.trip, '01234'); assert.equal(s.windows.route, '→ 0.4 MI');
  s = run(ck, 1, { signal: 1, blink: false }); assert.deepEqual([s.switches.TURN, s.jewels.left, s.jewels.right], [1, false, false]);
  s = run(ck, 0.75, { wet: 1 }); assert.equal(s.switches.WIPERS, 1); assert.ok(s.wipe > 0.9, `the wipers are up: ${s.wipe}`);
  s = run(ck, 3, { wet: 0 }); assert.equal(s.wipe, 0); assert.equal(s.switches.WIPERS, -1);
});
test('the wipers lie on the outside of the glass, parked and all the way up', () => {
  const ck = make('phone'), g = ck.group.getObjectByName('movers').geometry; ck.group.updateMatrixWorld(true);
  const glass = ck.group.getObjectByName('windscreen'), rc = new M.Raycaster();
  for (const wet of [0, 1]) {
    run(ck, wet ? 0.75 : 1, { ...REST, wet }); const p = g.attributes.position, v = new M.Vector3(); let n = 0, inside = 0;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (v.z > -0.72 && v.y < 0.95) continue; n++; rc.set(M.EYE, v.clone().sub(M.EYE).normalize()); rc.far = v.distanceTo(M.EYE) ; const h = rc.intersectObject(glass, false)[0]; if (!h && v.y > 0.95) inside++; }
    assert.ok(n > 60, `${n} corners of the arms`); assert.equal(inside, 0, `${wet ? 'up' : 'parked'}: ${inside} corners of ${n} on the driver's side of the glass`);
  }
});
test('start-up, reduced motion and a pause', () => {
  const ck = make('phone'); run(ck, 3, REST); ck.wake(false);
  let hi = 0; for (let i = 0; i < 90; i++) { ck.update(1 / 60); const t = tip(ck, 'speed'); hi = Math.max(hi, ((t.a - Math.PI * 0.75 + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 1.5)); }
  assert.ok(hi > 0.97, `the needle reached ${hi}`); run(ck, 0.2, {}); near(tip(ck, 'speed').a, Math.PI * 0.75, 0.012, 'and came home'); assert.equal(read(ck).sweeping, false);
  ck.wake(true); assert.equal(read(ck).sweeping, false, 'no swing with reduced motion'); assert.equal(run(ck, 2, { wet: 1 }).wipe, 0, 'the wipers stay parked'); ck.wake(false); run(ck, 0.5, {}); 
  const m = ck.group.getObjectByName('movers').geometry.attributes.position; ck.update(1 / 60, true); const v = m.version, d = ck.group.userData.dash.main.draws, w = read(ck); for (let i = 0; i < 60; i++) ck.update(1 / 60, true);
  assert.equal(m.version, v, 'paused: nothing is placed again'); assert.equal(ck.group.userData.dash.main.draws, d, 'nor redrawn'); assert.deepEqual(read(ck), w);
});
test('the driver sees every dial through the wheel', () => {
  // the eye's line to a point of the dash, where it crosses the wheel's plane: (x right, y up) from the hub
  const E = M.EYE, q = new M.Euler(M.WHEEL_TILT, 0, 0), n = new M.Vector3(0, 0, 1).applyEuler(q), u = new M.Vector3(0, 1, 0).applyEuler(q);
  const cross = (x, y) => { const d = new M.Vector3(x, y, -0.655 - (y - 0.745) * Math.tan(0.28)).sub(E), t = M.WHEEL_AT.clone().sub(E).dot(n) / d.dot(n), p = E.clone().addScaledVector(d, t).sub(M.WHEEL_AT); return [p.x, p.dot(u)]; };
  const inner = M.RIM_R - M.THIN_RIM;
  for (const k of ['speed', 'revs', 'oil', 'fuel', 'heat']) {
    const [x, y, r] = M.DASH[k];
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, [px, py] = cross(x + Math.cos(a) * r, y + Math.sin(a) * r * Math.cos(0.28)); assert.ok(Math.hypot(px, py) < inner, `${k} under the rim at ${i}: ${Math.hypot(px, py)}`); assert.ok(Math.hypot(px, py) > 0.042 && py > 0.0135, `${k} behind the boss or a spoke at ${i}: ${px}, ${py}`); }
  }
  for (const x of M.DASH.switches) { const [px, py] = cross(x, M.DASH.switchY); assert.ok(Math.hypot(px, py) < inner && py < -0.0135 && Math.abs(px) > 0.03, `a switch hidden at ${x}: ${px}, ${py}`); }
});
test('the windows and the lever are clear of the column, the wheel and the sleeves', () => {
  // the eye's straight lines, against every triangle of the cockpit and the arms (the wheel straight)
  const ck = make('phone'), arms = M.buildBlockyArms({ look: M.armLookOf(null, M.lookFor('closer', 'm', 1)), quality: 'phone', rim: 'thin', roundTach: true }), E = M.EYE; arms.setWheelAngle(0, 0);
  const soup = (root) => { const out = []; root.updateMatrixWorld(true); root.traverse((o) => { if (!o.isMesh || /glass|dust|reflection|windscreen/i.test(o.name)) return; const p = o.geometry.attributes.position, ix = o.geometry.index, vs = []; for (let i = 0; i < p.count; i++) { const v = new M.Vector3().fromBufferAttribute(p, i); if (o.isSkinnedMesh) o.applyBoneTransform(i, v); vs.push(v.applyMatrix4(o.matrixWorld)); } const n = ix ? ix.count : p.count; for (let i = 0; i < n; i += 3) out.push([0, 1, 2].map((k) => vs[ix ? ix.getX(i + k) : i + k])); }); return out; };
  const e1 = new M.Vector3(), e2 = new M.Vector3(), h = new M.Vector3(), s = new M.Vector3(), q = new M.Vector3(), d = new M.Vector3();
  const hidden = (P, tris) => { d.subVectors(P, E); for (const [a, b, c] of tris) { e1.subVectors(b, a); e2.subVectors(c, a); h.crossVectors(d, e2); const det = e1.dot(h); if (Math.abs(det) < 1e-9) continue; s.subVectors(E, a); const u = s.dot(h) / det; if (u < 0 || u > 1) continue; q.crossVectors(s, e1); const v = d.dot(q) / det; if (v < 0 || u + v > 1) continue; const t = e2.dot(q) / det; if (t > 0 && t < 0.992) return true; } return false; };
  run(ck, 2, { ...REST, gear: '4' }); const sleeves = soup(arms.group), all = [...soup(ck.group), ...sleeves];
  // each window: its own corners on the strip's mesh (four a window: the trip, the gear, the station, the route)
  const live = ck.group.getObjectByName('live'), pos = live.geometry.attributes.position; live.updateMatrixWorld(true);
  const pts = Array.from({ length: pos.count }, (_, i) => new M.Vector3().fromBufferAttribute(pos, i).applyMatrix4(live.matrixWorld)), panes = pos.count / 4 % 1 ? [] : Array.from({ length: pos.count / (pos.count / 4 === 4 ? 4 : 6) }, (_, i) => pts.slice(i * (pos.count / 4 === 4 ? 4 : 6), (i + 1) * (pos.count / 4 === 4 ? 4 : 6)));
  assert.equal(panes.length, 4, `${pos.count} corners`);
  panes.forEach((p, i) => { const mid = p.reduce((a, b) => a.add(b), new M.Vector3()).multiplyScalar(1 / p.length); let n = 0, bad = 0; for (const c of p) for (const k of [0, 0.4, 0.8]) { n++; if (hidden(c.clone().lerp(mid, 1 - k), all)) bad++; } assert.ok(bad <= n * 0.1, `window ${i}: ${bad} of ${n} points hidden`); });
  // the knob, in the gears a drive is spent in: the sleeves leave it in sight
  const seen = {}; for (const g of ['2', '4', '5', '6']) { run(ck, 1.5, { gear: g }); const m = ck.group.userData.vespera().knob, c = new M.Vector3(...m); let n = 0; for (let i = 0; i < 9; i++) { const a = i / 8 * Math.PI * 2, r = i < 8 ? 0.013 : 0; if (!hidden(c.clone().add(new M.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0)), sleeves)) n++; } seen[g] = n / 9; }
  for (const [g, k] of Object.entries(seen)) assert.ok(k > 0.7, `the knob in gear ${g}: ${JSON.stringify(seen)}`);
  arms.dispose();
});
test('the fists close on the thin rim', () => {
  for (const quality of ['phone', 'high']) for (const turn of [-0.6, 0, 0.6]) {
    const A = M.buildBlockyArms({ look: M.armLookOf(null, M.lookFor('closer', 'm', 1)), quality, rim: 'thin', roundTach: true }); A.setWheelAngle(turn, 0); A.group.updateMatrixWorld(true);
    // every corner of the skin in the wheel's own frame: its distance from the rim's middle line
    const inv = new M.Matrix4().makeRotationFromEuler(new M.Euler(M.WHEEL_TILT, 0, 0)).setPosition(M.WHEEL_AT).multiply(new M.Matrix4().makeRotationZ(turn)).invert(), v = new M.Vector3(); let least = 9, touch = { L: 0, R: 0 };
    A.group.traverse((o) => { if (!o.isSkinnedMesh && !o.isMesh) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); if (o.isSkinnedMesh) o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld).applyMatrix4(inv); const d = Math.hypot(Math.hypot(v.x, v.y) - M.RIM_R, v.z); least = Math.min(least, d); if (d < M.THIN_RIM * 1.5) touch[v.x < 0 ? 'L' : 'R']++; } });
    assert.ok(least > M.THIN_RIM - 0.0004, `${quality} ${turn}: a hand ${((M.THIN_RIM - least) * 1000).toFixed(1)} mm into the wood`); assert.ok(touch.L > 4 && touch.R > 4, `${quality} ${turn}: both hands on the wood ${JSON.stringify(touch)}`);
    A.dispose();
  }
});
test('the door that opens at Get out is the one on the car, after the menu\'s full model comes off for a drive; reduced motion outlives a rebuild', () => {
  for (const [car, body] of [['rossini-corsa', 'oc_vespera'], ['rossini-corsa', ''], ['rossini-gt', ''], ['oc-hyper', '']]) {
    const P = new M.PlayerCar(), c = { car, paint: 0x710b21, quality: 'phone', mirrors: 'env', look: M.lookFor('closer', 'm', 1), presentation: 'm', nails: null, character: null };
    const on = (o) => { while (o.parent) o = o.parent; return o === P.root; }, what = `${car} ${body}`;
    P.planBodywork(body); P.planDoor(body || car === 'oc-hyper' ? 'butterfly' : 'swing'); P.startUp(true);
    P.configure({ ...c, outside: 'high' }); assert.ok(P.door && on(P.door.group), `${what}: in the menu`);
    P.configure(c); assert.ok(P.door && on(P.door.group), `${what}: on the drive`);
    const hung = () => { let n = 0, d = 0; P.root.traverse((o) => { if (o.name === 'cockpit-door') n++; if (o.name === 'door-mirror') d++; }); return [n, d]; };
    assert.deepEqual(hung(), [1, 1], `${what}: one door card and one door mirror`);
    P.door.set(1); assert.ok(P.door.state().amount > 0.99, `${what}: it opens`); P.door.set(0);
    if (body) { P.configure({ ...c, quality: 'high' }); const ck = P.interior; for (let i = 0; i < 90; i++) { ck.setInstruments({ wet: 1 }); ck.update(1 / 60); } const v = ck.group.userData.vespera(); assert.equal(v.wipe, 0, 'the wipers stay parked'); assert.equal(v.sweeping, false); }
  }
});
test('it costs no more than the Tempesta\'s cockpit, and every corner is finite', () => {
  for (const [quality, mirrors] of [['phone', 'env'], ['phone', 'live'], ['high', 'live']]) {
    const g = make(quality, mirrors).group, a = cost(g), b = cost(M.buildCockpit({ car: 'rossini-corsa', quality, mirrors, body: false }).group);
    console.log(`  ${quality} ${mirrors}: ${a.calls} draw calls, ${a.tris} triangles (the Tempesta's ${b.calls}, ${b.tris})`);
    // (the brief's ceiling is the phone's; on High half the draw calls carry a third more triangles, 65 thousand at most)
    assert.ok(a.calls <= b.calls && a.tris <= (quality === 'phone' ? b.tris : 65000), `${quality} ${JSON.stringify([a, b])}`);
    g.traverse((o) => { if (o.isMesh) for (const at of Object.values(o.geometry.attributes)) assert.ok(at.array.every(Number.isFinite), o.name); });
    for (const n of ['cluster', 'windscreen', 'steering-wheel', 'cockpit-door', 'movers', 'tell-tales']) assert.ok(g.getObjectByName(n), n);
  }
});
test('the cabins\' light strips lie on what carries them, and nothing draws them over a hand', () => {
  // (2026-12-28: single blue pixels on Tyrone's knuckle in the OC Hypercar. A strip's depth offset grew with its slope, so one seen edge-on was pulled forward by centimetres: the dash's line, 15 cm behind the hand, came out over it. The offset is
  // fixed now and pulls by hundredths of a millimetre, so every strip has to lie clear by itself: the doors' had 24 points inside the armrest, up to 4.4 mm deep, and of the display's line half its points in the OC Hypercar and none in the Rovente could be seen: it lay under the hood)
  const eye = new M.Vector3(), rc = new M.Raycaster(), p = new M.Vector3(), d = new M.Vector3();
  for (const [car, body] of [['oc-hyper', null], ['rossini-scarlatta', null], ['vela-e', 'oc_halo']]) for (const quality of ['phone', 'high']) {
    const ck = M.cockpitFor(body, { car, quality, mirrors: 'env', body: false }), strips = [], solid = [], why = `${body ?? car} ${quality}`; ck.group.updateMatrixWorld(true);
    ck.group.traverse((o) => { if (!o.isMesh) return; const m = [].concat(o.material)[0]; if (m.polygonOffset) strips.push(o); else if (!m.transparent) solid.push(o); }); ck.wheel.traverse((o) => { if (solid.includes(o)) solid.splice(solid.indexOf(o), 1); });
    assert.ok(strips.length, why); for (const o of strips) { const m = [].concat(o.material)[0]; assert.equal(m.polygonOffsetFactor, 0, why + ': an offset that grows with the slope'); assert.ok(m.polygonOffsetUnits <= -1 && m.polygonOffsetUnits >= -32, why); }
    if (body) continue;
    { const S = M.shapeFor(car), a = M.seatOffset(S), b = S.eyeNudge ?? [0, 0, 0]; eye.set(M.EYE.x + a[0] + b[0], M.EYE.y + a[1] + b[1], M.EYE.z + a[2] + b[2]); }   // (this car's own driver's eye)
    const n = { door: 0, inside: 0, display: 0, seen: 0 };
    for (const o of strips) for (let i = 0, q = o.geometry.attributes.position; i < q.count; i++) {
      p.fromBufferAttribute(q, i).applyMatrix4(o.matrixWorld); const door = Math.abs(p.x) > 0.44 && p.y > 0.55, display = p.z > -0.725 && p.z < -0.655 && p.y > 0.66 && p.y < 0.74 && p.x > -0.6 && p.x < -0.12; if (!door && !display) continue;
      const far = p.distanceTo(eye); rc.set(eye, d.copy(p).sub(eye).normalize()); rc.far = far; const h = rc.intersectObjects(solid, false)[0], deep = h ? (far - h.distance) * 1000 : 0;
      if (door) { n.door++; if (deep > 0.05 && deep < 12 && h.object.name === 'tan') n.inside++; } else { n.display++; if (deep < 0.05) n.seen++; }
    }
    assert.ok(n.door > 100, `${why}: ${n.door} points of the doors' strips`); assert.equal(n.inside, 0, `${why}: ${n.inside} points of a door's strip inside the armrest`); if (process.argv.includes('--say')) console.log(why, JSON.stringify(n)); assert.ok(n.display >= 30 && n.seen >= n.display * 0.9, `${why}: ${n.seen} of ${n.display} points of the display's line are seen`);
  }
});

test('the other cars\' cockpits and arms are untouched', () => {
  const sum = (g) => { const h = createHash('sha1'); g.updateMatrixWorld(true); g.traverse((o) => { h.update(o.name + o.type + o.matrixWorld.elements.join() + o.renderOrder + o.visible); if (!o.isMesh) return; for (const k of Object.keys(o.geometry.attributes).sort()) { const q = o.geometry.attributes[k], seen = part(o.geometry), a = seen ? q.array.slice() : q.array; h.update(k); if (seen) for (let i = 0; i < q.count; i++) if (!seen.has(i)) a.fill(0, i * q.itemSize, (i + 1) * q.itemSize); h.update(Buffer.from(a.buffer, a.byteOffset, a.byteLength)); } if (o.geometry.index) h.update(Buffer.from(o.geometry.index.array.buffer, 0, part(o.geometry) ? o.geometry.drawRange.count * o.geometry.index.array.BYTES_PER_ELEMENT : undefined)); for (const m of [].concat(o.material)) h.update([m.name, m.type, m.color?.getHex(), m.roughness, m.metalness, m.emissive?.getHex(), m.emissiveIntensity, m.envMapIntensity, m.opacity, m.side].join('|')); }); return h.digest('hex').slice(0, 16); };
  const now = {};
  for (const car of M.CAR_IDS) for (const quality of ['phone', 'high']) {
    now[`${car} ${quality}`] = sum(M.cockpitFor(null, { car, quality, mirrors: 'live', body: false }).group);
    now[`arms ${car} ${quality}`] = sum(M.buildBlockyArms({ look: M.armLookOf(null, M.lookFor('closer', 'm', 1)), quality, room: M.shapeFor(car).armRoom, rim: car === 'rossini-scarlatta' ? 'scarlatta' : 'shared', roundTach: /gt|brio|corsa/.test(car) }).group);
  }
  // (2026-12-23, everyone's hands: the driver's arms are new ones, so the twelve `arms` sums were taken again. Of the cockpits only the OC Hypercar's two changed, and those were stale: 81bd056cd's own code gives the same new sums. 2026-12-24: the twelve again, for the shallower hollow beside the thumb; no cockpit moved. 2026-12-28: the twelve again, of what is drawn alone: the hands' put-away pose hung on which arms a test had built first; and the OC Hypercar's two and the Rovente's two, for the light strips in the doors and over the display)
  const file = new URL('./data/six-cockpits.json', import.meta.url);
  if (process.argv.includes('--file')) writeFileSync(file, JSON.stringify(now, null, 1) + '\n');
  assert.ok(existsSync(file)); assert.deepEqual(now, JSON.parse(readFileSync(file, 'utf8')));
});
