// The drive's neon skyline over a venue's lot, on foot (owner, 2026-12-23: the lot is to read as the same world as the
// streets). Getting out used to turn the whole city off: the towers and the far ring stood behind the lot until the door
// opened, then the sky was empty. This is the district's own Skyline (two small meshes, no texture) at the same game
// metres, with the same haze and sky glow, so the two views of a lot stand under one city.
import * as THREE from 'three';
import { Skyline, TOWERS } from '../../game/anaheim/Skyline';
import type { Environment } from '../../game/env/Environment';

/** the district's own night (Game.ts reads these too): its haze and the two ends of its sky */
export const CITY_HAZE = new THREE.Color(0x182b50), SKY_DAY = new THREE.Color(0x2f6fc0), SKY_NIGHT = new THREE.Color(0x04060e);
const { smoothstep } = THREE.MathUtils;

export class NightCity {
  readonly sky = new Skyline();
  readonly group = this.sky.group;
  /** `far`: how far the drive was drawing when you parked (its camera's far plane), so no tower comes or goes at the step */
  constructor(at: [number, number], reduced: boolean, private far?: number) {
    this.group.matrix.makeTranslation(at[0], 0, at[1]); this.group.matrixWorldNeedsUpdate = true;
    // (on foot the blocks under the towers are not drawn: each tower stands on the ground; the sky bridges, after them in the same mesh, stay up)
    const g = this.sky.towers.geometry, p = g.getAttribute('aPlace') as THREE.InstancedBufferAttribute, s = g.getAttribute('aSize') as THREE.InstancedBufferAttribute;
    for (let i = 0; i < TOWERS.length; i++) { s.setZ(i, s.getZ(i) + p.getY(i)); p.setY(i, 0); }
    this.sky.look.motion.value = reduced ? 0 : 1;
  }
  dispose() { for (const m of [this.sky.towers, this.sky.ring]) { m.geometry.dispose(); m.material.dispose(); } }
  /** the sky's own light for this daylight: when the clock is set */
  light(env: Environment) {
    const city = 1 - smoothstep(env.daylight, 0.87, 1);
    env.town = 1; env.cityGlow(CITY_HAZE, 0.9 * city);
  }
  still(on: boolean) { this.sky.look.motion.value = on ? 0 : 1; }
  /** each frame, after the camera is placed */
  update(env: Environment, scene: THREE.Scene, camera: THREE.PerspectiveCamera, seconds: number, retro: boolean) {
    const L = this.sky.look, fog = scene.fog as THREE.Fog, k = env.daylight;
    L.dusk.value = 1 - smoothstep(k, 0.87, 1); L.night.value = 1 - k; L.clock.value = seconds; L.retro.value = retro ? 1 : 0;
    L.haze.value.copy(fog.color); // (the drive's own fog in the district, its nearer night air too: Game.ts, "neon pass 4")
    const near = Math.min(env.openNear, 115);
    L.fog.value.set(THREE.MathUtils.lerp(near, Math.min(near, 38), L.dusk.value * smoothstep(1 - k, 0.3, 0.8)), Math.min(env.openFar, 320));
    L.sun.value.copy(env.sunDir); L.sunColor.value.copy(env.sun.color).multiplyScalar(Math.min(1.4, env.sun.intensity / 3.1) * k);
    L.zenith.value.copy(SKY_NIGHT).lerp(SKY_DAY, k);
    camera.updateMatrixWorld();
    this.sky.update(camera, this.group.matrix, this.far);
  }
}
