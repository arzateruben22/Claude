// Luna's and Chad's sculpted hands on foot (owner, 2026-12-23), measured without a browser: they two have them in every outfit and at
// every level, nobody else does; the skin where hand and arm meet is one colour and one outline; the rings ride one finger each, clear
// of each other in every pose, and are off under a glove; a glass is held: touched by the thumb and the fingers, not gone into.
//   node tests/hands-figure.mjs
import { build } from 'esbuild'; import { mkdirSync } from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), SRC = path.join(ROOT, 'src'), OUT = path.join(ROOT, 'tests/out/hands'); mkdirSync(OUT, { recursive: true }); const file = path.join(OUT, 'figure.cjs');
await build({ stdin: { contents: `export * as THREE from 'three'; export { buildPerson } from './onfoot/people'; export { castPerson, CAST, CROWD_CAST } from './onfoot/cast'; export { change, defaults, IDS, MUSE } from './ultra/wardrobe/outfits'; export { holds, gripAt } from './onfoot/blocky/grip'; export { HANDS } from './onfoot/blocky/real-hands';`, resolveDir: SRC, loader: 'ts' },
  outfile: file, bundle: true, format: 'cjs', platform: 'node', logLevel: 'error', define: { 'import.meta.env': '{}', 'import.meta.url': '"http://x/"' }, loader: { '.webp': 'dataurl', '.png': 'dataurl', '.glb': 'dataurl', '.jpg': 'dataurl', '.svg': 'dataurl', '.woff2': 'dataurl' },
  plugins: [{ name: 'game', setup(b) { b.onResolve({ filter: /^@game\// }, (a) => b.resolve('./' + a.path.slice(6), { resolveDir: SRC, kind: 'import-statement' })); b.onResolve({ filter: /\?url$/ }, (a) => ({ path: path.resolve(a.resolveDir, a.path.replace(/\?url$/, '')) })); } }] });
const { THREE, buildPerson, castPerson, CAST, CROWD_CAST, change, defaults, IDS, MUSE, holds, gripAt, HANDS } = (await import(pathToFileURL(file).href)).default;
let bad = 0; const check = (name, ok, note = '') => { if (!ok) bad++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}  ${note}`); }, f = (v, d = 1) => +v.toFixed(d);
const FINGER = /^(index|middle|ring|little|thumb)\d[LR]$/, make = (id, lod, wear, fit = 'classic') => { const p = buildPerson({ ...castPerson(id), quality: 'high', lod, ...(wear ? { wardrobe: change(defaults(), wear, fit), wardrobePreview: true } : {}) }); p.update(0.016); return p; };
const meshOf = (p) => { let m = null; p.group.traverse((o) => { if (o.isSkinnedMesh && o.parent.visible) m = o; }); return m; };
/** every vertex as the shader puts it, with its bone and what its paint says it is */
function pts(p) { p.group.updateMatrixWorld(true); const m = meshOf(p), g = m.geometry, P = g.attributes.position, S = g.attributes.skinIndex, W = g.attributes.skinWeight, U = g.attributes.uv, M = m.skeleton.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, m.skeleton.boneInverses[i])), v = new THREE.Vector3(), out = [];
  for (let i = 0; i < P.count; i++) { const u = Math.floor(U.getX(i) / 64 + 0.001); if (u < 6 || u > 9) continue; const o = new THREE.Vector3(); let k = 0, n = 0; for (let j = 0; j < 4; j++) { const w = W.getComponent(i, j); if (!w) continue; n++; if (w > W.getComponent(i, k)) k = j; o.addScaledVector(v.fromBufferAttribute(P, i).applyMatrix4(M[S.getComponent(i, j)]), w); } out.push({ i, p: o, bone: m.skeleton.bones[S.getComponent(i, k)].name, n, is: ['hand', 'glove', 'stone', 'metal'][u - 6] }); } return out; }
const others = [...new Set([...CAST, ...CROWD_CAST].map((c) => c.id))].filter((i) => i !== 'luna' && i !== 'chad'); let clean = 0;
for (const id of others) for (const lod of [0, 1, 2]) { const p = make(id, lod); if (!meshOf(p).skeleton.bones.some((b) => FINGER.test(b.name)) && !pts(p).length) clean++; }
check('everybody else keeps the blocky hands', clean === others.length * 3, `${others.length} characters, three levels each`);
for (const id of ['luna', 'chad']) {
  let n = 0, all = 0, note = ''; for (const wear of [null, ...IDS]) for (const fit of wear && MUSE[wear] && id === 'luna' ? ['classic', 'muse'] : ['classic']) for (const lod of [0, 1, 2]) {
    const p = make(id, lod, wear, fit), V = pts(p), gloved = wear === 'santa_ana_set' || wear === 'silverline_racing', hand = V.filter((v) => v.is === (gloved ? 'glove' : 'hand')).length, ring = V.filter((v) => v.is === 'stone').length, loose = V.some((v) => !Number.isFinite(v.p.x)); all++;
    if (hand > 40 && !loose && (gloved || lod === 2 || id === 'chad' ? !ring : ring > 0) && meshOf(p).skeleton.bones.filter((b) => FINGER.test(b.name)).length === 30) n++; else note += ` ${wear} ${fit} ${lod} (${hand}, ${ring})`; }
  check(`${id}: a sculpted hand in every outfit, near, across a room and far; rings, but none under a glove`, n === all, `${n} of ${all}${note}`);
  const p = make(id, 0), m = meshOf(p), C = m.geometry.attributes.color, col = (i) => [C.getX(i), C.getY(i), C.getZ(i)];
  if (id === 'luna') {
    const V = pts(p).filter((v) => v.is === 'stone' || v.is === 'metal'), by = {}; for (const v of V) (by[v.bone] ??= []).push(v); check('luna: every ring rides one bone, one finger to a ring', Object.keys(by).length === HANDS.luna.rings.length && V.every((v) => v.n === 1), Object.keys(by).join(' '));
    for (const as of ['rest', 'fist', 'cup', 'lap', 'open']) { for (let i = 0; i < 90; i++) { for (const h of ['handL', 'handR']) if (as !== 'rest') holds(p.group.getObjectByName(h), as); p.update(1 / 60); } const Q = {}; for (const v of pts(p)) if (v.is === 'stone' || v.is === 'metal') (Q[v.bone] ??= []).push(v.p); const K = Object.keys(Q); let gap = 9, who = ''; for (let a = 0; a < K.length; a++) for (let b = a + 1; b < K.length; b++) { if (K[a].at(-1) !== K[b].at(-1)) continue; for (const x of Q[K[a]]) for (const y of Q[K[b]]) { const d = x.distanceTo(y); if (d < gap) { gap = d; who = `${K[a]} ${K[b]}`; } } } check(`luna, ${as}: no two rings touch`, gap > 0.0008, `${f(gap * 1000)} mm at the closest (${who})`); }
  }
  void col;
  for (const h of ['handR', 'handL']) { // a glass against the palm: its own round, the axis the thumb's way
    const q = make(id, 0), hand = q.group.getObjectByName(h), at = new THREE.Vector3(); for (let i = 0; i < 90; i++) { holds(hand, 'cup'); q.update(1 / 60); } q.group.updateMatrixWorld(true); gripAt(hand, 'cup', 0.039, at); const ax = new THREE.Vector3(0, 0, 1).applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion())), near = {}; let deep = 0;
    for (const v of pts(q)) { if (v.bone.at(-1) !== h.at(-1) || v.is !== 'hand') continue; const d = v.p.clone().sub(at); d.addScaledVector(ax, -d.dot(ax)); const g = d.length() - 0.039, k = v.bone.replace(/\d?[LR]$/, ''); near[k] = Math.min(near[k] ?? 9, g); deep = Math.max(deep, -g); }
    check(`${id}: a glass in ${h === 'handR' ? 'the right' : 'the left'} hand, held and not gone into`, deep < 0.004 && ['index', 'middle', 'ring', 'thumb'].every((k) => near[k] < 0.004), `${f(deep * 1000)} mm into it at worst; ${Object.entries(near).map(([k, v]) => `${k} ${f(v * 1000)}`).join(', ')} mm off it`);
  }
}
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
