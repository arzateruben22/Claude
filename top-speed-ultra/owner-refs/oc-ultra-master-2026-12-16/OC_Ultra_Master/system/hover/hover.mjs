// Optional render-only study. Never move the car, occupants, camera or physics.
export const REVEAL_MS = 1400;
const pose = (shell, liftM = 0, noseUpRad = 0) => Object.freeze({shell, liftM, noseUpRad});
const base = pose(false);
const rest = pose(true, 0.16);
const ease = t => t * t * (3 - 2 * t);

export function hoverPose(view) {
  const v = view ?? {};
  if (v.enabled !== true || v.competitive !== false || v.clearanceOK !== true ||
      v.doorsSafe !== true || typeof v.reducedMotion !== 'boolean' ||
      typeof v.skip !== 'boolean') return base;

  const preview = v.scene === 'private-garage' && v.camera === 'preview';
  const outside = v.camera === 'third-person' && v.equipped === true;
  if (outside && v.scene === 'free-roam' && v.clearRoad === true) return rest;
  const arrival = outside && v.scene === 'social' && v.consented === true;
  if ((!preview && !arrival) || v.parked !== true) return base;
  if (v.reducedMotion || v.skip) return rest;

  const ms = v.elapsedMs;
  if (!Number.isFinite(ms) || ms < 0) return base;
  if (ms >= REVEAL_MS) return rest;
  // A gentle overshoot, then a single correction. Pitch settles before lift.
  const u = ms / REVEAL_MS;
  const h = u < 0.65 ? 0.18 * ease(u / 0.65)
    : 0.18 - 0.02 * ease((u - 0.65) / 0.35);
  const pitch = Math.sin(2 * Math.PI * u) * Math.sin(Math.PI * u) ** 2 * (1 - u) * 0.024;
  return pose(true, h, pitch);
}
