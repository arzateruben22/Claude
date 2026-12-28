// node tests/anaheim-alignment.mjs — CPU geometry, no built HTML needed.
// Compare the emitted driving mesh to the actual walkable venue and its colliders.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
const {outputFiles}=await build({
  stdin:{contents:`
    export {Kit} from './src/onfoot/lot57/geom';
    export {buildVenue} from './src/onfoot/lot57/venue';
    export {buildLot} from './src/onfoot/lot57/lot';
    export {ORIGIN,PLAN} from './src/onfoot/lot57/coords';
    export {CITY_STARTS} from './src/game/settings';
    export {ACTIVITY_ROUTES} from './src/game/anaheim/ActivityRoutes';
    export {District} from './src/game/anaheim/District';
    export {Batch} from './src/game/anaheim/StreetMesh';
    export {lot57,taproomSigns} from './src/game/anaheim/Lot57';
    export {LOT57_START,LOT57_ROAD} from './src/game/venue-names';
  `,resolveDir:process.cwd()},
  format:'esm',platform:'node',bundle:true,write:false,loader:{'.webp':'empty'},define:{'import.meta.env':'{}'},
  plugins:[{name:'raw',setup(b) {
    b.onLoad({filter:/drive\.json$/},async ({path})=>({contents:await readFile(path,'utf8'),loader:'text'}));
  }}],
});
const {Batch,District,lot57,Kit,buildVenue,buildLot,ORIGIN,PLAN,CITY_STARTS,ACTIVITY_ROUTES,taproomSigns,LOT57_START,LOT57_ROAD}=
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));

// Only geometry and colliders are needed. The fire cards register a
// material reference, but no textures are baked and no frame is drawn.
const kit=new Kit(), lot=buildLot(kit,{}), venue=buildVenue(kit,{fire:{}});
const city=new District(), link=city.graph.links[880], aisle=link.path();
assert.equal(link.label,LOT57_ROAD);
const batch=new Batch();
lot57(batch,aisle);
const {geometry}=batch.mesh(), p=geometry.attributes.position;
const points=Array.from({length:p.count},(_,i)=>({
  x:p.getX(i)-ORIGIN.x, y:p.getY(i), z:p.getZ(i)-ORIGIN.z
}));
const bounds=points=>['x','z'].flatMap(k=>{
  const v=points.map(p=>p[k]);
  return [Math.min(...v),Math.max(...v)];
});
const foot=venue.colliders.filter(c=>c.tag==='wall' && c.tall)
  .flatMap(c=>[{x:c.ax,z:c.az},{x:c.bx,z:c.bz}]);
const hall=bounds(foot), drive=bounds(points.filter(p=>Math.abs(p.y-PLAN.shed.eave)<.001));
const difference=Math.max(...drive.map((m,i)=>Math.abs(m-hall[i])));
console.log('Shed x/z extents (m)',{hall,drive,difference});
assert.deepEqual(hall,[-48,-20,-44,8]);
assert(difference<.001,'Shed must stay put when parking');

// Each of the eight openings has a pair of low jambs on the car mesh.
// Allow for the wall thickness and the stepped reveal in front of it.
const doors=venue.closedOnly.filter(c=>c.tag==='door');
assert.equal(doors.length,8);
const jambs=points.filter(p=>p.y>=0 && p.y<.13);
for(const {ax,az,bx,bz} of doors) for(const [x,z] of [[ax,az],[bx,bz]]) {
  assert(jambs.some(p=>Math.hypot(x-p.x,z-p.z)<.16),'door at '+[x,z]);
}

// Each panel has two triangles. Compare the centres of the actual
// artwork in plan, including each face of the diagonal pylon.
const signs=[];
taproomSigns(signs,[]);
const panel=(a,i)=>[0,2].map(k=>{
  const v=Array.from({length:6},(_,j)=>a[i*18+j*3+k]);
  return (Math.min(...v)+Math.max(...v))/2;
});
let maxSign=0;
for(const [i,name,j] of [[0,'venue-labels-paint',0],[1,'sign-face',0],[2,'sign-face',1],
                        [3,'sign-pylon',0],[4,'sign-pylon',0],[5,'sign-pylon',1],[6,'sign-pylon',1]]) {
  const [x,z]=panel(kit.entries.find(e=>e.name===name).batch.pos,j);
  const [u,v]=panel(signs,i);
  maxSign=Math.max(maxSign,Math.hypot(u-ORIGIN.x-x,v-ORIGIN.z-z));
}
assert(maxSign<.021,'sign displacement '+maxSign);

// Check the actual nine zebra bars and both sides of the player's bay. It has no
// wheel stop (a fast car's low nose would stand in it); the next bay has one.
// No parked body may fill the bay or the striped walk.
const {mine,door}=lot, w=PLAN.lot.stallW, cross=mine.x-w;
const paint=points.filter(p=>Math.abs(p.y+.023)<.001);
const marked=(x,z)=>paint.some(p=>Math.hypot(p.x-x,p.z-z)<.002);
for(const d of [-1,1]) {
  for(let k=-4;k<=4;k++) assert(marked(cross+d*1.275,mine.z+k*.6-.15),'crossing bar '+k);
  assert(marked(mine.x+d*(w/2+.052),mine.z-2.75),'bay divider');
  const stop=x=>points.some(p=>Math.hypot(p.x-x-d*.9,p.z-mine.z+2.18)<.002);
  assert(!stop(mine.x),'a wheel stop in the player\'s bay');
  assert(stop(mine.x+w),'wheel stop in the next bay');
}
assert(Math.abs(door.x-cross)<w/2 && Math.abs(door.z-mine.z)<2.75);
assert(!points.some(p=>p.x>cross-w/2 && p.x<mine.x+w/2 && Math.abs(p.z-mine.z)<2.75 && p.y>.17));

// Keep the original, connected Dupont entrance and allow both starts.
assert(link.twoWay && link.lanes===2 && city.graph.nodes.get(link.from).includes(city.graph.links[630]));
assert.deepEqual(link.data.slice(2,6),[-51618,-83181,-51534,-83180]);
for(let s=0;s<=aisle.len;s+=.25) {
  for(const edge of [-link.halfWidth(s),0,link.halfWidth(s)]) {
    assert(aisle.at(s,edge).z>ORIGIN.z+PLAN.lot.z0,'drive cuts into patio');
  }
}
const start=city.start(CITY_STARTS.find(at=>at.label===LOT57_START));
assert.equal(start.path,aisle);
const parked=start.path.at(start.s,start.path.laneCenter(start.lane));
const valet=ACTIVITY_ROUTES.find(route=>route.id==='valet').points[0];
assert.equal(city.graph.locate(valet.x,valet.z,valet.h).path,link.path(true));
for(const p of [parked,valet]) assert(Math.abs(p.x-ORIGIN.x-mine.x)<.001);
assert(Math.abs((parked.z+valet.z)/2-ORIGIN.z-PLAN.lot.aisles[0])<.001);
console.log('PASS',doors.length,'doors, worst sign offset',maxSign.toFixed(3),'m, stall, crossing, both directions');
geometry.dispose();
city.dispose();
