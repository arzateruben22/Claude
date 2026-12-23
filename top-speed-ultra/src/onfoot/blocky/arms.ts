// The driving view's arms as the blocky figures' (owner, 2026-12-06: "yes make the hands blocky"; the brief's item 4,
// owner-refs/briefs/blocky-cast-build-2026-12-06.md). The realistic arms' contract (src/preview/hands.ts
// buildDriverArms, DriverArms), so PlayerCar takes one or the other: both hands on the rim at ten and two (on a car's
// own rim where it has one: the Rovente's, at nine and three), the forearms, sleeves and upper arms up to the
// shoulders, the same two-bone reach and close-door swing (hands.ts armRoom), the same off-wheel poses, the same sun
// shade in the cabin (hands-sun.ts) and the same bones (upper, fore, hand: 0-2 right, 3-5 left), so the suite's reads
// of the arms (the sleeves' mesh, the hand's bone) read these too.
//
// Each hand is a block fist closed round the rim: the back of the hand on the driver's side, the fingers over the rim's
// outer edge and round behind it, the palm against its inner side and the thumb a block along the inner face toward
// twelve. It is built in the rim's own frame (along the rim, across it, toward the driver) and bent round the rim's
// line, the section's size followed under it, so its inner faces lie on the box round the rim's section a hair off the
// leather wherever the rim curves or thickens: nothing of the hand goes into the rim. The arms are each character's
// own (spec.ts LOOKS, the sheets): a long sleeve to the wrist with the suit's shirt cuff or the bomber's ribbing, a
// rolled or a short sleeve on the upper arm, the fur shrug, bare arms; the watch, the bangle and the rings.
import * as THREE from 'three';
import type { DriverLook } from '../../game/drivers';
import type { DriverArms, HandPose } from '../../preview/hands';
import { armRoom, ROOM_SHOULDER } from '../../preview/hands';
import { reach } from '../../preview/hands-sdf';
import { EYE, GRIP, WHEEL_AT, WHEEL_TILT, RIM_R, THIN_RIM, rimAt, rimA, rimB } from '../../preview/spec';
import { RIM as SCAR_RIM, GRIP_U as SCAR_GRIP_U } from '../../preview/scarlatta-wheel';
import { sunUniform, armRotUniform, worldUniform, withSunShade, SUN_PTS } from '../../preview/hands-sun';
import { patch } from '../../preview/car-kit';
import { MeshBuild, V3 } from './geo';
import { diamondWatch, DRIVE } from './watch';
import { fitted } from '../../ultra/wardrobe/fit';
import type { Selection } from '../../ultra/wardrobe/outfits';
import { sleeveTrims, type Trim } from '../../ultra/wardrobe/sleeves';
import { rimTable, RimG } from '../../preview/hands-wheel';
import { LOOKS } from './spec';
import type { FaceId } from './faces';
import { laced, lunaWears, mulc, put, rgb, SKIN_V, TONES } from './luna-cloth';
import { KIND, lunaTile, PLAIN_UV } from './luna-paint';

/** what each arm wears, from a character's sheet (or, without a character, the archetype's look) */
export interface ArmLook {
  skin: number;
  /** a long sleeve to the wrist; a short one or a rolled one on the upper arm; none; the fur shrug over the upper arm */
  sleeve: { kind: 'long' | 'short' | 'rolled' | 'none' | 'fur'; color: number; cuff?: number; rib?: number; edge?: number; rough?: number };
  watch?: { band: number; face: number; side: 'L' | 'R'; diamonds?: boolean };
  fitBand?: { band: number; face: number; side: 'L' | 'R' };
  bangle?: { color: number; side: 'L' | 'R' };
  rings?: number;
  gloves?: number | null;
  /** an outfit's own cuffs, bands and studs over the long sleeves (ultra/wardrobe/sleeves.ts) */
  trims?: Trim[];
  /** (Chad from his fourth take) hands with fingers and round sleeves, to go with his sculpted head (sculpt.ts, shape.ts) */
  shaped?: boolean;
  /** (Luna, 2026-12-22) slim hands with nails, and sheer lace to the wrist with a scalloped cuff (luna-paint.ts's tile) */
  lace?: boolean;
  /** (Luna) her slim hands, in lace or in a jacket from the wardrobe */
  slim?: boolean;
  /** 0.9: the female presentation's smaller hands */
  scale: number;
}

/** the arms' look for a character (cast.ts id) from its sheet; without one, from the archetype's DriverLook */
export function armLookOf(character: string | null | undefined, d: DriverLook, outfit?: Selection): ArmLook {
  if (character === 'luna') {
    const w = lunaWears(outfit), o = w?.outer, hers = { skin: TONES.skin, gloves: w?.gloves ?? null, trims: sleeveTrims(w?.pieces!.top), shaped: true, slim: true, scale: d.scale };
    if (w?.pieces!.top) return { ...hers, sleeve: o ? { kind: 'long', color: o.color, cuff: o.cuff, rib: o.rib, edge: o.edge, rough: o.rough } : { kind: 'short', color: w.top.color } };
    return { ...hers, sleeve: { kind: 'long', color: TONES.lace, rough: 0.7 }, lace: true };
  }
  const base = character ? LOOKS[character as FaceId] : undefined;
  const L = base && fitted(base, outfit);
  if (L) {
    const o = L.outer, t = L.top;
    const sleeve: ArmLook['sleeve'] = o?.kind === 'shrug' ? { kind: 'fur', color: o.color }
      : o ? { kind: o.sleeve === 'long' ? 'long' : o.sleeve === 'shortRolled' ? 'rolled' : 'short', color: o.sleeves ?? o.color, cuff: o.cuff, rib: o.kind === 'bomber' ? o.rib ?? o.color : o.kind === 'coat' ? o.rib : undefined, edge: o.sleeves === undefined ? o.edge : 0xffffff, rough: o.rough }
      : { kind: t.sleeve === 'long' ? 'long' : t.sleeve === 'short' ? 'short' : 'none', color: t.color };
    return { skin: L.skin, sleeve, watch: L.acc.watch, fitBand: L.acc.fitBand, bangle: L.acc.bangle, rings: L.acc.rings, gloves: L.gloves ?? null, trims: sleeveTrims(L.pieces?.top), shaped: L.sculpt, scale: d.scale };
  }
  const watch = d.watch === 'gold' ? { band: 0xd4af37, face: 0xf3ead2, side: 'L' as const } : d.watch === 'steel' ? { band: 0xb0b5bb, face: 0xf7f7f7, side: 'L' as const } : d.watch === 'smart' ? { band: 0x15171a, face: 0x1d3a2a, side: 'L' as const } : undefined;
  return {
    skin: d.skin, watch, rings: d.ring ? 0xd4af37 : undefined, bangle: d.bracelet ? { color: 0xd4af37, side: 'R' } : undefined, gloves: d.gloves, scale: d.scale,
    // (the Closer's pressed shirt to the wrist, the Ace's fire suit with knit cuffs, the Wrench's work shirt rolled up)
    sleeve: d.sleeve === null ? { kind: 'rolled', color: 0x5b6640 } : { kind: 'long', color: d.sleeve, rib: d.outfit === 'suit' ? d.sleeve : undefined },
  };
}

/** a table read between its rows */
const at2 = (T: number[][], v: number) => { let i = 0; while (i < T.length - 2 && v > T[i + 1][0]) i++; const f = Math.min(1, Math.max(0, (v - T[i][0]) / (T[i + 1][0] - T[i][0]))); return T[i][1] + (T[i + 1][1] - T[i][1]) * f; };

/** the driving view's arms are the blocky ones (false: the realistic arms, src/preview/hands.ts, which stay in the code) */
export const BLOCKY_HANDS = true;

/** the 'splash' pose (car frame): the wrist, which way the fingers point and which way the back of the hand faces */
const SPLASH_WRIST = new THREE.Vector3(-0.17, 0.93, -0.36), SPLASH_LEN = new THREE.Vector3(-0.1, 0.16, -1).normalize(), SPLASH_BACK = new THREE.Vector3(-0.12, 1, 0.16).normalize();

export interface BlockyArmsOptions {
  look: ArmLook;
  quality?: 'phone' | 'high';
  /** a close door: hands.ts HandsOptions.room */
  room?: number;
  /** the rim the hands close round: the shared one (spec.ts rimAt), the Rovente's own, or the Vespera's thin round one */
  rim?: 'shared' | 'scarlatta' | 'thin';
  /** Pull the raised elbow down beside the Rossini's analogue cluster. */
  roundTach?: boolean;
}

// ------------------------------------------------------------------------------------------------ the rim's frame
/** the rim under the right hand, s metres along it from the grip's middle (s > 0 toward twelve): the centreline
 *  point, the direction along it, the outward normal in the wheel's plane, the section's half-sizes across the plane
 *  (a) and toward the driver (b) and its roll about the rim's line (the wheel's own frame: x right, y up, z toward the
 *  driver) */
interface RimAt { p: THREE.Vector3; t: THREE.Vector3; n: THREE.Vector3; a: number; b: number; roll: number }
type Rim = (s: number) => RimAt;
function sharedRim(): Rim {
  const a0 = (GRIP.right.deg * Math.PI) / 180;
  return (s) => {
    const ang = a0 + s / RIM_R;
    return { p: rimAt(ang), t: new THREE.Vector3(-Math.sin(ang), Math.cos(ang), 0), n: new THREE.Vector3(Math.cos(ang), Math.sin(ang), 0), a: rimA(ang), b: rimB(ang), roll: 0 };
  };
}
/** the OC Vespera's wood rim: the same circle, thin and round in section (preview/cockpit-vespera.ts THIN_RIM) */
function thinRim(): Rim {
  const at = sharedRim();
  return (s) => { const r = at(s), a = Math.atan2(r.n.y, r.n.x); r.p.set(Math.cos(a) * RIM_R, Math.sin(a) * RIM_R, 0); r.a = r.b = THIN_RIM; return r; };
}
function scarlattaRim(): Rim {
  // f: the share of the loop clockwise from twelve; the right grip's middle at GRIP_U / 2, toward twelve is down in f
  let len = 0;
  const q0 = new THREE.Vector3(), q1 = new THREE.Vector3();
  for (let i = 0; i < 1000; i++) { SCAR_RIM.at(i / 1000, q0); SCAR_RIM.at((i + 1) / 1000, q1); len += q0.distanceTo(q1); }
  const f0 = SCAR_GRIP_U / 2;
  return (s) => {
    const f = f0 - s / len, F = SCAR_RIM.frame(f), D = SCAR_RIM.dims(SCAR_RIM.uOf(f));
    const t = SCAR_RIM.at(f - 0.0015).sub(SCAR_RIM.at(f + 0.0015)).normalize();
    // (the section's thumb swell: hands.ts's thumb rest, a few % at the grip's upper end; taken as a bigger box)
    return { p: F.p, t, n: F.n, a: D.a * (1 + D.thumb), b: D.b * (1 + D.thumb), roll: D.roll };
  };
}

/** a rim as the realistic hands take it (preview/hands-wheel.ts), in millimetres */
export function rimOf(kind: 'shared' | 'scarlatta' | 'thin'): RimG {
  const r = kind === 'scarlatta' ? scarlattaRim() : kind === 'thin' ? thinRim() : sharedRim(), mm = (v: THREE.Vector3, k = 1): V3 => [v.x * k, v.y * k, v.z * k];
  return rimTable((s) => { const q = r(s / 1000); return { p: mm(q.p, 1000), t: mm(q.t), n: mm(q.n), a: q.a * 1000, b: q.b * 1000, roll: q.roll }; });
}

// ------------------------------------------------------------------------------------------------ the builder
const qTilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), WHEEL_TILT);
const qTiltInv = qTilt.clone().invert();
/** the wheel's frame (its rotation 0) to the car's */
const wheelToCar = (w: THREE.Vector3) => w.clone().applyQuaternion(qTilt).add(WHEEL_AT);

export function buildBlockyArms(o: BlockyArmsOptions): DriverArms {
  const t0 = performance.now();
  const look = o.look, high = (o.quality ?? 'high') === 'high', room = o.room;
  const rim = o.rim === 'scarlatta' ? scarlattaRim() : o.rim === 'thin' ? thinRim() : sharedRim();
  const k = Math.sqrt(look.scale);                    // (the female presentation's hands and arms a little smaller)
  // (the fist's blocks are cut along the rim finely enough to follow its bend, across it enough to keep a vertex near
  // where each inner face touches the leather)
  const seg = high ? 3 : 2, div: V3 = high ? [0.005, 0.008, 0.008] : [0.008, 0.012, 0.012];
  const group = new THREE.Group();
  group.name = 'driver-arms';
  group.userData.blocky = true;                      // (the suite's checks read it: block arms have fewer vertices)
  const skinM = new MeshBuild(look.slim && look.gloves == null ? [KIND.plain + 0.5, SKIN_V] : [0, 0]), clothM = new MeshBuild(look.lace ? PLAIN_UV : [0, 0]), metalM = new MeshBuild([0, 0]);

  // ---- the fist, in the rim's frame (S along it, X across it, outward positive, Z toward the driver), then bent
  const r0 = rim(0), A0 = r0.a, B0 = r0.b, gap = 0.0006;
  // (owner, 2026-12-06: "yes do the slimmer forearms and bigger fists": the fist about 12 % bigger every way, so it reads
  // on a phone; it was 0.043 / 0.026 / 0.022 / 0.015 / 0.015)
  // (the Rovente keeps the old width along the rim and the old thumb: its bronze castings meet the rim under the grip,
  // and the wider fist reached 19 mm into them; scarlatta check, 2026-12-07)
  const scarRim = o.rim === 'scarlatta';
  const slim = look.slim ? 0.8 : 1, HW = (scarRim ? 0.043 : 0.048) * k, tB = 0.029 * k * slim, tO = 0.025 * k * slim, tF = 0.017 * k * slim, tP = 0.017 * k * slim;
  const xi = A0 + gap, zi = B0 + gap;                 // the inner faces: the box round the section, a hair off it
  /** the block coordinates of a point to the wheel's frame: along the rim to S, the section's size followed */
  const bend = (S: number, X: number, Z: number, nrm?: [number, number, number]) => {
    const R = rim(S), cr = Math.cos(R.roll), sr = Math.sin(R.roll);
    const x = X * (R.a / A0), z = Z * (R.b / B0);
    const p = R.p.clone().addScaledVector(R.n, x * cr + z * sr).add(new THREE.Vector3(0, 0, z * cr - x * sr));
    let n: THREE.Vector3 | null = null;
    if (nrm) n = R.t.clone().multiplyScalar(nrm[0]).addScaledVector(R.n, nrm[1] * cr + nrm[2] * sr).add(new THREE.Vector3(0, 0, nrm[2] * cr - nrm[1] * sr)).normalize();
    return { p, n };
  };
  // the hand's points (block frame): the wrist (where the forearm meets the back of the hand), the grip's middle, the
  // knuckles; the hand's length (wrist to knuckles) and its back's normal for the off-wheel poses
  // (hers comes in lower down the rim and a little inside it: her hand lies across the rim at a slant, as a hand does)
  const WRIST_B: V3 = look.slim ? [-0.034 * k, -0.013 * k, zi + 0.0185 * k] : [-0.006 * k, -0.004 * k, zi + tB + 0.004 * k];
  const handFrame = (side: number) => {
    const m = (v: THREE.Vector3) => (side ? v.set(-v.x, v.y, v.z) : v);
    const wristW = m(bend(...WRIST_B).p), gripW = m(bend(0, A0 * 0.2, 0).p), knW = m(bend(0, xi + tO * 0.5, zi * 0.4).p);
    const back = m(bend(0, 0, 1, [0, 0, 1]).n!.clone()).applyQuaternion(qTilt);
    // At the top of the wheel the forearm meets the heel of the palm, towards
    // the little finger. Both contact points are on the back of the same fist.
    const heel = o.roundTach ? m(bend(-0.028 * k, WRIST_B[1], WRIST_B[2]).p) : wristW;
    return { wristW, heel, grip: wheelToCar(gripW), knuckles: wheelToCar(knW), wristC: wheelToCar(wristW), back };
  };
  const HF = [handFrame(0), handFrame(1)];

  /** a block of the fist: S, X, Z ranges in the block frame; added to M on the hand's bone, bent and (left) mirrored */
  const fistBlock = (M: MeshBuild, bone: number, side: number, s: [number, number], x: [number, number], z: [number, number], color: number, r: number, rough = 0.68, sg = seg, dv = div, round = 0) => {
    const v0 = M.verts, i0 = M.idx.length;
    M.box(bone, [(s[0] + s[1]) / 2, (x[0] + x[1]) / 2, (z[0] + z[1]) / 2], [s[1] - s[0], x[1] - x[0], z[1] - z[0]], color, { r, seg: sg, div: dv, rough });
    // (`round`: the block drawn in to a rounded form, a superellipsoid of that power, inside the same box)
    if (round) for (let v = v0; v < M.verts; v++) {
      const h = [(s[1] - s[0]) / 2, (x[1] - x[0]) / 2, (z[1] - z[0]) / 2], c = [s[0] + h[0], x[0] + h[1], z[0] + h[2]], u = h.map((hh, i) => (M.pos[v * 3 + i] - c[i]) / hh);
      const m = Math.max(...u.map(Math.abs)), g = m / Math.pow(u.reduce((t, q) => t + Math.abs(q) ** round, 0), 1 / round), w = u.map((q) => q * g), n = w.map((q, i) => (Math.sign(q) * Math.abs(q) ** (round - 1)) / h[i]), l = Math.hypot(...n) || 1;
      for (let i = 0; i < 3; i++) { M.pos[v * 3 + i] = +(c[i] + w[i] * h[i]).toFixed(6); M.nrm[v * 3 + i] = n[i] / l; }
    }
    for (let v = v0; v < M.verts; v++) {
      const b = bend(M.pos[v * 3], M.pos[v * 3 + 1], M.pos[v * 3 + 2], [M.nrm[v * 3], M.nrm[v * 3 + 1], M.nrm[v * 3 + 2]]);
      const p = b.p, n = b.n!;
      if (side) { p.x = -p.x; n.x = -n.x; }
      p.applyQuaternion(qTilt).add(WHEEL_AT); n.applyQuaternion(qTilt);
      M.pos[v * 3] = p.x; M.pos[v * 3 + 1] = p.y; M.pos[v * 3 + 2] = p.z;
      M.nrm[v * 3] = n.x; M.nrm[v * 3 + 1] = n.y; M.nrm[v * 3 + 2] = n.z;
    }
    // (the block frame is left-handed, so it is the right hand's triangles that need turning to face outward; until 2026-12-22 the
    // left's were turned instead, and every hand on the wheel was drawn inside out)
    if (!side) for (let i = i0; i < M.idx.length; i += 3) { const t = M.idx[i + 1]; M.idx[i + 1] = M.idx[i + 2]; M.idx[i + 2] = t; }
  };
  const handC = look.gloves ?? 0xffffff;          // (the skin's colour is its material's: setTone changes it)
  // (the Rovente: its bronze castings meet the rim's inner side under the grip, in the wheel's face, their fronts at
  // most 2 mm behind the rim's middle (scarlatta-wheel.ts CAST). There the palm stays on the driver's side of them, and
  // the fingertips behind the rim don't reach in past its inner face, so the casting passes between the palm and the
  // fingers as a spoke does; on every other wheel the palm closes round the rim's whole depth)
  const scar = o.rim === 'scarlatta', palmZ0 = scar ? 0.003 : -zi - tF + 0.002, tipX0 = scar ? -xi : -xi - tP * 0.4;
  /** Luna's hand (2026-12-22): a slim palm across the rim, three fingers closed round it, each with its joints and its own taper,
   *  the first reaching a little further round it and over its edge, the thumb inside it toward twelve; nails where the driver sees the tips. In the rim's own
   *  frame (along it, out from it, toward her) and bent round it as the fists are */
  const slimHand = (bone: number, side: number) => {
    const F = { base: 0, u: 1 }, c = look.gloves != null ? [1, 1, 1] as [number, number, number] : rgb(TONES.skin), nail = look.gloves != null ? c : rgb(TONES.nails), V = (p: V3) => new THREE.Vector3(...p);
    // (along the rim, but with one roll and one size of it under the whole hand: the Scarlatta's rolls and thins quickly by the spoke, and a finger laid along it kinked)
    const near = rim(0), car = (p: THREE.Vector3): V3 => { const R = rim(p.x * k), cr = Math.cos(near.roll), sr = Math.sin(near.roll), x = p.y * (near.a / A0), z = p.z * (near.b / B0), n = R.n.clone().add(near.n).normalize(), b = R.p.clone().addScaledVector(n, x * cr + z * sr).add(new THREE.Vector3(0, 0, z * cr - x * sr)); if (side) b.x = -b.x; b.applyQuaternion(qTilt).add(WHEEL_AT); return [b.x, b.y, b.z]; };
    /** a tube through places, each with half its width and its depth, its back toward `up` */
    const run = (path: V3[], size: [number, number][], up: V3, wide: V3 | null, n: number, tip: boolean, shade: (i: number, q: number) => number) => {
      const C = path.map(V), S = C.map((p, i) => { const d = C[Math.min(C.length - 1, i + 1)].clone().sub(C[Math.max(0, i - 1)]).normalize(), u = V(up).addScaledVector(d, -V(up).dot(d)).normalize(), w = wide ? V(wide) : new THREE.Vector3().crossVectors(d, u); if (wide) u.crossVectors(w, d).normalize(); if (u.dot(V(up)) < 0) u.negate(); return { p, d, u, w, a: size[i][0], b: size[i][1] }; });
      const e = S[S.length - 1]; if (tip) for (const [f, g] of [[0.45, 0.86], [0.78, 0.58], [0.95, 0.26], [1, 0.02]]) S.push({ ...e, p: e.p.clone().addScaledVector(e.d, f * e.a), a: e.a * g, b: e.b * g });
      put(skinM, F, S.map((s) => Array.from({ length: n + 1 }, (_, j): V3 => { const q = ((j % n) / n) * Math.PI * 2; return car(s.p.clone().addScaledVector(s.w, Math.cos(q) * s.a).addScaledVector(s.u, Math.sin(q) * s.b)); })), { bone, wrapJ: true, rough: 0.58, about: (p) => { let m = 1e9, o = p; for (const s of S) { const v = car(s.p), l = (v[0] - p[0]) ** 2 + (v[1] - p[1]) ** 2 + (v[2] - p[2]) ** 2; if (l < m) { m = l; o = v; } } return o; }, color: (i, j) => mulc(c, shade(Math.min(i, path.length - 1), (j / n) * Math.PI * 2)) });
      return S[path.length - 1];
    };
    /** joints to a smooth path: places between them on a curve that keeps the bones straight */
    const bones = (J: V3[], R: number[], per: number) => { const P: V3[] = [], Z: [number, number][] = []; for (let i = 0; i < J.length - 1; i++) for (let j = 0; j < per; j++) { const t = j / per, a = V(J[i]), b = V(J[i + 1]), p = a.clone().lerp(b, t);
      // (at a joint the corner is rounded off; between two the finger is a little slimmer)
      if (i > 0 && t < 0.25) p.lerp(a.clone().lerp(V(J[i - 1]), 0.25).lerp(a.clone().lerp(b, 0.25), 0.5 + 2 * t), 0.5 * (1 - 4 * t)); const r = R[i] + (R[i + 1] - R[i]) * t, s = r * (1 - 0.07 * Math.sin(Math.PI * t)); P.push([p.x, p.y, p.z]); Z.push([s, s * 0.96]); } P.push(J[J.length - 1]); Z.push([R[R.length - 1], R[R.length - 1] * 0.86]); return { P, Z }; };
    const n = high ? 12 : 8, per = high ? 5 : 3, ph = 0.62, sn = Math.sin(ph), cs = Math.cos(ph), kn: [number, number] = [0.001, 0.0045 * k];
    // the back of her hand, from the wrist to the knuckles
    const w0 = WRIST_B, W: V3 = [w0[0] / k, w0[1], w0[2]], mid = (t: number, z: number): V3 => [W[0] + (kn[0] - W[0]) * t, W[1] + (kn[1] - W[1]) * t, zi + z * k];
    run([[W[0] - 0.01, W[1] - 0.006 * k, zi + 0.019 * k], mid(0, 0.0178), mid(0.3, 0.0168), mid(0.62, 0.0142), mid(0.9, 0.0112), mid(1.12, 0.0088), mid(1.3, 0.006)], [[0.0192, 0.0155], [0.0215, 0.0152], [0.0268, 0.0142], [0.0325, 0.0122], [0.035, 0.0098], [0.0335, 0.0078], [0.029, 0.003]].map(([a, b]) => [a * k, b * k] as [number, number]), [0, 0, 1], [cs, -sn, 0], high ? 24 : 14, false, (i, q) => 1 - (i > 2 && i < 6 ? 0.06 * Math.max(0, Math.sin(q)) * (0.5 - 0.5 * Math.cos(q * 8)) : 0));
    // the fingers: how far along the knuckles' line, how long, how thick. They go out over the rim, down behind it and in under it
    const Ro = xi + 0.0086 * k, Zo = zi + 0.0086 * k;
    [[0.0265, 0.0084], [0.0088, 0.0086], [-0.0088, 0.0082], [-0.0252, 0.0072]].forEach(([l, r0], f) => {
      const r = r0 * k, S0 = kn[0] + l * cs, X0 = kn[1] - l * sn * k, over = (a: number, g: number, s: number): V3 => [S0 + s, Math.cos(a) * Ro * g, Math.sin(a) * Zo * g];
      if (f === 0) {
        const J: V3[] = [[S0 - 0.018, X0 - 0.0145 * k, zi + 0.001 * k], [S0, X0, zi + 0.0108 * k], [S0 + 0.0245, X0 + (xi + 0.0095 * k - X0) * 0.52, zi + 0.0132 * k], [S0 + 0.0385, X0 + (xi + 0.0095 * k - X0) * 0.86, zi + 0.0085 * k], [S0 + 0.0465, xi + 0.0095 * k, zi * 0.35]], g = bones(J, [0.0088, 0.0092, 0.0083, 0.0073, 0.0062].map((v) => v * k), per), e = run(g.P, g.Z, [0, 0.35, 1], null, n, true, (i) => (i % per === 0 && i > per ? 0.95 : 1));
        nailOn(e); return;
      }
      const J: V3[] = [[S0 - 0.012, X0 - 0.013 * k, zi + 0.0085 * k], [S0, X0, zi + 0.0104 * k], over(0.42, 1.17, 0.0125), over(-0.62, 1.15, 0.018), over(-1.5, 1.06, 0.019)], g = bones(J, [r * 1.04, r * 1.12, r, r * 0.9, r * 0.8], per);
      run(g.P, g.Z, [0, 0.8, 0.6], null, n, true, (i) => (i % per === 0 && i > per ? 0.95 : 1));
    });
    // the thumb, from the heel of her hand along the inside of the rim
    { const x = -xi - 0.0085 * k, g = bones([[-0.03, x + 0.004 * k, zi + 0.009 * k], [-0.006, x - 0.0035 * k, zi + 0.0085 * k], [0.02, x - 0.0025 * k, zi + 0.0068 * k], [0.043, x - 0.0005 * k, zi + 0.0052 * k], [0.06, x + 0.002 * k, zi + 0.0035 * k]], [0.0132, 0.0126, 0.0098, 0.0092, 0.0076].map((v) => v * k), per), e = run(g.P, g.Z, [0, -0.3, 1], null, n, true, (i) => (i % per === 0 && i > per ? 0.95 : 1)); nailOn(e); }
    function nailOn(e: { p: THREE.Vector3; d: THREE.Vector3; u: THREE.Vector3; w: THREE.Vector3; a: number; b: number }) {
      const us = [-0.74, -0.42, 0, 0.42, 0.74], vs = [-1.05, -0.95, -0.3, 0.45, 0.95, 1.3];
      put(skinM, F, us.map((u) => vs.map((v, j) => car(e.p.clone().addScaledVector(e.d, (v - (j > 3 ? 0.4 * u * u : 0)) * e.a).addScaledVector(e.w, u * e.a * (j === 5 ? 0.8 : 1)).addScaledVector(e.u, e.b * Math.sqrt(1 - u * u * 0.8) * (j > 3 ? (j === 5 ? 0.72 : 0.95) : 1) + [-0.0008, 0.0016, 0.0011, 0.0008, 0.0006, 0.0006][j])))), { bone, about: car(e.p.clone().addScaledVector(e.u, -e.b)), rough: 0.22, color: (_i, j) => (j === 5 ? mulc(nail, 1.12) : nail) });
    }
  };
  for (const side of [0, 1]) {
    const bone = side * 3 + 2;
    if (look.slim) { slimHand(bone, side); continue; }
    if (look.shaped && !scarRim) {
      // (Chad's hands, from his fourth take: the same grip and reach, every part a rounded form that runs into the next: the
      // back of the hand, the palm's heel, four fingers side by side round the rim with a knuckle's rise on each, the thumb)
      const P = (s: [number, number], x: [number, number], z: [number, number], e = 3) => fistBlock(skinM, bone, side, s, x, z, handC, 0.002 * k, 0.68, 1, [(s[1] - s[0]) / 6, (x[1] - x[0]) / 6, (z[1] - z[0]) / 5], e);
      P([-HW * 0.98, HW * 0.98], [-xi - tP * 1.1, xi + tO * 0.64], [zi - 0.014 * k, zi + tB], 3.4);
      P([-HW * 0.96, HW * 0.96], [-xi - tP * 1.15, -xi + 0.001], [palmZ0, zi + tB * 0.8], 3.2);
      const fw = (2 * HW) / 4;
      for (let q = 0; q < 4; q++) {
        // (the little finger, at the end away from the thumb, thinner and shorter; each a touch wider than its share, so that
        // neighbours meet in a crease)
        const s0 = -HW + q * fw - 0.0007, s1 = s0 + fw + 0.0014, sm = [0.0036, 0.001, 0, 0.0012][q] * k;
        P([s0, s1], [xi - 0.016 * k, xi + tO - sm], [-zi - tF * 0.8 + sm, zi + tB - 0.0004 * k - sm], 2.9);
        P([s0 + 0.0008, s1 - 0.0008], [tipX0 + sm * 2, xi + tO - 0.002 - sm], [-zi - tF, -zi + 0.0005], 2.6);
      }
      P([HW - 0.042 * k, HW + 0.027 * k], [-xi - 0.0225 * k, -xi], [-0.004, zi + 0.0165 * k], 2.6);
      continue;
    }
    // the back of the hand over the driver's side of the rim
    fistBlock(skinM, bone, side, [-HW, HW], [-xi - tP, xi + tO - 0.001], [zi, zi + tB], handC, 0.008 * k);
    // the fingers over the outer edge and round behind it (their tips' block a little narrower)
    fistBlock(skinM, bone, side, [-HW + 0.001, HW - 0.001], [xi, xi + tO], [-zi - tF + 0.001, zi + tB - 0.002], handC, 0.008 * k);
    fistBlock(skinM, bone, side, [-HW + 0.004, HW - 0.004], [tipX0, xi + tO - 0.002], [-zi - tF, -zi], handC, 0.006 * k);
    // the palm on the inner side, and the thumb along the inner face toward twelve
    fistBlock(skinM, bone, side, [-HW + 0.002, HW - 0.002], [-xi - tP, -xi], [palmZ0, zi + tB - 0.002], handC, 0.006 * k);
    if (scarRim) fistBlock(skinM, bone, side, [HW - 0.016 * k, HW + 0.022 * k], [-xi - 0.019 * k, -xi], [-0.003, zi + 0.012 * k], handC, 0.007 * k);
    else fistBlock(skinM, bone, side, [HW - 0.018 * k, HW + 0.027 * k], [-xi - 0.022 * k, -xi], [-0.003, zi + 0.015 * k], handC, 0.007 * k);
    // rings: a gold band across the fingers' block (the index and middle fingers)
    if (look.rings != null) for (const s0 of [0.006, -0.014]) fistBlock(metalM, bone, side, [s0 * k, s0 * k + 0.007 * k], [xi + tO - 0.004, xi + tO + 0.002], [-0.01, zi + 0.004], look.rings, 0.002, 0.3);
  }

  // ---- the bones and the reach (hands.ts's, for block arms)
  const L1 = 0.31 * k, L2 = 0.285 * k;
  const sides = [0, 1].map((side) => {
    const sh = side ? GRIP.left.shoulder : GRIP.right.shoulder;
    const shoulder0: V3 = [sh.x, sh.y, sh.z];
    const shoulderR: V3 = [room === undefined ? sh.x : side ? Math.max(sh.x, EYE.x - room - ROOM_SHOULDER) : Math.min(sh.x, EYE.x + room + ROOM_SHOULDER), sh.y, sh.z];
    const pole: V3 = side ? [-0.45, -1, -0.15] : [0.45, -1, -0.15];
    const upper = new THREE.Bone(), fore = new THREE.Bone(), hand = new THREE.Bone();
    upper.name = `upper${side}`; fore.name = `fore${side}`; hand.name = `hand${side}`;
    group.add(upper, fore, hand);
    return { side, shoulder0, shoulderR, pole, upper, fore, hand, wristW: HF[side].wristW, up: HF[side].back.clone(), bindFore: new THREE.Quaternion(), bindForeDir: new THREE.Vector3(), bindUpper: new THREE.Quaternion(), bindUpperDir: new THREE.Vector3(), E0: new THREE.Vector3(), S0: new THREE.Vector3(), W0: new THREE.Vector3() };
  });
  const basis = (dir: THREE.Vector3, up: THREE.Vector3) => {
    const y = dir.clone().normalize(), x = up.clone().sub(y.clone().multiplyScalar(up.dot(y))).normalize(), z = new THREE.Vector3().crossVectors(x, y);
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  };
  // the off-wheel poses (hands.ts POSES): where the wrist goes, which way the hand points and its back faces
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();
  const basisOf = (a: THREE.Vector3, b: THREE.Vector3) => { const x = a.clone().normalize(), z = new THREE.Vector3().crossVectors(x, b).normalize(), y = new THREE.Vector3().crossVectors(z, x); return new THREE.Matrix4().makeBasis(x, y, z); };
  const lenC = HF.map((h) => h.knuckles.clone().sub(h.wristC).normalize()), backC = HF.map((h) => h.back.clone());
  const poseFor = (side: number, wrist: THREE.Vector3, len: THREE.Vector3, back: THREE.Vector3, wave: boolean) => {
    const quat = new THREE.Quaternion().setFromRotationMatrix(basisOf(len, back).multiply(basisOf(lenC[side], backC[side]).invert()));
    const pos = wrist.clone().sub(HF[side].wristC.clone().sub(WHEEL_AT).applyQuaternion(quat));
    return { side, pos, quat: quat.multiply(qTilt), wave, axis: len.clone() };
  };
  const POSES: Record<Exclude<HandPose, 'wheel'>, ReturnType<typeof poseFor>> = {
    knee: poseFor(0, new THREE.Vector3(-0.12, 0.9, -0.42), V(0.1, -0.5, -0.86), V(0.05, 0.86, -0.5), false),
    watch: poseFor(1, new THREE.Vector3(-0.49, 1.0, -0.33), V(0.8, 0.35, -0.49), V(0.25, 0.34, 0.9), false),
    wave: poseFor(1, new THREE.Vector3(-0.58, 1.02, -0.4), V(-0.1, 0.95, -0.3), V(0.85, 0.2, 0.5), true),
    // Cops & Robbers' paint mitt: the hand up beside the rim, over the dash and under the windscreen's lower edge, its
    // back up and its fingers ahead
    splash: poseFor(0, SPLASH_WRIST, SPLASH_LEN, SPLASH_BACK, false),
  };
  // what the right hand wears, square to the hand in that pose: its -z along the fingers, its +y out of the back
  const worn = new THREE.Group();
  {
    const P = POSES.splash, z = SPLASH_LEN.clone().negate(), y = SPLASH_BACK.clone().addScaledVector(z, -SPLASH_BACK.dot(z)).normalize(), x = new THREE.Vector3().crossVectors(y, z);
    const inv = P.quat.clone().invert(), grip = HF[0].grip.clone().sub(WHEEL_AT).applyQuaternion(qTiltInv);
    worn.position.copy(grip);
    worn.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)).premultiply(inv);
    sides[0].hand.add(worn);
  }
  const off = sides.map(() => ({ t: 0, goal: 0, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), wave: false, axis: new THREE.Vector3(0, 1, 0) }));
  let lastT = performance.now(), wavePhase = 0;
  const Z = new THREE.Vector3(0, 0, 1), dq = new THREE.Quaternion(), twistQ = new THREE.Quaternion(), wq = new THREE.Quaternion(), tmpQ = new THREE.Quaternion(), waveQ = new THREE.Quaternion();
  const wristV = new THREE.Vector3(), Sv = new THREE.Vector3(), Ev = new THREE.Vector3(), vA = new THREE.Vector3(), vB = new THREE.Vector3();
  const wristA: V3 = [0, 0, 0], ik = { shoulder: [0, 0, 0] as V3, elbow: [0, 0, 0] as V3 };
  const gripRel = HF.map((h) => h.grip.clone().sub(WHEEL_AT).applyQuaternion(qTiltInv));
  const sunPts = Array.from({ length: SUN_PTS }, () => new THREE.Vector3());
  const pose = (angle: number, bind: boolean, dtIn?: number) => {
    const now = performance.now();
    const dt = bind ? 0 : dtIn !== undefined ? (Number.isFinite(dtIn) ? Math.min(0.1, Math.max(0, dtIn)) : 0) : Math.min(0.1, (now - lastT) / 1000);
    lastT = now;
    wavePhase += dt * 13.8;
    wq.setFromAxisAngle(Z, angle).premultiply(qTilt);
    for (const s of sides) {
      const of = off[s.side];
      of.t += Math.max(-dt / 0.3, Math.min(dt / 0.3, of.goal - of.t));
      const kk = of.t * of.t * (3 - 2 * of.t);
      s.hand.position.copy(WHEEL_AT).lerp(of.pos, kk); s.hand.quaternion.copy(wq).slerp(of.quat, kk);
      if (of.wave && kk > 0) s.hand.quaternion.premultiply(waveQ.setFromAxisAngle(of.axis, Math.sin(wavePhase) * 0.35 * kk));
      dq.copy(s.hand.quaternion).multiply(qTiltInv);
      // As one hand reaches twelve o'clock, tuck that elbow under its shoulder and
      // let the wrist take more of the turn. Never move the fist relative to the rim.
      const side = s.side ? -1 : 1;
      // The wrist is at the crown at 1.05 rad. If the hand travels past twelve
      // and down the opposite side, let the elbow open again as it descends.
      const raised = o.roundTach ? Math.max(0, 1 - Math.abs(side * angle - 1.05) / 0.5) : 0;
      const tuck = raised * raised * (3 - 2 * raised) * (1 - kk);
      s.pole[0] = side * 0.45 * (1 - tuck);
      const wrist = wristV.copy(s.wristW).lerp(HF[s.side].heel, tuck).applyQuaternion(s.hand.quaternion).add(s.hand.position);
      wristA[0] = wrist.x; wristA[1] = wrist.y; wristA[2] = wrist.z;
      reach(bind ? s.shoulder0 : s.shoulderR, wristA, L1, L2, s.pole, 0.94, ik);
      const S = Sv.set(ik.shoulder[0], ik.shoulder[1], ik.shoulder[2]), E = Ev.set(ik.elbow[0], ik.elbow[1], ik.elbow[2]);
      if (s.side === 1 && room !== undefined && !bind) armRoom(S, wrist, E, EYE.x - room);
      const fdir = vA.copy(wrist).sub(E).normalize(), udir = vB.copy(E).sub(S).normalize();
      if (bind) {
        s.bindFore.copy(basis(fdir, s.up)); s.bindForeDir.copy(fdir);
        s.bindUpper.copy(basis(udir, s.up)); s.bindUpperDir.copy(udir);
        s.S0.copy(S); s.E0.copy(E); s.W0.copy(wrist);
      }
      const swing = tmpQ.setFromUnitVectors(s.bindForeDir, fdir);
      const tw = 2 * Math.atan2(dq.x * fdir.x + dq.y * fdir.y + dq.z * fdir.z, dq.w);
      const twist = twistQ.setFromAxisAngle(fdir, tw * (0.5 - 0.35 * tuck));
      s.fore.position.copy(E); s.fore.quaternion.copy(twist).multiply(swing).multiply(s.bindFore);
      s.upper.position.copy(S); s.upper.quaternion.setFromUnitVectors(s.bindUpperDir, udir).multiply(s.bindUpper);
      const o3 = s.side * 3;
      sunPts[o3].copy(gripRel[s.side]).applyQuaternion(s.hand.quaternion).add(s.hand.position);
      sunPts[o3 + 1].copy(wrist); sunPts[o3 + 2].copy(E);
    }
  };
  pose(0, true);
  group.updateMatrixWorld(true);

  // ---- the arms in the bind pose: blocks along the upper arm and the forearm, their backs to the hand's back
  /** a block from a to b (car frame, bind), w across, d front to back, its back (+z) toward `up`; `cut` (m): its sides
   *  cut across at about that spacing along its length */
  const limb = (M: MeshBuild, bone: number, a: THREE.Vector3, b: THREE.Vector3, w: number, d: number, up: THREE.Vector3, color: number, r: number, rough = 0.72, cut = 0, taper?: [number, number], edge?: number, dome = 0) => {
    const dir = b.clone().sub(a), len = dir.length(); dir.divideScalar(len);
    const z = up.clone().sub(dir.clone().multiplyScalar(up.dot(dir))).normalize(), x = new THREE.Vector3().crossVectors(dir, z);
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, dir, z));
    const c = a.clone().add(b).multiplyScalar(0.5);
    const v0 = M.verts, soft = !!look.shaped;
    M.box(bone, [c.x, c.y, c.z], [w, len, d], color, { r, seg: soft ? 2 : seg, q, rough, taperX: taper, taperZ: taper, div: soft ? [0.011, cut > 0 ? cut : len, 0.011] : cut > 0 ? [0, cut, 0] : undefined, edge: soft ? undefined : edge });
    // (a round sleeve and wrist: the block's square section drawn in to an oval, never wider than the block was)
    if (soft) for (let v = v0; v < M.verts; v++) {
      const P3 = new THREE.Vector3(M.pos[v * 3] - c.x, M.pos[v * 3 + 1] - c.y, M.pos[v * 3 + 2] - c.z), y0 = P3.dot(dir), f = taper ? taper[0] + (taper[1] - taper[0]) * (y0 / len + 0.5) : 1, a = (w / 2) * f, b = (d / 2) * f, u = P3.dot(x) / a, vv = P3.dot(z) / b;
      const m = Math.max(Math.abs(u), Math.abs(vv)), pn = Math.pow(Math.abs(u) ** 2.5 + Math.abs(vv) ** 2.5, 1 / 2.5); if (m < 1e-4) continue;
      const g = m / pn, p = c.clone().addScaledVector(dir, y0).addScaledVector(x, u * g * a).addScaledVector(z, vv * g * b);
      [p.x, p.y, p.z].forEach((q, i) => { M.pos[v * 3 + i] = +q.toFixed(6); });
      const e = Math.abs(M.nrm[v * 3] * dir.x + M.nrm[v * 3 + 1] * dir.y + M.nrm[v * 3 + 2] * dir.z); if (e > 0.9) continue;
      const nn = x.clone().multiplyScalar((Math.sign(u) * Math.abs(u) ** 1.5) / a).addScaledVector(z, (Math.sign(vv) * Math.abs(vv) ** 1.5) / b).normalize();
      M.nrm[v * 3] = nn.x; M.nrm[v * 3 + 1] = nn.y; M.nrm[v * 3 + 2] = nn.z;
    }
    // (`dome`: that end, -1 at a and 1 at b, drawn in to a round elbow, so neither sleeve shows a cut end where they meet)
    if (soft && dome) for (let v = v0; v < M.verts; v++) {
      const P3 = new THREE.Vector3(M.pos[v * 3], M.pos[v * 3 + 1], M.pos[v * 3 + 2]).sub(c), y0 = P3.dot(dir), e = Math.max(0, len / 2 - dome * y0) / r; if (e > 1.001) continue;
      const R = Math.min(w, d) * 0.5, h = Math.min(1, e), ph = (1 - h) * Math.PI * 0.42, across = P3.clone().addScaledVector(dir, -y0), n0 = new THREE.Vector3(M.nrm[v * 3], M.nrm[v * 3 + 1], M.nrm[v * 3 + 2]), side = across.clone().normalize();
      const p = c.clone().addScaledVector(dir, dome * (len / 2 - R * (1 - Math.sin(ph)))).addScaledVector(across, Math.cos(ph)), flat = Math.abs(n0.dot(dir)) > 0.9;
      const n = flat ? n0.clone().multiplyScalar(0.8).addScaledVector(side, 0.25 * across.length() / R).normalize() : side.multiplyScalar(Math.cos(ph)).addScaledVector(dir, dome * Math.sin(ph)).normalize();
      [p.x, p.y, p.z].forEach((q, i) => { M.pos[v * 3 + i] = +q.toFixed(6); }); M.nrm[v * 3] = n.x; M.nrm[v * 3 + 1] = n.y; M.nrm[v * 3 + 2] = n.z;
    }
  };
  // (the forearm about 16 % slimmer than step 4's 0.064 x 0.06, the upper arm 8 %: the owner's go-ahead, 2026-12-06, on
  // "the forearms read as long pale planks and cover more of the GT's dials")
  // The long sleeve's cloth gathers at the elbow and hangs under the forearm. Flat block faces in full sun otherwise read
  // as one white slab from the seat (round 2's shorter wheel lock, 2026-12-14: the right sleeve's spread fell to 18).
  // Vertex tone only: no vertices, no draw calls. Darkest at the elbow, the cloth's own colour at the cuff,
  // and the underside a little darker than the top.
  const foldShade = (M: MeshBuild, from: number, a: THREE.Vector3, dir: THREE.Vector3, len: number, up: THREE.Vector3) => {
    for (let i = from; i < M.verts; i++) {
      const t = Math.min(1, Math.max(0, ((M.pos[i * 3] - a.x) * dir.x + (M.pos[i * 3 + 1] - a.y) * dir.y + (M.pos[i * 3 + 2] - a.z) * dir.z) / len));
      const under = M.nrm[i * 3] * up.x + M.nrm[i * 3 + 1] * up.y + M.nrm[i * 3 + 2] * up.z < -0.3 ? 0.78 : 1;
      const f = (0.64 + 0.36 * t) * under;
      M.col[i * 3] *= f; M.col[i * 3 + 1] *= f; M.col[i * 3 + 2] *= f;
    }
  };
  /** her lace along a straight part of the arm: places down it (m from a), half its width and its depth at each */
  const laceTube = (bone: number, a: THREE.Vector3, dir: THREE.Vector3, up: THREE.Vector3, rows: [number, number, number][], shade: (t: number) => number, cuff = false) => {
    const z = up.clone().addScaledVector(dir, -up.dot(dir)).normalize(), x = new THREE.Vector3().crossVectors(dir, z), F = { base: 0, u: 1 }, n = high ? 28 : 16, c = rgb(TONES.skin), lace = rgb(TONES.lace);
    const at = (t: number, w: number, d: number, q: number): V3 => { const p = a.clone().addScaledVector(dir, t).addScaledVector(x, Math.cos(q) * w).addScaledVector(z, Math.sin(q) * d); return [p.x, p.y, p.z]; };
    const axis = (p: V3): V3 => { const o = a.clone().addScaledVector(dir, new THREE.Vector3(...p).sub(a).dot(dir)); return [o.x, o.y, o.z]; };
    const under = (j: number, m: number) => 1 - 0.2 * Math.max(0, -Math.sin((j / m) * Math.PI * 2));
    put(clothM, F, rows.map(([t, w, d]) => Array.from({ length: n + 1 }, (_, j) => at(t, w, d, ((j % n) / n) * Math.PI * 2))), { bone, wrapJ: true, about: axis, rough: 0.7, uvij: (i, j) => [KIND.lace + j / n, rows[i][0] * 6.3], color: (i, j) => mulc(c, shade(rows[i][0]) * under(j, n)) });
    if (!cuff) return;
    // the cuff: a corded edge and, past it over the hand, the scallops
    const [t1, w, d] = rows[rows.length - 1], sc = high ? 14 : 8, m = sc * 4, foot = (u: number) => 0.02 + 0.26 * (1 - Math.sqrt(Math.max(0, 1 - (u * 0.98) ** 2))), end = (j: number) => 1 - foot(j % 4 === 0 ? 1 : 2 * ((j / 4) % 1) - 1), vs = [0, 0.35, 1];
    put(clothM, F, vs.map((v) => Array.from({ length: m + 1 }, (_, j) => at(t1 + 0.021 * k * v * end(j), w + 0.0012 + 0.0016 * v, d + 0.0012 + 0.0016 * v, ((j % m) / m) * Math.PI * 2))), { bone, wrapJ: true, about: axis, rough: 0.7, uvij: (i, j) => [KIND.border + j / 16, vs[i] * end(j) + 0.004], color: (_i, j) => mulc(c, 0.9 * under(j, m)) });
    put(clothM, F, ([[-0.003, 0.0006], [-0.0016, 0.0034], [0.0016, 0.0034], [0.003, 0.0012]] as const).map(([v, o]) => Array.from({ length: n + 1 }, (_, j) => at(t1 + v * k, w + o, d + o, ((j % n) / n) * Math.PI * 2))), { bone, wrapJ: true, about: axis, rough: 0.7, color: (i, j) => mulc(lace, (i === 0 || i === 3 ? 0.78 : 1) * under(j, n)) });
  };
  const sl = look.sleeve, foreW = 0.054 * k, foreD = 0.05 * k, upW = 0.072 * k, upD = 0.068 * k;
  // (the forearm's long block is cut across every 3 cm: at full lock one forearm lies across the wheel's face, and the
  // suite's wheel-centre check reads the arms' vertices over the centre; uncut, the block had none between its ends)
  const foreCut = 0.03 * k;
  // Keep jacket volume at the elbow but follow the narrower wrist at the round
  // tach. A straight sleeve crosses the needle and the outer display at lock.
  const taper: [number, number] | undefined = o.roundTach ? [1, 0.83] : undefined;
  const sleeveW = foreW + 0.008, sleeveD = foreD + 0.008;
  const cuffW = sleeveW * (taper?.[1] ?? 1), cuffD = sleeveD * (taper?.[1] ?? 1);
  // Leave the shirt inside the sleeve and the bomber ribbing proud of the taper.
  const inset = taper ? 0.002 : 0.006, ribInset = taper ? -0.002 : 0.004;
  // (the diamond watch's own vertices in the sleeves' mesh: Chad's arms stay two draw calls)
  const set: [number, number][] = [];
  for (const s of sides) {
    const sideL = s.side === 1, fb = s.side * 3 + 1, ub = s.side * 3;
    const fd = s.W0.clone().sub(s.E0).normalize(), ud = s.E0.clone().sub(s.S0).normalize(), lenF = s.W0.distanceTo(s.E0);
    const at = (t: number) => s.E0.clone().addScaledVector(fd, t);          // along the forearm from the elbow (m)
    const W1 = at(lenF + 0.014 * k), E1 = at(-0.03 * k);                       // (the forearm runs into the back of the hand)
    const hers = look.slim && look.gloves == null ? TONES.skin : 0xffffff;   // (white: the skin mesh's material carries the tone, or the gloves')
    // (a diamond watch on this wrist: the sleeve and its cuff ride up the arm off it, as they do on a reach for the wheel)
    const gems = look.watch?.diamonds && (look.watch.side === 'L') === sideL ? look.watch : null, up = gems && sl.kind === 'long' ? 0.052 * k : 0;
    // the forearm: the sleeve to the wrist, or skin
    if (look.lace) {
      // (her forearm: rounded at the elbow, fullest a little below it, slim at the wrist)
      const L = lenF - 0.012 * k, R = (s: number) => at2([[-0.1, 0.012], [-0.08, 0.022], [-0.04, 0.029], [0.05, 0.031], [0.25, 0.0315], [0.5, 0.0285], [0.75, 0.0235], [1, 0.0205]], s) * k, n = high ? 13 : 9;
      const rows = [-0.1, -0.08, -0.04, ...Array.from({ length: n }, (_, i) => i / (n - 1))].map((s): [number, number, number] => [s * L, R(s), R(s) * 0.92]);
      laceTube(fb, s.E0, fd, s.up, rows, (t) => 0.72 + 0.26 * Math.min(1, Math.max(0, t / (0.6 * L))), true);
      limb(skinM, fb, at(L - 0.012 * k), at(lenF + 0.02 * k), 0.0385 * k, 0.035 * k, s.up, hers, 0.009 * k);
    } else if (sl.kind === 'long') {
      const v0 = clothM.verts;
      limb(clothM, fb, E1, at(lenF - 0.006 * k - up), sleeveW, sleeveD, s.up, sl.color, 0.011 * k, 0.72, foreCut, taper, sl.edge, -1);
      foldShade(clothM, v0, E1, fd, lenF, s.up);
      if (sl.cuff != null) limb(clothM, fb, at(lenF - 0.03 * k - up), at(lenF + 0.006 * k - up), cuffW - inset, cuffD - inset, s.up, sl.cuff, 0.008 * k);
      if (sl.rib != null) limb(clothM, fb, at(lenF - 0.034 * k - up), at(lenF - 0.004 * k - up), cuffW - ribInset, cuffD - ribInset, s.up, sl.rib, 0.009 * k, 0.9);
      limb(skinM, fb, at(lenF - 0.03 * k - up), W1, foreW - 0.006, foreD - 0.006, s.up, hers, 0.009 * k);
    } else limb(skinM, fb, E1, W1, foreW, foreD, s.up, hers, 0.01 * k, 0.72, foreCut);
    // the upper arm: the sleeve's length on it (the shoulder end is out of view from the seat)
    const S1 = s.S0.clone().addScaledVector(ud, -0.03), E2 = s.E0.clone().addScaledVector(ud, 0.035 * k), lenU = S1.distanceTo(E2);
    const atU = (t: number) => S1.clone().addScaledVector(ud, t);
    if (look.lace) {
      const n = high ? 9 : 6, rows = [...Array.from({ length: n }, (_, i) => i / (n - 1)).map((v): [number, number] => [v * (lenU - 0.03 * k), (0.038 - 0.0075 * v) * k]), [lenU - 0.014 * k, 0.0265 * k], [lenU - 0.004 * k, 0.017 * k]] as [number, number][];
      laceTube(ub, S1, ud, s.up, rows.map(([t, w]) => [t, w, w * 0.96]), (t) => 0.96 - 0.24 * Math.min(1, Math.max(0, t / lenU)));
    } else if (sl.kind === 'long') {
      const u0 = clothM.verts;
      limb(clothM, ub, S1, E2, upW + 0.008, upD + 0.008, s.up, sl.color, 0.012 * k, 0.72, 0, look.shaped ? [1, 0.8] : undefined, sl.edge, 1);
      foldShade(clothM, u0, E2, ud.clone().negate(), lenU, s.up);              // (the elbow's fold, from the other side)
    }
    else if (sl.kind === 'fur') {
      limb(clothM, ub, S1, atU(lenU * 0.62), upW + 0.05 * k, upD + 0.05 * k, s.up, sl.color, 0.024 * k, 0.95);
      limb(skinM, ub, atU(lenU * 0.5), E2, upW, upD, s.up, hers, 0.011 * k);
    } else if (sl.kind === 'none') limb(skinM, ub, S1, E2, upW, upD, s.up, hers, 0.011 * k);
    else {
      const cut = lenU * (sl.kind === 'rolled' ? 0.58 : 0.48);
      limb(clothM, ub, S1, atU(cut), upW + 0.006, upD + 0.006, s.up, sl.color, 0.011 * k);
      limb(clothM, ub, atU(cut - (sl.kind === 'rolled' ? 0.03 : 0.018) * k), atU(cut + 0.004), upW + 0.016, upD + 0.016, s.up, sl.color, 0.012 * k);
      limb(skinM, ub, atU(cut - 0.01), E2, upW - 0.002, upD - 0.002, s.up, hers, 0.011 * k);
    }
    // an outfit's trims: rings round the sleeve, and a pair of studs on the back of it, toward the driver's eyes
    if (sl.kind === 'long') for (const t of look.trims ?? []) {
      const fore = t.part === 'fore', dir = fore ? fd : ud, M = t.metal && !look.watch?.diamonds ? metalM : clothM;   // (Chad's arms stay two draw calls)
      const p = (x: number) => fore ? at(lenF - x * k - up) : s.E0.clone().addScaledVector(ud, -x * k);
      const mid = (t.from + t.to) / 2, f = 1 + ((taper?.[1] ?? 1) - 1) * Math.min(1, Math.max(0, 1 - (mid * k + up) / lenF));
      const w = (fore ? sleeveW * f : upW + 0.008) + t.grow, d = (fore ? sleeveD * f : upD + 0.008) + t.grow;
      if (!t.studs) { const [a, b] = fore ? [p(t.from), p(t.to)] : [p(t.to), p(t.from)]; limb(M, fore ? fb : ub, a, b, w, d, s.up, t.color, Math.min(0.006, a.distanceTo(b) * 0.3), t.metal ? 0.3 : 0.6); continue; }
      const n = s.up.clone().addScaledVector(dir, -s.up.dot(dir)).normalize(), x = new THREE.Vector3().crossVectors(dir, n);
      for (const e of [-1, 1]) {
        const c = p(t.from).addScaledVector(n, d / 2 + 0.0008).addScaledVector(x, e * 0.0105 * k);
        limb(M, fore ? fb : ub, c.clone().addScaledVector(dir, -0.0042 * k), c.clone().addScaledVector(dir, 0.0042 * k), 0.0084 * k, 0.004, s.up, t.color, 0.0018, 0.2);
      }
    }
    // the watch and the bangle at the wrist (the watch's face on the back of the wrist, toward the driver's eyes), sized
    // over what is under them: on a long sleeve the band was the sleeve's own size, its faces in the sleeve's planes, and
    // the two fought in the depth buffer (owner, 2026-12-06, a gold watch on a white sleeve: "fix the flicker")
    const wristW = sl.kind === 'long' ? cuffW : foreW, wristD = sl.kind === 'long' ? cuffD : foreD;
    const mine = (x?: { side: 'L' | 'R' }) => !!x && (x.side === 'L') === sideL;
    if (gems) {
      // the dial on the back of the wrist, toward the driver's eyes, close behind the hand
      const n = s.up.clone().sub(fd.clone().multiplyScalar(s.up.dot(fd))).normalize(), t = new THREE.Vector3().crossVectors(fd, n), o = at(lenF - 0.0225 * k), v = (p: THREE.Vector3): V3 => [p.x, p.y, p.z], v0 = clothM.verts, thin = up ? 0.003 : 0;
      diamondWatch(clothM, fb, { o: v(o), a: v(fd), n: v(n), t: v(t) }, { hn: foreD / 2 - thin + 0.0006, ht: foreW / 2 - thin + 0.0006, r: 0.0205 * k, band: 0.0205 * k, thick: 0.0034 * k }, DRIVE, gems.band, gems.face);
      set.push([v0, clothM.verts]);
    } else if (mine(look.watch)) {
      const w = look.watch!;
      limb(metalM, fb, at(lenF - 0.034 * k), at(lenF - 0.014 * k), wristW + 0.008, wristD + 0.008, s.up, w.band, 0.005, 0.3);
      const c = at(lenF - 0.024 * k).addScaledVector(s.up.clone().sub(fd.clone().multiplyScalar(s.up.dot(fd))).normalize(), wristD / 2 + 0.006);
      limb(clothM, fb, c.clone().addScaledVector(fd, -0.012 * k), c.clone().addScaledVector(fd, 0.012 * k), 0.026 * k, 0.008, s.up, w.face, 0.004, 0.3);
    }
    if (mine(look.fitBand)) {
      // (a thin fitness band and its small screen, both in the cloth's mesh: on bare arms the only thing in it)
      const w = look.fitBand!, n = s.up.clone().sub(fd.clone().multiplyScalar(s.up.dot(fd))).normalize(), c = at(lenF - 0.027 * k), o = c.clone().addScaledVector(n, wristD / 2 + 0.004), o2 = c.clone().addScaledVector(n, wristD / 2 + 0.0068);
      limb(clothM, fb, at(lenF - 0.034 * k), at(lenF - 0.02 * k), wristW + 0.007, wristD + 0.007, s.up, w.band, 0.004);
      limb(clothM, fb, o.clone().addScaledVector(fd, -0.0085 * k), o.clone().addScaledVector(fd, 0.0085 * k), 0.03 * k, 0.008, s.up, w.band, 0.003);
      limb(clothM, fb, o2.clone().addScaledVector(fd, -0.0058 * k), o2.clone().addScaledVector(fd, 0.0058 * k), 0.022 * k, 0.0034, s.up, w.face, 0.001);
    }
    if (mine(look.bangle)) limb(metalM, fb, at(lenF - 0.03 * k), at(lenF - 0.02 * k), wristW + 0.012, wristD + 0.012, s.up, look.bangle!.color, 0.004, 0.3);
  }

  // ---- the meshes: the skin (its colour the material's, for setTone), the cloth, the metal
  const bones = sides.flatMap((s) => [s.upper, s.fore, s.hand]);
  const skeleton = new THREE.Skeleton(bones);
  const bindIdentity = new THREE.Matrix4();
  const sunU = sunUniform(), rotU = armRotUniform(), worldU = worldUniform();
  const skinMat = new THREE.MeshStandardMaterial({ color: look.gloves ?? look.skin, vertexColors: true, roughness: look.gloves != null ? 0.55 : 0.66, envMapIntensity: 0.6 });
  // (Luna: one skin, one way of drawing it, for her hands and for what shows through the lace: the colour is in the points, and the
  // material is the lace's own. Until 2026-12-22 her hands were plain paint, more orange than her face and brick red at night)
  if (look.slim && look.gloves == null) { skinMat.color.setHex(0xffffff); skinMat.map = lunaTile(); laced(skinMat, false); }
  const clothMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: sl.rough ?? 0.82, envMapIntensity: 0.5, map: look.lace ? lunaTile() : null });
  if (look.lace) laced(clothMat, false);
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.3, metalness: 0.85 });
  // (a near-black sleeve keeps the dark cloth's fill: hands-sun.ts paleOf reads the material's albedo)
  if (sl.kind !== 'none') clothMat.userData.albedo = new THREE.Color(sl.color);
  const glint = { value: 0 }, still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (set.length) {
    // the watch is in the sleeves' mesh: how rough and how metal each part is comes from its vertices (`aLod`: the cloth's own
    // 0.82 and 0; polished metal; 2 and over a cut stone, the fraction the facet's own phase), and as the wheel turns a
    // glint runs over the stones, a few facets at a time, still when it is still (and always, with reduced motion). In the
    // Low look the toon shader has no roughness or metal of its own: there the facets' tones and the glint are the sparkle
    for (let v = 0; v < clothM.verts; v++) if (!set.some(([a, b]) => v >= a && v < b)) { clothM.lod[v * 2] = clothMat.roughness; clothM.lod[v * 2 + 1] = 0; }
    patch(clothMat, 'gems', (sh) => {
      sh.uniforms.uGlint = glint;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aLod;\nvarying vec2 vLod;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLod = aLod;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vLod;\nuniform float uGlint;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vLod.x;')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vLod.y > 1.5 ? 0.3 : vLod.y;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif ( vLod.y > 1.5 ) totalEmissiveRadiance += diffuseColor.rgb * diffuseColor.rgb * 0.024 + vec3( 1.3, 1.45, 1.7 ) * pow( max( 0.0, cos( 6.28318 * ( vLod.y + uGlint ) ) ), 90.0 );');
    });
  }
  const meshes: THREE.SkinnedMesh[] = [];
  for (const [M, mat, name] of [[skinM, skinMat, 'skin'], [clothM, clothMat, 'sleeves'], [metalM, metalMat, 'metal']] as [MeshBuild, THREE.MeshStandardMaterial, string][]) {
    if (!M.verts) continue;
    const mesh = new THREE.SkinnedMesh(M.build(), mat);
    mesh.name = name;
    meshes.push(mesh);
  }
  for (const m of meshes) {
    m.bind(skeleton, bindIdentity);
    m.frustumCulled = false;
    m.castShadow = true;
    m.receiveShadow = false;
    withSunShade(m.material as THREE.Material, sunU, rotU, worldU);
    group.add(m);
  }
  let tris = 0;
  for (const m of meshes) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
  const buildMs = performance.now() - t0;
  return {
    group,
    setWheelAngle(rad: number, dt?: number) { pose(rad, false, dt); if (!still) glint.value = rad * 0.9; },
    setPose(p: HandPose, immediate = false) {
      for (const of of off) of.goal = 0;
      if (p !== 'wheel') { const P = POSES[p], of = off[P.side]; of.pos.copy(P.pos); of.quat.copy(P.quat); of.wave = P.wave; of.axis.copy(P.axis); of.goal = 1; }
      if (immediate) for (const of of off) of.t = of.goal;
    },
    wear(o: THREE.Object3D | null) { worn.clear(); if (o) worn.add(o); },
    worn() { return off[0].pos.equals(POSES.splash.pos) ? off[0].t : 0; },
    // (Chad's hands with fingers keep his own skin, the tone of his face on foot, not the cast table's darker one)
    setTone(hex: number) { if (look.gloves == null && !look.shaped) skinMat.color.setHex(hex); },
    dispose() {
      for (const m of meshes) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
      skeleton.dispose();
      group.removeFromParent();
    },
    stats: { buildMs, tris, calls: meshes.length, meshMs: 0, accMs: 0 },
    grip: { right: HF[0].grip.clone(), left: HF[1].grip.clone() },
    sunPoints: sunPts,
    setSunVisibility(v: ArrayLike<number>, world = 1) {
      worldU.value = Math.min(1, Math.max(0, Number.isFinite(world) ? world : 1));
      for (let i = 0; i < SUN_PTS; i++) { const p = sunPts[i]; sunU.value[i].set(p.x, p.y, p.z, Math.min(1, Math.max(0, Number.isFinite(v[i]) ? v[i] : 1))); }
      rotU.value.setFromMatrix4(group.matrixWorld);
    },
  };
}
