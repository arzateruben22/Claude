// The driving view's arms as the blocky figures' (owner, 2026-12-06: "yes make the hands blocky"; the brief's item 4,
// owner-refs/briefs/blocky-cast-build-2026-12-06.md). The realistic arms' contract (src/preview/hands.ts
// buildDriverArms, DriverArms), so PlayerCar takes one or the other: both hands on the rim at ten and two (on a car's
// own rim where it has one: the Rovente's, at nine and three), the forearms, sleeves and upper arms up to the
// shoulders, the same two-bone reach and close-door swing (hands.ts armRoom), the same off-wheel poses, the same sun
// shade in the cabin (hands-sun.ts) and the same bones (upper, fore, hand: 0-2 right, 3-5 left), so the suite's reads
// of the arms (the sleeves' mesh, the hand's bone) read these too.
//
// Each hand is a block fist closed round the rim: the back of the hand on the driver's side, the fingers over the rim's
// outer edge and round behind it, the palm against its inner side and the thumb a block along the inner face toward
// twelve. It is built in the rim's own frame (along the rim, across it, toward the driver) and bent round the rim's
// line, the section's size followed under it, so its inner faces lie on the box round the rim's section a hair off the
// leather wherever the rim curves or thickens: nothing of the hand goes into the rim. The arms are each character's
// own (spec.ts LOOKS, the sheets): a long sleeve to the wrist with the suit's shirt cuff or the bomber's ribbing, a
// rolled or a short sleeve on the upper arm, the fur shrug, bare arms; the watch, the bangle and the rings.
import * as THREE from 'three';
import type { DriverArms, HandPose } from '../../preview/hands';
import { armRoom, ROOM_SHOULDER } from '../../preview/hands';
import { handBasis, highest, offWheel, PALM, stepHand, withBody, type ArmStep } from '../../preview/hands-step';
import { reach } from '../../preview/hands-sdf';
import { EYE, GRIP, WHEEL_AT, WHEEL_TILT } from '../../preview/spec';
import { rimFor, type RimAt } from './rims';
import { sunUniform, armRotUniform, worldUniform, withSunShade, paleOf, SUN_PTS } from '../../preview/hands-sun';
import { patch } from '../../preview/car-kit';
import { MeshBuild, V3 } from './geo';
import { diamondWatch, DRIVE_FINE as DRIVE } from './watch';
import { laced, mulc, put, rgb, SKIN_V, TONES } from './luna-cloth';
import { KIND, lunaTile, PLAIN_UV } from './luna-paint';
import { BANDS, HANDS, toneOf, type CastHandsId, type HandsId, type RealHandsId, type RingSpec } from './real-hands';
import { ahead, CUTS, castLook, fitRing, offRim, pressRing, supple, turning, type CastPoints, type Turning } from './cast-hands';
import { boneOf, heldHand, heldOf, movingHand, roundOf, type HandPoints, type MoveKey } from './wheel-hands';
import { ring, RING_DRIVE } from '../../preview/hands-rings';
import { armMap, clothDetail, skinDetail, CLOTH, type Weave } from './arm-detail';
import { duskFill, givesWay, hasPicture, pictureFit, pictureHands, type PictureHands, type PicturePlace } from './picture-hands';

import { foldIn, fuller, fullSleeve, stepSkin, unfold, type Sleeve } from './step-skin';

import { PUSH_UP, type ArmLook, type BlockyArmsOptions } from './arms';

/** the Santa Ana gloves' leather (ultra/wardrobe/fit.ts) */
const SANTA_GLOVE = 0x35221a;

/** the men with light arm hair (owner's brief, 2026-12-28), and how much */
const HAIR: Partial<Record<HandsId, number>> = { chad: 1, 'mateo-reyes': 0.62, 'danny-tran': 0.5 };
/** what a long sleeve is made of: a suit's worsted, fine knit, rib knit, or plain cloth */
const weaveOf = (l: ArmLook): Weave => (l.real === 'chad' && l.sleeve.cuff != null ? 'suit' : l.real === 'leila-farahani' ? 'rib' : l.real === 'chadaline' || l.real === 'driver-f' || l.real === 'jas-cruz' ? 'knit' : 'plain');

/** a table read between its rows */
const at2 = (T: number[][], v: number) => { let i = 0; while (i < T.length - 2 && v > T[i + 1][0]) i++; const f = Math.min(1, Math.max(0, (v - T[i][0]) / (T[i + 1][0] - T[i][0]))); return T[i][1] + (T[i + 1][1] - T[i][1]) * f; };

/** a glint over cut stones, a few facets at a time (`aLod.y` 2 and over: the facet's own phase) */
const GLINT = 'if ( vLod.y > 1.5 ) totalEmissiveRadiance += diffuseColor.rgb * diffuseColor.rgb * 0.024 + vec3( 1.3, 1.45, 1.7 ) * pow( max( 0.0, cos( 6.28318 * ( vLod.y + uGlint ) ) ), 90.0 );';

/** Luna's gold (`aLod.y` 1 to 1.5) and diamonds (3 and over). Polished gold is deep and warm where it mirrors the lap, its own yellow where it faces
 *  you, and has a pale window where it mirrors the sky, however her hand turns; and it is never without light, some of the sky's by day and the
 *  dashboard's at night (the cabin gives metal little to mirror: on the Low look gold was nearly black). A diamond keeps some light after dark too, its
 *  bright facets most, so they still stand out */
const RICHES = `
if ( vLod.y > 0.5 ) {
  #if NUM_HEMI_LIGHTS > 0
  float room = 0.1 + 0.8 * dot( hemisphereLights[ 0 ].skyColor, vec3( 0.2126, 0.7152, 0.0722 ) );
  #else
  float room = 0.12;
  #endif
  if ( vLod.y < 1.0 ) {
    // (enamel: still blue at night, and in real daylight no paler)
    totalEmissiveRadiance += diffuseColor.rgb * min( room, 0.25 ) * 2.0;
    #ifndef TOON
    diffuseColor.rgb *= mix( 1.0, 0.25, smoothstep( 0.2, 0.5, room ) );
    #endif
  } else if ( vLod.y < 1.5 ) {
    vec3 e = reflect( - normalize( vViewPosition ), normal );
    diffuseColor.rgb = diffuseColor.rgb * mix( vec3( 0.62, 0.42, 0.2 ), vec3( 1.55, 1.5, 1.0 ), smoothstep( - 0.75, 0.5, e.y ) ) + vec3( 0.6, 0.5, 0.3 ) * smoothstep( 0.45, 1.0, e.y );
    totalEmissiveRadiance += diffuseColor.rgb * room * 0.95; diffuseColor.rgb *= 0.8;
    #ifndef TOON
    // (metal gives back no more light than falls on it: over 1, the sum of the light thrown to and fro in rough metal turns over, and single pixels along the bands came out bright green)
    diffuseColor.rgb /= max( 1.0, max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) ) );
    #endif
  } else if ( vLod.y > 2.99 ) {
    #ifdef TOON
    totalEmissiveRadiance += diffuseColor.rgb * diffuseColor.rgb * room * 0.4;
    #else
    // (in real daylight every face of a stone was past white, and the stone one white spot: there its brightest face is as white as paper and its deep ones are deep)
    totalEmissiveRadiance += diffuseColor.rgb * diffuseColor.rgb * min( room, 0.2 ) * 0.4; diffuseColor.rgb *= mix( 1.0, 0.4, smoothstep( 0.2, 0.5, room ) );
    #endif
  }
}`;

/** a real hand's skin and nails (points' `aHand`: mm along the finger from the nearest joint, how deep its folds are, the nail from its
 *  cuticle 1 to its free edge 2 and 3 past it, mm across): the fine lines over each joint, as they lie on a hand, and the nail's moon,
 *  its bed and its pale edge, drawn where a pixel is, so few triangles carry them. In the Low look the same colours lie under its flat light */
function handSkin(m: THREE.MeshStandardMaterial) {
  // (with smoothed edges a pixel is drawn where a face covers a corner of it, and its colour, normal and light were worked out for its middle, outside that face: on a thin one seen from the side far outside, so a pixel here and
  // there along a thumb or round its nail came out white or coloured, on Tyrone at night most of all. `centroid`: they are taken where the face is. For the hands cut from the finished ones, whose thinnest faces are drawn thinner still)
  const within = (way: 'in' | 'out') => `#if __VERSION__ >= 300\n#undef varying\n#define varying centroid ${way}\n#endif\n`;
  patch(m, 'hand', (sh) => {
    sh.vertexShader = within('out') + sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aHand;\nvarying vec4 vHand;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHand = aHand;');
    sh.fragmentShader = within('in') + sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vHand;')
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
{
  float hx = vHand.x, hy = vHand.w, hw = max( fwidth( hx ), 0.001 ), hs = vHand.y;
  if ( hs > 0.004 && vHand.z < 0.5 ) {
    // three folds, each a little crooked, none quite straight across; they widen and fade as a pixel grows past them
    float w0 = max( 0.42, hw ), a0 = 0.42 / w0, l = 0.0;
    float c = hx + 0.045 * hy * hy; l += 1.0 * exp( - pow( ( c - 0.3 * sin( hy * 0.9 ) ) / w0, 2.0 ) );
    l += 0.75 * exp( - pow( ( hx - 0.03 * hy * hy - 2.3 - 0.35 * sin( hy * 0.7 + 1.3 ) ) / w0, 2.0 ) );
    l += 0.7 * exp( - pow( ( hx + 0.05 * hy * hy + 2.5 - 0.3 * sin( hy * 0.8 + 2.6 ) ) / w0, 2.0 ) );
    l += 0.35 * exp( - pow( ( hx - 4.4 - 0.4 * sin( hy * 0.6 ) ) / w0, 2.0 ) ) + 0.35 * exp( - pow( ( hx + 4.7 + 0.4 * sin( hy * 0.7 + 4.0 ) ) / w0, 2.0 ) );
    l *= a0 * hs * ( 1.0 - smoothstep( 1.5, 4.0, hw ) ); diffuseColor.rgb *= 1.0 - l * vec3( 0.2, 0.3, 0.33 );
  }
  if ( vHand.z > 0.5 ) {
    // the nail: its bed, a moon at its root, a white free edge along a curved line, and the fold of skin it sits in, a shade deeper round it
    float np = vHand.z, nw = max( fwidth( np ), 0.01 ), na = abs( vHand.w ), nb = max( fwidth( na ), 0.02 ), tipAt = 1.93 - 0.16 * na * na, ns = max( nw, 0.02 );
    diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 1.02, 1.12, 1.13 ) + 0.02, 1.0 - smoothstep( 1.17 - 0.09 * na * na - nw, 1.2 - 0.09 * na * na + nw, np ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.93, 0.85, 0.79 ) * clamp( vColor.r, 0.6, 1.0 ), vHand.y * smoothstep( tipAt - ns, tipAt + ns, np ) );
    diffuseColor.rgb *= 1.0 - 0.16 * max( smoothstep( 0.86 - nb, 0.95 + nb, na ) * ( 1.0 - smoothstep( 1.9, 2.0, np ) ), 1.0 - smoothstep( 1.02 - nw, 1.05 + nw, np ) );
  }
}`)
      .replace('#include <lights_physical_fragment>', 'if ( vHand.z > 0.5 ) roughnessFactor = 0.3;\n#include <lights_physical_fragment>')
      // (a hand cut from the finished ones is drawn from both sides. A face shows its back where it was folded over as the hand was cut, and with smoothed edges a pixel here and there does all along an outline: that is still
      // the skin round it, and is lit as that, by its own points' normals. Turned round it caught the sun as a dotted line along the arm's edge; dimmed as well, until 2026-12-28, it was dark dots on the tendons, round the
      // thumb's root and along every edge. What looks clearly away is the hand's inside, through an opening under the tips: that lies in the hand's own shade)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\nfloat inside = gl_FrontFacing ? 0.0 : smoothstep( 0.35, 0.6, - dot( normalize( vNormal ), normalize( vViewPosition ) ) );\nif ( inside < 0.5 ) normal = normalize( vNormal );\n#endif')
      .replace('#include <opaque_fragment>', '#ifdef DOUBLE_SIDED\noutgoingLight *= 1.0 - 0.85 * inside;\n#endif\n#include <opaque_fragment>');
  });
}

/** how far a hand reaches, a share of the arm: the bend it has on the wheel, and what an elbow still gives on the way out of the
 *  car (it eases to that, and is never quite straight) */
const BEND = 0.94, GIVE = 0.045;
/** Getting out and in (hands-step.ts), these arms beside the block style's (arms.ts). On the wheel the wrist is where the owner's picture has it, some 7 cm nearer the driver than the
 *  block style's, and the sleeve is the picture's, wider: the arm is half again as large in the view (in the OC Hypercar the right one covers 6.3 % of the picture, the block style's 4.0 %).
 *  PIC_WAY: off the wheel the hand goes the block style's way. By this share of the way to its first stop (the door, the sill, the lap) the wrist is on the line that arm's takes, and it
 *  comes back onto the picture's place over the same stretch: so the hand comes into the picture through the door as that arm's does, and not lower and later.
 *  FAR_LEAD: the far hand lets go this much of the step sooner on the way out. The head's turn toward the door brings three tenths more of that arm into the picture while the hand
 *  is still on the rim, and the larger arm then covered more than a twelfth of it (tests/getout-arms.mjs SLAB) */
const PIC_WAY = 0.35, FAR_LEAD = 0.06;
/** the push hand's place, a share of the way from the eye to where the block style's push hand is (arms.ts) */
const PUSH_NEARER = 0.76;
/** and where it goes from the block style's place in a car whose glass is near (the Rovente, the OC Hypercar): left and up, and a little nearer the driver, so no nearer the glass */
const PUSH_NEAR = new THREE.Vector3(-0.078, 0.055, 0.02);
/** the 'splash' pose (car frame): the wrist, which way the fingers point and which way the back of the hand faces */
const SPLASH_WRIST = new THREE.Vector3(-0.17, 0.93, -0.36), SPLASH_LEN = new THREE.Vector3(-0.1, 0.16, -1).normalize(), SPLASH_BACK = new THREE.Vector3(-0.12, 1, 0.16).normalize();

// ------------------------------------------------------------------------------------------------ the builder
const qTilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), WHEEL_TILT);
const qTiltInv = qTilt.clone().invert();
const TUCK_IN = 0.8;
/** at full lock one forearm passes between a round dial's needle and the turn's distance (tests/cockpit-reach.mjs): how far each person's elbow comes in
 *  under the body for it, and how lean the forearm is past the wrist on those wheels, bare; then the same two in a long sleeve */
const LAY: Record<CastHandsId, [number, number, number, number]> = {
  'mateo-reyes': [0.45, 0.82, 0.47, 0.84], 'danny-tran': [0.45, 1, 0.45, 1], 'marcus-bell': [0.68, 0.86, 0.7, 0.9], 'leila-farahani': [0.45, 1, 0.36, 1], 'jas-cruz': [0.22, 1, 0.19, 0.97],
  'kate-morgan': [0.45, 1, 0.5, 0.88], chadaline: [0.35, 1, 0.27, 1], 'driver-m': [0.6, 1, 0.6, 1], 'driver-f': [0.35, 1, 0.35, 1],
};
/** the wheel's frame (its rotation 0) to the car's */
const wheelToCar = (w: THREE.Vector3) => w.clone().applyQuaternion(qTilt).add(WHEEL_AT);

/** whether a driver in this look gets the hands out of the owner's picture: Chad and Luna (picture/index.ts), bare-handed, on every look. (Until 2026-12-29 not on Retro Low, which
 *  is the look most players see and the one the owner's rejected picture of the push hand was taken on: there the picture's skin is drawn in the Retro style's own steps, style.ts) */
export const usesPicture = (look: ArmLook, _quality?: 'phone' | 'high'): boolean => look.gloves == null && hasPicture(look.real);

export function buildPictureArms(o: BlockyArmsOptions): DriverArms {
  const t0 = performance.now();
  const look = o.look, high = (o.quality ?? 'high') === 'high', room = o.room;
  const rim = rimFor(o.rim);
  const k = Math.sqrt(look.scale);                    // (the female presentation's hands and arms a little smaller)
  // (the fist's blocks are cut along the rim finely enough to follow its bend, across it enough to keep a vertex near
  // where each inner face touches the leather)
  const seg = high ? 3 : 2, div: V3 = high ? [0.005, 0.008, 0.008] : [0.008, 0.012, 0.012];
  const group = new THREE.Group();
  group.name = 'driver-arms';
  group.userData.blocky = true;                      // (the suite's checks read it: block arms have fewer vertices)
  // (gloves worn alone, over a bare arm: the material stays the skin's, and the glove's colour is in its own points)
  const overBare = look.gloves != null && !!look.real && look.sleeve.kind !== 'long', bareSkin = look.gloves == null || overBare, herSkin = !!look.slim && bareSkin;
  const skinM = new MeshBuild(herSkin ? [KIND.plain + 0.5, SKIN_V] : [0, 0]), clothM = new MeshBuild(look.lace ? PLAIN_UV : [0, 0]), metalM = new MeshBuild([0, 0]);

  // ---- the fist, in the rim's frame (S along it, X across it, outward positive, Z toward the driver), then bent
  const r0 = rim(0), A0 = r0.a, B0 = r0.b, gap = 0.0006;
  // (owner, 2026-12-06: "yes do the slimmer forearms and bigger fists": the fist about 12 % bigger every way, so it reads
  // on a phone; it was 0.043 / 0.026 / 0.022 / 0.015 / 0.015)
  // (the Rovente keeps the old width along the rim and the old thumb: its bronze castings meet the rim under the grip,
  // and the wider fist reached 19 mm into them; scarlatta check, 2026-12-07)
  const scarRim = o.rim === 'scarlatta';
  const slim = look.slim ? 0.8 : 1, HW = (scarRim ? 0.043 : 0.048) * k, tB = 0.029 * k * slim, tO = 0.025 * k * slim, tF = 0.017 * k * slim, tP = 0.017 * k * slim;
  const xi = A0 + gap, zi = B0 + gap;                 // the inner faces: the box round the section, a hair off it
  /** the block coordinates of a point to the wheel's frame: along the rim to S, the section's size followed */
  const bend = (S: number, X: number, Z: number, nrm?: [number, number, number]) => {
    const R = rim(S), cr = Math.cos(R.roll), sr = Math.sin(R.roll);
    const x = X * (R.a / A0), z = Z * (R.b / B0);
    const p = R.p.clone().addScaledVector(R.n, x * cr + z * sr).add(new THREE.Vector3(0, 0, z * cr - x * sr));
    let n: THREE.Vector3 | null = null;
    if (nrm) n = R.t.clone().multiplyScalar(nrm[0]).addScaledVector(R.n, nrm[1] * cr + nrm[2] * sr).add(new THREE.Vector3(0, 0, nrm[2] * cr - nrm[1] * sr)).normalize();
    return { p, n };
  };
  // the hand's points (block frame): the wrist (where the forearm meets the back of the hand), the grip's middle, the
  // knuckles; the hand's length (wrist to knuckles) and its back's normal for the off-wheel poses
  // (hers comes in lower down the rim and a little inside it: her hand lies across the rim at a slant, as a hand does)
  const WRIST_B: V3 = look.slim ? [-0.034 * k, -0.013 * k, zi + 0.0185 * k] : [-0.006 * k, -0.004 * k, zi + tB + 0.004 * k];
  const handFrame = (side: number) => {
    const m = (v: THREE.Vector3) => (side ? v.set(-v.x, v.y, v.z) : v);
    const wristW = m(bend(...WRIST_B).p), gripW = m(bend(0, A0 * 0.2, 0).p), knW = m(bend(0, xi + tO * 0.5, zi * 0.4).p);
    const back = m(bend(0, 0, 1, [0, 0, 1]).n!.clone()).applyQuaternion(qTilt);
    // At the top of the wheel the forearm meets the heel of the palm, towards
    // the little finger. Both contact points are on the back of the same fist.
    const heel = o.roundTach ? m(bend(-0.028 * k, WRIST_B[1], WRIST_B[2]).p) : wristW;
    return { wristW, heel, grip: wheelToCar(gripW), knuckles: wheelToCar(knW), wristC: wheelToCar(wristW), back };
  };
  /** cut from one of the two finished hands (cast-hands.ts); a man's; a bare arm drawn as one skin from the hand up into the sleeve */
  const real = look.real, cast = !!real && real !== 'luna' && real !== 'chad', man = real === 'chad' || (cast && HANDS[real!].from === 'chad'), one = cast || !!look.slim, driver = real === 'driver-m' || real === 'driver-f';
  /** the wrist against Chad's or Luna's: the sleeves are cut to it */
  /** how the arm lies at full lock: the elbow's way in, the forearm's leanness (only on a wheel with a round dial behind it) */
  const long = look.sleeve.kind === 'long', of = cast ? LAY[real as CastHandsId] : null, lay = of ? [of[long ? 2 : 0], o.roundTach ? of[long ? 3 : 1] : 1] : [TUCK_IN, 1];
  const wristK = cast ? (HANDS[real!].shape.breadth * (HANDS[real!].shape.wrist ?? 1)) / (man ? 0.92 : 0.72) : 1, bulk = cast ? Math.min(1.16, Math.max(0.94, wristK ** 0.7)) : 1;
  const rimKind = o.rim ?? 'shared', held = real ? heldOf(real, rimKind) : null;
  /** a real hand's own frame (mm) to the wheel's (m), the left hand the right one's mirror image; and a direction */
  // (the hands out of the owner's picture, picture-hands.ts: on the shared rim, bare, on the High and Ultra looks. The wrist, and with it the sleeve, the cuff, the watch and the hand
  // with fingers that takes over off the wheel, is where the picture has it: `picAt`, each side's own, in the wheel's frame)
  const pic = real && look.gloves == null && hasPicture(real) ? pictureFit(real) : null;
  // (the picture's hand was made on the shared rim. On another rim it goes where that rim is under the hand: turned with the rim's own line there, and moved by what the rim is thinner or
  // thicker across and toward the driver, so that the fingers lie on its outer side and its near face as they did. The wheel's frame, the right hand then the left, its mirror image)
  const picRim = pic ? [0, 1].map((side) => {
    const fr = (R: RimAt) => { const c = Math.cos(R.roll), s = Math.sin(R.roll), z = new THREE.Vector3(0, 0, 1), n = R.n.clone().multiplyScalar(c).addScaledVector(z, -s), w = R.n.clone().multiplyScalar(s).addScaledVector(z, c); return { m: new THREE.Matrix4().makeBasis(R.t, n, w), n, w }; };
    const A = rimFor('shared')(0), B = r0, a = fr(A), b = fr(B), m = b.m.clone().setPosition(B.p.clone().addScaledVector(b.n, B.a - A.a).addScaledVector(b.w, B.b - A.b)).multiply(a.m.clone().setPosition(A.p).invert());
    // (and then as the seat sees it: the rim's outer edge is where the fingers come over it, and a rim's outline from the eye is neither its width nor its depth alone.
    // What is left between where that edge of the old rim has gone and where this rim's is, across the eye's line, is taken up; along the eye's line nothing changes)
    const eye = new THREE.Vector3(EYE.x, EYE.y, EYE.z).sub(WHEEL_AT).applyQuaternion(qTilt.clone().invert()), edge = (R: RimAt, f: { n: THREE.Vector3; w: THREE.Vector3 }) => {
      const v = R.p.clone().sub(eye), vn = v.dot(f.n), vw = v.dot(f.w), l = Math.hypot(vn, vw), un = -vw / l, uw = vn / l, g = un < 0 ? -1 : 1, h = Math.hypot(R.a * un, R.b * uw);
      return { at: R.p.clone().addScaledVector(f.n, g * un * h).addScaledVector(f.w, g * uw * h), v: v.normalize() };
    };
    const ea = edge(A, a), eb = edge(B, b), left = eb.at.clone().sub(ea.at.clone().applyMatrix4(m)); left.addScaledVector(eb.v, -left.dot(eb.v)); m.premultiply(new THREE.Matrix4().makeTranslation(left.x, left.y, left.z));
    if (rimKind === 'shared') m.identity();
    const flip = new THREE.Matrix4().makeScale(-1, 1, 1); return side ? flip.clone().multiply(m).multiply(flip) : m;
  }) : null;
  const picAt = pic ? [0, 1].map((side) => new THREE.Vector3(...pic.wrist[side]).applyMatrix4(picRim![side]).sub(new THREE.Vector3((side ? -1 : 1) * held!.o[0], held!.o[1], held!.o[2]).multiplyScalar(0.001))) : null;
  // (each side's place in this car, the arms' frame: the hand with the rim; the forearm's part the same, then turned about the wrist from the elbow it was drawn toward to this arm's own)
  const picPlace = (side: number): PicturePlace => {
    const toCar = new THREE.Matrix4().makeRotationFromQuaternion(qTilt).setPosition(WHEEL_AT), hand = toCar.clone().multiply(picRim![side]).multiply(toCar.clone().invert()), w0 = wheelToCar(new THREE.Vector3(...pic!.wrist[side])), w1 = w0.clone().applyMatrix4(hand), e0 = pic!.elbow?.[side];
    if (!e0) return { hand, fore: hand };
    const rot = new THREE.Matrix4().extractRotation(hand), was = new THREE.Vector3(...e0).sub(w0).normalize().transformDirection(rot), now = sides[side].E0.clone().sub(w1).normalize(), q = new THREE.Quaternion().setFromUnitVectors(was, now);
    return { hand, fore: new THREE.Matrix4().makeTranslation(w1.x, w1.y, w1.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(rot).multiply(new THREE.Matrix4().makeTranslation(-w0.x, -w0.y, -w0.z)) };
  };
  const handToW = (side: number, x: number, y: number, z: number, dir = false) => { const { o: c, ax } = held!, v = new THREE.Vector3(...[0, 1, 2].map((i) => (dir ? 0 : c[i] / 1000) + (ax[0][i] * x + ax[1][i] * y + ax[2][i] * z) / (dir ? 1 : 1000)) as V3); if (side) v.x = -v.x; if (picAt && !dir) v.add(picAt[side]); return v; };
  const realFrame = (side: number): ReturnType<typeof handFrame> => {
    const wristW = handToW(side, 0, 0, 0), kn = [0, 1, 2].map((i) => (held!.kn[1][i] + held!.kn[2][i]) / 2), g = bend(0, A0 * 0.2, 0).p; if (side) g.x = -g.x;
    return { wristW, heel: wristW, grip: wheelToCar(g), knuckles: wheelToCar(handToW(side, kn[0], kn[1], kn[2])), wristC: wheelToCar(wristW), back: handToW(side, 0, 1, 0, true).applyQuaternion(qTilt) };
  };
  const HF = real ? [realFrame(0), realFrame(1)] : [handFrame(0), handFrame(1)];

  /** a block of the fist: S, X, Z ranges in the block frame; added to M on the hand's bone, bent and (left) mirrored */
  const fistBlock = (M: MeshBuild, bone: number, side: number, s: [number, number], x: [number, number], z: [number, number], color: number, r: number, rough = 0.68, sg = seg, dv = div, round = 0) => {
    const v0 = M.verts, i0 = M.idx.length;
    M.box(bone, [(s[0] + s[1]) / 2, (x[0] + x[1]) / 2, (z[0] + z[1]) / 2], [s[1] - s[0], x[1] - x[0], z[1] - z[0]], color, { r, seg: sg, div: dv, rough });
    // (`round`: the block drawn in to a rounded form, a superellipsoid of that power, inside the same box)
    if (round) for (let v = v0; v < M.verts; v++) {
      const h = [(s[1] - s[0]) / 2, (x[1] - x[0]) / 2, (z[1] - z[0]) / 2], c = [s[0] + h[0], x[0] + h[1], z[0] + h[2]], u = h.map((hh, i) => (M.pos[v * 3 + i] - c[i]) / hh);
      const m = Math.max(...u.map(Math.abs)), g = m / Math.pow(u.reduce((t, q) => t + Math.abs(q) ** round, 0), 1 / round), w = u.map((q) => q * g), n = w.map((q, i) => (Math.sign(q) * Math.abs(q) ** (round - 1)) / h[i]), l = Math.hypot(...n) || 1;
      for (let i = 0; i < 3; i++) { M.pos[v * 3 + i] = +(c[i] + w[i] * h[i]).toFixed(6); M.nrm[v * 3 + i] = n[i] / l; }
    }
    for (let v = v0; v < M.verts; v++) {
      const b = bend(M.pos[v * 3], M.pos[v * 3 + 1], M.pos[v * 3 + 2], [M.nrm[v * 3], M.nrm[v * 3 + 1], M.nrm[v * 3 + 2]]);
      const p = b.p, n = b.n!;
      if (side) { p.x = -p.x; n.x = -n.x; }
      p.applyQuaternion(qTilt).add(WHEEL_AT); n.applyQuaternion(qTilt);
      M.pos[v * 3] = p.x; M.pos[v * 3 + 1] = p.y; M.pos[v * 3 + 2] = p.z;
      M.nrm[v * 3] = n.x; M.nrm[v * 3 + 1] = n.y; M.nrm[v * 3 + 2] = n.z;
    }
    // (the block frame is left-handed, so it is the right hand's triangles that need turning to face outward; until 2026-12-22 the
    // left's were turned instead, and every hand on the wheel was drawn inside out)
    if (!side) for (let i = i0; i < M.idx.length; i += 3) { const t = M.idx[i + 1]; M.idx[i + 1] = M.idx[i + 2]; M.idx[i + 2] = t; }
  };
  const handC = look.gloves ?? 0xffffff;          // (the skin's colour is its material's: setTone changes it)
  // (the Rovente: its bronze castings meet the rim's inner side under the grip, in the wheel's face, their fronts at
  // most 2 mm behind the rim's middle (scarlatta-wheel.ts CAST). There the palm stays on the driver's side of them, and
  // the fingertips behind the rim don't reach in past its inner face, so the casting passes between the palm and the
  // fingers as a spoke does; on every other wheel the palm closes round the rim's whole depth)
  const scar = o.rim === 'scarlatta', palmZ0 = scar ? 0.003 : -zi - tF + 0.002, tipX0 = scar ? -xi : -xi - tP * 0.4;
  /** Luna's hand (2026-12-22): a slim palm across the rim, three fingers closed round it, each with its joints and its own taper,
   *  the first reaching a little further round it and over its edge, the thumb inside it toward twelve; nails where the driver sees the tips. In the rim's own
   *  frame (along it, out from it, toward her) and bent round it as the fists are */
  const slimHand = (bone: number, side: number) => {
    const F = { base: 0, u: 1 }, c = look.gloves != null ? [1, 1, 1] as [number, number, number] : rgb(TONES.skin), nail = look.gloves != null ? c : rgb(TONES.nails), V = (p: V3) => new THREE.Vector3(...p);
    // (along the rim, but with one roll and one size of it under the whole hand: the Scarlatta's rolls and thins quickly by the spoke, and a finger laid along it kinked)
    const near = rim(0), car = (p: THREE.Vector3): V3 => { const R = rim(p.x * k), cr = Math.cos(near.roll), sr = Math.sin(near.roll), x = p.y * (near.a / A0), z = p.z * (near.b / B0), n = R.n.clone().add(near.n).normalize(), b = R.p.clone().addScaledVector(n, x * cr + z * sr).add(new THREE.Vector3(0, 0, z * cr - x * sr)); if (side) b.x = -b.x; b.applyQuaternion(qTilt).add(WHEEL_AT); return [b.x, b.y, b.z]; };
    /** a tube through places, each with half its width and its depth, its back toward `up` */
    const run = (path: V3[], size: [number, number][], up: V3, wide: V3 | null, n: number, tip: boolean, shade: (i: number, q: number) => number) => {
      const C = path.map(V), S = C.map((p, i) => { const d = C[Math.min(C.length - 1, i + 1)].clone().sub(C[Math.max(0, i - 1)]).normalize(), u = V(up).addScaledVector(d, -V(up).dot(d)).normalize(), w = wide ? V(wide) : new THREE.Vector3().crossVectors(d, u); if (wide) u.crossVectors(w, d).normalize(); if (u.dot(V(up)) < 0) u.negate(); return { p, d, u, w, a: size[i][0], b: size[i][1] }; });
      const e = S[S.length - 1]; if (tip) for (const [f, g] of [[0.45, 0.86], [0.78, 0.58], [0.95, 0.26], [1, 0.02]]) S.push({ ...e, p: e.p.clone().addScaledVector(e.d, f * e.a), a: e.a * g, b: e.b * g });
      put(skinM, F, S.map((s) => Array.from({ length: n + 1 }, (_, j): V3 => { const q = ((j % n) / n) * Math.PI * 2; return car(s.p.clone().addScaledVector(s.w, Math.cos(q) * s.a).addScaledVector(s.u, Math.sin(q) * s.b)); })), { bone, wrapJ: true, rough: 0.58, about: (p) => { let m = 1e9, o = p; for (const s of S) { const v = car(s.p), l = (v[0] - p[0]) ** 2 + (v[1] - p[1]) ** 2 + (v[2] - p[2]) ** 2; if (l < m) { m = l; o = v; } } return o; }, color: (i, j) => mulc(c, shade(Math.min(i, path.length - 1), (j / n) * Math.PI * 2)) });
      return S[path.length - 1];
    };
    /** joints to a smooth path: places between them on a curve that keeps the bones straight */
    const bones = (J: V3[], R: number[], per: number) => { const P: V3[] = [], Z: [number, number][] = []; for (let i = 0; i < J.length - 1; i++) for (let j = 0; j < per; j++) { const t = j / per, a = V(J[i]), b = V(J[i + 1]), p = a.clone().lerp(b, t);
      // (at a joint the corner is rounded off; between two the finger is a little slimmer)
      if (i > 0 && t < 0.25) p.lerp(a.clone().lerp(V(J[i - 1]), 0.25).lerp(a.clone().lerp(b, 0.25), 0.5 + 2 * t), 0.5 * (1 - 4 * t)); const r = R[i] + (R[i + 1] - R[i]) * t, s = r * (1 - 0.07 * Math.sin(Math.PI * t)); P.push([p.x, p.y, p.z]); Z.push([s, s * 0.96]); } P.push(J[J.length - 1]); Z.push([R[R.length - 1], R[R.length - 1] * 0.86]); return { P, Z }; };
    const n = high ? 12 : 8, per = high ? 5 : 3, ph = 0.62, sn = Math.sin(ph), cs = Math.cos(ph), kn: [number, number] = [0.001, 0.0045 * k];
    // the back of her hand, from the wrist to the knuckles
    const w0 = WRIST_B, W: V3 = [w0[0] / k, w0[1], w0[2]], mid = (t: number, z: number): V3 => [W[0] + (kn[0] - W[0]) * t, W[1] + (kn[1] - W[1]) * t, zi + z * k];
    run([[W[0] - 0.01, W[1] - 0.006 * k, zi + 0.019 * k], mid(0, 0.0178), mid(0.3, 0.0168), mid(0.62, 0.0142), mid(0.9, 0.0112), mid(1.12, 0.0088), mid(1.3, 0.006)], [[0.0192, 0.0155], [0.0215, 0.0152], [0.0268, 0.0142], [0.0325, 0.0122], [0.035, 0.0098], [0.0335, 0.0078], [0.029, 0.003]].map(([a, b]) => [a * k, b * k] as [number, number]), [0, 0, 1], [cs, -sn, 0], high ? 24 : 14, false, (i, q) => 1 - (i > 2 && i < 6 ? 0.06 * Math.max(0, Math.sin(q)) * (0.5 - 0.5 * Math.cos(q * 8)) : 0));
    // the fingers: how far along the knuckles' line, how long, how thick. They go out over the rim, down behind it and in under it
    const Ro = xi + 0.0086 * k, Zo = zi + 0.0086 * k;
    [[0.0265, 0.0084], [0.0088, 0.0086], [-0.0088, 0.0082], [-0.0252, 0.0072]].forEach(([l, r0], f) => {
      const r = r0 * k, S0 = kn[0] + l * cs, X0 = kn[1] - l * sn * k, over = (a: number, g: number, s: number): V3 => [S0 + s, Math.cos(a) * Ro * g, Math.sin(a) * Zo * g];
      if (f === 0) {
        const J: V3[] = [[S0 - 0.018, X0 - 0.0145 * k, zi + 0.001 * k], [S0, X0, zi + 0.0108 * k], [S0 + 0.0245, X0 + (xi + 0.0095 * k - X0) * 0.52, zi + 0.0132 * k], [S0 + 0.0385, X0 + (xi + 0.0095 * k - X0) * 0.86, zi + 0.0085 * k], [S0 + 0.0465, xi + 0.0095 * k, zi * 0.35]], g = bones(J, [0.0088, 0.0092, 0.0083, 0.0073, 0.0062].map((v) => v * k), per), e = run(g.P, g.Z, [0, 0.35, 1], null, n, true, (i) => (i % per === 0 && i > per ? 0.95 : 1));
        nailOn(e); return;
      }
      const J: V3[] = [[S0 - 0.012, X0 - 0.013 * k, zi + 0.0085 * k], [S0, X0, zi + 0.0104 * k], over(0.42, 1.17, 0.0125), over(-0.62, 1.15, 0.018), over(-1.5, 1.06, 0.019)], g = bones(J, [r * 1.04, r * 1.12, r, r * 0.9, r * 0.8], per);
      run(g.P, g.Z, [0, 0.8, 0.6], null, n, true, (i) => (i % per === 0 && i > per ? 0.95 : 1));
    });
    // the thumb, from the heel of her hand along the inside of the rim
    { const x = -xi - 0.0085 * k, g = bones([[-0.03, x + 0.004 * k, zi + 0.009 * k], [-0.006, x - 0.0035 * k, zi + 0.0085 * k], [0.02, x - 0.0025 * k, zi + 0.0068 * k], [0.043, x - 0.0005 * k, zi + 0.0052 * k], [0.06, x + 0.002 * k, zi + 0.0035 * k]], [0.0132, 0.0126, 0.0098, 0.0092, 0.0076].map((v) => v * k), per), e = run(g.P, g.Z, [0, -0.3, 1], null, n, true, (i) => (i % per === 0 && i > per ? 0.95 : 1)); nailOn(e); }
    function nailOn(e: { p: THREE.Vector3; d: THREE.Vector3; u: THREE.Vector3; w: THREE.Vector3; a: number; b: number }) {
      const us = [-0.74, -0.42, 0, 0.42, 0.74], vs = [-1.05, -0.95, -0.3, 0.45, 0.95, 1.3];
      put(skinM, F, us.map((u) => vs.map((v, j) => car(e.p.clone().addScaledVector(e.d, (v - (j > 3 ? 0.4 * u * u : 0)) * e.a).addScaledVector(e.w, u * e.a * (j === 5 ? 0.8 : 1)).addScaledVector(e.u, e.b * Math.sqrt(1 - u * u * 0.8) * (j > 3 ? (j === 5 ? 0.72 : 0.95) : 1) + [-0.0008, 0.0016, 0.0011, 0.0008, 0.0006, 0.0006][j])))), { bone, about: car(e.p.clone().addScaledVector(e.u, -e.b)), rough: 0.22, color: (_i, j) => (j === 5 ? mulc(nail, 1.12) : nail) });
    }
  };
  // (the diamond watch's and the rings' own vertices in the sleeves' mesh: these arms stay two draw calls)
  const set: [number, number][] = [];
  // ---- the real hands (owner, 2026-12-23): the one that holds the rim and the one that moves, both in the skin's mesh, one of the two
  // in its triangles at a time; the rings in the sleeves' mesh, each on its finger's first bone wherever that goes
  const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const handVerts: number[] = [], handAttr: number[] = [];           // (per point of a hand: its place in the mesh, and fold mm, depth, nail, mm across)
  /** (the driver before a character is chosen: what setTone needs to paint the hands again) */
  const tones: number[] = [], /** the held hands' points as they are drawn (H, mm): what a watch sits on */ wristPts: number[][] = [[], []];
  const heldIdx: number[][] = [[], []], moveIdx: number[][] = [[], []], moveBase = [0, 0], ringSet: { side: number; finger: number; joint: number; from: number; to: number; p: Float32Array; whole: Float32Array; n: Float32Array; /** one of Luna's, and where its points lie in each place off the wheel */ own?: RingSpec; laid: Partial<Record<MoveKey, Float32Array>> }[] = [];
  const glove = look.gloves != null, bareArm = look.sleeve.kind !== 'long', swell = glove ? (look.slim ? 1.3 : 0.9) : 0;
  /** a glove has no window for a nail: the openings the nails are set in, closed over (the same points, a few more triangles) */
  const shut = new Map<HandPoints, HandPoints>();
  const gloved = <T extends HandPoints>(G: T): T => {
    const hit = shut.get(G); if (hit) return hit as T;
    const I = G.idx, next = new Map<number, number>(), has = new Set<number>(), more: number[] = [], P = G.pos; for (let i = 0; i < G.skinIdx; i += 3) for (let e = 0; e < 3; e++) has.add(I[i + e] * 65536 + I[i + ((e + 1) % 3)]);
    for (const e of has) { const a = Math.floor(e / 65536), b = e % 65536; if (!has.has(b * 65536 + a)) next.set(a, b); }
    const byNail = (v: number) => { let d = 1e9; for (let q = G.skin; q < G.n; q++) d = Math.min(d, (P[v * 3] - P[q * 3]) ** 2 + (P[v * 3 + 1] - P[q * 3 + 1]) ** 2 + (P[v * 3 + 2] - P[q * 3 + 2]) ** 2); return d < 9; };
    while (next.size) { const a0 = next.keys().next().value!, L: number[] = []; let a: number | undefined = a0; while (a !== undefined && next.has(a)) { L.push(a); const b: number = next.get(a)!; next.delete(a); a = b; }
      if (a !== a0 || L.length < 3 || L.length > 80 || !L.every(byNail)) continue;
      for (let i = 0, j = L.length - 1, t = 0; j - i > 1; t++) if (t & 1) { more.push(L[i], L[j], L[j - 1]); j--; } else { more.push(L[i + 1], L[i], L[j]); i++; } }
    const idx = new Uint16Array(G.skinIdx + more.length); idx.set(I.subarray(0, G.skinIdx)); idx.set(more, G.skinIdx); const out = Object.create(G, { idx: { value: idx }, skinIdx: { value: idx.length } }) as T; shut.set(G, out); return out;
  };
  const heldNow = () => { const G = heldHand(real!, rimKind); return glove ? gloved(G) : G; }, movingNow = () => { const G = movingHand(real!); return glove ? gloved(G) : G; };
  /** a glove lies over the hand, not in every hollow of it: the hand's points and the ways they face, evened out over their neighbours */
  const leather = (G: HandPoints, src: ArrayLike<number>, way: ArrayLike<number> | undefined) => {
    const A = Float32Array.from(src), N = way ? Float32Array.from(way) : null, S = new Float32Array(A.length), c = new Float32Array(G.n), I = G.idx, last = G.skinIdx;
    for (let r = 0; r < 6; r++) for (const F of N ? [A, N] : [A]) {
      S.fill(0); c.fill(0);
      for (let i = 0; i < last; i += 3) for (let e = 0; e < 3; e++) { const a = I[i + e] * 3, b = I[i + ((e + 1) % 3)] * 3; c[a / 3]++; for (let q = 0; q < 3; q++) S[a + q] += F[b + q]; }
      for (let v = 0; v < G.n; v++) if (c[v]) for (let q = 0; q < 3; q++) F[v * 3 + q] += (S[v * 3 + q] / c[v] - F[v * 3 + q]) * (F === A ? (r & 1 ? -0.42 : 0.4) : 0.5);
    }
    if (N) for (let v = 0; v < G.n; v++) { const l = Math.hypot(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]) || 1; for (let q = 0; q < 3; q++) N[v * 3 + q] /= l; }
    return { A, N };
  };
  /** the arm bends at the wrist: the moving hand's points there turn with it (H, mm) */
  const armTurn = held ? new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...held.fd)) : null;
  const tuck0 = cast ? Math.max(0.06, 1 - ((man ? 0.76 : 0.8 - 0.04 * (HANDS[real!].soft ?? 0)) * bulk * lay[1]) / wristK) : real === 'chad' ? 0.24 : 0.12;
  /** under a sleeve the wrist is drawn in, so nothing of it comes through (a watch's wrist is bare further up) */
  const tuckAt = (side: number, up: number) => { const w = real && HANDS[real].watch, bare = w && look.watch?.diamonds && side === (w.side === 'L' ? 1 : 0); return bareArm ? 0 : look.lace ? 0.09 * sm(14, 26, up) : tuck0 * (bare ? sm(37, 47, up) : slimCuff ? 1.35 * sm(-5, 8, up) : sm(-1, 11, up)) + 0.1 * (bare ? sm(54, 62, up) : sm(10, 20, up)); };
  // (Chad's shirt cuff on the wheels with a round dial is a slimmer one: the wrist goes further in under it, and sooner, or its thumb side bites into the edge)
  const slimCuff = man && !!o.roundTach && look.sleeve.cuff != null;
  // ---- a bare arm (hers): the last of the hand's skin runs into the forearm's own surface (realForearm), a hair under it by its edge, so no shelf shows
  const foreRow = (i: number) => (i === 0 ? 0.985 : 1 - 0.16 * sm(0, 6, i));
  const wristIn = (() => {
    if (!held || !bareArm || glove || !one) return null;
    const f = new THREE.Vector3(...held.fd), n = new THREE.Vector3(0, 1, 0).addScaledVector(f, -f.y).normalize(), t = new THREE.Vector3().crossVectors(n, f), p = new THREE.Vector3(), B = 72;
    const rows = [0, 1].map((i) => { const r = held.arm[i], m = [0, 1, 2].map((q) => r.reduce((a, c) => a + c[q], 0) / r.length), g = foreRow(i), P = r.map((c) => { p.set(m[0] + (c[0] - m[0]) * g, m[1] + (c[1] - m[1]) * g, m[2] + (c[2] - m[2]) * g); return [p.dot(t), p.dot(n), p.dot(f)]; });
      // (how far out the ring's own straight sides are, all the way round)
      const R = Array.from({ length: B }, (_, j) => { const a = (j / B) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a); let best = 0; P.forEach((u, k) => { const v = P[(k + 1) % P.length], ex = v[0] - u[0], ey = v[1] - u[1], den = c * ey - d * ex; if (Math.abs(den) < 1e-6) return; const l = (u[0] * ey - u[1] * ex) / den, s = (u[0] * d - u[1] * c) / den; if (l > 0 && s >= -1e-4 && s <= 1.0001) best = Math.max(best, l); }); return best; });
      return { up: P.reduce((a, c) => a + c[2], 0) / P.length, R }; });
    const end = rows[0].up + 6;                                        // (tools/wheel-hands/bake.ts: the first ring is 6 mm inside the hand's edge)
    // the wrist itself: under a cuff nobody sees that the hand ends in a step there; bare, it runs in one even line from the heel of the hand (W0) to the forearm (W1)
    const G = heldHand(real!, rimKind), U: [number, number, number][] = []; for (let v = 0; v < G.skin; v++) { p.set(G.pos[v * 3], G.pos[v * 3 + 1], G.pos[v * 3 + 2]); U.push([p.dot(t), p.dot(n), p.dot(f)]); }
    const W0 = 2, W1 = end - 8, K = 14, C = 36, tris: number[] = []; for (let i = 0; i < G.skinIdx; i += 3) { const a = U[G.idx[i]][2], b = U[G.idx[i + 1]][2], c = U[G.idx[i + 2]][2]; if (Math.max(a, b, c) > W0 - 1 && Math.min(a, b, c) < W1 + 1) tris.push(i); }
    const out = (up: number, a: number) => { const c = Math.cos(a), d = Math.sin(a); let best = 0; for (const i of tris) { const A = U[G.idx[i]], B1 = U[G.idx[i + 1]], D = U[G.idx[i + 2]], e = [B1[0] - A[0], B1[1] - A[1], B1[2] - A[2]], g = [D[0] - A[0], D[1] - A[1], D[2] - A[2]], h = [d * g[2], -c * g[2], c * g[1] - d * g[0]], det = e[0] * h[0] + e[1] * h[1] + e[2] * h[2]; if (Math.abs(det) < 1e-7) continue; const s = [-A[0], -A[1], up - A[2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det; if (u < -1e-3 || u > 1.001) continue; const q = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]], v = (c * q[0] + d * q[1]) / det; if (v < -1e-3 || u + v > 1.001) continue; best = Math.max(best, (g[0] * q[0] + g[1] * q[1] + g[2] * q[2]) / det); } return best; };
    const table = Array.from({ length: C }, (_, j) => Array.from({ length: K + 1 }, (_, i) => out(W0 + ((W1 - W0) * i) / K, (j / C) * Math.PI * 2))), gain = table.map((R) => R.map((r, i) => { const u = i / K; return r > 1 && R[0] > 1 && R[K] > 1 ? 1 + ((R[0] + (R[K] - R[0]) * (0.35 * u + 0.65 * u * u * (3 - 2 * u))) / r - 1) * 0.9 : 1; }));
    /** (round the arm it is evened, so one hollow makes no notch) */
    const even = gain.map((_, j) => gain[j].map((_, i) => (gain[(j + C - 1) % C][i] + 2 * gain[j][i] + gain[(j + 1) % C][i]) / 4));
    return (q: THREE.Vector3, soon = false) => {
      const up = q.dot(f), a = Math.atan2(q.dot(n), q.dot(t)) / (2 * Math.PI) + 1; let x = q.dot(t), y = q.dot(n), l = Math.hypot(x, y), g = 1; if (l < 1) return;
      if (up > W0 && up < W1 && !soon) { const b = a * C, j = Math.floor(b), e = ((up - W0) / (W1 - W0)) * K, i = Math.min(K - 1, Math.floor(e)), at = (k: number) => even[k % C][i] + (even[k % C][i + 1] - even[k % C][i]) * (e - i); g = at(j) + (at(j + 1) - at(j)) * (b - j); l *= g; }
      const w = soon ? sm(8, end - 14, up) : sm(end - 16, end - 3, up); if (w) { const b = a * B, j = Math.floor(b), u = Math.max(0, (up - rows[0].up) / (rows[1].up - rows[0].up)), at = (R: number[]) => R[j % B] + (R[(j + 1) % B] - R[j % B]) * (b - j), to = at(rows[0].R) + (at(rows[1].R) - at(rows[0].R)) * u + 0.35 - 0.9 * sm(end - 8, end, up); g *= 1 + ((to - l) / l) * w; }
      if (g !== 1) q.set(f.x * up + (q.x - f.x * up) * g, f.y * up + (q.y - f.y * up) * g, f.z * up + (q.z - f.z * up) * g);
    };
  })();
  // ---- where that hand ends in a bare forearm the two skins lie within half a millimetre of each other and cross here and there. Facing two slightly
  // different ways, they showed there as pale patches with an edge (Tyrone and Jordy, 2026-12-24): the last of the hand faces as the forearm under it does
  const foreWay: (((P: ArrayLike<number>, N: { [i: number]: number }, v: number) => void) | null)[] = [null, null], handSpan = [[0, 0], [0, 0]];
  const faceAsForearm = (side: number, from: number, rowOf: number[]) => {
    const O = wheelToCar(handToW(side, 0, 0, 0)), F = handToW(side, ...held!.fd, true).applyQuaternion(qTilt).normalize(), U = new THREE.Vector3(0, 1, 0).addScaledVector(F, -F.y).normalize(), V = new THREE.Vector3().crossVectors(F, U), q = new THREE.Vector3(), B = 72, T = Math.PI * 2;
    const where = (P: ArrayLike<number>, v: number) => { q.set(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]).sub(O); return [q.dot(F) * 1000, (Math.atan2(q.dot(V), q.dot(U)) / T + 1) % 1]; };
    const rows = [0, 1, 2, 3, 4].map((r) => { const L: { a: number; n: number[] }[] = []; let up = 0; rowOf.forEach((x, i) => { if (x !== r) return; const v = from + i, w = where(skinM.pos, v); up += w[0]; L.push({ a: w[1], n: skinM.nrm.slice(v * 3, v * 3 + 3) }); }); L.sort((x, y) => x.a - y.a); const n = L.length;
      return { up: up / n, n: Array.from({ length: B }, (_, j) => { const a = j / B; let k = L.findIndex((x) => x.a >= a); if (k < 0) k = 0; const y = L[k], x = L[(k + n - 1) % n], d = (y.a - x.a + 1) % 1, e = d > 1e-6 ? ((a - x.a + 1) % 1) / d : 0; return [0, 1, 2].map((i) => x.n[i] + (y.n[i] - x.n[i]) * Math.min(1, e)); }) }; });
    const end = held!.arm[0].reduce((a, p) => a + p[0] * held!.fd[0] + p[1] * held!.fd[1] + p[2] * held!.fd[2], 0) / held!.arm[0].length + 6;
    foreWay[side] = (P, N, v) => {
      const [up, a] = where(P, v), w = sm(end - 24, end - 9, up); if (!w) return;
      let i = 0; while (i < rows.length - 2 && rows[i + 1].up < up) i++; const e = Math.max(0, Math.min(1, (up - rows[i].up) / (rows[i + 1].up - rows[i].up))), b = a * B, j = Math.floor(b) % B, k = (j + 1) % B, g = b - Math.floor(b), to = [0, 1, 2].map((c) => { const x = rows[i].n, y = rows[i + 1].n; return (x[j][c] + (x[k][c] - x[j][c]) * g) * (1 - e) + (y[j][c] + (y[k][c] - y[j][c]) * g) * e; }), l0 = Math.hypot(...to as V3) || 1;
      const m = [0, 1, 2].map((c) => N[v * 3 + c] + (to[c] / l0 - N[v * 3 + c]) * w), l = Math.hypot(...m as V3) || 1; for (let c = 0; c < 3; c++) N[v * 3 + c] = m[c] / l;
    };
    for (let v = handSpan[side][0]; v < handSpan[side][1]; v++) foreWay[side]!(skinM.pos, skinM.nrm, v);
  };
  /** the held hand with that wrist, and the ways its skin faces there */
  const bareHand = (G: HandPoints) => {
    const A = Float32Array.from(G.pos), N = Float32Array.from(G.nrm!), q = new THREE.Vector3(), moved: number[] = [], up = (v: number) => G.pos[v * 3] * held!.fd[0] + G.pos[v * 3 + 1] * held!.fd[1] + G.pos[v * 3 + 2] * held!.fd[2];
    for (let v = 0; v < G.skin; v++) if (up(v) > 0) { q.set(A[v * 3], A[v * 3 + 1], A[v * 3 + 2]); wristIn!(q); A[v * 3] = q.x; A[v * 3 + 1] = q.y; A[v * 3 + 2] = q.z; moved.push(v); }
    const ways = (P: ArrayLike<number>) => { const o = new Float32Array(G.n * 3); for (let t = 0; t < G.skinIdx; t += 3) { const a = G.idx[t] * 3, b = G.idx[t + 1] * 3, c = G.idx[t + 2] * 3, u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], w = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]], m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; for (const k of [a, b, c]) for (let i = 0; i < 3; i++) o[k + i] += m[i]; } return o; }, a = ways(G.pos), b = ways(A);
    for (const v of moved) { const i = v * 3, la = Math.hypot(a[i], a[i + 1], a[i + 2]) || 1, lb = Math.hypot(b[i], b[i + 1], b[i + 2]) || 1, w = sm(18, 40, up(v)), m = [0, 1, 2].map((k) => (N[i + k] - a[i + k] / la) * (1 - w) + b[i + k] / lb), l = Math.hypot(...m) || 1; for (let k = 0; k < 3; k++) N[i + k] = m[k] / l; }
    return { A, N };
  };
  if (real && held) for (const side of [0, 1]) {
    const P = HANDS[real], hb = side * 3 + 2, fb = side * 3 + 1, own = look.slim ? rgb(TONES.skin) : [1, 1, 1] as [number, number, number], base: [number, number, number] = overBare ? (herSkin ? rgb(look.gloves!) : rgb(look.gloves!).map((v, i) => v / rgb(look.skin)[i]) as [number, number, number]) : glove ? [1, 1, 1] : own, tone = driver ? toneOf(look.skin) : { nail: P.nail, palm: P.palm ?? P.skin }, nc = new THREE.Color(tone.nail), sc = new THREE.Color(driver ? look.skin : P.skin), bed = nc.clone().lerp(sc, P.shape.nail.bed), nail = look.slim ? [bed.r, bed.g, bed.b] : [bed.r / sc.r, bed.g / sc.g, bed.b / sc.b];
    handSpan[side][0] = skinM.verts;
    for (const moving of [false, true]) {
      const G: HandPoints = moving ? movingNow() : heldNow(), P0 = moving ? movingNow().places[rimKind] : G.pos, L = glove ? leather(G, P0, G.nrm) : wristIn && !moving ? bareHand(G) : null, pos = L?.A ?? P0, nrm = L?.N ?? G.nrm, v0 = skinM.verts, idx = moving ? moveIdx[side] : heldIdx[side];
      if (moving) moveBase[side] = v0;
      const seen = cast && !glove ? castLook(G.look, (G as CastPoints).palm, driver ? look.skin : P.skin, tone.palm, G.skin) : G.look;
      for (let v = 0; v < G.n; v++) {
        let x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2]; const n = nrm ? [nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]] : [0, 1, 0], up = moving ? z : x * held.fd[0] + y * held.fd[1] + z * held.fd[2];
        if (swell) { x += n[0] * swell; y += n[1] * swell; z += n[2] * swell; }
        // (the OC Halo's yoke is thin and ends under the thumb: what a glove adds there lies on it, not in it)
        if (swell && !moving && rimKind === 'halo') { const q = [x, y, z]; offRim(real, rimKind, q, 0, 3); [x, y, z] = q; }
        // (under a sleeve the wrist is drawn in a little, so nothing of it comes through)
        const tuck = tuckAt(side, up); if (tuck) { const f = moving ? [0, 0, 1] : held.fd; x -= (x - f[0] * up) * tuck; y -= (y - f[1] * up) * tuck; z -= (z - f[2] * up) * tuck; }
        const p = wheelToCar(handToW(side, x, y, z)), m = handToW(side, n[0], n[1], n[2], true).applyQuaternion(qTilt), w = sm(-14, 24, up), part = G.part[v], c = part ? nail : base;
        skinM.pos.push(p.x, p.y, p.z); skinM.nrm.push(m.x, m.y, m.z); skinM.uv.push(...(overBare && herSkin ? PLAIN_UV : skinM.whiteUV)); skinM.lod.push(0.6, 0); skinM.bone.push(hb);
        for (let i = 0; i < 3; i++) skinM.col.push(c[i] * (glove ? 0.35 + 0.65 * G.look[v * 6] : wristIn ? seen[v * 6 + i] + (1 - seen[v * 6 + i]) * sm(6, 34, up) : seen[v * 6 + i]));
        if (driver && !glove) tones.push(skinM.verts - 1, part, G.look[v * 6], G.look[v * 6 + 1], G.look[v * 6 + 2], (G as CastPoints).palm[v], wristIn ? sm(6, 34, up) : 0);
        if (!moving) wristPts[side].push(x, y, z);
        if (w > 0.002) skinM.joints.push([skinM.verts - 1, [[hb, 1 - w], [fb, w]]]);
        handVerts.push(skinM.verts - 1); handAttr.push(G.look[v * 6 + 3], part ? P.shape.nail.tip : G.look[v * 6 + 4] * (glove ? 0.7 : 1), glove ? 0 : part, G.look[v * 6 + 5]);
      }
      // (this frame seen from outside is a left hand's: the right hand's triangles turn)
      const tri = cast && !moving ? supple(pos, G.idx, G.skinIdx, (v) => pos[v * 3] * held.fd[0] + pos[v * 3 + 1] * held.fd[1] + pos[v * 3 + 2] * held.fd[2]) : G.idx;
      for (let i = 0, e = glove ? G.skinIdx : G.idx.length; i < e; i += 3) idx.push(v0 + tri[i], v0 + tri[i + (side ? 1 : 2)], v0 + tri[i + (side ? 2 : 1)]);
    }
    handSpan[side][1] = skinM.verts;
    if (glove) continue;
    (P.rings.length || !cast || look.rings == null ? P.rings : BANDS).forEach((R, i) => {
      if ((R.hand === 'L') !== (side === 1)) return;
      const b = boneOf(real, rimKind, R.finger, R.joint), from = clothM.verts, i0 = clothM.idx.length;
      ring(clothM, hb, R, { o: [0, 1, 2].map((q) => b.o[q] + b.d[q] * b.l * R.at) as V3, d: b.d, n: b.n, round: roundOf(real, R), mm: 1 }, RING_DRIVE, i);
      const whole = Float32Array.from(clothM.pos.slice(from * 3)), own = R.kind === 'band' ? undefined : R; if (!own) offRim(real, rimKind, clothM.pos, from * 3, clothM.verts * 3); else { fitRing(real as RealHandsId, rimKind, R, clothM.pos, from * 3, clothM.verts * 3); pressRing(real as RealHandsId, rimKind, R, clothM.pos, from * 3, clothM.verts * 3); }   // (its underside, between the finger and the rim)
      const to = clothM.verts, p = Float32Array.from(clothM.pos.slice(from * 3)), n = Float32Array.from(clothM.nrm.slice(from * 3));
      for (let v = from; v < to; v++) { const k3 = (v - from) * 3, q = wheelToCar(handToW(side, p[k3], p[k3 + 1], p[k3 + 2])), m = handToW(side, n[k3], n[k3 + 1], n[k3 + 2], true).applyQuaternion(qTilt); [q.x, q.y, q.z].forEach((x, j) => { clothM.pos[v * 3 + j] = x; }); [m.x, m.y, m.z].forEach((x, j) => { clothM.nrm[v * 3 + j] = x; }); }
      if (!side) for (let q = i0; q < clothM.idx.length; q += 3) { const t = clothM.idx[q + 1]; clothM.idx[q + 1] = clothM.idx[q + 2]; clothM.idx[q + 2] = t; }
      ringSet.push({ side, finger: R.finger, joint: R.joint ?? 0, from, to, p, whole, n, own, laid: {} }); set.push([from, to]);
    });
  }
  /** how wide and how deep the real wrist is `up` mm above its crease, across the arm's own way (m) */
  /** a watch sits a little round the wrist, toward the thumb: its dial meets the driver's eyes with the hand on the rim (radians) */
  const WATCH_ROLL = 0.62;
  const wristAt = (up: number, roll = 0) => { const G = heldHand(real!, rimKind), f = new THREE.Vector3(...held!.fd), n = new THREE.Vector3(0, 1, 0).addScaledVector(f, -f.y).normalize(), t = new THREE.Vector3().crossVectors(n, f); if (t.x < 0) t.negate(); if (roll) { const n0 = n.clone(); n.multiplyScalar(Math.cos(roll)).addScaledVector(t, Math.sin(roll)); t.multiplyScalar(Math.cos(roll)).addScaledVector(n0, -Math.sin(roll)); } let hn = 0, ht = 0, p = new THREE.Vector3(); for (let v = 0; v < G.skin; v++) { p.set(G.pos[v * 3], G.pos[v * 3 + 1], G.pos[v * 3 + 2]); if (Math.abs(p.dot(f) - up) > 5) continue; hn = Math.max(hn, Math.abs(p.dot(n))); ht = Math.max(ht, Math.abs(p.dot(t))); } return { hn: hn / 1000, ht: ht / 1000 }; };
  /** the bracelet comes as a rounded box round the wrist: each of its points is drawn in to the wrist's own outline there, and the case stays as it is */
  const hugWrist = (M: MeshBuild, from: number, o: THREE.Vector3, n: THREE.Vector3, t: THREE.Vector3, fit: { hn: number; ht: number; thick: number }) => {
    const G = heldHand(real!, rimKind), up = HANDS[real!].watch!.up * 1000, f = new THREE.Vector3(...held!.fd), n0 = new THREE.Vector3(0, 1, 0).addScaledVector(f, -f.y).normalize(), t0 = new THREE.Vector3().crossVectors(n0, f), R = new Float32Array(48), B = R.length; if (t0.x < 0) t0.negate();
    const nn = n0.clone().multiplyScalar(Math.cos(WATCH_ROLL)).addScaledVector(t0, Math.sin(WATCH_ROLL)), tt = t0.clone().multiplyScalar(Math.cos(WATCH_ROLL)).addScaledVector(n0, -Math.sin(WATCH_ROLL)), p = new THREE.Vector3(), thumb = t.dot(handToW(1, 1, 0, 0, true).applyQuaternion(qTilt)) < 0 ? -1 : 1;
    const bin = (a: number) => ((a / (2 * Math.PI)) * B + B) % B;
    for (let v = 0; v < G.skin; v++) { p.set(G.pos[v * 3], G.pos[v * 3 + 1], G.pos[v * 3 + 2]); if (Math.abs(p.dot(f) - up) > 11) continue; const x = p.dot(tt), y = p.dot(nn), i = Math.round(bin(Math.atan2(x, y))) % B; R[i] = Math.max(R[i], Math.hypot(x, y) / 1000); }
    for (let i = 0; i < B; i++) if (!R[i]) R[i] = Math.max(R[(i + 1) % B], R[(i + B - 1) % B]);
    const S = R.map((_, i) => Math.max(R[i], (R[(i + 1) % B] + R[i] + R[(i + B - 1) % B]) / 3)), gap = fit.thick * 0.35, HT = fit.ht + gap, HN = fit.hn + gap, rc = Math.min(HT, HN) * 0.42;
    for (let v = from; v < M.verts; v++) {
      p.set(M.pos[v * 3], M.pos[v * 3 + 1], M.pos[v * 3 + 2]).sub(o); const x = p.dot(t) * thumb, y = p.dot(n), l = Math.hypot(x, y), a = Math.atan2(x, y), w = sm(0.78, 1.15, Math.abs(a)); if (!w || l < 1e-4) continue;
      const cx = Math.abs(x) / l, cy = Math.abs(y) / l; let lo = 0, hi = HT + HN;   // (how far out the box is, that way)
      for (let q = 0; q < 18; q++) { const m = (lo + hi) / 2, u = cx * m - (HT - rc), z = cy * m - (HN - rc), inside = cx * m <= HT && cy * m <= HN && !(u > 0 && z > 0 && Math.hypot(u, z) > rc); if (inside) lo = m; else hi = m; }
      const b = bin(a), i = Math.floor(b), r = S[i % B] + (S[(i + 1) % B] - S[i % B]) * (b - i) + gap + 0.0003, d = Math.min(0, r - lo) * w;
      M.pos[v * 3] += (t.x * thumb * x + n.x * y) / l * d; M.pos[v * 3 + 1] += (t.y * thumb * x + n.y * y) / l * d; M.pos[v * 3 + 2] += (t.z * thumb * x + n.z * y) / l * d;
    }
  };
  const watchFit = (id: HandsId) => { const W = HANDS[id].watch!, w = wristAt(W.up * 1000, WATCH_ROLL); return { hn: w.hn + 0.0004, ht: w.ht + 0.0004, r: W.r, band: W.band, thick: W.thick }; };
  for (const side of [0, 1]) {
    const bone = side * 3 + 2;
    if (real) break;
    if (look.slim) { slimHand(bone, side); continue; }
    if (look.shaped && !scarRim) {
      // (Chad's hands, from his fourth take: the same grip and reach, every part a rounded form that runs into the next: the
      // back of the hand, the palm's heel, four fingers side by side round the rim with a knuckle's rise on each, the thumb)
      const P = (s: [number, number], x: [number, number], z: [number, number], e = 3) => fistBlock(skinM, bone, side, s, x, z, handC, 0.002 * k, 0.68, 1, [(s[1] - s[0]) / 6, (x[1] - x[0]) / 6, (z[1] - z[0]) / 5], e);
      P([-HW * 0.98, HW * 0.98], [-xi - tP * 1.1, xi + tO * 0.64], [zi - 0.014 * k, zi + tB], 3.4);
      P([-HW * 0.96, HW * 0.96], [-xi - tP * 1.15, -xi + 0.001], [palmZ0, zi + tB * 0.8], 3.2);
      const fw = (2 * HW) / 4;
      for (let q = 0; q < 4; q++) {
        // (the little finger, at the end away from the thumb, thinner and shorter; each a touch wider than its share, so that
        // neighbours meet in a crease)
        const s0 = -HW + q * fw - 0.0007, s1 = s0 + fw + 0.0014, sm = [0.0036, 0.001, 0, 0.0012][q] * k;
        P([s0, s1], [xi - 0.016 * k, xi + tO - sm], [-zi - tF * 0.8 + sm, zi + tB - 0.0004 * k - sm], 2.9);
        P([s0 + 0.0008, s1 - 0.0008], [tipX0 + sm * 2, xi + tO - 0.002 - sm], [-zi - tF, -zi + 0.0005], 2.6);
      }
      P([HW - 0.042 * k, HW + 0.027 * k], [-xi - 0.0225 * k, -xi], [-0.004, zi + 0.0165 * k], 2.6);
      continue;
    }
    // the back of the hand over the driver's side of the rim
    fistBlock(skinM, bone, side, [-HW, HW], [-xi - tP, xi + tO - 0.001], [zi, zi + tB], handC, 0.008 * k);
    // the fingers over the outer edge and round behind it (their tips' block a little narrower)
    fistBlock(skinM, bone, side, [-HW + 0.001, HW - 0.001], [xi, xi + tO], [-zi - tF + 0.001, zi + tB - 0.002], handC, 0.008 * k);
    fistBlock(skinM, bone, side, [-HW + 0.004, HW - 0.004], [tipX0, xi + tO - 0.002], [-zi - tF, -zi], handC, 0.006 * k);
    // the palm on the inner side, and the thumb along the inner face toward twelve
    fistBlock(skinM, bone, side, [-HW + 0.002, HW - 0.002], [-xi - tP, -xi], [palmZ0, zi + tB - 0.002], handC, 0.006 * k);
    if (scarRim) fistBlock(skinM, bone, side, [HW - 0.016 * k, HW + 0.022 * k], [-xi - 0.019 * k, -xi], [-0.003, zi + 0.012 * k], handC, 0.007 * k);
    else fistBlock(skinM, bone, side, [HW - 0.018 * k, HW + 0.027 * k], [-xi - 0.022 * k, -xi], [-0.003, zi + 0.015 * k], handC, 0.007 * k);
    // rings: a gold band across the fingers' block (the index and middle fingers)
    if (look.rings != null) for (const s0 of [0.006, -0.014]) fistBlock(metalM, bone, side, [s0 * k, s0 * k + 0.007 * k], [xi + tO - 0.004, xi + tO + 0.002], [-0.01, zi + 0.004], look.rings, 0.002, 0.3);
  }

  // ---- the bones and the reach (hands.ts's, for block arms)
  const L1 = 0.31 * k, L2 = 0.285 * k;
  const sides = [0, 1].map((side) => {
    const sh = side ? GRIP.left.shoulder : GRIP.right.shoulder;
    const shoulder0: V3 = [sh.x, sh.y, sh.z];
    const shoulderR: V3 = [room === undefined ? sh.x : side ? Math.max(sh.x, EYE.x - room - ROOM_SHOULDER) : Math.min(sh.x, EYE.x + room + ROOM_SHOULDER), sh.y, sh.z];
    const pole: V3 = side ? [-0.45, -1, -0.15] : [0.45, -1, -0.15];
    const upper = new THREE.Bone(), fore = new THREE.Bone(), hand = new THREE.Bone();
    upper.name = `upper${side}`; fore.name = `fore${side}`; hand.name = `hand${side}`;
    group.add(upper, fore, hand);
    return { side, shoulder0, shoulderR, pole, upper, fore, hand, wristW: HF[side].wristW, up: HF[side].back.clone(), bindFore: new THREE.Quaternion(), bindForeDir: new THREE.Vector3(), bindUpper: new THREE.Quaternion(), bindUpperDir: new THREE.Vector3(), E0: new THREE.Vector3(), S0: new THREE.Vector3(), W0: new THREE.Vector3() };
  });
  const basis = (dir: THREE.Vector3, up: THREE.Vector3) => {
    const y = dir.clone().normalize(), x = up.clone().sub(y.clone().multiplyScalar(up.dot(y))).normalize(), z = new THREE.Vector3().crossVectors(x, y);
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  };
  // the off-wheel poses (hands.ts POSES): where the wrist goes, which way the hand points and its back faces
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();
  const basisOf = (a: THREE.Vector3, b: THREE.Vector3) => { const x = a.clone().normalize(), z = new THREE.Vector3().crossVectors(x, b).normalize(), y = new THREE.Vector3().crossVectors(z, x); return new THREE.Matrix4().makeBasis(x, y, z); };
  const lenC = HF.map((h) => h.knuckles.clone().sub(h.wristC).normalize()), backC = HF.map((h) => h.back.clone());
  const poseFor = (side: number, wrist: THREE.Vector3, len: THREE.Vector3, back: THREE.Vector3, wave: boolean) => {
    const quat = new THREE.Quaternion().setFromRotationMatrix(basisOf(len, back).multiply(basisOf(lenC[side], backC[side]).invert()));
    const pos = wrist.clone().sub(HF[side].wristC.clone().sub(WHEEL_AT).applyQuaternion(quat));
    return { side, pos, quat: quat.multiply(qTilt), wave, axis: len.clone() };
  };
  const near = o.near ?? 0;
  const POSES: Record<Exclude<HandPose, 'wheel'>, ReturnType<typeof poseFor>> = {
    knee: poseFor(0, new THREE.Vector3(-0.12, 0.9, -0.42), V(0.1, -0.5, -0.86), V(0.05, 0.86, -0.5), false),
    // (a look at the watch, the Focus ability: the picture's closed hand comes off the rim toward the driver's eyes as it lies, the back of the hand and the dial to them already.
    // The block style's turn of the wrist, V(0.8, 0.35, -0.49) with the back V(0.25, 0.34, 0.9), bent the picture's wrist between its two bones and drew its skin out in streaks)
    // (in a car whose glass is near the wheel is near too and the hand large on it already: there it comes a little way only. At 10 cm its forearm pointed at the eye, the cuff a white disc)
    watch: poseFor(1, HF[1].wristC.clone().add(new THREE.Vector3(EYE.x, EYE.y, EYE.z).sub(HF[1].wristC).normalize().multiplyScalar(near ? 0.03 : 0.1)).add(near ? new THREE.Vector3(0.005, 0.012, 0) : new THREE.Vector3(0.02, 0.03, 0)), lenC[1], backC[1], false),
    wave: poseFor(1, new THREE.Vector3(-0.58, 1.02, -0.4), V(-0.1, 0.95, -0.3), V(0.85, 0.2, 0.5), true),
    // an ability used (owner, 2026-12-28: "like 🫸"): the palm flat and away from the driver, the fingers up, driven forward in one move
    // (beside the picture's hands, owner-refs/images/chatgpt-launch-2026-12-28/04-open-push.png: the hand nearer the driver on the same line of sight, so it and its sleeve are as large in
    // the view as in the owner's picture of it, and the forearm comes up from the lower corner short and thick instead of reaching out long and thin)
    // (a car whose glass is near, the Rovente and the OC Hypercar, has brought the hand in already: there it is no nearer than in the others. But the block style's place there is in
    // front of the driver, low: this larger hand stood over the speed readout, its sleeve across the left half of the wheel. It goes to the left of the readout, a little higher, and a
    // touch nearer the driver: PUSH_NEAR)
    push: poseFor(1, new THREE.Vector3(EYE.x, EYE.y, EYE.z).lerp(new THREE.Vector3(-0.6 + 1.05 * near, 0.955 - 0.35 * near, -0.57 + near), Math.min(1, (PUSH_NEARER * (EYE.z + 0.57)) / (EYE.z + 0.57 - near))).add(near ? PUSH_NEAR : new THREE.Vector3(0.03, 0.02, 0)), V(0.06, 0.97, -0.14), V(0.12, 0.12, 0.98), false),
    // Cops & Robbers' paint mitt: the hand up beside the rim, over the dash and under the windscreen's lower edge, its
    // back up and its fingers ahead
    splash: poseFor(0, SPLASH_WRIST, SPLASH_LEN, SPLASH_BACK, false),
  };
  // what the right hand wears, square to the hand in that pose: its -z along the fingers, its +y out of the back
  const worn = new THREE.Group();
  {
    const P = POSES.splash, z = SPLASH_LEN.clone().negate(), y = SPLASH_BACK.clone().addScaledVector(z, -SPLASH_BACK.dot(z)).normalize(), x = new THREE.Vector3().crossVectors(y, z);
    const inv = P.quat.clone().invert(), grip = HF[0].grip.clone().sub(WHEEL_AT).applyQuaternion(qTiltInv);
    worn.position.copy(grip);
    worn.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)).premultiply(inv);
    sides[0].hand.add(worn);
  }
  const off = sides.map(() => ({ t: 0, goal: 0, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), wave: false, push: false, shove: 0, axis: new THREE.Vector3(0, 1, 0), key: null as MoveKey | null, fresh: false }));
  let lastT = performance.now(), wavePhase = 0;
  const Z = new THREE.Vector3(0, 0, 1), dq = new THREE.Quaternion(), twistQ = new THREE.Quaternion(), wq = new THREE.Quaternion(), tmpQ = new THREE.Quaternion(), waveQ = new THREE.Quaternion();
  const wristV = new THREE.Vector3(), Sv = new THREE.Vector3(), Ev = new THREE.Vector3(), vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), early = {} as ArmStep;
  const wristA: V3 = [0, 0, 0], stepPole: V3 = [0, 0, 0], ik = { shoulder: [0, 0, 0] as V3, elbow: [0, 0, 0] as V3 };
  const gripRel = HF.map((h) => h.grip.clone().sub(WHEEL_AT).applyQuaternion(qTiltInv));
  const sunPts = Array.from({ length: SUN_PTS }, () => new THREE.Vector3());
  // getting out and back in (hands-step.ts): the step now, how far each hand has opened off the rim, the hand's frame (along it, out of
  // its back) from its bone's, and the palm's middle from the wrist (a block fist rests on its fingers)
  let step: ArmStep | null = null;
  const shoulders = [new THREE.Vector3(), new THREE.Vector3()];      // (where they are, also of an arm that is not drawn: tests/getout-arms.mjs)
  const opened = [0, 0], inHand = HF.map((_, i) => qTiltInv.clone().multiply(handBasis(lenC[i], backC[i], new THREE.Quaternion()))), outOfHand = inHand.map((q) => q.clone().invert());
  const palm: [number, number] = real || look.slim ? [0.07 * k, 0.026 * k] : [0.02 * k, 0.09 * k], frameQ = new THREE.Quaternion(), poleV = new THREE.Vector3();
  const pose = (angle: number, bind: boolean, dtIn?: number) => {
    const now = performance.now();
    const dt = bind ? 0 : dtIn !== undefined ? (Number.isFinite(dtIn) ? Math.min(0.1, Math.max(0, dtIn)) : 0) : Math.min(0.1, (now - lastT) / 1000);
    lastT = now;
    wavePhase += dt * 13.8;
    wq.setFromAxisAngle(Z, angle).premultiply(qTilt);
    for (const s of sides) {
      const of = off[s.side];
      const rate = of.push ? (of.goal ? PUSH_UP : 0.4) : 0.3; of.t += Math.max(-dt / rate, Math.min(dt / rate, of.goal - of.t));
      const kk = of.t * of.t * (3 - 2 * of.t);
      s.hand.position.copy(WHEEL_AT).lerp(of.pos, kk); s.hand.quaternion.copy(wq).slerp(of.quat, of.push ? Math.min(1, kk * 1.6) : kk);
      // (a push: the palm comes up close, and once it is there it is shoved forward, a little past where it stays)
      if (of.push) { of.shove = of.goal ? (of.t >= 1 ? Math.min(1, of.shove + dt / 0.13) : of.shove) : Math.max(0, of.shove - dt / 0.3); const b = (1 - (1 - (1 - of.shove) ** 3) - 0.35 * Math.sin(Math.PI * of.shove) * of.shove) * kk; s.hand.position.z += 0.11 * b; s.hand.position.y -= 0.025 * b; }
      if (of.wave && kk > 0) s.hand.quaternion.premultiply(waveQ.setFromAxisAngle(of.axis, Math.sin(wavePhase) * 0.35 * kk));
      dq.copy(s.hand.quaternion).multiply(qTiltInv);
      // As one hand reaches twelve o'clock, tuck that elbow under its shoulder and
      // let the wrist take more of the turn. Never move the fist relative to the rim.
      const side = s.side ? -1 : 1;
      // The wrist is at the crown at 1.05 rad. If the hand travels past twelve
      // and down the opposite side, let the elbow open again as it descends.
      const raised = o.roundTach ? Math.max(0, 1 - Math.abs(side * angle - 1.05) / 0.5) : 0;
      const tuck = raised * raised * (3 - 2 * raised) * (1 - kk);
      // (a real wrist leaves the hand further out than a block's: that elbow comes in under the body, so the forearm passes between
      // the round dial's needle and the turn's distance, and hides neither)
      s.pole[0] = side * (0.45 - tuck * (0.45 + (real ? lay[0] : 0)));
      const wrist = wristV.copy(s.wristW).lerp(HF[s.side].heel, tuck).applyQuaternion(s.hand.quaternion).add(s.hand.position);
      wristA[0] = wrist.x; wristA[1] = wrist.y; wristA[2] = wrist.z;
      reach(bind ? s.shoulder0 : s.shoulderR, wristA, L1, L2, s.pole, BEND, ik);
      const S = Sv.set(ik.shoulder[0], ik.shoulder[1], ik.shoulder[2]), E = Ev.set(ik.elbow[0], ik.elbow[1], ik.elbow[2]);
      if (s.side === 1 && room !== undefined && !bind) armRoom(S, wrist, E, EYE.x - room);
      if (step) {
        // the shoulder where the body has taken it, the hand on its way between its stops and never further out than the arm is
        // long, the elbow from where the seat has it
        poleV.copy(E).sub(S).normalize(); withBody(S, step); vA.copy(wrist).sub(s.hand.position).applyQuaternion(tmpQ.copy(s.hand.quaternion).invert());
        // (the far hand lets go of the wheel that much sooner on the way out, FAR_LEAD: this arm is larger in the view than the block style's)
        let st = step; if (s.side === 0 && !step.back) { st = Object.assign(early, step); st.turn = Math.min(1, step.turn + FAR_LEAD); }
        // (the wrist's way to its first stop and back sets out from where the block style has the wrist on the wheel, PIC_WAY: the same way through the door as that arm's)
        if (picAt) wrist.addScaledVector(vC.copy(picAt[s.side]).applyQuaternion(s.hand.quaternion), -sm(0, PIC_WAY, offWheel(s.side, st)));
        opened[s.side] = stepHand(s.side, st, palm, wrist, frameQ.copy(s.hand.quaternion).multiply(inHand[s.side]), poleV);
        const far = vB.copy(wrist).sub(S).length(), over = far / (L1 + L2) - BEND; if (over > 0) wrist.copy(S).addScaledVector(vB, (BEND + GIVE * (1 - Math.exp(-over / GIVE))) * (L1 + L2) / far);
        s.hand.quaternion.copy(frameQ).multiply(outOfHand[s.side]); s.hand.position.copy(wrist).sub(vA.applyQuaternion(s.hand.quaternion));
        dq.copy(s.hand.quaternion).multiply(qTiltInv);
        S.toArray(ik.shoulder); wrist.toArray(wristA); poleV.toArray(stepPole);
        reach(ik.shoulder, wristA, L1, L2, stepPole, 1, ik); E.fromArray(ik.elbow);
      }
      const fdir = vA.copy(wrist).sub(E).normalize(), udir = vB.copy(E).sub(S).normalize();
      if (bind) {
        s.bindFore.copy(basis(fdir, s.up)); s.bindForeDir.copy(fdir);
        s.bindUpper.copy(basis(udir, s.up)); s.bindUpperDir.copy(udir);
        s.S0.copy(S); s.E0.copy(E); s.W0.copy(wrist);
      }
      const swing = tmpQ.setFromUnitVectors(s.bindForeDir, fdir);
      const tw = 2 * Math.atan2(dq.x * fdir.x + dq.y * fdir.y + dq.z * fdir.z, dq.w);
      const twist = twistQ.setFromAxisAngle(fdir, tw * (0.5 - 0.35 * tuck));
      s.fore.position.copy(E); s.fore.quaternion.copy(twist).multiply(swing).multiply(s.bindFore);
      shoulders[s.side].copy(S); s.upper.position.copy(S); s.upper.quaternion.setFromUnitVectors(s.bindUpperDir, udir).multiply(s.bindUpper);
      const o3 = s.side * 3;
      sunPts[o3].copy(gripRel[s.side]).applyQuaternion(s.hand.quaternion).add(s.hand.position);
      sunPts[o3 + 1].copy(wrist); sunPts[o3 + 2].copy(E);
    }
  };
  pose(0, true);
  group.updateMatrixWorld(true);

  // ---- the arms in the bind pose: blocks along the upper arm and the forearm, their backs to the hand's back
  /** (`fine`: cut as finely as a block of this width and depth, so a slimmer cuff has the same strips) */
  /** a block from a to b (car frame, bind), w across, d front to back, its back (+z) toward `up`; `cut` (m): its sides
   *  cut across at about that spacing along its length */
  const limb = (M: MeshBuild, bone: number, a: THREE.Vector3, b: THREE.Vector3, w: number, d: number, up: THREE.Vector3, color: number, r: number, rough = 0.72, cut = 0, taper?: [number, number], edge?: number, dome = 0, fine: [number, number] = [w, d]) => {
    const dir = b.clone().sub(a), len = dir.length(); dir.divideScalar(len);
    const z = up.clone().sub(dir.clone().multiplyScalar(up.dot(dir))).normalize(), x = new THREE.Vector3().crossVectors(dir, z);
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, dir, z));
    const c = a.clone().add(b).multiplyScalar(0.5);
    const v0 = M.verts, soft = !!look.shaped;
    M.box(bone, [c.x, c.y, c.z], [w, len, d], color, { r, seg: soft ? 2 : seg, q, rough, taperX: taper, taperZ: taper, div: soft ? [0.011 * w / fine[0], cut > 0 ? cut : len, 0.011 * d / fine[1]] : cut > 0 ? [0, cut, 0] : undefined, edge: soft ? undefined : edge });
    // (a round sleeve and wrist: the block's square section drawn in to an oval, never wider than the block was)
    if (soft) for (let v = v0; v < M.verts; v++) {
      const P3 = new THREE.Vector3(M.pos[v * 3] - c.x, M.pos[v * 3 + 1] - c.y, M.pos[v * 3 + 2] - c.z), y0 = P3.dot(dir), f = taper ? taper[0] + (taper[1] - taper[0]) * (y0 / len + 0.5) : 1, a = (w / 2) * f, b = (d / 2) * f, u = P3.dot(x) / a, vv = P3.dot(z) / b;
      const m = Math.max(Math.abs(u), Math.abs(vv)), pn = Math.pow(Math.abs(u) ** 2.5 + Math.abs(vv) ** 2.5, 1 / 2.5); if (m < 1e-4) continue;
      // (along the block's four corners its bevel lay a millimetre deep under the round of the sleeve, and the cuff or the wrist inside showed through that groove in single pixels: owner's review, 2026-12-28)
      const end = sm(0.05, 0.5, Math.abs(M.nrm[v * 3] * dir.x + M.nrm[v * 3 + 1] * dir.y + M.nrm[v * 3 + 2] * dir.z)), g = (m > 0.9 ? 1 + (m - 1) * end : m) / pn, p = c.clone().addScaledVector(dir, y0).addScaledVector(x, u * g * a).addScaledVector(z, vv * g * b);
      [p.x, p.y, p.z].forEach((q, i) => { M.pos[v * 3 + i] = +q.toFixed(6); });
      const e = Math.abs(M.nrm[v * 3] * dir.x + M.nrm[v * 3 + 1] * dir.y + M.nrm[v * 3 + 2] * dir.z); if (e > 0.9) continue;
      const nn = x.clone().multiplyScalar((Math.sign(u) * Math.abs(u) ** 1.5) / a).addScaledVector(z, (Math.sign(vv) * Math.abs(vv) ** 1.5) / b).normalize();
      M.nrm[v * 3] = nn.x; M.nrm[v * 3 + 1] = nn.y; M.nrm[v * 3 + 2] = nn.z;
    }
    // (`dome`: that end, -1 at a and 1 at b, drawn in to a round elbow, so neither sleeve shows a cut end where they meet)
    if (soft && dome) for (let v = v0; v < M.verts; v++) {
      const P3 = new THREE.Vector3(M.pos[v * 3], M.pos[v * 3 + 1], M.pos[v * 3 + 2]).sub(c), y0 = P3.dot(dir), e = Math.max(0, len / 2 - dome * y0) / r; if (e > 1.001) continue;
      const R = Math.min(w, d) * 0.5, h = Math.min(1, e), ph = (1 - h) * Math.PI * 0.42, across = P3.clone().addScaledVector(dir, -y0), n0 = new THREE.Vector3(M.nrm[v * 3], M.nrm[v * 3 + 1], M.nrm[v * 3 + 2]), side = across.clone().normalize();
      const p = c.clone().addScaledVector(dir, dome * (len / 2 - R * (1 - Math.sin(ph)))).addScaledVector(across, Math.cos(ph)), flat = Math.abs(n0.dot(dir)) > 0.9;
      const n = flat ? n0.clone().multiplyScalar(0.8).addScaledVector(side, 0.25 * across.length() / R).normalize() : side.multiplyScalar(Math.cos(ph)).addScaledVector(dir, dome * Math.sin(ph)).normalize();
      [p.x, p.y, p.z].forEach((q, i) => { M.pos[v * 3 + i] = +q.toFixed(6); }); M.nrm[v * 3] = n.x; M.nrm[v * 3 + 1] = n.y; M.nrm[v * 3 + 2] = n.z;
    }
  };
  // (the forearm about 16 % slimmer than step 4's 0.064 x 0.06, the upper arm 8 %: the owner's go-ahead, 2026-12-06, on
  // "the forearms read as long pale planks and cover more of the GT's dials")
  // The long sleeve's cloth gathers at the elbow and hangs under the forearm. Flat block faces in full sun otherwise read
  // as one white slab from the seat (round 2's shorter wheel lock, 2026-12-14: the right sleeve's spread fell to 18).
  // Vertex tone only: no vertices, no draw calls. Darkest at the elbow, the cloth's own colour at the cuff,
  // and the underside a little darker than the top.
  const foldShade = (M: MeshBuild, from: number, a: THREE.Vector3, dir: THREE.Vector3, len: number, up: THREE.Vector3) => {
    for (let i = from; i < M.verts; i++) {
      const t = Math.min(1, Math.max(0, ((M.pos[i * 3] - a.x) * dir.x + (M.pos[i * 3 + 1] - a.y) * dir.y + (M.pos[i * 3 + 2] - a.z) * dir.z) / len));
      const under = M.nrm[i * 3] * up.x + M.nrm[i * 3 + 1] * up.y + M.nrm[i * 3 + 2] * up.z < -0.3 ? 0.78 : 1;
      const f = (0.64 + 0.36 * t) * under;
      M.col[i * 3] *= f; M.col[i * 3 + 1] *= f; M.col[i * 3 + 2] *= f;
    }
  };
  /** her lace along a straight part of the arm: places down it (m from a), half its width and its depth at each */
  const laceTube = (bone: number, a: THREE.Vector3, dir: THREE.Vector3, up: THREE.Vector3, rows: [number, number, number][], shade: (t: number) => number, cuff = false) => {
    const z = up.clone().addScaledVector(dir, -up.dot(dir)).normalize(), x = new THREE.Vector3().crossVectors(dir, z), F = { base: 0, u: 1 }, n = high ? 28 : 16, c = rgb(TONES.skin), lace = rgb(TONES.lace);
    const at = (t: number, w: number, d: number, q: number): V3 => { const p = a.clone().addScaledVector(dir, t).addScaledVector(x, Math.cos(q) * w).addScaledVector(z, Math.sin(q) * d); return [p.x, p.y, p.z]; };
    const axis = (p: V3): V3 => { const o = a.clone().addScaledVector(dir, new THREE.Vector3(...p).sub(a).dot(dir)); return [o.x, o.y, o.z]; };
    const under = (j: number, m: number) => 1 - 0.2 * Math.max(0, -Math.sin((j / m) * Math.PI * 2));
    put(clothM, F, rows.map(([t, w, d]) => Array.from({ length: n + 1 }, (_, j) => at(t, w, d, ((j % n) / n) * Math.PI * 2))), { bone, wrapJ: true, about: axis, rough: 0.7, uvij: (i, j) => [KIND.lace + j / n, rows[i][0] * 6.3], color: (i, j) => mulc(c, shade(rows[i][0]) * under(j, n)) });
    if (!cuff) return;
    // the cuff: a corded edge and, past it over the hand, the scallops
    const [t1, w, d] = rows[rows.length - 1], sc = high ? 14 : 8, m = sc * 4, foot = (u: number) => 0.02 + 0.26 * (1 - Math.sqrt(Math.max(0, 1 - (u * 0.98) ** 2))), end = (j: number) => 1 - foot(j % 4 === 0 ? 1 : 2 * ((j / 4) % 1) - 1), vs = [0, 0.35, 1];
    put(clothM, F, vs.map((v) => Array.from({ length: m + 1 }, (_, j) => at(t1 + 0.021 * k * v * end(j), w + 0.0012 + 0.0016 * v, d + 0.0012 + 0.0016 * v, ((j % m) / m) * Math.PI * 2))), { bone, wrapJ: true, about: axis, rough: 0.7, uvij: (i, j) => [KIND.border + j / 16, vs[i] * end(j) + 0.004], color: (_i, j) => mulc(c, 0.9 * under(j, m)) });
    put(clothM, F, ([[-0.003, 0.0006], [-0.0016, 0.0034], [0.0016, 0.0034], [0.003, 0.0012]] as const).map(([v, o]) => Array.from({ length: n + 1 }, (_, j) => at(t1 + v * k, w + o, d + o, ((j % n) / n) * Math.PI * 2))), { bone, wrapJ: true, about: axis, rough: 0.7, color: (i, j) => mulc(lace, (i === 0 || i === 3 ? 0.78 : 1) * under(j, n)) });
  };
  /** a bare forearm: the hand's own arm carried on to the elbow, from just inside where the hand's skin ends */
  /** beside a bare arm's picture: how much of each of the forearm's own points is drawn while the picture holds the wheel (0 inside the picture's arm, to 1 where the picture has run out) */
  const picIn = new Map<number, number>();
  const realForearm = (side: number, bone: number, arm?: { elbow: THREE.Vector3; fore: THREE.Vector3; upper: THREE.Vector3; to: number }, fill?: MeshBuild) => {
    const c = herSkin ? rgb(TONES.skin) : [1, 1, 1] as [number, number, number], R = held!.arm, F = { base: 0, u: 1 };
    const row = (r: V3[], i: number, f = foreRow(i) * (1 - (1 - lay[1]) * sm(0, 3, i))) => { const m = [0, 1, 2].map((q) => r.reduce((t, p) => t + p[q], 0) / r.length); return Array.from({ length: r.length + 1 }, (_, j): V3 => { const p = r[j % r.length], w = wheelToCar(handToW(side, m[0] + (p[0] - m[0]) * f, m[1] + (p[1] - m[1]) * f, m[2] + (p[2] - m[2]) * f)); return [w.x, w.y, w.z]; }); };
    // (under a bare arm's picture, picture-hands.ts: this forearm is what the picture's skin runs out into. There it is as wide as the picture's arm, and stays that much wider
    // on up the arm; from the wrist to there it grows to that, never wider than what covers it. owner, 2026-12-28: "arms look way too skinny")
    const pb = pic?.bare?.[side], pw = pic?.bareWide?.[side];
    const P = R.map((r, i) => row(r, i)), rowOf: number[] = [];
    const under: number[] = [];
    if (pb && pw) {
      // (how wide each ring is as the seat sees it, and how far up the arm from the picture's wrist)
      const eye = new THREE.Vector3(EYE.x, EYE.y, EYE.z), mid = (r: V3[]) => r.slice(0, -1).reduce((t, p) => t.add(new THREE.Vector3(...p)), new THREE.Vector3()).divideScalar(r.length - 1), M0 = P.map(mid), w0 = wheelToCar(handToW(side, 0, 0, 0)), ax = M0[M0.length - 1].clone().sub(M0[0]).normalize(), fs = R.map((_, i) => foreRow(i) * (1 - (1 - lay[1]) * sm(0, 3, i)));
      const at = P.map((r, i) => { const across = new THREE.Vector3().crossVectors(M0[i].clone().sub(eye), ax).normalize(), d = r.map((p) => new THREE.Vector3(...p).sub(M0[i]).dot(across)); return { up: M0[i].clone().sub(w0).dot(ax), wide: Math.max(...d) - Math.min(...d) }; });
      const near = at.reduce((b, a) => (Math.abs(a.up - pb[1]) < Math.abs(b.up - pb[1]) ? a : b)), kB = (pw[1] * 0.985) / near.wide;
      R.forEach((r, i) => { const a = at[i], g = Math.min(1 + (kB - 1) * sm(0, pb[0], a.up), a.up < pb[1] ? ((pw[0] + (pw[1] - pw[0]) * sm(pb[0], pb[1], a.up)) * (0.9 + 0.085 * sm(pb[0], pb[1], a.up))) / a.wide : 9); P[i] = row(r, i, fs[i] * g); under.push(sm(pb[0] - 0.005, pb[1] - 0.008, a.up)); });
      // (and on the picture's arm's own middle line there, as the seat sees it: the two were up to a centimetre apart, and the picture's dots hung beside this arm. From the
      // wrist it comes onto that line, keeps it while the picture runs out, and is back on its own a hand's length further up)
      const pm = pic!.bareMid?.[side];
      if (pm) {
        const fore = picPlace(side).fore, m0 = new THREE.Vector3(...pm[0]).applyMatrix4(fore), m1 = new THREE.Vector3(...pm[1]).applyMatrix4(fore);
        P.forEach((r, i) => {
          const a = at[i], want = m0.clone().lerp(m1, Math.min(1.6, Math.max(-0.6, (a.up - pb[0]) / (pb[1] - pb[0])))), c = mid(r), look = c.clone().sub(eye).normalize(), d = want.sub(c); d.addScaledVector(look, -d.dot(look)).multiplyScalar(sm(pb[0] * 0.3, pb[0], a.up) * (1 - sm(pb[1], pb[1] + 0.11, a.up)));
          P[i] = r.map((p): V3 => [p[0] + d.x, p[1] + d.y, p[2] + d.z]);
        });
      }
    }
    // (a man's bare one starts a little further down, just inside the hand's skin: Chad's moving hand has a notch in its edge there that only a cuff ever covered)
    if ((arm && man && cast) || fill) { P.unshift(row(R[0].map((p) => p.map((x, q) => x - held!.fd[q] * (fill ? 28 : 15)) as V3), 0, 0.94)); if (under.length) under.unshift(0); }
    const bend: number[] = P.map(() => 0);
    // (hers goes on through the elbow into the upper arm as one skin, bent between the two bones: it was two parts, and a hard step showed there in a short sleeve)
    if (arm) {
      const E = arm.elbow, fd = arm.fore, turn = new THREE.Quaternion().setFromUnitVectors(fd, arm.upper), far = (r: V3[]) => { const c = [0, 1, 2].map((q) => r.slice(0, -1).reduce((t, p) => t + p[q], 0) / (r.length - 1)); return (c[0] - E.x) * fd.x + (c[1] - E.y) * fd.y + (c[2] - E.z) * fd.z; };
      while (P.length > 2 && far(P[P.length - 1]) < 0.034 * k) P.pop(); bend.length = P.length; const last = P[P.length - 1], d0 = far(last), c = E.clone().addScaledVector(fd, d0), off = last.map((p) => new THREE.Vector3(...p).sub(c)), fore = off.map((v) => v.clone().addScaledVector(fd, -v.dot(fd))), up = fore.map((v) => v.clone().applyQuaternion(turn));
      const at = (o: THREE.Vector3, D: THREE.Vector3, d: number, w: number, g: number) => { P.push(fore.map((v, j): V3 => { const q = v.clone().lerp(up[j], w); q.setLength(v.length() * g).add(o).addScaledVector(D, d); return [q.x, q.y, q.z]; })); bend.push(w); };
      at(E, fd, 0.018 * k, 0.18, 1.005); at(E, fd, 0, 0.5, 1.015); at(E, arm.upper, -0.018 * k, 0.82, 1.03); at(E, arm.upper, -0.036 * k, 1, 1.05);
      // (everybody else's goes on to fill a sleeve of their own size: the arm above the elbow is the thicker one)
      const g = cast ? (man ? 1.3 : 1.2) : 1.12; at(E, arm.upper, -0.075 * k, 1, cast ? 1 + (g - 1) * 0.72 : 1.09); at(E, arm.upper, -arm.to, 1, g);
    }
    const mid = P.map((r) => [0, 1, 2].map((q) => r.slice(0, -1).reduce((t, p) => t + p[q], 0) / (r.length - 1)) as V3);
    const v0 = put(fill ?? skinM, F, P, { bone, wrapJ: true, rough: 0.6, about: (p) => { let b = mid[0], d = 1e9; for (const q of mid) { const e = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2; if (e < d) { d = e; b = q; } } return b; }, color: (i) => { rowOf.push(i); return c; } });
    if (fill) return;   // (Chad's wrist under his watch, for getting out: a piece of its own, below)
    if (cast && wristIn) faceAsForearm(side, v0, rowOf);
    // (the rings from the wrist to where the picture's skin begins to run out are inside the picture's arm and not drawn while it holds the wheel: its wrist is its own shape.
    // From there on this arm comes in on the screen's dots as the picture goes out on them, a few millimetres sooner so that no dot is left to neither)
    if (under.length) for (let v = v0; v < skinM.verts; v++) { const u = under[rowOf[v - v0]] ?? 1; if (u < 1) picIn.set(v, u); }
    if (arm) for (let v = v0; v < skinM.verts; v++) { const w = bend[rowOf[v - v0]]; if (w > 0) skinM.mix.push([v, bone - 1, w]); }
  };
  // ---- what the others wear at the wrist, on the wrist itself: round it, a hair off the skin (or off the sleeve, when it is over one)
  const wristFrame = (side: number) => { const f = new THREE.Vector3(...held!.fd), n = new THREE.Vector3(0, 1, 0).addScaledVector(f, -f.y).normalize(), t = new THREE.Vector3().crossVectors(n, f); if (t.x < 0) t.negate(); return { f, n, t, side }; };
  /** how far out the wrist is all the way round, `up` m above its crease (48 places from the back of it toward the thumb, m); `over`: a sleeve's half sizes */
  const wristOutline = (side: number, up: number, half: number, over: [number, number] | null) => {
    const { f, n, t } = wristFrame(side), B = 48, R = new Float32Array(B), P = wristPts[side];
    if (over) return Array.from(R, (_, i) => { const a = (i / B) * Math.PI * 2; return 1 / Math.pow(Math.abs(Math.sin(a) / over[0]) ** 2.5 + Math.abs(Math.cos(a) / over[1]) ** 2.5, 1 / 2.5); });
    for (let i = 0; i < P.length; i += 3) { const u = (P[i] * f.x + P[i + 1] * f.y + P[i + 2] * f.z) / 1000; if (Math.abs(u - up) > half + 0.003) continue; const x = P[i] * t.x + P[i + 1] * t.y + P[i + 2] * t.z, y = P[i] * n.x + P[i + 1] * n.y + P[i + 2] * n.z, b = Math.round((Math.atan2(x, y) / (2 * Math.PI)) * B + B) % B; R[b] = Math.max(R[b], Math.hypot(x, y) / 1000); }
    // (a place no point of the skin fell in is between its neighbours; then evened, never inside the skin)
    for (let k = 0; k < B; k++) for (let i = 0; i < B; i++) if (!R[i]) { const a = R[(i + 1) % B], c = R[(i + B - 1) % B]; if (a && c) R[i] = (a + c) / 2; else if (k > 2) R[i] = a || c; }
    return Array.from(R, (r, i) => Math.max(r, (R[(i + 1) % B] + 2 * r + R[(i + B - 1) % B]) / 4));
  };
  /** a band round the wrist: `wide` along the arm, `thick` off it, its section a flat strip with soft edges, or (`round`) a bangle's rod */
  const roundWrist = (M: MeshBuild, bone: number, side: number, up: number, wide: number, thick: number, over: [number, number] | null, gap: number, color: number, rough: number, round = 0) => {
    const { f, n, t } = wristFrame(side), R = wristOutline(side, up, wide / 2, over), B = R.length, H = wide / 2, prof: [number, number][] = round ? Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return [Math.cos(a) * H, thick / 2 + Math.sin(a) * thick / 2]; }) : [[-H, 0], [-H, thick * 0.6], [-H * 0.88, thick], [H * 0.88, thick], [H, thick * 0.6], [H, 0]];   // (its underside lies on the wrist)
    const P = (u: number, r: number, i: number): V3 => { const a = ((i % B) / B) * Math.PI * 2, q = R[i % B] + gap + r, m = f.clone().multiplyScalar((up + u) * 1000).addScaledVector(t, Math.sin(a) * q * 1000).addScaledVector(n, Math.cos(a) * q * 1000), w = wheelToCar(handToW(side, m.x, m.y, m.z)); return [w.x, w.y, w.z]; };
    const at = (u: number, i: number) => P(u, thick / 2, i), c = rgb(color);
    for (let q = 0; q < (round ? 1 : prof.length - 1); q++) { const rows = round ? prof : [prof[q], prof[q + 1]]; let near = 0; put(M, { base: 0, u: 1 }, rows.map(([u, r]) => Array.from({ length: B + 1 }, (_, i) => P(u, r, i))), { bone, wrapJ: true, rough, about: (p) => { let d = 1e9, b: V3 = p; for (near = 0; near < B; near++) { const a = at(0, near), e = (a[0] - p[0]) ** 2 + (a[1] - p[1]) ** 2 + (a[2] - p[2]) ** 2; if (e < d) { d = e; b = a; } } return b; }, color: () => c }); }
    return { f, n, t, R };
  };
  /** a low case on the band: an outline (`e` 2 round, more squarer) from `h0` to `h1` off the wrist's middle line, its top a little domed in */
  const caseOn = (M: MeshBuild, bone: number, side: number, up: number, roll: number, along: number, across: number, e: number, h0: number, h1: number, color: number, rough: number, lip = 0.0009) => {
    const { f, n, t } = wristFrame(side), N = 28, ny = n.clone().multiplyScalar(Math.cos(roll)).addScaledVector(t, Math.sin(roll)), tx = t.clone().multiplyScalar(Math.cos(roll)).addScaledVector(n, -Math.sin(roll)), c = rgb(color);
    const P = (h: number, g: number, j: number): V3 => { const a = ((j % N) / N) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), l = 1 / Math.pow(Math.abs(x) ** e + Math.abs(y) ** e, 1 / e), m = f.clone().multiplyScalar((up + x * l * (along - g)) * 1000).addScaledVector(tx, y * l * (across - g) * 1000).addScaledVector(ny, h * 1000), w = wheelToCar(handToW(side, m.x, m.y, m.z)); return [w.x, w.y, w.z]; };
    const mid = f.clone().multiplyScalar(up * 1000).addScaledVector(ny, (h0 - 0.004) * 1000), o = wheelToCar(handToW(side, mid.x, mid.y, mid.z)), about = (): V3 => [o.x, o.y, o.z];
    for (const rows of [[[h0, 0], [h1 - lip, 0]], [[h1 - lip, 0], [h1, lip]], [[h1, lip], [h1, along * 0.98]]]) put(M, { base: 0, u: 1 }, rows.map(([h, g]) => Array.from({ length: N + 1 }, (_, j) => P(h, Math.min(g, Math.min(along, across) * 0.98), j))), { bone, wrapJ: true, about, rough, color: () => c });
    return { f, tx, ny, P: (x: number, y: number, h: number) => { const m = f.clone().multiplyScalar((up + x) * 1000).addScaledVector(tx, y * 1000).addScaledVector(ny, h * 1000), w = wheelToCar(handToW(side, m.x, m.y, m.z)); return [w.x, w.y, w.z] as V3; } };
  };
  /** how high the band's outer face is where the case sits */
  const topAt = (R: number[], roll: number) => { const i = (roll / (Math.PI * 2)) * R.length, a = Math.floor(i); return R[a % R.length] + (R[(a + 1) % R.length] - R[a % R.length]) * (i - a); };
  /** Danny's on its woven strap, Chadaline's gold one on fine mesh, the driver's on a plain bracelet: a round dress watch of our own, no maker's; a dark band's is
   *  squarer, a screen. The band, the case and its foot are one mesh with the sleeves (arm-detail.ts makes them metal or cloth) */
  const wristWatch = (side: number, bone: number, w: NonNullable<ArmLook['watch']> & { strap?: 'woven' | 'mesh'; body?: number }, over: [number, number] | null, ride: number) => {
    const dark = !w.strap && new THREE.Color(w.band).getHSL({ h: 0, s: 0, l: 0 }).l < 0.2, K = man ? 1 : w.strap ? 0.93 : 0.86, up = 0.024 * k + ride, roll = WATCH_ROLL * 0.75, M = dark || w.strap ? clothM : metalM, v0 = clothM.verts, { R } = roundWrist(M, bone, side, up, 0.0155 * K, w.strap ? 0.0017 : 0.0024, over, 0.0005, w.band, w.strap === 'woven' ? 0.85 : 0.3), top = topAt(R, roll);
    if (w.strap) made(v0, side, true, w.strap === 'mesh' ? CLOTH.mesh : CLOTH.strap);
    // (the case is flat and the wrist is round: its foot goes down to where the wrist falls away under its edge)
    const v1 = clothM.verts, body = w.body ?? w.band, e = dark ? 4.5 : 2, a = (dark ? 0.0185 : w.strap ? 0.0188 : 0.0175) * K, b = (dark ? 0.0155 : w.strap ? 0.0188 : 0.0175) * K, h = top + (w.strap ? 0.0056 : 0.0064), B = caseOn(M, bone, side, up, roll, a, b, e, top - 0.0035, h, body, 0.28, w.strap ? 0.0017 : 0.0012);
    const bit = (m: MeshBuild, q: V3[][], c: [number, number, number], rough: number) => put(m, { base: 0, u: 1 }, q, { bone, about: B.P(0, 0, top - 0.02), rough, color: () => c });
    if (w.strap) {
      // (two bars where the strap meets the case, and the winding knob on the hand's side)
      const c = rgb(body); for (const g of [-1, 1]) bit(M, [[0.0078, top + 0.0002], [0.0071, top + 0.0023], [-0.0071, top + 0.0023], [-0.0078, top + 0.0002]].map(([x, z]) => [B.P(x * K, g * a * 0.86, z), B.P(x * K, g * (a + 0.002), z - 0.0012)]), c, 0.25);
      bit(M, [[-0.0015, 0.0012], [-0.0009, 0.0036], [0.0009, 0.0036], [0.0015, 0.0012]].map(([y, z]) => [B.P(-a * 0.97, y, top + z), B.P(-a - 0.0017, y, top + z)]), c, 0.25);
      made(v1, side, true, CLOTH.polished);
    }
    const C = caseOn(clothM, bone, side, up, roll, a - (w.strap ? 0.0019 : 0.0024), b - (w.strap ? 0.0019 : 0.0024), e, h - 0.0005, h + 0.0005, w.face, 0.25, 0.0003); if (dark) return;
    // its two hands at ten past ten
    const ink = rgb(0x23252b), hand = (ang: number, l: number, wd: number, z: number, r0 = -0.0015, c = ink) => { const x = Math.cos(ang), y = Math.sin(ang), q = (s: number, r: number) => C.P(x * r - y * s, y * r + x * s, h + z); bit(clothM, [[q(-wd, r0), q(wd, r0)], [q(-wd * 0.6, l), q(wd * 0.6, l)]], c, 0.4); };
    if (w.strap) { const m = rgb(w.strap === 'mesh' ? 0x9a7a2c : 0x4d525b); for (let i = 0; i < 12; i++) hand((i * Math.PI) / 6, a * 0.84, i % 3 ? 0.0003 : 0.00048, 0.00062, a * (i % 3 ? 0.76 : 0.68), m); }
    hand(1.05, a * 0.5, w.strap ? 0.00055 : 0.0007, 0.0007); hand(-1.05, a * 0.68, w.strap ? 0.0004 : 0.0005, 0.0009);
    worn2[side].push([up * 1000 - 7.8 * K, up * 1000 + 7.8 * K]);
  };
  /** Kate's: a thin soft band with a slim screen lying along the arm's round */
  const fitnessBand = (side: number, bone: number, w: { band: number; face: number }, over: [number, number] | null, ride: number) => {
    const up = 0.026 * k + ride, roll = WATCH_ROLL * 0.75, { R } = roundWrist(clothM, bone, side, up, 0.0125, 0.002, over, 0.0004, w.band, 0.7), top = topAt(R, roll); if (w.face === w.band) return; /* (a plain leather one) */ caseOn(clothM, bone, side, up, roll, 0.0078, 0.0148, 4, top - 0.0025, top + 0.0034, w.band, 0.5); caseOn(clothM, bone, side, up, roll, 0.0056, 0.0122, 4, top + 0.003, top + 0.0038, w.face, 0.25, 0.0003);
  };
  /** what each stretch of the sleeves' mesh is made of, and where the skin goes in under something on each arm (mm up from the wrist): arm-detail.ts */
  const stuff: { from: number; to: number; side: number; fore: boolean; kind: number }[] = [], worn2: [number, number][][] = [[], []];
  const made = (from: number, side: number, fore: boolean, kind: number) => { stuff.push({ from, to: clothM.verts, side, fore, kind }); };
  const sl = look.sleeve, foreW = 0.054 * k * bulk * lay[1], foreD = 0.05 * k * bulk * lay[1], upW = 0.072 * k * bulk, upD = 0.068 * k * bulk;
  // (the forearm's long block is cut across every 3 cm: at full lock one forearm lies across the wheel's face, and the
  // suite's wheel-centre check reads the arms' vertices over the centre; uncut, the block had none between its ends)
  const foreCut = 0.03 * k;
  // Keep jacket volume at the elbow but follow the narrower wrist at the round
  // tach. A straight sleeve crosses the needle and the outer display at lock.
  const taper: [number, number] | undefined = o.roundTach ? [1, 0.83] : undefined;
  const sleeveW = foreW + 0.008 + (pic?.grow ?? 0), sleeveD = foreD + 0.008 + (pic?.grow ?? 0);
  const cuffW = sleeveW * (taper?.[1] ?? 1), cuffD = sleeveD * (taper?.[1] ?? 1);
  // Leave the shirt inside the sleeve and the bomber ribbing proud of the taper.
  const inset = taper ? (slimCuff ? 0.0028 : real ? 0.005 : 0.002) : 0.006, inset0 = 0.006, ribInset = taper ? -0.002 : 0.004;
  // (Chad getting out of the car, as arms.ts has it for the block style until the hands work gave him this builder: the suit's full sleeve and the wrist under his watch, step-skin.ts.
  // His sleeve at the wheel is the picture's, `grow` wider than the block style's: out of the seat it is the same sleeve as there, so each of its forearm's points goes by that much less)
  const wristM = new MeshBuild(skinM.whiteUV), wrists: number[][] = [], full: Sleeve[] = [];
  for (const s of sides) {
    const sideL = s.side === 1, fb = s.side * 3 + 1, ub = s.side * 3;
    const fd = s.W0.clone().sub(s.E0).normalize(), ud = s.E0.clone().sub(s.S0).normalize(), lenF = s.W0.distanceTo(s.E0);
    const at = (t: number) => s.E0.clone().addScaledVector(fd, t);          // along the forearm from the elbow (m)
    const W1 = at(lenF + 0.014 * k), E1 = at(-0.03 * k);                       // (the forearm runs into the back of the hand)
    const hers = herSkin ? TONES.skin : 0xffffff;   // (white: the skin mesh's material carries the tone, or the gloves')
    // (a diamond watch on this wrist: the sleeve and its cuff ride up the arm off it, as they do on a reach for the wheel)
    const gems = look.watch?.diamonds && (look.watch.side === 'L') === sideL ? look.watch : null, pc0 = pic?.cuff[s.side] ?? null, cu = pic?.cuffUp?.[s.side] ?? 0, pc = pc0 ? [pc0[0] + cu, pc0[1] + cu] : null, up = pc ? (sl.cuff != null ? pc[1] : pc[0]) - 0.006 * k : gems && sl.kind === 'long' ? (real ? 0.056 : 0.052) * k : real ? 0.012 * k : 0;   // (pc: the picture's cuff, from where to where on this arm)
    // the forearm: the sleeve to the wrist, or skin
    if (look.lace) {
      // (her forearm: rounded at the elbow, fullest a little below it, slim at the wrist)
      const L = lenF - (real ? 0.031 : 0.012) * k, R = (s: number) => at2([[-0.1, 0.012], [-0.08, 0.022], [-0.04, 0.029], [0.05, 0.031], [0.25, 0.0315], [0.5, 0.0285], [0.75, 0.0235], [1, real ? 0.0225 : 0.0205]], s) * k, n = high ? 13 : 9;
      const rows = [-0.1, -0.08, -0.04, ...Array.from({ length: n }, (_, i) => i / (n - 1))].map((s): [number, number, number] => [s * L, R(s), R(s) * 0.92]);
      laceTube(fb, s.E0, fd, s.up, rows, (t) => 0.72 + 0.26 * Math.min(1, Math.max(0, t / (0.6 * L))), true);
      if (!real) limb(skinM, fb, at(L - 0.012 * k), at(lenF + 0.02 * k), 0.0385 * k, 0.035 * k, s.up, hers, 0.009 * k);
    } else if (sl.kind === 'long') {
      const v0 = clothM.verts; if (real === 'chad') { full.push({ from: v0, to: 0, e: s.E0, f: fd, l: lenF, u: ud, m: s.S0.distanceTo(s.E0), was: (sleeveW - (pic?.grow ?? 0)) / sleeveW }); if (bareSkin) { const w0 = wristM.verts; realForearm(s.side, fb, undefined, wristM); foldIn(wristM, w0, s.E0, fd, wrists); } }
      limb(clothM, fb, E1, at(lenF - 0.006 * k - up), sleeveW, sleeveD, s.up, sl.color, real ? 0.0035 : 0.011 * k, 0.72, real ? E1.distanceTo(at(lenF - 0.006 * k - up)) / 8.5 : foreCut, taper, sl.edge, -1);
      foldShade(clothM, v0, E1, fd, lenF, s.up); made(v0, s.side, true, CLOTH.weave); worn2[s.side].push([(up - 0.006 * k) * 1000 - (sl.cuff != null ? 0 : -12 * k), 999]);
      const v1 = clothM.verts;
      // (it goes 12 mm in under the sleeve and narrows there: 30 mm of it lay so close under the cloth that it showed along the sleeve's outline in white dots)
      if (sl.cuff != null) limb(clothM, fb, at(lenF - (real ? 0.012 : 0.03) * k - up), at(pc ? lenF - pc[0] : lenF + 0.006 * k - up), cuffW - inset, cuffD - inset, s.up, sl.cuff, real ? 0.0025 : 0.008 * k, 0.72, 0, real ? [0.92, 1] : undefined, undefined, 0, [sleeveW - inset0, sleeveD - inset0]);
      made(v1, s.side, true, CLOTH.shirt); const v2 = clothM.verts;
      if (sl.rib != null) limb(clothM, fb, at(lenF - 0.034 * k - up), at(lenF - 0.004 * k - up), cuffW - ribInset, cuffD - ribInset, s.up, sl.rib, real ? 0.003 : 0.009 * k, 0.9, 0, undefined, undefined, 0, [sleeveW - 0.004, sleeveD - 0.004]);
      made(v2, s.side, true, CLOTH.rib);
      if (!real) limb(skinM, fb, at(lenF - 0.03 * k - up), W1, foreW - 0.006, foreD - 0.006, s.up, hers, 0.009 * k);
    } else if (real) realForearm(s.side, fb, one ? { elbow: s.E0, fore: fd, upper: ud, to: s.S0.clone().addScaledVector(ud, -0.03).distanceTo(s.E0.clone().addScaledVector(ud, 0.035 * k)) * (sl.kind === 'none' ? 1 : 0.52) - (sl.kind === 'none' ? 0.035 : 0.025) * k } : undefined);
    else limb(skinM, fb, E1, W1, foreW, foreD, s.up, hers, 0.01 * k, 0.72, foreCut);
    // the upper arm: the sleeve's length on it (the shoulder end is out of view from the seat)
    const S1 = s.S0.clone().addScaledVector(ud, -0.03), E2 = s.E0.clone().addScaledVector(ud, 0.035 * k), lenU = S1.distanceTo(E2);
    const atU = (t: number) => S1.clone().addScaledVector(ud, t);
    if (look.lace) {
      const n = high ? 9 : 6, rows = [...Array.from({ length: n }, (_, i) => i / (n - 1)).map((v): [number, number] => [v * (lenU - 0.03 * k), (0.038 - 0.0075 * v) * k]), [lenU - 0.014 * k, 0.0265 * k], [lenU - 0.004 * k, 0.017 * k]] as [number, number][];
      laceTube(ub, S1, ud, s.up, rows.map(([t, w]) => [t, w, w * 0.96]), (t) => 0.96 - 0.24 * Math.min(1, Math.max(0, t / lenU)));
    } else if (sl.kind === 'long') {
      const u0 = clothM.verts;
      limb(clothM, ub, S1, E2, upW + 0.008, upD + 0.008, s.up, sl.color, 0.012 * k, 0.72, 0, look.shaped ? [1, 0.8] : undefined, sl.edge, 1);
      foldShade(clothM, u0, E2, ud.clone().negate(), lenU, s.up); made(u0, s.side, false, CLOTH.weave);              // (the elbow's fold, from the other side)
    }
    else if (sl.kind === 'fur') {
      limb(clothM, ub, S1, atU(lenU * 0.62), upW + 0.05 * k, upD + 0.05 * k, s.up, sl.color, 0.024 * k, 0.95);
      if (!cast) limb(skinM, ub, atU(lenU * 0.5), E2, upW, upD, s.up, hers, 0.011 * k);
    } else if (sl.kind === 'none') { if (!cast) limb(skinM, ub, S1, E2, upW, upD, s.up, hers, 0.011 * k); }
    else {
      const cut = lenU * (sl.kind === 'rolled' ? 0.58 : 0.48);
      limb(clothM, ub, S1, atU(cut), upW + 0.006, upD + 0.006, s.up, sl.color, 0.011 * k);
      limb(clothM, ub, atU(cut - (sl.kind === 'rolled' ? 0.03 : 0.018) * k), atU(cut + 0.004), upW + 0.016, upD + 0.016, s.up, sl.color, 0.012 * k);
      if (!(real && one)) limb(skinM, ub, atU(cut - 0.01), E2, upW - 0.002, upD - 0.002, s.up, hers, 0.011 * k);
    }
    if (full.length) full[full.length - 1].to = clothM.verts;
    // an outfit's trims: rings round the sleeve, and a pair of studs on the back of it, toward the driver's eyes
    if (sl.kind === 'long') for (const t of look.trims ?? []) {
      const fore = t.part === 'fore', dir = fore ? fd : ud, M = t.metal && !look.watch?.diamonds ? metalM : clothM;   // (Chad's arms stay two draw calls)
      const p = (x: number) => fore ? at(lenF - x * k - up) : s.E0.clone().addScaledVector(ud, -x * k);
      const mid = (t.from + t.to) / 2, f = 1 + ((taper?.[1] ?? 1) - 1) * Math.min(1, Math.max(0, 1 - (mid * k + up) / lenF));
      const w = (fore ? sleeveW * f : upW + 0.008) + t.grow, d = (fore ? sleeveD * f : upD + 0.008) + t.grow;
      if (!t.studs) { const [a, b] = fore ? [p(t.from), p(t.to)] : [p(t.to), p(t.from)]; limb(M, fore ? fb : ub, a, b, w + (real ? 0.0012 : 0), d + (real ? 0.0012 : 0), s.up, t.color, real ? 0.0009 : Math.min(0.006, a.distanceTo(b) * 0.3), t.metal ? 0.3 : 0.6); continue; }
      if (cast && fore && t.from < 0.045 && [look.watch, look.fitBand].some((w) => w && (w.side === 'L') === sideL)) continue;   // (no studs under a watch)
      const n = s.up.clone().addScaledVector(dir, -s.up.dot(dir)).normalize(), x = new THREE.Vector3().crossVectors(dir, n);
      for (const e of [-1, 1]) {
        const c = p(t.from).addScaledVector(n, d / 2 + 0.0008).addScaledVector(x, e * 0.0105 * k);
        limb(M, fore ? fb : ub, c.clone().addScaledVector(dir, -0.0042 * k), c.clone().addScaledVector(dir, 0.0042 * k), 0.0084 * k, 0.004, s.up, t.color, 0.0018, 0.2);
      }
    }
    // the watch and the bangle at the wrist (the watch's face on the back of the wrist, toward the driver's eyes), sized
    // over what is under them: on a long sleeve the band was the sleeve's own size, its faces in the sleeve's planes, and
    // the two fought in the depth buffer (owner, 2026-12-06, a gold watch on a white sleeve: "fix the flicker")
    const wristW = sl.kind === 'long' ? cuffW : foreW, wristD = sl.kind === 'long' ? cuffD : foreD;
    const mine = (x?: { side: 'L' | 'R' }) => !!x && (x.side === 'L') === sideL;
    /** what a band `w` wide, `x` up from the wrist, goes round: the cuff, and an outfit's ribbing and trims on it where they are the thicker */
    const cloth = (x: number, w: number): [number, number] | null => { if (sl.kind !== 'long') return null; let g = sl.rib != null ? Math.max(0, -ribInset) : 0; for (const t of look.trims ?? []) if (t.part === 'fore' && !t.studs && Math.min(t.from, t.to) * k < x + w / 2 && Math.max(t.from, t.to) * k > x - w / 2) g = Math.max(g, t.grow + 0.0012 + sleeveW * (1 - (taper?.[1] ?? 1)) * Math.min(1, (((t.from + t.to) / 2) * k + up) / lenF)); return [(cuffW + g) / 2, (cuffD + g) / 2]; };
    // (beside a picture's hand: round the picture's own wrist, which is its width there across and three quarters of that from back to front, and where the picture wears it)
    const picWide = pic ? pic.watchWide ?? pic.bareWide?.[s.side]?.[0] ?? pic.wide?.[s.side]?.[0] ?? null : null;
    const picOver = (_at: number): [number, number] | null => (picWide ? [picWide / 2 + 0.0008, picWide * 0.4 + 0.0008] : null), picRide = (at: number) => (pic && picWide ? (pic.watchUp ?? 0.006) - at * k : null);
    if (gems) {
      // the dial on the back of the wrist, toward the driver's eyes, close behind the hand
      const n = s.up.clone().sub(fd.clone().multiplyScalar(s.up.dot(fd))).normalize(), t = new THREE.Vector3().crossVectors(fd, n); if (real) n.applyAxisAngle(fd, WATCH_ROLL * -Math.sign(t.dot(handToW(s.side, 1, 0, 0, true).applyQuaternion(qTilt))) * -1), t.crossVectors(fd, n); const o = at(lenF - (pic ? pic.watchUp ?? (pc ? pc[0] - 0.0125 : 0.03) : real ? HANDS[real].watch?.up ?? 0.03 : 0.0225 * k)),   // (beside a picture's hand: against its cuff, where the picture wears it)
      v = (p: THREE.Vector3): V3 => [p.x, p.y, p.z], v0 = clothM.verts, thin = up ? 0.003 : 0, w0 = real ? watchFit(real) : null, wf = w0 ? { ...w0, hn: w0.hn + 0.0015 } : null;   // (a millimetre and a half higher off the picture's wrist, which is a little fuller than the hand's it was sized on)
      diamondWatch(clothM, fb, { o: v(o), a: v(fd), n: v(n), t: v(t) }, real ? wf! : { hn: foreD / 2 - thin + 0.0006, ht: foreW / 2 - thin + 0.0006, r: 0.0205 * k, band: 0.0205 * k, thick: 0.0034 * k }, DRIVE, gems.band, gems.face);
      if (real) hugWrist(clothM, v0, o, n, t, wf!);
      set.push([v0, clothM.verts]); if (real) { const W = watchFit(real), c = HANDS[real].watch!.up; worn2[s.side].push([(c - W.band / 2) * 1000, (c + W.band / 2) * 1000]); }
    } else if (cast && mine(look.watch)) wristWatch(s.side, fb, look.watch!, picOver(0.024) ?? cloth(0.024 * k, 0.018), picRide(0.024) ?? up);
    else if (mine(look.watch)) {
      const w = look.watch!;
      limb(metalM, fb, at(lenF - 0.034 * k), at(lenF - 0.014 * k), wristW + 0.008, wristD + 0.008, s.up, w.band, 0.005, 0.3);
      const c = at(lenF - 0.024 * k).addScaledVector(s.up.clone().sub(fd.clone().multiplyScalar(s.up.dot(fd))).normalize(), wristD / 2 + 0.006);
      limb(clothM, fb, c.clone().addScaledVector(fd, -0.012 * k), c.clone().addScaledVector(fd, 0.012 * k), 0.026 * k, 0.008, s.up, w.face, 0.004, 0.3);
    }
    if (cast && mine(look.fitBand)) fitnessBand(s.side, fb, look.fitBand!, picOver(0.026) ?? cloth(0.026 * k, 0.014), picRide(0.026) ?? up);
    else if (mine(look.fitBand)) {
      // (a thin fitness band and its small screen, both in the cloth's mesh: on bare arms the only thing in it)
      const w = look.fitBand!, n = s.up.clone().sub(fd.clone().multiplyScalar(s.up.dot(fd))).normalize(), c = at(lenF - 0.027 * k), o = c.clone().addScaledVector(n, wristD / 2 + 0.004), o2 = c.clone().addScaledVector(n, wristD / 2 + 0.0068);
      limb(clothM, fb, at(lenF - 0.034 * k), at(lenF - 0.02 * k), wristW + 0.007, wristD + 0.007, s.up, w.band, 0.004);
      limb(clothM, fb, o.clone().addScaledVector(fd, -0.0085 * k), o.clone().addScaledVector(fd, 0.0085 * k), 0.03 * k, 0.008, s.up, w.band, 0.003);
      limb(clothM, fb, o2.clone().addScaledVector(fd, -0.0058 * k), o2.clone().addScaledVector(fd, 0.0058 * k), 0.022 * k, 0.0034, s.up, w.face, 0.001);
    }
    if (overBare) {
      // (the glove ends in its own strap, as on foot: the race glove's is dark with a silver band on it, the Santa Ana's a turned leather edge. Narrower beside a watch or a band)
      const santa = look.gloves === SANTA_GLOVE, wide = gems || mine(look.watch) || mine(look.fitBand) || mine(look.bangle) ? 0.0085 : 0.0155, end = held!.arm[0].reduce((t, p) => t + p[0] * held!.fd[0] + p[1] * held!.fd[1] + p[2] * held!.fd[2], 0) / held!.arm[0].length / 1000 + 0.0085 - wide / 2;
      roundWrist(clothM, fb, s.side, end, wide, 0.0022, null, 0.0003, santa ? 0x6b4228 : 0x2c2e38, santa ? 0.5 : 0.55);
      if (!santa) roundWrist(clothM, fb, s.side, end, wide * 0.4, 0.0031, null, 0.0003, 0xb9c0ca, 0.35);
    }
    if (pic) { /* (the picture wears none) */ } else if (cast && mine(look.bangle)) roundWrist(metalM, fb, s.side, 0.022 * k + up, 0.0042, 0.0026, cloth(0.022 * k, 0.005), 0.0012, look.bangle!.color, 0.3, 1);
    else if (mine(look.bangle)) limb(metalM, fb, at(lenF - 0.03 * k), at(lenF - 0.02 * k), wristW + 0.012, wristD + 0.012, s.up, look.bangle!.color, 0.004, 0.3);
  }

  // ---- the meshes: the skin (its colour the material's, for setTone), the cloth, the metal
  const bones = sides.flatMap((s) => [s.upper, s.fore, s.hand]);
  const skeleton = new THREE.Skeleton(bones);
  const bindIdentity = new THREE.Matrix4();
  const sunU = sunUniform(), rotU = armRotUniform(), worldU = worldUniform(), outU = { value: 0 }, skinU = { value: 0 };
  const skinMat = new THREE.MeshStandardMaterial({ color: bareSkin ? look.skin : look.gloves!, vertexColors: true, roughness: bareSkin ? 0.66 : 0.55, envMapIntensity: 0.6 });
  // (the finished hands leave out the skin their own seat never shows, under the tips; a slimmer hand cut from them can show a sliver of it: the far skin's inner side closes it)
  if (cast) { skinMat.side = THREE.DoubleSide; skinMat.shadowSide = THREE.BackSide; }
  // (Luna: one skin, one way of drawing it, for her hands and for what shows through the lace: the colour is in the points, and the
  // material is the lace's own. Until 2026-12-22 her hands were plain paint, more orange than her face and brick red at night)
  if (herSkin) { skinMat.color.setHex(0xffffff); skinMat.map = lunaTile(); laced(skinMat, false); }
  // (beside a bare arm's picture the game's own skin is the picture's forearm's tone, so that the one runs out into the other unseen, and the hand that leaves the wheel is the colour of the one that held it)
  if (pic?.skin && bareSkin && !herSkin) skinMat.color.setRGB(pic.skin[0], pic.skin[1], pic.skin[2]);
  if (real) handSkin(skinMat);
  if (real === 'chad' && bareSkin) { stepSkin(skinMat, skinU); fullSleeve(skinMat, skinU); }
  // (the skin's and the cloth's own detail, on every look but the Low one)
  const fine = high && !!held, bareFine = fine && !glove, weave: Weave | null = fine && !look.lace && sl.kind === 'long' ? weaveOf(look) : null;
  const mapT = bareFine ? armMap({ kn: held!.kn, tendon: HANDS[real!].shape.tendon, vein: Math.min(1, HANDS[real!].shape.vein * 1.8), soft: HANDS[real!].soft ?? 0, wrist: wristAt(0).ht * 1000 }) : null;
  if (mapT) { const c = new THREE.Color(driver ? look.skin : HANDS[real!].skin), l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b, deep = Math.min(1, Math.max(0, (0.42 - l) / 0.38)); skinDetail(skinMat, { map: mapT, hair: HAIR[real!] ?? 0, hairTone: 0x2a1a12, deep, rough: man ? 1 : 0.8, female: !man }); }
  skinMat.userData.bareSkin = bareSkin;   // (cabin-light.ts darkSkin: the darker it is, the more of the cabin's own light it gets at night)
  const clothMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: sl.rough ?? 0.82, envMapIntensity: 0.5, map: look.lace ? lunaTile() : null });
  if (look.lace) laced(clothMat, false);
  if (full.length) fullSleeve(clothMat, skinU);
  if (weave) clothDetail(clothMat, weave, paleOf(new THREE.Color(sl.color)) < 0.5);
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.3, metalness: 0.85 });
  // (a near-black sleeve keeps the dark cloth's fill: hands-sun.ts paleOf reads the material's albedo)
  if (sl.kind !== 'none') clothMat.userData.albedo = new THREE.Color(sl.color);
  // (the stones' glint: with the wheel, and a slow drift of its own: the light in a moving car is never still, and stones that flash only with the wheel were dull on a straight)
  let glintT = 0; const glint = { value: 0 }, still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (set.length) {
    // the watch is in the sleeves' mesh: how rough and how metal each part is comes from its vertices (`aLod`: the cloth's own
    // 0.82 and 0; polished metal; 2 and over a cut stone, the fraction the facet's own phase), and as the wheel turns a
    // glint runs over the stones, a few facets at a time, still when it is still (and always, with reduced motion). In the
    // Low look the toon shader has no roughness or metal of its own: there the facets' tones and the glint are the sparkle
    for (let v = 0; v < clothM.verts; v++) if (!set.some(([a, b]) => v >= a && v < b)) { clothM.lod[v * 2] = clothMat.roughness; clothM.lod[v * 2 + 1] = 0; }
    let stones = false, rich = false; for (let v = 1; v < clothM.verts * 2; v += 2) { const y = clothM.lod[v]; if (y > 1.5) stones = true; else if (y > 1) rich = true; }
    if (look.lace) patch(clothMat, 'gemsL', (sh) => {
      // (over her lace, whose own drawing says what is rough and what is metal: the rings say it after that, just before the light is worked out)
      sh.uniforms.uGlint = glint;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aLod;\nvarying vec2 vLod;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLod = aLod;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vLod;\nuniform float uGlint;')
        .replace('#include <lights_physical_fragment>', 'if ( vLod.y > 0.5 ) { roughnessFactor = vLod.x; metalnessFactor = vLod.y > 1.5 ? 0.3 : vLod.y > 1.0 ? 0.92 : vLod.y; lunaS = 1.0; }\n#include <lights_physical_fragment>')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + GLINT + RICHES);
    });
    // (a plain gold ring or a watch with no stones: the same, without the glint)
    else patch(clothMat, stones ? (rich ? 'gemsR' : 'gems') : 'gold', (sh) => {
      if (stones) sh.uniforms.uGlint = glint;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aLod;\nvarying vec2 vLod;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLod = aLod;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vLod;' + (stones ? '\nuniform float uGlint;' : ''))
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vLod.x;')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vLod.y > 1.5 ? 0.3 : vLod.y > 1.0 ? 0.92 : vLod.y;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (stones ? GLINT + (rich ? RICHES : '') : ''));
    });
  }
  /** which of each side's two hands is drawn: the triangles after the arms' own */
  const shown = [false, false]; let handGeo: THREE.BufferGeometry | null = null, clothGeo: THREE.BufferGeometry | null = null;
  /** (picture-hands.ts) the picture's hands on the wheel: each side's share of the hand with fingers (1: all of it, as before the picture has come), and the sides the picture has all of */
  const picShare = { value: new THREE.Vector2(1, 1) }, pictured = [false, false], PIC_TURN = 0.35, PUSH_TURN = 0.07, openShare = { value: 0 }, openSide = [false, false]; let picture: PictureHands | null = null, skinMesh: THREE.SkinnedMesh | null = null, skinIdle = false, skinDrawn = false;
  const showHands = () => { const ix = handGeo!.index!, a = ix.array as Uint16Array; let k = skinM.idx.length; for (const s of [0, 1]) { const l = openSide[s] ? [] : shown[s] ? moveIdx[s] : pictured[s] ? [] : heldIdx[s]; a.set(l, k); k += l.length; } ix.needsUpdate = true; handGeo!.setDrawRange(0, k);
    if (picture) { picture.show(picShare.value.x < 1, picShare.value.y < 1); picture.open?.show(openShare.value > 0); skinIdle = k === 0; if (skinMesh) skinMesh.visible = !(skinIdle && skinDrawn); } };
  const handIndex = (g: THREE.BufferGeometry) => {
    const n = skinM.idx.length + [0, 1].reduce((t, s) => t + Math.max(heldIdx[s].length, moveIdx[s].length), 0), a = skinM.verts > 65535 ? new Uint32Array(n) : new Uint16Array(n), at = new Float32Array(skinM.verts * 4);
    a.set(skinM.idx); g.setIndex(new THREE.BufferAttribute(a, 1)); handVerts.forEach((v, i) => { for (let c = 0; c < 4; c++) at[v * 4 + c] = handAttr[i * 4 + c]; }); g.setAttribute('aHand', new THREE.BufferAttribute(at, 4)); handGeo = g; showHands();
  };
  /** a hand on its way off the wheel (k 0 on it .. 1 there): its points part way, its rings on their fingers */
  const mp = new THREE.Vector3(), mq = new THREE.Vector3(), nAcc = real ? new Float32Array(movingHand(real).n * 3) : null, cur = real ? new Float32Array(movingHand(real).n * 3) : null, way = real ? new Float32Array(movingHand(real).n * 3) : null, turns = new Map<string, Turning>();
  const turnTo = (key: MoveKey) => { let t = turns.get(key); if (!t) { const G = movingNow(); turns.set(key, t = turning(real!, rimKind, key, G.n, G.skin)); } return t; };
  const soft: Record<string, Float32Array> = {}, placeOf = (G: ReturnType<typeof movingHand>, k: string) => !glove || !G.places[k] ? G.places[k] : soft[k] ??= (CUTS.n++, leather(G, G.places[k], undefined).A);   // (a glove's own places, made as they are first asked for)
  /** (the moving hand ends 45 mm up the arm; a man's forearm starts at 60, where Chad's cuff hides the step: a bare one's wrist is drawn on up to it, mm) */
  const short = cast && wristIn ? held!.arm[0].reduce((a, p) => a + p[0] * held!.fd[0] + p[1] * held!.fd[1] + p[2] * held!.fd[2], 0) / held!.arm[0].length + 14 - 45.5 : 0;
  const moveHand = (side: number, key: MoveKey, k: number) => {
    const G = movingNow(), A = placeOf(G, rimKind), B = placeOf(G, key), n = G.n, P = handGeo!.attributes.position as THREE.BufferAttribute, N = handGeo!.attributes.normal as THREE.BufferAttribute, v0 = moveBase[side], c = cur!, a = nAcc!; a.fill(0);
    // (the fingers turn about their own joints on the way: cast-hands.ts turning)
    const T = turnTo(key), W = way!; if (k < 1) { T.at(k); T.skin(A, B, W); } else W.set(B);   // (there: the place itself, to the last number)
    for (let v = 0; v < n; v++) { const i = v * 3, w = sm(-14, 24, A[i + 2]); mp.set(W[i], W[i + 1], W[i + 2]); if (w > 0) mp.lerp(mq.copy(mp).applyQuaternion(armTurn!), w); if (wristIn && w > 0.4) { if (short > 12) { const f = held!.fd, up = mp.x * f[0] + mp.y * f[1] + mp.z * f[2], m = Math.max(0, (up - 12) / 33) * short; mp.x += f[0] * m; mp.y += f[1] * m; mp.z += f[2] * m; } wristIn(mp, short > 12); } if (!bareArm) { const f = held!.fd, up = mp.x * f[0] + mp.y * f[1] + mp.z * f[2], t = tuckAt(side, up); mp.x -= (mp.x - f[0] * up) * t; mp.y -= (mp.y - f[1] * up) * t; mp.z -= (mp.z - f[2] * up) * t; } c[i] = mp.x; c[i + 1] = mp.y; c[i + 2] = mp.z; }
    const I = G.idx; for (let t = 0; t < I.length; t += 3) { const p = I[t] * 3, q = I[t + 1] * 3, r = I[t + 2] * 3, ux = c[q] - c[p], uy = c[q + 1] - c[p + 1], uz = c[q + 2] - c[p + 2], vx = c[r] - c[p], vy = c[r + 1] - c[p + 1], vz = c[r + 2] - c[p + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const o of [p, q, r]) { a[o] += x; a[o + 1] += y; a[o + 2] += z; } }
    for (let v = 0; v < n; v++) { const i = v * 3, l = Math.hypot(a[i], a[i + 1], a[i + 2]) || 1, x = a[i] / l, y = a[i + 1] / l, z = a[i + 2] / l; toBind(P, v0 + v, side, c[i] + x * swell, c[i + 1] + y * swell, c[i + 2] + z * swell, false); toBind(N, v0 + v, side, x, y, z, true); if (foreWay[side] && A[i + 2] > 8) foreWay[side]!(P.array, N.array as Float32Array, v0 + v); }
    P.addUpdateRange(v0 * 3, n * 3); N.addUpdateRange(v0 * 3, n * 3); P.needsUpdate = N.needsUpdate = true;
    moveRings(side, key, k);
  };
  /** H to the bind pose's car frame, written straight into the mesh */
  const bindM = real ? [0, 1].map((side) => { const o3 = wheelToCar(handToW(side, 0, 0, 0)), ax = [0, 1, 2].map((i) => handToW(side, +(i === 0), +(i === 1), +(i === 2), true).applyQuaternion(qTilt)); return { o3, ax }; }) : [];
  const toBind = (A: THREE.BufferAttribute, v: number, side: number, x: number, y: number, z: number, dir: boolean) => { const { o3, ax } = bindM[side], s = dir ? 1 : 0.001, a = A.array as Float32Array, i = v * 3; a[i] = (dir ? 0 : o3.x) + (ax[0].x * x + ax[1].x * y + ax[2].x * z) * s; a[i + 1] = (dir ? 0 : o3.y) + (ax[0].y * x + ax[1].y * y + ax[2].y * z) * s; a[i + 2] = (dir ? 0 : o3.z) + (ax[0].z * x + ax[1].z * y + ax[2].z * z) * s; };
  /** one of Luna's rings in a place off the wheel: turned there with its finger's bone, on her skin as it is there (on the rim: as it is when the hand sets out) */
  const laid = (r: typeof ringSet[number], key: MoveKey) => r.laid[key] ??= (() => {
    const a = boneOf(real!, rimKind, r.finger, r.joint), b = boneOf(real!, key, r.finger, r.joint), v3 = (p: V3) => new THREE.Vector3(...p), fr = (f: typeof a) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(v3(f.d), v3(f.n), v3(f.d).cross(v3(f.n)))), q = fr(b).multiply(fr(a).invert()), o0 = v3(a.o), o1 = v3(b.o), L = new Float32Array(r.whole.length);
    for (let i = 0; i < L.length; i += 3) mp.fromArray(r.whole, i).sub(o0).applyQuaternion(q).add(o1).toArray(L, i); fitRing(real as RealHandsId, key, r.own!, L, 0, L.length, true); return L;
  })();
  const moveRings = (side: number, key: MoveKey, k: number) => {
    if (!clothGeo || !real) return; const P = clothGeo.attributes.position as THREE.BufferAttribute, N = clothGeo.attributes.normal as THREE.BufferAttribute;
    for (const r of ringSet) {
      if (r.side !== side) continue;
      // (as it lies there: turned from its place on the rim with the finger's bone; on the way it is fast to that bone)
      const a = boneOf(real, rimKind, r.finger, r.joint), b = boneOf(real, key, r.finger, r.joint), v3 = (p: V3) => new THREE.Vector3(...p), fr = (d: THREE.Vector3, n: THREE.Vector3) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(d, n, new THREE.Vector3().crossVectors(d, n)));
      const q0 = fr(v3(a.d), v3(a.n)), e = k > 0 ? 1 : 0, way = k > 0 && k < 1, q = q0.clone().slerp(fr(v3(b.d), v3(b.n)), e).multiply(q0.clone().invert()), o0 = v3(a.o), o1 = o0.clone().lerp(v3(b.o), e), T = turnTo(key), bone = 4 + r.finger * 3 + (r.finger === 4 ? 1 : r.joint); T.at(k);
      const off = e && r.own ? laid(r, key) : null, set = way && r.own ? laid(r, rimKind) : r.p;
      // (the picture's hand on the wheel has its own rings in it, where its own fingers are: the game's are drawn in to nothing at the wrist until the hand sets out)
      if ((k === 0 || openSide[side]) && pic?.rings && picture?.ready()) { for (let v = r.from; v < r.to; v++) toBind(P, v, side, 0, 0, 0, false); P.addUpdateRange(r.from * 3, (r.to - r.from) * 3); continue; }
      for (let v = r.from; v < r.to; v++) {
        const i = (v - r.from) * 3; if (off) mp.fromArray(off, i); else mp.set(r.p[i] + (r.whole[i] - r.p[i]) * e, r.p[i + 1] + (r.whole[i + 1] - r.p[i + 1]) * e, r.p[i + 2] + (r.whole[i + 2] - r.p[i + 2]) * e).sub(o0).applyQuaternion(q).add(o1); const p = !way ? [mp.x, mp.y, mp.z] : T.ring(bone, [set[i], set[i + 1], set[i + 2]], [mp.x, mp.y, mp.z], false); toBind(P, v, side, p[0], p[1], p[2], false);
        mp.set(r.n[i], r.n[i + 1], r.n[i + 2]).applyQuaternion(q); const m = !way ? [mp.x, mp.y, mp.z] : T.ring(bone, [r.n[i], r.n[i + 1], r.n[i + 2]], [mp.x, mp.y, mp.z], true); toBind(N, v, side, m[0], m[1], m[2], true);
      }
      P.addUpdateRange(r.from * 3, (r.to - r.from) * 3); N.addUpdateRange(r.from * 3, (r.to - r.from) * 3);
    }
    P.needsUpdate = N.needsUpdate = true;
  };
  /** once a frame: the hands that have left the wheel, or have come back to it */
  const HAND_AT: Record<Exclude<HandPose, 'wheel'>, MoveKey | null> = { knee: 'relaxed', watch: 'loose', wave: 'open', push: 'flat', splash: null }, lastK = [0, 0], lastKey: (MoveKey | null)[] = [null, null];   // (splash: under the paint mitt, as it held the wheel)
  const hands = () => {
    if (!handGeo) return; let turned = false;
    for (const s of [0, 1]) {
      // (getting out: the far hand relaxed, the near one flat for the door and the sill)
      const of = off[s], away = step ? opened[s] : 0, key = away > 0 ? (s ? (real === 'chad' ? 'flat' : 'open') : 'relaxed') : of.key, k = away || (key ? of.t * of.t * (3 - 2 * of.t) : 0), on = k > 0;
      // (a look at the watch, the Focus ability: the picture's own closed hand goes up with the arm, its back to the driver as it lies on the rim. Until 2026-12-29 the hand with fingers
      // took its place there too, a smooth pale hand beside the picture's one still on the wheel)
      const fist = on && !away && key === 'loose' && !!picture?.ready(), drawn = on && !fist;
      if (drawn !== shown[s]) { shown[s] = drawn; turned = true; }
      // (the picture's hand holds the wheel; as a hand sets out it gives way to the one with fingers over the first third of the way, and takes over again as that one comes back.
      // In a push the open hand takes over at once, while the two are still in one place on the rim: over a third of the way they were seen through each other in two places)
      if (picture?.ready()) { const f = drawn ? Math.min(1, k / (of.push ? PUSH_TURN : PIC_TURN)) : 0; if (f !== picShare.value.getComponent(s)) { picShare.value.setComponent(s, f); turned = true; } pictured[s] = f === 0; }
      // (a push: the open hand out of the owner's picture of it takes the closed one's dots, and no hand with fingers is drawn on that arm)
      const open = on && s === 1 && of.push && !away && key === 'flat' && !!picture?.open?.ready();
      if (open !== openSide[s]) { openSide[s] = open; turned = true; if (open) moveRings(s, 'flat', k); else of.fresh = true; }
      if (s === 1) { const f = open ? picShare.value.y : 0; if (f !== openShare.value) { openShare.value = f; turned = true; } }
      if (open) { /* (nothing of the hand with fingers to move) */ } else if (drawn && (Math.abs(k - lastK[s]) > 1e-4 || of.fresh || key !== lastKey[s])) moveHand(s, key!, k); else if (!drawn && lastK[s] !== 0) moveRings(s, 'relaxed', 0);
      lastK[s] = fist ? 0 : k; lastKey[s] = key; of.fresh = false;
    }
    if (turned) showHands();
  };
  const calm = cast ? ahead(real as CastHandsId, rimKind) : null;
  /** every place a hand can go in a drive, cut now where it has not been (a wave, the watch, the knee and the ways there): behind a loading
   *  screen or in a pause, so no drive ever waits for one (Game.ts armsReady). Nothing to do the second time */
  const ready = () => { if (!real) return; const G = movingNow(); for (const k of ['shared', rimKind, ...Object.values(HAND_AT).flatMap((x) => x ? [x] : [])]) { const B = placeOf(G, k); if (way && k !== 'shared' && k !== rimKind) turnTo(k as MoveKey).lay(placeOf(G, rimKind), B); for (const r of ringSet) if (r.own && k !== 'shared') laid(r, k as MoveKey); } };
  /** where each point of the skin is on the arm at rest (arm-detail.ts): the hand's own frame with the wrist unbent, and how far past what is worn there it is */
  const skinRest = (g: THREE.BufferGeometry) => {
    const n = skinM.verts, A = new Float32Array(n * 4), W = new Int8Array(n * 4), back = armTurn!.clone().invert(), p = new THREE.Vector3(), q = new THREE.Vector3(), moved = moveIdx.map((_, s) => [moveBase[s], moveBase[s] + movingNow().n]);
    for (let v = 0; v < n; v++) {
      const side = (skinM.bone[v] / 3) | 0, { o3, ax } = bindM[side], x = skinM.pos[v * 3] - o3.x, y = skinM.pos[v * 3 + 1] - o3.y, z = skinM.pos[v * 3 + 2] - o3.z, a = skinM.nrm[v * 3], b = skinM.nrm[v * 3 + 1], c = skinM.nrm[v * 3 + 2];
      p.set(ax[0].x * x + ax[0].y * y + ax[0].z * z, ax[1].x * x + ax[1].y * y + ax[1].z * z, ax[2].x * x + ax[2].y * y + ax[2].z * z).multiplyScalar(1000); q.set(ax[0].x * a + ax[0].y * b + ax[0].z * c, ax[1].x * a + ax[1].y * b + ax[1].z * c, ax[2].x * a + ax[2].y * b + ax[2].z * c);
      if (!(v >= moved[side][0] && v < moved[side][1])) { const w = sm(-14, 24, p.x * held!.fd[0] + p.y * held!.fd[1] + p.z * held!.fd[2]); if (w > 0) { p.lerp(mp.copy(p).applyQuaternion(back), w); q.lerp(mp.copy(q).applyQuaternion(back), w).normalize(); } }
      let d = 99; for (const [e, f] of worn2[side]) d = Math.min(d, Math.max(e - p.z, p.z - f));
      A[v * 4] = p.x; A[v * 4 + 1] = p.y; A[v * 4 + 2] = p.z; A[v * 4 + 3] = d; W[v * 4] = q.x * 127; W[v * 4 + 1] = q.y * 127; W[v * 4 + 2] = q.z * 127;
    }
    g.setAttribute('aRest', new THREE.BufferAttribute(A, 4)); g.setAttribute('aRestN', new THREE.BufferAttribute(W, 4, true));
  };
  /** where each point of a sleeve is round the arm and along it (mm), what it is made of and how much it folds there: most at the elbow, some above the cuff */
  const clothRest = (g: THREE.BufferGeometry) => {
    const A = new Float32Array(clothM.verts * 4), p = new THREE.Vector3();
    for (const { from, to, side, fore, kind } of stuff) {
      const s = sides[side], d = (fore ? s.W0.clone().sub(s.E0) : s.E0.clone().sub(s.S0)), L = d.length(), y = d.divideScalar(L), z = s.up.clone().addScaledVector(y, -s.up.dot(y)).normalize(), x = new THREE.Vector3().crossVectors(y, z), o3 = fore ? s.E0 : s.S0;
      for (let v = from; v < to; v++) { p.set(clothM.pos[v * 3], clothM.pos[v * 3 + 1], clothM.pos[v * 3 + 2]).sub(o3); const t = p.dot(y) / L, f = kind === CLOTH.weave ? (fore ? 0.42 + 0.4 * (1 - sm(0, 0.45, t)) + 0.12 * sm(0.6, 0.9, t) : 0.5 + 0.3 * sm(0.5, 1, t)) : 0.08; A[v * 4] = p.dot(x) * 1000; A[v * 4 + 1] = p.dot(y) * 1000; A[v * 4 + 2] = p.dot(z) * 1000; A[v * 4 + 3] = kind + f; }
    }
    g.setAttribute('aRest', new THREE.BufferAttribute(A, 4));
  };
  const meshes: THREE.SkinnedMesh[] = [];
  for (const [M, mat, name] of [[skinM, skinMat, 'skin'], [clothM, clothMat, 'sleeves'], [metalM, metalMat, 'metal']] as [MeshBuild, THREE.MeshStandardMaterial, string][]) {
    if (!M.verts) continue;
    const geo = M.build(); if (M === skinM && real) handIndex(geo);
    // (which of the skin's points are the arm's own and not a hand's: a bare forearm stays when the picture's hand takes the hand's place)
    if (M === skinM && pic) { const a = new Float32Array(skinM.verts); for (const i of skinM.idx) a[i] = 1; for (const [v, u] of picIn) a[v] = u; geo.setAttribute('aPicArm', new THREE.BufferAttribute(a, 1)); } if (M === skinM && mapT) skinRest(geo); if (M === clothM && weave) clothRest(geo);
    const mesh = new THREE.SkinnedMesh(geo, mat);
    mesh.name = name;
    if (M === clothM && real) clothGeo = geo;
    // (with the picture's hands on the wheel the skin with fingers has nothing to draw and is left out of the frame: but only once it has been in one, so its
    // program is made behind the loading screen with the others' and not on the road at the first gear change)
    if (M === skinM) { skinMesh = mesh; if (pic) mesh.onBeforeRender = () => { skinDrawn = true; if (skinIdle) mesh.visible = false; }; }
    meshes.push(mesh);
  }
  for (const m of meshes) {
    m.bind(skeleton, bindIdentity);
    m.frustumCulled = false;
    m.castShadow = true;
    m.receiveShadow = false;
    withSunShade(m.material as THREE.Material, sunU, rotU, worldU, outU);
    group.add(m);
  }
  if (pic && handGeo) {
    // (each side's place in this car, the arms' frame: the hand with the rim; the forearm's part the same, then turned about the wrist from the elbow it was drawn toward to this arm's own)
    const place = [0, 1].map(picPlace);
    // (the open push hand's points: from the hand's own frame, as the hand with fingers has them, to the bind pose; past the wrist they turn into the arm's line and go in under the sleeve)
    const tp = new THREE.Vector3(), openAt = (p: THREE.Vector3, n: THREE.Vector3) => {
      // (under a watch on this wrist the back of the open hand's wrist lies lower: it is a thicker wrist than the closed hand's, and the watch's far side was sunk in it)
      if (look.watch?.diamonds && look.watch.side === 'L' && p.y > 0) p.y *= 1 - 0.42 * sm(-42, -12, p.z);
      const w = sm(-14, 24, p.z); if (w > 0) { p.lerp(tp.copy(p).applyQuaternion(armTurn!), w); n.lerp(tp.copy(n).applyQuaternion(armTurn!), w).normalize(); }
      if (!bareArm) { const f = held!.fd, up = p.x * f[0] + p.y * f[1] + p.z * f[2], t = tuckAt(1, up); p.x -= (p.x - f[0] * up) * t; p.y -= (p.y - f[1] * up) * t; p.z -= (p.z - f[2] * up) * t; }
      p.copy(wheelToCar(handToW(1, p.x, p.y, p.z))); n.copy(handToW(1, n.x, n.y, n.z, true).applyQuaternion(qTilt)); return w;
    };
    picture = pictureHands(real!, skeleton, picShare, driver ? look.skin : HANDS[real!].skin, place, () => { lastK[0] = lastK[1] = -1; }, openShare, openAt);
    if (driver) picture.tint(look.skin, pic.tone);
    withSunShade(picture.mesh.material as THREE.Material, sunU, rotU, worldU, outU); duskFill(picture.mesh.material as THREE.Material); if (real === 'chad') stepSkin(picture.mesh.material as THREE.Material, skinU); givesWay(skinMat, picShare, false); duskFill(skinMat); if (look.lace) duskFill(clothMat); group.add(picture.mesh);
    if (picture.open) { withSunShade(picture.open.mesh.material as THREE.Material, sunU, rotU, worldU, outU); duskFill(picture.open.mesh.material as THREE.Material, true); group.add(picture.open.mesh); }
  }
  // (getting out and in: an arm of which only fingers are left at the picture's lower edge is not drawn, and one that is nowhere in it stays as it was; hands-step.ts PALM. Measured on
  // its own points, each carried by its first bone: all of a hand's (not of the closed one that holds the wheel, which the open one stands in for), every fourth of a sleeve's)
  const clipM = new THREE.Matrix4(), drawn = [true, true]; let points: { at: THREE.BufferAttribute; bone: number; list: number[] }[] | null = null;
  const letGo = () => {
    points ??= meshes.flatMap((m) => { const B = m.geometry.attributes.skinIndex, by = bones.map((): number[] => []), unseen = new Set(m.geometry === handGeo ? heldIdx.flat() : []); for (let v = 0; v < B.count; v++) if (!unseen.has(v) && (B.getX(v) % 3 === 2 || v % 4 === 0)) by[B.getX(v)].push(v); return by.map((list, bone) => ({ at: m.geometry.attributes.position as THREE.BufferAttribute, bone, list })).filter((p) => p.list.length); });
    for (const side of [0, 1]) {
      let top = 1, edge = -1; const mine = bones.slice(side * 3, side * 3 + 3);
      if (step) { top = -1; for (const b of mine) { b.scale.setScalar(1); b.updateMatrix(); } for (const p of points) if ((p.bone / 3 | 0) === side) { const [t, e] = highest(p.at.array, p.list, clipM.multiplyMatrices(step.view, bones[p.bone].matrix).multiply(skeleton.boneInverses[p.bone])); top = Math.max(top, t); edge = Math.max(edge, e); } if (top <= 0) top = edge; }
      const on = top > 0 ? top >= PALM : drawn[side]; if (on && drawn[side]) continue;
      drawn[side] = on; for (const b of mine) { b.scale.setScalar(on ? 1 : 1e-6); if (!on) b.position.copy(mine[1].position); }      // (all of it in one point: from joint to joint it left specks)
    }
  };
  // (Chad's fuller sleeve and the wrist under his watch: made the first time he gets out, so at the wheel his arms are the hands work's to the last number)
  let outOf = !full.length, wrist: THREE.SkinnedMesh | null = null;
  const dressOut = () => {
    if (outOf) return; outOf = true; clothGeo!.setAttribute('aFull', fuller(clothM, full)); if (!wristM.verts) return;
    const g = wristM.build(), m = new THREE.SkinnedMesh(g, skinMat); g.setAttribute('aFull', unfold(wristM, wrists)); m.name = 'wrist'; m.bind(skeleton, bindIdentity); m.frustumCulled = false; m.castShadow = true; m.layers.mask = meshes[0].layers.mask; m.renderOrder = meshes[0].renderOrder; group.add(m); wrist = m;
  };
  let tris = 0;
  for (const m of meshes) tris += (m.geometry.index ? Math.min(m.geometry.index.count, m.geometry.drawRange.count) : m.geometry.attributes.position.count) / 3;
  const buildMs = performance.now() - t0;
  return {
    group,
    setWheelAngle(rad: number, dt?: number) { pose(rad, false, dt); if (real) hands(); if (step || !drawn[0] || !drawn[1]) letGo(); if (!still) { glintT += dt ?? 0; glint.value = rad * 0.9 + glintT * 0.06; } },
    setPose(p: HandPose, immediate = false) {
      for (const of of off) of.goal = 0;
      if (p !== 'wheel') { const P = POSES[p], of = off[P.side]; of.pos.copy(P.pos); of.quat.copy(P.quat); of.wave = P.wave; of.push = p === 'push'; of.shove = 0; of.axis.copy(P.axis); of.goal = 1; const key = real ? HAND_AT[p] : null; of.fresh = of.fresh || key !== of.key; of.key = key; }
      if (immediate) for (const of of off) of.t = of.goal;
    },
    leave(s: ArmStep | null) { step = s; if (s) dressOut(); outU.value = s ? sm(0, 0.35, s.turn) : 0; skinU.value = s ? sm(0.3, 0.6, s.turn) : 0; },
    ready,
    wear(o: THREE.Object3D | null) { worn.clear(); if (o) worn.add(o); },
    worn() { return off[0].pos.equals(POSES.splash.pos) ? off[0].t : 0; },
    // (Chad's hands with fingers keep his own skin, the tone of his face on foot, not the cast table's darker one)
    // (a character's hands keep the skin of the face on foot, not the cast table's own tone; the driver before one is chosen takes the pick,
    // the palms and nails with it)
    setTone(hex: number) {
      if (!bareSkin || (look.shaped && !driver)) return;
      if (overBare && handGeo) { const C = handGeo.attributes.color as THREE.BufferAttribute, A = C.array as Float32Array, was = skinMat.color.clone(), n = new THREE.Color(hex), q = [was.r / n.r, was.g / n.g, was.b / n.b]; for (const v of handVerts) for (let i = 0; i < 3; i++) A[v * 3 + i] *= q[i]; C.needsUpdate = true; }   // (the glove keeps its colour)
      skinMat.color.setHex(hex); if (driver && pic) picture?.tint(hex, pic.tone); if (!driver || !handGeo || glove) return;
      const C = handGeo.attributes.color as THREE.BufferAttribute, T = toneOf(hex), s = new THREE.Color(hex), p = new THREE.Color(T.palm), n = new THREE.Color(T.nail).lerp(s, HANDS[real!].shape.nail.bed), rp = [p.r / s.r, p.g / s.g, p.b / s.b], rn = [n.r / s.r, n.g / s.g, n.b / s.b], A = C.array as Float32Array;
      for (let i = 0; i < tones.length; i += 7) for (let q = 0; q < 3; q++) { const l = tones[i + 2 + q], part = tones[i + 1], x = part ? l : l * (1 + (rp[q] - 1) * tones[i + 5]), f = tones[i + 6]; A[tones[i] * 3 + q] = (part ? rn[q] : 1) * (x + (1 - x) * f); }
      C.needsUpdate = true;
    },
    dispose() {
      calm?.(); mapT?.dispose(); picture?.dispose();
      for (const m of meshes) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
      wrist?.geometry.dispose();
      skeleton.dispose();
      group.removeFromParent();
    },
    stats: { buildMs, tris, calls: meshes.length, meshMs: 0, accMs: 0 },
    grip: { right: HF[0].grip.clone(), left: HF[1].grip.clone() },
    sunPoints: sunPts, shoulders,
    setSunVisibility(v: ArrayLike<number>, world = 1) {
      worldU.value = Math.min(1, Math.max(0, Number.isFinite(world) ? world : 1));
      for (let i = 0; i < SUN_PTS; i++) { const p = sunPts[i]; sunU.value[i].set(p.x, p.y, p.z, Math.min(1, Math.max(0, Number.isFinite(v[i]) ? v[i] : 1))); }
      rotU.value.setFromMatrix4(group.matrixWorld);
    },
  };
}
