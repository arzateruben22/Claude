// The Ultra probe sees the nearest traffic and trees without drawing a freeway's worth of geometry
// six times. A snapshot per cycle keeps moving cars in the same place across the cube's seams.
import * as THREE from 'three';
import { TRAFFIC_SPECS, type TrafficKind } from '../../preview/traffic';
import { mats } from '../road/props';
import type { Traffic } from '../traffic/Traffic';
import { PROBE_NEAR } from './probe';

const RANGE = 140;
const GLASS = new THREE.Color(0x344354), BOX = new THREE.Color(0.82, 0.83, 0.82);
const PALM = new THREE.Color(0x527839), OAK = new THREE.Color(0x729048);

// A few pixels across on a cube face. Bake shade under the beltline and the crown
// once, in bytes, in place of the normal and UV streams the unlit material never uses.
function shaded(g: THREE.BufferGeometry, tree = false) {
  const p = g.attributes.position, shade = new THREE.BufferAttribute(new Uint8Array(p.count * 3), 3, true);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // Uneven lobes turn with each tree's own instance. Keep the trunk attachment fixed.
    if (tree) p.setXYZ(i, x * (1 - 0.22 * z), y * (1 + 0.16 * x), z * (1 + 0.2 * y));
    const light = tree ? 0.65 + 0.4 * y : 0.75 + 0.5 * y;
    shade.setXYZ(i, light, light, light);
  }
  return g.deleteAttribute('normal').deleteAttribute('uv').setAttribute('color', shade);
}

export class ProbeDetails {
  readonly group = new THREE.Group();
  private readonly mat = new THREE.MeshBasicMaterial({ vertexColors: true });
  private readonly cars = new THREE.InstancedMesh(shaded(new THREE.BoxGeometry()), this.mat, 128);
  private readonly crowns = new THREE.InstancedMesh(shaded(new THREE.IcosahedronGeometry(1), true), this.mat, 96);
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

  private add(mesh: THREE.InstancedMesh, colour: THREE.Color, y: number, w: number, h: number, l: number, z = 0) {
    const m = this.part.makeScale(w, h, l).setPosition(0, y, z).premultiply(this.base);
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
      const { id, wid, height, len } = traffic.classes[k];
      const dx = at.x - e[12], dy = at.y - e[13], dz = at.z - e[14];
      if (dx * dx + dz * dz > RANGE ** 2) continue;
      // Test the centre in the car's frame, with the cube camera's near plane as
      // clearance. A length-based circle also erased a semi in the next lane.
      if (Math.abs(dx * e[0] + dy * e[1] + dz * e[2]) < wid / 2 + PROBE_NEAR &&
          Math.abs(dx * e[8] + dy * e[9] + dz * e[10]) < len / 2 + PROBE_NEAR &&
          Math.abs(dx * e[4] + dy * e[5] + dz * e[6] - height / 2) < height / 2 + PROBE_NEAR) continue;
      im.getColorAt(i, this.paint);
      // Two boxes per vehicle. Use the model's actual window or cargo stations
      // so the reflected pickup has a bed and the tractor leads its trailer.
      const kind = id === 'sports' ? 'coupe' : id === 'truck' ? 'boxTruck' : id as TrafficKind;
      const s = TRAFFIC_SPECS[kind] ?? TRAFFIC_SPECS.sedan;
      if (s.rig || s.box) {
        const [front, rear] = s.rig?.trailer ?? s.box!;
        const floor = s.rig?.trailerY[0] ?? s.sill + 0.15;
        this.add(cars, this.paint, (s.roof + s.sill) / 2, wid, s.roof - s.sill, front + len / 2, (front - len / 2) / 2);
        this.add(cars, BOX, (height + floor) / 2, wid, height - floor, rear - front, (rear + front) / 2);
      } else {
        const van = id === 'van';
        this.add(cars, this.paint, (s.belt + s.sill) / 2, wid, s.belt - s.sill, len);
        this.add(cars, van ? this.paint : GLASS, (height + s.belt) / 2, wid * (van ? 0.98 : 0.88),
          height - s.belt, s.bl1 - s.ws0, (s.bl1 + s.ws0) / 2);
      }
    }
    // Only replace batches that exceeded the probe budget. Smaller batches, including trunks,
    // already render as real geometry. The palm matrices start at the crown, oaks at the foot.
    // (High's and Ultra's leaf cards share one material with the bushes, so Terrain names their crowns: userData.crown)
    const palm = mats.frond(), oak = mats.foliage();
    for (const obj of hidden) {
      const im = obj as THREE.InstancedMesh;
      const crown = im.userData.crown ?? (im.material === palm ? 'palm' : im.material === oak ? 'oak' : null);
      if (!im.isInstancedMesh || !crown) continue;
      const tile = im.parent!, terrain = tile.parent;
      if (!tile.visible || terrain?.visible === false) continue;
      // Tiles carry the floating origin. The terrain root carries the ramp's lift.
      const lift = tile.position.y + (terrain?.position.y ?? 0), matrices = im.instanceMatrix.array;
      for (let i = 0; i < im.count && crowns.count < crowns.instanceMatrix.count; i++) {
        // Most of a 480 m tile is outside the cube's detail range. Read only XZ first.
        const x = matrices[16 * i + 12] + tile.position.x, z = matrices[16 * i + 14] + tile.position.z;
        if ((x - at.x) ** 2 + (z - at.z) ** 2 > RANGE ** 2) continue;
        im.getMatrixAt(i, base);
        e[12] = x; e[13] += lift; e[14] = z;
        if (crown === 'palm') this.add(crowns, PALM, 0, 3.1, 1.4, 3.1);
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
