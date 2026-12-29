// The billboards' own creatives (src/ads/provider.ts Creative): house ads for the game's own things, and the game's own
// art for anyone who bought Remove ads. Drawn on a canvas (no image files, no network), in the game's fonts and colours.
// Our own brands only (CLAUDE.md): OC Ultra, the store's Founders Package, the Rossini GT and the OC Hypercar, Pursuit,
// Vega & Vinnie's (our bar in Anaheim). Every claim is one the game backs: the OC Hypercar is earned with 400 miles and a
// 4:00 Heat 5 chase (progress.ts), the Founders Package is in the store, Remove ads is the app's product.
import { HYPERCAR_MYSTERY } from '../game/mystery';
import type { Creative } from './provider';
import { BAR_NAME } from '../onfoot/venues/sportsbar/brand';
import { LUMEVINA as lumevinaBoard, STEVEEEYYY as steveBoard } from './boards/images';

const DISPLAY = "'Big Shoulders Display', 'Saira Semi Condensed', system-ui, sans-serif";
const BODY = "'Chakra Petch', 'Saira Semi Condensed', system-ui, sans-serif";

function fit(ctx: CanvasRenderingContext2D, text: string, font: (px: number) => string, px: number, maxW: number) {
  ctx.font = font(px);
  const w = ctx.measureText(text).width;
  if (w > maxW) { px = Math.floor(px * maxW / w); ctx.font = font(px); }
  return px;
}
function grad(ctx: CanvasRenderingContext2D, w: number, h: number, stops: [number, string][], vertical = false) {
  const g = vertical ? ctx.createLinearGradient(0, 0, 0, h) : ctx.createLinearGradient(0, 0, w, h);
  for (const [o, c] of stops) g.addColorStop(o, c);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}
// a headline and a line under it, left-aligned from x
function words(ctx: CanvasRenderingContext2D, w: number, h: number, x: number, head: string, sub: string, col: string, subCol: string, italic = true) {
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  const hp = fit(ctx, head, (p) => `${italic ? 'italic ' : ''}900 ${p}px ${DISPLAY}`, Math.round(h * 0.42), w - x - w * 0.05);
  ctx.fillStyle = col; ctx.fillText(head, x, h * 0.2 + hp * 0.95);
  fit(ctx, sub, (p) => `600 ${p}px ${BODY}`, Math.round(h * 0.13), w - x - w * 0.05);
  ctx.fillStyle = subCol; ctx.fillText(sub, x + 2, h * 0.2 + hp * 0.95 + h * 0.2);
}
// slanted stripes, the main menu's start-bar motif
function stripes(ctx: CanvasRenderingContext2D, x: number, y: number, hgt: number, cols: string[]) {
  const s = hgt * 0.22;
  cols.forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x + i * s * 1.4, y + hgt); ctx.lineTo(x + i * s * 1.4 + s, y + hgt); ctx.lineTo(x + i * s * 1.4 + s + hgt * 0.4, y); ctx.lineTo(x + i * s * 1.4 + hgt * 0.4, y); ctx.closePath(); ctx.fill(); });
}
function palm(ctx: CanvasRenderingContext2D, x: number, base: number, hgt: number, col: string) {
  ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = Math.max(2, hgt * 0.035);
  ctx.beginPath(); ctx.moveTo(x, base); ctx.quadraticCurveTo(x + hgt * 0.08, base - hgt * 0.5, x + hgt * 0.04, base - hgt); ctx.stroke();
  const tx = x + hgt * 0.04, ty = base - hgt;
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI + (i / 6) * Math.PI, r = hgt * 0.32;
    ctx.beginPath(); ctx.moveTo(tx, ty); ctx.quadraticCurveTo(tx + Math.cos(a) * r * 0.6, ty + Math.sin(a) * r * 0.5 - r * 0.2, tx + Math.cos(a) * r, ty + Math.sin(a) * r * 0.4 + r * 0.25);
    ctx.lineWidth = Math.max(2, hgt * 0.05); ctx.stroke();
  }
}

/** house ads: the game's own things, labelled "Ad" by the compositor like any other ad */
export const HOUSE: Creative[] = [
  { id: 'house-founders', kind: 'house', advertiser: 'OC Ultra store', draw: (c, w, h) => {
    grad(c, w, h, [[0, '#0b1422'], [0.6, '#132a44'], [1, '#2b5d86']]);
    stripes(c, w * 0.04, h * 0.18, h * 0.64, ['#9fd8ff', '#5fb4ff', '#2f7fd0']);
    words(c, w, h, w * 0.27, 'FOUNDERS PACKAGE', 'Five finishes for every car · in the store', '#eaf6ff', '#9fd8ff');
  } },
  { id: 'house-vv', kind: 'house', advertiser: BAR_NAME, draw: (c, w, h) => {
    grad(c, w, h, [[0, '#1a0c08'], [1, '#3a1a10']]);
    c.fillStyle = '#e8a356'; c.fillRect(0, h * 0.9, w, h * 0.1);
    words(c, w, h, w * 0.05, BAR_NAME.toUpperCase(), 'Sports Bar & Cantina · Patio · Games · Anaheim', '#ffd9a0', '#e8a356');
  } },
  { id: 'house-remove-ads', kind: 'house', advertiser: 'OC Ultra store', draw: (c, w, h) => {
    grad(c, w, h, [[0, '#101418'], [1, '#22303a']]);
    words(c, w, h, w * 0.05, 'NO ADS + COLOURS', 'Founders Package: five finishes for every car, and no more ads', '#ffffff', '#b9c6d0');
  } },
  { id: 'house-pursuit', kind: 'house', advertiser: 'OC Ultra', draw: (c, w, h) => {
    grad(c, w, h, [[0, '#08101e'], [0.5, '#0d1830'], [1, '#08101e']]);
    c.fillStyle = '#e0313a'; c.fillRect(w * 0.05, h * 0.12, w * 0.06, h * 0.05);
    c.fillStyle = '#2f6cff'; c.fillRect(w * 0.12, h * 0.12, w * 0.06, h * 0.05);
    words(c, w, h, w * 0.05, 'PURSUIT', 'Coast Patrol is out tonight. Stay ahead.', '#ffffff', '#9fc0ff');
  } },
  ...(HYPERCAR_MYSTERY ? [] : [{ id: 'house-hypercar', kind: 'house', advertiser: 'OC Ultra', draw: (c, w, h) => {
    grad(c, w, h, [[0, '#0c0d10'], [1, '#2d3138']]);
    stripes(c, w * 0.8, h * 0.18, h * 0.64, ['#d8dde4', '#9aa3ad', '#5c656f']);
    words(c, w, h, w * 0.05, 'OC HYPERCAR', 'Earn it free: 400 miles + a 4:00 Heat 5 chase', '#f3f5f8', '#aab4bf');
  } } as Creative]),
  { id: 'house-rossini', kind: 'house', advertiser: 'OC Ultra', draw: (c, w, h) => {
    grad(c, w, h, [[0, '#2a0708'], [1, '#6b1016']]);
    words(c, w, h, w * 0.05, 'ROSSINI GT', 'Every mile counts. Your garage grows as you drive.', '#fff1ec', '#ffb3a6');
  } },
];

// a burger icon, centred at (x, y), r its half-width, with a bite out of its top-right
function burger(dst: CanvasRenderingContext2D, x: number, y: number, r: number) {
  // drawn on its own canvas, so the bite cuts the burger and not the board
  const cv = document.createElement('canvas'); cv.width = cv.height = Math.ceil(r * 2.6);
  const c = cv.getContext('2d')!; const ox = x, oy = y; x = cv.width / 2; y = cv.height / 2;
  const rr = (x0: number, y0: number, w0: number, h0: number, rad: number, col: string) => { c.fillStyle = col; c.beginPath(); c.roundRect(x0, y0, w0, h0, rad); c.fill(); };
  c.save();
  // top bun, a dome
  c.fillStyle = '#f0a13a'; c.beginPath(); c.moveTo(x - r, y - r * 0.18); c.bezierCurveTo(x - r, y - r * 1.15, x + r, y - r * 1.15, x + r, y - r * 0.18); c.closePath(); c.fill();
  c.fillStyle = '#fff1cf';
  for (const [dx, dy] of [[-0.45, -0.55], [-0.1, -0.72], [0.25, -0.6], [0.5, -0.42], [-0.6, -0.32], [0.05, -0.4]]) { c.beginPath(); c.ellipse(x + dx * r, y + dy * r, r * 0.06, r * 0.032, -0.4, 0, Math.PI * 2); c.fill(); }
  // lettuce, cheese, patty, bottom bun
  c.fillStyle = '#5fbf3a'; c.beginPath(); c.moveTo(x - r * 1.05, y - r * 0.12);
  for (let i = 0; i <= 10; i++) c.lineTo(x - r * 1.05 + i * r * 0.21, y - r * 0.12 + (i % 2 ? r * 0.16 : 0));
  c.lineTo(x + r * 1.05, y + r * 0.02); c.lineTo(x - r * 1.05, y + r * 0.02); c.closePath(); c.fill();
  c.fillStyle = '#ffd23a'; c.beginPath(); c.moveTo(x - r * 1.02, y + r * 0.0); c.lineTo(x + r * 1.02, y + r * 0.0); c.lineTo(x + r * 0.55, y + r * 0.22); c.lineTo(x + r * 0.35, y + r * 0.08); c.lineTo(x - r * 1.02, y + r * 0.08); c.closePath(); c.fill();
  rr(x - r * 1.04, y + r * 0.06, r * 2.08, r * 0.34, r * 0.17, '#5a2c16');
  rr(x - r, y + r * 0.44, r * 2, r * 0.32, r * 0.14, '#e8902e');
  // the bite: three scallops out of the top-right, in the board's colour behind
  c.globalCompositeOperation = 'destination-out';
  for (const [dx, dy] of [[0.78, -0.82], [1.02, -0.5], [1.1, -0.12]]) { c.beginPath(); c.arc(x + dx * r, y + dy * r, r * 0.28, 0, Math.PI * 2); c.fill(); }
  c.restore();
  dst.drawImage(cv, ox - cv.width / 2, oy - cv.height / 2);
}

/** direct-sold sponsors (owner, 2026-12-15: "design text boards for now"): text boards Claude designed, no logos (the
 *  platform is named in plain words, never its logo). The lines are the owner's (2026-12-15: "shop at" for Lumevina,
 *  "watch live nightly" for steveeeyyy, "join the club and lets bite" for Bite Club). Each is labelled "Ad" by the
 *  compositor. Bite Club's address: joinbiteclubusa.com (owner, 2026-12-15). */
const MONO = "'JetBrains Mono', ui-monospace, monospace";
// the photo boards (owner, 2026-12-15: Lumevina "like the actual home page", steveeeyyy from his channel banner): images
// composed from the sponsor's own material (src/ads/boards/, sources in control/ads/sponsors-2026-12-15/README.md).
// Until an image has decoded the board draws its text version; boardImagesReady() lets the layer paint again.
const loaded: Promise<void>[] = [];
function photo(src: string, fallback: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  const img = typeof Image === 'undefined' ? null : new Image();
  if (img) { img.decoding = 'async'; img.src = src; loaded.push(img.decode().catch(() => undefined)); }
  return (c: CanvasRenderingContext2D, w: number, h: number) => {
    if (img && img.complete && img.naturalWidth > 0) c.drawImage(img, 0, 0, w, h); else fallback(c, w, h);
  };
}
export const boardImagesReady = () => Promise.all(loaded).then(() => undefined);
const SAIRA = "'Saira Semi Condensed', system-ui, sans-serif";
export const SPONSORS: Creative[] = [
  { id: 'sponsor-lumevina', kind: 'sponsor', advertiser: 'Lumevina.com', draw: photo(lumevinaBoard, (c, w, h) => {
    grad(c, w, h, [[0, '#0f1d1b'], [0.55, '#163430'], [1, '#24534b']]);
    // a soft glow behind the name and two thin gold rules
    const g = c.createRadialGradient(w * 0.5, h * 0.48, 0, w * 0.5, h * 0.48, w * 0.42);
    g.addColorStop(0, 'rgba(242, 214, 150, 0.22)'); g.addColorStop(1, 'rgba(242, 214, 150, 0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#e3c27a'; c.fillRect(w * 0.18, h * 0.16, w * 0.64, Math.max(2, h * 0.012)); c.fillRect(w * 0.18, h * 0.84, w * 0.64, Math.max(2, h * 0.012));
    c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    const name = 'LUMEVINA';
    const px = fit(c, name, (p) => `600 ${p}px ${SAIRA}`, Math.round(h * 0.46), w * 0.7);
    c.save(); c.font = `600 ${px}px ${SAIRA}`;
    if ('letterSpacing' in c) (c as unknown as { letterSpacing: string }).letterSpacing = `${Math.round(px * 0.12)}px`;
    c.fillStyle = '#f6ecd6'; c.fillText(name, w * 0.5 + px * 0.06, h * 0.6); c.restore();
    fit(c, 'Shop at lumevina.com', (p) => `600 ${p}px ${BODY}`, Math.round(h * 0.13), w * 0.6);
    c.fillStyle = '#e3c27a'; c.textAlign = 'center'; c.fillText('Shop at lumevina.com', w * 0.5, h * 0.77);
  }) },
  { id: 'sponsor-steveeeyyy', kind: 'sponsor', advertiser: 'steveeeyyy (Twitch)', draw: photo(steveBoard, (c, w, h) => {
    grad(c, w, h, [[0, '#120a24'], [0.6, '#2a1452'], [1, '#4b23a0']]);
    stripes(c, w * 0.8, h * 0.18, h * 0.64, ['#c9a8ff', '#9b6bff', '#6a3fe0']);
    // a play button
    const cx = w * 0.12, cy = h * 0.5, r = h * 0.24;
    c.fillStyle = '#9b6bff'; c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(cx - r * 0.32, cy - r * 0.45); c.lineTo(cx + r * 0.52, cy); c.lineTo(cx - r * 0.32, cy + r * 0.45); c.closePath(); c.fill();
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    const x = w * 0.22, maxW = w * 0.56;
    const px = fit(c, 'STEVEEEYYY', (p) => `italic 900 ${p}px ${DISPLAY}`, Math.round(h * 0.42), maxW);
    c.fillStyle = '#ffffff'; c.fillText('STEVEEEYYY', x, h * 0.2 + px * 0.95);
    fit(c, 'Watch live nightly on Twitch', (p) => `600 ${p}px ${BODY}`, Math.round(h * 0.13), maxW);
    c.fillStyle = '#d9c6ff'; c.fillText('Watch live nightly on Twitch', x + 2, h * 0.2 + px * 0.95 + h * 0.17);
    fit(c, 'twitch.tv/steveeeyyy', (p) => `500 ${p}px ${MONO}`, Math.round(h * 0.1), maxW);
    c.fillStyle = '#b79cff'; c.fillText('twitch.tv/steveeeyyy', x + 2, h * 0.2 + px * 0.95 + h * 0.31);
  }) },
  { id: 'sponsor-bite-club', kind: 'sponsor', advertiser: 'Bite Club', draw: (c, w, h) => {
    grad(c, w, h, [[0, '#1a0606'], [0.55, '#3d0b0b'], [1, '#7a1212']]);
    burger(c, w * 0.83, h * 0.5, h * 0.36);   // (owner, 2026-12-15: "a burger icon next to bite club")
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    const x = w * 0.06, maxW = w * 0.62;
    const px = fit(c, 'BITE CLUB', (p) => `italic 900 ${p}px ${DISPLAY}`, Math.round(h * 0.36), maxW), base = h * 0.2 + px * 0.95;
    c.fillStyle = '#fff3e6'; c.fillText('BITE CLUB', x, base);
    c.fillStyle = '#ff5a3c'; c.fillRect(x, base + h * 0.04, w * 0.12, Math.max(3, h * 0.022));
    fit(c, 'Join the club and let\u2019s bite', (p) => `600 ${p}px ${BODY}`, Math.round(h * 0.13), maxW);
    c.fillStyle = '#ffc9b8'; c.fillText('Join the club and let\u2019s bite', x + 2, base + h * 0.2);
    fit(c, 'joinbiteclubusa.com', (p) => `500 ${p}px ${MONO}`, Math.round(h * 0.1), maxW);
    c.fillStyle = '#ff8a6a'; c.fillText('joinbiteclubusa.com', x + 2, base + h * 0.33);
  } },
];

/** the faces' order in the atlas: sponsors on the odd slots (every other board), the house ads on the rest. Board ids run
 *  along each carriageway, and a board shows slot id % 8, so a sponsor face comes every other board. With one or two
 *  sponsors all four odd slots go to them; with three, each takes one odd slot and the fourth is a house ad. */
export function adSlots(n = 8): Creative[] {
  const sp = SPONSORS, out: Creative[] = [];
  const spSlots = sp.length ? Math.floor(4 / sp.length) * sp.length : 0;
  let h = 0, k = 0;
  for (let i = 0; i < n; i++) {
    if (i % 2 === 1 && k < spSlots) out.push(sp[k++ % sp.length]);
    else out.push(HOUSE[h++ % HOUSE.length]);
  }
  return out;
}

/** the game's own art: what the boards show for anyone with Remove ads (not an ad: no label, nothing advertised) */
export const ART: Creative[] = [
  { id: 'art-sunset', kind: 'art', advertiser: '', draw: (c, w, h) => {
    grad(c, w, h, [[0, '#2b1650'], [0.45, '#d4576b'], [0.8, '#f4a25c'], [1, '#ffd38a']], true);
    c.fillStyle = 'rgba(255,240,200,0.9)'; c.beginPath(); c.arc(w * 0.72, h * 0.78, h * 0.28, Math.PI, 0); c.fill();
    for (let i = 0; i < 4; i++) palm(c, w * (0.08 + i * 0.07), h, h * (0.75 - i * 0.08), '#1a0f24');
    c.font = `italic 900 ${Math.round(h * 0.3)}px ${DISPLAY}`; c.fillStyle = '#fff6e8'; c.textAlign = 'right'; c.fillText('ORANGE COUNTY', w * 0.95, h * 0.42);
  } },
  { id: 'art-cove', kind: 'art', advertiser: '', draw: (c, w, h) => {
    grad(c, w, h, [[0, '#8fd3f4'], [0.55, '#4aa3c8'], [0.56, '#1d6f93'], [1, '#0d3f5c']], true);
    c.fillStyle = '#e9d6a8'; c.beginPath(); c.moveTo(0, h); c.lineTo(0, h * 0.7); c.quadraticCurveTo(w * 0.3, h * 0.62, w * 0.55, h); c.fill();
    c.font = `italic 900 ${Math.round(h * 0.3)}px ${DISPLAY}`; c.fillStyle = '#ffffff'; c.textAlign = 'right'; c.fillText('CRYSTAL COVE', w * 0.95, h * 0.4);
  } },
  { id: 'art-saddleback', kind: 'art', advertiser: '', draw: (c, w, h) => {
    grad(c, w, h, [[0, '#1b2140'], [0.6, '#6a4a7a'], [1, '#c98a6a']], true);
    c.fillStyle = '#2a2238'; c.beginPath(); c.moveTo(0, h); c.lineTo(w * 0.25, h * 0.45); c.lineTo(w * 0.42, h * 0.62); c.lineTo(w * 0.58, h * 0.38); c.lineTo(w, h * 0.8); c.lineTo(w, h); c.fill();
    c.font = `italic 900 ${Math.round(h * 0.26)}px ${DISPLAY}`; c.fillStyle = '#ffe9d6'; c.textAlign = 'left'; c.fillText('SADDLEBACK', w * 0.04, h * 0.3);
  } },
  { id: 'art-night', kind: 'art', advertiser: '', draw: (c, w, h) => {
    grad(c, w, h, [[0, '#060d18'], [1, '#13284a']], true);
    for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(255,255,255,${0.3 + (i % 5) * 0.12})`; c.fillRect((i * 97) % w, (i * 53) % (h * 0.6), 2, 2); }
    stripes(c, w * 0.62, h * 0.25, h * 0.5, ['#9fd8ff', '#5fb4ff', '#2f7fd0']);
    c.font = `italic 900 ${Math.round(h * 0.34)}px ${DISPLAY}`; c.fillStyle = '#eaf6ff'; c.textAlign = 'left'; c.fillText('OC ULTRA', w * 0.05, h * 0.62);
  } },
];

/** the label every ad face carries, drawn over the creative by the compositor (never left to the creative) */
export function drawAdLabel(c: CanvasRenderingContext2D, w: number, h: number, label: string) {
  const px = Math.round(h * 0.1), pad = px * 0.45;
  c.font = `700 ${px}px ${BODY}`;
  const tw = c.measureText(label).width;
  c.fillStyle = 'rgba(0,0,0,0.78)'; c.fillRect(w * 0.012, h * 0.04, tw + pad * 2, px + pad * 1.2);
  c.fillStyle = '#ffffff'; c.textAlign = 'left'; c.textBaseline = 'top'; c.fillText(label, w * 0.012 + pad, h * 0.04 + pad * 0.7);
}
