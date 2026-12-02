// The Same Sunset on Every Planet: 3D renderer (three.js r160 in headless Chromium, SwiftShader).
// Python (scripts/film3d.py) computes every state (camera, pose, Sun, uniforms); this page renders it:
//   sky pass (the film's single-scattering shader, ray from the camera) -> horizon backdrop (plate above the horizon)
//   -> ground (the owner's plate projected from the reconstructed home lens, blended into procedural 3D terrain where
//   the plate would be magnified or is missing) -> rocks -> the astronaut (jointed 3D model) -> shadows -> particles
//   -> K sub-frames accumulated over a 180-degree shutter (motion blur) -> depth of field (gather, after the studio's
//   "Made with Claude" film) -> bloom -> 8-bit read-back. Space mode (flights) renders planets + Sun + stars.
// World coordinates from Python: x right, y up, z away from the home lens; here z is flipped (three is right-handed).
import * as THREE from "three";

const W = 1920, H = 1080;
THREE.ColorManagement.enabled = false;
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: false, powerPreference: "high-performance" });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.autoClear = false;                                   // accumulation adds into its target: every clear is explicit
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = true;
document.body.appendChild(renderer.domElement);
const gl = renderer.getContext();

const P = (v) => new THREE.Vector3(v[0], v[1], -v[2]);          // Python world -> three
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, W / H, 0.05, 30000);
let ENV = null, CFG = null, SKYU = null, TERR = null, FIG = null, ROCKS = null, LIFE = {}, SPACE = null;

/* ---------------- sky ---------------- */
async function skyMaterial() {
  const html = await (await fetch("/sky.html")).text();
  let fs = html.slice(html.indexOf("const FS=`") + 10);
  fs = fs.slice(0, fs.indexOf("`;"));
  fs = fs.replace("#version 300 es", "");
  const uniforms = {};
  return new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms, depthTest: false, depthWrite: false,
    vertexShader: "in vec3 position; out vec3 vDir; void main(){ vDir = vec3(0.0, 0.0, 1.0); gl_Position = vec4(position.xy, 0.9999, 1.0); }",
    fragmentShader: fs
  });
}
function setU(mat, k, v) {
  if (!mat.uniforms[k]) mat.uniforms[k] = { value: null };
  const u = mat.uniforms[k];
  if (Array.isArray(v)) {
    if (v.length === 2) u.value = new THREE.Vector2(...v);
    else if (v.length === 3) u.value = new THREE.Vector3(...v);
    else if (v.length === 4) u.value = new THREE.Vector4(...v);
    else u.value = v;
  } else u.value = v;
}

/* ---------------- shared GLSL: noise + per-world terrain ---------------- */
const NOISE = `
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 h22(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ s += a*vn(p); p = p*2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
vec3 worley(vec2 p){ vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0; vec2 id = vec2(0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec2 g = vec2(float(x), float(y)); vec2 o = h22(i+g); float d = length(g+o-f);
    if (d < d1){ d2 = d1; d1 = d; id = i+g; } else if (d < d2) d2 = d; }
  return vec3(d1, d2, h21(id)); }
uniform int world;      // 0 earth 1 mercury 2 venus 3 mars 4 europa 5 titan 6 uranus 7 triton 8 pluto
uniform float seaZ;
// terrain height in metres (python world x, z)
float terrainH(vec2 q){
  if (world == 0){ if (q.y > seaZ - 1.0) return 0.0;
    float rip = sin(q.x*7.0 + q.y*1.3 + 2.0*vn(q*0.9))*0.012 + fbm(q*0.35)*0.20 + fbm(q*3.0)*0.02; return rip - 0.11; }
  if (world == 1){ vec3 w = worley(q*0.55); float crater = smoothstep(0.42, 0.0, w.x)*-0.10*step(0.7, w.z) + smoothstep(0.42,0.5,w.x)*0.03*step(0.7,w.z);
    return (fbm(q*0.25)-0.5)*0.35 + (fbm(q*4.0)-0.5)*0.015 + crater; }
  if (world == 2){ vec3 w = worley(q*0.8); return (w.z - 0.5)*0.05 - smoothstep(0.06, 0.0, w.y - w.x)*0.04 + (fbm(q*0.3)-0.5)*0.25; }
  if (world == 3){ return (fbm(q*0.22)-0.5)*0.45 + (fbm(q*2.5)-0.5)*0.025 + sin(q.x*3.1+q.y*0.8+vn(q)*3.0)*0.006; }
  if (world == 4){ vec3 w = worley(q*0.35); return (fbm(q*0.3)-0.5)*0.25 - smoothstep(0.05,0.0,w.y-w.x)*0.05 + fbm(q*5.0)*0.01; }
  if (world == 5){ return (fbm(q*0.3)-0.5)*0.22 + (fbm(q*3.0)-0.5)*0.02; }
  if (world == 7 || world == 8){ vec3 w = worley(q*(world == 8 ? 0.12 : 0.4)); float ridge = smoothstep(0.08, 0.0, w.y-w.x);
    return (fbm(q*0.25)-0.5)*0.2 + ridge*(world == 8 ? 0.18 : 0.05) + (fbm(q*4.0)-0.5)*0.012; }
  return 0.0;
}
`;

/* ---------------- ground: projected plate + procedural terrain ---------------- */
function sinhGrid(N, A, k) {
  const g = new THREE.BufferGeometry();
  const xs = new Float32Array(N + 1);
  for (let i = 0; i <= N; i++) { const u = (i / N) * 2 - 1; xs[i] = (A * Math.sinh(k * u)) / Math.sinh(k); }
  const pos = new Float32Array((N + 1) * (N + 1) * 3), idx = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const o = (j * (N + 1) + i) * 3; pos[o] = xs[i]; pos[o + 1] = 0; pos[o + 2] = xs[j]; }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}
const TERR_VS = `
${NOISE}
uniform vec3 camPos; uniform float fcam, Fh, h0, PW, PH, HOR; uniform vec3 figPos; uniform float wForce;
varying vec3 vW; varying float vMag; varying vec3 vN;
float plateMag(vec3 p){
  float Zp = -p.z; if (Zp < 11.0) return 9.0;
  float D = max(distance(camPos, p), 0.05);
  float rl = (fcam/Fh) * (Zp/D);
  float rv = fcam * max(camPos.y, 0.05) * Zp*Zp / (Fh * h0 * D*D);
  float u = PW*0.5 + p.x/Zp*Fh;
  float out_ = smoothstep(PW*0.5 - 240.0, PW*0.5, abs(u - PW*0.5));
  return max(max(rl, rv), out_*9.0);
}
void main(){
  vec3 p = (modelMatrix * vec4(position, 1.0)).xyz;
  float m = plateMag(p);
  float w = max(smoothstep(1.3, 2.8, m), wForce);
  vec2 q = vec2(p.x, -p.z);
  float flat_ = smoothstep(0.5, 1.4, distance(q, vec2(figPos.x, -figPos.z)));
  float amp = w * flat_;
  p.y += terrainH(q) * amp;
  float e = 0.05;
  float hx = (terrainH(q + vec2(e, 0.0)) - terrainH(q - vec2(e, 0.0))) * amp, hz = (terrainH(q + vec2(0.0, e)) - terrainH(q - vec2(0.0, e))) * amp;
  vN = normalize(vec3(-hx/(2.0*e), 1.0, hz/(2.0*e)));
  vW = p; vMag = m;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const TERR_FS = `
${NOISE}
uniform sampler2D plate; uniform sampler2D seaMask; uniform sampler2D foamMask;
uniform vec3 camPos; uniform float fcam, Fh, h0, PW, PH, HOR, time, wForce;
uniform vec3 c1, c2, c3, gain, sunDir, sunCol, ambCol, fogCol; uniform float fogAmt, fogDist, lightK;
uniform vec3 figPos; uniform vec3 seaCol;
varying vec3 vW; varying float vMag; varying vec3 vN;
vec4 plateAt(vec3 p){
  float Zp = -p.z; if (Zp < 11.0) return vec4(0);
  float u = PW*0.5 + p.x/Zp*Fh; float v = HOR + h0*Fh/Zp;
  if (u < 0.0 || u > PW || v > PH) return vec4(0);
  vec2 uv = vec2(u/PW, 1.0 - v/PH);
  vec4 c = texture(plate, uv);
  if (world == 0){                                    // waves rolling in + foam breaking along the shore
    float sea = texture(seaMask, uv).r; float rho = 900.0/max(v - HOR + 4.0, 1.0);
    c.rgb *= 1.0 + 0.07*sea*smoothstep(HOR + 8.0, HOR + 30.0, v)*sin(6.2832*(rho*0.16 + time/5.0) + 0.6*sin(u*0.004 + time*0.3));
    float fm = texture(foamMask, uv).r; float run = 0.5 + 0.5*sin(u*0.006 - time*0.9 + 1.5*sin(u*0.0013 + time*0.2));
    c.rgb *= 1.0 + 0.30*fm*(run - 0.45);
  }
  if (world == 5){ float lake = texture(seaMask, uv).r; float rho = 600.0/max(v - HOR + 3.0, 1.0);
    c.rgb *= 1.0 + 0.10*lake*smoothstep(HOR + 6.0, HOR + 26.0, v)*sin(rho*0.5 + time*1.1 + 0.8*sin(u*0.01 + time*0.4)); }
  return c;
}
vec3 procColor(vec2 q, vec3 n){
  float n1 = fbm(q*0.15), n2 = fbm(q*1.7), n3 = vn(q*14.0);
  vec3 c = mix(c1, c2, smoothstep(0.35, 0.75, n1));
  c *= 0.86 + 0.22*n2 + 0.08*(n3 - 0.5);
  if (world == 0){ float wet = smoothstep(seaZ - 6.0, seaZ - 1.0, q.y); c = mix(c, c3, wet*0.75); }
  if (world == 1){ vec3 w = worley(q*0.55); c *= 1.0 - 0.18*step(0.7, w.z)*smoothstep(0.42, 0.0, w.x); }
  if (world == 2){ vec3 w = worley(q*0.8); c *= 0.85 + 0.3*w.z; c = mix(c, c3, smoothstep(0.04, 0.0, w.y - w.x)*0.45); }
  if (world == 4){ vec3 w = worley(q*0.35); float crack = smoothstep(0.04, 0.0, w.y - w.x) * step(0.35, fbm(q*0.5));
    c = mix(c, c3, crack*0.85); }
  if (world == 7 || world == 8){ vec3 w = worley(q*(world == 8 ? 0.12 : 0.4)); c = mix(c, c3, smoothstep(0.08, 0.0, w.y - w.x)*0.6); }
  if (world == 5){ vec3 w = worley(q*3.0); c *= 0.85 + 0.3*smoothstep(0.5, 0.1, w.x); }
  return c;
}
out vec4 fragColor_;
void main(){
  vec3 p = vW; vec2 q = vec2(p.x, -p.z);
  float m = vMag;
  float w = max(smoothstep(1.3, 2.8, m), wForce);
  vec3 n = normalize(vN + vec3(vn(q*9.0) - 0.5, 0.0, vn(q*9.0 + 7.7) - 0.5) * 0.25 * w);
  vec4 pl = plateAt(p);
  if (w < 0.004 && pl.a > 0.995){ vec3 col = pl.rgb/pl.a*gain; float dist = distance(camPos, p); fragColor_ = vec4(mix(col, fogCol, fogAmt*(1.0 - exp(-dist/fogDist))), 1.0); return; }
  float d0 = max(sunDir.y, 0.04);
  float shade = lightK * (0.97 + 0.30*clamp((dot(n, sunDir) - d0)/max(d0, 0.15), -1.0, 1.0));
  shade = clamp(shade, 0.25, 1.8);
  vec3 pc = procColor(q, n) * shade;
  if (world == 0 && q.y > seaZ){ pc = seaCol * (0.9 + 0.2*vn(vec2(q.x*0.3, q.y*2.0 - time*0.6))) * (1.0 + 0.25*smoothstep(seaZ + 1.5, seaZ, q.y)); }
  float usePlate = pl.a * (1.0 - w);
  vec3 col = mix(pc, pl.rgb / max(pl.a, 1e-3), usePlate);
  col *= gain;
  float dist = distance(camPos, p);
  col = mix(col, fogCol, fogAmt * (1.0 - exp(-dist / fogDist)) * (1.0 - usePlate));
  fragColor_ = vec4(col, 1.0);
}`;

function terrain(cfg) {
  const geo = sinhGrid(Number(new URLSearchParams(location.search).get("grid") ?? 300), 12000, 9.5);
  const tex = (url) => { const t = new THREE.TextureLoader().load(url); t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; return t; };
  const U = {
    plate: { value: tex(cfg.plate) }, seaMask: { value: cfg.seaMask ? tex(cfg.seaMask) : null }, foamMask: { value: cfg.foamMask ? tex(cfg.foamMask) : null },
    camPos: { value: new THREE.Vector3() }, fcam: { value: 1000 }, Fh: { value: cfg.Fh }, h0: { value: cfg.h0 }, PW: { value: cfg.PW }, PH: { value: cfg.PH }, HOR: { value: cfg.HOR },
    time: { value: 0 }, wForce: { value: 0 }, world: { value: cfg.worldId }, seaZ: { value: cfg.seaZ },
    c1: { value: new THREE.Vector3(...cfg.c1) }, c2: { value: new THREE.Vector3(...cfg.c2) }, c3: { value: new THREE.Vector3(...cfg.c3) },
    gain: { value: new THREE.Vector3(1, 1, 1) }, sunDir: { value: new THREE.Vector3(0, 0.05, 1) }, sunCol: { value: new THREE.Vector3(1, 1, 1) },
    ambCol: { value: new THREE.Vector3(0.3, 0.3, 0.3) }, fogCol: { value: new THREE.Vector3(0.5, 0.5, 0.5) }, fogAmt: { value: 0 }, fogDist: { value: 1500 },
    lightK: { value: 1 }, figPos: { value: new THREE.Vector3(0, 0, -cfg.ZF) }, seaCol: { value: new THREE.Vector3(...(cfg.seaCol || [0.2, 0.25, 0.3])) }
  };
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: U, vertexShader: TERR_VS, fragmentShader: TERR_FS });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.position.set(0, 0, -cfg.ZF);
  scene.add(mesh);
  // the same displaced surface again, only to receive the shadows
  const sm = new THREE.ShadowMaterial({ opacity: cfg.shadowOpacity, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  sm.onBeforeCompile = (sh) => {
    for (const k of ["camPos", "fcam", "Fh", "h0", "PW", "PH", "HOR", "world", "seaZ", "figPos", "wForce"]) sh.uniforms[k] = U[k];
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\n" + NOISE +
      "uniform vec3 camPos; uniform float fcam, Fh, h0, PW, PH, HOR; uniform vec3 figPos; uniform float wForce;\n" +
      TERR_VS.slice(TERR_VS.indexOf("float plateMag"), TERR_VS.indexOf("void main")));
    sh.vertexShader = sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      { vec3 pw = (modelMatrix * vec4(transformed, 1.0)).xyz; float w = max(smoothstep(1.3, 2.8, plateMag(pw)), wForce);
        vec2 q = vec2(pw.x, -pw.z); float flat_ = smoothstep(0.5, 1.4, distance(q, vec2(figPos.x, -figPos.z)));
        transformed.y += terrainH(q) * w * flat_; }`);
  };
  const shadowMesh = new THREE.Mesh(sinhGrid(160, 140, 3.5), sm);
  shadowMesh.receiveShadow = true;
  shadowMesh.frustumCulled = false;
  shadowMesh.position.copy(mesh.position);
  shadowMesh.renderOrder = 2;
  scene.add(shadowMesh);
  // the plate above the horizon (buttes, the sea line) on a far cylinder, mapped by direction from the home lens
  const cyl = new THREE.CylinderGeometry(2400, 2400, 900, 256, 1, true);
  const bmat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.BackSide,
    uniforms: { plate: U.plate, Fh: U.Fh, h0: U.h0, PW: U.PW, PH: U.PH, HOR: U.HOR, gain: U.gain, fogCol: U.fogCol, fogAmt: U.fogAmt },
    vertexShader: "out vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }",
    fragmentShader: `uniform sampler2D plate; uniform float Fh, h0, PW, PH, HOR, fogAmt; uniform vec3 gain, fogCol; in vec3 vW; out vec4 o;
      void main(){ vec3 d = normalize(vW - vec3(0.0, h0, 0.0)); float dz = -d.z; if (dz < 0.05) discard;
        float u = PW*0.5 + d.x/dz*Fh, v = HOR - d.y/dz*Fh; if (u < 0.0 || u > PW || v < 0.0 || v > HOR + 4.0) discard;
        vec4 c = texture(plate, vec2(u/PW, 1.0 - v/PH)); float a = c.a * smoothstep(HOR + 4.0, HOR + 1.0, v);
        if (a < 0.01) discard; vec3 col = c.rgb/max(c.a,1e-3)*gain; o = vec4(mix(col, fogCol, fogAmt*0.6), a); }`
  });
  const back = new THREE.Mesh(cyl, bmat);
  back.position.set(0, 0, 0);
  back.renderOrder = -5;
  back.frustumCulled = false;
  scene.add(back);
  return { mesh, shadowMesh, U, back };
}

/* ---------------- the astronaut ---------------- */
function fabricNormal() {
  const N = 256, c = document.createElement("canvas"); c.width = c.height = N;
  const g = c.getContext("2d"), img = g.createImageData(N, N), hgt = new Float32Array(N * N);
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let h = 0.25 * Math.sin(x * 0.9) * Math.sin(y * 0.9) + 0.6 * rnd();
    if (y % 64 < 3 || x % 128 < 2) h -= 2.5;                                   // seams
    hgt[y * N + x] = h;
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const hx = hgt[y * N + ((x + 1) % N)] - hgt[y * N + ((x + N - 1) % N)], hy = hgt[((y + 1) % N) * N + x] - hgt[((y + N - 1) % N) * N + x];
    const nx = -hx * 0.25, ny = -hy * 0.25, l = Math.hypot(nx, ny, 1), o = (y * N + x) * 4;
    img.data[o] = (nx / l * 0.5 + 0.5) * 255; img.data[o + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[o + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); t.colorSpace = THREE.NoColorSpace;
  return t;
}
function roundedBox(w, h, d, r, seg = 4) {
  const g = new THREE.BoxGeometry(w, h, d, seg * 2, seg * 2, seg * 2), p = g.attributes.position, v = new THREE.Vector3(), hw = [w / 2 - r, h / 2 - r, d / 2 - r];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const inner = new THREE.Vector3(Math.max(-hw[0], Math.min(hw[0], v.x)), Math.max(-hw[1], Math.min(hw[1], v.y)), Math.max(-hw[2], Math.min(hw[2], v.z)));
    const n = v.clone().sub(inner); if (n.lengthSq() > 1e-12) n.normalize().multiplyScalar(r);
    inner.add(n); p.setXYZ(i, inner.x, inner.y, inner.z);
  }
  g.computeVertexNormals();
  return g;
}
function astronaut(cfg) {
  const nrm = fabricNormal();
  const suit = new THREE.MeshStandardMaterial({ color: new THREE.Color(...cfg.suit), roughness: 0.86, metalness: 0.0, normalMap: nrm, normalScale: new THREE.Vector2(0.55, 0.55) });
  const shell = new THREE.MeshStandardMaterial({ color: new THREE.Color(...cfg.shell), roughness: 0.38, metalness: 0.1 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x07080a, roughness: 0.9 });
  const envRT = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType });
  const visorM = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.75, 0.62, 0.42), metalness: 1.0, roughness: 0.05, envMap: envRT.texture, envMapIntensity: 1.0 });
  const M = (geo, mat, parent, pos, rot) => { const m = new THREE.Mesh(geo, mat); if (pos) m.position.set(...pos); if (rot) m.rotation.set(...rot); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  const caps = (r, len, seg = 12) => new THREE.CapsuleGeometry(r, len, 6, seg);
  const root = new THREE.Group(), pelvis = new THREE.Group(), torso = new THREE.Group(), head = new THREE.Group();
  root.add(pelvis); pelvis.add(torso); pelvis.add(head);
  // hips + belt
  M(caps(0.165, 0.16), suit, pelvis, [0, 0, 0], [0, 0, Math.PI / 2]);
  M(new THREE.TorusGeometry(0.185, 0.025, 8, 32), dark, pelvis, [0, 0.1, 0], [Math.PI / 2, 0, 0]);
  // torso: a lathe barrel, wider than deep
  const prof = [[0.0, 0.05], [0.16, 0.06], [0.19, 0.14], [0.205, 0.26], [0.21, 0.36], [0.19, 0.44], [0.12, 0.5], [0.0, 0.51]].map(([r, y]) => new THREE.Vector2(r, y));
  const body = M(new THREE.LatheGeometry(prof, 32), suit, torso); body.scale.set(1.18, 1, 0.82);
  M(roundedBox(0.26, 0.15, 0.05, 0.015, 2), shell, torso, [0, 0.33, -0.165]);                 // chest control box
  for (let i = 0; i < 3; i++) M(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 10), dark, torso, [-0.07 + i * 0.07, 0.33, -0.19], [Math.PI / 2, 0, 0]);
  M(caps(0.12, 0.34), suit, torso, [0, 0.4, 0], [0, 0, Math.PI / 2]);                          // shoulder yoke
  // backpack with detail (behind = +z here)
  const bp = new THREE.Group(); bp.position.set(0, 0.3, 0.2); torso.add(bp);
  M(roundedBox(0.38, 0.5, 0.18, 0.05), shell, bp);
  M(roundedBox(0.30, 0.10, 0.03, 0.012, 2), dark, bp, [0, 0.12, 0.095]);
  M(roundedBox(0.30, 0.10, 0.03, 0.012, 2), dark, bp, [0, -0.06, 0.095]);
  M(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 12), suit, bp, [0.2, 0, 0.0]);
  M(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 12), suit, bp, [-0.2, 0, 0.0]);
  const hose = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.16, 0.2, -0.05), new THREE.Vector3(0.2, 0.05, -0.2), new THREE.Vector3(0.1, -0.05, -0.36)]), 20, 0.018, 8);
  M(hose, dark, bp);
  // helmet
  M(new THREE.TorusGeometry(0.11, 0.03, 10, 32), shell, head, [0, 0.02, 0], [Math.PI / 2, 0, 0]);
  M(new THREE.SphereGeometry(0.147, 40, 28), shell, head, [0, 0.19, 0]);
  const visor = M(new THREE.SphereGeometry(0.153, 48, 32, Math.PI * 1.12, Math.PI * 0.76, Math.PI * 0.24, Math.PI * 0.40), visorM, head, [0, 0.185, -0.012]);
  visor.castShadow = false;
  M(new THREE.BoxGeometry(0.05, 0.03, 0.05), dark, head, [0.13, 0.27, 0.0]);                  // helmet lamp
  // limbs
  const limb = (r0, r1, len, folds) => {
    const g = new THREE.Group(); const m = M(caps((r0 + r1) / 2, len - (r0 + r1)), suit, g, [0, -len / 2, 0]);
    m.scale.set(1, 1, 1);
    for (let i = 0; i < folds; i++) M(new THREE.TorusGeometry((r0 + r1) / 2 + 0.004, 0.012, 6, 20), suit, g, [0, -len * (0.25 + 0.5 * i / Math.max(folds - 1, 1)), 0], [Math.PI / 2, 0, 0]);
    return g;
  };
  const bones = { root, pelvis, torso, head, arm: {}, leg: {} };
  for (const side of [1, -1]) {
    const s = side > 0 ? "r" : "l";
    const ua = limb(0.1, 0.09, 0.29, 3), fa = limb(0.09, 0.08, 0.27, 2);
    pelvis.add(ua); ua.add(fa); fa.position.set(0, -0.29, 0);
    M(new THREE.SphereGeometry(0.075, 16, 12), suit, ua, [0, -0.29, 0]);                       // elbow
    const hand = new THREE.Group(); fa.add(hand); hand.position.set(0, -0.27, 0);
    M(new THREE.CylinderGeometry(0.06, 0.07, 0.06, 16), shell, hand, [0, 0.01, 0]);            // glove cuff
    M(roundedBox(0.08, 0.085, 0.045, 0.018, 2), suit, hand, [0, -0.05, 0]);                    // palm
    for (let f = 0; f < 4; f++) M(caps(0.012, 0.045, 8), suit, hand, [(-0.027 + f * 0.018) * side, -0.115, -0.006], [0.35, 0, 0]);
    M(caps(0.013, 0.04, 8), suit, hand, [0.045 * side, -0.07, -0.012], [0.4, 0, 0.7 * side]);
    const th = limb(0.125, 0.11, 0.42, 3), sh = limb(0.11, 0.1, 0.40, 2);
    pelvis.add(th); th.add(sh); sh.position.set(0, -0.42, 0); th.position.set(0.105 * side, -0.02, 0);
    M(new THREE.SphereGeometry(0.105, 16, 12), shell, th, [0, -0.42, -0.02]);                  // knee pad
    const boot = new THREE.Group(); sh.add(boot); boot.position.set(0, -0.40, 0);
    M(caps(0.085, 0.16, 10), shell, boot, [0, -0.03, -0.05], [Math.PI / 2, 0, 0]);
    M(roundedBox(0.15, 0.035, 0.31, 0.012, 2), dark, boot, [0, -0.1, -0.05]);                  // sole
    bones.arm[s] = { ua, fa, hand }; bones.leg[s] = { th, sh, boot };
  }
  scene.add(root);
  const cubeCam = new THREE.CubeCamera(0.1, 20000, envRT);
  return { root, bones, visorM, envRT, cubeCam, suit, shell };
}
const D2R = Math.PI / 180;
const qEuler = (x, y, z, order = "XYZ") => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, order));
function limbQ(pitch, out, side) { return qEuler(pitch * D2R, 0, out * side * D2R, "XYZ"); }   // Rx(pitch) * Rz(out*side): down -> limb_dir
function applyPose(F, p, ZF) {
  const b = F.bones;
  b.root.position.set(p.x, 0, -(ZF + p.z));
  b.root.rotation.set(0, -p.yaw * D2R, 0);
  b.pelvis.position.set(0, 0.92 + p.pelvis, 0);
  const qLean = qEuler(-p.lean * D2R, 0, 0), qTw = qEuler(0, -p.twist * D2R, 0);
  b.torso.quaternion.copy(qTw).multiply(qLean);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(qLean);
  const chest = up.clone().multiplyScalar(0.44);
  b.head.position.copy(chest.clone().add(up.clone().multiplyScalar(0.04)));
  b.head.quaternion.copy(qEuler(0, -p.hyaw * D2R, 0)).multiply(qEuler(-(p.lean - 0.8 * p.hpitch) * D2R, 0, 0));
  for (const side of [1, -1]) {
    const s = side > 0 ? "r" : "l", A = b.arm[s], L = b.leg[s];
    A.ua.position.copy(chest).add(new THREE.Vector3(0.245 * side, -0.06, 0).applyQuaternion(qTw));
    const q1 = qTw.clone().multiply(limbQ(p[s + "sh"], p[s + "sho"], side));
    const q2 = qTw.clone().multiply(limbQ(p[s + "sh"] + p[s + "elb"], p[s + "sho"] * 0.7, side));
    A.ua.quaternion.copy(q1);
    A.fa.quaternion.copy(q1.clone().invert().multiply(q2));
    A.hand.quaternion.identity();
    const q3 = limbQ(p[s + "hip"], p[s + "hipo"], side), q4 = limbQ(p[s + "hip"] - p[s + "knee"], p[s + "hipo"] * 0.5, side);
    L.th.quaternion.copy(q3);
    L.sh.quaternion.copy(q3.clone().invert().multiply(q4));
    L.boot.quaternion.copy(q4.clone().invert());                                            // boots stay level with the body
  }
}

/* ---------------- rocks / pebbles (instanced, near the figure) ---------------- */
function rocks(cfg) {
  if (!cfg.rocks) return null;
  const r = cfg.rocks, N = r.n;
  const g = new THREE.IcosahedronGeometry(1, 2);
  const pos = g.attributes.position;
  let s = 11; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < pos.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(pos, i); const k = 1 + (rnd() - 0.5) * r.jag; v.multiplyScalar(k); v.y *= r.flat; pos.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(...r.color), roughness: 0.92, flatShading: r.flatShade });
  const mesh = new THREE.InstancedMesh(g, mat, N);
  mesh.castShadow = true; mesh.receiveShadow = true;
  const items = [];
  for (let i = 0; i < N; i++) {
    let x, z, d;
    do { x = (rnd() * 2 - 1) * r.radius; z = (rnd() * 2 - 1) * r.radius; d = Math.hypot(x, z); } while (d < 1.6);
    const sc = r.size * Math.pow(rnd(), 2.2) + r.size * 0.12;
    items.push({ x, z: cfg.ZF + z, sc, rot: rnd() * 6.28, tilt: rnd() * 0.4 });
  }
  if (cfg.seaZ) for (const it of items) if (it.z > cfg.seaZ - 2) it.sc = 0;
  scene.add(mesh);
  return { mesh, items };
}
function updateRocks(R, camPos, fcam, cfg) {
  if (!R) return;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
  R.items.forEach((it, i) => {
    const D = Math.hypot(camPos.x - it.x, camPos.y, camPos.z + it.z);
    const rl = (fcam / cfg.Fh) * (it.z / D), rv = fcam * Math.max(camPos.y, 0.05) * it.z * it.z / (cfg.Fh * cfg.h0 * D * D);
    const out = Math.abs(cfg.Fh * it.x / it.z) > cfg.PW / 2 ? 9 : 0;
    const mm = Math.max(rl, rv, out);
    const w = Math.min(Math.max((mm - 1.3) / 1.5, 0), 1);
    const k = w * w * (3 - 2 * w) * it.sc;
    q.setFromEuler(new THREE.Euler(it.tilt, it.rot, 0));
    m.compose(pv.set(it.x, -0.12 * k, -it.z), q, sv.set(k, k, k));
    R.mesh.setMatrixAt(i, m);
  });
  R.mesh.instanceMatrix.needsUpdate = true;
}

/* ---------------- living layers in 3D ---------------- */
function billboard(kind, cfg) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time: { value: 0 }, col: { value: new THREE.Vector3(...(kind === "plume" ? [0.05, 0.05, 0.06] : [0.62, 0.42, 0.28])) }, amt: { value: 1 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    fragmentShader: `${NOISE.replace(/uniform[^;]*;/g, "").replace(/float terrainH[\s\S]*$/, "")}
      uniform float time, amt; uniform vec3 col; varying vec2 vUv;
      void main(){ float u = vUv.x - 0.5, v = vUv.y;
        ${kind === "plume"
          ? "float trail = clamp((v - 0.78)/0.22, 0.0, 1.0); float cx = -pow(trail, 1.5)*0.35; float wdt = 0.02 + 0.03*v + 0.12*trail; float n = fbm(vec2(u*8.0, v*6.0 - time*0.12)); float a = exp(-pow((u - cx)/wdt, 2.0))*(0.55 + 0.45*n)*smoothstep(0.0, 0.15, v)*(1.0 - 0.5*trail)*0.42;"
          : "float cx = 0.06*sin(v*7.0 + time*1.3)*v; float wdt = 0.04 + 0.2*pow(v, 1.3); float n = fbm(vec2(u*6.0 + time*0.4, v*10.0 - time*1.5)); float a = exp(-pow((u - cx)/wdt, 2.0))*(0.5 + 0.5*n)*smoothstep(0.0, 0.2, v)*smoothstep(1.0, 0.7, v)*0.3;"}
        gl_FragColor = vec4(col, a*amt); }`
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  m.renderOrder = 1; scene.add(m);
  return m;
}
function particles(n, seed) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3);
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ size: 0.035, sizeAttenuation: true, transparent: true, opacity: 0.5, depthWrite: false, color: 0xffffff });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; scene.add(pts);
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const base = []; for (let i = 0; i < n; i++) base.push([rnd(), rnd(), rnd(), rnd()]);
  return { pts, base };
}
function birds() {
  const grp = new THREE.Group(); scene.add(grp);
  const mat = new THREE.LineBasicMaterial({ color: 0x140f0f, transparent: true, opacity: 0.8 });
  const list = [];
  for (let i = 0; i < 4; i++) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(15), 3)); const l = new THREE.Line(g, mat); grp.add(l); list.push(l); }
  return list;
}

/* ---------------- space (flights) ---------------- */
function spaceScene() {
  const S = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(36, W / H, 0.1, 100000);
  const starMat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { invVP: { value: new THREE.Matrix4() }, camP: { value: new THREE.Vector3() } },
    vertexShader: "void main(){ gl_Position = vec4(position.xy, 0.9999, 1.0); }",
    fragmentShader: `uniform mat4 invVP; uniform vec3 camP;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){ vec2 ndc = gl_FragCoord.xy/vec2(${W}.0, ${H}.0)*2.0 - 1.0; vec4 pw = invVP*vec4(ndc, 1.0, 1.0); vec3 rd = normalize(pw.xyz/pw.w - camP);
        vec3 q = rd*520.0; vec3 c = floor(q); float hs = h21(c.xy + c.z*17.31); vec3 f = fract(q) - 0.5;
        float m = step(0.9955, hs)*exp(-dot(f,f)*20.0)*(0.3 + 1.2*h21(c.zy + 3.1));
        gl_FragColor = vec4(vec3(0.85, 0.9, 1.0)*m, 1.0); }`
  });
  const stars = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), starMat); stars.frustumCulled = false; stars.renderOrder = -10; S.add(stars);
  const light = new THREE.DirectionalLight(0xffffff, 2.2); S.add(light); S.add(light.target);
  S.add(new THREE.AmbientLight(0xffffff, 0.04));
  const sunMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { r: { value: 0.1 }, a: { value: 1 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    fragmentShader: "uniform float r, a; varying vec2 vUv; void main(){ float d = length(vUv - 0.5)*2.0; float disk = smoothstep(r, r*0.85, d); float g = 0.9/pow(1.0 + pow(d/(r*1.4), 2.0), 1.5) + 0.18*exp(-d/(r*5.0)); g *= smoothstep(1.0, 0.6, d); gl_FragColor = vec4(vec3(1.0, 0.98, 0.94)*max(disk, g)*a, 1.0); }" });
  const sun = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sunMat); S.add(sun);
  const atmoMat = (col, k) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
    uniforms: { col: { value: new THREE.Vector3(...col) }, k: { value: k }, a: { value: 1 }, L: { value: new THREE.Vector3(0.55, 0.42, 0.72) } },
    vertexShader: "varying vec3 vN, vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }",
    fragmentShader: "uniform vec3 col, L; uniform float k, a; varying vec3 vN, vV; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 3.0); float lit = clamp(dot(-vN, normalize(L)) + 0.45, 0.0, 1.0); gl_FragColor = vec4(col*f*k*lit*a, 1.0); }" });
  const tl = new THREE.TextureLoader();
  const spheres = {};
  const mk = (name, atmo) => {
    const t = tl.load(`/tex/ptex-${name}.png`); t.colorSpace = THREE.NoColorSpace;
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.MeshStandardMaterial({ map: t, roughness: 1, metalness: 0, transparent: true }));
    g.add(m);
    let at = null;
    if (atmo) { at = new THREE.Mesh(new THREE.SphereGeometry(1 + atmo[1] * 2.2, 64, 48), atmoMat(atmo[0], atmo[2])); g.add(at); }
    g.visible = false; S.add(g);
    spheres[name] = { g, m, at };
  };
  return { S, cam, stars, light, sun, spheres, mk };
}

/* ---------------- post: accumulation -> DOF -> bloom -> read-back ---------------- */
const QUAD = new THREE.PlaneGeometry(2, 2);
const ORTHO = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
function fsq(mat) { const s = new THREE.Scene(); const m = new THREE.Mesh(QUAD, mat); m.frustumCulled = false; s.add(m); return { s, mat, render(target) { renderer.setRenderTarget(target); renderer.render(s, ORTHO); } }; }
const VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
const subMS = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: Number(new URLSearchParams(location.search).get('msaa') ?? 2) });
const subJ = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
const subB = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
const rtAcc = rt(W, H), rtDOF = rt(W, H), rtOut = new THREE.WebGLRenderTarget(W, H, { type: THREE.UnsignedByteType, depthBuffer: false });
const accQ = fsq(new THREE.ShaderMaterial({ uniforms: { tex: { value: null }, tex2: { value: null }, mixB: { value: 0 }, w: { value: 1 } }, vertexShader: VS, depthTest: false, depthWrite: false,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  fragmentShader: "uniform sampler2D tex, tex2; uniform float w, mixB; varying vec2 vUv; void main(){ vec3 c = texture2D(tex, vUv).rgb; if (mixB > 0.0) c = mix(c, texture2D(tex2, vUv).rgb, mixB); gl_FragColor = vec4(min(c, vec3(8.0))*w, w); }" }));
function clearT(t, c = 0x000000, a = 1) { renderer.setRenderTarget(t); renderer.setClearColor(c, a); renderer.state.buffers.depth.setMask(true); renderer.state.buffers.color.setMask(true); renderer.clear(true, true, true); }
const depthRT = new THREE.WebGLRenderTarget(W, H, { type: THREE.UnsignedByteType });
const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, blending: THREE.NoBlending });
const blurRT = rt(W / 2, H / 2);
const TW = Math.ceil(W / 16), TH = Math.ceil(H / 16);
const tileRT = rt(TW, TH, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), dilRT = rt(TW, TH, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
const DOFU = { tColor: { value: null }, tDepth: { value: null }, tTile: { value: null }, texel: { value: new THREE.Vector2(1 / W, 1 / H) }, focusDist: { value: 5 }, cocScale: { value: 10 }, maxCoc: { value: 18 }, radScale: { value: 1.8 }, nearClip: { value: 0.05 }, farClip: { value: 30000 } };
const dofBlur = fsq(new THREE.ShaderMaterial({ uniforms: DOFU, vertexShader: VS, fragmentShader: `#include <packing>
  uniform sampler2D tColor, tDepth, tTile; uniform vec2 texel; uniform float focusDist, cocScale, maxCoc, radScale, nearClip, farClip; varying vec2 vUv;
  float dist(vec2 uv){ float d = unpackRGBAToDepth(texture2D(tDepth, uv)); return -perspectiveDepthToViewZ(d, nearClip, farClip); }
  float coc(float z){ return clamp(cocScale * abs(1.0 - focusDist / z), 0.0, maxCoc); }
  void main(){ float z0 = dist(vUv); float c0 = coc(z0); vec3 col = texture2D(tColor, vUv).rgb; float tot = 1.0; float cOut = c0;
    float radius = radScale; float limit = min(maxCoc, texture2D(tTile, vUv).r + 1.0);
    for (int i = 0; i < 400; i++){ if (radius >= limit) break; float ang = float(i)*2.39996323; vec2 tc = vUv + vec2(cos(ang), sin(ang))*texel*radius;
      vec3 sc = texture2D(tColor, tc).rgb; float sz = dist(tc); float sCoc = coc(sz); if (sz > z0) sCoc = clamp(sCoc, 0.0, c0*2.0);
      float m = smoothstep(radius - 0.5, radius + 0.5, sCoc); col += mix(col/tot, sc, m); tot += 1.0; if (sz < z0) cOut = max(cOut, sCoc*m); radius += radScale/radius; }
    gl_FragColor = vec4(col/tot, cOut); }` }));
const dofTile = fsq(new THREE.ShaderMaterial({ uniforms: DOFU, vertexShader: VS, fragmentShader: `#include <packing>
  uniform sampler2D tDepth; uniform vec2 texel; uniform float focusDist, cocScale, maxCoc, nearClip, farClip; varying vec2 vUv;
  float coc(vec2 uv){ float d = unpackRGBAToDepth(texture2D(tDepth, uv)); float z = -perspectiveDepthToViewZ(d, nearClip, farClip); return clamp(cocScale*abs(1.0 - focusDist/z), 0.0, maxCoc); }
  void main(){ float m = 0.0; for (int y = 0; y < 5; y++) for (int x = 0; x < 5; x++) m = max(m, coc(vUv + (vec2(float(x), float(y)) - 2.0)*texel*3.6)); gl_FragColor = vec4(m); }` }));
const dofDil = fsq(new THREE.ShaderMaterial({ uniforms: { tTile: { value: null }, tt: { value: new THREE.Vector2(1 / TW, 1 / TH) } }, vertexShader: VS,
  fragmentShader: "uniform sampler2D tTile; uniform vec2 tt; varying vec2 vUv; void main(){ float m = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) m = max(m, texture2D(tTile, vUv + vec2(float(x), float(y))*tt).r); gl_FragColor = vec4(m); }" }));
const dofComp = fsq(new THREE.ShaderMaterial({ uniforms: { tColor: { value: null }, tBlur: { value: null } }, vertexShader: VS,
  fragmentShader: "uniform sampler2D tColor, tBlur; varying vec2 vUv; void main(){ vec4 b = texture2D(tBlur, vUv); vec3 s = texture2D(tColor, vUv).rgb; float w = smoothstep(0.7, 2.6, b.a); gl_FragColor = vec4(mix(s, b.rgb, w), 1.0); }" }));
const bl = [rt(W / 4, H / 4), rt(W / 4, H / 4), rt(W / 8, H / 8), rt(W / 8, H / 8)];
const bright = fsq(new THREE.ShaderMaterial({ uniforms: { tex: { value: null }, th: { value: 0.92 } }, vertexShader: VS,
  fragmentShader: "uniform sampler2D tex; uniform float th; varying vec2 vUv; void main(){ vec3 c = texture2D(tex, vUv).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c*smoothstep(th, th + 0.25, l), 1.0); }" }));
const gblur = fsq(new THREE.ShaderMaterial({ uniforms: { tex: { value: null }, dir: { value: new THREE.Vector2() } }, vertexShader: VS,
  fragmentShader: "uniform sampler2D tex; uniform vec2 dir; varying vec2 vUv; void main(){ vec3 c = vec3(0); float wt[7]; wt[0]=0.199; wt[1]=0.176; wt[2]=0.121; wt[3]=0.065; wt[4]=0.027; wt[5]=0.009; wt[6]=0.002; c += texture2D(tex, vUv).rgb*wt[0]; for (int i = 1; i < 7; i++){ c += (texture2D(tex, vUv + dir*float(i)).rgb + texture2D(tex, vUv - dir*float(i)).rgb)*wt[i]; } gl_FragColor = vec4(c, 1.0); }" }));
const finalQ = fsq(new THREE.ShaderMaterial({ uniforms: { tex: { value: null }, b1: { value: null }, b2: { value: null }, k: { value: 0.35 }, vig: { value: 0.18 } }, vertexShader: VS,
  fragmentShader: "uniform sampler2D tex, b1, b2; uniform float k, vig; varying vec2 vUv; void main(){ vec3 c = texture2D(tex, vUv).rgb + (texture2D(b1, vUv).rgb*0.6 + texture2D(b2, vUv).rgb*0.8)*k; vec2 d = vUv - 0.5; c *= 1.0 - vig*smoothstep(0.35, 0.9, length(d*vec2(1.6, 1.0))); gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0); }" }));

/* ---------------- state -> scene ---------------- */
let skyMesh = null, bgMesh = null, HIDE_DEPTH = [], sunLight = null, hemi = null, fillLight = null;
function setCamera(cam, c) {
  cam.position.copy(P(c.pos));
  cam.fov = c.vfov;
  cam.up.set(0, 1, 0);
  cam.lookAt(P(c.look));
  if (c.roll) cam.rotateZ(c.roll);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}
function applyWorld(st) {
  setCamera(camera, st.cam);
  const invVP = new THREE.Matrix4().multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
  for (const [k, v] of Object.entries(st.sky)) setU(skyMesh.material, k, v);
  setU(skyMesh.material, "invVP", invVP);
  setU(skyMesh.material, "camP", camera.position.clone());
  setU(skyMesh.material, "R", [W, H]);
  const U = TERR.U, fcam = (W / 2) / Math.tan(st.cam.hfov / 2);
  U.camPos.value.copy(camera.position); U.fcam.value = fcam; U.time.value = st.t;
  for (const k of ["gain", "sunCol", "ambCol", "fogCol"]) U[k].value.set(...st.terr[k]);
  U.sunDir.value.set(st.sunDir[0], st.sunDir[1], -st.sunDir[2]);
  U.fogAmt.value = st.terr.fogAmt; U.lightK.value = st.terr.lightK; U.wForce.value = st.terr.wForce || 0;
  if (FIG) { FIG.root.visible = st.fig.visible; applyPose(FIG, st.fig.pose, CFG.ZF); FIG.suit.color.setRGB(...st.fig.suit); }
  // lights: the Sun (casts the shadows) + sky fill
  const sd = new THREE.Vector3(st.sunDir[0], st.sunDir[1], -st.sunDir[2]);
  const fp = new THREE.Vector3(0, 1, -CFG.ZF);
  sunLight.position.copy(fp.clone().add(sd.clone().multiplyScalar(120)));
  sunLight.target.position.copy(fp);
  sunLight.intensity = st.light.sun; sunLight.color.setRGB(...st.light.sunCol);
  hemi.color.setRGB(...st.light.sky); hemi.groundColor.setRGB(...st.light.ground); hemi.intensity = st.light.hemi;
  TERR.shadowMesh.material.opacity = st.light.shadow;
  fillLight.intensity = st.light.fill || 0; fillLight.color.setRGB(0.75, 0.8, 0.95);
  fillLight.position.copy(camera.position).add(new THREE.Vector3(0, 0.6, 0)); fillLight.target.position.copy(fp);
  updateRocks(ROCKS, camera.position, fcam, CFG);
  // living layers
  const L = st.life || {};
  if (LIFE.birds) LIFE.birds.forEach((b, i) => {
    const bd = L.birds && L.birds[i]; b.visible = !!bd; if (!bd) return;
    const [x, y, z, s, flap] = bd; const a = b.geometry.attributes.position;
    const pts = [[-2 * s, -flap * s * 0.8], [-s, -Math.abs(flap) * s * 0.2 - 0.05 * s], [0, 0], [s, -Math.abs(flap) * s * 0.2 - 0.05 * s], [2 * s, -flap * s * 0.8]];
    pts.forEach(([dx, dy], j) => a.setXYZ(j, x + dx, y + dy, -z)); a.needsUpdate = true;
  });
  for (const k of ["plume", "devil"]) if (LIFE[k]) {
    const d = L[k]; LIFE[k].visible = !!d; if (!d) continue;
    LIFE[k].position.set(d.pos[0], d.pos[1], -d.pos[2]); LIFE[k].scale.set(d.size[0], d.size[1], 1);
    LIFE[k].quaternion.copy(camera.quaternion); LIFE[k].rotation.set(0, LIFE[k].rotation.y, 0);
    LIFE[k].lookAt(camera.position.x, LIFE[k].position.y, camera.position.z);
    LIFE[k].material.uniforms.time.value = st.t;
  }
  if (LIFE.parts) {
    const d = L.parts; LIFE.parts.pts.visible = !!d;
    if (d) {
      const a = LIFE.parts.pts.geometry.attributes.position, B = LIFE.parts.base;
      for (let i = 0; i < B.length; i++) {
        const [u, v, w, ph] = B[i];
        let x, y, z;
        if (d.kind === "dust") { x = ((u * d.box[0] + st.t * d.wind * (0.4 + 0.6 * w)) % d.box[0]) - d.box[0] / 2; y = v * d.box[1] + 0.08 * Math.sin(st.t * 1.5 + ph * 6.28); z = w * d.box[2] - d.box[2] / 2; }
        else if (d.kind === "drizzle") { y = d.box[1] - ((v * d.box[1] + st.t * 1.6 * (0.6 + 0.4 * w)) % d.box[1]); x = u * d.box[0] - d.box[0] / 2 + 0.25 * y; z = w * d.box[2] - d.box[2] / 2; }
        else { x = u * d.box[0] - d.box[0] / 2 + 0.2 * Math.sin(st.t * 0.2 + ph * 6.28); y = v * d.box[1]; z = w * d.box[2] - d.box[2] / 2; }
        a.setXYZ(i, d.center[0] + x, d.center[1] + y, -(d.center[2] + z));
      }
      a.needsUpdate = true;
      LIFE.parts.pts.material.color.setRGB(...d.col); LIFE.parts.pts.material.opacity = d.alpha; LIFE.parts.pts.material.size = d.size;
    }
  }
}
function applySpace(st) {
  const sp = st.space;
  const qYaw = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -sp.travel, 0));
  SPACE.cam.position.set(0, 0, 0);
  SPACE.cam.quaternion.copy(qYaw).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(sp.pitch, 0, 0)));
  SPACE.cam.fov = sp.vfov; SPACE.cam.updateProjectionMatrix(); SPACE.cam.updateMatrixWorld();
  SPACE.stars.material.uniforms.invVP.value = new THREE.Matrix4().multiplyMatrices(SPACE.cam.matrixWorld, SPACE.cam.projectionMatrixInverse);
  SPACE.stars.material.uniforms.camP.value.copy(SPACE.cam.position);
  const toWorld = (dir) => new THREE.Vector3(dir[0], dir[1], -dir[2]).applyQuaternion(qYaw);
  for (const s of Object.values(SPACE.spheres)) s.g.visible = false;
  for (const b of sp.bodies) {
    const S = SPACE.spheres[b.name]; if (!S) continue;
    S.g.visible = b.alpha > 0.003;
    const dir = toWorld(b.dir).normalize();
    S.g.position.copy(dir.multiplyScalar(1000));
    S.g.scale.setScalar(1000 * Math.tan(Math.min(b.ang, 1.45)));
    S.g.rotation.set(0.2, b.spin, 0);
    S.m.material.opacity = b.alpha;
    if (S.at) S.at.material.uniforms.a.value = b.alpha;
  }
  const sd = toWorld(sp.sunDir).normalize();
  SPACE.sun.position.copy(sd.clone().multiplyScalar(5000));
  SPACE.sun.lookAt(SPACE.cam.position);
  const sz = 5000 * Math.tan(sp.sunAng) * 14;
  SPACE.sun.scale.set(sz, sz, 1);
  SPACE.sun.material.uniforms.r.value = 1 / 14; SPACE.sun.material.uniforms.a.value = sp.sunAlpha;
  SPACE.light.position.copy(new THREE.Vector3(0.55, 0.42, 0.72).applyQuaternion(qYaw).multiplyScalar(100));
}

const SKY_DIV = 2;
const skyRT = new THREE.WebGLRenderTarget(W / SKY_DIV, H / SKY_DIV, { type: THREE.HalfFloatType, depthBuffer: false });
const skyScene = new THREE.Scene();
function renderSub(st, target) {
  if (st.mode === "space") { applySpace(st); clearT(target); renderer.render(SPACE.S, SPACE.cam); return; }
  applyWorld(st);
  // the sky at half resolution (smooth), then everything else at full resolution
  setU(skyMesh.material, "R", [W / SKY_DIV, H / SKY_DIV]);
  setU(skyMesh.material, "starAmt", 0); setU(skyMesh.material, "sunGain", 0);
  skyMesh.visible = true; skyScene.add(skyMesh); clearT(skyRT); renderer.render(skyScene, camera); scene.add(skyMesh);
  skyMesh.visible = false;
  const bu = bgMesh.material.uniforms;
  bu.sky.value = skyRT.texture; bu.invVP.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); bu.camP.value.copy(camera.position);
  bu.sunDir.value.set(st.sunDir[0], st.sunDir[1], -st.sunDir[2]); bu.sunRad.value = st.sky.sunRad; bu.pxAng.value = st.sky.pxAng;
  bu.sunCol.value.set(...(st.sunDisk || [1, 1, 1])); bu.starAmt.value = st.sky.starAmt * (st.starVis ?? 1);
  bu.sunGlare.value = st.sunGlare ?? 1;
  bu.hazeCol.value.set(...(st.haze ? st.haze.col : [0, 0, 0])); bu.hazeAmt.value = st.haze ? st.haze.amt : 0;
  TERR.mesh.visible = TERR.shadowMesh.visible = TERR.back.visible = CFG.world !== "uranus";
  bgMesh.visible = true;
  const HID = (window.DBG_HIDE || []).map((k) => ({ terrain: TERR.mesh, shadow: TERR.shadowMesh, fig: FIG && FIG.root, rocks: ROCKS && ROCKS.mesh, back: TERR.back, bg: bgMesh }[k])).filter(Boolean);
  HID.forEach((o) => (o.visible = false));
  if (window.DBG_NOSHADOW) renderer.shadowMap.enabled = false;
  clearT(target);
  renderer.render(scene, camera);
  skyMesh.visible = true; bgMesh.visible = false;
}

const px1 = new Uint8Array(4);
function sync() { renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px1); }
window.PROF = {};
function tick(k, t0) { sync(); window.PROF[k] = (window.PROF[k] || 0) + performance.now() - t0; return performance.now(); }
window.OO = {
  async init(cfg) {
    CFG = cfg;
    const mat = await skyMaterial();
    skyMesh = new THREE.Mesh(QUAD, mat); skyMesh.frustumCulled = false; skyMesh.renderOrder = -10; scene.add(skyMesh); skyMesh.visible = false;
    bgMesh = new THREE.Mesh(QUAD, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false,
      uniforms: { sky: { value: null }, invVP: { value: new THREE.Matrix4() }, camP: { value: new THREE.Vector3() }, sunDir: { value: new THREE.Vector3() },
        sunRad: { value: 0.004 }, pxAng: { value: 0.0003 }, sunCol: { value: new THREE.Vector3(1, 1, 1) }, starAmt: { value: 0 }, hazeCol: { value: new THREE.Vector3() }, hazeAmt: { value: 0 }, sunGlare: { value: 1 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }",
      fragmentShader: `uniform sampler2D sky; uniform mat4 invVP; uniform vec3 camP, sunDir, sunCol; uniform float sunRad, pxAng, starAmt, hazeAmt, sunGlare; uniform vec3 hazeCol; varying vec2 vUv;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main(){ vec3 c = texture2D(sky, vUv).rgb;
          vec4 pw = invVP*vec4(vUv*2.0 - 1.0, 1.0, 1.0); vec3 rd = normalize(pw.xyz/pw.w - camP);
          c = mix(c, hazeCol, hazeAmt*exp(-max(rd.y + 0.004, 0.0)/0.035));
          if (starAmt > 0.0 && rd.y > 0.0){ vec3 q = rd*420.0; vec3 cl = floor(q); float hs = h21(cl.xy + cl.z*17.31); vec3 f = fract(q) - 0.5;
            float m = step(0.9965, hs)*exp(-dot(f,f)*22.0)*(0.35 + 1.3*h21(cl.zy + 3.1)); float dark = 1.0 - smoothstep(0.05, 0.35, dot(c, vec3(0.33)));
            c += vec3(0.85, 0.9, 1.0)*m*starAmt*dark; }
          if (sunRad > 0.0){ float sa = acos(clamp(dot(rd, sunDir), -1.0, 1.0)); float rr = max(sunRad, pxAng*0.9);
            if (sa < rr*1.3){ float mu = sqrt(max(0.0, 1.0 - pow(min(sa/rr, 1.0), 2.0))); float k = smoothstep(rr, rr*0.82, sa)*(1.0 - 0.4*(1.0 - mu));
              c = mix(c, sunCol*max(1.0, pow(sunRad/rr, 2.0)*1.0), k*min(1.0, pow(sunRad/rr, 2.0)*3.0 + 0.6)); }
            float g = (0.55/(1.0 + pow(sa/(rr*1.7), 2.0)) + 0.16*exp(-sa/(rr*9.0 + pxAng*25.0))) * sunGlare;
            c = 1.0 - (1.0 - c)*(1.0 - clamp(g*sunCol, 0.0, 1.0)); }
          gl_FragColor = vec4(c, 1.0); }` }));
    bgMesh.frustumCulled = false; bgMesh.renderOrder = -10; bgMesh.visible = false; scene.add(bgMesh);
    TERR = terrain(cfg);
    FIG = astronaut(cfg.fig);
    ROCKS = rocks(cfg);
    sunLight = new THREE.DirectionalLight(0xffffff, 2.5);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    const sc = sunLight.shadow.camera; sc.left = -3.2; sc.right = 3.2; sc.top = 3.2; sc.bottom = -3.2; sc.near = 1; sc.far = 260;
    sunLight.shadow.bias = -0.0006; sunLight.shadow.normalBias = 0.02; sunLight.shadow.radius = 3;
    scene.add(sunLight); scene.add(sunLight.target);
    hemi = new THREE.HemisphereLight(0x888888, 0x222222, 0.3); scene.add(hemi);
    fillLight = new THREE.DirectionalLight(0xffffff, 0); scene.add(fillLight); scene.add(fillLight.target);
    if (cfg.life.birds) LIFE.birds = birds();
    if (cfg.life.plume) LIFE.plume = billboard("plume", cfg);
    if (cfg.life.devil) LIFE.devil = billboard("devil", cfg);
    if (cfg.life.parts) LIFE.parts = particles(cfg.life.parts, 5);
    HIDE_DEPTH = [skyMesh, bgMesh, TERR.back, TERR.shadowMesh, ...(LIFE.plume ? [LIFE.plume] : []), ...(LIFE.devil ? [LIFE.devil] : []), ...(LIFE.parts ? [LIFE.parts.pts] : []), ...(LIFE.birds || [])];
    // visor environment: the same sky shader on a sphere (direction per vertex)
    const envMat = await skyMaterial();
    envMat.vertexShader = "in vec3 position; uniform mat4 projectionMatrix, modelViewMatrix, modelMatrix; out vec3 vDir; void main(){ vDir = (modelMatrix*vec4(position,1.0)).xyz - (modelMatrix*vec4(0.0,0.0,0.0,1.0)).xyz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }";
    envMat.side = THREE.BackSide; envMat.depthTest = false;
    ENV = { scene: new THREE.Scene(), mat: envMat };
    const es = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 32), envMat); es.frustumCulled = false; ENV.scene.add(es); ENV.sphere = es;
    SPACE = spaceScene();
    for (const s of cfg.spheres || []) SPACE.mk(s.name, s.atmo);
    await new Promise((r) => setTimeout(r, 300));
    return true;
  },
  // fs = {subs:[state...], center: state, dof:{fd, coc}, bloom, env}
  frame(fs) {
    const K = fs.subs.length;
    const sub = K <= 2 ? subMS : subJ;
    let T0 = performance.now();
    clearT(rtAcc, 0x000000, 0);
    for (let i = 0; i < K; i++) {
      const st = fs.subs[i];
      if (st.mode === "mix") {
        renderSub({ ...st.a, mode: "world" }, sub);
        renderSub({ ...st.b, mode: "space" }, subB);
        accQ.mat.uniforms.tex2.value = subB.texture; accQ.mat.uniforms.mixB.value = st.mixB;
        if (st.order === "spaceFirst") { accQ.mat.uniforms.mixB.value = st.mixB; }
      } else { renderSub(st, sub); accQ.mat.uniforms.mixB.value = 0; }
      accQ.mat.uniforms.tex.value = sub.texture; accQ.mat.uniforms.w.value = 1 / K;
      accQ.render(rtAcc);
    }
    if (window.PROFILE) T0 = tick("scene", T0);
    let src = rtAcc;
    const C = fs.center;
    if (fs.dof && fs.dof.coc > 0.3 && C.mode !== "space" && C.mode !== "mix") {
      applyWorld(C);
      HIDE_DEPTH.forEach((o) => (o.visible = false));
      scene.overrideMaterial = depthMat;
      clearT(depthRT, 0xffffff, 1);
      renderer.render(scene, camera);
      scene.overrideMaterial = null;
      HIDE_DEPTH.forEach((o) => (o.visible = true));
      if (LIFE.birds) LIFE.birds.forEach((b) => (b.visible = !!(C.life && C.life.birds)));
      DOFU.tColor.value = rtAcc.texture; DOFU.tDepth.value = depthRT.texture; DOFU.focusDist.value = fs.dof.fd; DOFU.cocScale.value = fs.dof.coc;
      DOFU.nearClip.value = camera.near; DOFU.farClip.value = camera.far;
      dofTile.render(tileRT);
      dofDil.mat.uniforms.tTile.value = tileRT.texture; dofDil.render(dilRT);
      DOFU.tTile.value = dilRT.texture;
      dofBlur.render(blurRT);
      dofComp.mat.uniforms.tColor.value = rtAcc.texture; dofComp.mat.uniforms.tBlur.value = blurRT.texture;
      dofComp.render(rtDOF);
      src = rtDOF;
    }
    if (window.PROFILE) T0 = tick("dof", T0);
    bright.mat.uniforms.tex.value = src.texture; bright.render(bl[0]);
    gblur.mat.uniforms.tex.value = bl[0].texture; gblur.mat.uniforms.dir.value.set(1.6 / (W / 4), 0); gblur.render(bl[1]);
    gblur.mat.uniforms.tex.value = bl[1].texture; gblur.mat.uniforms.dir.value.set(0, 1.6 / (H / 4)); gblur.render(bl[0]);
    gblur.mat.uniforms.tex.value = bl[0].texture; gblur.mat.uniforms.dir.value.set(2.0 / (W / 8), 0); gblur.render(bl[2]);
    gblur.mat.uniforms.tex.value = bl[2].texture; gblur.mat.uniforms.dir.value.set(0, 2.0 / (H / 8)); gblur.render(bl[3]);
    finalQ.mat.uniforms.tex.value = src.texture; finalQ.mat.uniforms.b1.value = bl[0].texture; finalQ.mat.uniforms.b2.value = bl[3].texture;
    finalQ.mat.uniforms.k.value = fs.bloom ?? 0.35;
    finalQ.render(rtOut);
    if (window.PROFILE) T0 = tick("bloom", T0);
    return true;
  },
  updateEnv(st) {                                   // visor reflection: the sky around the helmet into the cube map
    if (!FIG || st.mode !== "world") return;
    applyWorld(st);
    const hp = new THREE.Vector3(); FIG.bones.head.getWorldPosition(hp);
    for (const [k, v] of Object.entries(st.sky)) setU(ENV.mat, k, v);
    setU(ENV.mat, "camMode", 3); setU(ENV.mat, "R", [128, 128]); setU(ENV.mat, "pxAng", 0.02); setU(ENV.mat, "camP", hp); setU(ENV.mat, "invVP", new THREE.Matrix4());
    ENV.sphere.position.copy(hp);
    FIG.cubeCam.position.copy(hp);
    FIG.cubeCam.update(renderer, ENV.scene);
  },
  read() {
    const buf = new Uint8Array(W * H * 4);
    renderer.readRenderTargetPixels(rtOut, 0, 0, W, H, buf);
    // RGB, flipped to top-down rows
    const out = new Uint8Array(W * H * 3);
    for (let y = 0; y < H; y++) { const src = (H - 1 - y) * W * 4, dst = y * W * 3; for (let x = 0; x < W; x++) { out[dst + x * 3] = buf[src + x * 4]; out[dst + x * 3 + 1] = buf[src + x * 4 + 1]; out[dst + x * 3 + 2] = buf[src + x * 4 + 2]; } }
    let s = ""; const CH = 0x8000;
    for (let i = 0; i < out.length; i += CH) s += String.fromCharCode.apply(null, out.subarray(i, i + CH));
    return btoa(s);
  }
};
window.READY = true;
