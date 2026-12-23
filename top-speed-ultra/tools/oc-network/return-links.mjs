// Validate the reviewed temporary return pairs against the current ODbL network.
// From top-speed-ultra run node tools/oc-network/return-links.mjs [--propose].
// --propose writes candidates under tests/out only. Nothing modifies map data.
// --replay=tests/out/prior-return-links.json reproduces the current assignment
// from a previous reviewed table, comparing the resulting curves sample by sample.
import {build} from 'esbuild';
import {readFile, mkdir, writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {searchReturns} from './return-search.mjs';

const result=await build({
  stdin:{resolveDir:process.cwd(),contents:`
    export { Network } from './src/game/world/Network';
    export { freewayReturn, FreewayReturn } from './src/game/world/FreewayReturn';
    export { returnGeometry } from './src/game/world/ReturnMesh';`},
  format:'esm',platform:'node',bundle:true,write:false,define:{'import.meta.env':'{}'},
});
const {Network, freewayReturn, FreewayReturn, returnGeometry}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
const net=await Network.load(), exits=JSON.parse(await readFile('src/data/anaheim/drive-exits.json','utf8'));
const reviewed=JSON.parse(await readFile('src/data/return-links.json','utf8'));
// Pursuit still uses reviewed loops at exits with a Free Drive street.
// Check those as well, without proposing new loops on mapped streets.
const dead=net.paths.filter(p=>!p.next && (!(p.id in exits) || p.id in reviewed));
const taken=new Set(), fitted=[];
let vertices=0;

// Keep distinct decks at least a vehicle height apart, using the same
// swept centreline on the approach and on the return. Reject figure eights.
function crosses(a,b) {
  if(a.maxX<b.minX-9 || a.minX>b.maxX+9 || a.maxZ<b.minZ-9 || a.minZ>b.maxZ+9)return false;
  for(let i=0;i<a.n;i+=2)for(let j=0;j<b.n;j+=2){
    if(a===b && Math.abs(i-j)<10)continue;
    if(Math.abs(a.ys[i]-b.ys[j])>5.5)continue;
    if((a.xs[i]-b.xs[j])**2+(a.zs[i]-b.zs[j])**2<56)return true;
  }
  return false;
}

// The 13 cloverleaves surveyed by LANES_SCAN must retain the entire
// receiving lane. Reassigning a shoulder merge to a generic raised taper
// would occupy its first 80 m again, even if no mainline was touched.
const loopRamps=new Set([151,207,221,233,282,298,608,703,705,751,794,801,860]);
function obstacle(t,neighbours=fitted) {
  if(loopRamps.has(t.target.id) && !t.shoulderMerge)return 'cloverleaf taper';
  if(Math.max(...t.ks.map(Math.abs))>.15) return 'curvature';
  if(Math.max(...t.ss.map(Math.abs))>(t.source.main?.25:.2))return 'grade';
  if(crosses(t,t))return 'self crossing';
  if(neighbours.some(u=>crosses(t,u)))return 'overlap';
  const walls=[];
  for(let i=0;i<t.n;i++){
    const x=t.xs[i],z=t.zs[i];
    for(const w of net.wallsNear(x,z,t.ys[i],3,walls)){
      const dx=w.bx-w.ax,dz=w.bz-w.az;
      const k=Math.max(0,Math.min(1,((x-w.ax)*dx+(z-w.az)*dz)/(dx*dx+dz*dz)));
      if(Math.hypot(x-w.ax-k*dx,z-w.az-k*dz)<1.6)return 'barrier';
    }
  }
  // Check the actual mesh vertices against the carriageways and Go To ramps.
  // The normal browser network suite separately scans its triangles.
  const geo=returnGeometry(net,t,0,0),pos=geo.attributes.position;
  for(const i of new Set(geo.index.array)){
    vertices++;
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    for(const h of net.near(x,z,1)){
      const p=h.path;
      if(p===t.source || !p.lanesClear || h.s<0 || h.s>p.end || h.d<p.edgeL+.15 || h.d>p.edgeR-.15) continue;
      const gap=y-p.height(h.s);
      if(gap>=.05 && gap<=4.5)return 'clearance over '+p.id;
    }
  }
}

for(const p of dead){
  const lane=freewayReturn(net,p);
  if(!lane)continue;
  const q=lane.target;
  assert.equal(q.id,reviewed[p.id]);
  assert(!taken.has(q),'merge already assigned at '+q.id);
  if(p.main) assert(q.main && p.route===q.route && p.dir!==q.dir);
  else assert(!q.main && !q.prev && !q.inc.length && net.leadsTo(q),'not an unconnected entrance '+q.id);
  assert.equal(obstacle(lane),undefined,'unsafe return at '+p.id);
  taken.add(q);fitted.push(lane);
}
assert.equal(fitted.length,Object.keys(reviewed).length);
console.log(fitted.length,'verified pairs,',vertices,'indexed vertices,',dead.length-fitted.length,'remaining ends');

const replay=process.argv.find(arg=>arg.startsWith('--replay='))?.slice(9);
if(process.argv.includes('--propose') || replay){
  const current=new Map(fitted.map(t=>[t.source.id,t]));
  const seed=new Map(current);
  if(replay){
    const prior=JSON.parse(await readFile(replay,'utf8'));
    seed.clear();
    for(const [id,to] of Object.entries(prior)){
      const before=current.get(+id);
      assert(before,'lost previously served source '+id);
      if(before.target.id===to)seed.set(+id,before);
      else {
        assert(!before.source.main);
        const lane=new FreewayReturn(before.source,net.paths[to],0,{});
        lane.clear(net);
        seed.set(+id,lane);
      }
    }
  }
  const {selected,standard,changes,profiles,reasons}=searchReturns({
    net,dead,seed,FreewayReturn,obstacle,crosses
  });
  const checked=[],receivers=new Set();
  for(const [id,t] of selected){
    assert(!receivers.has(t.target.id),'duplicate target '+t.target.id);
    receivers.add(t.target.id);
    assert.equal(obstacle(t,checked),undefined,'unsafe candidate '+id);
    checked.push(t);
    if(replay){
      const built=current.get(id);
      assert.equal(t.target.id,built.target.id);
      for(const coord of ['xs','ys','zs'])assert.deepEqual(t[coord],built[coord],'geometry changed at '+id);
    }
  }
  if(replay)assert.equal(selected.size,current.size);
  for(const id of seed.keys())assert(selected.has(id),'unserved source '+id);
  console.log('Starting pairs',seed.size,'after reassignment',standard,'after fitting',selected.size);
  console.log('Remaining ramps',reasons);
  await mkdir('tests/out',{recursive:true});
  await writeFile('tests/out/new-return-links.json',JSON.stringify({changes,profiles})+'\n');
}

// Audit a direct parallel fallback from the off-ramp's fork. A positive
// result is only a candidate: both turns and the merge still need a fit.
if(process.argv.includes('--propose')){
  const audit={};
  const record=k=>{audit[k]=(audit[k]??0)+1;};
  for(const p of dead.filter(p=>!freewayReturn(net,p))){
    if(p.main){record('freeway terminal');continue;}
    const parent=p.inc.find(j=>j.to.main);
    if(!parent){record('ramp to ramp');continue;}
    const q=net.mains.find(o=>o.route===parent.to.route && o!==parent.to),a=p.at(0,0);
    const near=net.near(a.x,a.z,100).find(h=>h.path===q && h.s>60 && h.s<q.end-150);
    if(!near){record('no opposing lanes');continue;}
    const o=q.at(near.s,q.edgeR);
    if(Math.abs(o.y-a.y)>4){record('grade separation');continue;}
    const side=(o.z-a.z)*Math.sin(a.h)-(o.x-a.x)*Math.cos(a.h);
    const offset=(side<0?-1:1)*(p.edgeR+6);
    let collision=false;
    for(let s=6;s<p.end;s+=3) {
      const pt=p.at(s,offset);
      if(net.near(pt.x,pt.z,4).some(h=>h.path!==p && h.s>=0 && h.s<=h.path.end &&
        Math.abs(h.d)<h.path.wallR+3 && Math.abs(h.path.height(h.s)-pt.y)<4.5)){
        collision=true;
        break;
      }
    }
    record(collision?'road conflict':'clear shoulder to investigate');
  }
  console.log('Parallel return feasibility',audit);
}
