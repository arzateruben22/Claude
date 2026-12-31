// The guests' faces (owner's brief, 2026-12-21: "enough different eyes, brows, mouths, freckles, beards and make-up from
// the face atlas (or a second small one) that neighbours don't share a face; every face must have the blink, talk and
// heart rows. The atlas may not grow past 2048 x 2048"). A second, small sheet, drawn here in code in the style of the
// owner's printed decals: slab brows, rounded eyes with a heavy upper lid, a big dark iris and a white light, a hint of a
// nose, a smile. It holds parts, not faces: a brow, a pair of eyes, a nose and mouth, what's under it (a beard,
// freckles) and what's over it (glasses), and the shader lays the five over the person's own skin on the head's front.
//   - 9 brows x 27 eyes x 18 mouths x 12 unders x 8 glasses, in any hair colour on any skin: the brows, the beards and the
//     freckles are masks that take the person's own colour, so no colour needs a cell of its own.
//   - every pair of eyes has its blink and the hearts, and every mouth its open one: the mood swaps the part's number (a
//     uniform; no geometry is touched), and the same numbers serve a body at any level and the far figures.
// The sheet is 2048 x 867 px, one texture for everyone (7.1 MB, 9.5 MB with its mipmaps); the cast's own atlas keeps
// only the player's character on the walking pages (faces.ts), so the two together are smaller than the one was.
import { speakScale } from './speech-window';
import * as THREE from 'three';
import { ownTexture } from '../../game/render/own-pixels';
import type { GuestLook } from '../guests/wardrobe';
import { PARTS } from '../guests/wardrobe';

/** px a head's width is drawn at, and its height (heads are about 1.05 as tall as wide) */
const PW = 200, PV = 210;
const CELL_W = 224, PAD_X = 12, PAD_Y = 4, COLS = 9;
export const SHEET_W = 2048;
/** each part's band: the strip of the face it covers (v: 0 the chin's edge, 1 the top), its rows, where it starts */
interface Band { v0: number; v1: number; n: number; top: number; h: number }
const band = (v0: number, v1: number, n: number, top: number): Band => ({ v0, v1, n, top, h: Math.round((v1 - v0) * PV) + 2 * PAD_Y });
const rows = (b: Band) => Math.ceil(b.n / COLS) * b.h;
/** the counts: brows; eyes (27 open, then the blinks and the hearts); mouths (18 shut, then the open ones); under; over */
export const EYES_OPEN = 27, BLINKS = 8, HEARTS = EYES_OPEN + BLINKS, MOUTHS_SHUT = 18, MOUTHS_OPEN = 9;
const BROW = band(0.56, 0.8, 9, 0);
const EYES = band(0.33, 0.65, 36, BROW.top + rows(BROW));
const MOUTH = band(0.11, 0.41, 27, EYES.top + rows(EYES));
const UNDER = band(0, 0.46, 12, MOUTH.top + rows(MOUTH));
const OVER = band(0.31, 0.68, 8, UNDER.top + rows(UNDER));
export const SHEET_H = OVER.top + rows(OVER);

// ------------------------------------------------------------------------------------------------ the drawing
type Ctx = CanvasRenderingContext2D;
const INK = '#1b1817';
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
/** a cell to draw in: X and Y take the face's own coordinates (x -0.5..0.5 across the head, v 0..1 up it) */
function cell(g: Ctx, b: Band, i: number, draw: (X: (x: number) => number, Y: (v: number) => number, g: Ctx) => void) {
  const x0 = (i % COLS) * CELL_W, y0 = b.top + Math.floor(i / COLS) * b.h;
  g.save(); g.beginPath(); g.rect(x0 + 2, y0 + 1, CELL_W - 4, b.h - 2); g.clip();
  g.lineCap = 'round'; g.lineJoin = 'round';
  draw((x) => x0 + PAD_X + (x + 0.5) * PW, (v) => y0 + PAD_Y + (b.v1 - v) * PV, g);
  g.restore();
}
const both = (f: (s: 1 | -1) => void) => { f(-1); f(1); };

/** a slab brow: from the inner end (x0, v0) up to the arch and out to the tail; `t` its thickness at the inner end */
interface Brow { in: [number, number]; arch: [number, number]; out: [number, number]; t: number; tail: number }
const BROWS: Brow[] = [
  { in: [0.1, 0.64], arch: [0.25, 0.7], out: [0.36, 0.665], t: 0.078, tail: 0.045 },     // 0 heavy, slanting in
  { in: [0.09, 0.675], arch: [0.22, 0.685], out: [0.36, 0.665], t: 0.062, tail: 0.05 },   // 1 straight and level
  { in: [0.11, 0.66], arch: [0.27, 0.72], out: [0.37, 0.67], t: 0.055, tail: 0.028 },     // 2 a high arch
  { in: [0.06, 0.65], arch: [0.23, 0.675], out: [0.35, 0.64], t: 0.09, tail: 0.055 },     // 3 bushy, nearly meeting
  { in: [0.11, 0.665], arch: [0.27, 0.725], out: [0.38, 0.68], t: 0.042, tail: 0.018 },   // 4 a clean arch
  { in: [0.1, 0.685], arch: [0.23, 0.7], out: [0.37, 0.685], t: 0.05, tail: 0.028 },      // 5 soft and straight
  { in: [0.12, 0.655], arch: [0.29, 0.735], out: [0.39, 0.7], t: 0.034, tail: 0.012 },    // 6 thin and lifted
  { in: [0.09, 0.655], arch: [0.25, 0.7], out: [0.37, 0.66], t: 0.064, tail: 0.03 },      // 7 full
  { in: [0.13, 0.69], arch: [0.25, 0.715], out: [0.35, 0.69], t: 0.036, tail: 0.022 },    // 8 short and rounded
];
function brow(g: Ctx, X: (x: number) => number, Y: (v: number) => number, b: Brow) {
  g.fillStyle = '#ffffff';
  both((s) => {
    const [ix, iv] = b.in, [ax, av] = b.arch, [ox, ov] = b.out;
    g.beginPath();
    g.moveTo(X(s * ix), Y(iv + b.t * 0.3));
    g.quadraticCurveTo(X(s * (ix + 0.01)), Y(iv + b.t * 0.62), X(s * (ix + 0.035)), Y(iv + b.t * 0.66));
    g.quadraticCurveTo(X(s * ax), Y(av + b.t * 0.55), X(s * ox), Y(ov + b.tail * 0.3));
    g.quadraticCurveTo(X(s * (ox + 0.006)), Y(ov - b.tail * 0.3), X(s * (ox - 0.015)), Y(ov - b.tail * 0.35));
    g.quadraticCurveTo(X(s * ax), Y(av - b.t * 0.42), X(s * (ix + 0.015)), Y(iv - b.t * 0.42));
    g.quadraticCurveTo(X(s * (ix - 0.008)), Y(iv - b.t * 0.36), X(s * ix), Y(iv + b.t * 0.3));
    g.closePath(); g.fill();
  });
}

/** a pair of eyes: the opening (w, h as shares of the head's width and height, its middle x, v), its corners, tilt (the
 *  outer corner up), the lid, the iris and the light in it, lashes, and make-up or years round it */
interface Eye { x: number; v: number; w: number; h: number; round: number; tilt: number; lid: number; iris: number; ring?: number; size: number; look: number; light: 0 | 1 | 2; lashes: number; wing?: boolean; shadow?: number; bag?: number; drop?: number; /** a glance: both eyes the same way (screen left +) */ glance?: number }
const DK = 0x231815, HZ = 0x5d4a22, BL = 0x3f7fae, GR = 0x4f7f55, BR = 0x4a2c1a;
const E = (o: Partial<Eye>): Eye => ({ x: 0.205, v: 0.49, w: 0.25, h: 0.185, round: 0.42, tilt: 0.03, lid: 0.03, iris: DK, size: 0.56, look: 0.12, light: 0, lashes: 0, ...o });
const EYE_LIST: Eye[] = [
  // the older men's
  E({ h: 0.125, lid: 0.034, drop: 0.3, bag: 0.9, round: 0.5, tilt: -0.05, look: 0.05 }), E({ w: 0.22, h: 0.14, bag: 0.8, tilt: -0.04, iris: BR, look: 0, x: 0.2 }),
  // men's
  E({}), E({ w: 0.27, h: 0.165, lid: 0.036, look: 0.18, tilt: 0.05 }), E({ h: 0.13, drop: 0.35, lid: 0.034, look: 0.1 }), E({ w: 0.225, h: 0.2, round: 0.5, light: 1, look: 0.05 }),
  E({ iris: 0x20465f, ring: BL, w: 0.255, look: 0.08 }), E({ w: 0.27, h: 0.115, round: 0.55, tilt: 0.09, lid: 0.03, size: 0.62, look: 0.06 }), E({ x: 0.195, w: 0.235, h: 0.15, look: 0.02, glance: 0.13, light: 2, bag: 0.35 }),
  E({ iris: 0x29432b, ring: GR, h: 0.16, w: 0.26, tilt: 0.02, look: 0.14 }), E({ x: 0.215, w: 0.265, h: 0.21, round: 0.38, look: 0.2, light: 1, iris: BR }), E({ w: 0.23, h: 0.14, round: 0.3, lid: 0.042, look: 0.12 }),
  // the older women's
  E({ h: 0.14, w: 0.245, bag: 0.7, lashes: 1, lid: 0.026, tilt: -0.02, look: 0.04 }), E({ h: 0.125, w: 0.23, bag: 0.7, lashes: 1, drop: 0.25, tilt: 0.04, look: 0.02, shadow: 0x7f6f9c }),
  // women's
  E({ lashes: 3, w: 0.265, h: 0.205, lid: 0.036, look: 0.1 }), E({ lashes: 2, w: 0.27, h: 0.17, tilt: 0.1, lid: 0.034, wing: true, look: 0.14 }), E({ lashes: 1, w: 0.24, h: 0.22, round: 0.5, lid: 0.028, light: 1, look: 0.03, iris: BR }),
  E({ lashes: 0, w: 0.265, h: 0.14, tilt: 0.1, round: 0.52, lid: 0.03, wing: true, size: 0.64, look: 0.05 }), E({ lashes: 3, w: 0.255, h: 0.185, shadow: 0xb0567a, lid: 0.034, look: 0.16 }),
  E({ lashes: 2, w: 0.26, h: 0.2, iris: 0x24506f, ring: BL, lid: 0.03, look: 0.08 }), E({ lashes: 2, w: 0.235, h: 0.155, drop: 0.2, lid: 0.036, look: 0.12, light: 2 }), E({ lashes: 1, w: 0.25, h: 0.165, round: 0.5, look: 0.02, glance: -0.13, lid: 0.026, light: 1 }),
  E({ lashes: 3, w: 0.275, h: 0.19, tilt: 0.08, shadow: 0x4f86a6, wing: true, lid: 0.036, look: 0.1 }), E({ lashes: 2, w: 0.25, h: 0.19, iris: 0x2f4a2c, ring: GR, lid: 0.03, look: 0.13 }),
  E({ lashes: 1, w: 0.225, h: 0.205, round: 0.5, x: 0.19, lid: 0.03, look: 0.06, light: 2 }), E({ lashes: 2, w: 0.28, h: 0.155, tilt: 0.12, round: 0.46, lid: 0.04, wing: true, shadow: 0xc79a3f, look: 0.12 }),
  E({ lashes: 2, w: 0.255, h: 0.195, iris: HZ, ring: 0x9a7a35, lid: 0.03, look: 0.02, light: 1 }),
];
function eyePath(g: Ctx, w: number, h: number, round: number, drop: number) {
  // (px, centred; +x the outer corner) a rounded square a little narrower at the inner corner; `drop` lowers the lid
  const r = Math.min(w, h) * round, a = -w / 2, b = w / 2, t = -h / 2 + h * drop, u = h / 2;
  g.beginPath();
  g.moveTo(a + r * 0.9, t + h * 0.05);
  g.quadraticCurveTo(0, t - h * 0.06, b - r, t); g.quadraticCurveTo(b, t, b, t + r);
  g.lineTo(b - w * 0.02, u - r); g.quadraticCurveTo(b - w * 0.03, u, b - w * 0.03 - r, u);
  g.lineTo(a + r, u); g.quadraticCurveTo(a, u, a, u - r); g.lineTo(a, t + r);
  g.quadraticCurveTo(a, t + h * 0.05, a + r * 0.9, t + h * 0.05); g.closePath();
}
function eyes(g: Ctx, X: (x: number) => number, Y: (v: number) => number, e: Eye) {
  const w = e.w * PW, h = e.h * PV, dr = e.drop ?? 0;
  both((s) => {
    g.save(); g.translate(X(s * e.x), Y(e.v)); g.scale(s, 1); g.rotate(-e.tilt);
    // the make-up above the lid, or the years below
    if (e.shadow !== undefined) { g.fillStyle = hex(e.shadow); g.globalAlpha = 0.72; g.beginPath(); g.ellipse(w * 0.03, -h * 0.42 + h * dr, w * 0.58, h * 0.36, 0, Math.PI, 0); g.fill(); g.globalAlpha = 1; }
    if (e.bag) { g.strokeStyle = 'rgba(60, 32, 22, ' + (0.55 * e.bag).toFixed(2) + ')'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(-w * 0.34, h * 0.68); g.quadraticCurveTo(0, h * 0.9, w * 0.4, h * 0.6); g.stroke(); g.beginPath(); g.moveTo(w * 0.62, -h * 0.02); g.lineTo(w * 0.76, -h * 0.1); g.moveTo(w * 0.62, h * 0.18); g.lineTo(w * 0.76, h * 0.22); g.stroke(); }
    // the rim, the white, the iris looking a little to one side (the same way in both eyes), the light in it
    eyePath(g, w, h, e.round, dr); g.fillStyle = '#ffffff'; g.fill();
    g.save(); g.clip();
    const iw = w * e.size * 0.5, ih = h * (1 - dr) * 0.54, ix = -w * e.look * 0.9 - s * w * (e.glance ?? 0), iy = h * dr * 0.5;
    g.fillStyle = hex(e.iris); g.beginPath(); g.ellipse(ix, iy, iw, ih, 0, 0, Math.PI * 2); g.fill();
    if (e.ring !== undefined) { g.fillStyle = hex(e.ring); g.beginPath(); g.ellipse(ix, iy, iw * 0.82, ih * 0.82, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = '#151313'; g.beginPath(); g.ellipse(ix, iy, iw * 0.46, ih * 0.5, 0, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#ffffff';
    if (e.light === 0) { g.beginPath(); g.arc(ix + s * iw * 0.34, iy - ih * 0.36, h * 0.12, 0, Math.PI * 2); g.fill(); }
    else if (e.light === 1) { g.beginPath(); g.ellipse(ix + s * iw * 0.3, iy - ih * 0.32, h * 0.1, h * 0.17, 0, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(ix - s * iw * 0.34, iy + ih * 0.42, h * 0.06, 0, Math.PI * 2); g.fill(); }
    else g.fillRect(ix + (s > 0 ? iw * 0.12 : -iw * 0.12 - h * 0.15), iy - ih * 0.55, h * 0.15, h * 0.24);
    g.restore();
    g.strokeStyle = INK; g.lineWidth = 2.6; eyePath(g, w, h, e.round, dr); g.stroke();
    // the upper lid: the heavy line, out past the corner; a wing; lashes
    const lw = e.lid * PV, t = -h / 2 + h * dr;
    g.lineWidth = lw; g.beginPath(); g.moveTo(-w * 0.47, t + h * 0.16); g.quadraticCurveTo(-w * 0.34, t - h * 0.03, 0, t - h * 0.05); g.quadraticCurveTo(w * 0.36, t - h * 0.03, w * 0.5, t + h * 0.12); if (e.wing) g.quadraticCurveTo(w * 0.56, t + h * 0.06, w * 0.68, t - h * 0.16); g.stroke();
    g.lineWidth = lw * 0.62;
    for (let k = 0; k < e.lashes; k++) { const a = 0.52 - k * 0.13; g.beginPath(); g.moveTo(w * (a - 0.03), t + h * (0.07 - k * 0.05)); g.quadraticCurveTo(w * (a + 0.07), t - h * 0.02 - k * h * 0.07, w * (a + 0.13), t - h * 0.2 - k * h * 0.1); g.stroke(); }
    g.restore();
  });
}
/** the blinks: 0 plain, 1 heavy lid, 2 with years, 3 lashes, 4 long lashes, 5-7 with the make-up's colours */
function blink(g: Ctx, X: (x: number) => number, Y: (v: number) => number, k: number) {
  const sh = [0, 0, 0, 0, 0, 0xb0567a, 0x4f86a6, 0xc79a3f][k];
  both((s) => {
    g.save(); g.translate(X(s * 0.205), Y(0.475)); g.scale(s, 1);
    const w = 50;
    if (sh) { g.fillStyle = hex(sh); g.globalAlpha = 0.72; g.beginPath(); g.ellipse(1, 2, w * 0.56, 15, 0, Math.PI, 0); g.fill(); g.globalAlpha = 1; }
    g.strokeStyle = INK; g.lineWidth = k === 1 ? 8 : 6; g.beginPath(); g.moveTo(-w * 0.44, -1); g.quadraticCurveTo(0, 12, w * 0.46, -2); g.stroke();
    if (k === 2) { g.strokeStyle = 'rgba(60, 32, 22, 0.5)'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(w * 0.6, -5); g.lineTo(w * 0.74, -9); g.moveTo(w * 0.6, 3); g.lineTo(w * 0.74, 5); g.stroke(); }
    if (k >= 3) { g.lineWidth = 4; for (let i = 0; i < (k === 3 ? 2 : 3); i++) { const a = 0.44 - i * 0.16; g.beginPath(); g.moveTo(w * a, 1 + i * 3); g.lineTo(w * (a + 0.12), 9 + i * 3); g.stroke(); } }
    g.restore();
  });
}
/** which blink goes with a pair of eyes */
export const blinkOf = (eyes: number) => { const e = EYE_LIST[eyes]; return EYES_OPEN + (!e ? 0 : e.bag && !e.lashes ? 2 : e.shadow === 0xb0567a ? 5 : e.shadow === 0x4f86a6 ? 6 : e.shadow === 0xc79a3f ? 7 : e.lashes >= 3 ? 4 : e.lashes ? 3 : (e.drop ?? 0) > 0.2 || e.lid > 0.035 ? 1 : 0); };

function heart(g: Ctx, cx: number, cy: number, s: number) {
  const w = s, h = s * 0.92, top = cy - h * 0.42;
  g.beginPath(); g.moveTo(cx, top + h * 0.26);
  g.bezierCurveTo(cx - w * 0.06, top - h * 0.06, cx - w * 0.5, top - h * 0.04, cx - w * 0.5, top + h * 0.3);
  g.bezierCurveTo(cx - w * 0.5, top + h * 0.6, cx - w * 0.16, top + h * 0.78, cx, top + h);
  g.bezierCurveTo(cx + w * 0.16, top + h * 0.78, cx + w * 0.5, top + h * 0.6, cx + w * 0.5, top + h * 0.3);
  g.bezierCurveTo(cx + w * 0.5, top - h * 0.04, cx + w * 0.06, top - h * 0.06, cx, top + h * 0.26); g.closePath();
  const gr = g.createLinearGradient(cx, top, cx, top + h); gr.addColorStop(0, '#ff5a7a'); gr.addColorStop(1, '#d81e45');
  g.fillStyle = gr; g.fill(); g.lineWidth = 3.4; g.strokeStyle = '#7a0f26'; g.stroke();
  g.fillStyle = 'rgba(255, 255, 255, 0.92)'; g.beginPath(); g.ellipse(cx - w * 0.24, top + h * 0.2, w * 0.1, h * 0.07, -0.6, 0, Math.PI * 2); g.fill();
}

/** a nose and a shut mouth: the smile's width and depth, a lift to one side, its ends, a full lip with a colour, teeth */
interface Mouth { nose: 0 | 1 | 2 | 3; w: number; v: number; dip: number; lift?: number; t?: number; ends?: number; lips?: [number, number]; teeth?: boolean; flat?: boolean; dimple?: boolean }
const LIPS: [number, number][] = [[0xb43b3a, 0x6e1a1c], [0xc85f74, 0x7c2f40], [0x9c4a44, 0x5c2422], [0x7c2946, 0x45121f], [0xd98a86, 0x8f4c48]];
const MOUTH_LIST: Mouth[] = [
  { nose: 1, w: 0.24, v: 0.215, dip: 0.05, ends: 1 }, { nose: 2, w: 0.22, v: 0.21, dip: 0.012, flat: true, t: 0.022 }, { nose: 1, w: 0.23, v: 0.205, dip: 0.035, lift: 0.03 }, { nose: 3, w: 0.27, v: 0.225, dip: 0.07, teeth: true },
  { nose: 2, w: 0.17, v: 0.205, dip: 0.03, t: 0.022 }, { nose: 1, w: 0.25, v: 0.21, dip: 0.04, lift: -0.032 }, { nose: 3, w: 0.21, v: 0.21, dip: 0.028, ends: 1, dimple: true }, { nose: 0, w: 0.28, v: 0.22, dip: 0.06, ends: 1, t: 0.024 }, { nose: 2, w: 0.2, v: 0.2, dip: -0.012, t: 0.022 },
  { nose: 0, w: 0.21, v: 0.21, dip: 0.045, ends: 1 }, { nose: 1, w: 0.25, v: 0.22, dip: 0.06, teeth: true }, { nose: 0, w: 0.16, v: 0.205, dip: 0.028, t: 0.022 }, { nose: 2, w: 0.23, v: 0.21, dip: 0.035, lift: 0.028, dimple: true },
  { nose: 0, w: 0.21, v: 0.215, dip: 0.035, lips: LIPS[0] }, { nose: 1, w: 0.23, v: 0.215, dip: 0.05, lips: LIPS[1], teeth: true }, { nose: 0, w: 0.18, v: 0.21, dip: 0.022, lips: LIPS[2] }, { nose: 2, w: 0.21, v: 0.21, dip: 0.02, lips: LIPS[3] }, { nose: 0, w: 0.22, v: 0.215, dip: 0.042, lips: LIPS[4], lift: 0.02 },
];
function nose(g: Ctx, X: (x: number) => number, Y: (v: number) => number, k: number) {
  g.strokeStyle = 'rgba(38, 20, 15, 0.85)';
  if (k === 0) { g.lineWidth = 4; g.beginPath(); g.moveTo(X(-0.028), Y(0.345)); g.quadraticCurveTo(X(0), Y(0.33), X(0.028), Y(0.345)); g.stroke(); }
  else if (k === 1) { g.lineWidth = 4.6; g.beginPath(); g.moveTo(X(-0.042), Y(0.35)); g.quadraticCurveTo(X(0), Y(0.322), X(0.042), Y(0.35)); g.stroke(); }
  else if (k === 2) { g.lineWidth = 4.6; g.beginPath(); g.moveTo(X(0.012), Y(0.395)); g.lineTo(X(0.03), Y(0.345)); g.quadraticCurveTo(X(0.01), Y(0.328), X(-0.02), Y(0.336)); g.stroke(); }
  else { g.lineWidth = 5; g.beginPath(); g.moveTo(X(-0.056), Y(0.352)); g.quadraticCurveTo(X(-0.05), Y(0.33), X(-0.02), Y(0.336)); g.quadraticCurveTo(X(0), Y(0.322), X(0.02), Y(0.336)); g.quadraticCurveTo(X(0.05), Y(0.33), X(0.056), Y(0.352)); g.stroke(); }
}
function mouth(g: Ctx, X: (x: number) => number, Y: (v: number) => number, m: Mouth) {
  nose(g, X, Y, m.nose);
  const a = m.w / 2, l = m.lift ?? 0, vl = m.v - l, vr = m.v + l, mid = m.v - 2 * m.dip;
  if (m.lips) {
    // full lips: the lower one, the upper one with its bow, a dark line between, a light on the lower
    const [c, d] = m.lips;
    g.fillStyle = hex(c); g.beginPath(); g.moveTo(X(-a), Y(vl)); g.quadraticCurveTo(X(-a * 0.4), Y(m.v + 0.034), X(0), Y(m.v + 0.016)); g.quadraticCurveTo(X(a * 0.4), Y(m.v + 0.034), X(a), Y(vr));
    g.quadraticCurveTo(X(0), Y(mid - 0.085), X(-a), Y(vl)); g.closePath(); g.fill();
    if (m.teeth) { g.fillStyle = '#fbf8f3'; g.beginPath(); g.moveTo(X(-a * 0.78), Y(vl - 0.004)); g.quadraticCurveTo(X(0), Y(m.v - m.dip * 0.4), X(a * 0.78), Y(vr - 0.004)); g.quadraticCurveTo(X(0), Y(mid - 0.012), X(-a * 0.78), Y(vl - 0.004)); g.closePath(); g.fill(); }
    g.strokeStyle = hex(d); g.lineWidth = 3.4; g.beginPath(); g.moveTo(X(-a), Y(vl)); g.quadraticCurveTo(X(0), Y(mid), X(a), Y(vr)); g.stroke();
    g.strokeStyle = 'rgba(255, 255, 255, 0.4)'; g.lineWidth = 3; g.beginPath(); g.moveTo(X(-a * 0.2), Y(mid - 0.034)); g.lineTo(X(a * 0.16), Y(mid - 0.034)); g.stroke();
    return;
  }
  if (m.teeth) {
    g.fillStyle = '#fbf8f3'; g.strokeStyle = INK; g.lineWidth = 4;
    g.beginPath(); g.moveTo(X(-a), Y(vl)); g.quadraticCurveTo(X(0), Y(m.v + 0.004), X(a), Y(vr)); g.quadraticCurveTo(X(a * 0.72), Y(mid - 0.012), X(0), Y(mid - 0.012)); g.quadraticCurveTo(X(-a * 0.72), Y(mid - 0.012), X(-a), Y(vl)); g.closePath(); g.fill(); g.stroke();
  } else {
    g.strokeStyle = INK; g.lineWidth = (m.t ?? 0.026) * PV; g.beginPath(); g.moveTo(X(-a), Y(vl)); g.quadraticCurveTo(X(0), Y(mid), X(a), Y(vr)); g.stroke();
  }
  if (m.ends) { g.strokeStyle = INK; g.lineWidth = 4.4; both((s) => { const v = s < 0 ? vl : vr; g.beginPath(); g.moveTo(X(s * (a - 0.006)), Y(v)); g.lineTo(X(s * (a + 0.014)), Y(v + 0.018)); g.stroke(); }); }
  if (m.dimple) { g.strokeStyle = 'rgba(60, 32, 22, 0.55)'; g.lineWidth = 3; both((s) => { g.beginPath(); g.moveTo(X(s * (a + 0.045)), Y(m.v + 0.035)); g.quadraticCurveTo(X(s * (a + 0.062)), Y(m.v + 0.005), X(s * (a + 0.045)), Y(m.v - 0.025)); g.stroke(); }); }
}
/** talking: the noses 0-3 with a plain open mouth, then one for each lip colour */
function talk(g: Ctx, X: (x: number) => number, Y: (v: number) => number, k: number) {
  const lips = k >= 4 ? LIPS[k - 4] : null;
  nose(g, X, Y, k >= 4 ? 0 : k);
  const w = 0.19 * PW, top = Y(0.248), h = 0.105 * PV, cx = X(0);
  g.save();
  g.beginPath(); g.moveTo(cx - w / 2, top); g.quadraticCurveTo(cx, top + h * 0.12, cx + w / 2, top); g.quadraticCurveTo(cx + w * 0.42, top + h, cx, top + h); g.quadraticCurveTo(cx - w * 0.42, top + h, cx - w / 2, top); g.closePath();
  g.fillStyle = '#3a1718'; g.fill(); g.save(); g.clip();
  g.fillStyle = '#f8f5f0'; g.fillRect(cx - w / 2, top, w, h * 0.3); g.fillStyle = '#c4555a'; g.beginPath(); g.ellipse(cx, top + h * 0.98, w * 0.3, h * 0.34, 0, 0, Math.PI * 2); g.fill(); g.restore();
  g.lineWidth = lips ? 7 : 4; g.strokeStyle = lips ? hex(lips[0]) : INK; g.stroke(); g.restore();
}
/** which open mouth goes with a shut one */
export const talkOf = (m: number) => { const k = MOUTH_LIST[m]; return MOUTHS_SHUT + (!k ? 0 : k.lips ? 4 + LIPS.indexOf(k.lips) : k.nose); };

/** what's under the mouth: masks that take the beard's colour (or a freckle's, a blush's) */
function under(g: Ctx, X: (x: number) => number, Y: (v: number) => number, k: number) {
  const U = PARTS.under; g.fillStyle = '#ffffff'; g.strokeStyle = '#ffffff';
  const beard = (side: number, cheek: number, chin: number, moust: boolean, hole: number) => {
    // the jaw: from the sideburns down round the chin, open round the mouth
    g.beginPath(); g.moveTo(X(-0.5), Y(side)); g.quadraticCurveTo(X(-0.44), Y(side - 0.02), X(-0.4), Y(cheek + 0.08)); g.quadraticCurveTo(X(-0.36), Y(cheek), X(-0.2), Y(cheek - 0.01));
    if (moust) g.quadraticCurveTo(X(-0.17), Y(0.315), X(0), Y(0.312)); else g.lineTo(X(-0.17), Y(0.15));
    if (moust) g.quadraticCurveTo(X(0.17), Y(0.315), X(0.2), Y(cheek - 0.01)); else { g.quadraticCurveTo(X(0), Y(0.085), X(0.17), Y(0.15)); g.lineTo(X(0.2), Y(cheek - 0.01)); }
    g.quadraticCurveTo(X(0.36), Y(cheek), X(0.4), Y(cheek + 0.08)); g.quadraticCurveTo(X(0.44), Y(side - 0.02), X(0.5), Y(side));
    g.lineTo(X(0.5), Y(-chin)); g.lineTo(X(-0.5), Y(-chin)); g.closePath(); g.fill();
    if (moust) { g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.ellipse(X(0), Y(0.2), hole * PW, 0.062 * PV, 0, 0, Math.PI * 2); g.fill(); g.globalCompositeOperation = 'source-over'; }
  };
  const dots = (n: number, a: number) => { let q = 7; const rr = () => ((q = (Math.imul(q, 1664525) + 1013904223) >>> 0) / 4294967296); g.globalAlpha = a; for (let i = 0; i < n; i++) { const x = rr() - 0.5, v = rr() * 0.33, jaw = 0.02 + 0.8 * Math.abs(x) * Math.abs(x); if (v > jaw + 0.24 || (Math.abs(x) < 0.15 && v > 0.13 && v < 0.27)) continue; g.beginPath(); g.arc(X(x * 0.96), Y(v), 1.9, 0, Math.PI * 2); g.fill(); } g.globalAlpha = 1; };
  if (k === U.stubble) { g.globalAlpha = 0.24; beard(0.42, 0.2, 0.02, true, 0.12); g.globalAlpha = 1; dots(520, 0.75); }
  else if (k === U.light) { g.globalAlpha = 0.14; beard(0.38, 0.17, 0.02, true, 0.13); g.globalAlpha = 1; dots(300, 0.6); }
  else if (k === U.moustache) { g.beginPath(); g.moveTo(X(0), Y(0.315)); g.quadraticCurveTo(X(0.1), Y(0.325), X(0.175), Y(0.232)); g.quadraticCurveTo(X(0.09), Y(0.262), X(0), Y(0.258)); g.quadraticCurveTo(X(-0.09), Y(0.262), X(-0.175), Y(0.232)); g.quadraticCurveTo(X(-0.1), Y(0.325), X(0), Y(0.315)); g.closePath(); g.fill(); }
  else if (k === U.chevron) { g.beginPath(); g.moveTo(X(0), Y(0.325)); g.quadraticCurveTo(X(0.12), Y(0.335), X(0.19), Y(0.24)); g.quadraticCurveTo(X(0.205), Y(0.17), X(0.17), Y(0.155)); g.quadraticCurveTo(X(0.15), Y(0.23), X(0.07), Y(0.25)); g.lineTo(X(-0.07), Y(0.25)); g.quadraticCurveTo(X(-0.15), Y(0.23), X(-0.17), Y(0.155)); g.quadraticCurveTo(X(-0.205), Y(0.17), X(-0.19), Y(0.24)); g.quadraticCurveTo(X(-0.12), Y(0.335), X(0), Y(0.325)); g.closePath(); g.fill(); }
  else if (k === U.goatee) { g.lineWidth = 0.05 * PV; g.beginPath(); g.moveTo(X(-0.15), Y(0.26)); g.quadraticCurveTo(X(-0.18), Y(0.07), X(0), Y(0.045)); g.quadraticCurveTo(X(0.18), Y(0.07), X(0.15), Y(0.26)); g.quadraticCurveTo(X(0), Y(0.32), X(-0.15), Y(0.26)); g.stroke(); g.beginPath(); g.ellipse(X(0), Y(0.045), 0.12 * PW, 0.055 * PV, 0, 0, Math.PI * 2); g.fill(); }
  else if (k === U.shortBeard) { g.globalAlpha = 0.86; beard(0.46, 0.15, 0.02, true, 0.125); g.globalAlpha = 1; }
  else if (k === U.fullBeard) beard(0.46, 0.21, 0.02, true, 0.115);
  else if (k === U.soul) { g.beginPath(); g.moveTo(X(-0.045), Y(0.135)); g.lineTo(X(0.045), Y(0.135)); g.lineTo(X(0.02), Y(0.055)); g.lineTo(X(-0.02), Y(0.055)); g.closePath(); g.fill(); g.lineWidth = 5; g.beginPath(); g.moveTo(X(-0.5), Y(0.4)); g.lineTo(X(-0.47), Y(0.26)); g.moveTo(X(0.5), Y(0.4)); g.lineTo(X(0.47), Y(0.26)); g.stroke(); }
  else if (k === U.freckles) { const at = [[0.17, 0.37], [0.225, 0.345], [0.285, 0.375], [0.2, 0.31], [0.26, 0.3], [0.32, 0.335], [0.055, 0.405], [0.135, 0.33]]; both((s) => { for (const [x, v] of at) { g.beginPath(); g.arc(X(s * x), Y(v), 3.3, 0, Math.PI * 2); g.fill(); } }); }
  else if (k === U.mark) { g.beginPath(); g.arc(X(0.165), Y(0.265), 4, 0, Math.PI * 2); g.fill(); }
  else if (k === U.blush) both((s) => { const gr = g.createRadialGradient(X(s * 0.3), Y(0.31), 2, X(s * 0.3), Y(0.31), 30); gr.addColorStop(0, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(X(s * 0.3) - 34, Y(0.31) - 34, 68, 68); });
  else if (k === U.lines) { g.globalAlpha = 0.55; g.lineWidth = 3.2; both((s) => { g.beginPath(); g.moveTo(X(s * 0.1), Y(0.35)); g.quadraticCurveTo(X(s * 0.185), Y(0.3), X(s * 0.19), Y(0.19)); g.stroke(); g.beginPath(); g.moveTo(X(s * 0.36), Y(0.36)); g.quadraticCurveTo(X(s * 0.33), Y(0.33), X(s * 0.27), Y(0.33)); g.stroke(); }); g.globalAlpha = 1; }
}

/** glasses */
function over(g: Ctx, X: (x: number) => number, Y: (v: number) => number, k: number) {
  const F: { c: number; t: number; w: number; h: number; r: number; v?: number; top?: number; tint?: string; cat?: boolean }[] = [
    { c: 0x1d1c20, t: 7.5, w: 0.33, h: 0.23, r: 9 }, { c: 0xb08d3c, t: 4, w: 0.3, h: 0.27, r: 30 }, { c: 0x7a4726, t: 7, w: 0.33, h: 0.245, r: 16 }, { c: 0x23202a, t: 7, w: 0.33, h: 0.23, r: 14, cat: true },
    { c: 0xc9d3d8, t: 7, w: 0.32, h: 0.24, r: 14 }, { c: 0x3a3f46, t: 3.6, w: 0.32, h: 0.21, r: 9, top: 9 }, { c: 0x8f3f33, t: 6, w: 0.345, h: 0.3, r: 32 }, { c: 0xb5333a, t: 7.5, w: 0.33, h: 0.22, r: 12 },
  ];
  const f = F[k], w = f.w * PW, h = f.h * PV, v = f.v ?? 0.49;
  g.strokeStyle = hex(f.c); g.lineWidth = f.t;
  both((s) => {
    const cx = X(s * 0.205), cy = Y(v), x0 = cx - w / 2, y0 = cy - h / 2, r = Math.min(f.r, h / 2, w / 2);
    const path = () => { g.beginPath(); g.moveTo(x0 + r, y0); g.lineTo(x0 + w - r, y0); g.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r); g.lineTo(x0 + w, y0 + h - r); g.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h); g.lineTo(x0 + r, y0 + h); g.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r); g.lineTo(x0, y0 + r); g.quadraticCurveTo(x0, y0, x0 + r, y0); g.closePath(); };
    path(); g.fillStyle = 'rgba(210, 228, 240, 0.16)'; g.fill(); path(); g.stroke();
    if (f.top) { g.lineWidth = f.top; g.beginPath(); g.moveTo(x0 + 3, y0 + 1); g.lineTo(x0 + w - 3, y0 + 1); g.stroke(); g.lineWidth = f.t; }
    if (f.cat) { g.fillStyle = hex(f.c); g.beginPath(); const ox = cx + s * w / 2; g.moveTo(ox - s * w * 0.35, y0 - 2); g.lineTo(ox + s * 12, y0 - 9); g.lineTo(ox + s * 3, y0 + h * 0.4); g.closePath(); g.fill(); }
    // the arm, out to the head's side
    g.beginPath(); g.moveTo(cx + s * w / 2, cy - h * 0.18); g.lineTo(X(s * 0.5), cy - h * 0.2); g.stroke();
  });
  g.beginPath(); g.moveTo(X(-0.205) + w / 2, Y(v + 0.012)); g.quadraticCurveTo(X(0), Y(v + 0.04), X(0.205) - w / 2, Y(v + 0.012)); g.stroke();
}
/** the glasses' frame colours (their arms along the head are geometry, guest-figure.ts) */
export const FRAME_COLORS = [0x1d1c20, 0xb08d3c, 0x7a4726, 0x23202a, 0xc9d3d8, 0x3a3f46, 0x8f3f33, 0xb5333a];

function drawSheet(g: Ctx) {
  for (let i = 0; i < BROWS.length; i++) cell(g, BROW, i, (X, Y) => brow(g, X, Y, BROWS[i]));
  for (let i = 0; i < EYES_OPEN; i++) cell(g, EYES, i, (X, Y) => eyes(g, X, Y, EYE_LIST[i]));
  for (let i = 0; i < BLINKS; i++) cell(g, EYES, EYES_OPEN + i, (X, Y) => blink(g, X, Y, i));
  cell(g, EYES, HEARTS, (X, Y) => both((s) => heart(g, X(s * 0.205), Y(0.49), 56)));
  for (let i = 0; i < MOUTHS_SHUT; i++) cell(g, MOUTH, i, (X, Y) => mouth(g, X, Y, MOUTH_LIST[i]));
  for (let i = 0; i < MOUTHS_OPEN; i++) cell(g, MOUTH, MOUTHS_SHUT + i, (X, Y) => talk(g, X, Y, i));
  for (let i = 0; i < UNDER.n; i++) cell(g, UNDER, i, (X, Y) => under(g, X, Y, i));
  for (let i = 0; i < OVER.n; i++) cell(g, OVER, i, (X, Y) => over(g, X, Y, i));
}
/** how many of each part the sheet has (the checks: a look never asks for one that isn't there) */
export const SHEET_COUNTS = { brow: BROWS.length, eyes: EYE_LIST.length, mouth: MOUTH_LIST.length, under: UNDER.n, over: OVER.n };

let sheet: THREE.Texture | null = null;
/** the shared sheet (made once, on first use); null where there is no canvas (a build worker: geometry only) */
/** the sheet if a body has asked for it yet (lot-warmup.ts sends it ahead) */
export const guestSheetMade = () => sheet;
export function guestSheet(): THREE.Texture | null {
  if (sheet) return sheet;
  if (typeof document === 'undefined') return null;
  const t = ownTexture(SHEET_W, SHEET_H, drawSheet);
  t.colorSpace = THREE.SRGBColorSpace; t.premultiplyAlpha = true; t.anisotropy = 4; t.name = 'guest-faces';
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true;
  sheet = t;
  return t;
}

// ------------------------------------------------------------------------------------------------ on a head
/** a person's face as the shader takes it: the parts' numbers now (the mood changes two of them) and their colours. One
 *  object a person, shared by every material they're drawn with */
export interface FaceU { glance: {value: THREE.Vector2}; speech: { value: THREE.Vector2 }; a: { value: THREE.Vector4 }; o: { value: number }; brow: { value: THREE.Color }; under: { value: THREE.Color } }
const lin = (c: number) => new THREE.Color(c);
const dark = (c: number, k: number) => { const f = (v: number) => Math.round(v * k); return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255); };
/** the colour of what's under the mouth: the beard's, a freckle's, a blush's */
export function underColor(g: GuestLook) {
  const u = g.face.under, U = PARTS.under;
  return u === U.freckles ? dark(g.skin, 0.62) : u === U.mark ? dark(g.skin, 0.4) : u === U.blush ? 0xd9566a : u === U.lines ? dark(g.skin, 0.52) : g.beardColor;
}
export function faceUniforms(g: GuestLook): FaceU {
  const f = g.face;
  return { glance: {value:new THREE.Vector2()}, speech: {value: new THREE.Vector2()}, a: { value: new THREE.Vector4(f.brow, f.eyes, f.mouth, f.under) }, o: { value: f.over }, brow: { value: lin(g.browColor) }, under: { value: lin(underColor(g)) } };
}
/** the mood on a face: shut eyes, an open mouth, heart eyes (which win over a blink) */
export function setMood(u: FaceU, g: GuestLook, blinkNow: boolean, open: boolean, hearts: boolean, shape = 0) {
  speakScale(shape,u.speech.value);
  u.a.value.y = hearts ? HEARTS : blinkNow ? blinkOf(g.face.eyes) : g.face.eyes;
  u.a.value.z = open ? talkOf(g.face.mouth) : g.face.mouth;
}

const f1 = (n: number) => (Number.isInteger(n) ? n + '.0' : String(+n.toFixed(6)));
const bandGlsl = (b: Band) => `vec4( ${f1(b.v0)}, ${f1(b.v1)}, ${f1(b.top + PAD_Y)}, ${f1(b.h)} )`;
/** the face over a skin colour (linear): `p` the place on the head's front (0..1 across and up), the parts' numbers, the
 *  two tints. The gradients are taken by the caller, outside any branch */
export const FACE_GLSL = /* glsl */ `
uniform sampler2D uFaces;
uniform vec2 uSpeech;
uniform vec2 uGlance;
vec4 facePart( const in vec2 p, const in vec2 gx, const in vec2 gy, const in float n, const in vec4 b ) {
  if ( n < -0.5 || p.y < b.x || p.y > b.y ) return vec4( 0.0 );
  float row = floor( ( n + 0.5 ) / ${f1(COLS)} ), col = n - row * ${f1(COLS)};
  vec2 px = vec2( col * ${f1(CELL_W)} + ${f1(PAD_X)} + p.x * ${f1(PW)}, b.z + row * b.w + ( b.y - p.y ) * ${f1(PV)} );
  return textureGrad( uFaces, vec2( px.x / ${f1(SHEET_W)}, 1.0 - px.y / ${f1(SHEET_H)} ), gx, gy );
}
vec3 guestFace( vec3 c, const in vec2 p, vec2 gx, vec2 gy, const in vec4 a, const in float o, const in vec3 browC, const in vec3 underC ) {
  vec2 k = vec2( ${f1(PW / SHEET_W)}, ${f1(PV / SHEET_H)} );
  gx *= k; gy *= k;
  float m = max( length( gx * vec2( ${f1(SHEET_W)}, ${f1(SHEET_H)} ) ), length( gy * vec2( ${f1(SHEET_W)}, ${f1(SHEET_H)} ) ) );
  if ( m > 6.0 ) { gx *= 6.0 / m; gy *= 6.0 / m; }
  vec4 t = facePart( p, gx, gy, a.w, ${bandGlsl(UNDER)} ); c = mix( c, underC, t.a );
  t = facePart( p-vec2(.011*uGlance.x,0.), gx, gy, a.y, ${bandGlsl(EYES)} ); c = c * ( 1.0 - t.a ) + t.rgb;
  t = facePart( p-vec2(0.,.024*uGlance.y), gx, gy, a.x, ${bandGlsl(BROW)} ); c = mix( c, browC, t.a );
  vec2 delta = p - vec2(.5,.20);
  float falloff = 1. - min(1.,max(abs(delta.y)/.112,abs(delta.x)/.19));
  vec2 lips = vec2(.5,.20) + delta/(1.+uSpeech*falloff);
  t = facePart( lips, gx, gy, a.z, ${bandGlsl(MOUTH)} ); c = c * ( 1.0 - t.a ) + t.rgb;
  t = facePart( p, gx, gy, o, ${bandGlsl(OVER)} ); c = c * ( 1.0 - t.a ) + t.rgb;
  return c;
}`;
/** a lit material with a person's face on it: the vertices of the head's front carry their place on it in the figure's
 *  own `uv` (0..1 across and up; three declares the attribute for every mesh material, mapped or not), every other
 *  vertex (-1, -1). The material's own colour (the vertex colours) is the skin behind the face */
export function withFace(mat: THREE.Material, u: FaceU) {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    before.call(mat, sh, r);
    sh.uniforms.uGlance = u.glance;
    sh.uniforms.uSpeech = u.speech;
    sh.uniforms.uFaces = { value: guestSheet() }; sh.uniforms.uFaceA = u.a; sh.uniforms.uFaceO = u.o; sh.uniforms.uBrowC = u.brow; sh.uniforms.uUnderC = u.under;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFace = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFace; uniform vec4 uFaceA; uniform float uFaceO; uniform vec3 uBrowC; uniform vec3 uUnderC;' + FACE_GLSL)
      .replace('#include <color_fragment>', '#include <color_fragment>\n{ vec2 fgx = dFdx( vFace ), fgy = dFdy( vFace ); if ( vFace.x > -0.5 ) diffuseColor.rgb = guestFace( diffuseColor.rgb, vFace, fgx, fgy, uFaceA, uFaceO, uBrowC, uUnderC ); }');
  };
  mat.customProgramCacheKey = () => key + '|guest-face';
  mat.needsUpdate = true;
  return mat;
}
/** where the eyes are on a guest's face (shares of the head's height from its bottom) */
export const GUEST_EYES_V = 0.49;
