import raw from './data.json';
import type { CardDef, RoomId, Rarity } from './types';

export const CARDS = raw.cards as readonly CardDef[];
export const collections = raw.collections;
export const rooms = raw.rooms as readonly {id:RoomId;name:string}[];

// Interleave the eight series, one illustration in each per round. This keeps
// the original eight milestones at 0–35 miles and finishes the book at 395.
const series = collections.map(({id}) => CARDS.filter(c=>c.col===id));
const order = series[0].flatMap((_,n)=>series.map(col=>col[n]));
export const milePrints = new Map(order.map((c,i)=>[c.id,i*raw.milesPerPrint]));

// Read-only compatibility with the unmerged preview. Nothing issues these
// ids and the first eight illustrations were never part of the preview sets.
const legacy: Record<Rarity,string> = {
  C:'studio_steel', R:'studio_blue', E:'studio_violet', L:'studio_gold',
};
export const legacyPrints = new Map(order.slice(series.length).map(c=>[c.id,legacy[c.r]]));
