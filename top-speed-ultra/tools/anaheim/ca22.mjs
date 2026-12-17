// Offline coverage audit. Can a proposed street slice carry the two CA-22
// exits to the first real connector north of the existing clipping edge?
// Never inserts synthetic geometry or edits the driving graph.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const read = name => JSON.parse(readFileSync(new URL('../../src/data/'+name+'.json', import.meta.url)));
const files = ['slice','streets-city','sportsbar-slice','resort-slice','downtown-slice'];
const dist = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const rounded = n => Math.round(100*n)/100;
function points(p, step=2) {
  assert(p.length % step === 0 && p.every(Number.isSafeInteger), 'Expected integer decimetre coordinates');
  const result=[];
  for (let i=0,x=0,z=0; i<p.length; i+=step) result.push([(x+=p[i])/10,(z+=p[i+1])/10]);
  return result;
}
function distance(p,a,b) {
  const x=b[0]-a[0], z=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*z)/(x*x+z*z||1)));
  return dist(p,[a[0]+t*x,a[1]+t*z]);
}

export function audit() {
  const net=read('oc-network'), exits=read('anaheim/drive-exits'), stadium=read('anaheim/slice');
  const ramps=[339,1016].map(id=>{
    assert(net.signs.some(s=>s.ramp===id && s.text.includes('The City Drive')));
    return {id, end:points(net.paths[id].p,3).at(-1)};
  });
  for (const {id} of ramps) assert(!(id in exits),'Check the new CA-22 connection');
  const [x,z]=[-56027,-71450]; // current northern clip, never a spawn point
  const north=stadium.seg.find(s=>s.p[0]===x && s.p[1]===z && s.ow===1 && stadium.dict.name[s.n]==='The City Drive South');
  // The clipped endpoint isn't a real connector. Continue to the first
  // mapped junction in the overlap so future work can use its topology.
  assert(north?.k?.length, 'Northbound boundary changed. Recheck overlap.');
  const target=points(stadium.conn)[north.k[1]];
  const sources=files.map(name=>{
    const data=name==='slice'?stadium:read('anaheim/'+name);
    const lines=data.seg.map(s=>points(s.p));
    const nearest=ramps.map(({end})=>{
      let gap=Infinity;
      for (const line of lines) for(let i=1;i<line.length;i++)
        gap=Math.min(gap,distance(end,line[i-1],line[i]));
      return rounded(gap);
    });
    return {name,segments:lines.length,nearest};
  });
  // Leave space around both approaches and overlap the northbound lane.
  const sites=[target,...ramps.map(r=>r.end)];
  const [west,northZ,east,southZ]=[0,1,0,1].map((axis,i)=>{
    const values=sites.map(p=>p[axis]);
    return i<2?Math.floor(Math.min(...values)-300):Math.ceil(Math.max(...values)+300);
  });
  const [lat,lon]=net.origin;
  const longitude=x=>+(lon+x/(111320*Math.cos(lat*Math.PI/180))).toFixed(6);
  const latitude=z=>+(lat-z/110574).toFixed(6);
  return {units:'metres in game x,z, geographic bounds in degrees',ramps,target,sources,streetBridges:net.overpasses.length,
    cityDriveBridges:net.overpasses.filter(o=>/City Drive/i.test(o.name)).length,
    extentXZ:[west,northZ,east,southZ],bboxWestSouthEastNorth:[longitude(west),latitude(southZ),longitude(east),latitude(northZ)]};
}

// First-pass check only. A positive result still needs licence review,
// turn restrictions, vertical clearance and live driving tests.
export function inspect(slice,{ramps,target}) {
  assert.deepEqual(slice.origin,[33.72,-117.83]);
  assert.match(slice.units,/^decimetres; x east, z south.*delta-coded/);
  assert.match(slice.attribution,/Overture Maps Foundation .*OpenStreetMap.*ODbL/);
  for(const field of ['segment','connector']) {
    const licences=Object.entries(slice.licences?.[field]??{});
    assert(licences.length && licences.every(([label,n])=>label.endsWith(' | ODbL-1.0') && n>0), 'Review '+field+' licences');
  }
  const nodes=points(slice.conn), children=new Map(), goals=new Set();
  function edge(a,b) {
    if(!children.has(a)) children.set(a,new Set());
    children.get(a).add(b);
  }
  for(const s of slice.seg) {
    const cls=slice.dict.seg[s.c];
    if(!s.k || s.uc || !(['primary','secondary','tertiary','trunk'].includes(cls) ||
      cls==='motorway' && (s.lk===1 || slice.dict.sub?.[s.s]==='link'))) continue;
    const line=points(s.p), keys=[];
    assert([1,-1,0].includes(s.ow??0) && s.k.length%2===0);
    for(let i=0;i<s.k.length;i+=2) {
      const v=s.k[i], id=s.k[i+1];
      assert(line[v] && nodes[id] && dist(line[v],nodes[id])<=0.31,'Unmatched connector');
      keys.push({v,id});
      if(dist(nodes[id],target)<=1 && /City Drive/.test(slice.dict.name[s.n])) goals.add(id);
    }
    keys.sort((a,b)=>a.v-b.v);
    for(let i=1;i<keys.length;i++) {
      const a=keys[i-1],b=keys[i];
      if(a.v===b.v) continue;
      if(s.ow!==-1) edge(a.id,b.id);
      if(s.ow!==1) edge(b.id,a.id);
    }
  }
  return ramps.map(({id,end})=>{
    const start=[...children.keys()].filter(n=>dist(nodes[n],end)<=3);
    const seen=new Set(start);
    for(const n of seen) for(const child of children.get(n)??[]) seen.add(child);
    return {id,starts:start.length,overlap:goals.size,connected:[...goals].some(n=>seen.has(n))};
  });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  const report=audit();
  if(process.argv[2]) {
    report.candidate=inspect(JSON.parse(readFileSync(process.argv[2])), report);
    if(!report.candidate.every(r=>r.connected)) process.exitCode=1;
  }
  console.log(JSON.stringify(report,null,2));
}
