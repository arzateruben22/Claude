import fixtures from '../../data/anaheim/furniture.json';
import type { TrafficCar } from '../traffic/Traffic';
import type { Path } from '../world/Path';
import { smoothstep } from '../util';
import { drivewayAt } from './Forecourts';
import { stopBack } from './Signals';
import type { Link, StreetGraph } from './StreetGraph';

// The existing high-roof passenger van has a glass band and sliding door.
// Reserve that traffic batch for the teal shuttles instead of adding a fifth.
export const SHUTTLE = 4;
interface Stop { path:Path; road:Link; s:number; x:number; z:number }

export class Shuttles {
  private readonly stops = new Map<Path,Stop[]>();
  private readonly served = new WeakMap<TrafficCar,Stop>();
  constructor(private graph:StreetGraph) {}

  // Furniture is baked in decimetres. Read the shelter heading too: the
  // other side of a two-way road has its own path and stop sequence.
  private index() {
    const graph = this.graph;
    for (const tile of Object.values(fixtures)) for (let i=0;i<tile.length;i+=4) {
      if (tile[i] !== 0) continue;
      const x=tile[i+1]/10, z=tile[i+2]/10, h=tile[i+3]/1000;
      // Same exclusions as Furniture, including spurs attached after baking.
      if (drivewayAt(x,z,2) || graph.near(x,z).some(r=>r.gap(x,z,true)<1.5) ||
          (graph.plantingEdge && Math.abs(graph.plantingEdge(x,z))<3)) continue;
      const {path,s,d}=graph.locate(x,z,h);
      const road=graph.links[Math.floor((-path.id-1)/2)];
      if (road===graph.entry || road.closed || road.departure || d<road.width || s<12 || s>path.len-stopBack(path)) continue;
      // Stop with the side door beside the bench and the nose behind
      // the crosswalk, even at the two shelters right by the stop line.
      const stop = {path,road,x,z,s:Math.min(s-0.7,path.len-stopBack(path)-3.1)};
      const row = this.stops.get(path);
      if (row) row.push(stop);
      else this.stops.set(path,[stop]);
    }
    for (const row of this.stops.values()) row.sort((a,b)=>a.s-b.s);
  }

  // One existing local traffic slot on Light, two on busier settings.
  // New service must start in the distance after the first frame.
  dispatch(cars:TrafficCar[],x:number,z:number,first:boolean,limit:number) {
    if (!this.stops.size) this.index();
    const active=cars.filter(c=>c.cls===SHUTTLE);
    if (active.length >= (limit<20 ? 1 : 2)) return;
    let nearest=Infinity, best;
    for (const row of this.stops.values()) for (const stop of row) {
      const dx=stop.x-x,dz=stop.z-z,r2=dx*dx+dz*dz;
      if (r2>=nearest || r2>320*320) continue;
      const {path,road}=stop, s=Math.max(11,stop.s-36);
      if (s>stop.s-6 || active.some(c=>c.path===path)) continue;
      const lane=path.lanes-1, d=path.laneCenter(lane), pt=path.at(s,d);
      const dist=Math.hypot(pt.x-x,pt.z-z);
      if (dist<(first?22:150) || dist>290 ||
          cars.some(c=>Math.hypot(c.x-pt.x,c.z-pt.z)<15 || (c.path===path && !c.v0 && c.s>s))) continue;
      nearest=r2;
      best={road,path,s,d,lane,pt,v:Math.min(9,Math.sqrt(4*(stop.s-s)))};
    }
    return best;
  }

  serves(path:Path) { return this.stops.has(path); }

  // Ease across the last 80 cm within the curb lane, leaving 62 cm
  // between the passenger sill and the sidewalk. Station-based blending
  // keeps a waiting shuttle still when the queue backs up.
  pullIn(c:TrafficCar) {
    const row=this.stops.get(c.path);
    if (!row) return;
    c.d=c.path.laneCenter(c.lane);
    for (const stop of row) {
      const run=Math.min(13,stop.s-11,c.path.len-stop.s-8);
      if (run>0 && Math.abs(stop.s-c.s)<run)
        c.d+=0.8*smoothstep(run,0,Math.abs(stop.s-c.s));
    }
  }

  // Control via the normal desired speed, never by resetting the car's
  // station. Queue, red-light and ramp yielding can still stop it earlier.
  speed(c:TrafficCar) {
    if (c.stopT>0) return 0;
    const row=this.stops.get(c.path);
    const served=this.served.get(c);
    const next=row?.find(stop=>stop!==served && stop.s>c.s-0.6);
    if (!next || next.s-c.s>28) return c.v0;
    const gap=Math.max(0,next.s-c.s);
    c.sig=1;
    if (gap<0.1 && c.v<0.03) {
      c.v=0;
      c.sig=0;
      c.stopT=5; // existing brake lamps and hazard flashers while boarding
      this.served.set(c,next);
      return 0;
    }
    return Math.min(c.v0,Math.sqrt(4*gap),gap*1.5);
  }
}
