// Vite folds the private hover studies out of every release. The marked
// artifact and active owner mode are still required in a development build.
export function includeStudies(env: Record<string, string | undefined>) {
  return env.VITE_OWNER_TEST_BUILD?.trim() !== 'false' &&
    ![env.VITE_PUBLIC_BUILD, env.VITE_IOS_APP, env.VITE_PAYMENTS_LIVE].some(v => v?.trim() === 'true');
}

/** The pictures of bodies only the owner's test build has. A flag folds their code away, but Vite still writes an imported
 *  picture to dist/assets: elsewhere the import is an empty string, and no file is written. (vite.config.ts) */
export const STUDY_PICTURES=/\/oc_(halo|monarch)\.webp(\?.*)?$/;
export const studyPictures=(include:boolean)=>({
  name:'study-pictures',enforce:'pre' as const,
  load:(id:string)=>!include&&STUDY_PICTURES.test(id)?'export default "";':null,
});
