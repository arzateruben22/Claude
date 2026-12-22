// Where each menu page lives (owner-refs/briefs/menu-system-2026-12-21.md section 2): five tabs, and every other page under
// one of them, so the bar always shows where you are and Back always says where it goes.
export type MenuTab = 'race' | 'garage' | 'driver' | 'rewards' | 'more';
const UNDER: Record<string, MenuTab> = {
  start: 'race', activities: 'race', goals: 'race', board: 'race', nav: 'race',
  garage: 'garage', cast: 'driver', profile: 'more', store: 'rewards', more: 'more', map: 'more', homes: 'more', settings: 'more', feedback: 'more',
};
export const tabOf = (panel: string | null): MenuTab => (panel ? UNDER[panel] ?? 'more' : 'race');
/** the page each tab opens: the panel App.tsx shows (null: the Race page) */
export const TAB_PANEL: Record<MenuTab, string | null> = { race: null, garage: 'garage', driver: 'cast', rewards: 'store', more: 'more' };
/** a tab's own page: no Back button there */
export const isRoot = (panel: string | null) => !panel || panel === TAB_PANEL[tabOf(panel)];
/** where Back goes from a page: its tab's page */
export const parentOf = (panel: string | null) => TAB_PANEL[tabOf(panel)];
