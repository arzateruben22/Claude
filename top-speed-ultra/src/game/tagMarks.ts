// Cops & Robbers' two marks in the world (owner-refs/briefs/cops-and-robbers-2026-12-21.md, "HUD and pop-ups"): a roof
// beacon over the rival car (gold while it holds the bag, blue while it is the Cop), so you can pick it out of the
// traffic at a glance, and the cash drop (a gold "$" disc with Pursuit's pickup glow and beam over it).
//
// The stash (the brief's step 7): a tall gold beam over Diamond Boulevard's yard while the Robber can take it.
//
// Cost (phone budget: at most 4 extra draw calls, no texture over 128 px): four draw calls (the beacon's glow, the
// drop's disc, the drop's glow, the stash's beam), no shadows, one 128 px "$" texture; the glow texture is the one Pursuit's pickups made
// (pickups.ts glowTexture, shared). Both are see-through additive meshes, not sprites, for the same reason as the pickups
// (Ultra's AO normal pass).
import * as THREE from 'three';
import { ownedTexture } from './render/own-pixels';
import { ORIGIN } from './world/Path';
import { discGeometry, glowTexture, GLOW_FOOT, PICKUP_COLOR } from './pickups';
import { clamp } from './util';

export const TAG_GOLD = PICKUP_COLOR.clear;   // the bag's gold (the same as Clear Path's tokens)
export const TAG_BLUE = '#5aa9ff';

function cashTexture() {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d')!;
  x.fillStyle = TAG_GOLD; x.fillRect(0, 0, S, S);
  x.beginPath(); x.arc(S / 2, S / 2, S * 0.4, 0, Math.PI * 2); x.fillStyle = '#0b0f1a'; x.fill();
  x.save(); x.translate(S / 2, S / 2); x.scale(1, -1);   // (the texture's v runs up)
  x.fillStyle = '#ffffff'; x.font = `800 ${Math.round(S * 0.52)}px system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('$', 0, S * 0.03);
  x.restore();
  const t = ownedTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.flipY = false;
  return t;
}

export class TagMarks {
  readonly group = new THREE.Group();
  private readonly beacon: THREE.Mesh;
  private readonly disc: THREE.Mesh;
  private readonly glow: THREE.Mesh;
  private readonly beaconMat: THREE.MeshBasicMaterial;
  private readonly glowMat: THREE.MeshBasicMaterial;
  private readonly stash: THREE.Mesh;
  private readonly stashMat: THREE.MeshBasicMaterial;
  private readonly face = new THREE.Quaternion();
  private readonly eye = new THREE.Vector3();
  private t = 0;
  constructor() {
    const quad = new THREE.PlaneGeometry(1, 1); quad.translate(0, 0.5 - GLOW_FOOT, 0);
    const glow = glowTexture();
    const mk = (color: string) => new THREE.MeshBasicMaterial({ map: glow, color: new THREE.Color(color), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, toneMapped: false });
    this.beaconMat = mk(TAG_GOLD); this.glowMat = mk(TAG_GOLD); this.stashMat = mk(TAG_GOLD);
    this.stash = new THREE.Mesh(quad, this.stashMat);
    this.beacon = new THREE.Mesh(quad, this.beaconMat);
    this.glow = new THREE.Mesh(quad, this.glowMat);
    this.disc = new THREE.Mesh(discGeometry(0.9, 0.12, 24), new THREE.MeshBasicMaterial({ map: cashTexture(), toneMapped: false, fog: false }));
    for (const m of [this.beacon, this.glow, this.disc, this.stash]) { m.userData.retroSkip = true; m.visible = false; m.frustumCulled = false; }
    this.beacon.name = 'tag-beacon'; this.glow.name = 'tag-drop-glow'; this.disc.name = 'tag-drop';
    this.stash.name = 'tag-stash';
    this.beacon.renderOrder = this.glow.renderOrder = this.stash.renderOrder = 3;
    this.group.add(this.beacon, this.disc, this.glow, this.stash);
    this.group.name = 'tag-marks';
  }

  /** each frame: the rival's roof (null: none on the street) and its role; the drop (null: none); `night` 0..1 */
  frame(cam: THREE.Camera, dt: number, rival: { x: number; y: number; z: number } | null, robber: boolean,
        drop: { x: number; y: number; z: number } | null, night: number, stash: { x: number; y: number; z: number } | null = null,
        /** `drop` is the loose bag (splashView.ts draws the bag itself: no disc); `near`: the rival is in reach of your paint */
        loose = false, near = false) {
    this.t += dt;
    cam.getWorldPosition(this.eye); cam.getWorldQuaternion(this.face);
    const lift = 0.7 + 0.3 * clamp(night, 0, 1);
    this.beacon.visible = !!rival;
    if (rival) {
      this.beaconMat.color.set(robber ? TAG_GOLD : TAG_BLUE);
      this.beaconMat.opacity = near ? 0.6 + 0.4 * clamp(night, 0, 1) : lift * (0.72 + 0.13 * Math.sin(this.t * 6));
      this.beacon.position.set(rival.x - ORIGIN.x, rival.y + 1.9, rival.z - ORIGIN.z);
      this.beacon.quaternion.copy(this.face);
      this.beacon.scale.set(near ? 3.6 : 2.6, near ? 14.4 : 10.4, 1);   // (in reach: the roof light swells)
    }
    const on = !!drop;
    this.glow.visible = on; this.disc.visible = on && !loose;
    if (drop) {
      const x = drop.x - ORIGIN.x, z = drop.z - ORIGIN.z, y = drop.y + 1.3 + Math.sin(this.t * 2.2) * 0.1;
      this.disc.position.set(x, y, z); this.glow.position.set(x, y, z);
      this.disc.rotation.y = Math.atan2(this.eye.x - x, this.eye.z - z) + Math.sin(this.t * 1.7) * 0.35;
      this.glow.quaternion.copy(this.face); this.glow.scale.set(4.4, 17.6, 1);
      this.glowMat.opacity = lift;
    }
    // the stash: a beam three storeys tall over the yard, seen over the fence and the Shed from the streets round it
    this.stash.visible = !!stash;
    if (stash) {
      this.stash.position.set(stash.x - ORIGIN.x, stash.y, stash.z - ORIGIN.z);
      this.stash.quaternion.copy(this.face); this.stash.scale.set(5, 30, 1);
      this.stashMat.opacity = lift * (0.8 + 0.2 * Math.sin(this.t * 3));
    }
  }
  hide() { this.beacon.visible = this.disc.visible = this.glow.visible = this.stash.visible = false; }
}
