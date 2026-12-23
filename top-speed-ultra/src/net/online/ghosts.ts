// Instantiated only by the Free Drive session test. Ghosts never enter the
// traffic or physics lists. The session has already sampled each pose at the
// render time, so another smoothing pass here would add a second delay.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { trafficParts } from '../../preview/traffic';
import { wheelGeometry } from '../../game/traffic/carModels';
import type { PeerPose } from './session';

const MAX_PEERS = 7; // Eight seats including the local driver.
type Tag = Pick<PeerPose, 'id' | 'label' | 'car' | 'character' | 'plate'>;
type Instances = THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;

export class GhostFleet {
  readonly group = new THREE.Group();
  readonly body: Instances;
  readonly tags: Tag[] = [];
  private readonly glass: Instances;
  private readonly trim: Instances;
  private readonly wheels: Instances;
  private readonly parts: Instances[] = [];
  private readonly axles: THREE.Vector3[];
  private readonly radius: number;
  private readonly axleScale: THREE.Vector3;
  private readonly spin = new Float32Array(MAX_PEERS);
  private readonly chassis = new THREE.Matrix4();
  private readonly wheel = new THREE.Matrix4();
  private readonly paint = new THREE.Color();

  constructor() {
    // Each factory makes fresh geometry. All seven instances share a single
    // phone coupe silhouette. The actual model id travels in the slot tag.
    const { paint, glass, trim, lamps, spec } = trafficParts('coupe', 'phone', { wheels: false });
    this.radius = spec.r;
    this.axleScale = new THREE.Vector3(1, spec.r, spec.r);
    this.axles = spec.axles.flatMap(z => [-spec.track, spec.track].map(x => new THREE.Vector3(x, spec.r, z)));
    const batch = (g: THREE.BufferGeometry, material: THREE.MeshStandardMaterialParameters, count = MAX_PEERS) => {
      const mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial(material), count);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      mesh.visible = mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      this.parts.push(mesh);
      this.group.add(mesh);
      return mesh;
    };
    this.body = batch(paint, { roughness: 0.32, metalness: 0.45 });
    this.body.userData.peers = this.tags;
    this.body.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PEERS * 3), 3);
    this.body.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.glass = batch(glass, { color: 0x0c1016, roughness: 0.06, metalness: 0.85 });
    this.trim = batch(mergeGeometries([trim, lamps]), { vertexColors: true, roughness: 0.55, metalness: 0.25 });
    this.wheels = batch(wheelGeometry(), { vertexColors: true, roughness: 0.6, metalness: 0.3 }, MAX_PEERS * 4);
  }

  update(peers: readonly PeerPose[], dt: number, origin: { x: number; z: number }) {
    const count = Math.min(MAX_PEERS, peers.length);
    for (let i = 0; i < count; i++) {
      const p = peers[i];
      const tag = this.tags[i];
      if (tag?.id !== p.id) this.spin[i] = 0;
      if (!tag || tag.id !== p.id || tag.car !== p.car || tag.character !== p.character || tag.plate !== p.plate) {
        this.tags[i] = { id: p.id, label: p.label, car: p.car, character: p.character, plate: p.plate };
      }
      this.chassis.makeRotationY(p.h + Math.PI).setPosition(p.x - origin.x, p.y, p.z - origin.z);
      this.body.setMatrixAt(i, this.chassis);
      this.glass.setMatrixAt(i, this.chassis);
      this.trim.setMatrixAt(i, this.chassis);
      this.body.setColorAt(i, this.paint.setHex(p.paint));
      this.spin[i] = (this.spin[i] + p.v * dt / this.radius) % (Math.PI * 2);
      for (let w = 0; w < 4; w++) {
        this.wheel.makeRotationX(-this.spin[i]).setPosition(this.axles[w]);
        this.wheel.scale(this.axleScale);
        this.wheels.setMatrixAt(i * 4 + w, this.wheel.premultiply(this.chassis));
      }
    }
    this.tags.length = count;
    for (const mesh of this.parts) {
      mesh.count = mesh === this.wheels ? 4 * count : count;
      mesh.visible = count > 0;
      if (count) mesh.instanceMatrix.needsUpdate = true;
    }
    if (count) this.body.instanceColor!.needsUpdate = true;
  }

  dispose() {
    this.group.removeFromParent();
    for (const mesh of this.parts) {
      mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.group.clear();
    this.tags.length = this.parts.length = 0;
  }
}
