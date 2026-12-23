// node tests/anaheim-side-streets.mjs — 120 Hz street approaches and rear camera coverage.
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const result=await build({
  stdin:{contents:`export {Network} from './src/game/world/Network';
    export {PerspectiveCamera} from 'three';
    export {ORIGIN} from './src/game/world/Path';
    export {CarPhysics} from './src/game/vehicle/Physics';
    export {District, ANAHEIM_EXITS} from './src/game/anaheim/District';
    export {RampView} from './src/game/anaheim/RampView';`,resolveDir:process.cwd()},
  define:{'import.meta.env':'{}'},format:'esm',platform:'node',bundle:true,write:false,
  plugins:[{name:'raw',setup(b) {
    b.onLoad({filter:/drive\.json$/},({path})=>({contents:readFileSync(path,'utf8'),loader:'text'}));
  }}],
});
const {PerspectiveCamera,ORIGIN,Network,CarPhysics,District,ANAHEIM_EXITS,RampView}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
const net=await Network.load();
const city=new District(undefined,undefined,net), {graph}=city;
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
let approaches=0, ticks=0, peakOffset=0, firstSeen=0;

// Drive from each legal direction at the mouth of each spur, including
// streets where the ramp branches at an interior control point. Follow the
// lane with steering and pedals only, without placing the car on the spur.
function drive(road,street,s) {
  const local=road.path(), {ramp,rampStation:station}=road.departure;
  const car=new CarPhysics(), guide=[], start=Math.max(.01,s-35);
  const tight=Math.cos(street.heading(s)-local.heading(0))<-.5;
  // Open up the sharp right from South Anaheim Boulevard, a one-way.
  const lane=street.laneCenter(tight && street.lanes===2 ? 0 : Math.floor(street.lanes/2));
  const speed=tight ? 4 : 4.5, label=street.id+' to '+ramp.id;
  car.placeAt(street,start,lane,speed);
  for(let t=start;t<s;t+=.5) guide.push(street.at(t,lane));
  for(let t=0;t<local.len;t+=.5) guide.push(local.at(t,0));
  let path=street, along=0, seen=false;
  for(let step=0;step<120*40;step++) {
    for(let i=along+1;i<Math.min(guide.length,along+14);i++)
      if(gap(guide[i],car)<gap(guide[along],car)) along=i;
    let aim=along;
    while(aim<guide.length-1 && gap(guide[aim],car)<7) aim++;
    const dx=guide[aim].x-car.x, dz=guide[aim].z-car.z;
    const k=2*(dx*Math.cos(car.psi)-dz*Math.sin(car.psi))/Math.max(1,dx*dx+dz*dz);
    const steer=-Math.atan(2.7*k)/car.maxDelta();
    const throttle=Math.max(0,Math.min(.5,.4*(speed-car.vx)));
    const brake=Math.max(0,Math.min(.7,.4*(car.vx-speed)));
    car.step(1/120,{steer:Math.max(-1,Math.min(1,steer)),throttle,brake,handbrake:false},path,graph);
    ticks++;
    assert(!car.grinding && !car.impacts.length,'curb '+label+' @ '+step);
    const q=graph.locate(car.x,car.z,car.psi,path);
    path=q.path; car.s=q.s; car.d=q.d;
    if(path!==local) {
      assert(!graph.links[(-path.id-1)>>1].departure,'wrong ramp '+label);
      continue;
    }
    if(!seen) { firstSeen=Math.max(firstSeen,q.s); seen=true; }
    const j=ramp.project(car.x,car.z,road.departure.start+car.s);
    if(j.s<station) continue;
    assert(Math.abs(j.d)<.4 && car.vx>.5 && Math.cos(car.psi-ramp.heading(station))>.98,label);
    peakOffset=Math.max(peakOffset,Math.abs(j.d));
    approaches++;
    return;
  }
  assert.fail('No handoff '+label);
}

for(const road of graph.ramps) {
  const [,,x,z]=road.data, count=approaches;
  for(const link of graph.near(x/10,z/10)) {
    if(link.departure) continue;
    for(let i=2;i<link.data.length;i+=2) if(link.data[i]===x && link.data[i+1]===z) {
      for(const reverse of link.twoWay ? [true,false] : [false]) {
        const p=link.path(reverse), s=p.ctrlS[reverse ? p.ctrlS.length-i/2 : i/2-1];
        if(s>0) drive(road,p,s);
      }
    }
  }
  assert(approaches>count,'No approach to '+road.departure.ramp.id);
}
assert.equal(graph.ramps.length,48);
assert.equal(approaches,61);
assert(firstSeen<7);
console.log('PASS', {approaches,ticks,peakOffset,firstSeen});

// Use the actual transfer planes, both aspect ratios and a floating
// origin. Check look back through the fog and retirement independently
// of the route the car takes past the seam.
const camera=new PerspectiveCamera(62,1,.05,1600);
let seams=0, samples=0;
function check(view) {
  const a=view.anchor, sn=Math.sin(a.h), cs=Math.cos(a.h);
  ORIGIN.x=Math.round(a.x); ORIGIN.z=Math.round(a.z);
  const eye=(s,l=0,back=true)=>{
    const x=a.x+s*sn+l*cs, z=a.z+s*cs-l*sn, dir=back ? -1 : 1;
    camera.position.set(x-ORIGIN.x,a.y+1.4,z-ORIGIN.z);
    camera.lookAt(camera.position.x+dir*sn,a.y+1.4,camera.position.z+dir*cs);
    return [x,z,camera];
  };
  for(const aspect of [375/812,1440/810]) {
    camera.aspect=aspect; camera.updateProjectionMatrix();
    for(let s=.25;s<325;s+=.5) {
      const pose=eye(s);
      assert.equal(view.inView(...pose,true),s<320,'Ultra '+view.ramp.id+' at '+s);
      assert.equal(view.inView(...pose,false),s<=150,'High '+view.ramp.id+' at '+s);
      samples++;
    }
    assert(!view.inView(...eye(180,0,false),true),'looking away');
    assert(!view.inView(...eye(8,205),true),'loop across cut');
    const stale=eye(200);
    camera.position.x+=31;
    assert(!view.inView(...stale,true),'teleport');
  }
  seams++;
}
for(const {departure:{ramp,rampStation:station}} of graph.ramps) check(new RampView(ramp,station,net,city));
for(const [id,[,,end]] of Object.entries(ANAHEIM_EXITS)) {
  const ramp=net.paths[id], view=new RampView(ramp,Math.min(end,ramp.end)-30,net);
  check(view);
  view.city.dispose();
}
city.dispose();
assert.equal(seams,83);
console.log('PASS rear cameras',{seams,samples});
