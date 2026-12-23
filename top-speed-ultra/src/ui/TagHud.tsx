import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { Game } from '../game/Game';
import { clock, money } from '../game/copsRobbers';
import './tag-hud.css';

// Cops & Robbers on the HUD: the score pill, your side, the three splashes on the
// bag, an arrow to what matters most (the bag on the road, or the other car: a phone
// has no live mirrors, so the Robber sees where the Cop is here), the Robber's cash drop, a line on the windscreen, the SPLASH button and the paint at the edges
// of your view when you are splashed. It sits where the
// activity guide does, so the speed, map and pedals stay where they are.
// Updated by the HUD's ten-a-second tick, like ActivityHUD.
export type TagView = NonNullable<ReturnType<Game['tagState']>>;
export type TagHandle = { update: (v: TagView | null) => void };

const Bag = () => <svg className="tag-bag" aria-label="has the bag" role="img" width="14" height="14" viewBox="0 0 24 24">
  <path d="M8 3h8l-2.2 4h-3.6zM9.5 8h5c3.2 2.4 5.5 6 5.5 9.2 0 2.6-2 3.8-4.5 3.8h-7C6 21 4 19.8 4 17.2 4 14 6.3 10.4 9.5 8z" fill="currentColor" />
  <path d="M12 11v7M14 12.4c-.6-.6-1.3-.8-2-.8-1.2 0-2 .6-2 1.5 0 2 4 1 4 3 0 .9-.8 1.5-2 1.5-.8 0-1.6-.3-2.1-.9" stroke="#081321" strokeWidth="1.4" fill="none" />
</svg>;

const metres = (m: number) => (m < 1000 ? m + ' m' : (m / 1000).toFixed(1) + ' km');

function Result({ v, here, again, exit }: { v: TagView; here: boolean; again: () => void; exit: () => void }) {
  const r = v.result!;
  return <section className="tag-result" data-win={r.win ? 'yes' : 'no'} aria-labelledby="tag-outcome" role="status">
    <span className="tag-kicker">Cops &amp; Robbers · vs the computer</span>
    <h2 id="tag-outcome">{r.win ? <>You win <b>{money(r.you)}</b> – {money(r.rival)}</> : <>Lost by <b>{money(r.rival - r.you)}</b></>}</h2>
    <p className="tag-line">
      {r.win ? <>Streak {r.streak}</> : <>{money(r.you)} – {money(r.rival)}</>}
      {r.newBest ? <> · New best</> : r.best ? <> · Best {money(r.best)}</> : null}
      {' · '}{r.credits ? '+' + r.credits + ' credits' : r.why}
    </p>
    <div className="tag-actions">
      <button type="button" data-tag-again onClick={again} disabled={!here}>{here ? 'Again' : 'Back to the street'}</button>
      <button type="button" onClick={exit}>Free Drive <small>{Math.ceil(r.left)}</small></button>
    </div>
  </section>;
}

// three drops of paint: how many splashes the bag holder has taken (the third pops the bag)
const Drops = ({ n, robber }: { n: number; robber: boolean }) => <span className="tag-drops" role="img" aria-label={n + ' of 3 splashes on ' + (robber ? 'you' : 'the Robber')}>
  {[0, 1, 2].map((i) => <i key={i} data-on={i < n ? '' : undefined} />)}
</span>;

// The one added button, for the right thumb, over GAS: a tap lobs a ball, holding keeps lobbing while the other car is in
// reach, and it holds the gas on. Slide between it and GAS either way. Its ring is the paint left (it refills by itself).
function SplashKey({ v, game }: { v: TagView; game: Game }) {
  const id = useRef<number | null>(null), input = game.input, s = v.splash;
  const over = (e: React.PointerEvent, q: string) => { const b = document.querySelector(q)?.getBoundingClientRect(); return !!b && e.clientX >= b.left - 8 && e.clientX <= b.right + 8 && e.clientY >= b.top - 6 && e.clientY <= b.bottom + 6; };
  const up = (e: React.PointerEvent) => { if (id.current !== e.pointerId) return; id.current = null; input.setSplash(false); input.touch.gas = input.touch.gasFinger; };
  // the button goes (the round ended, you parked) with the thumb still on it: no release will reach it, so let go here
  useEffect(() => () => { if (id.current !== null) { id.current = null; input.setSplash(false); input.touch.gas = input.touch.gasFinger; } }, [input]);
  return <button type="button" className="tag-splash" data-splash data-fair={s.fair ? '' : undefined} data-empty={s.tank < 1 ? '' : undefined} data-role={v.role} aria-label="Splash paint. Also holds the gas"
    style={{ '--tank': Math.round(s.tank * 25) + '%' } as React.CSSProperties} onContextMenu={(e) => e.preventDefault()}
    onPointerDown={(e) => { e.preventDefault(); if (id.current !== null) return; id.current = e.pointerId; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* fine */ } input.setSplash(true); }}
    onPointerMove={(e) => { if (id.current !== e.pointerId) return; const gas = over(e, '.pedal.gas'); if (gas === input.touch.splash) { input.setSplash(!gas); input.touch.gas = gas; } }}
    onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}>
    <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M11 1.5c3.4 4.6 6.2 7.9 6.2 11.3a6.2 6.2 0 0 1-12.4 0C4.8 9.4 7.6 6.1 11 1.5z" fill="currentColor" /><circle cx="19.6" cy="18.4" r="2.6" fill="currentColor" /><circle cx="20" cy="6.5" r="1.7" fill="currentColor" /><circle cx="4" cy="21" r="1.7" fill="currentColor" /></svg>
    <span>Splash</span>
  </button>;
}

export const TagHud = forwardRef<TagHandle, { game: Game; touch?: boolean }>(function TagHud({ game, touch = false }, ref) {
  const [v, set] = useState<TagView | null>(() => game.tagState());
  useImperativeHandle(ref, () => ({ update: set }), []);
  if (!v) return null;
  if (v.result) return <Result v={v} here={game.tagHere} again={() => { game.tagAgain(); set(game.tagState()); }} exit={() => { game.endTag(); set(null); }} />;
  const robber = v.role === 'robber', s = v.splash;
  const to = s.loose ? s.bagAt : v.rivalAt, drop = robber && !s.loose ? v.dropAt : null;
  const chips = v.hot || v.out > 0 || v.lotLeft !== null;   // (one row on a phone: the side's name goes short beside a chip)
  return <>
    {/* paint at the edges of your view for a second when you are splashed: never over the road ahead (none with reduced motion) */}
    {s.onMe > 0 && <div className="tag-view" key={s.onMe} data-by={robber ? 'cop' : 'robber'} aria-hidden="true"><i /><i /><i /><i /><i /><i /></div>}
    <div className="tag-hud" data-role={v.role} data-last={v.last ? '' : undefined} role="group" aria-label="Cops & Robbers">
      <div className="tag-pill">
        <span className="tag-you">You {v.holder === 0 && !s.loose && <Bag />}<b>{money(v.you)}</b></span>
        <time>{clock(v.left)}</time>
        <span className="tag-rival"><b>{money(v.rival)}</b>{v.holder === 1 && !s.loose && <Bag />} Rival</span>
      </div>
      <div className="tag-row">
        <span className="tag-role">{s.loose ? (s.byMe ? 'Grab the bag' : 'Bag loose') : robber ? (chips ? 'Robber' : 'Robber · Run') : 'Cop · Splash'}</span>
        {!s.loose && <Drops n={s.count} robber={robber} />}
        {v.hot && !s.loose && <span className="tag-hot">Hot ×2</span>}
        {v.out > 0 && <span className="tag-hot">Ring {Math.max(0, Math.ceil(3 - v.out))}</span>}
        {v.lotLeft !== null && <span className="tag-hot" data-tag-lot title="No cash in the lot. The bag goes at 0">{v.stashAt ? 'Lot' : 'Leave lot'} {Math.ceil(v.lotLeft)}</span>}
        {to && <span className="tag-to" data-tag-rival={s.loose ? undefined : ''} data-cop={robber && !s.loose ? (v.hot ? 'near' : '') : undefined} title={s.loose ? 'The bag' : robber ? 'The Cop' : 'The Robber'}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" style={{ transform: 'rotate(' + to.turn + 'rad)' }}>
            <path d="M12 1 22 22 12 17 2 22Z" fill="currentColor" />
          </svg>
          {robber && !s.loose ? 'Cop ' : ''}{metres(to.metres)}
        </span>}
      </div>
      {drop && <div className="tag-row tag-stash" data-tag-drop>
        <span>Cash drop · $150</span>
        <span className="tag-to">
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" style={{ transform: 'rotate(' + drop.turn + 'rad)' }}>
            <path d="M12 1 22 22 12 17 2 22Z" fill="currentColor" />
          </svg>
          {metres(drop.metres)}
        </span>
      </div>}
      {robber && v.stashAt && <div className="tag-row tag-stash" data-tag-stash>
        <span>Stash · Diamond Blvd</span>
        <span className="tag-to" title="The stash: park, get out and grab it">
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" style={{ transform: 'rotate(' + v.stashAt.turn + 'rad)' }}>
            <path d="M12 1 22 22 12 17 2 22Z" fill="currentColor" />
          </svg>
          {metres(v.stashAt.metres)}
        </span>
      </div>}
      {v.bonus > 0 && <div className="tag-row tag-stash" data-tag-bonus><b>Stash +$500 · +0:15</b></div>}
      {v.moment ? <p className="tag-moment" role="status" key={v.moment.n} data-good={v.moment.good ? '' : undefined}>{v.moment.text}{v.moment.cash > 0 && <b>+{money(v.moment.cash)}</b>}</p>
        : v.line && <p className="tag-line-ws" role="status" key={v.line}>{v.line}</p>}
    </div>
    {touch && !v.foot && <SplashKey v={v} game={game} />}
  </>;
});
