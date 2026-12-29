// Run the bar: who you play as, in the colours of the character you chose.
import { castById } from '../../onfoot/cast';
import type { View } from './view';

export function barLook(id: string | null | undefined, skin?: unknown): Partial<View['me']> {
  const c = castById(id); if (!c) return typeof skin === 'number' && skin > 0xff ? { skin } : {};
  const w = c.wardrobe as { top?: { color?: number } | null; outer?: { color?: number } | null; bottom?: { color?: number } | null };
  return { skin: c.look.skin, hair: c.look.hairColor, top: w.outer?.color ?? w.top?.color ?? 0x16181d, pants: w.bottom?.color ?? 0x20242e };
}
