import { rampOnly } from '../streets-open';
import { travelLane as inLane, type Turnaround } from './Turnaround';
import { isVenueRoad } from '../venue-names';
import * as THREE from 'three';
import { Path, STEP, type RoadPoint } from '../world/Path';
import { SPEC } from '../vehicle/Physics';
import { homeward, type TrafficCar } from '../traffic/Traffic';
import { rng, clamp } from '../util';
import { StreetGraph, Link, key } from './StreetGraph';
import { stopBack, approaches, canDrive, stubPhase } from './Signals';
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

export interface Choice { path:Path; street:Link; lane:number; begin:number; end:number; angle:number }
/** what Cops & Robbers' computer Robber runs from (LocalTraffic.flee): the player's position, the arena and the cash
 * drop; `straight` junctions left on which it takes the straight way (the mercy rule). Mutated in place each tick. */
export interface FleeFrom { x:number; z:number; ring:{x:number; z:number; r:number}; drop:{x:number; z:number}|null; straight:number }
const endOf = (p:Path) => { const i=p.n-1; return {x:p.xs[i], z:p.zs[i]}; };

interface Driver {
  street: Link;
  phaseHeading?: number;
  turn?: { path:Path; street:Link; lane:number; begin:number; end:number; angle:number; merge?:boolean; loop?:Turnaround };
  crossing?: boolean;
  aim?: Path;                       // (a patrol unit) the road it was last planned toward: each unit has its own
  /** nose to nose with you: seconds of it, and what the driver does about it (LocalTraffic.giveWay) */
  wait?: number;
  /** asked by the car ahead, which is backing off you, for a little room: seconds left of it */
  backT?: number; backOk?: boolean;
  give?: { back:boolean; hold?:boolean; moved:number; want:number; stuck:number; t:number };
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
  private readonly playerOnLane = {s:0,d:0};
  private id = 0;
  private seedAt = 0;
  private nextDecision = 0;
  private lastX = NaN;
  private lastZ = NaN;
  turns = 0;
  density = 0;
  /** (tests/cops-robbers-play.mjs: its stand-in for the player may turn round at a junction, as a player can) */
  uTurns = false;
  private readonly shuttles:Shuttles;
  private readonly drives:Driveways;
  constructor(private readonly graph:StreetGraph) {
    this.shuttles=new Shuttles(graph);
    this.drives=new Driveways(graph,(car,road)=>this.plan(car,road));
  }

  /** the legal ways on from the end of `path` (no venue roads, no U-turn through opposing traffic), straightest first */
  turnsFrom(path:Path, street:Link):Choice[] {
    const node = path.id % 2 === 0 ? street.from : street.to;
    const h = path.heading(path.len);
    const choices = [];
    for (const edge of this.graph.nodes.get(node) ?? []) {
      if ((edge === street && !(this.uTurns && edge.twoWay)) || isVenueRoad(edge.label) || edge.closed || rampOnly(edge.id) || (edge.from !== node && !edge.twoWay)) continue;
      const p = edge.path(edge.from !== node), turn = p.heading(0)-h;
      const angle = Math.atan2(Math.sin(turn),Math.cos(turn));
      if (Math.abs(angle) > 2.2 && !this.uTurns) continue; // no U-turn through opposing traffic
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
    const driver:Driver = { street, phaseHeading:approaches(this.graph,street).find(a=>a.path === c.path)?.phaseHeading ?? stubPhase(this.graph,street,c.path) };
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
    const choose = this.choosers.get(c);
    driver.turn = choose ? choose(choices) ?? choices[0] : c.cop ? this.intercept(c.path,choices)
      : choices.length > 1 && this.random() < 0.35 ? choices[1] : choices[0];
    // Follow the same through lane instead of funneling the whole avenue
    // into a single file at every green light. Count out from the centre line.
    const turn=driver.turn;
    if (!choose && !c.cop && turn && street.boulevard && turn.street.boulevard &&
        street.twoWay===turn.street.twoWay && Math.abs(turn.angle)<.4) {
      const first=street.twoWay ? street.lanes/2 : 0;
      const next=turn.street.twoWay ? turn.path.lanes/2 : 0;
      turn.lane=clamp(next+c.lane-first,next,turn.path.lanes-1);
    }
  }

  // Cops & Robbers (copsRobbers.ts, TagBot.ts). A car whose junctions are chosen by a rule of its own, and the one car
  // that drives into the player rather than queueing behind (the computer Cop must be able to touch your bumper).
  private readonly choosers = new WeakMap<TrafficCar,(choices:Choice[])=>Choice|undefined>();
  chaser?: TrafficCar;
  /** the one car that goes round queued traffic (Cops & Robbers' computer car, in either role) */
  passer?: TrafficCar;
  private passT = 0;
  /** the passer may go through a red (the computer Robber with the Cop within 20 m: a getaway) */
  runReds = false;
  /** a round over: no chase target, no chaser (the seeding's free-roam rules come back) */
  release() { this.target = undefined; this.chaser = this.passer = undefined; this.runReds = false; }
  /** choose `c`'s turns with `fn` (null: back to the ordinary rule); replans the next junction unless committed */
  steerBy(c:TrafficCar, fn:((choices:Choice[])=>Choice|undefined)|null) {
    if (fn) this.choosers.set(c,fn); else this.choosers.delete(c);
    const driver=this.drivers.get(c);
    if (!driver || (!driver.crossing && c.path.len-c.s > 8)) this.plan(c,driver?.street ?? this.graph.links[Math.floor((-c.path.id-1)/2)]);
  }
  /** Cops & Robbers' computer Cop: the street chase's intercept search toward `to.path`, and where that finds no way
   * within its 64 states, the way whose end (two links on) is nearest the player, so it never wanders off */
  hunt(c:TrafficCar, to:{x:number; z:number; path?:Path}) {
    this.steerBy(c, (choices) => {
      if (choices.length < 2) return choices[0];
      if (to.path) {
        const queue = choices.map(turn=>({turn,first:turn})), seen = new Set<Path>();
        for (let i=0; i<queue.length && i<64; i++) {
          const {turn,first} = queue[i];
          if (turn.path === to.path) return first;
          if (seen.has(turn.path)) continue;
          seen.add(turn.path);
          for (const next of this.turnsFrom(turn.path,turn.street)) if (!seen.has(next.path)) queue.push({turn:next,first});
        }
      }
      let best = choices[0], top = Infinity;
      for (const q of choices) {
        const e=endOf(q.path);
        let d = Math.hypot(e.x-to.x,e.z-to.z);
        for (const n of this.turnsFrom(q.path,q.street)) { const f=endOf(n.path); d = Math.min(d, Math.hypot(f.x-to.x,f.z-to.z)); }
        if (d < top) { top = d; best = q; }
      }
      return best;
    });
  }
  /** the computer Robber: at each junction the way that ends furthest from `from` two links on, inside the arena, with
   * a small pull to the cash drop and some noise (so it is not predictable); straight while `from.straight` > 0 */
  flee(c:TrafficCar, from:FleeFrom) { this.steerBy(c, (choices) => this.fleeChoice(choices,from)); }
  fleeChoice(choices:Choice[], from:FleeFrom, noise=this.random) {
    if (!choices.length) return undefined;
    if (from.straight > 0 && Math.abs(choices[0].angle) < 0.35) { from.straight--; return choices[0]; }
    const {ring} = from;
    // a road that leaves the arena anywhere along it costs the bag (copsRobbers.ts: 3 s out hands it over)
    const out = (p:Path) => { for (let i=0;i<p.n;i+=3) if (Math.hypot(p.xs[i]-ring.x,p.zs[i]-ring.z) > ring.r-15) return true;
      const e=endOf(p); return Math.hypot(e.x-ring.x,e.z-ring.z) > ring.r-15; };
    const value = (p:Path) => {
      const e=endOf(p), d=Math.hypot(e.x-from.x,e.z-from.z);
      return d - (out(p) ? 600 : 0);
    };
    // the best that can be reached two junctions on (a long road with no side street can still lead out)
    const reach = (q:Choice, depth:number):number => {
      let top = -Infinity;
      for (const n of this.turnsFrom(q.path,q.street)) top = Math.max(top, depth > 1 ? Math.max(value(n.path), reach(n,depth-1)) : value(n.path));
      return top === -Infinity ? value(q.path) - 150 : top;          // a dead end: only its turnaround back
    };
    let best = choices[0], top = -Infinity;
    // with the Cop well back (over 80 m) it goes for the cash drop; close, it mostly runs
    const p0 = choices[0].path, pull = Math.hypot(p0.xs[0]-from.x,p0.zs[0]-from.z) > 80 ? 0.9 : 0.2;
    for (const q of choices) {
      const ahead = reach(q,2);
      const e=endOf(q.path);
      const score = 0.5*value(q.path) + 0.5*ahead
        - (from.drop ? pull*Math.hypot(e.x-from.drop.x,e.z-from.drop.z) : 0) + 40*noise();
      if (score > top) { top = score; best = q; }
    }
    return best;
  }

  pursue(c:TrafficCar, target:Path) {
    const driver = this.drivers.get(c);
    if (driver && driver.aim === target) { this.target = target; return; }
    this.target = target;
    // Commit to the lane arc for the final eight metres. transfer plans the next
    // turn against the latest destination once the car is out of the junction.
    if (!driver || (!driver.crossing && c.path.len-c.s > 8)) {
      this.plan(c,driver?.street ?? this.graph.links[Math.floor((-c.path.id-1)/2)]);
      this.drivers.get(c)!.aim = target;
    }
  }

  private transfer(c:TrafficCar, driver:Driver) {
    const q = driver.turn;
    if (!q) return false;
    if (!driver.crossing) {
      if(q.loop) {
        if (driver.give) driver.give.want-=q.loop.start;
        c.path=q.loop; c.ps=c.s=Math.max(0,c.s-q.begin); c.pd=c.d=c.d-q.loop.start;
        driver.crossing=true; this.turns++;
        return true;
      }
      const a = c.path.at(q.begin,c.d), b = q.path.at(q.end,q.path.laneCenter(q.lane));
      const span=Math.hypot(b.x-a.x,b.z-a.z);
      const lead = q.merge ? span/3 : Math.min(3,0.25*span);
      if (lead > 0.15) {
        const Turn = c.cop || q.merge ? PatrolTurn : Path;
        if (driver.give) driver.give.want-=c.d;            // (the arc starts from where it stands)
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
        c.leanBy = 0;                                                 // (the arc ends in the lane's middle)
        c.ps = c.s = Math.max(0,c.s-q.begin); c.pd = c.d = 0; driver.crossing = true;
        if (Math.abs(q.angle)>0.65) this.turns++;
        return true;
      }
    }
    const was = driver.crossing ? 0 : c.path.laneCenter(c.lane);
    c.lane = c.to = c.from = q.lane;
    const residual = q.loop || q.merge ? c.s-c.path.len : 0;
    c.leanBy = 0;
    // (a car shoved off its line stays where it stands, on the new road's own width, and drifts back)
    const mid = q.path.laneCenter(q.lane), aside = c.off ? clamp(mid+c.d-was,q.path.paveL+1,q.path.paveR-1)-mid : 0;
    c.path = q.path; c.ps = c.s = q.end + residual; c.pd = c.d = mid + aside;
    c.sig = 0; this.plan(c,q.street);
    return true;
  }

  // The jets' low pass (Pursuit, 2026-12-21; src/game/pursuit/Street.ts): for `secs` the street's own traffic pulls `pull` m
  // toward its curb where nothing is parked and you are not beside it, slows, and goes back to its line after.
  private partT = 0; private partPull = 0;
  part(secs:number, pull:number) { this.partT = secs; this.partPull = pull; }
  private lean(c:TrafficCar, cars:TrafficCar[], x:number, z:number, dt:number) {
    const off = c.leanBy ?? 0, want = this.partT > 0 ? this.partPull : 0;
    if (want === off) return;
    for (let j=-1;j<cars.length;j++) {
      const o = cars[j]; if (o === c || (want < off && j >= 0)) continue;
      if (Math.hypot((o ? o.x : x)-c.x,(o ? o.z : z)-c.z) < (o ? 9 : 7)) return;
    }
    const step = clamp(want-off,-1.2*dt,1.2*dt);
    c.leanBy = off+step; c.d += step;
  }

  private seed(cars:TrafficCar[], x:number,z:number, density:number, first:boolean, outing?:ActivityRoute) {
    const ids = new Set<Link>(), k = key(x,z);
    for (let i=-2;i<=2;i++) for (let j=-2;j<=2;j++) {
      for (const e of this.graph.cells.get(k+i+1000*j) ?? []) ids.add(e);
    }
    const roads = [...ids].filter(e=>!e.departure && e !== this.graph.entry && !e.closed && !rampOnly(e.id) && e.path().len>47 && !isVenueRoad(e.label));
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
      const firstLane=road.twoWay ? p.lanes/2 : 0, count=p.lanes-firstLane;
      // Leave the extra lane usable on small streets. Vary the moving lane
      // without advancing the random stream used for routes and car models.
      const parked = count >= (road.boulevard ? 3 : 2) && this.random() < 0.23;
      const lane = parked ? p.lanes-1 : road.boulevard ? firstLane + (this.id%Math.max(2,count-1)) : inLane(road);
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
      if (left>55 || left<stopBack(c.path) || !d?.street.twoWay || d.crossing || c.cop || c.cls===SHUTTLE ||
          d.phaseHeading===undefined || !d.turn || d.turn.angle<=.65) continue;
      const end=c.path.n-1, x=c.path.xs[end], z=c.path.zs[end];
      if (route.kind==='photo' ? !onPhotoLine(route,x,z,12)
          : !route.points.some(p=>Math.hypot(p.x-x,p.z-z)<30)) continue;
      const straight=this.turnsFrom(c.path,d.street)[0];
      if (straight && Math.abs(straight.angle)<.35) { d.turn=straight; c.sig=0; }
    }
  }

  // Room for `c` to back up a little: none with a car close behind, but that one is asked to back up too (and asks the next).
  private roomBehind(c:TrafficCar, cars:TrafficCar[], sn:number, cs:number) {
    let room=c.s>1;
    for (const o of cars) {
      if (o===c) continue;
      const ox=o.x-c.x, oz=o.z-c.z, behind=-(sn*ox+cs*oz)-(c.cls===SHUTTLE ? 1.6 : 0)-(o.cls===SHUTTLE ? 1.6 : 0);
      if (behind<=0 || behind>=6.2 || Math.abs(oz*sn-ox*cs)>=2) continue;
      room=false;
      const d=this.drivers.get(o);
      if (d && !d.give && !o.cop && o!==this.passer && o!==this.chaser && sn*Math.sin(o.h)+cs*Math.cos(o.h)>0.5) d.backT=0.25;
    }
    return room;
  }
  private sideOf(c:TrafficCar, driver:Driver, cars:TrafficCar[], across:number, wide:number, sn:number, cs:number) {
    // the side of you with room: the smaller move, the oncoming lanes last, never into another car
    const p=c.path, lo=driver.crossing ? -4 : p.edgeL+1, hi=driver.crossing ? 4 : p.paveR-1;
    const mid=driver.street.twoWay && !driver.crossing ? p.laneCenter(inLane(driver.street))-1.9 : -Infinity;
    let top=100, best:number|undefined;
    for (const side of [wide+1.7,-wide-1.7]) {
      const want=c.d+across+side;
      if (want<lo || want>hi) continue;
      let cost=Math.abs(want-c.d)+(want<mid ? 4 : 0);
      for (const o of cars) {
        if (o===c) continue;
        const ox=o.x-c.x, oz=o.z-c.z, on=sn*ox+cs*oz;
        if (on>-6 && on<(want<mid ? 26 : 15) && Math.abs(c.d+oz*sn-ox*cs-want)<2.1) cost+=200;
      }
      if (cost<top) { top=cost; best=want; }
    }
    return best;
  }
  // Nose to nose with you, a driver used to wait for ever for you to go (2026-12-22, the owner's stuck car). After two
  // seconds it backs off as far as the car behind it allows, then goes round you on the side with room, a few times over
  // if it takes that. Asked each tenth of a second; returns the pace it may go forward at.
  private giveWay(c:TrafficCar, driver:Driver, cars:TrafficCar[], x:number, z:number, you:{psi:number;vx:number}, target:number) {
    const sn=Math.sin(c.path.heading(c.s)), cs=Math.cos(c.path.heading(c.s)), dx=x-c.x, dz=z-c.z;
    const ahead=sn*dx+cs*dz, long=c.cls===SHUTTLE ? 1.6 : 0;
    // (across the road you both stand on, not a straight line from its nose: on a bend that came out half a metre short,
    // and it drove up to your bumper and backed off again for ever)
    const at=driver.crossing ? undefined : c.path.project(x,z,c.s), across=at && at.s>0 && at.s<c.path.len ? at.d-c.d : dz*sn-dx*cs;
    // (how much of the road you take up, across it and along it: you may stand at an angle)
    const co=Math.abs(sn*Math.sin(you.psi)+cs*Math.cos(you.psi)), si=Math.sqrt(1-Math.min(1,co*co)), wide=2.3*si+co, deep=2.3*co+si;
    const met=ahead>0 && ahead<9+long && Math.abs(across)<wide+1.2 && sn*Math.sin(you.psi)+cs*Math.cos(you.psi)<-0.2 && Math.abs(you.vx)<1.7;
    let g=driver.give;
    if (c.pinTo) { driver.give=undefined; driver.wait=0; return 0; }     // (you are pushing it aside: Traffic.shove)
    if (!g) {
      driver.wait = met && c.v<0.3 ? (driver.wait ?? 0)+0.1 : 0;
      if (driver.wait<2) return target;
      g=driver.give={back:true,moved:0,want:c.d,stuck:0,t:0}; driver.wait=0;
    }
    g.t+=0.1;
    if (ahead<-5 || ahead>25 || g.t>30) { driver.give=undefined; c.off=true; c.leanBy=0; c.sig=0; return target; }
    if (g.back) {
      g.stuck+=0.1;
      const room=this.roomBehind(c,cars,sn,cs);
      if ((room || g.stuck<3) && ahead<9.5+long && g.moved<6) {
        g.hold=!room;
        if (g.moved>1 && ahead<5.8+long) g.want=this.sideOf(c,driver,cars,across,wide,sn,cs) ?? g.want;      // (you follow it: it backs to the side)
        return 0;
      }
      const want=this.sideOf(c,driver,cars,across,wide,sn,cs);
      if (want===undefined) { driver.give=undefined; return target; }       // (nowhere yet: it waits, and looks again)
      g.want=want; g.back=false; g.stuck=0; c.sig=g.want>c.d ? 1 : -1;
    }
    // (held again before it is round: back once more, from the place it has won)
    g.stuck=met && c.v<0.15 ? g.stuck+0.1 : 0;
    if (g.stuck>1) { g.back=true; g.moved=0; g.stuck=0; g.want=c.d; }
    return Math.min(target, 2.5, Math.abs(across)<wide+1.2 && ahead>-2 ? Math.max(0,(ahead-deep-2.6-long)*0.9) : 2.5);
  }
  private giving(c:TrafficCar, g:NonNullable<Driver['give']>, dt:number) {
    c.off=true; c.leanBy=0;
    if (g.back) { const m=g.hold ? 0 : Math.min(c.s,1.2*dt); c.v=0; c.s-=m; g.moved+=m; c.spin-=m/0.34; c.d+=clamp(g.want-c.d,-0.6*m,0.6*m); }
    else c.d+=clamp(g.want-c.d,-0.6*c.v*dt,0.6*c.v*dt);
  }

  step(dt:number,time:number,cars:TrafficCar[],x:number,z:number,density:number,allowSeed=true,
       entering?:{psi:number;vx:number},outing?:ActivityRoute,you?:{psi:number;vx:number}) {
    // A light can change while a queue is still moving through the box.
    // Project actual travel (including a slide), independently of nose yaw.
    // Ignore stationary observers and discontinuous changes of the origin.
    const dx=x-this.lastX, dz=z-this.lastZ;
    this.lastX=x; this.lastZ=z;
    this.density=density;
    if (this.partT > 0) this.partT = Math.max(0,this.partT-dt);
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
    const waiting=decide && you && dx*dx+dz*dz<=9*dt*dt;
    if (decide) this.nextDecision = time + 0.1;
    if (decide && outing && outing.kind!=='sprint') this.activityTurns(cars,outing);
    for (let i=cars.length-1;i>=0;i--) {
      const c = cars[i], driver = this.drivers.get(c);
      if (Math.abs(c.x-x)>330 || Math.abs(c.z-z)>330 || (!density && !c.cop)) { cars.splice(i,1); continue; }
      if (!driver) {
        c.ps=c.s; c.pd=c.d;                                 // (parked, yet it can be pushed)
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
        if (limit && !c.cop && c !== this.passer) target=Math.min(target,limit*0.44704);   // (a Cops & Robbers car keeps its chase pace)
        if (this.partT > 0 && !c.cop) target *= 0.45;
        const turn = driver.turn;
        if (turn?.loop && (driver.crossing || left<27)) target=Math.min(target,c === this.passer ? 12 : 10);
        else if (turn && Math.abs(turn.angle)>0.45 && left < 27) {
          c.sig = -Math.sign(turn.angle);
          target = Math.min(target,c === this.chaser ? 11 : c === this.passer ? 8.5 : 6);   // (Cops & Robbers' car takes corners a little quicker, its Cop quicker still)
        }
        // 2.5 m between the car centre and its stop line. Once past, clear the box.
        const dist = left - stopBack(c.path) - 2.5;
        const reds = c === this.passer && this.runReds;   // (Cops & Robbers' getaway car with the Cop on it)
        if (!driver.crossing && driver.phaseHeading !== undefined && dist > -0.6 && !canDrive(driver.phaseHeading,time) && !reds) {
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
          if (o === c || (!o && (c === this.chaser || driver.give && !driver.give.back))) continue;
          const dx = (o ? o.x : x)-c.x, dz = (o ? o.z : z)-c.z;
          const spacing = bus || o?.cls===SHUTTLE ? 7.5 : 6;
          const gap = sn*dx + cs*dz - spacing;
          if (gap < -4 || gap > (c.cop ? 65 : 27)) continue;
          const lateral=Math.abs(cs*dx-sn*dz);
          // On a curved boulevard a player stopped at the light can be
          // outside our current sight line but inside the lane ahead.
          if (!o && driver.street.boulevard && !driver.crossing && !c.cop && gap>0) {
            const q=c.path.project(x,z,c.s+gap+spacing,this.playerOnLane);
            if(q.s>c.s && q.s<=c.path.len && Math.abs(q.d-c.d)<(bus ? 2.4 : 2.1))
              target=Math.min(target,Math.sqrt(7*Math.max(0,q.s-c.s-spacing)));
          }
          if (!o && waiting && !c.cop) {
            // Project the player's corners onto the lane normal. A parallel
            // car in the next lane still leaves room for us to pass.
            const yaw=you.psi-c.h;
            const reach=SPEC.halfL*Math.abs(Math.sin(yaw))+SPEC.halfW*Math.abs(Math.cos(yaw));
            if (lateral>reach+(bus ? 1.35 : 1.05)) continue;
            target=Math.min(target,Math.sqrt(8*Math.max(0,gap)));
          } else if (lateral>2) {
            // Stagger neighbours on the same carriageway. Only the trailing
            // driver yields and only to moving cars, never to parked cars.
            if (driver.street.boulevard && !bus && !c.cop && o && o.path===c.path &&
                o.v>1 && lateral<4.6 && gap<8 && c!==this.passer)
              target=Math.min(target,o.v*(.78+.22*Math.max(0,gap)/8));
            continue;
          }
          // Leave enough room to brake behind a stopped driver even at the
          // patrol's higher cruise speed. Follow the same signals as local cars.
          if (c.cop) target = Math.min(target,Math.sqrt(9*Math.max(0,gap)));
          target = Math.min(target,Math.max(0,gap*0.82));
          // Cops & Robbers' car goes round a slow or queued car (into the next lane, the oncoming one if that is all
          // there is) rather than wait behind it for the round
          if (o && c === this.passer && gap < 30 && o.v < 4 && !driver.crossing) this.passT = time + 2.5;
        }
        if (you && !c.cop && c !== this.chaser && c !== this.passer) target = this.giveWay(c,driver,cars,x,z,you,target);
        c.acc = clamp((target-c.v)*4,-6.5,c === this.chaser ? 3.6 : 2.2);   // (the computer Cop pulls away from a junction harder)
      }
      c.v = Math.max(0,c.v+c.acc*dt); c.s += c.v*dt; c.spin += c.v*dt/(bus?0.37:0.34);
      if (!c.cop && !bus && !driver.crossing && !c.off && !driver.give && !driver.backT && (c.leanBy || this.partT > 0)) this.lean(c,cars,x,z,dt);
      if (driver.give) this.giving(c,driver.give,dt);
      else if (driver.backT) {
        driver.backT=Math.max(0,driver.backT-dt);
        if (decide) driver.backOk=this.roomBehind(c,cars,Math.sin(c.h),Math.cos(c.h));
        c.v=0;
        if (driver.backOk) { const m=Math.min(c.s,1.2*dt); c.s-=m; c.spin-=m/0.34; }
      }
      else if (c.off && !driver.crossing && !c.pin && Math.hypot(x-c.x,z-c.z)>9) {
        let to=c.path.laneCenter(c.lane);
        if (bus) { const d=c.d; c.d=to; this.shuttles.pullIn(c); to=c.d; c.d=d; }
        homeward(c,dt,to);
      }     // (not back into you)
      if (c === this.passer && !driver.crossing) {
        const home = c.path.laneCenter(c.lane), side = c.lane > 0 ? c.lane-1 : c.lane+1;
        let want = time < this.passT && side < c.path.lanes ? c.path.laneCenter(side) : home;
        // the computer Cop close behind the player: it moves across to the player's line to touch them (a car two lanes
        // over would run alongside at 7 m for ever); never past the outermost lanes of its side
        if (c === this.chaser && Math.hypot(x-c.x,z-c.z) < 35) {
          const lo = Math.min(c.path.laneCenter(0),c.path.laneCenter(c.path.lanes-1)), hi = Math.max(c.path.laneCenter(0),c.path.laneCenter(c.path.lanes-1));
          const a = c.path.at(c.s,lo), b = c.path.at(c.s,hi), ta = Math.hypot(x-a.x,z-a.z), tb = Math.hypot(x-b.x,z-b.z);
          // (the player's lateral place, from the two edges' distances; clamped to the lanes)
          const w = Math.hypot(a.x-b.x,a.z-b.z) || 1, f = clamp(0.5 + (ta*ta - tb*tb)/(2*w*w),0,1);
          want = lo + (hi-lo)*f;
        }
        c.pd = c.d; c.d += clamp(want-c.d,-3*dt,3*dt);
      }
      const line = c.path.len-stopBack(c.path)-2.5;
      if (!driver.crossing && driver.phaseHeading !== undefined && c.ps <= line && c.s > line && !canDrive(driver.phaseHeading,time) && !(c === this.passer && this.runReds)) {
        c.s = line; c.v = 0;
      }
      if (c.s >= (driver.crossing ? c.path.len : far) && !this.transfer(c,driver)) { cars.splice(i,1); continue; }
      if (driver.crossing && driver.turn?.loop) c.d*=clamp(1-c.v*dt/Math.max(2,18-c.s),0,1);
      if (bus && !driver.crossing && !c.off) this.shuttles.pullIn(c);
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
