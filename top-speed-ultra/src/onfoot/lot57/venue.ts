// Lot 57 built in code (PROJECT_OC_ON_FOOT.md, "The venue" and "Site plan"): the Shed (a brick-red tilt-up taproom
// with a five-tooth north-light sawtooth roof and four glass roll-up doors onto the yard; inside, a 16 m bar with 20
// stools, a tap wall of plain coloured handles, stainless tanks behind glass, high-tops, tap cards and the
// game's local leaderboard), the yard (12 communal tables, 8 light poles, about 300 bulbs on catenaries, 4 patio
// heaters), the lawn (three bag-toss lanes, a stacking-block table, lawn chairs), the food-truck bay (our Two Lane
// Tacos and Night Shift Noodles, picnic tables), the brick planter wall and gate on Orangewood, our sign, and the
// fences. Every size is our design; every name and mark is ours (fictional). Local metres (coords.ts).
import { finish, type Steps } from '../engine/slices';
import * as THREE from 'three';
import { Batch, Kit, P2, rand } from './geom';
import { Collider, seg, box, boxMM, circ } from './collide';
import { PLAN } from './coords';
import { ATLAS, MURAL } from './tex';
import { cafeChair, herringbone, tapWall, ventilation } from './hall';
import type { Mats } from './mats';
import { dressVenue, fireTable } from './dress';
import { benchTread } from '../people/furniture';

export const HEX = {
  teal: 0x12333a, cream: 0xf3e6c4, red: 0xc8462f, patina: 0x4f7f6a, brick: 0x8e4a36,
  black: 0x1b1d1f, steel: 0x2b2e31, cedar: 0xb07a50, oak: 0xb88a5c, concrete: 0xbab4a8, interior: 0xe4ded2, soil: 0x4a3a2c,
};

export type SeatKind = 'bench' | 'stool' | 'hightop' | 'picnic' | 'lawn';
/** a place to sit: where the body sits (x, z, seat height y), which way it faces, and where you stand to sit down */
export interface Seat { id: number; x: number; z: number; y: number; face: number; kind: SeatKind; at: string; ax: number; az: number; stepOver?: boolean; booth?: import('../people/booth').Booth }
/** a place to do something (order at the bar or a truck window, play a lawn game) */
export interface Spot { kind: 'bar' | 'truck' | 'game'; x: number; z: number; face: number; label: string }
/**
 * A counter you order across (the Shed's bar, a truck's window): its serving edge, a line at x from z0 to z1 (local
 * metres) with you on the `side` it faces (+1 east, -1 west); where a served item is set down on it (setX, setY, at
 * your z along it); and the staff member's post behind it: where they serve (x, facing `face`), where they turn to
 * make an order (workX, facing `workFace`), the floor height and how far along it they move.
 */
export interface CounterSpot {
  id: 'bar' | 'tacos' | 'noodles'; label: string;
  x: number; z0: number; z1: number; side: 1 | -1;
  setX: number; setY: number;
  staff: { x: number; workX: number; y: number; z: number; z0: number; z1: number; face: number; workFace: number };
}

export interface Venue {
  colliders: Collider[];
  seats: Seat[];
  spots: Spot[];
  counters: CounterSpot[];
  bulbs: THREE.Vector3[];
  wires: number[];                    // line segment pairs (x, y, z, x, y, z)
  heaters: THREE.Vector3[];
  /** colliders that hold when the venue is closed (gates and doors shut) */
  closedOnly: Collider[];
  /** colliders that hold only while open (the gate leaves swung open against the wall) */
  openOnly: Collider[];
  /** where a person stands in each catenary's light, for the high presets' few real lights */
  lightSpots: { x: number; y: number; z: number; i: number }[];
  /** the Shed's pendants (on whenever it's open), for the same few real lights indoors */
  insideLights: { x: number; y: number; z: number; i: number }[];
  trees: Tree[];
  /** the food trucks' wheels (the page instances a tyre and a rim at each): centre, and which side faces out */
  wheels: { x: number; y: number; z: number; side: 1 | -1 }[];
}
/** a tree to instance: olive-ish in planters, shade trees in the lot, palms along the streets */
export interface Tree { x: number; z: number; y: number; s: number; kind: 'olive' | 'shade' | 'palm' }

const faceTo = (dx: number, dz: number) => Math.atan2(dx, dz);
/** the lawn's two fire tables, the lawn chairs round each (P1d) */
const FIRES: [number, number][] = [[26, -21], [46, -22]];

export function* buildVenueSteps(kit: Kit, m: Mats): Steps<Venue> {
  const col: Collider[] = [], seats: Seat[] = [], spots: Spot[] = [], closedOnly: Collider[] = [], openOnly: Collider[] = [], counters: CounterSpot[] = [];
  const trees: Tree[] = [];
  const insideLights: { x: number; y: number; z: number; i: number }[] = [];
  const r = rand(5757);
  const venueWheels: Venue['wheels'] = [], bulbsExtra: THREE.Vector3[] = [];
  // ---------------------------------------------------------------- batches (one draw call per material family)
  const tilt = kit.get('shed-walls', m.tilt, { uv: 3.2, cast: true });
  const inner = kit.get('shed-inside', m.block, { uv: 3.2 });
  const enamel = kit.get('shed-enamel', m.enamel);
  const roof = kit.get('shed-roof', m.roof, { uv: 2, cast: true });
  const floor = kit.get('shed-floor', m.shedFloor, { uv: 4.5, ao: false });
  const mural = kit.get('shed-mural', m.mural, { uv: 1, ao: false });
  const pavers = kit.get('yard-pavers', m.pavers, { uv: 4, ao: false });
  const concrete = kit.get('venue-concrete', m.concrete, { uv: 4 });
  const turf = kit.get('lawn-turf', m.turf, { uv: 5, ao: false });
  const wood = kit.get('venue-wood', m.wood, { uv: 1.6, cast: true });
  const steel = kit.get('venue-steel', m.steel, { cast: true });
  // the fine steel (stools, chair and table legs, lamp stems): joined last, so that a view from far off can stop before it (main.ts)
  const fine = kit.get('venue-steel-fine', m.steel, { cast: true });
  const paint = kit.get('venue-paint', m.paint, { cast: true });
  const stainless = kit.get('venue-stainless', m.stainless, { cast: true });
  const brick = kit.get('frontage-brick', m.brick, { uv: 2, cast: true });
  const plants = kit.get('venue-plants', m.plant, { cast: true });
  const canvas = kit.get('venue-canvas', m.canvas, { uv: 1, cast: true });
  const rubber = kit.get('venue-rubber', m.rubber);
  const glass = kit.get('venue-glass', m.glass, { glow: false, order: 2 });
  const glazing = kit.get('shed-glazing', m.glazing, { glow: false, cast: true });
  const skylight = kit.get('shed-skylight', m.skylight, { glow: false });
  const labels = kit.get('venue-labels', m.labels, { uv: 1 });
  const paintLabels = kit.get('venue-labels-paint', m.labelsAlpha, { uv: 1, order: 1 });
  const signFace = kit.get('sign-face', m.sign, { glow: false });
  const screen = kit.get('shed-screen', m.screen, { glow: false });
  const reader = kit.get('sign-reader', m.readerBoard, { glow: false });
  const windowGlow = kit.get('truck-windows', m.window, { glow: false });
  const flame = kit.get('heater-flames', m.flame, { glow: false });
  const shadows = kit.get('contact-shadows', m.blob, { glow: false, ao: false, order: 1 });
  const glazingTruck = kit.get('truck-glass', m.cabGlass, { glow: false });
  const pylonFace = kit.get('sign-pylon', m.pylon, { glow: false });
  // detail tiers (the page shows them by preset): 'lo-' on Low and High only, 'ultra-' on Ultra only (the finer
  // version of the same things, and the small things that only Ultra draws)
  const loPaint = kit.get('lo-paint', m.paint);
  // High and Ultra ('hq-') against Low ('phone-'): the finer round things seen up close (barrel tables, stool seats) and
  // the small things only High and Ultra draw (table caddies, umbrella ribs), so Low stays inside its triangle budget
  const hqWood = kit.get('hq-wood', m.wood, { uv: 1.6, cast: true }), phWood = kit.get('phone-wood', m.wood, { uv: 1.6, cast: true });
  const hqSteel = kit.get('hq-steel', m.steel, { cast: true }), phSteel = kit.get('phone-steel', m.steel, { cast: true });
  const hqPaint = kit.get('hq-paint', m.paint, { cast: true });
  // the bougainvilleas' extra leaves (about 4 in 9): High and Ultra only, so a phone draws a sparser bush
  const hqPlants = kit.get('hq-venue-plants', m.plant, { cast: true });
  const uPaint = kit.get('ultra-paint', m.paint), uSteel = kit.get('ultra-steel', m.stainless), uGlass = kit.get('ultra-glass', m.glass, { glow: false, order: 2 });
  // state: the gate leaves and the Shed's doors, open or shut (the page shows one set by the clock)
  const openSteel = kit.get('when-open-steel', m.steel, { cast: true });
  const shutSteel = kit.get('when-closed-steel', m.steel, { cast: true });
  const shutDoors = kit.get('when-closed-doors', m.doorGlass, { glow: false, order: 3 });
  const openDoors = kit.get('when-open-doors', m.doorGlass, { glow: false, order: 3 });

  /** a soft dark blob under a prop (the contact shadow a shadow map can't resolve; the only one on Low) */
  const blob = (cx: number, cz: number, sx: number, sz: number, rot = 0) => {
    const c = Math.cos(rot), s = Math.sin(rot), hx = sx / 2, hz = sz / 2;
    const P = (x: number, z: number) => [cx + x * c + z * s, 0.03, cz - x * s + z * c];
    shadows.uvQuad(P(-hx, hz), P(hx, hz), P(hx, -hz), P(-hx, -hz), { u0: 0, v0: 0, u1: 1, v1: 1 });
  };

  // ---------------------------------------------------------------- the Shed
  shed(); yield; yard(); yield; lawn(); yield; trucks(); yield; frontage(); yield; fences();
  yield;
  const lights = stringLights();
  // P1d: the dressing (fire tables' pads and glow, the doors' hoods, the menu board, the pylon's neon, bike racks,
  // kegs, the pools of light, the ground's baked occlusion and variation: lot57/dress.ts)
  const HEATERS: [number, number][] = [[-7.5, -26], [10.5, -26], [-7.5, -12], [10.5, -12]];
  const dressed = dressVenue(kit, m, col, lights.bulbs, HEATERS, FIRES);
  col.push(...dressed.colliders);

  function wallRun(B: Batch, In: Batch | null, dir: 'x' | 'z', at: number, u0: number, u1: number, t: number, top: (u: number) => number,
    holes: { a: number; b: number; y0: number; y1: number }[], out: 1 | -1, hex: number, inHex: number, breaks: number[] = []) {
    // P(u, y, side): side +1 the outer face, -1 the inner
    const P = (u: number, y: number, side: number) => dir === 'x' ? [u, y, at + out * side * t / 2] : [at + out * side * t / 2, y, u];
    const us = [...new Set([u0, u1, ...breaks, ...holes.flatMap((h) => [h.a, h.b])])].filter((u) => u >= u0 && u <= u1).sort((a, b) => a - b);
    // a face of the strip [p, q] between heights y0(u) and y1(u), on one side, facing outward on that side
    const strip = (p: number, q: number, y0p: number, y0q: number, y1p: number, y1q: number, side: number) => {
      const Bt = side > 0 ? B : In; if (!Bt) return;
      const c = side > 0 ? hex : inHex;
      // seen from that side, does u run left to right? outer face of a dir-x wall with out = +1 faces +z: u = x runs right
      const ltr = (dir === 'x' ? out : -out) * side > 0;
      const a = P(p, y0p, side), b = P(q, y0q, side), cc = P(q, y1q, side), d = P(p, y1p, side);
      if (ltr) Bt.quad(a, b, cc, d, c); else Bt.quad(b, a, d, cc, c);
    };
    for (let k = 0; k + 1 < us.length; k++) {
      const p = us[k], q = us[k + 1], mid = (p + q) / 2, eps = 1e-4;
      const tp = top(p + eps), tq = top(q - eps);
      const h = holes.find((hh) => hh.a <= mid && mid <= hh.b);
      for (const side of [1, -1]) {
        if (!h) strip(p, q, 0, 0, tp, tq, side);
        else {
          if (h.y0 > 0) strip(p, q, 0, 0, h.y0, h.y0, side);
          if (h.y1 < Math.min(tp, tq)) strip(p, q, h.y1, h.y1, tp, tq, side);
        }
      }
      // coping along the top (the inner batch has no roof over it from below, so only the outer one)
      const tA = P(p, tp, 1), tB = P(q, tq, 1), tC = P(q, tq, -1), tD = P(p, tp, -1);
      B.quad(tA, tB, tC, tD, hex); B.quad(tA, tD, tC, tB, hex);
    }
    // reveals: jambs, sills and heads of every hole
    for (const h of holes) {
      for (const [u, y0, y1] of [[h.a, h.y0, h.y1], [h.b, h.y0, h.y1]]) {
        const o0 = P(u, y0, 1), i0 = P(u, y0, -1), i1 = P(u, y1, -1), o1 = P(u, y1, 1);
        B.quad(o0, i0, i1, o1, hex); B.quad(i0, o0, o1, i1, hex);
      }
      for (const y of [h.y0, h.y1]) {
        if (y <= 0) continue;
        const a = P(h.a, y, 1), b = P(h.b, y, 1), c = P(h.b, y, -1), d = P(h.a, y, -1);
        B.quad(a, b, c, d, hex); B.quad(a, d, c, b, hex);
      }
    }
    // colliders: the solid stretches between the door holes (a hole starting above 0.3 m is a window: solid)
    const solid: [number, number][] = [];
    let s0 = u0;
    for (const h of [...holes].filter((hh) => hh.y0 < 0.3).sort((a, b) => a.a - b.a)) { if (h.a > s0) solid.push([s0, h.a]); s0 = Math.max(s0, h.b); }
    if (u1 > s0) solid.push([s0, u1]);
    // (each stretch split where a window is, so the stretch in front of a window can be marked see-through: you
    // still can't walk or act through it)
    // (windows at eye level only: a sill under 1.6 m; the high windows over the bar don't count)
    const windows = holes.filter((hh) => hh.y0 >= 0.3 && hh.y0 <= 1.6).sort((p, q) => p.a - q.a);
    const put = (a: number, b: number, see: boolean) => { const c = dir === 'x' ? seg(a, at, b, at, t, 'wall', true) : seg(at, a, at, b, t, 'wall', true); if (see) c.see = true; col.push(c); };
    for (const [a, b] of solid) {
      let c = a;
      for (const w of windows) { if (w.b <= c || w.a >= b) continue; const wa = Math.max(c, w.a), wb = Math.min(b, w.b); if (wa > c) put(c, wa, false); put(wa, wb, true); c = wb; }
      if (b > c) put(c, b, false);
    }
  }

  function shed() {
    const S = PLAN.shed, EAVE = S.eave, PEAK = S.peak, N = 5, L = (S.z1 - S.z0) / N, T = 0.28;
    const teeth = Array.from({ length: N - 1 }, (_, k) => S.z0 + (k + 1) * L);
    const saw = (z: number) => { const k = Math.min(N - 1, Math.floor((z - S.z0) / L)), t = (z - S.z0 - k * L) / L; return PEAK - (PEAK - EAVE) * t; };
    const flat = () => EAVE;
    const body = HEX.brick, inHex = 0x116574;
    // north: the entrance and two storefront windows onto the forecourt
    wallRun(tilt, inner, 'x', S.z0, S.x0, S.x1, T, flat, [
      { a: -46.2, b: -39.2, y0: 0.9, y1: 3.4 }, { a: -36.4, b: -33.6, y0: 0, y1: 2.8 }, { a: -30.6, b: -21.8, y0: 0.9, y1: 3.4 },
    ], -1, body, inHex);
    // East, onto the yard. Keep the same clear spans in the wall, trim and collision plan.
    const doors = [-38.2, -29.2, -20.2, -11.2];
    const back = PLAN.backDoor, half = back.width / 2;
    const east = [
      ...doors.map(z => ({ a: z - 2.1, b: z + 2.1, y0: 0, y1: 4.2 })),
      { a: back.z - half, b: back.z + half, y0: 0, y1: 2.8 },
    ];
    wallRun(tilt, inner, 'z', S.x1, S.z0, S.z1, T, saw, [
      ...east, { a: -1.4, b: 6.6, y0: 1.0, y1: 5.4 },
    ], 1, body, inHex, teeth);
    // Facing the taps, the pair of sectional glass doors are on your left.
    const patioDoors = [-44, -37.5].map(x => ({ a: x - 2.3, b: x + 2.3, y0: 0, y1: 4.8 }));
    const south = [...patioDoors, { a: -24.6, b: -23.2, y0: 0, y1: 2.3 }];
    wallRun(tilt, inner, 'x', S.z1, S.x0, S.x1, T, flat, south, 1, body, inHex);
    // The west wall gets deep-blue paint on the same block as the rest of the hall.
    wallRun(tilt, inner, 'z', S.x0, S.z0, S.z1, T, saw, [
      { a: -41.5, b: -36.5, y0: 4.9, y1: 6.3 }, { a: -15.5, b: -10.5, y0: 4.9, y1: 6.3 }, { a: -7.5, b: -2.5, y0: 4.9, y1: 6.3 },
    ], -1, body, 0x104665, teeth);
    // a patina-green enamel wainscot round the painted block (north, east and south walls), with a cap rail
    const wain = (dir: 'x' | 'z', at: number, inward: number, u0: number, u1: number, gaps: [number, number][]) => {
      const spans: [number, number][] = []; let s0 = u0;
      for (const [ga, gb] of [...gaps].sort((p, q) => p[0] - q[0])) { if (ga > s0) spans.push([s0, ga]); s0 = Math.max(s0, gb); }
      if (u1 > s0) spans.push([s0, u1]);
      const f = at + inward * (T / 2);
      for (const [a, b] of spans) {
        if (b - a < 0.05) continue;
        if (dir === 'x') { enamel.boxMM(a, 0, Math.min(f, f + inward * 0.02), b, 0.86, Math.max(f, f + inward * 0.02), HEX.patina); enamel.boxMM(a, 0.86, Math.min(f, f + inward * 0.045), b, 0.9, Math.max(f, f + inward * 0.045), 0x2f4f45); }
        else { enamel.boxMM(Math.min(f, f + inward * 0.02), 0, a, Math.max(f, f + inward * 0.02), 0.86, b, HEX.patina); enamel.boxMM(Math.min(f, f + inward * 0.045), 0.86, a, Math.max(f, f + inward * 0.045), 0.9, b, 0x2f4f45); }
      }
    };
    wain('x', S.z0, 1, S.x0 + T / 2, S.x1 - T / 2, [[-36.4, -33.6]]);
    wain('x', S.z1, -1, S.x0 + T / 2, S.x1 - T / 2, south.map(d => [d.a, d.b]));
    wain('z', S.x1, -1, S.z0 + T / 2, S.z1 - T / 2, east.map(d => [d.a, d.b]));
    // a darker painted base and a cream band under the eave on every face (thin skins just proud of the wall)
    const skin = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, hex: number) => paint.boxMM(x0, y0, z0, x1, y1, z1, hex);
    const o = T / 2 + 0.02;
    skin(S.x0 - o, S.z0 - o, S.x1 + o, S.z0 - o + 0.04, 6.55, 6.95, HEX.cream);
    skin(S.x0 - o, S.z1 + o - 0.04, S.x1 + o, S.z1 + o, 6.55, 6.95, HEX.cream);
    skin(S.x0 - o, S.z0 - o, S.x0 - o + 0.04, S.z1 + o, 6.55, 6.95, HEX.cream);
    skin(S.x1 + o - 0.04, S.z0 - o, S.x1 + o, S.z1 + o, 6.55, 6.95, HEX.cream);
    // downspouts
    for (const z of [S.z0 + 0.6, -18, S.z1 - 0.6]) steel.box(S.x0 - o - 0.08, 3.5, z, 0.12, 7, 0.12, HEX.steel);
    for (const x of [S.x0 + 0.8, S.x1 - 0.8]) steel.box(x, 3.5, S.z1 + o + 0.08, 0.12, 7, 0.12, HEX.steel);
    // The painted wall sign on the north face, over the entrance.
    paintLabels.panel(-31.5, 5.1, S.z0 - T / 2 - 0.03, 10.5, 3.28, 0, -1, ATLAS.wall);

    // roof: five north-light teeth; the slopes fall to the south, the glazing faces north
    const X0 = S.x0 - 0.2, X1 = S.x1 + 0.2, RT = 0.22;
    for (let k = 0; k < N; k++) {
      const za = S.z0 + k * L, zb = za + L;
      // top surface (normal up and to the south)
      roof.quad([X0, PEAK + RT, za], [X0, EAVE + RT, zb], [X1, EAVE + RT, zb], [X1, PEAK + RT, za], 0xc9c6be);
      // Timber roof decking, with a little of the copper pendants' reflected light.
      wood.emit = [0, 0, 0.84];
      wood.quad([X1, PEAK - 0.02, za], [X1, EAVE - 0.02, zb], [X0, EAVE - 0.02, zb], [X0, PEAK - 0.02, za], 0xf5b37a);
      // the fascia at each end of the slope
      roof.quad([X0, EAVE, zb], [X0, EAVE + RT, zb], [X0, PEAK + RT, za], [X0, PEAK, za], 0x8f8a82);
      roof.quad([X1, PEAK, za], [X1, PEAK + RT, za], [X1, EAVE + RT, zb], [X1, EAVE, zb], 0x8f8a82);
      // north glazing: from the slope below (or the north wall) up to the peak
      // outside: dark glass (warm at night, lit from within); inside: the north sky through it
      glazing.quad([X1, EAVE + (k ? RT : 0), za], [X0, EAVE + (k ? RT : 0), za], [X0, PEAK, za], [X1, PEAK, za], 0xffffff);
      skylight.quad([X0, EAVE + (k ? RT : 0), za + 0.02], [X1, EAVE + (k ? RT : 0), za + 0.02], [X1, PEAK, za + 0.02], [X0, PEAK, za + 0.02], 0xffffff);
      for (let x = X0 + 0.1; x <= X1; x += 1.8) steel.box(x, (EAVE + PEAK) / 2 + 0.05, za - 0.03, 0.08, PEAK - EAVE, 0.08, HEX.steel);
      steel.box((X0 + X1) / 2, PEAK + RT / 2, za, X1 - X0, RT, 0.12, HEX.steel);
      // open-web joists under each slope
      for (let j = 1; j < 4; j++) {
        const z = za + (L * j) / 4, y = PEAK - ((PEAK - EAVE) * j) / 4 - 0.25;
        wood.box((S.x0 + S.x1) / 2, y, z, S.x1 - S.x0 - 0.4, 0.39, 0.17, 0xb76d3a);
      }
      wood.box(-34, 6.85, za + 0.1, 27.6, 0.18, 0.18, 0x9c522e);
      for (let i = 0; i < 12; i++) {
        const x = S.x0 + 0.2 + 2.3 * i;
        wood.tube([x, i % 2 ? 7.9 : 6.87, za + 0.1], [x + 2.3, i % 2 ? 6.87 : 7.9, za + 0.1], 0.107, 4, 0xb97244);
      }
      wood.emit = null;
    }
    // two rooftop units
    for (const [x, z] of [[-41, -28], [-27, -7]]) { paint.box(x, saw(z + 2) + RT + 0.7, z, 2.2, 1.4, 1.6, 0xa9a9a4); paint.box(x, saw(z + 2) + RT + 1.42, z, 1.0, 0.05, 1.0, 0x6d6e6c); }

    // floor: polished concrete (a grid, so the pendants' light pools read)
    floor.grid(S.x0 + T / 2, S.z0 + T / 2, S.x1 - T / 2, S.z1 - T / 2, 0.02, 0xa49d94, 1.3);

    // storefront glass and the doors
    for (const [a, b] of [[-46.2, -39.2], [-30.6, -21.8]]) {
      glass.quad([b, 0.9, S.z0], [a, 0.9, S.z0], [a, 3.4, S.z0], [b, 3.4, S.z0], 0xffffff);
      for (let x = a; x <= b + 0.01; x += (b - a) / 3) steel.box(x, 2.15, S.z0, 0.07, 2.5, T + 0.02, HEX.black);
    }
    // the entrance: two glass doors in black frames (open, or shut after hours)
    steel.box(-35, 0.018, S.z0, 2.8, 0.03, T + 0.12, 0x8d9798);
    steel.box(-35, 2.85, S.z0, 3.0, 0.1, T + 0.1, HEX.black);
    for (const side of [-1, 1]) {
      const hinge = -35 + side * 1.4;
      steel.box(hinge + side * 0.045, 1.4, S.z0, 0.09, 2.8, T + 0.1, HEX.black);
      // shut: in the opening
      shutSteel.box(-35 + side * 0.7, 1.4, S.z0, 1.4, 2.8, 0.06, HEX.black, 0, (_nx, nz, ny) => (Math.abs(nz) > 0.5 && ny === 0 ? null : HEX.black));
      shutDoors.panel(-35 + side * 0.7, 1.4, S.z0 - 0.04, 1.3, 2.7, 0, -1, { u0: 0, v0: 0, u1: 0.5, v1: 1 });
      shutDoors.panel(-35 + side * 0.7, 1.4, S.z0 + 0.04, 1.3, 2.7, 0, 1, { u0: 0, v0: 0, u1: 0.5, v1: 1 });
      // open: swung out flat against the forecourt side of the wall
      const x = hinge + side * 0.7, z = S.z0 - T / 2 - 0.1;
      openDoors.panel(x, 1.4, z, 1.4, 2.8, 0, -1, { u0: 0, v0: 0, u1: 0.5, v1: 1 });
      openSteel.box(x, 1.02, z - 0.05, 1.4, 0.08, 0.08, HEX.black);
    }
    closedOnly.push(seg(-36.4, S.z0, -33.6, S.z0, 0.2, 'door', true, true));
    // the roll-up doors: up in their hoods when open, down (glass) when shut
    for (const z of doors) {
      steel.box(S.x1 + T / 2 + 0.25, 4.55, z, 0.5, 0.6, 4.6, 0x3b3f42);         // the hood the door rolls into
      steel.box(S.x1 + T / 2 + 0.05, 2.1, z - 2.15, 0.1, 4.2, 0.1, 0x6c7074); steel.box(S.x1 + T / 2 + 0.05, 2.1, z + 2.15, 0.1, 4.2, 0.1, 0x6c7074);
      shutDoors.panel(S.x1 + 0.02, 2.1, z, 4.2, 4.2, 1, 0, { u0: 0, v0: 0, u1: 1, v1: 1 });
      shutDoors.panel(S.x1 - 0.02, 2.1, z, 4.2, 4.2, -1, 0, { u0: 0, v0: 0, u1: 1, v1: 1 });
      openDoors.panel(S.x1 + T / 2 + 0.52, 4.55, z, 4.2, 0.55, 1, 0, { u0: 0, v0: 0.85, u1: 1, v1: 1 });
      closedOnly.push(seg(S.x1, z - 2.1, S.x1, z + 2.1, 0.2, 'door', true, true));
    }
    // Yard doors fold flush against the jambs, leaving the pavers clear right through the exit.
    const pane = { u0: 0, v0: 0, u1: 1, v1: 1 };
    steel.box(S.x1, 0.018, back.z, T + 0.12, 0.03, back.width, 0x8d9798);
    steel.box(S.x1, 2.88, back.z, T + 0.12, 0.16, back.width + 0.22, HEX.black);
    windowGlow.box(S.x1 - 0.18, 2.88, back.z, 0.07, 0.075, 1.75, 0xffffff);
    for (const side of [-1, 1]) {
      const hinge = back.z + side * half, z = hinge + side * half * 0.5;
      steel.box(S.x1, 1.4, hinge + side * 0.05, T + 0.12, 2.8, 0.1, HEX.black);
      openDoors.panel(S.x1 + 0.24, 1.4, z, half, 2.8, 1, 0, { ...pane, u1: 0.5 });
      openSteel.box(S.x1 + 0.28, 1.02, z, 0.08, 0.08, half, HEX.black);
    }
    shutDoors.panel(S.x1, 1.4, back.z, back.width, 2.8, 1, 0, pane);
    closedOnly.push(seg(S.x1, back.z - half, S.x1, back.z + half, T, 'door', true, true));
    kit.light({ x: S.x1, y: 2.62, z: back.z, i: 12, ch: 2, reach: 8 });

    // Four columns of glass lites, two rows above the opening and three on the overhead track.
    // The material is two-sided. Each raised leaf uses the same painted panes as the closed one.
    for (const { a, b, y1: h } of patioDoors) {
      const x = (a + b) / 2, w = b - a, z = S.z1, raised = 0.6 * h, aluminium = 0xb6bebe;
      steel.box(x, 0.018, z, w, 0.03, T + 0.12, aluminium);
      steel.box(x, h + 0.08, z, w + 0.3, 0.16, T + 0.16, HEX.black);
      for (const jamb of [a - 0.07, b + 0.07]) {
        steel.box(jamb, h / 2, z, 0.14, h, T + 0.16, aluminium);
        steel.box(jamb, h, z - raised / 2, 0.1, 0.1, raised, HEX.steel);
        const ceiling = saw(z - raised);
        hqSteel.box(jamb, (h + ceiling) / 2, z - raised, 0.05, ceiling - h, 0.05, HEX.steel);
      }
      openDoors.panel(x, (h + raised) / 2, z, w, h - raised, 0, 1, { ...pane, v1: 0.4 });
      openDoors.uvQuad([a, h, z], [b, h, z], [b, h, z - raised], [a, h, z - raised], { ...pane, v0: 0.4 });
      openSteel.box(x, raised, z, w, 0.095, 0.12, aluminium);
      shutDoors.panel(x, h / 2, z, w, h, 0, 1, pane);
      closedOnly.push(seg(a, z, b, z, T, 'door', true, true));
      kit.light({ x, y: h - 0.3, z, i: 18, ch: 2, reach: 11, down: 0.55 });
    }
    // the tank-room window onto the yard
    glass.quad([S.x1, 1.0, 6.6], [S.x1, 1.0, -1.4], [S.x1, 5.4, -1.4], [S.x1, 5.4, 6.6], 0xffffff);
    for (let z = -1.4; z <= 6.61; z += 2) steel.box(S.x1, 3.2, z, T + 0.03, 4.4, 0.08, HEX.black);
    steel.box(S.x1, 3.2, 2.6, T + 0.03, 0.08, 8, HEX.black);
    // our mural on the yard wall between the last roll-up door and the tank-room window, with three barn lights over it
    mural.panel(S.x1 + T / 2 + 0.012, 3.4, -5.25, 7.2, 6.0, 1, 0, MURAL.yard);
    for (const z of [-7.6, -5.25, -2.9]) {
      steel.tube([S.x1 + T / 2, 6.75, z], [S.x1 + T / 2 + 0.55, 6.85, z], 0.02, 5, HEX.black);
      steel.tube([S.x1 + T / 2 + 0.55, 6.85, z], [S.x1 + T / 2 + 0.62, 6.62, z], 0.02, 5, HEX.black);
      paint.cyl(S.x1 + T / 2 + 0.62, 6.42, z, 0.24, 0.05, 0.22, 12, HEX.patina, false);
      windowGlow.cyl(S.x1 + T / 2 + 0.62, 6.41, z, 0.12, 0.12, 0.02, 8, 0xffffff);
      kit.light({ x: S.x1 + T / 2 + 0.9, y: 6.2, z, i: 7, ch: 0, reach: 9, down: 0.6 });
    }
    // the service door (staff only: always shut)
    paint.box(-23.9, 1.15, S.z1 + T / 2 + 0.02, 1.4, 2.3, 0.05, 0x5b5f5c);
    col.push(seg(-24.6, S.z1, -23.2, S.z1, T, 'door', true));

    // ------------------------------------------------ inside: the bar along the west wall
    const BZ0 = -33, BZ1 = -17;                          // 16 m
    const backX = S.x0 + T / 2;
    const hall = { wood, steel, stainless, paint, enamel, screen, mural, loPaint, hqSteel, hqPaint, uSteel, uPaint, windowGlow };
    tapWall(hall, kit, backX);
    ventilation(hall);
    // Polished tumblers by the rinser.
    for (const z of [-32.4, -18.2]) for (let k = 0; k < 6; k++) for (let j = 0; j < 2; j++)
      uGlass.cyl(backX + 0.31 + j * 0.11, 0.96 + (k % 2) * 0.16, z + Math.floor(k / 2) * 0.11, 0.04, 0.032, 0.15, 10, 0xffffff, true);
    uSteel.boxMM(backX + 0.45, 0.96, -31.2, backX + 0.6, 0.99, -31, 0xc9ccd0);
    // The wood top and its herringbone face.
    const cx0 = backX + 1.75, cx1 = cx0 + 0.72;
    wood.boxMM(cx0 - 0.05, 0.99, BZ0 - 0.05, cx1 + 0.08, 1.08, BZ1 + 0.05, 0xea9d5a);
    paint.boxMM(cx0, 0, BZ0, cx1, 0.99, BZ1, 0x332724);
    herringbone(wood, cx1 + 0.006, BZ0, BZ1);
    steel.boxMM(cx1 + 0.08, 0.22, BZ0, cx1 + 0.12, 0.26, BZ1, 0xb9bcc0);                 // foot rail
    rubber.boxMM(cx0, 0.95, BZ0 + 0.3, cx0 + 0.3, 1.02, BZ1 - 0.3, 0x1a1a1a);            // the bartender's mats
    col.push(boxMM(S.x0, BZ0 - 0.1, cx1 + 0.14, BZ1 + 0.1, 'bar', false));
    col.push(boxMM(cx0 - 0.2, BZ1, cx1 + 0.14, -14.5, 'bar', false));                    // the bar's hinged flap end (staff only)
    paint.boxMM(cx0, 0, BZ1, cx1, 1.02, -14.5, 0x4a5a56); wood.boxMM(cx0 - 0.05, 1.02, BZ1, cx1 + 0.08, 1.08, -14.5, 0x8a5c38);
    spots.push({ kind: 'bar', x: cx1 + 0.75, z: -25, face: faceTo(-1, 0), label: 'the bar' });
    // the bartender serves from the aisle behind the counter (backX + 0.62 to cx0) and turns to the taps to pour
    counters.push({ id: 'bar', label: 'the bar', x: cx1 + 0.08, z0: BZ0, z1: BZ1, side: 1, setX: cx1 - 0.16, setY: 1.08,
      staff: { x: cx0 - 0.42, workX: backX + 0.95, y: 0, z: -25, z0: BZ0 + 0.6, z1: BZ1 - 0.6, face: faceTo(1, 0), workFace: faceTo(-1, 0) } });
    // 20 stools along the counter
    for (let i = 0; i < 20; i++) {
      const z = BZ0 + 0.4 + i * (BZ1 - BZ0 - 0.8) / 19, x = cx1 + 0.55;
      stool(x, z, faceTo(-1, 0), 0x9ae0c9);
      seats.push({ id: seats.length, x, z, y: 0.78, face: faceTo(-1, 0), kind: 'stool', at: 'bar', ax: x + 0.55, az: z });
    }
    // Copper warehouse pendants. One baked emitter per fitting and the existing nearest-light slots.
    const pendant = (x: number, z: number, y: number, wide = false) => {
      const radius = wide ? 0.44 : 0.29;
      fine.tube([x, saw(z), z], [x, y + 0.25, z], 0.012, 4, HEX.steel);
      paint.cyl(x, y, z, radius, 0.092, 0.22, 10, 0xc8763f, false);
      hqPaint.cyl(x, y + 0.22, z, 0.093, 0.087, 0.115, 8, 0x9e552e);
      hqSteel.cyl(x, y - 0.023, z, radius + 0.01, radius, 0.032, 10, 0xf8c578, false);
      windowGlow.cyl(x, y - 0.065, z, radius * 0.6, radius * 0.9, 0.065, 10, 0xffffff);
      for (let k = 0; k < 6; k++) {
        const a = Math.PI * k / 3;
        uSteel.tube([x, y - 0.11, z], [x + Math.sin(a) * radius, y, z + Math.cos(a) * radius], 0.009, 4, 0xc38d4b);
      }
      kit.light({ x, y: y - 0.1, z, i: wide ? 26 : 12, ch: 2, reach: wide ? 16 : 12, down: wide ? 0.9 : 1.2 });
      insideLights.push({ x, y: y - 0.15, z, i: wide ? 9 : 5 });
    };
    for (let z = BZ0 + 1.5; z < BZ1; z += 2.6) pendant(cx1 - 0.2, z, 4.65);
    // high-tops: six round tables with four stools
    for (const [x, z] of [[-39.5, -39], [-32, -39], [-39.5, -10.5], [-32, -10.5], [-27, -30], [-27, -20]]) {
      fine.cyl(x, 0, z, 0.26, 0.26, 0.03, 12, 0x222222); fine.cyl(x, 0, z, 0.04, 0.04, 1.04, 6, 0x222222);
      wood.cyl(x, 1.04, z, 0.42, 0.42, 0.05, 16, 0x8a5c38);
      col.push(circ(x, z, 0.45, 'table'));
      blob(x, z, 1.4, 1.4);
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2 + 0.4, sx = x + Math.sin(a) * 0.68, sz = z + Math.cos(a) * 0.68;
        stool(sx, sz, faceTo(x - sx, z - sz), [0x99deca, 0x2674a2, 0xf4a421, 0x51856b][k]);
        seats.push({ id: seats.length, x: sx, z: sz, y: 0.78, face: faceTo(x - sx, z - sz), kind: 'hightop', at: 'hightop', ax: x + Math.sin(a) * 1.2, az: z + Math.cos(a) * 1.2 });
      }
      pendant(x, z, 3.6);
    }
    for (const z of [-36, -27, -18, -9, 1.5]) for (const x of [-37.5, -29]) pendant(x, z, 4.35, true);
    for (const z of [-38, -27, -16, -6]) for (const x of [-42, -30]) kit.light({ x, y: 6.4, z, i: 10, ch: 2, reach: 16, down: 0.8 });

    // Keep the group's standing table and leave an aisle from the front to the new side doors.
    barrelTable(-33.2, -24.5);
    for (const [index, z] of [-31.5, -17.5].entries()) {
      const x = -37.5;
      for (let plank = -2; plank <= 2; plank++)
        wood.box(x + plank * 0.151, 0.75, z, 0.148, 0.065, 3.67, plank % 2 ? 0xd89252 : 0xad633e);
      for (const dz of [-1.48, 1.48]) {
        fine.box(x, 0.045, z + dz, 0.72, 0.055, 0.08, HEX.steel);
        fine.box(x, 0.383, z + dz, 0.095, 0.685, 0.075, HEX.steel);
      }
      col.push(box(x, z, 0.79, 3.67, 0, 'table'));
      blob(x, z, 2.43, 4.6);
      for (const side of [-1, 1]) for (let k = 0; k < 4; k++) {
        const sx = x + side * 0.76, sz = z + (k - 1.5) * 0.9, face = faceTo(-side, 0);
        const colour = [0xd74136, 0xeeb128, 0x144f74, 0x3a715c, 0xe67439][(k + 2 + side + index) % 5];
        cafeChair(paint, fine, sx, sz, face, colour, false);
        col.push(circ(sx, sz, 0.22, 'bench'));
        seats.push({ id: seats.length, x: sx, z: sz, y: 0.47, face, kind: 'picnic',
          at: `hall table ${index + 1}`, ax: sx + side * 0.79, az: sz });
      }
    }
    // Painted lower section, bright steel above. Tie this column to the centre truss.
    paint.box(-41, 1.06, -23.2, 0.23, 2.1, 0.23, 0xffbd28);
    stainless.box(-41, 4.5, -23.2, 0.21, 4.8, 0.21, 0xc3c7c7);
    col.push(box(-41, -23.2, 0.23, 0.23, 0, 'post', true));
    blob(-41, -23.2, 0.86, 0.86);
    // Drink rail by the tanks.
    const tankWall = -33;
    wood.boxMM(tankWall, 1.04, -3.05, S.x1 - 0.8, 1.09, -2.7, 0x8a5c38);
    for (let x = tankWall + 0.4; x < S.x1 - 0.8; x += 2.8) steel.box(x, 0.52, -2.75, 0.05, 1.04, 0.05, HEX.black);
    col.push(boxMM(tankWall, -3.1, S.x1 - 0.8, -2.6, 'rail', false));
    // a merch shelf by the entrance (plain goods, our name only)
    wood.boxMM(-38.9, 0, S.z0 + 0.3, -36.9, 1.8, S.z0 + 0.75, 0x5a3b26);
    for (const y of [0.6, 1.2]) for (let x = -38.7; x < -37.1; x += 0.28) paint.box(x + 0.1, y + 0.13, S.z0 + 0.52, 0.22, 0.24, 0.3, [HEX.teal, HEX.cream, HEX.red, HEX.patina][Math.floor(r() * 4)]);
    col.push(boxMM(-39.0, S.z0, -36.8, S.z0 + 0.8, 'shelf', false));
    // The six fermenters fit behind the east window. Return the glass around the corner so the
    // passage by the taps stays continuous all the way to the side patio.
    const eastGlass = S.x1 - T / 2, southGlass = S.z1 - T / 2;
    glass.quad([tankWall, 0, -2.6], [eastGlass, 0, -2.6], [eastGlass, 3.9, -2.6], [tankWall, 3.9, -2.6], 0xffffff);
    glass.quad([tankWall, 0, -2.6], [tankWall, 0, southGlass], [tankWall, 3.9, southGlass], [tankWall, 3.9, -2.6], 0xffffff);
    for (let i = 0; i <= 5; i++) steel.box(tankWall + i * (eastGlass - tankWall) / 5, 1.95, -2.6, 0.07, 3.9, 0.07, HEX.black);
    for (let i = 1; i <= 4; i++) steel.box(tankWall, 1.95, -2.6 + i * (southGlass + 2.6) / 4, 0.07, 3.9, 0.07, HEX.black);
    steel.box((tankWall + eastGlass) / 2, 3.92, -2.6, eastGlass - tankWall, 0.07, 0.07, HEX.black);
    steel.box(tankWall, 3.92, (southGlass - 2.6) / 2, 0.07, 0.07, southGlass + 2.6, HEX.black);
    col.push(seg(tankWall, -2.6, S.x1, -2.6, 0.12, 'glass', true), seg(tankWall, -2.6, tankWall, S.z1, 0.12, 'glass', true));
    for (const x of [-31, -27, -23]) for (const z of [0.6, 5]) tank(x, z);
    for (const x of [-42, -33, -27]) kit.light({ x, y: 6.0, z: 2.5, i: 14, ch: 2, reach: 14, down: 0.6 });
    // inside light through the roll-up doors onto the yard (a broad, soft spill)
    for (const z of doors) kit.light({ x: S.x1 - 1.5, y: 3.2, z, i: 26, ch: 2, reach: 18 });
  }

  /** a standing table made from an old barrel: two bellied staves, four hoops, a round top (seen up close: 24 sides) */
  function barrelTable(x: number, z: number) {
    for (const [W, S, n, nt] of [[hqWood, hqSteel, 20, 24], [phWood, phSteel, 10, 12]] as [Batch, Batch, number, number][]) {
      W.cyl(x, 0, z, 0.3, 0.33, 0.5, n, 0x7a5232, false); W.cyl(x, 0.5, z, 0.33, 0.3, 0.5, n, 0x7a5232, false);
      for (const y of [0.12, 0.42, 0.58, 0.88]) S.cyl(x, y, z, 0.335, 0.335, 0.045, n, 0x2a2b2c, false);
      W.cyl(x, 1.0, z, 0.46, 0.46, 0.05, nt, 0x8a5c38);
    }
    col.push(circ(x, z, 0.47, 'table'));
    blob(x, z, 1.2, 1.2);
  }
  function stool(x: number, z: number, face: number, colour: number) {
    cafeChair(paint, fine, x, z, face, colour, true);
    col.push(circ(x, z, 0.2, 'stool'));
    blob(x, z, 0.8, 0.8);
  }

  function tank(x: number, z: number, R = 0.9, H = 3.6) {
    const y0 = 0.9;
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; stainless.tube([x + Math.sin(a) * R * 0.8, 0, z + Math.cos(a) * R * 0.8], [x + Math.sin(a) * R * 0.85, y0 + 0.3, z + Math.cos(a) * R * 0.85], 0.05, 5, 0xc3c6ca); }
    stainless.cyl(x, y0 - 0.55, z, 0.12, R, 0.55, 18, 0xc9ccd0, false);       // the cone
    stainless.cyl(x, y0, z, R, R, H, 18, 0xd0d3d6, false);                      // the shell
    stainless.cyl(x, y0 + H, z, R, R * 0.35, 0.35, 18, 0xc9ccd0, true);        // the dome
    stainless.cyl(x, y0 + H + 0.35, z, 0.16, 0.16, 0.12, 8, 0xb6b9bd);
    paint.cyl(x, y0 + H * 0.3, z, R + 0.012, R + 0.012, 0.06, 18, 0x8a8d90, false); // jacket bands
    paint.cyl(x, y0 + H * 0.65, z, R + 0.012, R + 0.012, 0.06, 18, 0x8a8d90, false);
    stainless.box(x + R * 0.7, y0 + 0.4, z + R * 0.7, 0.3, 0.42, 0.06, 0xb0b3b7, Math.PI / 4);   // the manway
    col.push(circ(x, z, R + 0.05, 'tank', true));
  }

  // ---------------------------------------------------------------- the yard
  /** Both outdoor rooms use the same attached seats. Keep the old yard table numbers and approaches for parties. */
  function picnic(cx: number, cz: number, at: string) {
    const plank = (x: number, y: number, length: number, color: number) =>
      wood.box(x, y, cz, 0.151, 0.044, length, color, 0, (_x, _z, ny) => ny < 0 ? null : color);
    // Leave 35 cm between sitter and top for the rising knee.
    for (let i = -2; i <= 2; i++) plank(cx + i * 0.16, 0.75, 3.2, i % 2 ? 0xe5b97f : 0xf2cb95);
    for (const side of [-1, 1]) {
      const zz = cz + side * 1.25, bx = cx + side * 0.74;
      for (const s of [-1, 1]) wood.tube([cx + s * 0.77, 0, zz], [cx + s * 0.09, 0.73, zz], 0.073, 4, 0xb77d49);
      wood.box(cx, 0.38, zz, 1.76, 0.095, 0.08, 0xcf9964);
      for (const s of [-1, 1]) plank(bx + s * 0.08, 0.448, 3, 0xe6bf88);
      benchTread(wood, bx, cz, faceTo(-side, 0), 3);
      col.push(box(bx, cz, 0.36, 3, 0, 'bench'));
      for (let i = 0; i < 4; i++) {
        const z = cz - 1.125 + i * 0.75;
        // On the side patio leave the approach clear of the trestle on the half-metre walk grid.
        const reach = cz > PLAN.shed.z1 ? 0.8 : 0.6;
        seats.push({ id: seats.length, x: bx, z, y: 0.47, face: faceTo(-side, 0), kind: 'bench', stepOver: true, at, ax: bx + side * reach, az: z });
      }
    }
    col.push(box(cx, cz, 0.95, 3.2, 0, 'table'));
    blob(cx, cz, 2.6, 3.8);
    // Galvanised caddy with paper napkins and two condiment bottles.
    const z = cz + 0.94;
    hqSteel.box(cx, 0.82, z, 0.17, 0.1, 0.25, 0x364344);
    hqPaint.box(cx, 0.896, z - 0.047, 0.13, 0.052, 0.12, 0xfff4df);
    for (const s of [-1, 1]) {
      const x = cx + s * 0.037;
      hqPaint.cyl(x, 0.87, z + 0.064, 0.032, 0.026, 0.09, 6, s === 1 ? 0xe6932a : 0xbc4026, false);
      hqPaint.cyl(x, 0.96, z + 0.064, 0.026, 0.004, 0.047, 6, 0xeceae4, false);
    }
  }

  function yard() {
    const Y = PLAN.yard;
    // Wrap the turf in pavers, including the turn to the parking gate. Fit each panel to its neighbours so
    // there is only one surface at any point, even when looking all the way across the yard.
    pavers.grid(Y.x0, Y.z0, Y.x1, -40, 0.025, 0xffffff, 1.35);
    pavers.grid(Y.x0, -40, -15, 1, 0.025, 0xffffff, 1.35);
    pavers.grid(18.5, -40, Y.x1, 1, 0.025, 0xffffff, 1.35);
    pavers.grid(Y.x0, 1, Y.x1, PLAN.southFence.z, 0.025, 0xffffff, 1.35);
    turf.grid(-15, -40, 18.5, 1, 0.025, 0xf2fff1, 1.5);
    // Opposed arrows. Gold to the lot, deep teal to the hall.
    const arrows = (x: number, z: number, dx: number, dz: number) => {
      for (const d of [-1, 1]) {
        const shape: P2[] = [[0, 0.61], [-0.39, 0.08], [-0.14, 0.08], [-0.14, -0.58], [0.14, -0.58], [0.14, 0.08], [0.39, 0.08]];
        paint.cap(shape.map(([u, v]) => [x + d * (v * dx - (u + 0.52) * dz), z + d * (v * dz + (u + 0.52) * dx)]), 0.035, d > 0 ? 0xf5a11d : 0x086c6d);
      }
    };
    for (const z of [-37, -30, -22, -14.4, -6.2, 1]) arrows(-17.3, z, 0, 1);
    arrows(-12, 4, 1, 0); arrows(-5, 7.6, 0, 1);
    // Twelve tables, interspersing small market umbrellas with the shade sails.
    const cols = [-12, -3, 6, 15], rows = [-33, -19, -5];
    for (const [i, z] of rows.entries()) for (const [j, x] of cols.entries()) {
      picnic(x, z, `table ${i * 4 + j + 1}`);
      if ((i + j) % 3 === 1) umbrella(x, z, i % 2 ? 0x235869 : 0xefc88b);
    }
    sidePatio();
    // standing tables made from old barrels (no seats: a place to stand with a drink), in the gaps between the tables
    for (const [x, z] of [[1.5, -26], [1.5, -12], [19, -33], [19, -19]]) barrelTable(x, z);
    // four patio heaters (stainless mushrooms with a burner glow under the hood)
    for (const [x, z] of [[-7.5, -26], [10.5, -26], [-7.5, -12], [10.5, -12]]) {
      stainless.cyl(x, 0, z, 0.24, 0.24, 0.08, 12, 0xb9bcc0);
      stainless.cyl(x, 0.08, z, 0.2, 0.2, 0.75, 12, 0xc9ccd0);                 // the tank housing
      stainless.cyl(x, 0.83, z, 0.05, 0.05, 1.35, 6, 0xc9ccd0);
      flame.cyl(x, 2.08, z, 0.14, 0.14, 0.22, 10, 0xffffff);                    // the burner screen
      stainless.cyl(x, 2.3, z, 0.12, 0.44, 0.12, 14, 0xd2d5d8, false);          // the reflector hood
      stainless.cyl(x, 2.42, z, 0.44, 0.06, 0.06, 14, 0xd2d5d8, true);
      col.push(circ(x, z, 0.3, 'heater'));
      kit.light({ x, y: 2.0, z, i: 4, ch: 0, reach: 6 });
      blob(x, z, 0.9, 0.9);
    }
    // corten planters with olive-ish trees along the yard's north edge and by the Shed
    for (const [x, z] of [[-16.5, -42.2], [-8, -42.2], [8, -42.2], [17.5, -42.2], [-16.5, 6.3], [18, 6.3]]) planter(x, z, 1.3, 0.75, true);
    for (const [x, h] of [[-14.8, 9.4], [1.55, 8.3], [10, 10.2], [20.1, 8.8]]) fanPalm(x, 8.6, h);
    // trash and recycling by the trucks
    // (wheelie bins: a body, an overhanging lid on a hinge bar, the handle at the back, two wheels)
    for (const [x, z, c] of [[20.5, -12.5, 0x2c2e30], [20.5, -11.6, 0x2a4a6a]] as [number, number, number][]) {
      paint.box(x, 0.47, z, 0.56, 0.86, 0.56, c);
      paint.box(x - 0.01, 0.93, z, 0.64, 0.06, 0.62, c);
      paint.box(x + 0.31, 0.96, z, 0.05, 0.05, 0.5, 0x1a1a1a);
      steel.tube([x + 0.33, 0.86, z - 0.22], [x + 0.33, 0.86, z + 0.22], 0.018, 5, 0x1a1a1a);
      for (const dz of [-0.22, 0.22]) rubber.tube([x + 0.28, 0.08, z + dz - 0.04], [x + 0.28, 0.08, z + dz + 0.04], 0.08, 10, 0x111111), rubber.box(x + 0.28, 0.08, z + dz, 0.11, 0.11, 0.07, 0x111111);   // (and a hub: a tube is open at its ends)
      col.push(box(x, z, 0.66, 0.62, 0, 'bin'));
    }
  }

  /** A shallow tilt on each square market canopy, hinged above head height. */
  function umbrella(x: number, z: number, color: number, tilt = 0) {
    const postY = 2.13, top = 2.98;
    const point = (dx: number, y: number, dz: number) => [x + dx, y - tilt * dz, z + dz + tilt * (y - postY)];
    wood.cyl(x, 0, z, 0.032, 0.032, postY, 6, 0xc29a6c, false);
    steel.tube([x, postY, z], point(0, top + 0.07, 0), 0.032, 6, HEX.steel);
    const rib = (i: number, r: number, y: number) => point([1, 1, 1, 0, -1, -1, -1, 0][i % 8] * r, y, [-1, 0, 1, 1, 1, 0, -1, -1][i % 8] * r);
    const rim = (j: number) => j % 2 ? 2.54 : 2.46;
    for (let i = 0; i < 8; i++) {
      const corner = (j: number) => rib(j, 1.55, rim(j));
      const a = corner(i), b = corner(i + 1);
      canvas.tri(point(0, top, 0), b, a, color, i % 2 ? 1 : 0.94);
      canvas.quad(a, b, [b[0], b[1] - 0.085, b[2]], [a[0], a[1] - 0.085, a[2]], 0xdbba83);
      hqSteel.tube(point(0, top - 0.03, 0), rib(i, 1.54, rim(i) - 0.025), 0.013, 3, 0x9f927f);
      if (i % 2) hqSteel.tube(point(0, postY + 0.12, 0), rib(i, 0.83, 2.72), 0.012, 3, 0x9f927f);
    }
  }

  function fanPalm(x: number, z: number, height: number) {
    planter(x, z, 0.96, 0.42, false);
    trees.push({ x, z, y: 0.42, s: height, kind: 'palm' });
  }

  function sidePatio() {
    const P = PLAN.patio, edge = 11.35;
    concrete.grid(P.x0, P.z0, P.x1, edge, 0.025, 0xddd7cb, 1.22);
    turf.grid(P.x0, edge, P.x1, P.z1, 0.025, 0xf2fff1, 1.4);
    for (const [i, x] of [-45.45, -41, -36.55, -32.1, -27.65, -23.2].entries()) {
      picnic(x, 14.35, `patio ${i + 1}`);
      // A little reflected string light falls under the shade canopy. Bake it
      // over the tabletops rather than adding point lights along the walk.
      kit.light({ x, y: 2.35, z: 13.7, i: 1.7, ch: 0, reach: 4.2, down: 0.6 });
      if (i < 2 || i === 5) umbrella(x, 14.35, i === 1 ? 0x193f59 : 0x16766f, i === 1 ? -0.14 : 0.14);
    }
    // Steel roof on three portals with a cedar soffit. Only the visible underside needs slats.
    const steelBlue = 0x2b4148;
    for (const x of [-38.8, -29.88, -25.43]) {
      for (const z of [11.84, 16.72]) {
        steel.box(x, 1.66, z, 0.145, 3.32, 0.145, steelBlue);
        col.push(circ(x, z, 0.105, 'pole', true));
        hqSteel.box(x, 0.11, z, 0.22, 0.18, 0.22, HEX.black);
      }
      steel.box(x, 3.26, 14.28, 0.145, 0.21, 5.32, steelBlue);
    }
    steel.box(-32.1, 3.48, 14.28, 14.3, 0.19, 5.52, 0x344249);
    steel.box(-32.1, 3.58, 14.28, 14.45, 0.052, 5.65, 0x869193);
    for (let i = 0; i < 26; i++) {
      const z = 11.58 + i * 0.208;
      wood.quad([-39.18, 3.38, z], [-25, 3.38, z], [-25, 3.38, z + 0.18], [-39.18, 3.38, z + 0.18], [0xdba368, 0xf4c184, 0xc98a59][i % 3]);
    }
    // The fascia extends past the roof on both ends to carry the string lights.
    for (const x of [-47.55, -20.53]) {
      steel.box(x, 1.74, 11.84, 0.1, 3.48, 0.1, steelBlue);
      col.push(circ(x, 11.84, 0.095, 'pole', true));
    }
    steel.box(-34.04, 3.43, 11.84, 27.1, 0.115, 0.1, steelBlue);
    for (const x of [-43.24, -39.77, -21.11]) fanPalm(x, 16.8, x < -40 ? 8.6 : 7);
    fanPalm(-47.22, 10.6, 6.65);
    // Two faces, readable from either end of the walk. The board is out of both open doorways.
    const x = -40.3, z = 10.96;
    for (const s of [-1, 1]) {
      const frame = (y: number, w: number) => [x + s * (0.31 - 0.225 * y), y, z - s * w];
      labels.uvQuad(frame(0.21, -0.39), frame(0.21, 0.39), frame(1.23, 0.39), frame(1.23, -0.39), ATLAS.welcome);
      for (const d of [-1, 1]) wood.tube(frame(0, d * 0.4), frame(1.36, d * 0.4), 0.041, 4, 0xd69f63);
      for (const y of [0.2, 1.24]) wood.tube(frame(y, -0.41), frame(y, 0.41), 0.041, 4, 0xd69f63);
    }
    steel.box(x, 1.36, z, 0.062, 0.062, 0.89, HEX.black);
    col.push(box(x, z, 0.65, 0.9, 0, 'board'));
    blob(x, z, 1.1, 1.32);
  }

  /** a corten-steel planter with soil, a small tree (or grasses) */
  function planter(x: number, z: number, s: number, h: number, tree: boolean) {
    paint.box(x, h / 2, z, s, h, s, 0x7a4426);
    rubber.box(x, h - 0.04, z, s - 0.1, 0.04, s - 0.1, HEX.soil);
    if (tree) {
      trees.push({ x, z, y: h, s: 0.42 + r() * 0.08, kind: 'olive' });
      grasses(x, z, s * 0.35, h, 4);
    } else grasses(x, z, s * 0.4, h, 9);
    col.push(box(x, z, s, s, 0, 'planter'));
    blob(x, z, s + 0.5, s + 0.5);
  }
  /** clumps of ornamental grass and agave rosettes (thin crossed blades) */
  function grasses(x: number, z: number, rad: number, y: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * rad, px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d;
      const agave = r() < 0.35, hgt = agave ? 0.45 : 0.55 + r() * 0.35;
      const tint = agave ? [0x7f9a8a, 0x6f8c7c][i % 2] : [0x9a9a5a, 0x8a8f52, 0xa9a066][i % 3];
      for (let k = 0; k < (agave ? 7 : 5); k++) {
        const b = k * (Math.PI * 2 / (agave ? 7 : 5)) + r(), lean = agave ? 0.35 : 0.15, w = agave ? 0.07 : 0.05;
        const tx = px + Math.sin(b) * hgt * lean, tz = pz + Math.cos(b) * hgt * lean;
        plants.tri([px - Math.cos(b) * w, y, pz + Math.sin(b) * w], [px + Math.cos(b) * w, y, pz - Math.sin(b) * w], [tx, y + hgt, tz], tint);
      }
    }
  }

  // ---------------------------------------------------------------- the lawn
  function lawn() {
    const L = PLAN.lawn;
    turf.grid(L.x0, L.z0, L.x1, L.z1, 0.03, 0xffffff, 1.25);
    // steel edging
    for (const [ax, az, bx, bz] of [[L.x0, L.z0, L.x1, L.z0], [L.x0, L.z1, L.x1, L.z1], [L.x0, L.z0, L.x0, L.z1]]) steel.boxMM(Math.min(ax, bx) - 0.02, 0, Math.min(az, bz) - 0.02, Math.max(ax, bx) + 0.02, 0.06, Math.max(az, bz) + 0.02, 0x3a2a20);
    // three bag-toss lanes: boards 8.2 m apart, ours in teal and red (no marks)
    for (const [i, x] of [27.5, 34, 40.5].entries()) {
      for (const [z, f] of [[-40.6, 1], [-32.4, -1]] as [number, number][]) {
        const c = i % 2 ? HEX.red : HEX.teal;
        // a slanted board: front lip 0.1 m, back 0.3 m
        const z0 = z - f * 0.61, z1 = z + f * 0.61;
        paint.quad([x - 0.305, 0.1, z1], [x + 0.305, 0.1, z1], [x + 0.305, 0.3, z0], [x - 0.305, 0.3, z0], c);
        paint.quad([x + 0.305, 0.1, z1], [x - 0.305, 0.1, z1], [x - 0.305, 0.3, z0], [x + 0.305, 0.3, z0], c);
        paint.box(x, 0.15, z0, 0.61, 0.3, 0.04, c); paint.box(x, 0.05, z1, 0.61, 0.1, 0.04, c);
        paint.box(x - 0.3, 0.1, z, 0.03, 0.2, 1.2, c); paint.box(x + 0.3, 0.1, z, 0.03, 0.2, 1.2, c);
        // the hole and a cream stripe
        rubber.cyl(x, 0.27 - 0.05, z - f * 0.32, 0.076, 0.076, 0.035, 12, 0x101010);
        paint.quad([x - 0.305, 0.19, z + f * 0.2], [x + 0.305, 0.19, z + f * 0.2], [x + 0.305, 0.21, z + f * 0.08], [x - 0.305, 0.21, z + f * 0.08], HEX.cream);
        col.push(box(x, z, 0.65, 1.25, 0, 'game'));
        blob(x, z, 1.0, 1.6);
        // a few bags lying about
        for (let b = 0; b < 3; b++) canvas.box(x + (r() - 0.5) * 0.9, 0.04, z + f * (0.9 + r() * 0.8), 0.15, 0.06, 0.15, b % 2 ? HEX.red : HEX.cream, r() * 3);
      }
      spots.push({ kind: 'game', x, z: -36.5, face: 0, label: 'bag toss' });
    }
    // the stacking-block table
    const bx = 47.5, bz = -38.5;
    wood.box(bx, 0.35, bz, 1.0, 0.7, 1.0, 0x7a5638); col.push(box(bx, bz, 1.05, 1.05, 0, 'game'));
    for (let layer = 0; layer < 15; layer++) for (let k = 0; k < 3; k++) {
      if (layer > 9 && (layer * 3 + k) % 5 === 0) continue;                   // a few pulled out
      const o = (k - 1) * 0.105, y = 0.72 + layer * 0.064;
      if (layer % 2) wood.box(bx + o, y, bz, 0.1, 0.06, 0.31, 0xd9b98a); else wood.box(bx, y, bz + o, 0.31, 0.06, 0.1, 0xd9b98a);
    }
    spots.push({ kind: 'game', x: bx - 1.2, z: bz, face: faceTo(1, 0), label: 'stacking blocks' });
    // two clusters of lawn chairs (slatted, angled backs), facing each other round a low table
    // (P1d: round a fire table on a gravel pad, lot57/dress.ts, in place of the low wooden table)
    for (const [cx, cz] of FIRES) {
      fireTable(kit, m, cx, cz); col.push(box(cx, cz, 1.08, 1.08, 0, 'table'));
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2 + 0.3, x = cx + Math.sin(a) * 1.25, z = cz + Math.cos(a) * 1.25, f = a + Math.PI;
        lawnChair(x, z, f, k % 2 ? HEX.patina : HEX.cream);
        seats.push({ id: seats.length, x, z, y: 0.38, face: f, kind: 'lawn', at: 'lawn', ax: x + Math.sin(a) * 0.9, az: z + Math.cos(a) * 0.9 });
      }
    }
  }
  function lawnChair(x: number, z: number, f: number, c: number) {
    const s = Math.sin(f), cc = Math.cos(f);
    const P = (lx: number, y: number, lz: number) => [x + lx * cc + lz * s, y, z - lx * s + lz * cc];
    // seat slats sloping back, a reclined back, arms
    for (let k = 0; k < 5; k++) { const lz = 0.25 - k * 0.12; paint.box(...(P(0, 0.38 - k * 0.025, lz) as [number, number, number]), 0.56, 0.03, 0.09, c, f); }
    for (let k = 0; k < 5; k++) { const lx = -0.24 + k * 0.12; const a = P(lx, 0.36, -0.3), b = P(lx, 1.0, -0.62); paint.tube(a, b, 0.04, 4, c); }
    for (const lx of [-0.34, 0.34]) { paint.box(...(P(lx, 0.62, 0.0) as [number, number, number]), 0.12, 0.03, 0.75, c, f); paint.tube(P(lx, 0, 0.3), P(lx, 0.62, 0.3), 0.025, 4, c); paint.tube(P(lx, 0, -0.35), P(lx, 0.62, -0.25), 0.025, 4, c); }
    col.push(box(x, z, 0.8, 0.95, f, 'chair'));
    blob(x, z, 1.0, 1.1, f);
  }

  // ---------------------------------------------------------------- the food-truck bay
  function trucks() {
    const B = PLAN.trucks;
    concrete.grid(B.x0, B.z0 - 2, B.x1, B.z1, 0.03, 0xc2bcb0, 1.4);
    truck(46.2, -10.3, ATLAS.truck1, ATLAS.menu1, HEX.red, 'Two Lane Tacos');
    truck(46.2, -3.0, ATLAS.truck2, ATLAS.menu2, HEX.teal, 'Night Shift Noodles');
    // the third slot (busy nights): painted lines and two cones
    for (const z of [0.9, 7.7]) concrete.box(46.2, 0.04, z, 3.0, 0.01, 0.1, 0xe8d36a);
    for (const [x, z] of [[44.6, 1.6], [44.6, 7.0]]) { paint.cyl(x, 0, z, 0.17, 0.03, 0.7, 10, 0xe2622a); paint.box(x, 0.015, z, 0.36, 0.03, 0.36, 0x222222); col.push(circ(x, z, 0.2, 'cone')); }
    // picnic tables with umbrellas (24 seats)
    for (const [x, z] of [[28.5, -9], [35.5, -9], [28.5, 2.5], [35.5, 2.5]]) {
      for (let k = 0; k < 4; k++) wood.box(x, 0.75, z - 0.255 + k * 0.17, 2.0, 0.045, 0.15, 0x9a6a44);
      for (const s of [-1, 1]) {
        wood.box(x, 0.45, z + s * 0.68, 2.0, 0.04, 0.3, 0x9a6a44);
        benchTread(wood, x, z + s * 0.68, faceTo(0, -s), 2.0);
        col.push(box(x, z + s * 0.68, 2.0, 0.34, 0, 'bench'));
      }
      for (const sx of [-0.75, 0.75]) { fine.tube([x + sx, 0, z - 0.75], [x + sx, 0.73, z + 0.1], 0.025, 4, HEX.black); fine.tube([x + sx, 0, z + 0.75], [x + sx, 0.73, z - 0.1], 0.025, 4, HEX.black); }
      col.push(box(x, z, 2.0, 0.85, 0, 'table'));
      blob(x, z, 2.6, 2.4);
      // the umbrella
      steel.cyl(x, 0, z, 0.025, 0.025, 2.45, 6, 0xd8d8d0);
      const rows = 8, R = 1.35, top = 2.55, rim = 2.2, uc = [HEX.cream, HEX.teal];
      for (let k = 0; k < rows; k++) {
        const a0 = (k / rows) * Math.PI * 2, a1 = ((k + 1) / rows) * Math.PI * 2;
        const p0 = [x + Math.sin(a0) * R, rim, z + Math.cos(a0) * R], p1 = [x + Math.sin(a1) * R, rim, z + Math.cos(a1) * R];
        canvas.tri([x, top, z], p1, p0, uc[k % 2]);
      }
      for (let i = 0; i < 3; i++) {
        const sx = x - 0.66 + i * 0.66;
        for (const s of [-1, 1]) seats.push({ id: seats.length, x: sx, z: z + s * 0.68, y: 0.47, face: faceTo(0, -s), kind: 'picnic', stepOver: true, at: 'truck tables', ax: sx, az: z + s * 1.3 });
      }
    }
  }
  function truck(x: number, z: number, livery: { u0: number; v0: number; u1: number; v1: number }, menu: { u0: number; v0: number; u1: number; v1: number }, body: number, label: string) {
    // a step van, ours: a cutaway cab at the north end, the kitchen box behind it with an attic over the cab, the
    // serving window on the west side (toward the yard). Local: w along the truck (world z), v up, u across (world x).
    const W = 2.4, L = 6.5, hx = W / 2, hz = L / 2, wf = z - hz, wb = z + hz;
    const R = 0.41, archR = 0.5, axF = wf + 0.95, axR = wb - 1.25;
    const cabEnd = wf + 1.95, yb = 0.45, y0 = 0.62, top = 3.37, cabTop = 2.36, attic = wf + 1.15;
    const cream = HEX.cream, dark = 0x161616, trim = 0xb9bcc0;
    /** the bottom edge of a side panel over a wheel arch (the circle round the axle, from where it meets the edge) */
    const arch = (wc: number, edge: number): P2[] => {
      const a = Math.asin(Math.max(-1, Math.min(1, (edge - R) / archR))), out: P2[] = [];
      for (let k = 0; k <= 14; k++) { const t = Math.PI - a + ((2 * a - Math.PI) * k) / 14; out.push([wc + archR * Math.cos(t), R + archR * Math.sin(t)]); }
      return out;
    };
    // ---- the kitchen box: sides with the rear arch (and the serving window on the west), the attic over the cab
    const wz0 = cabEnd + 0.5, wz1 = wz0 + 2.6, wy0 = 1.57, wy1 = 2.72, X = x - hx, wm = (wz0 + wz1) / 2;
    const boxSide: P2[] = [[cabEnd, yb], ...arch(axR, yb), [wb, yb], [wb, top], [attic, top], [attic, 2.42], [cabEnd, 2.42]];
    paint.plane(boxSide, [], (s, t) => [x + hx, t, s], [1, 0, 0], body, 0.55);
    paint.plane(boxSide, [[[wz0, wy0], [wz1, wy0], [wz1, wy1], [wz0, wy1]]], (s, t) => [X, t, s], [-1, 0, 0], body, 0.55);
    const Q = (u: number, v: number, w: number) => [x + u, v, w];
    paint.quadTo(Q(-hx, yb, wb), Q(hx, yb, wb), Q(hx, top, wb), Q(-hx, top, wb), [0, 0, 1], body, 0.55);              // rear
    paint.quadTo(Q(-hx, top, attic), Q(-hx, top, wb), Q(hx, top, wb), Q(hx, top, attic), [0, 1, 0], 0xe2ded6, 1.2);    // roof
    paint.quadTo(Q(hx, 2.42, attic), Q(hx, top, attic), Q(-hx, top, attic), Q(-hx, 2.42, attic), [0, 0, -1], body);    // the attic's front
    paint.quadTo(Q(-hx, 2.42, attic), Q(hx, 2.42, attic), Q(hx, 2.42, cabEnd), Q(-hx, 2.42, cabEnd), [0, -1, 0], body); // and its underside
    paint.quadTo(Q(-hx, y0, cabEnd), Q(hx, y0, cabEnd), Q(hx, y0, wb), Q(-hx, y0, wb), [0, -1, 0], dark);              // the floor's underside
    rubber.boxMM(x - hx + 0.05, cabTop, cabEnd - 0.08, x + hx - 0.05, 2.42, cabEnd, dark);                              // the seal over the cab
    // a cream accent band and a chrome rub rail along both sides of the box
    for (const s of [-1, 1]) {
      paint.boxMM(x + s * (hx + 0.004) - 0.004, 1.02, cabEnd + 0.05, x + s * (hx + 0.004) + 0.004, 1.13, wb - 0.05, cream);
      stainless.boxMM(x + s * (hx + 0.01) - 0.01, 0.62, cabEnd + 0.05, x + s * (hx + 0.01) + 0.01, 0.66, axR - archR - 0.05, trim);
      stainless.boxMM(x + s * (hx + 0.01) - 0.01, 0.62, axR + archR + 0.05, x + s * (hx + 0.01) + 0.01, 0.66, wb - 0.05, trim);
    }
    // the wheel wells: a dark half tunnel over each axle (seen through the arches), both faces
    for (const [wc, edge] of [[axR, yb], [axF, 0.42]] as [number, number][]) {
      const pts = arch(wc, edge);
      for (let k = 0; k + 1 < pts.length; k++) {
        const [w0, v0] = pts[k], [w1, v1] = pts[k + 1];
        rubber.quad(Q(-hx + 0.03, v0, w0), Q(hx - 0.03, v0, w0), Q(hx - 0.03, v1, w1), Q(-hx + 0.03, v1, w1), dark);
        rubber.quad(Q(hx - 0.03, v0, w0), Q(-hx + 0.03, v0, w0), Q(-hx + 0.03, v1, w1), Q(hx - 0.03, v1, w1), dark);
      }
      for (const s of [-1, 1]) venueWheels.push({ x: x + s * (hx - 0.15), y: R, z: wc, side: s as 1 | -1 });
    }
    // ---- the cab: one profile (side view) extruded across, with its own front arch
    const cu = hx - 0.04;
    const cabSide: P2[] = [[wf, 0.42], ...arch(axF, 0.42), [cabEnd, 0.42], [cabEnd, cabTop], [wf + 1.32, cabTop], [wf + 0.86, 1.24], [wf + 0.14, 1.14], [wf, 1.0]];
    for (const s of [-1, 1]) paint.plane(cabSide, [], (w, v) => [x + s * cu, v, w], [s, 0, 0], body, 0.5);
    // the strips across the top and front of the profile: roof, windscreen frame, hood, nose, grille panel
    const prof: P2[] = [[cabEnd, cabTop], [wf + 1.32, cabTop], [wf + 0.86, 1.24], [wf + 0.14, 1.14], [wf, 1.0], [wf, 0.42]];
    for (let k = 0; k + 1 < prof.length; k++) {
      const [wa, va] = prof[k], [wc, vc] = prof[k + 1];
      paint.quadTo(Q(-cu, va, wa), Q(cu, va, wa), Q(cu, vc, wc), Q(-cu, vc, wc), [0, -(wc - wa), vc - va], body, 0.6);
    }
    // the windscreen: tinted glass inset in its frame
    {
      const a = prof[1], b = prof[2], dw = b[0] - a[0], dv = b[1] - a[1], l = Math.hypot(dw, dv), nw = dv / l, nv = -dw / l;   // (nw, nv): out and up
      const P = (t: number, u: number) => [x + u, a[1] + dv * t + nv * 0.012, a[0] + dw * t + nw * 0.012];
      glazingTruck.quadTo(P(0.06, cu - 0.12), P(0.06, -cu + 0.12), P(0.95, -cu + 0.12), P(0.95, cu - 0.12), [0, nv, nw], 0xffffff);
    }
    // side windows, the door, its handle and a mirror on both sides
    const win: P2[] = [[wf + 0.98, 1.36], [wf + 1.82, 1.36], [wf + 1.82, 2.16], [wf + 1.27, 2.16]];
    for (const s of [-1, 1]) {
      const u = s * (cu + 0.008);
      glazingTruck.plane(win, [], (w, v) => [x + u, v, w], [s, 0, 0], 0xffffff);
      const seam = (w0: number, v0: number, w1: number, v1: number) => rubber.boxMM(x + u - 0.006, Math.min(v0, v1) - 0.008, Math.min(w0, w1) - 0.008, x + u + 0.006, Math.max(v0, v1) + 0.008, Math.max(w0, w1) + 0.008, 0x101010);
      seam(wf + 1.9, 0.5, wf + 1.9, 2.24); seam(wf + 1.0, 0.95, wf + 1.0, 1.3); seam(wf + 1.47, 0.5, wf + 1.9, 0.5);
      steel.box(x + s * (cu + 0.02), 1.26, wf + 1.74, 0.03, 0.04, 0.16, 0x2a2a2a);                                   // handle
      steel.tube([x + s * cu, 1.75, wf + 0.98], [x + s * (cu + 0.2), 1.85, wf + 0.95], 0.014, 5, dark);              // mirror arm
      paint.box(x + s * (cu + 0.24), 1.86, wf + 0.95, 0.09, 0.32, 0.2, dark);                                       // mirror head
      glazingTruck.panel(x + s * (cu + 0.24), 1.86, wf + 0.95 + 0.101, 0.07, 0.28, 0, 1, { u0: 0, v0: 0, u1: 1, v1: 1 });
      paint.box(x + s * (hx + 0.005), 3.25, wb - 0.1, 0.02, 0.06, 0.1, 0xd24a1a);                                   // marker lights
      paint.box(x + s * (hx + 0.005), 3.25, attic + 0.1, 0.02, 0.06, 0.1, 0xe89a2a);
    }
    // the front: a dark grille with a chrome surround, headlamps (off: it's parked), the bumper and a blank plate
    rubber.boxMM(x - 0.56, 0.6, wf - 0.012, x + 0.56, 0.96, wf + 0.01, 0x121212);
    for (let v = 0.65; v < 0.95; v += 0.06) stainless.boxMM(x - 0.54, v, wf - 0.02, x + 0.54, v + 0.015, wf - 0.005, trim);
    stainless.boxMM(x - 0.6, 0.57, wf - 0.025, x + 0.6, 0.6, wf, trim); stainless.boxMM(x - 0.6, 0.96, wf - 0.025, x + 0.6, 0.99, wf, trim);
    for (const s of [-1, 1]) { paint.boxMM(x + s * 0.68 - 0.17, 0.74, wf - 0.02, x + s * 0.68 + 0.17, 0.93, wf + 0.01, 0xe6eaee); stainless.boxMM(x + s * 0.68 - 0.19, 0.72, wf - 0.012, x + s * 0.68 + 0.19, 0.95, wf + 0.005, trim); }
    rubber.boxMM(x - hx + 0.02, 0.36, wf - 0.12, x + hx - 0.02, 0.56, wf + 0.05, 0x2b2b2b);
    paint.boxMM(x - 0.16, 0.4, wf - 0.13, x + 0.16, 0.52, wf - 0.12, 0xe9e7df);
    // ---- the serving window: a stainless frame, the counter shelf, the awning propped on struts, its light strip
    stainless.boxMM(X - 0.025, wy0 - 0.05, wz0 - 0.05, X + 0.01, wy0, wz1 + 0.05, trim);
    stainless.boxMM(X - 0.025, wy1, wz0 - 0.05, X + 0.01, wy1 + 0.05, wz1 + 0.05, trim);
    for (const zz of [wz0, wz1]) stainless.boxMM(X - 0.025, wy0, zz - 0.05 + (zz === wz1 ? 0.05 : 0), X + 0.01, wy1, zz + (zz === wz1 ? 0.05 : 0), trim);
    for (const zz of [wz0, wz1]) stainless.boxMM(X, wy0, zz - 0.02, X + 0.3, wy1, zz + 0.02, 0xc9ccd0);           // reveals
    stainless.boxMM(X - 0.36, wy0 - 0.04, wz0, X, wy0, wz1, 0xd0d3d6);                                             // the counter shelf
    for (const zz of [wz0 + 0.2, wz1 - 0.2]) steel.tube([X - 0.02, wy0 - 0.38, zz], [X - 0.34, wy0 - 0.04, zz], 0.012, 4, 0x888888);
    const aw = (t: number, out: number) => [X - 1.0 * t, wy1 + 0.08 + 0.37 * t + out, 0];
    {
      const A0 = aw(0, 0), A1 = aw(1, 0);
      paint.quadTo([A0[0], A0[1], wz1 + 0.1], [A0[0], A0[1], wz0 - 0.1], [A1[0], A1[1], wz0 - 0.1], [A1[0], A1[1], wz1 + 0.1], [-0.35, 1, 0], body);
      paint.quadTo([A1[0], A1[1] - 0.04, wz1 + 0.1], [A1[0], A1[1] - 0.04, wz0 - 0.1], [A0[0], A0[1] - 0.04, wz0 - 0.1], [A0[0], A0[1] - 0.04, wz1 + 0.1], [0.35, -1, 0], 0xd8d2c4);
      paint.quadTo([A1[0], A1[1] - 0.04, wz0 - 0.1], [A1[0], A1[1] - 0.04, wz1 + 0.1], [A1[0], A1[1], wz1 + 0.1], [A1[0], A1[1], wz0 - 0.1], [-1, 0, 0], body);
      // the LED strip under the awning's outer edge (lit when open, after dark), and bulbs along it
      windowGlow.quadTo([A1[0] + 0.12, A1[1] - 0.05, wz0], [A1[0] + 0.12, A1[1] - 0.05, wz1], [A1[0] + 0.2, A1[1] - 0.08, wz1], [A1[0] + 0.2, A1[1] - 0.08, wz0], [0, -1, 0], 0xffffff);
      for (let k = 0; k <= 8; k++) bulbsExtra.push(new THREE.Vector3(A1[0] - 0.02, A1[1] - 0.16 - 0.05 * Math.sin((k % 2) * Math.PI / 2), wz0 - 0.05 + ((wz1 - wz0 + 0.1) * k) / 8));
      kit.light({ x: A1[0] - 0.05, y: A1[1] - 0.2, z: wm, i: 18, ch: 0, reach: 12 });                   // the awning's bulbs on the queue
      for (const zz of [wz0 + 0.1, wz1 - 0.1]) steel.tube([X, wy0 + 0.3, zz], [A1[0] + 0.05, A1[1] - 0.03, zz], 0.015, 4, 0x888888);
    }
    // ---- inside, seen through the window: a stainless back wall, the flat-top and fryer under a hood, shelves, a
    // ticket rail, the ceiling and its light (no single glowing quad: a lit room)
    const ux = x + hx - 0.08;
    stainless.quadTo([ux, y0 + 0.3, wz0 - 0.35], [ux, y0 + 0.3, wz1 + 0.35], [ux, top - 0.08, wz1 + 0.35], [ux, top - 0.08, wz0 - 0.35], [-1, 0, 0], 0xbfc3c7, 0.35);
    paint.quadTo([X + 0.08, top - 0.08, wz0 - 0.35], [ux, top - 0.08, wz0 - 0.35], [ux, top - 0.08, wz1 + 0.35], [X + 0.08, top - 0.08, wz1 + 0.35], [0, -1, 0], 0xe8e4dc, 0.5);
    for (const zz of [wz0 - 0.35, wz1 + 0.35]) paint.quadTo([X + 0.08, y0 + 0.3, zz], [ux, y0 + 0.3, zz], [ux, top - 0.08, zz], [X + 0.08, top - 0.08, zz], [0, 0, zz < wm ? 1 : -1], 0xd9d4ca, 0.5);
    stainless.boxMM(ux - 0.72, y0, wz0 - 0.2, ux, y0 + 0.92, wz1 + 0.2, 0xb4b8bc);                                   // the line
    rubber.boxMM(ux - 0.66, y0 + 0.92, wz0 + 0.1, ux - 0.06, y0 + 0.95, wm - 0.1, 0x1c1c1c);                       // the flat-top
    stainless.boxMM(ux - 0.6, y0 + 0.92, wm + 0.15, ux - 0.1, y0 + 1.02, wz1 - 0.2, 0x9da1a5);                      // the fryer
    stainless.boxMM(ux - 0.8, 2.45, wz0 - 0.1, ux, 2.55, wz1 + 0.1, 0xc9ccd0);                                      // the hood
    stainless.quadTo([ux - 0.8, 2.45, wz0 - 0.1], [ux - 0.8, 2.45, wz1 + 0.1], [ux, 2.95, wz1 + 0.1], [ux, 2.95, wz0 - 0.1], [-1, -0.6, 0], 0xc2c6ca);
    for (const yy of [2.05, 2.3]) stainless.boxMM(ux - 0.25, yy, wz0 - 0.3, ux, yy + 0.025, wz0 + 0.5, 0xc9ccd0);
    for (let k = 0; k < 5; k++) paint.box(ux - 0.12, 2.12 + (k % 2) * 0.25, wz0 - 0.2 + (k >> 1) * 0.28, 0.16, 0.12, 0.2, [0xd9452f, 0xf0c04a, 0x5a8a3a, 0xece6da, 0x8a5a2a][k]);
    steel.boxMM(ux - 0.03, 2.62, wz0 + 0.2, ux, 2.65, wz1 - 0.2, 0x888888);                                          // the ticket rail
    for (let k = 0; k < 6; k++) paint.box(ux - 0.035, 2.56, wz0 + 0.4 + k * 0.32, 0.005, 0.12, 0.08, 0xf4f1ea);
    // the ceiling light: one tube, and a modest emitter (the kitchen used to bake bright enough to bloom to white from
    // the yard; now the line, the hood and the shelves read through the window)
    windowGlow.boxMM(x - 0.08, top - 0.11, wz0 + 0.1, x + 0.08, top - 0.08, wz1 - 0.1, 0xffffff);
    kit.light({ x: x + 0.1, y: 2.7, z: wm, i: 2.6, ch: 2, reach: 3.6 });
    kit.light({ x: X - 0.75, y: wy1 + 0.3, z: wm, i: 14, ch: 0, reach: 10, down: 1.4 });
    kit.light({ x: X - 0.7, y: wy0 + 0.6, z: wz1 + 0.75, i: 1.6, ch: 0, reach: 2.5 });              // the menu board's lamp
    // ---- our livery high on the east side and on a board over the window; the menu board beside the window
    labels.panel(x + hx + 0.012, 2.2, z + 0.95, 4.4, 2.05, 1, 0, livery);
    const tz = wm, ty = top + 0.92;
    labels.panel(X + 0.12, ty, tz, 3.2, 1.56, -1, 0, livery);
    paint.box(X + 0.17, ty, tz, 0.08, 1.62, 3.26, body);
    for (const zz of [tz - 1.2, tz + 1.2]) steel.box(X + 0.3, top + 0.1, zz, 0.06, 0.2, 0.06, HEX.black);
    // (the board sits proud of its stainless frame: it used to sit inside the frame's box, which hid it behind a
    // blank grey panel)
    labels.panel(X - 0.024, wy0 + 0.25, wz1 + 0.75, 0.95, 1.26, -1, 0, menu);
    stainless.boxMM(X - 0.016, wy0 + 0.25 - 0.68, wz1 + 0.75 - 0.52, X - 0.002, wy0 + 0.25 + 0.68, wz1 + 0.75 + 0.52, trim);
    // ---- the rear: tail lamps (off), the door's seams, a step bumper; the chassis rails and a fuel tank underneath
    for (const s of [-1, 1]) paint.boxMM(x + s * (hx - 0.18) - 0.09, 0.85, wb, x + s * (hx - 0.18) + 0.09, 1.15, wb + 0.02, 0x7a1210);
    for (const xx of [x - 0.9, x + 0.9]) rubber.boxMM(xx - 0.006, 0.7, wb, xx + 0.006, 2.6, wb + 0.01, 0x101010);
    rubber.boxMM(x - 0.9, 2.6, wb, x + 0.9, 2.612, wb + 0.01, 0x101010);
    rubber.boxMM(x - hx + 0.1, 0.38, wb - 0.05, x + hx - 0.1, 0.5, wb + 0.22, 0x2b2b2b);
    for (const s of [-1, 1]) rubber.boxMM(x + s * 0.45 - 0.07, 0.34, axF + 0.45, x + s * 0.45 + 0.07, 0.6, wb - 0.1, 0x1a1a1a);
    paint.boxMM(x - hx + 0.3, 0.32, axF + 0.6, x - hx + 0.75, 0.6, axF + 1.4, 0x3a3a3a);
    // ---- the roof: an extractor fan over the hood, an AC unit
    stainless.box(x + 0.5, top + 0.2, wm, 0.7, 0.4, 0.7, 0xc9ccd0);
    stainless.cyl(x + 0.5, top + 0.4, wm, 0.22, 0.3, 0.16, 12, 0xc0c3c7);
    paint.box(x - 0.3, top + 0.2, wb - 1.0, 0.9, 0.4, 1.0, 0xd9d9d4);
    for (let k = 0; k < 6; k++) paint.box(x - 0.3, top + 0.405, wb - 1.4 + k * 0.16, 0.8, 0.01, 0.04, 0x9a9a96);
    // ---- a generator and a propane cage behind (east)
    paint.box(x + hx + 1.5, 0.45, z + 1.6, 1.1, 0.9, 0.75, 0x3a5a3a); col.push(box(x + hx + 1.5, z + 1.6, 1.15, 0.8, 0, 'generator'));
    steel.box(x + hx + 1.5, 0.6, z - 1.4, 0.8, 1.2, 0.6, 0x9a9da0); col.push(box(x + hx + 1.5, z - 1.4, 0.85, 0.65, 0, 'cage'));
    // ---- Ultra: the small things that make it a working truck (a rear ladder, mud flaps, chrome door trim, cans and
    // squeeze bottles on the line, a fire extinguisher)
    for (let k = 0; k < 9; k++) uSteel.boxMM(x + hx - 0.42, 0.75 + k * 0.28, wb + 0.03, x + hx - 0.12, 0.77 + k * 0.28, wb + 0.07, trim);
    for (const xx of [x + hx - 0.42, x + hx - 0.12]) uSteel.boxMM(xx - 0.015, 0.7, wb + 0.03, xx + 0.015, 3.3, wb + 0.07, trim);
    for (const s of [-1, 1]) for (const wc of [axR]) uPaint.boxMM(x + s * (hx - 0.15) - 0.13, 0.12, wc + archR + 0.02, x + s * (hx - 0.15) + 0.13, 0.5, wc + archR + 0.04, 0x141414);
    for (let k = 0; k < 7; k++) {
      const zz = wz0 + 0.25 + k * 0.33;
      uPaint.cyl(ux - 0.5, y0 + 1.02, zz, 0.035, 0.03, 0.17, 8, [0xd8342a, 0xf2c335, 0x3a7a2a, 0xf4efe2][k % 4], true);
      uSteel.cyl(ux - 0.3, y0 + 1.02, zz + 0.12, 0.06, 0.06, 0.1, 10, 0xb9bcc0, true);
    }
    uPaint.cyl(X + 0.2, y0 + 0.1, wz1 + 0.15, 0.07, 0.07, 0.45, 10, 0xc81e1e, true);
    // ---- the truck as a collider, its queue counter, a contact shadow, and the spot to order from
    col.push(box(x, z, W + 0.1, L + 0.1, 0, 'truck', true));
    col.push(box(X - 0.2, wm, 0.4, wz1 - wz0, 0, 'counter'));
    blob(x, z, W + 1.4, L + 1.4);
    spots.push({ kind: 'truck', x: X - 0.85, z: wm, face: faceTo(1, 0), label });
    // the cook stands at the window on the kitchen's floor (y0) and turns to the flat-top on the line to cook
    counters.push({ id: label.startsWith('Two Lane') ? 'tacos' : 'noodles', label, x: X - 0.36, z0: wz0, z1: wz1, side: -1, setX: X - 0.17, setY: wy0,
      staff: { x: X + 0.48, workX: X + 1.12, y: y0, z: wm, z0: wz0 + 0.45, z1: wz1 - 0.45, face: faceTo(-1, 0), workFace: faceTo(1, 0) } });
  }

  // ---------------------------------------------------------------- the frontage: planter wall, gate, sign
  function frontage() {
    const F = PLAN.frontage, Z = F.z, T = 0.7, H = 0.95, [g0, g1] = F.gate;
    const left = -36.4, right = -33.6; // pedestrian gate on the centreline of the hall entrance
    // the forecourt in front of the Shed and the entry walk
    concrete.grid(F.x0, Z + T / 2, PLAN.shed.x1, PLAN.shed.z0, 0.03, 0xc8c2b6, 1.5);
    concrete.grid(PLAN.shed.x1, Z + T / 2, F.x1, PLAN.yard.z0, 0.03, 0xc8c2b6, 1.5);
    concrete.grid(g0, -53, g1, Z - T / 2, 0.04, 0xc8c2b6, 1.0);
    // The mapped sidewalk is 15 cm high at z≈−52.8. Slope the last panel up to its edge.
    concrete.grid(left, -51.5, right, Z + T / 2, 0.04, 0xc8c2b6, 1.0);
    concrete.quad([left, 0.04, -51.5], [right, 0.04, -51.5], [right, 0.15, -53], [left, 0.15, -53], 0xc8c2b6);
    for (const [a, b] of [[F.x0, left], [right, g0], [g1, F.x1]] as [number, number][]) {
      brick.boxMM(a, 0, Z - T / 2, b, H, Z + T / 2, 0xffffff);
      concrete.boxMM(a - 0.04, H, Z - T / 2 - 0.04, b + 0.04, H + 0.06, Z - T / 2 + 0.1, 0xd6d0c4);
      concrete.boxMM(a - 0.04, H, Z + T / 2 - 0.1, b + 0.04, H + 0.06, Z + T / 2 + 0.04, 0xd6d0c4);
      rubber.boxMM(a + 0.05, H - 0.05, Z - T / 2 + 0.1, b - 0.05, H + 0.02, Z + T / 2 - 0.1, HEX.soil);
      for (let x = a + 0.6; x < b - 0.4; x += 1.6) grasses(x, Z, 0.28, H, 3);
      col.push(seg(a, Z, b, Z, T, 'wall', false));
    }
    // the short wall closing the forecourt's west side
    brick.boxMM(F.x0 - T / 2, 0, Z, F.x0 + T / 2, H, PLAN.shed.z0, 0xffffff);
    col.push(seg(F.x0, Z, F.x0, PLAN.shed.z0, T, 'wall', false));
    // the gateway: two steel posts and a beam carrying our name
    for (const x of [g0 - 0.2, g1 + 0.2]) { steel.box(x, 2.3, Z, 0.3, 4.6, 0.3, HEX.black); col.push(circ(x, Z, 0.25, 'post', true)); }
    steel.box((g0 + g1) / 2, 4.45, Z, g1 - g0 + 0.7, 0.42, 0.28, HEX.black);
    signFace.panel((g0 + g1) / 2, 3.72, Z - 0.16, 4.2, 1.02, 0, -1, { u0: ATLAS.sign.u0, v0: ATLAS.sign.v0 + (ATLAS.sign.v1 - ATLAS.sign.v0) * 0.24, u1: ATLAS.sign.u1, v1: ATLAS.sign.v1 - (ATLAS.sign.v1 - ATLAS.sign.v0) * 0.03 });
    steel.box((g0 + g1) / 2, 3.72, Z, 4.3, 1.1, 0.24, HEX.teal);
    // the gate leaves: shut across the opening after hours, swung back against the wall when open
    const leaf = (B: Batch, hx: number, z: number, w: number, along: 'x' | 'z') => {
      for (const y of [0.15, 1.7]) along === 'x' ? B.box(hx + w / 2, y, z, w, 0.06, 0.06, HEX.black) : B.box(hx, y, z + w / 2, 0.06, 0.06, w, HEX.black);
      for (let k = 0; k <= Math.round(w / 0.16); k++) {
        const o = (k / Math.round(w / 0.16)) * w;
        along === 'x' ? B.box(hx + o, 0.92, z, 0.025, 1.6, 0.025, HEX.black) : B.box(hx, 0.92, z + o, 0.025, 1.6, 0.025, HEX.black);
      }
    };
    const w = (g1 - g0) / 2;
    leaf(shutSteel, g0, Z, w, 'x'); leaf(shutSteel, g0 + w, Z, w, 'x');
    leaf(openSteel, g0 + 0.05, Z + T / 2 + 0.06, w, 'z'); leaf(openSteel, g1 - 0.05, Z + T / 2 + 0.06, w, 'z');
    closedOnly.push(seg(g0, Z, g1, Z, 0.12, 'gate', true, true));
    // The smaller gate slides behind the planter while open. Both gates keep the same hours.
    const slide = Z + T / 2 + 0.1;
    leaf(shutSteel, left, slide, right - left, 'x');
    leaf(openSteel, left - (right - left), slide, right - left, 'x');
    closedOnly.push(seg(left, slide, right, slide, 0.12, 'gate', true, true));
    openOnly.push(seg(left - (right - left), slide, left, slide, 0.12, 'gate', false, true));
    for (const x of [left, right]) {
      steel.box(x, 0.92, Z, 0.16, 1.84, 0.18, HEX.teal);
      windowGlow.box(x, 1.89, Z, 0.16, 0.1, 0.18, 0xffffff);
      kit.light({ x, y: 1.85, z: Z, i: 3, ch: 0, reach: 5 });
    }
    openOnly.push(box(g0 + 0.1, Z + T / 2 + 0.06 + w / 2, 0.16, w, 0, 'gate', false, true), box(g1 - 0.1, Z + T / 2 + 0.06 + w / 2, 0.16, w, 0, 'gate', false, true));
    // a host stand inside the gate
    wood.box(g1 + 1.4, 0.55, Z + 1.6, 0.7, 1.1, 0.5, 0x5a3b26); col.push(box(g1 + 1.4, Z + 1.6, 0.75, 0.55, 0, 'stand'));
    // a chalkboard A-frame on the walk in, facing the sidewalk (our tap list, the Shed's board in small)
    {
      const ax = g0 + 1.0, az = Z - 1.9, hw = 0.42, foot = 0.3, apex = 1.02;
      for (const s of [-1, 1]) {
        // each leaf: a wooden frame round a black board, leaning in to the hinge at the top
        const zb = az + s * foot, zt = az + s * 0.03;
        wood.quad([ax - hw, 0.02, zb], [ax + hw, 0.02, zb], [ax + hw, apex, zt], [ax - hw, apex, zt], 0x6a4a30);
        wood.quad([ax + hw, 0.02, zb], [ax - hw, 0.02, zb], [ax - hw, apex, zt], [ax + hw, apex, zt], 0x6a4a30);
        const f = (y: number) => zb + (zt - zb) * (y / apex) + s * 0.012;
        rubber.quad(...(s < 0 ? [[ax + hw - 0.05, 0.12, f(0.12)], [ax - hw + 0.05, 0.12, f(0.12)], [ax - hw + 0.05, 0.95, f(0.95)], [ax + hw - 0.05, 0.95, f(0.95)]] : [[ax - hw + 0.05, 0.12, f(0.12)], [ax + hw - 0.05, 0.12, f(0.12)], [ax + hw - 0.05, 0.95, f(0.95)], [ax - hw + 0.05, 0.95, f(0.95)]]) as [number[], number[], number[], number[]], 0x1a1c1b);
        const y0 = 0.5, y1 = 0.93, ch = ATLAS.chalk;
        const P = (x: number, y: number) => [x, y, f(y) + s * 0.004];
        // seen from its own side: from the north (s -1) the board's left is east (+x)
        if (s < 0) labels.uvQuad(P(ax + hw - 0.07, y0), P(ax - hw + 0.07, y0), P(ax - hw + 0.07, y1), P(ax + hw - 0.07, y1), ch);
        else labels.uvQuad(P(ax - hw + 0.07, y0), P(ax + hw - 0.07, y0), P(ax + hw - 0.07, y1), P(ax - hw + 0.07, y1), ch);
      }
      steel.tube([ax - hw + 0.04, 0.35, az - foot * 0.66], [ax - hw + 0.04, 0.35, az + foot * 0.66], 0.006, 3, 0x2a2b2c);
      steel.tube([ax + hw - 0.04, 0.35, az - foot * 0.66], [ax + hw - 0.04, 0.35, az + foot * 0.66], 0.006, 3, 0x2a2b2c);
      col.push(box(ax, az, hw * 2 + 0.1, foot * 2 + 0.1, 0, 'board'));
      blob(ax, az, hw * 2 + 0.4, foot * 2 + 0.4);
    }
    // planters along the frontage strip (outside, toward the sidewalk)
    // (beds you walk round, not through: you, and the guests who come in off the sidewalk)
    for (const x of [-30, -18, 14, 26, 38]) { rubber.box(x, 0.06, -50.3, 2.6, 0.12, 1.4, HEX.soil); grasses(x, -50.3, 0.9, 0.12, 8); col.push(box(x, -50.3, 2.6, 1.4, 0, 'planter')); }

    // ---- our sign: a steel pylon with a lit cabinet at the Orangewood and Dupont corner. The cabinet is turned 45
    // degrees to face the corner (north-east) and Orangewood's westbound side (south-west), so it reads from the
    // sidewalk, from the crosswalk and from the cars on both streets; 4.2 m x 2.9 m and lit brighter than the gate's
    // sign. Nothing is planted in front of it.
    const sx = PLAN.sign.x, sz = PLAN.sign.z, rot = Math.PI / 4;
    const fx = Math.SQRT1_2, fz = -Math.SQRT1_2;                 // the north-east face's normal (x east, z south)
    const along = (d: number): [number, number] => [sx + d * -fz, sz + d * fx];   // along the cabinet's length
    concrete.box(sx, 0.3, sz, 1.0, 0.6, 3.6, 0xb9b3a7, rot);
    for (const d of [-1.45, 1.45]) { const [px, pz] = along(d); steel.box(px, 2.4, pz, 0.3, 3.6, 0.3, HEX.teal, rot); }
    paint.box(sx, 5.6, sz, 0.6, 3.06, 4.36, HEX.teal, rot);
    pylonFace.panel(sx + fx * 0.31, 5.6, sz + fz * 0.31, 4.2, 2.9, fx, fz, ATLAS.sign);
    pylonFace.panel(sx - fx * 0.31, 5.6, sz - fz * 0.31, 4.2, 2.9, -fx, -fz, ATLAS.sign);
    paint.box(sx, 7.18, sz, 0.66, 0.1, 4.46, HEX.cream, rot);
    paint.box(sx, 4.04, sz, 0.66, 0.08, 4.46, HEX.cream, rot);
    // the reader board between the posts: hours, or "Closed · opens 11:00"
    paint.box(sx, 3.35, sz, 0.3, 0.86, 2.6, 0x0d1a1d, rot);
    reader.panel(sx + fx * 0.16, 3.35, sz + fz * 0.16, 2.5, 0.72, fx, fz, { u0: 0, v0: 0, u1: 1, v1: 1 });
    reader.panel(sx - fx * 0.16, 3.35, sz - fz * 0.16, 2.5, 0.72, -fx, -fz, { u0: 0, v0: 0, u1: 1, v1: 1 });
    col.push(box(sx, sz, 1.0, 3.6, rot, 'sign', true));
    grasses(sx, sz, 1.6, 0.02, 12);
    kit.light({ x: sx + fx * 1.3, y: 5.2, z: sz + fz * 1.3, i: 16, ch: 1, reach: 9 });
    kit.light({ x: sx - fx * 1.3, y: 5.2, z: sz - fz * 1.3, i: 16, ch: 1, reach: 9 });
  }

  // ---------------------------------------------------------------- fences: cedar slats on black posts
  function fences() {
    const run = (ax: number, az: number, bx: number, bz: number, boards = 11) => {
      const H = 0.145 + boards * 0.155;
      const len = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / len, dz = (bz - az) / len, rot = Math.atan2(dz, dx);
      const cx = (ax + bx) / 2, cz = (az + bz) / 2;
      for (let k = 0; k < boards; k++) wood.box(cx, 0.12 + k * 0.155 + 0.065, cz, len, 0.13, 0.03, k % 3 === 1 ? 0x9e6a44 : 0xa87650, -rot);
      steel.box(cx, H + 0.03, cz, len, 0.05, 0.07, HEX.black, -rot);
      for (let t = 0; t <= len + 0.01; t += Math.max(1, len / Math.ceil(len / 2.4))) steel.box(ax + dx * t, H / 2, az + dz * t, 0.08, H + 0.06, 0.08, HEX.black, -rot);
      col.push(seg(ax, az, bx, bz, 0.12, 'fence', false));
    };
    const SF = PLAN.southFence, [l0, l1] = SF.gate;
    // The low patio fence meets the existing south fence, leaving the inside corner open to the yard.
    const P = PLAN.patio;
    run(P.x0, P.z0, P.x0, P.z1, 6);
    run(P.x0, P.z1, P.x1, P.z1, 6);
    run(P.x1, P.z1, P.x1, SF.z, 6);
    run(SF.x0, SF.z, l0, SF.z); run(l1, SF.z, SF.x1, SF.z);
    // the east fence with a vehicle gate for the trucks (shut)
    const EX = PLAN.eastFence.x;
    run(EX, PLAN.frontage.z, EX, -12.5); run(EX, -3.5, EX, SF.z);
    for (let z = -12.4; z < -3.5; z += 0.16) steel.box(EX, 0.95, z, 0.03, 1.7, 0.03, HEX.black);
    for (const y of [0.15, 1.75]) steel.box(EX, y, -8, 0.06, 0.06, 9, HEX.black);
    col.push(seg(EX, -12.5, EX, -3.5, 0.12, 'gate', false));
    // the lot gate (open by day and night while open; shut after hours)
    for (const x of [l0, l1]) steel.box(x, 1.2, SF.z, 0.12, 2.4, 0.12, HEX.black);
    const w = (l1 - l0) / 2;
    for (const [hx, s] of [[l0, 1], [l1, -1]] as [number, number][]) {
      for (const y of [0.15, 1.7]) shutSteel.box(hx + s * w / 2, y, SF.z, w, 0.05, 0.05, HEX.black);
      for (let k = 1; k < 14; k++) shutSteel.box(hx + s * (k / 14) * w, 0.92, SF.z, 0.025, 1.55, 0.025, HEX.black);
      for (const y of [0.15, 1.7]) openSteel.box(hx, y, SF.z - s * 0 - w / 2 - 0.1, 0.05, 0.05, w, HEX.black);
      for (let k = 1; k < 14; k++) openSteel.box(hx, 0.92, SF.z - 0.1 - (k / 14) * w, 0.025, 1.55, 0.025, HEX.black);
      openOnly.push(box(hx, SF.z - 0.1 - w / 2, 0.14, w, 0, 'gate', false, true));
    }
    closedOnly.push(seg(l0, SF.z, l1, SF.z, 0.12, 'gate', true, true));
    // bougainvillea trained up the cedar (the yard side of the lot fence, the truck bay, the lawn's east fence)
    for (const [x, z, nx, nz, w] of [[-12, SF.z, 0, -1, 3.5], [6, SF.z, 0, -1, 4], [13, SF.z, 0, -1, 3], [30, SF.z, 0, -1, 4], [EX, -35, -1, 0, 4], [EX, -20, -1, 0, 4]] as [number, number, number, number, number][]) bougainvillea(x, z, nx, nz, w, 2.5);
    // a lot-gate arch sign facing the lot
    steel.box((l0 + l1) / 2, 2.65, SF.z, l1 - l0 + 0.2, 0.1, 0.1, HEX.black);
    signFace.panel((l0 + l1) / 2, 2.95, SF.z + 0.06, 2.4, 0.56, 0, 1, { u0: ATLAS.sign.u0, v0: ATLAS.sign.v0 + (ATLAS.sign.v1 - ATLAS.sign.v0) * 0.24, u1: ATLAS.sign.u1, v1: ATLAS.sign.v1 - (ATLAS.sign.v1 - ATLAS.sign.v0) * 0.03 });
    steel.box((l0 + l1) / 2, 2.95, SF.z, 2.5, 0.62, 0.1, HEX.teal);
    kit.light({ x: (l0 + l1) / 2, y: 2.6, z: SF.z + 0.8, i: 5, ch: 0, reach: 7 });
  }

  /** a bougainvillea on a fence: leafy clusters, magenta bracts mostly up top and on the outside; a soft collider */
  function bougainvillea(cx: number, cz: number, nx: number, nz: number, w: number, h: number) {
    const tx = -nz, tz = nx, greens = [0x2f5a24, 0x3b6a2b, 0x467733, 0x2a4f20], pinks = [0xc0186a, 0xd62f86, 0xa3125a, 0xe0559c, 0xb81c78];
    // single small leaves and bracts (triangles, not squares, so the mass reads soft rather than blocky)
    const shade = (hex: number, k: number) => { const c = new THREE.Color(hex).multiplyScalar(k); return c.getHex(); };
    // Keep a dense silhouette for the same projected area, using fewer larger clusters inside the hedge.
    for (let i = 0; i < 170; i++) {
      const u = (r() - 0.5) * w * 0.85, hgt = h * Math.sqrt(r()) * (1 - 0.4 * Math.abs(u) / (w / 2)) * 0.92;
      const out = 0.04 + r() * 0.22 * Math.sin(Math.PI * Math.min(1, hgt / h) * 0.9 + 0.2);
      const x = cx + tx * u + nx * out, z = cz + tz * u + nz * out, y = 0.12 + hgt, sz = 0.2 + r() * 0.17, a = r() * Math.PI * 2;
      plants.tri([x - Math.cos(a) * sz, y - sz * 0.5, z - Math.sin(a) * sz], [x + Math.cos(a) * sz, y - sz * 0.4, z + Math.sin(a) * sz], [x + Math.sin(a) * sz * 0.3, y + sz * 0.9, z - Math.cos(a) * sz * 0.3], shade(0x1f3d19, 0.8 + r() * 0.35));
    }
    for (let i = 0; i < 1080; i++) {
      const u = (r() - 0.5) * w * (0.75 + 0.25 * r()), hgt = h * Math.sqrt(r()) * (1 - 0.35 * Math.abs(u) / (w / 2));
      const out = 0.06 + r() * 0.5 * Math.sin(Math.PI * Math.min(1, hgt / h) * 0.9 + 0.2);
      const x = cx + tx * u + nx * out, z = cz + tz * u + nz * out, y = 0.15 + hgt;
      const pink = r() < 0.12 + 0.55 * (hgt / h) * Math.min(1, out / 0.45);
      const c = shade(pink ? pinks[Math.floor(r() * pinks.length)] : greens[Math.floor(r() * greens.length)], 0.85 + r() * 0.3);
      const sz = (pink ? 0.053 : 0.071) + r() * 0.053, a = r() * Math.PI * 2, b = (r() - 0.5) * 2.2;
      const ux = Math.cos(a) * sz, uz = Math.sin(a) * sz, vy = Math.cos(b) * sz * 1.3, vx = Math.sin(b) * sz * Math.sin(a + 1.3), vz = Math.sin(b) * sz * Math.cos(a + 1.3);
      (i % 9 < 5 ? plants : hqPlants).tri([x - ux, y - vy * 0.4, z - uz], [x + ux, y - vy * 0.4, z + uz], [x + vx, y + vy, z + vz], c);
    }
    for (let k = 0; k < 4; k++) { const u = (k / 3 - 0.5) * w * 0.6; wood.tube([cx + tx * u + nx * 0.1, 0, cz + tz * u + nz * 0.1], [cx + tx * u * 1.3 + nx * 0.25, h * 0.7, cz + tz * u * 1.3 + nz * 0.25], 0.03, 5, 0x5a4030); }
    col.push(box(cx + nx * 0.35, cz + nz * 0.35, Math.abs(tx) * w + Math.abs(nx) * 0.7, Math.abs(tz) * w + Math.abs(nz) * 0.7, 0, 'plant'));
    blob(cx + nx * 0.3, cz + nz * 0.3, Math.abs(tx) * w + 0.8, Math.abs(tz) * w + 0.8);
  }

  // A tensioned sail has scalloped edges pulled in towards a dipped belly. The hem follows that same curve.
  function sail(a: number[], b: number[], c: number[], color: number) {
    const centre = a.map((v, k) => (v + b[k] + c[k]) / 3);
    centre[1] -= 0.47;
    const toward = (p: number[], q: number[], t: number) => p.map((v, k) => v + (q[k] - v) * t);
    const corners = [a, b, c].map(p => {
      const tip = toward(p, centre, 0.085);
      steel.tube(p, tip, 0.024, 4, 0xc0b895);
      return tip;
    });
    for (const [i, p] of corners.entries()) {
      const q = corners[(i + 1) % 3];
      let edge = p, inside = toward(edge, centre, 0.019);
      for (let j = 1; j <= 5; j++) {
        const t = j / 5, end = toward(toward(p, q, t), centre, 0.63 * t * (1 - t));
        const innerEdge = toward(end, centre, 0.019);
        canvas.quad(edge, end, innerEdge, inside, 0xddc390);
        canvas.tri(inside, innerEdge, centre, color, 1 - 0.018 * (j % 2));
        edge = end; inside = innerEdge;
      }
    }
  }

  // ---------------------------------------------------------------- string lights over the yard
  function stringLights() {
    const Y = PLAN.yard, H = 4.95, wx = Y.x0 + 1.2, ex = Y.x1 - 0.5;
    const zs = [-43, -26.8, -8.45, 7];
    // The same poles carry the sails and the wires below. Leave generous slices of sky between panels.
    const middle = [-40.4, -23.5, -9.25, 5.6];
    const anchors = [wx, 0.75, ex].map((x, col) =>
      (col === 1 ? middle : zs).map((z, row) => [x, (row + col) % 2 ? 5.17 : 5.93, z]));
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) {
      const a = anchors[i][j], b = anchors[i][j + 1], c = anchors[i + 1][j + 1], d = anchors[i + 1][j];
      if ((i + j) % 2) sail(b, c, d, 0x19746e);
      else sail(a, b, c, 0x244e65);
      if (j === 1) {
        if (i === 0) sail(a, b, d, 0xf0cd94); else sail(a, c, d, 0xecc98f);
      }
    }
    // four more poles carry runs on over the lawn games and the truck tables (east of the yard)
    const extra: [number, number][] = [[51.2, -43.5], [51.2, -28], [41, -13.6], [41, 7.6]];
    const poles = [...anchors.flat(), ...extra.map(([x, z]) => [x, H, z])];
    for (const [x, top, z] of poles) {
      concrete.cyl(x, 0, z, 0.32, 0.3, 0.45, 9, 0xb9b3a7);
      steel.cyl(x, 0.45, z, 0.075, 0.06, top - 0.45, 8, 0x25363b, false);
      steel.cyl(x, top, z, 0.1, 0.1, 0.06, 6, 0x25363b);
      if (x !== 0.75) steel.tube([x, H - 0.1, z], [x + (x < 0 ? 0.35 : -0.35), H - 0.1, z], 0.02, 4, HEX.black);
      col.push(circ(x, z, 0.34, 'pole', true));
      blob(x, z, 0.9, 0.9);
    }
    const W: [number, number][] = zs.map((z) => [wx + 0.35, z]), E: [number, number][] = zs.map((z) => [ex - 0.35, z]);
    const spans: [P2, P2, number?, number?][] = [];
    for (let i = 0; i < 4; i++) spans.push([W[i], E[i]]);
    for (let i = 0; i < 3; i++) { spans.push([W[i], E[i + 1]]); spans.push([E[i], W[i + 1]]); }
    const X: [number, number][] = extra.map(([x, z]) => [x - 0.35, z]);
    spans.push([E[0], X[0]], [E[1], X[1]], [E[0], X[1]], [E[2], X[2]], [E[3], X[3]], [E[2], X[3]]);
    // and one run north to south over the trucks' queue, so the bay in front of the windows isn't a dark gap
    spans.push([X[2], X[3]]);
    // Closer bulb spacing on short swags between the high wall and the patio fascia.
    for (let x = -46.6; x < -20.6; x += 2.85) spans.push([[x, PLAN.patio.z0 + 0.14], [x, 11.84], 5.1, 3.43]);
    const bulbs: THREE.Vector3[] = [], wires: number[] = [], lightSpots: { x: number; y: number; z: number; i: number }[] = [];
    for (const [a, b, y0 = H - 0.1, y1 = H - 0.1] of spans) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]), short = len < 5, sag = short ? 0.55 : 0.02 * len + 0.24;
      const n = Math.max(2, Math.round(len / (short ? 0.64 : 1.53))), steps = short ? 12 : 32;
      const ys = (t: number) => y0 + (y1 - y0) * t - sag * 4 * t * (1 - t);
      let prev: number[] | null = null, acc: THREE.Vector3[] = [];
      for (let k = 0; k <= steps; k++) {
        const t = k / steps, p = [a[0] + (b[0] - a[0]) * t, ys(t), a[1] + (b[1] - a[1]) * t];
        if (prev) wires.push(prev[0], prev[1], prev[2], p[0], p[1], p[2]);
        prev = p;
      }
      for (let k = 1; k < n; k++) {
        const t = k / n, v = new THREE.Vector3(a[0] + (b[0] - a[0]) * t, ys(t) - 0.09, a[1] + (b[1] - a[1]) * t);
        bulbs.push(v); acc.push(v);
        if (acc.length === 5 || k === n - 1) {
          const c = acc.reduce((s, q) => s.add(q), new THREE.Vector3()).divideScalar(acc.length);
          // The close swags are lower and overlap on the pale concrete.
          kit.light({ x: c.x, y: c.y, z: c.z, i: (short ? 0.36 : 1.75) * acc.length, ch: 0, reach: short ? 7 : 22 });
          acc = [];
        }
      }
      lightSpots.push({ x: (a[0] + b[0]) / 2, y: ys(0.5) - 0.2, z: (a[1] + b[1]) / 2, i: n });
    }
    return { bulbs, wires, lightSpots };
  }

  const heaters = [...HEATERS.map(([x, z]) => new THREE.Vector3(x, 2.1, z)), ...dressed.fires];
  return { colliders: col, seats, spots, counters, bulbs: [...lights.bulbs, ...bulbsExtra], wires: lights.wires, heaters, closedOnly, openOnly, lightSpots: lights.lightSpots, insideLights, trees, wheels: venueWheels };
}
export const buildVenue = (...a: Parameters<typeof buildVenueSteps>) => finish(buildVenueSteps(...a));
