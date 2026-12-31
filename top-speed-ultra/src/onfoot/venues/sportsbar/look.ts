// S4: how Stoppage Time is drawn at each graphics mode (PROJECT_OC_SPORTS_BAR.md, "Graphics: Low, HD, Ultra" and
// "### S4"), on the standard Lot 57's P1d set (lot57/look.ts), in the bar's own look:
//   Low    the Retro look at full resolution: toon materials (a lit side, a narrow mid band, a shade side), ink where
//          the depth bends, the sky in flat bands, a limited palette with a 4x4 Bayer dither, through one full-screen
//          pass. It's Lot 57's P1d module (engine/retro.ts, lot57/retro.ts), so the two venues share one Retro look;
//          the game's RS1 module (src/game/render/style.ts) hasn't merged into claude/sports-bar (O15). No relief, no
//          reflections, no grade, no composer.
//   HD     realistic: the surfaces' relief (normal maps from code-made height fields, surfaces.ts), a reflection cube
//          baked from the interior for the wood, the brass and steel, the glass and the polished floor, 8x anisotropy,
//          a rim and fill on the people, and a photographer's grade (vignette, split tone, the golden hour's warmth).
//   Ultra  the maximum: the relief at twice the size, clearcoat on the bar top, the tables and the pool tables' rails,
//          sheen on the booths' vinyl and the pool cloth, 16x anisotropy, a stronger rim (1.2: at 1.6 the room's warm
//          rim after dark washed dark clothes near the camera to a flat grey, S4's night shots), a deeper grade.
//          S4's fourth pass (the art review: by day Ultra matched HD): the floor sealed and polished (a deeper grey at
//          roughness 0.08) and its and the oak's reflections box-projected to the room, so the screens, the glazing and
//          the back bar show in the floor and the bar top where they are; the stools' black vinyl keeps no sheen.
// On every mode: the dance-night lights over the dance spot on game nights (the floor's light down to 60% and three
// coloured pools moving over it; still under reduced motion), and the I-5's light streams (streaks along the road that
// keep their size far off: engine/streets.ts), longest and brightest at Ultra.
// S4's repair (after review): the screens drawn unlit at HD and Ultra (a glossy lit screen caught the TV-wall fill's
// highlight as a white hotspot over the pitch); the wordmark kept lime at night at HD and Ultra (Vega & Vinnie's: a
// warm cream since 2026-11-23) (bloom had blown the
// chalk letters to white); the graphics table's Details row: soft light cones under the pool pendants at HD and Ultra
// and dust turning in them at Ultra (still under reduced motion; neither at Low); the dance pools brighter and wider;
// the dartboards' sisal at HD and Ultra (surfaces.ts).
// The page keeps its PRESET (quality.ts: shadows, the composer, bloom, GTAO, lights, people); this owns the materials'
// upgrades, the grade pass and the dance lights. Nothing here allocates per frame.
import { keyWith } from '../../lot57/retro-key';
import { STEP_HOLD, STEP_HOLD_GLSL, stepHoldMix } from '../../../game/StepHold';
import { packed, packedFilter, packFloats } from '../../../game/env/Environment';
import { STEP_LIFT_HD_GLSL, STEP_LIFT_HD, STEP_GLARE_HD } from '../../../game/CabinStep';
import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { glowify } from '../../engine/mats';
import type { Quality } from '../../engine/mats';
import type { Frame } from '../../engine/frame';
import type { BarMats } from './mats';
import { makeRelief, disposeRelief, makeSisal, type BarRelief } from './surfaces';
import { Toon, RetroPass, STEP_LOOK } from '../../engine/retro';
import { releaseStreakTex, type StreamLook } from '../../engine/streets';
import { uploadAhead } from '../../engine/lot-warmup';
import { UNIT, POOL_TABLES } from './layout';

/** Lot 57's toon materials, honouring the bar's `retroSkip` (a LOD 0 body's hair cap and hair cards, whose hooks don't
 *  fit a toon shader: the plan's O16): a mesh marked so keeps its own material at Low */
export class BarToon extends Toon {
  override one(mesh: THREE.Mesh): boolean {
    if (mesh.userData.retroSkip) return false;
    const was = mesh.material as THREE.Material;
    if (!super.one(mesh)) return false;
    // S4's third pass (the budgets at Low's tv-east, 120 calls of 118): Lot 57's Toon doesn't carry forceSinglePass
    // over, so the thin glass and the door leaves (single-pass at HD and Ultra, mats.ts) were drawn twice each at Low,
    // back faces then front: 4 calls more in the pass for the same picture (flat panes)
    if (!Array.isArray(was) && was.forceSinglePass) (mesh.material as THREE.Material).forceSinglePass = true;
    // Toon.sync follows the colour map only. On re-entry the cached TV
    // material must also stop sampling the disposed broadcast for its glow.
    if (mesh.name === 'bar-screens-tv') {
      const tv = mesh.material as THREE.MeshToonMaterial;
      const screen = was as THREE.MeshStandardMaterial;
      tv.map = screen.map;
      tv.emissiveMap = screen.emissiveMap;
    }
    return true;
  }
}

/** the rim on the people's bodies (the sky's cool edge by day, the room's warm edge after dark) and its gain at this
 *  mode (0 at Low: the plan's rim and fill are HD's and Ultra's; Low keeps the crowd's fill only) */
export const RIM = { value: new THREE.Color(0, 0, 0) };
export const RIM_GAIN = { value: 0 };
/** the fill's gain on every body (1; a test hook turns it off to see whether the fill and rim wash a near body out) */
export const FILL_GAIN = { value: 1 };

/** a person's LOD material with its fill (the room's light where they stand) and the rim, once each. The builder's
 *  material is wrapped, not changed: its own shader edits run first (S3a's fill, moved here from crowd.ts) */
export function withFillRim(mat: THREE.Material, fill: { value: THREE.Color }, rimGain = RIM_GAIN) {
  const ud = mat.userData as { filled?: boolean };
  if (ud.filled) return;
  ud.filled = true;
  const before = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    before.call(mat, sh, r);
    sh.uniforms.uFill = fill; sh.uniforms.uRim = RIM; sh.uniforms.uRimGain = rimGain; sh.uniforms.uFillGain = FILL_GAIN;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uFill;\nuniform vec3 uRim;\nuniform float uRimGain;\nuniform float uFillGain;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uFill * uFillGain;\n'
        + '{ float rimK = 1.0 - clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 ); totalEmissiveRadiance += uRim * uRimGain * ( 0.3 + diffuseColor.rgb ) * rimK * rimK * rimK; }');
  };
  // (a guest's material has their face in it, blocky/guest-faces.ts: its own program, not the plain one's)
  mat.customProgramCacheKey = keyWith(mat, (key) => (key === 'person-lod' ? 'person-lod-fill-rim' : key + '|fill-rim') + (mat.userData.cloth ?? ''));
  mat.needsUpdate = true;
}

/** the streams at a mode: the streak (engine/streets.ts) and the lamps' brightness (over 1 at HD and Ultra, so bloom
 *  catches them after dark; Low has no bloom and its pass tone maps). S4's repair: a far streak no taller than `tall`
 *  times its near size and the lamps dimmer (HD 3.2 and 4.2 to 2.0 and 2.4, Ultra 4.0 and 5.2 to 2.4 and 2.8): grown
 *  ten times over and that bright, the far lamps bloomed into white blobs taller than the guests on the patio */
interface Streams extends StreamLook { head: number; tail: number }
interface Pipe {
  retro: boolean; relief: number; aniso: number; rim: number; grade: number; cube: number; clearcoat: number; sheen: number; floorRough: number;
  streams: Streams; cones: boolean; dust: boolean; sisal: number;
  /** S4's second repair (the art review: Ultra wasn't a clear step over HD): the cones' and dust's strength, the booths'
   *  lacquer (clearcoat on the vinyl), and the reflection cube's strength on every material it lights */
  coneGain: number; dustGain: number; vinylCoat: number; envGain: number;
  /** S4's fourth pass: the floor's and the oak's reflections box-projected to the room (Ultra), and the floor's own
   *  colour and reflection strength: at Ultra the floor is sealed, polished concrete (a deeper grey, less diffuse, its
   *  reflection of the room 1.6 times the others'), so the screens, the glazing and the back bar show in it by day */
  boxProject: boolean; floorColor: number; floorEnv: number;
  /** S4's fifth pass: the outdoor paving's relief (0: none) and the patio teak's clearcoat (Ultra only) */
  patioRelief: number; patioCoat: number;
}
const PIPE: Record<Quality, Pipe> = {
  low: { retro: true, relief: 0, aniso: 4, rim: 0, grade: 0, cube: 0, clearcoat: 0, sheen: 0, floorRough: 0.3, streams: { stretch: 1.1, grow: 22, lift: 0, tall: 1.6, long: 1.6, head: 1.6, tail: 2.0 }, cones: false, dust: false, sisal: 0, coneGain: 0, dustGain: 0, vinylCoat: 0, envGain: 0, boxProject: false, floorColor: 0xb9b4ac, floorEnv: 1, patioRelief: 0, patioCoat: 0 },
  hd: { retro: false, relief: 256, aniso: 8, rim: 1, grade: 1, cube: 128, clearcoat: 0, sheen: 0, floorRough: 0.26, streams: { stretch: 1.3, grow: 26, lift: 0, tall: 1.4, long: 2.0, head: 2.6, tail: 3.0 }, cones: true, dust: false, sisal: 512, coneGain: 0.17, dustGain: 0, vinylCoat: 0, envGain: 1, boxProject: false, floorColor: 0xb9b4ac, floorEnv: 1, patioRelief: 0, patioCoat: 0 },
  ultra: { retro: false, relief: 512, aniso: 16, rim: 1.2, grade: 1.35, cube: 256, clearcoat: 1, sheen: 1, floorRough: 0.08, streams: { stretch: 1.4, grow: 26, lift: 0, tall: 1.4, long: 2.0, head: 3.0, tail: 3.4 }, cones: true, dust: true, sisal: 1024, coneGain: 0.34, dustGain: 1.0, vinylCoat: 0.7, envGain: 1.45, boxProject: true, floorColor: 0x8f8a83, floorEnv: 1.6, patioRelief: 0.45, patioCoat: 0.8 },
};
/** the wordmark's emissive tint after dark (Vega & Vinnie's, 2026-11-23, the art review: S4's lime, kept from the
 *  old brand, made the cream script glow lime): a warm cream, its green and blue held down so tone mapping and bloom
 *  keep the photo's warm cream (white emissive on the letters at 1.68 went to near white under bloom) */
const WORD_CREAM = new THREE.Color(1.0, 0.72, 0.46);

// display space, after the output pass: a soft vignette, a touch of contrast, warm highlights and cool shadows, and
// the golden hour's warmth through the frame (strongest in the light)
const GradeShader = {
  uniforms: { tDiffuse: { value: null as THREE.Texture | null }, uVig: { value: 0.2 }, uSplit: { value: 0.035 }, uAspect: { value: 1 }, uGold: { value: 0 }, uPunch: { value: 0 }, uStep: { value: new THREE.Vector2() } },
  vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse; uniform float uVig, uSplit, uAspect, uGold, uPunch; varying vec2 vUv; uniform vec2 uStep;
${STEP_LIFT_HD_GLSL}
${STEP_HOLD_GLSL}
void main() {
  vec4 c = texture2D( tDiffuse, vUv );
  float l = dot( c.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
  c.rgb *= mix( vec3( 1.0 ), mix( vec3( 1.02, 0.97, 0.9 ), vec3( 1.12, 0.97, 0.78 ), smoothstep( 0.2, 0.8, l ) ), uGold );
  c.rgb += uSplit * ( vec3( 1.0, 0.55, 0.1 ) * smoothstep( 0.45, 1.0, l ) - vec3( 0.2, 0.05, -0.3 ) * ( 1.0 - smoothstep( 0.0, 0.45, l ) ) );
  c.rgb = mix( c.rgb, c.rgb * c.rgb * ( 3.0 - 2.0 * c.rgb ), 0.16 + 0.12 * uPunch );
  { float lm = dot( c.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ); c.rgb = mix( vec3( lm ), c.rgb, 1.0 + 0.08 * uPunch ); }
  vec2 p = ( vUv - 0.5 ) * vec2( uAspect, 1.0 );
  c.rgb *= 1.0 - uVig * smoothstep( 0.35, 1.1, length( p ) * 1.25 );
  if ( uStep.x + uStep.y > 0.0 ) c.rgb = stepLift( c.rgb, uStep );   // (the step out of the car, as in the drive)
  ${stepHoldMix('c.rgb')}
  gl_FragColor = vec4( c.rgb, 1.0 );   // (a car's paint keeps its share of the glow in the alpha: left there, the page behind the canvas shone through it)
}`,
};

// the dance spot's lights: the floor's light down to 60% under the spot, and three coloured pools moving over it.
// One quad, one draw: out = src.rgb + dst.rgb * src.a (src.a the dimming), so it darkens and colours only what lies
// under it on the floor (people stand in front of it in depth). S4's repair: the review saw only a faint smudge, so
// the quad now covers the floor from the standing area to the TV wall, the dimmed area has a firmer edge, and the
// pools are wider, harder-edged and stronger (lime, coral and a violet blue: the identity's colours)
const DanceShader = {
  uniforms: { uT: { value: 0 }, uOn: { value: 0 }, uSize: { value: new THREE.Vector2(1, 1) } },
  vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
uniform float uT, uOn; uniform vec2 uSize; varying vec2 vUv;
// a pool of light r metres across at c (in the quad's 0..1), on the floor in metres so it's round
vec3 pool( vec2 c, vec3 col, float r ) { float d = length( ( vUv - c ) * uSize ); return col * smoothstep( r, r * 0.5, d ); }
void main() {
  float edge = smoothstep( 0.0, 0.07, vUv.x ) * smoothstep( 1.0, 0.93, vUv.x ) * smoothstep( 0.0, 0.05, vUv.y ) * smoothstep( 1.0, 0.95, vUv.y );
  vec3 c = pool( vec2( 0.63 + 0.2 * sin( uT * 0.71 ), 0.47 + 0.22 * cos( uT * 0.53 ) ), vec3( 0.45, 1.0, 0.0 ), 1.1 )
         + pool( vec2( 0.63 + 0.2 * cos( uT * 0.47 + 1.7 ), 0.47 + 0.2 * sin( uT * 0.83 + 0.4 ) ), vec3( 1.0, 0.24, 0.08 ), 1.0 )
         + pool( vec2( 0.63 + 0.18 * sin( uT * 0.61 + 3.1 ), 0.47 + 0.23 * sin( uT * 0.39 + 2.2 ) ), vec3( 0.3, 0.18, 1.0 ), 1.1 );
  float k = uOn * edge;
  gl_FragColor = vec4( c * 0.85 * k, 1.0 - 0.4 * k );
}`,
};

// the graphics table's Details row (S4's repair): a soft additive cone of light under each pool pendant (HD and Ultra),
// brightest by the shade and through the volume's middle, fading at its edges and toward the table; one mesh for both
// tables, one draw. It writes no depth, so the reflection cube's bake and GTAO's normal pass leave it out
const ConeShader = {
  uniforms: { uOn: { value: 0 }, uCol: { value: new THREE.Color(1.0, 0.76, 0.48) } },
  vertexShader: /* glsl */ `
attribute float aH; attribute float aS; varying float vH; varying float vS; varying vec3 vN; varying vec3 vV;
void main() { vH = aH; vS = aS; vec4 mv = modelViewMatrix * vec4( position, 1.0 ); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: /* glsl */ `
uniform float uOn; uniform vec3 uCol; varying float vH; varying float vS; varying vec3 vN; varying vec3 vV;
// (2026-12-09, the owner's iPhone drew the bar black at HD) vH and vS are clamped before use: interpolated across a face
// they can land a hair outside 0..1, and pow() of a negative base is NaN on Apple GPUs (exp2 of log2); one NaN pixel in
// the half-float frame was spread over the whole picture by the bloom's blur and tone mapped to black. The normals'
// lengths are kept off zero for the same reason (renderguard.ts is the net for anything else)
void main() {
  float h = clamp( vH, 0.0, 1.0 ), s = clamp( vS, 0.0, 1.0 );
  float face = clamp( abs( dot( vN, vV ) ) * inversesqrt( max( dot( vN, vN ) * dot( vV, vV ), 1e-8 ) ), 0.0, 1.0 );
  float edge = smoothstep( 0.0, 0.35, s ) * smoothstep( 1.0, 0.65, s );
  float fall = pow( max( 1.0 - h, 0.0 ), 1.4 ) * smoothstep( 0.0, 0.06, h );
  gl_FragColor = vec4( uCol * ( uOn * edge * fall * ( 0.3 + 0.7 * face * face ) ), 1.0 );
}`,
};
// Ultra's dust turning slowly in the cones: one point each, one draw for both tables; their drift and twinkle stop
// under reduced motion (the time stands still)
const DustShader = {
  uniforms: { uT: { value: 0 }, uOn: { value: 0 }, uPx: { value: 720 }, uCol: { value: new THREE.Color(1.0, 0.86, 0.66) } },
  vertexShader: /* glsl */ `
attribute float aSeed; attribute float aH; uniform float uT; uniform float uPx; varying float vA;
void main() {
  vec3 p = position + vec3( sin( uT * 0.21 + aSeed * 37.0 ), 1.3 * sin( uT * 0.13 + aSeed * 91.0 ), cos( uT * 0.17 + aSeed * 53.0 ) ) * 0.05;
  vec4 mv = modelViewMatrix * vec4( p, 1.0 );
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp( uPx * 0.0075 / max( 0.1, -mv.z ), 2.0, 5.0 );
  vA = ( 0.5 + 0.5 * sin( uT * 0.7 + aSeed * 23.0 ) ) * ( 1.0 - aH * 0.75 );
}`,
  fragmentShader: /* glsl */ `
uniform float uOn; uniform vec3 uCol; varying float vA;
void main() { vec2 c = gl_PointCoord - 0.5; float r = dot( c, c ); if ( r > 0.25 ) discard; gl_FragColor = vec4( uCol * ( uOn * vA * ( 1.0 - 4.0 * r ) ), 1.0 ); }`,
};
/** a pool pendant's cone: the shade's lit underside (u +-0.2, v +-0.78 at 2.05 m) down to the table's apron (u +-0.62,
 *  v +-1.12 at 0.95 m); the dust's points inside it */
const CONE_TOP = { y: 2.05, hu: 0.2, hv: 0.78 }, CONE_FOOT = { y: 0.95, hu: 0.62, hv: 1.12 };

const noop = () => {};
/** Low's ink threshold at the bar (Lot 57's pass draws 0.022) */
const BAR_INK = 0.04;
const CUBE_K = [0.55, 0.35, 0.2, 0.9, 1.0, 0.9, 0.7];
/** S4's sixth pass (the art review: at Ultra after dark the polished floor's box-projected reflection of the pool
 *  pendant's lit underside lay as a wide near-white band between the bar and the pool tables, read as a spill): how hard
 *  the floor's brightest reflections are compressed, s / (1 + k s). 1.5 everywhere by day and at HD; at Ultra it rises
 *  to 12 after dark (the brightest reflection then tops out near 0.08 instead of 0.67), and the floor's cube strength
 *  falls from Ultra's 1.6 to 0.8 (with Ultra's gain of 1.45, about HD's floor), so the lamps read as dim warm reflections, not a pool of white light */
const FLOOR_CAP = { value: 1.5 };
const FLOOR_CAP_NIGHT = 12, FLOOR_ENV_NIGHT = 0.8;

// S4's fourth pass (the art review: by day Ultra matched HD): Ultra's reflections are box-projected. The cube is baked at
// one point in the room (bake()); a plain cube lookup treats the room as infinitely far, so the floor and the lacquered
// oak showed a vague wash that slid with the camera. At Ultra the floor's and the oak's reflection ray is run out to the
// room's walls (its box in the frame's axes, the frame's A and B in local metres) and the cube read from the bake point
// toward that hit, so the screens, the glazing and the back bar sit where they are in the polished floor and the bar
// top. A few lines in two materials' shaders; no pass, no extra draw.
const BOX = {
  uBoxA: { value: new THREE.Vector2(1, 0) }, uBoxB: { value: new THREE.Vector2(0, 1) },
  uBoxMin: { value: new THREE.Vector3(-1, -1, -1) }, uBoxMax: { value: new THREE.Vector3(1, 1, 1) }, uCubePos: { value: new THREE.Vector3() },
};
/** the box projection and (floor only) the soft cap on direct highlights, chained after a material's own hook */
function boxHook(mt: THREE.MeshStandardMaterial, key: string, capSpec: boolean) {
  const before = mt.onBeforeCompile;
  mt.onBeforeCompile = (sh, r) => {
    before.call(mt, sh, r);
    Object.assign(sh.uniforms, BOX);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBoxWorld;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvBoxWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBoxWorld;\nuniform vec2 uBoxA; uniform vec2 uBoxB; uniform vec3 uBoxMin; uniform vec3 uBoxMax; uniform vec3 uCubePos;')
      .replace('reflectVec = inverseTransformDirection( reflectVec, viewMatrix );', `reflectVec = inverseTransformDirection( reflectVec, viewMatrix );
  #ifdef BOX_PROJECT
  { vec3 bp = vec3( dot( vBoxWorld.xz, uBoxA ), vBoxWorld.y, dot( vBoxWorld.xz, uBoxB ) );
    vec3 bd = vec3( dot( reflectVec.xz, uBoxA ), reflectVec.y, dot( reflectVec.xz, uBoxB ) );
    vec3 t1 = ( uBoxMax - bp ) / bd, t2 = ( uBoxMin - bp ) / bd, tf = max( t1, t2 );
    float bt = max( 0.0, min( min( tf.x, tf.y ), tf.z ) );
    reflectVec = normalize( vBoxWorld + reflectVec * bt - uCubePos ); }
  #endif`);
    // the floor: the real lights' direct highlight compressed (0.5 s / (1 + 40 s), at most about 0.012: at 0.08 a black test floor
    // still showed the spot at 71 of 255), so the room's cool
    // fill light and the pool pendants no longer burn a hard white spot into the empty floor at HD and Ultra (the art
    // review's phone pool frames; at Ultra's polish the spot was sharper still); the reflections of the room
    // (indirect, the cube) keep their dim range, so the floor still reads polished, and only their brightest part (the
    // downlights' and lamps' own reflections, s / (1 + 1.5 s)) is held down, so those don't pool as white ovals either
    if (capSpec) {
      sh.uniforms.uFloorCap = FLOOR_CAP;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFloorCap;')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= 0.5 / ( vec3( 1.0 ) + 40.0 * reflectedLight.directSpecular );\nreflectedLight.indirectSpecular /= ( vec3( 1.0 ) + uFloorCap * reflectedLight.indirectSpecular );');
    }
  };
  mt.customProgramCacheKey = () => key;
  mt.needsUpdate = true;
}

/** S4's fifth pass (the art review: by day Ultra's patio and front walk matched HD's): at Ultra the outdoor paving's
 *  slabs (the concrete map's joints, 4 a tile) each take their own tone, a few percent lighter or darker, and their
 *  edges darken toward the joints, so the paving reads as laid slabs in the sun; HD keeps the even paving. (S4's sixth
 *  pass, the art review: the tones were too close to HD's to see at noon: each slab now 0.8 to 1.14, the joints' edge
 *  0.7, was 0.86 to 1.08 and 0.8.) A few lines
 *  in the one material's shader, behind a define; no texture, no draw */
function paverHook(mt: THREE.MeshStandardMaterial) {
  const before = mt.onBeforeCompile;
  mt.onBeforeCompile = (sh, r) => {
    before.call(mt, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  #if defined( PAVER_VAR ) && defined( USE_MAP )
  { vec2 sq = vMapUv * 4.0, sl = floor( sq ), fe = sq - sl;
    float h = fract( sin( dot( sl, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
    float edge = min( min( fe.x, 1.0 - fe.x ), min( fe.y, 1.0 - fe.y ) );
    diffuseColor.rgb *= ( 0.8 + 0.34 * h ) * mix( 0.7, 1.0, smoothstep( 0.0, 0.07, edge ) ); }
  #endif`);
  };
  mt.customProgramCacheKey = () => 'bar-concrete-paver';
  mt.needsUpdate = true;
}

export class BarLook {
  quality: Quality = 'low';
  readonly grade: ShaderPass;
  readonly dance: THREE.Mesh;
  private relief: BarRelief | null = null;
  private reliefSize = 0;
  private cubeRT: THREE.WebGLCubeRenderTarget | null = null;
  private filtered: THREE.WebGLRenderTarget | null = null;
  private releaseCube() {
    this.applyCube(false);
    this.filtered?.dispose(); this.filtered = null;
    this.cubeRT?.dispose(); this.cubeRT = null; this.cubeCam = null;
  }
  private syncScreen() {
    const sc = this.mats.screen, sh = this.screenHi;
    if (sh.map !== sc.map) { sh.map = sc.map; sh.needsUpdate = true; }
  }
  private cubeCam: THREE.CubeCamera | null = null;
  private bakedNight = -1;
  /** the HD and Ultra versions of the oak, the vinyl and the pool cloth (physical: clearcoat and sheen at Ultra) */
  private hi: { oak: THREE.MeshPhysicalMaterial; patioOak: THREE.MeshPhysicalMaterial; vinyl: THREE.MeshPhysicalMaterial; cloth: THREE.MeshPhysicalMaterial };
  private swaps: { mesh: THREE.Mesh; low: THREE.Material; hi: THREE.Material }[] = [];
  private danceT = 0;
  danceOn = 0;
  /** the golden hour's warmth this frame (0 none .. 1 the sun a few degrees up) */
  gold = 0;
  bakes = 0; lastBakeMs = 0;
  /** Low's Retro look: the toon materials (made once a material, kept) and the full-screen pass (made on entering Low) */
  readonly toon: BarToon;
  private retro: RetroPass | null = null;
  private readonly bufSize = new THREE.Vector2();
  /** HD's and Ultra's screens: unlit (the picture alone), so no real light leaves a highlight on the glass */
  readonly screenHi: THREE.MeshBasicMaterial;
  /** the Details row: the pendants' cones (HD, Ultra) and the dust in them (Ultra) */
  readonly cones: THREE.Mesh;
  readonly dust: THREE.Points;
  private dustT = 0;
  private sisal: THREE.Texture | null = null;
  private sisalSize = 0;
  private night = 0;
  private open = false;

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private mats: BarMats, F: Frame) {
    this.grade = new ShaderPass(GradeShader); Object.assign(this.grade.uniforms, STEP_HOLD.uniforms);
    this.grade.enabled = false;
    this.toon = new BarToon(renderer);
    // the HD and Ultra materials: physical versions of the low ones, sharing their maps; each keeps the baked night
    // light (glowify). The pool cloth's rails are lacquered oak in the same mesh: its clearcoat is masked to the
    // vertex colours that read as wood (warm), its sheen to the rest (the cloth), so the table stays one draw.
    // S4's sixth pass (the art review: at Ultra the black pockets turned pale grey discs and the dark legs chalky lilac
    // by day, navy at night): the legs (0x3b2616) and the pockets (0x070707) are too dark to pass the warm test, so they
    // took the cloth's full sheen; the sheen is now kept to colours that are blue over red, as the felt and the cushions
    // are (the fourth pass's fix for the stools' vinyl, carried over), so the pockets and legs get none
    const phys = (src: THREE.MeshStandardMaterial, o: THREE.MeshPhysicalMaterialParameters) => glowify(new THREE.MeshPhysicalMaterial({ vertexColors: true, map: src.map, color: src.color, roughness: src.roughness, metalness: src.metalness, ...o }));
    this.hi = {
      oak: phys(mats.oak, { clearcoatRoughness: 0.14 }),
      patioOak: phys(mats.oak, { roughness: 0.62 }),
      vinyl: phys(mats.vinyl, { sheenColor: new THREE.Color(1.0, 0.8, 0.7), sheenRoughness: 0.32, clearcoatRoughness: 0.22 }),
      // (S4's sixth pass, the art review: the sheen at (0.62, 0.55, 1.0) washed the felt to a pale lilac from the window
      // side; now about a quarter of that, in the felt's own hue, so the cloth keeps its depth and shows a soft velvet edge)
      cloth: phys(mats.cloth, { sheenColor: new THREE.Color(0.1, 0.075, 0.26), sheenRoughness: 0.7, clearcoatRoughness: 0.18 }),
    };
    const cloth = this.hi.cloth, glowHook = cloth.onBeforeCompile;
    cloth.onBeforeCompile = (sh, r) => {
      glowHook.call(cloth, sh, r);
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
  { float woodK = smoothstep( 0.03, 0.12, vColor.r - vColor.b );
  #ifdef USE_CLEARCOAT
    material.clearcoat *= woodK;
  #endif
  #ifdef USE_SHEEN
    material.sheenColor *= ( 1.0 - woodK ) * smoothstep( 0.02, 0.15, diffuseColor.b - diffuseColor.r );
  #endif
  }`);
    };
    cloth.customProgramCacheKey = () => 'bar-pool-cloth';
    // S4's fourth pass (the art review: Ultra's sheen turned the black stool tops pale beige-grey): the vinyl batch holds
    // the booths' coral and the stools' near-black in one material, so the sheen (a pale warm velvet lobe added over the
    // base colour) is scaled by the base colour's brightness: full on the coral, nearly none on the black stools, which
    // keep their clearcoat's dark gloss
    const vinyl = this.hi.vinyl, vinylHook = vinyl.onBeforeCompile;
    vinyl.onBeforeCompile = (sh, r) => {
      vinylHook.call(vinyl, sh, r);
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
  #ifdef USE_SHEEN
    material.sheenColor *= smoothstep( 0.03, 0.3, max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) ) );
  #endif`);
    };
    vinyl.customProgramCacheKey = () => 'bar-vinyl-sheen';
    boxHook(mats.floor, 'bar-floor-box', true);
    boxHook(this.hi.oak, 'bar-oak-box', false);
    paverHook(mats.concrete);
    // the dance spot: frame (24.15, 6.85), 2.7 m x 3.6 m (objects.ts); S4's repair: the dimmed floor covers the standing
    // area (4.1 m x 4.8 m since the bar moved to the west end, 2026-12-08: the standing floor in front of the bar's
    // stools), so its edge shows on open floor, and the pools move over the spot
    const [u0, u1, v0, v1] = [21.3, 25.4, 4.0, 8.8];
    const P = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => F.fromFrame(u, v));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P.flatMap(([x, z]) => [x, UNIT.floor + 0.012, z]), 3));     // on the 0.15 m slab
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    // wound to face up whichever way the frame turns (the frame can mirror three.js's x and z)
    const up = (P[1][0] - P[0][0]) * (P[3][1] - P[0][1]) - (P[1][1] - P[0][1]) * (P[3][0] - P[0][0]);
    g.setIndex(up < 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
    g.computeBoundingSphere();
    const du0 = THREE.UniformsUtils.clone(DanceShader.uniforms); (du0.uSize.value as THREE.Vector2).set(u1 - u0, v1 - v0);
    const dm = new THREE.ShaderMaterial({ ...DanceShader, uniforms: du0, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, toneMapped: false });
    this.dance = new THREE.Mesh(g, dm); this.dance.name = 'dance-lights'; this.dance.renderOrder = 4; this.dance.visible = false;
    this.dance.userData.group = 'venue';
    scene.add(this.dance);
    // the screens at HD and Ultra: the broadcast picture unlit (the page's mats.screen stays the one Low draws and the
    // one life.ts gives each new picture; update() follows its map and brightness)
    this.screenHi = new THREE.MeshBasicMaterial({ map: mats.screen.map, color: 0xffffff });
    this.screenHi.name = 'screen-hd';
    // the pendants' cones: four sides a table (no top or bottom), each face with its own vertices (its normal, its
    // height down the cone and its place across the face for the soft edges)
    const cp: number[] = [], cn: number[] = [], ch: number[] = [], cs: number[] = [];
    const corner = (cu: number, cv: number, top: boolean, su: number, sv: number): [number, number, number] => {
      const c = top ? CONE_TOP : CONE_FOOT, [x, z] = F.fromFrame(cu + su * c.hu, cv + sv * c.hv); return [x, c.y, z];
    };
    const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpN = new THREE.Vector3();
    for (const [cu, cv] of POOL_TABLES) {
      const ring: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      for (let f = 0; f < 4; f++) {
        const [a, b] = [ring[f], ring[(f + 1) % 4]];
        const t0 = corner(cu, cv, true, a[0], a[1]), t1 = corner(cu, cv, true, b[0], b[1]), b0 = corner(cu, cv, false, a[0], a[1]), b1 = corner(cu, cv, false, b[0], b[1]);
        tmpA.set(t1[0] - t0[0], t1[1] - t0[1], t1[2] - t0[2]); tmpB.set(b0[0] - t0[0], b0[1] - t0[1], b0[2] - t0[2]);
        tmpN.crossVectors(tmpA, tmpB).normalize();
        for (const [v, h, sx] of [[t0, 0, 0], [b0, 1, 0], [b1, 1, 1], [t0, 0, 0], [b1, 1, 1], [t1, 0, 1]] as [[number, number, number], number, number][]) {
          cp.push(...v); cn.push(tmpN.x, tmpN.y, tmpN.z); ch.push(h); cs.push(sx);
        }
      }
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); cg.setAttribute('normal', new THREE.Float32BufferAttribute(cn, 3));
    cg.setAttribute('aH', new THREE.Float32BufferAttribute(ch, 1)); cg.setAttribute('aS', new THREE.Float32BufferAttribute(cs, 1));
    cg.computeBoundingSphere();
    const coneMat = new THREE.ShaderMaterial({ ...ConeShader, uniforms: THREE.UniformsUtils.clone(ConeShader.uniforms), transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false });
    this.cones = new THREE.Mesh(cg, coneMat); this.cones.name = 'pendant-cones'; this.cones.renderOrder = 5; this.cones.visible = false;
    this.cones.userData.group = 'venue'; this.cones.castShadow = false; this.cones.receiveShadow = false;
    scene.add(this.cones);
    // the dust: 160 motes a cone, spread through its volume (more near the shade), fixed by a seed
    const dp: number[] = [], ds: number[] = [], dh: number[] = [];
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    for (const [cu, cv] of POOL_TABLES) for (let i = 0; i < 160; i++) {
      const h = Math.pow(rnd(), 1.3) * 0.92, hu = CONE_TOP.hu + (CONE_FOOT.hu - CONE_TOP.hu) * h, hv = CONE_TOP.hv + (CONE_FOOT.hv - CONE_TOP.hv) * h;
      const [x, z] = F.fromFrame(cu + (rnd() * 2 - 1) * hu * 0.85, cv + (rnd() * 2 - 1) * hv * 0.85);
      dp.push(x, CONE_TOP.y + (CONE_FOOT.y - CONE_TOP.y) * h, z); ds.push(rnd()); dh.push(h);
    }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3)); dg.setAttribute('aSeed', new THREE.Float32BufferAttribute(ds, 1)); dg.setAttribute('aH', new THREE.Float32BufferAttribute(dh, 1));
    dg.computeBoundingSphere();
    const dustMat = new THREE.ShaderMaterial({ ...DustShader, uniforms: THREE.UniformsUtils.clone(DustShader.uniforms), transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, toneMapped: false });
    this.dust = new THREE.Points(dg, dustMat); this.dust.name = 'pendant-dust'; this.dust.renderOrder = 6; this.dust.visible = false;
    this.dust.userData.group = 'venue';
    scene.add(this.dust);
  }

  /** the meshes whose material the mode swaps: the oak batches, the booths and the pool tables (by name) */
  bind(meshes: THREE.Mesh[]) {
    const pick = (name: string, hi: THREE.Material) => { for (const m of meshes) if (m.name === name || (name === 'pool-table' && /^pool-\d-table$/.test(m.name))) this.swaps.push({ mesh: m, low: m.material as THREE.Material, hi }); };
    pick('bar-oak', this.hi.oak); pick('patio-wood', this.hi.patioOak); pick('bar-vinyl', this.hi.vinyl); pick('pool-table', this.hi.cloth);
    pick('bar-screens', this.screenHi); pick('bar-screens-tv', this.screenHi);
  }

  /** a mode's relief and sisal maps, made once a size (setQuality does it; main.ts asks first, to paint them in turns) */
  relieve(q: Quality) {
    const P = PIPE[q];
    if (P.relief && P.relief !== this.reliefSize) { disposeRelief(this.relief); this.relief = makeRelief(P.relief); this.reliefSize = P.relief; }
    if (P.sisal && P.sisal !== this.sisalSize) { this.sisal?.dispose(); this.sisal = makeSisal(P.sisal); this.sisalSize = P.sisal; }
  }

  /** a change of mode: the materials, the relief, anisotropy, the rim, the grade (the composer is the page's) */
  setQuality(q: Quality) {
    this.quality = q;
    if (this.disposed) return;
    const P = PIPE[q], hiOn = q !== 'low';
    // leaving Low: the originals back on every styled mesh first (before the mode's own swaps)
    if (!P.retro) { this.toon.unstyle(); this.retro?.dispose(); this.retro = null; }
    for (const s of this.swaps) s.mesh.material = hiOn ? s.hi : s.low;
    // the relief at the mode's size (made once a size; Low none)
    this.relieve(q);
    if (!P.relief && this.relief) { disposeRelief(this.relief); this.relief = null; this.reliefSize = 0; }
    const R = this.relief, m = this.mats, h = this.hi;
    const setN = (mt: THREE.MeshStandardMaterial, t: THREE.Texture | null, s: number) => { if ((mt.normalMap === null) !== (t === null)) mt.needsUpdate = true; mt.normalMap = t; mt.normalScale.set(s, s); };
    setN(h.oak, R?.oak ?? null, 0.5); setN(h.patioOak, R?.oak ?? null, 0.7); setN(h.vinyl, R?.vinyl ?? null, 0.9); setN(h.cloth, R?.cloth ?? null, 0.6);
    setN(m.floor, R?.floor ?? null, 0.12); setN(m.steel, R?.metal ?? null, 0.25);        // (the floor 0.35 to 0.12: S4's second repair)
    // S4's fifth pass (the art review: by day Ultra's patio matched HD's): at Ultra the outdoor paving takes the
    // aggregate relief, so the sun rakes across it, and the patio's teak is sealed (a clearcoat), so its table tops and
    // benches catch the sun; HD keeps the plain paving and the matte teak. Two material settings, no draw
    setN(m.concrete, P.patioRelief ? R?.floor ?? null : null, P.patioRelief);
    h.patioOak.clearcoat = P.patioCoat; h.patioOak.clearcoatRoughness = 0.24;
    h.oak.clearcoat = P.clearcoat; h.cloth.clearcoat = P.clearcoat * 0.9;
    h.vinyl.sheen = P.sheen; h.cloth.sheen = P.sheen; h.vinyl.clearcoat = P.vinylCoat;
    m.floor.roughness = P.floorRough; m.floor.color.setHex(P.floorColor); this.floorLight();
    { const has = 'PAVER_VAR' in m.concrete.defines!;
      if (P.patioRelief && !has) { m.concrete.defines!.PAVER_VAR = ''; m.concrete.needsUpdate = true; }
      if (!P.patioRelief && has) { delete m.concrete.defines!.PAVER_VAR; m.concrete.needsUpdate = true; } }
    for (const mt of [m.floor, h.oak] as THREE.MeshStandardMaterial[]) {
      const has = 'BOX_PROJECT' in mt.defines!;
      if (P.boxProject && !has) { mt.defines!.BOX_PROJECT = ''; mt.needsUpdate = true; }
      if (!P.boxProject && has) { delete mt.defines!.BOX_PROJECT; mt.needsUpdate = true; }
    }
    // the dartboards' sisal (the signs' atlas carries the boards; their relief map is flat everywhere else)
    if (!P.sisal && this.sisal) { this.sisal.dispose(); this.sisal = null; this.sisalSize = 0; }
    setN(m.signs, this.sisal, 1);
    // the streams' lamps at this mode (their streak is engine/streets.ts's, read by the page through streamLook)
    m.streamHead.color.setRGB(1.0, 0.95, 0.84).multiplyScalar(P.streams.head);
    m.streamTail.color.setRGB(1.0, 0.19, 0.12).multiplyScalar(P.streams.tail);
    this.signs();
    // anisotropy on the bar's own textures (the game's are set by configureTextures)
    const max = this.renderer.capabilities.getMaxAnisotropy(), an = Math.max(1, Math.min(P.aniso, max));
    for (const mt of [m.floor, m.oak, m.concrete, m.asphalt, m.tilt, m.walls, m.facade, m.landuse, h.oak, h.patioOak, m.signs, m.signsLit, m.screen, m.wordmark]) {
      for (const t of [mt.map, mt.normalMap]) if (t && t.anisotropy !== an) { t.anisotropy = an; t.needsUpdate = true; }
    }
    RIM_GAIN.value = P.rim;
    this.grade.enabled = P.grade > 0;
    this.grade.uniforms.uPunch.value = Math.max(0, P.grade - 1) / 0.35;
    this.grade.uniforms.uVig.value = 0.18 + 0.06 * (P.grade - 1);
    // the reflection cube: HD and Ultra only (Low's materials take the sky's environment, as before)
    if (!P.cube) this.releaseCube();
    // The broadcast texture changes before the six cube views are rendered.
    this.syncScreen();
    // entering Low: the toon materials on everything drawn so far, and the pass at the drawing buffer's size
    if (P.retro) {
      if (!this.retro) {
        this.retro = new RetroPass(this.renderer); this.renderer.getDrawingBufferSize(this.bufSize); this.retro.setSize(this.bufSize.x, this.bufSize.y);
        // S4's second repair (the art review: black ink specks along the guests' edges at Low): the bar's ink threshold
        // 0.022 to 0.04 of the depth's relative second difference, so a garment's shell a few millimetres over the body
        // no longer inks in specks while silhouettes and the room's edges still do. Lot 57's pass is used as it is
        // (lot57/retro.ts isn't the bar's to edit); its uniform is set on the bar's own instance
        // (guarded: a rename in Lot 57's RetroPass leaves Lot 57's own threshold rather than crashing Low)
        const ink = (this.retro as unknown as { mat?: THREE.ShaderMaterial }).mat?.uniforms?.uInk; if (ink) ink.value = BAR_INK;
      }
      this.toon.style(this.scene);
    }
  }
  /** Low draws through the Retro pass (the page's render() asks) */
  get retroOn() { return this.retro !== null; }
  /** Low, while parked: the Retro pass's program ahead of the first walking frame (RetroPass.warm) */
  warmRetro() { this.retro?.warm(); }
  /** Low: put the look on what has just been built, before anything compiles or draws it (catchUp dresses it after its first
   *  frame: the toon program then linked inside the second, 100 ms at Vega & Vinnie's on the suite's software GPU) */
  wear(o: THREE.Object3D) { if (this.retro) this.toon.style(o); }
  /** how the I-5's streams are drawn at this mode (engine/streets.ts's update) */
  get streamLook(): StreamLook { return PIPE[this.quality].streams; }
  /** the wordmark after dark: a warm cream at every mode (Low a little brighter: its pass flattens light), so the
   *  letters stay cream under tone mapping and bloom spreads a warm halo, as in the owner's front photo */
  private signs() {
    const w = this.mats.wordmark;
    w.emissive.setRGB(1, 0.86, 0.7).lerp(WORD_CREAM, Math.min(1, this.night * 1.4));
    w.emissiveIntensity = 0.08 + this.night * (this.quality === 'low' ? 1.2 : 0.85);
  }
  /** the drawing buffer changed size (a resize or a new pixel ratio) */
  resize() { if (this.retro) { this.renderer.getDrawingBufferSize(this.bufSize); this.retro.setSize(this.bufSize.x, this.bufSize.y); } }
  /** Low's frame: the toon materials follow the originals (the night lights, the neon, opacities), the scene into the
   *  pass's target, then the one full-screen draw (tone map, ink, sky bands, palette, dither) */
  renderRetro(camera: THREE.PerspectiveCamera, car: THREE.Object3D) {
    this.toon.sync();
    this.retro!.gold = this.gold;
    this.retro!.render(this.scene, camera, car);
  }
  /** after Low's frame: anything that frame drew without the look yet (a body, a held item, a parked car rebuilt) is
   *  styled from the next frame, found in the renderer's own list of what it drew (no scene walk) */
  catchUp() { if (this.retro) this.toon.catchUp(this.renderer.renderLists.get(this.scene, 0), noop); }

  /** the room's box for Ultra's box-projected reflections: the inner ring's extent in the frame (u, v), the floor to the
   *  ceiling, and the cube's bake point (main.ts calls it once) */
  roomBox(F: Frame, ring: [number, number][], floorY: number, ceilY: number, at: THREE.Vector3) {
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [u, v] of ring) { u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    BOX.uBoxA.value.set(F.A[0], F.A[1]); BOX.uBoxB.value.set(F.B[0], F.B[1]);
    BOX.uBoxMin.value.set(u0, floorY, v0); BOX.uBoxMax.value.set(u1, ceilY, v1); BOX.uCubePos.value.copy(at);
  }
  /** (2026-12-20) while parked outside, before the first walking frame: the cube filter's own program, compiled ahead
   *  against a 1x1 target (it draws to a target, so linear and no tone map, as in bake()). Nothing is allocated for
   *  the cube itself; the next bake() uses this filter and releases it. */
  private pmrem: THREE.PMREMGenerator | null = null;
  private newFilter() { const pm = new THREE.PMREMGenerator(this.renderer); return packFloats(this.renderer) ? packedFilter(pm) : pm; }   // (the room's reflection in half the memory, as the drive's: 2026-12-28)
  warmBake() {
    if (!PIPE[this.quality].cube || this.disposed || this.pmrem) return;
    const r = this.renderer, prev = r.getRenderTarget(), pixel = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
    try { r.setRenderTarget(pixel); this.pmrem = this.newFilter(); this.pmrem.compileCubemapShader(); }
    finally { r.setRenderTarget(prev); pixel.dispose(); }
  }
  /** (2026-12-20) while parked outside: the room-cube variant of the seven cube-lit materials' programs. Until the
   *  first bake lands they draw with the sky's filtered map, and a program is keyed on its filtered map's height
   *  (the texel size is a define). Ultra's 256 cube filters to the sky's height, so one program served both; HD's 128
   *  does not, and the frame the staged bake landed on linked seven programs: 460 ms of a 515 ms frame at HD 375 on
   *  the suite's software GPU. A stand-in texture with the filtered cube's layout (PMREMGenerator's, r160) gives the
   *  key; nothing is uploaded or drawn. The programs stay in each material's own list until the bake asks for them. */
  warmCube() {
    const P = PIPE[this.quality];
    if (!P.cube || this.disposed || this.filtered) return;
    const mats = this.cubeMats(), set = new Set<THREE.Material>(mats), root = new THREE.Object3D();
    this.scene.traverse((o) => {
      const mt = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (mt && (Array.isArray(mt) ? mt.some((x) => set.has(x)) : set.has(mt))) root.children.push(o);   // (listed, not re-parented)
    });
    if (!root.children.length) return;
    const size = 2 ** Math.floor(Math.log2(P.cube)), like = new THREE.Texture();
    like.mapping = THREE.CubeUVReflectionMapping; like.image = { width: 3 * Math.max(size, 112), height: 4 * size };
    const r = this.renderer, prev = r.getRenderTarget(), pixel = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }), was = mats.map((mt) => mt.envMap);
    try { for (const mt of mats) mt.envMap = like; r.setRenderTarget(pixel); r.compile(root, new THREE.PerspectiveCamera(), this.scene); }
    finally { mats.forEach((mt, i) => { mt.envMap = was[i]; }); r.setRenderTarget(prev); pixel.dispose(); root.children.length = 0; like.dispose(); }
  }
  /** the reflection cube, baked from the interior at the room's centre (people, cards, items and overlays left out,
   *  the maps not updating), once at load and again only when the night has moved by a third since the last bake (a
   *  set clock or the live clock's hours): six renders of the scene */
  bake(at: THREE.Vector3, night: number, force = false) {
    const P = PIPE[this.quality];
    if (!P.cube || this.disposed) return false;
    if (!force && this.staging && Math.abs(night - this.staging.night) < 0.33) return false;   // (already on its way, in stages)
    if (!force && !this.staging && this.cubeRT && this.cubeRT.width === P.cube && Math.abs(night - this.bakedNight) < 0.33) { this.applyCube(true); return false; }
    const t0 = performance.now();
    this.staging = null;                                  // (a full bake replaces one in stages)
    this.cubeTarget(P.cube);
    for (let face = 0; face < 6; face++) this.bakeFace(at, face);
    this.bakeFilter(night);
    this.lastBakeMs = performance.now() - t0;
    return true;
  }
  // (2026-12-20) The first bake after stepping out of the car, in stages. All at once it was 179 ms of the first
  // walking frame at Ultra 375 on the suite's software GPU (tests/_park-trace.mjs): six views from the middle of the
  // room draw the whole interior, so every interior map and vertex buffer was uploaded on that frame although the
  // camera was outside, looking down at the asphalt. Now one cube face a frame, from the second frame, then the filter:
  // seven frames in all. Until it lands the room's surfaces keep the sky's reflection they were compiled with (the
  // same program: both are filtered cube maps of one size), which the step out of the car never shows.
  private staging: { at: THREE.Vector3; night: number; face: number } | null = null;
  /** start the staged bake; bakeStep() then runs it, one stage a frame */
  bakeStaged(at: THREE.Vector3, night: number) {
    if (!PIPE[this.quality].cube || this.disposed) return;
    this.staging = { at: at.clone(), night, face: 0 };
  }
  /** (the running clock) the room's reflections after the hour: a new bake each fifth of the way to dark, a face a frame, its
   *  filter's programs kept so the next one compiles nothing */
  follow(at: THREE.Vector3, night: number) {
    if (this.staging || !this.filtered || Math.abs(night - this.bakedNight) < 0.2) return;
    this.following = true; this.bakeStaged(at, night);
  }
  private following = false;
  /** before the frame is drawn: the next stage, if a staged bake is under way (true while one is) */
  bakeStep() {
    const st = this.staging, P = PIPE[this.quality];
    if (!st) return false;
    if (!P.cube || this.disposed) { this.staging = null; return false; }
    const t0 = performance.now();
    if (st.face === 0) { this.cubeTarget(P.cube); this.lastBakeMs = 0; }
    if (st.face < 6) this.bakeFace(st.at, st.face++);
    else { this.staging = null; this.bakeFilter(st.night); }
    this.lastBakeMs += performance.now() - t0;
    return true;
  }
  private cubeTarget(size: number) {
    if (this.cubeRT && this.cubeRT.width === size) return;
    this.releaseCube();
    this.cubeRT = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.cubeRT.texture.name = 'interior-cube'; if (packFloats(this.renderer)) packed(this.cubeRT.texture);
    this.cubeCam = new THREE.CubeCamera(0.1, 80, this.cubeRT);
  }
  /** one view of the six, as CubeCamera.update() draws it (r160): mipmaps are made once, after the last face */
  private bakeFace(at: THREE.Vector3, face: number) {
    const r = this.renderer, cam = this.cubeCam!, rt = this.cubeRT!;
    // leave out what moves or overlays: skinned bodies, instanced meshes that move (cards, blobs, items, dots) and
    // anything that writes no depth (glass, light pools, the dance lights)
    const hidden: THREE.Object3D[] = [];
    this.scene.traverseVisible((o) => {
      const m = o as THREE.Mesh;
      if ((o as THREE.Points).isPoints) { hidden.push(o); return; }        // Ultra's dust (and any points)
      if (!m.isMesh) return;
      const mt = m.material as THREE.Material;
      if ((m as THREE.SkinnedMesh).isSkinnedMesh || ((m as THREE.InstancedMesh).isInstancedMesh && !m.frustumCulled) || (!Array.isArray(mt) && !mt.depthWrite)) hidden.push(m);
    });
    for (const o of hidden) o.visible = false;
    const cubeMats = this.cubeMats(), was = cubeMats.map((mt) => mt.envMap);
    for (const mt of cubeMats) mt.envMap = null;
    const sm = r.shadowMap.needsUpdate, xr = r.xr.enabled, mips = rt.texture.generateMipmaps;
    const prev = r.getRenderTarget(), prevFace = r.getActiveCubeFace(), prevMip = r.getActiveMipmapLevel();
    r.shadowMap.needsUpdate = false; r.xr.enabled = false;
    cam.position.copy(at); cam.updateMatrixWorld();
    if (cam.coordinateSystem !== r.coordinateSystem) { cam.coordinateSystem = r.coordinateSystem; cam.updateCoordinateSystem(); }
    rt.texture.generateMipmaps = mips && face === 5;
    if (this.staging) uploadAhead(r, this.scene, cam.children[face] as THREE.PerspectiveCamera);   // (a staged face: its maps before its draws, lot-warmup.ts)
    r.setRenderTarget(rt, face, cam.activeMipmapLevel);
    r.render(this.scene, cam.children[face] as THREE.PerspectiveCamera);
    rt.texture.generateMipmaps = mips;
    if (face === 5) rt.texture.needsPMREMUpdate = true;
    r.setRenderTarget(prev, prevFace, prevMip);
    r.xr.enabled = xr; r.shadowMap.needsUpdate = sm;
    cubeMats.forEach((mt, i) => { mt.envMap = was[i]; });
    for (const o of hidden) o.visible = true;
  }
  private bakeFilter(night: number) {
    // r160 caches filtered render-target cubemaps without listening for
    // disposal of the source. Own the filtered target so switching presets
    // reclaims both allocations. CubeUV bypasses the implicit filter.
    this.filtered?.dispose();
    const filter = this.pmrem ?? this.newFilter();
    this.pmrem = null;
    try { this.filtered = filter.fromCubemap(this.cubeRT!.texture); }
    finally {
      const scratch = (filter as unknown as { _pingPongRenderTarget?: THREE.WebGLRenderTarget | null })._pingPongRenderTarget;
      if (this.following && scratch) { scratch.dispose(); this.pmrem = filter; } else filter.dispose();
    }
    this.bakedNight = night; this.bakes++;
    this.applyCube(true);
  }
  /** the cube's strength on each of cubeMats(), in order (oak, vinyl, cloth, steel, glass, door leaves, floor), x the
   *  mode's envGain */
  private cubeMats() { const m = this.mats, h = this.hi; return [h.oak, h.vinyl, h.cloth, m.steel, m.glass, m.doorLeaf, m.floor] as THREE.MeshStandardMaterial[]; }
  private applyCube(on: boolean) {
    const tex = on && this.filtered ? this.filtered.texture : null;
    const g = PIPE[this.quality].envGain;
    this.cubeMats().forEach((mt, i) => { if ((mt.envMap === null) !== (tex === null)) mt.needsUpdate = true; mt.envMap = tex; if (tex) mt.envMapIntensity = CUBE_K[i] * g * (i === 6 ? this.floorEnv() : 1); });
  }
  /** (S4's sixth pass) the floor's night: 0 by day .. 1 after dark, at Ultra only (HD's and Low's floor never pooled) */
  private floorNight() { if (this.quality !== 'ultra') return 0; const t = Math.min(1, Math.max(0, (this.night - 0.35) / 0.4)); return t * t * (3 - 2 * t); }
  private floorEnv() { const P = PIPE[this.quality], k = this.floorNight(); return P.floorEnv + (Math.min(P.floorEnv, FLOOR_ENV_NIGHT) - P.floorEnv) * k; }
  /** the floor's highlight compression and cube strength at this mode and hour (setNight and setQuality) */
  private floorLight() {
    FLOOR_CAP.value = 1.5 + (FLOOR_CAP_NIGHT - 1.5) * this.floorNight();
    const f = this.mats.floor;
    if (f.envMap) f.envMapIntensity = CUBE_K[6] * PIPE[this.quality].envGain * this.floorEnv();
  }

  /** the step's lift at this hour (CabinStep.stepShare); the page sets it with its clock */
  stepShare = 1;
  /** the time of day: the rim's colour (a cool sky edge by day, the room's warm one after dark) and the golden hour */
  setNight(night: number, open: boolean, sunY: number, daylight: number, asDrive = false) {
    this.night = night; this.open = open; this.signs(); this.floorLight();
    RIM.value.setRGB(0.1, 0.12, 0.15).multiplyScalar(1 - night);
    RIM.value.r += (open ? 0.4 : 0.12) * night; RIM.value.g += (open ? 0.27 : 0.1) * night; RIM.value.b += (open ? 0.2 : 0.12) * night;
    const s = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    this.gold = daylight > 0.2 && !asDrive ? s(0.36, 0.06, sunY) * s(-0.03, 0.03, sunY) : 0;
    this.grade.uniforms.uGold.value = this.gold * 0.85;
    this.grade.uniforms.uSplit.value = 0.03 + 0.03 * night;
  }

  /** each frame: the grade's aspect and the dance lights (on game nights while open, after dark) */
  update(dt: number, aspect: number, dance: boolean, reduced: boolean) {
    if (this.disposed) return;
    this.grade.uniforms.uAspect.value = aspect; this.grade.uniforms.uStep.value.set(STEP_LIFT_HD * STEP_LOOK.k, STEP_GLARE_HD * STEP_LOOK.glare).multiplyScalar(this.stepShare);
    const want = dance ? 1 : 0;
    this.danceOn += Math.sign(want - this.danceOn) * Math.min(Math.abs(want - this.danceOn), dt * 0.8);
    if (reduced) this.danceOn = want;
    this.dance.visible = this.danceOn > 0.001;
    if (!reduced) this.danceT += dt;
    const u = (this.dance.material as THREE.ShaderMaterial).uniforms;
    u.uT.value = this.danceT; u.uOn.value = this.danceOn;
    // the screens at HD and Ultra follow the picture life.ts gives mats.screen, and its brightness (open or not)
    this.syncScreen();
    this.screenHi.color.setScalar(this.open ? 0.92 + 0.22 * this.night : 0.03);
    // the pendants' cones (HD, Ultra) and their dust (Ultra) while the room is open: brighter after dark
    const P = PIPE[this.quality], lit = this.open ? 0.45 + 0.55 * this.night : 0;
    this.cones.visible = P.cones && lit > 0;
    (this.cones.material as THREE.ShaderMaterial).uniforms.uOn.value = P.coneGain * lit;
    this.dust.visible = P.dust && lit > 0;
    if (!reduced) this.dustT += dt;
    const du = (this.dust.material as THREE.ShaderMaterial).uniforms;
    du.uT.value = this.dustT; du.uOn.value = P.dustGain * lit;
    this.renderer.getDrawingBufferSize(this.bufSize); du.uPx.value = this.bufSize.y;
  }

  /** S4's repair: leaving the venue releases everything this look made: the grade pass, the Retro pass and the toon
   *  materials (the originals put back first), the relief and sisal maps, the reflection cube, the HD and Ultra
   *  materials (the originals put back on their meshes), the screens' unlit material, and the dance lights', cones'
   *  and dust's meshes (taken out of the scene). The shared streak map of the I-5's lamps goes too (streets.ts). The
   *  page's own materials, scene and renderer are the page's. Safe to call twice */
  disposed = false;
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.pmrem?.dispose(); this.pmrem = null;
    this.toon.dispose(); this.retro?.dispose(); this.retro = null;
    for (const s of this.swaps) s.mesh.material = s.low;
    this.swaps.length = 0;
    const m = this.mats;
    for (const mt of [m.floor, m.steel, m.signs, m.concrete]) { if (mt.normalMap) { mt.normalMap = null; mt.needsUpdate = true; } }
    if (m.concrete.defines && 'PAVER_VAR' in m.concrete.defines) { delete m.concrete.defines.PAVER_VAR; m.concrete.needsUpdate = true; }
    for (const mt of this.cubeMats()) { if (mt.envMap) { mt.envMap = null; mt.needsUpdate = true; } }
    m.floor.color.setHex(PIPE.low.floorColor); m.floor.roughness = PIPE.low.floorRough;
    for (const mt of [m.floor, this.hi.oak] as THREE.MeshStandardMaterial[]) if (mt.defines && 'BOX_PROJECT' in mt.defines) { delete mt.defines.BOX_PROJECT; mt.needsUpdate = true; }
    disposeRelief(this.relief); this.relief = null; this.reliefSize = 0;
    this.sisal?.dispose(); this.sisal = null; this.sisalSize = 0;
    this.releaseCube();
    for (const mt of Object.values(this.hi)) mt.dispose();
    this.screenHi.dispose();
    for (const o of [this.dance, this.cones, this.dust] as (THREE.Mesh | THREE.Points)[]) { this.scene.remove(o); o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    this.grade.dispose();
    releaseStreakTex();
    RIM_GAIN.value = 0; FLOOR_CAP.value = 1.5;
  }

  report() {
    const h = this.hi;
    return {
      quality: this.quality, retro: { attached: this.retroOn, toon: { ...this.toon.counts } }, relief: this.reliefSize, rimGain: RIM_GAIN.value, grade: this.grade.enabled, gold: +this.gold.toFixed(3),
      cube: this.cubeRT && this.mats.floor.envMap ? this.cubeRT.width : 0, bakes: this.bakes, lastBakeMs: Math.round(this.lastBakeMs),
      clearcoat: h.oak.clearcoat, sheen: h.cloth.sheen, swapped: this.swaps.map((s) => ({ mesh: s.mesh.name, hi: s.mesh.material === s.hi })),
      aniso: this.mats.floor.map?.anisotropy ?? null, dance: +this.danceOn.toFixed(3),
      screen: this.quality === 'low' ? 'lit (Low)' : 'unlit', cones: this.cones.visible, dust: this.dust.visible, sisal: this.sisalSize, boxProject: 'BOX_PROJECT' in (this.mats.floor.defines ?? {}),
      pavers: 'PAVER_VAR' in (this.mats.concrete.defines ?? {}), patioCoat: h.patioOak.clearcoat,
      floor: { cap: +FLOOR_CAP.value.toFixed(2), env: +this.mats.floor.envMapIntensity.toFixed(3), rough: this.mats.floor.roughness },
      streams: { ...PIPE[this.quality].streams }, wordmark: { emissive: '#' + this.mats.wordmark.emissive.getHexString(), intensity: +this.mats.wordmark.emissiveIntensity.toFixed(3) },
    };
  }
}
