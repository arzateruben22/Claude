// Anaheim neon pass 3 (owner-refs/briefs/anaheim-neon-pass3-2026-12-21.md, sections 1 and 2): where the street kit,
// the people and the parked cars go. Deterministic: everything is by hash of the building's seed and the face, called
// from the face loops in Blocks.building and Footprints.footprint and, for the street life, once per tile from
// StreetMesh.tile. Records only (Kit.ts draws them).
// Clearances (tests/anaheim-neon3.mjs checks them): nothing below 5.5 m within 0.5 m of any link's paved width (the
// player's car is clamped to the paved width, so nothing here needs a collider); people 0.6 m clear; nothing on a venue
// (Vega & Vinnie's ground, the cantina, the Lot 57 and Diamond compound, the ballpark bowl) or a venue's road.
import type { Batch } from './StreetMesh';
import { key, TILE, type Link, type StreetGraph } from './StreetGraph';
import { F_BLOCK, F_AWNING, F_PARKED, K, pack565 } from './Kit';
import { crowdBits, dressCode, lampCode, signCode, wardrobe } from './Crowd';
import { crownOf, signIndex, TREE_STRIDE, treeLampCode, treeSignCode } from './Trees';
import { venueNear } from './TowerPlan';
import { isVenueRoad } from '../venue-names';
import { drivewayAt } from './Forecourts';
import { outerRows } from './OuterRows';
import { outlineOf } from './Footprints';
import { artOf, type NeonSign } from './Neon';
import { mix } from './Cyber';
import fixtures from '../../data/anaheim/furniture.json';
import courts from '../../data/anaheim/forecourts.json';
import { CLAUDINA } from './Claudina';

export const CLEAR = 0.5, PEOPLE_CLEAR = 0.6, KERB_CLEAR = 1.5, HIGH = 5.5;
const R0 = 0, R1 = 1, R2 = 2;
const h01 = (n:number) => (mix(n) % 10007) / 10007;

let nearest:ReturnType<StreetGraph['near']>[number] | null = null;
// The last answers, by the exact point: a wall's pieces stand floor over floor on the same spot of the ground. (The streets'
// widths are settled when the graph is built; another graph starts afresh.)
const ASKED = 512, askX = new Float64Array(ASKED).fill(NaN), askZ = new Float64Array(ASKED), told = new Float64Array(ASKED);
let askedOf:StreetGraph | null = null;
/** how far (m) a point is from the nearest link's paved width (negative: on it) */
export function pavedGap(g:StreetGraph, x:number, z:number) {
  if (askedOf !== g) { askedOf = g; askX.fill(NaN); nearest = null; }
  const slot = (Math.imul(Math.round(x * 64), 73856093) ^ Math.imul(Math.round(z * 64), 19349663)) >>> 23;
  if (askX[slot] === x && askZ[slot] === z) return told[slot];
  // (the street that was nearest last time first: the next question is nearly always a step along the same wall, and most of
  // the tile's other streets then need no exact measure. The answer is the same one)
  const near = g.near(x, z), first = nearest && near.includes(nearest) ? nearest : null;
  let best = first ? first.gap(x, z, true) : Infinity;
  for (const r of near) if (r !== first && !r.farther(x, z, best)) { const m = r.gap(x, z, true); if (m < best) { best = m; nearest = r; } }
  if (g.onReturn(x, z, 0)) best = Math.min(best, -1);
  askX[slot] = x; askZ[slot] = z; told[slot] = best;
  return best;
}
/** the streets are gone (District.dispose): this kept the last graph, some 5 MB of it, for as long as the page */
export function forgetStreets() { askedOf = null; nearest = null; }
/** whether a point is within `limit` (m) of a paved width: `pavedGap(...) < limit`, without measuring the streets surely farther */
export function onPaved(g:StreetGraph, x:number, z:number, limit:number) {
  for (const r of g.near(x, z)) if (!r.farther(x, z, limit) && r.gap(x, z, true) < limit) return true;
  return limit > -1 && !!g.onReturn(x, z, 0);
}
const lotList = (g:StreetGraph, x:number, z:number) => {
  const out:number[][] = [], i0 = Math.floor(x / TILE), j0 = Math.floor(z / TILE);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const l of g.lots.get(i0 + i + 1000 * (j0 + j)) ?? []) out.push(l);
  return out;
};
/** whether a point is inside a building of the district (its fitted rectangle, or its measured outline), with a pad */
export function inBuilding(g:StreetGraph, x:number, z:number, pad = 0.3) {
  for (const l of lotList(g, x, z)) {
    const [X, Z, W, D, , A] = l, dx = x - X / 10, dz = z - Z / 10, a = -A / 1000, c = Math.cos(a), s = Math.sin(a);
    const u = dx * c - dz * s, v = dx * s + dz * c;
    if (Math.abs(u) < W / 20 + pad && Math.abs(v) < D / 20 + pad) return true;
    const o = outlineOf(l);
    if (o && Math.hypot(dx, dz) < Math.hypot(W, D) / 20 + 30) {
      let inside = false;
      for (let p = 0, q = o.length - 2; p < o.length; q = p, p += 2) {
        if ((o[p + 1] > z) !== (o[q + 1] > z) && x < (o[q] - o[p]) * (z - o[p + 1]) / (o[q + 1] - o[p + 1]) + o[p]) inside = !inside;
      }
      if (inside) return true;
    }
  }
  return false;
}

export interface Face {
  cx:number; cz:number; nx:number; nz:number;   // the face's centre at the ground, its outward normal
  half:number; span:number;                     // half its width; half the glazed span
  height:number; floors:number; step:number;    // to the roofline, storeys, storey height
  main:boolean; shop:boolean; tall:boolean; industrial:boolean; flats:boolean; house:boolean;
  near:boolean;                                 // within about 30 m of a street
  entry:number;                                 // half the door's width (0: none)
  depth:number;                                 // half the building's depth behind this face
  seed:number; rim:number;                      // the building's seed; its neon (0: none)
}
// the face's frame: u along the face (nz, -nx), out along the normal
const P = { x: 0, z: 0 };
export function at(f:Face, u:number, out:number) { P.x = f.cx + f.nz * u + f.nx * out; P.z = f.cz - f.nx * u + f.nz * out; return P; }
/** a piece on the face: u along it, y its foot, out its back's distance from the wall, w h d its size */
export function piece(b:Batch, g:StreetGraph | null, f:Face, ring:number, u:number, y:number, out:number, w:number, h:number, d:number,
               colour:number, kind:number, emit = 0, rim = 0) {
  // anything low that would come within 0.5 m of a paved width is not placed (the wall's own face is the limit)
  // (g null: the whole face is known to stand clear of every road and venue: Frontage's walls)
  if (g && y < HIGH) {
    // (review repair: all four corners, the wall side too: a side wall can stand within a paved width's reach)
    for (const s of [-1, 1]) for (const o of [out, out + d]) {
      const p = at(f, u + s * w / 2, o);
      if (onPaved(g, p.x, p.z, CLEAR)) return false;
    }
  }
  const c = at(f, u, out + d / 2);
  if (g && venueNear(c.x, c.z, 1)) return false;
  b.kit.put(F_BLOCK, ring, c.x, y + h / 2, c.z, w, h, d, Math.atan2(f.nx, f.nz), colour, kind, emit, f.seed + Math.round(u * 7), rim);
  return true;
}
/** whether a sign standing straight out from the wall at u, reaching `out`, keeps 0.5 m off every paved width (its
 * tip, both sides of its `w`-wide edge) */
export function clearOut(g:StreetGraph | null, f:Face, u:number, out:number, w:number) {
  if (g) for (const s of [-1, 1]) { const p = at(f, u + s * w, out); if (onPaved(g, p.x, p.z, CLEAR)) return false; }
  return true;
}
/** the setback: how far the face stands from the nearest paved width, measured straight out from u */
function setback(g:StreetGraph, f:Face, u:number) {
  // (coarse to 0.5 m, then the last half metre in 0.1 m steps)
  for (let o = 0.5; o < 8; o += 0.5) {
    const p = at(f, u, o);
    if (pavedGap(g, p.x, p.z) < 0.05) { for (let k = o - 0.4; k < o; k += 0.1) { const q = at(f, u, k); if (pavedGap(g, q.x, q.z) < 0.05) return k; } return o; }
  }
  return 8;
}
const PAINT = [0xd8d2c6, 0xb9b2a6, 0x8f969e, 0xcfc4b0, 0x9aa3a9];
const FABRIC = [0xd8573f, 0xe7a63b, 0x1f8a8a, 0x8e3b5c, 0x2f5d8c, 0x3c7d4a, 0xc9473a, 0x6a4c93];
const METAL = 0x2f353c, GALV = 0x9ea6ab;

/**
 * Hang the kit on one face. Returns what the caller must leave out of its own geometry: `awning` (the flat canopy the
 * awning replaces).
 */
export function kitFace(b:Batch, g:StreetGraph, f:Face) {
  const res = { awning: false };
  if (!f.near || venueNear(f.cx, f.cz, 4 + f.half)) return res;
  const hash = mix(f.seed * 7 + Math.round(f.cx * 3 + f.cz * 5));
  const paint = PAINT[hash % PAINT.length], rim = f.rim ? pack565(f.rim) : 0;
  const bayLight = (n:number) => (mix(hash + n * 13) % 3) !== 0;
  if (f.main && f.shop && f.half >= 2.5) {
    const top = Math.min(3.1, f.step - 0.25);
    // pilasters at each bay's ends, a head over the glass, sills and stall risers under it
    const bays = Math.max(1, Math.round((2 * f.span) / 4.6));
    for (let k = 0; k <= bays; k++) piece(b, g, f, R0, -f.span + (k * 2 * f.span) / bays, 0, 0, 0.34, top, 0.3, paint, K.PILASTER);
    piece(b, g, f, R0, 0, top - 0.22, 0, 2 * f.span + 0.34, 0.22, 0.34, paint, K.LEDGE);
    const door = f.entry > 0 ? Math.min(f.entry, 1.1) : 0;
    if (door) {
      // a deep door: two reveals and a soffit standing proud of the wall round a dark door with a lit transom
      for (const s of [-1, 1]) piece(b, g, f, R0, s * (door + 0.16), 0, 0, 0.3, 2.75, 0.5, paint, K.REVEAL);
      piece(b, g, f, R0, 0, 2.62, 0, 2 * door + 0.62, 0.24, 0.5, paint, K.LEDGE);
      piece(b, g, f, R0, 0, 0, 0.14, 2 * door, 2.6, 0.06, 0x1a2228, K.DOOR, 1, rim);
    }
    for (const s of [-1, 1]) {
      const a = door ? door + 0.32 : 0, w = f.span - a;
      if (w > 0.6) piece(b, g, f, R0, s * (a + w / 2), 0, 0, w, 0.48, 0.24, paint, K.SILL);
    }
    // awnings on two shops in three, one over each glazed bay (the door's bay left open), under the name board; else
    // a flat metal canopy the length of the front
    const reach = Math.min(2.0, setback(g, f, 0) - CLEAR);   // (review repair: 1.6 -> 2.0 m, so it reads from the car)
    if (hash % 3 !== 0 && reach >= 0.8) {
      const top = 3.25, drop = (top - 2.62) / 1.32, yaw = Math.atan2(f.nx, f.nz);
      const fabric = FABRIC[(hash >>> 3) % FABRIC.length], marquee = f.tall && (hash >>> 5) % 3 === 0;
      const bw = (2 * f.span) / bays;
      for (let k = 0; k < bays; k++) {
        const u = -f.span + (k + 0.5) * bw;
        if (door && Math.abs(u) < door + 0.3 && bays > 1) continue;
        const r = Math.min(reach, setback(g, f, u) - CLEAR - 0.05);
        if (r < 0.8) continue;
        const c = at(f, u, 0.02);
        b.kit.put(F_AWNING, R0, c.x, top, c.z, bw - (bays > 1 ? 0.3 : 0), drop, r, yaw, fabric, marquee ? K.MARQUEE : K.AWNING, bayLight(k) ? 1 : 0.4, (hash + k * (hash & 1)) % 4096, rim);
        res.awning = true;
      }
    } else if (reach >= 0.5) {
      piece(b, g, f, R0, 0, 2.95, 0, 2 * f.span, 0.12, Math.min(1.2, reach), METAL, K.CANOPY, 1, rim);
      res.awning = true;
    }
    // a lightbox on a bracket on one shop in three, at the end the blade sign leaves free
    // (review repair: on two shops in three, and 2.7x the area, 1.9 x 1.4 m, so it reads at chase distance)
    if (hash % 3 !== 0 && f.span > 3.2) {
      const side = (hash >>> 7) & 1 ? 1 : -1, u = side * (f.span - 0.3), y = 3.5 + ((hash >>> 9) % 3) * 0.3;
      const yaw = Math.atan2(f.nz, -f.nx), colour = f.rim || 0xff5fb0;
      // (it stands out 2 m and is below 5.5 m: its outer corners keep 0.5 m off every paved width, like piece())
      if (clearOut(g, f, u, 0.15 + 1.9, 0.15)) {
        const c = at(f, u, 0.15 + 0.95);
        b.kit.put(F_BLOCK, R0, c.x, y + 0.7, c.z, 1.9, 1.4, 0.3, yaw, colour, K.LIGHTBOX, 1, hash % 4096, rim);
        const k = at(f, u, 0.6);
        b.kit.put(F_BLOCK, R0, k.x, y + 1.36, k.z, 1.2, 0.06, 0.06, yaw, METAL, K.BRACKET);
      }
    }
    // a meter box and a conduit run up to the roof (one face in two)
    if ((hash >>> 4) % 2 === 0) {
      const u = ((hash >>> 6) & 1 ? 1 : -1) * (f.half - 0.55);
      piece(b, g, f, R1, u, 0.9, 0, 0.42, 0.62, 0.18, GALV, K.METER);
      if (f.height > 4) piece(b, g, f, R2, u + 0.3 * Math.sign(-u), 1.52, 0, 0.07, f.height - 1.6, 0.07, GALV, K.PIPE);
    }
  }
  if (f.main && f.industrial && f.half >= 3) {
    // roller doors over the door panels, their housings, a strip light over each
    const size = Math.min(2.5, f.span * 0.46);
    for (const u of [-f.span * 0.5, f.span * 0.5]) {
      piece(b, g, f, R0, u, 0, 0.14, 2 * size - 0.2, 2.75, 0.08, (hash & 1) ? 0x8b949a : 0x6d7a82, K.ROLLER);
      piece(b, g, f, R0, u, 2.75, 0.14, 2 * size, 0.42, 0.38, 0x59626a, K.ROLLERBOX);
      piece(b, g, f, R1, u, 3.5, 0, 1.3, 0.09, 0.22, 0x3a4248, K.STRIP, 1);
    }
  }
  // upper floors: a ledge at each floor line (tall or street faces), a stepped cornice at the roofline
  if ((f.tall || f.main) && !f.house) {
    const n = Math.min(8, f.floors - 1);
    for (let i = 1; i <= n; i++) piece(b, g, f, R0, 0, i * f.step - 0.1, 0, 2 * f.half + 0.12, 0.18, 0.24, paint, K.LEDGE);
    if (f.height >= 4) {
      piece(b, g, f, R0, 0, f.height - 0.32, 0, 2 * f.half + 0.3, 0.34, 0.46, paint, K.CORNICE);
      if ((hash >>> 2) % 3 !== 0) piece(b, g, f, R0, 0, f.height + 0.02, 0, 2 * f.half + 0.5, 0.2, 0.62, paint, K.CORNICE);
    }
  }
  // (review repair, must-fix 3) a big box's long walls (side walls and plain street faces): a plinth, pilasters every
  // 5-6 m up to a band course, the band, and a coping, so a 40 m wall reads by day as a made front with bays and
  // shadow lines, not a flat grey card. The pilasters are ring 2 (Ultra's inner tiles: Retro's triangle budget), the bands ring 0.
  if (!f.house && !f.tall && !(f.main && f.shop) && f.half >= 5 && f.height >= 4) {
    const bays = Math.max(2, Math.round((2 * f.half) / 5.5)), bw = (2 * f.half) / bays;
    const band = Math.min(f.height - 0.9, Math.max(3.2, f.height * 0.62));
    piece(b, g, f, R0, 0, 0, 0, 2 * f.half, 0.55, 0.12, paint, K.SILL);
    for (let k = 1; k < bays; k++) piece(b, g, f, R2, -f.half + k * bw, 0.55, 0, 0.55, band - 0.55, 0.28, paint, K.PILASTER);
    piece(b, g, f, R0, 0, band, 0, 2 * f.half + 0.1, 0.3, 0.32, paint, K.LEDGE);
    if (!f.main) piece(b, g, f, R0, 0, f.height - 0.3, 0, 2 * f.half + 0.2, 0.3, 0.36, paint, K.CORNICE);
  }
  // AC units under one bay in four on flats, hotels and offices under 8 floors (above the ground floor)
  if (f.flats && f.floors >= 2 && f.floors < 8) {
    const bays = Math.max(1, Math.round((2 * f.span) / 3.4));
    for (let i = 1; i < Math.min(f.floors, 7); i++) for (let k = 0; k < bays; k++) {
      if (mix(hash + i * 31 + k * 7) % 4) continue;
      const u = -f.span + ((k + 0.5) * 2 * f.span) / bays;
      piece(b, g, f, R1, u, i * f.step + 0.25, 0, 0.78, 0.52, 0.42, 0xb7bcbf, K.AC);
      piece(b, g, f, R2, u + 0.3, i * f.step - 0.6, 0, 0.04, 0.85, 0.04, GALV, K.PIPE);
    }
  }
  // stacked lightboxes up one end of a street face (one floor each, two to four floors): the signs standing off the
  // wall at every storey that the reference's streets are full of. Our own coloured panels: no lettering, no brand.
  if (f.main && !f.house && f.height >= 7 && f.half >= 3 && hash % 4 !== 3) {   // (review repair: 3 faces in 4, was 1 in 2)
    const side = (hash >>> 11) & 1 ? 1 : -1, u = side * (f.half - 0.75), yaw = Math.atan2(f.nz, -f.nx);
    const tubes = [0xff2bd6, 0x00e5ff, 0xffa733, 0x9a4dff, 0x1cecb8, 0xff3044];
    const n = Math.min(4, Math.max(2, Math.floor((f.height - 4) / Math.max(2.6, f.step))));
    for (let k = 0; k < n; k++) {
      const y = 4.4 + k * Math.max(2.6, f.step), h = Math.min(2.1, Math.max(2.6, f.step) - 0.5);
      if (y + h > f.height - 0.4) break;
      if (y < HIGH && !clearOut(g, f, u, 0.18 + 1.6, 0.15)) continue;
      const c = at(f, u, 0.18 + 0.8);
      b.kit.put(F_BLOCK, R0, c.x, y + h / 2, c.z, 1.6, h, 0.3, yaw, tubes[(hash >>> (k + 3)) % tubes.length], K.LIGHTBOX, 1, (hash + k * 37) % 4096, rim);
      const k2 = at(f, u, 0.15);
      b.kit.put(F_BLOCK, R0, k2.x, y + h - 0.15, k2.z, 0.6, 0.06, 0.06, yaw, METAL, K.BRACKET);
    }
  }
  // balconies on flats and hotels: a slab and a railing on one bay in three, up to the sixth floor
  if (f.flats && f.main && f.floors >= 2) {
    const bays = Math.max(1, Math.round((2 * f.span) / 3.6)), bw = (2 * f.span) / bays;
    for (let i = 1; i < Math.min(f.floors, 7); i++) for (let k = 0; k < bays; k++) {
      if (mix(hash * 3 + i * 17 + k * 5) % 3) continue;
      const u = -f.span + (k + 0.5) * bw, y = i * f.step;
      if (piece(b, g, f, R0, u, y - 0.16, 0, bw - 0.5, 0.16, 1.0, paint, K.LEDGE))
        piece(b, g, f, R1, u, y, 0.95, bw - 0.5, 1.0, 0.05, 0x40464c, K.FENCE);
    }
  }
  // a shop's upper wall: an AC unit or two over the name board
  if (f.main && f.shop && f.height >= 6.5 && f.half >= 3) {
    for (let k = 0; k < 1 + (hash % 2); k++) {
      const u = (h01(hash * 5 + k) - 0.5) * 1.6 * f.span;
      piece(b, g, f, R1, u, 4.7 + 0.3 * k, 0, 0.78, 0.52, 0.42, 0xb7bcbf, K.AC);
    }
  }
  // a downpipe at each end of the street face
  if (f.main && f.height >= 3.5 && !f.tall) for (const s of [-1, 1]) piece(b, g, f, R2, s * (f.half - 0.22), 0, 0, 0.13, f.height - 0.1, 0.13, GALV, K.PIPE);
  // roof plant on the street half of the roof: condensers, a water tank on one roof in six, a mast
  if (f.main && !f.house && f.height < 40 && f.depth > 3) {
    const n = 1 + (hash % 3), y = f.height + 0.18;
    for (let k = 0; k < n; k++) {
      const u = (h01(hash + k) - 0.5) * f.half, back = -1.5 - h01(hash * 3 + k) * Math.min(4, f.depth - 1.5);
      const c = at(f, u, back);
      b.kit.put(F_BLOCK, R2, c.x, y + 0.5, c.z, 1.3, 1.0, 1.0, Math.atan2(f.nx, f.nz), 0xa9afb2, K.CONDENSER);
    }
    if (hash % 6 === 0 && f.depth > 4) {
      const c = at(f, -0.3 * f.half, -Math.min(4.5, f.depth - 1.5));
      b.kit.put(F_BLOCK, R2, c.x, y + 1.4, c.z, 2.1, 2.4, 2.1, Math.atan2(f.nx, f.nz), 0x6b5a48, K.TANK);
      b.kit.put(F_BLOCK, R2, c.x, y + 0.1, c.z, 2.3, 0.2, 2.3, Math.atan2(f.nx, f.nz), METAL, K.MAST);
    }
    if (hash % 4 === 1) { const c = at(f, 0.4 * f.half, -2); b.kit.put(F_BLOCK, R2, c.x, y + 2, c.z, 0.08, 4, 0.08, 0, 0x9aa0a4, K.MAST); }
  }
  return res;
}
/** a blade sign's modelled housing and its two bracket arms (the sign's faces are pushed out onto the housing: s.d) */
export function bladeHousing(b:Batch, g:StreetGraph, s:NeonSign, nx:number, nz:number) {
  // (a blade low over a narrow walk keeps its flat sign: the housing would come within 0.5 m of the paved width)
  if (venueNear(s.x, s.z, 2)) return;
  if (s.y - s.t / 2 < HIGH && onPaved(g, s.x + nx * (s.w / 2 + 0.1), s.z + nz * (s.w / 2 + 0.1), CLEAR)) return;
  s.d = 0.3;
  const yaw = s.h;
  b.kit.put(F_BLOCK, R0, s.x, s.y, s.z, s.w + 0.14, s.t + 0.14, 0.28, yaw, METAL, K.HOUSING, 1, 0, pack565(artOf(s.cell).colour));
  for (const dy of [-1, 1]) {
    const y = s.y + dy * (s.t / 2 - 0.25), x = s.x - nx * (s.w / 2 + 0.2), z = s.z - nz * (s.w / 2 + 0.2);
    b.kit.put(F_BLOCK, R0, x, y, z, 0.42, 0.05, 0.05, yaw, METAL, K.BRACKET);
  }
}
/** the scaffold behind a sign standing on a roof */
export function roofScaffold(b:Batch, x:number, z:number, nx:number, nz:number, roof:number, w:number, t:number) {
  if (venueNear(x, z, 2)) return;
  b.kit.put(F_BLOCK, R0, x - nx * 0.4, roof + (t + 0.2) / 2, z - nz * 0.4, w * 0.92, t + 0.2, 0.5, Math.atan2(nx, nz), 0x3a4047, K.SCAFFOLD);
}

// -------------------------------------------------------------------------------------------------- street life
export const CORR = /Lincoln Avenue|Harbor Boulevard|Katella Avenue|State College Boulevard/;
// where the night is busiest: the plaza (Harbor and Katella), Lincoln's canyon, the ballpark's approaches
const busy = (x:number, z:number) => Math.hypot(x + 7900, z + 9450) < 700 || (z < -12500 && z > -13200 && x > -8700 && x < -7200) || Math.hypot(x + 5100, z + 8800) < 650;
const FIX:Record<number, number[]> = fixtures as Record<number, number[]>;
function nearFixture(x:number, z:number) {
  const i0 = Math.floor(x / TILE), j0 = Math.floor(z / TILE);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const pts = FIX[i0 + i + 1000 * (j0 + j)];
    if (!pts) continue;
    for (let n = 0; n < pts.length; n += 4) {
      const d = Math.hypot(pts[n + 1] / 10 - x, pts[n + 2] / 10 - z);
      if (d < (pts[n] === 0 ? 2.6 : 1.1)) return true;
    }
  }
  return false;
}
/** whether a person can stand at (x, z): off every paved width, off buildings, fixtures, driveways and the venues */
export function standable(g:StreetGraph, x:number, z:number) {
  return !onPaved(g, x, z, PEOPLE_CLEAR) && !inBuilding(g, x, z, 0.35) && !nearFixture(x, z) && !drivewayAt(x, z, 0.4) && !venueNear(x, z, 6);
}
// The same test with the tile's neighbourhood gathered once (the lots' rectangles and outlines, the fixtures): the walk
// lines are tested every metre, so this is the tile build's hot loop.
export interface Ctx { lots:{ x:number; z:number; c:number; s:number; hw:number; hd:number; r:number; o:number[] | null }[]; fix:number[] }
export function tileCtx(g:StreetGraph, id:number):Ctx {
  const j = Math.round(id / 1000), i = id - 1000 * j, lots:Ctx['lots'] = [], fix:number[] = [];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    for (const l of g.lots.get(i + a + 1000 * (j + b)) ?? []) {
      const [X, Z, W, D, , A] = l, an = -A / 1000, rr = Math.hypot(W, D) / 20 + 34;
      if (X / 10 < i * TILE - rr || X / 10 > (i + 1) * TILE + rr || Z / 10 < j * TILE - rr || Z / 10 > (j + 1) * TILE + rr) continue;
      lots.push({ x: X / 10, z: Z / 10, c: Math.cos(an), s: Math.sin(an), hw: W / 20, hd: D / 20, r: Math.hypot(W, D) / 20, o: outlineOf(l) });
    }
    for (const row of outerRows(g, i + a + 1000 * (j + b))) lots.push(row);
    const pts = FIX[i + a + 1000 * (j + b)];
    if (pts) for (let n = 0; n < pts.length; n += 4) fix.push(pts[n + 1] / 10, pts[n + 2] / 10, pts[n] === 0 ? 2.6 : 1.1);
  }
  return { lots, fix };
}
const CTX = new WeakMap<Batch, Ctx>();
export const ctxOf = (b:Batch, g:StreetGraph, id:number) => { let c = CTX.get(b); if (!c) CTX.set(b, c = tileCtx(g, id)); return c; };
export function standHere(ctx:Ctx, g:StreetGraph, x:number, z:number) {
  for (let n = 0; n < ctx.fix.length; n += 3) if (Math.abs(ctx.fix[n] - x) < ctx.fix[n + 2] && Math.abs(ctx.fix[n + 1] - z) < ctx.fix[n + 2] && Math.hypot(ctx.fix[n] - x, ctx.fix[n + 1] - z) < ctx.fix[n + 2]) return false;
  for (const l of ctx.lots) {
    const dx = x - l.x, dz = z - l.z;
    if (Math.abs(dx) > l.r + 31 || Math.abs(dz) > l.r + 31) continue;
    const u = dx * l.c - dz * l.s, v = dx * l.s + dz * l.c;
    if (Math.abs(u) < l.hw + 0.35 && Math.abs(v) < l.hd + 0.35) return false;
    const o = l.o;
    if (o) {
      let inside = false;
      for (let p = 0, q = o.length - 2; p < o.length; q = p, p += 2) {
        if ((o[p + 1] > z) !== (o[q + 1] > z) && x < (o[q] - o[p]) * (z - o[p + 1]) / (o[q + 1] - o[p + 1]) + o[p]) inside = !inside;
      }
      if (inside) return false;
    }
  }
  // (review repair) people keep 1.5 m off the paved width (the kerb), not 0.6: on Retro by night the walk and the
  // asphalt share one dark tone, and a person by the kerb read as standing in the road. (A lift of Retro's sidewalk
  // tone was tried: the posterizer turned it into a pale band across the walk and the parking lane.)
  return !venueNear(x, z, 6) && !onPaved(g, x, z, KERB_CLEAR) && !drivewayAt(x, z, 0.4);
}
// (pass 4, step 1) What lights a person or a tree after dark: the nearest signs and the nearest lamp, kept with the record
// as places, not as one colour for the whole body, so the shader can light the side that faces each, and light it less
// with distance, as the walker walks past.
/** the part of a sign nearest a height (a totem's foot, not its middle, is beside a person) */
const signAt = (s:NeonSign, y:number) => Math.max(s.y - s.t / 2, Math.min(s.y + s.t / 2, y));
const REACH = 14;
function signNear(signs:NeonSign[], x:number, z:number, y:number, reach:number, ok?:(s:NeonSign) => boolean) {
  let best = reach * reach, hit:NeonSign | null = null;
  for (const s of signs) {
    const h = signAt(s, y);
    if (h > 11.5) continue;                       // (over the roofs: past the codes' reach, and past lighting anybody)
    const d = (s.x - x) ** 2 + (s.z - z) ** 2 + (h - y) ** 2;
    if (d < best && (!ok || ok(s))) { best = d; hit = s; }
  }
  return hit;
}
function lampNear(b:Batch, x:number, z:number) {
  let best = 48 * 48, hit:{ x:number; z:number } | null = null;
  for (const l of b.lamps) { const d = (l.x - x) ** 2 + (l.z - z) ** 2; if (d < best) { best = d; hit = l; } }
  return hit;
}
const CHEST = 1.25, WALK_Y = -0.046;   // (the walk is laid at -5 cm: feet on it, not over it)
function person(b:Batch, ring:number, x:number, z:number, yaw:number, anim:number, len:number, n:number, day:boolean, keep:boolean, umb:boolean) {
  const h = (salt:number) => h01(n * 31 + salt * 977), size = 0.92 + 0.16 * h01(n * 3);
  const sin = Math.sin(yaw), cos = Math.cos(yaw), at = (t:number) => [x + sin * len * t, z + cos * len * t];
  // a bag or a backpack on about half of those walking, fewer of those standing
  const r = h(5), prop = anim === 3 ? 1 : anim === 0 ? (r < 0.26 ? 2 : r < 0.52 ? 3 : 0) : r < 0.14 ? 2 : r < 0.32 ? 3 : 0;
  const d = wardrobe(h, Math.floor(h(3) * 8) % 8, prop);
  const code = (s:NeonSign | null) => s ? signCode((s.x - x) * sin + (s.z - z) * cos, (s.x - x) * cos - (s.z - z) * sin, signAt(s, CHEST), signIndex(artOf(s.cell).colour)) : 0;
  const [ax, az] = at(len ? 0.25 : 0), [bx, bz] = at(0.75), [mx, mz] = at(0.5);
  const A = signNear(b.neon, ax, az, CHEST, REACH), B = len ? signNear(b.neon, bx, bz, CHEST, REACH) : null, l = lampNear(b, mx, mz);
  b.kit.person(ring, x, WALK_Y, z, size, yaw, dressCode(d), code(A), code(B === A ? null : B),
    crowdBits(anim, umb, day, keep, d), len, Math.floor(h01(n * 11) * 4095), l ? lampCode((l.x - x) * sin + (l.z - z) * cos, (l.x - x) * cos - (l.z - z) * sin) : 0);
}
/** the people of one tile's streets, and the parked cars in its lots (after the tile's signs are built) */
export function streetLife(b:Batch, g:StreetGraph, id:number) {
  if (id === CLAUDINA) return;
  const ctx = ctxOf(b, g, id);
  let count = 0;
  for (const road of g.cells.get(id) ?? []) {
    if (road.departure || road.arrival || isVenueRoad(road.label)) continue;
    const p = road.path(), w = road.width, corridor = CORR.test(road.label);
    for (const side of road.twoWay ? [-1, 1] : [1]) {
      // the walk line: 2.65 m out from the road's edge line, between the palms and lamps and the pylons
      let run:number[] = [];
      const flush = () => {
        if (run.length >= 2) count += walkers(b, g, ctx, road, side, run[0], run[run.length - 1], corridor);
        run = [];
      };
      for (let s = 8; s <= p.len - 8; s += 3) {
        const q = p.at(s, side * (w + 2.65));
        // (review repair) the palms and lamp masts stand 0.85 m off the walk line every 19 m from s = 17
        // (Blocks.streetside): a run ends 1.6 m before each, so nobody (nor an umbrella) walks or stands through one
        const tree = Math.abs(((s - 17) % 19 + 19) % 19 - 9.5) > 9.5 - 1.6;
        if (tree || key(q.x, q.z) !== id || !standHere(ctx, g, q.x, q.z)) { flush(); continue; }
        // (a walk is a straight segment: a run ends where the road bends)
        if (run.length && Math.abs(Math.sin(p.heading(s) - p.heading(run[0]))) > 0.03) flush();
        run.push(s);
        if (run.length > 8) flush();
      }
      flush();
    }
  }
  parked(b, g, id);
  return count;
}
function walkers(b:Batch, g:StreetGraph, ctx:Ctx, road:Link, side:number, s0:number, s1:number, corridor:boolean) {
  const p = road.path(), w = road.width, len = s1 - s0;
  if (len < 3) return 0;
  const mid = p.at((s0 + s1) / 2, side * (w + 2.65));
  const night = busy(mid.x, mid.z) && corridor ? 7 : corridor ? 14 : 30;
  const seed = road.id * 977 + Math.round(s0) * 31 + side;
  // the expected count, rounded by hash (a 6 m run on a quiet street sometimes has one)
  const want = len / night, n = Math.floor(want) + (h01(seed) < want % 1 ? 1 : 0);
  // the chord the walkers use (the run is straight: it ends where the road bends; its middles between the 3 m samples
  // are checked too)
  const a0 = p.at(s0, side * (w + 2.65)), a1 = p.at(s1, side * (w + 2.65));
  const A = { x: a0.x, z: a0.z }, B = { x: a1.x, z: a1.z }, chord = Math.hypot(B.x - A.x, B.z - A.z);
  let straight = true;
  const steps = Math.max(1, Math.round(chord / 3));
  for (let k = 0; k < steps && straight; k++) { const t = (k + 0.5) / steps; if (!standHere(ctx, g, A.x + (B.x - A.x) * t, A.z + (B.z - A.z) * t)) straight = false; }
  for (let k = 0; k < n; k++) {
    const m = seed * 13 + k * 101, r = h01(m);
    const ring = h01(m + 5) < 0.4 ? R1 : R2;
    const day = h01(m + 7) < 0.5, keep = h01(m + 9) < 0.5, umb = h01(m + 11) < 0.55;
    if (r < 0.62 && len >= 5 && straight) {
      // a walker on the run's chord (from either end, so the direction varies)
      const fwd = h01(m + 13) < 0.5, a = fwd ? A : B, c = fwd ? B : A;
      person(b, ring, a.x, a.z, Math.atan2(c.x - a.x, c.z - a.z), 0, chord, m, day, keep, umb);
    } else {
      // standing: alone (idle, phone, waiting) or a pair talking
      const s = s0 + h01(m + 17) * len, q = p.at(s, side * (w + 2.65)), h = p.heading(s);
      const anim = r < 0.75 ? 1 : r < 0.85 ? 3 : r < 0.92 ? 4 : 2;
      if (anim === 2) {
        const qx = q.x, qz = q.z, tx = Math.sin(h) * 0.45, tz = Math.cos(h) * 0.45;
        if (!standHere(ctx, g, qx + tx, qz + tz) || !standHere(ctx, g, qx - tx, qz - tz)) continue;
        person(b, ring, qx - tx, qz - tz, h, 2, 0, m, day, keep, umb);
        person(b, ring, qx + tx, qz + tz, h + Math.PI, 2, 0, m + 1, day, keep, umb);
      } else {
        const face = anim === 4 ? h - side * Math.PI / 2 : h + (h01(m + 19) - 0.5) * 2.5;
        person(b, ring, q.x, q.z, face, anim, 0, m, day, keep, umb);
      }
    }
  }
  return n;
}
/** how far (m) a place is from the nearest building of its neighbourhood (0: inside one) */
export function wallGap(ctx:Ctx, x:number, z:number) {
  let best = Infinity;
  for (const l of ctx.lots) {
    const dx = x - l.x, dz = z - l.z;
    if (Math.abs(dx) > l.r + 34 || Math.abs(dz) > l.r + 34) continue;
    const o = l.o;
    if (!o) { best = Math.min(best, Math.hypot(Math.max(0, Math.abs(dx * l.c - dz * l.s) - l.hw), Math.max(0, Math.abs(dx * l.s + dz * l.c) - l.hd))); continue; }
    let inside = false;
    for (let p = 0, q = o.length - 2; p < o.length; q = p, p += 2) {
      const ex = o[p] - o[q], ez = o[p + 1] - o[q + 1], t = Math.max(0, Math.min(1, ((x - o[q]) * ex + (z - o[q + 1]) * ez) / (ex * ex + ez * ez || 1)));
      best = Math.min(best, Math.hypot(x - o[q] - ex * t, z - o[q + 1] - ez * t));
      if ((o[p + 1] > z) !== (o[q + 1] > z) && x < (o[q] - o[p]) * (z - o[p + 1]) / (o[q + 1] - o[p + 1]) + o[p]) inside = !inside;
    }
    if (inside) return 0;
  }
  return best;
}
/**
 * (pass 4, step 1) The tile's shade trees as records for Trees.ts, where Blocks.verge puts them (`b.trees`), after the
 * tile's signs are built. A tree whose trunk would stand in a building is left out (150 of the old
 * list's 5,259 did), and a crown near a wall is held in so it brushes the wall and no more.
 */
export function plantTrees(b:Batch, g:StreetGraph, id:number) {
  if (!b.trees.length) return new Float32Array(0);
  const ctx = ctxOf(b, g, id), out:number[] = [];
  for (const { x, z, h, n } of b.trees) {
    const gap = wallGap(ctx, x, z);
    if (gap < 0.4) continue;
    const T = h + 1.9, R = Math.max(1.35, Math.min(2.45 * (0.92 + 0.14 * h01(n * 17 + 3)), gap + 0.55)), mid = crownOf(T).mid;
    const a = signNear(b.neon, x, z, mid, 18);
    // (the second: the nearest one well round the tree from the first, so its two sides can take two colours)
    const c = a && signNear(b.neon, x, z, mid, 18, (s) => {
      const p = Math.hypot(a.x - x, a.z - z) || 1, q = Math.hypot(s.x - x, s.z - z) || 1;
      return ((a.x - x) * (s.x - x) + (a.z - z) * (s.z - z)) / (p * q) < 0.5;
    });
    const code = (s:NeonSign | null) => s ? treeSignCode(s.x - x, s.z - z, signAt(s, mid), signIndex(artOf(s.cell).colour)) : 0, l = lampNear(b, x, z);
    out.push(x, -0.11, z, n * 1.52 % (2 * Math.PI), T, R, h01(n * 29 + Math.round(x * 3 + z * 7)), mix(n * 7 + 5) % 3, code(a), code(c), l ? treeLampCode(l.x - x, l.z - z) : 0, 0);
  }
  return Float32Array.from(out);
}
export const treeCount = (t:Float32Array) => t.length / TREE_STRIDE;
// A paved lot (forecourts.json kind 0) that faces a street: a low fence along each edge that runs beside the walk, and a
// lot lamp every 25 m behind it (pass 2's "one side of the side street is an empty dark lot").
function lotFrontage(b:Batch, g:StreetGraph, r:number[]) {
  const n = r[1], xs:number[] = [], zs:number[] = [];
  for (let k = 0; k < n; k++) { xs.push(r[2 + 2 * k] / 10); zs.push(r[3 + 2 * k] / 10); }
  let cx = 0, cz = 0;
  for (let k = 0; k < n; k++) { cx += xs[k] / n; cz += zs[k] / n; }
  if (venueNear(cx, cz, 12)) return;
  for (let k = 0; k < n; k++) {
    const x0 = xs[k], z0 = zs[k], x1 = xs[(k + 1) % n], z1 = zs[(k + 1) % n], len = Math.hypot(x1 - x0, z1 - z0);
    if (len < 6) continue;
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, gap = pavedGap(g, mx, mz);
    if (gap < 1.2 || gap > 9) continue;
    // inset 0.6 m into the lot, and every 2 m of the run clear of the paved width, driveways and buildings
    let ix = cx - mx, iz = cz - mz; const il = Math.hypot(ix, iz) || 1; ix /= il; iz /= il;
    const ax = x0 + ix * 0.6, az = z0 + iz * 0.6, bx = x1 + ix * 0.6, bz = z1 + iz * 0.6;
    let ok = true;
    for (let t = 0; t <= 1 && ok; t += 2 / len) {
      const px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
      if (pavedGap(g, px, pz) < 1 || drivewayAt(px, pz, 0.8) || inBuilding(g, px, pz, 0.3)) ok = false;
    }
    if (!ok) continue;
    b.kit.put(F_BLOCK, R1, (ax + bx) / 2, 0.55, (az + bz) / 2, len - 1.2, 1.1, 0.06, Math.atan2(-(bz - az), bx - ax), 0x3c4349, K.FENCE);
    for (let t = 12.5; t < len; t += 25) {
      const f = t / len, px = ax + (bx - ax) * f + ix * 0.5, pz = az + (bz - az) * f + iz * 0.5;
      b.kit.put(F_BLOCK, R1, px, 3.4, pz, 0.16, 6.8, 0.16, 0, 0x4a5258, K.LAMPMAST);
      b.kit.put(F_BLOCK, R1, px + ix * 0.6, 6.75, pz + iz * 0.6, 1.3, 0.16, 0.4, Math.atan2(ix, iz) + Math.PI / 2, 0x3a4046, K.LAMPHEAD, 1);
    }
  }
}
const PAINTS = [0xf2f2f0, 0x2f4a78, 0x962e22, 0x52636c, 0xe8e5de, 0x253635, 0x31323d, 0xb7a68c, 0x1d1f24, 0x6d7f8a];
const COURTS = courts as Record<number, number[][]>;
/** parked cars in the mapped lots' bays (forecourts.json kind 4), never on a paved width or in a venue's lot */
function parked(b:Batch, g:StreetGraph, id:number) {
  for (const r of COURTS[id] ?? []) {
    if (r[0] === 0) lotFrontage(b, g, r);
    if (r[0] !== 4) continue;
    const x = r[1] / 10, z = r[2] / 10, a = r[3] / 1000, u = Math.cos(a), v = Math.sin(a);
    if (venueNear(x, z, 10)) continue;
    // a lot lamp at the back line
    const lx = x + 3.1 * u, lz = z - 3.1 * v;
    if (!onPaved(g, lx, lz, CLEAR)) {
      b.kit.put(F_BLOCK, R1, lx, 3.4, lz, 0.16, 6.8, 0.16, 0, 0x4a5258, K.LAMPMAST);
      b.kit.put(F_BLOCK, R1, lx - 0.6 * u, 6.75, lz + 0.6 * v, 1.3, 0.16, 0.4, Math.atan2(u, -v) + Math.PI / 2, 0x3a4046, K.LAMPHEAD, 1);
    }
    for (let k = -1.5; k <= 1.5; k++) {
      const m = mix(r[1] * 7 + r[2] * 3 + k * 11);
      if (m % 4 === 0) continue;           // three bays in four taken
      const ca = k * 3, cl = -0.1, cx = x + cl * u + ca * v, cz = z - cl * v + ca * u;
      const yaw = Math.atan2(u, -v) + (m & 8 ? Math.PI : 0);
      let ok = true;
      for (const [du, dv] of [[2.3, 1], [2.3, -1], [-2.3, 1], [-2.3, -1]]) {
        const px = cx + du * u + dv * v, pz = cz - du * v + dv * u;
        if (onPaved(g, px, pz, CLEAR) || inBuilding(g, px, pz, 0)) ok = false;
      }
      if (!ok) continue;
      const suv = (m >>> 5) % 4 === 0, sx = suv ? 1.06 : 0.98, sy = suv ? 1.2 : 1, sz = suv ? 1.04 : 1;
      b.kit.put(F_PARKED, R1, cx, 0, cz, sx, sy, sz, yaw, PAINTS[(m >>> 3) % PAINTS.length], 0, (m >>> 7) % 10 === 0 ? 1 : 0, m % 4096);
    }
  }
}
