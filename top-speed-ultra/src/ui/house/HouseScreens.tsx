// The house's slice 3 screens in one panel: Crates (Mara's Box, the bench, the porch, the mailbox), the Card book and
// Mara's Counter, with the dialogs they open (the odds sheet, a card, an opening). Presentational: everything comes
// from one HouseAdapter (types.ts), and every change goes back through its four actions.
// Not wired into the game yet (slice 3 integration comes after the core and the venue are reviewed); the preview page
// (preview/, vite.house.config.ts) renders it with fixture data.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { CrateKind, CounterOfferView, HeldCrateView, HouseAdapter, HouseTab, Look } from './types';
import { CARD, COLLECTIONS, levelName, progressOf } from './catalog';
import { CrateArea } from './CrateArea';
import { CardBook, CardDetail, bookStats } from './CardBook';
import { Counter } from './Counter';
import { OddsSheet, type OddsTab } from './OddsSheet';
import { Opening, type OpeningData } from './Opening';
import { Tabs, TabPanel, useIdBase } from './Dialog';
import { cash as fmtCash, num } from './format';
import './house.css';

export interface HouseInitial {
  tab?: HouseTab;
  collection?: string;
  odds?: { crate: CrateKind; uid?: number; tab?: OddsTab };
  card?: string;
  /** open this crate (a ready uid) or a Mara's Box as the screens appear */
  open?: number | 'mara';
  /** with `open`: the card the opening starts on */
  step?: number;
  scrollTo?: 'mailbox' | 'porch';
}
export interface HouseScreensProps {
  adapter: HouseAdapter;
  /** the look the rest of the UI is in: App.tsx's retroOn(settings) ? 'retro' : 'ultra' */
  look: Look;
  onClose: () => void;
  /** the game's reduced-motion setting; by default the device's prefers-reduced-motion */
  reducedMotion?: boolean;
  initial?: HouseInitial;
}

type Dlg = null
  | { kind: 'odds'; crate: CrateKind; held?: HeldCrateView; tab?: OddsTab; back?: Dlg }
  | { kind: 'card'; id: string; msg?: string }
  | { kind: 'open'; data: OpeningData; step?: number };

const TITLES: Record<HouseTab, string> = { crates: 'Crates', book: 'Card book', counter: 'Mara\'s Counter' };
const deviceReduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function HouseScreens({ adapter, look, onClose, reducedMotion, initial = {} }: HouseScreensProps) {
  const [view, setView] = useState(() => adapter.view());
  const [tab, setTab] = useState<HouseTab>(initial.tab ?? 'crates');
  const [collection, setCollection] = useState(initial.collection ?? COLLECTIONS[0].id);
  const [dlg, setDlg] = useState<Dlg>(() => (initial.odds ? { kind: 'odds', ...initial.odds, held: findHeld(adapter, initial.odds.uid) } : initial.card ? { kind: 'card', id: initial.card } : null));
  const [msg, setMsg] = useState('');
  const [reduced, setReduced] = useState(() => reducedMotion ?? deviceReduced());
  const idBase = useIdBase();
  const title = useRef<HTMLHeadingElement>(null);
  const refresh = useCallback(() => setView(adapter.view()), [adapter]);

  useEffect(() => adapter.subscribe(refresh), [adapter, refresh]);
  // timers are whole minutes: a refresh every 30 s keeps them true without ticking
  useEffect(() => { const t = setInterval(refresh, 30000); return () => clearInterval(t); }, [refresh]);
  useEffect(() => {
    if (reducedMotion != null) { setReduced(reducedMotion); return; }
    if (typeof matchMedia !== 'function') return;
    const q = matchMedia('(prefers-reduced-motion: reduce)'), f = () => setReduced(q.matches);
    q.addEventListener('change', f);
    return () => q.removeEventListener('change', f);
  }, [reducedMotion]);
  // deep links for the preview and the tests: open a crate, or scroll to the mailbox
  useEffect(() => {
    if (initial.open === 'mara') openMara(initial.step);
    else if (typeof initial.open === 'number') { const c = findHeld(adapter, initial.open); if (c) openCrate(c, initial.step); }
    if (initial.scrollTo) requestAnimationFrame(() => document.getElementById(`h-${initial.scrollTo}`)?.scrollIntoView({ block: 'start' }));
  }, []);

  const say = (t: string) => { setMsg(''); requestAnimationFrame(() => setMsg(t)); };
  function openCrate(c: HeldCrateView, step?: number) {
    const before = adapter.view().cards;
    const draws = adapter.open(c.uid);
    if (!draws) { say('That crate isn\'t ready yet.'); return; }
    setDlg({ kind: 'open', data: { crate: c.crate, draws, before, earnedAt: c.earnedAt }, step });
    refresh();
  }
  function openMara(step?: number) {
    const before = adapter.view().cards;
    const draws = adapter.openMaraBox();
    if (!draws) { say('No box is waiting.'); return; }
    setDlg({ kind: 'open', data: { crate: 'mara', draws, before }, step });
    refresh();
  }
  const levelUp = (id: string) => {
    const ok = adapter.levelUp(id);
    const v = adapter.view(), p = progressOf(CARD[id], v.cards[id]);
    setView(v);
    setDlg({ kind: 'card', id, msg: ok ? `${CARD[id].name} is level ${p.lvl} now.` : 'Not yet: it needs the copies and the cash.' });
  };
  const buy = (o: CounterOfferView) => {
    const ok = adapter.buyOffer(o.id);
    refresh();
    say(ok ? `${o.copies} ${o.copies === 1 ? 'copy' : 'copies'} of ${CARD[o.card].name} from Mara's Counter, for ${fmtCash(o.cash)}.` : 'Mara couldn\'t sell that one.');
  };

  const stats = bookStats(view);
  const toTitle = () => title.current;
  return (
    <div className="overlay center house-ov" data-house-look={look}>
      <div className="panel house" data-tab={tab}>
        <header className="house-head">
          <p className="eyebrow">The Orangewood Studio · house level {view.hl}, {levelName(view.hl)}</p>
          <h2 ref={title} tabIndex={-1}>{TITLES[tab]}</h2>
          <p className="house-line"><span>Style <b>{num(stats.style)}</b></span><span><b>{fmtCash(view.cash)}</b></span><span>{stats.found} of 80 cards</span></p>
        </header>
        <p className="h-toast" role="status" aria-live="polite">{msg}</p>
        <TabPanel idBase={idBase} id={tab} className="house-body">
          {tab === 'crates' && <CrateArea view={view} act={{
            odds: (crate, held) => setDlg({ kind: 'odds', crate, held }),
            open: (c) => openCrate(c),
            openMara: () => openMara(),
          }} />}
          {tab === 'book' && <CardBook view={view} collection={collection} onCollection={setCollection} onCard={(id) => setDlg({ kind: 'card', id })} />}
          {tab === 'counter' && <Counter view={view} onBuy={buy} onCard={(id) => setDlg({ kind: 'card', id })} />}
        </TabPanel>
        <div className="row house-foot">
          <Tabs idBase={idBase} label="The house" value={tab} onChange={(t) => { setTab(t); setMsg(''); }} className="house-tabs"
            tabs={[
              { id: 'crates', label: <><TabIco k="crates" /><span>Crates</span></> },
              { id: 'book', label: <><TabIco k="book" /><span>Card book</span></> },
              { id: 'counter', label: <><TabIco k="counter" /><span>Counter</span></> },
            ]} />
          <button type="button" className="btn house-done" onClick={onClose}>Done</button>
        </div>
      </div>

      {dlg?.kind === 'odds' && <OddsSheet crate={dlg.crate} held={dlg.held} view={view} tab={dlg.tab} onClose={() => setDlg(dlg.back ?? null)} />}
      {dlg?.kind === 'card' && <CardDetail id={dlg.id} view={view} msg={dlg.msg} onClose={() => setDlg(null)} onLevelUp={levelUp} />}
      {dlg?.kind === 'open' && <Opening data={dlg.data} step={dlg.step} reducedMotion={reduced} onClose={() => setDlg(null)}
        onOdds={() => setDlg({ kind: 'odds', crate: dlg.data.crate, back: dlg })} />}
      {dlg === null && <FocusBack to={toTitle} />}
    </div>
  );
}

/** after a dialog whose opener is gone (an opened crate), focus lands on the panel's title */
function FocusBack({ to }: { to: () => HTMLElement | null }) {
  useEffect(() => { if (!document.activeElement || document.activeElement === document.body) to()?.focus({ preventScroll: true }); }, []);
  return null;
}

function findHeld(adapter: HouseAdapter, uid?: number): HeldCrateView | undefined {
  if (uid == null) return undefined;
  const c = adapter.view().crates;
  return [...c.slots, ...c.porch, ...c.mailbox].find((x) => x.uid === uid);
}

function TabIco({ k }: { k: HouseTab }) {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  return (
    <svg className="h-tabico" viewBox="0 0 24 24" aria-hidden="true">
      {k === 'crates' && <><path {...p} d="M3 8h18v12H3z" /><path {...p} d="M2 4h20v4H2zM10 12h4" /></>}
      {k === 'book' && <><path {...p} d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z" /><path {...p} d="M4 21V5M8 7h7" /></>}
      {k === 'counter' && <><path {...p} d="M3 10h18v10H3zM2 6l2-3h16l2 3v4H2z" /><path {...p} d="M9 20v-5h6v5" /></>}
    </svg>
  );
}
