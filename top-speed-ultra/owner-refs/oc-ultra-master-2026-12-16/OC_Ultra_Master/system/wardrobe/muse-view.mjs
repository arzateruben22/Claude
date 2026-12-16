// One local sampler per wearer, viewer and distinct reveal. Replace on outfit change.
// Pin and knot stay attached to the top's hair socket. Only free ribbon ends move.
export const MUSE_MS = 1200;
const pulse = x => x > 0 && x < 1 ? Math.sin(Math.PI * x) ** 2 : 0;
const hidden = Object.freeze({showBag:false, lift:0, glint:0});

export function createMuseReveal(look) {
  const top = look?.pieces?.top;
  const muse = top?.sourceId === 'aurora_shift_set' &&
    top.meshKey === 'muse_ivory_jacket' && top.effect === 'muse_pin';
  let last = -1, scene, finished = false;
  return function frame(viewer) {
    const v = viewer ?? {};
    const privateView = v.scene === 'wardrobe' && v.camera === 'preview';
    const social = v.scene === 'social' && v.camera === 'third-person' &&
      look?.previewOnly === false;
    const safe = muse && (look.previewOnly === true || look.previewOnly === false) &&
      (privateView || social) && v.enabled === true && v.competitive === false &&
      v.reducedMotion === false && v.labelsClear === true && v.propsClear === true;
    if (!safe) {
      finished = true;
      return hidden;
    }
    const showBag = v.handsFree === true;
    const cue = privateView ? v.cue === 'reveal' : v.cue === 'arrival' &&
      v.consented === true && v.localWearer === true;
    const t = v.elapsedMs;
    scene ??= v.scene;
    if (finished || !cue || v.skip === true || v.scene !== scene ||
        !Number.isFinite(t) || t < 0 || t < last || t >= MUSE_MS) {
      finished = true;
      return {showBag, lift:0, glint:0};
    }
    last = t;
    return {showBag, lift:pulse(t / MUSE_MS), glint:pulse((t - 420) / 360)};
  };
}
