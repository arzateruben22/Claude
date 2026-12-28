// The light on your own car while you step out of it or back in, HD and Ultra (2026-12-28). Its open cabin and its side lie in
// their own shade there and fill half the picture: by night they were a black shape, by day the footwell a black hole. The
// eye beside the car sees into them, so for those frames' draws they take more of the sky's light (the map they mirror, by their
// own colour, grain and shape) and give a little of their own colour back. Only numbers the materials already have are changed
// and put back after the draw: no light, no pass, no program of its own, and the ground and the place are as they were.
import { Color, type Material, type Mesh, type MeshStandardMaterial, type Object3D } from 'three';
import { THRESHOLD } from './CabinStep';

/** [the sky's light times its own, its own colour's share, and the same for the doorway's plain lining, which faces down and gets
 *  no sky at all on the walking pages] at the swap */
export const STEP_CAR = { walk: { day: [4.5, 0.05, 1], night: [40, 0.1, 0.3] }, drive: { day: [4.5, 0.05, 0.05], night: [8, 0.04, 0.04] } };
/** by day the clear coat takes this share of it: more, and the paint went milky under the mirrored sky. Its own colour takes the rest */
const COAT = 0.3, COAT_OWN = 0.3;
/** the walking side: whole until this far (by night the car's side still fills the view well after the swap), gone at the walking view */
const WHOLE = { day: 0.2, night: 0.4 };
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** how much of it: on the drive's side some of it as you leave the seat (a black cabin fills the picture there, the OC
 *  Hypercar's), and for as long as the door stands open beside it (its dark inside fills half the view, the Rossini GT's), the whole with the last of the way out */
const EARLY = 0.68;
export const carLightAt = (progress: number, night: number, door = 0) => {
  if (progress <= THRESHOLD) { const x = progress / THRESHOLD; return Math.max(EARLY * smooth(Math.max(x / 0.2, door / 0.6)), smooth((x - 0.3) / 0.6)); }
  const w = mix(WHOLE.day, WHOLE.night, night); return 1 - smooth(((progress - THRESHOLD) / (1 - THRESHOLD) - w) / (1 - w));
};

/** only what is dark needs it: all of it up to a mid tone, none from a light grey on (the OC Halo's silver door and white cabin
 *  burnt out to plain white). Under a map a white colour says nothing of the picture on it, so that takes none either */
const DARK = [0.16, 0.45];
export const darkShare = (c: Color) => 1 - smooth((0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b - DARK[0]) / (DARK[1] - DARK[0]));

type Kept = { m: MeshStandardMaterial; env: number; e: Color; i: number };
const kept: Kept[] = [], seen = new Set<Material>(), add = new Color();
/** before the draw: k 0..1 how far, night 0..1 */
export function lightCar(car: Object3D, side: 'walk' | 'drive', k: number, night: number) {
  if (k <= 0) return;
  const { day: d, night: n } = STEP_CAR[side], [sky, own, lining] = d.map((v, i) => mix(v, n[i], night) * k), more = Math.max(0, sky - k), coat = mix(COAT, 1, night);
  car.traverse((o) => {
    const mesh = o as Mesh; if (!mesh.isMesh) return;
    for (const mt of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const m = mt as MeshStandardMaterial;
      if (seen.has(m) || !m.isMeshStandardMaterial || m.transparent) continue;
      const share = darkShare(m.color); seen.add(m); if (share <= 0) continue;
      kept.push({ m, env: m.envMapIntensity, e: m.emissive.clone(), i: m.emissiveIntensity });
      const paint = m.name.startsWith('paint');
      m.envMapIntensity *= 1 + more * share * (paint ? coat : 1);
      // (a lamp or a screen has light of its own; under a map the colour is white and says nothing)
      if (!m.emissiveMap && !m.map && !m.vertexColors) { m.emissive.multiplyScalar(m.emissiveIntensity).add(add.copy(m.color).multiplyScalar(share * (m.name.startsWith('door-') ? lining : paint ? Math.max(own, COAT_OWN * (1 - night) * k) : own))); m.emissiveIntensity = 1; }
    }
  });
}
/** after it: every number as it was */
export function unlightCar() {
  for (const { m, env, e, i } of kept) { m.envMapIntensity = env; m.emissive.copy(e); m.emissiveIntensity = i; }
  kept.length = 0; seen.clear();
}
