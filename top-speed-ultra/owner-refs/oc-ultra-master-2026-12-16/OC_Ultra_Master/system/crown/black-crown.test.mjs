import test from 'node:test';
import assert from 'node:assert/strict';
import { crownPose, CLEARANCE, REVEAL_MS } from './black-crown.mjs';

const base = {
  scene: 'social', camera: 'third-person', equipped: true, enabled: true,
  competitive: false, labelsClear: true, heightAvailable: CLEARANCE.height,
  radiusAvailable: CLEARANCE.radius, reducedMotion: false, cue: 'arrival'
};
const frame = (elapsedMs, args) => crownPose({ ...base, elapsedMs, ...args });
const settled = frame(REVEAL_MS);

test('Four distinct quarters approach the same origin without vertical motion', () => {
  const first = frame(0);
  assert.equal(first.plates.length, 4);
  assert.deepEqual(first.plates.map(p => p.yaw), [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2]);
  let prior = Infinity;
  for (let ms = 0; ms <= 840; ms += 10) {
    const pose = frame(ms);
    assert.equal(pose.glint, 0);
    const spread = pose.plates[0].offset[2];
    assert.ok(spread >= 0 && spread <= prior);
    for (const { offset: [x,y,z], radius } of pose.plates) {
      assert.equal(y, 0.09);
      assert.ok(Math.abs(Math.hypot(x,z) - spread) < 1e-12);
      assert.ok(Math.hypot(x,z) + radius <= CLEARANCE.radius);
    }
    prior = spread;
  }
  assert.equal(prior, 0);
});

test('One glint after assembly, then a stable 1.2 second endpoint', () => {
  assert.equal(REVEAL_MS, 1200);
  assert.ok(frame(1020).glint > 0.31);
  assert.equal(settled.glint, 0);
  for (let ms = 841; ms <= 1200; ms++) {
    assert.deepEqual(frame(ms).plates, settled.plates);
    const change = frame(ms).glint - frame(ms - 1).glint;
    assert.ok(ms <= 1020 ? change >= 0 : change <= 0);
  }
  assert.deepEqual(frame(9000), settled);
});

test('No cue, bad timing, skipped reveal or reduced motion keeps a fixed crown', () => {
  for (const v of [undefined, -1, NaN, Infinity]) assert.deepEqual(frame(v), settled);
  for (const v of [true, undefined]) assert.deepEqual(frame(0, { reducedMotion: v }), settled);
  assert.deepEqual(frame(0, { cue: 'reveal' }), settled);
  assert.deepEqual(frame(0, { cue: 'skip' }), settled);
  assert.deepEqual(frame(0, { scene: 'wardrobe', camera: 'preview', cue: 'reveal' }), frame(0));
});

test('Unsafe contexts and missing required fields remove only the floating effect', () => {
  const hidden = { visible: false, glint: 0, plates: [] };
  for (const x of [null, {}, undefined]) assert.deepEqual(crownPose(x), hidden);
  for (const args of [
    {competitive:true}, {camera:'first-person'}, {camera:'unknown'}, {camera:'preview'},
    {scene:'pursuit'}, {scene:'race'}, {scene:'unknown'}, {labelsClear:false},
    {enabled:false}, {equipped:false}, {heightAvailable:0.3}, {radiusAvailable:0.56},
    {heightAvailable:Infinity}, {radiusAvailable:NaN}
  ]) assert.deepEqual(frame(0,args),hidden);
  for (const key of Object.keys(base).filter(k => k !== 'cue' && k !== 'reducedMotion'))
    assert.deepEqual(frame(0,{[key]:undefined}),hidden);
});
