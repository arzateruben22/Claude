// The cast as authored GLB characters, behind a flag (Fable prompt K, 2026-11-30). The code-built people
// (src/onfoot/people) stay the default and the fallback: with the flag off, or the file missing, refused or slow, every
// caller gets exactly the person it got before.
//
// Two switches, both off by default:
//   - the build: VITE_GLB_CAST=1 compiles the Low and HD files in (VITE_GLB_CAST_ULTRA=1 adds the Ultra file). Without
//     it the imports below are dead code and no GLB byte ships (the single-file page stays the size it was);
//   - the player: ?glb=1 on the address, or localStorage tsu.glbCast = '1' (?glb=0 turns it off for one visit). A build
//     with VITE_GLB_CAST_DEFAULT=1 as well (a preview link, where the address can't carry ?glb=1) starts with it on;
//     ?glb=0 or tsu.glbCast = '0' still turns it off.
//
// Which file a page asks for (PROJECT_OC budgets: LOW 5-10k triangles, HD 20-35k, ULTRA 60-100k, and the phone's
// texture cap of 1024, src/game/render/budget.ts PHONE_CAP):
//   quality  desktop                         phone
//   low      low  (L2  ~8k, textures 1024)   low (L2, 1024)
//   high     hd   (L1 ~28k, textures 2048)   hd  (L1, textures capped to 1024)
//   ultra    ultra (L0 60-100k, 4096)        hd  (L1, textures capped to 1024)
// A tier that isn't compiled in falls to the next one down. The GPU cost of what was loaded is in castGlbReport().
// (Chad's files today: Ultra is textured; HD and Low are vertex-coloured with no texture, so the caps don't bite yet.)
// The loader (three's GLTFLoader, the meshopt decoder) and the GLB person are their own chunk, imported on the first
// preload and only in a build with the switch: a build without it carries none of that code.
import type * as THREE from 'three';
import type { Person, PersonOptions } from './people';
import { buildPerson } from './people';
import { castOf, CastId } from './cast';
import type { GlbAsset } from '../assets3d/glb';

export type GlbTier = 'low' | 'hd' | 'ultra';
type Files = Partial<Record<GlbTier, () => Promise<string>>>;

const BUILT = import.meta.env.VITE_GLB_CAST === '1', BUILT_ULTRA = BUILT && import.meta.env.VITE_GLB_CAST_ULTRA === '1';
const DEFAULT_ON = BUILT && import.meta.env.VITE_GLB_CAST_DEFAULT === '1';
// (each condition is a build-time constant, so a build without the switch drops the import and its file)
const CHAD: Files = {};
if (BUILT) {
  CHAD.low = () => import('./assets/cast/chad/low').then((m) => m.default);
  CHAD.hd = () => import('./assets/cast/chad/hd').then((m) => m.default);
}
if (BUILT_ULTRA) CHAD.ultra = () => import('./assets/cast/chad/ultra').then((m) => m.default);
const GLB_CAST: Partial<Record<CastId, Files>> = { chad: CHAD };
type Runtime = { glb: typeof import('../assets3d/glb'); person: typeof import('./people/glbPerson') };
let runtime: Runtime | null = null, runtimeLoad: Promise<Runtime> | null = null;
const loadRuntime = (): Promise<Runtime> => (runtimeLoad ??= Promise.all([import('../assets3d/glb'), import('./people/glbPerson')]).then(([glb, person]) => (runtime = { glb, person })));

/** the build carries GLB characters at all */
export const glbCastBuilt = BUILT;
/** the player's switch (and the build's) */
export function glbCastOn(): boolean {
  if (!BUILT) return false;
  try {
    const q = new URLSearchParams(location.search).get('glb');
    if (q === '1') return true;
    if (q === '0') return false;
    const saved = localStorage.getItem('tsu.glbCast');
    return saved === '1' || (DEFAULT_ON && saved !== '0');
  } catch { return DEFAULT_ON; }
}

export interface GlbChoice { tier: GlbTier; maxTexture: number }
/** the tier for a page's quality ('phone' and 'high' are the people builder's own two qualities) and device */
export function glbTierFor(quality: 'low' | 'high' | 'hd' | 'ultra' | 'phone', phone: boolean): GlbChoice {
  if (quality === 'low') return { tier: 'low', maxTexture: 1024 };
  if (phone || quality === 'phone') return { tier: 'hd', maxTexture: 1024 };
  return quality === 'ultra' ? { tier: 'ultra', maxTexture: 4096 } : { tier: 'hd', maxTexture: 2048 };
}
const DOWN: Record<GlbTier, GlbTier[]> = { ultra: ['ultra', 'hd', 'low'], hd: ['hd', 'low'], low: ['low'] };
function pick(id: CastId | null, c: GlbChoice): { key: string; url: () => Promise<string>; maxTexture: number } | null {
  const files = id ? GLB_CAST[id] : undefined;
  if (!files) return null;
  for (const t of DOWN[c.tier]) { const url = files[t]; if (url) return { key: `cast/${id}/${t}@${c.maxTexture}`, url, maxTexture: c.maxTexture }; }
  return null;
}

const failed = new Set<string>();
let lastError: string | null = null;
/** start (or join) the load of a character's GLB for a tier; resolves true when buildCastPerson would now use it.
 *  `waitMs` bounds the wait, not the load: after it this resolves false and the load carries on (a later call, or
 *  castGlbReady, sees it once it is in). Never rejects: a load that FAILS is remembered (the code-built person stays
 *  for the rest of the visit) and reported by castGlbReport() */
export async function preloadCastGlb(o: Pick<PersonOptions, 'name'>, c: GlbChoice, waitMs = Infinity): Promise<boolean> {
  if (!BUILT || !glbCastOn()) return false;
  const want = pick(castOf(o), c);
  if (!want || failed.has(want.key)) return false;
  const load = loadRuntime().then((rt) => rt.glb.loadGlb(want)).then(() => true, (e) => {
    failed.add(want.key); lastError = `${want.key}: ${(e as Error)?.message ?? e}`;
    console.warn(`GLB cast: ${lastError}; keeping the code-built character`);
    return false;
  });
  if (!Number.isFinite(waitMs)) return load;
  return Promise.race([load, new Promise<boolean>((r) => setTimeout(() => r(false), waitMs))]);
}
/** the loaded asset a person of these options would be built from, if the flag is on and it is ready */
export function castGlbReady(o: Pick<PersonOptions, 'name'>, c: GlbChoice): GlbAsset | null {
  if (!glbCastOn()) return null;
  const want = pick(castOf(o), c);
  return want && runtime && !failed.has(want.key) ? runtime.glb.peekGlb(want.key) : null;
}
/**
 * The person for these options: the GLB character when the flag is on and its file is loaded and passes the rig
 * contract, else the code-built person, exactly as buildPerson makes it. Synchronous, like buildPerson: call
 * preloadCastGlb first (and build again when it resolves) to get the GLB.
 */
export function buildCastPerson(o: PersonOptions, c: GlbChoice | null): Person {
  const asset = c ? castGlbReady(o, c) : null;
  if (asset && runtime) { const p = runtime.person.buildGlbPerson(o, asset); if (p) return p; failed.add(asset.key); lastError = `${asset.key}: refused by the rig contract`; }
  return buildPerson(o);
}
/** before a GLB person is first shown: its textures onto the GPU one a frame, its shaders compiled (no hitch on show) */
export async function warmCastGlb(renderer: THREE.WebGLRenderer, object: THREE.Object3D, camera: THREE.Camera, scene?: THREE.Scene) {
  if (runtime) await runtime.glb.warmGlb(renderer, object, camera, scene);
}
/** for the checks and the owner: the switches, what is loaded and what it costs, and the last failure */
export const castGlbReport = () => ({ built: BUILT, ultraBuilt: BUILT_ULTRA, on: glbCastOn(), characters: Object.entries(GLB_CAST).map(([id, f]) => ({ id, tiers: Object.keys(f ?? {}) })), loaded: runtime ? runtime.glb.glbReport() : [], failed: [...failed], lastError });
