// Made by tools/menu-film.py: the main menu's film, what the menu must know of each car's shots. The pictures themselves are
// public/film/<car>-<shot>.webp, fetched after the menu is up (Film.tsx). Where the car is in each shot is tests/film-masks.json.
export const FILM_FPS = 15;
export const FILM_SHOTS = ['rear', 'wheel', 'crane', 'front', 'by'] as const;
export type FilmShot = (typeof FILM_SHOTS)[number];
/** n: its frames; kb: its file's size (the menu begins the film only when the shots still coming will be there before their cuts) */
export type FilmCut = { n: number; kb: number };
export const FILM: Record<string, Record<FilmShot, FilmCut>> = {
  'oc-hyper': { rear: { n: 45, kb: 915 }, wheel: { n: 36, kb: 507 }, crane: { n: 48, kb: 899 }, front: { n: 42, kb: 813 }, by: { n: 30, kb: 390 } },
  'oc_halo': { rear: { n: 45, kb: 813 }, wheel: { n: 36, kb: 425 }, crane: { n: 48, kb: 750 }, front: { n: 42, kb: 651 }, by: { n: 30, kb: 309 } },
  'oc_vespera': { rear: { n: 45, kb: 805 }, wheel: { n: 36, kb: 415 }, crane: { n: 48, kb: 735 }, front: { n: 42, kb: 712 }, by: { n: 30, kb: 303 } },
  'rossini-brio': { rear: { n: 45, kb: 953 }, wheel: { n: 36, kb: 482 }, crane: { n: 48, kb: 908 }, front: { n: 42, kb: 845 }, by: { n: 30, kb: 390 } },
  'rossini-corsa': { rear: { n: 45, kb: 914 }, wheel: { n: 36, kb: 497 }, crane: { n: 48, kb: 896 }, front: { n: 42, kb: 871 }, by: { n: 30, kb: 400 } },
  'rossini-gt': { rear: { n: 45, kb: 923 }, wheel: { n: 36, kb: 489 }, crane: { n: 48, kb: 911 }, front: { n: 42, kb: 860 }, by: { n: 30, kb: 395 } },
  'rossini-scarlatta': { rear: { n: 45, kb: 974 }, wheel: { n: 36, kb: 521 }, crane: { n: 48, kb: 909 }, front: { n: 42, kb: 860 }, by: { n: 30, kb: 395 } },
  'vela-e': { rear: { n: 45, kb: 923 }, wheel: { n: 36, kb: 477 }, crane: { n: 48, kb: 888 }, front: { n: 42, kb: 832 }, by: { n: 30, kb: 391 } },
};
