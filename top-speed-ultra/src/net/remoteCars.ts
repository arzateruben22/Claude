// The other players in Free Drive (proximity chat step 1): their cars on the road, a name tag over each and a speech
// bubble for a few seconds when they type. Cheap by construction: at most 8 cars (RADII.maxNear), drawn as four
// InstancedMeshes (paint, glass, trim, wheels: four draw calls whatever the count, none when nobody is near), the
// traffic's own coupe body at its phone detail; the tags and bubbles are HTML over the canvas (no draw calls).
//
// Positions arrive about 4 times a second; between them each car is carried forward at its last speed and heading for up
// to 0.6 s (dead reckoning) and eased toward that, so it glides rather than jumps.

import * as THREE from 'three';
import { trafficParts } from '../preview/traffic';
import { wheelGeometry } from '../game/traffic/carModels';
import { ORIGIN } from '../game/world/Path';
import { carById } from '../game/cars';
import { RADII } from './proximity';

export interface Shown {
  id: string; handle: string; x: number; y: number; z: number; h: number; v: number; age: number;   // age: s since the position was sent
  sampled?: boolean; car?: string; paint?: number;
  d: number; bubble: string; talking: boolean; muted: boolean;
}

// a player's paint, from their session id: bright, far apart, never the traffic's whites, greys and blacks
const PAINT = [0x2f7bff, 0xff4fa3, 0x2fd4a0, 0xffb02e, 0x9d6bff, 0x18c4e8, 0xff6a3d, 0xb8e04a];
export const paintOf = (id: string) => { let h = 2166136261; for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); } return PAINT[(h >>> 0) % PAINT.length]; };

const MAX = RADII.maxNear;
const LEAD_S = 0.6;            // dead reckoning: carried forward at most this long past the last position

export class RemoteCars {
  readonly group = new THREE.Group();
  private body: THREE.InstancedMesh; private glass: THREE.InstancedMesh; private trim: THREE.InstancedMesh; private wheels: THREE.InstancedMesh;
  private wheelAt: [number, number, number][];
  private wheelR: number;
  private pose = new Map<string, { x: number; y: number; z: number; h: number; spin: number }>();
  private tags = new Map<string, { el: HTMLDivElement; name: HTMLElement; dist: HTMLElement; bub: HTMLElement; tx: string; text: string; cls: string }>();
  private m4 = new THREE.Matrix4(); private w4 = new THREE.Matrix4(); private q = new THREE.Quaternion(); private wq = new THREE.Quaternion();
  private p = new THREE.Vector3(); private v = new THREE.Vector3(); private one = new THREE.Vector3(1, 1, 1); private col = new THREE.Color();
  drawn = 0;                    // cars drawn in the last frame (the test hook reads it)
  tagsShown = 0;

  constructor(private layer: HTMLElement) {
    const parts = trafficParts('coupe', 'phone', { wheels: false }), S = parts.spec;
    const paint = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.32, metalness: 0.45 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x0c1016, metalness: 0.85, roughness: 0.06 });
    const trim = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 });
    const wheelM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.3 });
    const mk = (g: THREE.BufferGeometry, m: THREE.Material, n: number, shadow: boolean) => {
      const im = new THREE.InstancedMesh(g, m, n); im.count = 0; im.visible = false; im.frustumCulled = false;
      im.castShadow = shadow; im.receiveShadow = true; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(im); return im;
    };
    this.body = mk(parts.paint, paint, MAX, true);
    this.body.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    this.glass = mk(parts.glass, glass, MAX, false);
    this.trim = mk(parts.trim, trim, MAX, false);
    this.wheels = mk(wheelGeometry(), wheelM, MAX * 4, false);
    this.wheelAt = S.axles.flatMap((z) => [[-S.track, S.r, z], [S.track, S.r, z]] as [number, number, number][]).slice(0, 4);
    this.wheelR = S.r;
    this.group.name = 'chat-players';
  }

  /** every frame: the cars in `list` (nearest first, at most 8), their tags placed with this frame's camera over the
   * canvas's rectangle on the screen */
  update(list: readonly Shown[], dt: number, camera: THREE.Camera, canvas: DOMRect) {
    let n = 0;
    const keep = new Set<string>();
    const k = 1 - Math.exp(-dt * 8);
    for (const o of list) {
      if (n >= MAX) break;
      keep.add(o.id);
      const lead = o.sampled ? 0 : Math.min(LEAD_S, Math.max(0, o.age));
      const tx = o.x + Math.sin(o.h) * o.v * lead, tz = o.z + Math.cos(o.h) * o.v * lead;
      let s = this.pose.get(o.id);
      if (!s || Math.hypot(s.x - tx, s.z - tz) > 40) { s = { x: tx, y: o.y, z: tz, h: o.h, spin: 0 }; this.pose.set(o.id, s); }
      else if (o.sampled) { s.x = tx; s.y = o.y; s.z = tz; s.h = o.h; }
      else {
        s.x += (tx - s.x) * k; s.y += (o.y - s.y) * k; s.z += (tz - s.z) * k;
        let dh = o.h - s.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); s.h += dh * k;
      }
      s.spin += (o.v / this.wheelR) * dt;
      this.p.set(s.x - ORIGIN.x, s.y, s.z - ORIGIN.z);
      this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, s.h + Math.PI);   // (the model faces -z)
      this.m4.compose(this.p, this.q, this.one);
      this.body.setMatrixAt(n, this.m4); this.glass.setMatrixAt(n, this.m4); this.trim.setMatrixAt(n, this.m4);
      this.body.setColorAt(n, this.col.setHex(o.paint ?? paintOf(o.id)));
      this.wq.setFromAxisAngle(X_AXIS, -s.spin);
      for (let w = 0; w < 4; w++) {
        const [x, y, z] = this.wheelAt[w];
        this.w4.compose(V.set(x, y, z), this.wq, SC.set(1, this.wheelR, this.wheelR));
        this.wheels.setMatrixAt(n * 4 + w, this.w4.premultiply(this.m4));
      }
      this.tag(o, s, camera, canvas);
      n++;
    }
    for (const im of [this.body, this.glass, this.trim]) { im.count = n; im.visible = n > 0; im.instanceMatrix.needsUpdate = true; }
    this.wheels.count = n * 4; this.wheels.visible = n > 0; this.wheels.instanceMatrix.needsUpdate = true;
    if (this.body.instanceColor) this.body.instanceColor.needsUpdate = true;
    for (const id of [...this.pose.keys()]) if (!keep.has(id)) this.pose.delete(id);
    for (const [id, t] of this.tags) if (!keep.has(id)) { t.el.remove(); this.tags.delete(id); }
    this.drawn = n;
    let shown = 0; for (const t of this.tags.values()) if (t.tx !== 'hide') shown++;
    this.tagsShown = shown;
  }

  private tag(o: Shown, s: { x: number; y: number; z: number }, camera: THREE.Camera, r: DOMRect) {
    let t = this.tags.get(o.id);
    if (!t) {
      const el = document.createElement('div'); el.className = 'pc-tag'; el.dataset.id = o.id;
      if (o.car) el.dataset.car = o.car;
      const bub = document.createElement('p'); bub.className = 'pc-bubble'; bub.setAttribute('role', 'note');
      const name = document.createElement('b'); const dist = document.createElement('small');
      el.append(bub, name, dist); this.layer.appendChild(el);
      t = { el, name, dist, bub, tx: '', text: '', cls: '' }; this.tags.set(o.id, t);
    }
    const ft = Math.round((o.d * 3.281) / 10) * 10 + ' ft';
    // Shared phone mesh for all models, but each ghost carries its selected
    // paint and the catalog name corresponding to the validated car ID.
    const detail = o.car ? carById(o.car).name + ' · ' + ft : ft;
    if (t.name.textContent !== o.handle) t.name.textContent = o.handle;
    if (t.dist.textContent !== detail) t.dist.textContent = detail;
    if (t.text !== o.bubble) { t.text = o.bubble; t.bub.textContent = o.bubble; }
    const cls = 'pc-tag' + (o.bubble ? ' has-bubble' : '') + (o.talking && !o.muted ? ' talking' : '') + (o.muted ? ' muted' : '') + (o.d > 120 ? ' far' : '');
    if (cls !== t.cls) { t.cls = cls; t.el.className = cls; }
    this.v.set(s.x - ORIGIN.x, s.y + 1.75, s.z - ORIGIN.z).project(camera);
    let tx = 'hide';
    if (this.v.z < 1 && Math.abs(this.v.x) < 1.15 && Math.abs(this.v.y) < 1.15) {
      // (the layer is fixed to the viewport: the canvas's own rectangle places the tag)
      tx = `translate3d(${Math.round(r.left + ((this.v.x + 1) / 2) * r.width)}px, ${Math.round(r.top + ((1 - this.v.y) / 2) * r.height)}px, 0)`;
    }
    if (tx !== t.tx) {
      t.tx = tx;
      if (tx === 'hide') t.el.style.visibility = 'hidden';
      else { t.el.style.visibility = ''; t.el.style.transform = tx; }
    }
  }

  dispose() {
    for (const t of this.tags.values()) t.el.remove();
    this.tags.clear(); this.pose.clear();
    this.group.traverse((o) => {
      const m = o as THREE.InstancedMesh;
      if (m.isInstancedMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); }
    });
    this.group.removeFromParent();
  }
}
const X_AXIS = new THREE.Vector3(1, 0, 0), V = new THREE.Vector3(), SC = new THREE.Vector3();
