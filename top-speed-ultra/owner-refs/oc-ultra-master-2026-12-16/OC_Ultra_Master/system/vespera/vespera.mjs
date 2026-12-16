// Server reference. Use trusted inventories and a donor from the game catalog.
export const STYLE = 'oc_vespera';
export const SWEEP_MS = 900;

const owns = (ids, id) => Array.isArray(ids) && ids.includes(id);

// Proposes one permanent style grant. Commit it in the account transaction.
export function vesperaGrant(collectionOwned, styleOwned) {
  if (!Array.isArray(styleOwned) || owns(styleOwned, STYLE)) return null;
  return owns(collectionOwned, 'aurora_wrap') && owns(collectionOwned, 'aurora_shift_set')
    ? STYLE : null;
}

// No vehicle, physics, capacity or economic values are ever returned.
export function vesperaLook(donor, request) {
  const { id, seats, gameplayEarnable } = donor ?? {};
  const { intent, modelId, parked, scene, earnedModelIds, styleOwned } = request ?? {};
  if (typeof id !== 'string' || !id.trim() || modelId !== id ||
      seats !== 2 || gameplayEarnable !== true || parked !== true) return null;
  if (intent === 'preview' && scene === 'private-garage')
    return { style: STYLE, previewOnly: true };
  if (intent === 'equip' && scene === 'garage' &&
      owns(earnedModelIds, id) && owns(styleOwned, STYLE))
    return { style: STYLE, previewOnly: false };
  return null;
}

// Client only. Create once per authorized event and viewer. Null = ordinary lamps.
// Sample over two independent decorative strips, using center=0 and outside=1.
export function createVesperaReveal(look, scene) {
  const authorized = look?.style === STYLE &&
    ((scene === 'private-garage' && look.previewOnly === true) ||
     (scene === 'social' && look.previewOnly === false));
  let lastMs = -1, done = !authorized;
  return function frame(input) {
    const { elapsedMs, parked, consented, competitive, lampsClear,
            reducedMotion, skip, enabled } = input ?? {};
    if (done || input?.scene !== scene || parked !== true || competitive !== false ||
        (scene === 'social' && consented !== true) || lampsClear !== true ||
        reducedMotion !== false || enabled !== true || skip === true ||
        !Number.isFinite(elapsedMs) || elapsedMs < 0 ||
        elapsedMs < lastMs || elapsedMs >= SWEEP_MS) {
      done = true;
      return null;
    }
    lastMs = elapsedMs;
    const t = elapsedMs / SWEEP_MS;
    return { centerToEdge: t, intensity: Math.sin(Math.PI * t) };
  };
}
