// A cash drop should offer a choice the driver can actually take on the next block.
import type { StreetGraph } from './anaheim/StreetGraph';
import { travelLane } from './anaheim/Turnaround';
import { walk } from './anaheim/TagBot';
import { TAG, type Ring } from './copsRobbers';
import { isVenueRoad } from './venue-names';
import type { Path } from './world/Path';

type Driver = { x: number; z: number; h: number; path: Path; s: number; d: number };

export function nextCash(g: StreetGraph, holder: Driver, ring: Ring, random: () => number) {
  const inside = (x: number, z: number) => Math.hypot(x - ring.x, z - ring.z) <= ring.r - 30;
  const fx = Math.sin(holder.h), fz = Math.cos(holder.h);
  for (const reach of [105, 130, 155, 85]) {
    const w = walk(g, holder.path, holder.s, reach, 1);
    if (!w) continue;
    const p = w.path, link = g.links[(-p.id - 1) >> 1];
    if (!link || link.departure || isVenueRoad(link.label)) continue;
    const first = link.twoWay ? travelLane(link) : 0, last = p.lanes - 1;
    if (last - first < 2) continue;
    // Use a different lane, always on the same side of the median. No extra
    // bonus for taking it and the auto steering never aims at it.
    const lane = holder.d < (p.laneCenter(first) + p.laneCenter(last)) / 2 ? last : first;
    const a = p.at(w.s, p.laneCenter(lane)), dx = a.x - holder.x, dz = a.z - holder.z;
    const lateral = dz * fx - dx * fz;
    if (dx * fx + dz * fz >= TAG.DROP_NEAR && Math.hypot(dx, dz) <= TAG.DROP_FAR &&
        Math.abs(lateral) > TAG.DROP_M && Math.abs(lateral) < 17 && inside(a.x, a.z))
      return { x: a.x, y: a.y, z: a.z, lane: true };
  }
  // Narrow streets and corners use the original optional detour.
  for (let k = 0; k < 40; k++) {
    const link = g.links[Math.floor(random() * g.links.length)];
    if (!link || link.departure || isVenueRoad(link.label)) continue;
    const path = link.path();
    if (path.len < 30) continue;
    const a = path.at(path.len * (.3 + .4 * random()), path.laneCenter(travelLane(link)));
    const dx = a.x - holder.x, dz = a.z - holder.z, d = Math.hypot(dx, dz);
    if (d < TAG.DROP_NEAR || d > TAG.DROP_FAR || fx * dx + fz * dz <= -.2 * d) continue;
    let safe = true;
    for (let i = 0; i < path.n; i++) if (!inside(path.xs[i], path.zs[i])) { safe = false; break; }
    if (safe) return { x: a.x, y: a.y, z: a.z, lane: false };
  }
  return null;
}

/** Warn before the boundary while the driver still has a choice of streets. */
export function edgeAhead(ring: Ring, p: { x: number; z: number; psi: number }) {
  const dx = p.x - ring.x, dz = p.z - ring.z;
  const ahead = dx * Math.sin(p.psi) + dz * Math.cos(p.psi);
  if (ahead < 0) return null;
  const left = Math.sqrt(Math.max(0, ring.r ** 2 - dx * dx - dz * dz + ahead * ahead)) - ahead;
  return left > 0 && left < 145 ? Math.ceil(left / 10) * 10 : null;
}
