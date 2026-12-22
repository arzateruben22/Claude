// The same sampling grid for every preset. A tablet can have several times a
// phone's area on the same iOS process budget. Fit up to a 440 × 956 handset
// at the full 2x, then limit all three presets together, including rotation.
const tabletPixels = 1_700_000;
export function venueRatio(_venue: 'stoppage' | 'lot57', _quality: 'low' | 'hd' | 'ultra',
  phone: boolean, width: number, height: number, requested: number) {
  if (!phone || requested <= 1) return requested;
  return Math.min(requested, Math.max(1, Math.sqrt(tabletPixels / Math.max(1, width * height))));
}
