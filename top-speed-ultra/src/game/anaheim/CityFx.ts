// Anaheim neon pass 2: the city's moving light, and its five set pieces (owner, 2026-12-20;
// owner-refs/briefs/anaheim-neon-pass2-2026-12-20.md). ONE mesh, one draw call, light only (additive, no collider,
// nothing on the paved ground): every piece is built once into one geometry and moved by the vertex shader.
//   ribbons   hoops of light over Katella (the ribbon mile, a pulse running down the street), the arches at the two
//             ends of the Lincoln canyon (Puerta Anaheim), the halo over the ballpark
//   holograms La Golondrina (a swallow, ninety metres across, circling the Harbor and Katella plaza with three
//             smaller ones behind her) and one over the Lincoln canyon
//   beams     searchlights from the ballpark's rim and from the tallest towers' roofs
// It is drawn into the wet street's mirror too (Mirror.ts). Reduced motion (and the governor's first step) holds the
// clock: everything stands still and steady.
import * as THREE from 'three';
import type { StreetGraph } from './StreetGraph';
import { CITY_HAZE, SkyLook, TOWERS } from './Skyline';
import { BOWL } from './TowerPlan';

// where each set piece is (the district's frame, m): the proof frames and the tests read this
export const SET_PIECES: { id:string; name:string; x:number; z:number }[] = [
  { id: 'A', name: 'Puerta Anaheim (the arches on Lincoln)', x: -7430, z: -12983 },
  { id: 'B', name: 'the Lincoln tower canyon', x: -7755, z: -12911 },
  { id: 'C', name: 'La Golondrina over Harbor and Katella', x: -7890.6, z: -9205.3 },
  { id: 'D', name: 'the Katella ribbon mile', x: -7200, z: -9215 },
  { id: 'E', name: 'the ballpark halo', x: BOWL.x, z: BOWL.z },
];
const PLAZA = SET_PIECES[2];
export const GATES = [-8000, -7430];                           // Puerta Anaheim: where the arches cross Lincoln (x)
// Where a street crosses a given x: the middle of its carriageways, the direction ACROSS it (unit) and half its paved
// width with the walks (m).
export function crossing(g:StreetGraph, name:RegExp, X:number) {
  const hit:number[][] = [];
  for (const l of g.links) {
    if (!name.test(l.label) || l.departure || l.arrival) continue;
    const d = l.data;
    for (let i = 2; i + 3 < d.length; i += 2) {
      const ax = d[i] / 10, az = d[i + 1] / 10, bx = d[i + 2] / 10, bz = d[i + 3] / 10;
      if (ax === bx || (ax - X) * (bx - X) > 0) continue;
      const t = (X - ax) / (bx - ax), len = Math.hypot(bx - ax, bz - az), sg = bx > ax ? 1 : -1;
      hit.push([az + (bz - az) * t, sg * (bx - ax) / len, sg * (bz - az) / len, l.width]);
    }
  }
  if (!hit.length) return null;
  const zs = hit.map(h => h[0]), z0 = Math.min(...zs), z1 = Math.max(...zs);
  if (z1 - z0 > 60) return null;
  const [, dx, dz, w] = hit[0];
  return { z: (z0 + z1) / 2, ax: -dz, az: dx, half: (z1 - z0) / 2 + w + 4 };
}
export const RIBBON = { x0: -8700, x1: -5700, step: 34 };   // Katella's hoops: from west of Harbor to State College

const CYAN = [0.05, 0.9, 1.0], MAGENTA = [1.0, 0.17, 0.84], AMBER = [1.0, 0.62, 0.18], VIOLET = [0.6, 0.3, 1.0];

interface Out { pos:number[]; fx:number[]; col:number[]; anchor:number[]; bary:number[] }

// A ribbon of light along a polyline: `width` across, lying in the plane of the curve when `flat` (seen face on from
// along the street) or standing on it (the halo's band).
function ribbon(o:Out, pts:number[][], width:number, col:number[], phase:number, rate:number, stand = false) {
  let run = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const side = (p:number[], q:number[]) => {
      if (stand) return [0, width / 2, 0];
      // across the ribbon: in the curve's plane, at right angles to it (the curve's plane holds the vertical)
      const t = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], h = Math.hypot(t[0], t[2]) || 1e-6, l = Math.hypot(t[0], t[1], t[2]) || 1e-6;
      return [-t[1] * t[0] / h / l * width / 2, h / l * width / 2, -t[1] * t[2] / h / l * width / 2];
    };
    const sa = side(pts[Math.max(0, i - 1)], b), sb = side(a, pts[Math.min(pts.length - 1, i + 2)]);
    const u0 = run, u1 = run + len;
    const v = [[a, sa, -1, u0], [b, sb, -1, u1], [b, sb, 1, u1], [a, sa, -1, u0], [b, sb, 1, u1], [a, sa, 1, u0]] as [number[], number[], number, number][];
    for (const [p, s, w, u] of v) {
      o.pos.push(p[0] + s[0] * w, p[1] + s[1] * w, p[2] + s[2] * w);
      o.fx.push(0, u, w, phase); o.col.push(...col); o.anchor.push(0, 0, 0, rate); o.bary.push(0, 0, 0);
    }
    run = u1;
  }
}
const arc = (cx:number, cz:number, ax:number, az:number, half:number, rise:number, y0:number, n = 20) =>
  Array.from({ length: n + 1 }, (_, i) => { const t = i / n * Math.PI; return [cx + ax * Math.cos(t) * half, y0 + Math.sin(t) * rise, cz + az * Math.cos(t) * half]; });

// The swallow, seen from below: a body, two swept wings and the forked tail, in a plane (x across, z along; span 1).
// fx.z is how far out along the wing a vertex is (the flap), bary draws the triangles' own lines of light.
function swallow(o:Out, cx:number, cy:number, cz:number, span:number, orbit:number, phase:number, col:number[]) {
  const T:[number[], number[], number[]][] = [];
  const body = [[0, 0.30], [0.036, 0.11], [0.027, -0.12], [0, -0.17], [-0.027, -0.12], [-0.036, 0.11]];
  for (let i = 1; i + 1 < body.length; i++) T.push([body[0], body[i], body[i + 1]]);
  T.push([[0.012, 0.3], [-0.012, 0.3], [0, 0.345]]);
  for (const s of [-1, 1]) {
    const rf = [s * 0.034, 0.125], rb = [s * 0.028, -0.03], ef = [s * 0.2, 0.135], eb = [s * 0.19, 0.0], mf = [s * 0.36, 0.02], mb = [s * 0.33, -0.075], tip = [s * 0.5, -0.2];
    T.push([rf, ef, rb], [rb, ef, eb], [ef, mf, eb], [eb, mf, mb], [mf, tip, mb]);
    T.push([[s * 0.026, -0.11], [0, -0.165], [s * 0.115, -0.46]]);
    T.push([[s * 0.026, -0.11], [s * 0.115, -0.46], [s * 0.06, -0.14]]);
  }
  for (const t of T) t.forEach((p, k) => {
    o.pos.push(p[0] * span, 0, p[1] * span);
    o.fx.push(1, p[1], Math.abs(p[0]) * 2, phase); o.col.push(...col); o.anchor.push(cx, cy, cz, orbit);
    o.bary.push(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0);
  });
}
// A searchlight: a quad from its foot, turned to the camera by the shader, swaying about the vertical.
function beam(o:Out, x:number, y:number, z:number, len:number, phase:number, col:number[]) {
  for (const [u, w] of [[0, -1], [1, -1], [1, 1], [0, -1], [1, 1], [0, 1]]) {
    o.pos.push(0, 0, 0); o.fx.push(2, u, w, phase); o.col.push(...col); o.anchor.push(x, y, z, len); o.bary.push(0, 0, 0);
  }
}

/** every piece's foot on the ground (none: the arches and hoops spring from the air above the walk) and its span, for the tests */
export function pieceSpans(g:StreetGraph) { return build(g, true).spans; }

function build(g:StreetGraph, dry = false) {
  const o:Out = { pos: [], fx: [], col: [], anchor: [], bary: [] };
  const spans:{ piece:string; x:number; z:number; clear:number }[] = [];
  // D. the ribbon mile: a hoop over Katella every RIBBON.step metres, alternately cyan and magenta, one pulse
  // running the length of the street. A hoop clears the road by 7 m at the kerb and 13 m at the crown.
  const hoops:number[][] = [];
  for (let x = Math.ceil(RIBBON.x0 / RIBBON.step) * RIBBON.step; x <= RIBBON.x1; x += RIBBON.step) {
    const c = crossing(g, /Katella Avenue/, x);
    if (c) hoops.push([x, c.z, c.ax, c.az, Math.round(x / RIBBON.step), c.half]);
  }
  for (const [x, z, ax, az, k, w] of hoops) {
    const half = w + 7;
    spans.push({ piece: 'D', x, z, clear: 7 });
    if (!dry) {
      ribbon(o, arc(x, z, ax, az, half, 10, 7, 22), 1.1, k % 2 ? MAGENTA : CYAN, k * 0.11, 1);
      ribbon(o, arc(x, z, ax, az, half + 2.4, 11.5, 7.6, 22), 0.45, k % 2 ? CYAN : VIOLET, k * 0.11 + 0.5, 1);
      if (k % 3 === 0) ribbon(o, arc(x, z, ax, az, half + 5, 14, 8.5, 22), 0.6, AMBER, k * 0.11 + 0.3, 1);
    }
  }
  // A. Puerta Anaheim: three nested arches at each end of the Lincoln canyon
  for (const x of GATES) {
    const c = crossing(g, /Lincoln Avenue/, x);
    if (!c) continue;
    for (let i = 0; i < 3; i++) {
      spans.push({ piece: 'A', x, z: c.z, clear: 9 });
      if (!dry) ribbon(o, arc(x - c.az * (i - 1) * 6, c.z + c.ax * (i - 1) * 6, c.ax, c.az, c.half + 8 + i * 5, 15 + i * 6, 9, 28), 0.9 - i * 0.15, [CYAN, MAGENTA, AMBER][i], i * 0.2, 0.35);
    }
  }
  if (!dry) {
    // E. the ballpark: a halo of light over the bowl (two bands, counter-running chases) and six searchlights
    const ring = (r:number, y:number, n = 72) => Array.from({ length: n + 1 }, (_, i) => [BOWL.x + Math.cos(i / n * 6.2831853) * r, y, BOWL.z + Math.sin(i / n * 6.2831853) * r]);
    ribbon(o, ring(150, 64), 3.2, AMBER, 0, 2, true);
    ribbon(o, ring(158, 71), 1.4, CYAN, 0.5, -2, true);
    ribbon(o, ring(142, 58), 1.0, MAGENTA, 0.25, 3, true);
    for (let i = 0; i < 6; i++) beam(o, BOWL.x + Math.cos(i * 1.047) * 165, 30, BOWL.z + Math.sin(i * 1.047) * 165, 520, i * 0.37, i % 2 ? [0.7, 0.85, 1.0] : [1.0, 0.85, 0.6]);
    // the tallest towers' searchlights
    const tall = [...TOWERS].sort((a, b) => b[6] - a[6]).slice(0, 14);
    tall.forEach((t, i) => beam(o, t[0] / 10, t[5] / 10 + t[6], t[1] / 10, 420, 1.3 + i * 0.71, [CYAN, MAGENTA, [0.8, 0.9, 1.0]][i % 3]));
    // C. La Golondrina and her three, over the plaza; B. one more over the canyon
    swallow(o, PLAZA.x, 82, PLAZA.z, 110, 60, 0, CYAN);
    swallow(o, PLAZA.x, 62, PLAZA.z, 38, 104, 2.2, MAGENTA);
    swallow(o, PLAZA.x, 104, PLAZA.z, 32, 120, 3.6, VIOLET);
    swallow(o, PLAZA.x, 54, PLAZA.z, 26, 132, 5.1, AMBER);
    swallow(o, SET_PIECES[1].x, 95, SET_PIECES[1].z, 80, 70, 1.1, MAGENTA);
    // and a ring of light round the plaza's sky, under her
    const pr = (r:number, y:number) => Array.from({ length: 49 }, (_, i) => [PLAZA.x + Math.cos(i / 48 * 6.2831853) * r, y, PLAZA.z + Math.sin(i / 48 * 6.2831853) * r]);
    ribbon(o, pr(46, 30), 5, MAGENTA, 0.1, 2, true);
    ribbon(o, pr(52, 38), 2.4, CYAN, 0.6, -3, true);
    ribbon(o, pr(40, 23), 1.6, AMBER, 0.3, 3, true);
  }
  return { o, spans };
}

const VERT = /* glsl */ `
  attribute vec4 fx;       // kind (0 ribbon, 1 hologram, 2 beam), u, v, phase
  attribute vec3 fxCol;
  attribute vec4 fxAnchor; // hologram: its orbit's centre and radius; beam: its foot and length; ribbon: w is the chase's rate
  attribute vec3 fxB;
  uniform vec3 uCam;
  uniform float uClock, uMotion;
  varying vec4 vFx; varying vec3 vCol, vLocal, vB; varying float vRate;
  #include <clipping_planes_pars_vertex>
  void main() {
    float t = uClock * uMotion;
    vec3 p = position;
    if (fx.x > 1.5) {
      // a searchlight: sways about the vertical, widens up its length, faces the camera
      float a = 0.42 * sin(t * 0.21 + fx.w * 5.), b = fx.w * 9. + 0.13 * t;
      vec3 dir = normalize(vec3(sin(a) * cos(b), cos(a), sin(a) * sin(b)));
      vec3 at = fxAnchor.xyz + dir * fxAnchor.w * fx.y;
      vec3 side = normalize(cross(dir, uCam - at));
      p = at + side * fx.z * mix(3., 22., fx.y);
    } else if (fx.x > 0.5) {
      // a hologram bird: it flaps, banks and circles its anchor
      float ang = fx.w - t * 0.11, flap = sin(t * 1.5 + fx.w * 3.);
      p.y += flap * fx.z * fx.z * abs(p.x) * 0.55 - 0.08 * abs(p.x);
      float bank = 1.0;
      p = vec3(p.x * cos(bank) - p.y * sin(bank), p.x * sin(bank) + p.y * cos(bank), p.z);
      float c = cos(ang), s = sin(ang);
      // nose along the tangent of the circle, the inside wing down
      vec3 q = vec3(p.x + fxAnchor.w, p.y, p.z);
      p = vec3(q.x * c + q.z * s, q.y + 5. * sin(t * 0.4 + fx.w), -q.x * s + q.z * c) + fxAnchor.xyz;
    }
    vFx = fx; vCol = fxCol; vLocal = p; vB = fxB; vRate = fxAnchor.w;
    vec4 mvPosition = modelViewMatrix * vec4(p, 1.);
    gl_Position = projectionMatrix * mvPosition;
    #include <clipping_planes_vertex>
  }`;
const FRAG = /* glsl */ `
  uniform vec3 uCam, uHaze;
  uniform vec2 uFog;
  uniform float uDusk, uClock, uMotion, uRetro, uReach, uFade;
  varying vec4 vFx; varying vec3 vCol, vLocal, vB; varying float vRate;
  #include <clipping_planes_pars_fragment>
  ${CITY_HAZE}
  void main() {
    #include <clipping_planes_fragment>
    float t = uClock * uMotion, dist = length(uCam - vLocal);
    if (dist > uReach) discard;
    vec3 col; float a;
    if (vFx.x > 1.5) {
      float across = 1. - abs(vFx.z);
      a = across * across * (1. - vFx.y) * (1. - vFx.y) * 0.34 * smoothstep(0., 0.03, vFx.y);
      col = vCol;
    } else if (vFx.x > 0.5) {
      // lines of light along every edge, a faint fill cut by scan lines, a slow shimmer
      float e = min(vB.x, min(vB.y, vB.z)), px = e / max(fwidth(e), 1e-5);
      float line = 1. - smoothstep(1.2, 3.2, px), edge = exp(-px / 12.);
      float scan = 0.55 + 0.45 * step(0.5, fract(vLocal.y * 0.9 + t * 0.6));
      float feather = 0.6 + 0.4 * step(0.5, fract(vFx.z * 14.));
      float shimmer = 0.85 + 0.15 * sin(t * 7. + vLocal.x * 0.2);
      a = (line * 2.4 + edge * 0.9 + 0.5 * scan * feather) * shimmer;
      col = mix(vCol, vec3(1.), line * 0.35);
    } else {
      // a tube with its halo, and the chase running along it
      float core = 1. - smoothstep(0.25, 0.6, abs(vFx.z)), halo = (1. - abs(vFx.z));
      float chase = pow(0.5 + 0.5 * sin(6.2831853 * (vFx.y * 0.012 + vFx.w - t * 0.22 * vRate)), 6.);
      float level = uMotion > 0.5 ? 0.45 + 1.0 * chase : 0.9;
      a = (core * 1.6 + halo * halo * 0.5) * level;
      col = mix(vCol, vec3(1.), core * 0.25 * level);
    }
    float hz = cityHazeAmount(dist, vLocal.y, uFog, uReach);
    a *= (1. - 0.75 * hz) * (0.10 + 0.90 * uDusk) * uFade;
    if (uRetro > 0.5) a = floor(a * 4. + 0.5) / 4.;
    gl_FragColor = vec4(col * a, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export class CityFx {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly triangles: number;
  clipFrom: (() => THREE.Plane[] | null) | null = null;
  constructor(g:StreetGraph, L:SkyLook) {
    const { o } = build(g);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3));
    geo.setAttribute('fx', new THREE.Float32BufferAttribute(o.fx, 4));
    geo.setAttribute('fxCol', new THREE.Float32BufferAttribute(o.col, 3));
    geo.setAttribute('fxAnchor', new THREE.Float32BufferAttribute(o.anchor, 4));
    geo.setAttribute('fxB', new THREE.Float32BufferAttribute(o.bary, 3));
    this.triangles = o.pos.length / 9;
    const mat = new THREE.ShaderMaterial({
      uniforms: { uCam: L.cam, uHaze: L.haze, uFog: L.fog, uDusk: L.dusk, uClock: L.clock, uMotion: L.motion, uRetro: L.retro, uReach: L.reach, uFade: L.fade },
      vertexShader: VERT, fragmentShader: FRAG, clipping: true, fog: false, side: THREE.DoubleSide, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    mat.name = 'anaheim-city-fx';
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.name = 'anaheim-city-fx'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 3;
    this.mesh.userData.noAO = true; this.mesh.userData.retroSkip = true;
    this.mesh.onBeforeRender = () => { const p = this.clipFrom?.() ?? null; if (mat.clippingPlanes !== p) mat.clippingPlanes = p; };
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
