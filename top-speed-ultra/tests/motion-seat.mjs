// node tests/motion-seat.mjs [--break]
// A bench and a high stool at the same yaw and dimensions as the viewer.
// Trace the lower leg centre line where it crosses the cushion during a
// mount and dismount. The character must stop in front of the seat first.
import assert from 'node:assert/strict';
import {actor,cast,B,Three,broken} from './motion-kit.mjs';
const dt=1/60,P=new Three.Vector3(),Q=P.clone();
let fails=0;
for(const kind of ['bench','stool']) {
  const high=kind==='stool',height=high?.78:.47;
  for(const id of cast) {
    const a=actor(id),g=a.group,b=a.sk.bones;
    g.userData.floor=0;
    for(let k=0;k<60;k++)a.update(dt);
    let edge=1,low=0,cushion=0,foot=0,tick=0;
    for(let i=0;i<360;i++){
      if(i===0) {
        g.userData.seatKind=kind;
        g.position.set(0,height-.47,-.55);
        a.anim.play('sit');
      }
      if(i===180) {
        g.userData.seatKind=undefined;
        g.position.set(0,0,0);
        a.anim.play('idle');
      }
      a.update(dt);
      if(broken&&i===148)b[B.root].position.y-=.1;
      for(const right of [false,true]) {
        const thigh=b[right?B.thighR:B.thighL],shin=b[right?B.shinR:B.shinL],shoe=b[right?B.footR:B.footL];
        shin.getWorldPosition(P);shoe.getWorldPosition(Q);
        if(!high&&P.y>Q.y+.01&&Q.y<height&&P.y>height-.07) {
          const u=Math.max(0,Math.min(1,(height-P.y)/(Q.y-P.y)));
          const distance=P.z+u*(Q.z-P.z)+.55-.21;
          if(distance<edge){edge=distance;tick=i}
        }
        if(i>=145&&i<179) {
          const y=thigh.getWorldPosition(P).y-a.rig.dims.thighR;
          cushion=Math.max(cushion,Math.abs(y-height));
          if(high)foot=Math.max(foot,Math.abs(Q.y-a.dims.ankleY-.465));
        }
        low=Math.min(low,Q.y-a.dims.ankleY);
      }
    }
    const ok=(high||edge>=0)&&cushion<.02&&foot<.02&&low>-.01;
    if(!ok)fails++;
    console.log(ok?'PASS':'FAIL',kind,id,'cm threshold',high?'n/a':(100*edge).toFixed(1),'at',tick,'floor',(100*low).toFixed(2),'seat',(100*cushion).toFixed(2),'tread',(100*foot).toFixed(2));
  }
}
assert.equal(fails,0,'Foot, seat or shin clearance');
