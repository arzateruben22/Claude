// node tests/motion-wave.mjs [--break]
// In-place waves on the game's actual skeleton. Compare every upper-body
// track to the same standing actor, including the response delay.
import {actor, B, broken, Three, cast, G} from './motion-kit.mjs';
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

// Interrupt a gesture at the end of its rise. The first step should remain
// available. A brief nudge must not strand the arm halfway through release.
for(const hz of [30,60,120]) {
  const tick=1/hz;
  let peak=0,lag=0,frame='';
  for(let i=0;i<G.signals.length;i++) {
    const a=actor(cast[i%cast.length]);
    a.anim.signals.start(G.signals[i]);
    const before=a.sk.bones[B.armR].quaternion.clone();
    let start=-1,end=-1;
    for(let j=0;j<hz*1.4;j++) {
      if(j===Math.round(hz*.74))start=j;
      if(start>=0&&j-start<Math.ceil(.088*hz)) {
        a.anim.play('walk');
        a.group.position.z+=1.25*tick;
      } else if(start>=0)a.anim.play('idle');
      a.update(tick);
      const q=a.sk.bones[B.armR].quaternion;
      const speed=degree*before.angleTo(q)/tick;
      if(speed>peak){peak=speed;frame=G.signals[i]+' tick '+j}
      before.copy(q);
      if(start>=0&&end===-1&&!a.anim.signals.name)end=j;
    }
    assert(end>=start,'Stuck gesture '+G.signals[i]);
    lag=Math.max(lag,(end-start)/hz);
  }
  console.log('Interrupted gestures',hz,'Hz',Math.round(peak),frame,'deg/s, release',lag.toFixed(3),'s');
  assert(peak<1100&&lag<=.32,'Arm snap or late release');
}
