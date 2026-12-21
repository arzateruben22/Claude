// CPU-only. Uses the same junction and street-name atlas geometry as the game.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {build} from 'esbuild';
const b=await build({
  stdin:{contents:`
    export {StreetGraph, key} from './src/game/anaheim/StreetGraph';
    export {gridPanels,gridPanelMesh,paintLimits,onGrid} from './src/game/anaheim/GridSigns';
    export {streetSlots,approaches} from './src/game/anaheim/Signals';
    export {CITY_STARTS} from './src/game/settings';
  `,resolveDir:process.cwd()},
  bundle:true,platform:'node',define:{'import.meta.env':'{}'},format:'esm',write:false,
  plugins:[{name:'raw',setup(b){b.onLoad({filter:/drive\.json$/},async({path})=>({contents:await readFile(path,'utf8'),loader:'text'}));}}],
});
const {StreetGraph,gridPanels,gridPanelMesh,streetSlots,paintLimits,onGrid,key,CITY_STARTS} =
  await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].contents).toString('base64'));
const graph=new StreetGraph(), panels=gridPanels(graph), signs=streetSlots(graph);
const painted=[], names=new Set(), occupancy=new Map();
const limits=paintLimits(new Proxy({fillText(text){painted.push(text)}},{get:(obj,p)=>obj[p]||(()=>{})}),panels);
for(const [name,{u,v,width}] of signs) {
  assert(u>=0 && u+width<=1 && (1-v)*1024+40<=800,name);
  const row=occupancy.get(v) || [];
  assert(row.every(([x,w]) => u+width<=x || u>=x+w),'overlapping labels');
  row.push([u,width]);occupancy.set(v,row);
}
let plates=0,posted=0;
for(const [id,row] of panels){
  const pos=[],uv=[];
  gridPanelMesh(row,signs,limits,pos,uv);
  assert(pos.every(Number.isFinite) && uv.every(v=>v>=0 && v<=1));
  assert.equal(pos.length/3,uv.length/2);
  let vertices=0;
  for(const {path,label,mph,s} of row){
    const road=graph.links[Math.floor((-path.id-1)/2)], p=path.at(s,path.edgeR+1.52);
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
assert.equal(names.size,10);
assert(posted>0 && posted<plates);
for(const [name,actual] of [['La Palma Ave','La Palma Avenue'],['Brookhurst St','Brookhurst Street'],['Euclid St','Euclid Street']]){
  const s=CITY_STARTS.find(a=>a.label==='Anaheim: '+name);
  assert(s);
  const slot=graph.locate(s.x,s.z,s.h);
  assert(slot.path.label.endsWith(actual) && Math.cos(slot.path.heading(slot.s)-s.h)>.98);
}
console.log('PASS',names.size,'arterials,',plates,'name blades,',posted,'posted limits,',signs.size,'shared labels, 3 new starts');
