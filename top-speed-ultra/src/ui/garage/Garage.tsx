// The Garage (owner, 2026-12-27: "the ultra cars should be in rotation with the rest and also the color collections should
// be there as well too with the rest but have a logo attached signifying rare, epic, etc"). Every car, every body and every colour is one collector's card on one of four stocks, foiled
// when it is yours (Frame.tsx, badges.ts). Two views: the cars (CarCards.tsx) and what a car wears (Paint.tsx). The decided
// design, with its mock-ups: control/garage-2026-12-27/design/direction.md.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Game } from '../../game/Game';
import { carById, type CarDef } from '../../game/cars';
import { CAR_MILES } from '../../game/progress';
import type { Settings } from '../../game/settings';
import { playableCharacter } from '../../game/castPack';
import { SKINS } from '../../game/drivers';
import { onUltra } from '../../ultra/bridge';
import { canStudy } from '../../ultra/atelier';
import { rememberReward, returnToRewards } from '../../ultra/returnRoute';
import type { Rank } from '../../ultra/Rarity';
import { Seg } from '../controls';
import { PORTRAITS } from '../CastPicker';
import { Ico } from '../Icons';
import { CarCards, entriesOf } from './CarCards';
import { PaintPage } from './Paint';
import { Badge, Frame, still } from './Frame';
import { BADGE_LINES, RANKS, rankName } from './badges';
import { GxIco } from './icons';
import { land, landing } from './landing';
import './garage.css';

// (Escape is the menu's key for "back out of this page", heard before any page hears it: while the guide is open it closes the guide)
let shut: (() => void) | null = null;
addEventListener('keydown', (e) => { if (e.key === 'Escape' && shut) { e.stopImmediatePropagation(); shut(); } }, true);

/** "What the badges mean": the four stocks, yours and not yet, with the rule each goes by */
function BadgeGuide({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!, from = document.activeElement as HTMLElement | null, page = el.closest('.overlay'), at = page?.scrollTop ?? 0;
    el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'start' });   // (from Pause the whole panel scrolls: its top, then back)
    return () => { page?.scrollTo(0, at); from?.focus({ preventScroll: true }); };
  }, []);
  useEffect(() => { shut = onClose; return () => { shut = null; }; });
  return <div id="gx-guide" ref={ref} tabIndex={-1} role="dialog" aria-label="What the badges mean">
    <div className="gx-guide-head"><h3>What the badges mean</h3><button type="button" className="gx-btn" onClick={onClose}>Done</button></div>
    <p className="gx-guide-keys"><span>Yours: foiled</span><span>Not yet: engraved</span></p>
    {RANKS.map((r) => <div key={r} className="gx-rank">
      {[true, false].map((yours) => <div key={+yours} aria-hidden="true" className={`gx-card r-${r}${yours ? '' : ' blind'}`}><Frame rank={r} yours={yours}><span /></Frame></div>)}
      <p className={`r-${r}`}><b>{rankName(r)}</b> {BADGE_LINES[r]}</p>
    </div>)}
  </div>;
}

interface Mini { rank: Rank | null; name: string; state: string }
/** the page's name, or once the card's own name has scrolled away, the card's: badge, name and whose it is */
function Head({ mini, passed, owner, test, back, children }: { mini: Mini | null; passed: boolean; owner: boolean; test: boolean; back?: () => void; children?: ReactNode }) {
  return <div id="gx-head" data-passed={passed && mini ? 1 : 0}>
    {back && <button type="button" className="garage-back" onClick={back}><GxIco name="chev" size={18} />Back</button>}
    <div className="gx-title"><h2>Garage{owner && <span className="chip"><span>Owner mode</span>{test && <><i> · </i><span>your copy</span></>}</span>}</h2></div>
    {mini && <div className="gx-mini-head" aria-hidden="true">{mini.rank && <Badge rank={mini.rank} />}<p><b>{mini.name}</b><span>{mini.state}</span></p></div>}
    {children}
  </div>;
}

// a phone on its side: the two views' switch goes up into the header, so that the whole car and its Drive are in view on arrival
const FLAT = '(min-width: 600px) and (max-height: 500px)';
function useFlat() {
  const [flat, setFlat] = useState(() => matchMedia(FLAT).matches);
  useEffect(() => { const m = matchMedia(FLAT), see = () => setFlat(m.matches); m.addEventListener('change', see); return () => m.removeEventListener('change', see); }, []);
  return flat;
}

/** how much larger than drawn the device shows text (a phone's or a browser's own text size), measured on a line of it; and the line */
function useTextScale() {
  const [k, setK] = useState(1), ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const e = ref.current!, see = () => setK(Math.round(parseFloat(getComputedStyle(e).fontSize) / 2) / 10);
    see(); const o = new ResizeObserver(see); o.observe(e); return () => o.disconnect();
  }, []);
  // (for the header and the tab bar too, which stand outside the page)
  useLayoutEffect(() => { const s = document.documentElement.style; s.setProperty('--text', String(k)); return () => { s.removeProperty('--text'); }; }, [k]);
  return [k, <span key="text-probe" ref={ref} className="gx-probe" aria-hidden="true">M</span>] as const;
}

export function GaragePanel({ game, cars, settings, update, testBuild, onClose, onPick, onCharacter, onStore, onGoals }: {
  game: Game; cars: CarDef[]; settings: Settings; update: (p: Partial<Settings>) => void; testBuild: boolean; onClose: () => void; onPick: () => void; onCharacter: () => void; onStore: () => void; onGoals: () => void }) {
  // another page said which card or colour (landing.ts); by itself the Garage opens on the car you drive
  const [asked, setAsked] = useState(landing);
  useEffect(() => land(null), []);
  const [tab, setTab] = useState<'cars' | 'style'>(asked && 'color' in asked ? 'style' : 'cars');
  const [, bump] = useState(0), again = () => bump((n) => n + 1);
  const [msg, setMsgNow] = useState({ text: '', bad: false }), setMsg = (text: string, bad = false) => setMsgNow({ text, bad }), [guide, setGuide] = useState(false);
  const book = game.profile, pr = game.progress, owner = game.ownerMode;
  useEffect(() => onUltra(again), []);
  // a car that just opened glows while the garage shows it; leaving the garage settles it
  useEffect(() => () => { for (const id of Object.keys(CAR_MILES).concat('oc-hyper')) pr.clearGlow(id); }, [pr]);
  const entries = entriesOf(game, cars, canStudy(owner));
  const [at, setAt] = useState(() => (asked && 'card' in asked ? asked.card : (entries.find((e) => e.driving) ?? entries[0]).id));
  const here = entries.find((e) => e.id === at) ?? entries[0];
  const [paintCar, setPaintCar] = useState(() => (asked && 'color' in asked && asked.car) || game.carId), car = carById(paintCar);
  const [mini, setMini] = useState<Mini | null>(null);
  const picked = () => { again(); onPick(); };
  const showTab = (t: 'cars' | 'style') => {
    // (the Paint page is for the car in the middle when it is yours, else for the one you drive)
    if (t === 'style') setPaintCar(here.yours && !here.body && !here.study ? here.car.id : game.carId);
    else setAt(entries.some((e) => e.driving && e.car.id === paintCar) ? entries.find((e) => e.driving)!.id : paintCar);
    setAsked(null); setMsg(''); setMini(null); setGuide(false); setTab(t);
  };
  // away to Rewards or the Store and back again: to this very card or colour
  const reward = (item: string) => { land(tab === 'style' && item ? { color: item, car: paintCar } : { card: at }); rememberReward({ tab: 'Cases', item, from: 0, scroll: 0, to: 'Garage' }); returnToRewards(); onStore(); };

  // the header: in the menu it is in the top bar, over a paused drive it is the panel's own
  const root = useRef<HTMLDivElement>(null), [bar, setBar] = useState<Element | null | undefined>(undefined), [passed, setPassed] = useState(false);
  useLayoutEffect(() => setBar(root.current?.closest('#nx')?.querySelector('.mp-bar') ?? null), []);
  useEffect(() => {
    const name = root.current?.querySelector('.gx-card.centred .carhead b'); setPassed(false);
    if (!name) return;
    const io = new IntersectionObserver(([e]) => setPassed(!e.isIntersecting && e.boundingClientRect.top < 80), { rootMargin: '-64px 0px 0px 0px' });
    io.observe(name);
    return () => io.disconnect();
  }, [at, tab]);
  // (from Pause the whole panel scrolls; a colour another page asked for has just been brought into view in the tray: Paint.tsx)
  useEffect(() => { if (!(asked && 'color' in asked)) (root.current?.closest('.sheet-scroll') ?? root.current?.closest('.overlay'))?.scrollTo({ top: 0, behavior: 'auto' }); }, [tab]);
  const [scale, probe] = useTextScale(), big = scale >= 1.3, flat = useFlat() && !big, seg = <Seg label="Garage" value={tab} options={['cars', 'style']} labels={(t) => ({ cars: 'Cars', style: 'Paint & Wheels' })[t]} onChange={showTab} />;
  const head = <Head mini={tab === 'cars' ? { rank: here.rank, name: here.name, state: here.state } : mini} passed={passed} owner={owner} test={testBuild} back={bar ? undefined : onClose}>{flat && seg}</Head>;
  const ch = playableCharacter(settings);
  return <div id="gx" ref={root} data-flat={flat ? 1 : undefined} data-big={big ? 1 : undefined} {...still(guide)}>
    {probe}
    {bar ? createPortal(head, bar) : bar === null && head}
    {!flat && seg}
    {/* (what was done is on the card itself: said for a screen reader; what went wrong is shown, over the page, and moves nothing) */}
    <div className="gx-msg" data-bad={msg.bad ? 1 : 0}><p className="good" role="status">{msg.text}</p></div>
    {guide && root.current && createPortal(<BadgeGuide onClose={() => setGuide(false)} />, root.current.closest('.sheet-main') ?? root.current.closest('.panel')!)}
    {tab === 'cars' ? <CarCards game={game} entries={entries} start={at} settings={settings} update={(p) => { update(p); again(); }} onShown={setAt} onPick={picked} onMsg={setMsg} onReward={reward} onBadge={() => setGuide(true)} onStore={() => { land({ card: at }); onStore(); }}
      onPaint={(id) => { setPaintCar(id); setAsked(null); setMsg(''); setMini(null); setTab('style'); }} />
      : <PaintPage key={paintCar} game={game} car={car} settings={settings} update={update} first={asked && 'color' in asked ? asked.color : undefined} onPick={picked} onMsg={setMsg} onReward={reward} onBadge={() => setGuide(true)}
        onStage={(c, worn) => setMini({ rank: c.rank, name: c.name, state: worn ? 'On your car' : 'Trying it on' })}
        onStore={(color) => { land({ color, car: paintCar }); onStore(); }} onGoals={(color) => { land({ color, car: paintCar }); onGoals(); }} />}
    {/* (cast, 2026-11-11) who drives: the character picker from the garage too */}
    <button type="button" className="gcell garage-cast" onClick={onCharacter} aria-label={`Character: ${ch ? ch.name : 'none chosen'}. Choose a character`}>
      <span className="gc-face" aria-hidden="true">{ch ? <img src={PORTRAITS[ch.id]} alt="" /> : <span className="swatch" style={{ background: '#' + SKINS[Math.max(0, Math.min(SKINS.length - 1, settings.skin))].toString(16).padStart(6, '0') }}><Ico name="driver" /></span>}</span>
      <span className="gc-text"><small>Character</small><b>{ch ? ch.name : 'Choose a character'}</b></span>
      <GxIco name="chev" size={20} />
    </button>
    <p className="fine garage-foot" data-garage-cash>{Math.floor(book.p.credits).toLocaleString()} cash for looks · {pr.s.miles.toFixed(1)} active miles for cars</p>
  </div>;
}
