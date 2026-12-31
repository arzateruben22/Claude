// node tests/motion-react.mjs [--break]
// Covering the head in rain must leave both planted legs and the other
// arm's ability to hold a drink intact. Passing a doorway releases the
// hand smoothly while the person keeps moving.
import assert from 'node:assert/strict';
import {actor, B, Three, cast, broken} from './motion-kit.mjs';
const P=new Three.Vector3(),Q=P.clone();
for(const id of cast){
  const a=actor(id),b=actor(id);
  const arm=B.armL;
  a.anim.play('walk');b.anim.play('walk');
  let peak=0,leg=0,tail=0,speed=0;
  const last=a.sk.bones[arm].quaternion.clone();
  for(let i=0;i<234;i++){
    a.group.userData.raining=!broken&&i>=20&&i<137;
    a.group.position.z=b.group.position.z=i*1.39/60;
    a.update(1/60);b.update(1/60);
    a.sk.bones[B.footR].getWorldPosition(P);
    b.sk.bones[B.footR].getWorldPosition(Q);
    leg=Math.max(leg,P.distanceTo(Q));
    const q=a.sk.bones[arm].quaternion;
    tail=q.angleTo(b.sk.bones[arm].quaternion);
    peak=Math.max(peak,tail);speed=Math.max(speed,last.angleTo(q)*60);
    last.copy(q);
  }
  console.log(id,'rain arm degrees',Math.round(peak*180/Math.PI),'peak speed',Math.round(speed*180/Math.PI),'sole delta',leg.toFixed(4),'residual',tail.toFixed(5));
  assert(peak>1&&tail<.001&&leg<.001&&speed<18,'Weather reaction failed '+id);
}
