// node tests/motion-rate.mjs [--break]
// Compare poses at the same presentation times. Fault doubles one clock.
import assert from 'node:assert/strict';
import { actor, broken, cast } from './motion-kit.mjs';
function sample(id,hz) {
  const p=actor(id), samples=[];
  const dt=broken && hz===120 ? 2/hz : 1/hz;
  for (let i=1;i<=hz*25;i++) {
    p.update(dt);
    if(i%(hz/30)===0) samples.push({root:p.sk.root.position.clone(),q:p.sk.bones.map(b=>b.quaternion.clone())});
  }
  return samples;
}
let shift=0,turn=0,n=0;
for(const id of cast) {
  const base=sample(id,60);
  for(const rate of [30,120]){
    const other=sample(id,rate);
    for(let k=0;k<base.length;k++){
      shift=Math.max(shift,base[k].root.distanceTo(other[k].root));
      for(let i=0;i<base[k].q.length;i++){
        turn=Math.max(turn,base[k].q[i].angleTo(other[k].q[i]));
        n++;
      }
    }
  }
}
console.log('Standing comparisons:', n, 'max displacement mm', (1000*shift).toFixed(4),'max angle deg',(180*turn/Math.PI).toFixed(4));
assert(shift<.001 && turn<Math.PI/180,'Posture depends on refresh rate');
