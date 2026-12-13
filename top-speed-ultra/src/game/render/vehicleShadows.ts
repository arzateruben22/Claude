// Ultra. One soft projected footprint per lit vehicle, including the player under a lamp.
// Use the render matrices (interpolation, rebase and grade included). A projected box is
// the hull of the tyre rectangle and its translated copy, bounded by three pairs of lines.
import * as THREE from 'three';
import { smoothstep } from '../util';
import type { Traffic } from '../traffic/Traffic';
import type { Environment } from '../env/Environment';
import type { Roads } from '../world/Roads';

const LIMIT = 128, FAR = 210;
export class VehicleShadows {
  private readonly shape = new THREE.InstancedBufferAttribute(new Float32Array(LIMIT * 4), 4);
  private readonly alpha = new THREE.InstancedBufferAttribute(new Float32Array(LIMIT), 1);
  private readonly base = new THREE.Matrix4();
  private readonly point = new THREE.Vector3();
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  constructor() {
    const g = new THREE.PlaneGeometry().rotateX(-Math.PI / 2);
    g.setAttribute('footprint', this.shape);
    g.setAttribute('coverage', this.alpha);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.MultiplyBlending,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -5,
      vertexShader: `
        attribute vec4 footprint;
        attribute float coverage;
        varying vec2 p, ext;
        varying vec3 cut;
        varying float level;
        void main() {
          vec2 shift = footprint.zw;
          ext = footprint.xy + 0.5 * abs(shift);
          vec2 n = vec2(-shift.y, shift.x) / max(length(shift), 0.001);
          cut = vec3(n, dot(abs(n), footprint.xy));
          p = position.xz * (2.0 * ext + 0.8);
          level = coverage;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p.x + 0.5 * shift.x, 0.035, p.y + 0.5 * shift.y, 1.0);
        }`,
      fragmentShader: `
        varying vec2 p, ext;
        varying vec3 cut;
        varying float level;
        void main() {
          vec2 edge = abs(p) - ext;
          float d = max(edge.x, edge.y);
          if (dot(cut.xy, cut.xy) > 0.5) d = max(d, abs(dot(cut.xy,p)) - cut.z);
          gl_FragColor = vec4(vec3(1.0 - level * (1.0 - smoothstep(-0.38, 0.38, d))), 1.0);
        }`,
    });
    this.mesh = new THREE.InstancedMesh(g, m, LIMIT);
    this.mesh.name = 'vehicle-shadows';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;     // cut the painted pools too
    this.mesh.visible = false;
  }

  private add(w: number, l: number, dx: number, dz: number, amount: number) {
    const n = this.mesh.count, e = this.base.elements;
    if (amount < 0.007 || n >= LIMIT) return;
    this.mesh.setMatrixAt(n, this.base);
    this.shape.setXYZW(n, w * 0.48, l * 0.46, dx * e[0] + dz * e[2], dx * e[8] + dz * e[10]);
    this.alpha.setX(n, amount);
    this.mesh.count++;
  }

  private lamp(roads: Roads, w: number, l: number, height: number) {
    const at = this.point;
    // Let overlapping pools crossfade through the handoff instead of snapping the projection
    // to a different pole as the nearest two change places. Exclude roads on another deck.
    for (const light of roads.activeLamps) {
      if (!light.visible || light.intensity <= 0) continue;
      const x = at.x - light.position.x, z = at.z - light.position.z, h = light.position.y - at.y;
      const r2 = x * x + z * z;
      if (r2 > 28 ** 2 || h < 8 || h > 16) continue;
      const k = height / (h - height);
      this.add(w, l, x * k, z * k, 0.55 * Math.min(1, light.intensity / 150) * (1 - smoothstep(4, 28, Math.sqrt(r2))));
    }
  }

  update(env: Environment, roads: Roads, traffic: Traffic, player: THREE.Object3D, w: number, l: number, airborne: boolean) {
    const { mesh, base, point } = this, sun = env.sunDir, at = player.position;
    mesh.count = 0;
    const sunlight = 0.42 * Math.min(1, env.sun.intensity / 1.8) * smoothstep(0.06, 0.3, env.daylight);
    const lamps = env.daylight < 0.65;
    if (lamps && !airborne) {
      player.updateMatrix();
      base.copy(player.matrix);
      point.copy(at);
      this.lamp(roads, w, l, 1.25);
    }
    for (let k = 0; k < traffic.classes.length; k++) {
      const body = traffic.bodyInstances(k), cl = traffic.classes[k];
      for (let i = 0; i < body.count && mesh.count < LIMIT; i++) {
        body.getMatrixAt(i, base);
        point.setFromMatrixPosition(base);
        const d2 = point.distanceToSquared(at);
        if (d2 > FAR ** 2 || !base.elements[5]) continue;
        if (lamps) this.lamp(roads, cl.wid, cl.len, cl.height);
        if (sunlight < 0.01) continue;
        // Overlap the shadow map by a few metres. Its actual border is in light space,
        // so the start moves with the sun and the camera instead of following a radius.
        const edge = env.shadowEdge(point);
        if (edge < -7) continue;
        const strength = sunlight * smoothstep(-7, 2, edge) * (1 - smoothstep(140, FAR, Math.sqrt(d2)));
        const reach = cl.height * 0.82 / Math.max(0.38, sun.y);
        this.add(cl.wid, cl.len, -sun.x * reach, -sun.z * reach, strength);
      }
    }
    mesh.visible = mesh.count > 0;
    if (mesh.visible) this.shape.needsUpdate = this.alpha.needsUpdate = mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() { this.mesh.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
