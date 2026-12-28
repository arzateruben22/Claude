// What you hold at Vega & Vinnie's is in your hand and nowhere else (2026-12-28: a glass stood inside the dress and through the flat
// hand on a lap). Every character a player can be, standing, walking, seated on each kind of seat and sipping, with a glass, a basket
// and both, near and middle detail (the venue's own step, engine/hold-pose.ts Holding, after the clips): the two are clear of each other, no point of the glass, the basket or the hand that holds it lies inside the body, the legs or
// the clothes, and no finger inside the glass. A sip and a toast take the glass up to where the clip alone
// has the hand, at the mouth, smoothly, and bring it back out in front; and the live clock the venue steps by moves every frame.
//   node tests/held-items.mjs [--none] (--none: without the hold, to see the fault)
import { build } from 'esbuild';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), SRC = path.join(ROOT, 'src'), OUT = path.join(ROOT, 'tests/out/held'), none = process.argv.includes('--none'); mkdirSync(OUT, { recursive: true });
const file = path.join(OUT, 'held.cjs');
await build({
  stdin: { contents: `export * as THREE from 'three'; export { buildPerson } from './onfoot/people'; export { castPerson, CAST_IDS } from './onfoot/cast'; export { B } from './onfoot/people/body'; export { ClipLayer } from './onfoot/engine/sim/clips';
    export { Holding } from './onfoot/engine/hold-pose'; export { liveClock } from './onfoot/lot57/clock'; export { itemGeometry } from './onfoot/engine/sim/held'; export { handPoint } from './onfoot/venues/sportsbar/crew';`, resolveDir: SRC, loader: 'ts' },
  outfile: file, bundle: true, format: 'cjs', platform: 'node', target: 'es2022', logLevel: 'error', define: { 'import.meta.env': '{}', 'import.meta.url': '"http://x/"' },
  loader: { '.webp': 'dataurl', '.png': 'dataurl', '.glb': 'dataurl', '.jpg': 'dataurl', '.svg': 'dataurl', '.woff2': 'dataurl', '.css': 'empty' },
  plugins: [{ name: 'game', setup(b) { b.onResolve({ filter: /^@game\// }, (a) => b.resolve('./' + a.path.slice(6), { resolveDir: SRC, kind: 'import-statement' })); b.onResolve({ filter: /\?url$/ }, (a) => ({ path: path.resolve(a.resolveDir, a.path.replace(/\?url$/, '')) })); } }],
});
const { THREE, buildPerson, castPerson, CAST_IDS, ClipLayer, Holding, liveClock, itemGeometry, handPoint } = (await import(pathToFileURL(file).href)).default;
let bad = 0; const mm = (v) => (v * 1000).toFixed(0);
{ const t = readFileSync(path.join(SRC, 'onfoot/venues/sportsbar/life.ts'), 'utf8'), ok = /this\.clips\.apply\(p, dt\);[^;]*;\s*this\.hold\.step\(p, dt, /.test(t); if (!ok) bad++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  the venue holds your arm after your clips`); }
const meshes = (p) => { const L = []; p.group.traverse((o) => { if (o.isSkinnedMesh) { let v = true; for (let x = o; x; x = x.parent) v &&= x.visible; if (v) L.push(o); } }); return L; };
/** her or his skinned points, each with the bone it follows most */
function points(p) {
  p.group.updateMatrixWorld(true); const out = [];
  for (const m of meshes(p)) { const g = m.geometry, P = g.attributes.position, S = g.attributes.skinIndex, W = g.attributes.skinWeight, names = m.skeleton.bones.map((b) => b.name), M = m.skeleton.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, m.skeleton.boneInverses[i]).multiply(m.bindMatrix).elements), o = new Float32Array(P.count * 3), bone = [];
    for (let v = 0; v < P.count; v++) { let top = 0, tw = -1; for (let k = 0; k < 4; k++) { const w = W.getComponent(v, k); if (!w) continue; const b = S.getComponent(v, k), e = M[b], x = P.getX(v), y = P.getY(v), z = P.getZ(v); if (w > tw) { tw = w; top = b; } for (let d = 0; d < 3; d++) o[v * 3 + d] += w * (e[d] * x + e[4 + d] * y + e[8 + d] * z + e[12 + d]); } bone.push(names[top]); }
    out.push({ o, bone, I: g.index.array }); }
  return out;
}
const ARM = /^(arm|fore|hand|fing|index|middle|ring|little|thumb|clav|watch|prop)/i, HAND = (s) => new RegExp(`^(hand|fing|(index|middle|ring|little|thumb)\\d)${s}$`);
/** how deep any of `pts` is inside the body: behind the nearest piece of it, straight in */
function deep(parts, pts, top) {
  let worst = 0; const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Vector3(), t3 = new THREE.Triangle(), box = new THREE.Box3().setFromPoints(pts).expandByScalar(0.09), T = [];
  for (const { o, bone, I } of parts) for (let i = 0; i < I.length; i += 3) { const [x, y, z] = [I[i], I[i + 1], I[i + 2]]; if (ARM.test(bone[x]) || ARM.test(bone[y]) || ARM.test(bone[z]) || /^(head|neck|hair|tress)/.test(bone[x])) continue; a.fromArray(o, x * 3); if (!box.containsPoint(a)) continue; b.fromArray(o, y * 3); c.fromArray(o, z * 3); T.push([a.clone(), b.clone(), c.clone()]); }
  // (a point is inside when a ray out of it, whichever of six ways, meets the back of the cloth or the skin first)
  const ray = new THREE.Ray(), ways = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0.6, 0.5, 0.62]].map((v) => new THREE.Vector3(...v).normalize());
  for (const p of pts) { let best = 9, side = 0; for (const [A, Bb, C] of T) { t3.set(A, Bb, C); t3.closestPointToPoint(p, q); const d = q.distanceTo(p); if (d < best - 1e-6) { best = d; t3.getNormal(n); side = n.dot(q.clone().sub(p)); } }
    if (best > 0.08 || side <= 0) continue; let inn = 0; for (const w of ways) { ray.set(p, w); let s = 9, back = false; for (const [A, Bb, C] of T) { const h = ray.intersectTriangle(A, Bb, C, false, q); if (!h) continue; const d = h.distanceTo(p); if (d < s) { s = d; t3.set(A, Bb, C); t3.getNormal(n); back = n.dot(w) > 0; } } if (s < 9 && back) inn++; }
    if (inn >= 4 && best > worst) { worst = best; top.at = p.clone(); } }
  return worst;
}
const SEATS = [['on a stool', 0.78, 'stool'], ['on a chair', 0.47, 'chair'], ['in a booth', 0.47, 'booth']], glass = itemGeometry('glass', true).attributes.position, basket = itemGeometry('basket', true).attributes.position;
const ONLY = process.argv.find((a) => a.startsWith('--who='))?.slice(6).split(',');
{ const t0 = Date.UTC(2026, 11, 28, 5, 0, 0, 3), s = []; for (let i = 0; i < 600; i++) s.push((liveClock(new Date(t0 + Math.round((i + 1) * 50 / 3))).hour - liveClock(new Date(t0 + Math.round(i * 50 / 3))).hour) * 3.6e6);
  const lo = Math.min(...s), hi = Math.max(...s), ok = lo > 10 && hi < 25; if (!ok) bad++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  the live clock at 60 frames a second: ${lo.toFixed(1)} to ${hi.toFixed(1)} ms a frame`); }
/** a sip with the hold against the clip alone (whose hand goes to the mouth): how far off at the top, the longest way in one frame, how far off the hold without a sip at the end */
function sip(id, seat) {
  const run = (held, sips = true) => { const p = buildPerson({ ...castPerson(id), quality: 'high', lod: 1 }), clips = new ClipLayer(), hold = new Holding(), at = []; p.group.userData.floor = 0; p.play('idle');
    const step = () => { p.update(1 / 60); clips.apply(p, 1 / 60); if (held) hold.step(p, 1 / 60, true, false, clips); p.group.updateMatrixWorld(true); return handPoint(p, 'R', new THREE.Vector3(), 'cup').clone(); };
    if (seat) { p.group.userData.seatKind = seat[2]; p.group.position.set(0, seat[1] - 0.47, -0.55); p.play('sit'); } for (let i = 0; i < 150; i++) step(); at.push(step()); if (sips) clips.play(p, 'drink', { upper: true }); for (let i = 0; i < 160; i++) at.push(step()); const e = p.eyes(new THREE.Vector3()); p.dispose(); return { at, e }; };
  const a = run(true), b = run(false), c = run(true, false); let top = 0, jump = 0; for (let i = 51; i < 100; i++) top = Math.max(top, a.at[i].distanceTo(b.at[i])); for (let i = 1; i < a.at.length; i++) jump = Math.max(jump, a.at[i].distanceTo(a.at[i - 1]));
  return { top, jump, end: a.at.at(-1).distanceTo(c.at.at(-1)), mouth: b.at[75].distanceTo(b.e), low: a.at[0].distanceTo(a.e) };
}
for (const id of none ? [] : ONLY ?? [...new Set([...CAST_IDS, 'chad', 'chadaline', 'luna'])]) for (const seat of [null, SEATS[0]]) {
  const s = sip(id, seat), ok = s.top < 0.01 && s.jump < 0.06 && s.end < 0.002 && s.mouth < s.low - 0.15; if (!ok) bad++;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${id}, a sip ${seat ? seat[0] : 'standing'}: at the top ${mm(s.top)} mm from the clip's hand (${mm(s.mouth)} mm from the eyes, held ${mm(s.low)}), at most ${mm(s.jump)} mm a frame, back within ${mm(s.end)} mm`);
}
for (const id of ONLY ?? [...new Set([...CAST_IDS, 'chad', 'chadaline', 'luna'])]) for (const lod of [0, 1]) {
  const lines = [];
  for (const what of ['glass', 'basket', 'both']) for (const [pose, h, kind] of [['standing', 0, null], ['walking', 0, null], ...SEATS]) {
    const p = buildPerson({ ...castPerson(id), quality: 'high', lod }), clips = new ClipLayer(), hold = new Holding(), sides = what === 'both' ? ['R', 'L'] : what === 'glass' ? ['R'] : ['L']; p.group.userData.floor = 0;
    const step = () => { p.update(1 / 60); clips.apply(p, 1 / 60); if (!none) hold.step(p, 1 / 60, what !== 'basket', what !== 'glass', clips); return sides.map((s) => handPoint(p, s, new THREE.Vector3(), s === 'R' ? 'cup' : 'bowl')); };
    p.play('idle'); for (let i = 0; i < 30; i++) step(); if (kind) { p.group.userData.seatKind = kind; if (kind === 'booth') p.group.userData.booth = { x: 0.62, z: 0 }; p.group.position.set(0, h - 0.47, kind === 'booth' ? 0 : -0.55); p.play('sit'); } if (pose === 'walking') p.play('walk');
    let w = { d: 0, f: 0, near: 9 }; const looks = pose === 'walking' ? 8 : 1; for (let i = 0; i < 200; i++) { if (pose === 'walking') p.group.position.z += 1.24 / 60; step(); }
    for (let l = 0; l < looks; l++) { let at; for (let i = 0; i < 8; i++) { if (pose === 'walking') p.group.position.z += 1.24 / 60; at = step(); } const parts = points(p); if (at[0] && at[1]) w.near = Math.min(w.near, Math.hypot(at[0].x - at[1].x, at[0].z - at[1].z));
      sides.forEach((s, i) => { const g = s === 'R' ? glass : basket, hp = at[i]; if (!hp) { w.d = 9; return; } const pts = []; for (let v = 0; v < g.count; v++) pts.push(new THREE.Vector3(hp.x + g.getX(v), hp.y - (s === 'R' ? 0.07 : 0.03) + g.getY(v), hp.z + g.getZ(v))); if (s === 'R') for (let k = 0; k < 7; k++) pts.push(new THREE.Vector3(hp.x, hp.y - 0.07 + k * 0.0225, hp.z));
        const R = HAND(s), hand = []; for (const { o, bone } of parts) for (let v = 0; v < bone.length; v++) if (R.test(bone[v])) hand.push(new THREE.Vector3().fromArray(o, v * 3));
        const top = {}, a = deep(parts, pts, top), b = deep(parts, hand.filter((_, k) => k % 3 === 0), top); if (Math.max(a, b) > w.d) { w.d = Math.max(a, b); w.what = `${a > b ? (s === 'R' ? 'glass' : 'basket') : 'hand'}`; }
        if (s === 'R') for (const v of hand) { const y = v.y - (hp.y - 0.07); if (y < 0 || y > 0.135) continue; const r = 0.031 + 0.009 * y / 0.135 - Math.hypot(v.x - hp.x, v.z - hp.z); if (r > w.f) w.f = r; } }); }
    if (w.d > 0.004) lines.push(`${pose}, ${what}: ${w.what} ${mm(w.d)} mm inside`); if (w.near < 0.15) lines.push(`${pose}: the basket ${mm(0.15 - w.near)} mm into the glass`); if (w.f > 0.006) lines.push(`${pose}, ${what}: a finger ${mm(w.f)} mm inside the glass`); p.dispose();
  }
  if (lines.length) bad++; console.log(`  ${lines.length ? 'FAIL' : 'PASS'}  ${id}, level ${lod}  ${lines.join('; ') || 'glass, basket and both, standing, walking and seated: nothing in the body'}`);
}
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
