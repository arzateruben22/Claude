// The OC Hypercar's modelled cabin (control/hypercar/phase4/OC_Hypercar_P4.blend, exported to glTF) bound to the game.
// This file loads nothing: bindCabin takes a loaded glTF scene (or any subtree of one) already in the game's axes
// (the car faces -z, y up, the root turned at export: phase3/README.md) and wires the parts the game drives by name.
// Two callers: the GLB car (src/game/vehicle/car3d, PlayerCar.buildFromModel), whose body carries the cabin and whose
// steering wheel is already on a pivot (o.wheel); and PlayerCar.attachCabin, a raw export inside the code-built car
// (the suite's fixture and the proof frames).
//
//   bindCabin(root, { quality, wheel?, gameWheel? }): GlbCabin      a Cockpit (cockpit.ts) and the seat's facts
//     wheel: a pivot whose rotation.z steers, inside a mount at the hub with the wheel's frame (x right, y up in the
//       wheel's plane, z along the column toward the driver): car3d/model.ts makes one and moves the wheel's meshes
//       under it. Without it the model's own steer_column node is turned
//     gameWheel: the game's own steering wheel in place of the model's (owner, 2026-11-30, of the modelled cockpit:
//       "our original cockpit / steering wheel was looking better"): the code-built luxury wheel's mount (cockpit.ts:
//       rim, hub, spokes, thumb pads, the two live dials, the shift lights) and its paddles, lent by PlayerCar from a
//       code-built cockpit. It goes on the model's column, the model's own wheel is not drawn, and the hands hold it
//       as they were made to (no fit).
//
// The trim's materials are the game's too (TRIM below): the model's flat exported colours give way, by material name, to
// the same Alcantara, carbon weave, leathers and metals the code-built hypercar's cabin wears (car-mats, the same
// cached materials and textures), with the box-projected UVs and the baked occlusion attribute those materials read
// written onto the model's meshes at bind.
//
// What it binds, and the names it needs kept through any mesh merging at export (gltfpack -kn):
//   display_cluster, display_centre   blank flat meshes (extras px: [w, h]; the node itself or the first mesh under it).
//       The picture is laid on the mesh's own rectangle as the driver sees it: the binder writes the UVs from the
//       vertices' places, so the model's own UVs are not needed (a packed asset has none: gltfpack drops them from an
//       untextured mesh) and a slot modelled facing the windscreen still reads the right way round. Each gets an
//       emissive material whose map is a live canvas (car-dash hyperSlotCluster / hyperSlotCentre): the game's own readout (speed, gear,
//       revs and redline, profile, TCS and ABS, tune, Thrust tank, Go To, clock), nothing baked. Each is redrawn only
//       when what it shows changed, the cluster looked at 15 times a second (8 on phones) and the centre screen at half
//       that on a tick the cluster isn't drawn, so never two uploads in a frame; and never from outside the seat
//       (setSeatView(false)): the budget is 'The modelled cabin' in PROJECT_OC_HYPERCAR.md
//   steer_column                      turned about its own column axis by steer(angle) (the node's local +y: Blender's
//       local Z after the Y-up export), the same drawn angle PlayerCar gives the code-built wheel; its *shroud children
//       are counter-turned, so the column's cover stays still. The axis must point at the driver (checked against the eye;
//       a model with it reversed is turned the other way)
//   steering_rim_*                    the rim, measured: where it runs under each hand and how it is turned there
//       (GripFit, hands.ts), so the driver's hands sit on this rim, not on spec.ts's; and its section, reported
//       (rim.section) against the one the hands are meshed round
//   steering_shiftlight_N             three banks from the middle out, lit with the revs (62 %, 76 %, 88 % of the
//       redline; all flash at the limiter), the outer pair red
//   eye                               the driver's eye; the seat camera is it plus the fit's nudge
//   *Glass* materials, extras outside_only, and the body's triangles inside the fit's seatCut boxes: hidden from the
//       seat (setSeatView(true)). See 'Occlusion' below
//   extras seat_only                  drawn from the seat alone: trim that frames the driver's view where the body's
//       own frame is not drawn from there (rev 2's A-pillars, which would stand through the body seen from outside)
//
// The fit (CABIN_FITS, by the model's revision: root extras cabin_rev, 1 if absent). The first-pass cockpit was accepted
// with leftovers (phase4/README.md); the ones that are numbers are applied here at bind time and listed for the model:
// each `moves` entry is to be baked into build_p4.py, after which the model says cabin_rev 2 and rev 2's fit moves nothing.
//
// Occlusion (measured from the eye, tools/cabin-probe.mjs): the TRELLIS body under the new glass canopy is an open,
// double-walled ring whose inner faces hang 0.19 to 0.45 m in front of the eye from 7 degrees above the horizon up, so
// the windscreen as modelled is a slit from 6 degrees below the horizon to 4-7 above. No near plane can remove it (the
// rim is 0.42 m away, the cluster 0.5). So, from the seat only: the canopy glass is not drawn (as the code-built car's
// isn't), and the body's triangles whose centres lie in the greenhouse (seatCut: above the beltline, between the cowl and
// the bulkhead) are left out of the draw range: the index buffer is reordered once at bind, kept triangles first, so
// from outside the body is one draw call as before and from the seat it is one shorter draw call. What frames the
// view is then the cabin's own headliner; A-pillar and header trim is listed for modelling (PROJECT_OC_HANDOFF.md).
// And the cabin is not a closed shell (no firewall, gaps beside the door cards): from inside, the body's outer skin is
// back-facing and culled, so every gap showed the road going by. Two rules close it. The liner: from the seat the cut
// body is drawn once more, back faces only, unlit near-black, so whatever the trim leaves open shows the dark inside of
// the body, never the world (one more draw call of that mesh from the seat: with LODs it is the smallest one's job).
// And the fit's panels: flat black quads where the model has none yet (rev 1: the footwell's front).
import * as THREE from 'three';
import * as DS from './car-dash';
import * as M from './car-mats';
import { GRIP, WHEEL_AT, WHEEL_TILT, rimAt, rimA, rimB } from './spec';
import type { Cockpit } from './cockpit';
import type { GripFit } from './hands';

/** a box in the car's frame: x0, x1, y0, y1, z0, z1 (m) */
export type Box = [number, number, number, number, number, number];
export interface CabinFit {
  /** nodes moved from where the model has them: name -> [x, y, z] in the car's frame (m) */
  moves: Record<string, [number, number, number]>;
  /** nodes not drawn at all */
  hide: string[];
  /** the seat camera off the model's eye (PlayerCar.eyeNudge), its landscape pitch and its extra field of view
   *  (car-shape eyeNudge, seatPitchL, seatFov: the same meanings), and its near plane (m) */
  eyeNudge: [number, number, number]; seatPitchL: number; seatFov: [number, number]; near: number;
  /** the exterior meshes whose triangles inside the boxes are not drawn from the seat; liner: those meshes drawn once
   *  more from the seat, back faces in near-black */
  cut: { meshes: RegExp; boxes: Box[]; liner: boolean };
  /** flat black panels where the model has none: four corners each, the car's frame (m) */
  panels: { name: string; quad: [number, number, number][] }[];
  /** the ambient strips' emissive intensity at night and by day (materials named *Ambient*), and the displays' */
  amb: [number, number]; screen: [number, number];
  /** the cabin's own trim (everything under `trim`'s nodes) takes this share of the sky's reflection: a glossy black
   *  a hand's width from the eye mirrors the bright sky and the ground as blue and tan bands (the code-built cabin's
   *  rough trim is turned down the same way by day, PlayerCar.setCabinLight) */
  env: number; trim: RegExp;
}
// Rev 1: OC_Hypercar_P4.blend as accepted on 2026-11-30.
//   display_cluster: 7 cm down and 1.7 cm toward the driver. From the model's eye its rim's carbon top lies across the
//     middle of the cluster (37 % of it seen). The two leftovers' options, measured the same way: raised 2 cm, 45 %
//     (its lower half still behind the rim); the code-built car's camera nudge (1 cm up, 12 cm forward), 35 % (nearer,
//     the rim covers more); both, 53 %. Lowered into the wheel's upper opening it is seen 86 %, the paddles over its
//     lower corners, as in the owner's interior.png and wheel.png, where the cluster reads through the wheel
//   cockpit_binnacle_hood: hidden (it stood over the old place; the dash's roll behind the cluster is its brow now)
//   cockpit_mirror: hidden. The roof is 9 cm over the eye, so the mirror hangs 1 cm above eye height, 0.6 m ahead: on
//     the horizon, across the road to the right. The code-built hypercar has none for the same reason (cockpit.ts)
//   display_centre: 7 cm toward the driver. As modelled the screen lies inside its own bezel's box, and both behind
//     the dash's skin (0 % seen from any seat); 7 cm out it stands 1.6 cm proud of the dash at its top edge, 70 % seen
//     from the driver's eye (the rest behind the wheel's right side). The bezel stays where it is, inside the dash
//   the seat camera: the model's eye, no nudge. Forward, the rim grows over the cluster; up, there is no room: the
//     headliner's nearest point is 8.5 cm from the eye as modelled (up and to the left), and a near plane's corner is
//     near x sqrt(1 + tan^2(v/2) (1 + aspect^2)) from the camera: at 0.05 that is 7.6 cm on a phone held upright (a
//     92-degree view) and 9.2 cm on a 16:9 screen (74 degrees), so a view tipped up at the roof would cut into it there.
//     Hence near 0.045 (6.8 and 8.3 cm). The code-built hypercar's landscape pitch and field of view
const REV1: CabinFit = {
  moves: { display_cluster: [0, -0.07, 0.017], display_centre: [0, 0, 0.07] },
  hide: ['cockpit_binnacle_hood', 'cockpit_mirror'],
  eyeNudge: [0, 0, 0], seatPitchL: -0.24, seatFov: [3, 3], near: 0.045,
  // the greenhouse (above the door cards' tops, from the cowl to the bulkhead), and the footwell's far end (the nose's
  // inner walls between the old interior's cut at z -0.80 and the firewall panel below)
  // and a strip each side just inside the door cards (the old interior was cut out to 0.53 m; what was left between
  // there and the cards, 0.52 to 0.55 m out, showed as white shards beside the footwell)
  cut: { meshes: /^OC_Hypercar_Body/, boxes: [[-0.85, 0.85, 0.8, 1.3, -0.86, 0.8], [-0.56, 0.56, 0.15, 0.84, -1.02, -0.78], [-0.6, -0.5, 0.15, 0.8, -1.05, 0.75], [0.5, 0.6, 0.15, 0.8, -1.05, 0.75]], liner: true },
  // the footwell's front: the model has a floor, sills and a rear bulkhead but nothing ahead of the pedals, so the seat
  // looked into the nose (the TRELLIS wheel wells' inner walls). A wall behind the pedals and a lid up to the dash's
  // lower edge
  panels: [
    { name: 'fit_firewall', quad: [[-0.56, 0.17, -1.02], [0.56, 0.17, -1.02], [0.56, 0.46, -1.02], [-0.56, 0.46, -1.02]] },
    { name: 'fit_firewall_lid', quad: [[-0.56, 0.46, -1.02], [0.56, 0.46, -1.02], [0.56, 0.4, -0.83], [-0.56, 0.4, -0.83]] },
  ],
  amb: [2.6, 1.8], screen: [1.0, 1.25],
  env: 0.3, trim: /^(cockpit|steer_column|door_[LR]_hinge)$/,
};
// Rev 2: OC_Hypercar_P4r2.blend (phase4/scripts/build_p4r2.py). The cluster and the centre screen are where rev 1's
// moves put them, facing the driver; the hood and the mirror are gone; the footwell has its wall. Nothing is moved,
// hidden or added here; the seat cut, the liner and the seat camera are rev 1's.
export const CABIN_FITS: Record<number, CabinFit> = { 1: REV1, 2: { ...REV1, moves: {}, hide: [], panels: [] } };

export interface GlbCabin extends Cockpit {
  /** the model's revision and the fit applied */
  rev: number; fit: CabinFit;
  /** the driver's eye in the car's frame (null: the model has no eye node; the caller keeps its own) */
  eye: THREE.Vector3 | null;
  /** the steering wheel in the car's frame: its hub, its axis (toward the driver) and the frame the hands are placed in
   *  (the arms' group goes at armsAt / armsQuat: hands.ts builds them round spec.ts's wheel) */
  hub: THREE.Vector3; axis: THREE.Vector3; armsAt: THREE.Vector3; armsQuat: THREE.Quaternion;
  /** the hands on this rim (hands.ts HandsOptions.grip), null when the model has no rim to measure; and the rim's
   *  section under each hand (half thickness in the wheel's plane and along its axis, m) beside the hands' own */
  grip: { right: GripFit; left: GripFit } | null;
  rim: { section: { right: [number, number]; left: [number, number] }; spec: [number, number] } | null;
  /** turn the wheel (rad, + to the left: PlayerCar's drawn wheel angle) */
  steer(angle: number): void;
  /** from the seat (true) or from outside: hides what only makes sense from outside, and stops the displays' redraws */
  setSeatView(seat: boolean): void;
  /** the cabin by day and night (0 night .. 1 day): the ambient strips and the displays */
  setLight(day: number): void;
  /** the displays (tests): each slot's canvas size, real size (m) and painter */
  slots: { cluster: SlotInfo | null; centre: SlotInfo | null };
  /** triangles left out of the seat view's draw, per cut mesh */
  cuts: { name: string; kept: number; cut: number }[];
  dispose(): void;
}
/** fixed: what the binder put right on the slot's mesh ('u': its UVs ran right to left as the driver sees it, 'v': upside
 *  down, 'back': its face is turned away from the driver, so it is drawn two-sided): each is the model's to correct */
export interface SlotInfo { mesh: THREE.Mesh; px: [number, number]; size: [number, number]; painter: DS.DashPainter; fixed: string[] }

const rel = (o: THREE.Object3D, root: THREE.Object3D) => new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(o.matrixWorld);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Leave a mesh's triangles whose centres lie inside any box (the frame's axes) out of its seat-view draw: the index
 *  buffer is reordered, kept triangles first. Returns the two counts and the switch. */
export function seatCut(mesh: THREE.Mesh, boxes: Box[], frame: THREE.Object3D) {
  const g = mesh.geometry, index = g.index, pos = g.attributes.position as THREE.BufferAttribute | undefined;
  if (!index || !pos) return { kept: 0, cut: 0, set: (_seat: boolean) => {} };
  const src = index.array, n = src.length, m = rel(mesh, frame), e = m.elements;
  const keep = new (src.constructor as Uint32ArrayConstructor)(n), drop = new (src.constructor as Uint32ArrayConstructor)(n);
  let nk = 0, nd = 0;
  for (let i = 0; i < n; i += 3) {
    let x = 0, y = 0, z = 0;
    for (let k = 0; k < 3; k++) { const v = src[i + k]; x += pos.getX(v); y += pos.getY(v); z += pos.getZ(v); }
    x /= 3; y /= 3; z /= 3;
    const cx = e[0] * x + e[4] * y + e[8] * z + e[12], cy = e[1] * x + e[5] * y + e[9] * z + e[13], cz = e[2] * x + e[6] * y + e[10] * z + e[14];
    let inside = false;
    for (const B of boxes) if (cx > B[0] && cx < B[1] && cy > B[2] && cy < B[3] && cz > B[4] && cz < B[5]) { inside = true; break; }
    if (inside) { drop[nd++] = src[i]; drop[nd++] = src[i + 1]; drop[nd++] = src[i + 2]; } else { keep[nk++] = src[i]; keep[nk++] = src[i + 1]; keep[nk++] = src[i + 2]; }
  }
  (src as Uint32Array).set(keep.subarray(0, nk), 0); (src as Uint32Array).set(drop.subarray(0, nd), nk);
  index.needsUpdate = true;
  return { kept: nk / 3, cut: nd / 3, set: (seat: boolean) => g.setDrawRange(0, seat ? nk : Infinity) };
}

/** the game's steering wheel lent to a modelled cabin: its mount (the wheel's frame; its children turn), its paddles (a
 *  mesh in the lender's car frame, fixed to the car) and `frame`, the mount's place in that car frame */
export interface GameWheel { wheel: THREE.Object3D; paddles: THREE.Object3D | null; frame: THREE.Matrix4 }
// The trim, by the model's material names: the code-built hypercar cabin's own materials (cockpit.ts 'hyper': the same
// arguments, so the same cached materials). Ambient lines and stitch tubes keep the model's own emissive materials.
const TRIM: [RegExp, (q: 'phone' | 'high') => THREE.Material, boolean][] = [
  [/alcantara/i, (q) => M.alcantara(q, 0x2c2c2f), true],
  [/carbon/i, (q) => M.carbon(q, 0.04, { tint: 0x5a6068, env: 0.22, cc: 0.22, weave: 3 }), true],
  [/leather_white/i, (q) => M.leather(q, 0xd4d7dc, { tile: 0.12, sheen: 0.45 }), true],
  [/leather_black/i, (q) => M.leather(q, 0x2f2f32, { perforated: true, tile: 0.09, worn: true }), false],
  [/glossblack/i, () => M.gloss(), false],
  [/alumini?um/i, (q) => M.brushed(q, 0xc6cace), false],
  [/chrome/i, () => M.chrome(0.08), false],
];
// what those materials read from a mesh: UVs box-projected in the car's frame (10 cm a unit, car-kit boxUV) and a
// baked occlusion float per vertex. The occlusion here is a plain one for a cabin: darker toward the floor and
// forward under the dash, lighter up by the glass.
function trimAttributes(mesh: THREE.Mesh, m: THREE.Matrix4) {
  const g = mesh.geometry, p = g.attributes.position as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute | undefined;
  if (!p || !n) return false;
  const uv = new Float32Array(p.count * 2), ao = new Float32Array(p.count), P = new THREE.Vector3(), N = new THREE.Vector3();
  const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < p.count; i++) {
    P.fromBufferAttribute(p, i).applyMatrix4(m); N.fromBufferAttribute(n, i).transformDirection(m);
    const ax = Math.abs(N.x), ay = Math.abs(N.y), az = Math.abs(N.z);
    if (ax >= ay && ax >= az) { uv[i * 2] = P.z / 0.1; uv[i * 2 + 1] = P.y / 0.1; } else if (ay >= az) { uv[i * 2] = P.x / 0.1; uv[i * 2 + 1] = P.z / 0.1; } else { uv[i * 2] = P.x / 0.1; uv[i * 2 + 1] = P.y / 0.1; }
    ao[i] = (0.42 + 0.58 * sm(0.2, 0.8, P.y)) * (0.75 + 0.25 * sm(-1.0, -0.55, P.z)) * (0.88 + 0.12 * Math.max(0, N.y));
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('ao', new THREE.BufferAttribute(ao, 1));
  return true;
}

export function bindCabin(root: THREE.Object3D, o: { quality?: 'phone' | 'high'; wheel?: THREE.Object3D; gameWheel?: GameWheel | null } = {}): GlbCabin {
  const q = o.quality ?? 'high', high = q === 'high';
  root.updateMatrixWorld(true);
  const named = (n: string) => root.getObjectByName(n) ?? null;
  let rev = 1;
  root.traverse((c) => { const r = Number(c.userData?.cabin_rev); if (r) rev = r; });
  const fit = CABIN_FITS[rev] ?? CABIN_FITS[2];
  // ---- the fit's moves, in the car's frame
  for (const [name, d] of Object.entries(fit.moves)) {
    const n = named(name); if (!n?.parent) continue;
    // (from the model's own place, kept on the node: binding the same scene again moves nothing twice)
    const at0 = (n.userData.fit0 ??= n.position.clone()) as THREE.Vector3;
    n.position.copy(at0).add(new THREE.Vector3(...d).applyMatrix3(new THREE.Matrix3().setFromMatrix4(rel(n.parent, root)).invert()));
  }
  for (const name of fit.hide) { const n = named(name); if (n) n.visible = false; }
  root.updateMatrixWorld(true);

  // ---- the eye
  const eyeNode = named('eye');
  const eye = eyeNode ? new THREE.Vector3().setFromMatrixPosition(rel(eyeNode, root)) : null;

  // ---- the steering column
  // (o.wheel: the caller's pivot turns, and its mount gives the hub and the axis; else the model's own node, about its
  // local +y, which is Blender's local Z through the Y-up export)
  const pivot = o.wheel ?? null, mountOf = pivot?.parent ?? null;
  const col = pivot ?? named('steer_column') ?? new THREE.Group();
  const AX = new THREE.Vector3(0, 1, 0), q0 = col.quaternion.clone();
  const mCol = rel(mountOf ?? col, root), hub = new THREE.Vector3().setFromMatrixPosition(mCol);
  const axis = (pivot ? new THREE.Vector3(0, 0, 1) : AX.clone()).transformDirection(mCol);
  let sign = 1;
  if (!pivot && eye && axis.dot(eye.clone().sub(hub)) < 0) { sign = -1; axis.negate(); }
  const fixed = pivot ? [] : col.children.filter((c) => /shroud/i.test(c.name) || c.userData?.fixed).map((c) => ({ o: c, p: c.position.clone(), q: c.quaternion.clone() }));
  const tq = new THREE.Quaternion();
  let host: THREE.Object3D | null = null;                       // what turns the game's own wheel, when one is lent (below)
  const steer = (a: number) => {
    if (host) { host.rotation.z = a; return; }
    if (pivot) { pivot.rotation.z = a; return; }
    col.quaternion.copy(q0).multiply(tq.setFromAxisAngle(AX, sign * a));
    tq.invert();
    for (const f of fixed) { f.o.position.copy(f.p).applyQuaternion(tq); f.o.quaternion.copy(tq).multiply(f.q); }
  };
  // the wheel's frame as hands.ts has it (x right, y up in the wheel's plane, z along the axis toward the driver), in
  // the car's frame; the arms are built round spec.ts's wheel (WHEEL_AT, WHEEL_TILT), so their group goes at
  // wheel * spec^-1: the hub on this hub, the tilt on this tilt
  const zW = axis.clone(), xW = new THREE.Vector3(0, 1, 0).cross(zW);
  if (xW.lengthSq() < 1e-6) xW.set(1, 0, 0);
  xW.normalize();
  const yW = zW.clone().cross(xW);
  const mWheel = mountOf ? mCol.clone() : new THREE.Matrix4().makeBasis(xW, yW, zW).setPosition(hub);
  const mSpec = new THREE.Matrix4().makeRotationX(WHEEL_TILT).setPosition(WHEEL_AT);
  const mArms = mWheel.clone().multiply(mSpec.invert());
  const armsAt = new THREE.Vector3(), armsQuat = new THREE.Quaternion();
  mArms.decompose(armsAt, armsQuat, new THREE.Vector3());

  // ---- the rim under the hands: its centreline and section about each grip's angle, from the rim meshes' vertices
  // (the meshes named *rim*; in an asset whose wheel was joined into one mesh, every vertex of the wheel within 3 cm of
  // the rim's plane and in the outer quarter of its radius: the spokes' ends and the paddles are not where the hands are)
  let rimPts: number[] = [];
  {
    const inv = mWheel.clone().invert(), v = new THREE.Vector3(), all: number[] = [];
    const turnedBack = pivot ? new THREE.Matrix4().makeRotationZ(-pivot.rotation.z) : null;   // (measured with the wheel straight)
    col.traverse((c) => {
      const m = c as THREE.Mesh;
      if (!m.isMesh || fixed.some((f) => f.o === m)) return;
      const rim = /rim/i.test(m.name) && !/stitch/i.test(m.name);
      const p = m.geometry.attributes.position as THREE.BufferAttribute, mm = inv.clone().multiply(rel(m, root));
      if (turnedBack) mm.premultiply(turnedBack);
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mm); (rim ? rimPts : all).push(v.x, v.y, v.z); }
    });
    if (!rimPts.length) {
      let rMax = 0;
      for (let i = 0; i < all.length; i += 3) if (Math.abs(all[i + 2]) < 0.03) rMax = Math.max(rMax, Math.hypot(all[i], all[i + 1]));
      for (let i = 0; i < all.length; i += 3) if (Math.abs(all[i + 2]) < 0.03 && Math.hypot(all[i], all[i + 1]) > 0.75 * rMax) rimPts.push(all[i], all[i + 1], all[i + 2]);
    }
  }
  // (the middle of the vertices' extent about that angle, across the rim and along the axis: a mean leans toward
  // wherever the mesh is denser, the stitching's side of a full mesh or what a decimated one happens to keep)
  const about = (phi: number, half: number) => {
    let r0 = 1e9, r1 = -1e9, z0 = 1e9, z1 = -1e9, n = 0;
    for (let i = 0; i < rimPts.length; i += 3) if (Math.abs(wrap(Math.atan2(rimPts[i + 1], rimPts[i]) - phi)) < half) {
      const r = Math.hypot(rimPts[i], rimPts[i + 1]); r0 = Math.min(r0, r); r1 = Math.max(r1, r); z0 = Math.min(z0, rimPts[i + 2]); z1 = Math.max(z1, rimPts[i + 2]); n++;
    }
    const r = (r0 + r1) / 2;
    return n ? { x: Math.cos(phi) * r, y: Math.sin(phi) * r, z: (z0 + z1) / 2, n } : null;
  };
  const D = Math.PI / 180;
  const gripOf = (deg: number): { fit: GripFit; section: [number, number] } | null => {
    const phi = deg * D, c = about(phi, 5 * D), a = about(phi - 10 * D, 5 * D), b = about(phi + 10 * D, 5 * D);
    if (!c || !a || !b || c.n < 6) return null;
    const s0 = rimAt(phi - 10 * D), s1 = rimAt(phi + 10 * D), g = rimAt(phi);
    const tau = Math.atan2(b.y - a.y, b.x - a.x), turn = wrap(tau - Math.atan2(s1.y - s0.y, s1.x - s0.x));
    // the section: the vertices' spread across the rim (in its plane) and along the axis
    const nx = Math.sin(tau), ny = -Math.cos(tau);
    let r0 = 1e9, r1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < rimPts.length; i += 3) if (Math.abs(wrap(Math.atan2(rimPts[i + 1], rimPts[i]) - phi)) < 5 * D) {
      const r = rimPts[i] * nx + rimPts[i + 1] * ny; r0 = Math.min(r0, r); r1 = Math.max(r1, r); z0 = Math.min(z0, rimPts[i + 2]); z1 = Math.max(z1, rimPts[i + 2]);
    }
    return { fit: { dx: c.x - g.x, dy: c.y - g.y, dz: c.z, turn }, section: [(r1 - r0) / 2, (z1 - z0) / 2] };
  };
  // (with the game's own wheel on the column the hands hold what they were made for: no fit, nothing measured)
  const gw = o.gameWheel ?? null;
  const gR = gw ? null : gripOf(GRIP.right.deg), gL = gw ? null : gripOf(GRIP.left.deg);
  const grip = gR && gL ? { right: gR.fit, left: gL.fit } : null;
  const rim = gR && gL ? { section: { right: gR.section, left: gL.section }, spec: [rimA(GRIP.right.deg * D), rimB(GRIP.right.deg * D)] as [number, number] } : null;

  // ---- the displays
  const mats: THREE.Material[] = [];
  const slot = (name: string, px0: [number, number], make: (q: 'phone' | 'high', s: DS.DashSlot) => DS.DashPainter): SlotInfo | null => {
    const node = named(name);
    let mesh = node as THREE.Mesh | null;
    if (node && !mesh?.isMesh) { mesh = null; node.traverse((c) => { if (!mesh && (c as THREE.Mesh).isMesh) mesh = c as THREE.Mesh; }); }
    const p = mesh?.geometry?.attributes.position as THREE.BufferAttribute | undefined;
    if (!node || !mesh || !p || p.count < 3) return null;
    // The mesh's own rectangle as the driver sees it: its plane, the plane's direction to the viewer's right and the one
    // up it, and each vertex's place along them. The picture's UVs are written from those (u to the right, glTF's v down
    // the image), so it reads the right way round whichever way the mesh faces or was unwrapped, or if it has no UVs.
    const m = rel(mesh, root), P: THREE.Vector3[] = [];
    for (let i = 0; i < p.count; i++) P.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m));
    const mid = P.reduce((a, q) => a.add(q), new THREE.Vector3()).multiplyScalar(1 / P.length);
    let nPl = new THREE.Vector3();
    for (let i = 1; i + 1 < P.length && nPl.lengthSq() < 1e-12; i++) nPl = P[i].clone().sub(P[0]).cross(P[i + 1].clone().sub(P[0]));
    nPl.normalize();
    const from = eye ?? hub.clone().addScaledVector(axis, 0.4), view = mid.clone().sub(from);
    // (the plane's own level line, so the picture sits square on a display seen from the side: the centre screen is 30
    // degrees off the driver's line of sight; turned toward the viewer's right. A display lying flat: the viewer's right)
    const vRight = view.clone().cross(new THREE.Vector3(0, 1, 0)).normalize(), right = new THREE.Vector3(0, 1, 0).cross(nPl);
    if (right.lengthSq() < 1e-6) right.copy(vRight).addScaledVector(nPl, -vRight.dot(nPl));
    right.normalize(); if (right.dot(vRight) < 0) right.negate();
    const upP = nPl.clone().cross(right); if (upP.y < 0) upP.negate();
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    const ab = P.map((q) => { const d = q.clone().sub(mid), a = d.dot(right), b = d.dot(upP); a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); return [a, b]; });
    const w = a1 - a0, h = b1 - b0;
    // what the model had, for its to-do list: UVs running right to left as the driver reads, or upside down, or none; and
    // its face turned away (the display is drawn two-sided either way)
    const fixed: string[] = [], uv0 = mesh.geometry.attributes.uv as THREE.BufferAttribute | undefined;
    if (!uv0) fixed.push('no-uv');
    else {
      let su = 0, sv = 0;
      for (let i = 0; i < P.length; i++) { su += ab[i][0] * (uv0.getX(i) - 0.5); sv += ab[i][1] * (uv0.getY(i) - 0.5); }
      if (!node.userData.fitUv) { if (su < 0) fixed.push('u'); if (sv > 0) fixed.push('v'); }
    }
    const nrm = mesh.geometry.attributes.normal as THREE.BufferAttribute | undefined;
    if ((nrm ? new THREE.Vector3().fromBufferAttribute(nrm, 0).transformDirection(m) : nPl).dot(view) > 0) fixed.push('back');
    node.userData.fitUv = true;
    mesh.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(ab.flatMap(([a, b]) => [(a - a0) / Math.max(1e-6, w), (b1 - b) / Math.max(1e-6, h)]), 2));
    const ex = (node.userData?.px ?? mesh.userData?.px) as number[] | undefined, k = high ? 1 : 0.5;
    const px: [number, number] = [Math.round((ex?.[0] ?? px0[0]) * k), Math.round((ex?.[1] ?? px0[1]) * k)];
    const painter = make(q, { w: px[0], h: px[1], aspect: w / Math.max(1e-6, h), flipY: false, mips: high });
    const mat = new THREE.MeshStandardMaterial({ name: `live-${name}`, color: 0x000000, emissive: 0xffffff, emissiveMap: painter.tex, emissiveIntensity: fit.screen[1], roughness: 0.3, envMapIntensity: 0.12, side: THREE.DoubleSide });
    mesh.material = mat; mats.push(mat);
    mesh.castShadow = false;
    return { mesh, px, size: [w, h], painter, fixed };
  };
  const cluster = slot('display_cluster', [1024, 320], DS.hyperSlotCluster), centre = slot('display_centre', [512, 768], DS.hyperSlotCentre);
  root.userData.dash = { main: cluster?.painter, console: centre?.painter };

  // ---- the trim's share of the sky's reflection, on the cabin's own copies of its materials (an asset shares a material
  // by name between the cabin and the body: the carbon on the wing keeps all of its reflection); put back on dispose
  const lent: { mesh: THREE.Mesh; was: THREE.Material | THREE.Material[] }[] = [];
  {
    const copies = new Map<THREE.Material, THREE.Material>();
    const copy = (mm: THREE.Material) => {
      let c2 = copies.get(mm);
      if (!c2) { c2 = mm.clone(); c2.name = mm.name; const sm = c2 as THREE.MeshStandardMaterial; if ('envMapIntensity' in sm) sm.envMapIntensity *= fit.env; copies.set(mm, c2); mats.push(c2); }
      return c2;
    };
    // the game's own trim for a material name it knows (shared, cached: never changed or disposed here), with what it
    // reads written on the mesh; else the model's material, as above
    const lib = new Map<string, THREE.Material | null>();
    const trimFor = (mm: THREE.Material) => {
      if (lib.has(mm.name)) return lib.get(mm.name)!;
      const hit = TRIM.find(([re]) => re.test(mm.name));
      const made = hit ? hit[1](q) : null;
      if (made && hit![2]) made.side = THREE.DoubleSide;           // (lofted sheets: the dash, the headliner; the code-built cabin sets the same)
      lib.set(mm.name, made); return made;
    };
    const dress = (m: THREE.Mesh) => {
      lent.push({ mesh: m, was: m.material });
      const one = (mm: THREE.Material) => { const t = trimFor(mm); return t && trimAttributes(m, rel(m, root)) ? t : copy(mm); };
      m.material = Array.isArray(m.material) ? m.material.map(one) : one(m.material);
    };
    const seen = new Set<THREE.Mesh>();
    root.traverse((c) => {
      if (!fit.trim.test(c.name)) return;
      c.traverse((x) => {
        const m = x as THREE.Mesh; if (!m.isMesh || seen.has(m) || /^live-/.test((m.material as THREE.Material).name ?? '')) return;
        seen.add(m); dress(m);
      });
    });
    // (the wheel's meshes, when a caller's pivot carries them outside the model's own column node)
    if (pivot) pivot.traverse((x) => { const m = x as THREE.Mesh; if (!m.isMesh || seen.has(m)) return; seen.add(m); dress(m); });
  }

  // ---- the shift lights: three banks from the middle out
  const leds: THREE.MeshStandardMaterial[] = [];
  {
    const lights: { m: THREE.Mesh; x: number }[] = [], inv = mWheel.clone().invert();
    col.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh && /shiftlight/i.test(m.name)) lights.push({ m, x: Math.abs(new THREE.Vector3().setFromMatrixPosition(rel(m, root)).applyMatrix4(inv).x) }); });
    // (a light's own origin may sit on the hub: rank by its geometry's centre instead when the origins coincide)
    for (const l of lights) { l.m.geometry.computeBoundingBox(); const c = l.m.geometry.boundingBox!.getCenter(new THREE.Vector3()).applyMatrix4(rel(l.m, root)).applyMatrix4(inv); l.x = Math.abs(c.x); }
    lights.sort((a, b) => a.x - b.x);
    const per = Math.max(1, Math.ceil(lights.length / 3));
    lights.forEach((l, i) => {
      const bank = Math.min(2, Math.floor(i / per));
      if (!leds[bank]) { const base = l.m.material as THREE.MeshStandardMaterial; const mm = base.clone(); mm.name = `shift-${bank}`; if (bank === 2) mm.emissive.setHex(0xff3b30); leds[bank] = mm; mats.push(mm); }
      l.m.material = leds[bank];
    });
  }
  // ---- the ambient strips (the model's emission is a render's; the game's tone map wants less)
  const amb = new Set<THREE.MeshStandardMaterial>();
  root.traverse((c) => { const m = c as THREE.Mesh; if (!m.isMesh) return; for (const mm of Array.isArray(m.material) ? m.material : [m.material]) if (/ambient/i.test(mm.name) && 'emissiveIntensity' in mm) amb.add(mm as THREE.MeshStandardMaterial); });

  // ---- what the seat doesn't draw
  const outside: THREE.Object3D[] = [], seatOnly: THREE.Object3D[] = [], cutSets: ((seat: boolean) => void)[] = [], cuts: GlbCabin['cuts'] = [];
  const dark = new THREE.MeshBasicMaterial({ name: 'cabin-liner', color: 0x040405, side: THREE.BackSide });
  const panelMat = new THREE.MeshStandardMaterial({ name: 'cabin-panel', color: 0x050506, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
  mats.push(dark, panelMat);
  const cutMeshes: THREE.Mesh[] = [];
  const seatNodes: THREE.Object3D[] = [];                        // the model's own seat-only parts (not made here: they stay on dispose)
  root.traverse((c) => {
    const m = c as THREE.Mesh;
    if (c.userData?.outside_only) { outside.push(c); return; }
    if (c.userData?.seat_only) { seatNodes.push(c); return; }
    if (!m.isMesh) return;
    const mm = Array.isArray(m.material) ? m.material[0] : m.material;
    if (/glass/i.test(mm?.name ?? '')) outside.push(m);
    else if (fit.cut.meshes.test(m.name) || fit.cut.meshes.test(m.parent?.name ?? '')) cutMeshes.push(m);   // (a packed asset's mesh hangs under its named node)
  });
  for (const m of cutMeshes) {
    const r = seatCut(m, fit.cut.boxes, root); cutSets.push(r.set); cuts.push({ name: m.name, kept: r.kept, cut: r.cut });
    if (fit.cut.liner && m.parent) {
      // the same geometry (so the same seat draw range), back faces only
      const l = new THREE.Mesh(m.geometry, dark); l.name = `${m.name}__liner`;
      l.position.copy(m.position); l.quaternion.copy(m.quaternion); l.scale.copy(m.scale);
      l.castShadow = false; l.receiveShadow = false; l.visible = false;
      m.parent.add(l); seatOnly.push(l);
    }
  }
  const made: THREE.Object3D[] = [...seatOnly];
  for (const pn of fit.panels) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pn.quad.flat(), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals();
    const pm = new THREE.Mesh(g, panelMat); pm.name = pn.name; pm.castShadow = false;
    root.add(pm); made.push(pm);
  }

  // ---- the game's own steering wheel on this column (o.gameWheel): the model's wheel is not drawn; the lent mount goes
  // on the caller's pivot, or on one made here at the hub with the wheel's frame; its paddles, a mesh in the lender's car
  // frame, are carried from the lender's column onto this one
  const unseen: THREE.Object3D[] = [];
  let ownMount: THREE.Object3D | null = null;
  if (gw) {
    if (pivot) { host = pivot; unseen.push(...pivot.children); }
    else {
      ownMount = new THREE.Group(); ownMount.name = 'cabin-wheel-mount'; mWheel.decompose(ownMount.position, ownMount.quaternion, ownMount.scale);
      host = new THREE.Group(); host.name = 'cabin-wheel-pivot'; ownMount.add(host); root.add(ownMount);
      const own = col.getObjectByName('steering_wheel');
      if (own) unseen.push(own); else unseen.push(...col.children.filter((c) => !fixed.some((f) => f.o === c)));
    }
    for (const u of unseen) u.visible = false;
    gw.wheel.position.set(0, 0, 0); gw.wheel.rotation.set(0, 0, 0); host.add(gw.wheel);
    if (gw.paddles) { gw.paddles.matrixAutoUpdate = false; gw.paddles.matrix.copy(mWheel).multiply(gw.frame.clone().invert()); root.add(gw.paddles); }
  }

  // ---- the live readout
  const dash = DS.dashReadout();
  const dashEvery = high ? 1 / 15 : 1 / 8;
  let seat = true, flutter = 0, tMain = 1, tCon = 0.5;
  const setInstruments = (s: Partial<DS.DashReadout>) => { Object.assign(dash, s); };
  const update = (dt: number) => {
    flutter += dt;
    const f = dash.rpmFrac, flash = f >= 0.985 && Math.sin(flutter * 50) < 0;
    dash.redline = f >= 0.88 && !flash;
    if (leds[0]) leds[0].emissiveIntensity = f >= 0.62 && !flash ? 2.2 : 0.12;
    if (leds[1]) leds[1].emissiveIntensity = f >= 0.76 && !flash ? 2.2 : 0.12;
    if (leds[2]) leds[2].emissiveIntensity = dash.redline ? 2.6 : 0.12;
    if (!seat) return;
    tMain += dt; tCon += dt;
    if (cluster && tMain >= dashEvery) { tMain = 0; cluster.painter.update(dash, !high); }
    else if (centre && tCon >= dashEvery * 2) { tCon = 0; centre.painter.update(dash, !high); }
  };
  const setSeatView = (s: boolean) => {
    if (s === seat && outside.every((x) => x.visible === !s) && seatOnly.every((x) => x.visible === s) && seatNodes.every((x) => x.visible === s)) return;
    seat = s;
    for (const x of outside) x.visible = !s;
    for (const x of seatOnly) x.visible = s;
    for (const x of seatNodes) x.visible = s;
    for (const set of cutSets) set(s);
  };
  const setLight = (day: number) => {
    const k = Math.min(1, Math.max(0, day));
    for (const m of amb) m.emissiveIntensity = fit.amb[0] + (fit.amb[1] - fit.amb[0]) * k;
    for (const s of [cluster, centre]) if (s) (s.mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = fit.screen[0] + (fit.screen[1] - fit.screen[0]) * k;
  };
  setLight(1); setSeatView(true);
  return {
    group: root as THREE.Group, wheel: host ?? col, update, setInstruments, mirrors: [],
    rev, fit, eye, hub, axis, armsAt, armsQuat, grip, rim, steer, setSeatView, setLight,
    slots: { cluster, centre }, cuts,
    // (the painters' textures are car-dash's caches, shared with the next cabin: only this cabin's own materials go)
    dispose() {
      steer(0); setSeatView(false);
      // (the lent wheel and paddles come off; whoever lent them puts them back where they were)
      if (gw) { gw.wheel.removeFromParent(); gw.paddles?.removeFromParent(); for (const u of unseen) u.visible = true; ownMount?.removeFromParent(); }
      for (const l of lent) l.mesh.material = l.was;
      for (const x of made) { x.parent?.remove(x); if (!seatOnly.includes(x)) (x as THREE.Mesh).geometry.dispose(); }
      for (const m of mats) m.dispose();
    },
  };
}
