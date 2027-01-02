// node tests/city-v2-apron.mjs [--src=.] [--break-grade] [--break-post] [--break-light]
// Both Harbor entrances must sit on the concrete, outside the drivable edge,
// and clear the low court surfaces. Compare the same mouth on the closed map.
import {build} from 'esbuild';
import {resolve} from 'node:path';
import {readFileSync} from 'node:fs';
import {parseArgs} from 'node:util';
import assert from 'node:assert/strict';
const {values:v}=parseArgs({options:{src:{type:'string',default:'.'},'break-grade':{type:'boolean'},'break-post':{type:'boolean'},'break-light':{type:'boolean'}}});
const root=resolve(v.src);
const source=JSON.parse(readFileSync(resolve(root,'src/data/anaheim/harbor-v2.json'),'utf8'));
const {outputFiles}=await build({stdin:{resolveDir:root,contents:`
 export {StreetGraph,key} from './src/game/anaheim/StreetGraph';
 export {Batch} from './src/game/anaheim/StreetMesh';
 export {atPanel,gridPanels,gridPanelMesh} from './src/game/anaheim/GridSigns';
 export {forecourts} from './src/game/anaheim/Forecourts';
 export {approachHarbor,harborBuilding} from './src/game/anaheim/city-v2/HarborLoader';
`},platform:'node',bundle:true,format:'cjs',write:false,define:{'import.meta.env':'{}'},
  plugins:[{name:'raw',setup(b){
    b.onLoad({filter:/\.json$/},({path,suffix})=>suffix==='?raw'?{contents:readFileSync(path,'utf8'),loader:'text'}:undefined);
  }}]});
const mid=(p,q)=>p.map((s,i)=>(s+q[i])/2);
const xz=([x,,z])=>[x,z];
const distance=(p,q)=>Math.hypot(p[0]-q[0],p[2]-q[2]);
for(const open of [false,true]){
  globalThis.__allStreets=open;
  const mod={};new Function('module',outputFiles[0].text)(mod);
  const {StreetGraph,key,Batch,forecourts,approachHarbor,gridPanels,atPanel,gridPanelMesh}=mod.exports;
  const graph=new StreetGraph();
  await approachHarbor(-7864,-8468);
  // Independently check each physical mounting point. Keep the regular
  // route stations and the signposts on the same side and in the same cell.
  let moved=0,posts=0;
  for(const owner of graph.cells.keys())for(const row of gridPanels(graph,owner)){
    const {path,s,label,offset,mph}=row;
    const road=graph.links[Math.floor((-path.id-1)/2)];
    const mount=v['break-post']?s:row.mount;
    const placed=path.at(mount,offset);
    const back=path!==road.path();
    posts++;
    assert.equal(key(placed.x,placed.z),owner);
    assert(!graph.near(placed.x,placed.z).some(r=>r!==road && r.gap(placed.x,placed.z,true)<1.45));
    assert(offset>=path.edgeR+1.52-1e-6);
    if(open && road.id===13 && !back){
      assert.equal(mph,35);
      assert.equal(s,38);
      const post=road.nearest(placed.x,placed.z);
      for(const id of [3780,1457]){
        const p=source.driveways.find(d=>d.id===id).p;
        const gap=Math.abs(post.s-road.nearest(p[2]/10,p[3]/10).s)-4.1-.055;
        assert(gap>5,'post blocks driveway '+id+' clearance '+gap);
      }
      assert(!atPanel(road,s) && atPanel(road,mount));
      const pos=[],uv=[];
      gridPanelMesh([row],new Map([[label,{u:0,v:1,width:.25}]]),new Map([[35,0]]),pos,uv);
      assert.equal(pos.length,108);
      assert(Math.hypot((pos[0]+pos[3])/2-placed.x,(pos[2]+pos[5])/2-placed.z)<1e-4);
      moved++;
    }else assert.equal(s,mount);
  }
  assert.equal(posts,829);
  assert.equal(moved,open?1:0);
  console.log(open?'Open':'Closed',posts,'sign posts and',moved,'relocated');
  for(const id of [3780,1457]){
    const drive=source.driveways.find(s=>s.id===id),x=drive.p[2]/10,z=drive.p[3]/10;
    for(const ultra of [false,true]){
      const b=new Batch(),rows=[];
      b.harborDetail=ultra;
      const emit=b.quad;
      b.quad=function(color,...points){
        const corners=Array.from({length:4},(_,i)=>points.slice(i*3,i*3+3));
        if(Math.abs(mid(corners[0],corners[3])[2]-z)<5 && Math.abs(mid(corners[0],corners[3])[0]-x)<15)rows.push({color,corners});
        emit.call(this,color,...points);
      };
      forecourts(b,graph,key(x,z));
      const lips=rows.filter(r=>r.color===0xd1bda0);
      assert.equal(lips.length,open?1:0,'Visible front ramps at '+id);
      if(!open)continue;
      // Every light crossing the tile seam must come from a real fitting.
      // Only that fitting may contribute glints and reflection records.
      const buildings=new Batch();
      buildings.harborDetail=ultra;
      for(const lot of source.lots.filter(q=>q.id===3868||q.id===3869))
        assert(mod.exports.harborBuilding(buildings,[lot.x,lot.z],ultra,graph));
      assert.equal(b.lamps.length,id===3780?3:ultra?4:0);
      if(b.lamps.length && v['break-light'])b.lamps[0].z+=.4;
      for(const lamp of b.lamps){
        assert(b.dryLamps.has(lamp),'extra glint on apron');
        assert(buildings.lamps.some(real=>Math.hypot(real.x-lamp.x,real.z-lamp.z)<.002),
          'no matching lamp '+JSON.stringify(lamp));
      }
      const [a,c,d,f]=lips[0].corners;
      if(v['break-grade'])a[1]=-.09;
      const road=graph.links[13];
      const gaps=[a,f].map(q=>road.gap(...xz(q),true));
      assert(gaps.every(g=>g>.02&&g<.21),id+' apron misses the road '+gaps);
      assert([a,f,c,d].every(p=>p[1]>-.05 && p[1]<=0),id+' lip below walk or above road');
      assert(distance(a,f)>8 && distance(a,f)<8.5 && Math.abs(distance(c,d)-5.7)<.001);
      const threshold=rows.find(r=>r.color===0x746757).corners;
      const exit=rows.find(r=>r.color===0x938472).corners;
      assert.deepEqual([c,d], [threshold[0],threshold[3]]);
      assert.deepEqual([threshold[1],threshold[2]], [exit[0],exit[3]]);
      const start=mid(a,f),end=mid(exit[1],exit[2]);
      const run=distance(start,end);
      assert(run>9 && run<16 && (end[1]-start[1])/run<.02);
      const x1=drive.p[4]/10,z1=drive.p[5]/10;
      const err=Math.abs((end[2]-z)*(x1-x)-(end[0]-x)*(z1-z))/Math.hypot(x1-x,z1-z);
      assert(err<.12 && Math.abs(start[2]-z)<.5,id+' axis error '+err);
      const joints=rows.filter(r=>r.color===0x9e8b75 || r.color===0xbca789);
      assert.equal(joints.length,ultra?4:0);
      const seams=joints.filter(r=>r.color===0x9e8b75);
      if(ultra)for(const [i,seam] of seams.entries()){
        const t=(i+1)/3;
        const centre=mid(seam.corners[0],seam.corners[3]);
        const expected=start.map((v,j)=>v+(mid(c,d)[j]-v)*t);
        assert(distance(centre,expected)<.002 && Math.abs(centre[1]-expected[1]-.004)<.001,
          id+' crossing line detached from apron');
      }
      console.log(id,ultra?'Ultra':'Retro','road gap',gaps.map(g=>g.toFixed(3)),'m, run',run.toFixed(2),'m, exit-axis delta',err.toFixed(3),'m');
    }
  }
}
