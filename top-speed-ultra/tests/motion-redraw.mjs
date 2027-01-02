// node tests/motion-redraw.mjs [--break]
// The venue applies a blend *after* posing the player's body. A second
// draw of one tick must start at the clean pose, even during a pause.
import assert from 'node:assert/strict';
import {actor,B,cast,G,Three,broken} from './motion-kit.mjs';
const grid={height:()=>0};
const axis=new Three.Vector3(),q=new Three.Quaternion();
const moved=[];
for(const id of cast){
  const p=actor(id),b=p.sk.bones;
  p.options=G.castPerson(id);
  const clock=new G.Player({},grid,()=>false).previousStep;
  p.group.userData.previousStep=clock;
  const apply=()=>G.holdArm(p,'R',.47,q,axis,0,b[B.armR],b[B.foreR],b[B.handR]);
  let peak=0,shift=0,angle=0;
  const point=axis.clone(),original=axis.clone();
  for(let i=0;i<=65;i++){
    clock.tick=i;
    clock.walking=i>12;
    clock.x=clock.y=0; clock.z=p.group.position.z;
    if(clock.walking)p.group.position.z+=.023;
    p.anim.play(clock.walking?'walk':'idle');
    p.update(i?1/60:0);
    apply();
    b[B.handR].getWorldPosition(original);
    const arm=b[B.foreR].quaternion.clone();
    for(const dt of [1/120,0,0]){
      p.update(dt);
      apply();
      if(broken)apply();
      b[B.handR].getWorldPosition(point);
      shift=Math.max(shift,point.distanceTo(original));
      angle=Math.max(angle,arm.angleTo(b[B.foreR].quaternion));
    }
    peak=Math.max(peak,angle*180/Math.PI);
  }
  console.log(id,'duplicate palm shift mm',(shift*1000).toFixed(4),'elbow degrees',peak.toFixed(4));
  if(!(shift<.0001&&peak<.01))moved.push(id);
}
assert.deepEqual(moved,[],'A duplicate draw reapplied an arm blend');
