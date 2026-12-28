// A curb, not a new private road. Keep both directions of the actual Dupont
// link and stop the guide at the crossing, never the car.
import { DUPONT_KERB, DUPONT_X, FORECOURT } from '../onfoot/venues/house/def';
import { StreetDirections } from './anaheim/StreetDirections';
import type { Link, StreetGraph } from './anaheim/StreetGraph';
import type { Network } from './world/Network';
import type { Path } from './world/Path';
import { STUDIO } from './venues';

export const STUDIO_ROAD = 'South Dupont Drive';
export const studioCurb = (path: Path, x: number, z: number) =>
  path.label === STUDIO_ROAD && Math.abs(x-DUPONT_X) < DUPONT_KERB + 0.2 && Math.abs(z-FORECOURT.z) <= 16;

interface Step { link: Link; back: boolean; previous?: Step; cost: number }

// StreetDirections handles the distance, arrows, missed turns and HUD. Its
// built-in goals are freeway entrances and private aisles. This goal lies part
// way along an ordinary through street, including when already driving on it.
export class StudioDirections extends StreetDirections {
  constructor(private readonly streets: StreetGraph, net: Network) {
    super(streets, net, STUDIO);
  }
  override plan(path: Path, s: number) {
    this.legs.length = 0;
    const link = this.streets.links[Math.floor((-path.id-1)/2)];
    if (!link) return false;
    const start: Step = { link, back: path.id % 2 === 0, cost: -s };
    const pending = [start], closed = new Set<number>();
    let best = Infinity, last: Step | undefined, end = 0;
    while (pending.length) {
      let index = 0;
      for (let i=1; i<pending.length; i++) if (pending[i].cost < pending[index].cost) index = i;
      const step = pending.splice(index,1)[0], { link, back, cost } = step;
      if (cost >= best) break;
      const key = link.id*2 + Number(back);
      // If we missed the turn, the return trip may use the initial link again.
      if (closed.has(key) || link.departure) continue;
      if (step !== start) closed.add(key);
      if (link.label === STUDIO_ROAD) {
        const p = link.path(back);
        const station = p.project(DUPONT_X, FORECOURT.z, p.len/2).s;
        const q = p.sample(station);
        if (station >= 0 && station <= p.len && Math.hypot(q.x-DUPONT_X, q.z-FORECOURT.z) < 1 &&
            (step !== start || s <= station+8) && cost+station < best) {
          best = cost+station; last = step; end = station;
        }
      }
      const node = back ? link.from : link.to, pts = link.data;
      let len = step === start ? path.len : 0;
      if (step !== start) for (let i=4; i<pts.length; i+=2) len += Math.hypot(pts[i]-pts[i-2],pts[i+1]-pts[i-1])/10;
      let onward = false;
      for (const next of this.streets.nodes.get(node) ?? []) {
        if (next === link || (next.from !== node && !next.twoWay)) continue;
        pending.push({ link:next, back:next.from!==node, previous:step, cost:cost+len });
        onward = true;
      }
      if (!onward && step === start && link.twoWay) pending.push({ link, back:!back, previous:step, cost:cost+len });
    }
    for (let v: Step | undefined = last; v; v = v.previous) {
      const p = v.link.path(v.back);
      this.legs.unshift({ path:p, end:v === last ? end : p.len });
    }
    return !!last;
  }
}
