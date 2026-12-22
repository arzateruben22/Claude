import { forwardRef, useImperativeHandle, useState } from 'react';
import type { Game } from '../game/Game';
import { clock, money } from '../game/copsRobbers';
import './tag-hud.css';

// Cops & Robbers on the HUD: the score pill, your side, and one arrow to what
// matters (the Cop to the cash drop, or to the Robber). It sits where the
// activity guide does, so the speed, map and pedals stay where they are.
// Updated by the HUD's ten-a-second tick, like ActivityHUD.
export type TagView = NonNullable<ReturnType<Game['tagState']>>;
export type TagHandle = { update: (v: TagView | null) => void };

const Bag = () => <svg className="tag-bag" aria-label="has the bag" role="img" width="14" height="14" viewBox="0 0 24 24">
  <path d="M8 3h8l-2.2 4h-3.6zM9.5 8h5c3.2 2.4 5.5 6 5.5 9.2 0 2.6-2 3.8-4.5 3.8h-7C6 21 4 19.8 4 17.2 4 14 6.3 10.4 9.5 8z" fill="currentColor" />
  <path d="M12 11v7M14 12.4c-.6-.6-1.3-.8-2-.8-1.2 0-2 .6-2 1.5 0 2 4 1 4 3 0 .9-.8 1.5-2 1.5-.8 0-1.6-.3-2.1-.9" stroke="#081321" strokeWidth="1.4" fill="none" />
</svg>;

const metres = (m: number) => (m < 1000 ? m + ' m' : (m / 1000).toFixed(1) + ' km');

function Result({ v, again, exit }: { v: TagView; again: () => void; exit: () => void }) {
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
      <button type="button" data-tag-again onClick={again}>Again</button>
      <button type="button" onClick={exit}>Free Drive <small>{Math.ceil(r.left)}</small></button>
    </div>
  </section>;
}

export const TagHud = forwardRef<TagHandle, { game: Game }>(function TagHud({ game }, ref) {
  const [v, set] = useState<TagView | null>(() => game.tagState());
  useImperativeHandle(ref, () => ({ update: set }), []);
  if (!v) return null;
  if (v.result) return <Result v={v} again={() => { game.tagAgain(); set(game.tagState()); }} exit={() => { game.endTag(); set(null); }} />;
  const robber = v.role === 'robber';
  const to = robber ? v.dropAt : v.rivalAt;
  return <div className="tag-hud" data-role={v.role} data-last={v.last ? '' : undefined} role="group" aria-label="Cops & Robbers">
    <div className="tag-pill">
      <span className="tag-you">You {v.holder === 0 && <Bag />}<b>{money(v.you)}</b></span>
      <time>{clock(v.left)}</time>
      <span className="tag-rival"><b>{money(v.rival)}</b>{v.holder === 1 && <Bag />} Rival</span>
    </div>
    <div className="tag-row">
      <span className="tag-role">{robber ? 'Robber · Run' : 'Cop · Catch'}</span>
      {v.hot && <span className="tag-hot">Hot ×2</span>}
      {v.out > 0 && <span className="tag-hot">Ring {Math.max(0, Math.ceil(3 - v.out))}</span>}
      {v.lotLeft !== null && <span className="tag-hot" data-tag-lot title="No cash in the lot. The bag goes at 0">{v.stashAt ? 'Lot' : 'Leave lot'} {Math.ceil(v.lotLeft)}</span>}
      {to && <span className="tag-to" title={robber ? 'Cash drop' : 'Robber'}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" style={{ transform: 'rotate(' + to.turn + 'rad)' }}>
          <path d="M12 1 22 22 12 17 2 22Z" fill="currentColor" />
        </svg>
        {robber ? '$ ' : ''}{metres(to.metres)}
      </span>}
    </div>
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
  </div>;
});
