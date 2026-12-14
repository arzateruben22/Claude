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
    export { VENUES } from './src/game/venues';`,resolveDir:process.cwd()},
  define:{'import.meta.env':'{}'},format:'esm',platform:'node',bundle:true,write:false,
  plugins:[{name:'raw',setup(b) {
    b.onLoad({filter:/drive\.json$/},async ({path})=>({contents:await readFile(path,'utf8'),loader:'text'}));
  }}],
});
const {Network,District,CITY_STARTS,StreetDirections,VENUES}=
  await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
const net=await Network.load(),city=new District(undefined,undefined,net),graph=city.graph;
const edge=p=>graph.links[(-p.id-1)>>1];
const starts=CITY_STARTS.map(at=>city.start(at));
const gaps=new Set(['CA-73 North','CA-261 North']);
let routes=0,turns=0,fallbacks=0;
for(const target of [...net.mains,...VENUES]) {
  const nav=new StreetDirections(graph,net,target);
  for(const {path,s} of starts) {
    if(gaps.has(target.label)) {
      assert(!nav.plan(path,s));
      for(const {departure:{ramp,station}} of graph.ramps) assert(!net.route(ramp,station,target));
      assert(net.paths.some(p=>!p.main && !p.prev && !p.inc.length && net.leadsTo(p)===target.label && net.route(p,4,target)));
      fallbacks++;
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
      const {ramp,station}=edge(last.path).departure;
      assert.equal(station,last.end);
      assert(net.route(ramp,station,target)?.length);
    } else {
      const {x,z}=last.path.sample(last.end);
      assert(target.id==='lot57' ? Math.hypot(x+5140,z+8340)<48 : Math.hypot(x+6621,z+9343)<65);
    }
    routes++;
  }
}
assert.equal(routes,60);
assert.equal(fallbacks,6);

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
console.log({routes,turns,fallbacks,missed:'Harbor Blvd',parking:'Lot 57'});
