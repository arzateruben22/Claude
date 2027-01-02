// Futuristic Anaheim (owner, 2026-12-16 ~3:17 PM PT: "Yes like incorporate futuristic cyberpunk looking buildings and
// signs throughout Anaheim"; owner-refs/briefs/anaheim-cyberpunk-2026-12-16.md). The neon signs and the wet-street
// reflections. Every sign in the tile window shares one painted atlas, one mesh and one draw call; every reflection
// streak shares one more. Nothing here is a light: the glow is emissive paint and the bloom the game already has.
//
// All text is invented, readable English or Spanish, PG for 13+, Latin letters only: no real brand, chain, product,
// person or business, no theme-park marks, not the sponsors whose OK is pending. The game's own brands (OC Ultra,
// Rossini, Tempesta, Folata) where they fit; not the Vela E while the owner hasn't decided whether it is visible
// (DECISIONS.md, Open). tests/anaheim-neon.mjs checks the list against a deny-list.
import { MIRROR_OUT, MIRROR_PARS, mirrorUniforms } from './Mirror';
import * as THREE from 'three';
import { untilDone } from '../render/own-pixels';

export const NEON = {
  cyan: 0x00e5ff, magenta: 0xff2bd6, purple: 0x9a4dff, amber: 0xffa733, mint: 0x1cecb8, ice: 0x3fb6ff, red: 0xff3044,
} as const;

// Kinds of cell on the atlas: a fascia (256 x 64), a blade (64 x 256, letters stacked), a board (256 x 128).
export type CellKind = 'fascia' | 'blade' | 'board';
export interface SignArt {
  text: string; kind: CellKind; colour: number; second?: number; sub?: string;
  holo?: boolean;                   // a holographic panel: gradient field and scan lines
  anim?: 0 | 1 | 2 | 3;             // steady, flicker, blinking arrow (left quarter), scrolling strip
}
// The invented names (the brief's list) and the game's own brands. Order is the atlas order: do not reorder without
// repainting the tests' expectations (cells are addressed by index).
export const FASCIA: SignArt[] = [
  { text: 'NOODLE BAR 9', kind: 'fascia', colour: NEON.cyan },
  { text: 'RAMEN LUNA', kind: 'fascia', colour: NEON.magenta },
  { text: 'ARCADE ANTARES', kind: 'fascia', colour: NEON.purple, anim: 1 },
  { text: 'HOTEL ÓRBITA', kind: 'fascia', colour: NEON.ice },
  { text: 'CÁPSULA 27', kind: 'fascia', colour: NEON.mint },
  { text: 'CLÍNICA ALBA', kind: 'fascia', colour: NEON.cyan },
  { text: 'VOLTAJE TECH', kind: 'fascia', colour: NEON.ice },
  { text: 'PISTON & BOLT', kind: 'fascia', colour: NEON.amber },
  { text: 'COMETA DINER 24H', kind: 'fascia', colour: NEON.magenta },
  { text: 'HOLO-GYM IMPULSO', kind: 'fascia', colour: NEON.mint },
  { text: 'TACOS LA ANTENA', kind: 'fascia', colour: NEON.amber },
  { text: 'PANADERÍA LUZ', kind: 'fascia', colour: NEON.amber },
  { text: 'LAVANDERÍA NEÓN', kind: 'fascia', colour: NEON.cyan, anim: 1 },
  { text: 'BOBA SATÉLITE', kind: 'fascia', colour: NEON.magenta },
  { text: 'FARMACIA 24', kind: 'fascia', colour: NEON.mint },
  { text: 'KARAOKE ESTRELLA', kind: 'fascia', colour: NEON.purple },
  { text: 'CINE MIRADOR', kind: 'fascia', colour: NEON.amber },
  { text: 'BYTE MERCADO', kind: 'fascia', colour: NEON.cyan },
  { text: 'MOTO RAYO', kind: 'fascia', colour: NEON.red },
  { text: 'FLORERÍA JAZMÍN', kind: 'fascia', colour: NEON.magenta },
  { text: 'LIBROS VOLTIO', kind: 'fascia', colour: NEON.ice },
  { text: 'HOTEL SOL NUEVO', kind: 'fascia', colour: NEON.amber },
  { text: 'MERCADO NOCTURNO', kind: 'fascia', colour: NEON.magenta },
  { text: 'FOLATA GARAGE', kind: 'fascia', colour: NEON.purple },
  { text: 'ROSSINI MOTORS', kind: 'fascia', colour: NEON.red },
  { text: 'PARKING', kind: 'fascia', colour: NEON.ice, anim: 2 },
  { text: 'OPEN 24 HOURS  ·  ABIERTO  ·  ', kind: 'fascia', colour: NEON.mint, anim: 3 },
  { text: 'OC ULTRA', kind: 'fascia', colour: NEON.cyan },
  // (the pylons' plain sub-signs, with PARKING and OPEN 24 HOURS above)
  { text: 'ABIERTO  ·  OPEN', kind: 'fascia', colour: NEON.red, anim: 1 },
  { text: 'OPEN LATE', kind: 'fascia', colour: NEON.ice },
];
// Blade signs: one word, stacked, readable top to bottom from either side of the street.
export const BLADES: SignArt[] = [
  { text: 'RAMEN', kind: 'blade', colour: NEON.magenta },
  { text: 'NOODLE', kind: 'blade', colour: NEON.cyan },
  { text: 'HOTEL', kind: 'blade', colour: NEON.ice },
  { text: 'TACOS', kind: 'blade', colour: NEON.amber },
  { text: 'ARCADE', kind: 'blade', colour: NEON.purple, anim: 1 },
  { text: 'BOBA', kind: 'blade', colour: NEON.mint },
  { text: 'CINE', kind: 'blade', colour: NEON.amber },
  { text: 'DINER', kind: 'blade', colour: NEON.magenta },
  { text: 'TECH', kind: 'blade', colour: NEON.cyan },
  { text: 'PARTS', kind: 'blade', colour: NEON.red },
  { text: 'CLÍNICA', kind: 'blade', colour: NEON.mint },
  { text: 'KARAOKE', kind: 'blade', colour: NEON.purple },
  { text: 'LIBROS', kind: 'blade', colour: NEON.ice },
  { text: 'GYM', kind: 'blade', colour: NEON.mint },
  { text: 'FARMACIA', kind: 'blade', colour: NEON.cyan },
  { text: 'OPEN', kind: 'blade', colour: NEON.red, anim: 1 },
];
// Billboards (the game's own) and holographic panels.
export const BOARDS: SignArt[] = [
  { text: 'OC ULTRA', sub: 'DRIVE THE NIGHT', kind: 'board', colour: NEON.cyan, second: NEON.purple },
  { text: 'TEMPESTA', sub: 'FEEL THE STORM', kind: 'board', colour: NEON.amber, second: NEON.red },
  { text: 'FOLATA', sub: 'CITY SPRINT', kind: 'board', colour: NEON.mint, second: NEON.cyan },
  { text: 'ROSSINI GT', sub: 'BUILT FOR THE COAST', kind: 'board', colour: NEON.red, second: NEON.amber },
  { text: 'OC PURSUIT', sub: 'OUTRUN THE NIGHT', kind: 'board', colour: NEON.purple, second: NEON.ice },
  { text: 'HOLO-GYM IMPULSO', sub: 'OPEN 24H', kind: 'board', colour: NEON.mint, second: NEON.purple, holo: true },
  { text: 'CLÍNICA ALBA', sub: 'URGENCIAS 24H', kind: 'board', colour: NEON.cyan, second: NEON.ice, holo: true },
  { text: 'ARCADE ANTARES', sub: 'PLAY ALL NIGHT', kind: 'board', colour: NEON.magenta, second: NEON.purple, holo: true },
];
// Neon pass 2 (owner, 2026-12-20): twelve more invented names and the strips the set pieces carry, in a fourth block
// of fascia-sized cells under the boards (the first three blocks keep their cells: signs are addressed by index).
export const NAMES2: SignArt[] = [
  { text: 'CAFÉ AZAHAR', kind: 'fascia', colour: NEON.amber },
  { text: 'CLUB GOLONDRINA', kind: 'fascia', colour: NEON.magenta, anim: 1 },
  { text: 'SUSHI MAREA', kind: 'fascia', colour: NEON.cyan },
  { text: 'TEATRO AZAHAR', kind: 'fascia', colour: NEON.red },
  { text: 'SPA NUBE', kind: 'fascia', colour: NEON.ice },
  { text: 'DULCERÍA COMETA', kind: 'fascia', colour: NEON.magenta },
  { text: 'TALLER TURBINA', kind: 'fascia', colour: NEON.amber },
  { text: 'ÓPTICA PRISMA', kind: 'fascia', colour: NEON.mint },
  { text: 'HELADOS BRISA', kind: 'fascia', colour: NEON.cyan },
  { text: 'BARBERÍA FILO', kind: 'fascia', colour: NEON.red },
  { text: 'GALERÍA PRISMA', kind: 'fascia', colour: NEON.purple },
  { text: 'TORRE NARANJA', kind: 'fascia', colour: NEON.amber },
  { text: 'GAME NIGHT', kind: 'fascia', colour: NEON.ice },
  { text: 'OC ULTRA  ·  DRIVE THE NIGHT  ·  ', kind: 'fascia', colour: NEON.cyan, anim: 3 },
  { text: 'ROSSINI GT', kind: 'fascia', colour: NEON.red },
  { text: 'TEMPESTA', kind: 'fascia', colour: NEON.amber },
];
export const CELLS: SignArt[] = [...FASCIA, ...BLADES, ...BOARDS, ...NAMES2];
export const FASCIA0 = 0, BLADE0 = 32, BOARD0 = 48, NAMES20 = 56;
// The atlas in layout units (the distance field is painted at 2 texels a unit on Ultra, 1 on Retro).
export const ATLAS_W = 1024, ATLAS_H = 1280;
// Every distinct sign text, for the tests (the scrolling strip's repeat trimmed).
export const SIGN_TEXTS = [...new Set(CELLS.flatMap(c => c.anim === 3 ? c.text.split('  ·  ').map(t => t.trim()).filter(Boolean) : [c.text.split('  ·  ')[0].trim()]).concat(BOARDS.map(b => b.sub!)))];

// The cell's rectangle on the atlas, in layout units: fascias in rows 0-511, blades in 512-767, boards in 768-1023,
// the second block of names in 1024-1279.
export function cellRect(id:number):[number,number,number,number] {
  if (id < BLADE0) return [(id % 4) * 256, Math.floor(id / 4) * 64, 256, 64];
  if (id < BOARD0) return [(id - BLADE0) * 64, 512, 64, 256];
  if (id < NAMES20) { const k = id - BOARD0; return [(k % 4) * 256, 768 + Math.floor(k / 4) * 128, 256, 128]; }
  const k = id - NAMES20;
  return [(k % 4) * 256, 1024 + Math.floor(k / 4) * 64, 256, 64];
}
export const cellOf = (kind:CellKind, i:number) =>
  kind === 'fascia' ? FASCIA0 + i % FASCIA.length : kind === 'blade' ? BLADE0 + i % BLADES.length : BOARD0 + i % BOARDS.length;
export const artOf = (cell:number) =>
  cell < BLADE0 ? FASCIA[cell] : cell < BOARD0 ? BLADES[cell - BLADE0] : cell < NAMES20 ? BOARDS[cell - BOARD0] : NAMES2[cell - NAMES20];

// ---------------------------------------------------------------------------------------- the distance field
// Neon pass 2: the atlas is one channel of signed distance to the letters' edge, not painted colour. The shader builds
// the tube from it (white core, coloured body, halo) and the panel and frame from the sign's own size, so a letter is
// as sharp at 4k from two metres as from two hundred, and the colours come from the vertices. Each cell's shape (its
// words, the arrow) is drawn white on a scratch canvas and transformed by the exact two-pass squared-distance
// transform below (Felzenszwalb and Huttenlocher's lower envelope of parabolas; our own forty lines, no library).
export const SPREAD = 8;                           // the field's reach each side of the edge, layout units
function fit(c:CanvasRenderingContext2D, text:string, weight:string, size:number, max:number) {
  c.font = `${weight} ${size}px "Arial Black", Arial, sans-serif`;
  const w = c.measureText(text).width;
  if (w > max) { size = Math.max(10, Math.floor(size * max / w)); c.font = `${weight} ${size}px "Arial Black", Arial, sans-serif`; }
  return size;
}
// The cell's shape in layout units, origin at the cell's corner (the canvas is scaled to the atlas's texels).
function shapeCell(c:CanvasRenderingContext2D, id:number) {
  const art = artOf(id), [, , w, h] = cellRect(id);
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
  if (art.kind === 'fascia') {
    if (art.anim === 3) {
      // A strip that wraps: one run of text squeezed to exactly the cell's width (the run ends in its own separator),
      // so when the shader scrolls it the wrap has no seam.
      c.textAlign = 'left';
      fit(c, art.text, '900', 30, 1e4);
      c.fillText(art.text, 0, h / 2 + 1, w);
    } else if (art.anim === 2) {
      // The arrow (left quarter: the part that blinks) and the word.
      c.beginPath();
      c.moveTo(14, 24); c.lineTo(36, 24); c.lineTo(36, 14); c.lineTo(56, 32);
      c.lineTo(36, 50); c.lineTo(36, 40); c.lineTo(14, 40); c.closePath(); c.fill();
      fit(c, art.text, '900', 34, 170);
      c.fillText(art.text, 160, h / 2 + 1);
    } else {
      fit(c, art.text, '900', 36, w - 34);
      c.fillText(art.text, w / 2, h / 2 + 1);
    }
  } else if (art.kind === 'blade') {
    const letters = [...art.text], step = Math.min(44, (h - 28) / letters.length);
    const size = Math.min(40, Math.floor(step * 0.95));
    const top = h / 2 - step * (letters.length - 1) / 2;
    // (an accented capital is drawn a little smaller and lower, so its accent stays clear of the letter above)
    letters.forEach((ch, i) => {
      const accent = /[ÁÉÍÓÚÑÜ]/.test(ch);
      c.font = `900 ${accent ? Math.floor(size * 0.84) : size}px "Arial Black", Arial, sans-serif`;
      c.fillText(ch, w / 2, top + i * step + (accent ? 1 + size * 0.07 : 1), w - 18);
    });
  } else {
    fit(c, art.text, '900', 42, w - 34);
    c.fillText(art.text, w / 2, h * 0.42);
    if (art.sub) { fit(c, art.sub, '700', 17, w - 44); c.fillText(art.sub, w / 2, h * 0.76); }
  }
}
// One row or column: the squared distance to the nearest zero of f, in place (f, n: the samples; v, z, d: scratch).
function edt1(f:Float32Array, n:number, v:Int32Array, z:Float32Array, d:Float32Array) {
  let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
  for (let q = 1; q < n; q++) {
    let s = 0;
    do { const p = v[k]; s = ((f[q] + q * q) - (f[p] + p * p)) / (2 * q - 2 * p); } while (s <= z[k] && --k >= 0);
    k++; v[k] = q; z[k] = s; z[k + 1] = 1e20;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const p = v[k]; d[q] = (q - p) * (q - p) + f[p]; }
  for (let q = 0; q < n; q++) f[q] = d[q];
}
function edt(grid:Float32Array, w:number, h:number) {
  const n = Math.max(w, h), f = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1), d = new Float32Array(n);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x];
    edt1(f, h, v, z, d);
    for (let y = 0; y < h; y++) grid[y * w + x] = f[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = grid[y * w + x];
    edt1(f, w, v, z, d);
    for (let x = 0; x < w; x++) grid[y * w + x] = f[x];
  }
}
// The field, one cell a slice: painted once a session per scale and reused by every district built after it.
// (missed: cells whose canvas the browser refused; dark until they can be painted, then `late` sends them)
interface Field { data:Uint8Array; scale:number; next:number; canvas:HTMLCanvasElement | null; missed:number[]; late:Set<() => void> }
const newField = (S:number):Field => ({ data: new Uint8Array(ATLAS_W * S * ATLAS_H * S), scale: S, next: 0, canvas: null, missed: [], late: new Set() });
const fields = new Map<number, Field>();
function fieldCell(F:Field) {
  const id = [...Array(FASCIA.length).keys(), ...BLADES.map((_, i) => BLADE0 + i), ...BOARDS.map((_, i) => BOARD0 + i), ...NAMES2.map((_, i) => NAMES20 + i)][F.next++];
  if (paintCell(F, id)) return;
  F.missed.push(id); if (F.missed.length > 1) return;
  setTimeout(() => untilDone(() => { F.missed = F.missed.filter((id) => !paintCell(F, id)); if (F.missed.length) return false; F.canvas = null; F.late.forEach((f) => f()); return true; }));
}
function paintCell(F:Field, id:number) {
  const S = F.scale, [x, y, w, h] = cellRect(id), W = w * S, H = h * S;
  F.canvas ??= document.createElement('canvas');
  const cv = F.canvas; cv.width = W; cv.height = H;
  const c = cv.getContext('2d', { willReadFrequently: true }); if (!c) { F.canvas = null; return false; }
  c.clearRect(0, 0, W, H); c.save(); c.scale(S, S); shapeCell(c, id); c.restore();
  const px = c.getImageData(0, 0, W, H).data; if (!px.some((v) => v)) { F.canvas = null; return false; }
  const inside = new Float32Array(W * H), outside = new Float32Array(W * H);
  // (the edge sits where the glyph covers half a texel: seed each side with its cover so the join is subpixel)
  for (let i = 0; i < W * H; i++) { const a = px[i * 4 + 3] / 255; outside[i] = a >= 0.5 ? 0 : 1e12; inside[i] = a >= 0.5 ? 1e12 : 0; }
  edt(outside, W, H); edt(inside, W, H);
  const reach = SPREAD * S, AW = ATLAS_W * S, AH = ATLAS_H * S;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, a = px[k * 4 + 3] / 255;
    const sd = (a >= 0.5 ? Math.sqrt(inside[k]) - 0.5 : 0.5 - Math.sqrt(outside[k])) + (a - 0.5);
    // (stored bottom row first, as WebGL reads a typed array: v runs up the atlas)
    F.data[(AH - 1 - (y * S + j)) * AW + x * S + i] = Math.max(0, Math.min(255, Math.round(127.5 + 127.5 * sd / reach)));
  }
  return true;
}
const CELL_COUNT = FASCIA.length + BLADES.length + BOARDS.length + NAMES2.length;
// Boot: paint the field a cell at a time in idle slices (Game asks once the graphics choice is known), so entering
// Anaheim never pays for it; whatever is left is finished at once when a district asks for it (a direct landing in
// Anaheim does that behind the loading screen that choice already has).
export function neonWarm(hd:boolean) {
  if (typeof document === 'undefined') return;
  const S = hd ? 2 : 1;
  let F = fields.get(S);
  if (!F) { F = newField(S); fields.set(S, F); }
  const slice = () => {
    if (F!.next >= CELL_COUNT) { F!.canvas = null; return; }
    fieldCell(F!);
    const idle = (globalThis as { requestIdleCallback?: (f:() => void, o?:{ timeout:number }) => void }).requestIdleCallback;
    if (idle) idle(slice, { timeout: 400 }); else setTimeout(slice, 30);
  };
  if (F.next === 0) slice();
}
export const NEON_HD = { value: true };
/** is the field for this look painted already, so asking for it costs nothing? */
export const neonPainted = () => (fields.get(NEON_HD.value ? 2 : 1)?.next ?? 0) >= CELL_COUNT;
export function neonField(hd = NEON_HD.value) {
  const S = hd ? 2 : 1;
  if (!fields.has(S)) fields.set(S, newField(S));
  const F = fields.get(S)!;
  while (F.next < CELL_COUNT) fieldCell(F);
  F.canvas = null;
  return F;
}

// A placed sign: the centre of its face, the way it faces (normal (sin h, cos h)), its size in metres and its cell.
// Two-sided signs (blades, roof signs, the street gates) get a second face back to back, never mirrored.
// video (neon pass 2): a video wall, 1 to 3: its programme (the equaliser, the colour sweep, the car wipe); the cell's
// words run along its foot as a ticker. Lit by day too, at about a third: it is a screen, not a tube.
export interface NeonSign {
  x:number; z:number; y:number; h:number; w:number; t:number; cell:number; two:boolean; phase:number; video?:number;
  // (neon pass 3) the depth of the modelled housing a two-faced sign stands in: its faces sit on the housing's faces
  d?:number;
}
// A bright source's foot on the road, for its reflection streak: colour, half-width, longest reach and the source's
// height (m; 6 when not given): a streak fades out when its source has risen above the top of the view.
// pool (neon pass 2): a round pool of the colour on the ground, this many metres across, instead of a streak.
export interface Glint { x:number; z:number; colour:number; width:number; reach:number; y?:number; pool?:number }
export const SIGN_CAP = 1600, STREAK_CAP = 1024;
// (repair, 2026-12-21) No business's name twice within 150 m. A tile's signs are walked in order: a name sign (a
// fascia of the businesses' block or the new block, or a holographic panel) that has its own name already standing
// within 150 m of it takes the next name of its block that does not. A pylon's name and its own panel stand together
// (within a metre) and are left as they are, and so are our own brands' boards and the plain strips. Within a tile
// only (a tile's signs are built without its neighbours), so a pair across a tile's edge can remain.
// (the hotels' names, FASCIA 3, 4 and 21, stay on the hotels and are given to nothing else)
const NAME_POOL = [...Array(23).keys(), ...Array(12).keys()].map((k, i) => i < 23 ? FASCIA0 + k : NAMES20 + k).filter(c => c !== 3 && c !== 4 && c !== 21);
const HOLO_POOL = [BOARD0 + 5, BOARD0 + 6, BOARD0 + 7];
export const NAME_GAP = 150;
/** (pass 4, step 3) a name for a new sign at (x, z): the wanted one, or the next that stands nowhere within 150 m of it in
 * this tile; when every name is taken, a plain strip (OPEN 24 HOURS, ABIERTO, OPEN LATE) no nearer than 40 m; or none */
export function freeName(signs:NeonSign[], x:number, z:number, want:number) {
  const taken = (c:number, gap:number) => signs.some(s => s.cell === c && Math.hypot(s.x - x, s.z - z) < gap);
  const i = Math.max(0, NAME_POOL.indexOf(want));
  for (let j = 0; j < NAME_POOL.length; j++) { const c = NAME_POOL[(i + j * 7) % NAME_POOL.length]; if (!taken(c, NAME_GAP)) return c; }
  for (const c of [29, 28, 26]) if (!taken(c, 40)) return c;
  return -1;
}
export function spreadNames(signs:NeonSign[]) {
  const placed:{ x:number; z:number; cell:number }[] = [];
  const near = (s:NeonSign, cell:number) => placed.some(p => p.cell === cell && Math.hypot(p.x - s.x, p.z - s.z) < NAME_GAP && Math.hypot(p.x - s.x, p.z - s.z) > 1);
  for (const s of signs) {
    const pool = NAME_POOL.includes(s.cell) ? NAME_POOL : HOLO_POOL.includes(s.cell) ? HOLO_POOL : null;
    if (!pool) continue;
    const own = signs.some(o => o !== s && Math.hypot(o.x - s.x, o.z - s.z) < 1 && (HOLO_POOL.includes(o.cell) || NAME_POOL.includes(o.cell)));
    if (!own && near(s, s.cell)) {
      const i = pool.indexOf(s.cell);
      for (let j = 1; j < pool.length; j++) { const c = pool[(i + j * 7) % pool.length]; if (!near(s, c)) { s.cell = c; break; } }
    }
    placed.push({ x: s.x, z: s.z, cell: s.cell });
  }
  return signs;
}   // quads in the window's one sign mesh; streaks and pools in the other

const SIGN_VERT = 'attribute vec4 signAnim, signCell, signCol, signCol2; varying vec4 vSignAnim, vSignCell, vSignCol, vSignCol2;\n';
const SIGN_FRAG = /* glsl */ `uniform float signDuskK, signClock, signMotion, signRetro; varying vec4 vSignAnim, vSignCell, vSignCol, vSignCol2;
  float snHash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  float snBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
  // Our own generic wedge of a sports car in profile (no make): body, cabin, two wheel arches. < 0 inside.
  float snCar(vec2 p) {
    float body = snBox(p - vec2(0., -0.02), vec2(0.40, 0.065), 0.05);
    float nose = snBox(p - vec2(0.24, -0.045), vec2(0.17, 0.04), 0.04);
    float cabin = length((p - vec2(-0.06, 0.05)) / vec2(0.2, 0.105)) - 1.;
    float d = min(min(body, nose), cabin * 0.1);
    d = max(d, -(length(p - vec2(-0.24, -0.09)) - 0.075));
    d = max(d, -(length(p - vec2(0.25, -0.09)) - 0.075));
    float wheels = min(length(p - vec2(-0.24, -0.09)) - 0.058, length(p - vec2(0.25, -0.09)) - 0.058);
    return min(max(d, -p.y - 0.11), wheels);
  }
`;
export class NeonSigns {
  readonly group = new THREE.Group();
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  private readonly glints: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly atlas: THREE.DataTexture;
  private readonly cam = new THREE.Vector3();
  private readonly inv = new THREE.Matrix4();
  readonly streak = { value: 0 };
  readonly flat = { value: 0 };
  count = 0; quads = 0; glintCount = 0; poolCount = 0;
  /** (repair) what the last update left out over the caps: sign faces, pools, streaks. The tests hold all three at 0. */
  dropped = { signs: 0, pools: 0, streaks: 0 };
  // The approach preview's cut (RampView.cut) puts its clipping plane on the district's materials that are visible
  // when the preview starts. The signs and the streaks can be hidden then (by day, or before any streak is in range),
  // so before each draw they take the tiles' planes (District sets the source), whatever they were at the cut.
  clipFrom: (() => THREE.Plane[] | null) | null = null;
  /** the signs (not their streaks) are drawn into the wet street's mirror too */
  mirrorLayer(n:number) { this.mesh.layers.enable(n); }
  private follow(m: THREE.Material) {
    const p = this.clipFrom?.() ?? null;
    if (m.clippingPlanes !== p) m.clippingPlanes = p;
  }

  constructor(dusk:{value:number}, clock:{value:number}, motion:{value:number}, retro:{value:number} = { value: 0 }) {
    const F = neonField();
    this.atlas = new THREE.DataTexture(F.data, ATLAS_W * F.scale, ATLAS_H * F.scale, THREE.RedFormat, THREE.UnsignedByteType);
    this.atlas.flipY = false;
    this.atlas.unpackAlignment = 1;
    this.atlas.magFilter = THREE.LinearFilter; this.atlas.minFilter = THREE.LinearMipmapLinearFilter;
    this.atlas.generateMipmaps = true; this.atlas.anisotropy = 4;
    this.atlas.colorSpace = THREE.NoColorSpace;
    this.atlas.needsUpdate = true;
    const late = () => { this.atlas.needsUpdate = true; };
    if (F.missed.length) { F.late.add(late); this.atlas.addEventListener('dispose', () => F.late.delete(late)); }
    const mat = new THREE.MeshLambertMaterial({ map: this.atlas });
    mat.name = 'anaheim-neon-signs';
    mat.userData.retroKeepMap = true;     // (Retro keeps this material as it is: its flat look is the shader's own, signRetro)
    mat.onBeforeCompile = shader => {
      shader.uniforms.signDuskK = dusk; shader.uniforms.signClock = clock; shader.uniforms.signMotion = motion;
      shader.uniforms.signRetro = retro; mirrorUniforms(shader);
      shader.vertexShader = SIGN_VERT + shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vSignAnim = signAnim; vSignCell = signCell; vSignCol = signCol; vSignCol2 = signCol2;');
      shader.fragmentShader = MIRROR_PARS + SIGN_FRAG + shader.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>' + MIRROR_OUT).replace('#include <map_fragment>', `
        // signAnim: kind (0 steady, 1 flicker, 2 blinking arrow, 3 scroll), phase, format (0 name, 1 board, 2 holo,
        // 3 video wall), the video programme. signCell: the cell's u0, v0, width, height. signCol/2: colours, and the
        // sign's own width and height in metres in their fourth components.
        vec2 cuv = (vMapUv - vSignCell.xy) / vSignCell.zw, size = vec2(vSignCol.a, vSignCol2.a);
        vec3 cA = vSignCol.rgb, cB = vSignCol2.rgb;
        float fmt = vSignAnim.z, signOn = 1., t = signClock * signMotion;
        vec2 suv = cuv;
        if (fmt > 2.5) {
          // a video wall's ticker: the cell's words run along the foot of the screen
          suv = vec2(fract(cuv.x * max(1., floor(size.x / (size.y * 0.22 * 4.) + 0.5)) + t * 0.05), clamp(cuv.y / 0.2, 0., 1.));
        } else if (vSignAnim.x > 2.5) {
          suv.x = clamp(fract(cuv.x + t * 0.06), 0.004, 0.996);
        } else if (vSignAnim.x > 1.5) {
          signOn = cuv.x < 0.27 && signMotion > 0.5 ? step(0.45, fract(t * 1.1 + vSignAnim.y)) : 1.;
        } else if (vSignAnim.x > 0.5 && signMotion > 0.5) {
          // (a flicker: with motion off, reduced motion or a stepped-down governor, the sign stays fully lit)
          float burst = step(0.88, fract(t * 0.09 + vSignAnim.y * 3.7));
          signOn = 1. - 0.8 * burst * step(fract(sin(floor(t * 13. + vSignAnim.y * 50.) * 12.9898) * 43758.5453), 0.5);
        }
        vec2 tuv = vSignCell.xy + suv * vSignCell.zw;
        // The scroll's wrap jumps the uv; sampling with the unwrapped uv's gradients keeps the mip level steady there.
        vec2 gx = dFdx(vMapUv), gy = dFdy(vMapUv);
        if (fmt > 2.5) { gx *= 0.6; gy *= 0.6; }
        #if __VERSION__ >= 300
          float sd = textureGrad(map, tuv, gx, gy).r;
        #else
          float sd = texture2D(map, tuv).r;
        #endif
        // How many of the field's texels one pixel covers decides the edge's softness: one pixel wide at any range.
        float texel = length(vec2(length(gx), length(gy))) * ${(ATLAS_W * 2).toFixed(1)};
        float aa = clamp(texel / ${(SPREAD * 2 * 2).toFixed(1)} * 0.75, 0.012, 0.22);
        float fill = smoothstep(0.5 - aa, 0.5 + aa, sd);
        float hot = smoothstep(0.585, 0.66 + aa, sd);                       // the tube's white-hot core
        float halo = pow(clamp(sd * 2., 0., 1.), 2.4) * (1. - fill);        // the glow round it, inside the field's reach
        // the panel: dark, a frame of light a hand in from its edge, in the sign's own metres
        vec2 pm = cuv * size;
        float edge = min(min(pm.x, size.x - pm.x), min(pm.y, size.y - pm.y)), rim = clamp(min(size.x, size.y) * 0.055, 0.03, 0.4);
        float ea = max(fwidth(edge), 1e-4);
        float frame = 1. - smoothstep(rim * 0.32, rim * 0.32 + ea, abs(edge - rim));
        float inner = smoothstep(rim * 1.6, rim * 1.6 + ea, edge);
        vec3 panel = mix(vec3(0.018, 0.021, 0.032), vec3(0.008, 0.009, 0.016), cuv.y);
        vec3 tubeCol = cA, frameCol = cA, signLight = vec3(0.), signPaint;
        float frameK = 0.55;
        if (fmt > 2.5) {
          // ---- a video wall: an LED screen with one of three programmes, and the ticker along its foot
          vec2 q = vec2(cuv.x, (cuv.y - 0.2) / 0.8);
          float prog = vSignAnim.w, seed = vSignAnim.y;
          vec3 pic = vec3(0.);
          if (cuv.y > 0.2) {
            if (prog < 1.5) {
              // the equaliser: columns that rise and fall, cA at the foot to cB at the top
              float n = floor(size.x / 0.9), bar = floor(q.x * n), lvl = 0.2 + 0.7 * abs(sin(t * (0.9 + snHash(bar + seed * 40.)) * 2.1 + bar * 1.7 + seed * 20.));
              float cell = step(0.12, fract(q.x * n)) * step(0.14, fract(q.y * 14.));
              pic = mix(cA, cB, q.y / max(lvl, 0.01)) * step(q.y, lvl) * cell + cB * 0.05;
            } else if (prog < 2.5) {
              // the sweep: slanted bands of the two colours crossing the screen
              float s = fract((q.x * size.x / size.y * 0.8 + q.y * 0.45) * 1.3 - t * 0.22 + seed);
              pic = mix(cA, cB, smoothstep(0.2, 0.8, s)) * (0.25 + 0.75 * smoothstep(0., 0.2, s) * smoothstep(1., 0.55, s));
            } else {
              // the car wipe: our wedge crossing the screen ahead of its light trails
              float asp = size.x / (size.y * 0.8), cx = fract(t * 0.11 + seed) * (asp + 1.6) - 0.8;
              vec2 cp = vec2(q.x * asp - cx, q.y - 0.42) / 0.9;
              float car = snCar(cp), body = 1. - smoothstep(-0.006, 0.006, car);
              float trail = step(cp.x, -0.35) * smoothstep(-2.6, -0.35, cp.x) * (1. - smoothstep(0.012, 0.03, abs(abs(cp.y + 0.02) - 0.05)));
              float lineK = 1. - smoothstep(0., 0.012, abs(car) - 0.004);
              pic = cB * 0.10 * (1. - q.y) + cA * body * 0.5 + (cA + 0.5) * lineK * 0.9 + mix(cB, cA, 0.3) * trail;
            }
          }
          // the ticker's band and the pixel grid (it fades out as the pixels go subpixel)
          float tick = step(cuv.y, 0.2);
          pic = mix(pic, mix(vec3(0.01, 0.012, 0.02), vec3(1.), fill) , tick);
          vec2 led = cuv * size * 7.;
          float lw = max(fwidth(led.x), fwidth(led.y));
          float grid = mix(smoothstep(0.08, 0.28, fract(led.x)) * smoothstep(0.08, 0.28, fract(led.y)), 0.72, smoothstep(0.25, 0.8, lw));
          pic *= grid * inner;
          signPaint = panel + pic * 0.35 + frame * 0.05;
          signLight = pic * 1.1;
          diffuseColor.rgb *= signPaint;
        } else {
          if (fmt > 0.5) {
            // ---- a board: the name in cA over a sweep of light trails, the line under it and the frame in cB
            float low = step(cuv.y, 0.36);
            tubeCol = mix(cA, vec3(0.92, 0.96, 1.), low);
            frameCol = cB; frameK = 0.8;
            float sw = 0.;
            for (int k = 0; k < 3; k++) {
              float fk = float(k), yy = 0.2 + 0.05 * fk + 0.14 * sin(cuv.x * 3.1 + fk * 0.9 + 0.6) * (1. - 0.3 * fk);
              sw += (1. - smoothstep(0.006, 0.028 - 0.006 * fk, abs(cuv.y - yy))) * (0.5 - 0.12 * fk);
            }
            panel += mix(cA, cB, cuv.x) * sw * 0.16 * inner;
            signLight += mix(cA, cB, cuv.x) * sw * 0.55 * inner * (1. - fill);
            if (fmt > 1.5) {
              // a hologram: a field of the two colours and scan lines under the words
              float scan = 0.5 + 0.5 * sin(pm.y * 44. + t * 2.);
              vec3 field = mix(cB, cA, cuv.y) * (0.10 + 0.07 * scan * (1. - smoothstep(0.02, 0.2, fwidth(pm.y) * 7.)));
              panel += field * 0.5; signLight += field * 0.9 * inner;
            }
          }
          // letters as coloured paint on the dark panel by day; the tube, its core and its halo from dusk
          signPaint = mix(panel + frame * frameCol * 0.45, tubeCol * 0.95, fill);
          // (pass 4, step 4) by day the face is print, not a dark box: one in three white on its colour, one in three its
          // colour on ivory, one in three its colour on a deep ground; a hologram stays glass. Retro prints the first two.
          float dayFace = (1. - signDuskK) * step(fmt, 1.5), pk = fract(vSignAnim.y * 7.13 + cA.r * 3.1 + cB.b * 5.7);
          float lumA = dot(cA, vec3(0.2126, 0.7152, 0.0722));
          vec3 ink = cA * min(1., 0.24 / max(lumA, 0.05)), ground_ = pk < 0.40 ? ink : pk < 0.72 ? vec3(0.80, 0.76, 0.67) : ink * 0.16 + 0.012;
          vec3 type_ = pk < 0.40 ? vec3(0.95, 0.93, 0.88) : pk < 0.72 ? ink * 0.62 : mix(cA, vec3(1.), 0.12);
          vec3 print_ = mix(mix(ground_, type_, frame * 0.8) * (0.90 + 0.16 * cuv.y), type_, fill);
          signPaint = mix(signPaint, print_, dayFace);
          diffuseColor.rgb *= signPaint;
          signLight += tubeCol * (fill * 1.9 + halo * (0.55 + 0.35 * signDuskK)) * signOn + mix(vec3(1.), tubeCol, 0.5) * hot * 0.95 * signOn
            + frame * frameCol * frameK + inner * tubeCol * 0.035;
        }
        // Retro: after dark the panel is the dark the letters glow on, not a surface the night ambient lights up.
        if (signRetro > 0.5) diffuseColor.rgb *= 1. - 0.85 * signDuskK;`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // Plain paint by day (lit by the sun, a faint self-glow; a video wall is a screen: lit by day too, at about
        // a third); the light from dusk. Retro's tone map turns anything brighter to white: flat, saturated letters.
        float signDay = fmt > 2.5 ? 0.35 : 0.05;
        if (signRetro > 0.5) totalEmissiveRadiance += (fmt > 2.5 ? signLight * 0.5 : tubeCol * (fill * signOn + frame * 0.5) * 0.55) * max(signDay, signDuskK);
        else totalEmissiveRadiance += signLight * max(fmt > 2.5 ? 0.6 : fmt > 1.5 ? 0.35 : signDay, signDuskK);
        // (a printed face is a lightbox: a little of its own light by day too)
        if (fmt < 1.5) totalEmissiveRadiance += diffuseColor.rgb * 0.30 * (1. - signDuskK);`);
    };
    mat.customProgramCacheKey = () => 'anaheim-neon-signs-4';
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'anaheim-neon-signs';
    // (Retro leaves this material as it is: a one-channel field is nothing its stylizer can posterize; signRetro is its flat look)
    this.mesh.userData.retroSkip = true;

    // The streaks: one quad per source lying on the road, turned toward the camera in the district's own frame.
    // The pools (neon pass 2): a round quad flat on the ground under a sign, a shelter or a machine (size.y < 0).
    const glint = new THREE.ShaderMaterial({
      uniforms: { camLocal: { value: this.cam }, strength: this.streak, stepped: this.flat },
      vertexShader: `
        uniform vec3 camLocal;
        attribute vec2 corner; attribute vec3 tint; attribute vec3 size;
        varying vec3 vTint; varying vec2 vCorner; varying float vFade, vLen, vSeed, vPool;
        #include <clipping_planes_pars_vertex>
        void main() {
          vec2 toCam = camLocal.xz - position.xz;
          float dist = length(toCam);
          vec2 dir = toCam / max(dist, 0.001), side = vec2(-dir.y, dir.x);
          // A long, narrow smear from the light's foot toward the eye (a rough wet mirror stretches a light along
          // the line of sight), a little narrower where it nears the viewer. A mirror shows the light where the eye's
          // line to its image under the road meets the road: camH / (camH + height) of the way out, so the smear runs
          // from the foot to a little short of that point (a vertical streak on screen as long as the light is high);
          // the source's reach caps it.
          float camH = max(camLocal.y, 0.6), mirror = dist * camH / (camH + size.z);
          float len = max(0., min(dist - 0.75 * mirror, size.y * 2.6));
          vec2 p = position.xz + side * corner.x * size.x * (1. - 0.35 * corner.y) + dir * (corner.y * len - 0.3);
          vPool = step(size.y, 0.);
          if (vPool > 0.5) p = position.xz + side * corner.x * size.x + dir * (corner.y * 2. - 1.) * size.x * 1.5;
          vTint = tint; vCorner = corner; vLen = len; vSeed = fract(position.x * 0.137 + position.z * 0.071) * 6.28;
          // Distance-faded: gone by 140 m, eased out right under the eye, and gone when the source itself is above
          // the top of the view (a gate or a lamp overhead: a streak with no light above it reads as a stain).
          float rise = (size.z - camLocal.y) / max(dist, 0.5);
          vFade = (1. - smoothstep(70., 140., dist)) * smoothstep(3., 10., dist) * (1. - smoothstep(0.45, 0.75, rise));
          if (vPool > 0.5) vFade = (1. - smoothstep(90., 170., dist)) * smoothstep(7., 22., dist);
          vec4 mvPosition = modelViewMatrix * vec4(p.x, position.y, p.y, 1.);
          gl_Position = projectionMatrix * mvPosition;
          // (the approach preview's cut: RampView puts a clipping plane on every material in the district)
          #include <clipping_planes_vertex>
        }`,
      fragmentShader: `
        uniform float strength, stepped;
        varying vec3 vTint; varying vec2 vCorner; varying float vFade, vLen, vSeed, vPool;
        #include <clipping_planes_pars_fragment>
        void main() {
          #include <clipping_planes_fragment>
          // Clipped subpixel streaks can extrapolate by a fraction of
          // a pixel. A negative base raised to 1.5 or 1.2 is undefined
          // and can contaminate a floating-point reflection mip chain.
          float x = vCorner.x, t = clamp(vCorner.y, 0., 1.);
          float across = 1. - x * x; across *= across;
          // Bright just off the foot, then a long tail toward the viewer, broken by the water's ripples.
          float along = smoothstep(0., 0.06, t) * (1. - smoothstep(0.35, 1., t)) * (1. - 0.35 * t);
          float ripple = 0.72 + 0.28 * sin(t * vLen * 2.3 + vSeed);
          // (repair, 2026-12-21: no rectangle with a flat top lying on the road. The smear wanders from side to side
          // down its length as the water does, is a soft glow across (no edge), eases in from its foot and thins out
          // toward the eye, broken by finer ripples)
          float wob = 0.30 * sin(t * vLen * 0.9 + vSeed) + 0.14 * sin(t * vLen * 2.9 + vSeed * 2.3);
          float xs = x + wob * smoothstep(0.02, 0.3, t);
          across = exp(-xs * xs * 5.5);
          along = smoothstep(0., 0.22, t) * pow(1. - t, 1.5);
          ripple = 0.6 + 0.4 * sin(t * vLen * 3.1 + vSeed) * sin(t * vLen * 1.3 + 1.7 * vSeed);
          float a = across * along * ripple * vFade * strength * 1.0;
          // Retro: a solid flat bar with hard edges, narrowing and fading toward the viewer in three steps (a pixel
          // gradient, soft in contrast: never dashed, so it can't read as a lane line or a crosswalk).
          if (stepped > 0.5) {
            // (repair: Retro's bar is ordered-dithered into its three steps, soft across: no solid pixel block)
            float dth = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
            a = floor(exp(-xs * xs * 18.) * (0.45 + 0.55 * ripple) * smoothstep(0., 0.15, t) * pow(1. - t, 1.2) * vFade * strength * 3. + dth * 0.95) / 3. * 0.42;
          }
          if (vPool > 0.5) {
            // a pool: round on the ground (the quad is stretched toward the eye, so on screen it is not a sliver)
            float r = length(vec2(x, t * 2. - 1.)), g = 1. - smoothstep(0., 1., r);
            a = g * g * vFade * strength * 0.38;
            if (stepped > 0.5) a = (step(r, 0.45) * 0.5 + step(r, 0.8) * 0.5) * vFade * strength * 0.2;
          }
          gl_FragColor = vec4(vTint * a * 1.7, 1.);
        }`,
      // (two-sided: the quad turns to the camera in the plane of the road, so from above it can face either way)
      side: THREE.DoubleSide, transparent: true, depthWrite: false, depthTest: true,
      // (added light, the frame's alpha left alone: the bloom reads luminance x alpha, and plain additive blending put another
      // whole 1 there, so the wet road under every streak bloomed at twice its light: a pink glare in the rain)
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: true, fog: false, clipping: true,
    });
    glint.name = 'anaheim-wet-streaks';
    this.glints = new THREE.Mesh(new THREE.BufferGeometry(), glint);
    this.glints.frustumCulled = false;
    this.glints.renderOrder = 2;
    this.glints.name = 'anaheim-wet-streaks';
    this.mesh.onBeforeRender = () => this.follow(this.mesh.material as THREE.Material);
    this.glints.onBeforeRender = (_r, _s, camera) => {
      this.follow(this.glints.material);
      this.inv.copy(this.glints.matrixWorld).invert();
      this.cam.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(this.inv);
    };
    this.group.add(this.mesh, this.glints);
    this.group.matrixAutoUpdate = false;
    // One geometry for the session's signs and one for the streaks, sized for the caps: a tile change rewrites the
    // arrays in one pass and sets the draw range, with no allocation.
    const sg = this.mesh.geometry, n = SIGN_CAP * 4;
    for (const [name, k] of [['position', 3], ['normal', 3], ['uv', 2], ['signAnim', 4], ['signCell', 4], ['signCol', 4], ['signCol2', 4]] as [string, number][]) {
      const a = new THREE.BufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); sg.setAttribute(name, a);
    }
    const quadIndex = (cap:number) => { const idx = new Uint16Array(cap * 6); for (let i = 0; i < cap; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6); return new THREE.BufferAttribute(idx, 1); };
    sg.setIndex(quadIndex(SIGN_CAP)); sg.setDrawRange(0, 0);
    const gg = this.glints.geometry, m = STREAK_CAP * 4;
    for (const [name, k] of [['position', 3], ['corner', 2], ['tint', 3], ['size', 3]] as [string, number][]) {
      const a = new THREE.BufferAttribute(new Float32Array(m * k), k); a.setUsage(THREE.DynamicDrawUsage); gg.setAttribute(name, a);
    }
    gg.setIndex(quadIndex(STREAK_CAP)); gg.setDrawRange(0, 0);
  }

  // Rewritten only when the tile set changes (as the street-name plates are): one pass over the window's signs.
  // extra: the signs and glints that belong to no tile (the towers', the set pieces').
  update(signs:Map<number,NeonSign[]>, glints:Map<number,Glint[]>, extra?:{ signs:NeonSign[]; glints:Glint[] }) {
    const g = this.mesh.geometry, at = (k:string) => (g.getAttribute(k) as THREE.BufferAttribute).array as Float32Array;
    const pos = at('position'), nor = at('normal'), uv = at('uv'), anim = at('signAnim'), cell = at('signCell'), c1 = at('signCol'), c2 = at('signCol2');
    const col = new THREE.Color(), col2 = new THREE.Color();
    let q = 0;
    this.dropped = { signs: 0, pools: 0, streaks: 0 };
    const face = (s:NeonSign, back:boolean) => {
      if (q >= SIGN_CAP) { this.dropped.signs++; return; }
      const h = back ? s.h + Math.PI : s.h, nx = Math.sin(h), nz = Math.cos(h), rx = nz, rz = -nx;
      const off = s.d ? s.d / 2 + 0.012 : s.two ? 0.06 : 0.02, cx = s.x + nx * off, cz = s.z + nz * off;
      const [px, py, pw, ph] = cellRect(s.cell), art = artOf(s.cell);
      const u0 = (px + 1) / ATLAS_W, u1 = (px + pw - 1) / ATLAS_W, v0 = 1 - (py + ph - 1) / ATLAS_H, v1 = 1 - (py + 1) / ATLAS_H;
      const fmt = s.video ? 3 : art.kind === 'board' ? (art.holo ? 2 : 1) : 0;
      col.setHex(art.colour); col2.setHex(art.second ?? art.colour);
      if (s.video && !art.second) col2.setHex([NEON.magenta, NEON.purple, NEON.cyan, NEON.amber][Math.floor(s.phase * 64) % 4]);
      for (let k = 0; k < 4; k++) {
        const a = k === 0 || k === 3 ? -1 : 1, b = k < 2 ? -1 : 1, v = q * 4 + k;
        pos[v * 3] = cx + rx * a * s.w / 2; pos[v * 3 + 1] = s.y + b * s.t / 2; pos[v * 3 + 2] = cz + rz * a * s.w / 2;
        nor[v * 3] = nx; nor[v * 3 + 1] = 0; nor[v * 3 + 2] = nz;       // outward, for the sun on the paint by day
        uv[v * 2] = a < 0 ? u0 : u1; uv[v * 2 + 1] = b < 0 ? v0 : v1;
        anim[v * 4] = s.video ? 0 : art.anim ?? 0; anim[v * 4 + 1] = s.phase; anim[v * 4 + 2] = fmt; anim[v * 4 + 3] = s.video ?? 0;
        cell[v * 4] = u0; cell[v * 4 + 1] = v0; cell[v * 4 + 2] = u1 - u0; cell[v * 4 + 3] = v1 - v0;
        c1[v * 4] = col.r; c1[v * 4 + 1] = col.g; c1[v * 4 + 2] = col.b; c1[v * 4 + 3] = s.w;
        c2[v * 4] = col2.r; c2[v * 4 + 1] = col2.g; c2[v * 4 + 2] = col2.b; c2[v * 4 + 3] = s.t;
      }
      q++;
    };
    let n = 0;
    const each = (s:NeonSign) => { face(s, false); if (s.two) face(s, true); n++; };
    if (extra) for (const s of extra.signs) each(s);
    for (const list of signs.values()) for (const s of list) each(s);
    for (const k of ['position', 'normal', 'uv', 'signAnim', 'signCell', 'signCol', 'signCol2']) {
      const a = g.getAttribute(k) as THREE.BufferAttribute; a.clearUpdateRanges?.(); a.addUpdateRange?.(0, q * 4 * a.itemSize); a.needsUpdate = true;
    }
    g.setDrawRange(0, q * 6);
    this.mesh.visible = q > 0; this.count = n; this.quads = q;

    const gg = this.glints.geometry, ga = (k:string) => (gg.getAttribute(k) as THREE.BufferAttribute).array as Float32Array;
    const gp = ga('position'), corner = ga('corner'), tint = ga('tint'), size = ga('size');
    let m = 0, pools = 0;
    const put = (gl:Glint) => {
      if (m >= STREAK_CAP) { if (gl.pool) this.dropped.pools++; else this.dropped.streaks++; return; }
      col.setHex(gl.colour);
      for (let k = 0; k < 4; k++) {
        const a = k === 0 || k === 3 ? -1 : 1, b = k < 2 ? 0 : 1, v = m * 4 + k;
        gp[v * 3] = gl.x; gp[v * 3 + 1] = gl.pool ? 0.035 : 0.03; gp[v * 3 + 2] = gl.z;
        corner[v * 2] = a; corner[v * 2 + 1] = b;
        tint[v * 3] = col.r; tint[v * 3 + 1] = col.g; tint[v * 3 + 2] = col.b;
        size[v * 3] = gl.pool ? gl.pool / 2 : gl.width; size[v * 3 + 1] = gl.pool ? -1 : gl.reach; size[v * 3 + 2] = gl.y ?? 6;
      }
      m++; if (gl.pool) pools++;
    };
    // (streaks first: when the window is over the cap it is pools that are left out)
    if (extra) for (const gl of extra.glints) if (!gl.pool) put(gl);
    for (const list of glints.values()) for (const gl of list) if (!gl.pool) put(gl);
    if (extra) for (const gl of extra.glints) if (gl.pool) put(gl);
    for (const list of glints.values()) for (const gl of list) if (gl.pool) put(gl);
    for (const k of ['position', 'corner', 'tint', 'size']) {
      const a = gg.getAttribute(k) as THREE.BufferAttribute; a.clearUpdateRanges?.(); a.addUpdateRange?.(0, m * 4 * a.itemSize); a.needsUpdate = true;
    }
    gg.setDrawRange(0, m * 6);
    this.glintCount = m; this.poolCount = pools;
    this.show();
  }
  // Streaks only when they show: no draw call by day, none with the extras off.
  private extras = true;
  set allowStreaks(on:boolean) { this.extras = on; this.show(); }
  show() { this.glints.visible = this.extras && this.glintCount > 0 && this.streak.value > 0.01; }

  dispose() {
    this.group.removeFromParent();
    this.mesh.geometry.dispose(); this.mesh.material.dispose();
    this.glints.geometry.dispose(); this.glints.material.dispose();
    this.atlas.dispose();
  }
}
