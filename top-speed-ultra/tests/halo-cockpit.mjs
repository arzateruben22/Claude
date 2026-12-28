// The OC Halo's own cockpit (src/preview/cockpit-halo.ts, reached through src/preview/cockpits.ts behind its
// switch). Geometry and behaviour only: no browser, no build.   node --experimental-strip-types --no-warnings tests/halo-cockpit.mjs
// - the digits, the words and the line show the value the game sends, all read off the meshes themselves: the line fills
//   with the speed, sags and dims under braking, runs amber out to the side signalled, turns red as the police close in;
// - start-up, reduced motion (no run, no sag, no pulse) and a pause (nothing is written again);
// - by day dark ink, at night light, and the room's lamp takes the line's own colour;
// - the driver sees the digits, the words and the whole line over the hands; nothing stands higher than the digits' pane;
// - every character's hands, bare and gloved, close on the yoke's two grips, and none goes through the yoke, the pane or
//   the dash, turned both ways to the stop;
// - its cost is no higher than the donor's own cockpit (draw calls, triangles, texture memory: the phone's), and every corner is finite;
// - the other cars' cockpits and arms are the ones filed in tests/data/six-cockpits.json, and the Vespera's is its own;
// - every build contains it, or none does: its one switch (src/ultra/rules.ts HALO).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { build } from 'esbuild';
const { HALO } = await import('../src/ultra/rules.ts');

const any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'data' ? new Uint8ClampedArray(4) : any), set: () => true, apply: () => any });
const ctx = (c) => new Proxy({}, { get: (_t, k) => (k === 'canvas' ? c : k === 'getImageData' || k === 'createImageData' ? (a, b, w, h) => ({ data: new Uint8ClampedArray((k === 'getImageData' ? w * h : a * b) * 4) }) : any), set: () => true });
globalThis.document = { createElement: () => { const c = { width: 1, height: 1, style: {} }; c.getContext = () => ctx(c); return c; }, createElementNS: () => ({ style: {} }), getElementById: () => null };
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; globalThis.window ??= globalThis;
const loader = Object.fromEntries(['webp', 'png', 'jpg', 'm4a', 'mp3', 'css', 'html', 'glb'].map((k) => [`.${k}`, 'empty']));
const { outputFiles } = await build({
  stdin: { contents: `export { buildCockpit } from './src/preview/cockpit'; export { cockpitFor, rimFor } from './src/preview/cockpits'; export * from './src/preview/cockpit-halo'; export { DONOR } from './src/ultra/halo';
    export { CAR_IDS, shapeFor } from './src/preview/car-shape'; export * from './src/preview/spec'; export { buildBlockyArms, armLookOf } from './src/onfoot/blocky/arms'; export { FACE_IDS } from './src/onfoot/blocky/faces'; export { lookFor } from './src/game/drivers';
    export { Vector3, Matrix4, Euler } from 'three';`, resolveDir: process.cwd() },
  bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'error', loader, define: { 'import.meta.env': '{}', __IOS_APP__: 'false', __PRIVATE_GARAGE__: 'true', __HALO__: 'true' },
});
const M = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
/** the points a mesh draws: the hands keep a second pose in the same buffers, put away by the draw range until a hand moves */
const drawn = (g) => { const n = g.index ? Math.min(g.index.count, g.drawRange.count) : 0; return g.index ? new Set(g.index.array.subarray(0, n)) : null; };
/** the same for the hands alone (their `aHand`), whose other pose is in the buffers beside the drawn one; null for anything else */
const part = (g) => (g.attributes.aHand ? drawn(g) : null);
const make = (quality = 'phone', mirrors = 'env') => M.cockpitFor('oc_halo', { car: M.DONOR, quality, mirrors, body: false });
const read = (ck) => ck.group.userData.halo(), step = (ck, s, held) => { for (let i = 0; i < Math.round(s * 60); i++) ck.update(1 / 60, held); }, run = (ck, s, d = {}) => { ck.setInstruments(d); step(ck, s); return read(ck); };
const near = (a, b, e, w) => assert.ok(Math.abs(a - b) <= e, `${w}: ${a} for ${b}`);
const REST = { mph: 0, rpm: 900, rpmFrac: 0.1, kw: 0, kwMax: 780, gear: '1', clock: '3:30 PM', tempF: 71, tripMi: 0, tcs: true, abs: true, lamps: 0, wet: 0, signal: 0, blink: false, heat: 0, near: -1, gy: 0, station: 0, call: '', turn: '', nextMi: 0 };
// the line as drawn: its brightest row's colour and height at every step across the car
const line = (ck) => { const s = read(ck), g = ck.group.getObjectByName('light-line').geometry, c = g.attributes.color.array, p = g.attributes.position.array; return s.xs.map((x, i) => { const a = (i * s.rows + s.hot) * 3; return { x, u: (x + s.D) / (2 * s.D), rgb: [c[a], c[a + 1], c[a + 2]], y: p[a + 1] }; }); };
const lum = (q) => q.rgb[0] + q.rgb[1] + q.rgb[2], at = (l, x) => l.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
// where the lit part ends: the last corner more than half as bright as the brightest
const front = (l) => { const hi = Math.max(...l.map(lum)); let u = 0; for (const q of l) if (lum(q) > hi * 0.5) u = Math.max(u, q.u); return u; };
// the figures on the glass, from the cards' own corners of the sheet
const shown = (ck) => { const g = ck.group.getObjectByName('cluster').geometry, p = g.attributes.position, t = g.attributes.uv; let s = ''; for (let i = 0; i < 3; i++) if (p.getX(i * 4 + 1) - p.getX(i * 4) > 1e-4) s += Math.round(t.getX(i * 4) * M.SHEET.w / M.SHEET.cell); return s; };
const wordCard = (ck) => { const p = ck.group.getObjectByName('cluster').geometry.attributes.position; return p.getX(13) - p.getX(12) > 1e-4; };

test('the digits and the words', () => {
  const ck = make();
  for (const mph of [0, 7, 65, 142, 208, 300]) { const s = run(ck, 1, { ...REST, mph }); assert.equal(s.speed, String(mph)); assert.equal(shown(ck), String(mph), 'the figures on the glass'); assert.equal(s.words, '', 'nothing else on the glass'); assert.equal(wordCard(ck), false); }
  for (const [d, w] of [[{ gear: 'R', mph: -4 }, 'Reverse'], [{ tcs: false }, 'TC off'], [{ abs: false }, 'ABS off'], [{ tcs: false, abs: false }, 'TC and ABS off'], [{ turn: 'right', nextMi: 0.42 }, '→ 0.4 mi'], [{ turn: 'left', nextMi: 0.06 }, '← 300 ft'], [{ turn: 'right', nextMi: 1.4 }, '']]) {
    const s = run(ck, 0.3, { ...REST, ...d }); assert.equal(s.words, w); assert.equal(wordCard(ck), !!w, w); if (d.gear) assert.equal(shown(ck), '4', 'the speed backing up');
  }
});
test('the line fills with the speed', () => {
  const ck = make(); run(ck, 1, REST); const dark = Math.max(...line(ck).map(lum));
  for (const mph of [45, 96, 150, 207, 285]) { run(ck, 1.5, { mph }); const l = line(ck); near(front(l), mph / M.FULL, 0.02, `filled at ${mph}`); assert.ok(Math.max(...l.map(lum)) > dark * 3, 'and it stands out from the rest'); }
  assert.ok(M.FULL > 256, 'the fastest car does not run off its end');
});
test('it sags and dims under braking', () => {
  const ck = make(); run(ck, 1, { ...REST, mph: 120 }); const a = line(ck), x = M.WHEEL_AT.x; run(ck, 1, { gy: -1.1 }); const b = line(ck);
  const drop = at(a, x).y - at(b, x).y; assert.ok(drop > 0.004 && drop < 0.009, `it dips ${(drop * 1000).toFixed(1)} mm before the driver`); near(at(b, 0.8).y, at(a, 0.8).y, 0.0004, 'and stays at the far door'); assert.ok(lum(at(b, x)) < lum(at(a, x)) * 0.62, 'dimmer');
  run(ck, 1.5, { gy: 0.6 }); near(at(line(ck), x).y, at(a, x).y, 0.0002, 'back up under power');
});
test('the signal runs out to its own side, in time with the lamps', () => {
  const amber = (q) => q.rgb[0] > 0.6 && q.rgb[2] < q.rgb[0] * 0.2, X = M.WHEEL_AT.x;
  for (const side of [-1, 1]) {
    const ck = make(); run(ck, 1, { ...REST, mph: 60, signal: side }); assert.ok(!line(ck).some(amber), 'nothing between the lamps\' flashes'); ck.setInstruments({ blink: true });
    let last = 0; for (let i = 0; i < 24; i++) { step(ck, 1 / 60); const r = line(ck).filter(amber).map((q) => (q.x - X) * side); const far = Math.max(0, ...r); assert.ok(Math.min(0, ...r) > -0.02, 'never the other side'); assert.ok(far >= last - 1e-6, 'outward only'); last = far; }
    near(last, side < 0 ? X + read(ck).D : read(ck).D - X, 0.05, 'to the door'); run(ck, 0.6, { blink: false }); assert.ok(!line(ck).some(amber), 'and out with the lamp');
  }
});
test('it turns red as the police close in', () => {
  const ck = make(), red = (d) => { run(ck, 3, { ...REST, mph: 150, ...d }); const [r, g, b] = at(line(ck), -0.4).rgb; return r / (r + g + b); };
  const calm = red({}), v = [160, 90, 40, 12].map((near) => red({ heat: 2, near })); assert.ok(calm < 0.34, `ice: ${calm}`);
  assert.ok(v[0] > calm + 0.03 && v[1] > v[0] && v[2] > v[1] && v[3] > v[2] && v[3] > 0.9, `${calm} ${v}`); assert.ok(Math.abs(red({ heat: 0, near: 20 }) - calm) < 0.001, 'a patrol car that is not after you says nothing');
  const old = make(), { near: _n, ...bare } = REST; run(old, 3, { ...bare, mph: 150, heat: 4 }); assert.ok(old.group.userData.halo().chase > 0.8, 'without the distance, the heat');
});
test('start-up, reduced motion and a pause', () => {
  const ck = make(), X = M.WHEEL_AT.x; run(ck, 2, REST); const rest = line(ck); ck.wake(false); const lit = (l) => { const on = l.filter((q, i) => lum(q) > lum(rest[i]) * 2).map((q) => q.x); return on.length ? [Math.min(...on), Math.max(...on)] : null; };
  step(ck, 0.25); const a = lit(line(ck)); assert.ok(a && a[0] < X && a[1] > X && a[0] > -0.86 && a[1] < 0.6, `it starts at the driver: ${a}`); step(ck, 0.45); const b = lit(line(ck)); assert.ok(b[0] < -0.8 && b[1] > 0.8, `and reaches both doors: ${b}`);
  step(ck, 1.2); assert.deepEqual(line(ck), rest, 'and settles to what it reads'); assert.equal(read(ck).waking, false);
  ck.wake(true); step(ck, 0.2); assert.deepEqual(line(ck), rest, 'reduced motion: no run'); const y = at(line(ck), X).y; run(ck, 1, { gy: -1 }); near(at(line(ck), X).y, y, 1e-7, 'no sag'); run(ck, 0.3, { gy: 0 });
  ck.setInstruments({ signal: 1, blink: true }); step(ck, 0.05); assert.ok(at(line(ck), 0.8).rgb[0] > 0.6, 'the signal shows whole, no sweep'); run(ck, 1, { signal: 0, blink: false });
  run(ck, 4, { mph: 100, heat: 5, near: 10 }); const g = ck.group.getObjectByName('light-line').geometry.attributes.color; let v = g.version; step(ck, 1); assert.equal(g.version, v, 'no pulse');
  ck.wake(false); step(ck, 3); v = g.version; step(ck, 0.5); assert.ok(g.version > v, '(with motion it breathes)'); v = g.version; step(ck, 1, true); assert.equal(g.version, v, 'paused: nothing is written again');
});
test('day ink, night light, and the lamp of the room is the line', () => {
  const ck = make(); ck.setHour(1); run(ck, 2, { ...REST, mph: 90 }); const m = ck.group.getObjectByName('cluster').material; assert.ok(m.color.r < 0.02, 'dark figures by day'); assert.equal(read(ck).ink, 'dark');
  ck.setHour(0.91); step(ck, 1); assert.equal(read(ck).ink, 'dark', 'and at sunset, over a bonnet that glares'); ck.setHour(0); step(ck, 2); assert.ok(m.color.r > 0.6, 'light ones at night'); const t = ck.group.userData.cabinTint; assert.ok(t.b > t.r, 'a cool room'); run(ck, 4, { heat: 4, near: 12 }); assert.ok(t.r > t.b * 2, 'a red one with the police behind');
  assert.ok(Math.max(t.r, t.g, t.b) < 0.4, 'and nearly dark'); assert.ok(!ck.group.getObjectByName('windscreen-reflection'), 'no ghost of the dash in the glass');
});

// every triangle of a group in the car's frame; every character's arms
const soup = (root, skip = /glass|windscreen|light-line|cluster|pane/i) => { const out = []; root.updateMatrixWorld(true); root.traverse((o) => { if (!o.isMesh || skip.test(o.name)) return; const p = o.geometry.attributes.position, ix = o.geometry.index, vs = []; for (let i = 0; i < p.count; i++) { const v = new M.Vector3().fromBufferAttribute(p, i); if (o.isSkinnedMesh) o.applyBoneTransform(i, v); vs.push(v.applyMatrix4(o.matrixWorld)); } const n = ix ? ix.count : p.count; for (let i = 0; i < n; i += 3) out.push([0, 1, 2].map((k) => vs[ix ? ix.getX(i + k) : i + k])); }); return out; };
const WHO = [...M.FACE_IDS.map((id) => [id, M.armLookOf(id, M.lookFor('closer', 'm', 1))]), ...['closer', 'ace', 'wrench'].flatMap((d) => ['m', 'f'].map((p) => [`${d} ${p}`, M.armLookOf(null, M.lookFor(d, p, 1))]))];
const hands = (look, quality = 'phone') => M.buildBlockyArms({ look, quality, rim: M.rimFor('oc_halo'), room: M.shapeFor(M.DONOR).armRoom });
test('the driver sees the digits, the words and the line', () => {
  const ck = make(), E = M.EYE, d = new M.Vector3(), e1 = new M.Vector3(), e2 = new M.Vector3(), h = new M.Vector3(), s = new M.Vector3(), q = new M.Vector3(); run(ck, 1, { ...REST, mph: 188, tcs: false, abs: false });
  const hidden = (P, tris) => { d.subVectors(P, E); for (const [a, b, c] of tris) { e1.subVectors(b, a); e2.subVectors(c, a); h.crossVectors(d, e2); const det = e1.dot(h); if (Math.abs(det) < 1e-10) continue; s.subVectors(E, a); const u = s.dot(h) / det; if (u < 0 || u > 1) continue; q.crossVectors(s, e1); const v = d.dot(q) / det; if (v < 0 || u + v > 1) continue; const t = e2.dot(q) / det; if (t > 0 && t < 0.995) return true; } return false; };
  const room = soup(ck.group), pane = new M.Matrix4().makeRotationX(M.PANE.lean).setPosition(...M.PANE.at), L = line(ck), D = read(ck).D;
  for (const [who, look] of [WHO[0], WHO.find(([w]) => w === 'chad'), WHO.find(([w]) => w === 'ace m')]) {
    const A = hands(look); A.setWheelAngle(0, 0); const all = [...room, ...soup(A.group)]; let bad = 0, n = 0;
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { n++; if (hidden(new M.Vector3(i / 4 * M.PANE.w * 0.46, j / 4 * M.PANE.h * 0.45, 0.004).applyMatrix4(pane), all)) bad++; } assert.equal(bad, 0, `${who}: ${bad} of ${n} points of the pane hidden`);
    bad = n = 0; for (const p of L) { if (Math.abs(p.x) > D - 0.05) continue; n++; if (hidden(new M.Vector3(p.x, p.y, M.BAND.z + 0.075 * Math.pow(Math.abs(p.x) / M.shapeFor(M.DONOR).cabinW, 2.6) + 0.002), all)) bad++; } assert.ok(bad <= n * 0.03, `${who}: ${bad} of ${n} points of the line hidden`); A.dispose();
  }
  // the road: the pane is the highest thing on the dash, and its top edge lies this far under the horizon
  const top = new M.Vector3(0, M.PANE.h / 2, 0).applyMatrix4(pane), deg = Math.atan2(E.y - top.y, E.z - top.z) * 180 / Math.PI; assert.ok(deg > 11, `the pane's top ${deg.toFixed(1)} degrees under the horizon`);
  let hi = 0; for (const t of soup(ck.group)) for (const v of t) if (Math.abs(v.x - E.x) < 0.3 && v.z < -0.6 && v.z > -0.95 && v.y < 1) hi = Math.max(hi, v.y); assert.ok(hi < M.PANE.at[1] + M.PANE.h / 2, `the dash's top at ${hi}`);
});
test('every character\'s hands close on the grips, and none goes through the yoke, the pane or the dash', () => {
  const pane = new M.Matrix4().makeRotationX(M.PANE.lean).setPosition(...M.PANE.at).invert(), D = M.shapeFor(M.DONOR).cabinW, v = new M.Vector3(), w = new M.Vector3(); let tight = 9, who0 = '', clear = 9;
  const stop = M.WHEEL_MAX ?? 0.62;
  for (const [who, look] of WHO) for (const quality of ['phone', 'high']) for (const turn of [-stop, -0.3, 0, 0.3, stop]) {
    const A = hands(look, quality); A.setWheelAngle(turn, 0); A.group.updateMatrixWorld(true); const what = `${who} ${quality} ${turn}`;
    const inv = new M.Matrix4().makeRotationFromEuler(new M.Euler(M.WHEEL_TILT, 0, 0)).setPosition(M.WHEEL_AT).multiply(new M.Matrix4().makeRotationZ(turn)).invert(), touch = { L: 0, R: 0 }; let least = 9, wing = 0, inPane = 0, inDash = 0;
    A.group.traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position, seen = drawn(o.geometry); for (let i = 0; i < p.count; i++) { if (seen && !seen.has(i)) continue;
      v.fromBufferAttribute(p, i); if (o.isSkinnedMesh) o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld);
      w.copy(v).applyMatrix4(pane); if (Math.abs(w.x) < M.PANE.w / 2 && Math.abs(w.y) < M.PANE.h / 2 + 0.004 && Math.abs(w.z) < 0.008) inPane++;
      // the dash: the shelf's rolled edge reaches z -0.694 under y 0.849, the cowl -0.771 under 0.879 (and further toward the doors)
      const bow = 0.075 * Math.pow(Math.min(1, Math.abs(v.x) / D), 2.6); if ((v.y < 0.849 && v.y > 0.8 && v.z < -0.694 + bow) || (v.y < 0.8785 && v.z < -0.771 + bow) || (v.y < 0.8 && v.y > 0.65 && v.z < -0.6445 + bow)) inDash++;
      if (v.z < -0.5) clear = Math.min(clear, v.z + 0.694 - bow);
      w.copy(v).applyMatrix4(inv); const a = Math.atan2(w.y, Math.abs(w.x)); if (Math.abs(w.x) < 0.15 && Math.abs(w.y) < 0.03 && Math.abs(w.z + 0.004) < 0.012) wing++;
      if (a < M.YOKE.from || a > M.YOKE.to) continue; const c = M.gripAt(a), d = Math.hypot(Math.hypot(w.x, w.y) - Math.hypot(c.x, c.y), w.z - c.z) - M.gripR(a); if (d < least) least = d; if (d < M.THIN_RIM * 0.5) touch[w.x < 0 ? 'L' : 'R']++;
    } });
    // (2026-12-28: everyone has realistic hands now, and they press into the leather a little as fingers do: no more than on any other
    // wheel, tests/wheel-hands.mjs's 1 mm, and a glove's soft leather half a millimetre more. Until then Chad's one solid fist was let 12.2 mm in; the blocky fists' 0.4 mm stays for any without)
    if (least < tight) { tight = least; who0 = what; }
    assert.ok(least > (!look.real ? -0.0004 : look.gloves != null ? -0.0015 : -0.001), `${what}: ${(-least * 1000).toFixed(1)} mm into the grip`); assert.ok(touch.L > 3 && touch.R > 3, `${what}: both hands on the yoke ${JSON.stringify(touch)}`); assert.deepEqual({ wing, inPane, inDash }, { wing: 0, inPane: 0, inDash: 0 }, what); A.dispose();
  }
  console.log(`  ${WHO.length} pairs of hands: closest to the grip ${(tight * 1000).toFixed(2)} mm (${who0}); to the dash ${(clear * 1000).toFixed(0)} mm`);
});

const cost = (g) => { let calls = 0, tris = 0, bytes = 0; const seen = new Set(); g.traverse((o) => { if (!o.isMesh) return; calls++; tris += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; for (const m of [o.material].flat()) for (const t of Object.values(m)) if (t?.isTexture && !seen.has(t.source.uuid)) { seen.add(t.source.uuid); bytes += (t.image?.width ?? 0) * (t.image?.height ?? 0) * 4 * (t.generateMipmaps ? 4 / 3 : 1); } }); return { calls, tris, MB: bytes / 1048576 }; };
test('it costs no more than the donor\'s own cockpit, and every corner is finite', () => {
  for (const [quality, mirrors] of [['phone', 'env'], ['phone', 'live'], ['high', 'live']]) {
    const g = make(quality, mirrors).group, a = cost(g), b = cost(M.buildCockpit({ car: M.DONOR, quality, mirrors, body: false }).group), say = (c) => `${c.calls} draw calls, ${c.tris} triangles, ${c.MB.toFixed(1)} MB of textures`;
    console.log(`  ${quality} ${mirrors}: ${say(a)} (the Vela E's: ${say(b)})`);
    // (the brief's ceiling is the phone's; on High under half the draw calls and a third of the textures carry more triangles in the soft edges)
    assert.ok(a.calls <= b.calls && a.tris <= (quality === 'phone' ? b.tris : 52000) && a.MB <= b.MB, `${quality} ${mirrors}`);
    g.traverse((o) => { if (o.isMesh) for (const [k, at] of Object.entries(o.geometry.attributes)) assert.ok(at.array.every(Number.isFinite), `${o.name} ${k}`); });
    for (const n of ['cluster', 'windscreen', 'steering-wheel', 'cockpit-door', 'light-line', ...(mirrors === 'live' ? ['rear-view-mirror', 'door-mirror-left'] : [])]) assert.ok(g.getObjectByName(n), n);
  }
});
test('built after the donor\'s own cockpit, every part still has a shader that compiles: the cabin\'s light in it once', () => {
  // (the Halo's hides are copies of the shared ones. Once the Vela E's cockpit had been shown, its carpet and roof came with
  // the cabin's light already in them and took it a second time: the shader named one thing twice and the part was not drawn)
  for (const quality of ['phone', 'high']) {
    M.buildCockpit({ car: M.DONOR, quality, body: false }); const seen = new Set(); let lit = 0, near = 0;
    make(quality).group.traverse((o) => { for (const m of [o.material].flat()) if (m?.isMeshStandardMaterial && !seen.has(m)) {
      seen.add(m); const chunk = '#include <common>\n#include <begin_vertex>\n#include <project_vertex>\n#include <aomap_fragment>\n#include <emissivemap_fragment>\n#include <metalnessmap_fragment>\nvec3 totalDiffuse =', sh = { uniforms: {}, vertexShader: chunk, fragmentShader: chunk };
      m.onBeforeCompile(sh); for (const src of [sh.vertexShader, sh.fragmentShader]) { const names = [...src.matchAll(/(?:varying|uniform|attribute) \w+ (\w+)/g)].map((x) => x[1]); assert.equal(new Set(names).size, names.length, `${quality} ${o.name}: ${names.filter((n, i) => names.indexOf(n) !== i)}`); }
      if (sh.fragmentShader.includes('vCabinW')) lit++; if (sh.fragmentShader.includes('uHaloLine')) near++;
    } });
    assert.ok(lit >= 5, `${lit} parts take the cabin's light`); assert.ok(near >= 4, `${near} parts take the line's`);
  }
});
test('settled on its skids its floor, mats and pedals stay over the road', () => {
  const ck = make('high'), v = new M.Vector3(), drop = 0.148, low = {};
  ck.group.updateMatrixWorld(true);
  ck.group.traverse((o) => { if (!o.isMesh || !/^(carpet|grey)$/.test(o.name)) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); low[o.name] = Math.min(low[o.name] ?? 9, v.y - drop); } });
  assert.ok(low.carpet >= 0.03, `the floor at ${low.carpet} m over the road`);
});
test('the other cars\' cockpits and arms are untouched', () => {
  // (what is drawn of them: the hands keep a second pose in the same buffers, put away by the draw range, and that carries a 0.03 mm trace of the
  // poses asked for before it: until 2026-12-28 the sums took it in, so they hung on what a test had built first, here the Halo's hands)
  const sum = (g) => { const h = createHash('sha1'); g.updateMatrixWorld(true); g.traverse((o) => { h.update(o.name + o.type + o.matrixWorld.elements.join() + o.renderOrder + o.visible); if (!o.isMesh) return; for (const k of Object.keys(o.geometry.attributes).sort()) { const q = o.geometry.attributes[k], seen = part(o.geometry), a = seen ? q.array.slice() : q.array; h.update(k); if (seen) for (let i = 0; i < q.count; i++) if (!seen.has(i)) a.fill(0, i * q.itemSize, (i + 1) * q.itemSize); h.update(Buffer.from(a.buffer, a.byteOffset, a.byteLength)); } if (o.geometry.index) h.update(Buffer.from(o.geometry.index.array.buffer, 0, part(o.geometry) ? o.geometry.drawRange.count * o.geometry.index.array.BYTES_PER_ELEMENT : undefined)); for (const m of [].concat(o.material)) h.update([m.name, m.type, m.color?.getHex(), m.roughness, m.metalness, m.emissive?.getHex(), m.emissiveIntensity, m.envMapIntensity, m.opacity, m.side].join('|')); }); return h.digest('hex').slice(0, 16); };
  const now = {};   // (built after the Halo's, in one page: a hide of theirs it had changed would show)
  for (const car of M.CAR_IDS) for (const quality of ['phone', 'high']) {
    now[`${car} ${quality}`] = sum(M.cockpitFor(null, { car, quality, mirrors: 'live', body: false }).group);
    now[`arms ${car} ${quality}`] = sum(M.buildBlockyArms({ look: M.armLookOf(null, M.lookFor('closer', 'm', 1)), quality, room: M.shapeFor(car).armRoom, rim: car === 'rossini-scarlatta' ? 'scarlatta' : 'shared', roundTach: /gt|brio|corsa/.test(car) }).group);
  }
  assert.deepEqual(now, JSON.parse(readFileSync(new URL('./data/six-cockpits.json', import.meta.url), 'utf8')));
  assert.ok(M.cockpitFor('oc_vespera', { car: 'rossini-corsa', quality: 'phone', body: false }).group.userData.vespera, 'the Vespera keeps its own'); assert.equal(M.rimFor(''), undefined); assert.equal(M.rimFor('oc_vespera'), 'thin'); assert.equal(M.rimFor('oc_halo'), 'halo');
});
test('every build contains it or none does, by the one switch (rules.ts HALO)', async () => {
  const { resolveConfig } = await import('vite'), keys = ['VITE_OWNER_TEST_BUILD', 'VITE_PUBLIC_BUILD', 'VITE_IOS_APP', 'VITE_PAYMENTS_LIVE'], was = keys.map((k) => process.env[k]);
  try {
    for (const [owner, ios] of [[true, false], [false, false], [false, true]]) {
      Object.assign(process.env, { VITE_OWNER_TEST_BUILD: String(owner), VITE_PUBLIC_BUILD: String(!owner), VITE_IOS_APP: String(ios), VITE_PAYMENTS_LIVE: 'false' });
      const { define } = await resolveConfig({ mode: 'production' }, 'build'); assert.equal(define.__PRIVATE_GARAGE__, String(owner));
      const code = (await build({ stdin: { resolveDir: process.cwd(), contents: `export * from './src/preview/cockpits';` }, bundle: true, format: 'esm', platform: 'browser', write: false, minifySyntax: true, logLevel: 'error', loader, define: { ...define, 'import.meta.env': '{}' } })).outputFiles[0].text;
      for (const k of ['oc_halo', 'buildHaloCockpit', 'halo-line', 'halo-digits', 'light-line', 'TC and ABS off']) assert.equal(code.includes(k), HALO.on, `${k} (owner ${owner}, iOS ${ios})`); assert.ok(code.includes('oc_vespera'));
    }
  } finally { keys.forEach((k, i) => { if (was[i] === undefined) delete process.env[k]; else process.env[k] = was[i]; }); }
});
