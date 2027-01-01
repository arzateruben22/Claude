// node tools/chad/braking.mjs [--self-test]
// Approach the same deceleration at several different points in the stride.
// World ankles detect steps snapping forward. Local hips exclude input motion.
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {load} from '../../tests/chad-load.mjs';
const {make}=await load();
function measure(hz,seq){
  const feet=['L','R'];
  let ankle=0,hip=0,settle=0;
  for(let i=1;i<seq.length;i++){
    const a=seq[i],b=seq[i-1];
    for(const k of feet){
      const speed=a[k].distanceTo(b[k])*hz;
      if(i>=.4*hz)ankle=Math.max(ankle,speed);
      if(i>1.4*hz)settle=Math.max(settle,speed);
    }
    if(i>=2){
      const v=a.hip.clone().sub(b.hip),w=b.hip.clone().sub(seq[i-2].hip);
      hip=Math.max(hip,v.distanceTo(w)*hz*hz);
    }
  }
  return {ankle,hip,settle};
}
const check=m=>{
  assert(m.ankle<7,'Ankle jumped at the end of the stop');
  assert(m.hip<30,'Hips snapped out of the last step');
  assert(m.settle<.12,'Ankle continued moving after settling');
};
for(const hz of [30,60,120]){
  let faults=false;
  for(const offset of [0,4,8,12,16]){
    const actor=make('ultra'),root=actor.group;
    const sk=root.getObjectByName('Tailoring').skeleton;
    const tick=speed=>{root.position.z+=speed/hz;actor.update(1/hz)};
    actor.play('idle');for(let i=0;i<hz;i++)tick(0);actor.play('walk');
    // Match the measured acceleration and cruising windows in stride-check.
    let previous=0;
    for(const speed of [1.3,2.7,4]){
      for(let i=1;i<=hz;i++)tick(previous+(speed-previous)*i/hz);
      for(let i=0;i<7*hz;i++)tick(speed);
      previous=speed;
    }
    for(let i=0;i<offset*hz/60;i++)tick(4);
    const seq=[];
    const save=()=>{
      root.updateMatrixWorld(true);
      const point=name=>new Vector3().setFromMatrixPosition(sk.getBoneByName(name).matrixWorld);
      seq.push({L:point('footL'),R:point('footR'),hip:point('hips').sub(root.position)});
    };
    save();
    for(let i=1;i<=.6*hz;i++){tick(4*(1-i/(.6*hz)));save()}
    actor.play('idle');
    for(let i=0;i<hz;i++){tick(0);save()}
    actor.dispose();
    const m=measure(hz,seq);
    console.log(hz,'Hz, offset',offset,'ticks at 60 Hz, peak late ankle m/s',m.ankle.toFixed(2),
      'peak relative hip m/s²',m.hip.toFixed(2),'final ankle m/s',m.settle.toFixed(3));
    check(m);
    if(!faults&&process.argv.includes('--self-test')){
      for(const [i,side,axis,amount,reason] of [
        [Math.floor(.55*hz),'R','z',.32,/Ankle jumped/],
        [Math.floor(.4*hz),'hip','y',.065,/Hips snapped/],
        [seq.length-1,'L','x',.025,/continued moving/],
      ]){
        seq[i][side][axis]+=amount;
        assert.throws(()=>check(measure(hz,seq)),reason);
        seq[i][side][axis]-=amount;
      }
      faults=true;
      console.log(hz,'Hz detected ankle snap, hip rebound and residual motion');
    }
  }
}
