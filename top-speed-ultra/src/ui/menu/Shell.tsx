// The menu's frame in look B: the five tabs on every menu page, and the top bar's settings and driver buttons. The pages
// themselves are App.tsx's panels, as before.
import { useEffect } from 'react';
import { GEMS_ON } from '../../platform';
import type { Game } from '../../game/Game';
import { NeonDefs, NxIco, type NxIcon } from './icons';
import { tabOf, type MenuTab } from './nav';
import { TAB_WORD } from './words';

const TABS: [MenuTab, NxIcon][] = [['race', 'race'], ['garage', 'garage'], ['driver', 'driver'], ['rewards', GEMS_ON ? 'gem' : 'store'], ['more', 'more']];
/** `tab`: the tab a page counts as when that isn't its usual one (the Store opened from Rewards). */
export function TabBar({ panel, tab = tabOf(panel), onTab, fresh = false }: { panel: string | null; tab?: MenuTab; onTab: (t: MenuTab) => void; fresh?: boolean }) {
  return <>
    <NeonDefs />
    <nav className="mp-tabs dock nx-t" aria-label="Main menu">
      {TABS.map(([t, icon]) => <button key={t} type="button" data-tab={t} aria-label={TAB_WORD[t]} aria-current={tab === t ? 'page' : undefined} onClick={() => onTab(t)}><NxIco name={icon} />{TAB_WORD[t]}{t === 'more' && fresh && <i className="nx-dot" aria-hidden="true" />}</button>)}
    </nav>
  </>;
}

/** The menu has its own ground, so the live freeway behind it isn't drawn (it stays built, and Game draws it once under the cover: Start is as quick as ever).
 *  `off`: the graphics check is measuring the live scene and needs it drawn. The game itself uncovers when a drive starts. */
export function useMenuCover(game: { current: Game | null }, on: boolean) {
  useEffect(() => {
    const g = game.current; if (!g) return;
    g.setCovered(on);
    return () => { if (on) g.setCovered(false); };
  }, [game, on]);
}
