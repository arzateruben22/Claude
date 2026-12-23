// Anaheim neon pass 2: the city's moving light (owner, 2026-12-20;
// owner-refs/briefs/anaheim-neon-pass2-2026-12-20.md). ONE mesh, one draw call, light only (additive, no collider,
// nothing on the paved ground): every piece is built once into one geometry and moved by the vertex shader.
//   ribbons   hoops of light over Katella (the ribbon mile, a pulse running down the street), the arches at the two
//             ends of the Lincoln canyon (Puerta Anaheim)
//   holograms La Golondrina (a swallow, ninety metres across, circling the Harbor and Katella plaza with three
//             smaller ones behind her) and one over the Lincoln canyon
//   beams     searchlights from the tallest towers' roofs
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
  { id: 'E', name: 'the ballpark floodlights', x: BOWL.x, z: BOWL.z },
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
// along the street) or standing on it.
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

// (repair, 2026-12-21) The two great holograms: what stands over the junction a driver heads for. Our own motifs
// (the county's orange blossom, the swallow); nothing from the owner's reference reel.
export const HOLOGRAMS = [
  { id: 'azahar', name: 'El Azahar (the orange blossom over Harbor and Katella)', x: PLAZA.x, y: 118, z: PLAZA.z, across: 150 },
  { id: 'golondrina', name: 'La Golondrina (the swallow over the east end of the Lincoln canyon)', x: -7385, y: 92, z: -12987, across: 140 },
];
// The blossom: five great petals and five small ones cupped round a crown of stamens, each petal a curved sheet of
// light (fx.y 0 at its root to 1 at its tip, fx.z across it), turning slowly about its stem. kind 3.
function blossom(o:Out, cx:number, cy:number, cz:number, R:number, phase:number) {
  const put = (p:number[], u:number, v:number, col:number[], b:number) => {
    o.pos.push(p[0], p[1], p[2]); o.fx.push(3, u, v, phase); o.col.push(...col); o.anchor.push(cx, cy, cz, R);
    o.bary.push(b === 0 ? 1 : 0, b === 1 ? 1 : 0, b === 2 ? 1 : 0);
  };
  const petal = (ang:number, len:number, wide:number, cup:number, lift:number, col:number[], tipCol:number[]) => {
    const nu = 7, nv = 4, P:number[][][] = [], C:number[][][] = [];
    for (let i = 0; i <= nu; i++) {
      P.push([]); C.push([]);
      for (let j = 0; j <= nv; j++) {
        const u = i / nu, v = j / nv * 2 - 1;
        const w = wide * Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.93 + 0.04)), 0.75) * (1 - 0.25 * u);
        const r = 0.06 * R + u * len, across = v * w;
        // cupped across its width and curling up along its length
        const y = lift + cup * u * u * len + 0.22 * w * v * v - 0.10 * len * u * u * u;
        const c = Math.cos(ang), sn = Math.sin(ang);
        P[i].push([r * c - across * sn, y, r * sn + across * c]);
        C[i].push(col.map((k, q) => k + (tipCol[q] - k) * u * u));
      }
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]];
      q.forEach(([a, b], k) => put(P[a][b], a / nu, b / nv * 2 - 1, C[a][b], k % 3));
    }
  };
  const WHITE = [0.80, 0.95, 1.0], BLUSH = [1.0, 0.30, 0.80], GOLD = [1.0, 0.66, 0.20];
  for (let k = 0; k < 5; k++) petal(k * 1.2566, R * 0.94, R * 0.30, 0.55, 0, WHITE, BLUSH);
  for (let k = 0; k < 5; k++) petal(k * 1.2566 + 0.628, R * 0.52, R * 0.17, 1.0, R * 0.03, [1.0, 0.92, 0.74], GOLD);
  // the stamens: thin blades standing in the cup, a bead of light at each tip (u > 0.8)
  for (let k = 0; k < 14; k++) {
    const a = k * 0.4488, lean = 0.10 + 0.16 * ((k * 7) % 5) / 4, h = R * (0.26 + 0.07 * ((k * 3) % 4));
    const c = Math.cos(a), sn = Math.sin(a), w = R * 0.012;
    const foot = [0.03 * R * c, R * 0.02, 0.03 * R * sn], tip = [(0.03 * R + lean * h) * c, h, (0.03 * R + lean * h) * sn];
    const q:[number[], number, number][] = [[foot, 0, -1], [tip, 1, -1], [tip, 1, 1], [foot, 0, -1], [tip, 1, 1], [foot, 0, 1]];
    q.forEach(([p, u, v], i) => put([p[0] - sn * w * v * (1 + 3 * u), p[1], p[2] + c * w * v * (1 + 3 * u)], u, v * 0.2, GOLD, i % 3));
  }
}

// (repair) Steam from the street's grates: a soft column of lit vapour at the kerb, turned to the camera by the
// shader (kind 4). Ultra only (Retro draws none of it); with motion off it stands still.
function steam(o:Out, x:number, z:number, phase:number, col:number[]) {
  for (const [u, w] of [[0, -1], [1, -1], [1, 1], [0, -1], [1, 1], [0, 1]]) {
    o.pos.push(0, 0, 0); o.fx.push(4, u, w, phase); o.col.push(...col); o.anchor.push(x, 0.1, z, 7 + 4 * ((phase * 7.3) % 1)); o.bary.push(0, 0, 0);
  }
}
export const STEAM = { step: 96 };

/** every piece's foot on the ground (none: the arches and hoops spring from the air above the walk) and its span, for the tests */
export function pieceSpans(g:StreetGraph) { return build(g, true).spans; }

function build(g:StreetGraph, dry = false) {
  const o:Out = { pos: [], fx: [], col: [], anchor: [], bary: [] };
  // (repair) X: what only Ultra and High draw (the hoops' outer ribbons, the sheaths, the steam, the swallows' other
  // sheets): it goes at the end of the one geometry and Retro's draw range stops short of it (triangles: Retro's + 8 %)
  const X:Out = { pos: [], fx: [], col: [], anchor: [], bary: [] };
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
      ribbon(X, arc(x, z, ax, az, half + 2.4, 11.5, 7.6, 22), 0.45, k % 2 ? CYAN : VIOLET, k * 0.11 + 0.5, 1);
      if (k % 3 === 0) ribbon(X, arc(x, z, ax, az, half + 5, 14, 8.5, 22), 0.6, AMBER, k * 0.11 + 0.3, 1);
    }
  }
  // A. Puerta Anaheim: three nested arches at each end of the Lincoln canyon
  for (const x of GATES) {
    const c = crossing(g, /Lincoln Avenue/, x);
    if (!c) continue;
    for (let i = 0; i < 3; i++) {
      spans.push({ piece: 'A', x, z: c.z, clear: 9 });
      if (!dry) {
        // (repair: three times as thick, each in a sheath of its own glow)
        const pts = arc(x - c.az * (i - 1) * 6, c.z + c.ax * (i - 1) * 6, c.ax, c.az, c.half + 8 + i * 5, 15 + i * 6, 9, 28), cc = [CYAN, MAGENTA, AMBER][i];
        ribbon(o, pts, 3.0 - i * 0.4, cc, i * 0.2, 0.35);
        ribbon(X, pts, 11, cc.map(k => k * 0.22), i * 0.2, -5);
      }
    }
  }
  if (!dry) {
    // steam at the kerbs of Lincoln (the canyon) and Katella (the mile), alternate sides
    let n = 0;
    for (const [name, x0, x1] of [[/Lincoln Avenue/, -8100, -7300], [/Katella Avenue/, RIBBON.x0, RIBBON.x1]] as [RegExp, number, number][]) {
      for (let x = x0 + 31; x <= x1; x += STEAM.step) {
        const c = crossing(g, name, x);
        if (!c) continue;
        const sd = n % 2 ? 1 : -1, d = c.half - 5.2;
        steam(X, x + c.ax * d * sd, c.z + c.az * d * sd, (n * 0.37) % 1, [CYAN, MAGENTA, AMBER, [0.8, 0.85, 1.0]][n % 4]);
        n++;
      }
    }
    // E now lights itself in the stadium batch. Keep the city ribbons and
    // searchlights off the R and out of the view through the light towers.
    // the tallest towers' searchlights
    const tall = [...TOWERS].sort((a, b) => b[6] - a[6]).slice(0, 14);
    tall.forEach((t, i) => beam(o, t[0] / 10, t[5] / 10 + t[6], t[1] / 10, 420, 1.3 + i * 0.71, [CYAN, MAGENTA, [0.8, 0.9, 1.0]][i % 3]));
    // C. La Golondrina and her three, over the plaza; B. one more over the canyon
    // (repair) over the plaza now stands the blossom, 150 m across on a cone of light from the plaza's rings, and her
    // swallows circle it; the great swallow, three sheets deep, flies over the east end of the Lincoln canyon, where a
    // driver on Lincoln sees her from the far gate on
    const [AZ, GO] = HOLOGRAMS;
    blossom(o, AZ.x, AZ.y - 40, AZ.z, AZ.across / 2, 0.4);
    for (let i = 0; i < 5; i++) beam(o, AZ.x + Math.cos(i * 1.2566) * 20, 24, AZ.z + Math.sin(i * 1.2566) * 20, AZ.y - 62, 100 + i, [[0.10, 0.42, 1.0], [1.0, 0.10, 0.55]][i % 2]);
    swallow(o, PLAZA.x, 150, PLAZA.z, 70, 105, 0, CYAN);
    swallow(o, PLAZA.x, 66, PLAZA.z, 44, 118, 2.2, MAGENTA);
    swallow(X, PLAZA.x, 176, PLAZA.z, 36, 80, 3.6, VIOLET);
    swallow(X, PLAZA.x, 54, PLAZA.z, 30, 136, 5.1, AMBER);
    for (const [dy, k] of [[0, 1], [3.2, 0.6], [-3.2, 0.6]]) swallow(dy ? X : o, GO.x, GO.y + dy, GO.z, GO.across, 46, 1.1, k === 1 ? CYAN : MAGENTA.map(c => c * k));
    swallow(o, GO.x, GO.y + 46, GO.z, 46, 96, 4.0, AMBER);
    swallow(o, SET_PIECES[1].x, 95, SET_PIECES[1].z, 80, 70, 1.1, MAGENTA);
    // and a ring of light round the plaza's sky, under her
    const pr = (r:number, y:number) => Array.from({ length: 49 }, (_, i) => [PLAZA.x + Math.cos(i / 48 * 6.2831853) * r, y, PLAZA.z + Math.sin(i / 48 * 6.2831853) * r]);
    ribbon(o, pr(46, 30), 5, MAGENTA, 0.1, 2, true);
    ribbon(o, pr(52, 38), 2.4, CYAN, 0.6, -3, true);
    ribbon(o, pr(40, 23), 1.6, AMBER, 0.3, 3, true);
  }
  const lite = o.pos.length / 3;
  for (const k of ['pos', 'fx', 'col', 'anchor', 'bary'] as (keyof Out)[]) for (const v of X[k]) o[k].push(v);
  return { o, spans, lite };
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
    if (fx.x > 3.5) {
      // steam: a column from its grate, wider as it rises, leaning a little down the street, facing the camera
      vec3 at = fxAnchor.xyz + vec3(0.9 * fx.y * fx.y * sin(fx.w * 31.), fxAnchor.w * fx.y, 0.9 * fx.y * fx.y * cos(fx.w * 17.));
      vec3 side = normalize(cross(vec3(0., 1., 0.), uCam - at));
      p = at + side * fx.z * mix(0.5, 2.6, fx.y);
    } else if (fx.x > 1.5 && fx.x < 2.5) {
      // a searchlight: sways about the vertical, widens up its length, faces the camera
      // (a phase of 100 or more: the blossom's cone, which stands nearly still and leans in to its stem)
      float steady = step(99.5, fx.w);
      float a = mix(0.42 * sin(t * 0.21 + fx.w * 5.), 0.17, steady), b = mix(fx.w * 9. + 0.13 * t, (fx.w - 100.) * 1.2566 + 3.14159, steady);
      vec3 dir = normalize(vec3(sin(a) * cos(b), cos(a), sin(a) * sin(b)));
      vec3 at = fxAnchor.xyz + dir * fxAnchor.w * fx.y;
      vec3 side = normalize(cross(dir, uCam - at));
      p = at + side * fx.z * mix(3., 22., fx.y);
      vRate = steady;
    } else if (fx.x > 2.5) {
      // the blossom: turns slowly about its stem, breathes a little, tilted toward the south-east so both streets see into it
      float ang = fx.w + t * 0.045, c = cos(ang), s = sin(ang);
      p.y *= 1. + 0.05 * sin(t * 0.5);
      p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
      // (it leans to the south-west, toward the drivers coming up Harbor and along Katella from the west)
      float tl = 0.42; p = vec3(p.x * cos(tl) - p.y * sin(tl), p.x * sin(tl) + p.y * cos(tl), p.z); p = vec3(p.x, p.y * cos(tl) + p.z * sin(tl), -p.y * sin(tl) + p.z * cos(tl));
      p += fxAnchor.xyz;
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
    vFx = fx; vCol = fxCol; vLocal = p; vB = fxB; if (fx.x < 1.5 || fx.x > 2.5) vRate = fxAnchor.w;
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
    if (vFx.x > 3.5) {
      // steam: soft-edged, thinning as it rises, its body broken by two drifts of noise climbing it
      float across = 1. - vFx.z * vFx.z, up = vFx.y;
      float n1 = 0.5 + 0.5 * sin(vLocal.y * 1.7 - t * 1.6 + vFx.w * 40. + 2.5 * vFx.z), n2 = 0.5 + 0.5 * sin(vLocal.y * 0.63 - t * 0.9 + 3. * vFx.z + vFx.w * 9.);
      a = across * across * smoothstep(0., 0.12, up) * (1. - up) * (0.35 + 0.65 * n1 * n2) * 0.42;
      a *= smoothstep(3., 14., dist) * (1. - smoothstep(170., 260., dist)) * (1. - uRetro);
      col = mix(vec3(0.75, 0.8, 0.9), vCol, 0.55);
    } else if (vFx.x > 2.5) {
      // the blossom: a sheet of light, hot at the root, veined along its length, fine scan lines climbing it, a bright
      // rim; now and then a band of drop-out runs up it (not with motion off)
      float e = min(vB.x, min(vB.y, vB.z));
      float rim = 1. - smoothstep(0.82, 1., abs(vFx.z)) ;
      float edgeK = smoothstep(0.80, 0.98, abs(vFx.z)) + smoothstep(0.93, 1., vFx.y);
      float vein = pow(1. - abs(fract(vFx.z * 3.5 + 0.5) - 0.5) * 2., 6.) * (1. - vFx.y * 0.6);
      float scan = 0.62 + 0.38 * step(0.45, fract(vLocal.y * 0.55 - t * 0.9));
      float glitch = uMotion > 0.5 ? 1. - 0.55 * step(0.93, fract(vLocal.y * 0.011 - t * 0.21)) : 1.;
      float root = exp(-vFx.y * 5.);
      float bead = smoothstep(0.8, 0.97, vFx.y) * step(abs(vFx.z), 0.21);
      a = (0.20 * scan * rim + 0.22 * vein + 0.7 * edgeK + 0.3 * root + 0.45 * bead) * glitch * (0.9 + 0.1 * sin(t * 5. + vLocal.x * 0.1));
      // (2026-12-22: it burned white over the plaza. Magenta at the root to cyan at the tips, white only on the beads)
// (neon pass 5: cyan over magenta sums to white where the petals cross, which was the pale core: magenta to violet
      // up the petal, cyan only on the last of its tip)
      col = mix(vec3(1.0, 0.08, 0.50), vec3(0.42, 0.12, 1.0), smoothstep(0.15, 0.7, vFx.y));
      col = mix(col, vec3(0.05, 0.75, 1.0), smoothstep(0.78, 1., vFx.y) * (1. - bead)); col = mix(col, vCol, 0.05 + 0.6 * bead);
       a *= 0.62;
      // (neon pass 5: ten petals' roots lie over one another, and their sum was a pale disc: at the foot each gives a
      // third, in full magenta going to amber at the very middle, so the sum is a coloured core)
      float core5 = exp(-vFx.y * 3.2) * (1. - bead);
      col = mix(col, mix(vec3(1.0, 0.05, 0.42), vec3(1.0, 0.36, 0.04), exp(-vFx.y * 9.)), 0.9 * core5); a *= 1. - 0.66 * core5;
      // (the far side shows through the near: the cup reads as a volume)
      if (!gl_FrontFacing) a *= 0.7;
    } else if (vFx.x > 1.5) {
      float across = 1. - abs(vFx.z);
      a = across * across * (1. - vFx.y) * (1. - vFx.y) * 0.34 * smoothstep(0., 0.03, vFx.y);
      // (the blossom's cone: denser, with the wet air's motes drifting up it; and no beam is a hard shard at the eye)
      if (vRate > 0.5) a = across * across * (0.16 + 0.10 * vFx.y) * (1. - 0.75 * smoothstep(0.6, 1., vFx.y)) * smoothstep(0., 0.05, vFx.y) * (0.75 + 0.25 * step(0.5, fract(vLocal.y * 0.22 - t * 0.7)));
      a *= smoothstep(10., 60., dist);
      col = vCol;
    } else if (vFx.x > 0.5) {
      // lines of light along every edge, a faint fill cut by scan lines, a slow shimmer
      float e = min(vB.x, min(vB.y, vB.z)), px = e / max(fwidth(e), 1e-5);
      float line = 1. - smoothstep(1.2, 3.2, px), edge = exp(-px / 12.);
      float scan = 0.55 + 0.45 * step(0.5, fract(vLocal.y * 0.9 + t * 0.6));
      float feather = 0.6 + 0.4 * step(0.5, fract(vFx.z * 14.));
      float shimmer = 0.85 + 0.15 * sin(t * 7. + vLocal.x * 0.2);
      a = (line * 1.5 + edge * 0.45 + 0.30 * scan * feather) * shimmer * 0.4;
      col = mix(vCol, vec3(1.), line * 0.35);
    } else {
      // a tube with its halo, and the chase running along it
      float core = 1. - smoothstep(0.25, 0.6, abs(vFx.z)), halo = (1. - abs(vFx.z));
      // (a sheath: a rate of -5 marks a wide ribbon that is all halo; Retro's low picture takes a fatter tube)
      if (vRate < -4.) core = 0.;
      else if (uRetro > 0.5) core = 1. - smoothstep(0.6, 0.95, abs(vFx.z));
      float chase = pow(0.5 + 0.5 * sin(6.2831853 * (vFx.y * 0.012 + vFx.w - t * 0.22 * vRate)), 6.);
      float level = uMotion > 0.5 ? 0.45 + 1.0 * chase : 0.9;
      if (vRate < -4.) level = 0.9;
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
  readonly liteTriangles: number;
  clipFrom: (() => THREE.Plane[] | null) | null = null;
  constructor(g:StreetGraph, L:SkyLook) {
    const { o, lite } = build(g);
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
    this.mesh.onBeforeRender = () => {
      const p = this.clipFrom?.() ?? null; if (mat.clippingPlanes !== p) mat.clippingPlanes = p;
      const n = L.retro.value > 0.5 ? lite : Infinity; if (geo.drawRange.count !== n) geo.setDrawRange(0, n);
    };
    this.liteTriangles = lite / 3;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
