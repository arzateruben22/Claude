// Exercise the emitted tile quads at the actual split plane in both directions.
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const result=await build({
  stdin:{contents:`export {Network} from './src/game/world/Network';
    export {Batch} from './src/game/anaheim/StreetMesh';
    export {District, ANAHEIM_EXITS} from './src/game/anaheim/District';
    export {EAST,SOUTH} from './src/game/anaheim/StreetGraph';`,resolveDir:process.cwd()},
  define:{'import.meta.env':'{}'},format:'esm',platform:'node',bundle:true,write:false,
  plugins:[{name:'raw',setup(b) {
    b.onLoad({filter:/drive\.json$/},({path})=>({contents:readFileSync(path,'utf8'),loader:'text'}));
  }}],
});
const {Network,Batch,District,ANAHEIM_EXITS,EAST,SOUTH}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
const net=await Network.load();
const city=new District(undefined,undefined,net);
const joins=city.graph.ramps.map(road=>({road,graph:city.graph,s:road.departure.rampStation}));
for (const [id,[,,end]] of Object.entries(ANAHEIM_EXITS)) {
  const ramp=net.paths[id],s=Math.min(end,ramp.end)-30;
  const {graph}=new District(ramp,ramp.at(s,0),net);
  if (graph.entry) joins.push({road:graph.entry,graph,s});
}
let worst=0,closed=0,open=0,triangles=0;
for (const {road,graph,s} of joins) {
  const {ramp}=road.arrival ?? road.departure, anchor=ramp.sample(s);
  const vertices=[],batch=new Batch();
  const emit=batch.quad.bind(batch);
  batch.quad=(colour,...p)=>{
    emit(colour,...p);
    triangles+=2;
    for (let i=0;i<p.length;i+=3) {
      const x=p[i]-anchor.x,z=p[i+2]-anchor.z,y=p[i+1]+EAST*x+SOUTH*z;
      assert(Number.isFinite(x+y+z));
      if (Math.abs(x*Math.sin(anchor.h)+z*Math.cos(anchor.h))<0.001)
        vertices.push({d:-x*Math.cos(anchor.h)+z*Math.sin(anchor.h),y});
    }
  };
  for (const [tile,roads] of graph.cells) if (roads.includes(road)) batch.shoulder(road,tile);
  assert(batch.rgb.every(Number.isFinite),'invalid shoulder colour '+ramp.id);
  for (const side of [-1,1]) {
    const edge=side<0 ? ramp.wallL : ramp.wallR;
    const points=vertices.filter(v=>v.d*side>0);
    assert(points.some(v=>Math.abs(v.d-edge)<0.001),'missing apron '+ramp.id);
    if (side<0 ? road.openLeft : road.openRight) {
      assert(points.every(v=>v.y<0.05),'blocked merge '+ramp.id);
      open++;
      continue;
    }
    for (const [over,height] of [[0.2,0.33],[0.35,0.82],[0.53,0.82]]) {
      const gap=Math.min(...points.map(v=>Math.hypot(v.d-edge-side*over,v.y-height)));
      assert(gap<0.001,'mismatched concrete on '+ramp.id);
      worst=Math.max(worst,gap);
    }
    closed++;
  }
}
assert.equal(joins.length,83);
assert(closed>0 && open>0);
console.log({joins:joins.length,closed,open,triangles,worstMillimetres:+(1000*worst).toFixed(3)});
