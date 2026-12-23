// The outfits' fabrics (owner, 2026-12-22: "make better clothes and keep making them better depending on rarity"). Every
// vertex of a fitted outfit says what it is made of (`aCloth`: the finish, and how freely it moves), and one small hook on
// the figure's own material draws it: the knit, the weave, folds, quilting, leather's grain, satin, metal, cut stones. No
// textures, no second draw. Only a figure that wears an outfit has it; the cast's own clothes and the crowd never do.
// Retro's toon material keeps the moving hems and a two-step shine on metal; its cloth stays flat.
import * as THREE from 'three';

export const FAB = {
  none: 0, cotton: 1, nylon: 2, leather: 3, metal: 4, stone: 5, velvet: 6, thread: 7, prism: 8, rib: 9, fleece: 10,
  wool: 11, satin: 12, glow: 13, brocade: 14, quilt: 15, tech: 16, tide: 17,
} as const;
export type Fab = typeof FAB[keyof typeof FAB];

const PARS = /* glsl */ `
varying vec3 vRest; varying vec3 vRestN; flat varying float vFab; uniform vec4 uCloth;
float cHash( vec2 p ) { p = fract( p * vec2( 123.34, 345.45 ) ); p += dot( p, p + 34.345 ); return fract( p.x * p.y ); }
float cNoise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( cHash( i ), cHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( cHash( i + vec2( 0.0, 1.0 ) ), cHash( i + 1.0 ), f.x ), f.y ); }
bool isFab( float k ) { return abs( vFab - k ) < 0.5; }
// a jacquard of our own: small three-point crowns in staggered rows with a seed between them, woven glossy on matt
float cDamask( vec2 cu ) { vec2 q = cu / vec2( 0.046, 0.04 ); q.x += 0.5 * mod( floor( q.y ), 2.0 ); vec2 c = fract( q ) - 0.5;
  float peak = abs( fract( c.x / 0.24 ) * 2.0 - 1.0 ), top = -0.04 + 0.3 * peak * ( 1.0 - 0.6 * abs( c.x ) );
  float body = smoothstep( 0.03, -0.03, abs( c.x ) - 0.25 ) * smoothstep( 0.04, -0.04, c.y - top ) * smoothstep( -0.03, 0.03, c.y + 0.28 );
  vec2 d = vec2( abs( c.x ) - 0.5, c.y ); return max( body * ( 1.0 - smoothstep( 0.035, 0.01, abs( c.y + 0.15 ) ) ), smoothstep( 0.075, 0.045, length( d ) ) ); }
float cQuilt( vec2 cu ) { vec2 q = vec2( cu.x + cu.y, cu.x - cu.y ) * 58.0; return abs( sin( q.x ) * sin( q.y ) ); }
// how the cloth stands off its own surface (m): long soft folds that lean across the body, then its own weave
float cRelief( vec2 cu, float fine ) {
  if ( isFab( 9.0 ) ) return fine * 0.0008 * sin( cu.x * 571.0 );
  if ( isFab( 10.0 ) ) return 0.0065 * ( cNoise( cu * 95.0 ) * 0.65 + cNoise( cu * 210.0 ) * 0.35 );
  if ( isFab( 15.0 ) ) return 0.0062 * pow( cQuilt( cu ) + 0.001, 0.45 );
  float f = cNoise( vec2( cu.x * 7.0 + cu.y * 3.0, cu.y * 17.0 - cu.x * 5.0 ) + 1.7 * cNoise( cu * 11.0 ) ) * 0.0085;
  if ( isFab( 1.0 ) ) return f * 1.1 + fine * 0.0003 * sin( cu.x * 1047.0 ) * sin( cu.y * 785.0 );
  if ( isFab( 2.0 ) ) return f * 1.6;
  if ( isFab( 3.0 ) ) return f * 1.1 + fine * 0.001 * cNoise( cu * 260.0 );
  if ( isFab( 11.0 ) ) return f * 0.7;
  if ( isFab( 12.0 ) || isFab( 17.0 ) ) return f * 1.3;
  if ( isFab( 14.0 ) ) return f * 0.7 + cDamask( cu ) * 0.0006;
  return f * 0.85;
}
`;
// (after the normal, before the light: the cloth's colour, its gloss and its relief)
const FINISH = /* glsl */ `
#ifdef STANDARD
if ( vFab > 0.5 && ! isFab( 4.0 ) && ! isFab( 5.0 ) ) {
  vec3 an = abs( vRestN );
  vec2 cu = an.z > max( an.x, an.y ) ? vRest.xy : an.x > an.y ? vRest.zy : vRest.xz, ux = dFdx( cu ), uy = dFdy( cu );
  // (a bevel that turns from one side to the next jumps from one way of laying the cloth to another: no relief across the jump)
  float px = max( length( ux ), length( uy ) ) + 1e-6, whole = px > 0.02 ? 0.0 : 1.0;
  float ndv = saturate( dot( normal, normalize( vViewPosition ) ) );
  if ( isFab( 1.0 ) ) { diffuseColor.rgb *= 0.96 + 0.08 * cNoise( cu * vec2( 160.0, 520.0 ) ); roughnessFactor = 0.95; }
  else if ( isFab( 2.0 ) ) { roughnessFactor = 0.34; diffuseColor.rgb *= 0.78 + 0.5 * ndv * ndv; }
  else if ( isFab( 3.0 ) ) { roughnessFactor = 0.29; diffuseColor.rgb *= 0.88 + 0.24 * cNoise( cu * 60.0 ); }
  else if ( isFab( 6.0 ) ) { float e = 1.0 - ndv; roughnessFactor = 0.8; diffuseColor.rgb *= 0.88 + 2.5 * e * e + 0.35 * cNoise( cu * vec2( 26.0, 9.0 ) ); }
  else if ( isFab( 8.0 ) ) { vec3 hue = 0.5 + 0.5 * cos( 6.2832 * ( ndv * 0.95 + cu.y * 1.6 + cu.x * 0.9 + uCloth.x * 0.03 + vec3( 0.0, 0.36, 0.62 ) ) ); roughnessFactor = 0.2;
    diffuseColor.rgb = mix( diffuseColor.rgb, hue * ( 0.25 + diffuseColor.rgb ), 0.62 ); }
  else if ( isFab( 9.0 ) ) { float s = 0.5 + 0.5 * sin( cu.x * 571.0 ); diffuseColor.rgb *= mix( 0.9, 0.68 + 0.45 * s, 1.0 - smoothstep( 0.003, 0.0065, px ) ); roughnessFactor = 0.95; }
  else if ( isFab( 10.0 ) ) { diffuseColor.rgb *= 0.74 + 0.4 * ( cNoise( cu * 95.0 ) * 0.65 + cNoise( cu * 210.0 ) * 0.35 ); roughnessFactor = 1.0; }
  else if ( isFab( 11.0 ) ) { diffuseColor.rgb *= 0.92 + 0.16 * cNoise( cu * vec2( 300.0, 90.0 ) ); roughnessFactor = 0.78; }
  else if ( isFab( 12.0 ) ) { roughnessFactor = 0.27; diffuseColor.rgb *= 0.66 + 0.62 * ndv * ndv; }
  else if ( isFab( 14.0 ) ) { float w = cDamask( cu ); roughnessFactor = mix( 0.72, 0.24, w ); diffuseColor.rgb *= mix( 0.78, 2.1, w ); }
  else if ( isFab( 15.0 ) ) { diffuseColor.rgb *= 0.55 + 0.52 * smoothstep( 0.0, 0.16, cQuilt( cu ) ); roughnessFactor = 0.42; }
  else if ( isFab( 16.0 ) ) { roughnessFactor = 0.5; }
  else if ( isFab( 17.0 ) ) { roughnessFactor = 0.27; diffuseColor.rgb *= 0.66 + 0.62 * ndv * ndv;
    // (High Tide's cape: light that rolls slowly down to the hem, as it does through shallow water)
    float wv = sin( ( vRest.y + 0.018 * sin( vRest.x * 13.0 + uCloth.x * 0.5 ) + 0.012 * sin( vRest.x * 29.0 - uCloth.x * 0.7 ) ) * 21.0 + uCloth.x * 0.85 );
    totalEmissiveRadiance += diffuseColor.rgb * vec3( 0.5, 1.0, 0.95 ) * 0.62 * smoothstep( 0.55, 1.0, wv ); }
  if ( isFab( 7.0 ) ) roughnessFactor = 0.35;
  if ( isFab( 13.0 ) ) totalEmissiveRadiance += diffuseColor.rgb * 0.75;
  if ( ! isFab( 7.0 ) && ! isFab( 13.0 ) && whole > 0.5 ) {
    float fine = 1.0 - smoothstep( 0.0015, 0.0045, px ), h0 = cRelief( cu, fine );
    vec2 dh = vec2( cRelief( cu + ux, fine ) - h0, cRelief( cu + uy, fine ) - h0 );
    vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition ), r1 = cross( sy, normal ), r2 = cross( normal, sx );
    float det = dot( sx, r1 );
    normal = normalize( abs( det ) * normal - sign( det ) * ( dh.x * r1 + dh.y * r2 ) );
  }
}
#endif
`;
// (after the light: what polished metal, thread and stones give back is a share of the light that is there, so nothing glows
// in the dark that shouldn't. `uCloth`: time, speed, 1 for the top tier's own slow shimmer)
const SHINE = /* glsl */ `
if ( isFab( 4.0 ) || isFab( 5.0 ) || isFab( 7.0 ) ) {
  vec3 cv = normalize( vViewPosition ), cr = reflect( - cv, normal ); float k;
  if ( isFab( 5.0 ) ) { vec3 q = floor( cr * 4.5 + vRest * 90.0 ); float s = fract( sin( dot( q, vec3( 12.99, 78.23, 37.72 ) ) ) * 43758.5 );
    float tw = 0.5 + 0.5 * sin( uCloth.x * 2.1 + s * 40.0 ); k = 0.55 + 1.1 * s + 3.4 * smoothstep( 0.72, 1.0, s ) * mix( 1.0, tw, 0.6 ); }
  else { k = mix( 0.22, 1.5, smoothstep( -0.35, 0.45, cr.y ) ) + 1.7 * smoothstep( 0.32, 0.02, abs( cr.y - 0.52 ) ) + 0.7 * smoothstep( 0.2, 0.0, abs( cr.x + 0.55 ) );
    if ( isFab( 7.0 ) ) { k = 0.6 + 0.62 * k; float s = 0.5 + 0.5 * sin( ( vRest.x * 0.8 + vRest.y ) * 900.0 ); k *= 0.82 + 0.3 * s; } }
  #ifndef STANDARD
  k = k > 1.7 ? 1.9 : k > 0.8 ? 1.15 : 0.6;
  #endif
  reflectedLight.directDiffuse *= k; reflectedLight.indirectDiffuse *= k;
  if ( uCloth.z > 0.5 ) { float sw = fract( uCloth.x * 0.16 ) * 2.6 - 0.4, d = abs( vRest.y + vRest.x * 0.35 - sw ); float b = smoothstep( 0.17, 0.0, d );
    reflectedLight.indirectDiffuse += diffuseColor.rgb * ( isFab( 4.0 ) ? 0.12 : 0.34 ) * b * b; }
}
`;

export interface ClothUniform { value: THREE.Vector4; /** how far seated (0 to 1), a cape's top, its length and the back it lies on (metres, at rest) */ seat: { value: THREE.Vector4 } }
/** added to a cape's sway: it gathers in against the back and ends at the seat when its wearer sits, clear of a chair's back */
export const CAPE = 10;
/** the hook on the figure's own material (people/lod.ts lodMaterial) */
export function clothMaterial(m: THREE.MeshStandardMaterial, u: ClothUniform) {
  const before = m.onBeforeCompile;
  // (a define of its own keeps the program apart from the plain figures', and `userData.cloth` the venues' fill keys)
  m.defines = { ...(m.defines ?? {}), CLOTH: '' }; m.userData.cloth = '-cloth';
  m.onBeforeCompile = (sh, r) => {
    before.call(m, sh, r);
    sh.uniforms.uCloth = u; sh.uniforms.uSeat = u.seat;
    // (Retro runs this same patch over the toon shader, and turns down one that so much as names the physical shader's own
    // values, style.ts hookFits: the finish goes only where there is a roughness to set)
    const pbr = sh.fragmentShader.includes('<roughnessmap_fragment>');
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aCloth; varying vec3 vRest; varying vec3 vRestN; flat varying float vFab; uniform vec4 uCloth; uniform vec4 uSeat;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vFab = aCloth.x; vRest = position; vRestN = normal;
if ( aCloth.y >= 10.0 && uSeat.x > 0.0 ) { float cv = clamp( ( uSeat.y - position.y ) / uSeat.z, 0.0, 1.0 ), cb = smoothstep( 0.5, 0.74, cv );
  vec3 cp = vec3( position.x * ( 1.0 - 0.36 * cv ), uSeat.y - cv * uSeat.z * 0.53, mix( position.z, uSeat.w - ( aCloth.x == 13.0 || aCloth.x == 7.0 ? 0.005 : 0.0 ), cb ) );
  transformed = mix( transformed, cp, uSeat.x ); }
if ( aCloth.y > 0.0 ) { float cw = ( aCloth.y >= 10.0 ? ( aCloth.y - 10.0 ) * ( 1.0 - uSeat.x ) : aCloth.y ) * uCloth.w, ct = uCloth.x;
  transformed.z += cw * ( 0.02 * sin( ct * 1.7 + position.x * 9.0 ) - 0.11 * uCloth.y * ( 1.0 + 0.25 * sin( ct * 7.0 + position.y * 12.0 ) ) );
  transformed.x += cw * 0.014 * sin( ct * 1.25 + position.y * 7.0 ); transformed.y += cw * 0.035 * uCloth.y; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + PARS)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (pbr ? FINISH : ''))
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + SHINE);
  };
  const key = m.customProgramCacheKey();
  m.customProgramCacheKey = () => key + '-cloth';
}

/** the venues' own Motion setting (their HUD's Reduced): every outfit stands still while it is on */
let calm = false;
export const calmCloth = (on: boolean) => { calm = on; };

/** the clock the moving parts share: how long, how fast the wearer walks, and still when seated or with Reduce Motion */
export function clothClock(ultra: boolean, cape?: { top: number; long: number; back: number }) {
  const u: ClothUniform = { value: new THREE.Vector4(0, 0, ultra ? 1 : 0, 1), seat: { value: new THREE.Vector4(0, cape?.top ?? 0, cape?.long ?? 1, cape?.back ?? 0) } };
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let x = 0, z = 0, met = false;
  if (still) u.value.set(0, 0, 0, 0);
  return { u, tick(dt: number, at: THREE.Vector3, seated: number, sitting = seated) {
    if (cape) { const s = Math.min(1, Math.max(0, sitting)); u.seat.value.x = s * s * (3 - 2 * s); }
    if (still || !(dt > 0)) return;
    if (calm) { u.value.set(u.value.x, 0, 0, 0); met = false; return; }
    u.value.z = ultra ? 1 : 0;
    const v = met ? Math.hypot(at.x - x, at.z - z) / dt : 0;
    x = at.x; z = at.z; met = true;
    u.value.x = (u.value.x + dt) % 1000;
    // (a jump to a new spot is not a sprint)
    const goal = v > 9 ? 0 : Math.min(1, v / 3.2);
    u.value.y += (goal - u.value.y) * Math.min(1, dt * 5);
    u.value.w = 1 - 0.9 * Math.min(1, Math.max(0, seated));
  } };
}
