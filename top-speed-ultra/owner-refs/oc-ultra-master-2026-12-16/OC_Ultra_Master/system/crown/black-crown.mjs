// Presentation only. The host checks ownership, scene and collision-free clearance.
// Distances are multiples of the character's fitted head width, +Y up, +Z forward.
export const REVEAL_MS = 1200;
export const CLEARANCE = Object.freeze({height: 0.31, radius: 0.57});
const OPEN = 0.18;
const RADIUS = 0.38;
const GAP = 0.09;
const ease = t => t * t * (3 - 2 * t);

/**
 * Returns normalized offsets from a socket centered over the head at the highest
 * point of hair or headwear. One quarter mesh occupies the arc from -45° to +45°
 * about +Z, with its local origin at the assembled ring's center on the base plane.
 */
export function crownPose(input = {}) {
  const { scene, camera, equipped, enabled, competitive, labelsClear,
    heightAvailable, radiusAvailable, reducedMotion, cue, elapsedMs } = input ?? {};
  const validScene = scene === 'wardrobe' || scene === 'social';
  const validCamera = camera === 'third-person' ||
    (scene === 'wardrobe' && camera === 'preview');
  if (!validScene || !validCamera || equipped !== true || enabled !== true ||
      competitive !== false || labelsClear !== true ||
      !Number.isFinite(heightAvailable) || heightAvailable < CLEARANCE.height ||
      !Number.isFinite(radiusAvailable) || radiusAvailable < CLEARANCE.radius) {
    return { visible: false, glint: 0, plates: [] };
  }

  const allowedCue = (scene === 'wardrobe' && cue === 'reveal') ||
    (scene === 'social' && cue === 'arrival');
  const t = reducedMotion === false && allowedCue && Number.isFinite(elapsedMs) &&
    elapsedMs >= 0 && elapsedMs < REVEAL_MS ? elapsedMs / REVEAL_MS : 1;

  // Seat all plates at 0.84s. A single soft glint runs for the final 0.36s.
  const spread = OPEN * (1 - ease(Math.min(t / 0.7, 1)));
  const u = Math.min(1, Math.max(0, (t - 0.7) / 0.3));
  const glint = 0.32 * ease(1 - Math.abs(2 * u - 1));
  const plates = Array.from({ length: 4 }, (_, index) => {
    const yaw = index * Math.PI / 2;
    return { index, yaw, radius: RADIUS,
      offset: [Math.sin(yaw) * spread, GAP, Math.cos(yaw) * spread] };
  });
  return { visible: true, glint, plates };
}
