// data.json, typed (every number of the house lives there; tests/house-sim.mjs reads the same file), and the lookups the
// other modules share. A card is LIVE (in a pool, in the Counter's offers) only when its family is live and its art is
// ready (R12: nothing in a crate before it works in the game); tests and dev builds pass their own `live` test.
import raw from './data.json';
import type { CardDef, CardId, CrateId, HouseData, Rarity, RoomDef, RoomId } from './types';

export const D = raw as unknown as HouseData;
export const CARDS: readonly CardDef[] = D.cards;
const BY_ID = new Map(CARDS.map((c) => [c.id, c]));
export const cardDef = (id: CardId): CardDef | undefined => BY_ID.get(id);
export const crateDef = (id: CrateId) => D.crates[id];
export const CRATE_IDS = Object.keys(D.crates) as CrateId[];
export const roomDef = (id: RoomId): RoomDef | undefined => D.rooms.find((r) => r.id === id);
export const ROOM_IDS = D.rooms.map((r) => r.id);
export const DECOR_COUNT = CARDS.filter((c) => c.fam === 'decor').length;

export type Live = (c: CardDef) => boolean;
/** the shipped rule: the family is live and the card's art is ready */
export const liveFromData: Live = (c) => !!D.families[c.fam]?.live && c.art === 'ready';
/** the planned book: every card live (the sim's assumption, the odds table in section 6.3, the tests) */
export const ALL_LIVE: Live = () => true;

/** a copy's most: the first copy plus every level's extra copies */
export const maxCopies = (r: Rarity) => 1 + D.levelCopies[r].reduce((a, b) => a + b, 0);
