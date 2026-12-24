// Luna's and Chad's own hands as data (owner, 2026-12-23: "let's just give her more realistic hands like we had in the first
// versions, and apply that to Chad as well too"; "add multiple diamond and gold rings to Lunas fingers and Chad with a diamond
// watch"): how big each hand is, its skin and nails, which ring sits on which finger, and the watch. Both places that draw hands
// read it, so they match: the driving arms (arms.ts) and the figures on foot. No geometry and no three.js in here.
//
// The hand itself is the realistic driver's hand of the first versions (src/preview/hands-sdf.ts), built in millimetres from
// these numbers. Everybody else keeps their blocky hands.
import { TONES } from './luna-cloth';

export type RealHandsId = 'luna' | 'chad';
export const REAL_HANDS: readonly RealHandsId[] = ['luna', 'chad'];
export const hasRealHands = (id?: string | null): id is RealHandsId => id === 'luna' || id === 'chad';

/** a hand's build: shares of the male hand of hands-sdf.ts (wrist crease to middle fingertip 185 mm, 84 mm across the knuckles) */
export interface HandShape {
  /** lengths of every bone; breadth of palm, fingers and wrist; their depth */
  length: number; breadth: number; depth: number;
  /** fingers narrower (or wider) than the palm's share, and how much of that is at the tip */
  finger: number; taper: number;
  /** the fingers' and the thumb's length against the palm's, the wrist's width against the palm's (1 when unset) */
  reach?: number; wrist?: number; /** and the forearm's just above it */ fore?: number;
  /** the nail: its plate's length as a share of the usual, its width likewise, and the free edge past the fingertip (mm) */
  nail: { length: number; width: number; free: number; /** set in the skin (preview/hands-nails.ts NailLook) */ set: { long: number; wide: number; free: number; tip: number; narrow: number }; /** how much of the skin's tone is in the plate, and how white its free edge is (0..1) */ bed: number; tip: number };
  /** how much tendons, knuckles and veins show (0..1), and how deep the folds over the joints are */
  tendon: number; vein: number; fold: number;
}
export type RingKind = 'band' | 'knife' | 'twist' | 'solitaire' | 'eternity' | 'trio' | 'halo' | 'spaced';
export interface RingSpec {
  hand: 'L' | 'R';
  /** 0 index, 1 middle, 2 ring finger, 3 little, 4 thumb */
  finger: 0 | 1 | 2 | 3 | 4;
  /** 1: on that finger's second bone, between its middle joint and its last (a slim ring high on the finger) */
  joint?: 1;
  /** where on that finger's first bone (0 the knuckle, 1 the next joint; the thumb's is the one past its knuckle): clear of both joints as they bend */
  at: number;
  kind: RingKind;
  /** along the finger and off the skin (mm) */
  wide: number; thick: number;
  metal: number;
  /** the biggest stone's radius (mm) */
  stone?: number;
}
export interface WatchSpec { side: 'L' | 'R'; /** the case's radius, the bracelet's width, its bars' thickness (m) */ r: number; band: number; thick: number; metal: number; face: number; /** the case's middle, up the arm from the wrist's crease (m) */ up: number }
export interface RealHands {
  id: RealHandsId; shape: HandShape;
  /** the face's own skin (sRGB hex), the natural nail's */
  skin: number; nail: number;
  rings: readonly RingSpec[]; watch?: WatchSpec;
}

const GOLD = 0xd9a441, PALE = 0xe6c078;
export const HANDS: Record<RealHandsId, RealHands> = {
  luna: {
    id: 'luna', skin: TONES.skin, nail: TONES.nails,
    shape: { length: 0.88, breadth: 0.8, depth: 0.82, finger: 0.93, taper: 0.9, reach: 1.07, wrist: 0.9, fore: 0.86, nail: { length: 1.1, width: 1.26, free: 2.2, set: { long: 0.52, wide: 0.7, free: 2, tip: 2, narrow: 0.1 }, bed: 0.26, tip: 0.8 }, tendon: 0.55, vein: 0.12, fold: 0.6 },
    // no two the same, never two at one joint, and never two stones side by side that would knock. The thumb, the first finger (both
    // its bones) and the second are what a driver sees of her own hands all day, so that is where most of them are
    rings: [
      { hand: 'R', finger: 4, at: 0.52, kind: 'eternity', wide: 4.39, thick: 1.89, metal: PALE, stone: 2.19 },
      { hand: 'R', finger: 0, at: 0.4, kind: 'solitaire', wide: 2.44, thick: 1.65, metal: PALE, stone: 4.88 },
      { hand: 'R', finger: 0, joint: 1, at: 0.5, kind: 'band', wide: 3.17, thick: 1.42, metal: GOLD },
      { hand: 'R', finger: 1, at: 0.54, kind: 'trio', wide: 2.44, thick: 1.53, metal: GOLD, stone: 2.75 },
      { hand: 'L', finger: 4, at: 0.52, kind: 'twist', wide: 4.88, thick: 2.12, metal: GOLD },
      { hand: 'L', finger: 0, at: 0.4, kind: 'halo', wide: 2.44, thick: 1.65, metal: GOLD, stone: 3.38 },
      { hand: 'L', finger: 0, joint: 1, at: 0.5, kind: 'spaced', wide: 2.68, thick: 1.42, metal: PALE, stone: 1.88 },
      { hand: 'L', finger: 1, at: 0.52, kind: 'knife', wide: 3.66, thick: 1.89, metal: GOLD },
      { hand: 'L', finger: 2, at: 0.36, kind: 'band', wide: 4.15, thick: 1.53, metal: PALE },
    ],
  },
  chad: {
    id: 'chad', skin: 0xedb08f, nail: 0xe9b7a0,
    shape: { length: 1, breadth: 1, depth: 1, finger: 1, taper: 0.97, reach: 1.02, wrist: 0.92, fore: 0.86, nail: { length: 1, width: 1.18, free: 0.45, set: { long: 0.48, wide: 0.67, free: 0.5, tip: 2.5, narrow: 0 }, bed: 0.16, tip: 0.55 }, tendon: 1, vein: 0.5, fold: 1 },
    rings: [],
    watch: { side: 'L', r: 0.0205, band: 0.0205, thick: 0.0034, metal: 0xccd4de, face: 0xd6ecff, up: 0.03 },
  },
};
