// Reference for server-verified equip decisions. This file creates presentation data only.
// Feed it a trusted, merged entitlement list and the IDs fitted to the actual rig.
import { readFileSync } from 'node:fs';
const catalog = JSON.parse(readFileSync(new URL('../../config/wardrobe.json', import.meta.url)));
const byId = new Map(catalog.outfits.map(item => [item.id, item]));
const slots = ['top', 'bottom', 'shoes', 'gloves'];
const allowedAvatar = new Set(catalog.cast);

export function appearance({avatar, slots: selected, owned, fitted, fits = {}, preview = false}) {
  if (!allowedAvatar.has(avatar)) throw new Error('Unknown cast member');
  if (!selected || Object.getPrototypeOf(selected) !== Object.prototype ||
      !Array.isArray(owned) || !Array.isArray(fitted) ||
      !fits || Object.getPrototypeOf(fits) !== Object.prototype ||
      typeof preview !== 'boolean') throw new Error('Invalid input');
  for (const slot of Object.keys(fits)) {
    if (!Object.hasOwn(selected,slot) || typeof fits[slot] !== 'string')
      throw new Error('Invalid fit selection');
  }
  const pieces = {};
  for (const [slot, id] of Object.entries(selected)) {
    const item = byId.get(id);
    if (!slots.includes(slot) || !item || !Object.hasOwn(item.panels,slot))
      throw new Error('Incompatible outfit slot');
    if (!preview && !owned.includes(id)) throw new Error('Missing entitlement');
    // Resolve presentation after checking the shared entitlement. The root is Classic.
    const fit = Object.hasOwn(fits,slot) ? fits[slot] : item.defaultFits?.[avatar] ?? item.baseFit;
    const style = fit === item.baseFit ? item :
      Object.hasOwn(item.alternateFits ?? {},fit) ? item.alternateFits[fit] : null;
    if (!style) throw new Error('Unknown fit');
    if (!Object.hasOwn(style.panels,slot) || !fitted.includes(style.panels[slot]))
      throw new Error('Missing fitted piece');
    pieces[slot] = { meshKey: style.panels[slot], sourceId: id, effect: item.effectSlot === slot ? style.effect ?? null : null };
  }
  // Reset omitted slots to existing compatible defaults in the host wardrobe.
  return {avatar, previewOnly: preview, pieces};
}

// Always re-resolve at commit. A client cannot authorize a purchase or save a preview.
export function equip(input) {
  return appearance({...input, preview:false});
}
