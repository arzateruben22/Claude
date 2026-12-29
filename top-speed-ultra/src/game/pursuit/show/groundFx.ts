// The ground show's fire, light and smoke (Pursuit, crazier, 2026-12-22): one instanced draw call of small quads, every
// kind made in the shader (no texture, so no memory for one). A sprite is one of:
//   GLOW   a round light facing you          POOL   light lying on the road
//   FIRE   a flame from its foot to its tip  JET    the nitro's blue-white flame, with its shock diamonds
//   SMOKE  a rolling puff, lit by the sky    PLUME  a flare's thin rising smoke
//   SPARK  a hot streak                      LINE   a bar of light (the strip's edge, a rush of air, a streak on the road)
//   CONE   a traffic cone, solid: round, so it is the same from every side (the SWAT wall's; its colour is the light on it)
//   BOARD  the SWAT wall's lit board, solid: "SWAT" over an arrow to the right. It stands the way it faces (its axis) on its lower right
//          corner; its least size on screen makes it the thing you can read from far off
//   CHIP   a piece of the barrier or the car, solid, tumbling
// Premultiplied blend, one for two looks: a sprite's `over` is how much it covers what is behind it (smoke, a flame's
// body by day), the rest of its light adds. A sprite never gets smaller on screen than its `px`, so a flare 250 m off is
// a point you can see and not a flicker. Particles (sparks, smoke, streaks) come from a fixed pool, kept in world
// metres so they stay where they were and survive the origin's moves. Nothing is allocated while driving.

import * as THREE from 'three';
import { ORIGIN } from '../../world/Path';

export const GLOW = 0, POOL = 1, FIRE = 2, JET = 3, SMOKE = 4, PLUME = 5, SPARK = 6, LINE = 7, CONE = 8, BOARD = 9, CHIP = 10;

/** m from the camera: a light is whole from here on, and gone at 0.28 of it (2.5 m); a sprite's `seed` can give its own
 * distance (negative: it never fades). A nozzle's flame and glow: 4 m, so your own burn is whole from the chase camera */
export const FADE_M = 9, NOZZLE_M = 4;

/** how high the board is by its width */
export const BOARD_H = 0.8, BOARD_Y = 3.3;
/** "SWAT" (letters 0 to 3) and "OC" (10, 11) as plain strokes, no texture: `w`: the letter and how far across it, and up it (0..1) */
export const LETTERS = /* glsl */`
vec2 soft;
float bar( vec2 p, float x0, float y0, float x1, float y1 ) { vec2 q = smoothstep( vec2( x0, y0 ) - soft, vec2( x0, y0 ) + soft, p ) * ( 1.0 - smoothstep( vec2( x1, y1 ) - soft, vec2( x1, y1 ) + soft, p ) ); return q.x * q.y; }
float letters( vec2 w ) {
	soft = fwidth( w ) * 0.6 + 0.001; float i = floor( w.x ); vec2 p = vec2( w.x - i, w.y );
	if ( i < 0.0 || ( i > 3.5 && i < 9.5 ) || i > 11.5 ) return 0.0;
	float k = 0.0, L = bar( p, 0.08, 0.0, 0.32, 1.0 ), R = bar( p, 0.68, 0.0, 0.92, 1.0 ), top = bar( p, 0.08, 0.79, 0.92, 1.0 ), foot = bar( p, 0.08, 0.0, 0.92, 0.21 );
	if ( i < 0.5 ) k = max( max( top, foot ), max( bar( p, 0.08, 0.395, 0.92, 0.605 ), max( bar( p, 0.08, 0.5, 0.32, 1.0 ), bar( p, 0.68, 0.0, 0.92, 0.5 ) ) ) );
	else if ( i < 1.5 ) k = max( max( bar( p, 0.05, 0.0, 0.25, 1.0 ), bar( p, 0.75, 0.0, 0.95, 1.0 ) ), max( bar( p, 0.4, 0.0, 0.6, 0.75 ), bar( p, 0.05, 0.0, 0.95, 0.2 ) ) );
	else if ( i < 2.5 ) k = max( max( L, R ), max( top, bar( p, 0.08, 0.3, 0.92, 0.5 ) ) );
	else if ( i < 3.5 ) k = max( bar( p, 0.06, 0.79, 0.94, 1.0 ), bar( p, 0.38, 0.0, 0.62, 1.0 ) );
	else k = max( max( L, i < 10.5 ? R : 0.0 ), max( top, foot ) );
	return k;
}`;

// A board ahead that the rear-view mirror on the screen would cover (uRoof: its left, right and lower edge, -1..1; no mirror: z 9), as
// from the seat of an upright phone: a low one of a single row, the word and then the arrow, hung between the mirror and the road.
// x, y: its size, z: how far below its place it hangs (m), w: 1 for the row. (closer than ROW_M it is beside you.
// (2026-12-27) that was 85, and the board was behind the mirror for the last second: where the gap is has to be there to read until the end)
const ROW_M = 5;
export const ROOF = /* glsl */`uniform vec3 uRoof;
vec4 hang( vec3 foot, vec3 r, float w ) {
  float h = w * ${BOARD_H.toFixed(2)}; vec4 c = projectionMatrix * viewMatrix * vec4( foot - r * 0.5 * w + vec3( 0.0, h, 0.0 ), 1.0 );
  float m = max( 0.05, c.w ), x = c.x / m, e = 0.5 * w * projectionMatrix[0][0] / m, up = ( c.y / m - uRoof.z ) * m / projectionMatrix[1][1];
  if ( m < ${ROW_M}.0 || up < 0.3 * h || min( x + e, uRoof.y ) - max( x - e, uRoof.x ) < 0.3 * e ) return vec4( w, h, 0.0, 0.0 );
  return vec4( w * 1.5, w * 0.4, clamp( up + w * 0.4 - h, -0.4 * w, ${BOARD_Y.toFixed(2)} ), 1.0 );
}
// (hung low it is where the team and the barrier stand, and they are in front of it: it comes this far towards the eye, the same place and size on the screen)
float fore( float m ) { return max( 0.4, 1.0 - 6.5 / max( m, 1.0 ) ); }`;
const VERT = /* glsl */`
${ROOF}
attribute vec3 aPos;
attribute vec4 aAxis;       // the way it stands, lies or flies, as long as it is (m); w: a seed (GLOW, POOL: where it fades, FADE_M)
attribute vec4 aP;          // kind, width (m), age 0..1, least size on screen (CSS px)
attribute vec4 aC;          // light, and how much it covers
uniform float uH;
varying vec2 vQ;
varying vec4 vC;
varying vec4 vP;            // kind, age, seed, distance
void main() {
  vQ = position.xy * 2.0; vC = aC;
  vec4 mv = viewMatrix * vec4( aPos, 1.0 );
  float dist = max( 0.05, -mv.z ), px = 2.0 * dist / ( projectionMatrix[1][1] * uH );
  float w = max( aP.y, aP.w * px );
  // a light close to whatever camera draws it (yours, the mirror's, the look back) fades out, so it never floods the picture
  float fade = aP.x < 0.5 ? ( aAxis.w == 0.0 ? ${FADE_M.toFixed(1)} : aAxis.w ) : aP.x < 1.5 ? aAxis.w : aP.x > 2.5 && aP.x < 3.5 ? ${NOZZLE_M.toFixed(1)} : 0.0;
  if ( fade > 0.0 ) vC *= smoothstep( fade * 0.28, fade, length( mv.xyz ) );
  vP = vec4( aP.x, aP.z, aAxis.w, dist );
  if ( aP.x > 0.5 && aP.x < 1.5 ) {
    vec3 f = aAxis.xyz, r = normalize( vec3( f.z, 0.0, -f.x ) );
    mv = viewMatrix * vec4( aPos + r * position.x * w + f * position.y, 1.0 );
    mv.xyz *= 0.985;                                        // (drawn a touch nearer, so it never fights the asphalt)
  } else if ( aP.x > 9.5 ) {                                // CHIP: turns over and over as it flies
    float a = aAxis.w * 6.283 + aP.z * ( 14.0 + 22.0 * aAxis.w ), c = cos( a ), s = sin( a ); vec2 q = position.xy * vec2( w, w * ( 0.35 + 0.65 * abs( sin( a * 0.7 + 1.0 ) ) ) );
    q *= smoothstep( 0.8, 2.4, -mv.z );                      // (one that flies at the camera is gone before it fills the picture)
    mv.xy += vec2( c * q.x - s * q.y, s * q.x + c * q.y );
  } else if ( aP.x > 8.5 ) {                                // BOARD: on its lower right corner, as you face it
    vec3 r = normalize( vec3( aAxis.z, 0.0, -aAxis.x ) );
    if ( dot( aAxis.xyz, cameraPosition - aPos ) < 0.0 ) vP.y = -1.0;      // (its back)
    vec4 b = aP.w > 0.0 ? hang( aPos, r, w ) : vec4( w, w * ${BOARD_H.toFixed(2)}, 0.0, 0.0 ); vP.z = b.w;
    mv = viewMatrix * vec4( aPos + r * ( position.x - 0.5 ) * b.x + vec3( 0.0, ( position.y + 0.5 ) * b.y - b.z, 0.0 ), 1.0 );
    mv.xyz *= b.w > 0.5 ? 0.98 * fore( -mv.z ) : clamp( 1.0 - 0.06 / dist, 0.9, 0.996 );   // (in front of the panel it hangs on, 6 cm at least, from either side: swat.ts)
  } else if ( dot( aAxis.xyz, aAxis.xyz ) > 1e-6 ) {
    vec3 a = ( viewMatrix * vec4( aAxis.xyz, 0.0 ) ).xyz, s = cross( a, mv.xyz );
    s = dot( s, s ) > 1e-9 ? normalize( s ) : vec3( 1.0, 0.0, 0.0 );
    a *= max( 1.0, aP.w * px / length( a ) );
    mv.xyz += a * ( position.y + 0.5 ) + s * position.x * w;
  } else mv.xy += position.xy * w;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */`
uniform float uTime;
uniform float uSky;         // the light on smoke: 1 by day
uniform float uBands;       // Retro: flat steps of light
varying vec2 vQ;
varying vec4 vC;
varying vec4 vP;
float hash( vec2 p ) { p = fract( p * vec2( 123.34, 345.45 ) ); p += dot( p, p + 34.345 ); return fract( p.x * p.y ); }
float noise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( hash( i ), hash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( hash( i + vec2( 0.0, 1.0 ) ), hash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
float fbm( vec2 p ) { return noise( p ) * 0.6 + noise( p * 2.1 + 7.3 ) * 0.4; }
float band( float x, float n ) { return uBands > 0.5 ? floor( x * n + 0.5 ) / n : x; }
${LETTERS}
void main() {
  float k = vP.x, age = vP.y, seed = vP.z, r = length( vQ ), y = vQ.y * 0.5 + 0.5;
  vec3 light = vec3( 0.0 ); float cover = 0.0;
  if ( k < 0.5 ) {                                          // GLOW
    float s = max( 0.0, 1.0 - r ), i = s * s * s * 0.8 + smoothstep( 0.7, 1.0, s ) * 0.9;      // (never in steps: a step is a ring)
    light = vC.rgb * i + vec3( smoothstep( 0.8, 1.0, s ) ) * max( vC.r, vC.b ) * 0.4; cover = vC.a * smoothstep( 0.12, 0.7, s );
  } else if ( k < 1.5 ) {                                   // POOL
    float s = max( 0.0, 1.0 - r ); s *= s; light = vC.rgb * s; cover = vC.a * s;
  } else if ( k < 2.5 ) {                                   // FIRE: a body that narrows, licked by rising noise
    float n = fbm( vec2( vQ.x * 1.6 + seed * 17.0, y * 2.4 - uTime * 3.4 ) );
    float x = vQ.x + ( n - 0.5 ) * 1.3 * y, w = 0.78 * pow( max( 0.0, 1.0 - y ), 0.62 ) * smoothstep( -0.04, 0.14, y ) + 0.001;
    float b = clamp( 1.0 - abs( x ) / w, 0.0, 1.0 ), h = clamp( b * ( 1.35 - y ) * ( 0.55 + 0.9 * n ), 0.0, 1.0 );
    h = band( smoothstep( 0.06, 0.75, h ), 4.0 );
    light = vC.rgb * h * 1.25 + vec3( 1.0, 0.62, 0.3 ) * smoothstep( 0.72, 1.0, h ) * vC.r; cover = vC.a * smoothstep( 0.1, 0.55, h );
  } else if ( k < 3.5 ) {                                   // JET: a hot core with shock diamonds, a blue sheath that tapers and tears
    float n = fbm( vec2( vQ.x * 2.4 + seed * 9.0, y * 4.0 - uTime * 11.0 ) );
    float w = mix( 0.5, 0.95, smoothstep( 0.0, 0.14, y ) ) * pow( max( 0.0, 1.0 - y ), 0.8 ) + 0.001;
    float b = clamp( 1.0 - abs( vQ.x + ( n - 0.5 ) * 0.7 * y ) / w, 0.0, 1.0 );
    float dia = 0.72 + 0.28 * cos( y * 30.0 - 1.0 ), fade = ( 1.0 - y ) * ( 0.55 + 0.75 * n + 0.4 * ( 1.0 - y ) );
    float core = b * b * b * pow( max( 0.0, 1.0 - y * 1.25 ), 1.5 ) * dia;
    light = vC.rgb * b * b * fade * 1.5 + vec3( 0.85, 0.95, 1.0 ) * core * 2.4 * min( 1.0, vC.b * 0.55 ); cover = vC.a * min( 1.0, b * b * fade + core );
  } else if ( k < 4.5 ) {                                   // SMOKE
    float n = fbm( vQ * 1.5 + vec2( seed * 31.0, seed * 13.0 - age * 1.3 ) );
    float d = ( 1.0 - smoothstep( 0.25, 1.0, r + ( n - 0.5 ) * 0.9 ) ) * ( 1.0 - smoothstep( 0.78, 1.0, r ) );
    float a = band( d * vC.a, 5.0 ) * smoothstep( 1.4, 5.0, vP.w );
    light = vC.rgb * uSky * ( 0.62 + 0.5 * n + 0.22 * vQ.y ) * a; cover = a;
  } else if ( k < 5.5 ) {                                   // PLUME
    float n = fbm( vec2( vQ.x * 1.2 + seed * 11.0, y * 2.2 - uTime * 0.9 ) );
    float w = mix( 0.12, 0.85, y ), x = vQ.x + ( n - 0.5 ) * 1.1 * y - 0.25 * y * y;
    float a = ( 1.0 - smoothstep( 0.0, 0.9, abs( x ) / w ) ) * smoothstep( 0.0, 0.12, y ) * ( 1.0 - y ) * ( 1.0 - y ) * smoothstep( 0.25, 0.75, n ) * 1.7 * vC.a * smoothstep( 3.0, 14.0, vP.w );
    light = ( vec3( 0.72, 0.7, 0.7 ) * uSky + vC.rgb * pow( 1.0 - y, 5.0 ) ) * a; cover = a;
  } else if ( k < 6.5 ) {                                   // SPARK: white hot, then yellow, then red
    float b = ( 1.0 - abs( vQ.x ) ) * smoothstep( 0.0, 0.7, y ) * ( 1.0 - smoothstep( 0.86, 1.0, y ) ), f = 1.0 - age;
    light = mix( vC.rgb * vec3( 1.0, 0.45, 0.3 ), vC.rgb + vec3( 0.5 ), f * f ) * b * f * 2.2; cover = vC.a * b * f;
  } else if ( k > 9.5 ) {                                   // CHIP: a flat piece, its edge lit
    light = vC.rgb * ( 0.7 + 0.5 * step( 0.55, vQ.y ) ); cover = 1.0;
  } else if ( k > 8.5 ) {                                   // BOARD: a dark panel in a pale frame. vC: its lamps, its word, the daylight on it, how far it is there; age: how far the light has run along its arrow
    vec2 p = vec2( vQ.x * 0.5 + 0.5, y ), a = fwidth( p ) + 0.0001; float rim = max( smoothstep( 0.965 - a.x, 0.965 + a.x, abs( vQ.x ) ), smoothstep( 0.955 - a.y, 0.955 + a.y, abs( y * 2.0 - 1.0 ) ) );
    light = mix( vec3( 0.010, 0.013, 0.020 ), vec3( 0.5, 0.53, 0.58 ), rim ) * ( 0.12 + 0.88 * vC.b ); cover = vC.a;
    if ( age > -0.5 ) {
      float ink = letters( seed > 0.5 ? vec2( ( p.x - 0.04 ) / 0.57 * 4.0, ( p.y - 0.15 ) / 0.7 ) : vec2( ( p.x - 0.075 ) / 0.85 * 4.0, ( p.y - 0.64 ) / 0.27 ) );
      if ( seed > 0.5 ) { p = vec2( ( p.x - 0.62 ) / 0.38, 0.32 + ( p.y - 0.5 ) * 0.62 ); a = fwidth( p ) + 0.0001; }      // (the row: hang())
      float s = abs( p.y - 0.32 ), arrow = max( smoothstep( 0.075 - a.x, 0.075 + a.x, p.x ) * ( 1.0 - smoothstep( 0.60 - a.x, 0.60 + a.x, p.x ) ) * ( 1.0 - smoothstep( 0.092 - a.y, 0.092 + a.y, s ) ),
        smoothstep( 0.54 - a.x, 0.54 + a.x, p.x ) * ( 1.0 - smoothstep( -a.y, a.y, s - 0.255 * ( 0.93 - p.x ) / 0.39 ) ) );
      vec2 g = fract( p * vec2( 30.0, 24.0 ) ) - 0.5; float dots = mix( 1.25 * smoothstep( 0.52, 0.30, length( g ) ), 1.0, smoothstep( 0.006, 0.011, a.x ) );      // (near it, the lamps of a real arrow board)
      light = mix( light, vec3( 1.0, 0.40, 0.015 ) * vC.r * ( 0.5 + 0.5 * smoothstep( p.x - 0.22, p.x + 0.04, age ) ), arrow * dots );
      light = mix( light, vec3( 0.95, 0.97, 1.0 ) * vC.g, ink );
    } else light = mix( light, vec3( 0.09, 0.1, 0.115 ) * ( 0.12 + 0.88 * vC.b ), max( step( abs( fract( p.x * 4.0 ) - 0.5 ), 0.07 ), step( abs( p.y - 0.5 ), 0.03 ) ) );      // (its back: the ribs)
    light *= vC.a;
  } else if ( k > 7.5 ) {                                   // CONE: a foot, a body that narrows, two white bands, shaded round
    float w = y < 0.08 ? 0.98 : mix( 0.72, 0.13, y ), a = fwidth( vQ.x ) + 0.001, n = vQ.x / w;
    vec3 c = y < 0.08 ? vec3( 0.03 ) : ( y > 0.36 && y < 0.55 ) || ( y > 0.68 && y < 0.8 ) ? vec3( 0.92 ) : vec3( 1.0, 0.2, 0.02 );
    cover = smoothstep( w + a, w - a, abs( vQ.x ) ); light = c * vC.rgb * ( 0.4 + 0.65 * sqrt( max( 0.0, 1.0 - n * n ) ) - 0.12 * n ) * cover;
  } else {                                                  // LINE
    float e = smoothstep( 0.0, 0.12, y ) * ( 1.0 - smoothstep( 0.88, 1.0, y ) ), s = 1.0 - abs( vQ.x );
    light = vC.rgb * band( s * s * 0.45 + smoothstep( 0.7, 0.95, s ), 4.0 ) * e; cover = vC.a * smoothstep( 0.6, 0.9, s ) * e;
  }
  if ( cover < 0.003 && light.r + light.g + light.b < 0.006 ) discard;
  // (smoke drawn straight to the screen, the rear view's: its colour is turned into the screen's first and thinned after. Thinned first, a few puffs over each other burnt out to white)
  float thin = k > 3.5 && k < 4.5 ? max( cover, 0.003 ) : 1.0;
  gl_FragColor = vec4( light / thin, cover );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb *= thin;
}`;

export class GroundFx {
  readonly mesh: THREE.Mesh;
  readonly u = { uH: { value: 800 }, uTime: { value: 0 }, uSky: { value: 1 }, uBands: { value: 0 }, uRoof: { value: new THREE.Vector3(0, 0, 9) } };
  n = 0;                                     // sprites this frame
  dropped = 0;                               // (tests) sprites there was no room for, ever
  sparks = 0; smokes = 0;                    // particles alive
  private readonly pos: Float32Array; private readonly axis: Float32Array; private readonly par: Float32Array; private readonly col: Float32Array;
  private readonly attrs: THREE.InstancedBufferAttribute[]; private readonly ranges: { start: number; count: number }[];
  private readonly geo: THREE.InstancedBufferGeometry;
  // the particles: kind (-1: free), place and speed (world, m), age and life (s), width at birth and at the end, colour, cover
  private readonly N: number;
  private readonly k: Int8Array; private readonly q: Float32Array; private readonly w: Float64Array;
  private next = 0;

  /** `cap` sprites at most in one frame; `parts` of them particles */
  constructor(readonly cap = 300, parts = 120) {
    this.N = parts;
    this.pos = new Float32Array(cap * 3); this.axis = new Float32Array(cap * 4); this.par = new Float32Array(cap * 4); this.col = new Float32Array(cap * 4);
    this.k = new Int8Array(parts).fill(-1); this.q = new Float32Array(parts * 13); this.w = new Float64Array(parts * 3);
    const base = new THREE.PlaneGeometry(1, 1), g = this.geo = new THREE.InstancedBufferGeometry();
    g.index = base.index; g.setAttribute('position', base.getAttribute('position'));
    const at = (name: string, a: Float32Array, n: number) => { const x = new THREE.InstancedBufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, x); return x; };
    this.attrs = [at('aPos', this.pos, 3), at('aAxis', this.axis, 4), at('aP', this.par, 4), at('aC', this.col, 4)];
    this.ranges = this.attrs.map(() => ({ start: 0, count: 0 }));
    g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.mesh = new THREE.Mesh(g, m); this.mesh.name = 'ground-fx'; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 6; this.mesh.userData.retroSkip = true;
  }

  clear() { this.k.fill(-1); this.n = this.sparks = this.smokes = 0; }
  last = 0;                                  // and in the one before
  begin() { this.last = this.n; this.n = 0; }
  /** one sprite, in the scene's metres (relative to ORIGIN) */
  add(kind: number, x: number, y: number, z: number, ax: number, ay: number, az: number, width: number, px: number, r: number, g: number, b: number, over = 0, age = 0, seed = 0) {
    const i = this.n; if (i >= this.cap) { this.dropped++; return; }
    this.n++;
    const p = this.pos, a = this.axis, q = this.par, c = this.col, i3 = i * 3, i4 = i * 4;
    p[i3] = x; p[i3 + 1] = y; p[i3 + 2] = z; a[i4] = ax; a[i4 + 1] = ay; a[i4 + 2] = az; a[i4 + 3] = seed;
    q[i4] = kind; q[i4 + 1] = width; q[i4 + 2] = age; q[i4 + 3] = px; c[i4] = r; c[i4 + 1] = g; c[i4 + 2] = b; c[i4 + 3] = over;
  }
  /** one particle, in world metres. The oldest place in the pool is reused when it is full. */
  emit(kind: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, w0: number, w1: number, r: number, g: number, b: number, over: number, len = 0) {
    const i = this.next; this.next = (i + 1) % this.N;
    const q = this.q, o = i * 13; this.k[i] = kind; this.w[i * 3] = x; this.w[i * 3 + 1] = y; this.w[i * 3 + 2] = z;
    q[o] = vx; q[o + 1] = vy; q[o + 2] = vz; q[o + 3] = 0; q[o + 4] = life; q[o + 5] = w0; q[o + 6] = w1; q[o + 7] = r; q[o + 8] = g; q[o + 9] = b; q[o + 10] = over; q[o + 11] = len; q[o + 12] = (i * 0.618034) % 1;
  }
  /** move the particles on and write them. `cx`, `cz`: your car's own speed (a spark's streak is what a camera beside you sees) */
  particles(dt: number, cx: number, cz: number, floor: number) {
    let sparks = 0, smokes = 0; const q = this.q, W = this.w;
    for (let i = 0; i < this.N; i++) {
      const k = this.k[i]; if (k < 0) continue;
      const o = i * 13; q[o + 3] += dt; const life = q[o + 4], age = q[o + 3] / life;
      if (age >= 1) { this.k[i] = -1; continue; }
      if (k === SPARK) {
        q[o + 1] -= 9.8 * dt;
        if (W[i * 3 + 1] < floor + 0.03 && q[o + 1] < 0) q[o + 1] *= -0.45;                  // (they skip on the road)
      } else if (k === CHIP) {
        q[o + 1] -= 9.8 * dt;
        if (W[i * 3 + 1] < floor + 0.06 && q[o + 1] < 0) { q[o + 1] = q[o + 1] > -1.2 ? 0 : q[o + 1] * -0.38; q[o] *= 0.55; q[o + 2] *= 0.55; W[i * 3 + 1] = floor + 0.06; }      // (they clatter, slide and lie)
      } else if (k === SMOKE) { const f = Math.exp(-dt * 1.8); q[o] *= f; q[o + 2] *= f; q[o + 1] += (0.9 - q[o + 1]) * dt; }
      W[i * 3] += q[o] * dt; W[i * 3 + 1] += q[o + 1] * dt; W[i * 3 + 2] += q[o + 2] * dt;
      const x = W[i * 3] - ORIGIN.x, y = W[i * 3 + 1], z = W[i * 3 + 2] - ORIGIN.z, w = q[o + 5] + (q[o + 6] - q[o + 5]) * age, over = q[o + 10];
      if (k === SPARK) {
        sparks++; const e = 0.028;
        this.add(SPARK, x, y, z, (q[o] - cx) * e, q[o + 1] * e + 0.02, (q[o + 2] - cz) * e, w, 1.6, q[o + 7], q[o + 8], q[o + 9], over, age, q[o + 12]);
      } else if (k === SMOKE) {
        smokes++; const a = over * Math.min(1, age * 8) * (1 - age) * (1 - age * 0.4);
        this.add(SMOKE, x, y, z, 0, 0, 0, w, 0, q[o + 7], q[o + 8], q[o + 9], a, age, q[o + 12]);
      } else if (k === CHIP) {
        // (it stops turning where it lies: its age stands for how far it has turned)
        const still = q[o + 1] === 0 && Math.abs(q[o]) + Math.abs(q[o + 2]) < 1.5; if (!still) q[o + 11] = age; else q[o] = q[o + 2] = 0;
        this.add(CHIP, x, y, z, 0, 0, 0, w * Math.min(1, (1 - age) * 6), 1.5, q[o + 7], q[o + 8], q[o + 9], over, q[o + 11], q[o + 12]);
      } else {                                                                              // a rush of air: a line along the road
        const v = Math.hypot(cx, cz) || 1, l = q[o + 11], a = Math.min(1, age * 5) * Math.min(1, (1 - age) * 4);
        this.add(LINE, x, y, z, (cx / v) * l, 0, (cz / v) * l, w, over > 0 ? 2 : 1, q[o + 7] * a, q[o + 8] * a, q[o + 9] * a, over * a, age, 0);
      }
    }
    this.sparks = sparks; this.smokes = smokes;
  }
  end() {
    this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; if (!this.n) return;
    for (let i = 0; i < this.attrs.length; i++) { const a = this.attrs[i], r = this.ranges[i]; r.count = this.n * a.itemSize; a.updateRanges[0] = r; a.needsUpdate = true; }
  }
}
