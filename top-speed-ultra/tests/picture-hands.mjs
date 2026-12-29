// The hands out of the owner's picture (owner, 2026-12-28: "Hands should look like this"; src/onfoot/blocky/picture-hands.ts, tools/hands-picture). No browser: each
// driver's made mesh as the game reads it, and the arms as the car builds them with and without it. Only Chad and Luna have them (owner, 2026-12-28, ~4 PM PT:
// "put everyone except [them] back to the block style"): theirs are built by picture-arms.ts, everybody else's by arms.ts as before.   node tests/picture-hands.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto'; import { build } from 'esbuild';
globalThis.matchMedia = () => ({ matches: false }); globalThis.localStorage = { getItem: () => null, setItem() {} };
const code = await build({ stdin: { resolveDir: process.cwd(), loader: 'ts', contents: `
  export { armLookOf, buildBlockyArms } from './src/onfoot/blocky/arms'; export { buildPictureArms, usesPicture } from './src/onfoot/blocky/picture-arms'; export { CAST_IDS } from './src/onfoot/cast'; export { characterLook } from './src/game/drivers'; export { change, defaults } from './src/ultra/wardrobe/outfits';
  export { hasPicture, pictureFit, pictured, pictureData } from './src/onfoot/blocky/picture-hands'; export { WHEEL_AT, WHEEL_TILT, EYE } from './src/preview/spec'; export { Vector3, Quaternion } from 'three'; export { rimFor } from './src/onfoot/blocky/rims';` },
  bundle: true, format: 'esm', write: false, platform: 'node', logLevel: 'error', define: { 'import.meta.env': '{}', __HALO__: 'true' }, loader: { '.webp': 'empty', '.png': 'empty', '.jpg': 'empty' } });
const M = await import('data:text/javascript;base64,' + Buffer.from(code.outputFiles[0].text).toString('base64'));
const WOMEN = ['leila-farahani', 'jas-cruz', 'kate-morgan', 'chadaline', 'luna'], WHO = M.pictured();
// (the two drivers without a name, `driver-m` and `driver-f`, are nobody of the cast: the game gives them a look by presentation alone)
const lookOf = (id, wear) => id.startsWith('driver') ? M.armLookOf(null, M.characterLook('closer', '', id === 'driver-f' ? 'f' : 'm', 1).look) : M.armLookOf(id, M.characterLook('closer', id, WOMEN.includes(id) ? 'f' : 'm', 1).look, wear ? M.change(M.defaults(), wear, 'classic') : undefined);
// (`picture`: as the car chooses, PlayerCar.ts: the picture's builder where this look at this quality has a picture, the block style's everywhere else)
const arms = (id, { picture = false, ...o } = {}) => { const a = { look: lookOf(id), quality: 'high', rim: 'shared', roundTach: true, ...o }; return picture && M.usesPicture(a.look, a.quality) ? M.buildPictureArms(a) : M.buildBlockyArms(a); };
const mesh = (A, name) => A.group.children.find((m) => m.name === name);
const sum = (A) => { const h = createHash('sha1'); for (const m of A.group.children) if (m.isMesh) { h.update(m.name); h.update(Buffer.from(m.geometry.attributes.position.array.buffer)); h.update(String(m.geometry.drawRange.count)); } return h.digest('hex'); };
const raw = (s) => Uint8Array.from(Buffer.from(s, 'base64'));

test('Chad and Luna have picture hands and nobody else does; neither is listed without a mesh and a fit', () => {
  assert.deepEqual([...WHO].sort(), ['chad', 'luna']);
  // (everyone the game can seat, and the two drivers without a name: on High and on Low, only those two are given to the picture's builder. On Low too since 2026-12-29:
  // Retro Low is the look most players see, and the owner's rejected picture of the push hand was taken on it)
  for (const id of [...new Set([...M.CAST_IDS, ...WOMEN, 'chad', 'tyrone', 'jordy', 'mateo-reyes', 'danny-tran', 'marcus-bell', 'driver-m', 'driver-f'])]) { let look; try { look = lookOf(id); } catch { continue; }
    assert.equal(M.usesPicture(look, 'high'), id === 'chad' || id === 'luna', `${id} on High`); assert.equal(M.usesPicture(look, 'phone'), id === 'chad' || id === 'luna', `${id} on Low`); }
  for (const id of WHO) { assert.ok(M.hasPicture(id), id); const f = M.pictureFit(id); assert.equal(f.wrist.length, 2); assert.ok(f.wrist[0][0] > 0.1 && f.wrist[1][0] < -0.1, `${id}: the right wrist is right of the hub and the left one left of it`); }
});

test('each made mesh: two closed hands near the rim, every point on a hand or forearm bone, inside the texture', async () => {
  const q = new M.Quaternion().setFromAxisAngle(new M.Vector3(1, 0, 0), M.WHEEL_TILT).invert();
  for (const id of WHO) {
    const d = await M.pictureData(id), n = d.verts[0] + d.verts[1], P = new Uint16Array(raw(d.pos).buffer), U = new Uint16Array(raw(d.uv).buffer), N = new Int8Array(raw(d.nrm).buffer), W = raw(d.w), I = new Uint16Array(raw(d.idx).buffer);
    assert.equal(P.length, n * 3, id); assert.equal(U.length, n * 2, id); assert.equal(N.length, n * 3, id); assert.equal(W.length, n, id); assert.equal(I.length, (d.tris[0] + d.tris[1]) * 3, id);
    assert.ok(n < 65536 && d.tris[0] + d.tris[1] <= 9000, `${id}: ${d.tris[0] + d.tris[1]} triangles`);
    assert.ok(d.size[0] <= 1024 && d.size[1] <= 1024, `${id}: texture ${d.size}`);
    const at = (v) => new M.Vector3(...[0, 1, 2].map((c) => d.lo[c] + (P[v * 3 + c] / 65535) * d.span[c]));
    for (const [side, t0, t1, v0, v1] of [[0, 0, d.tris[0], 0, d.verts[0]], [1, d.tris[0], d.tris[0] + d.tris[1], d.verts[0], n]]) {
      // (closed: every edge between exactly two triangles, once each way)
      const E = new Map(); for (let t = t0; t < t1; t++) for (let e = 0; e < 3; e++) { const a = I[t * 3 + e], b = I[t * 3 + (e + 1) % 3]; assert.ok(a >= v0 && a < v1, `${id}: a triangle of side ${side} uses the other hand's point`); E.set(a + ':' + b, (E.get(a + ':' + b) ?? 0) + 1); }
      let open = 0; for (const [k, c] of E) { const [a, b] = k.split(':'); if (c !== 1 || E.get(b + ':' + a) !== 1) open++; } assert.equal(open, 0, `${id} side ${side}: ${open} open edges`);
      let near = 0, lean = 0; const zs = []; for (let v = v0; v < v1; v++) { const w = at(v).sub(M.WHEEL_AT).applyQuaternion(q), r = Math.hypot(w.x, w.y); assert.ok(r < 0.3 && Math.abs(w.z) < 0.25 && (side ? w.x < 0 : w.x > 0), `${id}: a point ${w.toArray().map((x) => x.toFixed(3))} is not by its side of the wheel`); zs.push(w.z); if (Math.abs(r - 0.178) < 0.05) near++; if (W[v] > 127) lean++; }
      // (the hand lies toward the driver of the rim, whose near face stands 23 mm off the wheel's plane: all of it in front of that face and within a hand's length of it, a good part of it over the rim's own ring)
      assert.ok(near > 200, `${id} side ${side}: only ${near} points over the rim's ring`); assert.ok(Math.min(...zs) > 0.0235 && Math.max(...zs) < 0.2, `${id} side ${side}: toward the driver ${Math.min(...zs).toFixed(3)} to ${Math.max(...zs).toFixed(3)} m`); assert.ok(lean > 20 && lean < (v1 - v0) * 0.6, `${id} side ${side}: ${lean} of ${v1 - v0} points go with the forearm`);
    }
  }
});

test('the cockpit asks for them: on High they hold the shared rim, and the arms without the asking are as they were', () => {
  for (const id of WHO) {
    const plain = arms(id), pic = arms(id, { picture: true });
    assert.equal(mesh(plain, 'skin-picture'), undefined, `${id}: a picture mesh nobody asked for`); assert.ok(mesh(pic, 'skin-picture')?.isSkinnedMesh, `${id}: no picture mesh`);
    assert.equal(mesh(pic, 'skin-picture').skeleton, mesh(pic, 'sleeves').skeleton, `${id}: not on the arms' own bones`);
    assert.equal(mesh(pic, 'skin-picture').geometry.drawRange.count, 0, `${id}: drawn before its texture is there`); assert.ok(mesh(pic, 'skin-picture').visible && mesh(pic, 'skin-picture').material.map, `${id}: not in the scene with a picture from the start, so its program would be made on the road`); assert.equal(mesh(pic, 'skin').visible, true, `${id}: no hand at all until then`);
    // (the same meshes of the arms' own, or one fewer: the picture wears no bangle, so the unnamed woman's, the only metal she has at the wheel, is not built beside it)
    const own = (A) => A.group.children.filter((m) => m.isMesh && !m.name.startsWith('skin-picture')).map((m) => m.name).join();   // (and the open push hand's, 'skin-picture-open')
    assert.ok(own(pic) === own(plain) || (own(plain) === own(pic) + ',metal' && id === 'driver-f'), `${id}: the arms' own meshes are ${own(pic)}, without the picture ${own(plain)}`); assert.ok(pic.stats.calls <= plain.stats.calls, `${id}: more of the arms' own meshes`);
    // (the sleeve's wrist end is at the picture's wrist: the forearm bone runs to it)
    const f = M.pictureFit(id), q = new M.Quaternion().setFromAxisAngle(new M.Vector3(1, 0, 0), M.WHEEL_TILT);
    pic.setWheelAngle(0, 0); for (const side of [0, 1]) { const w = new M.Vector3(...f.wrist[side]).applyQuaternion(q).add(M.WHEEL_AT), p = pic.sunPoints[side * 3 + 1]; assert.ok(p.distanceTo(w) < 0.002, `${id} side ${side}: the wrist is ${(p.distanceTo(w) * 1000).toFixed(1)} mm from the picture's`); }
    plain.dispose(); pic.dispose();
  }
});

// (until 2026-12-29 this held that the Low look kept the block hands for Chad and Luna, to the last point. That was the look the owner rejected, on the mode most players see:
// now it holds that Low has the picture's hands too, and that the block builder itself, which everybody else goes through, builds what it built: others-unchanged.mjs holds that
// against claude/pursuit-one for every driver)
test('Retro Low has them too: the picture mesh and the open hand on the arms\' own bones, kept by the Retro style as a picture; the block builder as it was', () => {
  for (const id of WHO) for (const [what, o] of [['Low', { quality: 'phone' }], ['Low on the Rovente\'s rim', { quality: 'phone', rim: 'scarlatta', roundTach: false }]]) {
    const a = arms(id, o), b = arms(id, { ...o, picture: true }), pm = mesh(b, 'skin-picture'), om = mesh(b, 'skin-picture-open');
    assert.equal(mesh(a, 'skin-picture'), undefined, `${id}, ${what}: the block builder made a picture mesh`); assert.ok(pm?.isSkinnedMesh && om?.isSkinnedMesh, `${id}, ${what}: no picture mesh or no open hand`);
    assert.equal(pm.skeleton, mesh(b, 'sleeves').skeleton, `${id}, ${what}: not on the arms' own bones`); assert.equal(pm.material.userData.retroKeepMap, true, `${id}, ${what}: the Retro style would flatten the picture to one tone`);
    assert.ok(b.stats.calls <= a.stats.calls, `${id}, ${what}: more of the arms' own meshes`);
    a.dispose(); b.dispose();
  }
});

// (owner, 2026-12-28, the second round: the other wheels too, "the hand must sit ON that rim, not float". The picture's hand is a picture: it stands a little toward the
// driver of the rim and is right from the seat, where its fingers cover the rim it was made on, the Rossini GT's. On another rim it is the same hand put where that rim is.
// So, from the seat's eye, each of the hand's points is laid on the wheel's plane and measured against this rim's own band at the grip: the fingers cover the band from its
// outer edge to its inner one, as they do on the rim they were made on, and the hand goes with the rim, its fingers' outer edge as far past this rim's as past that one's)
test('every other rim: from the seat the picture hand covers that rim at the grip, on it and not beside it', async () => {
  const q = new M.Quaternion().setFromAxisAngle(new M.Vector3(1, 0, 0), M.WHEEL_TILT), qi = q.clone().invert(), raw16 = (s) => new Uint16Array(raw(s).buffer), eye = M.EYE.clone().sub(M.WHEEL_AT).applyQuaternion(qi);
  for (const id of WHO) {
    const d = await M.pictureData(id), P = raw16(d.pos), W = raw(d.w), on = {};
    for (const [kind, o] of [['shared', {}], ['scarlatta', { rim: 'scarlatta', roundTach: false }], ['thin', { rim: 'thin' }], ['halo', { rim: 'halo' }]]) {
      const A = arms(id, { ...o, picture: true }), pm = mesh(A, 'skin-picture'); assert.ok(pm?.isSkinnedMesh, `${id}, ${kind}: no picture mesh on this rim`);
      const R = M.rimFor(kind)(0), place = pm.userData.place, N = 5, cells = new Uint8Array(N * N); let out = -9, n = 0;
      // (the rim's band as the eye has it: the two points of its oval section that the eye's line just touches, laid on the wheel's plane the same way)
      const flat = (p) => eye.clone().lerp(p, eye.z / (eye.z - p.z)), cs = Math.cos(R.roll), sn = Math.sin(R.roll), z = new M.Vector3(0, 0, 1), rn = R.n.clone().multiplyScalar(cs).addScaledVector(z, -sn), rw = R.n.clone().multiplyScalar(sn).addScaledVector(z, cs);
      const v = R.p.clone().sub(eye), vn = v.dot(rn), vw = v.dot(rw), l = Math.hypot(vn, vw), un = -vw / l, uw = vn / l, h = Math.hypot(R.a * un, R.b * uw), tip = (g) => flat(R.p.clone().addScaledVector(rn, g * un * h).addScaledVector(rw, g * uw * h)).sub(R.p).dot(R.n);
      const e0 = Math.min(tip(1), tip(-1)), e1 = Math.max(tip(1), tip(-1));
      for (let v = 0; v < d.verts[0]; v++) if (W[v] < 40) {
        // (the right hand's own points, in this wheel's frame, then along the eye's line to the wheel's plane)
        const p = new M.Vector3(...[0, 1, 2].map((k) => d.lo[k] + (P[v * 3 + k] / 65535) * d.span[k])).applyMatrix4(place[0].hand).sub(M.WHEEL_AT).applyQuaternion(qi), f = eye.z / (eye.z - p.z), g = eye.clone().lerp(p, f).sub(R.p);
        const t = g.dot(R.t), across = g.dot(R.n); if (Math.abs(t) > 0.02) continue;
        n++; out = Math.max(out, across - e1); if (across > e0 && across < e1) cells[Math.min(N - 1, Math.floor(((t + 0.02) / 0.04) * N)) * N + Math.min(N - 1, Math.floor(((across - e0) / (e1 - e0)) * N))] = 1;
      }
      on[kind] = { cover: cells.reduce((a, b) => a + b, 0) / (N * N), out, n }; A.dispose();
      assert.ok(on[kind].cover >= 0.8 && on[kind].cover >= on.shared.cover - 0.1, `${id}, ${kind}: from the seat the hand covers ${(on[kind].cover * 100).toFixed(0)} % of the rim's band at the grip, ${(on.shared.cover * 100).toFixed(0)} % of the one it was made on`);
    }
    for (const kind of ['scarlatta', 'thin', 'halo']) assert.ok(Math.abs(on[kind].out - on.shared.out) < 0.004, `${id}, ${kind}: the fingers pass the rim's outer edge by ${(on[kind].out * 1000).toFixed(1)} mm, on the rim they were made for by ${(on.shared.out * 1000).toFixed(1)} mm`);
    console.log(id, Object.entries(on).map(([k, v]) => `${k}: covers ${(v.cover * 100).toFixed(0)} %, past the outer edge ${(v.out * 1000).toFixed(1)} mm`).join('; '));
  }
});

// (owner, 2026-12-28: "Hands still need to be fixed", the push of an ability. The open hand is cut out of the owner's own picture of it, tools/hands-picture/open.py, and takes the
// closed one's place: no hand with fingers is drawn in a push)
test('the open push hand: one closed mesh a hand long, in its own picture, and the arms carry it unseen until it is asked for', async () => {
  for (const id of WHO) {
    const d = (await M.pictureData(id)).open; assert.ok(d, `${id}: no open hand`);
    const P = new Uint16Array(raw(d.pos).buffer), U = new Uint16Array(raw(d.uv).buffer), I = new Uint16Array(raw(d.idx).buffer);
    assert.equal(P.length, d.verts * 3, id); assert.equal(U.length, d.verts * 2, id); assert.equal(I.length, d.tris * 3, id); assert.ok(d.tris <= 5000 && d.size[0] <= 1024 && d.size[1] <= 1024, `${id}: ${d.tris} triangles, texture ${d.size}`);
    const E = new Map(); for (let t = 0; t < d.tris; t++) for (let e = 0; e < 3; e++) { const k = I[t * 3 + e] + ':' + I[t * 3 + (e + 1) % 3]; E.set(k, (E.get(k) ?? 0) + 1); }
    let open = 0; for (const [k, c] of E) { const [a, b] = k.split(':'); if (c !== 1 || E.get(b + ':' + a) !== 1) open++; } assert.equal(open, 0, `${id}: ${open} open edges`);
    // (the hand's own frame, mm: the wrist at 0, the fingers down -z, the forearm's stub up it; 15 to 21 cm from the wrist to the middle finger's tip, 9 to 14 across with the thumb out)
    const lo = d.lo, hi = d.lo.map((v, k) => v + d.span[k]); assert.ok(-lo[2] > 150 && -lo[2] < 210 && hi[2] > 30 && hi[2] < 60, `${id}: from ${lo[2].toFixed(0)} to ${hi[2].toFixed(0)} mm along the arm`); assert.ok(hi[0] - lo[0] > 90 && hi[0] - lo[0] < 140, `${id}: ${(hi[0] - lo[0]).toFixed(0)} mm across`); assert.ok(hi[1] - lo[1] < 45, `${id}: ${(hi[1] - lo[1]).toFixed(0)} mm thick`);
    const A = arms(id, { picture: true }), om = mesh(A, 'skin-picture-open'); assert.ok(om?.isSkinnedMesh, `${id}: no open hand on the arms`); assert.equal(om.skeleton, mesh(A, 'sleeves').skeleton, `${id}: not on the arms' own bones`);
    assert.equal(om.geometry.drawRange.count, 0, `${id}: drawn before it is asked for`); assert.ok(om.visible && om.material.map, `${id}: not in the scene with a picture from the start`);
    A.setPose('push'); for (let i = 0; i < 40; i++) A.setWheelAngle(0, 1 / 30); assert.equal(om.geometry.drawRange.count, 0, `${id}: drawn before its own picture has come`); A.dispose();
  }
});
