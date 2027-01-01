// Two world draws at most. The bag badge uses this frame’s camera, so it stays
// readable in daylight and at distance without another WebGL pass.
import * as THREE from 'three';
import { ownTexture } from './render/own-pixels';
import { ORIGIN } from './world/Path';
import { discGeometry, glowTexture, GLOW_FOOT, PICKUP_COLOR } from './pickups';
import { clamp } from './util';

export const TAG_GOLD = PICKUP_COLOR.clear;   // the bag's gold (the same as Clear Path's tokens)
export const TAG_BLUE = '#5aa9ff';

function cashTexture() {
  const S = 128, t = ownTexture(S, S, (x) => {
    const edge = x.createLinearGradient(12, 15, 101, 124);
    for (const [stop, colour] of [[0, '#944909'], [.21, '#ffd24b'], [.52, '#fff4ab'], [.67, TAG_GOLD], [1, '#b85b04']] as const)
      edge.addColorStop(stop, colour);
    x.translate(S / 2, S / 2);
    x.scale(1, -1);
    const face = (radius: number, fill: string | CanvasGradient) => {
      x.beginPath(); x.arc(0, 0, radius, 0, 2 * Math.PI); x.fillStyle = fill; x.fill();
    };
    x.fillStyle = edge; x.fillRect(-64, -64, S, S);
    face(59, '#7b3a00'); face(57, edge);
    x.fillStyle = '#97410b';
    for (let i = 0; i < 32; i++) { x.rotate(Math.PI / 16); x.fillRect(-1.25, -55, 2.5, 5); }
    face(48, '#fff0ae'); face(45, '#3a230a'); face(42, '#111723');
    x.font = '900 76px system-ui, sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#b85900'; x.fillText('$', 0, 5);
    x.fillStyle = '#fff4ae'; x.fillText('$', 0, 2);
  });
  t.colorSpace = THREE.SRGBColorSpace; t.flipY = false;
  return t;
}

export class TagMarks {
  readonly group = new THREE.Group();
  private readonly disc: THREE.Mesh;
  private readonly point = new THREE.Vector3();
  private readonly badge = { x: 0, y: 0, edge: 0, shown: false };
  private notify?: (p: typeof this.badge) => void;

  follow(show: (p: typeof this.badge) => void) {
    this.notify = show;
    show(this.badge);
    return () => { if (this.notify === show) this.notify = undefined; };
  }

  private project(cam: THREE.Camera, at: { x: number; y: number; z: number } | null, height: number) {
    const b = this.badge;
    b.shown = !!at;
    if (at) {
      const p = this.point.set(at.x - ORIGIN.x, at.y + height, at.z - ORIGIN.z).applyMatrix4(cam.matrixWorldInverse);
      const behind = p.z >= -0.05;
      if (!behind) p.applyMatrix4(cam.projectionMatrix);
      // At six o'clock keep the last turn direction instead of flicking across the screen.
      b.edge = behind || Math.abs(p.x) > 1 ? (behind && Math.abs(p.x) < 1 + p.z * .28 && b.edge ? b.edge : p.x < 0 ? -1 : 1) : 0;
      b.x = ((b.edge || p.x) + 1) * 50;
      b.y = b.edge ? 33 : (1 - p.y) * 50;
    }
    this.notify?.(b);
  }
  private readonly stash: THREE.Mesh;
  private readonly stashMat: THREE.MeshBasicMaterial;
  private readonly face = new THREE.Quaternion();
  private readonly eye = new THREE.Vector3();
  private t = 0;
  constructor() {
    const quad = new THREE.PlaneGeometry(1, 1); quad.translate(0, 0.5 - GLOW_FOOT, 0);
    const glow = glowTexture();
    const mk = (color: string) => new THREE.MeshBasicMaterial({ map: glow, color: new THREE.Color(color), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, toneMapped: false });
    this.stashMat = mk(TAG_GOLD);
    this.stash = new THREE.Mesh(quad, this.stashMat);
    this.disc = new THREE.Mesh(discGeometry(0.9, 0.12, 24), new THREE.MeshBasicMaterial({ map: cashTexture(), toneMapped: false, fog: false }));
    for (const m of [this.disc, this.stash]) { m.userData.retroSkip = true; m.visible = false; m.frustumCulled = false; }
    this.disc.name = 'tag-drop';
    this.stash.name = 'tag-stash';
    this.stash.renderOrder = 3;
    this.group.add(this.disc, this.stash);
    this.group.name = 'tag-marks';
  }

  /** each frame: the rival's roof (null: none on the street); the drop (null: none); `night` 0..1 */
  frame(cam: THREE.Camera, dt: number, rival: { x: number; y: number; z: number } | null,
        drop: { x: number; y: number; z: number } | null, night: number, stash: { x: number; y: number; z: number } | null = null,
        /** `drop` is the loose bag (splashView.ts draws the bag itself: no disc) */
        loose = false) {
    this.t += dt;
    cam.getWorldPosition(this.eye); cam.getWorldQuaternion(this.face);
    const lift = 0.7 + 0.3 * clamp(night, 0, 1);
    this.project(cam, loose ? drop : rival, loose ? 1.12 : 1.95);
    this.disc.visible = !!drop && !loose;
    if (drop && !loose) {
      const x = drop.x - ORIGIN.x, z = drop.z - ORIGIN.z;
      this.disc.position.set(x, drop.y + 1.3 + Math.sin(this.t * 2.2) * 0.1, z);
      // Shrink into the pickup as it passes under the bonnet. A missed drop can
      // cross the camera too, in particular just after the roles have changed.
      const d = this.eye.distanceTo(this.disc.position);
      this.disc.visible = d > 3;
      this.disc.scale.setScalar((1.2 + .75 * clamp((d - 12) / 60, 0, 1)) * clamp((d - 3) / 12, 0, 1));
      this.disc.rotation.y = Math.atan2(this.eye.x - x, this.eye.z - z) + Math.sin(this.t * 1.7) * 0.35;
    }
    // the stash: a beam three storeys tall over the yard, seen over the fence and the Shed from the streets round it
    this.stash.visible = !!stash;
    if (stash) {
      this.stash.position.set(stash.x - ORIGIN.x, stash.y, stash.z - ORIGIN.z);
      this.stash.quaternion.copy(this.face); this.stash.scale.set(5, 30, 1);
      this.stashMat.opacity = lift * (0.8 + 0.2 * Math.sin(this.t * 3));
    }
  }
  hide() { this.disc.visible = this.stash.visible = this.badge.shown = false; this.notify?.(this.badge); }
}