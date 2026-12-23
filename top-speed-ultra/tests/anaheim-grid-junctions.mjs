// Offline checks for source geometry, intersections and directed access to the grid.
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const read=name=>JSON.parse(readFileSync('src/data/anaheim/'+name+'.json','utf8'));
const city=read('streets-city'), drive=read('drive');
const original=971; // Last existing venue-district ID is 970.
const roads=['La Palma Avenue','Lincoln Avenue','Ball Road','Katella Avenue','Orangewood Avenue',
  'Euclid Street','Brookhurst Street','Harbor Boulevard','Anaheim Boulevard','State College Boulevard'];
const street=name=>roads.indexOf((name||'').replace(/^(North|South|East|West) /,''));
const directed=new Set(), crossings=new Map(), nodes=[];
for(let i=0,x=0,z=0;i<city.conn.length;i+=2) {
  nodes.push((x+=city.conn[i])+1e6*(z+=city.conn[i+1]));
}
for(const layer of [city,read('resort-slice'),read('slice')]) {
  for(const seg of layer.seg) {
    const name=street(layer.dict.name[seg.n]);
    if(layer===city && name>=0) for(let k=1;k<seg.k?.length;k+=2) {
      const node=nodes[seg.k[k]];
      if(!crossings.has(node)) crossings.set(node,new Set());
      crossings.get(node).add(name);
    }
    let [x,z]=seg.p;
    for(let i=2;i<seg.p.length;i+=2) {
      const u=x+seg.p[i],w=z+seg.p[i+1];
      if(seg.ow!==-1) directed.add([x,z,u,w].join());
      if(seg.ow!==1) directed.add([u,w,x,z].join());
      x=u; z=w;
    }
  }
}
assert.match(drive.attribution,/OpenStreetMap.*ODbL/);
assert.equal(drive.attribution,city.attribution);
let checked=0;
for(const [id,r] of drive.roads.entries()) if(id>=original) {
  for(let i=2;i<r.length-2;i+=2) {
    const [a,b,x,z]=r.slice(i,i+4);
    // The municipal boundary splits a Resort segment 3.1 m before its
    // next vertex. Require both original spans and a cut within half of
    // one decimetre of the surveyed line, with no gap between the slices.
    if(street(drive.names[r[0]])===4 && a===-82469 && x===-80885) {
      const u=-80854,w=-84147;
      assert(directed.has([a,b,u,w].join()) && directed.has([u,w,a,b].join()));
      assert(directed.has([x,z,u,w].join()) && directed.has([u,w,x,z].join()));
      assert(Math.abs((x-a)*(w-b)-(z-b)*(u-a))/Math.hypot(u-a,w-b)<.5);
    } else {
      assert(directed.has([a,b,x,z].join()),'unmapped span on '+id);
      if(r[1]<0) assert(directed.has([x,z,a,b].join()),'wrong direction on '+id);
    }
    checked++;
  }
}
assert(checked>=3502);
const output=await build({
  stdin:{contents:"export { StreetGraph } from './src/game/anaheim/StreetGraph'; export { CITY_STARTS } from './src/game/settings';",resolveDir:process.cwd()},
  define:{'import.meta.env':'{}'},format:'esm',platform:'node',bundle:true,write:false,
  plugins:[{name:'raw',setup(b) {
    b.onLoad({filter:/drive\.json$/},({path})=>({contents:readFileSync(path,'utf8'),loader:'text'}));
  }}],
});
const {StreetGraph,CITY_STARTS}=await import('data:text/javascript;base64,'+Buffer.from(output.outputFiles[0].contents).toString('base64'));
const graph=new StreetGraph();
const pairs=new Set();
let shared=0;
for(const [key,names] of crossings) if(names.size>=2) {
  const actual=graph.nodes.get(key);
  for(const id of names) {
    assert(actual?.some(link=>street(link.label)===id),'missing '+roads[id]+' at '+key);
  }
  shared++;
  pairs.add([...names].sort().join());
}
assert.equal(shared,69);
assert.equal(pairs.size,22);

// Reach the extension and return to every start without leaving the city.
// A divided street can link two different terminal nodes by a turnaround.
const next=new Map(),prev=new Map();
function add(a,b) {
  if(!next.has(a)) next.set(a,[]);
  if(!prev.has(b)) prev.set(b,[]);
  next.get(a).push(b);
  prev.get(b).push(a);
}
for(const e of graph.links) {
  add(e.from,e.to);
  if(e.twoWay) add(e.to,e.from);
}
for(const [path,loop] of graph.returns) {
  const e=graph.links[(-path.id-1)>>1];
  add(e.path()===path?e.to:e.from,loop.street.path()===loop.target?loop.street.from:loop.street.to);
}
function travel(start,arcs) {
  const seen=new Set([start]);
  for(const k of seen) for(const v of arcs.get(k)??[]) seen.add(v);
  return seen;
}
for(const start of CITY_STARTS) {
  const {path}=graph.locate(start.x,start.z,start.h);
  const at=graph.links[(-path.id-1)>>1], forward=path===at.path();
  const outward=travel(forward?at.to:at.from,next), home=travel(forward?at.from:at.to,prev);
  for(const e of graph.links.slice(original)) {
    assert(outward.has(e.from) && home.has(e.to),start.label+' disconnected from '+e.id);
  }
}
console.log(checked,'source spans,',shared,'junction nodes across',pairs.size,'street pairs,',
  graph.links.length-original,'new links accessible both ways from',CITY_STARTS.length,'city starts');
