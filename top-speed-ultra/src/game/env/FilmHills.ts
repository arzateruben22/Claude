// The Ultra hills (owner, 2026-12-22, owner-refs/briefs/ultra-leap-2026-12-22.md, step 2): the far ring as three real
// ranges, each a hillside of spurs and gullies with brush, dry grass and rock, lit by the real sun and stepping back into
// the film sky's own haze. High and Ultra only (Environment.setFilm), over the old ring by how much of the day is the
// film sky's: at night the old ring alone is drawn, as it was.
//
// The hillsides are ray-marched once, on the GPU, into one strip a range of a small panorama (its slope, its hollows and
// what grows there), so a pixel of them costs one texture read and the light follows the sun with nothing made again.
import * as THREE from 'three';
import { clamp, fbm2, lerp, smoothstep } from '../util';

const N = 1536, R = 4200, FOOT = -60;                   // crest points round the ring; its radius and foot (Environment's units)
const MAP = { w: 4096, h: 120 };
/** nearest first, so the ones behind are hidden before they are shaded: radius (a share of R), rows of the map, how deep
 *  the hillside runs (units), spurs round the ring, how deep they are cut, haze at the crest and at the foot, how grassy */
const RANGES = [
  { r: 0.86, row: 0, rows: 30, deep: 1100, spurs: 60, cut: 0.74, haze: [0.18, 0.52], grass: 0.36 },
  { r: 0.93, row: 30, rows: 36, deep: 1500, spurs: 46, cut: 0.80, haze: [0.33, 0.70], grass: 0.30 },
  { r: 1.0, row: 66, rows: 54, deep: 1600, spurs: 34, cut: 0.86, haze: [0.48, 0.80], grass: 0.20 },
];

const BAKE_VERT = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// one range's strip: x round the ring, y from the foot to the crest. All in the units of a ring of radius R
const BAKE_FRAG = /* glsl */`
  precision highp float; precision highp int; precision highp sampler2D;
  uniform sampler2D uCrest;                              // red: the crest; green: the same smoothed
  uniform float uFoot, uDeep, uSpurs, uCut, uGrass, uSeed;
  varying vec2 vUv;
  const float R = ${R.toFixed(1)}, PI = 3.14159265;
  float hash(ivec2 p) {
    uvec2 q = uvec2(p) * uvec2(1597334673u, 3812015801u); uint n = (q.x ^ q.y ^ uint(uSeed)) * 1597334673u; n ^= n >> 15u;
    return float(n * 2246822519u >> 8u) / 16777216.0;
  }
  // value noise, periodic round the ring (per cells)
  float pn(float x, float y, float per) {
    vec2 i = floor(vec2(x, y)), f = vec2(x, y) - i; f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    int a = int(mod(i.x, per)), b = int(mod(i.x + 1.0, per)), c = int(i.y) + 64;
    return mix(mix(hash(ivec2(a, c)), hash(ivec2(b, c)), f.x), mix(hash(ivec2(a, c + 1)), hash(ivec2(b, c + 1)), f.x), f.y);
  }
  float spur(float x, float y, float per) { float n = 1.0 - abs(2.0 * pn(x, y, per) - 1.0); return n * n * (1.6 - 0.6 * n); }
  vec2 crest(float u) { float x = fract(u) * ${N}.0; int i = int(x); return mix(texelFetch(uCrest, ivec2(i, 0), 0).rg, texelFetch(uCrest, ivec2((i + 1) % ${N}, 0), 0).rg, x - float(i)); }
  // the spurs at u round the ring and s down the hillside (0 its crest, 1 its foot): 1 on a spur's back, 0 in a gully
  float spurs(float u, float s) {
    float P = uSpurs;
    float w = u * P + (pn(u * P * 0.5, s * 1.6 + 9.0, P * 0.5) - 0.5) * 2.4 * s;             // (they run down at a slant, not straight)
    float m = pn(w, s * 0.9, P), k = abs(2.0 * m - 1.0), a = 1.0 - k; a = a * a * (1.6 - 0.6 * a);
    float t = 1.7 * pow(s, 0.6);                           // (more of them high up, where the slope faces the eye)
    // the lesser ones leave a great one's back on both sides and run down and away from it, as streams cut them
    float b = spur(w * 1.0 + 0.3, t * 3.0 - k * 1.9 + 20.0, P);
    float c = spur(w * 3.0 + b * 0.4, t * 4.6 - k * 3.0 + 30.0, P * 3.0);
    float d = spur(w * 8.0 + c * 0.4 + s * 3.0, t * 11.0 - b * 2.2 + 40.0, P * 8.0);
    float e = spur(w * 19.0, t * 36.0 + 5.0, P * 19.0);
    return a * 0.45 + b * 0.28 + c * 0.16 + d * 0.08 + e * 0.03;
  }
  float height(float u, float s) {
    vec2 c = crest(u);
    float C = mix(c.r, c.g, smoothstep(0.0, 0.22, s)) - uFoot;
    float h = C * pow(1.0 - s, 1.25) * (1.0 - uCut * smoothstep(-0.03, 0.25, s) * (1.0 - spurs(u, s)));
    // never over its own crest line as the ring's middle sees it (Environment.ridgeAltitude)
    return min(uFoot + h, c.r * (1.0 - s * uDeep / R));
  }
  void main() {
    float u = vUv.x, tn = mix(uFoot, crest(u).r, vUv.y) / R;
    float s = 1.0, ds = 1.0 / 90.0, hit = 0.0;
    for (int i = 0; i < 90; i++) {                         // from the foot in, to the crest
      if (height(u, s) >= tn * (R - s * uDeep)) { hit = 1.0; break; }
      s -= ds;
    }
    s = max(s, 0.0);
    if (hit > 0.5 && s < 1.0) { float a = s, b = min(s + ds, 1.0); for (int i = 0; i < 6; i++) { float m = (a + b) * 0.5; if (height(u, m) >= tn * (R - m * uDeep)) a = m; else b = m; } s = a; }
    float eu = 0.9 / ${MAP.w}.0, es = 7.0 / uDeep;
    float hx = (height(u + eu, s) - height(u - eu, s)) / (2.0 * eu * 2.0 * PI * (R - s * uDeep));
    float s0 = max(s - es, 0.0), hz = (height(u, s + es) - height(u, s0)) / ((s + es - s0) * uDeep);
    vec3 n = normalize(vec3(-hx * 1.35, 1.0, -hz));               // along the ring, up, toward the middle
    float k = spurs(u, s);
    float open = mix(0.16, 1.0, smoothstep(0.12, 0.66, mix(1.0, k, smoothstep(-0.03, 0.2, s))));
    // what grows: grass on the backs, brush in the gullies and on the faces turned north, in patches; clumps at a texel's size
    float az = u * 2.0 * PI, north = -(n.x * cos(az) - n.z * sin(az));                       // (north is -z)
    float px = u * 2.0 * PI * R, big = pn(u * 96.0, s * uDeep / 270.0, 96.0), mid = pn(u * 420.0, s * uDeep / 62.0, 420.0), fine = pn(u * 1900.0, s * uDeep / 14.0, 1900.0);
    float g = uGrass + (big - 0.5) * 0.5 + (mid - 0.5) * 0.45 + (k - 0.42) * 1.5 - north * 0.5;
    float cover = clamp(smoothstep(0.15, 0.80, g) * 0.86 + (fine - 0.5) * 0.5, 0.0, 1.0);
    gl_FragColor = vec4(n.x * 0.5 + 0.5, n.z * 0.5 + 0.5, open, cover);
  }`;

const VERT = /* glsl */`
  attribute vec3 aHaze;                                   // haze at this height, the old ring's crest above this one, 0 foot .. 1 crest
  uniform float uK;
  varying vec2 vUv; varying vec3 vDir, vHaze;
  void main() {
    vUv = uv; vHaze = aHaze;
    vec4 w = modelMatrix * vec4(position.x, position.y + aHaze.y * (1.0 - smoothstep(0.75, 1.0, uK)), position.z, 1.0);      // (at dusk back to the old line, so the two are one)
    vDir = w.xyz - cameraPosition;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

const FRAG = /* glsl */`
  uniform sampler2D uRelief;
  uniform vec3 uSun, uZenith, uMid, uHaze, uSunTint, uGlow, uCity, uSunL, uSkyL, uGroundL;
  uniform float uK, uGain, uTintK, uDull, uHaze0;
  varying vec2 vUv; varying vec3 vDir, vHaze;
  void main() {
    vec4 t = texture2D(uRelief, vUv);
    vec3 d = normalize(vDir);
    vec2 r = normalize(vDir.xz);
    vec3 n; n.xz = t.rg * 2.0 - 1.0; n.y = sqrt(max(1.0 - dot(n.xz, n.xz), 0.02));
    vec3 N = vec3(-r.y * n.x - r.x * n.z, n.y, r.x * n.x - r.y * n.z);
    // brush, dry grass, and rock where it is too steep for either
    vec3 al = mix(vec3(0.034, 0.044, 0.021), vec3(0.23, 0.165, 0.078), t.a);
    al = mix(al, vec3(0.17, 0.14, 0.11) * (0.6 + 0.6 * t.a), (1.0 - smoothstep(0.42, 0.62, n.y)) * 0.7);
    float nl = max(dot(N, uSun), 0.0);
    vec3 col = al * (uSunL * nl * smoothstep(0.25, 0.7, t.b) + mix(uGroundL, uSkyL, 0.5 + 0.5 * n.y) * t.b);
    // the air between, the sky's own (FilmSky): its haze at the foot, bluer up the slope away from the sun, bright near it
    float cp = max(dot(d, uSun), 0.0), c4 = cp * cp * cp * cp, c8 = c4 * c4, c16 = c8 * c8, y = max(d.y, 0.0);
    vec3 haze = uHaze * mix(vec3(1.0), uSunTint, uTintK * c4);
    vec3 air = mix(mix(uZenith, uMid, exp(-y * 4.2)), haze, exp(-y * uHaze0));
    air = mix(air, uMid, 0.5 * vHaze.z * (1.0 - c4) * (1.0 - uDull));
    air = mix(air, uGlow * 0.72 + haze * 0.2, (mix(0.70 * c4 * cp * cp * cp * sqrt(cp), 0.42 * c8 * cp, smoothstep(0.10, 0.42, uSun.y)) + 0.30 * c16 * c8) * mix(0.75, 0.42, vHaze.z));
    air += uCity * (1.0 - smoothstep(0.0, 0.4, y));
    float hz = 1.0 - (1.0 - vHaze.x) * (1.0 - 0.45 * uDull) * (1.0 - 0.15 * c4);
    col = mix(col, air, hz);
    // the crest against the sun: its brush lit through
    col += uGlow * 0.16 * c16 * smoothstep(0.90, 1.0, vHaze.z) * t.a;
    gl_FragColor = vec4(col * uGain, uK);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export interface HillLight { sun: THREE.Color; sunI: number; sky: THREE.Color; ground: THREE.Color; hemi: number }

export class FilmHills {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private ridge = new Float32Array(N + 1);
  private crests: Float32Array[] = [];
  private target: THREE.WebGLRenderTarget | null = null;

  /** `old`: the far crest of the ring this stands in for; `sky`: the film sky's uniforms, shared so the haze is one */
  constructor(private renderer: THREE.WebGLRenderer, old: Float32Array, sky: Record<string, THREE.IUniform>, private walk = false) {
    const n = old.length - 1, at = (i: number) => old[((i % n) + n) % n];
    const rough = (a: number, f: number, seed: number) => 1 - Math.abs(2 * fbm2(Math.cos(a) * f + 40, Math.sin(a) * f + 40, 4, seed) - 1) * 2;
    const far = new Float32Array(N), mid = new Float32Array(N), near = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI * 2, x = i / N * n, j = Math.floor(x), t = x - j, p = at(j - 1), q = at(j), r = at(j + 1), s = at(j + 2);
      const h = q + 0.5 * t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p)));
      far[i] = h * (1 + 0.075 * (rough(a, 15, 51) - 0.45));
      // the two in front: lower everywhere, as seen from the middle, than the one behind
      const m = 130 + 620 * fbm2(Math.cos(a) * 4.2 - 7, Math.sin(a) * 4.2 + 15, 4, 29) ** 1.5 * (0.9 + 0.12 * rough(a, 17, 61));
      mid[i] = Math.min(m, far[i] * RANGES[1].r * (0.80 + 0.03 * rough(a, 17, 61)));
      const f = 50 + 420 * fbm2(Math.cos(a) * 6 - 21, Math.sin(a) * 6 + 4, 4, 11) ** 1.6 * (0.95 + 0.06 * rough(a, 22, 71));
      near[i] = Math.min(f, mid[i] / RANGES[1].r * RANGES[0].r * (0.74 + 0.04 * rough(a, 22, 71)));
    }
    this.crests = [near, mid, far];
    for (let i = 0; i <= N; i++) this.ridge[i] = far[i % N];

    const straight = (i: number) => { const x = i / N * n, j = Math.floor(x); return lerp(at(j), at(j + 1), x - j); };
    const pos: number[] = [], uv: number[] = [], hz: number[] = [], idx: number[] = [];
    RANGES.forEach((g, l) => {
      const v0 = (g.row + 0.5) / MAP.h, v1 = (g.row + g.rows - 0.5) / MAP.h, base = pos.length / 3;
      for (let i = 0; i <= N; i++) {
        const a = i / N * Math.PI * 2, x = Math.cos(a) * R * g.r, z = Math.sin(a) * R * g.r, h = this.crests[l][i % N];
        // (haze goes by height above the foot, so a low saddle stands deeper in it than a peak)
        const up = clamp((h - FOOT) / (420 * g.r), 0, 1);
        pos.push(x, FOOT, z, x, h, z); uv.push(i / N, v0, i / N, v1);
        hz.push(g.haze[1], 0, 0, lerp(g.haze[1], g.haze[0], up), l === 2 ? straight(i) - h : 0, 1);
        if (i < N) { const k = base + i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('aHaze', new THREE.Float32BufferAttribute(hz, 3)); geo.setIndex(idx);
    const c = () => ({ value: new THREE.Color() }), { uSun, uZenith, uMid, uHaze, uSunTint, uGlow, uCity, uK, uGain, uTintK, uHaze0 } = sky;
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ name: 'film-hills', side: THREE.DoubleSide, vertexShader: VERT, fragmentShader: FRAG,
      uniforms: { uSun, uZenith, uMid, uHaze, uSunTint, uGlow, uCity, uK, uGain, uTintK, uHaze0, uRelief: { value: null }, uSunL: c(), uSkyL: c(), uGroundL: c(), uDull: { value: 0 } },
      // (as the film sky: opaque in its order, blended over the old ring at dusk; nearer than it, so it wins there)
      blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }));
    this.mesh.name = 'film-hills'; this.mesh.frustumCulled = false; this.mesh.userData.noAO = true; this.mesh.visible = false;
    this.mesh.scale.set(0.995, 0.995, 0.995);
    if (!walk) this.bake();                              // (a walk's: a strip at a time while the car stands parked, Environment.skyAhead)
  }

  /** the far crest at a share f (0..1) of the way round; `old` that of the ring it stands in for */
  crest(f: number, old: number) { const x = f * N, i = Math.min(N - 1, Math.floor(x)); return lerp(old, lerp(this.ridge[i], this.ridge[i + 1], x - i), smoothstep(0.75, 1, this.mesh.material.uniforms.uK.value)); }

  /** the light of the moment; `dull` 0 clear .. 1 thick weather */
  set(k: number, L: HillLight, dull: number) {
    const m = this.mesh, u = m.material.uniforms;
    this.k = k; m.visible = k > 0.002 && this.made;
    u.uSunL.value.copy(L.sun).multiplyScalar(L.sunI / Math.PI);
    u.uSkyL.value.copy(L.sky).multiplyScalar(L.hemi * 0.8); u.uGroundL.value.copy(L.ground).multiplyScalar(L.hemi * 0.8);      // (with the sky map's share, which the lit world gets apart)
    u.uDull.value = dull;
  }

  // the hillsides, once: a range's strip at a time
  private mat: THREE.ShaderMaterial | null = null;        // (kept, so making them again after a walk compiles nothing)
  private k = 0;
  /** whole: until then the old ring stands (Environment.applyFilm) */
  made = false;
  private bake() { for (const _ of this.strips(1)); }
  /** the same in pieces, so many a range; whoever asks draws one at each next() */
  *strips(n: number): Generator<void> {
    this.made = false;
    const w = this.walk ? MAP.w / 2 : MAP.w;             // (on foot beside the drive's canvas: half as wide)
    const r = this.renderer, t = this.target = new THREE.WebGLRenderTarget(w, MAP.h, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, depthBuffer: false, generateMipmaps: false });
    t.texture.name = 'hill-relief'; this.mesh.material.uniforms.uRelief.value = t.texture;
    const mat = this.mat ??= new THREE.ShaderMaterial({ name: 'hill-bake', vertexShader: BAKE_VERT, fragmentShader: BAKE_FRAG, depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: { uCrest: { value: null }, uFoot: { value: 0 }, uDeep: { value: 0 }, uSpurs: { value: 0 }, uCut: { value: 0 }, uGrass: { value: 0 }, uSeed: { value: 0 } } });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), cam = new THREE.Camera(); quad.frustumCulled = false;
    for (const [l, g] of RANGES.entries()) {
      const c = this.crests[l], d = new Float32Array(N * 2), W = 26; let sum = 0;
      for (let i = -W; i <= W; i++) sum += c[(i + N) % N];
      for (let i = 0; i < N; i++) { d[i * 2] = c[i] / g.r; d[i * 2 + 1] = sum / (2 * W + 1) / g.r; sum += c[(i + W + 1) % N] - c[(i - W + N) % N]; }
      const tex = new THREE.DataTexture(d, N, 1, THREE.RGFormat, THREE.FloatType); tex.needsUpdate = true;
      const u = mat.uniforms;
      for (let i = 0; i < n; i++) {
        if (l || i) yield;
        if (this.target !== t) { tex.dispose(); quad.geometry.dispose(); return; }      // (let go in the meantime)
        const prev = r.getRenderTarget(), auto = r.autoClear, sm = r.shadowMap.autoUpdate, tm = r.toneMapping;
        r.autoClear = false; r.shadowMap.autoUpdate = false; r.toneMapping = THREE.NoToneMapping;
        u.uCrest.value = tex; u.uFoot.value = FOOT / g.r; u.uDeep.value = g.deep; u.uSpurs.value = g.spurs; u.uCut.value = g.cut; u.uGrass.value = g.grass; u.uSeed.value = 7919 * (l + 1);
        t.viewport.set(0, g.row, w, g.rows); t.scissor.set(i * w / n, g.row, w / n, g.rows); t.scissorTest = true;
        r.setRenderTarget(t); r.render(quad, cam);
        r.setRenderTarget(prev); r.autoClear = auto; r.shadowMap.autoUpdate = sm; r.toneMapping = tm;
      }
      tex.dispose();
    }
    quad.geometry.dispose();
    this.made = true; this.mesh.visible = this.k > 0.002;
  }

  get memory() { return (this.walk ? MAP.w / 2 : MAP.w) * MAP.h * 4; }
  /** after a lost context: the map lived on the GPU alone. The old one is dropped, not disposed */
  restore() { this.target = null; this.mat = null; this.bake(); }
  /** the walk has the GPU: the map goes, and is made again (one small draw a range) before the drive is next seen */
  park() { this.target?.dispose(); this.target = null; this.mesh.material.uniforms.uRelief.value = null; }
  unpark() { if (!this.target) this.bake(); }
  dispose() { this.target?.dispose(); this.target = null; this.mat?.dispose(); this.mat = null; this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent(); }
}
