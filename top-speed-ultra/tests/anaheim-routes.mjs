// node tests/anaheim-routes.mjs — drive every route on the offline city graph.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

const result=await build({
  stdin:{contents:`export { Network } from './src/game/world/Network';
    export { CarPhysics } from './src/game/vehicle/Physics';
    export { District } from './src/game/anaheim/District';
    export { ACTIVITY_ROUTES } from './src/game/anaheim/ActivityRoutes';
    export { ActivityRun, activityReward } from './src/game/anaheim/Activities';`,resolveDir:process.cwd()},
  define:{'import.meta.env':'{}'},format:'esm',platform:'node',bundle:true,write:false,
  plugins:[{name:'raw',setup(b) {
    b.onLoad({filter:/drive\.json$/},({path})=>({contents:readFileSync(path,'utf8'),loader:'text'}));
  }}],
});
const { Network, CarPhysics, District, ACTIVITY_ROUTES, ActivityRun, activityReward } =
  await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
const city = new District(undefined,undefined,await Network.load()), {graph}=city;
const gap = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);

// Independent course descriptions from drive.json. A negative id traverses
// a two-way road in reverse. Following the arrows matters on divided roads.
const courses = {
  harbor:[33,34,32,69,70,71],
  katella:[668,669,670],
  valet:[-880,-630,-627,624,-639,-640,-638,635,636,790,791,773,777,772,698,751,747,746],
  'photo-resort':[35], 'photo-stadium':[643], 'photo-claudina':[745],
};
const crossings = {
  harbor:['South Harbor Boulevard','West Katella Avenue','West Manchester Avenue'],
  katella:['East Katella Avenue','South State College Boulevard','East Howell Avenue'],
};

function course(route) {
  const guide=[];
  let node, origin, metres=0, next=0;
  for (const id of courses[route.id]) {
    const link=graph.links[Math.abs(id)];
    assert(id>=0 || link.twoWay, 'wrong way on '+link.label);
    const path=link.path(id<0), lane=path.laneCenter(Math.floor(path.lanes/2));
    const from=id<0?link.to:link.from;
    if (node===undefined) origin=from;
    else assert.equal(node,from,'disconnected at '+link.label);
    node=id<0?link.from:link.to;
    if (route.kind==='sprint') assert.equal(path.label,crossings[route.id][0]);
    let start=0, end=path.len;
    while (next<route.points.length) {
      const gate=route.points[next], q=graph.locate(gate.x,gate.z,gate.h);
      if (q.path!==path) break;
      const p=path.at(q.s,lane);
      assert(gap(gate,p)<0.05 && Math.cos(gate.h-p.h)>.999, 'off lane at '+gate.label);
      if (next===0) start=q.s;
      if (++next===route.points.length) end=q.s;
    }
    metres+=end-start;
    // Open the entry to the diagonal turn from Orangewood. Two offset
    // lane centres would otherwise give the guide a corner at the gutter.
    const guidePoint = s => path.at(s, lane-(id===636 ? s/path.len : id===790 ? Math.max(0,1-s/15) : 0)*1.4);
    for(let s=start;s<end;s+=1) guide.push(guidePoint(s));
    guide.push(guidePoint(end));
  }
  assert.equal(next,route.points.length,'legal route must reach every gate');
  assert.equal(Math.round(metres),route.metres);
  if (route.kind==='sprint') {
    const [,begin,end]=crossings[route.id];
    assert(graph.nodes.get(origin).some(e=>e.label===begin));
    assert(graph.nodes.get(node).some(e=>e.label===end));
  }
  if (route.kind==='delivery') {
    // The game recognises these two parking zones in Game.localVenue.
    assert(gap(guide[0],{x:-5140,z:-8340})<48);
    assert(gap(guide.at(-1),{x:-6621,z:-9343})<65);
  }
  return guide;
}

// Fixed-step driver on empty streets. Follow the centre of the lane, slowing
// for the exit from the parking aisle and braking to rest at photo and valet
// stops. Only the pedals and steering change after initial placement.
function drive(route,guide) {
  const car=new CarPhysics(), run=new ActivityRun(route,'open');
  const start=route.points[0], initial=graph.locate(start.x,start.z,start.h);
  let {path}=initial;
  car.placeAt(path,initial.s,path.laneCenter(path.laneOf(initial.d)),0);
  let along=0,tick=0,peak=0;
  const finish=guide.at(-1), timed=route.kind==='sprint';
  while ((!run.finished || (!timed && car.speed>.05)) && tick++<120*300) {
    for (let i=along+1;i<=Math.min(guide.length-1,along+8);i++)
      if (gap(guide[i],car)<gap(guide[along],car)) along=i;
    const distance=gap(car,finish), slow=route.id==='valet'&&(along<190 || (along>905 && along<960) || along>1980);
    const speed=Math.min(slow?4.5:12,timed?Infinity:Math.sqrt(6*Math.max(0,distance-2)));
    let aim=along;
    while(aim<guide.length-1 && gap(car,guide[aim])<(slow?6:12)) aim++;
    const dx=guide[aim].x-car.x,dz=guide[aim].z-car.z;
    const k=2*(dx*Math.cos(car.psi)-dz*Math.sin(car.psi))/Math.max(1,dx*dx+dz*dz);
    const steer=-Math.atan(2.7*k)/car.maxDelta();
    const throttle=Math.min(.65,Math.max(0,(speed-car.vx)*.4));
    const brake=Math.min(.7,Math.max(0,(car.vx-speed)*.35));
    car.step(1/120,{steer:Math.max(-1,Math.min(1,steer)),throttle,brake,handbrake:false},path,graph);
    const q=graph.locate(car.x,car.z,car.psi,path);
    path=q.path; car.s=q.s; car.d=q.d;
    assert.equal(car.impacts.length,0,`${route.id} hit curb at ${along}, ${car.x} ${car.z}`);
    assert(!graph.links[(-path.id-1)>>1].departure, 'unexpected freeway entry');
    peak=Math.max(peak,car.speed);
    run.step(1/120,car,throttle,30,false,false);
    if (run.phase==='photo' && car.speed<=.05) {
      assert(route.photoLook && Number.isFinite(gap(route.photoLook,car)));
      assert(run.shutter());
    }
  }
  assert(run.finished && peak>11, 'did not finish '+route.id);
  assert(gap(car,finish)<(timed?13:5));
  assert(timed || car.speed<=.05);
  assert.equal(run.settle(false),activityReward(route));
  assert.equal(run.settle(false),0,'duplicate payment');
  console.log(route.id,route.metres,'m',tick,'ticks, final speed',car.speed.toFixed(2),'m/s');
}

assert.deepEqual(ACTIVITY_ROUTES.map(r=>r.id),Object.keys(courses));
assert(!/Disney|Magic Way/i.test(JSON.stringify(ACTIVITY_ROUTES)));
for(const route of ACTIVITY_ROUTES) drive(route,course(route));
city.dispose();
