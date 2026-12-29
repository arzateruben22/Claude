// A picture painted on a 2D canvas and kept as pixels of our own (2026-12-27; the owner: "fix chads face as it looks blacked out").
//
// A phone's browser keeps all of a page's canvases in one pool (about 384 MB on an iPhone, the drive's and the walk's together).
// Past it a new canvas is refused (getContext is null) or nothing drawn on it stays, and when iOS closes the browser's graphics
// process every canvas on the page is empty at once, just as every texture has to be sent again. A texture that lives in a canvas
// comes back black then, and with it everything that samples it. So a canvas here lives for one call: painted, read into an
// ImageData (ordinary memory, the same bytes), handed back. The texture's image is the ImageData: nothing outside the page can
// empty it, and after a lost context the graphics card gets it again whole.
import * as THREE from 'three';

/** (a check under Node has a stand-in canvas and no pixels to read: a texture keeps its canvas there) */
const PAGE = typeof ImageData !== 'undefined';

/** a canvas to read back at once: in the processor's memory, not the graphics card's. Its context is null where the browser refuses it */
export function ownCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })];
}

/** paint on a canvas of this size, take its pixels and hand the canvas back; null where the browser refuses it or the painting left
 *  nothing. `solid`: every corner is painted, so a hole in one means the canvas was emptied half way (a hole reads 0; a painted corner
 *  need not read 255: with Safari's protection against fingerprinting on, what is read back is a few levels off, a corner's alpha too) */
export function ownPixels(w: number, h: number, paint: Painter, solid = false): ImageData | null {
  const [c, g] = ownCanvas(w, h);
  try {
    if (!g) return null;
    through(paint(g, w, h));
    const d = g.getImageData(0, 0, w, h), p = new Uint32Array(d.data.buffer);
    return (solid ? [0, w - 1, p.length - w, p.length - 1].every((i) => d.data[i * 4 + 3] > 127) : p.some((v) => v !== 0)) ? d : null;
  } finally { c.width = c.height = 0; }
}

/** thousands of small squares of one colour laid over a painting, each as fillRect lays it (its edges by how much of the pixel it
 *  covers), worked out on the pixels themselves: a fillStyle and a fillRect for each took half the time of painting a ground
 *  (2026-12-28). `each` gives the next one: put(x, y, size, alpha), in the painting's own units, within `w` x `h` of them */
export function specks(g: CanvasRenderingContext2D, w: number, h: number, rgb: readonly [number, number, number], each: (put: (x: number, y: number, s: number, a: number) => void) => void) {
  const m = g.getTransform?.();
  if (!PAGE || !m || !(m.a > 0) || m.b || m.c || m.a !== m.d) {
    each((x, y, s, a) => { g.fillStyle = `rgba(${rgb},${a})`; g.fillRect(x, y, s, s); });
    return;
  }
  const k = m.a, W = Math.min(g.canvas.width, Math.round(m.e + w * k)), H = Math.min(g.canvas.height, Math.round(m.f + h * k)), X = Math.max(0, Math.round(m.e)), Y = Math.max(0, Math.round(m.f));
  if (W <= X || H <= Y) return;
  const img = g.getImageData(X, Y, W - X, H - Y), d = img.data, n = W - X, rows = H - Y, [R, G, B] = rgb;
  each((x, y, s, a) => {
    const x0 = m.e + x * k - X, y0 = m.f + y * k - Y, x1 = x0 + s * k, y1 = y0 + s * k, al = Math.round(a * 255) / 255;
    for (let j = Math.max(0, Math.floor(y0)); j < y1 && j < rows; j++) {
      const cy = al * (Math.min(y1, j + 1) - Math.max(y0, j));
      for (let i = Math.max(0, Math.floor(x0)); i < x1 && i < n; i++) {
        const c = cy * (Math.min(x1, i + 1) - Math.max(x0, i)), q = (j * n + i) * 4;
        d[q] = d[q] + (R - d[q]) * c + 0.5 | 0; d[q + 1] = d[q + 1] + (G - d[q + 1]) * c + 0.5 | 0; d[q + 2] = d[q + 2] + (B - d[q + 2]) * c + 0.5 | 0;
      }
    }
  });
  g.putImageData(img, X, Y);
}

/** do it now, or as soon as it can be done: again after a quarter of a second, a half, one ... 8 s at most between two tries */
export function untilDone(job: () => boolean, wait = 250) {
  if (!job()) setTimeout(() => untilDone(job, Math.min(8000, wait * 2)), wait);
}

/** counts the times the canvases may have been emptied (a lost graphics context, a walk), so a live display (the car's dials and screens, which stay canvases)
 *  draws again even though nothing it shows has changed */
export const wiped = { n: 0 };

// ---- painters that need more than a texture's pixels, or make several textures at once
/** how often a canvas was refused or came back empty (ownMade: was one, while this was made?) */
let misses = 0;
/** pixels that stand in for a painting the browser refused */
const standIn = new WeakSet<object>();
const plain = (w: number, h: number, fill: number) => { const d = new ImageData(w, h); d.data.fill(fill); standIn.add(d); return d; };
/** is this texture's picture still to be painted? */
export const isWaiting = (t: THREE.Texture | null | undefined) => !!t?.image && standIn.has(t.image as object);
/** where a canvas has no context: a painter runs to its end on this and nothing is drawn; what it reads back is white */
export const nobody = (() => {
  const own: Record<string, unknown> = {
    createImageData: (w: number | ImageData, h: number) => typeof w === 'object' ? new ImageData(w.width, w.height) : new ImageData(w, h),
    getImageData: (_x: number, _y: number, w: number, h: number) => plain(w, h, 255), measureText: () => ({ width: 1 }),
  };
  const any: unknown = new Proxy(() => {}, { get: (_, k) => k === Symbol.toPrimitive ? () => 0 : own[k as string] ?? any, apply: () => any, set: () => true });
  return any as CanvasRenderingContext2D;
})();
/** a canvas to paint on, always with a context: a stand-in where the browser refuses one (for what is made in ownMade, which makes it again) */
export function paintCanvas(w: number, h: number, read = true): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', read ? { willReadFrequently: true } : undefined); if (!g) misses++;
  return [c, g ?? nobody];
}
/** a painted canvas's pixels, or all `fill` where it was refused or came back empty */
export function pixelsOf(c: HTMLCanvasElement, fill = 255): ImageData {
  const g = c.getContext('2d'), d = g?.getImageData(0, 0, c.width, c.height);
  if (d && (!PAGE || new Uint32Array(d.data.buffer).some((v) => v !== 0))) return d;
  misses++; return plain(c.width, c.height, fill);
}
/** does a canvas keep what is drawn on it now? */
const canPaint = () => !!ownPixels(8, 8, (g) => g.fillRect(0, 0, 8, 8), true);
/** the pictures of `next` onto the textures of `made`: a texture, a material's, or those in an object or a list */
function renew(made: unknown, next: unknown) {
  if (!made || !next || made === next || typeof made !== 'object') return;
  const a = made as THREE.Texture, b = next as THREE.Texture;
  if (a.isTexture) { if (b.isTexture) { a.dispose(); a.image = b.image; a.needsUpdate = true; } return; }
  const mat = (made as THREE.Material).isMaterial, kind = Object.getPrototypeOf(made); if (!mat && kind !== Object.prototype && kind !== Array.prototype) return;
  for (const [k, v] of Object.entries(made)) if (!mat || (v as THREE.Texture | null)?.isTexture) renew(v, (next as Record<string, unknown>)[k]);
}
/** make something painted (textures, a material with them, an object of either); if a canvas was refused or empty meanwhile, it is made
 *  again as soon as canvases work, and its pictures go onto the first ones */
export function ownMade<T>(make: () => T): T {
  const before = misses, made = make(); if (misses === before || !PAGE) return made;
  untilDone(() => { if (!canPaint()) return false; const n = misses, next = make(); if (misses !== n) return false; renew(made, next); return true; });
  return made;
}

const none = (v: number) => { const d = plain(1, 1, v); d.data[3] = 0; return d; };
const drawn = (image: HTMLCanvasElement | ImageData) => { const t = new THREE.Texture(image); t.userData.drawn = true; t.needsUpdate = true; return t; };
/** a texture of a painting. While the browser refuses the canvas it is one clear texel, white: a wall keeps its material's own colour, a
 *  cut-out is not there, nothing is black; the picture comes as soon as it can. `stand`: that texel's colour where white would glare
 *  (the asphalt by day) */
export function ownTexture(w: number, h: number, paint: Painter, stand = 0xffffff) {
  if (!PAGE) { const [c, g] = ownCanvas(w, h); through(paint(g!, w, h)); return drawn(c); }
  const first = none(255), t = drawn(first); first.data.set([stand >> 16, stand >> 8 & 255, stand & 255]);
  const now = () => untilDone(() => t.image !== first || repaint(t, w, h, paint));
  if (later) later.push(function* () {
    // (in pieces: the same canvas, the same strokes, read back at the end. A canvas refused or emptied: whole, as soon as it can be)
    const [c, g] = ownCanvas(w, h);
    try {
      if (g) { const s = paint(g, w, h); if (s) yield* s; yield; const d = g.getImageData(0, 0, w, h); if (new Uint32Array(d.data.buffer).some((v) => v !== 0)) give(t, d); }
    } finally { c.width = c.height = 0; }
    if (t.image === first) now();
  }); else now();
  return t;
}
/** a painter; one that takes long is a generator and yields where it can be left for a while */
export type Painter = (g: CanvasRenderingContext2D, w: number, h: number) => void | Generator<void>;
const through = (s: void | Generator<void>) => { if (s) for (const _ of s); };
let later: (() => Generator<void>)[] | null = null;
/** make() now, and the pictures of the textures it makes in pieces afterwards (what is given back with it): until then each is its one
 *  plain texel. For what is built out of sight while you drive (onfoot/engine/slices.ts) */
export function paintLater<T>(make: () => T): [T, Generator<void>] {
  const was = later, jobs: (() => Generator<void>)[] = later = [];
  try { return [make(), (function* () { for (const j of jobs) { yield* j(); yield; } })()]; } finally { later = was; }
}
/** paint it again; false where the canvas is refused, and it stays as it is */
export function repaint(t: THREE.Texture, w: number, h: number, paint: Painter) {
  const d = ownPixels(w, h, paint); if (!d) return false;
  give(t, d); return true;
}
function give(t: THREE.Texture, d: ImageData) {
  const was = t.image as ImageData;
  if (was.width !== d.width || was.height !== d.height) t.dispose();   // (another size: the graphics card's copy is made anew)
  t.image = d; t.needsUpdate = true;
}
/** a painted canvas as a texture: its pixels, and the canvas is handed back. Refused or empty: one clear texel, white or `blank`, until
 *  ownMade, which the painting is made in, has it */
export function ownedTexture(c: HTMLCanvasElement, blank = 255) {
  if (!PAGE) return drawn(c);
  const d = pixelsOf(c); c.width = c.height = 0;
  return drawn(standIn.has(d) ? none(blank) : d);
}

/** a texture painted in code on a 2D canvas, whether its image is that canvas still or the pixels */
export const isDrawn = (t: THREE.Texture) => t.userData.drawn === true || (typeof HTMLCanvasElement !== 'undefined' && t.image instanceof HTMLCanvasElement);
/** `use` a texture's image as something a canvas can draw: pixels lie on a canvas for as long as that takes (not at all where it is refused) */
export function drawnFrom(t: THREE.Texture, use: (image: CanvasImageSource) => void) {
  const im = t.image as CanvasImageSource | ImageData;
  if (!PAGE || !(im instanceof ImageData)) { use(im as CanvasImageSource); return; }
  const [c, g] = ownCanvas(im.width, im.height);
  if (g) { g.putImageData(im, 0, 0); use(c); }
  c.width = c.height = 0;
}
