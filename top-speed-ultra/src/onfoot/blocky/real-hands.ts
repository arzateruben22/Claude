// Everyone's own hands as data (owner, 2026-12-23: "let's just give her more realistic hands like we had in the first versions, and
// apply that to Chad as well too"; the same evening, "let's give everyone fixed hands excerpt chad will have a diamond watch etc"):
// how big each playable character's hand is, its skin, palm and nails, the rings, and the watch. Chad's diamond watch and Luna's
// stones and rings are theirs alone; anyone else keeps the plain band, watch or bangle they already wore. Both places that draw
// hands read it, so they match: the driving arms (arms.ts) and the figures on foot. No geometry and no three.js in here.
//
// The hand itself is the realistic driver's hand of the first versions (src/preview/hands-sdf.ts), built in millimetres from
// these numbers. Guests, staff and televised players keep their blocky hands.
import { TONES } from './luna-cloth';

export type RealHandsId = 'luna' | 'chad';
export const REAL_HANDS: readonly RealHandsId[] = ['luna', 'chad'];
/** everybody else a player can be (`spec.ts` LOOKS and cast.ts ids: mateo-reyes is Jordy, marcus-bell Tyrone, jas-cruz Jessica), and the
 *  driver before a character is chosen, a man's hand and a woman's (their skin is the player's pick, game/drivers.ts SKINS) */
export type CastHandsId = 'mateo-reyes' | 'danny-tran' | 'marcus-bell' | 'leila-farahani' | 'jas-cruz' | 'kate-morgan' | 'chadaline' | 'driver-m' | 'driver-f';
export type HandsId = RealHandsId | CastHandsId;
export const CAST_HANDS: readonly CastHandsId[] = ['mateo-reyes', 'danny-tran', 'marcus-bell', 'leila-farahani', 'jas-cruz', 'kate-morgan', 'chadaline', 'driver-m', 'driver-f'];
export const ALL_HANDS: readonly HandsId[] = [...REAL_HANDS, ...CAST_HANDS];
export const hasRealHands = (id?: string | null): id is HandsId => !!id && (ALL_HANDS as readonly string[]).includes(id);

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
/** plain gold: `band` (what others wear), `flat` crisp-edged, `dome` chunky and round, `knife` one sharp ridge, `twist` two cords laid round each other, `bead` a string of beads; `signet` a flat face of night-blue enamel with a crescent moon of diamonds; set with stones: `solitaire` one, `halo` one in a ring of small ones, `trio`, `eternity` round ones all the way along, `baguette` oblong ones */
export type RingKind = 'band' | 'flat' | 'dome' | 'knife' | 'twist' | 'bead' | 'signet' | 'solitaire' | 'halo' | 'trio' | 'eternity' | 'baguette';
export type GemCut = 'round' | 'oval' | 'cushion' | 'emerald' | 'marquise' | 'pear';
export interface RingSpec {
  hand: 'L' | 'R';
  /** 0 index, 1 middle, 2 ring finger, 3 little, 4 thumb */
  finger: 0 | 1 | 2 | 3 | 4;
  /** 1: on that finger's second bone, between its middle joint and its last; 2: past its last joint, below the nail (rings high on a finger) */
  joint?: 1 | 2;
  /** where on that bone (0 the joint it starts at, 1 the next; the thumb's first is the one past its knuckle): clear of both joints as they bend */
  at: number;
  kind: RingKind;
  /** along the finger and off the skin (mm) */
  wide: number; thick: number;
  metal: number;
  /** the biggest stone's radius (mm; a signet's: its face's), and how that stone is cut (round when unset) */
  stone?: number; cut?: GemCut;
  /** how far it is worn round toward the thumb (degrees): a stone on the first finger looks at the driver and not at the windscreen */
  turn?: number;
}
/** where on a hand a ring sits, whichever hand: two rings on one bone each have their own outline of the finger under them (tools/wheel-hands/bake.ts, wheel-hands.ts) */
export const seatOf = (r: Pick<RingSpec, 'finger' | 'joint' | 'at'>) => `${r.finger}${['', 'b', 'c'][r.joint ?? 0]}@${r.at}`;
export interface WatchSpec { side: 'L' | 'R'; /** the case's radius, the bracelet's width, its bars' thickness (m) */ r: number; band: number; thick: number; metal: number; face: number; /** the case's middle, up the arm from the wrist's crease (m) */ up: number }
export interface RealHands {
  id: HandsId; shape: HandShape;
  /** the face's own skin (sRGB hex), the natural nail's */
  skin: number; nail: number;
  /** (everyone but Luna and Chad) the palm's and the finger pads' own tone, paler and warmer than the back the darker the skin is */
  palm?: number;
  /** (everyone but Luna and Chad) whose finished hand theirs is cut from, bone by bone, to `shape` */
  from?: RealHandsId;
  /** how much flesh lies over the bones on the back of the hand (0 none .. 1 none of them shows) */
  soft?: number;
  rings: readonly RingSpec[]; watch?: WatchSpec;
}

const GOLD = 0xd9a441, PALE = 0xe6c078;
/** a plain gold band on the first and the second finger of both hands, as Chadaline (and the Closer) wore them on the block hands */
export const BANDS: readonly RingSpec[] = (['R', 'L'] as const).flatMap((hand) => ([0, 1] as const).map((finger): RingSpec => ({ hand, finger, at: finger ? 0.5 : 0.42, kind: 'band', wide: 3.1, thick: 1.4, metal: 0xd4af37 })));
/** a man's short nail, a woman's a little longer; how each is set in the skin is Chad's and Luna's */
const SHORT = { length: 1, width: 1.18, free: 0.45, set: { long: 0.48, wide: 0.67, free: 0.5, tip: 2.5, narrow: 0 } }, LONGER = { length: 1.1, width: 1.26, free: 2.2, set: { long: 0.52, wide: 0.7, free: 2, tip: 2, narrow: 0.1 } };
export const HANDS: Record<HandsId, RealHands> = {
  luna: {
    id: 'luna', skin: TONES.skin, nail: TONES.nails,
    shape: { length: 0.88, breadth: 0.8, depth: 0.82, finger: 0.93, taper: 0.9, reach: 1.07, wrist: 0.9, fore: 0.86, nail: { length: 1.1, width: 1.26, free: 2.2, set: { long: 0.52, wide: 0.7, free: 2, tip: 2, narrow: 0.1 }, bed: 0.26, tip: 0.8 }, tendon: 0.55, vein: 0.12, fold: 0.6 },
    // no two the same, gold beside diamonds on every finger. What a driver sees of her own hands is the thumb in every car; the root of the
    // first finger over most rims, its stones turned to face her; and past the last joint of the others, which bend back toward her, whatever
    // the rim (in the OC Vespera, whose rim hides every first bone, the first two fingers' second bones too). So each finger wears a ring there
    // as well, a slim one, below the nail. The rest show as soon as a hand leaves the wheel, and on foot. A little bare skin between any two on
    // one bone, so they can be counted; none on a joint, none through another (tests/wheel-hands.mjs)
    rings: [
      { hand: 'R', finger: 4, at: 0.45, kind: 'dome', wide: 4.2, thick: 2, metal: GOLD },
      { hand: 'R', finger: 4, at: 0.745, kind: 'solitaire', cut: 'cushion', wide: 2.6, thick: 1.5, metal: PALE, stone: 4.4 },
      { hand: 'R', finger: 0, at: 0.36, kind: 'eternity', wide: 4.4, thick: 1.7, metal: PALE, stone: 1.8 },
      { hand: 'R', finger: 0, at: 0.5, kind: 'twist', wide: 3.4, thick: 1.7, metal: GOLD },
      { hand: 'R', finger: 0, at: 0.68, kind: 'solitaire', wide: 2.4, thick: 1.6, metal: GOLD, stone: 4.2, turn: 38 },
      { hand: 'R', finger: 0, joint: 1, at: 0.43, kind: 'eternity', wide: 3.4, thick: 1.4, metal: GOLD, stone: 1.45 },
      { hand: 'R', finger: 0, joint: 2, at: 0.18, kind: 'dome', wide: 3, thick: 1.4, metal: GOLD },
      { hand: 'R', finger: 1, at: 0.72, kind: 'solitaire', cut: 'pear', wide: 2.4, thick: 1.5, metal: PALE, stone: 3.8 },
      { hand: 'R', finger: 1, joint: 1, at: 0.68, kind: 'knife', wide: 3.2, thick: 1.6, metal: GOLD },
      { hand: 'R', finger: 1, joint: 2, at: 0.18, kind: 'baguette', wide: 3.2, thick: 1.4, metal: PALE, stone: 1.35 },
      { hand: 'R', finger: 2, at: 0.56, kind: 'solitaire', cut: 'emerald', wide: 2.4, thick: 1.5, metal: PALE, stone: 4 },
      { hand: 'R', finger: 2, joint: 2, at: 0.17, kind: 'flat', wide: 3, thick: 1.5, metal: GOLD },
      { hand: 'R', finger: 3, at: 0.52, kind: 'halo', wide: 2.2, thick: 1.4, metal: PALE, stone: 2.2 },
      { hand: 'R', finger: 3, joint: 2, at: 0.18, kind: 'eternity', wide: 2.7, thick: 1.3, metal: PALE, stone: 1.25 },
      { hand: 'L', finger: 4, at: 0.45, kind: 'eternity', wide: 4.4, thick: 1.8, metal: PALE, stone: 2 },
      { hand: 'L', finger: 4, at: 0.745, kind: 'signet', wide: 2.6, thick: 1.5, metal: GOLD, stone: 4.2 },
      { hand: 'L', finger: 0, at: 0.36, kind: 'baguette', wide: 4.2, thick: 1.7, metal: PALE, stone: 1.5 },
      { hand: 'L', finger: 0, at: 0.5, kind: 'flat', wide: 3.4, thick: 1.8, metal: GOLD },
      { hand: 'L', finger: 0, at: 0.68, kind: 'halo', wide: 2.4, thick: 1.6, metal: GOLD, stone: 3, turn: 38 },
      { hand: 'L', finger: 0, joint: 1, at: 0.43, kind: 'dome', wide: 3.6, thick: 1.6, metal: GOLD },
      { hand: 'L', finger: 0, joint: 2, at: 0.18, kind: 'eternity', wide: 3, thick: 1.4, metal: PALE, stone: 1.4 },
      { hand: 'L', finger: 1, at: 0.72, kind: 'solitaire', cut: 'marquise', wide: 2.4, thick: 1.5, metal: GOLD, stone: 3.8 },
      { hand: 'L', finger: 1, joint: 1, at: 0.68, kind: 'eternity', wide: 3.4, thick: 1.5, metal: PALE, stone: 1.4 },
      { hand: 'L', finger: 1, joint: 2, at: 0.18, kind: 'flat', wide: 3.2, thick: 1.5, metal: GOLD },
      { hand: 'L', finger: 2, at: 0.56, kind: 'trio', wide: 2.4, thick: 1.5, metal: GOLD, stone: 2.7 },
      { hand: 'L', finger: 2, joint: 2, at: 0.17, kind: 'baguette', wide: 3, thick: 1.4, metal: PALE, stone: 1.35 },
      { hand: 'L', finger: 3, at: 0.52, kind: 'solitaire', cut: 'oval', wide: 2.3, thick: 1.4, metal: PALE, stone: 3.1 },
      { hand: 'L', finger: 3, joint: 2, at: 0.18, kind: 'dome', wide: 2.7, thick: 1.4, metal: GOLD },
    ],
  },
  chad: {
    id: 'chad', skin: 0xedb08f, nail: 0xe9b7a0,
    shape: { length: 1, breadth: 1, depth: 1, finger: 1, taper: 0.97, reach: 1.02, wrist: 0.92, fore: 0.86, nail: { length: 1, width: 1.18, free: 0.45, set: { long: 0.48, wide: 0.67, free: 0.5, tip: 2.5, narrow: 0 }, bed: 0.16, tip: 0.55 }, tendon: 1, vein: 0.5, fold: 1 },
    rings: [],
    watch: { side: 'L', r: 0.0205, band: 0.0205, thick: 0.0034, metal: 0xccd4de, face: 0xd6ecff, up: 0.03 },
  },
  // ---- everybody else. Heavyset and broad: a wide, deep, fleshy hand with short thick fingers, no tendon showing
  'mateo-reyes': { id: 'mateo-reyes', from: 'chad', skin: 0xb77d55, palm: 0xd09b78, nail: 0xd2a084, soft: 0.75, rings: [],
    shape: { length: 0.97, breadth: 1.1, depth: 1.16, finger: 1.05, taper: 0.94, reach: 0.94, wrist: 1.02, fore: 0.98, nail: { ...SHORT, bed: 0.2, tip: 0.5 }, tendon: 0.35, vein: 0, fold: 0.9 } },
  // slim: narrow palm, thin wrist, fingers long for it, bony
  'danny-tran': { id: 'danny-tran', from: 'chad', skin: 0xd9a67a, palm: 0xe2b592, nail: 0xe3b196, rings: [],
    shape: { length: 0.97, breadth: 0.8544, depth: 0.88, finger: 0.893, taper: 0.92, reach: 1.0388, wrist: 0.88, fore: 0.8, nail: { ...SHORT, bed: 0.2, tip: 0.55 }, tendon: 1, vein: 0.35, fold: 0.9 } },
  // tall and muscular: the longest hand, broad across the knuckles, strong wrist and forearm
  'marcus-bell': { id: 'marcus-bell', from: 'chad', skin: 0x4b2e1f, palm: 0x9a6a50, nail: 0xa97762, soft: 0.1, rings: [],
    shape: { length: 1.06, breadth: 1.06, depth: 1.05, finger: 0.99, taper: 0.95, reach: 1.07, wrist: 0.97, fore: 1.02, nail: { ...SHORT, bed: 0.22, tip: 0.4 }, tendon: 1, vein: 0.5, fold: 1 } },
  // slim, a narrow palm and long tapering fingers
  'leila-farahani': { id: 'leila-farahani', from: 'luna', skin: 0xb6865c, palm: 0xcda07d, nail: 0xd4a48b, rings: [],
    shape: { length: 0.89, breadth: 0.77, depth: 0.79, finger: 0.91, taper: 0.85, reach: 1.11, wrist: 0.88, fore: 0.84, nail: { ...LONGER, bed: 0.24, tip: 0.75 }, tendon: 0.6, vein: 0.12, fold: 0.6 } },
  // petite: the smallest hand, short fingers on a compact palm
  'jas-cruz': { id: 'jas-cruz', from: 'luna', skin: 0xd8a77a, palm: 0xe2b592, nail: 0xe5b49c, soft: 0.2, rings: [],
    shape: { length: 0.81, breadth: 0.76, depth: 0.79, finger: 0.95, taper: 0.9, reach: 0.99, wrist: 0.93, fore: 0.88, nail: { ...LONGER, bed: 0.24, tip: 0.65 }, tendon: 0.5, vein: 0, fold: 0.55 } },
  // a tall swimmer: long and strong for a woman's, the palm broader and the wrist firmer than the others'
  'kate-morgan': { id: 'kate-morgan', from: 'luna', skin: 0xc58a5f, palm: 0xd6a27e, nail: 0xdaa88f, rings: [],
    shape: { length: 0.96, breadth: 0.9064, depth: 0.87, finger: 0.9588, taper: 0.92, reach: 1.1124, wrist: 0.96, fore: 0.96, nail: { ...LONGER, free: 1.2, bed: 0.24, tip: 0.6 }, tendon: 0.8, vein: 0.2, fold: 0.7 } },
  // curvy: a soft rounded hand, full at the root of each finger and fine at its tip, with her gold bands
  chadaline: { id: 'chadaline', from: 'luna', skin: 0xd9a97c, palm: 0xe3b794, nail: 0xe6b69e, soft: 0.5, rings: BANDS,
    shape: { length: 0.86, breadth: 0.81, depth: 0.87, finger: 0.99, taper: 0.83, reach: 1.04, wrist: 0.86, fore: 0.92, nail: { ...LONGER, bed: 0.22, tip: 0.8 }, tendon: 0.3, vein: 0, fold: 0.5 } },
  // the driver before a character is chosen: an ordinary man's hand and an ordinary woman's (skin, palm and nail follow the pick: toneOf)
  'driver-m': { id: 'driver-m', from: 'chad', skin: 0xf1c6a5, nail: 0xe9b7a0, soft: 0.2, rings: [],
    shape: { length: 0.99, breadth: 0.97, depth: 0.98, finger: 1, taper: 0.95, reach: 1, wrist: 0.94, fore: 0.9, nail: { ...SHORT, bed: 0.18, tip: 0.5 }, tendon: 0.8, vein: 0.2, fold: 0.9 } },
  'driver-f': { id: 'driver-f', from: 'luna', skin: 0xf1c6a5, nail: 0xe9b7a0, soft: 0.2, rings: [],
    shape: { length: 0.87, breadth: 0.79, depth: 0.82, finger: 0.95, taper: 0.88, reach: 1.05, wrist: 0.9, fore: 0.87, nail: { ...LONGER, bed: 0.24, tip: 0.7 }, tendon: 0.55, vein: 0.1, fold: 0.6 } },
};

/** the palm's and the nail bed's tones for any skin: the darker the back, the paler and warmer the palm is against it (never grey) */
export function toneOf(skin: number): { palm: number; nail: number } {
  const c = [skin >> 16, (skin >> 8) & 255, skin & 255], l = (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) / 255, k = Math.min(1, Math.max(0, (0.82 - l) / 0.6));
  const to = (w: number[], t: number) => c.map((x, i) => Math.round(x + (w[i] - x) * t)).reduce((t2, x) => t2 * 256 + x, 0);
  return { palm: to([226, 170, 142], 0.12 + 0.38 * k), nail: to([230, 172, 152], 0.4 + 0.18 * k) };
}
