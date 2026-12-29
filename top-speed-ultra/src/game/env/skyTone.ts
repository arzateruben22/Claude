// The owner's sky for the running clock (2026-12-28, owner-refs/images/chatgpt-launch-2026-12-28/14-sky: eight times of day from the
// driver's seat, a colour for the top of the sky and one for the horizon; the ones between are read off the pictures). By the sun's
// height, one list for the evening and one for the morning. The sky you see only: the fog, the lamps, the reflections and so
// the road keep their own.
import * as THREE from 'three';

type Key = [alt: number, top: string, mid: string, low: string];
const MIDDAY = ['#1467D0', '#4A9AEF', '#91CDFB'], NIGHT = ['#010413', '#020B2C', '#0038AC'];      // (#0050F1 at the very foot: the ranges stand in front of that, and what shows over them is its glow)
const key = (alt: number, c: string[]): Key => [alt, c[0], c[1], c[2]];
const EVENING: Key[] = [
  key(-14, NIGHT),
  [-5, '#0B1A75', '#4A2AA8', '#E44DCC'],        // dusk
  [0.5, '#111266', '#8C1A78', '#FD5C29'],       // sunset
  [7, '#36757B', '#94AC7C', '#FED81F'],         // golden hour
  [18, '#114C97', '#5F86B5', '#F4D3AD'],        // late afternoon
  key(45, MIDDAY),
];
const MORNING: Key[] = [
  key(-14, NIGHT),
  [-5, '#000C31', '#0A4A86', '#71CBE6'],        // first light
  [6, '#5692E4', '#8FB8EE', '#F9D9CD'],         // early morning
  key(35, MIDDAY),
];
const set = (K: Key[]) => K.map(([alt, ...c]) => ({ alt, c: c.map((h) => new THREE.Color(h)) }));
const DOWN = set(EVENING), UP = set(MORNING);

export interface SkyTone { k: number; top: THREE.Color; mid: THREE.Color; low: THREE.Color }
export const newTone = (): SkyTone => ({ k: 0, top: new THREE.Color(), mid: new THREE.Color(), low: new THREE.Color() });
/** the sky at a sun `alt` high (radians), as it is to look on the screen (linear light) */
export function skyTone(alt: number, rising: boolean, out: SkyTone): SkyTone {
  const K = rising ? UP : DOWN, d = alt * 180 / Math.PI; let i = 0;
  while (i < K.length - 2 && d > K[i + 1].alt) i++;
  const x = Math.min(1, Math.max(0, (d - K[i].alt) / (K[i + 1].alt - K[i].alt))), t = x * x * (3 - 2 * x);
  [out.top, out.mid, out.low].forEach((c, j) => c.copy(K[i].c[j]).lerp(K[i + 1].c[j], t));
  return out;
}

// three's ACES filmic curve backwards: the light that comes out as `c` at this exposure (r160: tonemapping_pars_fragment)
const m3 = (...n: [number, number, number, number, number, number, number, number, number]) => new THREE.Matrix3().set(...n);
const IN = m3(0.59719, 0.35458, 0.04823, 0.07600, 0.90834, 0.01566, 0.02840, 0.13383, 0.83777).invert(), OUT = m3(1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602).invert();
const v = new THREE.Vector3();
/** `most`: the brightest a channel may be (a colour at the very top of the curve would take light enough to bloom) */
export function beforeTone(c: THREE.Color, exposure: number, out: THREE.Color, most = 1.2): THREE.Color {
  v.set(c.r, c.g, c.b).applyMatrix3(OUT);
  const back = (f: number) => { f = Math.min(0.93, Math.max(0, f)); const a = 1 - 0.983729 * f, b = 0.0245786 - 0.432951 * f, q = -(0.000090537 + 0.238081 * f); return (-b + Math.sqrt(b * b - 4 * a * q)) / (2 * a); };
  v.set(back(v.x), back(v.y), back(v.z)).applyMatrix3(IN).multiplyScalar(0.6 / exposure);
  const top = Math.max(v.x, v.y, v.z), s = top > most ? most / top : 1;
  return out.setRGB(Math.max(0, v.x) * s, Math.max(0, v.y) * s, Math.max(0, v.z) * s);
}
