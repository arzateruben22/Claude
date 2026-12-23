// node tests/anaheim-network.mjs — actual off-ramp, street and on-ramp routes, no browser or external data.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';
const bundle=await build({
  stdin:{resolveDir:process.cwd(),contents:`
    export { District, cityExit, ANAHEIM_EXITS } from './src/game/anaheim/District';
    export { StreetDirections } from './src/game/anaheim/StreetDirections';
    export { VENUES, venueRoute } from './src/game/venues';
    export { Network } from './src/game/world/Network';
    export { CarPhysics } from './src/game/vehicle/Physics';
    export { LOT57_ROAD, BAR_ROAD } from './src/game/venue-names';`},
  platform:'node',format:'esm',bundle:true,write:false,define:{'import.meta.env':'{}'},
  plugins:[{name:'raw',setup(b) {
    b.onLoad({filter:/drive\.json$/},({path})=>({contents:readFileSync(path,'utf8'),loader:'text'}));
  }}],
});
const { District, cityExit, ANAHEIM_EXITS, StreetDirections, VENUES, venueRoute, Network, CarPhysics, LOT57_ROAD, BAR_ROAD }=
  await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
// Every new local span must exist verbatim in a licensed, directional
// source polyline. This rejects invented connectors across missing data.
const read=name=>JSON.parse(readFileSync('src/data/anaheim/'+name+'.json'));
const city=read('streets-city'), driveMap=read('drive'), spans=new Set();
assert.equal(city.attribution,driveMap.attribution);
assert.match(city.attribution,/OpenStreetMap.*ODbL/);
for (const road of city.seg) {
  if(!['residential','living_street','unclassified'].includes(city.dict.cls[road.c])) continue;
  let x=road.p[0],z=road.p[1];
  for (let i=2;i<road.p.length;i+=2) {
    const u=x+road.p[i],w=z+road.p[i+1];
    if (road.ow!==-1) spans.add([x,z,u,w].join());
    if (road.ow!==1) spans.add([u,w,x,z].join());
    x=u; z=w;
  }
}
const locals=driveMap.roads.slice(...driveMap.residential);
assert.equal(locals.length,67);
let verified=0;
for (const road of locals) for(let i=2;i<road.length-2;i+=2) {
  const [x,z,u,w]=road.slice(i,i+4);
  assert(spans.has([x,z,u,w].join()),'unmapped local span');
  if (road[1]<0) assert(spans.has([u,w,x,z].join()),'wrong-way local span');
  verified++;
}
console.log('Mapped residential links',locals.length,'verified spans',verified);
const net=await Network.load();
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const label=site=>site.id==='lot57'?LOT57_ROAD:BAR_ROAD;
const traces=[];
const expected={stoppage:[[0,124],[1,573]],lot57:[[8,562],[9,1142]]};
// Aim down the mapped centrelines. Use only steering and pedals after
// each departure. A road crossing, corner or curb that traps the car fails.
function drive(graph,legs,initial,arrival,departure) {
  const car=new CarPhysics(), guide=[], start=legs[0].path;
  const begin=arrival ? arrival.ramp : start;
  const origin=arrival ? arrival.rampStation-8 : initial;
  const speed=5, range=Array(61), height=Array(61);
  let cut=-1;
  if (arrival) for(let s=origin;s<arrival.rampStation;s+=.5) guide.push(begin.at(s,0));
  for(const [i,{path,end}] of legs.entries()) {
    for(let t=i?0:initial;t<end;t+=.5) guide.push(path.at(t,0));
  }
  if (departure) for(let s=departure.rampStation;s<=departure.rampStation+6;s+=.5) guide.push(departure.ramp.at(s,0));
  const goal=guide.at(-1);
  car.placeAt(begin,origin,0,speed);
  let path=begin,index=0,switched=false,peak=0,travel=0;
  for(let tick=0;tick<guide.length*20;tick++) {
    for(let i=index+1;i<Math.min(guide.length,index+16);i++)
      if(gap(guide[i],car)<gap(guide[index],car)) index=i;
    let aim=index;
    while(aim<guide.length-1 && gap(car,guide[aim])<7) aim++;
    const dx=guide[aim].x-car.x,dz=guide[aim].z-car.z;
    const k=2*(dx*Math.cos(car.psi)-dz*Math.sin(car.psi))/Math.max(1,dx*dx+dz*dz);
    const steer=-Math.atan(2.7*k)/car.maxDelta();
    const throttle=Math.max(0,Math.min(.5,.4*(speed-car.vx)));
    const brake=Math.max(0,Math.min(.7,.4*(car.vx-speed)));
    const {x,y,z}=car;
    car.step(1/120,{steer:Math.max(-1,Math.min(1,steer)),throttle,brake,handbrake:false},path,path.id<0?graph:net);
    const reason=' at tick '+tick+', road '+path.id;
    assert(!car.grinding && !car.impacts.length,'curb'+reason);
    const d=Math.hypot(x-car.x,z-car.z);
    assert(d>.025 && d<.055,'discontinuous frame'+reason);
    travel+=d;
    if (arrival && path===begin && car.s>=arrival.rampStation) {
      const q=start.project(car.x,car.z,initial);
      path=start; car.s=q.s; car.d=q.d; switched=true;
    } else if(path.id<0) {
      const q=graph.locate(car.x,car.z,car.psi,path);
      path=q.path;car.s=q.s;car.d=q.d;
      const link=graph.links[(-path.id-1)>>1];
      if (link.departure) {
        assert.equal(link.departure.ramp.id,departure?.ramp.id,'wrong ramp'+reason);
        const {ramp,station,rampStation,start,rise}=link.departure, hit=ramp.project(car.x,car.z,start+car.s);
        const u=Math.max(0,Math.min(1,(hit.s-start)/station));
        car.y=path.height(car.s)+rise*u*u*(3-2*u);
        if(hit.s>=rampStation) {
          assert(Math.abs(hit.d)<.4 && Math.cos(car.psi-ramp.heading(rampStation))>.98,'missed handoff'+reason);
          path=ramp; car.s=hit.s; car.d=hit.d; car.y=ramp.height(hit.s); switched=true;
        }
      }
    }
    if(switched && cut===-1) cut=tick;
    if (cut<0 || tick<=cut+30) {
      range[tick%61]=d*1000;
      height[tick%61]=Math.abs(y-car.y)*1000;
    }
    peak=Math.max(peak,Math.abs(y-car.y));
    assert(peak<.02,'height jump'+reason);
    if(index>=guide.length-5 && gap(car,goal)<1.4) {
      assert(switched,'no handoff');
      assert.equal(path.id,departure?.ramp.id??legs.at(-1).path.id,'missed goal');
      assert(cut>=30 && tick>=cut+30);
      const ordered=a=>a.map((_,i)=>a[(cut+i-30)%61]);
      traces.push({id:(arrival??departure).ramp.id,range:ordered(range),height:ordered(height)});
      return {ticks:tick+1,metres:Math.round(travel),peakMm:Math.round(1000*peak)};
    }
  }
  assert.fail('route did not reach destination');
}

for (const venue of VENUES) for (const [main,id] of expected[venue.id]) {
  const ramp=net.paths[id], freeway=net.paths[main];
  const route=net.route(freeway,0,ramp);
  assert(route?.length,'no route to '+id);
  const nav=venueRoute(net,freeway,route[0].s-100,venue);
  assert.equal(nav?.target.id,id);
  const station=Math.min(ramp.end,ANAHEIM_EXITS[id][2])-30;
  const district=new District(ramp,ramp.at(station,0),net), {graph}=district;
  const entry=graph.entry.path(), initial=graph.entry.arrival.station;
  const inbound=new StreetDirections(graph,net,venue);
  assert(inbound.plan(entry,initial));
  const park=inbound.legs.at(-1);
  assert.equal(park.path.label,label(venue));
  const road=graph.links[(-park.path.id-1)>>1];
  const back=road.path(true);
  const outbound=new StreetDirections(graph,net,freeway);
  assert(outbound.plan(back,back.len-park.end));
  const end=outbound.legs.at(-1), leave=graph.links[(-end.path.id-1)>>1].departure;
  assert.equal(leave.ramp.label,freeway.label);
  assert(net.route(leave.ramp,leave.rampStation,freeway)?.length);
  console.log(freeway.label,venue.id,'in',id,drive(graph,inbound.legs,initial,graph.entry.arrival));
  console.log(freeway.label,venue.id,'out',leave.ramp.id,drive(graph,outbound.legs,back.len-park.end,undefined,leave));
  district.dispose();
}

// Every exit, including both directions of each new through interchange,
// must offer an actual directed route to each venue lot.
const exits=Object.keys(ANAHEIM_EXITS).map(Number);
assert.equal(exits.length,35);
for(const id of [203,383,525,577,929,1020,1188]) assert(exits.includes(id));
let through=0;
for(const id of exits) {
  const ramp=net.paths[id],station=Math.min(ramp.end,ANAHEIM_EXITS[id][2])-30;
  const district=new District(ramp,ramp.at(station,0),net), {graph}=district;
  assert.equal(cityExit(id,station),ANAHEIM_EXITS[id]);
  const departure=graph.ramps.find(link=>link.departure.ramp===ramp)?.departure;
  if(departure) {
    assert(departure.start>station && departure.rampStation===departure.start+departure.station);
    // A through ramp is one freeway path on both sides of the city.
    // Rejoining it must never retrigger the off-ramp behind the car.
    assert.equal(cityExit(id,departure.rampStation),undefined);
    assert.equal(cityExit(id,ramp.end),undefined);
    through++;
  }
  for(const venue of VENUES) {
    const nav=new StreetDirections(graph,net,venue);
    assert(nav.plan(graph.entry.path(),graph.entry.arrival.station),id+' to '+venue.id);
    assert.equal(nav.legs.at(-1).path.label,label(venue));
  }
  district.dispose();
}
assert.equal(through,9);
console.log('PASS 8 physics drives,',through,'through ramps and',exits.length*VENUES.length,'exit-to-venue itineraries');

// One half-second at each transition. These are fixed-step displacements,
// never performance samples. Optional SVG uses the same data as the checks.
if (process.argv.includes('--plot')) {
  const parts=[`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 375 540" role="img" aria-label="Continuous 120 Hz motion through eight freeway joins">
  <style>text{fill:#d7e2f8;font:12px system-ui} .name{font-weight:bold;fill:white}</style>
  <rect width="375" height="540" rx="10" fill="#111c2d"/>
  <text x="12" y="24" class="name">Anaheim · 61 ticks per join at 120 Hz</text>
  <text x="12" y="46">Ramp</text><text x="90" y="46">Travel</text><text x="236" y="46">Vertical step</text>
  <text x="90" y="63">0–55 mm</text><text x="236" y="63">0–20 mm</text>`];
  for(const [row,{id,range,height}] of traces.entries()) {
    const y=106+row*53;
    parts.push(`<text x="12" y="${y-11}">${row%2?'Out':'In'} ${id}</text>`);
    for(const [x,values,limit,stroke] of [[90,range,55,'#54dbeb'],[236,height,20,'#fac575']]) {
      const points=values.map((value,i)=>[x+i*2,(y-30*value/limit).toFixed(2)].join()).join(' ');
      parts.push(`<path d="M${x} ${y}h120m-60 0v-30" fill="none" stroke="#61748d"/>
      <polyline fill="none" stroke="${stroke}" stroke-width="1.7" points="${points}"/>`);
    }
  }
  parts.push('<text x="12" y="510">Centre line marks the handoff, ±250 ms.</text>',
    '<text x="12" y="528">Simulated motion only. No device timings.</text></svg>');
  writeFileSync('tests/out/r7-network.svg',parts.join('\n'));
}
