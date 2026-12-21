import raw from './data.json';
import type { CardDef, RoomId, Rarity } from './types';

export const CARDS = raw.cards as readonly CardDef[];
export const collections = raw.collections;
export const rooms = raw.rooms as readonly {id:RoomId;name:string}[];
export const SETS: Record<Rarity,string> = {
  C:'studio_steel', R:'studio_blue', E:'studio_violet', L:'studio_gold',
};
// Keep the free cards independent of what has already been drawn or bought.
export const milePrints = new Map(collections.map(({id},n) =>
  [CARDS.find(c=>c.col===id && c.r==='C')!.id,n*raw.milesPerPrint]));
export const printsFor = (set:string) => CARDS.filter(c=>!milePrints.has(c.id) && SETS[c.r]===set);
