import { travelLane as inLane, type Turnaround } from './Turnaround';
import { isVenueRoad } from '../venue-names';
import * as THREE from 'three';
import { Path, STEP, type RoadPoint } from '../world/Path';
import { SPEC } from '../vehicle/Physics';
import type { TrafficCar } from '../traffic/Traffic';
import { rng, clamp } from '../util';
import { StreetGraph, Link, key } from './StreetGraph';
import { STOP, approaches, canDrive } from './Signals';
import { SHUTTLE, Shuttles } from './Shuttles';
import { Driveways } from './Driveways';
import type { ActivityRoute } from './ActivityRoutes';

// Path stores an exact endpoint even when the final sample covers less than
// STEP. Consume that partial sample fully before the patrol rejoins its lane.
class PatrolTurn extends Path {
  override sample(s:number, out?:RoadPoint) {
    const start = (this.n-2)*STEP;
    if (s > start && this.len > start) s = start + STEP*(s-start)/(this.len-start);
    return super.sample(s,out);
  }
}

interface Driver {
  street: Link;
  phaseHeading?: number;
  turn?: { path:Path; street:Link; lane:number; begin:number; end:number; angle:number; merge?:boolean; loop?:Turnaround };
  crossing?: boolean;
}
const paints = [0xc2c6c8, 0x365268, 0x9f4740, 0x1e2531, 0xe0dac7, 0x505358];


function onPhotoLine(route:ActivityRoute,x:number,z:number,margin:number) {
  const [a,b]=route.points, dx=b.x-a.x, dz=b.z-a.z;
  const u=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz),0,1);
  return Math.hypot(x-a.x-u*dx,z-a.z-u*dz)<margin;
}

// Same instanced vehicles and swept collision as the freeway, with urban decisions.
// Cars follow directed map links. Intersections connect the actual lane centres by a
// short, tangent-matched arc, so even a right-angle turn has a continuous pose.
export class LocalTraffic {
  private random = rng(714);
  private readonly drivers = new WeakMap<TrafficCar,Driver>();
  private id = 0;
  private seedAt = 0;
  private nextDecision = 0;
  private lastX = NaN;
  private lastZ = NaN;
  turns = 0;
  density = 0;
  private readonly shuttles:Shuttles;
  private readonly drives:Driveways;
  constructor(private readonly graph:StreetGraph) {
    this.shuttles=new Shuttles(graph);
    this.drives=new Driveways(graph,(car,road)=>this.plan(car,road));
  }

  private turnsFrom(path:Path, street:Link) {
    const node = path.id % 2 === 0 ? street.from : street.to;
    const h = path.heading(path.len);
    const choices = [];
    for (const edge of this.graph.nodes.get(node) ?? []) {
      if (edge === street || isVenueRoad(edge.label) || (edge.from !== node && !edge.twoWay)) continue;
      const p = edge.path(edge.from !== node), turn = p.heading(0)-h;
      const angle = Math.atan2(Math.sin(turn),Math.cos(turn));
      if (Math.abs(angle) > 2.2) continue; // no U-turn through opposing traffic
      // Through lanes can move several metres as a split opens. Interpolate
      // across about 30 m instead of a short intersection turn. At 15 m
      // before the junction the front bumper has cleared the stop line.
      const merge=street.width!==edge.width && Math.abs(angle)<.98 &&
        Math.cos(path.heading(Math.max(0,path.len-15))-p.heading(Math.min(15,p.len)))>.7;
      const radius = Math.abs(angle)>0.3 ? 7.8 : 3.2;
      const before=merge ? Math.min(15,path.len*.45) : Math.min(radius,path.len*.35);
      const end=merge ? Math.min(30-before,p.len*.45) : Math.min(radius,p.len*.35);
      choices.push({path:p,street:edge,lane:inLane(edge),begin:path.len-before,end,angle,merge});
    }
    choices.sort((a,b)=>Math.abs(a.angle)-Math.abs(b.angle));
    return choices;
  }

  // Search only the local chase. Each state is a directed path, so the same rules
  // for one-way links, turns and parking lots apply at every junction in the route.
  private target?: Path;
  private intercept(path:Path, choices:ReturnType<LocalTraffic['turnsFrom']>) {
    if (path === this.target || choices.length < 2) return choices[0];
    const queue = choices.map(turn=>({turn,first:turn}));
    const seen = new Set([path]);
    for (let i=0; i<queue.length && i<64; i++) {
      const {turn,first} = queue[i];
      if (turn.path === this.target) return first;
      if (seen.has(turn.path)) continue;
      seen.add(turn.path);
      for (const next of this.turnsFrom(turn.path,turn.street)) {
        if (!seen.has(next.path)) queue.push({turn:next,first});
      }
    }
    return choices[0]; // no legal intercept nearby, carry on straight
  }

  private plan(c:TrafficCar, street:Link) {
    const driver:Driver = { street, phaseHeading:approaches(this.graph,street).find(a=>a.path === c.path)?.phaseHeading };
    this.drivers.set(c,driver);
    const loop=this.graph.returns.get(c.path);
    if(loop){
      driver.phaseHeading=undefined;
      driver.turn={path:loop.target,street:loop.street,lane:loop.lane,begin:c.path.len,end:0,angle:Math.PI,loop};
      return;
    }
    const choices = this.turnsFrom(c.path,street);
    if (c.cls===SHUTTLE) {
      const next=choices[0]; // follow the through road, not random side streets
      if (next && this.shuttles.serves(next.path)) next.lane=next.path.lanes-1;
      driver.turn=next;
      return;
    }
    driver.turn = c.cop ? this.intercept(c.path,choices)
      : choices.length > 1 && this.random() < 0.35 ? choices[1] : choices[0];
  }

  pursue(c:TrafficCar, target:Path) {
    const driver = this.drivers.get(c);
    if (driver && this.target === target) return;
    this.target = target;
    // Commit to the lane arc for the final eight metres. transfer plans the next
    // turn against the latest destination once the car is out of the junction.
    if (!driver || (!driver.crossing && c.path.len-c.s > 8)) {
      this.plan(c,driver?.street ?? this.graph.links[Math.floor((-c.path.id-1)/2)]);
    }
  }

  private transfer(c:TrafficCar, driver:Driver) {
    const q = driver.turn;
    if (!q) return false;
    if (!driver.crossing) {
      if(q.loop) {
        c.path=q.loop; c.ps=c.s=Math.max(0,c.s-q.begin); c.pd=c.d=c.d-q.loop.start;
        driver.crossing=true; this.turns++;
        return true;
      }
      const a = c.path.at(q.begin,c.d), b = q.path.at(q.end,q.path.laneCenter(q.lane));
      const span=Math.hypot(b.x-a.x,b.z-a.z);
      const lead = q.merge ? span/3 : Math.min(3,0.25*span);
      if (lead > 0.15) {
        const Turn = c.cop || q.merge ? PatrolTurn : Path;
        const ctrl=new Float64Array([
          a.x,a.z,a.y, a.x+Math.sin(a.h)*lead,a.z+Math.cos(a.h)*lead,a.y+(b.y-a.y)/3,
          b.x-Math.sin(b.h)*lead,b.z-Math.cos(b.h)*lead,b.y+(a.y-b.y)/3, b.x,b.z,b.y,
        ]);
        // The path spline passes *through* its controls. Sample the actual
        // tangent cubic for a lateral shift, rather than joining its handles
        // with a diagonal that kinks both ends of the lane.
        if (q.merge) {
          const samples=new Float64Array(9*3);
          for(let i=0;i<=8;i++) {
            const t=i/8,u=1-t;
            for(let j=0;j<3;j++) samples[i*3+j]=u*u*u*ctrl[j]+3*u*u*t*ctrl[3+j]+3*u*t*t*ctrl[6+j]+t*t*t*ctrl[9+j];
          }
          c.path=new Turn(-1,'m',1,samples);
        } else c.path=new Turn(-1,'m',1,ctrl);
        c.ps = c.s = Math.max(0,c.s-q.begin); c.pd = c.d = 0; driver.crossing = true;
        if (Math.abs(q.angle)>0.65) this.turns++;
        return true;
      }
    }
    c.lane = c.to = c.from = q.lane;
    const residual = q.loop || q.merge ? c.s-c.path.len : 0;
    c.path = q.path; c.ps = c.s = q.end + residual; c.pd = c.d = c.path.laneCenter(q.lane);
    c.sig = 0; this.plan(c,q.street);
    return true;
  }

  private seed(cars:TrafficCar[], x:number,z:number, density:number, first:boolean, outing?:ActivityRoute) {
    const ids = new Set<Link>(), k = key(x,z);
    for (let i=-2;i<=2;i++) for (let j=-2;j<=2;j++) {
      for (const e of this.graph.cells.get(k+i+1000*j) ?? []) ids.add(e);
    }
    const roads = [...ids].filter(e=>!e.departure && e !== this.graph.entry && e.path().len>47 && !isVenueRoad(e.label));
    const limit = Math.min(32,Math.round(density*6.5));
    // Leave the challenge's seeded traffic and patrol unchanged.
    const free=!this.target && !cars.some(c=>c.cop);
    // Light traffic often has only three body types in view. Reserve one
    // for shuttles even before a stop enters range so the first pickup
    // cannot add a fourth batch. Keep the same number of occupied slots.
    const types=free ? (limit<20 ? 2 : 3) : 4;
    if (free && cars.length<limit) {
      const route=this.shuttles.dispatch(cars,x,z,first,limit);
      if (route) {
        const {path,s,d,v,lane,pt,road}=route;
        const bus:TrafficCar={cls:SHUTTLE,path,s,d,v,v0:11,lane,from:lane,to:lane,t:-1,
          sig:0,sigT:0,acc:0,ps:s,pd:d,spin:0,decide:0,hitT:0,stopT:0,color:new THREE.Color(0x16b9b3),
          side:1,touched:-99,id:++this.id,bold:false,...pt};
        cars.push(bus);
        this.plan(bus,road);
      }
    }
    for (let i=0;i<120 && roads.length && cars.length<limit;i++) {
      const road = roads[Math.floor(this.random()*roads.length)];
      const p = road.path(road.twoWay && this.random()>0.5), s = 12 + (p.len-37)*this.random();
      // A two-way local with one lane each way has no spare curb lane.
      const parked = (road.twoWay ? p.lanes/2 : p.lanes) >= 2 && this.random() < 0.23;
      const lane = parked ? p.lanes - 1 : inLane(road);
      const d = parked ? p.edgeR - 0.65 : p.laneCenter(lane);
      const pt = p.at(s,d), dist = Math.hypot(pt.x-x,pt.z-z);
      if (dist > 290 || dist < (first ? 22 : 150) || cars.some(o=>Math.hypot(o.x-pt.x,o.z-pt.z)<15)) continue;
      // Keep the photo lane open without removing existing parked cars.
      if (parked && outing?.kind==='photo' && onPhotoLine(outing,pt.x,pt.z,3)) continue;
      const v0 = parked ? 0 : (10 + 5*this.random());
      const car: TrafficCar = { cls:Math.floor(this.random()*types),path:p,s,d,v:v0*0.8,v0,lane,from:lane,to:lane,t:-1,
        sig:0,sigT:0,acc:0,ps:s,pd:d,spin:0,decide:0,hitT:0,stopT:0,color:new THREE.Color(paints[this.id%paints.length]),
        side:1,touched:-99,id:++this.id,bold:false,...pt };
      cars.push(car);
      if (!parked) this.plan(car,road);
      else if (free && !this.drives.plan(car,road,cars,x,z,first) && this.shuttles.serves(p)) cars.pop();
    }
  }

  // Don't dispatch unprotected left turns across a marked delivery
  // intersection or photo run. Two opposing lefts can deadlock a short
  // junction even after several lights. Pick a legal through movement
  // before commitment, keeping shuttles, patrols and all contacts intact.
  private activityTurns(cars:TrafficCar[], route:ActivityRoute) {
    for (const c of cars) {
      const d=this.drivers.get(c), left=c.path.len-c.s;
      if (left>55 || left<STOP || !d?.street.twoWay || d.crossing || c.cop || c.cls===SHUTTLE ||
          d.phaseHeading===undefined || !d.turn || d.turn.angle<=.65) continue;
      const end=c.path.n-1, x=c.path.xs[end], z=c.path.zs[end];
      if (route.kind==='photo' ? !onPhotoLine(route,x,z,12)
          : !route.points.some(p=>Math.hypot(p.x-x,p.z-z)<30)) continue;
      const straight=this.turnsFrom(c.path,d.street)[0];
      if (straight && Math.abs(straight.angle)<.35) { d.turn=straight; c.sig=0; }
    }
  }

  step(dt:number,time:number,cars:TrafficCar[],x:number,z:number,density:number,allowSeed=true,
       entering?:{psi:number;vx:number},outing?:ActivityRoute,playerHeading?:number) {
    // A light can change while a queue is still moving through the box.
    // Project actual travel (including a slide), independently of nose yaw.
    // Ignore stationary observers and discontinuous changes of the origin.
    const dx=x-this.lastX, dz=z-this.lastZ;
    this.lastX=x; this.lastZ=z;
    this.density=density;
    if (allowSeed && time >= this.seedAt) {
      this.seed(cars,x,z,density,this.seedAt === 0, outing);
      this.seedAt = time+0.85;
    }
    const decide = time >= this.nextDecision;
    if (decide && !entering && dt>0) {
      const speed=Math.hypot(dx,dz)/dt;
      if (speed>1 && speed<160) entering={psi:Math.atan2(dx,dz),vx:speed};
    }
    // A stopped car or one creeping out of a driveway can be broadside to
    // our lane. Use body yaw here: its direction of travel can be reversed.
    const waiting=decide && playerHeading!==undefined && dx*dx+dz*dz<=9*dt*dt;
    if (decide) this.nextDecision = time + 0.1;
    if (decide && outing && outing.kind!=='sprint') this.activityTurns(cars,outing);
    for (let i=cars.length-1;i>=0;i--) {
      const c = cars[i], driver = this.drivers.get(c);
      if (Math.abs(c.x-x)>330 || Math.abs(c.z-z)>330 || (!density && !c.cop)) { cars.splice(i,1); continue; }
      if (!driver) {
        if (!this.drives.step(c,cars,x,z,dt,time)) c.v=0; // parked
        continue;
      }
      const bus=c.cls===SHUTTLE;
      if (bus && c.stopT>0) c.stopT=Math.max(0,c.stopT-dt);
      c.ps = c.s; c.pd = c.d;
      const left = c.path.len - c.s;
      const far = driver.turn?.begin ?? c.path.len;
      if (decide) {
        let target = bus && !driver.crossing ? this.shuttles.speed(c) : c.v0;
        const limit = driver.street.speedLimit;
        if (limit && !c.cop) target=Math.min(target,limit*0.44704);
        const turn = driver.turn;
        if (turn?.loop && (driver.crossing || left<27)) target=Math.min(target,10);
        else if (turn && Math.abs(turn.angle)>0.45 && left < 27) {
          c.sig = -Math.sign(turn.angle);
          target = Math.min(target,6);
        }
        // 2.5 m between the car centre and its stop line. Once past, clear the box.
        const dist = left - STOP - 2.5;
        if (!driver.crossing && driver.phaseHeading !== undefined && dist > -0.6 && !canDrive(driver.phaseHeading,time)) {
          target = Math.min(target,Math.sqrt(7*Math.max(0,dist)),Math.max(0,dist*1.7));
        }
        const sn = Math.sin(c.h), cs = Math.cos(c.h);
        // Entrance spurs and late cross traffic must both yield
        // to a car already entering the ramp when both paths reach the
        // crossing together. Keep the normal brake limits and contacts.
        if (entering && entering.vx>1 && !c.cop) {
          const fx=Math.sin(entering.psi), fz=Math.cos(entering.psi);
          const cross=sn*fz-cs*fx;
          if (Math.abs(cross)>0.5) {
            const dx=x-c.x, dz=z-c.z;
            const ours=(dx*fz-dz*fx)/cross, theirs=(dx*cs-dz*sn)/cross;
            const eta=theirs/entering.vx;
            if (ours>2 && ours<40 && theirs>-5 && eta<3 &&
                eta<ours/Math.max(1,c.v)+0.9 && ours/c.v0<eta+1.4)
              target=Math.min(target,Math.sqrt(7*Math.max(0,ours-6.5)));
          }
        }
        for (let j=-1;j<cars.length;j++) {
          const o = cars[j];
          if (o === c) continue;
          const dx = (o ? o.x : x)-c.x, dz = (o ? o.z : z)-c.z;
          const gap = sn*dx + cs*dz - (bus || o?.cls===SHUTTLE ? 7.5 : 6);
          if (gap < -4 || gap > (c.cop ? 65 : 27)) continue;
          const lateral=Math.abs(cs*dx-sn*dz);
          if (!o && waiting && !c.cop) {
            // Project the player's corners onto the lane normal. A parallel
            // car in the next lane still leaves room for us to pass.
            const yaw=playerHeading-c.h;
            const reach=SPEC.halfL*Math.abs(Math.sin(yaw))+SPEC.halfW*Math.abs(Math.cos(yaw));
            if (lateral>reach+(bus ? 1.35 : 1.05)) continue;
            target=Math.min(target,Math.sqrt(8*Math.max(0,gap)));
          } else if (lateral>2) continue;
          // Leave enough room to brake behind a stopped driver even at the
          // patrol's higher cruise speed. Follow the same signals as local cars.
          if (c.cop) target = Math.min(target,Math.sqrt(9*Math.max(0,gap)));
          target = Math.min(target,Math.max(0,gap*0.82));
        }
        c.acc = clamp((target-c.v)*4,-6.5,2.2);
      }
      c.v = Math.max(0,c.v+c.acc*dt); c.s += c.v*dt; c.spin += c.v*dt/(bus?0.37:0.34);
      const line = c.path.len-STOP-2.5;
      if (!driver.crossing && driver.phaseHeading !== undefined && c.ps <= line && c.s > line && !canDrive(driver.phaseHeading,time)) {
        c.s = line; c.v = 0;
      }
      if (c.s >= (driver.crossing ? c.path.len : far) && !this.transfer(c,driver)) { cars.splice(i,1); continue; }
      if (driver.crossing && driver.turn?.loop) c.d*=clamp(1-c.v*dt/Math.max(2,18-c.s),0,1);
      if (bus && !driver.crossing) this.shuttles.pullIn(c);
      // Enter the bulb at the true end of a partial Path sample.
      let station=c.s;
      // Clipped streets shorter than one step already sample their exact length.
      if (driver.turn?.loop && !driver.crossing && c.path.len>=STEP) {
        const a=(c.path.n-2)*STEP;
        if (station>a && c.path.len>a) station=a+STEP*(station-a)/(c.path.len-a);
      }
      const pt = c.path.at(station,c.d);
      c.h = pt.h; c.x = pt.x; c.z = pt.z; c.y = pt.y;
      if (bus && c.s>c.ps) c.h-=Math.atan((c.d-c.pd)/(c.s-c.ps));
    }
  }
}
