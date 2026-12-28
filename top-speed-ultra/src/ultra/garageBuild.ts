// Vite folds the private hover studies out of every release. The marked
// artifact and active owner mode are still required in a development build.
export function includeStudies(env: Record<string, string | undefined>) {
  return env.VITE_OWNER_TEST_BUILD?.trim() !== 'false' &&
    ![env.VITE_PUBLIC_BUILD, env.VITE_IOS_APP, env.VITE_PAYMENTS_LIVE].some(v => v?.trim() === 'true');
}

/** THE SWITCH: may players get the OC Halo? `true` puts it in every build (public and iPhone too), and an owned `oc_halo` in the
 *  collection's `body` slot is worn on the Vela E. `false`: the owner's test build alone, tried on there (atelier.ts tryBody).
 *  Its price, odds and rules are ultra/rules.ts's; nothing else in the body, the cockpit or the Garage's card changes. */
export const HALO_OPEN:boolean=false;
export const includeHalo=(env:Record<string,string|undefined>)=>HALO_OPEN||includeStudies(env);

/** The pictures of bodies only the owner's test build has. A flag folds their code away, but Vite still writes an imported
 *  picture to dist/assets: elsewhere the import is an empty string, and no file is written. (vite.config.ts) */
export const STUDY_PICTURES=/\/oc_(halo|monarch)\.webp(\?.*)?$/;
/** each by its own switch: the Halo's opens with HALO_OPEN, the OC Monarch's stay the owner's */
export const studyPictures=(halo:boolean,studies:boolean)=>({
  name:'study-pictures',enforce:'pre' as const,
  load:(id:string)=>{const m=STUDY_PICTURES.exec(id);return m&&!(m[1]==='halo'?halo:studies)?'export default "";':null;},
});
