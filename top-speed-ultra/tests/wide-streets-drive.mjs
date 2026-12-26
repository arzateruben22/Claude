// node tests/wide-streets-drive.mjs — CPU, no game build. The speed runs and
// the full-length lane drives answer different questions. A signed turnaround
// or a hairpin should still ease the driver down well before the end.
import { widened } from '../tools/anaheim/boulevards.mjs';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const bundle = await build({
  stdin: { resolveDir:process.cwd(), contents:`
    export {approaches,junctionMesh,signalPhase} from './src/game/anaheim/Signals';
    export {Crosswalks} from './src/game/anaheim/Crosswalks';
    export {StreetGraph} from './src/game/anaheim/StreetGraph';
    export {DENSITY} from './src/game/settings';
    export {LocalTraffic} from './src/game/anaheim/LocalTraffic';
    export {Network} from './src/game/world/Network';
    export {CarPhysics, SPEC} from './src/game/vehicle/Physics';
    export {Traffic} from './src/game/traffic/Traffic';
    export {buildClasses} from './src/game/traffic/carModels';
  ` },
  format:'esm', platform:'node', bundle:true, write:false, define:{'import.meta.env':'{}'},
  plugins:[{ name:'raw', setup(b) {
    b.onLoad({filter:/drive\.json$/},({path})=>({contents:readFileSync(path,'utf8'),loader:'text'}));
  }}],
});
const {StreetGraph, approaches, junctionMesh, signalPhase, Crosswalks, DENSITY, LocalTraffic, Network, CarPhysics, SPEC, Traffic, buildClasses} = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const graph = new StreetGraph(undefined, undefined, await Network.load());
const classes = buildClasses();
const dt=1/120, mph=.44704;
const minLane=road=>road.twoWay?road.lanes/2:0;
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const bearing=h=>'SENW'[(Math.round(h*2/Math.PI)+4)%4];
const failures=[], streets=new Map(), bends=new Set();
let samples=0, least=Infinity, laneDrives=0, ticks=0, highRuns=0, distance=0, leastCars=Infinity, minMoving=Infinity;
const check=(ok,message)=>{ if (!ok) throw Error(message); };

// Independently check the whole shoulder profile at through joins involving
// a changed link. A short connector can carry the rest into the next link;
// anaheim-tapers exercises the actual drive across those short joins.
function shoulders(){
  let count=0;
  const traffic=new LocalTraffic(graph);
  for(const a of graph.links) for(const back of a.twoWay?[false,true]:[false]){
    const p=a.path(back), node=back?a.from:a.to;
    for(const b of graph.nodes.get(node)??[]) {
      if(!(widened.has(a.id)||widened.has(b.id)) || a.width===b.width) continue;
      const reverse=node!==b.from;
      if(reverse&&!b.twoWay) continue;
      const q=b.path(reverse);
      if(Math.cos(p.heading(p.len)-q.heading(0))<=Math.cos(.98) ||
         Math.cos(p.heading(Math.max(0,p.len-15))-q.heading(Math.min(q.len,15)))<=.7) continue;
      const desc=a.id+' -> '+b.id;
      assert(traffic.turnsFrom(p,a).some(t=>t.street===b && t.merge),desc+' no traffic merge');
      const edge=a.width<b.width?a:b;
      const widest=Math.max(a.width,b.width);
      const len=edge.path().len;
      for(let s=0;s<=Math.min(len,40);s++){
        const half=edge.halfWidth(node===edge.from?s:len-s);
        assert(half>=widest-s*(widest-edge.width)/40-1e-5,desc+' short taper at '+s+'m');
      }
      count++;
    }
  }
  return count;
}

// Same path following as anaheim-grid-drive. Only steering and pedals after
// the initial placement. Follow the intended lane even if a crossing wins
// the nearest-road test briefly, but let the game find the current road.
function run(road,p,lane,start,end,speed,flow) {
  const car=new CarPhysics(), d=p.laneCenter(lane)+(flow?.offset??0);
  car.placeAt(p,start,d,speed);
  let path=p, s=start, min=speed, advanced=0, leastMoving=Infinity, deceleration=0;
  const at=()=>road.id+' lane '+lane+' '+s.toFixed(1)+'m';
  for(let tick=1;tick<=(end-start+2)*120/3;tick++) {
    const look=flow ? .85*speed : 6;
    const goal=p.at(Math.min(end,s+look),d);
    if(flow && s+look>end){
      const over=s+look-end;
      goal.x+=over*Math.sin(goal.h); goal.z+=over*Math.cos(goal.h);
    }
    const dx=goal.x-car.x,dz=goal.z-car.z;
    const k=2*(dx*Math.cos(car.psi)-dz*Math.sin(car.psi))/Math.max(1,dx*dx+dz*dz);
    const steer=clamp(-Math.atan((SPEC.a+SPEC.b)*k)/car.maxDelta(),-1,1);
    const throttle=clamp((speed-car.vx)*.9+.07,0,1);
    const brake=clamp((car.vx-speed)*.4,0,.7);
    car.step(dt,{steer,throttle,brake,handbrake:false},path,graph);
    check(!car.grinding && !car.impacts.length,at()+' curb');
    const before=car.vx;
    const pose=graph.guideReturn(car,path,dt) ?? graph.locate(car.x,car.z,car.psi,path);
    // The game's signed loops brake the car by at most 8 m/s² on approach.
    // No other speed drop gets that allowance, and a loop still has to flow.
    const eased=before-car.vx;
    if(flow && eased) check(graph.returns.has(path) && eased>=0 && eased<=8*dt+1e-6,at()+' unexpected braking');
    deceleration+=eased;
    path=pose.path; car.s=pose.s; car.d=pose.d;
    const q=p.project(car.x,car.z,s);
    check(p.laneOf(q.d)===lane && Math.abs(q.d-p.laneCenter(lane))<p.laneWidth/2,at()+' left lane by '+(q.d-d).toFixed(2));
    check(q.s>s && car.vx>3,at()+' stuck');
    min=Math.min(min,car.vx);
    if(flow) {
      check(car.vx+deceleration>=speed*.95 && car.vx>=speed*.8,at()+' slowed to '+(car.vx/mph).toFixed(1)+' mph');
      const {traffic,cars,detector}=flow;
      traffic.step(dt,flow.startTime+tick*dt,cars,car.x,car.z,DENSITY.moderate.perKmLane,true,undefined,undefined,car);
      const sf=Math.sin(car.psi),cf=Math.cos(car.psi);
      const contact=Traffic.prototype.collide.call(detector,{
        x:car.x,y:car.y,z:car.z,psi:car.psi,px:car.px,pz:car.pz,ppsi:car.ppsi,altitude:car.altitude,
        v:car.vx,wx:sf*car.vx+cf*car.vy,wz:cf*car.vx-sf*car.vy,len:2*SPEC.halfL,wid:2*SPEC.halfW
      },dt);
      check(!contact,at()+' traffic collision');
      leastCars=Math.min(leastCars,cars.length);
      leastMoving=Math.min(leastMoving,cars.filter(c=>c.v>1 && c.s>c.ps).length);
      minMoving=Math.min(minMoving,leastMoving);
      check(leastMoving>0,at()+' no moving traffic');
      advanced+=Math.hypot(car.x-car.px,car.z-car.pz);
    }
    ticks++; s=q.s;
    if(s>=end){
      if(flow){
        check(advanced>=(end-start)*.95,at()+' short traversal');
        distance+=advanced; highRuns++;
        return {min,leastMoving,deceleration};
      }
      laneDrives++; return;
    }
  }
  throw Error(road.id+' no finish');
}

// Scan the whole length at one metre intervals with the same walls as physics.
// This adds coverage on tight bends and short links between two intersections
// where a long high-speed run is not possible.
function lanes(road,p) {
  const walls=[];
  let bend=0;
  for(let s=0;s<p.len;s+=1) {
    const delta=Math.cos(p.heading(Math.min(s+10,p.len))-p.heading(s));
    bend=Math.max(bend,Math.acos(delta));
  }
  if(bend>.15) bends.add(road.id);
  for(let lane=minLane(road);lane<p.lanes;lane++) {
    const d=p.laneCenter(lane);
    for(let s=.5;s<p.len;s+=1) {
      const q=p.at(s,d); samples++;
      for(const w of graph.wallsNear(q.x,q.z,q.y,4,walls)) {
        if(w!==graph.wall) continue; // Other lot obstacles checked by CarPhysics below.
        const room=(q.x-w.ax)*w.nx+(q.z-w.az)*w.nz;
        least=Math.min(least,room);
        check(room>SPEC.halfW,road.id+' '+s+'m '+room+'m to edge');
      }
    }
    run(road,p,lane,0,p.len-.5,bend>.15 ? 7 : 14,null);
  }
}

// Find the longest mostly straight section up to 180 m without seeing any
// traffic or driving outcomes. Include the live turnarounds and collision
// system. Never concentrate the benchmark inside a cul-de-sac.
function straight(road,p) {
  let longest=0, start=0;
  for(let i=2;i+32<=p.len;i+=2){
    const h=p.heading(i);
    for(let j=i+2;j<=Math.min(i+180,p.len-2);j+=2) {
      if(Math.cos(p.heading(j)-h)<Math.cos(.06)) break;
      if(j-i>longest){ longest=j-i; start=i; }
    }
  }
  return {road,p,start,length:longest,dir:bearing(p.heading(start))};
}

function timed({road,p,start,length,dir},target) {
  const speed=target*mph, origin=p.at(start,0), cars=[], traffic=new LocalTraffic(graph);
  traffic.step(dt,0,cars,origin.x,origin.z,DENSITY.moderate.perKmLane);
  // Predict a clear run before launching the car. Wait at most one signal
  // cycle for a gap if all lanes are busy. Never move or remove an NPC,
  // change density, or retry a run after a collision.
  let lane=-1, offset=0, startTime=0;
  for(let wait=0;wait<=36*120;wait+=60){
    let best=-Infinity;
    for(let i=minLane(road);i<p.lanes;i++) for(const bias of [0,-.9,.9]){
      if((i===minLane(road) && bias<0) || (i===p.lanes-1 && bias>0)) continue;
      let room=Infinity;
      for(let m=0;m<=length;m+=2){
        const q=p.at(start+m,p.laneCenter(i)+bias), sin=Math.sin(q.h), cos=Math.cos(q.h);
        for(const c of cars){
          // A driver approaching a red signal or a loop may slow to a
          // crawl. Require the lane to be clear even if they brake.
          const t=c.path===p ? 0 : m/speed;
          const dx=c.x+Math.sin(c.h)*c.v*t-q.x, dz=c.z+Math.cos(c.h)*c.v*t-q.z;
          const off=Math.abs(dx*cos-dz*sin), along=Math.abs(dx*sin+dz*cos);
          room=Math.min(room,Math.max(off-(SPEC.halfW+classes[c.cls].wid/2),along-(SPEC.halfL+classes[c.cls].len/2+2)));
        }
      }
      const score=Math.min(1.3,room)-Math.abs(bias)*.3;
      if(score>best){best=score;lane=i;offset=bias;}
    }
    if(best>=.15) break;
    check(wait<36*120,road.id+' no opening for a full signal cycle');
    for(let n=0;n<60;n++) {
      startTime+=dt;
      traffic.step(dt,startTime,cars,origin.x,origin.z,DENSITY.moderate.perKmLane);
    }
  }
  const detector={classes,cars,contacts:[]};
  const {min,leastMoving,deceleration}=run(road,p,lane,start,start+length,speed,{traffic,cars,detector,offset,startTime});
  console.log(road.label,dir,target+' mph','link '+road.id,'lane '+lane,'bias '+offset+' m',length+' m','min '+(min/mph).toFixed(1)+' mph',leastMoving+' moving',startTime.toFixed(1)+' s wait',deceleration?'signed end braking':'');
}

// Test actual mast corners and both ends of each crossing. Sample the same
// walker twice across the signal cycle to catch hovering on a lane or a jump
// between opposite kerbs. Include side streets entering a widened junction.
function crossings() {
  const walkers=new Crosswalks();
  let count=0, least=Infinity, largest=0, idle=Infinity;
  const room=(x,z)=>Math.min(...graph.near(x,z).map(r=>r.gap(x,z,true)));
  for(const r of graph.links) for(const a of approaches(graph,r)){
    const p=a.path, node=p===r.path()?r.to:r.from;
    if(!graph.nodes.get(node).some(t=>widened.has(t.id)))continue;
    count++;
    assert(a.walk,r.id+' missing curb route');
    const boxes=[], strips=[];
    junctionMesh({box(...x){boxes.push(x);},strip(...x){strips.push(x);},quad(){}},a);
    const [x,,z,w,,depth,h]=boxes[0];
    for(const i of [-1,1]) for(const j of [-1,1]){
      const u=x+i*w/2*Math.cos(h)+j*depth/2*Math.sin(h);
      const v=z-i*w/2*Math.sin(h)+j*depth/2*Math.cos(h);
      const gap=room(u,v);
      assert(gap>.2,r.id+' mast on pavement '+gap);
      least=Math.min(least,gap);
    }
    assert(Math.abs(strips[0][3]-a.stopLeft)<1e-5 && strips[0][4]===p.edgeR,r.id+' misplaced stop bar');
    assert(Math.abs(strips[1][3]-a.walk.left)<1e-4 && strips.at(-1)[4]>a.walk.right-1.5,r.id+' short crossing');
    const arms=new Map([[0,[a]]]);
    const origin=p.sample(p.len-14.5);
    let q,last,first,far;
    walkers.person=(x,z)=>{q={x,z};};
    for(let i=0;i<=720;i++){
      q=undefined;
      walkers.update(arms,36-signalPhase(a.phaseHeading,0)+i/10,origin.x,origin.z);
      assert(q&&Number.isFinite(q.x+q.z),r.id+' lost walker');
      if(last) largest=Math.max(largest,Math.hypot(q.x-last.x,q.z-last.z));
      if(i%360<=180) {
        const gap=room(q.x,q.z);
        idle=Math.min(idle,gap);
        assert(gap>=.44,r.id+' walker waiting on pavement '+gap);
      }
      if(!i) first=q;
      if(i===360) far=q;
      last=q;
    }
    assert(Math.hypot(far.x-first.x,far.z-first.z)>p.edgeR-p.edgeL,r.id+' failed to cross');
    assert(Math.hypot(q.x-first.x,q.z-first.z)<.01 && largest<.32,r.id+' walker jump '+largest);
  }
  walkers.dispose();
  assert.equal(count,60,'covered signal approaches');
  console.log('Crossings',{count,least,idle,largest});
}

crossings();
for(const [id,{name,before,after}] of widened) {
  const road=graph.links[id];
  assert.equal(road.label,name);
  assert.equal(road.data[1],after,'Wrong baked lane count at '+id);
  assert(Math.abs(after)>Math.abs(before) && Math.sign(after)===Math.sign(before));
  if(!streets.has(name)) streets.set(name,[]);
  for(const back of road.twoWay?[false,true]:[false]){
    const p=road.path(back);
    assert(Math.abs(p.edgeR-p.edgeL-3.6*p.lanes)<1e-5);
    try{lanes(road,p);}catch(e){failures.push(name+' '+back+' '+e.message);}
    streets.get(name).push(straight(road,p));
  }
}

for(const [name,parts] of streets){
  // Prefer a through block. A signed dead end automatically slows the
  // car for the turning loop even before the player touches the brake.
  const rank=part=>part.length>=32 && !graph.returns.has(part.p) ? 200+part.length : part.length;
  parts.sort((a,b)=>rank(b)-rank(a));
  const first=parts[0];
  const other=parts.find(b=>Math.cos(b.p.heading(b.start)-first.p.heading(first.start))<-.6);
  for(const span of [first,other]){
    if(!span || span.length<32){failures.push(name+' missing opposite straight'); continue;}
    for(const speed of [60,120]) {
      try { timed(span,speed); }
      catch(e) { failures.push(name+' '+span.dir+' '+speed+' '+e.message); }
    }
  }
}
console.log('Tighter bend links driven at 7 m/s', [...bends].join(', '));
console.log({streets:streets.size,links:widened.size,tapers:shoulders(),samples,least,laneDrives,ticks,highRuns,distance,leastCars,minMoving});
assert.deepEqual(failures,[]);
assert.equal(highRuns,4*streets.size);
assert.equal(laneDrives,[...widened.keys()].reduce((n,id)=>n+graph.links[id].lanes,0));
