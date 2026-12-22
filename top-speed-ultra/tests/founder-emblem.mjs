// The 1-of-1 emblem on the Founder Edition's steering wheel (src/preview/founder-emblem.ts; owner, 2026-12-21;
// owner-refs/briefs/founder-flames-emblem-2026-12-21.md, part B).
//
//   npm run build && node tests/founder-emblem.mjs          all of it
//   node tests/founder-emblem.mjs --quick                   the first part alone (Node, seconds, no browser)
//   GAME_HTML=<another build> node tests/founder-emblem.mjs
//   node tests/founder-emblem.mjs --wheels [source folder]  prints every car's wheel fingerprint (how BASE below was made)
//
// 1. IN NODE: numbers 1 to 10,000 each have a ring of their own (none is another one turned round), every ring reads back
//    into its number, and any damage to one is caught; no number gives the TEST pattern, whose ring reads as no number, and
//    nothing here ever makes a number up; the design is the same every time; the paid Founder Edition's wheel alone has the
//    crest, and the standard Hypercar's wheel and every other car's are vertex for vertex what they were before it; its
//    size; one texture made once; no Math.random in the design.
// 2. IN A PAGE: the ring as it is drawn, on the wheel's metal and on the flat picture, read off the pixels.
// 3. IN THE BUILT GAME: the garage's Founder card and the wheel show the same number's crest, 42 from a store row and TEST
//    with none; the standard car earned on Founders' Road has neither.
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const GAME = process.env.GAME_HTML ? path.resolve(process.env.GAME_HTML) : path.join(ROOT, 'dist', 'top-speed-ultra.html');
const quick = process.argv.includes('--quick'), wheelsAt = process.argv.indexOf('--wheels');
let fails = 0, passes = 0;
const only = (process.argv.find((a) => a.startsWith('--check=')) ?? '').slice(8);   // (only the checks whose names contain one of these texts, separated by |)
const check = async (name, fn) => {
  if (only && !only.split('|').some((c) => name.includes(c))) return;
  const t0 = Date.now();
  try { const note = (await fn()) ?? ''; passes++; console.log(`  PASS  ${name}  ${note}  (${((Date.now() - t0) / 1000).toFixed(1)} s)`); }
  catch (e) { fails++; console.log(`  FAIL  ${name}  ${e.message}`); }
};
const expect = (ok, msg) => { if (!ok) throw new Error(msg); };
const bundle = async (contents, root = ROOT, extra = {}) => (await build({ stdin: { resolveDir: root, contents }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error', define: { 'import.meta.env': '{}', __IOS_APP__: 'false' }, loader: { '.png': 'dataurl', '.jpg': 'dataurl', '.webp': 'dataurl', '.woff2': 'dataurl' }, ...extra })).outputFiles[0].text;
const load = async (contents, root) => import('data:text/javascript;base64,' + Buffer.from(await bundle(contents, root)).toString('base64'));
// a canvas that answers every call and draws nothing (the cockpit paints its textures as it is built)
const g2d = new Proxy({ measureText: (s) => ({ width: s.length * 8 }), createLinearGradient: () => g2d, createRadialGradient: () => g2d, createConicGradient: () => g2d, createImageData: () => ({ data: new Uint8ClampedArray() }), getImageData: () => ({ data: new Uint8ClampedArray() }) }, { get: (o, k) => o[k] ?? (() => {}) });
globalThis.document = { createElement: () => ({ getContext: () => g2d }) };

// every mesh of a car's wheel: its name, its vertices and a sum of them, its material (0.1 mm; the order they were made in)
const fingerprint = (wheel, skip = () => false) => {
  const h = createHash('sha256'); let meshes = 0, tris = 0; wheel.updateMatrixWorld(true);
  wheel.traverse((o) => {
    if (!o.isMesh || skip(o)) return; meshes++;
    const a = o.geometry.attributes, n = a.position.count; tris += (o.geometry.index ? o.geometry.index.count : n) / 3; h.update(`${o.name}|${n}|${o.matrix.elements.map((v) => v.toFixed(5))}|${o.material.type}|${o.material.color?.getHexString?.() ?? ''}|${o.material.roughness ?? ''}|${o.material.metalness ?? ''}`);
    for (const k of ['position', 'normal', 'uv']) if (a[k]) h.update(Int32Array.from(a[k].array, (v) => Math.round(v * 1e4)));
  });
  return `${meshes} meshes ${tris} triangles ${h.digest('hex').slice(0, 16)}`;
};
const wheels = async (root) => {
  const C = await load(`export { buildCockpit } from './src/preview/cockpit';`, root), out = {};
  for (const q of ['phone', 'high']) { for (const car of ['rossini-gt', 'rossini-brio', 'rossini-corsa', 'vela-e', 'rossini-scarlatta']) out[`${car} ${q}`] = fingerprint(C.buildCockpit({ car, quality: q }).wheel); out[`oc-hyper standard ${q}`] = fingerprint(C.buildCockpit({ car: 'oc-hyper', quality: q, edition: 'standard' }).wheel); }
  return out;
};
if (wheelsAt > 0) { console.log(JSON.stringify(await wheels(process.argv[wheelsAt + 1] ? path.resolve(process.argv[wheelsAt + 1]) : ROOT), null, 1)); process.exit(0); }
// every other wheel as it was before the emblem (commit d2acd375f, by --wheels)
const BASE = {
  'rossini-gt phone': '14 meshes 7908 triangles 4ea0318cf62875d9', 'rossini-brio phone': '16 meshes 9308 triangles 72cc648a6a68d0bb',
  'rossini-corsa phone': '14 meshes 7236 triangles 9b3cf7cad1e38f9b', 'vela-e phone': '11 meshes 6912 triangles 49331a82105f8897',
  'rossini-scarlatta phone': '13 meshes 11478 triangles dc25b6538c594ac8', 'oc-hyper standard phone': '23 meshes 12174 triangles 7b1110cff4927743',
  'rossini-gt high': '14 meshes 17736 triangles e8344a9f563e1b35', 'rossini-brio high': '16 meshes 18756 triangles 69486496090e6474',
  'rossini-corsa high': '14 meshes 16504 triangles 68993131fee6fe6c', 'vela-e high': '11 meshes 15320 triangles acd2ac9e97a3b5f3',
  'rossini-scarlatta high': '13 meshes 33990 triangles 1d9f3c2f19d6c5da', 'oc-hyper standard high': '23 meshes 23418 triangles c6224d7d7f9c254a',
};

const M = await load(`export * from './src/preview/founder-emblem'; export { founderSerial, setFounderSerial, plaqueNumber } from './src/game/founder'; export { buildCockpit } from './src/preview/cockpit';`);
const bits = (r) => r.map((b) => (b ? '1' : '0')).join('');
console.log('the design');
const rings = new Map();
await check('numbers 1 to 10,000: 10,000 different rings, none of them another turned round, and every ring reads back into its number', () => {
  let wrong = 0; for (let n = 1; n <= 10000; n++) { const r = M.ringOf(n), k = bits(r); if (r.length !== 32 || rings.has(k) || M.readRing(r) !== n) wrong++; rings.set(k, n); }
  let turned = 0; for (const k of rings.keys()) for (let s = 1; s < 32; s++) if (rings.has(k.slice(s) + k.slice(0, s))) turned++;
  expect(wrong === 0 && rings.size === 10000 && turned === 0, `${rings.size} rings, ${wrong} wrong, ${turned} the same turned`);
  for (const n of [10001, 65536, 123456, M.RING_MAX]) expect(M.readRing(M.ringOf(n)) === n, `${n} reads ${M.readRing(M.ringOf(n))}`);
  return `10,000 rings; it holds up to ${M.RING_MAX.toLocaleString()}`;
});
await check('a damaged ring is not read as someone else\'s: any one, two or three facets changed is caught', () => {
  let read = 0, tried = 0; for (let n = 1; n <= 300; n++) { const r = M.ringOf(n); for (let a = 0; a < 32; a++) { const x = r.slice(); x[a] = !x[a]; tried++; if (M.readRing(x) !== null) read++; for (let b = a + 1; b < 32; b++) { const y = x.slice(); y[b] = !y[b]; tried++; if (M.readRing(y) !== null) read++; if (n <= 20) for (let c = b + 1; c < 32; c++) { const z = y.slice(); z[c] = !z[c]; tried++; if (M.readRing(z) !== null) read++; } } } }
  expect(read === 0, `${read} of ${tried} damaged rings read as a number`); return `${tried.toLocaleString()} damaged rings, none read`;
});
await check('no number gives the TEST pattern, whose ring reads as no number; nothing makes a number up', () => {
  for (const n of [null, undefined, 0, -1, 1.5, NaN, Infinity, M.RING_MAX + 1, '42']) { const d = M.emblemDesign(n); expect(d.n === null && d.text === 'No. 0000 · TEST' && M.readRing(d.ring) === null, `${String(n)}: ${d.n}, "${d.text}", reads ${M.readRing(d.ring)}`); }
  expect(bits(M.ringOf(null)) === '10'.repeat(16) && !rings.has('10'.repeat(16)) && !rings.has('01'.repeat(16)), 'the TEST ring is not long and short in turn, or a founder has it');
  // (the store has given none: the cockpit builds TEST; a number set as the store sets one shows on the wheel, and leaves with it)
  const text = () => M.buildCockpit({ car: 'oc-hyper', quality: 'phone' }).emblem.design.text, a = text(); M.setFounderSerial(42); const b = text(); M.setFounderSerial(null); const c = text();
  expect(M.founderSerial() === null && a === 'No. 0000 · TEST' && b === 'No. 0042 · 1 OF 1' && c === a, `${a}; ${b}; ${c}`);
  return `"${a}" with none, "${b}" with 42`;
});
await check('the design is the number\'s: the same every time, and no two of 1 to 10,000 alike', () => {
  const was = Math.random; let rnd = 0; Math.random = () => { rnd++; return was(); }; const seen = new Set(), folds = {}, hues = []; let same = true, apart = 1;
  try { for (let n = 1; n <= 10000; n++) { const d = M.emblemDesign(n), { ring, n: _, text, ...art } = d; seen.add(createHash('md5').update(JSON.stringify(art)).digest('hex')); folds[d.fold] = (folds[d.fold] ?? 0) + 1; if (n % 97 === 0 && JSON.stringify(M.emblemDesign(n)) !== JSON.stringify(d)) same = false; let h = Math.abs(d.a[0] - d.b[0]); h = Math.min(h, 1 - h); apart = Math.min(apart, h); hues.push(d.a[0]); if (text !== `No. ${String(n).padStart(4, '0')} · 1 OF 1`) throw new Error(`${n} is engraved "${text}"`); } }
  finally { Math.random = was; }
  expect(same && rnd === 0, `the same number drew two designs (${!same}); ${rnd} calls of Math.random`); expect(seen.size === 10000, `${10000 - seen.size} sigils repeat`);
  expect(Object.keys(folds).join() === '3,4,5,6,7,8,9' && Math.min(...Object.values(folds)) > 1000, `folds ${JSON.stringify(folds)}`); expect(apart >= 0.2, `a pair of colours only ${apart.toFixed(2)} of a turn apart`);
  return `10,000 different sigils; three- to nine-fold ${Object.values(folds).join('/')}; a crest's two colours at least ${Math.round(apart * 360)} degrees apart`;
});
console.log('the wheel');
await check('only the paid Founder Edition\'s wheel has it; the standard Hypercar\'s wheel and every other car\'s are what they were, vertex for vertex', async () => {
  const now = await wheels(ROOT), off = Object.keys(BASE).filter((k) => now[k] !== BASE[k]); expect(Object.keys(BASE).length === 12 && off.length === 0, off.map((k) => `${k}: ${now[k]}, was ${BASE[k]}`).join('; ') || 'no fingerprints to compare with');
  for (const q of ['phone', 'high']) {
    for (const o of [{ car: 'oc-hyper', edition: 'standard' }, { car: 'rossini-gt' }, { car: 'rossini-scarlatta' }]) { const ck = M.buildCockpit({ ...o, quality: q, serial: 42 }); let n = 0; ck.group.traverse((m) => { if (/^founder/.test(m.name)) n++; }); expect(!ck.emblem && n === 0, `${o.car} ${o.edition ?? ''} has ${n} parts of it`); }
    // the Founder Edition's: the standard wheel, the crest and its mist, and the horn mark smaller and lower
    const f = M.buildCockpit({ car: 'oc-hyper', quality: q, serial: 42 }), s = M.buildCockpit({ car: 'oc-hyper', quality: q, edition: 'standard' }), crest = (m) => /^founder-(emblem|mist)$/.test(m.name), horn = (m) => /badgeHub/i.test(m.name) || /badgeHub/i.test(m.material?.name ?? '');
    const names = (w) => { const o = []; w.traverse((m) => { if (m.isMesh && !crest(m)) o.push(`${m.name}:${m.geometry.attributes.position.count}`); }); return o.sort().join(); };
    expect(f.emblem && names(f.wheel) === names(s.wheel), 'the Founder Edition\'s wheel has other parts than the standard one'); void horn;
  }
  return `${Object.keys(BASE).length} wheels unchanged (${BASE['oc-hyper standard phone']} on a phone)`;
});
await check('its size: two draw calls, at most 3,000 triangles; on the cushion, clear of the horn mark; one 256 px texture made once', () => {
  let worst = { phone: 0, high: 0 }; for (const q of ['phone', 'high']) for (let n = 0; n <= 600; n++) {
    const e = M.buildEmblem(n || null, q); let t = 0, m = 0; e.group.traverse((o) => { if (o.isMesh) { m++; t += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } }); worst[q] = Math.max(worst[q], t);
    expect(m === 2 && t <= 3000, `No. ${n} ${q}: ${m} meshes, ${t} triangles`);
    if (n % 100 === 0) { const c = e.group.children[0].geometry; c.computeBoundingBox(); const b = c.boundingBox; expect(b.max.x <= 0.0291 && b.min.y + M.CREST_AT.y > -0.0278 && b.max.y + M.CREST_AT.y < 0.0364 && b.max.z < 0.0055, `No. ${n}: ${JSON.stringify(b)}`); }
  }
  const tex = (e) => e.group.children[0].material.uniforms.uTex.value, a = M.buildEmblem(42, 'high'), b = M.buildEmblem(42, 'phone'); expect(tex(a) === tex(b) && tex(a) === a.group.children[1].material.uniforms.uTex.value && tex(a).image.width === 256 && tex(a).image.height === 256, 'more than one texture for one number, or not 256 px');
  return `at most ${worst.high} triangles on High and ${worst.phone} on a phone (600 numbers and TEST); 58 mm across, 27.8 mm above the horn mark's line`;
});
await check('it moves: with the wheel, the clock and the revs; held still while paused; past 150 mph it takes the fire\'s colours', () => {
  const e = M.buildEmblem(777, 'high'), U = e.group.children[0].material.uniforms, wheel = e.group.clone(false); wheel.rotation.z = 0.4; for (let i = 0; i < 60; i++) e.update(1 / 60, wheel, 0.9);
  const t = U.uClock.value, r = U.uRevs.value; expect(Math.abs(t - 1) < 1e-6 && Math.abs(U.uSpin.value - 0.4) < 1e-9 && r > 0.5, `clock ${t}, spin ${U.uSpin.value}, revs ${r}`); e.update(0, wheel, 0.9); expect(U.uClock.value === t, 'it moves while paused');
  const V = U.uA.value.constructor; e.fire(1, new V(1, 0.2, 0), new V(0.5, 0, 0)); for (let i = 0; i < 120; i++) e.update(1 / 60, wheel, 0.9); expect(U.uFire.value > 0.99 && U.uFireA.value.x === 1, `fire ${U.uFire.value}`); e.fire(0); for (let i = 0; i < 180; i++) e.update(1 / 60, wheel, 0.9); expect(U.uFire.value < 0.001, `still burning: ${U.uFire.value}`);
  return 'yes';
});
await check('reduced motion: its light and its mist at a fifth of their speed, the breath held; the colour still turns with the wheel', () => {
  const run = (calm) => { const e = M.buildEmblem(777, 'phone'), U = e.group.children[1].material.uniforms, wheel = e.group.clone(false); e.calm(calm); wheel.rotation.z = 0.3; for (let i = 0; i < 120; i++) e.update(1 / 60, wheel, 0.6); return { clock: U.uClock.value, calm: U.uCalm.value, spin: U.uSpin.value, fs: e.group.children[1].material.fragmentShader }; }, a = run(false), b = run(true);
  expect(Math.abs(a.clock - 2) < 1e-6 && Math.abs(b.clock - 0.4) < 1e-6 && a.calm === 0 && b.calm === 1 && b.spin === 0.3, JSON.stringify({ ...a, fs: 0, b: { ...b, fs: 0 } })); expect(/breath = mix\(.*0\.9, uCalm\)/.test(b.fs), 'the mist does not hold its breath'); return `two seconds move it ${a.clock.toFixed(1)} s, ${b.clock.toFixed(1)} s with reduced motion`;
});
if (quick) { console.log(fails ? `${fails} failed, ${passes} passed` : `all ${passes} passed (the browser parts not run: --quick)`); process.exit(fails ? 1 : 0); }

// ------------------------------------------------------------------------------------------------ 2. as it is drawn
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const errors = [];
try {
  console.log('as it is drawn');
  const js = (await bundle(`import * as THREE from 'three'; import * as E from './src/preview/founder-emblem'; import { drawOcMark, OC_MARK_BOX } from './src/preview/oc-mark'; Object.assign(window, { THREE, E, drawOcMark, OC_MARK_BOX });`, ROOT, { format: 'iife', platform: 'browser' })), page = await browser.newPage({ viewport: { width: 512, height: 512 } });
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.setContent('<!doctype html><meta charset="utf-8"><body style="margin:0"><canvas id="c" width="512" height="512"></canvas>'); await page.addScriptTag({ content: js });
  // the ring read off a picture: how bright each of the 32 places is where only a long facet reaches, cut half way
  // between the darkest and the brightest of them
  const reader = `window.readOff = (px, W, H, mm, turn, up) => { const { R, RING, readRing } = E, r = (R.long + R.short) / 2 + 0.1, L = []; for (let k = 0; k < RING; k++) { const a = k / RING * Math.PI * 2 + turn, x = Math.round(W / 2 + Math.sin(a) * r * mm), y = Math.round(H / 2 - Math.cos(a) * r * mm * up); let s = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = ((y + j) * W + x + i) * 4; s += Math.max(px[q], px[q + 1], px[q + 2]); } L.push(s / 9); } const lo = Math.min(...L), hi = Math.max(...L), cut = (lo + hi) / 2, near = Math.min(...L.map((v) => Math.abs(v - cut))) / (hi - lo); const o = [...L].sort((a, b) => a - b); let w = 0, at = 0; for (let k = 1; k < RING; k++) if (o[k] - o[k - 1] > w) { w = o[k] - o[k - 1]; at = (o[k] + o[k - 1]) / 2; } return { split: readRing(L.map((v) => v > at)), gap: w / (hi - lo), n: readRing(L.map((v) => v > cut)), bits: L.map((v) => (v > cut ? 1 : 0)).join(''), near }; };`;
  await page.addScriptTag({ content: reader });
  await check('the flat picture\'s ring reads back off its pixels: every number from 1 to 333, 57 above them, and TEST reads as none', async () => {
    const r = await page.evaluate(() => { const c = document.getElementById('c'), g = c.getContext('2d', { willReadFrequently: true }), out = []; for (const n of [...Array.from({ length: 333 }, (_, i) => i + 1), 777, 9999, 10000, null, ...Array.from({ length: 54 }, (_, i) => 355 + i * 178)]) { g.fillStyle = '#0c0f15'; g.fillRect(0, 0, 512, 512); E.drawEmblem(g, E.emblemDesign(n), 0, 0, 512); out.push([n, window.readOff(g.getImageData(0, 0, 512, 512).data, 512, 512, 512 / 71, 0, 1)]); } return out; });
    const bad = r.filter(([n, q]) => q.n !== n); expect(bad.length === 0, bad.slice(0, 5).map(([n, q]) => `${n} reads ${q.n} (${q.bits})`).join('; ')); expect(r.find(([n]) => n === null)[1].bits === '10'.repeat(16), 'TEST is not long and short in turn');
    return `${r.length - 1} numbers and TEST`;
  });
  await check('the wheel\'s crest reads back off its pixels, by day and by night, the wheel straight and turned', async () => {
    const r = await page.evaluate(() => {
      const { THREE } = window, cv = document.createElement('canvas'); cv.width = cv.height = 512; const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true }), S = new THREE.Scene(), cam = new THREE.OrthographicCamera(-0.032, 0.032, 0.032, -0.032, 0.01, 2), gl = R.getContext(), px = new Uint8Array(512 * 512 * 4), out = [];
      R.setSize(512, 512, false); R.toneMapping = THREE.ACESFilmicToneMapping; cam.position.z = 0.7; const wheel = new THREE.Group(); S.add(wheel);
      for (const n of [1, 42, 777, 4096, null]) { const e = E.buildEmblem(n, 'high'); e.group.position.set(0, 0, 0); e.group.children[1].visible = false; wheel.add(e.group); for (const [day, turn] of [[1, 0], [0, 0], [1, 0.7], [0, -1.1]]) { wheel.rotation.z = turn; e.light(day, false); for (let i = 0; i < 30; i++) e.update(0.1, wheel, 0.4); R.render(S, cam); gl.readPixels(0, 0, 512, 512, gl.RGBA, gl.UNSIGNED_BYTE, px); out.push([n, day, turn, window.readOff(px, 512, 512, 512 / 64, -turn, -1)]); } wheel.remove(e.group); }
      return out;
    });
    const bad = r.filter(([n, , , q]) => q.n !== n); expect(bad.length === 0, bad.map(([n, d, t, q]) => `${n} (${d ? 'day' : 'night'}, turned ${t}) reads ${q.n} ${q.bits} (nearest ${q.near.toFixed(2)})`).join('; ')); return `${r.length} pictures of 1, 42, 777, 4096 and TEST`;
  });
  // (owner's brief: every founder's own. The 333 that exist, each on the wheel by day and by night with the wheel at eight turns. The
  // light that travels round the ring whitens the stones it passes, so half way to the brightest is a poor place to cut: 14 of
  // these 5,328 pictures had a place within 1 % of it. The cut here is the widest gap between the 32 places, whatever they
  // read as, and that gap has to be wide)
  await check('all 333 Founder Editions: each number\'s crest on the wheel reads back as that number, no two pictures are the same', async () => {
    const r = await page.evaluate(() => {
      const { THREE } = window, cv = document.createElement('canvas'); cv.width = cv.height = 512; const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true }), S = new THREE.Scene(), cam = new THREE.OrthographicCamera(-0.032, 0.032, 0.032, -0.032, 0.01, 2), gl = R.getContext(), px = new Uint8Array(512 * 512 * 4), bad = [], seen = new Map(), same = [];
      R.setSize(512, 512, false); R.toneMapping = THREE.ACESFilmicToneMapping; cam.position.z = 0.7; const wheel = new THREE.Group(); S.add(wheel); let near = 1, seenN = 0;
      for (let n = 1; n <= 333; n++) { const e = E.buildEmblem(n, n % 3 ? 'phone' : 'high'), u = e.group.children[0].material; e.group.position.set(0, 0, 0); wheel.add(e.group);
        // (upright first, for one picture against another; the mist off for the reading, as above)
        e.group.children[1].visible = false; wheel.rotation.z = 0; e.light(1, false); for (let i = 0; i < 10; i++) e.update(0.1, wheel, 0.4); R.render(S, cam); gl.readPixels(0, 0, 512, 512, gl.RGBA, gl.UNSIGNED_BYTE, px); let h = 2166136261; for (let i = 0; i < px.length; i += 4) h = Math.imul(h ^ (px[i] >> 4 | px[i + 1] >> 4 << 4 | px[i + 2] >> 4 << 8), 16777619); if (seen.has(h)) same.push([n, seen.get(h)]); seen.set(h, n);
        for (let t = 0; t < 8; t++) for (const day of [0, 1]) { const turn = -1.2 + t * 0.34; wheel.rotation.z = turn; e.light(day, false); for (let i = 0; i < 3; i++) e.update(0.7, wheel, 0.4); R.render(S, cam); gl.readPixels(0, 0, 512, 512, gl.RGBA, gl.UNSIGNED_BYTE, px); const q = window.readOff(px, 512, 512, 512 / 64, -turn, -1); seenN++; near = Math.min(near, q.gap); if (q.split !== n) bad.push(`${n} (${day ? 'day' : 'night'}, turned ${turn.toFixed(2)}) reads ${q.split} (gap ${q.gap.toFixed(2)})`); }
        if (e.design.text !== `No. ${String(n).padStart(4, '0')} \u00b7 1 OF 1`) bad.push(`${n} says ${e.design.text}`); wheel.remove(e.group); e.group.children[0].geometry.dispose(); u.uniforms.uTex.value.dispose(); u.dispose(); }
      R.dispose(); return { bad, same, near, all: seen.size, pics: seenN };
    });
    expect(r.bad.length === 0 && r.same.length === 0 && r.all === 333 && r.near > 0.2, `${r.bad.length} wrong: ${r.bad.slice(0, 5).join('; ')}; the same picture: ${r.same.slice(0, 5).join('; ')}; the narrowest gap ${r.near.toFixed(2)}`); return `333 of 333 in ${r.pics.toLocaleString()} pictures; between the long stones and the rest at least ${(r.near * 100).toFixed(0)} % of the range`;
  });
  // the size it is played at: 1.9 device pixels a millimetre, a 390 x 844 phone's own from the driver's seat (the whole crest is
  // 110 of them across). The letters against the millimetre of dark round them, WCAG's contrast; and the darkest tenth of the
  // letters' own pixels, so no band across them can cut them in half again. The first version: 1.4 to 2.2, and 0.03 to 0.17
  await check('from the seat, at the size a phone shows it, OC can be read: Retro and standard, by night and by day, with the fire and without; past 150 mph its mist is wisps with gaps, dimmer than the long stones', async () => {
    const r = await page.evaluate(() => {
      const { THREE } = window, N = 512, PX = 1.9, cv = document.createElement('canvas'); cv.width = cv.height = N; const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true }), S = new THREE.Scene(), d = 0.55, cam = new THREE.PerspectiveCamera(2 * Math.atan(N / PX / 2000 / d) * 180 / Math.PI, 1, 0.01, 5), gl = R.getContext(), px = new Uint8Array(N * N * 4), out = [];
      R.setSize(N, N, false); R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 0.92; cam.position.z = d; const wheel = new THREE.Group(); S.add(wheel);
      const k = document.createElement('canvas'); k.width = k.height = N; const g = k.getContext('2d', { willReadFrequently: true }), w = E.R.mark * (1 + E.MARK_GROW) * PX, h = w * (OC_MARK_BOX.y1 - OC_MARK_BOX.y0) / (OC_MARK_BOX.x1 - OC_MARK_BOX.x0); drawOcMark(g, N / 2 - w / 2, N / 2 - h / 2, w, h, '#fff');
      const M = g.getImageData(0, 0, N, N).data, m = (x, y) => M[(y * N + x) * 4 + 3] / 255, lin = Array.from({ length: 256 }, (_, i) => { const s = i / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
      for (const n of [777, 42, null]) for (const retro of [false, true]) for (const day of [0, 1]) for (const fire of [0, 1]) {
        const e = E.buildEmblem(n, 'phone'); e.group.position.set(0, 0, 0); wheel.add(e.group); e.light(day, retro); e.fire(fire, new THREE.Vector3(1.5, 0.22, 0.02), new THREE.Vector3(1.2, 0.16, 0)); for (let i = 0; i < 60; i++) e.update(0.1, wheel, 0.8);
        R.render(S, cam); gl.readPixels(0, 0, N, N, gl.RGBA, gl.UNSIGNED_BYTE, px); const A = [], B = [], mist = [], stones = [];
        for (let y = 2; y < N - 2; y++) for (let x = 2; x < N - 2; x++) { const q = ((N - 1 - y) * N + x) * 4, L = 0.2126 * lin[px[q]] + 0.7152 * lin[px[q + 1]] + 0.0722 * lin[px[q + 2]], c = m(x, y), X = (x + 0.5 - N / 2) / PX, Y = (N / 2 - y - 0.5) / PX, r = Math.hypot(X, Y);
          if (c > 0.95) A.push(L); else if (c < 0.08 && Math.max(m(x - 1, y), m(x + 1, y), m(x, y - 1), m(x, y + 1), m(x - 1, y - 1), m(x + 1, y + 1), m(x + 1, y - 1), m(x - 1, y + 1)) > 0.5) B.push(L); if (r > 30.5 && r < 37 && Y < 20) mist.push(L); if (r > 22 && r < 25.5) stones.push(L); }
        const by = (a, t) => a.sort((p, q) => p - q)[Math.floor(a.length * t)], av = (a) => a.reduce((p, q) => p + q, 0) / a.length; out.push({ n, retro, day, fire, contrast: (av(A) + 0.05) / (by(B, 0.5) + 0.05), dark: by(A, 0.1), mist: av(mist), gaps: mist.filter((v) => v < 0.05).length / mist.length, stones: by(stones, 0.8), small: e.group.children[0].material.uniforms.uSmall.value }); wheel.remove(e.group);
      }
      return out;
    });
    const say = (q) => `${q.n ?? 'TEST'} ${q.retro ? 'Retro' : 'standard'} ${q.day ? 'day' : 'night'}${q.fire ? ' on fire' : ''}: contrast ${q.contrast.toFixed(1)}, letters' darkest tenth ${q.dark.toFixed(2)}, mist ${q.mist.toFixed(2)} with ${(q.gaps * 100).toFixed(0)} % gaps, stones ${q.stones.toFixed(2)}`;
    const bad = r.filter((q) => q.small !== 1 || q.contrast < 5 || q.dark < 0.35 || (q.fire && (q.mist > q.stones * 0.6 || q.gaps < 0.25))); expect(bad.length === 0, bad.map(say).join('; '));
    const lo = (k, a = r) => Math.min(...a.map((q) => q[k])), lit = r.filter((q) => q.fire); return `${r.length} pictures: contrast at least ${lo('contrast').toFixed(1)}, the letters' darkest tenth at least ${lo('dark').toFixed(2)}; on fire the mist's gaps at least ${(lo('gaps', lit) * 100).toFixed(0)} %, its light at most ${(Math.max(...lit.map((q) => q.mist / q.stones)) * 100).toFixed(0)} % of the long stones'`;
  });
  await page.close();

  // ---------------------------------------------------------------------------------------------- 3. in the built game
  if (!existsSync(GAME)) { console.error(`No build at ${GAME}. Run \`npm run build\` first.`); process.exit(2); }
  console.log(`in the built game (${path.relative(process.cwd(), GAME)})`);
  const open = async (serial, owner) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.addInitScript(({ serial, owner }) => {
      localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: 'low', style: 'retro', adaptive: false, qualityChosen: true, owner, density: 'none', time: 'day', weather: 'clear', master: 0, music: 0, pursuitMusic: 0 })); localStorage.setItem('tsu.ownerCar', 'oc-hyper'); localStorage.setItem('tsu.founderReveal', '1');
      // a purchase as the device keeps it once the store's server has numbered it
      if (serial) { localStorage.setItem('ocu.store.session', JSON.stringify({ userId: 'emblem-test', email: 'emblem@example.com', test: true, since: 1 })); localStorage.setItem('ocu.store.owned', JSON.stringify({ 'emblem-test': { at: 1, items: ['car-oc-hyper', 'plaque-founder-edition', 'paint-oc-founder-silver'].map((entitlement) => ({ entitlement, sku: 'hypercar-founder', granted_at: '2026-12-22T00:00:00Z', serial })) } })); }
    }, { serial, owner });
    const p = await ctx.newPage(); p.setDefaultTimeout(1200000); p.on('pageerror', (e) => errors.push(String(e).slice(0, 300))); await p.goto(pathToFileURL(GAME).href + (owner ? '#owner' : '')); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 1200000 }); return { p, ctx };
  };
  const card = (p) => p.evaluate(() => { const hy = document.querySelector('.gcell[data-car="oc-hyper"]'), c = hy?.querySelector('.fe-crest'), cv = c?.querySelector('canvas'), g = window.__game, e = g.car.interior?.emblem, b = c?.getBoundingClientRect(); let n = 0; g.scene.traverse((o) => { if (/^founder-(emblem|mist)$/.test(o.name)) n++; }); return { car: g.driving, ed: g.hypercarEdition, crest: c?.dataset.crest ?? null, plate: c?.querySelector('.car-plate')?.textContent ?? null, drawn: cv ? cv.getContext('2d').getImageData(cv.width / 2, cv.height * 0.16, 1, 1).data[3] : 0, wheel: e ? e.design.n : 'none', text: e?.design.text ?? null, parts: n, w: b?.width ?? 0, fits: !b || (b.left >= 0 && b.right <= innerWidth), side: document.documentElement.scrollWidth > innerWidth }; });
  await check('the garage\'s Founder card and the wheel show the same number\'s crest (42, from the store\'s row, on a phone), beside the plaque line', async () => {
    const { p, ctx } = await open(42, false); await p.evaluate(() => { const g = window.__game; g.profile.choose?.('oc-hyper'); g.profile.p.car = 'oc-hyper'; g.applyCarChoice(); });
    await p.locator('.mp-carline').click(); await p.waitForSelector('.gcell[data-car="oc-hyper"] .fe-crest canvas'); await p.waitForTimeout(500); const r = await card(p); await ctx.close();
    expect(r.ed === 'founder' && r.crest === '42' && r.plate === '042 / 333' && r.drawn > 0 && r.wheel === 42 && r.text === 'No. 0042 · 1 OF 1' && r.parts === 2 && r.fits && !r.side, JSON.stringify(r)); return `card ${r.crest}, plaque "${r.plate}", wheel "${r.text}"`;
  });
  await check('with no number: TEST on both (owner mode); the standard car earned on Founders\' Road has no emblem, on its card or its wheel', async () => {
    const { p, ctx } = await open(null, true); await p.locator('.mp-carline').click(); await p.waitForSelector('.gcell[data-car="oc-hyper"] .fe-crest canvas'); await p.waitForTimeout(500); const t = await card(p);
    await p.locator('.panel').getByRole('button', { name: 'Done', exact: true }).click(); await p.waitForSelector('.mp-carline');
    await p.evaluate(() => { const g = window.__game, pr = g.progress; g.updateSettings({ ...g.settings, owner: false }); pr.s.hyper.earnedAt = Date.now(); pr.save?.(); g.profile.setEarnedCars(pr.earnedCars()); g.profile.p.car = 'oc-hyper'; g.applyCarChoice(); });
    await p.locator('.mp-carline').click(); await p.waitForSelector('.gcell[data-car="oc-hyper"]'); await p.waitForTimeout(500); const s = await card(p); await ctx.close();
    expect(t.crest === 'test' && t.plate === 'No. 0000 · TEST' && t.wheel === null && t.text === 'No. 0000 · TEST' && t.parts === 2, JSON.stringify(t)); expect(s.car === 'oc-hyper' && s.ed === 'standard' && s.crest === null && s.wheel === 'none' && s.parts === 0, JSON.stringify(s));
    return `TEST on both; the standard car: ${s.parts} parts of it`;
  });
  await check('no page errors', () => { expect(errors.length === 0, errors.slice(0, 3).join(' | ')); return ''; });
} finally { await browser.close(); }
console.log(fails ? `${fails} failed, ${passes} passed` : `all ${passes} passed`);
process.exit(fails ? 1 : 0);
