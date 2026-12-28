// Where the Garage opens. By itself it opens on the car you drive; another page that shows something in it (Rewards, a locked
// car on the front page, the Store) says which card or colour first, and the Garage remembers the one you left for the Store,
// so coming back is coming back to it (`car`: the one the colour was tried on; without it, the one you drive). One-shot, in memory only: nothing of this is saved.
export type Landing = { card: string } | { color: string; car?: string };
let next: Landing | null = null;
export const land = (l: Landing | null) => { next = l; };
export const landing = () => next;
