// node --experimental-strip-types tests/run-highlights.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { RunHighlights } from '../src/game/runHighlights.ts';

test('run goals count once in any order, retain peak combo and reset on restart', () => {
  const run = new RunHighlights();
  assert.equal(run.goal(0, 0), 'Passes 0/3');
  assert.match(run.chase(1, 10, 1.5), /10 s/);
  assert.equal(run.chase(2, 11, 2), '');
  assert.match(run.chase(3, 0, 2.5), /3 clean/);
  assert.equal(run.goals, 2);
  assert.equal(run.goal(3, 0), 'Combo ×3');
  assert.equal(run.chase(4, 0, 3), 'All 3 goals complete');
  assert.equal(run.chase(17, 12, 6.5), '');
  assert.equal(run.chase(17, 0, 1), '');
  assert.equal(run.combo, 6.5);
  assert.equal(run.goals, 3);
  assert.equal(run.next(), '');
  const next = new RunHighlights();
  assert.equal(next.goals, 0);
  assert.equal(next.combo, 1);
  assert.equal(next.evaded, 0);
  assert.equal(next.bestClean, 0);
});

test('a gap counts only after pressure and three consecutive seconds driving away', () => {
  const run = new RunHighlights();
  assert.equal(run.evade(7, -1, true), false);
  run.evade(0.1, 19, true);
  assert.equal(run.evade(2, 100, true), false);
  assert.equal(run.evade(1, 80, true), false);
  assert.equal(run.evade(2, 120, true), false);
  assert.equal(run.evade(1, -1, false), false);
  assert.equal(run.evade(2, -1, true), false);
  assert.equal(run.evade(1, 85, true), true);
  assert.equal(run.evade(5, 150, true), false);
  assert.equal(run.evaded, 1);
  run.evade(0.5, 12, true);
  run.cancelGap();
  assert.equal(run.evade(4, -1, true), false);
});

test('clean miles break on a hit or a wrong-way turn and keep the longest drive', () => {
  const run = new RunHighlights(), mile = 1609.344;
  assert.equal(run.cruise(mile * 0.5, 0, false), 0);
  assert.equal(run.cruise(0, 0, false), 0);
  assert.equal(run.cruise(mile * 0.5, 0, false), 1);
  assert.equal(run.cruise(0, 1, false), 0);
  assert.equal(run.cleanMiles, 0);
  assert.equal(run.bestClean, 1);
  run.cruise(mile * 0.5, 1, false);
  run.cruise(0, 1, true);
  assert.equal(run.cleanMiles, 0);
  assert.equal(run.cruise(mile * 5, 1, false), 5);
  assert.equal(run.bestClean, 5);
});

test('escape cue uses the continuous gap clock and resets on recapture, cancel and success', () => {
  const run = new RunHighlights();
  assert.equal(run.escapeLeft, 0);
  run.evade(1, 24, true);
  assert.equal(run.escapeLeft, 3);
  run.evade(1.5, 81, true);
  assert.equal(run.escapeLeft, 1.5);
  assert.equal(run.escapeProgress, 0.5);
  run.evade(0.1, 80, true);
  assert.equal(run.escapeProgress, 0);
  assert.equal(run.escapeLeft, 3);
  run.cancelGap();
  assert.equal(run.escapeLeft, 0);
  run.evade(0.5, 20, true);
  assert.equal(run.evade(3, -1, true), true);
  assert.equal(run.escapeLeft, 0);
  assert.equal(run.escapeProgress, 0);
});
