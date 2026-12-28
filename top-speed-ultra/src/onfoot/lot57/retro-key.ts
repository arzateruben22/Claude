// One program for one shader. Low's toon twin of a material (retro.ts) carries that material's own key inside its key. A
// fill light added to a body before its twin was made is in the inner part; added to the twin afterwards it used to be put
// on the end: two names for the same shader, so it was linked twice, the second time inside the first walking frame at
// Vega & Vinnie's (2026-12-28: a guest's material, 100 ms on the suite's software GPU). Both ways now give the same key.
import type * as THREE from 'three';

const TWIN = new WeakMap<THREE.Material, (add: (own: string) => string) => string>();
/** the twin's key as a function of what is added to its original's own key */
export function twinKey(twin: THREE.Material, key: (add: (own: string) => string) => string) { TWIN.set(twin, key); }
/** a material's key with an addition, in the same place whether the toon twin was made before it or after */
export function keyWith(m: THREE.Material, add: (own: string) => string): () => string {
  const twin = TWIN.get(m);
  if (twin) return () => twin(add);
  const own = m.customProgramCacheKey();
  return () => add(own);
}
