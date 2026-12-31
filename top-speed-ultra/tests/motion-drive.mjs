// node tests/motion-drive.mjs [--break]
// Compare steady arm shape across measured paces, then run long enough for
// the hands to reach the belt, breathe and return, on all seven local rigs.
import assert from 'node:assert/strict';
import {actor, cast, B, broken, Three} from './motion-kit.mjs';
const fails=[];
const tick=1/60;
for (const id of cast) {
  const a=actor(id),{group,sk,rig,anim}=a,b=sk.bones;
  const v=new Three.Vector3(),w=v.clone();
  const elbow=[], swing=[];
  let far=0, w0=0, w1=0;
  function step(speed) {
    group.position.z += tick*speed;
    anim.play(speed>.1?'walk':'idle');
    a.update(tick);
  }
  for (const speed of [2.3,3,4.3]){
    let n=0,angle=0,x=-100,y=100;
    for (let i=0;i<180;i++) {
      step(speed);
      if (i<60) continue;
      angle-=b[B.foreL].rotation.x*180/Math.PI;
      n++;
      x=Math.max(x,b[B.armL].rotation.x);
      y=Math.min(y,b[B.armL].rotation.x);
    }
    elbow.push(angle/n);
    swing.push((x-y)*180/Math.PI);
  }
  for(let i=0;i<30;i++)step(4.3*(1-i/30));
  for(let i=0;i<720;i++) {
    step(0);
    if(i===70) {
      w0=anim.winded;
      if(broken)b[B.handL].position.x+=.045;
      for (const l of [true,false]){
        w.set((l?1:-1)*(rig.dims.hipHalf+.058*rig.s),(id==='chad'?.066:.228)*rig.s,-.014*rig.s);
        b[B.hips].localToWorld(w);
        far=Math.max(far,b[l?B.handL:B.handR].getWorldPosition(v).distanceTo(w));
      }
    }
    w1=anim.winded;
  }
  const good=elbow[0]<elbow[1]-3&&elbow[1]<elbow[2]-1&&swing[0]<swing[1]&&swing[1]<swing[2]&&far<.02&&w0>.6&&w1<.02;
  console.log(good?'PASS':'FAIL',id,'elbow',elbow.map(Math.round),'drive',swing.map(Math.round),'belt cm',(far*100).toFixed(2),'breath',w0.toFixed(3),w1.toFixed(3));
  if(!good)fails.push(id);
}
assert.deepEqual(fails,[],'Running shape or recovery');
