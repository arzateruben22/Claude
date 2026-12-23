// node --test tests/online-cars.mjs — the room server against the game's own physics: every car, in both tunes, flat out
// from a standing start, a hard stop, and the same again with poses skipped (a hitch) and messages bunched. Nothing honest may be refused.
// DRIVE_GAME_ROOT=/path/to/another/top-speed-ultra runs it on that checkout's cars (faster ones, before they merge).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { driveLimits, limitsSource } from '../server/drive/limits.mjs';

const root=resolve(process.env.DRIVE_GAME_ROOT || '.');
const load=async(options)=>import('data:text/javascript;base64,'+Buffer.from((await build({write:false,bundle:true,format:'esm',platform:'node',
  define:{'import.meta.env':'{}'},...options})).outputFiles[0].contents).toString('base64'));
const {CARS,applyCar,tuneFor,CarPhysics}=await load({stdin:{resolveDir:root,contents:`
  export {CARS,applyCar,tuneFor} from './src/game/cars'; export {CarPhysics} from './src/game/vehicle/Physics';`}});
const source=limitsSource(await driveLimits(root));
const {DriveHub,REACH}=await load({
  stdin:{resolveDir:process.cwd(),contents:`export {DriveHub} from './server/drive/hub'; export {REACH} from './server/drive/roads';`},
  plugins:[{name:'limits',setup(b){ b.onLoad({filter:/driveLimits\.ts$/},()=>({contents:source,loader:'ts'})); }}]});

const LENGTH=30000;
const road={len:LENGTH,edgeL:-50,edgeR:50,heading:()=>0,
  project:(x,z,_s,out={})=>Object.assign(out,{s:z,d:-x}), at:(s,d,out={})=>Object.assign(out,{x:-d,y:0,z:s,h:0}),
  sample:(s,out={})=>Object.assign(out,{x:0,y:0,z:s,h:0,k:0,slope:0})};
const open={wallsNear:(_x,_z,_y,_r,out)=>{ out.length=0; return out; }};
const flat={covers:()=>true,permits:(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)<=REACH};

function drive(car,tune,deliver) {
  applyCar(tuneFor(car,tune==='race'?'survival':'free'));
  let now=0,seq=0,top=0;
  const hub=new DriveHub(flat,()=>now,{tune});
  hub.setEnabled(true); hub.open('BCDFGH','a');
  assert(hub.join({accountId:'a',ageBand:'18+',social:true},'BCDFGH',[]).ok);
  const phys=new CarPhysics(), waiting=[], refused=[];
  phys.placeAt(road,1,0,0);
  // 45 s flat out, then the brakes until it stands
  for(let step=0;step<120*60;step++) {
    const stopping=step>=120*45;
    if(stopping && phys.vx<1) break;
    phys.step(1/120,{steer:0,throttle:stopping?0:1,brake:stopping?1:0,handbrake:false},road,open);
    top=Math.max(top,phys.vx);
    now=step*1000/120;
    if(step%12===0) waiting.push({seq:++seq,t:now,x:phys.x,y:phys.y,z:phys.z,h:0,travel:0,lift:0,v:phys.vx,car:car.id,paint:1,plate:'OC1234',character:'marcus-bell'});
    for(const packet of deliver(waiting,step)) {
      const r=hub.submit('a',packet);
      if(!r.ok) refused.push([r.reason,Math.round(packet.v),packet.seq]);
    }
  }
  assert(phys.s<LENGTH-100,'the road is too short');
  return {top,refused};
}
const fresh=list=>list.splice(0);
// The phone skips one pose in nine; every two seconds the line holds its messages for 300 ms and lets them go together.
const rough=(list,step)=>step%240<36?[]:list.splice(0).filter(p=>p.seq%9);

test('the server accepts every car the game can drive, flat out and braking, in both tunes',()=>{
  const seen=[];
  for(const car of CARS) for(const tune of ['race','unleashed']) for(const line of [fresh,rough]) {
    const {top,refused}=drive(car,tune,line);
    assert.deepEqual(refused.slice(0,4),[],`${car.id} ${tune} ${line===fresh?'clean':'rough'} line: ${refused.length} refused`);
    if(line===fresh) seen.push(`${car.id} ${tune} ${(top*2.23694).toFixed(0)} mph`);
  }
  console.log(seen.join(', '));
});
