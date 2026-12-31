// Every colour a car can wear, in one list: the car's own paints (some earned with cash or at a venue), the Founders
// Collection's finishes from the Store, and the Ultra wraps from Rewards. What each is, whose it is, how it opens and what it
// costs come from the game's own data. Looking at one here writes nothing; the Garage's Paint page wears it (Paint.tsx).
import type { Game, StageLook } from '../../game/Game';
import { GEMS_ON } from '../../platform';
import { PAINTS, cosmeticId, paintForEdition, type CarDef } from '../../game/cars';
import { GLACIER_SILVER } from '../../game/founder';
import { FOUNDERS_COLLECTION, equippedPaint, has, paintOf } from '../../store/locker';
import { ownsUltra, ultraSlot } from '../../ultra/bridge';
import { AURORA } from '../../ultra/atelier';
import { carFinish } from '../../ultra/finish';
import { ITEMS } from '../../ultra/rules';
import type { Rank } from '../../ultra/Rarity';
import { PACK_RANK, paintRank, wrapRank } from './badges';

export interface Colour {
  id: string; name: string; sub?: string; kind: 'paint' | 'pack' | 'wrap'; hex: number; rank: Rank; mine: boolean;
  /** what the stage draws: the garage paint, or a finish over it */
  paint: number; look: StageLook | null;
  caliper?: string; satin?: boolean; cash?: number;
  /** how it is yours, or how it opens */
  how: string;
  /** a line of its own, when the picture alone doesn't say it */
  about?: string;
}
const WRAPS = ITEMS.filter((i) => i.slot === 'paint'), hexOf = (h: string) => parseInt(h.slice(1), 16);
// (Aurora's own pearl is drawn over this clear coat: ultra/pearl.ts. Every other wrap is a finish: ultra/finish.ts)
const wrapLook = (id: string): StageLook => carFinish(id, false).paint ?? { id, hex: hexOf(WRAPS.find((i) => i.id === id)!.hex), finish: { metalness: 0.27, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.07, flake: true } };
/** the finish a car wears over its garage paint: an Ultra wrap (whichever car you drive wears it, in Free Drive), or a store finish of its own.
 *  A car you aren't driving (`driven` false) is shown in its own colour (owner, 2026-12-30), as the menu's row already does */
export function wornLook(car: string, driven = true): StageLook | null {
  const wrap = driven ? ultraSlot('paint') : null;
  return wrap && WRAPS.some((i) => i.id === wrap) ? wrapLook(wrap) : equippedPaint(car);
}
const or = (parts: string[]) => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} or ${parts[parts.length - 1]}` : parts[0] ?? '');

/** a car's colours, its own first, and the one it wears now */
export function coloursOf(game: Game, car: CarDef, saved: Record<string, number>): { list: Colour[]; worn: Colour } {
  const pr = game.progress, owner = game.ownerMode, edition = game.hypercarEdition, now = paintForEdition(car, saved, edition);
  const fe = car.id === GLACIER_SILVER.car && edition === 'founder';
  const list: Colour[] = [];
  // Glacier Silver is the Founder Edition's alone; the standard car doesn't offer it
  for (const x of PAINTS[car.id] ?? []) if (fe || x.hex !== GLACIER_SILVER.hex || car.id !== GLACIER_SILVER.car) {
    const numbered = fe && x.hex === GLACIER_SILVER.hex;
    // (one that was free when it was put on stays: the car is wearing it)
    const mine = owner || !x.cash || x.hex === now || pr.ownsCosmetic(cosmeticId(car.id, x.hex));
    list.push({ id: `paint-${x.hex}`, name: x.name, kind: 'paint', hex: x.hex, rank: paintRank(x, numbered), mine, paint: x.hex, look: null, ...(x.cash ? { cash: x.cash } : {}),
      how: numbered ? 'The Founder Edition’s own, on this car only' : x.cash ? `${x.cash.toLocaleString()} cash${mine ? '' : ', earned by driving'}` : 'Comes with the car' });
  }
  for (const e of FOUNDERS_COLLECTION) {
    const p = paintOf(e), mine = has(e.id);
    list.push({ id: e.id, name: e.name, sub: e.sub ?? undefined, kind: 'pack', hex: p.hex, rank: PACK_RANK, mine, paint: now, look: p, caliper: e.caliper?.hex, satin: e.finish === 'satin', about: `${e.name}: ${[e.sub, e.caliper && `${e.caliper.name} calipers`].filter(Boolean).join(' with ').toLowerCase()}.`, how: mine ? 'From the Founders package' : 'With the Founders package, in the Store' });
  }
  for (const i of WRAPS) if ((GEMS_ON && i.id === AURORA) || ownsUltra(i.id)) {
    const mine = ownsUltra(i.id);
    list.push({ id: i.id, name: i.name, kind: 'wrap', hex: hexOf(i.hex), rank: wrapRank(i.id), mine, paint: now, look: wrapLook(i.id), about: i.id === AURORA ? 'Aurora: mint, ice and lilac pearl across the painted panels.' : undefined,
      how: mine ? 'A wrap for every car you drive, in Free Drive' : or([i.gems && `${i.gems.toLocaleString()} gems`, i.credits && `${i.credits.toLocaleString()} Style Credits`, i.kind === 'case' && 'After Hours Cases'].filter(Boolean) as string[]) });
  }
  const on = wornLook(car.id, game.carId === car.id)?.id ?? `paint-${now}`;
  return { list, worn: list.find((x) => x.id === on) ?? list.find((x) => x.id === `paint-${now}`) ?? list[0] };
}
