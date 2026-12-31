// node tests/city-v2-alignment.mjs
import assert from 'node:assert/strict';
import {selectPose} from '../tools/city-v2/align.mjs';
const pose={x:1,z:60,heading:1.27,lane:2,right:.48,cam:'chase'};
const a={...pose,name:'harbor-01-golden-ultra-wide',lookYaw:-.48,hash:'simulated control',quality:'ultra'};
const drift={...a,z:61.3};
assert.equal(selectPose(a,drift,pose),a);
assert.equal(selectPose(drift,a,pose),a);
assert.throws(()=>selectPose(drift,undefined,pose),/mismatched z/);
for(const error of [{x:.988},{z:60.011},{heading:1.272},{lane:0},{lookYaw:.48},{cam:'cockpit'},
  {name:'a'},{hash:'different build'},{quality:'retro'},{right:0},{s:3},{time:'night'}]){
  assert.throws(()=>selectPose(drift,{...a,...error},pose),assert.AssertionError);
}
console.log('Station selection checks passed');
