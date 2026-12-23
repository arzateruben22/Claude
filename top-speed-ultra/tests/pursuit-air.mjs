// The Pursuit's air show (src/game/pursuit/show/air*.ts), in Node, no browser: the real roads, the real rules (Chase, Jets,
// Searchlight), the show's own frame() with a camera and a sky made of plain colours. What it proves: what each heat has in
// the air, that the jets are over you on the rules' boom, that nothing flies low enough to stand in front of the road, that
// nothing blinks more than three times a second, and what a frame costs. How it looks is the frames' job.
//   node tests/pursuit-air.mjs
import { build } from 'esbuild';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), out = join(root, 'tests', 'out'); mkdirSync(out, { recursive: true });
const file = join(out, `air.${process.pid}.mjs`); process.on('exit', () => rmSync(file, { force: true }));
const r = await build({ stdin: { resolveDir: root, loader: 'ts', contents: `export * as THREE from 'three'; export { Network } from './src/game/world/Network'; export { Chase } from './src/game/pursuit/Chase'; export { CHASE } from './src/game/pursuit/table';
  export { AirShow } from './src/game/pursuit/show/airShow'; export { airGeometry } from './src/game/pursuit/show/airModels'; export { K } from './src/game/pursuit/show/airShader';` },
  define: { 'import.meta.env': '{}' }, format: 'esm', platform: 'node', bundle: true, write: false, logLevel: 'error', loader: { '.webp': 'empty', '.png': 'empty', '.jpg': 'empty', '.json': 'json' } });
writeFileSync(file, r.outputFiles[0].text);
const { THREE, Network, Chase, CHASE, AirShow, airGeometry, K } = await import(pathToFileURL(file).href);
let pass = 0, fail = 0;
const check = (name, fn) => { try { const n = fn(); pass++; console.log(`  PASS  ${name}${n ? ': ' + n : ''}`); } catch (e) { fail++; console.log(`  FAIL  ${name}: ${e.message}`); } };
const expect = (c, m) => { if (!c) throw new Error(m); };
const f1 = (x) => x.toFixed(1), DEG = 180 / Math.PI;
const net = await Network.load();

// a run: the car down the middle of a real freeway at `v`, the show drawn at `fps`
function world({ label = 'I-405 North', at = 0.12, v = 55, day = 0, still = false, high = true, street = false, aspect = 0.46, outside = false } = {}) {
  const path = net.mains.find((p) => p.label === label), scene = new THREE.Scene(); scene.fog = new THREE.Fog(0x0b111c, 200, 1500); scene.background = new THREE.Color(0x0b111c);
  const cols = () => new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
  const sky = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: { skyGain: { value: 1 }, skySat: { value: 1 }, skyGlow: { value: new THREE.Color(0, 0, 0) } } }));
  const env = { daylight: day, hemi: new THREE.HemisphereLight(0xffffff, 0x888888, 0.5), sun: new THREE.DirectionalLight(0xffffff, 3), sky, clouds: cols(), mountains: cols(), sunDir: new THREE.Vector3(0.3, 0.8, 0.4).normalize(), cloudDark: 0 };
  const X = new Chase(), air = new AirShow(), cam = new THREE.PerspectiveCamera(90, aspect, 0.05, 2700), rootAt = new THREE.Vector3(), A = { x: 0, y: 0, z: 0, h: 0 };
  X.reset({ seed: 5, heat: 1, top: 94, mass: 1480 });
  const view = { path, s: path.len * at, d: path.laneCenter(2), v, vd: 0, rel: 0, psi: 0, x: 0, y: 0, z: 0, altitude: 0 }, T = { cars: [], classes: [{ len: 4.6 }] };
  const F = { chase: X, view, traffic: T, env, scene, camera: cam, root: rootAt, show: true, street, high, retro: false, hdr: true, still, outside };
  const place = () => { path.at(view.s, view.d, A); view.x = A.x; view.y = A.y; view.z = A.z; view.psi = A.h; rootAt.set(A.x, A.y, A.z); cam.position.set(A.x, A.y + 1.15, A.z); cam.rotation.set(0, A.h + Math.PI, 0, 'YXZ'); cam.updateMatrixWorld(); };
  const step = (dt, rules = true) => { X.t += dt; view.s += v * dt; place(); if (rules) { X.light.tick(dt, X.heat, view, T, null); const e = X.jets.tick(dt, X.t, false); if (X.jets.open > 0 && e === 'boom') w.boom = X.t; } air.frame(F, dt); };
  const w = { X, air, view, F, T, env, scene, cam, step, boom: -1, elev: (o) => Math.atan2(o.y - (view.y + 1.15), Math.hypot(o.x - view.x, o.z - view.z)) * DEG, ahead: (o) => (o.x - view.x) * Math.sin(view.psi) + (o.z - view.z) * Math.cos(view.psi) };
  place(); air.frame(F, 0); return w;
}
const kinds = (w) => { const g = w.air.group.getObjectByName('air-light').geometry, a = g.getAttribute('iAt').array, c = g.getAttribute('iC').array, o = []; for (let i = 0; i < g.instanceCount; i++) o.push({ k: a[i * 4 + 3], x: a[i * 4], y: a[i * 4 + 1], z: a[i * 4 + 2], c: Array.from(c.slice(i * 4, i * 4 + 4)) }); return o; };

console.log("The Pursuit's air show");
check('what is in the air at each heat: nothing at 1 and 2, the news at 3, Air One and its light at 4, the jets at 5', () => {
  const w = world(), got = [];
  for (const h of [1, 2, 3, 4, 5]) { w.X.setHeat(h); for (let i = 0; i < 480; i++) w.step(1 / 60); const q = kinds(w); got.push([w.air.news.here, w.air.cop.here, q.some((k) => k.k === K.pool), w.X.jets.next < 1e8].map(Number).join('')); }
  expect(got.join() === '0000,0000,1000,1110,1111', got.join()); return got.join(' ');
});
check('Air One is over the road ahead of you within 3 s of Heat 4, and gone within 6 s of cooling to 3', () => {
  const w = world(); w.X.setHeat(4); let t = 0; while ((!w.air.cop.here || w.ahead(w.air.cop) < 25) && t < 10) { w.step(1 / 60); t += 1 / 60; }
  expect(t < 3, `${f1(t)} s`); for (let i = 0; i < 300; i++) w.step(1 / 60); w.X.setHeat(3); let g = 0; while (w.air.cop.here && g < 10) { w.step(1 / 60); g += 1 / 60; } expect(g < 6, `gone after ${f1(g)} s`); return `${f1(t)} s to come, ${f1(g)} s to go`;
});
check('the jets come from behind, are over you on the boom and never before it, then stand in front of you for over 3 s, 35 px wide or more', () => {
  const w = world({ v: 60 }); w.X.setHeat(5); const res = []; let first = 0, seen = null;
  for (let i = 0; i < 60 * 130 && (res.length < 3 || seen); i++) {
    const n = w.X.jets.passes; w.step(1 / 60); const P = w.air.jets;
    if (P.state === 'in') { const a = w.ahead(P.a); expect(a < 0, `ahead of you ${f1(a)} m before the boom`); first = Math.min(first, a); }
    if (w.X.jets.passes > n) { expect(P.boomed, 'the boom without them'); res.push([w.ahead(P.a), P.a.y - w.view.y, 0]); seen = res.at(-1); }
    else if (seen && P.state === 'out') {                    // from the chase camera (3.4 m up, 9.6 m back; a 390 x 844 picture, 415 px to the radian): both in the picture's width, under the readouts, over the road
      const ok = [P.a, P.b].every((o) => { const a = w.ahead(o) + 9.6, up = o.y - w.view.y - 3.4, side = Math.hypot(o.x - w.view.x, o.z - w.view.z) ** 2 - w.ahead(o) ** 2; return a > 20 && up / a * 415 < 135 && up / a * 415 > 15 && Math.sqrt(Math.max(0, side)) / a * 415 < 195 && 16.8 / a * 415 >= 35; });
      if (ok) seen[2] += 1 / 60;
    } else seen = null;
  }
  expect(res.length === 3, `${res.length} passes`);
  for (const x of res) { expect(Math.abs(x[0]) < 6, `${f1(x[0])} m off at the boom`); expect(x[1] > 25 && x[1] < 45, `${f1(x[1])} m up`); expect(x[2] > 3, `in clear view ${f1(x[2])} s`); }
  expect(first < -150, `first behind you at ${f1(first)} m`); return `${res.map((x) => `${f1(x[0])} m along, ${f1(x[1])} m up, in view ${f1(x[2])} s`).join(' · ')}`;
});
check('within half a second of the boom a jet is in clear view in every view: under the mirror and the roof, over the road, inside the picture', () => {
  // (what each view shows over the horizon, and to the side, in degrees, from the pictures; the camera's place behind and above the car)
  const note = [];
  for (const [name, aspect, outside, back, up, top, wide] of [['portrait chase', 0.46, true, 9.6, 3.4, 20, 22], ['portrait seat', 0.46, false, 0, 1.15, 8, 24], ['landscape chase', 2.16, true, 7.5, 2.9, 7.5, 40], ['landscape seat', 2.16, false, 0, 1.15, 8.5, 32]]) for (const v of [45, 90]) {
    const w = world({ v, aspect, outside }); w.X.setHeat(5); let u = -1; for (let i = 0; i < 60 * 60 && u < 0; i++) { w.step(1 / 60); const P = w.air.jets; if (P.state !== 'out') continue; expect(P.u < 1, `${name}: never`);
      if ([P.a, P.b].some((o) => { const a = w.ahead(o) + back, side = Math.sqrt(Math.max(0, Math.hypot(o.x - w.view.x, o.z - w.view.z) ** 2 - w.ahead(o) ** 2)), e = Math.atan((o.y - w.view.y - up) / a) * DEG; return a > 15 && e < top && e > 2 && Math.atan(side / a) * DEG < wide; })) u = P.u; }
    expect(u >= 0 && u <= 0.5, `${name} at ${v} m/s: ${u.toFixed(2)} s`); if (v === 90) note.push(`${name} ${u.toFixed(2)} s`);
  }
  return note.join(', ');
});
check('under a bridge at the boom the pass waits for you to come out, never longer than 0.8 s', () => {
  const at = (under) => { const w = world({ v: 60 }); w.X.setHeat(5); let t = 0; for (let i = 0; i < 60 * 60; i++) { const P = w.air.jets; w.X.light['under'] = under && P.state === 'out' && t < 3; w.step(1 / 60, P.state !== 'out'); if (P.state === 'out') { t += 1 / 60; if (P.u > 0.6) return t; } } return -1; };
  const a = at(false), b = at(true); expect(a > 0 && b - a > 0.6 && b - a < 0.9, `${a} s, under a bridge ${b} s`); return `${f1(b - a)} s later`;
});
check('nothing stands in front of the road: every aircraft keeps well over the horizon, on bends too', () => {
  let cop = 90, news = 90, jet = 90;
  for (const p of net.mains.slice(0, 8)) for (const aspect of [0.46, 2.16]) {
    const w = world({ label: p.label, at: 0.3, v: 62, aspect }); w.X.setHeat(5);
    for (let i = 0; i < 60 * 40; i++) { w.step(1 / 60); if (w.view.s > w.view.path.len - 900) break; if (i < 360) continue; if (w.ahead(w.air.cop) > 5) cop = Math.min(cop, w.elev(w.air.cop)); if (w.ahead(w.air.news) > 5) news = Math.min(news, w.elev(w.air.news)); const J = w.air.jets; if (J.state !== 'none') for (const o of [J.a, J.b]) if (w.ahead(o) > 5) jet = Math.min(jet, w.elev(o)); }
  }
  expect(cop > 9 && news > 6 && jet > 3, `Air One ${f1(cop)}, news ${f1(news)}, jets ${f1(jet)} degrees`); return `lowest: Air One ${f1(cop)}, the news ${f1(news)}, the jets ${f1(jet)} degrees over the horizon`;
});
check('nothing blinks more than three times a second; with reduced motion nothing blinks', () => {
  const rises = (still) => {
    const w = world({ still }); w.X.setHeat(4); for (let i = 0; i < 400; i++) w.step(1 / 60);
    w.T.cars.push({ cls: 0, x: 0, y: 0, z: 0, h: 0, off: 1.5 }); const by = [new Map()]; let up = {}, was = {};
    for (let i = 0; i < 600; i++) {
      w.X.jets.open = 5; const c = w.T.cars[0]; c.x = w.view.x + Math.sin(w.view.psi) * 30; c.z = w.view.z + Math.cos(w.view.psi) * 30; w.step(1 / 60, false);
      const sum = {}; for (const q of kinds(w)) if (q.k === K.glow) { const key = q.c.slice(0, 3).map((x) => x.toFixed(2)).join('/'); sum[key] = Math.max(sum[key] ?? 0, q.c[3]); }
      for (const key of new Set([...Object.keys(sum), ...Object.keys(was)])) { const a = was[key] ?? 0, b = sum[key] ?? 0; const s = (up[key] ??= { lo: 1e9, n: 0, hi: false, v: 0 }); s.lo = Math.min(s.lo, b); if (!s.hi && b > s.lo + 0.25) { s.hi = true; s.n++; } if (s.hi && b < 0.2 * 1.6 && b < a) { s.hi = false; s.lo = b; } } was = sum;
    }
    void by; return Math.max(...Object.values(up).map((s) => s.n)) / 10;
  };
  const a = rises(false), b = rises(true); expect(a <= 3 && a >= 0.9, `${a} a second`); expect(b <= 0.1, `${b} a second with reduced motion`); return `${a} a second at most; reduced motion ${b}`;
});
check("the sky turns with the heat and the road keeps its light: at least 80% of it at Heat 5, day and night", () => {
  const note = [];
  for (const day of [1, 0]) {
    const w = world({ day }), fog = w.scene.fog.color, base = fog.clone(), h0 = w.env.hemi.intensity, s0 = w.env.sun.intensity, seen = new Set(); let changed = 0;
    w.X.setHeat(5); for (let i = 0; i < 900; i++) { w.X.t += 1 / 60; if (w.air.frame(w.F, 1 / 60)) { changed++; fog.copy(base); w.env.hemi.intensity = h0; w.env.sun.intensity = s0; w.env.sky.material.uniforms.skyGain.value = 1; w.env.sky.material.uniforms.skyGlow.value.setRGB(0, 0, 0); w.air.sky.over(w.env, w.scene); seen.add(fog.getHexString()); } }
    const keep = Math.min(w.env.hemi.intensity / h0, w.env.sun.intensity / s0); expect(keep >= 0.8, `${day ? 'day' : 'night'}: ${f1(keep * 100)}%`); expect(fog.r > fog.b * 1.2, 'the horizon is not warm'); expect(changed < 160, `set ${changed} times`); expect(w.env.sky.material.uniforms.skyGain.value < 0.7, 'the sky did not go down');
    note.push(`${day ? 'day' : 'night'} ${Math.round(keep * 100)}% of the road's light, set again ${changed} times`);
  }
  return note.join(' · ');
});
check('the budget: triangles, quads and bytes at each heat', () => {
  const note = [];
  for (const [high, name, most] of [[true, 'Ultra', 3000], [false, 'Retro', 2200]]) {
    const w = world({ high }), row = [];
    for (const h of [3, 4, 5]) { w.X.setHeat(h); let tris = 0, quads = 0; for (let i = 0; i < 60 * (h === 5 ? 30 : 10); i++) { w.step(1 / 60); tris = Math.max(tris, w.air.stats.tris); quads = Math.max(quads, w.air.stats.quads); } expect(tris <= most, `${name} Heat ${h}: ${tris}`); expect(quads < 84, `${quads} quads: the pool is full`); row.push(`Heat ${h} ${tris} (${quads} quads)`); }
    note.push(`${name} ${row.join(', ')}`);
  }
  const b = new AirShow().stats.bytes; expect(b < 200 * 1024, `${b} bytes`); expect(airGeometry('high').geometry.index.array instanceof Uint16Array, 'wide index'); return `${note.join(' · ')} · 2 draw calls · ${Math.round(b / 1024)} KB of buffers, no texture`;
});
void CHASE;
console.log(`${pass} passed, ${fail} failed`); process.exitCode = fail ? 1 : 0;
