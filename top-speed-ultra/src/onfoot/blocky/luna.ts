// Luna (owner, 2026-12-22: "That's the girl version and the name will be be Luna"; brief owner-refs/briefs/luna-2026-12-22.md):
// the realistic Chad's counterpart, an adult and an original character, sculpted after the owner's picture of her. She stands
// behind the same Person interface as every figure and on the same skeleton, joint for joint, so the venues, the seats, the
// animations and the menus use her as they use anyone; what is hers is here:
//   luna-head.ts    the face, the waves, the daisies
//   luna-body.ts    the dress, the arms and hands, the legs, the shoes
//   luna-paint.ts   her face's page (1024 x 512) and the lace's tile (256 x 256), computed; made when she is first drawn
//   luna-outfit.ts  the wardrobe's sets, cut to her
//   luna-motion.ts  the skirt, the hair's lengths, the walk in heels
// One skinned mesh and one draw call a level of detail, as every other figure.
import * as THREE from 'three';
import { B, BONES } from '../people/body';
import { makeSkeleton } from '../people/skeleton';
import { Animator } from '../people/anim';
import { lodMaterial } from '../people/lod';
import type { Person } from '../people/person';
import type { PersonOptions } from '../people/params';
import { MeshBuild, V3 } from './geo';
import { blockyRig, Layout } from './figure';
import type { Look } from './spec';
import { ROW } from './faces';
import { lunaHead, clamp } from './luna-head';
import { lunaBody, LunaFit, TONES } from './luna-body';
import { LunaMotion } from './luna-motion';
import { lunaWears } from './luna-outfit';
import { signature } from '../../ultra/wardrobe/signature';
import { lunaPage, lunaTile, PLAIN_UV, SHIFT } from './luna-paint';

const DEG = Math.PI / 180;
/** the picture's pixel on her (m): 970 of them from the ground to the top of her hair, 1.76 m */
export const PX = 1.76 / 970;
export const HAIR = { hair: 0x151113, sheen: 0x4c4348 };
export const FIT: LunaFit & { chinY: number } = { a: 18 * DEG, armX: 0.113, pivY: 1.325, upper: 0.236, fore: 0.208, hand: 0.16, hipX: 0.08, kneeX: 0.071, footX: 0.062, hipY: 0.872, kneeY: 0.492, ankleY: 0.165, chinY: 1.4425, belt: 1.103, hem: 0.638 };
const LAYOUT: Layout = {
  s: 1, H: 1.76, W: 0.17, Hh: 0.31, D: 0.24, tw: 0.226, twaist: 0.166, thip: 0.3, td: 0.15, arm: 0.077, armD: 0.08, leg: 0.13, legD: 0.13,
  ankleY: FIT.ankleY, kneeY: FIT.kneeY, hipY: FIT.hipY, waistY: 1.02, shoulderTop: 1.385, headBase: 1.452, legX: FIT.hipX, armX: FIT.armX, pivY: FIT.pivY,
  upper: FIT.upper, fore: FIT.fore, hand: FIT.hand, thigh: FIT.hipY - FIT.kneeY, shin: FIT.kneeY - FIT.ankleY, footLen: 0.215, heel: 0, pitch: 0, soleH: 0.008,
};
function lunaRig() {
  const rig = blockyRig({ id: 'luna' } as unknown as Look, LAYOUT), J = rig.joints;
  for (const [t, s, f, o, k] of [[B.thighL, B.shinL, B.footL, B.toeL, 1], [B.thighR, B.shinR, B.footR, B.toeR, -1]]) { J[t] = [k * FIT.hipX, FIT.hipY, -0.004]; J[s] = [k * FIT.kneeX, FIT.kneeY, 0.002]; J[f] = [k * FIT.footX, FIT.ankleY, -0.004]; J[o] = [k * FIT.footX, 0.02, 0.1]; }
  return rig;
}

/** the material: the figures' own, with her face's page as its map and the lace's tile over it (luna-paint.ts KIND says which is where) */
export function lunaMaterial() {
  const m = lodMaterial(); m.map = lunaPage(TONES.skin); m.name = 'blocky'; return laced(m);
}
/** a material that draws her: skin, eyes, lips, lace, border, hair, pearl, gold and satin, each by what a point's paint says it is
 *  (the arms at the wheel use it too: arms.ts, which have the tile itself as their map and nothing on the page). What gives a stuff
 *  its look from a side (the hair's band, the pearl's turn, skin's warm edge, the gold's sky) is mixed into its colour, so it is there
 *  in the Low look and under any lamp; the wet and satin lights of the lamps themselves come on top in the lit material */
/** (`figure`: her own mesh, whose vertices say in `vLod.y` which of its plain colours are skin; a driver's sleeves have no such
 *  number and no plain skin: until 2026-12-22 5:25 PM they named it too, the shader did not compile, and her sleeves were not drawn) */
export function laced<M extends THREE.MeshStandardMaterial>(m: M, figure = true): M {
  const own = m.onBeforeCompile; let key = m.customProgramCacheKey; m.userData.retroKeepMap = true;
  const lin = (h: number) => new THREE.Color(h);
  const tile = { value: lunaTile() }, thread = { value: lin(TONES.lace) };
  m.onBeforeCompile = (sh, r) => {
    own.call(m, sh, r); sh.uniforms.tLuna = tile; sh.uniforms.uThread = thread;
    // (the way each strand runs, moved with the bones as the normals are)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aStrand; varying vec4 vStrand;').replace('#include <defaultnormal_vertex>', `vStrand = vec4( aStrand.xyz, aStrand.w );
#ifdef USE_SKINNING
  vStrand.xyz = ( skinMatrix * vec4( vStrand.xyz, 0.0 ) ).xyz;
#endif
  vStrand.xyz = ( modelViewMatrix * vec4( vStrand.xyz, 0.0 ) ).xyz;
#include <defaultnormal_vertex>`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
uniform sampler2D tLuna; uniform vec3 uThread;
// what the point is: skin, hair, pearl, gold, satin; how wet; how rough, against its own; thread over it; how soft a shadow lies on it
float lunaSkin = 0.0, lunaHair = 0.0, lunaPearl = 0.0, lunaGold = 0.0, lunaSatin = 0.0, lunaS = 0.6, lunaR = 1.0, lunaC = 0.0, lunaL = 0.0, lunaN = 0.5, lunaW = 0.0; varying vec4 vStrand;
vec2 lunaG = vec2( 0.0 ); vec3 lunaT = vec3( 0.0, 1.0, 0.0 );
const float LUNA_SKIN = ${lin(TONES.skin).r.toFixed(4)}, LUNA_LINING = ${lin(TONES.lining).r.toFixed(4)};
// (a lamp's colour as an eye used to it sees it on skin: brown skin under an orange lamp is never orange paint)
vec3 lunaLamp( vec3 c ) { return mix( c, vec3( dot( c, vec3( 0.3, 0.5, 0.2 ) ) ), lunaW ); }
float lunaDot( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
float lunaGrain( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f *= f * ( 3.0 - 2.0 * f ); i = mod( i, 289.0 ); return mix( mix( lunaDot( i ), lunaDot( i + vec2( 1.0, 0.0 ) ), f.x ), mix( lunaDot( i + vec2( 0.0, 1.0 ) ), lunaDot( i + 1.0 ), f.x ), f.y ); }
float lunaStrand( vec3 t, vec3 h, float e ) { float d = dot( t, h ); return pow( max( 0.0, 1.0 - d * d ), e ); }`)
      .replace('#include <map_fragment>', /* glsl */ `
#ifdef USE_MAP
{
  float lk = floor( vMapUv.x / 64.0 + 0.5 );
  vec2 lu = vMapUv, lx = dFdx( lu ), ly = dFdy( lu ), fw = max( abs( lx ), abs( ly ) );
  vec4 lp = texture2D( map, lu ), lt = texture2D( tLuna, lu, -0.5 );   // (a triangle is all one kind, so no look-up below straddles two; and each neighbour is read only where a pixel is fine enough to show it)
  float near = 1.0 - smoothstep( 0.005, 0.018, max( fw.x, fw.y ) ), st = max( 0.0039, max( fw.x, fw.y ) );
  vec4 ta = lt; if ( near > 0.0 && lk > 0.5 ) ta = texture2D( tLuna, lu + vec2( st, 0.0 ), -0.5 );
  if ( lk < 0.5 ) { diffuseColor *= lp; lunaSkin = 1.0 - smoothstep( 0.08, 0.26, abs( lp.a - 0.4 ) ); lunaS = ( 0.42 * smoothstep( 0.0, 0.7, lp.a ) + 0.1 * lunaSkin ) * ( 1.0 - 0.6 * smoothstep( 0.8, 1.0, lp.a ) ); lunaR = mix( mix( 0.78, 0.92, smoothstep( 0.42, 0.7, lp.a ) ), 0.16, smoothstep( 0.76, 1.0, lp.a ) ); lunaL = 0.6; lunaW = 0.62; }
  else if ( lk > 3.5 && lk < 4.5 ) {
    if ( lu.y < 1.0 ) { lunaSkin = ${figure ? 'step( 0.9, vLod.y )' : '0.0'} * smoothstep( 0.03, 0.2, vColor.r ); lunaL = 0.6 * lunaSkin; lunaS = mix( 0.05 + 0.95 * smoothstep( 0.01, 0.1, vColor.r ), 0.32, lunaSkin ); lunaR = mix( 1.0, 0.8, lunaSkin ); }
    else if ( lu.y < 3.5 ) { lunaPearl = 1.0; lunaS = 1.7; vec2 gp = vec2( lu.x * 60.0, lu.y * 350.0 ); lunaN = 0.5 + ( lunaGrain( gp ) * 0.6 + lunaGrain( gp * 0.43 ) * 0.4 - 0.5 ) * ( 1.0 - smoothstep( 0.25, 0.9, max( fwidth( gp.x ), fwidth( gp.y ) ) ) ); }
    else if ( lu.y < 5.5 ) { lunaGold = 1.0; lunaS = 1.0; } else { lunaSatin = 1.0; lunaS = 1.5; }
  } else if ( lk < 1.5 || lk > 4.5 || lk > 2.5 ) {
    // lace: the thread stands on what is under it and drops a little shadow on it, down from the light; seen flat along, a sheer sleeve closes up
    float bord = step( 2.5, lk ) * step( lk, 3.5 ), side = lk < 1.5 ? -1.0 : 1.0;
    vec4 tb = lt, ts = lt; if ( near > 0.0 ) { tb = texture2D( tLuna, lu + vec2( 0.0, st ), -0.5 ); ts = texture2D( tLuna, lu + vec2( 0.007, 0.013 * side ) ); }
    float lm = mix( lt.r, smoothstep( 0.02, 0.4, lt.a ), bord ), lh = mix( lt.g, max( 0.0, lt.a * 1.6 - 0.6 ), bord );
    float flat1 = 1.0 - abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ); if ( lk < 1.5 ) lm = min( 1.0, lm + 0.55 * flat1 * flat1 * flat1 );
    lunaW = 0.42; float ls = min( 1.1, vColor.r / ( lk < 1.5 ? LUNA_SKIN : LUNA_LINING ) ), on = smoothstep( 0.32, 0.68, lm ), drop = smoothstep( 0.15, 0.8, mix( ts.r, 0.0, bord ) );
    // (three multiplies all of this by the point's own colour next, which the thread covers: divided out of it here)
    diffuseColor.rgb = mix( diffuseColor.rgb * ( 1.0 - 0.16 * smoothstep( 0.0, 0.5, lm ) ) * mix( vec3( 1.0 ), vec3( 0.7, 0.6, 0.55 ), drop * ( 0.35 + 0.65 * near ) ), uThread * ls * ( 0.68 + 0.4 * lh ) * ( 1.0 - 0.1 * bord ) / max( vColor.rgb, vec3( 0.004 ) ), on );
    // (thread is cloth: no light comes through it as through skin. Its height goes as a pixel grows to a thread's width, or every pixel would face its own way)
    lunaC = on; lunaSkin = lk < 1.5 ? 1.0 - on : 0.0; lunaS = mix( 0.3, 0.5, on ); float h0 = lt.r * ( 0.35 + 0.65 * lt.g ), ha = ta.r * ( 0.35 + 0.65 * ta.g ), hb = tb.r * ( 0.35 + 0.65 * tb.g );
    if ( bord > 0.5 ) { h0 = lt.a; ha = ta.a; hb = tb.a; }
    vec2 dh = vec2( ha - h0, hb - h0 ) / st * 0.0011 * near; lunaG = vec2( dot( dh, lx ), dot( dh, ly ) );
  } else {
    // hair: its strands, fine ones and the wider locks they lie in; between them it is warm and deep
    vec4 wide = texture2D( tLuna, vec2( lu.x * 0.37 + 0.3, lu.y * 0.5 ) ); float fa = ta.b;
    lunaHair = 1.0; lunaN = 0.62 * lt.b + 0.38 * wide.b; diffuseColor.rgb *= mix( vec3( 0.62, 0.46, 0.4 ), vec3( 1.28 ), smoothstep( 0.12, 0.85, lunaN ) ); lunaS = 0.12;
    lunaG = vec2( ( fa - lt.b ) / st * 0.0004 * near * lx.x, ( fa - lt.b ) / st * 0.0004 * near * ly.x );
    lunaT = normalize( vStrand.xyz );
  }
  lunaW = max( lunaW, 0.64 * lunaSkin ) + 0.42 * max( lunaPearl, lunaSatin ) + 0.55 * lunaHair;
}
#endif`)
      // (in a dim or coloured light skin keeps its own soft tone: only bright light washes colour out of what it falls on, so the paint is
      // richer than skin is, and where little light falls that is taken back)
      .replace('#include <opaque_fragment>', `if ( lunaSkin > 0.0 ) { float ly = dot( outgoingLight, vec3( 0.3, 0.55, 0.15 ) ); outgoingLight = mix( outgoingLight, ly * vec3( 1.26, 0.94, 0.72 ), lunaSkin * 0.3 * ( 1.0 - smoothstep( 0.12, 0.75, ly ) ) ); }
#include <opaque_fragment>`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = 0.6 * lunaGold;')
      .replace('gSss = vec3(1.0, 0.4, 0.28);', 'gSss = mix( vec3( 1.0, 0.6, 0.44 ), vec3( 1.0, 0.86, 0.74 ), max( lunaC, 1.0 - lunaSkin ) ); gWrap *= ( 1.0 - 0.6 * lunaC ) * ( 1.0 + 1.1 * lunaL ); roughnessFactor = clamp( roughnessFactor * lunaR, 0.06, 1.0 );')
      // (hair: two lights along it, a clear narrow one and under it a wide warm one that comes through the strands)
      .replace('float back = pow( saturate(', `if ( lunaHair > 0.5 ) { vec3 lh = normalize( directLight.direction + geometryViewDir ); float on = saturate( nl * 0.75 + 0.25 ) * gAoD * saturate( 0.15 + vStrand.w ); reflectedLight.directSpecular += directLight.color * on * ( vec3( 0.042, 0.038, 0.04 ) * lunaStrand( lunaT, lh, 90.0 ) * ( 0.35 + 1.3 * lunaN ) + vec3( 0.013, 0.0075, 0.006 ) * lunaStrand( normalize( lunaT - geometryNormal * 0.22 ), lh, 22.0 ) * lunaN ); }
	float back = pow( saturate(`)
      // (a shadow on her skin is a soft one: the hem's on her legs, a lock's on her face)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(/\? (getShadow\([^;]*\)) : 1\.0;/g, '? mix( $1, 1.0, lunaL ) : 1.0;').replace(/RE_Direct\( directLight/g, 'directLight.color = lunaLamp( directLight.color );\n\t\tRE_Direct( directLight'))
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
#if defined( RE_IndirectDiffuse )
  irradiance = lunaLamp( irradiance ); irradiance *= mix( vec3( 1.0 ), mix( vec3( 1.1, 0.95, 0.88 ), vec3( 1.0 ), saturate( normal.y * 0.7 + 0.6 ) ), lunaSkin );
#endif`)
      // (ink, pupils and hair stay dark: less of the sky's light lies on them; her skin has a soft light, not a shine)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= lunaS; material.specularF90 *= min( 1.0, lunaS );')
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
{
  // the threads and the strands stand up from the cloth and the hair: their height, lit
  vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition ), r1 = cross( sy, normal ), r2 = cross( normal, sx ), smoothN = normal; float det = dot( sx, r1 );
  vec3 g = sign( det ) * ( lunaG.x * r1 + lunaG.y * r2 ); float lg = length( g ), top = 0.9 * abs( det ); if ( lg > top ) g *= top / lg;
  normal = normalize( abs( det ) * normal - g );
  vec3 V = normalize( vViewPosition ), up = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ); float nv = saturate( abs( dot( smoothN, V ) ) ), sky = dot( normal, up );
  if ( lunaHair > 0.5 ) {
    // the band of light that runs across the strands wherever they bow toward the light above, and the warm glow under it
    vec3 t = lunaT - normal * dot( lunaT, normal ); lunaT = normalize( t + normal * length( t ) * ( 0.1 + 0.55 * ( lunaN - 0.5 ) ) );
    vec3 h = normalize( up * 0.8 + V ); float turn = smoothstep( 0.05, 0.75, nv ) * saturate( vStrand.w );
    float a = lunaStrand( lunaT, h, 38.0 ), b = lunaStrand( normalize( lunaT - normal * 0.3 ), h, 9.0 );
    diffuseColor.rgb += ( vec3( 0.054, 0.0495, 0.057 ) * a * ( 0.12 + 1.7 * lunaN * lunaN ) + vec3( 0.0105, 0.0065, 0.0058 ) * b * lunaN ) * turn * smoothstep( 0.002, 0.02, vColor.r );
  } else if ( lunaPearl > 0.5 ) {
    // pearl: rose where it turns away, cream where it faces you, a broad light on what looks up, fine grain in it
    float f = 1.0 - nv, light = smoothstep( 0.1, 0.95, dot( normal, normalize( up * 0.9 + V * 0.7 ) ) ), gr = ( lunaN - 0.5 ) * 0.2;
    diffuseColor.rgb *= mix( vec3( 0.7, 0.585, 0.54 ), vec3( 1.12, 1.1, 1.09 ), clamp( light * light + gr, 0.0, 1.0 ) ) * mix( vec3( 1.0 ), vec3( 0.97, 0.84, 0.86 ), f * f );
  } else if ( lunaSatin > 0.5 ) { float l = 1.0 - abs( sky - 0.12 ); diffuseColor.rgb *= mix( vec3( 0.8, 0.72, 0.68 ), vec3( 1.06 ), l * l ); }
  else if ( lunaGold > 0.5 ) { vec3 q = reflect( - V, normal ); float s = dot( q, up ); diffuseColor.rgb *= 0.62 + 0.95 * smoothstep( -0.15, 0.55, s ) + 1.5 * smoothstep( 0.7, 0.95, s ); }
  // skin: its edge turns warm, as light that has gone through it; what looks up is a little calmer and what looks down gets light back from below
  if ( lunaSkin > 0.0 ) { float f = 1.0 - nv; diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.97, 0.87, 0.8 ), lunaSkin * f * f ) * mix( 1.0, mix( 1.16, 0.84, smoothstep( -0.5, 0.45, sky ) ), lunaSkin ); }
}`);
  };
  // (the crowd's views and the Low look give a wrapped material one shared name for its shader: hers stays her own)
  Object.defineProperty(m, 'customProgramCacheKey', { configurable: true, enumerable: true, get: () => { const k = key; return () => k.call(m) + '|luna'; }, set: (f: () => string) => { key = f; } });
  return m;
}

/** one level of detail: the mesh, with every point's bones */
export function lunaMesh(lod: 0 | 1 | 2, mo: LunaMotion, wears: Look | null = null, preview = false) {
  const M = new MeshBuild(PLAIN_UV), f = { base: FIT.chinY, u: PX }, h0 = mo.hair0;
  const h = lunaHead(M, f, lod, { head: B.head, chest: B.chest, front: [h0, h0 + 1], back: [h0 + 2, h0 + 3, h0 + 4] }, { ...HAIR, skin: TONES.skin });
  const b = lunaBody(M, FIT, lod, TONES, wears), end = M.verts, effect = wears ? signature(M, wears, LAYOUT, preview, lod) : undefined, g = M.build(), si = g.attributes.skinIndex as THREE.BufferAttribute, sw = g.attributes.skinWeight as THREE.BufferAttribute;
  // (which way her hair runs, a point: luna.ts's band of light follows it)
  const run = new Int8Array(g.attributes.position.count * 4); for (const [v, t, bow] of h.tangents) { for (let d = 0; d < 3; d++) run[v * 4 + d] = Math.round(t[d] * 127); run[v * 4 + 3] = Math.round(bow * 127); } g.setAttribute('aStrand', new THREE.BufferAttribute(run, 4, true));
  const bind = (v: number, L: [number, number][]) => { const s = L.reduce((a, e) => a + e[1], 0); for (let k = 0; k < 4; k++) { si.setComponent(v, k, L[k]?.[0] ?? 0); sw.setComponent(v, k, L[k] ? L[k][1] / s : 0); } };
  const px = (v: number): V3 => [M.pos[v * 3] / f.u, (M.pos[v * 3 + 1] - f.base) / f.u, M.pos[v * 3 + 2] / f.u];
  for (let v = h.hair[0]; v < h.hair[1]; v++) bind(v, mo.hairInfluence(px(v)));
  // (a daisy is stiff: all of it goes with the hair at its middle)
  for (let v = h.daisies[0], n = (h.daisies[1] - h.daisies[0]) / 5, k = 0; k < 5; k++) { const c: V3 = [0, 0, 0]; for (let i = 0; i < n; i++) { const p = px(v + k * n + i); for (let d = 0; d < 3; d++) c[d] += p[d] / n; } const L = mo.hairInfluence(c); for (let i = 0; i < n; i++) bind(v + k * n + i, L); }
  for (let v = b.skirt[0]; v < b.skirt[1]; v++) bind(v, mo.skirtInfluence([M.pos[v * 3], M.pos[v * 3 + 1], M.pos[v * 3 + 2]]));
  // (trousers and a wrap skirt: from the hips into both thighs, so a seat or a stride parts nothing)
  if (b.hips) for (let v = b.hips[0]; v < b.hips[1]; v++) { const x = M.pos[v * 3], w = clamp((0.985 - M.pos[v * 3 + 1]) / 0.13), k = clamp(0.5 + x / 0.09), W = w * w * (3 - 2 * w); bind(v, ([[B.hips, 1 - W], [B.thighL, W * k], [B.thighR, W * (1 - k)]] as [number, number][]).filter((e) => e[1] > 0.001).sort((p, q) => q[1] - p[1])); }
  // (her shoes bend at the ball: the front of each goes with the toes)
  for (let v = b.skirt[1]; v < end; v++) { const i = si.getX(v), z = M.pos[v * 3 + 2]; if ((i === B.footL || i === B.footR) && sw.getX(v) > 0.99 && M.pos[v * 3 + 1] < 0.1 && z > 0.076) { const w = Math.min(1, (z - 0.076) / 0.036), t = i === B.footL ? B.toeL : B.toeR; bind(v, w > 0.5 ? [[t, w], [i, 1 - w]] : [[i, 1 - w], [t, w]]); } }
  return { g, face: M.faceVerts, uv: M.faceUV, lids: h.lids, effect };
}

const rnd = (seed: number) => { let a = (seed * 2654435761) >>> 0 || 1; return () => { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; }; };

export function buildLuna(o: PersonOptions): Person {
  const t0 = performance.now(), rig = lunaRig(), sk = makeSkeleton(rig), group = new THREE.Group();
  group.name = o.name ?? `person-${o.seed}`; group.userData.blocky = 'luna'; group.add(sk.root);
  const J = rig.joints, mo = new LunaMotion(sk, { belt: FIT.belt, hem: FIT.hem, hips: J[B.hips], chest: J[B.chest], chin: FIT.chinY, u: PX, thighL: J[B.thighL], shinL: J[B.shinL], armR: J[B.armR] });
  const skeleton = new THREE.Skeleton([...sk.bones, ...mo.bones]);
  group.updateMatrixWorld(true); skeleton.calculateInverses();
  const wears = lunaWears(o.wardrobe), preview = !!o.wardrobePreview, effects: ReturnType<typeof signature>[] = [];
  const buildMs: Record<string, number> = { rig: Math.round(performance.now() - t0) }, anim = new Animator(rig, o.body, o.seed);
  const lods: (THREE.Group | null)[] = [null, null, null], faces: ({ mesh: THREE.SkinnedMesh; verts: number[]; base: number[]; lid: { from: number; at: ['position' | 'normal', Float32Array, Float32Array][] } } | null)[] = [null, null, null], mats: THREE.Material[] = [];
  let lod = -1, row = 0;
  const buildLod = (n: 0 | 1 | 2) => {
    const t1 = performance.now(), { g, face, uv, lids, effect } = lunaMesh(n, mo, wears, preview), mat = lunaMaterial(); mats.push(mat); effects[n] = effect; if (effect) group.userData.signature = effect.effect;
    const m = new THREE.SkinnedMesh(g, mat); m.name = 'lod' + n; m.frustumCulled = false; m.castShadow = n < 2; m.receiveShadow = true; m.userData.faceDecal = face.length;
    const G = new THREE.Group(); G.name = 'blocky-lod' + n; G.add(m); group.add(G);
    m.bind(skeleton, new THREE.Matrix4()); faces[n] = { mesh: m, verts: face, base: uv.filter((_, i) => i % 2 === 0), lid: { from: lids.from * 3, at: (['position', 'normal'] as const).map((k, i) => [k, (g.attributes[k].array as Float32Array).slice(lids.from * 3, lids.from * 3 + lids.pos.length), new Float32Array(i ? lids.nrm : lids.pos)]) } };
    buildMs[`lod${n}`] = Math.round(performance.now() - t1); return G;
  };

  // ---- the face: her eyes blink, shut and open; the mouth parts while a line is spoken; hearts for a crush
  const r = rnd(o.seed * 7 + 3); let blinkIn = 1.5 + r() * 3, blinkLeft = 0, speakLeft = 0, flapIn = 0, open = false, expr = '', hearts = false; const shut = [false, false, false];
  const setRow = (k: number) => {
    const f = faces[lod]; if (!f) return; const uv = f.mesh.geometry.attributes.uv as THREE.BufferAttribute;
    const eye = k === ROW.blink ? SHIFT.eye : k === ROW.hearts || k === ROW.heartsTalk ? 2 * SHIFT.eye : 0, mouth = k === ROW.talk || k === ROW.heartsTalk ? SHIFT.mouth : 0;
    // (the page's upper part is the eyes, its lower the mouth)
    const v = uv.array as Float32Array; for (let i = 0; i < f.verts.length; i++) uv.setX(f.verts[i], f.base[i] + (v[f.verts[i] * 2 + 1] < 300 / 512 ? eye : mouth));
    uv.needsUpdate = true;
    // (the lid is round when it is down, and the lashes go with it)
    const down = k === ROW.blink; if (down !== shut[lod]) { shut[lod] = down; for (const [n, up, dn] of f.lid.at) { const a = f.mesh.geometry.attributes[n] as THREE.BufferAttribute; (a.array as Float32Array).set(down ? dn : up, f.lid.from); a.addUpdateRange(f.lid.from, up.length); a.needsUpdate = true; } }
    row = k;
  };
  const face = (dt: number) => {
    blinkIn -= dt; if (blinkIn <= 0) { blinkLeft = 0.12; blinkIn = 2.2 + r() * 4; } if (blinkLeft > 0) blinkLeft -= dt;
    if (speakLeft > 0) { speakLeft -= dt; flapIn -= dt; if (flapIn <= 0) { open = !open; flapIn = open ? 0.09 + r() * 0.12 : 0.06 + r() * 0.1; } } else open = expr === 'laugh';
    const k = hearts ? (open ? ROW.heartsTalk : ROW.hearts) : blinkLeft > 0 ? ROW.blink : open ? ROW.talk : ROW.drawn; if (k !== row) setRow(k);
  };
  const EYE: V3 = [0, FIT.chinY + 68 * PX, 66 * PX], HJ = J[B.head];
  const p: Person = {
    group, options: o, rig,
    setExpression(name, w = 1) { if (name === 'hearts') { hearts = w > 0.05; group.userData.hearts = hearts; return; } expr = name; if (name === 'laugh') anim.play('laugh'); },
    say(_line, seconds) { speakLeft = Math.max(0, seconds); flapIn = 0; },
    lookAt(target) { anim.lookTarget = target ? target.clone() : null; },
    play(a) { anim.play(a); },
    dance(shift, dip, lift) { anim.dance(sk.bones, sk.rest, group.rotation.y, shift, dip, lift); mo.step(0, anim.seated); },
    rising() { return anim.transit === 2; },
    seated() { return anim.transit ? 1 : anim.seated; },
    update(dt) {
      anim.update(dt, sk.bones, sk.rest, (out) => sk.bones[B.head].getWorldPosition(out), group);
      anim.talkAmount += ((speakLeft > 0 ? 1 : 0) - anim.talkAmount) * Math.min(1, dt * 4);
      mo.walk(dt, anim.gait, (shift) => anim.dance(sk.bones, sk.rest, group.rotation.y, shift, 0, 0));
      mo.stand(dt, anim.anim === 'idle' && !anim.gait.moving && anim.seated < 0.01 && !anim.transit && anim.talkAmount < 0.1, (shift) => anim.dance(sk.bones, sk.rest, group.rotation.y, shift, 0, 0));
      mo.toes(); mo.step(dt, anim.seated); face(dt);
    },
    signature(visible, elapsedMs) { effects.forEach((e, n) => { const g = faces[n]?.mesh.geometry; if (!g || !e) return; g.setDrawRange(0, visible ? Infinity : e.start); if (elapsedMs !== undefined && n === lod) e.reveal(g, elapsedMs); }); },
    setLod(n) { if (n === lod) return; if (!lods[n]) lods[n] = buildLod(n); lods.forEach((m, i) => { if (m) m.visible = i === n; }); lod = n; const k = row; row = -1; setRow(k); },
    eyes(out = new THREE.Vector3()) { const hb = sk.bones[B.head]; hb.updateWorldMatrix(true, false); return out.set(EYE[0] - HJ[0], EYE[1] - HJ[1], EYE[2] - HJ[2]).applyMatrix4(hb.matrixWorld); },
    stats() { const g = faces[lod]?.mesh.geometry; return { lod, tris: g ? Math.round(g.index!.count / 3) : 0, calls: g ? 1 : 0, buildMs }; },
    dispose() { group.traverse((m) => { if ((m as THREE.Mesh).isMesh) (m as THREE.Mesh).geometry.dispose(); }); for (const m of mats) m.dispose(); },
  };
  p.setLod(o.lod ?? 1); p.update(0); return p;
}
void BONES;
