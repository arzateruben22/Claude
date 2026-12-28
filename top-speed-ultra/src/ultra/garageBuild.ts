import { HALO } from './rules';
// Vite folds the private hover studies out of every release. The marked
// artifact and active owner mode are still required in a development build.
export function includeStudies(env: Record<string, string | undefined>) {
  return env.VITE_OWNER_TEST_BUILD?.trim() !== 'false' &&
    ![env.VITE_PUBLIC_BUILD, env.VITE_IOS_APP, env.VITE_PAYMENTS_LIVE].some(v => v?.trim() === 'true');
}

/** The OC Halo's one switch is ultra/rules.ts HALO.on: this is the same value for vite.config.ts, which makes it the flag __HALO__
 *  (the model, its cockpit and its cards) in every build alike: the owner's test build, the public one and the iPhone's. */
export const includeHalo=()=>HALO.on;

/** The OC Halo's pictures, and the OC Monarch's (the owner's test build alone). A flag folds their code away, but Vite still writes
 *  an imported picture to dist/assets: where a car is left out the import is an empty string, and no file is written. (vite.config.ts) */
const PICTURES={halo:/\/oc_halo\.webp(\?.*)?$/,monarch:/\/oc_monarch\.webp(\?.*)?$/};
export const studyPictures=(halo:boolean,monarch:boolean)=>({
  name:'study-pictures',enforce:'pre' as const,
  load:(id:string)=>(!halo&&PICTURES.halo.test(id))||(!monarch&&PICTURES.monarch.test(id))?'export default "";':null,
});
