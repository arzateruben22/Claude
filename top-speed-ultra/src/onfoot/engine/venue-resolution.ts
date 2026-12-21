// Only the 3D buffers are scaled. The HUD remains at native CSS/device resolution.
// Ultra's scene has 4x HDR colour and depth, a resolve, full-size normals/depth,
// AO, bloom and two colour passes. Together with the visible canvas these cost
// roughly 100 bytes per rendered pixel. Reserve more for the bar's car/crowd
// atlases and its spot maps. Keep the same area in portrait and landscape.
const phonePixels = { stoppage: 500_000, lot57: 720_000 };

export function venueRatio(venue: keyof typeof phonePixels, quality: 'low' | 'hd' | 'ultra',
  coarse: boolean, width: number, height: number, requested: number) {
  if (!coarse || quality !== 'ultra' || requested <= 1 || Math.min(width, height) > 520) return requested;
  const area = Math.max(1, width * height);
  return Math.min(requested, Math.max(1, Math.sqrt(phonePixels[venue] / area)));
}
