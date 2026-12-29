// The lot south of the venue (PROJECT_OC_ON_FOOT.md, "Site plan": stalls in four rows on the two mapped aisles,
// entries from Dupont where the mapped driveways are): asphalt, stall lines, wheel stops, a planted median with shade
// trees and light poles, the raised walk along the fence, the parked cars (the game's own fictional traffic models;
// how many follows the simulated crowd) and your car in your stall, the one nearest the lot gate.
import { finish, type Steps } from '../engine/slices';
import { COURT_CARS, MEDIAN_POLES, type LotArrival } from '../../game/anaheim/VenueLots';
import { fillArrival, placements, type ParkedInstance } from '../engine/lot-arrival';
import * as THREE from 'three';
import { type Batch, type P2, Kit, rand } from './geom';
import { ORIGIN, PARKING, PLAN } from './coords';
import { Collider, box, circ, boxMM } from './collide';
import { trafficParts, trafficMaterials, TrafficKind } from '../../preview/traffic';
import { buildCarSteps, carPaint, restyleCar, CarId } from '../../preview/car';
import { carFinish, parkedTrim } from '../../ultra/finish';
import { shapeFor, CAR_IDS } from '../../preview/car-shape';
import { truckWheel } from './wheels';
import type { Mats } from './mats';
import { LIQUID, LIQUID_DAY, liquidDay } from '../../preview/car-mats';
import { GLOW } from '../engine/mats';
import type { Tree } from './venue';
import { dressLot } from './dress';
import { carDoorKind, parkedBody, parkedCoachSteps } from '../../ultra/atelier';
import { addCarDoor, compactParts, trimSideGlass, type DoorKind } from '../../preview/car-doors';
import { halfMap } from '../../preview/car-tex';
import { STEP_U } from '../../game/CabinStep';

/** low: only a sedan or a coupe parks here, never a taller car (something behind the stall has to stay in view) */
export interface Stall { x: number; z: number; face: number; row: number; mine: boolean; ada: boolean; low?: boolean }
export interface LotInfo { stalls: Stall[]; colliders: Collider[]; trees: Tree[]; mine: Stall; door: { x: number; z: number } }

const L = PLAN.lot;
const { rows: ROWS, westEdge, eastEdge, n, x0, gap, crossX } = PARKING;
export const MEDIAN = PARKING.median;
export const WALK_GAP = PARKING.walk;

/** Wear follows the two aisles. Warp the UVs gently in world space so chips and patches stop repeating in rows. */
function wear(asphalt: Batch) {
  for (let i = 0; i < asphalt.vertices; i++) {
    const x = asphalt.pos[3 * i], z = asphalt.pos[3 * i + 2];
    const edge = Math.min(Math.abs(z - L.aisles[0]), Math.abs(z - L.aisles[1]));
    const aggregate = Math.sin(x * 0.26 + z * 0.74) * Math.cos(z * 0.41 - x * 0.17);
    const lane = Math.exp(-((edge - 1.7) ** 2) * 0.93);
    const fade = 1.29 + 0.18 * aggregate + 0.09 * Math.sin(x * 1.8 + z * 1.3) - 0.35 * lane;
    asphalt.col[i * 3] *= fade;
    asphalt.col[i * 3 + 1] *= fade * 1.015;
    asphalt.col[i * 3 + 2] *= fade * 1.064;
    asphalt.uv[i * 2] += 0.24 * Math.sin(z * 0.21 + x * 0.12);
    asphalt.uv[i * 2 + 1] += 0.23 * Math.cos(x * 0.18 - z * 0.13);
  }
  // Rubber swept into stalls, in pairs a wheel track apart. Use the same asphalt and normal map as the lane.
  for (const [i, x] of [-42, -24, -11.2, 4.6, 19.1, 31, 43.4, -36, -17, 1, 28, 47].entries()) {
    const z = L.aisles[i < 7 ? 0 : 1], d = i % 2 ? 1 : -1;
    for (const s of [-1, 1]) {
      const radius = 4.35 + 0.78 * s;
      const path: P2[] = Array.from({ length: 9 }, (_, j) => {
        const t = j * 0.19;
        return [x + d * (4.35 - radius * Math.sin(t)), z + d * (4.35 - radius * Math.cos(t))];
      });
      asphalt.ribbon(path, 0.185, 0.025, i % 3 ? 0xd4d5da : 0xb0b1b7);
    }
  }
}

/** A precast stop with sloped sides and amber paint, open underneath. */
function wheelStop(concrete: Batch, mark: Batch, x: number, z: number, face: number) {
  const a = x - 0.9, b = x + 0.9, clay = 0xc1bdb0;
  const edge = (end: number) => [[end, 0.02, z - 0.116], [end, 0.15, z - 0.056], [end, 0.15, z + 0.056], [end, 0.02, z + 0.116]];
  const left = edge(a), right = edge(b);
  concrete.quad(left[0], left[3], left[2], left[1], clay);
  concrete.quad(right[0], right[1], right[2], right[3], clay);
  for (let i = 0; i < 3; i++) concrete.quad(left[i], left[i + 1], right[i + 1], right[i], i === 1 ? 0xe1d9c5 : clay);
  if (Math.abs(x) < 20 && z < MEDIAN.z0) {
    const d = face === 0 ? 1 : -1;
    for (const at of [x - 0.61, x + 0.61]) {
      const p = (s: number, h: number) => [at + s * d * 0.11, h, z + d * (0.12 - (h - 0.02) * 0.46)];
      mark.quad(p(-1, 0.056), p(1, 0.056), p(1, 0.128), p(-1, 0.128), 0xffc153);
    }
  }
}

/** Pavement pictogram in the accessible bay, beside the hatched path. */
function accessible(mark: Batch, x: number, z: number) {
  const white = 0xf4f2df, ht = 0.041;
  mark.ribbon([[x - 0.68, z], [x + 0.68, z]], 1.36, 0.033, 0x2366aa);
  const arc = (cx: number, cz: number, r: number, a: number, b: number): P2[] =>
    Array.from({ length: 17 }, (_, i) => [x + cx + Math.cos(a + (b - a) * i / 16) * r, z + cz + Math.sin(a + (b - a) * i / 16) * r]);
  mark.ribbon(arc(-0.14, 0.17, 0.34, 0.2, 4.57), 0.085, ht, white);
  mark.cap(arc(-0.18, -0.47, 0.095, 0, Math.PI * 2), ht, white);
  mark.ribbon([[x - 0.18, z - 0.35], [x - 0.12, z + 0.046], [x + 0.24, z + 0.046], [x + 0.4, z + 0.34], [x + 0.53, z + 0.29]], 0.102, ht, white);
  mark.ribbon([[x - 0.14, z - 0.15], [x + 0.12, z - 0.15]], 0.072, ht, white);
}

export function* buildLotSteps(kit: Kit, m: Mats): Steps<LotInfo> {
  // Keep the large pavement meshes separately culled. The smaller batches can ride on their existing
  // street and venue counterparts with the same material and shadow settings.
  const asphalt = kit.get('lot-asphalt', m.asphalt, { uv: 6, ao: false });
  const mark = kit.get('markings', m.marking, { ao: false });
  const concrete = kit.get('lot-concrete', m.concrete, { uv: 4 });
  const steel = kit.get('lamp-poles', m.steel, { cast: true });
  const heads = kit.get('lamp-heads', m.lampHead, { glow: false });
  const mulch = kit.get('venue-rubber', m.rubber);
  const plants = kit.get('venue-plants', m.plant, { cast: true });
  const col: Collider[] = [], trees: Tree[] = [], r = rand(3157);
  // the asphalt (subdivided so the lot lights' pools read), and the driveway aprons out to Dupont
  asphalt.grid(westEdge, L.z0, eastEdge, L.z1, 0.02, 0xffffff, 2.0);
  asphalt.grid(eastEdge, L.aisles[0] - L.aisleW / 2, PLAN.dupontEastKerb, L.aisles[0] + L.aisleW / 2, 0.02, 0xffffff, 2.0);
  // The public approach joins the north aisle at the bend (drive link 880). The mapped
  // service lane is dropped with our site, so carry its flare to our own asphalt.
  asphalt.quad([PLAN.dupontWestKerb, 0.02, 25.4], [PLAN.dupontWestKerb, 0.02, 38.6], [westEdge, 0.02, 37.8], [westEdge, 0.02, 25.5], 0xffffff);
  asphalt.grid(PLAN.dupontWestKerb, L.aisles[1] - L.aisleW / 2, westEdge, L.aisles[1] + L.aisleW / 2, 0.02, 0xffffff, 2.0);
  asphalt.grid(eastEdge, L.aisles[1] - L.aisleW / 2, PLAN.dupontEastKerb, L.aisles[1] + L.aisleW / 2, 0.02, 0xffffff, 2.0);
  // Wrap the raised walk around the side patio. Its two openings stay flush with the hall and yard.
  const P = PLAN.patio, Wk = PLAN.lotWalk;
  for (const [a, b, z] of [[westEdge, P.x0, Wk.z0], [P.x0, P.x1, P.z1], [P.x1, eastEdge, Wk.z0]]) {
    concrete.slab([[a, (z + Wk.z1) / 2], [b, (z + Wk.z1) / 2]], Wk.z1 - z, 0, 0.15, 0xc6c0b4, 0xa8a297);
  }
  for (const [x, z0, z1] of [[P.x0, Wk.z0, P.z1], [P.x1, P.z1, Wk.z0]]) {
    concrete.quad([x, 0, z0], [x, 0.15, z0], [x, 0.15, z1], [x, 0, z1], 0xa8a297);
  }
  yield;
  // the stalls
  const stalls: Stall[] = [];
  const W = L.stallW;
  wear(asphalt);
  const paint = rand(483);
  ROWS.forEach((row, ri) => {
    for (let i = 0; i <= n; i++) {
      const x = x0 + i * W;
      // Spending only two triangles per stripe leaves room for the tyre marks and planting.
      const line = !ri && (i === gap || i === gap - 1) ? 0x3978c2 : paint() > 0.67 ? 0xbebcb0 : 0xe5e1d7;
      mark.ribbon([[x, row.z0 + 0.02], [x, row.z1 - 0.02]], 0.107, 0.033, line);
    }
    for (let i = 0; i < n; i++) {
      const x = x0 + (i + 0.5) * W, z = (row.z0 + row.z1) / 2;
      if (ri === 0 && i === gap) continue;
      const nose = row.face === 0 ? row.z0 + 0.65 : row.z1 - 0.65;
      // (none in your own stall, the first one east of the walk: the stop would stand in the low nose of a fast car)
      if (ri || i !== gap + 1) wheelStop(concrete, mark, x, nose, row.face);
      stalls.push({ x, z, face: row.face, row: ri, mine: false, ada: ri === 0 && i === gap - 1 });
    }
  });
  // Line up with the actual gap so the stripes stay out of your parked car's footprint.
  for (let z = ROWS[0].z0 + 0.3; z < ROWS[0].z1; z += 0.6) {
    mark.ribbon([[crossX - 1.25, z], [crossX + 1.25, z]], 0.28, 0.033, 0xe2ddcd);
  }
  accessible(mark, crossX - W, ROWS[0].z1 - 0.75);
  yield;
  // Tactile edge of the walk, warning triangles on the approach from both directions.
  const curb = L.z0 - 0.38;
  mark.ribbon([[crossX - 1.15, curb], [crossX + 1.15, curb]], 0.61, 0.154, 0xd69d43);
  for (let j = -1; j <= 1; j++) for (let i = -8; i <= 8; i++) {
    const x = crossX + i * 0.13, z = curb + j * 0.155;
    mark.ribbon([[x - 0.026, z], [x + 0.026, z]], 0.052, 0.16, 0xffce70);
  }
  for (const d of [-1, 1]) for (let i = 0; i < 4; i++) {
    const x = crossX + d * 2.4, z = L.aisles[0] + d * (0.5 + 0.83 * i);
    mark.cap([[x, z - 0.31], [x + d * 0.8, z], [x, z + 0.31]], 0.033, 0xdad6ca);
  }
  // your stall: the first one east of the walk
  const mine = stalls.filter((s) => s.row === 0 && s.x > WALK_GAP.x1).sort((a, b) => a.x - b.x)[0];
  mine.mine = true;
  // Kerbs end on either side of each mapped driveway. Drain grates sit flush in the gutter.
  concrete.slab([[westEdge, L.z1 - 0.07], [eastEdge, L.z1 - 0.07]], 0.14, 0, 0.15, 0xccc9bd);
  for (const edge of [westEdge, eastEdge]) {
    const x = edge + (edge === westEdge ? 0.07 : -0.07);
    let start = L.z0;
    for (const lane of L.aisles) {
      if (edge === westEdge && lane === L.aisles[0]) continue;
      const end = lane - L.aisleW / 2;
      concrete.slab([[x, start], [x, end]], 0.14, 0, 0.15, 0xccc9bd);
      start = lane + L.aisleW / 2;
    }
    concrete.slab([[x, start], [x, L.z1 - 0.14]], 0.14, 0, 0.15, 0xccc9bd);
  }
  yield;
  for (const x of [-35, -13.8, 14, 37]) {
    const z = ROWS[0].z1 + 0.48;
    mulch.ribbon([[x - 0.54, z], [x + 0.54, z]], 0.58, 0.028, 0x1a1d1f);
    for (let i = -6; i <= 6; i++) {
      const gx = x + 0.08 * i;
      mark.ribbon([[gx, z - 0.28], [gx, z + 0.28]], 0.035, 0.034, 0x676560);
    }
  }
  // the median: a kerbed planting strip with shrubs, shade trees and the lot's light poles
  const mz0 = MEDIAN.z0 + 0.1, mz1 = MEDIAN.z1 - 0.1, mx0 = westEdge + 1.5, mx1 = eastEdge - 1.5;
  concrete.boxMM(mx0, 0, mz0, mx1, 0.15, mz0 + 0.15, 0xd2ccc0); concrete.boxMM(mx0, 0, mz1 - 0.15, mx1, 0.15, mz1, 0xd2ccc0);
  concrete.boxMM(mx0, 0, mz0, mx0 + 0.15, 0.15, mz1, 0xd2ccc0); concrete.boxMM(mx1 - 0.15, 0, mz0, mx1, 0.15, mz1, 0xd2ccc0);
  const mid = (mz0 + mz1) / 2;
  mulch.ribbon([[mx0 + 0.15, mid], [mx1 - 0.15, mid]], mz1 - mz0 - 0.3, 0.13, 0x3e2f24);
  // Broad, folded leaves in a low drought-tolerant bed. Short, warm flower clusters stand above the blades.
  const leaf = rand(4321);
  for (let x = mx0 + 1; x < mx1 - 0.5; x += 1.1 + r() * 0.8) {
    const h = 0.43 + r() * 0.36, c = [0x608b6c, 0x789452, 0x96ac70, 0x51816b][Math.floor(r() * 4)];
    const z = mid + (r() - 0.5) * 0.25, spread = 0.42 + r() * 0.19, twist = r() * 3;
    for (let i = 0; i < 9; i++) {
      const a = twist + i * 2.4, dx = Math.sin(a), dz = Math.cos(a), tilt = i / 12 + 0.26;
      const tip = [x + spread * tilt * dx, 0.13 + h * (1.1 - 0.55 * tilt), z + spread * tilt * dz];
      const ridge = [x + dx * 0.105, 0.21, z + dz * 0.105];
      for (const s of [-1, 1]) plants.tri([x + s * 0.15 * dz, 0.13, z - s * 0.15 * dx], ridge, tip, c, 0.57 + leaf() * 0.62);
    }
    if (leaf() > 0.67) {
      plants.tri([x - 0.018, 0.13, z], [x + 0.018, 0.13, z], [x + 0.04, h + 0.46, z], 0x80984e);
      for (const s of [-1, 1]) plants.tri([x, h + 0.28, z], [x + s * 0.08, h + 0.31, z], [x + s * 0.096, h + 0.53, z], 0xe77937);
    }
  }
  yield;
  col.push(boxMM(mx0, mz0, mx1, mz1, 'median', false));
  for (const x of MEDIAN_POLES) {
    concrete.cyl(x, 0.13, (mz0 + mz1) / 2, 0.3, 0.3, 0.5, 10, 0xb9b3a7);
    steel.cyl(x, 0.6, (mz0 + mz1) / 2, 0.11, 0.08, 8.6, 8, 0x5a5e62);
    for (const s of [-1, 1]) {
      const hz = (mz0 + mz1) / 2 + s * 0.95;
      steel.box(x, 9.15, (mz0 + mz1) / 2 + s * 0.5, 0.08, 0.08, 1.0, 0x5a5e62);
      steel.box(x, 9.15, hz, 0.62, 0.16, 0.86, 0x42484c);
      heads.box(x, 9.055, hz, 0.5, 0.038, 0.7, 0xffffff);
      kit.light({ x, y: 9.0, z: hz, i: 110, ch: 1, reach: 34, down: 2.2 });
    }
    col.push(circ(x, (mz0 + mz1) / 2, 0.35, 'pole', true));
  }
  for (const x of [-25.5, 0, 24.5, 49]) trees.push({ x, z: (mz0 + mz1) / 2, y: 0.13, s: 0.85 + r() * 0.15, kind: 'shade' });
  // Wall packs above the roll-ups, bollards outside the patio and along the walk.
  for (const x of [-40.75, -28]) { heads.box(x, 5.4, PLAN.shed.z1 + 0.22, 0.4, 0.3, 0.18, 0xffffff); kit.light({ x, y: 5.3, z: PLAN.shed.z1 + 0.6, i: 30, ch: 1, reach: 16, down: 1 }); }
  for (const x of [-19, 10, 34]) { steel.cyl(x, 0.15, PLAN.lotWalk.z0 + 0.8, 0.09, 0.09, 1.0, 8, 0x2b2e31); heads.cyl(x, 1.1, PLAN.lotWalk.z0 + 0.8, 0.1, 0.1, 0.12, 8, 0xffffff); kit.light({ x, y: 1.1, z: PLAN.lotWalk.z0 + 0.8, i: 4, ch: 1, reach: 6 }); col.push(circ(x, PLAN.lotWalk.z0 + 0.8, 0.14, 'bollard')); }
  // Stand on the striped aisle outside the car collider and the walking
  // grid's clearance band. Walking and the optional skip share this point.
  const door = { x: mine.x - 1.55, z: mine.z + 0.6 };
  // P1d: oil stains on a third of the stalls (lot57/dress.ts)
  dressLot(kit, m, stalls);
  return { stalls, colliders: col, trees, mine, door };
}
export const buildLot = (...a: Parameters<typeof buildLotSteps>) => finish(buildLotSteps(...a));

// ------------------------------------------------------------------ parked cars
const KINDS: { kind: TrafficKind; w: number }[] = [{ kind: 'sedan', w: 34 }, { kind: 'suv', w: 30 }, { kind: 'coupe', w: 10 }, { kind: 'pickup', w: 16 }, { kind: 'van', w: 5 }];
const PAINTS = [0xf2f2f0, 0xf2f2f0, 0xe9e9e6, 0x111214, 0x98502f, 0x1c1d20, 0x8d9196, 0x227ab1, 0xb5b8bc, 0x5d6168, 0x2d7775, 0x23395f, 0xb62237, 0xb7a68c, 0x2c4a3a, 0x3f4a59];

/** at most this many parked cars get the detailed model (per kind, the instance buffers are this big) */
const NEAR_CAP = 40;
export class ParkedCars {
  group = new THREE.Group();
  colliders: Collider[] = [];
  count = 0;
  /** one more car in the lot (Cops & Robbers: the computer driver's), drawn in the same instances */
  extra: { x: number; z: number; face: number; paint: number } | null = null;
  /** detailed models for the nearest cars, a 150-triangle stand-in for the rest */
  near = 0;
  /** detailed models only within this many metres of you (Low: a car 70 m off behind the Shed gets the stand-in) */
  nearDist = Infinity;
  private meshes: { kind: TrafficKind; parts: THREE.InstancedMesh[]; far: THREE.InstancedMesh[]; proxy: THREE.InstancedMesh; len: number; wid: number }[] = [];
  private cars: ParkedInstance[] = [];
  private readonly origin = [ORIGIN.x, ORIGIN.z] as const;
  placements() { return placements(this.origin, this.meshes, this.cars); }
  /** where cars will stand (the drive's own parked cars; none when the hour decides) */
  placed() { return this.arrival ? COURT_CARS[this.arrival.site].map((c) => ({ x: c.x - ORIGIN.x, z: c.z - ORIGIN.z })) : []; }
  private lastX = Infinity; private lastZ = Infinity;
  /**
   * quality: the nearest cars' models. farDetail: the rest as the game's phone-quality traffic models (no shadows)
   * rather than 150-triangle stand-ins (Ultra: no box cars anywhere in the lot).
   */
  constructor(private stalls: Stall[], readonly quality: 'phone' | 'high', nearCount: number, readonly farDetail = false, private arrival?: LotArrival, inTurns = false) {
    this.group.name = 'parked-cars';
    this.near = nearCount;
    if (!inTurns) finish(this.steps());
  }
  /** the models, one kind at a time (engine/slices.ts; the constructor does it unless asked for `inTurns`) */
  *steps(): Steps {
    const { arrival, stalls, quality, farDetail } = this;
    const fixed = arrival && COURT_CARS[arrival.site];
    const max = fixed?.length ?? stalls.length;
    const proxyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.3 });
    for (const { kind } of KINDS) {
      if (fixed && !fixed.some(c => c.kind === kind)) continue;
      yield;
      const p = trafficParts(kind, quality, { wheels: true }), mats = trafficMaterials(0xffffff, quality);
      const parts: THREE.InstancedMesh[] = [];
      for (const [geo, mat, name] of [[p.paint, mats.paint, 'paint'], [p.glass, mats.glass, 'glass'], [p.trim, mats.trim, 'trim'], [p.lamps, mats.lamp, 'lamps']] as [THREE.BufferGeometry, THREE.Material, string][]) {
        if (!geo.attributes.position.count) continue;
        const im = new THREE.InstancedMesh(geo, mat, Math.min(max, NEAR_CAP));
        im.name = `parked-${kind}-${name}`; im.count = 0; im.castShadow = name === 'paint' || name === 'trim'; im.receiveShadow = true;
        if (name === 'paint') im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.min(max, NEAR_CAP) * 3), 3);
        this.group.add(im); parts.push(im);
      }
      const proxy = new THREE.InstancedMesh(proxyGeometry(p.spec), proxyMat, max);
      proxy.name = `parked-${kind}-far`; proxy.count = 0; proxy.castShadow = true; proxy.receiveShadow = true;
      proxy.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
      this.group.add(proxy);
      const far: THREE.InstancedMesh[] = [];
      if (farDetail) {
        yield;
        const fp = trafficParts(kind, 'phone', { wheels: true }), fm = trafficMaterials(0xffffff, 'phone');
        for (const [geo, mat, name] of [[fp.paint, fm.paint, 'paint'], [fp.glass, fm.glass, 'glass'], [fp.trim, fm.trim, 'trim'], [fp.lamps, fm.lamp, 'lamps']] as [THREE.BufferGeometry, THREE.Material, string][]) {
          if (!geo.attributes.position.count) continue;
          const im = new THREE.InstancedMesh(geo, mat, max);
          im.name = `parked-${kind}-far-${name}`; im.count = 0; im.castShadow = false; im.receiveShadow = true;
          if (name === 'paint') im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
          this.group.add(im); far.push(im);
        }
      }
      this.meshes.push({ kind, parts, far, proxy, len: p.spec.len, wid: p.spec.wid });
    }
  }
  /** free the instance buffers (the models themselves are the game's, shared) */
  dispose() { this.group.traverse((o) => { if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); }); }
  /** fill a share of the stalls (seeded by the day and hour, so a test can reproduce it); your own stall stays yours */
  fill(share: number, seed: number) {
    const r = rand(seed), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    this.colliders.length = 0; this.cars.length = 0;
    const total = KINDS.reduce((s, k) => s + k.w, 0);
    if (this.arrival) fillArrival(this.arrival, this.origin, this.meshes, this.cars, this.colliders);
    else for (const s of this.stalls) {
      if (s.mine) continue;
      // nearer the gate fills first: people park close
      const near = Math.max(0, 1 - Math.hypot(s.x + 5, s.z - 20) / 90);
      if (r() > share * (0.75 + 0.5 * near)) continue;
      let pick = r() * total, ki = 0;
      while (pick > KINDS[ki].w) { pick -= KINDS[ki].w; ki++; }
      if (s.low && KINDS[ki].kind !== 'sedan' && KINDS[ki].kind !== 'coupe') ki = 0;   // (after the draw, so every other stall's car is as before)
      const k = this.meshes[ki];
      const face = s.face + (r() - 0.5) * 0.06, dx = (r() - 0.5) * 0.3, dz = (r() - 0.5) * 0.25;
      const back = (L.stallD - k.len) / 2 - 0.2;           // pulled in toward the wheel stop
      const zz = s.z + (s.face === 0 ? -back : back) + dz;
      q.setFromAxisAngle(up, face);
      const m = new THREE.Matrix4().compose(new THREE.Vector3(s.x + dx, 0, zz), q, new THREE.Vector3(1, 1, 1));
      this.cars.push({ k: ki, m, c: new THREE.Color().setHex(PAINTS[Math.floor(r() * PAINTS.length)]), x: s.x + dx, z: zz });
      this.colliders.push(box(s.x + dx, zz, k.wid + 0.1, k.len + 0.1, face, 'car', true, true));
    }
    if (this.extra) {
      const e = this.extra, k = Math.max(0, this.meshes.findIndex((m) => m.kind === 'sedan')), M = this.meshes[k];
      this.cars.push({ id: 'tag-rival-car', k, m: new THREE.Matrix4().makeRotationY(e.face).setPosition(e.x, 0, e.z), c: new THREE.Color(e.paint), x: e.x, z: e.z });
      this.colliders.push(box(e.x, e.z, M.wid + 0.1, M.len + 0.1, e.face, 'car', true, true));
    }
    this.count = this.cars.length;
    this.lastX = Infinity;
  }
  /** detailed models for the cars nearest (x, z); re-sorted when you've moved a few metres */
  update(x: number, z: number, force = false) {
    if (!force && Math.hypot(x - this.lastX, z - this.lastZ) < 3) return;
    this.lastX = x; this.lastZ = z;
    for (const k of this.meshes) { for (const im of k.parts) im.count = 0; for (const im of k.far) im.count = 0; k.proxy.count = 0; }
    const order = this.cars.map((c, i) => ({ i, d: Math.hypot(c.x - x, c.z - z) })).sort((a, b) => a.d - b.d);
    order.forEach(({ i, d }, rank) => {
      const c = this.cars[i], k = this.meshes[c.k];
      if (rank < Math.min(this.near, NEAR_CAP) && d < this.nearDist) for (const im of k.parts) { const j = im.count++; im.setMatrixAt(j, c.m); if (im.instanceColor) im.setColorAt(j, c.c); }
      else if (k.far.length) for (const im of k.far) { const j = im.count++; im.setMatrixAt(j, c.m); if (im.instanceColor) im.setColorAt(j, c.c); }
      else { const j = k.proxy.count++; k.proxy.setMatrixAt(j, c.m); k.proxy.setColorAt(j, c.c); }
    });
    for (const k of this.meshes) for (const im of [...k.parts, ...k.far, k.proxy]) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.computeBoundingSphere(); }
  }
}

/** a stand-in for a far parked car, within the 152 triangles the old one had (vertex colour x paint).
 *  (bar-people graphics pass 1, 2026-12-01) It was a box with a dark box on top and 8-sided drums for wheels, 128 of its
 *  152 triangles in the wheels: on Retro Low the lot read as flat boxes. Now the car's own side profile from its spec
 *  (the bumper, the hood, the raked windscreen, the roof, the back glass and the deck, as the detailed model's top line
 *  runs), the glasshouse narrower than the body (tumblehome) with dark glass all round and a painted roof, dark bumper
 *  bands front and back, and lighter wheels: 8-sided, their outer faces and treads only (the inner faces are inside the
 *  body). 140 triangles each kind */
function proxyGeometry(S: { len: number; wid: number; belt: number; roof: number; r: number; track: number; axles: number[]; ws0: number; ws1: number; bl0: number; bl1: number; hood: number; deck: number; sill: number }) {
  const pos: number[] = [], col: number[] = [];
  const zF = -S.len / 2, zR = S.len / 2, W = S.wid / 2, y0 = Math.max(0.16, S.sill * 0.6);
  const tri = (a: number[], b: number[], c: number[], t: number) => { pos.push(...a, ...b, ...c); for (let k = 0; k < 3; k++) col.push(t, t, t); };
  const quad = (a: number[], b: number[], c: number[], d: number[], t: number) => { tri(a, b, c, t); tri(a, c, d, t); };
  // a prism from a side profile [z, y] (front to back over the top), its two sides at +-w(y) facing out, the faces round
  // it; `tints`: each edge's (from point i to i + 1) tint, `skip`: the edges left open; the sides take `side`
  const prism = (prof: [number, number][], w: (y: number) => number, side: number, tints: number[], skip: number[] = []) => {
    const P = prof.map(([z, y]) => new THREE.Vector2(z, y)), tris = THREE.ShapeUtils.triangulateShape(P, []);
    const at = (i: number, s: number) => [s * w(prof[i][1]), prof[i][1], prof[i][0]];
    const area2 = (a: number, b: number, c: number) => (prof[b][0] - prof[a][0]) * (prof[c][1] - prof[a][1]) - (prof[b][1] - prof[a][1]) * (prof[c][0] - prof[a][0]);
    // (a triangle clockwise in (z, y) faces +x)
    for (const [a, b, c] of tris) { const [p, q] = area2(a, b, c) > 0 ? [c, b] : [b, c]; tri(at(a, 1), at(p, 1), at(q, 1), side); tri(at(a, -1), at(q, -1), at(p, -1), side); }
    const ccw = !THREE.ShapeUtils.isClockWise(P);
    for (let i = 0; i < prof.length; i++) {
      if (skip.includes(i)) continue;
      const j = (i + 1) % prof.length;
      if (ccw) quad(at(i, 1), at(j, 1), at(j, -1), at(i, -1), tints[i]); else quad(at(i, -1), at(j, -1), at(j, 1), at(i, 1), tints[i]);
    }
  };
  const PAINT = 1, GLASS = 0.07, DARK = 0.16;
  // the body below the glass: the bumper's dark lower band and the nose, the hood, the belt along the glasshouse, the
  // deck, the tail and its dark lower band (the underside left open)
  const zw = Math.max(S.ws0, zF + 0.6), zb = Math.min(Math.max(S.bl1, zw + 0.8), zR - 0.25), top = Math.max(S.deck, S.belt), yb = y0 + 0.22;
  const lower: [number, number][] = [[zF, y0], [zF, yb], [zF, S.hood - 0.1], [zF + 0.28, S.hood], [zw, S.belt], [zb, S.belt], [zR - 0.15, top], [zR, top - 0.08], [zR, yb], [zR, y0]];
  prism(lower, () => W, PAINT, [DARK, PAINT, PAINT, PAINT, PAINT, PAINT, PAINT, PAINT, DARK, 0], [9]);
  // the glasshouse: windscreen, roof, back glass, narrower at the roof than at the belt
  const zr0 = Math.min(S.ws1, zb - 0.5), zr1 = Math.max(Math.min(S.bl0, zb - 0.05), zr0 + 0.3);
  const glass: [number, number][] = [[zw, S.belt], [zr0, S.roof], [zr1, S.roof], [zb, S.belt]];
  prism(glass, (y) => W * (0.93 - 0.15 * (y - S.belt) / Math.max(0.1, S.roof - S.belt)), GLASS, [GLASS, PAINT, GLASS, 0], [3]);
  // the wheels: 8-sided, the outer face and the tread
  const N = 8, TW = 0.24;
  for (const z of S.axles.slice(0, 2)) for (const s of [-1, 1]) {
    const xo = s * (W - 0.02), xi = s * (W - 0.02 - TW), ring = (x: number) => Array.from({ length: N }, (_, k) => { const a = ((k + 0.5) / N) * Math.PI * 2; return [x, S.r + S.r * Math.cos(a), z + S.r * Math.sin(a)]; });
    const o = ring(xo), i = ring(xi), hub = [xo + s * 0.005, S.r, z];
    for (let k = 0; k < N; k++) {
      const k1 = (k + 1) % N;
      if (s > 0) { tri(hub, o[k], o[k1], 0.3); quad(o[k], i[k], i[k1], o[k1], 0.05); } else { tri(hub, o[k1], o[k], 0.3); quad(o[k], o[k1], i[k1], i[k], 0.05); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** the car you drove there as the builder knows it: any garage car (the Rovente, `rossini-scarlatta`, included: it
 *  parked as a Rossini GT while the venues held their own list of five, cars pass 1), else the Rossini GT */
export const yourCarId = (id: string): CarId => ((CAR_IDS as string[]).includes(id) ? id as CarId : 'rossini-gt');

/** parked and locked: every lamp off (2026-12-21: also the LED strips and the plain glowing parts, which stayed lit).
 *  The builder's lamp materials are lit for driving, and shared, so the parked car gets its own dark copies */
export function lampsOff(g: THREE.Object3D) {
  const off = new Map<THREE.Material, THREE.Material>();
  g.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh || Array.isArray(m.material) || m.name === 'contact-shadow' || (m.material as THREE.Material).userData.parked) return;   // (a body built parked has its lamps down already)
    const mat = m.material as THREE.MeshStandardMaterial, basic = (mat as THREE.Material as THREE.MeshBasicMaterial).isMeshBasicMaterial;
    if (basic && mat.blending === THREE.AdditiveBlending) { m.visible = false; return; }   // (a lamp's haze)
    const glow = mat.emissive ? mat.emissiveIntensity * Math.max(mat.emissive.r, mat.emissive.g, mat.emissive.b) : 0;
    if (!basic && glow <= PARKED_GLOW) return;
    let c = off.get(mat);
    if (!c) {
      const cc = mat.clone(); (cc as THREE.MeshStandardMaterial).envMap = null; cc.name = mat.name + '-off'; c = cc; off.set(mat, c);
      if (basic) { cc.color.multiplyScalar(0.05); cc.toneMapped = true; } else {
        const day = mat.userData.parkedGlow as number | undefined, unit = cc.emissiveIntensity / glow;
        cc.emissiveIntensity = unit * (day ? glowNow(day) : PARKED_GLOW);
        if (day) { dayGlow.push({ m: cc, unit, day }); cc.addEventListener('dispose', () => { const i = dayGlow.findIndex((d) => d.m === cc); if (i >= 0) dayGlow.splice(i, 1); }); }
      }
    }
    m.material = c;
  });
}
export const PARKED_GLOW = 0.03;
// a lamp that shows its drawing when parked by day (the Rovente's arrows, userData.parkedGlow) and is dark at night
const dayGlow: { m: THREE.MeshStandardMaterial; unit: number; day: number }[] = []; let parkedNight = 1;
const glowNow = (day: number) => day + (0.06 - day) * parkedNight;
/** night: 0 by day .. 1 at night, from each venue as its light changes */
export function parkedLampsAt(night: number) { parkedNight = Math.min(1, Math.max(0, night * 2)); for (const d of dayGlow) d.m.emissiveIntensity = d.unit * glowNow(d.day); }
const STEP_SKY = new THREE.Color(0.2, 0.235, 0.3), STEP_GLASS = new THREE.Color(0.135, 0.14, 0.15), STEP_SHADE = 0.7, STEP_SHADE_SILVER = 0;   // (silver held down so far was slate blue at the swap, where the drive's is bright)

/** Low's four plain wheels, faced with a bright lip and ten spokes (some 350 triangles, one draw): the step out of the
 *  car looks along its flank at the front wheel, and the drive's own wheel is there a frame before */
function wheelFaces(axles: number[][], r: number) {
  const pos: number[] = [], q = (x: number, z: number, s: number, c: [number, number][]) => { const p = s > 0 ? c : [...c].reverse(); for (const i of [0, 1, 2, 0, 2, 3]) pos.push(x, r + p[i][1], z - p[i][0]); };
  const at = (a: number, k: number): [number, number] => [Math.cos(a) * r * k, Math.sin(a) * r * k];
  for (const [z, track, w] of axles) for (const s of [1, -1]) {
    const x = s * (track + w / 2 + 0.004), N = 28;
    for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, b = ((i + 1) / N) * Math.PI * 2; q(x, z, s, [at(a, 0.72), at(a, 0.8), at(b, 0.8), at(b, 0.72)]); }
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; q(x - s * 0.012, z, s, [at(a - 0.22, 0.12), at(a - 0.035, 0.73), at(a + 0.035, 0.73), at(a + 0.22, 0.12)]); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xb9bdc2, roughness: 0.45, metalness: 0.2, side: THREE.DoubleSide })); m.name = 'wheel-faces';
  return m;
}
/** The phone's coarse body, its normals faired: each takes the mean of its neighbours' along the skin, `rounds` times, but never across a
 *  crease (70 degrees). A toon paint never showed them; in a lacquer that mirrors the sky each kink of the grid drew as a zigzag (2026-12-28) */
function fairNormals(g: THREE.BufferGeometry, rounds: number) {
  const P = g.attributes.position, N = g.attributes.normal, ix = g.index; if (!ix || !N) return;
  const at = new Map<string, number[]>(), id = new Int32Array(P.count), n: number[] = [];
  for (let i = 0; i < P.count; i++) {
    const k = `${Math.round(P.getX(i) * 1e3)},${Math.round(P.getY(i) * 1e3)},${Math.round(P.getZ(i) * 1e3)}`, x = N.getX(i), y = N.getY(i), z = N.getZ(i);
    let l = at.get(k); if (!l) at.set(k, l = []);
    let j = l.find((q) => n[q * 3] * x + n[q * 3 + 1] * y + n[q * 3 + 2] * z > 0.6); if (j === undefined) { l.push(j = n.length / 3); n.push(x, y, z); }
    id[i] = j;
  }
  let a = new Float32Array(n), b = new Float32Array(n.length);
  const pull = (i: number, j: number) => { const p = i * 3, q = j * 3; if (a[p] * a[q] + a[p + 1] * a[q + 1] + a[p + 2] * a[q + 2] < 0.35) return; b[p] += a[q]; b[p + 1] += a[q + 1]; b[p + 2] += a[q + 2]; };
  for (let r = 0; r < rounds; r++) {
    b.set(a);
    for (let i = 0; i < ix.count; i += 3) { const u = id[ix.getX(i)], v = id[ix.getX(i + 1)], w = id[ix.getX(i + 2)]; pull(u, v); pull(v, u); pull(v, w); pull(w, v); pull(w, u); pull(u, w); }
    for (let i = 0; i < b.length; i += 3) { const l = Math.hypot(b[i], b[i + 1], b[i + 2]) || 1; b[i] /= l; b[i + 1] /= l; b[i + 2] /= l; }
    [a, b] = [b, a];
  }
  for (let i = 0; i < P.count; i++) N.setXYZ(i, a[id[i] * 3], a[id[i] * 3 + 1], a[id[i] * 3 + 2]);
  N.needsUpdate = true;
}
/** your own car in your stall, with its paint (the game's car builder) */
export const yourCar = (...a: Parameters<typeof yourCarSteps>) => finish(yourCarSteps(...a));
export function* yourCarSteps(stall: Stall, car: CarId, paint: number | undefined, quality: 'phone' | 'high', doors?: DoorKind, card?: THREE.Group | null) {
  // (P1d repair: on Low, the phone, a cheaper car: its body as before but four plain wheels, the food trucks' Low
  // tyre and rim scaled to the car's, in place of the garage wheels' turned tyres, machined faces, calipers and
  // discs: about 28k of the car's 62k triangles, and the lot's views were within 1% of the phone's budget)
  const low = quality === 'phone';
  const trim = carFinish();
  const coach = yield* parkedCoachSteps(car, quality);
  yield;
  const g = coach ?? (yield* buildCarSteps({ car, paint: trim.paint?.hex ?? paint, quality, cabin: 'full', wheels: !low, doorMirror: true }));
  yield;
  // a liquid silver body (the OC Halo) and its glass mirror the hour as they do in the drive: the night's lights (unlit, silver
  // under a night sky is navy), by day the sky, the roofs and this scene's own sun
  let sun: THREE.DirectionalLight | null = null; const to = new THREE.Vector3();
  coach?.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh || !['paint', 'glass', 'smoke'].includes(m.name)) return;
    m.onBeforeRender = (_r, scene) => {
      LIQUID.value = Math.min(1, GLOW.b.value.r * 2);
      if (!sun?.parent) { sun = null; scene.traverse((l) => { const d = l as THREE.DirectionalLight; if (d.isDirectionalLight && d.visible && d.intensity > (sun?.intensity ?? 0)) sun = d; }); }
      if (sun) liquidDay({ daylight: 1 - LIQUID.value, sunDir: to.copy(sun.position).sub(sun.target.position), sun });
    }; m.onAfterRender = () => { LIQUID.value = 0; LIQUID_DAY.k.value = 0; }; });
  if (trim.paint && !coach) restyleCar(g, quality, car, { paint: trim.paint.hex, finish: trim.paint.finish });
  if (low && !coach) {
    const A = shapeFor(car).axle, mats = g.userData.materials as Record<string, THREE.Material>, w = truckWheel(0), s = A.r / 0.41;
    const tyre = mats.tyre ?? new THREE.MeshStandardMaterial({ color: 0x1b1b1c, roughness: 0.9 }), rim = (mats.machined ?? mats.rimPaint)?.clone() ?? new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.3, metalness: 0.8 });   // (its own copy: a disc in the wheel's shade, lot57/retro.ts, the other machined parts are not)
    (g.userData.own ??= []).push(rim);
    for (const [z, track, wd] of [[A.zF, A.trackF, A.wF], [A.zR, A.trackR, A.wR]]) for (const out of [1, -1]) {
      for (const [geo, mat, name] of [[w.tyre, tyre, 'tyre-low'], [w.rim, rim, 'rim-low']] as [THREE.BufferGeometry, THREE.Material, string][]) {
        const m = new THREE.Mesh(geo, mat); m.name = name;
        m.position.set(out * track, A.r, z); m.scale.set(wd / 0.256, s, s); m.rotation.y = out > 0 ? 0 : Math.PI;
        g.add(m);
      }
    }
    g.add(wheelFaces([[A.zF, A.trackF, A.wF], [A.zR, A.trackR, A.wR]], A.r));
  }
  yield;
  if (!coach) parkedBody(g,car,quality);
  yield;
  g.position.set(stall.x, 0, stall.z - 0.15);
  g.rotation.y = stall.face;
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh && !o.userData.flat) { o.castShadow = true; o.receiveShadow = true; } });
  lampsOff(g);
  parkedTrim(g, car, trim);
  // (repair round, 2026-12-21) the Rovente's factory paint (candy, flop and the two-tone masks, lit by the drive's own
  // Retro style) drew as a black silhouette on both walking pages, its raised butterfly door a black wedge: here the
  // car wears its colour in the plain paint the other cars use (no shut lines: the mirror-paint path)
  if (car === 'rossini-scarlatta') {
    const mats = g.userData.materials as Record<string, THREE.Material>, hex = trim.paint?.hex ?? paint ?? shapeFor(car).paint;
    const plain = carPaint(hex, quality, 'rossini-gt', trim.paint?.finish ?? null, true), swap = new Map<THREE.Material, THREE.Material>();
    for (const k of ['paint', 'mirrorPaint']) if (mats[k] && mats[k] !== plain) swap.set(mats[k], plain);
    g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !Array.isArray(m.material)) { const n = swap.get(m.material); if (n) m.material = n; } });
    g.userData.materials = { ...mats, paint: plain, mirrorPaint: plain };
  }
  // the OC Hypercar's silver takes the sky's light near the eye on the drive's Retro Low (car.ts retroSkyShade); here it is
  // a toon paint with no sky, and its open door went from pale blue to grey as you stepped out. Every car's door mirror
  // did the same (the drive's shows the sky). The step gives it back. On HD and Ultra it is the other way about: the
  // drive's flank is in its own shade beside you and this page's took the sky's full light, so the step holds it down
  // (car-door-walk.ts), on this page's own copy: the drive's paint is not touched
  if (!coach) {
    const mats = g.userData.materials as Record<string, THREE.Material>, swap = new Map<THREE.Material, THREE.Material>(), mine: THREE.MeshStandardMaterial[] = [], silver = !!mats.paint?.userData.retroSkyShade;
    for (const k of !low ? ['paint', 'mirrorPaint'] : silver ? ['paint', 'mirrorPaint', 'mirror'] : ['mirror']) { const m = mats[k]; if (!m || swap.has(m)) continue;
      const c = m.clone() as THREE.MeshStandardMaterial; c.envMap = null; /* (the drive's reflection probe is on it while this page is built: a map of the other context, black here, so the paint mirrored nothing on foot, 2026-12-28) */ c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.userData.stepGlass = k === 'mirror'; swap.set(m, c); mine.push(c); }
    g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !Array.isArray(m.material)) { const n = swap.get(m.material); if (n) m.material = n; } });
    g.userData.materials = Object.fromEntries(Object.entries(mats).map(([k, m]) => [k, swap.get(m) ?? m]));
    g.userData.stepPaints = mine;   // (the bar's lot adds its own copies: sportsbar/parked.ts lightParkedPlayer)
    const lit = new Map<THREE.Material, THREE.Color>();
    g.userData.stepSky = (k: number) => { for (const m of mine) {
      if (!low) { let c = lit.get(m); if (!c) lit.set(m, c = m.color.clone()); m.color.copy(c).multiplyScalar(1 - (car === 'oc-hyper' ? STEP_SHADE_SILVER : STEP_SHADE) * k); continue; }
      m.emissive.copy(m.userData.stepGlass ? STEP_GLASS : STEP_SKY); m.emissiveIntensity = k; } };
  }
  if (low && !coach) g.children.forEach((o) => { if (o.name !== 'paint') return; const p = o as THREE.Mesh; if (car !== 'oc-hyper') trimSideGlass(p, car); fairNormals(p.geometry, 4); });
  // the driver's door that opens at Get out and Drive on (2026-12-21; preview/car-doors.ts, engine/car-door-walk.ts)
  yield;
  const door = addCarDoor(g, car, doors ?? carDoorKind(car), quality);
  if (card) {
    // (Low: its leather in its plain colour. The toon look steps a grain texture into dark speckles; the drive's is smooth)
    // (the card is lent once a visit and hung again on a rebuilt car: it starts from the cockpit's own materials each time)
    const own = (g.userData.own ??= []) as THREE.Material[];
    for (const o of card.children) {
      const m = o as THREE.Mesh, s = (m.userData.lent ??= m.material) as THREE.MeshStandardMaterial; m.material = s;
      if (low && s.map && s.metalness < 0.5) { const c = s.clone(); c.map = null; m.material = c; own.push(c); }
    }
    // (the cockpit's own materials, lent: named with the car's, so a rebuild of the parked car never lets them go)
    card.children.forEach((o, i) => { (g.userData.materials as Record<string, THREE.Material>)['card' + i] = (o as THREE.Mesh).material as THREE.Material; });
    door?.wear?.(card);
  }
  // (Low: smooth and HD inside the Retro frame, lot57/retro.ts; its contact shadow and the step's stones are the ground's. Drawn before the
  // lot, its paint first: what the body hides, its own cabin and the asphalt, then costs nothing, which pays for its paint)
  const own = g.userData.materials as Record<string, THREE.Material>, vents = new Set([own.louvre, own.louvreFrame, own.slat]);
  g.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh || o.name === 'contact-shadow' || o.parent?.name === 'door-ground') return;
    o.userData.hd = vents.has(m.material as THREE.Material) ? 'vent' : m.material === own.badge ? 'badge' : o.name === 'rim-low' ? 'disc' : true;
    if (!(m.material as THREE.Material).transparent) o.renderOrder = (m.material as THREE.Material).name === 'paint' ? -0.9 : -0.8;
  });
  // (Low has no sun shadow of your car: the patch of shade under it does that job by day too, so it is deeper than the drive's, strongest under the
  // sills and tyres, and only the drive's own at the step)
  const patch = low ? g.getObjectByName('contact-shadow') as THREE.Mesh | undefined : undefined, shade = patch?.material as THREE.Material | undefined;
  if (patch && shade) {
    patch.position.y = 0.032;   // (it lay under the lot's asphalt, 0.02, and its wheel tracks, 0.025: not drawn at all)
    shade.onBeforeCompile = (sh) => { sh.uniforms.uWalk = STEP_U.walk; sh.fragmentShader = 'uniform float uWalk;\n' + sh.fragmentShader.replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\ndiffuseColor.a = mix( 0.9 * pow( diffuseColor.a / opacity, 0.65 ), diffuseColor.a, uWalk );'); };
    shade.customProgramCacheKey = () => 'own-shade';
  }
  // (2026-12-28, memory: the Rovente over the phone's budget on foot) nothing drawn changes: the parts' unused points go, and the hex mesh and
  // the pearl's flakes, 0.3 and 0.1 mm a texel for the garage's close-ups, are here at half size, which is what a walk's distance reads
  yield;
  if (!coach) compactParts(g, card);
  yield;
  if (!low && !coach) {
    const own = (g.userData.own ??= []) as THREE.Material[], hex = new Map<THREE.Material, THREE.MeshStandardMaterial>(), done = new Set<THREE.Material>();
    const letGo = (m: THREE.Material, ...maps: THREE.Texture[]) => m.addEventListener('dispose', () => { for (const t of maps) t.dispose(); });
    g.traverse((o) => {
      const m = o as THREE.Mesh, mat = m.material as THREE.MeshStandardMaterial; if (!m.isMesh || Array.isArray(mat) || !mat.normalMap) return;
      if ((mat.name === 'honeycomb' || mat.name === 'slat') && mat.map) {   // (the car builder's own, shared with the drive: a copy)
        let c = hex.get(mat);
        if (!c) {
          c = mat.clone(); c.onBeforeCompile = mat.onBeforeCompile; c.customProgramCacheKey = mat.customProgramCacheKey; hex.set(mat, c); own.push(c);
          c.envMap = null;   // (the shared one may wear the drive's own reflection just now: black in this page's context)
          letGo(c, c.map = halfMap(mat.map), c.normalMap = halfMap(mat.normalMap));
        }
        m.material = c;
      } else if (!done.has(mat) && ((g.userData.stepPaints as THREE.Material[]).includes(mat) || mat.name === 'paint-off')) {   // (this page's copies already)
        done.add(mat); letGo(mat, mat.normalMap = halfMap(mat.normalMap));
      }
    });
  }
  g.name = 'your-car';
  // (not `tall`: these are low cars, and the third-person camera looks over the roof. Blocked by it, the camera had
  // nowhere to be when you got out in third person: it sat at your head and your character was not drawn, 2026-12-22)
  const collider = box(stall.x, stall.z - 0.15, 2.05, 4.7, stall.face, 'car', false, false);
  return { group: g, collider, door };
}
