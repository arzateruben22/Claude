// node --experimental-strip-types --no-warnings --test tests/cops-robbers-ladder.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { driver, finishSet, ladder } from '../src/game/tagLadder.ts';

test('only qualifying drives count, with a three-round introduction and six computer drivers', () => {
  const save = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: save });
  save.getItem = save.get;
  save.setItem = save.set;
  const play = (win, earned = true) => finishSet(ladder(), win, earned);
  const start = ladder();
  assert.equal(driver(start), 'Dale');
  play(true, false);
  assert.deepEqual(ladder(), start);
  assert.equal(play(true).remaining, 3);
  assert.equal(play(true).done, false);
  assert.equal(play(false).next, 'Rosa');
  assert.equal(ladder().points, 9);
  assert.equal(play(false).done, false);
  assert.equal(play(false).next, 'Rosa');
  for (const name of ['Rosa', 'Tank', 'Nico', 'Vee', 'Midnight']) {
    assert.equal(driver(ladder()), name);
    const a = ladder();
    play(false, false);
    assert.deepEqual(ladder(), a);
    assert.equal(play(true).wins, 1);
    assert.equal(play(true).cleared, true);
    assert.equal(ladder().points - a.points, 8);
  }
  assert.equal(driver(ladder()), 'Dale');
  assert.equal(play(false).rank, 'Getaway Driver');
  save.set('oc.tag.ladder.v1', '{"level":100}');
  assert.deepEqual(ladder(), start);
  delete globalThis.localStorage;
  assert.deepEqual(ladder(), start);
  assert.doesNotThrow(() => play(true));
});
