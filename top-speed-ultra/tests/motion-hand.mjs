// node tests/motion-hand.mjs [--break]
// Check the actual palm positions in the actor's local frame. A gesture
// should read correctly even if the actor turns away from the camera.
import assert from 'node:assert/strict';
import {actor,B,Three,cast,G,broken} from './motion-kit.mjs';
const p=new Three.Vector3(),q=p.clone(),z=p.clone(),d=1/60;
const modes=['facepalm','photo','selfie','watch','sleeve','fold','pockets'];
let missed=0;
for(const action of modes) {
  let misses=0,worstFling=0;
  for(const id of cast){
    const a=actor(id),b=a.sk.bones,r=a.rig;
    a.group.rotation.y=.51;
    for(let i=0;i<50;i++)a.update(d);
    a.anim.signals.start(action);
    for(let i=0;i<130;i++){
      a.update(d);
      if(broken&&i===61)b[B.handR].position.z+=.5;
      const bone=b[action==='facepalm'?B.head:action==='pockets'?B.hips:action==='photo'||action==='selfie'?B.neck:B.chest];
      bone.worldToLocal(G.handPoint(b,false,p));
      bone.worldToLocal(G.handPoint(b,true,q));
      if(i)worstFling=Math.max(worstFling,z.distanceTo(p)*60);
      z.copy(p);
      if(i<55||i>87)continue;
      let ok=false;
      switch(action) {
        case 'facepalm': ok=p.x>-.18&&p.x<.02&&p.y>.045&&p.z>.11; break;
        case 'photo': ok=p.z>.21&&q.z>.21&&q.x-p.x<.33&&q.x>p.x+.08;break;
        case 'selfie': ok=p.z>.30&&p.y>.01&&p.x<-.05;break;
        case 'watch': ok=q.z>.14&&Math.abs(q.x)<.155;break;
        case 'sleeve': ok=q.z>.14&&q.distanceTo(p)<.20;break;
        case 'fold': ok=p.x>.01&&q.x<-.01&&q.y>p.y+.07;break;
        case 'pockets': ok=p.x<0&&q.x>0&&p.y<r.H*.12&&q.y<r.H*.12;break;
      }
      if(!ok)misses++;
    }
  }
  console.log(!misses && worstFling<6?'PASS':'FAIL',action,'misses',misses,'peak',worstFling.toFixed(2),'m/s');
  missed+=misses+Number(worstFling>=6);
}
assert.equal(missed,0,'Hand missed the pose or snapped');
