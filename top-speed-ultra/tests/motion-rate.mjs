// node tests/motion-rate.mjs [--break]
// Compare poses at the same presentation times. Fault doubles one clock.
import assert from 'node:assert/strict';
import { actor, broken, cast, G, BONES } from './motion-kit.mjs';
function sample(id,hz) {
  const p=actor(id), samples=[];
  const dt=broken && hz===120 ? 2/hz : 1/hz;
  for (let i=1;i<=hz*25;i++) {
    p.update(dt);
    if(i%(hz/30)===0) samples.push({root:p.sk.root.position.clone(),q:p.sk.bones.map(b=>b.quaternion.clone())});
  }
  return samples;
}
let shift=0,turn=0,n=0;
for(const id of cast) {
  const base=sample(id,60);
  for(const rate of [30,120]){
    const other=sample(id,rate);
    for(let k=0;k<base.length;k++){
      shift=Math.max(shift,base[k].root.distanceTo(other[k].root));
      for(let i=0;i<base[k].q.length;i++){
        turn=Math.max(turn,base[k].q[i].angleTo(other[k].q[i]));
        n++;
      }
    }
  }
}
console.log('Standing comparisons:', n, 'max displacement mm', (1000*shift).toFixed(4),'max angle deg',(180*turn/Math.PI).toFixed(4));
assert(shift<.001 && turn<Math.PI/180,'Posture depends on refresh rate');

// Replay the outdoor stick at the simulation clock and compare poses
// every 1/30 s during the launch and full stride.
const grid={
  x0:-100,z0:-100,nx:400,nz:400,region:new Uint8Array(160000).fill(1),
  ix:x=>Math.floor((x+100)*2),iz:z=>Math.floor((z+100)*2),
  height:()=>0,isFree:()=>true,nearestFree:(x,z)=>[x,z],
  path:(x,z,X,Z)=>[[x,z],[X,Z]]
};
const set={query:()=>[],clearance:()=>9,ray:()=>1};
const run={x:0,y:1,run:true};
function drive(id,hz,turn) {
  const p=actor(id), player=new G.Player(set,grid,()=>false);
  player.place(0,0);
  let acc=0,tick=0;
  const stick={x:0,y:0,run:false};
  p.group.userData.previousStep=player.previousStep;
  const out=[];
  for(let i=1;i<=hz*(turn?6:2);i++){
    acc+=1/hz;
    while(acc>=G.STEP-1e-8){
      // Change speed midway through a corner. At tick 215 the stick
      // restarts on the second of two steps in a 30 Hz draw.
      const pause=tick<22 || (tick>=195&&tick<215) || tick>=312;
      const yaw=Math.max(0,Math.min(Math.PI*.5,(tick-82)*.04));
      stick.x=pause?0:Math.sin(yaw);
      stick.y=pause?0:Math.cos(yaw);
      stick.run=tick>=91&&tick<259;
      player.step(turn?stick:run);
      tick++;acc-=G.STEP;
    }
    p.group.position.set(player.x,player.y,player.z);
    p.group.rotation.y=player.heading;
    p.anim.play(player.speed>.15?'walk':'idle');
    p.update(1/hz);
    // Freeze during a turn and again at full speed. Only the alternate
    // renders see these extra draws. Their clocks and contacts must still
    // agree with the uninterrupted 60 Hz drive before and after resuming.
    if(turn&&hz!==60&&(i===2*hz||i===4*hz)){
      for(let paused=0;paused<12;paused++)p.update(0);
    }
    if(i%(hz/30)===0)out.push({q:p.sk.bones.map(b=>b.quaternion.clone()),root:p.sk.root.position.clone()});
  }
  return out;
}
for(const turn of [false,true])for(const id of cast){
 const ref=drive(id,60,turn);
 for(const hz of [30,120]) {
  let peak=0,mm=0,at=[];
  const trial=drive(id,hz,turn);
  for(let k=0;k<ref.length;k++) {
    mm=Math.max(mm,trial[k].root.distanceTo(ref[k].root)*1000);
    for(let j=0;j<BONES.length;j++) {
      const a=trial[k].q[j].angleTo(ref[k].q[j])*180/Math.PI;
      if(a>peak){peak=a;at=[k,BONES[j]]}
    }
  }
  console.log(turn?'turn/stop/restart':'run',id,hz,'Hz, peak',peak.toFixed(3),'degrees,',mm.toFixed(3),'mm',at);
  assert(mm<1 && peak<1,'Running depends on draw rate');
 }
}
