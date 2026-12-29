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
// The driver's door mirror is mounted on the door (its stalk roots in the door's shoulder), so it rides on the leaf
// (repair round, 2026-12-21: left on the body, the raised butterfly cut through its housing the whole time it was open,
// and a swing door left it hanging in the doorway): buildCar({ doorMirror: true }) builds it apart and the door carries
// it. `limit` (0..1 of the full opening) keeps the leaf out of a neighbour that parks close (the walking pages measure
// the bay). The door card and the opening are a lit leather tone, not black (the repair round: from the step the
// open leaf's inner face and the opening filled the top of the view in near-black).
import * as THREE from 'three';
import { Kit, curve, v3, clamp, lerp, sstep, type V3, gridGeo } from './car-kit';
import { shapeFor, type CarId } from './car-shape';
import { butterflyPose } from '../ultra/door-pose';
import { bodyFor } from './car-body';
import { stepGround } from './step-ground';
import { STEP_PATCH } from '../game/CabinStep';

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
  state(): { kind: DoorKind; amount: number; limit: number; degrees: number; rise: number; out: number; shown: boolean; mirror: boolean };
  /** the leaf's outline points in the car's frame at an opening (for the bay and clipping checks) */
  pointsAt(amount: number): THREE.Vector3[];
  /** the leaf's surface samples (skin, card and glass, every grid point) in the car's frame at an opening */
  surfaceAt(amount: number): THREE.Vector3[];
  /** the leaf's surface subdivided to about 1.5 cm (the clipping test's samples) */
  denseAt(amount: number): THREE.Vector3[];
  /** the carried mirror's samples (housing, glass and stalk vertices) in the car's frame at an opening; [] without one */
  mirrorAt(amount: number): THREE.Vector3[];
  /** whether the driver's mirror rides on the leaf */
  readonly mirror: boolean;
  /** another object (the cockpit's own door card and side glass) posed with the leaf about the same hinge; its
   *  geometry in the car's frame, placed under `parent` (which shares the car's frame) */
  follow(obj: THREE.Object3D, parent: THREE.Object3D): void;
  /** the cockpit's swinging parts (follow): how far back of the shut line they are cut, and over the travel the samples
   *  that enter the screen, the pillar or the dash (0 wanted) */
  followCheck(): { cut: number; samples: number; inside: number; ahead: number; where: string[] };
  /** the soft patch under the car eased by k (0 as built .. 1 the step's: `keep` of it, CabinStep STEP_PATCH) */
  lighten(k: number, keep?: number): void;
  /** the opening's own trim (the posts and the sill) taken down to the shade it stands in on foot, k of the way */
  shade?(k: number): void;
  /** the cockpit's own door card (follow), as parts another scene can hang on its door: the same buffers, no copy */
  card?(): THREE.Group | null;
  /** hang that card inside this leaf, over its plain one (as the drive has it) */
  wear?(card: THREE.Group): void;
  /** put the stones where you step under a body that brings its own leaf (step-ground.ts; here they come with the door) */
  ground?(): void;
  /** hand the carried mirror back to the body and release the door's own geometry and materials */
  dispose(): void;
  readonly pivot: THREE.Vector3;
  /** a coach-built body's own clipping report, against its own shape (src/ultra/vespera.ts): doorClearance returns it */
  clearance?(): Clearance;
}
// the door card's leather and the opening behind the leaf (the cabin's side seen from outside): lit, warm tones, so the
// step never looks into a black slab (sRGB: a cognac-grey card, a darker cabin shade)
/** how much darker the doorway's trim is out of the sun, a share of its colour (CarDoor.shade; the sill's roll, the posts,
 *  the rubber, the plates: the sill looks up at the sky and keeps more): matched to the walking
 *  pages' at the swap on Ultra at Diamond Boulevard */
const OPENING_SHADE = [0.5, 0.85, 0.6, 0.7];
export const CARD_TONE = 0x7a6450, HOLE_TONE = 0x4e4238, SEAL_TONE = 0x2b2826, PLATE_TONE = 0x6d7278;
const toned = (base: THREE.Material | undefined, hex: number) => {
  if (!base) return undefined;
  const m = base.clone() as THREE.MeshStandardMaterial;
  if (m.color) m.color.setHex(hex);
  if ('map' in m) m.map = null;
  m.name = 'door-' + hex.toString(16);
  return m;
};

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

/** how far in from the skin the opening reaches: the plan half width at the side glass's foot, where the cabin begins */
function doorDepth(car: CarId) {
  const { P, fb, rb, rt, ft } = doorOutline(car), GB = curve(P.GB), z0 = Math.min(fb[0], ft[0]), z1 = Math.max(rb[0], rt[0]);
  let m = Infinity;
  for (let i = 0; i <= 8; i++) m = Math.min(m, GB(lerp(z0, z1, i / 8)));
  return Math.max(0.4, Math.min(m, P.cabinW) - 0.04);
}

/** the cabin's side wall at a z, where the cockpit's door card stands (cockpit.ts wallX): 0.866 m, less in the narrow
 *  canopies of the OC Hypercar and the Rovente */
function followWidth(car: CarId) {
  const P = shapeFor(car), B = bodyFor(car);
  if (P.interior !== 'hyper') return () => 0.866;
  const c = new Map<number, number>();
  const sill = (z: number) => lerp(P.SG.fb[1], P.SG.rb[1], clamp((z - P.SG.fb[0]) / (P.SG.rb[0] - P.SG.fb[0]), 0, 1)) - 0.004;
  return (z: number) => { const k = Math.round(z * 50) / 50; let w = c.get(k); if (w === undefined) { w = B.body.flankX(k, sill(k) - 0.02) - 0.015; c.set(k, w); } return w; };
}

/**
 * The body's own door skin, taken out while the leaf is open (2026-12-22: the body is one piece with a painted shut line,
 * so with the door raised its red skin and shoulder still stood across the doorway, and the eye stepped out through it).
 * Each body mesh gets a second index, its triangles clipped along the door's outline (both sides for the Rovente on the showroom stage), and
 * open(true) swaps the two: no new draw call, material or program, and shut it draws exactly as before. The clipped
 * edges' vertices are added once, when the car is built.
 */
function doorway(body: THREE.Object3D, car: CarId, leaf?: THREE.Group) {
  const pair = !!(leaf && body.userData.passengerMirror);
  const { fb, rb, rt, ft, beltAt } = doorOutline(car);
  // the outline in (z, y), wound so that inside is left of every edge; its top a little over the belt, where the
  // shoulder rolls into the glass
  const Q = [[fb[0], fb[1]], [rb[0], rb[1]], [rt[0], beltAt(rt[0]) + 0.08], [ft[0], beltAt(ft[0]) + 0.08]] as [number, number][];
  // Follow the Rovente's raked shut lines all the way to the shoulder.
  // An upright extension leaves ends of the pinstripe over the posts.
  if (leaf) {
    Q[2][0] += 0.08 * (rt[0] - rb[0]) / (rt[1] - rb[1]);
    Q[3][0] += 0.08 * (ft[0] - fb[0]) / (ft[1] - fb[1]);
  }
  const area = Q.reduce((s, a, i) => { const b = Q[(i + 1) % 4]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
  if (area < 0) Q.reverse();
  // and only out from the glass's foot: a plane down the car (clean where the shoulder rolls in, not a triangle's edge)
  const lim = doorDepth(car);
  // The exterior has glass fitted to the one-piece body. Take its side panes out
  // with the leaves so no pane hangs in the doorway once the frameless windows lift.
  const keys = ['paint', 'dark', 'trim', 'carbon', 'gloss'];
  const sg = leaf && bodyFor(car).SG;
  if (sg) keys.push('glass', 'frit', 'led', 'scoop', 'scoopMesh');
  const cuts: { mesh: THREE.Mesh; shut: THREE.BufferAttribute; open: THREE.BufferAttribute }[] = [];
  for (const o of body.children) {
    const mesh = o as THREE.Mesh, g = mesh.geometry as THREE.BufferGeometry | undefined;
    if (!mesh.isMesh || !g?.index || !keys.includes(mesh.name)) continue;
    const c = sg && (mesh.name === 'glass' || mesh.name === 'frit')
      ? cutMesh(g, [sg.fb, sg.rb, sg.rt, sg.ft] as [number, number][], 0.35, pair, true)
      : cutMesh(g, Q, lim, pair, !!leaf);
    if (!c) continue;
    cuts.push({ mesh, shut: c.shut, open: c.open });
    // Carry the actual vent mesh and its gold stripe, sharing the car's attributes.
    // Only the left-hand triangles are needed as the right leaf reflects this one.
    if (leaf && ['led', 'scoop', 'scoopMesh', 'carbon'].includes(mesh.name)) {
      const inside = Array.from(c.inner.array).filter(i => g.attributes.position.getX(i) < 0);
      const geo = new THREE.BufferGeometry().setIndex(inside);
      for (const key of Object.keys(g.attributes)) geo.setAttribute(key, g.attributes[key]);
      const part = new THREE.Mesh(geo, mesh.material);
      part.name = mesh.name; part.onBeforeRender = mesh.onBeforeRender; leaf.add(part);
    }
  }
  return (on: boolean) => { for (const c of cuts) c.mesh.geometry.setIndex(on ? c.open : c.shut); };
}

interface Cut { shut: THREE.BufferAttribute; open: THREE.BufferAttribute; inner: THREE.BufferAttribute }
/**
 * One geometry cut along a convex outline in (z, y) (wound so that inside is left of every edge) and, with `lim`, out
 * from the plane x = -lim: `shut` is its index as built, `open` everything outside the outline, `inner` what is inside
 * it. The clipped edges' vertices are added to the geometry once. null when the outline misses it or it cannot be cut.
 */
function cutMesh(g: THREE.BufferGeometry, Q: [number, number][], lim: number | null, pair = false, movingTrim = false): Cut | null {
  const had = g.userData.doorway as Cut | undefined;
  if (had) return had;
  const z0 = Math.min(...Q.map((q) => q[0])), z1 = Math.max(...Q.map((q) => q[0])), y0 = Math.min(...Q.map((q) => q[1])), y1 = Math.max(...Q.map((q) => q[1]));
  const names = Object.keys(g.attributes), at = names.map((n) => g.attributes[n] as THREE.BufferAttribute), pos = g.attributes.position as THREE.BufferAttribute;
  if (!g.index || at.some((a) => !(a.array instanceof Float32Array) || (a as unknown as { isInterleavedBufferAttribute?: boolean }).isInterleavedBufferAttribute)) return null;
  const sizes = at.map((a) => a.itemSize), zi = names.indexOf('position'), extra: number[][] = names.map(() => []), edges = lim === null ? 4 : 5, side = lim ?? -Infinity;
  let added = 0;
  type Vert = number[][];                                         // one vertex: each attribute's numbers
  const read = (i: number): Vert => at.map((a, k) => Array.from({ length: sizes[k] }, (_, c) => a.array[i * sizes[k] + c] as number));
  const mix = (a: Vert, b: Vert, t: number): Vert => a.map((v, k) => v.map((x, c) => x + (b[k][c] - x) * t));
  const put = (v: Vert) => { v.forEach((x, k) => extra[k].push(...x)); return pos.count + added++; };
  const ix = g.index, src = ix.array, PA = pos.array, keep = new Uint32Array(ix.count), more: number[] = [], within: number[] = [];
  let kept = 0;
  const withinQuad = (p: number) => {
    for (let j = 0; j < 4; j++) {
      const m = Q[j], n = Q[(j + 1) % 4];
      if ((n[0] - m[0]) * (PA[p + 1] - m[1]) < (n[1] - m[1]) * (PA[p + 2] - m[0])) return false;
    }
    return true;
  };
  for (let i = 0; i < ix.count; i += 3) {
    const a = src[i], b = src[i + 1], c = src[i + 2], p = a * 3, q = b * 3, r = c * 3;
    // most triangles are nowhere near the door: out on plain numbers, no arrays made
    const sign = pair && PA[p] + PA[q] + PA[r] > 0 ? 1 : -1;
    if ((sign * PA[p] <= side && sign * PA[q] <= side && sign * PA[r] <= side)
      || (PA[p + 2] >= z1 && PA[q + 2] >= z1 && PA[r + 2] >= z1) || (PA[p + 2] <= z0 && PA[q + 2] <= z0 && PA[r + 2] <= z0)
      || (PA[p + 1] >= y1 && PA[q + 1] >= y1 && PA[r + 1] >= y1) || (PA[p + 1] <= y0 && PA[q + 1] <= y0 && PA[r + 1] <= y0)) {
      keep[kept++] = a; keep[kept++] = b; keep[kept++] = c; continue;
    }
    // With trim cut too, retain the original vertices of complete
    // triangles. Only the boundary needs new positions, UVs and normals.
    if (movingTrim && sign * PA[p] > side && sign * PA[q] > side && sign * PA[r] > side && withinQuad(p) && withinQuad(q) && withinQuad(r)) {
      within.push(a, b, c); continue;
    }
    // the triangle less the (convex) outline: what each edge leaves outside, then on with what is inside
    let inside: Vert[] = [read(a), read(b), read(c)];
    const out: Vert[][] = [];
    for (let e = 0; e < edges && inside.length > 2; e++) {
      const m = Q[e % 4], n = Q[(e + 1) % 4], d = (v: Vert) => e === 4 ? sign * v[zi][0] - side : (n[0] - m[0]) * (v[zi][1] - m[1]) - (n[1] - m[1]) * (v[zi][2] - m[0]);
      const inn: Vert[] = [], off: Vert[] = [];
      inside.forEach((v, n) => {
        const w = inside[(n + 1) % inside.length], dv = d(v), dw = d(w);
        (dv >= 0 ? inn : off).push(v);
        if (dv >= 0 !== dw >= 0) { const m = mix(v, w, dv / (dv - dw)); inn.push(m); off.push(m); }
      });
      if (off.length > 2) out.push(off);
      inside = inn;
    }
    if (inside.length < 3) { keep[kept++] = a; keep[kept++] = b; keep[kept++] = c; continue; }          // it only came near the outline
    for (const poly of out) { const n = poly.map(put); for (let k = 2; k < n.length; k++) more.push(n[0], n[k - 1], n[k]); }
    { const n = inside.map(put); for (let k = 2; k < n.length; k++) within.push(n[0], n[k - 1], n[k]); }
  }
  if (!within.length) return null;
  if (pair && added) g.dispose(); // release the closed stage's GPU buffers before replacing them
  if (added) names.forEach((n, k) => {
    const a = at[k], big = new Float32Array(a.array.length + extra[k].length);
    big.set(a.array as Float32Array); big.set(extra[k], a.array.length);
    g.setAttribute(n, new THREE.BufferAttribute(big, sizes[k], a.normalized));
  });
  const wide = pos.count + added > 65535;
  const list = wide ? new Uint32Array(kept + more.length) : new Uint16Array(kept + more.length);
  list.set(keep.subarray(0, kept)); list.set(more, kept);
  const cut: Cut = { shut: ix, open: new THREE.BufferAttribute(list, 1), inner: new THREE.BufferAttribute(wide ? new Uint32Array(within) : new Uint16Array(within), 1) };
  g.userData.doorway = cut;
  return cut;
}

/** The phone's coarse body stops at whole cells round the side glass: steps of paint that clear glass shows (2026-12-27, your parked car on Low).
 *  Its paint is cut along the glass's own outline, a finger's width in, under the black border */
export function trimSideGlass(paint: THREE.Mesh, car: CarId) {
  const S = bodyFor(car).SG, g = paint.geometry as THREE.BufferGeometry, Q = [S.fb, S.rb, S.rt, S.ft].map((p) => [...p]) as [number, number][];
  const cz = Q.reduce((s, p) => s + p[0], 0) / 4, cy = Q.reduce((s, p) => s + p[1], 0) / 4;
  for (const p of Q) { p[0] = cz + (p[0] - cz) * 0.96; p[1] = cy + (p[1] - cy) * 0.96; }
  if (Q.reduce((s, p, i) => { const n = Q[(i + 1) % 4]; return s + p[0] * n[1] - n[0] * p[1]; }, 0) < 0) Q.reverse();
  const cut = cutMesh(g, Q, 0.3, true, true);
  if (cut) g.setIndex(cut.open);
  delete g.userData.doorway;   // (the door cuts its own opening after this)
}

/** A pair on the Rovente's showroom stage only. Both mirrors are real parts of the car,
 * each aimed from the driver's seat. Reflect only the leaf and sill, sharing their buffers. */
export function addRoventeDoors(model: THREE.Group, quality: 'phone' | 'high') {
  const { materials, doorMirror, passengerMirror } = model.userData;
  if (model.name !== 'rossini-scarlatta' || !doorMirror || !passengerMirror) throw new Error('Build the Rovente with both detachable mirrors');
  const glass = (model.getObjectByName('glass') as THREE.Mesh).material as THREE.Material;
  const driver = buildCarDoor('rossini-scarlatta', 'butterfly', { ...materials, glass }, quality, doorMirror, model);

  const passenger = new THREE.Group(), hinge = new THREE.Group(), leaf = new THREE.Group();
  passenger.name = 'passenger-door'; hinge.name = 'right-butterfly'; leaf.name = 'door-leaf';
  hinge.position.copy(driver.pivot); hinge.position.x *= -1;
  leaf.position.copy(hinge.position).negate();
  const skin = driver.hinge.getObjectByName('door-skin')!.clone();
  skin.scale.x = -1;
  const pin = skin.getObjectByName('led');
  if (pin) pin.onBeforeRender = model.getObjectByName('led')!.onBeforeRender;
  leaf.add(skin, passengerMirror); hinge.add(leaf); passenger.add(hinge); model.add(driver.group, passenger);
  return {
    driver,
    get amount() { return driver.amount; },
    set(amount: number) {
      driver.set(amount);
      butterflyPose(hinge, driver.amount, false);
      skin.visible = driver.amount > 1e-4;
    },
    dispose() {
      model.add(passengerMirror); passenger.removeFromParent(); driver.dispose();
    },
  };
}

export function buildCarDoor(car: CarId, kind: DoorKind, mats: Record<string, THREE.Material | undefined>, quality: 'phone' | 'high' = 'phone', mirror: THREE.Object3D | null = null, body: THREE.Object3D | null = null, under: THREE.Object3D | null = body, tub = false): CarDoor {
  const O = doorOutline(car), { W, fb, rb, rt, ft, zw0, zw1, topLine, beltAt, zTopFront } = O;
  const rovente = car === 'rossini-scarlatta' && body ? bodyFor(car).body : null;
  const pair = !!(rovente && body?.userData.passengerMirror);
  const nu = rovente ? 24 : quality === 'high' ? 14 : 9, nv = rovente ? 20 : quality === 'high' ? 6 : 4;
  const sx = (z: number, k = 1) => -(W(z) * k + 0.006);            // just outside the skin, driver's side (-x)
  const skin = new Kit(), open = new Kit();
  // Wrap the inner face around the long mirror mount. From the far side of
  // the turntable the mount would otherwise stick through the door lining.
  const lining = (z: number, y: number) => CARD + Math.max(0, (rovente?.side(z, y) ?? 0) - CARD - 0.755) * sstep(0.59, 0.69, y) * (1 - sstep(0.07, 0.28, Math.abs(z + 0.63)));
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
        // Follow the recess under the vent in the garage and at Get out.
        // Keep the driving door's shoulder where it joins the cockpit's own lip.
        const stock = sx(z, bulge * k);
        const x = rovente ? lerp(-rovente.side(z, y), stock, pair ? 0 : sstep(0.52, 0.68, y)) : stock;
        col.push(v3(x + (pair && inset ? lining(z, y) : inset), y, z));
      }
      rows.push(col);
    }
    return rows;
  };
  const outer = panel(0, 1), inner = panel(CARD, 1);
  skin.add('paint', oriented(gridGeo(outer), v3(-1, 0, 0)));
  skin.add('card', oriented(gridGeo(inner), v3(1, 0, 0)));
  if (pair && rovente) {
    // The far door shows its inner face across the table. A sculpted armrest,
    // a finger recess and the red pull give the card a finished inside face.
    const arm = (key: string, section: [number, number][], z0: number, z1: number) => {
      const rows = Array.from({ length: 16 }, (_, i) => section.map(([y, h]) => {
        const z = lerp(z0, z1, i / 15), t = Math.sin(Math.PI * i / 15);
        return v3(-rovente.side(z, y) + lining(z, y) + h * Math.sqrt(t), y, z);
      }));
      skin.add(key, oriented(gridGeo(rows), v3(1, 0, 0)));
    };
    arm('seal', [[0.50, -0.01], [0.53, 0.025], [0.56, 0.043], [0.58, 0.043], [0.59, 0], [0.68, 0.01], [0.69, -0.01]], -0.64, 0.22);
    arm('paint', [[0.58, 0.03], [0.62, 0.05], [0.63, 0.04], [0.64, 0]], -0.51, -0.17);
  }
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
  // (the flat dark plate that stood in for the doorway is gone, 2026-12-23: the step's look runs along the car, and the
  // plate was a blank slab over half the frame as the eye passed it. You look through: the posts, the sill, the cabin)
  // the opening's own sides, skin to cabin (2026-12-22, with the skin taken out: without them the front wheel showed
  // through the doorway from the seat): the post ahead of the door, the one behind it, and the sill between
  const lim = doorDepth(car);
  // The sills and posts never move. Batch both openings together by material.
  const framePiece = (key: string, g: THREE.BufferGeometry) => {
    open.add(key, g);
    if (!pair) return;
    const right = g.clone().scale(-1, 1, 1), ix = right.index!;
    for (let i = 0; i < ix.count; i += 3) {
      const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a);
    }
    open.add(key, right);
  };
  const side = (b: [number, number], t: [number, number], n: V3) => {
    const rows = [0, 0.5, 1].map((u) => { const z = lerp(b[0], t[0], u), y = lerp(b[1], t[1] + 0.03, u), w = Math.max(lim + 0.02, W(z) - 0.012); return [v3(-w, y, z), v3(-(w + lim) / 2, y, z), v3(-lim + 0.02, y, z)]; });
    framePiece('hole', oriented(gridGeo(rows), n));
  };
  side([fb[0], fb[1]], [ft[0], ft[1]], v3(0, 0, 1)); side([rb[0], rb[1]], [rt[0], rt[1]], v3(0, 0, -1));
  if (pair) {
    // Looking across both open doors, close the front of the footwell under
    // the dashboard between the two posts. No daylight through a wheel well.
    const wall = [0, 0.5, 0.83].map(t => [-1, 1].map(sd =>
      v3(sd * lim, lerp(fb[1], ft[1], t), lerp(fb[0], ft[0], t))));
    open.add('seal', oriented(gridGeo(wall), v3(0, 0, 1)));
    open.add('seal', oriented(gridGeo([fb, rb].map(([z, y]) => [-1, 1].map(sd => v3(sd * lim, y, z)))), v3(0, 1, 0)));
  }
  // (the car parked on foot, 2026-12-28) its cabin is only the shapes behind the glass, so past the open door you saw the asphalt under the
  // seats and the far front wheel under the dash. A plain dark tub closes it: the floor, the firewall, the far side, the wall behind the
  // seats and the sill's inner face. Drawn with the door shut too, or it would go out behind the glass as
  // the door closes: 10 triangles, one draw, no material or program of its own
  const cabin = new Kit();
  if (tub) {
    const y0 = O.P.YSILL + 0.025, a = fb[0], b = Math.max(rb[0], 0.55), x = lim - 0.02, top = lerp(fb[1], ft[1], 0.83), lean = lerp(fb[0], ft[0], 0.83);   // (the firewall leans with the front post)
    const flat = (n: V3, ...p: [number, number, number][]) => cabin.add('seal', oriented(gridGeo([[v3(...p[0]), v3(...p[1])], [v3(...p[2]), v3(...p[3])]]), n));
    flat(v3(0, 1, 0), [-x, y0, a], [x, y0, a], [-x, y0, b], [x, y0, b]);
    flat(v3(0, 0, 1), [-x, y0, a], [x, y0, a], [-x, top, lean], [x, top, lean]);
    flat(v3(0, 0, -1), [-x, y0, b], [x, y0, b], [-x, 0.5, b], [x, 0.5, b]);
    flat(v3(-1, 0, 0), [x, y0, a], [x, y0, b], [x, top, lean], [x, top, b]);
    flat(v3(1, 0, 0), [-x, y0, a], [-x, y0, b], [-x, fb[1] + 0.004, a], [-x, rb[1] + 0.004, b]);
  }
  // the sill between them, built up as a real one is (2026-12-22, a reviewer's finding: it was one flat brown sheet, and
  // filled the lower half of the view as you swing your legs out): a padded roll along the cabin's edge, a groove, the
  // brushed tread plate with three rubber ribs, the door's rubber seal and the painted step at the skin
  const strip = (key: string, us: number[], prof: [number, number][]) => {
    const at = (u: number, [t, h]: [number, number]) => { const z = lerp(fb[0], rb[0], u); return v3(lerp(-lim + 0.02, -(W(z) - 0.012), t), lerp(fb[1], rb[1], u) + 0.002 + h, z); };
    framePiece(key, oriented(gridGeo(us.map((u) => prof.map((p) => at(u, p)))), v3(0, 1, 0)));
  };
  const ALL = [0, 0.25, 0.5, 0.75, 1], MID = [0.1, 0.3, 0.5, 0.7, 0.9];
  strip('card', ALL, [[0, 0], [0.04, 0.02], [0.12, 0.032], [0.2, 0.034], [0.28, 0.022], [0.32, 0]]);
  strip('seal', ALL, [[0.32, 0], [0.36, 0]]);
  strip('card', ALL, [[0.36, 0], [0.83, 0]]);
  strip('plate', MID, [[0.42, 0.001], [0.43, 0.006], [0.76, 0.006], [0.77, 0.001]]);
  for (const t of [0.5, 0.595, 0.69]) strip('seal', [0.14, 0.32, 0.5, 0.68, 0.86], [[t - 0.016, 0.0065], [t - 0.008, 0.011], [t + 0.008, 0.011], [t + 0.016, 0.0065]]);
  strip('seal', ALL, [[0.83, 0], [0.85, 0.016], [0.885, 0.02], [0.92, 0.014], [0.93, 0]]);
  strip('paint', ALL, [[0.93, 0], [0.98, -0.003], [1, -0.014]]);
  // and on the two posts: the seal running up inside their outer edge, the hinge's plate ahead, the latch's behind
  for (const [b, t, n] of [[fb, ft, 1], [rb, rt, -1]] as const) {
    const on = (u: number, w: number) => { const z = lerp(b[0], t[0], u), y = lerp(b[1], t[1] + 0.03, u), x = Math.max(lim + 0.02, W(z) - 0.012); return v3(-lerp(x, lim - 0.02, w), y, z + 0.006 * n); };
    const panelOf = (key: string, us: number[], a: number, c: number, d = 0) => framePiece(key, oriented(gridGeo(us.map((u) => [on(u, a), on(u, c)].map((p) => p.add(v3(0, 0, d * n))))), v3(0, 0, n)));
    panelOf('seal', ALL, 0.07, 0.14); panelOf('plate', n > 0 ? [0.2, 0.42] : [0.42, 0.62], 0.24, 0.5, 0.004); panelOf('seal', n > 0 ? [0.28, 0.34] : [0.48, 0.56], 0.3, 0.44, 0.008);
  }

  const group = new THREE.Group(); group.name = 'driver-door';
  const hinge = new THREE.Group(); hinge.name = kind === 'butterfly' ? 'left-butterfly' : 'left-door';
  const leaf = new THREE.Group(); leaf.name = 'door-leaf';
  const zF = Math.min(fb[0], ft[0]);
  // swing: a vertical hinge on the door's front edge at the skin. Butterfly: on the front edge at the skin, low (just
  // over the sill) so the leaf's foot swings out of the sill as it rises; on a raked (dihedral) front edge, at the edge's
  // top by the A-pillar, where the top corner would otherwise swing down into the fender. Both checked clear of the
  // body, the mirror and the roof through the whole travel by doorClearance (tests/getout-doors.mjs).
  const raked = fb[0] - ft[0] > 0.2;
  const pivot = kind === 'butterfly' ? (raked ? v3(-W(zF), ft[1] - 0.02, zF + 0.02) : v3(-W(zF) - 0.03, fb[1] + 0.05, zF - 0.08)) : v3(sx(zF), (fb[1] + ft[1]) / 2, zF + 0.02);
  hinge.position.copy(pivot); leaf.position.copy(pivot).negate();
  hinge.add(leaf); group.add(hinge);
  const ground = pair ? null : stepGround(); if (ground) group.add(ground.group);   // (the worn stones where you step, both scenes')
  // (the opening has its own copies, the last four, so the step can shade it apart from the leaf: shade below)
  const TONES = [CARD_TONE, HOLE_TONE, SEAL_TONE, PLATE_TONE], own = [...TONES, ...TONES].map((t) => toned(mats.interior ?? mats.dark, t));
  const m: Record<string, THREE.Material | undefined> = {
    paint: mats.mirrorPaint ?? mats.paint, card: own[0], glass: mats.glass, hole: own[1], seal: own[2], plate: own[3],
  };
  // the leaf's skin in its own group (hidden while shut: no draw calls); the carried mirror beside it, always drawn,
  // as it was on the body
  const skinG = new THREE.Group(); skinG.name = 'door-skin'; leaf.add(skinG);
  skin.build(m, skinG, { shadow: (k) => k === 'paint' });
  const holeG = new THREE.Group(); holeG.name = 'door-opening'; group.add(holeG);
  const holes = open.build({ ...m, card: own[4], hole: own[5], seal: own[6], plate: own[7] }, holeG);
  if (tub) for (const c of Object.values(cabin.build({ seal: own[6] }, group))) c.name = 'cabin-tub';
  let shaded = 0;
  for (const h of Object.values(holes)) { const mm = h; mm.renderOrder = 0; }
  // polygon offset on the opening would need its own material (a new program); 6 mm outside the skin holds instead
  skinG.visible = holeG.visible = false;
  const home = mirror?.parent ?? null;
  if (mirror) leaf.add(mirror);
  const mirrorPts: THREE.Vector3[] = [];
  if (mirror) {
    mirror.updateMatrix();
    mirror.traverse((o) => {
      const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined; if (!g) return;
      const pos = g.getAttribute('position'), step = Math.max(1, Math.floor(pos.count / 160));
      for (let i = 0; i < pos.count; i += step) mirrorPts.push(new THREE.Vector3().fromBufferAttribute(pos, i));
    });
  }
  const followers: THREE.Object3D[] = [];
  // (second repair round, 2026-12-22) the cockpit's own door card and side glass run on past the door's shut lines, to
  // the dash and the pillar ahead and the bulkhead behind: turned with the leaf, that front end stood up through the
  // windscreen as a torn black flap. While the door is open they are cut in two along the door's own outline: what is
  // inside it swings, what is not stays with the body. The front line stands back from the shut line by `followCut`,
  // the least that keeps every swinging point out of the screen, the pillar and the dash over the whole travel
  // (crosses), as a real butterfly door's card is cut back at its hinge post. Panels in the card's leather close the
  // door between the card and its skin (front, rear and foot): from the seat it is one solid door, not two sheets.
  const stay: { mesh: THREE.Mesh; still: THREE.Mesh; cut: Cut }[] = [], capG = new THREE.Group(); capG.name = 'door-caps'; capG.visible = false;
  const lipG = new THREE.Group(); lipG.name = 'door-lip'; skinG.add(lipG);
  let followCut = 0, followPts: THREE.Vector3[] = [];
  const frontAt = (y: number) => lerp(fb[0], ft[0], (y - fb[1]) / (ft[1] - fb[1])), rearAt = (y: number) => lerp(rb[0], rt[0], (y - rb[1]) / (rt[1] - rb[1]));
  const cabinX = followWidth(car);
  /** a swinging point ahead of the shut line and inboard of the cabin's side: in the dash, the pillar or the screen */
  const crosses = (p: THREE.Vector3) => p.y > 0.3 && p.y < O.RH(p.z) && p.z < frontAt(Math.min(p.y, ft[1])) - 0.02 && -p.x < cabinX(p.z) - 0.03;
  const lent: { from: THREE.BufferGeometry; index: THREE.BufferAttribute | null; material: THREE.Material; name: string }[] = [];
  const cutFollower = (obj: THREE.Object3D) => {
    const meshes: THREE.Mesh[] = [], p = new THREE.Vector3(), q = new THREE.Vector3();
    obj.traverse((o) => { if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.index) meshes.push(o as THREE.Mesh); });
    for (const m of meshes) {
      m.updateMatrix(); const pa = m.geometry.getAttribute('position');
      for (let i = 0; i < pa.count; i++) {
        p.fromBufferAttribute(pa, i).applyMatrix4(m.matrix);
        const back = p.z - frontAt(p.y); if (back < followCut || back > 0.5) continue;
        for (let k = 1; k <= 20; k++) if (crosses(at(p, k / 20, q))) { followCut = Math.min(0.42, back + 0.005); break; }
      }
    }
    // (and the points the cut itself makes, where a triangle runs across the line: back until none of them crosses either)
    const over: [THREE.Vector3, THREE.Vector3, number, number][] = [];
    for (const m of meshes) {
      const pa = m.geometry.getAttribute('position'), ix = m.geometry.index!, V = [0, 1, 2].map(() => new THREE.Vector3());
      for (let i = 0; i < ix.count; i += 3) {
        V.forEach((v, k) => v.fromBufferAttribute(pa, ix.getX(i + k)).applyMatrix4(m.matrix));
        for (let k = 0; k < 3; k++) {
          const a = V[k], b = V[(k + 1) % 3], da = a.z - frontAt(a.y), db = b.z - frontAt(b.y);
          if (Math.min(da, db) < 0.42 && Math.max(da, db) >= followCut && Math.abs(da - db) > 1e-5) over.push([a.clone(), b.clone(), da, db]);
        }
      }
    }
    const clear = () => !over.some(([a, b, da, db]) => { const t = (followCut - da) / (db - da); if (t < 0 || t > 1) return false; p.lerpVectors(a, b, t); for (let k = 1; k <= 20; k++) if (crosses(at(p, k / 20, q))) return true; return false; });
    while (followCut < 0.42 && !clear()) followCut += 0.005;
    const f0 = (y: number) => frontAt(y) + followCut, lo = Math.min(fb[1], 0.18), hi = 1.4;
    const Q: [number, number][] = [[f0(lo), lo], [rearAt(lo), lo], [rearAt(hi), hi], [f0(hi), hi]];
    for (const m of meshes) {
      if (m.matrix.elements[12] || m.matrix.elements[13] || m.matrix.elements[14]) continue;      // (the live mirror: whole)
      const cut = cutMesh(m.geometry, Q, null); if (!cut) continue;
      const g = new THREE.BufferGeometry(); for (const n of Object.keys(m.geometry.attributes)) g.setAttribute(n, m.geometry.attributes[n]);
      g.setIndex(cut.open); g.boundingSphere = m.geometry.boundingSphere;
      const still = new THREE.Mesh(g, m.material); still.name = m.name + '-still'; still.renderOrder = m.renderOrder; still.castShadow = false; still.receiveShadow = m.receiveShadow; still.visible = false;
      stay.push({ mesh: m, still, cut });
      const pa = m.geometry.getAttribute('position'), seen = new Set<number>();
      for (let i = 0; i < cut.inner.count; i++) { const v = cut.inner.getX(i); if (!seen.has(v)) { seen.add(v); followPts.push(new THREE.Vector3().fromBufferAttribute(pa, v)); } }
    }
    // the closing panels
    // (2026-12-23) each point of them kept TUCK inside the body's own section: they were laid out on the car's plan
    // width, which is its widest, and stood out where the side draws in: up to 4.5 cm at the sill, and at the top
    // corners over the shoulder's roll. In from the side first, then down under the shoulder. The OC Hypercar and the
    // Rovente, whose canopies are narrow; the wide cabins' panels are 1.5 cm across and stay as they were
    const sec = bodyFor(car).body, TUCK = 0.004, narrow = shapeFor(car).interior === 'hyper';
    // (`along`: the panel's own z at a height, so a point let down stays in the panel's plane)
    const tuck = (p: V3, along: (y: number) => number = () => p.z) => {
      if (!narrow) return p.clone();
      let a = Math.abs(p.x), y = p.y, z = p.z;
      for (let k = 0; k < 80; k++) {
        const sh = sec.shoulder(z), side = sec.side(z, y);
        if (y < sh.Ys - 0.001) a = Math.min(a, side - TUCK);
        if (y < sec.top(z, Math.min(a, sh.Ws)) - TUCK && (y < sh.Ys - 0.001 || a < sec.canopyX(z, y) - TUCK)) break;
        y -= 0.003; z = along(y);
      }
      return v3(-a, y, z);
    };
    const lip = new Kit(), caps = new Kit(), skinX = (z: number) => -(W(z) - CARD), y1 = (z: number) => beltAt(z) - 0.012;
    const wall = (za: (y: number) => number, zb: (y: number) => number, n: V3) => {
      const rows = [0, 0.25, 0.5, 0.75, 1].map((u) => { const y = lerp(fb[1], y1(za(ft[1])), u), a = za(y), b = zb(y); const p = v3(skinX(a), y, a), q = v3(-cabinX(b) - 0.004, y, b); return (narrow ? [0, 0.25, 0.5, 0.75, 1] : [0, 1]).map((k) => p.clone().lerp(q, k)); });
      const own = rows.map((r) => r.map((p, k) => tuck(p, (y) => lerp(za(y), zb(y), k / (r.length - 1))))), top = rows.length - 1;
      caps.add('card', oriented(gridGeo(own), n));
      // (the leaf's own lip, from where the panel now ends out to the leaf's edges: the raised door stays closed)
      if (!narrow) return;
      lip.add('card', oriented(gridGeo(rows.map((r, i) => [r[0], own[i][0]])), n)); lip.add('card', oriented(gridGeo([own[top], rows[top]]), n));
    };
    // (the Rovente's and the OC Hypercar's, 2026-12-28: the Rovente's skin follows the channel down its side, up to 8 cm further in than the plan width the panels are laid
    // out from, so the skin's painted edge and the panels' leather lay over each other in one plane, ragged red patches in the lining.
    // Their panels start on the leaf's own inner edge instead, point for point: nothing over anything; the lip fills only what they duck under the shoulder)
    const from = (p: V3, zb: (y: number) => number, za: (y: number) => number = () => p.z) => [0, 0.25, 0.5, 0.75, 1].map((k) => { const z = zb(p.y); return k ? tuck(v3(lerp(p.x, -cabinX(z) - 0.004, k), p.y, lerp(p.z, z, k)), (y) => lerp(za(y), zb(y), k)) : p.clone(); });
    if (narrow) {
      for (const [col, zb, za, n] of [[inner[0], f0, frontAt, v3(0, 0, -1)], [inner[nu], rearAt, rearAt, v3(0, 0, 1)]] as const) {
        const rows = col.map((p) => from(p, zb, za)), p = col[nv], z = zb(p.y);
        for (let j = 1; j <= nv; j++) rows[j].forEach((g, k) => { if (g.y < rows[j - 1][k].y) g.copy(rows[j - 1][k]); });   // (none under the one below it: a fold showed as a hair of leather)
        caps.add('card', oriented(gridGeo(rows), n));
        lip.add('card', oriented(gridGeo([rows[nv], rows[nv].map((_, k) => v3(lerp(p.x, -cabinX(z) - 0.004, k / 4), p.y, lerp(p.z, z, k / 4)))]), n));
      }
      caps.add('card', oriented(gridGeo(inner.map((c, i) => from(c[0], () => lerp(f0(c[0].y), rb[0], i / nu)))), v3(0, -1, 0)));
    } else { wall((y) => frontAt(y) + 0.01, (y) => f0(y) + 0.002, v3(0, 0, -1)); wall(rearAt, rearAt, v3(0, 0, 1)); }
    if (!narrow) caps.add('card', oriented(gridGeo([0, 0.2, 0.4, 0.6, 0.8, 1].map((u) => { const a = lerp(fb[0] + 0.01, rb[0], u), b = lerp(f0(fb[1]), rb[0], u); return [tuck(v3(skinX(a), fb[1], a)), tuck(v3(-cabinX(b) - 0.004, fb[1], b))]; })), v3(0, -1, 0)));
    // (the foot's drain channel and seal, so the raised door's underside reads as a door's edge, not a plain board)
    const foot = (key: string, a: number, c: number, d: number) => narrow ? caps.add(key, oriented(gridGeo(inner.slice(1, nu).map((col, i) => { const p = col[0], z = lerp(f0(p.y), rb[0], (i + 1) / nu); return [a, c].map((k) => v3(lerp(p.x, -cabinX(z) - 0.004, k), p.y - d, lerp(p.z, z, k))); })), v3(0, -1, 0))) : caps.add(key, oriented(gridGeo([0.02, 0.25, 0.5, 0.75, 0.98].map((u) => { const za = lerp(fb[0] + 0.01, rb[0], u), zb = lerp(f0(fb[1]), rb[0], u), p = v3(skinX(za), fb[1] - d, za), q = v3(-cabinX(zb) - 0.004, fb[1] - d, zb); return [p.clone().lerp(q, a), p.clone().lerp(q, c)]; })), v3(0, -1, 0)));
    // (the Rovente's rear end, 2026-12-28: a dark seal from 2.2 cm inside the skin to one straight line, so the channel's wave does not show
    // against the lining. In the foot seal's own mesh: no draw call more. Up to the leaf's own top, over the lip)
    if (rovente) {
      const e = inner[nu], o = outer[nu], b = e[0], t = e[nv], line = (y: number) => lerp(b.x, t.x, (y - b.y) / (t.y - b.y)), off = Math.max(...e.map((g) => g.x - line(g.y))) + 0.006;
      caps.add('seal', oriented(gridGeo(e.map((g, j) => [Math.min(g.x, o[j].x + 0.022), line(g.y) + off].map((x) => v3(x, g.y, g.z + 0.003)))), v3(0, 0, 1)));
    }
    foot('seal', 0.12, 0.2, 0.004); foot('seal', 0.78, 0.82, 0.003); foot('plate', 0.4, 0.62, 0.003);
    caps.build(m, capG); capG.position.set(0, 0, 0);
    lip.build(m, lipG);
  };

  // the rear-bottom corner (the rise) and the outline points (the clipping and bay checks)
  const corner = v3(sx(rb[0]), rb[1], rb[0]);
  const outline = [...outer.flatMap((c) => [c[0], c[nv]]), ...glassRows.flatMap((c) => [c[0], c[2]]), ...inner.flatMap((c) => [c[0], c[nv]])];
  const surface = [...outer.flat(), ...inner.flat(), ...glassRows.flat()];
  // (the tests' dense samples: each grid quad subdivided to about 1.5 cm; built on first use)
  let denseRest: THREE.Vector3[] | null = null;
  const denseOf = () => denseRest ??= [outer, inner, glassRows].flatMap((G) => {
    const out: THREE.Vector3[] = [];
    for (let i = 0; i + 1 < G.length; i++) for (let j = 0; j + 1 < G[i].length; j++) {
      const a = G[i][j], b = G[i + 1][j], c = G[i][j + 1], d = G[i + 1][j + 1];
      const nu = Math.max(1, Math.ceil(a.distanceTo(b) / 0.015)), nv = Math.max(1, Math.ceil(a.distanceTo(c) / 0.015));
      for (let u = 0; u <= nu; u++) for (let v = 0; v <= nv; v++) {
        const p = new THREE.Vector3().copy(a).lerp(b, u / nu), q = new THREE.Vector3().copy(c).lerp(d, u / nu);
        out.push(p.lerp(q, v / nv));
      }
    }
    return out;
  });
  const pose = new THREE.Object3D(), tmp = new THREE.Vector3();
  const split = (on: boolean) => { for (const s of stay) { s.mesh.geometry.setIndex(on ? s.cut.inner : s.cut.shut); s.still.visible = on; } capG.visible = on; };
  const apply = (o: THREE.Object3D, a: number) => {
    if (kind === 'butterfly') butterflyPose(o, a, true);
    else o.rotation.set(0, -SWING_OPEN * a, 0);
  };
  const at = (p: THREE.Vector3, a: number, out = new THREE.Vector3()) => {
    pose.position.copy(pivot); apply(pose, a); pose.updateMatrix();
    return out.copy(p).sub(pivot).applyMatrix4(pose.matrix);
  };
  let amount = 0;
  const way = body ? doorway(body, car, rovente ? skinG : undefined) : null;
  const patch = (under?.getObjectByName('contact-shadow') as THREE.Mesh | undefined)?.material as THREE.MeshBasicMaterial | undefined, patch0 = patch?.opacity ?? 0;
  const door: CarDoor = {
    kind, group, hinge, pivot, limit: 1,
    get amount() { return amount; },
    set(a: number) {
      a = clamp(a, 0, 1) * door.limit;
      if (a === amount) return;
      amount = a;
      apply(hinge, a);
      for (const f of followers) apply(f, a);
      const on = a > 1e-4;
      if (on !== skinG.visible) { way?.(on); split(on); }
      skinG.visible = holeG.visible = on;
    },
    shade(k: number) {
      if (k === shaded) return; shaded = k;
      for (let i = 0; i < 4; i++) (own[4 + i] as THREE.MeshStandardMaterial | undefined)?.color?.setHex(TONES[i]).multiplyScalar(1 - OPENING_SHADE[i] * k);
    },
    lighten(k: number, keep = STEP_PATCH) { ground?.show(k); if (patch) patch.opacity = patch0 * (1 - (1 - keep) * k); },
    state() {
      const p = at(corner, amount, tmp);
      return { kind, amount: +(amount / (door.limit || 1)).toFixed(4), limit: +door.limit.toFixed(3), degrees: +((kind === 'butterfly' ? 1.165 : SWING_OPEN) * amount * 180 / Math.PI).toFixed(2), rise: +(p.y - corner.y).toFixed(3), out: +(-p.x - W(p.z)).toFixed(3), shown: skinG.visible, mirror: !!mirror };
    },
    pointsAt(a: number) { return outline.map((p) => at(p, a)); },
    surfaceAt(a: number) { return surface.map((p) => at(p, a)); },
    denseAt(a: number) { return denseOf().map((p) => at(p, a)); },
    mirrorAt(a: number) { return mirrorPts.map((p) => at(p, a)); },
    mirror: !!mirror,
    card() {
      if (!lent.length) return null;
      const g = new THREE.Group(); g.name = 'door-card';
      for (const l of lent) {
        const b = new THREE.BufferGeometry(); for (const n of Object.keys(l.from.attributes)) b.setAttribute(n, l.from.attributes[n]);
        b.setIndex(l.index); b.boundingSphere = l.from.boundingSphere;
        const m = new THREE.Mesh(b, l.material); m.name = l.name + '-card'; m.receiveShadow = true; g.add(m);
      }
      return g;
    },
    wear(card) { skinG.add(card); },
    follow(obj, parent) {
      const f = new THREE.Group(); f.name = 'door-follow'; f.position.copy(pivot); obj.position.copy(pivot).negate();
      cutFollower(obj);
      obj.traverse((o) => { const x = o as THREE.Mesh; if (!x.isMesh || x.matrix.elements[12] || x.matrix.elements[13] || x.matrix.elements[14] || Array.isArray(x.material) || x.material.transparent) return;   // (not the live mirror, not the glass)
        lent.push({ from: x.geometry, index: stay.find((s) => s.mesh === x)?.cut.inner ?? x.geometry.index, material: x.material, name: x.name }); });
      for (const G of [capG, lipG]) G.traverse((o) => { const x = o as THREE.Mesh; if (x.isMesh) lent.push({ from: x.geometry, index: x.geometry.index, material: x.material as THREE.Material, name: x.name }); });
      f.add(obj); parent.add(f); followers.push(f); apply(f, amount);
      obj.add(capG); for (const s of stay) parent.add(s.still);
      split(skinG.visible);
    },
    followCheck() {
      let inside = 0, ahead = 0; const where: string[] = [];
      for (const p of followPts) {
        if (p.z < frontAt(p.y) + followCut - 0.002) ahead++;
        for (let k = 1; k <= 20; k++) if (crosses(at(p, k / 20, tmp))) { inside++; if (where.length < 3) where.push(`${k / 20} ${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)} -> ${tmp.x.toFixed(2)},${tmp.y.toFixed(2)},${tmp.z.toFixed(2)}`); break; }
      }
      return { cut: +followCut.toFixed(3), samples: followPts.length, inside, ahead, where };
    },
    dispose() {
      way?.(false); split(false); door.lighten(0);
      capG.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); capG.removeFromParent();
      // (the still half shares the card's own buffers: they are taken off it first, or letting it go would let them go)
      for (const s of stay) { const g = s.still.geometry; s.still.removeFromParent(); for (const n of Object.keys(g.attributes)) g.deleteAttribute(n); g.dispose(); delete s.mesh.geometry.userData.doorway; }
      if (mirror) { if (home) home.add(mirror); else mirror.removeFromParent(); }
      for (const f of followers) { const o = f.children[0]; if (o) { o.position.set(0, 0, 0); f.parent?.add(o); } f.removeFromParent(); }
      group.removeFromParent();
      group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      for (const x of own) x?.dispose(); ground?.dispose();
    },
  };
  return door;
}

/** add the driver's door to a car built by buildCar (its group's userData.materials), or null without them */
export function addCarDoor(g: THREE.Group, car: CarId, kind: DoorKind, quality: 'phone' | 'high' = 'phone') {
  const mats = g.userData.materials as Record<string, THREE.Material> | undefined;
  if (!mats) return null;
  // (a coach-built body brings its own leaf: src/ultra/vespera.ts)
  if (g.userData.coachDoor) { const d = g.userData.coachDoor as CarDoor; d.ground?.(); return d; }
  const d = buildCarDoor(car, kind, mats, quality, (g.userData.doorMirror as THREE.Object3D | undefined) ?? null, g, g, true);
  g.add(d.group);
  return d;
}

/**
 * How far the door may open in a bay: the largest share of the full opening that the leaf reaches, from shut, without a
 * point of it or its mirror being `blocked(x, z)` (in the car's frame, metres, ground plan) on the way. It may be next to
 * nothing (2026-12-23: a floor of 0.35 put a swing door 0.4 m from the next car into it); the step then passes a door
 * that stands barely open. The
 * walking pages pass their colliders (another parked car, a post); the drive scene takes the same number from the page.
 */
export function bayLimit(door: CarDoor, blocked: (x: number, z: number) => boolean) {
  const clear = (f: number) => ![...door.pointsAt(f), ...door.mirrorAt(f)].some((p) => blocked(p.x, p.z));
  for (let i = 1; i <= 20; i++) if (!clear(i / 20)) {
    let f = (i - 1) / 20;
    while (f + 0.01 < i / 20 && clear(f + 0.01)) f += 0.01;
    return +f.toFixed(2);
  }
  return 1;
}

/**
 * Clipping report for the tests (repair round, 2026-12-21: the first version tested only the leaf's outline points
 * against the mirror's centre point, and passed while the raised butterfly cut through the housing). Over the opening
 * (10 steps):
 *   - inside: leaf samples (every grid point of the skin, the card and the glass) and the carried mirror's samples
 *     (housing, glass and stalk) inside the body (under the canopy's roof, or under the skin below the belt), away
 *     from the hinge;
 *   - mirrorHits: dense leaf samples (about every 1.5 cm) inside the driver's mirror housing (its superellipse pod as
 *     an ellipsoid 10% oversize, in the mirror's own aim) or within 1.5 cm of its stalk's centre line, in the mirror's
 *     real mount: riding on the leaf when the door carries it, on the body when it doesn't; the hits the shut door
 *     already has (the stalk's root in the door's shoulder) are not counted;
 *   - fixedMirrorHits: the same against a mirror left on the body (what the door would cut without carrying it).
 */
export interface Clearance { inside: number; mirrorInside: number; where: string[]; roofClear: number | null; mirrorCarried: boolean; mirrorHits: number; fixedMirrorHits: number; samples: number }
export function doorClearance(car: CarId, door: CarDoor): Clearance {
  if (door.clearance) return door.clearance();
  const O = doorOutline(car), P = O.P, GB = curve(P.GB);
  const zF = Math.min(O.fb[0], O.ft[0]) - 0.03, zR = Math.max(O.rb[0], O.rt[0]) + 0.03, card = P.cabinW - 0.06;
  const B = bodyFor(car), MS = P.mirrorScale ?? 1, L = P.mirrorStalk ?? 1, A = B.MIRROR.at;
  const mq = B.mirrorGlassPlacement(-1).q, inv = mq.clone().invert();
  const c0 = new THREE.Vector3(-A.x, A.y, A.z);
  const stalk: THREE.Vector3[] = [];
  for (let k = 0; k <= 16; k++) {
    const t = k / 16, e = t * t * (3 - 2 * t);
    stalk.push(new THREE.Vector3(-(A.x - 0.143 * L + 0.118 * t * (L > 1 ? 1 + (L - 1) * 0.8 : 1)), A.y - 0.147 * L + 0.132 * e * (L > 1 ? 1 + (L - 1) * 0.9 : 1), A.z + 0.032 - 0.022 * t));
  }
  const ax = (0.205 * MS / 2) * 1.1, ay = (0.094 * MS / 2) * 1.1, az = (0.12 * MS / 2) * 1.1, tmp = new THREE.Vector3();
  // the mirror's volume posed as the leaf is at `a` (carried) or at rest (on the body)
  const pose = new THREE.Object3D(), undo = new Map<number, THREE.Matrix4>();
  const inMirror = (p: THREE.Vector3, a: number) => {
    // bring the sample into the mirror's rest frame: undo the leaf's pose for a carried mirror
    tmp.copy(p);
    if (a > 0) {
      let m = undo.get(a);
      if (!m) { pose.position.set(0, 0, 0); if (door.kind === 'butterfly') butterflyPose(pose, a, true); else pose.rotation.set(0, -SWING_OPEN * a, 0); pose.updateMatrix(); m = pose.matrix.clone().invert(); undo.set(a, m); }
      tmp.sub(door.pivot).applyMatrix4(m).add(door.pivot);
    }
    const l = tmp.clone().sub(c0).applyQuaternion(inv);
    if ((l.x / ax) ** 2 + (l.y / ay) ** 2 + (l.z / az) ** 2 <= 1) return true;
    for (const q of stalk) if (q.distanceTo(tmp) < 0.015) return true;
    return false;
  };
  const dense = (a: number) => door.denseAt(a);
  const restHits = () => dense(0).filter((p) => inMirror(p, 0)).length;
  const base = restHits();
  let inside = 0, roofMin = Infinity, mirrorHits = 0, fixedMirrorHits = 0, mirrorInside = 0;
  const where: string[] = [];
  const rest = [...door.surfaceAt(0), ...door.mirrorAt(0)];
  for (let i = 1; i <= 10; i++) {
    const a = i / 10;
    const pts = [...door.surfaceAt(a), ...door.mirrorAt(a)], nLeaf = door.surfaceAt(a).length;
    for (const [n, p] of pts.entries()) {
      // a point that has not left its shut place (on the hinge line) cuts nothing the shut door doesn't
      if (p.distanceTo(rest[n]) < 0.03) continue;
      const x = -p.x;
      // the door's own opening (its outline from the sill to the window's top, out from the door card) is the leaf's
      // to move through; anywhere else inside the body is a clip: the fender ahead, the body behind, the cabin past
      // the door card, the roof over the window
      const own = p.z > zF && p.z < zR && p.y > P.YSILL - 0.02 && p.y < O.topLine(p.z) + 0.03 && x > card;
      if (own || p.z <= P.ZF || p.z >= P.ZR) continue;
      const belt = O.beltAt(p.z);
      const underRoof = p.y > belt && p.z > P.ZC0 && p.z < P.ZC1 && x < GB(p.z) - 0.02 && p.y < O.RH(p.z) - 0.02;
      const underSkin = p.y <= belt && p.y > P.YSILL + 0.02 && x < O.W(p.z) - 0.03;
      if (underRoof || underSkin) { inside++; if (n >= nLeaf) mirrorInside++; if (where.length < 3) where.push(`${a} ${n >= nLeaf ? 'mirror ' : ''}${underRoof ? 'roof' : 'skin'} ${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)} ${(1000 * ((underRoof ? GB(p.z) : O.W(p.z)) - x)).toFixed(0)} mm in`); }
      if (p.z > P.ZC0 && p.z < P.ZC1 && x < GB(p.z) - 0.02) roofMin = Math.min(roofMin, p.y - O.RH(p.z));
    }
    const d = dense(a);
    const carried = d.filter((p) => inMirror(p, door.mirror ? a : 0)).length;
    mirrorHits += Math.max(0, carried - base);
    fixedMirrorHits += Math.max(0, d.filter((p) => inMirror(p, 0)).length - base);
  }
  return { inside, mirrorInside, where, roofClear: roofMin === Infinity ? null : +roofMin.toFixed(3), mirrorCarried: door.mirror, mirrorHits, fixedMirrorHits, samples: door.denseAt(0).length };
}

/**
 * The leaf's least horizontal distance to a standing person (a vertical line at x, z in the car's frame, from the
 * ground to head height), over its whole travel: the walking pages' spawn must be clear of a closing door.
 */
export function leafDistance(door: CarDoor, x: number, z: number) {
  let min = Infinity;
  for (let i = 0; i <= 20; i++) for (const p of door.surfaceAt(i / 20)) if (p.y > 0.05 && p.y < 1.9) min = Math.min(min, Math.hypot(p.x - x, p.z - z));
  return +min.toFixed(3);
}

/**
 * The tests' clipping report for every body and both kinds (a door built from plain stand-in materials, with the
 * driver's mirror carried as the game and the walking pages build it), and each leaf's least distance to a person
 * standing at the walking pages' spawn point (car frame, `spawn`).
 */
export function clearanceAll(cars: readonly CarId[], spawn: { x: number; z: number }) {
  const stand = new THREE.MeshBasicMaterial();
  const mats: Record<string, THREE.Material> = new Proxy({}, { get: () => stand });
  const out: Record<string, unknown>[] = [];
  for (const car of cars) for (const kind of ['swing', 'butterfly'] as DoorKind[]) {
    const mk = new Kit(); bodyFor(car).mirrorParts(mk, -1, true);
    const mg = new THREE.Group(); mk.build(mats, mg);
    const d = buildCarDoor(car, kind, mats, 'phone', mg);
    out.push({ car, kind, ...doorClearance(car, d), spawnClear: leafDistance(d, spawn.x, spawn.z) });
    d.dispose(); mg.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  }
  stand.dispose();
  return out;
}

/** (2026-12-28, memory: the Rovente on foot went over the phone's budget) A parked car's parts without the points no triangle uses, and with
 *  the exact doubles joined. A door cut in a panel leaves its piece's points behind in the panel, and the cockpit's door card brings the whole
 *  cabin's: the Rovente's carbon held 56,000 points for 3,700. Every triangle stays, in its order, on the same numbers. Before the
 *  car is first drawn. `lent`: what hangs on the cockpit's own buffers gets its own here; those are not touched */
export function compactParts(root: THREE.Object3D, lent?: THREE.Object3D | null) {
  const sets = new Map<unknown, THREE.BufferGeometry[]>(), borrowed = new Set<THREE.BufferGeometry>();
  lent?.traverse((o) => { if ((o as THREE.Mesh).isMesh) borrowed.add((o as THREE.Mesh).geometry); });
  root.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh || (o as THREE.InstancedMesh).isInstancedMesh || (o as THREE.SkinnedMesh).isSkinnedMesh) return;
    const g = m.geometry; if (!g.index || Object.keys(g.morphAttributes).length || Object.values(g.attributes).some((a) => !(a.array instanceof Float32Array))) return;
    const k = g.attributes.position, l = sets.get(k); if (!l) sets.set(k, [g]); else if (!l.includes(g)) l.push(g);
  });
  for (const list of sets.values()) {
    const names = Object.keys(list[0].attributes), at = names.map((n) => list[0].attributes[n] as THREE.BufferAttribute), n = at[0].count;
    if (list.some((g) => names.length !== Object.keys(g.attributes).length || names.some((k, i) => g.attributes[k] !== at[i]))) continue;
    // every index drawn from these points: the one on now and, for a doorway, the shut and the open one
    const lists = new Set<THREE.BufferAttribute>();
    for (const g of list) { lists.add(g.index!); const cut = g.userData.doorway as Cut | undefined; if (cut) { lists.add(cut.shut); lists.add(cut.open); } }
    const bits = at.map((a) => new Uint32Array(a.array.buffer, a.array.byteOffset, a.array.length)), size = at.map((a) => a.itemSize);
    const to = new Int32Array(n).fill(-1), from: number[] = [], slots = new Int32Array(1 << Math.ceil(Math.log2(n * 2 + 2))).fill(-1), mask = slots.length - 1;
    const same = (a: number, b: number) => { for (let k = 0; k < bits.length; k++) for (let c = 0, w = size[k]; c < w; c++) if (bits[k][a * w + c] !== bits[k][b * w + c]) return false; return true; };
    const place = (v: number) => {
      let h = 7; for (let k = 0; k < bits.length; k++) for (let c = 0, w = size[k]; c < w; c++) { h = Math.imul(h ^ bits[k][v * w + c], 0x9e3779b1); h ^= h >>> 15; }
      for (h &= mask; slots[h] >= 0; h = (h + 1) & mask) if (same(from[slots[h]], v)) return slots[h];
      slots[h] = from.length; from.push(v); return slots[h];
    };
    for (const ix of lists) for (let i = 0; i < ix.count; i++) { const v = ix.array[i]; if (to[v] < 0) to[v] = place(v); }
    if (from.length > n * 0.95) continue;
    names.forEach((k, j) => {
      const w = size[j], src = at[j].array, d = new Float32Array(from.length * w); from.forEach((v, i) => { for (let c = 0; c < w; c++) d[i * w + c] = src[v * w + c]; });
      const a = new THREE.BufferAttribute(d, w, at[j].normalized); for (const g of list) g.setAttribute(k, a);
    });
    const next = new Map([...lists].map((ix) => { const d = from.length > 65535 ? new Uint32Array(ix.count) : new Uint16Array(ix.count); for (let i = 0; i < d.length; i++) d[i] = to[ix.array[i]]; return [ix, d]; }));
    // (a doorway swaps its own two lists as the door opens: those keep their objects)
    const own = !list.some((g) => borrowed.has(g));
    for (const [ix, d] of next) if (own) ix.array = d;
    if (!own) for (const g of list) g.setIndex(new THREE.BufferAttribute(next.get(g.index!)!, 1));
    for (const g of list) delete g.userData.doorway;   // (its piece's points are gone: a second door would cut its own)
  }
}
