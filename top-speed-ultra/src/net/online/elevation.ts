// Free Drive's district is flat relative to the ramp that opens it. Exchange a
// single road datum and the car's separate height above its tyres' contact
// plane. Neither the sender's entrance nor the camera's origin is a wire ID.
import type { Game } from '../../game/Game';
import type { Path } from '../../game/world/Path';
import type { District } from '../../game/anaheim/District';
import exits from '../../data/anaheim/drive-exits.json';

// StreetGraph's unanchored plane. The bake and tests compare this to the
// runtime graph. Keep the 3D world and its large JSON imports out of clients.
const east=0.00276, south=-0.00234;
export const datum=47.15+east*6400+south*10600;
const plane=(x:number,z:number)=>datum+east*x+south*z;
const smooth=(v:number)=>{const u=Math.min(1,Math.max(0,v));return u*u*(3-2*u);};
const cuts:Record<number,number[]>=exits;
const EASE=120;
type Pose = {x:number;y:number;z:number;lift:number};
type Drive = {
  path: Path;
  phys: {x:number;y:number;z:number;s:number;altitude:number};
  city?:District|null;
  approach?: {city:District;ramp:Path};
  departure?: {city:District;roadLift:number};
};
type Entrance = {ramp:Path;station:number;start?:number;rise:number};

export function arrivalHeight(p:Path,s:number,y:number,exit=cuts[p.id]) {
  // A through path can be reused beyond its earlier city exit (#60).
  if (!exit || s>exit[2]) return y;
  const seam=Math.min(p.end,exit[2])-30;
  const span=Math.min(EASE,seam);
  if (s<=seam-span || span<=0) return y;
  // Captures between the crossing and the next path lookup (including a
  // jump over the seam) must also line up with the last district sample.
  const a=p.sample(s);
  return y+(plane(a.x,a.z)-y)*smooth((s-seam+span)/span);
}

export function departureWeight(d:Entrance,x:number,z:number,s:number) {
  const start=d.start??0;
  return smooth((d.ramp.project(x,z,start+s).s-start)/d.station);
}

export function roadPose(game:Game | Drive):Pose {
  const {city,path,phys:p}=game as Drive;
  const {x,z,altitude:lift}=p;
  const floor=p.y-lift;
  if (!city) return {x,y:arrivalHeight(path,p.s,floor),z,lift};
  const d=city.graph.links[(-path.id-1)>>1]?.departure;
  const offset=city.graph.base-datum;
  // Game.updateDeparture lifts the whole district toward the on-ramp as
  // this driver joins it. Cancel that lift and apply the shared one.
  const rise=d ? (d.rise+offset)*departureWeight(d,x,z,p.s) : 0;
  return {x,y:floor-offset-city.lift+rise,z,lift};
}

export function localHeight(game:Game | Drive,p:Pose) {
  const g=game as Drive, city=g.city??g.approach?.city??g.departure?.city;
  const floor=plane(p.x,p.z), shift=city ? city.graph.base-datum+city.lift : 0;
  const ramp=g.approach?.ramp??g.path;
  if (cuts[ramp.id]) {
    const seam=Math.min(ramp.end,cuts[ramp.id][2])-30;
    const q=ramp.project(p.x,p.z,g.path===ramp?g.phys.s:seam);
    if (q.s>=0 && q.s<=seam && q.d>=ramp.paveL-.4 && q.d<=ramp.paveR+.4) {
      const y=ramp.height(q.s), shared=arrivalHeight(ramp,q.s,y);
      if (Math.abs(shared-p.y)<.25) return p.y+y-shared+p.lift;
    }
  }
  if (city) {
    if (Math.abs(p.y-floor)<.08) return p.y+shift+p.lift;
    // A driver can be halfway along an on-ramp while our district is still
    // at its original elevation. Recover the ramp's contribution by position.
    for (const link of city.graph.ramps) {
      const d=link.departure!;
      const row=link.data;
      if (Math.hypot(p.x-row[2]/10,p.z-row[3]/10)>d.station+12) continue;
      const path=link.path(), q=path.project(p.x,p.z,path.len/2);
      if (q.s<0 || q.s>d.station+1 || Math.abs(q.d)>link.halfWidth(q.s)+.4) continue;
      const shared=(d.rise+city.graph.base-datum)*departureWeight(d,p.x,p.z,q.s);
      if (Math.abs(p.y-floor-shared)<.25) return p.y-shared+shift+p.lift;
    }
  }
  return p.y+(g.departure?.roadLift??0)+p.lift;
}
