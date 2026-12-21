// Offline only. Overture 2026-09-23.1, streets-city.json connector IDs.
// The freeway builder chains a ramp crossing a signalised artery all the
// way back onto the freeway. A shared connector, not a crossing in plan,
// authorises both cuts. The links between cuts stay in the street graph.
import assert from 'node:assert/strict';

// [baked path, ...ordered junctions]. Motorway channels inside intersections
// are one way. The 91's two longer channels also serve the next intersection.
const through = [
  [120,2532], [328,2538], [580,5557,5548,5543],      // I-5 at Euclid and Lincoln
  [732,1854,2150], [330,2195,2196],                    // 91 at Brookhurst and Euclid
  [258,6364,6322,5980,5979], [296,5982,5981,6290,6292], // 91 at Anaheim and Harbor
  [792,8743,8731], [554,8814,8799],                   // 91 at State College
];
const exits = [[67,1983],[393,1983],[234,2010],[1256,5771]];
const entrances = [[279,1868],[338,1983],[288,1996],[1092,2008],[817,5731]];

function points(flat,step=2) {
  const result=[];
  for(let i=0,x=0,z=0;i<flat.length;i+=step) result.push([x+=flat[i],z+=flat[i+1]]);
  return result;
}
const same=(a,b)=>a && a[0]===b[0] && a[1]===b[1];
const dot=(x,z,u,w)=>(x*u+z*w)/(Math.hypot(x,z)*Math.hypot(u,w));

// Work in decimetres up to the final station. Find only points on the
// selected, directed ramp. Reject any stale path ID or unrelated crossing.
function cut(path,point,heading) {
  const pts=points(path.p,3);
  let along=0, gap=Infinity, station;
  for(let i=1;i<pts.length;i++) {
    const [x,z]=pts[i-1],dx=pts[i][0]-x,dz=pts[i][1]-z;
    const d=Math.hypot(dx,dz);
    if(!d) continue;
    const u=point[0]-x, v=point[1]-z;
    const t=Math.min(1,Math.max(0,(u*dx+v*dz)/(d*d)));
    const dist=Math.hypot(u-t*dx,v-t*dz);
    if(dist<gap && dot(dx,dz,...heading)>.95) {gap=dist; station=along+t*d;}
    along+=d;
  }
  assert(gap<14,'unmatched Overture ramp '+point+', gap '+gap+' dm');
  return Math.round(station)/10;
}

function index(city,roads) {
  assert.match(city.attribution,/OpenStreetMap contributors \(ODbL 1.0\)/);
  const coords=points(city.conn), at=new Map();
  for(const [index,seg] of city.seg.entries()) {
    const cls=city.dict.cls[seg.c];
    if(!seg.k || seg.uc || !['motorway','primary','secondary','tertiary'].includes(cls))continue;
    const pts=points(seg.p);
    for(let i=0;i<seg.k.length;i+=2) {
      const v=seg.k[i], id=seg.k[i+1], point=coords[id];
      if(!same(pts[v],point)) continue;
      if(!at.has(id)) at.set(id,{id,point,road:[],in:[],out:[]});
      const node=at.get(id);
      if(cls!=='motorway') {
        for(const step of seg.ow ? [seg.ow] : [1,-1])
          node.road.push({index,prev:pts[v-step],next:pts[v+step]});
      } else if(Math.abs(seg.ow)===1) {
        const k=seg.ow;
        if(!pts[v+k] && pts[v-k]) node.in.push({index,dir:[point[0]-pts[v-k][0],point[1]-pts[v-k][1]]});
        if(!pts[v-k] && pts[v+k]) node.out.push({index,dir:[pts[v+k][0]-point[0],pts[v+k][1]-point[1]],pts:k===1?pts:[...pts].reverse()});
      }
    }
  }
  const spans=new Map();
  for(const [i,r] of roads.entries()) for(let j=2;j<r.length-2;j+=2) {
    const a=r.slice(j,j+2),b=r.slice(j+2,j+4);
    spans.set([a,b].join(),{road:i,reverse:false});
    if(r[1]<0)spans.set([b,a].join(),{road:i,reverse:true});
  }
  for(const node of at.values()) {
    for(const {index,prev,next} of node.road) {
      if(prev && spans.has([prev,node.point].join())) node.approach={...spans.get([prev,node.point].join()),street:index,prev};
      if(next && spans.has([node.point,next].join())) node.leave={...spans.get([node.point,next].join()),street:index};
    }
  }
  return {at,spans};
}

export function appendRampCrossings(city,roads) {
  const {at,spans}=index(city,roads);
  for(const [, ...ids] of through) {
    for(let j=1;j<ids.length;j++) {
      const a=at.get(ids[j-1]),b=at.get(ids[j]);
      const channel=a.out.find(s=>b.in.some(t=>t.index===s.index));
      assert(channel && same(channel.pts.at(-1),b.point),'missing Overture channel '+ids[j]);
      if(!(a.approach || a.leave) || !(b.approach || b.leave)) continue;
      if(!spans.has([channel.pts[0],channel.pts[1]].join()))roads.push([0,1,...channel.pts.flat()]);
    }
  }
}

export function gridExits(city,roads,freeway) {
  const {at,spans}=index(city,roads), result={};
  for(const [id,connector] of [...exits,...through]) {
    const node=at.get(connector);
    // At the north city boundary an exit may have no right turn in
    // Anaheim. Its mapped channel continues across the median to a left.
    if(!node.leave && !node.out.some(s=>spans.has([node.point,s.pts[1]].join()))) continue;
    assert(node.in.length===1 || connector===1983);
    const path=freeway.paths[id];
    const final=points(path.p,3).at(-1);
    const prev=node.in.find(a=> {
      const pts=points(path.p,3), last=pts.at(-2);
      return node.in.length===1 || dot(final[0]-last[0],final[1]-last[1],...a.dir)>.95;
    });
    assert(prev,'no incoming motorway link '+id);
    if(!through.some(p=>p[0]===id)) assert(same(node.point,final));
    result[id]=[...node.point,cut(path,node.point,prev.dir)];
  }
  return result;
}

export function gridEntrances(city,roads,net) {
  const {at,spans}=index(city,roads), result=[];
  for(const [id,...ids] of [...entrances,...through]) {
    const node=at.get(ids.at(-1));
    if(!node.approach) continue;
    const ramp=net.paths[id], [x,z]=node.point;
    const seed=net.near(x/10,z/10,8).find(p=>p.path===ramp);
    assert(seed,'unmatched mouth '+id);
    const q=ramp.project(x/10,z/10,seed.s), h=ramp.heading(q.s);
    const forward=node.out.find(({dir})=>dot(Math.sin(h),Math.cos(h),...dir)>.99);
    assert(forward && Math.abs(q.d)<.6 && q.s>=-.01 && q.s+55<ramp.end,'invalid outgoing ramp '+id);
    const start=Math.max(0,Math.round(100*q.s)/100);
    if(!through.some(p=>p[0]===id)) assert(start===0 && Math.abs(q.d)<.002);
    const chain=[id];
    let p=ramp;
    while(p.next && !p.main && !chain.includes(p.next.id)) {p=p.next;chain.push(p.id);}
    assert(p.main && p.label===ramp.label);
    // A divided road can meet the on-ramp only from a motorway
    // channel. Do not require an approach from outside the city limits.
    const previous=at.get(ids.at(-2));
    const channel=previous?.out.find(s=>node.in.some(t=>t.index===s.index));
    const prior=channel?.pts.at(-2);
    const {street,road,reverse}=channel && id===258
      ? {street:channel.index,...spans.get([prior,node.point].join())} : node.approach;
    assert(road!==undefined,'missing grid approach '+id);
    result.push({path:id,point:[x,z,start],destination:p.label,source:'streets-city',connector:node.id,
      street,link:forward.index,road,reverse,chain});
  }
  return result;
}
