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
import { faceRect, WHITE_UV, eyesOn, mouthOn } from './faces';
import { shapedBody, wristHand } from './shape';
import type { HandsId } from './real-hands';
import { sculptedHead, HEAD_PX, HEAD_SHARE, lipsAt } from './sculpt';
import { slickHair } from './hair';
import { cutStone, diamondWatch, NEAR, ROOM } from './watch';
import { longHair } from './long-hair';
import { farGlasses, SUN_LENS, sunglasses } from './shades';
import { dinnerJacket, scoop } from './tailor';

const DEG = Math.PI / 180;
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
  /** how this one stands, if not as everybody does (Chad's own skeleton, spec.ts `frame`) */
  stance?: Stance;
}
/** a stance of one's own (people/anim.ts): the arms hang `hang` degrees out from straight down (everybody: 7 and more with weight and muscle), the upper arm
 *  `fwd` forward (4), the elbow bent `bend` (12); `knees` 1: standing still the legs are straight (everybody's stop 0.4 % short of their length, which puts
 *  the knee some 3 cm forward: nothing on a block leg, a bent knee in a trouser leg) */
export interface Stance { hang: number; fwd: number; bend: number; knees: number; /** how much more the seated forearm bends, degrees */ sit?: number }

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
  // (a skeleton of his own goes with the sculpted figure: spec.ts `frame`)
  const own = L.sculpt ? b.frame : undefined;
  return {
    s, H, W, Hh, D, tw: t.w * k, twaist: t.waist * k, thip, td: t.d * k, arm: b.arm * k, armD: b.arm * k * 1.05, leg, legD: Math.min(t.d * k * 0.92, leg * 1.05),
    ankleY, kneeY, hipY, waistY: 0.5 * H, shoulderTop, headBase,
    legX: thip / 2 - leg / 2, armX: (t.w * k) / 2 + (b.arm * k) / 2 + 0.004, pivY: shoulderTop - 0.035 * H,
    upper: (own?.upper ?? 0.15) * H, fore: (own?.fore ?? 0.13) * H, hand: 0.1 * H, thigh, shin, footLen, heel, pitch, soleH,
    ...(own ? { stance: own.stance } : null),
  };
}

const mirror = (p: V3): V3 => [-p[0], p[1], p[2]];
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/** the skeleton's joints and the people builder's Rig fields the animator and the venues read */
export function blockyRig(L: Look | { id: 'luna' }, y: Layout): Rig {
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
    // Rigid shoe edges differ from the flexing foot's ball. Shape.ts places
    // the polished shoe separately. Luna has a custom tilting heel solver.
    soleBack: L.id === 'luna' ? undefined : y.stance ? .096*y.H/1.88 : y.legD*.5 + .01*s + .001,
    soleFront: L.id === 'luna' ? undefined : y.stance ? .216*y.H/1.88 : y.footLen - y.legD*.5 - .01*s + .009,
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
/** the middle of the lips, on the face's front */
export function mouthPoint(L: Look, y: Layout): V3 {
  if (L.sculpt) { const u = (HEAD_SHARE * y.H) / HEAD_PX, at = lipsAt(); return [0, y.headBase + at[0] * u, at[1] * u]; }
  return [0, y.headBase + mouthOn(L.id, y.Hh / y.W) * y.Hh, y.D / 2];
}

/** Chad in his own suit: the shaped body (shape.ts), not blocks */
export const inSuit = (L: Look) => !!L.sculpt && L.outer?.kind === 'suit' && !!L.outer.double && L.bottom?.kind === 'trousers' && L.shoes.kind === 'oxfords' && !L.gloves;
/** how much bigger his sculpted hands are on his other outfits, whose sleeves are blocks */
export const HAND_GROW = 1.24;

/** one level of detail of a figure (`hands`: where its own fingers' bones begin, for the sculpted hands; null: a guest's, a staff member's, the crowd's block hands) */
export function buildFigure(L: Look, y: Layout, lod: 0 | 1 | 2, uni: Uniform | null, bag = false, hands: ((sd: number) => number) | null = null): MeshBuild {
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
  const acc = staff ? { ...L.acc, chain: undefined, sunglassesUp: undefined, pocketSquare: undefined, diamondStuds: undefined, watch: L.acc.watch?.diamonds ? undefined : L.acc.watch } : L.acc;
  const body = outer && outer.kind !== 'shrug' ? outer.color : top.color;
  const tw = y.tw, td = y.td, uTop = y.shoulderTop, uBot = y.waistY - 0.01;
  // (the front's details sit in front of a bust, if there is one)
  const fz = td / 2 + (!L.pieces?.top && L.top.kind !== 'dress' && L.build.torso.bust ? L.build.torso.bust * H + 0.002 : 0);
  // (black cloth is cut with a lighter tone along its bevels, and has a little sheen: spec.ts `edge`, `rough`)
  const cloth: BoxOpts = outer?.edge !== undefined ? { edge: outer.edge, rough: outer.rough } : {}, slacks: BoxOpts = bottom?.edge !== undefined ? { edge: bottom.edge, rough: bottom.rough } : {}, polish: BoxOpts = shoes.edge !== undefined ? { edge: shoes.edge, rough: shoes.rough } : {};

  // ---------------------------------------------------------------- the head, with its face decal; ears
  if (L.sculpt) sculptedHead(M, { head: B.head, neck: B.neck, base: y.headBase, u: (HEAD_SHARE * H) / HEAD_PX }, lod, { skin, hair: L.hair.color, sheen: L.hair.sheen ?? L.hair.color, frame: acc.sunglasses?.frame ?? 0x0b0b0c, lens: acc.sunglasses?.lens ?? 0x0f1115, pin: acc.sunglasses?.pin ?? 0xccd4de, metal: acc.diamondStuds ?? 0xccd4de });
  else {
  head([0, Hh / 2, 0], [W, Hh, D], skin, 'head', { r: headR, decal: { rect: faceRect(L.id), x: [-W / 2, W / 2], y: [-Hh / 2, Hh / 2] } });
  side2((sd) => head([sd * (W / 2 + 0.006 * s), Hh * 0.45, -D * 0.04], [0.018 * s, 0.066 * s, 0.046 * s], skin, 'minor', { r: 0.006 * s }));
  box(B.neck, [0, y.shoulderTop + 0.012 * s, -0.01], [W * 0.42, 0.05 * s, D * 0.42], skin, 'minor');
  }

  if (hands && outer?.kind === 'suit' && bottom && inSuit(L)) {
    // (Chad in his own suit: a shaped body under the sculpted head, on the same skeleton; shape.ts)
    shapedBody(M, { H, a, armX: y.armX, pivY: y.pivY, upper: y.upper, fore: y.fore, hand: y.hand, legX: y.legX, hipY: y.hipY, kneeY: y.kneeY, ankleY: y.ankleY, headBase: y.headBase, footLen: y.footLen }, lod,
      { cloth: outer.color, satin: outer.satin ?? outer.color, edge: outer.edge ?? outer.color, shirt: top.color, skin, buttons: outer.buttons ?? 0xc3c9d2, shoe: shoes.color, square: acc.pocketSquare, cuff: outer.cuff ?? top.color, rough: outer.rough ?? 0.6, watch: acc.watch?.diamonds ? acc.watch : undefined, hands });
    details(M,L,y,lod,a,bag,!!hands);
    return M;
  }

  // ---------------------------------------------------------------- the torso: the chest to the waist, the hips below
  // (every top hangs to the crotch line on the sheets, so the hips' block wears the top too; a dress its skirt)
  const lowY0 = y.hipY - 0.006 * H, lowY1 = y.waistY + 0.012 * s;
  const sport = top.kind === 'sport' && !outer;
  const lowC = top.kind === 'dress' && !staff ? (skirt ?? top.color) : sport ? bottom?.color ?? body : body;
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
  } else if (sport) {
    // the body, and over it the top: from the bust to a hem just above the waistband, wide straps on over the shoulders, a
    // scooped neck between them front and back (skin laid over it: tailor.ts scoop), a soft bust with a seam under it. Then the leggings' hips and waistband
    const hem = uBot + 0.024 * H, k = (yy: number) => (y.twaist + ((tw - y.twaist) * (yy - uBot)) / (uTop - uBot)) / tw, bind = shade(top.color, 0.76), g = 0.007;
    box(B.chest, [0, (uBot + uTop) / 2 - 0.004, 0], [tw, uTop - uBot - 0.008, td], skin, 'major', { taperX: [y.twaist / tw, 1] });
    const pit = uTop - 0.082 * H, sw = 0.205 * H;
    box(B.chest, [0, (hem + pit) / 2, 0], [tw * k(pit) + g, pit - hem, td + g], top.color, 'major', { taperX: [k(hem) / k(pit), 1], r: 0.018, rough: 0.6 });
    box(B.chest, [0, (pit - 0.08 + uTop + g / 2) / 2, 0], [sw, uTop + g / 2 - pit + 0.08, td + g], top.color, 'major', { taperX: [1.12, 1], r: Math.min(tw, uTop - uBot, td) * 0.175, rough: 0.6 });
    const bust = L.build.torso.bust ?? 0;
    if (bust) blobOn(B.chest, [0, uTop - 0.112 * H, td / 2 - 0.034 + bust * H], [tw * 0.88, 0.11 * H, 0.09], top.color, 'major', { e: 0.55 });
    for (const [yy, h, o] of [[hem + 0.007 * H, 0.014 * H, 0.012], [uTop - 0.172 * H, 0.004 * H, 0.0095]]) box(B.chest, [0, yy, 0], [tw * k(yy) + o, h, td + o], bind, 'tiny', { r: 0.004, rough: 0.6 });
    scoop(M, { chest: B.chest, hips: B.hips, w: tw + g, d: td + g, r: Math.min(tw, uTop - uBot, td) * 0.175, top: uTop + g / 2, bot: uBot, hip0: lowY0, hip1: lowY1, hipZ: td * 0.49, H, sharp: lod === 2 }, skin, bind, lod);
    const hw = Math.max(y.thip, y.twaist);
    box(B.hips, [0, (lowY0 + lowY1) / 2, 0], [hw, lowY1 - lowY0, td * 0.98], lowC, 'major', { taperX: lowTaper, rough: 0.6 });
    if (bottom?.kind === 'leggings') box(B.hips, [0, lowY1 - 0.017 * H, 0], [hw * lowTaper[1] + 0.006, 0.034 * H, td * 0.98 + 0.008], shade(bottom.color, 0.84), 'minor', { r: 0.008, rough: 0.6 });
  } else {
    box(B.chest, [0, (uBot + uTop) / 2, 0], [tw, uTop - uBot, td], body, 'major', { taperX: [y.twaist / tw, 1], ...cloth });
    const bust = L.build.torso.bust ?? 0;
    if (bust && !L.pieces?.top) box(B.chest, [0, uTop - 0.1 * H, td / 2 - 0.03 + bust * H], [tw * 0.72, 0.07 * H, 0.06], body, 'major');
    box(B.hips, [0, (lowY0 + lowY1) / 2, 0], [Math.max(y.thip, y.twaist), lowY1 - lowY0, td * 0.98], lowC, 'major', { taperX: lowTaper, ...cloth });
  }
  if (L.build.torso.belly && !staff && !L.pieces?.top) box(B.spine, [0, y.waistY - 0.01 * H, fz - 0.05 + L.build.torso.belly * H], [y.twaist * 0.84, 0.11 * H, 0.1], body, 'major');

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
  /** a V opening from the shoulders' line to `vBot`, `vw` wide at the top; notched lapels along it */
  const vFront = (inner: number, vBot: number, vw: number, lapel: number | null) => {
    const h = uTop - vBot;
    box(B.chest, [0, vBot + h / 2, fz + 0.002], [vw, h, 0.008], inner, 'minor', { r: 0.002, taperX: [0.06, 1] });
    if (lapel != null) {
      const th = Math.atan2(vw / 2, h), L2 = Math.hypot(vw / 2, h), lw = 0.03 * H;
      side2((sd) => {
        const mx = sd * vw / 4, my = vBot + h / 2, ox = Math.cos(th) * lw / 2, oy = -Math.sin(th) * lw / 2;
        box(B.chest, [mx + sd * ox, my + oy, fz + 0.007], [lw, L2 + 0.02, 0.012], lapel, 'minor', { q: qz(-sd * th), r: 0.005 });
        // the notch: a step out near the top
        box(B.chest, [sd * (vw / 2 + 0.03 * H), uTop - 0.03 * H, fz + 0.006], [0.03 * H, 0.022 * H, 0.01], lapel, 'tiny', { q: qz(sd * 0.45), r: 0.004 });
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
    const suit = outer.kind === 'suit';
    if (suit && outer.double) {
      // double-breasted (Chad from 2026-12-21; black, with satin lapels, from that evening): tailor.ts
      dinnerJacket(M, { chest: B.chest, hips: B.hips, w: tw, d: td, r: Math.min(tw, uTop - uBot, td) * 0.175, top: uTop, bot: uBot, hip0: panelY0, hip1: lowY1, hipZ: td * 0.49, H, sharp: lod === 2 }, lod,
        { cloth: outer.color, satin: outer.satin ?? shade(outer.color, 1.2), edge: outer.edge ?? shade(outer.color, 1.5), shirt: top.color, skin, buttons: outer.buttons ?? shade(outer.color, 0.7), shirtButton: top.buttons, square: acc.pocketSquare });
    } else {
      // (single-breasted: open to the one button at the waist)
      const vBot = y.waistY + (suit ? 0.015 : 0.0) * H, vw = tw * (suit ? 0.42 : 0.44);
      vFront(top.color, vBot, vw, shade(outer.color, suit ? 1.2 : 1.08));
      if (suit) {
        // the white shirt open at the collar: a V of skin at its top, the collar's points either side
        box(B.chest, [0, uTop - 0.025 * H, fz + 0.006], [0.045 * H, 0.05 * H, 0.006], skin, 'minor', { r: 0.002, taperX: [0.05, 1] });
        side2((sd) => box(B.chest, [sd * 0.03 * H, uTop - 0.008 * H, fz + 0.01], [0.026 * H, 0.03 * H, 0.01], top.color, 'minor', { q: qz(sd * 0.5), r: 0.004 }));
        if (top.buttons != null) btn(B.chest, 0, vBot + 0.04 * H, top.buttons, fz + 0.008);
        if (acc.pocketSquare != null) box(B.chest, [tw * 0.27, uTop - 0.075 * H, fz + 0.008], [0.032 * H, 0.016 * H, 0.012], acc.pocketSquare, 'tiny', { r: 0.004 });
        box(B.chest, [tw * 0.27, uTop - 0.084 * H, fz + 0.004], [0.042 * H, 0.007 * H, 0.008], shade(outer.color, 0.8), 'tiny', { r: 0.002 });
      }
      if (outer.buttons != null) btn(B.chest, 0, vBot - 0.012 * H, outer.buttons);
    }
    if (outer.pockets === 'hips') side2((sd) => box(B.hips, [sd * y.thip * 0.28, lowY1 - 0.03 * H, fz + (cloth.edge ? 0.004 : 0.01)], [0.06 * H, 0.014 * H, 0.012], cloth.edge ? outer.color : shade(outer.color, 0.86), 'tiny', { r: 0.004, ...cloth }));
  } else if (outer?.kind === 'bomber') {
    openFront(top.color, 0.3, outer.zip ?? outer.color, 0.008 * H);
    // the tank's scoop neck: skin at the top of the opening
    box(B.chest, [0, uTop - 0.018 * H, fz + 0.006], [tw * 0.24, 0.036 * H, 0.008], skin, 'minor', { r: 0.01 });
    // the ribbed hem at the crotch line and the collar; welt pockets low on the fronts
    const rib = outer.rib ?? outer.color;
    box(B.hips, [0, lowY0 + 0.014 * H, 0], [Math.max(y.thip, y.twaist) + 0.014, 0.028 * H, td + 0.014], rib, 'minor', { r: 0.008 });
    box(B.hips, [0, lowY0 + 0.014 * H, fz + 0.012], [tw * 0.3, 0.028 * H, 0.006], top.color, 'tiny', { r: 0.002 });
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
  } else if (top.kind === 'tee' && !L.pieces?.top) collarBand(top.color);

  if (acc.chain != null && lod < 2 && !L.pieces?.top) {
    // a thin chain round the neck, hanging in a U on the chest
    const R = 0.05 * H, g = new THREE.TorusGeometry(R, 0.0042, lod === 0 ? 4 : 3, lod === 0 ? 20 : 10, Math.PI);
    M.geo(B.chest, g, new THREE.Matrix4().makeRotationZ(Math.PI).setPosition(0, uTop + 0.004, fz + 0.007), acc.chain, 0.35);
  }

  // ---------------------------------------------------------------- the arms
  const armW = y.arm, armD = y.armD, wrist = y.upper + y.fore;
  const shrug = outer?.kind === 'shrug';
  const sleeve = outer && !shrug ? outer.sleeve : shrug ? 'upper' : top.sleeve === 'long' ? 'long' : top.sleeve === 'short' ? 'short' : 'none';
  const sleeveC = outer ? outer.color : top.sleeve === 'none' ? skin : top.color;
  /** the sculpted hands: [from, to) of each, and how much shorter the sleeve over it is worn, so the wrist, a watch or a glove's strap shows */
  const hand0: [number, number][] = [], tuck: [number, 1 | -1, number][] = [];
  const puffy = (outer?.kind === 'bomber' ? 0.012 : outer?.puff ?? 0) * H;
  side2((sd) => {
    const arm = sd === 1 ? B.armL : B.armR, fore = sd === 1 ? B.foreL : B.foreR, hand = sd === 1 ? B.handL : B.handR, fing = sd === 1 ? B.fingL : B.fingR, thumb = sd === 1 ? B.thumbL : B.thumbR;
    // (a diamond watch on this wrist: a long sleeve and its cuff ride up off it, as they do; the bare wrist shows under it)
    const gems = acc.watch?.diamonds && (acc.watch.side === 'L') === (sd === 1) ? acc.watch : null, up = gems && lod < 2 && sleeve === 'long' && !hands ? 0.036 * H : 0;
    if (shrug) {
      // the fur: a big soft puff over the shoulder and the upper arm
      const q = qz(sd * a), mid = (y.upper * 0.82 - 0.045 * H) / 2, off = new THREE.Vector3(0.008 * sd, -mid, 0).applyQuaternion(q);
      blobOn(arm, [sd * y.armX + off.x, y.pivY + off.y + 0.012 * H, off.z], [armW * 2.15, y.upper * 0.9 + 0.07 * H, armD * 2.0], sleeveC, 'major', { q, e: 0.7 });
      armBox(sd, arm, y.upper * 0.5, y.upper + 0.004, armW * 0.97, armD * 0.97, skin, 'major');
    } else {
      // the shoulder block, a little wider than the arm
      armBox(sd, arm, -0.035 * H, 0.04 * H, armW + 0.012 + puffy, armD + 0.012 + puffy, sleeveC, 'major', cloth);
      if (sleeve === 'long') {
        armBox(sd, arm, 0.02 * H, y.upper + 0.004, armW + puffy, armD + puffy, sleeveC, 'major', cloth);
        armBox(sd, fore, y.upper - 0.004, wrist - up, armW * 0.95 + puffy, armD * 0.95 + puffy, sleeveC, 'major', cloth);
      } else {
        const cut = y.upper * (sleeve === 'shortRolled' ? 0.66 : sleeve === 'short' ? 0.55 : 0);
        if (cut > 0) armBox(sd, arm, 0.02 * H, cut, armW + 0.004, armD + 0.004, sleeveC, 'major');
        if (sleeve === 'shortRolled') armBox(sd, arm, cut - 0.008 * H, cut + 0.016 * H, armW + 0.018, armD + 0.018, shade(sleeveC, 0.95), 'minor', { r: 0.009 });
        else if (sleeve === 'short') armBox(sd, arm, cut - 0.012 * H, cut + 0.003, armW + 0.012, armD + 0.012, sleeveC, 'minor', { r: 0.007 });
        armBox(sd, arm, Math.max(0.02 * H, cut - 0.01), y.upper + 0.004, armW * 0.97, armD * 0.97, skin, 'major');
        if (!hands) armBox(sd, fore, y.upper - 0.004, wrist, armW * 0.93, armD * 0.93, skin, 'major');
      }
    }
    // the cuffs: a shirt's under a suit's sleeve, a bomber's ribbing
    if (outer?.cuff != null) armBox(sd, fore, wrist - 0.006 * H - up, wrist + 0.01 * H - up, armW * 0.88, armD * 0.88, outer.cuff, 'minor', { r: 0.005 });
    if (outer?.kind === 'bomber' || outer?.kind === 'coat' && outer.rib != null) armBox(sd, fore, wrist - 0.024 * H - up, wrist - up - 0.0018 /* (inside the sleeve: it ends before it, never in one plane with it) */, armW * 0.95 + puffy - 0.002, armD * 0.95 + puffy - 0.002, outer.rib ?? outer.color, 'minor', { r: 0.008 });
    // the hand: a block palm, the fingers curled forward as a block below it, a thumb block at the front
    if (hands) { // (the sculpted hand, a size up for these sleeves, on a wrist that comes out of the cuff or down from the bare block arm)
      const his = !!L.sculpt, bare = sleeve !== 'long', v0 = M.verts, mine = <T extends { side: 'L' | 'R' }>(w?: T) => (w && (w.side === 'L') === (sd === 1) ? w : null), on = his ? { gems } : { watch: mine(acc.watch), fit: mine(acc.fitBand), bangle: mine(acc.bangle)?.color }, worn = on.watch || on.fit || on.bangle != null; if (!bare) tuck.push([v0, sd, gems ? 0.68 : worn ? 0.7 : 0.84]);
      wristHand(M, his ? 'chad' : (L.id as HandsId), { H, a, armX: y.armX, pivY: y.pivY, upper: y.upper, fore: y.fore }, sd, lod, { from: bare ? y.upper - 0.004 : y.upper + y.fore * 0.5, grow: his ? HAND_GROW : 1, round: !his || !/high_tide_coat|black_crown_bomber/.test((L as { pieces?: { top?: string } }).pieces?.top ?? ''), skin, glove: L.gloves, trim: L.gloves == null ? undefined : (L as { pieces?: { gloves?: string } }).pieces?.gloves === 'santa_ana_gloves' ? 'santa' : 'race', block: bare ? { a: armW * 0.465, b: armD * 0.465 } : undefined, on, hands }); hand0.push([v0, M.verts]);
      return;
    }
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
    if (acc.fitBand && (acc.fitBand.side === 'L') === (sd === 1)) {
      armBox(sd, fore, wrist - 0.022 * H, wrist - 0.01 * H, armW * 0.93 + 0.008, armD * 0.93 + 0.008, acc.fitBand.band, 'minor', { r: 0.004, rough: 0.5 });
      armBox(sd, fore, wrist - 0.0235 * H, wrist - 0.0085 * H, 0.006, 0.024 * H, acc.fitBand.band, 'tiny', { dx: armW * 0.465 + 0.005, r: 0.0025, rough: 0.2 });
      armBox(sd, fore, wrist - 0.021 * H, wrist - 0.011 * H, 0.002, 0.018 * H, acc.fitBand.face, 'tiny', { dx: armW * 0.465 + 0.0085, r: 0.0008, rough: 0.15 });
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
      legBox(sd, thigh, y.kneeY - 0.002, tTop, legW, legD, bottom.color, 'major', slacks);
      legBox(sd, shin, y.ankleY - 0.006, y.kneeY + 0.002, legW * 0.98, legD * 0.98, bottom.color, 'major', slacks);
      if (bottom.kind === 'leggings') {
        // the slim stripe down the outside, over the knee without a break, and a cuff's seam at the ankle
        if (bottom.stripe !== undefined) { legBox(sd, thigh, y.kneeY + 0.001, y.hipY + 0.006 * H, 0.004, 0.017 * H, bottom.stripe, 'minor', { dx: legW / 2 + 0.0006, r: 0.0015, rough: 0.55 }); legBox(sd, shin, y.ankleY + 0.012 * H, y.kneeY + 0.001, 0.004, 0.017 * H, bottom.stripe, 'minor', { dx: legW * 0.49 + 0.0014, r: 0.0015, rough: 0.55 }); }
        legBox(sd, shin, y.ankleY + 0.002, y.ankleY + 0.012 * H, legW * 0.98 + 0.005, legD * 0.98 + 0.005, shade(bottom.color, 0.84), 'tiny', { r: 0.004 });
      } else if (bottom.stripe !== undefined) for (const [bone, y0, y1, k] of [[thigh, y.kneeY - 0.002, tTop, 1], [shin, y.ankleY - 0.006, y.kneeY + 0.002, 0.98]]) {
        // the dress trousers' satin stripe down the outside, and the crease pressed down the front: a shallow ridge, its
        // light a soft band (a thin line of it broke into dots across a room)
        if (lod === 2) continue;
        const r0 = Math.min(legW * k, legD * k, y1 - y0) * 0.175, a0 = y0 + r0 * 0.8, a1 = y1 - r0 * 0.8, xc = sd * y.legX, xo = xc + sd * ((legW * k) / 2 + 0.0012), zf = (legD * k) / 2 + 0.0008, hw = (legW * k) / 2 - r0, w = 0.0062 * H;
        M.facet(bone, [[xo, a0, -w], [xo, a0, w], [xo, a1, w], [xo, a1, -w]], [xc, a0, 0], new THREE.Color(bottom.stripe), 0.36);
        const dull = new THREE.Color(bottom.color), lit = dull.clone().lerp(new THREE.Color(bottom.edge ?? bottom.color), 0.62), col = (dx: number, z: number, c: THREE.Color) => [a0, a1].map((yy) => ({ p: [xc + dx, yy, z] as V3, c, rough: bottom.rough ?? 0.68 }));
        M.sheet(bone, [col(-hw, zf, dull), col(0, zf + 0.009, lit), col(hw, zf, dull)], { creases: [1], flip: true });
      }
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
      box(foot, [sd * y.legX, y.soleH + upH / 2, zc - y.footLen * 0.2], [fw + (chunky ? 0.008 : 0), upH, y.footLen * 0.6], shoes.color, 'minor', { r: 0.014, ...polish });
      box(foot, [sd * y.legX, y.soleH + toeH / 2, zc + y.footLen * 0.22], [fw - (ox ? 0.006 : 0) + (chunky ? 0.008 : 0), toeH, y.footLen * 0.56], shoes.color, 'minor', { r: ox ? 0.018 : 0.014, ...polish });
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
  if (!L.sculpt) switch (L.hair.style) {
    case 'long': {
      longHair(M, { head: B.head, chest: B.chest }, { W, Hh, D, r: headR, base: y.headBase, s, H, front: fz + (outer ? 0.012 : 0), back: td / 2 + (outer ? 0.012 : 0), top: uTop }, lod, { color: hc, root: L.hair.root ?? shade(hc, 0.72), tip: L.hair.tip ?? hl, sheen: L.hair.sheen ?? hl, scalp: shade(skin, 0.72) });
      break;
    }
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
  if (acc.sunglasses && !L.sculpt) {
    // (Chad from 2026-12-21) worn sunglasses, placed on the decal's own eyes (faces.ts eyesOn: the eye's middle across
    // and up the head's front; the other eye mirrors it) and sized to the head, so they cover both eyes at every size
    // (shades.ts: a thick black frame from that evening; at the far level two dark lenses, a bridge and the temples)
    const g = acc.sunglasses, e = eyesOn(L.id, Hh / W), ex = Math.abs(e.x) * W, ey = e.y * Hh, a2 = (SUN_LENS[0] * W) / 2, b2 = (SUN_LENS[1] * Hh) / 2;
    if (lod === 2) farGlasses(M, B.head, { W, Hh, D, r: headR, base: y.headBase, s, ex, ey, a: a2, b: b2, earTop: Hh * 0.45 + 0.033 * s, earZ: -D * 0.04 }, g);
    else sunglasses(M, B.head, { W, Hh, D, r: headR, base: y.headBase, s, ex, ey, a: a2, b: b2, earTop: Hh * 0.45 + 0.033 * s, earZ: -D * 0.04 }, lod, g);
  }
  if (acc.glassesArms != null && lod < 2) {
    // the frame is on Danny's decal; its arms run back along the head to the ears, so the glasses read from the side
    const e = eyesOn(L.id, Hh / W), ey = e.y * Hh + 0.02 * s;
    side2((sd) => head([sd * (W / 2 + 0.004), ey, D / 2 - D * 0.3], [0.008, 0.008, D * 0.6], acc.glassesArms!, 'tiny', { r: 0.002, rough: 0.3 }));
  }
  if (acc.diamondStuds && !L.sculpt) side2((sd) => {
    // (Chad from 2026-12-21) a cut stone in each ear, the watch's own cut (watch.ts), on the lobe and turned a little to the
    // front, so that both show from ahead as well as from the side
    const n = 0.6, up: V3 = [sd * Math.cos(n), 0, Math.sin(n)], along: V3 = [-sd * Math.sin(n), 0, Math.cos(n)], r = 0.0106 * s, c: V3 = [sd * (W / 2 + 0.0156 * s), y.headBase + Hh * 0.45 - 0.018 * s, -D * 0.04 + 0.0125 * s];
    const at = (k: number, t: number): V3 => [c[0] + up[0] * k, c[1] + up[1] * k, c[2] + up[2] * k].map((v, i) => v + along[i] * t) as V3;
    if (lod === 2) { const q = r * 0.95, a0 = at(0.004 * s, -q), a1 = at(0.004 * s, q); M.facet(B.head, [[a0[0], a0[1] - q, a0[2]], [a1[0], a1[1] - q, a1[2]], [a1[0], a1[1] + q, a1[2]], [a0[0], a0[1] + q, a0[2]]], [0, c[1], c[2]], new THREE.Color(1.5, 1.62, 1.8), 0.1); return; }
    const n0 = lod === 0 ? 8 : 6, ring = (k: number, h: number): V3[] => Array.from({ length: n0 }, (_, i) => { const q = (i / n0) * Math.PI * 2, p = at(h, Math.cos(q) * k); return [p[0], p[1] + Math.sin(q) * k, p[2]]; });
    // (its setting: a low white-metal cup out of the ear)
    const r0 = ring(r * 0.8, -0.002 * s), r1 = ring(r * 1.1, 0.0022 * s), metal = new THREE.Color(acc.diamondStuds);
    for (let i = 0; i < n0; i++) { const j = (i + 1) % n0; M.facet(B.head, [r0[i], r0[j], r1[j], r1[i]], c, metal.clone().multiplyScalar(i % 2 ? 0.55 : 0.95), 0.2); }
    cutStone(M, B.head, at(0.0022 * s, 0), up, along, r, n0, sd > 0 ? 2 : 5, false, lod === 0 ? 2 : 1);
  });
  if (acc.studs != null) side2((sd) => head([sd * (W / 2 + 0.016 * s), Hh * 0.36, -D * 0.04], [0.008, 0.012, 0.012], acc.studs!, 'tiny', { r: 0.004, rough: 0.3 }));
  if (acc.hoops != null && lod < 2) {
    side2((sd) => {
      const g = new THREE.TorusGeometry(0.026 * s, 0.006, lod === 0 ? 5 : 3, lod === 0 ? 16 : 8);
      M.geo(B.head, g, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(sd * (W / 2 + 0.014 * s), y.headBase + Hh * 0.27, D * 0.16), acc.hoops!, 0.35);
    });
  }
  details(M,L,y,lod,a,bag,!!hands);
  for (const [, sd, f] of tuck) {
    const el = y.upper, sn = Math.sin(a) * sd, cs = -Math.cos(a), hold = sd === 1 ? [B.foreL, B.handL] : [B.foreR, B.handR];
    for (let v = 0; v < M.verts; v++) { if (!hold.includes(M.bone[v]) || hand0.some(([p, q]) => v >= p && v < q)) continue; const t = (M.pos[v * 3] - sd * y.armX) * sn + (M.pos[v * 3 + 1] - y.pivY) * cs, d = t > el ? (t - el) * (f - 1) : 0; M.pos[v * 3] += sn * d; M.pos[v * 3 + 1] += cs * d; M.bone[v] = hold[0]; }
  }
  for (const [p, q] of hand0) for (let v = p; v < q; v++) M.cloth[v * 2] = 0;
  return M;
}
