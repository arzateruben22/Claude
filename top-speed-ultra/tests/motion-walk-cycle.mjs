// node tests/motion-walk-cycle.mjs [--before=path] [--break]
// Measure the arms in a deliberate 1.4 m/s walk. The wrist should
// counter the opposite ankle and the shoulders should exchange height.
import {actor,G,loadRig,cast,range,broken} from './motion-kit.mjs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const folder=process.argv.find(x=>x.startsWith('--before='))?.slice(9);
const game=folder?await loadRig(resolve(folder)):G,{B,Three:T}=game;
const grid={x0:-100,z0:-100,nx:400,nz:400,region:new Uint8Array(160000).fill(1),
  ix:x=>Math.floor((x+100)*2),iz:z=>Math.floor((z+100)*2),
  height:()=>0,isFree:()=>true,nearestFree:(x,z)=>[x,z],path:(x,z,X,Z)=>[[x,z],[X,Z]]};
const set={query:()=>[],clearance:()=>9,ray:()=>1}, failures=[];
for(const who of cast){
  const p=actor(who,undefined,game),player=new game.Player(set,grid,()=>false),b=p.sk.bones;
  player.place(0,0);
  p.group.userData.previousStep=player.previousStep;
  p.group.userData.footHeight=grid.height;
  const shoulders=[],hands=[],head=[],delta=[],v=new T.Vector3(),w=new T.Vector3();
  const across=(a,bone)=>b[a].getWorldPosition(v).sub(b[bone].getWorldPosition(w));
  let xy=0,xx=0,yy=0;
  for(let tick=0;tick<255;tick++){
    player.step({x:0,y:tick<207?.8:0,run:false});
    p.group.position.z=player.z;
    p.anim.play(player.speed>.15?'walk':'idle');p.update(1/60);
    // Fault only one draw, with no accumulated change to the skeleton.
    if(broken&&tick===107)b[B.handL].position.z+=.36;
    p.group.updateMatrixWorld(true);
    if(tick<62||tick>=207)continue;
    assert(Math.abs(player.speed-1.4)<1e-6);
    shoulders.push(across(B.armL,B.armR).y);
    head.push(b[B.head].getWorldPosition(v).x);
    const x=across(B.handL,B.handR).z, y=across(B.footR,B.footL).z;
    if(hands.length)delta.push(Math.abs(x-hands.at(-1)));
    hands.push(x);xy+=x*y;xx+=x*x;yy+=y*y;
    if(broken&&tick===107)b[B.handL].position.z-=.36;
  }
  const match=xy/Math.sqrt(xx*yy),rise=range(shoulders),reach=range(hands),drift=range(head),peak=Math.max(...delta);
  const valid=match>.9&&rise>.022&&rise<.14&&reach>.55&&reach<1.8&&drift<.095&&peak<.18&&player.speed===0;
  console.log(valid?'PASS':'FAIL',who,'opposition',match.toFixed(3),'shoulder m',rise.toFixed(3),'hands',reach.toFixed(3),'head',drift.toFixed(3),'peak',peak.toFixed(3));
  if(!valid)failures.push(who);
}
assert.deepEqual(failures,[],'Walk arm stroke, contact rhythm or head drift');
