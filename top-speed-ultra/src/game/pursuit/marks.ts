// What the crazier Pursuit puts on the road to be seen: the ground show (show/ground.ts: the units' gear and light bars,
// strips and flares, the nitro, sparks, smoke). What is overhead, the searchlight's circle too, is the air show's
// (show/airShow.ts). Nothing allocated while driving.

import * as THREE from 'three';
import type { PlayerView } from '../traffic/Traffic';
import type { Chase } from './Chase';
import { GroundShow, type GroundCtx } from './show/ground';

export class ChaseMarks {
  readonly group = new THREE.Group();
  readonly ground = new GroundShow();

  constructor() { this.group.add(this.ground.group); this.group.name = 'chase-marks'; this.group.visible = false; }

  /** once a frame. `show`: a Pursuit on screen */
  frame(X: Chase, v: PlayerView, show: boolean, ctx: GroundCtx) {
    this.ground.frame(X, v, show, ctx);
    this.group.visible = show || this.ground.lit > 0;      // (after a run the units still on the road keep their lights)
  }
}
