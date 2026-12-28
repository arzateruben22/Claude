// The light on your own car while you step out of it or back in, HD and Ultra (2026-12-28). Its open cabin and its side lie in
// their own shade there and fill half the picture: by night they were a black shape, by day the footwell a black hole. The
// eye beside the car sees into them, so for those frames' draws they take more of the sky's light (the map they mirror, by their
// own colour, grain and shape) and give a little of their own colour back. Only numbers the materials already have are changed
// and put back after the draw: no light, no pass, no program of its own, and the ground and the place are as they were.
import { Color, type Material, type Mesh, type MeshStandardMaterial, type Object3D } from 'three';
import { THRESHOLD } from './CabinStep';

const T = ((globalThis as any).__T ?? {}) as Record<string, number[]>;
/** [the sky's light times its own, its own colour's share] at the swap */
export const STEP_CAR = { walk: { day: T.wd ?? [2, 0.05], night: T.wn ?? [8, 0.03] }, drive: { day: T.dd ?? [2, 0.05], night: T.dn ?? [3, 0.02] } };
/** the walking side: whole until this far, gone at the walking view */
const WHOLE = 0.75;
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
export const carLightAt = (progress: number) => 1 - smooth((progress - THRESHOLD) / (1 - THRESHOLD) / (1 - WHOLE) - WHOLE / (1 - WHOLE));

type Kept = { m: MeshStandardMaterial; env: number; e: Color; i: number };
const kept: Kept[] = [], seen = new Set<Material>(), add = new Color();
/** before the draw: k 0..1 how far, night 0..1 */
export function lightCar(car: Object3D, side: 'walk' | 'drive', k: number, night: number) {
  if (k <= 0) return;
  const { day: d, night: n } = STEP_CAR[side], env = 1 + (d[0] + (n[0] - d[0]) * night - 1) * k, own = (d[1] + (n[1] - d[1]) * night) * k;
  car.traverse((o) => {
    const mesh = o as Mesh; if (!mesh.isMesh) return;
    for (const mt of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const m = mt as MeshStandardMaterial;
      if (seen.has(m) || !m.isMeshStandardMaterial || m.transparent) continue;
      seen.add(m); kept.push({ m, env: m.envMapIntensity, e: m.emissive.clone(), i: m.emissiveIntensity });
      m.envMapIntensity *= env;
      // (a lamp or a screen has light of its own; under a map the colour is white and says nothing)
      if (!m.emissiveMap && !m.map && !m.vertexColors) { m.emissive.multiplyScalar(m.emissiveIntensity).add(add.copy(m.color).multiplyScalar(own)); m.emissiveIntensity = 1; }
    }
  });
}
/** after it: every number as it was */
export function unlightCar() {
  for (const { m, env, e, i } of kept) { m.envMapIntensity = env; m.emissive.copy(e); m.emissiveIntensity = i; }
  kept.length = 0; seen.clear();
}
