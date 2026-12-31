// Paint & Wheels (owner, 2026-12-27): the colour on the car wears its own card at the top, and under it is every colour there is
// for the car, in one tray. A colour that is yours is on the car at a tap. One that isn't is only tried on, on the stage: nothing
// is saved, the card says how to get it, and leaving puts the worn one back.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { Game } from '../../game/Game';
import { WHEELS, cosmeticId, wheelFor, type CarDef } from '../../game/cars';
import type { Settings } from '../../game/settings';
import { equipPaint, equippedPaint } from '../../store/locker';
import { ultraSlot } from '../../ultra/bridge';
import { bodyRow, AURORA } from '../../ultra/atelier';
import { reduced } from '../../ultra/pearl';
import { CarView } from '../CarPicture';
import { RimIcon } from './RimIcon';
import { Badge, Frame, useFoil } from './Frame';
import { GxIco } from './icons';
import { coloursOf, type Colour } from './colors';
import { chipCss } from './chips';
import { rankName } from './badges';
import { CHANGED, wearUltra } from './Vespera';
import shade from './art/shade-d.webp';
import gloss from './art/shade-s.webp';
import satin from './art/shade-satin.webp';
import aurora from './art/aurora.webp';

type Filter = 'all' | 'mine' | 'collection';
const FILTERS: [Filter, string, (c: Colour) => boolean][] = [['all', 'All', () => true], ['mine', 'Mine', (c) => c.mine], ['collection', 'Collection', (c) => c.kind !== 'paint']];

/** a group of radios is one stop for the Tab key. The arrows (a row up or down too), Home and End move along it and choose nothing: a
 *  colour goes on the car, and into the save, only by Enter, Space or a tap */
function useRove(ids: string[], on: string) {
  const [held, hold] = useState<string | null>(null), stop = [held, on].find((x) => x !== null && ids.includes(x)) ?? ids[0];
  const onKeyDown = (e: ReactKeyboardEvent<HTMLElement>) => {
    const all = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')], i = all.indexOf(e.target as HTMLElement), row = getComputedStyle(e.currentTarget).gridTemplateColumns.split(' ').length;
    const to = ({ ArrowRight: i + 1, ArrowLeft: i - 1, ArrowDown: i + row, ArrowUp: i - row, Home: 0, End: all.length - 1 } as Record<string, number>)[e.key];
    if (i < 0 || to === undefined) return;
    e.preventDefault(); all[Math.max(0, Math.min(all.length - 1, to))].focus();
  };
  return { group: { onKeyDown, onBlur: () => hold(null) }, item: (id: string) => ({ tabIndex: id === stop ? 0 : -1, onFocus: () => hold(id) }) };
}

export function PaintPage({ game, car, settings, update, first, onPick, onMsg, onStage, onStore, onReward, onGoals, onBadge }: {
  game: Game; car: CarDef; settings: Settings; update: (p: Partial<Settings>) => void; first?: string; onPick: () => void; onMsg: (m: string, bad?: boolean) => void;
  onStage: (c: Colour, worn: boolean) => void; onStore: (color: string) => void; onReward: (item: string) => void; onGoals: (color: string) => void; onBadge: () => void }) {
  const { list, worn } = coloursOf(game, car, settings.paints), driven = game.carId === car.id;   // (a wrap goes on the car you drive; another car's own paint leaves it on)
  const [tried, setTried] = useState<string | null>(() => first ?? null), [filter, setFilter] = useState<Filter>('all');
  const on = list.find((c) => c.id === tried) ?? worn, wearing = on === worn;
  const foiling = useFoil(`${car.id}/${on.id}`, on.mine, true);
  useEffect(() => onStage(on, wearing), [on.id, wearing]);   // eslint-disable-line react-hooks/exhaustive-deps
  // a colour asked for from another page is brought into view in the tray
  const tray = useRef<HTMLDivElement>(null);
  useEffect(() => { if (first) tray.current?.querySelector('[data-stage="1"]')?.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' }); }, [first]);
  // another filter is another, often shorter, tray: its first row starts right under the pinned card, however far down the page was
  const pin = useRef<HTMLDivElement>(null), filtered = useRef(filter);
  useLayoutEffect(() => {
    if (filtered.current === filter) return;
    filtered.current = filter;
    const over = pin.current!.getBoundingClientRect().bottom - tray.current!.getBoundingClientRect().top;
    if (over <= 0) return;
    let page = tray.current!.parentElement; while (page && page.scrollTop <= 0) page = page.parentElement;
    page?.scrollBy({ top: -over - 5, behavior: 'instant' });
  }, [filter]);
  // how much of the page the pinned card covers (nothing where it isn't pinned: a phone on its side, a desktop); garage.css keeps clear of it
  useLayoutEffect(() => {
    const el = pin.current!, see = () => el.parentElement!.style.setProperty('--pin', `${el.offsetHeight}px`), ro = new ResizeObserver(see);
    see(); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const paintOn = (c: Colour, say = `${c.name} is on your ${car.name}`) => {
    const put = () => {
      if (c.kind === 'wrap') { wearUltra('paint', c.id, (ok) => { setTried(null); if (ok) onMsg(driven ? say : `${c.name} is on the car you drive. Drive the ${car.name} to see it there`); else onMsg(CHANGED, true); onPick(); }); return; }
      if (c.kind === 'pack') equipPaint(car.id, c.id);
      else { if (equippedPaint(car.id)) equipPaint(car.id, null); update({ paints: { ...settings.paints, [car.id]: c.paint } }); }
      setTried(null); onMsg(say); onPick();
    };
    // (an Ultra wrap covers every paint: it comes off first)
    if (c.kind !== 'wrap' && driven && ultraSlot('paint')) wearUltra('paint', '', (ok) => (ok ? put() : onMsg(CHANGED, true)));
    else put();
  };
  const pick = (c: Colour) => { if (c === worn) setTried(null); else if (c.mine) paintOn(c); else { setTried(c.id); onMsg(''); } };
  const buy = (c: Colour) => {
    const e = game.progress.buyCosmetic(cosmeticId(car.id, c.hex), c.cash!);
    game.profile.save();
    if (e) { onMsg(e, true); onPick(); } else paintOn(c, `${c.name} is yours, and on your ${car.name}`);
  };
  const rim = wheelFor(car, settings.wheels), rims = WHEELS[car.id] ?? [], rimName = rims.find((x) => x.style === rim)?.name ?? 'its own rims';
  const seen = list.filter(FILTERS.find((x) => x[0] === filter)![2]);
  const trayKeys = useRove(seen.map((c) => c.id), on.id), rimKeys = useRove(rims.map((x) => x.style), rim ?? '');
  const over = game.bodyOn(car.id), covered = over ? `The ${bodyRow(over)!.name} covers paint and wheels until you take it off` : '';
  return <div className="style-view">
    <div className="gx-pin" ref={pin}>
      <article className={`gx-card r-${on.rank}${on.mine ? '' : ' blind'} style-stage`} data-colour={on.id} data-worn={wearing ? 1 : 0} aria-label={`${on.name} on the ${car.name}`}>
        <Frame rank={on.rank} yours={on.mine} foiling={foiling} onBadge={onBadge}>
          <div className="gx-art">
            <div className="paint-stage car-stage"><CarView game={game} look={{ car: car.id, paint: on.paint, look: on.look, rim, own: true }} live turns label={`The ${car.name} in ${on.name} on ${rimName}, on the garage's showroom stage`} /></div>
            <p className="style-now" data-long={on.name.length > 11 ? 1 : undefined}><b>{on.name}</b><span>on the {car.name}{on.caliper && <i className="gx-said"> · matching calipers</i>}</span></p>
            <span className={'gx-state' + (wearing ? ' on' : '')} role="status">{wearing ? <><GxIco name="check" size={13} w={2.6} />On your car</> : <><i />Trying it on</>}</span>
          </div>
          <i className="gx-rule" aria-hidden="true" />
          <div className="gx-get"><p><b>{on.mine ? on.sub ?? `${rankName(on.rank)} paint` : <><GxIco name="lock" size={15} />Not yours yet</>}</b><span>{covered && on.mine ? covered : on.how}</span></p>
            {on.mine && !wearing && <button type="button" className="gx-btn fill" data-get onClick={() => paintOn(on)}>Put it on</button>}
            {!on.mine && (on.cash ? <button type="button" className="gx-btn fill" data-get onClick={() => buy(on)}>Buy · {on.cash.toLocaleString()} cash</button>
              : on.kind === 'pack' ? <button type="button" className="gx-btn fill" data-get onClick={() => onStore(on.id)}>See the package</button>
              : on.kind === 'wrap' ? <button type="button" className="gx-btn fill" data-get onClick={() => onReward(on.id)}>Get {on.name}</button>
              : <button type="button" className="gx-btn fill" data-get onClick={() => onGoals(on.id)}>See venues</button>)}</div>
        </Frame>
      </article>
      <div className="gx-ph"><h3>Paint</h3><div className="gx-filter" role="group" aria-label="Which colours">{FILTERS.map(([k, t, f]) => { const n = list.filter(f).length; return <button key={k} type="button" aria-pressed={filter === k} aria-label={`${t}, ${n} colour${n === 1 ? '' : 's'}`} onClick={() => setFilter(k)}>{t}<span>{n}</span></button>; })}</div></div>
    </div>
    <div className="gx-tray" ref={tray} role="radiogroup" aria-label={`Paint for the ${car.name}`} {...trayKeys.group}>
      {seen.map((c) => {
        const state = c === worn ? 'on your car' : c.mine ? 'yours' : 'not yours yet', [one, ...more] = c.name.split(' ');
        return <button key={c.id} type="button" role="radio" aria-checked={c === on} {...trayKeys.item(c.id)} aria-label={`${c.name}${c.sub ? ` ${c.sub.toLowerCase()}` : ''}, ${rankName(c.rank)}, ${state}`} data-colour={c.id} data-finish={c.kind === 'pack' ? c.id : undefined} data-stage={c === on ? 1 : 0}
          className={`${c.kind === 'pack' ? 'fc-card' : 'paint-chip'} gx-chip r-${c.rank}${c.mine ? '' : ' locked blind'}${c === worn ? ' on' : ''}${c === on && !wearing ? ' try' : ''}`} onClick={() => pick(c)}>
          <span><i className="pt" style={c.id === AURORA ? { backgroundImage: `url(${aurora})` } : { backgroundImage: `url(${c.satin ? satin : gloss}), url(${shade})`, backgroundColor: chipCss(c.hex) }} />
            {!c.mine && <i className="lk"><GxIco name="lock" size={11} w={2.2} /></i>}{c.caliper && <i className="cl" style={{ background: c.caliper }} />}
            <b className={c.kind === 'pack' ? 'fc-name' : undefined}>{one}{more.length > 0 && <>{' '}<br />{more.join(' ')}</>}</b>{c.satin && <s>Satin</s>}</span>
          <Badge rank={c.rank} />{c === worn && <i className="wn"><GxIco name="check" size={13} w={2.8} /></i>}
        </button>;
      })}
    </div>
    {(filter === 'collection' || on.kind === 'pack') && <p className="gx-note"><i className="cl" style={{ background: on.caliper }} />The slash on a Founders Collection colour is its brake calipers: they match it</p>}
    {on.about && <p className="gx-note fc-detail">{on.about}</p>}
    <p className="gx-note">{wearing ? `Your ${car.name} wears ${worn.name}. Looks only.` : `Only a try: your ${car.name} keeps ${worn.name}. Looks only.`}</p>
    <div className="gx-ph"><h3>Wheels</h3></div>
    <div className="gx-wheels" role="radiogroup" aria-label={`Wheels for the ${car.name}`} {...rimKeys.group}>
      {rims.map((x, i) => <button key={x.style} type="button" role="radio" aria-checked={x.style === rim} {...rimKeys.item(x.style)} className={'paint-chip wheel-chip' + (x.style === rim ? ' on' : '')}
        onClick={() => { update({ wheels: { ...settings.wheels, [car.id]: x.style } }); onPick(); }}><RimIcon style={x.style} /><span><b>{x.name}</b><small>{i === 0 ? 'Factory · ' : ''}{x.note}</small></span></button>)}
    </div>
  </div>;
}
