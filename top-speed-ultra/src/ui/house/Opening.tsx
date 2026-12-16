// Opening a crate (section 6, section 10.1): its cards turn over one at a time, in the order they were drawn when the
// crate was earned. Every card turns the same way, whatever its rarity: no glow or shake before a rare one, no slower
// turn, no spinning reel, no "so close", no sound cue, nothing about what else could have come. The rarity shows on
// the card's frame once it is face up. A duplicate says how far it takes the card toward its next level.
// Reduced motion (the device's setting, or the game's): no turning at all; every card is listed at once.
import { useEffect, useRef, useState } from 'react';
import type { CardState, CrateKind, Draw, Rarity } from './types';
import { CARD, PARTS, crateInfo, progressOf, type Card } from './catalog';
import { RARITY_NAME } from './oddsView';
import { CardFace, CardBack, CrateIcon } from './Card';
import { Dialog } from './Dialog';
import { day } from './format';

export interface OpeningData { crate: CrateKind; draws: Draw[]; before: Readonly<Record<string, CardState>>; earnedAt?: number }
interface Shown { i: number; card?: Card; parts?: Rarity; isNew: boolean; st: CardState }

/** each draw with the card's state after it (copies counted through the crate, so two of a card read 1 then 2) */
export function walk(data: OpeningData): Shown[] {
  const st: Record<string, CardState> = {};
  return data.draws.map((d, i) => {
    if ('parts' in d) return { i, parts: d.parts, isNew: false, st: { copies: 0, lvl: 0 } };
    const card = CARD[d.card];
    const prev = st[d.card] ?? data.before[d.card] ?? { copies: 0, lvl: 0 };
    const isNew = prev.lvl === 0;
    const next: CardState = { copies: prev.copies + 1, lvl: (prev.lvl || 1) as CardState['lvl'] };
    st[d.card] = next;
    return { i, card, isNew, st: next };
  });
}

export function Opening({ data, reducedMotion, step, onClose, onOdds }: {
  data: OpeningData; reducedMotion: boolean; step?: number; onClose: () => void; onOdds: () => void;
}) {
  const list = walk(data);
  const total = list.length;
  const [shown, setShown] = useState(() => (reducedMotion ? total : Math.max(1, Math.min(total, step ?? 1))));
  const all = reducedMotion || shown >= total;
  const [listed, setListed] = useState(reducedMotion);
  const next = useRef<HTMLButtonElement>(null);
  const name = crateInfo(data.crate).name;
  useEffect(() => { if (!listed) next.current?.focus({ preventScroll: true }); }, [shown, listed]);
  const cur = list[shown - 1];

  return (
    <Dialog label={`Opening your ${name}`} className={'h-open' + (reducedMotion ? ' still' : '')} onClose={onClose}>
      <header className="h-dlg-head">
        <CrateIcon kind={data.crate} size={44} />
        <div>
          <p className="eyebrow">{data.earnedAt ? `Earned ${day(data.earnedAt)} · sealed then` : 'Opened at once'}</p>
          <h2 className="h-dlg-title">{name}</h2>
          <p className="h-sub">{total === 1 ? '1 card' : `${total} cards`}, in the order they were drawn</p>
        </div>
        <button type="button" className="btn slim" onClick={onOdds}>Odds</button>
      </header>

      {!listed ? (
        <div className="h-open-stage">
          <p className="h-open-count" aria-hidden="true">Card {shown} of {total}</p>
          <ol className="h-pips" aria-hidden="true">{list.map((s) => <li key={s.i} className={s.i < shown ? `on r-${s.card?.r ?? s.parts}` : ''} />)}</ol>
          <div className="h-open-card">
            <div key={shown} className={'h-flip' + (reducedMotion ? '' : ' go')}><Reveal s={cur} size="l" /></div>
            {shown < total && !reducedMotion && <div className="h-open-next" aria-hidden="true"><CardBack size="m" /></div>}
          </div>
          <div className="h-open-info" aria-live="polite" aria-atomic="true"><Info s={cur} total={total} /></div>
          <div className="h-open-acts">
            {!all && <button type="button" className="btn" onClick={() => { setShown(total); setListed(true); }}>Show all</button>}
            {!all
              ? <button ref={next} type="button" className="btn primary" onClick={() => setShown((n) => n + 1)}>Next card</button>
              : <button ref={next} type="button" className="btn primary" onClick={() => setListed(true)}>See all {total}</button>}
          </div>
        </div>
      ) : (
        <div className="h-dlg-body">
          <p className="h-fine" role="status">{total === 1 ? 'Your card' : `All ${total} cards`}, in the order they were drawn.</p>
          <ol className="h-open-list">
            {list.map((s) => <li key={s.i}><Reveal s={s} size="s" /><Info s={s} total={total} short /></li>)}
          </ol>
        </div>
      )}
      {listed && <div className="h-dlg-foot"><button type="button" className="btn primary" data-autofocus onClick={onClose}>Done</button></div>}
    </Dialog>
  );
}

function Reveal({ s, size }: { s: Shown; size: 's' | 'm' | 'l' }) {
  if (s.parts) return (
    <span className={`hcard parts s-${size}`}>
      <span className="hcard-frame"><span className="hcard-art"><span className="hcard-ph"><svg className="h-glyph" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="9" fill="none" stroke="currentColor" strokeWidth="2.2" /><path d="M24 8v6M24 34v6M8 24h6M34 24h6M12.7 12.7l4.2 4.2M31.1 31.1l4.2 4.2M12.7 35.3l4.2-4.2M31.1 16.9l4.2-4.2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg><b>Spare Parts</b></span></span></span>
      <span className="hcard-name"><b>+{PARTS[s.parts]} Spare Parts</b><i>from a {RARITY_NAME[s.parts]} draw</i></span>
    </span>
  );
  const c = s.card!;
  return <CardFace id={c.id} name={c.name} r={c.r} fam={c.fam} size={size} lvl={s.st.lvl} />;
}

function Info({ s, total, short }: { s: Shown; total: number; short?: boolean }) {
  if (s.parts) return (
    <p className="h-open-line">
      {!short && <span className="sr">Card {s.i + 1} of {total}: </span>}
      <b>Spare Parts</b>{short ? '' : `: nothing was left at or below ${RARITY_NAME[s.parts]} for you, so this draw gave ${PARTS[s.parts]} Spare Parts. They buy a copy of a card you choose at the Workbench (house level 3).`}
    </p>
  );
  const c = s.card!, p = progressOf(c, s.st);
  return (
    <div className="h-open-line">
      <p>{!short && <span className="sr">Card {s.i + 1} of {total}: </span>}<b>{c.name}</b>, {RARITY_NAME[c.r]} {c.fam}{s.isNew ? <em className="h-new">New</em> : <em className="h-dup">+1 copy</em>}</p>
      {p.max ? <p className="h-fine">Level 5: at its maximum.</p> : p.next && (
        <div className="h-meter-row">
          <Meter have={p.next.have} need={p.next.need} label={`${p.next.have} of ${p.next.need} copies for level ${p.lvl + 1}`} />
          <span>{p.next.ready ? `Ready for level ${p.lvl + 1}` : `${p.next.have} / ${p.next.need} to level ${p.lvl + 1}`}</span>
        </div>
      )}
    </div>
  );
}

export function Meter({ have, need, label }: { have: number; need: number; label: string }) {
  return (
    <span className={'h-meter' + (have >= need ? ' full' : '')} role="meter" aria-valuemin={0} aria-valuemax={need} aria-valuenow={have} aria-label={label}>
      <i style={{ width: `${Math.min(100, (100 * have) / Math.max(1, need))}%` }} />
    </span>
  );
}
