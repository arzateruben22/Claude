import type { PlayerView, Traffic } from '../traffic/Traffic';
import type { Path } from '../world/Path';
import type { District } from './District';
import { STOP, approaches, canDrive } from './Signals';

export const STREET_CHASES = [
  { label:'Anaheim: Platinum Triangle', name:'Platinum Triangle', metres:1000 },
  { label:'Anaheim: Harbor Blvd', name:'Harbor Blvd', metres:1600 },
];

// Only an explicit challenge owns one of these. The freeway pursuer, pickups,
// roadblocks and score tables have no role on the surface streets.
export class StreetChase {
  private path?: Path;
  private phaseHeading?: number;
  private clearAt = 0;
  stopAt = -1;
  waiting = false;

  constructor(readonly district:District, readonly route:typeof STREET_CHASES[number]) {}

  // Help brake for an amber or red signal. Crosswalks open four seconds after
  // amber. Once committed to the junction, keep moving to clear the crossing.
  brake(path:Path, s:number, v:number) {
    const {graph,time} = this.district;
    if (this.path !== path) {
      this.path = path;
      const link = graph.links[Math.floor((-path.id-1)/2)];
      const signal = approaches(graph,link).find(a=>a.path === path);
      this.phaseHeading = signal ? path.heading(path.len-11) : undefined;
    }
    const line = path.len - STOP - 2.5, gap = line-s;
    this.stopAt = -1;
    if (this.phaseHeading !== undefined && gap >= 0 && !canDrive(this.phaseHeading,time)) {
      this.stopAt = line;
      if (gap < 90) this.clearAt = time + 5; // include the queue pulling away
    }
    this.waiting = time < this.clearAt;
    if (this.stopAt < 0 || v < 0) return 0;
    const target = Math.sqrt(10 * Math.max(0,gap-0.5));
    return gap < 0.6 ? 1 : Math.min(1,Math.max(0,(v-target)*0.65));
  }

  goal(distance:number, s:number) {
    if (this.stopAt >= 0 && this.stopAt-s < 90) return this.stopAt-s < 2 ? "Wait for green" : "Signal · " + Math.ceil(this.stopAt-s) + " m";
    return Math.max(0,Math.ceil(this.route.metres-distance)) + " m left";
  }

  // One marked unit. Preload the first behind the player, never across opposing
  // lanes. Replacements must be out of sight, clear of traffic and off junctions.
  patrol(traffic:Traffic, view:PlayerView, heat:number, allowSpawn:boolean) {
    const local = this.district.traffic;
    if (traffic.cops.length && !traffic.cars.includes(traffic.cops[0])) traffic.cops.length = 0;
    if (!traffic.cops.length && allowSpawn && Math.abs(view.rel) < 0.4) {
      const path = view.path;
      const road = this.district.graph.links[Math.floor((-path.id-1)/2)];
      const lane = road.twoWay ? road.lanes/2 : Math.floor((road.lanes-1)/2);
      for (const back of [60,85,110]) {
        const s = view.s - back;
        if (s < 30 || path.len-s < 35 || road.label === 'Lot 57') continue;
        const pt = path.at(s,path.laneCenter(lane));
        if ((pt.x-view.x)*Math.sin(view.psi)+(pt.z-view.z)*Math.cos(view.psi) > -50) continue;
        if (traffic.cars.some(c=>Math.hypot(pt.x-c.x,pt.z-c.z)<22)) continue;
        if (traffic.spawnCop(view,back,lane)) {
          const c = traffic.cops[0];
          c.v = Math.min(c.v,14);
          break;
        }
      }
    }
    const unit = traffic.cops[0];
    if (unit) {
      local.pursue(unit,view.path);
      unit.v0 = 15 + heat;
    }
  }
}
