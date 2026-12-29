// Made by tools/menu-film.py: the main menu's film, what the menu must know of each car's shots. The pictures themselves are
// public/film/<car>-<shot>.webp, fetched after the menu is up (Film.tsx). Where the car is in each shot is tests/film-masks.json.
export const FILM_FPS = 15;
export const FILM_SHOTS = ['rear', 'wheel', 'front', 'by', 'crane'] as const;
export type FilmShot = (typeof FILM_SHOTS)[number];
/** n: its frames */
export type FilmCut = { n: number };
export const FILM: Record<string, Record<FilmShot, FilmCut>> = {
  'oc-hyper': { rear: { n: 45 }, wheel: { n: 36 }, front: { n: 42 }, by: { n: 30 }, crane: { n: 48 } },
  'oc_halo': { rear: { n: 45 }, wheel: { n: 36 }, front: { n: 42 }, by: { n: 30 }, crane: { n: 48 } },
  'oc_vespera': { rear: { n: 45 }, wheel: { n: 36 }, front: { n: 42 }, by: { n: 30 }, crane: { n: 48 } },
  'rossini-brio': { rear: { n: 45 }, wheel: { n: 36 }, front: { n: 42 }, by: { n: 30 }, crane: { n: 48 } },
  'rossini-corsa': { rear: { n: 45 }, wheel: { n: 36 }, front: { n: 42 }, by: { n: 30 }, crane: { n: 48 } },
  'rossini-gt': { rear: { n: 45 }, wheel: { n: 36 }, front: { n: 42 }, by: { n: 30 }, crane: { n: 48 } },
  'rossini-scarlatta': { rear: { n: 45 }, wheel: { n: 36 }, front: { n: 42 }, by: { n: 30 }, crane: { n: 48 } },
  'vela-e': { rear: { n: 45 }, wheel: { n: 36 }, front: { n: 42 }, by: { n: 30 }, crane: { n: 48 } },
};
