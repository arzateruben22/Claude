// node tests/anaheim-buses.mjs — actual shelter data and fixed-step city traffic.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

const bundle=await build({
  stdin:{contents:`export {LocalTraffic} from './src/game/anaheim/LocalTraffic';
    export {StreetGraph} from './src/game/anaheim/StreetGraph';
    export {SHUTTLE} from './src/game/anaheim/Shuttles';
    export {approaches,canDrive,STOP} from './src/game/anaheim/Signals';`,resolveDir:process.cwd()},
  format:'esm',platform:'node',bundle:true,write:false,define:{'import.meta.env':'{}'},
  plugins:[{name:'raw',setup(b) {
    b.onLoad({filter:/drive\.json$/},({path})=>({contents:readFileSync(path,'utf8'),loader:'text'}));
  }}],
});
const {StreetGraph,LocalTraffic,SHUTTLE,approaches,canDrive,STOP}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const graph=new StreetGraph(), dt=1/120;
const tiles=JSON.parse(readFileSync('src/data/anaheim/furniture.json','utf8'));
const stops=[];
for(const tile of Object.values(tiles)) for(let i=0;i<tile.length;i+=4) {
  if(tile[i]!==0) continue;
  const x=tile[i+1]/10,z=tile[i+2]/10,h=tile[i+3]/1000;
  const {path,s,d}=graph.locate(x,z,h);
  stops.push({x,z,h,path,s,d,observer:path.at(s+7,d+12)});
}
assert.equal(stops.length,72);
function start(stop,offset=0,density=2.2) {
  const sim=new LocalTraffic(graph), cars=[];
  let frame=0;
  function step(player=stop.observer,level=density) {
    const time=offset+frame*dt;
    sim.step(dt,time,cars,player.x,player.z,level,frame===0);
    frame++;
    return time;
  }
  step();
  const bus=cars.find(c=>c.cls===SHUTTLE);
  assert.equal(bus?.path.id,stop.path.id);
  assert(bus.s<stop.s && bus.lane===bus.path.lanes-1);
  assert.equal(cars.filter(c=>c.cls===SHUTTLE).length,1);
  return {step,cars,bus,sim};
}

// Keep all the neighbours from the regular seed. No manual car placement.
let worst=0;
for(const stop of stops) {
  const {bus,step,cars}=start(stop);
  let arrived=false,boarding=0,departed=false,signalled=false;
  for(let frame=0;frame<120*15;frame++) {
    const v=bus.v;
    step();
    assert(cars.includes(bus));
    assert(bus.s>=bus.ps && bus.v>=0 && Number.isFinite(bus.h));
    assert(Math.abs(bus.d-bus.pd)<0.01,'lateral jump');
    worst=Math.max(worst,(v-bus.v)/dt);
    if(bus.sig===1) signalled=true;
    if(bus.stopT>0) {
      assert.equal(bus.v,0);
      assert(Math.abs(stop.s-bus.s)<1.6 && Math.cos(stop.h-bus.h)>0.99,'wrong location or side');
      assert(bus.d>bus.path.edgeR-1.1 && bus.d<bus.path.edgeR-1,'door beside curb');
      assert(bus.s+3<=bus.path.len-STOP,'nose past stop line');
      boarding++;
      arrived=true;
    } else if(arrived && bus.v>0.5) { departed=true; break; }
  }
  assert(signalled && departed && Math.abs(boarding*dt-5)<0.02,'boarding at '+stop.x+','+stop.z);
}
assert(worst<6.51,'braking spike at shelter');

// The player can block service. No hazard timer until the bus reaches the stop.
const harbor=stops.find(s=>s.x===-7917.7 && s.z===-9947.1);
{
  const {bus,step,sim,cars}=start(harbor);
  const block=bus.path.at(harbor.s-6,bus.d);
  for(let i=0;i<120*10;i++) {
    step(block);
    assert(bus.stopT===0 && bus.s<harbor.s-12);
  }
  assert(bus.v<0.1);
  for(let i=0;i<120*12 && bus.stopT===0;i++) step();
  assert(bus.stopT>0);
  step(undefined,0);
  assert.equal(sim.density,0);
  assert.equal(cars.length,0);
}

// Two shelters on one directed link. The second is by a signal: time
// the departure for red, then confirm the shuttle clears on green.
const first=stops.find(s=>s.x===-8158.3 && s.z===-12186.8);
const road=graph.links[Math.floor((-first.path.id-1)/2)];
const phase=approaches(graph,road).find(a=>a.path===first.path).phaseHeading;
{
  const {bus,step}=start(first,15);
  let count=0,waited=false,cleared=false;
  for(let i=0;i<120*80;i++) {
    const prior=bus.stopT,time=step();
    if(!prior && bus.stopT) count++;
    const line=first.path.len-STOP-2.5;
    if(bus.path!==first.path || bus.s>line) {
      assert(canDrive(phase,time));
      cleared=true;
      break;
    }
    if(count===2 && !bus.stopT && !canDrive(phase,time) && bus.v<0.05 && bus.s>line-0.5) waited=true;
  }
  assert.deepEqual({count,waited,cleared},{count:2,waited:true,cleared:true});
}
for(const density of [0,2.2,5,9,9.5]) {
  const sim=new LocalTraffic(graph),cars=[], {x,z}=harbor.observer;
  sim.step(dt,0,cars,x,z,density,false);
  assert.equal(cars.length,0,'no seeding after handoff');
  for(let i=1;i<=120*10;i++) {
    sim.step(dt,i*dt,cars,x,z,density);
    assert(cars.length<=Math.min(32,Math.round(density*6.5)));
    assert(new Set(cars.map(c=>c.cls)).size<=(Math.round(density*6.5)<20 ? 3 : 4),'extra traffic batch');
    assert(cars.filter(c=>c.cls===SHUTTLE).length<=(density<5?1:2));
  }
  assert.equal(sim.density,density);
  assert.equal(cars.length>0,density>0);
}
console.log(stops.length,'shuttle approaches, five-second dwells and restarts, peak braking',worst.toFixed(2),'m/s². Queue, two stops, signal, handoff and density checks passed.');
