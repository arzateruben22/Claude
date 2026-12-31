// Vega & Vinnie's blacked out (owner, 2026-12-29: "make Vega and vinnies blocked out as well too, and it's only at night time
// with the dark mirrors with stone and rainbow lights in the background of it and it has muffled bass playing in the dark. And
// the outside patio has lounges of chairs and has like a super fancy super boujee outside patio hangout"; brief
// owner-refs/briefs/vv-blacked-out/BRIEF.md). Nobody but the guests gets past the door: the guard asks for ID and your wallet
// is empty. The rooms are all still built behind the glass, so letting players in again is VV_SHUT set to false.
import * as THREE from 'three';
export { VV_SHUT } from '../../../game/vvShut';

/** the club's clock (seconds) for the lights behind the glass; the page moves it once a frame */
export const CLUB = { t: { value: 0 }, on: { value: 1 } };

const LIGHTS = /* glsl */`
uniform float uClubT, uClubOn; varying vec2 vClub;
vec3 clubHue( float h ) { h = 0.79 + 0.25 * sin( 6.2832 * h ); return pow( 0.5 + 0.5 * cos( 6.2832 * ( h + vec3( 0.0, 0.67, 0.33 ) ) ), vec3( 1.5 ) ); }
float clubHash( float n ) { return fract( sin( n * 91.7 ) * 4375.5 ); }
vec3 clubLights( vec2 q ) {
  float t = uClubT, beat = 0.55 + 0.45 * pow( 0.5 + 0.5 * cos( t * 13.0 ), 3.0 ); vec3 c = vec3( 0.0 );
  for ( int i = 0; i < 2; i ++ ) {                                   // the washes, each its own colour, drifting
    float k = float( i ), x = q.x / 5.2 + k * 0.5, id = floor( x ), f = fract( x ) - 0.5 + 0.16 * sin( t * ( 0.5 + 0.2 * k ) + id * 2.1 );
    float y = q.y - 1.7 - 0.7 * sin( t * 0.4 + id * 1.7 + k );
    c += clubHue( t * 0.03 + k * 0.16 + id * 0.05 ) * exp( - f * f * 34.0 - y * y * 1.3 ) * smoothstep( 0.5, 0.3, abs( f ) ) * ( 0.45 + 0.55 * beat );
  }
  for ( int i = 0; i < 1; i ++ ) {                                   // the beams, swinging from the ceiling
    float k = float( i ), s = q.x * 0.21 + ( 3.8 - q.y ) * 0.5 * sin( t * ( 0.55 + 0.2 * k ) + k * 2.4 ) + k * 0.5;
    c += clubHue( t * 0.03 + 0.1 + floor( s + 0.5 ) * 0.08 ) * pow( 0.5 + 0.5 * cos( 6.2832 * s ), 160.0 ) * 0.55 * smoothstep( 0.2, 3.2, q.y );
  }
  return c;
}
vec3 clubMirror( vec3 r ) {                                          // the night in the glass: a deep sky over the city's towers
  float az = atan( r.z, r.x ) * 26.0, id = floor( az ), h = clubHash( id ), y = r.y, top = 0.05 + 0.2 * h * h;
  vec3 c = vec3( 0.006, 0.008, 0.022 ) * smoothstep( 0.6, 0.0, abs( y ) );
  vec2 w = fract( vec2( az * 5.0, y * 70.0 ) ); float on = step( 0.62, clubHash( floor( az * 5.0 ) + floor( y * 70.0 ) * 17.0 ) ) * step( 0.25, w.x ) * step( 0.35, w.y );
  float tower = step( 0.005, y ) * step( y, top ) * step( 0.35, clubHash( id + 5.0 ) );
  return c * ( 1.0 - 0.6 * tower ) + tower * on * mix( vec3( 0.034, 0.022, 0.01 ), h > 0.5 ? vec3( 0.034, 0.006, 0.03 ) : vec3( 0.005, 0.024, 0.034 ), step( 0.45, h ) );
}
float clubCrowd( vec2 q ) {                                          // people dancing: only their shapes, soft through the glass
  float x = q.x / 0.72, id = floor( x ), h = clubHash( id ), f = ( fract( x ) - 0.5 ) * 0.72;
  f += 0.16 * ( clubHash( id + 3.1 ) - 0.5 ); float y = q.y - 1.36 - 0.42 * h - 0.05 * abs( sin( uClubT * 6.5 + id * 1.3 ) ); f += 0.04 * sin( uClubT * 3.2 + id );
  float head = smoothstep( 0.17, 0.09, length( vec2( f, y ) ) ), body = smoothstep( 0.27, 0.17, abs( f ) ) * smoothstep( - 0.1, - 0.22, y );
  return step( 0.42, clubHash( id + 7.3 ) ) * max( head, body );
}`;

/** the black mirror glass: it reflects the night, and behind it the club's rainbow light moves with depth. The geometry's uv is
 *  metres along the wall and up it */
export function clubGlass(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0x07080c, roughness: 0.06, metalness: 0.95, envMapIntensity: 0.8, emissive: 0x000000 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uClubT = CLUB.t; sh.uniforms.uClubOn = CLUB.on;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vClub;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvClub = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + LIGHTS).replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
{
  vec3 cp = - vViewPosition, d1 = dFdx( cp ), d2 = dFdy( cp ); vec2 u1 = dFdx( vClub ), u2 = dFdy( vClub );
  float det = u1.x * u2.y - u2.x * u1.y, sg = det < 0.0 ? - 1.0 : 1.0;
  vec3 tx = normalize( ( d1 * u2.y - d2 * u1.y ) * sg ), ty = normalize( ( d2 * u1.x - d1 * u2.x ) * sg ), dir = normalize( cp );
  vec2 deep = clamp( vec2( dot( dir, tx ), dot( dir, ty ) ) / max( 0.25, abs( dot( dir, normalize( vNormal ) ) ) ), - 1.6, 1.6 );
  vec3 lit = clubLights( vClub + deep * 2.2 ) * ( 1.0 - 0.8 * clubCrowd( vClub + deep * 0.8 ) );
  float seam = min( abs( fract( vClub.x / 1.5 + 0.5 ) - 0.5 ) * 1.5, abs( vClub.y - 2.45 ) ), line = smoothstep( 0.012, 0.03, seam );
  float edge = smoothstep( 0.4, 1.0, vClub.y ) * smoothstep( 3.5, 2.7, vClub.y );
  totalEmissiveRadiance += clubMirror( inverseTransformDirection( reflect( dir, normalize( vNormal ) ), viewMatrix ) ) * line * uClubOn;
  totalEmissiveRadiance += lit * lit * 0.2 * uClubOn * line * ( 0.3 + 0.7 * edge );
  diffuseColor.rgb *= 0.25 + 0.75 * line;
}`);
  };
  m.customProgramCacheKey = () => 'club-glass';
  return m;
}
