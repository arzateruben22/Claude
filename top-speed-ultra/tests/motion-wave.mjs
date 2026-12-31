// node tests/motion-wave.mjs [--break]
// In-place waves on the game's actual skeleton. Compare every upper-body
// track to the same standing actor, including the response delay.
import {actor, B, broken, Three, cast} from './motion-kit.mjs';
import assert from 'node:assert/strict';
const names=['small-wave','wave','high-wave','two-fingers','lazy-wave','both-hands','beckon','goodbye'];
const degree=180/Math.PI, dt=1/60;
for(const id of cast) {
  const signatures=new Set();
  let lift=0;
  for(const gesture of names) {
    const a=actor(id), b=actor(id), same=actor(id);
    a.anim.signals.start(gesture); b.anim.signals.start(gesture,broken?0:.52);
    let start=-1,echo=-1,look=-1,tail=0,wrist=0,stroke=0;
    const trace=[];
    function spread(m,j) { return degree*same.sk.bones[j].quaternion.angleTo(m.sk.bones[j].quaternion) }
    const p=new Three.Vector3();
    for(let i=0;i<178;i++) {
      a.update(dt);b.update(dt);same.update(dt);
      const x=spread(a,B.armR),y=spread(b,B.armR),v=spread(a,B.handR);
      if(x>1&&start<0)start=i;
      if(y>1&&echo<0)echo=i;
      if(spread(a,B.neck)>.5&&look<0)look=i;
      if(i%10===0) trace.push(Math.round(x),Math.round(v));
      lift=Math.max(lift,a.sk.bones[B.handR].getWorldPosition(p).y);
      wrist=Math.max(wrist,v);
      stroke=Math.max(stroke,x);
      tail=x;
    }
    assert.ok(start>look && look>=0,'Look before raising '+gesture);
    assert.ok((echo-start)*dt>=.3 && (echo-start)*dt<=.8,'Response timing '+gesture);
    assert.ok(stroke>4 && wrist>3 && tail<.01,'Stroke, release or wrist '+gesture);
    signatures.add(trace.join(','));
  }
  assert.equal(signatures.size,8,'Indistinguishable wave tracks');
  console.log('PASS',id,'distinct',signatures.size,'max wrist height',lift.toFixed(2),'m');
}
