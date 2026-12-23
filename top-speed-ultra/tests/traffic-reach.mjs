// The traffic is the drive, not the picture (2026-12-22): which cars are on the road is the same in every look and at every step
// of Adaptive quality, new ones come in where they can't be seen to, and Retro Low meets as many as it did when its traffic
// reached only as far as it draws. The real Traffic and Network, bundled, in Node; the page's own proof is the `trace` part of
// tests/ultra-addon-page.mjs.   Run: node tests/traffic-reach.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
const root = fileURLToPath(new URL('..', import.meta.url));
let passed = 0, failed = 0;
const check = async (name, fn) => { try { const n = await fn(); passed++; console.log(`PASS  ${name}${n ? `  ${n}` : ''}`); } catch (e) { failed++; console.log(`FAIL  ${name}  ${String(e.stack ?? e).split('\n').slice(0, 5).join(' | ')}`); } };
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: (_, k) => (/ImageData$/.test(k) ? (w, h) => ({ data: new Uint8ClampedArray((typeof h === 'number' ? w * h : 1) * 4) }) : () => ({ addColorStop() {} })), set: () => true }) }) };
const b = await build({ stdin: { contents: "export * from './src/game/traffic/Traffic'; export { Network } from './src/game/world/Network'; export { DENSITY, QUALITY } from './src/game/settings'; export { Vector3, Matrix4 } from 'three';", resolveDir: root, loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent', define: { 'import.meta.env': '{}', __IOS_APP__: 'false' }, loader: { '.webp': 'empty', '.png': 'empty', '.jpg': 'empty', '.css': 'empty' } });
const M = await import('data:text/javascript;base64,' + Buffer.from(b.outputFiles[0].text).toString('base64'));
const net = await M.Network.load(), DT = 1 / 120, MPH = 2.236936;
const road = net.paths.filter((p) => p.main && p.label === 'I-405 North').sort((a, c) => c.len - a.len)[0];
/** a car held at `mph` in its lane for `secs`; `each(traffic, i, me)` after every step */
function drive({ reach = M.TRAFFIC_REACH, density = 'light', mph = 200, secs = 40, seed = 1, each } = {}) {
  const t = new M.Traffic(net); t.viewAhead = reach; t.level = M.DENSITY[density]; t.reseed(seed);
  let s = road.len * 0.15, met = 0; const d = road.laneCenter(1), v = mph / MPH;
  const me = () => { const a = road.at(s, d); return { path: road, s, d, v, vd: 0, rel: 0, len: 4.5, wid: 1.9, x: a.x, z: a.z, y: a.y, psi: a.h, wx: 0, wz: 0, px: a.x, pz: a.z, ppsi: a.h, altitude: 0 }; };
  t.fill(me()); const start = t.cars.length;
  for (let i = 0; i < secs * 120; i++) { s += v * DT; const at = me(); met += t.step(DT, at, i * DT).filter((p) => p.rel > 0).length; each?.(t, i, at); }
  return { t, met, start };
}
const row = (t) => JSON.stringify(t.cars.map((c) => [c.id, c.cls, c.s, c.d, c.v]));

await check('no look, preset or step-down sets which cars there are: the game only says how far they are drawn, and there is no traffic step', () => {
  const g = readFileSync(root + 'src/game/Game.ts', 'utf8'), gov = readFileSync(root + 'src/game/render/governor.ts', 'utf8');
  assert.doesNotMatch(g, /viewAhead\s*=/); assert.equal([...g.matchAll(/traffic\.drawReach = /g)].length, 3); assert.doesNotMatch(gov, /'traffic'/); assert.doesNotMatch(g, /id: 'traffic'/);
  assert.equal(new M.Traffic(net).viewAhead, M.TRAFFIC_REACH);
});
await check('drawn as Retro Low draws and as Ultra draws, the same cars to the last digit over 40 s; Retro just draws fewer of them', () => {
  const run = (q) => { const far = M.QUALITY[q].drawDistance * 1.15, eye = new M.Vector3(); let drawn = 0, n = 0; const out = []; const r = drive({ density: 'moderate', each: (t, i, at) => { if (i % 60) return; t.drawReach = far; eye.set(at.x, at.y, at.z); t.render(1, i * DT, eye, 60); drawn += t.renderOrder.length; n++; for (const c of t.renderOrder) assert.ok(Math.hypot(c.x - at.x, c.z - at.z) <= far + 1); out.push(row(t)); } }); return { out: out.join('\n'), drawn: drawn / n, met: r.met }; };
  const low = run('low'), ultra = run('ultra'); assert.equal(low.out, ultra.out); assert.equal(low.met, ultra.met); assert.ok(low.drawn < ultra.drawn * 0.85, `${low.drawn} ${ultra.drawn}`); return `${low.drawn.toFixed(0)} cars drawn in Retro Low, ${ultra.drawn.toFixed(0)} in Ultra`;
});
await check('a new car is made 1,152 m or more away (or well behind on your own road), and comes up to its size instead of popping in', () => {
  let nearest = 1e9, made = 0; const known = new Set(), eye = new M.Vector3(), m = new M.Matrix4(), size = (t, c) => { const k = t.renderOrder.filter((o) => o.cls === c.cls).indexOf(c); t.bodyInstances(c.cls).getMatrixAt(k, m); return m.getMaxScaleOnAxis(); };
  let watched = null; const seen = [];
  drive({ density: 'moderate', secs: 20, each: (t, i, at) => {
    for (const c of t.cars) if (!known.has(c)) { known.add(c); if (i) { made++; if (!(c.path === road && c.s < at.s - 240)) nearest = Math.min(nearest, Math.hypot(c.x - at.x, c.z - at.z)); if (!watched) watched = c; } else assert.ok(!c.fresh, 'the cars there at the start are whole at once'); }
    eye.set(at.x, at.y, at.z); t.drawReach = 1e9; if (watched && t.cars.includes(watched)) { t.render(1, i * DT, eye, 60); seen.push(size(t, watched)); }
  } });
  assert.ok(made > 50, String(made)); assert.ok(nearest > 1130, `one was made ${nearest.toFixed(0)} m away`); assert.ok(seen[0] < 0.02 && seen.slice(0, 144).every((v, k) => k === 0 || v >= seen[k - 1] - 1e-6) && Math.abs(seen[150] - 1) < 1e-6, `${seen[0]} ${seen[72]} ${seen[150]}`); return `${made} made, the nearest ${nearest.toFixed(0)} m away`;
});
await check('Retro Low is as hard as it was: at 200 mph it meets about as many cars as with its old reach of 855 m, where Ultra\'s old 2,280 m gave far more', () => {
  const said = [];
  for (const density of ['light', 'moderate']) { const mean = (reach) => { let a = 0; for (let k = 1; k <= 8; k++) a += drive({ reach, density, seed: k }).met; return a / 8; }; const [low, now, ultra] = [mean(855), mean(M.TRAFFIC_REACH), mean(2280)]; said.push(`${density}: ${low.toFixed(1)} then, ${now.toFixed(1)} now, ${ultra.toFixed(1)} with Ultra's`); assert.ok(Math.abs(now / low - 1) < 0.2, said.at(-1)); }
  return said.join('; ');
});
console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
