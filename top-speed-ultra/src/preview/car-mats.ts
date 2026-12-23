// Materials for the car, inside and out, shared by the cockpit, the exterior and the traffic. Physically based:
// albedos in real ranges (black leather ~0.04, carbon ~0.05, rubber ~0.03, aluminium F0 ~0.9), roughness from
// generated maps, normals from generated height fields. All UVs are in metres; each material sets its tile size.
import * as THREE from 'three';
import * as X from './car-tex';
import { patch, withAO } from './car-kit';

export type Quality = 'phone' | 'high';
const memo = new Map<string, THREE.Material>();
function once<M extends THREE.Material>(key: string, make: () => M): M {
  if (!memo.has(key)) memo.set(key, make());
  return memo.get(key) as M;
}
// a texture set retiled to `tile` metres (clones share the GPU image)
function tiled(maps: X.SurfaceMaps, tile: number) {
  const r = 1 / tile, t = (x?: THREE.Texture) => { if (!x) return undefined; const c = x.clone(); c.repeat.set(r, r); c.needsUpdate = true; return c; };
  return { map: t(maps.map), normalMap: t(maps.normalMap)!, roughnessMap: t(maps.roughnessMap), anisotropyMap: t(maps.anisotropyMap) };
}
const S = (q: Quality, high: number, phone: number) => (q === 'high' ? high : phone);

// ------------------------------------------------------------------------------------------------ interior
// o.env / o.cc: a calmer reflection (envMapIntensity, clearcoat roughness), e.g. the sport steering wheel's rim, whose
// carbon read pale grey at night under the full sky reflection
// o.tint (the OC Hypercar's outside carbon, M1b): a darker, less metallic weave, so it reads black, not tan, under a
// warm sky; without any option the material is exactly the one every other car has
// o.weave (the OC Hypercar's outside carbon, judge round 2): a twill of this many times the shared contrast
// (car-tex carbonMaps), so the splitter, the fins and the wing read near-black with a grey weave, not as flat slabs
// o.tows, o.split (the OC Hypercar's rim, cars pass 1): car-tex carbonMaps' tows a tile and its weft's lift; without
// them the shared 16 and none
export function carbon(q: Quality, tile = 0.064, o: { env?: number; cc?: number; tint?: number; weave?: number; tows?: number; split?: number } = {}) {
  const tint = o.tint, wv = o.weave ?? 1, tw = o.tows ?? 16, sp = o.split ?? 0;
  return once('carbon' + q + tile + (o.env ?? '') + '|' + (o.cc ?? '') + (tint === undefined ? '' : 't' + tint) + (wv === 1 ? '' : 'w' + wv) + (tw === 16 ? '' : 'n' + tw) + (sp ? 's' + sp : ''), () => {
    const t = tiled(X.carbonMaps(S(q, 512, 256), wv, tw, sp), tile);
    const m = new THREE.MeshPhysicalMaterial({
      color: tint === undefined ? new THREE.Color(1.9, 1.9, 2.0) : new THREE.Color(tint), map: t.map, normalMap: t.normalMap, normalScale: new THREE.Vector2(0.5, 0.5),
      roughnessMap: t.roughnessMap, roughness: 1, metalness: tint === undefined ? 0.55 : 0.25, clearcoat: tint === undefined ? 1 : 0.55, clearcoatRoughness: o.cc ?? (tint === undefined ? 0.035 : 0.09),
      anisotropy: q === 'high' ? 0.75 : 0, anisotropyMap: q === 'high' ? t.anisotropyMap : null, envMapIntensity: o.env ?? 1,
    });
    m.name = 'carbon';
    return withAO(m);
  });
}
export function leather(q: Quality, color: number, o: { perforated?: boolean; tile?: number; rough?: number; sheen?: number; worn?: boolean } = {}) {
  const key = 'leather' + q + color.toString(16) + JSON.stringify(o);
  return once(key, () => {
    const t = tiled(X.leatherMaps(S(q, 512, 256), !!o.perforated), o.tile ?? 0.1);
    const c = new THREE.Color(color);
    const m = new THREE.MeshPhysicalMaterial({
      color: c, map: t.map, normalMap: t.normalMap, normalScale: new THREE.Vector2(0.55, 0.55), roughnessMap: t.roughnessMap,
      roughness: o.rough ?? 1, sheen: o.sheen ?? 0.35, sheenRoughness: 0.55, sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.25).multiplyScalar(0.6),
      envMapIntensity: 0.7,
    });
    // hands polish a steering wheel: smoother, a faint shine
    if (o.worn) { m.roughness = 0.72; m.clearcoat = 0.12; m.clearcoatRoughness = 0.35; }
    m.name = 'leather';
    return withAO(m);
  });
}
export function alcantara(q: Quality, color = 0x2a2a2c, tile = 0.08) {
  return once('alc' + q + color, () => {
    const t = tiled(X.alcantaraMaps(S(q, 512, 256)), tile);
    const c = new THREE.Color(color);
    const m = new THREE.MeshPhysicalMaterial({
      color: c, map: t.map, normalMap: t.normalMap, normalScale: new THREE.Vector2(0.35, 0.35), roughness: 1, metalness: 0,
      sheen: 1, sheenRoughness: 0.8, sheenColor: c.clone().lerp(new THREE.Color(0xffffff), 0.35).multiplyScalar(0.9), envMapIntensity: 0.45,
      specularIntensity: 0.3,
    });
    m.name = 'alcantara';
    return withAO(m);
  });
}
// brushed aluminium: streaks along u; anisotropy turns the highlight into a streak across them
// o.env: a calmer reflection (envMapIntensity), e.g. the sport steering wheel's paddles, seen through the wheel
export function brushed(q: Quality, color = 0xc8ccd1, o: { tile?: number; rough?: number; aniso?: number; key?: string; env?: number } = {}) {
  return once('brushed' + q + color + JSON.stringify(o), () => {
    const t = tiled(X.brushedMaps(S(q, 512, 256)), o.tile ?? 0.12);
    const m = new THREE.MeshPhysicalMaterial({
      color, metalness: 1, roughness: o.rough ?? 1.1, roughnessMap: t.roughnessMap, map: t.map, normalMap: t.normalMap, normalScale: new THREE.Vector2(0.12, 0.12),
      anisotropy: q === 'high' ? (o.aniso ?? 0.8) : 0, envMapIntensity: o.env ?? 1,
    });
    m.name = 'brushed';
    return withAO(m);
  });
}
export function patchedStd(color: number, rough: number) {
  return once('std' + color + rough, () => withAO(new THREE.MeshStandardMaterial({ color, roughness: rough })));
}
export function chrome(rough = 0.06, color = 0xeeeeee) {
  return once('chrome' + rough + color, () => withAO(Object.assign(new THREE.MeshStandardMaterial({ color, metalness: 1, roughness: rough }), { name: 'chrome' })));
}
export function softPlastic(q: Quality, color = 0x18191b, tile = 0.05) {
  return once('soft' + q + color + tile, () => {
    const t = tiled(X.plasticMaps(S(q, 256, 128)), tile);
    return withAO(Object.assign(new THREE.MeshStandardMaterial({ color, map: t.map, normalMap: t.normalMap, normalScale: new THREE.Vector2(0.3, 0.3), roughnessMap: t.roughnessMap, roughness: 1, envMapIntensity: 0.7 }), { name: 'plastic' }));
  });
}
export function gloss(color = 0x040405) {
  return once('gloss' + color, () => withAO(Object.assign(new THREE.MeshPhysicalMaterial({ color, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1 }), { name: 'gloss' })));
}
export function rubber(color = 0x0b0b0c) {
  return once('rubber' + color, () => withAO(Object.assign(new THREE.MeshStandardMaterial({ color, roughness: 0.78, envMapIntensity: 0.5 }), { name: 'rubber' })));
}
export function carpet(q: Quality) {
  return once('carpet' + q, () => {
    const t = tiled(X.carpetMaps(S(q, 256, 128)), 0.08);
    return withAO(Object.assign(new THREE.MeshStandardMaterial({ color: 0x1b1b1c, map: t.map, normalMap: t.normalMap, roughness: 1, envMapIntensity: 0.4 }), { name: 'carpet' }));
  });
}
// glow: a little of the thread's own colour as emissive, so contrast stitching on a dark wheel still reads at night
export function stitch(color: number, glow = 0) {
  return once('stitch' + color + (glow ? '|' + glow : ''), () => {
    const t = X.stitchTex();
    return withAO(Object.assign(new THREE.MeshStandardMaterial({ color, map: t, alphaTest: 0.5, roughness: 0.75, side: THREE.DoubleSide, envMapIntensity: 0.5,
      emissive: glow ? color : 0x000000, emissiveMap: glow ? t : null, emissiveIntensity: glow }), { name: 'stitch' }));
  });
}
export function stipple(q: Quality, color = 0x19191a, tile = 0.06) {
  return once('stipple' + q + color, () => {
    const t = tiled(X.stippleMaps(S(q, 256, 128)), tile);
    return withAO(Object.assign(new THREE.MeshStandardMaterial({ color, map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, roughness: 1, envMapIntensity: 0.6 }), { name: 'stipple' }));
  });
}

// ------------------------------------------------------------------------------------------------ glass
// Glass blended as premultiplied: the reflection is added at full strength and only the transmitted light is
// dimmed by `absorb` (what a single alpha can't do with normal blending, where reflections fade with opacity).
export function glass(name: string, absorb: number, o: { env?: number; rough?: number; color?: number; spec?: number } = {}) {
  return once('glass' + name + absorb + JSON.stringify(o), () => {
    const m = new THREE.MeshPhysicalMaterial({
      color: o.color ?? 0x000000, metalness: 0, roughness: o.rough ?? 0.02, transparent: true, opacity: absorb, depthWrite: false,
      envMapIntensity: o.env ?? 1, ior: 1.52, specularIntensity: o.spec ?? 1,
    });
    m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
    m.name = 'glass-' + name;
    return m;
  });
}

// ------------------------------------------------------------------------------------------------ paint
// A shut line is an outline in one of the car's planes, drawn analytically in the paint shader as a dark gap that
// breaks the clear coat, with a soft shadow either side: crisp at any distance, no texture needed.
export interface ShutLine {
  plane: 'side' | 'top' | 'front';         // side: (z, y) on surfaces facing +-x; top: (x, z) facing up; front: (x, y) facing +-z
  pts: [number, number][];                 // a convex polygon (3-4 points) or, with seg, a segment (2 points)
  r?: number;                              // corner radius for polygons
  seg?: boolean;
  side?: -1 | 0 | 1;                       // only x>0 (1), x<0 (-1) or both (0); for 'front', z sign
}
// A paint mask (the OC Hypercar's two-tone): a convex polygon in one of the car's planes inside which the paint turns
// to gloss black (no metal, a darker, slightly rougher base under the same clear coat). Drawn by the paint shader, so
// its edge is crisp at any distance and nothing is laid over the skin (no z-fighting). mirror: test |x| (one polygon
// for both sides); soft: the edge's blend width in metres; range: limits on the plane's own axis (top: y, front: z,
// side: x), so a mask on one face leaves the faces behind it alone. A 'front' mask also takes the faces turned down
// under it (2026-11-23: the hypercar's lip, whose underside turns down over the recess step in rows too coarse to
// follow it, showed that step as a torn silver band between the black intake zone and the lip's paint).
export interface PaintMask { plane: 'top' | 'front' | 'side'; pts: [number, number][]; side?: -1 | 0 | 1; mirror?: boolean; soft?: number; range?: [number, number] }
const MAX_SHUT = 14, MAX_MASK = 16;
// inset a convex polygon by r (edges moved inward and re-intersected)
function inset(pts: [number, number][], r: number): [number, number][] {
  const n = pts.length;
  let area = 0; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  const s = area > 0 ? 1 : -1;
  const lines = pts.map((a, i) => {
    const b = pts[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
    const nx = -dy / l * s, ny = dx / l * s;   // inward normal
    return { p: [a[0] + nx * r, a[1] + ny * r], d: [dx, dy] };
  });
  return lines.map((L, i) => {
    const M = lines[(i - 1 + n) % n];
    const den = M.d[0] * L.d[1] - M.d[1] * L.d[0];
    if (Math.abs(den) < 1e-9) return [L.p[0], L.p[1]] as [number, number];
    const t = ((L.p[0] - M.p[0]) * L.d[1] - (L.p[1] - M.p[1]) * L.d[0]) / den;
    return [M.p[0] + M.d[0] * t, M.p[1] + M.d[1] * t] as [number, number];
  });
}
function packShut(lines: ShutLine[]) {
  const a = new Array<THREE.Vector4>(MAX_SHUT * 3).fill(new THREE.Vector4()).map(() => new THREE.Vector4());
  lines.slice(0, MAX_SHUT).forEach((l, k) => {
    const plane = l.plane === 'side' ? 0 : l.plane === 'top' ? 1 : 2;
    let p = l.pts;
    if (!l.seg && l.r) p = inset(p, l.r);
    while (p.length < 4) p = [...p, p[p.length - 1]];
    a[k * 3].set(l.seg ? 1 : 0, plane, l.side ?? 0, l.seg ? 0 : (l.r ?? 0));
    a[k * 3 + 1].set(p[0][0], p[0][1], p[1][0], p[1][1]);
    a[k * 3 + 2].set(p[2][0], p[2][1], p[3][0], p[3][1]);
  });
  return a;
}
function packMask(masks: PaintMask[]) {
  const a = new Array<THREE.Vector4>(MAX_MASK * 4).fill(new THREE.Vector4()).map(() => new THREE.Vector4());
  masks.slice(0, MAX_MASK).forEach((l, k) => {
    let p = l.pts;
    while (p.length < 4) p = [...p, p[p.length - 1]];
    a[k * 4].set(l.mirror ? 1 : 0, l.plane === 'side' ? 0 : l.plane === 'top' ? 1 : 2, l.side ?? 0, l.soft ?? 0.004);
    a[k * 4 + 1].set(p[0][0], p[0][1], p[1][0], p[1][1]);
    a[k * 4 + 2].set(p[2][0], p[2][1], p[3][0], p[3][1]);
    a[k * 4 + 3].set(l.range?.[0] ?? -1e3, l.range?.[1] ?? 1e3, 0, 0);
  });
  return a;
}
const PAINT_PARS = /* glsl */`
uniform vec4 uShut[${MAX_SHUT * 3}];
uniform int uShutN;
uniform float uFlake;
uniform mat3 normalMatrix;
varying vec3 vOP;
varying vec3 vON;
float shutLine = 0.0, shutHalo = 0.0;
vec3 flakeHash(vec3 p3) { p3 = fract(p3 * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yxz + 33.33); return fract((p3.xxy + p3.yxx) * p3.zyx); }
float shSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-8), 0.0, 1.0); return length(pa - ba * h); }
float shPoly(vec2 p, vec2 v0, vec2 v1, vec2 v2, vec2 v3) {
  vec2 v[4]; v[0] = v0; v[1] = v1; v[2] = v2; v[3] = v3;
  float d = dot(p - v[0], p - v[0]); float s = 1.0;
  for (int i = 0; i < 4; i++) {
    int j = (i + 3) - ((i + 3) / 4) * 4;
    vec2 e = v[j] - v[i]; vec2 w = p - v[i];
    vec2 b = w - e * clamp(dot(w, e) / max(dot(e, e), 1e-8), 0.0, 1.0); d = min(d, dot(b, b));
    bvec3 c = bvec3(p.y >= v[i].y, p.y < v[j].y, e.x * w.y > e.y * w.x);
    if (all(c) || all(not(c))) s = -s;
  }
  return s * sqrt(d);
}
void shutLines(float pix) {
  for (int k = 0; k < ${MAX_SHUT}; k++) {
    if (k >= uShutN) break;
    vec4 A = uShut[k * 3], B = uShut[k * 3 + 1], C = uShut[k * 3 + 2];
    int plane = int(A.y + 0.5);
    vec2 p; float ok;
    if (plane == 0) { p = vOP.zy; ok = step(0.3, abs(vON.x)) * (A.z == 0.0 ? 1.0 : step(0.0, vOP.x * A.z)); }
    else if (plane == 1) { p = vOP.xz; ok = step(0.3, vON.y); }
    else { p = vOP.xy; ok = step(0.3, abs(vON.z)) * (A.z == 0.0 ? 1.0 : step(0.0, vOP.z * A.z)); }
    float d = abs(A.x < 0.5 ? shPoly(p, B.xy, B.zw, C.xy, C.zw) - A.w : shSeg(p, B.xy, B.zw));
    float hw = 0.0021;
    shutLine = max(shutLine, ok * (1.0 - smoothstep(hw - pix, hw + pix, d)));
    shutHalo = max(shutHalo, ok * (1.0 - smoothstep(hw, hw + 0.006 + pix, d)));
  }
}
`;
// the masks' part, compiled only into a paint that has masks (a program of its own), so every other car's paint
// shader is exactly what it was before the masks existed: no mask loop and no mask uniforms (64 vec4s a phone GPU's
// fragment uniform budget doesn't have to find)
const MASK_PARS = /* glsl */`
uniform vec4 uMask[${MAX_MASK * 4}];
uniform int uMaskN;
float paintMaskV = 0.0;
void paintMasks(float pix) {
  for (int k = 0; k < ${MAX_MASK}; k++) {
    if (k >= uMaskN) break;
    vec4 A = uMask[k * 4], B = uMask[k * 4 + 1], C = uMask[k * 4 + 2], D = uMask[k * 4 + 3];
    int plane = int(A.y + 0.5);
    float x = A.x > 0.5 ? abs(vOP.x) : vOP.x;
    vec2 p; float ok, w;
    if (plane == 0) { p = vOP.zy; w = vOP.x; ok = smoothstep(0.2, 0.35, abs(vON.x)) * (A.z == 0.0 ? 1.0 : step(0.0, vOP.x * A.z)); }
    else if (plane == 1) { p = vec2(x, vOP.z); w = vOP.y; ok = smoothstep(0.2, 0.35, vON.y); }
    else { p = vec2(x, vOP.y); w = vOP.z; ok = smoothstep(0.2, 0.35, max(abs(vON.z), -vON.y)) * (A.z == 0.0 ? 1.0 : step(0.0, vOP.z * A.z)); }
    ok *= step(D.x, w) * step(w, D.y);
    float e = A.w * 0.5 + pix;
    paintMaskV = max(paintMaskV, ok * smoothstep(e, -e, shPoly(p, B.xy, B.zw, C.xy, C.zw)));
  }
}
`;
// metallic paint: a base coat with flakes under a clear coat; the flakes are a per-pixel random tilt of the base
// layer's normal, hashed in the car's own space (so they stay put as you move) at about the size of a pixel
// coat and coatRough set the clear coat (default 1 and 0.03): the store's gloss, satin and pearl finishes use them
// o.lift may be per channel ([r, g, b], the OC Hypercar's factory silver drawn more neutral than its swatch).
// o.flakeMap (the OC Hypercar's pearl, 'high' only; ported from the unjudged G1 lane): a flake normal map this many px
// across (car-tex flakeNormal), tiled every o.flakeTile metres (default 0.05) under the clear coat, on top of the
// shader's own flake. Without them the material is exactly as before.
// o.bloom (the OC Hypercar): the share of its light the bloom pass counts, written to the frame's alpha (Game's bloom
// reads luminance x alpha). Its white body lit by the sun sits well over Ultra's 0.85 threshold, and bloomed as a halo
// round the whole car by day; at 0.3 only what is over about 2.8 (a sun glint in the clear coat) blooms. Every other
// material writes alpha 1, so the bloom is as it was for them.
// o.candy (cars pass 1, 2026-12-01: reds read pink from the chase camera by day on the realistic looks): the base layer's
// reflections (the sky and the sun on the colour coat, not the clear coat over it) tinted by this much toward the paint's
// own hue, as light that has passed through a tinted lacquer onto a metal base comes back the lacquer's colour; and the
// clear coat over it (its white glints and the pale sky's sheen at a grazing angle) at up to half its strength. Measured
// on the Rovente and the Rossini GT at the chase camera: the colour coat's sky alone turned the deck salmon, and the clear
// coat's sheen alone left the haunches pink. Without it the shader is exactly as before.
// o.cowl (the car graphics pass, 2026-12-07, the OC Hypercar): the environment's light on the bonnet's panels that face the
// cabin, just ahead of the windscreen, taken down: the game's sky map has no car in it, so the deck's ramp, which faces
// the driver and so the windscreen, the pillars and the roof behind it, mirrored the open sky behind the car and read
// white from the seat; a real one mirrors its own dark cabin. [zFoot, reach, k, halfWidth]: in the car's own space, at
// most k of the sky's light (diffuse and reflected, the clear coat's too) taken where the panel's normal faces back
// (+z), fading from z = zFoot forward over `reach` m, and inside |x| < halfWidth. The sun's direct light is whole.
const COWL_PARS = `uniform vec4 uCowl;
float cowlOcc() {
  float a = smoothstep( uCowl.x - uCowl.y, uCowl.x - 0.04, vOP.z ) * ( 1.0 - smoothstep( uCowl.x, uCowl.x + 0.06, vOP.z ) );
  float b = smoothstep( 0.05, 0.6, normalize( vON ).z );
  float c = 1.0 - smoothstep( uCowl.w - 0.15, uCowl.w, abs( vOP.x ) );
  return 1.0 - uCowl.z * a * b * c;
}
`;
const HOOD_PARS = `uniform vec4 uHood;
uniform float uHoodF;
float hoodK() { return ( 1.0 - smoothstep( uHood.x, uHood.x + 0.25, vOP.z ) ) * smoothstep( uHoodF - 0.1, uHoodF, vOP.z ) * smoothstep( 0.25, 0.5, normalize( vON ).y ); }
`;
// o.flop (the car graphics pass, 2026-12-07, the OC Hypercar's factory silver: the owner's guide shows its hood from the
// seat as shaded silver, the game drew it near white): a metallic paint's flop, the base coat darker where it is seen at
// a grazing angle (its flakes lie along the surface and send the light on, away from the eye), [floor, nv0, nv1, coat]:
// the colour coat's light (diffuse and its own reflections) times floor where the view meets the surface at N.V <= nv0,
// rising to full by nv1; and the clear coat's reflection of the sky there times coat (the owner's "subtle sky
// reflections": at N.V 0.2 to 0.3, where the seat sees the hood, the clear coat mirrored the bright low sky over the
// whole panel and washed it white), its glints of the sun (direct light) whole. On the toon (Retro) twin, which has no
// clear coat, the floor's factor in three bands. Without it the shader is exactly as before.
// o.hood (the hood, round 2, 2026-12-07, the OC Hypercar's factory silver: the owner's guide shows its hood from the seat
// as a sculpted, chrome-like silver, darker on its broad faces with bright sky on its crests, where the game's was a flat
// pale grey): on the bonnet's upward faces ahead of the windscreen ([z1, kBase, kSpec, coat, z0]: full forward of z = z1,
// gone 0.25 m behind it; full behind z = z0 if given, gone 0.1 m ahead of it (the nose, which the seat never sees, keeps
// the garage's look); and on faces whose normal is over 0.25 up), the colour coat's base times kBase (a deeper silver,
// so the sky in its reflections reads), its reflections of the sky times kSpec, and the clear coat's sky at a grazing
// angle at `coat` of full in place of the flop's (o.flop[3]): the crests, seen at a grazing angle from the seat, mirror the
// bright sky. On the toon (Retro) twin, which has no reflections to carry its highlights, half of kBase's darkening
// (the guide is a Retro frame: at the full 0.7 its band's p90 fell to 185, under the start's 198), and its faces that
// look straight up (the crests, the deck's top: what a silver mirrors the sky on) 1.22x as bright, one hard step, as a
// cel shader draws a sheen. Without it the shader is exactly as before.
// The eye's camera (the free cars' round 2, review): 1 while the game draws its main view from the seat or the hood
// camera, else 0 (Game.ts sets it around that one render; a live mirror zeroes it for its own, car-mirror.ts). The paint's
// near-eye terms (o.sky, o.night) take it, so they light the bonnet and fenders the driver sees and nothing else: Photo
// Mode's camera at 2 to 20 m, the chase and cinematic cameras, the garage's stage, the Pursuit rear view, the mirrors and
// the on-foot lots' parked car all draw the paint as before. (It was the distance alone, 3.5 to 5.5 m from any camera:
// Photo Mode at 3.5 m turned the Vela E's near fender, door and bumper into a grey chrome mirror)
export const EYE = { value: 0 };
/** the neon street's light on your car's paint (2026-12-22): how far in the city's night the car is, 0 to 1; set by the game for
 * the scene's render only (Game), 0 in the garage, the menu and on the freeway */
export const NEON = { value: 0 };
/** a liquid silver body after dark (paint's `liquid`; the OC Halo): how dark it is, set for the scene's render as NEON is */
export const LIQUID = { value: 0 };
// Silver has no colour of its own to light: lit flat it reads as white plaster, and the night's sky map alone leaves it navy.
// After dark it mirrors a street: a dark road under a thin bright horizon, lit columns along it that slide by as you drive,
// warm lamps between them, a deep blue sky over it all; and the wells' ice blue climbs the flanks from below.
const LIQUID_GLSL = `
          { float lqK = max( uNeon, uLiquid * 0.75 );
          if ( lqK > 0.001 ) {
            vec3 lqN = inverseTransformDirection( normal, viewMatrix ), lqV = inverseTransformDirection( normalize( vViewPosition ), viewMatrix );
            vec3 lqR = reflect( - lqV, lqN ), lqP = cameraPosition - vViewPosition * mat3( viewMatrix );
            float lqA = atan( lqR.x, lqR.z ) + ( lqP.x + lqP.z ) * 0.045, y = lqR.y;
            float c1 = pow( 0.5 + 0.5 * sin( lqA * 7.0 ), 5.0 ), c2 = pow( 0.5 + 0.5 * sin( lqA * 11.0 + 1.7 ), 9.0 ), c3 = pow( 0.5 + 0.5 * sin( lqA * 4.0 + 4.0 ), 3.0 );
            vec3 sky = mix( vec3( 0.17, 0.16, 0.34 ), vec3( 0.035, 0.05, 0.12 ), smoothstep( 0.0, 0.75, y ) );
            vec3 road = mix( vec3( 0.075, 0.085, 0.11 ), vec3( 0.012, 0.015, 0.022 ), smoothstep( 0.0, -0.5, y ) );
            vec3 lq = mix( road, sky, smoothstep( -0.03, 0.03, y ) );
            lq += vec3( 1.0, 0.93, 0.82 ) * 0.62 * exp( - pow( ( y - 0.035 ) / 0.035, 2.0 ) );
            float tall = smoothstep( -0.02, 0.05, y );
            lq += tall * ( vec3( 0.10, 0.62, 0.85 ) * c1 * ( 1.0 - smoothstep( 0.18, 0.5, y ) ) + vec3( 0.85, 0.18, 0.42 ) * c3 * 0.55 * ( 1.0 - smoothstep( 0.1, 0.36, y ) ) + vec3( 1.0, 0.72, 0.40 ) * c2 * 1.1 * ( 1.0 - smoothstep( 0.25, 0.62, y ) ) );
            float lqF = 0.72 + 0.28 * pow( 1.0 - clamp( dot( lqN, lqV ), 0.0, 1.0 ), 3.0 );
            // (from the seat the bonnet is seen along its own length, all of it at the horizon's angle: the lit columns and the
            // lamp line there would lie over the whole of it as one pale strip. It keeps the road's dark and a third of them)
            float lqE = clamp( uEye, 0.0, 1.0 ) * ( 1.0 - smoothstep( 3.0, 5.0, length( vViewPosition ) ) );
            lq = mix( lq, road + 0.22 * lq, lqE ); lqF *= 1.0 - 0.45 * lqE; outgoingLight *= 1.0 - 0.55 * lqE * min( lqK, 1.0 );
            outgoingLight += lqK * ( 1.0 - 0.9 * shutLine ) * lqF * ( lq * 0.62 + vec3( 0.05, 0.34, 0.62 ) * smoothstep( 0.62, 0.2, vOP.y ) * ( 0.25 + 0.75 * smoothstep( 0.35, -0.5, lqN.y ) ) * 0.5 );
          } }`;
export function paint(hex: number, q: Quality, lines: ShutLine[] = [], o: { flake?: number; metal?: number; rough?: number; coat?: number; coatRough?: number; key?: string; masks?: PaintMask[]; env?: number; lift?: number | [number, number, number]; flakeMap?: number; flakeTile?: number; bloom?: number; candy?: number; retroCandy?: [number, number, number, number, number, number, number] | [number, number, number, number, number, number, number, number, number]; retroForm?: [number, number, number, number]; flop?: [number, number, number, number]; flopRetro?: [number, number, number, number, number, number, number, number]; flopTint?: number; cowl?: [number, number, number, number]; hood?: [number, number, number, number] | [number, number, number, number, number]; sky?: [number, number, number, number]; night?: number; liquid?: boolean } = {}) {
  const key = 'paint' + hex + q + (o.key ?? '') + JSON.stringify(lines) + JSON.stringify(o);
  return once(key, () => {
    const m = new THREE.MeshPhysicalMaterial({
      color: hex, metalness: o.metal ?? 0.62, roughness: o.rough ?? 0.36, clearcoat: o.coat ?? 1, clearcoatRoughness: o.coatRough ?? 0.03, envMapIntensity: o.env ?? 1,
      clearcoatNormalMap: X.peelNormal(S(q, 256, 128)), clearcoatNormalScale: new THREE.Vector2(0.05, 0.05),
    });
    const peel = m.clearcoatNormalMap!.clone(); peel.repeat.set(4, 4); peel.needsUpdate = true; m.clearcoatNormalMap = peel;
    if (o.flakeMap) {
      const ft = X.flakeNormal(o.flakeMap).clone(); ft.repeat.setScalar(1 / (o.flakeTile ?? 0.05)); ft.anisotropy = 8; ft.needsUpdate = true;
      m.normalMap = ft; m.normalScale = new THREE.Vector2(0.55, 0.55);
    }
    m.name = 'paint';
    const masks = o.masks ?? [], M = masks.length > 0;
    // lift (the OC Hypercar, M1b): the base coat drawn this much lighter than its colour (linear, capped at 0.97), in the
    // shader so it holds when the game repaints the material (PlayerCar.setPaint); without it the shader is unchanged
    const L = o.lift !== undefined && (Array.isArray(o.lift) || o.lift !== 1), lv = Array.isArray(o.lift) ? o.lift : [o.lift ?? 1, o.lift ?? 1, o.lift ?? 1];
    const CA = (o.candy ?? 0) > 0, RC = CA && !!o.retroCandy, FL = !!o.flop, FT = FL && CA && (o.flopTint ?? 0) > 0, CW = !!o.cowl, HD = !!o.hood && FL, SK = !!o.sky, NT = (o.night ?? 0) > 0;
    const uniforms = { uShut: { value: packShut(lines) }, uShutN: { value: Math.min(MAX_SHUT, lines.length) }, uFlake: { value: q === 'high' ? (o.flake ?? 0.15) : 0 },
      ...(L ? { uLift: { value: new THREE.Vector3(lv[0], lv[1], lv[2]) } } : {}),
      ...(FL ? { uFlop: { value: new THREE.Vector4(...o.flop!) }, uFlopRetro: { value: new THREE.Vector4(...(o.flopRetro?.slice(0, 4) ?? [0, 0, 0.97, 0.97]) as [number, number, number, number]) }, uFlopRetro2: { value: new THREE.Vector4(...(o.flopRetro?.slice(4) ?? [3, 1, o.flop![1], o.flop![2]]) as [number, number, number, number]) } } : {}),
      ...(FT ? { uFlopTint: { value: o.flopTint! } } : {}),
      ...(CW ? { uCowl: { value: new THREE.Vector4(...o.cowl!) } } : {}),
      ...(HD ? { uHood: { value: new THREE.Vector4(o.hood![0], o.hood![1], o.hood![2], o.hood![3]) }, uHoodF: { value: o.hood![4] ?? -99 } } : {}),
      ...(M ? { uMask: { value: packMask(masks) }, uMaskN: { value: Math.min(MAX_MASK, masks.length) } } : {}),
      ...(SK ? { uSky: { value: new THREE.Vector4(...o.sky!) } } : {}),
      uNeon: NEON, ...(o.liquid ? { uLiquid: LIQUID } : {}),
      ...(SK || NT ? { uEye: EYE } : {}),
      ...(CA ? { uCandy: { value: o.candy! }, uCandyTint: { value: candyTint(hex) } } : {}),
      ...(RC ? { uRetroCandy: { value: new THREE.Vector4(...o.retroCandy!.slice(0, 4) as [number, number, number, number]) }, uRetroCandyBand: { value: new THREE.Vector2(o.retroCandy![4], o.retroCandy![6]) },
        uRetroCandyTint: { value: candyTint(hex).multiply(new THREE.Vector3(1, o.retroCandy![5], o.retroCandy![5])) },
        uRetroCandyTail: { value: new THREE.Vector2(o.retroCandy![7] ?? 0, o.retroCandy![8] ?? 0) },
        uRetroCandyForm: { value: new THREE.Vector4(...(o.retroForm ?? [o.retroCandy![0], o.retroCandy![1], 2, 1])) } } : {}) };
    (m.userData as { uniforms: typeof uniforms }).uniforms = uniforms;
    const BL = o.bloom !== undefined && o.bloom < 1;
    patch(m, 'paint' + q + (M ? '+mask' : '') + (L ? '+lift' : '') + (BL ? '+bloom' + o.bloom : '') + (CA ? '+candy' : '') + (RC ? '+rcandy' : '') + (FL ? '+flop' : '') + (FT ? '+ftint' : '') + (CW ? '+cowl' : '') + (HD ? '+hood' : '') + (SK ? '+sky' : '') + (NT ? '+night' + o.night : '') + (o.liquid ? '+liquid' : ''), (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vOP;\nvarying vec3 vON;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position; vON = normal;' + (FL && !RC ? '\nvEyeO = ( cameraPosition - modelMatrix[3].xyz ) * mat3( modelMatrix );' : ''));
      if (FL && !RC) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vEyeO;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + PAINT_PARS + (M ? MASK_PARS : '') + (L ? 'uniform vec3 uLift;\n' : '') + (CA ? 'uniform float uCandy;\nuniform vec3 uCandyTint;\n' : '') + (RC ? '#define RETRO_SPEC_SEP\nuniform vec4 uRetroCandy;\nuniform vec2 uRetroCandyBand;\nuniform vec3 uRetroCandyTint;\nuniform vec2 uRetroCandyTail;\nuniform vec4 uRetroCandyForm;\n' : '') + (FL ? 'uniform vec4 uFlop;\n' : '') + (FL && !RC ? 'uniform vec4 uFlopRetro;\nuniform vec4 uFlopRetro2;\nvarying vec3 vEyeO;\nfloat flopOut() { return 1.0 - step( abs( vEyeO.x ), 0.8 ) * step( -1.0, vEyeO.z ) * step( vEyeO.z, 0.7 ) * step( vEyeO.y, 1.4 ); }\n' : '') + (FT ? 'uniform float uFlopTint;\n' : '') + (CW ? COWL_PARS : '') + (HD ? HOOD_PARS : '') + (SK ? 'uniform vec4 uSky;\n' : '') + (SK || NT ? 'uniform float uEye;\n' : ''))
        .replace('#include <color_fragment>', `#include <color_fragment>${L ? `
          diffuseColor.rgb = min(diffuseColor.rgb * uLift, vec3(0.97));` : ''}${HD ? `
          float hoodW = hoodK();
          #ifdef STANDARD
          diffuseColor.rgb *= mix( 1.0, uHood.y, hoodW );
          #else
          diffuseColor.rgb *= mix( 1.0, 0.5 + 0.5 * uHood.y, hoodW );
          #endif` : ''}
          float pixW = length(fwidth(vOP)) * 0.7 + 1e-5;
          shutLines(pixW);
          diffuseColor.rgb *= (1.0 - 0.94 * shutLine) * (1.0 - 0.3 * shutHalo);` + (M ? `
          paintMasks(pixW);
          if (paintMaskV > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.016, 0.017, 0.019), paintMaskV);` : ''));
      // the masked regions: gloss black (no metal, a slightly rougher base, a softer clear coat, no flake)
      if (M) sh.fragmentShader = sh.fragmentShader
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          if (paintMaskV > 0.0) roughnessFactor = mix(roughnessFactor, 0.42, paintMaskV);`)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
          if (paintMaskV > 0.0) metalnessFactor = mix(metalnessFactor, 0.0, paintMaskV);`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          if (uFlake > 0.0) {
            vec3 fp = vOP * 2400.0;
            vec3 fw3 = fwidth(fp); float fpx = max(max(fw3.x, fw3.y), fw3.z);
            float lv = max(0.0, log2(max(fpx, 1e-4)) + 0.6); float l0 = floor(lv); float lt = lv - l0;
            vec3 h0 = flakeHash(floor(fp / exp2(l0))) * 2.0 - 1.0;
            vec3 h1 = flakeHash(floor(fp / exp2(l0 + 1.0)) + 17.0) * 2.0 - 1.0;
            vec3 fh = mix(h0, h1, lt);
            float fk = uFlake * pow(exp2(l0), -1.2);
            normal = normalize(normal + normalize(normalMatrix * fh) * fk * length(fh) * (1.0 - ${M ? 'max(shutLine, paintMaskV)' : 'shutLine'}));
          }`)
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>${M ? `
          if (paintMaskV > 0.0) material.clearcoat *= 1.0 - 0.6 * paintMaskV;` : ''}
          material.clearcoat *= 1.0 - shutLine;
          material.roughness = mix(material.roughness, 0.9, shutLine);`);
      // (the colour coat's reflections, direct and from the sky, summed, before the clear coat is laid over them; a shut
      // line's dark gap and a gloss-black mask keep their own. At the physical shader's transmission chunk, which the
      // toon shader doesn't have: the Retro style (render/style.ts hookFits) still carries this paint's patch over to
      // its cel-shaded twin, so Retro Low's paint is exactly as it was)
      if (CA) sh.fragmentShader = sh.fragmentShader.replace('#include <transmission_fragment>', `#include <transmission_fragment>
          #ifdef STANDARD
          float candyA = uCandy * (1.0 - shutLine)${M ? ' * (1.0 - paintMaskV)' : ''};
          totalSpecular *= mix(vec3(1.0), uCandyTint, candyA);
          #ifdef USE_CLEARCOAT
          material.clearcoat *= 1.0 - 0.5 * candyA;
          #endif
          #endif`);
      // (the cars pass, 2026-12-16: the candy on Retro, the factory paint's o.retroCandy only, the Rovente's Scarlatta Crimson.
      // The candy above is at the physical shader's transmission chunk, which the toon twin lacks, so on Retro Low the paint
      // was its base colour under the toon's one lit band, its near-blacks' lift (style.ts POSTER, 0.04 on green and blue)
      // turning the crimson a light scarlet: from the hood camera one flat slab (bonnet luminance p10/p90 83/85). Here, on
      // the toon twin only: its light taken through the coat's own hue (the red channel times the swatch's hue, so the
      // lift's grey goes), in bands by how squarely the panel faces the eye: deep where it faces it (x), lighter toward a
      // grazing angle (y), between N.V z and w, in uRetroCandyBand.x steps, uRetroCandyBand.y the night's gain. A shut line
      // and a gloss-black mask keep their own. Ultra's physical material compiles without it (STANDARD))
      // (the review's repair, 2026-12-16: the sun's hard glint (style.ts RE_Direct_Toon) was in the light the candy took
      // its red from, so at sunset it came out a clipped neon pink oval on the bonnet, (232,190,166) -> (255,9,60). Now
      // RETRO_SPEC_SEP keeps the glint apart and it is laid back over the candy untinted, as a clear coat's reflection. And
      // the narrow rim of sky at the crests (N.V under 0.06, one hard step) is gone: from the chase camera it drew a broken
      // one-pixel white dash along both haunches, and from the hood camera white flecks on the bonnet's far edge; softened
      // by a smoothstep it still left a pink sliver there, and the panels read without it (the review's sunset frames))
      // (cars round 2, 2026-12-16, the owner: "The Rovente's tail reads nearly maroon-black from behind on Retro". The tail
      // faces the chase camera squarely, so it took the deepest band (x), and it faces away from the sun, so its light is
      // the shade's: (146,23,32) before the candy, (89,3,9) with it. The faces that look back (the car's +z, eased in
      // from 0.45 to 0.75 of the normal) now take uRetroCandyTail.x of their light, not the band's, and at night
      // uRetroCandyTail.y in place of the body's night gain (the chevrons' own red on the panel round them): the owner's
      // red tail again, by day (152,3,21) and at night a step over the lit haunches. The rest of the car keeps its bands)
      // (cars round 2, the audit's target for the bonnet from the hood camera, a luminance spread over 20 where round 1 left
      // 6 (33/36/39): near the eye (3.5 m, easing out by 5.5 m: the hood camera's and the seat's bonnet, not the chase
      // camera's car) the bands run from uRetroCandyForm.x (deep) to .y (light) in place of the body's, and the crest, the
      // faces within acos(.z) of straight up, takes .w more: the bonnet reads as a crowned dome over its bands (27/38/48).
      // The candy's own hue throughout, the glint laid on after it as before (no pink); without o.retroForm the near
      // bands are the body's)
      if (RC) sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `#ifndef STANDARD
          {
            float rcA = uCandy * ( 1.0 - ${M ? 'max( shutLine, paintMaskV )' : 'shutLine'} );
            float rcNV = saturate( dot( normal, geometryViewDir ) );
            float rcS = smoothstep( uRetroCandy.z, uRetroCandy.w, rcNV );
            rcS = floor( rcS * uRetroCandyBand.x + 0.5 ) / uRetroCandyBand.x;
            float rcT = uRetroCandyTail.x > 0.0 ? smoothstep( 0.45, 0.75, normalize( vON ).z ) : 0.0;
            float rcN = 1.0 + mix( uRetroCandyBand.y, uRetroCandyTail.y, rcT ) * saturate( uRetroFloor.b * 4.0 );
            float rcNear = 1.0 - smoothstep( 3.5, 5.5, length( vViewPosition ) );
            float rcK = mix( mix( uRetroCandy.y, uRetroCandy.x, rcS ), mix( uRetroCandyForm.y, uRetroCandyForm.x, rcS ) * mix( 1.0, uRetroCandyForm.w, step( uRetroCandyForm.z, normalize( vON ).y ) ), rcNear );
            vec3 rcC = outgoingLight.r * uRetroCandyTint * mix( rcK, uRetroCandyTail.x, rcT ) * rcN;
            outgoingLight = mix( outgoingLight, rcC, rcA ) + reflectedLight.directSpecular;
          }
          #endif
          #include <opaque_fragment>`);
      // (the flop: the colour coat's light only, before the clear coat is laid over it, on the realistic looks; on the toon
      // twin, which has no clear coat, the whole of its light, in three bands; a shut line and a gloss-black mask keep
      // their own)
      // (the cars pass, 2026-12-16, the Rovente's: o.flopTint, a candy paint's clear coat at a grazing angle mirroring the
      // sky through the candy's hue by this much, so the bonnet from the seat reads crimson, not the pale sky's pink; and a
      // paint with the Retro candy (RC) keeps its own bands on Retro, so the flop's toon bands are left off it)
      // (cars round 2, 2026-12-16, the audit's item 6: on Retro Low the OC Hypercar's silver broke into blotchy patches by
      // day, the toon flop's three bands cut along the skin's facets and the hood's crest step at vON.y 0.97 a pale Y over
      // the bonnet from the hood camera (476 tones, the top three 35 %), and it glowed periwinkle at night, the bonnet
      // (76,91,127) over a road at (36,40,49). With the eye outside the cabin (vEyeO, the camera in the paint's own space:
      // the hood and chase cameras), o.flopRetro: the flop's normal half way to straight up where the panel faces up, so its
      // bands follow the bonnet's crown and not its facets, its bands between N.V 0.2 and 0.75, the crest eased in over
      // vON.y 0.94 to 0.995, and at night its light half way to grey and 0.68 as bright (the bonnet (62,68,83)). From the
      // seat (the eye in the cabin) none of it applies, so the hood band the owner tuned on 2026-12-07 is as it was. The
      // toon twin only (Ultra compiles none of it: STANDARD); without o.flopRetro the uniforms keep the old bands)
      if (FL) sh.fragmentShader = sh.fragmentShader.replace('#include <transmission_fragment>', `#include <transmission_fragment>
          #ifdef STANDARD
          {
            float flopK = mix( uFlop.x, 1.0, smoothstep( uFlop.y, uFlop.z, saturate( dot( normal, geometryViewDir ) ) ) );
            flopK = mix( flopK, 1.0, ${M ? 'max( shutLine, paintMaskV )' : 'shutLine'} );
            totalDiffuse *= flopK; totalSpecular *= flopK;
            #ifdef USE_CLEARCOAT
            clearcoatSpecularIndirect *= mix( mix( uFlop.w, 1.0, smoothstep( uFlop.y, uFlop.z, saturate( dot( normal, geometryViewDir ) ) ) ), 1.0, ${M ? 'max( shutLine, paintMaskV )' : 'shutLine'} );${FT ? `
            clearcoatSpecularIndirect *= mix( vec3( 1.0 ), uCandyTint, uFlopTint * ( 1.0 - smoothstep( uFlop.y, uFlop.z, saturate( dot( normal, geometryViewDir ) ) ) ) * ( 1.0 - ${M ? 'max( shutLine, paintMaskV )' : 'shutLine'} ) );` : ''}
            #endif
          }
          #endif`).replace('#include <opaque_fragment>', RC ? '#include <opaque_fragment>' : `#ifndef STANDARD
          {
            float flopO = flopOut();
            vec3 flopN = normalize( normalMatrix * mix( normalize( vON ), vec3( 0.0, 1.0, 0.0 ), flopO * uFlopRetro.x * smoothstep( 0.5, 0.85, normalize( vON ).y ) ) );
            float flopS = smoothstep( mix( uFlop.y, uFlopRetro2.z, flopO ), mix( uFlop.z, uFlopRetro2.w, flopO ), saturate( dot( flopO * uFlopRetro.x > 0.0 ? flopN : normal, geometryViewDir ) ) );
            float flopQ = mix( 3.0, uFlopRetro2.x, flopO );
            flopS = flopQ > 0.5 ? floor( flopS * flopQ + 0.5 ) / flopQ : flopS;
            outgoingLight *= mix( mix( uFlop.x, 1.0, flopS ), 1.0, ${M ? 'max( shutLine, paintMaskV )' : 'shutLine'} );
            float flopNt = flopO * saturate( uRetroFloor.b * 4.0 );
            outgoingLight = mix( outgoingLight, vec3( dot( outgoingLight, vec3( 0.2126, 0.7152, 0.0722 ) ) ), uFlopRetro.y * flopNt ) * mix( 1.0, uFlopRetro2.y, flopNt );
          }
          #endif
          #include <opaque_fragment>`);
      // (the cowl: the sky's light on the bonnet just ahead of the windscreen, where its panels face the cabin, taken down)
      if (CW) sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
          float cowlK = cowlOcc();
          reflectedLight.indirectDiffuse *= cowlK; reflectedLight.indirectSpecular *= cowlK;`).replace('#include <transmission_fragment>', `#include <transmission_fragment>
          #if defined( STANDARD ) && defined( USE_CLEARCOAT )
          clearcoatSpecularIndirect *= cowlK;
          #endif`);
      // (the hood: its sky's reflections and the clear coat's at a grazing angle, on the realistic looks)
      if (HD) sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
          reflectedLight.indirectSpecular *= mix( 1.0, uHood.z, hoodW );`).replace('#include <transmission_fragment>', `#include <transmission_fragment>
          #if defined( STANDARD ) && defined( USE_CLEARCOAT )
          {
            float hoodS = smoothstep( uFlop.y, uFlop.z, saturate( dot( normal, geometryViewDir ) ) );
            clearcoatSpecularIndirect *= mix( 1.0, uHood.z * mix( uHood.w, 1.0, hoodS ) / mix( uFlop.w, 1.0, hoodS ), hoodW * ( 1.0 - ${M ? 'max( shutLine, paintMaskV )' : 'shutLine'} ) );
          }
          #endif`).replace('#include <opaque_fragment>', `#ifndef STANDARD
          outgoingLight *= mix( 1.0, 1.22, hoodW * mix( step( 0.97, normalize( vON ).y ), uFlopRetro.z < uFlopRetro.w ? smoothstep( uFlopRetro.z, uFlopRetro.w, normalize( vON ).y ) : step( uFlopRetro.w, normalize( vON ).y ), flopOut() ) * ( 1.0 - ${M ? 'max( shutLine, paintMaskV )' : 'shutLine'} ) );
          #endif
          #include <opaque_fragment>`);
      if (BL) sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
          gl_FragColor.a = ${o.bloom!.toFixed(3)};`);
      // (o.sky, the Vela E's factory white, the free cars' round 2: on Ultra by day its bonnet from the hood camera drew
      // as a flat white sheet, luminance p5-p95 237-240: a white in the sun sits on the tone curve's shoulder, where the
      // clear coat's faint sky (about 5 % at that angle) and the bloom's glow over it vanish. Within 3.5 m of the eye,
      // easing out by 5.5 m, from the seat and hood cameras only (EYE), by day only (the sky's light on it), the base is kept
      // at x and the clear coat's reflection added at y, its colour z of the way from grey to the sky's own and w as
      // bright where it sees the high sky (the bonnet near the glass) as toward the horizon, so the bonnet shows the
      // sky's gradient and, at its front edge, the horizon line; and there it gives the bloom 0.3 of its light (o.bloom).
      // Realistic looks only: Retro's toon twin has no clear coat)
      if (SK) sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `#if defined( STANDARD ) && defined( USE_CLEARCOAT ) && defined( USE_ENVMAP )
          {
            float skyK = uEye * ( 1.0 - smoothstep( 3.5, 5.5, length( vViewPosition ) ) ) * smoothstep( 0.03, 0.15, dot( iblIrradiance * RECIPROCAL_PI, vec3( 0.2126, 0.7152, 0.0722 ) ) ) * ( 1.0 - ${M ? 'max( shutLine, paintMaskV )' : 'shutLine'} );
            vec3 skyW = inverseTransformDirection( reflect( - geometryViewDir, geometryClearcoatNormal ), viewMatrix );
            vec3 skyC = mix( vec3( dot( clearcoatRadiance, vec3( 0.2126, 0.7152, 0.0722 ) ) ), clearcoatRadiance, uSky.z ) * mix( 1.0, uSky.w, smoothstep( 0.05, 0.5, skyW.y ) );
            outgoingLight = mix( outgoingLight, outgoingLight * uSky.x + skyC * uSky.y, skyK );
          }
          #endif
          #include <opaque_fragment>`).replace('#include <dithering_fragment>', `#include <dithering_fragment>
          #if defined( STANDARD ) && defined( USE_CLEARCOAT )
          gl_FragColor.a = mix( gl_FragColor.a, 0.3, uEye * ( 1.0 - smoothstep( 3.5, 5.5, length( vViewPosition ) ) ) );
          #endif`);
      // (o.night, the free cars' factory paints, the free cars' round 2, audit item 13: on Ultra at night the bonnet from
      // the hood camera drew black, the Rossini GT's (11, 2, 1): the night sky's light on it is next to nothing and no lamp
      // reaches it. Within 3.5 m of the eye, easing out by 5.5 m, from the seat and hood cameras only (EYE), where the
      // sky's light on it is a night's (iblIrradiance, about 0.002 against a day's over 0.15), its colour is lit at this
      // share, a little more where it faces up, so the bonnet reads as red, blue or yellow paint under the streetlights.
      // Realistic looks only: Retro has its own night)
      if (NT) sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `#if defined( STANDARD ) && defined( USE_ENVMAP )
          {
            float ntK = uEye * ( 1.0 - smoothstep( 3.5, 5.5, length( vViewPosition ) ) ) * ( 1.0 - smoothstep( 0.02, 0.1, dot( iblIrradiance * RECIPROCAL_PI, vec3( 0.2126, 0.7152, 0.0722 ) ) ) ) * ( 1.0 - ${M ? 'max( shutLine, paintMaskV )' : 'shutLine'} );
            outgoingLight += diffuseColor.rgb * ${o.night!.toFixed(3)} * ( 0.55 + 0.45 * inverseTransformDirection( normal, viewMatrix ).y ) * ntK;
          }
          #endif
          #include <opaque_fragment>`);
      // The neon street on the paint (the owner's reference: the car's paint is one of the brightest things in the frame).
      // The walls of signs on both sides light its own colour, and its lacquer carries cyan on one flank and magenta on
      // the other, sliding along as the signs go by. Both looks; nothing at 0.
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNeon;' + (o.liquid ? '\nuniform float uLiquid;' : '')).replace('#include <opaque_fragment>', (o.liquid ? LIQUID_GLSL : '') + `
          if ( uNeon > 0.001 ) {
            vec3 neN = inverseTransformDirection( normal, viewMatrix ), neV = inverseTransformDirection( normalize( vViewPosition ), viewMatrix );
            vec3 neR = reflect( - neV, neN ), neP = cameraPosition - vViewPosition * mat3( viewMatrix );
            float neF = pow( 1.0 - clamp( dot( neN, neV ), 0.0, 1.0 ), 2.5 );
            float neS = 0.5 + 0.5 * sin( neR.x * 3.1 + neR.z * 2.3 + ( neP.x + neP.z ) * 0.16 );
            float neB = smoothstep( -0.15, 0.25, neR.y ) * ( 1.0 - smoothstep( 0.35, 0.85, neR.y ) );   // the signs stand low on both sides, the open sky over them
            vec3 neC = mix( vec3( 0.05, 0.75, 0.95 ), vec3( 1.0, 0.10, 0.34 ), smoothstep( 0.35, 0.65, neS ) );
            float neK = uNeon * ( 1.0 - 0.9 * shutLine );
            outgoingLight += neK * ( diffuseColor.rgb * vec3( 1.0, 0.95, 0.88 ) * ${o.liquid ? '0.05' : '1.0'} * ( 0.30 + 0.16 * clamp( neN.y, 0.0, 1.0 ) ) + neC * neB * ( 0.006 + 0.13 * neF )${o.liquid ? ' * ( 1.0 - 0.7 * clamp( uEye, 0.0, 1.0 ) * ( 1.0 - smoothstep( 3.0, 5.0, length( vViewPosition ) ) ) )' : ''} );
          }
          #include <opaque_fragment>`);
    });
    return withAO(m, 0.2);
  });
}
// the paint's hue at full strength: its linear colour over its largest channel (a red's (1, 0.01, 0.03)); a grey is white
function candyTint(hex: number) {
  const c = new THREE.Color(hex), k = Math.max(c.r, c.g, c.b, 1e-4);
  return new THREE.Vector3(c.r / k, c.g / k, c.b / k);
}
export function setShutLines(m: THREE.Material, lines: ShutLine[]) {
  const u = (m.userData as { uniforms?: { uShut: { value: THREE.Vector4[] }; uShutN: { value: number } } }).uniforms;
  if (!u) return;
  u.uShut.value = packShut(lines); u.uShutN.value = Math.min(MAX_SHUT, lines.length);
}

// ------------------------------------------------------------------------------------------------ running gear
// tint: a darker rubber (the OC Hypercar's black-on-black wheels); the other cars take the map as it is
export function tyre(q: Quality, treadV: [number, number], tint?: number) {
  return once('tyre' + q + treadV.join() + (tint === undefined ? '' : 't' + tint), () => {
    const t = X.tyreMaps(S(q, 1024, 512), treadV);
    const m = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, normalScale: new THREE.Vector2(0.8, 0.8), roughnessMap: t.roughnessMap, roughness: 1, envMapIntensity: 0.7 });
    if (tint !== undefined) m.color.set(tint);
    return withAO(Object.assign(m, { name: 'tyre' }));
  });
}
// a machined face: bright, concentric lathe marks (UV u runs round the wheel), anisotropic along them
// (the car graphics pass, 2026-12-07, the trailer's Tempesta drift, seed 305: as the car flicked into the slide at
// sunrise, the sun's glint in the left rear rim's lip, along the anisotropic streak 'high' draws, ran far over Ultra's
// bloom threshold and the bloom's chain spread it into a hard white square for four frames; hiding the lip, or drawing it
// without the anisotropy, took the square away. The lip's light is now capped at GLINT_CAP (linear): a sun glint still
// blooms, as a soft glow, and nothing under the cap changes)
const GLINT_CAP = 6;
export function machined(q: Quality) {
  return once('machined' + q, () => {
    const t = X.brushedMaps(S(q, 512, 256));
    const rough = t.roughnessMap!.clone(); rough.repeat.set(1, 30); rough.needsUpdate = true;
    const nm = t.normalMap.clone(); nm.repeat.set(1, 30); nm.needsUpdate = true;
    const m = Object.assign(new THREE.MeshPhysicalMaterial({ color: 0xd6d9dd, metalness: 1, roughness: 1.0, roughnessMap: rough, normalMap: nm, normalScale: new THREE.Vector2(0.08, 0.08), anisotropy: q === 'high' ? 0.85 : 0, clearcoat: 0.6, clearcoatRoughness: 0.08 }), { name: 'machined' });
    patch(m, 'glintCap', (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight = min( outgoingLight, vec3( ${GLINT_CAP.toFixed(1)} ) );\n#include <opaque_fragment>`); });
    return withAO(m);
  });
}
// o.gun (the OC Hypercar's rims, 2026-11-23: in the game they read bright silver, the rim's barrel and lip mirroring the
// sky at a glancing angle, where the references have dark gunmetal): less metal, a satin coat and a calmer sky
// o.paint (the Folata's factory rims, cars pass 1): a solid gloss paint, not a metallic: a white that stays white
// o.gloss (the cars pass, 2026-12-16, the OC Hypercar's black multi-spoke rims): the gunmetal under a full, glassy clear
// coat, so a stage's soft panels and the sky lay a streak along each spoke; at 0.35 and 0.18 rough the rims, the tyres
// and the arch merged into one black disc on the garage stage (front wheel luminance p50 5). Same black, same metal.
export function rimPaint(color = 0x2b2d31, rough = 0.42, o: { gun?: boolean; paint?: boolean; gloss?: boolean } = {}) {
  return once('rimpaint' + color + (rough === 0.42 ? '' : 'r' + rough) + (o.gun ? 'gun' : '') + (o.paint ? 'paint' : '') + (o.gloss ? 'gloss' : ''), () => withAO(Object.assign(new THREE.MeshPhysicalMaterial(o.gun
    ? { color, metalness: 0.55, roughness: rough, clearcoat: o.gloss ? 1 : 0.35, clearcoatRoughness: o.gloss ? 0.05 : 0.18, envMapIntensity: o.gloss ? 1 : 0.55 }
    : o.paint ? { color, metalness: 0.05, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.05 }
    : { color, metalness: 0.75, roughness: rough, clearcoat: 0.7, clearcoatRoughness: rough < 0.3 ? 0.04 : 0.12 }), { name: 'rimpaint' })));
}
// tint: a dark grey carbon-ceramic disc (the OC Hypercar), so the wheel's face reads black through the spokes
export function disc(q: Quality, tint?: number) {
  return once('disc' + q + (tint === undefined ? '' : 't' + tint), () => {
    const t = X.discMaps(S(q, 512, 256));
    const m = new THREE.MeshStandardMaterial({ map: t.map, roughnessMap: t.roughnessMap, normalMap: t.normalMap, roughness: 1, metalness: 0.25 });
    if (tint !== undefined) { m.color.set(tint); m.metalness = 0.1; }
    return withAO(Object.assign(m, { name: 'disc' }));
  });
}
/** a caliper in bare brushed metal rather than paint (the Founders Collection's brushed silver) */
export function caliperMetal(color = 0xc6cacf) {
  return once('caliperMetal' + color, () => withAO(Object.assign(new THREE.MeshPhysicalMaterial({ color, roughness: 0.36, metalness: 0.92, clearcoat: 0.25, clearcoatRoughness: 0.3 }), { name: 'caliper' })));
}
export function caliper(color = 0xe0a800) {
  return once('caliper' + color, () => withAO(Object.assign(new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.08 }), { name: 'caliper' })));
}

// ------------------------------------------------------------------------------------------------ lamps and grilles
export function emissive(name: string, color: number, intensity: number, base = 0x111111) {
  return once('emis' + name + color + intensity, () => Object.assign(new THREE.MeshStandardMaterial({ color: base, emissive: color, emissiveIntensity: intensity, roughness: 0.3 }), { name: 'emissive-' + name }));
}
// an LED strip (the OC Hypercar's ice blue): emissive through a core-and-halo map across the strip's width (v), well
// over the bloom pass's threshold (0.92) on High and Ultra; the phone tier (Low and Medium, no bloom) runs it dimmer
// (2026-11-23, the owner's crop: a strip 6 to 16 mm wide is under a pixel from the chase camera and most outside ones,
// and drew as a dotted line that shimmered as the car moved. Each ribbon vertex carries 'across', its half-width vector
// from the strip's centre line (car-body ledStrip); the vertex shader widens the strip to at least LED_MIN_PX on screen
// and dims its glow by the square root of the widening, so a far strip reads as one steady thin line. ledScreen keeps
// the shader's resolution in step with whatever it is drawn into)
const LED_MIN_PX = 1.25;
export function led(core: number, halo: number, q: Quality, edge = halo) {
  return once('led' + core + halo + 'e' + edge + q, () => {
    const m = Object.assign(new THREE.MeshStandardMaterial({
      color: 0x0a0e13, emissive: 0xffffff, emissiveMap: X.ledTex(core, halo, edge), emissiveIntensity: q === 'high' ? 2.8 : 1.7, roughness: 0.25, metalness: 0,
    }), { name: 'led' });
    const uRes = { value: new THREE.Vector2(1280, 720) };
    m.userData.ledRes = uRes;
    patch(m, 'ledmin', (sh) => {
      sh.uniforms.uLedRes = uRes;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 across;\nuniform vec2 uLedRes;\nvarying float vLedFade;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vLedFade = 1.0;
          if (dot(across, across) > 0.0) {
            vec4 pa = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0), pc = projectionMatrix * modelViewMatrix * vec4(transformed - across, 1.0);
            vec2 d = (pa.xy / max(pa.w, 1e-5) - pc.xy / max(pc.w, 1e-5)) * 0.5 * uLedRes;
            float k = clamp(${(LED_MIN_PX / 2).toFixed(3)} / max(length(d), 1e-4), 1.0, 12.0);
            transformed = transformed - across + across * k;
            vLedFade = inversesqrt(k);
          }`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vLedFade;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vLedFade;');
    });
    return m;
  });
}
// keep an LED mesh's minimum width in pixels of whatever it is drawn into (the canvas, a post target, the probe)
export function ledScreen(mesh: THREE.Mesh) {
  const u = ((mesh.material as THREE.Material).userData as { ledRes?: { value: THREE.Vector2 } }).ledRes;
  if (!u || !mesh.geometry.getAttribute('across')) return;
  mesh.onBeforeRender = (r) => { const t = r.getRenderTarget(); if (t) u.value.set(t.width, t.height); else r.getDrawingBufferSize(u.value); };
}
// the OC Hypercar's hex mesh on 'high' (judge round 1): opaque, its cell walls drawn by the honeycomb map as colour
// rather than cut by alpha. The alpha-tested mesh's walls, about a sixth of each cell, average under the mips to an
// alpha under the test, so at any distance it vanished into the black behind it; drawn as colour the walls average
// to a dark grey with a pattern that holds. tile: metres per 8 cells (0.16: 2 cm cells)
export function hexMeshOC(tile = 0.16, color = 0x3a3e44) {
  return once('hexOC' + tile + color, () => {
    const h = X.honeycombMaps(512);
    const a = h.alphaMap.clone(), n = h.normalMap.clone();
    for (const t of [a, n]) { t.repeat.set(1 / tile, 1 / tile); t.anisotropy = 8; t.needsUpdate = true; }
    return withAO(Object.assign(new THREE.MeshStandardMaterial({ color, map: a, normalMap: n, normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.62, metalness: 0.25 }), { name: 'honeycomb' }));
  });
}
// (Sunday's cars pass B, the Rovente's rear grille) a woven metal mesh (car-tex wireMeshMaps), drawn as colour: bright
// satin titanium wires over black holes, `tile` metres per six diamonds across. Its uv (0, 0) is a wire crossing, so a
// part mapped there (the grille's frame) is the same plain metal in the same draw call
// (cars round 2, 2026-12-16, the audit's item 10: the deck vents' 8 mm frames are this metal too, and on Retro Low, where
// a metal has no reflection, only its albedo, they drew as a white dotted wireframe on the car's back from the chase
// camera. A darker metal for the whole material turned the rear grille into a black hole at night (round 1). The vents'
// frames are now mapped DECK_FRAME_U tiles out along u (car-body deckMesh): a whole number of tiles, so they sample the
// same wire crossing and Ultra draws them as before; the toon twin alone reads that as a flag and takes their light
// down to a fifth (uDeckFrame), a dark satin, so the vents read as dark vents (the vents' box from the chase camera by
// day, p98 179 -> 69; at night 63 -> 25). The grille is as it was, on both
// looks. No new mesh or draw call: the flag rides on the uv the parts already have)
export const DECK_FRAME_U = -200;
export function metalMesh(q: Quality, tile = 0.15, color = 0xaab0b8) {
  return once('metalMesh' + q + tile + color, () => {
    const t = tiled(X.wireMeshMaps(S(q, 256, 128)), tile);
    const m = withAO(Object.assign(new THREE.MeshStandardMaterial({ color, map: t.map, normalMap: t.normalMap, normalScale: new THREE.Vector2(0.9, 0.9), roughnessMap: t.roughnessMap, roughness: 1, metalness: 0.9, envMapIntensity: 1 }), { name: 'metalMesh' }));
    const u = { value: 0.2 };
    m.userData.deckFrame = u;
    return patch(m, 'deckFrame', (sh) => {
      sh.uniforms.uDeckFrame = u;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uDeckFrame;')
        .replace('#include <opaque_fragment>', `#if !defined( STANDARD ) && defined( USE_MAP )
          outgoingLight *= vMapUv.x < ${(DECK_FRAME_U / 2).toFixed(1)} ? uDeckFrame : 1.0;
          #endif
          #include <opaque_fragment>`);
    });
  });
}
export function honeycomb(q: Quality, tile = 0.09) {
  return once('honey' + q + tile, () => {
    const h = X.honeycombMaps(S(q, 256, 128));
    const a = h.alphaMap.clone(), n = h.normalMap.clone();
    for (const t of [a, n]) { t.repeat.set(1 / tile, 1 / tile); t.needsUpdate = true; }
    return withAO(Object.assign(new THREE.MeshStandardMaterial({ color: 0x0c0c0d, alphaMap: a, alphaTest: 0.5, normalMap: n, roughness: 0.45, metalness: 0.3, side: THREE.DoubleSide }), { name: 'honeycomb' }));
  });
}
