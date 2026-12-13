// Check that all four menu pairs use the same road, camera and ready car cards.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const matched = {};
for (const shape of ['portrait', 'landscape']) {
  for (const theme of ['dark', 'light']) {
    const view = 'home-' + shape + '-' + theme;
    const read = tag => JSON.parse(readFileSync('tests/out/second/fixed-' + tag + '-' + view + '-pose.json'));
    const before = read('before');
    assert.equal(before.road, 'I-405 North', view);
    assert.equal(before.fov, 76, view);
    assert.deepEqual(before.ready, ['1', '1', '1'], view);
    assert.deepEqual(read('after'), before, view);
    matched[view] = before;
  }
}
console.log(JSON.stringify(matched, null, 2));
