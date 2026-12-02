// Possibility Lab: "What If You Took an Elevator Into Space?" — the whole film in 3D (v3).
// A real-size Earth (ray-marched atmosphere/ocean/land/clouds: earth.js from ../view.html) behind a three.js
// foreground drawn around a floating origin at the camera (metres stay exact 42,000 km from Earth's centre):
// the sea platform, the ribbon, the car, the 3D Mono, Newton's tower, two airliners, the space station.
// One camera rig for the whole film: keys {t, tgt, dir, d} -> Hermite on the target, the view direction and
// log-distance (moves hand into each other; tangents limited so nothing overshoots).
// seek(frame): sub-frame motion blur (180 deg shutter) -> depth of field (eased rack focus) -> grade -> the 2D
// explainer layer (ONE text element at a time, pictures first: ladder icons, dial, glass, arrows, orbits).
import * as THREE from "three";
import { createRobot, makeEnv } from "/films/channels/whatif/set/robot.js";
import { EARTH_FS } from "./earth.js";
import { TL } from "./timeline.js";

const Q = new URLSearchParams(location.search);
const OW = 1920, OH = 1080;                                   // output (overlay) size
const RSC = +(Q.get("scale") || 0.8333);                       // internal 3D render scale (1600x900 by default)
const W = Math.round(OW * RSC), H = Math.round(OH * RSC);
const KMAX = +(Q.get("kmax") || 12);
const FPS = 30, DUR = TL.END;
const Rp = 6371.0, GM = 398600.4418, OMEGA = 7.2921159e-5, MI = 1.609344;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const sm = (a, b, x) => { x = clamp01((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const lerp = (a, b, k) => a + (b - a) * k;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------- the car's height (mi): monotone cubic in asinh space (the same rule as plan.py)
const HK = TL.HEIGHT; const UA = (h) => Math.asinh(h / 0.3), UI = (u) => 0.3 * Math.sinh(u);
const HX = HK.map((k) => k[0]), HY = HK.map((k) => UA(k[1])), HM = (() => {
  const n = HX.length, d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((HY[i + 1] - HY[i]) / (HX[i + 1] - HX[i]));
  for (let i = 1; i < n - 1; i++) if (d[i - 1] * d[i] > 0) { const w1 = 2 * (HX[i + 1] - HX[i]) + (HX[i] - HX[i - 1]), w2 = (HX[i + 1] - HX[i]) + 2 * (HX[i] - HX[i - 1]); m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]); }
  return m; })();
export function carMi(t) {
  if (t <= HX[0]) return UI(HY[0]); if (t >= HX[HX.length - 1]) return UI(HY[HY.length - 1]);
  let i = 0; while (HX[i + 1] < t) i++;
  const h = HX[i + 1] - HX[i], s = (t - HX[i]) / h, s2 = s * s, s3 = s2 * s;
  return Math.max(0, UI((2 * s3 - 3 * s2 + 1) * HY[i] + (s3 - 2 * s2 + s) * h * HM[i] + (-2 * s3 + 3 * s2) * HY[i + 1] + (s3 - s2) * h * HM[i + 1]));
}
const CAR0 = 0.0135;                                            // the car's centre sits 13.5 m above the sea on the platform
const carKmAt = (t) => V(0, Rp + CAR0 + carMi(t) * MI, 0);

// ---------------- renderer + targets
const canvas = document.getElementById("c"); canvas.width = W; canvas.height = H;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, logarithmicDepthBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = false;
const rtSub = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
const rtAcc = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false });
const rtDepth = new THREE.WebGLRenderTarget(W, H, { depthTexture: new THREE.DepthTexture(W, H, THREE.FloatType) });
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); const qScene = new THREE.Scene(); qScene.add(quad); const qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const fsq = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(qScene, qCam); };
const VERT = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }";

// ---------------- background: Earth / atmosphere / clouds / the ribbon as a far line
const landImg = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = "/films/channels/whatif/longform/earth-spin/art/earth/land-mask-4096.png"; });
const landTex = new THREE.Texture(landImg); landTex.wrapS = THREE.RepeatWrapping; landTex.minFilter = THREE.LinearMipmapLinearFilter; landTex.generateMipmaps = true; landTex.flipY = false; landTex.needsUpdate = true;
const bgU = {
  R: { value: new THREE.Vector2(W, H) }, waves: { value: 0 }, far: { value: 0 }, expo: { value: 0.6 }, sunI: { value: 20 }, fog: { value: 0 }, drift: { value: 0 },
  tanHalf: { value: 0.4 }, ribTop: { value: 40000 }, ribGlow: { value: 1 }, camPos: { value: V(0, 0, 0) }, camR: { value: V(1, 0, 0) }, camU: { value: V(0, 1, 0) }, camF: { value: V(0, 0, -1) },
  sunD: { value: V(0.45, 0.45, 0.77).normalize() }, cOff: { value: V(3100, 0, -1700) }, land: { value: landTex }, lon0: { value: 7.5 * Math.PI / 180 },
};
const bgMat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: bgU, vertexShader: "in vec3 position; void main(){ gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader: EARTH_FS.replace("#version 300 es", ""), depthTest: false, depthWrite: false });

// ---------------- the foreground world (positions in km; drawn relative to the camera in metres)
const fg = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, W / H, 0.05, 2e8);
fg.environment = makeEnv(renderer, { top: "#05070c", bot: "#2b4f8a", rim: "#6fb0ff", warm: "#ffd9a0", warmK: 1.0 });
const sun = new THREE.DirectionalLight(0xfff3e2, 3.0); fg.add(sun); fg.add(sun.target);
fg.add(new THREE.HemisphereLight(0x9cc0ff, 0x2a4a80, 0.7));
const items = [];
const place = (obj, km) => { const it = { obj, km: km.clone(), rot: new THREE.Euler() }; items.push(it); fg.add(obj); return it; };
const white = new THREE.MeshPhysicalMaterial({ color: "#eceef1", roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.2 });
const metal = new THREE.MeshPhysicalMaterial({ color: "#8d939b", roughness: 0.3, metalness: 0.8 });
const dark = new THREE.MeshStandardMaterial({ color: "#26282c", roughness: 0.7 });

// the car: a white capsule (sphere shell with a round door facing +z), clamps + rollers on the ribbon, a scale on the floor
const car = new THREE.Group(); const rollers = [];
{
  const HR = 1.9, th0 = Math.asin(0.97 / HR);
  const shell = new THREE.Mesh(new THREE.SphereGeometry(HR, 96, 64, 0, Math.PI * 2, th0, Math.PI - th0), white); shell.rotation.x = Math.PI / 2; shell.position.z = -HR * Math.cos(th0); car.add(shell);
  car.add(new THREE.Mesh(new THREE.TorusGeometry(0.97, 0.08, 20, 96), metal));
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.9, 64, 1, true), new THREE.MeshStandardMaterial({ color: "#d8cbb4", roughness: 0.8, side: THREE.BackSide })); inner.rotation.x = Math.PI / 2; inner.position.z = -0.45; car.add(inner);
  const back = new THREE.Mesh(new THREE.CircleGeometry(0.95, 64), new THREE.MeshStandardMaterial({ color: "#c2b293", roughness: 0.9 })); back.position.z = -0.9; car.add(back);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.95), metal); sill.position.set(0, -0.66, -0.42); car.add(sill);
  const lamp = new THREE.PointLight(0xffd7a0, 3, 3); lamp.position.set(0, 0.6, -0.5); car.add(lamp);
  for (const r of [1.32, 1.72]) { const zc = -HR * Math.cos(th0) + Math.sqrt(HR * HR - r * r); const sr = new THREE.Mesh(new THREE.TorusGeometry(r, 0.008, 6, 128), dark); sr.position.z = zc + 0.004; car.add(sr); }
  for (const s of [1, -1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.7, 24), metal); arm.position.set(0, s * 2.05, -0.75); car.add(arm);
    for (const x of [-0.16, 0.16]) { const rl = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.26, 32), dark); rl.rotation.z = Math.PI / 2; rl.position.set(x, s * 2.45, -0.75); car.add(rl); rollers.push(rl); }
  }
  car.userData.scaleBox = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 0.5), new THREE.MeshPhysicalMaterial({ color: "#f2f2f4", roughness: 0.3, clearcoat: 0.8 }));
  car.userData.scaleBox.position.set(0, -0.6, 0.12); car.add(car.userData.scaleBox);
}
const carItem = place(car, V(0, Rp, 0));
const ribbonMat = new THREE.MeshPhysicalMaterial({ color: "#c9ced8", roughness: 0.25, metalness: 0.7, emissive: new THREE.Color("#9aa2b0"), emissiveIntensity: 0.08 });
const ribbonNear = new THREE.Mesh(new THREE.BoxGeometry(0.12, 4000, 0.02), ribbonMat); const ribbonItem = place(ribbonNear, V(0, Rp, 0));
const plat = new THREE.Group();
{
  const conc = new THREE.MeshStandardMaterial({ color: "#a9a8a2", roughness: 0.85 });
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(45, 47, 3, 96), conc); deck.position.y = 7; plat.add(deck);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; const p = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 10, 24), conc); p.position.set(36 * Math.cos(a), 2, 36 * Math.sin(a)); plat.add(p); }
  const rail = new THREE.Mesh(new THREE.TorusGeometry(44, 0.12, 8, 160), new THREE.MeshStandardMaterial({ color: "#d8d8d8", metalness: 0.6, roughness: 0.3 })); rail.rotation.x = Math.PI / 2; rail.position.y = 9.6; plat.add(rail);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 4.5, 3.5, 40), new THREE.MeshStandardMaterial({ color: "#8a8f96", metalness: 0.5, roughness: 0.4 })); base.position.y = 10.2; plat.add(base);
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.12, 4000, 0.02), ribbonMat); band.position.set(0, 2010, -0.75); plat.add(band);
}
const platItem = place(plat, V(0, Rp, 0));
const bot = createRobot({ height: 1.0 }); const monoItem = place(bot.group, V(0, Rp, 0));
// Newton's tower (drawn 1,200 km tall: the cartoon mountain) for the cannonball
const TOWER_H = 1200;
const tower = new THREE.Mesh(new THREE.CylinderGeometry(60000, 180000, TOWER_H * 1000, 32), new THREE.MeshStandardMaterial({ color: "#f1efe9", roughness: 0.6, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0.25 }));
const towerItem = place(tower, V(0, Rp + TOWER_H / 2, 0));
// airliners (ch2): low-poly, white, with soft contrails (round soft puffs)
const PUFF = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.5, "rgba(255,255,255,0.5)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
function airliner() {
  const g = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ color: "#f3f4f6", roughness: 0.4, metalness: 0.2 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 60, 16), m); body.rotation.z = Math.PI / 2; g.add(body);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(2.0, 16, 12), m); nose.position.x = 30; g.add(nose);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(10, 0.5, 60), m); wing.position.x = 2; wing.rotation.y = -0.35; g.add(wing);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(6, 9, 0.5), m); tail.position.set(-27, 4, 0); g.add(tail);
  const stab = new THREE.Mesh(new THREE.BoxGeometry(5, 0.4, 20), m); stab.position.set(-27, 1, 0); g.add(stab);
  const trail = new THREE.Group(); const tm = new THREE.SpriteMaterial({ map: PUFF, color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false });
  for (let i = 0; i < 40; i++) { const s = new THREE.Sprite(tm.clone()); s.position.set(-40 - i * 55, 0, (i % 2 ? 9 : -9)); s.scale.setScalar(8 + i * 1.6); s.material.opacity = 0.55 * (1 - i / 40); trail.add(s); }
  g.add(trail); return g;
}
const planes = TL.PLANES.map((p) => ({ ...p, it: place(airliner(), V(0, 0, 0)) }));
// the space station (ch6)
const iss = new THREE.Group();
{
  const gold = new THREE.MeshPhysicalMaterial({ color: "#8a6a2a", roughness: 0.25, metalness: 0.9, emissive: new THREE.Color("#3a2a10"), emissiveIntensity: 0.4 });
  const truss = new THREE.Mesh(new THREE.BoxGeometry(108, 3, 3), metal); iss.add(truss);
  for (const x of [-48, -34, 34, 48]) for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(12, 0.3, 34), gold); p.position.set(x, 0, s * 19); iss.add(p); }
  const mod = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 52, 20), white); mod.rotation.x = Math.PI / 2; mod.position.set(0, -3, 0); iss.add(mod);
  const mod2 = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 30, 20), white); mod2.rotation.z = Math.PI / 2; mod2.position.set(0, -3, 12); iss.add(mod2);
  const rad = new THREE.Mesh(new THREE.BoxGeometry(8, 0.2, 14), white); rad.position.set(14, 0, 0); iss.add(rad);
}
const issItem = place(iss, V(0, 0, 0));

// ---------------- Mono's moves (car-relative unless noted)
const at = (base, m) => base.clone().add(V(m[0] / 1000, m[1] / 1000, m[2] / 1000));
const G62 = 9.81 * 0.969;
const DOOR = [0, -0.565, 0.12];                               // standing on the scale in the doorway (m, car-relative)
function blinkAt(t, period, ph) { const u = (t + ph) % period; return u < 0.16; }
function monoState(t) {
  const c = carKmAt(t); let km = at(c, DOOR), expr = "neutral", vis = true;
  let pose = { armL: { z: 0.2 }, armR: { z: 0.2 }, head: { x: 0, y: 0.15 * Math.sin(t * 0.4) }, rise: 0.005 * Math.sin(t * 2.2) };
  const A = TL.MONO;
  if (t < A.coldEnd) {                                         // cold open: leans out, looks down, looks back, blinks
    const fz = t > 5.2 && t < 7.0 ? 5.2 : t; const lean = 0.42 * sm(3.0, 4.6, fz), down = 0.55 * sm(6.6, 7.8, fz) * (1 - sm(9.0, 10.0, fz)), turn = 0.75 * sm(9.2, 10.2, fz);
    km = at(c, [0, -0.565, 0.1 + 0.3 * sm(3.0, 4.6, fz)]);
    pose = { armL: { z: 1.0, x: -0.2, e: 0.5 }, armR: { z: 0.25, x: 0.25, e: 0.4 }, lean, yaw: 0.25, head: { x: down - 0.08 * turn, y: turn * 0.9 - 0.1, z: 0.05 }, legR: { x: 0.25 * lean / 0.42, k: 0.2 }, rise: 0.006 * Math.sin(fz * 2.1) };
    expr = fz > 6.8 && fz < 9.2 ? "wide" : "neutral"; if (Math.abs(fz - 10.9) < 0.08 || Math.abs(fz - 12.3) < 0.08) expr = "blink";
  } else if (t >= A.wave[0] && t < A.wave[1]) {            // ch1: a wave from the door before the ride
    const w = sm(A.wave[0], A.wave[0] + 0.6, t) * (1 - sm(A.wave[1] - 0.6, A.wave[1], t));
    pose = { armR: { z: lerp(0.2, 2.4, w), e: w * (0.6 + 0.4 * Math.sin(t * 8)) }, armL: { z: 0.2 }, head: { x: -0.05, y: 0.1 }, rise: 0.005 * Math.sin(t * 2.2) }; expr = "happy";
  } else if (t >= A.scale0 && t < A.rewind1) {                // ch5: the scale, the step, the fall; then rewind back up
    const step = sm(A.step0, A.step0 + 1.0, t), ft = Math.max(0, t - (A.step0 + 1.6));
    const fall = (tt) => { const ftt = Math.max(0, tt - (A.step0 + 1.6)); return [0.5 * G62 * ftt * ftt, 0.4 * ftt]; };
    let [dy, dz] = fall(Math.min(t, A.fallEnd));
    if (t > A.rewind0) { const r = sm(A.rewind0, A.rewind1 - 0.4, t); [dy, dz] = fall(lerp(A.fallEnd, A.step0 + 1.6, r)); }
    const dzStep = step * 1.25 * (t > A.rewind0 ? 1 - sm(A.rewind1 - 1.2, A.rewind1 - 0.2, t) : 1);
    km = at(c, [0, -0.565 + 0.12 * Math.sin(Math.PI * step) - dy, 0.12 + dzStep + dz]);
    const fl = Math.sin(t * 8.5) * clamp01(ft * 2) * (t > A.rewind0 ? 0.3 : 1), spin = (t > A.rewind0 ? 0 : ft * 1.1);
    pose = { armL: { z: lerp(0.35, 2.2, sm(A.step0 + 0.9, A.step0 + 1.5, t)) + 0.6 * fl, e: 0.3 }, armR: { z: lerp(0.35, 2.0, sm(A.step0 + 0.9, A.step0 + 1.5, t)) - 0.6 * fl, e: 0.4 },
      legL: { x: -0.35 * step + 0.45 * fl, k: 0.3 }, legR: { x: 0.3 * step - 0.45 * fl, k: 0.25 }, head: { x: 0.3 * step - 0.3 * clamp01(ft) }, lean: 0.15 * step + spin * 0.6, tilt: spin * 0.35 };
    expr = t > A.step0 + 0.8 ? "wide" : (t > A.scale0 + 0.8 ? "awe" : "neutral"); if (t > A.rewind1 - 1.0) expr = "happy";
    vis = t < A.fallHide || t > A.rewind0;
  } else if (t >= A.float0 && t < A.drift0) {                  // ch9: floats out beside the car, arms out, a slow turn
    const u = sm(A.float0, A.float0 + 4.0, t);
    km = at(c, [-1.6 * u - 0.15 * Math.sin(t * 0.3), -0.4 + 0.25 * Math.sin(t * 0.7), 0.12 + 2.6 * u]);
    pose = { armL: { z: lerp(0.4, 1.35, u), e: 0.25 }, armR: { z: lerp(0.4, 1.3, u), e: 0.25 }, legL: { x: 0.25, k: 0.45 }, legR: { x: -0.15, k: 0.3 }, head: { x: -0.08, z: 0.06 }, yaw: 0.6 * Math.sin((t - A.float0) * 0.18), tilt: 0.1 * Math.sin(t * 0.37) };
    expr = (t - A.float0) % 5 < 1.4 ? "happy" : (blinkAt(t, 4.3, 1.1) ? "blink" : "neutral");
  } else if (t >= A.drift0) {                                  // bonus: climbs the ribbon above the car, lets go, drifts outward, waves
    const climb = sm(A.drift0, A.drift0 + 5.0, t), out = Math.max(0, t - A.letgo);
    km = at(c, [0.25 - 0.5 * out * 0.0, 2.8 + 6.0 * climb + 0.9 * out, -0.6 + 0.35 * out + 0.12 * out * out]);
    const cl = climb < 1 ? Math.sin(t * 5) : 0;
    pose = { armL: { z: 2.6 + 0.3 * cl, e: 0.2 }, armR: { z: 2.6 - 0.3 * cl, e: 0.2 }, legL: { x: 0.3 * cl, k: 0.4 }, legR: { x: -0.3 * cl, k: 0.4 }, yaw: Math.PI };
    if (t > A.letgo) { pose = { armR: { z: 2.5, e: 0.7 + 0.45 * Math.sin(t * 7) }, armL: { z: 1.1, e: 0.3 }, legL: { x: 0.25, k: 0.45 }, legR: { x: -0.15, k: 0.3 }, yaw: 0.2, tilt: 0.05 * out }; expr = "happy"; }
  } else {                                                     // riding: at the door, glancing around, awe at the big moments
    if (blinkAt(t, 4.7, 0.3)) expr = "blink";
    for (const [a, b] of A.awe) if (t > a && t < b) expr = "awe";
    pose.head = { x: -0.05 + 0.1 * Math.sin(t * 0.23), y: 0.35 * Math.sin(t * 0.31) };
  }
  pose.expr = expr; return { km, pose, visible: vis };
}

// ---------------- the cannonball (Newton): three throws with real gravity
const R0 = Rp + TOWER_H, VC = Math.sqrt(GM / R0);
function trajectory(v) {
  const pts = []; let x = 0, y = R0, vx = v, vy = 0, dt = 2.0, tt = 0;
  const f = (px, py) => { const r = Math.hypot(px, py); return [-GM * px / r ** 3, -GM * py / r ** 3]; };
  for (let i = 0; i < 40000; i++) {
    pts.push([x, y, tt]);
    const [ax1, ay1] = f(x, y), [ax2, ay2] = f(x + vx * dt / 2, y + vy * dt / 2), [ax3, ay3] = f(x + (vx + ax2 * dt / 2) * dt / 2, y + (vy + ay2 * dt / 2) * dt / 2), [ax4, ay4] = f(x + (vx + ax3 * dt / 2) * dt, y + (vy + ay3 * dt / 2) * dt);
    x += dt * (vx + dt / 6 * (ax1 + ax2 + ax3)); y += dt * (vy + dt / 6 * (ay1 + ay2 + ay3)); vx += dt / 6 * (ax1 + 2 * ax2 + 2 * ax3 + ax4); vy += dt / 6 * (ay1 + 2 * ay2 + 2 * ay3 + ay4); tt += dt;
    if (Math.hypot(x, y) < Rp) { pts.push([x, y, tt]); break; }
    if (i > 10 && x < 0 && Math.atan2(x, y) < 0 && Math.atan2(pts[pts.length - 2][0], pts[pts.length - 2][1]) > 0) break;
  }
  return pts;
}
const THROWS = TL.THROWS.map((th) => ({ ...th, v: th.f * VC, pts: trajectory(th.f * VC) }));

// ---------------- the camera rig
const ANCH = {
  car: (t) => carKmAt(t), mono: (t) => monoState(t).km, earth: () => V(0, 0, 0), plat: () => V(0, Rp + 0.008, 0),
  top: (t) => V(0, Rp + carMi(t) * MI, 0), towerTop: () => V(0, R0, 0),
};
const KEYS = TL.CAM.map((k) => ({ ...k, dir: V(...k.dir).normalize() }));
function keyTgt(k, t) { const b = ANCH[k.a](t); return k.o ? b.clone().add(V(k.o[0] / 1000, k.o[1] / 1000, k.o[2] / 1000)) : b; }
function lim(p0, p1, p2, t0, t1, t2) {
  const m = p2.clone().sub(p0).divideScalar(t2 - t0);
  const v0 = p1.clone().sub(p0).length() / (t1 - t0), v1 = p2.clone().sub(p1).length() / (t2 - t1);
  const L = 1.5 * Math.min(v0, v1); const n = m.length(); if (n > L && n > 0) m.multiplyScalar(L / n); return m;
}
function limS(a, b, c, t0, t1, t2) { let m = (c - a) / (t2 - t0); const L = 1.5 * Math.min(Math.abs(b - a) / (t1 - t0), Math.abs(c - b) / (t2 - t1)); if ((b - a) * (c - b) <= 0) return 0; return Math.sign(m) * Math.min(Math.abs(m), L); }
function herm(p0, p1, m0, m1, h, s) { const s2 = s * s, s3 = s2 * s; return [2 * s3 - 3 * s2 + 1, h * (s3 - 2 * s2 + s), -2 * s3 + 3 * s2, h * (s3 - s2)]; }
function camState(t) {
  let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1].t <= t) i++;
  const a = KEYS[i], b = KEYS[i + 1], s = clamp01((t - a.t) / (b.t - a.t)), h = b.t - a.t;
  const P = (j) => KEYS[Math.max(0, Math.min(KEYS.length - 1, j))];
  const tg = (j) => keyTgt(P(j), t), ld = (j) => Math.log(P(j).d);
  const vtan = (j, f) => (j <= 0 || j >= KEYS.length - 1) ? (f === "t" ? V(0, 0, 0) : V(0, 0, 0)) : (f === "t" ? lim(tg(j - 1), tg(j), tg(j + 1), P(j - 1).t, P(j).t, P(j + 1).t) : lim(P(j - 1).dir, P(j).dir, P(j + 1).dir, P(j - 1).t, P(j).t, P(j + 1).t));
  const stan = (j, f) => (j <= 0 || j >= KEYS.length - 1) ? 0 : limS(f(j - 1), f(j), f(j + 1), P(j - 1).t, P(j).t, P(j + 1).t);
  const c = herm(0, 0, 0, 0, h, s);
  const comb = (pa, pb, ma, mb) => pa.clone().multiplyScalar(c[0]).add(ma.clone().multiplyScalar(c[1])).add(pb.clone().multiplyScalar(c[2])).add(mb.clone().multiplyScalar(c[3]));
  const combS = (pa, pb, ma, mb) => pa * c[0] + ma * c[1] + pb * c[2] + mb * c[3];
  const tgt = comb(tg(i), tg(i + 1), vtan(i, "t"), vtan(i + 1, "t"));
  const dir = comb(a.dir, b.dir, vtan(i, "d"), vtan(i + 1, "d")).normalize();
  const d = Math.exp(combS(ld(i), ld(i + 1), stan(i, ld), stan(i + 1, ld)));
  const num = (f) => combS(a[f], b[f], stan(i, (j) => P(j)[f]), stan(i + 1, (j) => P(j)[f]));
  const fov = num("fov"), ap = Math.max(0, num("ap"));
  const cam = tgt.clone().add(dir.clone().multiplyScalar(d));
  return { cam, tgt, fov, focus: d, ap };
}
// the Earth's spin (pole-view chapters only); always whole turns so the world returns to where it was
export function spinAt(t) { let a = 0; for (const [t0, t1, turns] of TL.SPIN) { const u = clamp01((t - t0) / (t1 - t0)); const e = u * u * u * (u * (u * 6 - 15) + 10); a += 2 * Math.PI * turns * e; } return a; }

// ---------------- post: accumulate -> depth of field -> grade
const accMat = new THREE.ShaderMaterial({ uniforms: { tex: { value: null }, w: { value: 1 } }, vertexShader: VERT,
  fragmentShader: "uniform sampler2D tex; uniform float w; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(tex, vUv).rgb * w, 1.0); }",
  blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true });
const postMat = new THREE.ShaderMaterial({
  uniforms: { tCol: { value: null }, tDepth: { value: null }, focus: { value: 1 }, ap: { value: 0 }, texel: { value: new THREE.Vector2(1 / W, 1 / H) }, seed: { value: 0 }, logF: { value: Math.log2(2e8 + 1) }, pxs: { value: RSC } },
  vertexShader: VERT,
  fragmentShader: `uniform sampler2D tCol, tDepth; uniform float focus, ap, seed, logF, pxs; uniform vec2 texel; varying vec2 vUv;
    float viewZ(vec2 uv){ float d = texture2D(tDepth, uv).x; if (d >= 0.99999) return 1e12; return exp2(d * logF) - 1.0; }
    float coc(float z){ return clamp(ap * pxs * abs(1.0 - focus / z), 0.0, 14.0 * pxs); }
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + seed) * 43758.5453); }
    void main(){
      float zc = viewZ(vUv); float c0 = coc(zc); float R = 14.0 * pxs;
      vec3 acc = texture2D(tCol, vUv).rgb; float wsum = 1.0;
      if (ap > 0.01) { const int N = 28; float ga = 2.39996;
        for (int i = 1; i <= N; i++) { float r = sqrt(float(i) / float(N)); float a = float(i) * ga; vec2 uv = vUv + vec2(cos(a), sin(a)) * r * R * texel;
          float zs = viewZ(uv); float cs = coc(zs); float need = r * R;
          float wgt = (cs >= need ? 1.0 : 0.0) * (zs >= zc - 0.5 ? (c0 >= need ? 1.0 : 0.0) : 1.0); acc += texture2D(tCol, uv).rgb * wgt; wsum += wgt; } }
      vec3 col = acc / wsum;
      col = clamp((col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14), 0.0, 1.0); col = pow(col, vec3(1.0 / 2.2));
      vec2 q = vUv - 0.5; col *= 1.0 - 0.28 * dot(q, q) * 1.6; col += (h(gl_FragCoord.xy) - 0.5) * 0.012;
      gl_FragColor = vec4(col, 1.0); }`, depthTest: false, depthWrite: false });

// ---------------- the world at time t
const camKmNow = new THREE.Vector3(); let RZ = new THREE.Matrix4(); let CUR = null;
function apply(t) {
  const C = camState(t); CUR = C;
  const fwd = C.tgt.clone().sub(C.cam).normalize();
  const vert = fwd.y > 0 ? Math.pow(fwd.y, 6) : sm(0.985, 0.9995, -fwd.y);
  const upW = V(0, 1, 0).lerp(V(0, 0, -1), vert).normalize();
  const spin = spinAt(t); const rz = new THREE.Matrix4().makeRotationZ(spin);
  const cam = C.cam.clone().applyMatrix4(rz), f2 = fwd.clone().applyMatrix4(rz), u2 = upW.clone().applyMatrix4(rz);
  const right = f2.clone().cross(u2).normalize(), up = right.clone().cross(f2).normalize();
  camKmNow.copy(cam); RZ = rz;
  camera.fov = C.fov; camera.position.set(0, 0, 0); camera.up.copy(up); camera.lookAt(f2); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  bgU.tanHalf.value = Math.tan(THREE.MathUtils.degToRad(C.fov) / 2); bgU.camPos.value.copy(cam); bgU.camR.value.copy(right); bgU.camU.value.copy(up); bgU.camF.value.copy(f2);
  const alt = cam.length() - Rp;
  bgU.far.value = sm(110, 2500, alt); bgU.expo.value = 0.6 - 0.27 * sm(15, 160, alt); bgU.waves.value = alt < 2.5 ? 1 : 0; bgU.drift.value = t * 0.03;
  // passing through the cloud deck (car-mounted shots): a soft white-out, no hard edge
  bgU.fog.value = TL.FOG.some(([a, b]) => t >= a && t < b) ? Math.max(0, 1 - Math.abs(alt - 2.6) / 0.45) * 0.85 : 0;
  bgU.sunD.value.copy(V(0.45, 0.45, 0.77).normalize().applyMatrix4(rz));
  sun.position.copy(bgU.sunD.value).multiplyScalar(100); sun.target.position.set(0, 0, 0);
  const ck = carKmAt(t); carItem.km.copy(ck); ribbonItem.km.copy(ck).add(V(0, 0, -0.00075));
  rollers.forEach((r, k) => { r.rotation.x = carMi(t) * 2000 * (k % 2 ? 1 : -1); });
  const M = monoState(t); bot.set(M.pose); monoItem.km.copy(M.km); bot.group.visible = M.visible;
  for (const p of planes) { const u = (t - p.t0) / (p.t1 - p.t0); p.it.obj.visible = u > -0.1 && u < 1.1; p.it.km.copy(V(lerp(p.x0, p.x1, u), Rp + p.alt, p.z)); p.it.rot.set(0, p.x1 > p.x0 ? 0 : Math.PI, 0); }
  { const I = TL.ISS; let vis = false; for (const ps of I.passes) { const u = (t - ps.t0) / ps.dur; if (u > -0.2 && u < 1.2) { vis = true; issItem.km.copy(V(lerp(-ps.span, ps.span, u), Rp + 250 * MI + ps.dy, ps.dz)); } } issItem.obj.visible = vis; }
  for (const it of items) { const p = it.km.clone().applyMatrix4(rz).sub(cam).multiplyScalar(1000); it.obj.position.copy(p); it.obj.rotation.set(it.rot.x, it.rot.y, it.rot.z + spin); }
  bot.group.rotation.set(M.pose.lean || 0, 0, spin);
  const V2 = TL.VIS; const inR = (rs) => rs.some(([a, b]) => t >= a && t < b);
  tower.visible = inR(V2.tower); car.userData.scaleBox.visible = inR(V2.scale); platItem.obj.visible = alt < 60;
  return C;
}

// ---------------- the 2D layer: ONE text element at a time, pictures first
const ov = document.getElementById("ov"); const g2 = ov.getContext("2d");
const COL = { chalk: "#F4F2EC", chalk2: "#A7AAB2", marker: "#EB63FF", assume: "#3DDC84", anchor: "#4DA3FF" };
function projectRaw(km) { const p = km.clone().sub(camKmNow).multiplyScalar(1000).project(camera); return { x: (p.x + 1) / 2 * OW, y: (1 - p.y) / 2 * OH, z: p.z }; }
const project = (km) => projectRaw(km.clone().applyMatrix4(RZ));
const fade = (t, a, b, r = 0.4) => sm(a - r, a + r * 0.2, t) * (1 - sm(b - r * 0.2, b + r, t));
function caption(t) {
  for (const c of TL.CAPTIONS) {
    const a = fade(t, c.t0, c.t1, 0.35); if (a <= 0.003) continue;
    const big = c.big; const size = big ? 120 : 64; const y = c.y || (big ? 170 : 940); const rise = (1 - sm(c.t0 - 0.35, c.t0 + 0.25, t)) * 18;
    g2.save(); g2.globalAlpha = a; g2.font = `${big ? 800 : 750} ${size}px "${big ? "Bricolage Grotesque" : "Figtree"}"`; g2.textAlign = "center"; g2.textBaseline = "middle";
    if (!big) { const w = g2.measureText(c.text).width; g2.fillStyle = "rgba(23,26,30,0.72)"; g2.beginPath(); g2.roundRect(OW / 2 - w / 2 - 40, y + rise - 60, w + 80, 120, 22); g2.fill(); }
    g2.shadowColor = "rgba(0,0,0,0.6)"; g2.shadowBlur = big ? 30 : 0; g2.fillStyle = c.color === "marker" ? COL.marker : COL.chalk; g2.fillText(c.text, OW / 2, y + rise); g2.restore();
  }
}
function icon(kind, x, y, s, col) {
  g2.save(); g2.translate(x, y); g2.scale(s, s); g2.fillStyle = col; g2.strokeStyle = col; g2.lineWidth = 2.5; g2.beginPath();
  if (kind === "cloud") { for (const [cx, cy, r] of [[-8, 2, 7], [0, -3, 9], [9, 2, 7]]) { g2.moveTo(cx + r, cy); g2.arc(cx, cy, r, 0, 7); } g2.fill(); }
  else if (kind === "plane") { g2.moveTo(-14, 0); g2.lineTo(14, -1.5); g2.lineTo(14, 1.5); g2.closePath(); g2.moveTo(2, 0); g2.lineTo(-5, -10); g2.lineTo(-8, -10); g2.lineTo(-3, 0); g2.lineTo(-8, 10); g2.lineTo(-5, 10); g2.closePath(); g2.moveTo(-11, 0); g2.lineTo(-14, -5); g2.lineTo(-15, 5); g2.closePath(); g2.fill(); }
  else if (kind === "space") { for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * 2 * Math.PI / 5, b = a + Math.PI / 5; g2.lineTo(Math.cos(a) * 11, Math.sin(a) * 11); g2.lineTo(Math.cos(b) * 4.5, Math.sin(b) * 4.5); } g2.closePath(); g2.fill(); }
  else if (kind === "station") { g2.fillRect(-14, -1.5, 28, 3); for (const sx of [-12, -6, 6, 12]) g2.fillRect(sx - 2, -8, 4, 16); g2.fillRect(-3, -3, 6, 6); }
  else if (kind === "top") { g2.fillRect(-1.5, -12, 3, 24); g2.moveTo(1.5, -12); g2.lineTo(13, -7); g2.lineTo(1.5, -2); g2.closePath(); g2.fill(); }
  g2.restore();
}
function ladder(t) {
  const a = TL.LADDER.reduce((m, [a0, a1]) => Math.max(m, fade(t, a0, a1, 0.6)), 0); if (a <= 0.003) return;
  const x = 92, yTop = 170, yBot = 910, hmin = 0.05, hmax = 30000;
  const Y = (mi) => yBot - (Math.log10(Math.max(mi, hmin)) - Math.log10(hmin)) / (Math.log10(hmax) - Math.log10(hmin)) * (yBot - yTop);
  g2.save(); g2.globalAlpha = a;
  const grd = g2.createLinearGradient(0, yBot, 0, yTop); grd.addColorStop(0, "#6cc0ff"); grd.addColorStop(0.5, "#2a4a9a"); grd.addColorStop(1, "#0b0d18");
  g2.fillStyle = grd; g2.beginPath(); g2.roundRect(x - 6, yTop, 12, yBot - yTop, 6); g2.fill(); g2.strokeStyle = "rgba(244,242,236,0.35)"; g2.lineWidth = 1.5; g2.stroke();
  for (const [mi, k] of [[1.6, "cloud"], [7, "plane"], [62, "space"], [250, "station"], [22236, "top"]]) { const y = Y(mi); g2.fillStyle = COL.chalk2; g2.fillRect(x + 10, y - 1, 14, 2); icon(k, x + 52, y, 1.25, mi === 62 ? COL.chalk : COL.chalk2); }
  const y = Y(carMi(t)); g2.shadowColor = COL.marker; g2.shadowBlur = 18; g2.fillStyle = COL.marker; g2.beginPath(); g2.arc(x, y, 12, 0, 7); g2.fill(); g2.restore();
}
function arrow(x0, y0, x1, y1, color, width, alpha) {
  if (alpha <= 0.003 || Math.hypot(x1 - x0, y1 - y0) < 3) return; g2.save(); g2.globalAlpha = alpha; g2.strokeStyle = color; g2.fillStyle = color; g2.lineWidth = width; g2.lineCap = "round";
  const a = Math.atan2(y1 - y0, x1 - x0), hl = width * 3.0; g2.shadowColor = color; g2.shadowBlur = 16;
  g2.beginPath(); g2.moveTo(x0, y0); g2.lineTo(x1 - Math.cos(a) * hl * 0.6, y1 - Math.sin(a) * hl * 0.6); g2.stroke();
  g2.beginPath(); g2.moveTo(x1, y1); g2.lineTo(x1 - Math.cos(a - 0.45) * hl, y1 - Math.sin(a - 0.45) * hl); g2.lineTo(x1 - Math.cos(a + 0.45) * hl, y1 - Math.sin(a + 0.45) * hl); g2.closePath(); g2.fill(); g2.restore();
}
function throwsDraw(t) {
  const S = TL.CANNON; const a0 = fade(t, S.t0, S.t1, 0.6); if (a0 <= 0) return;
  THROWS.forEach((th, k) => {
    if (t < th.t0 - 0.1) return; const u = clamp01((t - th.t0) / th.dur), T = th.pts[th.pts.length - 1][2], tn = u * T;
    const pts = th.pts.filter((p) => p[2] <= tn).map((p) => project(V(p[0], p[1], 0)));
    const dim = k < 2 && t > THROWS[k + 1].t0 ? 0.4 : 1;
    g2.save(); g2.globalAlpha = a0 * dim; g2.lineWidth = 5; g2.lineCap = "round"; g2.lineJoin = "round"; g2.strokeStyle = k === 2 ? COL.marker : COL.chalk; g2.shadowColor = g2.strokeStyle; g2.shadowBlur = 14;
    g2.beginPath(); pts.forEach((p, i) => (i ? g2.lineTo(p.x, p.y) : g2.moveTo(p.x, p.y))); g2.stroke();
    const last = pts[pts.length - 1]; if (last) { g2.fillStyle = "#fff"; g2.beginPath(); g2.arc(last.x, last.y, 11, 0, 7); g2.fill(); } g2.restore();
    if (k === 2 && u >= 1) { const lap = ((t - th.t0 - th.dur) / th.dur) % 1; const p = th.pts[Math.floor(lap * (th.pts.length - 1))]; const q = project(V(p[0], p[1], 0));
      g2.save(); g2.globalAlpha = a0; g2.fillStyle = "#fff"; g2.shadowColor = COL.marker; g2.shadowBlur = 20; g2.beginPath(); g2.arc(q.x, q.y, 11, 0, 7); g2.fill(); g2.restore(); }
  });
}
function race(t, R) {    // two arrows from the same start, no labels: the long fast one vs the short slow one
  const a = fade(t, R.t0, R.t1, 0.5); if (a <= 0) return;
  const p = project(ANCH[R.at](t)); let L1, L2;
  if (R.live) { const h = carMi(t), r = (3959 + h) * MI; const need = Math.sqrt(GM / r), carv = OMEGA * r, n0 = Math.sqrt(GM / (Rp + 0)); L1 = R.len * need / n0; L2 = R.len * carv / n0; }
  else if (R.equal) { const u = sm(R.t0 + 0.3, R.t0 + R.grow, t); L1 = L2 = R.len * u; }
  else { const u = sm(R.t0 + 0.3, R.t0 + R.grow, t); L1 = R.len * u; L2 = R.len * R.ratio * u; }
  // direction of motion on screen: where the point goes as the Earth turns (sideways), else screen-right
  let dx = 1, dy = 0;
  if (R.live) { const c = projectRaw(V(0, 0, 0)); const rx = p.x - c.x, ry = p.y - c.y, n = Math.hypot(rx, ry) || 1; dx = ry / n; dy = -rx / n;
    const q = projectRaw(ANCH[R.at](t).applyMatrix4(new THREE.Matrix4().makeRotationZ(spinAt(t) + 0.05))); if ((q.x - p.x) * dx + (q.y - p.y) * dy < 0) { dx = -dx; dy = -dy; } }
  const nx = -dy, ny = dx;
  // two lanes beside the start point (clear of the tower / car): the slow one stays tiny, the fast one shoots across
  const sx = p.x + dx * (R.lead || 0), sy = p.y + dy * (R.lead || 0) + (R.lift || 0);
  g2.save(); g2.globalAlpha = a * 0.25; g2.strokeStyle = COL.chalk2; g2.lineWidth = 2; g2.setLineDash([8, 12]);
  for (const s of [-1, 1]) { g2.beginPath(); g2.moveTo(sx + s * nx * R.gap, sy + s * ny * R.gap); g2.lineTo(sx + s * nx * R.gap + dx * R.len, sy + s * ny * R.gap + dy * R.len); g2.stroke(); }
  g2.restore();
  arrow(sx - nx * R.gap, sy - ny * R.gap, sx - nx * R.gap + dx * L1, sy - ny * R.gap + dy * L1, COL.marker, 18, a);
  arrow(sx + nx * R.gap, sy + ny * R.gap, sx + nx * R.gap + dx * Math.max(40, L2), sy + ny * R.gap + dy * Math.max(40, L2), COL.chalk, 18, a);
  if (R.dot) { g2.save(); g2.globalAlpha = a; g2.fillStyle = "#fff"; g2.shadowColor = "#fff"; g2.shadowBlur = 12; g2.beginPath(); g2.arc(p.x, p.y, 9, 0, 7); g2.fill(); g2.restore(); }
}
function dial(t) {
  const D = TL.DIAL; const a = fade(t, D.t0, D.t1, 0.4); if (a <= 0) return;
  const cx = OW - 330, cy = 360, R = 150;
  g2.save(); g2.globalAlpha = a; g2.fillStyle = "rgba(23,26,30,0.8)"; g2.beginPath(); g2.arc(cx, cy, R + 30, 0, 7); g2.fill();
  g2.strokeStyle = COL.chalk2; g2.lineWidth = 5; g2.beginPath(); g2.arc(cx, cy, R, Math.PI * 0.8, Math.PI * 2.2); g2.stroke();
  for (let k = 0; k <= 10; k++) { const an = Math.PI * 0.8 + k / 10 * Math.PI * 1.4; g2.beginPath(); g2.moveTo(cx + Math.cos(an) * (R - 6), cy + Math.sin(an) * (R - 6)); g2.lineTo(cx + Math.cos(an) * (R - 22), cy + Math.sin(an) * (R - 22)); g2.stroke(); }
  // the needle swings up as he steps on, then settles just short of the ground mark
  const frac = D.value * sm(D.t0, D.t0 + 0.8, t) + 0.03 * Math.sin((t - D.t0) * 6) * Math.exp(-(t - D.t0) * 1.5) * (t > D.t0 ? 1 : 0);
  const an = Math.PI * 0.8 + frac * Math.PI * 1.4;
  g2.strokeStyle = COL.marker; g2.lineWidth = 7; g2.lineCap = "round"; g2.beginPath(); g2.moveTo(cx, cy); g2.lineTo(cx + Math.cos(an) * (R - 26), cy + Math.sin(an) * (R - 26)); g2.stroke();
  g2.fillStyle = COL.chalk; g2.beginPath(); g2.arc(cx, cy, 10, 0, 7); g2.fill(); g2.restore();
}
function glass(t) {          // ch3: a glass of water, bubbling at body temperature (picture only)
  const G = TL.GLASS; const a = fade(t, G.t0, G.t1, 0.5); if (a <= 0) return;
  const cx = OW - 340, cy = 480;
  g2.save(); g2.globalAlpha = a; g2.fillStyle = "rgba(23,26,30,0.78)"; g2.beginPath(); g2.arc(cx, cy, 230, 0, 7); g2.fill();
  g2.strokeStyle = "rgba(244,242,236,0.9)"; g2.lineWidth = 6; g2.beginPath(); g2.moveTo(cx - 95, cy - 150); g2.lineTo(cx - 75, cy + 150); g2.lineTo(cx + 75, cy + 150); g2.lineTo(cx + 95, cy - 150); g2.stroke();
  g2.fillStyle = "rgba(77,163,255,0.55)"; g2.beginPath(); g2.moveTo(cx - 88, cy - 70); g2.lineTo(cx - 75, cy + 147); g2.lineTo(cx + 75, cy + 147); g2.lineTo(cx + 88, cy - 70); g2.closePath(); g2.fill();
  const boil = sm(G.t0 + 1.0, G.t0 + 3.0, t);
  for (let k = 0; k < 26; k++) { const ph = (k * 0.618) % 1, sp = 0.6 + (k % 5) * 0.12; const u = ((t - G.t0) * sp + ph) % 1; const bx = cx - 65 + ((k * 37) % 130), by = cy + 140 - u * 210; const r = 4 + (k % 4) * 2.5;
    if (by > cy - 72) { g2.globalAlpha = a * boil * (1 - u * 0.3); g2.strokeStyle = "rgba(244,242,236,0.95)"; g2.lineWidth = 2.5; g2.beginPath(); g2.arc(bx + 4 * Math.sin(t * 3 + k), by, r, 0, 7); g2.stroke(); } }
  g2.globalAlpha = a; icon("cloud", cx + 10, cy - 115 - 12 * Math.sin(t * 2), 1.6 * boil, "rgba(244,242,236,0.5)");
  g2.restore();
}
function equator(t) {        // ch1: the equator as a glowing ring + the platform's pin
  const E = TL.EQUATOR; const a = fade(t, E.t0, E.t1, 0.6); if (a <= 0) return;
  g2.save(); g2.globalAlpha = a; g2.strokeStyle = COL.marker; g2.lineWidth = 5; g2.shadowColor = COL.marker; g2.shadowBlur = 14; g2.beginPath(); let pen = false;
  for (let k = 0; k <= 240; k++) { const an = k / 240 * 2 * Math.PI; const P = V(Rp * Math.sin(an), Rp * Math.cos(an), 0); const vis = P.clone().applyMatrix4(RZ).sub(camKmNow).dot(P.clone().applyMatrix4(RZ)) < 0;
    const q = project(P); if (vis && q.z < 1) { pen ? g2.lineTo(q.x, q.y) : g2.moveTo(q.x, q.y); pen = true; } else pen = false; }
  g2.stroke(); const p = project(V(0, Rp, 0)); g2.fillStyle = "#fff"; g2.shadowColor = "#fff"; g2.beginPath(); g2.arc(p.x, p.y, 10, 0, 7); g2.fill(); g2.restore();
}
function ropeDraw(t) {       // ch7: in the pole view, the car's circle grows as it climbs; the trail shows how far it swings
  const Rr = TL.ROPE; const a = fade(t, Rr.t0, Rr.t1, 0.6); if (a <= 0) return;
  const c = projectRaw(V(0, 0, 0)); const rKm = Rp + carMi(t) * MI; const sp = spinAt(t);
  g2.save(); g2.globalAlpha = a * 0.3; g2.strokeStyle = COL.chalk2; g2.setLineDash([10, 14]); g2.lineWidth = 2.5;
  const e = projectRaw(V(0, rKm, 0).applyMatrix4(new THREE.Matrix4().makeRotationZ(sp))); const rpx = Math.hypot(e.x - c.x, e.y - c.y);
  g2.beginPath(); g2.arc(c.x, c.y, rpx, 0, 7); g2.stroke(); g2.setLineDash([]);
  g2.globalAlpha = a; g2.strokeStyle = COL.marker; g2.lineWidth = 6; g2.shadowColor = COL.marker; g2.shadowBlur = 16; g2.beginPath();
  const tail = 1.2; for (let k = 0; k <= 60; k++) { const tt = t - tail + tail * k / 60; const q = projectRaw(V(0, Rp + carMi(tt) * MI, 0).applyMatrix4(new THREE.Matrix4().makeRotationZ(spinAt(tt)))); k ? g2.lineTo(q.x, q.y) : g2.moveTo(q.x, q.y); }
  g2.stroke(); g2.fillStyle = "#fff"; g2.beginPath(); g2.arc(e.x, e.y, 11, 0, 7); g2.fill(); g2.restore();
}
function endCard(t) {
  const E = TL.ENDCARD; const a = sm(E.t0, E.t0 + 1.2, t); if (a <= 0) return;
  g2.save(); g2.globalAlpha = a * 0.82; g2.fillStyle = "#171A1E"; g2.fillRect(0, 0, OW, OH); g2.globalAlpha = a; const dy = -10 * (t - E.t0) / (DUR - E.t0);
  g2.font = '800 96px "Bricolage Grotesque"'; g2.textAlign = "center"; g2.textBaseline = "middle"; g2.fillStyle = COL.chalk; g2.fillText("Possibility Lab", OW / 2, 520 + dy);
  g2.restore();
}
function badges(t) {
  g2.save(); g2.font = "600 22px 'JetBrains Mono'"; g2.textBaseline = "middle"; let x = 48; const y = OH - 52;
  const list = ["∴assume: climbs at 200 mph", "Thought experiment"]; if (TL.SPEDUP.some(([a, b]) => t >= a && t < b) || TL.SPIN.some(([a, b]) => t >= a && t < b)) list.push("time sped up"); if (TL.SLOWMO.some(([a, b]) => t >= a && t < b)) list.push("slow motion");
  for (const b of list) { const dots = b.startsWith("∴"), txt = dots ? b.slice(1) : b; const w = g2.measureText(txt).width + (dots ? 52 : 30);
    g2.fillStyle = "rgba(23,26,30,0.72)"; g2.beginPath(); g2.roundRect(x, y - 21, w, 42, 8); g2.fill(); g2.strokeStyle = COL.assume; g2.lineWidth = 2; g2.stroke(); g2.fillStyle = COL.assume; let tx = x + 15;
    if (dots) { for (const [dx, dy] of [[1, -5], [13, -5], [7, 6]]) { g2.beginPath(); g2.arc(tx + dx, y + dy, 2.8, 0, 7); g2.fill(); } tx += 24; }
    g2.fillText(txt, tx, y + 1); x += w + 14; }
  g2.restore();
}
function overlay(t) {
  g2.clearRect(0, 0, OW, OH);
  ladder(t); equator(t); glass(t); dial(t); throwsDraw(t); for (const R of TL.RACES) race(t, R); ropeDraw(t);
  caption(t); endCard(t); badges(t);
}

// ---------------- adaptive motion blur
function screenSpeed(t) {
  const pts = (tt) => { apply(tt); return [monoState(tt).km, carKmAt(tt), V(0, Rp + 1, 0), V(0, 0, 0)].map(project); };
  const a = pts(t - 0.5 / FPS), b = pts(t + 0.5 / FPS); let m = 0;
  a.forEach((p, i) => { if (p.z < 1 && b[i].z < 1 && Math.abs(p.x - OW / 2) < OW && Math.abs(p.y - OH / 2) < OH) m = Math.max(m, Math.hypot(b[i].x - p.x, b[i].y - p.y)); });
  apply(t - 0.5 / FPS); const f0 = camera.getWorldDirection(new THREE.Vector3()); const c0 = camKmNow.clone();
  apply(t + 0.5 / FPS); const f1 = camera.getWorldDirection(new THREE.Vector3()); const c1 = camKmNow.clone();
  const rot = f0.angleTo(f1) / THREE.MathUtils.degToRad(camera.fov) * OH;
  const alt = c1.length() - Rp, dn = Math.max(0.03, Math.min(Math.abs(alt - 2.6), alt));
  const stream = c1.distanceTo(c0) / dn / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * OH / 2 * 0.5;
  const iss = issItem.obj.visible ? 60 : 0;
  return Math.max(m, rot, stream, iss);
}
window.seek = (frame) => {
  const t = frame / FPS;
  const K = Math.max(1, Math.min(KMAX + (TL.HEAVY.some(([a, b]) => t >= a && t < b) ? 4 : 0), Math.ceil(screenSpeed(t) / 6)));
  renderer.setRenderTarget(rtAcc); renderer.setClearColor(0x000000, 0); renderer.clear(true, false, false);
  for (let s = 0; s < K; s++) {
    const ts = Math.min(DUR, Math.max(0, t + (K > 1 ? ((s + 0.5) / K - 0.5) * (0.5 / FPS) : 0)));
    apply(ts); renderer.setRenderTarget(rtSub); renderer.setClearColor(0x000000, 1); renderer.clear(true, true, true);
    quad.material = bgMat; renderer.render(qScene, qCam); renderer.clearDepth(); renderer.render(fg, camera);
    accMat.uniforms.tex.value = rtSub.texture; accMat.uniforms.w.value = 1 / K; fsq(accMat, rtAcc);
  }
  const C = apply(t);
  renderer.setRenderTarget(rtDepth); renderer.setClearColor(0x000000, 1); renderer.clear(true, true, true); renderer.render(fg, camera);
  postMat.uniforms.tCol.value = rtAcc.texture; postMat.uniforms.tDepth.value = rtDepth.depthTexture;
  postMat.uniforms.focus.value = C.focus * 1000; postMat.uniforms.ap.value = C.ap; postMat.uniforms.seed.value = frame * 0.618;
  fsq(postMat, null); overlay(t);
  return { K, t };
};
window.scan = () => { const bad = []; let prev = null; for (let t = 0; t < DUR; t += 0.05) { const c = camState(t); const alt = c.cam.length() - Rp; if (alt < 0.004) bad.push([t.toFixed(2), alt.toFixed(3)]); } return JSON.stringify(bad.slice(0, 40)); };
window.probe = (ts) => ts.map((t) => { const c = camState(t); return [t.toFixed(2), "camAlt", (c.cam.length() - Rp).toFixed(3), "d", c.focus.toFixed(4), "car", carMi(t).toFixed(2)].join(" "); }).join("\n");
await document.fonts.ready;
window.DUR = DUR; document.documentElement.dataset.ready = "1";
