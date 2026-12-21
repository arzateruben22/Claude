// Verify the offline entrance selection against the driveable Paths in both graphs.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { audit, connectors, network } from '../tools/anaheim/entrances.mjs';
import { gridExits } from '../tools/anaheim/grid-ramps.mjs';

const read = async name => JSON.parse(await readFile('src/data/anaheim/'+name+'.json'));
const net = await network(), {entrances,evidence} = audit(net);
assert.deepEqual(entrances,await read('drive-entrances'));
assert.equal(evidence.length,48);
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

// Match the baked local cuts back to the licensed extract. Each new
// exit must be directly selectable from the correct carriageway before
// the seam, with no detour onto another freeway.
const exits = await read('drive-exits');
const source=gridExits(await read('streets-city'),(await read('drive')).roads,await read('../oc-network'));
const mainlines={
  'I-5 North':[67,120,234,580], 'I-5 South':[328,393,1256],
  'CA-91 East':[296,330,732,792], 'CA-91 West':[258,554],
};
assert.equal(Object.keys(source).length,13);
for (const [label,ids] of Object.entries(mainlines)) for (const id of ids) {
  assert.deepEqual(exits[id],source[id]);
  const ramp=net.paths[id], station=Math.min(ramp.end,exits[id][2])-30;
  const way=net.route(net.mains.find(p=>p.label===label),0,ramp,station);
  assert(way?.length && way.every(j=>!j.to.main),'missing '+label+' exit '+id);
}
console.log('13 city-grid exits matched to Overture and their directed mainlines');

const through = [120,258,296,328,330,554,580,732,792];
assert.deepEqual(Object.keys(entrances).map(Number).filter(id=>entrances[id][2]>0),through);
const playable = new StreetGraph(undefined,undefined,net);
let gap = 0, rise = 0, yaw = 0, joins = 0, crossYaw = 0;
for (const {path,chain,road,reverse,destination} of evidence) {
  const [x,z,s] = entrances[path], ramp = net.paths[path], a = ramp.at(s,0);
  const local = playable.ramps.find(link=>link.departure.ramp.id===path), mouth=local.path().at(0,0);
  assert.equal(local.departure.start,s);
  assert(Math.hypot(mouth.x-x/10,mouth.z-z/10)<0.002 && ramp.end-s>=55 && ramp.lanes===1);
  if (through.includes(path)) {
    const [, , end] = exits[path];
    assert(end<=s+.1 && Math.hypot(a.x-mouth.x,a.z-mouth.z)<.53,'bad through station '+path);
  } else {
    assert.equal(s,0);
    assert(Math.hypot(a.x-x/10,a.z-z/10)<0.002);
  }
  assert(!reverse || graph.links[road].twoWay, 'illegal direction at '+path);
  const at=through.includes(path) ? mouth : a;
  const street = graph.links[road].path(reverse), q = street.project(at.x,at.z,street.len/2);
  const b = street.at(Math.min(street.len,Math.max(0,q.s)),0);
  gap = Math.max(gap,Math.hypot(at.x-b.x,at.z-b.z));
  rise = Math.max(rise,Math.abs(a.y-b.y));
  const turn=Math.acos(Math.cos(a.h-b.h))*180/Math.PI;
  // These Overture crossroads are right-angle turns, not merges.
  if ([120,296,328,330,554,580,732,792,817,1092].includes(path)) {
    assert(Math.abs(turn-90)<10,path+' crossing angle '+turn);
    crossYaw=Math.max(crossYaw,turn);
  } else yaw = Math.max(yaw,turn);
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
console.log('Maximum approach differences',gap.toFixed(4),'m horizontal,',rise.toFixed(4),'m before height correction,',yaw.toFixed(1),'degree merge,',crossYaw.toFixed(1),'degree junction turn');

// The paired ramps share asphalt before the junction in the freeway graph.
// The local tile must not add another concrete divider across either lane.
const openings=playable.ramps.flatMap(r=>[...(r.openLeft ? [-r.departure.ramp.id] : []), ...(r.openRight ? [r.departure.ramp.id] : [])]);
console.log('Open shoulders (negative left, positive right)',openings.join(','));
for (const side of [-102,-355,472,-895,899,-1083,-1145]) assert(openings.includes(side));
assert(playable.ramps.some(r=>!r.openLeft && !r.openRight));
