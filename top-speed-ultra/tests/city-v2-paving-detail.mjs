// Check the drawings against the actual road batch. Use --src=<study-root>
// to test a detached integration, or omit it after integration. A misplaced
// inlet must fail with --break-inlet. Run this with the game folder as cwd.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {build} from 'esbuild';

const root=resolve(process.argv.find(a=>a.startsWith('--src='))?.slice(6)??'.');
const script=await build({
  stdin:{resolveDir:root,contents:`
    export {StreetGraph,key} from './src/game/anaheim/StreetGraph';
    export {Batch,streetMaterial} from './src/game/anaheim/StreetMesh';
    export {approaches,stopBack} from './src/game/anaheim/Signals';
    export {pavingRuns,HARBOR_PAVING,HARBOR_GATE} from './src/game/anaheim/city-v2/HarborPaving';`},
  bundle:true,platform:'node',format:'esm',write:false,define:{'import.meta.env':'{}'},
  plugins:[{name:'raw',setup(b){
    b.onLoad({filter:/\.json$/},({path,suffix})=>suffix==='?raw'?{contents:readFileSync(path,'utf8'),loader:'text'}:undefined);
  }}],
});
async function load(open){
  globalThis.__allStreets=open;
  try{
    return await import('data:text/javascript;base64,'+Buffer.from(script.outputFiles[0].contents).toString('base64')+'#'+open);
  }catch(e){throw new Error(e.message)}
}
const closed=await load(false);
assert.equal(closed.HARBOR_PAVING,'');
assert.match(closed.HARBOR_GATE,/const bool hbPaving = false/);
const {StreetGraph,key,Batch,approaches,stopBack,pavingRuns,HARBOR_PAVING,HARBOR_GATE,streetMaterial}=await load(true);
const graph=new StreetGraph(),shader={uniforms:{},vertexShader:'',fragmentShader:'#include <color_fragment>'};
const material=streetMaterial({value:1},{value:true});
material.onBeforeCompile(shader);
assert.match(HARBOR_GATE,/urbanHarbor && urbanDetail && urbanRetro < .5/);
assert.match(HARBOR_PAVING,/if \(hbPaving &&/);
assert.doesNotMatch(HARBOR_PAVING,/\b(uniform|varying|texture\w*|discard|gl_FragDepth)\b/);
assert.ok(shader.fragmentShader.includes(HARBOR_PAVING)&&shader.fragmentShader.includes(HARBOR_GATE));
assert.match(shader.fragmentShader,/!hbPaving && mr </,'old and new covers must be exclusive');
let reflectors=0,manholes=0,valves=0,bars=0,min=Infinity,peak=0;
const roads=Object.keys(pavingRuns).map(Number);
assert.deepEqual(roads,[6,7,10,11,12,13,15,16,18]);
for(const id of roads){
  const road=graph.links[id],p=road.path(),curbs=[],paint=[],tiles=new Set(),faces=[];
  const [s,d,u,v,begin,end,stop]=pavingRuns[id];
  const drain=process.argv.includes('--break-inlet')&&id===13?v-.25:v;
  assert.ok(HARBOR_PAVING.includes('vec4('+[s,d,u,v].join(',')+')'));
  for(let a=0;a<p.len;a+=8){
    const q=p.sample((a+Math.min(p.len,a+8))/2);
    tiles.add(key(q.x,q.z));
  }
  class Probe extends Batch {
    strip(path,a,b,l,r,y,c,...rest){
      if(c===0xcec9b9) curbs.push([a,b,Math.sign(l)]);
      if(y===.014) paint.push([a,b,l,r]);
      super.strip(path,a,b,l,r,y,c,...rest);
    }
  }
  for(const tile of tiles){
    const b=new Probe();
    b.harborDetail=true;
    b.road(road,tile,graph);
    // Reconstruct the asphalt triangles using the quantized UVs the shader
    // actually receives. Neither the true path nor its edge is a straight
    // line between every two mesh stations.
    const geo=b.mesh(material).geometry,{paving,position}=geo.attributes,ix=geo.index.array;
    const point=i=>[paving.getX(i)/8-1,(paving.getY(i)/1024-p.lanes/2)*3.6,position.getX(i),position.getZ(i)];
    for(let i=0;i<ix.length;i+=3)if(paving.getX(ix[i])>=8&&position.getY(ix[i])===0)
      faces.push([point(ix[i]),point(ix[i+1]),point(ix[i+2])]);
    geo.dispose();
  }
  const inside=(station,offset,radius)=>{
    const target=p.at(station,offset),hits=[];
    for(const [a,b,c] of faces){
      const u=b[0]-a[0],v=b[1]-a[1],w=c[0]-a[0],z=c[1]-a[1],det=u*z-v*w;
      const x=((station-a[0])*z-(offset-a[1])*w)/det,y=((offset-a[1])*u-(station-a[0])*v)/det;
      if(x>=-1e-9&&y>=-1e-9&&x+y<=1+1e-9){
        const at=j=>a[j]+(b[j]-a[j])*x+(c[j]-a[j])*y;
        hits.push({x:at(2),z:at(3)});
      }
    }
    assert.ok(hits.length,'missing pavement at link '+id+' station '+station);
    const q=hits[0];
    assert.ok(hits.every(m=>Math.hypot(m.x-q.x,m.z-q.z)<.001),'multiple surfaces');
    peak=Math.max(peak,Math.hypot(q.x-target.x,q.z-target.z));
    assert.ok(Math.max(Math.abs(q.x+7879.2),Math.abs(q.z+8413.75))<150-radius,'outside study '+id);
    assert.ok(road.halfWidth(station)-Math.abs(offset)>radius,'outside paving '+id);
    assert.ok(graph.near(q.x,q.z).every(r=>r===road||r.gap(q.x,q.z,true)>radius),'crossing another link '+id);
  };
  const unpainted=(station,offset,halfLength,halfWidth)=>{
    for(const [a,b,l,r] of paint){
      if(a>=station+halfLength||b<=station-halfLength)continue;
      const gap=Math.max(l-offset,offset-r)-halfWidth;
      assert.ok(gap>0,'overlaps stripe at link '+id+' station '+station);
      min=Math.min(min,gap);
    }
  };
  const valve=road.lanes===6||s>200;
  if(valve)valves++;else manholes++;
  const radius=valve ? .13 : .38;
  inside(s,d,radius);
  unpainted(s,d,radius,radius);
  assert.equal(curbs.filter(([a,b,sign])=>a<=u-.455&&b>=u+.455&&Math.sign(drain)===sign).length,1,'missing or duplicate curb '+id);
  for(const t of [u-.455,u,u+.455]){
    inside(t,drain,.13);
    assert.ok(Math.abs(road.halfWidth(t)-Math.abs(drain)-.16)<.001,'inlet must sit 16 cm in from the edge on '+id);
  }
  unpainted(u,drain,.455,.13);
  if(stop){
    const arm=approaches(graph,road).find(a=>a.path===p||a.path===road.path(true));
    const back=stopBack(arm.path)-.535;
    assert.ok(Math.abs((arm.path===p?p.len-back:back)-stop)<.02,'stop bar mismatch '+id);
    bars++;
  }
  for(let t=5.5;t<end;t+=8)if(t>begin){
    for(let j=1;j<p.lanes;j++){
      if(p.lanes===3&&j===1&&stop>0&&t>stop-29)continue;
      const offset=p.edgeL+j*p.laneWidth;
      inside(t,offset,.052);
      unpainted(t,offset,.052,.052);
      assert.ok(Math.hypot(t-s,d-offset)>.46,'overlaps a round cover');
      reflectors++;
    }
  }
}
assert.equal(bars,4);
assert.ok(peak<.05,'mesh position differs from path by '+peak+' m');
console.log('PASS',roads.length,'curb grates,',manholes,'manholes,',valves,'valves,',reflectors,'reflectors,',bars,'stop bars.');
console.log('Minimum projected stripe clearance',min.toFixed(3),'m, peak mesh error',peak.toFixed(3),'m. Placements and sizes estimated.');
