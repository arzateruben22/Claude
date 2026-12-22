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
let changes=0, lanes=0, impacts=0, peakWall=0, peakYaw=0, minSpeed=20, fullLength=0;

function drive(a,b,lane,target,name) {
  // Start in the exact lane centre, holding 20 m/s. No path snapping,
  // braking, or planning a change 45 m early to avoid the old end wall.
  const car=new CarPhysics(), finish=Math.min(b.len*.9,30);
  car.placeAt(a,Math.max(0,a.len-35),a.laneCenter(lane),20);
  let path=a, peak=0, tick=0;
  for (;tick<550;tick++) {
    const next=b.project(car.x,car.z,0);
    if (next.s>=finish) break;
    const here=a.project(car.x,car.z,a.len);
    // Pure pursuit. Look a little closer in a tight single-lane bend and
    // follow its centre through the fork before moving to the new lane.
    const look=a.lanes===1?8:16, after=here.s-a.len+look;
    const offset=b.laneCenter(target)*(a.lanes===1?Math.max(0,Math.min(1,after/25)):1);
    const goal=after<0 ? a.at(a.len+after,a.laneCenter(lane))
      : b.at(Math.min(b.len,Math.max(after,next.s+look)),offset);
    const dx=goal.x-car.x,dz=goal.z-car.z;
    const k=2*(dx*Math.cos(car.psi)-dz*Math.sin(car.psi))/Math.max(1,dx*dx+dz*dz);
    const steer=Math.max(-1,Math.min(1,-Math.atan(2.7*k)/car.maxDelta()));
    const throttle=Math.max(0,Math.min(.65,(20-car.vx)*.4));
    car.step(1/120,{steer,throttle,brake:0,handbrake:false},path,graph);
    const q=graph.locate(car.x,car.z,car.psi,path);
    path=q.path; car.s=q.s; car.d=q.d;
    for (const hit of car.impacts) if (hit.kind==='wall') peak=Math.max(peak,hit.speed);
    minSpeed=Math.min(minSpeed,car.vx);
  }
  lanes++;
  peakWall=Math.max(peakWall,peak);
  if (peak>6) impacts++;
  if (tick===550 || peak>6) failures.push(`${name} lane ${lane}, wall ${peak.toFixed(2)} m/s, ticks ${tick}`);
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
    for(let i=start;i<a.lanes;i++) drive(a,b,i,Math.min(b.lanes-1,end+i-start),name);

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
console.log(`${changes} directed width changes, ${lanes} lanes at 20 m/s, ${impacts} wall hits over 6 m/s, peak ${peakWall.toFixed(2)} m/s, minimum speed ${minSpeed.toFixed(2)} m/s. Traffic: ${fullLength} merges ≥28 m, peak yaw step ${peakYaw.toFixed(2)}°.`);
assert.deepEqual(failures,[]);
assert(minSpeed>10 && changes>0 && lanes>changes && fullLength>0,'stopped or missing runs');
