// node tests/motion-contact.mjs [--break]
// CPU rig fixtures. The hand surfaces are defined at 35 mm from the
// centre of the palm. Chair contact is measured to the lower thigh.
// These measurements cannot certify mesh intersections in a venue.
import assert from 'node:assert/strict';
import {actor,B,Three,cast,G,broken} from './motion-kit.mjs';
const d=1/60, p=new Three.Vector3(), q=p.clone(), aim=p.clone();
const failures=[];
function check(name,dist) {
  const ok=Number.isFinite(dist)&&dist<.02;
  if(!ok)failures.push(name);
  console.log(ok?'PASS':'FAIL',name,(dist*100).toFixed(3),'cm');
}
for(const action of ['handshake','high-five','hug','fist-bump']) {
  let max=0;
  for(const distance of action==='hug'?[.58]:[.58,.74])for(const id of cast){
    const a=actor(id), b=actor(id==='leila-farahani'?'danny-tran':'leila-farahani');
    b.group.position.z=distance;b.group.rotation.y=Math.PI;
    for(let k=0;k<50;k++)b.update(d);
    a.anim.signals.start(action);b.anim.signals.start(action);
    for(let i=1;i<=100;i++){
      a.update(d);b.update(d);
      const t=i*d;
      G.meet(a.sk.bones,b.sk.bones,action,t);
      if(t<.68||t>1.47)continue;
      if(broken&&i===62)b.sk.bones[B.handR].position.x+=.06;
      for(let side=0;side<(action==='hug'?2:1);side++){
        G.handPoint(a.sk.bones,!!side,p);
        G.handPoint(b.sk.bones,action==='hug'?!side:false,q);
        q.z-=.07;
        max=Math.max(max,p.distanceTo(q));
      }
    }
  }
  check(action,max);
}
let chair=0,glass=0,door=0;
for(const id of cast) {
  const a=actor(id),b=a.sk.bones;
  const shoulder=b[B.armR].getWorldPosition(p).y;
  for(let i=0;i<60;i++){
    a.update(d);
    aim.set(-.23,shoulder-.23,.26+.035*Math.sin(i*d*2));
    G.reachPalm(b,false,aim,1);
    glass=Math.max(glass,G.handPoint(b,false,p).distanceTo(aim));
    aim.set(.44,shoulder-.27,.19-.12*Math.sin(i*d*1.7));
    G.reachPalm(b,true,aim,1);
    door=Math.max(door,G.handPoint(b,true,p).distanceTo(aim));
  }
  a.anim.play('sit');
  for(let i=0;i<160;i++)a.update(d);
  for (const joint of [B.thighL,B.thighR]) {
    const floor=b[joint].getWorldPosition(q).y-a.rig.dims.thighR;
    chair=Math.max(chair,Math.abs(floor-.47));
  }
}
check('glass anchor',glass);
check('door handle path',door);
check('chair cushion',chair);
assert.deepEqual(failures,[],'Contacts over 2 cm');
