// CPU only: node --test tests/guest-pack.mjs. A guest's body as it goes to the graphics card (src/onfoot/blocky/pack.ts) is
// the figure the builder made, corner for corner, in less than two thirds of the bytes, every attribute on 4 bytes.
import { build } from 'esbuild';
import { test } from 'node:test';
import assert from 'node:assert/strict';
const { outputFiles } = await build({ stdin: { resolveDir: process.cwd(), loader: 'ts', contents: `
  export { buildGuestFigure, guestLayout } from './src/onfoot/blocky/guest-figure';
  export { packBody } from './src/onfoot/blocky/pack';
  export { seededGuest, guestOf } from './src/onfoot/guests/guest';
` }, write: false, bundle: true, format: 'esm', platform: 'node', loader: { '.webp': 'dataurl', '.glb': 'dataurl' } });
const { buildGuestFigure, guestLayout, packBody, seededGuest, guestOf } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
const GET = ['getX', 'getY', 'getZ', 'getW'], EXACT = ['position', 'skinIndex', 'skinWeight'];
const bytes = (g) => [...new Set([g.index.array, ...Object.values(g.attributes).map((a) => a.array)])].reduce((s, a) => s + a.byteLength, 0);

for (const lod of [1, 2]) test(`forty guests at level ${lod}: the same corners, fewer bytes`, () => {
  let was = 0, now = 0;
  for (let s = 0; s < 40; s++) {
    const g = guestOf(seededGuest(s * 31 + 7, s % 2 ? 'bar' : 'lot')), a = buildGuestFigure(g, guestLayout(g), lod, undefined).build(), b = packBody(a);
    assert.notEqual(b, a, 'packed at all'); assert.equal(b.index.count, a.index.count);
    was += bytes(a); now += bytes(b);
    for (const [n, t] of Object.entries(b.attributes)) { const w = t.array.BYTES_PER_ELEMENT; assert.equal((t.data?.stride ?? t.itemSize) * w % 4, 0, n + ' strides on 4 bytes'); }
    assert.equal(b.attributes.color.itemSize, 3, 'a fourth number would be an alpha: another program');
    const worst = {};
    for (let i = 0; i < a.index.count; i++) { const p = a.index.getX(i), q = b.index.getX(i);
      for (const [n, A] of Object.entries(a.attributes)) for (let c = 0; c < A.itemSize; c++) worst[n] = Math.max(worst[n] ?? 0, Math.abs(A[GET[c]](p) - b.attributes[n][GET[c]](q))); }
    for (const [n, d] of Object.entries(worst)) assert.ok(d <= (EXACT.includes(n) ? 0 : 1 / 60000), `guest ${s} ${n} is ${d} off`);
  }
  assert.ok(now < was * (lod === 1 ? 0.5 : 0.66), `${was} -> ${now} bytes`);
});
test('a body it cannot keep comes back as it was', () => {
  const g = guestOf(seededGuest(7, 'bar')), a = buildGuestFigure(g, guestLayout(g), 2, undefined).build();
  a.attributes.skinWeight.array[0] = 0.7; a.attributes.skinWeight.array[1] = 0.3;
  assert.equal(packBody(a), a);
});
