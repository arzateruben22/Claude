// The sky and the road's light through the heats: every step the chase takes, the evening over the county turns with it.
//   Heat 1  the sky as it is        Heat 2  a little amber in the haze        Heat 3  dust and amber along the horizon
//   Heat 4  the sky goes down, ember low, violet high        Heat 5  a dark crimson horizon under an indigo sky
// It is laid over the hour and the weather (day, sunset, night, rain), never in their place, and it takes little from the
// road: the light on it falls by a fifth at most at Heat 5 while the sky falls by two thirds, so the road stands out more.
// It eases over about 3 s, in steps, through Environment's own colours (its `mood`): no pass, no texture, no draw call, and
// the reflection map is not made again.

import * as THREE from 'three';
import { clamp } from '../../util';

const HN = new THREE.Color();
const N = (r: number, g: number, b: number) => new THREE.Color(r, g, b);
// by heat (linear): the horizon's tint by day, at night; the high sky's; how far each goes in; the sky's and the road's light
const DAY = [N(1, 1, 1), N(1, 1, 1), N(1.12, 0.96, 0.8), N(1.24, 0.92, 0.62), N(1.25, 0.72, 0.5), N(1.32, 0.52, 0.36)];
const NIGHT = [N(0, 0, 0), N(0.004, 0.006, 0.013), N(0.016, 0.011, 0.014), N(0.034, 0.018, 0.013), N(0.055, 0.02, 0.017), N(0.088, 0.022, 0.014)];
const HIGHN = [N(1, 1, 1), N(1, 1, 1), N(1, 0.97, 1), N(0.95, 0.88, 1), N(0.45, 0.6, 3), N(0.35, 0.55, 5)];   // (high up at night it stays indigo: the ember is low, over the county)
const HIGH = [N(1, 1, 1), N(1, 1, 1), N(1, 0.97, 0.97), N(0.98, 0.9, 0.92), N(0.72, 0.56, 0.84), N(0.52, 0.34, 0.66)];
const INTO = [0, 0, 0.35, 0.62, 0.8, 0.92], SKY = [1, 1, 0.94, 0.82, 0.56, 0.36], ROAD = [1, 1, 0.99, 0.97, 0.92, 0.87];

export interface MoodTarget {
  readonly daylight: number; readonly hemi: THREE.HemisphereLight; readonly sun: THREE.DirectionalLight; readonly sky: THREE.Mesh; readonly clouds: THREE.Mesh; readonly mountains: THREE.Mesh;
}
/** what the Retro sky reads: its own colours take the same turn */
export interface Mood { k: number; high: THREE.Color; cloud: THREE.Color; dark: number }

export class HeatSky {
  readonly mood: Mood = { k: 0, high: new THREE.Color(1, 1, 1), cloud: new THREE.Color(1, 1, 1), dark: 1 };
  ribbon = 0; aloft = 0; private aloftWas = 0; private ribbonWas = 0;                  // the Golden Ribbon's violet night over all of it, by day too (0..1: pursuit/loop/)
  level = 1;                                          // the heat as the sky has it, easing
  private shown = 1; private city = 0;
  private c = new THREE.Color(); private t = new THREE.Color();
  /** once a frame; true when the sky has to be set again. `city`: Anaheim's own neon night keeps more of itself */
  tick(dt: number, heat: number, on: boolean, city: boolean) {
    const want = on ? clamp(heat, 1, 5) : 1, d = want - this.level;
    this.level += clamp(d, -dt * 0.9, dt * 0.55);
    this.city += ((city ? 1 : 0) - this.city) * (1 - Math.exp(-dt * 2));
    if (this.ribbonWas > 0 && Math.abs(this.aloft - this.aloftWas) > 0.08) { this.shown = this.level; this.ribbonWas = this.ribbon; this.aloftWas = this.aloft; return true; }      // (how high up: its light on you goes as the road comes near)
    if (this.ribbon !== this.ribbonWas && (Math.abs(this.ribbon - this.ribbonWas) > 0.03 || this.ribbon === 0 || this.ribbon === 1)) { this.ribbonWas = this.ribbon; this.shown = this.level; return true; }
    if (Math.abs(this.level - this.shown) < 0.03 && !(this.level === want && this.shown !== want)) return false;
    this.shown = this.level; return true;
  }
  /** (a run's start: no turn of the sky left over from the last one) */
  reset(heat = 1) { this.level = heat; }
  private at(a: THREE.Color[], out: THREE.Color) { const i = Math.min(4, Math.floor(this.shown)); return out.copy(a[i]).lerp(a[i + 1], this.shown - i); }
  private num(a: number[]) { const i = Math.min(4, Math.floor(this.shown)); return a[i] + (a[i + 1] - a[i]) * (this.shown - i); }

  // the Golden Ribbon's violet night, over whatever the heat has made of it
  private violet(e: MoodTarget, scene: THREE.Scene) {
    const h = this.aloftWas, r = this.ribbonWas, day = e.daylight, fog = scene.fog as THREE.Fog, n = r * (0.35 + 0.65 * day);
    fog.color.lerp(this.t.setRGB(0.035, 0.011, 0.062), r * 0.9); (scene.background as THREE.Color).copy(fog.color);
    // (by night the ribbon's own light is on the car: more of the sky's light, and warmer)
    e.sun.intensity *= 1 - 0.93 * n + 1.0 * r * h * (1 - day); e.sun.color.lerp(this.t.setRGB(1, 0.78, 0.5), r * 0.5);
    e.hemi.intensity *= 1 + r * (1.7 * h * (1 - day) - 0.74 * day); e.hemi.color.lerp(this.t.setRGB(0.74, 0.42, 1), r * 0.8);
    (e.mountains.material as THREE.MeshBasicMaterial).color.lerp(fog.color, 0.8 * r); (e.clouds.material as THREE.MeshBasicMaterial).color.multiplyScalar(1 - 0.7 * r);
    // (the Ultra day's own far ranges, FilmHills: their light is set anew each time, like the rest)
    const far = e.mountains.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | undefined, f = far?.material.uniforms;
    if (f?.uSunL) { const d = 1 - 0.95 * n; for (const c of [f.uSunL, f.uSkyL, f.uGroundL]) c.value.multiplyScalar(d); f.uHaze.value.lerp(fog.color, r); }
  }

  /** laid over what Environment has just set (the end of its apply) */
  over(e: MoodTarget, scene: THREE.Scene) {
    const m = this.mood; m.k = this.num(INTO) * (1 - 0.45 * this.city);
    if (m.k <= 0.001) { m.k = 0; m.dark = 1; m.high.setRGB(1, 1, 1); m.cloud.setRGB(1, 1, 1); if (this.ribbonWas > 0) this.violet(e, scene); return; }
    const day = e.daylight, k = m.k, sky = 1 - (1 - this.num(SKY)) * (1 - 0.45 * this.city), road = this.num(ROAD), fog = scene.fog as THREE.Fog;
    // the haze: tinted by day at the sky's lower light, a glow of its own by night
    const tint = this.at(DAY, this.t); this.c.copy(fog.color);
    const lum = 0.2126 * this.c.r + 0.7152 * this.c.g + 0.0722 * this.c.b;
    this.c.setRGB(lum * tint.r, lum * tint.g, lum * tint.b).multiplyScalar(0.35 + 0.65 * sky);
    fog.color.lerp(this.c, k * day);
    fog.color.lerp(this.at(NIGHT, this.c), k * (1 - day));
    (scene.background as THREE.Color).copy(fog.color);
    const u = (e.sky.material as THREE.ShaderMaterial).uniforms;
    u.skyGain.value *= sky; u.skySat.value *= 1 - 0.55 * k * day;
    // low down it burns: by day too, once it is dark enough to see it
    const low = this.c.copy(fog.color).multiplyScalar(0.9 * k * (1 - day) + 0.75 * Math.max(0, k - 0.4) * day);
    const g = u.skyGlow.value as THREE.Color; g.r = Math.max(g.r, low.r); g.g = Math.max(g.g, low.g); g.b = Math.max(g.b, low.b);
    this.at(HIGH, m.high).lerp(this.at(HIGHN, HN), 1 - day); m.dark = sky;
    m.high.b *= 1 - 0.5 * this.city * (1 - day); m.k = k * (0.3 + 0.7 * day);              // (Anaheim's night is blue already; and by night the ember keeps low, the bands over it dark)
    // the clouds are lit from under: ember on their bases, less of the day on their tops
    m.cloud.setRGB(1, 1 - 0.34 * k, 1 - 0.44 * k).multiplyScalar(0.4 + 0.6 * sky);
    (e.clouds.material as THREE.MeshBasicMaterial).color.multiply(m.cloud);
    (e.mountains.material as THREE.MeshBasicMaterial).color.lerp(fog.color, 0.35 * k).multiplyScalar(1 - 0.3 * k);
    // the light on the road: warmer and a little lower; never dark
    e.sun.color.lerp(this.t.setRGB(1, 0.7, 0.46), 0.4 * k * day); e.sun.intensity *= road - 0.06 * k * day;
    e.hemi.color.lerp(this.t.setRGB(0.92, 0.72, 0.72), 0.3 * k * day); e.hemi.intensity *= road;
    if (this.ribbonWas > 0) this.violet(e, scene);
  }
}
