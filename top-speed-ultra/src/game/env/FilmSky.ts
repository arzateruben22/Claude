// The Ultra sky (owner, 2026-12-22, owner-refs/briefs/ultra-leap-2026-12-22.md, step 1): a deep blue falling to a warm
// bright haze round the real sun, and big cumulus with lit tops, shaded bases and bright rims. High and Ultra only
// (Environment.setFilm); Retro, the walking pages and the previews keep the sky they had.
//
// The clouds are marched once, a slice of a panorama at a time, and reused: two bytes a texel (light and cover), so the
// sky costs one texture read a pixel. The panorama is made again, in place, only as the sun moves.
import * as THREE from 'three';
import type { SkyTone } from './skyTone';
import { clamp, lerp, smoothstep } from '../util';

// the panorama: azimuth across, altitude up (more of it low down, where the cameras look), to EL_MAX
const PANO = { w: 4096, h: 768, slices: 64 };
// (on foot the drive keeps its own beside it, in another context, which cannot lend a texture: a quarter of the size there, 1.5 MB)
const PANO_WALK = { w: 2048, h: 384, slices: 64 };
const EL_MAX = 1.2, EL_POW = 0.7;
const NOISE = 64;

const MAP = /* glsl */`
  const float PI = 3.14159265, EL_MAX = ${EL_MAX.toFixed(3)}, EL_POW = ${EL_POW.toFixed(3)};
`;

const BAKE_VERT = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// kilometres; the eye at the origin
const BAKE_FRAG = /* glsl */`
  precision highp sampler3D;
  uniform sampler3D uNoise;
  uniform vec3 uSunDir;
  uniform float uCover, uBase, uTop, uThick;
  varying vec2 vUv;
  float uWarp;
  ${MAP}
  float cover(vec2 q) {
    q += (texture(uNoise, vec3(q / 5.2, uWarp)).rg - 0.5) * 1.6;
    float a = texture(uNoise, vec3(q / 34.0 + 0.31, 0.17)).r;
    float b = texture(uNoise, vec3(q / 11.0 + 0.07, 0.63)).r;
    return clamp((a * 0.5 + b * 0.5 - uCover) * 3.0, 0.0, 1.0);
  }
  float density(vec3 p, float detail) {
    float h = p.y + dot(p.xz, p.xz) / 12742.0;           // (the earth's curve takes the far ones down to the horizon)
    float hf = (h - uBase) / (uTop - uBase);
    if (hf < 0.0 || hf > 1.0) return 0.0;
    uWarp = p.y / 4.0;
    float c = cover(p.xz);
    if (c <= 0.0) return 0.0;
    float body = min(c - hf * hf * 0.55 - hf * 0.45, hf * 5.0);
    if (body < -0.32) return 0.0;
    body -= 0.16 * (1.0 - smoothstep(0.0, 0.3, c));      // (no crumbs of cloud off on their own)
    float w = texture(uNoise, p / 3.6).g - 0.52;
    float d = body + w * 0.62;
    if (detail > 0.5) d += (texture(uNoise, p / 1.55 + 0.4).g - 0.52) * 0.30 + (texture(uNoise, p / 0.52).g - 0.5) * 0.12;
    return clamp(d * 7.0, 0.0, 1.0);
  }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    float az = vUv.x * 2.0 * PI, el = pow(vUv.y, 1.0 / EL_POW) * EL_MAX;
    vec3 dir = vec3(cos(az) * cos(el), sin(el), sin(az) * cos(el));
    float sy = max(dir.y, 0.004);
    // the slab along the ray, the earth's curve in it
    float R = 6371.0, b = R * sy;
    float t = sqrt(b * b + 2.0 * R * uBase) - b, t1 = min(sqrt(b * b + 2.0 * R * uTop) - b, 95.0);
    float mu = dot(dir, uSunDir), T = 1.0, L = 0.0;
    float fine = 1.0, phase = 0.80 + 0.55 * pow(max(mu, 0.0), 6.0);
    t += max(0.016, t * 0.009) * 0.5 * hash(gl_FragCoord.xy);
    for (int i = 0; i < 210; i++) {
      if (t > t1 || T < 0.015) break;
      vec3 p = dir * t;
      float st = max(0.016, t * 0.009);
      float d = density(p, 1.0);
      if (d <= 0.0) { t += st * 2.2; fine = 0.0; continue; }
      if (fine < 0.5) { fine = 1.0; t -= st * 1.7; continue; }      // (into a cloud on a long step: back to its edge, so no rings)
      float od = 0.0, s0 = 0.0;
      for (int j = 0; j < 5; j++) {
        float ln = 0.05 * pow(1.9, float(j)), s1 = s0 + ln;
        od += density(p + uSunDir * (s0 + ln * 0.5), j < 3 ? 1.0 : 0.0) * ln; s0 = s1;
      }
      float hf = clamp((p.y + dot(p.xz, p.xz) / 12742.0 - uBase) / (uTop - uBase), 0.0, 1.0);
      float sun = max(exp(-od * 7.5 * uThick), 0.42 * exp(-od * 1.7 * uThick)) * phase;
      float amb = 0.10 + 0.42 * hf;
      float a = 1.0 - exp(-d * st * 11.0 * uThick);
      L += T * a * (sun * 0.78 + amb * 0.42); T *= 1.0 - a;
      t += st;
    }
    float A = 1.0 - T;
    float light = A > 0.001 ? L / A : 0.0;
    // high thin cirrus behind them, drawn out along the wind
    vec2 q = dir.xz / max(sy, 0.06) * 8.0; q = mat2(0.82, 0.57, -0.57, 0.82) * q;
    float ci = texture(uNoise, vec3(q.x / 90.0, q.y / 22.0, 0.35)).r * 0.6 + texture(uNoise, vec3(q.x / 34.0, q.y / 6.0, 0.8)).r * 0.4;
    ci = smoothstep(0.52, 0.86, ci) * 0.42 * smoothstep(0.05, 0.22, el);
    float C = A + ci * (1.0 - A);
    light = C > 0.001 ? (light * A + 0.92 * ci * (1.0 - A)) / C : 0.0;
    C *= 1.0 - smoothstep(0.62, 0.95, vUv.y);
    gl_FragColor = vec4(clamp(light / 1.25, 0.0, 1.0), C, 0.0, 1.0);
  }`;

const SKY_VERT = /* glsl */`
  varying vec3 vDir;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vDir = w.xyz - cameraPosition;
    gl_Position = projectionMatrix * viewMatrix * w; gl_Position.z = gl_Position.w * 0.9999999;
  }`;

const SKY_FRAG = /* glsl */`
  uniform sampler2D uCloud;
  uniform vec3 uSun, uZenith, uMid, uHaze, uSunTint, uGlow, uLit, uShade, uBaseCol, uCity;
  uniform float uDisc, uK, uClouds, uSpin, uHaze0, uGain, uTintK, uFoot, uMid0, uBroad;
  varying vec3 vDir;
  ${MAP}
  void main() {
    vec3 d = normalize(vDir);
    float y = max(d.y, 0.0), c = dot(d, uSun), cp = max(c, 0.0);
    // the haze low down is the fog's own colour, turned to the sun's toward it (the same sum as the fog's, FILM_FOG)
    vec3 haze = uHaze * mix(vec3(1.0), uSunTint, uTintK * cp * cp * cp * cp);
    float yf = max(y - uFoot, 0.0);
    vec3 col = mix(uZenith, uMid, exp(-yf * uMid0));
    col = mix(col, haze, exp(-yf * uHaze0));
    // the bright air round the sun: broad, then close, then the disc
    col = mix(col, uGlow * 0.92 + haze * 0.15, uBroad * mix(0.70 * pow(cp, 7.5), 0.42 * pow(cp, 9.0), smoothstep(0.10, 0.42, uSun.y)) + 0.30 * pow(cp, 24.0));
    col += uGlow * (0.28 * pow(cp, 48.0) + 1.0 * pow(cp, 1500.0));
    if (uClouds > 0.0 && d.y > 0.0) {
      float el = asin(min(d.y, 1.0));
      vec2 uv = vec2(atan(d.z, d.x) / (2.0 * PI) + uSpin, pow(min(el / EL_MAX, 1.0), EL_POW));
      vec2 s = texture2D(uCloud, uv).rg;
      float L = s.r * 1.25, a = smoothstep(0.02, 0.92, s.g) * uClouds;
      vec3 cl = mix(mix(uBaseCol, uShade, smoothstep(0.08, 0.42, L)), uLit, smoothstep(0.30, 0.92, L));
      cl += uGlow * (0.9 * pow(cp, 10.0) * (1.0 - s.g) + 0.22 * pow(cp, 5.0));                  // bright rims toward the sun
      cl = mix(cl, haze + uGlow * 0.3 * pow(cp, 5.0), 0.86 * exp(-y * 13.0));                  // the far ones in the haze
      col = mix(col, cl, a);
      cp *= 1.0 - a * 0.9;
    }
    col += uGlow * uDisc * smoothstep(0.99984, 0.99992, cp);
    col += uCity * (1.0 - smoothstep(0.0, 0.4, y));
    gl_FragColor = vec4(col * uGain, uK);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// ---------------------------------------------------------------------------------------------------- the film fog
// A fog that is both three's linear Fog and, by its flag, FogExp2: the uniforms are the linear one's, the program is the
// FOG_EXP2 one, whose chunks are ours. So only materials drawn under a FilmFog change; everything else keeps the
// program it had. By day it deepens from closer in (real haze is not a wall at the end of the road) and turns to the
// sun's colour toward the sun; after dark, with the sun gone, it is the linear fog exactly.
export class FilmFog extends THREE.Fog { readonly isFogExp2 = true; }
THREE.ShaderChunk.fog_pars_fragment = THREE.ShaderChunk.fog_pars_fragment.replace('uniform float fogDensity;', 'uniform float fogNear;\n\t\tuniform float fogFar;');
THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment
  .replace('float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );', /* glsl */`
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
    vec3 fogTone = fogColor;
    #if ( defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG ) ) && NUM_DIR_LIGHTS > 0
      {
        vec3 fl = directionalLights[ 0 ].color; float fm = max( fl.r, max( fl.g, fl.b ) ), fk = smoothstep( 0.8, 2.6, fm );
        float fo = fk * smoothstep( 400.0, 1200.0, fogFar );                    // (in town the haze closes at the streets' own end)
        float fx = clamp( ( vFogDepth - fogNear * 0.35 ) / ( fogFar - fogNear * 0.35 ), 0.0, 1.0 ), fi = 1.0 - fx;
        fogFactor = mix( fogFactor, max( fogFactor, 0.72 * ( 1.0 - fi * fi * fi ) ), fo );
        float fc = max( dot( normalize( - vViewPosition ), directionalLights[ 0 ].direction ), 0.0 );
        fogTone *= mix( vec3( 1.0 ), fl / max( fm, 1e-3 ) * 1.55, fk * fc * fc * fc * fc );
      }
    #endif`)
  .replace('gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );', /* glsl */`
	#ifdef FOG_EXP2
	  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogTone, fogFactor );
	#else
	  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
	#endif`);

// ------------------------------------------------------------------------------------------------------- the light
type RGB = [number, number, number];
interface Key { alt: number; zenith: RGB; mid: RGB; haze: RGB; glow: RGB; lit: RGB; shade: RGB; base: RGB; sun: RGB; sunI: number; sky: RGB; ground: RGB; hemi: number }
// by the sun's height in degrees, in linear light
export const FILM_KEYS: Key[] = [
  { alt: -4, zenith: [0.012, 0.022, 0.065], mid: [0.05, 0.055, 0.11], haze: [0.20, 0.11, 0.10], glow: [0.35, 0.12, 0.04], lit: [0.30, 0.15, 0.14], shade: [0.07, 0.06, 0.10], base: [0.035, 0.035, 0.065], sun: [1, 0.45, 0.2], sunI: 0.0, sky: [0.30, 0.36, 0.62], ground: [0.10, 0.08, 0.08], hemi: 0.4 },
  { alt: 1, zenith: [0.022, 0.05, 0.14], mid: [0.14, 0.13, 0.19], haze: [0.62, 0.32, 0.17], glow: [1.7, 0.72, 0.22], lit: [1.15, 0.50, 0.26], shade: [0.20, 0.15, 0.20], base: [0.10, 0.085, 0.13], sun: [1, 0.50, 0.21], sunI: 2.2, sky: [0.54, 0.56, 0.74], ground: [0.26, 0.20, 0.17], hemi: 0.54 },
  { alt: 6, zenith: [0.028, 0.075, 0.21], mid: [0.17, 0.21, 0.31], haze: [0.72, 0.47, 0.28], glow: [1.9, 1.05, 0.42], lit: [1.45, 0.86, 0.48], shade: [0.26, 0.23, 0.29], base: [0.14, 0.135, 0.19], sun: [1, 0.63, 0.32], sunI: 3.4, sky: [0.58, 0.64, 0.84], ground: [0.34, 0.27, 0.21], hemi: 0.54 },
  { alt: 25, zenith: [0.028, 0.090, 0.225], mid: [0.12, 0.24, 0.41], haze: [0.56, 0.58, 0.60], glow: [1.38, 1.02, 0.60], lit: [1.85, 1.62, 1.28], shade: [0.36, 0.40, 0.48], base: [0.20, 0.235, 0.31], sun: [1, 0.86, 0.64], sunI: 4.5, sky: [0.56, 0.72, 1.0], ground: [0.44, 0.38, 0.30], hemi: 0.42 },
  { alt: 55, zenith: [0.026, 0.090, 0.235], mid: [0.105, 0.245, 0.44], haze: [0.50, 0.58, 0.66], glow: [1.16, 0.99, 0.72], lit: [1.85, 1.74, 1.54], shade: [0.40, 0.45, 0.54], base: [0.22, 0.26, 0.34], sun: [1, 0.93, 0.79], sunI: 4.6, sky: [0.58, 0.74, 1.0], ground: [0.46, 0.41, 0.33], hemi: 0.42 },
];
const FIELDS = ['zenith', 'mid', 'haze', 'glow', 'lit', 'shade', 'base', 'sun', 'sky', 'ground'] as const;
export type FilmLight = Record<typeof FIELDS[number], THREE.Color> & { sunI: number; hemi: number };
const newLight = (): FilmLight => ({ ...Object.fromEntries(FIELDS.map((k) => [k, new THREE.Color()])), sunI: 0, hemi: 0 }) as FilmLight;

export interface FilmState { alt: number; sun: number; cloudDark: number; fogFar: number }

export class FilmSky {
  readonly mesh: THREE.Mesh;
  /** the same sky for the reflection map: no disc (the sun's own light is the lamp's) */
  readonly map: THREE.Mesh;
  readonly light = newLight();
  readonly keys = FILM_KEYS;
  /** how much of the sky is this one: 1 by day, 0 once it is dark (the night sky is as it was) */
  k = 0;
  /** how strongly the haze turns to the sun's colour toward it, as FILM_FOG works it out from the sun lamp */
  private u: Record<string, THREE.IUniform>;
  private target: THREE.WebGLRenderTarget | null = null;
  private noise: THREE.Data3DTexture | null = null;
  private bake: THREE.ShaderMaterial | null = null;
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private cam = new THREE.Camera();
  private next = -1;                       // the slice to draw next, -1 when the panorama is whole
  private bakedSun = new THREE.Vector3(0, -1, 0);
  private bakedCover = -1;
  private cover = 0.5; private thick = 1;
  private sunDir = new THREE.Vector3(0, 1, 0);
  private shown = 0;                       // the clouds fade while another weather's are drawn
  private spin = 0;
  /** (a walk you stepped into before its clouds were made) they are made unseen and fade in whole: drawn as they came, they were wiped
   *  over the empty sky in upright strips with a hard edge (2026-12-28) */
  late = false;
  /** the clouds' share for a draw of its own (the reflection); returns the one it had */
  cloudsAt(k: number) { const was = this.u.uClouds.value as number; this.u.uClouds.value = k; return was; }
  private a = new THREE.Color(); private v = new THREE.Vector3();

  private pano = PANO;
  constructor(private renderer: THREE.WebGLRenderer, walk = false) {
    if (walk) this.pano = PANO_WALK;
    const c = () => ({ value: new THREE.Color() }), f = (v: number) => ({ value: v });
    this.u = { uCloud: { value: null }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uZenith: c(), uMid: c(), uHaze: c(), uSunTint: c(), uGlow: c(), uLit: c(), uShade: c(), uBaseCol: c(), uCity: c(),
      uDisc: f(26), uK: f(1), uClouds: f(0), uSpin: f(0), uHaze0: f(11), uGain: f(1), uTintK: f(0), uFoot: f(0), uMid0: f(4.2), uBroad: f(1) };
    this.seen = { uZenith: c(), uMid: c(), uHaze: c(), uHaze0: f(11), uFoot: f(0), uMid0: f(4.2), uBroad: f(1), uGlow: c(), uLit: c(), uShade: c() };
    const mat = (disc: number, own = {}) => new THREE.ShaderMaterial({ name: 'film-sky', uniforms: { ...this.u, uDisc: f(disc), ...own }, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false,
      // blended (over the night sky at dusk) yet drawn with the opaque things, last of them: only the sky's own pixels are shaded
      blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
    const box = new THREE.BoxGeometry(1, 1, 1);
    this.mesh = new THREE.Mesh(box, mat(26, this.seen)); this.mesh.renderOrder = 60; this.mesh.frustumCulled = false; this.mesh.name = 'film-sky'; this.mesh.userData.noAO = true;
    this.map = new THREE.Mesh(box, mat(0)); this.map.renderOrder = 60; this.map.frustumCulled = false; this.map.name = 'film-sky-map';
    this.mesh.visible = this.map.visible = false;
    this.quad.frustumCulled = false;
  }

  /** the light and the sky's colours for this state; `haze` is the fog's colour and is set here */
  set(s: FilmState, sunDir: THREE.Vector3, haze: THREE.Color, city: THREE.Color, cityAmount: number, town = 0) {
    const deg = s.alt * 180 / Math.PI, K = FILM_KEYS, L = this.light;
    let i = 0; while (i < K.length - 2 && deg > K[i + 1].alt) i++;
    const t = smoothstep(0, 1, clamp((deg - K[i].alt) / (K[i + 1].alt - K[i].alt), 0, 1));
    for (const f of FIELDS) L[f].setRGB(...K[i][f]).lerp(this.a.setRGB(...K[i + 1][f]), t);
    L.sunI = lerp(K[i].sunI, K[i + 1].sunI, t); L.hemi = lerp(K[i].hemi, K[i + 1].hemi, t);
    // under cloud: grey, the deck's own light, the sun gone
    const over = clamp((1 - s.sun) / 0.8, 0, 1), g = (c: THREE.Color, k: number, m: number) => { const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; c.lerp(this.a.setRGB(l * 0.97, l, l * 1.07), k).multiplyScalar(m); };
    const dark = s.cloudDark;
    g(L.zenith, 0.75 * over, 1 + 1.6 * over * (1 - dark)); g(L.mid, 0.75 * over, 1 + 0.25 * over); g(L.haze, 0.8 * over, 1 - 0.35 * dark);
    g(L.lit, 0.8 * over, 1 - 0.55 * dark * over); g(L.shade, 0.7 * over, 1 - 0.35 * dark * over); g(L.base, 0.7 * over, 1 - 0.2 * dark * over);
    L.glow.multiplyScalar(Math.max(0, 1 - 1.05 * over)); g(L.sky, 0.75 * over, 1); g(L.ground, 0.6 * over, 1);
    L.sun.lerp(this.a.setRGB(0.93, 0.95, 1), over); L.sunI *= s.sun ** 3; L.hemi *= 1 + 2.6 * over * (1 - 0.45 * dark);
    this.k = smoothstep(-0.075, -0.01, s.alt);
    haze.lerp(this.a.copy(L.haze).lerp(L.mid, 0.6 * town), this.k);      // (in town the streets end in haze 320 m off: a blue distance, not a white wall)
    if (cityAmount > 0) haze.lerp(city, cityAmount * 0.55);
    const u = this.u, m = Math.max(L.sun.r, L.sun.g, L.sun.b, 1e-3);
    u.uSun.value.copy(sunDir); this.sunDir.copy(sunDir);
    u.uZenith.value.copy(L.zenith); u.uMid.value.copy(L.mid); u.uHaze.value.copy(haze); u.uGlow.value.copy(L.glow); u.uLit.value.copy(L.lit); u.uShade.value.copy(L.shade); u.uBaseCol.value.copy(L.base);
    u.uSunTint.value.copy(L.sun).multiplyScalar(1.55 / m); u.uTintK.value = smoothstep(0.8, 2.6, L.sunI * m); u.uK.value = this.k;
    u.uCity.value.copy(city).multiplyScalar(0.5 * cityAmount);
    u.uHaze0.value = lerp(11, 4.5, smoothstep(0.9, 0.3, s.fogFar));
    // fair weather's heaps apart, cloudy's a broken deck, rain's a closed one
    this.cover = lerp(0.525, 0.40, smoothstep(0, 1, over)); this.thick = lerp(1, 1.5, over);
    this.mesh.visible = this.map.visible = this.k > 0.002;
    // last of the opaque things (only the sky's own pixels are shaded); in town first, under the far city's ring, which blends over it
    this.mesh.renderOrder = town > 0 ? -2.6 : 60;
  }

  // the colours of the sky you see: the reflection's sky and the far ranges keep `u`'s
  private seen: Record<'uZenith' | 'uMid' | 'uHaze' | 'uHaze0' | 'uFoot' | 'uMid0' | 'uBroad' | 'uGlow' | 'uLit' | 'uShade', THREE.IUniform>;
  /** after set(): the owner's colours for the hour over them (skyTone.ts), by its k */
  tone(t: SkyTone) {
    const s = this.seen, u = this.u;
    s.uZenith.value.copy(u.uZenith.value).lerp(t.top, t.k); s.uMid.value.copy(u.uMid.value).lerp(t.mid, t.k); s.uHaze.value.copy(u.uHaze.value).lerp(t.low, t.k); s.uHaze0.value = lerp(u.uHaze0.value, 17, t.k); s.uFoot.value = 0.05 * t.k; s.uMid0.value = lerp(4.2, 6, t.k);
    // the sun low: its glow and the light on the clouds are the horizon's colour, and leave the sky above theirs
    const e = t.k * (1 - smoothstep(0.12, 0.4, this.sunDir.y));
    s.uBroad.value = 1 - 0.7 * e; s.uGlow.value.copy(u.uGlow.value).lerp(this.a.copy(t.low).multiplyScalar(1.7), 0.7 * e);
    s.uLit.value.copy(u.uLit.value).lerp(this.a.copy(t.low).multiplyScalar(1.15), 0.6 * e); s.uShade.value.copy(u.uShade.value).lerp(this.a.copy(t.mid).multiplyScalar(0.8), 0.65 * e);
  }

  /** true when the sky is this one alone (the old sky and its cloud dome need not be drawn) */
  get whole() { return this.k > 0.995; }

  follow(p: THREE.Vector3, far: number, time: number) {
    this.mesh.position.copy(p); this.mesh.scale.setScalar(far * 1.0);
    this.spin = time * 0.00004; this.u.uSpin.value = this.spin;
  }

  /** the loading screen's share, whatever the hour: the noise and the bake's program (a night drive would otherwise make
      them on the first frame of its dawn), and by day the clouds themselves, a few slices between breaths. True if it
      finished a panorama; `stop` leaves the rest to the drive's own frames. */
  async warm(breathe: () => Promise<void>, stop: () => boolean): Promise<boolean> {
    const r = this.renderer, prev = r.getRenderTarget();
    this.ready(); await breathe(); if (stop()) return false;
    this.quad.material = this.bake!;
    r.setRenderTarget(this.target ?? (this.probe ??= new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }))); r.compile(this.quad, this.cam); r.setRenderTarget(prev);
    this.probe?.dispose(); this.probe = null;
    if (this.k <= 0.002) return false;
    this.shown = 1; let made = false;
    // (at most one whole panorama and the start of the next: the frames in between may draw slices of their own)
    for (let i = 0; i < this.pano.slices && (this.next >= 0 || this.due); i++) { if (this.tick(0, 4)) made = true; await breathe(); if (stop()) break; }
    return made;
  }
  private probe: THREE.WebGLRenderTarget | null = null;
  private get due() { return !this.target || Math.abs(this.cover - this.bakedCover) > 0.012 || this.bakedSun.angleTo(this.sunDir) >= 0.035; }
  private ready() {
    this.noise ??= cloudNoise();
    this.bake ??= new THREE.ShaderMaterial({ name: 'cloud-bake', uniforms: { uNoise: { value: this.noise }, uSunDir: { value: new THREE.Vector3() }, uCover: { value: 0.5 }, uBase: { value: 1.0 }, uTop: { value: 3.1 }, uThick: { value: 1 } },
      vertexShader: BAKE_VERT, fragmentShader: BAKE_FRAG, depthTest: false, depthWrite: false, toneMapped: false });
  }
  /** the walk: what a frame can put back (the noise uploads again from its own copy) leaves the GPU */
  park() { this.noise?.dispose(); }

  /** a slice of the panorama if one is due (once a frame), so many, or all of it now (Infinity). Returns true when it finished one. */
  tick(dt: number, slices = 1): boolean {
    const all = slices > 1;
    if (this.k <= 0.002) return false;
    if (all) this.shown = this.late ? 0 : 1;
    if (this.next < 0) {
      const weather = Math.abs(this.cover - this.bakedCover) > 0.012;
      if (!weather && this.bakedSun.angleTo(this.sunDir) < 0.035 && this.target) { this.shown = Math.min(1, this.shown + dt / 1.5); this.u.uClouds.value = this.shown; return false; }
      if (weather && this.target && !all && this.shown > 0) { this.shown = Math.max(0, this.shown - dt / 1.5); this.u.uClouds.value = this.shown; return false; }
      this.begin();
    }
    const r = this.renderer, prev = r.getRenderTarget(), auto = r.autoClear, sm = r.shadowMap.autoUpdate, xr = r.toneMapping, t = this.target!;
    r.autoClear = false; r.shadowMap.autoUpdate = false;
    const h = this.pano.w / this.pano.slices;
    this.quad.material = this.bake!;
    t.scissorTest = true;
    for (let n = 0; n < slices && this.next >= 0; n++) {
      t.scissor.set(this.next * h, 0, h, this.pano.h);
      r.setRenderTarget(t); r.render(this.quad, this.cam);
      if (++this.next >= this.pano.slices) this.next = -1;
    }
    r.setRenderTarget(prev); r.autoClear = auto; r.shadowMap.autoUpdate = sm; r.toneMapping = xr;
    this.u.uClouds.value = this.shown;
    return this.next < 0;
  }

  private begin() {
    if (!this.target) {
      const o = { format: THREE.RGFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, depthBuffer: false, generateMipmaps: false } as const;
      this.target = new THREE.WebGLRenderTarget(this.pano.w, this.pano.h, o); this.target.texture.name = 'cloud-panorama';
      this.u.uCloud.value = this.target.texture;
      for (const m of [this.mesh, this.map]) (m.material as THREE.ShaderMaterial).uniforms.uCloud.value = this.target.texture;
    }
    this.ready();
    const b = this.bake!.uniforms;
    // the sun as the panorama's own frame has it (the sky drifts), and never under the clouds' horizon
    this.v.copy(this.sunDir).applyAxisAngle(UP, -this.spin * 2 * Math.PI); this.v.y = Math.max(this.v.y, 0.03);
    b.uSunDir.value.copy(this.v).normalize(); b.uCover.value = this.cover; b.uThick.value = this.thick;
    this.bakedSun.copy(this.sunDir); this.bakedCover = this.cover;
    this.next = 0;
  }

  get memory() { return this.target ? this.pano.w * this.pano.h * 2 + NOISE ** 3 * 2 : 0; }
  /** Retro: nothing of this is kept. `lost`: after a lost context, dropped rather than disposed */
  release(lost = false) {
    if (!lost) { this.target?.dispose(); this.noise?.dispose(); this.bake?.dispose(); }
    this.target = null; this.noise = null; this.bake = null; this.next = -1; this.bakedCover = -1; this.u.uClouds.value = 0; this.shown = 0;
    if (!lost) this.mesh.visible = this.map.visible = false;
  }
}
const UP = new THREE.Vector3(0, 1, 0);

// a tiling block of noise, made here: smooth noise (r) and heaped cells (g: 1 at a cell's heart), three octaves each
// (the numbers once a session: a walk under the drive's sky makes its own clouds from the same ones)
let noiseData: Uint8Array | null = null;
function cloudNoise(): THREE.Data3DTexture {
  const n = NOISE, t = new THREE.Data3DTexture(noiseData ??= noiseNumbers(n), n, n, n);
  t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
  t.name = 'cloud-noise';
  return t;
}
function noiseNumbers(n: number): Uint8Array {
  const d = new Uint8Array(n * n * n * 2);
  let s = 90421; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const cells = (k: number) => { const a = new Float32Array(k * k * k * 3); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; };
  const vals = (k: number) => { const a = new Float32Array(k * k * k); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; };
  const W = [4, 8, 16].map((k) => ({ k, a: cells(k) })), V = [4, 8, 16].map((k) => ({ k, a: vals(k) }));
  const sm = (t: number) => t * t * (3 - 2 * t);
  const val = (a: Float32Array, k: number, x: number, y: number, z: number) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), fx = sm(x - X), fy = sm(y - Y), fz = sm(z - Z);
    const at = (i: number, j: number, l: number) => a[((l % k) * k + (j % k)) * k + (i % k)];
    const e = (l: number) => { const p = at(X, Y, l), q = at(X + 1, Y, l), r = at(X, Y + 1, l), t = at(X + 1, Y + 1, l); const u = p + (q - p) * fx, v = r + (t - r) * fx; return u + (v - u) * fy; };
    const f = e(Z), g = e(Z + 1); return f + (g - f) * fz;
  };
  const cell = (a: Float32Array, k: number, x: number, y: number, z: number) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let m = 9;
    for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let q = -1; q <= 1; q++) {
      const i = ((((Z + c + k) % k) * k + ((Y + b + k) % k)) * k + ((X + q + k) % k)) * 3;
      const dx = X + q + a[i] - x, dy = Y + b + a[i + 1] - y, dz = Z + c + a[i + 2] - z, r = dx * dx + dy * dy + dz * dz;
      if (r < m) m = r;
    }
    return 1 - Math.min(1, Math.sqrt(m));
  };
  for (let z = 0, o = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, o += 2) {
    let v = 0, w = 0;
    for (let i = 0; i < 3; i++) { const g = [0.6, 0.27, 0.13][i], kv = V[i].k / n, kw = W[i].k / n; v += g * val(V[i].a, V[i].k, x * kv, y * kv, z * kv); w += g * cell(W[i].a, W[i].k, x * kw, y * kw, z * kw); }
    d[o] = clamp(0.5 + (v - 0.5) * 1.35, 0, 1) * 255; d[o + 1] = clamp(w * 1.15, 0, 1) * 255;
  }
  return d;
}
