// node tests/motion-style.mjs [--break]
import {G,broken,cast} from './motion-kit.mjs';
import assert from 'node:assert/strict';
const seen=new Set(),aim=new Set();
for(const name of G.NAME_INFO.keys()){
  const a='guest:'+name+':147:lot:';
  const b='guest:'+(broken?'Duplicate':name)+':99722:bar:formal';
  const first=G.strideStyle(a,10),next=G.strideStyle(b,115);
  assert.deepEqual(first,next,'Outfit or venue changed '+name);
  assert.equal(G.regularSeed(a,5),G.regularSeed(b,301));
  seen.add(JSON.stringify(first));
}
for(const id of [...cast,'luna','vega','vinnie'])aim.add(JSON.stringify(G.strideStyle(id,17)));
assert.equal(seen.size,G.NAME_INFO.size);
assert.equal(aim.size,cast.length+3);
console.log('PASS',seen.size,'consistent regulars across venues and outfits,',aim.size,'distinct fixed profiles');
