// CPU only. Run node tests/anaheim-world.mjs without building either page.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';

const bundle = await build({
  stdin:{contents:`
    export {Color} from 'three';
    export {Batch} from './src/game/anaheim/StreetMesh';
    export {District} from './src/game/anaheim/District';
    export {cantina,cantinaSigns} from './src/game/anaheim/Claudina';
    export {lot57} from './src/game/anaheim/Lot57';
    export {BAR_FRAME, BAR_RING, BAR_POLES, MEDIAN_POLES, PYLON_AT, COURT_CARS} from './src/game/anaheim/VenueLots';
    export {TRAFFIC_SPECS} from './src/preview/traffic';
    export {Kit} from './src/onfoot/engine/geom';
    export {driverDoor} from './src/onfoot/engine/lot-arrival';
    export {ORIGIN} from './src/onfoot/lot57/coords';
    export {buildLot, ParkedCars as LotCars} from './src/onfoot/lot57/lot';
    export {loadSite} from './src/onfoot/venues/sportsbar/def';
    export {buildBarLot} from './src/onfoot/venues/sportsbar/lot';
    export {ParkedCars as BarCars} from './src/onfoot/venues/sportsbar/parked';
  `,resolveDir:process.cwd()},
  format:'esm',platform:'node',bundle:true,write:false,define:{'import.meta.env':'{}'},loader:{'.webp':'dataurl','.glb':'dataurl'},
  plugins:[{name:'raw',setup(b) {
    b.onLoad({filter:/drive\.json$/},async ({path})=>({contents:await readFile(path,'utf8'),loader:'text'}));
  }}],
});
const {Color,Batch,District,cantina,cantinaSigns,lot57,BAR_FRAME,BAR_RING,BAR_POLES,MEDIAN_POLES,PYLON_AT,
  COURT_CARS,TRAFFIC_SPECS,Kit,driverDoor,ORIGIN,buildLot,LotCars,loadSite,buildBarLot,BarCars} =
  await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));

// Generated parked-model attribute and instance storage only. The browser
// matrix measures the whole scene, including textures and render targets.
function modelBytes(parked) {
  const buffers=new Set();
  parked.group.traverse(o=>{
    if(!o.isInstancedMesh) return;
    for(const a of [o.instanceColor,o.instanceMatrix,o.geometry.index,...Object.values(o.geometry.attributes)])
      if(a)buffers.add(a.array.buffer);
  });
  return [...buffers].reduce((n,b)=>n+b.byteLength,0);
}

const site=await loadSite(), city=new District();
assert.deepEqual(site.host,BAR_RING);
for(const k of ['origin','A','B','rot']) assert.deepEqual(site.frame[k],BAR_FRAME[k]);
const sign=site.frame.toGame(...site.frame.fromFrame(...PYLON_AT));
const dist=([x,z],[u,v])=>Math.hypot(x-u,z-v);
const art=[];
cantinaSigns(art,[]);
const centre=i=>[0,2].map(d=>{
  const v=Array.from({length:6},(_,j)=>art[i*18+j*3+d]);
  return (Math.max(...v)+Math.min(...v))/2;
});
for(const i of [2,3]) {
  const a=centre(i),b=centre(i+2);
  assert(dist(sign,[(a[0]+b[0])/2,(a[1]+b[1])/2])<.001,'bar pylon');
}

for(const [id,bar,x,z] of [['lot57',false,-5102.95,-8322.8],['stoppage',true,-6609.875,-9375]]){
  const kit=new Kit(), b=new Batch(), Cars=bar?BarCars:LotCars;
  const [ox,oz]=bar?site.frame.origin:[ORIGIN.x,ORIGIN.z];
  const lot=bar ? buildBarLot(kit,{},site.frame,site.slice,site.lot,site.def.parking.stalls,site.yourStall) : buildLot(kit,{});
  const stalls=bar?site.def.parking.stalls:lot.stalls;
  // Measure the silhouettes emitted to the actual driving batch.
  const shells=[];
  const patch=b.patch.bind(b);
  b.patch=(paint,indices,verts,tones)=>{
    if (verts.length===24 && Math.abs(verts[1]-.156)<.001) {
      const [x0,,z0,,,z1,x1]=verts;
      shells.push({paint,x:(x0+x1)/2,z:(z0+z1)/2,len:Math.abs(z1-z0),wid:Math.abs(x1-x0),face:z1<z0?Math.PI:0});
    }
    patch(paint,indices,verts,tones);
  };
  if (bar) cantina(b); else lot57(b,city.graph.links[880].path());
  const cars=COURT_CARS[id];
  assert.equal(shells.length,cars.length);
  assert.equal(new Set(cars.map(c=>c.id)).size,cars.length);
  for(const c of cars){
    const shell=shells.find(p=>dist([c.x,c.z],[p.x,p.z])<.001), model=TRAFFIC_SPECS[c.kind];
    assert(shell && shell.paint===c.paint && shell.face===c.face,c.id+' driving paint/heading');
    assert(Math.abs(shell.len-model.len)<.001 && Math.abs(shell.wid-model.wid)<.001,c.id+' model');
    assert(stalls.some(s=>!s.mine && !s.ada && s.face===c.face && dist([c.x,c.z],[s.x+ox,s.z+oz])<.001),c.id+' illegal bay');
  }
  const poles=lot.colliders.filter(c=>c.tag==='pole').map(c=>[c.ax+ox,c.az+oz]);
  const centres=bar?BAR_POLES:poles.filter(([x])=>MEDIAN_POLES.includes(x-ox));
  assert.equal(centres.length,bar?6:4);
  for(const pole of centres) {
    assert(poles.some(p=>dist(p,pole)<.001),'walking pole');
    const heads=b.lamps.filter(p=>dist([p.x,p.z],pole)<1);
    assert(heads.length && dist(pole,['x','z'].map(k=>heads.reduce((s,p)=>s+p[k],0)/heads.length))<.001,'driving pole');
  }

  city.stream(x,z,50);
  const w=city.walkers;
  // At Low and High a crossing batch needs to be in range. At Ultra
  // arrivals also remain active farther into the court.
  w.update(city.junctions,7,bar?-6609.2:x,bar?-9354.5:z,0,3,false);
  assert.equal(w.handoff(id).people.length,2,id+' entrance visitors');
  for(const [night,density,expected] of [[0,3,2],[1,10,6]]){
    w.update(city.junctions,1,x,z,night,density,true);
    const frame=w.handoff(id), people=frame.people;
    assert.equal(people.length,expected);
    for(const [i,p] of people.entries()){
      const j=(w.mesh.count-people.length*8+i*8)*16, m=w.mesh.instanceMatrix.array;
      assert(dist([p.x,p.z],[m[j+12],m[j+14]])<.001,p.id+' missing in drive mesh');
    }
    const arrival=city.lotArrival(id,{x,z,psi:.7});
    const pose=driverDoor(arrival,[ox,oz]);
    assert(dist([pose.stall.x+ox,pose.stall.z+oz-.15],[x,z])<1e-6);
    assert.equal(pose.stall.face,.7+Math.PI);
    assert(Math.abs(dist([pose.spawn.x+ox,pose.spawn.z+oz],[x,z])-Math.hypot(1.55,.95))<1e-6);
    for(const quality of ['low','hd','ultra']){
      // Only the contact decal raster needs a DOM. The real matrices, colours,
      // geometry, draw counts and colliders are exercised here without WebGL.
      const ctx={fillRect(){},beginPath(){},roundRect(){},fill(){},ellipse(){}};
      globalThis.document={createElement:()=>({getContext:()=>ctx})};
      let parked,auto;
      const level=(bar?quality!=='low':quality==='ultra')?'high':'phone';
      const far=bar?(quality==='low'?'lod':true):quality==='ultra';
      try {
        auto=new Cars(stalls,level,3,far);
        parked=new Cars(stalls,level,3,far,arrival);
      } finally { delete globalThis.document; }
      const oldBytes=modelBytes(auto),bytes=modelBytes(parked);
      auto.dispose();
      assert(bytes<oldBytes,quality+' parking buffers grew');
      if(!night)console.log(id,quality,'parking buffers',oldBytes,'to',bytes,'bytes');
      for(const [hour,share] of [[0,0],[1,1]]){
        parked.fill(share,hour);
        parked.update(0,0,true);
        assert.equal(parked.colliders.length,cars.length);
        assert.equal(parked.count,cars.length);
        const placements=parked.placements();
        const visible=[];
        parked.group.traverse(o=>{
          if(!o.isInstancedMesh || !o.instanceColor) return;
          for(let i=0;i<o.count;i++) {
            const m=o.instanceMatrix.array, j=i*16;
            visible.push({model:o.name, x:m[j+12]+ox, z:m[j+14]+oz,
              paint:new Color().fromArray(o.instanceColor.array,i*3).getHex()});
          }
        });
        assert.equal(visible.length,cars.length);
        for(const c of cars){
          const drawn=visible.find(p=>dist([c.x,c.z],[p.x,p.z])<.001);
          assert(drawn && drawn.model.includes(c.kind) && drawn.paint===c.paint,c.id+' actual instance');
          const p=placements.find(p=>p.id===c.id);
          assert(p && p.kind===c.kind && p.paint===c.paint && p.face===c.face,c.id+' walking model');
          assert(dist([p.x,p.z],[c.x,c.z])<.001,c.id+' parked offset');
        }
      }
      parked.dispose();
    }
    arrival.elapsed+=.5;
    w.update(city.junctions,1,x,z,night,density,true);
    const returned=w.handoff(id);
    assert.equal(returned.time-frame.time,.5);
    const [a]=people,[b]=returned.people;
    assert.equal(a.id,b.id);
    assert(Math.abs(Math.hypot(a.x-b.x,a.z-b.z)-.635)<.001,a.id+' lost walking phase');
    console.log('PASS',id,night?'night':'day',cars.length,'cars,',centres.length,'lights,',people.length,'people');
  }
}
city.dispose();
