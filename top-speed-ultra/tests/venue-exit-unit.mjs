// CPU checks for interrupted last-call walks and reversible view changes.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const {outputFiles:[js]}=await build({bundle:true,write:false,platform:'node',format:'cjs',loader:{'.webp':'dataurl','.glb':'dataurl'},stdin:{resolveDir:process.cwd(),contents:`
  export {BarLife} from './src/onfoot/venues/sportsbar/life';
  export {loadSite} from './src/onfoot/venues/sportsbar/def';
  export {LastCall} from './src/onfoot/engine/lastcall';
  export {OverheadBlend} from './src/onfoot/engine/overhead';
  export {seg} from './src/onfoot/engine/collide';
  export {PerspectiveCamera} from 'three';
`}});
const mod={};
new Function('module',js.text)(mod);
const {LastCall,OverheadBlend,seg,PerspectiveCamera}=mod.exports;

const player={ x:0, z:-5, path:null, goTo(x,z){return this.path=[[this.x,this.z],[x,z]];} };
const closing=new LastCall(player,[seg(-1,0,1,0,0.12,'door',false,true)],(x,z)=>z<0);
assert.equal(closing.closing(false,false),false); // direct landing
assert(closing.closing(true,false));
closing.walk(0,3);
assert(closing.guiding);
assert.equal(player.z,-5);
player.path=null; // walking input
assert(!closing.guiding);
assert(!closing.closing(false,false)); // minute tick
assert(closing.active);
player.z=0.25;
assert(!closing.left()); // in the threshold
player.z=0.9;
assert(closing.left()); assert(!closing.active);
assert(!closing.left()); assert(!closing.closing(true,false));
player.z=-3; assert(closing.closing(true,false));
closing.walk(0,3);closing.closing(false,true);
assert(!player.path && !closing.active); // reopen
assert(closing.closing(true,false)); closing.walk(0,3);
const replacement=player.goTo(4,-2);
closing.closing(false,true);
assert.equal(player.path,replacement); // a manual tap survives
console.log('PASS close, live tick, interruption, clear threshold, relock and reopen');

// Last call wins over a TV session with a pending walk. Starting even
// one of these actions could overwrite the path to the driver's door.
const {BarLife,loadSite}=mod.exports;
const life=new BarLife((await loadSite()).def);
life.ctx={player};
life.start=()=>assert.fail('Last call started a queued action');
for (const stage of ['doing','walking','queued']) {
  const watch=life.queue.add({action:'watch',object:'screen-big',label:'Watch',icon:'watch'});
  watch.stage=stage;
  life.watching={screen:'big',since:0};
  life.queue.add({action:'water', object:'water',label:'Water',icon:'drink'});
  life.cancelForClosing();
  assert.equal(life.queue.current,null);
  assert.equal(life.watching,null);
  if(stage==='walking') assert.equal(player.path,null);
}
console.log('PASS last call cancels TV and waiting actions without starting the next one');

for (const fps of [15,30,60,120]) {
  const cam=new PerspectiveCamera(65), move=new OverheadBlend();
  const start=()=>{cam.position.set(0,1.5,0);cam.rotation.set(0,0,0);cam.fov=65;};
  const goal=()=>{cam.position.set(0,18,12);cam.rotation.set(-1,1,0);cam.fov=75;};
  start(); move.begin(cam,false);
  let n=0,previous=cam.position.clone(),rotation=cam.quaternion.clone();
  while (move.active) {
    goal(); move.update(cam,1/fps); ++n;
    assert(cam.position.distanceTo(previous)<3.2);
    assert(rotation.angleTo(cam.quaternion)<0.23);
    previous.copy(cam.position); rotation.copy(cam.quaternion);
    assert(n<=fps+2);
  }
  assert(cam.position.y===18 && cam.fov===75 && n>=10);
  move.begin(cam,false); start(); move.update(cam,0.18);
  assert(cam.position.y>17);
  const mid=cam.position.clone();
  move.begin(cam,false);goal();move.update(cam,0);
  assert(cam.position.distanceTo(mid)<1e-8);
  move.begin(cam,true);assert(!move.active);
}
console.log('PASS half-second overhead blend, rotation, reversal, slow frames and reduced motion');
