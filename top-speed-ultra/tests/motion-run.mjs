// node tests/motion-run.mjs [--break]
// The outdoor stick with the actual Player accelerates to 3 m/s faster
// than the smooth 2.7 m/s motion-joints drill. Exercise its launch and
// stop separately. No renderer or venue-specific hand overlays.
import {G,actor,B,cast,broken} from './motion-kit.mjs';
import assert from 'node:assert/strict';
const grid={
  x0:-100,z0:-100,nx:400,nz:400,region:new Uint8Array(160000).fill(1),
  ix:x=>Math.floor((x+100)*2),iz:z=>Math.floor((z+100)*2),
  height:()=>0,isFree:()=>true,nearestFree:(x,z)=>[x,z],
  path:(x,z,X,Z)=>[[x,z],[X,Z]]
};
const set={query:()=>[],clearance:()=>9,ray:()=>1};
const run={x:0,y:1,run:true},stop={x:0,y:0,run:false};
const results=[];
for(const id of cast) {
  const p=actor(id), player=new G.Player(set,grid,()=>false);
  player.place(0,0);
  const {group,sk,anim}=p;
  group.userData.previousStep=player.previousStep;
  const joints=[B.shinL,B.shinR,B.foreL,B.foreR], angle=i=>sk.bones[i].rotation.x*180/Math.PI;
  let velocity=0,acceleration=0,atV=0,atA=0,swing=0,launch=0,air=0,elbows=0,deep=0;
  const last=joints.map(angle),prev=[0,0,0,0];
  for(let tick=0;tick<229;tick++){
    player.step(tick>=18&&tick<180?run:stop);
    group.position.set(player.x,player.y,player.z);
    group.rotation.y=player.heading;
    p.anim.play(player.speed>.15?'walk':'idle');
    p.update(G.STEP);
    if(broken&&tick===42)sk.bones[B.shinR].rotation.x=-.4;
    if(tick>60&&tick<=180&&!anim.feet[0].down&&!anim.feet[1].down)air++;
    for(let j=0;j<joints.length;j++) {
      const a=angle(joints[j]);
      if(j<2) {
        const d=(a-last[j])/G.STEP;
        if(Math.abs(d)>velocity){velocity=Math.abs(d);atV=tick}
        const jump=Math.abs(d-prev[j])/G.STEP;
        if(jump>acceleration){acceleration=jump;atA=tick}
        prev[j]=d;last[j]=a;
        swing=Math.min(swing,a);deep=Math.max(deep,a);
        if(tick<48)launch=Math.max(launch,Math.abs(d));
      } else if(tick>60&&tick<=180)elbows-=a/240;
    }
  }
  const ok=velocity<1100 && acceleration<40000 && swing>=-1 && deep<145 && air>0 && air<72 && elbows>63 && elbows<115;
  console.log(ok?'PASS':'FAIL',id,'air',air,'frames, elbow',elbows.toFixed(1),'degrees, knee speed',Math.round(velocity),'at',atV,'change',Math.round(acceleration),'at',atA,'launch',Math.round(launch));
  if(!ok)results.push(id);
}
assert.deepEqual(results,[],'Outdoor start, flight or stop');
