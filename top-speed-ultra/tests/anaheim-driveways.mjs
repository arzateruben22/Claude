// node tests/anaheim-driveways.mjs — real Free Drive spawns, no camera or test flags.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {build} from 'esbuild';

const result=await build({
  stdin:{resolveDir:process.cwd(),contents:`
    export {StreetGraph} from './src/game/anaheim/StreetGraph';
    export {SPEC} from './src/game/vehicle/Physics';
    export {sweptContact} from './src/game/traffic/contact';
    export {LocalTraffic} from './src/game/anaheim/LocalTraffic';`},
  define:{'import.meta.env':'{}'},platform:'node',format:'esm',bundle:true,write:false,
  plugins:[{name:'raw',setup(b) {
    b.onLoad({filter:/drive\.json$/},async({path})=>({contents:await readFile(path,'utf8'),loader:'text'}));
  }}]
});
const {StreetGraph,LocalTraffic,SPEC,sweptContact}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
const graph=new StreetGraph(), dt=1/120;
const records=Object.values(JSON.parse(await readFile('src/data/anaheim/forecourts.json'))).flat();
const lots=records.filter(p=>p[0]===0), mouths=records.filter(p=>p[0]===3);
function inLot(x,z) {
  return lots.some(p=>{
    let inside=false;
    for(let i=2,j=2*p[1];i<=2*p[1];j=i,i+=2) {
      const a=p[i],b=p[i+1],u=p[j],v=p[j+1];
      if((b>z*10)!==(v>z*10) && x*10<a+(z*10-b)*(u-a)/(v-b)) inside=!inside;
    }
    return inside;
  });
}

let entries=0,exits=0,lotEntries=0,lotExits=0,maxStep=0,maxYaw=0;
function run(x,z,obstruction) {
  const traffic=new LocalTraffic(graph), cars=[];
  traffic.step(dt,0,cars,x,z,3);
  assert(cars.length<=20);
  const turns=[];
  for(const c of cars) {
    const t=traffic.drives.moving.get(c);
    if(!t) continue;
    const {road,lane,mouth,leaving}=t;
    assert(mouths.some(p=>p.every((q,i)=>q===mouth[i])));
    assert(c.sig===1 && c.cls<=2 && !c.cop);
    assert.equal(c.lane,lane.lanes-1);
    assert.equal(road.gap(c.x,c.z)>0,leaving);
    turns.push({c,t,lot:inLot(c.x,c.z),closest:Infinity});
  }
  let blocked;
  if(obstruction) {
    blocked=turns.find(turn=>turn.t.leaving);
    assert(blocked,'no exit to obstruct');
    const {lane,join}=blocked.t;
    const at=lane.at(join,lane.laneCenter(blocked.c.lane));
    if(obstruction==='player') { x=at.x; z=at.z; }
    else cars.push({...blocked.c,...at,v:0,v0:0,id:1000});
  }
  for(let i=1;i<=120*12;i++) {
    const start=turns.map(({c})=>[c.x,c.z,c.h]);
    traffic.step(dt,i*dt,cars,x,z,3,false);
    for(const [k,turn] of turns.entries()) {
      if(turn.done) continue;
      const {c,t}=turn, {lane,road,leaving,mouth}=t;
      assert(cars.includes(c),'lost car during turn');
      const [a,b,h]=start[k];
      maxStep=Math.max(maxStep,Math.hypot(c.x-a,c.z-b));
      maxYaw=Math.max(maxYaw,Math.abs(Math.atan2(Math.sin(c.h-h),Math.cos(c.h-h))));
      assert(Math.abs(c.y-c.path.height(c.s))<0.001);
      const s=lane.project(c.x,c.z,t.join).s;
      assert(s>28 && s<lane.len-28,'entered crosswalk or stop line');
      turn.closest=Math.min(turn.closest,Math.hypot(c.x-mouth[1]/10,c.z-mouth[2]/10));
      assert(cars.every(o=>o===c || Math.hypot(c.x-o.x,c.z-o.z)>3.4));
      if(traffic.drives.moving.has(c)) continue;
      assert.notEqual(blocked,turn,'pulled out into an occupied lane');
      assert(turn.closest<0.5 && c.sig===0 && c.spin>0);
      turn.done=true;
      if(leaving) {
        assert.equal(c.path,lane);
        assert.equal(c.d,lane.laneCenter(c.lane));
        assert(traffic.drivers.has(c) && c.v>0 && c.v0>c.v);
        exits++; if(turn.lot) lotExits++;
      } else {
        assert(road.gap(c.x,c.z)>7 && !c.v && !c.v0 && c.ps===c.s);
        entries++; if(inLot(c.x,c.z)) lotEntries++;
      }
    }
  }
  if(blocked) {
    assert(blocked.c.v<0.01 && blocked.t.road.gap(blocked.c.x,blocked.c.z)>2.5);
    if(obstruction==='car') cars.pop();
    for(let i=1;i<=120*9;i++) traffic.step(dt,12+i*dt,cars,-7869,-8692,3,false);
    assert(traffic.drivers.has(blocked.c),'failed to rejoin after gap opened');
  } else assert(turns.every(t=>t.done),'stuck turn');
  traffic.step(dt,22,cars,x,z,0);
  assert.equal(cars.length,0,'density off left traffic behind');
}
for(const [x,z] of [[-7869,-8692],[-7864.4,-8451.3],[-7886.3,-9884.6],[-7914.8,-9109.5]]) run(x,z);
assert(lotEntries && lotExits,'expected both directions through a mapped parking outline');
for(const obstacle of ['player','car']) run(-7869,-8692,obstacle);
assert(maxStep<0.06 && maxYaw<0.03,'discontinuous turn');
console.log({entries,exits,lotEntries,lotExits,maxStep,maxYaw},'yielded to player and car, resumed, density off');

// An angled car waiting at a driveway can put a corner into the lane even
// when its centre is more than 2 m away. Keep the same traffic path for a
// parallel car with enough room to pass, then rotate that car into the lane.
function waitAtDriveway(angle) {
  const traffic=new LocalTraffic(graph), cars=[];
  traffic.step(dt,0,cars,-5104,-8321,5);
  const c=cars.find(c=>traffic.drivers.has(c) && c.cls<=2 && c.path.len-c.s>90 &&
    Math.abs(c.path.heading(c.s+40)-c.h)<0.005);
  assert(c,'expected a through driver on a straight street');
  const s=c.s+40, p=c.path.at(s,c.d-2.6), psi=p.h+angle;
  const player={...p,px:p.x,pz:p.z,psi,ppsi:psi,wx:0,wz:0,altitude:0,len:2*SPEC.halfL,wid:2*SPEC.halfW};
  const lane=[c];
  for(let tick=1;tick<=8*120;tick++) {
    traffic.step(dt,tick*dt,lane,p.x,p.z,5,false,undefined,undefined,{psi,vx:0});
    // Conservative envelope across the sedan, SUV and coupe classes.
    assert(!sweptContact(player,c,4.88,1.9,1.68,dt,{}),'traffic hit the waiting car');
  }
  if(angle===0) assert(c.s>s+10,'parallel car with clear lane stopped traffic');
  else {
    assert(c.s<s-4 && c.v<0.1,'failed to stop short of an angled waiting car');
    for(let tick=8*120+1;tick<=13*120;tick++) traffic.step(dt,tick*dt,lane,p.x,p.z+100,5,false);
    assert(c.s>s+10 && c.v>1,'failed to resume after driveway cleared');
  }
}
waitAtDriveway(0);
waitAtDriveway(Math.PI/4);
console.log('passed clear parallel car, stopped short of angled car, resumed');
