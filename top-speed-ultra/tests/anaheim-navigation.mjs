// node tests/anaheim-navigation.mjs — real directed streets, entry spurs,
// freeway reachability, venue approaches and missed turns, without WebGL.
import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const result=await build({
  stdin:{contents:`
    export { District } from './src/game/anaheim/District';
    export { StreetDirections } from './src/game/anaheim/StreetDirections';
    export { Network } from './src/game/world/Network';
    export { CITY_STARTS } from './src/game/settings';
    export { StudioDirections, studioCurb } from './src/game/studio-route';
    export { streamDistrict } from './src/game/house-street';
    export { STUDIO, VENUES, venueRoute, venueByName } from './src/game/venues';
    export { BAR_ROAD, LOT57_ROAD } from './src/game/venue-names';
    export { COURT_GUIDES } from './src/game/anaheim/Claudina';`,resolveDir:process.cwd()},
  define:{'import.meta.env':'{}'},format:'esm',platform:'node',bundle:true,write:false,
  plugins:[{name:'raw',setup(b) {
    b.onLoad({filter:/drive\.json$/},async ({path})=>({contents:await readFile(path,'utf8'),loader:'text'}));
  }}],
});
const {Network,District,CITY_STARTS,StreetDirections,StudioDirections,studioCurb,streamDistrict,STUDIO,venueByName,VENUES,venueRoute,BAR_ROAD,LOT57_ROAD,COURT_GUIDES}=
  await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
const net=await Network.load(),city=new District(undefined,undefined,net),graph=city.graph;
const edge=p=>graph.links[(-p.id-1)>>1];
const starts=CITY_STARTS.map(at=>city.start(at));
const gaps=new Set(['CA-73 North','CA-261 North']);
let routes=0,studioRoutes=0,turns=0,unreachable=0;
assert.equal(venueByName('Orangewood Studio'),STUDIO);
for(const target of [...net.mains,...VENUES,STUDIO]) {
  const nav=target===STUDIO ? new StudioDirections(graph,net) : new StreetDirections(graph,net,target);
  for(const {path,s} of starts) {
    if(gaps.has(target.label)) {
      assert(!nav.plan(path,s));
      for(const {departure:{ramp,rampStation}} of graph.ramps) assert(!net.route(ramp,rampStation,target));
      assert(net.paths.some(p=>!p.main && !p.prev && !p.inc.length && net.leadsTo(p)===target.label && net.route(p,4,target)));
      unreachable++;
      continue;
    }
    assert(nav.plan(path,s),nav.label);
    assert.equal(nav.legs[0].path,path);
    const legs=nav.legs.slice(),last=legs.at(-1);
    let distance=Infinity;
    for(const [i,leg] of legs.entries()) {
      const p=leg.path, from=i ? 0 : s, road=edge(p);
      assert(road.twoWay || road.path()===p,'wrong-way '+p.label);
      assert(leg.end>=from-6 && leg.end<=p.len+0.001);
      assert(nav.follow(p,from));
      const [caption,metres,direction,action,to]=nav.next(from);
      assert(caption && action && to && ['ahead','left','right'].includes(direction));
      assert(!/Disney|Magic Way/i.test(caption));
      const d=nav.distance(from);
      assert(d>=metres-0.001 && d<=distance+0.01);
      distance=d;
      if(!i) continue;
      // Demand exact source-node identity. Path.sample(len) interpolates
      // its partial 2 m last span, so compare control points directly.
      const prev=legs[i-1],points=edge(prev.path).data;
      const k=prev.path.ctrlS.findIndex(s=>Math.abs(s-prev.end)<0.001);
      assert(k>=0);
      const idx=prev.path.id%2===0 ? points.length-2*k-2 : 2+2*k;
      const begin=p.id%2===0 ? road.data.length-2 : 2;
      assert.deepEqual(points.slice(idx,idx+2),road.data.slice(begin,begin+2),'disconnected '+p.id);
      turns++;
    }
    if(target.main) {
      const {ramp,station,rampStation}=edge(last.path).departure;
      assert.equal(station,last.end);
      assert(net.route(ramp,rampStation,target)?.length);
    } else {
      const {x,z}=last.path.sample(last.end);
      if(target===STUDIO) {
        assert(studioCurb(last.path,x,z));
        assert(Math.hypot(x+5031.6,z+8358)<1);
        assert(!studioCurb(last.path,x,z+18));
        studioRoutes++;
        continue;
      }
      assert.equal(last.path.label,target.id==='lot57' ? LOT57_ROAD : BAR_ROAD);
      assert(target.id==='lot57' ? Math.hypot(x+5140,z+8340)<48 : Math.hypot(x+6621,z+9343)<65);
    }
    routes++;
  }
}
assert.equal(starts.length,8);
assert.equal(studioRoutes,8);
// Eight starts (the Studio curb is one), 20 directed mainlines (two disconnected) and two venues.
// Guard the inventory independently of the data the planner iterates.
assert.equal(net.mains.length,20);
assert.deepEqual(VENUES.map(v=>v.id),['lot57','stoppage']);
assert.equal(routes,160);
assert.equal(unreachable,16);

// Both directions must take the direct exit, including I-5 South's second ramp.
const freeway=[];
for (const [venue,main,ramp] of [[0,9,1142],[0,8,562],[0,0,1264],[1,0,124],[1,1,791]]) {
  const p=net.paths[main], j=p.out.find(j=>j.to===net.paths[ramp]);
  assert(j,`missing ${ramp} on ${p.label}`);
  const plan=venueRoute(net,p,j.s-500,VENUES[venue]);
  assert.equal(plan.junctions[0].to.id,ramp,p.label);
  assert.equal(plan.target.id,ramp===791 ? 573 : ramp);
  const street=new District(plan.target,plan.target.sample(plan.target.end-30),net);
  const entry=street.graph.entry.path(), nav=new StreetDirections(street.graph,net,VENUES[venue]);
  assert(nav.plan(entry,1));
  assert.equal(nav.legs.at(-1).path.label,venue ? BAR_ROAD : LOT57_ROAD);
  if (venue===0) {
    const drive=venueRoute(net,p,j.s-500,STUDIO);
    assert.equal(drive.target,plan.target,'the studio shares the mapped off-ramp');
    const towards=new StudioDirections(street.graph,net);
    assert(towards.plan(entry,1));
    const {path:road,end}=towards.legs.at(-1), q=road.sample(end);
    assert(studioCurb(road,q.x,q.z));
    assert(towards.follow(road,end+18),'route around a missed curb');
    assert(towards.legs[0].end>end+18);
  }
  // A freeway target must survive these same entrances. Confirm the
  // street plan ends on an actual on-ramp with a route in that direction.
  const east=net.mains.find(m=>m.label==='CA-91 East');
  const reroute=new StreetDirections(street.graph,net,east);
  assert(reroute.plan(entry,street.graph.entry.arrival.station));
  const final=reroute.legs.at(-1);
  const exit=street.graph.links[(-final.path.id-1)>>1].departure;
  assert(exit && net.route(exit.ramp,exit.rampStation,east)?.length);
  freeway.push(plan.target.id);
  street.dispose();
}
assert.equal(COURT_GUIDES.length,4);
for(const [i,id] of [696,747,746,745].entries()) {
  const p=graph.links[id].path(), at=COURT_GUIDES[i],post=p.at(p.len-17,p.edgeR+1.2);
  assert(Math.hypot(at.x-post.x,at.z-post.z)<.1,'sign off the kerb '+id);
  assert(Math.cos(at.approach-post.h)>.999,'wrong face '+id);
  const nav=new StreetDirections(graph,net,VENUES[1]);
  assert(nav.plan(p,3));
  assert.equal(nav.next(3)[2],at.turn===1 ? 'right' : 'left','wrong arrow '+id);
}

// CA-22 East takes the measured loop, West already has a real continuous
// ramp back onto the highway. Neither belongs to the Anaheim graph.
for (const [id,via,label] of [[339,128,'CA-22 East'],[1016,557,'CA-22 West']]) {
  const p=net.paths[id],q=net.paths[via];
  if(id===1016) {
    assert.equal(p.next,q);
    const a=p.sample(p.end),b=q.sample(0);
    assert(Math.hypot(a.x-b.x,a.z-b.z,a.y-b.y)<1);
  } else assert.equal(JSON.parse(await readFile('src/data/return-links.json','utf8'))[id],via);
  assert.equal(net.leadsTo(q),label);
  assert(net.route(q,0,net.mains.find(m=>m.label===label))?.length);
}
const north=net.mains.find(p=>p.label==='I-5 North');
const nav=new StreetDirections(graph,net,north);
const {path,s}=starts[2];
assert(nav.plan(path,s));
assert(nav.next(s)[3]==='Turn around','leave the dead-end parking aisle');
const harbor=graph.links[354].path();
assert(nav.follow(harbor,20),'reroute on an unrelated street');
assert.equal(nav.legs[0].path,harbor);
assert.equal(edge(nav.legs[1].path).departure.ramp.id,895);
const mouth=nav.legs[0].end;
assert(mouth>100 && mouth<harbor.len-100,'mid-block ramp');
assert(nav.follow(harbor,mouth+18),'missed a mid-block ramp');
assert(nav.legs[0].end>mouth+18,'must turn ahead, not behind');
assert.equal(nav.label,north.label);
assert(nav.plan(path,s),'a later selection can start afresh');
console.log({routes,studioRoutes,turns,unreachable,freeway,guides:COURT_GUIDES.length,missed:'Harbor Blvd',parking:'Lot 57'});

// The street and the walking page share the shop's footprint. Streaming it
// twice must add no draw call, overlapping warehouse or retained tile.
const curb=graph.links[632];
for (const reversed of [false,true]) {
  const p=curb.path(reversed), guide=new StudioDirections(graph,net);
  assert(guide.plan(p,3));
  assert.equal(guide.legs.length,1);
  const q=p.at(guide.legs[0].end,p.laneCenter(1));
  assert(studioCurb(p,q.x,q.z));
}
const block=()=>city.group.children.filter(child=>child.userData.studio);
const raw=new District(undefined,undefined,net);
raw.stream(-5032,-8358,25);
for(let i=0;i<2;i++) {
  streamDistrict(city,-5032,-8358,25);
  assert.equal(block().length,1);
  assert.equal(city.group.children.length,raw.group.children.length);
  assert(![...graph.lots.values()].flat().some(r=>r[0]===-49686 && r[1]===-83552));
  const geo=block()[0].geometry;
  assert(geo.userData.farCount>0 && geo.userData.farCount<=geo.index.count);
  assert(geo.attributes.position.array.every(Number.isFinite));
  streamDistrict(city,-5030,-8350,1);
  assert.equal(block()[0].geometry,geo);
  let released=false;
  geo.addEventListener('dispose',()=>{released=true;});
  streamDistrict(city,-6620,-9345,25);
  assert.equal(block().length,0);
  assert(released);
}
raw.dispose(); city.dispose();
console.log('PASS studio curb from both directions, three approaches, tile eviction and reload');
