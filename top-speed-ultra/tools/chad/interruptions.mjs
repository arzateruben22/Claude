// node tools/chad/interruptions.mjs [--self-test]
// Release the stick mid-run and go again while Chad is still settling.
// Measure local rotations so that a camera or world turn cannot fake an arm snap.
import assert from 'node:assert/strict';
import {load} from '../../tests/chad-load.mjs';
const {make}=await load();
const joints=['arm','fore','hand'];
const capture=(skeleton)=>joints.map(j=>['L','R'].map(side=>skeleton.getBoneByName(j+side).quaternion.clone()));
function changes(samples,hz){
  return joints.map((_,j)=>{
    let peak=0,at=0;
    for(let i=1;i<samples.length;i++)for(let s=0;s<2;s++){
      const degrees=samples[i][j][s].angleTo(samples[i-1][j][s])*180/Math.PI;
      if(degrees>peak){peak=degrees;at=i/hz}
    }
    return {joint:joints[j],at:+at.toFixed(3),degrees:+peak.toFixed(2),perSecond:Math.round(peak*hz)};
  });
}
function check(rows){
  // 600 degrees/second = 20 degrees per frame at 30 Hz. A sprint drive
  // can be this quick. The wrist should never have to chase that fast.
  for(const r of rows)assert(r.perSecond<(r.joint==='hand'?380:600),r.joint+' discontinuity');
}
for(const hz of [30,60,120]){
  const actor=make('ultra'),root=actor.group;
  const skeleton=root.getObjectByName('Tailoring').skeleton;
  const snapshots=[];
  const steps=hz===30?2:1;
  let tick=0,yaw=0;
  for(const [seconds,speed,turn=0] of [[1,0],[1,1.3],[1,2.7],[1,4.3],[.2,0],[1,4.3],[.4,0],[1,2.7,Math.PI/2],[1,1.3],[1,0]]){
    actor.play(speed?'walk':'idle');
    for(let i=0;i<seconds*hz;i++){
      for(let j=0;j<steps;j++){
        root.userData.previousStep={tick:++tick,x:root.position.x,y:0,z:root.position.z,heading:yaw,walking:speed>0};
        yaw+=turn/(seconds*hz*steps);
        root.rotation.y=yaw;
        root.position.x+=Math.sin(yaw)*speed/(hz*steps);
        root.position.z+=Math.cos(yaw)*speed/(hz*steps);
      }
      actor.update(1/hz);
      snapshots.push(capture(skeleton));
    }
  }
  actor.dispose();
  const rows=changes(snapshots,hz);
  console.log(hz,'Hz',JSON.stringify(rows));
  check(rows);
  if(process.argv.includes('--self-test'))for(const [i,name] of joints.entries()){
    const a=snapshots[hz/2][i][0],q=a.clone();
    a.setFromAxisAngle({x:1,y:0,z:0},Math.PI/2);
    assert.throws(()=>check(changes(snapshots,hz)),new RegExp(name+' discontinuity'));
    a.copy(q);
  }
}
