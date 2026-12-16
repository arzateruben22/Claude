// node tests/anaheim-lot-arrival.mjs
// Real driving geometry and walkers, with the on-foot car and front doors as landmarks.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
const {outputFiles}=await build({
  stdin:{contents:`
    export {District} from './src/game/anaheim/District';
    export {Batch} from './src/game/anaheim/StreetMesh';
    export {key} from './src/game/anaheim/StreetGraph';
    export {cantina} from './src/game/anaheim/Claudina';
    export {lot57,paintTaproom,taproomSigns} from './src/game/anaheim/Lot57';
    export {LOT57_NAME,LOT57_ROAD,BAR_ROAD} from './src/game/venue-names';
  `,resolveDir:process.cwd()},
  format:'esm',platform:'node',bundle:true,write:false,define:{'import.meta.env':'{}'},
  plugins:[{name:'raw',setup(b) {
    b.onLoad({filter:/drive\.json$/},async ({path})=>({contents:await readFile(path,'utf8'),loader:'text'}));
  }}],
});
const {Batch,key,District,lot57,cantina,paintTaproom,taproomSigns,LOT57_NAME,LOT57_ROAD,BAR_ROAD}=
  await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));

const words=[];
paintTaproom(new Proxy({fillText:(word)=>words.push(word)},{get:(target,key)=>target[key]??(()=>{})}));
assert.deepEqual(words,[LOT57_NAME.toUpperCase()]);
const pos=[],uv=[];
taproomSigns(pos,uv);
assert.equal(pos.length,7*6*3);
assert.equal(uv.length,7*6*2);
// Both pylon faces carry the wordmark and a separate, undistorted glyph.
// Neither panel may be buried in the rotated 60 cm thick cabinet.
for(const [board,sign] of [[3,1],[4,1],[5,-1],[6,-1]]) {
  for(let i=0;i<6;i++) {
    const k=18*board+3*i;
    const face=sign*Math.SQRT1_2*(pos[k]+5150.6-(pos[k+2]+8398.4));
    assert(Math.abs(face-.31)<1e-6);
  }
  assert(sign*(pos[18*board+6]-pos[18*board])<0);
}
for(let i=0;i<uv.length;i+=2) {
  assert(uv[i]>.5 && uv[i]<1 && uv[i+1]>0 && uv[i+1]<.0625,'taproom panel enters another atlas cell');
}

const city=new District(), g=city.graph;
const aisle=g.links.find(link=>link.label===LOT57_ROAD).path();
// Markings reach the parking entrance from both directions. A normal 20 m
// intersection gap leaves nothing under the driver's feet on the way out.
const court=g.links.find(link=>link.label===BAR_ROAD);
const through=g.nodes.get(court.from).filter(link=>link!==court);
assert.equal(through.length,2);
for (const link of through) {
  const b=new Batch(), {x,z}=court.path().at(0,0);
  let gap=Infinity;
  const strip=b.strip.bind(b);
  b.strip=(path,s,t,l,r,y,colour,blend)=>{
    if(colour===0xefbc4e) gap=Math.min(gap,link.from===court.from ? s : path.len-t);
    strip(path,s,t,l,r,y,colour,blend);
  };
  b.road(link,key(x,z),g);
  assert(gap>=court.halfWidth(0) && gap<=court.halfWidth(0)+.5,'paint gap '+gap);
}
// Caps are the frozen pre-change draw for each site, including a reserve
// from these triangles for the additional daytime travellers and signs.
for(const [emit,bytes,triangles,boards,x,z] of [
  [cantina,103480,1755,1,-6595,-9352], [lot57,136262,2764,7,-5141,-8394]
]) {
  const b=new Batch();
  emit(b,aisle);
  const {geometry}=b.mesh();
  const attributes=geometry.attributes, p=attributes.position;
  let margin=Infinity,lit=0,unlit=0;
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    if(Math.abs(y+.035)<.001) {
      const light=attributes.streetLamp.getX(i);
      if(light>.085) lit++;
      if(light<.01) unlit++;
    }
    if(y<.015 || y>=5) continue; // festoons must be above the lane
    for (const road of g.near(x,z)) margin=Math.min(margin,road.gap(x,z));
  }
  assert(margin>.9,'solid scenery in driving lanes '+margin);
  assert(lit>2 && unlit>2,'missing night pools or flat floodlight');
  const total=Object.values(attributes).reduce((sum,a)=>sum+a.array.byteLength,geometry.index.array.byteLength);
  assert(total+boards*6*20<=bytes);
  // Keep the original all-in cap including travellers, and on the
  // realigned site also require the street geometry itself to shrink.
  assert(geometry.index.count/3+boards*2+2*8*12<=(emit===lot57 ? 3006 : triangles));
  if(emit===lot57) assert(geometry.index.count/3+boards*2<triangles);
  geometry.dispose();

  // Use actual intersections and the live walk clock. Visitors travel to
  // the parking rows, rather than only moving along a building facade.
  city.stream(x,z,30);
  const {walkers,junctions}=city;
  walkers.update(junctions,0,x,z,0,0,false);
  const first=walkers.mesh.count*16;
  let car=false,door=false,returned=false;
  // The new 40.53 m gate walk takes 31.92 s each way at 1.27 m/s plus a
  // 2.5 s pause. Check the outward deadline and return, retaining the
  // cantina's 50 s window. Also catch a single pop anywhere on the new arc.
  let last;
  for(let k=0;k<=(emit===lot57 ? 665 : 500);k++){
    walkers.update(junctions,k/10,x,z,0,5,false);
    const i=first+(emit===cantina ? 128 : 0);
    const a=walkers.mesh.instanceMatrix.array;
    if(emit===lot57){
      if(a[i+14]>-8331.5 && Math.abs(a[i+12]+5105.7)<.1) car=true;
      if(k===320) assert(car,'late at the parking bay');
      if(last) assert(Math.hypot(last.x-a[i+12],last.z-a[i+14])<.13,'walk jumped');
      last={x:a[i+12],z:a[i+14]};
      if(Math.abs(a[i+12]+5137.5)<.1 && Math.abs(a[i+14]+8340.56)<.1) {door=true; if(car) returned=true;}
    }else{
      if(a[i+12]>-6610 && Math.abs(a[i+14]+9384.8)<.1) car=true;
      if(a[i+12]<-6632) {door=true; if(car) returned=true;}
    }
  }
  assert(car&&door&&returned,emit.name+' walkers must reach both ends and turn back');
  console.log('PASS',emit.name,margin.toFixed(2),'m lane clearance,',total,'bytes,',geometry.index.count/3,'triangles,',lit,'lit asphalt corners');
}
city.dispose();
