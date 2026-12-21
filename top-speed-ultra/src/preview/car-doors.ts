// The driver's door that opens (owner, 2026-12-21: "make sure the animations when getting out the car and parking is
// super smooth and butterfly doors work accordingly"; owner-refs/DECISIONS.md).
//
// The bodies are built in one piece with painted shut lines (car-body.ts), so the door is a separate leaf laid over the
// driver's (left, -x) door from the car's own numbers (car-shape.ts: the door's shut line `door`, the side glass `SG`,
// the plan width `WP`, the roof `RH`): its outer skin in the paint the mirrors wear (no shut lines, swapped with the
// paint by PlayerCar.setPaint), a door card inside, the frameless glass above, and a dark opening on the body that the
// leaf uncovers. Leaf and opening are hidden while the door is shut (no draw calls, nothing to upload twice), so every
// car looks exactly as before until a door moves.
//
// Two kinds (carDoorKind in src/ultra/atelier.ts decides which car has which):
//   - 'swing': an ordinary front-hinged door, about 60 degrees round a vertical hinge at its front edge;
//   - 'butterfly': up and forward round a hinge at the A-pillar, the same motion as the showroom study's
//     (vespera.ts butterflyPose: 1.165 rad up, 0.324 out, 0.211 tilt).
// The window starts behind the door mirror (which stays on the body), so neither kind sweeps through it; `limit`
// (0..1 of the full opening) keeps the leaf out of a neighbour that parks close (the walking pages measure the bay).
import * as THREE from 'three';
import { Kit, curve, v3, clamp, lerp, type V3, gridGeo } from './car-kit';
import { shapeFor, type CarId } from './car-shape';
import { butterflyPose } from '../ultra/door-pose';

export type DoorKind = 'swing' | 'butterfly';
export const SWING_OPEN = (60 * Math.PI) / 180;
const CARD = 0.065;            // the door's thickness, skin to card

export interface CarDoor {
  readonly kind: DoorKind;
  readonly group: THREE.Group;           // under the car's group: the opening and the hinge
  readonly hinge: THREE.Group;
  /** 0 shut .. 1 open (times limit); already eased by the caller's timeline */
  set(amount: number): void;
  readonly amount: number;
  /** the largest opening this bay allows, 0..1 (a neighbour close on the driver's side) */
  limit: number;
  /** what the tests read: the opening, the hinge's angle, how far the leaf's rear corner rose and stands out */
  state(): { kind: DoorKind; amount: number; limit: number; degrees: number; rise: number; out: number; shown: boolean };
  /** the leaf's outline points in the car's frame at an opening (for the bay and clipping checks) */
  pointsAt(amount: number): THREE.Vector3[];
  readonly pivot: THREE.Vector3;
}

function oriented(g: THREE.BufferGeometry, want: THREE.Vector3) {
  const n = g.getAttribute('normal'); let s = 0;
  for (let i = 0; i < n.count; i++) s += n.getX(i) * want.x + n.getY(i) * want.y + n.getZ(i) * want.z;
  if (s < 0) {
    const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); }
    g.computeVertexNormals();
  }
  return g;
}
const both = (g: THREE.BufferGeometry) => {
  // a sheet seen from both sides (the glass) without a double-sided material (a second shader program)
  const b = g.clone(), ix = b.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, a); }
  const n = b.getAttribute('normal'); for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return [g, b];
};

/** the driver's door's outline on the side, in (z, y) and the plan width at a z: shared by the leaf and the opening */
export function doorOutline(car: CarId) {
  const P = shapeFor(car), W = curve(P.WP), RH = curve(P.RH);
  const [fb, rb, rt, ft] = P.door;
  // the window: from the belt (the door's top edge) up to the side glass's top line; it starts 0.12 m behind the door
  // mirror's stalk (the mirror stays on the body) and ends at the door's rear edge
  const mz = P.mirrorAt[2] + 0.12, zw0 = Math.max(ft[0] + 0.04, mz), zw1 = rt[0] - 0.03;
  const topLine = (z: number) => {
    const t = clamp((z - P.SG.ftZ) / (P.SG.rt[0] - P.SG.ftZ), 0, 1);
    return Math.min(RH(z) - 0.05, lerp(RH(P.SG.ftZ) - 0.04, P.SG.rt[1], t));
  };
  const beltAt = (z: number) => lerp(ft[1], rt[1], clamp((z - ft[0]) / (rt[0] - ft[0]), 0, 1));
  // the window's front edge leans back with the A-pillar: from the belt at zw0 up to the top line further back
  const zTopFront = Math.max(zw0, Math.min(zw1 - 0.2, P.SG.ftZ));
  return { P, W, RH, fb, rb, rt, ft, zw0, zw1, topLine, beltAt, zTopFront };
}

export function buildCarDoor(car: CarId, kind: DoorKind, mats: Record<string, THREE.Material | undefined>, quality: 'phone' | 'high' = 'phone'): CarDoor {
  const O = doorOutline(car), { W, fb, rb, rt, ft, zw0, zw1, topLine, beltAt, zTopFront } = O;
  const nu = quality === 'high' ? 14 : 9, nv = quality === 'high' ? 6 : 4;
  const sx = (z: number, k = 1) => -(W(z) * k + 0.006);            // just outside the skin, driver's side (-x)
  const skin = new Kit(), open = new Kit();
  // the panel: rows along z (front to rear), each from the sill line up to the belt
  const panel = (inset: number, k: number) => {
    const rows: V3[][] = [];
    for (let i = 0; i <= nu; i++) {
      const u = i / nu, zb = lerp(fb[0], rb[0], u), yb = lerp(fb[1], rb[1], u), zt = lerp(ft[0], rt[0], u), yt = lerp(ft[1], rt[1], u);
      const col: V3[] = [];
      for (let j = 0; j <= nv; j++) {
        const v = j / nv, z = lerp(zb, zt, v), y = lerp(yb, yt, v);
        // the side's own curve: a little fuller at the shoulder, tucked at the sill
        const bulge = 0.985 + 0.02 * Math.sin(Math.PI * v) - 0.012 * (1 - v) ** 3;
        col.push(v3(sx(z, bulge * k) + inset, y, z));
      }
      rows.push(col);
    }
    return rows;
  };
  const outer = panel(0, 1), inner = panel(CARD, 1);
  skin.add('paint', oriented(gridGeo(outer), v3(-1, 0, 0)));
  skin.add('card', oriented(gridGeo(inner), v3(1, 0, 0)));
  // the door's edges (front, rear, sill, belt): skin to card, in paint
  const edge = (a: V3[], b: V3[], out: V3) => skin.add('paint', oriented(gridGeo([a, b]), out));
  edge(outer[0], inner[0], v3(0, 0, -1)); edge(outer[nu], inner[nu], v3(0, 0, 1));
  edge(outer.map((c) => c[0]), inner.map((c) => c[0]), v3(0, -1, 0)); edge(outer.map((c) => c[nv]), inner.map((c) => c[nv]), v3(0, 1, 0));
  // the glass: from the belt (zw0..zw1) to the top line, its front edge leaning back with the pillar
  const glassRows: V3[][] = [];
  for (let i = 0; i <= 6; i++) {
    const u = i / 6, zb = lerp(zw0, zw1, u), zt = lerp(zTopFront, zw1, u);
    const col: V3[] = [];
    for (let j = 0; j <= 2; j++) {
      const v = j / 2, z = lerp(zb, zt, v), y0 = beltAt(zb) + 0.004, y1 = topLine(zt);
      // the glass leans in toward the roof (the canopy's tumblehome)
      col.push(v3(sx(z, lerp(0.975, 0.86, v)) + 0.012 + CARD * 0.4, lerp(y0, y1, v), z));
    }
    glassRows.push(col);
  }
  for (const g of both(oriented(gridGeo(glassRows), v3(-1, 0, 0)))) skin.add('glass', g);
  // the opening the leaf uncovers: the door's outline and the window's, just outside the skin, dark (the cabin behind)
  open.add('hole', oriented(gridGeo(panel(-0.002, 1)), v3(-1, 0, 0)));
  open.add('hole', oriented(gridGeo(glassRows.map((c) => c.map((p) => v3(p.x - 0.014 - CARD * 0.4, p.y, p.z)))), v3(-1, 0, 0)));

  const group = new THREE.Group(); group.name = 'driver-door';
  const hinge = new THREE.Group(); hinge.name = kind === 'butterfly' ? 'left-butterfly' : 'left-door';
  const leaf = new THREE.Group(); leaf.name = 'door-leaf';
  const zF = Math.min(fb[0], ft[0]);
  // swing: a vertical hinge on the door's front edge at the skin. Butterfly: on the front edge at the skin, low (just
  // over the sill) so the leaf's foot swings out of the sill as it rises; on a raked (dihedral) front edge, at the edge's
  // top by the A-pillar, where the top corner would otherwise swing down into the fender. Both checked clear of the
  // body, the mirror and the roof through the whole travel by doorClearance (tests/getout-doors.mjs).
  const raked = fb[0] - ft[0] > 0.2;
  const pivot = kind === 'butterfly' ? (raked ? v3(-W(zF), ft[1] - 0.02, zF + 0.02) : v3(-W(zF), fb[1] + 0.05, zF + 0.02)) : v3(sx(zF), (fb[1] + ft[1]) / 2, zF + 0.02);
  hinge.position.copy(pivot); leaf.position.copy(pivot).negate();
  hinge.add(leaf); group.add(hinge);
  const m: Record<string, THREE.Material | undefined> = {
    paint: mats.mirrorPaint ?? mats.paint, card: mats.interior ?? mats.dark, glass: mats.glass, hole: mats.dark ?? mats.interior,
  };
  skin.build(m, leaf, { shadow: (k) => k === 'paint' });
  const holes = open.build(m, group);
  for (const h of Object.values(holes)) { const mm = h; mm.renderOrder = 0; }
  // polygon offset on the opening would need its own material (a new program); 6 mm outside the skin holds instead
  group.visible = false;

  // the rear-bottom corner (the rise) and the outline points (the clipping and bay checks)
  const corner = v3(sx(rb[0]), rb[1], rb[0]);
  const outline = [...outer.flatMap((c) => [c[0], c[nv]]), ...glassRows.flatMap((c) => [c[0], c[2]]), ...inner.flatMap((c) => [c[0], c[nv]])];
  const pose = new THREE.Object3D(), tmp = new THREE.Vector3();
  const apply = (o: THREE.Object3D, a: number) => {
    if (kind === 'butterfly') butterflyPose(o, a, true);
    else o.rotation.set(0, -SWING_OPEN * a, 0);
  };
  const at = (p: THREE.Vector3, a: number, out = new THREE.Vector3()) => {
    pose.position.copy(pivot); apply(pose, a); pose.updateMatrix();
    return out.copy(p).sub(pivot).applyMatrix4(pose.matrix);
  };
  let amount = 0;
  const door: CarDoor = {
    kind, group, hinge, pivot, limit: 1,
    get amount() { return amount; },
    set(a: number) {
      a = clamp(a, 0, 1) * door.limit;
      if (a === amount) return;
      amount = a;
      apply(hinge, a);
      group.visible = a > 1e-4;
    },
    state() {
      const p = at(corner, amount, tmp);
      return { kind, amount: +(amount / (door.limit || 1)).toFixed(4), limit: +door.limit.toFixed(3), degrees: +((kind === 'butterfly' ? 1.165 : SWING_OPEN) * amount * 180 / Math.PI).toFixed(2), rise: +(p.y - corner.y).toFixed(3), out: +(-p.x - W(p.z)).toFixed(3), shown: group.visible };
    },
    pointsAt(a: number) { return outline.map((p) => at(p, a)); },
  };
  return door;
}

/** add the driver's door to a car built by buildCar (its group's userData.materials), or null without them */
export function addCarDoor(g: THREE.Group, car: CarId, kind: DoorKind, quality: 'phone' | 'high' = 'phone') {
  const mats = g.userData.materials as Record<string, THREE.Material> | undefined;
  if (!mats) return null;
  const d = buildCarDoor(car, kind, mats, quality);
  g.add(d.group);
  return d;
}

/**
 * How far the door may open in a bay: the largest share of the full opening (in 0.05 steps, at least 0.35) whose leaf
 * stays `gap` clear of every obstacle that `blocked(x, z)` (in the car's frame, metres, ground plan) reports. The
 * walking pages pass their colliders (another parked car, a post); the drive scene takes the same number from the page.
 */
export function bayLimit(door: CarDoor, blocked: (x: number, z: number) => boolean) {
  for (let f = 1; f >= 0.35; f -= 0.05) {
    const pts = door.pointsAt(f);
    if (!pts.some((p) => blocked(p.x, p.z))) return +f.toFixed(2);
  }
  return 0.35;
}

/**
 * Clipping report for the tests: over the opening (11 steps), how close the leaf comes to the door mirror and how many
 * leaf points (away from the hinge) are inside the body (under the canopy's roof, or under the skin below the belt).
 */
export function doorClearance(car: CarId, door: CarDoor) {
  const O = doorOutline(car), P = O.P, GB = curve(P.GB), mirror = v3(-P.mirrorAt[0], P.mirrorAt[1], P.mirrorAt[2]);
  const zF = Math.min(O.fb[0], O.ft[0]) - 0.03, zR = Math.max(O.rb[0], O.rt[0]) + 0.03, card = P.cabinW - 0.06;
  let mirrorMin = Infinity, inside = 0, roofMin = Infinity;
  const where: string[] = [];
  const rest = door.pointsAt(0);
  for (let i = 1; i <= 10; i++) {
    const a = i / 10;
    for (const [n, p] of door.pointsAt(a).entries()) {
      // a point that has not left its shut place (on the hinge line) cuts nothing the shut door doesn't
      if (p.distanceTo(rest[n]) < 0.03) continue;
      mirrorMin = Math.min(mirrorMin, p.distanceTo(mirror));
      const x = -p.x;
      // the door's own opening (its outline from the sill to the window's top, out from the door card) is the leaf's
      // to move through; anywhere else inside the body is a clip: the fender ahead, the body behind, the cabin past
      // the door card, the roof over the window
      const own = p.z > zF && p.z < zR && p.y > P.YSILL - 0.02 && p.y < O.topLine(p.z) + 0.03 && x > card;
      if (own || p.z <= P.ZF || p.z >= P.ZR) continue;
      const belt = O.beltAt(p.z);
      const underRoof = p.y > belt && p.z > P.ZC0 && p.z < P.ZC1 && x < GB(p.z) - 0.02 && p.y < O.RH(p.z) - 0.02;
      const underSkin = p.y <= belt && p.y > P.YSILL + 0.02 && x < O.W(p.z) - 0.03;
      if (underRoof || underSkin) { inside++; if (where.length < 3) where.push(`${a} ${underRoof ? 'roof' : 'skin'} ${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)}`); }
      if (p.z > P.ZC0 && p.z < P.ZC1 && x < GB(p.z) - 0.02) roofMin = Math.min(roofMin, p.y - O.RH(p.z));
    }
  }
  return { mirrorMin: +mirrorMin.toFixed(3), inside, where, roofClear: roofMin === Infinity ? null : +roofMin.toFixed(3) };
}
