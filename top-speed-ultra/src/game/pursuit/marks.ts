// What the crazier Pursuit puts on the road to be seen: the ground show (show/ground.ts: the units' gear and light bars,
// strips and flares, the nitro, sparks, smoke), and the searchlight's circle, still a plain shape here.
// Nothing allocated while driving.

import * as THREE from 'three';
import { ORIGIN } from '../world/Path';
import type { PlayerView } from '../traffic/Traffic';
import type { Chase } from './Chase';
import { GroundShow, type GroundCtx } from './show/ground';

const AT = { x: 0, y: 0, z: 0, h: 0 };

export class ChaseMarks {
  readonly group = new THREE.Group();
  readonly ground = new GroundShow();
  private light: THREE.Mesh;
  private lift = 0;

  constructor() {
    const mat = (color: number, o: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ color, toneMapped: false, fog: false, ...o });
    const disc = new THREE.CircleGeometry(1, 40); disc.rotateX(-Math.PI / 2);
    this.light = new THREE.Mesh(disc, mat(0xdfe9ff, { transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    this.light.name = 'chase-light'; this.light.userData.retroSkip = true; this.light.frustumCulled = false; this.light.visible = false; this.light.renderOrder = 2;
    this.group.add(this.light, this.ground.group); this.group.name = 'chase-marks'; this.group.visible = false;
  }

  /** once a frame. `show`: a Pursuit on screen */
  frame(X: Chase, v: PlayerView, show: boolean, ctx: GroundCtx) {
    this.ground.frame(X, v, show, ctx);
    this.group.visible = show || this.ground.lit > 0;      // (after a run the units still on the road keep their lights)
    if (!show) { this.light.visible = false; return; }
    this.lift = v.y - v.altitude - v.path.at(v.s, v.d, AT).y;
    const L = X.light; this.light.visible = L.state !== 'off';
    if (this.light.visible) {
      v.path.at(v.s + L.ds, L.d, AT);
      this.light.position.set(AT.x - ORIGIN.x, AT.y + this.lift + 0.06, AT.z - ORIGIN.z); this.light.scale.set(L.r, 1, L.r);
    }
  }
}
