// A parsed GLB as the player's car: the asset's nodes bound to what PlayerCar drives.
//
// The asset's contract (control/hypercar/phase3 README, phase5/EXPORT.md): game axes (x right, y up, the car faces -z,
// the origin on the ground under the middle of the car: the export turns Blender's root 180 degrees about Z), metres,
// and these names:
//   wheel_FL_steer > wheel_FL_spin > meshes   (FL, FR, RL, RR; the caliper under the steer node, beside the spin node;
//                                              extras: steers on the steer node, radius_m on the spin node)
//   headL headR tailL tailR brakeGlow sigL sigR reverse drl     lamps (a mesh, or a node with meshes under it)
//   eye                                        the driver's eye
//   steer_column > steering_wheel              the column's node (its local Z is the column) and what turns on it
//   cockpit                                    the interior's node
//   display_cluster display_centre             blank display slots (drawn live by the game: Fable prompt C)
//   door_L_hinge door_R_hinge                  kept as they are (no door animation yet)
//   a material whose name has "Body" or "Paint": the painted skin. Its base colour texture's alpha is the paint mask,
//   inverted: 1 keeps the baked colour (black trim, carbon), 0 is paint, replaced by the chosen colour and finish.
//   a material whose name has "Glass": the canopy (the game's own tinted glass is put on it; hidden from the seat)
//
// What PlayerCar gets is its own kind of parts, not the asset's nodes: for each wheel a steer group and a spin group
// made here, at the hub, with the car's axes (so `spin.rotation.x` rolls and `steer.rotation.y` steers exactly as for
// the code-built wheels, whatever rotation, scale or quantization transform the exporter and gltfpack left on the
// asset's own nodes), the asset's meshes re-parented under them with their places kept. The same for the steering
// wheel's mount (rotation.z steers, counter-clockwise from the driver for a left turn, as Cockpit.wheel). Lamps are
// flattened into the car's frame as plain float geometry: the LED wake-up (car-wake.ts) phases each point by its
// position in the car, and they are a few hundred triangles.
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Cockpit } from '../../../preview/cockpit';
import type { PaintFinish } from '../../../preview/car';
import * as M from '../../../preview/car-mats';
import { patch } from '../../../preview/car-kit';
import { wakeable } from '../../../preview/car-wake';
import { shapeFor, STANDARD_LED } from '../../../preview/car-shape';
import type { Car3dTier } from './budget';
import type { TexLog } from './gltf';

export interface Car3dWheel { steer: THREE.Group; spin: THREE.Group; front: boolean; r: number }
export interface Car3dStats { tier: Car3dTier; tris: number; calls: number; geoMB: number; texMB: number; gpuMB: number; textures: TexLog[]; wheels: number; lamps: string[]; missing: string[] }
export interface Car3dModel {
  readonly car: 'oc-hyper';
  readonly tier: Car3dTier;
  readonly body: THREE.Group;                  // everything sprung: skin, glass, lamps, cockpit, doors (the car's frame)
  readonly wheels: Car3dWheel[];               // PlayerCar's own kind of wheel groups (the car's frame; they go on its root)
  readonly cockpit: Cockpit;                   // the interior as PlayerCar reads one: group, wheel (rotation.z steers), no mirrors
  readonly outsideOnly: THREE.Object3D[];      // the canopy glass: shown from outside, hidden from the seat
  readonly eye: THREE.Vector3;
  readonly wheelAt: THREE.Vector3;             // the steering wheel's hub
  readonly beamAt: THREE.Vector3;              // the right headlamp (PlayerCar mirrors it for the left beam)
  readonly mats: Record<string, THREE.Material>;   // lamp and tail: PlayerCar raises them for the headlamps and the brakes
  readonly displays: { cluster: THREE.Mesh | null; centre: THREE.Mesh | null };
  readonly box: { length: number; width: number } | null;   // the asset's collision box, when it carries one
  readonly stats: Car3dStats;
  setPaint(hex: number, finish: PaintFinish | null): void;
  setEdition(e: 'founder' | 'standard'): void;
  /** free the geometry, the asset's own materials and textures (shared game materials are left alone) */
  dispose(): void;
  onDispose: (() => void) | null;
}

const LAMPS = ['headL', 'headR', 'tailL', 'tailR', 'brakeGlow', 'sigL', 'sigR', 'reverse', 'drl'] as const;
const meshesUnder = (o: THREE.Object3D) => { const out: THREE.Mesh[] = []; o.traverse((c) => { if ((c as THREE.Mesh).isMesh) out.push(c as THREE.Mesh); }); return out; };

// a mesh's geometry in the car's frame, as plain floats (positions and normals; a lamp needs nothing else)
function carFrameGeometry(mesh: THREE.Mesh): THREE.BufferGeometry {
  const src = mesh.geometry, pos = src.getAttribute('position'), nrm = src.getAttribute('normal');
  const n = pos.count, P = new Float32Array(n * 3), N = nrm ? new Float32Array(n * 3) : null;
  const v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z;
    if (N && nrm) { v.fromBufferAttribute(nrm, i).applyMatrix3(nm).normalize(); N[i * 3] = v.x; N[i * 3 + 1] = v.y; N[i * 3 + 2] = v.z; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  if (N) g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  if (src.index) g.setIndex(new THREE.BufferAttribute(src.index.array.slice(), 1));
  return g;
}
// move `child` under `parent` (whose frame in the car is the matrix `parentInCar`), keeping its place in the car
const tmpInv = new THREE.Matrix4();
function rehome(child: THREE.Object3D, parent: THREE.Object3D, parentInCar: THREE.Matrix4) {
  child.updateWorldMatrix(true, false);
  child.matrix.copy(tmpInv.copy(parentInCar).invert()).multiply(child.matrixWorld);
  child.matrix.decompose(child.position, child.quaternion, child.scale);
  parent.add(child);
}

// the painted skin's material: the asset's maps, with the paint drawn in by the mask (the base colour's alpha: 1 keeps
// the baked colour, 0 is paint). One set of uniforms for every painted mesh. The hook reads only what a toon shader
// has too (Retro, render/style.ts hookFits), and writes the paint's bloom share to the frame's alpha like the
// code-built car's paint (car-mats paint o.bloom): the sunlit silver body would otherwise bloom as a halo on Ultra.
function paintMaterial(src: THREE.MeshStandardMaterial, tier: Car3dTier, U: Record<string, THREE.IUniform>) {
  const m = tier === 2 ? new THREE.MeshStandardMaterial() : new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.05 });
  m.name = 'car3d-paint';
  m.color.copy(src.color); m.roughness = src.roughness; m.metalness = src.metalness;
  m.map = src.map; m.roughnessMap = src.roughnessMap; m.metalnessMap = src.metalnessMap; m.aoMap = src.aoMap; m.aoMapIntensity = src.aoMapIntensity;
  m.normalMap = src.normalMap; if (src.normalScale) m.normalScale.copy(src.normalScale);
  m.side = src.side;
  U.uOcAll.value = src.map ? 0 : 1;                              // an untextured skin is paint all over
  patch(m, 'car3d-paint', (sh) => {
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uOcPaint;\nuniform float uOcRough;\nuniform float uOcMetal;\nuniform float uOcBloom;\nuniform float uOcAll;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float ocKeep = 1.0 - uOcAll;
        #ifdef USE_MAP
          ocKeep = clamp( diffuseColor.a, 0.0, 1.0 );
        #endif
        diffuseColor = vec4( mix( uOcPaint, diffuseColor.rgb, ocKeep ), 1.0 );`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        roughnessFactor = mix( uOcRough, roughnessFactor, ocKeep );
        metalnessFactor = mix( uOcMetal, metalnessFactor, ocKeep );`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        #ifdef STANDARD
          gl_FragColor.a = mix( uOcBloom, 1.0, ocKeep );
        #endif`);
  });
  return m;
}

export function bindCar3d(gltf: GLTF, tier: Car3dTier, textures: TexLog[]): Car3dModel {
  const P = shapeFor('oc-hyper');
  const scene = gltf.scene, body = new THREE.Group();
  body.name = 'car3d';
  scene.updateMatrixWorld(true);
  const node = (name: string) => scene.getObjectByName(name) ?? null;
  const missing: string[] = [];
  const own = new Set<THREE.Material>();                         // made here or loaded with the asset: disposed with it
  scene.traverse((o) => { const m = (o as THREE.Mesh).material; if (m) for (const x of Array.isArray(m) ? m : [m]) own.add(x); });

  // ---------------------------------------------------------------- wheels
  const wheels: Car3dWheel[] = [];
  const steers: THREE.Object3D[] = [];
  scene.traverse((o) => { if (/^wheel_[A-Za-z]+_steer$/.test(o.name)) steers.push(o); });
  const at = new THREE.Vector3(), box = new THREE.Box3(), size = new THREE.Vector3(), hubM = new THREE.Matrix4();
  for (const s of steers) {
    const spinNode = s.children.find((c) => /_spin$/.test(c.name));
    if (!spinNode) { missing.push(s.name.replace('_steer', '_spin')); continue; }
    s.getWorldPosition(at);
    const steer = new THREE.Group(), spin = new THREE.Group();
    steer.name = s.name; spin.name = spinNode.name;
    steer.position.copy(at); steer.add(spin);
    hubM.makeTranslation(at.x, at.y, at.z);
    // the tyre's radius: the asset's own figure, or half the spinning parts' height
    let r = Number((spinNode.userData as { radius_m?: number }).radius_m);
    if (!(r > 0.2 && r < 0.6)) { box.setFromObject(spinNode); box.getSize(size); r = Math.max(size.y, size.z) / 2; }
    for (const c of [...spinNode.children]) rehome(c, spin, hubM);
    for (const c of [...s.children]) if (c !== spinNode) rehome(c, steer, hubM);
    const steersFlag = (s.userData as { steers?: unknown }).steers;
    const front = typeof steersFlag === 'boolean' ? steersFlag : typeof steersFlag === 'number' ? steersFlag !== 0 : at.z < 0;
    for (const m of meshesUnder(steer)) m.castShadow = /tyre|rim/i.test((m.material as THREE.Material).name ?? '');
    s.removeFromParent();
    wheels.push({ steer, spin, front, r });
  }
  if (wheels.length !== 4) throw new Error(`the asset has ${wheels.length} wheels with a steer and a spin node, not 4`);
  // the asset must face the game's way: its steering wheels ahead of the middle (-z). The export turns the Blender
  // root 180 degrees about Z; an asset without that turn is refused rather than driven backwards.
  if (!wheels.filter((w) => w.front).every((w) => w.steer.position.z < 0) || !wheels.some((w) => w.front)) throw new Error('the asset does not face -z (the export\'s 180 degree turn about Z is missing), or no wheel is marked to steer');

  // ---------------------------------------------------------------- anchors
  const eyeN = node('eye'), eye = new THREE.Vector3(-0.3, 0.955, -0.02);
  if (eyeN) eyeN.getWorldPosition(eye); else missing.push('eye');
  if (eye.x > 0) throw new Error('the asset\'s eye is on the right: the driver sits on the left (x < 0)');
  // the steering wheel: a mount at the column with z along it toward the driver and x to the car's right, and inside it
  // the pivot PlayerCar turns (rotation.z)
  const colN = node('steer_column'), wheelAt = new THREE.Vector3(eye.x, eye.y - 0.24, eye.z - 0.36);
  const mount = new THREE.Group(), pivot = new THREE.Group();
  mount.name = 'car3d-wheel-mount'; pivot.name = 'steering-wheel'; mount.add(pivot);
  if (colN) {
    colN.getWorldPosition(wheelAt);
    // The column's axis. The asset's note says the node's local Z, and that is Blender's: the Y-up export relabels a
    // node's own axes (Blender's local Z is the glTF node's local +y), so the node's local z here is the wheel's six
    // o'clock, 68 degrees off the column (the wheel turned about it tumbles out of its plane; found binding the cabin,
    // PROJECT_OC_HYPERCAR.md 14.3). Whichever way an export labels them, the column is the one of the node's own axes
    // that points best from the hub at the driver's eye.
    const q = colN.getWorldQuaternion(new THREE.Quaternion()), z = new THREE.Vector3(), toEye = eye.clone().sub(wheelAt).normalize();
    let along = -2;
    for (const a of [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)]) for (const sgn of [1, -1]) {
      const v = a.clone().multiplyScalar(sgn).applyQuaternion(q), d = v.dot(toEye);
      if (d > along) { along = d; z.copy(v); }
    }
    if (z.z < 0.3) z.set(0, Math.sin(0.38), Math.cos(0.38));      // a column that isn't along the car at all: the shared tilt
    const x = new THREE.Vector3(1, 0, 0).addScaledVector(z, -z.x).normalize(), y = new THREE.Vector3().crossVectors(z, x);
    mount.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    mount.position.copy(wheelAt);
    mount.updateMatrix();
    const turning = colN.getObjectByName('steering_wheel') ?? colN;
    for (const c of [...(turning === colN ? colN.children : [turning])]) rehome(c, pivot, mount.matrix);
  } else missing.push('steer_column');

  // ---------------------------------------------------------------- lamps
  const iceHex = P.led?.color ?? 0x9fd8ff;
  const half = 2.36;
  const led = wakeable(Object.assign(new THREE.MeshStandardMaterial({ color: 0x0a0e13, emissive: iceHex, emissiveIntensity: tier === 2 ? 1.7 : 2.8, roughness: 0.25 }), { name: 'car3d-led' }), 'ice', -half, half) as THREE.MeshStandardMaterial;
  const lamp = wakeable(Object.assign(new THREE.MeshStandardMaterial({ color: 0x1a1d22, emissive: 0xe6f1ff, emissiveIntensity: 2.4, roughness: 0.3 }), { name: 'car3d-lamp' }), 'ice', -half, half) as THREE.MeshStandardMaterial;
  const tail = wakeable(Object.assign(new THREE.MeshStandardMaterial({ color: 0x120103, emissive: 0xff2a1e, emissiveIntensity: 1.2, roughness: 0.3 }), { name: 'car3d-tail' }), 'bar', -half, half) as THREE.MeshStandardMaterial;
  tail.userData.levels = [1.2, 6];                                // as a tail light and on the brakes (PlayerCar.update)
  const signal = Object.assign(new THREE.MeshStandardMaterial({ color: 0x2a1600, emissive: 0xff9326, emissiveIntensity: 3.2, roughness: 0.3 }), { name: 'car3d-signal' });
  const reverse = Object.assign(new THREE.MeshStandardMaterial({ color: 0x202224, emissive: 0xf4f7ff, emissiveIntensity: 2.6, roughness: 0.3 }), { name: 'car3d-reverse' });
  const glow = Object.assign(new THREE.MeshStandardMaterial({ color: 0x120103, emissive: 0xff2414, emissiveIntensity: 6, roughness: 0.3 }), { name: 'car3d-brake' });
  for (const m of [led, lamp, tail, signal, reverse, glow]) own.add(m);
  const lampMat: Record<(typeof LAMPS)[number], THREE.Material> = { headL: lamp, headR: lamp, tailL: tail, tailR: tail, brakeGlow: glow, sigL: signal, sigR: signal, reverse, drl: led };
  const lampsFound: string[] = [], beamAt = new THREE.Vector3(0.62, 0.55, -2.2);
  const flats: THREE.Group[] = [];
  for (const name of LAMPS) {
    const n = node(name);
    if (!n) { missing.push(name); continue; }
    const g = new THREE.Group(); g.name = name;
    for (const m of meshesUnder(n)) { const flat = new THREE.Mesh(carFrameGeometry(m), lampMat[name]); flat.name = name + '-mesh'; g.add(flat); m.geometry.dispose(); }
    n.removeFromParent();
    flats.push(g); lampsFound.push(name);
    if (name === 'headL' || name === 'headR') { box.setFromObject(g); if (!box.isEmpty()) { box.getCenter(at); beamAt.set(Math.abs(at.x), at.y, at.z - 0.03); } }
  }

  // ---------------------------------------------------------------- the skin, the glass, the displays
  const U: Record<string, THREE.IUniform> = { uOcPaint: { value: new THREE.Color(P.paint) }, uOcRough: { value: P.paintFinish?.rough ?? 0.22 }, uOcMetal: { value: P.paintFinish?.metal ?? 0.8 }, uOcBloom: { value: 0.3 }, uOcAll: { value: 0 } };
  const paints = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  const glass = P.glassTint ? M.glass('tint', P.glassTint[0], { env: P.glassTint[1], ...(P.glassTint[2] === undefined ? {} : { spec: P.glassTint[2] }) }) : M.glass('tint', 0.62, { env: 1.0 });
  const outsideOnly: THREE.Object3D[] = [];
  const screen = Object.assign(new THREE.MeshBasicMaterial({ color: 0x05080d }), { name: 'car3d-display' });
  own.add(screen);
  const displays = { cluster: null as THREE.Mesh | null, centre: null as THREE.Mesh | null };
  for (const k of ['cluster', 'centre'] as const) {
    const n = node('display_' + k), m = n ? meshesUnder(n)[0] : undefined;
    if (m) { m.material = screen; displays[k] = m; } else missing.push('display_' + k);
  }
  for (const m of meshesUnder(scene)) {
    const mat = m.material as THREE.MeshStandardMaterial;
    if (Array.isArray(mat) || !mat || (mat as THREE.Material) === screen) continue;
    if (/glass/i.test(mat.name)) { m.material = glass; m.castShadow = false; m.renderOrder = 2; outsideOnly.push(m); continue; }
    if (/body|paint/i.test(mat.name) && mat.isMeshStandardMaterial) {
      let p = paints.get(mat);
      if (!p) { p = paintMaterial(mat, tier, U); paints.set(mat, p); own.add(p); }
      m.material = p; m.castShadow = true;
    }
  }
  if (!paints.size) missing.push('a Body/Paint material');

  // the collision box the asset says it was built to (root extras collision_box [length, width, height], metres)
  const cb = (scene.getObjectByName('OC_Hypercar')?.userData as { collision_box?: number[] } | undefined)?.collision_box;
  const boxOut = Array.isArray(cb) && cb.length >= 2 && cb.every((v) => typeof v === 'number') ? { length: cb[0], width: cb[1] } : null;

  // ---------------------------------------------------------------- together
  body.add(scene, mount, ...flats);
  const cockpitGroup = node('cockpit') ?? scene;
  const cockpit: Cockpit = { group: cockpitGroup as THREE.Group, wheel: pivot, mirrors: [] };

  // what it costs: triangles and draw calls as drawn, geometry bytes as uploaded, textures as the GPU holds them
  let tris = 0, calls = 0, geo = 0;
  const seen = new Set<unknown>();                                // (each array three uploads, once: gltfpack's meshes share buffers, not arrays)
  for (const root of [body, ...wheels.map((w) => w.steer)]) for (const m of meshesUnder(root)) {
    const g = m.geometry;
    tris += (g.index ? g.index.count : g.getAttribute('position').count) / 3; calls += Array.isArray(m.material) ? m.material.length : 1;
    for (const a of [...Object.values(g.attributes), g.index]) {
      const arr = a ? ((a as THREE.InterleavedBufferAttribute).data?.array ?? (a as THREE.BufferAttribute).array) : null;
      if (arr && !seen.has(arr)) { seen.add(arr); geo += arr.byteLength; }
    }
  }
  const texBytes = textures.reduce((s, t) => s + t.bytes, 0), MB = (b: number) => Math.round((b / 1048576) * 100) / 100;
  const stats: Car3dStats = { tier, tris: Math.round(tris), calls, geoMB: MB(geo), texMB: MB(texBytes), gpuMB: MB(geo + texBytes), textures, wheels: wheels.length, lamps: lampsFound, missing };

  let clearcoat = 1;
  const model: Car3dModel = {
    car: 'oc-hyper', tier, body, wheels, cockpit, outsideOnly, eye, wheelAt, beamAt, mats: { lamp, tail }, displays, box: boxOut, stats, onDispose: null,
    setPaint(hex, finish) {
      (U.uOcPaint.value as THREE.Color).set(hex);
      U.uOcRough.value = finish ? finish.roughness : P.paintFinish?.rough ?? 0.22;
      U.uOcMetal.value = finish ? finish.metalness : P.paintFinish?.metal ?? 0.8;
      const cc = finish ? finish.clearcoat : 1;
      for (const p of paints.values()) {
        const ph = p as THREE.MeshPhysicalMaterial;
        if (!ph.isMeshPhysicalMaterial) continue;
        ph.clearcoat = cc; ph.clearcoatRoughness = finish ? finish.clearcoatRoughness : 0.05;
        if ((cc > 0) !== (clearcoat > 0)) ph.needsUpdate = true;   // (the clear coat's shader code comes and goes with it)
      }
      clearcoat = cc;
    },
    // the earned (standard) car's strips and blades are neutral white; Founder Ice is the Founder Edition's
    setEdition(e) { led.emissive.set(e === 'standard' ? STANDARD_LED.color : iceHex); lamp.emissive.set(e === 'standard' ? 0xf1f3f6 : 0xe6f1ff); },
    dispose() {
      const tex = new Set<THREE.Texture>();
      for (const root of [body, ...wheels.map((w) => w.steer)]) { for (const m of meshesUnder(root)) m.geometry.dispose(); root.removeFromParent(); }
      for (const m of own) {
        for (const v of Object.values(m)) if (v && (v as THREE.Texture).isTexture) tex.add(v as THREE.Texture);
        m.dispose();
      }
      for (const t of tex) { t.dispose(); (t.image as ImageBitmap | undefined)?.close?.(); }
      const cb2 = model.onDispose; model.onDispose = null; cb2?.();
    },
  };
  return model;
}
