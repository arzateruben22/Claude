// node tests/motion-joints.mjs [--break]
// Measure local angular velocity and its vector change, so a reversal at
// constant speed still counts. A negative control folds the right knee back.
import assert from 'node:assert/strict';
import { actor, cast, B, BONES, broken, Three } from './motion-kit.mjs';
const deg=180/Math.PI;
const scenarios = ['idle','walk','turn','side','back','corner','jog'];
const rows=[];
for(const scenario of scenarios){
  let fast=0,sudden=0,kneeMin=180,kneeMax=-180,elbowMin=180,elbowMax=-180,peak='',change='';
  for(const who of cast){
    const a=actor(who), {group,sk,anim}=a, dt=1/60;
    const last=sk.bones.map(b=>b.quaternion.clone()), dq=new Three.Quaternion();
    const velocity=sk.bones.map(()=>new Three.Vector3()), omega=new Three.Vector3();
    for(let tick=0;tick<240;tick++) {
      const t=tick*dt;
      const v=scenario==='idle'||scenario==='turn'?0:(scenario==='jog'?2.7:1.25)*Math.max(0,Math.min(1,(t-.3)*3,(3.3-t)*4));
      const theta=scenario==='corner'?Math.max(0,Math.min(Math.PI/2,3*(t-1.2))):scenario==='turn'?Math.max(0,Math.min(2.4,2.8*(t-.5))):0;
      group.rotation.y=theta;
      group.position.x+=dt*v*(scenario==='side'?1:Math.sin(theta));
      group.position.z+=dt*v*(scenario==='side'?0:scenario==='back'?-1:Math.cos(theta));
      anim.play(v?'walk':'idle');
      a.update(dt);
      if(broken && tick===42) sk.bones[B.shinR].rotation.x=-.55;
      for(let i=0;i<BONES.length;i++) {
        const q=sk.bones[i].quaternion;
        assert(Math.abs(q.lengthSq()-1)<1e-5,'Invalid rotation '+BONES[i]);
        if(i===B.shinL||i===B.shinR){
          const k=2*Math.atan2(q.x*Math.sign(q.w),Math.abs(q.w))*deg;
          kneeMin=Math.min(kneeMin,k); kneeMax=Math.max(kneeMax,k);
        }
        if(i===B.foreL||i===B.foreR){
          const k=-2*Math.atan2(q.x*Math.sign(q.w),Math.abs(q.w))*deg;
          elbowMin=Math.min(elbowMin,k); elbowMax=Math.max(elbowMax,k);
        }
        dq.copy(last[i]).invert().multiply(q);
        const norm=Math.hypot(dq.x,dq.y,dq.z);
        omega.set(dq.x,dq.y,dq.z).multiplyScalar(norm<1e-8 ? 0 : Math.sign(dq.w)*2*Math.atan2(norm,Math.abs(dq.w))*deg/(norm*dt));
        if(omega.length()>fast){fast=omega.length();peak=[who,BONES[i],tick].join('/')}
        const accel=omega.distanceTo(velocity[i])/dt;
        if(tick>0 && accel>sudden){sudden=accel;change=[who,BONES[i],tick].join('/')}
        velocity[i].copy(omega);last[i].copy(q);
      }
    }
  }
  // Project review limits for these locomotion drills, not a medical range.
  const ok=kneeMin>=-1 && kneeMax<=145 && elbowMin>=-1 && elbowMax<=150 && fast<1100 && sudden<40000;
  rows.push({scenario,ok});
  console.log(ok?'PASS':'FAIL',scenario,'knee',kneeMin.toFixed(1),kneeMax.toFixed(1),'elbow',elbowMin.toFixed(1),elbowMax.toFixed(1),'speed',Math.round(fast),peak,'change',Math.round(sudden),change);
}
assert.deepEqual(rows.filter(r=>!r.ok),[],'Joint excursion or snap');
