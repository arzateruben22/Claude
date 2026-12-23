// CPU only. Run the live physics and local traffic paths on every Anaheim through-lane width change.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';

const result = await build({
  stdin: { resolveDir:process.cwd(), contents:`
    export {StreetGraph} from './src/game/anaheim/StreetGraph';
    export {LocalTraffic} from './src/game/anaheim/LocalTraffic';
    export {travelLane} from './src/game/anaheim/Turnaround';
    export {CarPhysics} from './src/game/vehicle/Physics';` },
  format:'esm',platform:'node',bundle:true,write:false,define:{'import.meta.env':'{}'},
  plugins:[{name:'raw',setup(b) {
    b.onLoad({filter:/drive\.json$/}, ({path})=>({contents:readFileSync(path,'utf8'),loader:'text'}));
  }}],
});
const { StreetGraph, LocalTraffic, CarPhysics, travelLane } = await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
const graph = new StreetGraph(), traffic = new LocalTraffic(graph);
const failures = [];
let changes=0, lanes=0, impacts=0, peakWall=0, peakYaw=0, minSpeed=20, fullLength=0, ends=0, peakEnd=0;

// The roads straight on from the end of a path, the same street first.
function onward(path,edge,reverse) {
  const out=[];
  for (const street of graph.nodes.get(reverse?edge.from:edge.to)??[]) {
    const back=street.from!==(reverse?edge.from:edge.to);
    if (street===edge || (back&&!street.twoWay)) continue;
    const next=street.path(back), turn=Math.cos(path.heading(path.len)-next.heading(0));
    if (turn>.55 && Math.cos(path.heading(Math.max(0,path.len-15))-next.heading(Math.min(15,next.len)))>.7)
      out.push({street,back,path:next,turn});
  }
  return out.sort((a,b)=>(b.street.label===edge.label)-(a.street.label===edge.label) || b.turn-a.turn);
}

// A divided street can start with a piece only 12 to 21 m long. Stopping on it
// misses an edge that jumps in at its far end, so keep going 60 m past the join.
const AHEAD=60;
// Each lane is driven twice: at a steady 20 m/s for the first 60 m, and (toEnd) to the last half metre of the last
// link, however long, where a cut-off taper could still leave its wall. A few of those links bend 90 to 120 degrees
// in under 50 m, which no car takes at 20 m/s, so that second drive alone eases off for a bend tighter than 60 m.
function drive(a,b,other,reverse,lane,target,name,toEnd=false) {
  // Start in the exact lane centre, holding 20 m/s. No path snapping,
  // braking, or planning a change 45 m early to avoid the old end wall.
  const chain=[{street:other,back:reverse,path:b,from:0,lane:target}];
  for (let end=b.len; end<AHEAD+16;) {
    const last=chain.at(-1), next=onward(last.path,last.street,last.back)[0];
    if (!next || chain.some(c=>c.street===next.street)) break;
    const index=last.lane-(last.street.twoWay?last.path.lanes/2:0);
    chain.push({...next,from:end,lane:Math.min(next.path.lanes-1,index+(next.street.twoWay?next.path.lanes/2:0))});
    end+=next.path.len;
  }
  const total=chain.at(-1).from+chain.at(-1).path.len, finish=toEnd ? total-.5 : Math.min(total*.9,total-4,AHEAD);
  const limit=toEnd ? Math.ceil((finish+40)/6*120) : 900;
  const car=new CarPhysics();
  car.placeAt(a,Math.max(0,a.len-35),a.laneCenter(lane),20);
  let path=a, peak=0, tick=0, at=0;
  for (;tick<limit;tick++) {
    let next=chain[at].path.project(car.x,car.z,0);
    while (at<chain.length-1 && next.s>=chain[at].path.len-.01) next=chain[++at].path.project(car.x,car.z,0);
    if (chain[at].from+next.s>=finish) break;
    const here=a.project(car.x,car.z,a.len);
    // Pure pursuit. Look a little closer in a tight single-lane bend and
    // follow its centre through the fork before moving to the new lane.
    const look=a.lanes===1?8:16, come=chain[at].from+next.s+look;
    // (once well past the join only the road it is on says how far it has come: the first road's own line is no guide)
    const after=toEnd&&come>45 ? come : here.s-a.len+look;
    const aim=Math.min(total,Math.max(after,come));
    const road=chain.findLast(c=>c.from<=aim) ?? chain[0];
    const offset=road.path.laneCenter(road.lane)*(a.lanes===1?Math.max(0,Math.min(1,after/25)):1);
    const goal=after<0 ? a.at(a.len+after,a.laneCenter(lane)) : road.path.at(aim-road.from,offset);
    const dx=goal.x-car.x,dz=goal.z-car.z;
    const k=2*(dx*Math.cos(car.psi)-dz*Math.sin(car.psi))/Math.max(1,dx*dx+dz*dz);
    const steer=Math.max(-1,Math.min(1,-Math.atan(2.7*k)/car.maxDelta()));
    let pace=20;
    if (toEnd) for (let u=0;u<=45;u+=5) {
      const s=chain[at].from+next.s+u; if (s<0 || s+5>total) continue;
      const on=(q)=>{ const c=chain.findLast(c=>c.from<=q) ?? chain[0]; return c.path.heading(Math.min(c.path.len,q-c.from)); };
      const turn=on(s+5)-on(s), bend=Math.abs(Math.atan2(Math.sin(turn),Math.cos(turn)))/5;
      if (bend>1/60) pace=Math.min(pace,Math.sqrt(4/bend+2*3*Math.max(0,u-5)));
    }
    const throttle=Math.max(0,Math.min(.65,(pace-car.vx)*.4)), brake=Math.max(0,Math.min(.6,(car.vx-pace-.5)*.3));
    car.step(1/120,{steer,throttle,brake,handbrake:false},path,graph);
    const q=graph.locate(car.x,car.z,car.psi,path);
    path=q.path; car.s=q.s; car.d=q.d;
    for (const hit of car.impacts) if (hit.kind==='wall' && hit.speed>peak) {
      peak=hit.speed;
      name=name.replace(/ at .*/,'')+` at ${car.x.toFixed(0)},${car.z.toFixed(0)}, ${(chain[at].from+next.s).toFixed(0)} m on`;
    }
    if (!toEnd) minSpeed=Math.min(minSpeed,car.vx);
  }
  if (toEnd) { ends++; peakEnd=Math.max(peakEnd,peak); } else { lanes++; peakWall=Math.max(peakWall,peak); }
  if (peak>6) impacts++;
  if (tick===limit || peak>6) failures.push(`${name}${toEnd?' (to its end)':''} lane ${lane}, wall ${peak.toFixed(2)} m/s, ticks ${tick}`);
}

// The paved edge itself, at every join and whatever the marked widths: where
// just two roads meet, the second may not start narrower than the first ends.
// At a junction the extra room can belong to another arm.
let joins=0, junctionSteps=0;
for (const edge of graph.links) for (const rev of edge.twoWay?[false,true]:[false]) {
  const a=edge.path(rev), node=rev?edge.from:edge.to, ends=edge.halfWidth(rev?0:a.len);
  for (const next of onward(a,edge,rev)) {
    joins++;
    const step=ends-next.street.halfWidth(next.back?next.path.len:0);
    if (step<.35) continue;
    if (new Set(graph.nodes.get(node)).size>2) junctionSteps++;
    else failures.push(`${edge.label} ${edge.id} → ${next.street.label} ${next.street.id} edge steps in ${step.toFixed(2)} m`);
  }
}

// Every lane of every street, its whole length: the edge Physics is given stays clear of a car in the lane's middle.
let spots=0, tightest=Infinity, where='';
for (const edge of graph.links) for (const rev of edge.twoWay?[false,true]:[false]) {
  const p=edge.path(rev), walls=[];
  for (let lane=edge.twoWay?p.lanes/2:0;lane<p.lanes;lane++) for (let s=.5;s<p.len-.25;s+=1) {
    const q=p.at(s,p.laneCenter(lane)); spots++;
    for (const w of graph.wallsNear(q.x,q.z,q.y,4,walls)) {
      if (w!==graph.wall) continue;                     // (a venue lot's own solid things: its parked cars and islands)
      const room=(q.x-w.ax)*w.nx+(q.z-w.az)*w.nz;
      if (room<tightest) { tightest=room; where=`${edge.label} ${edge.id} lane ${lane} at ${s.toFixed(0)} of ${p.len.toFixed(0)} m (${q.x.toFixed(0)},${q.z.toFixed(0)})`; }
      if (room<1) failures.push(`${edge.label} ${edge.id} lane ${lane}: ${room.toFixed(2)} m to the edge at ${s.toFixed(0)} of ${p.len.toFixed(0)} m (${q.x.toFixed(0)},${q.z.toFixed(0)})`);
    }
  }
}

const degrees = angle => Math.acos(Math.cos(angle))*180/Math.PI;
for (const edge of graph.links) for (const rev of edge.twoWay?[false,true]:[false]) {
  const a=edge.path(rev), node=rev?edge.from:edge.to;
  for (const other of graph.nodes.get(node)??[]) {
    const reverse=other.from!==node;
    if (edge.width===other.width || (reverse&&!other.twoWay)) continue;
    // Evaluate the through movement independently of the traffic planner.
    // A cross street on a corner isn't the continuation of this lane.
    const b=other.path(reverse);
    if (Math.cos(a.heading(a.len)-b.heading(0))<=Math.cos(.98) ||
        Math.cos(a.heading(Math.max(0,a.len-15))-b.heading(Math.min(15,b.len)))<=.7) continue;
    changes++;
    const name=`${edge.label} ${edge.id} → ${other.label} ${other.id}`;
    const width=Math.max(edge.width,other.width);
    if (Math.min(edge.halfWidth(rev?0:a.len),other.halfWidth(reverse?b.len:0))<width-1e-4)
      failures.push(name+' pavement narrows at node');
    // Both directions for undivided roads. Lane indices are ordered from
    // the opposing lanes to the kerb. A dropped lane joins the outer lane.
    const start=edge.twoWay?a.lanes/2:0, end=other.twoWay?b.lanes/2:0;
    for(let i=start;i<a.lanes;i++) for (const toEnd of [false,true]) drive(a,b,other,reverse,i,Math.min(b.lanes-1,end+i-start),name,toEnd);

    const turn=traffic.turnsFrom(a,edge).find(t=>t.street===other);
    assert(turn?.merge,name+' missing traffic merge');
    const c={path:a,s:turn.begin,d:a.laneCenter(travelLane(edge))};
    traffic.transfer(c,{street:edge,turn});
    let last=a.heading(turn.begin), step=0;
    for (const h of c.path.hs) {
      step=Math.max(step,degrees(h-last));
      last=h;
    }
    step=Math.max(step,degrees(last-b.heading(turn.end)));
    peakYaw=Math.max(peakYaw,step);
    if (c.path.len>=28) fullLength++;
    if (step>15) failures.push(name+' traffic yaw step '+step.toFixed(2)+'°');
  }
}
console.log(`${ends} lanes to the end of their last link, peak ${peakEnd.toFixed(2)} m/s. ${spots} spots in lanes, least room to the edge ${tightest.toFixed(2)} m: ${where}.`);
console.log(`${joins} joins, ${junctionSteps} steps at junctions. ${changes} directed width changes, ${lanes} lanes at 20 m/s, ${impacts} wall hits over 6 m/s, peak ${peakWall.toFixed(2)} m/s, minimum speed ${minSpeed.toFixed(2)} m/s. Traffic: ${fullLength} merges ≥28 m, peak yaw step ${peakYaw.toFixed(2)}°.`);
assert.deepEqual(failures,[]);
assert(minSpeed>10 && changes>0 && lanes>changes && ends===lanes && spots>50000 && fullLength>0,'stopped or missing runs');
assert(joins>900 && junctionSteps<=4,`${joins} joins, ${junctionSteps} edges stepping in at junctions`);
