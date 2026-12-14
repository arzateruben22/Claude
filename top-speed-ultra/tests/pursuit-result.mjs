// node --experimental-strip-types --test tests/pursuit-result.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { RunHighlights } from '../src/game/runHighlights.ts';
import { pursuitResult } from '../src/ui/pursuitResult.ts';

function finish(overtakes, fast, combo) {
  const run = new RunHighlights();
  run.chase(overtakes, fast, combo);
  const pursuit = { heat: 3, time: 121.99, goals: run.goals, combo: run.combo, evaded: run.evaded, goal: run.next() };
  return Object.freeze({ mode: 'survival', overtakes, pursuit: Object.freeze(pursuit) });
}

test('next target follows unfinished run goals even when reached out of order', () => {
  for (const [passes, fast, combo, target] of [
    [0, 0, 1, '3 clean passes'], [2, 11, 4, '3 clean passes'],
    [4, 8, 3, '100+ mph for 10 s'], [4, 10, 2.5, 'Reach a ×3 combo'],
  ]) {
    const card = pursuitResult(finish(passes, fast, combo));
    assert.equal(card.target, target);
    assert.equal(card.complete, false);
    assert.equal(card.elapsed, '2:01');
    assert.equal(card.combo, combo);
  }
});

test('all three complete offers one more clean pass even at maximum combo', () => {
  for (const n of [3, 45, 999]) {
    const run = finish(n, 10, 8);
    const card = pursuitResult(run);
    assert.equal(card.complete, true);
    assert.equal(card.target, (n + 1).toLocaleString('en-US') + ' clean passes');
    assert.equal(card.goals, 3);
    assert.equal(run.pursuit.goal, '');
  }
});

test('unranked street distance, Free Drive and missing results keep their own layouts', () => {
  const run = finish(3, 5, 2);
  for (const r of [null, { mode: 'survival' }, { ...run, streetGoal: 800 }, { ...run, mode: 'free' }]) {
    assert.equal(pursuitResult(r), null);
  }
});
