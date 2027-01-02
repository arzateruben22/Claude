// Keep the offline layer as text until the first Anaheim drive. Coordinates are x east, z south.
import entrances from '../../data/anaheim/drive-entrances.json';
import raw from '../../data/anaheim/drive.json?raw';
import { Path, STEP, type RoadPoint } from '../world/Path';
import type { Network, Wall } from '../world/Network';
import { clamp } from '../util';
import { Turnaround, travelLane } from './Turnaround';
import type { CarPhysics } from '../vehicle/Physics';
import { BAR_ROAD, LOT57_ROAD, isVenueRoad } from '../venue-names';
import { LOT_START } from '../../onfoot/lot57/coords';
import { courtNear, courtWalls, padRoom } from './LotSurface';
import { STREETS_CLOSED, entranceClosed, streetClosed } from '../streets-open';
import { placeGates, type Gate } from './Roadblocks';

interface Data {
  boulevards?: number[];
  speedLimits: Record<number,number>; observedSignals: number[];
  names: string[]; roads: number[][]; residential:[number,number]; buildings: number[][]; walls: number[][];
}
// Anaheim surface streets use 3.6 m lanes. Freeway approaches keep the network’s 12 ft.
export const STREET_LANE = 3.6;
export const TILE = 160;
const TAPER = 40; // metres over which a street's edge closes in

export const key = (x: number, z: number) => Math.floor(x / TILE) + 1000 * Math.floor(z / TILE);
export const junction = (x: number, z: number) => Math.round(x * 10) + 1000000 * Math.round(z * 10);

// Least-squares grade of the baked OC terrain sampled on a 5×5 grid centred at
// (-6400,-10600), steps 1350 east and 1500 south. A single 0.36% plane keeps all
// crossing lanes, tile seams and street furniture together without subdividing tiles.
export const EAST = 0.00276, SOUTH = -0.00234;
const datum = 47.15 + EAST * 6400 + SOUTH * 10600;
export interface Anchor { x:number; y:number; z:number }

// A boundary can clip the last arm to less than the 2 m sample step.
// Use its true length at every approach, including the first AI pose.
class ShortPath extends Path {
  override sample(s:number,out?:RoadPoint) {
    return super.sample(this.len>0 ? s*STEP/this.len : 0,out);
  }
}

export class Link {
  arrival?: { ramp:Path; station:number; rampStation:number };
  departure?: { ramp:Path; station:number; rampStation:number; start:number; rise:number };
  sign?: {s:number; offset:number};
  speedLimit?: number; // mph where the Overture extract includes a signed limit
  readonly twoWay: boolean;
  boulevardTaper = false;
  /** shut until its buildings are redone (streets-open.ts), and where the roadblocks on it stand */
  closed = false;
  readonly gates:Gate[] = [];
  readonly width: number;
  readonly lanes: number;
  readonly from: number;
  readonly to: number;
  private forward?: Path;
  private back?: Path;
  constructor(readonly id: number, readonly data: number[], readonly label: string, private readonly base = datum, readonly boulevard = false) {
    this.twoWay = data[1] < 0;
    // Two drivers can take turns using the mapped private aisle, but
    // two full-width lanes would run straight through the parked cars.
    const shared = label===BAR_ROAD;
    this.lanes = shared ? 1 : this.twoWay ? -2 * data[1] : data[1];
    this.width = this.lanes * STREET_LANE / 2 + (shared ? 0.3 : 0.6);
    this.from = junction(data[2]/10, data[3]/10);
    this.to = junction(data[data.length-2]/10, data[data.length-1]/10);
  }
  // The neighbouring lane may belong to a different ramp or an off-ramp.
  // Check at deck height so a grade-separated road cannot open a barrier.
  openLeft = false;
  openRight = false;
  checkMerge(net:Network,ramp:Path,station:number) {
    const occupied = (offset:number) => {
      for (let s=station-12;s<=station+9;s+=3) {
        const a=ramp.at(s,offset);
        for (const h of net.near(a.x,a.z,15)) {
          if (h.path===ramp || h.s < -3 || h.s>h.path.end+3) continue;
          if (Math.abs(h.d)<h.path.edgeR+3 && Math.abs(h.path.height(h.s)-a.y)<1.5) return true;
        }
      }
      return false;
    };
    this.openLeft=occupied(ramp.wallL);
    this.openRight=occupied(ramp.wallR);
  }
  // Taper the narrow end of an ordinary street into a wider continuation.
  // Distances use the original map direction, also when driven in reverse.
  private startFlare = 0;
  private endFlare = 0;
  widen(node:number, extra:number) {
    const start=node===this.from, had=start ? this.startFlare : this.endFlare;
    if (extra<=had) return false;
    if (start) this.startFlare=extra; else this.endFlare=extra;
    return true;
  }
  /** along the mapped centreline, without building its Path */
  get length() {
    let len=0;
    for (let i=4,d=this.data;i<d.length;i+=2) len+=Math.hypot(d[i]-d[i-2],d[i+1]-d[i-1])/10;
    return len;
  }
  // Room for a left or right turn through the flared driveway at Dupont.
  // Outside the first 15 metres keep to the two marked lanes.
  halfWidth(s:number) {
    // Flare one slab at signalised crossings. The 126° right from
    // South Anaheim Boulevard to I-5 North needs two slabs to straighten.
    if (this.departure && s<16) {
      const apron=this.departure.ramp.id===899 ? 16 : this.departure.start ? 8 : 0;
      if (apron && s<apron) return this.width+STREET_LANE*clamp(1-s/apron,0,1);
    }
    if (this.label===BAR_ROAD) return this.width+3.2*clamp((7.6-s)/3.6,0,1);
    if (this.label===LOT57_ROAD) return this.width+2.4*clamp((15-s)/7,0,1);
    if (!this.startFlare && !this.endFlare) return this.width;
    return this.width+Math.max(this.startFlare*clamp(1-s/TAPER,0,1),this.endFlare*clamp(1-(this.path().len-s)/TAPER,0,1));
  }
  /** the nearest point of this street. Path.project walks downhill from one guess: on a street that turns back on itself
   *  (Via Kona Drive) the middle can lead to the wrong leg, and 30 m of it had no road under the car, so try both ends too */
  nearest(x:number,z:number,out={s:0,d:0}) {
    const p=this.path(), q=p.project(x,z,p.len/2,out);
    if (this.bent===undefined) {
      const d=this.data, first=Math.atan2(d[4]-d[2],d[5]-d[3]);
      this.bent=false;
      for (let i=6;i<d.length;i+=2) if (Math.cos(Math.atan2(d[i]-d[i-2],d[i+1]-d[i-1])-first)<-.2) this.bent=true;
    }
    if (!this.bent) return q;
    // (the real distance: a search that stopped short can report a small d from the wrong place)
    const far=(s:number)=>{ const c=p.sample(clamp(s,0,p.len),this.spot); return Math.hypot(c.x-x,c.z-z); };
    let s=q.s, d=q.d, best=far(s);
    for (const at of [p.len*.1,p.len*.9]) { p.project(x,z,at,q); const f=far(q.s); if (f<best) { best=f; s=q.s; d=q.d; } }
    q.s=s; q.d=d;
    return q;
  }
  private bent?:boolean;
  private readonly spot = { x:0,z:0,y:0,h:0,k:0,slope:0 };
  // Signed distance to the same strip and round end caps used by wallsNear.
  gap(x:number,z:number,apron=false) {
    const p=this.path(), q=this.nearest(x,z);
    const gap=Math.hypot(q.d,Math.max(0,-q.s,q.s-p.len))-this.halfWidth(q.s);
    if (!apron || !this.arrival) return gap;
    const {ramp,station}=this.arrival;
    const edge=q.d<0 ? -ramp.wallL : ramp.wallR;
    return gap-(edge-this.width)*clamp((station+9-q.s)/9,0,1);
  }
  /** whether this street is surely no nearer than `best` (m, as `gap` measures): plain arithmetic on the mapped line, with a
   *  metre and a half to spare, so a search for the nearest street need not project onto every street of the tile */
  farther(x:number,z:number,best:number) {
    if (this.departure || this.arrival || this.label===BAR_ROAD || this.label===LOT57_ROAD) return false;
    const reach=best+this.width+Math.max(this.startFlare,this.endFlare)+1.5, d=this.data;
    if (!(reach<1e6)) return false;
    // (only a street that runs nearly straight: on a winding one `nearest` can stop at another bend, and its answer is kept)
    if (this.straight===undefined) {
      const first=Math.atan2(d[4]-d[2],d[5]-d[3]);
      this.straight=true;
      for (let i=6;i<d.length;i+=2) if (Math.cos(Math.atan2(d[i]-d[i-2],d[i+1]-d[i-1])-first)<.8) this.straight=false;
    }
    if (!this.straight) return false;
    const b=this.box ??= (() => { let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;
      for (let i=2;i<d.length;i+=2) { x0=Math.min(x0,d[i]); x1=Math.max(x1,d[i]); z0=Math.min(z0,d[i+1]); z1=Math.max(z1,d[i+1]); }
      return [x0/10,x1/10,z0/10,z1/10]; })();
    if (x<b[0]-reach || x>b[1]+reach || z<b[2]-reach || z>b[3]+reach) return true;
    const r2=reach*reach, leg=this.legs ??= (() => { const out=new Float64Array(Math.max(0,(d.length-4)/2)*5);
      for (let i=4,k=0;i<d.length;i+=2) { const ux=(d[i]-d[i-2])/10, uz=(d[i+1]-d[i-1])/10, l=ux*ux+uz*uz;
        out[k++]=d[i-2]/10; out[k++]=d[i-1]/10; out[k++]=ux; out[k++]=uz; out[k++]=l>0 ? 1/l : 0; }
      return out; })();
    for (let k=0;k<leg.length;k+=5) {
      const px=leg[k]-x, pz=leg[k+1]-z, ux=leg[k+2], uz=leg[k+3];
      let t=-(px*ux+pz*uz)*leg[k+4]; t=t<0 ? 0 : t>1 ? 1 : t;
      const ex=px+ux*t, ez=pz+uz*t;
      if (ex*ex+ez*ez<r2) return false;
    }
    return true;
  }
  private box?:number[];
  private straight?:boolean;
  private legs?:Float64Array;
  path(reverse = false) {
    const cached = reverse ? this.back : this.forward;
    if (cached) return cached;
    // Keep the S Harbor southbound taper on its mapped chord. The last
    // 14 m diagonal used to pull the spline 62 cm into the centre island.
    // Subdivide this single chord without moving the actual endpoint.
    let d = this.data;
    if (!STREETS_CLOSED && this.id===16 && this.to===-83475078779) {
      const n=d.length-2;
      d=[...d.slice(0,n),(d[n-2]+d[n])/2,(d[n-1]+d[n+1])/2,d[n],d[n+1]];
    }
    const points = new Float64Array(3 * (d.length - 2) / 2);
    for (let i = 2; i < d.length; i += 2) {
      const at = reverse ? d.length - i : i;
      points[(i - 2) * 1.5] = d[at] / 10;
      points[(i - 2) * 1.5 + 1] = d[at + 1] / 10;
      points[(i - 2) * 1.5 + 2] = this.base + EAST * d[at] / 10 + SOUTH * d[at + 1] / 10;
    }
    const Street = points.length===6 && Math.hypot(points[3]-points[0],points[4]-points[1])<STEP ? ShortPath : Path;
    const p = new Street(-2*this.id - (reverse ? 2 : 1), 'm', this.lanes, points, null, null, null, false, STREET_LANE);
    p.label = this.label || 'Anaheim';
    if (reverse) this.back = p; else this.forward = p;
    return p;
  }
}

export class StreetGraph {
  readonly data: Data = JSON.parse(raw);
  readonly observedSignals = new Set(this.data.observedSignals);
  readonly base: number;
  readonly links: Link[];
  readonly entry?: Link;
  // Keep complete crowns on the same side as their trunks at a ramp join.
  plantingEdge?: (x:number,z:number) => number;
  readonly cells = new Map<number, Link[]>();
  readonly nodes = new Map<number, Link[]>();
  gates:Gate[] = [];
  readonly lots = new Map<number, number[][]>();
  readonly ramps:Link[] = [];
  readonly returns = new Map<Path,Turnaround>();
  private readonly returned = new Set<Path>();
  readonly returnCells = new Map<number,Turnaround[]>();
  /** no streets at all: for a district that only shows what it is drawn with (District.sample) */
  static bare(): StreetGraph {
    const data: Data = { speedLimits:{}, observedSignals:[], names:[], roads:[], residential:[0,0], buildings:[], walls:[] };
    return Object.assign(Object.create(StreetGraph.prototype) as StreetGraph, { data, observedSignals:new Set<number>(), base:datum, links:[], cells:new Map(), nodes:new Map(), lots:new Map(), ramps:[], gates:[],
      returns:new Map(), returned:new Set(), returnCells:new Map() });
  }
  constructor(anchor?: Anchor, entry?: number[], net?:Network) {
    this.base = anchor ? anchor.y - EAST * anchor.x - SOUTH * anchor.z : datum;
    const boulevards = new Set(this.data.boulevards);
    if (entry) {
      // A through street can have been chained across the exit. Restore the
      // real junction so lights, local turns and the curb all see the same node.
      const x = entry[entry.length-2], z = entry[entry.length-1];
      search: for (const road of this.data.roads) {
        for (let i=2; i<road.length; i+=2) if (road[i] === x && road[i+1] === z) {
          entry[0] = road[0];
          if (i>2 && i<road.length-2) {
            const id=this.data.roads.indexOf(road);
            if (boulevards.has(id)) boulevards.add(this.data.roads.length);
            const speed=this.data.speedLimits[id];
            if (speed) this.data.speedLimits[this.data.roads.length]=speed;
            this.data.roads.push([road[0],road[1],...road.slice(i)]);
            road.length = i+2;
          }
          break search;
        }
      }
      this.data.roads.push(entry);
    }
    // The private drive keeps its map id and Dupont mouth. Its old north
    // spur cut through the hall. Turn into the first parking aisle instead,
    // one lane each way, ending beyond the reserved space.
    for (const road of this.data.roads) if (this.data.names[road[0]] === LOT57_ROAD) {
      const z = Math.round(LOT_START.z * 10);
      road[1] = -1;
      road.length = 6;
      road.push(-51380,z, -51240,z, -50900,z);
    }
    this.links = this.data.roads.map((e,i) => new Link(i,e,this.data.names[e[0]],this.base,boulevards.has(i)));
    for (const link of this.links) link.closed = streetClosed(link.id);
    if (entry) (this.entry = this.links[this.links.length-1]).closed = false;
    // Reuse the baked freeway centreline, including any real fork curvature.
    // A few metres of overlap let the tyre sweep cross the cut without an end wall.
    // At a through interchange the freeway spline starts well before
    // the junction. Street distances still begin at the mapped mouth.
    if (net) for (const [id,[x,z,start]] of Object.entries(entrances)) {
      const ramp = net.paths[+id], station = Math.min(70,ramp.end-start-8), rampStation=start+station;
      const d = [0,ramp.lanes,x,z];
      for (let s=4;s<station+8;s+=4) {
        const q = ramp.sample(start+s);
        d.push(Math.round(q.x*10),Math.round(q.z*10));
      }
      const a = ramp.sample(rampStation);
      const link = new Link(this.links.length,d,ramp.label,this.base);
      link.departure = {ramp,station,rampStation,start,rise:a.y-this.base-EAST*a.x-SOUTH*a.z};
      link.checkMerge(net,ramp,rampStation);
      link.closed = entranceClosed(+id);
      this.links.push(link); this.ramps.push(link);
    }
    // A terminal is directional. Two divided carriageways ending beside one
    // another should connect, not both turn back against one-way traffic.
    const arrivals=new Set(this.links.map(e=>e.to));
    const exits=new Map<number,Link[]>();
    for (const e of this.links) for (const node of e.twoWay?[e.from,e.to]:[e.from]) {
      if (!exits.has(node)) exits.set(node,[]);
      exits.get(node)!.push(e);
    }
    for (let i=0; i<this.links.length; i++) {
      const road=this.links[i];
      if (road===this.entry || road.departure || isVenueRoad(road.label)) continue;
      for (const rev of road.twoWay?[false,true]:[false]) {
        const node=rev?road.from:road.to;
        if (exits.get(node)?.some(e=>e!==road)) continue;
        let source=road.path(rev), back=road, reverse=!rev;
        if (!road.twoWay) {
          const x=source.xs[source.n-1], z=source.zs[source.n-1];
          // The signage can drop a prefix exactly at the boundary. Pair
          // East La Palma Avenue with La Palma Avenue before falling back.
          const street=(label:string)=>label.replace(/^(North|South|East|West) /,'');
          const pair=road.label && this.links.find(e=>
            e!==road && !e.twoWay && !e.departure && street(e.label)===street(road.label) &&
            !arrivals.has(e.from) &&
            // The two Euclid boundary cuts are staggered by 62 m beyond Katella.
            // Use the inbound arm that starts at the cut, never one mid-block.
            Math.hypot(e.data[2]/10-x,e.data[3]/10-z)<(road.label==='Euclid Street' ? 68 : 26) &&
            Math.cos(e.path().hs[0]-source.hs[source.n-1])<-.95);
          if (pair) { back=pair; reverse=false; }
          else {
            // No opposing carriageway at a clipped one-way stub. Stripe a
            // temporary lane back to its junction instead of sending cars
            // the wrong way down a one-way lane. Keep the map data intact.
            back=this.links[i]=new Link(i,[road.data[0],-1,...road.data.slice(2)],road.label,this.base);
            back.closed=road.closed;
            source=back.path();
          }
        }
        const lane=travelLane(this.links[i]);
        const arc=new Turnaround(source,source.laneCenter(lane),back.path(reverse),back,travelLane(back));
        this.returns.set(source,arc); this.returned.add(arc.target);
        for (let x=Math.floor((arc.minX-20)/TILE);x<=Math.floor((arc.maxX+20)/TILE);x++)
          for (let z=Math.floor((arc.minZ-20)/TILE);z<=Math.floor((arc.maxZ+20)/TILE);z++) {
            const id=x+1000*z;
            if(!this.returnCells.has(id)) this.returnCells.set(id,[]);
            this.returnCells.get(id)!.push(arc);
          }
      }
    }
    for (const link of this.links) {
      const d = link.data;
      link.speedLimit=this.data.speedLimits[link.id];
      // Leave the local AI on its street network. Ramp traffic belongs to Traffic.
      if (!link.departure) for (const id of [link.from,link.to]) {
        if (!this.nodes.has(id)) this.nodes.set(id, []);
        this.nodes.get(id)!.push(link);
      }
      // Give cells a margin for the widest streets and intersections.
      const cells = new Set<number>();
      for (let j = 4; j < d.length; j += 2) {
        const x = d[j-2]/10, z = d[j-1]/10, u = d[j]/10, v = d[j+1]/10;
        for (let a = Math.floor((Math.min(x,u)-24)/TILE); a <= Math.floor((Math.max(x,u)+24)/TILE); a++)
          for (let b = Math.floor((Math.min(z,v)-24)/TILE); b <= Math.floor((Math.max(z,v)+24)/TILE); b++)
            cells.add(a + b * 1000);
      }
      for (const id of cells) {
        if (!this.cells.has(id)) this.cells.set(id, []);
        this.cells.get(id)!.push(link);
      }
    }
    // Street width changes are through movements. The driveway and ramp
    // aprons have their own profiles. Do not widen a side street to match
    // a perpendicular boulevard or construct Paths for the whole city.
    const bearing=(road:Link,node:number) => {
      const d=road.data, i=node===road.from ? 2 : d.length-2, j=i===2 ? 4 : i-2;
      return Math.atan2(d[j]-d[i],d[j+1]-d[i+1]);
    };
    const open: [Link,number,number][]=[];
    const taper=(a:Link,node:number,width:number) => {
      const from=bearing(a,node);
      for (const b of this.nodes.get(node)!) {
        if (b===a || width<=b.width+.01 || a===this.entry || b===this.entry ||
            isVenueRoad(a.label) || isVenueRoad(b.label)) continue;
        if (!a.twoWay && !b.twoWay && (a.from===node)===(b.from===node)) continue;
        if (Math.cos(from-bearing(b,node)) >= -0.55) continue;
        if (a.boulevard || a.boulevardTaper || b.boulevard) b.boulevardTaper=true;
        if (b.widen(node,width-b.width)) open.push([b,node,width-b.width]);
      }
    };
    for (const [node,arms] of this.nodes) for (const a of arms) taper(a,node,a.width);
    // A street that divides can have a piece only 12 to 21 m long. What is left
    // of its taper goes on into the next one, or the kerb steps in at the join.
    while (open.length) {
      const [b,node,extra]=open.pop()!, left=extra*(1-b.length/TAPER);
      if (left>.01) taper(b,node===b.from ? b.to : b.from,b.width+left);
    }
    // A ramp can cross another carriageway before it separates. Keep the
    // gantry support off both roads. The board and its lettering must follow
    // the same station, including when the clear shoulder is on the left.
    for (const road of this.ramps) {
      const p=road.path();
      // Prefer a readable board close to the fork, then look farther
      // along the ramp if another street still crosses its mouth.
      find: for (const s of [31,41,39,37,35,33,29,27,25,23,21,19]) for (const offset of [4.75,-4.75]) {
        const centre=p.sample(s);
        if (s===31 && this.near(centre.x,centre.z).some(other=>other!==road && other.gap(centre.x,centre.z)<0)) continue;
        const pt=p.at(s,offset);
        if (this.near(pt.x,pt.z).some(other=>other!==road && other.gap(pt.x,pt.z)<1.5)) continue;
        road.sign={s,offset};
        break find;
      }
    }
    if (STREETS_CLOSED) this.gates = placeGates(this);
    for (const b of this.data.buildings) {
      const id = key(b[0]/10, b[1]/10);
      if (!this.lots.has(id)) this.lots.set(id, []);
      this.lots.get(id)!.push(b);
    }
  }
  near(x: number,z: number) { return this.cells.get(key(x,z)) ?? []; }
  guideReturn(car:CarPhysics,road:Path,dt:number) {
    const turn=road instanceof Turnaround ? road : this.returns.get(road);
    if (turn) {
      // Ease off progressively on the approach, including at full throttle.
      const gap=road===turn ? 0 : Math.max(0,road.len-car.s);
      const limit=Math.sqrt(11*11+13*gap);
      if(car.vx>limit) car.vx=Math.max(limit,car.vx-dt*8);
      return turn.follow(car,road,dt);
    }
  }
  onReturn(x:number,z:number,pad=0) {
    const turns=this.returnCells.get(key(x,z));
    if (turns) for(const arc of turns) if(arc.contains(x,z,pad)) return true;
    return false;
  }
  locate(x: number, z: number, h: number, current?: Path) {
    let score = Infinity, s = 0, d = 0, path = current;
    // On a venue lot's asphalt you are on that lot's own aisle (its name, its Park prompt), not the street beyond it.
    const court = courtNear(x,z), own = court && padRoom(court,x,z,this.room).room > 0 && this.near(x,z).filter(r=>r.label===court.road);
    const all = own && own.length ? own : this.near(x,z), open = STREETS_CLOSED ? all.filter(r=>!r.closed) : all;
    for (const road of open.length ? open : all) {
      const p = road.path(), q = road.nearest(x,z);
      const along = clamp(q.s,0,p.len), point = p.sample(along);
      const cos = Math.cos(h - point.h);
      const backwards = road.twoWay && cos < 0;
      const candidate = backwards ? road.path(true) : p;
      // A parallel frontage can be closer than the centreline for the
      // first few metres after a return. Hold the actual lane through the join.
      if(candidate===current && (backwards?p.len-along:along)<=4 && Math.abs(q.d)<road.width && this.returned.has(current))
        return {path:current,s:backwards?p.len-along:along,d:backwards?-q.d:q.d};
      const cost = Math.hypot(q.s - along, q.d) + 7 * (1 - (backwards ? -cos : cos))
        + (current && current !== candidate ? 0.4 : 0);
      if (cost >= score) continue;
      score = cost; path = candidate;
      s = backwards ? p.len - along : along;
      d = backwards ? -q.d : q.d;
    }
    if (!path) throw Error('Anaheim start outside the district');
    return { path, s, d };
  }

  // The union of paved strips and round end caps forms the drivable surface. Offer Physics
  // a single tangent plane at its outer curb, never a wall across another street.
  private readonly wall: Wall = { ax:0,az:0,bx:0,bz:0,nx:0,nz:0,y:0,capA:false,capB:false };
  private readonly proj = { s:0, d:0 };
  private readonly point = { x:0,z:0,y:0,h:0,k:0,slope:0 };
  private readonly room = { room:0, nx:0, nz:0 };
  /** the room (m, inside > 0) to the edge of a closed street's mouth, the piece from the corner to its roadblock, and the way back in */
  private readonly mouthed = { room:0,nx:0,nz:0 };
  private mouth(road:Link, g:Gate, x:number, z:number) {
    const o = this.mouthed, p = road.path(), q = road.nearest(x,z), end = g.way===1 ? 0 : p.len;
    const u = g.way*(q.s-end), L = g.way*(g.s-end), at = p.sample(clamp(q.s,Math.min(end,g.s),Math.max(end,g.s)),this.point), hw = road.halfWidth(clamp(q.s,0,p.len));
    const sn = Math.sin(at.h), cs = Math.cos(at.h);
    if (u>=0 && u<=L && Math.abs(q.d)<=hw) {
      const side = hw-Math.abs(q.d), front = L-u;
      if (front<side) { o.room=front; o.nx=-g.way*sn; o.nz=-g.way*cs; }
      else { const e = p.at(q.s,0), dx = e.x-x, dz = e.z-z, l = Math.hypot(dx,dz) || 1; o.room=side; o.nx=dx/l; o.nz=dz/l; }
      return o;
    }
    const e = p.at(end+g.way*clamp(u,0,L),clamp(q.d,-hw,hw)), dx = e.x-x, dz = e.z-z, l = Math.hypot(dx,dz) || 1;
    o.room=-l; o.nx=dx/l; o.nz=dz/l;
    return o;
  }
  wallsNear(x:number, z:number, _y:number, r:number, out:Wall[]) {
    out.length = 0;
    if (this.onReturn(x,z)) return out;
    // A venue lot's asphalt is part of the paved union too (LotSurface.ts), and what is drawn on it (the parked cars,
    // a median, an island kerb, a lamp post) is solid wherever you are.
    const court = courtNear(x,z,r+8);
    if (court) courtWalls(court,x,z,r,out);
    let room = -Infinity, nx = 0, nz = 0, owner:Link|undefined;
    if (court) {
      const pad = padRoom(court,x,z,this.room);
      if (pad.room > r) return out;
      room = pad.room; nx = pad.nx; nz = pad.nz;
    }
    for (const road of this.near(x,z)) {
      if (road.closed) {
        // (as far as its roadblock, the mouth of a closed street is pavement like any other: room to turn in)
        for (const g of road.gates) {
          const m = this.mouth(road,g,x,z);
          if (m.room > r) return out;
          if (m.room > room) { owner=road; room=m.room; nx=m.nx; nz=m.nz; }
        }
        continue;
      }
      const path = road.path(), q = road.nearest(x,z,this.proj);
      const p = path.sample(clamp(q.s,0,path.len),this.point);
      const dx = p.x - x, dz = p.z - z, dist = Math.hypot(dx,dz);
      const space = road.halfWidth(q.s) - dist;
      if (space > r || dist < 0.001) return out;
      if (space > room) { owner=road; room = space; nx = dx/dist; nz = dz/dist; }
    }
    if (!Number.isFinite(room)) return out;
    const w = this.wall, a = x - nx * Math.max(-0.25,room), b = z - nz * Math.max(-0.25,room);
    // A wide cross street can win by millimetres at a narrow ramp mouth.
    // Its proposed curb then spans the spur (notably 472). Test that actual
    // contact point against the rest of the paved union, including end caps.
    if (room>0) {
      for(const other of this.near(a,b)) {
        if(other===owner) continue;
        if(other.closed) { if(other.gates.some(g=>this.mouth(other,g,a,b).room>0.02)) return out; continue; }
        const path=other.path(), q=other.nearest(a,b,this.proj);
        const edge=path.sample(clamp(q.s,0,path.len),this.point);
        if(Math.hypot(a-edge.x,b-edge.z)<other.halfWidth(q.s)-0.02) return out;
      }
      // (a strip's curb that falls on the lot's asphalt, as at the aisle's old end cap, is no curb)
      if (owner && court && padRoom(court,a,b,this.room).room > 0.02) return out;
    }
    w.ax = a - 5*nz; w.az = b + 5*nx; w.bx = a + 5*nz; w.bz = b - 5*nx;
    w.nx = nx; w.nz = nz; w.y = this.base + EAST*a + SOUTH*b;
    out.push(w); return out;
  }
}
