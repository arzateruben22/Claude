// The Retro render style: the Low tier's look (RS1). Full resolution and crisp, but drawn the way an early-2000s
// PC game looked: two-tone cel shading with a narrow mid band, flat or posterized colour, hard one-step shadows,
// clean dark outlines on silhouettes and convex edges, a limited palette with a fine ordered dither, and a sky of
// flat colour bands. No bloom, no ambient occlusion, no reflections. Everything here is built in code.
//
// One module, three parts, and one facade (RetroStyle) that a page drives:
//   Stylizer   swaps each mesh's physically based material for a cel-shaded MeshToonMaterial that keeps its colour,
//              map, emissive, transparency, vertex and instance colours, skinning and the material's own shader
//              patches where they make sense in a toon shader. Swapped once per built chunk or object, undone on
//              detach (the originals are kept on the mesh; every toon material and texture made here is disposed).
//              Near-uniform textures go flat (on the built world keeping their joints and courses as lines); lane
//              markings keep a least size on screen; glass keeps a rim of sky as strong as its own reflection was;
//              additive films on the glass (dust) are put away; shadows are one-step with a slope-scaled offset.
//              A material whose own patch needs the physical lighting (the driver's skin) is left as it is.
//   RetroSky   a sphere of flat bands from the horizon (the fog's colour, so the far road melts into it) to the
//              zenith, a hard sun disc with stepped rings at the ends of the day, a hard moon at night.
//   RetroPass  renders the scene into a half-float target with a depth texture, then one full-screen pass: the tone
//              map, a saturation lift, ink where the depth says an edge is (the second difference of 1/z, which is
//              zero across any plane, so roads and walls stay clean at any distance), and the palette with a 4x4
//              Bayer dither. The sky's pixels (nothing written to depth) are already display colours.
//
// The game applies it when the graphics are Low and Settings.style is 'retro' (Game.applyStyle); the on-foot pages
// can import RetroStyle and drive it the same way: attach(scene, roots), render(scene, camera, world), detach().

import * as THREE from 'three';
import type { SkyTone } from '../env/skyTone';
import { BEAM_POOL } from '../textures';
import { STEP_LIFT_GLSL } from '../CabinStep';
import { STEP_HOLD, STEP_HOLD_GLSL, stepHoldMix } from '../StepHold';
import { drawnFrom, isDrawn, isWaiting } from './own-pixels';

export interface RetroOptions {
  // surface textures: 'auto' turns near-uniform ones (asphalt, concrete, leather) into their average colour, on the
  // built world (the roots passed to attach) keeping what stands well clear of it (a slab's joints, a wall's mortar
  // lines, a crack) as crisp lines, and keeps the rest (signs, facades, gauges, anything cut out by its alpha)
  // posterized; 'flat' and 'poster' force one way. (A cabin's grain, kept the same way, would only make blotches.)
  textures: 'auto' | 'flat' | 'poster';
  lines: number;           // 'auto': how far (display luminance) a texel must stand from the average to stay a line
  // levels per channel (red, green, blue) after the tone map: 32/64/32 is the 16-bit colour those PCs ran in, its
  // steps broken up by the ordered dither only where colour actually ramps (fog, the shade on a curved panel)
  palette: [number, number, number];
  saturation: number;      // the colour lift before the palette (a vibrance: greys stay grey, colours lift)
  ink: number;             // edge threshold: the relative second difference of 1/z where ink starts
  inkFar: number;          // metres: ink fades out toward this distance
  // the skylight's gain in the shade: a toon material has no environment map, which on the realistic tiers lights a
  // shaded wall to about half its sunlit side; 4.5 puts it near 40%, a clear two-tone step that still reads
  ambient: number;
  // lane markings (California's Botts' dots, 12 cm, and the 15 cm edge lines) never drawn smaller on screen than this
  // many CSS pixels along and across the road: no multisampling here, so far ones would otherwise break up and vanish
  marks: [number, number];
  shadowReach: number;     // metres along the light within which a caster's shadow shows (see SHADOW_PARS)
  // (freeway pass 2) at night, past 45 m from the eye: the shade's lift (ambient) at this share of itself, as the sky
  // reflection it stands in for goes dark on the realistic tiers, and the night's floor light at this share; both whole
  // within 14 m (the cabin, your car and the traffic round it). 1 and 1 (the defaults) leave the night as it was.
  nightAmbient?: number;
  nightFloorFar?: number;
}
export const RETRO_DEFAULTS: RetroOptions = { textures: 'auto', lines: 0.07, palette: [32, 64, 32], saturation: 0.5, ink: 0.04, inkFar: 420, ambient: 4.5, marks: [1.6, 1], shadowReach: 24 };
// the driving game's: the unlit world goes dark at night (trucks, houses and walls read bright under the floor light
// and the full shade lift; freeway pass 2, item 10 of pass 1's audit)
export const GAME_RETRO: RetroOptions = { ...RETRO_DEFAULTS, nightAmbient: 0.4, nightFloorFar: 0.2 };

// what the sky needs from the world each frame (the game's Environment has all of it)
export interface RetroWorld {
  sunDir: THREE.Vector3;        // toward the sun by day, the moon by night
  daylight: number;             // 0 night .. 1 day
  saturation: number;           // 1 clear .. 0.85 overcast (the Environment's grade under cloud)
  // (freeway pass 3) the weather, for the sky: how far the fog reaches (1 clear .. 0.14 fog) and how dark its cloud is
  // (0 clear .. 0.65 rain). Without them the sky is as it was.
  visibility?: number;
  cloudDark?: number;
  sky?: THREE.Object3D | null;  // the realistic sky, hidden while this one shows
  hemi?: THREE.HemisphereLight | null;
  asDrive?: boolean;            // a walking page under the drive's own light (Environment.setVenueTime): it keeps the drive's sky
  clouds?: THREE.Mesh | null;   // the cloud deck: cut out with hard edges while this style shows
  flare?: THREE.Object3D | null; // a lens flare drawn over the finished frame: a camera's artefact, kept off here
  sun?: THREE.DirectionalLight | null;  // the light that casts the shadows (its shadow camera's depth range)
  // (Pursuit, crazier) the heat's own turn of the sky, laid over the hour and the weather (src/game/pursuit/show/airSky.ts)
  /** (the running clock) the owner's sky for the hour (env/skyTone.ts) */
  tone?: SkyTone;
  mood?: { mood: { k: number; high: THREE.Color; cloud: THREE.Color; dark: number } } | null;
}

// ------------------------------------------------------------------------------------------------ shared GLSL
// every stylized material shares these uniforms (one object, so a change reaches them all)
const U = {
  uRetroAmbient: { value: RETRO_DEFAULTS.ambient },
  uRetroSky: { value: new THREE.Color(0.5, 0.6, 0.75) },
  uRetroGround: { value: new THREE.Color(0.2, 0.18, 0.15) },
  uRetroPoster: { value: 7 },
  uRetroFloor: { value: new THREE.Color(0, 0, 0) },    // a little light everywhere at night (a dark cabin still reads)
  uRetroFloorFar: { value: 1 },                         // how much of it reaches the far world (freeway pass 2)
  uRetroAmbientFar: { value: 1 },                       // and how much of the shade's lift (freeway pass 2)
  uRetroRes: { value: new THREE.Vector2(1, 1) },       // the drawing buffer, in pixels
  uRetroMarks: { value: new THREE.Vector2(1.6, 1) },   // a marking's least size on screen, in pixels (along, across)
  uRetroShadowDepth: { value: 259 },                    // the sun's shadow camera's depth range, metres (far - near)
  uRetroShadowReach: { value: 24 },                     // casters further than this along the light shade nothing
  uRetroShadowBare: { value: 0 },                       // the hard shadows faded out (the step out of the car: game/CabinStep.ts bare)
};
// the toon lighting with the shade lifted and a hard specular spot on glossy and metal parts; glass gets a stepped rim
// of sky at grazing angles, chrome and mirrors a banded sky-and-ground in place of the environment map's reflection
const LIGHTS_PARS = /* glsl */ `
varying vec3 vViewPosition;
uniform float uRetroAmbient;
uniform vec3 uRetroSky;
uniform vec3 uRetroGround;
uniform float uRetroPoster;
uniform vec3 uRetroFloor;
uniform float uRetroFloorFar;
uniform float uRetroAmbientFar;
uniform float uRetroShadowBare;   // (here, not with the shadow's: the sun's spot below reads it too, and this chunk comes first)
struct ToonMaterial { vec3 diffuseColor; };
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
  vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
  reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
  #ifdef RETRO_SPEC
    // (uRetroShadowBare: as the step out of the car fades the hard shadows, the sun would reach the shaded flank and light
    // its spot there, a white sill the walking page does not have; the spot goes out with them)
    float nh = dot( geometryNormal, normalize( directLight.direction + geometryViewDir ) );
    // (the cars pass's review, 2026-12-16: a material's own patch that recolours its light, the Rovente's Retro candy, car-mats
    // paint o.retroCandy, defines RETRO_SPEC_SEP and gets the spot apart, in directSpecular, which the toon shader leaves
    // out of its light: the patch lays it back over its own colour, so the sun's glint stays a glint and is not tinted)
    #ifdef RETRO_SPEC_SEP
      reflectedLight.directSpecular += directLight.color * ( step( RETRO_SPEC, nh ) * step( 0.0, dot( geometryNormal, directLight.direction ) ) * RETRO_SPEC_K * ( 1.0 - uRetroShadowBare ) );
    #else
      reflectedLight.directDiffuse += directLight.color * ( step( RETRO_SPEC, nh ) * step( 0.0, dot( geometryNormal, directLight.direction ) ) * RETRO_SPEC_K * ( 1.0 - uRetroShadowBare ) );
    #endif
  #endif
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
  // (freeway pass 2: at night the shade's lift and the floor light are for what is near the eye, the cabin, your own car
  // and the traffic round it; past 14 m they ease down to uRetroAmbientFar and uRetroFloorFar of themselves by 45 m, so
  // the unlit world, the trucks ahead and the houses past the wall, goes dark at night instead of reading as a dim day)
  float rNear = 1.0 - smoothstep( 14.0, 45.0, length( geometryPosition ) );
  float rAmb = mix( uRetroAmbientFar, 1.0, rNear ), rFloor = mix( uRetroFloorFar, 1.0, rNear );
  // (freeway pass 3: the road and its paint keep more of both out there, RETRO_NIGHT of the near light at the least
  // (the material's userData.retroNight): pass 2's cut left the lanes 40 m ahead and their dashes about half as bright
  // as before, the road ahead hard to read; the trucks, walls and houses keep pass 2's dark)
  #ifdef RETRO_NIGHT
    rAmb = max( rAmb, RETRO_NIGHT ); rFloor = max( rFloor, RETRO_NIGHT );
  #endif
  // (the cars garage pass, a material's userData.retroFloor: at night the shade's lift and the floor light on it times
  // this, by day nothing (uRetroFloor is the night's own: zero by day, its blue 0.25 at full night). The Vela E's white
  // paint took both at full albedo and its bonnet drew as a lilac sheet over the lit road at night)
  #ifdef RETRO_FLOOR_K
    float rNightK = mix( 1.0, RETRO_FLOOR_K, clamp( uRetroFloor.b * 4.0, 0.0, 1.0 ) );
    rAmb *= rNightK; rFloor *= rNightK;
  #endif
  reflectedLight.indirectDiffuse += ( irradiance * uRetroAmbient * rAmb + uRetroFloor * rFloor ) * BRDF_Lambert( material.diffuseColor );
  // (cars pass 1, a material's userData.retroSkyShade, the OC Hypercar's paint from the seat: within 3.5 m of the eye, easing
  // out by 5.5 m (the seat's and the hood camera's bonnet, not the chase camera's car), never darker than the sky's light
  // (uRetroSky) times the value: its silver in shade reads as silver in shade, a mid grey, where the shade tone and its
  // hard shadow's edges drew a near-black, wavy-edged blob)
  #ifdef RETRO_SKY_SHADE
    reflectedLight.indirectDiffuse += ( 1.0 - smoothstep( 3.5, 5.5, length( geometryPosition ) ) ) * max( uRetroSky * RETRO_SKY_SHADE * uRetroAmbient * rAmb * BRDF_Lambert( material.diffuseColor ) - reflectedLight.directDiffuse - reflectedLight.indirectDiffuse, 0.0 );
  #endif
}
#define RE_Direct RE_Direct_Toon
#define RE_IndirectDiffuse RE_IndirectDiffuse_Toon
`;
// the albedo posterized (map x colour x vertex and instance colour), in display space; then the near-blacks lifted
// to a dark grey, as the realistic tiers' sky reflection lifts them (black leather and plastics hold their shapes)
const POSTER = /* glsl */ `
#ifdef RETRO_POSTER
  {
    vec3 pc = pow( max( diffuseColor.rgb, vec3( 0.0 ) ), vec3( 1.0 / 2.2 ) );
    pc = floor( pc * uRetroPoster + 0.5 ) / uRetroPoster;
    diffuseColor.rgb = pow( pc, vec3( 2.2 ) );
  }
#endif
diffuseColor.rgb += 0.04 * pow( clamp( 1.0 - diffuseColor.rgb, 0.0, 1.0 ), vec3( 8.0 ) );
#include <alphamap_fragment>`;
// a near-uniform texture flattened to its average colour (uRetroMean, linear), except where a texel stands clear of
// it (a joint, a mortar line, a crack): those stay, so a slab road keeps its lane joints and a wall its courses
const MAP = /* glsl */ `#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D( map, vMapUv );
  #ifdef RETRO_ROAD
  {
    // the travel lanes in two flat tones: the slab, and a shade under it the two wheel paths worn down each lane (the
    // texture is a lane wide: they lie at 0.28 and 0.72 across it). The paths' edges wander with the slab's own mottle,
    // read from a coarse level of the map where its grain has averaged out. Joints and cracks stay as thin lines.
    vec3 rM = pow( uRetroMean, vec3( 1.0 / 2.2 ) );
    float rD = dot( rM - pow( max( sampledDiffuseColor.rgb, vec3( 0.0 ) ), vec3( 1.0 / 2.2 ) ), vec3( 0.2126, 0.7152, 0.0722 ) );
    float rU = fract( vMapUv.x );
    float rP = exp( - pow( ( rU - 0.28 ) / 0.075, 2.0 ) ) + exp( - pow( ( rU - 0.72 ) / 0.075, 2.0 ) );
    float rN = dot( pow( max( texture2D( map, vMapUv, 4.0 ).rgb, vec3( 0.0 ) ), vec3( 1.0 / 2.2 ) ) - rM, vec3( 0.2126, 0.7152, 0.0722 ) );
    vec3 rB = uRetroMean * ( 1.0 - RETRO_ROAD * step( 0.5, rP - rN * 5.0 ) );
    sampledDiffuseColor.rgb = mix( rB, uRetroMean * 0.6, 0.7 * smoothstep( RETRO_LINES * 1.5, RETRO_LINES * 2.4, rD ) );
  }
  #elif defined( RETRO_LINES )
  {
    vec3 rS = pow( max( sampledDiffuseColor.rgb, vec3( 0.0 ) ), vec3( 1.0 / 2.2 ) ), rM = pow( uRetroMean, vec3( 1.0 / 2.2 ) );
    float rD = abs( dot( rS - rM, vec3( 0.2126, 0.7152, 0.0722 ) ) );
    sampledDiffuseColor.rgb = mix( uRetroMean, sampledDiffuseColor.rgb, smoothstep( RETRO_LINES * 0.6, RETRO_LINES, rD ) );
  }
  #endif
  diffuseColor *= sampledDiffuseColor;
#endif`;
// lane markings: each quad (four vertices in a row: two at its start, two at its end) stretched about its own centre
// until it covers uRetroMarks pixels along and across, so far dots read as a dotted line instead of breaking up
const MARK_PARS = /* glsl */ `#include <common>
#ifdef RETRO_MARK
  attribute vec3 retroU;
  attribute vec3 retroV;
  uniform vec2 uRetroRes;
  uniform vec2 uRetroMarks;
#endif`;
const MARK = /* glsl */ `#ifdef RETRO_MARK
  {
    mat4 rMVP = projectionMatrix * modelViewMatrix;
    vec4 r0 = rMVP * vec4( transformed, 1.0 ), rU = rMVP * vec4( transformed - 2.0 * retroU, 1.0 ), rV = rMVP * vec4( transformed - 2.0 * retroV, 1.0 );
    if ( r0.w > 0.0 && rU.w > 0.0 && rV.w > 0.0 ) {
      float lu = length( ( r0.xy / r0.w - rU.xy / rU.w ) * 0.5 * uRetroRes ), lv = length( ( r0.xy / r0.w - rV.xy / rV.w ) * 0.5 * uRetroRes );
      transformed += retroU * ( clamp( uRetroMarks.x / max( lu, 1e-3 ), 1.0, 24.0 ) - 1.0 );
      transformed += retroV * ( clamp( uRetroMarks.y / max( lv, 1e-3 ), 1.0, 6.0 ) - 1.0 );
    }
  }
#endif
#include <project_vertex>`;
const RIM = /* glsl */ `#include <lights_fragment_end>
#ifdef RETRO_RIM
  {
    float rim = 1.0 - clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 );
    reflectedLight.indirectDiffuse += uRetroSky * ( step( RETRO_RIM, rim ) * 0.55 + step( RETRO_RIM + 0.15, rim ) * 0.45 ) * RETRO_RIM_K;
  }
#endif
#ifdef RETRO_CHROME
  {
    vec3 rw = inverseTransformDirection( reflect( - normalize( vViewPosition ), normal ), viewMatrix );
    vec3 band = rw.y > 0.3 ? uRetroSky : rw.y > 0.0 ? mix( uRetroSky, vec3( 1.0 ), 0.35 ) : uRetroGround;
    reflectedLight.indirectDiffuse += band * clamp( 0.25 + 2.5 * dot( diffuse, vec3( 0.2126, 0.7152, 0.0722 ) ), 0.0, 1.0 );
  }
#endif
#ifdef RETRO_PAINT_SKY
  {
    // (the cars 2026-12-16 garage pass, a material's userData.retroPaintSky, the free cars' paint from the hood and the
    // seat: on Retro Low their bonnets drew as one flat block of colour over a third of the phone, no shape, crease or
    // light. Within 3.5 m of the eye, easing out by 5.5 m (so the chase camera's car is as it was), the clear coat
    // mirrors the sky in two hard steps by where the reflected ray points: where it rises over the horizon a band of the
    // paint's own colour a step lighter (the sky's light on the base, so a red stays red, not pink), and where it climbs
    // higher a thin, faint sky-coloured sheen; the paint's curvature (the hood's crown, the fenders' crests) sets where
    // the steps fall, as the realistic looks' horizon line does). At night a quarter of it (uRetroFloor is the night's own,
    // its blue 0.25 at full night): the night sky's blue in it turned the reds purple and lit the Vela E's white lilac
    // (the garage pass's review: the upper step in the sky's own colour washed a saturated red pale coral, the Rossini
    // GT's near bonnet (211, 50, 55) to (223, 98, 102) by day. On a warm, saturated paint (a red, an orange, a yellow:
    // red over blue, saturated) the sheen is the sky's light in the paint's own hue instead; cool and pale paints (the
    // Folata's blue, the Vela E's white) keep the sky's colour, as they were)
    float rNearP = ( 1.0 - smoothstep( 3.5, 5.5, length( vViewPosition ) ) ) * ( 1.0 - 0.75 * clamp( uRetroFloor.b * 4.0, 0.0, 1.0 ) );
    vec3 rwP = inverseTransformDirection( reflect( - normalize( vViewPosition ), normal ), viewMatrix );
    vec3 rPc = diffuseColor.rgb; float rPmx = max( max( rPc.r, rPc.g ), max( rPc.b, 1e-3 ) );
    float rWarm = smoothstep( 0.3, 0.6, 1.0 - min( min( rPc.r, rPc.g ), rPc.b ) / rPmx ) * smoothstep( 0.0, 0.25, ( rPc.r - rPc.b ) / rPmx );
    vec3 rSheen = mix( uRetroSky, rPc / rPmx * dot( uRetroSky, vec3( 0.2126, 0.7152, 0.0722 ) ), rWarm );
    reflectedLight.indirectDiffuse += rNearP * RETRO_PAINT_SKY * ( uRetroSky * step( 0.12, rwP.y ) * rPc + rSheen * step( 0.34, rwP.y ) * 0.18 );
  }
#endif
#ifdef RETRO_FLOOR_K
  {
    // (the free cars' round 2, the same material (the Vela E's factory white): at night the night's blue light, the
    // moon's, the shade's and the floor's, still drew its bonnet a cool lilac-blue, (97, 108, 135); at night all the
    // light on it is drawn two thirds of the way to a neutral grey of its own brightness, so the white reads as white
    // in the dark. By day nothing changes)
    float rNk = 0.65 * clamp( uRetroFloor.b * 4.0, 0.0, 1.0 );
    reflectedLight.directDiffuse = mix( reflectedLight.directDiffuse, vec3( dot( reflectedLight.directDiffuse, vec3( 0.2126, 0.7152, 0.0722 ) ) ), rNk );
    reflectedLight.indirectDiffuse = mix( reflectedLight.indirectDiffuse, vec3( dot( reflectedLight.indirectDiffuse, vec3( 0.2126, 0.7152, 0.0722 ) ) ), rNk );
  }
#endif`;
// hard shadows without the stair steps of a one-tap lookup: the four texels round the point compared and blended
// bilinearly, then cut at one half, so the edge is a clean line between texels (sub-texel, like a vector shape)
// instead of a row of square texels. Only near casters: a shadow fades out as the gap along the light from the point
// to what shades it grows from uRetroShadowReach x 0.6 to uRetroShadowReach metres, so a car's own long shadow at
// sunset (about 12 m) stays while the roadside's (a wall, the trees, the hills, 50 m and more with the sun 5 degrees
// up) doesn't break the road into jagged blobs. Replaces the one-step (BasicShadowMap) lookup only.
const SHADOW_BASIC = 'shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );';
const SHADOW_PARS = 'uniform float uRetroShadowDepth;\nuniform float uRetroShadowReach;\n' + THREE.ShaderChunk.shadowmap_pars_fragment.replace(SHADOW_BASIC, /* glsl */ `{
        vec2 rT = shadowCoord.xy * shadowMapSize - 0.5, rF = fract( rT ), rS = 1.0 / shadowMapSize;
        vec2 rB = ( floor( rT ) + 0.5 ) * rS;
        float d00 = unpackRGBAToDepth( texture2D( shadowMap, rB ) ), d10 = unpackRGBAToDepth( texture2D( shadowMap, rB + vec2( rS.x, 0.0 ) ) );
        float d01 = unpackRGBAToDepth( texture2D( shadowMap, rB + vec2( 0.0, rS.y ) ) ), d11 = unpackRGBAToDepth( texture2D( shadowMap, rB + rS ) );
        float r00 = step( shadowCoord.z, d00 ), r10 = step( shadowCoord.z, d10 ), r01 = step( shadowCoord.z, d01 ), r11 = step( shadowCoord.z, d11 );
        shadow = step( 0.5, mix( mix( r00, r10, rF.x ), mix( r01, r11, rF.x ), rF.y ) );
        float rGap = ( shadowCoord.z - min( min( d00, d10 ), min( d01, d11 ) ) ) * uRetroShadowDepth;
        shadow = max( shadow, max( uRetroShadowBare, smoothstep( uRetroShadowReach * 0.6, uRetroShadowReach, rGap ) ) );
      }`);
// a hard shadow's acne where the sun grazes a big surface (the road at sunset): the lookup is pushed off the surface
// along its normal (the light's own normal bias) by up to four times as much as the light turns edge-on to it, and no
// more where it faces the light, so small curved things keep their own contact shadows. The light's direction is the
// shadow matrix's depth axis.
const SHADOW_NB = 'shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );';
const SHADOW_VERTEX = THREE.ShaderChunk.shadowmap_vertex.replace(SHADOW_NB, /* glsl */ `{
        vec3 rL = normalize( vec3( directionalShadowMatrix[ i ][ 0 ][ 2 ], directionalShadowMatrix[ i ][ 1 ][ 2 ], directionalShadowMatrix[ i ][ 2 ][ 2 ] ) );
        float rNL = abs( dot( normalize( shadowWorldNormal ), rL ) );
        shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias * clamp( 0.3 / max( rNL, 1e-3 ), 1.0, 4.0 ), 0 );
      }`);
// lamps (the headlight beams) fall off in bands, not a smooth ramp: their cone in four steps, their reach a step each
// time the light halves
// (the max-graphics pass, 2026-12-07: the reach was in four steps of the falloff's raw value too, and a beam's
// 1/d^1.2 is under the lowest of those past 4.5 m: the two headlamps lit nothing beyond the bumper, the traffic ahead a
// row of silhouettes and the walls the night's slate, where the realistic looks' same lamps light them to 170 m. A
// falloff spans decades, so its bands are in equal ratios (retroReach: the nearest power of two, the edges at about
// 4, 7.5, 13, 24, 43, 76 and 135 m for the headlamps), down to a thousandth, under which a lamp gives nothing)
const LIGHTS_BEGIN = THREE.ShaderChunk.lights_pars_begin
  .replace('float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );',
    'float spotAttenuation = retroBand( getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos ) );')
  .replace(/light\.color \*= getDistanceAttenuation\( lightDistance, (\w+)\.distance, (\w+)\.decay \);/g,
    'light.color *= retroReach( getDistanceAttenuation( lightDistance, $1.distance, $2.decay ) );')
  // (the pavement, RETRO_NIGHT under 1, takes a spot lamp only past RETRO_POOL_FAR: nearer, the beams' painted pool is
  // their light on the road (PlayerCar's strip, 2 to 40 m), and the two cones' steps over it drew as stacked rings. The
  // paint, RETRO_NIGHT 1, lights up in the beams from the bumper out: it is retroreflective)
  .replace('light.color = spotLight.color * spotAttenuation;', `light.color = spotLight.color * spotAttenuation;
		#ifdef RETRO_NIGHT
			light.color *= RETRO_NIGHT < 0.999 ? step( ${BEAM_POOL.far.toFixed(1)}, lightDistance ) : 1.0;
		#endif`)
  .replace('float getDistanceAttenuation(', 'float retroBand( float x ) { return x >= 1.0 ? x : floor( x * 4.0 + 0.35 ) * 0.25; }\nfloat retroReach( float x ) { return x >= 1.0 ? x : ( x < 0.001 ? 0.0 : exp2( floor( log2( x ) + 0.5 ) ) ); }\nfloat getDistanceAttenuation(');
// the fog in six flat bands like the sky's, an ordered dither across each band's edge (in screen pixels, so it holds
// still as the road moves)
const FOG = /* glsl */ `#ifdef USE_FOG
  {
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
    #else
      float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
    #endif
    vec2 rD = floor( mod( gl_FragCoord.xy, 4.0 ) );
    vec2 rD2 = floor( rD * 0.5 ), rD1 = rD - 2.0 * rD2;
    float rT = fract( dot( rD2, vec2( 0.5, rD2.y * 0.75 ) ) ) * 0.25 + fract( dot( rD1, vec2( 0.5, rD1.y * 0.75 ) ) );
    fogFactor = min( 1.0, floor( fogFactor * 6.0 + rT ) / 6.0 );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
  }
#endif`;
// identifiers a toon shader doesn't have: a material's own patch that writes one of these is left on its own
// (physically based) material rather than broken
const PBR_ONLY = /\b(roughnessFactor|metalnessFactor|specularIntensityFactor|specularColorFactor|sheenSpecular\w*|clearcoatSpecular\w*|iridescence\w*|computeSpecularOcclusion)\b|\bmaterial\.(?!diffuseColor\b)[A-Za-z_]+/;

// ------------------------------------------------------------------------------------------------ textures
// what a texture looks like on average: the mean colour (linear) and how much its luminance varies (display space)
interface TexStats { mean: THREE.Color; std: number; alphaVaries: boolean }
const statsCache = new WeakMap<THREE.Texture, TexStats | null>();
let probe: CanvasRenderingContext2D | null = null;
function texStats(t: THREE.Texture): TexStats | null {
  if (statsCache.has(t)) return statsCache.get(t)!;
  if (isWaiting(t)) return null;   // (not painted yet: asked again when it is)
  let out: TexStats | null = null;
  try {
    const img = t.image as { data?: ArrayLike<number>; width?: number; height?: number } | CanvasImageSource | undefined;
    const N = 16, px: number[] = [];
    if (img && !isDrawn(t) && (img as { data?: ArrayLike<number> }).data && (img as { width?: number }).width) {
      const d = (img as { data: ArrayLike<number> }).data, w = (img as { width: number }).width, h = (img as { height: number }).height;
      const scale = d instanceof Uint8Array || d instanceof Uint8ClampedArray ? 1 : 255;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const i = ((Math.floor(((y + 0.5) / N) * h) * w) + Math.floor(((x + 0.5) / N) * w)) * 4;
        px.push(d[i] * scale, d[i + 1] * scale, d[i + 2] * scale, d[i + 3] === undefined ? 255 : d[i + 3] * scale);
      }
    } else if (img && typeof document !== 'undefined') {
      if (!probe) { const c = document.createElement('canvas'); c.width = c.height = N; probe = c.getContext('2d', { willReadFrequently: true }); }
      const p = probe; if (p) drawnFrom(t, (im) => {
        p.clearRect(0, 0, N, N); p.imageSmoothingEnabled = true; p.imageSmoothingQuality = 'high';
        p.drawImage(im, 0, 0, N, N);
        px.push(...p.getImageData(0, 0, N, N).data);
      });
      // (canvases refused or empty just now: the same grid averaged from the texture's own pixels, so the answer kept is the right one)
      const own = (img as ImageData).data;
      if (own && !px.some((v) => v)) {
        const { width: w, height: h } = img as ImageData; px.length = 0;
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
          const sum = [0, 0, 0, 0], x0 = Math.floor(i * w / N), x1 = Math.max(x0 + 1, Math.floor((i + 1) * w / N)), y0 = Math.floor(j * h / N), y1 = Math.max(y0 + 1, Math.floor((j + 1) * h / N));
          for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const o = (y * w + x) * 4, a = own[o + 3]; sum[0] += own[o] * a; sum[1] += own[o + 1] * a; sum[2] += own[o + 2] * a; sum[3] += a; }
          px.push(...sum.slice(0, 3).map((v) => sum[3] && v / sum[3]), sum[3] / (x1 - x0) / (y1 - y0));
        }
      }
    }
    if (px.length) {
      const srgb = t.colorSpace === THREE.SRGBColorSpace, c = new THREE.Color();
      let r = 0, g = 0, b = 0, l = 0, l2 = 0, a0 = 255, a1 = 0;
      const n = px.length / 4;
      for (let i = 0; i < px.length; i += 4) {
        c.setRGB(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255, srgb ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace);
        r += c.r; g += c.g; b += c.b;
        const lum = (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
        l += lum; l2 += lum * lum; a0 = Math.min(a0, px[i + 3]); a1 = Math.max(a1, px[i + 3]);
      }
      const ml = l / n;
      out = { mean: new THREE.Color(r / n, g / n, b / n), std: Math.sqrt(Math.max(0, l2 / n - ml * ml)), alphaVaries: a1 - a0 > 24 };
    }
  } catch { out = null; }
  statsCache.set(t, out);
  return out;
}

// ------------------------------------------------------------------------------------------------ the stylizer
type Lit = THREE.MeshStandardMaterial & Partial<THREE.MeshPhysicalMaterial>;
interface Entry { orig: Lit; toon: THREE.MeshToonMaterial; tint: THREE.Color | null; drop: () => void; look: () => void }
const DEFAULT_HOOK = THREE.Material.prototype.onBeforeCompile;

export class Stylizer {
  private cache = new Map<THREE.Material, Entry>();
  private mine = new WeakSet<THREE.Material>();
  /** the ones whose map isn't painted yet (own-pixels.ts): their look is chosen again when it is */
  private late = new Set<Entry>();
  private gradient: THREE.DataTexture;
  private disposing = false;
  readonly counts = { meshes: 0, materials: 0, flat: 0, poster: 0, kept: 0 };

  constructor(private renderer: THREE.WebGLRenderer, private o: RetroOptions = RETRO_DEFAULTS) {
    // the light's steps over dot(N, L) from -1 to 1, ten texels: unlit facing away, a narrow mid band past the
    // terminator, then full light
    const steps = new Uint8Array([0, 0, 0, 0, 0, 90, 204, 204, 204, 204]);
    this.gradient = new THREE.DataTexture(steps, steps.length, 1, THREE.RedFormat);
    this.gradient.minFilter = this.gradient.magFilter = THREE.NearestFilter;
    this.gradient.generateMipmaps = false;
    this.gradient.needsUpdate = true;
  }

  isMine(m: THREE.Material) { return this.mine.has(m); }

  // swap every lit mesh under root (idempotent: a mesh already wearing a toon material is left as it is); lines: keep
  // the lines in its near-uniform textures (the built world's roads, walls and ground)
  style(root: THREE.Object3D, lines = false) {
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      // a part marked retroNoCast (the player's cabin and arms: PlayerCar) casts no hard shadow while the style is on
      if (mesh.userData.retroNoCast && mesh.castShadow) { mesh.castShadow = false; mesh.userData.retroCast = true; }
      if (mesh.userData.retroSkip) return;
      const mat = mesh.material;
      if (Array.isArray(mat)) {
        if (mat.some((m) => this.mine.has(m))) return;
        const next = mat.map((m) => this.convert(m, lines));
        if (next.every((m, i) => m === mat[i])) return;
        mesh.userData.retroOrig = mat; mesh.material = next;
      } else {
        if (!mat || this.mine.has(mat)) return;
        const next = this.convert(mat, lines);
        if (next === mat) return;
        mesh.userData.retroOrig = mat; mesh.material = next;
        if (this.marks.has(next)) this.markGeometry(mesh.geometry);
      }
      this.counts.meshes++;
    });
  }

  // each marking quad's half extents along (retroU) and across (retroV) the road, per vertex and pointing out from
  // the quad's centre: the road builds its paint as quads of four vertices (start left, start right, end left, end
  // right), so a vertex's partner along is two away and across one away. Any other layout is left as it is.
  private marks = new WeakSet<THREE.Material>();
  private marked = new Set<THREE.BufferGeometry>();
  private markGeometry(g: THREE.BufferGeometry) {
    const pos = g.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (this.marked.has(g) || !pos || pos.count % 4 || g.getAttribute('retroU')) return;
    const n = pos.count, u = new Float32Array(n * 3), v = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = i ^ 2, b = i ^ 1;
      for (let k = 0; k < 3; k++) {
        const p = pos.array[i * 3 + k];
        u[i * 3 + k] = (p - pos.array[a * 3 + k]) / 2;
        v[i * 3 + k] = (p - pos.array[b * 3 + k]) / 2;
      }
    }
    g.setAttribute('retroU', new THREE.BufferAttribute(u, 3));
    g.setAttribute('retroV', new THREE.BufferAttribute(v, 3));
    this.marked.add(g);
    g.addEventListener('dispose', () => this.marked.delete(g));
  }
  // put the originals back under root (only where the mesh still wears what this put on it)
  unstyle(root: THREE.Object3D) {
    root.traverse((o) => {
      const mesh = o as THREE.Mesh, orig = mesh.userData?.retroOrig as THREE.Material | THREE.Material[] | undefined;
      if (mesh.userData?.retroCast) { mesh.castShadow = true; delete mesh.userData.retroCast; }
      if (!orig) return;
      const cur = mesh.material, ours = Array.isArray(cur) ? cur.some((m) => this.mine.has(m)) : this.mine.has(cur);
      if (ours) mesh.material = orig;
      delete mesh.userData.retroOrig;
    });
  }

  // the game changes some materials as it runs (wet asphalt, lamps at night, brake lights): follow them
  sync() {
    for (const e of this.late) if (!isWaiting(e.orig.map)) { this.late.delete(e); e.look(); }
    for (const e of this.cache.values()) {
      const o = e.orig, t = e.toon;
      if (e.tint) t.color.copy(o.color).multiply(e.tint); else t.color.copy(o.color);
      t.emissive.copy(o.emissive); t.emissiveIntensity = o.emissiveIntensity;
      t.opacity = o.opacity; t.visible = o.visible;
    }
  }

  private convert(m: THREE.Material, lines = false): THREE.Material {
    const hit = this.cache.get(m);
    if (hit) return hit.toon;
    const s = m as Lit;
    // unlit, line, point and shader materials keep their own look (lights, the sky, stars, chevrons), but an additive
    // glow (the headlights' pool on the road) is cut into bands where it stands, and an additive film over the glass
    // (the windscreen's dust and the dashboard's faint ghost in it: a photograph's realism) is put away
    if (!s.isMeshStandardMaterial && !(m as THREE.MeshLambertMaterial).isMeshLambertMaterial && !(m as THREE.MeshPhongMaterial).isMeshPhongMaterial) { this.glow(m); return m; }
    const hooked = m.onBeforeCompile !== DEFAULT_HOOK;
    if (hooked && !this.hookFits(m)) return m;
    const t = new THREE.MeshToonMaterial();
    t.name = m.name; t.userData = { ...m.userData };
    t.gradientMap = this.gradient;
    t.color.copy(s.color);
    t.vertexColors = m.vertexColors;
    t.side = m.side; t.shadowSide = m.shadowSide;
    t.transparent = m.transparent; t.opacity = m.opacity; t.alphaTest = m.alphaTest; t.alphaHash = m.alphaHash;
    t.alphaMap = s.alphaMap ?? null;
    t.depthWrite = m.depthWrite; t.depthTest = m.depthTest; t.depthFunc = m.depthFunc; t.colorWrite = m.colorWrite;
    t.blending = m.blending; t.blendSrc = m.blendSrc; t.blendDst = m.blendDst; t.blendEquation = m.blendEquation; t.premultipliedAlpha = m.premultipliedAlpha;
    t.polygonOffset = m.polygonOffset; t.polygonOffsetFactor = m.polygonOffsetFactor; t.polygonOffsetUnits = m.polygonOffsetUnits;
    t.visible = m.visible; t.fog = s.fog; t.toneMapped = m.toneMapped; t.wireframe = s.wireframe;
    t.clippingPlanes = m.clippingPlanes; t.clipIntersection = m.clipIntersection; t.clipShadows = m.clipShadows;
    t.emissive.copy(s.emissive); t.emissiveIntensity = s.emissiveIntensity; t.emissiveMap = s.emissiveMap ?? null;
    t.displacementMap = s.displacementMap ?? null; t.displacementScale = s.displacementScale ?? 1; t.displacementBias = s.displacementBias ?? 0;
    // the map: flat average colour (with its lines kept, on 'auto'), or kept and posterized
    let tint: THREE.Color | null = null;
    const defines: Record<string, string> = {}, mine: Record<string, THREE.IUniform> = {};
    const mapLook = () => {
      if (!s.map) { this.counts.kept++; return; }
      const st = texStats(s.map);
      const cut = m.alphaTest > 0 || (m.transparent && !!st?.alphaVaries);
      // (futuristic Anaheim: the neon sign atlas is mostly dark panel round thin letters, which reads as quiet at this
      // probe's size; userData.retroKeepMap keeps such a map, posterized, so the names stay readable)
      const quiet = !cut && !!st && st.std < 0.085 && m.userData.retroKeepMap !== true;
      // (a road's travel lanes, Roads' userData.retroRoad: two flat tones and its joints: the MAP chunk above)
      if (!cut && st && m.userData.retroRoad === true && this.o.textures === 'auto') { t.map = s.map; defines.RETRO_ROAD = '0.11'; defines.RETRO_LINES = this.o.lines.toFixed(3); mine.uRetroMean = { value: st.mean.clone() }; this.counts.flat++; }
      else if (!cut && st && (this.o.textures === 'flat' || (this.o.textures === 'auto' && quiet && !(lines && this.o.lines > 0)))) { tint = st.mean.clone(); t.color.multiply(tint); this.counts.flat++; }
      else if (this.o.textures === 'auto' && quiet) {
        t.map = s.map; defines.RETRO_LINES = this.o.lines.toFixed(3); mine.uRetroMean = { value: st!.mean.clone() }; this.counts.flat++;
      } else { t.map = s.map; if (m.userData.retroExact !== true) defines.RETRO_POSTER = '';   // (retroExact: a sheet of flat colours already, the OC Halo's trim: stepping them turned cream pink and the floor olive)
        this.counts.poster++; }
    };
    mapLook();
    // glossy and metal parts and glass: a hard specular spot; glass (see-through, keeping its blend and tint) a rim of
    // sky as strong as its own reflection was (a cabin's windscreen, seen through, barely shows one); polished metal
    // (chrome, mirrors, dark tinted glass) banded sky and ground; other metal a shade darker, having no reflection to
    // brighten it
    const metal = s.metalness ?? 0, rough = s.roughness ?? 1, coat = s.clearcoat ?? 0;
    const glass = /glass/i.test(m.name) || (m.transparent && m.opacity < 0.5 && rough < 0.1 && !s.map);
    const env = Math.min(1.5, Math.max(0, s.envMapIntensity ?? 1));
    const chrome = !glass && metal > 0.8 && rough < 0.25;
    // (a lit display, all its picture in the emissive map over black: no spot. On a flat face the hard spot is all or nothing, and with
    // the sun or the moon behind you it lay over the whole screen, flat light grey under its white text)
    const display = !!s.emissiveMap && !s.map && s.color.r + s.color.g + s.color.b === 0;
    if (!display && (glass || coat > 0.3 || rough < 0.3 || metal > 0.5)) {
      defines.RETRO_SPEC = glass || coat > 0.3 ? '0.985' : '0.96';
      defines.RETRO_SPEC_K = (glass ? 0.22 * Math.min(1, env) : 0.22).toFixed(3);
    }
    if (glass) { defines.RETRO_RIM = '0.6'; defines.RETRO_RIM_K = (0.3 * env).toFixed(3); }
    if (chrome) defines.RETRO_CHROME = '';
    const toned = () => {
      if (!chrome && metal > 0.5 && !glass) { tint = (tint ?? new THREE.Color(1, 1, 1)).multiplyScalar(0.82); t.color.copy(s.color).multiply(tint); }
      if (typeof m.userData.retroAlbedo === 'number') { tint = (tint ?? new THREE.Color(1, 1, 1)).multiplyScalar(m.userData.retroAlbedo); t.color.copy(s.color).multiply(tint); }
    };
    // lane markings: the road's paint (vertex coloured, pulled toward the camera over the road, no map)
    const mark = m.userData.retroMark === true || (!!s.isMeshStandardMaterial && m.vertexColors && m.polygonOffset && !s.map);
    if (mark) defines.RETRO_MARK = '';
    if (typeof m.userData.retroSkyShade === 'number') defines.RETRO_SKY_SHADE = m.userData.retroSkyShade.toFixed(3);   // (cars pass 1: LIGHTS_PARS)
    if (typeof m.userData.retroPaintSky === 'number') defines.RETRO_PAINT_SKY = m.userData.retroPaintSky.toFixed(3);   // (the cars garage pass: RIM)
    if (typeof m.userData.retroFloor === 'number') defines.RETRO_FLOOR_K = m.userData.retroFloor.toFixed(3);   // (the cars garage pass: LIGHTS_PARS)
    // (freeway pass 4: a material's own albedo here, userData.retroAlbedo times its colour: the oleander, props' shrub)
    // (as a tint, so sync() keeps it)
    toned();
    // (freeway pass 3: the share of the night's near light the road and its paint keep far off, Roads' userData.retroNight)
    if (typeof m.userData.retroNight === 'number') defines.RETRO_NIGHT = m.userData.retroNight.toFixed(3);
    // (and the road surface's own slope-scaled offset on them here, not more: the paint's -3 x the depth slope against
    // the surface's -1 pulled a far dot, where the road is seen at a grazing angle, tens of metres toward the camera
    // in the depth buffer, and the ink pass read that jump as a silhouette: the far dashes were drawn as black specks
    // that came and went from frame to frame. With the surface's -1 (Roads asphalt/pcc/shoulder) the 2 cm the dots
    // stand on the road and the paint's larger constant units keep them over it at any distance)
    if (mark && t.polygonOffset) t.polygonOffsetFactor = Math.max(t.polygonOffsetFactor, -1);
    t.defines = defines;
    const own = hooked ? m.onBeforeCompile.bind(m) : null, ownKey = hooked ? m.customProgramCacheKey() : '';
    t.onBeforeCompile = (sh, r) => {
      own?.(sh, r);
      Object.assign(sh.uniforms, U, mine);
      sh.vertexShader = sh.vertexShader.replace('#include <shadowmap_vertex>', SHADOW_VERTEX);
      if (mark) sh.vertexShader = sh.vertexShader.replace('#include <common>', MARK_PARS).replace('#include <project_vertex>', MARK);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', defines.RETRO_LINES ? '#include <common>\nuniform vec3 uRetroMean;' : '#include <common>')
        .replace('#include <map_fragment>', MAP)
        .replace('#include <lights_pars_begin>', LIGHTS_BEGIN)
        .replace('#include <shadowmap_pars_fragment>', SHADOW_PARS)
        .replace('#include <lights_toon_pars_fragment>', LIGHTS_PARS)
        .replace('#include <alphamap_fragment>', POSTER)
        .replace('#include <lights_fragment_end>', RIM)
        .replace('#include <fog_fragment>', FOG);
    };
    t.customProgramCacheKey = () => 'retro|' + ownKey;
    if (mark) this.marks.add(t);
    // the pair lives and dies together. A chunk's own material (a sign face) is disposed with its chunk, and it is the
    // toon one the game sees, so the original goes with it; a part rebuilt while its originals are back on (the car,
    // reconfigured: a paint, a driver) disposes the original, and its toon twin goes with that. Either way the entry
    // leaves the cache, so no twin outlives what it stood for. (Guarded: each disposes the other, once.)
    const drop = () => {
      if (this.disposing || !this.cache.has(m)) return;
      this.cache.delete(m); this.late.delete(entry);
      t.removeEventListener('dispose', drop); m.removeEventListener('dispose', drop);
      t.dispose(); m.dispose();
    };
    t.addEventListener('dispose', drop); m.addEventListener('dispose', drop);
    const entry: Entry = { orig: s, toon: t, tint, drop, look: () => {
      for (const k of ['RETRO_ROAD', 'RETRO_LINES', 'RETRO_POSTER']) delete defines[k];
      tint = null; t.map = null; t.color.copy(s.color); mapLook(); toned(); entry.tint = tint; t.needsUpdate = true;
    } };
    if (isWaiting(s.map)) this.late.add(entry);
    this.cache.set(m, entry); this.mine.add(t); this.counts.materials++;
    return t;
  }

  // run a material's own shader patch over the toon shader once, on a copy: a patch that only touches chunks the toon
  // shader has (or none it lacks would break) carries over; one written for the physical shader's lighting stays put
  private hookFits(m: THREE.Material) {
    try {
      const lib = THREE.ShaderLib.toon;
      const sh = { vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader, uniforms: THREE.UniformsUtils.clone(lib.uniforms), defines: {} } as unknown as THREE.WebGLProgramParametersWithUniforms;
      m.onBeforeCompile(sh, this.renderer);
      return !PBR_ONLY.test(sh.fragmentShader) && !PBR_ONLY.test(sh.vertexShader);
    } catch { return false; }
  }

  // an additive glow's alpha (its texture's shape, before its opacity) in four steps, patched on the material itself
  // (the game sets its opacity through the mesh) and put back on dispose
  private glows = new Map<THREE.Material, (() => string) | null>();
  private films = new Map<THREE.Material, boolean>();
  private glow(m: THREE.Material) {
    const b = m as THREE.MeshBasicMaterial;
    if (this.glows.has(m) || this.films.has(m) || !b.isMeshBasicMaterial || b.blending !== THREE.AdditiveBlending) return;
    // a film: additive, depth-tested, writing no depth and not a decal (the lens flare, drawn over everything, is the
    // world's to hide)
    if (!m.polygonOffset && m.depthTest && !m.depthWrite) { this.films.set(m, m.visible); m.visible = false; return; }
    // road decals (pulled toward the camera, like the headlights' pool)
    if (!b.map || !m.polygonOffset || m.onBeforeCompile !== DEFAULT_HOOK) return;
    this.glows.set(m, Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? m.customProgramCacheKey : null);
    // (freeway pass 2: the low beams' pool, its texture marked retroGlow 'pool' (textures.ts beamPool). Four hard steps
    // drew it as a stepped blob whose faint outer step wrapped round the car's nose from the chase camera. Now a wedge:
    // near the bumper only the beams' cores show (what is under 0.75 of full strength there is cut), the cut falling
    // to 0.2 by 10 m out (the strip's v runs 2 to 40 m), so the pool opens out ahead of the car instead of round it; and
    // what shows is put in three levels through a 4x4 ordered dither, as the fog and the sky's bands are, so it reads as
    // light falling off on the road rather than as stacked shapes)
    // (the car graphics pass, 2026-12-07: the wedge's cut was a hard step to a third of full strength, so from the seat
    // at night the pool was a flat grey cloud with a hard scalloped outline over the lanes, on every car. Now the
    // strength over the cut is ramped from nothing at the cut to full, then put in the same dithered levels: the
    // outline dithers out and the wedge keeps its shape; the full-strength middle is as it was)
    const pool = (b.map.userData as { retroGlow?: string } | undefined)?.retroGlow === 'pool';
    const bands = pool ? `float rX = diffuseColor.a / rO, rN = smoothstep( 0.03, 0.22, vMapUv.y ), rC = mix( 0.75, 0.2, rN );
      vec2 rD = floor( mod( gl_FragCoord.xy, 4.0 ) ), rD2 = floor( rD * 0.5 ), rD1 = rD - 2.0 * rD2;
      float rT = fract( dot( rD2, vec2( 0.5, rD2.y * 0.75 ) ) ) * 0.25 + fract( dot( rD1, vec2( 0.5, rD1.y * 0.75 ) ) );
      diffuseColor.a = floor( clamp( ( rX - rC ) / ( 1.0 - rC ), 0.0, 1.0 ) * 3.0 + rT ) / 3.0 * rO;`
      : 'diffuseColor.a = floor( diffuseColor.a / rO * 4.0 + 0.35 ) * 0.25 * rO;';
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <alphahash_fragment>',
        `#include <alphahash_fragment>\n\t{ float rO = max( opacity, 1e-3 ); ${bands} }`);
    };
    m.customProgramCacheKey = () => (pool ? 'retro-glow-pool' : 'retro-glow');
    m.needsUpdate = true;
  }

  dispose() {
    for (const [m, key] of this.glows) {
      delete (m as Partial<THREE.Material>).onBeforeCompile;
      if (key) m.customProgramCacheKey = key; else delete (m as Partial<THREE.Material>).customProgramCacheKey;
      // the renderer keeps a live material's old programs until the material is disposed, so the banded one would
      // stay (one program per glow) until the game dropped the material: disposing it here releases them, and the
      // material, still the game's, is built afresh on its next frame
      m.needsUpdate = true; m.dispose();
    }
    this.glows.clear();
    for (const [m, v] of this.films) m.visible = v;
    this.films.clear();
    for (const g of this.marked) { g.deleteAttribute('retroU'); g.deleteAttribute('retroV'); }
    this.marked.clear();
    this.disposing = true;
    for (const [m, e] of this.cache) { m.removeEventListener('dispose', e.drop); e.toon.removeEventListener('dispose', e.drop); e.toon.dispose(); }
    this.cache.clear(); this.late.clear();
    this.gradient.dispose();
    this.disposing = false;
  }
}

// ------------------------------------------------------------------------------------------------ the sky
// display colours (sRGB), written straight to the screen: the pass leaves the sky's pixels out of the tone map
const SKY = {
  dayZenith: new THREE.Color(0x4a8ee0), dayHigh: new THREE.Color(0x8cc0ee),
  goldZenith: new THREE.Color(0x4a5fae), goldGlow: new THREE.Color(0xffb468), goldRing: new THREE.Color(0xf8d49a),
  nightZenith: new THREE.Color(0x060b1c), sun: new THREE.Color(0xfff6dc), moon: new THREE.Color(0xdfe6f2),
  grey: new THREE.Color(0x9aa3ad),
  // (freeway pass 3) a rain cloud's body and its base, under the overcast's grey
  rainCloud: new THREE.Color(0x868d97), rainBase: new THREE.Color(0x5b616b),
  cloud: new THREE.Color(0xfdfcf6), cloudShade: new THREE.Color(0xb9c6e2), cloudDusk: new THREE.Color(0xc98a8a), cloudNight: new THREE.Color(0x2b3555), farRange: new THREE.Color(0x8f9fc4),
  // (freeway pass 2) night cloud: a body a shade over the night sky, its base warmed by the city's glow from below,
  // and a moonlit rim along its tops
  nightBody: new THREE.Color(0x222a42), nightBase: new THREE.Color(0x2e2834), nightRim: new THREE.Color(0x737f9c),
};
for (const c of Object.values(SKY)) c.convertSRGBToLinear();

// (one clock for every copy of the sky: the walking pages wear the drive's clouds where they stand, RetroSkyOver)
const SKY_T0 = typeof performance !== 'undefined' ? performance.now() : 0;
export class RetroSky {
  readonly mesh: THREE.Mesh;
  // (freeway pass 2) the cloud belt drawn a second time over the stars at night: the same shader keeping only the
  // clouds' pixels, on a band of the sphere round the belt, drawn after the stars (the Environment's points, renderOrder
  // -2.5) and before the mountain ring. One draw call, shown only while the stars can be out.
  readonly cover: THREE.Mesh;
  private u = {
    uHorizon: { value: new THREE.Color() }, uZenith: { value: new THREE.Color() }, uHigh: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uRing: { value: new THREE.Color() },
    uGold: { value: 0 }, uDisc: { value: 0.9995 }, uBands: { value: 9 },
    uCloud: { value: new THREE.Color(1, 1, 1) }, uCloudShade: { value: new THREE.Color(0.8, 0.85, 0.95) }, uFar: { value: new THREE.Color(0.6, 0.66, 0.75) },
    uCloudK: { value: 0.6 }, uDrift: { value: 0 }, tClouds: { value: null as THREE.Texture | null },
    uFoot: { value: 0 }, uTop: { value: 0.75 },      // (where the horizon's colour ends, and how much of the sky the rest takes)
    uNight: { value: 0 }, uNightBody: { value: SKY.nightBody.clone() }, uNightBase: { value: SKY.nightBase.clone() }, uRim: { value: SKY.nightRim.clone() },
  };
  private cloudTex: THREE.Texture | null = null;
  constructor() {
    const m = new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
      vertexShader: 'varying vec3 vDir;\nvoid main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: /* glsl */ `
uniform vec3 uHorizon, uZenith, uHigh, uSunDir, uSun, uGlow, uRing, uCloud, uCloudShade, uFar, uNightBody, uNightBase, uRim;
uniform float uGold, uDisc, uBands, uCloudK, uDrift, uNight, uFoot, uTop;
uniform sampler2D tClouds;
#ifdef RETRO_OVER
uniform sampler2D tOver;
uniform float uOverK;
uniform vec3 uOverLevels;
#endif
varying vec3 vDir;
float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, 0.0, 1.0);
  // flat bands, thin near the horizon and wider overhead; each band's upper edge breaks into the next through an
  // ordered dither (freeway pass 1: on an upright phone the sky is a third of the picture, and four hard arcs of
  // blue read as a striped dome; dithered, the same bands read as a sky)
  float t = pow(max(h - uFoot, 0.0) / uTop, 0.6) * uBands;
  float bi = floor(t) + step(bayer4(gl_FragCoord.xy) + 0.03, smoothstep(0.55, 1.0, fract(t)));
  float b = clamp(bi / (uBands - 1.0), 0.0, 1.0);
  vec3 c = b < 0.5 ? mix(uHorizon, uHigh, b * 2.0) : mix(uHigh, uZenith, b * 2.0 - 1.0);
  // fair-weather cumulus in a belt over the horizon, two flat tones (lit tops, shaded bases), drifting slowly
  float az = atan(d.x, d.z) / 6.2831853;
  float el = asin(clamp(d.y, -1.0, 1.0));
  vec2 cuv = vec2(az * 3.0 + uDrift, (el - 0.075) / 0.36);
  float cloudy = 0.0;
  if (cuv.y > 0.0 && cuv.y < 1.0) {
    float thr = 1.0 - uCloudK * 0.999;
    vec4 k = texture2D(tClouds, cuv);
    float on = step(thr, k.a) * step(0.02, uCloudK);
    // (freeway pass 4: the lit tops and shaded bases as the clouds that show overlap: the first nine (blue), the first
    // seventeen (green) or all of them (red); see cumulusBelt)
    float lit = thr > 170.0 / 255.0 ? k.b : thr > 110.0 / 255.0 ? k.g : k.r;
    vec3 cl = lit > 0.5 ? uCloud : uCloudShade;
    // night (freeway pass 2): pass 1's slate tops and brown bases stood as dark blocks against the city's glow low in
    // the sky. Now a body a shade over the sky, its base warmed from below and dithered out into the sky over its last
    // few texels (no hard flat bottom), and a moonlit rim along the tops: a texel where the cloud stops just above
    if (uNight > 0.001) {
      float up1 = step(thr, texture2D(tClouds, cuv + vec2(0.0, 1.0 / 128.0)).a), up2 = step(thr, texture2D(tClouds, cuv + vec2(0.0, 2.0 / 128.0)).a);
      float dn1 = step(thr, texture2D(tClouds, cuv - vec2(0.0, 2.0 / 128.0)).a), dn2 = step(thr, texture2D(tClouds, cuv - vec2(0.0, 5.0 / 128.0)).a);
      float bt = bayer4(gl_FragCoord.xy);
      float rim = max(1.0 - up1, (1.0 - up2) * step(bt, 0.5));
      // (never darker than the sky behind it: low down, where the city's glow lights the sky, a cloud lit from below is
      // a shade lighter than that glow, not a dark block cut out of it)
      vec3 nc = mix(max(lit > 0.5 ? uNightBody : uNightBase, c * 1.15 + 0.0015), uRim, rim);
      float keep = dn2 > 0.5 ? 1.0 : dn1 > 0.5 ? step(bt, 0.62) : step(bt, 0.25);
      cl = mix(cl, nc, uNight);
      on *= mix(1.0, max(keep, rim), uNight);
    }
    c = mix(c, cl, on);
    cloudy = on;
  }
  #ifdef RETRO_COVER
    if (cloudy < 0.5) discard;
    gl_FragColor = vec4(c, 1.0);
    return;
  #endif
  // a far range behind the near ridge, a shade off the horizon's haze
  float fr = 0.018 + 0.016 * sin(az * 40.0 + 1.3) + 0.012 * sin(az * 97.0) + 0.006 * sin(az * 211.0 + 2.0);
  c = mix(c, uFar, step(el, fr) * step(-0.02, el));
  // the ends of the day: warm bands along the horizon toward the sun and two stepped rings round it, each a flat
  // colour that is on or off (half-mixed into the blue, warm light goes pink)
  vec3 sd = normalize(uSunDir);
  float g = dot(d, sd);
  float toward = dot(normalize(d.xz + 1e-5), normalize(sd.xz + 1e-5));
  float gold = step(0.25, uGold);
  c = mix(c, uRing, gold * step(h, 0.05 + 0.05 * uGold) * step(0.5, toward));
  c = mix(c, uGlow, gold * step(h, 0.025 + 0.02 * uGold) * step(0.8, toward));
  c = mix(c, uRing, gold * step(0.9945, g));        // six degrees round the sun
  c = mix(c, uGlow, gold * step(0.9981, g));        // three and a half
  c = mix(c, uSun, step(uDisc, g));
  gl_FragColor = vec4(c, 1.0);
  #ifdef RETRO_OVER
    if (texelFetch(tOver, ivec2(gl_FragCoord.xy), 0).x < 0.9999999) discard;
    c = linearToOutputTexel(vec4(clamp(c, 0.0, 1.0), 1.0)).rgb;
    gl_FragColor = vec4(floor(c * (uOverLevels - 1.0) + bayer4(gl_FragCoord.xy)) / (uOverLevels - 1.0), uOverK);
  #endif
}`,
    });
    this.u.tClouds.value = this.cloudTex = cumulusBelt();
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), m);
    this.mesh.renderOrder = -3; this.mesh.frustumCulled = false; this.mesh.name = 'retro-sky';
    this.mesh.userData.retroSkip = true;
    // (the belt is 0.075 to 0.435 rad up; the band a little wider, as its facets' chords sag inside the sphere)
    const cm = m.clone(); cm.uniforms = this.u; cm.defines = { RETRO_COVER: '' };
    this.cover = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 4, 0, Math.PI * 2, Math.PI / 2 - 0.45, 0.4), cm);
    this.cover.renderOrder = -2.4; this.cover.frustumCulled = false; this.cover.name = 'retro-sky-clouds'; this.cover.visible = false;
    this.cover.userData.retroSkip = true;
    this.mesh.add(this.cover);
  }
  // horizon: the fog's colour as it will reach the screen, so far things fade into the bottom band
  update(camera: THREE.Camera, w: RetroWorld, horizon: THREE.Color) {
    const u = this.u, day = w.daylight, overcast = Math.max(0, Math.min(1, (1 - w.saturation) / 0.15));
    // (sunDir is the moon's under half daylight: with the clock running the gold has gone by then, not cut off on one frame)
    const last = w.tone && w.tone.k > 0 ? THREE.MathUtils.smoothstep(day, 0.5, 0.66) : 1;
    const sunY = w.sunDir.y, gold = day > 0.3 ? last * Math.min(1, 1.5 * Math.max(0, 1 - Math.max(0, sunY) / 0.3)) * day * (1 - overcast) : 0;
    u.uHorizon.value.copy(horizon);
    u.uZenith.value.copy(SKY.nightZenith).lerp(SKY.dayZenith, day).lerp(SKY.goldZenith, gold * 0.6).lerp(SKY.grey, overcast * 0.8);
    u.uHigh.value.copy(horizon).lerp(SKY.dayHigh, day * 0.7).lerp(u.uZenith.value, 0.25 + 0.4 * (1 - day)).lerp(SKY.grey, overcast * 0.7);
    u.uSunDir.value.copy(w.sunDir);
    if (day > 0.5) u.uSun.value.copy(SKY.sun).lerp(SKY.goldRing, gold * 0.35).multiplyScalar(1 - 0.85 * overcast);
    else u.uSun.value.copy(SKY.moon).multiplyScalar(0.9);
    u.uDisc.value = day > 0.5 ? 0.99965 : 0.99985;
    u.uGlow.value.copy(SKY.goldGlow); u.uRing.value.copy(SKY.goldRing);
    u.uGold.value = gold;
    // the clouds: white with blue-grey bases by day, lit gold and rose at the ends of the day, slate at night; more of
    // them (and greyer) under an overcast; the far range between the horizon's haze and the sky above it
    u.uCloud.value.copy(SKY.cloudNight).lerp(SKY.cloud, day).lerp(SKY.goldRing, gold * 0.75).lerp(SKY.grey, overcast * 0.5);
    u.uCloudShade.value.copy(SKY.cloudNight).multiplyScalar(0.7).lerp(SKY.cloudShade, day).lerp(SKY.cloudDusk, gold * 0.8).lerp(SKY.grey, overcast * 0.7).lerp(u.uHigh.value, 0.25);
    // (fewer by night: freeway pass 2 keeps only the nine big heaps after dark, where pass 1 kept seventeen)
    u.uCloudK.value = (0.2 + 0.32 * day) + 0.4 * overcast;
    u.uDrift.value = (((typeof performance !== 'undefined' ? performance.now() : 0) - SKY_T0) / 1000) * 0.0016;
    u.uFar.value.copy(horizon).lerp(u.uHigh.value, 0.5).lerp(SKY.farRange, 0.35 * day);
    const tone = w.tone, tk = tone?.k ?? 0;
    u.uFoot.value = 0.05 * tk; u.uTop.value = 0.75 - 0.27 * tk;
    if (tone && tk > 0) {
      const low = tk * Math.min(1, day * 2.5) * (day > 0.5 ? 1 - THREE.MathUtils.smoothstep(sunY, 0.1, 0.35) : 1); u.uCloud.value.lerp(tone.low, 0.55 * low);
      u.uZenith.value.lerp(tone.top, tk); u.uHigh.value.lerp(tone.mid, tk); u.uHorizon.value.lerp(tone.low, tk);
      u.uCloudShade.value.lerp(tone.mid, 0.3 * tk * day); u.uRing.value.lerp(tone.low, 0.5 * tk);
    }
    // (freeway pass 3) the weather's own sky. Under rain the heaps go a rain grey with darker bases, under the sky's
    // tone rather than bright over it, and the last of the blue goes out of the sky (pass 2's rain frame: pale grey
    // cumulus, 164,169,173, on a slate blue, 77,94,132, a fair day with grey in it). In fog and mist the sky closes in
    // toward the haze, the clouds and the far range with it (the fog frame kept a blue-slate sky and white heaps over
    // a white fog band). Rain's own haze closes in a little too.
    const rain = (w.cloudDark ?? 0) * day, vis = w.visibility ?? 1;
    const murk = 1 - Math.min(1, Math.max(0, (vis - 0.12) / 0.63)) ** 2 * (3 - 2 * Math.min(1, Math.max(0, (vis - 0.12) / 0.63)));
    if (rain > 0.001 || murk > 0.001) {
      u.uZenith.value.lerp(SKY.grey, Math.min(1, rain * 1.2)).lerp(horizon, murk * 0.9);
      u.uHigh.value.lerp(SKY.grey, Math.min(1, rain * 1.2)).lerp(horizon, murk * 0.9);
      u.uCloud.value.lerp(SKY.rainCloud, Math.min(1, rain * 1.3)).lerp(u.uHigh.value, murk);
      u.uCloudShade.value.lerp(SKY.rainBase, Math.min(1, rain * 1.3)).lerp(u.uHigh.value, murk);
      u.uFar.value.lerp(horizon, murk);
    }
    const heat = w.mood?.mood;
    if (heat && heat.k > 0) {
      for (const c of [u.uZenith.value, u.uHigh.value]) c.multiply(heat.high).multiplyScalar(heat.dark);
      u.uHigh.value.lerp(horizon, 0.25 * heat.k);                       // (the glow climbs a band or two)
      for (const c of [u.uCloud.value, u.uCloudShade.value]) c.multiply(heat.cloud);
    }
    // (night: the moonlit rim and the soft base come in after the sun is down; the cover hides the stars behind the
    // clouds while the stars can be out, Environment: from about a degree under the horizon, daylight 0.3)
    const night = Math.max(0, Math.min(1, (0.5 - day) / 0.4));
    u.uNight.value = night * night * (3 - 2 * night);
    this.cover.visible = day < 0.45 && u.uCloudK.value > 0.02;
    const far = (camera as THREE.PerspectiveCamera).far ?? 1000;
    this.mesh.position.copy(camera.position); this.mesh.scale.setScalar(far * 0.9);
  }
  dispose() {
    this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose();
    this.cover.geometry.dispose(); (this.cover.material as THREE.Material).dispose(); this.cloudTex?.dispose();
  }
}
/**
 * The drive's sky on another page's finished frame (2026-12-22, the get-out's swap: the walking pages have a paler sky of
 * their own, so the whole upper half of the picture changed in one frame as you stepped out). Drawn after the page's own
 * pass, over the pixels its depth says are sky, at a strength k: at 1 it is the drive's sky to the pixel (same bands,
 * clouds, clock and palette), and the page eases k away while you walk off. One draw call, none at k 0.
 */
export class RetroSkyOver {
  private readonly sky = new RetroSky();
  private readonly scene = new THREE.Scene();
  private readonly horizon = new THREE.Color();
  constructor(palette = GAME_RETRO.palette) {
    const m = this.sky.mesh.material as THREE.ShaderMaterial;
    this.sky.mesh.remove(this.sky.cover);
    m.defines = { RETRO_OVER: '' }; m.transparent = true; m.depthTest = false;
    Object.assign(m.uniforms, { tOver: { value: null }, uOverK: { value: 1 }, uOverLevels: { value: new THREE.Vector3(...palette) } });
    this.scene.add(this.sky.mesh);
  }
  private aim(r: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, w: RetroWorld, fog: THREE.Color, depth: THREE.Texture, k: number) {
    acesDisplay(fog, r.toneMappingExposure, this.horizon);
    this.sky.update(camera, w, this.horizon);
    const u = (this.sky.mesh.material as THREE.ShaderMaterial).uniforms;
    u.tOver.value = depth; u.uOverK.value = k;
  }
  /** `stars`: the page's stars, drawn on black, stay where they are brighter than this sky */
  render(r: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, w: RetroWorld, fog: THREE.Color, depth: THREE.Texture, k: number, stars = false) {
    const m = this.sky.mesh.material as THREE.ShaderMaterial;
    m.blending = stars ? THREE.CustomBlending : THREE.NormalBlending; m.blendEquation = stars ? THREE.MaxEquation : THREE.AddEquation;
    this.aim(r, camera, w, fog, depth, k);
    const auto = r.autoClear, shadows = r.shadowMap.autoUpdate;
    r.autoClear = false; r.shadowMap.autoUpdate = false;
    try { r.render(this.scene, camera); } finally { r.autoClear = auto; r.shadowMap.autoUpdate = shadows; }
  }
  /** its program and cloud map ahead of the first walking frame (nothing is drawn) */
  warm(r: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera) {
    r.compile(this.scene, camera);
    const t = (this.sky.mesh.material as THREE.ShaderMaterial).uniforms.tClouds.value as THREE.Texture | null;
    if (t) r.initTexture(t);
  }
  dispose() { this.sky.dispose(); }
}
// The cloud belt's picture: cumulus as a retro game drew them, heaps of discs on a flat base. Red, green and blue: 1
// the lit top, 0 the shaded base, as the belt looks with every cloud out (red), the first seventeen (green) and the
// first nine (blue): the shader reads the one for as many as show. Alpha: how soon a pixel shows as the sky fills with
// cloud (255 in every cloud's heart, less toward the small and the late ones). It wraps left to right (three times
// round the horizon); nearest sampling, hard edges.
// (freeway pass 4: each pixel takes the brighter of every cloud on it, so a cloud's shaded base is cut away where a
// neighbour's lit body crosses it, and where two clouds overlapped with bases a few texels apart the base stepped and
// notched, sideways most. Now a cloud that overlaps one whose base is a little lower (under 16 texels, about 2.6
// degrees) comes down onto that base and takes its depth of shade, so neighbours share one flat base; and a lit
// sliver a few texels deep left between two shaded bases is shaded. A first cut painted the clouds far to near, each
// base over what was behind it: that drew the higher clouds' bases as long slabs across the lower ones' lit bodies.)
function cumulusBelt(): THREE.Texture {
  const W = 1024, H = 128, d = new Uint8Array(W * H * 4);
  let seed = 20261201; const r = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  // the clouds (the generator's draws in the order they always were, so the same clouds): centre, base, the depth of
  // its shaded base, when it shows, and its discs [x offset, radius, centre height]
  const clouds: { cx: number; base: number; band: number; when: number; puffs: [number, number, number][] }[] = [];
  for (let k = 0; k < 26; k++) {
    const cx = r() * W, base = 8 + r() * 62, size = 0.55 + r() * 0.9, when = k < 9 ? 255 : k < 17 ? 170 : 110, n = 5 + Math.floor(r() * 5);
    const puffs: [number, number, number][] = [];
    for (let j = 0; j < n; j++) {
      const f = n > 1 ? j / (n - 1) : 0.5, ox = (f - 0.5) * 120 * size + (r() - 0.5) * 10, rad = (9 + 15 * Math.sin(f * Math.PI) + r() * 5) * size;
      puffs.push([ox, rad, base + rad * 0.55]);
    }
    clouds.push({ cx, base, band: 5 * size + 2, when, puffs });
  }
  const order = clouds.slice().sort((a, b) => a.base - b.base);
  const span = (c: typeof clouds[number]) => { let lo = 1e9, hi = -1e9; for (const [ox, rad] of c.puffs) { lo = Math.min(lo, c.cx + ox - rad * 1.5); hi = Math.max(hi, c.cx + ox + rad * 1.5); } return [lo, hi]; };
  const overlap = (a: typeof clouds[number], b: typeof clouds[number]) => { const [a0, a1] = span(a), [b0, b1] = span(b); return [-W, 0, W].some((s) => a0 < b1 + s && b0 + s < a1); };
  for (let i = 0; i < order.length; i++) for (let j = 0; j < i; j++) {
    const c = order[i], o = order[j], dy = o.base - c.base;
    if (dy < 0 && dy > -16 && overlap(c, o)) { c.base = o.base; c.band = o.band; for (const p of c.puffs) p[2] += dy; break; }
  }
  for (const [ch, min] of [[0, 0], [1, 170], [2, 255]]) {
    for (const c of order) {
      if (c.when < min) continue;
      for (const [ox, rad, oy] of c.puffs) {
        for (let y = Math.max(0, Math.floor(c.base)); y < Math.min(H, oy + rad + 1); y++) for (let x = Math.floor(c.cx + ox - rad * 1.5); x <= c.cx + ox + rad * 1.5; x++) {
          const dx = (x - (c.cx + ox)) / 1.5, dy = y - oy;
          if (dx * dx + dy * dy > rad * rad) continue;
          const i = (y * W + (((x % W) + W) % W)) * 4;
          d[i + ch] = Math.max(d[i + ch], y - c.base > c.band ? 255 : 0);
          if (ch === 0) d[i + 3] = Math.max(d[i + 3], c.when);
        }
      }
    }
    // a lit sliver up to 5 texels deep between two shaded bases goes shaded (a texel is in this layer where a cloud of
    // the layer covers it: its alpha, the most of their `when`, at least the layer's least)
    const inLayer = Math.max(1, min);
    for (let x = 0; x < W; x++) for (let y = 1; y < H;) {
      const at = (yy: number) => (yy * W + x) * 4, lit = (yy: number) => d[at(yy) + 3] >= inLayer && d[at(yy) + ch] === 255, shade = (yy: number) => d[at(yy) + 3] >= inLayer && d[at(yy) + ch] === 0;
      if (!(lit(y) && shade(y - 1))) { y++; continue; }
      let e = y; while (e < H && lit(e)) e++;
      if (e < H && e - y <= 5 && shade(e)) for (let k = y; k < e; k++) d[at(k) + ch] = 0;
      y = e;
    }
  }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat);
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}

// ------------------------------------------------------------------------------------------------ the pass
const PASS_FRAG = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 uTexel;
uniform float uStep, uNear, uFar, uSat, uInk, uInkFar, uCity;
uniform vec2 uLift;
uniform vec3 uLevels;
varying vec2 vUv;
${STEP_LIFT_GLSL}
${STEP_HOLD_GLSL}
// 1/z from the depth buffer: affine across the screen on any plane, so its second difference finds only edges
float wAt(vec2 uv) { return 1.0 / uNear + texture2D(tDepth, uv).x * (1.0 / uFar - 1.0 / uNear); }
float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
void main() {
  vec3 c = texture2D(tColor, vUv).rgb;
  float d = texture2D(tDepth, vUv).x;
  if (d < 1.0) {
    #ifdef TONE_MAPPING
      c = toneMapping(c);
    #endif
    c = linearToOutputTexel(vec4(c, 1.0)).rgb;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float chroma = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
    c = clamp(mix(vec3(l), c, 1.0 + (uSat + 0.25 * uCity) * chroma), 0.0, 1.0);
    // (Anaheim neon pass 2) the district's night tint, before the palette: teal in the shade, a warm magenta in the lights
    if (uCity > 0.0) c = clamp(mix(c, c * mix(vec3(0.82, 1.03, 1.16), vec3(1.08, 0.97, 0.98), smoothstep(0.05, 0.6, l)) + vec3(0.0, 0.004, 0.012), uCity), 0.0, 1.0);
    if (uLift.x > 0.0) c = stepLift(c, uLift);
  } else c = linearToOutputTexel(vec4(clamp(c, 0.0, 1.0), 1.0)).rgb;    // the sky: display colours already, as authored
  // ink on silhouettes and convex edges, on the nearer side, a CSS pixel wide, fading out with distance. An edge is a
  // jump or a kink in 1/z, so its second difference is large next to its first; a curved panel seen edge-on (the
  // headliner, a pillar's trim) bends 1/z smoothly, its second difference small next to its slope, and gets none
  vec2 o = uTexel * uStep;
  float wc = wAt(vUv);
  float wl = wAt(vUv - vec2(o.x, 0.0)), wr = wAt(vUv + vec2(o.x, 0.0)), wd = wAt(vUv - vec2(0.0, o.y)), wu = wAt(vUv + vec2(0.0, o.y));
  float lx = wl + wr - 2.0 * wc, ly = wd + wu - 2.0 * wc;
  float kx = smoothstep(0.35, 0.8, -lx / (abs(wr - wl) * 0.5 + wc * 1e-4));
  float ky = smoothstep(0.35, 0.8, -ly / (abs(wu - wd) * 0.5 + wc * 1e-4));
  float e = max(-lx * kx, -ly * ky) / wc;
  float ink = smoothstep(uInk, uInk * 2.5, e) * (1.0 - smoothstep(uInkFar * 0.4, uInkFar, 1.0 / wc));
  c = mix(c, c * 0.16 + vec3(0.012, 0.012, 0.02), ink * 0.92);
  // the palette, with a 4x4 ordered dither
  float t = bayer4(gl_FragCoord.xy);
  c = floor(c * (uLevels - 1.0) + t) / (uLevels - 1.0);
  ${stepHoldMix('c')}
  gl_FragColor = vec4(c, 1.0);
}`;

export class RetroPass {
  readonly target: THREE.WebGLRenderTarget;
  private quad: THREE.Mesh;
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private size = new THREE.Vector2();
  readonly mat: THREE.ShaderMaterial;
  calls = 0; tris = 0;      // the last scene render's draw calls and triangles (the pass itself adds one call)

  private rect: THREE.WebGLRenderTarget | null = null;   // a second, small target for renderRect (made on first use)
  private static makeTarget() {
    const t = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: false });
    t.texture.minFilter = t.texture.magFilter = THREE.NearestFilter;
    t.texture.generateMipmaps = false;
    t.depthTexture = new THREE.DepthTexture(1, 1);
    return t;
  }

  constructor(o: RetroOptions = RETRO_DEFAULTS) {
    this.target = RetroPass.makeTarget();
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: this.target.texture }, tDepth: { value: this.target.depthTexture }, uTexel: { value: new THREE.Vector2(1, 1) },
        uStep: { value: 1 }, uNear: { value: 0.05 }, uFar: { value: 1000 }, uLevels: { value: new THREE.Vector3(...o.palette) }, uSat: { value: o.saturation },
        uInk: { value: o.ink }, uInkFar: { value: o.inkFar }, uCity: { value: 0 }, uLift: { value: new THREE.Vector2() }, ...STEP_HOLD.uniforms,
      },
      vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: PASS_FRAG, depthTest: false, depthWrite: false, toneMapped: true,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    renderer.getDrawingBufferSize(this.size);
    const w = Math.max(1, this.size.x), h = Math.max(1, this.size.y);
    if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h);
    const u = this.mat.uniforms;
    u.uTexel.value.set(1 / w, 1 / h); u.uStep.value = Math.max(1, Math.round(renderer.getPixelRatio()));
    u.uNear.value = camera.near; u.uFar.value = camera.far;
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);
    this.calls = renderer.info.render.calls; this.tris = renderer.info.render.triangles;
    renderer.setRenderTarget(prev);
    // the pass adds to the scene's counts rather than replacing them, so the frame's numbers stay readable
    const auto = renderer.info.autoReset;
    renderer.info.autoReset = false;
    renderer.render(this.scene, this.cam);
    renderer.info.autoReset = auto;
  }

  // The same pass for a second view drawn into a square of the screen (the game's sky camera): the scene into its own
  // small target (px device pixels a side), then the pass into the viewport and scissor the caller has set on the
  // renderer (setRenderTarget(null) brings them back). The main target and its uniforms are left for the main view.
  renderRect(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, px: number) {
    const t = this.rect ??= RetroPass.makeTarget(), n = Math.max(1, Math.floor(px));
    if (t.width !== n || t.height !== n) t.setSize(n, n);
    const u = this.mat.uniforms;
    u.tColor.value = t.texture; u.tDepth.value = t.depthTexture;
    u.uTexel.value.set(1 / n, 1 / n); u.uStep.value = Math.max(1, Math.round(renderer.getPixelRatio()));
    u.uNear.value = camera.near; u.uFar.value = camera.far;
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(t);
    renderer.render(scene, camera);
    renderer.setRenderTarget(prev);
    renderer.render(this.scene, this.cam);
    u.tColor.value = this.target.texture; u.tDepth.value = this.target.depthTexture;
  }

  dispose() {
    for (const t of [this.target, this.rect]) { t?.depthTexture?.dispose(); t?.dispose(); }
    this.rect = null; this.quad.geometry.dispose(); this.mat.dispose();
  }
}

// ------------------------------------------------------------------------------------------------ the facade
// the colour the fog reaches on screen: three's ACES fit at the renderer's exposure, then sRGB (linear out)
const ACES_IN = [0.59719, 0.35458, 0.04823, 0.076, 0.90834, 0.01566, 0.0284, 0.13383, 0.83777];
const ACES_OUT = [1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602];
function acesDisplay(c: THREE.Color, exposure: number, out: THREE.Color) {
  const k = exposure / 0.6, v = [c.r * k, c.g * k, c.b * k];
  const a = [0, 1, 2].map((i) => ACES_IN[i * 3] * v[0] + ACES_IN[i * 3 + 1] * v[1] + ACES_IN[i * 3 + 2] * v[2]);
  const f = a.map((x) => (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081));
  const o = [0, 1, 2].map((i) => Math.min(1, Math.max(0, ACES_OUT[i * 3] * f[0] + ACES_OUT[i * 3 + 1] * f[1] + ACES_OUT[i * 3 + 2] * f[2])));
  return out.setRGB(o[0], o[1], o[2]);
}

export class RetroStyle {
  readonly stylizer: Stylizer;
  readonly sky = new RetroSky();
  readonly pass: RetroPass;
  private roots: THREE.Object3D[] = [];
  private scene: THREE.Scene | null = null;
  private hidden: THREE.Object3D | null = null;
  private shadowType: THREE.ShadowMapType;
  private epoch = Math.random();
  private horizon = new THREE.Color();
  private clouds: THREE.Mesh | null = null;
  private cloudCut = 0;
  /** the darks' lift, 0 but during the step out of the car or back in (Game: CabinStep STEP_LIFT, STEP_GLARE) */
  readonly lift = new THREE.Vector2();
  /** and the hard shadows' fade over the same step (CabinStep.bare) */
  bare = 0;
  // the cloud deck with hard edges (its texture's alpha cut at a level), put back as it was on detach
  // (freeway pass 1: the Retro sky draws its own cumulus belt, RetroSky; the realistic cloud deck, cut out, hung over
  // the top of an upright phone's picture as dripping blobs, so it is hidden while this style shows)
  private cut() { if (!this.clouds) return; this.cloudCut = this.clouds.visible ? 1 : 0; this.clouds.visible = false; }
  private uncut() { if (!this.clouds) return; this.clouds.visible = this.cloudCut === 1; this.clouds = null; }

  constructor(private renderer: THREE.WebGLRenderer, readonly options: RetroOptions = RETRO_DEFAULTS) {
    this.stylizer = new Stylizer(renderer, options);
    this.pass = new RetroPass(options);
    this.shadowType = renderer.shadowMap.type;
    U.uRetroAmbient.value = options.ambient;
  }

  // roots: groups whose children are built and dropped as you move (a chunk of road, a tile of terrain): each child
  // is styled once, when it first shows up. The scene's own children are watched the same way.
  attach(scene: THREE.Scene, roots: THREE.Object3D[] = []) {
    this.scene = scene;
    this.watch(roots);
    scene.add(this.sky.mesh);
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    for (const r of roots) this.stylizer.style(r, true);
    this.stylizer.style(scene);
  }
  watch(roots: THREE.Object3D[]) { this.roots = roots; }
  // a subtree that changed under a watched object (a rebuilt car): style it again
  restyle(o: THREE.Object3D) { this.stylizer.style(o); }
  unstyle(o: THREE.Object3D) { this.stylizer.unstyle(o); }

  private styleNew() {
    const visit = (c: THREE.Object3D, lines: boolean) => {
      if (c.userData.retroEpoch === this.epoch) return;
      c.userData.retroEpoch = this.epoch;
      this.stylizer.style(c, lines);
    };
    for (const r of this.roots) for (const c of r.children) visit(c, true);
    for (const c of this.scene!.children) if (!this.roots.includes(c)) visit(c, false);
  }

  // The toon materials draw into a linear half-float target, so compiling
  // against the display would leave their real programs cold.
  precompile(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.styleNew();
    const r = this.renderer, prev = r.getRenderTarget(), target = this.pass.target;
    const size = r.getDrawingBufferSize(new THREE.Vector2());
    target.setSize(Math.max(1, size.x), Math.max(1, size.y));
    try { r.setRenderTarget(target); r.compile(scene, camera); }
    finally { r.setRenderTarget(prev); }
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, world: RetroWorld) {
    if (this.scene !== scene) this.attach(scene, this.roots);
    this.styleNew();
    this.stylizer.sync();
    if (world.sky && world.sky !== this.hidden) { if (this.hidden) this.hidden.visible = true; this.hidden = world.sky; }
    if (this.hidden) this.hidden.visible = false;
    if (world.hemi) {
      U.uRetroSky.value.copy(world.hemi.color).multiplyScalar(world.hemi.intensity * 1.6);
      U.uRetroGround.value.copy(world.hemi.groundColor).multiplyScalar(world.hemi.intensity * 0.8);
    }
    // what the realistic tiers' sky reflection lends the shade at night (their cabin never goes black): a cool floor
    U.uRetroFloor.value.setRGB(0.16, 0.18, 0.25).multiplyScalar(1 - world.daylight);
    // (freeway pass 2: options.nightAmbient and nightFloorFar, 1 unless a page asks; the game's: GAME_RETRO)
    const o = this.options, na = o.nightAmbient ?? 1, nf = o.nightFloorFar ?? 1;
    U.uRetroAmbient.value = o.ambient;
    U.uRetroAmbientFar.value = na + (1 - na) * world.daylight;
    U.uRetroFloorFar.value = nf + (1 - nf) * world.daylight;
    if (world.clouds && world.clouds !== this.clouds) { this.uncut(); this.clouds = world.clouds; this.cut(); }
    if (this.clouds) this.clouds.visible = false;
    if (world.flare) world.flare.visible = false;     // the world shows it again each frame it wants it
    const fog = scene.fog as THREE.Fog | null;
    acesDisplay(fog ? fog.color : (scene.background as THREE.Color) ?? new THREE.Color(0.5, 0.6, 0.7), this.renderer.toneMappingExposure, this.horizon);
    this.sky.update(camera, world, this.horizon);
    // the sun's shadow camera's depth range (the depth map holds 0..1 over it)
    const sc = world.sun?.shadow.camera;
    if (sc) U.uRetroShadowDepth.value = sc.far - sc.near;
    U.uRetroShadowReach.value = this.options.shadowReach;
    // the markings' least size, in the drawing buffer's pixels (CSS pixels times the pixel ratio)
    this.renderer.getDrawingBufferSize(U.uRetroRes.value);
    const pr = this.renderer.getPixelRatio();
    U.uRetroMarks.value.set(this.options.marks[0] * pr, this.options.marks[1] * pr);
    this.pass.mat.uniforms.uLift.value.copy(this.lift); U.uRetroShadowBare.value = this.bare;
    this.pass.render(this.renderer, scene, camera);
    this.pass.mat.uniforms.uLift.value.set(0, 0); U.uRetroShadowBare.value = 0;   // (the second views, renderRect, are as they were)
  }

  // a second camera's view (the game's sky camera) through the same pass, into the square of the screen the caller set
  // with setViewport and setScissor (CSS pixels, as three takes them): the main view's sky, materials and shadows as
  // they are, the markings' least size measured against that square. Called after attach; before render is fine.
  renderRect(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    if (this.scene !== scene) this.attach(scene, this.roots);
    this.styleNew();                                   // a chunk built this frame, before the main view styles it
    const vp = this.renderer.getViewport(this.vp), pr = this.renderer.getPixelRatio(), px = Math.floor(vp.z * pr);
    const res = U.uRetroRes.value, rw = res.x, rh = res.y;
    res.set(px, Math.floor(vp.w * pr));
    U.uRetroMarks.value.set(this.options.marks[0] * pr, this.options.marks[1] * pr);
    this.pass.renderRect(this.renderer, scene, camera, px);
    res.set(rw, rh);
  }
  private vp = new THREE.Vector4();

  detach() {
    if (this.scene) { this.stylizer.unstyle(this.scene); this.scene.remove(this.sky.mesh); }
    const clear = (o: THREE.Object3D) => { delete o.userData.retroEpoch; };
    if (this.scene) for (const c of this.scene.children) clear(c);
    for (const r of this.roots) for (const c of r.children) clear(c);
    if (this.hidden) this.hidden.visible = true;
    this.uncut();
    this.renderer.shadowMap.type = this.shadowType;
    this.stylizer.dispose(); this.sky.dispose(); this.pass.dispose();
    this.scene = null; this.roots = []; this.hidden = null;
  }
}
