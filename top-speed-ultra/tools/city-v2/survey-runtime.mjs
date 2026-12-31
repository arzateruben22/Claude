// Exercise the shipped geometry path in memory, with the gate set *before*
// module initialisation, as in the existing full-town tests.
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { clip, dist, edges, gap, lines, xy } from './survey-source.mjs';

export async function runtime(){
  const resolveDir=fileURLToPath(new URL('../..',import.meta.url));
  const output=await build({
    stdin:{contents:`export {StreetGraph,key} from './src/game/anaheim/StreetGraph';
      export {laneGuides} from './src/game/anaheim/LaneGuides';
      export {Batch} from './src/game/anaheim/StreetMesh';
      export {LocalTraffic} from './src/game/anaheim/LocalTraffic';
      export {approaches,junctionMesh,STOP,canDrive} from './src/game/anaheim/Signals';`, resolveDir},
    bundle:true,platform:'node',format:'esm',write:false,define:{'import.meta.env':'{}'},
    plugins:[{name:'raw',setup(b){
      b.onLoad({filter:/\.json$/},({path,suffix})=>suffix==='?raw'
        ? {contents:readFileSync(path,'utf8'),loader:'text'} : undefined);
    }}],
  });
  globalThis.__allStreets=true;
  try{
    const lib=await import('data:text/javascript;base64,'+Buffer.from(output.outputFiles[0].contents).toString('base64'));
    return {...lib,graph:new lib.StreetGraph()};
  }catch(e){
    throw new Error('StreetGraph failed to initialise: '+e.message);
  }
}

// Probe each polyline from both sides, at its vertices and ≤ 0.25 m intervals.
// Sample both travel directions where present. Compare positions, not stations.
function directed(p,segments) {
  let peak=0, count=0;
  for(const [a,b] of lines(p)) {
    const n=Math.max(1,Math.ceil(dist(a,b)*4));
    for(let i=0;i<=n;i++){
      const q=[a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n];
      if(!clip(q)) continue;
      peak=Math.max(peak,Math.min(...segments.map(e=>gap(q,e))));
      count++;
    }
  }
  return {peak,count};
}
export function roadsAgainstGame(roads,graph){
  return roads.flatMap(r=>{
    const link=graph.links[r.id];
    return (link.twoWay ? [false,true] : [false]).map(reverse=>{
      const path=link.path(reverse);
      const run=Array.from(path.xs,(x,i)=>[x,path.zs[i]]);
      const a=directed(run,lines(r.p)), b=directed(r.p,lines(run));
      return {id:r.id,reverse,run,ref:r.p,link,path,error:Math.max(a.peak,b.peak),count:a.count+b.count};
    });
  });
}
export function ring(row) {
  return xy(row.p.map((v,i)=>v+(i%2?row.z:row.x)));
}
export function corners(p,q){
  return Math.max(...p.map(pt=>Math.min(...edges(q).map(e=>gap(pt,e)))),
    ...q.map(pt=>Math.min(...edges(p).map(e=>gap(pt,e)))));
}
export function oldBox(b) {
  const [x,z,w,d,,ang]=b,c=Math.cos(ang/1000),s=Math.sin(ang/1000);
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[
    (x+.5*(u*w*c-v*d*s))/10,(z+.5*(u*w*s+v*d*c))/10]);
}
export function calibrated(lib,a) {
  const road=lib.graph.links[a.id],p=road.path(a.reverse);
  const arm=lib.approaches(lib.graph,road).find(x=>x.path===p);
  if(!arm) throw new Error('No signal on '+a.id);
  const strips=[],boxes=[];
  lib.junctionMesh({strip:(_,u,v,l,r)=>strips.push([u,v,l,r]),box:(...b)=>boxes.push(b),quad(){}},arm);
  const [bar,...bars]=strips;
  const centre=([lo,hi])=>p.len-(lo+hi)/2;
  const mask=lib.laneGuides({near(){}},lib.graph,road,0,[arm]);
  return {arm,road,p,bar,bars,boxes,mask,walk:centre(bars[0]),line:centre(bar)};
}
export function kerbOffsets(ramps,links){
  return ramps.map(({point:[x,z]})=>Math.min(...links.map(link=>Math.abs(link.gap(x/10,z/10)))));
}

// Run the same road pass as tile(). Intercept the concrete faces before
// Float32 upload so the curb lips, warning tiles and their slope can be
// compared with the independent Overture ramp points.
export function rampGeometry(lib,j){
  const fronts=[],tiles=[],points=[],aprons=[],yellow=[];
  class Corners extends lib.Batch {
    quad(colour,...v) {
      if([0x897e73,0xd3c9b5,0xf0b62c,0x9d6922,0xb7ac98,0x918779].includes(colour)) {
        const q=Array.from({length:4},(_,k)=>v.slice(3*k,3*k+3));
        points.push(...q);
        if(colour===0x897e73) fronts.push(q);
        if(colour===0xd3c9b5) aprons.push(q);
        if(colour===0xf0b62c) tiles.push(q);
        if(colour===0x9d6922) yellow.push(q);
      }
      super.quad(colour,...v);
    }
  }
  const median=lib.graph.links[17];
  for(const id of new Set(j.ramps.map(({point:[x,z]})=>lib.key(x/10,z/10)))) new Corners().road(median,id,lib.graph);
  const ramps=j.ramps.map(({point:[x,z]})=>{
    const mark=[x/10,z/10],delta=([u,,v])=>dist([u,v],mark);
    const front=fronts.flat().filter(q=>q[1]>=0 && q[1]<.05);
    const error=front.length?Math.min(...front.map(delta)):Infinity;
    const pad=tiles.flat().filter(q=>delta(q)<=1.4);
    return {error,mark,pad};
  });
  return {fronts,aprons,points,tiles,yellow,ramps};
}
