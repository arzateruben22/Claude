// node --test tests/cops-robbers-lanes.mjs
import { build } from 'esbuild';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { outputFiles } = await build({
  stdin: { contents: "export { TagDrive } from './src/game/tagDrive'; export { nextCash } from './src/game/tagRoute'; export { TagRules, TAG } from './src/game/copsRobbers';", resolveDir: process.cwd() },
  define: { 'import.meta.env': '{}' }, format: 'esm', platform: 'node', bundle: true, write: false,
});
const { TagDrive, TagRules, TAG, nextCash } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
const ring = { x: 0, z: 0, r: 500 };
const road = {
  id: -1, lanes: 2, len: 300, n: 2, laneWidth: 3.6,
  xs: [0, 0], zs: [0, 300], heading: () => 0,
  laneOf: d => Number(d > 0), laneCenter: i => (i - .5) * 3.6,
  at: (s, d) => ({ x: -d, y: 0, z: s }),
};
const graph = { links: [{ label: 'Boulevard', twoWay: false, lanes: 2, path: () => road }] };
const driver = { x: 1.8, y: 0, z: 24, d: -1.8, s: 24, path: road, h: 0, psi: 0, r: 0, vx: 16, gear: 2 };
const prize = () => nextCash(graph, driver, ring, () => .25);

test('both drivers have to enter the cash lane and it only pays once', () => {
  for (const holder of [0, 1]) {
    const rules = new TagRules(holder, ring);
    rules.mode = 'splash'; rules.drop = prize();
    const { z, x, laneIndex } = rules.drop;
    assert.equal(laneIndex, 1);
    const actors = [0, 1].map(() => ({ x: 1.8, z, y: 0, v: 0 }));
    rules.step(.05, actors);
    assert.equal(rules.cash[holder], 0);
    actors[holder].x = x;
    for (let i=0;i<10;i++) rules.step(.05, actors);
    assert.equal(rules.cash[holder], TAG.DROP);
    assert.equal(rules.drops[holder], 1);
    assert.equal(rules.cash[1-holder], 0);
    assert.equal(rules.drops[1-holder], 0);
  }
});

test('a right nudge picks the cash lane, steering back, braking and a new bag cancel it', () => {
  const drive = new TagDrive();
  const paint = { bag: { on: false }, rules: { drop: prize() }, launched: [0,0] };
  const turn = (steer, brake = 0) => drive.step(.05, { gas: 1, throttle: 1, brake, steer }, driver, road, false, [], undefined, paint, false).steer;
  assert.equal(turn(0), 0);
  assert.ok(turn(.3) > 0 && turn(0) > 0);
  assert.ok(turn(-.3) < 0);
  assert.equal(turn(0), 0);
  turn(.3); turn(0, .9);
  assert.equal(turn(0), 0);
  turn(.3); paint.rules.drop = prize();
  assert.equal(turn(0), 0);
  turn(.3); paint.bag.on = true;
  assert.equal(turn(0), 0);
});
