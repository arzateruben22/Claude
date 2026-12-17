// Vite folds the private hover studies out of every release. The marked
// artifact and active owner mode are still required in a development build.
export function includeStudies(env: Record<string, string | undefined>) {
  return env.VITE_OWNER_TEST_BUILD?.trim() !== 'false' &&
    ![env.VITE_PUBLIC_BUILD, env.VITE_IOS_APP, env.VITE_PAYMENTS_LIVE].some(v => v?.trim() === 'true');
}
