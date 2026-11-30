// The glTF side of the GLB car: three's GLTFLoader and the meshopt decoder (three 0.160.1's own copies). This module
// is only ever reached through a dynamic import (car3d/Car3d.ts), so it is its own chunk: the loader's code and the
// decoder's WebAssembly are not parsed, and the decoder is not instantiated, until the flag is on and a GLB is wanted.
// scripts/single-file.mjs folds the chunk into the page like the on-foot venues.
//
// Two things differ from a plain GLTFLoader:
//  - Textures are decoded here, not by the loader. The loader would turn each embedded image into a blob: URL and fetch
//    it (or, on Safari, load it into an <img>), and both depend on what a host's content policy lets a page load. Here
//    the image's bytes go straight to createImageBitmap, with no URL at all, off the main thread, and never
//    premultiplied (the body texture's alpha is data, the paint mask, not transparency). An image larger than the
//    tier's cap is scaled down at decode, so the budget holds whatever the file carries.
//  - No decoder workers: the meshopt decoder runs in this thread (it decodes about a gigabyte a second; a tier's
//    geometry is a few megabytes at most), since workers made from blob: URLs are another thing a host can refuse.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GLTF, GLTFParser, GLTFLoaderPlugin } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const FILTERS: Record<number, THREE.TextureFilter> = {
  9728: THREE.NearestFilter, 9729: THREE.LinearFilter, 9984: THREE.NearestMipmapNearestFilter, 9985: THREE.LinearMipmapNearestFilter,
  9986: THREE.NearestMipmapLinearFilter, 9987: THREE.LinearMipmapLinearFilter,
};
const WRAPS: Record<number, THREE.Wrapping> = { 33071: THREE.ClampToEdgeWrapping, 33648: THREE.MirroredRepeatWrapping, 10497: THREE.RepeatWrapping };

export interface TexLog { name: string; w: number; h: number; fileW: number; fileH: number; bytes: number }

type Bitmap = ImageBitmap | HTMLImageElement;
async function decodeImage(view: ArrayBuffer, mime: string, cap: number): Promise<{ img: Bitmap; fileW: number; fileH: number }> {
  const blob = new Blob([view], { type: mime });
  const opts: ImageBitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  if (typeof createImageBitmap === 'function') {
    try {
      let bmp = await createImageBitmap(blob, opts);
      const fileW = bmp.width, fileH = bmp.height, m = Math.max(fileW, fileH);
      if (m > cap) {
        const k = cap / m, w = Math.max(1, Math.round(fileW * k)), h = Math.max(1, Math.round(fileH * k));
        const small = await createImageBitmap(bmp, { ...opts, resizeWidth: w, resizeHeight: h, resizeQuality: 'high' });
        bmp.close(); bmp = small;
      }
      return { img: bmp, fileW, fileH };
    } catch { /* an engine without the options: the <img> path below */ }
  }
  // the fallback: an <img> from a data: URL (no blob: URL, no fetch). WebGL reads an <img> without premultiplying
  // (three leaves UNPACK_PREMULTIPLY_ALPHA_WEBGL off), so the alpha stays data here too. No downscale on this path:
  // such an image over the cap is refused by the budget check instead.
  const data = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
  const img = new Image();
  await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('image decode')); img.src = data; });
  return { img, fileW: img.naturalWidth, fileH: img.naturalHeight };
}

class OwnTextures implements GLTFLoaderPlugin {
  readonly name = 'OC_own_textures';
  constructor(private parser: GLTFParser, private cap: number, private log: TexLog[]) {}
  loadTexture(index: number): Promise<THREE.Texture> | null {
    const json = this.parser.json as { textures: { source?: number; sampler?: number; name?: string }[]; images: { bufferView?: number; mimeType?: string; name?: string }[]; samplers?: { magFilter?: number; minFilter?: number; wrapS?: number; wrapT?: number }[] };
    const def = json.textures[index], image = def.source !== undefined ? json.images[def.source] : undefined;
    if (!image || image.bufferView === undefined) return null;   // an extension's texture, or an external image: the loader's own path
    return (this.parser.getDependency('bufferView', image.bufferView) as Promise<ArrayBuffer>).then(async (view) => {
      const { img, fileW, fileH } = await decodeImage(view, image.mimeType ?? 'image/png', this.cap);
      const t = new THREE.Texture(img as unknown as HTMLImageElement);
      t.flipY = false;
      t.name = def.name || image.name || `texture${index}`;
      const s = (json.samplers ?? [])[def.sampler ?? -1] ?? {};
      t.magFilter = (FILTERS[s.magFilter ?? 0] ?? THREE.LinearFilter) as THREE.MagnificationTextureFilter;
      t.minFilter = (FILTERS[s.minFilter ?? 0] ?? THREE.LinearMipmapLinearFilter) as THREE.MinificationTextureFilter;
      t.wrapS = WRAPS[s.wrapS ?? 0] ?? THREE.RepeatWrapping; t.wrapT = WRAPS[s.wrapT ?? 0] ?? THREE.RepeatWrapping;
      t.needsUpdate = true;
      this.parser.associations.set(t, { textures: index });
      const mips = t.minFilter !== THREE.NearestFilter && t.minFilter !== THREE.LinearFilter;
      this.log.push({ name: t.name, w: img.width, h: img.height, fileW, fileH, bytes: Math.round(img.width * img.height * 4 * (mips ? 4 / 3 : 1)) });
      return t;
    });
  }
}

export interface ParseLog { parseMs: number; textures: TexLog[] }
/** a GLB's bytes to a three scene; textures are capped at `maxTexture` on their longest edge */
export async function parseGlb(bytes: ArrayBuffer, maxTexture: number, log: ParseLog): Promise<GLTF> {
  const t0 = performance.now();
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loader.register((parser) => new OwnTextures(parser, maxTexture, log.textures));
  await MeshoptDecoder.ready;                                    // (rejects where WebAssembly is refused: the caller falls back)
  const gltf = await loader.parseAsync(bytes, '');
  log.parseMs = performance.now() - t0;
  return gltf;
}
