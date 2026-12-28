// Everyone's hands at the wheel (owner, 2026-12-23: "let's give everyone fixed hands excerpt chad will have a diamond watch etc"; it replaced
// that afternoon's "just Chad and Luna"). No browser: the arms as the car builds them.   node tests/wheel-hands.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto'; import { build } from 'esbuild';
globalThis.matchMedia = () => ({ matches: false }); globalThis.localStorage = { getItem: () => null, setItem() {} };
const code = await build({ stdin: { resolveDir: process.cwd(), loader: 'ts', contents: `
  export { armLookOf, buildBlockyArms, rimOf } from './src/onfoot/blocky/arms'; export { characterLook, lookFor, SKINS } from './src/game/drivers'; export { LOOKS } from './src/onfoot/blocky/spec'; export { CAST } from './src/onfoot/cast';
  export { ALL_HANDS, CAST_HANDS, HANDS, hasRealHands } from './src/onfoot/blocky/real-hands'; export { boneOf, heldHand, heldOf, movingHand, roundOf } from './src/onfoot/blocky/wheel-hands'; export { forge, RING_DRIVE } from './src/preview/hands-rings'; export { castBones, rimSeen } from './src/onfoot/blocky/cast-hands'; export { WHEEL_CAST } from './src/onfoot/blocky/wheel-cast-data';
  export { change, defaults } from './src/ultra/wardrobe/outfits'; export { WHEEL_AT, WHEEL_TILT } from './src/preview/spec'; export { Matrix4, Euler, Vector3 } from 'three';` },
  bundle: true, format: 'esm', write: false, platform: 'node', logLevel: 'error', define: { 'import.meta.env': '{}' }, loader: { '.webp': 'empty', '.png': 'empty', '.jpg': 'empty' } });
const M = await import('data:text/javascript;base64,' + Buffer.from(code.outputFiles[0].text).toString('base64'));
const WOMEN = ['leila-farahani', 'jas-cruz', 'kate-morgan', 'chadaline', 'luna'], RIMS = ['shared', 'scarlatta', 'thin', 'halo'], PLAYED = [...Object.keys(M.LOOKS), 'luna'];
const lookOf = (id, wear) => id.startsWith('driver') ? M.armLookOf(null, M.lookFor('closer', id.slice(7), 1)) : M.armLookOf(id, M.characterLook('closer', id, WOMEN.includes(id) ? 'f' : 'm', 1).look, wear ? M.change(M.defaults(), wear, 'classic') : undefined);
const arms = (look, rim = 'shared', quality = 'high') => M.buildBlockyArms({ look, quality, rim, roundTach: rim !== 'scarlatta' });
const mesh = (A, name) => A.group.children.find((m) => m.name === name);

test('everybody a player can be has their own real hands, and the driver before one is chosen', () => {
  for (const id of PLAYED) { assert.ok(M.hasRealHands(id), id); assert.equal(lookOf(id).real, id); }
  for (const c of M.CAST) assert.ok(M.hasRealHands(c.id), `${c.id} is in the cast and has none`);
  for (const a of ['closer', 'ace', 'wrench']) for (const p of ['m', 'f']) assert.equal(M.armLookOf(null, M.lookFor(a, p, 1)).real, `driver-${p}`);
});
test('each is their own: no two the same size and shape, none another one scaled', () => {
  // (the thumb's own thickness past its knuckle: the middle distance of the skin round it from its bone)
  const thick = (G, [ox, oy, oz, dx, dy, dz, , , , l]) => { const r = []; for (let v = 0; v < G.skin; v++) { const p = [G.pos[v * 3] - ox, G.pos[v * 3 + 1] - oy, G.pos[v * 3 + 2] - oz], t = p[0] * dx + p[1] * dy + p[2] * dz, q = Math.hypot(p[0] - dx * t, p[1] - dy * t, p[2] - dz * t); if (t > l * 0.4 && t < l * 0.9 && q < 16) r.push(q); } return r.sort((a, b) => a - b)[r.length >> 1]; };
  const size = (id) => { const b = M.heldOf(id, 'shared').bone, kn = M.heldOf(id, 'shared').kn, G = M.heldHand(id, 'shared'); let y0 = 99, y1 = -99; for (let v = 0; v < G.skin; v++) { y0 = Math.min(y0, G.pos[v * 3 + 1]); y1 = Math.max(y1, G.pos[v * 3 + 1]); } return [Math.hypot(...kn[0].map((x, i) => x - kn[3][i])), b[1][9], b[4][9], b[3][9], b[1][9] / Math.hypot(...kn[0].map((x, i) => x - kn[3][i])), thick(G, b[4])]; };
  const S = Object.fromEntries(M.ALL_HANDS.map((id) => [id, size(id)])); for (const [id, s] of Object.entries(S)) console.log(`  ${id}: across the knuckles ${s[0].toFixed(1)} mm, middle ${s[1].toFixed(1)}, little ${s[3].toFixed(1)}, thumb ${s[2].toFixed(1)} and ${(2 * s[5]).toFixed(1)} thick`);
  for (let i = 0; i < M.ALL_HANDS.length; i++) for (let j = 0; j < i; j++) { const a = S[M.ALL_HANDS[i]], b = S[M.ALL_HANDS[j]], r = [0, 1, 2, 3, 5].map((k) => a[k] / b[k]); assert.ok(Math.max(...r.map((x) => Math.abs(x - 1))) > 0.01, `${M.ALL_HANDS[i]} and ${M.ALL_HANDS[j]} are the same size: ${r}`); assert.ok(Math.max(...r) - Math.min(...r) > 0.004, `${M.ALL_HANDS[i]} is ${M.ALL_HANDS[j]} scaled: ${r}`); }
  assert.ok(S['mateo-reyes'][0] > S['marcus-bell'][0] && S['mateo-reyes'][4] < S['marcus-bell'][4], 'Jordy broad, Tyrone long'); assert.ok(S['danny-tran'][0] < S['driver-m'][0], 'Danny slim'); assert.ok(S['jas-cruz'][1] < S['leila-farahani'][1] && S['kate-morgan'][1] > S['leila-farahani'][1], 'Jessica small, Kate long');
});
test('on every rim, turned both ways: in contact, no deeper in the leather than the approved two, no bad number', () => {
  for (const id of M.ALL_HANDS) for (const rim of RIMS) {
    const A = arms(lookOf(id), rim), R = M.rimOf(rim), v = new M.Vector3(); let deep = 9, touch = [0, 0];
    for (const turn of [-0.6, 0, 0.6]) {
      A.setWheelAngle(turn, 0); A.group.updateMatrixWorld(true); touch = [0, 0];
      const inv = new M.Matrix4().makeRotationFromEuler(new M.Euler(M.WHEEL_TILT, 0, 0)).setPosition(M.WHEEL_AT).multiply(new M.Matrix4().makeRotationZ(turn)).invert();
      const o = mesh(A, 'skin'), g = o.geometry, n = Math.min(g.index.count, g.drawRange.count), seen = new Set(g.index.array.subarray(0, n)), hand = new Set([2, 5]);
      for (const i of seen) { if (!hand.has(g.attributes.skinIndex.getX(i))) continue; v.fromBufferAttribute(g.attributes.position, i); o.applyBoneTransform(i, v); v.applyMatrix4(o.matrixWorld).applyMatrix4(inv); assert.ok(Number.isFinite(v.x + v.y + v.z)); const x = Math.abs(v.x) * 1000, d = R.sdf(...R.fromW([x, v.y * 1000, v.z * 1000])); deep = Math.min(deep, d); if (d < 1.5) touch[v.x < 0 ? 0 : 1]++; }
      assert.ok(touch[0] > 300 && touch[1] > 300, `${id} ${rim} ${turn}: ${touch} points on the rim`);
    }
    assert.ok(deep > -1, `${id} ${rim}: ${deep.toFixed(2)} mm into the rim`);
    A.dispose();
  }
});
test('the skin is the face\'s, the palm paler, the nails warm; the driver\'s follow their own tone', () => {
  const rgb = (h) => [h >> 16, (h >> 8) & 255, h & 255];
  for (const id of PLAYED.filter((x) => x !== 'luna' && x !== 'chad')) {
    const look = lookOf(id), A = arms(look), sk = M.LOOKS[id].skin; assert.equal(mesh(A, 'skin').material.color.getHex(), sk, `${id}'s hands and arms`); assert.equal(M.HANDS[id].skin, sk); A.dispose();
    const s = rgb(sk), p = rgb(M.HANDS[id].palm), n = rgb(M.HANDS[id].nail), sum = (a) => a[0] + a[1] + a[2]; assert.ok(sum(p) > sum(s), `${id}'s palm is paler`); for (const t of [p, n]) assert.ok(t[0] - t[2] > 20 && t[0] > t[1], `${id}: no grey ${t}`);
  }
  for (const p of ['m', 'f']) for (let k = 0; k < M.SKINS.length; k++) { const l = M.armLookOf(null, M.lookFor('closer', p, k)), A = arms(l); assert.equal(mesh(A, 'skin').material.color.getHex(), l.skin); A.dispose(); }
});
test('Chad\'s diamond watch and Luna\'s rings are theirs alone; the others keep what they wore', () => {
  const wore = { 'danny-tran': 'watch', chadaline: 'watch bangle rings', 'kate-morgan': 'fitBand' };
  for (const id of PLAYED) {
    const look = lookOf(id), A = arms(look), g = mesh(A, 'sleeves')?.geometry; let stones = 0; if (g) for (let i = 0; i < g.attributes.aLod.count; i++) if (g.attributes.aLod.getY(i) > 1.5) stones++; A.dispose();
    assert.equal(stones > 0, id === 'chad' || id === 'luna', `${id}: ${stones} points of cut stone`);
    if (id !== 'chad' && id !== 'luna') { assert.equal(['watch', 'fitBand', 'bangle', 'rings'].filter((k) => look[k] != null).sort().join(' '), (wore[id] ?? '').split(' ').sort().join(' '), id); assert.ok(!look.watch?.diamonds); assert.equal(M.HANDS[id].rings.length > 0, id === 'chadaline', id); }   // (hers: the plain gold bands she always wore)
  }
});
test('gloves: one colour, no opening where a nail would be', () => {
  for (const [who, look] of [['the Ace', M.armLookOf(null, M.lookFor('ace', 'm', 1))], ['the Ace, a woman', M.armLookOf(null, M.lookFor('ace', 'f', 1))], ...PLAYED.map((id) => [id, lookOf(id, 'santa_ana_set')])]) {
    assert.ok(look.gloves != null, who); const A = arms(look), o = mesh(A, 'skin'), g = o.geometry, C = g.attributes.color, I = g.index.array.subarray(0, Math.min(g.index.count, g.drawRange.count)); assert.equal(o.material.color.getHex(), look.gloves);
    for (const i of new Set(I)) assert.ok(Math.abs(C.getX(i) - C.getY(i)) < 0.02 && Math.abs(C.getY(i) - C.getZ(i)) < 0.02 || g.attributes.skinIndex.getX(i) % 3 !== 2, `${who}: a bare point`);
    const nails = M.heldHand(look.real, 'shared'); // round each nail's place no edge of the skin is left open
    const e = new Map(); for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) { const a = I[t + k], b = I[t + ((k + 1) % 3)]; e.set(a * 65536 + b, 1); }
    let open = 0; const P = nails.pos; const base = Math.min(...I); for (const q of e.keys()) { const a = Math.floor(q / 65536), b = q % 65536; if (e.has(b * 65536 + a) || a - base >= nails.skin) continue; const v = a - base; let d = 1e9; for (let k = nails.skin; k < nails.n; k++) if (nails.pos[k * 3 + 1] > 0 || true) d = Math.min(d, (P[v * 3] - P[k * 3]) ** 2 + (P[v * 3 + 1] - P[k * 3 + 1]) ** 2 + (P[v * 3 + 2] - P[k * 3 + 2]) ** 2); const thumb = M.heldOf(look.real, 'shared').bone[4], far = Math.hypot(P[v * 3] - thumb[0], P[v * 3 + 1] - thumb[1], P[v * 3 + 2] - thumb[2]); if (d < 1 && far < 70 && P[v * 3 + 1] > thumb[1] - 5) open++; }
    assert.ok(open === 0, `${who}: ${open} open edges by a nail`); A.dispose();
  }
});
test('Luna\'s rings (owner, 2026-12-27: "more rings across her fingers like gold, diamond, etc."): on every finger, no two alike, none on a joint, none through another wherever her hand goes, light to draw', () => {
  const R = M.HANDS.luna.rings, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  assert.equal(new Set(R.map((r) => [r.kind, r.cut, r.metal, r.stone, r.wide].join())).size, R.length, 'two are the same');
  for (const hand of ['L', 'R']) for (const finger of [0, 1, 2, 3, 4]) assert.ok(R.some((r) => r.hand === hand && r.finger === finger), `${hand} ${finger}: no ring`);
  // (a face of one that an edge of the other goes through)
  const through = (p, q, [a, b, c]) => { const u = sub(b, a), v = sub(c, a), n = cross(u, v), d = sub(q, p), k = dot(n, d); if (Math.abs(k) < 1e-12) return false; const t = dot(n, sub(a, p)) / k; if (t < 0 || t > 1) return false; const w = sub([p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t], a), uu = dot(u, u), uv = dot(u, v), vv = dot(v, v), wu = dot(w, u), wv = dot(w, v), D = uu * vv - uv * uv, x = (vv * wu - uv * wv) / D, y = (uu * wv - uv * wu) / D; return x >= 0 && y >= 0 && x + y <= 1; };
  const box = (P) => [0, 1, 2].map((k) => { let a = 1e9, b = -1e9; for (const p of P) { a = Math.min(a, p[k]); b = Math.max(b, p[k]); } return [a, b]; }), apart = (p, q) => p.some(([a, b], k) => a > q[k][1] || q[k][0] > b), all = {};
  for (const key of [...RIMS, 'relaxed', 'open', 'loose']) for (const hand of ['L', 'R']) {
    const made = R.map((r, seed) => ({ r, seed })).filter(({ r }) => r.hand === hand).map(({ r, seed }) => { const b = M.boneOf('luna', key, r.finger, r.joint), P = [], T = [], put = (p) => P.push(p) - 1; assert.ok(b.l * r.at - r.wide / 2 > 4 && b.l * (1 - r.at) - r.wide / 2 > 4, `${hand} ${r.finger} ${r.kind}: on a joint`); M.forge(r, { o: b.o.map((x, k) => x + b.d[k] * b.l * r.at), d: b.d, n: b.n, round: M.roundOf('luna', r), mm: 1 }, M.RING_DRIVE, seed, { metal: put, stone: put, tri: (x, y, z) => { const t = [P[x], P[y], P[z]]; T.push([t, box(t)]); } }); assert.ok(P.every((p) => p.every(Number.isFinite))); return { n: `${hand} ${r.finger}${r.joint ? ' (second bone)' : ''} ${r.at} ${r.kind}`, T, b: box(P) }; });
    all[hand] = made.reduce((t, m) => t + m.T.length, 0);
    for (let i = 0; i < made.length; i++) for (let j = 0; j < i; j++) { if (apart(made[i].b, made[j].b)) continue; for (const [a, p] of made[i].T) for (const [b, q] of made[j].T) if (!apart(p, q)) for (let k = 0; k < 3; k++) assert.ok(!through(a[k], a[(k + 1) % 3], b) && !through(b[k], b[(k + 1) % 3], a), `${key}: ${made[i].n} goes through ${made[j].n}`); }
  }
  console.log(`  ${R.length} rings, ${all.L + all.R} triangles`); assert.ok(all.L + all.R < 9000);
});
test('Luna\'s and Chad\'s own hands and arms are the approved ones to the last number (66439c3eb, her branch\'s finished ones; hers with the rings of 2026-12-27)', () => {
  const sum = (id, wear) => { const h = createHash('sha1'); for (const rim of RIMS) for (const roundTach of [true, false]) { const A = M.buildBlockyArms({ look: lookOf(id, wear), quality: 'high', rim, roundTach }); const put = () => A.group.traverse((o) => { h.update(o.name + o.matrixWorld.elements.join()); if (!o.isMesh) return; for (const k of Object.keys(o.geometry.attributes).sort()) { const b = o.geometry.attributes[k].array; h.update(k); h.update(Buffer.from(b.buffer, b.byteOffset, b.byteLength)); } h.update(Buffer.from(o.geometry.index.array.buffer)); const m = o.material; h.update([m.color.getHex(), m.roughness, m.side, m.shadowSide, m.metalness, m.envMapIntensity, o.geometry.drawRange.count].join()); });
    A.setWheelAngle(0.4, 0); A.group.updateMatrixWorld(true); put(); for (const p of ['wave', 'watch', 'knee']) { A.setPose(p); for (let i = 0; i < 4; i++) A.setWheelAngle(0, 0.2); A.group.updateMatrixWorld(true); put(); } A.dispose(); } return h.digest('hex').slice(0, 16); };
  assert.deepEqual([sum('luna'), sum('luna', 'coastline_tee'), sum('chad'), sum('chad', 'coastline_tee')], ['75cdd8cd49d57f0e', 'f340ef8e3b24ca95', 'e531be5dfdc54475', 'f13c029124167e80']);
});
test('the hollow beside the thumb stays shallow on everybody: the skin in it lightly shaded, no pit', () => {
  for (const id of M.CAST_HANDS) for (const rim of RIMS) {
    const G = M.heldHand(id, rim), R = M.rimSeen(id, rim), b = M.castBones(id, rim, true), T = b.digits[4].joints, a = [0, 1, 2].map((i) => (T[0][i] + b.base[0][i]) / 2), c = [0, 1, 2].map((i) => (T[1][i] + b.mcp[0][i]) / 2), d = c.map((x, i) => x - a[i]), dd = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, L = [];
    for (let v = 0; v < G.skin; v++) { const p = [0, 1, 2].map((i) => G.pos[v * 3 + i] - a[i]), t = Math.min(1, Math.max(0, (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / dd)); if (Math.hypot(...p.map((x, i) => x - d[i] * t)) < Math.sqrt(dd) * 0.42 && G.nrm[v * 3 + 1] > 0.5 && R(G.pos[v * 3], G.pos[v * 3 + 1], G.pos[v * 3 + 2]) > 6 /* (close to the leather the skin is in its shade) */) L.push(G.look[v * 6]); }
    L.sort((x, y) => x - y); assert.ok(L.length > 5 && L[Math.floor(L.length * 0.1)] > 0.85, `${id} ${rim}: ${L.length} points, the darker ones at ${L[Math.floor(L.length * 0.1)]}`);
  }
});
test('a bare arm: where the hand ends its skin faces as the forearm it runs into, so no patch shows there', () => {
  // (the last 9 mm of the held hand against the nearest point of the forearm; before 2026-12-24 Tyrone's were 33 degrees apart)
  for (const [id, wear] of [['marcus-bell'], ['mateo-reyes'], ...['danny-tran', 'leila-farahani', 'jas-cruz', 'kate-morgan', 'driver-m', 'driver-f'].map((x) => [x, 'coastline_tee'])]) {
    const l = lookOf(id, id.startsWith('driver') ? undefined : wear), look = id.startsWith('driver') ? { ...l, sleeve: { ...l.sleeve, kind: 'short' }, gloves: undefined } : l, A = arms(look), g = mesh(A, 'skin').geometry, P = g.attributes.position.array, N = g.attributes.normal.array, G = M.heldHand(id, 'shared'), h = M.heldOf(id, 'shared'), from = 2 * (G.n + M.movingHand(id).n), up = (p, k) => p[k] * h.fd[0] + p[k + 1] * h.fd[1] + p[k + 2] * h.fd[2], end = h.arm[0].reduce((t, p) => t + up(p, 0), 0) / h.arm[0].length + 6, L = [];
    for (let v = 0; v < G.skin; v++) { if (up(G.pos, v * 3) < end - 9) continue; let d = 1e9, b = 0; for (let k = from; k < P.length / 3; k++) { const q = (P[k * 3] - P[v * 3]) ** 2 + (P[k * 3 + 1] - P[v * 3 + 1]) ** 2 + (P[k * 3 + 2] - P[v * 3 + 2]) ** 2; if (q < d) { d = q; b = k; } } L.push(Math.acos(Math.min(1, N[v * 3] * N[b * 3] + N[v * 3 + 1] * N[b * 3 + 1] + N[v * 3 + 2] * N[b * 3 + 2])) * 57.3); }
    L.sort((x, y) => x - y); const far = L[Math.floor(L.length * 0.95)]; console.log(`  ${id}: ${L.length} points, ${far.toFixed(1)} degrees apart at most (95 in 100)`); assert.ok(L.length > 10 && far < 12, `${id}: ${far} degrees`); A.dispose();
  }
});
test('what it costs: the table under 120 KB, two or three draw calls, triangles like Chad\'s, the first build a moment', () => {
  const kb = JSON.stringify(M.WHEEL_CAST).length / 1024, chad = arms(lookOf('chad')).stats; assert.ok(kb < 120, `${kb} KB`); console.log(`  the table of nine people's hands ${kb.toFixed(0)} KB; Chad's arms ${chad.tris} triangles`);
  for (const id of M.CAST_HANDS) { const t = performance.now(), A = arms(lookOf(id)), ms = performance.now() - t; console.log(`  ${id}: ${A.stats.tris} triangles, ${A.stats.calls} calls, built in ${ms.toFixed(0)} ms on this machine`); assert.ok(A.stats.calls <= 3 && A.stats.tris <= chad.tris * 1.1, `${id} ${JSON.stringify(A.stats)}`); A.dispose(); }
});
