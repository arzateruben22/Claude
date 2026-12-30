// How the air show is drawn: two materials, two draw calls.
//   the aircraft  one buffer, each part moved by its own matrix; sun, sky and the city's light from below; glass, panel
//                 lines and paint from the place on the body, so no texture is loaded and nothing blurs
//   the light     soft quads for all that is light, air or smoke: the searchlight's pool and beam, rotor discs, burners,
//                 vapour, dust, lamps, shadows. Both looks draw into a half-float picture (Ultra's composer, the Retro
//                 pass), so one blend serves all of them: result = colour + what is behind x alpha. Alpha over 1 is a
//                 light falling on the road (the asphalt, the lane lines and the cars in it brighten as they are, not
//                 under a white film); under 1 is smoke or shadow; 1 is plain light.

import * as THREE from 'three';
import { PARTS } from './airModels';

export const K = { glow: 0, pool: 1, beam: 2, rotor: 3, smoke: 4, burner: 5, shadow: 6, trail: 7, cone: 8, gleam: 9, wash: 10, far: 11, haze: 12 } as const;

export const airUniforms = () => ({
  uM: { value: Array.from({ length: PARTS }, () => new THREE.Matrix4()) },
  uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uGround: { value: new THREE.Color() },
  uFog: { value: new THREE.Color() }, uFogR: { value: new THREE.Vector2(200, 1500) }, uFlat: { value: 0 }, uLamp: { value: 0 }, uBurn: { value: 0 }, uRim: { value: new THREE.Color() }, uPool: { value: 0 }, uCalm: { value: 0 },
});

export function airframeMaterial() {
  return new THREE.ShaderMaterial({
    name: 'air-frame', uniforms: airUniforms(), fog: false,
    vertexShader: /* glsl */ `
uniform mat4 uM[${PARTS}];
attribute vec4 aCol; attribute vec4 aTag;
varying vec3 vO, vN, vW, vC; varying float vKind, vPart;
void main() {
  int p = int(aTag.x + 0.5);
  mat4 m = p == 0 ? uM[0] : p == 1 ? uM[1] : p == 2 ? uM[2] : p == 3 ? uM[3] : p == 4 ? uM[4] : p == 5 ? uM[5] : uM[6];
  vec4 w = m * vec4(position, 1.0);
  vO = position; vW = w.xyz; vN = mat3(m) * normal.xyz; vC = aCol.rgb * aCol.rgb; vKind = aTag.y; vPart = aTag.x;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: /* glsl */ `
uniform vec3 uSun, uSunC, uSky, uGround, uFog, uRim; uniform vec2 uFogR; uniform float uFlat, uLamp, uBurn, uPool, uCalm;
varying vec3 vO, vN, vW, vC; varying float vKind, vPart;
float in01(float d, float w) { return clamp(d / w + 0.5, 0.0, 1.0); }
void main() {
  vec3 n = normalize(vN), v = normalize(cameraPosition - vW), c = vC; float glass = 0.0, black = 0.0, shine = 0.25, dist = distance(cameraPosition, vW);
  if (vKind > 2.5 && vKind < 3.5) {                                   // a lamp's face, a nozzle's fire
    gl_FragColor = vec4(vPart > 3.5 && vPart < 4.5 ? vec3(0.9, 0.95, 1.0) * (0.3 + uLamp) : c * (0.12 + uBurn), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }
  vec3 fw = fwidth(vO) + 1e-4;
  if (vKind > 0.5 && vKind < 1.5) {                                   // a helicopter's skin (airModels.heliPaint, the same rule)
    float X = abs(vO.x), y = vO.y, z = vO.z, w = max(fw.y, fw.z);
    float belly = in01(-0.4 + 0.05 * max(0.0, -z) - y, w) * step(-1.9, z) * (1.0 - step(1.9, z) * step(-0.5, y));
    c = mix(c, vPart > 1.5 ? vec3(0.8) : vec3(0.62, 0.05, 0.04), belly);
    float nose = in01(z - 1.2, w) * in01(y + 0.36 - 0.1 * (3.2 - z), w) * in01(0.86 - y, w) * in01(X - 0.035, fw.x);
    float door = in01(1.02 - z, w) * in01(z - 0.12, w) * in01(y - 0.02, w) * in01(0.8 - y, w);
    float back = in01(0.02 - z, w) * in01(z + 0.95 - max(0.0, y - 0.3), w) * in01(y - 0.1, w) * in01(0.78 - y, w);
    glass = max(nose, max(door, back) * step(0.45, X));
    // a stripe back along the boom, the door's seams
    float stripe = in01(0.07 - abs(y - 0.62 - 0.03 * (-2.0 - z)), w) * step(z, -1.3) * step(-6.2, z);
    c = mix(c, vPart > 1.5 ? vec3(0.75, 0.6, 0.12) : vec3(0.62, 0.05, 0.04), stripe * step(0.05, X));
    float seam = max(in01(0.012 - abs(z - 0.07), w), in01(0.012 - abs(z - 1.09), w)) * step(-0.45, y) * step(y, 0.85) * step(0.5, X);
    c *= 1.0 - 0.55 * seam * (1.0 - glass);
  } else if (vKind > 1.5 && vKind < 2.5) {                            // a jet's skin: a darker back over a paler belly, panel lines
    vec2 g = abs(fract(vec2(vO.z * 0.62, vO.x * 0.9) + 0.5) - 0.5) / vec2(0.62, 0.9);
    float line = max(in01(0.012 - g.x, fw.z), 0.6 * in01(0.012 - g.y, fw.x)) * (1.0 - smoothstep(0.03, 0.12, max(fw.x, fw.z)));
    c *= 1.0 - 0.45 * line;
    c = mix(c, c * 0.72, smoothstep(-0.2, 0.9, sin(vO.x * 1.3 + 1.0) * cos(vO.z * 0.55)) * step(0.0, vN.y));   // (two tones, in soft patches)
    shine = 0.35;
  } else if (vKind > 5.5) { shine = 0.08; black = 1.0; }               // Unstoppable Heat's spy planes: a black that takes no light
  else if (vKind > 4.5) glass = 1.0;
  else if (vKind > 3.5) shine = 0.6;
  c = mix(c, vec3(0.012, 0.016, 0.02), glass);
  float l = max(0.0, dot(n, uSun));
  if (uFlat > 0.5) l = l > 0.62 ? 0.9 : l > 0.18 ? 0.5 : 0.0;
  float up = n.y * 0.5 + 0.5;
  vec3 col = c * (uSunC * l + mix(uGround, uSky, uFlat > 0.5 ? step(0.45, up) : up));
  // what it mirrors: the sky over it, the ground's light under it; most on the glass and at a grazing angle
  vec3 r = reflect(-v, n); float f = pow(1.0 - max(0.0, dot(n, v)), 4.0);
  vec3 env = mix(uGround, uSky * 1.35, smoothstep(-0.25, 0.35, r.y));
  col += env * mix(shine * (0.05 + 0.45 * f), 0.16 + 0.7 * f, glass) + uSunC * pow(max(0.0, dot(r, uSun)), mix(28.0, 160.0, glass)) * mix(shine * 0.5, 1.6, glass);
  // the edge the city's glow draws round it against a dark sky; and Air One's belly, lit by its own pool on the road
  float rim = pow(1.0 - abs(dot(n, v)), 2.0); if (uFlat > 0.5) rim = rim > 0.42 ? 0.8 : rim > 0.2 ? 0.25 : 0.0;
  col += uRim * rim * (1.0 - 0.6 * glass) * (1.0 - 0.82 * black);
  col += c * uRim * (vPart < 4.5 ? 0.45 : uCalm < 0.5 ? 1.1 : 0.12 + 0.42 * max(0.0, -n.y));
  if (vPart > 1.5 && vPart < 4.5) col += (c * 0.8 + 0.012) * vec3(0.8, 0.9, 1.0) * uPool * max(0.0, -n.y);
  col = mix(col, uFog, 0.8 * smoothstep(uFogR.x, uFogR.y, dist));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}

export function lightMaterial() {
  return new THREE.ShaderMaterial({
    name: 'air-light', fog: false, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uHdr: { value: 1 }, uFlat: { value: 0 }, uFogR: { value: new THREE.Vector2(200, 1500) }, uAir: { value: new THREE.Color() } },
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: /* glsl */ `
attribute vec4 iAt; attribute vec4 iX; attribute vec4 iY; attribute vec4 iC;
varying vec2 vQ; varying vec4 vC; varying vec3 vK; varying float vD; varying vec2 vW;
void main() {
  vQ = position.xy; vC = iC; vK = vec3(iAt.w, iX.w, iY.w);
  float t = position.y * 0.5 + 0.5, w = iAt.w > 1.5 && iAt.w < 2.5 ? mix(0.05, 1.0, t) : iAt.w > 10.5 && iAt.w < 11.5 ? mix(0.12, 1.0, t) : 1.0;           // (the beam opens from its lamp)
  vec3 at = iAt.xyz + iX.xyz * position.x * w + iY.xyz * position.y; vW = at.xz; vec4 mv = viewMatrix * vec4(at, 1.0);
  vD = -mv.z; gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: /* glsl */ `
uniform float uHdr, uFlat; uniform vec2 uFogR; uniform vec3 uAir;
varying vec2 vQ; varying vec4 vC; varying vec3 vK; varying float vD; varying vec2 vW;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
// Retro's levels, each one's edge broken up by the same 4x4 ordered dither the pass uses: never a hard ring
float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float steps(float x, float n) { return uFlat > 0.5 ? floor(x * n + bayer2(0.5 * gl_FragCoord.xy) * 0.25 + bayer2(gl_FragCoord.xy)) / n : x; }
void main() {
  float k = vK.x, s = vK.y, p = vK.z, r = length(vQ), a = 1.0; vec3 c = vec3(0.0);
  float far = 1.0 - 0.75 * smoothstep(uFogR.x, uFogR.y, vD);
  if (k < 0.5) {                                                      // a lamp: a hot middle in a soft halo
    float h = max(0.0, 1.0 - r); c = vC.rgb * vC.a * (h * h * h * 0.55 + smoothstep(0.22, 0.05, r) * 2.2) * far;
  } else if (k < 1.5) {                                               // the searchlight on the road: a bright even pool with a clear edge (p: how much of the quad), its spill dying away round it
    float q = r / p, core = smoothstep(1.0, mix(0.6, 0.86, s), q) * (1.0 - 0.3 * q * q), spill = max(0.0, 1.0 - r); spill *= spill * (3.0 - 2.0 * spill);
    float grit = 0.72 + 0.36 * noise(vW * 5.3) + 0.2 * noise(vW * 1.1);  // (the asphalt's own grain, picked out by a hard light)
    float l = (core + 0.2 * spill) * vC.a;
    a = 1.0 + l * uHdr; c = vC.rgb * l * grit * mix(0.09, 0.02, uHdr);   // (most of it lifts what is there: the lane lines and the cars stay themselves)
  } else if (k < 2.5) {                                               // its beam in the air: thin, brighter by the lamp, dust turning in it
    float t = vQ.y * 0.5 + 0.5, x = abs(vQ.x), edge = smoothstep(1.0, 0.72, x) * (0.65 + 0.35 * x), d = 0.75 + 0.5 * noise(vec2(vQ.x * 2.0 + s, t * 7.0 - s * 3.0));
    float l = edge * mix(1.0, 0.3, smoothstep(0.0, 0.5, t)) * smoothstep(1.0, 0.5, t) * d * smoothstep(5.0, 22.0, vD);
    c = vC.rgb * vC.a * l;
  } else if (k < 3.5) {                                               // a turning rotor: a grey blur, the blades' smears in it, a pale rim
    float an = atan(vQ.y, vQ.x), b = pow(abs(cos(0.5 * s * (an - p))), 26.0 * (0.35 + r)), in1 = smoothstep(1.0, 0.96, r) * smoothstep(0.03, 0.08, r);
    a = 1.0 - in1 * (0.14 + 0.62 * b) * vC.a; float rim = smoothstep(0.05, 0.0, abs(r - 0.96)); c = uAir * in1 * vC.a * (0.05 + 0.10 * b + 0.12 * rim);
    c += vC.rgb * in1 * vC.a * (0.012 + 0.15 * b * (0.4 + 0.6 * r) + 0.2 * rim);      // (lit from below, at night)
  } else if (k < 4.5) {                                               // dust: a rolling puff
    float m = noise(vQ * 2.1 + s * 17.0) * 0.6 + noise(vQ * 4.7 - s * 9.0 + p) * 0.4, d = smoothstep(0.98, 0.25, r + (m - 0.5) * 0.75);
    d = steps(d, 3.0) * vC.a * far; a = 1.0 - d; c = vC.rgb * d * (0.72 + 0.45 * smoothstep(-0.6, 0.7, vQ.y + m - 0.5));
  } else if (k < 5.5) {                                               // a burner: a white root, an orange tongue, its shock diamonds
    float t = vQ.y * 0.5 + 0.5, w = mix(0.62, 0.12, pow(t, 0.8)), x = abs(vQ.x) / w, body = smoothstep(1.0, 0.1, x) * (1.0 - t) * (1.0 - t);
    float di = pow(max(0.0, cos((t * 5.0 - 0.25) * 6.2832)), 4.0) * smoothstep(0.55, 0.0, x) * exp(-t * 3.5);
    float halo = exp(-dot(vQ * vec2(2.2, 1.0) + vec2(0.0, 0.85), vQ * vec2(2.2, 1.0) + vec2(0.0, 0.85)) * 2.2);
    c = vC.a * (vec3(1.0, 0.42, 0.12) * body * 2.6 + vec3(0.75, 0.8, 1.0) * (di * 2.4 + body * body * 3.0) + vec3(1.0, 0.36, 0.1) * halo * 0.28);
  } else if (k < 6.5) {                                               // a shadow on the road: a helicopter's, or (p) a jet's plan
    float d;
    if (p > 0.5) { float x = abs(vQ.x), z = vQ.y; d = max(smoothstep(0.17, 0.1, x) * step(abs(z), 0.98), smoothstep(0.03, -0.03, x * 1.12 - (0.3 - z) * 1.0) * step(-0.66, z) * step(x, 0.72)); d = max(d, smoothstep(0.02, -0.02, x * 1.6 - (0.6 - z)) * step(0.36, z) * step(x, 0.3)); }
    else d = max(smoothstep(1.0, 0.2, length(vQ * vec2(3.0, 1.6))), 0.35 * smoothstep(1.0, 0.8, r));
    a = 1.0 - d * vC.a;
  } else if (k < 7.5) {                                               // vapour off a wingtip
    float t = vQ.y * 0.5 + 0.5, d = exp(-vQ.x * vQ.x * 5.0) * smoothstep(0.0, 0.04, t) * (1.0 - t) * (0.75 + 0.5 * noise(vec2(vQ.x, t * 30.0 + s))) * vC.a;
    d = steps(d, 4.0) * far; a = 1.0 - d; c = uAir * d;
  } else if (k < 8.5) {                                               // the cloud that forms round a jet in the shock
    float t = vQ.y * 0.5 + 0.5, x = abs(vQ.x), d = smoothstep(0.0, 0.16, t) * smoothstep(1.0, 0.45, t) * smoothstep(1.0, 0.8, x / (0.45 + 0.55 * t)) * (0.45 + 0.75 * smoothstep(0.3, 0.95, x)) * (0.8 + 0.4 * noise(vQ * 5.0 + s)) * vC.a;
    a = 1.0 - d; c = uAir * 1.15 * d;
  } else if (k < 9.5) {                                               // light on your own car, from outside it
    vec2 g = vQ * vQ; float l = smoothstep(1.0, 0.1, dot(g, g)) * vC.a; a = 1.0 + l * uHdr; c = vC.rgb * l * mix(0.05, 0.006, uHdr);
  } else if (k > 11.5) {                                              // the glow over the county behind the ranges, ragged along its top
    float y = vQ.y * 0.5 + 0.5, az = atan(vQ.x * 1.3) + s, n = noise(vec2(az * 5.0, p * 0.05)) * 0.6 + noise(vec2(az * 17.0, y * 6.0 - p * 0.1)) * 0.4;
    float l = pow(max(0.0, 1.0 - y / (0.55 + 0.45 * n)), 2.2) * vC.a; c = mix(vC.rgb, vec3(1.0, 0.45, 0.14), 0.55 * l) * l;
  } else if (k > 10.5) {                                              // a searchlight far off over the skyline
    float t = vQ.y * 0.5 + 0.5, x = abs(vQ.x); c = vC.rgb * vC.a * smoothstep(1.0, 0.3, x) * pow(1.0 - t, 1.6) * smoothstep(0.0, 0.03, t);
  } else {                                                            // a soft wash on the road: the light bars behind you, a jet's fire
    float l = max(0.0, 1.0 - r); l = steps(l * l * (3.0 - 2.0 * l), 6.0) * vC.a; a = 1.0 + 0.6 * l * uHdr; c = vC.rgb * l;
  }
  gl_FragColor = vec4(c, mix(min(a, 1.0), a, uHdr));
  if (uHdr < 0.5) gl_FragColor.rgb = pow(max(gl_FragColor.rgb, 0.0), vec3(0.4545));
}`,
  });
}
