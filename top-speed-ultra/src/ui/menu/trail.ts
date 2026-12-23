// The way back through the menu: the pages that lead to the open one, nearest last (null is the Race page, or the pause
// card on a paused drive). Back, Done, Escape and the phone's own Back all step along it; a tap on a tab clears it.
import { useEffect, useRef } from 'react';

export interface Stop<P> { page: P; y: number }        // y: how far that page was scrolled
/** the trail once `to` opens from `from`: shorter if `to` is already on it, else one longer; the front page has none */
export function stepTo<P>(trail: Stop<P>[], from: P, y: number, to: P): Stop<P>[] {
  if (to === null || to === from) return to === null ? [] : trail;
  const i = trail.map((s) => s.page).lastIndexOf(to);
  return i >= 0 ? trail.slice(0, i) : [...trail, { page: from, y }];
}

// The phone's Back button or edge swipe. While a page is open over a tab, one entry of our own sits on top of the browser's
// history, with the page we started from marked under it: going back lands on that mark, which is the only thing read as
// Back (a link to a # on the page, a reload and Forward are not). With nothing open the press is passed on, so it leaves as
// it always did and nobody is held here. Nothing is ever taken off the history by us, the address never changes, and where
// history can't be written (some embedded viewers) the menu works as before.
const mark = () => (history.state as { ocuMenu?: number } | null)?.ocuMenu;
function arm() {
  try {
    if (mark() === 1) return;
    history.replaceState({ ...(history.state as object | null), ocuMenu: 0 }, '');
    history.pushState({ ...(history.state as object | null), ocuMenu: 1 }, '');
  } catch { /* no history here */ }
}
export function usePhoneBack(open: boolean, back: () => void) {
  const now = useRef({ open, back });
  now.current = { open, back };
  useEffect(() => { if (open) arm(); }, [open]);
  useEffect(() => {
    let timer = 0;
    const pop = () => {
      if (mark() !== 0) return;
      if (!now.current.open) { history.back(); return; }
      now.current.back();
      timer = window.setTimeout(() => { if (now.current.open) arm(); }, 60);      // still a page deep: ready for the next press
    };
    addEventListener('popstate', pop);
    return () => { removeEventListener('popstate', pop); clearTimeout(timer); };
  }, []);
}
