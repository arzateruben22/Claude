// The pictures of the cars the menus show (owner, 2026-12-21: "make sure they look HD on the main menu as well too when
// navigating between cars"; owner-refs/briefs/menu-cars-hd-2026-12-21.md).
//
// A car on a card is an IMAGE, never a canvas that stays: iPhone Safari has a small total canvas memory, and past it the
// menu's cards came up with no car in them (owner, v88; fixed in v92). An <img> isn't counted against it. Two kinds:
//
//   shipped   one picture of each car in its default look, 1,200 x 675, that comes with the game (src/ui/assets/cars/),
//             drawn by the game's own showroom stage with the full model: `node tools/car-pictures.mjs` makes them again
//             after a change to a car or to the stage, and tests/menu-cars-hd.mjs fails while they no longer match.
//             Every card has one from its first frame, so none is ever empty, soft or waiting.
//   its own   a car in any other look (a paint, a finish, other wheels, the earned edition's colour, its lights) is drawn
//             once on the same stage at the largest card's real pixels (Game.renderStills), encoded and kept as an
//             image. The canvas it was drawn on is handed back at once.
//
// Who does what: this file has the pictures themselves (load, encode, sizes, drawing one into a canvas); Game.carPicture
// says which one a card shows and makes the missing ones; src/ui/CarPicture.tsx is the card's <img>.
//
// The formats. Its own: JPEG at 0.9. It is what an iPhone can both encode (Safari answers toBlob('image/webp') with a PNG,
// about ten times the size) and decode fastest (its own hardware-assisted decoder). Shipped: WebP, about a third smaller
// than a JPEG as sharp, and decoded once, ahead of time (shippedPicture).
//
// What they hold. A picture encoded is about 0.1 MB; decoded it is about 3 MB (1,200 x 675 x 4), which counts in a page's
// memory though not in its canvas memory. So a car's own picture is kept encoded, and decoded by the <img> that shows it;
// decoded here are only the shipped ones the menu's cards show (`held`, the same bitmaps as the cards'), and the last
// HELD_OWN a canvas was drawn with. A drive's start lets go of all of them (releasePictures); the menu asks again.
import gt from '../ui/assets/cars/rossini-gt.webp';
import brio from '../ui/assets/cars/rossini-brio.webp';
import corsa from '../ui/assets/cars/rossini-corsa.webp';
import vela from '../ui/assets/cars/vela-e.webp';
import hyper from '../ui/assets/cars/oc-hyper.webp';
import hyperStandard from '../ui/assets/cars/oc-hyper-standard.webp';
import scarlatta from '../ui/assets/cars/rossini-scarlatta.webp';
import vespera from '../ui/assets/cars/oc_vespera.webp';
import monarch from '../ui/assets/cars/oc_monarch.webp';   // (the owner's test build alone, as its body: elsewhere an empty string, no file)
import halo from '../ui/assets/cars/oc_halo.webp';   // (its switch off, ultra/rules.ts HALO: an empty string, and no file is written; vite.config.ts)

/** the pictures that come with the game: a car's id, the earned OC Hypercar's own, and each fitted body's id */
export const SHIPPED: Readonly<Record<string, string>> = {
  'rossini-gt': gt, 'rossini-brio': brio, 'rossini-corsa': corsa, 'vela-e': vela, 'oc-hyper': hyper,
  'oc-hyper-standard': hyperStandard, 'rossini-scarlatta': scarlatta, oc_vespera: vespera,
  ...(typeof __HALO__ !== 'undefined' && __HALO__ ? { oc_halo: halo } : {}),
  ...(typeof __PRIVATE_GARAGE__ !== 'undefined' && __PRIVATE_GARAGE__ ? { oc_monarch: monarch } : {}),
};
/** the shipped pictures' size, and the most a car's own picture is drawn at */
export const SHIPPED_SIZE = [1200, 675] as const;
export const PICTURE_MAX = [1280, 720] as const;
const PICTURE_JPEG = 0.9;

/** a car's own picture: its address, encoded. (Not an image: 24 of them decoded would be about 72 MB) */
export interface CarPic { src: string }

/** the size a car's own picture is drawn at: a card as wide as the screen, in real pixels, up to 1,280 x 720 (16:9). On a phone held
 *  upright the garage's card is 40 points narrower than the screen: its own pixels, so nothing is scaled there (2026-12-22) */
export function pictureSize(screenW: number, dpr: number): [number, number] {
  const card = screenW > 40 && screenW <= 640 ? screenW - 40 : screenW || 0;
  const w = Math.max(640, Math.min(PICTURE_MAX[0], Math.round(card * (dpr || 1))));
  // (whole, even points high, or it is squeezed by a fraction of one of the screen's pixels: garage.css)
  return [w, card < screenW ? Math.round(2 * Math.floor(w / dpr * 9 / 32) * dpr) : Math.round(w * 9 / 16)];
}

/** the live car's canvas for a card this big (CSS pixels): the card's own real pixels, a phone's three per point; past two per
 *  point it holds at most the pixels of a 1,280 x 720 picture (a wide desktop stage keeps two) */
export function stagePixels(w: number, h: number, dpr = typeof devicePixelRatio === 'number' ? devicePixelRatio : 1): [number, number] {
  const k = Math.max(Math.min(2, dpr), Math.min(3, dpr, Math.sqrt((PICTURE_MAX[0] * PICTURE_MAX[1]) / Math.max(1, w * h))));
  return [Math.max(16, Math.round(w * k)), Math.max(9, Math.round(h * k))];
}

/** a canvas's memory handed back at once (iOS counts a canvas until it is collected) */
export function freeCanvas(cv: HTMLCanvasElement | null | undefined) { if (cv) { cv.width = 0; cv.height = 0; } }

/** an image that is decoded: swapping it in then costs no decode and leaves no gap */
export async function decodedImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.decoding = 'sync';                       // (Safari decodes a large image off the frame unless told not to: a blank card for a moment)
  img.src = src;
  try { await img.decode(); return img; } catch { /* a decode refused (memory, an old browser): its load event decides */ }
  if (img.complete && img.naturalWidth) return img;
  return new Promise((ok, no) => { img.onload = () => ok(img); img.onerror = () => no(new Error('a car picture did not load')); });
}

// the pictures held decoded, by address: the shipped ones, and the last few of the cars' own that a canvas was drawn with
const HELD_OWN = 3, shippedSrc = new Set(Object.values(SHIPPED));
const held = new Map<string, HTMLImageElement>(), asked = new Map<string, Promise<HTMLImageElement | null>>();
/** a picture's decoded image, or null while it decodes (asked for by this call; `then` runs once it has) */
export function heldPicture(src: string, then?: () => void): HTMLImageElement | null {
  const have = held.get(src);
  if (have) { held.delete(src); held.set(src, have); return have; }   // (the last used is the last to go)
  if (!src || typeof Image === 'undefined') return null;
  let p = asked.get(src);
  if (!p) {
    const mine: Promise<HTMLImageElement | null> = decodedImage(src).then((img) => {
      if (asked.get(src) !== mine) return img;                        // (let go while it decoded: a drive has started)
      asked.delete(src); held.set(src, img);
      const own = [...held.keys()].filter((s) => !shippedSrc.has(s));
      for (const s of own.slice(0, Math.max(0, own.length - HELD_OWN))) held.delete(s);
      return img;
    }, () => { if (asked.get(src) === mine) asked.delete(src); return null; });   // (asked again by the next card that wants it)
    asked.set(src, p = mine);
  }
  if (then) void p.then((img) => { if (img) then(); });
  return null;
}
/** a shipped picture's decoded image, or null while it decodes */
export function shippedPicture(id: string, then?: () => void): HTMLImageElement | null { return SHIPPED[id] ? heldPicture(SHIPPED[id], then) : null; }
/** a shipped picture let go: the car has a picture of its own now, and no card stands on the shipped one (decoded again if one asks) */
export function releaseShipped(id: string) { const src = SHIPPED[id]; if (src) { held.delete(src); asked.delete(src); } }
/** every decoded picture let go: a drive starts (the ones still decoding are not held either) */
export function releasePictures() { held.clear(); asked.clear(); }
/** (tests) the pictures held decoded: their addresses, and the memory of them (4 bytes a pixel) */
export function heldPictures() { return { srcs: [...held.keys()], bytes: [...held.values()].reduce((s, i) => s + i.naturalWidth * i.naturalHeight * 4, 0) }; }

/** a drawn canvas as an encoded picture; the canvas is handed back whatever comes of it (null: it could not be encoded).
 *  (a data address, as every picture of the single-file game is: about 150 KB, and no viewer that shows the game blocks it) */
export async function encodePicture(cv: HTMLCanvasElement): Promise<CarPic | null> {
  const blob = await new Promise<Blob | null>((ok) => { try { cv.toBlob(ok, 'image/jpeg', PICTURE_JPEG); } catch { ok(null); } });
  freeCanvas(cv);
  if (!blob) return null;
  try {
    const src = await new Promise<string>((ok, no) => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.onerror = () => no(f.error); f.readAsDataURL(blob); });
    await decodedImage(src);   // (it shows, or it is no picture)
    return { src };
  } catch { return null; }
}

/** a 16:9 picture into a canvas of any shape, the car at its true shape and size. The stage's camera keeps its height on a
 *  wider canvas and its width on a taller one (preview/reveal.ts), so the picture that fits inside is where the live car
 *  will be; what is left at the sides is the stage's dark room. */
export function drawPicture(g: CanvasRenderingContext2D, img: HTMLImageElement | HTMLCanvasElement, w: number, h: number) {
  const iw = 'naturalWidth' in img ? img.naturalWidth : img.width, ih = 'naturalHeight' in img ? img.naturalHeight : img.height;
  if (!iw || !ih) return false;
  const k = Math.min(w / iw, h / ih), dw = iw * k, dh = ih * k;
  if (dw < w - 0.5 || dh < h - 0.5) { g.fillStyle = '#020305'; g.fillRect(0, 0, w, h); }
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'medium';   // ('high' softens a picture this close to the card's size: 0.86 of its edge energy, against 1.0)
  g.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
  return true;
}
