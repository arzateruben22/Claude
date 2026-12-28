// node --test tests/cops-robbers-route.mjs
import { build } from 'esbuild';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { outputFiles } = await build({
  entryPoints: ['./src/game/tagRoute.ts'], define: { 'import.meta.env': '{}' },
  format: 'esm', platform: 'node', bundle: true, write: false,
});
const { nextCash, edgeAhead } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
const ring = { x: 0, z: 0, r: 500 };

test('a cash lane is a steering choice on the correct half of the boulevard', () => {
  const path = { id: -1, len: 350, lanes: 6, laneCenter: lane => (lane - 2.5) * 3.6,
    at: (s, d) => ({ x: -d, y: 12, z: s }), n: 2, xs: [0, 0], zs: [0, 350] };
  const city = { links: [{ twoWay: true, lanes: 6, path: () => path, label: 'Boulevard' }] };
  for (const d of [1.8, 9]) {
    const holder = { x: -d, z: 20, s: 20, h: 0, path, d };
    const prize = nextCash(city, holder, ring, () => .2);
    assert.equal(prize.lane, true);
    assert.ok(prize.x < 0 && Math.abs(prize.x - holder.x) > 6);
    assert.ok(prize.z - holder.z >= 80 && prize.z - holder.z <= 180);
    assert.equal(nextCash(city, holder, { ...ring, r: 90 }, () => .2), null);
  }
});

test('warn before the boundary only when heading out', () => {
  assert.equal(edgeAhead(ring, { x: 0, z: 360, psi: 0 }), 140);
  assert.equal(edgeAhead(ring, { x: 0, z: 480, psi: Math.PI }), null);
  assert.equal(edgeAhead(ring, { x: 0, z: 0, psi: 0 }), null);
  assert.equal(edgeAhead(ring, { x: 0, z: 502, psi: 0 }), null);
});
