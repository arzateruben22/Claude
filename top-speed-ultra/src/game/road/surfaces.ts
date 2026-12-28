// The Ultra leap, step 3: the freeway's surfaces on High and Ultra (preset.post). No painted sheets: every surface is
// worked out in its material's shader from two small tiling textures shared by all of them (T.grain, T.wear), so
// the grain is as fine at the bumper as the screen can show, nothing repeats lane to lane, and the 26 MB of asphalt
// and concrete maps are never made. Retro, Low and Medium keep the painted maps (Roads, Terrain).

import * as THREE from 'three';
import * as T from '../textures';

// The lamps near you, mirrored in the road when it is wet or dark (traffic/hero.ts fills them in): the nearest light bars,
// then the nearest tail lamps. Where (scene metres), what they shine, how many are on, how much the road mirrors (0 none).
export const GLINTS = 8;
export const GLINT = { uGlint: { value: Array.from({ length: GLINTS }, () => new THREE.Vector3(0, -999, 0)) }, uGlintC: { value: Array.from({ length: GLINTS }, () => new THREE.Vector3()) }, uGlintN: { value: 0 }, wet: 0 };
const GLINT_PARS = `
uniform vec3 uGlint[ ${GLINTS} ], uGlintC[ ${GLINTS} ]; uniform int uGlintN;`;
const GLINT_LIGHT = `#include <emissivemap_fragment>
	if ( uGlintN > 0 ) {
		vec3 gV = normalize( vViewPosition ), gN = normalize( mix( vNormal, normal, 0.35 ) ); float gP = mix( 70.0, 230.0, sWet );
		for ( int i = 0; i < ${GLINTS}; i ++ ) {
			if ( i >= uGlintN ) break;
			vec3 gL = ( viewMatrix * vec4( uGlint[ i ], 1.0 ) ).xyz + vViewPosition; float gD = length( gL ); if ( gD > 70.0 ) continue; gL /= gD;
			vec3 gH = normalize( gL + gV ); float f = 0.03 + 0.97 * pow( 1.0 - clamp( dot( gH, gV ), 0.0, 1.0 ), 5.0 );
			totalEmissiveRadiance += uGlintC[ i ] * f * pow( max( 0.0, dot( gN, gH ) ), gP ) * mix( 0.22, 1.0, sWet ) * ( 1.0 - gD / 70.0 ) * ( 0.55 + 0.9 * sB.g );
		}
	}`;

export type SurfaceKind = 'asphalt' | 'pcc' | 'shoulder' | 'wall' | 'jersey' | 'ground';

// Shared by all: the maps are grain (r the stones' tones, g slow cloud, ba the stones' relief) and wear (r tar and
// cracks, g stains, b each leaf's own tone, a its shape). sTone is linear reflectance, sN a tilt in the surface.
const COMMON = `
float sH( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
// a line w wide at distance d, never narrower than the pixel f and fainter as it is
float sLine( float d, float w, float f ) { float g = max( w, f ); return clamp( ( g - d ) / f + 0.5, 0.0, 1.0 ) * min( 1.0, w / f ); }
float sGauss( float x ) { return exp( - x * x ); }`;

const START = `
	vec3 sCol; vec2 sN; float sRough;
	float sWet = 1.0 - smoothstep( 0.3, 1.0, roughness );`;

// the lanes: p in metres, x across from a lane line, y along
const lane = (len: number) => `
	vec2 sP = vMapUv * vec2( 3.66, ${len} ), sF = max( vec2( length( vec2( dFdx( sP.x ), dFdy( sP.x ) ) ), length( vec2( dFdx( sP.y ), dFdy( sP.y ) ) ) ), vec2( 1e-4 ) );
	float sU = fract( vMapUv.x ), sL = floor( vMapUv.x );
	vec4 sB = texture2D( map, mat2( 0.8, 0.6, -0.6, 0.8 ) * sP / 4.3 );
	vec4 sC = texture2D( map, sP / vec2( 33.0, 57.0 ) + 0.31 );
	vec4 sD = texture2D( map, vec2( sP.x / 2.9, sP.y / 91.0 ) );
	// the wheel paths wander a little, the oil drips between them
	float sW = ( sC.g - 0.5 ) * 0.09;
	float sPath = sGauss( ( sU - 0.27 + sW ) / 0.085 ) + sGauss( ( sU - 0.73 + sW ) / 0.085 );
	float sOil = sGauss( ( sU - 0.5 + sW ) / 0.075 ) * smoothstep( 0.3, 0.75, sD.g );
	// hard braking: a pair of black streaks in one lane now and then, drifting a little as they die away
	float sSkid = 0.0; {
		vec2 c = mod( vec2( sL, floor( sP.y / 46.0 ) ), 250.0 ); float h = sH( c + 71.0 );
		if ( h < 0.17 ) {
			float k = sH( c + 9.0 ), y0 = 3.0 + 14.0 * k, len = 9.0 + 14.0 * fract( k * 7.0 ), y = fract( sP.y / 46.0 ) * 46.0 - y0, u = clamp( y / len, 0.0, 1.0 );
			float x = abs( abs( ( sU - 0.5 ) * 3.66 - ( k - 0.5 ) * 1.5 * u * u ) - 0.78 );
			sSkid = ( 1.0 - smoothstep( 0.07, 0.115 + sF.x, x ) ) * smoothstep( 0.0, 1.5, y ) * ( 1.0 - smoothstep( 0.55, 1.0, u ) ) * step( y, len ) * ( 0.45 + 0.75 * sD.r ) * ( 0.5 + 0.5 * fract( h * 41.0 ) );
		}
	}`;

const ASPHALT = `${START}${lane(3.66)}
	{
		vec4 a = texture2D( map, sP / 1.15 );
		float t = 0.225 * ( 0.5 + a.r ) * ( 1.0 + ( sB.g - 0.5 ) * 0.5 + ( sC.g - 0.5 ) * 0.7 + ( sD.g - 0.5 ) * 0.4 );
		t += smoothstep( 0.72, 1.0, a.r ) * 0.16;
		float rough = 0.94 - 0.2 * sPath - 0.08 * a.r;
		t *= 1.0 - 0.17 * sPath - 0.34 * sOil; rough -= 0.16 * sOil + 0.07 * sPath; t *= 1.0 - 0.6 * sSkid; rough -= 0.12 * sSkid;
		sN = ( a.ba - 0.5 ) * ( 0.95 - 0.35 * sPath ) + ( sB.ba - 0.5 ) * 0.2;
		// a cut-out and filled patch in one cell in eleven, newer, darker and smoother, its edge sealed with tar
		vec2 cell = vec2( sL, floor( vMapUv.y / 3.0 ) ); float h = sH( mod( cell, 250.0 ) ), k = sH( mod( cell, 250.0 ) + 31.0 );
		if ( h < 0.09 ) {
			vec2 q = vec2( sU * 3.66, fract( vMapUv.y / 3.0 ) * 10.98 ) - vec2( mix( 1.3, 2.3, k ), 5.0 + 1.5 * k );
			vec2 r = abs( q ) - vec2( 0.85 + 0.35 * fract( k * 7.0 ), 1.1 + 2.4 * fract( k * 13.0 ) ); float e = max( r.x, r.y ) + ( sB.g - 0.5 ) * 0.05;
			float f = max( sF.x, sF.y ) + 0.01, in_ = clamp( 0.5 - e / f, 0.0, 1.0 );
			t = mix( t, 0.115 * ( 0.6 + 0.8 * a.r ) * ( 0.9 + 0.4 * k ), in_ * 0.8 );
			float seal = sLine( abs( e ), 0.028, f );
			t = mix( t, 0.042, seal * 0.85 ); rough = mix( rough, 0.5, seal );
		}
		// tar: sealed cracks where the pavement is tired, and the paver's seam under a lane line here and there
		vec2 w = texture2D( roughnessMap, sP / 6.1 + vec2( sL * 0.37, 0.0 ) ).rg;
		float tired = smoothstep( 0.47, 0.6, sC.g + ( sB.g - 0.5 ) * 0.25 );
		float tar = smoothstep( 0.62, 1.0, w.r + ( a.r - 0.5 ) * 0.2 + ( sB.g - 0.5 ) * 0.45 ) * tired * 0.6;
		tar = max( tar, sLine( min( sU, 1.0 - sU ) * 3.66 + ( sB.g - 0.5 ) * 0.07, 0.011 + 0.02 * smoothstep( 0.5, 0.7, sB.g ), sF.x + 0.005 ) * smoothstep( 0.5, 0.62, sD.g ) * 0.8 );
		t = mix( t, 0.055, tar * 0.8 ); rough = mix( rough, 0.5, tar ); sN *= 1.0 - 0.7 * tar;
		t *= 1.0 - 0.3 * w.g * ( 0.35 + sPath * 0.3 + sOil );
		sCol = t * mix( vec3( 1.03, 0.99, 0.93 ), vec3( 0.97, 0.995, 1.02 ), sB.g ); sRough = rough * ( 1.0 - 0.42 * sWet * smoothstep( 0.3, 0.8, sB.g * 0.45 + sC.g * 0.55 + 0.1 * sPath ) );
	}`;

const PCC = `${START}${lane(4.57)}
	{
		// (diamond ground: the grain is drawn out along the road)
		vec4 a = texture2D( map, sP * vec2( 1.0, 0.42 ) / 0.95 );
		float y = vMapUv.y + 0.06 * sU, v = fract( y ), jd = min( v, 1.0 - v ) * 4.57, ld = min( sU, 1.0 - sU ) * 3.66;
		vec2 slab = mod( vec2( sL, floor( y ) ), 251.0 ); float A = sH( slab ), B = sH( slab + 17.0 ), C = sH( slab + 5.0 );
		float t = 0.335 * ( 0.8 + 0.4 * a.r ) * ( 1.0 - 0.3 * ( 1.0 - smoothstep( 0.05, 0.2, a.r ) ) ) * ( 1.0 + ( sB.g - 0.5 ) * 0.36 + ( sC.g - 0.5 ) * 0.4 + ( sD.g - 0.5 ) * 0.3 );
		t *= 1.0 + ( A - 0.5 ) * 0.27 + ( B > 0.92 ? 0.2 : B < 0.06 ? -0.2 : 0.0 );
		float rough = 0.88 - 0.2 * sPath - 0.05 * a.r;
		// rubber down the wheel paths, broken up, and the drip line
		t *= 1.0 - ( 0.13 + 0.2 * smoothstep( 0.35, 0.7, sD.g ) ) * sPath - 0.32 * sOil; rough -= 0.14 * sOil + 0.08 * sPath; t *= 1.0 - 0.62 * sSkid; rough -= 0.12 * sSkid;
		sN = ( a.ba - 0.5 ) * ( 0.42 - 0.18 * sPath ) + ( sB.ba - 0.5 ) * 0.14;
		vec2 w = texture2D( roughnessMap, sP / 6.1 + vec2( A, C ) * step( 0.5, B ) ).rg;
		// one slab in six is cracked, a hairline that comes and goes
		float crack = C < 0.16 ? smoothstep( 0.68, 1.05, w.r + ( a.r - 0.5 ) * 0.3 + ( sB.g - 0.5 ) * 0.6 ) : 0.0;
		// the joints: sawn, sealed, their edges spalled and the slab dirtier beside them
		float chip = 0.009 + 0.024 * smoothstep( 0.55, 0.8, sB.g ) * a.r;
		float joint = max( sLine( jd, chip, sF.y + 0.003 ), sLine( ld, chip * 0.7, sF.x + 0.003 ) * 0.9 );
		t *= 1.0 - 0.13 * exp( - jd * 7.0 ) - 0.1 * exp( - ld * 9.0 );
		float tar = max( joint * 0.85, crack * 0.4 );
		t = mix( t, 0.06, tar ); rough = mix( rough, 0.6, tar ); sN *= 1.0 - 0.6 * tar;
		t *= 1.0 - 0.34 * w.g * ( 0.4 + 0.25 * sPath + sOil );
		sCol = t * mix( vec3( 1.04, 1.0, 0.915 ), vec3( 1.0, 1.0, 0.965 ), sB.g + ( A - 0.5 ) * 0.6 ); sRough = rough * ( 1.0 - 0.42 * sWet * smoothstep( 0.3, 0.8, sB.g * 0.45 + sC.g * 0.55 + 0.1 * sPath ) );   // (rain stands in the low places)
	}`;

// (u is about 1 at the barrier's foot on either side: grit, sand and shade gather there)
const SHOULDER = `${START}
	{
		vec2 p = vMapUv * vec2( 2.9, 3.0 );
		vec4 a = texture2D( map, p / 1.3 ), b = texture2D( map, mat2( 0.8, 0.6, -0.6, 0.8 ) * p / 5.3 ), c = texture2D( map, p / vec2( 41.0, 67.0 ) );
		vec2 w = texture2D( roughnessMap, p / 6.7 ).rg;
		float foot = abs( vMapUv.x - 1.0 ), t = 0.24 * ( 0.5 + a.r ) * ( 1.0 + ( b.g - 0.5 ) * 0.6 + ( c.g - 0.5 ) * 0.6 );
		float tar = smoothstep( 0.62, 1.0, w.r + ( b.g - 0.5 ) * 0.45 ) * smoothstep( 0.42, 0.55, c.g );
		float grit = ( 1.0 - smoothstep( 0.1, 0.42 + 0.3 * b.g, foot ) ) * smoothstep( 0.25, 0.6, b.g + a.r * 0.3 );
		t = mix( t, 0.05, tar * 0.85 ); t *= 1.0 - 0.25 * w.g;
		sCol = mix( t * vec3( 1.02, 1.0, 0.95 ), vec3( 0.36, 0.3, 0.215 ) * ( 0.45 + 1.1 * a.r ), grit * 0.75 );
		sCol *= 0.5 + 0.5 * smoothstep( 0.08, 0.3, foot );
		sN = ( a.ba - 0.5 ) * 1.6 + ( b.ba - 0.5 ) * 0.4; sRough = mix( 0.95, 0.55, tar );
	}`;

// Along a wall the maps' periods all divide WALL_WRAP, so its v can run on from chunk to chunk and start again there unseen.
export const WALL_WRAP = 1656;
const every = (n: number) => (WALL_WRAP / n).toFixed(7);
// A wall's face: h up it in metres, s along it. The back and the cap keep the top's u, so there h is from the
// chunk's own height (sPos, the vertex position) and the courses still run level.
const face = (tall: number, tile: number) => `${START}
	float sTop = step( 0.984, vMapUv.x ), sh_ = ( vMapUv.x - 0.01 ) / 0.98 * ${tall.toFixed(2)}, sS = vMapUv.y * ${tile.toFixed(2)};
	vec2 sP = vec2( mix( sh_, sPos.y, sTop ), sS ), sF = max( fwidth( sP ), vec2( 1e-4 ) );
	vec4 sB = texture2D( map, sP.yx / vec2( ${every(448)}, 2.9 ) ), sC = texture2D( map, vec2( sS / ${every(20)}, 0.37 + sP.x / 60.0 ) );
	float sStreak = texture2D( map, vec2( sS / 2.3, sP.x / 21.0 ) ).g;`;

const WALL = `${face(4.6, T.WALL_TILE)}
	{
		vec4 a = texture2D( map, sP.yx / 0.72 );
		float course = floor( sP.x / 0.2 ), cx = fract( sP.x / 0.2 ), bl = sS / 0.3833 + 0.5 * mod( course, 2.0 ), bx = fract( bl );
		float id = sH( mod( vec2( course, floor( bl ) ), 251.0 ) );
		float bay = fract( vMapUv.y ) * 4.6, pil = 1.0 - smoothstep( 0.4, 0.4 + sF.y, bay ), pe = min( abs( bay - 0.4 ), 4.6 - bay );
		vec2 e = vec2( min( cx, 1.0 - cx ) * 0.2, min( bx, 1.0 - bx ) * 0.3833 );
		float mortar = max( sLine( e.x, 0.006, sF.x ), sLine( e.y, 0.006, sF.y ) ) * ( 1.0 - pil );
		// each block its own shade, split-faced and rounded into its joints; the pilasters cast smooth
		float t = mix( 0.36 * ( 0.78 + 0.44 * id ) * ( 0.62 + 0.76 * a.r ), 0.45 * ( 0.9 + 0.2 * a.r ), pil );
		t = mix( t, 0.2, mortar * 0.8 );
		float near_ = clamp( 0.05 / max( sF.x, sF.y ), 0.0, 1.0 );
		vec2 bev = vec2( ( 1.0 - smoothstep( 0.0, 0.03, e.x ) ) * sign( cx - 0.5 ), ( 1.0 - smoothstep( 0.0, 0.03, e.y ) ) * sign( bx - 0.5 ) ) * near_ * ( 1.0 - pil );
		sN = ( a.ab - 0.5 ) * mix( 2.4, 0.5, pil ) + bev * 0.75 + ( sB.ab - 0.5 ) * 0.5;
		t *= 1.0 - 0.6 * sLine( pe, 0.03, sF.y );
		// weather: rain streaks from the cap, dust and splash at the foot, a slow drift of tone along the road
		float hh = mix( sh_, 3.0, sTop );
		t *= 1.0 - 0.3 * smoothstep( 0.52, 0.8, sStreak ) * smoothstep( 0.4, 4.3, hh ) + 0.25 * smoothstep( 0.58, 0.8, 1.0 - sStreak ) * ( 1.0 - smoothstep( 1.0, 3.2, hh ) );
		t *= 1.0 + ( sB.g - 0.5 ) * 0.28 + ( sC.g - 0.5 ) * 0.5;
		// the cast cap and the shadow it throws on the course under it
		float cap = smoothstep( 4.37 - sF.x, 4.37 + sF.x, sh_ );
		t = mix( t * ( 1.0 - 0.55 * smoothstep( 4.12, 4.36, sh_ ) * ( 1.0 - sTop ) ), 0.5 * ( 0.85 + 0.3 * a.r ) * ( 1.0 - 0.3 * smoothstep( 0.5, 0.75, sStreak ) ), cap * ( 1.0 - sTop ) );
		sCol = t * mix( vec3( 1.06, 0.9, 0.68 ), vec3( 1.0, 0.93, 0.78 ), clamp( sB.g + pil * 0.5 + cap, 0.0, 1.0 ) );
		sCol = mix( sCol, vec3( 0.2, 0.165, 0.115 ) * ( 0.6 + 0.8 * a.r ), ( 1.0 - smoothstep( 0.1, 0.65 + 0.7 * sB.g, sh_ ) ) * 0.6 );
		sRough = 0.95;
		// ivy: a planting every so often along the wall, climbing from the foot and thinning at the top
		float grow = smoothstep( 0.44, 0.7, sC.g ) * 6.6 - 0.5 - sh_ + ( sB.g - 0.5 ) * 4.2;
		float shade = smoothstep( -0.35, 0.1, grow ) * ( 1.0 - sTop );
		sCol *= 1.0 - 0.45 * shade;
		if ( shade > 0.0 ) {
			vec4 l = texture2D( roughnessMap, sP.yx / ${every(1227)} );
			float leaf = smoothstep( 0.0, 0.25, grow - 0.7 * ( 1.0 - l.a ) );
			float turn = l.b * 39.0;
			vec3 g = mix( vec3( 0.024, 0.055, 0.014 ), vec3( 0.12, 0.2, 0.035 ), l.b * l.b ) * ( 0.25 + 1.1 * l.a ) * ( 0.75 + 0.5 * sB.g );
			sCol = mix( sCol, g, leaf ); sRough = mix( sRough, 0.9, leaf );
			sN = mix( sN, vec2( sin( turn ), cos( turn ) ) * 0.55 * near_ + ( sB.ab - 0.5 ) * 1.6, leaf );
		}
		sCol *= mix( 0.45 + 0.55 * smoothstep( 0.0, 0.45, sh_ ), 1.0, sTop );
	}`;

const JERSEY = `${face(0.82, T.JERSEY_TILE)}
	{
		vec4 a = texture2D( map, sP.yx / 0.9 );
		float scuff = texture2D( map, vec2( sS / ${every(128)}, sP.x / 0.9 + 0.2 ) ).g;
		float t = 0.5 * ( 0.84 + 0.32 * a.r ) * ( 1.0 + ( sB.g - 0.5 ) * 0.42 + ( sC.g - 0.5 ) * 0.4 );
		sN = ( a.ab - 0.5 ) * 0.7 + ( sB.ab - 0.5 ) * 0.4;
		float js = fract( vMapUv.y ) * 4.0, jd = min( js, 4.0 - js );
		t *= 1.0 - 0.26 * smoothstep( 0.52, 0.8, sStreak ) * smoothstep( 0.1, 0.7, sh_ );
		// tyres have rubbed it dark along the slope; the foot is dirty, the top edge worn pale and chipped
		float face_ = 1.0 - sTop;
		t *= 1.0 - 0.34 * smoothstep( 0.58, 0.76, scuff ) * smoothstep( 0.03, 0.12, sh_ ) * ( 1.0 - smoothstep( 0.4, 0.62, sh_ ) ) * face_;
		t *= 1.0 + 0.16 * smoothstep( 0.74, 0.8, sh_ );
		t *= 1.0 - 0.7 * sLine( jd, 0.012, sF.y ) - 0.12 * exp( - jd * 9.0 );
		sCol = t * mix( vec3( 1.03, 0.98, 0.88 ), vec3( 0.99, 1.0, 0.98 ), sB.g );
		sCol = mix( sCol, vec3( 0.2, 0.17, 0.125 ) * ( 0.6 + 0.8 * a.r ), ( 1.0 - smoothstep( 0.02, 0.1 + 0.26 * sB.g, sh_ ) ) * 0.65 * face_ );
		sCol *= mix( 0.55 + 0.45 * smoothstep( 0.0, 0.2, sh_ ), 1.0, sTop );
		sRough = 0.9 - 0.12 * smoothstep( 0.56, 0.72, scuff );
	}`;

// The verges and fields: straw, bare earth and gravel by patches, the mesh's colours (dry, irrigated, chaparral, sand)
// still over it. p in metres of the map.
const GROUND = `${START}
	{
		vec2 p = vMapUv * 9.0;
		vec4 a = texture2D( map, p / 1.7 ), b = texture2D( map, mat2( 0.8, 0.6, -0.6, 0.8 ) * p / 7.3 ), c = texture2D( map, mat2( 0.6, -0.8, 0.8, 0.6 ) * p / 61.0 );
		// (blades: the stones drawn out, lying one way in one patch and another in the next)
		vec4 g = texture2D( map, vec2( p.x + p.y * 0.35, p.y * 0.17 ) / 0.8 ), h = texture2D( map, vec2( p.x * 0.17, p.y - p.x * 0.4 ) / 0.9 );
		float bl = mix( g.r, h.r, smoothstep( 0.42, 0.58, b.g ) );
		float bare = smoothstep( 0.49, 0.6, c.g * 0.5 + b.g * 0.5 + ( a.g - 0.5 ) * 0.35 + ( a.r - 0.5 ) * 0.12 );
		vec3 straw = mix( vec3( 0.2, 0.14, 0.06 ), vec3( 0.78, 0.62, 0.36 ), bl ) * ( 0.62 + 0.76 * b.g );
		straw = mix( straw, vec3( 0.23, 0.2, 0.075 ) * ( 0.5 + bl ), smoothstep( 0.52, 0.74, 1.0 - b.g + ( c.g - 0.5 ) * 0.3 ) * 0.5 );
		vec3 earth = mix( vec3( 0.3, 0.22, 0.14 ), vec3( 0.47, 0.4, 0.3 ), a.r ) * ( 0.7 + 0.5 * b.g ) + smoothstep( 0.76, 0.95, a.r ) * 0.16;
		sCol = mix( straw, earth, bare ) * 0.92;
		sN = mix( ( vec2( g.b, h.a ) - 0.5 ) * 0.9, ( a.ba - 0.5 ) * 0.9, bare ) + ( b.ba - 0.5 ) * 0.25; sRough = 1.0;
	}`;

const BODY: Record<SurfaceKind, string> = { asphalt: ASPHALT, pcc: PCC, shoulder: SHOULDER, wall: WALL, jersey: JERSEY, ground: GROUND };

// Give a standard material this surface. Its colour and roughness still work as multipliers (Roads.setWet).
export function surface(m: THREE.MeshStandardMaterial, kind: SurfaceKind) {
  const up = kind === 'wall' || kind === 'jersey', w = T.wear(), road = kind === 'asphalt' || kind === 'pcc';
  m.map = T.grain(); m.roughnessMap = w; m.normalMap = null;
  // the tilt in view space: across flat ground by the world's axes (the grain has no grain of its own), on a wall
  // up it and along it
  const tilt = up
    ? 'vec3 sU_ = ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz; normal = normalize( normal + sU_ * sN.x + cross( normal, sU_ ) * sN.y );'
    : 'normal = normalize( normal + ( viewMatrix * vec4( sN.x, 0.0, sN.y, 0.0 ) ).xyz * ( 1.0 - 0.8 * sWet ) );';
  m.onBeforeCompile = (sh) => {
    if (road) { sh.uniforms.uGlint = GLINT.uGlint; sh.uniforms.uGlintC = GLINT.uGlintC; sh.uniforms.uGlintN = GLINT.uGlintN; }
    if (up) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 sPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\n\tsPos = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>${up ? '\nvarying vec3 sPos;' : ''}${road ? GLINT_PARS : ''}${COMMON}`)
      .replace('#include <emissivemap_fragment>', road ? GLINT_LIGHT : '#include <emissivemap_fragment>')
      .replace('#include <map_fragment>', `${BODY[kind]}\n\tdiffuseColor.rgb *= sCol;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * sRough;')
      .replace('#include <normal_fragment_maps>', tilt);
  };
  m.customProgramCacheKey = () => 'surface-' + kind;
  return m;
}

// The lane lines, worn where the tyres cross them: the grain shows through, and here and there a flake is gone
export function wornPaint(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGrain = { value: T.grain() };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPaint;').replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvPaint = position.xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uGrain; varying vec2 vPaint;').replace('#include <color_fragment>', `#include <color_fragment>
	{ vec4 a = texture2D( uGrain, vPaint / 0.83 ), b = texture2D( uGrain, vPaint / 9.7 );
		float gone = smoothstep( 0.62, 0.9, a.r * 0.55 + b.g * 0.75 );
		diffuseColor.rgb *= ( 0.84 + 0.2 * a.r ) * ( 1.0 - 0.14 * smoothstep( 0.4, 0.7, b.g ) ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.27, 0.262, 0.245 ), gone * 0.7 ); }`);
  };
  m.customProgramCacheKey = () => 'surface-paint';
  return m;
}
