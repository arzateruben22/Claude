// The eight characters as blocky toy figures (owner, 2026-12-06): built to the owner's four-view character sheets in
// owner-refs/images/blocky-cast-2026-12-06 (their colour codes as printed, transcribed in
// owner-refs/briefs/blocky-cast-sheets-2026-12-06.md). The ids are cast.ts's. Our own style: rounded matte blocks, no
// other toy maker's names, marks or likenesses. The realistic catalog in cast.ts (the people builder's parameters, the
// cockpit arms' sleeves and skin) is left as it was; this file is what the on-foot figures, the picker's turntable and
// the portraits are built from.
// Proportions are shares of the character's height (cast.ts heightCm), read off the sheets' front and side views: the
// head about a fifth of the height and nearly as wide as the torso, no neck, the torso a third, the legs the rest with
// the knee's seam a little above a quarter of the height. Widths are drawn at WIDTH (layout in figure.ts) of the sheets'
// so that neighbours on bar stools and benches touch less.
import type { FaceId } from './faces';

export interface Build {
  /** to the top of the head, metres (hair, a cap and heels add to it) */
  H: number;
  /** the head: width, height, depth (shares of H) */
  head: [number, number, number];
  /** the torso (shares of H): width at the shoulders, at the waist, at the hips (the pelvis), depth; a bust and a belly */
  torso: { w: number; waist: number; hip: number; d: number; bust?: number; belly?: number };
  /** the arms' width (share of H) */
  arm: number;
  /** (Chad, 2026-12-28; the owner: "Yes fix his skeleton so the arms match") a skeleton of his own, his sculpted figure's only (whoever in
   *  the crowd or on the staff is drawn from him keeps everybody's): the upper arm and the forearm (shares of H; everybody's are 0.15 and
   *  0.13, a toy's short arms), and how he stands (figure.ts Stance) */
  frame?: { upper: number; fore: number; stance: { hang: number; fwd: number; bend: number; knees: number; sit?: number } };
}
export type ShoeKind = 'sneakers' | 'chunky' | 'oxfords' | 'slides' | 'blockHeels' | 'stilettos';
export interface Look {
  pieces?: Partial<Record<'top' | 'bottom' | 'shoes' | 'gloves',string>>;
  gloves?: number;
  /** an outfit's own blocks by colour (with the lighter tone of their bevels, if any) and what they are made of (ultra/wardrobe/cloth.ts) */
  fabrics?: [color: number, fabric: number, edge: number | undefined, slot: 'top' | 'bottom' | 'shoes' | 'gloves'][];
  /** a faint light of its own on the whole figure, so that black clothes keep their shape where no lamp reaches (a car park or a
   *  patio at night, above all in the Low look); far too weak to see by day */
  fill?: number;
  /** (Chad from his fourth take, 2026-12-21) the sculpted, realistic head of sculpt.ts and the shaped body of shape.ts instead of
   *  the blocks; his crowd look-alikes and a staff uniform go without it (person.ts) */
  sculpt?: boolean;
  id: FaceId;
  skin: number;
  build: Build;
  /** 'gent' (Chad from 2026-12-21): slicked back from a crisp part on his left, short tapered sides and back (hair.ts), its
   *  raised strands in the cooler, lighter `sheen`; 'chad' is his swept-back wavy hair of before (kept, worn by nobody). 'long' (Kate from
   *  2026-12-21): long and straight from a centre part (long-hair.ts), `root` and `tip` its darker and lighter ends; 'kate' is
   *  her swept fringe and low ponytail of before (kept, worn by nobody) */
  hair: { color: number; style: 'long' | 'kate' | 'chad' | 'gent' | 'bald' | 'chadaline' | 'leila' | 'jas' | 'danny' | 'mateo'; sheen?: number; root?: number; tip?: number; tie?: number; beard?: number };
  /** the top: what shows in an open outer layer's front, or the whole torso */
  /** 'sport': a fitted longline sports top, a straight neckline and wide straps, a sliver of skin above the waistband */
  top: { kind: 'tee' | 'tank' | 'henley' | 'shirt' | 'dress' | 'sport'; color: number; buttons?: number; sleeve: 'short' | 'none' | 'long' };
  outer: null | {
    /** 'coat': the plain shell under an outfit's own fronts, collar and cuffs (ultra/wardrobe); `puff` how full its sleeves are (share of H) */
    kind: 'overshirt' | 'suit' | 'blazer' | 'bomber' | 'shrug' | 'coat'; color: number; puff?: number;
    sleeve: 'shortRolled' | 'long' | 'upper';
    /** sleeves in another colour than the body (a club jacket): the driving arms wear it */
    sleeves?: number;
    /** two chest pockets with flaps, one chest pocket, or flap pockets at the hips */
    pockets?: 'chest2' | 'chest1' | 'hips';
    buttons?: number; zip?: number; rib?: number;
    /** a shirt's cuffs at the wrists (the suit) */
    cuff?: number;
    /** (the suit) double-breasted and buttoned: the front closed to a short V at the chest, peak lapels, six buttons in
     *  two columns of three, the front edge down his right side; unset, the single-breasted suit of one button */
    double?: boolean;
    /** (the suit) its lapels' and collar's satin; `edge` the lighter tone every bevel of the cloth runs to, which keeps black
     *  cloth's form in the dark; how rough the cloth is */
    satin?: number; edge?: number; rough?: number;
  };
  /** 'leggings': fitted, full length, a high waistband, a slim side stripe (`stripe`). Otherwise `stripe`: a dress trouser's satin stripe down the outside and a pressed crease down the front; `edge`, `rough` as the
   *  outer layer's */
  bottom: null | { kind: 'trousers' | 'jeans' | 'cargo' | 'shorts' | 'chinos' | 'leggings'; color: number; turnUp?: boolean; stripe?: number; edge?: number; rough?: number };
  /** a dress's skirt to mid-thigh */
  skirt?: number;
  shoes: { kind: ShoeKind; color: number; sole: number; laces?: number; edge?: number; rough?: number };
  acc: {
    studs?: number; hoops?: number; chain?: number; rings?: number; sunglassesUp?: number; pocketSquare?: number;
    /** the glasses' arms back to the ears (the frame itself is on Danny's decal) */
    glassesArms?: number;
    /** sunglasses worn over the eyes (Chad from 2026-12-21): two dark lenses placed on the decal's own eyes (faces.ts
     *  eyesOn), a thick frame, a bridge, temples back to the ears with a tiny plain `pin`, a light streak across each lens
     *  (shades.ts). Our own plain shape: no maker's outline, no mark */
    sunglasses?: { lens: number; frame: number; glint: number; pin?: number };
    /** a cut stone in each ear, in a setting of this colour (Chad, only his) */
    diamondStuds?: number;
    /** `diamonds` (Chad from 2026-12-21, only his): the dress watch set with stones (watch.ts) instead of a band and a face */
    watch?: { band: number; face: number; side: 'L' | 'R'; diamonds?: boolean };
    /** a thin fitness band with a small plain screen (our own, no mark) */
    fitBand?: { band: number; face: number; side: 'L' | 'R' };
    bangle?: { color: number; side: 'L' | 'R' };
    cap?: { crown: number; brim: number; mark: number };
  };
}

export const LOOKS: Record<FaceId, Look> = {
  // Mateo (sheet "Mateo Character Turnaround Sheet"): Skin #B77D55 · Hair #201C1B · Cap #202124 · Brim #777A80 · OC
  // #FFFFFF · Tee #292A2D · Chain #BEC4CA · Jeans #273244 · Shoes #191A1D. A black cap with white block letters "OC" and
  // a grey flat brim; tight black curls as chunky blocks round the head under the cap; a black tee with short sleeves
  // over the shoulders; a thin silver chain in a U; dark navy jeans; black sneakers. The broadest torso of the eight.
  'mateo-reyes': {
    id: 'mateo-reyes', skin: 0xb77d55,
    build: { H: 1.75, head: [0.215, 0.215, 0.205], torso: { w: 0.31, waist: 0.31, hip: 0.3, d: 0.18, belly: 0.01 }, arm: 0.115 },
    hair: { color: 0x201c1b, style: 'mateo' },
    top: { kind: 'tee', color: 0x292a2d, sleeve: 'short' }, outer: null,
    bottom: { kind: 'jeans', color: 0x273244 },
    shoes: { kind: 'sneakers', color: 0x191a1d, sole: 0x2b2c30 },
    acc: { chain: 0xbec4ca, cap: { crown: 0x202124, brim: 0x777a80, mark: 0xffffff } },
  },
  // Danny ("Danny four-view character sheet"): Skin #D9A67A · Hair #201C1B · Glasses #8F959B · Overshirt #6B7851 · Tee
  // #FFFFFF · Chinos #8A8F95 · Sneakers #F2F2F2 · Watch #B0B5BB · Watch face #F7F7F7. Thick black hair swept up and to
  // one side; the rectangular glasses on his decal (their arms here in 3D); an olive overshirt, sleeves rolled above the
  // elbow, one chest pocket on his left, buttons down his right front, open over a white tee; grey chinos; white
  // sneakers; a silver watch on his left wrist.
  'danny-tran': {
    id: 'danny-tran', skin: 0xd9a67a,
    build: { H: 1.72, head: [0.205, 0.21, 0.2], torso: { w: 0.28, waist: 0.275, hip: 0.27, d: 0.16 }, arm: 0.105 },
    hair: { color: 0x201c1b, style: 'danny' },
    top: { kind: 'tee', color: 0xffffff, sleeve: 'short' },
    outer: { kind: 'overshirt', color: 0x6b7851, sleeve: 'shortRolled', pockets: 'chest1', buttons: 0x55613f },
    bottom: { kind: 'chinos', color: 0x8a8f95 },
    shoes: { kind: 'sneakers', color: 0xf2f2f2, sole: 0xffffff },
    acc: { glassesArms: 0x8f959b, watch: { band: 0xb0b5bb, face: 0xf7f7f7, side: 'L' } },
  },
  // Marcus ("Marcus lifeguard character sheet"): Skin #4B2E1F · Beard #201C1B · Sunglasses #292A2D · Henley #BEC4CA ·
  // Button #FFFFFF · Shorts #C9B184 · Sandals #6B4A3B · Sandal sole #3E2B22. Bald, small block ears; a full black beard
  // (on the decal, and round the jaw in 3D); a scar through his right eyebrow (decal); dark sunglasses pushed up on top
  // of his head; a light-grey short-sleeve henley with three white buttons; khaki shorts with turned-up hems; brown
  // slide sandals with the toes showing. Tall and broad.
  'marcus-bell': {
    id: 'marcus-bell', skin: 0x4b2e1f,
    build: { H: 1.88, head: [0.205, 0.215, 0.2], torso: { w: 0.3, waist: 0.285, hip: 0.28, d: 0.17 }, arm: 0.115 },
    hair: { color: 0x201c1b, style: 'bald', beard: 0x201c1b },
    top: { kind: 'henley', color: 0xbec4ca, buttons: 0xffffff, sleeve: 'short' }, outer: null,
    bottom: { kind: 'shorts', color: 0xc9b184, turnUp: true },
    shoes: { kind: 'slides', color: 0x6b4a3b, sole: 0x3e2b22 },
    acc: { sunglassesUp: 0x292a2d },
  },
  // Leila ("Leila character turnaround sheet"): Skin #B6865C · Hair #402D24 · Blazer #B48A5D · Top #F3E7D5 · Pants
  // #1D1D1F · Shoes #1D1D1F · Earrings #D4AF37. Long dark-brown wavy hair from a side part, over the shoulders and down
  // the back; gold hoops; a camel blazer to the hip with notched lapels and flap pockets over a cream top; black
  // trousers; black low block heels.
  'leila-farahani': {
    id: 'leila-farahani', skin: 0xb6865c,
    build: { H: 1.68, head: [0.2, 0.21, 0.195], torso: { w: 0.26, waist: 0.235, hip: 0.26, d: 0.15, bust: 0.006 }, arm: 0.095 },
    hair: { color: 0x402d24, style: 'leila' },
    top: { kind: 'shirt', color: 0xf3e7d5, sleeve: 'long' },
    outer: { kind: 'blazer', color: 0xb48a5d, sleeve: 'long', pockets: 'hips' },
    bottom: { kind: 'trousers', color: 0x1d1d1f },
    shoes: { kind: 'blockHeels', color: 0x1d1d1f, sole: 0x1d1d1f },
    acc: { hoops: 0xd4af37 },
  },
  // Jas ("Jas four-view character sheet"; her decal confirmed by the owner): Skin #D8A77A · Hair #201C1B · Jacket
  // #202124 · Tank #FFFFFF · Zipper #A7A9AC · Ribbing #292A2D · Jeans #C7D8EA · Sneakers #FFFFFF · Hair tie #191A1D. A
  // high black ponytail falling down her back, strands framing the face; a puffy black bomber, open, grey zipper edges,
  // ribbed cuffs, hem and collar; a white tank; wide light-wash jeans; chunky white sneakers. Petite.
  'jas-cruz': {
    id: 'jas-cruz', skin: 0xd8a77a,
    build: { H: 1.6, head: [0.21, 0.215, 0.2], torso: { w: 0.285, waist: 0.275, hip: 0.265, d: 0.17, bust: 0.004 }, arm: 0.112 },
    hair: { color: 0x201c1b, style: 'jas', tie: 0x191a1d },
    top: { kind: 'tank', color: 0xffffff, sleeve: 'none' },
    outer: { kind: 'bomber', color: 0x202124, sleeve: 'long', zip: 0xa7a9ac, rib: 0x292a2d },
    bottom: { kind: 'jeans', color: 0xc7d8ea },
    shoes: { kind: 'chunky', color: 0xffffff, sole: 0xf0f0f0 },
    acc: {},
  },
  // Kate (owner, 2026-12-21: "Change the blonde [character] to have straight blond hair and wearing a gym set", "Bigger lips
  // too"). Skin and freckles as the sheet's (#C58A5F, the decal). Long straight blonde hair from a centre part, darker at the
  // roots (long-hair.ts); a matching gym set in plum: a longline sports top with wide straps, high-waist full-length leggings
  // with a slim pale side stripe; white trainers with a plum sole; a thin fitness band on her left wrist. Fuller rose lips
  // (faces.ts, `full`). (Before: the sheet's low ponytail in #E6D3AB, style 'kate', a light-blue overshirt, a white tee,
  // olive cargo trousers and navy sneakers.)
  'kate-morgan': {
    id: 'kate-morgan', skin: 0xc58a5f,
    build: { H: 1.75, head: [0.2, 0.21, 0.195], torso: { w: 0.275, waist: 0.27, hip: 0.27, d: 0.16, bust: 0.004 }, arm: 0.105 },
    hair: { color: 0xd8a650, root: 0x946730, tip: 0xe7bf74, sheen: 0xf2d592, style: 'long' },
    top: { kind: 'sport', color: 0x64245a, sleeve: 'none' },
    outer: null,
    bottom: { kind: 'leggings', color: 0x64245a, stripe: 0xf2dcec },
    shoes: { kind: 'sneakers', color: 0xf6f6f4, sole: 0x64245a, laces: 0xd9dee8 },
    acc: { fitBand: { band: 0x23262e, face: 0x9fd0ff, side: 'L' } },
  },
  // Chad ("Chad four-view character sheet"): Skin #F3D7C1 · Hair #6B4A34 · Suit #1E2A49 · Shirt #FFFFFF · Pocket square
  // #F4F4F4 · Shoes #191A1D · Earrings #C0C3C9 · Shirt button #D9D9D9. Light stubble (decal); silver studs; a white
  // shirt open at the collar, white cuffs at the wrists; black oxfords. Tall.
  // His look from 2026-12-21 (owner-refs/briefs/chad-fans-2026-12-21.md Part 1, "Hair, second take", "Third take"): black and
  // white (the owner: "Make the [sunglasses] have a thicker sunglass frame and black like on some designer type of sunshades. Also
  // make the suit black and white and have diamond earrings"). A black double-breasted dinner jacket with satin peak lapels
  // and six silver buttons (tailor.ts), a white shirt open at the collar, white pocket square and cuffs, black trousers with
  // a satin stripe, black oxfords; thick glossy black sunglasses over the eyes (shades.ts); a diamond stud in each ear; on his
  // left wrist a diamond watch (watch.ts), the cuff ridden up off it. No gold on him. Black has no form at phone size, so the
  // cloth's bevels run to a lighter tone (`edge`) and the satin is glossier than the cloth. His hair jet black #0D0E12,
  // slicked back from a side part, a cool light on the raised strands (hair.ts); the decal's brows black, its beard a five
  // o'clock shadow (tools/chad-decal.py). (Before: the sheet's wavy hair in #6B4A34, style 'chad', silver studs and a
  // single-breasted navy suit of one button, notched lapels.)
  // Round 3, 2026-12-28 (owner-refs/briefs/chad-closer-2026-12-28.md): "Take off the diamond ear rings from Chad and make his hair more sleek and
  // less poofy". No earrings at all (no `diamondStuds` here, so none on his block head in the crowd either; none on the sculpted head, sculpt.ts);
  // the sculpted hair as the round's target pictures have it (owner-refs/images/chatgpt-launch-2026-12-28/11-chad-hair): combed straight back from a
  // clean parting on his left, low and tight to the skull, fine glossy comb lines, no lock on the forehead (sculpt.ts HULL, COMBED, HAIR_ROUGH).
  chad: {
    id: 'chad', skin: 0xedb08f, fill: 0x14161b, sculpt: true,
    build: { H: 1.88, head: [0.2, 0.21, 0.2], torso: { w: 0.3, waist: 0.285, hip: 0.275, d: 0.17 }, arm: 0.11, frame: { upper: 0.184, fore: 0.156, stance: { hang: 6, fwd: -6, bend: 14, knees: 1, sit: 12 } } },
    hair: { color: 0x111013, sheen: 0x302e34, style: 'gent' },
    top: { kind: 'shirt', color: 0xffffff, buttons: 0x30333b, sleeve: 'long' },
    outer: { kind: 'suit', color: 0x17171a, satin: 0x2c2d32, edge: 0x565860, rough: 0.58, sleeve: 'long', pockets: 'hips', buttons: 0xc3c9d2, cuff: 0xffffff, double: true },
    bottom: { kind: 'trousers', color: 0x17171a, stripe: 0x2c2d32, edge: 0x565860, rough: 0.58 },
    shoes: { kind: 'oxfords', color: 0x0e0f12, sole: 0x0e0f12, edge: 0x4a4e58, rough: 0.46 },
    acc: { watch: { band: 0xccd4de, face: 0xd6ecff, side: 'L', diamonds: true }, pocketSquare: 0xffffff, sunglasses: { lens: 0x0f1115, frame: 0x070709, glint: 0x9aa6b8, pin: 0xccd4de } },
  },
  // Chadaline ("Chadaline" sheet): Skin #D9A97C · Hair #2A201C · Dress #A72A2A · Fur #F5EEE1 · Gold #D4AF37 · Shoes
  // #191A1D. Long, voluminous dark wavy hair to mid-back, wider than her head; gold hoops; a fitted red dress with a
  // square neckline to mid-thigh, an hourglass block figure (the bust, a narrow waist, round wide hips); a cream faux-fur
  // shrug as big puffs over the shoulders and upper arms; a gold watch on her right wrist, a gold bangle on her left, gold
  // rings; black stiletto heels.
  chadaline: {
    id: 'chadaline', skin: 0xd9a97c,
    build: { H: 1.68, head: [0.21, 0.215, 0.2], torso: { w: 0.25, waist: 0.18, hip: 0.31, d: 0.16, bust: 0.02 }, arm: 0.095 },
    hair: { color: 0x2a201c, style: 'chadaline' },
    top: { kind: 'dress', color: 0xa72a2a, sleeve: 'none' },
    outer: { kind: 'shrug', color: 0xf5eee1, sleeve: 'upper' },
    bottom: null, skirt: 0xa72a2a,
    shoes: { kind: 'stilettos', color: 0x191a1d, sole: 0x191a1d },
    acc: { hoops: 0xd4af37, rings: 0xd4af37, watch: { band: 0xd4af37, face: 0xf3ead2, side: 'R' }, bangle: { color: 0xd4af37, side: 'L' } },
  },
};
