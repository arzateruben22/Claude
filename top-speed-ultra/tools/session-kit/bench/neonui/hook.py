import re
p='src/ui/App.tsx'; s=open(p).read()
def r(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:90]); s=s.replace(a,b)
r("import { SHOW_COMING_SOON, IOS_APP } from '../platform';","import { SHOW_COMING_SOON, IOS_APP } from '../platform';\nimport { TabBar, useMenuCover } from './menu/Shell';\nimport { StreetHero, CarFigures, RoadRings } from './menu/Home';\nimport { MorePage } from './menu/More';\nimport { DriverRows } from './menu/Driver';\nimport { NxIco } from './menu/icons';\nimport { isRoot, parentOf, tabOf, TAB_PANEL, type MenuTab } from './menu/nav';\nimport { TAB_WORD, FREE_LINE } from './menu/words';")
i=s.index("  useEffect(() => { game.current?.setCovered(screen"); j=s.index("\n",i)
line=s[i:j]; print(line[-120:])
s=s[:i]+"  const [storeTab, setStoreTab] = useState<MenuTab>('rewards');      // the Store page counts as the tab it was opened from"+s[j:]
r("const theme: 'light' | 'dark' = settings.theme === 'auto' ? (prefersLight ? 'light' : 'dark') : settings.theme;","const theme = 'dark' as const;   // (2026-12-22: the neon menu is one dark look; the saved theme is kept, unused)")
r("""      </button>
      <div className="mp-hero">""","""      </button>
      <StreetHero game={game.current} car={car} paints={settings.paints} />
      <div className="mp-hero">
        <p className="nx-eyebrow">Your car</p>""")
r("""<p className="mp-brief" id="run-brief">""","""<CarFigures car={car} />
        <p className="mp-brief" id="run-brief">""")
r("""{t === 'free' ? `Best drift ${dbest > 0 ? dbest.toLocaleString('en-US') : '—'}` : 'Escape the cops'}""","""{t === 'free' ? FREE_LINE : 'Escape the cops'}""")
r("""onOpen={() => setPanel('goals')} /> : null)}</div>""","""onOpen={() => setPanel('goals')} /> : null)}{game.current && <RoadRings game={game.current} />}</div>""")
r("""<Ico name="home" />Lifestyle</button>""","""<Ico name="home" />Homes</button>""")
r("""className="store-open" aria-label="Store" onClick={() => { setMoreOpen(false); setPanel('store'); }}""","""className="store-open" aria-label="Store" onClick={() => { setMoreOpen(false); setStoreTab('more'); setPanel('store'); }}""")
r("""<div className="overlay menu themed" data-panel={panel ?? 'home'}>""","""<div className="overlay menu themed nx" id="nx" data-panel={panel ?? 'home'} data-scrolled={scrolled ? 1 : 0}>""")
# header
a=s.index("            <nav className=\"dock\" aria-label=\"Main menu\">"); b=s.index("              <button type=\"button\" className=\"mp-ic\" aria-label=\"Settings\"",a)
s=s[:a]+"            <div className=\"nx-top\">\n"+s[b:]
r("onClick={() => (panel === 'settings' ? setPanel(null) : setPanel('settings'))}><Gear /></button>\n              <i className=\"mp-sep mp-sep-who\" aria-hidden=\"true\" />","onClick={() => (panel === 'settings' ? setPanel(null) : setPanel('settings'))}><NxIco name=\"sliders\" /></button>")
r("""              </button>
            </nav>
          </header>""","""              </button>
            </div>
          </header>""")
r("""            {(panel === 'garage' || panel === 'board') && <span className="mp-title" aria-hidden="true">{panel === 'garage' ? 'Garage' : 'Bests'}</span>}
""","")
r("""<div className="sheet-scroll" ref={sheetScroll}>""","""<div className="sheet-scroll" ref={sheetScroll} onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 8)}>""")
r("""{panel !== 'settings' && <button type="button" className="back" onClick={closeSheet}><Chevron left />{wardrobeRoute ? 'Back' : 'Menu'}</button>}""","""{panel !== 'settings' && (wardrobeRoute || !isRoot(panel)) && <button type="button" className="back" aria-label={wardrobeRoute ? 'Back' : `Back to ${TAB_WORD[tabOf(panel)]}`} onClick={backUp}><Chevron left />{wardrobeRoute ? 'Back' : TAB_WORD[tabOf(panel)]}</button>}""")
a=s.index("""          <nav className="mp-tabs" aria-label="Tabs">"""); b=s.index("          </nav>\n",a)+len("          </nav>\n")
s=s[:a]+s[b:]
r("""onClose={() => setPanel(null)} />}
      {/* the World Map fills""","""onClose={() => setPanel(inMenu && storeTab === 'more' ? 'more' : null)} />}
      {inMenu && !loadingOn && panel !== 'settings' && panel !== 'map' && panel !== 'homes' && <TabBar panel={panel} tab={panel === 'store' ? storeTab : undefined} onTab={openTab} fresh={unreadN > 0} />}
      {/* the World Map fills""")
r("""{panel === 'store' && game.current && <Store game""","""{panel === 'store' && game.current && <Store key={storeTab} game""")
# state & helpers
r("  // the top bar's overflow: every screen that is not on the front page\n","""  // the five tabs (menu/Shell.tsx) and Back, which goes to the tab a page belongs to (menu/nav.ts)
  const openTab = (t: MenuTab) => {
    if (t === tabOf(panel) && panel === TAB_PANEL[t] && (t !== 'rewards' || storeTab === 'rewards')) { sheetScroll.current?.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' }); return; }
    if (t === 'rewards') { openRewards(); setStoreTab('rewards'); }
    setScrolled(false); setExitRoadState(null); roadNow.current = null; setPanel(TAB_PANEL[t] as Panel);
  };
  const backUp = () => { if (wardrobeRoute || (panel === 'start' && exitRoad)) closeSheet(); else { setScrolled(false); setPanel(parentOf(panel) as Panel); } };
  // the top bar's overflow: every screen that is not on the front page
""")
open(p,'w').write(s)
