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
import { STREETS_CLOSED } from '../streets-open';
import type { Batch } from './StreetMesh';
import { harborApproach, harborRange, inHarbor } from './city-v2/HarborZone';
import { key, TILE, type Link, type StreetGraph } from './StreetGraph';
import { F_AWNING, F_BLOCK, K, pack565, signSeed } from './Kit';
import { at, clearOut, CORR, ctxOf, tileCtx, piece, standHere, wallGap, type Ctx, type Face } from './KitRules';
import { outlineOf } from './Footprints';
import { venueNear } from './TowerPlan';
import { onPaved, pavedGap } from './KitRules';
import { isVenueRoad } from '../venue-names';
import { drivewayAt } from './Forecourts';
import { BLADE0 as BLADES0, BOARD0, FASCIA0, NAMES20, artOf, freeName } from './Neon';
import { mix, sign } from './Cyber';
import { CLAUDINA } from './Claudina';
import { ORIGIN as LOT57 } from '../../onfoot/lot57/coords';
import courts from '../../data/anaheim/forecourts.json';

const R0 = 0, R1 = 1, R2 = 2;
const COURTS = courts as Record<number, number[][]>;
export const FRONT = 5.0, DEEP = 3.0, STEP = 19, FIRST = 17;   // m from the road's edge line to the fronts, their depth
const TILE_SIGNS = 50;   // (Neon.ts SIGN_CAP holds a window of 25 tiles; the busiest are Lincoln's and Harbor's)
const TUBES = [0xff2bd6, 0x00e5ff, 0xffa733, 0x9a4dff, 0x1cecb8, 0xff3044, 0x3fb6ff];
const FABRIC = [0xd8573f, 0xe7a63b, 0x1f8a8a, 0x8e3b5c, 0x2f5d8c, 0x3c7d4a, 0xc9473a, 0x6a4c93];
const BODY = [0x35505c, 0x7a3f36, 0xc9b795, 0x3f4650, 0x5d6b52, 0xb7683f, 0x2b3139];
const WALLS = [0xc8b08c, 0x9c5a44, 0xb5673f, 0x7f907a, 0xdcd8cc, 0x5a6670, 0x3c4654, 0x8d7f92];
// the invented food and shop names a stall may carry (cells of the atlas); never one of the game's own brands
const FOOD = [0, 1, 8, 10, 11, 13, 22, 56, 58, 61, 64].map((i) => (i < 56 ? FASCIA0 + i : NAMES20 + i - 56));
const SHOP = [5, 6, 12, 14, 17, 19, 20, 60, 62, 63, 65, 66].map((i) => (i < 56 ? FASCIA0 + i : NAMES20 + i - 56));

/** the ground the two big signs are seen over: all of Orangewood's north side from State College to 420 m past the big R
 *  (THE SCHEFLLER's block, the R's plaza, the ballpark's front, both sides of Dupont beside them), and the corner east of
 *  Diamond the R is seen across from Dupont and Rampart. No front and no lit block stands on it. */
export function signGround(x:number, z:number) {
  const a = x - LOT57.x, b = z - LOT57.z;
  return a > -345 && a < 500 && b > -275 && (b < (a > 290 ? -38 : -60) || (a > 58 && a < 290 && b < 50));
}

export interface FrontPlan { road:Link; side:number; slot:number; s:number; runs:[number, number][]; seed:number;
  /** (the canyon) a tall wall stands here: the clear width from 6 m up (it may pass over a driveway) its free depth, and whether no other road comes
   *  near its face (`open`: then nothing hung on it needs its clearance looked up) */
  wall?:{ air:[number, number]; deep:number; open:boolean; /** a side street's low house: its storeys */ low?:number } }
/** (the canyon) the streets walled in on both sides, 4 to 12 storeys at the pavement (owner, 2026-12-22) */
export const WALLED = /Lincoln Avenue|Harbor Boulevard|Katella Avenue|Anaheim Boulevard|State College Boulevard|La Palma Avenue|Ball Road|Euclid Street|Brookhurst Street/;
/**
 * (neon pass 5) The named side streets off those nine, for the first LOW_REACH metres from one of them: houses of 2 to 5
 * storeys at the pavement, lower further in, so that turning off the canyon does not leave the city. None near the
 * V&V (its window is the phone's fullest) nor on a road the nine cross only by a ramp.
 */
const LOW_REACH = 260, VV = [-6597, -9306, 620];
interface Lows {
  grid:Map<number, number[]>;
  far:Map<Link, Float32Array | null>;
  lazy?:{scanned:Set<number>; included:Set<Link>};
}
const LOWS = new WeakMap<StreetGraph, Lows>(), CELL = 130;
function sampleWall(m:Lows,o:Link){
  const p=o.path();
  for(let s=0;s<=p.len;s+=40){
    const q=p.at(s,0),k=Math.floor(q.x/CELL)+1000*Math.floor(q.z/CELL);
    let c=m.grid.get(k);
    if(!c)m.grid.set(k,c=[]);
    c.push(q.x,q.z);
  }
}
// The nearest-wall probe reads five 130 m cells on each axis. Index only
// roads intersecting that box, using the graph's existing 24 m margins.
// A long road may enter through several cells. Sample it exactly once.
function nearbyWalls(g:StreetGraph,m:Lows,index:NonNullable<Lows['lazy']>,a:number,b:number){
  const bucket=a+1000*b;
  if(index.scanned.has(bucket))return;
  index.scanned.add(bucket);
  const right=Math.floor((a+3)*CELL/TILE),bottom=Math.floor((b+3)*CELL/TILE);
  for(let i=Math.floor((a-2)*CELL/TILE);i<=right;i++)for(let j=Math.floor((b-2)*CELL/TILE);j<=bottom;j++){
    const links=g.cells.get(i+1000*j);
    if(!links)continue;
    for(const o of links)if(!index.included.has(o)&&!o.departure&&!o.arrival&&WALLED.test(o.label)){
      index.included.add(o);
      sampleWall(m,o);
    }
  }
}
function wallGrid(cells: Iterable<Link[]>) {
  const m:Lows={ grid: new Map(), far: new Map() };
  const all = new Set<Link>(); for (const l of cells) for (const o of l) all.add(o);
  for(const o of all)if(WALLED.test(o.label)&&!o.departure&&!o.arrival)sampleWall(m,o);
  return m;
}
/** how far the nearest walled street is, every 20 m along a side street (null: never within LOW_REACH); worked out as it is asked for */
function lows(g:StreetGraph, r:Link, m=LOWS.get(g)) {
  if (!m) {
    m = !STREETS_CLOSED && harborRange(r.data[2]/10,r.data[3]/10)<1900
      ? {grid:new Map(),far:new Map(),lazy:{scanned:new Set(),included:new Set()}}
      : wallGrid(g.cells.values());
    LOWS.set(g, m);
  }
  let d = m.far.get(r); if (d !== undefined) return d;
  d = null;
  // (not South Campton: its mapped line bends so sharply that the nearest place on it, and so what is paved, jumps)
  if (r.label && !/South Campton/.test(r.label) && !r.departure && !r.arrival && !WALLED.test(r.label) && !isVenueRoad(r.label)) {
    const p = r.path(); d = new Float32Array(Math.floor(p.len / 20) + 1); let any = false;
    for (let i = 0; i < d.length; i++) {
      const q = p.at(i * 20, 0), a = Math.floor(q.x / CELL), b = Math.floor(q.z / CELL); let best = Infinity;
      if(m.lazy)nearbyWalls(g,m,m.lazy,a,b);
      if (Math.hypot(q.x - VV[0], q.z - VV[1]) > VV[2]) for (let u = -2; u <= 2; u++) for (let v = -2; v <= 2; v++) { const c = m.grid.get(a + u + 1000 * (b + v)); if (c) for (let n = 0; n < c.length; n += 2) best = Math.min(best, Math.hypot(c[n] - q.x, c[n + 1] - q.z)); }
      d[i] = best; any ||= best < LOW_REACH;
    }
    if (!any) d = null;
  }
  m.far.set(r, d);
  return d;
}
/** a side street's storeys at a place along it, 0 where it is no low wall's */
function lowAt(g:StreetGraph, r:Link, s:number, seed:number, local?:Lows) {
  const d = lows(g, r, local); if (!d) return 0;
  const near = d[Math.max(0, Math.min(d.length - 1, Math.round(s / 20)))];
  return near >= LOW_REACH ? 0 : (near < 110 ? 3 : 2) + [0, 1, 2, 1, 0, 1][(seed >>> 2) % 6];
}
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
// ---- (the canyon, review repair) no wall through another
/** an upright box's outline: its middle, half width along (ux, uz), half depth across it */
export interface Rect { x:number; z:number; ux:number; uz:number; hw:number; hd:number; low?:boolean }
/** the outline of a wall as planned: `air` along the street, `deep` back from the front line */
export function wallRect(road:Link, side:number, s:number, air:[number, number], deep:number):Rect {
  const p = road.path(), line = road.width + FRONT, m = s + (air[0] + air[1]) / 2, q = p.at(m, side * line), qx = q.x, qz = q.z, r = p.at(m, side * (line + 1)), nx = r.x - qx, nz = r.z - qz;
  return { x: qx + (nx * deep) / 2, z: qz + (nz * deep) / 2, ux: nz, uz: -nx, hw: (air[1] - air[0]) / 2, hd: deep / 2 };
}
/** do two outlines meet, each taken in by `ease` metres */
export function meet(a:Rect, b:Rect, ease = 0.12) {
  const dx = b.x - a.x, dz = b.z - a.z, c = Math.abs(a.ux * b.ux + a.uz * b.uz), s = Math.abs(a.ux * b.uz - a.uz * b.ux);
  const aw = a.hw - ease, ad = a.hd - ease, bw = b.hw - ease, bd = b.hd - ease;
  return Math.abs(dx * a.ux + dz * a.uz) < aw + bw * c + bd * s && Math.abs(-dx * a.uz + dz * a.ux) < ad + bw * s + bd * c
    && Math.abs(dx * b.ux + dz * b.uz) < bw + aw * c + ad * s && Math.abs(-dx * b.uz + dz * b.ux) < bd + aw * s + ad * c;
}
/** is a place inside a slot's wall (its shade tree is then left out) */
export function inWall(f:FrontPlan, x:number, z:number) {
  if (!f.wall) return false;
  const r = wallRect(f.road, f.side, f.s, f.wall.air, f.wall.deep), dx = x - r.x, dz = z - r.z, v = dx * -r.uz + dz * r.ux;
  // (the face may stand up to 1.3 m back)
  return Math.abs(dx * r.ux + dz * r.uz) < r.hw && v < r.hd && v > -r.hd + setback(f);
}
const setback = (f:FrontPlan) => f.wall!.deep > 5 ? [0, 0, 0.7, 0, 1.3][(f.seed >>> 15) % 5] : 0;
interface Raw { plans:Map<number, FrontPlan>; rects:Map<number, Rect> }
const RAW = new WeakMap<StreetGraph, Map<number, Raw>>();
/** a tile's walls before they make room for each other: only the map decides them, so every neighbour works out the same */
function rawWalls(g:StreetGraph, id:number) {
  let all = RAW.get(g); if (!all) RAW.set(g, all = new Map());
  let r = all.get(id);
  if (!r) {
    r = { plans: new Map(), rects: new Map() };
    if (id !== CLAUDINA) {
      let ctx:Ctx | null = null, L:number[] = [];
      for (const road of g.cells.get(id) ?? []) if (road.label && (WALLED.test(road.label) || lows(g, road)) && !road.departure && !road.arrival && !isVenueRoad(road.label)) {
        if (!ctx) { ctx = tileCtx(g, id); L = lanesOf(id); }
        planWalls(r.plans, g, id, road, ctx, L);
      }
      for (const [k, f] of r.plans) r.rects.set(k, { ...wallRect(f.road, f.side, f.s, f.wall!.air, f.wall!.deep), low: !!f.wall!.low });
    }
    all.set(id, r);
  }
  return r;
}
/** every wall planned on the tile and round it */
function wallsRound(g:StreetGraph, id:number) {
  const out:[number, Rect][] = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) out.push(...rawWalls(g, id + i + 1000 * j).rects);
  return out;
}
/** a low house's shops as they came out, looked at once more: a winding side street's nearest place can jump to its far end */
function groundClear(g:StreetGraph, f:FrontPlan) {
  if (!f.wall!.low) return true;
  const p = f.road.path();
  for (const [a, e] of f.runs) for (let t = 0; t <= 6; t++) for (const o of [0, DEEP]) {
    const q = p.at(f.s + a + ((e - a) * t) / 6, f.side * (f.road.width + FRONT + o)), x = q.x, z = q.z; if (onPaved(g, x, z, 1)) return false;
  }
  // (and the whole house: its corners, its edges' middles and its own middle)
  const r = wallRect(f.road, f.side, f.s, f.wall!.air, f.wall!.deep);
  for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) if (onPaved(g, r.x + r.ux * r.hw * i - r.uz * r.hd * j, r.z + r.uz * r.hw * i + r.ux * r.hd * j, 0.7)) return false;
  return true;
}
/** the tile's walls, each cut back (or left out) where one with a lower key stands: at a corner, on the inside of a bend */
export function settledWalls(g:StreetGraph, id:number) {
  const raw = rawWalls(g, id), out = new Map<number, FrontPlan>();
  if (!raw.plans.size) return out;
  const round = wallsRound(g, id);
  for (const [k, f] of raw.plans) {
    const me = raw.rects.get(k)!, foes = round.filter(([n, r]) => (r.low === me.low ? n < k : !r.low) && Math.hypot(r.x - me.x, r.z - me.z) < 40 && meet(me, r)).map(([, r]) => r);
    if (!foes.length) { if (groundClear(g, f)) out.set(k, f); continue; }
    const { air, deep } = f.wall!, W = air[1] - air[0]; let best = 0, pick:FrontPlan | null = null;
    for (let d = deep; d >= DEEP - 0.01; d = d - 1.5 < DEEP && d > DEEP ? DEEP : d - 1.5) for (let a = 0; W - a >= 5; a += 0.9) for (let e = 0; W - a - e >= 5; e += 0.9) {
      const size = (W - a - e) * (d + 6); if (size <= best) break;   // (a wide shallow house before a narrow deep one)
      const cut:[number, number] = [air[0] + a, air[1] - e], r = wallRect(f.road, f.side, f.s, cut, d);
      if (foes.some((o) => meet(r, o))) continue;
      const runs = f.runs.map(([m, n]):[number, number] => [Math.max(m, cut[0]), Math.min(n, cut[1])]).filter(([m, n]) => n - m >= 4);
      if (runs.length) { best = size; pick = { ...f, runs, wall: { ...f.wall!, air: cut, deep: d } }; }
    }
    if (pick && groundClear(g, pick)) out.set(k, pick);
  }
  return out;
}
// A nearby sample proves a low wall is eligible. Leaving out distant
// streets can only miss a wall, never add one. Storey count cannot change
// its footprint. Keep this subset out of the graph's normal caches.
function* localRects(g:StreetGraph,id:number,ctx:Ctx,lanes:number[],idle:boolean) {
  const known=RAW.get(g)?.get(id);
  if(known)return Array.from(known.rects.values());
  let local=LOWS.get(g);
  if(!local){
    const cells:Link[][] = [];
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)cells.push(g.cells.get(id+i+j*1000) ?? []);
    local=wallGrid(cells);
  }
  const plans=new Map<number,FrontPlan>();
  for(const road of g.cells.get(id) ?? []){
    if(!road.label || road.departure || road.arrival || isVenueRoad(road.label))continue;
    if(idle)yield;
    if(WALLED.test(road.label) || lows(g,road,local))planWalls(plans,g,id,road,ctx,lanes,local);
  }
  return Array.from(plans.values(),f=>wallRect(f.road,f.side,f.s,f.wall!.air,f.wall!.deep));
}
// Check tile ownership on the straight verge and coverage at the actual
// flared width, exactly as the later survey replacement does. Only suppress
// wall planning if every possible wall would be removed on this tile.
function wallsCovered(g: StreetGraph, id:number) {
  for (const road of g.cells.get(id) ?? []) {
    if (road.departure || road.arrival || !road.label || isVenueRoad(road.label)) continue;
    const p = road.path();
    for (const side of road.twoWay ? [-1, 1] : [1]) for (let s = FIRST; s < p.len - 12; s += STEP) {
      const c = p.at(s, side * (road.width + FRONT));
      if (key(c.x, c.z) !== id) continue;
      const q = p.at(s, side * (road.halfWidth(s) + FRONT));
      if (!harborApproach(q.x, q.z)) return false;
    }
  }
  return true;
}
/** the tile's fronts: which slots of which streets take one, and how much of each (called before the planting) */
export function planFrontage(b:Batch,g:StreetGraph,id:number,survey=false):Map<number,FrontPlan> {
  const work=frontParts(b,g,id,survey,false);
  for(;;){const step=work.next();if(step.done)return step.value;}
}
export function* frontParts(b:Batch,g:StreetGraph,id:number,survey:boolean,idle:boolean):Generator<void,Map<number,FrontPlan>> {
  const out = new Map<number, FrontPlan>();
  if (id === CLAUDINA) return out;
  const covered = survey && wallsCovered(g,id);
  if (!covered) for (const [k, f] of settledWalls(g, id)) out.set(k, f);
  let round:Rect[] | null = null;
  let ctx:Ctx | null = null, L:number[] | null = null;
  for (const road of g.cells.get(id) ?? []) {
    if (road.departure || road.arrival || !road.label || isVenueRoad(road.label)) continue;
    const p = road.path(), w = road.width, corridor = CORR.test(road.label);
    if (WALLED.test(road.label)) continue;
    for (const side of road.twoWay ? [-1, 1] : [1]) for (let slot = 0, s = FIRST; s < p.len - 19; slot++, s += STEP) {
      const seed = mix(road.id * 613 + slot * 37 + side * 7 + 11);
      if (seed % 12 >= (corridor ? 11 : 9)) continue;                 // (this slot keeps its bed and its tree)
      if (out.has(frontKey(road.id, side, slot))) continue;           // (a low house stands here)
      const c = p.at(s, side * (w + FRONT));
      if (key(c.x, c.z) !== id || venueNear(c.x, c.z, 24) || signGround(c.x, c.z)) continue;
      if (covered) {
        const q = p.at(s, side * (road.halfWidth(s) + FRONT));
        if (inHarbor(q.x, q.z)) continue;
      }
      ctx ??= ctxOf(b, g, id); L ??= lanesOf(id);
      if (wallGap(ctx, c.x, c.z) < DEEP + 1) continue;
      // the clear runs of the slot, sampled at the front line and at the back; a tree's slot is two halves
      const good = (d:number) => {
        if (s + d < 12 || s + d > p.len - 12) return false;
        for (const o of [FRONT - 0.2, FRONT + DEEP + 0.3]) {
          const q = p.at(s + d, side * (w + o));
          if (!standHere(ctx!, g, q.x, q.z) || drivewayAt(q.x, q.z, 3) || onLane(L!, q.x, q.z, 0.2) || signGround(q.x, q.z)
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
        // A local raw wall is a sufficient veto. If any ordinary stall
        // could fit, use the full planner including all neighbour walls.
        round ??= covered ? yield* localRects(g,id,ctx,L,idle) : wallsRound(g, id).map(([, r]) => r);
        const own = wallRect(road, side, s, [best[0] - 0.7, best[1] + 0.7], DEEP);
        if (round.some((r) => meet(own, r, 0))) continue;   // (no stall inside a tall wall round the corner)
        const mid = p.at(s + (best[0] + best[1]) / 2, side * (w + FRONT + DEEP));
        if (wallGap(ctx, mid.x, mid.z) >= 6) {
          if (covered) return planFrontage(b,g,id);
          runs.push([best[0], best[1]]);
        }
      }
      if (!runs.length) continue;
      out.set(frontKey(road.id, side, slot), { road, side, slot, s, runs, seed });
    }
  }
  // Keep a single plan for planting, mesh emission and street inspections.
  // The original shop walls inside the rebuild never receive signs or props.
  for(const [k,f] of out){
    const q=f.road.path().at(f.s,f.side*(f.road.halfWidth(f.s)+5));
    if(inHarbor(q.x,q.z) || (f.wall && harborApproach(q.x,q.z)))out.delete(k);
  }
  return out;
}
/** (the canyon) the walls of a street: every slot of it, and the short one each link leaves at its end */
function planWalls(out:Map<number, FrontPlan>, g:StreetGraph, id:number, road:Link, ctx:Ctx, L:number[], local?:Lows) {
  const p = road.path(), w = road.width, N = 8, street = WALLED.test(road.label);
  for (const side of road.twoWay ? [-1, 1] : [1]) for (let slot = 0, s = FIRST; s < p.len - 12; slot++, s += STEP) {
    const last = s >= p.len - 19, end = Math.min(9.45, p.len - 12 - s);
    if (end + 9.45 < 5) continue;
    const c = p.at(s, side * (w + FRONT));
    if (key(c.x, c.z) !== id || venueNear(c.x, c.z, 24) || signGround(c.x, c.z)) continue;
    const first = mix(road.id * 613 + slot * 37 + side * 7 + 11), low = street ? 0 : lowAt(g, road, s, first, local);
    if (!street && !low) continue;
    // (a side street keeps its shade trees: where one stands in the slot's middle, a narrow house on either side of it)
    const tree = !!low && (slot + road.id) % 2 !== 0;
    for (let part = 0; part < (tree && !last && slot < 240 ? 2 : 1); part++) {
    const seed = part ? mix(first + 71) : first, lo = part ? 1.8 : -9.45, hi = tree && !part ? Math.min(-1.8, end) : end;
    if (hi - lo < 5) continue;
    // what is near enough to matter: the lots, fixtures, lanes and roads round the slot (most slots have none of them)
    const fc = p.at(s, side * (w + FRONT + 5)), cx = fc.x, cz = fc.z, near:Ctx = { lots: ctx.lots.filter((l) => Math.hypot(l.x - cx, l.z - cz) < l.r + 16 + (l.o ? 31 : 0)), fix: [] }, lanes:number[] = [];
    for (let n = 0; n < ctx.fix.length; n += 3) if (Math.hypot(ctx.fix[n] - cx, ctx.fix[n + 1] - cz) < 18) near.fix.push(ctx.fix[n], ctx.fix[n + 1], ctx.fix[n + 2]);
    for (let n = 0; n < L.length; n += 5) if (Math.hypot((L[n] + L[n + 2]) / 2 - cx, (L[n + 1] + L[n + 3]) / 2 - cz) < 20 + Math.hypot(L[n] - L[n + 2], L[n + 1] - L[n + 3]) / 2) lanes.push(L[n], L[n + 1], L[n + 2], L[n + 3], L[n + 4]);
    const others = new Set<Link>(); let round = g.onReturn(cx, cz, 18);
    for (const k of [-10, 0, 10]) for (const o of [-3, 14]) { const q = p.at(s + k, side * (w + FRONT + o)); for (const r of g.near(q.x, q.z)) if (r !== road && !others.has(r) && r.gap(cx, cz, true) < 19) others.add(r); }
    const flared = Math.max(road.halfWidth(s - 10), road.halfWidth(s), road.halfWidth(s + 10)) > w + 0.05 || !!road.departure || !!road.arrival;
    const roadGap = (x:number, z:number) => { let m = flared || low ? road.gap(x, z, true) : 9; for (const r of others) m = Math.min(m, r.gap(x, z, true)); return round && g.onReturn(x, z, 0) ? -1 : m; };
    const venue = venueNear(cx, cz, 34);
    // each sample: 0 nothing may stand, 1 only from 6 m up (a driveway or a lot's lane passes under), 2 down to the ground
    const free = (d:number, o:number) => {
      if (s + d < 12) return 0;   // (a junction's sight line: as at the other end)
      const q = p.at(s + d, side * (w + o)), x = q.x, z = q.z;
      if (signGround(x, z) || roadGap(x, z) < 1.2 || (venue && venueNear(x, z, 15)) || (near.lots.length && wallGap(near, x, z) < 0.4) || !standHere(near, g, x, z)
        || (g.plantingEdge && Math.abs(g.plantingEdge(x, z)) < 5)) return 0;
      return drivewayAt(x, z, 3) || (lanes.length && onLane(lanes, x, z, 0.3)) ? 1 : 2;
    };
    const state:number[] = [];
    for (let k = 0; k <= N; k++) { const d = lo + ((hi - lo) * k) / N; state.push(Math.min(free(d, FRONT - 0.2), free(d, FRONT + DEEP + 0.3))); }
    const spans = (need:number) => {
      const r:[number, number][] = []; let a = -1;
      for (let k = 0; k <= N + 1; k++) if (k <= N && state[k] >= need) { if (a < 0) a = k; } else { if (a >= 0) r.push([lo + ((hi - lo) * a) / N, lo + ((hi - lo) * (k - 1)) / N]); a = -1; }
      return r;
    };
    const runs = spans(2).filter(([a, e]) => e - a >= 4), air = spans(1).filter(([a, e]) => runs.some(([m, n]) => m >= a - 0.01 && n <= e + 0.01)).sort((m, n) => n[1] - n[0] - m[1] + m[0])[0];
    if (!runs.length || !air || air[1] - air[0] < 5) continue;
    // an alley beside one house in six: a dark gap, its two side walls lit
    if (seed % 6 === 0 && air[1] > 9.4 && air[1] - air[0] > 12) { air[1] -= 2.4; for (const x of runs) x[1] = Math.min(x[1], air[1]); }
    const kept = runs.filter(([a, e]) => a >= air[0] - 0.01 && e <= air[1] + 0.01 && e - a >= 4);
    if (!kept.length) continue;
    // how deep it may be: as far back as nothing is in the way
    let deep = DEEP;
    for (let o = DEEP + 1.5; o <= 13.5; o += 1.5) { let ok = true; for (const t of [0, 0.25, 0.5, 0.75, 1]) ok &&= free(air[0] + (air[1] - air[0]) * t, FRONT + o + 0.3) === 2; if (!ok) break; deep = o; }
    // (a building's thin tip can lie between two of those looks: the wall's own outline, metre by metre)
    const on = (o:number) => { for (let t = 0; t <= 16; t++) { const q = p.at(s + air[0] + ((air[1] - air[0]) * t) / 16, side * (w + FRONT + o)); if (wallGap(near, q.x, q.z) < 0.1) return false; } return true; };
    let far = near.lots.length ? 0 : deep; while (far < deep && on(Math.min(deep, far + 0.75))) far = Math.min(deep, far + 0.75);
    // (and its own four corners off every road: on a bend its straight back leaves the line it was looked at along)
    const square = (d:number) => { const r = wallRect(road, side, s, air, d); return [-1, 1].every((i) => [-1, 1].every((j) => roadGap(r.x + r.ux * r.hw * i - r.uz * r.hd * j, r.z + r.uz * r.hw * i + r.ux * r.hd * j) >= 0.7)); };
    while (far >= DEEP && !square(far)) far -= 0.75;
    if (far < DEEP) continue;
    deep = far;
    const n = last ? 500 : slot + 250 * part;
    out.set(frontKey(road.id, side, n), { road, side, slot: n, s, runs: kept, seed, wall: { air, deep, open: !others.size && !round && !flared, low } });
    }
  }
}
function tent(b:Batch, g:StreetGraph | null, f:Face, u:number, w:number, y:number, reach:number, colour:number, seed:number, rim:number) {
  // (at a corner an awning may lean out over the side street's edge: none there)
  if (g) for (const e of [-0.5, 0.5]) { const q = at(f, u + e * w, reach + 0.05); if (pavedGap(g, q.x, q.z) < 0.7) return; }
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
  for (const s of [-1, 1]) piece(b, g, f, R1, u + s * (w / 2 - 0.06), 0, -D + 0.1, 0.12, 2.72, D - 0.1, body, K.PILASTER, s, rim);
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
  // (half of them under one of the neon names, half under a painted box: the names are counted, neon2's 1,600 a window)
  if (seed >>> 13 & 1) board(b, f, u, 3.62, -0.4, w * 0.88, w * 0.22, (seed & 1 ? FOOD : SHOP)[(seed >>> 4) % 11], seed);
  else { const c = at(f, u, -0.5); b.kit.put(F_BLOCK, R0, c.x, 3.61, c.z, w * 0.86, 1.1, 0.4, Math.atan2(f.nx, f.nz), hue, K.LIGHTBOX, 0.9, seed % 4096, rim); }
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
function block(b:Batch, g:StreetGraph, ctx:Ctx, L:number[], round:Rect[], f:Face, seed:number) {
  const w = 9.5 + (seed % 5), d = 7 + ((seed >>> 3) % 3), h = 9.6 + 3.2 * ((seed >>> 5) % 4), out = -(DEEP + 1.6);
  for (const u of [-w / 2, 0, w / 2]) for (const o of [0, -d / 2, -d]) {
    const q = at(f, u, out + o), x = q.x, z = q.z;
    if (!standHere(ctx, g, x, z) || drivewayAt(x, z, 1.5) || onLane(L, x, z, 0.8) || venueNear(x, z, 14) || signGround(x, z)) return;
    if (g.plantingEdge && Math.abs(g.plantingEdge(x, z)) < 5) return;
  }
  const m = at(f, 0, out - d / 2), own = { x: m.x, z: m.z, ux: f.nz, uz: -f.nx, hw: w / 2 + 0.2, hd: d / 2 + 0.2 };
  if (round.some((r) => meet(own, r, 0))) return;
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
  // (words stacked down tall boxes that stand out from the wall's edges, read from either way along the street)
  const yaw = Math.atan2(f.nz, -f.nx);
  for (const [side, on] of [[s, true], [-s, (seed >>> 14) % 5 < 2]] as [number, boolean][]) {
    if (!on) continue;
    const t = h > 12 ? 5.2 : 4.4, q = at(f, side * (w / 2 - 0.5), out + 0.92);
    b.kit.put(F_BLOCK, R0, q.x, 4.2 + t / 2 + (h > 15 && side === s ? 2.4 : 0), q.z, t / 4, t, 0.28, yaw, TUBES[(seed >>> (side > 0 ? 4 : 9)) % TUBES.length], K.LIGHTBOX, 1, (seed + (side > 0 ? 0 : 311)) % 4096, rim);
  }
  // and a painted picture on the wall's foot, square, over the shops
  const q = at(f, s * w * 0.18, out + 0.14);
  b.kit.put(F_BLOCK, R0, q.x, 4.75, q.z, 1.9, 1.7, 0.24, Math.atan2(f.nx, f.nz), TUBES[(seed >>> 7) % TUBES.length], K.LIGHTBOX, 0.9, (seed + 97) % 4096, rim);
}
/**
 * The kerb rail: along a named street, between the kerb and the palms, a low rail with a line of light down it (the
 * reference's teal line on both sides of the road). In lengths of the verge's 19 m; none at a driveway's mouth or within
 * 14 m of a junction, none at the venues or on the big signs' ground. 0.85 m high, 0.66 m off the kerb, no collider.
 */
export const RAIL_OUT = 0.66;
// From any point in the 300 m study, the five-cell view can see another
// three tiles along Harbor. Only the invented shop walls on that street
// need the longer sightline. This leaves mapped buildings untouched.
const harborSightline = (road:Link, x:number, z:number) =>
  road.label === 'South Harbor Boulevard' && harborRange(x, z) <= 150 + 3 * TILE;
export function rails(b:Batch, g:StreetGraph, id:number) {
  if (id === CLAUDINA) return;
  for (const road of g.cells.get(id) ?? []) {
    if (road.departure || road.arrival || !road.label || isVenueRoad(road.label)) continue;
    let h = 0; for (const ch of road.label) h = (h * 31 + ch.charCodeAt(0)) | 0;
    const pick = Math.abs(h) % 10, corridor = CORR.test(road.label);
    if (!corridor && pick > 6) continue;
    const hue = pick === 3 ? 0xff2f9e : pick === 5 ? 0x2f9bff : 0x1fe8cc, rim = pack565(hue);
    const p = road.path(), w = road.width;
    for (const side of road.twoWay ? [-1, 1] : [1]) for (let s = FIRST; s < p.len - 14; s += STEP) {
      const mid = p.at(s, side * (w + RAIL_OUT));
      if (key(mid.x, mid.z) !== id || venueNear(mid.x, mid.z, 14) || signGround(mid.x, mid.z)) continue;
      if (s - 9.5 < 14 || s + 9.5 > p.len - 14 || Math.abs(Math.sin(p.heading(s + 9.5) - p.heading(s - 9.5))) > 0.012) continue;
      let ok = true;
      for (let d = -9.5; d <= 9.5 && ok; d += 2.375) { const q = p.at(s + d, side * (w + RAIL_OUT)); ok = pavedGap(g, q.x, q.z) >= 0.6 && !drivewayAt(q.x, q.z, 2.2); }
      if (!ok) continue;
      const a = p.at(s - 9.5, side * (w + RAIL_OUT)), e = p.at(s + 9.5, side * (w + RAIL_OUT)), x = (a.x + e.x) / 2, z = (a.z + e.z) / 2, len = Math.hypot(e.x - a.x, e.z - a.z), yaw = Math.atan2(-(e.z - a.z), e.x - a.x);
      const steel = harborApproach(x, z) || harborSightline(road, x, z);
      b.kit.put(F_BLOCK, R0, x, 0.80, z, len, 0.055, 0.07, yaw, 0x20262b, steel ? K.PIPE : K.RAIL, steel ? 0 : 1.15, 0, steel ? 0 : rim);
      b.kit.put(F_BLOCK, R2, x, 0.42, z, len, 0.05, 0.05, yaw, 0x3a434a, K.PIPE, 0, 0, rim);
      for (let k = 0; k < 4; k++) { const t = (k + 0.5) / 4 - 0.5; if (pavedGap(g, x + (e.x - a.x) * t, z + (e.z - a.z) * t) >= 0.57) b.kit.put(F_BLOCK, R2, x + (e.x - a.x) * t, 0.39, z + (e.z - a.z) * t, 0.08, 0.80, 0.08, yaw, 0x3a434a, K.MAST, 0, 0, rim); }
    }
  }
}
// the canyon's colours: teal, magenta, red, amber (violet now and then); its walls dark, so the light has something to burn on
const NIGHT = [0x12dcc8, 0xff2a92, 0xff2b38, 0xff9a24, 0x12dcc8, 0xff2a92, 0xff3b2a, 0xffb340, 0x1fb8ff, 0xa044ff];
const DARK = [0x4b4f57, 0x5e4a42, 0x3e4a52, 0x6a5b4c, 0x4a4350, 0x56605c, 0x70503e, 0x39414c];
const STOREYS = [6, 8, 5, 10, 7, 12, 4, 9, 6, 11, 5, 8];
const NAMES = [0, 1, 2, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 22, 23, 24].concat([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((k) => NAMES20 + k));
/**
 * One wall of the canyon: a house 4 to 12 storeys high at the pavement, shops with lit rooms at its foot, and its signs:
 * names over the shops, tall blades standing out from both edges and stacked to the roof, wide boards across the storeys,
 * small boxes on arms, a screen on some; between them balconies, cooling units, pipes and cables. All of it records of
 * the street kit; what only the near tiles can show is ring 2 (Ultra; Retro keeps the houses, shops and signs).
 */
function wall(b:Batch, g:StreetGraph | null, plan:FrontPlan, round:Rect[]) {
  const { road, side, s, runs, seed } = plan, { air } = plan.wall!, p = road.path();
  // (some houses stand a step back from the line of their neighbours)
  const back = setback(plan), deep = plan.wall!.deep - back, line = road.width + FRONT + back;
  const mid = (air[0] + air[1]) / 2, W = air[1] - air[0] + (air[1] > 9.4 ? 0.04 : 0), q = p.at(s + mid, side * line), r = p.at(s + mid, side * (line + 1));
  const nx = q.x - r.x, nz = q.z - r.z, on = p.at(s + mid + 1, side * line);
  const way = (on.x - q.x) * nz - (on.z - q.z) * nx > 0 ? 1 : -1;   // (which way the face's own u runs along the street)
  const f:Face = { cx: q.x, cz: q.z, nx, nz, half: W / 2, span: W / 2, height: 4, floors: 1, step: 3.2, main: true, shop: true,
    tall: true, industrial: false, flats: false, house: false, near: true, entry: 0, depth: deep / 2, seed: seed % 9973, rim: 0 };
  const h = (k:number) => mix(seed + k * 131), hue = (k:number) => NIGHT[h(k) % NIGHT.length];
  const coast = harborSightline(road, q.x, q.z);
  const n = coast ? 1 : plan.wall!.low || STOREYS[(seed >>> 2) % STOREYS.length], G = [4.4, 4.6, 5.2, 4.4, 4.8][(seed >>> 17) % 5], paint = DARK[(seed >>> 5) % DARK.length], rim = pack565(hue(1));
  const flip = (seed >>> 9) & 1 ? 1 : -1, yaw = Math.atan2(nx, nz);
  // which of its two side walls stand free (the neighbour along the street is not there, or stops short of it)
  // (the outline's own u runs against the face's)
  const me = wallRect(road, side, s, air, plan.wall!.deep), ends = [-1, 1].filter((e) => {
    const o = -e * (me.hw + 0.45), gap = { ...me, x: me.x + me.ux * o, z: me.z + me.uz * o, hw: 0.4, hd: me.hd * 0.7 };
    return !round.some((r) => meet(gap, r, 0));
  });
  // the house: one mass, or a street wall with a slimmer, taller one set back behind it
  const step = n >= 7 && deep > 6 && (seed >>> 11) % 3 === 0, H1 = G + 3.2 * (step ? n - 3 : n), H = G + 3.2 * n;
  const whole = runs.length === 1 && runs[0][1] - runs[0][0] > air[1] - air[0] - 0.3, base = whole ? G : 5.52;   // (a driveway passes under the rest)
  piece(b, g, f, R0, 0, base, -deep, W, H1 - base, deep, paint, K.BLOCK, 1, rim);
  if (step) piece(b, g, f, R0, flip * W * 0.12, H1, -deep, W * 0.72, H - H1, deep - 2.6, DARK[(seed >>> 6) % DARK.length], K.BLOCK, 1, pack565(hue(2)));
  piece(b, g, f, R0, 0, H1, -deep - 0.1, W + 0.1, 0.45, deep + 0.4, 0x23272e, K.CANOPY, 0.8, rim);
  // the ground floor: each clear run a row of shops, a room behind every pane, a name over each. No two rows alike: bays of
  // different widths, a shop shut for the night behind its roller door, a narrow doorway with a lit stair between two
  // shops, and on one house in four the whole floor set back behind columns, the storeys above standing out over the walk
  const arcade = whole && deep > 5.5 && (seed >>> 19) % 4 === 0 ? 1.5 : 0;
  const shopEnds = ends.filter((e) => runs.some(([m, n]) => (e * way < 0 ? m < air[0] + 0.1 : n > air[1] - 0.1)));
  // (Kit's painted end walls: none behind an end's shop window, which dress() hangs on ends deeper than 4.5 m)
  const glazed = 2 + (deep > 4.5 && shopEnds.includes(1) ? 1 : 0) + (deep > 4.5 && shopEnds.includes(-1) ? 2 : 0);
  runs.forEach(([a, e], ri) => {
    const w = whole ? W : e - a, um = whole ? 0 : way * ((a + e) / 2 - mid), o = -arcade, head = G - 1.42, base0 = 0x23272d;
    piece(b, g, f, R0, um, 0, -deep, w, base + 0.02, deep - arcade, 0x2a2e35, K.PILASTER, glazed, rim);
    if (arcade) piece(b, g, f, R0, um, G - 0.3, -arcade - 0.05, w, 0.32, arcade + 0.05, 0x23272e, K.CANOPY, 1, rim);
    for (let u0 = um - w / 2, k = 0, left = w; left > 1.2 && k < 7; k++) {
      const m = h(10 + k + ri * 9), c = NIGHT[(m >>> 4) % NIGHT.length], door = k > 0 && m % 4 === 0 && left > 5;
      let bw = door ? 1.7 : [3.4, 4.6, 5.8, 4.0][(m >>> 7) % 4]; if (left - bw < 3) bw = door ? bw : left;
      const u = u0 + bw / 2, shut = !door && (m >>> 10) % 6 === 0;
      if (door) {
        piece(b, g, f, R0, u, 0.02, o, 1.15, 2.5, 0.06, 0x1a2228, K.DOOR, 1.3, pack565(c));
        piece(b, g, f, R2, u, 2.62, o, 1.5, 0.12, 0.7, 0x23272e, K.CANOPY, 1.2, pack565(c));
        put(b, f, R0, u, head + 0.75, o + 0.18, 1.3, 0.62, 0.2, yaw, c, signSeed(29, 0));
      } else {
        if (shut) piece(b, g, f, R0, u, 0.05, o, bw - 0.5, head - 0.2, 0.08, (m >>> 3) & 1 ? 0x3d454c : 0x4a4038, K.ROLLER);
        else piece(b, g, f, R0, u, 0.34, o, bw - 0.46, head - 0.38, 0.07, c, K.SHOPBACK, 0.8, pack565(c));
        if (!shut) piece(b, g, f, R2, u, 0, o, bw - 0.4, 0.36, 0.2, base0, K.SILL);
        if (!shut && !arcade && m % 5 < 2) tent(b, g, f, u, bw - 0.5, head + 0.26, 1.35, FABRIC[(m >>> 5) % FABRIC.length], seed + k * 7, pack565(c));
        else piece(b, g, f, R2, u, head, o, bw - 0.3, 0.1, 1.05, 0x23272e, K.CANOPY, 1, pack565(c));
        const cell = NAMES[(plan.slot * 7 + road.id * 11 + (side > 0 ? 17 : 0) + k * 13 + ri * 5) % NAMES.length], sw = Math.min(bw - 0.35, 5.2);
        if (!shut || m & 64) put(b, f, R0, u, head + 0.86, 0.2 + (arcade ? 0.02 : 0), sw, Math.min(1.16, sw / 3.9), 0.26, yaw, c, signSeed(cell, shut ? 5 : m >>> 12));
      }
      piece(b, g, f, R2, u0 + 0.02, 0, 0, 0.36, G, 0.24, 0x343a42, K.PILASTER);
      u0 += bw; left -= bw;
    }
    piece(b, g, f, R2, um + w / 2 - 0.02, 0, 0, 0.36, G, 0.24, 0x343a42, K.PILASTER);
  });
  piece(b, g, f, R0, 0, base + 0.02, -0.05, W, 0.2, 0.5, paint, K.CORNICE);
  if (coast) return;   // keep the shop, its canopy and one storey above it, without a stack of signs
  dress(b, g, f, W, base, H1, 5.0, seed, plan.slot * 7 + road.id * 11 + (side > 0 ? 17 : 0), rim, deep, ends,
    shopEnds, arcade);
  // the roof: a tank or a condenser, a mast, and on some a name standing on a frame
  const rm = h(150), c = at(f, flip * W * 0.24, -deep * 0.5);
  b.kit.put(F_BLOCK, R2, c.x, H1 + 1.4, c.z, 2.0, 2.0, 1.9, yaw, 0x59626a, rm & 1 ? K.TANK : K.CONDENSER);
  if (!step) { const a = at(f, -flip * W * 0.3, -deep * 0.4); b.kit.put(F_BLOCK, R2, a.x, H1 + 3.2, a.z, 0.12, 6, 0.12, yaw, 0x59626a, K.MAST);
    if (rm % 3 === 0 && W > 9) { const t = Math.min(9.5, W * 0.6); put(b, f, R0, 0, H1 + 1.1 + t / 8, -0.7, t, t / 4, 0.3, yaw, hue(151), signSeed(NAMES[(plan.slot * 3 + road.id) % NAMES.length], rm % 3));
      const k2 = at(f, 0, -1.2); b.kit.put(F_BLOCK, R2, k2.x, H1 + 0.9, k2.z, t * 0.9, 1.8, 0.5, yaw, 0x4a5158, K.SCAFFOLD); } }
  // its light on the kerb lane (Retro's streaks)
  const kerb = p.at(s + mid, side * (road.width - 0.6));
  if (plan.slot & 1) b.glints.push({ x: kerb.x, z: kerb.z, colour: hue(1), width: 0.6, reach: 16, y: 4 });
}
/**
 * What hangs on a tall face between its foot and its roof (`low`: nothing below it): blades, boards, small boxes,
 * balconies, cooling units and pipes. `turn` picks the names, so that neighbours differ; `ends`: the side walls to dress;
 * `shops`: those of them with a shop floor under them, set back by `arcade`.
 */
function dress(b:Batch, g:StreetGraph | null, f:Face, W:number, G:number, H1:number, low:number, seed:number, turn:number, rim:number, deep:number, ends:number[], shops:number[] = [], arcade = 0) {
  const h = (k:number) => mix(seed + k * 131), hue = (k:number) => NIGHT[h(k) % NIGHT.length];
  const flip = (seed >>> 9) & 1 ? 1 : -1, yaw = Math.atan2(f.nx, f.nz), out = Math.atan2(f.nz, -f.nx);
  // (what hangs where on the front, so that no balcony stands before a name and no cooling unit in a picture)
  const taken:number[][] = [], hang = (u:number, w:number, lo:number, hi:number) => { taken.push([u - w / 2, u + w / 2, lo, hi]); };
  const bare = (u:number, w:number, lo:number, hi:number) => !taken.some((t) => u + w / 2 > t[0] - 0.1 && u - w / 2 < t[1] + 0.1 && hi > t[2] - 0.1 && lo < t[3] + 0.1);
  // the blades: stacked up both edges, standing out over the walk, both faces readable from the car
  const arm = (u:number, y:number, l:number) => { const c = at(f, u, l / 2); b.kit.put(F_BLOCK, R2, c.x, y, c.z, l, 0.08, 0.08, out, 0x2f353c, K.BRACKET); };
  for (const e of [flip, -flip]) {
    let y = low + (h(50 + e) % 5) * 0.45, k = 0;
    const top = H1 - 0.4, u = e * (W / 2 - 0.55);
    while (top - y > 2.2 && k < (e === flip ? 4 : 2)) {
      const m = h(60 + k * 3 + e), big = k === (m >>> 9) % 2 && top - y > 6;
      const t = big ? Math.min(top - y, 7.2 + (m % 4) * 1.2) : Math.min(top - y, 2.6 + (m % 3) * 0.7), w = big ? 1.8 + (m >>> 4) % 3 * 0.25 : Math.min(1.5, t * 0.42 + (m >>> 5) % 2 * 0.3);
      if (!clearOut(g, f, u, 0.45 + w, 0.2)) break;   // (at a corner nothing hangs over the side street)
      hang(u, 0.4, y, y + t); const c = at(f, u, 0.35 + w / 2);
      if ((m >>> 6) % 4 === 0 && !big) b.kit.put(F_BLOCK, R0, c.x, y + w / 2, c.z, w, w, 0.3, out, hue(70 + k + e), K.LIGHTBOX, 1, m % 4096, rim);
      else b.kit.put(F_BLOCK, R0, c.x, y + t / 2, c.z, w, t, 0.3, out, hue(70 + k + e), K.SIGN, 1, signSeed(BLADES0 + (turn * 7 + k * 3 + (e === flip ? 0 : 8)) % 16, m >>> 8), rim);
      arm(u, y + t - 0.25, 0.5 + w * 0.5); arm(u, y + 0.3, 0.5 + w * 0.5);
      y += ((m >>> 6) % 4 === 0 && !big ? w : t) + 0.35 + (m >>> 10) % 3 * 0.5; k++;
    }
  }
  // and on a wide house one more in its middle, hung far out over the walk
  if (W > 12 && low < 5.6 && H1 > 15 && h(58) % 3 < 2) {
    const m = h(59), w = 1.7 + (m % 3) * 0.2, t = Math.min(H1 - 8, 6.4 + (m >>> 3) % 3), u = ((m >>> 5) % 3 - 1) * 1.6, ok = clearOut(g, f, u, 1.1 + w, 0.2), c = at(f, u, 1.0 + w / 2);
    if (ok) { hang(u, 0.4, 5.7, 5.7 + t);
    b.kit.put(F_BLOCK, R0, c.x, 5.7 + t / 2, c.z, w, t, 0.32, out, hue(57), K.SIGN, 1, signSeed(BLADES0 + (m >>> 8) % 16, m >>> 12), rim);
    arm(u, 5.7 + t - 0.3, 1.1 + w * 0.5); arm(u, 6.1, 1.1 + w * 0.5); }
  }
  // the boards across the front, a storey or two each, one of them a screen on some houses
  const inner = W - 3.4; let y = low < 5.6 ? G + 2.0 : G + 0.75, k = 0;
  if (inner > 3.5) while (y < H1 - 1.6 && k < 5) {
    const m = h(80 + k), kind = m % 6, sw = Math.min(inner, 3.6 + (m >>> 4) % 5 * 1.5), u = ((m >>> 8) % 5 - 2) / 4 * (inner - sw);
    if (kind === 0 && H1 - y > 5 && inner > 5) {
      const t = Math.min(4.6, H1 - y - 0.6), ww = Math.min(inner, 7.5);
      piece(b, g, f, R0, u * 0.4, y, 0, ww, t, 0.3, hue(90 + k), K.LED, 1, pack565(hue(91 + k))); hang(u * 0.4, ww, y, y + t); y += t + 0.8;
    } else if (kind === 1) y += 3.2;   // (a storey left to its windows)
    else {
      const t = kind === 2 ? sw / 2.6 : sw / 3.9, cell = NAMES[(turn + k * 5 + 3) % NAMES.length];
      put(b, f, R0, u, y + t / 2, 0.26, sw, t, 0.34, yaw, hue(90 + k), signSeed(cell, m >>> 11));
      hang(u, sw, y, y + t); for (const e of [-0.4, 0.4]) piece(b, g, f, R2, u + e * sw, y - 0.3, 0, 0.07, t + 0.6, 0.08, 0x2f353c, K.PIPE);
      y += t + 0.55 + (m >>> 14) % 3 * 0.8;
    }
    k++;
  }
  // small boxes on arms at eye height for the driver, one a bay
  if (low < 5.6) for (let i = 0; i < 2; i++) {
    const m = h(110 + i), u = (i ? 0.22 : -0.2) * W, w = 1.05 + (m % 3) * 0.2; if (!clearOut(g, f, u, 0.4 + w, 0.2)) continue; const c = at(f, u, 0.3 + w / 2);
    b.kit.put(F_BLOCK, R0, c.x, 4.75 + (m >>> 3) % 3 * 0.35 + w / 2, c.z, w, w, 0.24, out, hue(112 + i), K.LIGHTBOX, 1, m % 4096, rim); arm(u, 4.9 + w, 0.4 + w * 0.6);
  }
  // what people have hung on it: balconies, cooling units, pipes, a cable from arm to arm
  for (let i = low < 5.6 ? 1 : 0; i < 8; i++) for (let j = 0; j < 3; j++) {
    const m = h(120 + i * 5 + j), u = (j - 1) * W * 0.3 + ((m >>> 5) % 3 - 1) * 0.5, y0 = G + 3.2 * i;
    if (y0 > H1 - 2) break;
    if (m % 7 < 2 && bare(u, 2.6, y0 - 0.2, y0 + 1.1) && piece(b, g, f, R2, u, y0 - 0.12, 0, 2.6, 0.14, 1.05, 0x3a4048, K.LEDGE)) piece(b, g, f, R2, u, y0, 1.0, 2.6, 1.0, 0.05, 0x59626a, K.FENCE);
    else if (m % 7 < 4 && bare(u, 0.86, y0 + 0.3, y0 + 0.9)) piece(b, g, f, R2, u, y0 + 0.3, 0, 0.86, 0.58, 0.4, 0x8d9498, K.AC);
  }
  for (const e of [-0.36, 0.08, 0.41]) piece(b, g, f, R2, e * W, G, 0, 0.09, H1 - G, 0.09, 0x4a5158, K.PIPE);
  // a side wall nothing stands against (a street's corner, a lot's edge): a tall picture or word on it, names under it
  for (const e of ends) {
    if (g && [0.1, 0.35, 0.65, 0.9].some((t) => { const q = at(f, e * (W / 2 + 0.4), -deep * t); return pavedGap(g, q.x, q.z) < 0.55; })) continue;
    const c = at(f, e * W / 2, -deep / 2), x = c.x + f.nz * e * 0.2, z = c.z - f.nx * e * 0.2, m = h(170 + e), way = Math.atan2(f.nz * e, -f.nx * e), room = Math.min(deep - 0.8, 9), foot = Math.max(G + 0.6, low + 0.5);
    let y = foot;
    if (m & 1) { const t = Math.min(H1 - foot - 1, room * (m & 2 ? 1.25 : 0.62)); if (t > 1.6) { b.kit.put(F_BLOCK, R0, x, y + t / 2, z, room, t, 0.3, way, hue(171 + e), K.LED, 1, m % 4096, pack565(hue(174 + e))); y += t + 0.7; } }
    else { const t = Math.min(H1 - foot - 1, room * 3.4, 15), w = Math.min(room, t / 3.4); if (t > 3) { b.kit.put(F_BLOCK, R0, x, y + t / 2, z, w, t, 0.34, way, hue(171 + e), K.SIGN, 1, signSeed(BLADES0 + (m >>> 3) % 16, m >>> 8), rim); y = H1; } }
    while (y < H1 - 2.6) { const w = room * (0.7 + (h(180 + Math.round(y)) % 4) * 0.1), t = w / 3.8; b.kit.put(F_BLOCK, R0, x, y + t / 2, z, w, t, 0.3, way, hue(181 + Math.round(y)), K.SIGN, 1, signSeed(NAMES[(turn + 11 + Math.round(y)) % NAMES.length], h(182 + Math.round(y))), rim); y += t + 1.7; }
    if (low < 5.6 && deep > 4.5 && shops.includes(e)) b.kit.put(F_BLOCK, R0, x - f.nz * e * 0.14 - f.nx * arcade / 2, 1.65, z + f.nx * e * 0.14 - f.nz * arcade / 2, deep - arcade - 1, 2.6, 0.08, way, hue(176 + e), K.SHOPBACK, 0.8, m % 4096, pack565(hue(176 + e)));
  }
}
/**
 * (the canyon) The old low houses on the walled streets grow: 4 to 10 storeys on their own roofs, dressed like the walls
 * beside them. Nothing new on the ground, so every collider, driveway and door stays. `roof`: where the house ends now.
 */
export function grow(b:Batch, g:StreetGraph, data:number[], up:Growth | null) {
  if (!up || harborSightline(g.links[up.id], up.x, up.z)) return;
  const { x, z, c, s, roof, W, D, end, sg, near, id } = up;
  const seed = mix(Math.abs((data[0] * 57 + data[1] * 13) | 0) + 77), hue = NIGHT[seed % NIGHT.length], rim = pack565(hue);
  b.kit.slim = !!up.low;
  const n = up.low || 3 + STOREYS[(seed >>> 3) % STOREYS.length] * 0.6 | 0, H = roof + 3.2 * n, yaw = Math.atan2(s, c);
  b.kit.put(F_BLOCK, R0, x, (roof - 0.6 + H) / 2, z, W, H - roof + 0.6, D, yaw, DARK[(seed >>> 5) % DARK.length], K.BLOCK, 1, seed % 4096, rim);
  b.kit.put(F_BLOCK, R0, x, H + 0.2, z, W + 0.4, 0.45, D + 0.4, yaw, 0x23272e, K.CANOPY, 0.8, 0, rim);
  const nx = sg * (end ? c : s), nz = sg * (end ? -s : c), hd = (end ? W : D) / 2, w = end ? D : W;
  const f:Face = { cx: x + nx * hd, cz: z + nz * hd, nx, nz, half: w / 2, span: w / 2, height: H, floors: n, step: 3.2, main: true, shop: false,
    tall: true, industrial: false, flats: false, house: false, near: true, entry: 0, depth: hd, seed: seed % 9973, rim: 0 };
  // (behind the walls only its upper storeys show: one tall word on them is enough)
  if (near - hd > 9) { const t = Math.min(12, H - roof - 1), q = at(f, w * 0.2, 0.2); if (t > 5) b.kit.put(F_BLOCK, R0, q.x, H - 0.6 - t / 2, q.z, t / 3.8, t, 0.34, Math.atan2(nx, nz), NIGHT[(seed >>> 7) % NIGHT.length], K.SIGN, 1, signSeed(BLADES0 + (seed >>> 9) % 16, seed >>> 13), rim); return; }
  // (a long house carries its signs in lengths of a wall)
  const m = Math.max(1, Math.round(w / 20));
  for (let k = 0; k < m; k++) {
    const q = at(f, -w / 2 + (k + 0.5) * w / m, 0), part = { ...f, cx: q.x, cz: q.z, half: w / m / 2, span: w / m / 2 };
    dress(b, g, part, w / m, roof, H, Math.max(5.6, roof + 0.5), seed + k * 7, id * 11 + k * 9 + (seed % 5), rim, 2 * hd, m === 1 ? [-1, 1] : k === 0 ? [-1] : k === m - 1 ? [1] : []);
  }
  b.kit.slim = false;
}
/** whether and how far such a house grows (asked before its faces are built: its own roof then carries no sign) */
export interface Growth { x:number; z:number; c:number; s:number; roof:number; W:number; D:number; end:boolean; sg:number; near:number; id:number; low?:number }
export function growth(g:StreetGraph, data:number[], outline:boolean):Growth | null {
  const x = data[0] / 10, z = data[1] / 10, a = -data[5] / 1000, c = Math.cos(a), s = Math.sin(a), roof = Math.max(4, data[4] / 10);
  let W = data[2] / 10 - 0.7, D = data[3] / 10 - 0.7;
  if (roof > 22 || Math.min(W, D) < 5.5 || venueNear(x, z, Math.hypot(W, D) / 2 + 14) || signGround(x, z)) return null;
  // the walled street it stands on, and which of its four sides looks at it
  let near = Infinity, px = 0, pz = 0, id = 0;
  for (const r of g.near(x, z)) {
    if (!WALLED.test(r.label) || r.departure || r.arrival) continue;
    const p = r.path(), q = r.nearest(x, z);
    if (q.s < 0 || q.s > p.len || Math.abs(q.d) - r.width > near) continue;
    const o = p.at(q.s, 0); near = Math.abs(q.d) - r.width; px = o.x - x; pz = o.z - z; id = r.id;
  }
  // (neon pass 5: or the side street it stands on, where that has its own low houses; one to three storeys then)
  let low = 0;
  if (near === Infinity) for (const r of g.near(x, z)) {
    if (!lows(g, r)) continue;
    const p = r.path(), q = r.nearest(x, z);
    if (q.s < 0 || q.s > p.len || Math.abs(q.d) - r.width > near) continue;
    const n = lowAt(g, r, q.s, mix(Math.abs((data[0] * 31 + data[1] * 7) | 0))); if (!n) continue;
    const o = p.at(q.s, 0); near = Math.abs(q.d) - r.width; px = o.x - x; pz = o.z - z; id = r.id; low = Math.max(1, n - 2);
  }
  if (near === Infinity || (low && onPaved(g, x, z, 1))) return null;
  const u = px * c - pz * s, v = px * s + pz * c, end = Math.abs(u) / W > Math.abs(v) / D, sg = (end ? u : v) > 0 ? 1 : -1;
  if (near - (end ? W : D) / 2 > 26) return null;
  if (outline) {   // (a measured outline: the largest share of its rectangle that stands on it)
    let k = 1; const o = outlineOf(data);
    if (!o) return null;
    const inside = (px:number, pz:number) => { let y = false; for (let m = 0, q = o.length - 2; m < o.length; q = m, m += 2) if ((o[m + 1] > pz) !== (o[q + 1] > pz) && px < ((o[q] - o[m]) * (pz - o[m + 1])) / (o[q + 1] - o[m + 1]) + o[m]) y = !y; return y; };
    const on = (t:number) => [-0.5, -0.17, 0.17, 0.5].every((i) => [-0.5, -0.17, 0.17, 0.5].every((j) => { const lx = i * W * t, lz = j * D * t; return inside(x + lx * c + lz * s, z - lx * s + lz * c); }));
    while (k > 0.55 && !on(k)) k -= 0.08;
    if (k <= 0.55) return null;
    W *= k; D *= k; if (Math.min(W, D) < 5.5) return null;
  }
  for (const i of [-0.5, 0, 0.5]) for (const j of [-0.5, 0, 0.5]) if (signGround(x + i * W * c + j * D * s, z - i * W * s + j * D * c)) return null;
  if (Math.max(W, D) > 72) return null;
  // (two mapped houses can overlap: the lower one does not grow into the taller)
  const i0 = Math.floor(x / 160), j0 = Math.floor(z / 160), hold = (l:number[], px:number, pz:number) => {
    const lc = Math.cos(-l[5] / 1000), ls = Math.sin(-l[5] / 1000), dx = px - l[0] / 10, dz = pz - l[1] / 10;
    return Math.abs(dx * lc - dz * ls) < l[2] / 20 + 1 && Math.abs(dx * ls + dz * lc) < l[3] / 20 + 1;
  }, mine = [data[0], data[1], (W - 2) * 10, (D - 2) * 10, 0, data[5]];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const l of g.lots.get(i0 + i + 1000 * (j0 + j)) ?? []) {
    if (l === data || Math.max(4, l[4] / 10) < roof || (Math.max(4, l[4] / 10) === roof && (l[0] - data[0] || l[1] - data[1]) > 0) || Math.hypot(l[0] / 10 - x, l[1] / 10 - z) > (Math.hypot(W, D) + Math.hypot(l[2], l[3]) / 10) / 2 + 2) continue;
    if (hold(mine, l[0] / 10, l[1] / 10)) return null;
    for (let k = 0; k < 49; k++) { const lx = ((k % 7) / 6 - 0.5) * W, lz = ((k / 7 | 0) / 6 - 0.5) * D; if (hold(l, x + lx * c + lz * s, z - lx * s + lz * c)) return null; }
  }
  return { x, z, c, s, roof, W, D, end, sg, near, id, low };
}
const put = (b:Batch, f:Face, ring:number, u:number, y:number, o:number, w:number, h:number, d:number, yaw:number, hue:number, seed:number) => {
  const c = at(f, u, o); b.kit.put(F_BLOCK, ring, c.x, y, c.z, w, h, d, yaw, hue, K.SIGN, 1, seed, 0);
};
/** build the tile's planned fronts (after its buildings, before its people: they take the fronts' light) */
export function frontage(b:Batch, g:StreetGraph, id:number, plan:Map<number, FrontPlan>) {
  if (!plan.size) return;
  const ctx = ctxOf(b, g, id), L = lanesOf(id), round = wallsRound(g, id).map(([, r]) => r), walls:Rect[] = [];
  // (what stands beside a wall: this tile's own as they came out, the next tiles' as planned)
  for (const f of plan.values()) if (f.wall) walls.push({ ...wallRect(f.road, f.side, f.s, f.wall.air, f.wall.deep), low: !!f.wall.low });
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (i || j) walls.push(...rawWalls(g, id + i + 1000 * j).rects.values());
  // (a main street's wall keeps its side wall's signs where only a low house stands beside it: they show over its roof)
  const tall = walls.filter((r) => !r.low);
  for (const f of plan.values()) if (f.wall) { b.kit.slim = !!f.wall.low; wall(b, f.wall.open ? null : g, f, f.wall.low ? walls : tall); }
  b.kit.slim = false;
  for (const { road, side, s, runs, seed:slotSeed, wall:tallOne } of plan.values()) if (!tallOne) for (const [a, e] of runs) {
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
    if (a === runs[0][0] || !runs[1]) block(b, g, ctx, L, round, f, mix(seed + 5));
  }
}
