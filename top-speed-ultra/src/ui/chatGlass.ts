// The chat boxes' glass (chatGlass.css): the switch, and how much light is behind it. Shared by the game (App.tsx,
// Settings.tsx) and the two walking pages, on their own or inside the game. The CSS itself is put in by the pages that draw a
// chat box: src/onfoot/embed.ts and ProximityChat.tsx.
//
// "Clear glass" (Settings > Graphics; on each walking page's own pause sheet too) is one choice, on unless switched off, kept
// on this device under a key of its own. Off puts `no-glass` on <html> and every chat box is a solid dark box. It is also the
// only way an iPhone player can ask for that: Safari never tells a web page about "Reduce Transparency".
// (A key of its own, not a field of the game's saved settings: a walking page opened by itself can then keep the choice
// without leaving a half-made settings save behind, which the game would take for an old player's and skip its first-run
// graphics check. Like the phone's own "Reduce Transparency" it is this device's, and stays out of the cloud save.)
const KEY = 'tsu.clearGlass';
/** sent on window when the switch moves, wherever it was moved (Settings, a walking page's pause sheet) */
export const GLASS_EVENT = 'tsu-clear-glass';

/** the saved choice */
export const clearGlass = () => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } };
/** put the choice on the page */
export function applyGlass(on: boolean) { document.documentElement.classList.toggle('no-glass', !on); }
/** the switch: on the page now, kept on this device, and told to whoever shows it */
export function setClearGlass(on: boolean) {
  applyGlass(on);
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* the choice holds for this visit */ }
  dispatchEvent(new CustomEvent<boolean>(GLASS_EVENT, { detail: on }));
}

/** on foot: `dim` at night and indoors, where less light behind the glass lets more of the game through. Called every frame,
 *  written when it changes; the walking page takes it off when it closes (the drive is always day) */
export function glassLight(dim: boolean) {
  const d = document.documentElement.dataset;
  if (dim === (d.light === 'dim')) return;
  if (dim) d.light = 'dim'; else delete d.light;
}

const sides = { l: 0, r: 0, w: -1, h: -1 };
/** a notched phone's insets at the screen's two sides, px (the walking pages' --safe-l and --safe-r), read again only when the
 *  window's size changes: the speech bubbles keep inside them */
export function sideInsets(): Readonly<{ l: number; r: number }> {
  if (sides.w !== innerWidth || sides.h !== innerHeight) {
    const cs = getComputedStyle(document.documentElement), px = (v: string) => parseFloat(cs.getPropertyValue(v)) || 0;
    sides.w = innerWidth; sides.h = innerHeight; sides.l = px('--safe-l'); sides.r = px('--safe-r');
  }
  return sides;
}
/** a bubble's own numbers (chatGlass.css .cg-bubble), px: how far apart two stacked ones sit, so the tail of the upper one hangs
 *  free between them; and how far its tail's middle keeps from either end, so it always hangs from the straight edge (half the
 *  26 px tail and the 21 px corner) */
export const BUBBLE_GAP = 14, BUBBLE_TAIL = 34;
