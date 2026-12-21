// Extend the drivable district with exact vertices from the checked-in Overture
// OSM extracts. Coordinates here are integer decimetres (east, south). Keep all
// existing IDs: saved destinations and activity starts refer to them by number.
import assert from 'node:assert/strict';

const grid = /^(?:(?:North|South|East|West) )?(?:La Palma Avenue|Lincoln Avenue|Ball Road|Katella Avenue|Orangewood Avenue|Euclid Street|Brookhurst Street|Harbor Boulevard|Anaheim Boulevard|State College Boulevard)$/;
const cross = /^(?:(?:North|South|East|West) )?(?:Brookhurst Road|Western Avenue|Beach Boulevard|Magnolia Avenue|9th Street|Sunkist Street|Placentia Avenue|Kraemer Boulevard|Tustin Avenue)$/;
// On the Anaheim side of the Garden Grove boundary, use existing neighbourhood
// roads to reach Katella instead of extending a line across unmapped blocks.
const bypass = new Set([2977,2970,2983,2964]);
// Keep the mapped freeway intersections even when the signal sits mid-block.
const freewayNodes = [
  1868,1983,1996,2008,5731,2010,5771,1854,2150,2195,2196,2532,2538,
  5543,5557,5979,5980,5981,5982,6290,6292,6322,6364,8731,8743,8799,8814,
  11439,11775,11778,
];

export function extendGrid(city,resort,roads,names,unpack) {
  const original=roads.length;
  // Deduplicate by the actual centreline, not just road endpoints. Opposing
  // one-way lanes can share endpoints while curving around opposite sides of
  // an island (notably the two pairs near South Street on Anaheim Boulevard).
  const occupied=new Set(), oldNodes=new Set();
  const span=(a,b)=>a<b ? a+';'+b : b+';'+a;
  for (const road of roads) {
    let prev;
    for (let i=2;i<road.length;i+=2) {
      const key=road.slice(i,i+2).join();
      oldNodes.add(key);
      if (prev) occupied.add(span(prev,key));
      prev=key;
    }
  }
  const edges=[], links=new Map();
  const connect=(k,e)=>{
    if (!links.has(k)) links.set(k,[]);
    links.get(k).push(e);
  };
  function add(pts,name,lanes,direction) {
    if (direction===-1) pts.reverse();
    for (let i=1;i<pts.length;i++) {
      const a=pts[i-1],b=pts[i], key=span(a.join(),b.join());
      if (a.join()===b.join() || occupied.has(key)) continue;
      occupied.add(key);
      const e={a,b,name,lanes:direction ? lanes : -lanes};
      edges.push(e);
      connect(a.join(),e); connect(b.join(),e);
    }
  }
  for (const [id,s] of city.seg.entries()) {
    const name=city.dict.name[s.n] || '',cls=city.dict.cls[s.c];
    if (!bypass.has(id) && !(grid.test(name) || cross.test(name))) continue;
    if (s.uc || s.tn) continue;
    const pts=unpack(s.p);
    // The stadium slice already supplies the uncut south and east continuations.
    if (/State College/.test(name) && pts.every(([,z])=>z>=-84201)) continue;
    if (/Orangewood/.test(name) && pts[0][0]===-48125) continue;
    // One 59 m piece on Euclid lacks ow. It sits on the southbound side
    // of a divided street, between two explicitly southbound links. The
    // northbound lanes have their own OSM geometry for the full distance.
    const southbound=id===1637 && name==='North Euclid Street';
    if (southbound) {
      assert.deepEqual(pts[0],[-103434,-134931]);
      assert.deepEqual(pts.at(-1),[-103427,-134339]);
    }
    add(pts,name,cls==='primary'?3:cls==='secondary'?2:1,southbound ? 1 : s.ow);
  }
  // The resort slice continues through the unincorporated area west of Harbor.
  // Stop at the actual in-city cut. No straight line across the remaining gap.
  for (const s of resort.seg) {
    if (resort.dict.name[s.n]!=='Orangewood Avenue' || resort.dict.seg[s.c]!=='secondary') continue;
    const pts=unpack(s.p).filter(([x])=>x<-80885);
    if (!pts.length) continue;
    if (pts.length*2 < s.p.length) pts.push([-80885,-84147]);
    add(pts,'Orangewood Avenue',2,s.ow);
  }
  const kept=new Set(), stack=[];
  for (const [key,es] of links) if (oldNodes.has(key)) stack.push(...es);
  while (stack.length) {
    const e=stack.pop();
    if (kept.has(e)) continue;
    kept.add(e);
    stack.push(...links.get(e.a.join()),...links.get(e.b.join()));
  }
  const nodes=unpack(city.conn);
  const stops=new Set(freewayNodes.map(n=>nodes[n].join()));
  for (const k of links.keys()) if (oldNodes.has(k)) stops.add(k);
  // Collapse degree-two spans within a lane, but keep intersections and split
  // long stretches into local paths for projection, drawing and culling.
  for (const e of edges) {
    if (!kept.delete(e)) continue;
    const pts=[e.a,e.b];
    let length=Math.hypot(e.b[0]-e.a[0],e.b[1]-e.a[1]);
    for (const front of [false,true]) {
      while (length<2150) {
        const key=pts.at(front?0:-1).join();
        const adj=links.get(key);
        if (stops.has(key)||adj.length!==2) break;
        const next=adj.find(p=>kept.has(p));
        if (!next || next.name!==e.name || next.lanes!==e.lanes) break;
        const flip=(front?next.b:next.a).join()!==key;
        if (flip && e.lanes>0) break;
        const target=front!==flip ? next.a:next.b;
        if (target.join()===pts.at(front?-1:0).join()) break;
        // A sharp turn between two mapped arms (e.g. Kraemer at the
        // freeway) needs independent splines for correct lane projection.
        const [x,z]=pts.at(front?0:-1), [u,v]=pts.at(front?1:-2);
        if ((x-u)*(target[0]-x)+(z-v)*(target[1]-z)<0) break;
        if (front) pts.unshift(target); else pts.push(target);
        kept.delete(next);
        length+=Math.hypot(next.b[0]-next.a[0],next.b[1]-next.a[1]);
      }
    }
    if (!names.includes(e.name)) names.push(e.name);
    roads.push([names.indexOf(e.name),e.lanes,...pts.flat()]);
  }
  // A formerly through street may have a newly drivable crossing. Split only
  // at shared source points and leave the original ID on its first piece.
  for (let i=0;i<original;i++) {
    const r=roads[i];
    let start=2;
    for (let j=4;j<r.length;j+=2) {
      if (j!==r.length-2 && !stops.has(r.slice(j,j+2).join())) continue;
      const part=[r[0],r[1],...r.slice(start,j+2)];
      if (start===2) roads[i]=part; else roads.push(part);
      start=j;
    }
  }
  assert(roads.length>original && !kept.size);
}

// This Overture release carries no lane counts. Estimate capacity from
// opposing carriageways where they exist. A single two-way line gives no
// median measurement, so keep the class fallback there. These are through
// lanes, separate from the short approach pockets painted by StreetMesh.
export function inferGridLanes(roads,names) {
  const groups=new Map(), width=3.6;
  for(const road of roads) {
    const name=names[road[0]].replace(/^(North|South|East|West) /,'');
    if(!grid.test(name) || road[1]<=0) continue;
    if(!groups.has(name)) groups.set(name,[]);
    const spans=[];
    let length=0;
    for(let i=4;i<road.length;i+=2) {
      const x=road[i-2]/10,z=road[i-1]/10,u=road[i]/10-x,v=road[i+1]/10-z;
      const m=Math.hypot(u,v);
      if(m) spans.push({x,z,dx:u/m,dz:v/m,m});
      length+=m;
    }
    groups.get(name).push({road,spans,length});
  }
  for(const [name,links] of groups) {
    const candidates=links.flatMap(e=>e.spans);
    for(const {road,spans,length} of links) {
      if(road[1]===1) continue; // keep short single-lane connectors
      const offsets=[];
      for(let i=0;i<7;i++) {
        let s=length*(i+.5)/7;
        for(const p of spans) {
          if(s>p.m) {s-=p.m; continue;}
          const x=p.x+s*p.dx,z=p.z+s*p.dz;
          let nearest=30;
          for(const q of candidates) {
            // Opposite heading within 20 degrees, left of this line and
            // projected onto the opposing span, never an adjacent crosswalk.
            if(p.dx*q.dx+p.dz*q.dz>-.94) continue;
            const a=x-q.x,b=z-q.z,t=a*q.dx+b*q.dz;
            if(t<-.5 || t>q.m+.5) continue;
            const gap=b*p.dx-a*p.dz;
            if(gap>2 && gap<nearest) nearest=gap;
          }
          if(nearest<30) offsets.push(nearest);
          break;
        }
      }
      if(offsets.length<5) continue;
      offsets.sort((a,b)=>a-b);
      const median=offsets[Math.floor(offsets.length/2)];
      const x=(road[2]+road.at(-2))/20, z=(road[3]+road.at(-1))/20;
      // West Street to State College, and Ball to Orangewood. Keep room
      // beyond four 3.6 m lanes for a median and edge paint. Exclude short
      // forks where a wide local separation only reflects diverging roads.
      const broad=(name==='Katella Avenue' && x>=-8710 && x<=-5470) ||
        (name==='Harbor Boulevard' && z>=-10856 && z<=-8414);
      if(broad && median>=4*width+2.4 && offsets[1]>=4*width+1.2) road[1]=4;
      else if(median>=3*width+2.4 && offsets[1]>=3*width+1.2) road[1]=3;
      // At a merge the median tapers to zero. Do not collapse a through
      // lane on that basis, or for a very short intersection connector.
      else if(length>=45 && median<3*width && offsets.at(-1)<3*width+1.2) road[1]=2;
    }
  }
}
