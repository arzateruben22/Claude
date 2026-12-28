// Everyone's hands at the wheel (owner, 2026-12-23: "let's give everyone fixed hands excerpt chad will have a diamond watch etc"; it replaced
// that afternoon's "just Chad and Luna"). No browser: the arms as the car builds them.   node tests/wheel-hands.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto'; import { build } from 'esbuild';
globalThis.matchMedia = () => ({ matches: false }); globalThis.localStorage = { getItem: () => null, setItem() {} };
const code = await build({ stdin: { resolveDir: process.cwd(), loader: 'ts', contents: `
  export { armLookOf, buildBlockyArms, rimOf } from './src/onfoot/blocky/arms'; export { characterLook, lookFor, SKINS } from './src/game/drivers'; export { LOOKS } from './src/onfoot/blocky/spec'; export { CAST } from './src/onfoot/cast';
  export { ALL_HANDS, CAST_HANDS, HANDS, hasRealHands } from './src/onfoot/blocky/real-hands'; export { boneOf, heldHand, heldOf, movingHand, roundOf } from './src/onfoot/blocky/wheel-hands'; export { forge, RING_DRIVE } from './src/preview/hands-rings'; export { castBones, castHeldHand, fitRing, pressRing, rimSeen } from './src/onfoot/blocky/cast-hands'; export { WHEEL_CAST } from './src/onfoot/blocky/wheel-cast-data';
  export { change, defaults } from './src/ultra/wardrobe/outfits'; export { EYE, HALO_GRIP, WHEEL_AT, WHEEL_MAX, WHEEL_TILT } from './src/preview/spec'; export { Color, Matrix4, Euler, Vector3 } from 'three';` },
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
test('with the wheel at its stops a wrist bends and no face of its skin turns over, on everybody whose hands are cut', () => {
  // (a face turned over is a dark slit. Until 2026-12-28 Danny had four on the thin rim, 77 mm2, long and narrow across the back of the wrist, Leila, Jessica, Kate and the drivers one or two: cast-hands.ts, supple. Chad's and Luna's
  // finished hands have one to five of them still, under his cuff and her lace: those are the approved ones to the last number)
  const v = new M.Vector3(), a = new M.Vector3(), b = new M.Vector3(), c = new M.Vector3(); let looked = 0;
  for (const id of M.CAST_HANDS) for (const rim of RIMS) {
    const A = arms(lookOf(id, id.startsWith('driver') ? undefined : 'coastline_tee'), rim), o = mesh(A, 'skin'), G = o.geometry, P = G.attributes.position, I = G.index.array, n = Math.min(I.length, G.drawRange.count);
    const pose = (turn) => { A.setWheelAngle(turn, 0); A.group.updateMatrixWorld(true); const Q = new Float32Array(P.count * 3), N = new Float32Array(P.count * 3), F = new Float32Array(n); for (let i = 0; i < P.count; i++) o.applyBoneTransform(i, v.fromBufferAttribute(P, i)).toArray(Q, i * 3);
      // (each face's own way, and each point's from the faces round it)
      for (let t = 0; t < n; t += 3) { a.fromArray(Q, I[t] * 3); b.fromArray(Q, I[t + 1] * 3).sub(a); c.fromArray(Q, I[t + 2] * 3).sub(a); b.cross(c).toArray(F, t); for (let k = 0; k < 3; k++) for (let i = 0; i < 3; i++) N[I[t + k] * 3 + i] += F[t + i]; } return [F, N]; };
    /** how far a face goes the way of the skin round it: 3 all the way, below 0 turned over */
    const along = ([F, N], t) => { a.fromArray(F, t); const l = a.length(); if (l < 1e-9) return 3; let s = 0; for (let k = 0; k < 3; k++) s += a.dot(v.fromArray(N, I[t + k] * 3).normalize()) / l; return s; };
    const flat = pose(0); for (const turn of [M.WHEEL_MAX, -M.WHEEL_MAX]) { const bent = pose(turn); for (let t = 0; t < n; t += 3) { looked++; assert.ok(!(along(bent, t) < -0.3 && along(flat, t) > 0.6), `${id} ${rim}, wheel at ${turn.toFixed(2)}: face ${t / 3} turns over`); } } A.dispose();
  }
  assert.ok(looked > 1e6, `${looked} faces`);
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
test('gloves worn alone: the glove its own colour, the bare arm above it the skin\'s', () => {
  const rgb = (h) => { const c = new M.Color(h); return [c.r, c.g, c.b]; };
  for (const [id, tee] of [['mateo-reyes'], ['danny-tran'], ['marcus-bell'], ['kate-morgan'], ['chadaline'], ['luna', 1], ['chad', 1]]) for (const set of ['silverline_racing', 'santa_ana_set']) {
    const wear = M.change(tee ? M.change(M.defaults(), 'coastline_tee', 'classic') : M.defaults(), set, 'classic', 'gloves'), look = M.armLookOf(id, M.characterLook('closer', id, WOMEN.includes(id) ? 'f' : 'm', 1).look, wear), A = arms(look), o = mesh(A, 'skin'), g = o.geometry, C = g.attributes.color, B = g.attributes.skinIndex, W = g.attributes.skinWeight;
    assert.ok(look.gloves != null && look.sleeve.kind !== 'long', id); const m = rgb(o.material.color.getHex()), G = rgb(look.gloves), K = rgb(look.skin), n = [0, 0], bad = [0, 0], hue = (a, b) => { const l = Math.max(...a), k = Math.max(...b); return a.every((x, i) => Math.abs(x / l - b[i] / k) < 0.03); };
    for (const i of new Set(g.index.array.subarray(0, Math.min(g.index.count, g.drawRange.count)))) { const c = [C.getX(i), C.getY(i), C.getZ(i)].map((x, k) => x * m[k]), hand = B.getX(i) % 3 === 2 && W.getX(i) > 0.9, arm = B.getX(i) % 3 !== 2 && W.getX(i) > 0.999; if (!hand && !arm) continue; const k = hand ? 0 : 1; if (arm && hue(c, G) && !hue(c, K)) continue; n[k]++; if (!hue(c, hand ? G : K)) bad[k]++; }
    assert.ok(n[0] > 1000 && n[1] > 60 && !bad[0] && !bad[1], `${id} ${set}: ${n} points, ${bad} the wrong colour`); A.dispose();
  }
});
test('a hand that opens or closes on its way keeps its fingers: no stalk, no bead at the tip', () => {
  // (every edge of the hand's skin beyond the knuckles, on the way against the shorter of its two ends: with each point on its own curve the fingers
  // drew out thin half way there, 2026-12-27, seen in Retro as black fingertips)
  for (const id of M.ALL_HANDS) for (const rim of ['shared', 'scarlatta']) for (const [pose, side] of [['wave', 1], ['knee', 0]]) {
    const A = arms(lookOf(id), rim), o = mesh(A, 'skin'), g = o.geometry, W = g.attributes.skinIndex, all = [];
    A.setPose(pose); let ms = 0;
    for (let i = 0; i <= 12; i++) { const t0 = performance.now(); A.setWheelAngle(0, i ? 0.025 : 0.0005); ms = i ? ms + performance.now() - t0 : 0; all.push(Float32Array.from(g.attributes.position.array)); }
    const I = g.index.array.subarray(0, Math.min(g.index.count, g.drawRange.count)), L = (P, a, b) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]), E = [];
    for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) { const a = I[t + k], b = I[t + (k + 1) % 3]; if (a < b && W.getX(a) === side * 3 + 2 && W.getX(b) === side * 3 + 2) { const l = Math.min(L(all[0], a, b), L(all[12], a, b)); if (l > 0.0012) E.push([a, b, l]); } }
    let worst = 9; for (let i = 1; i < 12; i++) { const r = E.map(([a, b, l]) => L(all[i], a, b) / l).sort((x, y) => x - y); worst = Math.min(worst, r[Math.floor(r.length * 0.02)]); }
    if (rim === 'shared') console.log(`  ${id} ${pose}: the shortest fiftieth of ${E.length} edges at ${(worst * 100).toFixed(0)} % on the way, ${(ms / 12).toFixed(2)} ms a frame`);
    assert.ok(worst > 0.7, `${id} ${rim} ${pose}: the skin draws in to ${(worst * 100).toFixed(0)} % on the way`); A.dispose();
  }
});
// ---- Luna's rings
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], RINGS = M.HANDS.luna.rings, FINGER = ['first finger', 'middle finger', 'ring finger', 'little finger', 'thumb'], nameOf = (r) => `${r.hand} ${FINGER[r.finger]}${['', '\'s second bone', '\'s last bone'][r.joint ?? 0]} ${r.at} ${r.kind}`;
/** one of her rings as the arms lay it in that place (mm, the hand's own frame): its triangles, and which are gold */
const worn = (r, key) => { const b = M.boneOf('luna', key, r.finger, r.joint), P = [], gold = [], T = [], put = (g) => (p) => { gold.push(g); return P.push(...p) / 3 - 1; }, rim = RIMS.includes(key); M.forge(r, { o: b.o.map((x, k) => x + b.d[k] * b.l * r.at), d: b.d, n: b.n, round: M.roundOf('luna', r), mm: 1 }, M.RING_DRIVE, RINGS.indexOf(r), { metal: put(true), stone: put(false), tri: (...t) => { T.push(t); } }); M.fitRing('luna', key, r, P, 0, P.length, !rim); if (rim) M.pressRing('luna', key, r, P, 0, P.length); assert.ok(P.every(Number.isFinite), nameOf(r)); const at = (v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]; return { r, b, n: nameOf(r), T: T.map((t) => t.map(at)), gold: T.map((t) => gold[t[0]]) }; };
test('Luna\'s rings (owner, 2026-12-27: "more rings across her fingers like gold, diamond, etc."): on every finger, no two alike, none on a joint or a nail, none through another wherever her hand goes, light to draw', () => {
  assert.equal(new Set(RINGS.map((r) => [r.kind, r.cut, r.metal, r.stone, r.wide].join())).size, RINGS.length, 'two are the same');
  for (const hand of ['L', 'R']) for (const finger of [0, 1, 2, 3, 4]) assert.ok(RINGS.some((r) => r.hand === hand && r.finger === finger), `${hand} ${finger}: no ring`);
  // (a face of one that an edge of the other goes through)
  const through = (p, q, [a, b, c]) => { const u = sub(b, a), v = sub(c, a), n = cross(u, v), d = sub(q, p), k = dot(n, d); if (Math.abs(k) < 1e-12) return false; const t = dot(n, sub(a, p)) / k; if (t < 0 || t > 1) return false; const w = sub([p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t], a), uu = dot(u, u), uv = dot(u, v), vv = dot(v, v), wu = dot(w, u), wv = dot(w, v), D = uu * vv - uv * uv, x = (vv * wu - uv * wv) / D, y = (uu * wv - uv * wu) / D; return x >= 0 && y >= 0 && x + y <= 1; };
  const box = (P) => [0, 1, 2].map((k) => { let a = 1e9, b = -1e9; for (const p of P) { a = Math.min(a, p[k]); b = Math.max(b, p[k]); } return [a, b]; }), apart = (p, q) => p.some(([a, b], k) => a > q[k][1] || q[k][0] > b), all = {};
  for (const key of [...RIMS, 'relaxed', 'open', 'loose', 'flat']) for (const hand of ['L', 'R']) {
    const G = M.heldHand('luna', 'shared'), made = RINGS.filter((r) => r.hand === hand).map((r) => {
      const m = worn(r, key), at = m.b.l * r.at, end = m.b.l - at; if (r.joint !== 2) assert.ok(at - r.wide / 2 > 4 && end - r.wide / 2 > 4, `${m.n}: on a joint`);
      // (past the last joint: off its crease, and below the nail's own plate, whose four outer rows are its setting in the skin)
      else { const b = M.boneOf('luna', 'shared', r.finger, 2); let nail = 99; for (let v = G.skin + r.finger * 113 + 56; v < G.skin + (r.finger + 1) * 113; v++) nail = Math.min(nail, dot(sub([G.pos[v * 3], G.pos[v * 3 + 1], G.pos[v * 3 + 2]], b.o), b.d)); assert.ok(at - r.wide / 2 > 1.2 && at + r.wide / 2 < nail - 0.5, `${m.n}: ${(at - r.wide / 2).toFixed(1)} mm past the joint, ${(nail - at - r.wide / 2).toFixed(1)} below the nail`); }
      return { n: m.n, T: m.T.map((t) => [t, box(t)]), b: box(m.T.flat()) };
    });
    all[hand] = made.reduce((t, m) => t + m.T.length, 0);
    for (let i = 0; i < made.length; i++) for (let j = 0; j < i; j++) { if (apart(made[i].b, made[j].b)) continue; for (const [a, p] of made[i].T) for (const [b, q] of made[j].T) if (!apart(p, q)) for (let k = 0; k < 3; k++) assert.ok(!through(a[k], a[(k + 1) % 3], b) && !through(b[k], b[(k + 1) % 3], a), `${key}: ${made[i].n} goes through ${made[j].n}`); }
  }
  console.log(`  ${RINGS.length} rings, ${all.L + all.R} triangles`); assert.ok(all.L + all.R < 9000);
});
// (2026-12-28: made for a finger at rest, they stood up to 5 mm off it where the wheel or the next finger presses it flat)
test('they fit: over the back of every finger each lies on her skin, on every rim and wherever her hand goes', () => {
  /** how far from that bone those faces are, right across it `at` mm along it, every ten degrees (0 the finger's back); more than `most` further out than the finger at rest it is something else */
  const across = (T, b, at, rest, most) => { const s = cross(b.d, b.n), R = Array(36).fill(0); for (const t of T) { const q = t.map((p) => { const w = sub(p, b.o); return [dot(w, b.n), dot(w, s), dot(w, b.d) - at]; }), e = []; for (let k = 0; k < 3; k++) { const a = q[k], c = q[(k + 1) % 3]; if (a[2] > 0 !== c[2] > 0) { const f = a[2] / (a[2] - c[2]); e.push([a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f]); } } if (e.length < 2) continue; const [u, v] = e, dx = v[0] - u[0], dy = v[1] - u[1]; for (let i = 0; i < 36; i++) { const x = Math.cos((i * Math.PI) / 18), y = Math.sin((i * Math.PI) / 18), D = dx * y - dy * x; if (Math.abs(D) < 1e-9) continue; const f = (u[1] * x - u[0] * y) / D, r = (u[0] + f * dx) * x + (u[1] + f * dy) * y; if (f >= 0 && f <= 1 && r > 0.5 && r < rest[Math.round((i * 24) / 36) % 24] + most) R[i] = Math.max(R[i], r); } } return R; };
  const off = [], under = []; for (const key of [...RIMS, 'relaxed', 'open', 'loose', 'flat']) { const G = RIMS.includes(key) ? M.heldHand('luna', key) : M.movingHand('luna'), P = G.places?.[key] ?? G.pos, own = M.WHEEL_CAST.own.luna[G.places ? 'move' : key], S = [[], [], [], [], []]; for (let t = 0; t < G.skinIdx; t += 3) { const f = Math.floor((own.charCodeAt(G.idx[t]) - 48) / 11); if (f < 5) S[f].push([0, 1, 2].map((k) => [P[G.idx[t + k] * 3], P[G.idx[t + k] * 3 + 1], P[G.idx[t + k] * 3 + 2]])); }
    for (const r of RINGS) {
      const m = worn(r, key), at = m.b.l * r.at, rest = M.roundOf('luna', r), skin = across(S[r.finger], m.b, at, rest, 2.5), gold = across(m.T.filter((_, i) => m.gold[i]), m.b, at, rest, 9), big = ['solitaire', 'halo', 'trio', 'signet'].includes(r.kind), d = [];
      for (let i = -9; i <= 9; i++) { const k = (i + 36) % 36; if (skin[k] && gold[k] && !(big && Math.abs(i * 10 - (r.turn ?? 0)) < 65)) d.push([gold[k] - r.thick - skin[k], i * 10]); }
      for (const [x, q] of d) off.push([x, `${key}, ${m.n}, ${q}`]); under.push([d.filter(([x]) => x < -r.thick).length / (d.length || 1), `${key}, ${m.n}`]);
    } }
  off.sort((a, b) => b[0] - a[0]); under.sort((a, b) => b[0] - a[0]); console.log(`  most off her skin: ${off.slice(0, 8).map(([x, w]) => `${x.toFixed(1)} mm (${w})`).join('; ')}\n  most of it under her skin: ${under.slice(0, 8).map(([x, w]) => `${(x * 100).toFixed(0)} % (${w})`).join('; ')}`);
  // (the thumbs' lower ones lie where the skin runs over to the first finger, which folds as the thumb comes in)
  for (const [x, w] of off) assert.ok(x < (w.includes('thumb') ? 1.7 : 1), `${x.toFixed(1)} mm off her skin: ${w}`); for (const [x, w] of under) assert.ok(x < 0.55, `${(x * 100).toFixed(0)} % of it under her skin: ${w}`);
});
// (2026-12-28: in the OC Vespera and the OC Halo the rim hides the first bone of every finger, and she wore rings nowhere else but on her thumbs that showed)
test('what a driver sees of them, on every rim: both thumbs\' and at least four more on each hand, gold and diamonds among those', () => {
  const v = new M.Vector3(), car = new M.Matrix4().makeRotationFromEuler(new M.Euler(M.WHEEL_TILT, 0, 0)).setPosition(M.WHEEL_AT).invert(); v.copy(M.EYE).applyMatrix4(car);
  for (const rim of RIMS) {
    // (the eye in the hand's own frame, and what can be in the way: the hand itself, and the rim)
    const { o, ax } = M.WHEEL_CAST.grip.luna[rim], w = sub([Math.abs(v.x) * 1000, v.y * 1000, v.z * 1000], o), eye = ax.map((a) => dot(w, a)), sdf = M.rimSeen('luna', rim), G = M.heldHand('luna', rim), S = []; for (let t = 0; t < G.idx.length; t += 3) S.push([0, 1, 2].map((k) => [G.pos[G.idx[t + k] * 3], G.pos[G.idx[t + k] * 3 + 1], G.pos[G.idx[t + k] * 3 + 2]]));
    const F = S.map(([a, b, c]) => { const u = sub(b, a), e = sub(c, a), m = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3); return { a, u, e, m, r: Math.max(...[a, b, c].map((p) => Math.hypot(...sub(p, m)))) }; });
    const seen = (p) => { const d = sub(eye, p), l = Math.hypot(...d), n = d.map((x) => x / l); for (let t = 0.25; t < 120;) { const q = sdf(p[0] + n[0] * t, p[1] + n[1] * t, p[2] + n[2] * t); if (q < 0) return false; t += Math.max(0.3, q); }
      for (const { a, u, e, m, r } of F) { const c = sub(m, p), h = dot(c, n); if (h < -r || dot(c, c) - h * h > r * r) continue; const x = cross(n, e), k = dot(u, x); if (Math.abs(k) < 1e-9) continue; const y = sub(p, a), s = dot(y, x) / k; if (s < 0 || s > 1) continue; const z = cross(y, u), g = dot(n, z) / k; if (g < 0 || s + g > 1) continue; if (dot(e, z) / k > 0.25) return false; } return true; };
    const show = RINGS.map((r) => { const m = worn(r, rim); let mm = 0, gold = 0; m.T.forEach(([a, b, c], i) => { const n = cross(sub(b, a), sub(c, a)), p = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3), d = sub(eye, p), size = dot(n, d) / Math.hypot(...d) / 2; if (size < 0.003 || !seen(p)) return; mm += size; if (m.gold[i]) gold += size; }); return { r, mm, gold }; });
    const more = show.filter((x) => x.r.finger !== 4 && x.mm > 6); console.log(`  ${rim}: ${more.length} rings on her fingers in view, ${show.filter((x) => x.r.finger === 4).map((x) => x.mm.toFixed(0)).join(' ')} square mm of the thumbs'; ${more.map((x) => `${x.r.hand} ${FINGER[x.r.finger].split(' ')[0]}${'abc'[x.r.joint ?? 0]} ${x.mm.toFixed(0)}`).join(', ')}`);
    for (const x of show) if (x.r.finger === 4) assert.ok(x.mm > 40, `${rim}: ${nameOf(x.r)}, ${x.mm.toFixed(1)} square mm in view`);
    for (const hand of ['L', 'R']) { const own = more.filter((x) => x.r.hand === hand); assert.ok(own.length >= 4, `${rim}, ${hand}: only ${own.length} besides the thumb's`); assert.ok(own.some((x) => !x.r.stone) && own.some((x) => x.r.stone && x.mm - x.gold > 2), `${rim}, ${hand}: gold and diamonds`); }
  }
});
// (every number of what is drawn. Until 2026-12-27 also those of the hand that is not: one that has gone back to the wheel keeps the shape of its last frame
// on the way there, and the way itself changed that night. These four sums were taken with the hands' code as it was before that)
test('Luna\'s and Chad\'s own hands and arms are the approved ones to the last number (66439c3eb, her branch\'s finished ones; since 2026-12-28 with the new thumbs, her new rings, the skin beside a nail whole, and both their thumbs on the OC Halo\'s cap)', () => {
  const sum = (id, wear) => { const h = createHash('sha1'); for (const rim of RIMS) for (const roundTach of [true, false]) { const A = M.buildBlockyArms({ look: lookOf(id, wear), quality: 'high', rim, roundTach }); const put = () => A.group.traverse((o) => { h.update(o.name + o.matrixWorld.elements.join()); if (!o.isMesh) return; const I = o.geometry.index.array, R = o.geometry.drawRange, drawn = new Uint8Array(o.geometry.attributes.position.count); for (let i = R.start; i < Math.min(I.length, R.start + R.count); i++) drawn[I[i]] = 1; for (const k of Object.keys(o.geometry.attributes).sort()) { let b = o.geometry.attributes[k].array; if (k === 'position' || k === 'normal') { b = Float32Array.from(b); for (let v = 0; v < b.length / 3; v++) if (!drawn[v]) b.fill(0, v * 3, v * 3 + 3); } h.update(k); h.update(Buffer.from(b.buffer, b.byteOffset, b.byteLength)); } h.update(Buffer.from(o.geometry.index.array.buffer)); const m = o.material; h.update([m.color.getHex(), m.roughness, m.side, m.shadowSide, m.metalness, m.envMapIntensity, o.geometry.drawRange.count].join()); });
    A.setWheelAngle(0.4, 0); A.group.updateMatrixWorld(true); put(); for (const p of ['wave', 'watch', 'knee']) { A.setPose(p); for (let i = 0; i < 4; i++) A.setWheelAngle(0, 0.2); A.group.updateMatrixWorld(true); put(); } A.dispose(); } return h.digest('hex').slice(0, 16); };
  assert.deepEqual([sum('luna'), sum('luna', 'coastline_tee'), sum('chad'), sum('chad', 'coastline_tee')], ['cb5b31a18b990d12', '4094445c5581829f', '44c1478f6f9dca34', '2c5d76a35fba2eb0']);
  // (2026-12-28, with the woven sleeve, the cuff, the finer watches and the skin's own detail of arm-detail.ts, which the sums cover. Against the sums before them
  // ('effb47a1a2fc8d6a', '8c91deb2a55a5b1f', '5dc2426e46da277c', '31adb52fc2d10c75'), point by point on the shared rim: no point of Luna's skin moved; of Chad's 14,006, 555
  // moved, 2.9 mm at most, all of them at the wrist where it goes in under the cuff and the watch; a sleeve's points 3.2 mm at most, along its corners; and each skin point
  // has two new numbers for the detail, where it is on the arm at rest. The hands out of the picture (tests/picture-hands.mjs) are not in these sums: they are asked for.)
});
test('a thumb lies on the rim with its nail to the driver, on everybody; on the OC Halo it ends on the grip\'s metal cap, not in the air past it', () => {
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => a.map((x, i) => x - b[i]), norm = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); }, across = (v, d) => norm(sub(v, d.map((x) => x * dot(v, d))));
  const eye = new M.Vector3().copy(M.EYE).applyMatrix4(new M.Matrix4().makeRotationFromEuler(new M.Euler(M.WHEEL_TILT, 0, 0)).setPosition(M.WHEEL_AT).invert()).toArray().map((x) => x * 1000), end = { most: 0, least: 99 }, turned = { most: 0 };
  for (const id of M.ALL_HANDS) for (const rim of RIMS) {
    const g = M.WHEEL_CAST.grip[id][rim], b = M.castBones(id, rim), T = b.digits[4], tip = T.joints[3], w = [0, 1, 2].map((k) => g.o[k] + g.ax[0][k] * tip[0] + g.ax[1][k] * tip[1] + g.ax[2][k] * tip[2]), e = sub(eye, g.o), to = across(sub(g.ax.map((a) => dot(a, e)), tip), T.dirs[2]), roll = (Math.acos(Math.min(1, dot(to, T.dorsal[2]))) * 180) / Math.PI;
    // (how far the nail is turned about the thumb, off the driver's eye: 25 degrees at most, Leila's on the OC Halo; hers on the shared rim was 29, no skin to be seen beside the nail)
    if (roll > turned.most) Object.assign(turned, { most: roll, who: `${id} ${rim}` }); assert.ok(roll < 26, `${id} ${rim}: the nail turned ${roll.toFixed(0)} degrees off the driver`);
    // (mm from the tip to where the open grip ends: 6 to 17; until 2026-12-28 the men's lay 5 to 12 past it, and Luna's, Leila's and Jessica's 18 to 21 before it, under the cap)
    if (rim === 'halo') { const left = (M.HALO_GRIP.to - Math.atan2(w[1], w[0])) * 178; end.most = Math.max(end.most, left); end.least = Math.min(end.least, left); assert.ok(left > 5 && left < 17, `${id}: the thumb ends ${left.toFixed(1)} mm before the grip does`); }
  }
  console.log(`  the nail turned off the driver ${turned.most.toFixed(0)} degrees at most (${turned.who}); on the OC Halo the thumbs end ${end.least.toFixed(1)} to ${end.most.toFixed(1)} mm before the grip`);
});
test('the palm\'s paler tone is on the palm: none on the back of a knuckle, on anybody, on any rim', () => {
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; let seen = 0;
  for (const id of M.CAST_HANDS) for (const rim of RIMS) { const G = M.castHeldHand(id, rim), b = M.castBones(id, rim, true), own = M.WHEEL_CAST.own[M.HANDS[id].from][rim];
    for (let f = 0; f < 4; f++) for (const j of [0, 1]) { const J = b.digits[f].joints[j], up = j ? b.digits[f].dorsal[0] : b.N, out = b.digits[f].dorsal[j];
      // (the outside of the knuckle and of the middle joint: what faces out of one of the two backs that meet there and not into the other; and not the web's edge beside it, which faces down the finger)
      for (let v = 0; v < G.skin; v++) { if (Math.floor((own.charCodeAt(v) - 48) / 11) !== f) continue; const q = [G.pos[v * 3] - J[0], G.pos[v * 3 + 1] - J[1], G.pos[v * 3 + 2] - J[2]], n = [G.nrm[v * 3], G.nrm[v * 3 + 1], G.nrm[v * 3 + 2]], a = dot(n, up), c = dot(n, out); if (Math.hypot(...q) > 16 || dot(q, n) < 5 || Math.max(a, c) < 0.5 || Math.min(a, c) < -0.35 || dot(n, b.digits[f].dirs[j]) > 0.8) continue; seen++; assert.ok(G.palm[v] < 0.12, `${id} ${rim}, finger ${f}, ${j ? 'middle joint' : 'knuckle'}: ${G.palm[v].toFixed(2)} of the palm's tone on its back`); } } }
  assert.ok(seen > 5000, `${seen} points looked at`); console.log(`  ${seen} points on the backs of knuckles and middle joints looked at`);
});
test('the hollow beside the thumb stays shallow on everybody: the skin in it lightly shaded, no pit', () => {
  for (const id of M.CAST_HANDS) for (const rim of RIMS) {
    const G = M.heldHand(id, rim), R = M.rimSeen(id, rim), b = M.castBones(id, rim, true), T = b.digits[4].joints, a = [0, 1, 2].map((i) => (T[0][i] + b.base[0][i]) / 2), c = [0, 1, 2].map((i) => (T[1][i] + b.mcp[0][i]) / 2), d = c.map((x, i) => x - a[i]), dd = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, L = [];
    for (let v = 0; v < G.skin; v++) { const p = [0, 1, 2].map((i) => G.pos[v * 3 + i] - a[i]), t = Math.min(1, Math.max(0, (p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / dd)); if (Math.hypot(...p.map((x, i) => x - d[i] * t)) < Math.sqrt(dd) * 0.42 && G.nrm[v * 3 + 1] > 0.5 && R(G.pos[v * 3], G.pos[v * 3 + 1], G.pos[v * 3 + 2]) > 6 /* (close to the leather the skin is in its shade) */) L.push(G.look[v * 6]); }
    L.sort((x, y) => x - y); assert.ok(L.length > 5 && L[Math.floor(L.length * 0.1)] > 0.85, `${id} ${rim}: ${L.length} points, the darker ones at ${L[Math.floor(L.length * 0.1)]}`);
  }
});
test('a bare arm: where the hand ends its skin faces as the forearm it runs into, so no patch shows there', () => {
  // (the last 9 mm of the held hand against the nearest place on the forearm's skin; before 2026-12-24 Tyrone's were 33 degrees apart. Until
  // 2026-12-28 it was measured against the forearm's nearest corner, up to 12 degrees off by that alone; now the skin itself, and 5 is the limit)
  const face = (P, N, I, tris, x) => { let best = 1e9, at = null; const d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], s = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], p = (k) => [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]], n = (k) => [N[k * 3], N[k * 3 + 1], N[k * 3 + 2]];
    for (const t of tris) { const k = [I[t], I[t + 1], I[t + 2]], [a, b, c] = k.map(p), u = s(b, a), w = s(c, a), q = s(x, a), uu = d(u, u), uw = d(u, w), ww = d(w, w), qu = d(q, u), qw = d(q, w), D = uu * ww - uw * uw; if (D < 1e-18) continue; let f = (ww * qu - uw * qw) / D, g = (uu * qw - uw * qu) / D;
      if (f < 0 || g < 0 || f + g > 1) { const on = [[0, 1], [1, 2], [2, 0]].map(([i, j]) => { const A = [a, b, c][i], e = s([a, b, c][j], A), m = Math.max(0, Math.min(1, d(s(x, A), e) / (d(e, e) || 1))), r = [0, 0, 0]; r[i] = 1 - m; r[j] = m; const y = [0, 1, 2].map((z) => A[z] + e[z] * m); return [d(s(x, y), s(x, y)), r]; }).sort((y, z) => y[0] - z[0])[0]; [f, g] = [on[1][1], on[1][2]]; }
      const y = [0, 1, 2].map((z) => a[z] + u[z] * f + w[z] * g), r = d(s(x, y), s(x, y)); if (r < best) { best = r; const m = [0, 1, 2].map((z) => n(k[0])[z] * (1 - f - g) + n(k[1])[z] * f + n(k[2])[z] * g), l = Math.hypot(...m) || 1; at = m.map((z) => z / l); } }
    return at; };
  for (const [id, wear] of [['marcus-bell'], ['mateo-reyes'], ...['danny-tran', 'leila-farahani', 'jas-cruz', 'kate-morgan', 'driver-m', 'driver-f'].map((x) => [x, 'coastline_tee'])]) {
    const l = lookOf(id, id.startsWith('driver') ? undefined : wear), look = id.startsWith('driver') ? { ...l, sleeve: { ...l.sleeve, kind: 'short' }, gloves: undefined } : l, A = arms(look), g = mesh(A, 'skin').geometry, P = g.attributes.position.array, N = g.attributes.normal.array, G = M.heldHand(id, 'shared'), h = M.heldOf(id, 'shared'), from = 2 * (G.n + M.movingHand(id).n), up = (p, k) => p[k] * h.fd[0] + p[k + 1] * h.fd[1] + p[k + 2] * h.fd[2], end = h.arm[0].reduce((t, p) => t + up(p, 0), 0) / h.arm[0].length + 6, L = [];
    const I = g.index.array, fore = []; for (let t = 0; t < I.length; t += 3) if (I[t] >= from && I[t + 1] >= from && I[t + 2] >= from) fore.push(t);
    for (let v = 0; v < G.skin; v++) { if (up(G.pos, v * 3) < end - 9) continue; const w = face(P, N, I, fore, [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]); L.push(Math.acos(Math.min(1, N[v * 3] * w[0] + N[v * 3 + 1] * w[1] + N[v * 3 + 2] * w[2])) * 57.3); }
    L.sort((x, y) => x - y); const far = L[Math.floor(L.length * 0.95)]; console.log(`  ${id}: ${L.length} points, ${far.toFixed(1)} degrees apart at most (95 in 100)`); assert.ok(L.length > 10 && far < 5, `${id}: ${far} degrees`); A.dispose();
  }
});
test('every nail is a clean oval: its rim stands a little over the skin it is set in, evenly, all the way round, on everybody, held and moving', () => {
  // (along the edge of each plate, at its points and half way between: how high it is over the highest face of its own finger's skin there, and whether that skin
  // lies over the plate a quarter of a millimetre in from the edge. Until 2026-12-28 Kate's and Leila's thumbs had a torn edge: of the nine people cut from Luna's
  // and Chad's hands 16 of 63 thumbs (their rims 0.53 mm under the skin to 0.71 over it), 45 of 72 held fingers and 40 of 108 moving ones; now none, none and one,
  // Danny's first finger on the Rovente's rim, which the next one presses on. Luna's and Chad's own are the approved ones: their thumbs clean, 0.33 mm under at worst)
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
  const look = (G, P, own, g) => {
    const na = g === 4 ? 24 : 14, v0 = G.skin + g * 113 + 5 * na, at = (v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], ring = (r, i) => at(v0 + r * na + (i % na)), mid = at(G.skin + (g === 4 ? 692 : g * 113 + 112)), F = [], c = [0, 0, 0], h = []; let torn = 0;
    for (let t = 0; t < G.skinIdx; t += 3) { const I = [G.idx[t], G.idx[t + 1], G.idx[t + 2]]; if (I.some((v) => Math.floor((own.charCodeAt(v) - 48) / 11) !== g)) continue; const [a, b, d] = I.map(at), n = cross(sub(b, a), sub(d, a)); if (Math.hypot(...sub(a, mid)) < 16 && Math.hypot(...n) > 1e-9) { F.push([a, b, d, norm(n)]); for (let k = 0; k < 3; k++) c[k] += a[k]; } }
    let out = [0, 0, 0]; for (let i = 0; i < na; i++) out = out.map((x, k) => x + cross(sub(ring(0, i), mid), sub(ring(0, i + 1), mid))[k]); if (dot(out, sub(mid, c.map((x) => x / F.length))) < 0) out = out.map((x) => -x);
    const over = (p, n) => { let best = -9; for (const [a, b, d, m] of F) { const k = dot(m, n), t = dot(m, sub(a, p)) / k; if (k < 0.05 || Math.abs(t) > 1.5 || t <= best) continue; const q = p.map((x, i) => x + n[i] * t); if (dot(cross(sub(b, a), sub(q, a)), m) >= 0 && dot(cross(sub(d, b), sub(q, b)), m) >= 0 && dot(cross(sub(a, d), sub(q, d)), m) >= 0) best = t; } return best; };
    for (let i = 0; i < na; i++) for (const f of [0, 0.5]) { const half = (r) => ring(r, i).map((x, k) => x + (ring(r, i + 1)[k] - x) * f), p = half(0), way = sub(half(1), p), l = Math.hypot(...way); let n = norm(cross(sub(ring(0, i + 1), ring(0, i)), way)); if (dot(n, out) < 0) n = n.map((x) => -x); const o = over(p, n); if (o > -9) h.push(-o); if (over(p.map((x, k) => x + (way[k] / l) * 0.25), n) > 0) torn++; }
    return { low: Math.min(...h), high: Math.max(...h), torn };
  };
  const all = {}; for (const id of M.ALL_HANDS) { const from = M.HANDS[id].from ?? id, move = M.movingHand(id); for (const [key, G, P, own] of [...RIMS.map((r) => { const G = M.heldHand(id, r); return [r, G, G.pos, M.WHEEL_CAST.own[from][r]]; }), ...['relaxed', 'loose', 'open'].map((k) => [k, move, move.places[k], M.WHEEL_CAST.own[from].move])]) for (let g = 0; g < 5; g++) {
    if ((key === 'thin' || key === 'halo') && g !== 4) continue;   // (round a thin rim the fingers' ends are pressed into the palm)
    const r = look(G, P, own, g), k = `${M.HANDS[id].from ? 'the nine' : id}, ${g === 4 ? 'thumbs' : RIMS.includes(key) ? 'fingers held' : 'fingers moving'}`, a = all[k] ??= { n: 0, low: 9, high: -9, torn: [] }; a.n++; a.low = Math.min(a.low, r.low); a.high = Math.max(a.high, r.high); if (r.torn) a.torn.push(`${id} ${key} ${g}`); } }
  for (const [k, a] of Object.entries(all)) console.log(`  ${k}: ${a.n} nails, their rims ${a.low.toFixed(2)} to ${a.high.toFixed(2)} mm over the skin, ${a.torn.length} with skin over them ${a.torn.join(', ')}`);
  for (const k of ['the nine, thumbs', 'the nine, fingers moving', 'luna, thumbs', 'chad, thumbs']) assert.ok(all[k].torn.length === 0 && all[k].low > -0.03 && all[k].high < 1.6, `${k}: ${JSON.stringify(all[k])}`);
  assert.ok(all['the nine, fingers held'].torn.length <= 1 && all['the nine, fingers held'].high < 1.6, JSON.stringify(all['the nine, fingers held']));
});
test('two fingers are two: past the web no skin joins them on the hand that moves, on anybody, wherever it goes; on a held one only the crease where they are pressed together', () => {
  // (2026-12-28: on foot a strand of skin hung between Luna's index and middle finger, tests/hands-figure.mjs. These hands never had it. The web ends at 0.72 of a finger's first bone. Closed on a rim the fingers
  // press on each other and are one skin along that crease, behind the rim, on Luna's and Chad's finished hands too; where the shorter fingers of somebody cut from them part there, it is drawn across the gap.
  // `wide`: how wide it is across the two fingers against the finished hand's. The most, on Jessica's middle and ring fingertips on the shared rim: 9.1 mm; on all eleven hands and four rims 419 of the creases' 8003 faces are over 1.5 mm wider)
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(...a);
  /** how far down a finger a point is, in its bones (1: its middle joint), and the way that bone goes */
  const down = (g, p) => { let best = 1e9, at = 0, way = null; for (let k = 0; k < 3; k++) { const e = sub(g.joints[k + 1], g.joints[k]), l = len(e), t = Math.max(0, Math.min(1, dot(sub(p, g.joints[k]), e) / (l * l))), d = len(sub(p, g.joints[k].map((x, i) => x + e[i] * t))); if (d < best) { best = d; at = k + t; way = e.map((x) => x / l); } } return [at, way]; };
  const across = (G, P, own, B) => { const out = new Map(); for (let t = 0; t < G.skinIdx; t += 3) {
    const T = [G.idx[t], G.idx[t + 1], G.idx[t + 2]], D = T.map((v) => Math.floor((own.charCodeAt(v) - 48) / 11)); if (new Set(D.filter((g) => g < 4)).size < 2) continue;
    const p = T.map((v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]), w = p.map((q, k) => D[k] < 4 ? down(B.digits[D[k]], q) : [0]); if (Math.min(...w.map((x) => x[0])) < 0.72) continue;
    let wide = 0; for (let a = 0; a < 3; a++) { const b = (a + 1) % 3; if (D[a] === D[b]) continue; const q = sub(p[a], p[b]), m = w[a][1].map((x, i) => x + w[b][1][i]), l = dot(q, m) / (len(m) || 1); wide = Math.max(wide, Math.sqrt(Math.max(0, dot(q, q) - l * l))); } out.set(t, wide); } return out; };
  let faces = 0, drawn = 0, most = 0, who = ''; const own = M.WHEEL_CAST.own;
  for (const id of M.ALL_HANDS) { const from = M.HANDS[id].from ?? id, H = M.movingHand(id), moving = Object.keys(H.places).filter((k) => !k.endsWith('-half')).map((k) => [k, across(H, H.places[k], own[from].move, M.castBones(id, k)).size]);
    assert.ok(moving.length > 4 && moving.every((x) => x[1] === 0), `${id}: faces from one finger to another on the hand that moves: ${moving.map((x) => x.join(' ')).join(', ')}`);
    for (const rim of RIMS) { const G = M.heldHand(id, rim), W = across(G, G.pos, own[from][rim], M.castBones(id, rim, true)); faces += W.size; if (from === id) continue; const F = M.heldHand(from, rim), S = across(F, F.pos, own[from][rim], M.castBones(from, rim, true));
      for (const [t, w] of W) { const d = w - (S.get(t) ?? w); if (d > 1.5) drawn++; if (d > most) { most = d; who = `${id} ${rim}`; } } } }
  console.log(`  the hands that move: none; the held ones' creases: ${faces} faces, ${drawn} drawn wider than the finished hands' by over 1.5 mm, ${most.toFixed(1)} mm at most (${who})`); assert.ok(drawn <= 440 && most < 9.5, `${drawn} faces, ${most} mm on ${who}`);
});
test('what it costs: the table under 120 KB, two or three draw calls, triangles like Chad\'s, the first build a moment', () => {
  const kb = JSON.stringify(M.WHEEL_CAST).length / 1024, chad = arms(lookOf('chad')).stats; assert.ok(kb < 120, `${kb} KB`); console.log(`  the table of nine people's hands ${kb.toFixed(0)} KB; Chad's arms ${chad.tris} triangles`);
  for (const id of M.CAST_HANDS) { const t = performance.now(), A = arms(lookOf(id)), ms = performance.now() - t; console.log(`  ${id}: ${A.stats.tris} triangles, ${A.stats.calls} calls, built in ${ms.toFixed(0)} ms on this machine`); assert.ok(A.stats.calls <= 3 && A.stats.tris <= chad.tris * 1.1, `${id} ${JSON.stringify(A.stats)}`); A.dispose(); }
});
