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

test('traffic assistance checks both sides, yields to a drag and stays out of an occupied lane', () => {
  const drive = new TagDrive();
  const paint = { bag: { on: false }, rules: { drop: null }, launched: [0,0] };
  const three = { ...road, lanes: 3, laneOf: d=>Math.round(d/3.6)+1, laneCenter:i=>(i-1)*3.6 };
  const me = { ...driver, d:0, x:0 };
  const queue = {path:three, s:36, d:0, v:4};
  const left = {path:three, s:20, d:-3.6, v:21};
  const right = {path:three, s:26, d:3.6, v:16};
  const move=(steer,cars)=>drive.step(.05, { gas:1, throttle:1, brake:0, steer },me,three,false,cars,undefined,paint,false);
  assert.ok(move(0,[queue,left]).steer>0);
  assert.equal(drive.assist,1);
  assert.ok(move(0,[right,queue]).steer<0);
  assert.equal(drive.assist,-1);
  for (const steer of [-.9,-.35,-.16,.16,.35,.9]) {
    for (const heading of [-.43,0,.43]) {
      me.psi=heading;
      assert.ok(move(steer,[queue]).steer*steer>0);
      assert.equal(drive.assist,0);
    }
  }
  me.psi=0;
  const c=move(0,[right,left,queue]);
  assert.equal(c.steer,0);
  assert.ok(c.brake>0);
  assert.equal(drive.assist,0);
});
