// Pass in the returned appearance from equip(), or a private preview from appearance().
// This render helper never authorizes a grant, slot change or inventory write.
import { crownPose } from '../crown/black-crown.mjs';
export function wardrobeCrown(look, viewer = {}) {
  const top = look?.pieces?.top;
  const permitted = look?.previewOnly === false ||
    (look?.previewOnly === true && viewer?.scene === 'wardrobe' && viewer?.camera === 'preview');
  const equipped = permitted && top?.sourceId === 'aurora_shift_set' &&
    top?.effect === 'black_crown' && top?.meshKey === 'black_crown_bomber';
  return crownPose({...viewer, equipped:equipped === true});
}
