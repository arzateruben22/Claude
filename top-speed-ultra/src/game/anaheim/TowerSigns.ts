// Anaheim neon pass 2: the signs the megatowers carry (Skyline.ts draws the towers themselves): a stacked vertical
// sign 12 to 40 m tall up one corner, a video wall over the podium on the face toward the street, and one of the
// game's own boards on a side face. They belong to no tile: the district hands the ones near the car to the one sign
// mesh with the window's own (Neon.update's `extra`). Our brands and the invented names only.
import type { StreetGraph } from './StreetGraph';
import { TOWERS } from './Skyline';
import { BLADES, BLADE0, BOARD0, NAMES20, artOf, type NeonSign, type Glint } from './Neon';
import { mix } from './Cyber';
import { clamp } from '../util';

// the words a video wall's ticker runs: the game's own
const TICKERS = [NAMES20 + 13, NAMES20 + 14, NAMES20 + 15, 27, 24];
export interface TowerSet { signs:NeonSign[]; glints:Glint[] }
const cache = new Map<number, TowerSet>();

// The face of tower i that looks at the nearest street: 0 (+z in the tower's frame), 1 (+x), 2 (-z), 3 (-x).
function front(g:StreetGraph, x:number, z:number, a:number) {
  let best = Infinity, face = 0;
  for (const road of g.near(x, z)) {
    const p = road.path(), q = p.project(x, z, p.len / 2), at = p.sample(clamp(q.s, 0, p.len));
    const dx = at.x - x, dz = at.z - z, d = dx * dx + dz * dz;
    if (d >= best) continue;
    best = d;
    const u = dx * Math.cos(a) - dz * Math.sin(a), v = dx * Math.sin(a) + dz * Math.cos(a);
    face = Math.abs(u) > Math.abs(v) ? (u > 0 ? 1 : 3) : (v > 0 ? 0 : 2);
  }
  return face;
}
export function towerSet(g:StreetGraph, i:number):TowerSet {
  const hit = cache.get(i);
  if (hit) return hit;
  const r = TOWERS[i], x = r[0] / 10, z = r[1] / 10, w = r[2] / 10, d = r[3] / 10, a = -r[4] / 1000, base = r[5] / 10, H = r[6];
  const hash = mix(r[7] * 2654435 + i * 97), signs:NeonSign[] = [], glints:Glint[] = [];
  const f = front(g, x, z, a), phase = (hash % 1024) / 1024;
  // face k: its outward heading, half its width, and how far it stands from the tower's centre
  const face = (k:number) => ({ h: a + k * Math.PI / 2, half: (k % 2 ? d : w) / 2, out: (k % 2 ? w : d) / 2 });
  const low = 0.4 * H;                                   // everything hangs on the lowest segment (the full plan)
  // the video wall, over the podium on the street face
  if (hash % 4 !== 0) {
    const F = face(f), sw = Math.min(F.half * 1.7, 20), st = Math.min(sw * 0.56, low - 6);
    const nx = Math.sin(F.h), nz = Math.cos(F.h), y = base + 4 + st / 2, cell = TICKERS[(hash >>> 3) % TICKERS.length];
    signs.push({ x: x + nx * (F.out + 0.12), z: z + nz * (F.out + 0.12), y, h: F.h, w: sw, t: st, cell, two: false, phase, video: 1 + (hash >>> 6) % 3 });
    const colour = artOf(cell).colour;
    glints.push({ x: x + nx * (F.out + 9), z: z + nz * (F.out + 9), colour, width: 1.1, reach: 26, y });
    glints.push({ x: x + nx * (F.out + 7), z: z + nz * (F.out + 7), colour, width: 0.5, reach: 1, pool: 12 });
  }
  // one of the game's own boards high on the next face round
  if ((hash >>> 9) % 3 !== 0) {
    const F = face((f + 1 + 2 * ((hash >>> 11) & 1)) % 4), sw = Math.min(F.half * 1.7, 22), st = sw / 2;
    const nx = Math.sin(F.h), nz = Math.cos(F.h), y = base + Math.max(st / 2 + 3, low - st / 2 - 2);
    signs.push({ x: x + nx * (F.out + 0.12), z: z + nz * (F.out + 0.12), y, h: F.h, w: sw, t: st, cell: BOARD0 + (hash >>> 13) % 5, two: false, phase });
  }
  // the stacked sign up the street face's corner, at right angles to the wall: both faces read along the street
  {
    const F = face(f), t = clamp(H * 0.2, 12, Math.min(40, low - 3)), sw = t / 4, side = (hash >>> 16) & 1 ? 1 : -1;
    const nx = Math.sin(F.h), nz = Math.cos(F.h), u = side * (F.half - 0.3), out = F.out + sw / 2 + 0.4;
    const bx = x + nx * out + nz * u, bz = z + nz * out - nx * u, b = (hash >>> 17) % BLADES.length, y = base + 3 + t / 2;
    signs.push({ x: bx, z: bz, y, h: F.h + Math.PI / 2, w: sw, t, cell: BLADE0 + b, two: true, phase });
    glints.push({ x: bx + nx * 6, z: bz + nz * 6, colour: BLADES[b].colour, width: 0.8, reach: 26, y });
  }
  const set = { signs, glints };
  cache.set(i, set);
  return set;
}
// The towers' signs within `reach` metres of (x, z), nearest first, at most `cap` towers.
export function towerSigns(g:StreetGraph, x:number, z:number, reach = 620, cap = 40):TowerSet {
  const near:[number, number][] = [];
  TOWERS.forEach((r, i) => { const dd = Math.hypot(r[0] / 10 - x, r[1] / 10 - z); if (dd < reach) near.push([dd, i]); });
  near.sort((p, q) => p[0] - q[0]);
  const out:TowerSet = { signs: [], glints: [] };
  for (const [, i] of near.slice(0, cap)) { const s = towerSet(g, i); out.signs.push(...s.signs); out.glints.push(...s.glints); }
  return out;
}
