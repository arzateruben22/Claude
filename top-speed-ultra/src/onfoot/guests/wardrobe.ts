// The guests' looks (owner's brief, 2026-12-21, owner-refs/briefs/people-variety-2026-12-21.md, part 1: "Everybody is
// somebody"). Until then every guest at both venues was one of the eight cast characters, so a frame of the bar held four
// Kates. The eight are the player's now; a guest is their own person, drawn from their name and a seed:
//
//   1. who they are: a woman or a man (from the name, names.ts), where the family's from (the name, or Orange County's own
//      mix), an adult age, and from those the skin, the hair's colour (greying with the years) and the build;
//   2. how they came out tonight: one of about forty castings (CASTINGS: the skater, the vaquero, the aunt in a patterned
//      blouse, the couple on a date...), each a whole outfit that belongs together, in its own colours;
//   3. the hair that goes with it, a hat now and then, glasses, jewellery, a bag;
//   4. the face: a brow, a pair of eyes, a mouth and what's on top (a beard, freckles, glasses), each from the parts sheet
//      (blocky/guest-faces.ts);
//   5. a venue picks, of a few takes, the one least like whoever is already near (castGuest): nobody stands by a double.
//
// Pure data from seeds: the same name, seed and take give the same person every time, near or far, tonight and next week.
// Nobody here is a real person, and no garment carries a real brand, team or logo.
import { VV_SHUT } from '../../game/vvShut';
import { hash32, mulberry, type Rnd } from '../engine/sim/rng';
import { nameInfo, sexOf, type Roots } from './names';
import type { Build } from '../blocky/spec';

// ------------------------------------------------------------------------------------------------ what a look is
export type HairId =
  // short
  | 'buzz' | 'crop' | 'fade' | 'quiff' | 'comb' | 'curlTop' | 'spikes' | 'slick' | 'bald' | 'horseshoe' | 'curtains'
  // medium
  | 'mop' | 'shag' | 'manBun' | 'afro' | 'locs' | 'pixie' | 'bob' | 'sideBob' | 'perm' | 'lob'
  // long, or up
  | 'straight' | 'fringe' | 'waves' | 'curls' | 'halfUp' | 'ponyHigh' | 'ponyLow' | 'topBun' | 'lowBun' | 'spaceBuns' | 'braid' | 'twoBraids' | 'boxBraids' | 'puff';
export type HatId = 'cap' | 'capBack' | 'trucker' | 'beanie' | 'bucket' | 'cowboy' | 'headband' | 'hijab' | 'visor';
export type TopId = 'tee' | 'tank' | 'polo' | 'shirt' | 'hoodie' | 'sweater' | 'jersey' | 'blouse' | 'crop' | 'offShoulder' | 'dress' | 'western' | 'guayabera' | 'turtleneck' | 'overalls';
export type Pattern = 'plain' | 'stripes' | 'block' | 'graphic' | 'raglan' | 'plaid' | 'floral' | 'dots' | 'number' | 'pocket';
export type OverId = 'denim' | 'leather' | 'bomber' | 'varsity' | 'flannel' | 'blazer' | 'cardigan' | 'vest' | 'track';
export type LegsId = 'jeans' | 'slim' | 'chinos' | 'cargo' | 'joggers' | 'wide' | 'leggings' | 'shorts' | 'longShorts' | 'mini' | 'midi' | 'maxi';
export type ShoeId = 'sneakers' | 'chunky' | 'hiTops' | 'boots' | 'cowboy' | 'oxfords' | 'slides' | 'sandals' | 'heels' | 'flats';

/** the face's parts by number (blocky/guest-faces.ts draws them); -1: none */
export interface FaceParts { brow: number; eyes: number; mouth: number; under: number; over: number }
export interface GuestLook {
  /** the take: with the name, everything below follows from it */
  seed: number;
  man: boolean; age: number; roots: Roots; skin: number;
  build: Build;
  hair: { id: HairId; color: number; /** a dyed or sun-lightened end */ tips?: number; tie: number; side: 1 | -1 };
  hat: null | { id: HatId; color: number; second: number };
  face: FaceParts;
  /** the brows' and the beard's colours */
  browColor: number; beardColor: number;
  top: { id: TopId; color: number; second: number; third: number; sleeve: 'none' | 'short' | 'long'; pattern: Pattern };
  over: null | { id: OverId; color: number; second: number };
  legs: { id: LegsId; color: number; second: number };
  shoes: { id: ShoeId; color: number; sole: number; second: number };
  extras: { hoops?: number; studs?: number; chain?: number; watch?: number; bangle?: number; belt?: number; buckle?: number; bag?: number; sunUp?: number; ink?: boolean; bandana?: number };
  /** which casting (its place in CASTINGS), for the checks and the sheet */
  casting: string;
}

// ------------------------------------------------------------------------------------------------ colours
const pick = <T>(r: Rnd, l: readonly T[]): T => l[Math.floor(r() * l.length) % l.length];
/** a weighted pick: [thing, weight] */
const draw = <T>(r: Rnd, l: readonly (readonly [T, number])[]): T => { let s = 0; for (const e of l) s += e[1]; let x = r() * s; for (const e of l) { x -= e[1]; if (x <= 0) return e[0]; } return l[l.length - 1][0]; };

export const SKINS = { porcelain: 0xf5dccb, fair: 0xf0cbb0, light: 0xe8bd98, beige: 0xdfae86, honey: 0xcf9a70, tan: 0xbf8a61, caramel: 0xa67149, brown: 0x875637, deep: 0x683f29, dark: 0x4a2f22 } as const;
type SkinId = keyof typeof SKINS;
export const HAIRS = { black: 0x1c1a1b, soft: 0x2b2322, dark: 0x3b2921, brown: 0x5c3e2b, chestnut: 0x7b4a2d, auburn: 0x8a3b22, ginger: 0xb8602e, sand: 0xa8824f, blond: 0xd9bd85, pale: 0xe8dab9, steel: 0x7d7b7a, silver: 0xb4b2af, white: 0xe4e2dd } as const;
type HairC = keyof typeof HAIRS;
const DYES = [0x2f6f8f, 0x8c2f5c, 0x5b3c8a, 0xc4577f, 0x2f7d63];

const C = {
  white: 0xf3f2ee, chalk: 0xe9e8e4, black: 0x212327, ink: 0x2c3037, charcoal: 0x474c55, heather: 0xa7acb3, stone: 0xc3c6c4,
  navy: 0x1f3058, royal: 0x2a58ad, sky: 0x8dbce2, denim: 0x3f628f, teal: 0x1d8083, mint: 0x9fd6bf, forest: 0x2a5b42, sage: 0x93ab92, olive: 0x64703f,
  mustard: 0xdba326, orange: 0xdb6a2a, coral: 0xea7564, red: 0xc53a35, brick: 0x9a3b30, burgundy: 0x6f2438, pink: 0xeaa0b8, magenta: 0xc9407c, lilac: 0xb29ad4, plum: 0x57375f,
  jean: 0x3f5f8c, jeanDark: 0x26385a, jeanLight: 0x9fbbd8, jeanBlack: 0x2b2e35, jeanGrey: 0x7d858f,
  khaki: 0xa8a182, stonePant: 0xb8b9ae, moss: 0x585f3e, cocoa: 0x4c3a33, gum: 0xb98b56, offSole: 0xefece4, leather: 0x6a4028, tanBoot: 0xa06a38, silver: 0xc6cad0, gold: 0xd8b04a,
} as const;
const shadeOf = (c: number, k: number) => { const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k))); return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255); };

// ------------------------------------------------------------------------------------------------ who they are
const MIX: readonly (readonly [Roots, number])[] = [['white', 0.34], ['latin', 0.33], ['viet', 0.08], ['korean', 0.05], ['chinese', 0.04], ['japanese', 0.02], ['black', 0.07], ['mideast', 0.04], ['indian', 0.03]];
const SKIN_OF: Record<Exclude<Roots, 'any'>, readonly (readonly [SkinId, number])[]> = {
  white: [['porcelain', 0.28], ['fair', 0.42], ['light', 0.24], ['beige', 0.06]],
  latin: [['beige', 0.14], ['honey', 0.24], ['tan', 0.32], ['caramel', 0.22], ['brown', 0.08]],
  viet: [['light', 0.3], ['beige', 0.34], ['honey', 0.28], ['tan', 0.08]], korean: [['fair', 0.3], ['light', 0.45], ['beige', 0.25]],
  chinese: [['fair', 0.25], ['light', 0.45], ['beige', 0.3]], japanese: [['fair', 0.3], ['light', 0.45], ['beige', 0.25]],
  indian: [['honey', 0.08], ['tan', 0.22], ['caramel', 0.4], ['brown', 0.3]], mideast: [['light', 0.22], ['beige', 0.36], ['honey', 0.3], ['tan', 0.12]],
  black: [['caramel', 0.16], ['brown', 0.32], ['deep', 0.3], ['dark', 0.22]],
};
const HAIR_OF: Record<Exclude<Roots, 'any'>, readonly (readonly [HairC, number])[]> = {
  white: [['blond', 0.2], ['pale', 0.06], ['sand', 0.17], ['brown', 0.2], ['chestnut', 0.13], ['dark', 0.12], ['ginger', 0.08], ['auburn', 0.04]],
  latin: [['black', 0.42], ['soft', 0.22], ['dark', 0.26], ['brown', 0.07], ['auburn', 0.03]],
  viet: [['black', 0.68], ['soft', 0.2], ['dark', 0.08], ['chestnut', 0.04]], korean: [['black', 0.6], ['soft', 0.2], ['brown', 0.1], ['chestnut', 0.1]],
  chinese: [['black', 0.72], ['soft', 0.2], ['dark', 0.08]], japanese: [['black', 0.62], ['soft', 0.2], ['chestnut', 0.18]],
  indian: [['black', 0.8], ['soft', 0.2]], mideast: [['black', 0.45], ['soft', 0.25], ['dark', 0.3]], black: [['black', 0.8], ['soft', 0.2]],
};
interface Who { man: boolean; age: number; roots: Exclude<Roots, 'any'>; skin: number; hair: number; grey: boolean; heavy: number; tall: number }

function ageOf(r: Rnd) { const x = r(), y = r(); return Math.round(x < 0.5 ? 21 + y * 14 : x < 0.78 ? 36 + y * 14 : x < 0.91 ? 51 + y * 11 : 63 + y * 12); }

// ------------------------------------------------------------------------------------------------ the castings
type Fit = Pick<GuestLook, 'top' | 'over' | 'legs' | 'shoes' | 'extras'> & { hair: readonly HairId[]; hat?: GuestLook['hat'] };
interface Casting { id: string; sex: 'f' | 'm'; ages: readonly [number, number]; /** how often at the bar and at the lot */ bar: number; lot: number; roots?: readonly Roots[]; fit: (r: Rnd, w: Who) => Fit }
const top = (id: TopId, color: number, o: Partial<GuestLook['top']> = {}): GuestLook['top'] => ({ id, color, second: o.second ?? shadeOf(color, 0.82), third: o.third ?? C.white, sleeve: o.sleeve ?? 'short', pattern: o.pattern ?? 'plain' });
const over = (id: OverId, color: number, second = shadeOf(color, 0.82)): GuestLook['over'] => ({ id, color, second });
const legs = (id: LegsId, color: number, second = shadeOf(color, 0.86)): GuestLook['legs'] => ({ id, color, second });
const shoes = (id: ShoeId, color: number, sole: number = C.offSole, second = shadeOf(color, 0.8)): GuestLook['shoes'] => ({ id, color, sole, second });
const hat = (id: HatId, color: number, second = shadeOf(color, 0.75)): GuestLook['hat'] => ({ id, color, second });
const some = <T>(r: Rnd, p: number, v: T): T | undefined => (r() < p ? v : undefined);
const JEANS = [C.jean, C.jeanDark, C.jeanLight, C.jeanBlack, C.jeanGrey] as const;

const SHORT_M: readonly HairId[] = ['crop', 'fade', 'comb', 'buzz', 'quiff', 'spikes'], ANY_M: readonly HairId[] = ['crop', 'fade', 'comb', 'buzz', 'quiff', 'curlTop', 'mop', 'curtains', 'slick'];
const LONG_F: readonly HairId[] = ['straight', 'waves', 'curls', 'lob', 'halfUp', 'fringe', 'ponyLow'], UP_F: readonly HairId[] = ['ponyHigh', 'topBun', 'lowBun', 'ponyLow', 'spaceBuns'];

/** our own teams' colours (engine/sim/leagues.ts plays in them; no real club's strip) */
const STRIPS: readonly (readonly [number, number])[] = [[C.mustard, C.navy], [C.orange, C.black], [C.teal, C.white], [C.burgundy, C.mustard], [C.royal, C.white], [C.forest, C.white], [C.lilac, C.plum], [C.red, C.chalk]];

export const CASTINGS: readonly Casting[] = [
  // ------------------------------------------------------------------------------------------------ men
  { id: 'skater', sex: 'm', ages: [21, 34], bar: 1, lot: 1.2, fit: (r) => ({ top: top('tee', pick(r, [C.white, C.black, C.mustard, C.sage, C.coral]), { pattern: 'graphic', second: pick(r, [C.teal, C.orange, C.magenta, C.ink]) }), over: null, legs: legs(pick(r, ['wide', 'cargo', 'jeans'] as const), pick(r, [C.jeanLight, C.jean, C.khaki, C.ink])), shoes: shoes('sneakers', pick(r, [C.black, C.navy, C.red]), C.white, C.white), extras: { chain: some(r, 0.3, C.silver), ink: r() < 0.3 }, hair: ['curtains', 'mop', 'shag', 'buzz'], hat: r() < 0.45 ? hat(pick(r, ['beanie', 'capBack'] as const), pick(r, [C.orange, C.forest, C.ink, C.royal])) : null }) },
  { id: 'jersey fan', sex: 'm', ages: [21, 62], bar: 2.6, lot: 0.5, fit: (r) => { const [a, b] = pick(r, STRIPS); return { top: top('jersey', a, { second: b, third: b, pattern: 'number' }), over: null, legs: legs(pick(r, ['jeans', 'longShorts', 'cargo'] as const), pick(r, [C.jean, C.jeanDark, C.ink, C.stonePant])), shoes: shoes(pick(r, ['sneakers', 'chunky'] as const), pick(r, [C.white, C.ink])), extras: { watch: some(r, 0.3, C.ink) }, hair: SHORT_M, hat: r() < 0.5 ? hat(pick(r, ['cap', 'trucker'] as const), b, a) : null }; } },
  { id: 'vaquero', sex: 'm', ages: [26, 70], bar: 1, lot: 1, roots: ['latin', 'white'], fit: (r) => ({ top: top('western', pick(r, [C.red, C.white, C.sky, C.teal, C.burgundy]), { sleeve: 'long', pattern: pick(r, ['plain', 'plaid'] as const), second: pick(r, [C.ink, C.navy, C.white]) }), over: null, legs: legs('jeans', pick(r, [C.jeanDark, C.jean, C.jeanBlack])), shoes: shoes('cowboy', pick(r, [C.leather, C.tanBoot, C.ink]), C.cocoa, C.gold), extras: { belt: C.leather, buckle: C.gold }, hair: ['crop', 'comb', 'fade'], hat: hat('cowboy', pick(r, [C.chalk, C.ink, 0x7a5a3d]), C.cocoa) }) },
  { id: 'date night', sex: 'm', ages: [23, 48], bar: 1.2, lot: 1.6, fit: (r) => ({ top: top('shirt', pick(r, [C.black, C.navy, C.white, C.burgundy, C.forest, C.lilac]), { sleeve: 'long' }), over: null, legs: legs('slim', pick(r, [C.ink, C.charcoal, C.stonePant, C.jeanDark])), shoes: shoes(pick(r, ['boots', 'oxfords'] as const), pick(r, [C.leather, C.ink]), C.ink), extras: { watch: pick(r, [C.silver, C.gold]), belt: C.leather, chain: some(r, 0.25, C.gold) }, hair: ['fade', 'quiff', 'comb', 'slick', 'curlTop'] }) },
  { id: 'dad', sex: 'm', ages: [34, 62], bar: 1.4, lot: 1.4, fit: (r) => ({ top: top(pick(r, ['polo', 'shirt'] as const), pick(r, [C.sky, C.teal, C.heather, C.coral, C.forest, C.navy]), { pattern: r() < 0.4 ? 'plaid' : 'plain', second: pick(r, [C.white, C.navy]) }), over: null, legs: legs(pick(r, ['shorts', 'chinos', 'jeans'] as const), pick(r, [C.khaki, C.stonePant, C.jean, C.navy])), shoes: shoes('chunky', C.white, C.stone, C.navy), extras: { watch: C.ink, belt: some(r, 0.5, C.leather), sunUp: some(r, 0.25, C.ink) }, hair: ['crop', 'comb', 'buzz', 'horseshoe', 'slick'], hat: r() < 0.25 ? hat('cap', pick(r, [C.navy, C.khaki, C.red])) : null }) },
  { id: 'aloha', sex: 'm', ages: [24, 72], bar: 1, lot: 1.2, fit: (r) => ({ top: top('shirt', pick(r, [C.teal, C.navy, C.coral, C.forest, C.red]), { pattern: 'floral', second: pick(r, [C.white, C.mustard, C.pink]), third: pick(r, [C.mint, C.orange, C.sky]) }), over: null, legs: legs(pick(r, ['shorts', 'chinos', 'longShorts'] as const), pick(r, [C.stonePant, C.navy, C.khaki, C.white])), shoes: shoes(pick(r, ['slides', 'sneakers'] as const), pick(r, [C.leather, C.white, C.navy])), extras: { sunUp: some(r, 0.3, C.cocoa), bangle: some(r, 0.2, C.leather) }, hair: ['shag', 'crop', 'mop', 'comb', 'bald', 'manBun'] }) },
  { id: 'gym', sex: 'm', ages: [21, 42], bar: 1, lot: 0.8, fit: (r) => ({ top: top(pick(r, ['tank', 'tee'] as const), pick(r, [C.black, C.red, C.royal, C.charcoal, C.mint]), { sleeve: 'short' }), over: null, legs: legs('joggers', pick(r, [C.ink, C.heather, C.navy]), C.white), shoes: shoes('chunky', pick(r, [C.white, C.red, C.mint]), C.white, C.ink), extras: { watch: C.ink, ink: r() < 0.55, chain: some(r, 0.35, C.silver) }, hair: ['fade', 'buzz', 'curlTop', 'crop'] }) },
  { id: 'office', sex: 'm', ages: [24, 55], bar: 1, lot: 1, fit: (r) => ({ top: top('shirt', pick(r, [C.sky, C.white, C.pink, C.lilac]), { sleeve: 'long', pattern: r() < 0.25 ? 'stripes' : 'plain', second: C.navy }), over: r() < 0.3 ? over('vest', pick(r, [C.navy, C.charcoal])) : null, legs: legs('chinos', pick(r, [C.navy, C.charcoal, C.khaki, C.moss])), shoes: shoes(pick(r, ['oxfords', 'sneakers'] as const), pick(r, [C.leather, C.white])), extras: { watch: C.silver, belt: C.leather }, hair: ['comb', 'crop', 'spikes', 'curtains', 'horseshoe'] }) },
  { id: 'streetwear', sex: 'm', ages: [21, 34], bar: 1.4, lot: 1.2, fit: (r) => ({ top: top('hoodie', pick(r, [C.black, C.heather, C.mustard, C.forest, C.lilac, C.orange, C.white]), { sleeve: 'long', pattern: r() < 0.5 ? 'graphic' : 'plain', second: pick(r, [C.white, C.red, C.ink]) }), over: null, legs: legs(pick(r, ['joggers', 'cargo', 'wide'] as const), pick(r, [C.ink, C.khaki, C.heather, C.moss])), shoes: shoes(pick(r, ['hiTops', 'chunky'] as const), pick(r, [C.white, C.red, C.royal, C.black]), C.white, C.white), extras: { chain: some(r, 0.6, pick(r, [C.gold, C.silver])) }, hair: ['fade', 'curlTop', 'locs', 'afro', 'buzz', 'mop'], hat: r() < 0.3 ? hat(pick(r, ['bucket', 'beanie', 'capBack'] as const), pick(r, [C.black, C.sage, C.red])) : null }) },
  { id: 'guayabera', sex: 'm', ages: [42, 75], bar: 0.7, lot: 0.9, roots: ['latin', 'viet', 'black'], fit: (r) => ({ top: top('guayabera', pick(r, [C.white, C.sky, C.mint, C.stone])), over: null, legs: legs('chinos', pick(r, [C.charcoal, C.navy, C.cocoa])), shoes: shoes('oxfords', pick(r, [C.leather, C.ink])), extras: { watch: C.gold, belt: C.ink }, hair: ['comb', 'horseshoe', 'crop', 'slick'], hat: r() < 0.25 ? hat('bucket', C.chalk, C.ink) : null }) },
  { id: 'grandad', sex: 'm', ages: [60, 78], bar: 0.8, lot: 1, fit: (r) => ({ top: top('polo', pick(r, [C.burgundy, C.forest, C.navy, C.heather])), over: r() < 0.65 ? over('cardigan', pick(r, [C.heather, C.moss, C.navy, C.burgundy])) : null, legs: legs('chinos', pick(r, [C.khaki, C.charcoal, C.stonePant])), shoes: shoes(pick(r, ['oxfords', 'chunky'] as const), pick(r, [C.cocoa, C.white])), extras: { watch: C.silver, belt: C.cocoa }, hair: ['horseshoe', 'comb', 'crop', 'bald'], hat: r() < 0.3 ? hat('cap', pick(r, [C.moss, C.navy])) : null }) },
  { id: 'crew', sex: 'm', ages: [23, 58], bar: 1.2, lot: 0.9, fit: (r) => ({ top: top('tee', pick(r, [C.ink, C.orange, C.heather, C.navy]), { pattern: 'pocket' }), over: r() < 0.35 ? over('denim', pick(r, [C.jeanDark, C.khaki])) : null, legs: legs('cargo', pick(r, [C.khaki, C.ink, C.moss])), shoes: shoes('boots', C.tanBoot, C.offSole), extras: { ink: r() < 0.4, belt: C.leather }, hair: ['crop', 'buzz', 'fade', 'bald', 'shag'], hat: r() < 0.6 ? hat(pick(r, ['cap', 'trucker', 'beanie'] as const), pick(r, [C.ink, C.moss, C.orange, C.navy]), C.white) : null }) },
  { id: 'rocker', sex: 'm', ages: [23, 60], bar: 1, lot: 0.8, fit: (r) => ({ top: top('tee', C.black, { pattern: 'graphic', second: pick(r, [C.white, C.red, C.mustard]) }), over: over('leather', pick(r, [C.ink, C.cocoa])), legs: legs('slim', pick(r, [C.jeanBlack, C.jeanDark])), shoes: shoes('boots', C.ink, C.ink), extras: { chain: C.silver, ink: true, belt: C.ink }, hair: ['shag', 'locs', 'manBun', 'bald', 'slick', 'spikes'] }) },
  { id: 'flannel', sex: 'm', ages: [23, 55], bar: 1.4, lot: 1, fit: (r) => ({ top: top('tee', pick(r, [C.white, C.ink, C.heather])), over: over('flannel', pick(r, [C.red, C.forest, C.royal, C.mustard]), pick(r, [C.ink, C.navy])), legs: legs('jeans', pick(r, JEANS)), shoes: shoes(pick(r, ['boots', 'hiTops'] as const), pick(r, [C.tanBoot, C.black])), extras: { ink: r() < 0.25 }, hair: ['mop', 'shag', 'crop', 'manBun', 'bald'], hat: r() < 0.4 ? hat(pick(r, ['beanie', 'cap'] as const), pick(r, [C.charcoal, C.mustard, C.navy])) : null }) },
  { id: 'varsity', sex: 'm', ages: [21, 30], bar: 1.2, lot: 0.8, fit: (r) => { const [a, b] = pick(r, [[C.navy, C.white], [C.burgundy, C.stone], [C.forest, C.mustard], [C.royal, C.white], [C.black, C.red]] as const); return { top: top('tee', C.white), over: over('varsity', a, b), legs: legs('jeans', pick(r, [C.jean, C.jeanLight, C.jeanBlack])), shoes: shoes('sneakers', C.white, C.white, a), extras: {}, hair: ANY_M }; } },
  { id: 'cardigan', sex: 'm', ages: [21, 38], bar: 0.7, lot: 1.3, roots: ['korean', 'japanese', 'viet', 'chinese', 'white', 'black'], fit: (r) => ({ top: top('tee', pick(r, [C.white, C.black])), over: over('cardigan', pick(r, [C.lilac, C.mint, C.navy, C.burgundy, C.mustard])), legs: legs('wide', pick(r, [C.charcoal, C.stonePant, C.ink])), shoes: shoes(pick(r, ['oxfords', 'chunky'] as const), pick(r, [C.ink, C.white])), extras: { studs: some(r, 0.5, C.silver), chain: some(r, 0.4, C.silver) }, hair: ['curtains', 'mop', 'curlTop', 'comb'] }) },
  { id: 'blazer', sex: 'm', ages: [28, 62], bar: 0.8, lot: 1.3, fit: (r) => ({ top: top(pick(r, ['tee', 'turtleneck'] as const), pick(r, [C.white, C.black, C.burgundy, C.heather]), { sleeve: 'long' }), over: over('blazer', pick(r, [C.charcoal, C.heather, C.moss, C.burgundy, C.teal])), legs: legs('slim', pick(r, [C.jeanDark, C.ink, C.jeanGrey])), shoes: shoes(pick(r, ['sneakers', 'boots'] as const), pick(r, [C.white, C.leather])), extras: { watch: C.silver, belt: C.leather }, hair: ['comb', 'quiff', 'slick', 'bald', 'crop'] }) },
  { id: 'soccer night', sex: 'm', ages: [21, 48], bar: 1.4, lot: 0.5, fit: (r) => { const [a, b] = pick(r, STRIPS); return { top: top('jersey', a, { second: b, pattern: 'stripes' }), over: r() < 0.4 ? over('track', b, a) : null, legs: legs(pick(r, ['joggers', 'longShorts'] as const), pick(r, [C.ink, C.navy, C.heather]), a), shoes: shoes('sneakers', pick(r, [C.white, C.orange, C.black])), extras: {}, hair: ['fade', 'curlTop', 'mop', 'spikes', 'buzz'] }; } },
  // ------------------------------------------------------------------------------------------------ women
  { id: 'sundress', sex: 'f', ages: [21, 50], bar: 0.7, lot: 2, fit: (r) => ({ top: top('dress', pick(r, [C.mustard, C.coral, C.white, C.sky, C.sage, C.red, C.navy]), { sleeve: pick(r, ['none', 'short'] as const), pattern: pick(r, ['floral', 'plain', 'dots'] as const), second: pick(r, [C.white, C.red, C.pink]), third: pick(r, [C.forest, C.mustard]) }), over: r() < 0.4 ? over('denim', C.denim, C.jeanLight) : null, legs: legs('mini', C.white), shoes: shoes(pick(r, ['sandals', 'flats', 'sneakers'] as const), pick(r, [C.leather, C.white, C.tanBoot])), extras: { studs: C.gold, bag: some(r, 0.45, C.leather), bangle: some(r, 0.4, C.gold) }, hair: [...LONG_F, 'braid', 'bob', 'puff'] }) },
  { id: 'night out', sex: 'f', ages: [21, 38], bar: 1.6, lot: 1.4, fit: (r) => ({ top: top(pick(r, ['crop', 'offShoulder', 'tank'] as const), pick(r, [C.black, C.magenta, C.burgundy, C.white, C.teal, C.lilac]), { sleeve: pick(r, ['none', 'long'] as const) }), over: null, legs: legs(pick(r, ['slim', 'mini', 'wide'] as const), pick(r, [C.jeanBlack, C.jeanLight, C.ink, C.white, C.jean])), shoes: shoes('heels', pick(r, [C.ink, C.red, C.silver]), C.ink), extras: { hoops: C.gold, bangle: C.gold, bag: some(r, 0.3, C.ink) }, hair: ['waves', 'straight', 'curls', 'halfUp', 'ponyHigh', 'sideBob'] }) },
  { id: 'jersey fan', sex: 'f', ages: [21, 55], bar: 2.4, lot: 0.4, fit: (r) => { const [a, b] = pick(r, STRIPS); return { top: top('jersey', a, { second: b, third: b, pattern: 'number' }), over: null, legs: legs(pick(r, ['slim', 'shorts', 'leggings'] as const), pick(r, [C.jean, C.jeanDark, C.ink, C.jeanLight])), shoes: shoes(pick(r, ['sneakers', 'chunky'] as const), C.white, C.white, b), extras: { hoops: some(r, 0.5, C.silver) }, hair: ['ponyHigh', 'ponyLow', 'twoBraids', 'lob', 'spaceBuns', 'curls'], hat: r() < 0.35 ? hat('cap', b, a) : null }; } },
  { id: 'boho', sex: 'f', ages: [23, 60], bar: 0.5, lot: 1.6, fit: (r) => ({ top: top('offShoulder', pick(r, [C.white, C.coral, C.teal, C.mustard]), { sleeve: 'short', second: pick(r, [C.teal, C.white, C.orange]) }), over: null, legs: legs('maxi', pick(r, [C.teal, C.burgundy, C.navy, C.orange, C.sage]), pick(r, [C.mustard, C.white, C.pink])), shoes: shoes('sandals', C.leather, C.gum), extras: { hoops: C.gold, bangle: C.gold, belt: C.leather, bag: some(r, 0.4, C.tanBoot) }, hair: ['braid', 'waves', 'curls', 'halfUp', 'locs'], hat: r() < 0.2 ? hat('headband', pick(r, [C.coral, C.teal])) : null }) },
  { id: 'edgy', sex: 'f', ages: [21, 45], bar: 1.2, lot: 1, fit: (r) => ({ top: top('tee', pick(r, [C.white, C.black, C.red]), { pattern: r() < 0.5 ? 'stripes' : 'graphic', second: pick(r, [C.black, C.red]) }), over: over('leather', C.ink, C.silver), legs: legs(pick(r, ['slim', 'mini'] as const), pick(r, [C.jeanBlack, C.jeanGrey, C.plum])), shoes: shoes('boots', C.ink, C.ink), extras: { studs: C.silver, chain: C.silver, ink: r() < 0.3 }, hair: ['pixie', 'bob', 'sideBob', 'fringe', 'mop'] }) },
  { id: 'sporty', sex: 'f', ages: [21, 44], bar: 1, lot: 0.8, fit: (r) => ({ top: top(pick(r, ['hoodie', 'tank'] as const), pick(r, [C.lilac, C.mint, C.coral, C.heather, C.royal]), { sleeve: 'long' }), over: null, legs: legs('leggings', pick(r, [C.ink, C.navy, C.burgundy]), C.white), shoes: shoes('chunky', pick(r, [C.white, C.coral, C.mint]), C.white, C.ink), extras: { watch: C.ink, studs: C.silver }, hair: ['ponyHigh', 'topBun', 'braid', 'puff', 'ponyLow'], hat: r() < 0.25 ? hat('visor', C.white, C.stone) : null }) },
  { id: 'office', sex: 'f', ages: [25, 58], bar: 1, lot: 1.2, fit: (r) => ({ top: top(pick(r, ['blouse', 'turtleneck'] as const), pick(r, [C.white, C.pink, C.sky, C.black]), { sleeve: 'long' }), over: over('blazer', pick(r, [C.navy, C.burgundy, C.forest, C.lilac, C.charcoal, C.coral])), legs: legs(pick(r, ['slim', 'wide'] as const), pick(r, [C.ink, C.charcoal, C.navy, C.stonePant])), shoes: shoes(pick(r, ['heels', 'flats'] as const), pick(r, [C.ink, C.burgundy, C.navy]), C.ink), extras: { studs: C.silver, watch: C.silver, bag: some(r, 0.35, C.ink) }, hair: ['bob', 'lob', 'lowBun', 'sideBob', 'straight'] }) },
  { id: 'mom', sex: 'f', ages: [30, 58], bar: 1.1, lot: 1.6, fit: (r) => ({ top: top('tee', pick(r, [C.white, C.navy, C.red, C.mustard, C.sage]), { pattern: 'stripes', second: pick(r, [C.navy, C.white, C.red]), sleeve: 'long' }), over: r() < 0.45 ? over('cardigan', pick(r, [C.coral, C.navy, C.sage, C.mustard])) : null, legs: legs(pick(r, ['jeans', 'slim'] as const), pick(r, [C.jean, C.jeanDark, C.white])), shoes: shoes('sneakers', C.white, C.white, C.navy), extras: { bag: pick(r, [C.leather, C.navy, C.red]), studs: C.gold, sunUp: some(r, 0.25, C.cocoa) }, hair: ['lob', 'ponyLow', 'bob', 'topBun', 'waves'] }) },
  { id: 'auntie', sex: 'f', ages: [46, 72], bar: 0.8, lot: 1.3, roots: ['viet', 'chinese', 'korean', 'latin', 'indian'], fit: (r) => ({ top: top('blouse', pick(r, [C.plum, C.teal, C.red, C.navy, C.magenta]), { pattern: pick(r, ['floral', 'dots'] as const), second: pick(r, [C.white, C.pink, C.mustard]), third: pick(r, [C.mint, C.coral]) }), over: null, legs: legs('chinos', pick(r, [C.ink, C.navy, C.charcoal])), shoes: shoes('flats', pick(r, [C.ink, C.burgundy, C.gold])), extras: { studs: C.gold, bangle: 0x7fb08d, bag: C.ink, chain: some(r, 0.4, C.gold) }, hair: ['perm', 'bob', 'pixie', 'lowBun'] }) },
  { id: 'grandma', sex: 'f', ages: [62, 78], bar: 0.7, lot: 1.1, fit: (r) => ({ top: top('sweater', pick(r, [C.lilac, C.coral, C.sky, C.white, C.mint]), { sleeve: 'long' }), over: r() < 0.5 ? over('cardigan', pick(r, [C.navy, C.plum, C.sage, C.heather])) : null, legs: legs(pick(r, ['chinos', 'midi'] as const), pick(r, [C.heather, C.navy, C.stonePant])), shoes: shoes('chunky', C.white, C.stone), extras: { chain: C.white, bag: pick(r, [C.burgundy, C.navy]), studs: C.white }, hair: ['perm', 'pixie', 'bob', 'lowBun'] }) },
  { id: 'overalls', sex: 'f', ages: [21, 40], bar: 0.7, lot: 1.3, fit: (r) => ({ top: top('overalls', pick(r, [C.jean, C.jeanDark, C.khaki, C.moss, C.coral]), { second: pick(r, [C.white, C.mustard, C.red, C.pink]), pattern: 'plain' }), over: null, legs: legs('jeans', C.jean), shoes: shoes(pick(r, ['hiTops', 'sneakers'] as const), pick(r, [C.red, C.white, C.mustard]), C.white, C.white), extras: { studs: C.silver }, hair: ['spaceBuns', 'twoBraids', 'topBun', 'curls', 'bob', 'puff'], hat: r() < 0.25 ? hat('headband', pick(r, [C.red, C.mustard])) : null }) },
  { id: 'cowgirl', sex: 'f', ages: [21, 55], bar: 1, lot: 0.9, roots: ['latin', 'white', 'black'], fit: (r) => ({ top: top('western', pick(r, [C.white, C.pink, C.red, C.sky]), { sleeve: pick(r, ['none', 'short', 'long'] as const), pattern: r() < 0.4 ? 'plaid' : 'plain', second: pick(r, [C.navy, C.red]) }), over: null, legs: legs(pick(r, ['mini', 'jeans'] as const), pick(r, [C.jean, C.jeanDark, C.jeanLight])), shoes: shoes('cowboy', pick(r, [C.tanBoot, C.white, C.red]), C.cocoa, C.gold), extras: { belt: C.leather, buckle: C.silver, hoops: C.silver }, hair: ['waves', 'twoBraids', 'straight', 'curls', 'ponyLow'], hat: hat('cowboy', pick(r, [C.white, 0x8a5b3a, C.pink]), C.cocoa) }) },
  { id: 'hijabi', sex: 'f', ages: [21, 55], bar: 0.5, lot: 1, roots: ['mideast'], fit: (r) => ({ top: top('blouse', pick(r, [C.white, C.navy, C.sage, C.lilac]), { sleeve: 'long' }), over: r() < 0.5 ? over(pick(r, ['cardigan', 'denim'] as const), pick(r, [C.charcoal, C.denim, C.plum])) : null, legs: legs(pick(r, ['wide', 'maxi'] as const), pick(r, [C.ink, C.navy, C.stonePant])), shoes: shoes(pick(r, ['sneakers', 'flats'] as const), C.white), extras: { bag: some(r, 0.5, C.leather) }, hair: ['lowBun'], hat: hat('hijab', pick(r, [C.teal, C.pink, C.burgundy, C.heather, C.sky])) }) },
  { id: 'big tee', sex: 'f', ages: [21, 32], bar: 1.3, lot: 1.1, fit: (r) => ({ top: top('tee', pick(r, [C.black, C.orange, C.mint, C.white, C.royal]), { pattern: 'graphic', second: pick(r, [C.white, C.magenta, C.mustard, C.ink]) }), over: null, legs: legs(pick(r, ['cargo', 'wide', 'joggers'] as const), pick(r, [C.khaki, C.jeanLight, C.ink, C.moss])), shoes: shoes(pick(r, ['chunky', 'hiTops'] as const), pick(r, [C.white, C.black, C.pink]), C.white, C.white), extras: { hoops: C.gold, chain: some(r, 0.4, C.gold), ink: r() < 0.2 }, hair: ['ponyHigh', 'boxBraids', 'topBun', 'straight', 'curls', 'afro'], hat: r() < 0.25 ? hat(pick(r, ['bucket', 'cap'] as const), pick(r, [C.black, C.pink, C.sage])) : null }) },
  { id: 'jumpsuit', sex: 'f', ages: [24, 55], bar: 0.7, lot: 1.1, fit: (r) => { const c = pick(r, [C.forest, C.red, C.navy, C.plum, C.teal, C.orange]); return { top: top('blouse', c, { sleeve: pick(r, ['none', 'short'] as const) }), over: null, legs: legs('wide', c), shoes: shoes('heels', pick(r, [C.ink, C.tanBoot, C.silver]), C.ink), extras: { belt: pick(r, [C.gold, C.ink, C.leather]), hoops: C.gold, bangle: C.gold }, hair: ['afro', 'pixie', 'lowBun', 'waves', 'sideBob', 'locs'] }; } },
  { id: 'denim and skirt', sex: 'f', ages: [21, 48], bar: 1, lot: 1.2, fit: (r) => ({ top: top('tee', pick(r, [C.white, C.black, C.pink, C.mustard])), over: over('denim', pick(r, [C.denim, C.jeanLight, C.jeanBlack]), C.jeanLight), legs: legs('midi', pick(r, [C.forest, C.burgundy, C.mustard, C.pink, C.black, C.lilac])), shoes: shoes(pick(r, ['boots', 'sneakers'] as const), pick(r, [C.white, C.ink, C.tanBoot])), extras: { studs: C.gold, bag: some(r, 0.35, C.red) }, hair: ['lob', 'fringe', 'straight', 'bob', 'boxBraids', 'halfUp'] }) },
  { id: 'bomber', sex: 'f', ages: [21, 40], bar: 1.3, lot: 0.9, fit: (r) => ({ top: top('crop', pick(r, [C.white, C.black, C.mint])), over: over(pick(r, ['bomber', 'varsity', 'track'] as const), pick(r, [C.pink, C.forest, C.mustard, C.royal, C.burgundy]), pick(r, [C.white, C.ink])), legs: legs(pick(r, ['cargo', 'slim', 'joggers'] as const), pick(r, [C.ink, C.jeanGrey, C.khaki])), shoes: shoes('hiTops', pick(r, [C.white, C.black]), C.white, C.red), extras: { hoops: C.silver }, hair: ['ponyHigh', 'curls', 'boxBraids', 'fringe', 'lob'] }) },
  { id: 'knit and jeans', sex: 'f', ages: [22, 62], bar: 1.1, lot: 1.2, fit: (r) => ({ top: top(pick(r, ['sweater', 'turtleneck'] as const), pick(r, [C.burgundy, C.mustard, C.sage, C.white, C.pink, C.navy, C.orange]), { sleeve: 'long', pattern: r() < 0.3 ? 'block' : 'plain', second: pick(r, [C.white, C.navy]) }), over: null, legs: legs(pick(r, ['slim', 'jeans', 'wide'] as const), pick(r, JEANS)), shoes: shoes(pick(r, ['boots', 'flats', 'sneakers'] as const), pick(r, [C.leather, C.ink, C.white])), extras: { studs: C.gold, bag: some(r, 0.3, C.leather) }, hair: [...LONG_F, ...UP_F, 'bob'] }) },
];

// ------------------------------------------------------------------------------------------------ one take
const HAT_UNDER_F: readonly HairId[] = ['straight', 'waves', 'ponyLow', 'twoBraids', 'bob', 'lob', 'braid', 'curls', 'boxBraids', 'locs'], HAT_UNDER_M: readonly HairId[] = ['crop', 'fade', 'buzz', 'shag', 'mop', 'locs', 'bald', 'curlTop'];
/** hair that isn't worn by everyone: whose it is */
const ONLY: Partial<Record<HairId, readonly Roots[]>> = { afro: ['black', 'latin'], locs: ['black'], boxBraids: ['black'], puff: ['black', 'latin'], perm: ['viet', 'chinese', 'korean', 'latin', 'white', 'indian', 'mideast'] };
/** hair for a woman or a man of an age: what they'd not wear */
const YOUNG: ReadonlySet<HairId> = new Set(['spaceBuns', 'twoBraids', 'curtains', 'spikes', 'quiff', 'halfUp', 'curlTop']);
/** the parts' numbers in the sheet (blocky/guest-faces.ts lays them out; its counts must hold these) */
export const PARTS = {
  /** brows: the first four a man's, the last five a woman's */
  brow: { m: [0, 1, 2, 3], f: [4, 5, 6, 7, 8] },
  /** eyes: 0-11 a man's, 12-26 a woman's (of them 0-1 and 12-13 the older ones') */
  eyes: { m: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11], mOld: [0, 1, 4, 8], f: [14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26], fOld: [12, 13, 17, 21] },
  /** light eyes (blue, green, hazel): only on people whose family has them */
  light: [6, 9, 19, 23, 26],
  /** mouths: 0-8 a man's, 9-17 a woman's (13-17 with lipstick) */
  mouth: { m: [0, 1, 2, 3, 4, 5, 6, 7, 8], f: [9, 10, 11, 12], fLips: [13, 14, 15, 16, 17] },
  /** under the mouth: 0 stubble, 1 moustache, 2 goatee, 3 short beard, 4 full beard, 5 chevron moustache, 6 soul patch, 7 light stubble; 8 freckles, 9 a beauty mark, 10 blush, 11 laugh lines */
  under: { stubble: 0, moustache: 1, goatee: 2, shortBeard: 3, fullBeard: 4, chevron: 5, soul: 6, light: 7, freckles: 8, mark: 9, blush: 10, lines: 11 },
  /** over the eyes: glasses: 0 black square, 1 round wire, 2 tortoise, 3 cat-eye, 4 clear, 5 half rim, 6 big round, 7 red */
  over: { m: [0, 1, 2, 4, 5], f: [1, 2, 3, 4, 6, 7] },
} as const;

/** Vega & Vinnie's while it is the blacked-out club (owner, 2026-12-29: "the people more younger and night life clothes"):
 *  everyone 21 to 29 and dressed for it. Drawn from in place of the castings above for the bar's guests (guestLook) */
const N = { black: 0x141318, wine: 0x6a1230, emerald: 0x0f5a45, violet: 0x4a2380, sapphire: 0x1b3480, pearl: 0xe6e3ea, silver: 0xaeb2be, gold: 0xc79a3a, hot: 0xc4246f, crimson: 0xa8172c, smoke: 0x33323c };
const CLUB_HAIR_M: readonly HairId[] = ['fade', 'quiff', 'slick', 'curlTop', 'curtains', 'crop', 'buzz', 'spikes', 'manBun'], CLUB_HAIR_F: readonly HairId[] = ['straight', 'waves', 'curls', 'halfUp', 'lob', 'ponyHigh', 'topBun', 'fringe'];
const NIGHT: readonly Casting[] = [
  { id: 'club silk', sex: 'm', ages: [21, 29], bar: 1.5, lot: 0, fit: (r) => ({ top: top('shirt', pick(r, [N.black, N.wine, N.emerald, N.violet, N.sapphire, N.pearl]), { sleeve: 'long' }), over: null, legs: legs('slim', pick(r, [N.black, N.smoke])), shoes: shoes(pick(r, ['boots', 'oxfords'] as const), N.black, C.ink), extras: { chain: pick(r, [C.gold, C.silver]), watch: pick(r, [C.gold, C.silver]), belt: N.black, buckle: some(r, 0.5, C.gold) }, hair: CLUB_HAIR_M }) },
  { id: 'club leather', sex: 'm', ages: [21, 29], bar: 1.3, lot: 0, fit: (r) => ({ top: top(pick(r, ['tee', 'turtleneck'] as const), pick(r, [N.black, N.pearl, N.crimson, N.smoke]), { sleeve: 'long' }), over: over('leather', pick(r, [N.black, N.wine, N.smoke])), legs: legs('slim', pick(r, [N.black, C.jeanBlack])), shoes: shoes('boots', N.black, C.ink), extras: { chain: C.silver, ink: r() < 0.4, sunUp: some(r, 0.2, N.black) }, hair: CLUB_HAIR_M }) },
  { id: 'club blazer', sex: 'm', ages: [23, 29], bar: 1.2, lot: 0, fit: (r) => ({ top: top(pick(r, ['tee', 'turtleneck'] as const), pick(r, [N.black, N.pearl]), { sleeve: 'long' }), over: over('blazer', pick(r, [N.black, N.wine, N.emerald, N.violet, N.sapphire, N.silver])), legs: legs('slim', N.black), shoes: shoes('oxfords', N.black, C.ink), extras: { watch: C.gold, chain: some(r, 0.5, C.gold), belt: N.black }, hair: ['slick', 'quiff', 'fade', 'comb', 'curlTop'] }) },
  { id: 'club street', sex: 'm', ages: [21, 27], bar: 1.1, lot: 0, fit: (r) => ({ top: top('tee', pick(r, [N.black, N.pearl]), { pattern: r() < 0.5 ? 'graphic' : 'plain', second: pick(r, [N.hot, N.silver, N.gold]) }), over: over('bomber', pick(r, [N.black, N.silver, N.violet, N.crimson, N.emerald])), legs: legs('slim', N.black), shoes: shoes('hiTops', pick(r, [C.white, N.black, N.crimson])), extras: { chain: pick(r, [C.gold, C.silver]), studs: some(r, 0.5, C.silver) }, hair: CLUB_HAIR_M }) },
  { id: 'club knit', sex: 'm', ages: [21, 29], bar: 0.9, lot: 0, fit: (r) => ({ top: top('turtleneck', pick(r, [N.wine, N.emerald, N.pearl, N.sapphire, N.smoke]), { sleeve: 'long' }), over: null, legs: legs('slim', N.black), shoes: shoes('boots', N.black, C.ink), extras: { chain: pick(r, [C.gold, C.silver]), watch: C.gold, belt: N.black }, hair: CLUB_HAIR_M }) },
  { id: 'club denim', sex: 'm', ages: [21, 27], bar: 0.8, lot: 0, fit: (r) => ({ top: top('tee', pick(r, [N.pearl, N.crimson, N.black])), over: over('denim', pick(r, [C.jeanBlack, N.smoke])), legs: legs('slim', C.jeanBlack), shoes: shoes('hiTops', pick(r, [C.white, N.crimson])), extras: { chain: C.silver, studs: C.silver }, hair: CLUB_HAIR_M }) },
  { id: 'club satin tank', sex: 'f', ages: [21, 29], bar: 1.1, lot: 0, fit: (r) => ({ top: top('tank', pick(r, [N.pearl, N.emerald, N.hot, N.gold, N.violet]), { sleeve: 'none' }), over: null, legs: legs(pick(r, ['slim', 'leggings', 'mini'] as const), N.black), shoes: shoes('heels', pick(r, [N.black, N.silver]), N.black), extras: { hoops: C.gold, chain: C.gold, belt: some(r, 0.5, N.black), bag: some(r, 0.5, N.silver) }, hair: CLUB_HAIR_F }) },
  { id: 'club dress', sex: 'f', ages: [21, 29], bar: 2.2, lot: 0, fit: (r) => ({ top: top('dress', pick(r, [N.black, N.wine, N.emerald, N.violet, N.sapphire, N.silver, N.gold, N.hot, N.crimson]), { sleeve: pick(r, ['none', 'none', 'long'] as const) }), over: null, legs: legs('mini', N.black), shoes: shoes('heels', pick(r, [N.black, N.silver, N.gold]), N.black), extras: { hoops: pick(r, [C.gold, C.silver]), chain: some(r, 0.5, C.gold), bag: pick(r, [N.black, N.silver, N.crimson]), bangle: some(r, 0.4, C.gold) }, hair: CLUB_HAIR_F }) },
  { id: 'club top and mini', sex: 'f', ages: [21, 28], bar: 1.5, lot: 0, fit: (r) => ({ top: top(pick(r, ['crop', 'offShoulder'] as const), pick(r, [N.black, N.pearl, N.hot, N.violet, N.silver, N.crimson]), { sleeve: pick(r, ['none', 'long'] as const) }), over: null, legs: legs('mini', pick(r, [N.black, N.wine, N.silver])), shoes: shoes(pick(r, ['heels', 'boots'] as const), N.black, N.black), extras: { hoops: pick(r, [C.gold, C.silver]), belt: some(r, 0.4, N.black), bag: some(r, 0.7, N.black) }, hair: CLUB_HAIR_F }) },
  { id: 'club leather', sex: 'f', ages: [21, 29], bar: 1.2, lot: 0, fit: (r) => ({ top: top('crop', pick(r, [N.black, N.pearl, N.crimson, N.hot]), { sleeve: 'none' }), over: over('leather', pick(r, [N.black, N.wine])), legs: legs(pick(r, ['slim', 'leggings'] as const), N.black), shoes: shoes(pick(r, ['heels', 'boots'] as const), N.black, N.black), extras: { hoops: C.silver, chain: some(r, 0.5, C.silver), ink: r() < 0.3 }, hair: CLUB_HAIR_F }) },
  { id: 'club satin', sex: 'f', ages: [22, 29], bar: 1.1, lot: 0, fit: (r) => ({ top: top('blouse', pick(r, [N.emerald, N.sapphire, N.pearl, N.wine, N.gold]), { sleeve: 'long' }), over: null, legs: legs(pick(r, ['wide', 'slim'] as const), N.black), shoes: shoes('heels', pick(r, [N.black, N.gold]), N.black), extras: { hoops: C.gold, chain: C.gold, bag: N.black, watch: some(r, 0.4, C.gold) }, hair: CLUB_HAIR_F }) },
];

/** a person's look: from their name and the take. The same arguments always give the same person */
export function guestLook(name: string, take: number, venue: 'bar' | 'lot' = 'bar', need: { sex?: 'f' | 'm'; roots?: Roots; casting?: string } = {}): GuestLook {
  const seed = hash32('guest', name, take), r = mulberry(seed);
  const man = (need.sex ?? sexOf(name, take)) === 'm', from = need.roots ?? nameInfo(name).roots;
  // (a name that points somewhere is nearly always someone of that family; 'any' draws the county's mix)
  const roots = (from !== 'any' && r() < 0.94 ? from : draw(r, MIX)) as Exclude<Roots, 'any'>;
  let age = ageOf(r);
  // (the club's guests: the same person by name, sex and family, 21 to 29)
  if (VV_SHUT && venue === 'bar' && !need.casting) { age = 21 + Math.floor(r() * 9); const l = NIGHT.filter((c) => c.sex === (man ? 'm' : 'f') && age >= c.ages[0] - 1 && age <= c.ages[1] + 1); const g = dress(draw(r, l.map((c) => [c, c.bar] as const)), r, seed, man, age, roots, venue);
    // (black from the shoulders to the shoes is Chad's: anybody else in it wears other shoes)
    return man && lum(outerColor(g)) < 60 && lum(g.legs.color) < 60 ? { ...g, shoes: { ...g.shoes, color: [0x6b2326, C.white, 0x8a5a34][seed % 3] } } : g; }
  // the casting: by how often it's seen at the venue, for this person's sex, age and family; the age may bend a little
  const fits = CASTINGS.filter((c) => c.sex === (man ? 'm' : 'f') && (!need.casting || c.id === need.casting) && age >= c.ages[0] - 1 && age <= c.ages[1] + 1 && (!c.roots || c.roots.includes(roots)));
  const cast = fits.length ? draw(r, fits.map((c) => [c, c[venue]] as const)) : (CASTINGS.find((c) => c.id === (man ? 'dad' : 'knit and jeans') && c.sex === (man ? 'm' : 'f'))!);
  if (need.casting && !fits.length) { const c = CASTINGS.find((k) => k.id === need.casting && k.sex === (man ? 'm' : 'f')); if (c) { age = Math.round(c.ages[0] + r() * (c.ages[1] - c.ages[0])); return dress(c, r, seed, man, age, roots, venue); } }
  return dress(cast, r, seed, man, age, roots, venue);
}

function dress(cast: Casting, r: Rnd, seed: number, man: boolean, age: number, roots: Exclude<Roots, 'any'>, _venue: 'bar' | 'lot'): GuestLook {
  const P = PARTS;
  // ---- the body: height, width, a belly with the years; never far from the cast's own range, so every seat fits them
  const heavy = Math.max(0, Math.min(1, 0.28 + (r() - 0.45) * 1.05 + (age - 32) * 0.006)), tall = r() + r() - 1;
  const H = man ? 1.755 + tall * 0.12 - (age > 62 ? 0.025 : 0) : 1.645 + tall * 0.105 - (age > 62 ? 0.025 : 0);
  const hw = 0.2 + r() * 0.014, hh = 0.206 + r() * 0.012, slim = 1 - heavy;
  const build: Build = man
    ? { H, head: [hw + 0.002, hh, 0.196 + r() * 0.012], torso: { w: 0.274 + 0.042 * heavy + (slim > 0.75 ? r() * 0.02 : 0), waist: 0.262 + 0.058 * heavy, hip: 0.262 + 0.04 * heavy, d: 0.15 + 0.036 * heavy, belly: heavy > 0.62 ? 0.022 * (heavy - 0.5) : 0 }, arm: 0.1 + 0.018 * heavy + (cast.id === 'gym' ? 0.008 : 0) }
    : { H, head: [hw, hh, 0.192 + r() * 0.012], torso: { w: 0.246 + 0.044 * heavy, waist: 0.212 + 0.07 * heavy, hip: 0.256 + 0.05 * heavy, d: 0.146 + 0.034 * heavy, bust: 0.004 + 0.008 * r(), belly: heavy > 0.75 ? 0.012 * (heavy - 0.6) : 0 }, arm: 0.09 + 0.018 * heavy };
  const skin = SKINS[draw(r, SKIN_OF[roots])];
  // ---- the hair's colour: their family's, greying with the years, dyed now and then
  const greyAt = (age - 44) / 26, g = r();
  let hairC: number = HAIRS[draw(r, HAIR_OF[roots])];
  const grey = g < greyAt * (man ? 1 : 0.62);
  if (grey) hairC = HAIRS[age > 66 ? pick(r, ['silver', 'white', 'white'] as const) : pick(r, ['steel', 'silver', 'steel'] as const)];
  const who: Who = { man, age, roots, skin, hair: hairC, grey, heavy, tall };
  const f = cast.fit(r, who);
  // ---- the hair: one the casting wears, that suits them
  const can = (h: HairId) => (!ONLY[h] || ONLY[h]!.includes(roots)) && !(age > 44 && YOUNG.has(h)) && !(h === 'horseshoe' && age < 38) && !(h === 'perm' && age < 44) && !(h === 'bald' && !man);
  const hatOn = f.hat ?? null, under = hatOn && hatOn.id !== 'hijab' && hatOn.id !== 'headband' && hatOn.id !== 'visor' ? (man ? HAT_UNDER_M : HAT_UNDER_F) : null;
  let hairs = f.hair.filter((h) => can(h) && (!under || under.includes(h)));
  if (!hairs.length) hairs = (under ?? (man ? ANY_M : LONG_F)).filter(can);
  // (tight curls where they run in the family)
  if (roots === 'black' && !under) { const tight = (man ? ['fade', 'curlTop', 'locs', 'afro', 'buzz', 'bald'] : ['afro', 'boxBraids', 'puff', 'locs', 'curls', 'pixie', 'lowBun']) as HairId[]; hairs = tight.filter(can); }
  let id = pick(r, hairs.length ? hairs : (man ? ANY_M : LONG_F));
  if (hatOn?.id === 'hijab') id = 'lowBun';
  const young = age < 36, dyed = young && !man && r() < 0.13 && hatOn?.id !== 'hijab';
  const tips = dyed ? pick(r, DYES) : !grey && !man && r() < 0.22 && (hairC === HAIRS.dark || hairC === HAIRS.brown || hairC === HAIRS.soft) ? HAIRS.sand : undefined;
  // ---- the face
  // (light eyes where the family has them, and on nobody darker than honey)
  const lightEyes = roots === 'white' ? 0.6 : (roots === 'mideast' || roots === 'latin') && lum(skin) >= lum(SKINS.honey) ? 0.12 : 0;
  const allEyes: readonly number[] = age > 54 ? (man ? P.eyes.mOld : P.eyes.fOld) : man ? P.eyes.m : P.eyes.f;
  const eyesOk = allEyes.filter((e) => !(P.light as readonly number[]).includes(e));
  const lights = (P.light as readonly number[]).filter((e) => allEyes.includes(e));
  const eyes = lights.length && r() < lightEyes ? pick(r, lights) : pick(r, eyesOk);
  const lips = !man && r() < (age > 60 ? 0.35 : 0.62);
  const mouth = man ? pick(r, P.mouth.m) : pick(r, lips ? P.mouth.fLips : P.mouth.f);
  // (a beard or a moustache on nearly half the men; freckles on the fair and the red-haired; a mark, a blush, laugh lines)
  const b = r();
  let u = -1;
  if (man) {
    if (cast.id === 'vaquero' && b < 0.7) u = P.under.chevron;
    else if (b < (roots === 'viet' || roots === 'chinese' || roots === 'korean' || roots === 'japanese' ? 0.2 : 0.56)) u = pick(r, age > 52 ? [P.under.moustache, P.under.fullBeard, P.under.shortBeard, P.under.chevron] : [P.under.stubble, P.under.shortBeard, P.under.fullBeard, P.under.goatee, P.under.light, P.under.soul, P.under.moustache]);
  }
  const fairSkin = skin === SKINS.porcelain || skin === SKINS.fair;
  if (u < 0) { const x = r(); u = fairSkin && (hairC === HAIRS.ginger || hairC === HAIRS.auburn || x < 0.22) ? P.under.freckles : age > 58 ? P.under.lines : !man && x < 0.3 ? P.under.blush : x < 0.42 ? P.under.mark : -1; }
  const glasses = r() < (age > 55 ? 0.6 : 0.24);
  const face: FaceParts = { brow: pick(r, man ? P.brow.m : P.brow.f), eyes, mouth, under: u, over: glasses ? pick(r, man ? P.over.m : P.over.f) : -1 };
  const browColor = grey ? shadeOf(hairC, 0.72) : shadeOf(hairC, hairC === HAIRS.pale || hairC === HAIRS.blond ? 0.66 : 0.82);
  const beardColor = grey ? hairC : shadeOf(hairC, 0.88);
  return {
    seed, man, age, roots, skin, build,
    hair: { id, color: hairC, tips, tie: pick(r, [C.black, C.white, C.coral, C.teal, C.mustard, C.lilac]), side: r() < 0.5 ? 1 : -1 },
    hat: hatOn, face, browColor, beardColor,
    top: f.top, over: f.over, legs: f.legs, shoes: f.shoes, extras: f.extras, casting: cast.id,
  };
}

// ------------------------------------------------------------------------------------------------ nobody by a double
const lum = (c: number) => 0.3 * ((c >> 16) & 255) + 0.59 * ((c >> 8) & 255) + 0.11 * (c & 255);
/** how far apart two colours look, 0 (the same) to about 1 */
export function colorGap(a: number, b: number) {
  const dr = ((a >> 16) & 255) - ((b >> 16) & 255), dg = ((a >> 8) & 255) - ((b >> 8) & 255), db = (a & 255) - (b & 255);
  return Math.min(1, (Math.sqrt(0.3 * dr * dr + 0.45 * dg * dg + 0.25 * db * db) + Math.abs(lum(a) - lum(b)) * 0.4) / 150);
}
/** the colour a person's top half reads as from across the room */
export const outerColor = (g: GuestLook) => (g.over ? g.over.color : g.top.color);
const LONG: ReadonlySet<HairId> = new Set(['straight', 'fringe', 'waves', 'curls', 'halfUp', 'boxBraids', 'locs', 'lob', 'braid', 'twoBraids', 'ponyLow']);
/** the hair as a shape from across the room: what's on the head */
export const headShape = (g: GuestLook) => (g.hat && g.hat.id !== 'headband' && g.hat.id !== 'visor' ? g.hat.id : g.hair.id);
/** how different two people look at a glance: 0 a double, about 1 nothing in common. The head and the top half weigh most:
 *  that's what a crowd is read by */
export function unlike(a: GuestLook, b: GuestLook): number {
  const head = headShape(a) === headShape(b) ? 0 : LONG.has(a.hair.id) === LONG.has(b.hair.id) && !!a.hat === !!b.hat ? 0.7 : 1;
  const hc = colorGap(a.hat ? a.hat.color : a.hair.color, b.hat ? b.hat.color : b.hair.color);
  const topC = colorGap(outerColor(a), outerColor(b)), kind = (a.over?.id ?? a.top.id) === (b.over?.id ?? b.top.id) ? ((a.top.pattern === b.top.pattern) ? 0 : 0.4) : 1;
  const low = colorGap(a.legs.color, b.legs.color) * 0.6 + (a.legs.id === b.legs.id ? 0 : 0.4);
  const face = (a.face.eyes === b.face.eyes ? 0 : 0.4) + (a.face.mouth === b.face.mouth ? 0 : 0.3) + (a.face.brow === b.face.brow ? 0 : 0.1) + (a.face.over === b.face.over && a.face.under === b.face.under ? 0 : 0.2);
  return 0.24 * head + 0.14 * Math.min(1, hc * 1.6) + 0.26 * Math.min(1, topC * 1.6) + 0.1 * kind + 0.1 * low + 0.06 * Math.min(1, colorGap(a.skin, b.skin) * 2.5) + 0.04 * (a.man === b.man ? 0 : 1) + 0.06 * face;
}
/** the same head (hair or hat, and its colour), the same top and the same face: a clone, wherever they stand */
export const sameHead = (a: GuestLook, b: GuestLook) => headShape(a) === headShape(b) && colorGap(a.hat ? a.hat.color : a.hair.color, b.hat ? b.hat.color : b.hair.color) < 0.12;
export const sameTop = (a: GuestLook, b: GuestLook) => (a.over?.id ?? a.top.id) === (b.over?.id ?? b.top.id) && colorGap(outerColor(a), outerColor(b)) < 0.12;
export const sameFace = (a: GuestLook, b: GuestLook) => a.face.brow === b.face.brow && a.face.eyes === b.face.eyes && a.face.mouth === b.face.mouth && a.face.under === b.face.under && a.face.over === b.face.over;

/** someone already in the room: their look, and how near they are to the newcomer (m; 0 when it isn't known yet) */
export interface Near { look: GuestLook; d: number }
/** the take of a walk-in (0, 1, 2...) least like whoever is already there: the nearer someone is, the more their likeness
 *  counts, and nobody anywhere in the room is a double. `takes` looks are tried */
export function castGuest(name: string, seed: number, near: readonly Near[], venue: 'bar' | 'lot', takes = 10): { look: GuestLook; take: number } {
  let best: GuestLook | null = null, bestTake = 0, bs = -Infinity;
  for (let k = 0; k < takes; k++) {
    const take = hash32('take', seed, k), look = guestLook(name, take, venue);
    let worst = 1;
    for (const n of near) {
      const u = unlike(look, n.look), far = Math.min(1, n.d / 14);
      // (a double is as bad across the room; a passing likeness matters only close by)
      let s = u + far * 0.35 * u;
      if (sameHead(look, n.look)) s *= 0.72;
      if (sameTop(look, n.look)) s *= 0.72;
      if (sameFace(look, n.look)) s *= n.d < 14 ? 0.6 : 0.85;
      if (s < worst) worst = s;
    }
    if (worst > bs) { bs = worst; best = look; bestTake = take; }
    if (bs > 0.62) break;
  }
  return { look: best!, take: bestTake };
}
