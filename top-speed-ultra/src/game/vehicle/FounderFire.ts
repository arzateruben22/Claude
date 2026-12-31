// Founder Fire (owner, 2026-12-21: "make their be hit flames that follow the car when you go past 150mph ... just
// something hella crazy"; owner-refs/briefs/founder-flames-emblem-2026-12-21.md, part A). The OC Hypercar's Founder
// Edition alone wears it: Game makes one only while that car is yours and Settings' "Founder flames" is on, and nothing
// of it is in the scene for any other car. Looks only: it reads the car and never writes to it.
//
// WHAT BURNS (all in ONE mesh, one draw call, no picture files):
//   two ribbons of fire off the rear tyres, laid along the path the car really drove (12 m long at 150 mph, 30 m past
//   250): a burning bed on the road, a pair of leaning sheets over it (a V, so the fire has a body from above, from
//   behind and from the side) and licks that ride back along it; jets from the three exhaust outlets, longer with the
//   throttle; tongues that lick back off the four wheel arches along the body; embers; a glow on the road and soft
//   halos where the fire is hottest.
// HOTTER WITH SPEED: `heat` 0 at 150 mph (orange and gold), 1 by 200 (magenta and violet), 2 past 250 (ice blue and
//   white). The fire is hottest where it leaves the car and cools as it trails, so past 200 mph a ribbon runs from the
//   new colour at the tyre back into the one before it.
// WHEN: lights at FIRE.on mph with a short burst, goes out over FIRE.out s once the car is under FIRE.off. That clock
//   runs with the physics (step), so a slow frame never moves it. Under FIRE.off the mesh is hidden and nothing here
//   runs but one comparison a step.
// HOW IT IS DRAWN: every vertex carries what it is (its kind, a side, a phase, a seed, an anchor on the car) and the
//   vertex shader puts it in place from a few uniforms: the last PN points of the rear axle's path, the car's matrix,
//   the clocks. No buffer changes after it is built and nothing is allocated a frame. The fire itself is the fragment
//   shader's: a height the noise tears, a temperature, a colour for that temperature. The noise is one small tile made
//   here in code.
//   Blend: premultiplied "over" with a share that also adds (uOccl), so the fire has a body by day and glows at night.
//   Where the frame goes straight to the screen (Low, Medium: no composer) the tone map and the encoding are done here
//   on the fire's own colour before the blend, so a soft edge stays soft.
//   Retro (uRetro): the same shapes cut hard into three flat colours, as the rest of that look is.
// FROM THE SEAT (aim): nothing is drawn over the middle of the view: every pixel fades to nothing inside GUARD of the
//   half-width, in the driver's own view only (a mirror's or the rear view's camera is another eye and sees it whole).
//   Small tongues curl over the crown of each front arch, past the screen's lower corners, and thin ones run back
//   along the side glass; a flame that reaches the clear part of the view closes in a tip there, it is not cut off. The
//   light plays along the door tops and the bonnet's edges, and where the mirrors have no live picture (phones) the
//   fire is drawn in the glass.
// No Math.random in a drive: the game's own draws (the traffic's) come out the same with the fire on or off.

import * as THREE from 'three';
import { ORIGIN } from '../world/Path';
import { bodyFor } from '../../preview/car-body';
import { shapeFor } from '../../preview/car-shape';
import { MIRROR_LAYER } from '../anaheim/Mirror';
import { clamp, damp, lerp, smoothstep, MPH, rng } from '../util';

export const FIRE = {
  on: 150, off: 145, full: 260,           // mph: lights, goes out, as big as it gets
  burst: 0.35, out: 0.8,                  // s: the burst as it lights, the time it takes to go out
  length: [12, 30] as const,              // m: a ribbon at 150 mph and past 250
};
/** the share of the view's half-width with nothing drawn over it from the seat (the middle 60 %), and where the fire is whole */
export const GUARD = [0.61, 0.76] as const;
const PN = 16;                            // points of the path the shader gets
const RN = 80;                            // points of the path kept (at least 0.5 m apart: 40 m)
const NEAR_STEP = 0.5;

// ------------------------------------------------------------------------------------------- the colours
// (scene light, before the tone map; each picked as the colour it comes out as on screen, sRGB in the comments)
// edge: where the fire thins out; mid: its body; core: the hottest of it
const PALETTE: [number, number, number][][] = [
  [[0.50, 0.036, 0.002], [1.24, 0.155, 0.002], [2.75, 0.56, 0.02]],     // (195,32,9)  (250,130,30) (255,209,100)
  [[0.13, 0.018, 0.80], [1.18, 0.012, 0.42], [3.10, 0.55, 1.05]],       // (103,24,212) (252,40,182) (255,186,228)
  [[0.012, 0.05, 1.05], [0.02, 0.33, 1.62], [0.55, 1.75, 4.2]],         // (28,54,226)  (78,167,239)  (194,234,252)
];
const colorAt = (out: THREE.Vector3[], heat: number) => {
  const h = clamp(heat, 0, 2), i = h < 1 ? 0 : 1, k = h - i, A = PALETTE[i], B = PALETTE[i + 1];
  for (let s = 0; s < 3; s++) out[s].set(lerp(A[s][0], B[s][0], k), lerp(A[s][1], B[s][1], k), lerp(A[s][2], B[s][2], k));
};
/** how hot the fire is at a speed: 0 orange .. 1 magenta .. 2 ice */
export const heatAt = (mph: number) => (mph <= 200 ? clamp((mph - 154) / 44, 0, 1) : 1 + clamp((mph - 206) / 44, 0, 1));

// ------------------------------------------------------------------------------------------- the noise
// four tileable channels: r broad gradient noise, g the same finer, b ridged (filaments), a fine grain
let noiseTex: THREE.DataTexture | null = null;
export function fireNoise(n = 128): THREE.DataTexture {
  if (noiseTex) return noiseTex;
  const r = rng(20261221), G = new Float32Array(1024 * 2);
  for (let i = 0; i < 1024; i++) { const a = r() * Math.PI * 2; G[i * 2] = Math.cos(a); G[i * 2 + 1] = Math.sin(a); }
  const grad = (x: number, y: number, seed: number) => ((x * 73 + y * 179 + seed * 283) & 1023) * 2;
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const perlin = (x: number, y: number, p: number, seed: number) => {       // tiles every p cells
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, x0 = xi % p, y0 = yi % p, x1 = (x0 + 1) % p, y1 = (y0 + 1) % p;
    const a = grad(x0, y0, seed), b = grad(x1, y0, seed), c = grad(x0, y1, seed), d = grad(x1, y1, seed), u = fade(fx), v = fade(fy);
    return lerp(lerp(G[a] * fx + G[a + 1] * fy, G[b] * (fx - 1) + G[b + 1] * fy, u), lerp(G[c] * fx + G[c + 1] * (fy - 1), G[d] * (fx - 1) + G[d + 1] * (fy - 1), u), v);
  };
  const ch = [new Float32Array(n * n), new Float32Array(n * n), new Float32Array(n * n), new Float32Array(n * n)];
  const spec: [number, number, number, boolean][] = [[4, 4, 0.52, false], [8, 3, 0.55, false], [5, 3, 0.5, true], [24, 2, 0.6, false]];   // first period, octaves, gain, ridged
  spec.forEach(([p0, oct, g, ridge], c) => {
    let lo = 1e9, hi = -1e9; const A = ch[c];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let v = 0, amp = 1, p = p0;
      for (let o = 0; o < oct; o++) { const q = perlin((x / n) * p, (y / n) * p, p, c * 7 + o); v += amp * (ridge ? 0.5 - Math.abs(q) * 1.6 : q); amp *= g; p *= 2; }
      A[y * n + x] = v; if (v < lo) lo = v; if (v > hi) hi = v;
    }
    for (let i = 0; i < n * n; i++) A[i] = (A[i] - lo) / (hi - lo);
  });
  const d = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) for (let c = 0; c < 4; c++) d[i * 4 + c] = Math.round(ch[c][i] * 255);
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.name = 'founder-fire-noise'; t.needsUpdate = true;
  return (noiseTex = t);
}

// ------------------------------------------------------------------------------------------- the shaders
const K = { glow: 0, bed: 1, sheet: 2, lick: 3, jet: 4, tongue: 5, ember: 6, halo: 7, sheen: 8, glass: 9, corner: 10 } as const;
const VERT = /* glsl */`
#define PN ${PN}
uniform vec4 uPath[PN];                     // the rear axle's path in the scene, uStep m apart: x, the road's y, z, the heading (+ 100: off the ground there)
uniform float uStep, uLen, uHigh, uFlow, uPhase, uPhaseE, uClock, uLevel, uBurst, uTrack, uJet, uLean, uGlowLen, uSeat, uInside, uEmber, uRetro, uWide;
uniform vec2 uGlass;                          // the door mirrors with no live picture (left, right): the fire is painted in those
uniform mat4 uCar, uBody;
uniform vec3 uEye;
attribute vec4 aA;
attribute vec4 aB;
varying vec4 vP;
varying vec4 vQ;
varying vec3 vClip;
const float TAU = 6.2831853;
float h1(float n) { return fract(sin(n * 78.233) * 43758.5453); }
vec3 trail(float s, float off, out vec3 back, out vec3 right, out float live) {
  float f = clamp(s / uStep, 0.0, float(PN) - 1.001);
  int i = int(f);
  float k = f - float(i);
  vec4 a = uPath[i], b = uPath[i + 1];
  float la = a.w > 50.0 ? 0.0 : 1.0, lb = b.w > 50.0 ? 0.0 : 1.0;
  float psi = mix(a.w - 100.0 * (1.0 - la), b.w - 100.0 * (1.0 - lb), k);
  live = mix(la, lb, k);
  back = b.xyz - a.xyz; float bl = length(back);
  back = bl > 1e-4 ? back / bl : vec3(-sin(psi), 0.0, -cos(psi));
  right = vec3(-cos(psi), 0.0, sin(psi));
  return mix(a.xyz, b.xyz, k) + right * off + back * min(s, 0.0);
}
void main() {
  float u = position.x, v = position.y, kind = position.z;
  float side = aA.x, seed = aA.z, size = aA.w;
  vec3 up = vec3(0.0, 1.0, 0.0), back, right, p;
  float live = 1.0, strength = 1.0, fade = 1.0, heat = 0.0, pull = 0.0;
  // inSeat: the driver's own view, looking ahead (the middle of it kept clear); near: the driver's own view, any look but
  // back; mir: a mirror's camera while the driver is in the seat (the fire fills the glass: taller there, and half a metre further out)
  float eye = distance(cameraPosition, uEye) < 0.02 ? 1.0 : 0.0, inSeat = uSeat * eye, near = uInside * eye, mir = uInside * (1.0 - eye), high = uHigh * (1.0 + 1.0 * mir), out0 = uTrack + 0.45 * mir;
  vP = vec4(u, v, seed, 0.0);
  if (kind < 0.5) {                                                  // the glow on the road, under the car and behind it
    float s = mix(-3.9, uGlowLen, v), w = 2.1 + 0.5 * v;
    p = trail(s, u * w, back, right, live) + up * 0.03;
    vP = vec4(u * w, s, seed, v); pull = 0.012; heat = clamp(s / uLen, 0.0, 1.0);
  } else if (kind < 1.5) {                                           // the burning bed: the tyre's own track
    float s = 0.06 + uLen * 0.8 * v * (0.3 + 0.7 * v), w = (0.10 + 0.17 * smoothstep(0.0, 0.7, s) - 0.10 * v) * uWide;
    p = trail(s, side * out0 + u * w, back, right, live) + up * 0.035;
    vP = vec4(u, s, seed, v); pull = 0.012; heat = v * 0.9;
  } else if (kind < 2.5) {                                           // the leaning sheets
    float s = uLen * v * (0.35 + 0.65 * v), f = s / uLen;
    // low and tight where it leaves the tyre, standing up over the next metre or two, sinking as it burns out
    float h = high * (0.34 + 0.66 * smoothstep(0.1, 2.6, s)) * (1.0 - 0.6 * f);
    float sway = sin(TAU * (s * 9.0 - uFlow * 9.0) / 64.0 + seed * TAU) * 0.13 + sin(TAU * (s * 23.0 - uFlow * 23.0) / 64.0 + seed * 9.0) * 0.06;
    float off = size * (0.02 + u * h * 0.42) + sway * u * smoothstep(0.3, 3.0, s);
    p = trail(s, side * out0 + off, back, right, live) + up * (0.01 + u * h) + back * (u * u * h * uLean * mix(1.25, 0.6, f));
    vP = vec4(s, u, seed, f); heat = f;
    // (a sheet seen along its own plane closes up into a bright straight wire down the ribbon: it thins out there)
    vec3 nrm = normalize(cross(back, up + right * (size * 0.42)));
    float face = abs(dot(nrm, normalize(cameraPosition - p)));
    fade = uRetro > 0.5 ? smoothstep(0.08, 0.36, face) : 0.12 + 0.88 * smoothstep(0.02, 0.20, face);   // (Retro's hard edges make the wire a needle: gone sooner)
  } else if (kind < 3.5) {                                           // the licks that ride back along the ribbon
    float ph = aA.y + uPhase, c = floor(ph), f = ph - c, sd = h1(seed + c * 0.37), se = h1(seed * 1.9 + c * 0.61);
    float s = 0.15 + uLen * f * (0.3 + 0.7 * f);
    float h = high * (mix(0.45, 0.68, uRetro) + 1.05 * sd * sd) * smoothstep(0.0, 1.8, s) * (1.0 - 0.6 * f);
    vec3 base = trail(s, side * (out0 + (se - 0.45) * 0.28 * smoothstep(0.2, 2.5, s)), back, right, live);
    vec3 toCam = normalize(cameraPosition - base);
    vec3 r = normalize(cross(up, toCam) + vec3(1e-4, 0.0, 0.0));
    vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 stand = normalize(mix(up, camUp, 0.35));
    // (Retro's are broad and lean outward: seen from behind, a third as wide as tall, they came out as needles)
    float w = h * mix(0.30 + 0.80 * abs(dot(r, back)), 0.50 + 0.45 * abs(dot(r, back)), uRetro);
    p = base + r * u * w + stand * (v * h - 0.05 * h) + back * (v * v * h * uLean * mix(1.0, 0.4, f)) + right * side * (v * v * h * (0.35 + 0.65 * uRetro) * (se - 0.2));
    vP = vec4(u, v, sd * 7.0, s); heat = f; strength = (1.0 - f) * smoothstep(0.0, 0.06, f);
  } else if (kind < 4.5) {                                           // the exhaust's jets
    vec3 a = (uCar * vec4(aB.xyz, 1.0)).xyz, dir = normalize((uCar * vec4(aB.x * 0.45, -0.015, 1.0, 0.0)).xyz);
    float len = uJet * aB.w, r = 0.055 + 0.105 * sin(3.1416 * pow(v, 0.55));
    vec3 c = a + dir * (v * len) + up * (v * v * 0.07 + sin(uClock * 11.0 + seed * 9.0 + v * 4.0) * 0.016 * v);
    vec3 sd = cross(dir, cameraPosition - c); float sl = length(sd);
    p = c + (sl > 1e-3 ? sd / sl : vec3(1.0, 0.0, 0.0)) * u * r * 1.8;
    vP = vec4(u, v, seed, len); heat = v * 0.75;
  } else if (kind < 5.5) {
    // the wheel arches: a skin of fire off each arch's trailing edge, lying back along the body (aB: its place in the
    // body's frame; u how far round the arch, v how far back; aA.w how far its tip stands off the body, m)
    vec3 c = (uBody * vec4(aB.xyz, 1.0)).xyz;
    float t = uClock * 6.0 + seed * 40.0 + u * 5.0;
    c += (uBody * vec4(side * (size * v * v + 0.022 * v * sin(t)), 0.05 * v * v * sin(t * 0.83 + 1.0), 0.0, 0.0)).xyz;
    p = c;
    vP = vec4(u, v, seed, aB.w); heat = 0.1 + 0.75 * v; strength = aA.y;
  } else if (kind < 6.5) {                                           // the embers
    float ph = aA.y + uPhaseE * (0.75 + 0.5 * seed), c = floor(ph), f = ph - c;
    float a1 = h1(seed * 3.1 + c * 0.71), a2 = h1(seed * 5.7 + c * 1.31), a3 = h1(seed * 9.2 + c * 0.53);
    float s = uLen * 1.2 * f + 0.2;
    vec3 base = trail(min(s, uStep * (float(PN) - 1.0)), side * uTrack * (0.75 + 0.5 * a1) + (a2 - 0.5) * (0.25 + 1.9 * f), back, right, live);
    float rise = 0.06 + (0.12 + 1.25 * a3) * pow(f, 0.65) * (1.0 - 0.3 * f) + 0.07 * sin(uClock * (3.0 + 4.0 * a1) + a2 * TAU);
    vec3 c3 = base + up * rise;
    float dist = distance(cameraPosition, c3), wid = max(size * (1.0 - 0.45 * f), dist * 0.0017);
    vec3 ax = normalize(back + up * (0.25 - 0.4 * a2)), sd = normalize(cross(ax, cameraPosition - c3) + vec3(1e-4, 0.0, 0.0));
    p = c3 + ax * (v - 0.5) * wid * (3.0 + 5.0 * a1) + sd * u * wid;
    vP = vec4(u, v * 2.0 - 1.0, seed, f); heat = 0.35 + 0.6 * f;
    strength = uEmber * smoothstep(0.0, 0.05, f) * (1.0 - f) * (0.6 + 0.8 * a1);
  } else if (kind < 7.5) {                                           // the halos: soft light in the air where it burns hottest
    vec3 c = (uCar * vec4(aB.xyz, 1.0)).xyz;
    vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    p = c + (r * u + camUp * (v * 2.0 - 1.0)) * size * (1.0 + 0.25 * uBurst);
    vP = vec4(u, v * 2.0 - 1.0, seed, 0.0); strength = aA.y;
    // (drawn as light in the air between the car and the eye, so neither the road nor the tail cuts it off in a line)
    pull = 0.15;
  } else if (kind > 9.5) {                                           // the seat's own: small tongues over the crown of each front arch (drawn as licks are)
    vec3 base = (uBody * vec4(aB.xyz, 1.0)).xyz, aft = (uBody * vec4(0.0, 0.0, 1.0, 0.0)).xyz, outw = (uBody * vec4(side, 0.0, 0.0, 0.0)).xyz;
    vec3 r = normalize(cross(up, cameraPosition - base) + vec3(1e-4, 0.0, 0.0));
    float h = size * (0.72 + 0.28 * sin(uClock * 5.3 + seed * 17.0)) * (0.75 + 0.45 * clamp(uHigh, 0.0, 1.0));
    // (one that stands close to the clear part of the view is a small one, none stands in it: a whole flame, never the top of one)
    vec4 foot = projectionMatrix * viewMatrix * vec4(base, 1.0);
    h *= smoothstep(${GUARD[0].toFixed(3)} + 0.03, ${GUARD[1].toFixed(3)} + 0.08, abs(foot.x / max(foot.w, 0.05)));
    p = base + r * u * h * 0.52 + up * (v * h - 0.05 * h) + aft * (v * v * h * 0.95) - outw * (v * v * h * 0.25);
    vP = vec4(u, v, seed * 7.0, 1.2); heat = 0.15 + 0.5 * v; strength = step(0.5, near) * aA.y; kind = 3.0;
  } else {                                                           // the seat's own: light on the door tops and the bonnet's edges, fire in the mirrors' glass
    p = (uBody * vec4(aB.xyz, 1.0)).xyz;
    strength = step(0.5, near) * (kind < 8.5 ? 1.0 : side < 0.0 ? uGlass.x : uGlass.y); pull = kind < 8.5 ? 0.03 : 0.006;
    vP = vec4(u, v, seed, aB.w);
  }
  float whole = strength * uLevel, on = whole * live * fade;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  // (no fire in the lens: what comes within 2 m of a camera thins out, gone at 0.7 m; the driver's own tongues and light are nearer than that)
  if (kind > 0.5 && kind < 7.5 && near < 0.5) on *= smoothstep(0.7, 2.1, -mv.z);
  vQ = vec4(kind, heat, on, inSeat);
  vec4 q = projectionMatrix * vec4(mv.xyz * (1.0 - pull), 1.0);
  vClip = vec3(q.x, near, q.w);
  // (a flame that is out goes off the screen, no pixels. Only a whole one: a corner sent away on its own, for being too near
  // the lens say, dragged the rest of its flame across the view as a hard-edged patch)
  gl_Position = whole > 0.001 ? q : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const FRAG = /* glsl */`
uniform sampler2D uNoise;
uniform vec3 uHot[3];
uniform vec3 uCool[3];
uniform float uFlow, uDrift, uRise, uGain, uOccl, uGlow, uRetro, uBurst, uFlick;
varying vec4 vP;
varying vec4 vQ;
varying vec3 vClip;
vec4 burn(vec2 q) { return texture2D(uNoise, q, uRetro > 0.5 ? 2.0 : 0.0); }   // (Retro reads the noise blurred: few, round-shouldered shapes)
vec3 ramp(float T, float f) {
  vec3 e = mix(uHot[0], uCool[0], f), m = mix(uHot[1], uCool[1], f), c = mix(uHot[2], uCool[2], f);
  if (uRetro > 0.5) return T > 0.66 ? c : T > 0.33 ? m : e;
  return mix(mix(e, m, smoothstep(0.03, 0.5, T)), c, smoothstep(0.52, 1.0, T));
}
float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
void main() {
  float kind = vQ.x, on = vQ.z, a = 0.0, T = 0.0, occl = uOccl, gain = uGain, heat = clamp(vQ.y, 0.0, 1.0);
  vec3 col;
  // the driver's view: nothing over the middle of it (keep: 0 there, 1 toward its sides)
  float keep = mix(1.0, smoothstep(${GUARD[0].toFixed(3)}, ${GUARD[1].toFixed(3)}, abs(vClip.x / vClip.z)), vQ.w);
  // Retro draws the edge of whatever is there, so what only faded out (toward the lens, at a flame's end, seen edge-on) was
  // cut off along a straight line: there it wears the shape itself away instead (er), and it closes in its own outline
  float er = uRetro * (1.0 - clamp(on / 0.9, 0.0, 1.0)) * 1.5;
  if (kind < 0.5) {
    // the road's glow: two lobes under the tyre lines and one behind the exhaust, breathing slowly with the fire's own noise
    float x = vP.x, s = vP.y;
    float n = burn(vec2(x * 0.11 + 0.3, (s - uFlow * 0.5) * 5.0 / 64.0)).r;
    float lob = exp(-pow((abs(x) - 0.845) / 0.52, 2.0)) + 0.55 * exp(-pow(x / 0.8, 2.0)) * smoothstep(0.2, 2.2, s);
    float along = smoothstep(-3.9, -0.4, s) * (1.0 - smoothstep(0.35, 1.0, vP.w)) * (0.55 + 0.45 * smoothstep(-0.5, 1.2, s));
    a = lob * along * (0.72 + 0.5 * n) * (1.0 - smoothstep(0.86, 1.0, abs(x) / (2.1 + 0.5 * vP.w)));
    T = 0.42; occl = 0.0; gain = uGlow * (1.0 + 0.5 * uBurst);
    if (uRetro > 0.5) a = floor(a * 3.0 + bayer4(gl_FragCoord.xy)) / 3.0;
  } else if (kind < 1.5) {
    // the bed: streaks running back along the tyre's track, hottest down the middle where they leave the tyre
    float s = vP.y, f = vP.w, x = vP.x;
    vec2 q = vec2(x * 0.16 + vP.z, (s - uFlow) * 11.0 / 64.0);
    float n = burn(q).r, m = burn(q * vec2(3.0, 3.0) + n * 0.2).b;
    if (uRetro > 0.5) {
      // (Retro: a line of flames that wanders and swells and, further back, parts into separate ones)
      // (they drift back slowly, as the sheets' tall flames do, and only the heat inside them races: no flicker)
      // the teeth along each side lean back with the wind: the farther from the middle, the later (lean), so each one ends in a tip
      float c = burn(vec2(vP.z * 1.7, (s * 7.0 - uDrift * 3.0) / 64.0)).r - 0.5; c *= 0.8 * smoothstep(0.3, 2.5, s); x += c;
      // (each side has its own teeth, blended over the middle: no seam down it)
      float lean = s - abs(x) * 0.85, teeth = (lean * 19.0 - uDrift * 8.0) / 64.0, across = smoothstep(-0.22, 0.22, x);
      vec2 l = burn(vec2(0.77 + vP.z, teeth)).rg, r = burn(vec2(0.31 + vP.z, teeth)).rg, e = mix(l, r, across);
      float part = burn(vec2(vP.z * 0.9 + 0.15, (lean * 9.0 - uDrift * 4.0) / 64.0)).r;    // (further back it parts into separate flames)
      float wide = 0.30 + 0.62 * smoothstep(0.30, 0.72, e.x) * smoothstep(0.0, 1.2, s) + (e.y - 0.5) * 0.35 - 0.42 * f * f;
      float d = (min(wide, 0.88 - abs(c)) - abs(x)) * 1.9 - (1.0 - smoothstep(0.25, 0.50, part + 0.55 * (1.0 - f))) * 1.1 - er;
      a = smoothstep(0.0, 0.4, d) * (1.0 - smoothstep(0.90, 1.0, abs(vP.x))) * smoothstep(0.0, 0.2, s) * step(f, 0.99);
      float in3 = burn(vec2(x * 0.26 + vP.z, (lean * 23.0 - uFlow * 7.0) / 64.0)).g;     // (hotter and cooler tongues inside it)
      T = clamp(d * 0.78 + (in3 - 0.5) * 0.9, 0.0, 1.0) * mix(1.12, 0.92, smoothstep(0.3, 5.0, s));
    } else {
    float d = (1.0 - abs(x)) * 1.25 + (n - 0.5) * 1.3 + (m - 0.5) * 0.6 - smoothstep(0.0, 7.0, s) * 0.75 - f * 0.5;
    a = smoothstep(0.0, 0.5, d) * (1.0 - smoothstep(0.55, 1.0, abs(x))) * (1.0 - smoothstep(0.7, 1.0, f)) * smoothstep(0.0, 0.35, s);
    T = clamp(d * 0.9, 0.0, 1.0) * mix(1.0, 0.55, smoothstep(0.3, 4.0, s));
    }
  } else if (kind < 2.5) {
    // a sheet: licks stand up out of the bed where the broad noise is high, torn by the fine one, with the bright
    // filaments of burning gas in them; near the tyre a tight hot stream, further back open flames with gaps between
    float s = vP.x, y = vP.y, f = vP.w, X = s - uFlow, open = smoothstep(0.4, 3.4, s);
    // (the tall shapes drift back slowly and the fine tearing races through them: at one speed the tongues went past a
    // place a dozen times a second, a flicker; tests/founder-fire.mjs reads the picture for it)
    float n = burn(vec2((s - uDrift) * 11.0 / 64.0 + vP.z, y * 0.24 - uRise * 12.0 / 64.0)).r;
    vec2 q = vec2(X * 31.0 / 64.0 + vP.z * 3.0 + (n - 0.5) * 0.45, y * 0.62 - uRise * 40.0 / 64.0);
    vec4 k = burn(q);
    #ifdef FINE
      float m = k.g, fil = burn(q * vec2(1.6, 1.25) + vec2(k.r * 0.25, -uRise * 16.0 / 64.0)).b;
    #else
      float m = k.g, fil = k.b;
    #endif
    float tip = mix(mix(0.62, 0.05, open), 1.0, smoothstep(0.32, 0.68, n)) * (1.0 - 0.3 * f);
    float d = tip - y + (m - 0.5) * (0.30 + 0.95 * y) - f * f * 0.4;
    // (Retro: a sheet's straight foot and top never show: it rises out of the bed along a torn line and ends below its top)
    d -= er + uRetro * (0.7 * (1.0 - smoothstep(0.0, 0.04 + 0.22 * m, y)) + 0.9 * smoothstep(0.62, 0.95, y));
    float hotf = smoothstep(0.34, 0.86, fil);
    a = smoothstep(0.0, 0.30, d) * mix(1.0, 0.26 + 0.74 * smoothstep(0.18, 0.58, fil + d * 0.45), open) * smoothstep(0.0, 0.5, s) * (1.0 - smoothstep(0.72, 1.0, f + (m - 0.5) * 0.25)) * (1.0 - smoothstep(0.80, 1.0, y));
    T = clamp(d * 1.35 * (1.0 - 0.45 * y), 0.0, 1.0) * mix(uRetro > 0.5 ? 0.62 : 0.26, 1.12, hotf) * mix(1.08, 0.86, open) * (1.0 - 0.3 * f);
    a *= mix(0.60, 0.95, clamp(T * 1.6, 0.0, 1.0));
    #ifndef FINE
      a *= mix(smoothstep(0.0, 0.07, y), 1.0, uRetro);                // (Low: its foot melts into the bed, which reaches under both sheets there: uWide)
    #endif
  } else if (kind < 3.5) {
    float x = vP.x, y = vP.y;
    float n = burn(vec2(x * 0.20 + vP.z, y * 0.33 - uRise * 26.0 / 64.0)).r;
    #ifdef FINE
      vec4 k = burn(vec2(x * 0.46 + vP.z * 1.7 + (n - 0.5) * 0.3, y * 0.7 - uRise * 60.0 / 64.0)); float m = k.g, fil = k.b;
    #else
      float m = n, fil = 0.55;
    #endif
    // (narrow at its foot, widest a fifth of the way up, and the foot itself soft: it stands in the ribbon, no edge of it on the road)
    float w = mix(0.86, 0.08, pow(y, 0.7)) * (0.55 + 0.45 * smoothstep(0.0, 0.24, y)), xs = x + (n - 0.5) * 1.15 * y;
    float d = (w - abs(xs)) / max(w, 0.2) - y * 0.42 + (m - 0.5) * (0.5 + 1.1 * y) - (1.0 - keep) * 1.1;
    // (Retro: the foot closes in a round drop and no side of the card is ever its edge)
    float foot = max(0.0, 1.0 - y / 0.26), box = smoothstep(0.62, 0.98, max(abs(x), y)); d -= er + uRetro * (foot * foot * 1.5 + box * 1.6);
    a = smoothstep(0.0, 0.5, d) * max(uRetro, smoothstep(0.03, 0.26, y)) * (1.0 - smoothstep(0.80, 1.0, max(abs(x), y))) * 0.85;
    T = clamp(d * 1.05 * (1.0 - 0.5 * y), 0.0, 1.0) * mix(0.35, 1.10, smoothstep(0.34, 0.86, fil)) * mix(1.0, 0.85, smoothstep(1.0, 5.0, vP.w));
  } else if (kind < 4.5) {
    // a jet: a hot inner cone with faint shock diamonds, a torn sheath round it
    float y = vP.y, n = burn(vec2(vP.x * 0.22 + vP.z, y * vP.w * 0.42 - uRise * 1.75)).r;
    float m = burn(vec2(vP.x * 0.5 - vP.z, y * vP.w * 0.95 - uRise * 2.5)).g;
    float x = abs(vP.x + (n - 0.5) * 1.1 * y) * 1.75;
    float d = 1.0 - x + (m - 0.5) * (0.25 + 1.5 * y) - y * y * 0.95 - er;
    a = smoothstep(0.0, 0.5, d) * (1.0 - smoothstep(0.7, 1.0, y)) * (1.0 - smoothstep(0.8, 1.0, abs(vP.x)));
    float inner = (1.0 - smoothstep(0.0, 0.55, x + y * 0.75)) * (0.84 + 0.16 * cos(y * vP.w * 26.0));
    T = clamp(d * 0.7 * (1.0 - 0.5 * y) + inner * 0.75, 0.0, 1.0);
  } else if (kind < 5.5) {
    // an arch's fire: tongues of different lengths running back off its edge into one another, torn toward their tips
    // (from the seat they pass half a metre away: finer, so they stay thin tongues and not one broad band)
    float y = vP.y, w = vP.w, near = vClip.y, fine = 1.0 + 3.3 * near;   // w: metres round the arch
    float n = burn(vec2(w * 0.55 * (1.0 + 2.4 * near) + vP.z, y * 0.34 * fine - uRise * 0.80)).r;
    // the driver's clear view: each tongue ends at its own place on the way to it, its heart furthest in and its flanks
    // before that, so it closes in a point (one line for all of them read as a picture cut off)
    float own = burn(vec2(w * 2.3 + vP.z * 5.0, uDrift * 1.0 / 64.0 + vP.z)).r, E = mix(1.04, 0.60, clamp((own - 0.24) / 0.60, 0.0, 1.0)) + 0.14 * (1.0 - smoothstep(0.42, 0.66, n));
    float hold = mix(1.0, smoothstep(E, E + 0.10, abs(vClip.x / vClip.z)), vQ.w);
    keep = mix(1.0, smoothstep(0.61, 0.65, abs(vClip.x / vClip.z)), vQ.w);
    vec4 k = burn(vec2(w * 1.25 * (1.0 + 2.0 * near) + vP.z * 3.0 + (n - 0.5) * 0.35, y * 0.62 * fine - uRise * 1.55));
    float tip = mix(0.18 - 0.14 * near, 1.0, smoothstep(0.34 + 0.06 * near, 0.66, n));
    float d = tip - y + (k.g - 0.5) * (0.25 + 0.95 * y) - (1.0 - hold) * 1.7 - near * 0.18 - er;
    float ends = smoothstep(0.0, 0.14, vP.x) * (1.0 - smoothstep(0.86, 1.0, vP.x));
    a = smoothstep(0.0, 0.36, d) * smoothstep(0.0, 0.05 + 0.10 * near, y + (n - 0.5) * 0.12 * near) * ends * (0.35 + 0.65 * smoothstep(0.18, 0.55, k.b + d * 0.4)) * 0.92;
    T = clamp(d * 1.25 * (1.0 - 0.4 * y), 0.0, 1.0) * mix(0.30, 1.10, smoothstep(0.34, 0.86, k.b)) * (0.6 + 0.4 * ends);
    a *= 1.0 - smoothstep(0.82, 1.0, y);
    // by day, from outside: a body to it where it leaves the arch, and a white-hot line along the arch's own edge
    float day = clamp((uOccl - 0.78) / 0.16, 0.0, 1.0) * (1.0 - near), root = (1.0 - smoothstep(0.12, 0.34, y + (n - 0.5) * 0.3)) * ends;
    a = max(a, root * mix(0.55, 0.98, day) * (1.0 - near) * (1.0 - uRetro) * smoothstep(0.0, 0.02, y));
    T = max(T, (1.0 - smoothstep(0.0, 0.07, y + (k.g - 0.42) * 0.22)) * ends * (1.0 - near) * mix(0.7, 1.0, day));
    T = max(T, root * day * (0.12 + 0.75 * smoothstep(0.30, 0.80, k.b)));
  } else if (kind < 6.5) {
    float r2 = vP.x * vP.x + vP.y * vP.y;
    a = uRetro > 0.5 ? step(r2, 0.75) : exp(-3.2 * r2) - 0.04;
    T = 0.62 + 0.38 * (1.0 - vP.w); gain *= 1.25;
    // (an ember stays an ember: gold even when the fire it came from burns blue, a little of the fire's own colour in it)
    a = max(a, 0.0);
  } else if (kind < 7.5) {
    float r2 = vP.x * vP.x + vP.y * vP.y;
    a = pow(max(0.0, 1.0 - r2), 2.4); T = 0.32; occl = 0.0; gain = uGlow * 0.42 * (1.0 + 0.6 * uBurst);
    if (uRetro > 0.5) a = floor(a * 3.0 + bayer4(gl_FragCoord.xy)) / 3.0 * 0.8;
  } else if (kind < 8.5) {
    // the light of the fire on the door tops and the bonnet's edges: soft patches moving back along them
    float n = burn(vec2(vP.y * 0.24 - uFlow * 6.0 / 64.0 + vP.z, vP.z * 1.7 + uRise * 6.0 / 64.0)).r;
    a = pow(max(0.0, 1.0 - vP.x * vP.x), 1.6) * smoothstep(0.0, 0.18, vP.y) * (1.0 - smoothstep(0.72, 1.0, vP.y)) * (0.35 + 0.9 * smoothstep(0.3, 0.75, n)) * vP.w;
    T = 0.45; occl = 0.0; gain = max(uGlow, 0.24) * 1.15; heat = 0.25;
    if (uRetro > 0.5) a = floor(a * 3.0 + bayer4(gl_FragCoord.xy)) / 3.0;
  } else {
    // the fire as the door mirror's glass shows it: the ribbon behind, running from the lower inner corner to the horizon
    float x = vP.x * 0.5 + 0.5, y = vP.y;                             // x 0 outboard .. 1 at the car's flank, y 0 the glass's foot
    float hz = 0.56, cx = mix(0.44, 0.80, clamp((hz - y) / hz, 0.03, 1.0));   // the horizon's height, and the ribbon's line on the road
    float n = burn(vec2((x - cx) * 0.55 + vP.z, y * 0.55 - uRise * 0.625)).r, m = burn(vec2((x - cx) * 1.3, y * 1.2 - uRise * 1.0) + n * 0.2).g;
    float body = 0.0;
    for (int i = 0; i < 3; i++) {
      float zi = 0.92 - 0.31 * float(i), yi = hz * (1.0 - zi), xi = mix(0.44, 0.80, zi), wi = 0.10 + 0.26 * zi;
      float hy = (y - yi) / (0.16 + 0.52 * zi);
      float d = 1.0 - abs(x - xi + (n - 0.5) * 0.22) / wi - max(hy, -hy * 3.0) + (m - 0.5) * 0.9;
      body = max(body, d);
    }
    a = smoothstep(0.0, 0.5, body) * smoothstep(0.0, 0.05, min(min(x, 1.0 - x), min(y, 1.0 - y))) * 0.92; T = clamp(body * 0.95, 0.0, 1.0); heat = 0.3;
    occl = max(occl, 0.75);
  }
  // (Retro's own flames have worn their shapes away by "on" already: er)
  a *= uRetro > 0.5 && kind > 0.5 && kind < 5.5 ? smoothstep(0.0, 0.08, on) * keep : on * keep;
  if (uRetro > 0.5 && occl > 0.0) { a = step(kind > 5.5 && kind < 6.5 ? 0.25 : 0.30, a); T = clamp(T * 1.12, 0.0, 1.0); occl = 1.0; }
  if (a < 0.004) discard;
  col = ramp(T, heat);
  if (kind > 5.5 && kind < 6.5) col = mix(col, vec3(2.4, 0.62, 0.05), 0.55);
  vec4 o = vec4(col * gain * uFlick * (1.0 + 0.3 * uBurst), 1.0);
  #ifdef TONE_MAPPING
    o.rgb = toneMapping(o.rgb);
  #endif
  o = linearToOutputTexel(o);
  gl_FragColor = vec4(o.rgb * a, a * occl);
}`;

// ------------------------------------------------------------------------------------------- the geometry
export type FireTier = 'low' | 'high';
// how much of each there is: rows of the ribbons' strips, sheets a side and their rows up, licks a side, segments of a
// jet, sheets an arch with their rows round it and back, embers
const TIER: Record<FireTier, { glow: number; bed: number; sheet: number; sheets: number; tall: number; licks: number; jet: number; arch: number; archRound: number; archLen: number; corner: number; embers: number }> = {
  low: { glow: 8, bed: 14, sheet: 20, sheets: 2, tall: 2, licks: 10, jet: 4, arch: 1, archRound: 5, archLen: 3, corner: 4, embers: 34 },
  high: { glow: 16, bed: 32, sheet: 48, sheets: 3, tall: 3, licks: 30, jet: 8, arch: 2, archRound: 10, archLen: 6, corner: 6, embers: 150 },
};
class Build {
  pos: number[] = []; A: number[] = []; B: number[] = []; idx: number[] = [];
  private n = 0;
  v(u: number, v: number, kind: number, a: number[], b: number[] = [0, 0, 0, 0]) { this.pos.push(u, v, kind); this.A.push(...a); this.B.push(...b); return this.n++; }
  // a strip `rows` long and `cols` across: at(u, v, i) files one vertex
  strip(rows: number, cols: number, u0: number, u1: number, at: (u: number, v: number) => void) {
    const o = this.n;
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) at(u0 + ((u1 - u0) * j) / cols, i / rows);
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const k = o + i * (cols + 1) + j; this.idx.push(k, k + 1, k + cols + 1, k + 1, k + cols + 2, k + cols + 1); }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('aA', new THREE.Float32BufferAttribute(this.A, 4)); g.setAttribute('aB', new THREE.Float32BufferAttribute(this.B, 4));
    g.setIndex(this.idx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    return g;
  }
}
function buildGeometry(tier: FireTier): THREE.BufferGeometry {
  const N = TIER[tier], g = new Build(), r = rng(4242), car = 'oc-hyper' as const, S = bodyFor(car), P = shapeFor(car);
  // (drawn in this order: the light on the road first, then the ribbons, the car's own flames, the embers last)
  g.strip(N.glow, 2, -1, 1, (u, v) => g.v(u, v, K.glow, [0, 0, 0.2, 0]));
  // halos: the rear tyres, the exhaust, the front arches
  for (const [x, y, z, rad, k] of [[-0.86, 0.3, 2.35, 0.95, 0.85], [0.86, 0.3, 2.35, 0.95, 0.85], [0, 0.45, 2.75, 1.0, 1], [-1.02, 0.42, -0.75, 0.5, 0.45], [1.02, 0.42, -0.75, 0.5, 0.45]]) {
    g.strip(1, 1, -1, 1, (u, v) => g.v(u, v, K.halo, [0, k, 0, rad], [x, y, z, 0]));
  }
  for (const side of [-1, 1]) g.strip(N.bed, 2, -1, 1, (u, v) => g.v(u, v, K.bed, [side, 0, side * 0.17 + 0.4, 0]));
  for (const side of [-1, 1]) for (let k = 0; k < N.sheets; k++) {
    const lean = N.sheets === 1 ? 0 : (k / (N.sheets - 1)) * 2 - 1, seed = r();
    g.strip(N.sheet, N.tall, 0, 1, (u, v) => g.v(u, v, K.sheet, [side, 0, seed, lean]));
  }
  for (let k = 0; k < N.licks; k++) for (const side of [-1, 1]) {
    const phase = (k + 0.5 * (side > 0 ? 1 : 0)) / N.licks, seed = r() * 90;
    g.strip(2, 1, -1, 1, (u, v) => g.v(u, v, K.lick, [side, phase, seed, 1]));
  }
  // the three square outlets side by side on the centre line (car-body 'centre')
  for (const x of [-0.125, 0, 0.125]) { const seed = r(); g.strip(N.jet, 1, -1, 1, (u, v) => g.v(u, v, K.jet, [0, 0, seed, 0], [x, 0.452, P.ZR + 0.015, x ? 0.86 : 1])); }
  // the wheel arches: sheets rooted round each arch's trailing edge, from behind the tyre up toward its crown, lying
  // just off the body's own flank as they run back (High adds a second that stands off it, so the fire has a depth
  // from behind). size (aA.w): how far the tip stands off, m; aB.w: metres round the arch
  const flank = (z: number, y: number) => { const Ws = S.body.halfWidth(z), sh = S.body.shoulder(z); return y > sh.Ys ? Math.min(Ws, sh.Ws) - (y - sh.Ys) * 0.7 : Ws; };
  for (const A of S.ARCHES) for (const side of [-1, 1]) for (let k = 0; k < N.arch; k++) {
    const front = A.z < 0, a0 = -0.62, a1 = front ? 1.02 : 1.10, R = A.R + 0.01 + 0.03 * k, seed = r();
    g.strip(N.archLen, N.archRound, 0, 1, (u, v) => {
      const ang = lerp(a0, a1, u), len = (front ? 1.05 : 1.30) * lerp(0.8, 1.0, Math.sin(Math.PI * clamp(u * 0.8 + 0.2, 0, 1))) * (k ? 0.85 : 1);
      const z = A.z + Math.cos(ang) * R + v * len, y = Math.max(0.06, A.yc + Math.sin(ang) * R) + v * len * lerp(0.03, front ? 0.17 : 0.13, u);
      const x = (z > P.ZR ? S.body.halfWidth(P.ZR) - (z - P.ZR) * 0.14 : flank(z, y)) + 0.012 + 0.012 * v;
      g.v(u, v, K.tongue, [side, front ? 0.92 : 1, seed, tier === 'low' ? 0.15 : k ? 0.30 : 0.12], [side * x, y, z, ang * A.R]);
    });
  }
  // and over each front fender's shoulder, past the screen's lower corner and back along the side glass (the two the
  // driver sees)
  for (const side of [-1, 1]) for (let k = 0; k < (tier === 'low' ? 1 : 2); k++) {
    const seed = r();
    g.strip(N.archLen + 2, 2, 0, 1, (u, v) => {
      const z = -1.14 + k * 0.10 + v * (1.25 - k * 0.15), w = lerp(0.80, 0.99, u), x = w - 0.05 * v;
      const y = Math.max(S.body.top(z, x), 0.62) + lerp(0.006, 0.12 + 0.10 * (1 - u) + 0.05 * k, Math.pow(v, 0.7));
      g.v(u, v, K.tongue, [side, 0.9, seed, 0.03], [side * x, y, z, w * 1.6]);
    });
  }
  // the seat's corner tongues: over the crown of each front arch, from its front back to the screen's lower corner
  for (const side of [-1, 1]) for (let k = 0; k < N.corner; k++) {
    const t = k / (N.corner - 1), z = lerp(-1.80, -1.12, t), x = lerp(0.84, 0.70, t) + (r() - 0.5) * 0.05, h = 0.17 + 0.11 * r(), seed = r();
    g.strip(3, 1, -1, 1, (u, v) => g.v(u, v, K.corner, [side, 0.95, seed, h], [side * x, S.body.top(z, x), z, 0]));
  }
  // the seat's light: along each door's top (the foot of the side glass) and each front fender's crest
  const pt = new THREE.Vector3();
  for (const side of [-1, 1] as const) {
    g.strip(6, 2, -1, 1, (u, v) => { S.sgPoint(lerp(0.02, 0.9, v), 0, side, pt); g.v(u, v, K.sheen, [side, 1, 0.3 + side * 0.2, 0], [pt.x - side * 0.004 + side * u * 0.055, pt.y - 0.012 - (u > 0 ? 0 : 0.01), pt.z, 0.8]); });
    g.strip(6, 2, -1, 1, (u, v) => { const z = lerp(-1.95, -1.12, v), x = 0.74 + u * 0.13; g.v(u, v, K.sheen, [side, 1, 0.6 + side * 0.23, 0], [side * x, S.body.top(z, x) + 0.006, z, 0.65]); });
    // the mirror's glass, a hair proud of it (the live one is drawn by its own camera and needs none: aim)
    const { p, q } = S.mirrorGlassPlacement(side, 0.0085), [gw, gh] = S.MIRROR.glass;
    g.strip(1, 1, -1, 1, (u, v) => { pt.set(u * 0.47 * gw, (v - 0.5) * 0.94 * gh, 0).applyQuaternion(q).add(p); g.v(-side * u, v, K.glass, [side, side < 0 ? 1 : 2, 0.37 + side * 0.1, 0], [pt.x, pt.y, pt.z, 0]); });
  }
  for (let k = 0; k < N.embers; k++) { const s = r(), ph = (k + r()) / N.embers, sz = 0.007 + 0.011 * r(); g.strip(1, 1, -1, 1, (u, v) => g.v(u, v, K.ember, [k % 2 ? 1 : -1, ph, s, sz])); }
  return g.geometry();
}
const geoCache: Partial<Record<FireTier, THREE.BufferGeometry>> = {};
/** the fire's triangles at a tier (the tests and the budget) */
export const fireTriangles = (tier: FireTier) => (geoCache[tier] ??= buildGeometry(tier)).index!.count / 3;

// what the fire reads of the car each physics step (CarPhysics has all of it)
export interface FirePhysics { x: number; y: number; z: number; psi: number; vx: number; altitude: number; airborne: boolean; throttleOut: number; ay: number }
/** where the car is drawn this frame (PlayerCar): the root's place, the sprung body */
export interface FireCar { root: THREE.Object3D; body: THREE.Object3D }

export class FounderFire {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** burning now (tests): the clock below */
  lit = false;
  /** 0 out .. 1 whole: rises in a tenth of a second as it lights, falls over FIRE.out */
  level = 0;
  /** how many times it has lit this session (the sound's whoosh, the tests) */
  lightings = 0;
  /** 0 orange .. 1 magenta .. 2 ice, eased; and how far it has grown, 0 at 150 mph .. 1 at 260 */
  heat = 0; grow = 0;
  /** (tests) frames it was updated for: none under 145 mph */
  updates = 0;
  /** the fire's colour now (its body, scene light), for the wheel's emblem */
  readonly color = new THREE.Vector3();
  readonly colorTail = new THREE.Vector3();
  reduced = false;
  private U: Record<string, THREE.IUniform>;
  private burstT = 9;
  private dist = 0; private lastStep = 0;
  // the rear axle's path: x, z, the road's y, the heading, the distance driven there, whether the tyres were on the road
  private rx = new Float64Array(RN); private rz = new Float64Array(RN); private ry = new Float64Array(RN); private rh = new Float64Array(RN); private rs = new Float64Array(RN); private rg = new Uint8Array(RN);
  private head = 0; private count = 0;
  private flow = 0; private drift = 0; private rise = 0; private phase = 0; private phaseE = 0; private clock = 0;
  private throttle = 0; private mph = 0; private seat = 0; private lx = 0; private lz = 0;
  private readonly axle: number; private hot = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]; private cool = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  private readonly buf = new THREE.Vector3();

  constructor(readonly tier: FireTier) {
    const P = shapeFor('oc-hyper');
    this.axle = P.axle.zR;
    const f = (value: number) => ({ value });
    this.U = {
      uPath: { value: Array.from({ length: PN }, () => new THREE.Vector4()) },
      uStep: f(1), uLen: f(12), uHigh: f(0.5), uFlow: f(0), uDrift: f(0), uRise: f(0), uPhase: f(0), uPhaseE: f(0), uClock: f(0), uLevel: f(0), uBurst: f(0), uTrack: f(P.axle.trackR), uJet: f(0.8), uLean: f(1), uGlowLen: f(6),
      uSeat: f(0), uInside: f(0), uGlass: { value: new THREE.Vector2(1, 1) }, uEmber: f(1), uCar: { value: new THREE.Matrix4() }, uBody: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3(1e9, 0, 0) },
      uNoise: { value: fireNoise() }, uHot: { value: this.hot }, uCool: { value: this.cool }, uGain: f(1), uOccl: f(0.5), uGlow: f(0.4), uRetro: f(0), uWide: f(1), uFlick: f(1),
    };
    const mat = new THREE.ShaderMaterial({
      name: 'founder-fire', vertexShader: VERT, fragmentShader: FRAG, uniforms: this.U, defines: tier === 'high' ? { FINE: '' } : {},
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, fog: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(geoCache[tier] ??= buildGeometry(tier), mat);
    this.mesh.name = 'founder-fire'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.visible = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.layers.enable(MIRROR_LAYER);         // (Anaheim's wet streets show it: Mirror.ts)
  }

  /** one physics step: the clock, and the path while it burns. Under FIRE.off and out, one comparison */
  step(p: FirePhysics, dt: number) {
    const mph = Math.abs(p.vx) * MPH;
    if (!this.lit && this.level <= 0 && mph < FIRE.on) return;
    this.mph = mph;
    if (!this.lit && mph >= FIRE.on) {
      // (relit while it was still dying down: it grows back from where it is, no second burst)
      if (this.level <= 0) { this.burstT = 0; this.count = 0; this.dist = 0; this.heat = heatAt(mph); this.grow = 0; this.lightings++; }
      this.lit = true;
    } else if (this.lit && mph < FIRE.off) this.lit = false;
    this.level = this.lit ? Math.min(1, this.level + dt / 0.12) : Math.max(0, this.level - dt / FIRE.out);
    this.burstT += dt;
    this.throttle = damp(this.throttle, p.throttleOut, 9, dt);
    this.grow = damp(this.grow, smoothstep(FIRE.on, FIRE.full, mph), 3, dt); this.heat = damp(this.heat, heatAt(mph), 3.2, dt);
    // the rear axle on the road, this step
    const s = Math.sin(p.psi), c = Math.cos(p.psi), x = p.x - s * this.axle, z = p.z - c * this.axle, y = p.y - p.altitude;
    const k = this.head;
    const d = this.count ? Math.hypot(x - this.lx, z - this.lz) : 0;
    if (d > 8) { this.clear(); return; }                              // (moved, not driven: a reset, a new road)
    this.lx = x; this.lz = z; this.lastStep = d; this.dist += d;
    if (this.count && this.dist - this.rs[k] < NEAR_STEP) return;
    const n = this.count ? (k + 1) % RN : k;
    this.rx[n] = x; this.rz[n] = z; this.ry[n] = y; this.rs[n] = this.dist; this.rg[n] = p.airborne ? 0 : 1;
    let h = p.psi; if (this.count) { const q = this.rh[k]; h = q + Math.atan2(Math.sin(p.psi - q), Math.cos(p.psi - q)); }
    this.rh[n] = h; this.head = n; this.count = Math.min(RN, this.count + 1);
  }

  /** in the warm-up's unseen frames (on), and away again: every flame is off the screen at level 0, and its program is finished there
   *  and not as it first lights */
  warm(on: boolean) { if (!this.burning) this.mesh.visible = on; }
  /** alight or still dying down */
  get burning() { return this.level > 0; }
  /** the same fire on another tier's mesh (Graphics changed mid-drive): it burns on where the old one was */
  carryOn(o: FounderFire) {
    this.lit = o.lit; this.level = o.level; this.lightings = o.lightings; this.heat = o.heat; this.grow = o.grow; this.burstT = o.burstT; this.dist = o.dist; this.lastStep = o.lastStep;
    this.rx.set(o.rx); this.rz.set(o.rz); this.ry.set(o.ry); this.rh.set(o.rh); this.rs.set(o.rs); this.rg.set(o.rg); this.head = o.head; this.count = o.count; this.lx = o.lx; this.lz = o.lz;
    this.flow = o.flow; this.drift = o.drift; this.rise = o.rise; this.phase = o.phase; this.phaseE = o.phaseE; this.clock = o.clock; this.throttle = o.throttle; this.mph = o.mph;
  }
  /** a reset, a new road, the menu: out at once, its path forgotten */
  clear() { this.lit = false; this.level = 0; this.count = 0; this.dist = 0; this.burstT = 9; this.mesh.visible = false; this.U.uLevel.value = 0; }

  /** one drawn frame. dt 0: paused (the fire holds still). alpha: how far between the last two steps the car is drawn */
  update(dt: number, alpha: number, p: FirePhysics, car: FireCar, daylight: number, retro: boolean) {
    if (this.level <= 0) { if (this.mesh.visible) { this.mesh.visible = false; this.U.uLevel.value = 0; } return; }
    this.updates++;
    const U = this.U, k = (v: string, x: number) => { U[v].value = x; }, soft = this.reduced;
    const g = this.grow, burst = soft ? 0 : clamp(1 - this.burstT / FIRE.burst, 0, 1), b2 = burst * burst * (3 - 2 * burst);
    // the ribbon: as long as the speed asks for, never longer than what has been driven since it lit
    const full = lerp(FIRE.length[0], FIRE.length[1], smoothstep(FIRE.on, 250, this.mph)) * (soft ? 0.5 : 1);
    const lit = Math.max(0.4, this.dist - (1 - alpha) * this.lastStep), L = Math.min(full, lit);
    const reach = L * 1.2, step = reach / (PN - 1);
    // the clocks (metres and turns, each wrapped where the noise repeats)
    this.flow = (this.flow + dt * (soft ? 2.2 : lerp(9.5, 17, g))) % 64;
    this.drift = (this.drift + dt * (soft ? 1.2 : lerp(3.4, 4.2, g))) % 64;
    this.rise = (this.rise + dt * (soft ? 0.35 : lerp(1.15, 1.7, g))) % 64;
    this.phase = (this.phase + dt * (soft ? 1.5 : lerp(4.5, 7.5, g)) / Math.max(6, L)) % 4096;
    this.phaseE = (this.phaseE + dt * (lerp(11, 22, g)) / Math.max(8, L * 1.2)) % 4096;
    this.clock = (this.clock + dt * (soft ? 0.25 : 1)) % (Math.PI * 200);
    // the path, from the axle as it is drawn back along where it went
    const r = car.root, psi = r.rotation.y - Math.PI, path = U.uPath.value as THREE.Vector4[];
    const hx = r.position.x - Math.sin(psi) * this.axle, hz = r.position.z - Math.cos(psi) * this.axle, hy = r.position.y - p.altitude;
    // (A: the nearer of the two points a place lies between, B the farther: from the axle as drawn, then the points kept)
    const sH = this.dist - (1 - alpha) * this.lastStep, h0 = this.count ? this.rh[this.head] : psi;
    let ax = hx + ORIGIN.x, az = hz + ORIGIN.z, ay = hy, ah = h0 + Math.atan2(Math.sin(psi - h0), Math.cos(psi - h0)), as = sH, ag = p.airborne ? 0 : 1;
    const turn = Math.round(ah / (Math.PI * 2)) * Math.PI * 2;        // (one turn taken off every heading, so no two neighbours blend across it)
    let j = this.head, left = this.count;
    for (let i = 0; i < PN; i++) {
      const t = sH - i * step;
      while (left > 0 && this.rs[j] >= t) {
        if (this.rs[j] <= as) { ax = this.rx[j]; az = this.rz[j]; ay = this.ry[j]; ah = this.rh[j]; as = this.rs[j]; ag = this.rg[j]; }
        j = (j - 1 + RN) % RN; left--;
      }
      let x: number, z: number, y = ay, h = ah, on = ag;
      if (left > 0) {
        const w = clamp((as - t) / Math.max(1e-6, as - this.rs[j]), 0, 1);
        x = lerp(ax, this.rx[j], w); z = lerp(az, this.rz[j], w); y = lerp(ay, this.ry[j], w); h = lerp(ah, this.rh[j], w); on = Math.min(ag, this.rg[j]);
      } else { x = ax - Math.sin(ah) * (as - t); z = az - Math.cos(ah) * (as - t); }     // (past the oldest point: straight on back)
      path[i].set(x - ORIGIN.x, y, z - ORIGIN.z, h - turn + (on ? 0 : 100));
    }
    colorAt(this.hot, this.heat); colorAt(this.cool, Math.max(0, this.heat - 0.72));
    this.color.copy(this.hot[1]).lerp(this.hot[2], 0.18); this.colorTail.copy(this.cool[1]);
    const night = 1 - clamp(daylight, 0, 1), th = this.throttle, t = this.clock;
    k('uStep', step); k('uLen', L); k('uHigh', lerp(0.52, 0.86, g) * (1 + 0.55 * b2) * (0.45 + 0.55 * this.level) * (soft ? 0.7 : 1));
    k('uFlow', this.flow); k('uDrift', this.drift); k('uRise', this.rise); k('uPhase', this.phase); k('uPhaseE', this.phaseE); k('uClock', t);
    k('uLevel', this.level * this.level * (3 - 2 * this.level)); k('uBurst', b2);
    k('uJet', (0.42 + 0.95 * th) * lerp(0.85, 1.35, g) * (1 + 0.5 * b2) * (soft ? 1 : 1 + 0.07 * Math.sin(t * 12.6)));
    k('uLean', lerp(0.9, 1.7, g)); k('uGlowLen', Math.min(4 + 7 * g, Math.max(2.5, reach * 0.8))); k('uEmber', soft ? 0 : 1);
    // (a slow, shallow breath, never a strobe: under three swings a second and within a tenth from brightest to dimmest)
    k('uFlick', soft ? 1 : 1 + 0.027 * Math.sin(t * 7.9) + 0.021 * Math.sin(t * 12.3 + 1.7));
    // (the light it throws is less as it goes to magenta and blue: at one strength those filled the road and the air
    // between the ribbons with flat colour)
    k('uGain', lerp(1.12, 0.92, night)); k('uOccl', lerp(0.94, 0.78, night)); k('uGlow', lerp(0.15, 0.40, night) * lerp(1, 0.55, clamp(this.heat, 0, 1))); k('uRetro', retro ? 1 : 0); k('uWide', retro ? 1.9 : this.tier === 'low' ? 1.4 : 1);
    car.root.updateMatrixWorld(true);
    (U.uCar.value as THREE.Matrix4).copy(car.root.matrixWorld); (U.uBody.value as THREE.Matrix4).copy(car.body.matrixWorld);
    this.mesh.visible = true;
  }

  /** just before the frame's own view is drawn. seat: from the driver's seat, looking ahead (0 as the look turns away);
   *  live: that mirror's glass has a live picture (it needs no fire painted on it); inside: from the seat, any look but back */
  aim(eye: THREE.Vector3, seat: number, liveLeft = false, inside = seat > 0) {
    if (!this.mesh.visible) return;
    this.U.uSeat.value = this.seat = clamp(seat, 0, 1); this.U.uInside.value = inside ? 1 : 0;
    (this.U.uGlass.value as THREE.Vector2).set(liveLeft ? 0 : 1, 1);
    (this.U.uEye.value as THREE.Vector3).copy(inside ? eye : this.buf.set(1e9, 0, 0));
  }
  /** (tests) what it is doing now */
  get state() {
    return { lit: this.lit, level: +this.level.toFixed(4), visible: this.mesh.visible, heat: +this.heat.toFixed(3), grow: +this.grow.toFixed(3), length: +(this.U.uLen.value as number).toFixed(2), high: +(this.U.uHigh.value as number).toFixed(3),
      lightings: this.lightings, updates: this.updates, tier: this.tier, tris: this.mesh.geometry.index!.count / 3, points: this.count, seat: this.seat, burst: +(this.U.uBurst.value as number).toFixed(3), color: this.color.toArray().map((v) => +v.toFixed(3)) };
  }
  /** off the car: its material goes (the geometry and the noise are kept, one of each, for the next time) */
  dispose() { this.mesh.removeFromParent(); this.mesh.material.dispose(); this.mesh.geometry.dispose(); noiseTex?.dispose(); this.clear(); }
}
