// The nearest cars on High and Ultra: heroBody.ts's bodies, drawn in place of the far ones within REACH of your car. Looks only:
// Traffic decides where every car is and this draws it there. Retro, Low and Medium never make any of it.
//
// One material for all of it (one program): each triangle says what it is made of (aMat) and the shader does the rest: lacquer
// with shut lines, glass with seats and a driver behind it, lamps with depth, a grille, a plate, tyres. Glass is opaque to the
// renderer, so nothing is sorted or drawn twice. Draw calls: one a class in view, one for the wheels, one for the lamps' glow,
// one for each kind of patrol car's gear; the far cars they stand in for took a body, a pane, a trim and two lamps each.
// SIREN: the nearest light bars, for every material that wants to be lit by them (the road: road/surfaces.ts).
import * as THREE from 'three';
import { ownedTexture, ownMade, paintCanvas } from '../render/own-pixels';
import { TRAFFIC_SPECS } from '../../preview/traffic';
import { GLINT } from '../road/surfaces';
import { BOUNCE } from './shade';
import { axlesOf, heroBody, heroGear, HERO_KINDS, HERO_LOOK, heroLamps, heroWheel, MAT, type HeroKind } from './heroBody';

export const HERO_REACH = 58;                // m from your car: past it a car is a finger's width and the far body does
const CAP = 14, GEAR = CAP, KIND: Record<string, HeroKind> = { sedan: 'sedan', suv: 'suv', sports: 'coupe', pickup: 'pickup', van: 'van' };
export const SIRENS = 4;
/** the nearest light bars: where (scene metres) and what they shine now (linear light at 1 m) */
export const SIREN = { uSiren: { value: Array.from({ length: SIRENS }, () => new THREE.Vector3(0, -999, 0)) }, uSirenC: { value: Array.from({ length: SIRENS }, () => new THREE.Vector3()) } };
const LETTERS: { value: THREE.Texture | null } = { value: null };
export interface HeroState { brake: number; left: number; right: number; cop: boolean; red: number; blue: number; seed: number; blur: number }

// our own lettering: one small sheet of one channel
const sheet = () => ownMade(() => {
  const [c, g] = paintCanvas(1024, 256, false);
  g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 256); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'center';
  const fit = (t: string, x: number, y: number, w: number, px: number, style = '900') => { g.font = `${style} ${px}px Arial, Helvetica, sans-serif`; g.save(); g.translate(x, y); g.scale(Math.min(1.35, w / g.measureText(t).width), 1); g.fillText(t, 0, 0); g.restore(); };
  fit('COAST PATROL', 512, 68, 990, 112, 'italic 900'); fit('OC ULTRA', 256, 196, 450, 84);
  for (let i = 0; i < 10; i++) fit(String(i), 512 + 51.2 * (i + 0.5), 196, 44, 88);
  const t = ownedTexture(c, 0); t.format = THREE.RedFormat; t.anisotropy = 8; t.name = 'hero-letters'; return t;
});

const VERT_PARS = `#include <common>
attribute vec2 aMat;
attribute vec4 aState;      // brake, left and right blinker, patrol car
attribute vec4 aFlash;      // the bar's red and blue, a seed, how blurred the wheel is
attribute vec4 aCab;        // the waistline, the roof, the front seats' backs, the rear seat's
varying vec3 vOP, vON, vEyeO, vScene;
varying vec2 vH, vM;
varying vec4 vState, vFlash, vCab;`;
const VERT = `#include <begin_vertex>
  vOP = position; vON = normal; vH = uv; vM = aMat; vState = aState; vFlash = aFlash; vCab = aCab;
  { mat4 hm = modelMatrix;
    #ifdef USE_INSTANCING
    hm = modelMatrix * instanceMatrix;
    #endif
    float s2 = max( 1e-4, dot( hm[0].xyz, hm[0].xyz ) );
    vEyeO = ( cameraPosition - hm[3].xyz ) * mat3( hm ) / s2; vScene = ( hm * vec4( position, 1.0 ) ).xyz; }`;
const FRAG_PARS = `#include <common>
varying vec3 vOP, vON, vEyeO, vScene;
varying vec2 vH, vM;
varying vec4 vState, vFlash, vCab;
uniform float uDay, uNightK;
uniform sampler2D uLetters;
uniform vec3 uSiren[ ${SIRENS} ], uSirenC[ ${SIRENS} ];
float hRough, hMetal, hCoat, hGlass; vec3 hEm;
float hLetter( vec2 p, vec2 lo, vec2 hi ) { vec2 u = clamp( p, 0.0, 1.0 ), s = step( vec2( 0.0 ), p ) * step( p, vec2( 1.0 ) ); return textureGrad( uLetters, mix( lo, hi, u ), dFdx( p ) * ( hi - lo ), dFdy( p ) * ( hi - lo ) ).r * s.x * s.y; }
float hBox( vec2 p, vec2 c, vec2 h, float r ) { vec2 q = abs( p - c ) - h + r; return length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) - r; }
// a rounded thing in the cab: how far along the look it is met (9: missed), and which way its face turns
float hEll( vec3 p, vec3 d, vec3 c, vec3 r, inout vec3 n ) { vec3 o = ( p - c ) / r, v = d / r; float a = dot( v, v ), b = dot( o, v ), q = b * b - a * ( dot( o, o ) - 1.0 ); if ( q < 0.0 ) return 9.0; float t = ( - b - sqrt( q ) ) / a; if ( t < 0.0 ) return 9.0; n = normalize( ( o + v * t ) / r ); return t; }
// who drives a patrol car, solid: a head under a peaked cap, dark glasses, shoulders, both arms out to the wheel. No badge, no lettering.
// \`best\` comes in as how far the seats are; what is nearer than that is drawn over them
void hOfficer( vec3 p, vec3 d, inout float best, inout vec3 c ) {
  vec3 o = p - vec3( -0.37, vCab.x, vCab.z - 0.19 ), n = vec3( 0.0, 1.0, 0.0 ), m = n, s = vec3( 0.0 ); float t, at = best; bool hit = false;
  if ( hEll( o, d, vec3( 0.0, 0.05, -0.17 ), vec3( 0.36, 0.45, 0.56 ), m ) > 8.0 && length( o ) > 0.6 ) return;      // (nowhere near)
  const vec3 SHIRT = vec3( 0.045, 0.06, 0.115 ), SKIN = vec3( 0.36, 0.2, 0.135 ), NAVY = vec3( 0.022, 0.034, 0.085 );
  t = hEll( o, d, vec3( 0.0, -0.13, 0.03 ), vec3( 0.19, 0.27, 0.12 ), m ); if ( t < at ) { at = t; n = m; s = SHIRT; hit = true; }
  t = hEll( o, d, vec3( 0.0, 0.055, 0.03 ), vec3( 0.235, 0.075, 0.095 ), m ); if ( t < at ) { at = t; n = m; s = SHIRT; hit = true; }
  t = hEll( o, d, vec3( 0.0, 0.13, 0.015 ), vec3( 0.048, 0.08, 0.05 ), m ); if ( t < at ) { at = t; n = m; s = SKIN * 0.8; hit = true; }
  t = hEll( o, d, vec3( 0.0, 0.225, -0.01 ), vec3( 0.078, 0.11, 0.095 ), m );
  if ( t < at ) { at = t; n = m; vec3 h = o + d * t; hit = true; s = h.z > 0.02 - 0.1 * step( 0.055, abs( h.x ) ) * step( 0.24, h.y ) ? vec3( 0.03, 0.02, 0.015 ) : SKIN; if ( h.z < -0.03 && abs( h.y - 0.238 ) < 0.017 ) s = vec3( 0.008 ); }
  t = hEll( o, d, vec3( 0.0, 0.305, 0.0 ), vec3( 0.108, 0.058, 0.122 ), m ); if ( t < at ) { at = t; n = m; s = o.y + d.y * t < 0.293 ? vec3( 0.01 ) : NAVY; hit = true; }
  t = hEll( o, d, vec3( 0.0, 0.274, -0.115 ), vec3( 0.08, 0.012, 0.072 ), m ); if ( t < at ) { at = t; n = m; s = vec3( 0.012 ); hit = true; }
  // the wheel: a ring leaning back toward the driver
  { vec3 k = vec3( 0.0, 0.34, 0.94 ), w = vec3( 0.0, -0.05, -0.43 ); t = dot( w - o, k ) / ( abs( dot( d, k ) ) < 1e-3 ? 1e-3 : dot( d, k ) ); float r = length( o + d * t - w ); if ( t > 0.0 && t < at && abs( r - 0.175 ) < 0.016 ) { at = t; n = vec3( 0.0, 0.6, 0.8 ); s = vec3( 0.02 ); hit = true; } }
  for ( float e = -1.0; e < 2.0; e += 2.0 ) {
    t = hEll( o, d, vec3( e * 0.205, 0.01, -0.1 ), vec3( 0.052, 0.062, 0.15 ), m ); if ( t < at ) { at = t; n = m; s = SHIRT; hit = true; }
    t = hEll( o, d, vec3( e * 0.175, 0.0, -0.29 ), vec3( 0.04, 0.042, 0.15 ), m ); if ( t < at ) { at = t; n = m; s = SHIRT * 0.9; hit = true; }
    t = hEll( o, d, vec3( e * 0.15, 0.04, -0.435 ), vec3( 0.036, 0.046, 0.042 ), m ); if ( t < at ) { at = t; n = m; s = SKIN; hit = true; }
  }
  if ( ! hit ) return;
  // the day comes in through the glass from above and in front; by night the dash glows up at the face and the bar's colours come in
  float l = 0.4 + 0.55 * max( 0.0, n.y ) + 0.5 * max( 0.0, - n.z ) + 0.25 * abs( n.x );
  vec3 dark = vec3( 0.75, 0.95, 1.15 ) * ( 0.8 + 1.6 * max( 0.0, - n.z ) ) + vec3( 5.0, 0.3, 0.3 ) * vFlash.x * max( 0.0, - n.x ) + vec3( 0.4, 1.4, 6.0 ) * vFlash.y * max( 0.0, n.x );
  c = s * mix( dark * 4.0, vec3( 1.5 * l ), uDay ); best = at;
}
// what is behind the glass: two front seats and who drives, the bench, the dash, and out of the far windows
vec3 hCabin( vec3 p, vec3 d ) {
  float belt = vCab.x, roof = vCab.y, best = 9.0; vec3 c = vec3( 0.0 );
  float lit = 0.35 + 0.65 * smoothstep( belt - 0.3, roof, p.y );
  float tx = ( sign( d.x ) * 0.74 - p.x ) / ( abs( d.x ) < 1e-3 ? 1e-3 * sign( d.x + 1e-6 ) : d.x );
  float ty = d.y < -1e-3 ? ( belt - 0.32 - p.y ) / d.y : 9.0;
  if ( tx > 0.0 && tx < best ) best = tx;
  vec3 q = p + d * best;
  // out of the other side: the sky, or the road and what stands on it, through two panes
  vec3 far = mix( vec3( 0.2, 0.2, 0.19 ), vec3( 0.6, 0.72, 0.86 ), smoothstep( -0.12, 0.1, d.y ) );
  c = q.y > belt + 0.04 && q.y < roof - 0.06 ? far * 0.5 : vec3( 0.025 );
  if ( ty < best ) { best = ty; c = vec3( 0.018 ); }
  float w = length( fwidth( p.xy ) ) + 0.006;
  bool cop = vState.w > 0.5; int seats = cop ? 2 : 3;
  for ( int i = 0; i < 3; i ++ ) {
    if ( i >= seats ) break;
    float z = i == 0 ? vCab.w : i == 1 ? vCab.z : vCab.z - 0.2, t = ( z - p.z ) / ( abs( d.z ) < 1e-3 ? 1e-3 : d.z );
    if ( t < 0.0 || t > best ) continue;
    vec2 h = ( p + d * t ).xy; float a = abs( h.x ) - 0.37, e, y = h.y - belt;
    if ( i == 0 ) e = hBox( vec2( a, y ), vec2( 0.0, -0.2 ), vec2( 0.32, 0.27 ), 0.07 );
    else if ( i == 1 ) e = min( hBox( vec2( a, y ), vec2( 0.0, -0.16 ), vec2( 0.22, 0.3 ), 0.09 ), hBox( vec2( a, y ), vec2( 0.0, 0.23 ), vec2( 0.11, 0.075 ), 0.05 ) );
    else e = h.x < 0.0 ? min( length( vec2( a, y - 0.24 ) * vec2( 1.12, 0.9 ) ) - 0.095, hBox( vec2( a, y ), vec2( 0.0, -0.17 ), vec2( 0.2, 0.26 ), 0.12 ) ) : 1.0;
    if ( e < w ) { vec3 s = i == 2 ? ( y > 0.13 ? vec3( 0.16, 0.1, 0.075 ) : vec3( 0.07, 0.075, 0.1 ) ) : vec3( 0.062, 0.06, 0.058 ); c = mix( c, s * ( 0.55 + 0.9 * smoothstep( -0.3, 0.35, y ) ), smoothstep( w, -w, e ) ); best = mix( best, t, step( e, 0.0 ) ); }
  }
  if ( cop ) hOfficer( p, d, best, c );
  return c * lit;
}`;
const COLOR = `#include <color_fragment>
  float hm = floor( vM.x + 0.5 ), cop = vState.w, hPix = length( fwidth( vOP ) );
  hRough = 0.34; hMetal = 0.45; hCoat = 1.0; hGlass = 0.0; hEm = vec3( 0.0 );
  vec3 pc = max( diffuseColor.rgb, vec3( 0.014, 0.0145, 0.016 ) );
  float side = sign( vOP.x ), along = - side * vOP.z;
  if ( hm < 0.5 || hm == ${MAT.door}.0 || hm == ${MAT.roof}.0 ) {
    if ( cop > 0.5 ) {
      // Coast Patrol: black, white doors cut on the slant, a white roof with the unit's number, a red and a blue line
      hMetal = 0.1; vec3 white = vec3( 0.8, 0.82, 0.84 ); float aw = hPix + 0.001;
      if ( hm == ${MAT.door}.0 ) {
        float lean = vOP.z + ( vOP.y - vCab.x ) * 0.42, f = smoothstep( -aw, aw, lean + 0.86 ) * smoothstep( aw, -aw, lean - 0.8 );
        pc = mix( pc, white, f );
        float l = vCab.x - 0.075 - vOP.y; pc = mix( pc, vec3( 0.02, 0.09, 0.55 ), f * smoothstep( aw, 0.0, abs( l ) - 0.011 ) ); pc = mix( pc, vec3( 0.6, 0.015, 0.02 ), f * smoothstep( aw, 0.0, abs( l - 0.028 ) - 0.007 ) );
        float t = hLetter( vec2( ( along + 0.66 ) / 1.32, ( vOP.y - vCab.x + 0.33 ) / 0.17 ), vec2( 0.0, 0.5 ), vec2( 1.0, 1.0 ) );
        pc = mix( pc, vec3( 0.012, 0.016, 0.03 ), t * f );
      }
      if ( hm == ${MAT.roof}.0 ) {
        pc = white; float n = mod( floor( vFlash.z + 0.5 ), 90.0 ) + 10.0, d1 = floor( n / 10.0 ), d0 = mod( n, 10.0 );
        vec2 q = vec2( vOP.x / 0.56 + 0.5, ( 0.72 - vOP.z ) / 0.44 ); float ink = hLetter( vec2( q.x * 2.0, q.y ), vec2( 0.5 + 0.05 * d1, 0.0 ), vec2( 0.55 + 0.05 * d1, 0.5 ) ) + hLetter( vec2( q.x * 2.0 - 1.0, q.y ), vec2( 0.5 + 0.05 * d0, 0.0 ), vec2( 0.55 + 0.05 * d0, 0.5 ) );
        pc = mix( pc, vec3( 0.012, 0.016, 0.03 ), ink );
      }
      // the name again across the tail
      if ( vON.z > 0.6 ) pc = mix( pc, white, hLetter( vec2( vOP.x / 0.6 + 0.5, ( vOP.y - vCab.x + 0.105 ) / 0.075 ), vec2( 0.0, 0.5 ), vec2( 1.0, 1.0 ) ) );
    }
    float gap = ( 1.0 - smoothstep( 0.0035, 0.0035 + hPix, vM.y ) ) * min( 1.0, 0.0075 / max( hPix, 1e-4 ) );
    float lip = ( 1.0 - smoothstep( 0.006, 0.02 + hPix, vM.y ) ) * min( 1.0, 0.02 / max( hPix, 1e-4 ) );
    pc *= ( 1.0 - 0.28 * lip ) * ( 1.0 - 0.9 * gap ); hCoat = 1.0 - gap;
    // the road's dust low on the doors, shade under the shoulder's turn
    float low = 1.0 - smoothstep( 0.22, 0.62, vOP.y ); pc = mix( pc, vec3( 0.16, 0.145, 0.125 ), low * 0.16 ); hRough += 0.2 * low; hCoat *= 1.0 - 0.45 * low;
  } else if ( hm == ${MAT.trim}.0 ) { pc = vec3( 0.022, 0.0225, 0.024 ); hRough = 0.62; hMetal = 0.0; hCoat = 0.0; }
  else if ( hm == ${MAT.dark}.0 ) { pc = vec3( 0.008 ); hRough = 0.55; hMetal = 0.0; hCoat = 0.0; }
  else if ( hm == ${MAT.glass}.0 ) { pc = vec3( 0.0 ); hRough = 0.04; hMetal = 0.0; hCoat = 0.0; hGlass = 1.0; hEm = hCabin( vOP, normalize( vOP - vEyeO ) ) * mix( 0.025, 0.62, uDay ); }
  else if ( hm == ${MAT.chrome}.0 ) { pc = vec3( 0.7, 0.71, 0.73 ); hRough = 0.14; hMetal = 1.0; hCoat = 0.0; }
  else if ( hm == ${MAT.steel}.0 ) { pc = vec3( 0.09, 0.093, 0.1 ); hRough = 0.36; hMetal = 0.75; hCoat = 0.0; }
  else if ( hm == ${MAT.head}.0 ) {
    // a dark well, a strip of light along its top and down its outer end, two lenses, the blinker under them
    vec2 u = vH; float px = fwidth( u.x ) + 1e-4, py = fwidth( u.y ) + 1e-4;
    pc = vec3( 0.035 ) + 0.05 * step( 0.5, fract( u.x * 26.0 ) ) * ( 1.0 - smoothstep( 0.02, 0.05, px ) ); hRough = 0.2; hMetal = 0.6;
    float strip = smoothstep( 0.8 - py, 0.8 + py, u.y ) * ( 1.0 - smoothstep( 0.93 - py, 0.93 + py, u.y ) ) * step( 0.03, u.x ) + smoothstep( 0.93 - px, 0.93 + px, u.x ) * step( 0.12, u.y ) * step( u.y, 0.93 );
    float on = max( uNightK, cop ), turn = vOP.x < 0.0 ? vState.y : vState.z;
    hEm += vec3( 1.0, 1.02, 1.08 ) * min( 1.0, strip ) * mix( 1.3, 2.6, on ) * ( 1.0 - turn );
    hEm += vec3( 2.6, 0.95, 0.06 ) * turn * min( 1.0, strip + step( u.y, 0.16 ) );
    for ( int i = 0; i < 2; i ++ ) { vec2 q = vec2( ( u.x - ( i == 0 ? 0.3 : 0.64 ) ) * 3.4, u.y - 0.42 ); float r = length( q ), w = fwidth( r ) + 1e-3;
      float ring = smoothstep( w, 0.0, abs( r - 0.3 ) - 0.035 ), lens = smoothstep( 0.27 + w, 0.27, r );
      pc = mix( pc, vec3( 0.6 ), ring ); pc = mix( pc, vec3( 0.12, 0.15, 0.19 ), lens );
      hEm += lens * vec3( 0.3, 0.36, 0.42 ) * uDay * smoothstep( 0.25, 0.0, length( q - vec2( -0.07, 0.09 ) ) ); hEm += lens * vec3( 1.0, 0.97, 0.9 ) * 4.2 * on * ( 1.0 - 0.6 * r / 0.27 ); }
  } else if ( hm == ${MAT.tail}.0 ) {
    // a red shell, a tube of light round it, rows of small lamps that fill it under braking, a clear reversing lamp
    vec2 u = vH; float px = fwidth( u.x ) + 1e-4, py = fwidth( u.y ) + 1e-4, ed = min( min( u.x, 1.0 - u.x ) * 3.0, min( u.y, 1.0 - u.y ) );
    pc = vec3( 0.2, 0.006, 0.01 ); hRough = 0.16; hMetal = 0.0;
    float tube = smoothstep( 0.1 - py, 0.1 + py, ed ) * ( 1.0 - smoothstep( 0.24 - py, 0.24 + py, ed ) ), inside = smoothstep( 0.3, 0.3 + py, ed );
    float led = mix( 0.55, 0.25 + 0.75 * smoothstep( 0.3, 0.7, 0.5 + 0.5 * cos( u.x * 100.0 ) ) * smoothstep( 0.2, 0.7, 0.5 + 0.5 * cos( u.y * 25.0 ) ), 1.0 - smoothstep( 0.01, 0.03, px ) );
    float turn = vOP.x < 0.0 ? vState.y : vState.z, br = vState.x;
    if ( abs( vOP.x ) < 0.2 ) { tube = 0.0; inside = 1.0; turn = 0.0; }
    hEm += vec3( 1.0, 0.035, 0.03 ) * ( tube * ( mix( 0.55, 1.5, uNightK ) + 2.0 * br ) + inside * led * ( 0.05 + 0.25 * uNightK + 2.6 * br ) );
    hEm += vec3( 2.4, 0.75, 0.03 ) * turn * step( u.y, 0.5 ) * inside;
  } else if ( hm == ${MAT.grille}.0 ) {
    // blades over a dark well: their tops take the sky, and the well shows more of itself from above
    vec3 d = normalize( vOP - vEyeO ); float y = vOP.y * 34.0, w = fwidth( y ), f = fract( y ), blade = smoothstep( 0.5 - w, 0.5 + w, f );
    float x = abs( fract( vOP.x * 16.0 + step( 0.5, fract( y * 0.5 ) ) * 0.5 ) - 0.5 );
    pc = mix( vec3( 0.006 ), vec3( 0.075, 0.077, 0.082 ) * ( 0.5 + 0.9 * f ), mix( blade, 0.4, smoothstep( 0.3, 0.8, w ) ) * ( 0.8 + 0.2 * step( 0.06, x ) ) ); hRough = 0.35; hMetal = 0.4; hCoat = 0.25;
  } else if ( hm == ${MAT.plate}.0 ) { pc = vec3( 0.72, 0.73, 0.74 ); hRough = 0.4; hMetal = 0.0; hCoat = 0.3; vec2 u = vec2( vON.z > 0.0 ? 0.5 + vOP.x / 0.31 : 0.5 - vOP.x / 0.31, vH.y );
    pc = mix( pc, vec3( 0.02, 0.05, 0.22 ), hLetter( ( u - vec2( 0.05, 0.12 ) ) / vec2( 0.9, 0.62 ), vec2( 0.0, 0.0 ), vec2( 0.5, 0.5 ) ) ); pc = mix( pc, vec3( 0.75, 0.2, 0.02 ), step( 0.84, u.y ) ); }
  else if ( hm == ${MAT.tyre}.0 ) { pc = vec3( 0.017, 0.0172, 0.018 ); hRough = 0.86; hMetal = 0.0; hCoat = 0.0; }
  else if ( hm == ${MAT.rim}.0 ) { pc = mix( vec3( 0.42, 0.43, 0.45 ), vec3( 0.05 ), cop * 0.85 ); hRough = 0.26; hMetal = 0.9; hCoat = 0.0; }
  else if ( hm == ${MAT.disc}.0 ) { float r = length( vOP.yz ); pc = mix( vec3( 0.03 ), vec3( 0.32, 0.31, 0.3 ), step( 0.22, r ) * step( r, 0.52 ) ); pc = mix( pc, vec3( 0.12, 0.122, 0.128 ), 0.6 * vFlash.w ); hRough = 0.4; hMetal = 0.8; hCoat = 0.0; }
  else {
    // the light bar's lenses: clear plastic over cells of light, each half on its own beat
    vec3 c = hm == ${MAT.red}.0 ? vec3( 1.0, 0.03, 0.025 ) : hm == ${MAT.blue}.0 ? vec3( 0.03, 0.16, 1.0 ) : vec3( 0.75, 0.8, 0.9 );
    float on = hm == ${MAT.red}.0 ? vFlash.x : hm == ${MAT.blue}.0 ? vFlash.y : 0.12 * max( vFlash.x, vFlash.y ), w = fwidth( vH.x ) + 1e-3, f = abs( fract( vH.x ) - 0.5 );
    float cell = mix( smoothstep( 0.46, 0.46 - min( w, 0.4 ), f ) * ( 0.6 + 0.4 * smoothstep( 0.4, 0.0, f ) ), 0.8, smoothstep( 0.2, 0.7, w ) );
    pc = c * 0.16 + 0.015; hRough = 0.12; hMetal = 0.0; hEm = ( c * 5.0 + 0.35 ) * on * on * cell + c * 0.1 * uDay;
  }
  diffuseColor.rgb = pc;`;
const EMISSIVE = `#include <emissivemap_fragment>
  totalEmissiveRadiance += hEm;
  // the light bars near it, on the paint and in the lacquer
  { vec3 V = normalize( vViewPosition );
    for ( int i = 0; i < ${SIRENS}; i ++ ) {
      vec3 L = ( viewMatrix * vec4( uSiren[ i ], 1.0 ) ).xyz + vViewPosition; float d2 = dot( L, L ); if ( d2 > 900.0 ) continue;
      vec3 l = L / sqrt( d2 ), c = uSirenC[ i ] / ( 1.5 + d2 ) * ( 1.0 - d2 / 900.0 ); float nl = max( 0.0, dot( normal, l ) + 0.15 );
      totalEmissiveRadiance += c * ( ( diffuseColor.rgb * 0.8 + 0.01 ) * nl + ( hCoat + hGlass + 0.3 * hMetal ) * 1.6 * pow( max( 0.0, dot( normal, normalize( l + V ) ) ), 140.0 ) ); } }`;

export class HeroCars {
  readonly group = new THREE.Group();
  readonly mat: THREE.MeshPhysicalMaterial;
  readonly u = { uDay: { value: 1 }, uNightK: { value: 0 }, uLetters: LETTERS, ...SIREN };
  private bodies = new Map<HeroKind, THREE.InstancedMesh>();
  private gear: Record<'sedan' | 'suv', THREE.InstancedMesh>;
  private wheels: THREE.InstancedMesh; private glow: THREE.InstancedMesh;
  private all: THREE.InstancedMesh[] = []; private prime = 4;
  private lamps = new Map<HeroKind, ReturnType<typeof heroLamps>>();
  private hubs = new Map<HeroKind, { x: number; r: number; z: [number, number]; w: number }>();
  private cab = new Map<HeroKind, THREE.Vector4>();
  private readonly near = Array.from({ length: SIRENS }, () => ({ d: 1e9, x: 0, y: 0, z: 0, r: 0, b: 0 }));
  constructor(lampM: THREE.Material) {
    this.u.uLetters.value = sheet();
    const m = this.mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, clearcoat: 1, clearcoatRoughness: 0.035, roughness: 0.3, metalness: 0.5 });
    m.name = 'hero-car';
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', VERT_PARS).replace('#include <begin_vertex>', VERT);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', FRAG_PARS).replace('#include <color_fragment>', COLOR)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = hRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = hMetal;')
        .replace('#include <emissivemap_fragment>', EMISSIVE).replace('#include <lights_fragment_maps>', BOUNCE)
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n  material.clearcoat = hCoat; material.clearcoatF0 = vec3( 0.055 ); if ( hGlass > 0.5 ) material.specularColor = vec3( 0.075, 0.08, 0.085 );');
    };
    m.customProgramCacheKey = () => 'hero-car';
    const mk = (g: THREE.BufferGeometry, mat: THREE.Material, n: number, shadow: boolean, tint = true) => {
      const im = new THREE.InstancedMesh(g, mat, n); im.count = 0; im.visible = false; im.frustumCulled = false; im.castShadow = shadow; im.receiveShadow = shadow; im.name = g.name || 'hero-glow';
      im.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3).setUsage(THREE.DynamicDrawUsage);
      if (tint) for (const k of ['aState', 'aFlash', 'aCab']) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
      this.group.add(im); this.all.push(im); return im;
    };
    for (const k of HERO_KINDS) {
      const S = TRAFFIC_SPECS[k]; this.bodies.set(k, mk(heroBody(k), m, CAP, true)); this.lamps.set(k, heroLamps(k));
      this.hubs.set(k, { x: S.wid / 2 - 0.115, r: S.r, z: axlesOf(k), w: k === 'pickup' ? 1.25 : 1.05 });
      this.cab.set(k, new THREE.Vector4(k === 'van' ? S.belt + 0.05 : HERO_LOOK[k].cowl - 0.02, S.roof, S.ws1 + (k === 'van' ? 0.5 : 0.42), k === 'van' || k === 'coupe' ? 9 : Math.min(S.bl0 - 0.05, S.ws1 + 1.28)));
    }
    this.gear = { sedan: mk(heroGear('sedan', TRAFFIC_SPECS.sedan.roof), m, GEAR, true), suv: mk(heroGear('suv', TRAFFIC_SPECS.suv.roof), m, GEAR, true) };
    this.wheels = mk(heroWheel(), m, CAP * 12, true);
    // the lamps' glow in the dark: a fan of light in the far cars' own lamp material (alpha 0: it adds)
    const g = new THREE.BufferGeometry(), N = 12, p: number[] = [], c: number[] = [], n: number[] = [];
    for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, b = ((i + 1) / N) * Math.PI * 2; p.push(0, 0, 0, Math.cos(a), Math.sin(a), 0, Math.cos(b), Math.sin(b), 0); c.push(1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0); n.push(0, 0, 1, 0, 0, 1, 0, 0, 1); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4));
    this.glow = mk(g, lampM, CAP * 12, false, false);
    this.group.name = 'hero-cars';
  }
  /** a class of the traffic's that has one, and room for one more of it */
  takes(id: string): HeroKind | null { const k = KIND[id]; return k && this.bodies.get(k)!.count < CAP && this.wheels.count + 4 <= CAP * 12 && this.glow.count + 4 <= CAP * 12 ? k : null; }
  begin(night: number) { for (const o of this.tails) o.d = 1e9; for (const m of this.all) m.count = 0; this.u.uNightK.value = night; this.u.uDay.value = 1 - night; for (const o of this.near) o.d = 1e9; }

  private put(m: THREE.InstancedMesh, at: THREE.Matrix4, s: HeroState, kind: HeroKind, col?: THREE.Color) {
    const i = m.count++, g = m.geometry; m.setMatrixAt(i, at); if (col) m.setColorAt(i, col);
    (g.attributes.aState as THREE.BufferAttribute).setXYZW(i, s.brake, s.left, s.right, s.cop ? 1 : 0); (g.attributes.aFlash as THREE.BufferAttribute).setXYZW(i, s.red, s.blue, s.seed, s.blur);
    const c = this.cab.get(kind)!; (g.attributes.aCab as THREE.BufferAttribute).setXYZW(i, c.x, c.y, c.z, c.w);
  }
  /** one car, where the traffic has it; `spin`: its wheels' turn (rad) */
  car(kind: HeroKind, at: THREE.Matrix4, col: THREE.Color, s: HeroState, spin: number, away = 99) {
    this.put(this.bodies.get(kind)!, at, s, kind, col);
    const H = this.hubs.get(kind)!, L = this.lamps.get(kind)!; Q.setFromAxisAngle(AX, -spin); S3.set(H.w, H.r, H.r);
    for (const x of [-H.x, H.x]) for (const z of H.z) this.put(this.wheels, W4.compose(P.set(x, H.r, z), Q, S3).premultiply(at), s, kind);
    if (away < 60) this.tail(at, L, s.brake, away);
    if (this.u.uNightK.value > 0.01) for (const x of [1, -1]) {
      this.shine(at, x * L.tail[0], L.tail[1], L.tail[2], 0.5, ID, 0.5 * (1 + 1.3 * s.brake), 0.03, 0.035); this.shine(at, x * L.head[0], L.head[1], L.head[2], 0.8, TURN, 0.95, 0.95, 0.9);
    }
    if (s.cop && (kind === 'sedan' || kind === 'suv') && this.gear[kind].count < GEAR) this.put(this.gear[kind], at, s, kind);
  }
  // the nearest tail lamps, for the road to mirror
  private readonly tails = Array.from({ length: SIRENS }, () => ({ d: 1e9, x: 0, y: 0, z: 0, k: 0 }));
  private tail(at: THREE.Matrix4, L: ReturnType<typeof heroLamps>, brake: number, d: number) {
    const N = this.tails; let k = -1, worst = d; for (let i = 0; i < SIRENS; i++) if (N[i].d > worst) { worst = N[i].d; k = i; }
    if (k >= 0) { const o = N[k]; P.set(0, L.tail[1], L.tail[2]).applyMatrix4(at); o.d = d; o.x = P.x; o.y = P.y; o.z = P.z; o.k = brake; }
  }
  private shine(at: THREE.Matrix4, x: number, y: number, z: number, r: number, q: THREE.Quaternion, cr: number, cg: number, cb: number) {
    const i = this.glow.count++; this.glow.setMatrixAt(i, W4.compose(P.set(x, y, z), q, S3.set(r, r * 0.8, r)).premultiply(at)); this.glow.instanceColor!.setXYZ(i, cr, cg, cb);
  }
  /** a light bar at a place in the scene, `d` m off: the nearest few light what is round them */
  siren(x: number, y: number, z: number, d: number, red: number, blue: number) {
    const N = this.near; let k = -1, worst = d; for (let i = 0; i < SIRENS; i++) if (N[i].d > worst) { worst = N[i].d; k = i; }
    if (k >= 0) { const o = N[k]; o.d = d; o.x = x; o.y = y; o.z = z; o.r = red; o.b = blue; }
  }
  /** the frame is complete: what changed goes up */
  end() {
    const k = 4 + 18 * this.u.uNightK.value;
    for (let i = 0; i < SIRENS; i++) { const o = this.near[i], on = o.d < 1e8; SIREN.uSiren.value[i].set(o.x, on ? o.y : -999, o.z); SIREN.uSirenC.value[i].set(on ? k * (o.r + 0.03 * o.b) : 0, on ? k * (0.03 * o.r + 0.14 * o.b) : 0, on ? k * (o.b * 1.15 + 0.03 * o.r) : 0); }
    {
      const night = this.u.uNightK.value, on = Math.max(GLINT.wet, 0.8 * night); let n = 0; const g = GLINT.uGlint.value, c = GLINT.uGlintC.value;
      if (on > 0.05) {
        for (const o of this.near) if (o.d < 60) { const e = on * (5 + 11 * night), r = o.r * o.r, b = o.b * o.b; g[n].set(o.x, o.y, o.z); c[n++].set(e * r, 0.04 * e * (r + 3 * b), e * 1.2 * b); }
        for (const o of this.tails) if (o.d < 60) { const e = on * (0.8 + 2.5 * o.k + night * (2.8 + 2.5 * o.k)); g[n].set(o.x, o.y, o.z); c[n++].set(e, 0.035 * e, 0.03 * e); }
      }
      GLINT.uGlintN.value = n;
    }
    const prime = this.prime > 0 && !!this.prime--;
    for (const m of this.all) {
      if (prime && !m.count) { m.setMatrixAt(0, NONE); m.count = 1; }          // (its first frames, folded to nothing: on the graphics chip before a drive needs it)
      m.visible = m.count > 0; if (!m.count) continue;
      const up = (a: THREE.BufferAttribute) => { a.updateRanges.length = 0; a.addUpdateRange(0, m.count * a.itemSize); a.needsUpdate = true; };
      up(m.instanceMatrix); if (m.instanceColor && m !== this.wheels && m !== this.gear.sedan && m !== this.gear.suv) up(m.instanceColor);
      if (m !== this.glow) for (const n of ['aState', 'aFlash', 'aCab']) up(m.geometry.attributes[n] as THREE.BufferAttribute);
    }
  }
  /** what it draws now (tests, the budget) */
  get stats() { let calls = 0, tris = 0; const kinds: Record<string, number> = {}; for (const m of this.all) if (m.count) { calls++; const t = (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3; tris += t * m.count; kinds[m.name] = m.count; } return { calls, tris, kinds }; }
  dispose() { for (const m of this.all) { m.dispose(); m.geometry.dispose(); } this.mat.dispose(); LETTERS.value?.dispose(); LETTERS.value = null; GLINT.uGlintN.value = 0; for (let i = 0; i < SIRENS; i++) SIREN.uSirenC.value[i].set(0, 0, 0); this.group.removeFromParent(); }
}

/** the box truck's and the trailer's big flat sides, worked out from the place on them: sheets riveted to posts, rails, the red
 * and white tape along the bottom, doors with their rods at the back, our own name on the side, the road's dirt. `detail` 0
 * (Low, Medium, Retro): exactly as they were. `box`: its front and back (z), its floor and roof (y) */
export function panelShade(m: THREE.MeshStandardMaterial, detail: { value: number }, box: THREE.Vector4) {
  const uBox = { value: box };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uDetail = detail; sh.uniforms.uBox = uBox; sh.uniforms.uLetters = LETTERS;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBP, vBN;').replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvBP = position; vBN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vBP, vBN; uniform float uDetail; uniform vec4 uBox; uniform sampler2D uLetters;
float pH( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float pN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( pH( i ), pH( i + vec2( 1.0, 0.0 ) ), f.x ), mix( pH( i + vec2( 0.0, 1.0 ) ), pH( i + vec2( 1.0 ) ), f.x ), f.y ); }
float pL( float d, float w, float f ) { float g = max( w, f ); return clamp( ( g - d ) / f + 0.5, 0.0, 1.0 ) * min( 1.0, w / f ); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
	if ( uDetail > 0.5 && vBP.z > uBox.x - 0.03 && vBP.z < uBox.y + 0.03 && vBP.y > uBox.z - 0.02 ) {
		float h = vBP.y - uBox.z, H = uBox.w - uBox.z, len = uBox.y - uBox.x, z = vBP.z - uBox.x, fy = fwidth( vBP.y ) + 1e-4, fz = fwidth( vBP.z ) + 1e-4, fx = fwidth( vBP.x ) + 1e-4; vec3 c = diffuseColor.rgb;
		float pale = step( 0.3, dot( c, vec3( 0.333 ) ) ); vec3 ink = mix( vec3( 0.85 ), vec3( 0.03, 0.075, 0.2 ), pale );
		if ( abs( vBN.x ) > 0.7 ) {
			float n = floor( len / 1.22 + 0.5 ), s = z / len * n, e = min( fract( s ), 1.0 - fract( s ) ) * len / n;
			// our own name and a sweep of colour under it, each sheet a shade of its own
			c *= 0.95 + 0.07 * pH( vec2( floor( s ), 3.0 ) );
			float along = vBP.x > 0.0 ? len * 0.5 - z : z - len * 0.5, w = min( 5.6, len * 0.72 ), y0 = h - H * 0.45;
			vec2 p = vec2( along / w + 0.5, y0 / ( w * 0.17 ) + 0.1 ), g = clamp( p, 0.0, 1.0 ), in_ = step( vec2( 0.0 ), p ) * step( p, vec2( 1.0 ) );
			c = mix( c, ink, textureGrad( uLetters, g * vec2( 0.5 ), dFdx( p ) * 0.5, dFdy( p ) * 0.5 ).r * in_.x * in_.y );
			float band = H * 0.3 + 0.16 * sin( along / len * 3.4 + 0.6 ), wide = 0.05 + 0.1 * smoothstep( -0.5, 0.5, along / len );
			c = mix( c, vec3( 0.75, 0.16, 0.03 ), pL( abs( h - band ), wide, fy ) ); c = mix( c, ink, pL( abs( h - band + wide + 0.09 ), 0.03, fy ) );
			// the posts: a pressed edge either side, rivets down it
			c *= 1.0 - 0.32 * pL( abs( e - 0.03 ), 0.006, fz ); c *= 1.0 + 0.1 * pL( abs( e - 0.045 ), 0.008, fz );
			vec2 r = vec2( e - 0.015, ( fract( h / 0.11 ) - 0.5 ) * 0.11 ); c *= 1.0 - 0.3 * smoothstep( 0.009, 0.004, length( r ) ) * smoothstep( 0.02, 0.006, fy );
			float edge = min( z, len - z ); c = mix( c, vec3( 0.42, 0.43, 0.45 ), pL( edge, 0.06, fz ) );
		} else if ( vBN.z > 0.7 ) {
			float x = abs( vBP.x ), rod = min( abs( x - 0.28 ), abs( x - 0.78 ) );
			c *= 1.0 - 0.7 * pL( x, 0.009, fx ); c = mix( c, vec3( 0.5, 0.51, 0.53 ), pL( rod, 0.017, fx ) ); c *= 1.0 - 0.35 * pL( abs( rod - 0.03 ), 0.008, fx );
			float hinge = pL( abs( fract( h / H * 4.0 ) - 0.5 ) * H / 4.0, 0.035, fy ) * step( 1.0, x ); c = mix( c, vec3( 0.3 ), hinge );
			c = mix( c, vec3( 0.1 ), pL( abs( h - H * 0.36 ), 0.03, fy ) * step( rod, 0.11 ) ); c = mix( c, vec3( 0.42, 0.43, 0.45 ), pL( H - h, 0.09, fy ) );
		}
		if ( abs( vBN.y ) < 0.5 ) {
			float rail = pL( h, 0.13, fy ) + pL( H - h, 0.07, fy ); c = mix( c, vec3( 0.36, 0.37, 0.39 ), min( 1.0, rail ) );
			float run = abs( vBN.x ) > 0.7 ? vBP.z : vBP.x; c = mix( c, step( 0.5, fract( run / 0.62 ) ) > 0.5 ? vec3( 0.62, 0.02, 0.02 ) : vec3( 0.8 ), pL( abs( h - 0.065 ), 0.026, fy ) );
			// rain's streaks from the top rail, the road's dirt from the bottom
			float st = pN( vec2( run * 7.0, h * 0.35 ) ), di = pN( vec2( run * 1.3, h * 2.1 ) );
			c *= 1.0 - 0.16 * smoothstep( 0.55, 0.9, st ) * smoothstep( 0.1, 1.0, h / H ); c = mix( c, vec3( 0.21, 0.19, 0.165 ), 0.5 * smoothstep( 0.75, 0.0, h - 0.5 * di ) * ( 0.4 + 0.6 * st ) );
		}
		diffuseColor.rgb = c;
	} else if ( uDetail > 0.5 && uBox.y > 8.0 && vBP.z > uBox.x && vBP.y > 0.2 && abs( vBN.x ) > 0.7 && abs( vBP.x ) > 1.0 && vBP.z < uBox.y ) {
		// the trailer's skirt: long grey panels on a frame, darkest low down
		float s = ( vBP.z - uBox.x ) / 1.53, f = fwidth( vBP.z ) + 1e-4, e = min( fract( s ), 1.0 - fract( s ) ) * 1.53, d = pN( vec2( vBP.z * 1.3, vBP.y * 5.0 ) );
		vec3 c = vec3( 0.46, 0.47, 0.485 ) * ( 0.95 + 0.08 * pH( vec2( floor( s ), 5.0 ) ) ); c *= 1.0 - 0.5 * pL( e, 0.007, f ); c = mix( c, vec3( 0.17, 0.155, 0.135 ), 0.75 * smoothstep( 1.1, 0.35, vBP.y - 0.3 * d ) );
		diffuseColor.rgb = c;
	}`);
  };
  m.customProgramCacheKey = () => 'traffic-panel';
  return m;
}
const NONE = new THREE.Matrix4().makeScale(0, 0, 0);
const AX = new THREE.Vector3(1, 0, 0), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S3 = new THREE.Vector3(), W4 = new THREE.Matrix4(), ID = new THREE.Quaternion(), TURN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
