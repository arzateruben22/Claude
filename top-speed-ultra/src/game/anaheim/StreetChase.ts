import { feet } from '../../ui/units';
import { isVenueRoad } from '../venue-names';
import { STREETS_CLOSED } from '../streets-open';
import type { PlayerView, Traffic, UnitKind } from '../traffic/Traffic';
import { CHASE } from '../pursuit/table';
import type { Path } from '../world/Path';
import type { District } from './District';
import { stopBack, approaches, canDrive } from './Signals';

export const STREET_CHASES = STREETS_CLOSED ? [] : [
  { label:'Anaheim: Platinum Triangle', name:'Platinum Triangle', metres:1000 },
  { label:'Anaheim: Harbor Blvd', name:'Harbor Blvd', metres:1600 },
];

// One patrol car `back` metres behind you on your own road (the first of `backs` that works): out of sight (50 m behind
// the view plane), 22 m clear of other cars, never on a venue road, in the street's travel lane. Shared by the street
// chase and Cops & Robbers (TagBot.ts).
export function spawnBehind(district:District, traffic:Traffic, view:PlayerView, backs:readonly number[] = [60,85,110]) {
  const path = view.path;
  const road = district.graph.links[Math.floor((-path.id-1)/2)];
  if (!road) return false;
  const lane = road.twoWay ? road.lanes/2 : Math.floor((road.lanes-1)/2);
  for (const back of backs) {
    const s = view.s - back;
    if (s < 30 || path.len-s < 35 || isVenueRoad(road.label)) continue;
    const pt = path.at(s,path.laneCenter(lane));
    if ((pt.x-view.x)*Math.sin(view.psi)+(pt.z-view.z)*Math.cos(view.psi) > -50) continue;
    if (traffic.cars.some(c=>Math.hypot(pt.x-c.x,pt.z-c.z)<22)) continue;
    if (traffic.spawnCop(view,back,lane)) return true;
  }
  return false;
}

// Only an explicit challenge owns one of these. The freeway's squad, pickups and
// score tables have no role on the surface streets; the heat's ladder does, scaled
// to them (src/game/pursuit/Street.ts).
export class StreetChase {
  private path?: Path;
  private readonly signals: {heading:number; line:number}[] = [];
  private brakingFor = -1;
  private clearAt = 0;
  stopAt = -1;
  stopSpeed = Infinity;
  waiting = false;

  constructor(readonly district:District, readonly route:{ label:string; name:string; metres:number }) {}

  // A signal can be on the next piece of the same road. The first Harbor
  // approach, for example, has only 28 m after the lane split. Cache the next
  // two stops in path coordinates. At Wright Circle we can pass one light on
  // green and need to be braking for the next before we reach the first.
  private readSignal(path:Path) {
    const {graph} = this.district;
    this.path = path;
    this.signals.length = 0;
    const limit = path.len + 150;
    let length = 0;
    for (let count=0; count<4; count++) {
      const link = graph.links[Math.floor((-path.id-1)/2)];
      const signal = approaches(graph,link).find(a=>a.path === path);
      length += path.len;
      if (signal) this.signals.push({heading:signal.phaseHeading, line:length-stopBack(path)-2.5});
      if (length >= limit || this.signals.length >= 2 || !link.label || isVenueRoad(link.label)) return;
      const node = path.id%2 === 0 ? link.from : link.to;
      let next: Path | undefined;
      for (const road of graph.nodes.get(node) ?? []) {
        if (road === link || road.label !== link.label || (road.from !== node && !road.twoWay)) continue;
        const p = road.path(road.from !== node);
        if (Math.cos(p.heading(0)-path.heading(path.len)) < 0.9) continue;
        if (next) return; // ambiguous fork, let the driver choose
        next = p;
      }
      if (!next) return;
      path = next;
    }
  }

  brake(path:Path, s:number, v:number, dt=1/120) {
    if (this.path !== path) this.readSignal(path);
    const {time} = this.district;
    this.stopAt = this.brakingFor = -1;
    this.stopSpeed = Infinity;
    this.waiting = time < this.clearAt;
    for (const {line,heading} of this.signals) {
      const gap = line-s;
      if (gap < 0) continue;
      const closed = !canDrive(heading,time);
      if (closed) {
        // Only the current road can own the last-resort stop. A preview
        // can still slow the approach and protect a queue across a split.
        if (line < path.len) this.stopAt = line;
        if (gap < 90) {
          this.brakingFor = line;
          this.clearAt = time + 5; // include the queue pulling away
          this.waiting = true;
        }
      } else {
        // A green that will change before arrival can request the pedal,
        // never the hard guard or a free pass on the bust timer.
        if (v < 8 || canDrive(heading,time+Math.min(3.5,gap/v))) continue;
      }
      if (v < 0) return 0;
      const target = Math.sqrt(10 * Math.max(0,gap-0.5));
      const brake = gap < 0.6 ? 1 : Math.min(1,Math.max(0,(v-target)*0.65));
      if (brake > 0) this.brakingFor = line;
      // Spread the last-resort correction over the distance left at a
      // confirmed stop. Only at full pedal and >1 g required. The tyres
      // still act first. Cap this assist at 0.175 m/s per 120 Hz step
      // and keep the line guard for an even later entry.
      if (closed && brake === 1 && gap < 90) {
        // Aim 15 cm shy of the guard so routine stops (~40 cm shy) stay on tyres alone.
        const needed = v*v / (2*Math.max(0.05,gap-0.15));
        if (needed > 9.81) this.stopSpeed = Math.max(0,v-dt*Math.min(21,needed));
      }
      return brake;
    }
    return 0;
  }

  goal(distance:number, s:number) {
    if (this.stopAt >= 0 && this.stopAt-s < 90) return this.stopAt-s < 2 ? "Wait for green" : "Signal · " + feet(this.stopAt-s) + " ft";
    if (this.brakingFor >= 0) return "Signal · " + feet(this.brakingFor-s) + " ft";
    return Math.max(0,Math.ceil(this.route.metres-distance)) + " m left";
  }

  /** the stop assist has the pedal: a light ahead is red, or will be */
  get braking() { return this.brakingFor >= 0; }
  /** the first lane of your own direction on this street, and the lanes there are in it */
  first(path:Path) {
    const road = this.district.graph.links[Math.floor((-path.id-1)/2)];
    return road.twoWay ? road.lanes/2 : 0;
  }
  /** m of street from `s` to where the junction's stop line is; 0 where nothing of the chase may lie (a venue's own road) */
  room(path:Path, s:number) {
    const road = this.district.graph.links[Math.floor((-path.id-1)/2)];
    return !road || isVenueRoad(road.label) ? 0 : path.len-stopBack(path)-6-s;
  }

  // The marked units: `most` of them, the next one `kind`. The first is there at the start, behind the player, never across
  // opposing lanes. The others must be out of sight, clear of traffic and off junctions. True when one joined.
  // `quick`: how much of their catching up they use (the searchlight's doing); `cruise`: m/s more with the heat.
  patrol(traffic:Traffic, view:PlayerView, heat:number, allowSpawn:boolean, most=1, kind:UnitKind='patrol', quick=1, cruise=heat) {
    const local = this.district.traffic;
    for (let i=traffic.cops.length-1;i>=0;i--) if (!traffic.cars.includes(traffic.cops[i])) traffic.cops.splice(i,1);
    let joined = false;
    if (traffic.cops.length < most && allowSpawn && Math.abs(view.rel) < 0.4) {
      const path = view.path;
      const road = this.district.graph.links[Math.floor((-path.id-1)/2)];
      const lane = road.twoWay ? road.lanes/2 : Math.floor((road.lanes-1)/2);
      for (const back of CHASE.street.back) {
        const s = view.s - back;
        if (s < 30 || path.len-s < 35 || isVenueRoad(road.label)) continue;
        const pt = path.at(s,path.laneCenter(lane));
        if ((pt.x-view.x)*Math.sin(view.psi)+(pt.z-view.z)*Math.cos(view.psi) > -50) continue;
        if (traffic.cars.some(c=>Math.hypot(pt.x-c.x,pt.z-c.z)<22)) continue;
        const c = traffic.addKind(kind,path,s,lane,Math.max(0,view.v*0.97));
        if (c) {
          joined = true;
          // The initial tail is already driving down the street. Later
          // arrivals still enter at the player's pace, capped at 14 m/s.
          c.v = this.district.time === 0 ? 10 : Math.min(c.v,14);
          break;
        }
      }
    }
    for (const unit of traffic.cops) {
      local.pursue(unit,view.path);
      if (unit.order) { unit.v0 = unit.order.v; continue; }      // (in front of you, under orders: Street.ts)
      // Keep a distant patrol in the chase, then ease it back to its heat
      // speed over the last 80–30 m. The ordinary signal and gap limits
      // still apply. No catch-up when the patrol is alongside or ahead.
      const behind = (view.x-unit.x)*Math.sin(view.psi) + (view.z-unit.z)*Math.cos(view.psi);
      unit.v0 = 15 + cruise + Math.max(0,Math.min(4,(behind-30)*0.08))*quick;
    }
    return joined;
  }
}
