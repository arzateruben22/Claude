// Offline geometry only. No place or business names. Metres in calculations,
// decimetres at the data boundary. See docs/city-v2/SOURCES.md for attribution.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';

export const data = file => JSON.parse(readFileSync(new URL('../../src/data/'+file+'.json',import.meta.url),'utf8'));
export const drive=data('anaheim/drive'), city=data('anaheim/streets-city'), resort=data('anaheim/resort-slice');
export const hero={x:-7879.2,z:-8413.75,reach:150,depth:160};
export const round = (n,precision=2)=>+n.toFixed(precision);
export const dm = n=>Math.round(n*10);
export const xy = flat => Array.from({length:flat.length/2},(_,i)=>[flat[i*2]/10,flat[i*2+1]/10]);
export function unpack(flat) {
  const p=[];
  for(let i=0,x=0,z=0;i<flat.length;i+=2) p.push([(x+=flat[i])/10,(z+=flat[i+1])/10]);
  return p;
}
export const dist=([x,z],[u,v])=>Math.hypot(x-u,z-v);
export const mid=([x,z],[u,v])=>[(x+u)/2,(z+v)/2];
export const cross=([x,z],[a,b],[c,d])=>(a-x)*(d-z)-(b-z)*(c-x);
export const lines=p=>p.slice(1).map((q,i)=>[p[i],q]);
export const edges=p=>p.map((q,i)=>[q,p[(i+1)%p.length]]);
export const area=p=>edges(p).reduce((s,[[x,z],[a,b]])=>s+x*b-z*a,0)/2;
export const length=p=>lines(p).reduce((sum,e)=>sum+dist(...e),0);
export function nearest(p, [a,b]) {
  const dx=b[0]-a[0], dz=b[1]-a[1];
  const t=Math.min(1,Math.max(0,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));
  return [a[0]+t*dx,a[1]+t*dz];
}
export const gap=(p,line)=>dist(p,nearest(p,line));
export const separation=([a,b],[c,d])=>
  cross(a,b,c)*cross(a,b,d)<0 && cross(c,d,a)*cross(c,d,b)<0 ? 0 :
  Math.min(gap(a,[c,d]),gap(b,[c,d]),gap(c,[a,b]),gap(d,[a,b]));
export const clip=([x,z],pad=0)=>Math.abs(x-hero.x)<=hero.depth+pad && Math.abs(z-hero.z)<=hero.reach+pad;
export const bearing=([x,z],[u,v])=>(Math.atan2(u-x,z-v)*180/Math.PI+360)%360;
export const diff=(a,b)=>Math.abs((a-b+540)%360-180);

// Use the same rotation as drive.mjs to recover the key of an existing lot.
// Conversion to metres before selecting between equally long edges can change
// the tie-break. Compute this key in integer dm, as in the original importer.
export function lotKey(b) {
  const p=unpack(b.p).map(q=>q.map(dm));
  const [a,b1]=edges(p).reduce((prev,next)=>dist(...next)>dist(...prev)?next:prev);
  const h=Math.atan2(a[1]-b1[1],a[0]-b1[0]),c=Math.cos(h),s=Math.sin(h);
  const center=q=>(Math.min(...q)+Math.max(...q))/2;
  const u=center(p.map(([x,z])=>x*c+z*s)), v=center(p.map(([x,z])=>z*c-x*s));
  return [Math.round(u*c-v*s),Math.round(u*s+v*c)];
}

const t=data('oc-network').terrain, buf=gunzipSync(Buffer.from(t.data,'base64'));
const grid=new Float32Array(t.nx*t.nz);
for(let i=0;i<grid.length;i++) grid[i]=(i%t.nx ? grid[i-1] : 0)+buf.readInt16LE(i*2)*t.q;
export function ground([x,z]) {
  const u=(x-t.x0)/t.dx,v=(z-t.z0)/t.dx,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
  assert(i>=0 && j>=0 && i<t.nx-1 && j<t.nz-1);
  const at=y=>(1-a)*grid[y*t.nx+i]+a*grid[y*t.nx+i+1];
  return at(j)*(1-b)+at(j+1)*b;
}

const nearRoad=([a,b])=>Math.min(a[0],b[0])<hero.x+hero.depth+50 && Math.max(a[0],b[0])>hero.x-hero.depth-50 &&
  Math.min(a[1],b[1])<hero.z+hero.reach+50 && Math.max(a[1],b[1])>hero.z-hero.reach-50;
export function roadRows() {
  return drive.roads.flatMap(([name,lanes,...flat],id)=>{
    const p=xy(flat);
    if(!lines(p).some(nearRoad)) return [];
    const count=lanes<0 ? -2*lanes : lanes;
    return [{id,name:drive.names[name],p,lanes,half:count*1.8+.6}];
  });
}
export function district(){
  const seg=resort.seg.flatMap((s,id)=>{
    const p=unpack(s.p);
    return lines(p).some(nearRoad) ? [{id,p,cls:resort.dict.seg[s.c],sub:resort.dict.sub[s.s],s}] : [];
  });
  const infra=[];
  for(let i=0,raw=resort.infra_pts;i<raw.length;i+=3) {
    const p=[raw[i+1]/10,raw[i+2]/10];
    if(clip(p)) infra.push({kind:resort.dict.infra[raw[i]],p});
  }
  const filter=kind=>infra.filter(s=>s.kind===kind).map(s=>s.p);
  const ways=seg.filter(r=>r.cls==='service' && r.sub!=='parking_aisle' && r.p.some(q=>clip(q)));
  const walk=seg.filter(r=>r.sub==='sidewalk');
  const parking=resort.infra.flatMap((s,id)=>s.p && resort.dict.infra[s.c]==='transit:parking' &&
    unpack(s.p).some(p=>clip(p)) ? [{id,p:unpack(s.p)}] : []);
  return {seg,ways,walk,parking,kerb:filter('barrier:kerb'),bus:filter('transit:bus_stop'),
    signals:filter('transportation:traffic_signals'),crossings:filter('transportation:crossing')};
}

// Visible through the first block of either approach. Include footprints cut
// by the ends of the survey band in full, without truncating walls at 150 m.
const streetLots=new Set([
  3869,3868,3867,3842,3883,2541,2542,2543,2544,2545,2546,
  5636,5637,5638,5639,5640,5641,5642,5634,5635,3870,3871,3872,3873,
]);
const design=new Map([
  [3869,{h:61,n:1,roof:'folded',front:6}],
  [3868,{h:78,n:2,roof:'hipped',front:25}],
]);
export function buildings(roads,detail) {
  const lots=[], inventory=[];
  const ids=new Map(drive.buildings.map((q,i)=>[q.slice(0,2).join(),i]));
  const pieces=roads.flatMap(r=>lines(r.p).map(pair=>({r,pair})));
  const walks=detail.walk.flatMap(w=>lines(w.p));
  const parking=detail.parking.flatMap(w=>edges(w.p));
  for(const [src,b] of resort.bld.entries()) {
    const p=unpack(b.p);
    if(!p.some(q=>clip(q))) continue;
    if(area(p)<0) p.reverse();
    const [x,z]=lotKey(b),id=ids.get(x+','+z),info=design.get(id);
    const offset=pts=>pts.flatMap(([u,v])=>[dm(u)-x,dm(v)-z]);
    let margin=Infinity, score=Infinity, front=-1, sidewalk=Infinity,carpark=Infinity;
    for(const [k,e] of edges(p).entries()) {
      const m=mid(...e),len=dist(...e);
      for(const {r,pair} of pieces) {
        const space=separation(e,pair)-r.half;
        margin=Math.min(margin,space);
        if(len<2.1 || cross(...e,nearest(m,pair))>=0) continue;
        const cost=gap(m,pair)-r.half-.18*Math.min(23,len);
        if(cost<score) { score=cost; front=k; }
      }
      for(const w of walks) sidewalk=Math.min(sidewalk,separation(e,w));
      for(const park of parking) carpark=Math.min(carpark,separation(e,park));
    }
    const h=info?.h??dm(b.h??(b.f?b.f*3.2:6));
    const n=info?.n??b.f??Math.max(1,1+Math.round((h/10-4.8)/3.2));
    const roof=info?.roof??resort.dict.roof[b.r]??'flat';
    const row={id,src,x,z,h,n,roof,heightSource:b.lid?'lidar':b.h?'mapped':'estimated',front:info?.front??front,p:offset(p),
      clear:margin>=3.6 && !b.ug && !b.mh && front>=0};
    // Two measured contours intersect the required 3.6 m service envelope.
    // Move the affected returns only. Keep p intact for the error calculation.
    if(id===5637) row.p[1]+=10; // 3777, canopy corner set back 1 m
    if(id===2541) {row.p[4]-=9;row.p[6]-=9;} // 3803, return set back 90 cm
    if (b.hl?.length) row.holes=b.hl.map(g=>offset(unpack(g)));
    // Motel's main west edge contains the covered driveway. Put the
    // estimated office entry on the separate end bay facing the diner.
    const door=row.front<0 ? null : mid(...edges(p)[id===3868 ? 22 : id===3869 ? 4 : row.front]);
    inventory.push({src,b,row,p,margin,sidewalk,carpark,door});
    if (streetLots.has(id)) {
      assert(row.clear,'Unsafe hero footprint '+id);
      lots.push(row);
    }
  }
  assert.equal(lots.length,streetLots.size,'Lost a hero lot. Inspect updated map before rebuilding.');
  return {lots:lots.sort((a,b)=>+design.has(b.id)-+design.has(a.id) || b.id-a.id),inventory};
}
