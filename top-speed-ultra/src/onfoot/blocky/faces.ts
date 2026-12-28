// The blocky figures' faces: flat printed decals on the head's front. Seven are the owner's own face decals of
// 2026-12-06 (owner-refs/images/blocky-cast-2026-12-06: Chad, Chadaline, Danny, Jas, Kate, Leila, Marcus), cropped to
// their features and downscaled to 512 px wide WebPs with alpha (src/onfoot/blocky/decals, 187 KB together); Mateo's
// wasn't sent, so his is the sheets' shared simple face, drawn here in code in the decals' style (slab brows, rounded
// square eyes with a black rim, a big dark iris and a highlight, a small nose, a smile with curled ends).
// One atlas for the eight: a column a character, a row an expression (0 the decal as drawn, 1 a blink, 2 talking with
// the mouth open: both drawn over the decal in code; 3 heart eyes and 4 heart eyes while talking, Chad's "Fan Club",
// 2026-12-21: pink-red hearts with a highlight where the eyes are), and a last row of plain white that the bodies' vertices sample
// (their colour is in the vertex colours). Each cell is the head's front face: the character's skin behind the decal,
// with a margin of skin round it so mipmapping never reaches a neighbour. 256 px a cell: a head is about 100 to 220
// device pixels tall on a phone in third person and in the picker, so the texels match the closest view and the mipmaps
// carry the farther ones.
import * as THREE from 'three';
import { ownPixels, untilDone } from '../../game/render/own-pixels';
import { ownSheet, skinPaint, type Patch } from './sculpt-skin';
import chadUrl from './decals/chad.webp';
import chadalineUrl from './decals/chadaline.webp';
import dannyUrl from './decals/danny-tran.webp';
import jasUrl from './decals/jas-cruz.webp';
import kateUrl from './decals/kate-morgan.webp';
import leilaUrl from './decals/leila-farahani.webp';
import marcusUrl from './decals/marcus-bell.webp';

export const FACE_IDS = ['mateo-reyes', 'danny-tran', 'marcus-bell', 'leila-farahani', 'jas-cruz', 'kate-morgan', 'chad', 'chadaline'] as const;
export type FaceId = typeof FACE_IDS[number];
/** a cell's side (px) and its margin of skin */
export const CELL = 256, PAD = 12;
// (2026-12-21, heart eyes: two rows more. The atlas was 2048 x 1024, 8 MB at its top level and about 11 MB with its
// mipmaps; it is 2048 x 1536 now, 12 MB and about 17 MB: one texture, well inside the 4096 px a phone's WebGL allows)
const ROWS = 6, AH = ROWS * CELL;
let ids: readonly FaceId[] = FACE_IDS, AW = ids.length * CELL;
export const EXPRESSIONS = 5;
/** the expression rows: as drawn, a blink, talking, heart eyes, heart eyes while talking */
export const ROW = { drawn: 0, blink: 1, talk: 2, hearts: 3, heartsTalk: 4 } as const;
/** the atlas's size in pixels (the checks read it) */
export const ATLAS_SIZE = { w: AW, h: AH };
/** (2026-12-21, "Everybody is somebody") which characters' columns the atlas holds: a walking page needs its player's only
 *  (the guests and the staff have the guests' sheet, guest-faces.ts), 256 px wide in place of 2048. Call it before the
 *  first figure is built; once the atlas is made it does nothing */
export function keepFaces(only: readonly FaceId[]) {
  if (atlas || !only.length) return;
  if (!only.every((id) => FACE_IDS.includes(id))) return;   // (2026-12-23: Luna's face isn't on this sheet, so its one column was nobody's, and the page stopped at the first block figure there: The Schefller's host. Made whole if one is built)
  // (his sculpted head's paint lies across the whole sheet's white row, sculpt-skin.ts: on his own page it goes in a second column, with the white point under it.
  // 512 x 1536 in place of 2048 x 1536: a quarter of the memory)
  const his = only.includes('chad'); if (his && only.length > 1) return;
  ids = only; AW = (his ? 2 : ids.length) * CELL; ATLAS_SIZE.w = AW;
  if (his) { ownSheet(); WHITE_UV[0] = 0.75; WHITE_UV[1] = 1 - (4 * CELL) / AH; }
}
/** the white row's middle: where every body vertex samples */
export const WHITE_UV: [number, number] = [0.5, 1 - ((ROWS - 0.5) * CELL) / AH];
/** how far down the atlas (in v) one expression row is */
export const ROW_V = CELL / AH;

/** the head-front rectangle of a character's cell in the atlas (u0, v0, u1, v1; v up), for expression row 0 */
export function faceRect(id: FaceId): [number, number, number, number] {
  // (a character the page didn't ask for wears the first column's face: keepFaces)
  const c = Math.max(0, ids.indexOf(id));
  const x0 = c * CELL + PAD, x1 = (c + 1) * CELL - PAD, y0 = PAD, y1 = CELL - PAD;
  return [x0 / AW, 1 - y1 / AH, x1 / AW, 1 - y0 / AH];
}

// ------------------------------------------------------------------------------------------------ the decals
/**
 * Each decal: its image, how it sits on the head's front (its width as a share of the head's, and where its middle is, as
 * a share of the head's height from the bottom: set from the sheets), and its eyes and mouth (the crop's own 0..1
 * coordinates, y down: measured from the image, tests' scratch decals2.py) for the blink and talk overlays.
 */
interface Decal { url: string; aspect: number; w: number; cy: number; eyes: [number, number, number, number][]; mouth: [number, number, number, number]; lips?: [number, number];
  /** full lips drawn over the decal's thin smile in every row: the upper's colour, the lower's, the line between them */
  full?: [number, number, number] }
const DECALS: Partial<Record<FaceId, Decal>> = {
  chad: { url: chadUrl, aspect: 414 / 512, w: 0.92, cy: 0.43, eyes: [[0.1074, 0.1787, 0.4121, 0.4662], [0.5938, 0.1787, 0.9023, 0.4662]], mouth: [0.3164, 0.628, 0.707, 0.7343] },
  chadaline: { url: chadalineUrl, aspect: 314 / 512, w: 0.9, cy: 0.47, eyes: [[0.0195, 0.2325, 0.4238, 0.5955], [0.5781, 0.2325, 0.9805, 0.5955]], mouth: [0.3242, 0.7675, 0.6777, 0.9682], lips: [0x5e1418, 0xb8312e] },
  'danny-tran': { url: dannyUrl, aspect: 292 / 512, w: 0.94, cy: 0.5, eyes: [[0.1621, 0.3425, 0.3789, 0.6678], [0.6211, 0.3425, 0.8398, 0.6678]], mouth: [0.3438, 0.8322, 0.6562, 0.9658] },
  'jas-cruz': { url: jasUrl, aspect: 313 / 512, w: 0.9, cy: 0.48, eyes: [[0.0195, 0.2524, 0.3965, 0.6454], [0.6094, 0.2524, 0.9805, 0.6454]], mouth: [0.3027, 0.8243, 0.6992, 0.9649] },
  'kate-morgan': { url: kateUrl, aspect: 345 / 512, w: 0.9, cy: 0.47, eyes: [[0.0254, 0.2261, 0.3984, 0.6348], [0.6016, 0.2261, 0.9746, 0.6348]], mouth: [0.3027, 0.7942, 0.7012, 0.971], full: [0xbd5563, 0xd6737d, 0x5e1f2a] },
  'leila-farahani': { url: leilaUrl, aspect: 346 / 512, w: 0.9, cy: 0.47, eyes: [[0.0215, 0.2514, 0.3828, 0.6387], [0.6172, 0.2514, 0.9805, 0.6387]], mouth: [0.3086, 0.8295, 0.6875, 0.9711] },
  'marcus-bell': { url: marcusUrl, aspect: 452 / 512, w: 0.98, cy: 0.45, eyes: [[0.1621, 0.2345, 0.416, 0.4867], [0.584, 0.2345, 0.8379, 0.4867]], mouth: [0.3418, 0.677, 0.6582, 0.7522] },
};
/** where the eyes sit on the head (W units across from the middle, a share of the head's height up), for the glasses */
export function eyesOn(id: FaceId, aspectHead: number): { x: number; y: number } {
  const d = DECALS[id];
  if (!d) return { x: 0.205, y: 0.5 };
  const e = d.eyes[1], ex = ((e[0] + e[2]) / 2 - 0.5) * d.w, eyC = (e[1] + e[3]) / 2;
  const hFace = d.w * d.aspect / aspectHead;   // the decal's height as a share of the head's
  return { x: ex, y: d.cy + hFace / 2 - eyC * hFace };
}
/** where the mouth is on the head: a share of its height up */
export function mouthOn(id: FaceId, aspectHead: number): number {
  const d = DECALS[id]; if (!d) return 0.2;
  const h = d.w * d.aspect / aspectHead;
  return d.cy + h / 2 - ((d.mouth[1] + d.mouth[3]) / 2) * h;
}

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
type Ctx = CanvasRenderingContext2D;
function rrect(g: Ctx, x: number, y: number, w: number, h: number, r: number) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
}
const INK = '#1b1817';

/** the decal's rectangle in the cell (px, y down) for a head of this height/width */
function placed(d: Decal, aspectHead: number, cx0: number, cy0: number) {
  const inner = CELL - 2 * PAD, w = inner * d.w, h = w * d.aspect * (1 / aspectHead);
  // (the cell is square but the head's front is aspectHead tall: the cell's y is stretched by 1/aspectHead, so the
  // decal is drawn that much taller here and comes out at its own shape on the head)
  const x = cx0 + PAD + (inner - w) / 2, yMid = cy0 + PAD + inner * (1 - d.cy);
  return { x, y: yMid - h / 2, w, h };
}
/** the blink: the eyes' areas back to skin, a closed lid's curve across each */
function blink(g: Ctx, d: Decal, r: { x: number; y: number; w: number; h: number }, skin: number) {
  for (const e of d.eyes) {
    const x0 = r.x + e[0] * r.w, y0 = r.y + e[1] * r.h, x1 = r.x + e[2] * r.w, y1 = r.y + e[3] * r.h, ew = x1 - x0, eh = y1 - y0;
    g.fillStyle = hex(skin); rrect(g, x0 - 1, y0 - 1, ew + 2, eh + 2, eh * 0.3); g.fill();
    g.strokeStyle = INK; g.lineCap = 'round'; g.lineWidth = Math.max(2.2, eh * 0.16);
    const ym = y0 + eh * 0.58;
    g.beginPath(); g.moveTo(x0 + ew * 0.12, ym - eh * 0.04); g.quadraticCurveTo(x0 + ew / 2, ym + eh * 0.22, x1 - ew * 0.12, ym - eh * 0.04); g.stroke();
  }
}
/** talking: the mouth's area back to skin, an open mouth (a dark D, the upper teeth, the tongue) drawn there */
function talk(g: Ctx, d: Decal, r: { x: number; y: number; w: number; h: number }, skin: number) {
  const m = d.mouth, x0 = r.x + m[0] * r.w, y0 = r.y + m[1] * r.h, x1 = r.x + m[2] * r.w, y1 = r.y + m[3] * r.h;
  const mw = x1 - x0, mh = Math.max(y1 - y0, r.w * 0.07);
  g.fillStyle = hex(skin); rrect(g, x0 - 2, y0 - 2, mw + 4, (y1 - y0) + 4, 4); g.fill();
  if (d.full) fullLips(g, (x0 + x1) / 2, y0 + mh * 0.44, mw * 0.36, mh * 0.94, d.full, true);
  else openMouth(g, (x0 + x1) / 2, y0 + mh * 0.05, mw * 0.62, mh * 1.05, d.lips);
}
/** Kate's lips at rest (owner, 2026-12-21: "Bigger lips too"): the mouth's area back to skin, the full lips there */
function smile(g: Ctx, d: Decal, r: { x: number; y: number; w: number; h: number }, skin: number) {
  const m = d.mouth, x0 = r.x + m[0] * r.w, y0 = r.y + m[1] * r.h, mw = (m[2] - m[0]) * r.w, mh = (m[3] - m[1]) * r.h;
  g.fillStyle = hex(skin); rrect(g, x0 - 2, y0 - 2, mw + 4, mh + 4, 4); g.fill();
  fullLips(g, x0 + mw / 2, y0 + mh * 0.44, mw * 0.4, mh * 0.98, d.full!, false);
}
/** full lips round (cx, cy), half as wide as `hw` either side, `h` high: the upper with its bow, a fuller lower one with a
 *  small highlight, a darker line between them that turns up at the corners (half a smile); `open`: the line parted, teeth
 *  and tongue between the same two lips */
function fullLips(g: Ctx, cx: number, cy: number, hw: number, h: number, c: [number, number, number], open: boolean) {
  const up = cy - h * (open ? 0.18 : 0.26), X = (u: number) => cx + u * hw, Y = (v: number) => cy + v * h, low = open ? 0.86 : 0.6, top = open ? 0.56 : 0.42;
  /** the line the lips meet on, a corner to the other; `sag` its middle */
  const line = (sag: number, back = false) => { const a = back ? 1 : -1; g.quadraticCurveTo(X(a * -0.02), up + (Y(sag) - up) * 2, X(-a), up); };
  g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
  // the lower lip, then the upper over it
  g.beginPath(); g.moveTo(X(-1), up); g.bezierCurveTo(X(-0.72), Y(low * 1.12), X(-0.3), Y(low), X(0), Y(low)); g.bezierCurveTo(X(0.3), Y(low), X(0.72), Y(low * 1.12), X(1), up); g.closePath();
  g.fillStyle = hex(c[1]); g.fill(); g.lineWidth = 1.6; g.strokeStyle = hex(c[2]); g.globalAlpha = 0.55; g.stroke(); g.globalAlpha = 1;
  g.beginPath(); g.moveTo(X(-1), up); g.bezierCurveTo(X(-0.7), Y(-top * 0.86), X(-0.42), Y(-top * 1.12), X(-0.2), Y(-top)); g.quadraticCurveTo(X(-0.08), Y(-top * 0.94), X(0), Y(-top * 0.7));
  g.quadraticCurveTo(X(0.08), Y(-top * 0.94), X(0.2), Y(-top)); g.bezierCurveTo(X(0.42), Y(-top * 1.12), X(0.7), Y(-top * 0.86), X(1), up); line(open ? 0.02 : 0.12, true); g.closePath();
  g.fillStyle = hex(c[0]); g.fill(); g.globalAlpha = 0.55; g.stroke(); g.globalAlpha = 1;
  if (open) {
    g.beginPath(); g.moveTo(X(-0.82), up + h * 0.04); g.quadraticCurveTo(cx, Y(0.02) + (Y(0.02) - up) * 0.6, X(0.82), up + h * 0.04); g.bezierCurveTo(X(0.6), Y(0.5), X(0.3), Y(0.52), X(0), Y(0.52)); g.bezierCurveTo(X(-0.3), Y(0.52), X(-0.6), Y(0.5), X(-0.82), up + h * 0.04); g.closePath();
    g.fillStyle = '#3a1218'; g.fill(); g.lineWidth = 2.4; g.strokeStyle = hex(c[2]); g.stroke();
    g.save(); g.clip(); g.fillStyle = '#f6f3ee'; g.fillRect(X(-0.7), up, hw * 1.4, h * 0.27); g.fillStyle = '#c4555a'; g.beginPath(); g.ellipse(cx, Y(0.54), hw * 0.42, h * 0.17, 0, 0, Math.PI * 2); g.fill(); g.restore();
  } else {
    // the line, past the corners by a touch, up
    g.beginPath(); g.moveTo(X(-1.09), up - h * 0.1); g.lineTo(X(-1), up); line(0.12); g.lineTo(X(1.09), up - h * 0.1); g.lineWidth = 2.6; g.strokeStyle = hex(c[2]); g.stroke();
  }
  g.fillStyle = 'rgba(255, 236, 232, 0.8)'; g.beginPath(); g.ellipse(X(-0.22), Y(open ? 0.69 : 0.36), hw * 0.17, h * 0.045, -0.08, 0, Math.PI * 2); g.fill();
  g.restore();
}
function openMouth(g: Ctx, cx: number, top: number, w: number, h: number, lips?: [number, number]) {
  g.save();
  g.beginPath(); g.moveTo(cx - w / 2, top); g.quadraticCurveTo(cx, top + h * 0.12, cx + w / 2, top); g.quadraticCurveTo(cx + w * 0.42, top + h, cx, top + h); g.quadraticCurveTo(cx - w * 0.42, top + h, cx - w / 2, top); g.closePath();
  g.fillStyle = hex(lips ? lips[0] : 0x3a1718); g.fill();
  g.save(); g.clip();
  g.fillStyle = '#f6f3ee'; g.fillRect(cx - w / 2, top, w, h * 0.26);
  g.fillStyle = '#c4555a'; g.beginPath(); g.ellipse(cx, top + h * 0.95, w * 0.28, h * 0.32, 0, 0, Math.PI * 2); g.fill();
  g.restore();
  g.lineJoin = 'round'; g.lineWidth = lips ? 3 : 2; g.strokeStyle = lips ? hex(lips[1]) : INK; g.stroke();
  g.restore();
}

/** a heart centred at (cx, cy), s across: pink-red, a darker rim, a small white highlight on its upper left lobe */
function heart(g: Ctx, cx: number, cy: number, s: number) {
  const w = s, h = s * 0.92, top = cy - h * 0.42;
  g.save();
  g.beginPath();
  g.moveTo(cx, top + h * 0.26);
  g.bezierCurveTo(cx - w * 0.06, top - h * 0.06, cx - w * 0.5, top - h * 0.04, cx - w * 0.5, top + h * 0.3);
  g.bezierCurveTo(cx - w * 0.5, top + h * 0.6, cx - w * 0.16, top + h * 0.78, cx, top + h);
  g.bezierCurveTo(cx + w * 0.16, top + h * 0.78, cx + w * 0.5, top + h * 0.6, cx + w * 0.5, top + h * 0.3);
  g.bezierCurveTo(cx + w * 0.5, top - h * 0.04, cx + w * 0.06, top - h * 0.06, cx, top + h * 0.26);
  g.closePath();
  const gr = g.createLinearGradient(cx, top, cx, top + h);
  gr.addColorStop(0, '#ff5a7a'); gr.addColorStop(1, '#d81e45');
  g.fillStyle = gr; g.fill();
  g.lineJoin = 'round'; g.lineWidth = Math.max(2, s * 0.07); g.strokeStyle = '#7a0f26'; g.stroke();
  g.fillStyle = 'rgba(255, 255, 255, 0.92)';
  g.beginPath(); g.ellipse(cx - w * 0.24, top + h * 0.2, w * 0.1, h * 0.07, -0.6, 0, Math.PI * 2); g.fill();
  g.restore();
}
/** heart eyes over a decal: each eye's area back to skin, a heart a little larger than the eye drawn there */
function hearts(g: Ctx, d: Decal, r: { x: number; y: number; w: number; h: number }, skin: number) {
  for (const e of d.eyes) {
    const x0 = r.x + e[0] * r.w, y0 = r.y + e[1] * r.h, x1 = r.x + e[2] * r.w, y1 = r.y + e[3] * r.h, ew = x1 - x0, eh = y1 - y0;
    g.fillStyle = hex(skin); rrect(g, x0 - 1, y0 - 1, ew + 2, eh + 2, eh * 0.3); g.fill();
    heart(g, (x0 + x1) / 2, (y0 + y1) / 2, Math.max(ew, eh) * 1.08);
  }
}

/** Mateo: the shared simple face, drawn in the decals' style (his decal wasn't sent) */
function simpleFace(g: Ctx, cx0: number, cy0: number, aspectHead: number, row: number) {
  const inner = CELL - 2 * PAD, sx = inner, sy = inner / aspectHead;
  // face units: x -0.5..0.5 across the head, y 0..aspectHead up from the head's bottom (W units)
  const X = (x: number) => cx0 + PAD + inner / 2 + x * sx, Y = (y: number) => cy0 + PAD + inner - y * sy;
  g.save();
  g.lineCap = 'round'; g.lineJoin = 'round';
  // the brows: thick rounded slabs, lower at the inner end
  g.fillStyle = INK;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(X(s * 0.1), Y(0.585)); g.lineTo(X(s * 0.33), Y(0.655)); g.quadraticCurveTo(X(s * 0.355), Y(0.66), X(s * 0.35), Y(0.625));
    g.lineTo(X(s * 0.34), Y(0.6)); g.lineTo(X(s * 0.115), Y(0.535)); g.quadraticCurveTo(X(s * 0.09), Y(0.54), X(s * 0.1), Y(0.585));
    g.fill();
  }
  // the eyes: rounded squares with a black rim; a big dark iris toward the image's right, a round highlight
  for (const s of [-1, 1]) {
    const cx = X(s * 0.2), cy = Y(0.44), w = 0.16 * sx, h = 0.15 * sy;
    if (row === 3 || row === 4) { heart(g, cx, cy, Math.max(w, h) * 1.15); continue; }
    if (row === 1) {
      g.strokeStyle = INK; g.lineWidth = h * 0.16;
      g.beginPath(); g.moveTo(cx - w * 0.38, cy); g.quadraticCurveTo(cx, cy + h * 0.25, cx + w * 0.38, cy); g.stroke();
      continue;
    }
    g.fillStyle = INK; rrect(g, cx - w / 2 - 3, cy - h / 2 - 3, w + 6, h + 6, h * 0.42); g.fill();
    g.fillStyle = '#ffffff'; rrect(g, cx - w / 2, cy - h / 2, w, h, h * 0.36); g.fill();
    g.save(); rrect(g, cx - w / 2, cy - h / 2, w, h, h * 0.36); g.clip();
    g.fillStyle = INK; g.beginPath(); g.ellipse(cx + w * 0.16, cy + h * 0.02, w * 0.3, h * 0.44, 0, 0, Math.PI * 2); g.fill();
    g.restore();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(cx + w * 0.06, cy - h * 0.18, h * 0.12, 0, Math.PI * 2); g.fill();
  }
  // a small nose, a smile with curled ends (or open, talking)
  g.strokeStyle = INK; g.lineWidth = 3.2;
  g.beginPath(); g.moveTo(X(-0.03), Y(0.3)); g.quadraticCurveTo(X(0), Y(0.285), X(0.03), Y(0.3)); g.stroke();
  if (row === 2 || row === 4) openMouth(g, X(0), Y(0.22), 0.16 * sx, 0.1 * sy);
  else {
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(X(-0.11), Y(0.215)); g.quadraticCurveTo(X(0), Y(0.15), X(0.11), Y(0.215)); g.stroke();
    for (const s of [-1, 1]) { g.lineWidth = 3.4; g.beginPath(); g.moveTo(X(s * 0.11), Y(0.215)); g.lineTo(X(s * 0.128), Y(0.232)); g.stroke(); }
  }
  g.restore();
}

// ------------------------------------------------------------------------------------------------ the atlas
// (2026-12-27; the owner: "fix chads face as it looks blacked out") The sheet was a canvas, painted a slice at a time while the place
// loads. An iPhone that empties the page's canvases in the middle of that left the front of his head black, and his suit and shirt
// with it: every point of a body samples the sheet's white. It is bytes of our own now, white and skin from the first moment. Only the
// printed decals pass through a canvas, a cell at a time, and a cell that can't be read stays bare skin until it can (own-pixels.ts).
let atlas: THREE.DataTexture | null = null, ready: Promise<void> = Promise.resolve();
/** the decals drawn into the atlas (they load asynchronously; the cells are bare skin until then) */
export const facesReady = () => ready;
/** the shared atlas (made once, on first use); null where there is no canvas (a build worker: geometry only) */
export function faceAtlas(specs: Record<FaceId, { skin: number; aspect: number }>, hair = 0x101013): THREE.DataTexture | null {
  if (atlas) return atlas;
  if (typeof document === 'undefined') return null;
  const sheet = new Uint8Array(AW * AH * 4).fill(255), texels = new Uint32Array(sheet.buffer);
  for (const [col, id] of ids.entries()) {
    const s = specs[id].skin, skin = new Uint32Array(new Uint8Array([s >> 16, s >> 8, s, 255]).buffer)[0];
    for (let y = 0; y < EXPRESSIONS * CELL; y++) texels.fill(skin, y * AW + col * CELL, y * AW + (col + 1) * CELL);
  }
  /** a rectangle of colours onto the sheet; fewer of them than its pixels (the first coat): each as a block */
  const put = (p: Patch) => {
    const from = new Uint32Array(p.rgb.buffer), k = p.w / p.W;
    for (let y = 0, was = -1; y < p.h; y++) {
      const to = (p.y + y) * AW + p.x, row = Math.floor(y / k) * p.W;
      if (k === 1) texels.set(from.subarray(row, row + p.W), to);
      else if (row === was) texels.copyWithin(to, to - AW, to - AW + p.w);
      else for (let i = 0; i < p.W; i++) texels.fill(from[row + i], to + i * k, to + (i + 1) * k);
      was = row;
    }
  };
  // (Chad's sculpted head's paint, in the white row beside the point the bodies sample: sculpt-skin.ts. A coarse coat at once, about a
  // hundredth of a second, so the back of his head is never bare; then the fine one a slice at a time between frames, so that
  // meeting the first person on foot never holds a frame)
  // (only where there is room for it: on another character's narrow sheet it would lie over the white point every body samples)
  const whole = ids.includes('chad');
  if (whole) for (const p of skinPaint(specs.chad.skin, hair, 8)) if (p) put(p);
  let since = performance.now();
  const breathe = async () => { if (performance.now() - since > 5) { await new Promise((go) => setTimeout(go)); since = performance.now(); } };
  const painted = (async () => { if (whole) for (const p of skinPaint(specs.chad.skin, hair)) { if (p) put(p); await breathe(); } })();
  const t = new THREE.DataTexture(sheet, AW, AH, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.flipY = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true;
  t.name = 'blocky-faces'; t.needsUpdate = true;
  /** one cell, painted over its character's skin on a canvas of its own size: now, or as soon as it can be */
  const cell = (col: number, row: number, paint: (g: Ctx) => void) => {
    let late = false;
    untilDone(() => {
      const d = ownPixels(CELL, CELL, (g) => { g.fillStyle = hex(specs[ids[col]].skin); g.fillRect(0, 0, CELL, CELL); paint(g); }, true);
      if (d) put({ x: col * CELL, y: row * CELL, w: CELL, h: CELL, W: CELL, H: CELL, rgb: d.data });
      if (d && late) t.needsUpdate = true;
      return !(late = !d);
    });
  };
  const own = ids.indexOf('mateo-reyes');
  if (own >= 0) for (let row = 0; row < EXPRESSIONS; row++) cell(own, row, (g) => simpleFace(g, 0, 0, specs['mateo-reyes'].aspect, row));
  const decal = (id: FaceId, col: number, wait = 500): Promise<void> => {
    const d = DECALS[id]; if (!d) return Promise.resolve();
    const img = new Image();
    img.src = d.url;
    return img.decode().then(async () => {
      const r = placed(d, specs[id].aspect, 0, 0);
      for (let row = 0; row < EXPRESSIONS; row++) {
        await breathe();
        cell(col, row, (g) => {
          g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
          g.drawImage(img, r.x, r.y, r.w, r.h);
          if (d.full && row !== 2 && row !== 4) smile(g, d, r, specs[id].skin);
          if (row === 1) blink(g, d, r, specs[id].skin);
          if (row === 2 || row === 4) talk(g, d, r, specs[id].skin);
          if (row === 3 || row === 4) hearts(g, d, r, specs[id].skin);
        });
      }
      t.needsUpdate = true;
    }, () => { setTimeout(() => void decal(id, col, Math.min(8000, wait * 2)), wait); });   // (not read: the cells are bare skin until it is)
  };
  ready = Promise.all([painted, ...ids.map((id, col) => decal(id, col))]).then(() => { t.needsUpdate = true; });
  atlas = t;
  return t;
}
