import { LOT_START } from '../../onfoot/lot57/coords';
import type { Network } from '../world/Network';
import type { Path } from '../world/Path';
import type { Venue } from '../venues';
import type { Link, StreetGraph } from './StreetGraph';
import { BAR_AISLE, BAR_ROAD, LOT57_ROAD, shownRoad } from '../venue-names';

// A destination is a chain of actual directed street paths followed by
// either a driveway or a measured cut onto a freeway path. Don't put local
// turns into Path.out: those hand-offs also drive the freeway autopilot.
interface Leg { path:Path; end:number }
interface Goal { s:number; entrance?:Link; beyond:number; cost:number }
interface Visit { road:Link; reverse:boolean; cost:number; prev?:Visit }

const streetName=(name:string)=>name==='Anaheim' ? 'Local street' : shownRoad(name)
  .replace(/^(North|East|South|West) /,'')
  .replace(/ Boulevard$/,' Blvd').replace(/ Avenue$/,' Ave').replace(/ Street$/,' St')
  .replace(/ Road$/,' Rd').replace(/ Drive$/,' Dr').replace(/ Parkway$/,' Pkwy');

export class StreetDirections {
  private readonly goals=new Map<number,Goal[]>();
  readonly legs:Leg[]=[];
  readonly label:string;
  private beyond=0;

  constructor(private graph:StreetGraph,net:Network,readonly target:Path|Venue) {
    if ('exits' in target) {
      this.label=target.name;
      const lot=target.id==='lot57';
      const {x,z}=lot ? LOT_START : BAR_AISLE;
      // End on the venue street inside the existing Park prompt. A
      // parallel road within the same radius isn't an arrival.
      for(const road of graph.near(x,z)) {
        if(road.label!==(lot ? LOT57_ROAD : BAR_ROAD)) continue;
        for(const reverse of road.twoWay ? [false,true] : [false]) {
          const p=road.path(reverse),s=p.project(x,z,p.len/2).s;
          // The court has several parallel aisles. End beside the reserved bay.
          const at=p.sample(s);
          if(s>=0 && s<=p.len && Math.hypot(x-at.x,z-at.z)<2) this.add(p,{s,beyond:0,cost:0});
        }
      }
      return;
    }
    this.label=target.label;
    // One backwards reachability pass avoids repeatedly searching the
    // whole freeway network for directions with no mapped street link.
    const reached=new Map<Path,number>(), todo=[{to:target,toS:target.len}];
    while(todo.length) {
      const {to,toS}=todo.pop()!;
      if((reached.get(to)??-1)>=toS) continue;
      reached.set(to,toS);
      for(const j of to.inc) if(j.s<=toS+1) todo.push(j);
    }
    // Do this once per destination, never during a missed-turn replan.
    for(const entrance of graph.ramps) {
      if(entrance.closed) continue;
      const {ramp,station,rampStation}=entrance.departure!;
      if((reached.get(ramp)??-1)<rampStation-1) continue;
      const chain=net.route(ramp,rampStation,target);
      if(!chain) continue;
      let from=rampStation,beyond=0;
      for(const j of chain) { beyond+=Math.max(0,j.s-from); from=j.toS; }
      // Prefer a direct ramp. A metre on the freeway takes less time
      // than a metre along a signal-controlled street.
      const cost=station+beyond*0.45+(chain.find(j=>j.to.main)?.to===target ? 0 : 1200);
      this.add(entrance.path(),{s:station,beyond,cost:cost-station});
      const [, ,x,z]=entrance.data;
      // Twelve mouths are control points inside a chained street. Match
      // exact decimetres, never a nearest road on a different carriageway.
      for(const road of graph.near(x/10,z/10)) {
        if(road.departure || road.closed) continue;
        const d=road.data;
        for(let i=2;i<d.length;i+=2) if(d[i]===x && d[i+1]===z) {
          for(const reverse of road.twoWay ? [false,true] : [false]) {
            const p=road.path(reverse),s=p.ctrlS[reverse ? (d.length-i-2)/2 : i/2-1];
            if(s<1 || Math.cos(p.heading(s-3)-entrance.path().heading(9))< -0.75) continue;
            this.add(p,{s,entrance,beyond,cost});
          }
        }
      }
    }
  }

  private add(p:Path,goal:Goal) {
    if(!this.goals.has(p.id)) this.goals.set(p.id,[]);
    this.goals.get(p.id)!.push(goal);
  }

  // Dijkstra over directed links. Score unexplored edges from the short
  // coordinate lists so choosing a destination doesn't build Path buffers
  // for every block of the district. Only the chosen route needs splines.
  plan(path:Path,s:number) {
    this.legs.length=0;
    if(!this.goals.size) return false;
    const first:Visit={road:this.graph.links[(-path.id-1)>>1],reverse:path.id%2===0,cost:-s};
    const open=[first], seen=new Set<number>();
    let best=Infinity, last:Visit|undefined, end:Goal|undefined;
    while(open.length) {
      let at=0;
      for(let i=1;i<open.length;i++) if(open[i].cost<open[at].cost) at=i;
      const step=open.splice(at,1)[0], {road,reverse,cost}=step;
      if(cost>=best) break;
      const id=-road.id*2-(reverse ? 2 : 1);
      // Allow a loop back to a missed mid-block ramp behind the driver.
      if(seen.has(id)) continue;
      if(step!==first) seen.add(id);
      for(const goal of this.goals.get(id)??[]) {
        if(step===first && goal.s<s-6 && !road.departure) continue;
        const score=cost+goal.s+goal.cost;
        if(score<best) { best=score; last=step; end=goal; }
      }
      if(road.departure) continue;
      const node=reverse ? road.from : road.to, d=road.data;
      let distance=0;
      if(step===first) distance=path.len;
      else for(let i=4;i<d.length;i+=2) distance+=Math.hypot(d[i]-d[i-2],d[i+1]-d[i-1])/10;
      let exits=0;
      for(const next of this.graph.nodes.get(node)??[]) {
        if(next===road || next.closed || (next.from!==node && !next.twoWay)) continue;
        exits++;
        open.push({road:next,reverse:next.from!==node,cost:cost+distance,prev:step});
      }
      // Parked facing into the Lot 57 aisle, or another two-way dead end.
      if(!exits && step===first && road.twoWay) open.push({road,reverse:!reverse,cost:cost+distance,prev:step});
    }
    if(!end || !last) return false;
    for(let step:Visit|undefined=last;step;step=step.prev) {
      const p=step.road.path(step.reverse);
      this.legs.unshift({path:p,end:step===last ? end.s : p.len});
    }
    this.beyond=end.beyond;
    if(end.entrance) this.legs.push({path:end.entrance.path(),end:end.entrance.departure!.station});
    return true;
  }

  follow(path:Path,s:number) {
    const i=this.legs.findIndex(leg=>leg.path===path);
    if(i<0 || s>this.legs[i].end+12) return this.plan(path,s);
    if(i) this.legs.splice(0,i);
    return true;
  }

  distance(s:number) {
    let d=this.beyond;
    for(const leg of this.legs) { d+=Math.max(0,leg.end-s); s=0; }
    return d;
  }

  next(s:number):[string,number,'left'|'right'|'ahead',string,string] {
    let metres=0;
    for(let i=0;i<this.legs.length;i++) {
      const {path,end}=this.legs[i],next=this.legs[i+1]?.path;
      metres+=Math.max(0,end-s); s=0;
      if(!next) break;
      const angle=next.heading(Math.min(9,next.len))-path.heading(Math.max(0,end-4));
      const straight=Math.cos(angle)>0.94, ramp=i===this.legs.length-2 && 'main' in this.target;
      if(!ramp && straight && streetName(path.label)===streetName(next.label)) continue;
      const back=Math.cos(angle)<-0.82;
      const turn=straight && (!ramp || Math.abs(Math.sin(angle))<0.05) ? 'ahead' : Math.sin(angle)>0 ? 'left' : 'right';
      const action=back ? 'Turn around' : turn==='ahead' ? 'Continue' :
        (Math.cos(angle)<-0.34 ? 'Sharp ' : Math.cos(angle)>0.7 ? 'Keep ' : 'Turn ')+turn;
      const to=back ? 'Turn around' : ramp ? next.label+' ramp' : streetName(next.label);
      return [back ? action : action+' · '+to,metres,turn,action,to];
    }
    const action='exits' in this.target ? 'Arrive' : 'Join ramp';
    const to='exits' in this.target ? this.label : shownRoad(this.legs[0].path.label);
    return [action+' · '+to,metres,'ahead',action,to];
  }
}
