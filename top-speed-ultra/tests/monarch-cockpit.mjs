// The OC Monarch's own cockpit (src/preview/cockpit-monarch.ts, reached through src/preview/cockpits.ts behind the private
// gate). Geometry and behaviour only: no browser, no build.   node tests/monarch-cockpit.mjs
// - the speed's figures, MPH alone under them (no gears: it is electric), the radio, the way ahead, the clock and the revs' line show the value the game sends;
// - the light: its two colours follow the hour on the car's clock and the heat; it swells with the station's own tempo,
//   breathes while the car stands, runs forward at a launch, goes amber on the side signalled in time with the lamps;
// - no light anywhere swings more than three times a second; reduced motion: nothing moves; a pause: nothing is written;
// - calm by day, the star of the show at night, the stars out by day; the leather takes the lines' own colours;
// - the driver sees the figures, the radio and the way ahead past the hands and the rim, and the dash stands no higher than the Halo's;
// - every character's hands close on the rim, and none goes through the spokes, the screen or the dash, turned to the stop;
// - its cost is no higher than the donor's own cockpit (the phone's), every corner is finite, every shader names a thing once;
// - the other cars' cockpits and arms are the ones filed in tests/data/six-cockpits.json, the Halo and the Vespera keep theirs;
// - the public and iOS builds do not contain it.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { build } from 'esbuild';

const any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 1 : k === 'data' ? new Uint8ClampedArray(4) : any), set: () => true, apply: () => any });
const ctx = (c) => new Proxy({}, { get: (_t, k) => (k === 'canvas' ? c : k === 'getImageData' || k === 'createImageData' ? (a, b, w, h) => ({ data: new Uint8ClampedArray((k === 'getImageData' ? w * h : a * b) * 4) }) : any), set: () => true });
globalThis.document = { createElement: () => { const c = { width: 1, height: 1, style: {} }; c.getContext = () => ctx(c); return c; }, createElementNS: () => ({ style: {} }), getElementById: () => null };
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; globalThis.window ??= globalThis;
const loader = Object.fromEntries(['webp', 'png', 'jpg', 'm4a', 'mp3', 'css', 'html', 'glb'].map((k) => [`.${k}`, 'empty']));
const { outputFiles } = await build({
  stdin: { contents: `export { buildCockpit } from './src/preview/cockpit'; export { cockpitFor, rimFor } from './src/preview/cockpits'; export * from './src/preview/cockpit-monarch'; export { STATIONS } from './src/game/audio/Radio';
    export { CAR_IDS, shapeFor } from './src/preview/car-shape'; export * from './src/preview/spec'; export { buildBlockyArms, armLookOf } from './src/onfoot/blocky/arms'; export { FACE_IDS } from './src/onfoot/blocky/faces'; export { lookFor } from './src/game/drivers';
    export { Vector3, Matrix4, Euler } from 'three';`, resolveDir: process.cwd() },
  bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'error', loader, define: { 'import.meta.env': '{}', __IOS_APP__: 'false', __PRIVATE_GARAGE__: 'true', __HALO__: 'true' },
});
const M = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
/** the points a mesh draws: the hands keep a second pose in the same buffers, put away by the draw range until a hand moves */
const drawn = (g) => { const n = g.index ? Math.min(g.index.count, g.drawRange.count) : 0; return g.index ? new Set(g.index.array.subarray(0, n)) : null; };
/** the same for the hands alone (their `aHand`), whose other pose is in the buffers beside the drawn one; null for anything else */
const part = (g) => (g.attributes.aHand ? drawn(g) : null);
const DONOR = 'vela-e', X = M.WHEEL_AT.x, make = (quality = 'phone', mirrors = 'env', body = 'oc_monarch') => M.cockpitFor(body, { car: DONOR, quality, mirrors, body: false });
const read = (ck) => ck.group.userData.monarch(), step = (ck, s, held) => { for (let i = 0; i < Math.round(s * 60); i++) ck.update(1 / 60, held); }, run = (ck, s, d = {}) => { ck.setInstruments(d); step(ck, s); return read(ck); };
const near = (a, b, e, w) => assert.ok(Math.abs(a - b) <= e, `${w}: ${a} for ${b}`);
const REST = { mph: 0, rpm: 900, rpmFrac: 0.1, kw: 0, kwMax: 780, gear: '1', clock: '11:00 PM', tempF: 71, tripMi: 0, tcs: true, abs: true, lamps: 0, wet: 0, signal: 0, blink: false, heat: 0, near: -1, gy: 0, station: 0, call: '', turn: '', nextMi: 0, road: 'I-405 North', navTo: '', dest: '' };
const DRIVE = { ...REST, mph: 60 };
const night = (d = DRIVE, still = false) => { const ck = make(); ck.setHour(0); ck.wake(still); run(ck, 4, d); return ck; };
// the light as drawn: each strip's brightest corner, with the place it stands
const strips = (ck) => read(ck).lights.flatMap((L) => { const C = L.mesh.geometry.attributes.color.array, P = L.mesh.geometry.attributes.position.array; return L.col.map((s) => { let b = 0, k = -1; for (let j = 0; j < s.n; j++) if (L.k[s.a + j] > k) { k = L.k[s.a + j]; b = (s.a + j) * 3; } return { zone: s.zone, at: s.at, side: s.side, x: P[b], y: P[b + 1], z: P[b + 2], rgb: [C[b], C[b + 1], C[b + 2]], k }; }); });
const lum = (q) => q.rgb[0] + q.rgb[1] + q.rgb[2], mean = (l) => l.reduce((a, q) => a + lum(q), 0) / l.length, zone = (ck, z) => strips(ck).filter((q) => q.zone === z && q.k > 0.2), hue = (l) => { const s = [0, 1, 2].map((n) => l.reduce((a, q) => a + q.rgb[n], 0)), t = s[0] + s[1] + s[2]; return s.map((v) => v / t); };
// a card's corners on the glass: its width, and the cell of the sheet it shows
const CARDS = { d0: 1, d1: 1, d2: 1, revs: 4, gear: 3, radio: 4, beat: 3, way: 4, hour: 4 };
const card = (ck, k) => { const a = read(ck).cards[k], n = CARDS[k], g = ck.group.getObjectByName('cluster').geometry, p = g.attributes.position, t = g.attributes.uv; return { w: p.getX(a + n * 2) - p.getX(a), u: t.getX(a), pts: Array.from({ length: (n + 1) * 2 }, (_, i) => new M.Vector3().fromBufferAttribute(p, a + i)) }; };
const shown = (ck) => ['d0', 'd1', 'd2'].map((k) => card(ck, k)).filter((c) => c.w > 1e-4).map((c) => Math.round(c.u * M.SHEET.w / M.SHEET.cell)).join('');

test('the screen shows the game\'s own values', () => {
  const ck = make(); for (const mph of [0, 7, 65, 142, 208]) { const s = run(ck, 0.3, { ...REST, mph }); assert.equal(s.speed, String(mph)); assert.equal(shown(ck), String(mph), 'the figures on the glass'); }
  assert.equal(run(ck, 0.3, { gear: 'R', mph: -4 }).words.gear, 'REVERSE'); assert.equal(shown(ck), '4');
  for (const [d, w] of [[{ gear: '1' }, 'MPH'], [{ gear: '3' }, 'MPH'], [{ tcs: false }, 'TC OFF'], [{ tcs: true, abs: false }, 'ABS OFF'], [{ tcs: false }, 'TC AND ABS OFF']]) assert.equal(run(ck, 0.3, d).words.gear, w);
  assert.equal(run(ck, 0.3, REST).words.radio, 'Radio off'); assert.ok(card(ck, 'beat').w < 1e-6, 'and no line under it'); assert.equal(run(ck, 0.3, { station: 88.3, call: 'KNYN' }).words.radio, 'KNYN 88.3');
  assert.equal(read(ck).words.way, 'I-405 North'); assert.equal(run(ck, 0.3, { turn: 'right', nextMi: 0.42, navTo: 'Ball Road', dest: 'Vega' }).words.way, 'right 0.4 mi Ball Road'); assert.equal(run(ck, 0.3, { nextMi: 0.06 }).words.way, 'right 300 ft Ball Road');
  assert.equal(run(ck, 0.3, { clock: '3:07 PM', tempF: 68.4, tripMi: 12.44 }).words.hour, '3:07 PM 68°F 12.4 mi');
  for (const f of [0.2, 0.55, 0.95]) { run(ck, 1, { rpmFrac: f }); near(card(ck, 'revs').w, M.PARTS.bar.w * f, 0.002, 'the revs\' line'); }
  const c = ck.group.getObjectByName('cluster').geometry.attributes.color, a = read(ck).cards.revs; assert.ok(c.getX(a) > 0.9 && c.getY(a) < 0.1, 'red at the redline'); const n = read(ck).draws; step(ck, 2); run(ck, 1, { mph: 99 }); assert.equal(read(ck).draws, n, 'no word changed: the sheet is not drawn again');
});
test('two colours for the hour on the car\'s clock', () => {
  assert.equal(M.hourOf('12:15 AM'), 0.25); assert.equal(M.hourOf('12:30 PM'), 12.5); assert.equal(M.hourOf('7:30 PM'), 19.5); assert.equal(M.hourOf(''), -1);
  const ck = night(), at = (clock) => { run(ck, 14, { clock }); return [hue(zone(ck, 0)), hue(zone(ck, 1))]; };
  const [a, b] = at('11:00 PM'); assert.ok(a[2] > a[0] * 1.6 && a[2] > a[1] * 4, `violet at eleven: ${a}`); assert.ok(b[0] > 0.55 && b[2] < 0.15, `gold low down: ${b}`);
  const [d] = at('7:30 PM'); assert.ok(d[0] > 0.6 && d[2] < 0.15, `amber at sunset: ${d}`); const [n] = at('12:30 PM'); assert.ok(n[0] < 0.55 && n[1] > 0.28, `champagne at noon: ${n}`);
  const fresh = make(); fresh.setHour(0); fresh.update(1 / 60); run(fresh, 0.1, { clock: '11:00 PM' }); assert.equal(read(fresh).hour, 23, 'the first clock it is told, at once: no run through the afternoon');
  let last = null; for (let h = 0; h < 24; h += 0.05) { const A = [], B = []; M.colorsAt(h, A, B); if (last) A.concat(B).forEach((v, i) => assert.ok(Math.abs(v - last[i]) < 0.06, `no jump at ${h}`)); last = A.concat(B); }
  const A = [], B = []; M.colorsAt(0, A, B); M.colorsAt(23.999, last = [], []); A.forEach((v, i) => near(v, last[i], 0.01, 'midnight joins up'));
});
test('the heat: red above, and at five blue below', () => {
  const ck = night(), v = [0, 1, 2, 3, 4, 5].map((heat) => { run(ck, 5, { heat, near: 400 }); return [hue(zone(ck, 0))[0], hue(zone(ck, 1))[2]]; });
  for (let i = 1; i < 6; i++) assert.ok(v[i][0] > v[i - 1][0], `redder at each level: ${v}`); assert.ok(v[5][0] > 0.93 && v[5][1] > 0.8, `${v[5]}`);
  const m = make(); m.setHour(0); m.wake(true); run(m, 4, { ...DRIVE, heat: 5, near: 400 }); const far = mean(zone(m, 0)); run(m, 4, { near: 12 }); assert.ok(mean(zone(m, 0)) > far * 1.2, 'brighter as they close in'); run(m, 8, { heat: 0, near: 12 }); assert.ok(hue(zone(m, 0))[2] > 0.5, 'a patrol car that is not after you says nothing');
});
// the light over a stretch of time, sixty times a second, and how often it swings: peaks that stand over their valleys
const trace = (ck, sec, z = 1) => Array.from({ length: Math.round(sec * 60) }, () => { step(ck, 1 / 60); return mean(zone(ck, z)); });
const swings = (l) => { const hi = Math.max(...l), lo = Math.min(...l), t = (hi - lo) * 0.3; if (hi - lo < hi * 0.02) return 0; let n = 0, up = true, m = l[0]; for (const v of l) { if (up) { m = Math.max(m, v); if (v < m - t) { n++; up = false; m = v; } } else { m = Math.min(m, v); if (v > m + t) { up = true; m = v; } } } return n; };
test('it swells with the station\'s own tempo, never faster than twice a second', () => {
  for (const s of M.STATIONS) { const ck = night(DRIVE); run(ck, 2, { station: +s.freq, call: s.call }); const l = trace(ck, 12), want = s.bpm / 60 > M.BEAT_MAX ? s.bpm / 120 : s.bpm / 60; near(swings(l) / 12, want, 0.12, `${s.call} at ${s.bpm} beats a minute`); assert.ok(Math.max(...l) > Math.min(...l) * 1.35, 'and it shows'); }
  const ck = night(DRIVE); run(ck, 1, { station: 96.9, call: 'KFWY', beat: 7 }); const v = read(ck).beat; run(ck, 1, { beat: 7.12 }); assert.ok(read(ck).beat > v + 0.4, 'the radio\'s own place in the music, where the game sends it');
  const off = night(DRIVE); assert.equal(swings(trace(off, 5)), 0, 'radio off: steady');
});
test('it breathes while the car stands, and runs forward at a launch', () => {
  const ck = night(REST); step(ck, 3); const l = trace(ck, M.BREATH * 3, 0); assert.equal(swings(l), 3, 'one breath every BREATH seconds'); assert.ok(Math.min(...l) < Math.max(...l) * 0.7);
  run(ck, 0.1, { mph: 1.5, gy: 0.5 }); run(ck, 0.1, { mph: 6, gy: 0.6 }); assert.equal(read(ck).runs, 1, 'a launch'); const where = []; for (let i = 0; i < 40; i++) { step(ck, 1 / 60); const z = zone(ck, 0); where.push(z.reduce((a, q) => (lum(q) / q.k > lum(a) / a.k ? q : a)).at); }
  assert.ok(where[6] < 0.35 && Math.max(...where) > 0.85, `from the back of the doors to the screen: ${where.filter((_, i) => i % 6 === 0)}`); step(ck, 2); assert.equal(read(ck).running, false); run(ck, 2, { mph: 60 }); assert.equal(swings(trace(ck, 4, 0)), 0, 'then steady'); assert.equal(read(ck).runs, 1, 'once');
  run(ck, 2, { ...REST }); run(ck, 0.5, { mph: -5, gear: 'R', gy: -0.3 }); assert.equal(read(ck).runs, 1, 'not in reverse');
});
test('the signal: amber on its own side, in time with the lamps', () => {
  const amber = (q) => q.rgb[0] > 0.5 * q.k && q.rgb[2] < q.rgb[0] * 0.1 && q.rgb[1] > q.rgb[0] * 0.2;
  for (const side of [-1, 1]) { const ck = night(); run(ck, 1, { signal: side }); assert.ok(!zone(ck, 0).some(amber), 'nothing between the flashes'); run(ck, 0.3, { blink: true }); const on = zone(ck, 0).filter(amber); assert.ok(on.length > 20 && on.every((q) => Math.sign(q.side) === side && (q.x - X) * side > 0), 'its own side alone'); assert.ok(on.some((q) => q.z > 0.3), 'the door too'); run(ck, 0.6, { blink: false }); assert.ok(!zone(ck, 0).some(amber), 'and out with the lamp'); }
});
test('nothing anywhere swings three times a second', () => {
  for (const d of [{ heat: 5, near: 20, station: 96.9 }, { heat: 5, near: 20, station: 101.5, mph: 0 }, { station: 88.3, mph: 0 }]) {
    const ck = night({ ...DRIVE, ...d }), Ls = read(ck).lights, seen = []; step(ck, 1); for (let i = 0; i < 240; i++) { if (i === 60) ck.setInstruments({ mph: 8, gy: 0.6 }); step(ck, 1 / 60); seen.push(Ls.map((L) => L.mesh.geometry.attributes.color.array.slice())); }
    Ls.forEach((L, n) => { for (let c = 0; c < L.col.length; c += 5) { const s = L.col[c]; let b = 0, k = -1; for (let j = 0; j < s.n; j++) if (L.k[s.a + j] > k) { k = L.k[s.a + j]; b = (s.a + j) * 3; } if (k < 0.2) continue; const l = seen.map((x) => x[n][b] + x[n][b + 1] + x[n][b + 2]); for (let w = 0; w + 60 <= l.length; w += 30) assert.ok(swings(l.slice(w, w + 60)) <= 3, `${JSON.stringify(d)}: ${swings(l.slice(w, w + 60))} in a second at strip ${c}`); } });
  }
});
test('start-up, reduced motion and a pause', () => {
  const ck = night(); const full = mean(zone(ck, 0)); ck.wake(false); step(ck, 0.45); const z = zone(ck, 0), lit = (f) => { const l = z.filter(f); return l.reduce((a, q) => a + lum(q) / q.k, 0) / l.length; }; assert.ok(lit((q) => q.at > 0.95) > lit((q) => q.at < 0.3) * 3 + 0.01, 'it opens at the screen'); assert.ok(mean(strips(ck).filter((q) => q.zone === 2)) < 0.01, 'the stars after it'); step(ck, 2); near(mean(zone(ck, 0)), full, full * 0.02, 'and settles'); assert.equal(read(ck).waking, false);
  const still = night({ ...REST, station: 96.9, heat: 5, near: 10 }, true); step(still, 4); const v = read(still).lights.map((L) => L.mesh.geometry.attributes.color.version), g = still.group.getObjectByName('cluster').geometry.attributes.position.version; step(still, 3); assert.deepEqual(read(still).lights.map((L) => L.mesh.geometry.attributes.color.version), v, 'reduced motion: no breath, beat, pulse or twinkle'); assert.equal(still.group.getObjectByName('cluster').geometry.attributes.position.version, g);
  run(still, 1, { mph: 9, gy: 0.6 }); assert.equal(read(still).runs, 0, 'and no run'); still.wake(true); step(still, 0.1); assert.equal(read(still).waking, false);
  const p = night({ ...REST, station: 96.9 }), w = read(p).lights.map((L) => L.mesh.geometry.attributes.color.version); step(p, 2, true); assert.deepEqual(read(p).lights.map((L) => L.mesh.geometry.attributes.color.version), w, 'paused: the light stands'); p.setInstruments({ station: 88.3, call: 'KNYN' }); step(p, 0.1, true); assert.equal(read(p).words.radio, 'KNYN 88.3', 'but the radio can be tuned');
});
test('calm by day, a lounge at night; the leather takes the light\'s own colours', () => {
  const ck = make(); ck.setHour(1); ck.wake(true); run(ck, 6, { ...DRIVE, clock: '12:30 PM' }); const day = mean(zone(ck, 0)), stars = () => mean(strips(ck).filter((q) => q.zone === 2)), sh = { uniforms: {}, vertexShader: '', fragmentShader: '' }; assert.equal(stars(), 0, 'no stars by day');
  ck.group.getObjectByName('quilt').material.onBeforeCompile(sh); const A = sh.uniforms.uMonA.value, B = sh.uniforms.uMonB.value; assert.ok(A.length() < 1e-3 && B.length() < 1e-3, 'nothing cast by day');
  ck.setHour(0); run(ck, 8, { clock: '11:00 PM' }); assert.ok(mean(zone(ck, 0)) > day * 2.2, 'the light comes up'); assert.ok(stars() > 0.2, 'and the stars'); assert.ok(A.z > A.x * 1.6 && A.z > 0.5, 'violet on the leather'); assert.ok(B.x > B.z * 3, 'gold in the footwells'); const t = ck.group.userData.cabinTint; assert.ok(t.b > t.g && Math.max(t.r, t.g, t.b) < 0.45, 'a dim violet room');
});

const soup = (root, skip = /glass|windscreen|light-lines|door-lines|cluster/i) => { const out = []; root.updateMatrixWorld(true); root.traverse((o) => { if (!o.isMesh || skip.test(o.name)) return; const p = o.geometry.attributes.position, ix = o.geometry.index, vs = []; for (let i = 0; i < p.count; i++) { const v = new M.Vector3().fromBufferAttribute(p, i); if (o.isSkinnedMesh) o.applyBoneTransform(i, v); vs.push(v.applyMatrix4(o.matrixWorld)); } const n = ix ? ix.count : p.count; for (let i = 0; i < n; i += 3) out.push([0, 1, 2].map((k) => vs[ix ? ix.getX(i + k) : i + k])); }); return out; };
const WHO = [...M.FACE_IDS.map((id) => [id, M.armLookOf(id, M.lookFor('closer', 'm', 1))]), ...['closer', 'ace', 'wrench'].flatMap((d) => ['m', 'f'].map((p) => [`${d} ${p}`, M.armLookOf(null, M.lookFor(d, p, 1))]))];
const hands = (look, quality = 'phone') => M.buildBlockyArms({ look, quality, rim: M.rimFor('oc_monarch'), room: M.shapeFor(DONOR).armRoom });
test('the driver sees the figures, the radio, the way ahead and the road', () => {
  const ck = make(), E = M.EYE, d = new M.Vector3(), e1 = new M.Vector3(), e2 = new M.Vector3(), h = new M.Vector3(), s = new M.Vector3(), q = new M.Vector3(); run(ck, 1, { ...REST, mph: 188 });
  const hidden = (P, tris) => { d.subVectors(P, E); for (const [a, b, c] of tris) { e1.subVectors(b, a); e2.subVectors(c, a); h.crossVectors(d, e2); const det = e1.dot(h); if (Math.abs(det) < 1e-10) continue; s.subVectors(E, a); const u = s.dot(h) / det; if (u < 0 || u > 1) continue; q.crossVectors(s, e1); const v = d.dot(q) / det; if (v < 0 || u + v > 1) continue; const t = e2.dot(q) / det; if (t > 0 && t < 0.995) return true; } return false; };
  const room = soup(ck.group), grid = (k, m = 0.94) => { const p = card(ck, k).pts, n = p.length, [a, b, c, e] = [p[0], p[1], p[n - 2], p[n - 1]], out = []; for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) { const u = 0.5 + (i / 6 - 0.5) * m, v = 0.5 + (j / 4 - 0.5) * m; out.push(a.clone().lerp(c, u).lerp(b.clone().lerp(e, u), v).add(new M.Vector3(0, 0.0005, 0.002))); } return out; };
  for (const [who, look] of [WHO[0], WHO.find(([w]) => w === 'chad'), WHO.find(([w]) => w === 'ace m')]) {
    const A = hands(look); A.setWheelAngle(0, 0); const all = [...room, ...soup(A.group)], share = (k, m) => { const g = grid(k, m); return g.filter((p) => hidden(p, all)).length / g.length; };
    // (a figure is 122 of its cell's 160 pixels high, 70 of its 100 wide)
    for (const k of ['d0', 'd1', 'd2']) assert.equal(share(k, 0.7), 0, `${who}: the speed's ${k}`); assert.equal(share('gear', 0.7), 0, `${who}: the word MPH`); assert.ok(share('hour') <= 0.03, `${who}: the clock`);
    const r = share('radio'), w = share('way', 0.86); assert.ok(r <= 0.3, `${who}: ${r} of the radio hidden`); assert.ok(w <= 0.12, `${who}: ${w} of the way ahead hidden`); console.log(`  ${who}: of the radio's corner ${Math.round(r * 100)} % behind the hand, of the way ahead ${Math.round(w * 100)} %`); A.dispose();
  }
  // the road: how high the dash stands from the driver's eye, against the Halo's (its pane included)
  const top = (g) => { let t = -9; g.updateMatrixWorld(true); g.traverse((o) => { if (!o.isMesh || /windscreen|sideGlass|frit|head|mirror/.test(o.name)) return; let up = o; while (up && up.name !== 'steering-wheel') up = up.parent; if (up) return; const p = o.geometry.attributes.position, v = new M.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); if (v.z < -0.6 && v.z > -0.96 && v.y < 1.0 && Math.abs(v.x - E.x) < 0.42) t = Math.max(t, Math.atan2(v.y - E.y, E.z - v.z) * 180 / Math.PI); } }); return t; };
  const me = top(ck.group), halo = top(make('phone', 'env', 'oc_halo').group); console.log(`  the dash's top ${(-me).toFixed(1)} degrees under the horizon (the Halo's, with its pane, ${(-halo).toFixed(1)})`); assert.ok(me <= halo + 0.01, `${me} over ${halo}`);
});
test('every character\'s hands close on the rim, and none goes through the spokes, the screen or the dash', () => {
  const D = M.shapeFor(DONOR).cabinW, v = new M.Vector3(), w = new M.Vector3(), S = M.SCREEN, sl = Math.sin(S.lean), cl = Math.cos(S.lean), stop = M.WHEEL_MAX, K = M.SPOKES; let tight = 9, who0 = '', clear = 9;
  for (const [who, look] of WHO) for (const quality of ['phone', 'high']) for (const turn of [-stop, -0.3, 0, 0.3, stop]) {
    const A = hands(look, quality); A.setWheelAngle(turn, 0); A.group.updateMatrixWorld(true); const what = `${who} ${quality} ${turn}`, inv = new M.Matrix4().makeRotationFromEuler(new M.Euler(M.WHEEL_TILT, 0, 0)).setPosition(M.WHEEL_AT).multiply(new M.Matrix4().makeRotationZ(turn)).invert(), touch = { L: 0, R: 0 }; let least = 9, spoke = 0, inDash = 0;
    A.group.traverse((o) => { if (!o.isMesh) return; const g = o.geometry, p = g.attributes.position; for (const i of drawn(g) ?? Array.from({ length: p.count }, (_, q) => q)) {
      v.fromBufferAttribute(p, i); if (o.isSkinnedMesh) o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld);
      const b = 0.09 * Math.pow(Math.min(1, Math.abs(v.x) / D), 2.3), e = (v.y - S.y) * sl + (v.z - b - S.z) * cl; if (Math.abs((v.y - S.y) * cl - (v.z - b - S.z) * sl) < S.h / 2 + 0.01) { clear = Math.min(clear, e); if (e < 0.002) inDash++; } if (v.y < 0.731 && v.y > 0.6 && v.z < -0.65 + b) inDash++;
      w.copy(v).applyMatrix4(inv); if (Math.abs(w.x) < K.x0 && Math.abs(w.y - K.yc(w.x)) < K.half(w.x) + 0.001 && Math.abs(w.z + 0.004) < K.th(w.x) + 0.001) spoke++;
      const r = Math.hypot(w.x, w.y), d = Math.hypot(r - M.RIM_R, w.z) - M.THIN_RIM; if (d < least) least = d; if (d < M.THIN_RIM * 0.5) touch[w.x < 0 ? 'L' : 'R']++;
    } });
    // (as deep as the approved hands press on every wheel: a bare hand under 0.6 mm, a glove's leather under 1.4)
    if (least < tight) { tight = least; who0 = what; } assert.ok(least > (look.gloves != null ? -0.0014 : -0.0006), `${what}: ${(-least * 1000).toFixed(1)} mm into the rim`); assert.ok(touch.L > 3 && touch.R > 3, `${what}: both hands on the rim ${JSON.stringify(touch)}`); assert.deepEqual({ spoke, inDash }, { spoke: 0, inDash: 0 }, what); A.dispose();
  }
  console.log(`  ${WHO.length} pairs of hands: closest to the rim ${(tight * 1000).toFixed(2)} mm (${who0}); to the screen ${(clear * 1000).toFixed(0)} mm`);
});

const cost = (g) => { let calls = 0, tris = 0, bytes = 0; const seen = new Set(); g.traverse((o) => { if (!o.isMesh) return; calls++; tris += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; for (const m of [o.material].flat()) for (const t of Object.values(m)) if (t?.isTexture && !seen.has(t.source.uuid)) { seen.add(t.source.uuid); bytes += (t.image?.width ?? 0) * (t.image?.height ?? 0) * 4 * (t.generateMipmaps ? 4 / 3 : 1); } }); return { calls, tris, MB: bytes / 1048576 }; };
test('it costs no more than the donor\'s own cockpit, and every corner is finite', () => {
  for (const [quality, mirrors] of [['phone', 'env'], ['phone', 'live'], ['high', 'live']]) {
    const g = make(quality, mirrors).group, a = cost(g), b = cost(M.buildCockpit({ car: DONOR, quality, mirrors, body: false }).group), say = (c) => `${c.calls} draw calls, ${c.tris} triangles, ${c.MB.toFixed(1)} MB of textures`; console.log(`  ${quality} ${mirrors}: ${say(a)} (the Vela E's: ${say(b)})`);
    // (the brief's ceiling is the phone's; High has the Halo's own allowance, 52,000)
    assert.ok(a.calls <= b.calls && a.tris <= (quality === 'phone' ? b.tris : 52000) && a.MB <= b.MB, `${quality} ${mirrors}`);
    g.traverse((o) => { if (o.isMesh) for (const [k, at] of Object.entries(o.geometry.attributes)) assert.ok(at.array.every(Number.isFinite), `${o.name} ${k}`); });
    for (const n of ['cluster', 'windscreen', 'steering-wheel', 'cockpit-door', 'light-lines', 'door-lines', ...(mirrors === 'live' ? ['rear-view-mirror', 'door-mirror-left'] : [])]) assert.ok(g.getObjectByName(n), n);
  }
});
test('built after the donor\'s own cockpit, every part still has a shader that names each thing once', () => {
  for (const quality of ['phone', 'high']) {
    M.buildCockpit({ car: DONOR, quality, body: false }); const seen = new Set(); let lit = 0, lines = 0;
    make(quality).group.traverse((o) => { for (const m of [o.material].flat()) if (m?.isMeshStandardMaterial && !seen.has(m)) {
      seen.add(m); const chunk = '#include <common>\n#include <begin_vertex>\n#include <project_vertex>\n#include <aomap_fragment>\n#include <emissivemap_fragment>\nvec3 totalDiffuse =', sh = { uniforms: {}, vertexShader: chunk, fragmentShader: chunk };
      m.onBeforeCompile(sh); for (const src of [sh.vertexShader, sh.fragmentShader]) { const names = [...src.matchAll(/(?:varying|uniform|attribute) \w+ (\w+)/g)].map((x) => x[1]); assert.equal(new Set(names).size, names.length, `${quality} ${o.name}: ${names.filter((n, i) => names.indexOf(n) !== i)}`); }
      if (sh.fragmentShader.includes('vCabinW')) lit++; if (sh.fragmentShader.includes('uMonA')) lines++;
    } });
    assert.ok(lit >= 6, `${lit} parts take the cabin's light`); assert.ok(lines >= 6, `${lines} parts take the lines'`);
  }
});
test('settled on its pads its floor stays over the road, and the driver\'s light swings with the door', () => {
  const ck = make('high'), v = new M.Vector3(); let low = 9; ck.group.updateMatrixWorld(true); ck.group.traverse((o) => { if (!o.isMesh || o.name !== 'carpet') return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) low = Math.min(low, v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).y - 0.148); }); assert.ok(low >= 0.03, `the floor at ${low} m over the road`);
  assert.equal(ck.group.getObjectByName('door-lines').parent, ck.door); const p = ck.group.getObjectByName('light-lines').geometry.attributes.position; for (let i = 0; i < p.count; i++) assert.ok(!(p.getX(i) < -0.8 && p.getZ(i) > -0.55 && p.getY(i) < 1 && p.getY(i) > 0.5), 'nothing of the driver\'s door is left behind');
});
test('the other cars\' cockpits and arms are untouched', () => {
  // (what is drawn of them: the hands keep a second pose in the same buffers, put away by the draw range, and that carries a 0.03 mm trace of the
  // poses asked for before it: until 2026-12-28 the sums took it in, so they hung on what a test had built first, here the Monarch's hands)
  const sum = (g) => { const h = createHash('sha1'); g.updateMatrixWorld(true); g.traverse((o) => { h.update(o.name + o.type + o.matrixWorld.elements.join() + o.renderOrder + o.visible); if (!o.isMesh) return; for (const k of Object.keys(o.geometry.attributes).sort()) { const q = o.geometry.attributes[k], seen = part(o.geometry), a = seen ? q.array.slice() : q.array; h.update(k); if (seen) for (let i = 0; i < q.count; i++) if (!seen.has(i)) a.fill(0, i * q.itemSize, (i + 1) * q.itemSize); h.update(Buffer.from(a.buffer, a.byteOffset, a.byteLength)); } if (o.geometry.index) h.update(Buffer.from(o.geometry.index.array.buffer, 0, part(o.geometry) ? o.geometry.drawRange.count * o.geometry.index.array.BYTES_PER_ELEMENT : undefined)); for (const m of [].concat(o.material)) h.update([m.name, m.type, m.color?.getHex(), m.roughness, m.metalness, m.emissive?.getHex(), m.emissiveIntensity, m.envMapIntensity, m.opacity, m.side].join('|')); }); return h.digest('hex').slice(0, 16); }, now = {};
  for (const car of M.CAR_IDS) for (const quality of ['phone', 'high']) {
    now[`${car} ${quality}`] = sum(M.cockpitFor(null, { car, quality, mirrors: 'live', body: false }).group);
    now[`arms ${car} ${quality}`] = sum(M.buildBlockyArms({ look: M.armLookOf(null, M.lookFor('closer', 'm', 1)), quality, room: M.shapeFor(car).armRoom, rim: car === 'rossini-scarlatta' ? 'scarlatta' : 'shared', roundTach: /gt|brio|corsa/.test(car) }).group);
  }
  assert.deepEqual(now, JSON.parse(readFileSync(new URL('./data/six-cockpits.json', import.meta.url), 'utf8')));
  assert.ok(M.cockpitFor('oc_vespera', { car: 'rossini-corsa', quality: 'phone', body: false }).group.userData.vespera); assert.ok(make('phone', 'env', 'oc_halo').group.userData.halo); assert.equal(M.rimFor(''), undefined); assert.equal(M.rimFor('oc_monarch'), 'thin'); assert.equal(M.rimFor('oc_halo'), 'halo');
});
test('the public and iOS builds do not contain it', async () => {
  const { resolveConfig } = await import('vite'), keys = ['VITE_OWNER_TEST_BUILD', 'VITE_PUBLIC_BUILD', 'VITE_IOS_APP', 'VITE_PAYMENTS_LIVE'], was = keys.map((k) => process.env[k]);
  try {
    for (const [owner, ios] of [[true, false], [false, false], [false, true]]) {
      Object.assign(process.env, { VITE_OWNER_TEST_BUILD: String(owner), VITE_PUBLIC_BUILD: String(!owner), VITE_IOS_APP: String(ios), VITE_PAYMENTS_LIVE: 'false' });
      const { define } = await resolveConfig({ mode: 'production' }, 'build'); assert.equal(define.__PRIVATE_GARAGE__, String(owner));
      const code = (await build({ stdin: { resolveDir: process.cwd(), contents: `export * from './src/preview/cockpits';` }, bundle: true, format: 'esm', platform: 'browser', write: false, minifySyntax: true, logLevel: 'error', loader, define: { ...define, 'import.meta.env': '{}' } })).outputFiles[0].text;
      for (const k of ['oc_monarch', 'buildMonarchCockpit', 'monarch-lines', 'monarch-screen', 'door-lines', 'TC AND ABS OFF']) assert.equal(code.includes(k), owner, `${k} (owner ${owner}, iOS ${ios})`); assert.ok(code.includes('oc_vespera'));
    }
  } finally { keys.forEach((k, i) => { if (was[i] === undefined) delete process.env[k]; else process.env[k] = was[i]; }); }
});
test('its pictures stay out of the public builds, even once the Halo is open to players', async () => {
  const { outputFiles: [f] } = await build({ entryPoints: ['src/ultra/garageBuild.ts'], bundle: true, format: 'esm', write: false, logLevel: 'error' }), { studyPictures } = await import('data:text/javascript;base64,' + Buffer.from(f.text).toString('base64'));
  const out = (halo, studies) => ['oc_halo', 'oc_monarch', 'oc_vespera'].map((n) => studyPictures(halo, studies).load(`/x/${n}.webp`) != null);
  assert.deepEqual(out(false, false), [true, true, false]); assert.deepEqual(out(true, false), [false, true, false]); assert.deepEqual(out(true, true), [false, false, false]);
});
