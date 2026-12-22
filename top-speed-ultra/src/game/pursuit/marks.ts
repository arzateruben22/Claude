// PLACEHOLDERS (2026-12-21): the crazier Pursuit's things that must be seen to be played with, as plain shapes until their
// pictures are made: spike strips and their red flares, the nitro canister with its glow, the searchlight's circle on the
// road. Units wear the traffic's own bodies; the helicopter and the jets are heard and felt, not yet drawn.
// Four draw calls at most, unlit, no texture. Nothing allocated while driving.

import * as THREE from 'three';
import { LANE_W, ORIGIN, type Path } from '../world/Path';
import type { PlayerView } from '../traffic/Traffic';
import { CHASE } from './table';
import type { Chase } from './Chase';

const STRIPS = 24, FLARES = 60, CANS = 10;
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const AT = { x: 0, y: 0, z: 0, h: 0 };

export class ChaseMarks {
  readonly group = new THREE.Group();
  private strip: THREE.InstancedMesh; private flare: THREE.InstancedMesh; private can: THREE.InstancedMesh; private light: THREE.Mesh;
  private ns = 0; private nf = 0; private lift = 0;

  constructor() {
    const box = new THREE.BoxGeometry(1, 1, 1);
    const mat = (color: number, o: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ color, toneMapped: false, fog: false, ...o });
    const inst = (g: THREE.BufferGeometry, m: THREE.Material, n: number, name: string) => {
      const x = new THREE.InstancedMesh(g, m, n); x.count = 0; x.visible = false; x.frustumCulled = false; x.name = name; x.userData.retroSkip = true;
      x.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(x); return x;
    };
    this.strip = inst(box, mat(0xb9c4d2), STRIPS, 'chase-strip');
    this.flare = inst(box, mat(0xff3a22), FLARES, 'chase-flare');
    this.can = inst(new THREE.CylinderGeometry(0.42, 0.42, 1.3, 10), mat(0x38b6ff), CANS, 'chase-nitro');
    const disc = new THREE.CircleGeometry(1, 40); disc.rotateX(-Math.PI / 2);
    this.light = new THREE.Mesh(disc, mat(0xdfe9ff, { transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    this.light.name = 'chase-light'; this.light.userData.retroSkip = true; this.light.frustumCulled = false; this.light.visible = false; this.light.renderOrder = 2;
    this.group.add(this.light); this.group.name = 'chase-marks'; this.group.visible = false;
  }

  private put(m: THREE.InstancedMesh, i: number, p: Path, s: number, d: number, up: number, w: number, h: number, l: number) {
    p.at(s, d, AT); P.set(AT.x - ORIGIN.x, AT.y + this.lift + up, AT.z - ORIGIN.z); Q.setFromAxisAngle(UP, AT.h); S.set(w, h, l);
    m.setMatrixAt(i, M.compose(P, Q, S));
  }
  private row(p: Path, s: number, a: number, b: number) {
    if (this.ns >= STRIPS || b - a < 0.3) return;
    this.put(this.strip, this.ns++, p, s, (a + b) / 2, 0.04, b - a - 0.15, 0.06, CHASE.spikes.deep);
    // flares lead up to it down the middle of each closed lane, 9 m apart
    for (let k = 1; k <= CHASE.spikes.flares && this.nf < FLARES; k++) this.put(this.flare, this.nf++, p, Math.max(1, s - 4 - k * 9), (a + b) / 2, 0.12, 0.16, 0.2, 0.5);
  }

  /** once a frame. `show`: a Pursuit on screen */
  frame(X: Chase, v: PlayerView, show: boolean) {
    this.group.visible = show; if (!show) return;
    this.ns = this.nf = 0; let nc = 0;
    this.lift = v.y - v.altitude - v.path.at(v.s, v.d, AT).y;
    for (const k of X.strips.list) {
      if (!k.live || !k.path) continue; const p = k.path;
      if (k.left) this.row(p, k.s, p.paveL, p.edgeL);
      for (let i = 0; i < p.lanes; i++) if (k.mask & (1 << i)) this.row(p, k.s, p.edgeL + i * LANE_W, p.edgeL + (i + 1) * LANE_W);
      if (k.right) this.row(p, k.s, p.edgeR, p.paveR);
    }
    for (const c of X.cans.list) {
      if (!c.live || !c.path || c.gone >= 0 || nc + 2 > CANS) continue;
      this.put(this.can, nc++, c.path, c.s, c.d, 1.05, 1, 1, 1);
      this.put(this.can, nc++, c.path, c.s, c.d, 5.6, 0.16, 6, 0.16);           // (a thin beam over it, to be seen from far off)
    }
    const set = (m: THREE.InstancedMesh, n: number) => { m.count = n; m.visible = n > 0; if (n) m.instanceMatrix.needsUpdate = true; };
    set(this.strip, this.ns); set(this.flare, this.nf); set(this.can, nc);
    const L = X.light; this.light.visible = L.state !== 'off';
    if (this.light.visible) {
      v.path.at(v.s + L.ds, L.d, AT);
      this.light.position.set(AT.x - ORIGIN.x, AT.y + this.lift + 0.06, AT.z - ORIGIN.z); this.light.scale.set(L.r, 1, L.r);
    }
  }
}
