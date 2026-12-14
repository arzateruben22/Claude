// node tools/anaheim/footprints.mjs after drive.mjs. Overture / OpenStreetMap
// (ODbL), Microsoft ML Buildings and USGS 3DEP, as credited in drive.json.
// Keep only geometry and codes. Never copy names or place records.
import {readFileSync, writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {ShapeUtils,Vector2} from 'three';

const file=name=>new URL('../../src/data/anaheim/'+name+'.json',import.meta.url);
const read=name=>JSON.parse(readFileSync(file(name)));
const distance=([x,z],[u,v])=>Math.hypot(x-u,z-v);
function project([x,z],[a,b],[c,d]) {
  const dx=c-a, dz=d-b;
  const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)));
  return [a+t*dx,b+t*dz];
}
const turn=([x,z],[a,b],[c,d])=>(a-x)*(d-z)-(b-z)*(c-x);
const crosses=(a,b,c,d)=>turn(a,b,c)*turn(a,b,d)<0 && turn(c,d,a)*turn(c,d,b)<0;
const edges=p=>p.map((a,i)=>[a,p[(i+1)%p.length]]);
const area=p=>p.reduce((a,[x,z],i)=>a+x*p[(i+1)%p.length][1]-z*p[(i+1)%p.length][0],0)/2;

// Same longest-edge frame as drive.mjs. Its centre identifies an existing
// streamed lot even where slices overlap or the list of roads changes.
function source(flat) {
  const p=[];
  for (let i=0,x=0,z=0;i<flat.length;i+=2) p.push([x+=flat[i],z+=flat[i+1]]);
  let h=0,max=0;
  for (const [a,b] of edges(p)) if (distance(a,b)>max) {
    max=distance(a,b); h=Math.atan2(a[1]-b[1],a[0]-b[0]);
  }
  const c=Math.cos(h),s=Math.sin(h), mid=v=>(Math.min(...v)+Math.max(...v))/2;
  const u=mid(p.map(([x,z])=>x*c+z*s)), v=mid(p.map(([x,z])=>z*c-x*s));
  return {p,x:Math.round(u*c-v*s),z:Math.round(u*s+v*c)};
}

// Keep the actual corners, deleting shallow offsets in order of error.
// Decline holes, extreme simplifications and ambiguous rings.
function simplify(p) {
  const original=Math.abs(area(p));
  const tolerance=Math.min(40,Math.max(14,Math.sqrt(original)*0.075));
  if (area(p)<0) p.reverse();
  while (p.length>4) {
    const errors=p.map((pt,i)=>distance(pt,project(pt,p[(i+p.length-1)%p.length],p[(i+1)%p.length])));
    const error=Math.min(...errors);
    if (error>tolerance) break;
    p.splice(errors.indexOf(error),1);
  }
  if (p.length<4 || p.length>16 || Math.abs(area(p)-original)>original*0.07) return false;
  const sides=edges(p);
  if (sides.some(([a,b])=>distance(a,b)<12 || sides.some(([c,d])=>crosses(a,b,c,d)))) return false;
  return ShapeUtils.triangulateShape(p.map(([x,z])=>new Vector2(x,z)),[]).length===p.length-2;
}

function frontage(p,roads) {
  let front=-1, best=Infinity, gap=Infinity;
  for (const [i,[a,b]] of edges(p).entries()) {
    const mid=[(a[0]+b[0])/2,(a[1]+b[1])/2], width=distance(a,b);
    for (const {u,v,r} of roads) {
      // Exact separation of the facade segment and the mapped centreline.
      if (crosses(a,b,u,v)) return;
      const clearance=Math.min(distance(u,project(u,a,b)),distance(v,project(v,a,b)),
        distance(a,project(a,u,v)),distance(b,project(b,u,v)))-r;
      if (clearance<36) return;
      gap=Math.min(gap,clearance);
      const road=project(mid,u,v), reach=distance(mid,road);
      if (width<55 || turn(a,b,road)>-0.3*width*reach) continue;
      const score=reach-r-Math.min(width,240)*0.23;
      if (score<best) {best=score;front=i;}
    }
  }
  if (front>=0 && gap<980) return {front,gap};
}
function inside([x,z],wall) {
  let hit=false;
  for(let i=0,j=wall.length-2;i<wall.length;j=i,i+=2) {
    const a=wall[i+1],b=wall[j+1];
    if ((a>z)!==(b>z) && x<wall[i]+(wall[j]-wall[i])*(z-a)/(b-a)) hit=!hit;
  }
  return hit;
}

// These are facade treatments, never claims of actual use. For unclassified
// buildings on the principal corridors choose by massing and district.
function style(kind,subtype,x,z,h,area,floors) {
  if (['hotel','office','retail','parking','apartments','house'].includes(kind)) return kind;
  if (kind==='terrace' || kind==='residential' || subtype==='residential') return area<330 ? 'house' : 'apartments';
  if (kind==='commercial' || subtype==='commercial') return h>=105 ? 'office' : 'retail';
  if (kind || subtype) return;
  if (x<-70900 && z>-109700 && z<-81500) return h>=85 || floors>2 ? 'hotel' : 'retail';
  if (h>=135) return 'office';
  if (z<-118710) return area<270 ? 'house' : 'retail';
}

export function derive() {
  const drive=read('drive'), candidates=[], roads=[];
  const lots=new Map(drive.buildings.map(row=>[row[0]+','+row[1],row]));
  for (const [,lanes,...coords] of drive.roads) {
    const r=18.3*(lanes<0 ? -2*lanes : lanes)+6;
    for(let i=2;i<coords.length;i+=2) {
      const u=coords.slice(i-2,i),v=coords.slice(i,i+2);
      roads.push({u,v,r,left:Math.min(u[0],v[0]),right:Math.max(u[0],v[0]),top:Math.min(u[1],v[1]),bottom:Math.max(u[1],v[1])});
    }
  }
  // The compact venue slice overlaps both adjacent extracts. Prefer its
  // records where they identify the same centre and measured height.
  for(const slice of ['sportsbar-slice','slice','resort-slice','downtown-slice']) {
    const src=read(slice);
    for (const [index,b] of src.bld.entries()) {
      const {p,x,z}=source(b.p), key=x+','+z;
      const lot=lots.get(key);
      if (!lot || lot[4]!==Math.round((b.h||6)*10)) continue;
      lots.delete(key);
      if (key==='-51147,-83511' || key==='-66456,-93770' || b.hl?.length || b.mh || p.length>160) continue;
      const kind=src.dict.bcls[b.c], sub=src.dict.btype[b.t];
      const h=Math.round((b.h || (b.f ? b.f*3.2 : 6))*10);
      const look=style(kind,sub,x,z,h,Math.abs(area(p))/100,b.f);
      if (!look || h<32 || h>900 || !simplify(p)) continue;
      if (drive.walls.some(w=>p.some(pt=>inside(pt,w)))) continue;
      const pad=Math.max(...p.map(pt=>distance(pt,[x,z])))+1120;
      const visible=frontage(p,roads.filter(r=>r.right>x-pad&&r.left<x+pad&&r.bottom>z-pad&&r.top<z+pad));
      if (!visible) continue;
      const roof=['flat','hipped','pyramidal'].indexOf(src.dict.roof[b.r])+1;
      const {front,gap}=visible;
      const role=['retail','hotel','office','parking','apartments','house'].indexOf(look);
      const row=[x,z,h,role,b.f||0,roof,front,...p.flatMap(([a,b])=>[a-x,b-z])];
      // The closest street fronts matter most. Prefer mapped classes and
      // irregular forms over repetitive small lots deep inside a block.
      const rank=gap-(kind && look!=='house' ? 540 : 0)-(roof ? 220 : 0)
        -(x<-75200 && x>-82200 && z>-100000 && z<-88000 ? 500 : 0)
        -(h>=115 ? 220 : 0)-(p.length>4 ? 120 : 0);
      candidates.push({row,rank,slice,index,look,kind});
    }
  }
  const kept=[];
  let bytes=2;
  for (const item of candidates.sort((a,b)=>a.rank-b.rank)) {
    const cost=JSON.stringify(item.row).length+1;
    if (bytes+cost>49000) break;
    kept.push(item); bytes+=cost;
  }
  return kept;
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const kept=derive();
  const text=JSON.stringify(kept.map(item=>item.row))+'\n';
  writeFileSync(file('footprints'),text);
  console.log(kept.length,'footprints,',text.length,'bytes');
}
