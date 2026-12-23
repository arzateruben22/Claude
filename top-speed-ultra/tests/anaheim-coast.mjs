// node tests/anaheim-coast.mjs — exercise both driver sets without a GPU.
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const result=await build({
  stdin:{contents:`export {Network} from './src/game/world/Network';
    export {Traffic} from './src/game/traffic/Traffic';
    export {District, ANAHEIM_EXITS} from './src/game/anaheim/District';
    export {RampView} from './src/game/anaheim/RampView';`,resolveDir:process.cwd()},
  define:{'import.meta.env':'{}'},format:'esm',platform:'node',bundle:true,write:false,
  plugins:[{name:'raw',setup(b) {
    b.onLoad({filter:/drive\.json$/},({path})=>({contents:readFileSync(path,'utf8'),loader:'text'}));
  }}],
});
const {Network,Traffic,District,ANAHEIM_EXITS,RampView}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
const net=await Network.load(), traffic=new Traffic(net);
traffic.viewAhead=960;
const density=traffic.level.perKmLane, dt=1/120;
const inbound=Object.keys(ANAHEIM_EXITS).map(Number);
const entrances=JSON.parse(readFileSync('src/data/anaheim/drive-entrances.json','utf8'));
const outbound=Object.keys(entrances).map(Number);
for(const leaving of [false,true]) {
  let visible=0,retiring=0,moving=0,turns=0;
  const ramps=leaving ? outbound : inbound;
  for(const id of ramps) {
    const ramp=net.paths[id];
    const station=leaving ? Math.min(entrances[id][2]+70,ramp.end-8) : Math.min(ramp.end,ANAHEIM_EXITS[id][2])-30;
    const district=leaving ? new District(undefined,undefined,net) : undefined;
    const view=new RampView(ramp,station,net,district);
    traffic.reseed(7);
    traffic.fill({...view.anchor,path:ramp,s:station,d:0});
    if(leaving) {
      view.previewFreeway(traffic.cars,traffic.viewAhead);
      traffic.cars=[];
      district.traffic.step(0,0,traffic.cars,view.anchor.x,view.anchor.z,density);
    } else view.step(0,density);
    traffic.rampView=view;
    traffic.render(1,0);
    const prior=traffic.cars, before=traffic.renderOrder.slice();
    const retired=before.filter(c=>prior.includes(c));
    traffic.cars=leaving ? view.depart(prior) : view.handoff(prior);
    traffic.render(1,0);
    const after=traffic.renderOrder;
    // Numeric IDs overlap between the two simulations. Compare references.
    assert(before.length===after.length && before.every((c,i)=>after[i]===c),'driver order changed on '+id);
    assert.equal(new Set(after).size,after.length,'duplicate instances on '+id);
    assert.equal(traffic.cars,view.cars,'discarded incoming drivers on '+id);
    assert(!prior.some(c=>traffic.cars.includes(c)),'retired driver in live traffic on '+id);
    // Place a stationary test car on each driver's pose. The same swept
    // contact check must still see live cars and ignore the retired ones.
    for(const c of after) {
      const player={x:c.x,y:c.y,z:c.z,psi:c.h,px:c.x,pz:c.z,ppsi:c.h,
        len:4.6,wid:1.9,wx:0,wz:0,v:0,altitude:0};
      const hits=traffic.collide(player,dt);
      const hit=traffic.contacts.slice(0,hits).some(o=>o.car===c);
      assert.equal(hit,traffic.cars.includes(c),'collision ownership on '+id);
    }
    visible+=after.length;
    retiring+=retired.length;
    const active=traffic.cars.map(c=>c.s);
    const state=retired.map(({s,d,spin,v})=>({s,d,spin,v}));
    view.step(dt,density);
    for(const [i,c] of retired.entries()) {
      const {s,d,spin,v}=state[i];
      assert(c.ps===s && c.pd===d,'missing interpolation history on '+id);
      if(v>0) {
        assert(c.s>s && c.spin>spin,'frozen driver on '+id);
        moving++;
      }
      const q=c.path.at(c.s,c.d);
      assert(Math.hypot(q.x-c.x,q.y-c.y,q.z-c.z)<1e-6,'stale driver pose on '+id);
    }
    // Let enough time pass for a local turn and several opportunities to
    // replenish traffic. The retiring view may only lose drivers.
    const seen=new Set(before);
    for(let tick=2;tick<=480;tick++) {
      view.step(dt,density);
      if(tick%60!==0) continue;
      const frame=view.forRender(traffic.cars);
      assert(frame.every(c=>seen.has(c)) && frame.length===new Set(frame).size,'new or repeated instance on '+id);
    }
    if(leaving) turns+=view.city.traffic.turns;
    assert(traffic.cars.every((c,i)=>active[i]===c.s),'active driver advanced twice on '+id);
    view.city.dispose();
  }
  assert(moving>0 && (!leaving || turns>0));
  console.log({leaving,ramps:ramps.length,visible,retiring,moving,turns});
}

// On this entrance the High → Low switch used to lose 175 drivers at
// ownership transfer. They may retire normally once the overlap ends.
{
  const ramp=net.paths[472], city=new District(undefined,undefined,net);
  const view=new RampView(ramp,70,net,city);
  const player={...ramp.at(68.96,0),path:ramp,s:68.96,d:0,v:12,vd:0,len:4.5,wid:2};
  traffic.reseed(7);
  traffic.viewAhead=1800*.95;
  traffic.fill(player);
  view.previewFreeway(traffic.cars,traffic.viewAhead);
  traffic.cars=[];
  traffic.rampView=view;
  const drivers=view.cars.slice();
  traffic.viewAhead=900*.95;
  for(let i=0;i<10;i++) view.step(dt,density);
  traffic.cars=view.depart([]);
  Object.assign(player,ramp.at(70.1,0),{s:70.1});
  const far=drivers.filter(c=>Math.hypot(c.x-player.x,c.z-player.z)>traffic.viewAhead*1.25+5);
  assert(far.length>0,'fixture must span both draw distances');
  for(let i=0;i<2;i++) {
    traffic.step(dt,player,i*dt);
    assert(drivers.every(c=>traffic.cars.includes(c)),'driver lost at quality handoff');
  }
  traffic.rampView=undefined;
  traffic.step(dt,player,2*dt);
  assert(far.every(c=>!traffic.cars.includes(c)),'freeway retention leaked after the overlap');
  console.log({ramp:472,retained:drivers.length,retired:far.length});
  city.dispose();
}
