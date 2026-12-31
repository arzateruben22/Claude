// The light on your own car while you step out of it or back in, HD and Ultra (2026-12-28). Its open cabin and its side lie in
// their own shade there and fill half the picture: by night they were a black shape, by day the footwell a black hole. The
// eye beside the car sees into them, so for those frames' draws they take more of the sky's light (the map they mirror, by their
// own colour, grain and shape) and give a little of their own colour back. Only numbers the materials already have are changed
// and put back after the draw: no light, no pass, no program of its own, and the ground and the place are as they were.
import { Color, type Material, type Mesh, type MeshStandardMaterial, type Object3D } from 'three';
import { THRESHOLD } from './CabinStep';

/** [the sky's light times its own, its own colour's share, and the same for the doorway's plain lining, which faces down and gets
 *  no sky at all on the walking pages] at the swap */
export const STEP_CAR = { walk: { day: [8, 0.05, 1], night: [100, 0.1, 0.3] }, drive: { day: [2, 0.05, 1], night: [3, 0.04, 0.3] } };
/** the clear coat takes little of the sky (a red went pink under it by day, orange by night): the paint's own colour takes the rest */
const COAT = { day: 0, night: 0.3 }, PAINT_DRIVE = 0.3;
/** on foot every paint comes to one brightness of its own colour, [the brightness, the most it takes of it]: its side stands in its
 *  own shade there. A silver went black at the swap and burnt out to white with a red's share; a candy red, near black underneath
 *  (the Rossini GT's), took nothing from it */
const PAINT_WALK = { day: [0.03, 1.3], night: [0.13, 0.5] };
/** a silver or a white takes this much of that by day: it has the sky in it */
const SILVER = 0.4;
/** and a very dark one (the Folata's blue, the GT's candy red) this share of the sky's too: with none its side was one plain block */
const DEEP = 0.06;
/** the OC Vespera's own cabin, which takes the driver's place part of the way out: all its colours are in one map, and it is dark: the
 *  sky's light times this on both sides (its red carpet went black there in one frame) */
const ATLAS = { day: 8, night: 12 };
/** a glossy black (the frames round the windows) is half a mirror: by day it takes this share of the sky's, or it went silver */
const GLOSS = 0.15;
const lum = (c: Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
/** on foot a pale leather or panel takes this share of the sky's (none, and a white door card went olive; all, and it burnt out) */
const PALE_SKY = 0.7, PALE_NIGHT = 0.1;   // (after dark that sky is the city's glow: with more of it the Vela E's white leather went mustard gold)
/** the sky's part from day to night: the much that a dark night sky needs comes only once it is dark. A sunset is still bright: with a
 *  share of it every dark part went pale silver (the Rossini Tempesta's roof, dash and seats), and with less than the day's (2.5) the first
 *  pictures on foot were too dark (the Rossini GT's) */
export const skyAt = (day: number, dark: number, night: number) => mix(day, dark, smooth((night - 0.85) / 0.15));
/** but a coach-built body (the OC Halo) is lit brighter there than in the drive without any of it (its white door jumped the other
 *  way): its pale parts are held to this at the swap */
const PALE = 0.72;   // (by day; by night the place's own)
/** on foot, each place's own. white: a white door's leather has its colour in a picture, and by day it is lifted to this (at Vega & Vinnie's it
 *  lies in the building's shade and fell from 211 to 130; at Diamond Boulevard it matches; under a sunset it needs none). glow: after dark
 *  the coach-built cabin's own glow, this much of it, and pale: its white door's share (there is more light round it at Diamond Boulevard) */
export const PLACE = { lot: { white: 1, glow: 1.6, pale: 0.82 }, bar: { white: 1.8, glow: 2.5, pale: 1 } };
/** the walking side: whole until this far (by night the car's side still fills the view well after the swap), gone at the walking view */
const WHOLE = { day: 0.2, night: 0.4 };
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** how much of it: on the drive's side some of it as you leave the seat (a black cabin fills the picture there, the OC
 *  Hypercar's), and for as long as the door stands open beside it (its dark inside fills half the view, the Rossini GT's), the whole with the last of the way out */
const EARLY = 0.68;
/** by night so much more of it half way: a black cabin fills the picture as you turn, and it dipped under the seat's own (the Rossini GT's).
 *  It begins once the first part of it stands, or the two together came as a jump */
const TURN = 1.2;
export const carLightAt = (progress: number, night: number, door = 0) => {
  if (progress <= THRESHOLD) { const x = progress / THRESHOLD; return Math.max(EARLY * smooth(Math.max(x / 0.2, door / 0.6)), smooth((x - 0.3) / 0.6)) * (1 + TURN * night * Math.sin(Math.max(0, (x - 0.2) / 0.8) * Math.PI) ** 2); }
  const w = mix(WHOLE.day, WHOLE.night, night); return 1 - smooth(((progress - THRESHOLD) / (1 - THRESHOLD) - w) / (1 - w));
};

/** only what is dark needs it: all of it up to a mid tone, none from a light grey on (the OC Halo's silver door and white cabin
 *  burnt out to plain white). Under a map a white colour says nothing of the picture on it, so that takes none either */
const DARK = [0.16, 0.45];
export const darkShare = (c: Color) => 1 - smooth((lum(c) - DARK[0]) / (DARK[1] - DARK[0]));

/** after dark a black door or cabin stands in the street's blue in the drive, and in nothing on foot: this much of it */
const STREET = new Color(0.003, 0.009, 0.015);
/** (black by its nature, and it went light blue on foot) */
const TYRE = new Set(['tyre', 'rubber']);

type Kept = { m: MeshStandardMaterial; env: number; e: Color; i: number; c: Color };
const kept: Kept[] = [], seen = new Set<Material>(), add = new Color();
/** in the drive, with the sun low or just gone, so much more of the sky's on the car: a black cabin and a dark street fill the picture
 *  there, and it stood darker than the same door on foot. How much of it at this hour: none in full day, none by night */
const LOW_SUN = 3;
export const lowSun = (sun: number, night: number) => smooth((26 - sun) / 12) * (1 - smooth((night - 0.8) / 0.2));
/** before the draw: k 0..1 how far, night 0..1 */
export function lightCar(car: Object3D, side: 'walk' | 'drive', k: number, night: number, at: { white?: number; glow?: number; pale?: number; low?: number } = {}) {
  if (k <= 0) return;
  const { day: d, night: n } = STEP_CAR[side], [sky, own, lining] = d.map((v, i) => (i ? mix(v, n[i], night) : skyAt(v, n[0], night) + LOW_SUN * (at.low ?? 0)) * k), more = Math.max(0, sky - k), coat = mix(COAT.day, COAT.night, night), coatOwn = Math.max(own, PAINT_DRIVE * (1 - night) * k), [bright, most] = PAINT_WALK.day.map((v, i) => mix(v, PAINT_WALK.night[i], night));
  const foot = side === 'walk', coach = foot && !!(car.userData.coachDoor ?? car.children.some((c) => c.userData.coachDoor)), pale = coach ? (1 - mix(PALE, at.pale ?? 1, night)) * k : 0;
  car.traverse((o) => {
    const mesh = o as Mesh; if (!mesh.isMesh) return;
    for (const mt of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const m = mt as MeshStandardMaterial;
      if (seen.has(m) || !m.isMeshStandardMaterial || m.transparent || TYRE.has(m.name)) continue;
      const paint = m.name.startsWith('paint'), dark = darkShare(m.color), atlas = m.name === 'vespera-trim', share = atlas ? 1 : foot && !coach ? (paint ? 1 : mix(mix(PALE_SKY, PALE_NIGHT, night), 1, dark)) : dark; seen.add(m); const hold = m.name !== 'halo-trim' && (m.map || m.vertexColors) ? 0 : atlas ? 0 : pale * (1 - dark); const white = foot && !coach && !paint && !atlas && m.map ? 1 + ((at.white ?? 1) - 1) * (1 - smooth(night / 0.12)) * (1 - dark) * k : 1, glow = coach && m.name === 'halo-trim' ? 1 + ((at.glow ?? 1) - 1) * night * k : 1; if (share <= 0 && !hold && white === 1 && glow === 1) continue;
      kept.push({ m, env: m.envMapIntensity, e: m.emissive.clone(), i: m.emissiveIntensity, c: m.color.clone() });
      // (bare metal is a mirror: under more sky the rims went white)
      if (atlas) m.envMapIntensity *= 1 + (mix(ATLAS.day, ATLAS.night, night) - 1) * k;
      else m.envMapIntensity *= 1 + more * share * (paint ? Math.max(coat, foot && !coach ? DEEP * (1 - smooth(lum(m.color) / 0.05)) : 0) : (1 - (1 - night) * m.metalness) * mix(GLOSS, 1, Math.max(night, smooth((m.roughness - 0.2) / 0.3))));
      // (a lamp or a screen has light of its own; under a map the colour is white and says nothing)
      if (!m.emissiveMap && !m.map && !m.vertexColors) { m.emissive.multiplyScalar(m.emissiveIntensity).add(add.copy(m.color).multiplyScalar(share * (m.name.startsWith('door-') ? lining : paint ? (foot && !coach ? Math.min(most, bright * mix(1, mix(SILVER, 1, night), smooth(lum(m.color) / 0.4)) / Math.max(lum(m.color), 1e-3)) * k : coatOwn) : own))); m.emissiveIntensity = 1; }
      if (foot && (!coach || atlas) && !paint && !m.emissiveMap && night > 0) { if (m.map || m.vertexColors) { m.emissive.multiplyScalar(m.emissiveIntensity); m.emissiveIntensity = 1; } m.emissive.add(add.copy(STREET).multiplyScalar(night * k)); }
      if (glow !== 1) m.emissiveIntensity *= glow;
      if (hold || white !== 1) m.color.multiplyScalar((1 - hold) * white);
    }
  });
}
/** after it: every number as it was */
export function unlightCar() {
  for (const { m, env, e, i, c } of kept) { m.envMapIntensity = env; m.color.copy(c); m.emissive.copy(e); m.emissiveIntensity = i; }
  kept.length = 0; seen.clear();
}
