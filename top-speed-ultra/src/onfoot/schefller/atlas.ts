// The Schefller, inside: its one picture sheet. Numerals, signs, eight pictures for the hallways, the lobby's mural,
// the noticeboard, the mailboxes and the mats, all painted here in code (our own drawings), on one canvas
// 1024 px wide and 1536 tall (half that in Retro, which is all its pixels can show). Everything inside samples this one texture.
import * as THREE from 'three';
import { ownTexture } from '../../game/render/own-pixels';

const S = 1024, T = 1536;
/** a rectangle of the sheet (from its top left, in 1024ths) as the uv a Look wants */
const at = (x: number, y: number, w: number, h: number) => [(x + 1) / S, 1 - (y + h - 1) / T, (x + w - 1) / S, 1 - (y + 1) / T] as const;
export const UV = {
  /** the storey's own numeral (Look.kind NUMERAL adds the storey: 0 the lobby's L, 1 the roof's R) */
  numeral: at(0, 0, 128, 192),
  digit: (d: number) => (d > 1 && d < 8 ? at(d * 128, 0, 128, 192) : at([256, 384][d] ?? (d - 8) * 128, 192, 128, 192)),
  L: at(0, 0, 128, 192), R: at(128, 0, 128, 192), left: at(512, 192, 128, 192), right: at(640, 192, 128, 192), up: at(768, 192, 128, 192), stairs: at(896, 192, 128, 192),
  /** the storey's own pictures (Look.kind PICTURE adds the storey) */
  picture: (storey: number, second = false) => at((storey - 2) * 256, second ? 576 : 384, 256, 192), pictureA: at(0, 384, 256, 192), pictureB: at(0, 576, 256, 192),
  mural: at(0, 768, 640, 192),
  name: at(640, 768, 384, 64), mail: at(640, 832, 128, 48), stairsWord: at(768, 832, 128, 48), liftWord: at(896, 832, 128, 48),
  notices: at(640, 880, 192, 144), boxes: at(832, 880, 192, 144),
  hello: at(64, 960, 128, 64), home: at(192, 960, 128, 64), rug: at(320, 960, 320, 64),
  /** the second half: spines on a shelf (six runs), eight doormats, four things children draw, a big rug and a round one, the
   *  coffee board, words, two wall paintings in the building's colours, a parcel's label, a page of a magazine */
  books: (i: number) => at((i % 3) * 128, 1024 + Math.floor((i % 6) / 3) * 48, 128, 48),
  mat: (i: number) => at(384 + (i % 4) * 128, 1024 + Math.floor((i % 8) / 4) * 64, 128, 64),
  drawing: (i: number) => at(896 + (i % 2) * 64, 1024 + Math.floor((i % 4) / 2) * 64, 64, 64),
  kilim: at(0, 1152, 256, 192), round: at(256, 1152, 192, 192), coffee: at(448, 1152, 192, 192),
  parcels: at(640, 1152, 192, 48), help: at(832, 1152, 192, 48),
  shapes: at(640, 1200, 384, 144), leaves: at(0, 1344, 256, 192), label: at(256, 1344, 96, 64), page: at(352, 1344, 96, 64),
} as const;

const FACE = '"Avenir Next Condensed", "Roboto Condensed", "Arial Narrow", "Helvetica Neue", Arial, sans-serif';

export function paintAtlas(size: 512 | 1024): THREE.Texture {
  const t = ownTexture(size, size * 1.5, (g) => { g.scale(size / S, size / S); drawAtlas(g); });
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = size === 512 ? 2 : 6; t.name = 'schefller-atlas';
  return t;
}
function drawAtlas(g: CanvasRenderingContext2D) {
  g.fillStyle = '#fff'; g.fillRect(0, 0, S, T);
  // the cut-outs: cream where the sheet is white, the wall's own paint where it is black
  g.fillStyle = '#000'; g.fillRect(0, 0, S, 384); g.fillRect(640, 768, 384, 112); g.fillRect(640, 1152, 384, 48);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const glyph = (t: string, x: number, y: number, w: number, h: number, px: number, weight = 800) => { g.font = `${weight} ${px}px ${FACE}`; const k = Math.min(1, (w - 10) / g.measureText(t).width); g.save(); g.translate(x + w / 2, y + h / 2 + px * 0.04); g.scale(k, 1); g.fillText(t, 0, 0); g.restore(); };
  // (the storeys' row: L, R, then 2 to 7; 8, 9, 0 and 1 under it, so a storey's number is also its place in the row)
  ['L', 'R', '2', '3', '4', '5', '6', '7'].forEach((c, i) => glyph(c, i * 128, 0, 128, 192, 206));
  ['8', '9', '0', '1'].forEach((c, i) => glyph(c, i * 128, 192, 128, 192, 206));
  const arrow = (x: number, turn: number) => { g.save(); g.translate(x + 64, 288); g.rotate(turn); g.lineWidth = 18; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(0, 42); g.lineTo(0, -42); g.moveTo(-32, -10); g.lineTo(0, -44); g.lineTo(32, -10); g.stroke(); g.restore(); };
  arrow(512, -Math.PI / 2); arrow(640, Math.PI / 2); arrow(768, 0);
  g.lineWidth = 16; g.lineJoin = 'miter'; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(908, 340); for (let i = 0; i < 4; i++) { g.lineTo(908 + i * 26 + 14, 340 - i * 30); g.lineTo(908 + i * 26 + 14, 310 - i * 30); } g.lineTo(1012, 220); g.stroke();
  { const t = [...'THE SCHEFLLER'], gap = 6; g.font = `800 52px ${FACE}`; g.textAlign = 'left'; const wide = t.reduce((s, ch) => s + g.measureText(ch).width + gap, -gap), k = Math.min(1, 356 / wide); let x = 0; g.save(); g.translate(832 - wide * k / 2, 802); g.scale(k, 1); for (const ch of t) { g.fillText(ch, x, 0); x += g.measureText(ch).width + gap; } g.restore(); g.textAlign = 'center'; }
  glyph('MAIL', 640, 832, 128, 48, 40); glyph('STAIRS', 768, 832, 128, 48, 40); glyph('LIFT', 896, 832, 128, 48, 40); glyph('PARCELS', 640, 1152, 192, 48, 40); glyph('COFFEE', 832, 1152, 192, 48, 40);

  const pic = (x: number, y: number, w: number, h: number, draw: (w: number, h: number) => void) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); draw(w, h); g.restore(); };
  const fill = (c: string, x: number, y: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const disc = (c: string, x: number, y: number, r: number, a0 = 0, a1 = Math.PI * 2) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, a0, a1); g.fill(); };
  const poly = (c: string, ...p: number[]) => { g.fillStyle = c; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
  const palm = (c: string, x: number, y: number, h: number) => {
    g.strokeStyle = c; g.lineWidth = h * 0.05; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + h * 0.05, y - h * 0.5, x + h * 0.02, y - h); g.stroke();
    g.lineWidth = h * 0.045; for (let k = 0; k < 7; k++) { const a = Math.PI * (0.06 + k * 0.147), dx = Math.cos(a) * h * 0.34, dy = Math.sin(a) * h * 0.2; g.beginPath(); g.moveTo(x + h * 0.02, y - h); g.quadraticCurveTo(x + dx * 0.6, y - h - dy * 1.5, x + h * 0.02 + dx, y - h - dy * 0.35 + h * 0.13); g.stroke(); }
  };
  // floor 2, red: the sun going down behind palms; a crate of oranges
  pic(0, 384, 256, 192, (w, h) => { fill('#f6b26b', 0, 0, w, h); fill('#f08a4b', 0, 60, w, 40); fill('#d8463c', 0, 100, w, 45); disc('#ffe9b8', 128, 112, 46, Math.PI, 0); fill('#6d1f3b', 0, 132, w, 60); palm('#2b1226', 48, 150, 98); palm('#2b1226', 206, 156, 120); palm('#2b1226', 176, 150, 70); });
  pic(0, 576, 256, 192, (w, h) => { fill('#f3e2c0', 0, 0, w, h); fill('#b8432f', 0, 150, w, 42); for (let i = 0; i < 9; i++) { const x = 52 + (i % 5) * 38, y = i < 5 ? 108 : 78; disc('#ef8a1d', x + (i < 5 ? 0 : 19), y, 21); disc('#f7b456', x - 6 + (i < 5 ? 0 : 19), y - 7, 6); } poly('#4c8a4a', 128, 52, 150, 36, 168, 50, 146, 60); fill('#8a5a34', 28, 112, 200, 22); fill('#9c6a40', 28, 138, 200, 20); });
  // floor 3, yellow: the freeway at night; lemons
  pic(256, 384, 256, 192, (w, h) => { fill('#141d3f', 0, 0, w, h); disc('#fff2cc', 200, 40, 17); poly('#243059', 0, 96, 60, 66, 120, 92, 190, 58, 256, 90, 256, 192, 0, 192); poly('#2c2f3a', 118, 84, 138, 84, 246, 192, 10, 192); g.lineWidth = 5; for (let k = 0; k < 4; k++) { g.strokeStyle = k < 2 ? '#ff5a4d' : '#ffe49a'; g.beginPath(); g.moveTo(123 + k * 3.6, 86); g.lineTo(46 + k * 54, 192); g.stroke(); } });
  pic(256, 576, 256, 192, (w, h) => { fill('#f8d24a', 0, 0, w, h); for (const [x, y, r] of [[70, 74, 40], [176, 118, 48], [60, 160, 26], [206, 40, 24]]) { disc('#fff6d6', x, y, r); disc('#f4b81f', x, y, r * 0.86); g.strokeStyle = '#fff6d6'; g.lineWidth = 3; for (let k = 0; k < 8; k++) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(k * 0.785) * r * 0.8, y + Math.sin(k * 0.785) * r * 0.8); g.stroke(); } } });
  // floor 4, blue: the wedge and three boards; swell lines
  pic(512, 384, 256, 192, (w, h) => { fill('#9fd3ea', 0, 0, w, h); fill('#f2e3bd', 0, 140, w, 52); fill('#2a77b8', 0, 96, w, 44); fill('#e9f6fb', 0, 134, w, 7); for (const [x, c, d] of [[70, '#e9573f', '#fff'], [126, '#fff6e0', '#2a62b8'], [184, '#f2b632', '#c9252b']] as [number, string, string][]) { g.save(); g.translate(x, 98); g.rotate((x - 126) * 0.0016); g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, 19, 78, 0, 0, 7); g.fill(); g.fillStyle = d; g.fillRect(-3, -74, 6, 148); g.restore(); } });
  pic(512, 576, 256, 192, (w, h) => { fill('#f5efe0', 0, 0, w, h); disc('#e9573f', 188, 58, 30); for (let k = 0; k < 7; k++) { g.strokeStyle = ['#173a6b', '#2a62b8', '#4f93d2', '#8fc4e6'][k % 4]; g.lineWidth = 12; g.beginPath(); for (let x = -10; x <= 266; x += 8) g.lineTo(x, 92 + k * 16 + Math.sin(x * 0.035 + k * 0.9) * (15 - k)); g.stroke(); } });
  // floor 5, teal: floodlights over the diamond; the house cat
  pic(768, 384, 256, 192, (w, h) => { fill('#0f3b46', 0, 0, w, h); fill('#17616a', 0, 80, w, 50); poly('#3c8a4c', 0, 130, 256, 130, 256, 192, 0, 192); poly('#c98c55', 128, 138, 190, 164, 128, 191, 66, 164); poly('#4a9a58', 128, 147, 168, 164, 128, 181, 88, 164); for (const x of [40, 216]) { fill('#dfe6e4', x - 3, 40, 6, 90); fill('#dfe6e4', x - 26, 20, 52, 26); for (let i = 0; i < 8; i++) disc('#fff6c8', x - 19 + (i % 4) * 12.6, 27 + (i >> 2) * 12, 4.6); } });
  pic(768, 576, 256, 192, (w, h) => { fill('#1c9a98', 0, 0, w, h); disc('#f5efe0', 128, 112, 74); poly('#e58a35', 78, 66, 88, 22, 116, 52); poly('#e58a35', 178, 66, 168, 22, 140, 52); disc('#e58a35', 128, 96, 54); disc('#fbe6c8', 128, 118, 26); for (const s of [-1, 1]) { disc('#1b1f22', 128 + s * 21, 88, 8.5); disc('#fff', 128 + s * 21 + 3, 85, 2.8); g.strokeStyle = '#fbf2e2'; g.lineWidth = 2.4; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(128 + s * 22, 112 + k * 5); g.lineTo(128 + s * 66, 104 + k * 11); g.stroke(); } } poly('#c14e52', 121, 105, 135, 105, 128, 113); g.strokeStyle = '#a85f1f'; g.lineWidth = 6; for (const x of [114, 128, 142]) { g.beginPath(); g.moveTo(x, 46); g.lineTo(x, 62); g.stroke(); } });
  // the lobby's mural: the street outside, in the building's own colours
  pic(0, 768, 640, 192, (w, h) => {
    fill('#f7c98b', 0, 0, w, h); fill('#f3a56d', 0, 46, w, 40); disc('#fff1cf', 470, 86, 44);
    poly('#c98676', 0, 108, 90, 70, 190, 104, 300, 62, 420, 106, 540, 74, 640, 100, 640, 192, 0, 192);
    const house = (x: number, y: number, ww: number, c: string) => { fill(c, x, y, ww, 160 - y); g.fillStyle = 'rgba(255,240,205,.92)'; for (let i = 0; i < Math.floor(ww / 18); i++) for (let j = 0; j < Math.floor((150 - y) / 20); j++) if ((i * 7 + j * 5) % 4) g.fillRect(x + 6 + i * 18, y + 8 + j * 20, 9, 11); };
    house(34, 82, 76, '#f2efe8'); house(110, 66, 58, '#c9252b'); house(168, 82, 58, '#ecb51f'); house(226, 74, 58, '#2a62b8'); house(284, 86, 58, '#1c9a98'); house(342, 104, 62, '#c21550'); house(520, 104, 84, '#e06a1c');
    fill('#3b3f47', 0, 158, w, 34); g.fillStyle = '#f5e7c4'; for (let x = 8; x < w; x += 44) g.fillRect(x, 173, 24, 4);
    for (const [x, hh] of [[20, 90], [420, 112], [500, 86], [622, 118]]) palm('#23423a', x, 160, hh);
  });
  // the noticeboard: a lost scarf, a potluck, yoga, the cat
  pic(640, 880, 192, 144, (w, h) => {
    fill('#b98a58', 0, 0, w, h);
    const note = (x: number, y: number, ww: number, hh: number, c: string, t: string[], tilt: number) => { g.save(); g.translate(x + ww / 2, y + hh / 2); g.rotate(tilt); g.fillStyle = c; g.fillRect(-ww / 2, -hh / 2, ww, hh); g.fillStyle = '#2a2622'; t.forEach((s, i) => { g.font = `${i ? 600 : 800} ${i ? 9 : 13}px ${FACE}`; g.fillText(s, 0, -hh / 2 + 13 + i * 12); }); disc('#c9252b', 0, -hh / 2 + 2, 3); g.restore(); };
    note(8, 8, 82, 58, '#fff8e6', ['QUIET', 'music down after', 'ten, please.', 'Thank you'], -0.03);
    note(100, 10, 84, 56, '#ffe38a', ['POTLUCK', 'floor 3, Sunday', 'bring a chair'], 0.04);
    note(10, 76, 78, 58, '#bfe3df', ['FOUND', 'one blue scarf', 'ask Odette'], 0.03);
    note(98, 76, 86, 60, '#f7c6cf', ['MEZZ', 'has had breakfast.', 'She will say', 'she has not.'], -0.03);
  });
  pic(832, 880, 192, 144, (w, h) => { fill('#5d4a38', 0, 0, w, h); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const x = 3 + i * 48, y = 3 + j * 36; fill('#c9a66b', x, y, 42, 30); fill('#e3c890', x, y, 42, 3); fill('#3a2c20', x + 6, y + 9, 30, 4); disc('#6b5233', x + 34, y + 21, 3); fill('#f4ecd8', x + 6, y + 18, 14, 6); } });
  const mat = (x: number, c: string, ink: string, t: string) => pic(x, 960, 128, 64, (w, h) => { fill(c, 0, 0, w, h); g.strokeStyle = ink; g.lineWidth = 3; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = ink; g.font = `800 30px ${FACE}`; g.fillText(t, w / 2, h / 2 + 2); });
  mat(64, '#a5835c', '#2b2119', 'HELLO'); mat(192, '#5b6168', '#f1ead8', 'HOME');
  pic(320, 960, 320, 64, (w, h) => { fill('#efe3cb', 0, 0, w, h); const c = ['#c9252b', '#ecb51f', '#2a62b8', '#1c9a98']; for (let i = 0; i < 4; i++) { fill(c[i], 14 + i * 76, 0, 30, h); fill('#efe3cb', 24 + i * 76, 0, 4, h); } fill('#2b2622', 0, 0, 5, h); fill('#2b2622', w - 5, 0, 5, h); });
  // ---- the second half
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const INK = ['#a3302b', '#d99a2b', '#27527f', '#1d7a74', '#e9dcc0', '#5a2438', '#c65f2e', '#3e4a3a', '#8b6a48', '#e6c26a'];
  for (let i = 0; i < 6; i++) pic((i % 3) * 128, 1024 + Math.floor(i / 3) * 48, 128, 48, (w, h) => {
    fill('#20160f', 0, 0, w, h); let x = 1; while (x < w - 6) {
      if (rnd() < 0.09 && x < w - 30) { for (let k = 0; k < 3; k++) fill(INK[Math.floor(rnd() * 10)], x + k, h - 8 - k * 7, 24 - k * 2, 6); x += 27; continue; }
      const ww = 5 + rnd() * 7, hh = h * (0.66 + rnd() * 0.3), c = INK[Math.floor(rnd() * 10)]; fill(c, x, h - hh, ww - 1, hh); fill('rgba(255,240,200,.6)', x + 1, h - hh * 0.82, ww - 3, 2.5); if (rnd() < 0.5) fill('rgba(255,240,200,.45)', x + 1, h - hh * 0.3, ww - 3, 2); fill('rgba(0,0,0,.25)', x + ww - 2, h - hh, 1, hh); x += ww;
    } });
  const rugMat = (i: number, c: string, ink: string, draw: (w: number, h: number) => void) => pic(384 + (i % 4) * 128, 1024 + Math.floor(i / 4) * 64, 128, 64, (w, h) => { fill(c, 0, 0, w, h); g.strokeStyle = ink; g.lineWidth = 3; g.strokeRect(5, 5, w - 10, h - 10); g.fillStyle = ink; draw(w, h); });
  const word = (t: string, px: number, x = 64, y = 34) => { g.font = `800 ${px}px ${FACE}`; g.fillText(t, x, y); };
  rugMat(0, '#b08a5c', '#2b2119', () => word('COME IN', 26)); rugMat(1, '#26464a', '#f1d9a4', () => { for (let k = 0; k < 9; k++) { g.save(); g.translate(64, 56); g.rotate((k - 4) * 0.36); g.fillRect(-2.5, -46, 5, 26); g.restore(); } disc('#f1d9a4', 64, 58, 15, Math.PI, 0); });
  rugMat(2, '#b08a5c', '#a3302b', () => { word('HOLA', 32); }); rugMat(3, '#e6d3ab', '#27527f', (w) => { for (let k = 0; k < 6; k++) fill(['#a3302b', '#d99a2b', '#27527f', '#1d7a74'][k % 4], 12 + k * 18, 11, 11, 42); void w; });
  rugMat(4, '#8a5a3a', '#f3e2c0', () => { for (const x of [34, 64, 94]) { disc('#f3e2c0', x, 38, 8); for (let k = 0; k < 4; k++) disc('#f3e2c0', x - 10.5 + k * 7, 25 - (k % 3 ? 4 : 0), 3.4); } });
  rugMat(5, '#3b4148', '#f1ead8', () => word('OH, YOU', 25)); rugMat(6, '#a9875b', '#1d5a3c', () => { for (let k = 0; k < 3; k++) { g.save(); g.translate(30 + k * 34, 34); g.fillRect(-1.5, -4, 3, 20); for (let j = 0; j < 5; j++) { g.save(); g.rotate((j - 2) * 0.6); g.beginPath(); g.ellipse(0, -13, 3.6, 11, 0, 0, 7); g.fill(); g.restore(); } g.restore(); } });
  rugMat(7, '#c65f2e', '#fbeccb', () => word('SHOES OFF', 22));
  const paper = (i: number, c: string, draw: () => void) => pic(896 + (i % 2) * 64, 1024 + Math.floor(i / 2) * 64, 64, 64, () => { fill(c, 0, 0, 64, 64); draw(); });
  const pen = (c: string, w: number, ...p: number[]) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  paper(0, '#fdf7e6', () => { disc('#f4b81f', 50, 13, 7); fill('#c9252b', 16, 30, 28, 24); poly('#2a62b8', 12, 31, 30, 14, 48, 31); fill('#ecb51f', 26, 40, 9, 14); pen('#3f8d46', 4, 2, 56, 62, 57); });
  paper(1, '#fdf7e6', () => { disc('#e58a35', 30, 38, 13); poly('#e58a35', 19, 30, 21, 16, 30, 26); poly('#e58a35', 41, 30, 39, 16, 30, 26); disc('#222', 25, 36, 2); disc('#222', 35, 36, 2); pen('#222', 1.6, 27, 43, 30, 45, 33, 43); pen('#c21550', 2.5, 48, 50, 54, 44, 58, 52, 52, 58, 48, 50); });
  paper(2, '#dff0f3', () => { fill('#2a62b8', 0, 44, 64, 20); poly('#c9252b', 10, 42, 54, 42, 46, 53, 18, 53); pen('#5a3a20', 2.5, 32, 42, 32, 12); poly('#fff', 34, 14, 52, 38, 34, 38); disc('#f4b81f', 12, 13, 7); });
  paper(3, '#fbe3e0', () => { for (const [x, y, c] of [[20, 24, '#c21550'], [42, 20, '#ecb51f'], [32, 40, '#2a62b8']] as [number, number, string][]) { for (let k = 0; k < 5; k++) disc(c, x + Math.cos(k * 1.257) * 6, y + Math.sin(k * 1.257) * 6, 4.4); disc('#fff6d6', x, y, 3.4); pen('#3f8d46', 2, x, y + 9, 32, 60); } });
  // the lounge's rug: a red field, a stepped diamond, a border
  pic(0, 1152, 256, 192, (w, h) => {
    fill('#1f3440', 0, 0, w, h); fill('#e2c48e', 9, 9, w - 18, h - 18); fill('#a5352b', 15, 15, w - 30, h - 30);
    for (let x = 22; x < w - 26; x += 18) for (const y of [20, h - 32]) poly('#e2c48e', x, y + 6, x + 7, y, x + 14, y + 6, x + 7, y + 12); for (let y = 40; y < h - 48; y += 18) for (const x of [20, w - 32]) poly('#e2c48e', x, y + 7, x + 6, y, x + 12, y + 7, x + 6, y + 14);
    fill('#1f3440', 38, 38, w - 76, h - 76); fill('#b8452f', 42, 42, w - 84, h - 84);
    const step = (cx: number, r: number, c: string) => { g.fillStyle = c; for (let k = -5; k <= 5; k++) { const ww = r * (1 - Math.abs(k) / 6) * 1.5; g.fillRect(cx - ww, h / 2 + k * r / 6.2 - r / 12.4, ww * 2, r / 6 + 1); } };
    for (const cx of [84, 172]) { step(cx, 44, '#1f3440'); step(cx, 37, '#e2c48e'); step(cx, 29, '#d0892c'); step(cx, 19, '#1d6f6c'); step(cx, 9, '#f3e2c0'); }
    for (const [x, y] of [[52, 52], [w - 60, 52], [52, h - 60], [w - 60, h - 60], [124, 50], [124, h - 58]]) { fill('#e2c48e', x, y, 8, 8); fill('#1f3440', x + 2.5, y + 2.5, 3, 3); }
    g.strokeStyle = 'rgba(20,10,8,.16)'; g.lineWidth = 1; for (let y = 1; y < h; y += 3) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  });
  pic(256, 1152, 192, 192, () => { fill('#e7d2a6', 0, 0, 192, 192); for (const [r, c] of [[94, '#1f3440'], [88, '#e7d2a6'], [82, '#c65f2e'], [66, '#e7d2a6'], [62, '#1d6f6c'], [46, '#e7d2a6'], [42, '#d99a2b'], [24, '#f3e6c8'], [12, '#a5352b']] as [number, string][]) disc(c, 96, 96, r); for (let k = 0; k < 24; k++) { const a = k * 0.2618; disc('#f3e6c8', 96 + Math.cos(a) * 74, 96 + Math.sin(a) * 74, 3.6); } for (let k = 0; k < 12; k++) { const a = k * 0.5236; disc('#f3e6c8', 96 + Math.cos(a) * 54, 96 + Math.sin(a) * 54, 3.4); } });
  // the coffee corner's board, in chalk
  pic(448, 1152, 192, 192, (w, h) => {
    fill('#22302c', 0, 0, w, h); g.fillStyle = '#f5ead0'; g.font = `800 30px ${FACE}`; g.fillText('COFFEE', w / 2, 27); g.fillStyle = '#f2b45a'; g.font = `700 16px ${FACE}`; g.fillText('help yourself', w / 2, 50); pen('#f5ead0', 2, 22, 63, 170, 63);
    g.fillStyle = '#f5ead0'; g.font = `600 17px ${FACE}`; ['ESPRESSO', 'FLAT WHITE', 'HOT CHOCOLATE', 'TEA, ALL KINDS'].forEach((t, i) => g.fillText(t, w / 2, 82 + i * 20));
    g.strokeStyle = '#f2b45a'; g.lineWidth = 3; g.strokeRect(72, 160, 38, 22); g.beginPath(); g.arc(112, 171, 7, -1.4, 1.4); g.stroke(); void h; });
  // two paintings: the building's colours cut on the slant, as on the wall by the pool; a wall of leaves
  pic(640, 1200, 384, 144, (w, h) => {
    fill('#f4e6c8', 0, 0, w, h); poly('#1c9a98', 0, 0, 96, 0, 0, 104); poly('#ecb51f', 96, 0, 150, 0, 24, 144, 0, 144, 0, 104); poly('#2a62b8', 150, 0, 226, 0, 100, 144, 24, 144); poly('#e06a1c', 226, 0, 262, 0, 136, 144, 100, 144); poly('#7fc4c8', 262, 0, 330, 0, 262, 78, 194, 78); poly('#c9252b', 194, 78, 262, 78, 204, 144, 136, 144); poly('#f0a93a', 330, 0, 384, 0, 384, 60, 310, 144, 204, 144); poly('#17616a', 384, 60, 384, 144, 310, 144); disc('#fff3d2', 330, 48, 21); });
  pic(0, 1344, 256, 192, (w, h) => { fill('#123b39', 0, 0, w, h); const c = ['#1f6a52', '#2f8a5b', '#5aa55e', '#d99a2b', '#c65f2e']; for (let i = 0; i < 30; i++) { const x = rnd() * w, y = rnd() * h, a = rnd() * 6.28, l = 26 + rnd() * 34; g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c[i % 7 > 4 ? 3 + (i % 2) : i % 3]; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -l * 0.42, l, 0); g.quadraticCurveTo(0, l * 0.42, -l, 0); g.fill(); g.strokeStyle = 'rgba(10,40,36,.6)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); g.restore(); } });
  pic(256, 1344, 96, 64, (w, h) => { fill('#fbf5e4', 0, 0, w, h); fill('#c9252b', 0, 0, w, 11); fill('#2a2622', 8, 20, 50, 5); fill('#8a8378', 8, 30, 38, 4); fill('#8a8378', 8, 38, 44, 4); for (let x = 8; x < 88; x += 5) fill('#2a2622', x, 48, 1 + (x % 3), 11); });
  pic(352, 1344, 96, 64, (w, h) => { fill('#f7efdc', 0, 0, w, h); fill('#e58a35', 6, 6, 38, 30); disc('#fff1cf', 26, 22, 8); for (let k = 0; k < 6; k++) fill('#9a9184', 52, 8 + k * 9, 36 - (k % 3) * 6, 3); fill('#2a2622', 6, 42, 38, 5); fill('#9a9184', 6, 51, 34, 3); fill('#d8ccb2', 47, 0, 2, h); });
}
