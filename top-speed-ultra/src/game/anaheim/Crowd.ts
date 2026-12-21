// Anaheim neon pass 3 (owner-refs/briefs/anaheim-neon-pass3-2026-12-21.md, section 2a): the people on the sidewalks.
// One instanced, vertex-animated blocky figure (the K4 family in Kit.ts): 15 boxes and an umbrella's canopy, each
// vertex tagged with its bone and the colour it takes. Proportions are the blocky cast's (onfoot/blocky/figure.ts
// layout(): head about a sixth, shoulders at 0.78 of the height, the crotch at 0.375, the knee at 0.265) and its
// colours start from the eight LOOKS (onfoot/blocky/spec.ts), shifted per person, so a street is never eight clones.
// No faces. Walking needs no JS per frame: a walker's record holds its sidewalk segment (the instance matrix: start
// and direction), the segment's length and a phase; the shader places it at a ping-pong along the segment with a short
// stand at each end that hides the turn, and turns the limbs with analytic cycles. With reduced motion (or the
// governor's first step) the clock is held: everyone stands still in a held pose.
// A record's kind data: x = mode bits (anim 0 walk, 1 idle, 2 talk, 3 phone, 4 wait; +8 carries an umbrella in rain;
// +16 out by day; +32 stays out in rain; +64 x the look 0..7), y = the segment's length (m), z = phase x 4096, w = the
// nearest sign's colour (5-6-5) for the night rim.
import * as THREE from 'three';
import { LOOKS } from '../../onfoot/blocky/spec';

export const CROWD_TRIS = 188;   // (review repair: +2, the contact shadow)
export function mergeParts(parts:THREE.BufferGeometry[]) {
  const names = Object.keys(parts[0].attributes);
  const out = new THREE.BufferGeometry();
  for (const n of names) {
    const size = parts[0].getAttribute(n).itemSize, arr:number[] = [];
    for (const g of parts) arr.push(...(g.getAttribute(n).array as Float32Array));
    out.setAttribute(n, new THREE.Float32BufferAttribute(arr, size));
  }
  return out;
}
const SKIN = 0, HAIR = 1, TOP = 2, BOTTOM = 3, SHOES = 4, BROLLY = 5, SHADOW = 6;
// bones: 0 body, 1 head, 2 arm L, 3 arm R, 4 thigh L, 5 thigh R, 6 shin L, 7 shin R, 8 umbrella
export function crowdGeometry() {
  const parts:THREE.BufferGeometry[] = [];
  const box = (w:number, y0:number, y1:number, d:number, x:number, z:number, bone:number, part:number) => {
    const g = new THREE.BoxGeometry(w, y1 - y0, d).toNonIndexed(); g.translate(x, (y0 + y1) / 2, z); g.deleteAttribute('uv');
    const n = g.getAttribute('position').count;
    g.setAttribute('bone', new THREE.Float32BufferAttribute(new Array(n).fill(bone), 1));
    g.setAttribute('part', new THREE.Float32BufferAttribute(new Array(n).fill(part), 1));
    parts.push(g);
  };
  box(0.36, 0.62, 0.80, 0.22, 0, 0, 0, BOTTOM);          // hips
  box(0.42, 0.80, 1.38, 0.23, 0, 0, 0, TOP);             // torso
  box(0.27, 1.42, 1.70, 0.26, 0, 0, 1, SKIN);            // head
  box(0.29, 1.66, 1.78, 0.29, 0, -0.015, 1, HAIR);       // hair or cap
  for (const s of [-1, 1]) {
    const arm = s < 0 ? 2 : 3, thigh = s < 0 ? 4 : 5, shin = s < 0 ? 6 : 7;
    box(0.11, 0.80, 1.37, 0.12, s * 0.27, 0, arm, TOP);       // the arm (one block, shoulder to wrist)
    box(0.09, 0.69, 0.80, 0.10, s * 0.27, 0, arm, SKIN);      // the hand
    box(0.16, 0.42, 0.66, 0.18, s * 0.1, 0, thigh, BOTTOM);   // thigh
    box(0.15, 0.09, 0.43, 0.16, s * 0.1, 0, shin, BOTTOM);    // shin
    box(0.15, 0.0, 0.09, 0.27, s * 0.1, 0.04, shin, SHOES);   // shoe
  }
  box(0.03, 1.30, 2.02, 0.03, 0.33, 0.12, 8, BROLLY);        // the umbrella's shaft (folded away unless it rains)
  // its canopy: a low pyramid, four faces and an underside of two
  const c = [0.33, 2.24, 0.12], r = 0.58, y = 1.98;
  const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [c[0] + a * r * 0.72, y, c[2] + b * r * 0.72]);
  const pos:number[] = [];
  for (let k = 0; k < 4; k++) pos.push(...c, ...ring[(k + 1) % 4], ...ring[k]);
  pos.push(...ring[0], ...ring[1], ...ring[2], ...ring[0], ...ring[2], ...ring[3]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  const n = pos.length / 3;
  g.setAttribute('bone', new THREE.Float32BufferAttribute(new Array(n).fill(8), 1));
  g.setAttribute('part', new THREE.Float32BufferAttribute(new Array(n).fill(BROLLY), 1));
  parts.push(g);
  // (review repair) a contact shadow: a flat square 1 cm over the walk, cut to a soft-edged disc by the shader
  const sh = new THREE.BufferGeometry(), q = 0.42, sy = 0.012;
  sh.setAttribute('position', new THREE.Float32BufferAttribute([-q, sy, -q, -q, sy, q, q, sy, q, -q, sy, -q, q, sy, q, q, sy, -q], 3));
  sh.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  sh.setAttribute('bone', new THREE.Float32BufferAttribute(new Array(6).fill(0), 1));
  sh.setAttribute('part', new THREE.Float32BufferAttribute(new Array(6).fill(SHADOW), 1));
  parts.push(sh);
  return mergeParts(parts);
}

// the eight looks' colours for the shader: skin, hair, top (the outer layer where there is one), bottom, shoes
export const CROWD_LOOKS = Object.values(LOOKS).slice(0, 8).map((L) => [L.skin, L.hair.color, L.outer?.color ?? L.top.color, L.bottom?.color ?? L.top.color, L.shoes.color]);
const glsl = (hex:number) => { const c = new THREE.Color(hex); return `vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)})`; };

export const CROWD_PARS = `
  attribute float bone; attribute float part;
  varying vec3 vCrowdC; varying float vCrowdGlow; varying vec3 vCrowdRim; varying float vCrowdUp;
  vec3 crowdPos;
  vec3 cLook(int i, int k) {
    ${CROWD_LOOKS.map((l, i) => `if (i == ${i}) { ${l.map((h, k) => `if (k == ${k}) return ${glsl(h)};`).join(' ')} }`).join('\n    ')}
    return vec3(0.5);
  }
  float cHash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  vec3 cUnpack(float v) { return vec3(floor(v / 2048.), mod(floor(v / 32.), 64.), mod(v, 32.)) / vec3(31., 63., 31.); }
  // turn p about the x axis through the pivot (y, z) by angle a
  void rotX(inout vec3 p, inout vec3 n, vec2 piv, float a) {
    float c = cos(a), s = sin(a);
    vec2 q = p.yz - piv; p.yz = piv + vec2(q.x * c - q.y * s, q.x * s + q.y * c);
    n.yz = vec2(n.y * c - n.z * s, n.y * s + n.z * c);
  }
  void rotY(inout vec3 p, inout vec3 n, float a) {
    float c = cos(a), s = sin(a);
    p.xz = vec2(p.x * c + p.z * s, -p.x * s + p.z * c); n.xz = vec2(n.x * c + n.z * s, -n.x * s + n.z * c);
  }
  void crowdApply(inout vec3 p, inout vec3 n) {
    float bits = kitInfo.x, len = kitInfo.y, ph = kitInfo.z / 4096.;
    float anim = mod(bits, 8.), umb = mod(floor(bits / 8.), 2.), day = mod(floor(bits / 16.), 2.), keep = mod(floor(bits / 32.), 2.);
    int look = int(floor(bits / 64.));
    bool rain = urbanRain > 0.3;
    // not out now (by day half the night's people; in rain those who keep out): folded to a point
    if ((urbanNight < 0.5 && day < 0.5) || (rain && keep < 0.5)) { p = vec3(0.); return; }
    bool brolly = rain && umb > 0.5;
    if (bone > 7.5 && !brolly) { p = vec3(0.); return; }
    float t = urbanClock * urbanMotion + ph * 97.;
    float sc = length(instanceMatrix[0].xyz);
    float walkS = 0., heading = 0., moving = 0.;
    if (anim < 0.5) {
      // the ping-pong: stand 1.2 s (turning round), walk the segment, stand and turn, walk back
      float v = 1.15 + 0.35 * cHash(ph * 31.), L = max(len, 0.5) / sc, T = L / v + 1.2, tau = mod(t, 2. * T);
      if (tau < 1.2) { walkS = 0.; heading = 3.14159 * (1. - smoothstep(0.3, 0.9, tau)); }
      else if (tau < T) { walkS = (tau - 1.2) * v; moving = 1.; }
      else if (tau < T + 1.2) { walkS = L; heading = 3.14159 * smoothstep(T + 0.3, T + 0.9, tau); }
      else { walkS = L - (tau - T - 1.2) * v; heading = 3.14159; moving = 1.; }
    }
    float stride = moving > 0.5 ? walkS / 1.35 * 6.2832 : 0.;
    float legA = moving * 0.5 * sin(stride);
    float armL = -legA * 0.75, armR = legA * 0.75, headY = 0., headX = 0., bodyY = 0.;
    float idle = sin(t * 0.7 + ph * 40.);
    if (anim > 0.5 && anim < 1.5) { headY = 0.5 * sin(t * 0.35 + ph * 9.) * smoothstep(0.2, 0.8, abs(idle)); bodyY = 0.05 * idle; armL = 0.05 * idle; armR = -0.05 * idle; }
    else if (anim > 1.5 && anim < 2.5) { headX = 0.12 * max(0., sin(t * 2.3 + ph * 20.)); armR = -0.6 - 0.35 * sin(t * 1.7 + ph * 13.); armL = 0.06 * idle; }
    else if (anim > 2.5 && anim < 3.5) { armR = -1.35; headX = 0.35; }
    else if (anim > 3.5) { headY = 0.6 * sin(t * 0.25 + ph * 5.); bodyY = 0.04 * idle; }
    if (brolly) armR = -0.95;
    float b = bone;
    vec2 hip = vec2(0.68, 0.), kneeP = vec2(0.43, 0.), shoulder = vec2(1.34, 0.);
    if (b > 5.5 && b < 7.5) { float kn = b < 6.5 ? max(0., -sin(stride + 1.4)) : max(0., sin(stride + 1.4)); rotX(p, n, kneeP, 0.6 * moving * kn); }
    if (b > 3.5 && b < 7.5) rotX(p, n, hip, (mod(b, 2.) < 0.5 ? -legA : legA));
    if (b > 1.5 && b < 3.5) rotX(p, n, shoulder, b < 2.5 ? armL : armR);
    if (b > 7.5) { rotX(p, n, shoulder, armR + 0.95); }
    if (b > 0.5 && b < 1.5) { rotX(p, n, vec2(1.42, 0.), headX); rotY(p, n, headY); }
    rotY(p, n, bodyY);
    p.y += moving * 0.025 * abs(sin(stride));
    rotY(p, n, heading);
    p.z += walkS;
    // colours: the look's, shifted per person
    float h = cHash(ph * 77. + 3.);
    vec3 col = part < 0.5 ? cLook(look, 0) : part < 1.5 ? cLook(look, 1) : part < 2.5 ? instanceColor.rgb
      : part < 3.5 ? mix(cLook(look, 3), vec3(cHash(ph * 5.), cHash(ph * 6.), cHash(ph * 7.)) * 0.6, 0.45 * h)
      : part < 4.5 ? cLook(look, 4) : (umb > 0.5 ? vec3(0.08, 0.09, 0.12) + 0.5 * vec3(cHash(ph * 11.), cHash(ph * 12.), cHash(ph * 13.)) : vec3(0.1));
    vCrowdC = col;
    vCrowdRim = kitInfo.w > 0. ? cUnpack(kitInfo.w) : vec3(0.5, 0.4, 0.95);
    // (review repair) lit by the street at night: the nearest sign's colour wraps the sides (strongest on the faces
    // turned across the walk), the lamps' warm light falls on the tops of the head, shoulders and umbrella
    vCrowdGlow = (0.45 + 0.35 * step(1.0, p.y)) * (0.55 + 0.45 * abs(n.x) + 0.25 * abs(n.z));
    vCrowdUp = max(n.y, 0.) * (0.4 + 0.6 * step(1.2, p.y)) + 0.12;
  }
`;
export const CROWD_VERTEX = {
  normal: 'crowdPos = position; crowdApply(crowdPos, objectNormal);',
  position: 'transformed = crowdPos;',
};
