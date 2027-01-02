import { harborRange } from './city-v2/HarborZone';
// Anaheim neon pass 2 (owner, 2026-12-20: "we need those neon buildings more HD and more GOATED ... live in 4k";
// owner-refs/briefs/anaheim-neon-pass2-2026-12-20.md). The skyline: megatowers on the roofs of the district's real
// buildings (one instanced mesh, the facade drawn by the shader: resolution-independent, no texture), sky bridges
// between some of them (one more), and a far megacity ring that follows the camera (one more, three depth layers
// that slide against each other as you drive). All three carry their own height haze instead of the scene fog (which
// closes at 320 m in the district), are resident from the district's constructor (nothing streams) and take the
// approach preview's cut like the signs (Neon.follow). Nothing here is a light, a collider or on the ground.
import { MIRROR_PASS } from './Mirror';
import * as THREE from 'three';
import plan from '../../data/anaheim/towers.json';

export interface SkyLook {
  dusk:{value:number}; night:{value:number}; clock:{value:number}; motion:{value:number}; retro:{value:number};
  haze:{value:THREE.Color}; fog:{value:THREE.Vector2}; sun:{value:THREE.Vector3}; sunColor:{value:THREE.Color};
  zenith:{value:THREE.Color}; reach:{value:number}; cam:{value:THREE.Vector3}; fade:{value:number};
}
export const skyLook = ():SkyLook => ({
  dusk:{value:0}, night:{value:0}, clock:{value:0}, motion:{value:1}, retro:{value:0},
  haze:{value:new THREE.Color(0x9ab0c8)}, fog:{value:new THREE.Vector2(115,320)}, sun:{value:new THREE.Vector3(0,1,0)},
  sunColor:{value:new THREE.Color(1,1,1)}, zenith:{value:new THREE.Color(0x3a6ea8)}, reach:{value:1900},
  cam:{value:new THREE.Vector3()}, fade:{value:1},
});

// The haze every skyline layer shares: thick low down and far off (it joins the district fog the tiles fade into),
// thin up high, so a far tower's base dissolves and its top stays crisp; and after dark the haze takes the city's
// colours in slow drifts (teal, magenta, amber over a few hundred metres).
export const CITY_HAZE = /* glsl */ `
  vec3 cityHazeTint(vec2 xz, vec3 haze, float dusk) {
    float a = sin(xz.x * 0.0131 + 1.7) * cos(xz.y * 0.0117) , b = sin(xz.x * 0.0071 - xz.y * 0.0093 + 0.6);
    vec3 neon = mix(vec3(0.05, 0.42, 0.50), vec3(0.52, 0.10, 0.46), 0.5 + 0.5 * a);
    neon = mix(neon, vec3(0.55, 0.30, 0.08), smoothstep(0.55, 1., b));
    return haze + dusk * neon * 0.46;   // (repair: 0.30; the haze is where the city's colour hangs)
  }
  float cityHazeAmount(float dist, float height, vec2 fogRange, float reach) {
    // (repair: the low haze stands deeper, 46 to 64 m, so a far tower's foot and the far streets dissolve into it)
    float low = smoothstep(fogRange.x, fogRange.y, dist) * exp(-max(height - 14., 0.) / 64.);
    float far = 1. - exp(-dist / (reach * 0.55));
    float end = smoothstep(reach * 0.78, reach, dist);
    return clamp(max(max(low, far * 0.62), end), 0., 1.);
  }`;

// The far megacity's silhouette, shared by the ring and by the wet road's analytic reflection (StreetMesh): for a
// direction (angle in turns, tangent of its elevation) and the camera's place, the colour and cover of three layers.
// lite: silhouettes and colour bands only (the road, Retro).
export const CITY_SKYLINE = /* glsl */ `
  float csHash(float n) { return fract(sin(n * 127.1 + 3.7) * 43758.5453); }
  float csHash2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  // x: the roofline here (0..1.3 of the layer's tallest), y: this building's id, z: 0..1 across the building
  vec3 csRoof(float a, float cells, float seed) {
    float x = a * cells, id = floor(x), f = fract(x);
    float h1 = csHash(id + seed), parts = 1. + floor(csHash(id * 1.7 + seed) * 2.6);
    float sub = floor(f * parts), h2 = csHash(id * 7.13 + sub * 3.1 + seed * 2.3);
    float h = 0.16 + 0.40 * h1 * h1 + 0.40 * step(0.8, h1) * h2 + 0.16 * h2;
    float fs = fract(f * parts);
    // a setback near the top of some, a slot between neighbours
    h -= 0.07 * step(0.6, h2) * step(0.5, abs(fs - 0.5) * 2. + 0.12 - h2 * 0.3);
    h *= step(0.035, fs) * step(fs, 0.965) * 0.985 + 0.015;
    return vec3(h, id * 5. + sub, fs);
  }
  // rgb premultiplied by cover (a); e: tan(elevation); cam: the camera in the district's frame (m)
  vec4 citySkyline(float ang, float e, vec2 cam, vec3 haze, float dusk, float night, float clock, vec3 sun, vec3 sunCol, float lite) {
    vec4 acc = vec4(0.);
    for (int i = 0; i < 3; i++) {
      float fi = float(i), dist = i == 0 ? 1500. : i == 1 ? 2500. : 4000., tall = i == 0 ? 330. : i == 1 ? 500. : 700.;
      // the layer slides as the camera moves sideways to the view: the nearest layer fastest
      float c = cos(ang * 6.2831853), s = sin(ang * 6.2831853);
      float a = ang + (cam.x * c - cam.y * s) / (dist * 6.2831853);
      float cells = i == 0 ? 44. : i == 1 ? 60. : 84.;
      vec3 roof = csRoof(a, cells, fi * 17.3 + 5.);
      // (repair: a softer roofline the farther the layer: no bar-chart edge, least of all at Retro's resolution)
      float top = roof.x * tall / dist, aa = max(fwidth(e) * (1.6 + 1.2 * fi), 1e-5);
      float cover = 1. - smoothstep(top - aa, top + aa, e);
      if (cover <= 0.001) continue;
      float depth = 0.34 + 0.25 * fi;                              // how far into the haze this layer stands
      vec3 hazeN = haze + dusk * mix(vec3(0.03, 0.20, 0.26), vec3(0.26, 0.05, 0.24), 0.5 + 0.5 * sin(ang * 31. + fi * 2.)) * 0.5;
      // by day a blue aerial-perspective silhouette, lighter with distance; after dark nearly black against the glow
      // (repair: graded silhouettes. Each layer is the haze's own colour, a step lighter than the one in front, a
      // touch of its own tint by building; no flat pastel walls)
      vec3 body = mix(vec3(0.20, 0.27, 0.36) * (0.55 + 0.45 * csHash(roof.y + 3.)), haze, depth) * (1. - night)
        + hazeN * (0.20 + 0.20 * fi) * (0.82 + 0.18 * csHash(roof.y + 3.)) * night;
      vec3 col = body;
      float hgt = e * dist;                                          // metres up this layer's wall
      if (lite < 0.5) {
        // coarse windows: a grid per building, a share of it lit, fading to its average as the cells go subpixel
        float cw = 5. + 3. * fi, ch = 4.5 + 2. * fi;
        vec2 g = vec2(a * 6.2831853 * dist / cw, hgt / ch), gi = floor(g), gf = fract(g);
        // (repair: sparse dots, one cell in eight or so, in runs along a floor; far off they average to a faint
        // warmth, not to a cream wall)
        float lit = step(0.80 + 0.14 * csHash(roof.y), csHash2(vec2(floor(gi.x * 0.5), gi.y) + roof.y * 0.37));
        float gw = clamp(max(fwidth(g.x), fwidth(g.y)), 0., 1.);
        float pane = smoothstep(0.12, 0.22, gf.x) * smoothstep(0.9, 0.8, gf.x) * smoothstep(0.15, 0.3, gf.y) * smoothstep(0.9, 0.75, gf.y);
        float w = mix(lit * pane, 0.035, smoothstep(0.35, 0.9, gw));
        vec3 wc = mix(vec3(1., 0.74, 0.42), vec3(0.55, 0.80, 1.), step(0.6, csHash(roof.y * 1.9 + gi.y * 0.13)));
        col += night * w * wc * (1.25 - 0.3 * fi) * (1. - 0.4 * depth);
        // by day some panes catch the sun
        col += (1. - night) * step(0.93, csHash2(gi * 1.3 + roof.y)) * pane * (1. - smoothstep(0.3, 0.8, gw)) * sunCol * 0.55 * max(sun.y, 0.1);
        // a line of light under the roofline of some; a red beacon on the tallest (steady when motion is off)
        float crown = (1. - smoothstep(0., 3.5 / dist + aa, top - e)) * step(0.62, csHash(roof.y + 9.));
        vec3 cc = csHash(roof.y + 4.) < 0.33 ? vec3(0.05, 0.9, 1.) : csHash(roof.y + 4.) < 0.66 ? vec3(1., 0.17, 0.84) : vec3(1., 0.65, 0.2);
        col += dusk * crown * cc * (1.1 - 0.3 * fi);
        float strip = step(0.72, csHash(roof.y + 21.)) * (1. - smoothstep(0.02, 0.06, abs(roof.z - 0.5)));
        col += dusk * strip * cc * 0.40 * smoothstep(0.1, 0.3, hgt / tall);
        // height fog: each layer's foot stands in the glow of the streets under it
        col = mix(col, hazeN * 1.05, night * exp(-hgt / (60. + 40. * fi)) * 0.85);
      } else {
        // the road's copy: bands of the layer's colour, brighter toward the roofline, so the wet street carries the
        // skyline's shape and its glow without a window in it
        float band = smoothstep(0.15, 1., e / max(top, 1e-4));
        vec3 cc = csHash(roof.y + 4.) < 0.33 ? vec3(0.05, 0.9, 1.) : csHash(roof.y + 4.) < 0.66 ? vec3(1., 0.17, 0.84) : vec3(1., 0.65, 0.2);
        col += night * (0.10 * vec3(1., 0.8, 0.55) + dusk * 0.5 * band * band * cc * step(0.45, csHash(roof.y + 9.)));
      }
      acc.rgb += (1. - acc.a) * cover * col;
      acc.a += (1. - acc.a) * cover;
    }
    return acc;
  }`;

const TOWER_VERT = /* glsl */ `
  attribute vec4 aPlace;   // x, base (the podium's roof), z, angle
  attribute vec4 aSize;    // width, depth, height, seed 0..1
  attribute vec3 kit;      // part (0-2 the stacked segments, 3 the spire, 4 the fins), 1 at a part's top, face axis (0 wide, 1 deep)
  attribute vec2 kitUv;    // -0.5..0.5 across the face, 0..1 up the part
  uniform vec3 uCam;
  varying vec3 vLocal, vNormal;
  varying vec4 vFace;      // metres across the face from its left edge, metres up the tower, the face's width, the part
  varying vec4 vTower;     // seed, height, base, 0..1 up the part
  #include <clipping_planes_pars_vertex>
  float th(float n) { return fract(sin(n * 91.7 + 1.3) * 43758.5453); }
  void main() {
    float seed = aSize.w, H = aSize.z, part = kit.x;
    float shape = floor(th(seed * 3.1) * 3.);                         // 0 stepped, 1 slab, 2 tapered
    float f1 = 0.42 + 0.26 * th(seed + 0.3), f2 = f1 + (1. - f1) * (0.42 + 0.3 * th(seed + 0.7));
    float s1 = shape == 1. ? 1. : 0.70 + 0.2 * th(seed + 1.1), s2 = shape == 1. ? 0.86 : s1 * (0.58 + 0.25 * th(seed + 1.9));
    float y0 = part < 0.5 ? 0. : part < 1.5 ? f1 : part < 2.5 ? f2 : 1., y1 = part < 0.5 ? f1 : part < 1.5 ? f2 : 1.;
    float sc = part < 0.5 ? 1. : part < 1.5 ? s1 : s2;
    vec3 p = position;
    float up = kit.y;
    if (part > 3.5) {
      // two fins up the wide faces of the lower two segments (some towers): light strips proud of the wall
      p.x *= 0.05; p.z = p.z * 1.0 + sign(p.z) * 0.02;
      y0 = 0.; y1 = f2; sc = 1.;
      if (th(seed + 5.) < 0.45) p = vec3(0.);
    } else if (part > 2.5) {
      // a spire (some towers), a twentieth of the plan wide
      p.xz *= 0.05; y0 = 1.; y1 = 1. + 0.10 + 0.14 * th(seed + 2.7);
      if (th(seed + 4.) < 0.4) { p.xz *= 0.; y1 = 1.; }
    } else if (part > 1.5 && shape == 2. && up > 0.5) sc *= 0.55;     // the tapered top
    float y = mix(y0, y1, up) * H;
    vec2 plan = p.xz * aSize.xy * sc;
    float ca = cos(aPlace.w), sa = sin(aPlace.w);
    vec3 local = vec3(aPlace.x + plan.x * ca + plan.y * sa, aPlace.y + y, aPlace.z - plan.x * sa + plan.y * ca);
    vec3 n = normal;
    vNormal = normalize(mat3(modelMatrix) * vec3(n.x * ca + n.z * sa, n.y, -n.x * sa + n.z * ca));
    float wide = (kit.z < 0.5 ? aSize.x : aSize.y) * sc;
    vFace = vec4((kitUv.x + 0.5) * wide, y, wide, part);
    vTower = vec4(seed, H, aPlace.y, up);
    vLocal = local;
    vec4 mvPosition = viewMatrix * modelMatrix * vec4(local, 1.);
    gl_Position = projectionMatrix * mvPosition;
    #include <clipping_planes_vertex>
  }`;
const TOWER_FRAG = /* glsl */ `
  uniform float urbanMirrorPass;
  uniform vec3 uCam, uHaze, uSun, uSunColor, uZenith;
  uniform vec2 uFog;
  uniform float uDusk, uNight, uClock, uMotion, uRetro, uReach;
  varying vec3 vLocal, vNormal;
  varying vec4 vFace, vTower;
  #include <clipping_planes_pars_fragment>
  ${CITY_HAZE}
  float th(float n) { return fract(sin(n * 91.7 + 1.3) * 43758.5453); }
  float th2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  vec3 accentOf(float k) {
    // (the canyon: teal, magenta, amber, red; no pale blue)
    return k < 0.17 ? vec3(0.0, 0.86, 0.80) : k < 0.34 ? vec3(1.0, 0.12, 0.56) : k < 0.5 ? vec3(1.0, 0.14, 0.12)
      : k < 0.67 ? vec3(1.0, 0.52, 0.10) : k < 0.84 ? vec3(0.05, 0.80, 0.74) : vec3(0.95, 0.10, 0.62);
  }
  void main() {
    #include <clipping_planes_fragment>
    float seed = floor(vTower.x * 4096. + 0.5) / 4096., H = vTower.y, part = vFace.w;   // (pass 4: an interpolated seed is not exact: its hashes came out as noise)
    vec3 toCam = uCam - vLocal;
    float dist = length(toCam);
    if (dist > uReach) discard;
    vec3 V = toCam / dist, N = normalize(vNormal);
    if (!gl_FrontFacing) N = -N;
    vec3 accent = accentOf(th(seed * 7.7)), second = accentOf(th(seed * 5.3 + 0.4));
    float roofFace = step(0.7, abs(N.y));
    // ---- the grid: bays 2.4 to 3.6 m wide (whole bays across the face), floors 3.6 m
    float bayW = 2.4 + 1.2 * th(seed + 8.), bays = max(2., floor(vFace.z / bayW + 0.5));
    vec2 g = vec2(vFace.x / vFace.z * bays, vFace.y / 3.6);
    if (uRetro > 0.5) g *= 0.5;
    vec2 gi = floor(g), gf = fract(g);
    float gw = max(fwidth(g.x), fwidth(g.y)), fine = 1. - smoothstep(0.22, 0.7, gw);
    float ax = clamp(fwidth(g.x), 0.001, 0.5), ay = clamp(fwidth(g.y), 0.001, 0.5);
    float mull = smoothstep(0.5 - 0.07 - ax, 0.5 - 0.07 + ax, abs(gf.x - 0.5));           // the mullion between bays
    float slab = smoothstep(0.5 - 0.16 - ay, 0.5 - 0.16 + ay, abs(gf.y - 0.5));           // the spandrel between floors
    float frame = max(mull, slab), pane = (1. - mull) * (1. - slab);
    float style = floor(th(seed * 2.3 + 0.9) * 4.);                                       // how the floors light up
    // (repair: lit in runs of two to four bays (an office, a flat), by floor; whole plant floors dark; larger zones
    // of a tower lit or dark together. Per-bay noise read as speckle)
    float fl = gi.y, runW = 2. + floor(th(fl * 0.73 + seed) * 3.);
    float runId = floor((gi.x + floor(th(fl * 1.9 + seed * 3.) * runW)) / runW);
    float r = th2(vec2(runId, fl) + seed * 37.);
    float plantFloor = step(0.9, th(fl * 2.17 + seed * 5.)) * step(3., fl);
    float thr = style < 0.5 ? 0.52 : style < 1.5 ? (mod(fl, 3.) < 1. ? 0.15 : 0.82) : style < 2.5 ? 0.38 + 0.5 * th(fl * 0.37 + seed) : 0.66;
    float zone = th2(floor(gi / vec2(7., 5.)) + seed * 11.);
    float lit = step(clamp(thr + (zone - 0.5) * 0.9, 0.04, 0.97), r) * (1. - plantFloor);
    // whole sky lobbies: a floor in the accent colour every so often
    float lobby = step(0.93, th(fl * 1.31 + seed * 3.)) * step(4., fl);
    vec3 warm = mix(vec3(1.0, 0.50, 0.16), vec3(1.0, 0.72, 0.42), th(r * 9.)), cool = mix(accent, second, step(0.5, th(r * 5.))) * 0.8;   // (the canyon: amber rooms, a few in the tower's own colours)
    vec3 winCol = mix(warm, cool, step(0.72 + 0.3 * (th(seed * 4.1) - 0.5), th2(gi.yx + seed)));
    winCol = mix(winCol, accent, lobby * 0.85);
    float wl = th(r * 3.3);
    float winLevel = (0.08 + 0.52 * wl * wl) * max(lit, lobby) * (0.8 + 0.2 * th2(gi + 1.7));
    // the near tier (under 300 m): a pane is a room: a blind part drawn, the ceiling's light brighter at its head, a
    // dark sill, a desk's shape in some
    float nearT = (1. - smoothstep(170., 300., dist)) * fine;
    if (nearT > 0.01) {
      float py = (gf.y - 0.16) / 0.68, px = (gf.x - 0.07) / 0.86, ph = th2(gi + seed * 3.3);
      float blind = step(0.55, ph) * smoothstep(0.03, 0., (0.35 + 0.5 * th2(gi + 9.)) - py);
      float head = 0.7 + 0.6 * smoothstep(0.6, 1., py), sill = smoothstep(0.02, 0.14, py);
      float desk = step(ph, 0.3) * step(abs(px - 0.3 - 0.4 * th2(gi + 4.)), 0.16) * step(py, 0.36);
      winLevel *= mix(1., head * sill * (1. - 0.6 * blind) * (1. - 0.75 * desk), nearT);
    }
    float litShare = (1. - thr) * 0.55;
    float win = mix(litShare * (0.25 + 1.1 * step(0.45, zone)) * (0.5 + 0.5 * step(0.2, fract(g.y))), winLevel * pane, fine);
    // ---- day: glass that takes the sky, cladding that takes the sun
    vec3 R = reflect(-V, N);
    float ndv = clamp(dot(N, V), 0., 1.), fres = 0.16 + 0.84 * pow(1. - ndv, 3.);
    vec3 skyR = mix(uHaze, uZenith, clamp(R.y * 1.6 + 0.15, 0., 1.));
    float paneTone = 0.82 + 0.36 * th2(gi * 1.7 + seed) * fine;
    float kind = th(seed * 6.1);
    vec3 tint = kind < 0.3 ? vec3(0.10, 0.20, 0.26) : kind < 0.55 ? vec3(0.13, 0.15, 0.21) : kind < 0.8 ? vec3(0.20, 0.17, 0.14) : vec3(0.22, 0.25, 0.28);
    vec3 glass = (tint * 0.5 + mix(skyR, skyR * vec3(0.72, 0.92, 1.25), 0.6) * (0.30 + 0.75 * fres)) * paneTone;
    // (pass 4, step 4) the tower's film: teal, violet, rose, gold or cobalt over the sky in its glass, turning at a glance; gone by dusk
    float fk = th(seed * 13.9);
    vec3 filmA = fk < 0.28 ? vec3(0.30, 1.04, 1.16) : fk < 0.50 ? vec3(0.78, 0.60, 1.40) : fk < 0.68 ? vec3(1.42, 0.62, 0.86) : fk < 0.82 ? vec3(1.46, 0.98, 0.42) : vec3(0.36, 0.62, 1.42);
    glass *= mix(vec3(1.), mix(filmA, filmA.zxy, 0.45 * (1. - ndv)) * 1.12, (1. - max(uDusk, uNight)) * 0.85);
    float glint = pow(max(dot(R, uSun), 0.), 90.) * (0.4 + 2.2 * step(0.8, th2(gi + 3.))) * fine;
    glass += uSunColor * glint * 1.6 * max(uSun.y + 0.08, 0.);
    // (Ultra leap 4) by day the glass is deeper than its sky, not chalk: gone by dusk, never in Retro
    if (uRetro < 0.5) glass *= mix(vec3(0.56, 0.54, 0.44) * (1. - 0.4 * fine * smoothstep(0.55, 0.84, gf.y)), vec3(1.), max(uDusk, uNight));
    float ck = th(seed * 9.3);
    vec3 clad = ck < 0.25 ? vec3(0.07, 0.36, 0.40) : ck < 0.5 ? vec3(0.78, 0.36, 0.28) : ck < 0.72 ? vec3(0.86, 0.62, 0.16) : vec3(0.82, 0.83, 0.80);
    clad = mix(vec3(0.30, 0.32, 0.35), clad, 0.35 + 0.65 * step(0.5, th(seed * 1.9)));
    float sunLit = max(dot(N, uSun), 0.) * max(uSun.y + 0.1, 0.);
    vec3 cladLit = clad * (0.30 * (uHaze + uZenith) + uSunColor * sunLit * 0.9);
    vec3 day = mix(glass, cladLit, frame * (0.55 + 0.45 * fine));
    // a west face at sunset: rim light in the sun's colour
    day += uSunColor * pow(1. - ndv, 2.) * max(dot(N, uSun), 0.) * 0.25;
    // roofs and the spire are plain metal
    if (roofFace > 0.5 || part > 2.5) day = vec3(0.16, 0.17, 0.19) * (0.4 * (uHaze + uZenith) + uSunColor * sunLit);
    // ---- night: a dark body, its windows, and its light lines
    vec3 nightCol = mix(vec3(0.010, 0.013, 0.022), vec3(0.03, 0.035, 0.05), frame * fine) + fres * uHaze * 0.5;
    // the street's light up the foot of the tower, and its own colour in the glass
    float foot = exp(-max(vLocal.y - 6., 0.) / 55.);
    nightCol = nightCol * 0.6 + (cityHazeTint(vLocal.xz, uHaze, 1.) * 0.45 * foot + accent * 0.03) * (1. - roofFace);
    vec3 emit = vec3(0.);
    if (uRetro > 0.5) {
      nightCol = vec3(0.012, 0.011, 0.030);
      // (pass 4, step 4) Retro after dark: whole rooms of flat light, 7 by 11 m, in the tower's two colours and a little
      // warm white, the rest dark (the small windows ran together into a beige wall at its resolution)
      vec2 rg = floor(vec2(vFace.x / 7., vFace.y / 10.8)); float rk = th2(rg + seed * 19.), rc = th2(rg.yx + seed * 7.);
      vec2 rf = fract(vec2(vFace.x / 7., vFace.y / 10.8));
      win = step(0.70, rk) * step(0.16, rf.x) * step(0.34, rf.y) * 0.62; winCol = rc < 0.45 ? accent : rc < 0.75 ? second : vec3(1., 0.72, 0.40);
    }
    if (roofFace < 0.5 && part < 2.5) emit += win * winCol * (1. - plantFloor * (1. - fine) * 0.6);
    // (repair) the slab edges of some towers carry a faint line of their colour floor by floor; some carry fins of
    // light up every fourth mullion; the top of the crown washes down the wall
    float towerKind = th(seed * 8.8);
    if (roofFace < 0.5 && part < 2.5) {
      emit += accent * slab * 0.10 * step(0.62, towerKind) * fine;
      float finL = mull * step(mod(gi.x, 4.), 0.5) * step(towerKind, 0.34);
      emit += second * finL * 0.55 * mix(0.35, 1., fine);
      emit += accent * 0.30 * exp(-(1. - vTower.w) * H * (part < 0.5 ? 0.5 : 0.3) / 7.) * step(1.5, part);
    }
    // a video face on one tower in five: the wide faces of its foot, between a quarter and three quarters of the way
    // up, an LED wall of slow colour (bars that rise and fall, a sweep, a sun that turns; no words, no mark)
    float vidOn = step(0.80, th(seed * 12.7)) * step(part, 0.5) * step(0.5, 1. - roofFace) * step(18., vFace.z);
    if (vidOn > 0.5) {
      vec2 vq = vec2(vFace.x / vFace.z, vTower.w);
      vec2 box = vec2(abs(vq.x - 0.5) - 0.40, abs(vq.y - 0.56) - 0.26);
      float inV = step(max(box.x, box.y), 0.);
      if (inV > 0.5) {
        float tv = uClock * uMotion;
        vec2 led = floor(vec2(vFace.x, vFace.y) / 1.2), lf = fract(vec2(vFace.x, vFace.y) / 1.2);
        vec2 lq = vec2(led.x * 1.2 / vFace.z, (vq.y - 0.30) / 0.52);
        float prog = floor(th(seed * 3.9) * 3.);
        vec3 vc;
        if (prog < 0.5) {
          float barH = 0.25 + 0.6 * th2(vec2(floor(lq.x * 14.), floor(tv * 2.5 + seed * 9.)));
          vc = mix(accent, second, lq.y) * step(lq.y, barH) * step(0.2, fract(lq.x * 14.));
        } else if (prog < 1.5) {
          float sw = fract(lq.x * 0.8 + lq.y * 0.5 - tv * 0.12);
          vc = mix(accent, second, smoothstep(0.2, 0.8, sw)) * (0.35 + 0.65 * step(0.5, fract(sw * 4.)));
        } else {
          vec2 sc2 = vec2((lq.x - 0.5) * vFace.z / (H * 0.3), lq.y - 0.5);
          float rr = length(sc2), aa2 = atan(sc2.y, sc2.x);
          vc = accent * step(rr, 0.22) + second * step(0.26, rr) * step(rr, 0.75) * step(0.5, fract(aa2 * 1.91 + tv * 0.1)) * (1. - rr);
        }
        float dotK = mix(1., smoothstep(0.08, 0.2, lf.x) * smoothstep(0.92, 0.8, lf.x) * smoothstep(0.08, 0.2, lf.y) * smoothstep(0.92, 0.8, lf.y) * 1.5, fine);
        emit = vc * dotK * 1.5 + vec3(0.012);
        float fr = 1. - smoothstep(0., 0.012, -max(box.x, box.y));
        emit += accent * fr * 1.2;
      }
    }
    // light lines (HDR, over the bloom threshold): tubes up the corners, a band under each segment's top, the fins
    float edgeM = min(vFace.x, vFace.z - vFace.x), ea = max(fwidth(vFace.x), 0.02);
    float corner = (1. - smoothstep(0.32 - ea, 0.32 + ea, edgeM)) * step(0.4, th(seed + 6.3));
    float topM = (1. - vTower.w) * H * (part < 0.5 ? 0.5 : 0.3), ta = max(fwidth(vFace.y), 0.02);
    float band = (1. - smoothstep(0.7 - ta, 0.7 + ta, topM)) * step(part, 2.5) * step(0.25, th(seed + 7.9));
    float lines = max(corner, band) * (1. - roofFace);
    vec3 lineCol = mix(accent, second, step(0.5, part) * step(part, 1.5));
    if (part > 3.5) { lines = 1.; lineCol = second; emit = vec3(0.); nightCol = vec3(0.01); day = second * 0.55; }
    if (part > 2.5 && part < 3.5) {
      // the spire: a faint line of light, and a red beacon at its tip (a short flash every 1.4 s; steady when motion is off)
      float tip = smoothstep(0.86, 0.93, vTower.w);
      float flash = uMotion > 0.5 ? 0.15 + 0.85 * step(0.76, fract(uClock * 0.714 + seed * 7.)) : 0.8;
      emit += tip * vec3(1., 0.08, 0.10) * 3.0 * flash * uNight + (1. - tip) * accent * 0.25 * uDusk;
      lines = 0.;
    }
    float tubeK = uRetro > 0.5 ? 0.85 : 1.5;
    emit *= uRetro > 0.5 ? 1.25 : 1.;
    vec3 col = mix(day, nightCol, uNight) + emit * max(smoothstep(0.25, 0.9, uNight), 0.5 * vidOn * uDusk + 0.22 * vidOn) + lines * lineCol * (0.10 + tubeK * uDusk);
    if (uRetro > 0.5) col = mix(day, nightCol, uNight) * (0.75 + 0.25 * step(0.5, paneTone)) + emit * smoothstep(0.25, 0.9, uNight) + lines * lineCol * (0.10 + tubeK * uDusk);
    // ---- the haze
    float hz = cityHazeAmount(dist, vLocal.y, uFog, uReach);
    // (repair: by day the haze takes two thirds of what it takes at night: the towers were pale ghosts in a white sky)
    vec3 hazeC = cityHazeTint(vLocal.xz, uHaze, uDusk * uNight);
    // (pass 4, step 4) Retro after dark: a tower is a deep violet shape with its lights on it, not a wall of lit haze
    if (uRetro > 0.5) { hazeC = mix(hazeC, vec3(0.020, 0.014, 0.046), uNight); hz *= mix(1., 0.55, uNight); }
    else { hazeC *= mix(1., 0.62, uNight * uDusk); hz *= mix(1., 0.78, uNight * uDusk); }   // (the towers were the palest thing over the canyon)
    col = mix(col, hazeC, hz * mix(0.62, 1., uNight));
    gl_FragColor = vec4(col, urbanMirrorPass > 0.5 ? 1. + clamp(vLocal.y, 0., 200.) : 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const RING_VERT = /* glsl */ `
  varying vec3 vDir;
  #include <clipping_planes_pars_vertex>
  void main() {
    vDir = position;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
    gl_Position = projectionMatrix * mvPosition;
    #include <clipping_planes_vertex>
  }`;
const RING_FRAG = /* glsl */ `
  uniform vec3 uCam, uHaze, uSun, uSunColor;
  uniform float uDusk, uNight, uClock, uMotion, uRetro, uFade;
  varying vec3 vDir;
  #include <clipping_planes_pars_fragment>
  ${CITY_SKYLINE}
  void main() {
    #include <clipping_planes_fragment>
    float ang = atan(vDir.x, vDir.z) / 6.2831853 + 0.5, e = vDir.y / length(vDir.xz);
    vec4 c = citySkyline(ang, e, uCam.xz, uHaze, uDusk, uNight, uClock, uSun, uSunColor, 0.);
    // sky traffic: far lanes of slow lights between the towers (still when motion is off)
    float t = uClock * uMotion;
    for (int k = 0; k < 3; k++) {
      float fk = float(k), lane = 0.035 + 0.03 * fk, dir = k == 1 ? -1. : 1.;
      float x = ang * (150. + 40. * fk) + dir * t * (0.05 + 0.02 * fk), id = floor(x);
      float on = step(0.72, csHash(id + fk * 31.));
      vec2 d = vec2((fract(x) - 0.5) / (150. + 40. * fk) * 6.2831853, e - lane - 0.004 * sin(id));
      float dot_ = 1. - smoothstep(0.0006, 0.0016, length(d));
      vec3 lc = k == 1 ? vec3(1., 0.25, 0.2) : vec3(0.75, 0.9, 1.);
      c.rgb += on * dot_ * lc * 1.6 * uDusk * (1. - c.a * 0.0);
      c.a = max(c.a, on * dot_ * uDusk);
    }
    if (uRetro > 0.5) c.rgb = floor(c.rgb * 6. + 0.5) / 6.;
    // (step 4) and the far city is dusk violet in Retro, not the pure blue its few colours made of it
    if (uRetro > 0.5) c.rgb = mix(c.rgb, dot(c.rgb, vec3(0.30, 0.45, 0.25)) * vec3(0.80, 0.52, 1.25), 0.8 * uNight);
    if (uRetro > 0.5 && c.a > 0.5 && e > 0.012) {
      // and its windows are on: whole lit cells of warm white, teal and magenta, big enough to hold at Retro's resolution
      vec2 rw = vec2(ang * 900., e * 118.), ri = floor(rw), rf = fract(rw); float rh = csHash2(ri + 0.5);
      float inW = step(0.18, rf.x) * step(0.30, rf.y) * step(0.80, rh);
      c.rgb = mix(c.rgb, (fract(rh * 57.) < 0.5 ? vec3(1., 0.74, 0.42) : fract(rh * 57.) < 0.78 ? vec3(0.10, 0.85, 0.90) : vec3(1., 0.22, 0.78)) * c.a * 0.55, inW * uNight);
    }
    // the megacity's light dome behind it: the haze over thirty kilometres of signs, teal and magenta by bearing,
    // brightest at the roofline and gone by twenty degrees up. It stands in front of the far range after dark.
    float domeA = uDusk * (1. - smoothstep(0.02, 0.36, e)) * (uRetro > 0.5 ? 0.5 : 0.92);
    vec3 domeC = uHaze * (uRetro > 0.5 ? 0.5 : 1.3) + (uRetro > 0.5 ? 0.3 : 1.) * mix(vec3(0.02, 0.17, 0.24), vec3(0.26, 0.04, 0.22), 0.5 + 0.5 * sin(ang * 18.85 + 1.)) * (0.25 + 0.75 * exp(-max(e, 0.) * 9.));
    // (repair) at dusk the low sky behind the city goes from the sun's amber to magenta
    domeC += uDusk * (1. - uNight) * mix(vec3(0.62, 0.26, 0.10), vec3(0.50, 0.08, 0.34), smoothstep(0., 0.2, e)) * (uRetro > 0.5 ? 0.4 : 0.9);
    c.rgb += (1. - c.a) * domeA * domeC; c.a += (1. - c.a) * domeA;

    // the foot of the ring stands in the district's haze
    float foot = 1. - smoothstep(-0.004, 0.02, e);
    c.rgb = mix(c.rgb, uHaze * c.a, foot);
    c *= uFade;
    if (c.a < 0.02) discard;
    gl_FragColor = vec4(c.rgb / max(c.a, 0.02), c.a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function kitGeometry() {
  const pos:number[] = [], nor:number[] = [], kit:number[] = [], uv:number[] = [], idx:number[] = [];
  const quad = (p:number[][], n:number[], part:number, axis:number, u:number[][]) => {
    const first = pos.length / 3;
    p.forEach((q, i) => { pos.push(q[0], 0, q[2]); nor.push(...n); kit.push(part, q[1], axis); uv.push(u[i][0], u[i][1]); });
    idx.push(first, first + 1, first + 2, first, first + 2, first + 3);
  };
  const box = (part:number, top:boolean) => {
    // four walls (outward), each with its own across-the-face coordinate, and a lid
    const faces:[number[], number[], number[], number][] = [
      [[-0.5, 0, 0.5], [0.5, 0, 0.5], [0, 0, 1], 0], [[0.5, 0, 0.5], [0.5, 0, -0.5], [1, 0, 0], 1],
      [[0.5, 0, -0.5], [-0.5, 0, -0.5], [0, 0, -1], 0], [[-0.5, 0, -0.5], [-0.5, 0, 0.5], [-1, 0, 0], 1],
    ];
    for (const [a, b, n, axis] of faces) {
      quad([[a[0], 0, a[2]], [b[0], 0, b[2]], [b[0], 1, b[2]], [a[0], 1, a[2]]], n, part, axis, [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]);
    }
    if (top) quad([[-0.5, 1, 0.5], [0.5, 1, 0.5], [0.5, 1, -0.5], [-0.5, 1, -0.5]], [0, 1, 0], part, 0, [[-0.5, 1], [0.5, 1], [0.5, 1], [-0.5, 1]]);
  };
  box(0, true); box(1, true); box(2, true); box(3, false);
  // the fins: a thin slab standing off each of the two wide faces
  for (const side of [-1, 1]) for (const face of [-1, 1]) {
    const z = side * 0.5, x0 = -0.5 * face, x1 = 0.5 * face;
    quad([[x0, 0, z], [x1, 0, z], [x1, 1, z], [x0, 1, z]], [0, 0, side], 4, 0, [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('kit', new THREE.Float32BufferAttribute(kit, 3));
  g.setAttribute('kitUv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// Keep real low roofs in the survey area. The same filtered rows feed the
// tower light mesh and its signs, so an obsolete roof cannot leave a sign.
const outside=(x:number,z:number)=>harborRange(x/10,z/10)>350;
export const TOWERS = plan.towers.filter(r=>outside(r[0],r[1]));
export const BRIDGES = plan.bridges.filter(r=>outside(r[0],r[1])&&outside(r[2],r[3]));

export class Skyline {
  readonly group = new THREE.Group();
  readonly look = skyLook();
  readonly towers: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  readonly ring: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  clipFrom: (() => THREE.Plane[] | null) | null = null;
  private readonly inv = new THREE.Matrix4();
  private follow(m:THREE.Material) {
    const p = this.clipFrom?.() ?? null;
    if (m.clippingPlanes !== p) m.clippingPlanes = p;
  }
  constructor() {
    const L = this.look;
    const uniforms = () => ({
      uCam: L.cam, uHaze: L.haze, uSun: L.sun, uSunColor: L.sunColor, uZenith: L.zenith, uFog: L.fog, uDusk: L.dusk,
      uNight: L.night, uClock: L.clock, uMotion: L.motion, uRetro: L.retro, uReach: L.reach, uFade: L.fade, urbanMirrorPass: MIRROR_PASS,
    });
    // One mesh, one draw: every tower, and after them the sky bridges. A bridge is a slab between two towers, so it is
    // one short "tower" 4.6 m deep whose plan is the span (its windows are the bridge's own lit deck): the same kit, the same
    // material. (the lot's angle is -A/1000, as Blocks.building reads it)
    const place = [...TOWERS.map(r => [r[0] / 10, r[5] / 10, r[1] / 10, -r[4] / 1000]), ...BRIDGES.map(r => {
      const x0 = r[0] / 10, z0 = r[1] / 10, x1 = r[2] / 10, z1 = r[3] / 10;
      return [(x0 + x1) / 2, r[4] / 10, (z0 + z1) / 2, Math.atan2(-(z1 - z0), x1 - x0)];
    })];
    const size = [...TOWERS.map(r => [r[2] / 10, r[3] / 10, r[6], (r[7] % 4096) / 4096 + 0.0001]),
      ...BRIDGES.map(r => [Math.hypot(r[2] - r[0], r[3] - r[1]) / 10, r[5] / 10, 4.2, 0.37 + ((r[0] * 7 + r[1]) % 97) / 400])];
    const g = new THREE.InstancedBufferGeometry(), kit = kitGeometry();
    g.index = kit.index; for (const k of ['position', 'normal', 'kit', 'kitUv']) g.setAttribute(k, kit.getAttribute(k));
    g.setAttribute('aPlace', new THREE.InstancedBufferAttribute(new Float32Array(place.flat()), 4));
    g.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(size.flat()), 4));
    g.instanceCount = place.length;
    const mat = new THREE.ShaderMaterial({ uniforms: uniforms(), vertexShader: TOWER_VERT, fragmentShader: TOWER_FRAG, clipping: true, fog: false, side: THREE.DoubleSide });
    mat.name = 'anaheim-towers';
    this.towers = new THREE.Mesh(g, mat); this.towers.name = mat.name;
    this.towers.frustumCulled = false; this.towers.userData.noAO = true; this.towers.userData.retroSkip = true;
    this.towers.onBeforeRender = () => this.follow(mat);
    // The ring: a cylinder strip round the camera, drawn before the opaque world (after the sky and the far range)
    // with its own blending, writing depth where it covers, so the clouds stay behind it and the world in front.
    const rg = new THREE.CylinderGeometry(1, 1, 0.42, 96, 1, true);
    rg.translate(0, 0.21 - 0.02, 0);
    const rm = new THREE.ShaderMaterial({
      uniforms: uniforms(), vertexShader: RING_VERT, fragmentShader: RING_FRAG, clipping: true, fog: false, side: THREE.BackSide,
      blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: true, depthTest: true,
    });
    rm.name = 'anaheim-far-ring';
    this.ring = new THREE.Mesh(rg, rm);
    this.ring.name = 'anaheim-far-ring'; this.ring.frustumCulled = false; this.ring.renderOrder = -0.5;
    this.ring.userData.noAO = true; this.ring.userData.retroSkip = true;
    this.ring.onBeforeRender = () => this.follow(rm);
    this.group.add(this.towers, this.ring);
    this.group.matrixAutoUpdate = false;
  }
  // Before each frame: the camera in the district's frame (the haze, the ring's centre and its layers' slide) and how
  // far the skyline reaches (inside the far plane and inside the far range's ring).
  update(camera:THREE.PerspectiveCamera, district:THREE.Matrix4, far=camera.far) {
    this.inv.copy(district).invert();
    const c = this.look.cam.value.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(this.inv);
    // Beyond the survey the city comes back through distance haze. Keep
    // the local sky, sun, clouds and game fog intact all the way through.
    const t=THREE.MathUtils.smoothstep(harborRange(c.x,c.z),205,345);
    this.group.visible=t>0;
    this.look.fade.value*=t;
    const reach = Math.max(1,far * 0.74 * t);
    this.look.reach.value = reach;
    this.ring.position.set(c.x, 0, c.z);
    this.ring.scale.setScalar(reach * 1.02);
    this.ring.updateMatrix();
  }
  get triangles() { return (this.towers.geometry.index!.count / 3) * (TOWERS.length + BRIDGES.length) + 192; }
  dispose() {
    this.group.removeFromParent();
    for (const m of [this.towers, this.ring]) { m.geometry.dispose(); m.material.dispose(); }
  }
}
