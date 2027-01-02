// node tests/motion-reversal.mjs [--break]
// Replay actual movement at 60 Hz against occasional slow draws and a hard reversal.
import assert from 'node:assert/strict';
import { actor, broken, cast, G, BONES } from './motion-kit.mjs';
const grid={
  x0:-100,z0:-100,nx:400,nz:400,region:new Uint8Array(160000).fill(1),
  ix:x=>Math.floor((x+100)*2),iz:z=>Math.floor((z+100)*2),
  height:()=>0,isFree:()=>true,nearestFree:(x,z)=>[x,z],
  path:(x,z,X,Z)=>[[x,z],[X,Z]]
};
const set={query:()=>[],clearance:()=>9,ray:()=>1};
const delayed=new Map([[28,4],[83,3],[125,4],[164,3],[193,4],[215,4],[269,3]]);
const missed=[];
function run(id,drop,reverse=92,end=300) {
  const p=actor(id),player=new G.Player(set,grid,()=>false),out=[];
  player.place(0,0);p.group.userData.previousStep=player.previousStep;
  const stick={x:0,y:0,run:false};
  let tick=0;
  while(tick<end) {
    const block=drop?(delayed.get(tick)||1):1;
    for(let i=0;i<block;i++,tick++) {
      const rest=tick<12||(tick>=198&&tick<216)||tick>=255;
      stick.x=!rest&&tick>=165&&tick<200?1:0;
      stick.y=rest||stick.x?0:tick>=reverse?-1:tick<44?.68:1;
      stick.run=tick>=44&&tick<200;
      player.step(stick);
    }
    p.group.position.set(player.x,player.y,player.z);
    p.group.rotation.y=player.heading;
    p.anim.play(player.speed>.15?'walk':'idle');
    p.update(block/60);
    if(broken && drop && tick===168)p.sk.root.position.y+=.05;
    out[tick]={q:p.sk.bones.map(b=>b.quaternion.clone()),root:p.sk.root.position.clone()};
  }
  return out;
}
for(const id of cast){
  const ref=run(id,false),other=run(id,true);
  let a=0,d=0,peak=0,fall=0;
  function bounds(trace){
    for(let i=2;i<trace.length;i++){
      fall=Math.max(fall,trace[i].root.distanceTo(trace[i-1].root)*1000);
      // Bone zero only compensates for the controller's changing yaw.
      for(let j=1;j<BONES.length;j++)peak=Math.max(peak,trace[i].q[j].angleTo(trace[i-1].q[j])*180/Math.PI);
    }
  }
  bounds(ref);
  // Nine extra reversals, including an instant when the filtered body
  // velocity passes through zero as the rear heel is still rolling.
  for(let when=79;when<=103;when+=3)bounds(run(id,false,when,170));
  for(let i=1;i<ref.length;i++){
    if(!other[i])continue;
    d=Math.max(d,ref[i].root.distanceTo(other[i].root)*1000);
    for(let j=0;j<BONES.length;j++)a=Math.max(a,ref[i].q[j].angleTo(other[i].q[j])*180/Math.PI);
  }
  console.log(id,'missed draw',d.toFixed(3),'mm',a.toFixed(3),'degrees, 60 Hz root and limb peaks',
    fall.toFixed(2),'mm',peak.toFixed(2),'degrees');
  if(!(d<1&&a<1&&fall<24&&peak<24))missed.push(id);
}
assert.deepEqual(missed,[],'Gait changed after a missed draw or snapped during reversal');
