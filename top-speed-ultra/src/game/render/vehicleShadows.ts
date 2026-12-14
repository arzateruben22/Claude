// High and Ultra. One soft projected footprint per lit vehicle, including the player under a lamp.
// Use the render matrices (interpolation, rebase and grade included). A projected box is
// the hull of the tyre rectangle and its translated copy, bounded by three pairs of lines.
import * as THREE from 'three';
import { smoothstep } from '../util';
import type { QualityPreset } from '../settings';
import type { Traffic } from '../traffic/Traffic';
import type { Environment } from '../env/Environment';
import { ORIGIN, type Path } from '../world/Path';
import type { Roads } from '../world/Roads';

const LIMIT = 128, FAR = 210;
export class VehicleShadows {
  // Both post presets keep the projected pass when adaptive quality drops AO.
  static enabled(q: QualityPreset, retro: boolean) { return q.post && !retro; }

  private gradeX = 0;
  private gradeZ = 0;
  private readonly shape = new THREE.InstancedBufferAttribute(new Float32Array(LIMIT * 4), 4);
  private readonly lift = new THREE.InstancedBufferAttribute(new Float32Array(LIMIT * 3), 3);
  private path?: Path;
  private station = 0;
  private axisX = 0;
  private axisZ = 1;
  private readonly alpha = new THREE.InstancedBufferAttribute(new Float32Array(LIMIT), 1);
  private readonly base = new THREE.Matrix4();
  private readonly counts: number[] = [];
  private readonly road = { x: 0, y: 0, z: 0, h: 0, slope: 0, k: 0 };
  private readonly row = { ...this.road };
  private readonly point = new THREE.Vector3();
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  constructor() {
    const g = new THREE.PlaneGeometry(1, 1, 1, 2).rotateX(-Math.PI / 2);
    g.setAttribute('footprint', this.shape);
    g.setAttribute('coverage', this.alpha);
    g.setAttribute('lift', this.lift);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.MultiplyBlending,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -5,
      vertexShader: `
        attribute vec4 footprint;
        attribute float coverage;
        attribute vec3 lift;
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
          vec4 world = instanceMatrix * vec4(p.x + 0.5 * shift.x, 0.035, p.y + 0.5 * shift.y, 1.0);
          world.y += position.z < -0.25 ? lift.x : (position.z > 0.25 ? lift.z : lift.y);
          gl_Position = projectionMatrix * modelViewMatrix * world;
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

  // Bend the three rows to the deck. Only add the departure from the tangent so
  // each row keeps its lateral slope, including when the vehicle is in a slide.
  private correction(t: number, lateral: number) {
    if (!this.path) return 0;
    const row = this.path.sample(this.station + t, this.row);
    // On a bend, a lamp shadow is off the centreline. Project the lateral
    // offset onto the row's tangent and follow the grade for that distance.
    const ds = lateral ? lateral * Math.sin(this.road.h - row.h) : 0;
    return row.y + row.slope * ds - this.road.y - this.road.slope * t;
  }

  private add(w: number, l: number, dx: number, dz: number, amount: number, offset = 0, lateral = 0) {
    const n = this.mesh.count, e = this.base.elements;
    if (amount < 0.007 || n >= LIMIT) return;
    this.mesh.setMatrixAt(n, this.base);
    const x = dx * e[0] + dz * e[2], z = dx * e[8] + dz * e[10];
    this.shape.setXYZW(n, w * 0.48, l * 0.46, x, z);
    const mid = offset + 0.5 * (x * this.axisX + z * this.axisZ);
    const span = (l * 0.46 + Math.abs(z) * 0.5 + 0.4) * this.axisZ;
    let first = this.correction(mid - span, lateral), centre = this.correction(mid, lateral), last = this.correction(mid + span, lateral);
    if (Math.abs(span) > 4) {
      // A long shaft can still cut through a crest between rows. A parabolic arc's
      // average height above the chord is 2/3 of the midpoint gap. Favour the
      // higher of the two fits at the shared row, keeping half the 35 mm clearance.
      const a = Math.max(-0.0175, (2 * this.correction(mid - span * 0.5, lateral) - first - centre) / 3);
      const b = Math.max(-0.0175, (2 * this.correction(mid + span * 0.5, lateral) - last - centre) / 3);
      first += a; centre += Math.max(a, b); last += b;
    }
    this.lift.setXYZ(n, first, centre, last);
    this.alpha.setX(n, amount);
    this.mesh.count++;
  }

  private lamp(roads: Roads, w: number, l: number, height: number) {
    const at = this.point;
    // Let overlapping pools crossfade through the handoff instead of snapping the projection
    // to a different pole as the nearest two change places. Exclude roads on another deck.
    for (const light of roads.activeLamps) {
      if (!light.visible || light.intensity <= 0) continue;
      const x = at.x - light.position.x, z = at.z - light.position.z;
      const r2 = x * x + z * z;
      if (r2 > 28 ** 2) continue;
      // Measure the bulb above the road plane under it. On a climb, the
      // difference in deck heights is not extra height in the lamp post.
      const h = light.position.y - at.y + this.gradeX * x + this.gradeZ * z;
      if (h < 8 || h > 16) continue;
      const k = height / (h - height);
      this.add(w, l, x * k, z * k, 0.55 * Math.min(1, light.intensity / 150) * (1 - smoothstep(4, 28, Math.sqrt(r2))));
    }
  }

  // Pitch belongs to the road. A car sliding across a grade pitches along a different
  // axis, cutting one corner of its shadow into the deck. Express the road tangent in
  // both footprint axes. Outer lanes travel farther for the same change in altitude.
  private onRoad(path: Path, s: number, d: number) {
    const r = path.sample(s, this.road), e = this.base.elements;
    this.path = path;
    this.station = s;
    const scale = 1 / Math.max(0.5, 1 + r.k * d);
    const x = Math.sin(r.h) * scale, z = Math.cos(r.h) * scale;
    this.gradeX = r.slope * x;
    this.gradeZ = r.slope * z;
    this.axisX = x * e[0] + z * e[2];
    this.axisZ = x * e[8] + z * e[10];
    e[1] = r.slope * this.axisX;
    e[9] = r.slope * this.axisZ;
  }

  // Use the two ends of the same soft footprint for a standard's shaft and arm.
  // Clip to the carriageway. A pole on the far side of the sun casts away from the
  // lanes, and must not leave a dark stripe hanging off an elevated deck.
  private standards(roads: Roads, env: Environment, at: THREE.Vector3, sunlight: number) {
    const sun = env.sunDir, { point, base } = this;
    const worldX = at.x + ORIGIN.x, worldZ = at.z + ORIGIN.z;
    for (const chunk of roads.lampChunks) {
      const L = chunk.lamps, path = chunk.desc.path;
      if (!L || !path) continue;
      const dx = chunk.desc.x - worldX, dz = chunk.desc.z - worldZ;
      if (dx * dx + dz * dz > (FAR + chunk.desc.r) ** 2) continue;
      for (let i = 0; i < L.length; i += 6) {
        if (this.mesh.count >= LIMIT) return;
        point.set(L[i] - ORIGIN.x, L[i + 1] - 0.03, L[i + 2] - ORIGIN.z);
        const d2 = point.distanceToSquared(at);
        if (d2 > FAR ** 2) continue;
        const edge = env.shadowEdge(point);
        if (edge < -7) continue;
        const side = L[i + 5], grade = -Math.tan(L[i + 4]);
        base.makeRotationY(L[i + 3]);
        const e = base.elements;
        e[9] = grade;
        const along = -sun.x * e[8] - sun.z * e[10];
        const reach = 12.3 / Math.max(0.48, sun.y + grade * along);
        const across = -side * (sun.x * e[0] + sun.z * e[2]) * reach;
        if (across <= 1) continue;
        const end = Math.min(across, path.wallR - path.wallL + 0.6);
        const alpha = sunlight * smoothstep(-7, 2, edge) * (1 - smoothstep(140, FAR, Math.sqrt(d2)));
        const z = along * reach / across;
        // The light is 3.45 m in from the pole and the barrier is 0.9 m in.
        // A benchmark may reuse a lower preset's world without stations.
        this.path = chunk.lampStations ? path : undefined;
        this.station = chunk.lampStations?.[i / 6] ?? 0;
        this.axisX = 0;
        this.axisZ = 1;
        this.road.h = L[i + 3];
        this.road.y = point.y;
        this.road.slope = grade;
        const dx = side * e[0], dz = side * e[2];
        base.setPosition(point.x - dx * 2.45 + e[8] * z, point.y + grade * z, point.z - dz * 2.45 + e[10] * z);
        // Each shadow has one elevation per row. Use its midpoint across the
        // road, measured from the pole to the shaft (1 m to end) or the arm.
        const pole = path.wallR + 0.9;
        this.add(0.31, 0.31, (dx + e[8] * z) * (end - 1), (dz + e[10] * z) * (end - 1), alpha, z, pole - (1 + end) * 0.5);
        const arm = Math.min(3.45, path.wallR - path.wallL + 0.6 - end);
        if (arm <= 0) continue;
        base.setPosition(point.x + dx * (end - 3.45) + e[8] * z * end, point.y + grade * z * end,
          point.z + dz * (end - 3.45) + e[10] * z * end);
        this.add(0.22, 0.22, dx * arm, dz * arm, alpha * 0.8, z * end, pole - end - arm * 0.5);
      }
    }
  }

  update(env: Environment, roads: Roads, traffic: Traffic, player: THREE.Object3D, w: number, l: number,
    airborne: boolean, path: Path, s: number, d: number) {
    const { mesh, base, point } = this, sun = env.sunDir, at = player.position;
    mesh.count = 0;
    const sunlight = 0.42 * Math.min(1, env.sun.intensity / 1.8) * smoothstep(0.06, 0.3, env.daylight);
    const lamps = env.daylight < 0.65 && roads.activeLamps.some(l => l.visible && l.intensity > 0);
    if (!lamps && sunlight < 0.01) { mesh.visible = false; return; }
    if (lamps && !airborne) {
      player.updateMatrix();
      base.copy(player.matrix);
      this.onRoad(path, s, d);
      point.copy(at);
      this.lamp(roads, w, l, 1.25);
    }
    this.counts.length = traffic.classes.length;
    this.counts.fill(0);
    for (const c of traffic.renderOrder) {
      if (mesh.count >= LIMIT) break;
      const k = c.cls, i = this.counts[k]++, body = traffic.bodyInstances(k);
      if (i >= body.count) continue;
      // Read only the interpolated position until the driver is in range.
      // A zero-scale instance is hidden during the chase intro.
      const m = body.instanceMatrix.array, first = i * 16;
      if (!m[first + 5]) continue;
      point.fromArray(m, first + 12);
      const d2 = point.distanceToSquared(at);
      if (d2 > FAR ** 2) continue;
      const cl = traffic.classes[k];
      body.getMatrixAt(i, base);
      this.onRoad(c.path, c.s, c.d);
      if (lamps) this.lamp(roads, cl.wid, cl.len, cl.height);
      if (sunlight < 0.01) continue;
      // Overlap the shadow map by a few metres. Its actual border is in light space,
      // so the start moves with the sun and the camera instead of following a radius.
      const edge = env.shadowEdge(point);
      if (edge < -7) continue;
      const strength = sunlight * smoothstep(-7, 2, edge) * (1 - smoothstep(140, FAR, Math.sqrt(d2)));
      const reach = cl.height * 0.82 / Math.max(0.38, sun.y - sun.x * this.gradeX - sun.z * this.gradeZ);
      this.add(cl.wid, cl.len, -sun.x * reach, -sun.z * reach, strength);
    }
    if (sunlight > 0.01 && mesh.count < LIMIT) this.standards(roads, env, at, sunlight);
    mesh.visible = mesh.count > 0;
    if (mesh.visible) this.shape.needsUpdate = this.lift.needsUpdate = this.alpha.needsUpdate = mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() { this.mesh.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
