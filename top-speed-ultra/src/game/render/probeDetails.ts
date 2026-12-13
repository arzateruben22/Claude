// The Ultra probe sees the nearest traffic and trees without drawing a freeway's worth of geometry
// six times. A snapshot per cycle keeps moving cars in the same place across the cube's seams.
import * as THREE from 'three';
import { mats } from '../road/props';
import type { Traffic } from '../traffic/Traffic';

const RANGE = 140;
const ROOF = new THREE.Color(0x344354), PALM = new THREE.Color(0x456333), OAK = new THREE.Color(0x597b43);

export class ProbeDetails {
  readonly group = new THREE.Group();
  private readonly mat = new THREE.MeshBasicMaterial();
  private readonly cars = new THREE.InstancedMesh(new THREE.BoxGeometry(), this.mat, 128);
  private readonly crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1), this.mat, 96);
  private readonly base = new THREE.Matrix4();
  private readonly part = new THREE.Matrix4();
  private readonly counts: number[] = [];
  private readonly paint = new THREE.Color();

  constructor() {
    this.group.name = 'probe-details';
    for (const m of [this.cars, this.crowns]) {
      m.frustumCulled = false;
      m.count = 0;
      this.group.add(m);
    }
  }

  private add(mesh: THREE.InstancedMesh, colour: THREE.Color, y: number, w: number, h: number, l: number) {
    const m = this.part.makeScale(w, h, l).setPosition(0, y, 0).premultiply(this.base);
    mesh.setMatrixAt(mesh.count, m);
    mesh.setColorAt(mesh.count++, colour);
  }

  update(at: THREE.Vector3, traffic: Traffic, hidden: THREE.Object3D[], day: number, leadSeconds: number) {
    const { cars, crowns, base } = this, e = base.elements;
    cars.count = crowns.count = 0;
    this.mat.color.setScalar(0.055 + 0.88 * day);
    this.counts.length = traffic.classes.length;
    this.counts.fill(0);
    for (const c of traffic.renderOrder) {
      if (cars.count >= cars.instanceMatrix.count) break;
      const k = c.cls, i = this.counts[k]++, im = traffic.bodyInstances(k);
      if (i >= im.count) continue;
      im.getMatrixAt(i, base);
      if (!e[5]) continue;
      // The probe looks ahead. Advance each car to the same instant along its own
      // forward axis (-Z), including grade and oncoming traffic. Bound extrapolation
      // to the probe's own ten metres. A flush or a parked camera uses the actual pose.
      const advance = Math.min(10, c.v * leadSeconds);
      e[12] -= e[8] * advance; e[13] -= e[9] * advance; e[14] -= e[10] * advance;
      const { wid, height, len } = traffic.classes[k];
      const d = (e[12] - at.x) ** 2 + (e[14] - at.z) ** 2;
      // A car crossing the predicted centre would cover a whole face from inside.
      if (d > RANGE ** 2 || d < (len * 0.55) ** 2) continue;
      im.getColorAt(i, this.paint);
      const tall = height > 2.5;
      this.add(cars, this.paint, height * (tall ? 0.53 : 0.36), wid, height * (tall ? 0.94 : 0.59), len);
      this.add(cars, ROOF, height * 0.81, wid * 0.88, height * 0.36, len * 0.62);
    }
    // Only replace batches that exceeded the probe budget. Smaller batches, including trunks,
    // already render as real geometry. The palm matrices start at the crown, oaks at the foot.
    const palm = mats.frond(), oak = mats.foliage();
    for (const obj of hidden) {
      const im = obj as THREE.InstancedMesh;
      if (!im.isInstancedMesh || (im.material !== oak && im.material !== palm)) continue;
      const tile = im.parent!.position;
      for (let i = 0; i < im.count && crowns.count < crowns.instanceMatrix.count; i++) {
        im.getMatrixAt(i, base);
        e[12] += tile.x; e[14] += tile.z;
        if ((e[12] - at.x) ** 2 + (e[14] - at.z) ** 2 > RANGE ** 2) continue;
        if (im.material === palm) this.add(crowns, PALM, 0, 3.1, 1.4, 3.1);
        else this.add(crowns, OAK, 5.4, 3.1, 2.85, 3.1);
      }
    }
    for (const m of [cars, crowns]) {
      m.visible = m.count > 0;
      if (m.visible) { m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; }
    }
  }

  dispose() {
    for (const m of [this.cars, this.crowns]) { m.dispose(); m.geometry.dispose(); }
    this.mat.dispose();
  }
}
