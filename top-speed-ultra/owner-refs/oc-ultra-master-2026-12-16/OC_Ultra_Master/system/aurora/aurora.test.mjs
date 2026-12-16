import assert from 'node:assert/strict';
import test from 'node:test';
import {createAuroraController, SWEEP_MS} from './aurora.mjs';

const input = {nowMs: 0, scene: 'social', quality: 'ultra', competitive: false, reducedMotion: false};
const still = {mode: 1, sweepPhase: -1};
const neutral = {mode: 0, sweepPhase: -1};
const idle = {mode: 2, sweepPhase: -1};

test('one 1.2 second sweep, no loop on a held cue', () => {
  const {frame} = createAuroraController();
  assert.equal(SWEEP_MS, 1200);
  for (const nowMs of [0, 300, 600, 900, 1199, 1200, 4800]) {
    assert.deepEqual(frame({...input, nowMs, cue: 'arrival'}),
      nowMs < 1200 ? {mode: 2, sweepPhase: nowMs / 1200} : idle);
  }
});

test('only explicit safe contexts allow the finish', () => {
  const {frame} = createAuroraController();
  assert.deepEqual(frame(), neutral);
  for (const scene of ['race', 'pursuit', 'competitive', 'unrecognized', undefined]) {
    assert.deepEqual(frame({...input, scene, cue: 'equip'}), neutral);
  }
  for (const competitive of [true, undefined, 0, 'false']) {
    assert.deepEqual(frame({...input, competitive}), neutral);
  }
});

test('still mode prevents all sweeps including on the first frame', () => {
  for (const patch of [{quality: 'low'}, {quality: 'unknown'}, {reducedMotion: true},
    {reducedMotion: undefined}, {nowMs: -1}, {nowMs: NaN}, {nowMs: Infinity}]) {
    const {frame} = createAuroraController();
    assert.deepEqual(frame({...input, cue: 'equip', ...patch}), still);
    assert.deepEqual(frame({...input, cue: 'equip', nowMs: 1}), idle);
  }
});

test('mode switches and stale clocks cancel an existing sweep without replay', () => {
  for (const patch of [{competitive: true}, {scene: 'garage'}, {reducedMotion: true},
    {quality: 'low'}, {nowMs: 99}]) {
    const {frame} = createAuroraController();
    frame({...input, nowMs: 100, cue: 'equip'});
    assert.equal(frame({...input, nowMs: 230, ...patch}).sweepPhase, -1);
    assert.deepEqual(frame({...input, nowMs: 350}), idle);
  }
});

test('only garage previews, social arrivals and equip cues trigger sweeps', () => {
  for (const scene of ['garage', 'social']) {
    for (const cue of ['preview', 'arrival', 'equip', 'purchase', 'idle', undefined]) {
      const {frame} = createAuroraController();
      const yes = cue === 'equip' || cue === (scene === 'garage' ? 'preview' : 'arrival');
      assert.equal(frame({...input, scene, cue, quality: 'hd'}).sweepPhase, yes ? 0 : -1);
    }
  }
});

test('cooldown survives dismissal, cues cannot restart a sweep in progress', () => {
  const {frame, cancel} = createAuroraController();
  frame({...input, cue: 'equip'});
  frame({...input, nowMs: 10});
  assert.equal(frame({...input, nowMs: 600, cue: 'arrival'}).sweepPhase, 0.5);
  cancel();
  assert.deepEqual(frame({...input, nowMs: 700}), idle);
  assert.deepEqual(frame({...input, nowMs: 2500, cue: 'equip'}), idle);
  frame({...input, nowMs: 2600});
  assert.equal(frame({...input, nowMs: 3000, cue: 'equip'}).sweepPhase, 0);
});
