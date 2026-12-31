// Join the two median nodes as one junction without fusing the two carriageways.
// Observed signals in these extracts are *points*, not physical mast positions.
import assert from 'node:assert/strict';
import {bearing,city,clip,cross,diff,dist,dm,drive,gap,ground,hero,length,lines,nearest,round,unpack} from './survey-source.mjs';

const nodeKey=([x,z])=>dm(x)+dm(z)*1000000;
const absp=p=>p.flatMap(q=>q.map(dm));
const links=new Map();
const connectorMap=new Map();
const conn=unpack(city.conn);
for (const [i,s] of city.seg.entries()) {
  const name=city.dict.name[s.n];
  if (!/(?:Harbor Boulevard|Orangewood Avenue)$/.test(name)) continue;
  const p=unpack(s.p);
  for (let j=0;j<s.k.length;j+=2) {
    const key=nodeKey(conn[s.k[j+1]]);
    if(!connectorMap.has(key)) connectorMap.set(key,new Set());
    connectorMap.get(key).add(name);
  }
  for (const [a,b] of lines(p)) {
    if (s.ow!==-1) links.set([a,b].join(),i);
    if (s.ow!==1) links.set([b,a].join(),i);
  }
}
export function matched(road){
  const ids=new Set();
  for(const [a,b] of lines(road.p)) {
    const id=links.get([a,b].join());
    assert(id!==undefined,'Missing source span on road '+road.id+' '+[a,b].join());
    if(road.lanes<0) assert(links.has([b,a].join()),'Missing reverse on '+road.id);
    ids.add(id);
  }
  return [...ids].sort((a,b)=>a-b);
}

function station(p,pnt) {
  let distance=Infinity,s=0,at=0;
  for(const edge of lines(p)) {
    const err=gap(pnt,edge);
    if(err<distance){ distance=err;at=s+dist(edge[0],nearest(pnt,edge)); }
    s+=dist(...edge);
  }
  return {s:at,distance};
}
const nearAxis=(p,src)=>src.map(q=>({q,...station(p,q)}))
  .filter(x=>x.s>3 && x.s<25 && x.distance<.3).sort((a,b)=>a.s-b.s)[0];

// All four ramp points are mapped, but the intervening kerb curves are
// not. Fit a return radius only to short *sidewalk* chords. A ramp spur is
// perpendicular to those chords and must stay out of the fit.
function medianOf(list) {
  const a=list.slice().sort((a,b)=>a-b), mid=a.length>>1;
  return a.length%2 ? a[mid] : (a[mid]+a[mid-1])/2;
}
export function corner(p,detail) {
  const pieces=detail.walk.flatMap(w=>lines(w.p)).filter(e=>dist(...e)<5);
  const find=q=>pieces.filter(s=>s.some(v=>dist(q,v)<.01)).map(s=>s.find(v=>dist(q,v)>.01));
  const joint=find(p)[0];
  if(!joint) return null;
  const radii=[];
  for(const a of find(joint)) {
    if(!a || dist(a,p)<.01) continue;
    for(const b of find(a)){
      if(!b || dist(b,joint)<.01) continue;
      const twiceArea=Math.abs(cross(joint,a,b));
      if(twiceArea>.01) radii.push(dist(joint,a)*dist(a,b)*dist(joint,b)/(2*twiceArea));
    }
  }
  return radii.length ? round(medianOf(radii)) : null;
}
export function roadSurvey(near,detail) {
  const roads=near.filter(r=>r.p.some(q=>clip(q)));
  const arms=[],nodes=[], source=[];
  for(const r of roads) {
    const seg=matched(r);
    source.push({id:r.id,seg,lanes:r.lanes,d:round(length(r.p)),a:round(bearing(...r.p)),b:round(bearing(...r.p.slice(-2))),
      half:round(r.half),...(r.id===15?{flare:[11.4,6,40]}:r.id===16?{flare:[6,11.4,40]}:{}),mph:drive.speedLimits[r.id],terrain:r.p.map(q=>round(ground(q)))});
    if(length(r.p)<25) continue; // interior median connector
    for(const reverse of (r.lanes<0 ? [false,true] : [false])) {
      // Outward ordering for offsets measured upstream from the node.
      const p=reverse ? r.p : r.p.slice().reverse(), node=nodeKey(p[0]);
      if (!clip(p[0]) || connectorMap.get(node)?.size<2 || !connectorMap.has(node)) continue;
      const signal=nearAxis(p,detail.signals), zebra=nearAxis(p,detail.crossings);
      if(!signal && !zebra) continue;
      assert(signal && zebra && signal.s>zebra.s,'Recheck signal/crossing at '+node);
      const stripe=detail.seg.find(w=>w.sub==='crosswalk' && w.p.some(pt=>dist(pt,zebra.q)<.01));
      assert(stripe,'Missing crosswalk');
      if(!nodes.some(q=>q.key===node)) nodes.push({key:node,x:dm(p[0][0]),z:dm(p[0][1]),
        observed:drive.observedSignals.includes(node)});
      // STOP denotes the upstream reference. Painted bar spans STOP-.72
      // through STOP-.35; preserve at least 0.40 m before 3 m of zebra.
      const stop=round(Math.max(signal.s+.535,zebra.s+1.5+.72+.4));
      const angle=bearing(p[1],p[0]);
      arms.push({id:r.id,reverse,node,pathId:-2*r.id-(reverse?2:1),bearing:round(angle),
        lanes:Math.abs(r.lanes),control:signal.q.map(dm),cross:zebra.q.map(dm),stripe:stripe.id,
        walk:round(zebra.s),stop,signal:round(signal.s)});
    }
  }
  assert.equal(nodes.length,2);
  assert.equal(arms.length,4);
  const stripeLines=detail.seg.filter(w=>arms.some(a=>a.stripe===w.id));
  const ramps=detail.kerb.filter(q=>stripeLines.some(w=>w.p.some(t=>dist(q,t)<.01)))
    .map(q=>({point:q.map(dm),radius:corner(q,detail)}));
  const fallback=medianOf(ramps.filter(r=>r.radius!==null).map(r=>r.radius));
  for(const r of ramps) if(r.radius===null) {
    r.radius=round(fallback);
    r.fallback=true;
  }
  const main=arms.filter(a=>drive.names[drive.roads[a.id][0]].endsWith('Harbor Boulevard'));
  const minor=arms.filter(a=>!main.includes(a));
  const angles=main.flatMap(a=>minor.map(b=>[a.id,b.id,round(diff(a.bearing,b.bearing))]));
  // One-way constraints only. Sweep across the median once, never reverse
  // back over it. Paths are signed game IDs so the outbound direction is exact.
  function movements(a,node,via=[]) {
    const options=[];
    for(const r of roads) {
      if (r.id===a.id || via.length && length(r.p)<25) continue;
      const reverse=nodeKey(r.p[0])!==node;
      if(reverse && (r.lanes>0 || nodeKey(r.p.at(-1))!==node)) continue;
      const path=-2*r.id-(reverse?2:1);
      if(length(r.p)<25) {
        options.push(...movements(a,nodeKey(reverse?r.p[0]:r.p.at(-1)),[path]));
        continue;
      }
      const points=reverse?r.p.slice().reverse():r.p;
      const turn=(bearing(...points)-a.bearing+540)%360-180;
      if(Math.abs(turn)<150) options.push({turn:turn<-45?'left':turn>45?'right':'through',paths:[...via,path]});
    }
    return options;
  }
  const moves=arms.map(a=>({from:a.pathId,to:movements(a,a.node)}));
  const gaps=dist([nodes[0].x,nodes[0].z],[nodes[1].x,nodes[1].z])/10;
  const median=round(gaps-main.reduce((s,a)=>s+roads.find(r=>r.id===a.id).half,0));
  const features=detail.ways.filter(w=>w.p.some(q=>roads.some(r=>lines(r.p).some(e=>gap(q,e)<.2))))
    .map(w=>({id:w.id,p:absp(w.p),...(w.s.cv?{cover:w.s.cv}:{})}));
  return {roads:source,junctions:[{nodes,arms,angles,moves,median,ramps,crosswalks:stripeLines.map(w=>[w.id,...absp(w.p)])}],
    driveways:features,bus:detail.bus.map(q=>q.map(dm))};
}
