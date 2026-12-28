// Luna's bare legs never come through her skirt (2026-12-28: two patches of thigh stood out of the ivory lace on a bar stool). Every
// skirt she can wear, every kind of seat at both venues, sitting down, sitting, getting up, walking, jogging, the clips and the
// dances, seated and standing, at every level of detail. A point of a leg counts as through the skirt when there is cloth between it
// and the middle of that leg and none over it.   node tests/luna-seated-skirt.mjs [--quick] (level 1 alone) [--level=0] [--fine] (every frame). And nobody can look into it: from eight sides, with eyes at 0.6, 1.1 and 1.6 m
import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), SRC = path.join(ROOT, 'src'), OUT = path.join(ROOT, 'tests/out/luna'), ONLY = process.argv.find((a) => a.startsWith('--level='))?.slice(8), quick = process.argv.includes('--quick'), fine = process.argv.includes('--fine'); mkdirSync(OUT, { recursive: true });
const file = path.join(OUT, `seated${ONLY ?? ''}.cjs`);
await build({
  stdin: { contents: `export * as THREE from 'three'; export { buildPerson } from './onfoot/people'; export { castPerson } from './onfoot/cast'; export { change, defaults } from './ultra/wardrobe/outfits'; export { B } from './onfoot/people/body';
    export { ClipLayer, CLIPS, SOCIAL_CLIPS, GAME_CLIPS } from './onfoot/engine/sim/clips'; export { FIT } from './onfoot/blocky/luna'; export { SKIRTS } from './onfoot/blocky/luna-outfit'; export { lunaWears } from './onfoot/blocky/luna-cloth';`, resolveDir: SRC, loader: 'ts' },
  outfile: file, bundle: true, format: 'cjs', platform: 'node', target: 'es2022', logLevel: 'error', define: { 'import.meta.env': '{}', 'import.meta.url': '"http://x/"' },
  loader: { '.webp': 'dataurl', '.png': 'dataurl', '.glb': 'dataurl', '.jpg': 'dataurl', '.svg': 'dataurl', '.woff2': 'dataurl' },
  plugins: [{ name: 'game', setup(b) { b.onResolve({ filter: /^@game\// }, (a) => b.resolve('./' + a.path.slice(6), { resolveDir: SRC, kind: 'import-statement' })); b.onResolve({ filter: /\?url$/ }, (a) => ({ path: path.resolve(a.resolveDir, a.path.slice(0, -4)) })); } }],
});
const { THREE, buildPerson, castPerson, change, defaults, B, ClipLayer, CLIPS, SOCIAL_CLIPS, GAME_CLIPS, FIT, SKIRTS, lunaWears } = (await import(pathToFileURL(file).href)).default;
const meshOf = (p) => { let m = null; p.group.traverse((o) => { if (o.isSkinnedMesh && o.parent.visible) m = o; }); return m; };
function skin(p) {
  p.group.updateMatrixWorld(true); const m = meshOf(p), g = m.geometry, P = g.attributes.position, S = g.attributes.skinIndex, W = g.attributes.skinWeight, M = m.skeleton.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, m.skeleton.boneInverses[i]).elements), o = new Float32Array(P.count * 3);
  for (let v = 0; v < P.count; v++) for (let k = 0; k < 4; k++) { const w = W.getComponent(v, k); if (!w) continue; const e = M[S.getComponent(v, k)], x = P.getX(v), y = P.getY(v), z = P.getZ(v); for (let d = 0; d < 3; d++) o[v * 3 + d] += w * (e[d] * x + e[4 + d] * y + e[8 + d] * z + e[12 + d]); }
  return o;
}
/** which of her triangles are leg (above the knee) and which are skirt */
const parts = new Map();
function partsOf(p) {
  const m = meshOf(p), g = m.geometry; let r = parts.get(g); if (r) return r;
  const P = g.attributes.position, S = g.attributes.skinIndex, W = g.attributes.skinWeight, I = g.index.array, n0 = m.skeleton.bones.findIndex((b) => b.name === 'skirt0'), kind = new Uint8Array(P.count);
  for (let v = 0; v < P.count; v++) { let thigh = 0, cloth = 0, hips = 0; for (let k = 0; k < 4; k++) { const b = S.getComponent(v, k), w = W.getComponent(v, k); if ([B.thighL, B.thighR, B.shinL, B.shinR].includes(b)) thigh += w; else if (b >= n0 && b < n0 + 16) cloth += w; else if (b === B.hips) hips += w; }
    kind[v] = thigh > 0.99 && P.getY(v) > FIT.kneeY ? (P.getX(v) > 0 ? 1 : 2) : cloth > 0 || (hips > 0.5 && P.getY(v) < FIT.belt) ? 3 : 0; }
  const leg = [], cloth = [], floor = [], in_ = (v) => P.getY(v) < FIT.belt - 0.3 && Math.hypot(P.getX(v), P.getZ(v) / 0.95) < 0.17, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); for (let t = 0; t < I.length; t += 3) { const k = [kind[I[t]], kind[I[t + 1]], kind[I[t + 2]]]; a.fromBufferAttribute(P, I[t]); b.fromBufferAttribute(P, I[t + 1]).sub(a); c.fromBufferAttribute(P, I[t + 2]).sub(a); /* (the floor of its lining, just in from the hem: flat, and facing down) */ if (a.y > FIT.hem - 0.01 && a.y < FIT.hem + 0.12 && b.cross(c).normalize().y < -0.55 && [0, 1, 2].some((e) => in_(I[t + e]))) floor.push(I[t], I[t + 1], I[t + 2]); else if (k.every((x) => x === 3)) cloth.push(I[t], I[t + 1], I[t + 2]); else if (k[0] && k[0] < 3 && k[1] === k[0] && k[2] === k[0]) leg.push([I[t], I[t + 1], I[t + 2], k[0]]); }
  parts.set(g, r = { leg, cloth, floor }); return r;
}
/** how much of her legs is through the cloth: points, and the furthest one out (m) */
function through(p) {
  const { leg, cloth } = partsOf(p), o = skin(p), at = {}; p.group.traverse((x) => { if (x.isBone) at[x.name] ??= new THREE.Vector3().setFromMatrixPosition(x.matrixWorld); });
  // (a grid of the cloth, so a ray meets only what is near it)
  const N = 0.04, cell = new Map(), key = (a, b, c) => (a + 512) * 1048576 + (b + 512) * 1024 + c + 512, f = (v) => Math.floor(v / N), c0 = at.hips ?? at.thighL;
  for (let t = 0; t < cloth.length; t += 3) { const lo = [9, 9, 9], hi = [-9, -9, -9]; for (let k = 0; k < 3; k++) for (let d = 0; d < 3; d++) { const v = o[cloth[t + k] * 3 + d] - c0.getComponent(d); lo[d] = Math.min(lo[d], v); hi[d] = Math.max(hi[d], v); } for (let a = f(lo[0]); a <= f(hi[0]); a++) for (let b = f(lo[1]); b <= f(hi[1]); b++) for (let c = f(lo[2]); c <= f(hi[2]); c++) { const k = key(a, b, c); (cell.get(k) ?? cell.set(k, []).get(k)).push(t); } }
  const hitAt = (q, d, from, to) => { // the nearest and the furthest crossing of q + d s with the cloth, s in from..to
    const seen = new Set(); let lo = 9, hi = -9; for (let s = from; ; s = Math.min(to, s + N / 3)) { const k = key(f(q.x + d.x * s - c0.x), f(q.y + d.y * s - c0.y), f(q.z + d.z * s - c0.z));
      for (const t of cell.get(k) ?? []) { if (seen.has(t)) continue; seen.add(t); const [a, b, c] = [cloth[t] * 3, cloth[t + 1] * 3, cloth[t + 2] * 3], e1x = o[b] - o[a], e1y = o[b + 1] - o[a + 1], e1z = o[b + 2] - o[a + 2], e2x = o[c] - o[a], e2y = o[c + 1] - o[a + 1], e2z = o[c + 2] - o[a + 2];
        const hx = d.y * e2z - d.z * e2y, hy = d.z * e2x - d.x * e2z, hz = d.x * e2y - d.y * e2x, D = e1x * hx + e1y * hy + e1z * hz; if (Math.abs(D) < 1e-12) continue; const sx = q.x - o[a], sy = q.y - o[a + 1], sz = q.z - o[a + 2], u = (sx * hx + sy * hy + sz * hz) / D; if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (d.x * qx + d.y * qy + d.z * qz) / D; if (v < 0 || u + v > 1) continue; const r = (e2x * qx + e2y * qy + e2z * qz) / D; if (r > from && r < to) { lo = Math.min(lo, r); hi = Math.max(hi, r); } }
      if (s >= to) break; } return [lo, hi]; };
  let n = 0, far = 0, where = 0; const q = new THREE.Vector3(), a = new THREE.Vector3(), d = new THREE.Vector3(), ax = new THREE.Vector3(), seen = new Set();
  const point = (x, y, z, k) => { const s = k === 1 ? 'L' : 'R', H = at['thigh' + s], K = at['shin' + s]; q.set(x, y, z); ax.copy(K).sub(H); const t = Math.max(0, Math.min(1, a.copy(q).sub(H).dot(ax) / ax.lengthSq())); if (t > 0.95) return; /* (the knee itself is where the hem ends) */ a.copy(H).addScaledVector(ax, t); d.copy(q).sub(a); const l = d.length(); if (l < 0.01) return; d.multiplyScalar(1 / l);
    const [lo] = hitAt(a, d, 0, l - 0.0003); if (lo > 8) return; const [over] = hitAt(q, d, 0.0003, 0.2); if (over < 8) return; n++; if (l - lo > far) { far = l - lo; where = t; } };
  for (const [i, j, k, w] of leg) { for (const v of [i, j, k]) if (!seen.has(v)) { seen.add(v); point(o[v * 3], o[v * 3 + 1], o[v * 3 + 2], w); } for (const [e, g, h] of [[1 / 3, 1 / 3, 1 / 3], [0.5, 0.5, 0], [0, 0.5, 0.5]]) point(...[0, 1, 2].map((d) => o[i * 3 + d] * e + o[j * 3 + d] * g + o[k * 3 + d] * h), w); }
  return { n, far, where };
}
/** the skirt's inside as eight people round her would see it, eyes at three heights: how much of it shows higher up than the hem's own
 *  edge (cm2), her body and the cloth in the way and no furniture. A place shows when a look from there meets the back of the cloth or her thigh over the hem before anything else */
const PX = 0.006, NX = 190, HY = 190, zb = new Float32Array(NX * HY), tb = new Int32Array(NX * HY), EYES = [0.6, 1.1, 1.6], EDGE = 0.075, inner = new Map(), zf = new Float32Array(NX * HY), ff = new Uint8Array(NX * HY);
/** a triangle's kind here: 1 cloth, 2 her leg higher up than the hem's edge, 3 the floor inside it, 5 a coat's tails or a cape over it (they have a lining of their own; where
 *  they have none, far away, their backs are not drawn and one sees what is behind them), 0 the rest */
function linings(p) {
  const m = meshOf(p), g = m.geometry; let r = inner.get(g); if (r) return r; const { cloth, leg, floor } = partsOf(p), P = g.attributes.position, I = g.index.array, set = new Map(), key = (a, b, c) => a * 1e10 + b * 1e5 + c;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < cloth.length; t += 3) { a.fromBufferAttribute(P, cloth[t]); b.fromBufferAttribute(P, cloth[t + 1]); c.fromBufferAttribute(P, cloth[t + 2]); if (cloth[t] >= (g.userData.tails?.[0] ?? 9e9) && cloth[t] < g.userData.tails[1]) { set.set(key(cloth[t], cloth[t + 1], cloth[t + 2]), 5); continue; } const y = (a.y + b.y + c.y) / 3, out = a.clone().add(b).add(c).setY(0).normalize(); /* (4: cloth that faces in, higher up than the hem's edge) */ set.set(key(cloth[t], cloth[t + 1], cloth[t + 2]), y > FIT.hem + EDGE && b.sub(a).cross(c.sub(a)).normalize().dot(out) < -0.25 ? 4 : 1); } for (let t = 0; t < floor.length; t += 3) set.set(key(floor[t], floor[t + 1], floor[t + 2]), 3); for (const [a, b, c] of leg) if (Math.min(P.getY(a), P.getY(b), P.getY(c)) > FIT.hem + EDGE) set.set(key(a, b, c), 2);
  r = new Uint8Array(I.length / 3); for (let t = 0; t < I.length; t += 3) r[t / 3] = set.get(key(I[t], I[t + 1], I[t + 2])) ?? 0; inner.set(g, r); return r;
}
/* (`legs`: a bare thigh over the hem's edge counts too. On a seat it does; on her feet, in a dance, only the skirt's inside) */
function showing(p, legs = true) {
  const is = linings(p), o = skin(p), m = meshOf(p), P = m.geometry.attributes.position, I = m.geometry.index.array, hips = new THREE.Vector3().setFromMatrixPosition(p.group.getObjectByName('hips').matrixWorld), n = o.length / 3, X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n); let most = 0, at = '';
  for (const eye of EYES) for (let k = 0; k < 8; k++) { const y = k * Math.PI / 4, E = new THREE.Vector3(hips.x + 2.4 * Math.sin(y), (p.group.userData.floor ?? 0) + eye, hips.z + 2.4 * Math.cos(y)), T = hips.clone().setY(hips.y - 0.15), f = T.clone().sub(E), D = f.length(); f.normalize(); const R = new THREE.Vector3().crossVectors(f, UPW).normalize(), U = new THREE.Vector3().crossVectors(R, f);
    for (let v = 0; v < n; v++) { const x = o[v * 3] - E.x, yy = o[v * 3 + 1] - E.y, z = o[v * 3 + 2] - E.z, d = x * f.x + yy * f.y + z * f.z, s = D / d / PX; Z[v] = d; X[v] = (x * R.x + yy * R.y + z * R.z) * s + NX / 2; Y[v] = (x * U.x + yy * U.y + z * U.z) * s + HY / 2; }
    zb.fill(9); zf.fill(9); ff.fill(0); tb.fill(-1); let count = 0;
    for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2], A = (X[b] - X[a]) * (Y[c] - Y[a]) - (X[c] - X[a]) * (Y[b] - Y[a]); if (Math.abs(A) <= 1e-9 || (A < 0 && is[t / 3] === 5)) continue; const x0 = Math.max(0, Math.ceil(Math.min(X[a], X[b], X[c]))), x1 = Math.min(NX - 1, Math.floor(Math.max(X[a], X[b], X[c]))), y0 = Math.max(0, Math.ceil(Math.min(Y[a], Y[b], Y[c]))), y1 = Math.min(HY - 1, Math.floor(Math.max(Y[a], Y[b], Y[c])));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const u = ((X[c] - X[b]) * (y - Y[b]) - (x - X[b]) * (Y[c] - Y[b])) / A, v = ((X[a] - X[c]) * (y - Y[c]) - (x - X[c]) * (Y[a] - Y[c])) / A, w = 1 - u - v; if (u < 0 || v < 0 || w < 0) continue; const z = u * Z[a] + v * Z[b] + w * Z[c], i = y * NX + x; if (A > 0 && z < zf[i]) { zf[i] = z; ff[i] = is[t / 3] === 1 || is[t / 3] === 3 ? 1 : is[t / 3] === 5 ? 2 : 0; } if (z >= zb[i]) continue; zb[i] = z; tb[i] = (legs && is[t / 3] === 2) || (is[t / 3] === 4 && A > 0) || (is[t / 3] === 1 && A < 0 && u * P.getY(a) + v * P.getY(b) + w * P.getY(c) > FIT.hem + EDGE) ? 1 : 0; } }
    for (let i = 0; i < tb.length; i++) { if (tb[i] === 1 && (ff[i] === 1 || (ff[i] === 2 && zf[i] - zb[i] < 0.03))) tb[i] = 0; /* (a pleat folded over: what is drawn there is more of the cloth, or the lining of the coat that lies on it) */ }
    /* (single points are the hairline seams between triangles: a hole is a centimetre across or more) */ for (let i = NX + 1; i < tb.length; i++) if (tb[i] === 1 && tb[i - 1] === 1 && tb[i - NX] === 1 && tb[i - NX - 1] === 1) count++; const area = count * PX * PX * 1e4; if (area > most) { most = area; at = `${k * 45} degrees round, eyes at ${eye} m`; } }
  return { most, at };
}
const UPW = new THREE.Vector3(0, 1, 0);
let bad = 0, lining = true; const mm = (v) => (v * 1000).toFixed(1), check = (name, w) => { if (w.n || w.seen) bad++; console.log(`  ${w.n || w.seen ? 'FAIL' : 'PASS'}  ${name}  ${w.n ? `${w.n} points of bare leg through the cloth, ${mm(w.far)} mm at worst, ${(w.where * 100).toFixed(0)} % of the way to the knee (${w.when})` : `no bare leg through it, in ${w.looks} looks`}${w.seen ? `  one can look into it: ${w.seen.toFixed(1)} cm2 (${w.from})` : ''}`); };
const worst = () => ({ n: 0, far: 0, where: 0, looks: 0, when: '', seen: 0, from: '' }), look = (w, p, when, legs) => { const r = through(p); w.looks++; if (r.n > w.n) { w.n = r.n; w.far = r.far; w.where = r.where; w.when = when; } const v = lining ? showing(p, legs) : null; if (v && v.most > w.seen) { w.seen = v.most; w.from = `${when}, ${v.at}`; } if (v && process.env.TRACE && v.most > 0) console.log(when, v.most.toFixed(1), v.at); };
const CLOTHES = [['the lace dress', null], ['the coastline tee', change(defaults(), 'coastline_tee', 'muse')], ['the ruby skirt', change(defaults(), 'aurora_shift_set', 'muse')], ["Santa Ana's skirt", change(defaults(), 'santa_ana_set', 'muse')], ["High Tide's skirt", change(defaults(), 'high_tide_set', 'muse')]];
// each seat as the venues set it: its height, its kind, a booth's open end
const SEATS = [['a bar stool', 0.78, 'stool'], ['a high top', 0.78, 'hightop'], ['a chair', 0.47, 'chair'], ['a booth', 0.47, 'booth', { x: 0.62, z: 0 }], ['the inside of a booth', 0.47, 'booth', { x: 1.15, z: 0, near: 1 }], ['a bench stepped over', 0.47, 'stepOver'], ['a bench', 0.5, 'bench'], ['a low seat', 0.38, 'bench']];
for (const [name, w] of CLOTHES) if (w && lunaWears(w)?.pieces?.bottom && SKIRTS[lunaWears(w).pieces.bottom] === undefined) { bad++; console.log(`  FAIL  ${name} is not one of her skirts`); }
const dt = 1 / 60;
for (const lod of ONLY ? [+ONLY] : quick ? [1] : [0, 1, 2]) for (const [name, wear] of CLOTHES) {
  const make = () => { const p = buildPerson({ ...castPerson('luna'), quality: 'high', lod, ...(wear ? { wardrobe: wear } : {}) }); p.group.userData.floor = 0; return p; }, every = fine ? 1 : lod ? 6 : 15, tag = `${name}, level ${lod}: `;
  for (const [seat, h, kind, booth] of SEATS) { const p = make(), w = worst(), clips = new ClipLayer(), go = (s, when, each) => { for (let k = 0; k < s * 60; k++) { p.update(dt); clips.apply(p, dt); if (k % each === 0) look(w, p, `${when}, ${(k / 60).toFixed(1)} s`); } };
    p.play('idle'); for (let k = 0; k < 60; k++) p.update(dt); p.group.userData.seatKind = kind; p.group.userData.booth = booth; p.group.position.set(0, h - 0.47, booth ? 0 : kind === 'stepOver' ? 0.6 : -0.55); /* (a bench is stepped over from behind) */ p.play('sit'); go(3, 'sitting down', every); go(1, 'seated', 30);
    if (lod < 2 || !quick) for (const c of [...CLIPS, ...SOCIAL_CLIPS]) { clips.play(p, c, { upper: true, seconds: 1.5 }); go(1.6, 'seated, ' + c, lod ? 24 : 48); }
    p.setExpression('laugh'); p.say('', 1); p.play('sit'); go(1, 'seated, laughing', 30);
    p.group.position.set(booth ? 0.8 : 0, 0, 0); p.play('idle'); go(2.6, 'getting up', every); check(tag + seat, w); p.dispose(); }
  { const p = make(), w = worst(), clips = new ClipLayer(); for (const [when, v, s] of [['standing', 0, 2], ['walking', 1.24, 3], ['jogging', 3, 3], ['stopping', 0, 1]]) { p.play(v ? 'walk' : 'idle'); for (let k = 0; k < s * 60; k++) { p.group.position.z += v * dt; p.update(dt); if (k % every === 0) look(w, p, when, false); } }
    for (const c of [...CLIPS, ...SOCIAL_CLIPS, ...GAME_CLIPS]) { clips.play(p, c, { seconds: 2.5 }); for (let k = 0; k < 165; k++) { p.update(dt); clips.apply(p, dt); if (k % (every * 2) === 0) look(w, p, c, false); } }
    check(tag + 'on her feet, walking, dancing', w); p.dispose(); }
}
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
