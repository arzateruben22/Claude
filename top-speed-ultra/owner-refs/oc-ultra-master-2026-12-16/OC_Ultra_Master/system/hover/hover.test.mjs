import test from 'node:test';
import assert from 'node:assert/strict';
import {hoverPose, REVEAL_MS} from './hover.mjs';

const preview = {scene:'private-garage', camera:'preview', enabled:true, parked:true,
  clearanceOK:true, competitive:false, doorsSafe:true, reducedMotion:false, skip:false,
  elapsedMs:420};
const arrival = {...preview, scene:'social', camera:'third-person', equipped:true, consented:true};
const road = {...arrival, scene:'free-roam', parked:false, clearRoad:true};
const base = {shell:false, liftM:0, noseUpRad:0};
const rest = {shell:true, liftM:0.16, noseUpRad:0};

test('One bounded lift and pitch correction, then a stationary shell', () => {
  const sample = elapsedMs => hoverPose({...preview, elapsedMs});
  assert.deepEqual(sample(0), {...base, shell:true});
  assert.ok(sample(350).noseUpRad > 0 && sample(1050).noseUpRad < 0);
  assert.equal(sample(910).liftM, 0.18);
  for(let i=0; i<=REVEAL_MS; i++) {
    const p = sample(i);
    assert.ok(p.liftM >= 0 && p.liftM <= 0.18 && Math.abs(p.noseUpRad) < 0.017);
  }
  assert.deepEqual(sample(REVEAL_MS), rest);
  assert.deepEqual(sample(10000), rest);
  assert.deepEqual(hoverPose(arrival), hoverPose(preview));
});
test('A clear road, reduced motion and a skipped reveal use fixed poses', () => {
  assert.deepEqual(hoverPose(road),rest);
  for(const view of [preview, arrival]) {
    assert.deepEqual(hoverPose({...view, reducedMotion:true}), rest);
    assert.deepEqual(hoverPose({...view, skip:true}), rest);
  }
});
test('Door use, first person, competition and missing approvals fall back immediately', () => {
  for(const v of [preview,arrival,road]) {
    for(const patch of [{doorsSafe:false}, {competitive:true}, {camera:'first-person'},
        {clearanceOK:false}, {scene:'pursuit'}, {enabled:false}, {scene:'race'}])
      assert.deepEqual(hoverPose({...v,...patch}),base);
  }
  for(const v of [null, {}, {...arrival,consented:false}, {...arrival,parked:false},
      {...road,clearRoad:false}, {...road,equipped:false}, {...preview,elapsedMs:NaN}])
    assert.deepEqual(hoverPose(v),base);
  for(const key of Object.keys(preview)) assert.deepEqual(hoverPose({...preview,[key]:undefined}),base);
});
