// The garage cars as numbers: one parametric body (car-body.ts) and one set of wheels, interiors and trims
// (car-wheel.ts, cockpit.ts), shaped by these. All are our own designs: Rossini (the "R" badge), Vela and OC.
//
//   rossini-gt     the base: a balanced mid-engine coupe, red. 4.60 x 1.97 m, 2.65 m wheelbase.
//   rossini-brio   smaller and lighter: shorter overhangs, narrower, a softer round nose, blue. 4.22 x 1.88 m.
//   rossini-corsa  the track car: lower, wider, no rear wing (owner, 2026-11-24), splitter and canards, bigger
//                  intakes, a roof scoop, a carbon roof, centre-lock wheels, yellow. 4.78 x 2.03 m (splitter to wing).
//   vela-e         electric (our other brand): a smooth closed nose with a light bar, flush door handles, a glass
//                  roof, a fastback, aero wheels, no exhausts, white. 4.76 x 1.99 m, 2.80 m wheelbase.
//   oc-hyper       the OC Hypercar Prototype 01 (the owner's reference sheet, PROJECT_OC_HYPERCAR.md): a procedural
//                  model built in code, not a finished 3D asset. Very low and wide, light silver, a deep stepped
//                  carbon splitter, ice-blue LED blades and strips, deep side intakes, a big wing on swan necks, a
//                  full-width red tail bar. 4.72 x 2.02 m, 3.00 m wheelbase, staggered 0.70 / 0.74 m tyres.
//
// Every car shares the driver's frame (spec.ts EYE, WHEEL_AT): the cabin stays where the driver sits; the body
// changes round it. The hypercar alone moves its driver lower, inboard and forward (seatOffset below: seatDrop, seatX,
// seatFwd), so the eye sits under its 1.12 m roof. Lengths in metres, car frame (x right, y up, the car faces -z, origin
// under the middle).
import type { PaintMask } from './car-mats';
import type { WheelStyle } from './car-wheel';
import { GLACIER_SILVER, FOUNDER_ICE } from '../game/founder';
export type CarId = 'rossini-gt' | 'rossini-brio' | 'rossini-corsa' | 'vela-e' | 'oc-hyper' | 'rossini-scarlatta';
// (the Rossini Scarlatta, the Chad & Chadaline pack's car: in the game since 2026-12-01, src/game/cars.ts)
export const CAR_IDS: CarId[] = ['rossini-gt', 'rossini-brio', 'rossini-corsa', 'vela-e', 'oc-hyper', 'rossini-scarlatta'];
type K = [number, number][];
// the headlamps' kind (car-body lampTex): 'gust' and 'bolt' are the Folata's and the Tempesta's own (cars pass 2)
export type HeadStyle = 'twin' | 'round' | 'slim' | 'blade' | 'block' | 'gust' | 'bolt' | 'sail';

export interface ShapeParams {
  id: CarId; name: string; brand: 'rossini' | 'vela' | 'oc';
  paint: number;                         // the garage colour (sRGB)
  ZF: number; ZR: number; YSILL: number; // nose and tail z, sill height
  axle: { zF: number; zR: number; r: number; rR?: number; trackF: number; trackR: number; wF: number; wR: number };   // rR: a bigger rear tyre (staggered)
  arch: [number, number];                // wheel-arch radius front, rear (centred on the axle)
  // keyed curves along z: plan half-width, fender crest height, centre deck height, roof height, canopy half-width
  WP: K; FH: K; CC: K; RH: K; GB: K;
  ZC0: number; ZC1: number;              // the canopy's extent
  DROP: number; ROLL: number; P: number; K: number;
  nose: { R: number; p: number; Ry: number; tuck: number; tuckY: number };   // plan rounding, elevation rounding, chin set-back
  tail: { R: number; p: number; Ry: number; tuck: number; tuckY: number };
  scallop: { depth: number; z0: number; z1: number; e0: number; e1: number; yc: number; h: number; tilt?: number; pow?: number; rake?: number };   // tilt: the scoop's centre rises this much toward the rear; pow: edge sharpness (4); rake: its front and rear ends lean back this many metres per metre down (diagonal ends)
  WS: { zb: number; zt: number; xb: number; xt: number };
  SG: { fb: [number, number]; rb: [number, number]; rt: [number, number]; ftZ: number; ftA?: number };   // ftA: the front-top corner's half-width (0.66)
  RG: { x0: number; x1: number; z0: number; z1: number };
  roofGlass: { z0: number; z1: number; x: number } | null;
  carbonRoof: boolean;
  intake: { z0: number; z1: number; y0: number; y1: number } | null;   // side intakes
  louvre: { z0: number; z1: number; x: number; n: number; blade?: 'paint' | 'carbon'; engine?: 'twin' | 'one' | 'carbon' } | null;     // engine-cover louvres (blade: their key, 'trim' without; engine: a cover down the middle between two banks of blades)
  door: [number, number][];              // door shut line (side plane, z y)
  frontLid: [number, number][];          // bonnet shut line (top plane, x z)
  head: [number, number][];              // headlamp patch on the fender top (x, z): inner-front, outer-front, outer-rear, inner-rear
  bladeSweep?: number;                   // the blade's outer end sweeps this much further back (z += sweep * u^3 along it), so it climbs the fender's corner
  headStyle: HeadStyle;
  // the hypercar's blade (headStyle 'blade'): a lit face h tall standing on the nose along the head quad's front edge
  // (and bladeSweep) out round the fender's corner, narrowing to a point over its inner `tip` share, under a dark lamp
  // socket (the lens) that runs back up the surface until it stands socket[0] (inner end) to socket[1] (outer end)
  // metres over the face, or as far back as its taper allows (2 cm deep at the tip to 24 cm at the outer end, in
  // plan). x0, y0: start further in, at x0 off the centre and y0 high, along the lower nose's top edge
  blade?: { h: number; socket: [number, number]; tip?: number; x0?: number; y0?: number };
  noseStyle: 'gt' | 'brio' | 'corsa' | 'vela' | 'hyper';
  tailStyle: 'gt' | 'brio' | 'corsa' | 'vela' | 'hyper' | 'rovente';
  noseIntake: [number, number][];        // the main front opening (x, y), convex; inside the nose face's outline
  cornerIntake: [number, number][] | null; // an opening in each front corner (|x|, y): inner-bottom, outer-bottom, outer-top, inner-top
  rearMesh: { w: number; h: number; cy: number } | null;
  exhaust: 'twin' | 'single' | 'high' | 'none' | 'centre' | 'oval';   // centre: the OC Hypercar's twin round tips side by side on the centre line; oval: the Rovente's two oval tips in its black lower tail
  diffuser: { half: number; h: number; z0: number; fins: number[]; top?: number; finTail?: number; finW?: number };   // top: the mouth's half-width at its top edge (a trapezoid whose sides lean out to half at the floor); finTail: the fins stand this far out behind the tail as tall blades
  splitter: { w: number; d: number; proud: number; canards: boolean };
  wing: { span: number; chord: number; y: number; z: number; mountX: number; plate?: [number, number] } | null;   // plate: end-plate length, height
  scoop: boolean;
  bonnetVent: boolean;
  fenderVents: boolean;
  handles: 'hidden' | 'flush';
  mirrorAt: [number, number, number];
  mirrorScale?: number; mirrorStalk?: number;   // the hypercar: a bigger door mirror on a longer stalk (both 1 if absent)
  cabinW: number;                        // inner door-card half-width
  wheel: WheelStyle;
  rimColor: number; caliper: number;
  interior: 'gt' | 'brio' | 'corsa' | 'vela' | 'hyper';
  // the OC Hypercar's own pieces (absent on the other cars, which then build exactly as before)
  sidewall?: number;                     // tyre sidewall height as a share of the standard one (a low profile, a bigger rim)
  seatDrop?: number;                     // how far this car's driver sits below the shared frame (spec.ts EYE): the
                                         // eye, the wheel, the hands, the seats and the dash move down by it (seatOffset)
  led?: { color: number; halo: number; edge?: number };   // ice-blue LED strips: splitter edge, front corners, sills, diffuser, wing plates
                                         // (color: the hot centre, halo: the strip's body, edge: its outer glow; material values, picked so
                                         // the tone-mapped strip reads as the reference's ice blue, not white)
  bar?: { len: number; h: number; kick?: number; wrap?: number; gap?: number };   // the full-width red tail bar (the recessed tail's blades: kick, how far
                                         // their ends drop round the corners (0.05 m); wrap, how far round they run (0.13 m); gap, the unlit
                                         // centre's half-width between the two blades (0.11 m; 0: one line across the tail))
  fins?: { x: [number, number]; z: [number, number]; h: number };   // twin fins on the rear deck, front to back
  bonnetVents?: { x: [number, number]; z: [number, number]; n: number; taper?: number };   // a louvred vent each side of the bonnet's centre (x[0] 0: one across it, its front taper times as wide as its rear)
  // the OC Hypercar's hood from the seat (Sunday pass A, car-body hyperHood): the front fenders raised `lift` over each
  // front wheel, outboard of one soft crease along the front lid's shut line (frontLid) plus `gap`, the rise taking
  // `rise` m across; full from z[1] to z[2], easing in from z[0] (the cowl side) and out to z[3] (the nose). Read for
  // 'oc-hyper' only (the Rovente spreads HYPER's keys and never takes it)
  // deck (the repair round): the bonnet between the shut lines raised to a deck: from nothing at z[0] (the cowl side)
  // up a short ramp to h[0] at z[1], on to h[1] at z[2], then easing back down to the old surface by z[3] (the nose);
  // across, full inside the shut line less `inset` and gone `fade` further out (where the humps' slopes are higher
  // anyway); joined to the old surface by a soft maximum `soft` m wide (the knee where it meets the humps' slopes)
  hyperHood?: { lift: number; z: [number, number, number, number]; gap: number; rise: number;
    // crown: the centre panel between the vents raised a little more, a soft ridge `crown[0]` m high and `crown[1]` m
    // each side of the centre line, so the sky's reflections show its curvature; crown[2] (the hood, round 2): its
    // height at z[2] (crown[0] then being its height at z[1], by the windscreen), so the spine rises toward the cockpit
    deck?: { z: [number, number, number, number]; h: [number, number]; inset: number; fade: number; soft: number; crown?: [number, number] | [number, number, number] } };
  plate?: { w: number; h: number; y: number };   // the rear plate (the OC mark)
  splitterStep?: { w: number; d: number; h: number };   // a second, raised splitter tier behind the blade
  thrusters?: { x: number; y: number; r: number };   // two small nozzles set into the diffuser (fired in a later milestone)
  intakeQ?: [number, number][];          // a side intake shaped as a quad (side plane z, y): bottom-front, bottom-rear, top-rear, top-front
  intakeFins?: number;                   // lit fins along the quad side intake, this many (the Scarlatta's gold-lit fin stack)
  tailBadge?: boolean;                   // the brand's badge on the recessed tail's top edge, between the two halves of the light line
  // the Scarlatta's bonnet: a raised wedge down its middle, a point at the nose (half-width x0 at z0) widening to the screen
  // pillars' feet (x1 at z1), h high, its edges cut down over w: two hard creases from the nose to the pillars
  bonnetWedge?: { x0: number; x1: number; z0: number; z1: number; h: number; w: number };
  splitterFence?: [number, number];      // the hypercar-style splitter's end fences: length, height (0.22, 0.1)
  rimRough?: number;                     // the painted rim's roughness (0.42): low for a dark chrome
  rimFinish?: 'paint';                   // the rim colour as a solid gloss paint, not a metallic (car-mats rimPaint o.paint)
  skinT?: [number, number];              // the skin's points across each half of the top, on high and on phone (44, 26): more, for creases
  skinS?: [number, number];              // the same up each side, sill to shoulder (18, 11)
  // (the Scarlatta, pass 3: its own flank in place of the scallop, car-body flank(): a channel that starts as a soft
  // fold behind the front wheel and deepens, under a lip that sharpens as it rises, into the side intake. top: the
  // lip's line, bot: the channel's lower edge (z, y); depth, and lip (the height under the lip over which the cut
  // reaches its depth: small is a sharp overhang), along z)
  flank?: { top: [number, number][]; bot: [number, number][]; depth: [number, number][]; lip: [number, number][] };
  // (and what lies in it, car-body: the channel's floor in gloss carbon from z0 to z1, a honeycomb mesh over it from
  // `mesh` back (the intake), this many gold-lit gills leaning back along that part, a gold pinstripe under the lip)
  flankBlade?: { z0: number; z1: number; mesh: number; gills: number };
  noseCarbon?: { z: number; share: number };   // the side-facing skin within z of the nose is carbon up to this share of the side's height (a dark fin zone seen from the side)
  lowCarbon?: [number, number];          // the skin ahead of the front wheels and behind the rears is carbon up to these shares of the side's height
  crown?: number;                        // the deck's profile across: rises as u^crown from the centre to the fender crest (a sunken bonnet between peaked crests)
  masks?: PaintMask[];                   // gloss-black regions of the paint (the two-tone), drawn by the paint shader
  paintFinish?: { metal: number; rough: number; env?: number; lift?: number; tone?: [number, number, number]; flakeMap?: number; candy?: number; retroCandy?: [number, number, number, number, number, number, number] | [number, number, number, number, number, number, number, number, number]; retroForm?: [number, number, number, number]; flop?: [number, number, number, number]; flopRetro?: [number, number, number, number, number, number, number, number]; flopTint?: number; cowl?: [number, number, number, number]; hood?: [number, number, number, number] | [number, number, number, number, number] };   // env: the paint's reflection strength (1); lift: its base coat drawn this much lighter (linear); tone: the factory paint's base coat times this per channel too; flakeMap: a flake normal map this many px across on 'high'; candy: the factory paint's candy coat (car.ts candyFor; default by its hue)
  tyreTint?: number; discTint?: number;  // darker rubber, a dark grey carbon-ceramic disc
  ventsQ?: [number, number][][];         // louvred vents as quads on the top surface (x, z: inner-front, outer-front, outer-rear, inner-rear; mirrored)
  hoodY?: number;                        // the game's hood camera's height (1.0 m; the hypercar's bonnet sits lower)
  seatX?: number;                        // the seats' |x| (0.37, the shared driver's frame): the driver, the wheel and both seats move to it
  eyeNudge?: [number, number, number];   // the seat camera only, off this car's eye (x, y, z m): the driver sitting up and leaning in
  seatPitchL?: number;                   // the seat camera's pitch in landscape and on a desktop (rad; Game.updateCamera; -0.085 if absent)
  seatFov?: [number, number];            // the seat camera's field of view widened by this many degrees (vertical; portrait after its
                                         // cap, landscape and desktop on their 58); the player's setting still adds on top. 0, 0 if absent
  seatFwd?: number;                      // how far this car's driver sits ahead of the shared frame: the eye, the wheel, the hands, the
                                         // seats and the dash move forward (-z) by it (seatOffset); the dash's front edge stays on the glass
  armRoom?: number;                      // a door close to the driver: how far out of the driver's centreline the left elbow may sit
                                         // (m; hands.ts HandsOptions.room). Absent: the shared shoulders and elbows
  deckRibs?: { x: [number, number]; z: number[] };   // silver ribs across the rear deck's openings (the structure seen under the wing)
  // M1b, the hypercar's face: below a lip line (|x|, y; a polyline from the centre out) the nose is set back `recess`
  // metres inside the fangs (|x| < xf), so a crisp silver lip overhangs a dark intake zone; fins: vertical carbon
  // fins standing in it (x, and how far the top leans in), from the splitter up under the lip
  face?: { lip: [number, number][]; xf: number; recess: number; fins: [number, number][]; v?: [number, number, number];
    // the Scarlatta's face (the owner's sheet: a pointed nose between two big rounded intakes, each holding a stack of curved,
    // gold-lit fins). keel: the nose's point carried down between the intakes in paint, w0 wide under the lip to w1 at the
    // splitter (half-widths); stack: n fins across each intake from `x0` off the centre out to its outer edge, close
    // together at the inner end and fanning apart as the intake grows taller, standing `depth` out of the dark face, their
    // front edges lit; bar: false leaves out the hypercar's carbon cross bar under the lip
    keel?: { w0: number; w1: number }; stack?: { n: number; depth: number; x0: number }; bar?: boolean };   // v: the fang's inner edge as a V in the front view, [the vertex's height, how far in it comes, the edge's top height]; fins: [x, lean] (x 0 one centre fin, else a pair)
  finFwd?: number;                       // the face's fins stand this far ahead of the recessed face at their foot, on the splitter
  // M1b, the hypercar's tail: the face between the valance (y0) and the bar (y1) is a recess `depth` deep, inset
  // `inset` from the tail's sides, so the silver haunches wrap round it; the red bar runs along its top edge and
  // round the tail's corners
  tailRecess?: { depth: number; inset: number; y0: number; lip: number };
  archRound?: boolean;                   // the wheel arches follow the circle down to the axle (not cut square at the sill's chord)
  carbonTint?: number;                   // the exterior carbon's colour (a darker weave that stays black in a warm sky)
  glassTint?: [number, number, number?]; // the exterior glass: [absorption, reflection strength, specular strength] (default 0.62, 1.0, 1.0)
  // M1b repair, the nose in plan: ahead of ZF + span the body (everything in its kit) is moved back d * g(|x|), g
  // rising from 0 at the centre to 1 at x (rounded over c at the centre), so the bonnet comes to a blunt point at the
  // badge and the fenders' leading edges sweep back from it (the sheet's hero and TOP)
  noseV?: { d: number; x: number; c: number; span: number };
  faceStations?: [number, number, number, number];   // extra skin stations through the face's recess step: z from ZF + [0], to ZF + [1], every [2] m (high) or [3] m (phone)
  deckVents?: { x: [number, number]; z: [number, number]; n: number };   // louvred vents on the rear deck either side of the spine, under the wing
  // the Scarlatta Crimson's tail lamps (in place of the hypercar's red blades): an oval gloss-black lens each side, centred
  // cx off the middle, w by h, holding three red Y lights (the tail material, so they brighten on the brakes); amber at its outer end
  yLamps?: { cx: number; w: number; h: number; dy?: number };
  // The Rovente's own front and rear (owner, 2026-12-01: owner-refs/images/rovente-2026-12-01/rovente-front-rear-redesign.webp,
  // owner-refs/briefs/rovente-front-rear-2026-12-01.md). Absent on every other car, which then builds exactly as before.
  // noseDome: the bonnet's raised centre, a rounded ridge on the deck down its middle, h(z) high and w(z) its half-width,
  // keyed along z (zero past its last key, ahead of the windscreen)
  noseDome?: { h: [number, number][]; w: [number, number][] };
  // headBlocks (headStyle 'block'): each headlamp, in the front view (|x|, y): a dark rounded housing centred at c, w by h,
  // corner radius r, its outer side leaning in by `lean` at the top, laid on the skin; in it the lit blocks, each
  // [|x| centre, y centre, width, height], slanted parallelograms whose tops sit `slant` further out than their feet
  // (cars pass 2, the Folata's and the Tempesta's own faces: tilt, the housing turned its outer end up by that many
  // radians; dots, round lit lenses [|x|, y, r]; strokes, lit ribbons along a polyline p in the front view, w[0] wide at
  // its first point to w[1] at its last)
  headBlocks?: { c: [number, number]; w: number; h: number; r: number; lean: number; blocks: [number, number, number, number][]; slant: number;
    tilt?: number; dots?: [number, number, number][]; strokes?: { p: [number, number][]; w: [number, number] }[] };
  // faceIntakes: the black intakes under the nose either side of its chin: a convex quad each side in the front view
  // (|x|, y), set `depth` further back than the face's recess (face), their faces gloss black (a paint mask each)
  faceIntakes?: { q: [number, number][]; depth: number };
  // chevrons (tailStyle 'rovente'): the tail lamps: a slim smoked lens each side from its pointed inner end at |x| x0 to its
  // outer end at x1, centred at height y, h tall at the outer end, holding n red chevrons that point in toward the badge
  // (the tail material: they brighten on the brakes); the turn signal at its outer end
  chevrons?: { x0: number; x1: number; y: number; h: number; n: number };
  tailLower?: number;                    // the plain tail's black lower (the valance) reaches up to this height
  noseBadge?: { y: number; r: number };  // the badge on the nose's front face at this height in the front view, r its radius
  goldBadge?: boolean;                   // the badge as a gold ring and R on the paint (car-tex goldBadgeTex), not the enamel disc
  // (Sunday's cars pass B, the owner 2026-12-03: "the metal rear grille and all the intricate details of a usual exotic
  // hypercar") the Rovente's metal rear grille in its black lower, in the rear view (|x|, y): a woven metal mesh
  // (car-mats metalMesh, tile metres per six diamonds) across the lower from y[0] to y[1], out to x at its top and
  // slant further in at its foot, corners rounded r, in a metal frame `frame` wide standing `proud` out of the lower;
  // the tips come through it
  tailGrille?: { x: number; y: [number, number]; slant: number; r: number; frame: number; proud: number; tile?: number };
  // (the same pass) the engine cover: a vent either side of the deck's black spine between z[0] and z[1] (car-body), the
  // dark hex mesh in a metal frame, from x[0] off the centre out to the spine's edge (edge[0] at edgeZ[0] to edge[1] at
  // edgeZ[1], the paint mask's) less x[1]
  deckMesh?: { z: [number, number]; x: [number, number]; edge: [number, number]; edgeZ: [number, number] };
}

const GT: ShapeParams = {
  id: 'rossini-gt', name: 'Rossini GT', brand: 'rossini', paint: 0xa80d10,
  ZF: -2.3, ZR: 2.3, YSILL: 0.13,
  axle: { zF: -1.33, zR: 1.32, r: 0.345, trackF: 0.848, trackR: 0.83, wF: 0.245, wR: 0.305 },
  arch: [0.392, 0.398],
  WP: [[-2.3, 0.86], [-2.1, 0.915], [-1.8, 0.95], [-1.33, 0.966], [-1.0, 0.952], [-0.6, 0.938], [-0.1, 0.932], [0.4, 0.948], [0.9, 0.975], [1.32, 0.985], [1.8, 0.978], [2.1, 0.96], [2.3, 0.935]],
  FH: [[-2.3, 0.5], [-2.05, 0.622], [-1.8, 0.733], [-1.55, 0.806], [-1.33, 0.835], [-1.0, 0.855], [-0.5, 0.874], [0.0, 0.888], [0.5, 0.915], [1.0, 0.955], [1.32, 0.968], [1.8, 0.962], [2.1, 0.958], [2.3, 0.985]],
  CC: [[-2.3, 0.45], [-2.05, 0.52], [-1.75, 0.61], [-1.5, 0.69], [-1.33, 0.745], [-1.12, 0.815], [-0.6, 0.855], [0.6, 0.88], [1.2, 0.9], [2.0, 0.935], [2.3, 0.975]],
  RH: [[-1.12, 0.818], [-0.85, 0.975], [-0.6, 1.11], [-0.4, 1.205], [-0.2, 1.274], [0.0, 1.305], [0.2, 1.316], [0.5, 1.284], [0.9, 1.185], [1.4, 1.07], [1.85, 0.985], [2.1, 0.94]],
  GB: [[-1.12, 0.82], [-0.5, 0.86], [0.1, 0.86], [0.6, 0.79], [1.2, 0.63], [1.8, 0.5], [2.1, 0.45]],
  ZC0: -1.12, ZC1: 2.1, DROP: 0.075, ROLL: 0.13, P: 4, K: 0.035,
  nose: { R: 0.38, p: 2.5, Ry: 0.14, tuck: 0.09, tuckY: 0.48 },
  tail: { R: 0.24, p: 2.4, Ry: 0.03, tuck: 0.085, tuckY: 0.6 },
  scallop: { depth: 0.095, z0: -0.55, z1: 0.5, e0: 0.84, e1: 0.95, yc: 0.53, h: 0.16 },
  WS: { zb: -1.095, zt: -0.2, xb: 0.765, xt: 0.61 },
  SG: { fb: [-0.92, 0.885], rb: [0.56, 0.94], rt: [0.42, 1.19], ftZ: -0.165 },
  RG: { x0: 0.43, x1: 0.37, z0: 0.5, z1: 0.84 },
  roofGlass: null, carbonRoof: false,
  intake: { z0: 0.6, z1: 0.86, y0: 0.42, y1: 0.64 },
  louvre: { z0: 0.92, z1: 1.86, x: 0.38, n: 9, blade: 'paint', engine: 'twin' },
  door: [[-0.9, 0.22], [0.4, 0.22], [0.47, 0.905], [-0.86, 0.885]],
  frontLid: [[-0.5, -2.13], [0.5, -2.13], [0.57, -1.2], [-0.57, -1.2]],
  head: [[0.36, -2.17], [0.79, -2.095], [0.86, -1.93], [0.5, -2.0]], headStyle: 'twin',
  noseStyle: 'gt', tailStyle: 'gt',
  noseIntake: [[-0.41, 0.158], [0.41, 0.158], [0.36, 0.305], [-0.36, 0.305]],
  cornerIntake: [[0.5, 0.19], [0.79, 0.2], [0.73, 0.35], [0.52, 0.33]],
  rearMesh: { w: 1.36, h: 0.26, cy: 0.6 },
  exhaust: 'twin',
  diffuser: { half: 0.64, h: 0.38, z0: 1.7, fins: [-0.64, -0.38, -0.13, 0.13, 0.38, 0.64] },
  splitter: { w: 1.62, d: 0.5, proud: 0.06, canards: false },
  wing: null, scoop: false, bonnetVent: false, fenderVents: false, handles: 'hidden',
  mirrorAt: [1.025, 0.975, -0.7], cabinW: 0.866,
  wheel: 'twin5', rimColor: 0x2b2d31, caliper: 0xe0a800, interior: 'gt',
  // (the cars 2026-12-16 garage pass, the audit's item 1: from the seat the free cars showed almost no bonnet, a flat dash
  // and two slivers of paint at the corners, where the paid cars' bonnets fill the screen's foot. Each takes the
  // hypercar's hood block (car-body hyperHood) in its own character; nothing changes behind z -1.12, so the cowl, the
  // windscreen's foot and the cockpit fitted to them are as they were. The GT: the fenders 2 cm higher over the front
  // wheels outboard of the bonnet's shut lines, and between them a power bulge off the cowl (4.7 cm on the centre line
  // at z -1.3, nothing at the shut lines, tapering to the old line by z -1.75), so from the seat its paint stands over the
  // dash. Its front never falls more steeply than the old bonnet's: a steeper front (the first try, 7 cm at z -1.6 back
  // to nothing by -1.98) mirrored the road and the walls from the hood camera on Ultra as a dark oval on the paint)
  hyperHood: { lift: 0.02, z: [-1.12, -1.3, -1.6, -1.95], gap: 0.03, rise: 0.08,
    deck: { z: [-1.12, -1.27, -1.9, -2.0], h: [0.805, 0.5], inset: 0.05, fade: 0.1, soft: 0.04, crown: [0.012, 0.22] } },
};

const BRIO: ShapeParams = {
  ...GT, id: 'rossini-brio', name: 'Folata', paint: 0x1d4f9c,
  ZF: -2.12, ZR: 2.1, YSILL: 0.135,
  axle: { zF: -1.24, zR: 1.26, r: 0.332, trackF: 0.8, trackR: 0.79, wF: 0.225, wR: 0.265 },
  arch: [0.378, 0.382],
  WP: [[-2.12, 0.79], [-1.95, 0.865], [-1.7, 0.9], [-1.24, 0.918], [-0.9, 0.905], [-0.5, 0.895], [0.0, 0.895], [0.4, 0.908], [0.85, 0.928], [1.26, 0.94], [1.7, 0.932], [1.95, 0.91], [2.1, 0.88]],
  FH: [[-2.12, 0.52], [-1.9, 0.64], [-1.65, 0.74], [-1.45, 0.8], [-1.24, 0.825], [-0.9, 0.842], [-0.5, 0.86], [0.0, 0.874], [0.5, 0.9], [0.95, 0.935], [1.26, 0.946], [1.7, 0.94], [1.95, 0.935], [2.1, 0.948]],
  CC: [[-2.12, 0.475], [-1.9, 0.555], [-1.6, 0.65], [-1.35, 0.725], [-1.1, 0.8], [-0.6, 0.846], [0.6, 0.87], [1.2, 0.888], [1.9, 0.915], [2.1, 0.94]],
  RH: [[-1.1, 0.802], [-0.85, 0.972], [-0.6, 1.106], [-0.4, 1.2], [-0.2, 1.268], [0.0, 1.298], [0.2, 1.305], [0.5, 1.268], [0.9, 1.16], [1.35, 1.05], [1.72, 0.975], [1.95, 0.935]],
  GB: [[-1.1, 0.79], [-0.5, 0.83], [0.1, 0.83], [0.6, 0.765], [1.2, 0.61], [1.7, 0.5], [1.95, 0.46]],
  ZC0: -1.1, ZC1: 1.95, DROP: 0.07, ROLL: 0.15,
  nose: { R: 0.46, p: 2.15, Ry: 0.19, tuck: 0.075, tuckY: 0.5 },
  tail: { R: 0.32, p: 2.2, Ry: 0.05, tuck: 0.07, tuckY: 0.55 },
  scallop: { depth: 0.06, z0: -0.5, z1: 0.45, e0: 0.76, e1: 0.86, yc: 0.55, h: 0.13 },
  WS: { zb: -1.075, zt: -0.21, xb: 0.74, xt: 0.59 },
  SG: { fb: [-0.9, 0.875], rb: [0.5, 0.93], rt: [0.38, 1.175], ftZ: -0.175 },
  RG: { x0: 0.42, x1: 0.36, z0: 0.48, z1: 0.8 },
  intake: { z0: 0.56, z1: 0.78, y0: 0.47, y1: 0.62 },
  louvre: { z0: 0.95, z1: 1.6, x: 0.3, n: 6, blade: 'paint', engine: 'one' },
  door: [[-0.88, 0.23], [0.34, 0.23], [0.41, 0.895], [-0.84, 0.875]],
  frontLid: [[-0.48, -1.96], [0.48, -1.96], [0.54, -1.15], [-0.54, -1.15]],
  head: [[0.47, -2.0], [0.77, -1.9], [0.8, -1.74], [0.53, -1.8]], headStyle: 'gust',
  // (cars pass 2, the owner, 2026-12-02: "yes change it", different headlights for the GT and the Folata, which shared a
  // face at the garage stage's size: owner-refs/briefs/cars-display-2026-12-02.md item 2) the Folata's own lamps, 'gust':
  // on each front corner, under the fender's lip, a gloss-black capsule turned up toward the outside, holding a round lit
  // lens at its inner end and a lit streak that runs from it out and up round the corner, thinning as it goes (a gust
  // carrying the light away). The Rossini GT keeps its twin projectors under the L light guide on the fender tops.
  headBlocks: { c: [0.615, 0.455], w: 0.34, h: 0.1, r: 0.05, lean: 0, slant: 0, tilt: 0.2, blocks: [],
    dots: [[0.497, 0.431, 0.034]], strokes: [{ p: [[0.53, 0.438], [0.64, 0.46], [0.752, 0.483]], w: [0.03, 0.01] }] },
  noseStyle: 'brio', tailStyle: 'brio',
  noseIntake: [[-0.27, 0.17], [0.27, 0.17], [0.24, 0.29], [-0.24, 0.29]],
  cornerIntake: [[0.37, 0.2], [0.63, 0.21], [0.59, 0.31], [0.39, 0.3]],
  rearMesh: { w: 1.1, h: 0.17, cy: 0.56 },
  exhaust: 'single',
  diffuser: { half: 0.5, h: 0.33, z0: 1.6, fins: [-0.5, -0.17, 0.17, 0.5] },
  splitter: { w: 1.4, d: 0.36, proud: 0.03, canards: false },
  mirrorAt: [0.98, 0.965, -0.69], cabinW: 0.826,
  // (cars pass 1, 2026-12-01, the owner's iPhone garage: "Keep rendering the cars on the display menu": at the stage's
  // size the Rossini GT, the Folata and the Tempesta read as one body in three colours, the GT's machined twin-five and
  // the Folata's silver five-spoke both silver. The Folata's own five-spoke now gloss white with its machined lip: blue
  // over white, beside the GT's silver and the Tempesta's black; it was 0xb8bbbf metallic silver)
  wheel: 'five', rimColor: 0xe8eaed, rimFinish: 'paint', caliper: 0x1a1a1c, interior: 'brio',
  // (the garage pass, item 1) the Folata's soft round hood: the fenders only 1.2 cm higher, the bonnet a wide soft bulge
  // off the cowl (5.5 cm on the centre line at z -1.25, a broad crown, tapering to the old line by z -1.65)
  hyperHood: { lift: 0.012, z: [-1.1, -1.28, -1.5, -1.85], gap: 0.04, rise: 0.1,
    deck: { z: [-1.1, -1.25, -1.8, -1.9], h: [0.795, 0.5], inset: 0.05, fade: 0.12, soft: 0.05, crown: [0.018, 0.3] } },
};

const CORSA: ShapeParams = {
  ...GT, id: 'rossini-corsa', name: 'Tempesta', paint: 0xf5c518,
  ZF: -2.42, ZR: 2.36, YSILL: 0.11,
  axle: { zF: -1.33, zR: 1.32, r: 0.345, trackF: 0.868, trackR: 0.855, wF: 0.265, wR: 0.325 },
  arch: [0.39, 0.396],
  WP: [[-2.42, 0.85], [-2.2, 0.93], [-1.85, 0.975], [-1.33, 0.995], [-1.0, 0.968], [-0.6, 0.945], [-0.1, 0.938], [0.4, 0.958], [0.9, 0.995], [1.32, 1.015], [1.8, 1.005], [2.1, 0.985], [2.36, 0.955]],
  FH: [[-2.42, 0.46], [-2.15, 0.595], [-1.85, 0.718], [-1.55, 0.798], [-1.33, 0.828], [-1.0, 0.846], [-0.5, 0.862], [0.0, 0.876], [0.5, 0.905], [1.0, 0.945], [1.32, 0.958], [1.8, 0.952], [2.1, 0.948], [2.36, 0.968]],
  CC: [[-2.42, 0.41], [-2.15, 0.495], [-1.8, 0.595], [-1.5, 0.68], [-1.33, 0.735], [-1.12, 0.806], [-0.6, 0.848], [0.6, 0.872], [1.2, 0.89], [2.0, 0.925], [2.36, 0.955]],
  RH: [[-1.12, 0.81], [-0.85, 0.968], [-0.6, 1.103], [-0.4, 1.198], [-0.2, 1.266], [0.0, 1.296], [0.2, 1.306], [0.5, 1.274], [0.9, 1.175], [1.4, 1.06], [1.85, 0.975], [2.1, 0.935]],
  nose: { R: 0.34, p: 2.7, Ry: 0.1, tuck: 0.07, tuckY: 0.42 },
  tail: { R: 0.2, p: 2.6, Ry: 0.025, tuck: 0.09, tuckY: 0.6 },
  scallop: { depth: 0.08, z0: -0.6, z1: 0.48, e0: 0.86, e1: 0.97, yc: 0.51, h: 0.19 },   // (0.11 until the free cars' round 2: its shade drew a near-black smear on the yellow flank ahead of the intake on the stage)
  carbonRoof: true,
  intake: { z0: 0.54, z1: 0.88, y0: 0.37, y1: 0.66 },
  louvre: { z0: 0.92, z1: 1.86, x: 0.4, n: 9, blade: 'paint', engine: 'carbon' },
  frontLid: [[-0.52, -2.2], [0.52, -2.2], [0.57, -1.2], [-0.57, -1.2]],
  head: [[0.4, -2.26], [0.8, -2.17], [0.88, -2.0], [0.52, -2.08]],
  // (cars pass 2, item 2 of the brief: the Tempesta had the GT's twin lamps) its own, 'bolt': over each corner intake a
  // slim angular gloss-black housing, leaning, holding one lit stroke that runs out from the inner end, cuts back and down,
  // and runs out again to the corner: a lightning bolt (the storm)
  headStyle: 'bolt',
  headBlocks: { c: [0.66, 0.445], w: 0.4, h: 0.085, r: 0.01, lean: 0.05, slant: 0, tilt: 0.1, blocks: [],
    strokes: [{ p: [[0.485, 0.436], [0.665, 0.466], [0.615, 0.42], [0.84, 0.452]], w: [0.007, 0.024] }] },
  noseStyle: 'corsa', tailStyle: 'corsa',
  noseIntake: [[-0.45, 0.135], [0.45, 0.135], [0.4, 0.32], [-0.4, 0.32]],
  cornerIntake: [[0.54, 0.15], [0.87, 0.17], [0.81, 0.39], [0.56, 0.35]],
  rearMesh: { w: 1.42, h: 0.3, cy: 0.58 },
  exhaust: 'high',
  diffuser: { half: 0.72, h: 0.42, z0: 1.6, fins: [-0.72, -0.48, -0.24, 0, 0.24, 0.48, 0.72] },
  splitter: { w: 1.8, d: 0.55, proud: 0.11, canards: true },
  // (2026-12-21, owner-refs/briefs/prize-cars-2026-12-21.md build 1 item 4: "the light strips the paid cars have") a warm
  // lightning gold of its own along the splitter, the sills and the diffuser's mouth; its headlamp corners get turn signals
  led: { color: 0xfff0b8, halo: 0xf0a818, edge: 0x7a4e06 },
  // (no rear wing: the owner's call, 2026-11-24; the Corsa's downforce stays in its handling numbers)
  wing: null,
  scoop: true, bonnetVent: true, fenderVents: true,
  mirrorAt: [1.04, 0.97, -0.7], cabinW: 0.87,
  wheel: 'cl10', rimColor: 0x16171a, caliper: 0xc0161c, interior: 'corsa',
  // (the garage pass, item 1) the Tempesta's track hood: the fenders 2.5 cm higher over the front wheels behind a crisper
  // crease along the shut lines, the bonnet between them a flatter bulge off the cowl (5 cm on the centre line at
  // z -1.35, a narrow crown, tapering to the old line by z -1.75, a centimetre or two under its vent's rear edge)
  hyperHood: { lift: 0.025, z: [-1.12, -1.3, -1.62, -1.98], gap: 0.025, rise: 0.06,
    deck: { z: [-1.12, -1.32, -1.9, -2.0], h: [0.785, 0.5], inset: 0.05, fade: 0.1, soft: 0.04, crown: [0.008, 0.16] } },
  // (the garage pass, the audit's item 6: on Ultra by day Track Yellow read cream or khaki, the pale sky in the colour
  // coat's reflections washing it out (chase median saturation 0.43 against the paint's 0.90; the GT keeps 0.76). Its
  // factory paint takes the candy coat the reds take (car.ts candyFor, car-mats paint o.candy): those reflections tinted
  // toward its own yellow and the clear coat's sheen eased. Read for the candy only (metal and rough are the oc path's);
  // the hex as sold is unchanged, and the store's paints on this car are as they were)
  paintFinish: { metal: 0.62, rough: 0.36, candy: 0.75 },
};

const VELA: ShapeParams = {
  ...GT, id: 'vela-e', name: 'Vela E', brand: 'vela', paint: 0xf3f1ec,
  ZF: -2.36, ZR: 2.4, YSILL: 0.14,
  axle: { zF: -1.4, zR: 1.4, r: 0.35, trackF: 0.85, trackR: 0.848, wF: 0.255, wR: 0.295 },
  arch: [0.395, 0.4],
  WP: [[-2.36, 0.81], [-2.15, 0.905], [-1.85, 0.952], [-1.4, 0.975], [-1.0, 0.958], [-0.5, 0.946], [0.0, 0.946], [0.5, 0.96], [1.0, 0.985], [1.4, 0.995], [1.85, 0.985], [2.15, 0.958], [2.4, 0.915]],
  FH: [[-2.36, 0.49], [-2.1, 0.625], [-1.85, 0.735], [-1.6, 0.808], [-1.4, 0.838], [-1.0, 0.858], [-0.5, 0.875], [0.0, 0.888], [0.5, 0.908], [1.0, 0.935], [1.4, 0.948], [1.9, 0.944], [2.2, 0.935], [2.4, 0.94]],
  CC: [[-2.36, 0.455], [-2.1, 0.545], [-1.8, 0.64], [-1.5, 0.72], [-1.3, 0.77], [-1.12, 0.818], [-0.6, 0.858], [0.6, 0.88], [1.2, 0.9], [2.0, 0.918], [2.4, 0.925]],
  RH: [[-1.12, 0.822], [-0.85, 0.978], [-0.6, 1.113], [-0.4, 1.208], [-0.2, 1.277], [0.0, 1.306], [0.2, 1.313], [0.5, 1.292], [0.9, 1.238], [1.4, 1.14], [1.9, 1.03], [2.28, 0.955]],
  GB: [[-1.12, 0.82], [-0.5, 0.86], [0.1, 0.86], [0.6, 0.835], [1.2, 0.77], [1.8, 0.67], [2.28, 0.58]],
  ZC0: -1.12, ZC1: 2.28,
  nose: { R: 0.42, p: 2.3, Ry: 0.17, tuck: 0.075, tuckY: 0.5 },
  tail: { R: 0.26, p: 2.3, Ry: 0.035, tuck: 0.06, tuckY: 0.58 },
  scallop: { depth: 0.035, z0: -0.5, z1: 0.6, e0: 0.95, e1: 1.1, yc: 0.5, h: 0.14 },
  SG: { fb: [-0.92, 0.885], rb: [0.78, 0.952], rt: [0.62, 1.2], ftZ: -0.165 },
  RG: { x0: 0.56, x1: 0.44, z0: 0.78, z1: 1.78 },
  roofGlass: { z0: -0.1, z1: 0.66, x: 0.5 },
  intake: null, louvre: null,
  door: [[-0.9, 0.24], [0.52, 0.24], [0.6, 0.915], [-0.86, 0.885]],
  frontLid: [[-0.52, -2.18], [0.52, -2.18], [0.58, -1.25], [-0.58, -1.25]],
  head: [[0.52, -2.235], [0.84, -2.13], [0.87, -2.06], [0.56, -2.18]], headStyle: 'sail',
  // (Sunday's cars pass B, the owner 2026-12-03: "make sure all the other cars are as HD as possible"; cars pass 2 left
  // the Vela E's lamps "thin at the stage's size") its slim lamps lay on the fender tops, which the garage stage's camera
  // sees nearly edge-on: at phone size its nose read as white paint with no lamp. Its own slim signature, 'sail', moved
  // onto each front corner (which faces the stage's camera and the road), as cars pass 2 did for the Folata and the
  // Tempesta: a slim gloss-black housing turned up a little toward the outside, one long cool-white light guide along
  // its top edge and five small matrix cells in a row under it (the old lamp's light guide and five cells)
  headBlocks: { c: [0.615, 0.462], w: 0.33, h: 0.052, r: 0.02, lean: 0, slant: 0, tilt: 0.1, blocks: [],
    dots: [[0.515, 0.449, 0.0085], [0.557, 0.453, 0.0085], [0.599, 0.457, 0.0085], [0.641, 0.461, 0.0085], [0.683, 0.466, 0.0085]],
    strokes: [{ p: [[0.462, 0.466], [0.766, 0.497]], w: [0.011, 0.015] }] },
  noseStyle: 'vela', tailStyle: 'vela',
  noseIntake: [[-0.34, 0.17], [0.34, 0.17], [0.31, 0.235], [-0.31, 0.235]],
  cornerIntake: [[0.47, 0.2], [0.55, 0.2], [0.58, 0.41], [0.51, 0.41]],
  rearMesh: null,
  exhaust: 'none',
  diffuser: { half: 0.66, h: 0.34, z0: 1.75, fins: [-0.66, -0.33, 0, 0.33, 0.66] },
  splitter: { w: 1.5, d: 0.4, proud: 0.025, canards: false },
  handles: 'flush',
  mirrorAt: [1.03, 0.98, -0.7], cabinW: 0.87,
  wheel: 'aero', rimColor: 0x1e2024, caliper: 0x2d6fd8, interior: 'vela',
  // (the garage pass, item 1) the Vela E's clean hood: no fender lift and no crease, the bonnet one smooth, wide crown
  // off the cowl (4.4 cm on the centre line at z -1.32, tapering to the old line by z -1.75)
  hyperHood: { lift: 0, z: [-1.12, -1.3, -1.6, -1.95], gap: 0.03, rise: 0.08,
    deck: { z: [-1.12, -1.32, -1.9, -2.0], h: [0.805, 0.54], inset: 0.06, fade: 0.14, soft: 0.05, crown: [0.01, 0.32] } },
};

// The OC Hypercar Prototype 01, from the owner's reference sheet (PROJECT_OC_HYPERCAR.md section 3 and 4.2: 8.0 mm/px
// on the SIDE panel, anchored on the tyres; the width from the plate on the REAR panel). Its roof is 1.12 m, not the
// sheet's 1.05 m: the shared driver's frame needs room (section 3, "What the game's shared frame forces").
const HYPER: ShapeParams = {
  ...CORSA, id: 'oc-hyper', name: 'OC Hypercar Prototype 01', brand: 'oc', paint: GLACIER_SILVER.hex,   // Glacier Silver: the Founder Edition's own paint (src/game/founder.ts)
  ZF: -2.43, ZR: 2.29, YSILL: 0.07,
  // 3.00 m wheelbase; 0.70 / 0.74 m tyres; tracks 1.72 / 1.69 m
  // (2026-11-23, the owner's references of 2026-11-15: their side view puts the front wheel under the windscreen's
  // foot and the rear one close under the tail, a front overhang about half the wheelbase: the front axle 0.24 m back
  // and the rear one 0.08 m back, a 2.84 m wheelbase; the fenders, the haunches and the scoop follow the wheels)
  axle: { zF: -1.28, zR: 1.56, r: 0.35, rR: 0.37, trackF: 0.86, trackR: 0.845, wF: 0.275, wR: 0.345 },
  arch: [0.4, 0.42],
  // (M1b: the coke-bottle of the sheet's TOP: the front fenders and the rear haunches stand out as pods round a
  // waist of 0.845 m at the cabin; the haunches 1.045 m)
  WP: [[-2.43, 0.88], [-2.2, 0.96], [-1.9, 0.995], [-1.6, 1.0], [-1.28, 1.0], [-0.95, 0.948], [-0.7, 0.912], [-0.45, 0.87], [-0.2, 0.845], [0.15, 0.845], [0.45, 0.88], [0.8, 0.96], [1.2, 1.025], [1.56, 1.045], [1.95, 1.035], [2.17, 1.015], [2.29, 0.985]],
  // (2026-11-23: the references' fender humps hold their crest back over the moved wheel, about 0.82 m from z -1.5
  // to -1.15, measured on their side view at the tyres' scale; off the nose they keep the old climb, so the blades and
  // their beams stay under 0.5 m)
  // (judge round 1: the crest held up over the wheel to the cowl, 0.875 m from z -1.28 to -1.15 and falling to the
  // door from there, so both humps stand over the dash from the seat, as in the references' interior view)
  FH: [[-2.43, 0.36], [-2.3, 0.42], [-2.15, 0.485], [-2.0, 0.6], [-1.85, 0.695], [-1.7, 0.775], [-1.5, 0.845], [-1.28, 0.875], [-1.15, 0.875], [-1.05, 0.85], [-0.9, 0.805], [-0.75, 0.77], [-0.4, 0.72], [0.2, 0.77], [0.8, 0.84], [1.25, 0.87], [1.56, 0.875], [1.95, 0.84], [2.17, 0.79], [2.29, 0.75]],
  // the deck's centre: low between the front fenders (the sunken bonnet) and between the rear haunches (the recess
  // the spine and the openings sit in), up to a lip across the tail that carries the red bar
  // (M1b repair: the bonnet's middle 1 to 2.5 cm lower ahead of the cowl, so it no longer domes up into the hero
  // camera's view; its leading edge, which carries the lip, stays where it was)
  CC: [[-2.43, 0.33], [-2.25, 0.36], [-2.0, 0.41], [-1.75, 0.457], [-1.52, 0.507], [-1.15, 0.62], [-0.6, 0.74], [0.0, 0.82], [0.6, 0.84], [1.0, 0.78], [1.4, 0.72], [1.8, 0.69], [2.1, 0.7], [2.29, 0.72]],
  // (the windscreen springs from the deck at the cowl: no step under it)
  // (2026-11-23: the references' canopy ends over the rear wheel's leading edge, about 0.89 m at z 0.95, and the deck runs
  // on behind it between the haunches: the roof behind the seats' hoop (z 0.54) falls faster than the old fastback)
  RH: [[-1.15, 0.64], [-1.05, 0.745], [-0.9, 0.86], [-0.6, 0.97], [-0.4, 1.04], [-0.2, 1.09], [0.0, 1.115], [0.2, 1.12], [0.5, 1.1], [0.75, 1.01], [1.0, 0.92], [1.3, 0.87], [1.7, 0.84], [2.0, 0.81]],
  // the canopy: a narrow teardrop, about half the body's width at the cabin (the sheet's TOP), running back into a
  // narrow spine to the wing
  GB: [[-1.15, 0.47], [-0.7, 0.5], [-0.1, 0.5], [0.35, 0.45], [0.7, 0.32], [1.0, 0.24], [1.4, 0.17], [1.8, 0.13], [2.0, 0.11]],
  ZC0: -1.15, ZC1: 2.0, DROP: 0.1, ROLL: 0.2, P: 4, K: 0.035,
  // (2026-11-23: 2.6 -> 1.6, the humps' inner slopes rise sooner off the sunken centre. With the front wheels 0.24 m
  // back their wells' liners no longer stand up through the bonnet beside the cowl (car-body keeps them under the
  // skin); those dark walls had been much of v25's 'hood' from the seat. The slopes now carry it: the iPhone seat view's
  // hood share 1.8% (v25 2.0% with those walls in it), over the suite's
  // 1.6% floor, with the bonnet's centre line where it was)
  crown: 1.6,
  nose: { R: 0.3, p: 2.8, Ry: 0.12, tuck: 0.13, tuckY: 0.4 },
  tail: { R: 0.14, p: 2.7, Ry: 0.02, tuck: 0.08, tuckY: 0.5 },
  // the door's scoop: a deep, sharp-edged recess whose front and rear ends lean back down the side (the sheet's
  // fender trailing edge and the diagonal into the intake)
  // (2026-11-23: it runs on to the side intake's diagonal, so the intake sits in it, not across its rear ramp)
  scallop: { depth: 0.11, z0: -0.84, z1: -0.6, e0: 0.35, e1: 0.68, yc: 0.45, h: 0.18, pow: 4.5, rake: 1.1 },
  // the windscreen runs up the canopy to z -0.10 (1.11 m), 0.2 m further than the first cut, and the side glass's
  // front-top corner moves back with it so the A-pillar keeps its width: from the driver's seat (seatFwd below) the
  // header's lip then lies about 40 degrees above the eye line, over the top of the seat camera's frame both on a
  // 16:9 screen (its top edge 25 degrees up) and on a portrait phone (33 degrees up); at -0.3 it crossed a third of
  // the way down the 16:9 frame. From outside the screen and the smoked roof read as one dark canopy, as before
  WS: { zb: -1.15, zt: -0.1, xb: 0.47, xt: 0.38 },
  SG: { fb: [-0.95, 0.76], rb: [0.42, 0.87], rt: [0.28, 1.05], ftZ: -0.1, ftA: 0.38 },
  RG: { x0: 0.22, x1: 0.13, z0: 0.48, z1: 1.0 },
  // smoked glass across most of the roof, under the scoop, running into the rear screen and the spine behind it: from
  // above the canopy reads as one dark teardrop between silver flanks (the sheet's TOP); the camera of the side, front
  // and hero views is below the roof, so they still see the silver flanks (the sheet's SIDE and FRONT)
  // (it starts 0.04 m behind the windscreen's top, as before the windscreen grew)
  roofGlass: { z0: -0.06, z1: 0.47, x: 0.6 }, carbonRoof: false,
  // (M1b: the sheet's big scoop behind the door: a dark wedge from the door's rear edge down and back to the sill,
  // its front edge upright along the door, its rear edge the diagonal into the skirt; 0.179 m2 in side view, 1.8x
  // the first cut's 0.099)
  // (2026-11-23, the owner's references: a bigger triangle, its front edge leaning back from the sill behind the door to
  // an apex at 0.67 m over the scoop, its long diagonal down to the rear wheel: 0.205 m2 in side view; filled with mesh)
  intake: null, intakeQ: [[0.13, 0.27], [1.08, 0.27], [0.5, 0.67], [0.46, 0.67]],
  louvre: null,
  // its front and lower edges lie along the scoop's creases (2026-11-23: its rear edge along the intake's front edge)
  door: [[-0.56, 0.29], [0.13, 0.29], [0.47, 0.82], [-0.98, 0.8]],
  frontLid: [[-0.5, -2.25], [0.5, -2.25], [0.55, -1.25], [-0.55, -1.25]],
  // the blade: a slim lamp along the fender's lower front edge, sweeping up and out to the corner: its outer end
  // bends back up the fender's corner (bladeSweep), so in the FRONT view it climbs from 0.38 m at the inner end to
  // about 0.52 m at the outer end (the sheet: about 0.30 to 0.48 m), where a straight blade turned down over the corner
  head: [[0.45, -2.335], [0.9, -2.185], [0.915, -2.13], [0.47, -2.285]], headStyle: 'blade', bladeSweep: 0.125,
  headBlocks: undefined,   // (not the Tempesta's bolt lamps: cars pass 2)
  // M2 (M1b item 2): the blade is the face's main feature. The sheet's FRONT puts each blade's inner tip 0.47 m off the
  // centre and its outer end on the fender's corner (0.93 m), a straight slash under a smoked socket that is about
  // 70 mm deep at the outer end and tapers to nothing at the tip (HEADLIGHT DETAIL), with silver nose between the two
  // tips: so the blade runs the head quad's front edge from 0.45 m out round the corner, a lit face 25 mm tall that
  // narrows to a point over its inner eighth, under a socket that stands 6 mm (tip) to 70 mm (outer end) over it
  // (M1b repair: the face 34 mm tall, so it reads as the sheet's long lit bar from its low hero camera, under a deeper
  // socket that stands 18 mm (tip) to 85 mm (outer end) over it)
  blade: { h: 0.034, socket: [0.018, 0.085], tip: 0.12 },
  noseStyle: 'hyper', tailStyle: 'hyper',
  noseIntake: [[-0.48, 0.09], [0.48, 0.09], [0.43, 0.26], [-0.43, 0.26]],
  // the 'fang': a tall corner intake under the blade's outer half, an LED down its outer edge into the splitter
  // (M1b: inside the fang, so its LED runs down the fang's inner edge)
  cornerIntake: [[0.56, 0.1], [0.75, 0.1], [0.69, 0.3], [0.58, 0.3]],   // (round 4: its outer edge inside the fang's V)
  // (2026-11-23, the owner's references: a honeycomb panel filling the tail's recess, the twin round tips side by side on
  // the centre line in it, and the plate moved up under the tail's top edge, smaller)
  rearMesh: { w: 1.3, h: 0.2, cy: 0.49 },
  exhaust: 'centre',   // (round 4, rear34.png: three rounded-square outlets side by side, car-body)
  // the diffuser's mouth: a wide trapezoid under the plate (the sheet's REAR: its LED outline runs across at about
  // half the tail's width and angles down and out to the tail's lower corners)
  // (2026-11-23: the references' five tall carbon fins standing out behind the tail, in place of eight short strakes)
  // (round 4, the owner's 2026-11-23 rear34.png: fewer, larger fins: four 6 cm carbon blocks, evenly spaced, standing
  // further out, each edged ice blue along its top and trailing edge)
  diffuser: { half: 0.67, h: 0.36, z0: 1.75, fins: [-0.39, -0.13, 0.13, 0.39], top: 0.47, finTail: 0.19, finW: 0.06 },
  // (M1b: proud 0.24 -> 0.12, so the blade tucks under the nose: its leading edge 3 cm ahead of the lip's point)
  // (2026-11-23: the references' splitter stands well clear of the nose, about 0.2 m in their side view)
  splitter: { w: 1.94, d: 0.7, proud: 0.2, canards: false },
  wing: { span: 1.71, chord: 0.36, y: 0.98, z: 1.98, mountX: 0.42, plate: [0.55, 0.25] },
  scoop: true, bonnetVent: false, fenderVents: false, handles: 'hidden',
  // (judge round 1, the references: bigger mirrors on long stalks from the door's middle, not small ones at the
  // A-pillar's foot)
  mirrorAt: [1.0, 0.93, -0.66], mirrorScale: 1.15, mirrorStalk: 1.6, cabinW: 0.8,
  wheel: 'multi', rimColor: 0x101318, caliper: 0x1f4fd8,
  // the Corsa's carbon buckets, harnesses and roll hoop with the hypercar's own trim (cockpit.ts 'hyper')
  interior: 'hyper',
  // the driver sits 0.15 m lower, 0.10 m further in and 0.10 m further forward than the shared frame (eye at
  // (-0.27, 1.01, 0.0) m; decision 1 in PROJECT_OC_HYPERCAR.md, built to the 1.12 m roof). It was 0.20 m (eye at
  // 0.96 m) until 2026-11-16, when the owner's iPhone at 207 mph (v19) still showed only the fenders' tips: from 0.96 m
  // the sunken bonnet falls away at the same 14 degrees as the line over the cowl (0.645 m at the driver's x), so it
  // drew as a 2-degree sliver ("the hood being more presented"). 0.15 m was the plan's drop; its objection (the old
  // header 2-6 degrees above the eye line, across the road) went when the windscreen ran up to z -0.10 (WS above),
  // and the seat camera sits ahead of that header (eyeNudge). The wheel, the hands, the dash's rear and the display
  // rise with the driver, so the display still reads through the rim; 0.07 m stays to the headliner over the eye.
  // The sheet's occupants sit about 0.25 m off the centreline; M2's 0.27 m is kept (at 0.25 the narrowed buckets'
  // inner bolsters would sink another 2 cm into the console)
  sidewall: 0.75, seatDrop: 0.15, seatX: 0.27, seatFwd: 0.1,
  // the driver's left arm in the narrow tub (owner, 2026-11-17, v23: "Left arm is still getting mixed in between the
  // black shadow"): the door card's face is 0.22 m out of the driver's centreline (0.19 m at the slimmed armrest,
  // cockpit.ts), and a shirt sleeve at the elbow is about 5 cm in radius, so the left elbow keeps 0.14 m in and the
  // shoulders 0.165 m (both were 0.23-0.24 m: the elbow 2 cm into the door, the forearm behind its armrest)
  armRoom: 0.14,
  // the seat camera, 1 cm higher and 12 cm further forward than that eye (the driver leaning in): the header's lip
  // (z -0.10) is then over the camera, out of frame both ways up, the left A-pillar's foot leaves the frame's top
  // left, and the bonnet's rear half and nose stand over the cowl. The hands, wheel and dash stay where they are
  eyeNudge: [0, 0.01, -0.12],
  // in landscape and on a desktop its seat camera looks 0.24 rad down, not the others' 0.085 (2026-11-22): from that
  // eye the frame's bottom edge cut the wheel at its hub (the hub's cover from 97 % of the height down, its centre
  // below the frame at 852 x 393 and 1280 x 720, 200 mph) and the canopy's left frame crossed the upper left. Now the
  // hub sits whole in the frame (to 95 %; about 99 % at a standstill, the narrower view), the horizon at 32 % (the
  // portrait view's 31 %), the cluster at 70-77 % and the bonnet from 44 %. Portrait aims its own pitch, unchanged
  seatPitchL: -0.24,
  // and a few degrees wider (owner, 2026-11-23: "make ir field of view slightly bigger if necessary"; his interior
  // reference is a wide shot, both door cards, the console's screen and the seats' bolsters in frame): +3 degrees on a
  // phone held upright, past its 76-degree cap (at 393 x 852 with the default +10 and the speed's +4, a 49.5-degree width
  // becomes 51.9), +3 sideways and on a desktop. Portrait aims its pitch with the fov drawn, so the horizon holds at 31 %.
  // (+4 upright drew the bonnet at 1.5 % of the frame at 200 mph, under the hood check's 1.6 %)
  seatFov: [3, 3],
  // its bonnet is 0.25 m lower than the others': the hood camera comes down 0.15 m so its crests and V stay in frame
  hoodY: 0.85,
  // the LED family, as material colours: under ACES at the strip's 2.8x emissive a pale ice (the old 0xa6dcff) tone-maps
  // to white, so the strip's body is a deeper blue (0x1e6fd8 reads about (121,188,241) on screen), its outer glow
  // deeper still (0x0c4fb8, about (65,140,234)) and only a narrow hot centre is the pale ice (0x5eb8ff, about
  // (205,233,245)): the reference's strips sample about (122,152,190) with a (176,219,245) core. Founder Ice: reserved
  // to this car (src/game/founder.ts holds these three colours)
  led: { color: FOUNDER_ICE.core, halo: FOUNDER_ICE.halo, edge: FOUNDER_ICE.edge },
  // (2026-11-23: 12 mm, so the references' ice-blue tail blades over it carry the tail; it is still the stop light)
  // (judge round 1: no red bar in sight; h is the blades' height, 26 mm, and the stop lamp is hidden in the fascia,
  // car-body's recessed tail)
  // (the polish round, 2026-11-24, the owner: "thicker, brighter red tail blades": 38 mm, was 26)
  bar: { len: 1.66, h: 0.038 },
  // (2026-11-23, the owner's references, outside and from the seat: a black louvred panel on each fender hump's top,
  // ahead of the wheel, from its inner slope up to the crest; and a black vented section on the sunken bonnet's centre)
  // (judge round 1: the hump louvres move back over the wheel onto the humps' inner slopes and tops, where the
  // references' interior view shows them beside the dash; the centre is one black section 0.6 m wide at its rear,
  // narrowing toward the nose, with no painted spine between two panels)
  // (judge round 2: from the seat those panels sat outside the portrait frame, so none showed; as slim slots up the
  // humps' inner slopes back to the cowl, about 0.2 m across, they stand at both edges of the iPhone's seat view as in
  // the references' interior view, and read from outside as slots along the fender tops, not big squares)
  // (Sunday pass A, the owner's hood direction of 2026-12-03, owner-refs/briefs/hypercar-hood-seat-2026-12-03.md: "Place
  // one recessed vent just inside each front fender and preserve the smooth silver panel between them": the slots on
  // the humps' inner slopes are gone (one vent a side), and the black centre vent, which from the seat stood as a dark
  // jagged band over the dash's middle, is now two louvred vents inside the fenders with the bonnet's smooth silver
  // between them, below)
  ventsQ: undefined,
  // (judge round 2: the centre vent set back toward the cowl, z -1.95 to -1.35, so a pearl nose runs ahead of it, as
  // in the references, where it started 0.3 m behind the nose by the badge)
  // (Sunday pass A: one vent just inside each front fender, x 0.16 to 0.40 at its rear, narrowing toward the nose, its
  // five bold slats as the centre vent's; the smooth silver panel between them 0.32 m wide)
  // (the hood, round 2, 2026-12-07, the owner's guide's "two slim, dark, recessed vents": from the seat their rear 8 cm
  // lay on the deck's ramp, which faces the driver, and made 60 % of their height on screen; ending 4.5 cm further from
  // the windscreen, at the ramp's top, they are slim slots with silver under them; from outside 0.495 m long, was 0.54)
  bonnetVents: { x: [0.16, 0.4], z: [-1.88, -1.385], n: 6, taper: 0.75 },
  // (Sunday pass A, the same direction: "Raise the hood slightly over each front wheel and give each side one soft crease
  // that tapers toward the nose": the fenders 2 cm higher over the front wheel outboard of a soft crease that runs
  // along the front lid's shut line, 2 cm out from it, fading toward the nose; nothing changes behind z -1.25, so the
  // cowl, the windscreen's foot and the cockpit fitted to them are as they were)
  hyperHood: { lift: 0.02, z: [-1.25, -1.42, -1.7, -2.25], gap: 0.02, rise: 0.07,
    // (the car graphics pass, 2026-12-07, the owner's sightline guide: a rounded spine down the centre panel between the
    // vents, 3 cm over 12 cm each side of the centre line (was a 1.8 cm crown over 15 cm), the deck 1 cm lower, so from the
    // seat the band's edge rises over the centre and dips over each vent, and the spine's sides turn the light)
    // (the hood, round 2, 2026-12-07, the guide's "rounded ridge between the vents that rises toward the windscreen": the
    // spine 5.5 cm high by the windscreen (z[1]) falling to 3 cm at z[2] and on with the deck, its foot 14 cm each side,
    // at the vents' inner edges, so its flanks sweep down into them as the guide's do; it was 3 cm over 12 cm)
    deck: { z: [-1.29, -1.42, -1.62, -2.2], h: [0.645, 0.635], inset: 0.06, fade: 0.1, soft: 0.04, crown: [0.055, 0.14, 0.03] } },
  plate: { w: 0.36, h: 0.076, y: 0.59 },
  splitterStep: { w: 1.6, d: 0.5, h: 0.035 },
  thrusters: { x: 0.2, y: 0.26, r: 0.03 },
  // (M1b: lower, so the fangs come down silver at the nose and the haunches wrap the tail down to the valance)
  // (2026-11-23: the references' haunches stay pearl down to the diffuser behind the rear wheels)
  // (judge round 1: the tail's lower corners carbon round the diffuser, up to 0.38 of the side behind the rear wheels)
  lowCarbon: [0.3, 0.38],
  // (judge round 1: the references' side view shows the fin zone dark under a thin pearl lip, back to the fender's
  // upright front edge about 0.4 m behind the nose)
  // (2026-11-23, the owner's crop and judge round 2: as carbon quads of the skin its edge stepped with the stations and
  // the facets' normals, a sawtooth at the fender's front; now a gloss-black wedge drawn by the paint shader, its top
  // raked down toward the nose and its rear edge leaning back, so its edge is one clean line: masks below)
  noseCarbon: undefined,
  // a light, cool silver: at metalness 0.3 the faces turned away from the sun take the sky's light and still read
  // light (the front and rear views), and a warm sky doesn't turn the paint bronze
  // (M1b: metalness 0.3 -> 0.06 and the sky's reflection 1.2x: the front and rear faces, turned from the sun, read
  // nearer the sheet's light silver; second repair pass: the reflection 1.35x and the base coat drawn 1.2x lighter
  // (lift), so the rear view, whose recessed tail is mostly vertical silver lit by the sky's lower half, reads lighter
  // than before M1b: rear median (135, 150, 168) against HEAD's (125, 140, 157); the front then (166, 176, 193), past the
  // sheet's (152, 163, 185))
  // (2026-11-23, the owner's references: a pearl, not a chalk white: their paint shades from near white on the tops to
  // a mid silver on the flanks, with the sky and the road clearly in it. The base coat no longer lifted (1.2 -> 0.95),
  // a little more metal (0.2), a finer base (0.22) and the sky's reflection 1.5x)
  // (judge round 1: still flat chalk white at the matched angles, the door's median (201, 208, 215) against the side
  // reference's (147, 147, 155) with a third of its spread: more metal and reflection so the flanks take the road and
  // the sky, the base coat toned from the swatch's blue toward a neutral cool silver (#C8D3E8 -> about #C3C7CE, the
  // store's swatch unchanged), and a flake normal map on 'high')
  // (2026-11-23, the owner's crop: "pixels and color mismatches": grey, cloudy patches over the bonnet, the nose and the
  // fender that read as dirt. Measured at his camera: with metalness 0.62 the base coat mirrors the sky and the road
  // through every small turn of the skin's facets, and that, not the peel map or the baked occlusion (each toggled:
  // the bonnet's mid-frequency spread 7.75 and 7.54 against 7.75), drew the patches; at metalness 0 it fell to 6.55
  // and the patches went. 0.25 (6.54) keeps a little of the references' cool grey on the flanks: the white reads
  // clean, its reflections in the clear coat, as the owner's photos do)
  // (the car graphics pass, 2026-12-07, the owner's sightline guide, where the hood from the seat is a shaded silver and the
  // game's drew near white: flop, the factory silver's colour coat darker at a grazing angle and its clear coat's sky
  // there at half (car-mats paint o.flop: the hood beyond the deck's ramp is seen at N.V 0.2 to 0.3); and the cowl, the
  // sky's light on the panels that face the cabin just ahead of the windscreen down by up to three quarters (o.cowl: the
  // deck's ramp, seen near face on from the seat, mirrored the open sky behind the car, where a real one mirrors its own
  // cabin). The Founder Edition's Glacier Silver only (car.ts carPaint); the store's paints are as sold)
  // (the hood, round 2, 2026-12-07, the guide's "sculpted chrome-like silver": on the bonnet's upward faces ahead of the
  // windscreen only (car-mats paint o.hood), the base coat 0.7 as deep, its reflections of the sky 1.4x, and the clear
  // coat's sky at a grazing angle at 0.7 of full (the flop's 0.5 elsewhere), so the crests catch the light and the broad
  // faces read a cooler silver, not pale grey. Live-tuned on the round 2 build (Ultra, the seat): the band's luminance
  // p10/p50/p90 33/175/199 -> 33/168/207, the guide's 27/158/203; a Glacier Silver Founder Edition only, as flop/cowl)
  // (and only behind z -1.9, fading out by -2.0: from the seat the bonnet's crest, its edge against the road, lies at
  // z -1.70 to -1.83, so the nose ahead of it is never seen from there; over the whole bonnet the garage stage's hood fell
  // from luminance p50 170 to 154, away from the owner's garage image's 183)
  // (cars round 2, 2026-12-16, flopRetro: Retro Low's toon twin only, with the eye outside the cabin (car-mats paint
  // o.flopRetro): the flop's bands on a normal half way to up (0.5), the night's light half way to grey (0.5), the hood's
  // crest eased in over 0.94-0.995, three bands between N.V 0.2 and 0.75, 0.68 as bright at night)
  paintFinish: { metal: 0.25, rough: 0.25, env: 1.5, lift: 0.92, tone: [0.95, 0.9, 0.8], flakeMap: 512, flop: [0.45, 0.08, 0.55, 0.5], flopRetro: [0.5, 0.5, 0.94, 0.995, 3, 0.68, 0.2, 0.75], cowl: [-1.27, 0.9, 0.75, 0.55], hood: [-1.3, 0.7, 1.4, 0.7, -1.9] },
  tyreTint: 0x7a818e, discTint: 0x5c6068,
  // M1b, the face (the sheet's FRONT and hero): the lip runs from 0.33 m at the centre (the nose's blunt point at the
  // badge) up to the blades' inner tips and on under each blade to the fang; below it, inside the fangs, the nose
  // is set back 0.10 m into a dark intake zone with a central divider and angular fins
  face: { lip: [[0, 0.33], [0.45, 0.372], [0.585, 0.402], [0.675, 0.437], [0.72, 0.458], [0.81, 0.49]], xf: 0.8, recess: 0.1, fins: [[0, 0], [0.27, 0.012], [0.52, 0.03]], v: [0.3, 0.085, 0.49] },
  // (2026-11-23, the owner's references: ten tall carbon blades across the face, five a side, standing forward on the
  // splitter (finFwd) from its front third up under the lip, over a honeycomb mesh)
  // (round 4, the owner's 2026-11-23 front.png: "the front grill has way too many skirts ... these provided images only
  // have 5": FIVE blades, evenly spaced (a centre one and pairs at 0.27 and 0.52 m), under a carbon cross bar, between
  // the fangs' V-shaped inner edges (face.v), each lit ice blue)
  finFwd: 0.14,
  // M1b, the tail: recessed 0.10 m from the valance's top up to 7.5 cm under the tail's upper edge, inset 6 cm from
  // its sides, the haunches wrapping round it
  // (judge round 1: the opening out to 2.5 cm of the tail's sides and 5.5 cm under its top edge, a black fascia, not a
  // white frame round a mesh panel)
  tailRecess: { depth: 0.1, inset: 0.025, y0: 0.38, lip: 0.055 },
  archRound: true,
  // (the exterior carbon, M1b: about a third of the shared weave's brightness, less metal and a softer clear coat, so
  // the splitter, the skirts and the wing read black by day, as on the sheet, not tan under the golden-hour sky)
  carbonTint: 0x5d626b,
  // (M1b repair: the glass's direct and sky reflections cut to 0.3 and 0.45, so the night showroom's overhead strips
  // don't draw two white arcs across the canopy that read as struts)
  glassTint: [0.86, 0.45, 0.3],
  // (M1b repair) the nose's plan V: 0.13 m back at the fenders, so the bonnet comes to a blunt point at the badge; and
  // 5 mm skin stations through the face's recess step (ZF + 0.015 to 0.135, where the fangs meet it; 10 mm on phone)
  noseV: { d: 0.13, x: 0.62, c: 0.1, span: 0.5 },
  faceStations: [0.015, 0.135, 0.005, 0.01],
  // the gloss-black two-tone (x, z in plan; mirrored)
  masks: [
    // (M1b's bonnet spine, a narrow dark strip from the badge to the cowl with an arrow tip, is gone: the black
    // vented centre replaces it, judge round 1)
    // M1b: the A-pillars gloss black, so the canopy reads as one dark shape with no silver strut between the
    // windscreen and the side glass (the sheet's hero and FRONT)
    { plane: 'top', mirror: true, pts: [[0.4, -1.16], [0.53, -1.16], [0.45, -0.05], [0.36, -0.05]], soft: 0.005 },    // (M1b repair: and their steep outer faces, which the plan mask above leaves silver: between the windscreen and the
    // side glass that silver strip caught the night showroom's overhead strips as a white arc across the canopy; one
    // per side, as a side mask's range is on signed x)
    { plane: 'side', pts: [[-1.18, 0.64], [-0.1, 1.0], [-0.05, 1.3], [-1.18, 1.3]], soft: 0.005, range: [0.28, 0.62] },
    { plane: 'side', pts: [[-1.18, 0.64], [-0.1, 1.0], [-0.05, 1.3], [-1.18, 1.3]], soft: 0.005, range: [-0.62, -0.28] },
    // (2026-11-23, the owner's references: the canopy is one black shape, so the 4 cm header between the windscreen's
    // top and the smoked roof is gloss black too, not a silver line across it)
    { plane: 'top', mirror: true, pts: [[-0.05, -0.17], [0.47, -0.17], [0.47, 0.0], [-0.05, 0.0]], soft: 0.005 },
    // the intake zone under the lip (front-facing faces only; the lip's own front stays silver), in three pieces
    // that follow the lip's polyline and overlap
    { plane: 'front', mirror: true, side: -1, pts: [[-0.05, 0.0], [0.46, 0.0], [0.46, 0.366], [-0.05, 0.322]], soft: 0.004, range: [-3, -1.9] },
    { plane: 'front', mirror: true, side: -1, pts: [[0.44, 0.0], [0.69, 0.0], [0.69, 0.437], [0.44, 0.364]], soft: 0.004, range: [-3, -1.9] },
    // (round 4: the outer piece in two, so the dark zone's outer edge is the fang's V (face.v): out at the splitter, in to
    // 0.72 m at 0.30 m, out to the blade's end under the lip)
    { plane: 'front', mirror: true, side: -1, pts: [[0.6, 0.0], [0.81, 0.0], [0.72, 0.3], [0.6, 0.3]], soft: 0.004, range: [-3, -1.9] },
    { plane: 'front', mirror: true, side: -1, pts: [[0.6, 0.29], [0.724, 0.29], [0.808, 0.488], [0.6, 0.408]], soft: 0.004, range: [-3, -1.9] },
    // the nose's dark fin zone from the side (in place of noseCarbon's quads): a wedge from the nose back to the
    // fender's front edge, its top 0.24 m at the nose rising to 0.40 m, its rear edge raked back; side-facing faces only,
    // so the fangs' forward faces stay pearl; one per side (a side mask's range is on signed x)
    { plane: 'side', pts: [[-2.53, 0.0], [-2.07, 0.0], [-1.97, 0.4], [-2.53, 0.24]], soft: 0.004, range: [0.3, 1.3] },
    { plane: 'side', pts: [[-2.53, 0.0], [-2.07, 0.0], [-1.97, 0.4], [-2.53, 0.24]], soft: 0.004, range: [-1.3, -0.3] },
    // and the nose's corners under the lip, between the blade and the fins: their side-turned faces there carried the
    // lip's recess step in rows too coarse to follow it, a torn silver band (the face view); dark up to the lip
    { plane: 'side', pts: [[-2.62, 0.2], [-2.2, 0.2], [-2.2, 0.4], [-2.62, 0.44]], soft: 0.004, range: [0.45, 0.86] },
    { plane: 'side', pts: [[-2.62, 0.2], [-2.2, 0.2], [-2.2, 0.4], [-2.62, 0.44]], soft: 0.004, range: [-0.86, -0.45] },
    // (2026-11-23: the references' rear deck and haunch tops are all pearl: the old sheet's black spine behind the rear
    // screen, the dark deck over the tail and the haunches' teardrop openings are gone, as are the haunch fins and the
    // deck's louvres)
  ],
};

// The front lids sit fuller and higher than the first cut: a real mid-engine car's lid meets its nose at 0.55 to
// 0.62 m (pedestrian-impact rules), not 0.45. The game's hood camera (0, 1.0, -1.45) then sees the lid's leading
// edge along the bottom of the frame, and the driver sees the wings and the lid's crown over the dash.
function liftNose(P: ShapeParams, dy: number): ShapeParams {
  const zEnd = P.axle.zF + 0.3;
  const f = (z: number) => { const t = Math.min(1, Math.max(0, (z - P.ZF) / (zEnd - P.ZF))); return 1 - t * t * (3 - 2 * t); };
  const up = (K: K, k: number): K => K.map(([z, y]) => [z, +(y + dy * k * f(z)).toFixed(4)]);
  return { ...P, CC: up(P.CC, 1), FH: up(P.FH, 0.7) };
}

// The Rossini Scarlatta Crimson, the Chad car. The owner's Crimson reference (control/crimson/owner-ref-2026-11-30/, 14 pages;
// the owner, 2026-11-30: it replaces the first sheet in control/scarlatta/owner-ref-2026-11-29/) on the OC family's mid-engine
// body, kept distinct from the real production car the Crimson sheet resembles (the owner: "do whatever you think is best"):
// its signature is the crimson paint, bronze ten-spoke wheels with red calipers, the oval tail lamps with three red Y lights,
// red wing end plates, the bronze pinstripes and the oxblood, ivory and bronze cabin (M2b).
export const SCARLATTA_CRIMSON_RED = 0xa00e1c;
// (M2a repair, the owner: "It looks similar to our OC hypercar": the first cut wore the hypercar's body (its bubble canopy,
// fender humps and finned face). Its own body now: the Corsa's coupe (a full-width roof, smooth front wings, twin bonnet
// vents, a roof scoop, a wide lower intake with a splitter), lower and longer in the cabin like the Crimson, the roof in
// paint, slim lamps, the big wing on two pylons, twin centre tips, and the Crimson's oval Y lamps)
const lowRoof = (K: K, drop: number): K => K.map(([z, y], i) => [z, +(y - drop * Math.sin(Math.PI * i / (K.length - 1)) ** 0.8).toFixed(4)]);
// (2026-11-30, late: not built. The owner sent the first sheet again as the Chad car; SCARLATTA below is the car. This
// shape and its yLamps stay for a later decision, at no cost to any car)
export const SCARLATTA_CRIMSON: ShapeParams = {
  ...CORSA, id: 'rossini-scarlatta', name: 'Rovente Crimson', brand: 'rossini', paint: SCARLATTA_CRIMSON_RED,
  RH: lowRoof(CORSA.RH, 0.13),
  carbonRoof: false,
  headStyle: 'slim', headBlocks: undefined,
  fenderVents: false,
  wing: { ...HYPER.wing!, span: 1.86, plate: [0.5, 0.3] },
  exhaust: 'centre', plate: HYPER.plate,
  // bronze pinstripes on the splitter, sills and diffuser (the sheet's thin bronze edges: a warm, low glow)
  led: { color: 0xe8b47a, halo: 0x9a5e2a, edge: 0x4a2a10 },
  wheel: 'cl10', rimColor: 0x8e5a30, caliper: 0xd0121e,
  paintFinish: { metal: 0.55, rough: 0.16, env: 1.45, lift: 1, tone: [1, 1, 1], flakeMap: 512 },
  yLamps: { cx: 0.5, w: 0.40, h: 0.08 },
  // the Crimson's big side intake behind the door, its rounder tail and haunches, a lower, rounder nose
  intake: { z0: 0.32, z1: 1.0, y0: 0.3, y1: 0.72 },
  tail: { R: 0.36, p: 2.4, Ry: 0.06, tuck: 0.11, tuckY: 0.55 },
  nose: { R: 0.4, p: 2.5, Ry: 0.12, tuck: 0.08, tuckY: 0.4 },
  WP: CORSA.WP.map(([z, w]) => [z, +(w + 0.03 * Math.exp(-(((z - 1.25) / 0.45) ** 2)) - 0.02 * Math.exp(-(((z + 0.1) / 0.5) ** 2))).toFixed(4)]) as K,
};

// The Rossini Scarlatta, the Chad car, to the owner's first sheet (owner-refs/images/car2/reference-sheet.jpg, sent
// again 2026-11-30 ~10:50 PM PT as "the Chad car"; control/scarlatta/owner-ref-2026-11-29/NOTE.md reads it): the OC
// family's mid-engine layout in deep candy red with a gloss-black canopy and spine, gold-lit fins, ice-white headlamp
// slashes, a red light line across the tail, dark-chrome turbine wheels and red calipers. Kept apart from the OC
// Hypercar (the owner on M2a: "It looks similar to our OC hypercar"; and "Maybe not give a spoiler ... or make the
// spoiler look different"):
//   - no wing: the tail's own trailing edge kicks up into a low built-in lip (the deck's last 0.3 m rises 15 cm), and the
//     red light runs under it across the tail either side of the badge, dropping round the corners (the sheet's arch);
//   - the sheet's face in place of the hypercar's five upright carbon blades and cross bar: the nose comes to a point
//     and runs down between two big intakes as a painted keel, and each intake holds a stack of curved, gold-lit fins;
//   - no black louvred bonnet centre or hump slots (the sheet's bonnet is red either side of a black spine), no plate,
//     no thruster nozzles, no three square exhaust outlets: a tall diffuser whose centre fins are lit gold;
//   - a gold-lit fin stack in each side intake.
export const SCARLATTA_RED = 0x9c0c1a;
const keyed = (K: K, from: number, tail: K): K => [...K.filter(([z]) => z < from), ...tail];
const nosed = (K: K, to: number, head: K): K => [...head, ...K.filter(([z]) => z > to)];
// (2026-12-01, the owner's sheet of the Rovente's new front and rear: owner-refs/images/rovente-2026-12-01/
// rovente-front-rear-redesign.webp, sent back from the design brief "as i dont want it lloking similar to the oc hyper
// car"; the brief owner-refs/briefs/rovente-front-rear-2026-12-01.md; control/rovente-front-rear/README.md has the
// comparisons. In place of the second pass's low pointed wedge, its creased bonnet wedge, the blue blade lamps, the
// pylons and gold fin stacks, the red light line over a black mesh fascia and the tall finned diffuser:
//   - the nose smooth and rounded, its centre raised as a rounded ridge between the fender pods (noseDome), the pods
//     standing further forward (the plan V 0.12 m, was 0.30);
//   - on each pod's front a dark rounded housing with two stacked warm-white blocks (headBlocks, the 'block' lamps);
//   - the round gold R on the nose's front (noseBadge, goldBadge);
//   - under the nose's lip (a crease) a red chin, black intakes set back either side of it as slanted quads
//     (faceIntakes), a black slot low in the middle, and a thin carbon splitter with a gold line along its edge (no end fences, no step);
//   - a plain tail: a slim smoked lens each side with three red chevrons pointing in (chevrons: the tail lamps and brake
//     lamps), a small gold R between them, a black lower with twin oval tips and a low plain diffuser.
// The side (the flank, its channel, gills and pinstripes), the canopy, the scoop, the mirrors, the wheels, the paint and
// the cabin are the second pass's, unchanged.)
const SCARLATTA: ShapeParams = {
  ...HYPER, id: 'rossini-scarlatta', name: 'Rovente', brand: 'rossini', paint: SCARLATTA_RED,
  // (Sunday's cars pass B, the owner 2026-12-03 from the seat: "the hand still seems to be warped into the car right
  // there". Its wheel is wider at the grips than the hypercar's (0.195 m to the loop's widest, scarlatta-wheel.ts), so
  // at rest the back of the left hand stood up to 1.5 cm inside the door card's armrest band and upper panel, the watch
  // in its window switches (control/gfx/sunday-cars hands-probe.mjs). Its driver sits 2.5 cm further in than the
  // hypercar's: the eye, the wheel, the hands, the display and both seats move with it; the door stays.)
  seatX: 0.245,
  // the nose's centre a little fuller than the wedge's, and the built-in tail lip (the deck's centre and the haunches'
  // crests rise together to one edge)
  CC: keyed(nosed(HYPER.CC, -1.7, [[-2.43, 0.3], [-2.3, 0.345], [-2.1, 0.4], [-1.85, 0.452]]), 1.75, [[1.8, 0.7], [2.0, 0.725], [2.15, 0.79], [2.29, 0.858]]),
  // the fender pods stand up sooner off the nose, so their fronts carry the lamps; (pass 3: and the haunch: the
  // shoulder dips to 0.70 m at the door and climbs to 0.92 m over the rear wheel)
  FH: keyed(nosed(HYPER.FH, -1.8, [[-2.43, 0.36], [-2.33, 0.46], [-2.2, 0.565], [-2.05, 0.635], [-1.88, 0.69]]), -0.5, [[-0.4, 0.715], [-0.05, 0.7], [0.35, 0.725], [0.75, 0.81], [1.05, 0.88], [1.3, 0.915], [1.56, 0.967], [1.8, 0.94], [1.95, 0.92], [2.1, 0.91], [2.2, 0.905], [2.29, 0.9]]),
  nose: { R: 0.28, p: 2.6, Ry: 0.06, tuck: 0.1, tuckY: 0.36 },
  noseV: { d: 0.12, x: 0.7, c: 0.22, span: 0.6 },
  // (Sunday's cars pass B, the owner's direction for the hood from the seat, owner-refs/briefs/hypercar-hood-seat-2026-12-03.md,
  // "the same principle for the rovente": from the driver's eye the ridge's far end, 10 cm over the deck near the nose,
  // stood up in the middle of the bonnet's band as a hump between two dips, the pods either side. A third lower and
  // broader, so the band's middle is low and broad, one smooth line from pod to pod, the lane markings clear over it;
  // from outside the raised centre between the pods reads as before. Was h 0.055 / 0.1 / 0.085 / 0.045 / 0 at z -2.43 /
  // -2.25 / -1.9 / -1.5 / -1.25, w 0.24 / 0.32 / 0.42 at -2.43 / -1.9 / -1.25)
  noseDome: { h: [[-2.43, 0.05], [-2.25, 0.07], [-1.9, 0.055], [-1.5, 0.025], [-1.3, 0]], w: [[-2.43, 0.3], [-1.9, 0.42], [-1.3, 0.5]] },
  bonnetWedge: undefined, skinT: [48, 30],
  headStyle: 'block', blade: undefined, bladeSweep: undefined,
  headBlocks: { c: [0.785, 0.505], w: 0.235, h: 0.18, r: 0.05, lean: 0.015, slant: 0.02, blocks: [[0.805, 0.548, 0.14, 0.038], [0.77, 0.476, 0.13, 0.034]] },
  noseBadge: { y: 0.4, r: 0.05 }, goldBadge: true,
  // (the lower nose red down to the splitter, as the sheet's fangs and chin; the haunches' carbon behind the rear wheels stays)
  lowCarbon: [0, 0.38],
  wing: null,
  bar: undefined, tailBadge: true,
  exhaust: 'oval', plate: undefined, thrusters: undefined,
  // The rear lip continues the full width of the haunches. Its undercuts and
  // the exhausts are built from the last skin station in rovente-tail.ts.
  tail: { R: 0.046, p: 2.7, Ry: 0.014, tuck: 0.045, tuckY: 0.47 },
  tailStyle: 'rovente', tailRecess: undefined, rearMesh: null,
  chevrons: { x0: 0.621, x1: 0.919, y: 0.63, h: 0.169, n: 3 },
  tailLower: 0.36,
  // (Sunday's cars pass B) the metal mesh grille across the black lower, the oval tips through it
  tailGrille: { x: 0.66, y: [0.19, 0.335], slant: 0.08, r: 0.024, frame: 0.011, proud: 0.016, tile: 0.15 },
  // and a vent either side of the black spine's middle (its edge the mask's below: 0.33 m at z 0.93 to 0.12 m at 2.3)
  deckMesh: { z: [1.28, 1.92], x: [0.022, 0.04], edge: [0.33, 0.12], edgeZ: [0.93, 2.3] },
  diffuser: { half: 0.947, h: 0.405, z0: 1.85, fins: [-0.46, 0, 0.46] },
  bonnetVents: undefined, ventsQ: undefined,
  // the face: under the nose's lip (0.33 m, a crease drawn as a shut line) the chin flush with the nose (set back 6 or
  // 3 cm, the step tore in the skin's rows: dropped); the intakes either side of it set back 12 cm, black; no fins,
  // keel, fin stacks or cross bar; no corner intakes
  face: { lip: [[0, 0.33], [0.45, 0.325], [0.75, 0.315], [0.9, 0.31]], xf: 0.92, recess: 0, fins: [], bar: false },
  faceIntakes: { q: [[0.44, 0.3], [0.76, 0.3], [0.85, 0.1], [0.53, 0.1]], depth: 0.12 },
  cornerIntake: null,
  // the black slot low in the middle of the chin (the front cap's opening, its honeycomb behind it)
  noseIntake: [[-0.4, 0.105], [0.4, 0.105], [0.38, 0.165], [-0.38, 0.165]],
  finFwd: 0, faceStations: [0.015, 0.3, 0.006, 0.012],
  // the thin splitter, its edge lit gold (the LED family below): no end fences, no raised step
  splitter: { w: 1.88, d: 0.52, proud: 0.09, canards: false }, splitterFence: [0, 0], splitterStep: undefined,
  // the side: one scooped opening behind the door. The door's scoop runs deeper and ends in a steep wall (0.14 m of it,
  // leaning back down the side); the intake lies on that wall, so it faces forward out of the scoop, and the lit fins
  // lie across it, inside
  scallop: { ...HYPER.scallop, depth: 0.15, e0: 0.5, e1: 0.64 },
  // (pass 3, the sheet's SIDE: this car's own flank, in place of the hypercar's scoop and triangle. A dark channel
  // opens behind the front wheel, a hand deep, and runs the door's length under a red spear whose lower edge, the
  // lip, sharpens and climbs toward the rear wheel's top; behind the door the channel is 0.2 m deep and is the
  // intake. Its floor is gloss carbon, a honeycomb over the intake, a comb of gold-lit gills leaning back along
  // it, a gold pinstripe under the lip. The haunch stands 4.5 cm higher over the rear wheel and the door's shoulder
  // dips 2 cm lower ahead of it, so it reads as a muscle over the wheel; the scallop above is no longer used.)
  flank: {
    top: [[-0.95, 0.5], [-0.4, 0.475], [0.2, 0.47], [0.6, 0.53], [0.95, 0.615], [1.2, 0.665]],
    bot: [[-0.95, 0.3], [1.2, 0.3]],
    depth: [[-0.875, 0], [-0.8, 0.04], [-0.5, 0.05], [0, 0.066], [0.4, 0.095], [0.75, 0.17], [0.98, 0.2], [1.05, 0.2], [1.085, 0.1], [1.12, 0]],
    lip: [[-0.9, 0.07], [-0.2, 0.065], [0.25, 0.055], [0.55, 0.04], [1.1, 0.034]],
  },
  flankBlade: { z0: -0.845, z1: 1.112, mesh: 0.36, gills: 5 },
  skinS: [34, 18],
  intakeQ: undefined, intakeFins: undefined,
  // warm gold light (the sheet's gold-lit gills, pinstripes and splitter edge); the headlamps are the 'block' lamps' warm white
  led: { color: 0xffd9a0, halo: 0xd08a2e, edge: 0x7a4612 },
  // dark chrome turbine wheels: seven swept blades in a near-black mirror, the red calipers showing through
  wheel: 'blade', rimColor: 0x3a3d42, rimRough: 0.1, caliper: 0xd0121e,
  // a candy coat: deep and glossy, no pearl lift (second pass: a little less of a mirror, so the showroom's strips lie
  // on the bonnet as soft streaks, not as the rings that read as a target painted on it)
  // (cars pass 1, 2026-12-01: it read pink from the chase camera by day on the standard Low look, the pale sky over the
  // whole deck and haunches at env 1.3: now a full candy coat (car-mats paint o.candy) and the sky at 0.8)
  // (the cars pass 2026-12-16, retroCandy, the candy on Retro Low: deep, light, N.V from, N.V to, steps, blue boost, night
  // gain; its sky rim at the crests was taken off in the review's repair; cars round 2: and the tail's own level by day and
  // its night gain, the faces that look back, so the tail reads red, not maroon-black, from the chase camera)
  // (cars round 2, retroForm, the bonnet's shape near the eye (car-mats paint o.retroForm): within 3.5 m of the eye,
  // easing out by 5.5 m (the hood camera's and the seat's bonnet, not the chase camera's car), deep 0.3 and light 1.0 in
  // place of 0.5 and 0.85, and the crest (the faces within acos 0.985 of straight up) 1.35x. The candy's steps
  // (retroCandy[4], uRetroCandyBand.x) went from three to four everywhere, the chase camera's car included)
  paintFinish: { metal: 0.45, rough: 0.22, env: 0.8, lift: 1, tone: [1, 1, 1], flakeMap: 512, candy: 1, retroCandy: [0.5, 0.85, 0.2, 0.7, 4, 2.5, 1.2, 1, 2], retroForm: [0.3, 1.0, 0.985, 1.35], flop: [0.6, 0.08, 0.55, 0.5], flopTint: 0.5 },
  masks: [
    // the hypercar's A-pillars and header (its nose's black side wedges and corners are left off: on this car's swept
    // fenders they lay across the paint beside the lamps as black patches)
    ...(HYPER.masks ?? []).filter((m) => m.plane !== 'front' && !(m.plane === 'side' && m.pts[0][0] < -2)),
    // the black intakes either side of the chin (faceIntakes.q, a hair larger so the recess's walls are black too), and
    // the black band low across the chin round the centre slot
    { plane: 'front', mirror: true, side: -1, pts: [[0.428, 0.318], [0.772, 0.318], [0.87, 0.06], [0.515, 0.06]], soft: 0.004, range: [-3, -1.6] },
    { plane: 'front', mirror: true, side: -1, pts: [[-0.05, 0.06], [0.53, 0.06], [0.52, 0.18], [-0.05, 0.18]], soft: 0.004, range: [-3, -1.6] },
    // the sheet's TOP: a black spine behind the canopy to the tail's lip (the bonnet's black spine is left off: facing
    // the lights it mirrored them and read as grey primer down the wedge)
    { plane: 'top', mirror: true, pts: [[-0.03, 0.0], [0.47, 0.0], [0.33, 0.95], [-0.03, 0.95]], soft: 0.006 },
    { plane: 'top', mirror: true, pts: [[-0.03, 0.93], [0.33, 0.93], [0.12, 2.3], [-0.03, 2.3]], soft: 0.006 },
  ],
};

export const SHAPES: Record<CarId, ShapeParams> = {
  'rossini-gt': liftNose(GT, 0.075), 'rossini-brio': liftNose(BRIO, 0.07), 'rossini-corsa': liftNose(CORSA, 0.065), 'vela-e': liftNose(VELA, 0.085),
  // the hypercar keeps its nose low (the sheet's nose is about 0.40-0.45 m at the tip): a token lift only
  'oc-hyper': liftNose(HYPER, 0.02),
  'rossini-scarlatta': liftNose(SCARLATTA, 0.02),
};
// the driver's frame for this car, as an offset from the shared one (spec.ts EYE, WHEEL_AT, GRIP): [x, y, z] for
// the driver's side (the passenger's seat mirrors x). Zero for every car but the hypercar.
export const seatOffset = (P: ShapeParams): [number, number, number] => [P.seatX !== undefined ? 0.37 - P.seatX : 0, -(P.seatDrop ?? 0), -(P.seatFwd ?? 0)];
// the rear tyre's radius (the hypercar's are bigger than its fronts)
export const rearR = (P: ShapeParams) => P.axle.rR ?? P.axle.r;
export const shapeFor = (id: CarId = 'rossini-gt') => SHAPES[id] ?? GT;

// The earned (standard) OC Hypercar's strips and blades: a plain neutral white, never Founder Ice (the paid Founder Edition's
// lights, reserved to it: src/game/founder.ts). Same geometry, a different light.
export const STANDARD_LED = { color: 0xf1f3f6, halo: 0xa6aeb8, edge: 0x6a727c };
export type Edition = 'founder' | 'standard';
