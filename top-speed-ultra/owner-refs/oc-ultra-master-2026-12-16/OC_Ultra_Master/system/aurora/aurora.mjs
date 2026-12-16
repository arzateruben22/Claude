// Supply only local, validated presentation state. No entitlement or gameplay writes.
export const SWEEP_MS = 1200;
const COOLDOWN_MS = 3000;
const NEUTRAL = Object.freeze({mode: 0, sweepPhase: -1});
const STILL = Object.freeze({mode: 1, sweepPhase: -1});
const REACTIVE = Object.freeze({mode: 2, sweepPhase: -1});

// Share one controller across the painted panels on one vehicle per viewer.
export function createAuroraController() {
  let priorScene, lastMs = -Infinity, lastCueMs = -Infinity;
  let startedMs = null, held = false;

  function frame({scene, competitive, quality, reducedMotion, nowMs, cue} = {}) {
    const newCue = !held && cue != null;
    held = cue != null;
    const monotonic = Number.isFinite(nowMs) && nowMs >= 0 && nowMs >= lastMs;
    if (monotonic) lastMs = nowMs;
    if (priorScene !== scene) startedMs = null;
    priorScene = scene;

    if (competitive !== false || (scene !== 'garage' && scene !== 'social')) {
      startedMs = null;
      return NEUTRAL;
    }
    if (!monotonic || reducedMotion !== false || (quality !== 'hd' && quality !== 'ultra')) {
      startedMs = null;
      return STILL;
    }

    const allowed = cue === 'equip' || (cue === 'preview' && scene === 'garage') ||
                    (cue === 'arrival' && scene === 'social');
    if (newCue && allowed && nowMs - lastCueMs >= COOLDOWN_MS) {
      startedMs = lastCueMs = nowMs;
    }
    if (startedMs === null) return REACTIVE;
    if (nowMs - startedMs >= SWEEP_MS) {
      startedMs = null;
      return REACTIVE;
    }
    return {mode: 2, sweepPhase: (nowMs - startedMs) / SWEEP_MS};
  }

  // Skip/dismiss cancels the current light sweep immediately.
  function cancel() { startedMs = null; }
  return {frame, cancel};
}
