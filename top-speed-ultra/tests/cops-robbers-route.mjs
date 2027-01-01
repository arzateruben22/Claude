// node --test tests/cops-robbers-route.mjs
import { build } from 'esbuild';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { outputFiles } = await build({
  entryPoints: ['./src/game/tagRoute.ts'], define: { 'import.meta.env': '{}' },
  format: 'esm', platform: 'node', bundle: true, write: false,
});
const { nextCash, edgeAhead, escapeTurn } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
const ring = { x: 0, z: 0, r: 500 };

test('a cash lane is a steering choice on the correct half of the boulevard', () => {
  const path = { id: -1, len: 350, lanes: 6, laneCenter: lane => (lane - 2.5) * 3.6,
    at: (s, d) => ({ x: -d, y: 12, z: s }), n: 2, xs: [0, 0], zs: [0, 350] };
  const city = { links: [{ twoWay: true, lanes: 6, path: () => path, label: 'Boulevard' }] };
  for (const d of [1.8, 9]) {
    const holder = { x: -d, z: 20, s: 20, h: 0, path, d };
    const prize = nextCash(city, holder, ring, () => .2);
    assert.equal(prize.lane, true);
    assert.equal(prize.roadId, path.id);
    assert.equal(path.laneCenter(prize.laneIndex), -prize.x);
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

test('only signal a reachable turn away from the swap zone', () => {
  const path = { id: -1, len: 200, heading: () => 0 };
  const cross = { len: 110, heading: () => -Math.PI / 2, laneCenter: () => 0, at: () => ({ x: 50, z: 424 }) };
  const exit = { from: 2, to: 3, lanes: 2, path: () => cross, label: 'Avenue' };
  const city = { links: [{ from: 1, to: 2 }], nodes: new Map([[2, [exit]]]) };
  const cue = () => escapeTurn(city, path, 152, ring, 110);
  assert.deepEqual(cue(), { side: 'right', metres: 50 });
  cross.heading = () => Math.PI / 2;
  assert.deepEqual(cue(), { side: 'left', metres: 50 });
  assert.equal(escapeTurn(city, path, 152, ring, 40), null);
  cross.at = () => ({ x: 175, z: 499 });
  assert.equal(cue(), null);
  cross.at = () => ({ x: 50, z: 424 });
  exit.from = 3; exit.to = 2;
  assert.equal(cue(), null);
});
