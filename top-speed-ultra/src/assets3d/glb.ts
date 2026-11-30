// One GLB loader for the whole game: skinned characters (the GLB cast, src/onfoot/people/glbPerson.ts) and static or
// articulated models (the OC Hypercar's GLB, Fable prompt H) share it, so three's GLTFLoader and the meshopt decoder
// are in the bundle once, behind whichever dynamic import asks first. Nothing here runs at boot.
//
//   loadGlb({ key, url, maxTexture })   fetch (or decode from the page), parse off the frame, shrink textures to the
//                                       tier's cap, count what it will cost the GPU. Cached by key; a second caller
//                                       gets the same promise. A failure rejects: the caller keeps its fallback.
//   instantiate(asset)                  a copy of the scene to put in a world: geometry and textures shared, every
//                                       skeleton its own, materials cloned (a page may patch them).
//   warmGlb(renderer, object, camera)   upload the textures one a frame and compile the shaders ahead of the first
//                                       draw, so showing the model is not a hitch.
//   retainGlb / releaseGlb              a count of users; the last release frees the GPU side.
//
// Where the bytes come from. A normal build emits each .glb next to the page and `url` is its address. The single-file
// build (scripts/single-file.mjs) folds the file into the page as a data: address; that is decoded here in slices, with
// no fetch (a host's content policy may refuse fetch for data: addresses). Meshopt-compressed geometry
// (EXT_meshopt_compression, gltfpack -cc) needs WebAssembly; where the host forbids it the load rejects and the caller's
// fallback stays.
import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

export interface GlbRequest {
  /** the cache key: the asset and its texture cap, e.g. 'cast/chad/hd@1024' */
  key: string;
  /** the file's address, or a function that imports it (so the bytes stay out of the first page load) */
  url: string | (() => Promise<string>);
  /** the longest texture edge this tier may keep (pixels); larger images are shrunk before they reach the GPU */
  maxTexture?: number;
}
export interface GlbAsset {
  key: string;
  /** the parsed scene, kept pristine: put instantiate(asset) in a world, never this */
  scene: THREE.Group;
  gltf: GLTF;
  /** the file's size, the triangles of all its meshes, and what its buffers and textures take on the GPU */
  fileBytes: number; tris: number; geometryBytes: number; textureBytes: number;
  textures: { name: string; width: number; height: number; from: [number, number] }[];
  ms: { fetch: number; parse: number; textures: number };
  refs: number;
}

const cache = new Map<string, Promise<GlbAsset>>();
const ready = new Map<string, GlbAsset>();
let loader: GLTFLoader | null = null;

const tick = () => new Promise<void>((r) => setTimeout(r, 0));
const frame = () => new Promise<void>((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 16)));

/** the bytes behind an address: a data: address is decoded here, a slice at a time; anything else is fetched */
async function bytesOf(url: string): Promise<ArrayBuffer> {
  if (!url.startsWith('data:')) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`glb: ${res.status} for ${url.slice(0, 120)}`);
    return res.arrayBuffer();
  }
  const comma = url.indexOf(',');
  if (comma < 0 || !/;base64$/i.test(url.slice(0, comma))) throw new Error('glb: a data: address that is not base64');
  const b64 = url.slice(comma + 1), n = Math.floor(b64.length * 3 / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0);
  const out = new Uint8Array(n), STEP = 1 << 18;   // 256 KB of text a slice (a multiple of 4)
  let w = 0;
  for (let i = 0; i < b64.length; i += STEP) {
    const s = atob(b64.slice(i, i + STEP));
    for (let k = 0; k < s.length; k++) out[w++] = s.charCodeAt(k);
    if (i + STEP < b64.length) await tick();
  }
  return out.buffer;
}

const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap'] as const;
/** every texture an object's materials hold */
export function texturesOf(root: THREE.Object3D): Set<THREE.Texture> {
  const out = new Set<THREE.Texture>();
  root.traverse((o) => {
    const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    for (const m of Array.isArray(mat) ? mat : mat ? [mat] : []) for (const k of MAPS) { const t = (m as unknown as Record<string, THREE.Texture | null>)[k]; if (t && t.isTexture) out.add(t); }
  });
  return out;
}

type Sized = { width: number; height: number };
/** shrink a texture's image so its longest edge is at most `max` (an ImageBitmap stays one: no canvas is kept) */
async function capTexture(t: THREE.Texture, max: number): Promise<[number, number]> {
  const img = t.image as (Sized & { close?: () => void }) | null;
  if (!img || !img.width) return [0, 0];
  const from: [number, number] = [img.width, img.height], k = max / Math.max(img.width, img.height);
  if (k >= 1) return from;
  const w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
  if (typeof createImageBitmap === 'function') {
    try {
      const small = await createImageBitmap(img as ImageBitmapSource, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' });
      img.close?.();
      t.image = small; t.needsUpdate = true;
      return from;
    } catch { /* an image this browser can't resize that way: the canvas below */ }
  }
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d')!.drawImage(img as CanvasImageSource, 0, 0, w, h);
  t.image = c; t.needsUpdate = true;
  return from;
}

function measure(scene: THREE.Object3D) {
  let tris = 0, geometryBytes = 0;
  const seen = new Set<THREE.BufferGeometry>();
  scene.traverse((o) => {
    const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    if (!(o as THREE.Mesh).isMesh || !g) return;
    tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    if (seen.has(g)) return;
    seen.add(g);
    for (const a of Object.values(g.attributes)) geometryBytes += ((a as THREE.BufferAttribute).array as ArrayBufferView).byteLength;
    if (g.index) geometryBytes += (g.index.array as ArrayBufferView).byteLength;
  });
  return { tris: Math.round(tris), geometryBytes };
}
/** what a texture takes on the GPU: 4 bytes a pixel, a third more with its mip chain (the model tests/gpu-mem.mjs uses) */
const gpuBytes = (w: number, h: number, mips: boolean) => Math.round(w * h * 4 * (mips ? 4 / 3 : 1));

async function load(req: GlbRequest): Promise<GlbAsset> {
  const t0 = performance.now();
  const url = typeof req.url === 'string' ? req.url : await req.url();
  const buf = await bytesOf(url);
  const t1 = performance.now();
  if (!loader) { loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); }
  const gltf = await loader.parseAsync(buf, '');
  const t2 = performance.now();
  const scene = gltf.scene as THREE.Group;
  const textures: GlbAsset['textures'] = [];
  let textureBytes = 0;
  // (one image can sit behind several Texture objects: the loader clones a texture per use when it carries a UV
  // transform, and a metallic-roughness image is used twice. three uploads one GPU texture per image, so the cap and
  // the cost are per image)
  const images = new Set<unknown>();
  for (const t of texturesOf(scene)) {
    if (images.has(t.source)) continue;
    images.add(t.source);
    const from = await capTexture(t, req.maxTexture ?? Infinity);
    const img = t.image as Sized;
    textures.push({ name: t.name || '(unnamed)', width: img.width, height: img.height, from });
    textureBytes += gpuBytes(img.width, img.height, t.generateMipmaps !== false && t.minFilter !== THREE.LinearFilter && t.minFilter !== THREE.NearestFilter);
    await tick();
  }
  const m = measure(scene);
  const asset: GlbAsset = { key: req.key, scene, gltf, fileBytes: buf.byteLength, tris: m.tris, geometryBytes: m.geometryBytes, textureBytes, textures, ms: { fetch: Math.round(t1 - t0), parse: Math.round(t2 - t1), textures: Math.round(performance.now() - t2) }, refs: 0 };
  ready.set(req.key, asset);
  return asset;
}

/** load once; later callers share the promise. A rejected load is forgotten, so a retry may succeed */
export function loadGlb(req: GlbRequest): Promise<GlbAsset> {
  let p = cache.get(req.key);
  if (!p) { p = load(req); cache.set(req.key, p); p.catch(() => { if (cache.get(req.key) === p) cache.delete(req.key); }); }
  return p;
}
/** the asset if it has finished loading (for code that must build synchronously) */
export const peekGlb = (key: string): GlbAsset | null => ready.get(key) ?? null;

/** a copy for a world: shared geometry and textures, its own skeletons and materials */
export function instantiate(asset: GlbAsset): THREE.Group {
  const root = cloneSkinned(asset.scene) as THREE.Group;
  const copies = new Map<THREE.Material, THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const one = (m: THREE.Material) => { let c = copies.get(m); if (!c) { c = m.clone(); copies.set(m, c); } return c; };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(one) : one(mesh.material);
  });
  return root;
}

/** upload an object's textures (one a frame) and compile its shaders before it is first shown */
export async function warmGlb(renderer: THREE.WebGLRenderer, object: THREE.Object3D, camera: THREE.Camera, scene?: THREE.Scene) {
  for (const t of texturesOf(object)) { renderer.initTexture(t); await frame(); }
  const r = renderer as THREE.WebGLRenderer & { compileAsync?: (o: THREE.Object3D, c: THREE.Camera, s?: THREE.Scene) => Promise<unknown> };
  if (typeof r.compileAsync === 'function') await r.compileAsync(object, camera, scene);
  else renderer.compile(object, camera);
}

export function retainGlb(asset: GlbAsset) { asset.refs++; }
/** the last user gone: free the GPU side and forget the asset (the next loadGlb reads the file again) */
export function releaseGlb(asset: GlbAsset) {
  if (--asset.refs > 0) return;
  asset.refs = 0;
  asset.scene.traverse((o) => { const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined; if ((o as THREE.Mesh).isMesh && g) g.dispose(); });
  for (const t of texturesOf(asset.scene)) { (t.image as { close?: () => void } | null)?.close?.(); t.dispose(); }
  asset.scene.traverse((o) => { const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined; for (const m of Array.isArray(mat) ? mat : mat ? [mat] : []) m.dispose(); });
  ready.delete(asset.key); cache.delete(asset.key);
}
/** for the checks: what is loaded now and what it costs */
export const glbReport = () => [...ready.values()].map((a) => ({ key: a.key, refs: a.refs, fileBytes: a.fileBytes, tris: a.tris, geometryMB: +(a.geometryBytes / 1048576).toFixed(2), textureMB: +(a.textureBytes / 1048576).toFixed(2), textures: a.textures, ms: a.ms }));
