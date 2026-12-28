// The Founder Edition's reveal stage: the OC Hypercar's garage card shows it on a dark stage like the reference
// sheet's night showroom. A wet-look black floor, a ring of strip lights round a slow turntable with a Founder Ice
// ring at its edge, and the car (the procedural model, built in code like every car here) turning to its hero angle
// while the room comes up, its LEDs wake (car-wake.ts) and a light sweeps over it from nose to tail.
//
//   buildReveal(renderer, quality): RevealStage
//     stage.pose(t, kind)   everything as it is t seconds in: kind 'reveal' (REVEAL_SECONDS, the whole thing) or
//                           'wake' (WAKE_ONLY_SECONDS: the car already at its hero angle, only its lights wake, for
//                           when it is chosen in the garage). Returns the extra light-sweep band's position (0..1
//                           across the frame, or null) and the exposure to render at.
//     stage.dispose()       frees the geometry, the room's textures and its environment map (the car's materials are
//                           the shared caches the player's car uses too, so they stay)
//
// Cheap on purpose: it renders only while it moves (about six seconds, then the card keeps the last frame), at the
// card's size, with no shadow maps (a contact patch under the car), one draw call for the room's lights and a
// prefiltered environment made once from the same lights.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildCar } from './car';
import { addRoventeDoors } from './car-doors';
import { parkedTrim, type CarFinish } from '../ultra/finish';
import { smoothNormals } from './car-kit';
import type { CarOptions } from './car';
import { wakeAt } from './car-wake';
import { FOUNDER_ICE, FOUNDER_CAR } from '../game/founder';
import type { CarId } from './car-shape';

export const REVEAL_SECONDS = 6.2;
export const WAKE_ONLY_SECONDS = 1.7;
export type RevealKind = 'reveal' | 'wake';

export interface RevealStage {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  car: THREE.Group;
  buildMs: number;
  pose(t: number, kind?: RevealKind): { exposure: number; wake: number; band: number | null };
  setDoors?(amount: number): void;
  dispose(): void;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, v: number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeOut = (u: number) => 1 - Math.pow(1 - clamp01(u), 3);

function radialTex(stops: [number, string][], n = 256) {
  const c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d')!, gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  for (const [k, col] of stops) gr.addColorStop(k, col);
  g.fillStyle = gr; g.fillRect(0, 0, n, n);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// the turntable's top: dark anodised metal with fine lathe rings
function ringsTex(n = 512) {
  const c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1a1d22'; g.fillRect(0, 0, n, n);
  for (let r = 4; r < n / 2; r += 3) { g.strokeStyle = `rgba(${r % 9 ? 255 : 0},${r % 9 ? 255 : 0},${r % 9 ? 255 : 0},${0.03 + 0.03 * Math.sin(r * 0.7) ** 2})`; g.lineWidth = 1; g.beginPath(); g.arc(n / 2, n / 2, r, 0, Math.PI * 2); g.stroke(); }
  g.strokeStyle = 'rgba(170,190,215,0.35)'; g.lineWidth = n * 0.008; g.beginPath(); g.arc(n / 2, n / 2, n * 0.47, 0, Math.PI * 2); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// a soft light panel's face: bright in the middle, falling off smoothly to nothing at its edges (a softbox's diffuser)
function softPanelTex(n = 128) {
  const c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d')!, img = g.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x + 0.5) / n * 2 - 1, v = (y + 0.5) / n * 2 - 1;
    const f = Math.max(0, 1 - u * u) ** 1.5 * Math.max(0, 1 - v * v) ** 2, i = (y * n + x) * 4, l = Math.round(255 * f);
    img.data[i] = img.data[i + 1] = img.data[i + 2] = l; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// the room's lights: 18 upright strips on a 12 m ring (the camera stands inside it, so they only show behind the car)
// and a halo over the car, as one geometry
function lightsGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2, g = new THREE.BoxGeometry(0.1, 3.6, 0.1);
    g.translate(Math.sin(a) * 12, 2.0, Math.cos(a) * 12); parts.push(g);
  }
  const halo = new THREE.TorusGeometry(3.1, 0.05, 6, 96); halo.rotateX(Math.PI / 2); halo.translate(0, 4.4, 0); parts.push(halo);
  for (const g of parts) for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))!;
}

// `look` (the garage's showroom for every car, 2026-11-24): the paint, edition and rims to build the car in (its own if unset)
export function buildReveal(renderer: THREE.WebGLRenderer, quality: 'phone' | 'high', car: CarId = FOUNDER_CAR as CarId, look: Pick<CarOptions, 'paint' | 'edition' | 'rim' | 'doorMirror'> = {}, trim?: CarFinish): RevealStage {
  const prism = trim?.prism;
  const t0 = performance.now();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020305);
  // the floor fades into the room's dark well before its edge (owner, 2026-12-01, from his iPhone: the wet floor's
  // reflection at a grazing angle ran bright to the floor's edge, 20 m out, and stopped in a hard straight line against
  // the black, a lit panel behind the turntable); the car (about 9 m from the camera) and the floor's pool and
  // reflections round the table are nearer than the fog's start; the strips keep their own light (no fog)
  scene.fog = new THREE.Fog(0x020305, 15, 27);
  const camera = new THREE.PerspectiveCamera(24, 16 / 9, 0.1, 80);
  camera.position.set(-5.5, 1.1, -7.3); camera.lookAt(0.05, 0.52, 0.2);
  // (cars pass 2: the car larger in its card. At rest (a still, the wake, the reveal's end) the camera frames the car
  // tighter, 20.5 degrees, aimed a little toward the nose and down so the car sits in the middle of the card's unfaded
  // area (styles.css fades its outer 14 % at the sides, 16 % at the top, 26 % at the bottom); during the Founder
  // Edition's reveal it starts at the old framing, 24 degrees, while the table turns the car broadside, and pushes in
  // as the car settles. `fov169` is the framing's vertical angle on a 16:9 card: a narrower card (a desktop window of
  // about 1,000 to 1,300 px, where the stage is taller than 16:9) widens it to keep the same horizontal angle, so the car
  // never runs into the fades at the sides.)
  const FRAME_TURN = { fov: 24, at: new THREE.Vector3(0.05, 0.52, 0.2) }, FRAME_REST = { fov: 20.5, at: new THREE.Vector3(0.28, 0.44, 0.03) };
  if (trim?.rear) {
    camera.position.set(-0.45, 0.85, 5.95);
    FRAME_REST.at.set(0, 0.57, 2.29);
  }
  let fov169 = FRAME_REST.fov;
  const project = camera.updateProjectionMatrix.bind(camera);
  camera.updateProjectionMatrix = () => {
    camera.fov = camera.aspect >= 16 / 9 ? fov169 : 2 * Math.atan(Math.tan(fov169 * Math.PI / 360) * (16 / 9) / camera.aspect) * 180 / Math.PI;
    project();
  };
  const aim = new THREE.Vector3();
  let doors: ReturnType<typeof addRoventeDoors> | undefined, raised = 0;
  const frame = (k: number) => {
    fov169 = FRAME_TURN.fov + (FRAME_REST.fov - FRAME_TURN.fov) * k;
    aim.lerpVectors(FRAME_TURN.at, FRAME_REST.at, k);
    // Leave room above the roof for both raised doors, keeping the wheels in frame.
    aim.y += 0.77 * raised; fov169 += 7.5 * raised;
    camera.lookAt(aim); camera.updateProjectionMatrix();
  };
  const own: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => { own.push(x); return x; };

  // the floor: black, a clear coat that takes the strips' reflections like a wet floor, lit in a pool round the table
  const floorMap = keep(radialTex([[0, '#3a4049'], [0.22, '#1d2127'], [0.5, '#0b0d10'], [1, '#000000']]));
  const floor = new THREE.Mesh(keep(new THREE.CircleGeometry(20, 64)), keep(new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: floorMap, roughness: 0.16, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 0.45 })));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);

  // the turntable: an anodised disc with a lathe-ringed top, a Founder Ice ring round its edge, and the car on it
  const table = new THREE.Group(); scene.add(table);
  const top = keep(new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: keep(ringsTex()), metalness: 0.85, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.1 }));
  const side = keep(new THREE.MeshPhysicalMaterial({ color: 0x0c0e11, metalness: 0.9, roughness: 0.28 }));
  const disc = new THREE.Mesh(keep(new THREE.CylinderGeometry(2.95, 2.98, 0.06, 96, 1)), [side, top, side]);
  disc.position.y = 0.03; table.add(disc);
  const ringMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(FOUNDER_ICE.core) }));
  const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(2.965, 0.011, 6, 160)), ringMat);
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.058; table.add(ring);
  const glowMap = keep(radialTex([[0, 'rgba(0,0,0,0)'], [0.86, 'rgba(0,0,0,0)'], [0.905, 'rgba(110,190,255,0.55)'], [0.93, 'rgba(47,143,232,0.25)'], [1, 'rgba(47,143,232,0)']]));
  const glowMat = keep(new THREE.MeshBasicMaterial({ map: glowMap, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  const glow = new THREE.Mesh(keep(new THREE.PlaneGeometry(6.6, 6.6)), glowMat);
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.004; table.add(glow);
  const model = buildCar({ car, quality, cabin: 'full', ...look });
  if (trim) parkedTrim(model, car, trim);
  model.position.y = 0.06; table.add(model);
  // (Sunday's cars pass B, the owner 2026-12-03: "make sure all the other cars are as HD as possible"; cars pass 2 left
  // it first: the cabin through the glass was black on every car, tinted glass in a dark room) a showroom's courtesy
  // light in the cabin, on the stage only: a warm point under the roof between the seats, reaching 1.9 m, so the seats,
  // the dash and the wheel show through the glass; the paint and the glass face away from it. Not on the OC Hypercar,
  // whose stage is the Founder Edition's reveal, kept as it is
  // (cars round 2, 2026-12-16, the audit's item 9: on the stage the room's strip lights mirror in the Rovente's nose, and
  // the skin's facets (its stations and points across, car-body buildBody) bent them into kinked, wobbling lines, the
  // smooth rounded nose of the owner's 2026-12-01 sheet reading dented. Here only, its paint's normals ahead of z -1.2
  // (the nose dome to the windscreen's foot, and the pods' fronts) are low-passed, a deliberate crease (over 25 degrees)
  // kept (car-kit smoothNormals): the strips lie as smooth arcs. Its shape, its triangles and the car on the road are as
  // they were (the stage's own build of the car))
  if (car === 'rossini-scarlatta') {
    const paint = model.getObjectByName('paint') as THREE.Mesh | undefined;
    if (paint) smoothNormals(paint.geometry, (p) => 1 - THREE.MathUtils.smoothstep(p.z, -1.5, -1.2), 8, 0.9);
  }
  // (cars round 2, 2026-12-16, the audit's item 8: the Rovente's cabin still drew black through the glass here, the
  // glass box on the Ultra stage luminance 0/0/20: its canopy keeps 86 % of the light out (car-shape HYPER glassTint)
  // over a silhouette cabin in near-black (car.ts SIL 'hyper', 0x141416), so even its courtesy light had nothing to
  // show. On the stage only, the Rovente now has a stronger, shorter-reach courtesy light, its silhouette cabin in its
  // own trim's tones (oxblood with its cream seats) and its glass at STAGE_CABIN.glass. Clones of the shared materials,
  // freed with the stage (keep), the same programs (colour and opacity are uniforms): the car on the road, its cabin
  // and its glass are as they were. Not the OC Hypercar (the review, the same day): its stage is the Founder Edition's
  // reveal, and seen in profile its lit seat backs and bulkhead rose over the roof line as a tan hump through the
  // upper glass, which the black room makes invisible; its stage stays as it was, with no courtesy light)
  const STAGE_CABIN: Partial<Record<string, { glass: number; interior: number; seats: number; light: [number, number, number] }>> = {
    'rossini-scarlatta': { glass: 0.6, interior: 0x5a1a1c, seats: 0x9c8868, light: [6, 1.15, -0.12] },
  };
  const sc = STAGE_CABIN[car];
  if (car !== FOUNDER_CAR) {
    const cabinLight = sc ? new THREE.PointLight(0xffe4c4, sc.light[0], sc.light[1], 2) : new THREE.PointLight(0xffe4c4, 3.4, 1.3, 2);
    cabinLight.position.set(0, sc ? 0.92 : 0.96, sc ? sc.light[2] : -0.12); model.add(cabinLight);
  }
  if (sc) {
    const twins = new Map<THREE.Material, THREE.Material>();
    const twin = (src: THREE.Material, set: (m: THREE.MeshStandardMaterial) => void) => {
      let m = twins.get(src);
      if (!m) { m = keep(src.clone()); m.onBeforeCompile = src.onBeforeCompile; m.customProgramCacheKey = src.customProgramCacheKey; set(m as THREE.MeshStandardMaterial); twins.set(src, m); }
      return m;
    };
    model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || Array.isArray(mesh.material)) return;
      if (mesh.name === 'glass') mesh.material = twin(mesh.material, (m) => { m.opacity = sc.glass; });
      else if (mesh.name === 'interior') mesh.material = twin(mesh.material, (m) => m.color.setHex(sc.interior));
      else if (mesh.name === 'seatSil') mesh.material = twin(mesh.material, (m) => m.color.setHex(sc.seats));
    });
  }

  // the room's lights, seen behind the car and in the floor
  const lightsMat = keep(new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }));
  const lights = new THREE.Mesh(keep(lightsGeometry()), lightsMat); scene.add(lights);
  // the environment the paint, the glass and the floor reflect: the same lights, bright, in a near-black room
  {
    const env = new THREE.Scene();
    env.background = new THREE.Color(0x030405);
    const bright = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.95, 1).multiplyScalar(7) });
    if (prism) bright.color.setHex(0xc5a4ff).multiplyScalar(7);
    const eg = lightsGeometry();
    env.add(new THREE.Mesh(eg, bright));
    // a long soft box over the car (the showroom key the sheet's hero shows in the bonnet) and a dim floor
    const box = new RoundedBoxGeometry(1.2, 0.05, 5.2, 2, 0.02); box.translate(-0.6, 4.2, 0);
    env.add(new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 0.95, 1).multiplyScalar(3) })));
    const fl = new THREE.CircleGeometry(20, 32); fl.rotateX(-Math.PI / 2);
    env.add(new THREE.Mesh(fl, new THREE.MeshBasicMaterial({ color: 0x07080a })));
    // (cars pass 2, the owner, 2026-12-02: "keep rdneidng the cars on display to make them look better") two large soft
    // panels, in the reflections only (off camera: they are not in the room the card shows): the flank the hero camera
    // sees mirrors the room behind the car on its left, near the horizon, where there were only the thin strips over
    // black, so every car's side read as a dark slab with a few lines; a broad soft panel there lays one long highlight
    // down each flank that follows its curve. A dimmer one at the front right does the same for the nose's face.
    const soft = softPanelTex();
    const panel = (dir: [number, number, number], d: number, w: number, h: number, k: number) => {
      const g = new THREE.PlaneGeometry(w, h), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: soft, color: new THREE.Color(0.92, 0.96, 1).multiplyScalar(k), side: THREE.DoubleSide }));
      m.position.set(...dir).normalize().multiplyScalar(d); m.lookAt(0, m.position.y, 0); env.add(m);
      return m;
    };
    const panels = [panel([-0.6, 0.07, 0.8], 11, 12, 5, 4), panel([0.62, 0.05, -0.78], 11, 7, 3.5, 2), panel([-0.8, 0.06, -0.6], 11, 8, 4, 2)];
    const pm = new THREE.PMREMGenerator(renderer);
    const rt = pm.fromScene(env, 0, 0.1, 60);
    pm.dispose(); eg.dispose(); box.dispose(); fl.dispose(); bright.dispose();
    for (const p of panels) { p.geometry.dispose(); (p.material as THREE.Material).dispose(); }
    soft.dispose();
    scene.environment = rt.texture; keep(rt);
  }
  // a cool fill from above, a key from the front left, a blue rim from behind, and the sweep: a bright light that
  // travels from the nose to the tail
  const hemi = new THREE.HemisphereLight(0x9fb4d0, 0x050608, 0.35); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xeef4ff, 1.6); key.position.set(-4, 6, -4); scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(prism ? 0xb16aff : 0x8fd0ff, 1.1); rim.position.set(3, 3, 7); scene.add(rim, rim.target);
  const sweep = new THREE.SpotLight(0xf2f8ff, 0, 20, 0.3, 0.55, 2); scene.add(sweep, sweep.target);

  const pose = (t: number, kind: RevealKind = 'reveal') => {
    let up: number, yaw: number, wake: number, s: number, ringK: number;
    if (kind === 'wake') {
      up = 1; yaw = 0; s = -1; ringK = smooth(0, 0.4, t); wake = wakeAt(t - 0.2);
      frame(1);
    } else {
      frame(smooth(1.5, 5.6, t));                              // the push-in, once the car is past broadside
      up = smooth(0, 1.1, t);                                  // the room comes up
      yaw = -2.1 * (1 - easeOut(t / 5.6));                      // the table turns it: rear three-quarter, side, then its hero angle
      ringK = smooth(0.3, 1.0, t);
      wake = wakeAt(t - 0.9);                                   // the car's lights wake once the room is up
      s = t >= 0.9 && t < 3.3 ? (t - 0.9) / 2.4 : -1;           // the sweep crosses from 0.9 s to 3.3 s
    }
    table.rotation.y = yaw - raised * 0.23;
    lightsMat.color.setHex(prism ? 0xb171ff : 0xffffff).multiplyScalar(0.25 + 2.2 * up);
    ringMat.color.setHex(prism ? 0x48ffd2 : FOUNDER_ICE.core).multiplyScalar(0.05 + 2.4 * ringK);
    glowMat.opacity = ringK;
    // while the sweep runs the key and the fill drop back, so its pool of light reads as it travels
    const dim = s >= 0 ? Math.sin(Math.PI * s) : 0;
    hemi.intensity = 0.35 * up * (1 - 0.5 * dim); key.intensity = 1.6 * up * (1 - 0.8 * dim); rim.intensity = 1.1 * up;
    if (s >= 0) {
      // a pool of light that runs over the car from the nose to the tail (in the room's frame, so it crosses whatever
      // side the table shows), high and a little toward the camera, brightest in the middle of its run
      const z = -4.2 + 8.4 * s;
      sweep.position.set(-2.2, 6.2, z - 1.2); sweep.target.position.set(0, 0.6, z); sweep.intensity = 120 * Math.sin(Math.PI * s);
    } else sweep.intensity = 0;
    return { exposure: 0.15 + 0.77 * up, wake, band: s >= 0 ? s : null };
  };
  pose(REVEAL_SECONDS);

  return {
    scene, camera, car: model, buildMs: Math.round(performance.now() - t0), pose,
    setDoors(amount) {
      raised = amount;   // (the frame makes room for them: a fitted body's own doors too, ultra/atelier.ts)
      if (look.doorMirror !== 'both') return;
      if (amount > 0) doors ??= addRoventeDoors(model, quality);
      doors?.set(amount);
    },
    dispose() {
      doors?.dispose();
      model.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
      for (const x of own) x.dispose();
      scene.clear();
    },
  };
}
