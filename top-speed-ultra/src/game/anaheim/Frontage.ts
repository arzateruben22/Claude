// Anaheim neon pass 4, step 3 (owner, 2026-12-21: "make it as close as to the reference images"; the brief's "wall to
// wall"). In the reference the street is lined on both sides with lit fronts; our real streets have parking lots and
// lawns along them. Where a named street has room behind its walk and no building close behind, this lines it: food
// stalls and kiosks with a lit inside, short rows of small shops, LED hoardings, bus shelters, sign pylons, and behind
// them a second row of taller lit blocks. All fictional (our own invented names, Neon.ts) and all records of the street
// kit (Kit.ts: no draw call, no buffer, no texture of its own), so the clearances the kit's test checks hold for it:
// nothing below 5.5 m within 0.5 m of a paved width. On top of that a front keeps a metre and more off every paved width, 3 m more
// than its mouth off every driveway (a driver coming out sees past it), off every real building, bay, aisle, tree bed,
// lamp and hydrant, and 14 m off the venues.
//
// The unit is the verge's own slot (Blocks.streetside: one every 19 m from s = 17). A slot takes fronts in place of its
// low planting, or keeps it, by hash. The shade trees of step 1 all stay where they stand: in a slot with a tree the
// fronts stand to its left and right and its trunk comes up between them.
import type { Batch } from './StreetMesh';
import { key, type Link, type StreetGraph } from './StreetGraph';
import { F_AWNING, F_BLOCK, K, pack565 } from './Kit';
import { at, CORR, ctxOf, piece, standHere, wallGap, type Ctx, type Face } from './KitRules';
import { venueNear } from './TowerPlan';
import { pavedGap } from './KitRules';
import { isVenueRoad } from '../venue-names';
import { drivewayAt } from './Forecourts';
import { BOARD0, FASCIA0, NAMES20, artOf, freeName } from './Neon';
import { mix, sign } from './Cyber';
import { CLAUDINA } from './Claudina';
import courts from '../../data/anaheim/forecourts.json';

const R0 = 0, R1 = 1, R2 = 2;
const COURTS = courts as Record<number, number[][]>;
export const FRONT = 5.0, DEEP = 3.0, STEP = 19, FIRST = 17;   // m from the road's edge line to the fronts, their depth
const TILE_SIGNS = 50;   // (Neon.ts SIGN_CAP holds a window of 25 tiles; the busiest are Lincoln's and Harbor's)
const TUBES = [0xff2bd6, 0x00e5ff, 0xffa733, 0x9a4dff, 0x5cf2d0, 0xff3044, 0x8fd8ff];
const FABRIC = [0xd8573f, 0xe7a63b, 0x1f8a8a, 0x8e3b5c, 0x2f5d8c, 0x3c7d4a, 0xc9473a, 0x6a4c93];
const BODY = [0x35505c, 0x7a3f36, 0xc9b795, 0x3f4650, 0x5d6b52, 0xb7683f, 0x2b3139];
const WALLS = [0xc8b08c, 0x9c5a44, 0xb5673f, 0x7f907a, 0xdcd8cc, 0x5a6670, 0x3c4654, 0x8d7f92];
// the invented food and shop names a stall may carry (cells of the atlas); never one of the game's own brands
const FOOD = [0, 1, 8, 10, 11, 13, 22, 56, 58, 61, 64].map((i) => (i < 56 ? FASCIA0 + i : NAMES20 + i - 56));
const SHOP = [5, 6, 12, 14, 17, 19, 20, 60, 62, 63, 65, 66].map((i) => (i < 56 ? FASCIA0 + i : NAMES20 + i - 56));

export interface FrontPlan { road:Link; side:number; slot:number; s:number; runs:[number, number][]; seed:number }
export const frontKey = (road:number, side:number, slot:number) => (road * 2 + (side > 0 ? 1 : 0)) * 512 + slot;

/** aisles and marked bays of the mapped lots (dm records), as segments with a half width */
function lanesOf(id:number) {
  const out:number[] = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const r of COURTS[id + i + 1000 * j] ?? []) {
    if (r[0] === 3) out.push(r[1] / 10, r[2] / 10, r[3] / 10, r[4] / 10, 3.1);
    else if (r[0] === 4) {
      const x = r[1] / 10, z = r[2] / 10, u = Math.cos(r[3] / 1000), v = Math.sin(r[3] / 1000);
      out.push(x - 5 * v, z - 5 * u, x + 5 * v, z + 5 * u, 3.6);
    }
  }
  return out;
}
function onLane(L:number[], x:number, z:number, pad:number) {
  for (let i = 0; i < L.length; i += 5) {
    const ex = L[i + 2] - L[i], ez = L[i + 3] - L[i + 1], t = Math.max(0, Math.min(1, ((x - L[i]) * ex + (z - L[i + 1]) * ez) / (ex * ex + ez * ez || 1)));
    if (Math.hypot(x - L[i] - ex * t, z - L[i + 1] - ez * t) < L[i + 4] + pad) return true;
  }
  return false;
}
/** the tile's fronts: which slots of which streets take one, and how much of each (called before the planting) */
export function planFrontage(b:Batch, g:StreetGraph, id:number) {
  const out = new Map<number, FrontPlan>();
  if (id === CLAUDINA) return out;
  let ctx:Ctx | null = null, L:number[] | null = null;
  for (const road of g.cells.get(id) ?? []) {
    if (road.departure || road.arrival || !road.label || isVenueRoad(road.label)) continue;
    const p = road.path(), w = road.width, corridor = CORR.test(road.label);
    for (const side of road.twoWay ? [-1, 1] : [1]) for (let slot = 0, s = FIRST; s < p.len - 19; slot++, s += STEP) {
      const seed = mix(road.id * 613 + slot * 37 + side * 7 + 11);
      if (seed % 12 >= (corridor ? 11 : 9)) continue;                 // (this slot keeps its bed and its tree)
      const c = p.at(s, side * (w + FRONT));
      if (key(c.x, c.z) !== id || venueNear(c.x, c.z, 24)) continue;
      ctx ??= ctxOf(b, g, id); L ??= lanesOf(id);
      if (wallGap(ctx, c.x, c.z) < DEEP + 1) continue;
      // the clear runs of the slot, sampled at the front line and at the back; a tree's slot is two halves
      const good = (d:number) => {
        if (s + d < 12 || s + d > p.len - 12) return false;
        for (const o of [FRONT - 0.2, FRONT + DEEP + 0.3]) {
          const q = p.at(s + d, side * (w + o));
          if (!standHere(ctx!, g, q.x, q.z) || drivewayAt(q.x, q.z, 3) || onLane(L!, q.x, q.z, 0.2)
            || (g.plantingEdge && Math.abs(g.plantingEdge(q.x, q.z)) < 5)) return false;
        }
        return true;
      };
      const runs:[number, number][] = [], tree = (slot + road.id) % 2 !== 0;
      for (const ds of tree ? [[-8.7, -6.4, -4.1, -1.8], [1.8, 4.1, 6.4, 8.7]] : [[-8.7, -6.2, -3.7, -1.2, 1.3, 3.8, 6.3, 8.7]]) {
        let a = NaN, best = [0, 0];
        for (const d of ds) if (good(d)) { if (Number.isNaN(a)) a = d; if (d - a > best[1] - best[0]) best = [a, d]; } else a = NaN;
        if (best[1] - best[0] < 4) continue;
        // nothing to hide: no building within 6 m behind the fronts' backs
        const mid = p.at(s + (best[0] + best[1]) / 2, side * (w + FRONT + DEEP));
        if (wallGap(ctx, mid.x, mid.z) >= 6) runs.push([best[0], best[1]]);
      }
      if (!runs.length) continue;
      out.set(frontKey(road.id, side, slot), { road, side, slot, s, runs, seed });
    }
  }
  return out;
}
function tent(b:Batch, g:StreetGraph, f:Face, u:number, w:number, y:number, reach:number, colour:number, seed:number, rim:number) {
  // (at a corner an awning may lean out over the side street's edge: none there)
  for (const e of [-0.5, 0.5]) { const q = at(f, u + e * w, reach + 0.05); if (pavedGap(g, q.x, q.z) < 0.7) return; }
  const c = at(f, u, 0.02);   // (after the check: at() hands out one shared point)
  b.kit.put(F_AWNING, R1, c.x, y, c.z, w, 0.48, reach, Math.atan2(f.nx, f.nz), colour, K.AWNING, 1, seed % 4096, rim);
}
function board(b:Batch, f:Face, u:number, y:number, out:number, w:number, t:number, cell:number, seed:number) {
  const c = at(f, u, out);
  if (cell < BOARD0 || cell >= NAMES20) cell = freeName(b.neon, c.x, c.z, cell);
  else if (b.neon.some((s) => s.cell === cell && Math.hypot(s.x - c.x, s.z - c.z) < 60)) cell = -1;
  if (b.neon.length >= TILE_SIGNS) cell = -1;
  if (cell < 0) {
    // (every name of the street is taken near by: a printed box of ours instead)
    b.kit.put(F_BLOCK, R0, c.x, y, c.z, w * 0.9, t, 0.3, Math.atan2(f.nx, f.nz), TUBES[seed % TUBES.length], K.LIGHTBOX, 0.42, seed % 4096, 0);
    return;
  }
  sign(b.neon, b.glints, c.x, c.z, Math.atan2(f.nx, f.nz), y, w, t, cell, false, seed % 1024, false);
}
/** an open food stall: a counter, a lit back of shelves, two cheeks, a roof with its light, an awning, a name */
function stall(b:Batch, g:StreetGraph, f:Face, u:number, w:number, seed:number) {
  const D = DEEP - 0.4, body = BODY[seed % BODY.length], cell = FOOD[(seed >>> 3) % FOOD.length], rim = pack565(artOf(cell).colour);
  piece(b, g, f, R0, u, 0, -D, w, 2.72, 0.1, body, K.SHOPBACK, 0.62, rim);
  for (const s of [-1, 1]) piece(b, g, f, R1, u + s * (w / 2 - 0.06), 0, -D + 0.1, 0.12, 2.72, D - 0.1, body, K.PILASTER, 0, rim);
  piece(b, g, f, R1, u, 0, -0.62, w - 0.24, 1.02, 0.6, body, K.SILL, 0, rim);
  piece(b, g, f, R1, u, 1.02, -0.72, w - 0.1, 0.07, 0.8, 0xd8d2c6, K.CANOPY, 0.7, rim);
  piece(b, g, f, R0, u, 2.72, -D - 0.1, w + 0.3, 0.2, D + 0.3, body, K.CANOPY, 0.7, rim);
  piece(b, g, f, R2, u, 2.62, -0.9, w * 0.7, 0.09, 0.2, 0x3a4248, K.STRIP, 0.8);
  if (seed & 4) tent(b, g, f, u, w, 3.27, 1.25, FABRIC[(seed >>> 6) % FABRIC.length], seed, rim);
  board(b, f, u, 3.52, -0.3, Math.min(w, 4.1), Math.min(w, 4.1) / 4, cell, seed);
}
/** a closed kiosk: a lit window over a counter, a door, a printed box on its roof */
function kiosk(b:Batch, g:StreetGraph, f:Face, u:number, w:number, seed:number) {
  const D = DEEP - 0.5, body = BODY[(seed >>> 2) % BODY.length], hue = TUBES[(seed >>> 5) % TUBES.length], rim = pack565(hue);
  piece(b, g, f, R0, u, 0, -D, w, 2.9, D, body, K.PILASTER, 0, rim);
  piece(b, g, f, R0, u - 0.45, 1.0, 0, w - 1.7, 1.5, 0.07, hue, K.SHOPBACK, 0.62, rim);
  piece(b, g, f, R1, u - 0.45, 0.9, 0, w - 1.4, 0.09, 0.4, 0xd8d2c6, K.LEDGE);
  piece(b, g, f, R1, u + w / 2 - 0.55, 0, 0, 0.8, 2.3, 0.06, 0x1a2228, K.DOOR, 1, rim);
  piece(b, g, f, R0, u, 2.9, -D - 0.12, w + 0.36, 0.16, D + 0.36, 0x2f353c, K.CANOPY, 0.7, rim);
  const c = at(f, u, -0.5), yaw = Math.atan2(f.nx, f.nz);
  b.kit.put(F_BLOCK, R0, c.x, 3.06 + 0.55, c.z, w * 0.86, 1.1, 0.4, yaw, hue, K.LIGHTBOX, 0.42, seed % 4096, rim);
  if (seed & 8) tent(b, g, f, u - 0.45, w - 1.2, 3.27, 1.1, FABRIC[(seed >>> 7) % FABRIC.length], seed, rim);
}
/** three small shops under one roof line, each bay its own window, door side, awning and lamp */
function row(b:Batch, g:StreetGraph, f:Face, u:number, w:number, seed:number) {
  const D = DEEP, n = Math.max(2, Math.round(w / 3.4)), bw = w / n, wall = WALLS[(seed >>> 4) % WALLS.length], H = 4.3;
  const cell = SHOP[(seed >>> 9) % SHOP.length], rim = pack565(artOf(cell).colour);
  piece(b, g, f, R0, u, 0, -D, w, H, D, wall, K.PILASTER, 0, rim);
  for (let k = 0; k < n; k++) {
    const q = u - w / 2 + (k + 0.5) * bw, hue = TUBES[(seed >>> (k + 2)) % TUBES.length];
    piece(b, g, f, R0, q, 0.45, 0, bw - 0.5, 2.25, 0.08, hue, K.SHOPBACK, 0.62, pack565(hue));
    piece(b, g, f, R1, q, 0, 0, bw - 0.4, 0.45, 0.2, wall, K.SILL);
    if ((seed >>> k) & 1) tent(b, g, f, q, bw - 0.3, 3.28, 1.3, FABRIC[(seed >>> (k + 5)) % FABRIC.length], seed + k * 7, pack565(hue));
    else piece(b, g, f, R1, q, 2.86, 0, bw - 0.3, 0.12, 0.95, 0x2f353c, K.CANOPY, 0.7, pack565(hue));
  }
  for (let k = 0; k <= n; k++) piece(b, g, f, R1, u - w / 2 + k * bw, 0, 0, 0.3, H, 0.26, wall, K.PILASTER);
  piece(b, g, f, R0, u, H - 0.1, -0.1, w + 0.4, 0.32, 0.5, wall, K.CORNICE);
  board(b, f, u, H - 0.72, 0.3, 4.2, 1.05, cell, seed);
}
/** a hoarding that plays: an LED wall in a dark frame on two feet, our own moving bands and discs (Kit's shader) */
function screen(b:Batch, g:StreetGraph, f:Face, u:number, w:number, seed:number) {
  const hue = TUBES[(seed >>> 3) % TUBES.length], two = pack565(TUBES[(seed >>> 7) % TUBES.length]), h = 2.5 + 0.5 * ((seed >>> 5) % 3);
  piece(b, g, f, R0, u, 0.42, -1.0, w, h, 0.2, hue, K.LED, 1, two);
  piece(b, g, f, R1, u, 0, -1.1, w - 0.5, 0.42, 0.5, 0x2b3139, K.SILL);
  piece(b, g, f, R1, u, 0.42 + h, -1.05, w + 0.16, 0.12, 0.3, 0x2f353c, K.CANOPY, 0.7, two);
}
/** a bus shelter: a roof with its light, a glass back, a bench, a printed panel at its end */
function shelter(b:Batch, g:StreetGraph, f:Face, u:number, seed:number) {
  const w = 4.6, hue = TUBES[(seed >>> 4) % TUBES.length], rim = pack565(hue);
  piece(b, g, f, R0, u, 2.6, -1.5, w + 0.3, 0.14, 1.9, 0x2f353c, K.CANOPY, 0.7, rim);
  piece(b, g, f, R1, u, 2.5, -0.9, w - 0.5, 0.09, 0.2, 0x3a4248, K.STRIP, 0.8);
  piece(b, g, f, R0, u, 0.25, -1.45, w - 0.2, 2.2, 0.06, 0x51636b, K.GLASS, 1, rim);
  for (const s of [-1, 1]) piece(b, g, f, R1, u + s * (w / 2 - 0.05), 0, -1.42, 0.09, 2.6, 0.09, 0x596368, K.MAST);
  piece(b, g, f, R1, u - 0.5, 0.42, -1.25, w - 1.9, 0.07, 0.42, 0x8a6a4a, K.LEDGE);
  // (the panel stands at right angles to the street, so it reads from the car)
  const c = at(f, u + w / 2 - 0.2, -0.75);
  b.kit.put(F_BLOCK, R0, c.x, 1.45, c.z, 1.25, 2.0, 0.18, Math.atan2(f.nz, -f.nx), hue, K.LIGHTBOX, 0.42, seed % 4096, rim);
}
/** a taller lit block behind the fronts: three wall materials, its own windows, shops at its foot, a crown and signs */
function block(b:Batch, g:StreetGraph, ctx:Ctx, L:number[], f:Face, seed:number) {
  const w = 9.5 + (seed % 5), d = 7 + ((seed >>> 3) % 3), h = 9.6 + 3.2 * ((seed >>> 5) % 4), out = -(DEEP + 1.6);
  for (const u of [-w / 2, 0, w / 2]) for (const o of [0, -d / 2, -d]) {
    const q = at(f, u, out + o), x = q.x, z = q.z;
    if (!standHere(ctx, g, x, z) || drivewayAt(x, z, 1.5) || onLane(L, x, z, 0.8) || venueNear(x, z, 14)) return;
    if (g.plantingEdge && Math.abs(g.plantingEdge(x, z)) < 5) return;
  }
  const hue = TUBES[(seed >>> 6) % TUBES.length], rim = pack565(hue), wall = WALLS[(seed >>> 8) % WALLS.length];
  piece(b, g, f, R0, 0, 0, out - d, w, h, d, wall, K.BLOCK, 1, rim);
  piece(b, g, f, R0, 0, 0.3, out, w - 1.2, 2.6, 0.08, hue, K.SHOPBACK, 0.62, rim);
  piece(b, g, f, R0, 0, h, out - d - 0.15, w + 0.4, 0.4, d + 0.5, wall, K.CANOPY, 0.7, rim);
  const c = at(f, -w * 0.2, out - d * 0.5);
  b.kit.put(F_BLOCK, R2, c.x, h + 1.0, c.z, 1.6, 1.2, 1.3, Math.atan2(f.nx, f.nz), 0xa9afb2, K.CONDENSER);
  // a holographic panel or a name high on the face, stacked boxes up one edge
  const s = (seed >>> 10) & 1 ? 1 : -1;
  if ((seed >>> 11) % 3 === 0) board(b, f, -s * w * 0.16, h - 1.9, out + 0.14, Math.min(6, w * 0.55), Math.min(6, w * 0.55) / 2, BOARD0 + 5 + ((seed >>> 12) % 3), seed);
  else if ((seed >>> 11) % 3 === 1) board(b, f, -s * w * 0.12, h - 1.3, out + 0.14, Math.min(6.4, w * 0.6), Math.min(6.4, w * 0.6) / 4, SHOP[(seed >>> 13) % SHOP.length], seed);
  else piece(b, g, f, R0, -s * w * 0.14, h - 3.4, out, w * 0.5, 2.7, 0.22, hue, K.LED, 1, pack565(TUBES[(seed >>> 9) % TUBES.length]));
  for (let k = 0, y = 4.5; y + 1.9 < h - 0.4 && k < 3; k++, y += 2.5) {
    const q = at(f, s * (w / 2 - 0.6), out + 0.95);
    b.kit.put(F_BLOCK, R0, q.x, y + 0.95, q.z, 1.5, 1.9, 0.3, Math.atan2(f.nz, -f.nx), TUBES[(seed >>> (k + 4)) % TUBES.length], K.LIGHTBOX, 0.42, (seed + k * 53) % 4096, rim);
  }
}
/** build the tile's planned fronts (after its buildings, before its people: they take the fronts' light) */
export function frontage(b:Batch, g:StreetGraph, id:number, plan:Map<number, FrontPlan>) {
  if (!plan.size) return;
  const ctx = ctxOf(b, g, id), L = lanesOf(id);
  for (const { road, side, s, runs, seed:slotSeed } of plan.values()) for (const [a, e] of runs) {
    const seed = a > 0 && runs.length > 1 ? mix(slotSeed + 71) : slotSeed;
    const p = road.path(), sm = s + (a + e) / 2, q = p.at(sm, side * (road.width + FRONT)), r = p.at(sm, side * (road.width + FRONT + 1));
    // the frame: n toward the street; u along (nz, -nx)
    const nx = q.x - r.x, nz = q.z - r.z;
    const f:Face = { cx: q.x, cz: q.z, nx, nz, half: (e - a) / 2, span: (e - a) / 2, height: 4, floors: 1, step: 4, main: true, shop: true,
      tall: false, industrial: false, flats: false, house: false, near: true, entry: 0, depth: DEEP / 2, seed: seed % 9973, rim: 0 };
    const u0 = -(e - a) / 2 - (e - a > 8 ? 0.6 : 0.1);
    let u = u0, n = 0;
    const end = -u0;
    while (end - u > 3.6 && n < 4) {
      const m = mix(seed + n * 91), left = end - u;
      let k = m % 10, w = 0;
      if (n === 0 && left > 9 && k < 3) { w = Math.min(left, 10.2); row(b, g, f, u + w / 2, w, m); }
      else if (k < 5) { w = Math.min(left, 4.2 + (m >>> 4) % 2 * 0.5); stall(b, g, f, u + w / 2, w, m); }
      else if (k < 7) { w = Math.min(left, 4.2); kiosk(b, g, f, u + w / 2, w, m); }
      else if (k < 9 || left < 5.4) { w = Math.min(left, left > 8 ? 7.2 : 5); screen(b, g, f, u + w / 2, w, m); }
      else { w = 5; shelter(b, g, f, u + w / 2, m); }
      u += w + 0.7; n++;
    }
    // the front's light on the kerb lane (Retro's streaks; Ultra's road mirrors the front itself)
    const kerb = p.at(sm, side * (road.width - 0.6));
    b.glints.push({ x: kerb.x, z: kerb.z, colour: TUBES[seed % TUBES.length], width: 0.6, reach: 16, y: 3 });
    if (a === runs[0][0] || !runs[1]) block(b, g, ctx, L, f, mix(seed + 5));
  }
}
