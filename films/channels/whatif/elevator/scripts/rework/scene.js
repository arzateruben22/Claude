// Possibility Lab: "What if you took an elevator into space?" — the 3D rework (example: the 62 mi beat).
// One real 3D world in km around a real-size Earth: the Earth/atmosphere/clouds are drawn by a ray-marched shader
// (earth.js, from view.html) behind a three.js foreground (the ribbon, the platform, the car, the 3D Mono, the tower),
// rendered around a floating origin at the camera so metres stay precise 6,500 km from Earth's centre.
// Every frame is a pure function of t:  seek(t) -> motion-blurred (sub-frame accumulation, 180 deg shutter),
// depth-of-field (eased rack focus), graded frame + the 2D explainer layer (ladder, labels, arrows, orbits).
import * as THREE from "three";
import { createRobot, makeEnv } from "/films/channels/whatif/set/robot.js";
import { EARTH_FS } from "./earth.js";

const W = 1920, H = 1080, FPS = 30, DUR = 42.0;
const Rp = 6371.0, GM = 398600.4418, MPH = 2236.936;
const CAR_ALT = 100.0;                                     // km = 62 mi
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const sm = (a, b, x) => { x = clamp01((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const ease = (x) => { x = clamp01(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const lerp = (a, b, k) => a + (b - a) * k;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------- renderer, targets
const canvas = document.getElementById("c");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, logarithmicDepthBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;
renderer.autoClear = false;
const rtSub = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
const rtAcc = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false });
const rtDepth = new THREE.WebGLRenderTarget(W, H, { depthTexture: new THREE.DepthTexture(W, H, THREE.FloatType) });
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); const qScene = new THREE.Scene(); qScene.add(quad); const qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const fsq = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(qScene, qCam); };
const VERT = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }";

// ---------------- background: Earth, atmosphere, clouds, the ribbon as a far line
const landImg = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = "/films/channels/whatif/longform/earth-spin/art/earth/land-mask-4096.png"; });
const landTex = new THREE.Texture(landImg); landTex.wrapS = THREE.RepeatWrapping; landTex.minFilter = THREE.LinearMipmapLinearFilter; landTex.generateMipmaps = true; landTex.flipY = false; landTex.needsUpdate = true;
const bgU = {
  R: { value: new THREE.Vector2(W, H) }, waves: { value: 0 }, far: { value: 0 }, expo: { value: 0.6 }, sunI: { value: 20 }, fog: { value: 0 }, drift: { value: 0 },
  tanHalf: { value: 0.4 }, ribTop: { value: 36000 }, ribGlow: { value: 1 }, camPos: { value: V(0, 0, 0) }, camR: { value: V(1, 0, 0) }, camU: { value: V(0, 1, 0) }, camF: { value: V(0, 0, -1) },
  sunD: { value: V(0.45, 0.45, 0.77).normalize() }, cOff: { value: V(3100, 0, -1700) }, land: { value: landTex }, lon0: { value: 7.5 * Math.PI / 180 },
};
const bgMat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: bgU, vertexShader: "in vec3 position; void main(){ gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader: EARTH_FS.replace("#version 300 es", ""), depthTest: false, depthWrite: false });

// ---------------- foreground world (km positions, drawn relative to the camera)
const fg = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, W / H, 0.05, 2e8);
fg.environment = makeEnv(renderer, { top: "#05070c", bot: "#2b4f8a", rim: "#6fb0ff", warm: "#ffd9a0", warmK: 1.0 });
const sun = new THREE.DirectionalLight(0xfff3e2, 3.0); fg.add(sun); fg.add(sun.target);
const earthFill = new THREE.HemisphereLight(0x9cc0ff, 0x2a4a80, 0.7); fg.add(earthFill);
const items = [];                                           // { obj, km: Vector3 (world position, km) }
const place = (obj, km) => { items.push({ obj, km: km.clone() }); fg.add(obj); return items[items.length - 1]; };

// the car: a white capsule hull (sphere shell with a round door facing +z), clamps and rollers on the ribbon
const car = new THREE.Group();
{
  const white = new THREE.MeshPhysicalMaterial({ color: "#eceef1", roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  const metal = new THREE.MeshPhysicalMaterial({ color: "#8d939b", roughness: 0.3, metalness: 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: "#26282c", roughness: 0.7 });
  const HR = 1.9, th0 = Math.asin(0.97 / HR);
  const shell = new THREE.Mesh(new THREE.SphereGeometry(HR, 96, 64, 0, Math.PI * 2, th0, Math.PI - th0), white);
  shell.rotation.x = Math.PI / 2; shell.position.z = -HR * Math.cos(th0); car.add(shell);
  const frame = new THREE.Mesh(new THREE.TorusGeometry(0.97, 0.08, 20, 96), metal); car.add(frame);
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.9, 64, 1, true), new THREE.MeshStandardMaterial({ color: "#d8cbb4", roughness: 0.8, side: THREE.BackSide }));
  inner.rotation.x = Math.PI / 2; inner.position.z = -0.45; car.add(inner);
  const back = new THREE.Mesh(new THREE.CircleGeometry(0.95, 64), new THREE.MeshStandardMaterial({ color: "#c2b293", roughness: 0.9 })); back.position.z = -0.9; car.add(back);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.95), metal); sill.position.set(0, -0.66, -0.42); car.add(sill);
  const lamp = new THREE.PointLight(0xffd7a0, 3, 3); lamp.position.set(0, 0.6, -0.5); car.add(lamp);
  for (const r of [1.32, 1.72]) { const zc = -HR * Math.cos(th0) + Math.sqrt(HR * HR - r * r); const sr = new THREE.Mesh(new THREE.TorusGeometry(r, 0.008, 6, 128), dark); sr.position.z = zc + 0.004; car.add(sr); }
  for (const s of [1, -1]) {   // clamps + rollers above and below
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.7, 24), metal); arm.position.set(0, s * 2.05, -0.75); car.add(arm);
    for (const x of [-0.16, 0.16]) { const rl = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.26, 32), dark); rl.rotation.z = Math.PI / 2; rl.position.set(x, s * 2.45, -0.75); car.add(rl); }
  }
  car.userData.scaleBox = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 0.5), new THREE.MeshPhysicalMaterial({ color: "#f2f2f4", roughness: 0.3, clearcoat: 0.8 }));
  car.userData.scaleBox.position.set(0, -0.6, 0.12); car.add(car.userData.scaleBox);
}
const carItem = place(car, V(0, Rp + CAR_ALT, 0));
// the ribbon close up: a flat bright band (metres) running through the car, plus the shader's far line
const ribbonMat = new THREE.MeshPhysicalMaterial({ color: "#c9ced8", roughness: 0.25, metalness: 0.7, emissive: new THREE.Color("#9aa2b0"), emissiveIntensity: 0.25 });
const ribLen = 4000; // m, centred on the item
const ribbonNear = new THREE.Mesh(new THREE.BoxGeometry(0.12, ribLen, 0.02), ribbonMat);
const ribbonItem = place(ribbonNear, V(0, Rp + CAR_ALT, -0.75 / 1000));
// the sea platform at the ribbon's foot
const plat = new THREE.Group();
{
  const conc = new THREE.MeshStandardMaterial({ color: "#a9a8a2", roughness: 0.85 });
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(45, 47, 3, 96), conc); deck.position.y = 7; plat.add(deck);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; const p = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 10, 24), conc); p.position.set(36 * Math.cos(a), 2, 36 * Math.sin(a)); plat.add(p); }
  const rail = new THREE.Mesh(new THREE.TorusGeometry(44, 0.12, 8, 160), new THREE.MeshStandardMaterial({ color: "#d8d8d8", metalness: 0.6, roughness: 0.3 })); rail.rotation.x = Math.PI / 2; rail.position.y = 9.6; plat.add(rail);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 4.5, 3.5, 40), new THREE.MeshStandardMaterial({ color: "#8a8f96", metalness: 0.5, roughness: 0.4 })); base.position.y = 10.2; plat.add(base);
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4000, 0.03), ribbonMat); band.position.y = 2010; plat.add(band);
}
const platItem = place(plat, V(0, Rp, 0));
// Mono
const bot = createRobot({ height: 1.0 }); const monoItem = place(bot.group, V(0, Rp + CAR_ALT, 0));
// Newton's tower (exaggerated: 1,200 km tall) for the cannonball explainer
const TOWER_H = 1200;
const tower = new THREE.Mesh(new THREE.CylinderGeometry(60000, 180000, TOWER_H * 1000, 32), new THREE.MeshStandardMaterial({ color: "#f1efe9", roughness: 0.6, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0.25 }));
const towerItem = place(tower, V(0, Rp + TOWER_H / 2, 0));

// ---------------- camera rig: keys of {t, tgt, cam} (km, or functions of t), Hermite with time-based tangents
const monoPos = (t) => { const s = monoState(t); return s.km; };
const carKm = V(0, Rp + CAR_ALT, 0);
const at = (base, m) => base.clone().add(new THREE.Vector3(m[0] / 1000, m[1] / 1000, m[2] / 1000));
const KEYS = [
  // swoop up the ribbon from the sea platform to the car at 62 mi (log-altitude path, a low grazing start)
  { t: 0.0, cam: () => V(0.11, Rp + 0.006, 0.17), tgt: () => V(0, Rp + 0.055, 0), fov: 46, focus: 0.2, ap: 4 },
  { t: 2.3, cam: () => V(0.06, Rp + 0.35, 0.09), tgt: () => V(0, Rp + 3, 0), fov: 46, focus: 1, ap: 0 },
  { t: 4.6, cam: () => V(0.03, Rp + 8, 0.05), tgt: () => V(0, Rp + 40, 0), fov: 44, focus: 1, ap: 0 },
  { t: 6.3, cam: () => V(0.022, Rp + 70, 0.035), tgt: () => V(0, Rp + CAR_ALT, 0), fov: 42, focus: 30, ap: 0 },
  { t: 8.8, cam: () => at(carKm, [9, -2.5, 14]), tgt: () => at(carKm, [0, 0.2, 0]), fov: 40, focus: 0.016, ap: 3 },
  { t: 10.6, cam: () => at(carKm, [3.2, 0.2, 5.6]), tgt: () => at(carKm, [0, -0.15, 0.4]), fov: 38, focus: 0.0062, ap: 6 },
  // he steps out and falls: the camera follows him down
  { t: 12.0, cam: () => at(carKm, [2.6, 0.6, 5.0]), tgt: (t) => monoPos(t), fov: 40, focus: 0.0055, ap: 7 },
  { t: 13.6, cam: (t) => at(monoPos(t), [2.0, 2.6, 4.2]), tgt: (t) => monoPos(t), fov: 42, focus: 0.0052, ap: 7 },
  { t: 15.4, cam: (t) => at(monoPos(t), [2.2, 4.5, 5.5]), tgt: (t) => monoPos(t), fov: 44, focus: 0.007, ap: 5 },
  // pull all the way back to the whole Earth, side view of the throw plane (above the pole)
  { t: 16.6, cam: (t) => at(monoPos(t), [60, 260, 340]), tgt: (t) => monoPos(t), fov: 44, focus: 0.4, ap: 0 },
  { t: 20.3, cam: () => V(-900, 2300, 33000), tgt: () => V(0, 1500, 0), fov: 40, focus: 1e5, ap: 0 },
  // the cannonball explainer: a slow drift
  { t: 25.0, cam: () => V(-400, 2600, 31500), tgt: () => V(400, 1500, 0), fov: 40, focus: 1e5, ap: 0 },
  { t: 31.0, cam: () => V(300, 3200, 30000), tgt: () => V(700, 1800, 0), fov: 40, focus: 1e5, ap: 0 },
  // the two speeds: push in to the top of the Earth
  { t: 33.5, cam: () => V(1200, 5600, 16500), tgt: () => V(900, 5200, 0), fov: 38, focus: 1e5, ap: 0 },
  { t: 37.0, cam: () => V(1500, 5500, 14500), tgt: () => V(1100, 5300, 0), fov: 38, focus: 1e5, ap: 0 },
  // tease: pull back over the pole, the Earth spins and the ribbon's top swings round
  { t: 39.5, cam: () => V(0, 0, 105000), tgt: () => V(0, 0, 0), fov: 40, focus: 1e6, ap: 0 },
  { t: 42.0, cam: () => V(0, 0, 118000), tgt: () => V(0, 0, 0), fov: 40, focus: 1e6, ap: 0 },
];
const LOGPOS = (v) => v;                                     // positions interpolated linearly in km (keys chosen log-spaced)
function hermite(p0, p1, m0, m1, h, s) {
  const s2 = s * s, s3 = s2 * s;
  return p0.clone().multiplyScalar(2 * s3 - 3 * s2 + 1).add(m0.clone().multiplyScalar(h * (s3 - 2 * s2 + s)))
    .add(p1.clone().multiplyScalar(-2 * s3 + 3 * s2)).add(m1.clone().multiplyScalar(h * (s3 - s2)));
}
function limitTan(p0, p1, p2, t0, t1, t2) {
  // centred tangent, shortened so the curve cannot overshoot the slower neighbouring segment (no wobble, no stop)
  const m = p2.clone().sub(p0).divideScalar(t2 - t0);
  const v0 = p1.clone().sub(p0).length() / (t1 - t0), v1 = p2.clone().sub(p1).length() / (t2 - t1);
  const lim = 1.5 * Math.min(v0, v1); const L = m.length(); if (L > lim && L > 0) m.multiplyScalar(lim / L);
  return m;
}
function keyVal(k, field, t) { const v = k[field]; return typeof v === "function" ? v(t) : v; }
function interpVec(field, t) {
  let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1].t <= t) i++;
  const a = KEYS[i], b = KEYS[i + 1], s = clamp01((t - a.t) / (b.t - a.t)), h = b.t - a.t;
  const pa = keyVal(a, field, t), pb = keyVal(b, field, t);
  const tan = (j) => { if (j === 0 || j === KEYS.length - 1) return new THREE.Vector3();
    const k0 = KEYS[j - 1], k1 = KEYS[j + 1], kj = KEYS[j];
    return limitTan(keyVal(k0, field, t), keyVal(kj, field, t), keyVal(k1, field, t), k0.t, kj.t, k1.t); };
  // altitude-like scaling: interpolate positions in a log-radial space so the swoop speed feels even
  return hermite(pa, pb, tan(i), tan(i + 1), h, s);
}
function interpNum(field, t, log = false) {
  let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1].t <= t) i++;
  const f = (k) => (log ? Math.log(k[field]) : k[field]);
  const a = KEYS[i], b = KEYS[i + 1], s = clamp01((t - a.t) / (b.t - a.t)), h = b.t - a.t;
  const tan = (j) => { if (j === 0 || j === KEYS.length - 1) return 0; return (f(KEYS[j + 1]) - f(KEYS[j - 1])) / (KEYS[j + 1].t - KEYS[j - 1].t); };
  const s2 = s * s, s3 = s2 * s;
  const v = f(a) * (2 * s3 - 3 * s2 + 1) + tan(i) * h * (s3 - 2 * s2 + s) + f(b) * (-2 * s3 + 3 * s2) + tan(i + 1) * h * (s3 - s2);
  return log ? Math.exp(v) : v;
}
// the swoop (t < 8.2) runs on log-altitude: remap the cam/tgt altitude through log space for an even feel
function camState(t) {
  let cam, tgt;
  if (t < 8.8) {
    // altitude on a 'logit' scale: log(height) near the sea, -log(distance to the car) near the car -> an even swoop
    // that glides into the car instead of slamming into it
    const HC = CAR_ALT + 0.02;
    const L = (y) => { const a = Math.min(Math.max(y - Rp, 1e-4), HC - 1e-5); return Math.log(a) - Math.log(HC - a); };
    const E = (l) => Rp + HC / (1 + Math.exp(-l));
    const sub = KEYS.slice(0, 5).map((k) => ({ t: k.t, c: k.cam(t), g: k.tgt(t) }));
    const enc = (v) => V(v.x, L(v.y), v.z), dec = (v) => V(v.x, E(v.y), v.z);
    const it = (fld) => { let i = 0; while (i < sub.length - 2 && sub[i + 1].t <= t) i++;
      const a = sub[i], b = sub[i + 1], s = clamp01((t - a.t) / (b.t - a.t)), h = b.t - a.t;
      const tan = (j) => (j === 0 || j === sub.length - 1) ? new THREE.Vector3() : limitTan(enc(sub[j - 1][fld]), enc(sub[j][fld]), enc(sub[j + 1][fld]), sub[j - 1].t, sub[j].t, sub[j + 1].t);
      return dec(hermite(enc(a[fld]), enc(b[fld]), tan(i), tan(i + 1), h, s)); };
    cam = it("c"); tgt = it("g");
  } else { cam = interpVec("cam", t); tgt = interpVec("tgt", t);
    if (t > 16.6 && t < 20.3) {
      // the big pull-back, in two calm moves: (A) straight up above Mono, looking down, log distance 0.4 -> 26,000 km;
      // (B) once the Earth is whole, swing over to above the North Pole (the cannonball's side view)
      const m = monoPos(Math.min(t, 17.4)), mUp = m.clone().normalize();
      const c0 = keyVal(KEYS.find((k) => k.t === 16.6), "cam", t), c2 = keyVal(KEYS.find((k) => k.t === 20.3), "cam", t), g2 = keyVal(KEYS.find((k) => k.t === 20.3), "tgt", t);
      const ua = clamp01((t - 16.6) / 2.4), ea = ua * ua * ua * (ua * (ua * 6 - 15) + 10);
      const ub = clamp01((t - 18.2) / 2.1), eb = ub * ub * (3 - 2 * ub);
      const dir0 = c0.clone().sub(m).normalize(), dirUp = mUp.clone().add(V(0, 0, 0.35)).normalize();
      const d = Math.exp(Math.log(c0.distanceTo(m)) + (Math.log(26000) - Math.log(c0.distanceTo(m))) * ea);
      const camA = m.clone().add(dir0.clone().lerp(dirUp, sm(0, 0.6, ea)).normalize().multiplyScalar(d));
      cam = camA.lerp(c2, eb);
      tgt = m.clone().lerp(g2, eb);   // stay on Mono while pulling out; hand over only in the swing to the pole
    } }
  const fov = interpNum("fov", t), focus = interpNum("focus", t, true), ap = Math.max(0, interpNum("ap", t));
  // up: local vertical near the ribbon, screen-up = +y for the far views
  return { cam, tgt, fov, focus, ap };
}

// ---------------- Mono: on the scale in the doorway, steps out, falls (real g at 62 mi: 96.9% of 9.81 m/s^2)
const G62 = 9.81 * 0.969;
function monoState(t) {
  const base = at(carKm, [0, -0.6 + 0.035 + 0.0, 0.12]);         // standing on the scale
  const step = sm(11.3, 12.3, t), hang = t >= 12.3 && t < 12.9, ft = Math.max(0, t - 12.9);
  const km = base.clone().add(new THREE.Vector3(0, (0.12 * Math.sin(Math.PI * step)) / 1000, (step * 1.25) / 1000));
  km.y -= (0.5 * G62 * ft * ft) / 1000; km.z += (0.4 * ft) / 1000;
  const flail = Math.sin(t * 8.5) * clamp01(ft * 2);
  const spin = ft * 1.1;
  let expr = "neutral";
  if (t > 9.6 && t < 11.0) expr = "awe"; if (t > 12.1) expr = "wide";
  if (Math.abs(t - 10.9) < 0.07 || Math.abs(t - 8.6) < 0.07) expr = "blink";
  const pose = {
    armL: { z: lerp(0.35, 2.2, sm(12.2, 12.8, t)) + 0.6 * flail, e: 0.3 }, armR: { z: lerp(0.35, 2.0, sm(12.2, 12.8, t)) - 0.6 * flail, e: 0.4 },
    legL: { x: -0.35 * step + 0.45 * flail, k: 0.3 }, legR: { x: 0.3 * step - 0.45 * flail, k: 0.25 },
    head: { x: lerp(-0.05, 0.45, sm(9.8, 10.8, t)) * (1 - sm(11.2, 11.8, t)) + 0.3 * step - 0.3 * clamp01(ft), y: 0.25 * Math.sin(t * 0.7) * (1 - step) },
    lean: 0.15 * step + spin * 0.6, tilt: spin * 0.35, yaw: 0.0 + spin * 0.25, expr, rise: 0.005 * Math.sin(t * 2.2) };
  return { km, pose, visible: t < 19.5 };
}

// ---------------- the cannonball (Newton's tower): three throws, integrated with real gravity
const R0 = Rp + TOWER_H, VC = Math.sqrt(GM / R0);
function trajectory(v) {
  const pts = []; let x = 0, y = R0, vx = v, vy = 0, dt = 2.0, tt = 0;
  for (let i = 0; i < 40000; i++) {
    pts.push([x, y, tt]);
    const f = (px, py) => { const r = Math.hypot(px, py); return [-GM * px / r ** 3, -GM * py / r ** 3]; };
    const [ax1, ay1] = f(x, y), [ax2, ay2] = f(x + vx * dt / 2, y + vy * dt / 2), [ax3, ay3] = f(x + (vx + ax2 * dt / 2) * dt / 2, y + (vy + ay2 * dt / 2) * dt / 2);
    const [ax4, ay4] = f(x + (vx + ax3 * dt / 2) * dt, y + (vy + ay3 * dt / 2) * dt);
    x += dt * (vx + dt / 6 * (ax1 + ax2 + ax3)); y += dt * (vy + dt / 6 * (ay1 + ay2 + ay3));
    vx += dt / 6 * (ax1 + 2 * ax2 + 2 * ax3 + ax4); vy += dt / 6 * (ay1 + 2 * ay2 + 2 * ay3 + ay4); tt += dt;
    if (Math.hypot(x, y) < Rp) { pts.push([x, y, tt]); break; }
    if (i > 10 && Math.atan2(x, y) < 0 && Math.atan2(pts[pts.length - 2][0], pts[pts.length - 2][1]) > 0 && x < 0) break;   // one lap
  }
  return pts;
}
const THROWS = [
  { v: 0.42 * VC, t0: 20.6, dur: 2.6, label: "Slow: it falls close", land: true },
  { v: 0.78 * VC, t0: 23.6, dur: 3.2, label: "Faster: it lands farther", land: true },
  { v: VC, t0: 27.2, dur: 4.6, label: "Fast enough: it falls AROUND the Earth.", label2: "It never lands. That's an orbit!", land: false },
].map((th) => ({ ...th, pts: trajectory(th.v) }));

// ---------------- post: accumulate -> depth of field -> grade
const accMat = new THREE.ShaderMaterial({ uniforms: { tex: { value: null }, w: { value: 1 } }, vertexShader: VERT,
  fragmentShader: "uniform sampler2D tex; uniform float w; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(tex, vUv).rgb * w, 1.0); }",
  blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true });
const postMat = new THREE.ShaderMaterial({
  uniforms: { tCol: { value: null }, tDepth: { value: null }, focus: { value: 1 }, ap: { value: 0 }, texel: { value: new THREE.Vector2(1 / W, 1 / H) }, seed: { value: 0 }, logF: { value: Math.log2(2e8 + 1) } },
  vertexShader: VERT,
  fragmentShader: `uniform sampler2D tCol, tDepth; uniform float focus, ap, seed, logF; uniform vec2 texel; varying vec2 vUv;
    float viewZ(vec2 uv){ float d = texture2D(tDepth, uv).x; if (d >= 0.99999) return 1e12; return exp2(d * logF) - 1.0; }  // log depth -> metres
    float coc(float z){ return clamp(ap * abs(1.0 - focus / z), 0.0, 14.0); }
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + seed) * 43758.5453); }
    void main(){
      float zc = viewZ(vUv); float c0 = coc(zc);
      vec3 acc = texture2D(tCol, vUv).rgb; float wsum = 1.0;
      if (ap > 0.01) {
        const int N = 28; float ga = 2.39996;
        for (int i = 1; i <= N; i++) { float r = sqrt(float(i) / float(N)); float a = float(i) * ga;
          vec2 o = vec2(cos(a), sin(a)) * r * 14.0; vec2 uv = vUv + o * texel;
          float zs = viewZ(uv); float cs = coc(zs); float need = r * 14.0;
          float wgt = (cs >= need ? 1.0 : 0.0) * (zs >= zc - 0.5 ? (c0 >= need ? 1.0 : 0.0) : 1.0);
          acc += texture2D(tCol, uv).rgb * wgt; wsum += wgt; }
      }
      vec3 col = acc / wsum;
      col = clamp((col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14), 0.0, 1.0); col = pow(col, vec3(1.0 / 2.2));
      vec2 q = vUv - 0.5; col *= 1.0 - 0.28 * dot(q, q) * 1.6;              // soft vignette
      col += (h(gl_FragCoord.xy) - 0.5) * 0.012;                           // fine grain (no flicker banding)
      gl_FragColor = vec4(col, 1.0); }`,
  depthTest: false, depthWrite: false });
const copyMat = new THREE.ShaderMaterial({ uniforms: { tex: { value: null } }, vertexShader: VERT, fragmentShader: "uniform sampler2D tex; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tex, vUv); }" });

// ---------------- apply the world state at time t (camera, floating origin, Mono, lights, shader uniforms)
const camKmNow = new THREE.Vector3(); let RZ = new THREE.Matrix4();
function apply(t) {
  const C = camState(t);
  const fwd = C.tgt.clone().sub(C.cam).normalize();
  // screen-up = world +y projected; only when looking (almost) straight up/down does it hand over to -z (no roll whips)
  const vert = fwd.y > 0 ? Math.pow(fwd.y, 6) : sm(0.985, 0.9995, -fwd.y);
  const upW = V(0, 1, 0).lerp(V(0, 0, -1), vert).normalize();
  // tease: the camera (and the Sun) turn opposite the Earth's spin, so the Earth + ribbon appear to spin
  const spin = t > 38.0 ? 2 * Math.PI * 0.55 * Math.pow(clamp01((t - 38.0) / 4.0), 1.6) * 2.2 : 0;
  const rz = new THREE.Matrix4().makeRotationZ(spin);   // seen from above the north pole: counter-clockwise
  const cam = C.cam.clone().applyMatrix4(rz), f2 = fwd.clone().applyMatrix4(rz), u2 = upW.clone().applyMatrix4(rz);
  const right = f2.clone().cross(u2).normalize(), up = right.clone().cross(f2).normalize();
  camKmNow.copy(cam); RZ = rz;
  camera.fov = C.fov; camera.position.set(0, 0, 0); camera.up.copy(up); camera.lookAt(f2); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(C.fov) / 2);
  Object.assign(bgU.tanHalf, { value: tanHalf }); bgU.camPos.value.copy(cam); bgU.camR.value.copy(right); bgU.camU.value.copy(up); bgU.camF.value.copy(f2);
  const alt = cam.length() - Rp;
  bgU.far.value = sm(110, 2500, alt); bgU.expo.value = 0.6 - 0.27 * sm(15, 160, alt); bgU.waves.value = alt < 2.5 ? 1 : 0;
  bgU.drift.value = t * 0.03; bgU.fog.value = 0;
  const sunBase = V(0.45, 0.45, 0.77).normalize(); bgU.sunD.value.copy(sunBase.clone().applyMatrix4(rz));
  bgU.ribTop.value = lerp(36000, 36000, 1); bgU.ribGlow.value = 1;
  sun.position.copy(bgU.sunD.value).multiplyScalar(100); sun.target.position.set(0, 0, 0);
  // Mono
  const M = monoState(t); bot.set(M.pose); bot.group.rotation.set(0, 0, 0); monoItem.km.copy(M.km); bot.group.visible = M.visible;
  // everything relative to the camera, in metres (rotated with the spin for the tease)
  for (const it of items) { const p = it.km.clone().applyMatrix4(rz).sub(cam).multiplyScalar(1000); it.obj.position.copy(p); it.obj.rotation.z = -spin; }
  bot.group.rotation.set(M.pose.lean || 0, 0, 0);
  tower.visible = t > 19.2 && t < 38.8; tower.material.opacity = 1;
  car.userData.scaleBox.visible = t < 13.0;
  platItem.obj.visible = t < 6.0; carItem.obj.visible = t < 19.5; ribbonItem.obj.visible = t < 19.5;
  return C;
}

// ---------------- the 2D explainer layer
const ov = document.getElementById("ov"); const g2 = ov.getContext("2d");
const COL = { chalk: "#F4F2EC", chalk2: "#A7AAB2", marker: "#EB63FF", assume: "#3DDC84", anchor: "#4DA3FF", graphite: "#171A1E", surface: "#25282E" };
function project(km) { const p = km.clone().applyMatrix4(RZ).sub(camKmNow).multiplyScalar(1000).project(camera); return { x: (p.x + 1) / 2 * W, y: (1 - p.y) / 2 * H, z: p.z }; }
function projectRaw(km) { const p = km.clone().sub(camKmNow).multiplyScalar(1000).project(camera); return { x: (p.x + 1) / 2 * W, y: (1 - p.y) / 2 * H, z: p.z }; }
function rrect(x, y, w, h, r) { g2.beginPath(); g2.roundRect(x, y, w, h, r); }
function pill(text, x, y, o = {}) {
  const a = o.alpha ?? 1; if (a <= 0.003) return; g2.save(); g2.globalAlpha = a;
  g2.font = `${o.weight || 650} ${o.size || 44}px Figtree`; const tw = g2.measureText(text).width; const pad = o.pad || 30, hh = (o.size || 44) * 1.75;
  const x0 = o.align === "left" ? x : x - tw / 2 - pad;
  g2.fillStyle = "rgba(23,26,30,0.78)"; rrect(x0, y - hh / 2, tw + 2 * pad, hh, 16); g2.fill();
  g2.fillStyle = o.color || COL.chalk; g2.textBaseline = "middle"; g2.fillText(text, x0 + pad, y + 2); g2.restore();
}
function bigLine(text, x, y, size, color, alpha, font = "Bricolage Grotesque", weight = 800) {
  if (alpha <= 0.003) return; g2.save(); g2.globalAlpha = alpha; g2.font = `${weight} ${size}px "${font}"`; g2.textAlign = "center"; g2.textBaseline = "middle";
  g2.shadowColor = "rgba(0,0,0,0.55)"; g2.shadowBlur = 24; g2.fillStyle = color; g2.fillText(text, x, y); g2.restore();
}
const fade = (t, a, b, r = 0.45) => sm(a - r, a + r * 0.2, t) * (1 - sm(b - r * 0.2, b + r, t));
function ladder(t, C) {
  const a = fade(t, 0.6, 15.8, 0.6); if (a <= 0) return;
  const x = 120, yTop = 150, yBot = 930, hmin = 0.01, hmax = 30000;
  const Y = (mi) => yBot - (Math.log10(Math.max(mi, hmin)) - Math.log10(hmin)) / (Math.log10(hmax) - Math.log10(hmin)) * (yBot - yTop);
  g2.save(); g2.globalAlpha = a;
  g2.fillStyle = "rgba(23,26,30,0.55)"; rrect(x - 34, yTop - 40, 330, yBot - yTop + 80, 22); g2.fill();
  const grd = g2.createLinearGradient(0, yBot, 0, yTop); grd.addColorStop(0, "#5fb4ff"); grd.addColorStop(0.45, "#2a4a9a"); grd.addColorStop(1, "#05060c");
  g2.fillStyle = grd; rrect(x - 7, yTop, 14, yBot - yTop, 7); g2.fill();
  const marks = [[1.5, "clouds"], [7, "airliners"], [62, "space starts here"], [250, "space station"], [22236, "the top"]];
  g2.font = "600 26px Figtree"; g2.textBaseline = "middle";
  for (const [mi, lab] of marks) { const y = Y(mi); g2.fillStyle = COL.chalk2; g2.fillRect(x + 12, y - 1, 18, 2); g2.fillStyle = mi === 62 ? COL.chalk : COL.chalk2; g2.fillText(lab, x + 40, y); }
  // the dot: the camera's height while we climb, then the car's
  const mi = Math.min(62, Math.max(0.001, (camKmNow.length() - Rp) / 1.609344));
  const y = Y(t < 8.8 ? mi : 62);
  g2.shadowColor = COL.marker; g2.shadowBlur = 18; g2.fillStyle = COL.marker; g2.beginPath(); g2.arc(x, y, 13, 0, 7); g2.fill(); g2.restore();
}
function arrow(x0, y0, x1, y1, color, width, alpha) {
  if (alpha <= 0.003 || Math.hypot(x1 - x0, y1 - y0) < 2) return; g2.save(); g2.globalAlpha = alpha; g2.strokeStyle = color; g2.fillStyle = color; g2.lineWidth = width; g2.lineCap = "round";
  const a = Math.atan2(y1 - y0, x1 - x0), hl = width * 3.2;
  g2.shadowColor = color; g2.shadowBlur = 16; g2.beginPath(); g2.moveTo(x0, y0); g2.lineTo(x1 - Math.cos(a) * hl * 0.6, y1 - Math.sin(a) * hl * 0.6); g2.stroke();
  g2.beginPath(); g2.moveTo(x1, y1); g2.lineTo(x1 - Math.cos(a - 0.45) * hl, y1 - Math.sin(a - 0.45) * hl); g2.lineTo(x1 - Math.cos(a + 0.45) * hl, y1 - Math.sin(a + 0.45) * hl); g2.closePath(); g2.fill(); g2.restore();
}
function drawThrows(t) {
  const a0 = fade(t, 20.0, 33.6, 0.6); if (a0 <= 0) return;
  const top = project(V(0, R0, 0));
  THROWS.forEach((th, k) => {
    const u = clamp01((t - th.t0) / th.dur); if (t < th.t0 - 0.2) return;
    const T = th.pts[th.pts.length - 1][2]; const tn = u * T;
    const pts = th.pts.filter((p) => p[2] <= tn).map((p) => project(V(p[0], p[1], 0)));
    const dim = k < 2 && t > THROWS[k + 1].t0 ? 0.45 : 1;
    g2.save(); g2.globalAlpha = a0 * dim; g2.lineWidth = 5; g2.lineCap = "round"; g2.lineJoin = "round";
    g2.strokeStyle = k === 2 ? COL.marker : COL.chalk; g2.shadowColor = g2.strokeStyle; g2.shadowBlur = 14;
    g2.beginPath(); pts.forEach((p, i) => (i ? g2.lineTo(p.x, p.y) : g2.moveTo(p.x, p.y))); g2.stroke();
    const last = pts[pts.length - 1] || top;
    g2.fillStyle = "#ffffff"; g2.beginPath(); g2.arc(last.x, last.y, 11, 0, 7); g2.fill();
    if (th.land && u >= 1) { g2.globalAlpha = a0 * dim * (1 - clamp01((t - th.t0 - th.dur) / 0.6)) * 0.8; g2.strokeStyle = "#ffffff"; g2.lineWidth = 3; g2.beginPath(); g2.arc(last.x, last.y, 11 + 30 * clamp01((t - th.t0 - th.dur) / 0.6), 0, 7); g2.stroke(); }
    g2.restore();
    // keep the third ball going round
    if (k === 2 && u >= 1) { const lap = ((t - th.t0 - th.dur) / th.dur) % 1; const i = Math.floor(lap * (th.pts.length - 1)); const p = project(V(th.pts[i][0], th.pts[i][1], 0));
      g2.save(); g2.globalAlpha = a0; g2.fillStyle = "#fff"; g2.shadowColor = COL.marker; g2.shadowBlur = 20; g2.beginPath(); g2.arc(p.x, p.y, 11, 0, 7); g2.fill(); g2.restore(); }
  });
  // one idea at a time: the captions
  pill(THROWS[0].label, W / 2, 930, { alpha: fade(t, 21.4, 23.5) });
  pill(THROWS[1].label, W / 2, 930, { alpha: fade(t, 24.6, 26.9) });
  pill(THROWS[2].label, W / 2, 900, { alpha: fade(t, 28.8, 33.2), size: 48 });
  pill(THROWS[2].label2, W / 2, 1000, { alpha: fade(t, 30.0, 33.2), size: 40, color: COL.marker });
  pill("Newton's cannonball: throw a ball sideways from a very tall tower", W / 2, 120, { alpha: fade(t, 19.8, 23.4), size: 36 });
}
function speeds(t) {
  const a = fade(t, 33.6, 38.6, 0.5); if (a <= 0) return;
  const p = project(V(0, Rp + CAR_ALT, 0)); const L = 760;
  const need = L * sm(34.0, 35.6, t), slow = L * (1056 / 17556) * sm(34.8, 35.6, t);
  arrow(p.x, p.y - 40, p.x + need, p.y - 40, COL.marker, 14, a);
  arrow(p.x, p.y + 40, p.x + slow, p.y + 40, COL.chalk, 14, a);
  bigLine("17,500 mph", p.x + need * 0.55, p.y - 160, 92, COL.marker, a * sm(35.0, 35.6, t));
  pill("needed to stay up", p.x + need * 0.55, p.y - 245, { alpha: a * sm(35.2, 35.8, t), size: 34 });
  pill("the elevator: about 1,000 mph", p.x + 40, p.y + 120, { alpha: a * sm(35.6, 36.2, t), size: 34, align: "left" });
  pill("Way too slow, so he falls.", W / 2, 960, { alpha: a * sm(36.2, 36.8, t), size: 50, color: COL.chalk });
  g2.save(); g2.globalAlpha = a; g2.fillStyle = "#fff"; g2.shadowColor = "#fff"; g2.shadowBlur = 12; g2.beginPath(); g2.arc(p.x, p.y, 9, 0, 7); g2.fill(); g2.restore();
}
const tease = { trail: [] };
function teaseDraw(t) {
  const a = sm(38.4, 39.4, t); if (a <= 0) return;
  // the ribbon top (22,236 mi up) in the Earth's frame: projected through the spinning camera
  const top = project(V(0, Rp + 35786, 0)), foot = project(V(0, Rp, 0));
  const spinA = t > 38.0 ? 2 * Math.PI * 0.55 * Math.pow(clamp01((t - 38.0) / 4.0), 1.6) * 2.2 : 0;
  const c = projectRaw(V(0, 0, 0)); const rpx = Math.hypot(top.x - c.x, top.y - c.y);
  g2.save(); g2.globalAlpha = a * 0.35; g2.strokeStyle = COL.chalk2; g2.setLineDash([10, 14]); g2.lineWidth = 3; g2.beginPath(); g2.arc(c.x, c.y, rpx, 0, 7); g2.stroke(); g2.setLineDash([]);
  g2.globalAlpha = a; g2.strokeStyle = COL.marker; g2.lineWidth = 6; g2.shadowColor = COL.marker; g2.shadowBlur = 16; g2.beginPath();
  const n = 96, sw = Math.min(spinA, 6.2);
  for (let i = 0; i <= n; i++) { const s2 = spinA - sw + sw * i / n; const q = projectRaw(V(0, Rp + 35786, 0).applyMatrix4(new THREE.Matrix4().makeRotationZ(s2))); i ? g2.lineTo(q.x, q.y) : g2.moveTo(q.x, q.y); }
  g2.stroke(); g2.fillStyle = "#fff"; g2.beginPath(); g2.arc(top.x, top.y, 12, 0, 7); g2.fill(); g2.restore();
  pill("Spin a rope: the far end swings around fastest.", W / 2, 940, { alpha: fade(t, 39.4, 42.5), size: 46 });
  pill("Next: why the top of the ribbon works", W / 2, 120, { alpha: fade(t, 40.2, 42.5), size: 36, color: COL.chalk2 });
}
function scaleDial(t) {
  const a = fade(t, 9.7, 12.4, 0.4); if (a <= 0) return;
  const p = project(at(carKm, [0, -0.6, 0.12]));
  const cx = W - 300, cy = 330, R = 120;
  g2.save(); g2.globalAlpha = a; g2.fillStyle = "rgba(23,26,30,0.8)"; g2.beginPath(); g2.arc(cx, cy, R + 26, 0, 7); g2.fill();
  g2.strokeStyle = COL.chalk2; g2.lineWidth = 4; g2.beginPath(); g2.arc(cx, cy, R, Math.PI * 0.8, Math.PI * 2.2); g2.stroke();
  g2.strokeStyle = COL.marker; g2.beginPath(); g2.arc(cx, cy, R, Math.PI * 2.2 - 0.05, Math.PI * 2.2 + 0.0); g2.stroke();
  const frac = lerp(1.0, 0.969, sm(10.0, 10.8, t)); const ang = Math.PI * 0.8 + frac * Math.PI * 1.4;
  g2.strokeStyle = COL.chalk; g2.lineWidth = 6; g2.lineCap = "round"; g2.beginPath(); g2.moveTo(cx, cy); g2.lineTo(cx + Math.cos(ang) * (R - 18), cy + Math.sin(ang) * (R - 18)); g2.stroke();
  g2.font = "800 64px 'Bricolage Grotesque'"; g2.textAlign = "center"; g2.fillStyle = COL.marker; g2.fillText(`${Math.round(frac * 100)}%`, cx, cy + 70);
  g2.font = "600 24px Figtree"; g2.fillStyle = COL.chalk2; g2.fillText("of his weight on the ground", cx, cy + 108); g2.restore();
  pill("He still weighs almost the same!", W / 2, 960, { alpha: fade(t, 10.4, 12.6), size: 48 });
}
function badges(t) {
  g2.save(); g2.font = "600 22px 'JetBrains Mono'"; g2.textBaseline = "middle"; let x = 48; const y = H - 52;
  for (const b of ["∴ assume: climbs at 200 mph", "Thought experiment"]) {
    const txt = b.replace("∴ ", ""); const w = g2.measureText(txt).width + (b.startsWith("∴") ? 52 : 30);
    g2.fillStyle = "rgba(23,26,30,0.72)"; rrect(x, y - 21, w, 42, 8); g2.fill(); g2.strokeStyle = COL.assume; g2.lineWidth = 2; g2.stroke();
    g2.fillStyle = COL.assume; let tx = x + 15;
    if (b.startsWith("∴")) { for (const [dx, dy] of [[1, -5], [13, -5], [7, 6]]) { g2.beginPath(); g2.arc(tx + dx, y + dy, 2.8, 0, 7); g2.fill(); } tx += 24; }
    g2.fillText(txt, tx, y + 1); x += w + 14; }
  g2.restore();
}
function overlay(t, C) {
  g2.clearRect(0, 0, W, H);
  ladder(t, C);
  bigLine("62 miles up", W / 2, 150, 110, COL.chalk, fade(t, 7.6, 10.0, 0.6));
  pill("space starts here", W / 2, 245, { alpha: fade(t, 8.2, 10.0, 0.6), size: 38, color: COL.marker });
  scaleDial(t);
  pill("He steps out… and falls!", W / 2, 960, { alpha: fade(t, 13.0, 16.4), size: 52 });
  drawThrows(t); speeds(t); teaseDraw(t); badges(t);
}

// ---------------- motion-adaptive sample count (screen motion of a few probe points over one frame)
function screenSpeed(t) {
  const probes = (tt) => { apply(tt); return [monoState(tt).km, carKm, V(0, Rp + 1, 0), V(0, 0, 0)].map(project); };
  const a = probes(t - 0.5 / FPS), b = probes(t + 0.5 / FPS);
  let m = 0; a.forEach((p, i) => { if (p.z < 1 && b[i].z < 1 && Math.abs(p.x - W / 2) < W && Math.abs(p.y - H / 2) < H) m = Math.max(m, Math.hypot(b[i].x - p.x, b[i].y - p.y)); });
  // rotation: how far the view centre turns
  apply(t - 0.5 / FPS); const f0 = camera.getWorldDirection(new THREE.Vector3()); apply(t + 0.5 / FPS); const f1 = camera.getWorldDirection(new THREE.Vector3());
  const rot = f0.angleTo(f1) / THREE.MathUtils.degToRad(camera.fov) * H;
  // streaming scenery: camera speed over the distance to the nearest surface (cloud deck or ground)
  apply(t - 0.5 / FPS); const c0 = camKmNow.clone(); apply(t + 0.5 / FPS); const c1 = camKmNow.clone();
  const alt = c1.length() - Rp, dnear = Math.max(0.03, Math.min(Math.abs(alt - 2.6), alt));
  const stream = c1.distanceTo(c0) / dnear / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * H / 2 * 0.5;
  return Math.max(m, rot, stream);
}

window.seek = (frame, kmax = 8) => {
  const t = frame / FPS;
  const sp = screenSpeed(t);
  const K = Math.max(1, Math.min(t > 15.8 && t < 20.5 ? 24 : kmax, Math.ceil(sp / 5)));   // ~6 px per sub-sample
  renderer.setRenderTarget(rtAcc); renderer.setClearColor(0x000000, 0); renderer.clear(true, false, false);
  const shutter = 0.5 / FPS;                                  // 180 degrees
  for (let s = 0; s < K; s++) {
    const ts = Math.min(DUR, Math.max(0, t + (K > 1 ? ((s + 0.5) / K - 0.5) * shutter : 0)));
    apply(ts);
    renderer.setRenderTarget(rtSub); renderer.setClearColor(0x000000, 1); renderer.clear(true, true, true);
    quad.material = bgMat; renderer.render(qScene, qCam);   // linear HDR radiance
    renderer.clearDepth(); renderer.render(fg, camera);
    accMat.uniforms.tex.value = rtSub.texture; accMat.uniforms.w.value = 1 / K;
    fsq(accMat, rtAcc);
  }
  // centre-time depth + focus for the depth of field
  const C = apply(t);
  renderer.setRenderTarget(rtDepth); renderer.setClearColor(0x000000, 1); renderer.clear(true, true, true); renderer.render(fg, camera);
  postMat.uniforms.tCol.value = rtAcc.texture; postMat.uniforms.tDepth.value = rtDepth.depthTexture;
  postMat.uniforms.focus.value = C.focus * 1000; postMat.uniforms.ap.value = C.ap; postMat.uniforms.seed.value = frame * 0.618;
  fsq(postMat, null);
  overlay(t, C);
  return { K, t };
};
await document.fonts.ready;
window.DUR = DUR; window.FPS = FPS;
window.probe = (ts) => ts.map((t) => { const c = camState(t); const m = monoState(t).km; return [t, ((c.cam.length() - Rp) * 1000).toFixed(1), (c.cam.x * 1000).toFixed(1), (c.cam.z * 1000).toFixed(1), "tgt", ((c.tgt.length() - Rp) * 1000).toFixed(1), (c.tgt.x*1000).toFixed(1), (c.tgt.z*1000).toFixed(1), "mono", ((m.length() - Rp) * 1000).toFixed(1), c.focus.toFixed(3), c.ap.toFixed(2)].join(" "); }).join("\n");
document.documentElement.dataset.ready = "1";
