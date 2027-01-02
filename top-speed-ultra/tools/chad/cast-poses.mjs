// node tools/chad/cast-poses.mjs --self-test
// Compare the exact original Player and Animator to the new code, with the
// new driver switched off. The two implementations run on identical rigs.
import {build} from 'esbuild';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {Group} from 'three';
import assert from 'node:assert/strict';

const base='55addddc679ca500d1060b7f3c93c81a285117d2';
const bundled=await build({
  stdin:{resolveDir:process.cwd(),contents:`
    export {Player} from './src/onfoot/lot57/player';
    export {Animator} from './src/onfoot/people/anim';
    export {Player as PreviousPlayer} from 'before:lot57/player.ts';
    export {Animator as PreviousAnimator} from 'before:people/anim.ts';
    export {castPerson} from './src/onfoot/cast';
    export {LOOKS} from './src/onfoot/blocky/spec';
    export {lunaRig} from './src/onfoot/blocky/luna';
    export {layout,blockyRig,inSuit} from './src/onfoot/blocky/figure';
    export {makeSkeleton} from './src/onfoot/people/skeleton';
    export {B} from './src/onfoot/people/body';`},
  format:'esm',platform:'node',bundle:true,write:false,
  loader:{'.glb':'dataurl','.webp':'dataurl','.png':'dataurl','.jpg':'dataurl','.svg':'dataurl'},
  plugins:[{name:'compare',setup(b){
    b.onResolve({filter:/^three(\/.*)?$/},a=>({path:import.meta.resolve(a.path),external:true}));
    b.onResolve({filter:/^before:/},a=>({path:a.path.slice(7),namespace:'reference'}));
    b.onLoad({filter:/.*/,namespace:'reference'},a=>{
      const file='src/onfoot/'+a.path;
      return {contents:execFileSync('git',['show',base+':top-speed-ultra/'+file]),loader:'ts',
        resolveDir:dirname(resolve(file))};
    });
    // Expose the original private layout only in this in-memory comparison.
    b.onLoad({filter:/\/blocky\/luna\.ts$/},a=>({
      contents:readFileSync(a.path,'utf8')+'\nexport {lunaRig};',loader:'ts'
    }));
  }}]
});
const {Player,Animator,PreviousPlayer,PreviousAnimator,castPerson,LOOKS,lunaRig,layout,blockyRig,
  inSuit,makeSkeleton,B}=await import('data:text/javascript;base64,'+
    Buffer.from(bundled.outputFiles[0].contents).toString('base64'));
const grid={
  x0:-100,z0:-100,nx:400,nz:400,region:new Uint8Array(160000).fill(1),
  ix:x=>Math.floor((x+100)*2),iz:z=>Math.floor((z+100)*2),
  height:()=>0,isFree:()=>true,nearestFree:(x,z)=>[x,z],path:(x,z,X,Z)=>[[x,z],[X,Z]]
};
const set={query:()=>[],clearance:()=>9,ray:()=>1};
function make(id,Control,Motion){
  const luna=id==='luna',look=LOOKS[id],y=luna?null:layout(look);
  const rig=luna?lunaRig():blockyRig(look,y);
  const {body,seed}=castPerson(id),anim=new Motion(rig,body,seed);
  anim.hinge=luna||id==='chad';
  anim.modest=luna;
  anim.stance=!luna&&inSuit(look)?y.stance??null:null;
  const {bones,rest,root}=makeSkeleton(rig),group=new Group();
  const player=new Control(set,grid,()=>false);
  player.place(0,0);
  group.add(root);
  group.userData.previousStep=player.previousStep;
  const data=new Float64Array(7+bones.length*7);
  const head=out=>bones[B.head].getWorldPosition(out);
  return {player,update(dt){
    group.position.set(player.x,player.y,player.z);
    group.rotation.y=player.heading;
    anim.play(player.speed>.15?'walk':'idle');
    anim.update(dt,bones,rest,head,group);
    data.set([player.x,player.y,player.z,player.heading,player.vx,player.vz,player.speed]);
    for(let i=0;i<bones.length;i++){
      bones[i].position.toArray(data,7+i*7);
      bones[i].quaternion.toArray(data,10+i*7);
    }
    return data;
  }};
}
let frames=0,points=0;
function equal(a,b){
  return a.length===b.length&&a.every((x,i)=>Number.isFinite(x)&&Object.is(x,b[i]));
}
for(const id of [...Object.keys(LOOKS),'luna']){
  const start=frames;
  for(const hz of [30,60,120]){
    const old=make(id,PreviousPlayer,PreviousAnimator),now=make(id,Player,Animator);
    let tick=0;
    for(let frame=1;frame<=hz*5;frame++){
      while(tick<Math.floor(frame*60/hz)){
        const yaw=tick<68?0:tick<142?Math.PI:Math.PI+Math.min(1.5,(tick-142)*.065);
        const go=tick>=12&&tick<265&&(tick<180||tick>=200);
        const stick={x:go?Math.sin(yaw):0,y:go?Math.cos(yaw):0,run:tick>=48&&tick<225};
        old.player.step({...stick});now.player.step({...stick});tick++;
      }
      const a=old.update(1/hz),b=now.update(1/hz);
      assert(equal(a,b),id+' changed at '+hz+' Hz frame '+frame);
      if(frame===12&&process.argv.includes('--self-test')){
        b[7+B.handL*7]+=.001;
        assert(!equal(a,b),'Missed a displaced hand');
      }
      frames++;points+=a.length;
    }
  }
  console.log(id,frames-start,'identical poses');
}
console.log(base,frames,'poses at 30, 60 and 120 Hz,',points,'finite state values matched exactly');
if(process.argv.includes('--self-test'))console.log('Rejected an inserted millimetre of hand displacement on each rig and rate.');
