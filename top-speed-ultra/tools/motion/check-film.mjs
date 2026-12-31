// node tools/motion/check-film.mjs tests/out/motion/clean-studio audit
// Verify the complete resume history, metadata and video headers before changing animation.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
const [site = 'tests/out/motion/clean-studio', tag = 'audit'] = process.argv.slice(2);
const dir = join('tests/out/motion', tag);
const hash = createHash('sha256').update(readFileSync(join(site, 'index.html'))).digest('hex');
const read = file => JSON.parse(readFileSync(join(dir, file), 'utf8'));
const { history, siteHash } = read('all-actions.json');
const cast = ['mateo-reyes', 'luna', 'danny-tran', 'chad', 'kate-morgan', 'marcus-bell'];
const cuts = new Set();
let frames = 0;
assert.equal(siteHash, hash);
assert.equal(history.length, 192);
for (const [index, shot] of history.entries()) {
  const { frames: recorded, ...settings } = shot;
  const { who, move, fps, duration, width } = settings;
  assert.equal(index, settings.index);
  assert.equal(cast[index % 6], who);
  assert.equal(history[index - index % 6].move, move);
  assert.match(move, /^[a-z-]+$/);
  assert.equal(settings.siteHash, hash);
  const base = 'clips/' + who + '-' + move;
  assert.deepEqual(read(base + '.json'), settings);
  cuts.add("file '" + base + ".mp4'\n");
  const file = join(dir, base + '.mp4');
  const [stream] = JSON.parse(execFileSync('ffprobe', ['-v','error','-select_streams','v:0',
    '-show_entries','stream=width,height,nb_frames,r_frame_rate','-of','json',file])).streams;
  const n = Math.round(fps * duration);
  assert.equal(Number(stream.nb_frames), n, file);
  if (recorded !== undefined) assert.equal(n, recorded);
  assert.equal(stream.r_frame_rate, fps + '/1');
  assert.equal(stream.width, width * 2 + 220);
  assert.equal(stream.height, Math.round(width * 4 / 3) + 76);
  frames += n;
}
assert.equal(cuts.size, history.length);
writeFileSync(join(dir, 'slow-list.txt'), [...cuts].join(''));
execFileSync('ffmpeg', ['-loglevel','error','-threads','1','-itsscale','4','-f','concat',
  '-safe','1','-i',join(dir, 'slow-list.txt'),'-c:v','copy','-an','-movflags','faststart',
  '-y',join(dir, 'quarter-review.mp4')]);
console.log(hash, cuts.size, 'takes', frames, 'frames');
