// Vega & Vinnie's own code-painted art (ours; the bar was Stoppage Time until 2026-11-16): the script wordmark, the
// blade sign, the pylon, the wings mural (our own wording), the strip's tenant bands, the lot's signs, the still
// "SIMULATED" test card the screens show in S1, and one atlas for the boards, the pictograms and the signs. Every
// string drawn here is plain and honest: nothing says the screens or the crowd are anything but simulated.
import { canvasTex, rand } from '../../engine/geom';
import { repaint } from '../../../game/render/own-pixels';
import { BAR_NAME, BAR_SIGN, BAR_LINE, BAR_PYLON_LINE, PALETTE } from './brand';
import { LEAGUES } from '../../engine/sim/leagues';

const SANS = '"Avenir Next", "Segoe UI", system-ui, Arial, sans-serif';
const WIDE = '"Arial Black", "Helvetica Neue", Arial, sans-serif';
/** the script: a system script face where the device has one, else an italic serif (no web font is loaded) */
const SERIF = 'Georgia, "Times New Roman", "DejaVu Serif", "Liberation Serif", serif';
const NAVY = '#1f2a44';

/** a rounded rectangle path */
function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
/** "+n" in dot-matrix LED digits (5 x 7 dots each), lime on dark */
const DOTS: Record<string, string[]> = {
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'], '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'], '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
};
export function dotText(g: CanvasRenderingContext2D, text: string, x: number, y: number, dot: number, on: string, off: string) {
  let cx = x;
  for (const ch of text) {
    const rows = DOTS[ch]; if (!rows) { cx += dot * 3; continue; }
    for (let j = 0; j < 7; j++) for (let i = 0; i < 5; i++) {
      g.fillStyle = rows[j][i] === '1' ? on : off;
      g.beginPath(); g.arc(cx + i * dot + dot / 2, y + j * dot + dot / 2, dot * 0.38, 0, Math.PI * 2); g.fill();
    }
    cx += dot * 6;
  }
}

/** the wordmark texture holds two signs: the front's script wordmark in its top band and, under it, the board on the
 *  wall that faces the lot (owner, 2026-11-30: getting out of the car faced a blank wall). Canvas pixels, and their UVs */
const WM = { w: 2048, h: 1396, band: 300 }, LOT = { x: 0, y: 316, w: 1600, h: 496 };
/** (owner, 2026-12-08 ~6:25 PM PT: "the front needs to match more like this") the storefront's lettering, under the lot
 *  board: 2048 x 560 px on a clear ground, for the 8.6 m x 2.35 m quad on the charcoal wall over the main door. It
 *  replaces the patio gate's long banner (2048 x 400 here, 2026-12-08 to the storefront), which is gone */
const STORE = { x: 0, y: 828, w: 2048, h: 560 };
export const WORD_UV = {
  front: { u0: 0, v0: 1 - WM.band / WM.h, u1: 1, v1: 1 },
  lot: { u0: LOT.x / WM.w, v0: 1 - (LOT.y + LOT.h) / WM.h, u1: (LOT.x + LOT.w) / WM.w, v1: 1 - LOT.y / WM.h },
  store: { u0: STORE.x / WM.w, v0: 1 - (STORE.y + STORE.h) / WM.h, u1: (STORE.x + STORE.w) / WM.w, v1: 1 - STORE.y / WM.h },
};
/** the storefront lettering's width over its height */
export const STORE_ASPECT = STORE.w / STORE.h;
/** the lot board's width over its height */
export const LOT_SIGN_ASPECT = LOT.w / LOT.h;
/** text centred on (cx, y), stretched across to span w (the fonts differ by device, so the width is measured, and
 *  the stretch kept between lo and hi of the letters' own width) */
function spanText(g: CanvasRenderingContext2D, text: string, cx: number, y: number, w: number, lo = 0.8, hi = 1.9) {
  const k = Math.min(hi, Math.max(lo, w / (g.measureText(text).width || 1)));
  g.save(); g.translate(cx, y); g.scale(k, 1); g.fillText(text, 0, 0); g.restore();
}

/** our own script hand (2026-11-23, the art review: the canvas fell back to a sans italic where the device has no script
 *  face, as headless Chromium and most Android phones don't): each letter is a few cubic Bezier strokes (design units:
 *  x-height 100, cap and ascender 180, descender -105, y up), drawn with a broad nib held at 40 degrees, so the strokes
 *  swell and thin as a pen's do, then slanted. Only the letters our signs use are drawn. */
const GLYPHS: Record<string, { w: number; s: number[][] }> = {
  V: { w: 165, s: [[-5, 150, 0, 185, 35, 192, 45, 165, 55, 140, 60, 70, 72, 0, 92, 70, 122, 150, 162, 182, 172, 190, 186, 182, 176, 170]] },
  T: { w: 128, s: [[-10, 160, 20, 186, 80, 168, 120, 178, 150, 184, 170, 190, 182, 174], [96, 178, 86, 120, 72, 40, 56, 0, 46, -14, 26, -10, 20, 6]] },
  F: { w: 128, s: [[-10, 160, 20, 186, 80, 168, 120, 178, 150, 184, 170, 190, 182, 174], [96, 178, 86, 120, 72, 40, 56, 0, 46, -14, 26, -10, 20, 6], [48, 92, 70, 100, 96, 100, 112, 96]] },
  e: { w: 90, s: [[0, 20, 25, 30, 60, 60, 62, 85, 62, 106, 30, 106, 22, 80, 12, 50, 20, 4, 45, 0, 62, -3, 78, 10, 90, 25]] },
  a: { w: 104, s: [[0, 20, 20, 35, 45, 80, 76, 96, 60, 106, 15, 96, 12, 46, 10, 10, 40, 0, 60, 25, 70, 40, 75, 70, 78, 98, 74, 60, 70, 20, 78, 5, 84, -4, 95, 8, 104, 25]] },
  g: { w: 104, s: [[0, 20, 20, 35, 45, 80, 76, 96, 60, 106, 15, 96, 12, 46, 10, 10, 40, 0, 60, 25, 70, 40, 75, 70, 78, 98, 76, 40, 74, -40, 60, -80, 48, -106, 10, -100, 20, -66, 30, -36, 75, -10, 104, 25]] },
  i: { w: 62, s: [[0, 20, 15, 40, 28, 75, 32, 100, 28, 65, 22, 25, 30, 6, 38, -4, 52, 8, 62, 25], [30, 138, 32, 141, 35, 144, 37, 148]] },
  n: { w: 100, s: [[0, 20, 12, 45, 18, 80, 22, 100, 20, 65, 18, 30, 16, 0, 24, 45, 40, 95, 62, 98, 82, 100, 80, 60, 76, 30, 72, 5, 85, -2, 100, 25]] },
  s: { w: 84, s: [[0, 20, 15, 45, 30, 80, 40, 106, 56, 85, 70, 60, 65, 30, 60, 0, 20, -5, 10, 15, 25, 5, 60, 5, 84, 25]] },
  h: { w: 102, s: [[0, 20, 30, 60, 60, 150, 50, 175, 40, 190, 20, 170, 22, 130, 24, 80, 22, 30, 18, 0, 26, 45, 42, 95, 64, 98, 84, 100, 82, 60, 78, 30, 74, 5, 87, -2, 102, 25]] },
  l: { w: 70, s: [[0, 20, 30, 60, 60, 150, 50, 175, 40, 190, 18, 170, 22, 120, 26, 60, 24, 20, 36, 4, 48, -6, 60, 10, 70, 25]] },
  k: { w: 102, s: [[0, 20, 30, 60, 60, 150, 50, 175, 40, 190, 20, 170, 22, 130, 24, 80, 22, 30, 18, 0], [20, 45, 45, 95, 85, 100, 70, 70, 60, 55, 40, 50, 30, 48, 55, 40, 60, 10, 75, 3, 88, 0, 95, 12, 102, 25]] },
  t: { w: 66, s: [[0, 20, 15, 50, 30, 120, 35, 160, 30, 110, 25, 40, 32, 8, 40, -4, 55, 8, 66, 25], [8, 100, 25, 104, 45, 105, 62, 102]] },
  '&': { w: 128, s: [[96, 46, 80, 10, 50, -5, 30, 5, 5, 20, 10, 60, 45, 85, 80, 110, 75, 170, 45, 170, 15, 168, 15, 130, 35, 100, 60, 60, 90, 20, 124, 0]] },
  '’': { w: 34, s: [[26, 182, 30, 178, 28, 164, 14, 144]] },
  "'": { w: 34, s: [[26, 182, 30, 178, 28, 164, 14, 144]] },
  ' ': { w: 52, s: [] },
};
/** the script's strokes as lines, for a sign built of light rather than painted (the drive's own boards): each stroke a
 *  polyline of x y pairs in units of the capitals' height, centred on 0, the baseline at 0, y up */
export function scriptLines(text: string, steps = 3): number[][] {
  const glyphs = [...text].map((c) => GLYPHS[c] ?? GLYPHS[' ']), total = glyphs.reduce((a, q) => a + q.w + 4, -4), out: number[][] = [];
  let ox = -total / 2 - 10.4;
  for (const q of glyphs) {
    for (const s of q.s) {
      const line: number[] = [];
      for (let i = 0; i + 7 < s.length; i += 6) for (let j = i ? 1 : 0; j <= steps; j++) {
        const t = j / steps, u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
        const at = (o: number) => k[0] * s[i + o] + k[1] * s[i + 2 + o] + k[2] * s[i + 4 + o] + k[3] * s[i + 6 + o];
        line.push((ox + at(0) + 0.26 * at(1)) / 180, at(1) / 180);
      }
      out.push(line);
    }
    ox += q.w + 4;
  }
  return out;
}

/** text in our script hand, centred on x with its baseline at y; `cap` is the capitals' height in pixels; `glow` a warm
 *  halo's blur in pixels (0 for none) */
export function scriptText(g: CanvasRenderingContext2D, text: string, x: number, y: number, cap: number, fill: string, glow = 0) {
  const k = cap / 180, nibW = 21 * k, nibT = 4.6 * k, ang = (-40 * Math.PI) / 180, slant = 0.26, gap = 4;
  const glyphs = [...text].map((c) => GLYPHS[c] ?? GLYPHS[' ']);
  const total = glyphs.reduce((a, q) => a + q.w + gap, -gap) * k;
  const path = new Path2D();
  let ox = x - total / 2 - slant * 40 * k;
  for (const q of glyphs) {
    for (const st of q.s) for (let i = 0; i + 7 < st.length; i += 6) {
      const [x0, y0, x1, y1, x2, y2, x3, y3] = st.slice(i, i + 8);
      const n = Math.max(8, Math.ceil(Math.hypot(x3 - x0, y3 - y0) / 2.2));
      for (let j = 0; j <= n; j++) {
        const t = j / n, u = 1 - t;
        const px = u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, py = u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3;
        const cx = ox + (px + slant * py) * k, cy = y - py * k;
        path.moveTo(cx + Math.cos(ang) * nibW / 2, cy + Math.sin(ang) * nibW / 2);
        path.ellipse(cx, cy, nibW / 2, nibT / 2, ang, 0, Math.PI * 2);
      }
    }
    ox += (q.w + gap) * k;
  }
  g.save(); g.fillStyle = fill;
  if (glow > 0) { g.shadowColor = 'rgba(255,214,150,0.85)'; g.shadowBlur = glow; g.fill(path); g.shadowBlur = 0; }
  g.fill(path); g.restore();
}

/** the wordmark on the black facade (the owner's front photo): "Vega & Vinnie's" in our cream script and "SPORTS BAR &
 *  CANTINA" in cream serif capitals under it, on a clear ground (a warm halo is the emissive part at night), in the
 *  canvas's top 2048 x 300, drawn over the 11.5 m x 1.68 m quad over the door; and, under it, the lot board: the
 *  same script and line on a black panel with a cream rule, and an arrow to the entrance round the corner */
export function wordmarkTex() {
  return canvasTex(WM.w, WM.h, function* (g, w) {
    const h = WM.band;
    g.clearRect(0, 0, WM.w, WM.h);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    scriptText(g, BAR_SIGN, w / 2, 160, 140, PALETTE.cream, 18);
    g.font = `500 76px ${SERIF}`; g.fillStyle = PALETTE.cream;
    g.save(); g.translate(w / 2, h - 20); g.scale(1.08, 1);
    g.shadowColor = 'rgba(255,214,150,0.8)'; g.shadowBlur = 12; g.fillText(BAR_LINE.toUpperCase(), 0, 0); g.shadowBlur = 0; g.fillText(BAR_LINE.toUpperCase(), 0, 0);
    g.restore();

    yield;
    // the lot board (its own corner of the canvas, clear of the band above so the two never bleed into each other):
    // black like the facade, a cream line round it; the way in is round the corner to the left of anyone facing it
    g.save(); g.translate(LOT.x, LOT.y);
    const W = LOT.w, H = LOT.h, ax = 262;
    rr(g, 8, 8, W - 16, H - 16, 30); g.fillStyle = '#141315'; g.fill(); g.lineWidth = 6; g.strokeStyle = PALETTE.cream; g.stroke();
    g.strokeStyle = PALETTE.cream; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 30;
    g.beginPath(); g.moveTo(ax + 150, 196); g.lineTo(ax - 150, 196); g.stroke();
    g.beginPath(); g.moveTo(ax - 62, 108); g.lineTo(ax - 150, 196); g.lineTo(ax - 62, 284); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = PALETTE.cream;
    g.font = `600 62px ${SERIF}`; spanText(g, 'ENTRANCE', ax, 400, 360, 0.8, 1.5);
    g.globalAlpha = 0.7; g.fillRect(516, 70, 3, H - 140); g.globalAlpha = 1;
    yield; scriptText(g, BAR_SIGN, 1046, 262, 124, PALETTE.cream, 16); yield;
    g.font = `500 60px ${SERIF}`; g.fillStyle = PALETTE.cream;
    g.shadowColor = 'rgba(255,214,150,0.8)'; g.shadowBlur = 10; spanText(g, BAR_LINE.toUpperCase(), 1046, H - 70, 800, 0.8, 1.5);
    g.shadowBlur = 0; spanText(g, BAR_LINE.toUpperCase(), 1046, H - 70, 800, 0.8, 1.5);
    g.restore();

    yield;
    // the storefront (2026-12-08, the owner's storefront ref): the script name large in cream and the line in serif
    // capitals under it, on a clear ground (the charcoal wall shows through), a warm halo as on the front's band; a short
    // cream rule either side of the line
    g.save(); g.translate(STORE.x, STORE.y);
    { const W = STORE.w, H = STORE.h;
      g.clearRect(0, 0, W, H);
      g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      scriptText(g, BAR_SIGN, W / 2, 270, 210, PALETTE.cream, 20); yield;
      g.font = `500 112px ${SERIF}`; g.fillStyle = PALETTE.cream;
      g.shadowColor = 'rgba(255,214,150,0.8)'; g.shadowBlur = 12; spanText(g, BAR_LINE.toUpperCase(), W / 2, H - 40, 1480, 0.8, 1.4);
      g.shadowBlur = 0; spanText(g, BAR_LINE.toUpperCase(), W / 2, H - 40, 1480, 0.8, 1.4); }
    g.restore();
  });
}

/** the blade sign's face: black, the script name in cream, OPEN or the closed notice under it. `draw(n, closed)` keeps
 *  the page's old call (n was Stoppage Time's added-time count, unused now) */
export function bladeTex() {
  const paint = (closed: string | null) => (g: CanvasRenderingContext2D) => {
    g.fillStyle = PALETTE.facade; g.fillRect(0, 0, 256, 512);
    rr(g, 14, 14, 228, 484, 22); g.lineWidth = 5; g.strokeStyle = PALETTE.cream; g.stroke();
    g.fillStyle = PALETTE.cream; g.textAlign = 'center';
    scriptText(g, 'Vega &', 128, 120, 56, PALETTE.cream); scriptText(g, 'Vinnie’s', 128, 200, 56, PALETTE.cream); g.fillStyle = PALETTE.cream;
    g.font = `500 22px ${SERIF}`; g.fillText('SPORTS BAR', 128, 250); g.fillText('& CANTINA', 128, 278);
    if (closed) { g.font = `700 30px ${SANS}`; g.fillText('Closed', 128, 370); g.font = `600 22px ${SANS}`; g.fillText(closed, 128, 408); }
    else { rr(g, 52, 330, 152, 70, 10); g.fillStyle = '#b8322a'; g.fill(); g.fillStyle = PALETTE.cream; g.font = `700 40px ${SERIF}`; g.fillText('OPEN', 128, 380); }
  };
  const tex = canvasTex(256, 512, paint(null)); let last: string | null = null;
  return { tex, draw: (_n: number, closed: string | null) => { if (closed !== last && repaint(tex, 256, 512, paint(closed))) last = closed; } };
}

/** the still test card every screen shows in S1: our colour bars, the glyph and a SIMULATED tag in the corner */
export function testCardTex(w = 1024, h = 576) {
  return canvasTex(w, h, (g) => {
    const bars = [PALETTE.chalk, PALETTE.lime, '#3fd0c0', '#4fbf4a', PALETTE.coral, '#e0405a', '#3a4fd8', PALETTE.violet];
    bars.forEach((c, i) => { g.fillStyle = c; g.fillRect((i * w) / bars.length, 0, w / bars.length + 1, h * 0.62); });
    for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#101010' : '#e8e8e8'; g.fillRect((i * w) / 16, h * 0.62, w / 16 + 1, h * 0.08); }
    const grd = g.createLinearGradient(0, 0, w, 0); grd.addColorStop(0, '#000'); grd.addColorStop(1, '#fff');
    g.fillStyle = grd; g.fillRect(0, h * 0.7, w, h * 0.3);
    // the glyph in the middle: the "+3" added-time board
    rr(g, w * 0.32, h * 0.16, w * 0.36, h * 0.42, 26); g.fillStyle = 'rgba(14,12,32,0.94)'; g.fill(); g.lineWidth = 6; g.strokeStyle = PALETTE.lime; g.stroke();
    dotText(g, '+3', w * 0.32 + 52, h * 0.16 + 30, w * 0.0225, PALETTE.lime, '#203010');
    g.fillStyle = PALETTE.chalk; g.font = `800 ${Math.round(h * 0.06)}px ${WIDE}`; g.textAlign = 'center';
    g.fillText(BAR_NAME.toUpperCase(), w / 2, h * 0.84);
    g.font = `600 ${Math.round(h * 0.04)}px ${SANS}`; g.fillText('Fictional leagues · simulated matches', w / 2, h * 0.92);
    // the SIMULATED corner tag, in every frame
    rr(g, w - 248, 18, 230, 48, 10); g.fillStyle = 'rgba(10,10,20,0.85)'; g.fill();
    g.fillStyle = PALETTE.lime; g.font = `800 28px ${SANS}`; g.textAlign = 'center'; g.fillText('SIMULATED', w - 133, 52);
  });
}

/** where each piece sits in the atlas (UV rects, v up) */
export interface UV { u0: number; v0: number; u1: number; v1: number }
const R = (x: number, y: number, w: number, h: number, S = 1024, T = 2048): UV => ({ u0: x / S, v0: 1 - (y + h) / T, u1: (x + w) / S, v1: 1 - y / T });
export const ATLAS = {
  chalkboard: R(0, 0, 512, 360), rules: R(512, 0, 512, 200), restroom: R(512, 200, 160, 160), exit: R(672, 200, 200, 90),
  // (2026-12-01) the darts' chalk scoreboard, in the free corner beside the exit sign
  score: R(880, 204, 76, 152),
  dartboard: R(0, 360, 256, 256), kitchen: R(256, 360, 384, 200), scarves: R(0, 640, 1024, 120), menu: R(640, 360, 384, 260), plate: R(0, 780, 512, 120),
  // the outside (the owner's 13 photos; our own art and wording): the lower half of the atlas
  veneer: R(0, 900, 1024, 124), mural: R(0, 1024, 1024, 384), shield: R(0, 1408, 384, 400), openBoard: R(384, 1408, 384, 96), menuPanel: R(384, 1504, 384, 304),
  wines: R(768, 1408, 128, 288), aframe: R(896, 1408, 128, 192), ada: R(896, 1600, 128, 128), adaStall: R(768, 1696, 128, 112),
  tenants: [0, 1, 2, 3, 4, 5, 6, 7].map((k) => R((k % 4) * 256, 1808 + Math.floor(k / 4) * 56, 256, 56)),
  parking: R(0, 1920, 160, 128), access: R(160, 1920, 192, 72), backflow: R(352, 1920, 96, 48), hvac: R(448, 1920, 128, 96), stucco: R(576, 1920, 448, 128),
};
/** the strip's other tenants: generic trades in our own plain words, no real business's name or mark */
export const TENANTS = ['NUTRITION & WELLNESS', 'DRY CLEANERS', 'TAX & NOTARY', 'PHONE REPAIR', 'NAIL STUDIO', 'BARBER', 'DENTAL OFFICE', 'INSURANCE'];
export function signsAtlas() {
  return canvasTex(1024, 2048, function* (g) {
    g.fillStyle = '#222'; g.fillRect(0, 0, 1024, 2048);
    // the chalkboard: "On the screens tonight" (S2a writes the fictional fixtures)
    g.fillStyle = '#20262a'; g.fillRect(0, 0, 512, 360); g.strokeStyle = '#7a5a3a'; g.lineWidth = 14; g.strokeRect(7, 7, 498, 346);
    g.fillStyle = PALETTE.chalk; g.textAlign = 'center'; g.font = `700 34px ${SANS}`; g.fillText('ON THE SCREENS', 256, 64); g.fillText('TONIGHT', 256, 104);
    g.fillStyle = PALETTE.lime; g.fillRect(150, 122, 212, 4);
    g.fillStyle = PALETTE.chalk; g.font = `500 26px ${SANS}`;
    ['Fictional leagues', 'simulated matches', 'Big screen · patio · bar', 'Ask for the TV guide'].forEach((t, i) => g.fillText(t, 256, 176 + i * 42));
    // the house rules
    g.fillStyle = PALETTE.violet; g.fillRect(512, 0, 512, 200);
    g.fillStyle = PALETTE.chalk; g.font = `800 30px ${WIDE}`; g.fillText('HOUSE RULES', 768, 58);
    g.font = `600 30px ${SANS}`; g.fillStyle = PALETTE.lime; g.fillText('Be kind · Drink water', 768, 118); g.fillText('Get home safe', 768, 160);
    yield;
    // our own restroom pictogram (a plain person in a circle)
    g.fillStyle = '#2a2740'; g.fillRect(512, 200, 160, 160);
    g.fillStyle = PALETTE.chalk; g.beginPath(); g.arc(592, 240, 15, 0, Math.PI * 2); g.fill();
    g.fillRect(578, 260, 28, 46); g.fillRect(580, 304, 9, 36); g.fillRect(595, 304, 9, 36);
    g.font = `600 18px ${SANS}`; g.fillText('Restroom', 592, 352);
    // the exit sign
    g.fillStyle = '#0a2a12'; g.fillRect(672, 200, 200, 90); g.fillStyle = '#4dff7a'; g.font = `800 48px ${SANS}`; g.fillText('EXIT', 772, 262);
    // the darts' chalk scoreboard (2026-12-01, the phone tour: a blank dark slab beside each board): a slate in an oak
    // frame, "501" and two columns of chalked scores coming down, the last one ringed
    {
      const X = 880, Y = 204, W = 76, H = 152, rnd = rand(501);
      g.fillStyle = '#7a5a3a'; g.fillRect(X, Y, W, H); g.fillStyle = '#1d2326'; g.fillRect(X + 4, Y + 4, W - 8, H - 8);
      g.fillStyle = 'rgba(241,239,231,0.07)'; for (let k = 0; k < 14; k++) g.fillRect(X + 6 + rnd() * (W - 20), Y + 8 + rnd() * (H - 18), 6 + rnd() * 10, 1.5);
      g.fillStyle = PALETTE.chalk; g.textAlign = 'center'; g.font = `800 15px ${SANS}`; g.fillText('501', X + W / 2, Y + 21);
      g.fillRect(X + 9, Y + 26, W - 18, 1.5); g.fillRect(X + W / 2 - 0.75, Y + 30, 1.5, H - 40);
      g.font = `600 11px ${SANS}`;
      let a = 501, b = 501;
      for (let k = 0; k < 8; k++) {
        a -= 26 + Math.floor(rnd() * 75); b -= 26 + Math.floor(rnd() * 75);
        g.globalAlpha = 0.72 + rnd() * 0.28; g.fillText(String(Math.max(32, a)), X + W * 0.27, Y + 42 + k * 13.2); g.fillText(String(Math.max(40, b)), X + W * 0.73, Y + 42 + k * 13.2);
      }
      g.globalAlpha = 1; g.strokeStyle = PALETTE.chalk; g.lineWidth = 1.2; g.beginPath(); g.ellipse(X + W * 0.27, Y + 38 + 7 * 13.2, 13, 7.5, 0, 0, Math.PI * 2); g.stroke();
    }
    // a dartboard face: the standard generic segment layout, no maker's marks. S2b: drawn at the standard radii (the
    // 0.46 m panel is 256 px, 556.5 px a metre: bull 6.35 mm, outer bull 15.9, treble 99 to 107, double 162 to 170,
    // the numbers' ring outside), so the face is the board engine/sim/darts.ts scores
    const cx = 128, cy = 488, PX = 256 / 0.46, ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
    const rr = (m: number) => m * PX;
    g.fillStyle = '#111'; g.beginPath(); g.arc(cx, cy, 127, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 20; i++) {
      const a0 = ((i - 0.5) / 20) * Math.PI * 2 - Math.PI / 2, a1 = ((i + 0.5) / 20) * Math.PI * 2 - Math.PI / 2;
      const ring = (r0: number, r1: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(cx, cy, rr(r1), a0, a1); g.arc(cx, cy, rr(r0), a1, a0, true); g.closePath(); g.fill(); };
      ring(0.0159, 0.17, i % 2 ? '#e8dcc0' : '#151515');
      ring(0.099, 0.107, i % 2 ? '#2c7a3a' : '#b0262a'); ring(0.162, 0.17, i % 2 ? '#2c7a3a' : '#b0262a');
      // the wire between the beds, and the number outside the double ring
      g.strokeStyle = '#9a9a9a'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(cx + Math.cos(a0) * rr(0.0159), cy + Math.sin(a0) * rr(0.0159)); g.lineTo(cx + Math.cos(a0) * rr(0.17), cy + Math.sin(a0) * rr(0.17)); g.stroke();
      const am = (i / 20) * Math.PI * 2 - Math.PI / 2;
      g.save(); g.translate(cx + Math.cos(am) * rr(0.192), cy + Math.sin(am) * rr(0.192)); g.rotate(am + Math.PI / 2);
      g.fillStyle = '#f1efe7'; g.font = `700 15px ${SANS}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(ORDER[i]), 0, 0); g.restore();
    }
    g.fillStyle = '#2c7a3a'; g.beginPath(); g.arc(cx, cy, rr(0.0159), 0, Math.PI * 2); g.fill(); g.fillStyle = '#b0262a'; g.beginPath(); g.arc(cx, cy, rr(0.00635), 0, Math.PI * 2); g.fill();
    g.textBaseline = 'alphabetic';
    yield;
    // the kitchen seen through the pass: warm, steel, a ticket rail
    const kg = g.createLinearGradient(0, 360, 0, 560); kg.addColorStop(0, '#ffe3b0'); kg.addColorStop(1, '#a8743a');
    g.fillStyle = kg; g.fillRect(256, 360, 384, 200);
    g.fillStyle = '#9aa0a6'; g.fillRect(256, 470, 384, 14); g.fillStyle = '#6a6e72'; for (let x = 280; x < 620; x += 70) g.fillRect(x, 400, 46, 60);
    g.fillStyle = '#f4f0e6'; for (let x = 270; x < 630; x += 34) g.fillRect(x, 368, 22, 28);
    // the scarves wall (VV pass 4, 2026-12-07: sixteen striped blocks read as a paint-chip card, not scarves): our own
    // leagues' scarves (engine/sim/leagues.ts, every name and colour ours), pinned end to end in three rows the way a
    // pub hangs them: knit body in the first colour, barred ends and fringe in the second, the nickname across the
    // middle. 4.5 x 0.6 m on the wall, so a 34 px row is a 0.17 m scarf and a 250 px one is 1.1 m long
    {
      const teams = [...LEAGUES.marigold.teams, ...LEAGUES.gridiron.teams.slice(0, 4)];
      g.textAlign = 'center'; g.textBaseline = 'middle';
      teams.forEach((t, i) => {
        const [a, b] = t.colors, row = Math.floor(i / 4), k = i % 4, y = 643 + row * 39, h = 34;
        const len = 226 + ((i * 7) % 4) * 6, x = k * 256 + (256 - len) / 2 + (row === 1 ? 6 : -4), F = 9;
        g.fillStyle = b; for (let s = x - F; s < x + len + F; s += 3) { if (s < x || s >= x + len) g.fillRect(s, y + 2, 1.6, h - 4); }   // the fringe
        g.fillStyle = a; g.fillRect(x, y, len, h);
        g.fillStyle = 'rgba(0,0,0,0.13)'; for (let s = x + 2; s < x + len; s += 4) g.fillRect(s, y, 1, h);   // the knit's ribs
        g.fillStyle = b; for (const e of [x + 4, x + len - 24]) { g.fillRect(e, y, 6, h); g.fillRect(e + 14, y, 6, h); }   // the barred ends
        const word = (t.name.replace(/ FC$/, '').split(' ').pop() ?? t.abbr).toUpperCase(), room = len - 64;
        let px = 22; g.font = `900 ${px}px ${WIDE}`; const w = g.measureText(word).width; if (w > room) { px = Math.floor(px * room / w); g.font = `900 ${px}px ${WIDE}`; }
        g.fillStyle = b; g.fillText(word, x + len / 2, y + h / 2 + 1);
      });
      g.textBaseline = 'alphabetic';
    }
    yield;
    // the menu board (S2a fills the items)
    g.fillStyle = '#1b1932'; g.fillRect(640, 360, 384, 260); g.fillStyle = PALETTE.chalk; g.font = `800 30px ${WIDE}`; g.fillText('MENU', 832, 410);
    g.font = `500 22px ${SANS}`; ['Wings · Fries · Tacos', 'Nachos · Sliders', 'Sodas · Aguas frescas', 'Coffee · Root beer floats'].forEach((t, i) => g.fillText(t, 832, 460 + i * 36));
    // a nameplate: the bar's name in small type
    g.fillStyle = PALETTE.violet; g.fillRect(0, 780, 512, 120); g.fillStyle = PALETTE.lime; g.font = `900 52px ${WIDE}`; g.fillText(BAR_NAME.toUpperCase(), 256, 858);
    yield;
    yield* outsideArt(g);
  });
}

/** the outside's art in the atlas's lower half (y 1024 to 2048) */
function* outsideArt(g: CanvasRenderingContext2D) {
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  // the ledgestone veneer strip (y 900 to 1024): 3.5 m x 1.1 m of stacked tan and brown stones over dark mortar, drawn
  // squeezed 2.9 : 1 vertically so the quads on the walls show it at its true proportions
  {
    const STONE = ['#b89a72', '#a88560', '#c9ad84', '#8f7458', '#d2bb94', '#9c8a74', '#b5a58c', '#7d6650'];
    g.fillStyle = '#3e352c'; g.fillRect(0, 900, 1024, 124);
    let k = 0;
    for (let row = 0, y = 900; y < 1024; row++, y += 11.3) {
      for (let x = row % 2 ? -40 : 0; x < 1024; k++) {
        const w = 50 + (((k * 37) % 13) / 13) * 150, h = 9.6 + (k % 3) * 0.5;
        g.fillStyle = STONE[(k * 13) % STONE.length]; g.fillRect(x + 1.5, y + 1, w - 3, h);
        g.fillStyle = 'rgba(255,240,210,0.18)'; g.fillRect(x + 1.5, y + 1, w - 3, 1.6);           // the lit top edge
        g.fillStyle = 'rgba(40,25,10,0.22)'; g.fillRect(x + 1.5, y + h - 0.6, w - 3, 1.6);        // the shaded lip
        x += w;
      }
    }
  }
  // the wings mural on the black wall: two spread white wings feathered in red, and our own words between them (the
  // owner's photo shows a real team's mark and slogan there: never reproduced; ours names no team). 1024 x 384 for
  // the 5.4 m x 2.0 m panel beside the door
  g.fillStyle = '#2c2a2b'; g.fillRect(0, 1024, 1024, 384);
  g.save(); g.beginPath(); g.rect(0, 1024, 1024, 384); g.clip(); g.translate(512, 1252); g.scale(1.3, 1.3); g.translate(-512, -1220);
  const wing = (dir: 1 | -1) => {
    const cx = 512, cy = 1290;
    for (let row = 0; row < 4; row++) {
      const n = 9 - row, len0 = 330 - row * 62;
      for (let k = 0; k < n; k++) {
        const t = k / (n - 1), ang = (-0.95 + t * 1.25) - row * 0.05, len = len0 * (0.72 + 0.28 * Math.sin(t * Math.PI));
        const x0 = cx + dir * (40 + row * 28 + t * 40), y0 = cy - 40 + row * 14 - t * 30;
        const x1 = x0 + dir * Math.cos(ang) * len, y1 = y0 + Math.sin(ang) * len * 0.75;
        g.save(); g.translate(x0, y0); g.rotate(Math.atan2(y1 - y0, x1 - x0));
        g.beginPath(); g.ellipse(len / 2, 0, len / 2, 13 - row * 1.5, 0, 0, Math.PI * 2);
        g.fillStyle = row === 3 ? '#f2ece4' : '#fbf8f2'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#c8343a'; g.stroke();
        g.restore();
      }
    }
  };
  yield; wing(-1); wing(1); yield;
  g.restore();
  scriptText(g, 'Take Flight', 512, 1082, 50, '#fbf8f2');
  g.font = `italic 400 24px ${SERIF}`; g.fillStyle = '#d9d2c4'; g.fillText('— V & V', 905, 1388);
  yield;
  // the pylon's shield: cream, a dark frame, the name in navy script and SPORTS CANTINA under a rule
  g.fillStyle = '#2b2a2c'; g.fillRect(0, 1408, 384, 400);
  g.beginPath(); g.moveTo(24, 1440); g.quadraticCurveTo(110, 1418, 192, 1436); g.quadraticCurveTo(274, 1418, 360, 1440); g.lineTo(360, 1690);
  g.quadraticCurveTo(300, 1730, 192, 1790); g.quadraticCurveTo(84, 1730, 24, 1690); g.closePath();
  g.fillStyle = PALETTE.cream; g.fill(); g.lineWidth = 8; g.strokeStyle = '#1b1a1c'; g.stroke();
  scriptText(g, 'Vega &', 192, 1545, 62, NAVY); scriptText(g, 'Vinnie’s', 192, 1622, 62, NAVY);
  g.fillStyle = '#b0612a'; g.fillRect(96, 1640, 192, 6);
  g.fillStyle = NAVY; g.font = `700 30px ${SERIF}`; g.fillText(BAR_PYLON_LINE.toUpperCase(), 192, 1690);
  // the "<- OPEN" board
  g.fillStyle = PALETTE.cream; g.fillRect(384, 1408, 384, 96); g.lineWidth = 6; g.strokeStyle = '#1b1a1c'; g.strokeRect(387, 1411, 378, 90);
  g.fillStyle = NAVY; g.font = `700 60px ${SERIF}`; g.fillText('← OPEN', 576, 1478);
  // the dark panel under them: the menu list (the owner's older pylon photo's list, on the current pylon's blank panel)
  g.fillStyle = '#1e1e21'; g.fillRect(384, 1504, 384, 304);
  g.fillStyle = PALETTE.cream; g.font = `700 32px ${SERIF}`; g.fillText(BAR_PYLON_LINE.toUpperCase(), 576, 1552);
  g.fillRect(420, 1566, 312, 3);
  g.font = `600 26px ${SERIF}`;
  // (the owner's older pylon says LIVE SPORTS: our screens are simulated, so no "live" on a canvas)
  [['COLD SODA', 'KITCHEN'], ['BIG SCREENS', 'MOCKTAILS'], ['POOL · DARTS', 'PATIO']].forEach(([a, b], i) => {
    g.fillStyle = PALETTE.cream; g.fillText(a, 486, 1618 + i * 64); g.fillStyle = b === 'MOCKTAILS' ? '#e0574a' : PALETTE.cream; g.fillText(b, 670, 1618 + i * 64);
  });
  yield;
  // "ICE COLD SODA" stacked (no alcohol, owner 2026-12-29), cream on the hedge wall's dark plaque
  g.fillStyle = '#26301f'; g.fillRect(768, 1408, 128, 288); g.fillStyle = PALETTE.cream; g.font = `600 34px ${SERIF}`;
  ['ICE', 'COLD', 'SODA'].forEach((t, i) => g.fillText(t, 832, 1490 + i * 70));
  // the chalkboard A-frame: a wood frame, a beer mug and crossed forks in chalk
  g.fillStyle = '#b88a4a'; g.fillRect(896, 1408, 128, 192); g.fillStyle = '#1f2322'; g.fillRect(906, 1418, 108, 172);
  g.fillStyle = '#e8b030'; g.fillRect(934, 1452, 40, 52); g.fillStyle = '#f4f0e4'; g.beginPath(); g.ellipse(954, 1450, 24, 10, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#f4f0e4'; g.lineWidth = 4; g.strokeRect(934, 1452, 40, 52); g.beginPath(); g.arc(978, 1476, 10, -1.2, 1.2); g.stroke();
  g.beginPath(); g.moveTo(926, 1530); g.lineTo(994, 1574); g.moveTo(994, 1530); g.lineTo(926, 1574); g.stroke();
  // the accessible-entrance sign (blue, a plain seated figure of our own drawing)
  g.fillStyle = '#1f4fa3'; g.fillRect(896, 1600, 128, 128); g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(900, 1604, 120, 120);
  g.fillStyle = '#fff'; g.font = `700 15px ${SANS}`; g.fillText('ACCESSIBLE', 960, 1628); g.fillText('ENTRANCE', 960, 1646);
  g.beginPath(); g.arc(960, 1662, 6, 0, 7); g.fill(); g.fillRect(956, 1670, 7, 20); g.fillRect(956, 1688, 22, 6);
  g.lineWidth = 4; g.beginPath(); g.arc(958, 1700, 14, 0.3, 3.6); g.stroke();
  // the accessible stall's painted symbol (the same figure, white on blue, for the asphalt)
  g.fillStyle = '#2a62c8'; g.fillRect(768, 1696, 128, 112); g.fillStyle = '#fff'; g.beginPath(); g.arc(828, 1718, 9, 0, 7); g.fill();
  g.fillRect(822, 1730, 10, 30); g.fillRect(822, 1756, 32, 9); g.lineWidth = 6; g.strokeStyle = '#fff'; g.beginPath(); g.arc(826, 1772, 20, 0.3, 3.6); g.stroke();
  // the tenant bands: dark plaques with plain white words
  TENANTS.forEach((t, k) => { const x = (k % 4) * 256, y = 1808 + Math.floor(k / 4) * 56; g.fillStyle = '#2c2c2e'; g.fillRect(x, y, 256, 56); g.fillStyle = '#f2f2f2'; g.font = `700 ${t.length > 14 ? 22 : 26}px ${SANS}`; g.fillText(t, x + 128, y + 37); });
  // the lot's signs: PARKING FOR CUSTOMERS ONLY / VIOLATORS WILL BE TOWED, and the blue ACCESS arrow
  g.fillStyle = '#f4f4f0'; g.fillRect(0, 1920, 160, 128); g.strokeStyle = '#222'; g.lineWidth = 4; g.strokeRect(4, 1924, 152, 120);
  g.fillStyle = '#1a1a1a'; g.font = `700 17px ${SANS}`; ['PARKING FOR', 'CUSTOMERS', 'ONLY', 'VIOLATORS WILL', 'BE TOWED'].forEach((t, i) => g.fillText(t, 80, 1950 + i * 21));
  g.fillStyle = '#1f4fa3'; g.fillRect(160, 1920, 192, 72); g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(164, 1924, 184, 64);
  g.fillStyle = '#fff'; g.font = `700 26px ${SANS}`; g.fillText('ACCESS →', 256, 1966);
  // a backflow preventer's yellow tag, the HVAC units' grille
  g.fillStyle = '#e2c23a'; g.fillRect(352, 1920, 96, 48);
  g.fillStyle = '#b9bcbd'; g.fillRect(448, 1920, 128, 96); g.fillStyle = '#8d9091'; for (let y = 1926; y < 2012; y += 8) g.fillRect(452, y, 120, 3);
  yield;
  // tan stucco with a faint trowel texture (the strip's walls)
  g.fillStyle = '#c7a77a'; g.fillRect(576, 1920, 448, 128);
  for (let i = 0; i < 900; i++) { const x = 576 + ((i * 97) % 448), y = 1920 + ((i * 53) % 128); g.fillStyle = i % 2 ? 'rgba(255,240,215,0.12)' : 'rgba(90,70,40,0.1)'; g.fillRect(x, y, 6, 3); }
}

/** the bar's polished concrete floor (S4's second repair; it shared Lot 57's polishedTex): the same pale slab and 4 m
 *  score lines, with the mottling and the flecks much fainter and finer. At Low the toon look posterizes the albedo
 *  and Lot 57's dark brown flecks grew into blotches that read as dirt on the floor (the art review) */
export function barFloorTex() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#aaa59d'; g.fillRect(0, 0, w, h);
    const r = rand(91);
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '96,90,84' : '255,250,240'},${r() * 0.025})`; g.beginPath(); g.ellipse(r() * w, r() * h, 30 + r() * 120, 20 + r() * 80, r() * 3, 0, 7); g.fill(); }
    for (let i = 0; i < 3000; i++) { const a = r(); g.fillStyle = a < 0.5 ? `rgba(120,112,104,${0.05 + r() * 0.07})` : `rgba(235,230,220,${0.05 + r() * 0.08})`; const s = 0.6 + r() * 0.8; g.fillRect(r() * w, r() * h, s, s); }
    g.fillStyle = 'rgba(40,36,32,0.5)'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h);
  }, { repeat: true });
}

/** the bar's concrete (the walks, the patio, the planters and the facade; S4's second repair, it shared Lot 57's
 *  concreteTex): the same colour and 1 m score joints with a much finer, fainter grain. At Low the toon look's
 *  posterize grew Lot 57's dark grain into brown blotches on the planters and the paving (the art review) */
export function barConcreteTex() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#b9b3a8'; g.fillRect(0, 0, w, h);
    const r = rand(7);
    for (let i = 0; i < 9000; i++) { const a = r() * 0.05, light = r() < 0.4; g.fillStyle = light ? `rgba(255,255,255,${a})` : `rgba(40,36,32,${a})`; const s = 0.8 + r() * 1.2; g.fillRect(r() * w, r() * h, s, s); }
    g.strokeStyle = 'rgba(70,64,58,0.5)'; g.lineWidth = 3;
    for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * w / 4, 0); g.lineTo(k * w / 4, h); g.stroke(); g.beginPath(); g.moveTo(0, k * h / 4); g.lineTo(w, k * h / 4); g.stroke(); }
  }, { repeat: true });
}
