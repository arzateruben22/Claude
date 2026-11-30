// The measurements behind the OC Hypercar's modelled cabin's fit (src/preview/cabin-glb.ts CABIN_FITS; the numbers are
// in PROJECT_OC_HYPERCAR.md, 'The modelled cabin'). It loads a dev export of the whole car in a bare three.js page
// (not the game) and casts rays from the driver's eye:
//   - how much of display_cluster the eye sees, and what covers the rest, as modelled and for each candidate fix
//     (raised 2 cm, the code-built car's camera nudge, both, lowered into the wheel's opening, the wheel lowered);
//   - the same for display_centre as it comes forward out of the dash;
//   - the windscreen from the eye: the first surface hit over a fan of directions, as modelled and with the body's
//     greenhouse triangles left out (the seat cut);
//   - with --headroom: the nearest surface to the eye for a few eye heights (slow: every ray against 180k triangles).
//
//   node tools/cabin-probe.mjs --glb=/path/to/p4_full.glb [--headroom]
//   (the export: python3 control/hypercar/phase4/scripts/export_dev.py -- <P4.blend> p4_full.glb p4_cabin.glb)
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const GLB = path.resolve((process.argv.find((a) => a.startsWith('--glb=')) ?? '').slice(6) || 'p4_full.glb');
if (!existsSync(GLB)) { console.error(`No GLB at ${GLB} (see the header for the export)`); process.exit(2); }
const PAGE = `<!doctype html><meta charset="utf-8"><title>cabin probe</title>
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>
<script type="module">
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const car = (await new GLTFLoader().loadAsync('/car.glb')).scene; car.updateMatrixWorld(true);
car.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) m.side = T.DoubleSide; });
const node = (n) => car.getObjectByName(n), rc = new T.Raycaster(), orig = new Map();
window.eye = () => node('eye').getWorldPosition(new T.Vector3()).toArray();
// move a node by d (the car's axes) from where the model has it; reset puts every moved node back
window.move = (name, d) => { const o = node(name); if (!orig.has(name)) orig.set(name, o.position.clone()); o.parent.updateMatrixWorld(true);
  o.position.copy(orig.get(name)).add(new T.Vector3(...d).applyMatrix3(new T.Matrix3().setFromMatrix4(o.parent.matrixWorld).invert())); o.updateMatrixWorld(true); };
window.reset = () => { for (const [n, p] of orig) { const o = node(n); o.position.copy(p); o.updateMatrixWorld(true); } };
window.hide = (name, on) => { node(name).visible = !on; };
// rays from the eye to a grid over a slot: the first thing each meets ('.' the slot itself); rows top to bottom
window.blockers = (eye, slot, nu, nv) => {
  const s = node(slot), p = s.geometry.attributes.position, uv = s.geometry.attributes.uv, c = {};
  for (let i = 0; i < p.count; i++) c['' + Math.round(uv.getX(i)) + Math.round(uv.getY(i))] = new T.Vector3().fromBufferAttribute(p, i).applyMatrix4(s.matrixWorld);
  const E = new T.Vector3(...eye), targets = []; car.traverse((o) => { if (o.isMesh && o !== s && o.visible) targets.push(o); });
  const rows = []; let seen = 0;
  for (let j = 0; j < nv; j++) { const row = [];
    for (let i = 0; i < nu; i++) { const u = (i + 0.5) / nu, v = (j + 0.5) / nv, P = c['00'].clone().lerp(c['10'], u).lerp(c['01'].clone().lerp(c['11'], u), v), d = P.sub(E), L = d.length();
      rc.set(E, d.normalize()); rc.near = 0.02; rc.far = L - 0.002; const h = rc.intersectObjects(targets, false)[0]; row.push(h ? h.object.name : '.'); if (!h) seen++; }
    rows.push(row); }
  return { rows, seen: seen / (nu * nv) };
};
// leave the body's triangles whose centres are inside the boxes out of its draw (and so out of the rays)
let idx0 = null;
window.seatCut = (boxes) => { const b = node('OC_Hypercar_Body'), g = b.geometry, idx = g.index.array, pos = g.attributes.position; idx0 ??= idx.slice();
  const keep = [], v = new T.Vector3(), c = new T.Vector3(); let cut = 0;
  for (let i = 0; i < idx0.length; i += 3) { c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(pos, idx0[i + k])); c.multiplyScalar(1 / 3).applyMatrix4(b.matrixWorld);
    if (boxes.some((B) => c.x > B[0] && c.x < B[1] && c.y > B[2] && c.y < B[3] && c.z > B[4] && c.z < B[5])) cut++; else keep.push(idx0[i], idx0[i + 1], idx0[i + 2]); }
  idx.set(keep, 0); g.setDrawRange(0, keep.length); g.index.needsUpdate = true; return { kept: keep.length / 3, cut }; };   // (rays honour the draw range)
// a fan from the eye: the first mesh hit and its distance, rows top to bottom
window.fan = (eye, az, el, skip) => { const E = new T.Vector3(...eye), targets = []; car.traverse((o) => { if (o.isMesh && o.visible && !skip.some((s) => o.name.includes(s))) targets.push(o); });
  return el.map((e) => az.map((a) => { rc.set(E, new T.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e))); rc.near = 0.02; rc.far = 30; const h = rc.intersectObjects(targets, false)[0]; return h ? [h.object.name, +h.distance.toFixed(3)] : null; })); };
window.nearest = (eye) => { const E = new T.Vector3(...eye), targets = []; car.traverse((o) => { if (o.isMesh && o.visible) targets.push(o); }); let min = 9, who = '';
  for (let el = -80; el <= 89; el += 3) for (let az = -180; az < 180; az += 4) { const a = az * Math.PI / 180, b = el * Math.PI / 180; rc.set(E, new T.Vector3(Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b))); rc.near = 0; rc.far = 1; const h = rc.intersectObjects(targets, false)[0]; if (h && h.distance < min) { min = h.distance; who = h.object.name + ' az ' + az + ' el ' + el; } }
  return { m: +min.toFixed(3), who }; };
window.ready = true;
</script>`;
const server = createServer(async (req, rsp) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  try {
    if (u === '/') { rsp.writeHead(200, { 'content-type': 'text/html' }); rsp.end(PAGE); return; }
    const f = u === '/car.glb' ? GLB : u.startsWith('/three/') ? path.join(ROOT, 'node_modules', 'three', u.slice(7)) : null;
    if (!f) throw 0;
    rsp.writeHead(200, { 'content-type': f.endsWith('.glb') ? 'model/gltf-binary' : 'text/javascript' }); rsp.end(await readFile(f));
  } catch { rsp.writeHead(404); rsp.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const page = await browser.newPage(); page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction('window.ready === true', null, { timeout: 180000 });
const E = await page.evaluate(() => window.eye());
const sym = (n) => n === '.' ? '.' : /rim_carbon_top/.test(n) ? 'T' : /rim/.test(n) ? 'L' : /binnacle/.test(n) ? 'H' : /shiftlight|stripe/.test(n) ? 's' : /paddle/.test(n) ? 'p' : /spoke|hub|emblem|pad|knob/.test(n) ? 'w' : /dash/.test(n) ? 'D' : /bezel/.test(n) ? 'z' : '?';
const seen = async (label, eye, slot, moves = {}, hidden = [], grid = [32, 12]) => {
  await page.evaluate(() => window.reset());
  for (const [n, d] of Object.entries(moves)) await page.evaluate(([n, d]) => window.move(n, d), [n, d]);
  for (const n of hidden) await page.evaluate((n) => window.hide(n, true), n);
  const r = await page.evaluate(([e, s, g]) => window.blockers(e, s, g[0], g[1]), [eye, slot, grid]);
  for (const n of hidden) await page.evaluate((n) => window.hide(n, false), n);
  console.log(`${label}: ${(r.seen * 100).toFixed(0)} % seen`); for (const row of r.rows) console.log('   ' + row.map(sym).join(''));
};
console.log(`eye ${E.map((v) => +v.toFixed(3))}   (. seen, T the rim's carbon top, L its leather, H the hood, s shift lights, p paddles, w hub and spokes, D dash, z bezel)`);
const up = { display_cluster: [0, 0.02, 0], cockpit_binnacle_hood: [0, 0.02, 0] }, nudge = [E[0], E[1] + 0.01, E[2] - 0.12];
await seen('cluster, as modelled', E, 'display_cluster');
await seen('cluster, raised 2 cm with its hood', E, 'display_cluster', up);
await seen("cluster, the code-built car's camera nudge (1 cm up, 12 cm forward)", nudge, 'display_cluster');
await seen('cluster, both', nudge, 'display_cluster', up);
await seen('cluster, 7 cm down and 1.7 cm toward the driver, no hood (the fit)', E, 'display_cluster', { display_cluster: [0, -0.07, 0.017] }, ['cockpit_binnacle_hood']);
await seen('cluster as modelled, the wheel 5.6 cm lower', E, 'display_cluster', { steer_column: [0, -0.056, 0] });
await seen('centre screen, as modelled', E, 'display_centre', {}, [], [16, 16]);
await seen('centre screen, 7 cm toward the driver (the fit)', E, 'display_centre', { display_centre: [0, 0, 0.07] }, [], [16, 16]);
await page.evaluate(() => window.reset());
const D = Math.PI / 180, az = Array.from({ length: 61 }, (_, i) => (-60 + i * 2) * D), el = Array.from({ length: 24 }, (_, j) => (40 - j * 2.5) * D);
const fan = async (label) => {
  const rows = await page.evaluate(([e, az, el]) => window.fan(e, az, el, ['Glass']), [E, az, el]);
  console.log(`${label}: the first surface from the eye, azimuth -60..60, elevation 40 (top) to -17.5 degrees   (# body within 0.6 m, B body beyond, h headliner, d dash, w wheel, c door card, m mirror)`);
  rows.forEach((row, j) => console.log(row.map((h) => !h ? ' ' : /Body/.test(h[0]) ? (h[1] < 0.6 ? '#' : 'B') : /headliner/.test(h[0]) ? 'h' : /mirror/.test(h[0]) ? 'm' : /dash|binnacle|display|vent/.test(h[0]) ? 'd' : /steer/.test(h[0]) ? 'w' : /door/.test(h[0]) ? 'c' : 'o').join('') + `  ${(40 - j * 2.5).toFixed(1)}`));
};
await fan('the windscreen as modelled (glass not counted)');
console.log('seat cut', await page.evaluate(() => window.seatCut([[-0.85, 0.85, 0.8, 1.3, -0.86, 0.8], [-0.56, 0.56, 0.15, 0.84, -1.02, -0.78]])));
await fan("with the body's greenhouse triangles left out");
if (process.argv.includes('--headroom')) for (const dy of [0, 0.02, 0.03, 0.045]) console.log(`nearest surface to the eye raised ${dy * 100} cm:`, await page.evaluate((e) => window.nearest(e), [E[0], E[1] + dy, E[2]]));
await browser.close(); server.close();
