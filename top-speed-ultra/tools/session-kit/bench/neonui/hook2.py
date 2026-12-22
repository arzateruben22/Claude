p='src/ui/App.tsx'; s=open(p).read()
def r(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:90]); s=s.replace(a,b)
r("| 'homes' | 'goals';","| 'homes' | 'goals' | 'more';")
r("      case 'cast': return { cls: 'wide cast', body: <CastPicker settings={settings} update={update} preview={wardrobeFrom?.item} onClose={closeSheet} /> };",
"""      case 'cast': return { cls: 'wide cast', body: <><CastPicker settings={settings} update={update} preview={wardrobeFrom?.item} onClose={closeSheet} />
        {screen === 'menu' && !wardrobeFrom && game.current && <DriverRows game={game.current} onProfile={() => setPanel('profile')} onGoals={() => setPanel('goals')} onBoard={openBoard} onShowcase={() => setPanel('showcase')} />}</> };
      case 'more': return { cls: 'nx-more', body: <MorePage items={moreItems} onSettings={() => setPanel('settings')} /> };""")
r("useState<MenuTab>('rewards');      // the Store page counts as the tab it was opened from","useState<MenuTab>('rewards'), [storeSeq, setStoreSeq] = useState(0);      // the Store page counts as the tab it was opened from\n  useEffect(() => { if (panel !== 'store') setStoreTab('rewards'); }, [panel]);\n  const [scrolled, setScrolled] = useState(false);                    // a menu page has moved under the top bar")
r("(t !== 'rewards' || storeTab === 'rewards')","t !== 'rewards'")
r("{ openRewards(); setStoreTab('rewards'); }","{ openRewards(); setStoreTab('rewards'); setStoreSeq((n) => n + 1); }")
r("<Store key={storeTab} game","<Store key={storeSeq} game")
r("import { returnToRewards } from '../ultra/returnRoute';","import { returnToRewards, openRewards } from '../ultra/returnRoute';")
r("  useEffect(() => { if (inMenu) game.current?.dressMenuCar(); }, [inMenu]);","  // the menu has its own picture, so the live freeway behind it isn't drawn (not while the graphics check measures it)\n  useMenuCover(game, screen === 'menu' && !error && !loadingOn && !bench && !benchBoot);\n  useEffect(() => { if (inMenu) game.current?.dressMenuCar(); }, [inMenu]);")
open(p,'w').write(s)
p='src/ultra/returnRoute.ts'; s=open(p).read()
s=s.rstrip()+"""
// The Rewards tab (src/ui/menu/Shell.tsx): the next Store that opens shows Rewards.
export function openRewards(){
  pending={tab:'Tonight',item:'',scroll:0,from:0};ready=true;
}
"""
open(p,'w').write(s)
p='src/main.tsx'; s=open(p).read(); print(s[-900:])
