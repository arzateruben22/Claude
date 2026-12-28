// The hands out of the owner's picture (owner, 2026-12-28: "Hands should look like this"; src/onfoot/blocky/picture-hands.ts, tools/hands-picture). No browser: each
// driver's made mesh as the game reads it, and the arms as the car builds them with and without it.   node tests/picture-hands.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto'; import { build } from 'esbuild';
globalThis.matchMedia = () => ({ matches: false }); globalThis.localStorage = { getItem: () => null, setItem() {} };
const code = await build({ stdin: { resolveDir: process.cwd(), loader: 'ts', contents: `
  export { armLookOf, buildBlockyArms } from './src/onfoot/blocky/arms'; export { characterLook } from './src/game/drivers'; export { change, defaults } from './src/ultra/wardrobe/outfits';
  export { hasPicture, pictureFit, pictured, pictureData } from './src/onfoot/blocky/picture-hands'; export { WHEEL_AT, WHEEL_TILT } from './src/preview/spec'; export { Vector3, Quaternion } from 'three';` },
  bundle: true, format: 'esm', write: false, platform: 'node', logLevel: 'error', define: { 'import.meta.env': '{}' }, loader: { '.webp': 'empty', '.png': 'empty', '.jpg': 'empty' } });
const M = await import('data:text/javascript;base64,' + Buffer.from(code.outputFiles[0].text).toString('base64'));
const WOMEN = ['leila-farahani', 'jas-cruz', 'kate-morgan', 'chadaline', 'luna'], WHO = M.pictured();
const lookOf = (id, wear) => M.armLookOf(id, M.characterLook('closer', id, WOMEN.includes(id) ? 'f' : 'm', 1).look, wear ? M.change(M.defaults(), wear, 'classic') : undefined);
const arms = (id, o = {}) => M.buildBlockyArms({ look: lookOf(id), quality: 'high', rim: 'shared', roundTach: true, ...o });
const mesh = (A, name) => A.group.children.find((m) => m.name === name);
const sum = (A) => { const h = createHash('sha1'); for (const m of A.group.children) if (m.isMesh) { h.update(m.name); h.update(Buffer.from(m.geometry.attributes.position.array.buffer)); h.update(String(m.geometry.drawRange.count)); } return h.digest('hex'); };
const raw = (s) => Uint8Array.from(Buffer.from(s, 'base64'));

test('Chad has picture hands; nobody is listed without a mesh and a fit', () => {
  assert.ok(WHO.includes('chad'));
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
    assert.equal(pic.stats.calls, plain.stats.calls, `${id}: more of the arms' own meshes`);
    // (the sleeve's wrist end is at the picture's wrist: the forearm bone runs to it)
    const f = M.pictureFit(id), q = new M.Quaternion().setFromAxisAngle(new M.Vector3(1, 0, 0), M.WHEEL_TILT);
    pic.setWheelAngle(0, 0); for (const side of [0, 1]) { const w = new M.Vector3(...f.wrist[side]).applyQuaternion(q).add(M.WHEEL_AT), p = pic.sunPoints[side * 3 + 1]; assert.ok(p.distanceTo(w) < 0.002, `${id} side ${side}: the wrist is ${(p.distanceTo(w) * 1000).toFixed(1)} mm from the picture's`); }
    plain.dispose(); pic.dispose();
  }
});

test('the Low look, another rim and gloved hands keep the hands they had: the same points, the same triangles', () => {
  for (const id of WHO) for (const [what, o, wear] of [['Low', { quality: 'phone' }], ['the Rovente\'s rim', { rim: 'scarlatta', roundTach: false }], ['the thin rim', { rim: 'thin' }], ['the Halo', { rim: 'halo' }]]) {
    const a = arms(id, o), b = arms(id, { ...o, picture: true });
    assert.equal(mesh(b, 'skin-picture'), undefined, `${id}, ${what}: a picture mesh`); assert.equal(b.stats.tris, a.stats.tris, `${id}, ${what}: triangles`); assert.equal(b.stats.calls, a.stats.calls, `${id}, ${what}: draw calls`); assert.equal(sum(b), sum(a), `${id}, ${what}: the arms differ`);
    a.dispose(); b.dispose();
  }
});
