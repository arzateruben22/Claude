// The OC Vespera's materials (vespera.ts). Everything solid (leather, walnut, champagne metal, gloss black, chrome) is
// one material: a small palette of colour, roughness and metal, each part's uv set to its colour's cell, so the whole
// cabin and all the trim are one draw call. The painted, woven and lit parts have their own.
import * as T from 'three';
import * as M from '../preview/car-mats';
import { TREAD_V } from '../preview/car-wheel';
import { drawOcMark } from '../preview/oc-mark';
import { withAO, type Kit } from '../preview/car-kit';
import { cabinFill } from '../preview/cabin-light';
import type { ShutLine } from '../preview/car-mats';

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
// the dials' faces and the rear plate (one small drawn sheet): rows of cells, uv from `print`
export const PRINT = { speed: [0, 0, 0.25, 0.5], revs: [0.25, 0, 0.5, 0.5], fuel: [0.5, 0, 0.625, 0.25], oil: [0.625, 0, 0.75, 0.25], heat: [0.75, 0, 0.875, 0.25], clock: [0.875, 0, 1, 0.25], horn: [0.5, 0.25, 0.625, 0.5], plate: [0, 0.5, 1, 1] } as const;
function printSheet() {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0a0a0b'; g.fillRect(0, 0, W, H);
  const dial = (x: number, y: number, s: number, n: number, words: string[], red = 2) => {
    const cx = x + s / 2, cy = y + s / 2, r = s * 0.47;
    const f = g.createRadialGradient(cx, cy, r * 0.2, cx, cy, r); f.addColorStop(0, '#f3ead2'); f.addColorStop(1, '#d9cba6');
    g.fillStyle = f; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
    for (let i = 0; i <= n * 5; i++) {
      const a = Math.PI * (0.75 + 1.5 * i / (n * 5)), big = i % 5 === 0;
      g.strokeStyle = i > (n - red) * 5 ? '#a5231a' : '#2a1c14'; g.lineWidth = s * (big ? 0.016 : 0.006);
      g.beginPath(); g.moveTo(cx + Math.cos(a) * r * 0.94, cy + Math.sin(a) * r * 0.94); g.lineTo(cx + Math.cos(a) * r * (big ? 0.8 : 0.87), cy + Math.sin(a) * r * (big ? 0.8 : 0.87)); g.stroke();
    }
    g.fillStyle = '#2a1c14'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 ${Math.round(s * 0.095)}px Georgia, serif`;
    words.forEach((w, i) => { const a = Math.PI * (0.75 + 1.5 * i / (words.length - 1)); g.fillText(w, cx + Math.cos(a) * r * 0.64, cy + Math.sin(a) * r * 0.64); });
  };
  dial(0, 0, 256, 11, ['0', '40', '80', '120', '160', '200'], 0); dial(256, 0, 256, 9, ['0', '2', '4', '6', '8', '9'], 1);
  dial(512, 0, 128, 4, ['E', 'F'], 0); dial(640, 0, 128, 4, ['0', '8'], 0); dial(768, 0, 128, 4, ['C', 'H'], 1); dial(896, 0, 128, 12, ['', ''], 0);
  drawOcMark(g, 524, 150, 104, 84, '#e2c79c');
  // the rear plate: smoked black, a champagne hairline, the OC mark
  const bg = g.createLinearGradient(0, 256, 0, 512); bg.addColorStop(0, '#1d1a1c'); bg.addColorStop(1, '#0a090a');
  g.fillStyle = bg; g.fillRect(0, 256, 1024, 256); g.strokeStyle = '#8f7550'; g.lineWidth = 8; g.strokeRect(10, 266, 1004, 236);
  drawOcMark(g, 362, 304, 300, 160, '#e6e1d8');
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.flipY = false;
  return t;
}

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

// figured walnut under lacquer: long wavering grain with darker lines (a small made map, no file)
function walnut() {
  const W = 256, H = 128, d = new Uint8Array(W * H * 4), wave = (x: number, y: number, f: number, p: number) => Math.sin(Math.PI * 2 * (x * f / W) + p + 1.7 * Math.sin(Math.PI * 2 * y / H + p));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const g = y / H * 9 + 0.5 * wave(x, y, 1, 0.4) + 0.22 * wave(x, y, 3, 2.1), line = Math.pow(0.5 + 0.5 * Math.sin(Math.PI * 2 * g), 3), pore = ((x * 73 + y * 151 + ((x >> 3) * y) % 17) % 29) / 29;
    const k = 0.62 + 0.3 * line + 0.08 * pore, j = (y * W + x) * 4;
    d[j] = 112 * k; d[j + 1] = 58 * k * (0.9 + 0.1 * line); d[j + 2] = 30 * k * (0.85 + 0.15 * line); d[j + 3] = 255;
  }
  const t = new T.DataTexture(d, W, H); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true;
  return t;
}
const seat: Record<string, Record<string, T.Material>> = {};
/** the seat view on the Vespera is the Tempesta's cockpit retrimmed to match the cabin seen from outside: ivory seats,
 *  oxblood dash and doors, walnut where the Tempesta has carbon, champagne metal, a wood-toned rim. By mesh name */
export function retrim(cockpit: T.Object3D, high: boolean) {
  const q = high ? 'high' as const : 'phone' as const, two = <M extends T.Material>(m: M) => { m.side = T.DoubleSide; return m; };
  const M_ = seat[q] ??= (() => {
    // (clones: the shared leathers of these colours may be another car's)
    const hide = (hex: number, o = {}) => { const src = M.leather(q, hex, { tile: 0.12, sheen: 0.4, ...o }), m = src.clone(); m.onBeforeCompile = src.onBeforeCompile; m.customProgramCacheKey = src.customProgramCacheKey; return two(m); };
    const ivory = hide(0xd9c5a0), ivoryP = hide(0xcdb78f, { perforated: true }), ox = hide(0x4a0a16), dark = hide(0x2c070d);
    const wood = two(withAO(Object.assign(new T.MeshPhysicalMaterial({ map: walnut(), roughness: 0.36, clearcoat: 0.7, clearcoatRoughness: 0.12, envMapIntensity: 0.5 }), { name: 'vespera-walnut' })));
    const metal = two(withAO(Object.assign(new T.MeshStandardMaterial({ color: 0xd8b07e, metalness: 0.9, roughness: 0.32, envMapIntensity: 0.7 }), { name: 'vespera-champagne-in' })));
    const all = { tan: ivory, tanPerf: ivoryP, alc: ox, nappa: ox, doorLow: dark, dashTop: dark, carbon: wood, band: wood, wheelNappa: wood, alcW: dark, stitch: metal, stitchDark: metal, alu: metal, spokeW: metal, 'wheel-stripe': metal, anod: metal };
    const g = new T.Group(); for (const m of new Set(Object.values(all))) g.add(new T.Mesh(undefined, m));
    cabinFill(g, new Set());   // (the cabin's light by night and by day, as on the materials they stand in for)
    return all;
  })();
  cockpit.traverse((o) => { const m = o as T.Mesh; if (m.isMesh && m.name in M_) m.material = M_[m.name]; });
}
