// node tests/venue-compare.mjs <before-run> <after-run> [diamond|vv]
// Reads paired results saved by tests/venue-moving.mjs. No browser or game build required.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const [a, b, only] = process.argv.slice(2);
assert(a && b && a !== b && [a, b].every(s => /^[-A-Za-z0-9_]+$/.test(s)));
assert(!only || ['diamond', 'vv'].includes(only));
const read = (tag, name) => JSON.parse(readFileSync(resolve('tests/out/r5/measured', tag, name + '.json'), 'utf8'));
const mean = (list, key) => list.reduce((n, f) => n + f[key], 0) / list.length;
const peak = list => Math.max(...list.map(f => f.peak));

for (const name of only ? [only] : ['diamond', 'vv']) {
  const runs = [read(a, name), read(b, name)];
  const spots = name === 'diamond' ? ['patio', 'hall'] : ['door'];
  for (const run of runs) assert.equal(run.length, spots.length * 12);
  for (const w of [375, 1440]) {
    const all = [[], []];
    for (const q of ['low', 'hd', 'ultra']) for (const hour of [17, 21]) {
      const group = [[], []];
      for (const spot of spots) {
        const key = [name, spot, q, w, hour].join('-');
        const [before, after] = runs.map((run, i) => {
          const row = run.find(r => r.key === key);
          assert(row, key);
          assert.equal(row.frames.length, 2, key);
          assert.notDeepEqual(row.frames[0].pos, row.frames[1].pos, key);
          all[i].push(...row.frames);
          group[i].push(...row.frames);
          return row;
        });
        assert.deepEqual(after.cam, before.cam, key);
        for (const [i, f] of after.frames.entries()) {
          const old = before.frames[i];
          assert.deepEqual(f.pos, old.pos, key);
          assert.equal(f.people, old.people, key);
          assert.equal(f.quality, old.quality, key);
          if (q === 'hd') assert(f.calls <= old.calls, key + ' HD draws ' + old.calls + ' to ' + f.calls);
        }
      }
      console.log(name, w, q, hour, ...group.map(frames =>
        [mean(frames, 'calls').toFixed(2), mean(frames, 'tris').toFixed(1), peak(frames) + ' MiB'].join(' / ')));
    }
    if (w === 375) assert(peak(all[1]) <= peak(all[0]), name + ' phone peak rose');
    console.log('PASS', name, w, all[0].length, 'frames, peaks in MiB', ...all.map(peak));
  }
}
