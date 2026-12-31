// node tests/city-v2-guests.mjs [--break-day]
// Inspect the real animation records and sweep each route past the building,
// its fixed fittings, mapped driveways and existing street pedestrians.
import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {separation,lines,xy,round} from '../tools/city-v2/survey-source.mjs';
const data=n=>JSON.parse(readFileSync('src/data/anaheim/'+n+'.json','utf8'));
const map=data('harbor-v2');
const code=await build({stdin:{resolveDir:resolve('src/game/anaheim'),contents:`
  export {Batch} from './StreetMesh';
  export {StreetGraph} from './StreetGraph';
  export {pavedGap,standable,streetLife} from './KitRules';
  export {crowdGeometry} from './Crowd';
  export {harborBuilding,prepareHotel} from './city-v2/Harbor';
`},platform:'node',format:'cjs',bundle:true,write:false,define:{'import.meta.env':'{}'},
plugins:[{name:'data',setup(b){b.onLoad({filter:/\.json$/},({path,suffix})=>suffix==='?raw'?{contents:readFileSync(path,'utf8'),loader:'text'}:undefined)}}]});
globalThis.__allStreets=true;
const m={};
new Function('module',code.outputFiles[0].text)(m);
const {Batch,StreetGraph,pavedGap,standable,streetLife,crowdGeometry,prepareHotel,harborBuilding}=m.exports;
const graph=new StreetGraph();
const street=[];
for(const id of [-53050,-54050,-53049,-54049]) {
  const b=new Batch(); streetLife(b,graph,id);
  for(const a of b.kit.rec[2]) for(let i=0;i<a.length;i+=23) {
    const x=a[i+12],z=a[i+14],f=a[i+20]/a[i+5];
    street.push([[x,z],[x+a[i+8]*f,z+a[i+10]*f]]);
  }
}
const drives=map.driveways.flatMap(({p})=>lines(xy(p)));
const mouths=Object.values(data('forecourts')).flat().filter(r=>r[0]===3).map(r=>xy(r.slice(1))[0]);
let total=0,day=0,wet=0,wetDay=0;const results=[];
function clipped(a,y,up){
  const out=[];
  for(let i=0;i<a.length;i++){
    const p=a[i],q=a[(i+1)%a.length],s=up?p[1]>=y:p[1]<=y,t=up?q[1]>=y:q[1]<=y;
    if(s)out.push(p);
    if(s!==t)out.push(p.map((c,k)=>c+(q[k]-c)*(y-p[1])/(q[1]-p[1])));
  }
  return out;

}
for(const id of [3869,3868,5639,3867]){
  const lot=map.lots.find(l=>l.id===id);
  const draw=(ultra,fn=harborBuilding)=>{
    const b=new Batch();b.harborDetail=ultra;
    assert(fn(b,[lot.x,lot.z],ultra,graph));return b;
  }
  const retro=draw(false);
  assert.equal(retro.kit.rec[2][1].length,(id===3868||id===3869)?2*23:0,'Retro guest count');
  const b=draw(true);
  if(id===3867)for(const n of [1,34]){for(let j=0;j<n;j++)prepareHotel(graph,Batch,true);assert.deepEqual(draw(true).kit.rec,b.kit.rec)}
  const people=b.kit.rec[2][1],n=people.length/23;total+=n;
  if(process.argv.includes('--break-day'))for(let j=19;j<people.length;j+=23)people[j]&=~16;
  const idx=b.indices.concat(b.trim);
  let paths=[];
  for(let j=0;j<n;j++){
    const r=people.slice(j*23,(j+1)*23);assert(r.every(Number.isFinite));const x=r[12],z=r[14],y=r[13],bits=r[19],len=r[20],size=r[5];
    if(bits&16)day++;if(bits&32)wet++;if((bits&48)===48)wetDay++;
    const path=[[x,z],[x+len*r[8]/size,z+len*r[10]/size]];
    let road=Infinity,fixture=Infinity,closest;
    for(let k=0;k<=50;k++)road=Math.min(road,pavedGap(graph,x+(path[1][0]-x)*k/50,z+(path[1][1]-z)*k/50));
    const ambient=Math.min(...street.map(l=>separation(path,l)));
    let allowed=true;
    for(let k=0;k<=(len?16:0);k++)allowed &&= standable(graph,x+(path[1][0]-x)*k/16,z+(path[1][1]-z)*k/16);
    const drive=Math.min(...drives.map(l=>separation(l,path))),mouth=Math.min(...mouths.map(p=>separation([p,p],path)));
    for(let k=0;k<idx.length;k+=3){
      const u=b.pos[idx[k]*3],v=b.pos[idx[k]*3+2];
      if(Math.abs(u-x)>38||Math.abs(v-z)>38)continue;
      const tri=idx.slice(k,k+3).map(i=>b.pos.slice(3*i,3*i+3));
      let a=clipped(clipped(tri,y+.06,true),y+size*1.94,false).map(([x,,z])=>[x,z]);
      if(!a.length)continue;
      for(let i=0;i<a.length;i++){
        const gap=separation(path,[a[i],a[(i+1)%a.length]]);
        if(gap<fixture){fixture=gap;closest=a[i]}
      }
    }
    const other=Math.min(...paths.map(l=>separation(path,l)));
    paths.push(path);
    results.push({lot:id,j,x:round(x),z:round(z),mode:bits&7,day:!!(bits&16),rain:!!(bits&32),fixture:round(fixture,3),allowed,ambient:round(ambient),other:round(other),road:round(road),drive:round(drive),mouth:round(mouth)});
  }
}
console.log({total,day,wet,wetDay,bytes:23*4*total,triangles:crowdGeometry().index.count/3*total});
for(const r of results){
  assert(r.allowed,r.lot+' walkable');
  assert(r.ambient>1&&r.other>=1.2,r.lot+' people');
  assert(r.fixture>.42&&r.road>=1.5&&r.drive>=2.3&&r.mouth>=4.5,r.lot+' clearance');
}
assert.deepEqual([total,day,wetDay,wet],[18,17,10,11],'day and rain coverage');
console.log('PASS');
