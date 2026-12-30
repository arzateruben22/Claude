// Stoppage Time's smart-object catalogue (PROJECT_OC_SPORTS_BAR.md, "Smart objects"): every object type with its
// adverts (the deltas are the expected total over the action; a continuous advert's are its rates over the 5 sim-minute
// window), and every placed object with the layout slots it's used from. 41 adverts across the types, as the plan
// counts them: bar counter 4, booth 6, high-top 6, window rail 3, screens 1, standing floor 1, pool table 2, dartboard
// 1, shuffleboard 1, jukebox 1, water station 1, restroom 1, dance spot 1, patio table 7, patio high-top 5 (the patio
// rail's five until the 2026-11-23 café plan). S2b makes the
// pool tables, the dartboards and the shuffleboard playable against the house player; Watch pool waits for other
// people's games (S3a's crowd), so it's in the catalogue but not offered yet (`later`).
import type { Advert, SmartObjectType, SmartObject } from '../../engine/sim/objects';
import { VV_SHUT } from '../../../game/vvShut';
import { PATIO_BAR, HIGHTOPS, PATIO_TABLES, PT_CHAIRS, PATIO_HIGHTOP, RAIL_V, SCREENS, POOL_TABLES, DART_BOARDS, JUKEBOX, sbU, BAR, BAR_STOOLS_V, BAR_GAPS_V, BOOTHS, BOOTH_US, STANDING_U, STANDING_V, WATER, frontU } from './layout';
import type { P2 } from '../../engine/venue-def';

const W = 5;   // the scoring window (sim minutes)
const A = (action: string, label: string, deltas: Advert['deltas'], minutes: Advert['minutes'], tags: Advert['tags'], o: Partial<Advert> = {}): Advert => ({ action, label, deltas, minutes, tags, slots: [], ...o });
const order = (where: 'bar' | 'table'): Advert[] => [
  A('order-drink', 'Order a drink', { thirst: 42, social: 3 }, [6, 7], ['drink'], { overlay: true, wait: where === 'bar' ? [4, 8] : [68, 108], requires: ['open', 'staffed', 'notHolding:drink', ...(where === 'table' ? ['seated' as const] : [])] }),
  A('order-food', 'Order food', { hunger: 45, energy: 5 }, [4, 6], ['food'], { overlay: true, wait: where === 'bar' ? [60, 180] : [98, 278], requires: ['open', 'staffed', 'notHolding:food', ...(where === 'table' ? ['seated' as const] : [])] }),
];
const watch = (label = 'Watch the game'): Advert => A('watch', label, { fun: 2.5 * W, social: 1 * W }, 'continuous', ['watch'], { requires: ['open', 'screenInView'] });
const sit = A('sit', 'Sit', { energy: 0.8 * W }, 'continuous', ['rest']);
const eat = A('eat', 'Eat', { hunger: 10 * W }, 'continuous', ['food'], { requires: ['holding:food'] });
const chat = A('chat', 'Chat with the table', { social: 12, fun: 1 }, [4, 6], ['social']);
const peopleWatch = A('people-watch', 'People-watch', { fun: 0.8 * W, energy: 0.8 * W }, 'continuous', ['rest']);
const freeway = A('watch-freeway', 'Watch the freeway', { fun: 1 * W, energy: 0.8 * W }, 'continuous', ['rest']);

export const TYPES: Record<string, SmartObjectType & { later?: string[] }> = {
  'bar-counter': { type: 'bar-counter', label: 'The bar', adverts: [...order('bar'), A('lean-chat', 'Lean and chat', { social: 12 }, [5, 5], ['social']), watch('Watch the bar screens')] },
  booth: { type: 'booth', label: 'A booth', adverts: [sit, eat, chat, watch(), ...order('table')] },
  'high-top': { type: 'high-top', label: 'A high-top', adverts: [sit, eat, chat, watch(), ...order('table')] },
  'window-rail': { type: 'window-rail', label: 'The window rail', adverts: [sit, eat, peopleWatch] },
  screen: { type: 'screen', label: 'A screen', adverts: [watch()] },
  'standing-floor': { type: 'standing-floor', label: 'The standing floor', adverts: [A('stand-watch', 'Stand and watch', { fun: 2.5 * W, energy: -0.4 * W }, 'continuous', ['watch'], { requires: ['open'] })] },
  'pool-table': { type: 'pool-table', label: 'A pool table', later: ['watch-pool'], adverts: [A('play-pool', 'Play pool', { fun: 40, social: 15, energy: -4 }, [5, 8], ['game'], { party: [2, 4], requires: ['open'] }), A('watch-pool', 'Watch pool', { fun: 8 }, [4, 4], ['watch'])] },
  dartboard: { type: 'dartboard', label: 'A dartboard', adverts: [A('play-darts', 'Play darts', { fun: 30, social: 10 }, [3, 5], ['game'], { party: [1, 2], requires: ['open'] })] },
  shuffleboard: { type: 'shuffleboard', label: 'The shuffleboard', adverts: [A('play-shuffleboard', 'Play shuffleboard', { fun: 35, social: 12 }, [5, 7], ['game'], { party: [2, 4], requires: ['open'] })] },
  jukebox: { type: 'jukebox', label: 'The jukebox', adverts: [A('song', 'Pick a song', { fun: 6 }, [20 / 60, 20 / 60], ['music'], { requires: ['open'] })] },
  'water-station': { type: 'water-station', label: 'The water station', adverts: [A('water', 'Get water', { thirst: 20 }, [15 / 60, 15 / 60], ['drink'], { requires: ['open'] })] },
  restroom: { type: 'restroom', label: 'The restrooms', adverts: [A('restroom', 'Restroom', { bladder: 100 }, [1, 2], ['comfort'], { requires: ['npcOnly'] })] },
  'dance-spot': { type: 'dance-spot', label: 'The dance spot', adverts: [A('dance', 'Dance', { fun: 35, social: 10, energy: -12 }, [3, 5], ['dance'], { requires: ['open', 'gameNight'] })] },
  'patio-table': { type: 'patio-table', label: 'A patio table', adverts: [sit, eat, chat, watch('Watch the patio screens'), ...order('table'), freeway] },
  'patio-high-top': { type: 'patio-high-top', label: 'The patio high-top', adverts: [sit, eat, chat, watch('Watch the patio screens'), freeway] },
};
/** the number of adverts across the catalogue's types (the plan's 41) */
export const ADVERT_COUNT = Object.values(TYPES).reduce((a, t) => a + t.adverts.length, 0);

const O = (id: string, type: string, label: string, slots: string[], at: P2, size: P2, y: [number, number]): SmartObject => ({ id, type, label, slots, at, size, y });
/** the jukebox's own use spot, in front of it (it has no layout slot: the jukebox stands against the south wall at
 *  layout.ts JUKEBOX, (15.0, 0.95) since 2026-12-08) */
export const JUKEBOX_SPOT: P2 = [JUKEBOX[0], 1.75];
/** the 12 of the standing floor's 20 spots that are the dance spot on game nights (nearest the big screen) */
export const DANCE_SLOTS = STANDING_U.slice(1).flatMap((u) => STANDING_V.slice(1).map((v) => `standing ${u} ${v}`));

export function placed(): SmartObject[] {
  const out: SmartObject[] = [];
  // (2026-12-08) the bar across the west end, along v
  out.push(O('bar', 'bar-counter', 'The bar', [...BAR_STOOLS_V.map((_, k) => `bar stool ${k + 1}`), ...BAR_GAPS_V.map((_, k) => `bar gap ${k + 1}`)], [(BAR.edge + BAR.top) / 2, (BAR.v0 + BAR.v1) / 2], [BAR.top - BAR.edge, BAR.v1 - BAR.v0], [0, 1.25]));
  for (let b = 0; b < BOOTHS; b++) {
    const u0 = BOOTH_US[b], ids = (['east', 'west'] as const).flatMap((side) => [1.15, 1.95].map((v) => `booth ${b + 1} ${side} ${v}`));
    out.push(O(`booth-${b + 1}`, 'booth', `Booth ${b + 1}`, ids, [u0 + 1.075, 1.55], [2.15, 1.6], [0, 1.2]));
  }
  HIGHTOPS.forEach((c, t) => out.push(O(`high-top-${t + 1}`, 'high-top', `High-top ${t + 1}`, ['w', 'e', 'n', 's'].map((s) => `high-top ${t + 1} ${s}`), c, [0.75, 0.75], [0, 1.15])));
  out.push(O('rail-south', 'window-rail', 'The window rail', RAIL_V.slice(0, 4).map((v) => `rail stool v ${v}`), [2.3, 4.4], [0.6, 3.8], [0, 1.15]));
  out.push(O('rail-north', 'window-rail', 'The window rail', RAIL_V.slice(4).map((v) => `rail stool v ${v}`), [4.6, 12.5], [0.6, 5], [0, 1.15]));
  for (const s of SCREENS) out.push(O(`screen-${s.id}`, 'screen', s.id === 'big' ? 'The big screen' : 'A screen', [], s.at, s.face[0] ? [0.3, s.w] : [s.w, 0.3], [s.y - s.h / 2, s.y + s.h / 2]));
  const su = (a: number[]) => (a[0] + a[a.length - 1]) / 2;
  out.push(O('standing-floor', 'standing-floor', 'The standing floor', STANDING_U.flatMap((u) => STANDING_V.map((v) => `standing ${u} ${v}`)), [su(STANDING_U), su(STANDING_V)], [3.5, 4.4], [0, 0.05]));
  out.push(O('dance-spot', 'dance-spot', 'The dance spot', DANCE_SLOTS, [su(STANDING_U.slice(1)), su(STANDING_V.slice(1))], [2.7, 3.6], [0, 0.05]));
  POOL_TABLES.forEach((p, i) => out.push(O(`pool-${i + 1}`, 'pool-table', `Pool table ${i + 1}`, [], p, [1.25, 2.24], [0, 0.95])));
  DART_BOARDS.forEach((u, i) => out.push(O(`darts-${i + 1}`, 'dartboard', `Dartboard ${i + 1}`, [], [u, 15.9], [0.9, 0.3], [1.3, 2.2])));
  out.push(O('shuffleboard', 'shuffleboard', 'The shuffleboard', ['shuffleboard thrower', 'shuffleboard side 1', 'shuffleboard side 2'], [sbU(6.55), 1.45], [6.7, 0.6], [0, 0.95]));
  out.push(O('jukebox', 'jukebox', 'The jukebox', [], JUKEBOX, [0.7, 0.5], [0, 1.6]));
  out.push(O('water', 'water-station', 'The water station', ['water'], WATER, [0.6, 0.4], [0, 1.35]));
  // (2026-12-08, the building shortened) no restrooms placed: the type stays in the catalogue (the plan's 41 adverts)
  PATIO_TABLES.forEach(([u, v], k) => out.push(O(`patio-table-${k + 1}`, 'patio-table', `Patio table ${k + 1}`, PT_CHAIRS.map((c) => `patio table ${k + 1} ${c.id}`), [u, v], [1.7, 1.7], [0, 0.95])));
  out.push(O('patio-high-top', 'patio-high-top', 'The patio high-top', PATIO_HIGHTOP.stools.map((_, k) => `patio high-top ${k + 1}`), PATIO_HIGHTOP.at, [1.7, 1.7], [0, PATIO_HIGHTOP.top]));
  return out;
}
/** the top of the table (counter, shelf) a thing `r` across is over at (u, v), or nothing: as venue.ts builds them */
export function tableTop(u: number, v: number, r = 0): number | null {
  const over = (u0: number, u1: number, v0: number, v1: number) => u > u0 - r && u < u1 + r && v > v0 - r && v < v1 + r;
  if (over(BAR.edge, BAR.top, BAR.v0, BAR.v1)) return 1.22;
  for (const u0 of BOOTH_US) if (over(u0 + 0.72, u0 + 1.43, 0.9, 2.25)) return 0.95;
  for (const [cu, cv] of HIGHTOPS) if (Math.hypot(u - cu, v - cv) < 0.38 + r) return 1.17;
  for (const [cu, cv] of PATIO_TABLES) if (Math.hypot(u - cu, v - cv) < 0.43 + r) return 0.92;
  if (VV_SHUT && over(PATIO_BAR.u0, PATIO_BAR.u1, PATIO_BAR.v0, PATIO_BAR.v1)) return PATIO_HIGHTOP.top;
  if (!VV_SHUT) { const [cu, cv] = PATIO_HIGHTOP.at; if (over(cu - 0.4, cu + 0.4, cv - 0.4, cv + 0.4)) return PATIO_HIGHTOP.top; }
  for (const [v0, v1] of [[2.5, 6.3], [10.0, 15.0]]) if (v > v0 - r && v < v1 + r && u > frontU(v, 0) - r && u < frontU(v, 0.3) + r) return 1.25;
  return null;
}
/** the table surfaces empties and served items are set down on (frame u, v, height): the counter's customer edge, the
 *  booth tables, the high-tops, the patio tables, the window rails' shelves */
export function surfaces(): { at: P2; y: number; object: string }[] {
  const out: { at: P2; y: number; object: string }[] = [];
  for (let k = 0; k < 22; k++) out.push({ at: [(BAR.edge + BAR.top) / 2 - 0.12, BAR.v0 + 0.25 + k * 0.52], y: 1.22, object: 'bar' });
  for (let b = 0; b < BOOTHS; b++) for (const dv of [-0.18, 0.18]) out.push({ at: [BOOTH_US[b] + 1.075, 1.55 + dv], y: 0.95, object: `booth-${b + 1}` });
  HIGHTOPS.forEach(([u, v], t) => { for (const [du, dv] of [[0.12, 0.12], [-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12]]) out.push({ at: [u + du, v + dv], y: 1.17, object: `high-top-${t + 1}` }); });
  PATIO_TABLES.forEach(([u, v], k) => { for (const c of PT_CHAIRS) out.push({ at: [u + c.d[0] * 0.42, v + c.d[1] * 0.42], y: 0.93, object: `patio-table-${k + 1}` }); });
  for (const [du, dv] of VV_SHUT ? PATIO_HIGHTOP.stools.map(([, v]) => [-0.08, v - PATIO_HIGHTOP.at[1]]) : [[0.14, 0.14], [-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14]]) out.push({ at: [PATIO_HIGHTOP.at[0] + du, PATIO_HIGHTOP.at[1] + dv], y: PATIO_HIGHTOP.top + 0.01, object: 'patio-high-top' });
  return out;
}
