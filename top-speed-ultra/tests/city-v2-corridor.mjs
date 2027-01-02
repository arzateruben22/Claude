// node tests/city-v2-corridor.mjs [--self-test]
// A CPU-only streaming check. Every road tile, including adjacent streets,
// uses the production builder. No fake distant tiles or interposed loaders.
// Complements city-v2-drive and city-v2-soak, neither is replaced here.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';

const runs={
  north:[4,5,8,6,7,15,13,14,19,20,26,33],
  south:[27,28,23,21,22,11,12,16,-7,-6,-8,-5],
};
async function compile(){
  const result=await build({
    stdin:{resolveDir:process.cwd(),contents:`
      export {District} from './src/game/anaheim/District';
      export {streamDistrict} from './src/game/house-street';
      export {key} from './src/game/anaheim/StreetGraph';
      export {harborTiles} from './src/game/anaheim/HarborCorners';
      export {approachHarbor} from './src/game/anaheim/city-v2/HarborLoader';
    `},
    platform:'node',bundle:true,format:'cjs',write:false,define:{'import.meta.env':'{}'},
    plugins:[{name:'raw-json',setup(b){
      b.onLoad({filter:/\.json$/},({path,suffix})=>suffix==='?raw'?
        {contents:readFileSync(path,'utf8'),loader:'text'}:undefined);
    }}],
  });
  const module={};
  globalThis.__allStreets=true;
  new Function('module',result.outputFiles[0].text)(module);
  return module.exports;
}

function road(graph,ids){
  let distance=0,node;
  const legs=ids.map(id=>{
    const edge=graph.links[Math.abs(id)];
    assert(!edge.closed&&(id>0||edge.twoWay));
    if(node!==undefined)assert.equal(node,id>0?edge.from:edge.to);
    node=id>0?edge.to:edge.from;
    const path=edge.path(id<0),start=distance;
    distance+=path.len;
    return {path,start,end:distance};
  });
  return {
    distance,
    at(m){
      const {path,start}=legs.find(l=>m<l.end)??legs.at(-1);
      return path.at(m-start,path.laneCenter(path.lanes-1));
    }
  };
}

function geometryBytes(g){
  let bytes=g.index.array.byteLength;
  for(const attr of Object.values(g.attributes))bytes+=attr.array.byteLength;
  return bytes;
}

function requireTile(city,lib,pos,quality){
  const id=lib.key(pos.x,pos.z),mesh=city.tiles.get(id);
  assert(mesh&&mesh.parent===city.group&&mesh.geometry.index?.count>0,'unavailable road tile '+id);
  if(lib.harborTiles.has(id))assert.equal(mesh.userData.harborDetail,quality,'fallback or stale survey tile '+id);
}

function audit(record){
  assert.equal(record.found,6,'not all surveyed tiles became active');
  assert.equal(record.released,record.opened,'retained active geometry');
  assert.equal(record.pending,0,'retained prefetch geometry');
  assert(record.maxJobs<=4,'prefetch capacity');
  assert(record.maxTiles===25,'district capacity');
  assert(record.peakBytes>0&&record.peakSurveyBytes>0,'no mesh buffers');
  assert(record.samples>0&&record.sampledM>=record.distanceM-.001,'short corridor traversal');
  assert(record.corridorChecks>=record.samples,'missing lookahead checks');
  assert(record.crossed,'missed Orangewood');
}

const cpu=()=>{const {user,system}=process.threadCpuUsage();return (user+system)/1000};
const round=n=>Math.round(100*n)/100;
function run(lib,city,direction,mph,quality){
  const route=road(city.graph,runs[direction]),step=.44704*mph/30;
  const record={direction,mph,quality:quality?'Ultra':'Retro',distanceM:round(route.distance),
    sampledM:0,samples:0,corridorChecks:0,opened:0,released:0,found:0,crossed:false,
    pending:0,maxTiles:0,maxJobs:0,peakBytes:0,peakSurveyBytes:0,peakStandbyBytes:0,
    peakCpuMs:0,peakWallMs:0,over50Cpu:0,over50Wall:0,
    surveyArrivals:0,readyArrivals:0,slowestMetres:0,slowestAdded:[],peakSurveyArrivalCpuMs:0,
    over50SurveyArrivalCpu:0};
  city.detail.value=quality;
  const seen=new Set(),live=new Set(),pending=new Set(),observed=new WeakSet();
  // The same resident geometry can be wrapped in a new Mesh on return.
  // Track its disposer by BufferGeometry identity, not a tile id.
  const watch=(g,target)=>{
    if(target.has(g))return;
    target.add(g);
    if(observed.has(g))return;
    observed.add(g);
    g.addEventListener('dispose',()=>{
      if(live.delete(g))record.released++;
      else assert(pending.delete(g),'unexpected second disposal');
    });
  };
  for(let frame=0;;frame++){
    const metres=Math.min(frame*step,route.distance),pos=route.at(metres);
    const t=cpu(),w=performance.now();
    // Only starting placement gets a full window. Each movement sample
    // contributes one streaming tick, including when a new row enters.
    lib.streamDistrict(city,pos.x,pos.z,frame===0?25:1);
    const wall=performance.now()-w,ms=cpu()-t;
    const slowest=frame>0&&ms>record.peakCpuMs;
    if(slowest){
      record.slowestMetres=round(metres);
      record.slowestAdded=[];
    }
    if(frame){
      record.peakCpuMs=Math.max(record.peakCpuMs,ms);
      record.peakWallMs=Math.max(record.peakWallMs,round(wall));
      if(ms>50)record.over50Cpu++;
      if(wall>50)record.over50Wall++;
    }
    record.samples++;
    record.sampledM=round(metres);
    for(let m=metres;m<=Math.min(route.distance,metres+100);m+=20){
      requireTile(city,lib,route.at(m),quality);
      record.corridorChecks++;
    }
    if(Math.abs(pos.x+7879.2)<35&&Math.abs(pos.z+8413.75)<35)record.crossed=true;
    let bytes=0,surveyBytes=0,standby=0;
    for(const [id,mesh] of city.tiles){
      const g=mesh.geometry;
      if(!live.has(g)){
        if(slowest)record.slowestAdded.push(id);
        if(lib.harborTiles.has(id)){
          record.surveyArrivals++;
          if(pending.has(g))record.readyArrivals++;
          if(frame){
            record.peakSurveyArrivalCpuMs=Math.max(record.peakSurveyArrivalCpuMs,round(ms));
            if(ms>50)record.over50SurveyArrivalCpu++;
          }
        }
        pending.delete(g);
        watch(g,live);
        record.opened++;
      }
      assert.equal(mesh.parent,city.group);
      const cost=geometryBytes(g);
      bytes+=cost;
      if(lib.harborTiles.has(id)){
        seen.add(id);
        assert.equal(mesh.userData.harborDetail,quality,'survey detail '+id);
        surveyBytes+=cost;
      }
    }
    assert.equal(live.size,city.tiles.size,'evicted tile survived in memory');
    assert.equal(city.tiles.size,city.junctions.size,'stale signal records');
    for(const [id,job] of city.ahead?.jobs??[]){
      assert(!city.tiles.has(id),'active tile queued again');
      if(job.ready){
        assert(!job.ready.parent);
        watch(job.ready.geometry,pending);
        standby+=geometryBytes(job.ready.geometry);
      }
    }
    assert(pending.size<=(city.ahead?.jobs.size??0),'leaked standby surface');
    record.maxTiles=Math.max(record.maxTiles,city.tiles.size);
    record.maxJobs=Math.max(record.maxJobs,city.ahead?.jobs.size??0);
    record.peakBytes=Math.max(record.peakBytes,bytes);
    record.peakSurveyBytes=Math.max(record.peakSurveyBytes,surveyBytes);
    record.peakStandbyBytes=Math.max(record.peakStandbyBytes,standby);
    if(metres===route.distance)break;
  }
  record.peakCpuMs=round(record.peakCpuMs);
  record.found=seen.size;
  city.dispose();
  assert(!city.ahead&&!city.tiles.size);
  record.pending=pending.size;
  audit(record);
  return record;
}

if(process.argv.includes('--self-test')){
  const good={found:6,released:30,opened:30,pending:0,maxJobs:4,maxTiles:25,
    peakBytes:20,peakSurveyBytes:7,samples:99,sampledM:300,distanceM:300,corridorChecks:120,crossed:true};
  audit(good);
  for(const fault of [{found:5},{opened:31},{pending:1},{maxJobs:5},{maxTiles:26},
    {peakBytes:0},{sampledM:290},{corridorChecks:97},{crossed:false}])assert.throws(()=>audit({...good,...fault}));
  const lib={key:()=>1,harborTiles:new Set([1])},city={tiles:new Map(),group:{}};
  assert.throws(()=>requireTile(city,lib,{},true),/unavailable/);
  city.tiles.set(1,{parent:city.group,geometry:{index:{count:3}},userData:{harborDetail:false}});
  assert.throws(()=>requireTile(city,lib,{},true),/stale survey tile/);
  console.log('Rejected 11 planted faults. No corridor run.');
}else{
  const lib=await compile();
  // Decode once before the first leg. Cold delivery is a separate test.
  await lib.approachHarbor(-7879.2,-8413.75);
  const results=[];
  for(const mph of [200,120,60])for(const quality of [true,false])for(const direction of Object.keys(runs)){
    const record=run(lib,new lib.District(),direction,mph,quality);
    console.log(JSON.stringify(record));
    results.push(record);
  }
  assert.equal(results.length,12);
  for(const row of results){
    const control=results.find(r=>r.quality===row.quality&&r.direction===row.direction);
    assert.equal(row.peakSurveyBytes,control.peakSurveyBytes,'speed-dependent survey buffer peak');
  }
  console.log('PASS CPU corridor continuity and buffer release. Timing samples diagnostic only.');
}
