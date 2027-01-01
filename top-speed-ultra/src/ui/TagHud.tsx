import { distanceUS } from './units';
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import type { Game } from '../game/Game';
import { clock, money, TAG } from '../game/copsRobbers';
import './tag-hud.css';

// Scores and prompts tick with the HUD. The badge follows the camera every frame.
export type TagView = NonNullable<ReturnType<Game['tagState']>>;
export type TagHandle = { update: (v: TagView | null) => void };

const Bag = () => <svg className="tag-bag" aria-label="has the bag" role="img" width="14" height="14" viewBox="0 0 24 24">
  <path d="M8 3h8l-2.2 4h-3.6zM9.5 8h5c3.2 2.4 5.5 6 5.5 9.2 0 2.6-2 3.8-4.5 3.8h-7C6 21 4 19.8 4 17.2 4 14 6.3 10.4 9.5 8z" fill="currentColor" />
  <path d="M12 11v7M14 12.4c-.6-.6-1.3-.8-2-.8-1.2 0-2 .6-2 1.5 0 2 4 1 4 3 0 .9-.8 1.5-2 1.5-.8 0-1.6-.3-2.1-.9" stroke="#081321" strokeWidth="1.4" fill="none" />
</svg>;


function Result({ v, here, again, exit }: { v: TagView; here: boolean; again: () => void; exit: () => void }) {
  const r = v.result!, set = r.set;
  // The card replaces Splash under the same thumb. Lifting it can send
  // a click to Again. Require a new press, keeping keyboard activation.
  const down = useRef<HTMLButtonElement | null>(null);
  const action = (run: () => void): React.ButtonHTMLAttributes<HTMLButtonElement> => ({
    onPointerDown(e) { down.current = e.currentTarget; },
    onPointerCancel() { down.current = null; },
    onClick(e) {
      const fresh = !e.detail || down.current === e.currentTarget;
      down.current = null;
      if (fresh) run();
    },
  });
  const margin = r.rival - r.you;
  const tip = v.splash.onIt < 3 ? 'Hold Splash to chase' : v.drops === 0 ? 'Steer for $150' : 'Stay close for ×2 cash';
  const next = !r.credits ? '' : set.cleared ? 'Next up · ' + set.next : set.done ? 'Rematch ' + v.driver
    : set.wins === 2 ? 'Go for 3–0!' : set.losses === 2 ? 'Take the last round'
    : set.wins === 1 && set.losses === 1 ? 'Win to face ' + set.challenger
    : !r.win ? tip : 'Win the set to face ' + set.challenger;
  const highlight = r.win && r.streak > 1 ? 'Streak ' + r.streak
    : r.newBest ? 'New best!' : v.drops ? v.drops + (v.drops === 1 ? ' drop' : ' drops') : '';
  return <section className="tag-result" data-win={r.win ? 'yes' : 'no'} aria-labelledby="tag-outcome" role="status">
    {r.win && <div className="tag-party" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /><i /></div>}
    <div className="tag-kicker">
      <strong>{set.promoted && <span>Rank up · </span>}{set.rank}
        {r.credits > 0 && !set.promoted && set.remaining > 0 && <small> · {set.remaining} {set.remaining === 1 ? 'pt' : 'pts'} to rank up</small>}
      </strong>
      <span>{r.credits ? '+' + r.credits + ' credits' : r.why}</span>
    </div>
    {r.credits > 0 && <div className="tag-progress" role="meter" aria-label={set.rank + ' progress'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(set.progress * 100)}>
      <i style={{ width: (set.progress * 100) + '%' }} />
    </div>}
    <h2 id="tag-outcome">{r.win ? 'You win!' : margin > 0 ? 'Lost by ' + money(margin) : 'Bag decides'} <b>{money(r.you)} – {money(r.rival)}</b></h2>
    <div className="tag-line">
      <span>You {set.wins}–{set.losses} {v.driver}</span>
      <strong>{next}</strong>
    </div>
    {r.credits > 0 && <div className="tag-recap">
      <span>+{set.earned} rank {set.earned === 1 ? 'pt' : 'pts'}</span>
      {highlight && <em>{highlight}</em>}
    </div>}
    <div className="tag-actions">
      <button type="button" {...action(exit)}>Free Drive <small>{Math.ceil(r.left)}</small></button>
      <button type="button" data-tag-again {...action(again)} disabled={!here}>{here ? 'Again' : 'Back to the street'}</button>
    </div>
  </section>;
}

// Only blue splashes on the bag holder count. Gold paint slows the Cop.
const Drops = ({ n, robber }: { n: number; robber: boolean }) => <span className="tag-drops" role="img" aria-label={n + ' of 3 splashes on ' + (robber ? 'you' : 'the Robber')}>
  <i data-on={n ? '' : undefined} key={n} /><small>{n}/3 {robber ? 'on you' : 'to pop'}</small>
</span>;

// The one added button, for the right thumb, over GAS: a tap lobs a ball, holding keeps lobbing while the other car is in
// reach, and it holds the gas on. Slide between it and GAS either way. Its ring is the paint left (it refills by itself).
function SplashKey({ v, game }: { v: TagView; game: Game }) {
  const id = useRef<number | null>(null), input = game.input, s = v.splash;
  const over = (e: React.PointerEvent, q: string) => { const b = document.querySelector(q)?.getBoundingClientRect(); return !!b && e.clientX >= b.left - 8 && e.clientX <= b.right + 8 && e.clientY >= b.top - 6 && e.clientY <= b.bottom + 6; };
  const release = () => {
    id.current = null;
    input.setSplash(false);
    input.touch.gas = input.touch.gasFinger;
    document.querySelector('.pedal.gas')?.classList.toggle('down', input.touch.gasFinger);
  };
  const up = (e: React.PointerEvent) => { if (id.current !== e.pointerId) return; release(); };
  // the button goes (the round ended, you parked) with the thumb still on it: no release will reach it, so let go here
  useEffect(() => () => { if (id.current !== null) release(); }, [input]);
  return <button type="button" className="tag-splash" data-splash data-fair={s.fair && s.tank >= 1 ? '' : undefined} data-empty={s.tank < 1 ? '' : undefined} data-role={v.role} aria-label="Splash paint. Also holds the gas"
    style={{ '--tank': Math.round(s.tank * 25) + '%' } as React.CSSProperties} onContextMenu={(e) => e.preventDefault()}
    onPointerDown={(e) => { e.preventDefault(); if (id.current !== null) return; id.current = e.pointerId; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* fine */ } input.setSplash(true); }}
    onPointerMove={(e) => { if (id.current !== e.pointerId) return; const gas = over(e, '.pedal.gas'); if (gas === input.touch.splash) { input.setSplash(!gas); input.touch.gas = gas || input.touch.gasFinger; document.querySelector('.pedal.gas')?.classList.toggle('down', input.touch.gas); } }}
    onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}>
    <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M11 1.5c3.4 4.6 6.2 7.9 6.2 11.3a6.2 6.2 0 0 1-12.4 0C4.8 9.4 7.6 6.1 11 1.5z" fill="currentColor" /><circle cx="19.6" cy="18.4" r="2.6" fill="currentColor" /><circle cx="20" cy="6.5" r="1.7" fill="currentColor" /><circle cx="4" cy="21" r="1.7" fill="currentColor" /></svg>
    <span>Splash</span><small>{s.tank < 1 ? 'Refill' : '+ Gas'}</small>
  </button>;
}

// The numbers have already been earned. Let each bill land at its own score.
function Bills({ cash, mine }: { cash: number; mine: boolean }) {
  return <span className="tag-bills" title={money(cash)} data-side={mine ? 'you' : 'rival'} aria-hidden="true">
    <i>$</i><i>$</i><i>$</i>
  </span>;
}

function Badge({ game, v }: { game: Game; v: TagView }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => game.tagMarks.follow(({ x, y, edge, shown }) => {
    const el = ref.current!;
    el.hidden = !shown;
    el.style.left = 'clamp(var(--pin-l), ' + x + '%, var(--pin-r))';
    el.style.top = 'clamp(var(--pin-t), ' + y + '%, 55%)';
    el.dataset.edge = String(edge);
  }), [game]);
  const s = v.splash, cop = !s.loose && v.role === 'robber', to = s.loose ? s.bagAt : v.rivalAt;
  return <div ref={ref} className="tag-pin" data-far={to && to.metres > 95 ? '' : undefined} data-behind={cop && to && Math.abs(to.turn) > 1.85 ? '' : undefined} data-cop={cop ? '' : undefined} data-ready={s.fair && !s.loose ? '' : undefined}>
    <span>{cop ? <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 13l2-8h14l2 8v6h-3v-2H6v2H3z" fill="currentColor" />
      <path d="M7 7h10l1 4H6zM5 13h4v2H5zm10 0h4v2h-4z" fill="#07306e" />
    </svg> : <Bag />}</span>
    {to && <b data-tag-rival={s.loose ? undefined : ''} title={s.loose ? 'The bag' : cop ? 'The Cop' : 'The Robber'}>
      {cop ? 'Cop ' : ''}{distanceUS(to.metres)}
    </b>}
  </div>;
}

function Arrow({ to }: { to: NonNullable<TagView['rivalAt']> }) {
  return <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" style={{ transform: 'rotate(' + to.turn + 'rad)' }}>
    <path d="M12 1 22 22 12 17 2 22Z" fill="currentColor" /></svg>;
}

function Direction({ to }: { to: NonNullable<TagView['rivalAt']> }) {
  return <><Arrow to={to} />{distanceUS(to.metres)}</>;
}

// Only one instruction. Cancel a lesson as soon as the job changes.
function hint(v: TagView, touch: boolean) {
  const s = v.splash;
  if (s.loose) return s.locked ? 'Bag loose · stay close' : 'Drive over the gold bag';
  if (v.out) return <>{v.ringAt ? <><Arrow to={v.ringAt} /> Back to ring</> : 'Leave the lot'} · {Math.max(1, Math.ceil(TAG.OUT_S - v.out))}s to keep the bag</>;
  if (v.edge && v.lotLeft === null) {
    if (v.turn) {
      const left = v.turn.side === 'left';
      return <><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" style={{ transform: left ? 'scaleX(-1)' : undefined }}>
        <path d="M3 14V9Q3 6 6 6H14M10 2L14 6L10 10" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
      </svg> {left ? 'Left' : 'Right'}{v.turn.metres <= 10 ? ' now' : ' in ' + distanceUS(v.turn.metres)} · keep the bag</>;
    }
    return 'Stay inside the ring · ' + distanceUS(v.edge);
  }
  if (v.wrong) return 'Turn around';
  if (v.lotLeft !== null && v.stashAt) return 'Park for the stash';
  if (v.left <= 6) return (v.role === 'robber' ? 'Keep the bag' : 'Grab the bag') + ' · +' + money(TAG.END_BONUS) + ' at 0:00';
  if (v.line.startsWith('Last 15')) return 'Double cash!';
  if (v.role === 'robber') {
    if (v.t < 2) return touch ? 'Hold SPLASH · drive for cash' : 'Keep moving to earn cash';
    if (v.stashAt && v.stashAt.metres < 85) return 'Park for the stash';
    const d = v.dropAt;
    if (d?.lane && Math.abs(d.turn) < .9 && d.metres > 12) {
      const side = d.offset;
      return Math.abs(side) < 2.2 ? 'Straight for $150' : side < 0 ? '← Steer left for $150' : 'Steer right for $150 →';
    }
    if (s.count === 2) return 'One splash from losing it!';
    if (v.hot && s.count === 1) return 'Dodge the blue paint!';
    return v.hot && s.tank >= 1 && !s.slow ? (touch ? 'Hold SPLASH to slow the Cop' : 'Hold F to slow the Cop') : '';
  }
  if (s.slow) return 'Gold paint slows you down';
  if (v.rivalAt && v.rivalAt.metres > 95) return touch ? 'Hold SPLASH to catch up' : 'Keep driving to catch up';
  if (s.count === 2) return 'One more splash!';
  if (s.count === 1) return 'Two more splashes!';
  if (v.t < 2 || (v.lesson && !s.fair && s.onIt === 0))
    return touch ? 'Hold SPLASH · pop the bag' : 'Hold W · chase the bag';
  if (s.fair && v.grace <= 0) return touch ? '3 splashes pop the bag' : 'Hold F · 3 splashes to pop';
  return '';
}

export const TagHud = forwardRef<TagHandle, { game: Game; touch?: boolean }>(function TagHud({ game, touch = false }, ref) {
  const [v, set] = useState<TagView | null>(() => game.tagState());
  useImperativeHandle(ref, () => ({ update: set }), []);
  if (!v) return null;
  if (v.result) return <Result v={v} here={game.tagHere} again={() => { game.tagAgain(); set(game.tagState()); }} exit={() => { game.endTag(); set(null); }} />;
  const robber = v.role === 'robber', s = v.splash;
  const line = hint(v, touch);
  const moment = s.loose || v.out || v.turn || (v.moment && !v.moment.cash && s.count > 0) ? null : v.moment;
  const drop = robber && !s.loose && !v.out && !v.edge && !v.bonus && v.lotLeft === null ? v.dropAt : null;
  return <>
    {s.onMe > 0 && <div className="tag-view" key={s.onMe} data-by={s.paintFrom} aria-hidden="true"><i /><i /><i /><i /><i /><i /></div>}
    <Badge game={game} v={v} />
    <div className="tag-hud" data-role={v.role} data-assist={v.assist < 0 ? 'left' : v.assist > 0 ? 'right' : undefined} data-zone={v.out || v.edge ? '' : undefined} data-last={v.last ? '' : undefined} role="group" aria-label="Cops & Robbers">
      {v.moment?.cash ? <Bills key={'prize' + v.moment.n} cash={v.moment.cash} mine />
        : v.bank && !v.moment && <Bills key={v.bank.at} cash={v.bank.cash} mine={v.bank.by === 0} />}
      <div className="tag-pill">
        <div className="tag-you"><strong className="tag-role">{s.loose ? s.locked ? 'Bag loose' : 'Grab the bag' : robber ? <>You · Robber <Bag /></> : 'You · Cop'}</strong>
          <b>{money(v.you)}</b>{v.hot && robber && !s.loose && <em>×2</em>}</div>
        <div className="tag-clock"><time>{clock(v.left)}</time>{!s.loose && <Drops n={s.count} robber={robber} />}</div>
        <div className="tag-rival"><strong>{!robber && !s.loose && <Bag />} {v.driver}</strong><b>{money(v.rival)}</b></div>
      </div>
      <div className="tag-row">
        {v.lotLeft !== null && <span data-tag-lot>{v.stashAt ? 'Lot' : 'Leave lot'} {Math.ceil(v.lotLeft)}</span>}
        {v.bonus > 0 && <span data-tag-bonus>Stash +$500 · +0:15</span>}
        {drop && <span data-tag-drop data-lane={drop.lane && Math.abs(drop.turn) < .9 ? '' : undefined}>Cash drop <Direction to={drop} /></span>}
        {robber && v.stashAt && !v.out && !v.turn && !s.loose && <span data-tag-stash>Stash<span> · Diamond Blvd</span> <Direction to={v.stashAt} /></span>}
      </div>
      {moment ? <p className="tag-moment" role="status" key={moment.n} data-good={moment.good ? '' : undefined}>{moment.text}{moment.cash > 0 && <b>+{money(moment.cash)}</b>}</p>
        : line && <p className="tag-line-ws" role="status">{line}</p>}
    </div>
    {touch && !v.foot && <SplashKey v={v} game={game} />}
  </>;
});
