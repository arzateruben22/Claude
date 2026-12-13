// Compare the actual single-file game, including all folded lazy chunks.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const paths = process.argv.slice(2);
assert.equal(paths.length,3,'Pass baseline, opt-in and default top-speed-ultra.html files');
const checks = paths.map((path,i)=>{
  const data = readFileSync(path);
  const markers = {
    offline:data.includes('Club runs are offline.'),
    testControl:data.includes('Join private room'),
    fixture:data.includes('__clubFixture'),
    route:data.includes('/__club/'),
    testChunk:data.includes('PrivateClub-'),
  };
  assert.equal(markers.offline,true);
  for (const key of ['testControl','fixture','route','testChunk'])
    assert.equal(markers[key],i===1,key+' in '+path);
  return { build:['before','test','default'][i],bytes:data.length,
    sha256:createHash('sha256').update(data).digest('hex'), ...markers };
});
console.log(JSON.stringify(checks,null,2));
