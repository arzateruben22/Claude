// Where to start, and Go to (owner, 2026-12-23, of the start list: "Maker this more organized as well too"; the picture is
// in owner-refs/images/race-start-2026-12-23/). One kind of thing at a time: places as cards with an icon, streets as one
// list, and every freeway once, its shield in one column with a button for each way. The labels are the ids saved in
// settings and known to the tests: here they are only shown differently, never changed.
import { distanceUS } from './units';
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { CITY_STARTS, STARTS } from '../game/settings';
import { STREET_CHASES } from '../game/anaheim/StreetChase';
import { ACTIVITY_ROUTES } from '../game/anaheim/ActivityRoutes';
import { BAR_NAME } from '../onfoot/venues/sportsbar/brand';
import { LOT57_NAME } from '../game/venue-names';
import { STUDIO_NAME } from '../game/venues';
import './startPicker.css';

export type StartPart = 'places' | 'streets' | 'freeways' | 'chases';
export interface StartExit { key: string; text: string; mi: number; side: string }

// one family of line icons: 24 x 24, a 1.6 px stroke in the current colour, all beside words
const ICONS = {
  pin: <><path d="M12 21.5c-4.6-4.7-7-8.2-7-11.5a7 7 0 0 1 14 0c0 3.3-2.4 6.8-7 11.5z" /><circle cx="12" cy="10" r="2.5" /></>,
  street: <><path d="M12 21.5V10.5" /><path d="M4.5 3.5h12.5l2.5 2.25L17 8H4.5z" /><path d="M8.5 21.5h7M12 8v2.5" /></>,
  freeway: <><path d="M8.5 3.5 3.5 20.5M15.5 3.5l5 17" /><path d="M12 4v3M12 10.5v3M12 17v3.5" /></>,
  siren: <><path d="M6.5 17v-4.5a5.5 5.5 0 0 1 11 0V17" /><path d="M4.5 17h15v3.5h-15zM12 2.5v1.75M4 5.5l1.3 1.3M20 5.5l-1.3 1.3M12 11v3" /></>,
  glass: <><path d="M5.5 6.5h10V19a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19z" /><path d="M15.5 9.5h2a2 2 0 0 1 2 2V14a2 2 0 0 1-2 2h-2M8.75 10.5v6M12.25 10.5v6" /><path d="M5.5 6.5a2.25 2.25 0 0 1 2.75-2.9 2.75 2.75 0 0 1 4.7.2 2.15 2.15 0 0 1 2.55 2.7" /></>,
  cocktail: <><path d="M4 6h14.5l-7.25 8zM11.25 14v6.5M7.5 20.5H15M6.75 9h9" /><path d="M15.25 6a3 3 0 1 1 3.4 2.95" /></>,
  home: <><path d="M3 11.25 12 4l9 7.25" /><path d="M5.5 9.5V20h13V9.5M10 20v-5.25h4V20" /></>,
  watch: <><circle cx="12" cy="13.5" r="7" /><path d="M12 13.5V9.5M10 2.75h4M12 2.75v3.75M18 6.5l1.25-1.25" /></>,
  exit: <><path d="M8 20.5V4M8 14c0-4 2.5-5.5 9.5-5.5" /><path d="m14.25 5 3.5 3.5-3.5 3.5" /></>,
  arrow: <path d="M12 19.5V5M6 11l6-6 6 6" />,
  go: <path d="m9 5 7 7-7 7" />,
  check: <path d="m5 12.75 4.5 4.5L19 7.5" />,
} as const;
type IconName = keyof typeof ICONS;
function Icon({ name, turn }: { name: IconName; turn?: number }) {
  return <svg className="sp-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={turn ? { transform: `rotate(${turn}deg)` } : undefined}>{ICONS[name]}</svg>;
}
const Check = () => <i className="sp-check"><Icon name="check" /></i>;
const TURN: Record<string, number> = { North: 0, East: 90, South: 180, West: 270 };

/** a freeway's shield, in the look every list has (styles.css) */
function Shield({ road }: { road: string }) {
  return <span className={'shield ' + (road.startsWith('I-') ? 'i' : 'ca')}>{road.replace(/^\D+/, '')}</span>;
}
const roadOf = (label: string) => label.slice(0, label.lastIndexOf(' '));
const wayOf = (label: string) => label.slice(label.lastIndexOf(' ') + 1);
// an area inside a sentence: "resort district", but "State College" and "north Anaheim" as they are
const midLine = (s: string) => /^State College/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1);
const said = (label: string) => label.replace(/^(I|CA)-/, '');
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const PLACE_ICON: Record<string, IconName> = { [LOT57_NAME]: 'glass', [BAR_NAME]: 'cocktail', [STUDIO_NAME]: 'home' };
const nameOf = (label: string) => label.replace(/^Anaheim: /, '');
const PLACES = CITY_STARTS.filter((s) => nameOf(s.label) in PLACE_ICON);
const STREETS = CITY_STARTS.filter((s) => !(nameOf(s.label) in PLACE_ICON)).map((s) => ({
  ...s,
  // which way it points, from the heading it starts on (0 is south); the line under the name is then only the area
  way: ['South', 'East', 'North', 'West'][Math.round(((s.h % (2 * Math.PI)) + 2 * Math.PI) / (Math.PI / 2)) % 4],
  area: cap(s.blurb.split(' · ').filter((p) => !/bound$/i.test(p)).join(' · ')),
}));

/** every carriageway in the map, a freeway at a time and by number */
export function freewaysOf(mains: string[]): { road: string; ways: string[] }[] {
  const by = new Map<string, string[]>();
  for (const l of mains) by.set(roadOf(l), [...(by.get(roadOf(l)) ?? []), l]);
  return [...by].map(([road, ways]) => ({ road, ways: [...ways].sort((a, b) => 'NESW'.indexOf(wayOf(a)[0]) - 'NESW'.indexOf(wayOf(b)[0])) }))
    .sort((a, b) => Number(a.road.replace(/\D/g, '')) - Number(b.road.replace(/\D/g, '')));
}

function PlaceCard({ name, line, icon, badge, on, go, onClick, ...data }: { name: string; line: string; icon: IconName; badge?: string; on?: boolean; go?: boolean; onClick: () => void; [k: `data-${string}`]: string | undefined }) {
  return (
    <button type="button" className={'sp-place' + (on ? ' on' : '')} aria-current={on || undefined} onClick={onClick} {...data}>
      <span className="sp-tile"><Icon name={icon} /></span>
      <span className="sp-text"><b>{name}</b><small>{line}</small></span>
      {on ? <Check /> : badge ? <em className="sp-badge">{badge}</em> : go ? <Icon name="go" /> : null}
    </button>
  );
}

function Freeways({ mains, row }: { mains: string[]; row: (label: string) => ReactNode }) {
  return (
    <ul className="sp-list">
      {freewaysOf(mains).map(({ road, ways }) => (
        <li key={road} className="sp-road" data-road={road}><Shield road={road} />{ways.map(row)}</li>
      ))}
    </ul>
  );
}

const PART: Record<StartPart, [string, IconName]> = { places: ['Places', 'pin'], streets: ['Streets', 'street'], freeways: ['Freeways', 'freeway'], chases: ['Anaheim chases', 'siren'] };

interface StartProps {
  free: boolean; mains: string[];
  start: { label: string; blurb: string };            // the start a run would use now
  exit: { road: string; text: string } | null;        // or the exit it would use
  part: StartPart | null; onPart: (p: StartPart) => void;
  onStart: (label: string) => void; onRoad: (label: string) => void; onActivities: () => void; onChase: (label: string) => void;
}
export function StartPicker({ free, mains, start, exit, part: asked, onPart, onStart, onRoad, onActivities, onChase }: StartProps) {
  const parts: StartPart[] = free ? (STREETS.length ? ['places', 'streets', 'freeways'] : ['places', 'freeways']) : STREET_CHASES.length ? ['chases', 'freeways'] : ['freeways'];
  const place = PLACES.some((s) => s.label === start.label), street = STREETS.find((s) => s.label === start.label);
  const holds: StartPart = exit || !free ? 'freeways' : place ? 'places' : street ? 'streets' : 'freeways';
  const [part, setPart] = useState<StartPart>(asked && parts.includes(asked) ? asked : holds);
  const root = useRef<HTMLDivElement>(null), [fill, setFill] = useState(0);
  const show = (p: StartPart) => {
    setPart(p); onPart(p);
    // The switch stays under the finger. Stuck to the top, only the list goes back, to its first row right under the switch;
    // else the scroll stays. A shorter list is given the height that holds it there.
    const s = root.current?.closest('.sheet-scroll, .overlay'), tabs = root.current?.querySelector('.sp-tabs'), panel = root.current?.querySelector('.sp-panel');
    if (!s || !tabs || !panel) return;
    const top = s.getBoundingClientRect().top, r = panel.getBoundingClientRect(), y = s.scrollTop, past = Math.max(0, tabs.getBoundingClientRect().bottom + 12 - r.top);
    const below = s.scrollHeight - (r.bottom - top + y), to = y - past;
    setFill(to > 0 ? Math.max(0, Math.ceil(s.clientHeight - (r.top + past - top) - below)) : 0);
    s.scrollTop = to;
  };
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = parts.indexOf(part), n = parts.length;
    const to = e.key === 'ArrowRight' ? (at + 1) % n : e.key === 'ArrowLeft' ? (at + n - 1) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    if (to < 0) return;
    e.preventDefault(); show(parts[to]);
    e.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[to]?.focus();
  };
  const isOn = (label: string) => !exit && start.label === label;
  const road = exit ? exit.road : /^(I|CA)-/.test(start.label) ? start.label : '';
  const [bold, rest] = road ? [wayOf(road), exit ? `${exit.text} exit` : start.blurb] : [nameOf(start.label), street ? `${street.way.toLowerCase()}bound, ${midLine(street.area)}` : start.blurb.charAt(0).toLowerCase() + start.blurb.slice(1)];

  const way = (label: string) => {
    const quick = STARTS.find((s) => s.label === label), byExit = exit?.road === label, on = byExit || isOn(label);
    const line = byExit ? `${exit!.text} exit` : quick ? quick.blurb.split(', ').pop()! : 'Pick an exit';
    const text = <><span className="sp-way">{on ? <Check /> : <Icon name="arrow" turn={TURN[wayOf(label)]} />}<b>{wayOf(label)}</b></span>
      {quick && !byExit ? <><small className="sp-short">{cap(line).replace(/^(Toward|Through) /, '$1\n')}</small><small className="sp-long">{quick.blurb}</small></> : <small className="sp-line">{line}</small>}</>;
    return quick ? (
      <div key={label} className={'sp-dir' + (on ? ' on' : '')}>
        <button type="button" className="sp-pick" data-start={label} aria-current={on || undefined} aria-label={`${said(label)}, ${byExit ? `now at ${line}. Start from ${quick.blurb}` : quick.blurb}`} onClick={() => onStart(label)}>{text}</button>
        <button type="button" className="sp-exit" data-exits={label} title="Choose exit" aria-label={`Choose exit, ${said(label)}`} onClick={() => onRoad(label)}><Icon name="exit" /></button>
      </div>
    ) : (
      <div key={label} className={'sp-dir' + (on ? ' on' : '')}>
        <button type="button" className="sp-pick only" data-exits={label} aria-current={on || undefined} aria-label={`${said(label)}, ${byExit ? line + '. ' : ''}Pick an exit`} onClick={() => onRoad(label)}><span className="sp-only">{text}</span><Icon name="exit" /></button>
      </div>
    );
  };

  return (
    <div className="sp" ref={root}>
      <div className="sp-top"><h2>Start</h2>
      <p className="sp-now"><span className={'sp-now-mark' + (road ? '' : ' tile')}>{road ? <Shield road={roadOf(road)} /> : <Icon name={PLACE_ICON[bold] ?? 'street'} />}</span>
        <span><small>Starting at</small><b>{road && <span className="sp-sr">{said(roadOf(road))} </span>}{bold}<span>, {rest}</span></b></span></p></div>
      <div className="sp-tabs" role="tablist" aria-label="Kind of start" onKeyDown={keys}>
        {parts.map((p) => (
          <button key={p} type="button" role="tab" id={`sp-tab-${p}`} data-part={p} aria-selected={part === p} aria-controls="sp-panel" tabIndex={part === p ? 0 : -1} onClick={() => show(p)}><Icon name={PART[p][1]} />{PART[p][0]}</button>
        ))}
      </div>
      <div className="sp-panel" role="tabpanel" id="sp-panel" aria-labelledby={`sp-tab-${part}`} key={part} style={fill ? { minHeight: fill } : undefined}>
        {part === 'places' && <>
          <div className="sp-places">
            {PLACES.map((s) => <PlaceCard key={s.label} name={nameOf(s.label)} line={s.blurb} icon={PLACE_ICON[nameOf(s.label)]} badge={nameOf(s.label) === STUDIO_NAME ? 'Home' : undefined} on={isOn(s.label)} data-start={s.label} onClick={() => onStart(s.label)} />)}
          </div>
          {ACTIVITY_ROUTES.length > 0 && <><h3>Things to do</h3>
          <div className="sp-places"><PlaceCard name="Anaheim activities" line="Timed runs, delivery, photo spots" icon="watch" go data-activities="" onClick={onActivities} /></div></>}
        </>}
        {part === 'streets' && <>
          <h3>Anaheim</h3>
          <ul className="sp-list">
            {STREETS.map((s) => (
              <li key={s.label}><button type="button" className={'sp-row' + (isOn(s.label) ? ' on' : '')} data-start={s.label} aria-current={isOn(s.label) || undefined} onClick={() => onStart(s.label)}>
                <span className="sp-compass"><Icon name="arrow" turn={TURN[s.way]} /><i aria-hidden="true">{s.way[0]}</i></span>
                <span className="sp-text"><b>{nameOf(s.label)}</b><small><span className="sp-sr">{s.way}bound, </span>{s.area}</small></span>
                {isOn(s.label) && <Check />}
              </button></li>
            ))}
          </ul>
        </>}
        {part === 'chases' && <>
          <div className="sp-head"><h3>Anaheim</h3><em className="sp-badge">Unranked</em></div>
          <p className="fine">Stay ahead of the patrols: more join as the heat climbs. Your car helps brake at lights and the bust meter clears while you wait. A tap starts the chase.</p>
          <div className="sp-places">
            {STREET_CHASES.map((r) => <PlaceCard key={r.label} name={r.name} line={`Start chase · ${distanceUS(r.metres)}`} icon="siren" go data-chase={r.name} onClick={() => onChase(r.label)} />)}
          </div>
        </>}
        {part === 'freeways' && <>
          <p className="sp-key">Tap a direction to start there, or <Icon name="exit" /><span className="sp-sr">Choose exit</span> to pick an exit.</p>
          <Freeways mains={mains} row={way} />
        </>}
      </div>
    </div>
  );
}

/** one carriageway's real exits, in the order you pass them */
export function ExitList({ road, exits, chosen, onExit }: { road: string; exits: StartExit[]; chosen: string; onExit: (key: string) => void }) {
  const long = exits.length > 12, bands: { from: number; list: StartExit[] }[] = [];
  for (const e of exits) {
    const from = long ? Math.floor(e.mi / 10) * 10 : 0;
    if (bands[bands.length - 1]?.from !== from) bands.push({ from, list: [] });
    bands[bands.length - 1].list.push(e);
  }
  return (
    <div className="sp" data-exit-road={road}>
      <h2 className="sp-title"><Shield road={roadOf(road)} />{wayOf(road)}</h2>
      <p className="fine">Pick your exit. You start a little before its sign.</p>
      {bands.map((b) => (
        <section key={b.from}>
          {long && <h3>Mile {b.from} to {b.from + 10}</h3>}
          <ul className="sp-list">
            {b.list.map((e) => {
              const on = e.key === chosen, side = e.side === 'R' ? 'right' : 'left';
              return (
                <li key={e.key}><button type="button" className={'sp-row' + (on ? ' on' : '')} data-exit={e.key} aria-current={on || undefined} onClick={() => onExit(e.key)}>
                  <span className="sp-text"><b>{e.text}</b><small>{e.mi.toFixed(1)} mi along</small></span>
                  {on && <Check />}
                  <em className={'sp-badge side ' + side}><Icon name="arrow" turn={side === 'right' ? 45 : -45} /><span className="sp-sr">Exit </span>{cap(side)}</em>
                </button></li>
              );
            })}
          </ul>
        </section>
      ))}
      {!exits.length && <p>No exit signs on this side yet.</p>}
    </div>
  );
}

/** Go to: the places, then every freeway once */
export function GoToList({ places, mains, target, onGo }: { places: { name: string; blurb: string }[]; mains: string[]; target: string | null; onGo: (label: string) => void }) {
  return (
    <div className="sp sp-goto">
      <h3>Places</h3>
      <div className="sp-places">
        {places.map((v) => <PlaceCard key={v.name} name={v.name} line={v.blurb.replace(/^Your home · /, '')} icon={PLACE_ICON[v.name] ?? 'pin'} badge={v.name === STUDIO_NAME ? 'Home' : undefined} on={target === v.name} data-place={v.name} onClick={() => onGo(v.name)} />)}
      </div>
      <h3>Freeways</h3>
      <Freeways mains={mains} row={(l) => (
        <div key={l} className={'sp-dir' + (target === l ? ' on' : '')}>
          <button type="button" className="sp-pick" data-nav={l} aria-current={target === l || undefined} aria-label={said(l)} onClick={() => onGo(l)}>
            <span className="sp-way">{target === l ? <Check /> : <Icon name="arrow" turn={TURN[wayOf(l)]} />}<b>{wayOf(l)}</b></span></button>
        </div>
      )} />
    </div>
  );
}
