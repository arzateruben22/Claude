// node tools/anaheim/forecourts.mjs. Offline Overture 2026-09-23.1 and
// 2026-11-18.0 / OpenStreetMap contributors (ODbL 1.0). As in drive.mjs,
// x east, z south, decimetres. Never transfer names or park interiors.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {ShapeUtils,Vector2} from 'three';
import {build} from 'esbuild';

const file=name=>new URL('../../src/data/anaheim/'+name+'.json',import.meta.url);
const read=name=>JSON.parse(readFileSync(file(name)));
const city=read('drive');
// The map chords are adequate for ranking sites, but a curb on a split can
// be metres farther out. Use the same curved, tapered edge as the car.
const bundle=await build({
  stdin:{resolveDir:process.cwd(),contents:`export {StreetGraph} from './src/game/anaheim/StreetGraph';`},
  format:'esm',platform:'node',bundle:true,write:false,define:{'import.meta.env':'{}'},
  plugins:[{name:'raw',setup(b) {
    b.onLoad({filter:/drive\.json$/},({path})=>({contents:readFileSync(path,'utf8'),loader:'text'}));
  }}],
});
const {StreetGraph}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const graph=new StreetGraph();
function points(p,delta=true) {
  const out=[];
  for(let i=0,x=0,z=0;i<p.length;i+=2) out.push(delta ? [x+=p[i],z+=p[i+1]] : [p[i],p[i+1]]);
  return out;
}
const parks=city.walls.map(p=>points(p,false));
const limits=[0,1].map(i=>{
  const coords=parks.flat().map(p=>p[i]);
  return [Math.min(...coords),Math.max(...coords)];
});
const key=([x,z])=>Math.floor(x/1600)+1000*Math.floor(z/1600);
const dist=([x,z],[u,v])=>Math.hypot(x-u,z-v);
const along=([x,z],[u,v],t)=>[x+(u-x)*t,z+(v-z)*t];
function gap([x,z],[a,b],[u,v]) {
  const dx=u-a, dz=v-b;
  const t=Math.min(1,Math.max(0,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz || 1)));
  return Math.hypot(x-a-t*dx,z-b-t*dz);
}
function inside([x,z],ring) {
  let hits=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++) {
    const [u,v]=ring[i], [a,b]=ring[j];
    if((v>z)!==(b>z) && x<u+(z-v)*(a-u)/(b-v)) hits=!hits;
  }
  return hits;
}
function protectedGround(p,pad) {
  if(limits.some(([a,b],i)=>p[i]<a-pad || p[i]>b+pad)) return false;
  return parks.some(w=>inside(p,w) || w.some((q,i)=>gap(p,q,w[(i+1)%w.length])<pad));
}
// A chord can cut back through a concave boundary even with both ends
// outside. Sample the entire edge with half a step of extra clearance.
function crosses(a,b,pad=0) {
  const steps=Math.ceil(dist(a,b)/15);
  for(let i=0;i<=steps;i++) if(protectedGround(along(a,b,i/(steps||1)),pad+8)) return true;
  return false;
}
const reserved=([x,z])=>
  (x>-66900 && x<-65975 && z>-94230 && z<-93140) || // Claudina.ts
  (x>-54800 && x<-44500 && z>-93000 && z<-82300);   // ballpark and Lot 57

// Small spatial index of the drivable roads. Prefer the areas facing
// Harbor, Claudina, downtown and the resort's two main approach roads.
const streets=new Map();
for(const [name,lanes,...flat] of city.roads) {
  const p=points(flat,false), width=18*(lanes<0 ? -2*lanes : lanes)+6;
  const label=city.names[name];
  const priority=/Harbor|Claudina/.test(label) ? 0 : /Clementine|Anaheim Boulevard|Katella/.test(label) ? 125 : 360;
  for(let i=1;i<p.length;i++) {
    const a=p[i-1], b=p[i];
    for(let u=Math.floor(Math.min(a[0],b[0])/1600)-1;u<=Math.floor(Math.max(a[0],b[0])/1600)+1;u++)
      for(let v=Math.floor(Math.min(a[1],b[1])/1600)-1;v<=Math.floor(Math.max(a[1],b[1])/1600)+1;v++) {
        const id=u+1000*v;
        if(!streets.has(id)) streets.set(id,[]);
        streets.get(id).push({a,b,width,priority});
      }
  }
}
function road(p) {
  let distance=Infinity, priority=0;
  for(const link of streets.get(key(p))??[]) {
    const d=gap(p,link.a,link.b)-link.width;
    if(d<distance) { distance=d; priority=link.priority; }
  }
  return {distance,score:distance+priority};
}
// Keep corners of the mapped sites. Simplify only short deviations along
// the edges. The final triangles and all apron dimensions are baked once.
function simplify(ring) {
  const p=ring.slice();
  while(p.length>4) {
    const error=p.map((q,i)=>gap(q,p[(i+p.length-1)%p.length],p[(i+1)%p.length]));
    const best=Math.min(...error);
    if(best>18) break;
    p.splice(error.indexOf(best),1);
  }
  return p;
}
// Keep the surveyed endpoint. Move only the 8.2 m flared mouth along
// its own service way, sampling both corners and the whole front edge.
function mouth(start,end) {
  const len=dist(start,end);
  for(let step=0;step<=len-88;step++) {
    const a=along(start,end,step/len).map(Math.round);
    const u=(end[1]-a[1])/dist(a,end), v=(a[0]-end[0])/dist(a,end);
    let clear=true;
    for(let i=-5;i<=5;i++) {
      const x=(a[0]+8.2*i*u)/10, z=(a[1]+8.2*i*v)/10;
      if(graph.near(x,z).some(r=>r.gap(x,z,true)<0.7)) { clear=false; break; }
    }
    if(clear) return a;
  }
}
const sites=[],drives=[],aisles=[],seen=new Set();
for(const source of ['resort-slice','downtown-slice','sportsbar-slice','slice']) {
  const data=read(source);
  for(const section of ['infra','landuse','seg']) for(const r of data[section]) {
    if(!r.p) continue;
    const type=section==='infra' ? data.dict.infra[r.c] : section==='landuse' ? data.dict.lu[r.c] :
      data.dict.sub[r.s] ?? data.dict.seg[r.c];
    if(!['transit:parking','grass','garden','park','driveway','parking_aisle','service'].includes(type)) continue;
    const tag=type+':'+r.p.join(',');
    if(seen.has(tag)) continue;
    seen.add(tag);
    const p=points(r.p);
    if(section==='seg') {
      if(type==='parking_aisle') { aisles.push(p); continue; }
      // From each street-facing endpoint, follow the actual service way
      // out to the first bend or the edge of a short forecourt.
      for(const row of [p,p.slice().reverse()]) {
        if(road(row[0]).distance>36) continue;
        for(let i=1;i<row.length;i++) {
          const len=dist(row[0],row[i]);
          if(len<185 && i<row.length-1) continue;
          if(len<110) break;
          const end=along(row[0],row[i],Math.min(1,410/len)).map(Math.round);
          if(road(end).distance<102 || reserved(end)) break;
          let lo=0, hi=1;
          for(let j=0;j<12;j++) {
            const t=(lo+hi)/2;
            if(road(along(row[0],end,t)).distance<21) lo=t;
            else hi=t;
          }
          const start=along(row[0],end,hi).map(Math.round);
          if(dist(start,end)<88 || reserved(start) || crosses(start,end,41)) break;
          const mid=along(start,end,0.5);
          if(road(mid).distance<52 || reserved(mid)) break;
          const u=41*(end[1]-start[1])/dist(start,end), v=41*(start[0]-end[0])/dist(start,end);
          if([-1,1].some(k=>road([start[0]+k*u,start[1]+k*v]).distance<7)) break;
          const apron=mouth(start,end);
          if(apron) drives.push({start:apron,score:road(start).score,row:[3,...apron,...end]});
          break;
        }
      }
      continue;
    }
    const kind=type==='transit:parking' ? 0 : type==='garden' ? 2 : 1;
    const outline=simplify(p);
    if(outline.length>24 || r.hl?.length>2 || outline.some(reserved)) continue;
    if(outline.some((q,i)=>crosses(q,outline[(i+1)%outline.length]))) continue;
    const roads=outline.map(road);
    if(roads.some(r=>r.distance<14)) continue;
    const score=Math.min(...roads.map(r=>r.score));
    if(score>920) continue;
    const holes=(r.hl??[]).map(flat=>simplify(points(flat)));
    const all=outline.concat(...holes);
    if(all.length>36 || all.some(q=>dist(q,outline[0])>1700)) continue;
    const v=ps=>ps.map(([x,z])=>new Vector2(x,z));
    const area=poly=>Math.abs(ShapeUtils.area(v(poly)));
    const footprint=area(outline)-holes.reduce((n,h)=>n+area(h),0);
    if(footprint<(kind?3000:30000)) continue;
    const faces=ShapeUtils.triangulateShape(v(outline),holes.map(v));
    const total=faces.reduce((n,f)=>n+area(f.map(i=>all[i])),0);
    if(Math.abs(total-footprint)>0.1) continue;
    const center=[0,1].map(i=>Math.round(outline.reduce((n,q)=>n+q[i],0)/outline.length));
    const row=[kind,all.length,...all.flat(),...faces.flatMap(face=>face.reverse())];
    sites.push({score:score-Math.min(130,Math.sqrt(footprint)/4),center,row,outline,holes});
  }
}
const tiles={},lots=[],aprons=[];
const put=(p,row)=>{ (tiles[key(p)]??=[]).push(row); };
// Cumulative byte budgets leave room for the stripes in the 30 KB file.
// Driveways lead each tile so drivewayAt can stop at its first polygon.
const size=()=>JSON.stringify(tiles).length;
const nearest=(a,b)=>a.score-b.score;
for(const d of drives.sort(nearest)) {
  if(aprons.some(p=>dist(p,d.start)<95)) continue;
  put(d.start,d.row); aprons.push(d.start);
  if(size()>=6750) break;
}
for(const [parking,budget] of [[true,16800],[false,25300]]) {
  for(const s of sites.sort(nearest)) {
    if((s.row[0]===0)!==parking) continue;
    put(s.center,s.row);
    if(parking) lots.push(s);
    if(size()>=budget) break;
  }
}
// The aisle itself is mapped, the faded bay divisions are scenery. Keep
// every dash inside the same parking outline and outside any inner courts.
const rows=[];
for(const lot of lots) {
  const contains=p=>inside(p,lot.outline) && !lot.holes.some(h=>inside(p,h));
  const options=[];
  function propose(x,z,h) {
    const u=Math.cos(h/1000),v=Math.sin(h/1000);
    const clear=[-62,-30,0,30,62].every(s=>[-26,0,26].every(d=>contains([x+u*d+v*s,z-v*d+u*s])));
    if(!clear || aprons.some(q=>dist(q,[x,z])<120)) return;
    options.push({p:[x,z],h,score:road([x,z]).distance});
  }
  for(const p of aisles) for(let i=1;i<p.length;i++) {
    const [a,b]=[p[i-1],p[i]], len=dist(a,b);
    if(len<145 || dist(a,lot.center)>2100) continue;
    const mid=along(a,b,0.5);
    if(!contains(mid)) continue;
    for(const side of [-1,1]) {
      const h=Math.round(1000*Math.atan2((b[0]-a[0])*side,(b[1]-a[1])*side));
      const u=Math.cos(h/1000),v=Math.sin(h/1000);
      const x=Math.round(mid[0]+u*56),z=Math.round(mid[1]-v*56);
      propose(x,z,h);
    }
  }
  // Smaller lots often have no surveyed aisle. Inset a single painted
  // row from a clear mapped edge without adding an access road.
  const limit=options.length ? 3 : 1;
  if(!options.length) lot.outline.forEach((a,i)=>{
    const b=lot.outline[(i+1)%lot.outline.length];
    if(dist(a,b)<155) return;
    const mid=along(a,b,0.5);
    for(const side of [-1,1]) {
      const angle=Math.atan2((b[0]-a[0])*side,(b[1]-a[1])*side);
      propose(Math.round(mid[0]-32*Math.cos(angle)),Math.round(mid[1]+32*Math.sin(angle)),Math.round(1000*angle));
    }
  });
  let count=0;
  for(const {p,h} of options.sort(nearest)) {
    if(rows.some(q=>dist(p,q)<105)) continue;
    rows.push(p);
    put(lot.center,[4,...p,h]);
    if(++count===limit) break;
  }
}
const output=JSON.stringify(tiles)+'\n';
assert(output.length<30000);
if(process.argv.includes('--check')) {
  assert(output===readFileSync(file('forecourts'),'utf8'),'Run node tools/anaheim/forecourts.mjs to refresh the baked map');
} else writeFileSync(file('forecourts'),output);
console.log(aprons.length,'aprons',lots.length,'lots',rows.length,'striped rows',Object.keys(tiles).length,'tiles',output.length,'bytes');
