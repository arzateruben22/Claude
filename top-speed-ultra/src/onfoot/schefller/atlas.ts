// The Schefller, inside: its one picture sheet. Numerals, signs, eight pictures for the hallways, the lobby's mural,
// the noticeboard, the mailboxes and the mats, all painted here in code (our own drawings), on one 1024 px canvas
// (512 px in Retro, which is all its pixels can show). Everything inside samples this one texture.
import * as THREE from 'three';

const S = 1024;
/** a rectangle of the sheet (from its top left, in 1024ths) as the uv a Look wants */
const at = (x: number, y: number, w: number, h: number) => [(x + 1) / S, 1 - (y + h - 1) / S, (x + w - 1) / S, 1 - (y + 1) / S] as const;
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
} as const;

const FACE = '"Avenir Next Condensed", "Roboto Condensed", "Arial Narrow", "Helvetica Neue", Arial, sans-serif';

export function paintAtlas(size: 512 | 1024): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const g = cv.getContext('2d')!; g.scale(size / S, size / S);
  g.fillStyle = '#fff'; g.fillRect(0, 0, S, S);
  // the cut-outs: cream where the sheet is white, the wall's own paint where it is black
  g.fillStyle = '#000'; g.fillRect(0, 0, S, 384); g.fillRect(640, 768, 384, 112);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const glyph = (t: string, x: number, y: number, w: number, h: number, px: number, weight = 800) => { g.font = `${weight} ${px}px ${FACE}`; const k = Math.min(1, (w - 10) / g.measureText(t).width); g.save(); g.translate(x + w / 2, y + h / 2 + px * 0.04); g.scale(k, 1); g.fillText(t, 0, 0); g.restore(); };
  // (the storeys' row: L, R, then 2 to 7; 8, 9, 0 and 1 under it, so a storey's number is also its place in the row)
  ['L', 'R', '2', '3', '4', '5', '6', '7'].forEach((c, i) => glyph(c, i * 128, 0, 128, 192, 206));
  ['8', '9', '0', '1'].forEach((c, i) => glyph(c, i * 128, 192, 128, 192, 206));
  const arrow = (x: number, turn: number) => { g.save(); g.translate(x + 64, 288); g.rotate(turn); g.lineWidth = 18; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(0, 42); g.lineTo(0, -42); g.moveTo(-32, -10); g.lineTo(0, -44); g.lineTo(32, -10); g.stroke(); g.restore(); };
  arrow(512, -Math.PI / 2); arrow(640, Math.PI / 2); arrow(768, 0);
  g.lineWidth = 16; g.lineJoin = 'miter'; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(908, 340); for (let i = 0; i < 4; i++) { g.lineTo(908 + i * 26 + 14, 340 - i * 30); g.lineTo(908 + i * 26 + 14, 310 - i * 30); } g.lineTo(1012, 220); g.stroke();
  { const t = [...'THE SCHEFLLER'], gap = 6; g.font = `800 52px ${FACE}`; g.textAlign = 'left'; const wide = t.reduce((s, ch) => s + g.measureText(ch).width + gap, -gap), k = Math.min(1, 356 / wide); let x = 0; g.save(); g.translate(832 - wide * k / 2, 802); g.scale(k, 1); for (const ch of t) { g.fillText(ch, x, 0); x += g.measureText(ch).width + gap; } g.restore(); g.textAlign = 'center'; }
  glyph('MAIL', 640, 832, 128, 48, 40); glyph('STAIRS', 768, 832, 128, 48, 40); glyph('LIFT', 896, 832, 128, 48, 40);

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
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = size === 512 ? 2 : 6; t.name = 'schefller-atlas';
  return t;
}
