// node tests/anaheim-routes.mjs — drive every route on the offline city graph.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

const result=await build({
  stdin:{contents:`export { Network } from './src/game/world/Network';
    export { Traffic } from './src/game/traffic/Traffic';
    export { DENSITY,defaults,trafficFor } from './src/game/settings';
    export { approaches,STOP,canDrive } from './src/game/anaheim/Signals';
    export { SPEC,CarPhysics } from './src/game/vehicle/Physics';
    export { District } from './src/game/anaheim/District';
    export { ACTIVITY_ROUTES } from './src/game/anaheim/ActivityRoutes';
    export { ActivityRun, activityReward } from './src/game/anaheim/Activities';`,resolveDir:process.cwd()},
  define:{'import.meta.env':'{}'},format:'esm',platform:'node',bundle:true,write:false,
  plugins:[{name:'raw',setup(b) {
    b.onLoad({filter:/drive\.json$/},({path})=>({contents:readFileSync(path,'utf8'),loader:'text'}));
  }}],
});
const { Network, SPEC,CarPhysics, Traffic, DENSITY,defaults,trafficFor,approaches,STOP,canDrive,District, ACTIVITY_ROUTES, ActivityRun, activityReward } =
  await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
const net=await Network.load(), traffic=new Traffic(net);
const gap = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);

// Independent course descriptions from drive.json. A negative id traverses
// a two-way road in reverse. Following the arrows matters on divided roads.
const courses = {
  harbor:[33,34,32,69,70,71],
  // The new residential junction splits the original 668 centreline.
  katella:[668,957,669,670],
  valet:[-880,-630,-627,624,-639,-640,-638,635,636,790,791,773,777,772,698,751,747,746],
  'photo-resort':[35], 'photo-stadium':[643,953], 'photo-claudina':[745],
};
const crossings = {
  harbor:['South Harbor Boulevard','West Katella Avenue','West Manchester Avenue'],
  katella:['East Katella Avenue','South State College Boulevard','East Howell Avenue'],
};

function course(route,graph,density) {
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
    // In traffic leave room for the cars parked along the curb lane of
    // Orangewood and Anaheim Way. Link 635 has curb parking right after
    // the median, before the end of the bend. Move over as it starts.
    const guidePoint = s => {
      const laneChange = !density ? 0 : id===624 || id===635
        ? Math.max(0,Math.min(1,(s-(id===635 ? 4 : 16))/26,(path.len-s-6)/28))
        : id===790 ? Math.max(0,Math.min(1,(s-24)/35))
        : [791,773,777,772].includes(id) ? 1
        : id===698 ? Math.max(0,1-s/30)*.5 : 0;
      return path.at(s, lane-laneChange*1.7-(id===636 ? s/path.len : id===790 ? Math.max(0,1-s/15) : 0)*1.4);
    };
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

// Use the same swept contacts as Free Drive, including both previous poses.
function contacts(car,dt) {
  const {x,y,z,psi,px,pz,ppsi,altitude,vx,vy}=car, sn=Math.sin(psi), cs=Math.cos(psi);
  return traffic.collide({x,y,z,psi,px,pz,ppsi,altitude,v:vx,len:2*SPEC.halfL,wid:2*SPEC.halfW,
    wx:sn*vx+cs*vy,wz:cs*vx-sn*vy},dt);
}

// Fixed-step driver. Follow the centre of the lane, slowing
// for the exit from the parking aisle and braking to rest at photo and valet
// stops. Only the pedals and steering change after initial placement.
function drive(route,density,delay=0) {
  const city=new District(undefined,undefined,net), {graph}=city, guide=course(route,graph,density);
  const dt=1/120, cars=traffic.cars;
  cars.length=0;
  const lights=new Map();
  for(const id of courses[route.id]) {
    for(const a of approaches(graph,graph.links[Math.abs(id)])) lights.set(a.path,a.phaseHeading);
  }
  const car=new CarPhysics(), run=new ActivityRun(route,'open');
  const start=route.points[0], initial=graph.locate(start.x,start.z,start.h);
  let {path}=initial;
  // The turn onto Dupont is the last point of the first, metre-spaced leg.
  const exitIndex=Math.ceil(path.len-initial.s);
  const leftTurn=route.kind==='delivery' ? exitIndex+Math.ceil(graph.links[630].path().len)+2 : 0;
  car.placeAt(path,initial.s,path.laneCenter(path.laneOf(initial.d)),0);
  let along=0,tick=0,peak=0;
  const finish=guide.at(-1), timed=route.kind==='sprint';
  let count=0, moving=0, parked=0, active=0;
  let stalled=0;
  while ((!run.finished || (!timed && car.speed>.05)) && tick++<120*(density?420:300)) {
    stalled=car.speed<.2 ? stalled+1 : 0;
    assert(stalled<36*120,route.id+' '+density+' blocked for a full cycle at '+along);
    for (let i=along+1;i<=Math.min(guide.length-1,along+8);i++)
      if (gap(guide[i],car)<gap(guide[along],car)) along=i;
    const distance=gap(car,finish), slow=route.id==='valet'&&(along<190 || (along>905 && along<960) || along>1980);
    let speed=Math.min(slow?4.5:12,timed?Infinity:Math.sqrt(6*Math.max(0,distance-2)));
    if(density) {
      const light=lights.get(path), dist=path.len-car.s-STOP-2.5;
      const red=light!==undefined && dist>=-.8 && !canDrive(light,city.time);
      if(red) speed=Math.min(speed,Math.sqrt(7*Math.max(0,dist)));
      // Keep space to the next bumper, including the shuttle's longer body.
      const sn=Math.sin(car.psi),cs=Math.cos(car.psi);
      for(const c of cars) {
        const dx=c.x-car.x,dz=c.z-car.z;
        const ahead=sn*dx+cs*dz;
        if (ahead<1 || ahead>32 || Math.abs(cs*dx-sn*dz)>2.25) continue;
        const space=ahead-SPEC.halfL-traffic.classes[c.cls].len/2-2.5;
        speed=Math.min(speed,Math.sqrt(Math.max(0,8*space)));
      }
      // Yield at the end of the parking aisle until there's a turning gap.
      if(route.id==='valet' && along>=exitIndex-39 && along<=exitIndex-9) {
        const exit=guide[exitIndex];
        for(const c of cars) {
          const toExit=(exit.x-c.x)*Math.sin(c.h)+(exit.z-c.z)*Math.cos(c.h);
          if (c.v<1 || toExit < -6 || gap(c,exit)>50 || Math.abs(Math.sin(c.h-car.psi))<.4) continue;
          if(toExit/c.v < (exitIndex-along)/4.5 + 3) speed=Math.min(speed,Math.sqrt(7*Math.max(0,exitIndex-10-along)));
        }
      }
      // A left from Dupont must also yield to a driver approaching on
      // the opposite carriageway. The new street seeds exercise this gap.
      if(leftTurn && along>=leftTurn-32 && along<leftTurn-9) {
        const turn=guide[leftTurn];
        for(const c of cars) {
          const ahead=(turn.x-c.x)*Math.sin(c.h)+(turn.z-c.z)*Math.cos(c.h);
          if(c.v<1 || ahead< -3 || ahead>58 || Math.cos(c.h-car.psi)>-.7 || Math.abs(c.x-turn.x)>8) continue;
          if(ahead/c.v < (leftTurn-along)/4.5+2) speed=Math.min(speed,Math.sqrt(7*Math.max(0,leftTurn-along-11)));
        }
      }
      if(tick<=delay*120) speed=0;
    }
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
    assert(!graph.links[(-path.id-1)>>1].departure, 'unexpected freeway entry '+along);
    peak=Math.max(peak,car.speed);
    if(density){
      city.time+=dt;
      city.traffic.step(dt,city.time,cars,car.x,car.z,DENSITY[density].perKmLane,true,undefined,route);
      count=Math.max(count,cars.length);
      if(tick%120===0)moving=Math.max(moving,cars.filter(c=>c.v>1).length);
      if(tick%120===0)parked=Math.max(parked,cars.filter(c=>c.v0===0).length);
      assert.equal(contacts(car,dt),0,route.id+' '+density+' traffic collision at '+along);
    }
    if(!run.finished && tick>delay*120) active+=dt;
    const red=!!density && timed && car.speed<.1 && city.sprintRed(path,car,cars);
    run.step(dt,car,throttle,30,false,false,red);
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
  if(density) {
    assert.equal(city.traffic.density,DENSITY[density].perKmLane);
    assert(count>0 && moving>0, 'no moving traffic');
    const {waited,elapsed}=run.view(car);
    assert(Math.abs(active-elapsed-waited)<dt,'missing driving time');
    if(route.id==='harbor') assert(waited>1,'missed red light');
    if(!timed) assert.equal(waited,0);
    console.log(route.id,density,delay+'s start delay',count+' cars',moving+' moving',parked+' parked',
      'seconds',active.toFixed(2),'red excluded',waited.toFixed(2),'clock',elapsed.toFixed(2));
  } else {
    console.log(route.id,route.metres,'m',tick,'ticks, final speed',car.speed.toFixed(2),'m/s');
  }
  city.dispose();
}

// A real northbound Harbor approach. A stationary driver gets time back
// only on red, facing forward before the stripe or behind a stopped queue.
function signals() {
  const city=new District(undefined,undefined,net), path=city.graph.links[34].path();
  const s=path.len-STOP-2.5, stop={s,d:0,psi:path.heading(s)};
  const lead={path,s,d:0,v:0,v0:12};
  city.time=6; assert(!city.sprintRed(path,stop,[]),'green');
  city.time=15; assert(!city.sprintRed(path,stop,[]),'amber');
  city.time=20; assert(city.sprintRed(path,stop,[]),'red');
  assert(!city.sprintRed(path,{...stop,psi:stop.psi+Math.PI},[]),'backwards');
  assert(!city.sprintRed(path,{...stop,s:s+4},[]),'past stripe');
  const queue={...stop,s:s-8};
  assert(!city.sprintRed(path,queue,[]),'empty road');
  assert(!city.sprintRed(path,queue,[{...lead,d:3.66}]),'other lane');
  assert(!city.sprintRed(path,queue,[{...lead,v0:0}]),'parked');
  assert(city.sprintRed(path,queue,[lead]),'queue on red');
  city.time=36; assert(!city.sprintRed(path,queue,[lead]),'queue on green');
  city.dispose();
}

assert.deepEqual(ACTIVITY_ROUTES.map(r=>r.id),Object.keys(courses));
assert(!/Disney|Magic Way/i.test(JSON.stringify(ACTIVITY_ROUTES)));
signals();
for(const route of ACTIVITY_ROUTES) drive(route);
// The actual offline default is Light. Moderate and Heavy reach the same
// 32-car city cap, so launch four seconds apart for another signal phase.
const normal=trafficFor('free',defaults());
assert.equal(normal,'light');
for(const density of [normal,'moderate','heavy']) {
  for(const route of ACTIVITY_ROUTES) drive(route,density,density==='moderate'?4:0);
}
