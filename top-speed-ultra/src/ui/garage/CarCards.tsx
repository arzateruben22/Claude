// The Garage's cars (owner, 2026-12-27): a rail with every car's small card in one row, and under it the cards themselves, one
// centred, a swipe apart. The rail is the tab list, the cards its panels; a tap, a swipe or the arrow keys move both. The row
// goes by rarity, the rarest last (badges.ts byRank), and within a rank by speed, a body right after the car it is for: the OC
// Vespera stands beside the Tempesta. Every car keeps its own facts and its own Drive.
import { pounds } from '../units';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { Game, CarLook } from '../../game/Game';
import { figures, blurbFor, paintForEdition, carById, type CarDef } from '../../game/cars';
import { CAR_MILES } from '../../game/progress';
import type { Settings } from '../../game/settings';
import { DEFAULT_CHARACTER } from '../../game/settings';
import { packOffer, packCarOwned, packSwitch, packTestOffered } from '../../game/castPack';
import { GEMS_ON, IOS_APP, SAYS_TEST } from '../../platform';
import { CASE_WAYS } from '../../store/config';
import { isPackId } from '../../onfoot/cast';
import { iapPrice } from '../../store/iap';
import { CHAD_SKU } from '../../store/catalog';
import { HYPERCAR_WAYS } from '../../store/hypercar';
import { HALO, TEMPESTA } from '../../ultra/rules';
import { haloCar } from '../../ultra/haloDrive';
import type { Rank } from '../../ultra/Rarity';
import { ownsUltra } from '../../ultra/bridge';
import { HALO_BODY, bodyRow, type Body, type View } from '../../ultra/atelier';
import { DONOR, VESPERA } from '../../ultra/vespera';
import { reduced } from '../../ultra/pearl';
import type { Study } from '../../ultra/hoverStudy';
import { isMystery, MYSTERY_NAME } from '../../game/mystery';
import { MysteryCar, type Shape } from '../MysteryCar';
import { HypercarProgress, CarGate, TempestaGate } from '../progress';
import { RoadRings } from '../menu/Home';
import { CarPicture, CarView } from '../CarPicture';
import { BODY_RANK, byRank, carRank, rankName, wrapRank } from './badges';
import { Frame, useFoil } from './Frame';
import { FounderPlate, OnlyThisCar } from './Founder';
import { CHANGED, VesperaFacts, wearUltra } from './Vespera';
import { HaloFacts } from './Halo';
import { STUDIES, StudyFacts, StudyStage } from './Study';
import { wornLook } from './colors';
import { GxIco } from './icons';

/** one card: a car, a body for one (its car is what drives), or an owner's study */
export interface Entry { id: string; name: string; car: CarDef; mystery?: Shape; body?: Body; study?: Study; rank: Rank | null; yours: boolean; driving: boolean; state: string }
/** a car of ours that can't be had in this version: a black shape, "???" and Locked (owner, 2026-12-29: "have the OC halo and vespera be blacked out as well too") */
const shut = (car: CarDef, id: string, rank: Rank | null, of: Shape): Entry => ({ id, name: MYSTERY_NAME, car, rank, yours: false, driving: false, state: 'Locked', mystery: of });
export function entriesOf(game: Game, cars: CarDef[], studies: boolean): Entry[] {
  const v = game.profile.p.vehicles, on = game.bodyOn(game.carId), drives = game.carWaits ? 'For your next drive' : 'Driving it';
  return byRank(cars.flatMap((car): Entry[] => {
    const yours = game.ownerMode || v.includes(car.id), driving = game.carId === car.id && !on;
    const own: Entry = { id: car.id, name: car.name, car, rank: carRank(car, game.hypercarEdition === 'founder'), yours, driving, state: driving ? drives : yours ? 'In your garage' : 'Not yours yet' };
    if (isMystery(car, yours)) return [{ ...own, name: MYSTERY_NAME, state: 'Locked', rank: 'ultra', mystery: 'hyper' }];
    // (the OC Halo is listed after the car it drives as for this player, the place it has among the cards of its own rank)
    if (HALO.on && car.id === haloCar(v)) { const have = ownsUltra(HALO.item), on2 = on === HALO_BODY && game.carId === car.id;
      if (!have && !GEMS_ON) return [own, shut(car, HALO.item, wrapRank(HALO.item), 'halo')];
      return [own, { id: HALO.item, name: bodyRow(HALO_BODY)!.name, car, body: HALO_BODY, rank: wrapRank(HALO.item), yours: have, driving: on2, state: on2 ? drives : have ? 'In your garage' : 'Not yours yet' }]; }
    if (car.id !== DONOR) return [own];
    const have = ownsUltra(VESPERA);
    if (!have && !GEMS_ON) return [own, shut(car, VESPERA, BODY_RANK, 'vespera')];
    return [own, { id: VESPERA, name: 'OC Vespera', car, body: VESPERA, rank: BODY_RANK, yours: have, driving: game.carId === car.id && on === VESPERA,
      state: game.bodyOn(car.id) === VESPERA ? `On your ${car.name}` : have ? 'In your collection' : 'Not yours yet' }];
  })).sort((a, b) => Number(a.mystery === 'hyper') - Number(b.mystery === 'hyper'))      // (the mystery hypercar stands last of all)
    .concat(studies ? STUDIES.map((s) => ({ id: s.id, name: s.name, car: carById(game.carId), study: s.id, rank: null, yours: false, driving: false, state: 'Owner preview' })) : []);
}

// what a card needs from the Garage around it
export interface CardProps { game: Game; settings: Settings; update: (p: Partial<Settings>) => void; onPick: () => void; onMsg: (m: string, bad?: boolean) => void; onPaint: (car: string) => void; onReward: (item: string, tab?: 'Cases' | 'Projects') => void; onBadge: () => void; onStore: () => void }

const LEAD = (s: string) => { const i = s.indexOf(': '); return i < 0 ? ['', s] : [s.slice(0, i), s[i + 2].toUpperCase() + s.slice(i + 3)]; };

function Card({ e, shown, away, ...p }: CardProps & { e: Entry; shown: boolean; away: number }) {
  const { game, settings, update } = p, c = e.car, pr = game.progress, book = game.profile, owner = game.ownerMode;
  const fe = !!c.founder && !e.body && !e.study && game.hypercarEdition === 'founder', std = !!c.founder && !fe;
  const glow = !e.body && !e.study && pr.glowing(c.id), foiling = useFoil(e.id, e.yours, shown, glow);
  const [view, setView] = useState<View>('front');
  const f = figures(c), art = useRef<HTMLDivElement>(null);
  const look: CarLook = { car: c.id, paint: paintForEdition(c, settings.paints, game.hypercarEdition), look: wornLook(c.id, e.driving), own: true, ...(e.body ? { body: e.body } : {}) };
  const locked = !e.yours, owned = book.p.vehicles.includes(c.id), miles = (CAR_MILES as Record<string, number>)[c.id];
  // a pack's car (castPack.ts): locked until the pack's grant, or a test build's TEST switch
  const pack = c.pack && !e.study ? packOffer() : null, byTest = !!pack && owned && !packCarOwned();
  // the lights' sweep, played where it can be seen
  const wake = () => { art.current?.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' }); game.playReveal('wake'); };
  // a card drives what it shows: a car in its own body, or in the one over it: the Tempesta's Vespera, the OC Halo (over a paused drive: from the next one, Game.takeCar)
  const drive = () => {
    const go = () => {
      if (owner) game.chooseOwnerCar(c.id); else book.choose(c.id);
      const now = game.takeCar(); p.onMsg(now ? `${e.name} selected${owner ? ' (owner mode)' : ''}` : `${e.name}: from your next drive`); p.onPick();
      if (fe) game.playReveal('wake');   // (chosen: the Founder Edition's lights wake)
    };
    if (game.bodyOn(c.id) !== (e.body ?? '')) wearUltra('body', e.body ?? '', (ok) => (ok ? go() : p.onMsg(CHANGED, true)));
    else go();
  };
  const stats = <dl className="car-stats">{([[f.hp.toLocaleString(), 'hp'], [String(f.zeroSixty), '0–60 s'], [String(f.topMph), 'top mph'], [pounds(c.mass).toLocaleString(), 'lb']] as const).map(([v, l]) => <div key={l}><dd>{v}</dd><dt>{l}</dt></div>)}</dl>;
  const [lead, say] = LEAD(blurbFor(c, game.hypercarFrom));
  const what = e.study ? 'Owner preview' : e.body === HALO_BODY ? 'A car that floats' : e.body ? `A body for the ${c.name}` : fe ? 'Founder Edition'
    : std ? (game.hypercarFrom === 'earned' ? "Earned · Founders' Road" : game.hypercarFrom ? 'From the Store' : 'Free by driving') : pack ? (byTest ? SAYS_TEST ? 'Pack car · TEST' : 'Pack car · on loan' : 'Pack car') : lead;
  // how a locked car opens, said once: the miles line has its own lock (below), and a pack's car its price beside it
  const only = c.founder ? "Earn it free on Founders' Road" : GEMS_ON && c.id === TEMPESTA.car ? `After Hours Cases only: ${CASE_WAYS}` : '';
  const lock = locked && (only ? <p className="car-lock"><GxIco name="lock" size={17} /><span><em className="gx-said">Locked: </em>{only}</span></p>
    : <p className={'car-lock' + (pack ? '' : ' gx-said')}><GxIco name="lock" size={17} />{pack ? `${pack.name} · ${pack.age}+` : miles ? `Opens at ${miles} mi` : 'Locked'}</p>);
  const row = !(locked && only) && <div className="row gx-act">
    {e.yours ? (e.driving ? <em className="driving"><i><GxIco name="check" size={15} w={2.6} /></i>{game.carWaits ? 'For your next drive' : 'Driving it'}</em> : <button type="button" className="gx-btn fill drive-car" aria-label={`Drive the ${e.name}`} onClick={drive}>Drive</button>)
      : pack ? <em>Locked: comes with the {pack.name}{pack.onSale ? '' : ` (${pack.price}, ${pack.age}+) · coming soon`}</em>
      : <em className="gx-said">Locked: opens by miles driven</em>}   {/* (the lock on the miles line shows it) */}
    {e.yours && <button type="button" className="gx-btn" aria-label={`Paint & Wheels for the ${c.name}`} onClick={() => p.onPaint(c.id)}>Paint &amp; Wheels</button>}
  </div>;
  return <Frame rank={e.rank} yours={e.yours} foiling={foiling} beside={away > 0} onBadge={p.onBadge}>
    <div className="gx-art" ref={art}>
      <div className={shown && fe ? 'fe-stage' : 'car-stage'} aria-hidden={shown ? undefined : true}>
        {e.study ? shown && <StudyStage game={game} study={e.study} view={view} name={e.name} />
          : <CarView game={game} look={look} near={away} live={shown} reveal={fe} butterfly={e.body && bodyRow(e.body)!.door === 'swing' ? 'coach' : !!e.body || c.id === 'rossini-scarlatta'}
            label={fe ? 'The OC Hypercar Founder Edition on its reveal stage, turning on a turntable while its lights wake.' : `The ${e.name} on the garage's showroom stage.`} />}
        {shown && fe && <button type="button" className="gx-pill fe-replay" onClick={() => game.playReveal('reveal')}><span><GxIco name="replay" />Replay reveal</span></button>}
      </div>
      <div className="carhead" data-long={e.name.length > 9 || undefined}><b>{e.name}</b><span className={'chip' + (pack ? ' pack' : '') + (fe ? ' ink' : '')}>{what}</span></div>
    </div>
    <i className="gx-rule" aria-hidden="true" />
    <div className="car-info">
      {e.study ? <StudyFacts line={STUDIES.find((s) => s.id === e.study)!.line} view={view} onView={setView} />
        : typeof __HALO__ !== 'undefined' && __HALO__ && e.body === HALO_BODY ? <HaloFacts game={game} stats={stats} onDrive={drive} driving={e.driving} onReward={p.onReward} />
        : e.body ? <VesperaFacts game={game} stats={stats} onDrive={drive} driving={e.driving} onReward={p.onReward} onMsg={p.onMsg} look={(body) => ({ ...look, body: body ? VESPERA : undefined })} />
        : <>
          {fe && <FounderPlate />}
          {c.race && <p className="gx-tune">Unleashed, in Free Drive</p>}
          {stats}
          {lock}
          {row}
          {/* the pack's car: how it opens; on the owner's copy the same switch as the character picker's */}
          {pack && !owner && <div className="car-pack" data-pack-car={c.id}>
            {locked && <p className="fine">{pack.onSale ? `Chad and the ${e.name}, sold together: ${iapPrice(CHAD_SKU) ?? pack.price}, for players ${pack.age} and over.` : `Not on sale yet: nothing can be bought. It will come only with the ${pack.name}; never by miles or cash.`}</p>}
            {locked && pack.onSale && <button type="button" className="gx-btn fill wide" data-pack-store onClick={p.onStore}>See the {pack.name} in the Store</button>}
            {packTestOffered() && !packCarOwned() && <>
              <button type="button" className="gx-btn wide" id="garage-pack-test" onClick={() => { update(owned ? { packTest: false, ...(isPackId(settings.character) ? { character: DEFAULT_CHARACTER } : {}) } : { packTest: true }); p.onPick(); }}>{packSwitch(owned)}</button>
              <p className="fine">Your own copy only. This switch opens the pack's car and its two characters; it is not a purchase, nothing is charged, and it adds nothing to your store items.</p>
            </>}
          </div>}
          {/* the miles bar, the Tempesta's cases line, or Founders' Road (progress.tsx) */}
          <div className="car-slot" data-slot="unlock" data-car={c.id}>{locked && !only && !pack && miles && <GxIco name="lock" size={15} />}{!owner && !pack && (c.founder ? !owned && <><HypercarProgress game={game} /><RoadRings game={game} /></>
            : (!owned || glow) && (GEMS_ON && c.id === TEMPESTA.car ? <TempestaGate game={game} onOdds={() => p.onReward('')} /> : <CarGate game={game} id={c.id} />))}</div>
          {c.founder && !game.hypercarEdition && <p className="fine car-ways">{IOS_APP ? 'Free by driving, or in the Store.' : HYPERCAR_WAYS}</p>}
          {fe ? <OnlyThisCar top={f.topMph} flames={settings.founderFlames} onFlames={(on) => update({ founderFlames: on })} onWake={wake} />
            : <p className="gx-say">{what === lead ? say : blurbFor(c, game.hypercarFrom)}</p>}
        </>}
    </div>
  </Frame>;
}

/** the mystery car (game/mystery.ts): a black shape, "???" and Locked, and not a word about what it is or when */
function MysteryCard({ e, away, onBadge }: { e: Entry; away: number; onBadge: () => void }) {
  return <Frame rank={e.rank} yours={false} foiling={false} beside={away > 0} onBadge={onBadge}>
    <div className="gx-art"><div className="car-stage"><MysteryCar className="myst-stage" of={e.mystery} fire /></div>
      <div className="carhead"><b>{MYSTERY_NAME}</b><span className="chip">Locked</span></div></div>
    <i className="gx-rule" aria-hidden="true" />
    <div className="car-info"><dl className="car-stats">{['hp', '0–60 s', 'top mph', 'lb'].map((l) => <div key={l}><dd>?</dd><dt>{l}</dt></div>)}</dl>
      <p className="car-lock"><GxIco name="lock" size={17} />Locked</p></div>
  </Frame>;
}

export function CarCards({ entries, start, onShown, ...p }: CardProps & { entries: Entry[]; start: string; onShown: (id: string) => void }) {
  const track = useRef<HTMLDivElement>(null), rail = useRef<HTMLDivElement>(null), { game } = p, n = entries.length;
  const [at, setAt] = useState(() => Math.max(0, entries.findIndex((e) => e.id === start)));
  // the stage follows the centred card once it has settled (a fast swipe past three cars builds one stage)
  const [shown, setShown] = useState(at);
  useEffect(() => { const t = window.setTimeout(() => setShown(at), 380); return () => window.clearTimeout(t); }, [at]);
  const cur = entries[at];
  useEffect(() => onShown(cur.id), [cur.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  const cardEl = (i: number) => track.current?.children[i] as HTMLElement | undefined;
  // (owner, 2026-12-02: "when clicking the arrow fast between cars ... it tends to stutter / lag") the rail and the keys step from
  // the car last asked for, not from the middle of a scroll still on its way there; the scroll they start doesn't move `at`
  const target = useRef(at), steering = useRef(0), tries = useRef(0);
  // the light on the frames crosses them with the swipe, and rests with it
  const sheen = () => {
    const tr = track.current; if (!tr || reduced()) return;
    const mid = tr.scrollLeft + tr.clientWidth / 2;
    for (let i = 0; i < n; i++) { const el = cardEl(i), s = el?.querySelector<HTMLElement>('.gx-sheen'); if (el && s) { const d = (el.offsetLeft + el.offsetWidth / 2 - mid) / el.offsetWidth; if (Math.abs(d) < 1.3) s.style.transform = `translateX(${(210 - d * 420).toFixed(1)}px)`; } }
  };
  const go = (i: number, smooth = true) => {
    const k = Math.max(0, Math.min(n - 1, i)), el = cardEl(k), tr = track.current; if (!el || !tr) return;
    const glide = smooth && !reduced();
    tries.current = 0; target.current = k; steering.current = glide ? performance.now() + 700 : 0;
    tr.scrollTo({ left: el.offsetLeft - (tr.clientWidth - el.offsetWidth) / 2, behavior: glide ? 'smooth' : 'auto' });
    setAt(k); game.holdStills();
  };
  useLayoutEffect(() => { go(at, false); sheen(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const railTo = (i: number, behavior: ScrollBehavior) => { const r = rail.current, tab = r?.children[i] as HTMLElement | undefined; if (tab && r) r.scrollTo({ left: tab.offsetLeft - (r.clientWidth - tab.offsetWidth) / 2, behavior }); };
  // the phone was turned: the cards are another width, so the same scroll is another car. The car that was in the middle stays there
  const wide = useRef(0);
  const turned = () => {
    const w = track.current?.clientWidth ?? 0, was = wide.current; if (!w || w === was) return false;
    wide.current = w; if (!was) return false;
    go(target.current, false); railTo(target.current, 'auto'); sheen(); return true;
  };
  useEffect(() => { turned(); const ro = new ResizeObserver(() => turned()); ro.observe(track.current!); return () => ro.disconnect(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const raf = useRef(0), late = useRef(0);
  useEffect(() => () => { cancelAnimationFrame(raf.current); clearTimeout(late.current); }, []);
  // (owner, 2026-12-29: "when sliding between cars, it kind of gets stuck right there") an iPhone can drop its own snap when the row is laid
  // out in the middle of a swipe, and stop between two cars. So a swipe changes nothing until it has come to rest (the card in the middle, the
  // page's length), and a row at rest between two cars, no finger on it, goes to the nearer one (or to the one that was tapped)
  const finger = useRef(false);
  const settle = () => {
    const tr = track.current; if (!tr || finger.current) return;
    const wait = steering.current - performance.now(); clearTimeout(late.current);
    if (wait > 0) { late.current = window.setTimeout(settle, wait + 20); return; }
    const mid = tr.scrollLeft + tr.clientWidth / 2;
    let best = 0, bd = 1e9;
    for (let i = 0; i < n; i++) { const el = cardEl(i); if (!el) continue; const d = Math.abs(el.offsetLeft + el.offsetWidth / 2 - mid); if (d < bd) { bd = d; best = i; } }
    if (steering.current > 0) best = target.current;
    const el = cardEl(best); if (!el) return;
    const left = Math.max(0, Math.min(tr.scrollWidth - tr.clientWidth, el.offsetLeft - (tr.clientWidth - el.offsetWidth) / 2));
    if (Math.abs(left - tr.scrollLeft) > 1.5 && tries.current < 4) {
      // (a phone whose own snap fights the slide: the last try goes without it)
      if (tries.current === 3) { tr.style.scrollSnapType = 'none'; tr.scrollLeft = left; void tr.offsetWidth; tr.style.scrollSnapType = ''; }
      tr.scrollTo({ left, behavior: tries.current++ || reduced() ? 'auto' : 'smooth' }); late.current = window.setTimeout(settle, 450); return;
    }
    tries.current = 0; steering.current = 0; target.current = best; setAt(best);
  };
  // (owner, 2026-12-30, a card resting 26 px off the middle) the card's length, its stage and the rail change just after it has come to rest, and an
  // iPhone can move the row for that without a scroll event: so it is looked at again once they are done
  const moved = useRef(0);   // (never in the middle of the next swipe)
  useEffect(() => { const t = [600, 1300].map((ms) => window.setTimeout(() => { if (performance.now() - moved.current > 150) settle(); }, ms)); return () => t.forEach(clearTimeout); }, [at, shown]);   // eslint-disable-line react-hooks/exhaustive-deps
  const onScroll = () => {
    moved.current = performance.now();
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      if (!track.current || turned()) return;
      game.holdStills(); sheen();
      clearTimeout(late.current); late.current = window.setTimeout(settle, 110);
    });
  };
  const hold = (on: boolean) => { finger.current = on; clearTimeout(late.current); if (on) { steering.current = 0; tries.current = 0; } else late.current = window.setTimeout(settle, 140); };
  // the page is as long as the card in the middle; another car starts at its top, and its small card is in view in the rail
  const first = useRef(true);
  useLayoutEffect(() => {
    const tr = track.current, el = cardEl(at); if (!tr || !el) return;
    const fit = () => { tr.style.height = `${el.offsetHeight}px`; tr.style.setProperty('--tall', tr.style.height); };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(el);
    railTo(at, first.current || reduced() ? 'auto' : 'smooth');
    if (!first.current) { const page = tr.closest('.sheet-scroll') ?? tr.closest('.overlay'); if (page && page.scrollTop > 0) page.scrollTo({ top: 0, behavior: 'auto' }); }
    first.current = false;
    return () => ro.disconnect();
  }, [at]);
  const keys = (e: ReactKeyboardEvent<HTMLElement>) => {
    const t = e.target as HTMLElement;
    if (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA') return;
    const k = e.key === 'ArrowRight' ? target.current + 1 : e.key === 'ArrowLeft' ? target.current - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    if (k < 0 && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    go(k);
    const to = Math.max(0, Math.min(n - 1, k)), el = t.closest('.gx-rail') ? rail.current?.children[to] as HTMLElement | undefined : cardEl(to);
    el?.focus({ preventScroll: true });
  };
  const looks = useMemo(() => new Map<string, CarLook>(), []);
  for (const e of entries) if (!e.study) looks.set(e.id, { car: e.car.id, paint: paintForEdition(e.car, p.settings.paints, game.hypercarEdition), look: wornLook(e.car.id, e.driving), own: true, ...(e.body ? { body: e.body } : {}) });
  return <section className="car-rail" aria-roledescription="carousel" aria-label="Vehicles" onKeyDown={keys}>
    {/* (a wide screen, for a mouse: beside the small cards. A phone swipes, or taps a small card or a neighbour's edge) */}
    {([['Previous car', -1], ['Next car', 1]] as const).map(([name, d]) => <button key={d} type="button" className={`gx-go ${d < 0 ? 'prev' : 'next'}`} aria-label={name} disabled={at + d < 0 || at + d >= n} onClick={() => go(target.current + d)}><GxIco name="chev" size={22} /></button>)}
    <div className="gx-rail" ref={rail} role="tablist" aria-label="Your cars">
      {entries.map((e, i) => <button key={e.id} type="button" role="tab" id={`gx-tab-${e.id}`} aria-controls={`gx-card-${e.id}`} aria-selected={i === at} tabIndex={i === at ? 0 : -1} data-tab-car={e.id}
        className={`r-${e.rank ?? 'common'}${e.yours ? '' : ' blind'}${i === at ? ' on' : ''}`} aria-label={`${e.name}${e.rank ? `, ${rankName(e.rank)}` : ''}: ${e.state.toLowerCase()}`} onClick={() => go(i)}>
        <span>{e.mystery ? <MysteryCar className="gx-mini" of={e.mystery} /> : e.study ? <b>{e.name.slice(3)}</b> : <CarPicture game={game} look={looks.get(e.id)!} near={Math.abs(i - at)} className="gx-mini" />}</span>
        {e.driving && <i className="gx-tick"><GxIco name="check" size={12} w={2.8} /></i>}
      </button>)}
    </div>
    <p className="car-count" aria-live="polite">{at + 1} / {n} <em>{cur.name}</em></p>
    <div className="car-track" ref={track} onScroll={onScroll} onPointerDown={() => { steering.current = 0; }}
      onTouchStart={() => hold(true)} onTouchEnd={(e) => { if (!e.touches.length) hold(false); }} onTouchCancel={() => hold(false)}>
      {entries.map((e, i) => <div key={e.id} id={`gx-card-${e.id}`} className={`gcell car gx-card r-${e.rank ?? 'common'}${e.yours ? '' : ' blind'}${e.driving ? ' on' : ''}${e.car.founder && !e.study && !e.mystery ? ' founder' : ''}${e.car.pack && !e.study ? ' pack' : ''}${!e.body && !e.study && game.progress.glowing(e.car.id) ? ' unlocked-now' : ''}${i === at ? ' centred' : ''}`}
        data-car={e.id} role="tabpanel" aria-label={`${i + 1} of ${n}: ${e.name}`} aria-hidden={i === at ? undefined : true} tabIndex={-1} onClick={() => { if (i !== at) go(i); }}>
        {e.mystery ? <MysteryCard e={e} away={Math.abs(i - at)} onBadge={p.onBadge} /> : <Card {...p} e={e} shown={i === shown && i === at} away={Math.abs(i - at)} />}
      </div>)}
    </div>
  </section>;
}
