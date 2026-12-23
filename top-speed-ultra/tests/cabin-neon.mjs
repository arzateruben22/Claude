// The street's neon in the cabin (neon pass 5): node tests/cabin-neon.mjs
// Drives a cabin down Lincoln, Harbor and South Claudina at 45 m/s, 60 frames a second, over the real tiles' signs:
// the light is there, it moves and changes colour, it never jumps from one frame to the next (no flicker), it goes out.
import assert from 'node:assert/strict'; import { build } from 'esbuild'; import { readFile } from 'node:fs/promises';
const r = await build({ stdin: { contents: `export * as THREE from 'three'; export {District} from './src/game/anaheim/District'; export {tile, streetMaterial} from './src/game/anaheim/StreetMesh'; export {TILE} from './src/game/anaheim/StreetGraph'; export {CabinNeon} from './src/game/anaheim/CabinNeon'; export {CABIN_NEON} from './src/preview/cabin-light';`, resolveDir: process.cwd() }, format: 'esm', platform: 'node', bundle: true, write: false, define: { 'import.meta.env': '{}' }, logLevel: 'silent',
  plugins: [{ name: 'raw', setup(b) { b.onLoad({ filter: /drive\.json$/ }, async ({ path }) => ({ contents: await readFile(path, 'utf8'), loader: 'text' })); } }] });
const N = await import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].contents).toString('base64')), { THREE } = N;
const G = new N.District().graph, mat = N.streetMaterial({ value: 0 }, { value: false }), U = N.CABIN_NEON;
const town = new THREE.Group(), cabin = new THREE.Group(); cabin.userData.cabinFillAt = new THREE.Vector3(-0.2, 0.9, -0.6);
const built = new Map(), window5 = (x, z) => { const m = new Map(), a = Math.floor(x / N.TILE), b = Math.floor(z / N.TILE);
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const id = a + i + 1000 * (b + j); if (!built.has(id)) built.set(id, N.tile(G, (a + i) * N.TILE, (b + j) * N.TILE, mat, [])); m.set(id, built.get(id)); } return m; };
for (const [name, x0, z0, h, metres] of [['Lincoln', -7716, -12917, 1.85, 220], ['Harbor', -7891, -9390, Math.PI, 220], ['South Claudina', -7330, -11640, 0.27, 120]]) {
  const C = new N.CabinNeon(), V = 45, dt = 1 / 60; let before = null, jump = 0, low = Infinity, high = 0; const hues = new Set(), mean = [];
  for (let s = 0; s < metres; s += V * dt) {
    const x = x0 + Math.sin(h) * s, z = z0 + Math.cos(h) * s;
    cabin.position.set(x, 0, z); cabin.rotation.y = h + Math.PI; cabin.updateMatrixWorld(true);   // (the cabin looks along its -z)
    C.update(window5(x, z), town, cabin, 1, dt);
    const L = U.uCabinNeon.value.flatMap((v) => v.toArray()), top = Math.max(...L); assert(L.every(Number.isFinite) && U.uCabinNeonOn.value === 1);
    mean.push(top); low = Math.min(low, top); high = Math.max(high, top);
    if (before) jump = Math.max(jump, ...L.map((v, k) => Math.abs(v - before[k])));
    before = L; const c = L.slice(0, 3), m = Math.max(...c); if (m > 1) hues.add(c.map((v) => +(v > m * 0.55)).join(''));
  }
  const avg = mean.reduce((a, b) => a + b) / mean.length;
  console.log(`${name}: mean ${avg.toFixed(1)}, ${low.toFixed(1)} to ${high.toFixed(1)}, colours ${[...hues].join(' ')}, largest step in a frame ${jump.toFixed(2)} (${(100 * jump / high).toFixed(1)} % of the peak)`);
  assert(avg > 15, `${name}: the cabin stays dark`); assert(hues.size > 1, `${name}: one colour all the way`); assert(jump < 0.15 * high, `${name}: the light jumps between two frames`);
  C.off(); assert.equal(U.uCabinNeonOn.value, 0);
}
console.log('PASS cabin-neon');
