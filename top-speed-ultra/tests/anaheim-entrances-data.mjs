// Verify the offline entrance selection against the driveable Paths in both graphs.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { audit, connectors, network } from '../tools/anaheim/entrances.mjs';

const read = async name => JSON.parse(await readFile('src/data/anaheim/'+name+'.json'));
const net = await network(), {entrances,evidence} = audit(net);
assert.deepEqual(entrances,await read('drive-entrances'));
assert.equal(evidence.length,31);
assert.deepEqual(entrances[472],[-55481,-80370,0]);
assert.deepEqual(evidence.find(e=>e.path===472).chain,[472,850,643,0]);

// Isolate the real State College junction. A coincident point with another
// connector ID, wrong-way street or reversed ramp cannot authorize a turn.
const slice = await read('slice');
const road = {...slice.seg[743],k:[10,0]}, link = {...slice.seg[760],k:[0,0]};
const fixture = (a,b) => connectors({dict:slice.dict,conn:[...link.p.slice(0,2),0,0],seg:[a,b]});
assert.equal(fixture(road,link).length,1);
for (const change of [{ow:-1},{ow:0},{uc:1},{s:undefined},{k:[0,1]}])
  assert.equal(fixture(road,{...link,...change}).length,0);
assert.equal(fixture({...road,ow:-1},link).length,0);

const result = await build({
  stdin:{contents:"export { StreetGraph } from './src/game/anaheim/StreetGraph'; export { CITY_STARTS } from './src/game/settings'",resolveDir:process.cwd()},
  define:{'import.meta.env':'{}'}, format:'esm', platform:'node', bundle:true, write:false,
  plugins:[{name:'raw',setup(b) {
    b.onLoad({filter:/drive\.json$/}, async ({path})=>({contents:await readFile(path,'utf8'),loader:'text'}));
  }}],
});
const {StreetGraph,CITY_STARTS} = await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
const graph = new StreetGraph();
for (const {x,z,h,label} of CITY_STARTS) {
  const {path} = graph.locate(x,z,h), start = graph.links[Math.floor((-path.id-1)/2)];
  const queue = [path.id%2===0 ? start.from : start.to], seen = new Set();
  while (queue.length) {
    const node = queue.pop();
    if (seen.has(node)) continue;
    seen.add(node);
    for (const r of graph.nodes.get(node) ?? []) {
      if (r.from===node) queue.push(r.to);
      else if (r.twoWay) queue.push(r.from);
    }
  }
  for (const {road,path,reverse} of evidence) assert(seen.has(reverse ? graph.links[road].to : graph.links[road].from),label+' cannot approach '+path);
  console.log(label,'reaches all',evidence.length,'incoming streets');
}

let gap = 0, rise = 0, yaw = 0, joins = 0;
for (const {path,chain,road,reverse,destination} of evidence) {
  const [x,z,s] = entrances[path], ramp = net.paths[path], a = ramp.at(s,0);
  assert.equal(s,0);
  assert(Math.hypot(a.x-x/10,a.z-z/10)<0.002 && ramp.end>=55 && ramp.lanes===1);
  assert(!reverse || graph.links[road].twoWay, 'illegal direction at '+path);
  const street = graph.links[road].path(reverse), q = street.project(a.x,a.z,street.len/2);
  const b = street.at(Math.min(street.len,Math.max(0,q.s)),0);
  gap = Math.max(gap,Math.hypot(a.x-b.x,a.z-b.z));
  rise = Math.max(rise,Math.abs(a.y-b.y));
  yaw = Math.max(yaw,Math.acos(Math.cos(a.h-b.h))*180/Math.PI);
  assert(net.paths[chain.at(-1)].main && net.paths[chain.at(-1)].label===destination);
  for (let i=1; i<chain.length; i++) {
    const from = net.paths[chain[i-1]], to = net.paths[chain[i]];
    const out = from.out.find(o=>o.to===to && o.s>=from.len-1);
    assert(out && out.s<=from.end+0.01 && out.toS<=to.end, 'unreachable join from '+from.id);
    const u = from.at(out.s,0), v = to.at(out.toS,0);
    assert(Math.hypot(u.x-v.x,u.z-v.z)<2 && Math.abs(u.y-v.y)<0.025 && Math.cos(u.h-v.h)>0.6,from.id);
    joins++;
  }
}
assert(gap<0.51 && yaw<80 && rise<8);
console.log(evidence.length,'entrances,',joins,'ramp hops,',new Set(evidence.map(e=>e.destination)).size,'directed destinations');
console.log('Maximum approach differences',gap.toFixed(4),'m horizontal,',rise.toFixed(4),'m before height correction,',yaw.toFixed(1),'degrees');

// The paired ramps share asphalt before the junction in the freeway graph.
// The local tile must not add another concrete divider across either lane.
const playable = new StreetGraph(undefined,undefined,net);
const openings=playable.ramps.flatMap(r=>[...(r.openLeft ? [-r.departure.ramp.id] : []), ...(r.openRight ? [r.departure.ramp.id] : [])]);
console.log('Open shoulders (negative left, positive right)',openings.join(','));
for (const side of [-102,-355,472,-895,899,-1083,-1145]) assert(openings.includes(side));
assert(playable.ramps.some(r=>!r.openLeft && !r.openRight));
