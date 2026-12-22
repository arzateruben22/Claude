// CPU-only. Uses the same junction and street-name atlas geometry as the game.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {build} from 'esbuild';
const b=await build({
  stdin:{contents:`
    export {StreetGraph, key} from './src/game/anaheim/StreetGraph';
    export {gridPanels,gridPanelMesh,paintLimits,onGrid} from './src/game/anaheim/GridSigns';
    export {streetSlots,StreetLights} from './src/game/anaheim/Signals';
    export {Network} from './src/game/world/Network';
    export {CITY_STARTS} from './src/game/settings';
  `,resolveDir:process.cwd()},
  bundle:true,platform:'node',define:{'import.meta.env':'{}'},format:'esm',write:false,
  plugins:[{name:'raw',setup(b){b.onLoad({filter:/drive\.json$/},async({path})=>({contents:await readFile(path,'utf8'),loader:'text'}));}}],
});
const {StreetGraph,StreetLights,Network,gridPanels,gridPanelMesh,streetSlots,paintLimits,onGrid,key,CITY_STARTS} =
  await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].contents).toString('base64'));
const graph=new StreetGraph(), signs=streetSlots(graph);
const painted=[], names=new Set();
const canvas=new Proxy({
  fillText(text){painted.push(text)},
  measureText(){return {width:21}},
  createLinearGradient(){return {addColorStop(){}}},
},{get:(obj,p)=>obj[p]||(()=>{})});
const limits=paintLimits(canvas,graph.data.speedLimits);
assert.deepEqual(new Set(limits.keys()),new Set(Object.values(graph.data.speedLimits)));
function checkSlots(slots) {
  const occupancy=new Map();
  for(const [name,{u,v,width}] of slots) {
    assert(u>=0 && u+width<=1 && width>=128/1024 && (1-v)*1024+40<=800,name);
    const row=occupancy.get(v) || [];
    assert(row.every(([x,w]) => u+width<=x || u>=x+w),'overlapping labels');
    row.push([u,width]);occupancy.set(v,row);
  }
  const arterial=graph.data.names.filter(onGrid);
  assert.equal(arterial.length,26);
  for(const name of arterial) assert.equal(slots.get(name)?.width,.25,name);
}
checkSlots(signs);
const net=await Network.load();
const ramps=new StreetGraph(undefined,undefined,net);
const withRamps=streetSlots(ramps);
checkSlots(withRamps);
for(const r of ramps.ramps) assert(withRamps.has(r.label+'  ↑'));

// Check all existing placement rules against a full-network search, including
// road shoulders near tile boundaries and short cross streets in the next tile.
const expected=new Set();
for (const road of graph.links) {
  if (!onGrid(road.label) || road.path().len<94) continue;
  for (const path of road.twoWay ? [road.path(),road.path(true)] : [road.path()]) {
    for (let s=38; s<road.path().len-48; s+=350) {
      const station=path===road.path() ? s : road.path().len-s;
      const p=path.at(s,road.halfWidth(station)+.92);
      if (!graph.near(p.x,p.z).some(other=>other!==road && other.gap(p.x,p.z,true)<1.45))
        expected.add(path.id+':'+s);
    }
  }
}
const panels=new Map();
for (const id of graph.cells.keys()) {
  const row=gridPanels(graph,id);
  if (row.length) panels.set(id,row);
}
let plates=0,posted=0;
for(const [id,row] of panels){
  const pos=[],uv=[];
  gridPanelMesh(row,signs,limits,pos,uv);
  assert(pos.every(Number.isFinite) && uv.every(v=>v>=0 && v<=1));
  assert.equal(pos.length/3,uv.length/2);
  let vertices=0;
  for(const {path,label,mph,s,offset} of row){
    const road=graph.links[Math.floor((-path.id-1)/2)], p=path.at(s,offset);
    assert(offset>=path.edgeR+1.52-1e-6,'sign moved inside the original setback');
    assert(expected.delete(path.id+':'+s),'duplicate or unexpected sign');
    assert(onGrid(label) && signs.has(label));
    assert.equal(road.label,label);
    assert.equal(key(p.x,p.z),id);
    assert.equal(mph,graph.data.speedLimits[road.id]);
    assert(!graph.near(p.x,p.z).some(r=>r!==road && r.gap(p.x,p.z,true)<1.45));
    assert(s>=38 && s<path.len-48);
    names.add(label.replace(/^(North|South|East|West) /,''));
    plates++;vertices+=24;
    if(mph) { assert(limits.has(mph)&&painted.includes(String(mph)));posted++;vertices+=12; }
  }
  assert.equal(pos.length/3,vertices,'post, street blade, speed plate only if mapped');
}
assert.equal(expected.size,0,'a tile missed a roadside sign');
assert.equal(names.size,10);

// Use the real update path, mocking only canvas drawing. The constructor
// must not place any sign, and one new cell must not rescan the last one.
const lookups=[];
const get=graph.cells.get.bind(graph.cells);
graph.cells.get=id=>{lookups.push(id);return get(id)};
global.document={createElement:()=>({getContext:()=>canvas})};
const lights=new StreetLights(graph);
delete global.document;
assert.equal(lights.grid.size,0);
assert.deepEqual(lookups,[]);
const [first,second]=panels.keys();
const update=(...ids)=>lights.update(new Map(ids.map(id=>[id,[]])),new Map());
update(first);
assert.deepEqual(lights.grid.get(first),panels.get(first));
update(first,second);
assert.deepEqual(lookups,[first,second]);
update(second);
assert.deepEqual([...lights.grid.keys()],[second]);
assert.deepEqual(lights.grid.get(second),panels.get(second));
lights.dispose();
delete graph.cells.get;
console.log('PASS lazy sign placement, overlapping windows and eviction,',withRamps.size,'atlas labels with ramps, 26 full-width arterial names');
assert(posted>0 && posted<plates);
for(const [name,actual] of [['La Palma Ave','La Palma Avenue'],['Brookhurst St','Brookhurst Street'],['Euclid St','Euclid Street']]){
  const s=CITY_STARTS.find(a=>a.label==='Anaheim: '+name);
  assert(s);
  const slot=graph.locate(s.x,s.z,s.h);
  assert(slot.path.label.endsWith(actual) && Math.cos(slot.path.heading(slot.s)-s.h)>.98);
}
console.log('PASS',names.size,'arterials,',plates,'name blades,',posted,'posted limits,',signs.size,'shared labels, 3 new starts');
