// Run in the game folder on Node 24:
// node tests/city-v2-stream-cost.mjs --before=. --src=tests/out/city-v2/assembled10
// After integration point --before at an unmodified game tree and --src at .
// --idle also checks the actual District warm path over 40 idle ticks.
// --retro-budget checks all six mesh buffers plus the extra shared sign vertices.
// Host CPU diagnostic only. No GL, GPU residency estimate, frame test or soak.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {build} from 'esbuild';

const option=(name,def)=>process.argv.find(a=>a.startsWith('--'+name+'='))?.slice(name.length+3)??def;
const before=option('before','.'),src=option('src','tests/out/city-v2/assembled10');
const {lots}=JSON.parse(readFileSync(resolve(src,'src/data/anaheim/harbor-v2.json'),'utf8'));
const cpu=()=>{const {user,system}=process.threadCpuUsage();return (user+system)/1000};
const round=x=>+x.toFixed(3);
const sum=values=>values.reduce((a,b)=>a+b,0);

// Keep District.stream's real order, range switches, queue, and eviction path.
// Interpose at its import only. Outside the survey, use one real tile to prime
// graph caches, then empty meshes. The six measured tiles use the full builder.
async function compile(root,hasLoader){
  const {outputFiles}=await build({
    stdin:{resolveDir:resolve(root,'src/game/anaheim'),contents:`
      export {District} from './District';
      export {TILE,key} from './StreetGraph';
      export {Batch} from './StreetMesh';
      export {Mesh,BufferGeometry} from 'three';
      ${hasLoader?"export {approachHarbor,harborBuilding} from './city-v2/HarborLoader';":''}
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

// Follow the directed Harbor centre lines in one-metre steps. Only replay
// changes of centre cell. Negative IDs are the reverse of a two-way link.
const south=[27,28,23,21,22,11,12,16,-7,-6,-8,-5];
const north=[4,5,8,6,7,15,13,14,19,20,26,33];
function* centres(city,lib,links){
  let cell,prior,metres=0;
  for(const id of links){
    const link=city.graph.links[Math.abs(id)];
    assert(id>0||link.twoWay);
    if(prior!==undefined)assert.equal(prior,id>0?link.from:link.to);
    prior=id>0?link.to:link.from;
    const path=link.path(id<0);
    for(let s=0;s<path.len;s++){
      const {x,z}=path.sample(s),k=lib.key(x,z);
      if(k!==cell){
        cell=k;
        yield {cell,x,z,metres:metres+s};
      }
    }
    metres+=path.len;
  }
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

async function run(init,name,open,ultra,links=south,idle=false){
  globalThis.__allStreets=open;
  const module={};
  init(module,observeTile);
  const lib=module.exports,city=new lib.District();
  city.detail.value=ultra;
  assert.equal(lib.TILE,160);
  assert.equal(city.graph.links[11].closed,!open);
  const ids=new Set(lots.map(l=>lib.key(l.x/10,l.z/10)));
  const rows=[],active=new Set();
  let at,slot,loadAt,live=0,peakBytes=0,packMs=0,primed=false;
  let merges=0,peakIdleCpuMs=0;
  if(idle){
    const merge=lib.Batch.prototype.hotelShell;
    lib.Batch.prototype.hotelShell=function(b){
      merges++;
      return merge.call(this,b);
    };
  }
  const pack=lib.Batch.prototype.mesh;
  lib.Batch.prototype.mesh=function(...args){
    const t=cpu(),result=pack.apply(this,args);
    packMs=cpu()-t;
    return result;
  };
  function observeTile(make,args){
    const id=lib.key(args[1]+1,args[2]+1);
    slot++;
    if(!ids.has(id)){
      if(!primed){primed=true;return make(...args)}
      const mesh=new lib.Mesh(new lib.BufferGeometry(),args[3]);
      mesh.geometry.userData.farCount=0;
      mesh.userData={neon:[],glints:[]};
      return mesh;
    }
    assert(primed && !active.has(id));
    const t=cpu(),start=performance.now(),mesh=make(...args);
    const wallMs=performance.now()-start,built=cpu();
    const g=mesh.geometry;
    // clipTiles computes these bounds on first use. Time separately.
    city.tileBounds(id,g);
    const end=cpu();
    assert.equal(mesh.userData.harborDetail,lib.approachHarbor&&open?ultra:undefined);
    // StreetLights.upload combines nonindexed sign quads into its existing
    // display mesh. Count their XYZ/UV float32 storage even without GL.
    const plates=(args[6]??[]).filter(b=>b.harbor).map(b=>b.harbor.slot);
    const row={id,plates,centre:at.cell,entryZ:round(at.z),slot,
      leadM:loadAt?round(at.metres-loadAt.metres):null,
      buildCpuMs:round(built-t),packCpuMs:round(packMs),boundsCpuMs:round(end-built),
      buildWallMs:round(wallMs),...buffers(g)};
    rows.push(row);
    active.add(id);
    live+=row.bytes;
    peakBytes=Math.max(peakBytes,live);
    g.addEventListener('dispose',()=>{
      assert(active.delete(id));
      live-=row.bytes;
    });
    return mesh;
  }
  for(at of centres(city,lib,links)){
    const pending=lib.approachHarbor?.(at.x,at.z);
    if(pending){
      assert(open&&!loadAt);
      loadAt=at;
      await pending;
      assert.equal(typeof lib.harborBuilding,'function');
    }
    slot=0;
    // Drain each five-tile strip at its entry pose, one request per call.
    do {city.stream(at.x,at.z,1);assert(slot<=25)} while(!city.ready);
    if(idle&&loadAt&&links===south&&rows.length===0&&at===loadAt){
      const start=slot;
      for(let i=0;i<40;i++){
        const t=cpu();
        city.stream(at.x,at.z,1);
        peakIdleCpuMs=Math.max(peakIdleCpuMs,cpu()-t);
      }
      assert.equal(slot,start,'tile regenerated at rest');
    }
    for(const id of ids){
      assert.equal(city.tiles.has(id),active.has(id));
      if(!active.has(id))for(const map of [city.junctions,city.banners,city.signs,city.glints])
        assert(!map.has(id),'retained records '+id);
    }
  }
  assert.deepEqual(new Set(rows.map(r=>r.id)),ids);
  assert.equal(rows.length,ids.size);
  assert.equal(live,0,'all survey tiles must be disposed before District.dispose');
  assert.equal(active.size,0);
  assert.equal(!!loadAt,!!lib.approachHarbor&&open);
  city.dispose();
  const peak=rows.reduce((a,b)=>a.buildCpuMs>b.buildCpuMs?a:b);
  if(idle)assert.equal(merges,1,'prepared hotel was not used exactly once');
  const plates=rows.flatMap(r=>r.plates);
  const summary={name,plateBytes:plates.length*6*5*4,allTriangles:sum(rows.map(r=>r.triangles))+plates.length*2,merges,peakIdleCpuMs:round(peakIdleCpuMs),loadZ:loadAt?round(loadAt.z):null,peakBytes,peakCpuTile:peak.id,
    peakBuildCpuMs:peak.buildCpuMs,peakBuildWallMs:Math.max(...rows.map(r=>r.buildWallMs)),
    released:rows.length};
  console.log(summary);
  console.table(rows.map(({attributes,sha256,...r})=>r));
  return {...summary,rows};
}

const old=await compile(before,false),candidate=await compile(src,true);
const runs=[
  await run(old,'before-closed',false,true),
  await run(candidate,'after-closed',false,true),
  await run(old,'before-open',true,true), // original tile() takes no tier
  await run(candidate,'after-ultra',true,true),
  await run(candidate,'after-retro',true,false),
  await run(candidate,'after-ultra-north',true,true,north),
];
const idle=process.argv.includes('--idle');
if(idle)runs.push(await run(candidate,'after-ultra-warm',true,true,south,true));
const folder='tests/out/city-v2/stream-cost'+(idle?'-idle':'');
mkdirSync(folder,{recursive:true});
writeFileSync(folder+'/tiles.json',JSON.stringify({node:process.version,before,src,runs},null,2)+'\n');
const hashes=run=>Object.fromEntries(run.rows.map(row=>[row.id,row.sha256]));
assert.deepEqual(hashes(runs[0]),hashes(runs[1]),'changed closed tile buffers');
assert.deepEqual(hashes(runs[3]),hashes(runs[5]),'direction-dependent tile buffers');
if(idle)assert.deepEqual(hashes(runs[3]),hashes(runs[6]),'prepared vs direct tile buffers');

if(process.argv.includes('--retro-budget')){
  const base=runs[2],retro=runs[4],plates=retro.rows.flatMap(r=>r.plates);
  assert.equal(plates.filter(k=>k===6).length,8,'missing tactile field');
  assert.deepEqual(new Set(plates),new Set([0,1,2,3,4,5,6]),'missing label');
  const bytes=retro.peakBytes+retro.plateBytes;
  assert(bytes<=base.peakBytes,'Retro buffers '+bytes+' > '+base.peakBytes);
  assert(retro.allTriangles<=base.allTriangles,'Retro triangles '+retro.allTriangles+' > '+base.allTriangles);
  console.log('Six cells plus plates',bytes,'B and',retro.allTriangles,'triangles. Headroom',base.peakBytes-bytes,'B and',base.allTriangles-retro.allTriangles,'triangles.');
}
