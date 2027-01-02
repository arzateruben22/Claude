// From the new game assembly on Node 24:
// node tests/city-v2-ahead.mjs --before=../opt20 --src=. [--reentry]
// CPU and data diagnostic. 200 mph centreline samples at 30 Hz, both ways.
// No rendering or GPU measurements. Keep the real 50 ms drive test.
// As in city-v2-stream-cost, prime one normal tile. All six surveyed
// tiles are built in full. Other tiles only exercise the District queue.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {build} from 'esbuild';

const option=(name,def)=>process.argv.find(a=>a.startsWith('--'+name+'='))?.slice(name.length+3)??def;
const before=option('before',''),src=option('src','.'),reentry=process.argv.includes('--reentry');
assert(before,'use --before=path/to/reference/assembly');
const {lots}=JSON.parse(readFileSync(resolve(src,'src/data/anaheim/harbor-v2.json'),'utf8'));
const cpu=()=>{const {user,system}=process.threadCpuUsage();return (user+system)/1000};
const round=x=>+x.toFixed(3);
const sum=values=>values.reduce((a,b)=>a+b,0);

// Keep District.stream's real order, range switches, queue, and eviction path.
// Interpose at its import only. Outside the survey, use one real tile to prime
// graph caches, then empty meshes. The six measured tiles use the full builder.
async function compile(root){
  const {outputFiles}=await build({
    stdin:{resolveDir:resolve(root,'src/game/anaheim'),contents:`
      export {District} from './District';
      export {TILE,key} from './StreetGraph';
      export {Batch} from './StreetMesh'; export {panelMask} from './city-v2/PanelOrder'; export {shineOf} from './Shine';
      export {Mesh,BufferGeometry} from 'three';
      export {approachHarbor,harborBuilding} from './city-v2/HarborLoader';
    `},
    platform:'node',bundle:true,format:'cjs',write:false,define:{'import.meta.env':'{}'},
    plugins:[{name:'measure',setup(b){
      b.onLoad({filter:/\.json$/},({path,suffix})=>suffix==='?raw'
        ? {contents:readFileSync(path,'utf8'),loader:'text'}:undefined);
      b.onResolve({filter:/^\.\/StreetMesh$/,namespace:'file'},({importer})=>{
        if(importer.endsWith('/District.ts')) return {path:importer,namespace:'timed'};
      });
      b.onLoad({filter:/.*/,namespace:'timed'},({path})=>({
        resolveDir:dirname(path),contents:`
          export * from './StreetMesh';
          import {tile as make} from './StreetMesh';
          export function tile(...args){return observeTile(make,args)}
        `
      }));
    }}],
  });
  // A separate module graph per pass. The street switch is sampled at import.
  return new Function('module','observeTile',outputFiles[0].text);
}

// Follow the directed centre lines, carrying the fractional distance across
// link ends. Negative IDs use the reverse of a two-way link.
const south=[27,28,23,21,22,11,12,16,-7,-6,-8,-5];
const north=[4,5,8,6,7,15,13,14,19,20,26,33];
function* centres(city,lib,links){
  let prior,metres=0,s=0;
  for(const id of links){
    const link=city.graph.links[Math.abs(id)];
    assert(id>0||link.twoWay);
    if(prior!==undefined)assert.equal(prior,id>0?link.from:link.to);
    prior=id>0?link.to:link.from;
    const path=link.path(id<0);
    for(;s<path.len;s+=200*.44704/30){
      const {x,z}=path.sample(s),k=lib.key(x,z);
      yield {cell:k,x,z,metres:metres+s};
    }
    metres+=path.len;s-=path.len;
  }
}

// On reentry, revisit the same camera positions in reverse order. This is
// a cache stress case, not a steering simulation. Stay inside the loader's
// radius after leaving the whole survey window and before crossing again.
function* visits(city,lib,links){
 const points=[];
 for(const at of centres(city,lib,links)){
  yield at;
  if(reentry){
   points.push(at);
   if(links===north && at.z<=-9313.75)break;
  }
 }
 if(reentry)for(const at of points.reverse())yield {...at,back:true};
}

function buffers(g){
  // WebGL uploads each non-interleaved attribute and the entire index.
  // drawRange truncates submission only. Exclude separate instanced families.
  const attributes={},digest=createHash('sha256');
  for(const [name,attr] of Object.entries(g.attributes)){
    assert(!attr.isInterleavedBufferAttribute);
    attributes[name]=attr.array.byteLength;
    digest.update(attr.array);
  }
  const attributeBytes=sum(Object.values(attributes)),indexBytes=g.index.array.byteLength;
  return {attributes,attributeBytes,indexBytes,bytes:attributeBytes+indexBytes,
    vertices:g.attributes.position.count,triangles:g.index.count/3,farTriangles:g.userData.farCount/3,
    sha256:digest.update(g.index.array).digest('hex')};
}

async function run(init,name,links){
 globalThis.__allStreets=true;
 const module={};init(module,observeTile);
 const lib=module.exports,city=new lib.District();
 city.detail.value=true;
 assert(!city.graph.links[11].closed);
 const ids=new Set(lots.map(l=>lib.key(l.x/10,l.z/10)));
 const rows=[],frames=[],live=new Set();
 let last,primed=false,hit=0,ready=0,warm=0,peakJobs=0,peakReady=0,activeCpu=0;
 let budget=0,capture=null,returning=false,turnCache,turnRange;
 function observeTile(make,args){
   budget++;
   const id=lib.key(args[1]+1,args[2]+1);
   if(!ids.has(id)){
     if(!primed){primed=true;return make(...args)}
     const m=new lib.Mesh(new lib.BufferGeometry(),args[3]);
     m.geometry.userData.farCount=0;m.userData={neon:[],glints:[]};return m;
   }
   const state=args[8]?.ready?'ready':args[8]?'partial':'direct';
   const start=cpu(),g=make(...args);
   capture={id,state,g,args,tile:round(cpu()-start)};
   return g;
 }
 function label(){
   if(!city.ahead)return 'normal';
   if(!city.ahead.hotel)return 'hotel';
   for(const [id,j] of city.ahead.jobs)if(!j.ready)return id;
   return city.ahead.queue.length?'between':'idle';
 }
 for(const at of visits(city,lib,links)){
   if(at.back&&!returning){
     assert.equal(live.size,0,'not all original survey cells were evicted');
     assert.equal(rows.length,ids.size);
     turnRange=Math.max(Math.abs(at.x+7879.2),Math.abs(at.z+8413.75));
     assert(turnRange<1050,'turn outside approach');
     returning=true;turnCache=city.ahead;
     if(name.startsWith('candidate'))assert(turnCache,'idle cache should still be active');
   }
   const pending=at.cell!==last?lib.approachHarbor(at.x,at.z):undefined;
   if(pending){await pending;assert.equal(typeof lib.harborBuilding,'function')}
   const idle=city.ready&&last===at.cell;
   last=at.cell;capture=null;budget=0;
   const stage=label(),t0=cpu(),w0=performance.now();
   city.stream(at.x,at.z,1);
   const wall=round(performance.now()-w0),ms=round(cpu()-t0);
   assert(budget<=1);
   let cost=0,firstBounds=0;
   if(city.ahead){
    assert(city.ahead.jobs.size<=4);
    peakJobs=Math.max(peakJobs,city.ahead.jobs.size);
    for (const [id,j] of city.ahead.jobs){
      assert(!city.tiles.has(id));
      if(j.ready){
        assert(!j.ready.parent);
        const g=j.ready.geometry;
        cost+=g.index.array.byteLength+sum(Object.values(g.attributes).map(a=>a.array.byteLength));
      }
    }
    peakReady=Math.max(peakReady,cost);
   }
   if(capture){
    const {id,state,g:mesh,args,tile}=capture,g=mesh.geometry;
    assert(mesh.userData.harborDetail && city.tiles.get(id)===mesh&&!live.has(id));
    live.add(id);g.addEventListener('dispose',()=>assert(live.delete(id)));
    const tm=cpu(),bounds=city.limits.get(g)??city.tileBounds(id,g),bs=round(cpu()-tm);
    firstBounds=bs;
    const mirror=lib.shineOf(g);
    const digest=createHash('sha256').update(mirror.pos).update(mirror.col).update(mirror.pav).update(lib.panelMask.get(g));
    digest.update(JSON.stringify([bounds,mesh.userData,g.userData,args[6],args[4].map(({path,...a})=>[a,path.id])]));
    const {sha256,bytes}=buffers(g),aux=digest.digest('hex');
    if(returning)assert.equal(city.ahead,turnCache,'lost the idle cache on reentry');
    rows.push({id,state,tile,ms,bs,sha256,aux,bytes,returning,reused:!!args[8]?.returning});
    if(state==='ready')ready++;if(state!=='direct')warm++;
    console.log(name,id,state,tile,ms,bs);
   }
   if((idle&&lib.harborBuilding&&Math.abs(at.z+8413.75)<=1050)||capture){
    frames.push({i:frames.length,stage:capture?.id??stage,kind:capture?.state??'idle',ms,wall,m:round(at.metres)});
    frames.at(-1).bounds=firstBounds;
    if(ms+firstBounds>50)hit++;
    activeCpu+=ms+firstBounds;
   }
 }
 assert.equal(live.size,0);
 assert.deepEqual(new Set(rows.map(r=>r.id)),ids);
 assert.equal(rows.length,ids.size*(reentry?2:1));
 city.dispose();
 assert(!city.ahead);
 const peakTile=Math.max(...rows.map(r=>r.ms+r.bs)),peakIdle=Math.max(...frames.filter(r=>r.kind==='idle').map(r=>r.ms));
 console.log({name,ready,warm,peakTile,peakIdle,peakJobs,peakReady,hit,activeCpu:round(activeCpu)});
 return {name,ready,warm,peakTile,peakIdle,peakJobs,peakReady,hit,turnRange,activeCpu:round(activeCpu),rows,frames};
}
const out=option('out','tests/out/city-v2/ahead/result.json'),runs=[];
mkdirSync(dirname(out),{recursive:true});
let ref;
for(const [root,name] of [[before,'reference'],[src,'candidate']]){
 const init=await compile(root);
 for(const links of [north,south]){
   const result=await run(init,name+(links===south?'-south':'-north'),links);
   runs.push(result);
   writeFileSync(out,JSON.stringify(runs,null,2));
   for(let first=0;first<result.rows.length;first+=6){
     const sign=Object.fromEntries(result.rows.slice(first,first+6).map(r=>[r.id,[r.sha256,r.aux]]));
     ref??=sign;
     assert.deepEqual(sign,ref,'geometry, mask or metadata changed');
   }
 }
}
console.log('Matching six-cell data, masks and bounds in both directions. All survey tiles released.');
for(const candidate of runs.slice(2)){
 console.log(candidate.name,candidate.hit,'host CPU samples above 50 ms');
 for(let first=0;first<candidate.rows.length;first+=6){
   const count=candidate.rows.slice(first,first+6).filter(r=>r.state==='ready').length;
   const reused=candidate.rows.slice(first,first+6).filter(r=>r.reused).length;
   console.log(candidate.name,first?'reentry':'first entry',count+'/6 ready',reused,'retained');
   assert.equal(count,6,'survey storage not ready at the normal tile handoff');
 }
}
