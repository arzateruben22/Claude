// Stoppage Time built in code (PROJECT_OC_SPORTS_BAR.md, "The venue", "Site plan", "The front", "Inside" and "The
// patio's layout"): our unit at the east end of building 61 (night-violet facade, the parapet sign band with the
// wordmark, the "+3" blade sign, black-steel storefront glazing and a double door), the rest of the building as
// generic unnamed units, the front walk with its kerb ramp, planters and bike rack, the patio with its pergola, and
// the interior: the 12.8 m bar with its lane, back bar, taps and staff flap, the booths, high-tops and window rails, two
// pool tables, three dartboards, the shuffleboard, the TV wall and the other screens (a still "SIMULATED" test card),
// the restroom and kitchen doors and the pass, the jukebox and the water station. Every size is the plan's, and
// every name and mark is ours. Built in local metres through the building frame.
import { finish, type Steps } from '../../engine/slices';
import * as THREE from 'three';
import { Batch, Kit, P2, Emitter } from '../../engine/geom';
import { Collider, seg, box, circ, poly } from '../../engine/collide';
import type { Frame } from '../../engine/frame';
import type { Seat } from '../../engine/venue-types';
import type { SlotDef, Room } from '../../engine/venue-def';
import type { BarMats } from './mats';
import { HEX } from './brand';
import { ATLAS, UV, WORD_UV, LOT_SIGN_ASPECT, STORE_ASPECT } from './tex';
import { lod } from './lod';
import { sprayFountain } from './leaves';
import { VV_SHUT } from './blackout';
import { FOOTREST } from '../../people/booth';
import { stoolTread } from '../../people/furniture';
import {
  UNIT, FRONT, FN, LOT_SIGN, HOST_STAND, fd, frontU, furniture, slots as allSlots, POOL_TABLES, DART_BOARDS, HIGHTOPS, RAIL_V, BAR, PATIO, PATIO_TABLES, PT_CHAIRS,
  MAIN_DOOR, BACK_DOOR, northWallV, DARTS, sbU,
  HEATERS, PATIO_BAR, PATIO_PLANTERS, JUKEBOX, SCREENS, PATIO_HIGHTOP, southWallV,
  BIG, BAR_STOOLS_V, WATER, BOOTHS, BOOTH_US, WALK, APRON,
} from './layout';

/** the three doors since 2026-12-08: the main door (the south wall, by the sign, onto the patio), the patio door, the back
 *  door (the north wall, by the lot) */
export type DoorId = 'main' | 'patio' | 'back' | 'gate';
export interface BarVenue {
  colliders: Collider[];
  /** colliders that hold only while the bar is closed (the doors, locked) */
  closedOnly: Collider[];
  seats: Seat[];
  /** every slot with its local position (seats point into seats[]) */
  slots: (SlotDef & { x: number; z: number; sx: number; sz: number; seatId?: number })[];
  /** the meshes the overhead camera swaps: each wall side full and cut to 0.9 m, the roof and ceiling */
  walls: Record<string, { full: THREE.Object3D[]; cut: THREE.Object3D[]; out: P2; mid: P2 }>;
  hostRoofCorners: number;
  /** the pool tables, their own meshes (Ultra's pool spots light them); `batch` is the table's, which the page bakes
   *  the night light into once every light is known, as the kit's batches are */
  pool: { table: THREE.Mesh; light: THREE.Mesh; at: P2; batch: Batch }[];
  doors: { id: DoorId; centre: P2; along: P2; leaves: number[]; open: number; collider: Collider }[];
  doorLeaves: THREE.InstancedMesh;
  poseDoors: (cut: Record<string, boolean>) => void;
  meshes: THREE.Object3D[];
  emitters: Emitter[];
  insideLights: { x: number; y: number; z: number; kind: 'pool' | 'fill' | 'back' }[];
  /** the walk region's pieces (local rings): the front walk, the patio painted to 0.5 m past its fence, the interior
   *  painted to 0.5 m past the walls' inner faces; and what's cut out of it (the lane and the flap) */
  region: { front: P2[]; patio: P2[]; walk: P2[]; apron: P2[]; interior: P2[]; cut: P2[][]; raised: P2[][]; rampLow: P2[] };
  layout: Record<string, unknown>;
}

export function* buildBarVenueSteps(kit: Kit, m: BarMats, F: Frame, room: Room, restRing: P2[], hostOuterF: P2[]): Steps<BarVenue> {
  const L = (u: number, v: number): P2 => F.fromFrame(u, v);
  const P3 = (u: number, v: number, y: number) => { const [x, z] = L(u, v); return [x, y, z]; };
  const rot = F.rot;
  const col: Collider[] = [], closedOnly: Collider[] = [], meshes: THREE.Object3D[] = [];
  const emitters: Emitter[] = [];
  const light = (u: number, v: number, y: number, i: number, ch: 0 | 1 | 2, reach = 12, down?: number) => { const [x, z] = L(u, v); const e = { x, y, z, i, ch, reach, down }; kit.light(e); emitters.push(e); };
  /** a pier's face of the atlas's ledgestone strip (0.6 m x 1.08 m of it, the strip's own scale) */
  const VENEER_PIER: UV = { u0: ATLAS.veneer.u0, v0: ATLAS.veneer.v0, u1: ATLAS.veneer.u0 + (ATLAS.veneer.u1 - ATLAS.veneer.u0) * 0.07, v1: ATLAS.veneer.v1 };
  // ---------------------------------------------------------------- batches (one draw call per material family)
  const floor = kit.get('bar-floor', m.floor, { uv: 4, ao: false });
  const marks = kit.get('venue-markings', m.marking, { ao: false });
  const concrete = kit.get('venue-concrete', m.concrete, { uv: 4, cast: true });
  const oak = kit.get('bar-oak', m.oak, { uv: 1.4 });
  const vinyl = kit.get('bar-vinyl', m.vinyl);
  const paint = kit.get('bar-paint', m.paint);
  const steel = kit.get('venue-steel', m.steel, { cast: true });
  const neon = kit.get('bar-neon', m.neon, { glow: false });
  const screens = kit.get('bar-screens', m.screen, { glow: false });
  const signs = kit.get('bar-signs', m.signs, { uv: 1 });
  // (2026-12-08) 'bar-signs-lit' (the kitchen's lit pass window) went with the kitchen
  const exit = kit.get('bar-exit', m.exitSign, { uv: 1, glow: false });
  const plants = kit.get('venue-plants', m.plant, { cast: true });
  const lamps = kit.get('venue-lamps', m.lamp, { glow: false });
  const patioWood = kit.get('patio-wood', m.oak, { uv: 1.4, cast: true });
  const glassPatio = kit.get('patio-glass@hi', m.glass, { glow: false, order: 2 });      // the flame heaters' glass tubes (HD and Ultra; Low shows the flame alone, one call fewer)
  const restWalls = kit.get('host-walls', m.tilt, { uv: 7.5, cast: true, glow: true });
  const restRoof = kit.get('host-roof', m.roofs, { uv: 8, cast: true });
  const restWin = kit.get('host-windows', m.window, { glow: false });
  const ceiling = kit.get('unit-ceiling', m.interior, { ao: false });
  yield;
  const word = kit.get('unit-wordmark', m.wordmark, { glow: false, order: 3 });
  const wordN = kit.get('unit-wordmark-north', m.wordmark, { glow: false, order: 3 });   // the lot board: a mesh of its own, hidden with its wall in the overhead cut
  const blade = kit.get('unit-blade', m.blade, { glow: false });
  // (2026-11-23) detail by mode at no extra draw call (lod.ts): each pair is [Low only, HD and Ultra only] parts of the
  // batch above it; and two HD-and-Ultra-only batches (the heaters' flickering flames, the chairs' perforated steel)
  const [plantsLo, plantsHi] = lod(plants), [steelLo, steelHi] = lod(steel), [neonLo, neonHi] = lod(neon), [paintLo, paintHi] = lod(paint), [lampsLo, lampsHi] = lod(lamps);
  const flamesHi = kit.get('patio-flame@hi', m.flame, { glow: false });
  const meshHi = kit.get('patio-mesh@hi', m.mesh, { uv: 0.064, cast: false });
  // (vv-look r3) HD and Ultra's greenery: the leaf-atlas cards (leaves.ts; outside.ts draws its hedges and pines in it)
  const leaves = kit.get('venue-leaves@hi', m.leaves, { uv: 1, cast: false });        // (under the patio's ceiling: no sun reaches it; kept out of Ultra's full sun map)

  // frame-space helpers
  const fbox = (b: Batch, u0: number, u1: number, v0: number, v1: number, y0: number, y1: number, hex: number) => { const [x, z] = L((u0 + u1) / 2, (v0 + v1) / 2); b.box(x, (y0 + y1) / 2, z, Math.abs(u1 - u0), Math.abs(y1 - y0), Math.abs(v1 - v0), hex, rot); };
  const fcyl = (b: Batch, u: number, v: number, y0: number, r0: number, r1: number, h: number, segs: number, hex: number, caps = true) => { const [x, z] = L(u, v); b.cyl(x, y0, z, r0, r1, h, segs, hex, caps); };
  const ftube = (b: Batch, a: [number, number, number], c: [number, number, number], r: number, segs: number, hex: number) => b.tube(P3(a[0], a[1], a[2]), P3(c[0], c[1], c[2]), r, segs, hex);
  /** a stainless mushroom heater at frame (u, v), its scale k (vv-look r3, the art review: they read cream): brushed
   *  stainless, darker steel with bright vertical streaks round the tank (the reflections a brushed cylinder shows), a
   *  dark band at its foot, a steel post, a dark burner grille and a mid-grey reflector (the baked warm light adds to it) */
  const mushroom = (b: Batch, u: number, v: number, k: number) => {
    const [hx, hz] = L(u, v), NS = 16;
    for (let i = 0; i < NS; i++) {
      const a0 = (i / NS) * Math.PI * 2, a1 = ((i + 1) / NS) * Math.PI * 2, hexS = [0x4e5458, 0x7c8286, 0xb4babe, 0x666c70][i % 4];
      const p = (a: number, r: number, y: number) => [hx + Math.cos(a) * r * k, y, hz + Math.sin(a) * r * k];
      b.quadTo(p(a0, 0.24, FL + 0.06), p(a1, 0.24, FL + 0.06), p(a1, 0.22, FL + 0.6 * k), p(a0, 0.22, FL + 0.6 * k), [Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2)], hexS);
    }
    fcyl(b, u, v, FL, 0.245 * k, 0.245 * k, 0.06, 16, 0x2a2c2f, false); fcyl(b, u, v, FL + 0.6 * k, 0.225 * k, 0.07, 0.07, 16, 0x5a6064);
    fcyl(b, u, v, FL + 0.6 * k + 0.02, 0.05, 0.05, 2.02 - 0.62 * k, 8, 0x767c80, false);
    fcyl(b, u, v, FL + 2.02, 0.1, 0.12, 0.17, 10, 0x34383c);                                              // the burner's grille
    fcyl(b, u, v, FL + 2.19, 0.06, 0.48, 0.16, 18, 0x5c6266);                                             // the reflector
  };
  yield;
  /** a vertical panel facing the frame direction f, centred at (u, v, y), w x h, with atlas UVs */
  const fpanel = (b: Batch, u: number, v: number, y: number, w: number, h: number, f: P2, uv: UV, hex = 0xffffff) => { const [x, z] = L(u, v), [nx, nz] = F.dirToLocal(f[0], f[1]); b.panel(x, y, z, w, h, nx, nz, uv, hex); };
  /** a quad on the floor or a ramp, wound to face up whichever way the frame turns (the frame's (u, v) can mirror
   *  three.js's (x, z), so a quad's corner order alone doesn't say which side it faces: S1's chalk circle and oche line
   *  faced down and drew nothing) */
  const UPW = [0, 1, 0];
  const fquad = (b: Batch, pts: [number, number, number][], hex: number) => b.quadTo(P3(...pts[0]), P3(...pts[1]), P3(...pts[2]), P3(...pts[3]), UPW, hex);
  const ring = (r: P2[]) => r.map(([u, v]) => L(u, v));
  /** a rounded clump of leaves at local (x, z), its base at y, r wide, h tall: four rings (a soft dome), capped */
  const blob = (bt: Batch, x: number, y: number, z: number, r: number, h: number, seg: number, hex: number, top = hex) => {
    const R = [0.62, 1, 0.86, 0.34], Y = [0, 0.34, 0.74, 1];
    for (let i = 0; i < 3; i++) bt.cyl(x, y + Y[i] * h, z, R[i] * r, R[i + 1] * r, (Y[i + 1] - Y[i]) * h, seg, i < 2 ? hex : top, i === 2);
  };
  // (2026-11-23) the rooftop HVAC units, kept out of the shadow maps at HD and Ultra as the patio's steel is
  const hvac = new Batch(steel.uvScale); hvac.ao = steel.ao;
  // ---------------------------------------------------------------- the rest of building 61: the strip's other units
  // (the owner's lot photos: tan stucco with brown trim, arched storefronts on stone-veneer piers, tenant sign bands,
  // wall lamps, rooftop HVAC; the tenants are generic trades in our own words, no real business's name or mark)
  {
    const rest = ring(restRing);
    restWalls.walls(rest, 0, UNIT.roof, (i) => [0xd2b386, 0xc9a97c, 0xd2b386, 0xcdae82][i % 4]);
    restWalls.walls(rest, UNIT.roof - 0.62, UNIT.roof - 0.42, 0x6e4b31);           // the brown trim band near the top
    restWalls.walls(rest, UNIT.roof, UNIT.roof + 0.45, 0xd8bc90);                   // the parapet
    restWalls.walls(rest, UNIT.roof + 0.45, UNIT.roof + 0.55, 0x6e4b31);            // its brown cap
    restRoof.cap(rest, UNIT.roof, 0xa7a49c);
    col.push(poly(rest, 'building', true));
    let area = 0; for (let i = 0; i < rest.length; i++) { const [x0, z0] = rest[i], [x1, z1] = rest[(i + 1) % rest.length]; area += x0 * z1 - x1 * z0; }
    let k = 0, tk = 0;
    for (let i = 0; i < rest.length; i++) {
      const [ax, az] = rest[i], [bx, bz] = rest[(i + 1) % rest.length], len = Math.hypot(bx - ax, bz - az);
      if (len < 10) continue;
      // (2026-12-08, the building shortened) no storefronts on the cut, the line our party wall stands on
      if (Math.abs(restRing[i][0] - UNIT.u1) < 0.5 && Math.abs(restRing[(i + 1) % rest.length][0] - UNIT.u1) < 0.5) continue;
      const ux = (bx - ax) / len, uz = (bz - az) / len, onx = area > 0 ? uz : -uz, onz = area > 0 ? -ux : ux, nx = onx * 0.05, nz = onz * 0.05;
      const Q = (t: number, y: number, d = 0) => [ax + ux * t + nx + onx * d, y, az + uz * t + nz + onz * d];
      const wing = i === 0;                         // the north wing's courtyard face: roll-up doors
      const out = [nx, 0, nz];
      for (let t = 3; t + 3.4 < len - 2; t += 6.2, k++) {
        if (wing && k % 2 === 0) { restWin.quadTo(Q(t, 0), Q(t + 3.6, 0), Q(t + 3.6, 3.4), Q(t, 3.4), out, 0x8d9093); continue; }
        // the storefront (vv-look r3, the art review: black voids by day, flat blown-out white panels at night, no
        // glazing): dark reflective glass (the window material is a glossy metal-backed glass that mirrors the sky by
        // day); about a third of the bays lit inside after dark, warm and brighter low down (their own glow, channel c,
        // with the venue's interior lights), the rest dark glass; bronze mullions, a transom bar, a door in each bay
        const lit = Math.sin(k * 91.7) > 0.25;
        const gLo = lit ? 0x7c7468 : 0x4c565e, gHi = lit ? 0x5e5c58 : 0x56616a;
        if (lit) restWin.emit = [0, 0, 1.5];
        restWin.quadTo(Q(t, 0.2), Q(t + 3.4, 0.2), Q(t + 3.4, 1.4), Q(t, 1.4), out, gLo);
        if (lit) restWin.emit = [0, 0, 0.8];
        restWin.quadTo(Q(t, 1.4), Q(t + 3.4, 1.4), Q(t + 3.4, 2.6), Q(t, 2.6), out, gHi);
        const cx = t + 1.7, N = 8;
        for (let j = 0; j < N; j++) {
          const a0 = (j / N) * Math.PI, a1 = ((j + 1) / N) * Math.PI, p0 = Q(cx - Math.cos(a0) * 1.7, 2.6 + Math.sin(a0) * 0.7), p1 = Q(cx - Math.cos(a1) * 1.7, 2.6 + Math.sin(a1) * 0.7);
          if (lit) restWin.emit = [0, 0, 0.5];
          // One triangle per arch segment. The fourth corner of a quad would only repeat p1.
          if (area > 0) restWin.tri(Q(cx, 2.6), p0, p1, gHi);
          else restWin.tri(Q(cx, 2.6), p1, p0, gHi);
          const q0 = Q(cx - Math.cos(a0) * 1.92, 2.6 + Math.sin(a0) * 0.9, 0.04), q1 = Q(cx - Math.cos(a1) * 1.92, 2.6 + Math.sin(a1) * 0.9, 0.04), r0 = Q(cx - Math.cos(a0) * 1.72, 2.6 + Math.sin(a0) * 0.72, 0.04), r1 = Q(cx - Math.cos(a1) * 1.72, 2.6 + Math.sin(a1) * 0.72, 0.04);
          paint.quadTo(r0, q0, q1, r1, out, 0x6e4b31);
        }
        restWin.emit = null;
        // the frame: dark bronze mullions (four panes, the middle two a pair of doors), a sill, a transom bar at the
        // arch's spring, a mullion up the arch; HD and Ultra boxes standing 4 cm proud, Low flat strips on the glass
        {
          const BR = 0x2e241c, rotB = Math.atan2(-uz, ux);
          for (const [tt, wM] of [[t, 0.1], [t + 0.85, 0.06], [t + 1.7, 0.08], [t + 2.55, 0.06], [t + 3.4, 0.1]] as [number, number][]) {
            const [mx, , mz] = Q(tt, 0, 0.03); paintHi.box(mx, 1.4, mz, wM, 2.4, 0.07, BR, rotB);
            paintLo.quadTo(Q(tt - wM / 2, 0.2, 0.01), Q(tt + wM / 2, 0.2, 0.01), Q(tt + wM / 2, 2.6, 0.01), Q(tt - wM / 2, 2.6, 0.01), out, BR);
          }
          for (const [y, hM] of [[0.22, 0.1], [2.6, 0.1]] as [number, number][]) {
            const [mx, , mz] = Q(cx, 0, 0.03); paintHi.box(mx, y, mz, 3.5, hM, 0.07, BR, rotB);
            paintLo.quadTo(Q(t, y - hM / 2, 0.01), Q(t + 3.4, y - hM / 2, 0.01), Q(t + 3.4, y + hM / 2, 0.01), Q(t, y + hM / 2, 0.01), out, BR);
          }
          { const [mx, , mz] = Q(cx, 0, 0.03); paintHi.box(mx, 2.95, mz, 0.06, 0.7, 0.06, BR, rotB); }
          // the doors' kick plates and push bars (HD and Ultra)
          for (const td of [t + 1.275, t + 2.125]) { const [dx, , dz] = Q(td, 0, 0.04); paintHi.box(dx, 0.4, dz, 0.75, 0.32, 0.03, BR, rotB); steelHi.box(dx, 1.05, dz + 0, 0.5, 0.04, 0.06, 0x9aa0a4, rotB); }
        }
        // the stone-veneer piers either side of the bay, and a wall lamp over each
        for (const tp of [t - 0.55, t + 3.45]) {
          // (HD and Ultra boxes; Low their faces alone, which is all the lot sees)
          const [px, , pz] = Q(tp + 0.27, 0, 0.06);
          // (2026-11-23, the art review: the stone bases didn't read) 1.1 m tall, their face the atlas's ledgestone
          // (vv-look r3, the art review: most piers showed no stone base) a broader, deeper base, 1.2 m, its ledgestone
          // face on the front and both sides, a cast-stone cap, at every mode (the box at HD and Ultra, the faces at Low)
          paintHi.box(px, 0.6, pz, 0.74, 1.2, 0.26, 0x8a6e50, Math.atan2(-uz, ux));
          paint.box(px, 1.23, pz, 0.8, 0.07, 0.3, 0xc9b28c, Math.atan2(-uz, ux));
          { const [vx, , vz] = Q(tp + 0.27, 0, 0.195); signs.panel(vx, 0.6, vz, 0.72, 1.18, onx, onz, VENEER_PIER); }
          for (const sd of [-1, 1]) { const [vx, , vz] = Q(tp + 0.27 + sd * 0.373, 0, 0.07); signs.panel(vx, 0.6, vz, 0.25, 1.18, ux * sd, uz * sd, VENEER_PIER); }
          const [lx, , lz] = Q(tp + 0.27, 0, 0.12);
          lampsHi.box(lx, 3.05, lz, 0.22, 0.2, 0.16, 0x2a2833);
          lampsLo.quadTo(Q(tp + 0.16, 2.95, 0.2), Q(tp + 0.38, 2.95, 0.2), Q(tp + 0.38, 3.15, 0.2), Q(tp + 0.16, 3.15, 0.2), out, 0x2a2833);
        }
        // Occasional canvas shades in the court. Leave the tenant signs and arched
        // transoms above them visible from the lot. Both sides show from the walk.
        if (i < 3 && k % 3 !== 0) {
          const colour = k % 2 ? 0x245b59 : 0xb26539;
          const l = t - 0.06, r = t + 3.46;
          const a = Q(l, 2.72, 0.1), b = Q(r, 2.72, 0.1), c = Q(r, 2.42, 1.08), d = Q(l, 2.42, 1.08);
          paint.quadTo(a, b, c, d, [0, 1, 0], colour);
          paint.quadTo(a, b, c, d, [0, -1, 0], 0x563f32);
          paint.quadTo(d, c, Q(r, 2.24, 1.08), Q(l, 2.24, 1.08), out, colour);
          paint.quadTo(Q(l, 2.29, 1.082), Q(r, 2.29, 1.082), Q(r, 2.25, 1.082), Q(l, 2.25, 1.082), out, 0xf4cf93);
        }
        // a tenant band over every bay (our own generic trades)
        // (2026-11-23: one over every bay, larger, so they read from the corner)
        { const [sx, , sz] = Q(cx, 0, 0.03); signs.panel(sx, 3.66, sz, 2.9, 0.6, onx, onz, ATLAS.tenants[tk++ % ATLAS.tenants.length]); }
      }
      // rooftop HVAC units, set 4 m in from this wall
      for (let t = 7; t < len - 5; t += 15) { const [hx, , hz] = Q(t, 0, -4.5); hvac.box(hx, UNIT.roof + 0.55, hz, 1.6, 1.1, 1.2, 0xb4b7b8, Math.atan2(-uz, ux)); hvac.box(hx, UNIT.roof + 1.14, hz, 0.9, 0.08, 0.9, 0x8d9091, Math.atan2(-uz, ux)); }
    }
  }
  yield;
  // rooftop HVAC on our own unit (behind the parapet band, seen from the lot)
  for (const [u, v] of [[14, 9], [24, 6], [20, 12.5]] as P2[]) { fbox(hvac, u - 0.8, u + 0.8, v - 0.6, v + 0.6, UNIT.roof, UNIT.roof + 1.1, 0xb4b7b8); fbox(hvac, u - 0.45, u + 0.45, v - 0.45, v + 0.45, UNIT.roof + 1.1, UNIT.roof + 1.18, 0x8d9091); }
  steelLo.add(hvac); steelHi.add(hvac);

  // ---------------------------------------------------------------- our unit's walls (one mesh per side, full and cut)
  // night violet in the sun: the paint's own colour, lifted a step so a sunlit wall reads violet, not black
  const OAK = 0xc08a58;
  // (Vega & Vinnie's, 2026-11-16: the outer faces take the owner's front photo's black facade, lifted a step so a
  // sunlit wall reads as black paint, not a hole; the inside keeps S4's violet)
  const FACADE = VV_SHUT ? 0x17151a : 0x2c2a2b;
  // (2026-12-08, the storefront ref) the storefront's charcoal, a warm dark grey; its parapet's top
  const STORE_C = VV_SHUT ? 0x17151a : 0x2a2724, STORE_PARAPET = 6.3;
  const POSTC = VV_SHUT ? 0x16151a : 0x8a3a24;
  const VIOLET = 0x3b3672, INSIDE = 0x2f2a44, STEEL = 0x141416, TOP = UNIT.roof, CEIL = UNIT.ceiling, FL = UNIT.floor;
  const walls: BarVenue['walls'] = {};
  const doorSpecs: { id: DoorId; centre: P2; t: P2; n: P2; s0: number; s1: number; at: (s: number, off: number, y: number) => number[]; rot: number; collider: Collider }[] = [];
  const sideOf = (id: string) => ({ full: kit.get('wall-' + id, m.paint, { cast: true }), cut: kit.get('cut-' + id, m.paint, { cast: false }), glass: kit.get('glass-' + id, m.glass, { glow: false, order: 2 }) });
  const sides: Record<string, ReturnType<typeof sideOf>> = {};
  for (const w of room.walls) {
    const S = (sides[w.id] = sideOf(w.id));
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), t: P2 = [(w.b[0] - w.a[0]) / len, (w.b[1] - w.a[1]) / len];
    // inward: toward the room's inner ring's centre
    const ci = room.inner.reduce((a, p) => [a[0] + p[0] / room.inner.length, a[1] + p[1] / room.inner.length], [0, 0] as P2);
    let n: P2 = [-t[1], t[0]]; const mid: P2 = [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2];
    if ((ci[0] - mid[0]) * n[0] + (ci[1] - mid[1]) * n[1] < 0) n = [-n[0], -n[1]];
    // the wall's own straight run on the inner face: trim it to the neighbouring walls' inner faces (approximately,
    // by the thickness), so the inner faces meet without overlap
    const at = (s: number, off: number, y: number) => P3(w.a[0] + t[0] * s + n[0] * off, w.a[1] + t[1] * s + n[1] * off, y);
    const outC = w.id === 'party' ? INSIDE : FACADE;
    const nl = F.dirToLocal(n[0], n[1]), UP = [0, 1, 0], DOWN = [0, -1, 0];
    const q = (b: Batch, s0: number, s1: number, off: number, y0: number, y1: number, hex: number, facing: 1 | -1) => {
      b.quadTo(at(s0, off, y0), at(s1, off, y0), at(s1, off, y1), at(s0, off, y1), [nl[0] * facing, 0, nl[1] * facing], hex);
    };
    const [tlx, tlz] = F.dirToLocal(t[0], t[1]), wallRot = Math.atan2(-tlz, tlx), tl0: P2 = [tlx, tlz];
    const T = w.t;
    // segments along the wall: solid, glazed (front and south) and the door
    const runs: { s0: number; s1: number; kind: 'solid' | 'glass' | 'door'; id?: string }[] = [];
    // (in order along the wall: since 2026-12-08's storefront the main door lies past the patio door)
    const doors = w.openings.filter((o) => o.kind === 'door').sort((x, y) => x.s0 - y.s0);
    let cursor = 0;
    // (2026-12-08, two doors) the front has no door now: its glazing runs to FRONT.glassTo, then the solid mural wall
    // (2026-12-08, the storefront) the south wall west of the patio (from the fence's outer line, u 19.53) is the solid
    // charcoal storefront with the main door in it; the patio's stretch keeps its glazing
    // (2026-12-09, the mirror: "the patio to the left") the storefront is the south wall EAST of the patio now, from the
    // corner (s 0) to the fence's outer line (u 12.47); the patio's stretch west of it keeps its glazing
    const sU = (u: number) => (u - w.a[0]) / t[0], sStore = w.id === 'south' ? sU(PATIO.out.u0) : -Infinity;
    const isStore = (s0: number) => w.id === 'south' && s0 < sStore - 0.01;
    const splits = w.id === 'front' ? [FRONT.glassTo] : w.id === 'south' ? [sStore] : [];
    const outOf = (s0: number) => (isStore(s0) ? STORE_C : outC);
    const pushRun = (s0: number, s1: number) => { let a = s0; for (const sp of splits) if (sp > a && sp < s1) { runs.push({ s0: a, s1: sp, kind: runKind(a) }); a = sp; } runs.push({ s0: a, s1, kind: runKind(a) }); };
    // (Vega & Vinnie's, the owner's front photo: north of the front door the facade is a solid black wall carrying the
    // wings mural, so that run is solid; the glazing south of the door, behind the covered front, keeps its storefront
    // over a stone-veneer wainscot to 1.1 m)
    const runKind = (s0: number): 'solid' | 'glass' => ((w.id === 'front' && s0 >= FRONT.glassTo - 0.01) || isStore(s0) ? 'solid' : w.glazed ? 'glass' : 'solid');
    for (const d of doors) { if (d.s0 > cursor) pushRun(cursor, d.s0); runs.push({ s0: d.s0, s1: d.s1, kind: 'door', id: d.id }); cursor = d.s1; }
    if (cursor < len) pushRun(cursor, len);
    const glassY = w.id === 'front' ? [1.1, 3.05] : [0.95 + FL, 2.75], doorY = 2.45;
    // each face: the outer one (facing out, -n) and the inner one (facing in, +n), floor to ceiling inside
    for (const r of runs) {
      const ends = w.id === 'south' || w.id === 'north' ? [r.s0 === 0 ? T : r.s0, r.s1] : [r.s0, r.s1];
      if (r.kind === 'solid') {
        q(S.full, r.s0, r.s1, 0, 0, TOP, outOf(r.s0), -1); q(S.full, ends[0], ends[1], T, FL, CEIL, INSIDE, 1);
        q(S.cut, r.s0, r.s1, 0, 0, 0.9, outOf(r.s0), -1); q(S.cut, ends[0], ends[1], T, FL, 0.9, INSIDE, 1);
        continue;
      }
      const [g0, g1] = r.kind === 'door' ? [FL, doorY] : glassY;
      // below the glass (a kick panel or sill), above it (the header to the roof), the jambs at the ends
      if (g0 > 0.05) { q(S.full, r.s0, r.s1, 0, 0, g0, outOf(r.s0), -1); q(S.full, ends[0], ends[1], T, FL, g0, INSIDE, 1); S.full.quadTo(at(r.s0, 0, g0), at(r.s1, 0, g0), at(r.s1, T, g0), at(r.s0, T, g0), UP, 0x1f1e20); }
      q(S.full, r.s0, r.s1, 0, g1, TOP, outOf(r.s0), -1); q(S.full, ends[0], ends[1], T, g1, CEIL, INSIDE, 1);
      S.full.quadTo(at(r.s0, T, g1), at(r.s1, T, g1), at(r.s1, 0, g1), at(r.s0, 0, g1), DOWN, 0x1f1e20);       // (the sill and the soffit black, not the inside's violet: they show from outside)
      // black-steel mullions about every 1.6 m in the glazing, and frames at the ends
      const nb = Math.max(1, Math.round((r.s1 - r.s0) / 1.6));
      for (let k = 0; k <= nb; k++) {
        const s = r.s0 + ((r.s1 - r.s0) * k) / nb, [u, v] = [w.a[0] + t[0] * s + n[0] * T * 0.5, w.a[1] + t[1] * s + n[1] * T * 0.5];
        if (r.kind === 'door' && k > 0 && k < nb) continue;
        // (VV pass 4) a door's own jambs in the facade's charcoal, not the mullions' near-black: once the roof cast (item
        // 1) the front door stood in the building's shadow by day, and the third-person walk out passes 0.7 m from
        // the jamb, which then filled the frame's edge below luma 10 (the bar test's door-walk check, 15% at most)
        const [x, z] = L(u, v); S.full.box(x, (g0 + g1) / 2, z, 0.07, g1 - g0, T * 0.9, r.kind === 'door' ? FACADE : STEEL, wallRot);
      }
      if (r.kind === 'glass') {
        S.glass.quad(at(r.s0, T * 0.5, g0), at(r.s1, T * 0.5, g0), at(r.s1, T * 0.5, g1), at(r.s0, T * 0.5, g1), 0xffffff);
        // a transom bar across the storefront
        if (w.id === 'front') { const [x, z] = L(w.a[0] + t[0] * (r.s0 + r.s1) / 2 + n[0] * T * 0.5, w.a[1] + t[1] * (r.s0 + r.s1) / 2 + n[1] * T * 0.5); S.full.box(x, 2.6, z, r.s1 - r.s0, 0.07, T * 0.9, STEEL, wallRot); }
      }
      // the cut wall: solid to 0.9 m, open at the doors
      if (r.kind !== 'door') { q(S.cut, r.s0, r.s1, 0, 0, 0.9, outOf(r.s0), -1); q(S.cut, ends[0], ends[1], T, FL, 0.9, INSIDE, 1); }
    }
    // the wall's top (full: under the roof edge, the parapet band rises to 5.4 m on the front and on the courtyard
    // wall, which carries the lot board high, clear of the accessible stalls' sign posts in front of it (as the owner's
    // lot photo has the sign high on the dark end unit), and to 4.7 m on the south; cut: a capped top edge at 0.9 m)
    const band = w.id === 'front' || w.id === 'north' ? UNIT.band : w.id === 'party' ? TOP : TOP + 0.4;
    if (band > TOP) {
      q(S.full, 0, len, 0, TOP, band, FACADE, -1); q(S.full, 0, len, T, TOP, band, FACADE, 1); S.full.quadTo(at(0, 0, band), at(len, 0, band), at(len, T, band), at(0, T, band), UP, 0x1c1b1c);
      // (2026-12-08, the building shortened) the band's end over the party line closed, facing west, so the new end
      // reads finished above the neighbour's lower parapet (north: its a end; south: its b end)
      const se = w.id === 'north' ? 0 : w.id === 'south' ? len : -1;
      const seTop = band;   // (2026-12-09, the mirror: the storefront's raised parapet is at the south wall's east end now)
      if (se >= 0) { const f = se === 0 ? -1 : 1; S.full.quadTo(at(se, 0, TOP), at(se, T, TOP), at(se, T, seTop), at(se, 0, seTop), [tl0[0] * f, 0, tl0[1] * f], w.id === 'south' ? STORE_C : FACADE); }
    }
    // (2026-12-08, the storefront) the raised parapet over the storefront and the patio's west end (from u 16.5), the
    // lettering's wall: charcoal, capped, its east end closed
    // (2026-12-09, the mirror) over the storefront at the wall's east end and the patio's east end: from the corner (s 0)
    // to u 15.5, both its ends closed (west over the patio, east over the front's lower band at the corner)
    if (w.id === 'south') {
      const sP = sU(15.5), y0 = band, y1 = STORE_PARAPET;
      q(S.full, 0, sP, 0, y0, y1, STORE_C, -1); q(S.full, 0, sP, T, y0, y1, STORE_C, 1);
      S.full.quadTo(at(0, 0, y1), at(sP, 0, y1), at(sP, T, y1), at(0, T, y1), UP, 0x1c1b1c);
      S.full.quadTo(at(sP, 0, y0), at(sP, T, y0), at(sP, T, y1), at(sP, 0, y1), [tl0[0], 0, tl0[1]], STORE_C);
      S.full.quadTo(at(0, 0, y0), at(0, T, y0), at(0, T, y1), at(0, 0, y1), [-tl0[0], 0, -tl0[1]], STORE_C);
      // a slim cap flashing along its top edge, a shade lighter, so the parapet's line reads against the sky
      q(S.full, 0, sP, -0.02, y1 - 0.12, y1, 0x3a3632, -1);
    }
    // the stone-veneer wainscot on the outer faces (the owner's front and lot photos: ledgestone in tans and browns
    // under the glazing and the black wall, to about 1.1 m on the front): one textured quad per 3.5 m or less, 3 cm proud
    // (2026-11-23: it was laid stone by stone, about 4k triangles; the atlas's ledgestone strip reads the same)
    if (w.id !== 'party') for (const r of runs) {
      if (r.kind === 'door') continue;
      const top = w.id === 'front' || isStore(r.s0) ? 1.1 : r.kind === 'solid' ? 0.9 : glassY[0];
      const n0 = Math.max(1, Math.ceil((r.s1 - r.s0) / 3.5)), V = ATLAS.veneer, vt = V.v0 + (V.v1 - V.v0) * Math.min(1, top / 1.1);
      for (let k = 0; k < n0; k++) {
        const s0 = r.s0 + ((r.s1 - r.s0) * k) / n0, s1 = r.s0 + ((r.s1 - r.s0) * (k + 1)) / n0, uw = V.u0 + (V.u1 - V.u0) * Math.min(1, (s1 - s0) / 3.5);
        // bottom-left, bottom-right, top-right, top-left as seen from outside (-n)
        let A = at(s0, -0.03, 0), B = at(s1, -0.03, 0);
        const ex = B[0] - A[0], ez = B[2] - A[2];
        if (ex * nl[1] - ez * nl[0] > 0) [A, B] = [B, A];
        signs.uvQuad(A, B, [B[0], top, B[2]], [A[0], top, A[2]], { u0: V.u0, v0: V.v0, u1: uw, v1: vt });
      }
    }
    // the doors' dark-wood surround (the owner's photo of the old front door: a glass door in a wood frame on the black
    // wall), since 2026-12-08 round the main door and the back door
    for (const d of doors) {
      if (d.id !== 'main' && d.id !== 'back') continue;
      q(paint, d.s0 - 0.14, d.s0, -0.035, FL, doorY + 0.14, 0x5a3424, -1); q(paint, d.s1, d.s1 + 0.14, -0.035, FL, doorY + 0.14, 0x5a3424, -1);
      q(paint, d.s0 - 0.14, d.s1 + 0.14, -0.035, doorY, doorY + 0.14, 0x5a3424, -1);
    }
    for (const r of runs) if (r.kind !== 'door') S.cut.quadTo(at(r.s0, 0, 0.9), at(r.s1, 0, 0.9), at(r.s1, T, 0.9), at(r.s0, T, 0.9), UP, 0x3a3550);
    // colliders: the wall as a thick segment on its centreline, gaps at the doors (a locked door closes its gap)
    const cline = (s0: number, s1: number, tag: string) => { const a = L(w.a[0] + t[0] * s0 + n[0] * T / 2, w.a[1] + t[1] * s0 + n[1] * T / 2), b = L(w.a[0] + t[0] * s1 + n[0] * T / 2, w.a[1] + t[1] * s1 + n[1] * T / 2); return seg(a[0], a[1], b[0], b[1], T, tag, true); };
    for (const r of runs) {
      if (r.kind === 'door') {
        const c = cline(r.s0, r.s1, 'door'); c.dyn = true; closedOnly.push(c);
        const sc = (r.s0 + r.s1) / 2, centre: P2 = [w.a[0] + t[0] * sc + n[0] * T / 2, w.a[1] + t[1] * sc + n[1] * T / 2];
        doorSpecs.push({ id: (r.id ?? 'patio') as DoorId, centre, t, n, s0: r.s0, s1: r.s1, at: (s: number, off: number, y: number) => at(s, off, y), rot: wallRot, collider: c });
        continue;
      }
      col.push(cline(Math.max(0, r.s0 - 0.01), Math.min(len, r.s1 + 0.01), r.kind === 'glass' ? 'glass' : 'wall'));
    }
    // the board on the courtyard wall, facing the lot and your stall: the name, the tagline and an arrow to the
    // entrance (owner, 2026-11-30: getting out of the car faced this wall, blank). Left to right for someone in the lot
    // is u rising, and s runs the other way along this wall.
    if (w.id === 'north') {
      const sAt = (u: number) => (u - w.a[0]) / t[0], sl = sAt(LOT_SIGN.u0), sr = sAt(LOT_SIGN.u1);
      const y0 = LOT_SIGN.y0, y1 = y0 + (LOT_SIGN.u1 - LOT_SIGN.u0) / LOT_SIGN_ASPECT;
      // The sign rises a metre above the roof. Back it with a stepped parapet and
      // continue the bronze cap over the entrance. Keep everything in the wall batch
      // so the overhead cutaway also takes the canopy and cabinet off.
      const trim = (a: number, b: number, off: number, depth: number, y: number, h: number, tint: number) => {
        const [x, , z] = at((a + b) / 2, off, y);
        S.full.box(x, y, z, Math.abs(b - a), h, depth, tint, wallRot);
      };
      trim(sr - 0.54, sl + 0.54, 0.12, 0.26, (TOP + y1 + 0.36) / 2, y1 + 0.36 - TOP, VV_SHUT ? 0x17151a : 0x3f3730);
      trim(sr - 0.64, sl + 0.64, 0.09, 0.4, y1 + 0.37, 0.115, VV_SHUT ? 0xb08a4a : 0xad7647);
      trim(sr - 0.1, sl + 0.1, -0.086, 0.16, (y0 + y1) / 2, y1 - y0 + 0.2, VV_SHUT ? 0x1a181e : 0x5c4635);
      wordN.uvQuad(at(sl, -0.18, y0), at(sr, -0.18, y0), at(sr, -0.18, y1), at(sl, -0.18, y1), WORD_UV.lot);
      for (const u of [10.05, 24.82, 26.2]) {
        for (let i = 0; i < 5; i++) {
          const s = sAt(u + i * 0.22);
          trim(s - 0.061, s + 0.061, -0.073, 0.14, 2.53, 3.08, VV_SHUT ? (i % 2 ? 0x201e25 : 0x2b2932) : i % 2 ? 0x875338 : 0xa06a43);
        }
      }
      const d = doors.find((opening) => opening.id === 'back');
      if (d) {
        const a = d.s0 - 1.15, b = d.s1 + 0.32;
        trim(a, b, -0.67, 1.36, 3.18, 0.24, VV_SHUT ? 0x17151a : 0x483b32);
        trim(a, b, -1.36, 0.035, 3.21, 0.06, VV_SHUT ? 0xb08a4a : 0xc68c54);
        S.full.emit = [0, 0, 2];
        trim(a + 0.12, b - 0.12, -1.32, 0.09, 3.045, 0.045, 0xffe6bd);
        S.full.emit = null;
        const [x, , z] = at((d.s0 + d.s1) / 2, -0.84, 3);
        kit.light({ x, y: 3, z, ch: 0, i: 24, reach: 7, down: 1.4 });
      }
    }
    // (2026-12-29) blacked out: black mirror glass over the whole face with the club's light behind it, dark stone below, between and
    // over it, and a second pane inside each doorway, so a door that lets a guest through shows only the light
    if (VV_SHUT && w.id !== 'party') {
      const mir = kit.get('mirror-' + w.id, m.mirror, { glow: false, ao: false }), dark = kit.get('club-stone', m.darkStone, { uv: 1, ao: false }), V = ATLAS.veneer, OUT = 0.1, Y0 = 0.42, Y1 = 3.42;
      const face = (b: Batch, s0: number, s1: number, off: number, y0: number, y1: number, uv: (a: number, y: number) => P2, hex?: number) => {
        let a = s0, c = s1; const A = at(a, off, 0), B = at(c, off, 0);
        if ((B[0] - A[0]) * nl[1] - (B[2] - A[2]) * nl[0] > 0) [a, c] = [c, a];
        const p = at(a, off, y0), q1 = at(c, off, y0), q2 = at(c, off, y1), q3 = at(a, off, y1), lo = uv(a, y0), hi = uv(c, y1);
        b.uvQuad(p, q1, q2, q3, { u0: lo[0], v0: lo[1], u1: hi[0], v1: hi[1] }, hex);
      };
      const metres = (a: number, y: number): P2 => [a, y];
      const gaps = runs.filter((r) => r.kind === 'door'), sOf = (u: number) => (u - w.a[0]) / t[0], board = w.id === 'north' ? [sOf(LOT_SIGN.u0), sOf(LOT_SIGN.u1)].sort((p, q1) => p - q1) : [1e9, 1e9];   // (the lot's board stands clear of the stone)
      let c0 = 0; const panes: P2[] = [];
      for (const d of gaps) { panes.push([c0, d.s0]); c0 = d.s1; } panes.push([c0, len]);
      for (const [a, b] of panes) if (b - a > 0.05) face(mir, a, b, -OUT, Y0, Y1, metres);
      for (const d of gaps) { face(mir, d.s0, d.s1, -OUT, doorY, Y1, metres); face(mir, d.s0 - 0.9, d.s1 + 0.9, T + 0.16, FL, doorY + 0.5, metres); for (const s0 of [d.s0 - 0.03, d.s1 + 0.03]) { const [x, , z] = at(s0, T / 2 + 0.04, 0); S.full.box(x, (FL + doorY) / 2, z, 0.05, doorY - FL + 0.1, T + 0.26, 0x100f13, wallRot); } }
      const stone = (s0: number, s1: number, out: number, y0: number, y1: number, tint: number) => {      // a block of ledgestone, its face from the atlas
        const [x, , z] = at((s0 + s1) / 2, -out / 2, 0); S.full.box(x, (y0 + y1) / 2, z, s1 - s0, y1 - y0, out, tint, wallRot);
        const n1 = Math.max(1, Math.round((s1 - s0) / 3.5)), n2 = Math.max(1, Math.round((y1 - y0) / 1.1));
        for (let i = 0; i < n1; i++) for (let k = 0; k < n2; k++) {
          const a = s0 + ((s1 - s0) * i) / n1, b = s0 + ((s1 - s0) * (i + 1)) / n1, w1 = (V.u1 - V.u0) * Math.min(1, (b - a) / 3.5), o = V.u0 + (V.u1 - V.u0 - w1) * ((i * 0.37 + k * 0.61 + s0 * 0.13) % 1), ya = y0 + ((y1 - y0) * k) / n2, yb = y0 + ((y1 - y0) * (k + 1)) / n2;
          face(dark, a, b, -out - 0.012, ya, yb, (q1, y) => [q1 === a ? o : o + w1, V.v0 + (V.v1 - V.v0) * (y === ya ? 0 : Math.min(1, (yb - ya) / 1.1))], 0xffffff);
        }
      };
      for (const [a, b] of panes) {
        if (b - a < 0.05) continue;
        stone(a, b, 0.17, 0, Y0, 0x1a181e);
        const nC = Math.max(1, Math.round((b - a) / 4.4));                 // the columns: one at each end of a pane and every 4.4 m between
        for (let k = 0; k <= nC; k++) { const w0 = 0.42, x = a + 0.02 + ((b - a - w0 - 0.04) * k) / nC; if (b - a > 1.2) stone(x, x + w0, 0.24, 0, x + w0 > board[0] && x < board[1] ? 2.12 : Y1 + 0.12, 0x1a181e); }
      }
      for (const d of gaps) if (d.id === 'main' || d.id === 'back') {      // round the big doors: a black frame, a line of gold down each side and over them, rough stone outside it
        const c = (d.s0 + d.s1) / 2, W2 = d.id === 'back' ? 1.05 : GRAND_W + 0.01, bar = (b: Batch, s0: number, s1: number, y0: number, y1: number, o0: number, o1: number, hex: number) => { const [x, , z] = at((s0 + s1) / 2, -(o0 + o1) / 2, 0); b.box(x, (y0 + y1) / 2, z, s1 - s0, y1 - y0, o1 - o0, hex, wallRot); };
        for (const e of [-1, 1]) { const x0 = c + e * W2, x1 = x0 + e * 0.12, [p0, p1] = e < 0 ? [x1, x0] : [x0, x1]; if (p0 < 0.02 || p1 > len - 0.02) continue; bar(S.full, p0, p1, 0, FL + GRAND_H + 0.16, 0.1, 0.4, 0x121015); bar(neon, (p0 + p1) / 2 - 0.016, (p0 + p1) / 2 + 0.016, FL + 0.04, FL + GRAND_H, 0.4, 0.412, 0xffb45a); const q0 = e < 0 ? p0 - 0.5 : p1, q2 = q0 + 0.5; if (q0 > 0.02 && q2 < len - 0.02) stone(q0, q2, 0.34, 0, Y1 + 0.1, 0x1a181e); }
        bar(S.full, c - W2, c + W2, FL + GRAND_H, FL + GRAND_H + 0.16, 0.1, 0.4, 0x121015); bar(neon, c - W2 - 0.04, c + W2 + 0.04, FL + GRAND_H + 0.05, FL + GRAND_H + 0.075, 0.4, 0.412, 0xffb45a);
        const [gx, , gz] = at(c, -1.1, 0); kit.light({ x: gx, y: 2.2, z: gz, ch: w.id === 'north' ? 1 : 0, i: 9, reach: 5, down: 1.2 });
      }
      for (const [a, b] of board[0] < len ? [[0, board[0] - 0.15], [board[1] + 0.15, len]] : [[0, len]]) { const [x, , z] = at((a + b) / 2, -0.11, 0); S.full.box(x, Y1 + 0.07, z, b - a, 0.14, 0.22, 0x1d1b21, wallRot); S.full.box(x, Y1 - 0.015, z, b - a, 0.025, 0.235, 0xb08a4a, wallRot); }
    }
    const outN: P2 = [-n[0], -n[1]];
    walls[w.id] = { full: [], cut: [], out: outN, mid };
  }

  // wall packs on our unit's courtyard wall and at the front's corners, lighting the walk round to the door
  for (const [u, v, f] of [[12, 16.75, [0, 1]], [24, 16.6, [0, 1]], [28.5, 16.55, [0, 1]]] as [number, number, P2][]) {
    if (!VV_SHUT) fbox(lamps, u - 0.2, u + 0.2, v - 0.05, v + 0.12, 3.5, 3.75, 0x2a2833);     // (shut: gold lanterns instead, with the patio's)
    light(u + f[0] * 0.6, v + f[1] * 0.6, 3.4, VV_SHUT ? 26 : 60, 1, 16, 1.6);
  }
  yield;
  // the roof over our unit and the ceiling under it (both hidden in the overhead view)
  // Both roofs have the same material and casting rules. Keep the neighbours
  // first in the draw so the overhead cut can omit only our unit.
  const hostRoofCorners = restRoof.vertices;
  restRoof.cap(ring(room.outer), TOP, 0x8f8c86);
  // (VV pass 4, 2026-12-07) the roof's underside, a face for the sun's map only: three.js draws a one-sided mesh's back
  // faces into a shadow map, so the up-facing cap above never reached it, and at HD and Ultra the sun (the moon after
  // dark) lit the room's floor through the roof (the bar and the pool tables at noon), with long dark stripes where the
  // walls did cast; what comes in through the south windows is real and stays. Facing down, 5 cm under
  // the roof (above the ceiling, behind the parapet, back-facing from above): never seen, in the roof's own call
  restRoof.plane(room.outer, [], (u, v) => P3(u, v, TOP - 0.05), [0, -1, 0], 0x8f8c86);
  // the ceiling: a suspended acoustic-tile ceiling, as a strip-mall unit has, in a pale violet-grey on a dark T-bar grid
  // (2 x 4 ft tiles), with square supply diffusers. S1 shipped it as one cap in near-black paint, which read as a room
  // open to a black sky at noon and at night. The tiles are subdivided so the baked interior light reads on them, and
  // carry a little interior glow of their own (the bounce off the floor and the bar's lights; dark when closed)
  {
    const DOWN = [0, -1, 0];
    // S4's repair: the tiles' own glow 0.55 to 0.32 of the room's channel, which rises after dark: at 0.55 the ceiling
    // was the brightest thing in the night frames, flat from end to end, and the pendants and screens didn't read; the
    // tiles a shade deeper too
    // S4's second repair (the art review: the ceiling was still the brightest, largest flat surface in every inside
    // frame, a pink-lilac plane over the top third): its own glow 0.32 to 0.12, the tiles a neutral dark grey with
    // only a trace of violet (0x736e80 to 0x4c4a52), and mats.ts's interior material darker and less lit by the sky's
    // environment, so the pendants, the LED strip and the screens are the brightest things inside
    ceiling.emit = [0, 0, 0.12];
    ceiling.plane(room.inner, [], (u, v) => P3(u, v, CEIL), DOWN, 0x4c4a52, 1.4);
    ceiling.emit = null;
    /** where the line u = c (axis 0) or v = c (axis 1) crosses the inner ring: the other coordinate's range */
    const span = (axis: 0 | 1, c: number): [number, number] | null => {
      let lo = Infinity, hi = -Infinity;
      const R = room.inner;
      for (let i = 0; i < R.length; i++) {
        const a = R[i], b = R[(i + 1) % R.length], da = a[axis] - c, db = b[axis] - c;
        if ((da < 0) === (db < 0) || da === db) continue;
        const t = da / (da - db), o = a[1 - axis] + (b[1 - axis] - a[1 - axis]) * t;
        lo = Math.min(lo, o); hi = Math.max(hi, o);
      }
      return lo < hi ? [lo, hi] : null;
    };
    const gy = CEIL - 0.006, GRID = 0x2c2836, W = 0.022;
    const strip = (u0: number, v0: number, u1: number, v1: number, y: number, hex: number) => ceiling.quadTo(P3(u0, v0, y), P3(u1, v0, y), P3(u1, v1, y), P3(u0, v1, y), DOWN, hex);
    for (let u = 1.2; u < UNIT.u1; u += 1.2) { const r = span(0, u); if (r) strip(u - W, r[0], u + W, r[1], gy, GRID); }
    for (let v = 0.9; v < 16.4; v += 0.6) { const r = span(1, v); if (r) strip(r[0], v - W, r[1], v + W, gy, GRID); }
    // supply diffusers: a pale square with a darker louvred centre, in a run down the room and over the bar
    for (const [u, v] of [[6.0, 4.5], [12.0, 4.5], [18.0, 4.5], [24.0, 4.5], [28.4, 9.0], [8.4, 11.7], [15.6, 11.7], [22.8, 11.7]] as P2[]) {
      strip(u - 0.3, v - 0.3, u + 0.3, v + 0.3, gy - 0.004, 0x8a8890);
      for (let k = 0; k < 3; k++) { const d = 0.22 - k * 0.07; strip(u - d, v - d, u + d, v + d, gy - 0.008 - k * 0.004, k % 2 ? 0x76747c : 0x2e2c34); }
    }
    // warm string lights under the ceiling (2026-12-01, the phone tour: on an upright phone the ceiling was the top two
    // fifths of the screen, and nothing was in it): three runs down the room, hung every 5.75 m and sagging between, a
    // small warm bulb every 0.7 m, as the patio's (the owner's patio photos). Unlit glass in the neon batch, so they go
    // off with the bar; no baked light of their own (the room's light is as S4 left it). Clear of the pendants' cords
    // (v 4.6, 6.9 and 8.6) and above every screen's top edge as seen from the floor.
    // (HD and Ultra: a six-part wire, hangers, each bulb a little glass drop; Low: a three-part wire and each bulb two
    // crossed quads, 36 triangles a span, for Low's venue budget: lod.ts)
    {
      const Y = CEIL - 0.3, SAG = 0.27, SPAN = 5.15, BULB = 0xffc56e, WIRE = 0x0d0d0f;
      for (const v of [2.9, 7.75, 12.8]) for (let k0 = 0; k0 < 4; k0++) {   // (2026-12-08) 5.15 m spans to the bar's front, the third run clear of the new high-tops' cords
        const u0 = 8.0 + k0 * SPAN;
        const at = (t: number): [number, number, number] => [u0 + SPAN * t, v, Y - SAG * 4 * t * (1 - t)];
        for (let k = 0; k < 6; k++) ftube(steelHi, at(k / 6), at((k + 1) / 6), 0.006, 3, WIRE);
        for (const u of k0 === 3 ? [u0, u0 + SPAN] : [u0]) fcyl(steelHi, u, v, Y, 0.012, 0.012, CEIL - Y, 4, WIRE, false);   // the hangers
        for (let k = 1; k < 8; k++) {
          const [u, w, y] = at(k / 8);
          fcyl(neonHi, u, w, y - 0.08, 0.006, 0.033, 0.042, 4, BULB, false); fcyl(neonHi, u, w, y - 0.038, 0.033, 0.011, 0.038, 4, BULB, false);
        }
        for (let k = 0; k < 3; k++) ftube(steelLo, at(k / 3), at((k + 1) / 3), 0.008, 3, WIRE);
        // (owner, 2026-12-09, the phone shot: "small yellow rectangles floating in the room") Low's bulbs were two crossed
        // flat 6.8 x 9 cm quads, which on a phone read as yellow cards hanging in the air; each is now a round-shouldered
        // globe silhouette in each plane (a hexagon, wider at its shoulder than at its neck), 6 cm across, 6 triangles a
        // plane (40 more triangles a span at Low, 480 in all)
        for (let k = 1; k < 6; k++) {
          const [u, w, y] = at(k / 6), c = P3(u, w, y - 0.05);
          for (const [ex, ez] of [[1, 0], [0, 1]]) {
            const pt = (a: number, h: number) => [c[0] + ex * a, c[1] + h, c[2] + ez * a];
            const top = pt(0, 0.04), tr = pt(0.016, 0.03), r = pt(0.03, -0.005), br = pt(0.018, -0.032), bl = pt(-0.018, -0.032), l = pt(-0.03, -0.005), tl = pt(-0.016, 0.03), bot = pt(0, -0.04);
            neonLo.quad(tl, l, r, tr, BULB); neonLo.quad(l, bl, br, r, BULB); neonLo.tri(tl, tr, top, BULB); neonLo.tri(bl, bot, br, BULB);
          }
        }
      }
    }
  }
  yield;
  // the floor: polished concrete on the 0.15 m slab, the chalk centre circle in front of the big screen (on the
  // standing floor in front of the bar since 2026-12-08)
  floor.cap(ring(room.inner), FL, 0xffffff);
  for (let k = 0; k < 48; k++) {
    const a0 = (k / 48) * Math.PI * 2, a1 = ((k + 1) / 48) * Math.PI * 2, c: P2 = [23.25, 6.4];
    for (const [r0, r1] of [[1.62, 1.72], [0.1, 0.18]]) {
      const p = (a: number, r: number): [number, number, number] => [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, FL + 0.004];
      fquad(marks, [p(a0, r0), p(a0, r1), p(a1, r1), p(a1, r0)], HEX.chalk);
    }
  }
  fquad(marks, [[21.5, 6.35, FL + 0.004], [25.0, 6.35, FL + 0.004], [25.0, 6.45, FL + 0.004], [21.5, 6.45, FL + 0.004]], HEX.chalk);
  // the oche line at v 13.38
  fquad(marks, [[DARTS.u0, 13.36, FL + 0.004], [DARTS.u1, 13.36, FL + 0.004], [DARTS.u1, 13.41, FL + 0.004], [DARTS.u0, 13.41, FL + 0.004]], HEX.chalk);

  // ---------------------------------------------------------------- the bar
  // (owner, 2026-12-08: "make the bar appear on the left side going vertical") across the west end, from the north wall
  // to the flap at v 4.2, the back bar on the party wall behind it (layout.ts BAR)
  {
    const top = 1.07 + FL;
    fbox(oak, BAR.edge, BAR.top, BAR.v0, BAR.v1, top - 0.06, top, OAK);                     // the oak top, 11.7 m
    fbox(paint, BAR.edge + 0.12, BAR.top - 0.05, BAR.v0, BAR.v1 - 0.05, FL, top - 0.06, VIOLET);  // the die
    fbox(oak, BAR.edge + 0.12, BAR.lane, BAR.v0, BAR.v0 + 0.15, FL, top, OAK);              // the return at the flap
    fbox(neon, BAR.edge + 0.02, BAR.edge + 0.05, BAR.v0 + 0.1, BAR.v1 - 0.1, top - 0.1, top - 0.08, HEX.lime);   // the LED strip
    ftube(steel, [BAR.edge - 0.12, BAR.v0 + 0.2, 0.33], [BAR.edge - 0.12, BAR.v1 - 0.2, 0.33], 0.025, 6, 0xb08d57);   // brass foot rail
    for (let v = BAR.v0 + 0.6; v < BAR.v1; v += 2.0) ftube(steel, [BAR.edge - 0.12, v, FL], [BAR.edge - 0.12, v, 0.33], 0.015, 4, 0xb08d57);
    for (let v = BAR.v0 + 0.5; v < BAR.v1; v += 1.6) light(BAR.edge - 0.1, v, top - 0.1, 3, 2, 4);
    // the back bar: cabinets, a counter, two shelves of plain bottles, the tap wall (plain coloured handles, no marks);
    // the shelves and their bottles stop either side of the big screen over its middle
    fbox(oak, BAR.lane, BAR.back, BAR.backV0, BAR.v1, FL, 0.95 + FL, OAK);
    fbox(oak, BAR.lane - 0.02, BAR.back, BAR.backV0, BAR.v1, 0.95 + FL, 1.0 + FL, OAK);
    const SH: [number, number][] = [[BAR.backV0 + 0.3, BIG.v0 - 0.15], [BIG.v1 + 0.15, BAR.v1 - 0.3]];
    for (const y of [1.55, 2.0]) for (const [a, b] of SH) fbox(paint, BAR.back - 0.28, BAR.back, a, b, y, y + 0.03, 0x3a3328);
    const bottle = [0x4b6b3a, 0x7a4a22, 0xb8b0a0, 0x2d4a6a, 0x8a2a2a, 0x6a5a2a];
    // (2026-12-01, the phone tour: they read as coloured sticks) a wider body and a thin neck on every bottle (the
    // neck four-sided, 8 triangles); at HD and Ultra a tapered shoulder and a cap as well
    const capC = [0xd8d2c0, 0x1a1a1c, 0xb08d57];
    for (const y of [1.0 + FL, 1.58, 2.03]) for (let v = BAR.backV0 + 0.4, k = 0; v < BAR.v1 - 0.4; v += 0.16, k++) if ((k * 7) % 5 !== 0) {
      if (y > 1.5 && v > BIG.v0 - 0.2 && v < BIG.v1 + 0.2) continue;
      const h = 0.2 + (k % 3) * 0.035, r = 0.04 + ((k * 3) % 4) * 0.004, bu = BAR.back - 0.13;
      fcyl(paint, bu, v, y, r, r * 0.92, h, 6, bottle[k % 6], false);
      fcyl(paintHi, bu, v, y + h, r * 0.92, 0.014, 0.045, 6, bottle[k % 6], false);
      fcyl(paint, bu, v, y + h, 0.015, 0.013, 0.115, 4, bottle[k % 6], false);
      fcyl(paintHi, bu, v, y + h + 0.115, 0.016, 0.016, 0.014, 4, capC[k % 3]);
    }
    fbox(steel, BAR.top + 0.04, BAR.top + 0.1, 6.5, 12.5, top + 0.15, top + 0.22, 0x9aa0a2);    // the tap rail
    for (let v = 6.7, k = 0; v < 12.4; v += 0.32, k++) { fcyl(steel, BAR.top + 0.07, v, top + 0.22, 0.012, 0.012, 0.1, 4, 0x9aa0a2, false); fbox(paint, BAR.top + 0.05, BAR.top + 0.09, v - 0.02, v + 0.02, top + 0.32, top + 0.52, [HEX.coral, HEX.lime, HEX.chalk, 0x3a7ad8, 0xe0a030][k % 5]); }
    light(BAR.lane - 0.2, (BIG.v0 + BIG.v1) / 2, 1.6, 8, 2, 7);
    // the staff flap's waist-high swing gate, closed across the gap at the counter's south end
    fbox(oak, BAR.edge - 0.04, BAR.edge + 0.04, BAR.flap[0] + 0.02, BAR.flap[1] - 0.02, FL + 0.15, FL + 1.0, OAK);
    // 9 stools, every 1.05 m from the north end
    for (const v of BAR_STOOLS_V) stool(BAR.edge - 0.45, v, 1, 0);
    // the four bar screens on the party wall beside the big screen (in the screens batch below)
  }
  function stool(u: number, v: number, du: number, dv: number, seatHex = 0x1d1b22, sb: Batch = steel) {
    fcyl(sb, u, v, FL, 0.2, 0.18, 0.03, 10, STEEL);
    fcyl(sb, u, v, FL + 0.03, 0.025, 0.025, 0.72, 5, STEEL, false);
    const [x, z] = L(u, v);
    stoolTread(sb, x, FL, z, F.yawFromFrame(du, dv), STEEL);
    fcyl(vinyl, u, v, 0.86, 0.19, 0.19, 0.07, 10, seatHex);
  }

  // ---------------------------------------------------------------- booths, high-tops, window rails
  for (let b = 0; b < BOOTHS; b++) {
    const u0 = BOOTH_US[b], v0 = 0.75, v1 = 2.35;
    for (const [s0, s1, back] of [[u0 + 0.08, u0 + 0.62, u0], [u0 + 1.53, u0 + 2.07, u0 + 2.03]] as [number, number, number][]) {
      // A low tread under the table for the short-legged figures. Same batch as the kickboard.
      const front = s0 < u0 + 1 ? s1 + 0.01 : s0 - 0.37;
      fbox(paint, front, front + 0.36, v0 + 0.05, v1 - 0.05, FL, FL + FOOTREST, 0x2a2238);
      fbox(vinyl, s0, s1, v0 + 0.05, v1 - 0.05, FL, 0.62, HEX.coral);                          // the seat
      fbox(vinyl, back, back + 0.12, v0, v1, FL, 1.25, 0xe85a3c);                             // the backrest
      fbox(paint, s0, s1, v0 + 0.05, v1 - 0.05, FL, FL + 0.1, 0x2a2238);
    }
    fbox(oak, u0 + 0.72, u0 + 1.43, v0 + 0.15, v1 - 0.1, 0.9, 0.95, OAK);                    // the table across the booth
    fcyl(steel, u0 + 1.075, (v0 + v1) / 2, FL, 0.04, 0.04, 0.75, 6, STEEL, false);
    light(u0 + 1.075, 1.55, 2.3, 4, 2, 5);
    fcyl(paint, u0 + 1.075, 1.55, 2.25, 0.16, 0.08, 0.18, 8, 0x1e1b3a);                        // a dark shade, lit underneath
    fcyl(lamps, u0 + 1.075, 1.55, 2.24, 0.15, 0.15, 0.012, 8, 0xffffff);
    ftube(steel, [u0 + 1.075, 1.55, 2.43], [u0 + 1.075, 1.55, CEIL], 0.006, 3, 0x111111);
  }
  yield;
  for (const [cu, cv] of HIGHTOPS) {
    fcyl(oak, cu, cv, 1.12, 0.38, 0.38, 0.05, 14, OAK);
    fcyl(steel, cu, cv, FL, 0.04, 0.04, 0.97, 6, STEEL, false);
    fcyl(steel, cu, cv, FL, 0.25, 0.22, 0.03, 10, STEEL);
    for (const [du, dv] of [[0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]]) stool(cu + du, cv + dv, -du, -dv, 0x2a2238);
    fcyl(paint, cu, cv, 2.55, 0.2, 0.08, 0.2, 10, 0x1e1b3a);
    fcyl(lamps, cu, cv, 2.54, 0.19, 0.19, 0.012, 10, 0xffffff);
    ftube(steel, [cu, cv, 2.75], [cu, cv, CEIL], 0.006, 3, 0x111111);
    light(cu, cv, 2.5, 9, 2, 6, 1.2);
  }
  for (const [v0, v1] of [[2.5, 6.3], [10.0, 15.0]]) {
    const r: P2[] = [[frontU(v0, 0), v0], [frontU(v1, 0), v1], [frontU(v1, 0.3), v1], [frontU(v0, 0.3), v0]];
    oak.cap(ring(r), 1.1 + FL, OAK); oak.cap(ring(r), 1.06 + FL, OAK, [], true); oak.walls(ring(r), 1.06 + FL, 1.1 + FL, 0xc49a6a);
  }
  for (const v of RAIL_V) stool(frontU(v, 0.6), v, FN[0], FN[1]);

  // ---------------------------------------------------------------- pool tables (their own meshes: Ultra's pool spots)
  const pool: BarVenue['pool'] = [];
  POOL_TABLES.forEach(([cu, cv], i) => {
    const tb = new Batch(1.4), lb = new Batch(1.4);
    const fb = (b: Batch, u0: number, u1: number, v0: number, v1: number, y0: number, y1: number, hex: number) => { const [x, z] = L((u0 + u1) / 2, (v0 + v1) / 2); b.box(x, (y0 + y1) / 2, z, u1 - u0, y1 - y0, v1 - v0, hex, rot); };
    const fcylB = (b: Batch, u: number, v: number, y0: number, r0: number, r1: number, h: number, segs: number, hex: number) => { const [x, z] = L(u, v); b.cyl(x, y0, z, r0, r1, h, segs, hex, true); };
    // the body and apron, the night-violet bed, and the oak rails round it (their tops at 0.92 m). S2b: the playing
    // bed between the cushions' noses is the plan's 0.99 m x 1.98 m (engine/sim/pool.ts plays on it): the cloth under
    // the cushions runs to +-0.54 x +-1.035, the rails from there to the apron's edge (the same boxes as S1's, moved)
    fb(tb, cu - 0.62, cu + 0.62, cv - 1.12, cv + 1.12, 0.62, 0.84, 0x5a3b22);              // the apron
    fb(tb, cu - 0.54, cu + 0.54, cv - 1.035, cv + 1.035, 0.84, 0.875, 0x2c2470);            // the night-violet cloth
    for (const [a, b2, c, d] of [[-0.62, -0.54, -1.12, 1.12], [0.54, 0.62, -1.12, 1.12], [-0.54, 0.54, -1.12, -1.035], [-0.54, 0.54, 1.035, 1.12]]) fb(tb, cu + a, cu + b2, cv + c, cv + d, 0.84, 0.92, 0x6b4428);
    // the cushions: cloth-covered rubber from the bed's edge to the rails, broken at the six pockets
    const CUSH = 0x3a3190, cw = 0.045, gap = 0.1, HW = 0.495, HL = 0.99;
    for (const s2 of [-1, 1]) {
      const u0 = s2 < 0 ? cu - HW - cw : cu + HW, u1 = u0 + cw;
      fb(tb, u0, u1, cv - HL + gap, cv - gap * 0.75, 0.875, 0.905, CUSH);
      fb(tb, u0, u1, cv + gap * 0.75, cv + HL - gap, 0.875, 0.905, CUSH);
      const v0 = s2 < 0 ? cv - HL - cw : cv + HL;
      fb(tb, cu - HW + gap, cu + HW - gap, v0, v0 + cw, 0.875, 0.905, CUSH);
    }
    // the six pockets: a black mouth through the rail's top at each corner and each side's middle, centred on the
    // pockets the physics uses (the bed's corners and the long sides' middles), a little outward
    for (const [du, dv] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [-1, 0], [1, 0]]) {
      const pu = cu + du * (HW + (dv ? 0.014 : 0.03)), pv = cv + dv * (HL + 0.014);
      fcylB(tb, pu, pv, 0.79, 0.06, 0.06, 0.134, 10, 0x070707);
    }
    // the diamond sights on the rails' tops (mother-of-pearl dots), three a half-side along the long rails, three a
    // short end
    for (const s2 of [-1, 1]) {
      for (const t of [-0.75, -0.5, -0.25, 0.25, 0.5, 0.75]) fb(tb, cu + s2 * 0.58 - 0.012, cu + s2 * 0.58 + 0.012, cv + t * 0.99 - 0.012, cv + t * 0.99 + 0.012, 0.92, 0.923, 0xe8e2d4);
      for (const t of [-0.25, 0, 0.25]) fb(tb, cu + t * 0.99 - 0.012, cu + t * 0.99 + 0.012, cv + s2 * 1.0775 - 0.012, cv + s2 * 1.0775 + 0.012, 0.92, 0.923, 0xe8e2d4);
    }
    for (const [du, dv] of [[-0.48, -0.95], [0.48, -0.95], [-0.48, 0.95], [0.48, 0.95]]) fb(tb, cu + du - 0.08, cu + du + 0.08, cv + dv - 0.08, cv + dv + 0.08, FL, 0.62, 0x3b2616);
    // the lamp over it: a long shade on two cords, lit underneath
    fb(tb, cu - 0.22, cu + 0.22, cv - 0.8, cv + 0.8, 2.08, 2.2, 0x1e1b3a);
    tb.tube(P3(cu, cv - 0.6, 2.2), P3(cu, cv - 0.6, CEIL), 0.006, 3, 0x111111); tb.tube(P3(cu, cv + 0.6, 2.2), P3(cu, cv + 0.6, CEIL), 0.006, 3, 0x111111);
    fb(lb, cu - 0.2, cu + 0.2, cv - 0.78, cv + 0.78, 2.06, 2.08, 0xffffff);
    const table = tb.mesh(m.cloth, `pool-${i + 1}-table`, { cast: true }), lamp = lb.mesh(m.lamp, `pool-${i + 1}-light`, { cast: true });
    table.userData.cast = true; lamp.userData.cast = true;
    pool.push({ table, light: lamp, at: [cu, cv], batch: tb });
    meshes.push(table, lamp);
    light(cu, cv, 2.0, 14, 2, 6, 1.6);
  });
  yield;
  // ---------------------------------------------------------------- darts, shuffleboard, jukebox, water, host stand
  fbox(oak, DARTS.u0, DARTS.u1, 15.75, 16.15, FL, FL + 2.3, OAK);                                  // the dart surround
  for (const u of DART_BOARDS) {
    // the board's face 1 cm proud of its black backboard (S1 had the face inside the backboard's box, so the darts
    // zone showed three black rectangles)
    fpanel(signs, u, 15.69, 1.73 + FL, 0.46, 0.46, [0, -1], ATLAS.dartboard);
    fbox(paint, u - 0.38, u + 0.38, 15.7, 15.75, 1.1 + FL, 2.25 + FL, 0x111111);
    fbox(paint, u + 0.42, u + 0.72, 15.72, 15.75, 1.4 + FL, 2.0 + FL, 0x22282a);                // a chalk scoreboard: its slate,
    fpanel(signs, u + 0.57, 15.715, 1.7 + FL, 0.3, 0.6, [0, -1], ATLAS.score);                    // and the chalked scores on it
    light(u, 15.2, 2.4, 5, 2, 4, 1.4);
  }
  // the shuffleboard, 22 ft: S2b's bed is the plan's 6.7 m x 0.51 m (engine/sim/shuffle.ts slides on it, x = u - 3.2),
  // between two low side rails; the lines: the far foul line 1.83 m from the end, then zones 1, 2 and 3 at 1.3, 0.9
  // and 0.5 m from it (the throwing end was at u 3.2, the far end at u 9.9; since 2026-12-08 3 m west, sbU, clear of
  // the main door)
  fbox(oak, sbU(3.2), sbU(9.9), 1.15, 1.75, FL, 0.95, 0x8a5a36);
  fbox(oak, sbU(3.2), sbU(9.9), 1.195, 1.705, 0.95, 0.97, 0xe8d0a6);
  fbox(oak, sbU(3.2), sbU(9.9), 1.15, 1.195, 0.95, 1.0, 0x6b4428); fbox(oak, sbU(3.2), sbU(9.9), 1.705, 1.75, 0.95, 1.0, 0x6b4428);
  // S2b's repair: the lines 4 cm wide and light (cream on the oak; the foul line a bright red), and the zone numbers 1,
  // 2 and 3 painted in the middle of each zone, upright for the thrower, in the same markings batch (no new call): each
  // numeral is a few 2.2 cm strokes, 18 cm tall and 11 cm wide
  for (const u0 of [8.07, 8.6, 9.0, 9.4]) { const u = sbU(u0); fbox(marks, u - 0.02, u + 0.02, 1.2, 1.7, 0.972, 0.974, u0 === 8.07 ? 0xe0343a : 0xf1e6cc); }
  {
    // the thrower looks along +u; looking along a local direction (dx, dz) with y up, their right is (-dz, dx), so the
    // numerals' x runs along +v when that's +v (the same sign as games.ts's `side`)
    const fu = F.dirToLocal(1, 0), fv = F.dirToLocal(0, 1), side = Math.sign(fu[0] * fv[1] - fu[1] * fv[0]) || 1;
    const H = 0.18, Wd = 0.11, S = 0.022, y0 = 0.972, y1 = 0.9745;
    // the seven strokes in the numeral's own frame (x to the thrower's right, y away from them): [x0, x1, y0, y1]
    const SEG: Record<string, [number, number, number, number]> = {
      a: [-Wd / 2, Wd / 2, H / 2 - S, H / 2], g: [-Wd / 2, Wd / 2, -S / 2, S / 2], d: [-Wd / 2, Wd / 2, -H / 2, -H / 2 + S],
      b: [Wd / 2 - S, Wd / 2, 0, H / 2], c: [Wd / 2 - S, Wd / 2, -H / 2, 0], f: [-Wd / 2, -Wd / 2 + S, 0, H / 2], e: [-Wd / 2, -Wd / 2 + S, -H / 2, 0],
    };
    const DIGIT: Record<number, string> = { 1: 'bc', 2: 'abged', 3: 'abgcd' };
    // the zones' middles along the bed (u), zone 3 from its line to the end
    for (const [n, uc] of [[1, sbU(8.8)], [2, sbU(9.2)], [3, sbU(9.62)]] as [number, number][]) {
      for (const k of DIGIT[n]) { const [x0, x1, yy0, yy1] = SEG[k]; fbox(marks, uc + yy0, uc + yy1, 1.45 + side * x0, 1.45 + side * x1, y0, y1, 0xf1e6cc); }
    }
  }
  yield;
  fbox(paint, JUKEBOX[0] - 0.35, JUKEBOX[0] + 0.35, 0.7, 1.2, FL, FL + 1.45, 0x2a2238);          // the jukebox
  fbox(neon, JUKEBOX[0] - 0.3, JUKEBOX[0] + 0.3, 1.2, 1.22, FL + 0.6, FL + 1.3, HEX.coral);
  light(JUKEBOX[0], 1.6, 1.2, 3, 2, 4);
  // the water station (2026-12-01, the phone tour: two pale blocks): a dark cabinet with a steel top and a drip tray, a
  // dispenser of water on it (a pale blue jug on a steel base, a tap) and a stack of cups; (2026-12-08) moved from the
  // restrooms' corner to the north wall by the bar's north end (layout.ts WATER), the same pieces shifted
  const wu = WATER[0] - 29.3, wv = WATER[1] - 11.4;
  fbox(paint, wu + 29.0, wu + 29.6, wv + 11.2, wv + 11.6, FL, FL + 0.9, 0x1c1b1d);
  fbox(steel, 28.98, wu + 29.62, wv + 11.18, wv + 11.6, FL + 0.9, FL + 0.95, 0x9aa0a6);
  fbox(steelHi, wu + 29.12, wu + 29.34, wv + 11.22, wv + 11.34, FL + 0.95, FL + 0.965, 0x55585c);                  // the drip tray
  fbox(steel, wu + 29.12, wu + 29.34, wv + 11.4, wv + 11.58, FL + 0.95, FL + 1.05, 0x8a8f95);                       // the dispenser's base
  fcyl(paintHi, wu + 29.23, wv + 11.49, FL + 1.05, 0.085, 0.085, 0.3, 8, 0x8fc4e6); fcyl(steelHi, wu + 29.23, wv + 11.49, FL + 1.35, 0.09, 0.07, 0.03, 8, 0x8a8f95);
  fbox(paintLo, wu + 29.15, wu + 29.31, wv + 11.41, wv + 11.57, FL + 1.05, FL + 1.36, 0x8fc4e6);
  fbox(steelHi, wu + 29.215, wu + 29.245, wv + 11.33, wv + 11.4, FL + 1.08, FL + 1.1, 0x55585c);                    // the tap
  for (let k = 0; k < 2; k++) fcyl(paintHi, wu + 29.46 + k * 0.08, wv + 11.3, FL + 0.95, 0.03, 0.036, 0.11 + k * 0.03, 6, 0xf1efe7);   // cups
  fbox(paintLo, wu + 29.43, wu + 29.57, wv + 11.26, wv + 11.34, FL + 0.95, FL + 1.07, 0xf1efe7);
  // the host stand: a black podium with an oak top that overhangs it and a cream rule round its face, a small brass
  // lamp on it (2026-12-01: it was one block of oak in the middle of the way in)
  {
    const H = HOST_STAND, cu = (H.u0 + H.u1) / 2, cv = (H.v0 + H.v1) / 2;
    fbox(paint, H.u0 + 0.04, H.u1 - 0.04, H.v0 + 0.04, H.v1 - 0.04, FL, FL + 1.06, 0x1c1b1d);
    fbox(oak, H.u0 - 0.03, H.u1 + 0.03, H.v0 - 0.03, H.v1 + 0.03, FL + 1.06, FL + 1.11, OAK);
    fbox(paint, H.u0 + 0.02, H.u0 + 0.045, H.v0 + 0.08, H.v1 - 0.08, FL + 0.82, FL + 0.84, 0xf3e9d2);   // the cream rule on the face toward the door
    fbox(paint, H.u0 + 0.02, H.u0 + 0.045, H.v0 + 0.08, H.v1 - 0.08, FL + 0.2, FL + 0.22, 0xf3e9d2);
    fcyl(steelHi, cu + 0.12, cv - 0.1, FL + 1.11, 0.045, 0.03, 0.02, 8, 0x8a6a2e);
    fcyl(steelHi, cu + 0.12, cv - 0.1, FL + 1.13, 0.008, 0.008, 0.2, 4, 0x8a6a2e, false);
    fcyl(lampsHi, cu + 0.12, cv - 0.1, FL + 1.3, 0.035, 0.07, 0.09, 8, 0xffe2b0);
    fbox(lampsLo, cu + 0.09, cu + 0.15, cv - 0.13, cv - 0.07, FL + 1.11, FL + 1.3, 0xffc56e);
    light(cu + 0.12, cv - 0.1, FL + 1.3, 3, 2, 3);
  }

  // ---------------------------------------------------------------- the staff nook and the pass (2026-12-08)
  // (owner, 2026-12-08: "Shorten the building") the restrooms and the kitchen went with the building's west 6 m. A
  // partition closes the bartenders' lane's south end; south of it, between the bar and the south wall, a staff nook:
  // the pass's stainless shelf on the partition (plates come up there), heat lamps, a ticket rail and a bell; the
  // chalkboard and our V & V neon on the party wall over it
  {
    const P0 = BAR.part[0];                                                                    // the partition's south face
    fbox(paint, BAR.edge, UNIT.partyFace, BAR.part[0], BAR.part[1], FL, CEIL, 0x3a3456);       // the partition
    fbox(paint, 28.1, 29.5, P0 - 0.25, P0, FL, FL + 0.9, 0x1c1b1d);                            // a cabinet under the pass
    fbox(steel, 28.05, 29.55, P0 - 0.3, P0, FL + 1.05, FL + 1.1, 0xc8ccd0);                    // the pass's stainless shelf
    fbox(steel, 28.1, 29.5, P0 - 0.3, P0 - 0.25, FL + 0.9, FL + 1.05, 0x9aa0a6);
    for (const u of [28.35, 28.8, 29.25]) fbox(lamps, u - 0.12, u + 0.12, P0 - 0.25, P0 - 0.05, 2.15, 2.2, 0x2a2833);   // heat lamps
    fbox(steel, 28.1, 29.5, P0 - 0.03, P0, 2.0, 2.03, 0x9aa0a6);                               // the ticket rail
    fcyl(steel, 29.45, P0 - 0.18, FL + 1.1, 0.04, 0.02, 0.05, 6, 0xb08d57);                    // the bell
    light(28.8, P0 - 0.7, 1.9, 6, 2, 5);
    // the scarves over the high-tops on the north wall, the chalkboard, the house rules
    fpanel(signs, 19.2, 16.11, 2.75, 4.5, 0.6, [0, -1], ATLAS.scarves);
    fpanel(signs, UNIT.partyFace - 0.03, 1.95, 1.95, 1.9, 1.33, [-1, 0], ATLAS.chalkboard);
    fpanel(signs, 13.3, 16.17, 1.85, 1.05, 0.41, [0, -1], ATLAS.rules);
    // our neon "V & V" over the chalkboard, on the party wall facing the room (-u). A viewer facing +u has +v on their
    // right, so the glyphs' x (left to right for the viewer) runs along +v about the board's centre; the two Vs in
    // coral, the ampersand in lime, one tube each (the glyphs as S1's repair drew them, 0.8 the size)
    const nu = UNIT.partyFace - 0.04, ny = 2.95, NX = 29.06, NV = 1.95, K = 0.8;
    const seg3 = (a: P2, b: P2, hex: number) => ftube(neon, [nu, NV + (a[0] - NX) * K, ny + a[1] * K], [nu, NV + (b[0] - NX) * K, ny + b[1] * K], 0.018, 4, hex);
    const stroke = (pts: P2[], hex: number) => { for (let i = 1; i < pts.length; i++) seg3(pts[i - 1], pts[i], hex); };
    for (const x of [27.75, 29.75]) stroke([[x, 0.3], [x + 0.31, -0.3], [x + 0.62, 0.3]], HEX.coral);
    stroke([[29.4, -0.3], [28.9, 0.1], [28.87, 0.22], [28.95, 0.3], [29.08, 0.3], [29.16, 0.2], [29.1, 0.08], [28.78, -0.08], [28.74, -0.2], [28.84, -0.3], [29.02, -0.3], [29.2, -0.2], [29.38, 0.0]], HEX.lime);
    light(UNIT.partyFace - 0.7, NV, 2.9, 5, 2, 5);
  }
  yield;
  // the exit signs over the three doors (lit whenever the bar is dark too)
  {
    fpanel(exit, (MAIN_DOOR.u0 + MAIN_DOOR.u1) / 2, 0.5, 2.75, 0.42, 0.19, [0, 1], ATLAS.exit);
    fpanel(exit, (PATIO.door[0] + PATIO.door[1]) / 2, 0.55, 2.75, 0.42, 0.19, [0, 1], ATLAS.exit);
    const bu = (BACK_DOOR.u0 + BACK_DOOR.u1) / 2;
    fpanel(exit, bu, northWallV(bu) - UNIT.wallT - 0.27, 2.75, 0.42, 0.19, [0, -1], ATLAS.exit);
  }

  // ---------------------------------------------------------------- the screens (12): a still SIMULATED test card
  const card: UV = { u0: 0, v0: 0, u1: 1, v1: 1 };
  for (const s of SCREENS) {
    const back: P2 = [s.at[0] - s.face[0] * 0.06, s.at[1] - s.face[1] * 0.06];
    fpanel(screens, s.at[0], s.at[1], s.y, s.w, s.h, s.face, card);
    const [x, z] = L(back[0], back[1]);
    paint.box(x, s.y, z, s.face[0] ? 0.08 : s.w + 0.06, s.h + 0.06, s.face[0] ? s.w + 0.06 : 0.08, 0x0b0b0e, rot);
    light(s.at[0] + s.face[0] * 0.6, s.at[1] + s.face[1] * 0.6, s.y, s.id === 'big' ? 12 : 3, 2, s.id === 'big' ? 9 : 4);
  }
  fbox(neon, UNIT.partyFace - 0.08, UNIT.partyFace - 0.04, BIG.v0 + 0.35, BIG.v1 - 0.35, 1.45, 1.55, HEX.lime);   // the score ticker under the big screen

  // ---------------------------------------------------------------- the patio (the owner's patio-night photos)
  // Vega & Vinnie's patio, as the owner's three night photos show it: a stained concrete floor, a dark textured ceiling
  // on black steel posts and beams, warm Edison-bulb string lights in swags, black horizontal-slat planter walls topped
  // with shrubs (lit from below after dark), round butcher-block tables on black pedestals with black mesh bistro chairs,
  // a tall butcher-block high-top with four black stools, two pyramid glass-tube flame heaters on wood-topped black
  // planter pedestals and a stainless mushroom heater. Sized to the owner's rule (layout.ts PATIO: u 2-27, 140 m2)
  const PV1 = 0.0;
  // (2026-11-23) the patio's steel, wood and floor, drawn at every mode but kept out of the shadow maps at HD and Ultra (the patio is
  // under its own ceiling, so the sun never sees it; Ultra's sun map had no room for it): built apart, then added to
  // the steel batch's Low and HD/Ultra parts both (lod.ts)
  const pSteel = new Batch(steel.uvScale); pSteel.ao = steel.ao;
  const pWood = new Batch(patioWood.uvScale), pConc = new Batch(concrete.uvScale); pWood.ao = patioWood.ao; pConc.ao = concrete.ao;
  yield;
  {
    const U0 = PATIO.out.u0, U1 = PATIO.out.u1, V0 = PATIO.out.v0, wallV = southWallV, [G0, G1] = PATIO.gate;
    const pr: P2[] = [[U0, V0], [U1, V0], [U1, wallV(U1)], [U0, wallV(U0)]];
    // the stained concrete floor, subdivided to 1 m so the bulbs' baked light reads on it
    // (vv-look r3, the art review: it read as beige square tiles) a darker brown-grey stain mottled per metre (vertex
    // colours), the concrete map spread 4x (its score joints 4 m apart, its grain a soft mottle), not the walks' 1 m grid
    {
      // (VV pass 4: the patio was the darkest place in the venue at every hour, at noon as dark as at night on both
      // looks, and after dark its floor about half the photos' value under the same bulbs) the stain a step lighter,
      // still the brown-grey of the photos: 0x524a44 to 0x605750, its warm mottle 0x665648 to 0x776452 (about 1.4x)
      const st = new Batch(16); st.ao = false; const base = new THREE.Color(0x605750), cw = new THREE.Color(0x776452), cc = new THREE.Color();
      const nz = (u: number, v: number) => 0.5 + 0.25 * Math.sin(u * 1.7 + v * 2.3) + 0.15 * Math.sin(u * 0.53 - v * 3.1 + 1.3) + 0.1 * Math.sin(u * 4.1 + 0.7);
      const NU = Math.ceil(U1 - U0), NV = 6;
      const at = (i: number, j: number): [number, number, number, number, number] => {
        const u = U0 + ((U1 - U0) * i) / NU, v = V0 + ((wallV(u) - V0) * j) / NV, [x, z] = L(u, v), k = nz(u, v);
        cc.copy(base).lerp(cw, k).multiplyScalar(0.8 + 0.35 * k); return [x, z, cc.r, cc.g, cc.b];
      };
      for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
        const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
        // wound to face up whichever way the frame turns
        const ax2 = q[1][0] - q[0][0], az2 = q[1][1] - q[0][1], bx2 = q[3][0] - q[0][0], bz2 = q[3][1] - q[0][1], up = az2 * bx2 - ax2 * bz2 > 0;
        for (const k of up ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { const [x, z, r, g, b] = q[k]; st.vert(x, FL, z, 0, 1, 0, r, g, b, x / 16, z / 16); }
      }
      pConc.add(st);
    }
    if (VV_SHUT) {                                                         // polished black stone in 1.2 m slabs, brass between them
      const slab = kit.get('patio-slab', m.slab, { ao: false }), nU = Math.round((U1 - U0) / 1.2), nV = 5;
      for (let i = 0; i < nU; i++) for (let j = 0; j < nV; j++) {
        const u0 = U0 + ((U1 - U0) * i) / nU + 0.012, u1 = U0 + ((U1 - U0) * (i + 1)) / nU - 0.012, pv = (u: number, k: number) => V0 + ((wallV(u) - V0) * k) / nV, h = ((i * 7 + j * 13) % 5) * 0.0022;
        slab.quadTo(P3(u0, pv(u0, j) + 0.012, FL + 0.012), P3(u1, pv(u1, j) + 0.012, FL + 0.012), P3(u1, pv(u1, j + 1) - 0.012, FL + 0.012), P3(u0, pv(u0, j + 1) - 0.012, FL + 0.012), [0, 1, 0], new THREE.Color(0.018 + h, 0.017 + h, 0.022 + h).getHex());
      }
      fquad(pConc, [[U0, V0, FL + 0.006], [U1, V0, FL + 0.006], [U1, wallV(U1), FL + 0.006], [U0, wallV(U0), FL + 0.006]], 0x8a6a36);
    }
    pConc.walls(ring(pr), 0, FL, VV_SHUT ? 0x1b1a1f : 0x5a544c);
    // the fence line: steel posts and a top rail at 1.1 m (the collider), wrapped outside by the slat planter walls
    // (2026-12-08, two doors) the south run opens at the gate (PATIO.gate), in line with the main door: a gap in the
    // rail and the slat planter wall, steel gateposts either side
        const fenceRuns: [P2, P2][] = [[[U0, wallV(U0)], [U0, V0]], [[U0, V0], [G0, V0]], [[G1, V0], [U1, V0]], [[U1, V0], [U1, wallV(U1)]]];
    for (const gu of [G0, G1]) fbox(pSteel, gu - 0.05, gu + 0.05, V0 - 0.5, V0 + 0.05, FL, FL + PATIO.fenceH + 0.05, STEEL);
    // (2026-12-08, the doors' follow-up) the gate itself: two low glass-and-steel leaves (the doors' leaves at 1.0 m) that
    // slide apart along the fence while the bar is open and someone is near, and close the gap when it shuts. Its
    // collider holds only while the bar is closed, as the doors' do (main.ts locks every door, the gate among them)
    {
      const [ga, gb] = [L(G0, V0), L(G1, V0)];
      const gc = seg(ga[0], ga[1], gb[0], gb[1], PATIO.fenceT, 'door', false); gc.dyn = true; closedOnly.push(gc);
      const [glx, glz] = F.dirToLocal(1, 0);
      doorSpecs.push({ id: 'gate', centre: [(G0 + G1) / 2, V0], t: [1, 0], n: [0, 1], s0: 0, s1: G1 - G0, at: (s: number, off: number, y: number) => P3(G0 + s, V0 + off, y), rot: Math.atan2(-glz, glx), collider: gc });
    }
    // a concrete ramp out of the gate, from the patio's 0.15 m slab down to the ground over 0.9 m
    fquad(pConc, [[G0, V0, FL], [G1, V0, FL], [G1, V0 - 0.9, 0.01], [G0, V0 - 0.9, 0.01]], 0xc8c3b8);
    const velvet = kit.get('patio-velvet', m.cloth);
    const PH = 2.95, POSTS = [0, 1, 2, 3, 4].map((i) => U0 + ((U1 - U0) * i) / 4);   // (2026-12-08) five posts over the shorter patio
    for (const [a, b] of fenceRuns) {
      ftube(pSteel, [a[0], a[1], FL + PATIO.fenceH], [b[0], b[1], FL + PATIO.fenceH], 0.03, 5, STEEL);
      col.push(seg(...L(a[0], a[1]), ...L(b[0], b[1]), PATIO.fenceT, 'fence', false));
      // the slat planter wall outside the line: a black box 0.38 m deep, 0.95 m tall, horizontal slats on its face,
      // shrubs in it rising to about 1.9 m (clipped level with the rail since 2026-12-08)
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]), tu = (b[0] - a[0]) / len, tv = (b[1] - a[1]) / len;
      const nu = tv, nv = -tu;                                                   // outward (away from the patio)
      const sgn = ((a[0] + b[0]) / 2 - (U0 + U1) / 2) * nu + ((a[1] + b[1]) / 2 + 2.7) * nv > 0 ? 1 : -1, ou = nu * sgn, ov = nv * sgn;   // (outward from the patio's middle; (14, -2.7) until the mirror)
      const off = (t: number, d: number, y: number): [number, number, number] => [a[0] + tu * t + ou * d, a[1] + tv * t + ov * d, y];
      const box4 = (t0: number, t1: number, d0: number, d1: number, y0: number, y1: number, hex: number, b: Batch = paint) => {
        const c = off((t0 + t1) / 2, (d0 + d1) / 2, 0); const [x, z] = L(c[0], c[1]);
        const [lx, lz] = F.dirToLocal(tu, tv); b.box(x, (y0 + y1) / 2, z, t1 - t0, y1 - y0, d1 - d0, hex, Math.atan2(-lz, lx));
      };
      // (2026-11-23, the art review: the slats barely read) a near-black backing set 4 cm behind charcoal slats with
      // dark gaps between them, on both faces
      box4(0, len, 0.1, 0.4, 0, 0.95, 0x0b0b0c);
      // (HD and Ultra seven slats a face, both faces; Low four broader ones on the outer face)
      for (let y = 0.06; y < 0.92; y += 0.125) { box4(0.02, len - 0.02, 0.4, 0.46, y, y + 0.085, 0x3a3a40, paintHi); box4(0.02, len - 0.02, 0.04, 0.1, y, y + 0.085, 0x34343a, paintHi); }
      for (let y = 0.08; y < 0.92; y += 0.22) box4(0.02, len - 0.02, 0.4, 0.46, y, y + 0.14, 0x3a3a40, paintLo);
      box4(0, len, 0.04, 0.46, 0.94, 0.98, 0x26262a);
      // the shrubs on top (the 2026-11-23 art review: the old single domes read as flat lime blobs): at HD and Ultra
      // leafy clusters, six small dark-olive balls of leaves of varied size and height round a core, their upper
      // rings a lighter yellow-green (the uplit tips in the photos), one cluster every 0.6 m; at Low one larger clump a
      // metre. Warm uplights under them every 1.5 m (baked), so after dark they glow from below as in the photos
      // (vv-look r3, the art review: still bright lime faceted blobs) at HD and Ultra olive leafy shrubs of crossed and
      // leaning leaf sprays (leaves.ts), taller, as the photos' (to about 2.2 m), lit warm from below by the uplights
      // (owner, 2026-12-08: "remove the bushes at the patio or make it leveled surface as the guard rails") the shrubs
      // clipped to a flat-topped hedge level with the guard rail (FL + 1.1 m): a box of dark leaf green on the wall's
      // top, its top face a shade lighter (HD and Ultra), at every mode in the plants' batch
      box4(0.03, len - 0.03, 0.06, 0.44, 0.97, FL + PATIO.fenceH, VV_SHUT ? 0x16241a : 0x34502a, plants);
      box4(0.05, len - 0.05, 0.08, 0.42, FL + PATIO.fenceH - 0.01, FL + PATIO.fenceH + 0.005, VV_SHUT ? 0x1e3022 : 0x46663a, plantsHi);
      for (let t = 0.75; t < len - 0.3; t += 1.5) { const [pu, pv] = off(t, 0.7, 0); light(pu, pv, 0.9, 0.38, 0, 1.6); }
    }
    // black steel posts and beams, the dark textured ceiling on them
    for (const u of POSTS) { fbox(pSteel, u - 0.07, u + 0.07, V0 - 0.07, V0 + 0.07, FL, PH, STEEL); fbox(pSteel, u - 0.05, u + 0.05, V0, wallV(u) - 0.02, PH - 0.22, PH, STEEL); }
    fbox(pSteel, U0 - 0.05, U1 + 0.05, V0 - 0.07, V0 + 0.07, PH - 0.26, PH, STEEL);
    // (owner, 2026-12-08: "the circled patio should be on same side as the sign is on by the street / freeway side")
    // the covered front patio's dark wood pergola moved here, over the patio by the freeway, in place of the solid
    // ceiling (VV pass 4's planes): wood rafters from the wall to the beam every 0.6 m and three purlins along u on
    // them, open between, so the tables read from above and from the lot, and the sun falls through in stripes
    {
      const WOOD = 0x2a221c;
      for (let u = U0 + 0.05; u <= U1 - 0.04; u += 0.6) fbox(pSteel, u - 0.04, u + 0.04, V0 - 0.15, wallV(u) - 0.02, PH, PH + 0.16, WOOD);
      for (const t of [0.2, 0.5, 0.8]) { const v = V0 + (wallV((U0 + U1) / 2) - V0) * t; fbox(pSteel, U0 - 0.1, U1 + 0.1, v - 0.035, v + 0.035, PH + 0.16, PH + 0.23, WOOD); }
      // a wood ledger on the wall that the rafters hang from
      fbox(pSteel, U0 - 0.05, U1 + 0.05, wallV(U0) - 0.1, wallV(U0) - 0.02, PH - 0.05, PH + 0.18, WOOD);
    }
    // (2026-12-08, the storefront) the gate's long banner is gone: the storefront's lettering over the main door
    // replaces it (the pylon by the freeway still names the bar at the gate)
    if (VV_SHUT) {
      for (const u of POSTS) for (const e of u === POSTS[0] ? [1] : u === POSTS[4] ? [-1] : [-1, 1]) for (let k = 0; k < 8; k++) {        // a sheer curtain drawn back to the post
        const reach = (y: number) => (y > 1.35 ? 0.16 + 0.62 * Math.pow((y - 1.35) / 1.4, 1.5) : 0.16 + 0.2 * Math.pow((1.35 - y) / 1.1, 0.8)), at0 = (y: number): number => 0.08 + reach(y) * k / 8, Y = [FL + 0.03, 0.6, 1.0, 1.35, 1.8, 2.3, PH - 0.27];
        for (let i = 0; i < Y.length - 1; i++) { const a = u + e * at0(Y[i]), b = u + e * at0(Y[i + 1]), wa = reach(Y[i]) / 8 + 0.004, wb = reach(Y[i + 1]) / 8 + 0.004, vv = V0 + 0.13 + (k % 2) * 0.025; for (const f of [-1, 1]) velvet.quadTo(P3(a, vv, Y[i]), P3(a + e * wa, vv, Y[i]), P3(b + e * wb, vv, Y[i + 1]), P3(b, vv, Y[i + 1]), (() => { const [x, z] = F.dirToLocal(0, f); return [x, 0, z]; })(), k % 2 ? 0x9a9388 : 0xb3aca1); }
        if (k === 0) fbox(pSteel, u + e * 0.1 - 0.02, u + e * 0.1 + 0.16 * e, V0 + 0.1, V0 + 0.22, 1.31, 1.37, 0xb08a4a);
      }
      fbox(neon, U0, U1, V0 - 0.095, V0 - 0.07, PH - 0.05, PH - 0.02, 0xf2f4ff);      // a clear line along the pergola's edge
      for (const [a, b] of [[U0 + 0.1, G0 - 0.1], [G1 + 0.1, U1 - 0.1]]) if (b > a) fbox(neon, a, b, V0 - 0.475, V0 - 0.46, 0.05, 0.075, 0xffb45a);
    }
    // the Edison-bulb string lights: swags along the outer beam, across the patio from the wall to the beam at every
    // post, and two runs down its length, sagging between their ends (warm amber bulbs in the neon batch)
    // (HD and Ultra: every swag, each bulb a socket and a glass bulb; Low: the outer beam's and the two long runs' swags
    // only, a coarser wire and each bulb two crossed quads; the baked light is the same at every mode)
    // (vv-look r3, the art review: the bulbs read as trapezoid lanterns) a round Edison globe under each socket: three
    // rings of five sides, 6.4 cm across (HD and Ultra)
    const globe = (u: number, v: number, yTop: number) => {
      const R = [0.008, 0.026, 0.032, 0.022, 0.004], Y = [0, 0.012, 0.034, 0.058, 0.068];
      for (let i = 0; i < 4; i++) fcyl(neonHi, u, v, yTop - Y[i + 1], R[i + 1], R[i], Y[i + 1] - Y[i], 5, i === 0 ? 0xffc870 : 0xffb24a, false);
    };
    const swag = (a: [number, number, number], b: [number, number, number], n: number, sag: number, low: boolean) => {
      const at = (t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t - sag * 4 * t * (1 - t)];
      for (let k = 0; k < 8; k++) ftube(steelHi, at(k / 8), at((k + 1) / 8), 0.005, 3, 0x111111);
      for (let k = 1; k < n; k++) { const [u, v, y] = at(k / n); fcyl(steelHi, u, v, y - 0.035, 0.012, 0.012, 0.035, 4, 0x111111, false); globe(u, v, y - 0.035); }
      if (low) {
        for (let k = 0; k < 4; k++) ftube(steelLo, at(k / 4), at((k + 1) / 4), 0.007, 3, 0x111111);
        for (let k = 1; k < n; k++) {
          const [u, v, y] = at(k / n), c = P3(u, v, y - 0.075);
          for (const [dx, dz] of [[0.03, 0], [0, 0.03]]) neonLo.quad([c[0] - dx, c[1] - 0.04, c[2] - dz], [c[0] + dx, c[1] - 0.04, c[2] + dz], [c[0] + dx, c[1] + 0.04, c[2] + dz], [c[0] - dx, c[1] + 0.04, c[2] - dz], 0xffb24a);
        }
      }
      for (const t of [0.25, 0.75]) { const [u, v, y] = at(t); light(u, v, y - 0.2, 3.2, 0, 5, 0.6); }
    };
    const TOPY = PH - 0.12;
    // (owner, 2026-12-29: "Make the t[o]p lights fancier", then "The lights should just be white / clear, they should be longer and not dangling
    // or have only 1 dangling") while the place is shut: long lines of clear white light flat under the rafters, crossing at angles down the
    // whole patio, and one piece that hangs, a fall of long glass rods over the walk in the middle
    if (VV_SHUT) {
      const BR = 0xb08a4a, WHITE = 0xf2f4ff, y = PH - 0.035, wv = wallV((U0 + U1) / 2) - 0.35, e0 = V0 + 0.4, U = U1 - U0;
      const line = (a: P2, b: P2) => { ftube(neon, [a[0], a[1], y], [b[0], b[1], y], 0.021, 6, WHITE); const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.4)); for (let k = 0; k <= n; k++) { const t = Math.min(0.985, Math.max(0.015, k / n)); fbox(pSteel, a[0] + (b[0] - a[0]) * t - 0.035, a[0] + (b[0] - a[0]) * t + 0.035, a[1] + (b[1] - a[1]) * t - 0.035, a[1] + (b[1] - a[1]) * t + 0.035, y + 0.012, PH, 0x141318); } for (const t of [0.2, 0.5, 0.8]) light(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, y - 0.2, 2.6, 0, 5, 0.6); };
      for (const [a, va, b, vb] of [[0.03, 0.12, 0.47, 0.9], [0.09, 0.9, 0.55, 0.1], [0.3, 0.06, 0.8, 0.94], [0.44, 0.95, 0.9, 0.12], [0.62, 0.05, 0.98, 0.72]]) line([U0 + U * a, e0 + (wv - e0) * va], [U0 + U * b, e0 + (wv - e0) * vb]);
      // the one that hangs: a black plate, 22 clear rods in a spiral, the longest in the middle
      const cu = 21.2, cv = -2.72; fcyl(pSteel, cu, cv, PH - 0.13, 0.36, 0.36, 0.03, 24, 0x141318); fcyl(pSteel, cu, cv, PH - 0.135, 0.365, 0.365, 0.01, 24, BR, false);
      for (let k = 0; k < 22; k++) { const r = 0.068 * Math.sqrt(k + 0.2), q = k * 2.39996, h = 0.74 - r * 1.55 + (k % 3) * 0.05, x = cu + Math.cos(q) * r, v = cv + Math.sin(q) * r; fcyl(k % 2 ? glassPatio : neon, x, v, PH - 0.13 - h, 0.009, 0.012, h, 6, WHITE, true); if (k % 2) fcyl(neon, x, v, PH - 0.13 - h - 0.015, 0.013, 0.013, 0.03, 6, WHITE); }
      light(cu, cv, PH - 0.7, 5, 0, 5, 0.6);
      // (owner: "Make the outside building from parking lot side look like that as well too") long upright bars of the same light on the lot's
      // wall, one each side of every column by the board
      for (const u of [10.7, 12.3, 23.7, 25.4, 27.1, 28.8]) { const w = northWallV(u) + 0.13; fbox(pSteel, u - 0.045, u + 0.045, w - 0.05, w + 0.02, 0.75, 3.2, 0x141318); fbox(neon, u - 0.014, u + 0.014, w + 0.02, w + 0.035, 0.8, 3.15, WHITE); light(u, w + 0.4, 2.0, 5, 1, 5, 1.0); }
      for (const u of POSTS) for (const e of [-1, 1]) fbox(neon, u + e * 0.052, u + e * 0.058, V0 + 0.1, wallV(u) - 0.1, PH - 0.215, PH - 0.2, WHITE);
    } else {
      for (let i = 1; i < POSTS.length; i++) swag([POSTS[i - 1], V0 + 0.08, TOPY], [POSTS[i], V0 + 0.08, TOPY], 9, 0.38, true);
      for (const u of POSTS) swag([u, V0 + 0.1, TOPY], [u, wallV(u) - 0.1, TOPY], 6, 0.3, false);
      for (const v of [-1.6, -3.7]) for (let i = 1; i < POSTS.length; i++) swag([POSTS[i - 1], v, TOPY], [POSTS[i], v, TOPY], 8, 0.32, true);
    }
    // round butcher-block tables on black pedestal bases, four black mesh bistro chairs each (at the seat slots)
    // (HD and Ultra: a perforated steel seat and back, alpha-tested, on four thin legs; Low: a block chair)
    const chair = (su: number, sv: number, fu: number, fv: number) => {
      const CH = 0x1b1b1d;
      const bu = su - fu * 0.2, bv = sv - fv * 0.2;                                           // the back, away from the table
      const [lx, lz] = F.dirToLocal(-fv, fu), br = Math.atan2(-lz, lx);
      fcyl(meshHi, su, sv, 0.55, 0.22, 0.22, 0.025, 10, CH);                                  // the perforated seat
      fcyl(steelHi, su, sv, 0.545, 0.225, 0.225, 0.03, 10, CH, false);                        // its rim
      for (const [du, dv] of [[-0.15, -0.15], [0.15, -0.15], [0.15, 0.15], [-0.15, 0.15]]) ftube(steelHi, [su + du * 1.1, sv + dv * 1.1, FL], [su + du, sv + dv, 0.56], 0.012, 4, CH);
      ftube(steelHi, [bu - fv * 0.18, bv + fu * 0.18, 0.57], [bu - fv * 0.19, bv + fu * 0.19, 1.02], 0.012, 4, CH);
      ftube(steelHi, [bu + fv * 0.18, bv - fu * 0.18, 0.57], [bu + fv * 0.19, bv - fu * 0.19, 1.02], 0.012, 4, CH);
      { const [x, z] = L(bu - fu * 0.01, bv - fv * 0.01); meshHi.box(x, 0.82, z, 0.36, 0.36, 0.008, CH, br); steelHi.box(x, 1.01, z, 0.4, 0.025, 0.025, CH, br); }
      // (bar-people graphics pass 1, 2026-12-01) Low's chair: a seat on four thin legs under its back, as the HD chair
      // stands (it was a solid 42 cm cube under the back, black blocks across the patio on a phone): 52 triangles
      // a chair from 24, 784 more for the patio's 28; the bottoms of the seat and back, never seen, left off
      const noBottom = (_nx: number, _nz: number, ny: number) => (ny < -0.5 ? null : CH);
      { const [x, z] = L(su, sv); paintLo.box(x, 0.545, z, 0.42, 0.04, 0.42, CH, br, noBottom); }
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [x, z] = L(su + (fu * a - fv * b) * 0.165, sv + (fv * a + fu * b) * 0.165); paintLo.cyl(x, FL, z, 0.018, 0.016, 0.525 - FL, 4, CH, false); }
      { const [x, z] = L(bu, bv); paintLo.box(x, 0.8, z, 0.42, 0.44, 0.04, CH, br, noBottom); }
    };
    // (2026-12-29) the lounge: deep club chairs in ivory round the tables by the glass, facing pairs of sofas along the outside, black
    // marble tables on brass stems, each with a flame in it, a sheer curtain drawn back at every post and light under the rails. The
    // seats are where the bistro chairs' were (layout.ts), so guests and players sit as before
    const IVORY = 0x17161b, CUSH = 0x24222a, BRASS = 0xb08a4a, BLACK = 0x141318;
    const plush = (u: number, v: number, w: number, fu: number, fv: number) => {      // a seat w wide for people looking along f; (u, v) is its middle, where they sit
      const su = -fv, sv = fu, [lx, lz] = F.dirToLocal(su, sv), yaw = Math.atan2(-lz, lx);
      const bx = (a: number, b: number, y: number, dx: number, dy: number, dz: number, hex: number, bt: Batch = velvet) => { const [x, z] = L(u + su * a + fu * b, v + sv * a + fv * b); bt.box(x, y, z, dx, dy, dz, hex, yaw); };
      bx(0, -0.06, FL + 0.055, w - 0.1, 0.05, 0.56, BRASS, pSteel); bx(0, -0.08, FL + 0.18, w, 0.2, 0.68, IVORY);
      const n = Math.max(1, Math.round(w / 0.8)), cw = (w - 0.26) / n;
      for (let k = 0; k < n; k++) { const a = -w / 2 + 0.13 + cw * (k + 0.5); bx(a, 0, FL + 0.355, cw - 0.02, 0.15, 0.54, CUSH); bx(a, -0.29, FL + 0.6, cw - 0.03, 0.4, 0.15, CUSH); if (n > 1) bx(a + (k ? 0.18 : -0.18), -0.19, FL + 0.55, 0.26, 0.26, 0.1, k ? 0x5a2f86 : 0x1f6f74); }
      bx(0, -0.4, FL + 0.46, w, 0.66, 0.1, IVORY);
      for (const e of [-1, 1]) bx(e * (w / 2 - 0.065), -0.08, FL + 0.39, 0.13, 0.36, 0.7, IVORY);
    };
    function lounge() {
      PATIO_TABLES.forEach(([u, v], k) => {
        fcyl(pSteel, u, v, FL, 0.2, 0.18, 0.03, 18, BRASS); fcyl(pSteel, u, v, FL + 0.03, 0.035, 0.035, 0.7, 10, BRASS, false);
        fcyl(pSteel, u, v, 0.865, 0.33, 0.33, 0.045, 24, BLACK); fcyl(pSteel, u, v, 0.85, 0.335, 0.335, 0.018, 24, BRASS, false);
        fcyl(pSteel, u, v, 0.91, 0.07, 0.09, 0.04, 12, BRASS); fcyl(neon, u, v, 0.945, 0.035, 0.006, 0.12, 6, 0xffa64a, false); light(u, v, 1.15, 2.6, 0, 3.4);
        if (k < 3) for (const c of PT_CHAIRS) { const l = Math.hypot(c.d[0], c.d[1]); plush(u + c.d[0] * 1.04, v + c.d[1] * 1.04, 0.74, -c.d[0] / l, -c.d[1] / l); }
        else for (const e of [-1, 1]) plush(u, v + e * 0.5, 1.72, 0, -e);
      });
    }
    // (2026-11-23, the art review: the long tables, benches and rail stools read as a corridor, not the photos' cafe)
    // seven round tables in two staggered rows, the four chairs of each on its diagonals turned to face it
    if (VV_SHUT) lounge();
    else for (const [u, v] of PATIO_TABLES) {
      fcyl(pWood, u, v, 0.86, 0.43, 0.43, 0.06, 16, 0xc08a52);                           // the butcher-block top
      fcyl(pWood, u, v, 0.845, 0.41, 0.43, 0.018, 16, 0x8a5a32, false);                   // its darker edge grain
      fcyl(pSteel, u, v, FL, 0.045, 0.045, 0.71, 6, STEEL, false);                        // the pedestal
      fcyl(pSteel, u, v, FL, 0.27, 0.25, 0.035, 14, STEEL);                               // its round base
      for (const c of PT_CHAIRS) { const l = Math.hypot(c.d[0], c.d[1]); chair(u + c.d[0], v + c.d[1], -c.d[0] / l, -c.d[1] / l); }
    }
    // (2026-12-29) the patio's bar, where Run the bar starts: a black stone counter lit from under its lip, bottles on two lit
    // shelves behind it, and BAR over them in gold
    if (VV_SHUT) {
      const { u0, u1, v0, v1, back: [k0, k1] } = PATIO_BAR, top = PATIO_HIGHTOP.top, vm = (v0 + v1) / 2, GOLD = 0xffb45a, bott = [0x4b6b3a, 0x7a4a22, 0xb8b0a0, 0x2d4a6a, 0x8a2a2a, 0xb08a4a];
      fbox(paint, u0 + 0.08, u1, v0 + 0.03, v1 - 0.03, FL, top - 0.06, BLACK); fbox(pSteel, u0, u1, v0, v1, top - 0.06, top, BLACK); fbox(pSteel, u0 - 0.006, u0 + 0.01, v0, v1, top - 0.05, top - 0.03, BRASS);
      fbox(neon, u0 + 0.05, u0 + 0.075, v0 + 0.08, v1 - 0.08, top - 0.1, top - 0.075, GOLD); ftube(pSteel, [u0 + 0.0, v0 + 0.1, FL + 0.2], [u0 + 0.0, v1 - 0.1, FL + 0.2], 0.018, 6, BRASS);
      for (let v = v0 + 0.35; v < v1 - 0.2; v += 0.36) fbox(pSteel, u0 + 0.07, u0 + 0.082, v, v + 0.012, FL + 0.05, top - 0.14, BRASS);
      fbox(paint, k0, k1, v0, v1, FL, FL + 0.95, BLACK); fbox(paint, k1 - 0.04, k1, v0, v1, FL + 0.95, FL + 2.5, 0x0d0c11);
      for (const e of [v0, v1 - 0.05]) fbox(paint, k0, k1, e, e + 0.05, FL + 0.95, FL + 2.5, BLACK);
      for (const [j, y] of [FL + 1.0, FL + 1.42].entries()) {
        fbox(pSteel, k0 + 0.02, k1 - 0.04, v0 + 0.05, v1 - 0.05, y - 0.03, y, BLACK); fbox(neon, k1 - 0.055, k1 - 0.042, v0 + 0.1, v1 - 0.1, y + 0.01, y + 0.03, GOLD);
        for (let k = 0; k < 15; k++) { const v = v0 + 0.2 + k * 0.178, h = 0.15 + ((k * 7 + j * 3) % 4) * 0.02, c = bott[(k * 5 + j * 2) % 6]; fcyl(pSteel, k0 + 0.09, v, y, 0.036, 0.036, h, 7, c, false); fcyl(pSteel, k0 + 0.09, v, y + h, 0.036, 0.013, 0.045, 7, c, false); fcyl(pSteel, k0 + 0.09, v, y + h + 0.045, 0.013, 0.012, 0.07, 5, c); }
      }
      // BAR, in tubes: strokes on a 2 by 4 grid a letter (read by somebody looking west)
      const S = 0.115, base = FL + 1.93, LET: [number, number][][] = [[[0, 0], [0, 4], [1.6, 4], [2, 3.5], [2, 2.6], [1.5, 2.1], [0, 2.1], [1.6, 2.1], [2, 1.6], [2, 0.5], [1.6, 0], [0, 0]], [[0, 0], [1, 4], [2, 0]], [[0, 0], [0, 4], [1.6, 4], [2, 3.5], [2, 2.6], [1.5, 2.1], [0, 2.1], [0.9, 2.1], [2, 0]]];
      LET.forEach((l, n) => { const at = (p: [number, number]): [number, number, number] => [k1 - 0.09, vm - (4.3 - n * 3.3 - p[0]) * S, base + p[1] * S]; for (let i = 1; i < l.length; i++) ftube(neon, at(l[i - 1]), at(l[i]), 0.017, 5, 0xffc46a); if (n === 1) ftube(neon, at([0.45, 1.5]), at([1.55, 1.5]), 0.017, 5, 0xffc46a); });
      for (const [su, sv] of PATIO_HIGHTOP.stools) stool(su, sv, 1, 0, 0x1d1b1e, pSteel);
      light(k0 - 0.1, vm, FL + 1.9, 3.4, 0, 4.2);
    }
    // the high-top: a tall square butcher-block table on a black post and cross foot, four black stools (one a side)
    else {
      const { at: [hu, hv], top } = PATIO_HIGHTOP;
      fbox(pWood, hu - 0.4, hu + 0.4, hv - 0.4, hv + 0.4, top - 0.06, top, 0xc08a52);
      fbox(pWood, hu - 0.4, hu + 0.4, hv - 0.4, hv + 0.4, top - 0.075, top - 0.06, 0x8a5a32);
      fcyl(pSteel, hu, hv, FL, 0.05, 0.05, top - 0.06 - FL, 6, STEEL, false);
      fbox(pSteel, hu - 0.3, hu + 0.3, hv - 0.04, hv + 0.04, FL, FL + 0.05, STEEL); fbox(pSteel, hu - 0.04, hu + 0.04, hv - 0.3, hv + 0.3, FL, FL + 0.05, STEEL);
      for (const [su, sv] of PATIO_HIGHTOP.stools) stool(su, sv, hu - su, hv - sv, 0x1d1b1e, pSteel);
    }
    // the heaters: two pyramid glass-tube flame heaters on wood-topped black planter pedestals, a stainless mushroom one
    // (2026-11-23: the flames in their own batch on HD and Ultra, which flicker; at Low in the lamps' batch, steady, as
    // before the repair, so Low draws no extra call; the mushroom heater's burner is stainless, not a white glow)
    HEATERS.forEach(([u, v], k) => {
      if (k < 2) {
        fbox(paint, u - 0.25, u + 0.25, v - 0.25, v + 0.25, FL, FL + 0.55, 0x161618);                         // the pedestal
        fbox(pWood, u - 0.28, u + 0.28, v - 0.28, v + 0.28, FL + 0.55, FL + 0.6, 0xc08a52);              // its wood top
        const y0 = FL + 0.6, y1 = y0 + 1.45;
        fbox(pSteel, u - 0.2, u + 0.2, v - 0.2, v + 0.2, y0, y0 + 0.12, 0x9aa0a6);
        for (const [du, dv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) ftube(pSteel, [u + du * 0.17, v + dv * 0.17, y0 + 0.12], [u + du * 0.09, v + dv * 0.09, y1], 0.012, 4, 0x9aa0a6);
        fcyl(pSteel, u, v, y1, 0.14, 0.16, 0.05, 4, 0x9aa0a6); fcyl(pSteel, u, v, y1 + 0.05, 0.16, 0.02, 0.1, 4, 0x9aa0a6);
        fcyl(glassPatio, u, v, y0 + 0.12, 0.06, 0.06, 1.3, 8, 0xffffff, false);
        fcyl(flamesHi, u, v, y0 + 0.22, 0.04, 0.012, 1.05, 6, 0xffffff, false);
        fcyl(lampsLo, u, v, y0 + 0.22, 0.04, 0.012, 1.05, 4, 0xff8a40, false);
        light(u, v, y0 + 0.8, 5, 0, 5);
      } else {
        mushroom(pSteel, u, v, 1);
        light(u, v, FL + 1.9, 4, 0, 4);
      }
    });
    // planters along the fence: low black boxes with shrubs
    // (owner, 2026-12-08) their shrubs clipped flat, level with the guard rail
    for (const [u0, u1, v0, v1] of PATIO_PLANTERS) { { if (VV_SHUT) { const pu = (u0 + u1) / 2, pv = (v0 + v1) / 2, pr = Math.min(u1 - u0, v1 - v0) / 2; fbox(pSteel, u0, u1, v0, v1, FL, FL + 0.6, 0x1b1a20); fbox(pSteel, u0 - 0.02, u1 + 0.02, v0 - 0.02, v1 + 0.02, FL + 0.6, FL + 0.63, 0xb08a4a); for (const [a, b, h] of [[0, 0, 0.5], [0.09, 0.05, 0.34], [-0.09, -0.04, 0.38], [0.03, -0.09, 0.28]]) { fcyl(flamesHi, pu + a, pv + b, FL + 0.63, pr * 0.3, 0.01, h, 7, 0xffffff, false); fcyl(neonLo, pu + a, pv + b, FL + 0.63, pr * 0.3, 0.01, h, 5, 0xd2521a, false); } light(pu, pv, FL + 1.3, 3, 0, 5); continue; }
      fbox(paint, u0, u1, v0, v1, FL, FL + 0.55, 0x161618); fbox(plants, u0 + 0.04, u1 - 0.04, v0 + 0.04, v1 - 0.04, FL + 0.55, FL + PATIO.fenceH, 0x3f6232); } }
    // the patio door (the leaves are the door mesh below), its approach kept clear
    void PV1;
  }
  yield;
  steelLo.add(pSteel); steelHi.add(pSteel);
  { const [wLo, wHi] = lod(patioWood), [cLo, cHi] = lod(concrete); wLo.add(pWood); wHi.add(pWood); cLo.add(pConc); cHi.add(pConc); }

  /** a terracotta pot of red-tipped shrub at frame (u, v) */
  const pot = (u: number, v: number, r: number, h: number, seed: number) => {
    fcyl(paint, u, v, FL, r * 0.74, r, h, 10, VV_SHUT ? 0x1b1a20 : 0xc98a5a, false); fcyl(paint, u, v, FL + h, r * 1.04, r * 1.04, 0.07, 10, VV_SHUT ? 0xb08a4a : 0xb97a4c);
    fcyl(paintHi, u, v, FL + h * 0.45, r * 0.9, r * 0.92, 0.04, 10, VV_SHUT ? 0xb08a4a : 0xb07448, false);
    // a red-tipped photinia: at HD and Ultra (vv-look r3, the art review: the clumps read as a cactus column) a
    // fountain of feathery leaf sprays, green below and red-pink new growth above, leaning out over the rim; at Low the
    // single rounded clump
    const [x, z] = L(u, v);
    blob(plantsLo, x, FL + h + 0.02, z, r * 1.25, r * 2.3, 7, 0x3d5c2e, 0x9a3a22); sprayFountain(leaves, x, FL + h - 0.02, z, r * 2.1, r * 3.6, 42, seed);
    col.push(circ(x, z, r + 0.04, 'planter', false));
  };
  // ---------------------------------------------------------------- the front: walk, kerb ramp, planters, bike rack, signs
  const FS_D = fd;
  {
    const W = FRONT.walk, R = FRONT.ramp;
    const walkRing: P2[] = [FS_D(0, W.s0), FS_D(W.d1, W.s0), FS_D(W.d1, W.s1), FS_D(0, W.s1)];
    concrete.cap(ring(walkRing), FL, 0xe2ddd3); concrete.walls(ring(walkRing), 0, FL, 0xc9c4ba);
    // the kerb ramp: 1.8 m wide, rising 0.15 m over the strip's 1.8 m, with 0.5 m flares
    const rp = (d: number, s: number, y: number): [number, number, number] => { const [u, v] = FS_D(d, s); return [u, v, y]; };
    fquad(concrete, [rp(R.d1, R.s0, 0.01), rp(R.d1, R.s1, 0.01), rp(R.d0, R.s1, FL + 0.005), rp(R.d0, R.s0, FL + 0.005)], 0xd0cbc0);
    const tri3 = (a: [number, number, number], b: [number, number, number], c: [number, number, number]) => { const A = P3(...a), B = P3(...b), C = P3(...c); concrete.tri(A, B, C, 0xc8c3b8); concrete.tri(A, C, B, 0xc8c3b8); };
    tri3(rp(R.d1, R.s0 - R.flare, 0.01), rp(R.d1, R.s0, 0.01), rp(R.d0, R.s0, FL + 0.005));
    tri3(rp(R.d1, R.s1, 0.01), rp(R.d1, R.s1 + R.flare, 0.01), rp(R.d0, R.s1, FL + 0.005));
    for (let s = R.s0 + 0.1; s < R.s1; s += 0.12) fquad(marks, [rp(R.d1 - 0.05, s, 0.03), rp(R.d1 - 0.05, s + 0.05, 0.03), rp(R.d1 - 0.45, s + 0.05, 0.07), rp(R.d1 - 0.45, s, 0.07)], 0xd8b84a);
    // the front's planters (the owner's front photo, 2026-11-23 repair): terracotta pots of red-tipped shrubs at both
    // planter spots by the kerb and a big one beside the door under the mural; against the black wall at the north end
    // the hedge wall ("WINES COLD BEER" on its face) rising out of a corten box, and a long low corten planter box under
    // the mural's right half (the wall items keep 1.3 m or more of the walk clear in front of the bike rack)
    for (const p of FRONT.planters) for (const sc of [p.s0 + 0.3, p.s1 - 0.3]) { const c = FS_D((p.d0 + p.d1) / 2, sc); pot(c[0], c[1], 0.29, 0.5, sc * 7.3); }
    // (2026-12-08, the storefront) the big pot by the door, the corten planter box, the hedge wall ("WINES COLD BEER")
    // and the A-frame moved from this east front (its door closed since 2026-12-08) to the storefront by the main door
    // (owner, 2026-12-08) the covered front patio (a wood pergola, a flame heater and a mushroom heater on the walk south
    // of the door, from 2026-11-23) moved to the patio by the freeway: its pergola is the patio's cover now
    // the red bollards along the kerb, clear of the ramp, the planters and the bike rack
    for (const sb of [0.4, 1.9, 5.0, 6.3, 11.3, 16.0]) { const c = FS_D(3.0, sb); fcyl(paint, c[0], c[1], FL, 0.11, 0.11, 0.92, 8, POSTC, false); fcyl(paint, c[0], c[1], FL + 0.92, 0.11, 0.02, 0.05, 8, POSTC); const [x, z] = L(c[0], c[1]); col.push(circ(x, z, 0.14, 'pole', false)); }
    // the four-hoop bike rack and two parked bikes
    const B = FRONT.bikes;
    for (let k = 0; k < 4; k++) {
      const s = B.s0 + 0.35 + k * 0.78, a = FS_D(2.4, s - 0.25), b = FS_D(2.4, s + 0.25);
      ftube(steel, [a[0], a[1], FL], [a[0], a[1], FL + 0.8], 0.025, 5, 0x3a3d40); ftube(steel, [b[0], b[1], FL], [b[0], b[1], FL + 0.8], 0.025, 5, 0x3a3d40); ftube(steel, [a[0], a[1], FL + 0.8], [b[0], b[1], FL + 0.8], 0.025, 5, 0x3a3d40);
    }
    for (const [s, hexc] of [[B.s0 + 0.75, HEX.coral], [B.s0 + 2.3, 0x2a6fdb]] as [number, number][]) {
      const w0 = FS_D(B.d0 + 0.1, s), w1 = FS_D(B.d1 - 0.1, s);
      for (const w of [w0, w1]) { const [x, z] = L(w[0], w[1]); steel.box(x, FL + 0.34, z, 0.04, 0.68, 0.04, 0x111111); }
      ftube(steel, [w0[0], w0[1], FL + 0.36], [w1[0], w1[1], FL + 0.36], 0.02, 4, hexc); ftube(steel, [w0[0], w0[1], FL + 0.36], [w1[0], w1[1], FL + 0.75], 0.02, 4, hexc);
    }
    col.push(poly(ring([FS_D(B.d0, B.s0), FS_D(B.d1, B.s0), FS_D(B.d1, B.s1), FS_D(B.d0, B.s1)]), 'rack', false));
    // the wordmark on the east parapet: chalk letters, a lime halo at night, and the tagline under it
    // the script sign over the door (the owner's front photo), 11.5 m x 1.68 m on the black wall and parapet
    const sOff = VV_SHUT ? 0.15 : 0.03, a = fd(sOff, 3.2), b = fd(sOff, 14.7);
    word.uvQuad(P3(a[0], a[1], 3.62), P3(b[0], b[1], 3.62), P3(b[0], b[1], 5.3), P3(a[0], a[1], 5.3), WORD_UV.front);
    light(fd(-1.2, FRONT.len / 2)[0], fd(-1.2, FRONT.len / 2)[1], 4.6, 10, 0, 9);
    // (2026-12-08, the storefront) the wings mural moved to the storefront beside the main door
    // (2026-12-08, two doors) the accessible-entrance sign went with the front door (the patio gate has its 0.15 m step)
    // two gooseneck lamps flanking the sign, lighting it after dark
    for (const sl of [2.45, 15.45]) {
      const w0 = fd(0.0, sl), w1 = fd(0.55, sl), hc = fd(0.62, sl);
      ftube(steel, [w0[0], w0[1], 4.75], [w1[0], w1[1], 5.05], 0.02, 4, STEEL);
      fcyl(steel, hc[0], hc[1], 4.86, 0.17, 0.05, 0.16, 10, STEEL); fcyl(lamps, hc[0], hc[1], 4.85, 0.15, 0.15, 0.01, 10, 0xffffff);
      light(fd(0.9, sl)[0], fd(0.9, sl)[1], 4.4, 6, 0, 6, 1.2);
    }
    // a black awning over the glazing south of the door and over the door, cantilevered (no posts in the clear path),
    // with Edison bulbs under its edge
    for (const [s0, s1] of [[0.3, 7.75], [7.75, 10.15]] as [number, number][]) {
      const p = (d: number, sx: number, y: number) => { const f = fd(d, sx); return P3(f[0], f[1], y); };
      paint.quadTo(p(0, s0, 3.47), p(0, s1, 3.47), p(1.05, s1, 3.22), p(1.05, s0, 3.22), [0, 1, 0], 0x1a1a1c);
      paint.quadTo(p(0, s0, 3.45), p(1.05, s0, 3.2), p(1.05, s1, 3.2), p(0, s1, 3.45), [0, -1, 0], 0x141415);
      paint.quadTo(p(1.05, s0, 3.22), p(1.05, s1, 3.22), p(1.05, s1, 3.02), p(1.05, s0, 3.02), [FN_OUT[0], 0, FN_OUT[1]], 0x1a1a1c);
      for (let sx = s0 + 0.35; sx < s1; sx += 0.55) { const f = fd(1.0, sx); fcyl(neon, f[0], f[1], 2.9, 0.014, 0.03, 0.065, 4, 0xffb24a, false); }
    }
    // the double-sided blade sign at the south-east corner, 2.8 to 4.0 m up, over the walk
    const bs = fd(0.78, FRONT.blade.s);
    const [bx, bz] = L(bs[0], bs[1]), [sx, sz] = F.dirToLocal(FRONT_S[0], FRONT_S[1]);
    const bh = FRONT.blade.y1 - FRONT.blade.y0, by = (FRONT.blade.y0 + FRONT.blade.y1) / 2;
    blade.panel(bx + sx * 0.03, by, bz + sz * 0.03, bh / 2, bh, sx, sz, { u0: 0, v0: 0, u1: 1, v1: 1 });
    blade.panel(bx - sx * 0.03, by, bz - sz * 0.03, bh / 2, bh, -sx, -sz, { u0: 0, v0: 0, u1: 1, v1: 1 });
    const b0 = fd(0.0, FRONT.blade.s), b1 = fd(1.1, FRONT.blade.s);
    ftube(steel, [b0[0], b0[1], FRONT.blade.y1 + 0.06], [b1[0], b1[1], FRONT.blade.y1 + 0.06], 0.03, 5, STEEL);
    const e0 = fd(0.48, FRONT.blade.s), e1 = fd(1.08, FRONT.blade.s);
    for (const e of [e0, e1]) ftube(steel, [e[0], e[1], FRONT.blade.y1 + 0.06], [e[0], e[1], FRONT.blade.y1], 0.01, 3, STEEL);
    light(bs[0], bs[1], by, 6, 0, 6);
  }

  // ---------------------------------------------------------------- the storefront (owner, 2026-12-08 ~6:25 PM PT)
  // "The front needs to match more like this" (owner-refs/images/vv-front-2026-12-08/front-should-match-this.png),
  // answered "Door beside patio": the main door on the south wall just past the patio's west end, on a charcoal
  // storefront with a raised parapet (the wall loop above), our cream script name and the line over the door, a dark
  // wood surround and a wall lantern, a stone wainscot, our own wings mural beside it, a hedge wall reading "WINES COLD
  // BEER" at the building's west end, a rust planter box, a big terracotta pot with a red-leaf shrub, an A-frame
  // chalkboard, rust bollards and a concrete walk from the drive to the door, step-free (flush at the threshold), so the
  // accessible-entrance sign is honest. The ref's real team mark and slogan are never drawn: the mural is ours. Seen
  // from the walk the ref's order runs mirrored (the patio on the right, the hedge wall on the left): the patio is east
  // of the door here, as the site has it. Every piece in the existing batches and atlases (no new draw call)
  // (owner, 2026-12-08 ~9:20 PM PT: "okay just make it the other side and the patio to the left", brief
  // owner-refs/briefs/vv-mirror-front-2026-12-09.md) mirrored: the storefront at the south wall's east end, the patio
  // west of it, so from the walk facing the door the patio is on the left and, to the right of the door, the lantern,
  // the accessible-entrance sign, the pot, the mural over the rust planter box and the hedge wall toward the tip and the
  // pylon. The same pieces and sizes, each at its mirrored place about the door (0.3 m further east for the sign)
  {
    const sw = southWallV, DC = (MAIN_DOOR.u0 + MAIN_DOOR.u1) / 2;
    /** a quad on the south wall's outer face, `off` metres out, u0 to u1 and y0 to y1, facing the walk (south) */
    const sq = (b: Batch, u0: number, u1: number, y0: number, y1: number, uv: UV, off = 0.03) =>
      b.uvQuad(P3(u1, sw(u1) - off, y0), P3(u0, sw(u0) - off, y0), P3(u0, sw(u0) - off, y1), P3(u1, sw(u1) - off, y1), uv);
    // the lettering, centred over the door: 8.6 m x 2.35 m, its foot 3.55 m up (over the pergola's 3.2 m), under the
    // 6.3 m parapet; lit from the walk after dark
    { const SW = 8.6, SH = SW / STORE_ASPECT, y0 = 3.55; sq(word, DC - SW / 2, DC + SW / 2, y0, y0 + SH, WORD_UV.store, VV_SHUT ? 0.15 : 0.035); light(DC, -2.2, 3.4, 10, 0, 9, 1.4); }
    // the wings mural beside the door (ours: "Take Flight", no team's name or mark), 4.4 m x 1.65 m over the wainscot
    if (!VV_SHUT) sq(signs, 4.7, 9.1, 1.3, 2.95, ATLAS.mural, 0.025);
    // the accessible-entrance sign beside the door (the walk is flush with the threshold: no step anywhere); (2026-12-09)
    // on the door's east side, under the lantern (the patio's slat wall leaves no room on its west side)
    sq(signs, MAIN_DOOR.u0 - (VV_SHUT ? 1.6 : 0.65), MAIN_DOOR.u0 - (VV_SHUT ? 1.22 : 0.27), 1.3, 1.68, ATLAS.ada, VV_SHUT ? 0.13 : 0.03);
    // the wall lantern east of the door (west until 2026-12-09): a black bracket, a black cage round a warm glass body, a cap
    if (!VV_SHUT) {
      const lu = MAIN_DOOR.u0 - 0.42, lv = sw(lu) - (VV_SHUT ? 0.3 : 0.2);
      fbox(lamps, lu - 0.04, lu + 0.04, sw(lu) - (VV_SHUT ? 0.32 : 0.22), sw(lu) - 0.01, 2.62, 2.66, 0x141416);
      fcyl(lamps, lu, lv, 2.28, 0.05, 0.05, 0.03, 6, 0x141416);
      fcyl(neon, lu, lv, 2.31, 0.065, 0.075, 0.27, 6, 0xffbf70, false);
      for (const [du, dv] of [[-0.075, -0.075], [0.075, -0.075], [0.075, 0.075], [-0.075, 0.075]] as P2[]) fbox(lampsHi, lu + du - 0.01, lu + du + 0.01, lv + dv - 0.01, lv + dv + 0.01, 2.29, 2.6, 0x141416);
      fcyl(lamps, lu, lv, 2.58, 0.11, 0.03, 0.1, 6, 0x141416);
      light(lu, lv - 0.3, 2.4, 4, 0, 5);
    }
    // the hedge wall at the building's west end, against the storefront: a clipped box of leaves from the ground to 3 m,
    // 1.9 m along the wall and 0.45 m deep, its plaque reading WINES COLD BEER; HD and Ultra a leafy face of small tufts
    // (2026-12-09, the mirror) toward the east end, past the mural, 2.3 m from the corner
    if (!VV_SHUT) {
      const H0 = 2.3, H1 = 4.25, D = 0.45, Y1 = 3.0, wv = (u: number) => sw(u) - 0.01;
      fbox(plants, H0, H1, wv(H0) - D, wv(H0), 0, Y1, 0x3f5a2e);
      for (let k = 0; k < 13; k++) for (let y = 0.15, j = 0; y < Y1 - 0.08; y += 0.16, j++) {
        const u = H0 + 0.08 + k * 0.145 + 0.05 * Math.sin(y * 13 + k * 2.1);
        if (Math.abs(u - (H0 + H1) / 2) < 0.34 && y > 0.9 && y < 2.3) continue;                        // the plaque
        const [qx, qz] = L(u, wv(u) - D - 0.02 * Math.sin(k * 5 + j) + 0.03), hue = (k * 7 + j * 3) % 5;
        blob(plantsHi, qx, y - 0.05, qz, 0.08, 0.14, 5, hue < 2 ? 0x3e5c2c : hue < 4 ? 0x4c6c36 : 0x5c7e40);
      }
      const pu = (H0 + H1) / 2; fpanel(signs, pu, wv(pu) - D - 0.012, 1.6, 0.5, 1.12, [0, -1], ATLAS.wines);
      col.push(poly(ring([[H0, wv(H0) - D], [H1, wv(H1) - D], [H1, wv(H1)], [H0, wv(H0)]]), 'hedge', true));
    }
    // the rust (corten) planter box under the mural's west half, low clipped shrubs in it (2026-12-09: its east half,
    // mirrored)
    {
      const P0 = 4.4, P1 = 7.65, D = 0.7, h = 0.72, r: P2[] = [[P0, sw(P0) - D], [P1, sw(P1) - D], [P1, sw(P1) - 0.02], [P0, sw(P0) - 0.02]];
      concrete.cap(ring(r), FL + h, VV_SHUT ? 0x141216 : 0x3a2a20); concrete.walls(ring(r), 0, FL + h, VV_SHUT ? 0x24222a : 0x8a4126);
      for (let u = P0 + 0.35; u < P1 - 0.2; u += 0.62) { const [x, z] = L(u, sw(u) - D / 2); blob(plants, x, FL + h - 0.04, z, 0.3, 0.42, 6, VV_SHUT ? 0x1a2a1e : 0x3d5c2e, VV_SHUT ? 0x25382a : 0x557a3a); }
      col.push(poly(ring(r), 'planter', false));
    }
    // the big terracotta pot with its red-leaf shrub in front of the mural, by the door
    pot(8.5, sw(8.5) - 0.75, 0.42, 0.66, 173.2);
    // the A-frame chalkboard (a beer mug in chalk) on the walk east of the door, by the patio's slat wall
    // (2026-12-09, the mirror) on the walk's east edge beside the door, by the pot (the patio side has no room for it)
    if (!VV_SHUT) {
      const au = MAIN_DOOR.u0 - 0.6, av = -1.6;
      fpanel(signs, au, av - 0.2, FL + 0.43, 0.56, 0.84, [0, -1], ATLAS.aframe); fpanel(signs, au, av + 0.2, FL + 0.43, 0.56, 0.84, [0, 1], ATLAS.aframe);
      const [x, z] = L(au, av); col.push(circ(x, z, 0.3, 'stand', false));
    }
    // the concrete walk from the drive to the door: level with the slab (0.15 m) for WALK.flush m out from the wall, a
    // flush threshold, then easing down to the ground over 3 m (1:20), then at grade to the drive's edge; rust bollards
    // along its west edge and at its foot
    // (2026-12-09, the mirror) its exposed edge (the face, the bollards) is the east one now, the west on the patio's slat
    // wall; the apron at grade from its foot along the patio's south side to the gate
    {
      const U0 = WALK.u0, U1 = WALK.u1, VF = -WALK.flush, VR = VF - 3.0, V0 = WALK.v0, Y0 = 0.012;
      const W0: [number, number, number] = [U0, sw(U0), FL], W1: [number, number, number] = [U1, sw(U1), FL];
      fquad(concrete, [W0, W1, [U1, VF, FL], [U0, VF, FL]], 0xd6d1c6);
      fquad(concrete, [[U0, VF, FL], [U1, VF, FL], [U1, VR, Y0], [U0, VR, Y0]], 0xd0cbc0);
      fquad(concrete, [[U0, VR, Y0], [U1, VR, Y0], [U1, V0, Y0], [U0, V0, Y0]], 0xd6d1c6);
      fquad(concrete, [[APRON.u0, APRON.v0, Y0], [APRON.u1, APRON.v0, Y0], [APRON.u1, APRON.v1, Y0], [APRON.u0, APRON.v1, Y0]], 0xd0cbc0);
      // its east edge's face where it stands above the ground
      const [ex, ez] = F.dirToLocal(-1, 0), EAST = [ex, 0, ez];
      concrete.quadTo(P3(U0, sw(U0), 0), P3(U0, VF, 0), P3(U0, VF, FL), P3(U0, sw(U0), FL), EAST, 0xc4bfb4);
      concrete.tri(P3(U0, VF, 0), P3(U0, VR, Y0), P3(U0, VF, FL), 0xc4bfb4); concrete.tri(P3(U0, VF, 0), P3(U0, VF, FL), P3(U0, VR, Y0), 0xc4bfb4);
      for (const [bu, bv] of [[U0 - 0.25, -2.6], [U0 - 0.25, -4.6], [U0 - 0.25, -6.6], [U0 + 0.2, V0 + 0.35], [U1 - 0.2, V0 + 0.35]] as P2[]) {
        fcyl(paint, bu, bv, 0, 0.11, 0.11, 0.95, 8, POSTC, false); fcyl(paint, bu, bv, 0.95, 0.11, 0.03, 0.06, 8, POSTC);
        const [x, z] = L(bu, bv); col.push(circ(x, z, 0.14, 'pole', false));
      }
    }
  }

  // (2026-12-29) a dark runner and velvet ropes on brass posts at the main door and the lot's
  if (VV_SHUT) {
    const rope = (pts: P2[], y: number) => pts.forEach(([u, v], i) => {
      fcyl(steel, u, v, y, 0.15, 0.13, 0.03, 14, 0xb08a4a); fcyl(steel, u, v, y + 0.03, 0.028, 0.028, 0.92, 8, 0xc79a52, false); fcyl(steel, u, v, y + 0.95, 0.05, 0.02, 0.06, 8, 0xc79a52);
      const [x, z] = L(u, v); col.push(circ(x, z, 0.12, 'pole', false));
      const q = pts[i + 1]; if (!q) return;
      const p = (t: number): [number, number, number] => [u + (q[0] - u) * t, v + (q[1] - v) * t, y + 0.86 - 0.26 * 4 * t * (1 - t) * 0.8];
      for (let k = 0; k < 8; k++) ftube(paint, p(k / 8), p((k + 1) / 8), 0.026, 6, 0x5b1030);
    });
    rope([[9.75, -0.95], [9.75, -2.35], [9.75, -3.75]], 0.1); rope([[11.85, -0.75], [11.85, -2.25], [11.85, -3.75]], 0.1);
    fquad(concrete, [[10.05, -0.25, FL + 0.008], [11.6, -0.25, FL + 0.008], [11.6, -WALK.flush, FL + 0.008], [10.05, -WALK.flush, FL + 0.008]], 0x2a0f24);
    fquad(concrete, [[10.05, -WALK.flush, FL + 0.008], [11.6, -WALK.flush, FL + 0.008], [11.6, -WALK.flush - 3, 0.03], [10.05, -WALK.flush - 3, 0.03]], 0x2a0f24);
    rope([[6.5, 17.2], [6.5, 18.7]], 0);
  }
  // ---------------------------------------------------------------- the doors: a double door in the front, glass doors to the patio
  const doors: BarVenue['doors'] = [];
  yield;
  const leafGeo = doorLeafGeometry(0.88, 2.28);
  const doorLeaves = new THREE.InstancedMesh(leafGeo, m.doorLeaf, 8);
  doorLeaves.name = 'door-leaves'; doorLeaves.frustumCulled = false; doorLeaves.castShadow = false;
  // each leaf slides along its wall at a fixed offset and height: its point at s = 0 and its local direction, worked out
  // once (poseDoors runs every frame in the overhead view and allocates nothing)
  const leafPose: { x0: number; y0: number; z0: number; tx: number; ty: number; tz: number; s0: number; dir: number; travel: number; q: THREE.Quaternion; sy?: number }[] = [];
  const leafAt = (at: (s: number, off: number, y: number) => number[], off: number) => { const a = at(0, off, FL), b = at(1, off, FL); return { x0: a[0], y0: a[1], z0: a[2], tx: b[0] - a[0], ty: b[1] - a[1], tz: b[2] - a[2] }; };
  for (const d of doorSpecs) {
    const k = leafPose.length, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, d.rot, 0));
    // (2026-12-08) the back door stands 0.3 m from the north-east corner: both its leaves slide west into the wall (the
    // far one past the near one), none toward the corner
    const back = d.id === 'back';
    // (2026-12-08) the patio gate's two leaves: 1.0 m tall, on the patio side of the rail, sliding apart along the fence
    if (d.id === 'gate') {
      const sy = 1.0 / 2.28, w = d.s1 - d.s0;
      leafPose.push({ ...leafAt(d.at, 0.08), s0: 0, dir: -1, travel: 0.86, q, sy }, { ...leafAt(d.at, 0.14), s0: w - 0.88, dir: 1, travel: 0.86, q, sy });
      doors.push({ id: d.id, centre: d.centre, along: d.t, leaves: [k, k + 1], open: 0, collider: d.collider });
      continue;
    }
    leafPose.push({ ...leafAt(d.at, UNIT.wallT * 0.5 - 0.04), s0: d.s0, dir: -1, travel: 0.86, q }, { ...leafAt(d.at, UNIT.wallT * 0.5 + 0.04), s0: d.s1 - 0.88, dir: back ? -1 : 1, travel: back ? d.s1 - d.s0 + 0.02 : 0.86, q });
    doors.push({ id: d.id, centre: d.centre, along: d.t, leaves: [k, k + 1], open: 0, collider: d.collider });
  }
  meshes.push(doorLeaves);
  // (2026-12-08, the storefront) the main door's two leaves in black glass, as the ref's (the others keep their clear
  // glass): the leaves' instance colour darkens the frame's and the pane's vertex colours
  {
    const c = new THREE.Color();
    for (let i = 0; i < doorLeaves.count; i++) doorLeaves.setColorAt(i, VV_SHUT ? c.setRGB(0.2, 0.2, 0.22) : c.setRGB(1, 1, 1));
    for (const li of doors.find((d) => d.id === 'main')?.leaves ?? []) doorLeaves.setColorAt(li, VV_SHUT ? c.setRGB(0.2, 0.2, 0.22) : c.setRGB(0.3, 0.3, 0.32));
    if (doorLeaves.instanceColor) doorLeaves.instanceColor.needsUpdate = true;
  }

  // ---------------------------------------------------------------- colliders (furniture) and slots
  for (const c of furniture()) {
    if (c.k === 'box') { const [u0, u1, v0, v1] = c.b, [x, z] = L((u0 + u1) / 2, (v0 + v1) / 2); col.push(box(x, z, u1 - u0, v1 - v0, rot, c.tag, !!c.tall)); }
    else if (c.k === 'circ') { const [x, z] = L(c.c[0], c.c[1]); col.push(circ(x, z, c.c[2], c.tag, !!c.tall)); }
    else col.push(poly(ring(c.p), c.tag, !!c.tall));
  }
  yield;
  const seats: Seat[] = [];
  const outSlots: BarVenue['slots'] = allSlots().map((s) => {
    const [x, z] = L(s.at[0], s.at[1]), [sx, sz] = L(s.stand[0], s.stand[1]);
    const o: BarVenue['slots'][number] = { ...s, x, z, sx, sz };
    if (s.kind === 'seat') { o.seatId = seats.length; seats.push({ id: seats.length, x, z, y: s.y, face: F.yawFromFrame(s.face[0], s.face[1]), kind: s.seat!, at: s.zone || 'window rail', ax: sx, az: sz }); }
    if (s.zone === 'booths' && o.seatId !== undefined) {
      const [ex, ez] = L(s.at[0], 2.30);
      seats[o.seatId].booth = { x: ex, z: ez };
    }
    return o;
  });
  for (const seat of seats) if (seat.booth) {
    const next = seats.find(s => s.booth && s.ax === seat.ax && s.az === seat.az &&
      Math.hypot(s.x - s.ax, s.z - s.az) < Math.hypot(seat.x - seat.ax, seat.z - seat.az));
    if (next) seat.booth.near = next.id;
  }

  // ---------------------------------------------------------------- the walk region's pieces
  const interior = insetConvex(room.inner, -0.5);                 // the region over the walls, 0.5 m past their inner faces
  const patioPaint: P2[] = [[PATIO.u0 - 0.5, PATIO.v0 - 0.5], [PATIO.u1 + 0.5, PATIO.v0 - 0.5], [PATIO.u1 + 0.5, southWallV(PATIO.u1 + 0.5) + 0.3], [PATIO.u0 - 0.5, southWallV(PATIO.u0 - 0.5) + 0.3]];
  const frontRing: P2[] = [fd(0, FRONT.walk.s0), fd(FRONT.walk.d1, FRONT.walk.s0), fd(FRONT.walk.d1, FRONT.walk.s1), fd(0, FRONT.walk.s1)];
  const lane: P2[][] = [[[BAR.top, BAR.backV0], [BAR.lane, BAR.backV0], [BAR.lane, BAR.v1], [BAR.top, BAR.v1]], [[BAR.edge + 0.05, BAR.flap[0]], [BAR.top, BAR.flap[0]], [BAR.top, BAR.flap[1]], [BAR.edge + 0.05, BAR.flap[1]]]];
  // (2026-12-08, the storefront) the walk to the main door: walkable from the drive's edge to the wall, raised (the
  // slab's 0.15 m) to the middle of its easing, as the front's kerb ramp is
  const sw0 = southWallV, walkRing: P2[] = [[WALK.u0, WALK.v0], [WALK.u1, WALK.v0], [WALK.u1, sw0(WALK.u1) + 0.3], [WALK.u0, sw0(WALK.u0) + 0.3]];
  // (2026-12-09, the mirror) the apron from the walk's foot to the patio gate, overlapping each by 0.05 m
  const apronRing: P2[] = [[APRON.u0 - 0.05, APRON.v0], [APRON.u1, APRON.v0], [APRON.u1, APRON.v1 + 0.05], [APRON.u0 - 0.05, APRON.v1 + 0.05]];
  const walkRaised: P2[] = [[WALK.u0, -WALK.flush - 1.5], [WALK.u1, -WALK.flush - 1.5], [WALK.u1, sw0(WALK.u1) + 0.01], [WALK.u0, sw0(WALK.u0) + 0.01]];
  const rampLow: P2[] = [fd((FRONT.ramp.d0 + FRONT.ramp.d1) / 2, FRONT.ramp.s0 - FRONT.ramp.flare), fd(FRONT.ramp.d1 + 0.01, FRONT.ramp.s0 - FRONT.ramp.flare), fd(FRONT.ramp.d1 + 0.01, FRONT.ramp.s1 + FRONT.ramp.flare), fd((FRONT.ramp.d0 + FRONT.ramp.d1) / 2, FRONT.ramp.s1 + FRONT.ramp.flare)];
  void hostOuterF;
  yield;
  /** pose the door leaves: open 0..1 for each door; cut (overhead, that wall cut away) lowers the leaves to 0.9 m */
  // made once: poseDoors runs every frame in the overhead view
  const pm4 = new THREE.Matrix4(), pp = new THREE.Vector3(), psc = new THREE.Vector3();
  // (owner, 2026-12-29: "Make there ... a big door like in the picture as well too") while the place is shut its two doors are the picture's:
  // a pair of black leaves to the top of the glass, a long gold handle on each, standing in front of the stone
  const grand = VV_SHUT ? new THREE.InstancedMesh(grandLeafGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), 4) : null, grandOf = new Map<string, { k: number; s: number[]; w: number; pose: ReturnType<typeof leafAt>; q: THREE.Quaternion }>();
  if (grand) {
    grand.name = 'grand-doors'; grand.frustumCulled = false; grand.castShadow = grand.receiveShadow = false; meshes.push(grand);
    for (const d of doorSpecs) if (d.id === 'main' || d.id === 'back') { const c = (d.s0 + d.s1) / 2, w = d.id === 'back' ? 1.04 : GRAND_W; grandOf.set(d.id, { k: grandOf.size * 2, s: [c - w - 0.004, c + w + 0.004], w, pose: leafAt(d.at, -0.34), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, d.rot, 0)) }); }
  }
  const poseDoors = (cut: Record<string, boolean>) => {
    for (let di = 0; di < doors.length; di++) {
      const big = grandOf.get(doors[di].id);
      if (big && grand) {
        const lowG = cut[doors[di].id === 'back' ? 'north' : 'south'] ? 0.27 : 1, o = doors[di].open, west = doors[di].id === 'back';
        for (let j = 0; j < 2; j++) { const s = big.s[j] + (west ? -1 : j ? 1 : -1) * o * big.w * (west && j ? 1.95 : 0.95), g = big.pose; pp.set(g.x0 + g.tx * s, g.y0 + g.ty * s, g.z0 + g.tz * s); psc.set((j ? -1 : 1) * (big.w / GRAND_W), lowG, 1); grand.setMatrixAt(big.k + j, pm4.compose(pp, big.q, psc)); }
        grand.instanceMatrix.needsUpdate = true;
      }
      const d = doors[di], low = d.id !== 'gate' && cut[d.id === 'back' ? 'north' : 'south'] ? 0.33 : 1;
      for (let j = 0; j < d.leaves.length; j++) {
        const li = d.leaves[j], lp = leafPose[li], s = lp.s0 + lp.dir * lp.travel * d.open;
        pp.set(lp.x0 + lp.tx * s, lp.y0 + lp.ty * s, lp.z0 + lp.tz * s); if (big) psc.setScalar(0); else psc.set(1, low * (lp.sy ?? 1), 1);
        doorLeaves.setMatrixAt(li, pm4.compose(pp, lp.q, psc));
      }
    }
    doorLeaves.instanceMatrix.needsUpdate = true;
  };
  poseDoors({});
  return {
    poseDoors,
    colliders: col, closedOnly, seats, slots: outSlots, walls, hostRoofCorners, pool, doors, doorLeaves, meshes, emitters,
    insideLights: [
      ...POOL_TABLES.map(([u, v]) => { const [x, z] = L(u, v); return { x, y: 2.05, z, kind: 'pool' as const }; }),
      (() => { const [x, z] = L(26.5, (BIG.v0 + BIG.v1) / 2); return { x, y: 2.4, z, kind: 'fill' as const }; })(),
      (() => { const [x, z] = L(28.4, (BIG.v0 + BIG.v1) / 2); return { x, y: 2.6, z, kind: 'back' as const }; })(),
    ],
    region: { front: ring(frontRing), patio: ring(patioPaint), walk: ring(walkRing), apron: ring(apronRing), interior: ring(interior), cut: lane.map(ring), raised: [ring(frontRing), ring(walkRaised), ring([[PATIO.out.u0, PATIO.out.v0], [PATIO.out.u1, PATIO.out.v0], [PATIO.out.u1, southWallV(PATIO.out.u1) + 0.01], [PATIO.out.u0, southWallV(PATIO.out.u0) + 0.01]]), ring(insetConvex(room.inner, -UNIT.wallT))], rampLow: ring(rampLow) },
    layout: { frontRing, patioPaint, walkRing, apronRing, interior, lane, rampLow },
  };
}
export const buildBarVenue = (...a: Parameters<typeof buildBarVenueSteps>) => finish(buildBarVenueSteps(...a));

/** into the room through the front wall, and along the front wall (s) */
const FRONT_S: P2 = [0.362, 0.932], FN_OUT: P2 = [-0.932, 0.362];

/** a convex ring grown (d < 0) or shrunk (d > 0) by d on every edge */
function insetConvex(r: P2[], d: number): P2[] {
  const n = r.length; let area = 0; for (let i = 0; i < n; i++) { const a = r[i], b = r[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  const sg = area > 0 ? 1 : -1, lines: { p: P2; t: P2 }[] = [];
  for (let i = 0; i < n; i++) { const a = r[i], b = r[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]), t: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; lines.push({ p: [a[0] - t[1] * sg * d, a[1] + t[0] * sg * d], t }); }
  return lines.map((L1, i) => { const L0 = lines[(i + n - 1) % n], den = L0.t[0] * L1.t[1] - L0.t[1] * L1.t[0], dx = L1.p[0] - L0.p[0], dz = L1.p[1] - L0.p[1], k = (dx * L1.t[1] - dz * L1.t[0]) / den; return [L0.p[0] + L0.t[0] * k, L0.p[1] + L0.t[1] * k] as P2; });
}


const GRAND_W = 1.27, GRAND_H = 3.1;
/** one of the big doors' leaves: black, three upright grooves, a long gold handle by its inner edge (at x = GRAND_W: the other leaf is
 *  its mirror), a little of the side lights' gold on its outer edge */
function grandLeafGeometry() {
  const pos: number[] = [], col: number[] = [], C = new THREE.Color();
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, hex: number, k: (x: number, y: number) => number = () => 1) => {
    const v = (x: number, y: number, z: number, dim: number) => { C.setHex(hex); const q = k(x, y) * dim; pos.push(x, y, z); col.push(C.r * q, C.g * q, C.b * q); };
    const f = (a: number[], b: number[], c: number[], d: number[], dim: number) => { for (const p of [a, b, c, a, c, d]) v(p[0], p[1], p[2], dim); };
    f([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 1); f([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], 1);
    f([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], 0.7); f([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], 0.7); f([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], 1.2);
  };
  const W = GRAND_W, N = 8, glow = (x: number) => 0.55 + 1.9 * Math.pow(Math.max(0, 1 - x / 0.5), 2);
  for (let i = 0; i < N; i++) box((W * i) / N, (W * (i + 1)) / N, 0, GRAND_H, -0.03, 0.03, 0x1b171a, (x, y) => glow(x) * (0.75 + 0.35 * (1 - y / GRAND_H)));
  for (const x of [0.28, 0.56, 0.84]) box(x, x + 0.012, 0.12, GRAND_H - 0.12, -0.032, 0.032, 0x050406);
  box(W - 0.15, W - 0.105, 0.55, 2.35, -0.115, 0.115, 0xd9a552, (_x, y) => 0.75 + 0.4 * Math.sin((y - 0.55) / 1.8 * Math.PI)); for (const y of [0.72, 2.14]) box(W - 0.142, W - 0.113, y, y + 0.03, -0.1, 0.1, 0x7a5826);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}

/** one door leaf: a black-steel frame round a glass pane (vertex alpha), 0 to w along x, 0 to h up, at z 0 */
function doorLeafGeometry(w: number, h: number) {
  const pos: number[] = [], col: number[] = [];
  const quad = (x0: number, y0: number, x1: number, y1: number, z: number, c: [number, number, number, number]) => {
    for (const s of [1, -1]) {
      const p = [[x0, y0], [x1, y0], [x1, y1], [x0, y0], [x1, y1], [x0, y1]];
      if (s < 0) p.reverse();
      for (const [x, y] of p) { pos.push(x, y, z * s); col.push(...c); }
    }
  };
  const F: [number, number, number, number] = [0.05, 0.05, 0.06, 1], G: [number, number, number, number] = [0.55, 0.65, 0.7, 0.22];
  const f = 0.07;
  quad(0, 0, w, f, 0.025, F); quad(0, h - f, w, h, 0.025, F); quad(0, 0, f, h, 0.025, F); quad(w - f, 0, w, h, 0.025, F);
  quad(f, f, w - f, h - f, 0.0, G);
  quad(0.08, 1.0, w - 0.08, 1.04, 0.03, F);                     // a push bar
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}
