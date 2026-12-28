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
  stdin: { contents: `export * as THREE from 'three'; export { buildPerson } from './onfoot/people'; export { castPerson, CAST_IDS } from './onfoot/cast'; export { driverPerson } from './onfoot/lot57/driver'; export { B } from './onfoot/people/body'; export { ClipLayer } from './onfoot/engine/sim/clips';
    export { Holding, LIP, BITE, REST, SET_S } from './onfoot/engine/hold-pose'; export { slots } from './onfoot/venues/sportsbar/layout'; export { tableTop } from './onfoot/venues/sportsbar/objects'; export { liveClock } from './onfoot/lot57/clock'; export { itemGeometry } from './onfoot/engine/sim/held'; export { handPoint } from './onfoot/venues/sportsbar/crew';`, resolveDir: SRC, loader: 'ts' },
  outfile: file, bundle: true, format: 'cjs', platform: 'node', target: 'es2022', logLevel: 'error', define: { 'import.meta.env': '{}', 'import.meta.url': '"http://x/"' },
  loader: { '.webp': 'dataurl', '.png': 'dataurl', '.glb': 'dataurl', '.jpg': 'dataurl', '.svg': 'dataurl', '.woff2': 'dataurl', '.css': 'empty' },
  plugins: [{ name: 'game', setup(b) { b.onResolve({ filter: /^@game\// }, (a) => b.resolve('./' + a.path.slice(6), { resolveDir: SRC, kind: 'import-statement' })); b.onResolve({ filter: /\?url$/ }, (a) => ({ path: path.resolve(a.resolveDir, a.path.replace(/\?url$/, '')) })); } }],
});
const { THREE, driverPerson, buildPerson, castPerson, CAST_IDS, ClipLayer, Holding, LIP, BITE, REST, SET_S, slots, tableTop, liveClock, itemGeometry, handPoint } = (await import(pathToFileURL(file).href)).default;
/** a driver who is none of the characters: the people builder's own body */
const plainDriver = () => driverPerson({ id: 'closer', pres: 'm', skin: 1, car: 'rossini-gt', name: 'Driver', character: null });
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
function deep(parts, pts, top, only = null) {
  let worst = 0; const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Vector3(), t3 = new THREE.Triangle(), box = new THREE.Box3().setFromPoints(pts).expandByScalar(0.09), T = [];
  for (const { o, bone, I } of parts) for (let i = 0; i < I.length; i += 3) { const [x, y, z] = [I[i], I[i + 1], I[i + 2]]; if (only ? !(only.test(bone[x]) && only.test(bone[y]) && only.test(bone[z])) : ARM.test(bone[x]) || ARM.test(bone[y]) || ARM.test(bone[z]) || /^(head|neck|hair|tress)/.test(bone[x])) continue; a.fromArray(o, x * 3); if (!box.containsPoint(a)) continue; b.fromArray(o, y * 3); c.fromArray(o, z * 3); T.push([a.clone(), b.clone(), c.clone()]); }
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
/** how deep any of `pts` is inside the head (the face, the hair over it, the neck) */
const HEADS = /^(head|neck|hair|tress|jaw)/;
/** the glass's points and the line down its middle, held at `hp` and leaning by `lean` */
const glassAt = (hp, lean) => { const L = []; for (let v = 0; v < glass.count; v++) L.push(new THREE.Vector3(glass.getX(v), glass.getY(v) - 0.07, glass.getZ(v))); for (let k = 0; k < 7; k++) L.push(new THREE.Vector3(0, k * 0.0225 - 0.07, 0)); return L.map((v) => v.applyQuaternion(lean).add(hp)); };
/** a sip: how near the rim comes to the lips at the top and how far the glass is tipped there, the longest way in one frame, how far off the hold it ends, and on the way
 *  up, there and down again how deep the glass or the hand is in the head or the body, a finger in the glass, and how far the wrist bends */
function sip(id, seat, lod) {
  const run = (sips) => { const p = buildPerson({ ...(id === 'plain' ? plainDriver() : castPerson(id)), quality: 'high', lod }), clips = new ClipLayer(), hold = new Holding(), at = []; p.group.userData.floor = 0; p.play('idle');
    const step = () => { p.update(1 / 60); clips.apply(p, 1 / 60); hold.step(p, 1 / 60, true, false, clips); p.group.updateMatrixWorld(true); return handPoint(p, 'R', new THREE.Vector3(), 'cup').clone(); };
    if (seat) { p.group.userData.seatKind = seat[2]; if (seat[2] === 'booth') p.group.userData.booth = { x: 0.62, z: 0 }; p.group.position.set(0, seat[1] - 0.47, seat[2] === 'booth' ? 0 : -0.55); p.play('sit'); } for (let i = 0; i < 200; i++) step(); at.push(step());
    const r = { at, rim: 9, tip: 0, late: 0, face: 0, body: 0, finger: 0, wrist: 0, what: '' }; if (sips) clips.play(p, 'drink', { upper: true });
    for (let i = 0; i < 160; i++) { const hp = step(); at.push(hp); if (!sips) continue; const up = new THREE.Vector3(0, 1, 0).applyQuaternion(hold.lean), tip = up.angleTo(new THREE.Vector3(0, 1, 0)) * 57.3; if (i > 142) r.late = Math.max(r.late, tip);
      if (i === 75) { const lips = p.mouth(new THREE.Vector3()), c = hp.clone().addScaledVector(up, 0.065), d = lips.clone().sub(c); d.addScaledVector(up, -d.dot(up)).setLength(0.04); r.rim = c.add(d).distanceTo(lips); r.tip = tip; r.toward = up.dot(lips.clone().sub(p.group.position).setY(0).normalize()); }
      if (i % 6) continue; const parts = points(p), hand = [], lower = []; for (const { o, bone } of parts) for (let v = 0; v < bone.length; v++) if (HAND('R').test(bone[v])) hand.push(new THREE.Vector3().fromArray(o, v * 3)); else if (bone[v] === 'foreR') lower.push(new THREE.Vector3().fromArray(o, v * 3));
      r.wrist = Math.max(r.wrist, 2 * Math.acos(Math.min(1, Math.abs(p.group.getObjectByName('handR').quaternion.w))) * 57.3);
      for (const [w, pts] of [['glass', glassAt(hp, hold.lean)], ['hand', hand.filter((_, k) => k % 3 === 0)], ['forearm', lower]]) { const f = deep(parts, pts, {}, HEADS), b = w === 'forearm' ? 0 : deep(parts, pts, {}); if (f > r.face) { r.face = f; r.what = `${w} in the head at ${i}`; } if (b > r.body) { r.body = b; r.where = `${w} in the body at ${i}`; } }
      const inv = hold.lean.clone().invert(), v = new THREE.Vector3(); for (const h of hand) { v.copy(h).sub(hp).applyQuaternion(inv); const y = v.y + 0.07; if (y < 0 || y > 0.135) continue; r.finger = Math.max(r.finger, 0.031 + 0.009 * y / 0.135 - Math.hypot(v.x, v.z)); } }
    p.dispose(); return r; };
  const r = run(true), c = run(false); r.jump = 0; for (let i = 1; i < r.at.length; i++) r.jump = Math.max(r.jump, r.at[i].distanceTo(r.at[i - 1])); r.end = r.at.at(-1).distanceTo(c.at.at(-1)); return r;
}
for (const a of process.argv) { const m = /^--lip-(\w+)=(.+)$/.exec(a); if (m) LIP[m[1]] = +m[2]; }
const EVERY = ONLY ?? [...new Set([...CAST_IDS, 'chad', 'chadaline', 'luna', 'plain'])];
for (const id of none || process.argv.includes('--bite') || process.argv.includes('--table') ? [] : EVERY) for (const seat of [null, SEATS[0], SEATS[2]]) {
  const s = sip(id, seat, 1), ok = s.rim < 0.04 && s.tip > 35 && s.tip < 50 && s.toward < 0 && s.late < 1 && s.jump < 0.06 && s.end < 0.002 && s.face < 0.004 && s.body < 0.004 && (id === 'plain' || s.finger < 0.006);   // (the builder's own hand has no fingers to lay round a thing: the glass has always stood in its palm)
  if (!ok) bad++;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${id}, a sip ${seat ? seat[0] : 'standing'}: the rim ${mm(s.rim)} mm from the lips, tipped ${s.tip.toFixed(0)} degrees${s.toward < 0 ? '' : ' THE WRONG WAY'}, at most ${mm(s.jump)} mm a frame, back within ${mm(s.end)} mm; in the head ${mm(s.face)} mm ${s.what}, in the body ${mm(s.body)} mm ${s.where ?? ''}, a finger in the glass ${mm(s.finger)} mm; the wrist ${s.wrist.toFixed(0)}`);
}
/** a bite, with the glass in the other hand or without: how much nearer the food comes to the lips and how near at the top, how far the basket lifts, and the same checks */
function bite(id, seat, both, still = false) {
  const p = buildPerson({ ...(id === 'plain' ? plainDriver() : castPerson(id)), quality: 'high', lod: 1 }), clips = new ClipLayer(), hold = new Holding(), V = () => new THREE.Vector3(); p.group.userData.floor = 0; p.play('idle');
  const step = () => { p.update(1 / 60); clips.apply(p, 1 / 60); hold.step(p, 1 / 60, both, true, clips); const hp = handPoint(p, 'L', V(), 'bowl').clone(), g = both ? handPoint(p, 'R', V(), 'cup').clone() : null; p.group.updateMatrixWorld(true); return { hp, g }; };
  if (seat) { p.group.userData.seatKind = seat[2]; if (seat[2] === 'booth') p.group.userData.booth = { x: 0.62, z: 0 }; p.group.position.set(0, seat[1] - 0.47, seat[2] === 'booth' ? 0 : -0.55); p.play('sit'); } for (let i = 0; i < 200; i++) step();
  const gap = (hp) => hp.clone().setY(hp.y + 0.045).distanceTo(p.mouth(V())); let last = step(); const first = last, r = { from: gap(last.hp), to: 9, up: 0, jump: 0, d: 0, near: 9, what: '' }; if (!still) clips.play(p, 'eat', { upper: true });
  for (let i = 0; i < 160; i++) { const s = step(); r.jump = Math.max(r.jump, s.hp.distanceTo(last.hp)); last = s; if (still) continue; if (i === 70) { r.to = gap(s.hp); r.up = s.hp.y - first.hp.y; r.at = s.hp.clone().sub(p.mouth(V())); } if (i % 6) continue; const parts = points(p), bask = [], hand = [], right = [];
    for (let v = 0; v < basket.count; v++) bask.push(new THREE.Vector3(s.hp.x + basket.getX(v), s.hp.y - 0.03 + basket.getY(v), s.hp.z + basket.getZ(v)));
    for (const { o, bone } of parts) for (let v = 0; v < bone.length; v += 3) if (HAND('L').test(bone[v])) hand.push(V().fromArray(o, v * 3)); else if (!both && HAND('R').test(bone[v])) right.push(V().fromArray(o, v * 3));
    if (!both) { for (const h of right) { const y = h.y - s.hp.y + 0.03; if (y > 0 && y < 0.05) r.near = Math.min(r.near, Math.hypot(h.x - s.hp.x, h.z - s.hp.z) + 0.05); } }
    if (s.g) { const dy = s.hp.y - s.g.y; if (dy > -0.12 && dy < 0.1) r.near = Math.min(r.near, Math.hypot(s.hp.x - s.g.x, s.hp.z - s.g.z)); }
    for (const [w, pts] of [['basket', bask], ['hand', hand], ...(s.g ? [['glass', glassAt(s.g, hold.lean)]] : [])]) for (const only of [HEADS, null]) { const d = deep(parts, pts, {}, only); if (d > r.d) { r.d = d; r.what = `${w} in the ${only ? 'head' : 'body'} at ${i}`; } } }
  r.last = last.hp; p.dispose(); if (!still) r.end = r.last.distanceTo(bite(id, seat, both, true).last); return r;
}
for (const a of process.argv) { const m = /^--bite-(\w+)=(.+)$/.exec(a); if (m) BITE[m[1]] = +m[2]; }
for (const id of none || process.argv.includes('--sip') || process.argv.includes('--table') ? [] : EVERY) for (const seat of [null, SEATS[0], SEATS[2]]) for (const both of [true, false]) {
  const b = bite(id, seat, both), ok = b.up > 0.04 && b.to < b.from - 0.08 && b.jump < 0.04 && b.end < 0.002 && b.d < 0.004 && b.near > 0.14; if (!ok) bad++;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${id}, a bite ${seat ? seat[0] : 'standing'}${both ? ', a glass in the other hand' : ''}: the basket up ${mm(b.up)} mm, the food ${mm(b.from)} then ${mm(b.to)} mm from the lips (${b.at.toArray().map(mm)}), at most ${mm(b.jump)} mm a frame, back within ${mm(b.end)} mm; ${mm(b.d)} mm ${b.what}${both && b.near < 9 ? `; ${mm(b.near)} mm from the glass` : ''}`);
}
/** in the bar's own seats, at the real tables: how far the lowest point of the glass, the basket and either hand is over the table top (under nought: in it), at rest and through a bite */
const PLACES = [['bar stool 3', 'stool'], ['high-top 1 w', 'hightop'], ['high-top 1 n', 'hightop'], ['booth 1 east 1.15', 'booth'], ['booth 1 west 1.95', 'booth'], ['patio table 1 ne', 'picnic'], ['patio table 1 sw', 'picnic'], ['patio high-top 1', 'hightop'], ['rail stool v ', 'stool'], ['bar gap 1', 'stand']].map(([n, kind]) => [slots().find((q) => q.id.startsWith(n)), kind]);
for (const a of process.argv) { const m = /^--rest-(\w+)=(.+)$/.exec(a); if (m) REST[m[1]] = JSON.parse(m[2]); }
for (const id of none || process.argv.includes('--sip') || process.argv.includes('--bite') ? [] : EVERY) for (const [slot, kind] of PLACES) {
  const low = { glass: 9, basket: 9, 'the right hand': 9, 'the left hand': 9 }; let jump = 0;
  // (the bar stands turned and maybe mirrored in the world: both ways round)
  for (const m of [1, -1]) { const p = buildPerson({ ...(id === 'plain' ? plainDriver() : castPerson(id)), quality: 'high', lod: 1 }), clips = new ClipLayer(), hold = new Holding(), V = () => new THREE.Vector3(), over = (x, z, r) => tableTop(x, z * m, r); let last = null;
    const stand = kind === 'stand'; p.group.userData.floor = 0.15; p.group.userData.seatKind = stand ? undefined : kind; if (kind === 'booth') p.group.userData.booth = { x: 0.62 * slot.face[0], z: 0 }; p.group.position.set(slot.at[0], stand ? 0.15 : slot.y - 0.47, slot.at[1] * m); p.group.rotation.y = Math.atan2(slot.face[0], slot.face[1] * m); p.play(stand ? 'idle' : 'sit');
    for (let i = 0; i < 420; i++) { if (i === 240) clips.play(p, 'eat', { upper: true }); p.update(1 / 60); clips.apply(p, 1 / 60); hold.step(p, 1 / 60, true, true, clips, over); if (i < 200) continue; const g = handPoint(p, 'R', V(), 'cup').clone(), b = handPoint(p, 'L', V(), 'bowl').clone(); if (last) jump = Math.max(jump, g.distanceTo(last[0]), b.distanceTo(last[1])); last = [g, b]; if (i % 12) continue;
      const see = (w, v) => { const t = tableTop(v.x, v.z * m); if (t !== null) low[w] = Math.min(low[w], v.y - t); };
      for (const v of glassAt(g, hold.lean)) see('glass', v); for (let v = 0; v < basket.count; v++) see('basket', V().set(b.x + basket.getX(v), b.y - 0.03 + basket.getY(v), b.z + basket.getZ(v)));
      for (const { o, bone } of points(p)) for (let v = 0; v < bone.length; v++) for (const [s, w] of [['R', 'the right hand'], ['L', 'the left hand']]) if (HAND(s).test(bone[v])) see(w, V().fromArray(o, v * 3)); }
    p.dispose(); }
  const least = Math.min(...Object.values(low)), ok = least > -0.002 && jump < 0.03; if (!ok) bad++;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${id}, ${slot.id}: over the table top ${Object.entries(low).filter(([, v]) => v < 9).map(([w, v]) => `${w} ${mm(v)}`).join(', ') || 'nothing'} mm, at most ${mm(jump)} mm a frame`);
}
/** the empty glass set down on the table in front: how near the arm takes its foot to the place, the longest way in a frame, and that neither goes into the table */
for (const id of none || process.argv.includes('--sip') || process.argv.includes('--bite') ? [] : EVERY) for (const [slot, kind] of PLACES) {
  const p = buildPerson({ ...(id === 'plain' ? plainDriver() : castPerson(id)), quality: 'high', lod: 1 }), clips = new ClipLayer(), hold = new Holding(), V = () => new THREE.Vector3(), over = (x, z, r) => tableTop(x, z, r); let last = null, jump = 0, off = 9, low = 9, back = 0;
  const stand = kind === 'stand'; p.group.userData.floor = 0.15; p.group.userData.seatKind = stand ? undefined : kind; if (kind === 'booth') p.group.userData.booth = { x: 0.62 * slot.face[0], z: 0 }; p.group.position.set(slot.at[0], stand ? 0.15 : slot.y - 0.47, slot.at[1]); p.group.rotation.y = Math.atan2(slot.face[0], slot.face[1]); p.play(stand ? 'idle' : 'sit');
  for (let i = 0; i < 330; i++) { const has = i < 240 + 60 * SET_S; if (i === 240) for (let on = 0; on < 0.32 && !hold.put; on += 0.04) { const x = last.x + slot.face[0] * on, z = last.z + slot.face[1] * on, y = tableTop(x, z, -0.05); if (y !== null) hold.put = V().set(x, y, z); } if (i === 240 && !hold.put) break; const spot = hold.put; if (!has) hold.put = null;
    p.update(1 / 60); clips.apply(p, 1 / 60); hold.step(p, 1 / 60, has, false, clips, over); if (i < 230) { last = handPoint(p, 'R', V(), 'cup').clone(); continue; } p.group.updateMatrixWorld(true); const g = handPoint(p, 'R', V(), 'cup').clone(); if (has) jump = Math.max(jump, g.distanceTo(last)); else back = Math.max(back, g.distanceTo(last)); last = g;
    if (has) { if (spot) off = g.clone().setY(g.y - 0.07).distanceTo(spot); if (i % 4 === 0) for (const v of glassAt(g, hold.lean)) { const t = tableTop(v.x, v.z); if (t !== null) low = Math.min(low, v.y - t); } } }
  p.dispose(); const none2 = off === 9, ok = none2 || (off < 0.05 && low > -0.01 && jump < 0.035 && back < 0.06); if (!ok) bad++;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${id}, ${slot.id}: ${none2 ? 'no table within reach (the glass goes to the nearest surface, as before)' : `the glass set down ${mm(off)} mm from its place, at least ${mm(low)} mm over the top, at most ${mm(jump)} mm a frame, the hand back at most ${mm(back)} mm a frame`}`);
}
if (process.argv.includes('--table')) process.exit(bad ? 1 : 0);
/** a sip or a bite cut short at its top by the next thing (a toast, a cheer, a laugh's clap): the longest way glass, basket and wrists go in one frame */
for (const id of none || process.argv.includes('--sip') ? [] : EVERY) for (const seat of [null, SEATS[0]]) { let most = 0, what = '';
  for (const first of ['drink', 'eat']) for (const then of ['drink', 'cheer', 'clap']) { const p = buildPerson({ ...(id === 'plain' ? plainDriver() : castPerson(id)), quality: 'high', lod: 1 }), clips = new ClipLayer(), hold = new Holding(), V = () => new THREE.Vector3(); let last = null; p.group.userData.floor = 0; p.play('idle'); if (seat) { p.group.userData.seatKind = seat[2]; p.group.position.set(0, seat[1] - 0.47, -0.55); p.play('sit'); }
    for (let i = 0; i < 330; i++) { if (i === 200) clips.play(p, first, { upper: true }); if (i === 268) clips.play(p, then, { upper: true }); p.update(1 / 60); clips.apply(p, 1 / 60); hold.step(p, 1 / 60, true, true, clips); if (i < 199) continue; const at = [handPoint(p, 'R', V(), 'cup').clone(), handPoint(p, 'L', V(), 'bowl').clone()]; if (last) at.forEach((v, k) => { const d = v.distanceTo(last[k]); if (d > most) { most = d; what = `${k ? 'basket' : 'glass'}, ${first} then ${then}, frame ${i - 268}`; } }); last = at; } p.dispose(); }
  const ok = most < 0.06; if (!ok) bad++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${id}, ${seat ? seat[0] : 'standing'}, a sip or a bite cut short: at most ${mm(most)} mm a frame (${what})`); }
if (process.argv.includes('--cut')) process.exit(bad ? 1 : 0);
if (process.argv.includes('--bite')) process.exit(bad ? 1 : 0);
if (process.argv.includes('--sip')) process.exit(bad ? 1 : 0);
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
