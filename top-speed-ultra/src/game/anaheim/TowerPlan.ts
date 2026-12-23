// Anaheim neon pass 2 (owner, 2026-12-20; owner-refs/briefs/anaheim-neon-pass2-2026-12-20.md): where the megatowers
// stand. Every tower stands on the roof of a real building of the extract that the district actually builds: inset
// inside that rectangle and starting at its roofline, so the building is the podium and keeps the only collider.
// Nothing here touches the ground, a road or a route. tools/anaheim-towers writes this plan to
// src/data/anaheim/towers.json (the game reads only the file); tests/anaheim-neon2.mjs derives it again and compares.
import type { StreetGraph, Link } from './StreetGraph';
import { TILE, key } from './StreetGraph';
import { lotClear } from './Blocks';
import { hasPlan } from './Footprints';
import { mix } from './Cyber';
import { CANTINA_GROUND } from './Claudina';
import { BAR_POINT } from './VenueLots';
import { ORIGIN as LOT57, SITE, inVenue } from '../../onfoot/lot57/coords';
import { BALLPARK, MAPPED_PARK } from '../../onfoot/schefller/plan';
import { clamp } from '../util';

export const CORRIDORS = /Lincoln Avenue|Harbor Boulevard|Katella Avenue|State College Boulevard/;
export const BOWL = { x: LOT57.x + BALLPARK.x, z: LOT57.z + BALLPARK.z, r: 190 };
// [x dm, z dm, width dm, depth dm, angle mrad (the lot's own A), base (the podium's roof) dm, height m, seed]
export type TowerRow = number[];
// [x0 dm, z0 dm, x1 dm, z1 dm, y dm, width dm]
export type BridgeRow = number[];
export const TOWER_CAP = 230, BRIDGE_CAP = 24;

// No tower on a venue: Vega & Vinnie's and its ground, the cantina, the Lot 57 and Diamond compound, the ballpark bowl.
export function venueNear(x:number, z:number, pad:number) {
  const [a, b, c, d] = CANTINA_GROUND, lx = x - LOT57.x, lz = z - LOT57.z;
  if (x > a - pad && x < c + pad && z > b - pad && z < d + pad) return true;
  if (lx > SITE.x0 - pad && lx < SITE.x1 + pad && lz > SITE.z0 - pad && lz < SITE.z1 + pad) return true;
  if (inVenue(lx, lz)) return true;
  if (Math.hypot(x - BAR_POINT[0], z - BAR_POINT[1]) < 60 + pad) return true;
  return Math.hypot(x - BOWL.x, z - BOWL.z) < BOWL.r + pad ||
    Math.hypot(lx - MAPPED_PARK.x, lz - MAPPED_PARK.z) < BOWL.r + pad;
}
// How far (m) a point is from the nearest of the four corridors' centre lines (links in its own and the eight tiles round it).
export function corridorGap(g:StreetGraph, x:number, z:number) {
  let best = Infinity;
  const seen = new Set<Link>();
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const r of g.near(x + i * TILE, z + j * TILE)) {
    if (seen.has(r) || !CORRIDORS.test(r.label) || r.departure || r.arrival) continue;
    seen.add(r);
    const p = r.path(), q = p.project(x, z, p.len / 2);
    best = Math.min(best, Math.hypot(q.s - clamp(q.s, 0, p.len), q.d));
  }
  return best;
}
// The Lincoln tower canyon (set piece B): downtown Lincoln, about 600 m.
export const CANYON = { x0: -8080, x1: -7430, z0: -13010, z1: -12830 };
const inCanyon = (x:number, z:number) => x > CANYON.x0 && x < CANYON.x1 && z > CANYON.z0 && z < CANYON.z1;

export function planTowers(g:StreetGraph):{ towers:TowerRow[]; bridges:BridgeRow[] } {
  interface Cand { row:TowerRow; score:number; x:number; z:number; h:number; r:number }
  const picked:Cand[] = [];
  for (const [id, lots] of g.lots) {
    const here:Cand[] = [];
    let canyon = false;
    for (const data of lots) {
      const [X, Z, W, D, H, A] = data;
      const x = X / 10, z = Z / 10, w = W / 10, d = D / 10;
      if ((X === -51147 && Z === -83511) || (X === -66456 && Z === -93770)) continue;   // (replaced lots: Blocks.blocks)
      if (w * d < 170 || Math.min(w, d) < 11 || hasPlan(data)) continue;
      if (venueNear(x, z, Math.hypot(w, d) / 2 + 12)) continue;
      if (g.onReturn(x, z, Math.hypot(W, D) / 20) || !lotClear(g, data)) continue;
      const seed = mix(Math.abs((X * 57 + Z * 13) | 0) + 4099), gap = corridorGap(g, x, z);
      const near = gap < 75 + Math.max(w, d) / 2, deep = inCanyon(x, z);
      // (pass 4, step 3: nearer and taller at the ends of the views. A small roof, 170 m2 up, carries a tower only right
      // on a corridor, within 55 m of its centre line; everywhere else pass 2's 260 m2 and 13 m stand)
      if ((w * d < 260 || Math.min(w, d) < 13) && gap > 55) continue;
      // (off the corridors: the brief's 400 m2 and one tile in four; on them a smaller roof will do)
      if (!near && (w * d < 400 || mix(id * 31 + 17) % 4)) continue;
      canyon ||= deep;
      const roof = clamp(H / 10, 4, 40) + 0.18;
      const tw = clamp(Math.min(w * 0.7, w - 5), 10, 44), td = clamp(Math.min(d * 0.7, d - 5), 10, 44);
      // 60 to 220 m: most are mid-rise slabs, a few are giants; the canyon and the corridors stand taller.
      const u = (seed % 1000) / 1000;
      const height = Math.round(60 + (deep ? 85 : near ? 52 : 0) + (130 - (deep ? 40 : 0)) * u * u * (near ? 1 : 0.6));
      // (nearest first on a corridor: a tower beside the street closes the view; then the larger roof)
      const close = near ? Math.max(0, 75 - gap) * 40 : 0;
      here.push({ row: [X, Z, Math.round(tw * 10), Math.round(td * 10), A, Math.round(roof * 10), Math.min(220, height), seed % 4096],
        score: (deep ? 3e6 : near ? 1e6 : 0) + w * d + close, x, z, h: Math.min(220, height), r: Math.hypot(tw, td) / 2 });
    }
    here.sort((a, b) => b.score - a.score);
    const quota = canyon ? 5 : here[0]?.score >= 1e6 ? 3 : 1;
    picked.push(...here.slice(0, quota));
  }
  picked.sort((a, b) => b.score - a.score || a.row[0] - b.row[0] || a.row[1] - b.row[1]);
  const chosen = picked.slice(0, TOWER_CAP);
  // Sky bridges: between two towers 26 to 80 m apart, 34 to 52 m up (never less than 30 m above a road: the ground
  // is 0), above both podiums and below both tops. Each tower carries at most one.
  const bridges:BridgeRow[] = [], used = new Set<Cand>();
  for (const a of chosen) for (const b of chosen) {
    if (bridges.length >= BRIDGE_CAP) break;
    if (a === b || used.has(a) || used.has(b) || a.row[0] > b.row[0]) continue;
    const dist = Math.hypot(a.x - b.x, a.z - b.z);
    if (dist < 26 || dist > 80) continue;
    const y = 34 + (mix(a.row[7] * 7 + b.row[7]) % 18), base = Math.max(a.row[5], b.row[5]) / 10;
    if (y < base + 8 || y > Math.min(a.h, b.h) + Math.min(a.row[5], b.row[5]) / 10 - 12) continue;
    used.add(a); used.add(b);
    bridges.push([a.row[0], a.row[1], b.row[0], b.row[1], y * 10, 46]);
  }
  return { towers: chosen.map(c => c.row), bridges };
}
export { key };
