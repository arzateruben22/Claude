// The shop, studio and roof terrace live in the same frame and walk grid as the taproom.
// No second world is mounted when crossing Dupont. The stair and landing form the
// only route onto the roof, so a single height field is sufficient.
import * as THREE from 'three';
import type { Kit, Batch, P2, Emitter } from '../../lot57/geom';
import type { Mats } from '../../lot57/mats';
import { poly, seg, circ, type Collider } from '../../lot57/collide';
import { WalkGrid } from '../../lot57/walkgrid';
import { ORIGIN } from '../../lot57/coords';
import { HOUSE_DEF, L, U, V, HALF_W, DEPTH, SHOP_SIGN, STUDIO_POST, postLetters, toGame, toFrame, DUPONT_X, DUPONT_KERB } from './def';

/** frame (u, v) to the page's local metres */
export const loc = (a: number, b: number): P2 => { const [x, z] = toGame(a, b); return [x - ORIGIN.x, z - ORIGIN.z]; };
/** local metres to the frame */
export const frame = (x: number, z: number): P2 => toFrame(x + ORIGIN.x, z + ORIGIN.z);
/** lot57/geom.ts box rotation that lays local x along u and local z along v */
const ROT = Math.atan2(-U[1], U[0]);
const H = L.floorY;
const inR = (r: { a0: number; a1: number; b0: number; b1: number }, a: number, b: number) => a > r.a0 && a < r.a1 && b > r.b0 && b < r.b1;

/** the walk grid with the house's levels: the stair rises along the face, the landing and the studio are on the roof */
export class HouseGrid extends WalkGrid {
  /** Connect the painted crossing to both pavements. On a curbside arrival
   *  the driver can also step around the car to the pavement in either direction. */
  connectDupont(doorZ?: number) {
    const x = DUPONT_X - ORIGIN.x, west = x - DUPONT_KERB, east = x + DUPONT_KERB;
    this.rect(this.region, west - 0.5, -10, east + 1, -6);
    this.rect(this.region, east - 0.5, -28, east + 1, 12);
    if (doorZ !== undefined) this.rect(this.region, west - 0.5, doorZ - 4, east + 1, doorZ + 4);
  }

  height(x: number, z: number) {
    if (x < 95) return super.height(x, z);
    const [a, b] = frame(x, z), st = L.stair;
    if (a > st.a0 && a <= st.a1 && b > st.b0 - 0.05 && b < 0) return H * Math.min(1, (a - st.a0) / (st.a1 - st.a0));
    if (a > st.a1 && a < L.landing.a1 && b > L.landing.b0 - 0.05 && b < L.landing.b1) return H;
    if (a >= L.studio.a0 && a <= L.studio.a1 && b >= L.studio.b0 && b <= L.terrace.b1) return H;
    return super.height(x, z);
  }
}
/** which level a local point is on: the studio, the landing or stair, the shop's front room, or outside */
export function whereIs(x: number, z: number): 'studio' | 'stair' | 'garage' | 'terrace' | 'forecourt' {
  if (x < 95) return 'forecourt';
  const [a, b] = frame(x, z);
  if (inR(L.studio, a, b)) return 'studio';
  if (inR(L.terrace, a, b)) return 'terrace';
  if (a > L.stair.a0 && a < L.landing.a1 && b > L.landing.b0 - 0.05 && b < L.landing.b1) return 'stair';
  if (inR(L.front, a, b)) return 'garage';
  return 'forecourt';
}

/** the forecourt's kerb line on Dupont (frame v at a given u) */
const kerbV = (a: number) => { const [x0] = toGame(a, 0); return (DUPONT_X + DUPONT_KERB - x0) / V[0]; };

export interface HouseWorld {
  colliders: Collider[];
  /** real lights for High and Ultra (local), with when they're lit */
  spots: { x: number; y: number; z: number; c: number; i: number; when: 'night' | 'open' | 'studio' }[];
  /** the walkable region (local rings) */
  region: P2[][];
  /** the key on its hook */
  key: THREE.Object3D | null;
  /** the hand-painted board (its own small texture here; the drive uses vertex-lit lettering) */
  sign: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
}
export interface HouseMats { shop: THREE.Material; lit: THREE.Material; glass: THREE.Material }

// Keep the parked camera moving through the shell, paving, upper floor and
// furniture builds. No partially built room is added to the visible scene.
export async function buildHouse(kit: Kit, m: Mats, hm: HouseMats,
  start?: (part: 'garage' | 'forecourt' | 'studio' | 'furniture') => Promise<void>): Promise<HouseWorld> {
  if (start) await start('garage');
  const shell = kit.get('house-shell', m.concrete, { uv: 3, cast: true });
  const paint = kit.get('house-paint', m.paint, { cast: true });
  const steel = kit.get('house-steel', m.steel, { cast: true });
  const wood = kit.get('house-wood', m.wood, { uv: 2, cast: true });
  const fabric = kit.get('house-fabric', m.rubber, { cast: true });
  const ground = kit.get('house-forecourt', m.concrete, { uv: 4, ao: false });
  const rubber = kit.get('house-tyres', m.tyre, { cast: true });
  const glassB = kit.get('house-glass', hm.glass, { glow: false });
  const litB = kit.get('house-lit', hm.lit, { glow: false });
  const inside = kit.get('house-shop-inside', hm.shop, { glow: false, cast: true });
  const colliders: Collider[] = [];

  const box = (b: Batch, a0: number, a1: number, b0: number, b1: number, y0: number, y1: number, hex: number) => {
    const [x, z] = loc((a0 + a1) / 2, (b0 + b1) / 2);
    b.box(x, (y0 + y1) / 2, z, a1 - a0, y1 - y0, b1 - b0, hex, ROT);
  };
  const P3 = (a: number, b: number, y: number) => { const [x, z] = loc(a, b); return [x, y, z]; };
  const quad = (b: Batch, a0: number, b0: number, a1: number, b1: number, y0: number, y1: number, hex: number) =>
    b.quad(P3(a0, b0, y0), P3(a1, b1, y0), P3(a1, b1, y1), P3(a0, b0, y1), hex);
  const wallSeg = (a0: number, b0: number, a1: number, b1: number, tag = 'wall', dyn = false) => {
    const [x0, z0] = loc(a0, b0), [x1, z1] = loc(a1, b1); return seg(x0, z0, x1, z1, 0.2, tag, true, dyn);
  };
  const solid = (a0: number, a1: number, b0: number, b1: number, tag: string, tall = false) =>
    colliders.push(poly([loc(a0, b0), loc(a1, b0), loc(a1, b1), loc(a0, b1)], tag, tall));
  const cylAt = (b: Batch, a: number, v: number, y0: number, r0: number, r1: number, h: number, seg: number, hex: number) => { const [x, z] = loc(a, v); b.cyl(x, y0, z, r0, r1, h, seg, hex); };

  // ---------------------------------------------------------------- the shop's shell (the front room cut out of it)
  const stucco = 0xd8c6a2, trim = 0x2e4a3c, F = L.front;
  box(shell, -HALF_W, F.a0, 0, DEPTH, 0, H, stucco);
  box(shell, F.a1, HALF_W, 0, DEPTH, 0, H, stucco);
  box(shell, F.a0, F.a1, F.b1, DEPTH, 0, H, stucco);
  box(shell, F.a0, F.a1, 0, F.b1, 3.6, H, stucco);                         // the front room's ceiling and the roof over it
  // the front room's lining: floor, ceiling and three walls, lit by the shop's own light while it's open
  box(inside, F.a0, F.a1, 0.2, F.b1, -0.02, 0.015, 0x8a8780);
  box(inside, F.a0, F.a1, 0.2, F.b1, 3.56, 3.6, 0xe9e4d8);
  box(inside, F.a0, F.a0 + 0.02, 0.2, F.b1, 0, 3.56, 0xd9d2c0); box(inside, F.a1 - 0.02, F.a1, 0.2, F.b1, 0, 3.56, 0xd9d2c0);
  box(inside, F.a0, F.a1, F.b1 - 0.02, F.b1, 0, 3.56, 0xd9d2c0);
  box(inside, F.a0, F.a1, F.b1 - 0.03, F.b1 - 0.02, 0, 1.1, 0x2e4a3c);
  // the face over the front room: piers between the bay, the window and the door; the window's sill; the false front
  for (const [a0, a1] of [[F.a0, L.bay.a0], [L.bay.a1, 0.2], [3.8, L.door.a0], [L.door.a1, F.a1]] as const) box(shell, a0, a1, 0, 0.2, 0, 3.6, stucco);
  box(shell, L.bay.a0, L.bay.a1, 0, 0.2, L.bay.h, 3.6, stucco);
  box(shell, 0.2, 3.8, 0, 0.2, 0, 0.9, stucco); box(shell, 0.2, 3.8, 0, 0.2, 2.6, 3.6, stucco);
  box(shell, L.door.a0, L.door.a1, 0, 0.2, L.door.h, 3.6, stucco);
  box(paint, 0.15, 3.85, -0.06, 0.02, 0.82, 0.9, trim);
  quad(glassB, 0.2, 0.1, 3.8, 0.1, 0.9, 2.6, 0xffffff);
  box(shell, -15.5, 0.5, -0.1, 0.3, H, 5.2, stucco);
  box(paint, -15.6, 0.6, -0.16, 0.36, 5.2, 5.36, 0xf0e6cc);
  box(paint, -HALF_W - 0.05, HALF_W + 0.05, -0.08, 0.05, H + 0.45, H + 0.6, 0xf0e6cc);
  for (const [a0, a1, b0, b1] of [[-HALF_W, HALF_W, DEPTH - 0.25, DEPTH], [-HALF_W, -HALF_W + 0.25, 0, DEPTH], [HALF_W - 0.25, HALF_W, 0, DEPTH], [-HALF_W, L.studio.a0, 0, 0.25], [L.studio.a1, HALF_W, 0, 0.25]] as const)
    box(shell, a0, a1, b0, b1, H, H + 0.5, stucco);
  for (const [a0, a1] of [[-HALF_W, L.bay.a0], [L.bay.a1, L.door.a0], [L.door.a1, HALF_W]]) box(paint, a0, a1, -0.03, 0, 0, 0.6, 0x8c7c62);
  // the board, its frame, and the dark neon spot over the side door
  box(paint, L.sign.a - L.sign.w / 2 - 0.12, L.sign.a + L.sign.w / 2 + 0.12, -0.2, -0.1, L.sign.y - L.sign.h / 2 - 0.1, L.sign.y + L.sign.h / 2 + 0.1, trim);
  box(paint, L.neon.a0, L.neon.a1, -0.14, -0.04, L.neon.y - 0.25, L.neon.y + 0.25, 0x2b2826);
  for (let i = 0; i < 5; i++) box(paint, L.neon.a0 + 0.25 + i * 0.47, L.neon.a0 + 0.55 + i * 0.47, -0.17, -0.13, L.neon.y - 0.16, L.neon.y + 0.16, 0x5b3030);
  let sign: HouseWorld['sign'];
  {
    const s = L.sign, map = signTexture();
    const mat = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.08, roughness: 0.7 });
    sign = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), mat); sign.name = 'house-sign';
    // (the plane faces +z: turned to face out of the shop, -v, its +x runs along -u, left to right as you face it)
    const [x, z] = loc(s.a, -0.215); sign.position.set(x, s.y, z); sign.rotation.y = Math.atan2(-V[0], -V[1]);
    sign.castShadow = false; sign.receiveShadow = true;
  }
  // the second bay stays closed; the first bay and side door remain open
  const bayDoor = (b: Batch, bay: { a0: number; a1: number; h: number }) => {
    box(b, bay.a0, bay.a1, -0.06, 0.02, 0, bay.h, 0x8c9298);
    for (let y = 0.3; y < bay.h; y += 0.38) box(b, bay.a0, bay.a1, -0.08, -0.05, y, y + 0.05, 0x6e747a);
  };
  bayDoor(paint, L.bay2);
  for (const bay of [L.bay, L.bay2]) box(paint, bay.a0 - 0.2, bay.a1 + 0.2, -0.45, 0, bay.h, bay.h + 0.4, trim);
  box(steel, L.bay.a0, L.bay.a1, -0.4, -0.05, L.bay.h - 0.15, L.bay.h + 0.02, 0x707880);
  box(steel, L.door.a0 + 0.02, L.door.a0 + 0.07, 0.12, 1.0, 0, L.door.h, 0x3a5a76);
  for (const [a0, a1] of [[-HALF_W, L.bay.a0], [L.bay.a1, L.door.a0], [L.door.a1, L.stair.a1]] as const) colliders.push(wallSeg(a0, 0.05, a1, 0.05, a0 > 0 && a1 < L.door.a0 ? 'glass' : 'wall'));
  colliders.push(wallSeg(L.landing.a1, 0.05, HALF_W, 0.05), wallSeg(F.a0, 0, F.a0, F.b1), wallSeg(F.a1, 0, F.a1, F.b1), wallSeg(F.a0, F.b1, F.a1, F.b1));
  // inside: the counter, the lift, the racks of tyres, the compressor, a strip light
  const C = L.counter;
  box(inside, C.a0, C.a1, C.b - 0.3, C.b + 0.3, 1.0, 1.06, 0x9a6b43);
  box(inside, C.a0 + 0.05, C.a1 - 0.05, C.b - 0.26, C.b + 0.26, 0, 1.0, 0x2e4a3c);
  box(inside, C.a0 + 0.4, C.a0 + 0.75, C.b - 0.2, C.b + 0.1, 1.06, 1.36, 0x2a2b2d);   // the till
  solid(C.a0, C.a1, C.b - 0.3, C.b + 0.3, 'counter');
  // A low display platform leaves the sightline from the counter clear. The drivable car stays outside.
  box(inside, -4.32, -1.68, 1.75, 7.25, 0.01, 0.22, 0x26343e);
  for (const a of [-4.25, -1.85]) box(inside, a - 0.04, a + 0.04, 1.86, 7.14, 0.22, 0.24, 0xffc445);
  solid(-4.32, -1.68, 1.75, 7.25, 'car');
  const rack = (a0: number, a1: number, b0: number, b1: number, alongU: boolean) => {
    for (const y of [0.05, 0.95, 1.85]) box(inside, a0, a1, b0, b1, y, y + 0.05, 0x55595e);
    for (const [a, b] of [[a0, b0], [a1, b0], [a0, b1], [a1, b1]]) box(inside, a - 0.03, a + 0.03, b - 0.03, b + 0.03, 0, 2.6, 0x3b4045);
    const n = Math.floor(((alongU ? a1 - a0 : b1 - b0) - 0.2) / 0.28);
    for (const y of [0.42, 1.32, 2.22]) for (let i = 0; i < n; i++) {
      const t = 0.24 + i * 0.28, a = alongU ? a0 + t : (a0 + a1) / 2, b = alongU ? (b0 + b1) / 2 : b0 + t;
      const [x, z] = loc(a, b), [dx, dz] = alongU ? [U[0] * 0.1, U[1] * 0.1] : [(toGame(0, 1)[0] - toGame(0, 0)[0]) * 0.1, (toGame(0, 1)[1] - toGame(0, 0)[1]) * 0.1];
      rubber.tube([x - dx, y, z - dz], [x + dx, y, z + dz], 0.34, 10, 0x1b1b1c);
    }
    solid(a0, a1, b0, b1, 'shelf');
  };
  rack(-1.9, 3.1, 8.35, 8.9, true);
  rack(-5.95, -5.4, 4.0, 8.0, false);
  box(inside, 6.9, 7.7, 7.4, 8.2, 0, 0.9, 0xa8352a); solid(6.9, 7.7, 7.4, 8.2, 'tank');
  for (const a of [-2.5, 4.6]) box(inside, a - 1.0, a + 1.0, 4.42, 4.58, 3.5, 3.56, 0xfffdf6);
  // a calendar and a framed photo on the back wall, a clock over the counter
  box(inside, 0.4, 1.0, F.b1 - 0.05, F.b1 - 0.03, 1.5, 2.3, 0xf4efe4); box(inside, 0.45, 0.95, F.b1 - 0.055, F.b1 - 0.05, 1.9, 2.25, 0xa8352a);
  box(inside, 5.6, 6.2, F.b1 - 0.05, F.b1 - 0.03, 1.6, 2.05, 0x6e4a2e);

  if (start) await start('forecourt');
  // ---------------------------------------------------------------- the forecourt
  const fa0 = L.forecourt.a0, fa1 = L.forecourt.a1;
  const paving = (a: number[], b: number[], c: number[], d: number[], colour: number) => ground.quadTo(a,b,c,d,[0,1,0],colour);
  paving(P3(fa0, kerbV(fa0), 0.012), P3(fa1, kerbV(fa1), 0.012), P3(fa1, 0, 0.012), P3(fa0, 0, 0.012), 0xa39d92);
  const ca = L.car.a, ha = L.apron.half;
  paving(P3(ca - ha, kerbV(ca), 0.016), P3(ca + ha, kerbV(ca), 0.016), P3(ca + ha, L.apron.end + 3, 0.016), P3(ca - ha, L.apron.end + 3, 0.016), 0x8f8a80);
  for (const s of [-1.35, 1.35]) paving(P3(ca + s - 0.06, L.car.b - 2.9, 0.02), P3(ca + s + 0.06, L.car.b - 2.9, 0.02), P3(ca + s + 0.06, L.car.b + 2.7, 0.02), P3(ca + s - 0.06, L.car.b + 2.7, 0.02), 0xe8e4d8);
  paving(P3(ca - 1.41, L.car.b + 2.64, 0.02), P3(ca + 1.41, L.car.b + 2.64, 0.02), P3(ca + 1.41, L.car.b + 2.76, 0.02), P3(ca - 1.41, L.car.b + 2.76, 0.02), 0xe8e4d8);
  for (const s of [-ha + 0.3, ha - 0.3]) for (const v of [-11, -7, -3.4]) { cylAt(paint, ca + s, v, 0, 0.09, 0.09, 0.95, 8, 0xd9b43a); const [x, z] = loc(ca + s, v); colliders.push(circ(x, z, 0.1, 'bollard')); }
  for (const o of HOUSE_DEF.objects) {
    const [a, v] = o.at;
    if (o.type === 'tyres') {
      const n = Number(o.opts?.n ?? 4);
      for (let k = 0; k < n; k++) { cylAt(rubber, a, v, k * 0.21, 0.33, 0.33, 0.2, 14, 0x1b1b1c); cylAt(rubber, a, v, k * 0.21 + 0.2, 0.2, 0.2, 0.012, 10, 0x0b0b0c); }
      const [x, z] = loc(a, v); colliders.push(circ(x, z, 0.36, 'tyres', false));
    } else if (o.type === 'air') { box(paint, a - 0.2, a + 0.2, v - 0.15, v + 0.15, 0, 1.3, 0xa8352a); box(paint, a - 0.14, a + 0.14, v - 0.18, v - 0.15, 0.85, 1.15, 0xf0e6cc); solid(a - 0.2, a + 0.2, v - 0.15, v + 0.15, 'post'); }
    else if (o.type === 'mailbox') { box(steel, a - 0.04, a + 0.04, v - 0.04, v + 0.04, 0, 1.0, 0x3b4045); box(paint, a - 0.24, a + 0.24, v - 0.16, v + 0.16, 1.0, 1.32, trim); box(paint, a - 0.2, a - 0.17, v - 0.17, v - 0.1, 1.2, 1.45, 0xa8352a); const [x, z] = loc(a, v); colliders.push(circ(x, z, 0.2, 'post')); }
  }
  { cylAt(steel, -11, -14, 0, 0.09, 0.07, 6.2, 8, 0x777e80); box(steel, -11.3, -10.7, -14.15, -13.85, 6.1, 6.25, 0x5f6368); const [x, z] = loc(-11, -14); colliders.push(circ(x, z, 0.12, 'pole')); }

  // Seen coming north and south, including while crossing from the yard.
  // Channel 1 belongs to the street and stays lit outside taproom hours.
  {
    const x = STUDIO_POST.x - ORIGIN.x, z = STUDIO_POST.z - ORIGIN.z;
    steel.box(x, 1.38, z, 0.12, 2.76, 0.12, 0x3b4045);
    colliders.push(circ(x, z, 0.12, 'pole'));
    paint.box(x, 2.93, z, 3.64, 0.98, 0.12, trim);
    paint.emit = [0, 2.2, 0];
    paint.box(x, 3.47, z, 3.66, 0.08, 0.16, 0x93e0d5);
    postLetters((x0, x1, y0, y1, worldZ) => {
      const l=x0-ORIGIN.x, r=x1-ORIGIN.x, v=worldZ-ORIGIN.z;
      paint.quad([l,y0,v], [r,y0,v], [r,y1,v], [l,y1,v], 0xf7ebbc);
    });
    paint.emit = null;
  }
  // The marked crossing joins both kerbs. Keep it level with the rest of Dupont.
  const bars = kit.get('markings', m.marking, { ao: false });
  for (let i = -7; i <= 7; i++) {
    const x = DUPONT_X - ORIGIN.x + i;
    bars.ribbon([[x, -9.75], [x, -6.25]], 0.5, 0.047, 0xeee9dc);
  }
  // ---------------------------------------------------------------- the stair and landing
  const st = L.stair, ld = L.landing, n = 21, run = (st.a1 - st.a0) / n, rise = H / n;
  for (let i = 0; i < n; i++) box(steel, st.a0 + i * run, st.a0 + (i + 1) * run + 0.02, st.b0, st.b1, (i + 1) * rise - 0.05, (i + 1) * rise, 0x4a4f55);
  for (const v of [st.b0 - 0.04, st.b1]) {
    const [x0, z0] = loc(st.a0, v), [x1, z1] = loc(st.a1, v), a = [x0, 0, z0], b = [x1, H - 0.3, z1], c = [x1, H, z1], d = [x0, 0.3, z0];
    steel.quad(a, b, c, d, 0x3b4045); steel.quad(d, c, b, a, 0x3b4045);
  }
  { const [x0, z0] = loc(st.a0, st.b0 - 0.02), [x1, z1] = loc(st.a1, st.b0 - 0.02); steel.tube([x0, 1.0, z0], [x1, H + 1.0, z1], 0.025, 6, 0x3b4045); }
  box(steel, ld.a0, ld.a1, ld.b0, ld.b1, H - 0.15, H, 0x4a4f55);
  for (const [a, v] of [[ld.a0, ld.b0], [ld.a1, ld.b0], [st.a0 + 0.05, st.b0]] as const) box(steel, a - 0.05, a + 0.05, v - 0.05, v + 0.05, 0, H, 0x3b4045);
  box(steel, ld.a0, ld.a1, ld.b0 - 0.03, ld.b0 + 0.03, H + 0.95, H + 1.0, 0x3b4045);
  box(steel, ld.a1 - 0.03, ld.a1 + 0.03, ld.b0, 0.4, H + 0.95, H + 1.0, 0x3b4045);
  for (let a = ld.a0 + 0.5; a < ld.a1; a += 0.5) box(steel, a - 0.015, a + 0.015, ld.b0 - 0.015, ld.b0 + 0.015, H, H + 0.97, 0x3b4045);
  for (let v = ld.b0 + 0.5; v < 0.4; v += 0.5) box(steel, ld.a1 - 0.015, ld.a1 + 0.015, v - 0.015, v + 0.015, H, H + 0.97, 0x3b4045);
  colliders.push(wallSeg(st.a0, st.b0, st.a1, st.b0, 'rail'), wallSeg(st.a1, st.b0, ld.a0, ld.b0, 'rail'), wallSeg(ld.a0, ld.b0, ld.a1, ld.b0, 'rail'), wallSeg(ld.a1, ld.b0, ld.a1, 0.45, 'rail'));
  if (start) await start('studio');
  // ---------------------------------------------------------------- the studio
  const sd = L.studio, top = L.top - 0.3, siding = 0xe9dfc9, CEIL = H + L.ceil;
  const studioWall = (a0: number, b0: number, a1: number, b1: number, openings: { s0: number; s1: number; y0: number; y1: number }[]) => {
    // (pieces round each opening, as boxes 0.15 m thick)
    const len = Math.hypot(a1 - a0, b1 - b0), alongU = Math.abs(a1 - a0) > Math.abs(b1 - b0);
    const piece = (s0: number, s1: number, y0: number, y1: number) => {
      if (s1 - s0 < 0.01 || y1 - y0 < 0.01) return;
      if (alongU) box(paint, a0 + s0, a0 + s1, b0 - 0.075, b0 + 0.075, y0, y1, siding);
      else box(paint, a0 - 0.075, a0 + 0.075, b0 + s0, b0 + s1, y0, y1, siding);
    };
    let s = 0;
    for (const o of [...openings].sort((p, q) => p.s0 - q.s0)) { piece(s, o.s0, H, top); piece(o.s0, o.s1, H, H + o.y0); piece(o.s0, o.s1, H + o.y1, top); s = o.s1; }
    piece(s, len, H, top);
  };
  const ww = L.westWindow, ew = L.eastWindow, dr = L.studioDoor, patio = L.patioDoor;
  studioWall(sd.a0, sd.b0, sd.a1, sd.b0, [{ s0: dr.a0 - sd.a0, s1: dr.a1 - sd.a0, y0: 0, y1: 2.1 }, { s0: ww.a0 - sd.a0, s1: ww.a1 - sd.a0, y0: ww.y0, y1: ww.y1 }]);
  studioWall(sd.a0, sd.b1, sd.a1, sd.b1, [{ s0: ew.a0 - sd.a0, s1: ew.a1 - sd.a0, y0: ew.y0, y1: ew.y1 }, { s0: patio.a0 - sd.a0, s1: patio.a1 - sd.a0, y0: 0, y1: 2.2 }]);
  studioWall(sd.a0, sd.b0, sd.a0, sd.b1, []);
  studioWall(sd.a1, sd.b0, sd.a1, sd.b1, []);
  box(paint, sd.a0 - 0.3, sd.a1 + 0.3, sd.b0 - 0.35, sd.b1 + 0.3, top, L.top, 0x4a4440);
  box(paint, sd.a0 + 0.07, sd.a1 - 0.07, sd.b0 + 0.07, sd.b1 - 0.07, CEIL, CEIL + 0.04, 0xf4efe4);
  box(wood, sd.a0 + 0.07, sd.a1 - 0.07, sd.b0 + 0.07, sd.b1 - 0.07, H, H + 0.03, 0xb88d5e);
  // the studio's windows: clear from inside; from outside dark glass by day and the room's light after dark
  quad(glassB, ww.a0, sd.b0, ww.a1, sd.b0, H + ww.y0, H + ww.y1, 0xffffff);
  quad(glassB, ew.a0, sd.b1, ew.a1, sd.b1, H + ew.y0, H + ew.y1, 0xffffff);
  // (a quad from a0 to a1 faces +v: the west pane's lit face runs a1 to a0, out to the forecourt)
  quad(litB, ww.a1, sd.b0 - 0.08, ww.a0, sd.b0 - 0.08, H + ww.y0, H + ww.y1, 0xffffff);
  quad(litB, ew.a0, sd.b1 + 0.08, ew.a1, sd.b1 + 0.08, H + ew.y0, H + ew.y1, 0xffffff);
  for (const [w, v] of [[ww, sd.b0], [ew, sd.b1]] as const) { box(paint, w.a0 - 0.05, w.a1 + 0.05, v - 0.1, v + 0.1, H + w.y0 - 0.05, H + w.y0, 0xf4efe4); box(paint, (w.a0 + w.a1) / 2 - 0.02, (w.a0 + w.a1) / 2 + 0.02, v - 0.03, v + 0.03, H + w.y0, H + w.y1, 0xf4efe4); }
  // the door, standing open into the room, and its frame
  box(paint, dr.a0 + 0.02, dr.a0 + 0.07, sd.b0 + 0.08, sd.b0 + 0.95, H, H + 2.08, 0x3a5a76);
  box(paint, dr.a0 - 0.06, dr.a1 + 0.06, sd.b0 - 0.1, sd.b0 + 0.1, H + 2.1, H + 2.18, 0xf4efe4);
  colliders.push(wallSeg(sd.a0, sd.b0, dr.a0, sd.b0), wallSeg(dr.a1, sd.b0, sd.a1, sd.b0), wallSeg(sd.a0, sd.b1, patio.a0, sd.b1), wallSeg(patio.a1, sd.b1, sd.a1, sd.b1), wallSeg(sd.a0, sd.b0, sd.a0, sd.b1), wallSeg(sd.a1, sd.b0, sd.a1, sd.b1));
  // On the roof, a timber deck, amber string bulbs, an upholstered bench and slatted gallery wall.
  const t = L.terrace;
  for (let i = 0; i < 16; i++) box(wood, t.a0 + i * 0.5, t.a0 + i * 0.5 + 0.49, t.b0, t.b1, H, H + 0.03, i % 3 ? 0xb58555 : 0xaa7654);
  for (const a of [t.a0, t.a1]) {
    box(steel, a - 0.04, a + 0.04, t.b0, t.b1, H + 1, H + 1.07, 0x344456);
    for (let b = t.b0; b < t.b1; b += 0.45) box(steel, a - 0.02, a + 0.02, b, b + 0.03, H, H + 1, 0x344456);
    colliders.push(wallSeg(a, t.b0, a, t.b1, 'rail'));
  }
  box(paint, t.a0, t.a1, 11.91, 12, H, H + 1, 0xe9dbc6);
  for (let i = 0; i < 15; i++) box(wood, 14.5 + 0.2 * i, 14.66 + 0.2 * i, 11.8, 11.9, H, H + 2.5, 0x835639);
  colliders.push(wallSeg(t.a0, 11.85, t.a1, 11.85, 'rail'));
  box(wood, 12.35, 13.2, 7.8, 10.8, H, H + 0.35, 0x77432b);
  box(fabric, 12.4, 13.21, 7.8, 10.8, H + 0.35, H + 0.5, 0x2c989a);
  box(fabric, 12.4, 12.55, 7.8, 10.8, H + 0.5, H + 0.94, 0x246c7b);
  solid(12.35, 13.21, 7.8, 10.8, 'bench');
  for (const a of [12.3, 19.7]) box(steel, a - 0.025, a + 0.025, 11.5, 11.55, H, H + 2.7, 0x344456);
  box(steel, 12.3, 19.7, 11.5, 11.54, H + 2.66, H + 2.7, 0x344456);
  for (let a = 12.6; a < 19.6; a += 0.56) cylAt(litB, a, 11.52, H + 2.55, 0.06, 0.04, 0.11, 6, 0xffddad);
  if (start) await start('furniture');
  // the furniture and the six starter pieces (def.ts objects)
  const at = (o: { at: P2 }) => o.at;
  let key: THREE.Object3D | null = null;
  for (const o of HOUSE_DEF.objects) {
    const [a, v] = at(o), y0 = H + Number(o.opts?.y ?? 0);
    switch (o.type) {
      case 'bed': {
        box(wood, a - 1.0, a + 1.0, v - 0.8, v + 0.8, H, H + 0.35, 0x8a5f3c);
        box(fabric, a - 0.95, a + 0.95, v - 0.75, v + 0.75, H + 0.35, H + 0.55, 0xeae6dc);
        box(fabric, a - 0.6, a + 0.97, v - 0.78, v + 0.78, H + 0.55, H + 0.62, 0x4f7a8c);
        for (const s of [-0.38, 0.38]) box(fabric, a + 0.6, a + 0.92, v + s - 0.3, v + s + 0.3, H + 0.55, H + 0.7, 0xf6f2ea);
        box(wood, a + 0.97, a + 1.05, v - 0.82, v + 0.82, H, H + 1.05, 0x6e4a2e);
        solid(a - 1.0, a + 1.05, v - 0.82, v + 0.82, 'bed'); break;
      }
      case 'couch': {
        box(fabric, a - 0.45, a + 0.45, v - 1.0, v + 1.0, H + 0.1, H + 0.45, 0x9a5a3a);
        box(fabric, a + 0.25, a + 0.45, v - 1.0, v + 1.0, H + 0.45, H + 0.85, 0x8a4f33);
        for (const s of [-1, 1]) box(fabric, a - 0.45, a + 0.45, v + s * 1.0 - 0.1, v + s * 1.0 + 0.1, H + 0.1, H + 0.65, 0x8a4f33);
        for (const s of [-0.5, 0.5]) box(fabric, a - 0.4, a + 0.25, v + s - 0.45, v + s + 0.45, H + 0.45, H + 0.55, 0xa86a48);
        solid(a - 0.45, a + 0.45, v - 1.1, v + 1.1, 'bench'); break;
      }
      case 'rug': box(fabric, a - 1.0, a + 1.0, v - 1.3, v + 1.3, H + 0.03, H + 0.045, 0xc9a66b); break;
      case 'coffee-table': {
        box(wood, a - 0.35, a + 0.35, v - 0.55, v + 0.55, H + 0.38, H + 0.42, 0x6e4a2e);
        for (const [p, q] of [[-0.3, -0.5], [0.3, -0.5], [-0.3, 0.5], [0.3, 0.5]]) box(wood, a + p - 0.025, a + p + 0.025, v + q - 0.025, v + q + 0.025, H, H + 0.38, 0x5a3c25);
        solid(a - 0.35, a + 0.35, v - 0.55, v + 0.55, 'table'); break;
      }
      case 'kitchenette': {
        box(paint, a - 0.33, a + 0.33, v - 1.6, v + 1.0, H, H + 0.88, 0x3d5a4a);
        box(paint, a - 0.35, a + 0.36, v - 1.62, v + 1.02, H + 0.88, H + 0.92, 0xd8d2c4);
        box(steel, a - 0.22, a + 0.2, v - 0.9, v - 0.4, H + 0.86, H + 0.925, 0x9aa0a5);         // the sink
        box(paint, a - 0.25, a + 0.22, v + 0.2, v + 0.8, H + 0.92, H + 0.95, 0x1d1e20);          // two rings
        box(paint, a - 0.33, a + 0.0, v - 1.6, v + 1.0, H + 1.5, H + 2.2, 0x3d5a4a);             // the cupboards above
        box(paint, a - 0.33, a + 0.33, v + 1.05, v + 1.7, H, H + 1.45, 0xe8e8e4);                // a small fridge
        solid(a - 0.36, a + 0.36, v - 1.62, v + 1.7, 'counter'); break;
      }
      case 'desk': {
        box(wood, a - 0.75, a + 0.75, v - 0.32, v + 0.32, H + 0.72, H + 0.76, 0x9a6b43);
        for (const [p, q] of [[-0.7, -0.27], [0.7, -0.27], [-0.7, 0.27], [0.7, 0.27]]) box(steel, a + p - 0.02, a + p + 0.02, v + q - 0.02, v + q + 0.02, H, H + 0.72, 0x3b4045);
        solid(a - 0.75, a + 0.75, v - 0.32, v + 0.32, 'table'); break;
      }
      case 'chair': {
        box(fabric, a - 0.24, a + 0.24, v - 0.24, v + 0.24, H + 0.44, H + 0.5, 0x2e4a3c);
        box(fabric, a - 0.24, a + 0.24, v - 0.3, v - 0.24, H + 0.5, H + 0.95, 0x2e4a3c);
        cylAt(steel, a, v, H, 0.03, 0.03, 0.44, 6, 0x3b4045);
        { const [x, z] = loc(a, v); colliders.push(circ(x, z, 0.26, 'chair')); } break;
      }
      case 'starter': {
        const piece = String(o.opts?.piece);
        if (piece === 'doormat') box(fabric, a - 0.4, a + 0.4, v - 0.26, v + 0.26, H, H + 0.015, 0x6b4a2b);
        else if (piece === 'desk-lamp') { cylAt(steel, a, v, y0, 0.08, 0.08, 0.02, 10, 0x2e4a3c); const [x, z] = loc(a, v), [x1, z1] = loc(a + 0.1, v - 0.12); steel.tube([x, y0, z], [x1, y0 + 0.38, z1], 0.012, 5, 0x2e4a3c); cylAt(paint, a + 0.1, v - 0.12, y0 + 0.28, 0.11, 0.05, 0.12, 10, 0x2e4a3c); }
        else if (piece === 'key-hook') {
          box(wood, a - 0.15, a + 0.15, v - 0.02, v + 0.03, y0, y0 + 0.06, 0x6e4a2e);
          for (const s of [-0.08, 0.08]) box(steel, a + s - 0.008, a + s + 0.008, v + 0.02, v + 0.06, y0 - 0.02, y0 + 0.02, 0xc9a227);
          // the studio's key on its hook
          const kg = new THREE.Group(); kg.name = 'house-key';
          const km = new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.3, metalness: 0.9 });
          const bow = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.005, 6, 12), km), blade = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.05, 0.004), km);
          bow.position.y = 0; blade.position.y = -0.04; kg.add(bow, blade);
          const [x, z] = loc(a - 0.08, v + 0.06); kg.position.set(x, y0 - 0.03, z); kg.rotation.y = ROT;
          key = kg;
        }
        else if (piece === 'cork-board') { box(wood, a - 0.5, a + 0.5, v - 0.01, v + 0.03, y0, y0 + 0.7, 0x6e4a2e); box(fabric, a - 0.46, a + 0.46, v + 0.03, v + 0.04, y0 + 0.04, y0 + 0.66, 0xb98a55); for (const [p, q, c] of [[-0.25, 0.45, 0xf4efe4], [0.1, 0.3, 0xe8d36a], [0.28, 0.5, 0xf4efe4]] as const) box(paint, a + p - 0.1, a + p + 0.1, v + 0.04, v + 0.045, y0 + q - 0.12, y0 + q + 0.1, c); }
        else if (piece === 'wall-clock') { const [x, z] = loc(a, v), [x1, z1] = loc(a + 0.04, v); paint.tube([x, y0, z], [x1, y0, z1], 0.16, 16, 0xf4efe4); const [x2, z2] = loc(a + 0.045, v); paint.tube([x1, y0, z1], [x2, y0, z2], 0.17, 16, 0x2e4a3c);
          // (its face: the tubes are open at their ends)
          for (let i = 0; i < 8; i++) { const P = (k: number) => { const t = (k / 16) * Math.PI * 2, [px, pz] = loc(a + 0.042, v + Math.cos(t) * 0.17); return [px, y0 + Math.sin(t) * 0.17, pz]; }, [cx, cz] = loc(a + 0.042, v); paint.quadTo([cx, y0, cz], P(i * 2), P(i * 2 + 1), P(i * 2 + 2), [x2 - x, 0, z2 - z], 0xf4efe4); }
          box(paint, a + 0.045, a + 0.05, v - 0.006, v + 0.006, y0, y0 + 0.11, 0x1d1e20); box(paint, a + 0.045, a + 0.05, v - 0.08, v + 0.006, y0 - 0.006, y0 + 0.006, 0x1d1e20); }
        else if (piece === 'potted-plant') { cylAt(paint, a, v, H, 0.16, 0.2, 0.38, 12, 0xb5653f); for (let i = 0; i < 7; i++) { const t = (i / 7) * Math.PI * 2, [x, z] = loc(a, v), [x1, z1] = loc(a + Math.cos(t) * 0.32, v + Math.sin(t) * 0.32); fabric.tube([x, H + 0.36, z], [x1, H + 0.9 + (i % 3) * 0.12, z1], 0.06, 4, 0x4f7a3a); } const [x, z] = loc(a, v); colliders.push(circ(x, z, 0.24, 'plant')); }
        break;
      }
    }
  }
  // Narrow trim outlines plaster sections and makes the openings legible from the stairs.
  for (const a of [12.1, 19.9]) box(wood, a - 0.04, a + 0.04, 0.5, 6.3, H + 0.03, H + 0.15, 0x855832);
  for (const a of [dr.a0 - 0.03, dr.a1 + 0.03]) box(wood, a - 0.04, a + 0.04, 0.28, 0.52, H, H + 2.14, 0x855832);
  // the pendant over the room
  { const [x, z] = loc(16.0, 3.4); steel.tube([x, CEIL, z], [x, CEIL - 0.35, z], 0.006, 4, 0x1d1e20); paint.cyl(x, CEIL - 0.55, z, 0.22, 0.08, 0.2, 14, 0x2e4a3c); }

  // ---------------------------------------------------------------- the lights (def.ts LIGHTS, frame to local)
  // The garage lighting remains independent of the taproom clock.
  const lights: Emitter[] = HOUSE_DEF.lights.filter((e) => e.ch !== 2).map((e) => { const [x, z] = loc(e.x, e.z); return { ...e, x, z, ch: 1 as const }; });
  for (const e of lights) kit.light(e);
  const spots: HouseWorld['spots'] = [
    { ...xyz(16.0, H + 2.2, 3.4), c: 0xffc98a, i: 7, when: 'studio' }, { ...xyz(14.3, H + 1.1, 5.8), c: 0xffd39a, i: 3, when: 'studio' },
    { ...xyz(1.0, 3.3, 4.5), c: 0xf4f6ff, i: 8, when: 'open' }, { ...xyz(4.9, 2.5, -0.5), c: 0xffe6c4, i: 5, when: 'night' },
    { ...xyz(-11, 6.0, -14), c: 0xffe4b0, i: 9, when: 'night' }, { ...xyz(16.2, H + 2.2, -0.5), c: 0xffe6c4, i: 4, when: 'night' },
  ];

  // ---------------------------------------------------------------- where you can walk
  const ring = (r: { a0: number; a1: number; b0: number; b1: number }) => [loc(r.a0, r.b0), loc(r.a1, r.b0), loc(r.a1, r.b1), loc(r.a0, r.b1)];
  const region: P2[][] = [
    [loc(fa0, kerbV(fa0) + 0.4), loc(fa1, kerbV(fa1) + 0.4), loc(fa1, 0), loc(fa0, 0)],
    ring({ a0: F.a0, a1: F.a1, b0: -0.3, b1: F.b1 }),
    ring({ a0: L.landing.a0 - 0.2, a1: L.landing.a1, b0: L.landing.b0, b1: L.landing.b1 + 0.05 }),
    ring({ ...L.studio, b1: L.terrace.b1 }),
  ];
  return { colliders, spots, region, key, sign };
}
const xyz = (a: number, y: number, b: number) => { const [x, z] = loc(a, b); return { x, y, z }; };

function signTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 40;
  const g = c.getContext('2d')!; g.scale(0.5, 0.5);
  g.fillStyle = '#f1e6cc'; g.fillRect(0, 0, 512, 80);
  g.strokeStyle = '#a8352a'; g.lineWidth = 4; g.strokeRect(6, 6, 500, 68);
  g.fillStyle = '#a8352a'; g.font = 'italic bold 54px Georgia, "Times New Roman", serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(SHOP_SIGN, 256, 42, 470);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
