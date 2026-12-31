// node tests/motion-input.mjs [--break]
// Input-to-simulation latency in the player's fixed step. This does not
// measure the device's touchscreen, browser dispatch or display scanout.
import assert from 'node:assert/strict';
import {G,broken,range,Three} from './motion-kit.mjs';
const grid={
  x0:-100,z0:-100,nx:400,nz:400,region:new Uint8Array(160000).fill(1),
  ix:x=>Math.floor((x+100)*2),iz:z=>Math.floor((z+100)*2),
  height:()=>0,isFree:()=>true,nearestFree:(x,z)=>[x,z],
  path:(x,z,X,Z)=>[[x,z],[X,Z]]
};
const set={query:()=>[],clearance:()=>9,ray:()=>1};
const walk={x:0,y:.8,run:false}, side={x:-.75,y:0,run:false};
const reverse={x:0,y:-.8,run:false}, stop={x:0,y:0,run:false};
function travel(fps,reducedMotion) {
  const p=new G.Player(set,grid,()=>false), eye=new Three.Vector3();
  const position=[], bob=[];
  p.reducedMotion=reducedMotion;
  p.place(0,0);
  p.goTo(0,-20); // a manual instruction must take over
  let acc=0,elapsed=0,first=Infinity;
  for(let frame=0;frame<fps*4;frame++) {
    acc+=1/fps;
    const stick=broken && elapsed<.12 ? stop : [walk, side, reverse, stop][Math.floor(frame/fps)];
    while(acc>=G.STEP-1e-9){acc-=G.STEP;p.step(stick)}
    elapsed+=1/fps;
    if(p.z>.0001)first=Math.min(first,elapsed);
    if((frame+1)%(fps/30)===0){
      position.push([p.x,p.y,p.z]);
      bob.push(p.eyePos(eye).y-p.y);
    }
  }
  assert(first<=.05,'Thumb took more than 50 ms');
  assert(position[29][2]>1.2 && position[59][0]>1.1 && position[89][2]<.2,'A turn or reverse was blocked');
  assert(!p.path && !p.speed && !p.rescues);
  assert(range(bob)<=.030001);
  if(reducedMotion)assert.equal(range(bob),0);
  console.log(fps,'Hz',reducedMotion?'reduced':'normal','first response',(1000*first).toFixed(1),'ms, vertical range',(1000*range(bob)).toFixed(2),'mm');
  return position;
}
const base=travel(60,false);
for(const fps of [30,60,120]) for(const rm of [false,true]) {
  if(fps===60&&!rm)continue;
  assert.deepEqual(travel(fps,rm),base);
}
