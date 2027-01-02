// node tests/motion-cadence.mjs [--chad=/path/to/od-chad/top-speed-ultra] [--break]
// The render interval may change on a phone. The player clock remains
// fixed. Compare every displayed pose with its own uninterrupted replay.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {G,actor,BONES,cast} from './motion-kit.mjs';
const grid={
  x0:-100,z0:-100,nx:400,nz:400,region:new Uint8Array(160000).fill(1),
  ix:x=>Math.floor((x+100)*2),iz:z=>Math.floor((z+100)*2),
  height:()=>0,isFree:()=>true,nearestFree:(x,z)=>[x,z],
  path:(x,z,X,Z)=>[[x,z],[X,Z]]
};
const set={query:()=>[],clearance:()=>9,ray:()=>1};
const makeRegular=id=>{
  const p=actor(id);
  return {player:new G.Player(set,grid,()=>false),group:p.group,bones:p.sk.bones,
    apply(dt,moving){p.anim.play(moving?'walk':'idle');p.update(dt)}};
};
const cases=cast.map(id=>[id,()=>makeRegular(id)]);
const driver=process.argv.find(k=>k.startsWith('--chad='))?.slice(7);
if(driver){
  const cwd=process.cwd();
  try{
    process.chdir(resolve(driver));
    const {load}=await import(pathToFileURL(resolve('tests/chad-load.mjs')));
    const {make,Player}=await load("export {Player} from './src/onfoot/lot57/player';");
    for(const tier of ['ultra','retro'])cases.push(['driver-'+tier,()=>{
      const p=make(tier);
      return {player:new Player(set,grid,()=>false),group:p.group,
        bones:p.group.getObjectByName('Tailoring').skeleton.bones,
        apply(dt,moving){p.play(moving?'walk':'idle');p.update(dt)},dispose(){p.dispose()}};
    }]);
  }finally{process.chdir(cwd)}
}
// Each unit is 1/120 s. Include 90 Hz-like uneven tick boundaries,
// 30/60/120 Hz changes, a missed 30 Hz draw and frozen scene redraws.
const pattern=[1,1,1,2,1,4,4,8,2,3,1,7,1,0,0,4,2,2,2,5,1,1,3,2,1,4,3,1,6,2,2,1];
const total=480;
function replay(build,hold) {
  const p=build(),{player,group,bones}=p;
  try{
    assert.deepEqual(bones.map(b=>b.name),BONES);
    player.place(0,0);group.userData.previousStep=player.previousStep;
    const stick={x:0,y:0,run:false};
    let acc=0,t=0,frame=0;
    const poses=[];
    function draw(dt){
      group.position.set(player.x,player.y,player.z);group.rotation.y=player.heading;
      p.apply(dt,player.speed>.15);
      if(hold&&t>=125&&process.argv.includes('--break'))bones[0].position.y+=.035;
      poses.push({t,root:bones[0].position.clone(),q:bones.map(b=>b.quaternion.clone())});
    }
    draw(0);
    while(t<total){
      const span=hold?pattern[frame++%pattern.length]:2;
      acc+=span;
      while(acc>=2&&t<total){
        const stop=t<10||(t>=183&&t<210)||t>=408;
        const yaw=Math.min(Math.PI,Math.max(0,t-225)*.046);
        stick.run=(t>=44&&t<181)||(t>=224&&t<354);
        const sign=t>=97&&t<150?-1:1,mag=stop?0:stick.run?1:.79;
        stick.x=mag*Math.sin(yaw);stick.y=sign*mag*Math.cos(yaw);
        player.step(stick);t++;acc-=2;
      }
      draw(span/120);
    }
    return poses;
  }finally{p.dispose?.()}
}
let failed=0;
for(const [name,build] of cases){
  const base=replay(build,false), mixed=replay(build,true);
  let mm=0,angle=0,at='';
  for(const {t,root,q} of mixed){
    mm=Math.max(mm,1000*root.distanceTo(base[t].root));
    for(let j=0;j<BONES.length;j++){
      const value=q[j].angleTo(base[t].q[j])*180/Math.PI;
      if(!Number.isFinite(value))throw Error(name+' nonfinite joint');
      if(value>angle){angle=value;at=BONES[j]+'@'+t}
    }
  }
  console.log(name,mixed.length,'draws',mm.toFixed(4),'mm',angle.toFixed(4),'degrees',at);
  if(!(mm<1&&angle<1))failed++;
}
assert.equal(failed,0,'Varying frame interval changed a displayed player pose');
