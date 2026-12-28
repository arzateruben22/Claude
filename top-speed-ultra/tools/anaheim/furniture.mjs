// node tools/anaheim/furniture.mjs [--check] — derive the roadside points in
// decimetres from the four checked-in Overture / OSM extracts (ODbL 1.0).
// Use the game's lane widths and curves. Street widths differ from the survey.
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const file = name => new URL('../../src/data/anaheim/'+name+'.json',import.meta.url);
const bundle = await build({
  stdin:{ contents:`export {drivewayAt} from './src/game/anaheim/Forecourts'; export { StreetGraph, key } from './src/game/anaheim/StreetGraph';
    export { approaches } from './src/game/anaheim/Signals';`,resolveDir:process.cwd() },
  format:'esm',platform:'node',bundle:true,write:false,define:{'import.meta.env':'{}'},
  plugins:[{name:'raw',setup(b) {
    b.onLoad({filter:/drive\.json$/},({path})=>({contents:readFileSync(path,'utf8'),loader:'text'}));
  }}],
});
const {StreetGraph,key,approaches,drivewayAt}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const graph=new StreetGraph(), tiles={};
const classes=['transit:bus_stop','emergency:fire_hydrant','transportation:street_lamp','power:power_pole','transportation:traffic_signals'];
const points=classes.map(()=>new Map()), counts=classes.map(()=>0);
for(const name of ['slice','resort-slice','downtown-slice','sportsbar-slice']) {
  const {dict,infra_pts:p}=JSON.parse(readFileSync(file(name),'utf8'));
  for(let i=0;i<p.length;i+=3) {
    const type=classes.indexOf(dict.infra[p[i]]);
    if(type<0) continue;
    const x=p[i+1]/10,z=p[i+2]/10;
    points[type].set(x+','+z,{x,z});
  }
}
function place(type,{x,z,h}) {
  const X=Math.round(x*10),Z=Math.round(z*10);
  (tiles[key(X/10,Z/10)]??=[]).push(type,X,Z,Math.round(h*1000));
  counts[type]++;
}
const occupied=[], distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const signals=Array.from(points[4].values());
// A mast can meet the tip of a perpendicular hedge. Reserve the full
// 16 m bed in Blocks.verge, even if a driveway later shortens it.
function nearBed(point) {
  for(const road of graph.near(point.x,point.z)) {
    const p=road.path(), q=p.project(point.x,point.z,p.len/2);
    const s=17+19*Math.round((q.s-17)/19);
    if(s<17 || s>=p.len-19) continue;
    const bed=Math.max(road.halfWidth(s-8),road.halfWidth(s+8))+4.6;
    if(Math.abs(Math.abs(q.d)-bed)<=1.6 && distance(point,p.at(s,Math.sign(q.d)*bed))<8.5) return true;
  }
  return false;
}
for(const road of graph.links) {
  const p=road.path();
  // Reserve the existing trees, banners and lamps, including the occasional
  // one that a ramp or a joining road will actually suppress at run time.
  for(const side of road.twoWay ? [-1,1] : [1]) {
    for(let s=17,i=0;s<p.len-19;s+=19,i++)
      occupied.push({...p.at(s,side*(road.halfWidth(s)+1.8)),type:i%3===1 ? 2 : -1});
  }
  // Survey signals are often in mid-lane. Match them to actual junction
  // masts for the pedestrian cabinet and button, never a second signal.
  for(const {path,mast} of approaches(graph,road)) {
    const pole=path.at(mast.s,mast.d);
    occupied.push({...pole,type:4});
    if(signals.some(q=>distance(q,pole)<19) && !nearBed(pole)) place(4,pole);
  }
}
// Keep the existing shuttle routes as the sidewalks move. Only these
// widened links already had service (State College and Katella). A removed
// driveway on Anaheim Boulevard must not introduce a new shuttle route.
const servedBoulevards=new Set([641,642,841,732,737]);
for(let type=0;type<4;type++) for(const pt of points[type].values()) {
  let best, error=Infinity;
  for(const road of graph.near(pt.x,pt.z)) {
    if(road.label==='Lot 57') continue;
    if(type===0 && road.boulevard && !servedBoulevards.has(road.id)) continue;
    const p=road.path(), {s,d}=p.project(pt.x,pt.z,p.len/2);
    // Leave the entire stop line, crossing and junction approach open.
    if(s<19 || s>p.len-19 || (!road.twoWay && d<0)) continue;
    const side=d<0 ? -1 : 1;
    const offset=[1.85,1.05,1.9,2.2][type];
    const pos=p.at(s,side*(road.halfWidth(s)+offset)), delta=distance(pos,pt);
    if(delta>=error || delta>6.5) continue;
    error=delta;
    // Follow the curb instead of swinging a shelter roof out over the
    // hedge on the narrow end of a taper. The shuttle follows the lane.
    const slope=type===0 ? side*(road.halfWidth(s+1.8)-road.halfWidth(s-1.8))/3.6 : 0;
    best={x:pos.x,z:pos.z,h:pos.h-Math.atan(slope)+(side<0 ? Math.PI : 0)};
  }
  if(!best || graph.near(best.x,best.z).some(r=>r.gap(best.x,best.z)<(type===1 ? 0.9 : 1.65))) continue;
  if(drivewayAt(best.x,best.z,type===0 ? 2.35 : 0.65)) continue;
  if(occupied.some(p=>distance(p,best)<(
    type===2 && p.type===2 ? 18 :
    type===0 && p.type===0 ? 25 :
    type===0 || p.type===0 ? 4.2 :
    type===1 || p.type===1 ? 1.3 : 3.3))) continue;
  place(type,best);
  occupied.push({...best,type});
}
const json=JSON.stringify(tiles)+'\n';
console.log(classes.map((label,i)=>[label,points[i].size,counts[i]]),Object.keys(tiles).length,'tiles,',json.length,'bytes');
assert(json.length<35000);
assert(counts.every(v=>v>0));
if(process.argv.includes('--check')) assert.equal(json,readFileSync(file('furniture'),'utf8'));
else writeFileSync(file('furniture'),json);
