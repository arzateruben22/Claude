// What Luna's body and her arms at the wheel (arms.ts) share: her colours, her material, how a surface is put down, and what she
// has on from the wardrobe. The arms are in the game from the start and her figure (luna.ts) only comes with a venue or the
// character menu, so nothing here may import her figure.
import * as THREE from 'three';
import type { MeshBuild, V3 } from './geo';
import type { Look } from './spec';
import { surf, between as lerp } from './sculpt';
import { lunaTile } from './luna-paint';
import { fitted } from '../../ultra/wardrobe/fit';
import type { Selection } from '../../ultra/wardrobe/outfits';

export interface LunaTones { skin: number; lace: number; lining: number; satin: number; pearl: number; sole: number; gold: number; nails: number }
export const TONES: LunaTones = { skin: 0xf1936f, lace: 0xfde4d0, lining: 0xe6ae86, satin: 0xf9dfca, pearl: 0xeecdb6, sole: 0xa0683a, gold: 0xbd8433, nails: 0xf0c3b0 };

export type Lod = 0 | 1 | 2;
export type RGB = [number, number, number];
export const rgb = (h: number): RGB => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
export const mixc = (a: RGB, b: RGB, f: number): RGB => [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];
export const mulc = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** the frame the picture's pixels sit in: the chin's height (m) and the size of one (m) */
export interface Frame { base: number; u: number }
export type SurfO = Parameters<typeof surf>[3] & { /** how much light goes through (skin 1) */ soft?: number; /** the paint by a point's place in the grid */ uvij?: (i: number, j: number, p: V3) => [number, number]; /** a place it faces away from (or a direction it faces, `faces`): which side is out is worked out from it */ about?: V3 | ((p: V3) => V3); faces?: V3 };
/** a surface; `soft` for skin; plainly coloured unless its paint is given */
export function put(M: MeshBuild, f: Frame, P: V3[][], o: SurfO) {
  if (o.about || o.faces) {
    let s = 0; for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < P[0].length - 1; j++) { const a = P[i][j], b = P[i + 1][j], c = P[i + 1][j + 1], d = P[i][j + 1], e = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], g = [d[0] - b[0], d[1] - b[1], d[2] - b[2]], q = typeof o.about === 'function' ? o.about(a) : o.about, n = o.faces ?? [a[0] - q![0], a[1] - q![1], a[2] - q![2]]; s += (e[1] * g[2] - e[2] * g[1]) * n[0] + (e[2] * g[0] - e[0] * g[2]) * n[1] + (e[0] * g[1] - e[1] * g[0]) * n[2]; }
    o = { ...o, flip: s < 0 };
  }
  const v0 = M.verts; let I = 0, J = 0; const own = o.uvij, by = own ? (p: V3) => own(I, J, p) : null;
  // (the emitter asks for a point's colour, then for its paint: the place is kept between the two)
  surf(M, f, P, by ? { ...o, uv: () => by, color: (i, j, p) => { I = i; J = j; return o.color(i, j, p); } } : o.uv ? o : { ...o }); if (o.soft) for (let v = v0; v < M.verts; v++) M.lod[v * 2 + 1] = o.soft; return v0;
}

/** what the wardrobe's table starts from; only the pieces a set names are used */
const BARE = { id: 'luna', skin: 0, acc: {}, outer: null, bottom: null, top: { kind: 'tee', color: 0xffffff, sleeve: 'short' }, shoes: { kind: 'sneakers', color: 0xffffff, sole: 0 } } as unknown as Look;
/** her look in what she has on from the wardrobe; null in her own dress and shoes */
export const lunaWears = (s?: Selection): Look | null => { const l = fitted(BARE, s); return l.pieces ? l : null; };

/** a material that draws her: skin, eyes, lips, lace, border, hair, pearl, gold and satin, each by what a point's paint says it is
 *  (the arms at the wheel use it too: arms.ts, which have the tile itself as their map and nothing on the page). What gives a stuff
 *  its look from a side (the hair's band, the pearl's turn, skin's warm edge, the gold's sky) is mixed into its colour, so it is there
 *  in the Low look and under any lamp; the wet and satin lights of the lamps themselves come on top in the lit material */
/** how far up the plain part of the paint a driver's bare skin is (her hands and wrists: arms.ts) */
export const SKIN_V = 0.85;
/** (`figure`: her own mesh, whose vertices say in `vLod.y` which of its plain colours are skin; a driver's arms have no such
 *  number and say it by their paint, SKIN_V: until 2026-12-22 5:25 PM they named it too, the shader did not compile, and her sleeves were not drawn) */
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
    if ( lu.y < 1.0 ) { lunaSkin = ${figure ? 'step( 0.9, vLod.y )' : 'step( 0.75, lu.y )'} * smoothstep( 0.03, 0.2, vColor.r ); lunaL = 0.6 * lunaSkin; lunaS = mix( 0.05 + 0.95 * smoothstep( 0.01, 0.1, vColor.r ), 0.32, lunaSkin ); lunaR = mix( 1.0, 0.8, lunaSkin ); }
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
