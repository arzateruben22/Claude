// A blocky figure's skeleton and its meshes (one a level of detail) from a Look (spec.ts). The skeleton is the people
// builder's own (people/body.ts BONES and PARENT: the same names, order and parents), with the joints where a blocky
// toy's parts meet, so the builder's animator (people/anim.ts), the bar's clip layer (engine/sim/clips.ts) and the
// venues' hold and hand poses (lot57/npcs.ts, sportsbar/crew.ts) drive it unchanged. The rest pose is a mild A-pose
// (the arms 18 degrees out, the legs straight down); the animator lowers the arms from whatever `armAngle` says. Every
// block is rigid on one bone: a toy's parts turn at their joints.
import * as THREE from 'three';
import { details } from '../../ultra/wardrobe/details';
import { B, BONES, Rig } from '../people/body';
import { MeshBuild, BoxOpts, V3 } from './geo';
import type { Look } from './spec';
import { faceRect, WHITE_UV, eyesOn } from './faces';
import { slickHair } from './hair';
import { diamondWatch, NEAR, ROOM } from './watch';

const DEG = Math.PI / 180;
/** worn sunglasses' arms: their thickness (m); they lie on the head's sides, nothing of them more than 8 mm outside it */
const ARM_T = 0.0045;
/** worn sunglasses' lens: width and height as shares of the head's width and height (each covers its decal eye with a
 *  margin: Chad's eyes are 0.28 of the head's width and 0.2 of its height; tests/chad-look.mjs checks the cover) */
export const SUN_LENS: [number, number] = [0.36, 0.25];
export const ARM_ANGLE = 18 * DEG;
/** the figures' widths as a share of the sheets' (spec.ts): the sheets' toys are half as wide as they are tall, which
 *  crowds bar stools and benches; 0.9 keeps the look and gives neighbours a little room */
export const WIDTH = 0.95;

/** a staff member's uniform (cast.ts staffPerson): the venue's top, trousers and sneakers over the character */
export interface Uniform { kind: string; color: number; accent?: number; trousers: number; shoes: number; sole: number }

export interface Layout {
  s: number; H: number; W: number; Hh: number; D: number;
  tw: number; twaist: number; thip: number; td: number; arm: number; armD: number; leg: number; legD: number;
  ankleY: number; kneeY: number; hipY: number; waistY: number; shoulderTop: number; headBase: number;
  legX: number; armX: number; pivY: number;
  upper: number; fore: number; hand: number; thigh: number; shin: number;
  footLen: number; heel: number; pitch: number; soleH: number;
}

export function layout(L: Look): Layout {
  const b = L.build, H = b.H, s = H / 1.75, k = H * WIDTH, t = b.torso;
  // (the head as the sheets draw it; the body's widths at WIDTH)
  const W = b.head[0] * H, Hh = b.head[1] * H, D = b.head[2] * H;
  const sk = L.shoes.kind;
  const heel = sk === 'stilettos' ? 0.05 * H : sk === 'blockHeels' ? 0.028 * H : 0;
  const soleH = sk === 'chunky' ? 0.024 * H : sk === 'slides' ? 0.016 * H : sk === 'oxfords' || sk === 'stilettos' || sk === 'blockHeels' ? 0.009 * H : 0.015 * H;
  const shoeH = sk === 'slides' ? 0.04 * H : sk === 'chunky' ? 0.064 * H : sk === 'stilettos' || sk === 'blockHeels' ? 0.04 * H : 0.055 * H;
  const footLen = (sk === 'chunky' ? 0.165 : sk === 'stilettos' ? 0.145 : 0.155) * H;
  const pitch = heel > 0 ? Math.asin(Math.min(0.6, heel / (footLen * 0.8))) : 0;
  const ankleY = shoeH + heel * 0.85;
  // the sheets: the shoulders at 0.78 of the height, the crotch at 0.375, the knee's seam at 0.265
  const headBase = H - Hh, shoulderTop = headBase - 0.004 * H, hipY = 0.375 * H;
  const kneeY = 0.265 * H + heel * 0.3, thigh = hipY - kneeY, shin = kneeY - ankleY;
  const thip = t.hip * k, leg = thip / 2 - 0.004;
  return {
    s, H, W, Hh, D, tw: t.w * k, twaist: t.waist * k, thip, td: t.d * k, arm: b.arm * k, armD: b.arm * k * 1.05, leg, legD: Math.min(t.d * k * 0.92, leg * 1.05),
    ankleY, kneeY, hipY, waistY: 0.5 * H, shoulderTop, headBase,
    legX: thip / 2 - leg / 2, armX: (t.w * k) / 2 + (b.arm * k) / 2 + 0.004, pivY: shoulderTop - 0.035 * H,
    upper: 0.15 * H, fore: 0.13 * H, hand: 0.1 * H, thigh, shin, footLen, heel, pitch, soleH,
  };
}

const mirror = (p: V3): V3 => [-p[0], p[1], p[2]];
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/** the skeleton's joints and the people builder's Rig fields the animator and the venues read */
export function blockyRig(L: Look, y: Layout): Rig {
  const s = y.s, a = ARM_ANGLE, dU: V3 = [Math.sin(a), -Math.cos(a), 0];
  const J: V3[] = new Array(BONES.length);
  J[B.root] = [0, 0, 0];
  J[B.hips] = [0, y.hipY + 0.02 * s, 0];
  J[B.spine] = [0, y.waistY, 0];
  J[B.chest] = [0, y.waistY + 0.12 * s, 0];
  J[B.neck] = [0, y.shoulderTop, 0];
  J[B.head] = [0, y.headBase, 0];
  J[B.clavL] = [0.05 * s, y.shoulderTop - 0.04 * s, 0];
  J[B.armL] = [y.armX, y.pivY, 0];
  J[B.foreL] = add(J[B.armL], dU, y.upper);
  J[B.handL] = add(J[B.foreL], dU, y.fore);
  J[B.fingL] = add(J[B.handL], dU, y.hand * 0.52);
  J[B.thumbL] = add(add(J[B.handL], dU, y.hand * 0.1), [0, 0, y.armD * 0.45]);
  for (const [l, r] of [[B.clavL, B.clavR], [B.armL, B.armR], [B.foreL, B.foreR], [B.handL, B.handR], [B.fingL, B.fingR], [B.thumbL, B.thumbR]]) J[r] = mirror(J[l]);
  J[B.thighL] = [y.legX, y.hipY + 0.01 * y.H, 0];
  J[B.shinL] = [y.legX, y.kneeY, 0];
  J[B.footL] = [y.legX, y.ankleY, 0];
  J[B.toeL] = [y.legX, 0.03 * s, y.footLen * 0.5];
  for (const [l, r] of [[B.thighL, B.thighR], [B.shinL, B.shinR], [B.footL, B.footR], [B.toeL, B.toeR]]) J[r] = mirror(J[l]);
  const rig = {
    H: y.H, s, ws: 0.35 + 0.65 * s, joints: J,
    field: null, head: null, sigma: new Float64Array(BONES.length),
    armAngle: a, legAngle: 0,
    neckSeam: y.headBase,
    wrist: [{ p: J[B.handL], n: dU }, { p: J[B.handR], n: mirror(dU) }],
    heel: 0, pitch: 0, toeBend: 0,
    dims: {
      hipY: y.hipY, kneeY: y.kneeY, ankleY: y.ankleY, crotchY: y.hipY, waistY: y.waistY, chestY: y.waistY + 0.12 * s, shoulderY: y.shoulderTop, navelY: y.waistY,
      hipHalf: y.thip / 2, waistHalf: y.twaist / 2, chestHalf: y.tw / 2, shoulderX: y.armX, thighR: y.leg / 2, seatZ: -y.td / 2, bellyZ: y.td / 2, chestZ: y.td / 2,
      upperArm: y.upper, foreArm: y.fore, thigh: y.thigh, shin: y.shin, foot: y.footLen, handLen: y.hand,
    },
    fat: { T: 0, belly: 0, hip: 0, thigh: 0, arm: 0, chest: 0, neck: 0 },
    limb: { dU, dFore: dU, sh: J[B.armL], el: J[B.foreL], wr: J[B.handL], dL: [0, -1, 0] as V3, hip: J[B.thighL], knee: J[B.shinL], ankle: J[B.footL], toe: J[B.toeL], neckR: y.W * 0.21, neckBase: J[B.neck], neckTop: J[B.head], footLen: y.footLen },
    footLocal: (p: V3) => [p[0] - y.legX, p[1] - y.ankleY, p[2]] as V3,
    male: L.id === 'mateo-reyes' || L.id === 'danny-tran' || L.id === 'marcus-bell' || L.id === 'chad',
  };
  return rig as unknown as Rig;
}

export const shade = (c: number, k: number) => {
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255);
};
const qz = (a: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a);
const qx = (a: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a);

type Kind = 'head' | 'major' | 'minor' | 'tiny' | 'curl';
/** bevel segments by level of detail; -1 leaves the part out */
const SEG: Record<Kind, [number, number, number]> = { head: [3, 2, 1], major: [2, 1, 0], minor: [2, 1, 0], tiny: [1, 0, -1], curl: [1, 0, -1] };
/** a blob's rings by level of detail (about 4n(n-1) triangles); -1 leaves it out */
const BSEG: Record<Kind, [number, number, number]> = { head: [8, 6, 4], major: [7, 5, 3], minor: [6, 4, 3], tiny: [4, 3, -1], curl: [5, 3, -1] };

/** the point between the eyes, on the face (rest frame) */
export function eyePoint(L: Look, y: Layout): V3 { const e = eyesOn(L.id, y.Hh / y.W); return [0, y.headBase + e.y * y.Hh, y.D / 2]; }

/** one level of detail of a figure */
export function buildFigure(L: Look, y: Layout, lod: 0 | 1 | 2, uni: Uniform | null, bag = false): MeshBuild {
  const M = new MeshBuild(WHITE_UV);
  const s = y.s, H = y.H, skin = L.skin, a = ARM_ANGLE;
  const { W, Hh, D } = y, headR = Math.min(W, Hh, D) * 0.16;         // (the head's rounded corners)
  const box = (bone: number, c: V3, size: V3, color: number, kind: Kind, o: BoxOpts = {}) => {
    const n = SEG[kind][lod]; if (n < 0) return;
    M.box(bone, c, size, color, { ...o, seg: o.seg !== undefined ? Math.min(o.seg, n) : n });
  };
  /** an arm block from `t0` to `t1` metres down the arm from the shoulder's pivot, turned into the rest A-pose */
  const armBox = (side: 1 | -1, bone: number, t0: number, t1: number, w: number, d: number, color: number, kind: Kind, o: BoxOpts & { dx?: number; dz?: number } = {}) => {
    const c: V3 = [side * y.armX + side * (o.dx ?? 0), y.pivY - (t0 + t1) / 2, o.dz ?? 0];
    box(bone, c, [w, t1 - t0, d], color, kind, { ...o, q: qz(side * a), pivot: [side * y.armX, y.pivY, 0] });
  };
  const legBox = (side: 1 | -1, bone: number, y0: number, y1: number, w: number, d: number, color: number, kind: Kind, o: BoxOpts & { dx?: number; dz?: number } = {}) =>
    box(bone, [side * y.legX + side * (o.dx ?? 0), (y0 + y1) / 2, o.dz ?? 0], [w, y1 - y0, d], color, kind, o);
  const head = (c: V3, size: V3, color: number, kind: Kind, o: BoxOpts = {}) => box(B.head, [c[0], y.headBase + c[1], c[2]], size, color, kind, o);
  const side2 = (f: (side: 1 | -1) => void) => { f(1); f(-1); };
  /** a soft rounded mass (geo.ts blob): its rings by level of detail */
  const blobOn = (bone: number, c: V3, size: V3, color: number, kind: Kind, o: { q?: THREE.Quaternion; e?: number } = {}) => {
    const n = BSEG[kind][lod]; if (n >= 0) M.blob(bone, c, size, color, { seg: n, q: o.q, e: o.e });
  };

  // ---------------------------------------------------------------- what is worn (a staff member: the venue's uniform)
  const staff = !!uni;
  const top = staff ? { kind: uni!.kind === 'polo' ? 'henley' as const : 'tee' as const, color: uni!.color, sleeve: 'short' as const, buttons: uni!.accent } : L.top;
  const outer = staff ? null : L.outer;
  const bottom = staff ? { kind: 'trousers' as const, color: uni!.trousers, turnUp: false } : L.bottom;
  const shoes = staff ? { kind: 'sneakers' as const, color: uni!.shoes, sole: uni!.sole, laces: undefined } : L.shoes;
  const skirt = staff ? undefined : L.skirt;
  const acc = staff ? { ...L.acc, chain: undefined, sunglassesUp: undefined, pocketSquare: undefined, watch: L.acc.watch?.diamonds ? undefined : L.acc.watch } : L.acc;
  const body = outer && outer.kind !== 'shrug' ? outer.color : top.color;
  const tw = y.tw, td = y.td, uTop = y.shoulderTop, uBot = y.waistY - 0.01;
  // (the front's details sit in front of a bust, if there is one)
  const fz = td / 2 + (L.top.kind !== 'dress' && L.build.torso.bust ? L.build.torso.bust * H + 0.002 : 0);

  // ---------------------------------------------------------------- the head, with its face decal; ears
  head([0, Hh / 2, 0], [W, Hh, D], skin, 'head', { r: headR, decal: { rect: faceRect(L.id), x: [-W / 2, W / 2], y: [-Hh / 2, Hh / 2] } });
  side2((sd) => head([sd * (W / 2 + 0.006 * s), Hh * 0.45, -D * 0.04], [0.018 * s, 0.066 * s, 0.046 * s], skin, 'minor', { r: 0.006 * s }));
  box(B.neck, [0, y.shoulderTop + 0.012 * s, -0.01], [W * 0.42, 0.05 * s, D * 0.42], skin, 'minor');

  // ---------------------------------------------------------------- the torso: the chest to the waist, the hips below
  // (every top hangs to the crotch line on the sheets, so the hips' block wears the top too; a dress its skirt)
  const lowY0 = y.hipY - 0.006 * H, lowY1 = y.waistY + 0.012 * s;
  const lowC = top.kind === 'dress' && !staff ? (skirt ?? top.color) : body;
  const lowTaper: [number, number] = [1, Math.min(1.12, y.twaist / y.thip + 0.03)];
  if (top.kind === 'dress' && !staff) {
    // the bodice to a square neckline, skin above it; an hourglass: the bust, a narrow waist, round wide hips
    const nY = uTop - 0.075 * H;
    box(B.chest, [0, (uBot + nY) / 2, 0], [tw, nY - uBot, td], top.color, 'major', { taperX: [y.twaist / tw, 1] });
    box(B.chest, [0, (nY + uTop) / 2 - 0.004, -0.004], [tw * 0.98, uTop - nY + 0.008, td * 0.96], skin, 'major');
    const bust = L.build.torso.bust ?? 0;
    // the bust and the round hips as soft masses (the sheet's hourglass)
    if (bust) blobOn(B.chest, [0, nY - 0.045 * H, td / 2 - 0.035 + bust * H], [tw * 0.94, 0.1 * H, 0.1], top.color, 'major', { e: 0.7 });
    box(B.hips, [0, (lowY0 + lowY1) / 2, 0], [y.thip * 0.9, lowY1 - lowY0, td * 0.96], lowC, 'major', { taperX: lowTaper, r: 0.045 });
    blobOn(B.hips, [0, lowY0 + 0.075 * H, -0.01], [y.thip * 1.12, 0.19 * H, td * 1.35], lowC, 'major', { e: 0.62 });
  } else {
    box(B.chest, [0, (uBot + uTop) / 2, 0], [tw, uTop - uBot, td], body, 'major', { taperX: [y.twaist / tw, 1] });
    const bust = L.build.torso.bust ?? 0;
    if (bust) box(B.chest, [0, uTop - 0.1 * H, td / 2 - 0.03 + bust * H], [tw * 0.72, 0.07 * H, 0.06], body, 'major');
    box(B.hips, [0, (lowY0 + lowY1) / 2, 0], [Math.max(y.thip, y.twaist), lowY1 - lowY0, td * 0.98], lowC, 'major', { taperX: lowTaper });
  }
  if (L.build.torso.belly && !staff) box(B.spine, [0, y.waistY - 0.01 * H, fz - 0.05 + L.build.torso.belly * H], [y.twaist * 0.84, 0.11 * H, 0.1], body, 'major');

  // ---------------------------------------------------------------- the front: openings, collars, pockets, buttons
  const panelY0 = lowY0 + 0.004, panelY1 = uTop - 0.004;
  /** an open front from the collar to the hem: the top showing in a band down the middle (on the chest and the hips) */
  const openFront = (inner: number, frac: number, edge: number | null, edgeW = 0.012 * H) => {
    const w = tw * frac;
    box(B.chest, [0, (uBot + panelY1) / 2, fz + 0.002], [w, panelY1 - uBot, 0.008], inner, 'minor', { r: 0.003 });
    box(B.hips, [0, (panelY0 + lowY1) / 2, fz + 0.003], [w, lowY1 - panelY0, 0.008], inner, 'minor', { r: 0.003 });
    if (edge != null) side2((sd) => {
      box(B.chest, [sd * (w / 2 + edgeW / 2 - 0.002), (uBot + panelY1) / 2, fz + 0.005], [edgeW, panelY1 - uBot, 0.012], edge, 'minor', { r: 0.004 });
      box(B.hips, [sd * (w / 2 + edgeW / 2 - 0.002), (panelY0 + lowY1) / 2, fz + 0.006], [edgeW, lowY1 - panelY0, 0.012], edge, 'minor', { r: 0.004 });
    });
  };
  /** a V opening from the shoulders' line to `vBot`, `vw` wide at the top; lapels along it, notched (or peaked) */
  const vFront = (inner: number, vBot: number, vw: number, lapel: number | null, peak = false) => {
    const h = uTop - vBot;
    box(B.chest, [0, vBot + h / 2, fz + 0.002], [vw, h, 0.008], inner, 'minor', { r: 0.002, taperX: [0.06, 1] });
    if (lapel != null) {
      const th = Math.atan2(vw / 2, h), L2 = Math.hypot(vw / 2, h), lw = 0.03 * H;
      side2((sd) => {
        const mx = sd * vw / 4, my = vBot + h / 2, ox = Math.cos(th) * lw / 2, oy = -Math.sin(th) * lw / 2;
        box(B.chest, [mx + sd * ox, my + oy, fz + 0.007], [lw, L2 + 0.02, 0.012], lapel, 'minor', { q: qz(-sd * th), r: 0.005 });
        // the notch: a step out near the top; a peak lapel's point instead runs up and out toward the shoulder
        if (peak) box(B.chest, [sd * (vw / 2 + 0.03 * H), uTop - 0.045 * H, fz + 0.008], [0.05 * H, 0.018 * H, 0.012], lapel, 'minor', { q: qz(sd * 0.6), r: 0.004 });
        else box(B.chest, [sd * (vw / 2 + 0.03 * H), uTop - 0.03 * H, fz + 0.006], [0.03 * H, 0.022 * H, 0.01], lapel, 'tiny', { q: qz(sd * 0.45), r: 0.004 });
      });
    }
  };
  const collarBand = (color: number, h = 0.016 * H) => box(B.chest, [0, uTop + 0.004, -0.004], [W * 0.5, h, D * 0.5], color, 'minor', { r: 0.008 });
  const btn = (bone: number, x: number, yy: number, color: number, z = fz + 0.01) => box(bone, [x, yy, z], [0.011 * H, 0.011 * H, 0.008], color, 'tiny', { r: 0.004 });
  const shirtCollar = (color: number, spread: number) => {
    box(B.chest, [0, uTop + 0.01, -td * 0.18], [W * 0.56, 0.02 * H, 0.05], color, 'minor', { r: 0.008 });
    side2((sd) => box(B.chest, [sd * spread, uTop - 0.016 * H, fz + 0.01], [0.042 * H, 0.034 * H, 0.012], shade(color, 0.96), 'minor', { q: qz(sd * 0.62), r: 0.006 }));
  };

  if (outer?.kind === 'overshirt') {
    openFront(top.color, 0.3, outer.color);
    shirtCollar(outer.color, tw * 0.17);
    const pk = (sd: 1 | -1) => {
      const px = sd * tw * 0.3, py = uTop - 0.085 * H;
      box(B.chest, [px, py, fz + 0.005], [0.048 * H, 0.05 * H, 0.008], outer.color, 'tiny', { r: 0.004 });
      box(B.chest, [px, py + 0.024 * H, fz + 0.01], [0.052 * H, 0.016 * H, 0.012], shade(outer.color, 0.9), 'minor', { r: 0.004 });
      if (outer.buttons != null) btn(B.chest, px, py + 0.022 * H, outer.buttons, fz + 0.017);
    };
    if (outer.pockets === 'chest2') side2(pk); else if (outer.pockets === 'chest1') pk(1);
    if (outer.buttons != null) {
      const bx = -(tw * 0.15 + 0.006 * H);
      for (let k = 0; k < 3; k++) btn(B.chest, bx, uTop - 0.05 * H - k * 0.07 * H, outer.buttons, fz + 0.012);
      btn(B.hips, bx, lowY1 - 0.04 * H, outer.buttons, fz + 0.013);
    }
  } else if (outer?.kind === 'suit' || outer?.kind === 'blazer') {
    const suit = outer.kind === 'suit', dbl = suit && !!outer.double;
    // (double-breasted: the front closed to a short V at the chest; single-breasted: open to the one button at the waist)
    const vBot = dbl ? uTop - 0.12 * H : y.waistY + (suit ? 0.015 : 0.0) * H, vw = tw * (suit ? 0.42 : 0.44);
    vFront(top.color, vBot, vw, shade(outer.color, suit ? 1.2 : 1.08), dbl);
    if (suit) {
      // the white shirt open at the collar: a V of skin at its top, the collar's points either side
      box(B.chest, [0, uTop - 0.025 * H, fz + 0.006], [0.045 * H, 0.05 * H, 0.006], skin, 'minor', { r: 0.002, taperX: [0.05, 1] });
      side2((sd) => box(B.chest, [sd * 0.03 * H, uTop - 0.008 * H, fz + 0.01], [0.026 * H, 0.03 * H, 0.01], top.color, 'minor', { q: qz(sd * 0.5), r: 0.004 }));
      if (top.buttons != null) btn(B.chest, 0, vBot + 0.04 * H, top.buttons, fz + 0.008);
      if (acc.pocketSquare != null) box(B.chest, [tw * 0.27, uTop - 0.075 * H, fz + 0.008], [0.032 * H, 0.016 * H, 0.012], acc.pocketSquare, 'tiny', { r: 0.004 });
      box(B.chest, [tw * 0.27, uTop - 0.084 * H, fz + 0.004], [0.042 * H, 0.007 * H, 0.008], shade(outer.color, 0.8), 'tiny', { r: 0.002 });
    }
    if (dbl) {
      // double-breasted, buttoned (Chad from 2026-12-21): six buttons in two columns of three below the V, a little
      // bigger than a shirt's so the two columns read from across a room; the overlapping front's edge from the V's
      // point out past the right-hand column and straight down his right side to the hem
      const bx = tw * 0.16, bs = 0.013 * H, bc = outer.buttons ?? shade(outer.color, 0.7);
      // (kept at the far level too, as plain blocks: past 8 m on a phone the gold dots are what says double-breasted)
      for (const sd of [1, -1] as const) for (let k = 0; k < 3; k++) box(B.chest, [sd * bx, vBot - 0.022 * H - k * 0.05 * H, fz + 0.009], [bs, bs, 0.008], bc, lod === 2 ? 'minor' : 'tiny', { r: 0.004, rough: 0.35 });
      const ex = -(bx + 0.022 * H), ey = vBot - 0.03 * H, ew = 0.004 * H, edge = shade(outer.color, 0.85);
      box(B.chest, [ex / 2, (vBot + ey) / 2, fz + 0.004], [Math.hypot(ex, ey - vBot), ew, 0.008], edge, 'minor', { q: qz(Math.atan2(ey - vBot, ex)), r: 0.002 });
      box(B.chest, [ex, (uBot + ey) / 2, fz + 0.004], [ew, ey - uBot, 0.008], edge, 'minor', { r: 0.002 });
      box(B.hips, [ex, (panelY0 + lowY1) / 2, fz + 0.002], [ew, lowY1 - panelY0, 0.008], edge, 'minor', { r: 0.002 });
    } else if (outer.buttons != null) btn(B.chest, 0, vBot - 0.012 * H, outer.buttons);
    if (outer.pockets === 'hips') side2((sd) => box(B.hips, [sd * y.thip * 0.28, lowY1 - 0.03 * H, fz + 0.01], [0.06 * H, 0.014 * H, 0.012], shade(outer.color, 0.86), 'tiny', { r: 0.004 }));
  } else if (outer?.kind === 'bomber') {
    const zipped = L.pieces?.top && L.pieces.top !== 'black_crown_bomber';
    if (zipped) {
      box(B.chest, [0,(uTop+uBot)/2,fz+0.015], [0.011*H,uTop-uBot,0.01], outer.zip ?? outer.color, 'minor');
      box(B.hips, [0,(lowY0+lowY1)/2,fz+0.018], [0.011*H,lowY1-lowY0,0.01], outer.zip ?? outer.color, 'minor');
    } else openFront(top.color, 0.3, outer.zip ?? outer.color, 0.008 * H);
    // the tank's scoop neck: skin at the top of the opening
    if (!L.pieces?.top) box(B.chest, [0, uTop - 0.018 * H, fz + 0.006], [tw * 0.24, 0.036 * H, 0.008], skin, 'minor', { r: 0.01 });
    // the ribbed hem at the crotch line and the collar; welt pockets low on the fronts
    const rib = outer.rib ?? outer.color;
    box(B.hips, [0, lowY0 + 0.014 * H, 0], [Math.max(y.thip, y.twaist) + 0.014, 0.028 * H, td + 0.014], rib, 'minor', { r: 0.008 });
    if (!zipped) box(B.hips, [0, lowY0 + 0.014 * H, fz + 0.012], [tw * 0.3, 0.028 * H, 0.006], top.color, 'tiny', { r: 0.002 });
    collarBand(rib, 0.022 * H);
    side2((sd) => box(B.hips, [sd * tw * 0.32, lowY1 - 0.02 * H, fz + 0.006], [0.012 * H, 0.05 * H, 0.008], shade(outer.color, 0.7), 'tiny', { q: qz(sd * 0.2), r: 0.003 }));
  } else if (outer?.kind === 'shrug') {
    // the faux-fur shrug: across the upper back and over the shoulders as one soft mass
    box(B.chest, [0, uTop - 0.045 * H, -fz - 0.02], [tw + 0.07, 0.1 * H, 0.06], outer.color, 'major', { r: 0.03 });
    box(B.chest, [0, uTop + 0.006, -0.02], [tw + 0.04, 0.03 * H, td * 0.8], outer.color, 'major', { r: 0.022 });
  } else if (top.kind === 'henley') {
    collarBand(top.color);
    box(B.chest, [0, uTop - 0.04 * H, fz + 0.003], [0.026 * H, 0.075 * H, 0.008], shade(top.color, 0.93), 'minor', { r: 0.003 });
    if (top.buttons != null) for (let k = 0; k < 3; k++) btn(B.chest, 0, uTop - 0.016 * H - k * 0.022 * H, top.buttons, fz + 0.009);
  } else if (top.kind === 'tee') collarBand(top.color);

  if (acc.chain != null && lod < 2 && L.pieces?.top !== 'black_crown_bomber' && L.pieces?.top !== 'muse_ivory_jacket') {
    // a thin chain round the neck, hanging in a U on the chest
    const R = 0.05 * H, g = new THREE.TorusGeometry(R, 0.0042, lod === 0 ? 4 : 3, lod === 0 ? 20 : 10, Math.PI);
    M.geo(B.chest, g, new THREE.Matrix4().makeRotationZ(Math.PI).setPosition(0, uTop + 0.004, fz + 0.007), acc.chain, 0.35);
  }

  // ---------------------------------------------------------------- the arms
  const armW = y.arm, armD = y.armD, wrist = y.upper + y.fore;
  const shrug = outer?.kind === 'shrug';
  const sleeve = outer && !shrug ? outer.sleeve : shrug ? 'upper' : top.sleeve === 'long' ? 'long' : top.sleeve === 'short' ? 'short' : 'none';
  const sleeveC = outer ? outer.color : top.sleeve === 'none' ? skin : top.color;
  const puffy = outer?.kind === 'bomber' ? 0.012 * H : 0;
  side2((sd) => {
    const arm = sd === 1 ? B.armL : B.armR, fore = sd === 1 ? B.foreL : B.foreR, hand = sd === 1 ? B.handL : B.handR, fing = sd === 1 ? B.fingL : B.fingR, thumb = sd === 1 ? B.thumbL : B.thumbR;
    // (a diamond watch on this wrist: a long sleeve and its cuff ride up off it, as they do; the bare wrist shows under it)
    const gems = acc.watch?.diamonds && (acc.watch.side === 'L') === (sd === 1) ? acc.watch : null, up = gems && lod < 2 && sleeve === 'long' ? 0.036 * H : 0;
    if (shrug) {
      // the fur: a big soft puff over the shoulder and the upper arm
      const q = qz(sd * a), mid = (y.upper * 0.82 - 0.045 * H) / 2, off = new THREE.Vector3(0.008 * sd, -mid, 0).applyQuaternion(q);
      blobOn(arm, [sd * y.armX + off.x, y.pivY + off.y + 0.012 * H, off.z], [armW * 2.15, y.upper * 0.9 + 0.07 * H, armD * 2.0], sleeveC, 'major', { q, e: 0.7 });
      armBox(sd, arm, y.upper * 0.5, y.upper + 0.004, armW * 0.97, armD * 0.97, skin, 'major');
    } else {
      // the shoulder block, a little wider than the arm
      armBox(sd, arm, -0.035 * H, 0.04 * H, armW + 0.012 + puffy, armD + 0.012 + puffy, sleeveC, 'major');
      if (sleeve === 'long') {
        armBox(sd, arm, 0.02 * H, y.upper + 0.004, armW + puffy, armD + puffy, sleeveC, 'major');
        armBox(sd, fore, y.upper - 0.004, wrist - up, armW * 0.95 + puffy, armD * 0.95 + puffy, sleeveC, 'major');
      } else {
        const cut = y.upper * (sleeve === 'shortRolled' ? 0.66 : sleeve === 'short' ? 0.55 : 0);
        if (cut > 0) armBox(sd, arm, 0.02 * H, cut, armW + 0.004, armD + 0.004, sleeveC, 'major');
        if (sleeve === 'shortRolled') armBox(sd, arm, cut - 0.008 * H, cut + 0.016 * H, armW + 0.018, armD + 0.018, shade(sleeveC, 0.95), 'minor', { r: 0.009 });
        else if (sleeve === 'short') armBox(sd, arm, cut - 0.012 * H, cut + 0.003, armW + 0.012, armD + 0.012, sleeveC, 'minor', { r: 0.007 });
        armBox(sd, arm, Math.max(0.02 * H, cut - 0.01), y.upper + 0.004, armW * 0.97, armD * 0.97, skin, 'major');
        armBox(sd, fore, y.upper - 0.004, wrist, armW * 0.93, armD * 0.93, skin, 'major');
      }
    }
    // the cuffs: a shirt's under a suit's sleeve, a bomber's ribbing
    if (outer?.cuff != null) armBox(sd, fore, wrist - 0.006 * H - up, wrist + 0.01 * H - up, armW * 0.88, armD * 0.88, outer.cuff, 'minor', { r: 0.005 });
    if (outer?.kind === 'bomber') armBox(sd, fore, wrist - 0.024 * H - up, wrist - up, armW * 0.95 + puffy - 0.002, armD * 0.95 + puffy - 0.002, outer.rib ?? outer.color, 'minor', { r: 0.008 });
    // the hand: a block palm, the fingers curled forward as a block below it, a thumb block at the front
    const glove = L.gloves ?? skin;
    armBox(sd, hand, wrist - 0.004, wrist + y.hand * 0.56, armW * 0.84, armD * 0.95, glove, 'major', { r: armW * 0.18 });
    armBox(sd, fing, wrist + y.hand * 0.5, wrist + y.hand, armW * 0.8, armD * 0.8, glove, 'minor', { r: armW * 0.2, dz: armD * 0.08 });
    armBox(sd, thumb, wrist + y.hand * 0.06, wrist + y.hand * 0.5, armW * 0.38, 0.03 * s, glove, 'minor', { dz: armD * 0.47 + 0.013 * s, dx: -armW * 0.12, r: 0.009 });
    if (gems) {
      const hw = (sleeve === 'long' ? 0.42 : 0.468) * armW + 0.002, hd = 0.476 * armD + 0.002, q = qz(sd * a), t0 = wrist - 0.004 * H;
      if (up) armBox(sd, fore, wrist - up + 0.002 * H, wrist + 0.004, armW * 0.83, armD * 0.85, glove, 'tiny', { r: armW * 0.1 });
      // (far away: one icy band, just under the white cuff)
      if (lod === 2) armBox(sd, fore, wrist + 0.005 * H, wrist + 0.026 * H, armW * 0.88 + 0.02, armD * 0.95 + 0.02, 0xb4cbe6, 'minor', { rough: 0.15 });
      else {
        const o = new THREE.Vector3(0, -t0, 0).applyQuaternion(q), n = new THREE.Vector3(sd, 0, 0).applyQuaternion(q), v = (p: THREE.Vector3): V3 => [p.x, p.y, p.z];
        diamondWatch(M, fore, { o: [sd * y.armX + o.x, y.pivY + o.y, 0], a: v(new THREE.Vector3(0, -1, 0).applyQuaternion(q)), n: v(n), t: [0, 0, 1] }, { hn: hw, ht: hd, r: 0.0255 * H, band: 0.024 * H, thick: 0.005 * H }, lod === 0 ? NEAR : ROOM, gems.band, gems.face);
      }
    } else if (acc.watch && (acc.watch.side === 'L') === (sd === 1)) {
      armBox(sd, fore, wrist - 0.026 * H, wrist - 0.008 * H, armW * 0.93 + 0.012, armD * 0.93 + 0.012, acc.watch.band, 'tiny', { r: 0.005, rough: 0.35 });
      armBox(sd, fore, wrist - 0.028 * H, wrist - 0.006 * H, 0.01, 0.02 * H, acc.watch.face, 'tiny', { dx: armW * 0.47 + 0.008, r: 0.003, rough: 0.3 });
    }
    if (acc.bangle && (acc.bangle.side === 'L') === (sd === 1)) armBox(sd, fore, wrist - 0.022 * H, wrist - 0.008 * H, armW * 0.93 + 0.014, armD * 0.93 + 0.014, acc.bangle.color, 'tiny', { r: 0.005, rough: 0.35 });
    if (acc.rings != null) armBox(sd, fing, wrist + y.hand * 0.62, wrist + y.hand * 0.62 + 0.008 * H, armW * 0.8 + 0.008, armD * 0.8 + 0.008, acc.rings, 'tiny', { r: 0.004, rough: 0.35, dz: armD * 0.08 });
  });

  // ---------------------------------------------------------------- the legs and shoes
  const legW = y.leg, legD = y.legD;
  side2((sd) => {
    const thigh = sd === 1 ? B.thighL : B.thighR, shin = sd === 1 ? B.shinL : B.shinR, foot = sd === 1 ? B.footL : B.footR;
    const tTop = y.hipY + 0.02 * H;
    if (bottom && bottom.kind !== 'shorts') {
      legBox(sd, thigh, y.kneeY - 0.002, tTop, legW, legD, bottom.color, 'major');
      legBox(sd, shin, y.ankleY - 0.006, y.kneeY + 0.002, legW * 0.98, legD * 0.98, bottom.color, 'major');
      if (bottom.kind === 'cargo') {
        // a side pocket on the outside of each thigh, with a flap
        const py = (y.hipY + y.kneeY) / 2 - 0.01 * H;
        legBox(sd, thigh, py - 0.04 * H, py + 0.02 * H, 0.016, legD * 0.6, shade(bottom.color, 0.97), 'tiny', { dx: legW / 2 + 0.006, r: 0.004 });
        legBox(sd, thigh, py + 0.01 * H, py + 0.028 * H, 0.022, legD * 0.64, shade(bottom.color, 0.88), 'tiny', { dx: legW / 2 + 0.009, r: 0.004 });
      }
    } else {
      // shorts or a skirt to above the knee, skin below
      const hem = bottom ? y.kneeY + 0.05 * H : y.kneeY + 0.075 * H, c = bottom ? bottom.color : skirt ?? skin;
      legBox(sd, thigh, hem, tTop, legW + (bottom ? 0.004 : 0.006), legD + (bottom ? 0.004 : 0.006), c, 'major');
      legBox(sd, thigh, y.kneeY - 0.002, hem + 0.01, legW * 0.94, legD * 0.94, skin, 'major');
      if (bottom?.turnUp) legBox(sd, thigh, hem - 0.004, hem + 0.022 * H, legW + 0.016, legD + 0.016, shade(bottom.color, 0.93), 'minor', { r: 0.008 });
      legBox(sd, shin, y.ankleY - 0.006, y.kneeY + 0.002, legW * 0.9, legD * 0.9, skin, 'major');
    }
    // the shoe on the foot bone
    const sk = shoes.kind, zc = y.footLen / 2 - legD / 2 - 0.01 * s, fw = legW + 0.012;
    if (sk === 'slides') {
      box(foot, [sd * y.legX, y.soleH / 2, zc], [legW + 0.012, y.soleH, y.footLen], shoes.sole, 'minor', { r: 0.006 });
      box(foot, [sd * y.legX, y.soleH + 0.013 * H, zc - 0.005], [legW * 0.88, 0.028 * H, y.footLen * 0.94], skin, 'minor');
      box(foot, [sd * y.legX, y.soleH + 0.018 * H, zc + y.footLen * 0.1], [legW + 0.018, 0.02 * H, y.footLen * 0.38], shoes.color, 'minor', { r: 0.008 });
    } else if (sk === 'stilettos' || sk === 'blockHeels') {
      // the foot pitched toe-down on its heel, the top of the foot showing; a slim spike or a block heel under the back
      const piv: V3 = [sd * y.legX, 0, zc + y.footLen / 2], q = qx(y.pitch), stil = sk === 'stilettos';
      box(foot, [sd * y.legX, 0.018 * H, zc], [legW * (stil ? 0.8 : 0.9), 0.032 * H, y.footLen], shoes.color, 'minor', { q, pivot: piv, r: 0.01 });
      box(foot, [sd * y.legX, 0.038 * H, zc - y.footLen * 0.1], [legW * (stil ? 0.72 : 0.82), 0.02 * H, y.footLen * 0.5], skin, 'minor', { q, pivot: piv, r: 0.008 });
      box(foot, [sd * y.legX, 0.032 * H, zc - y.footLen * 0.34], [legW * (stil ? 0.8 : 0.9), 0.035 * H, y.footLen * 0.3], shoes.color, 'minor', { q, pivot: piv, r: 0.01 });
      const hw = stil ? 0.011 * H : legW * 0.6, hd = stil ? 0.012 * H : 0.03 * H;
      box(foot, [sd * y.legX, y.heel / 2 + 0.006, zc - y.footLen / 2 + hd / 2 + 0.008], [hw, y.heel + 0.012, hd], shoes.color, 'minor', { r: 0.003 });
    } else {
      const chunky = sk === 'chunky', ox = sk === 'oxfords';
      box(foot, [sd * y.legX, y.soleH / 2, zc + 0.004], [fw + (chunky ? 0.016 : 0.006), y.soleH, y.footLen + 0.01], shoes.sole, 'minor', { r: chunky ? 0.012 : 0.005 });
      const upH = y.ankleY - y.soleH + 0.01, toeH = (ox ? 0.028 : chunky ? 0.034 : 0.032) * H;
      box(foot, [sd * y.legX, y.soleH + upH / 2, zc - y.footLen * 0.2], [fw + (chunky ? 0.008 : 0), upH, y.footLen * 0.6], shoes.color, 'minor', { r: 0.014 });
      box(foot, [sd * y.legX, y.soleH + toeH / 2, zc + y.footLen * 0.22], [fw - (ox ? 0.006 : 0) + (chunky ? 0.008 : 0), toeH, y.footLen * 0.56], shoes.color, 'minor', { r: ox ? 0.018 : 0.014 });
      if (shoes.laces != null) for (let k = 0; k < 3; k++) box(foot, [sd * y.legX, y.soleH + toeH + 0.002, zc + y.footLen * 0.02 + k * 0.018 * H], [legW * 0.5, 0.006, 0.01], shoes.laces, 'tiny', { r: 0.003 });
    }
  });

  // ---------------------------------------------------------------- hair (head bone; long hair's length on the chest)
  // The sheets' hair is sculpted in soft rounded masses: here every piece is a fully rounded block (a clump)
  const hc = L.hair.color, hl = shade(hc, 1.12);
  const clump = (c: V3, size: V3, color = hc, o: { q?: THREE.Quaternion; e?: number; kind?: Kind } = {}) => blobOn(B.head, [c[0], y.headBase + c[1], c[2]], size, color, o.kind ?? 'major', o);
  const onChest = (c: V3, size: V3, color = hc, o: { q?: THREE.Quaternion; e?: number; kind?: Kind } = {}) => blobOn(B.chest, c, size, color, o.kind ?? 'major', o);
  /** the short styles' base: a mass over the crown rising `vol` above the head, the back to the nape, the sides over
   *  the temples down `sideDown` of the head's height */
  const crown = (t: number, vol: number, sideDown: number, sideDepth = 0.78) => {
    clump([0, Hh + vol / 2 - 0.03 * s, -0.01], [W + 2 * t, vol + 0.06 * s, D + 1.6 * t]);
    clump([0, Hh * 0.55, -D / 2 - t * 0.35], [W + 1.6 * t, Hh * 0.95, t * 2.2]);
    side2((sd) => clump([sd * (W / 2 + t * 0.45), Hh * (1 - sideDown / 2), -D / 2 + (D * sideDepth) / 2 - 0.01], [t * 1.9, Hh * sideDown, D * sideDepth]));
  };
  switch (L.hair.style) {
    case 'kate': {
      const t = 0.042 * s;
      // (the sides run down to the jaw over the ears: shorter round sides read as ear muffs)
      crown(t, 0.13 * s, 0.9, 0.84);
      side2((sd) => clump([sd * (W / 2 + t * 0.7), Hh * 0.16, -D * 0.12], [t * 1.8, Hh * 0.36, D * 0.5], sd === 1 ? hl : hc, { kind: 'minor' }));
      // the fringe swept across the forehead from her right, lower on her left, and a lock down past her left temple
      clump([W * 0.08, Hh - 0.025 * s, D / 2 + 0.006], [W * 0.98, 0.11 * s, 0.075 * s], hc, { q: qz(-0.2) });
      clump([W / 2 - 0.006, Hh * 0.58, D / 2 - 0.02], [0.075 * s, Hh * 0.55, 0.07 * s], hc, { q: qz(0.08), kind: 'minor' });
      clump([-W * 0.18, Hh + 0.075 * s, D * 0.12], [W * 0.62, 0.07 * s, D * 0.62], hl, { q: qz(-0.18), kind: 'minor' });
      // the low ponytail from the nape, out and down, with its navy tie
      clump([0, Hh * 0.14, -D / 2 - t - 0.035 * s], [0.12 * s, 0.1 * s, 0.09 * s], hc, { kind: 'minor' });
      clump([0, -0.11 * s, -D / 2 - t - 0.06 * s], [0.16 * s, 0.3 * s, 0.13 * s], hc, { q: qx(0.16), kind: 'minor' });
      clump([0, -0.25 * s, -D / 2 - t - 0.035 * s], [0.1 * s, 0.1 * s, 0.085 * s], hl, { q: qx(0.3), kind: 'minor' });
      head([0, Hh * 0.24, -D / 2 - t - 0.02 * s], [0.08 * s, 0.03 * s, 0.075 * s], L.hair.tie ?? hc, 'minor', { r: 0.012 });
      break;
    }
    case 'chad': {
      const t = 0.042 * s;
      crown(t, 0.17 * s, 0.52);
      // full, swept back and wavy: a raised front, wave clumps running back over the crown
      clump([0, Hh + 0.07 * s, D / 2 - 0.035 * s], [W * 0.98, 0.14 * s, 0.16 * s], hl, { q: qx(-0.3) });
      for (let k = 0; k < 3; k++) clump([(k - 1) * W * 0.3, Hh + 0.12 * s, -D * 0.12 + (k === 1 ? 0.02 : 0)], [W * 0.4, 0.08 * s, D * 0.72], k === 1 ? hc : hl, { q: qx(0.18), kind: 'minor' });
      side2((sd) => clump([sd * W * 0.36, Hh + 0.04 * s, D * 0.28], [W * 0.32, 0.09 * s, D * 0.34], hc, { q: qz(sd * 0.3), kind: 'minor' }));
      break;
    }
    case 'gent': {
      // (Chad from 2026-12-21, second take the same evening) slicked and side-parted, sculpted as one shell of locks: hair.ts
      slickHair(M, B.head, { W, Hh, D, r: headR, base: y.headBase, s }, lod, { hair: hc, sheen: L.hair.sheen ?? hl, scalp: shade(skin, 0.54) });
      break;
    }
    case 'bald': {
      // the beard round the jaw in 3D (its front is the decal): the sides from the ear down, under the chin
      const bc = L.hair.beard ?? hc;
      side2((sd) => head([sd * (W / 2 + 0.004), Hh * 0.2, D * 0.22], [0.014, Hh * 0.42, D * 0.56], bc, 'minor', { r: 0.006 }));
      head([0, -0.006, D * 0.2], [W * 0.94, 0.018, D * 0.6], bc, 'minor', { r: 0.006 });
      break;
    }
    case 'chadaline':
    case 'leila': {
      const big = L.hair.style === 'chadaline', t = (big ? 0.09 : 0.072) * s;
      crown(t, (big ? 0.14 : 0.11) * s, 1.0, 0.7);
      if (big) side2((sd) => clump([sd * W * 0.26, Hh - 0.01, D / 2 + 0.004], [W * 0.6, 0.09 * s, 0.07 * s], hc, { q: qz(-sd * 0.34) }));
      else {
        clump([W * 0.12, Hh - 0.018, D / 2 + 0.004], [W * 0.86, 0.085 * s, 0.065 * s], hc, { q: qz(-0.16) });
        clump([-W * 0.4, Hh - 0.05, D / 2 - 0.006], [W * 0.22, 0.11 * s, 0.06 * s], hc, { q: qz(0.32), kind: 'minor' });
      }
      // the curtains either side of the face, past the jaw
      side2((sd) => clump([sd * (W / 2 + t * 0.85), Hh * 0.34, -D * 0.24], [t * 2.4, Hh * 1.2, D * 0.62]));
      // the length over the shoulders and down the back (on the chest, so it doesn't swing through the body)
      const yTop = y.headBase + 0.05, len = (big ? 0.31 : 0.26) * H, bw = W + 2 * t + (big ? 0.12 : 0.06);
      onChest([0, yTop - len / 2, -td / 2 - t * 1.2], [bw, len, t * 2.6]);
      side2((sd) => {
        const fl = (big ? 0.17 : 0.14) * H;
        onChest([sd * (W / 2 + t * 0.6), y.headBase - fl / 2 + 0.03, -td * 0.05], [t * 2.6, fl, td * 0.75]);
        // the waves: rounded blocks stepped out and in down the length, lighter on the out-steps
        const n = big ? 4 : 3;
        // (each step a little further out: the sheets' long hair flares wider than the head toward the shoulders)
        for (let k = 0; k < n; k++) onChest([sd * (W / 2 + t * 0.6 + k * 0.016 * s + (k % 2 ? 0.025 : -0.004)), y.headBase - 0.01 - k * fl / n, -td * 0.05], [t * 2.6 + k * 0.012 * s, fl / n * 1.1, td * 0.7], k % 2 ? hl : hc, { kind: 'curl' });
        for (let k = 0; k < n; k++) onChest([sd * bw * 0.25 + sd * (k % 2 ? 0.016 : -0.012), yTop - len * (k + 0.5) / n, -td / 2 - t * 2.4], [bw * 0.48, len / n, t * 1.2], k % 2 ? hl : hc, { kind: 'curl' });
        // over the shoulders in front (the sheets' fronts: the waves fall forward onto the chest, Leila's to the bust,
        // Chadaline's over the shrug's top); stepped out and in like the sides
        const fLen = (big ? 0.07 : 0.1) * H, fd = 0.055 * s, fx = W / 2 - 0.012 * s;
        onChest([sd * fx, y.headBase + 0.02 - fLen / 2, fz + fd / 2 - 0.014], [0.11 * s, fLen + 0.04, fd], hc);
        onChest([sd * (fx + 0.022 * s), y.headBase - fLen - 0.012 * H, fz + fd / 2 - 0.016], [0.12 * s, 0.05 * H, fd * 0.9], hl, { kind: 'curl' });
        // the curtain's lower wave out past the jaw: the silhouette widening toward the shoulders
        clump([sd * (W / 2 + t * 1.5), Hh * 0.02, -D * 0.2], [t * 2.4, Hh * 0.5, D * 0.6], hl, { kind: 'curl' });
      });
      break;
    }
    case 'jas': {
      const t = 0.032 * s;
      crown(t, 0.06 * s, 0.66, 0.88);
      clump([0, Hh - 0.012, D / 2 - 0.004], [W * 0.98, 0.05 * s, 0.04 * s], hc, { kind: 'minor' });
      // strands framing the face, down past the jaw
      side2((sd) => head([sd * (W / 2 - 0.016 * s), Hh * 0.45, D / 2 + 0.012], [0.04 * s, Hh * 0.98, 0.032 * s], hc, 'minor', { q: qz(sd * 0.04), r: 0.014 }));
      // the high ponytail: its tie at the crown, the tail up and back, then down the back past the shoulders
      head([0, Hh + 0.07 * s, -D * 0.2], [0.1 * s, 0.065 * s, 0.1 * s], L.hair.tie ?? hc, 'minor', { r: 0.024 });
      clump([0, Hh + 0.12 * s, -D * 0.42], [0.13 * s, 0.15 * s, 0.15 * s], hc, { q: qx(-0.55) });
      clump([0, Hh * 0.42, -D / 2 - 0.1 * s], [0.12 * s, Hh * 1.2, 0.11 * s], hc, { q: qx(0.08) });
      clump([0, -Hh * 0.24, -D / 2 - 0.085 * s], [0.1 * s, Hh * 0.42, 0.09 * s], hl, { q: qx(0.22), kind: 'minor' });
      break;
    }
    case 'danny': {
      const t = 0.046 * s;
      crown(t, 0.15 * s, 0.52);
      // thick, swept up and to one side: the front lifted and swept to his left
      clump([-W * 0.04, Hh + 0.075 * s, D * 0.26], [W * 0.96, 0.12 * s, D * 0.52], hl, { q: new THREE.Quaternion().multiplyQuaternions(qz(-0.12), qx(-0.3)) });
      clump([W * 0.22, Hh + 0.02 * s, D / 2 - 0.01], [W * 0.62, 0.08 * s, 0.07 * s], hc, { q: qz(-0.24), kind: 'minor' });
      break;
    }
    case 'mateo': {
      // tight curls as chunky blocks round the sides and the back under the cap
      const cs = 0.06 * s;
      if (lod < 2) {
        for (const sd of [1, -1] as const) for (let k = 0; k < 5; k++) for (let r = 0; r < 3; r++) {
          const z = -D / 2 + 0.03 + k * 0.066 * s + (r % 2 ? 0.033 * s : 0);
          if (z > D * (r === 2 ? -0.05 : 0.18)) continue;
          head([sd * (W / 2 + 0.02), Hh * (0.7 - r * 0.15), z], [cs, cs, cs], (k + r) % 2 ? shade(hc, 1.22) : hc, 'curl', { r: cs * 0.36 });
        }
        for (let k = 0; k < 8; k++) for (let r = 0; r < 4; r++) {
          const x = -W / 2 + 0.028 + k * 0.064 * s + (r % 2 ? 0.032 * s : 0);
          if (x > W / 2 - 0.015) continue;
          head([x, Hh * (0.72 - r * 0.15), -D / 2 - 0.02], [cs, cs, cs], (k + r) % 2 ? shade(hc, 1.22) : hc, 'curl', { r: cs * 0.36 });
        }
      } else head([0, Hh * 0.5, -0.016], [W + 0.045, Hh * 0.5, D * 0.95], hc, 'major');
      break;
    }
  }

  // ---------------------------------------------------------------- head accessories
  if (acc.cap) {
    // the cap: a crown over the top, a flat grey brim, our own block letters "OC" on the front
    const cw = W + 0.035 * s, cd = D + 0.035 * s, cy0 = Hh * 0.7, ch = Hh * 0.42;
    head([0, cy0 + ch / 2, -0.004], [cw, ch, cd], acc.cap.crown, 'major', { r: 0.05 * s });
    head([0, cy0 + 0.008, D / 2 + 0.065 * s], [W * 0.86, 0.018, 0.15 * s], acc.cap.brim, 'minor', { q: qx(0.08), r: 0.008 });
    const zf = cd / 2 - 0.004 + 0.005, ly = cy0 + ch * 0.55, bt = 0.012 * s, lh = 0.05 * s, ox = -0.032 * s, cx2 = 0.03 * s;
    const bar = (x: number, yy: number, w: number, h: number) => head([x, yy, zf], [w, h, 0.008], acc.cap!.mark, 'tiny', { r: 0.002 });
    bar(ox - 0.018 * s, ly, bt, lh); bar(ox + 0.018 * s, ly, bt, lh); bar(ox, ly + lh / 2 - bt / 2, 0.048 * s, bt); bar(ox, ly - lh / 2 + bt / 2, 0.048 * s, bt);
    bar(cx2 - 0.018 * s, ly, bt, lh); bar(cx2 + 0.004 * s, ly + lh / 2 - bt / 2, 0.04 * s, bt); bar(cx2 + 0.004 * s, ly - lh / 2 + bt / 2, 0.04 * s, bt);
  }
  if (acc.sunglassesUp != null) {
    // pushed up on top of the head: the lenses at the front edge, tipped back; the arms along the top
    const c = acc.sunglassesUp, q = qx(-1.15);
    side2((sd) => head([sd * 0.07 * s, Hh + 0.012, D / 2 - 0.04 * s], [0.1 * s, 0.06 * s, 0.014], c, 'minor', { q, r: 0.01, rough: 0.2 }));
    head([0, Hh + 0.018, D / 2 - 0.02 * s], [0.06 * s, 0.014, 0.014], c, 'tiny', { r: 0.004 });
    side2((sd) => head([sd * W * 0.4, Hh + 0.006, -0.02], [0.012, 0.012, D * 0.68], c, 'tiny', { r: 0.004 }));
  }
  if (acc.sunglasses) {
    // (Chad from 2026-12-21) worn sunglasses, placed on the decal's own eyes (faces.ts eyesOn: the eye's middle across
    // and up the head's front; the other eye mirrors it) and sized to the head, so they cover both eyes at every size:
    // a thin frame round each dark lens, a bridge, a light streak across each lens, and the arms from the frame's ends
    // round the head's corners and back to the ears. At the far level one dark bar across both eyes
    const g = acc.sunglasses, e = eyesOn(L.id, Hh / W);
    const ex = Math.abs(e.x) * W, ey = e.y * Hh, lw = SUN_LENS[0] * W, lh = SUN_LENS[1] * Hh, zf = D / 2, fr = 0.006 * s;
    if (lod === 2) head([0, ey, zf + 0.005], [2 * ex + lw + 2 * fr, lh + 2 * fr, 0.01], g.lens, 'minor', { r: 0.004, rough: 0.2 });
    else {
      // (the arms lie on the head: from the frame's end round the head's rounded corner, 2 mm off the skin, and back and a
      // little down to rest on top of the ear, over the hair at the temple, which is thinner than they are)
      const rc = headR, off = 0.0018 + ARM_T / 2, hy = 0.0042 * s, ay = ey + lh * 0.25, yEar = Hh * 0.45 + 0.033 * s + hy, zEar = -D * 0.04 - 0.012 * s, hx = ex + lw / 2 + fr;
      const turn = (deg: number): [number, number, number, number] => [W / 2 - rc + (rc + off) * Math.sin(deg * DEG), D / 2 - rc + (rc + off) * Math.cos(deg * DEG), Math.sin(deg * DEG), Math.cos(deg * DEG)];
      const path = [[hx - 0.003, zf + 0.0015, 0.35, 0.94], ...(lod === 0 ? [48, 62, 76, 90] : [56, 90]).map(turn), [W / 2 + off, zEar, 1, 0]];
      const fc = new THREE.Color(g.frame);
      side2((sd) => {
        const cx = sd * ex;
        head([cx, ey, zf + 0.003], [lw + 2 * fr, lh + 2 * fr, 0.006], g.frame, 'minor', { r: 0.006, rough: 0.3 });
        head([cx, ey, zf + 0.007], [lw, lh, 0.006], g.lens, 'minor', { r: 0.008, rough: 0.12 });
        head([cx - lw * 0.12, ey + lh * 0.14, zf + 0.0105], [lw * 0.5, 0.009 * s, 0.002], g.glint, 'tiny', { q: qz(0.5), r: 0.001, rough: 0.1 });
        const ring = ([x, z, nx, nz]: number[]): V3[] => {
          const yy = y.headBase + ay + ((yEar - ay) * (zf - z)) / (zf - zEar), at = (a: number, b: number): V3 => [sd * (x + (nx * a * ARM_T) / 2), yy + b * hy, z + (nz * a * ARM_T) / 2];
          return [at(1, 1), at(1, -1), at(-1, -1), at(-1, 1)];
        };
        const rings = path.map(ring), pt = (p: V3) => ({ p, c: fc, rough: 0.3 });
        M.sheet(B.head, [0, 1, 2, 3, 0].map((k) => rings.map((r) => pt(r[k]))), { creases: [1, 2, 3], flip: sd === 1 });
        const e = rings[rings.length - 1];                                   // (the arm's end, over the ear)
        M.sheet(B.head, [[pt(e[0]), pt(e[1])], [pt(e[3]), pt(e[2])]], { flip: sd === 1 });
      });
      head([0, ey + lh * 0.25, zf + 0.004], [2 * (ex - lw / 2) + 0.01, 0.01 * s, 0.006], g.frame, 'minor', { r: 0.003, rough: 0.3 });
    }
  }
  if (acc.glassesArms != null && lod < 2) {
    // the frame is on Danny's decal; its arms run back along the head to the ears, so the glasses read from the side
    const e = eyesOn(L.id, Hh / W), ey = e.y * Hh + 0.02 * s;
    side2((sd) => head([sd * (W / 2 + 0.004), ey, D / 2 - D * 0.3], [0.008, 0.008, D * 0.6], acc.glassesArms!, 'tiny', { r: 0.002, rough: 0.3 }));
  }
  if (acc.studs != null) side2((sd) => head([sd * (W / 2 + 0.016 * s), Hh * 0.36, -D * 0.04], [0.008, 0.012, 0.012], acc.studs!, 'tiny', { r: 0.004, rough: 0.3 }));
  if (acc.hoops != null && lod < 2) {
    side2((sd) => {
      const g = new THREE.TorusGeometry(0.026 * s, 0.006, lod === 0 ? 5 : 3, lod === 0 ? 16 : 8);
      M.geo(B.head, g, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(sd * (W / 2 + 0.014 * s), y.headBase + Hh * 0.27, D * 0.16), acc.hoops!, 0.35);
    });
  }
  details(M,L,y,lod,fz,a,bag);
  return M;
}
