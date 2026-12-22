// The same sampling grid for every preset. A tablet can have several times a
// phone's area on the same iOS process budget. Fit up to a 440 × 956 handset
// at the full 2x, then limit all three presets together, including rotation.
// `lean` is a phone that has already lost its graphics (render/budget.ts leanUltra):
// it alone draws HD and Ultra with fewer pixels than Low, 1.2 as in the drive.
const tabletPixels = 1_700_000;
export function venueRatio(_venue: 'stoppage' | 'lot57', quality: 'low' | 'hd' | 'ultra',
  phone: boolean, width: number, height: number, requested: number, lean = false) {
  if (!phone || requested <= 1) return requested;
  return Math.min(requested, lean && quality !== 'low' ? 1.2 : 2, Math.max(1, Math.sqrt(tabletPixels / Math.max(1, width * height))));
}

// A 4x HDR scene with depth adds 48 bytes per pixel. A tablet at the
// pixel limit can have a ratio as low as 1.1 and still cost 78 MiB extra.
// Use the intended buffer area even while a staged canvas is only 1x1.
export function venueBuffers(venue: 'stoppage' | 'lot57', phone: boolean, width: number, height: number, ratio: number, lean = false) {
  const large = phone && Math.floor(width * ratio) * Math.floor(height * ratio) > 1_400_000;
  return {
    // At a handset's 786 x 1704 it is 56 MiB, at either venue.
    screenAA: large || (phone && (lean || ratio > 1.25)),
    shadowLimit: !phone ? 4096 : lean ? 1024 : large && venue === 'stoppage' ? 1536 : 2048,
  };
}
