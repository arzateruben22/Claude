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
    if (!link || link.closed || link.departure || isVenueRoad(link.label)) continue;
    const first = link.twoWay ? travelLane(link) : 0, last = p.lanes - 1;
    if (last <= first) continue;
    // Use a different lane, always on the same side of the median. No extra
    // bonus for taking it and the auto steering never aims at it.
    const lane = holder.d < (p.laneCenter(first) + p.laneCenter(last)) / 2 ? last : first;
    const a = p.at(w.s, p.laneCenter(lane)), dx = a.x - holder.x, dz = a.z - holder.z;
    const lateral = dz * fx - dx * fz;
    if (dx * fx + dz * fz >= TAG.DROP_NEAR && Math.hypot(dx, dz) <= TAG.DROP_FAR &&
        Math.abs(lateral) > TAG.LANE_M + .35 && Math.abs(lateral) < 17 && inside(a.x, a.z))
      return { x: a.x, y: a.y, z: a.z, lane: true, roadId: p.id, laneIndex: lane };
  }
  // Narrow streets and corners use the original optional detour.
  for (let k = 0; k < 40; k++) {
    const link = g.links[Math.floor(random() * g.links.length)];
    if (!link || link.closed || link.departure || isVenueRoad(link.label)) continue;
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
export function edgeAhead(ring: Ring, p: { x: number; z: number; psi: number }, reach = 145) {
  const dx = p.x - ring.x, dz = p.z - ring.z;
  const ahead = dx * Math.sin(p.psi) + dz * Math.cos(p.psi);
  if (ahead < 0) return null;
  const left = Math.sqrt(Math.max(0, ring.r ** 2 - dx * dx - dz * dz + ahead * ahead)) - ahead;
  return left > 0 && left < reach ? Math.ceil(left / 10) * 10 : null;
}

// A divided street may have a long stretch with no turn. Only point to an
// exit that exists, can be entered from this side and leads back into play.
export function escapeTurn(g: StreetGraph, path: Path, s: number, ring: Ring, distance: number) {
  let ahead = path.len - s;
  for (let n = 0; n < 5 && ahead < distance && ahead <= 120; n++) {
    const link = g.links[(-path.id - 1) >> 1];
    if (!link) break;
    const node = path.id % 2 ? link.to : link.from, h = path.heading(path.len);
    let straight: Path | null = null, best = .8;
    for (const road of g.nodes.get(node) ?? []) {
      if (road === link || road.closed || road.departure || isVenueRoad(road.label)) continue;
      const q = road.from === node ? road.path(false) : road.twoWay && road.to === node ? road.path(true) : null;
      if (!q) continue;
      const angle = h - q.heading(0), cos = Math.cos(angle);
      if (cos > best) { straight = q; best = cos; }
      if (cos < -.55 || cos > .65 || q.len < 25) continue;
      const a = q.at(Math.min(72, q.len), q.laneCenter(travelLane(road)));
      if (Math.hypot(a.x - ring.x, a.z - ring.z) < ring.r - 30)
        return { side: Math.sin(angle) < 0 ? 'left' : 'right', metres: Math.max(0, Math.round(ahead / 10) * 10) };
    }
    if (!straight) break;
    ahead += straight.len;
    path = straight;
  }
  return null;
}

// The last crossing can be an entire block before the edge, e.g. on
// South State College approaching Orangewood. Offer the turn while the
// driver can still take it. Without a real turn, leave the view clear
// until the original 145 m warning. A cash lane is still a choice.
export function ringGuide(g: StreetGraph, path: Path, p: { x: number; z: number; psi: number; s: number }, ring: Ring) {
  const edge = edgeAhead(ring, p, 275);
  if (!edge) return null;
  const turn = escapeTurn(g, path, p.s, ring, edge);
  if (!turn && edge > 150) return null;
  return { edge, turn };
}

// Match the warning to a visible gold boundary on the existing heading-up map.
export function zoneMap(g: CanvasRenderingContext2D, tx: (x: number, z: number) => [number, number],
                        width: number, k: number, dpr: number, ring: Ring) {
  const [x, y] = tx(ring.x, ring.z);
  g.save();
  g.beginPath(); g.rect(0, 0, width, width); g.moveTo(x + ring.r * k, y);
  g.arc(x, y, ring.r * k, 0, Math.PI * 2);
  g.fillStyle = '#ffae143d'; g.fill('evenodd');
  g.beginPath(); g.arc(x, y, ring.r * k, 0, Math.PI * 2);
  g.lineWidth = 3 * dpr; g.strokeStyle = '#ffcb31'; g.stroke();
  // The car is at 50%, 62% on this heading-up map. Indicate the nearest
  // way back even when the circle itself is too far off the map to see.
  const dx = x - width * .5, dy = y - width * .62, d = Math.hypot(dx, dy);
  if (d > ring.r * k && width > 0) {
    g.translate(width * .5, width * .62);
    g.rotate(Math.atan2(dy, dx));
    g.scale(width / 76, width / 76);
    g.beginPath(); g.moveTo(15, -5); g.lineTo(21, 0); g.lineTo(15, 5);
    g.lineWidth = 6; g.strokeStyle = '#0b1124'; g.stroke();
    g.lineWidth = 3; g.strokeStyle = '#ffdc66'; g.stroke();
  }
  g.restore();
}
