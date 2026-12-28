// The OC Vespera's materials (vespera.ts). Everything solid (leather, walnut, champagne metal, gloss black, chrome) is
// one material: a small palette of colour, roughness and metal, each part's uv set to its colour's cell, so the whole
// cabin and all the trim are one draw call. The painted, woven and lit parts have their own.
import * as T from 'three';
import * as M from '../preview/car-mats';
import { TREAD_V } from '../preview/car-wheel';
import { drawOcMark } from '../preview/oc-mark';
import { withAO, type Kit } from '../preview/car-kit';
import type { ShutLine } from '../preview/car-mats';
import { ownedTexture, ownMade, paintCanvas, wiped } from '../game/render/own-pixels';

export type Cell = keyof typeof CELLS;
// sRGB, roughness, metal
const CELLS = {
  black: [0x040405, 0.16, 0], matt: [0x08080a, 0.72, 0], floor: [0x140a0c, 0.9, 0], ivory: [0xd9c5a0, 0.5, 0],
  ivoryDark: [0xa98f69, 0.6, 0], oxblood: [0x4a0a16, 0.46, 0], oxDark: [0x24060b, 0.6, 0], walnut: [0x3e1c0c, 0.24, 0],
  walnutLight: [0x64301a, 0.24, 0], champagne: [0xd8b07e, 0.24, 1], champDark: [0x8a6a45, 0.36, 1], chrome: [0xe4e6e8, 0.08, 1],
  mirror: [0xb9bfc6, 0.02, 1], titan: [0x8a7f78, 0.26, 1], burnt: [0x3f3a44, 0.34, 1], cream: [0xe9dfc4, 0.55, 0],
  ruby: [0x8c0a1c, 0.12, 0.1], rubyDark: [0x2a0308, 0.14, 0], needle: [0xc23a18, 0.5, 0], iceOff: [0x8d979f, 0.12, 0.2],
  graphite: [0x24262b, 0.34, 0.7], amberOff: [0x4a2a08, 0.2, 0], steel: [0x9a9da2, 0.35, 1], caliper: [0x7d0a1a, 0.22, 0.15], rubber: [0x101011, 0.82, 0], weave: [0x151517, 0.42, 0],
} as const;
const NAMES = Object.keys(CELLS) as Cell[], N = 8;
/** file a part under the palette, all of it in one colour */
export function tone(k: Kit, cell: Cell, g: T.BufferGeometry | null, m?: T.Matrix4 | null, key = 'trim') {
  if (!g) return;
  const i = NAMES.indexOf(cell), u = ((i % N) + 0.5) / N, v = (Math.floor(i / N) + 0.5) / N, n = g.attributes.position.count, uv = new Float32Array(n * 2);
  for (let j = 0; j < n; j++) { uv[j * 2] = u; uv[j * 2 + 1] = v; }
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  k.add(key, g, m);
}
function palette() {
  const c = new Uint8Array(N * N * 4), r = new Uint8Array(N * N * 4);
  NAMES.forEach((k, i) => {
    const [hex, rough, metal] = CELLS[k], j = i * 4;
    c[j] = hex >> 16; c[j + 1] = hex >> 8 & 255; c[j + 2] = hex & 255; c[j + 3] = 255;
    r[j] = 255; r[j + 1] = Math.round(rough * 255); r[j + 2] = Math.round(metal * 255); r[j + 3] = 255;
  });
  const mk = (d: Uint8Array, srgb: boolean) => { const t = new T.DataTexture(d, N, N); t.magFilter = t.minFilter = T.NearestFilter; t.generateMipmaps = false; if (srgb) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { map: mk(c, true), rm: mk(r, false) };
}
/** where the dash's parts stand, x and y in the car's frame (r the dial's radius): the driver's cockpit and the cabin seen
 *  through the glass share them. The two big dials and the three small ones stand inside the wheel's rim as the driver
 *  looks, the clock and the radio just past his fists, the switches under the spokes */
export const DASH = {
  revs: [-0.45, 0.79, 0.056], speed: [-0.29, 0.79, 0.056], oil: [-0.37, 0.842, 0.022], fuel: [-0.512, 0.712, 0.024], heat: [-0.228, 0.712, 0.024], clock: [-0.67, 0.8, 0.028],
  radio: [-0.03, 0.8], switches: [-0.56, -0.51, -0.46, -0.28, -0.23, -0.18], switchY: 0.594, gate: [-0.05, 0.655, -0.565],
} as const;
/** the cabin's dials: what each reads from and to, its big marks, the marks between two of them, its words. The driver's
 *  cockpit (preview/cockpit-vespera.ts) and the cabin seen through the glass print the same faces. A needle at the share f
 *  of the way round stands at dialAngle(face, f), radians clockwise from three o'clock */
export const DIALS = {
  speed: { max: 300, big: 5, small: 6, words: ['0', '60', '120', '180', '240', '300'], name: 'MPH', wide: true },
  revs: { max: 10, big: 10, small: 2, words: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'], name: 'RPM x 1000', wide: true },
  fuel: { max: 1, big: 4, small: 2, words: ['0', '', '½', '', '1'], name: 'FUEL USE', wide: false },
  oil: { max: 1, big: 4, small: 2, words: ['0', '', '4', '', '8'], name: 'OIL BAR', wide: false },
  heat: { max: 5, big: 5, small: 1, words: ['0', '1', '2', '3', '4', '5'], name: 'HEAT', wide: false },
  clock: { max: 12, big: 12, small: 1, words: [], name: '', wide: false },
} as const;
export type DialFace = keyof typeof DIALS;
/** the Tempesta's redline (its engine is the Vespera's), where the revs dial turns red */
export const REDLINE = 8.5;
export const dialAngle = (k: DialFace, f: number) => (k === 'clock' ? Math.PI * (1.5 + 2 * f) : DIALS[k].wide ? Math.PI * (0.75 + 1.5 * f) : Math.PI * (0.92 + 1.16 * f));
const INK = '#2a1a10';
/** one cream face, centred, r its radius in the sheet's pixels */
export function drawFace(g: CanvasRenderingContext2D, k: DialFace, cx: number, cy: number, r: number) {
  const D = DIALS[k], at = (a: number, q: number): [number, number] => [cx + Math.cos(a) * r * q, cy + Math.sin(a) * r * q];
  const f = g.createRadialGradient(cx, cy - r * 0.15, r * 0.1, cx, cy, r); f.addColorStop(0, '#f6eed8'); f.addColorStop(0.75, '#eadfc2'); f.addColorStop(1, '#cdbd95');
  g.fillStyle = f; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
  g.strokeStyle = 'rgba(70,44,22,0.5)'; g.lineWidth = r * 0.012; g.beginPath(); g.arc(cx, cy, r * 0.965, 0, 7); g.stroke();
  if (D.wide) { g.lineWidth = r * 0.008; g.beginPath(); g.arc(cx, cy, r * 0.4, 0, 7); g.stroke(); }
  if (k === 'revs') { g.strokeStyle = '#b0241a'; g.lineWidth = r * 0.06; g.beginPath(); g.arc(cx, cy, r * 0.9, dialAngle(k, REDLINE / 10), dialAngle(k, 1)); g.stroke(); }
  const n = D.big * D.small;
  for (let i = 0; i <= n; i++) {
    if (k === 'clock' && i === n) break;
    const a = dialAngle(k, i / n), big = i % D.small === 0;
    g.strokeStyle = (k === 'revs' && i / n * 10 >= REDLINE) || (k === 'heat' && i === n) ? '#a51f16' : INK; g.lineWidth = r * (big ? (D.wide ? 0.034 : 0.05) : D.wide ? 0.014 : 0.026);
    g.beginPath(); g.moveTo(...at(a, 0.93)); g.lineTo(...at(a, big ? 0.8 : 0.86)); g.stroke();
  }
  g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle';
  const words = k === 'clock' ? ['12', '3', '6', '9'] : D.words, px = k === 'speed' ? 0.25 : k === 'revs' ? 0.23 : k === 'clock' ? 0.32 : 0.34;
  g.font = `700 ${Math.round(r * px)}px Georgia, 'Times New Roman', serif`;
  words.forEach((w, i) => { if (w) { g.fillStyle = k === 'revs' && i >= 9 ? '#a51f16' : INK; g.fillText(w, ...at(dialAngle(k, k === 'clock' ? i / 4 : i / (words.length - 1)), D.wide ? 0.645 : k === 'clock' ? 0.56 : 0.56)); } });
  g.fillStyle = INK;
  if (D.name) { g.font = `600 ${Math.round(r * (D.wide ? 0.095 : 0.2))}px Georgia, 'Times New Roman', serif`; g.fillText(D.name, cx, cy + r * (D.wide ? -0.26 : 0.52)); }
}
// the outside cabin's dials' faces and the rear plate (one small drawn sheet): rows of cells, uv from `print`
export const PRINT = { speed: [0, 0, 0.25, 0.5], revs: [0.25, 0, 0.5, 0.5], fuel: [0.5, 0, 0.625, 0.25], oil: [0.625, 0, 0.75, 0.25], heat: [0.75, 0, 0.875, 0.25], clock: [0.875, 0, 1, 0.25], horn: [0.5, 0.25, 0.625, 0.5], plate: [0, 0.5, 1, 1] } as const;
// (painted once: kept as pixels, not as canvases, and painted again if the browser refused one: game/render/own-pixels.ts)
const printSheet = () => ownMade(() => {
  const W = 1024, H = 512, [c, g] = paintCanvas(W, H, false);
  g.fillStyle = '#0a0a0b'; g.fillRect(0, 0, W, H);
  for (const [k, [u0, v0, u1]] of Object.entries(PRINT) as [DialFace | 'horn' | 'plate', readonly number[]][]) if (k in DIALS) { const d = (u1 - u0) * W; drawFace(g, k as DialFace, u0 * W + d / 2, v0 * H + d / 2, d * 0.48); }
  g.fillStyle = '#e9dfc4'; g.fillRect(512, 128, 128, 128); drawOcMark(g, 532, 160, 88, 64, '#4a0a16');   // the horn button: cream, the mark in oxblood
  // the rear plate: smoked black, a champagne hairline, the OC mark
  const bg = g.createLinearGradient(0, 256, 0, 512); bg.addColorStop(0, '#1d1a1c'); bg.addColorStop(1, '#0a090a');
  g.fillStyle = bg; g.fillRect(0, 256, 1024, 256); g.strokeStyle = '#8f7550'; g.lineWidth = 8; g.strokeRect(10, 266, 1004, 236);
  drawOcMark(g, 362, 304, 300, 160, '#e6e1d8');
  const t = ownedTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.flipY = false;
  return t;
});

export const CHERRY = 0x72081c;
// panel lines that no part needs to open on: the bonnet and the fuel flap (the doors are real cuts)
const LINES: ShutLine[] = [
  { plane: 'top', pts: [[-0.4, -1.95], [0.4, -1.95], [0.56, -1.23], [-0.56, -1.23]], r: 0.1 },
  { plane: 'side', pts: [[1.02, 0.79], [1.15, 0.79], [1.15, 0.87], [1.02, 0.87]], r: 0.03, side: 1 },
];
const inPage = typeof document !== 'undefined';
export type VesperaMats = ReturnType<typeof make>;
function make(high: boolean) {
  const q = high ? 'high' as const : 'phone' as const, p = palette();
  const candy = { flake: 0.13, metal: 0.72, rough: 0.27, coatRough: 0.025, candy: 0.8, night: 0.1 };
  const paint = M.paint(CHERRY, q, LINES, { key: 'vespera', ...candy }), shell = M.paint(CHERRY, q, [], { key: 'vespera-leaf', ...candy });
  const carbon = M.carbon(q, 0.05, { tint: high ? 0xa8a4a6 : 0x8c888a, cc: 0.12, env: 0.45, weave: 3 });
  const trim = withAO(Object.assign(new T.MeshStandardMaterial({ map: p.map, roughnessMap: p.rm, metalnessMap: p.rm, roughness: 1, metalness: 1 }), { name: 'vespera-trim' }));
  const print = Object.assign(new T.MeshStandardMaterial(inPage ? { map: printSheet(), roughness: 0.42 } : { color: 0xd9cba6 }), { name: 'vespera-print' });
  // the wheels' champagne: a machined face's fine lathe marks in the warm metal
  const champ = (M.machined(q) as T.MeshPhysicalMaterial).clone(); champ.color.setHex(0xe0bd8f); champ.name = 'vespera-champagne';
  champ.onBeforeCompile = M.machined(q).onBeforeCompile; champ.customProgramCacheKey = M.machined(q).customProgramCacheKey;
  const lit = (hex: number, k: number, name: string) => Object.assign(new T.MeshBasicMaterial({ color: new T.Color(hex).multiplyScalar(k), toneMapped: false }), { name });
  return {
    paint, shell, carbon, trim, print, champ,
    glass: M.glass('vespera', 0.66, { env: 0.9 }), mesh: high ? M.hexMeshOC(0.11, 0x2b2627) : null,
    tyre: M.tyre(q, TREAD_V), disc: M.disc(q),
    ice: lit(0xe6f6ff, 2.1, 'ice'), tail: lit(0xff1a38, 1.35, 'tail'), amber: lit(0xff9a20, 2.1, 'amber'), white: lit(0xf4f7ff, 1.7, 'reverse'),
  };
}
const cache = new Map<boolean, VesperaMats>();
export function vesperaMats(high: boolean) { let m = cache.get(high); if (!m) cache.set(high, m = make(high)); return m; }

// figured walnut under lacquer: long grain bent round knots, darker lines, fine pores (a made map, no file; it repeats)
function walnut(W: number, H: number) {
  const L = 64, cell = new Float32Array(L * L); let seed = 7;
  for (let i = 0; i < cell.length; i++) { seed = (seed * 16807) % 2147483647; cell[i] = seed / 2147483647; }
  const noise = (x: number, y: number, px: number, py: number) => {
    const i = Math.floor(x), j = Math.floor(y), f = x - i, h = y - j, a = f * f * (3 - 2 * f), b = h * h * (3 - 2 * h);
    const q = (m: number, n: number) => cell[(((n % py) + py) % py) * L + (((m % px) + px) % px)];
    return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b;
  };
  const d = new Uint8Array(W * H * 4), dark = [40, 21, 11], mid = [98, 56, 29], gold = [146, 93, 50];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / W, v = y / H, big = noise(u * 3, v * 4, 3, 4), warp = big * 2.1 + noise(u * 9, v * 9, 9, 9) * 0.45;
    const s = v * 13 + warp, line = Math.pow(0.5 + 0.5 * Math.sin(Math.PI * 2 * s), 2.2), fine = 0.5 + 0.5 * Math.sin(Math.PI * 2 * (s * 4 + noise(u * 5, v * 20, 5, 20)));
    const ph = Math.imul(Math.floor(x / 9 + (y * 37) % 9 / 9) * 7919 + y * 104729, 2654435761) >>> 24, k = 0.25 + 0.6 * big, j = (y * W + x) * 4;
    for (let c = 0; c < 3; c++) {
      const base = mid[c] + (gold[c] - mid[c]) * Math.max(0, k - 0.35) * 1.5;
      d[j + c] = Math.max(0, Math.min(255, (base * (1 - 0.5 * line) + dark[c] * 0.5 * line) * (0.86 + 0.14 * fine) * (ph > 232 ? 0.84 : 1)));
    }
    d[j + 3] = 255;
  }
  const t = new T.DataTexture(d, W, H); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true;
  return t;
}
/** the driver's cockpit's print: the dials, the radio's scale, the gate's numbers, the switches' words, the car's name.
 *  Cells in shares of the sheet from its top left: x0, y0, x1, y1 */
export const SHEET = {
  speed: [0, 0, 0.5, 0.5], revs: [0.5, 0, 1, 0.5], fuel: [0, 0.5, 0.25, 0.75], oil: [0.25, 0.5, 0.5, 0.75], heat: [0.5, 0.5, 0.75, 0.75], clock: [0.75, 0.5, 1, 0.75],
  scale: [0, 0.75, 0.625, 0.875], name: [0, 0.875, 0.5, 1], horn: [0.5, 0.875, 0.625, 1],
  LAMPS: [0.625, 0.75, 0.8125, 0.79], WIPERS: [0.8125, 0.75, 1, 0.79], TURN: [0.625, 0.79, 0.8125, 0.83], TC: [0.8125, 0.79, 1, 0.83], ABS: [0.625, 0.83, 0.8125, 0.87], RADIO: [0.8125, 0.83, 1, 0.87],
  R: [0.64, 0.89, 0.68, 0.94], 1: [0.68, 0.89, 0.72, 0.94], 2: [0.72, 0.89, 0.76, 0.94], 3: [0.76, 0.89, 0.8, 0.94], 4: [0.8, 0.89, 0.84, 0.94], 5: [0.84, 0.89, 0.88, 0.94], 6: [0.88, 0.89, 0.92, 0.94], 7: [0.92, 0.89, 0.96, 0.94],
} as const;
/** the radio's scale: the share of the window where a frequency stands */
export const RADIO_FM = (mhz: number) => 0.05 + 0.9 * (mhz - 88) / 20;
const cockpitSheet = (S: number) => ownMade(() => {
  const [c, g] = paintCanvas(S, S, false), [e, h] = paintCanvas(S / 2, S / 2, false), box = (k: keyof typeof SHEET) => { const [a, b, x, y] = SHEET[k]; return [a * S, b * S, (x - a) * S, (y - b) * S] as const; };
  g.fillStyle = '#0a090a'; g.fillRect(0, 0, S, S);
  for (const k of Object.keys(DIALS) as DialFace[]) { const [x, y, w] = box(k); drawFace(g, k, x + w / 2, y + w / 2, w * 0.49); }
  { const [x, y, w] = box('speed'); drawOcMark(g, x + w * 0.44, y + w * 0.29, w * 0.12, w * 0.05, INK); }
  {   // the radio: a cream glass scale, 88 to 108, the numbers over the line and the ticks under it
    const [x, y, w, d] = box('scale'), f = g.createLinearGradient(0, y, 0, y + d); f.addColorStop(0, '#e6d9b6'); f.addColorStop(0.5, '#f4ead0'); f.addColorStop(1, '#dccda4');
    g.fillStyle = f; g.fillRect(x, y, w, d); g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${Math.round(d * 0.32)}px Georgia, 'Times New Roman', serif`;
    for (let m = 88; m <= 108; m++) { const px = x + w * RADIO_FM(m), big = m % 4 === 0; g.fillRect(px - d * (big ? 0.016 : 0.009), y + d * 0.58, d * (big ? 0.032 : 0.018), d * (big ? 0.26 : 0.16)); if (big) g.fillText(String(m), px, y + d * 0.33); }
    g.fillStyle = '#8a1d14'; g.fillRect(x + w * 0.03, y + d * 0.56, w * 0.94, d * 0.022);
  }
  {   // the maker's plate, for the passenger's side
    const [x, y, w, d] = box('name'), f = g.createLinearGradient(x, y, x + w, y + d); f.addColorStop(0, '#d9b483'); f.addColorStop(0.5, '#f0d6ac'); f.addColorStop(1, '#c39a66');
    g.fillStyle = f; g.fillRect(x, y, w, d); g.strokeStyle = '#4a2c12'; g.lineWidth = d * 0.03; g.strokeRect(x + d * 0.09, y + d * 0.09, w - d * 0.18, d * 0.82);
    drawOcMark(g, x + w * 0.05, y + d * 0.26, w * 0.24, d * 0.48, '#3a1c0c');
    g.fillStyle = '#3a1c0c'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = `italic 700 ${Math.round(d * 0.54)}px Georgia, 'Times New Roman', serif`; g.fillText('Vespera', x + w * 0.34, y + d * 0.52);
  }
  { const [x, y, w, d] = box('horn'); g.fillStyle = '#e9dfc4'; g.fillRect(x, y, w, d); drawOcMark(g, x + w * 0.16, y + d * 0.28, w * 0.68, d * 0.44, '#4a0a16'); }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const k of ['LAMPS', 'WIPERS', 'TURN', 'TC', 'ABS', 'RADIO'] as const) { const [x, y, w, d] = box(k); g.fillStyle = '#17100c'; g.fillRect(x, y, w, d); g.fillStyle = '#efe3c4'; g.font = `700 ${Math.round(d * 0.86)}px Georgia, 'Times New Roman', serif`; g.fillText(k, x + w / 2, y + d * 0.54, w * 0.94); }
  for (const k of ['R', 1, 2, 3, 4, 5, 6, 7] as const) { const [x, y, w, d] = box(k); g.fillStyle = '#17100c'; g.fillRect(x, y, w, d); g.fillStyle = k === 'R' ? '#e0563c' : '#efe3c4'; g.font = `700 ${Math.round(d * 0.8)}px Georgia, 'Times New Roman', serif`; g.fillText(String(k), x + w / 2, y + d * 0.54); }
  // the warm bulbs: the same print, lit from two small lamps at each face's edge, the metal plates left dark
  h.drawImage(c, 0, 0, S / 2, S / 2); h.globalCompositeOperation = 'multiply';
  for (const k of ['speed', 'revs', 'fuel', 'oil', 'heat', 'clock', 'scale'] as const) {
    const [x, y, w, d] = box(k).map((n) => n / 2), f = h.createLinearGradient(x, y, x, y + d); f.addColorStop(0, '#ffcf8c'); f.addColorStop(0.5, '#c98a4a'); f.addColorStop(1, '#ffc27a'); h.fillStyle = f; h.fillRect(x, y, w, d);
  }
  { const [x, y, w, d] = box('name').map((n) => n / 2); h.fillStyle = '#1a120a'; h.fillRect(x, y, w, d); }
  const tex = (k: HTMLCanvasElement) => { const t = ownedTexture(k); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
  return { map: tex(c), glow: tex(e) };
});
/** the small windows that change (the trip, the gear, the route, the station): one drawn strip, redrawn when a word does */
export interface Windows { tex: T.Texture | null; draws: number; shown: Record<string, string>; set(words: Record<'trip' | 'gear' | 'route' | 'station', string>): boolean }
export const WINDOW = { trip: [0, 0, 0.625, 0.3125], gear: [0.6875, 0, 1, 0.625], route: [0, 0.34375, 0.625, 0.65625], station: [0, 0.6875, 1, 1] } as const;
function windows(high: boolean): Windows {
  const W = high ? 512 : 256, H = W / 2, c = inPage ? document.createElement('canvas') : null;
  if (c) { c.width = W; c.height = H; }
  const t = c ? new T.CanvasTexture(c) : null; if (t) { t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; }
  let last = '';
  const me: Windows = { tex: t, draws: 0, shown: {}, set(w) {
    const key = [...Object.values(w), wiped.n].join('|'); if (key === last) return false;   // (a lost graphics context: drawn again)
    last = key; me.shown = { ...w }; me.draws++;
    const g = c?.getContext('2d'); if (!g || !t) return true;
    g.fillStyle = '#0b0a0a'; g.fillRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const k of ['trip', 'gear', 'route', 'station'] as const) {
      const [a, b, x1, y1] = WINDOW[k], x = a * W, y = b * H, ww = (x1 - a) * W, hh = (y1 - b) * H;
      g.fillStyle = '#15110e'; g.fillRect(x, y, ww, hh);
      if (k === 'trip') {   // drums: a digit each, the tenths' drum cream
        const n = w.trip.length, d = ww / n; g.font = `700 ${Math.round(hh * 0.84)}px Georgia, 'Times New Roman', serif`;
        [...w.trip].forEach((ch, i) => { const last1 = i === n - 1; g.fillStyle = last1 ? '#eadfc4' : '#1f1915'; g.fillRect(x + i * d + 1, y + 1, d - 2, hh - 2); g.fillStyle = last1 ? '#8a1d14' : '#efe4c8'; g.fillText(ch, x + (i + 0.5) * d, y + hh * 0.55); });
      } else { g.fillStyle = k === 'gear' && w.gear === 'R' ? '#ff6a4a' : '#f8ecd0'; g.font = `700 ${Math.round(hh * (k === 'gear' ? 1.05 : 0.8))}px Georgia, 'Times New Roman', serif`; g.fillText(w[k], x + ww / 2, y + hh * 0.55, ww * 0.94); }
    }
    t.needsUpdate = true;
    return true;
  } };
  return me;
}
export type CockpitMats = ReturnType<typeof makeCockpit>;
function makeCockpit(high: boolean) {
  const q = high ? 'high' as const : 'phone' as const, two = <M extends T.Material>(m: M) => { m.side = T.DoubleSide; return m; };
  // (clones: the shared leathers of these colours may be another car's)
  const hide = (hex: number, o = {}) => { const src = M.leather(q, hex, { tile: 0.12, sheen: 0.4, ...o }), m = src.clone(); m.onBeforeCompile = src.onBeforeCompile; m.customProgramCacheKey = src.customProgramCacheKey; return two(m); };
  const p = palette(), wood = walnut(high ? 512 : 256, 256), sheet = inPage ? cockpitSheet(high ? 1024 : 768) : null, win = windows(high);
  const lacquer = (coat: number) => two(withAO(Object.assign(new T.MeshPhysicalMaterial({ map: wood, roughness: 0.42, clearcoat: coat, clearcoatRoughness: 0.1, envMapIntensity: 0.55 }), { name: 'vespera-walnut' })));
  const cloth = M.alcantara(q, 0x8f7a62, 0.08), head = cloth.clone(); head.onBeforeCompile = cloth.onBeforeCompile; head.customProgramCacheKey = cloth.customProgramCacheKey;
  const rug = M.carpet(q), carpet = rug.clone(); carpet.onBeforeCompile = rug.onBeforeCompile; carpet.customProgramCacheKey = rug.customProgramCacheKey; (carpet as T.MeshStandardMaterial).color.setHex(0x6a1f22);
  const print = Object.assign(new T.MeshStandardMaterial(sheet ? { map: sheet.map, emissiveMap: sheet.glow, emissive: 0xffd9a0, emissiveIntensity: 0, roughness: 0.5, envMapIntensity: 0.35 } : { color: 0xd9cba6, emissive: 0xffd9a0, emissiveIntensity: 0 }), { name: 'vespera-dials' });
  const live = Object.assign(new T.MeshStandardMaterial({ map: win.tex, emissiveMap: win.tex, emissive: 0xffe2b0, emissiveIntensity: 0.12, roughness: 0.5, envMapIntensity: 0.3 }), { name: 'vespera-windows' });
  print.userData.retroKeepMap = live.userData.retroKeepMap = true;   // (Retro posterizes a map it can read; these are read)
  return {
    win,
    m: {
      trim: two(withAO(Object.assign(new T.MeshStandardMaterial({ map: p.map, roughnessMap: p.rm, metalnessMap: p.rm, roughness: 1, metalness: 1, envMapIntensity: 0.85 }), { name: 'vespera-fittings' }))),
      walnut: lacquer(0.7), rim: lacquer(0.28), ox: hide(0x4a0a16), dash: hide(0x36080f, { sheen: 0.25 }), ivory: hide(0xd9c5a0), head: two(head), carpet: two(carpet), print, live,
      jewels: Object.assign(new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), { name: 'vespera-jewels' }),
      glass: M.glass('cabin', 0.04, { env: 0.3 }), sideGlass: M.glass('cabinSide', 0.1, { env: 0.45 }), frit: M.gloss(0x040404), gaugeGlass: M.glass('gauge', 0.0, { env: 0.9 }), mirrorDim: M.chrome(0.03, 0x4a4d52),
    } as Record<string, T.Material>,
  };
}
const cockpits = new Map<boolean, CockpitMats>();
export function cockpitMats(high: boolean) { let m = cockpits.get(high); if (!m) cockpits.set(high, m = makeCockpit(high)); return m; }
