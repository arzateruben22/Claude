// Luna's figure, measured without a browser (owner-refs/briefs/luna-2026-12-22.md): her weight at every level of detail, the
// skirt on her body as she stands, walks, jogs, sits and gets up, her heels on the floor, the hand on her hip, and the lace
// arms at the wheel.   node tests/luna-figure.mjs [--json]
import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), SRC = path.join(ROOT, 'src'), OUT = path.join(ROOT, 'tests/out/luna'); mkdirSync(OUT, { recursive: true });
const file = path.join(OUT, 'figure.cjs');
await build({
  stdin: { contents: `export * as THREE from 'three'; export { buildPerson } from './onfoot/people'; export { castPerson } from './onfoot/cast'; export { change, defaults } from './ultra/wardrobe/outfits'; export { B } from './onfoot/people/body';
    export { buildBlockyArms, armLookOf } from './onfoot/blocky/arms'; export { FIT } from './onfoot/blocky/luna'; export { PAGE, TILE, KIND } from './onfoot/blocky/luna-paint';`, resolveDir: SRC, loader: 'ts' },
  outfile: file, bundle: true, format: 'cjs', platform: 'node', target: 'es2022', logLevel: 'error', define: { 'import.meta.env': '{}', 'import.meta.url': '"http://x/"' },
  loader: { '.webp': 'dataurl', '.png': 'dataurl', '.glb': 'dataurl', '.jpg': 'dataurl', '.svg': 'dataurl', '.woff2': 'dataurl' },
  plugins: [{ name: 'game', setup(b) { b.onResolve({ filter: /^@game\// }, (a) => b.resolve('./' + a.path.slice(6), { resolveDir: SRC, kind: 'import-statement' })); b.onResolve({ filter: /\?url$/ }, (a) => ({ path: path.resolve(a.resolveDir, a.path.replace(/\?url$/, '')) })); } }],
});
const G = (await import(pathToFileURL(file).href)).default, { THREE, buildPerson, castPerson, change, defaults, B, buildBlockyArms, armLookOf, FIT, PAGE, TILE, KIND } = G;
let bad = 0; const check = (name, ok, note) => { if (!ok) bad++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}  ${note}`); };
const f = (v, d = 1) => +v.toFixed(d);

/** her drawn mesh and each vertex skinned as the shader does it */
const meshOf = (p) => { let m = null; p.group.traverse((o) => { if (o.isSkinnedMesh && o.parent.visible) m = o; }); return m; };
function skin(p) {
  p.group.updateMatrixWorld(true); const m = meshOf(p), g = m.geometry, P = g.attributes.position, S = g.attributes.skinIndex, W = g.attributes.skinWeight, M = m.skeleton.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, m.skeleton.boneInverses[i]).elements), o = new Float32Array(P.count * 3);
  for (let v = 0; v < P.count; v++) for (let k = 0; k < 4; k++) { const w = W.getComponent(v, k); if (!w) continue; const e = M[S.getComponent(v, k)], x = P.getX(v), y = P.getY(v), z = P.getZ(v); for (let d = 0; d < 3; d++) o[v * 3 + d] += w * (e[d] * x + e[d + 4] * y + e[d + 8] * z + e[d + 12]); }
  return o;
}
const luna = (lod) => { const p = buildPerson({ ...castPerson('luna'), quality: 'high', lod }); p.update(0.016); return p; };
const LIMIT = [90000, 14000, 2500];
for (const lod of [0, 1, 2]) {
  const p = luna(lod), s = p.stats(), m = meshOf(p), a = m.geometry.attributes; let n = 0; for (const k in a) for (const v of a[k].array) if (!Number.isFinite(v)) n++;
  check(`level ${lod}: weight`, s.tris <= LIMIT[lod] && s.calls === 1 && !n, `${s.tris} of ${LIMIT[lod]} triangles, ${s.calls} draw call, ${n} bad numbers`);
}
{ const m = meshOf(luna(0)), t = m.material.map; check('textures: her face and one small lace tile, both computed', t.image.width === 1024 && t.image.height === 512 && TILE === 256 && PAGE.w * PAGE.h === 1024 * 512, `${t.image.width} x ${t.image.height} and ${TILE} x ${TILE}: ${f((PAGE.w * PAGE.h + TILE * TILE) * 4 * 4 / 3 / 1048576, 2)} MB with their smaller copies`); }

// (the game and the venues wrap a material's shader name, more than once: 2026-12-22 hers called itself without end, and the game drew nothing)
{ const say2 = []; for (const [n, m] of [['her', meshOf(luna(0)).material], ['her lace arms', buildBlockyArms({ look: armLookOf('luna', { scale: 0.9 }), quality: 'high', rim: 'shared' }).group.children.find((c) => c.name === 'sleeves').material]]) { let k = ''; try { for (let i = 0; i < 4; i++) { const was = m.customProgramCacheKey; m.customProgramCacheKey = () => was.call(m) + '|wrap' + i; } k = m.customProgramCacheKey(); } catch (e) { k = String(e); } say2.push([n, /luna/.test(k) && /wrap3/.test(k) && k.length < 200]); } check('materials: wrapped four times by the game, each still gives its shader a name', say2.every((x) => x[1]), say2.map((x) => x.join(' ')).join(', ')); }
// (and each shader names only what it declares, whole: 2026-12-22 the sleeves' read a number of her figure's, did not compile, and the game drew hands without arms)
{ const say3 = []; for (const [n, m] of [['her', meshOf(luna(0)).material], ['her lace arms', buildBlockyArms({ look: armLookOf('luna', { scale: 0.9 }), quality: 'high', rim: 'shared' }).group.children.find((c) => c.name === 'sleeves').material]]) {
    const L = THREE.ShaderLib.standard, sh = { vertexShader: L.vertexShader, fragmentShader: L.fragmentShader, uniforms: { ...L.uniforms }, defines: {} }; m.onBeforeCompile(sh, null);
    const names = new Set(sh.fragmentShader.match(/\bv[A-Z]\w*/g)), own = [...names].filter((v) => !/^v(Uv|MapUv|Color|Normal|ViewPosition|WorldPosition|Tangent|Bitangent|SpotLightCoord|\w+ShadowCoord)$/.test(v));
    say3.push([n, ...own.map((v) => [v, new RegExp(`varying \\w+ ${v};`).test(sh.fragmentShader) && new RegExp(`varying \\w+ ${v};`).test(sh.vertexShader)])]); }
  check('materials: every value her shaders read is one they declare', say3.every((x) => x.slice(1).every((v) => v[1]) && x.length > 1), say3.map((x) => x.join(' ')).join('; ')); }
// ---- the skirt. Its outer cloth and hem: lace over the lining, or the border below the belt
const LEG = [[0.12, 0.031], [0.2, 0.033], [0.34, 0.056], [0.46, 0.052], [0.5, 0.0515], [0.6, 0.0595], [0.72, 0.069], [0.872, 0.076]];
const rad = (y) => { let i = 0; while (i < LEG.length - 2 && y > LEG[i + 1][0]) i++; const k = Math.min(1, Math.max(0, (y - LEG[i][0]) / (LEG[i + 1][0] - LEG[i][0]))); return LEG[i][1] + (LEG[i + 1][1] - LEG[i][1]) * k; };
function skirtOf(p) {
  const m = meshOf(p), g = m.geometry, P = g.attributes.position, U = g.attributes.uv, cloth = [], is = new Uint8Array(P.count), hem = [];
  for (let v = 0; v < P.count; v++) { const k = Math.floor(U.getX(v) / 64 + 0.5) * 64, y = P.getY(v), r = Math.hypot(P.getX(v), P.getZ(v)); if ((k === KIND.lined && y < FIT.belt - 0.12) || (k === KIND.border && y < FIT.hem + 0.06 && r > 0.18)) { cloth.push(v); is[v] = 1; if (y < FIT.hem + 0.02) hem.push(v); } }
  const I = g.index.array, E = []; for (let t = 0; t < I.length; t += 3) if (is[I[t]] && is[I[t + 1]] && is[I[t + 2]]) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const u = I[t + a], w = I[t + b], l = Math.hypot(P.getX(u) - P.getX(w), P.getY(u) - P.getY(w), P.getZ(u) - P.getZ(w)); if (l > 0.006) E.push([u, w, l]); }
  return { cloth, hem, E };
}
/** how deep the cloth goes into her legs, how far an edge of it is drawn out, and where its hem is */
function measure(p, S) {
  const o = skin(p), b = {}; p.group.traverse((x) => { if (x.isBone) b[x.name] ??= new THREE.Vector3().setFromMatrixPosition(x.matrixWorld); });
  const caps = ['L', 'R'].flatMap((s) => [[b['thigh' + s], b['shin' + s], FIT.hipY, FIT.kneeY], [b['shin' + s], b['foot' + s], FIT.kneeY, FIT.ankleY]]), q = new THREE.Vector3(), d = new THREE.Vector3(), c = new THREE.Vector3(); let deep = 0, n = 0;
  for (const v of S.cloth) { q.set(o[v * 3], o[v * 3 + 1], o[v * 3 + 2]); let w = 0; for (const [a, e, ya, ye] of caps) { d.copy(e).sub(a); const t = Math.min(1, Math.max(0, c.copy(q).sub(a).dot(d) / d.lengthSq())); w = Math.max(w, rad(ya + (ye - ya) * t) - c.copy(a).addScaledVector(d, t).distanceTo(q)); } if (w > 0.004) n++; deep = Math.max(deep, w); }
  let long = 0; for (const [u, w, l] of S.E) long = Math.max(long, Math.hypot(o[u * 3] - o[w * 3], o[u * 3 + 1] - o[w * 3 + 1], o[u * 3 + 2] - o[w * 3 + 2]) / l);
  let hi = -9, lo = 9; for (const v of S.hem) { hi = Math.max(hi, o[v * 3 + 1]); lo = Math.min(lo, o[v * 3 + 1]); }
  return { o, b, deep, share: n / S.cloth.length, long, hi, lo };
}
const run = (p, s, move, each) => { for (let k = 0; k < Math.round(s * 60); k++) { move?.(k / 60); p.update(1 / 60); each?.(k); } };
const worst = (p, S) => { const w = { deep: 0, share: 0, long: 0, hi: -9, step: 0 }; let last = null; return { w, each: (every) => (k) => { if (k % every) return; const m = measure(p, S); for (const x of ['deep', 'share', 'long', 'hi']) w[x] = Math.max(w[x], m[x]); if (last) for (const v of S.hem) w.step = Math.max(w.step, Math.hypot(m.o[v * 3] - last[v * 3], m.o[v * 3 + 1] - last[v * 3 + 1], m.o[v * 3 + 2] - last[v * 3 + 2])); last = m.o; } }; };
const say = (w) => `${f(w.deep * 1000)} mm into her legs at worst, ${f(w.share * 100, 1)} % of it touching, stretched ${f(w.long, 2)} times`;
{
  const p = luna(1), S = skirtOf(p); run(p, 3); const m = measure(p, S);
  check('standing: the skirt hangs clear of her legs, above the knee', m.deep < 0.004 && m.long < 1.15 && m.lo > FIT.kneeY + 0.06 && m.hi < FIT.hem + 0.06, `${say(m)}; hem ${f(m.lo * 100)} to ${f(m.hi * 100)} cm, knee ${FIT.kneeY * 100} cm`);
  // the shoes: the lowest point of each on the floor
  const o = m.o, g = meshOf(p).geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, sole = (foot, q) => { let l = 9; for (let v = 0; v < si.count; v++) if ((si.getX(v) === foot || si.getX(v) === foot + 1) && si.getY(v) !== foot - 1) l = Math.min(l, q[v * 3 + 1]); return l; };
  check('standing: both heels and soles on the floor', [B.footL, B.footR].every((b) => Math.abs(sole(b, o)) < 0.004), `${f(sole(B.footL, o) * 1000)} and ${f(sole(B.footR, o) * 1000)} mm`);
  const hand = m.b.handR, waist = new THREE.Vector3(-0.1, FIT.belt, 0.02); check('standing about: her right hand on her hip', hand.distanceTo(waist) < 0.075, `wrist ${f(hand.distanceTo(waist) * 100)} cm from her waist's side`);
  for (const [name, v, limit] of [["walking", 1.24, 0.006], ["jogging", 3, 0.006]]) {
    const q = luna(1), T = skirtOf(q), W = worst(q, T); q.play('walk'); let low = 9; run(q, 1.2, () => { q.group.position.z += v / 60; });
    const e = W.each(3); run(q, 2.4, () => { q.group.position.z += v / 60; }, (k) => { e(k); if (k % 3 === 0) { const r = skin(q); low = Math.min(low, sole(B.footL, r), sole(B.footR, r)); } });
    check(`${name} at ${v} m/s: the skirt swings and her legs stay under it`, W.w.deep < limit && W.w.long < 1.6 && W.w.hi < FIT.hem + 0.16, `${say(W.w)}; hem never above ${f(W.w.hi * 100)} cm; shoes no lower than ${f(low * 1000)} mm`);
    check(`${name}: shoes not through the floor`, low > -0.006, `${f(low * 1000)} mm`);
    let hipEnd = 0; run(q, 0.01); q.group.updateMatrixWorld(true); hipEnd = new THREE.Vector3().setFromMatrixPosition(q.group.getObjectByName('handR').matrixWorld).sub(q.group.position).distanceTo(waist); check(`${name}: her hand is off her hip`, hipEnd > 0.12, `${f(hipEnd * 100)} cm away`);
  }
}
{
  const p = luna(1), S = skirtOf(p); p.group.userData.floor = 0; run(p, 1.5); const D = worst(p, S); p.play('sit'); p.group.position.z -= 0.5; run(p, 2.6, null, D.each(4));
  check('sitting down: no corner of the skirt is thrown', D.w.deep < 0.012 && D.w.long < 2 && D.w.hi < 1, say(D.w) + `; hem never above ${f(D.w.hi * 100)} cm`);
  run(p, 1.5); const m = measure(p, S), hip = m.b.thighL.clone().add(m.b.thighR).multiplyScalar(0.5), knee = m.b.shinL.clone().add(m.b.shinR).multiplyScalar(0.5), L = hip.distanceTo(knee), dir = knee.clone().sub(hip).normalize(); let far = 0, top = -9; const q = new THREE.Vector3();
  for (const v of S.hem) { q.set(m.o[v * 3], m.o[v * 3 + 1], m.o[v * 3 + 2]).sub(hip); far = Math.max(far, q.dot(dir) / L); top = Math.max(top, q.y); }
  check('seated: the skirt lies on her lap, over most of her thighs, flat', m.deep < 0.012 && m.long < 2 && far > 0.85 && top < 0.13, `${say(m)}; reaches ${f(far * 100, 0)} % of the way to her knees, never more than ${f(top * 100)} cm over her hips' joints`);
  const s0 = skin(p); run(p, 2); const s1 = skin(p); let mv = 0; for (const v of S.hem) mv = Math.max(mv, Math.hypot(s1[v * 3] - s0[v * 3], s1[v * 3 + 1] - s0[v * 3 + 1], s1[v * 3 + 2] - s0[v * 3 + 2])); check('seated: it lies still', mv < 0.02, `${f(mv * 1000)} mm in two seconds`);
  const U = worst(p, S); p.play('idle'); p.group.position.z += 0.55; run(p, 3, null, U.each(4)); const e = measure(p, S);
  check('getting up: it falls back round her legs', U.w.deep < 0.012 && U.w.long < 2 && U.w.hi < 1 && e.deep < 0.004 && e.hi < FIT.hem + 0.07, say(U.w) + `; standing again ${f(e.deep * 1000)} mm`);
}
// ---- seated: her hands lie on top of the cloth, not through it (2026-12-22: the fingers came out under the lace). Every point of both
// hands, (their fingers have bones of their own since 2026-12-23), against every piece of cloth that hangs from her belt: none has cloth over it; and they do rest, not hover
for (const [name, look] of [['the lace dress', null], ['the ruby skirt', change(defaults(), 'nightfall_tailoring', 'muse')], ["Santa Ana's coat and skirt", change(defaults(), 'santa_ana_set', 'muse')], ["High Tide's skirt and cape", change(defaults(), 'high_tide_set', 'muse')], ['Prism trousers', change(defaults(), 'prism_street_set', 'classic')], ["Black Crown's tails", change(defaults(), 'aurora_shift_set', 'classic')]]) {
  const p = buildPerson({ ...castPerson('luna'), quality: 'high', lod: 0, ...(look ? { wardrobe: look, wardrobePreview: true } : {}) }); p.group.userData.floor = 0; run(p, 0.5); p.play('sit'); run(p, 4); const o = skin(p), m = meshOf(p), g = m.geometry, S = g.attributes.skinIndex, W = g.attributes.skinWeight, I = g.index.array, n0 = m.skeleton.bones.findIndex((b) => b.name === 'skirt0'), most = (v) => { let k = 0; for (let i = 1; i < 4; i++) if (W.getComponent(v, i) > W.getComponent(v, k)) k = i; return S.getComponent(v, k); };
  const side = (b) => { const n = m.skeleton.bones[b].name; return b === B.handL || b === B.handR || /^(index|middle|ring|little|thumb)\d[LR]$/.test(n) ? n.at(-1) : ''; }, own = Uint8Array.from({ length: g.attributes.position.count }, (_, v) => { const b = most(v); return side(b) ? 1 : (b >= n0 && b < n0 + 16) || (look && [B.hips, B.thighL, B.thighR].includes(b)) ? 2 : 0; }), hands = []; for (let v = 0; v < own.length; v++) if (own[v] === 1) hands.push(v);
  const over = new Float32Array(own.length).fill(-9), near = new Float32Array(own.length).fill(9);
  for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t], I[t + 1], I[t + 2]]; if (own[a] !== 2 || own[b] !== 2 || own[c] !== 2) continue; const ax = o[a * 3], az = o[a * 3 + 2], bx = o[b * 3] - ax, bz = o[b * 3 + 2] - az, cx = o[c * 3] - ax, cz = o[c * 3 + 2] - az, D = bx * cz - cx * bz; if (Math.abs(D) < 1e-10) continue;
    for (const v of hands) { const x = o[v * 3] - ax, z = o[v * 3 + 2] - az, s = (x * cz - cx * z) / D, r = (bx * z - x * bz) / D; if (s < 0 || r < 0 || s + r > 1) continue; const h = o[a * 3 + 1] * (1 - s - r) + o[b * 3 + 1] * s + o[c * 3 + 1] * r - o[v * 3 + 1]; over[v] = Math.max(over[v], h); near[v] = Math.min(near[v], Math.abs(h)); } }
  let under = 0, deep = 0, gap = [9, 9]; for (const v of hands) { if (over[v] > 0) { under++; deep = Math.max(deep, over[v]); } if (over[v] > -9) gap[side(most(v)) === 'L' ? 0 : 1] = Math.min(gap[side(most(v)) === 'L' ? 0 : 1], near[v]); }
  check(`seated in ${name}: no part of a hand is under the cloth, and both rest on it`, !under && Math.max(...gap) < 0.012, `${under} of ${hands.length} points under it (${f(deep * 1000)} mm at worst); the lowest ${gap.map((v) => f(v * 1000)).join(' and ')} mm over it`);
}
{ const p = luna(1), c = buildPerson({ ...castPerson('chad'), quality: 'high', lod: 1 }), T = (q) => { q.play('walk'); run(q, 2, () => { q.group.position.z += 1.24 / 60; }); const t = performance.now(); run(q, 10, () => { q.group.position.z += 1.24 / 60; }); return (performance.now() - t) / 600; }; T(c); const b = T(c), a = T(p); console.log(`  note  a frame of her walking, all of it on the processor: ${f(a, 3)} ms (Chad ${f(b, 3)} ms), on this machine`); }
// ---- the arms at the wheel
const armsOf = (who, rim) => buildBlockyArms({ look: armLookOf(who, { scale: who === 'luna' ? 0.9 : 1, skin: 0xffffff, sleeve: 0xffffff, outfit: 'suit', watch: null }), quality: 'high', rim }), pts = (g, n) => { const m = g.children.find((c) => c.name === n), P = m.geometry.attributes.position; return { m, P, U: m.geometry.attributes.uv }; };
for (const rim of ['shared', 'scarlatta']) {
  const a = armsOf('luna', rim), c = armsOf('chad', rim), { m, U } = pts(a.group, 'sleeves'); let lace = 0, cloth = 0; const B = m.geometry.attributes.skinIndex; // (2026-12-23: her rings are in this mesh too, on the hands' bones, 2 and 5: the lace is measured over the sleeves alone)
  for (let v = 0; v < U.count; v++) { if (B.getX(v) % 3 === 2) continue; cloth++; if (U.getX(v) > 60 && U.getX(v) < 230) lace++; }
  check(`driving arms (${rim} rim): lace sleeves, no heavier than Chad's in draw calls`, a.stats.calls === 2 && a.stats.calls <= c.stats.calls && lace / cloth > 0.8 && m.material.map.image.width === TILE, `${a.stats.tris} triangles (Chad ${c.stats.tris}), ${a.stats.calls} draw calls, ${f(lace / cloth * 100, 0)} % of the sleeves lace, the same ${TILE} px tile`);
  let bend = 0; for (const w of [0, 0.3, 0.62, -0.62]) { a.setWheelAngle(w, 1); a.group.updateMatrixWorld(true); const e = a.group.children.filter((x) => x.isBone).map((x) => x.position); for (const v of e) if (!Number.isFinite(v.x + v.y + v.z)) bend++; } check(`driving arms (${rim} rim): every angle of the wheel`, !bend, 'no bad numbers from lock to lock');
}
// the game's first script has her arms and never her figure: that comes with a venue or the character menu (2026-12-22: it was 700 KB)
{
  const car = fileURLToPath(new URL('../src/game/vehicle/PlayerCar.ts', import.meta.url)), r = await build({ entryPoints: [car], bundle: true, splitting: true, write: false, metafile: true, format: 'esm', outdir: 'x', logLevel: 'silent', loader: { '.webp': 'empty', '.glb': 'empty', '.png': 'empty', '.css': 'empty' }, define: { 'import.meta.env': '{}' } });
  // (what comes with that first piece: a piece fetched on demand, such as the driver seen through the OC Halo's canopy, isn't in it)
  const out = r.metafile.outputs, first = new Set(), take = (f) => { if (first.has(f)) return; first.add(f); for (const i of out[f].imports) if (i.kind === 'import-statement' && out[i.path]) take(i.path); }; take(Object.keys(out).find((f) => out[f].entryPoint?.endsWith('PlayerCar.ts')));
  const all = [...new Set([...first].flatMap((f) => Object.keys(out[f].inputs)))], her = all.filter((f) => /blocky\/(luna(-head|-body|-outfit|-motion)?|faces|figure|person)\.ts$|wardrobe\/signature\.ts$/.test(f)); check('the player\'s car brings her arms, not her figure', all.some((f) => f.endsWith('luna-cloth.ts')) && !her.length, her.join(', ') || `${all.length} files, none of them hers but her cloth and paint`);
}
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
