// Mara's Counter (section 6.6): cash only. Chosen copies, no chance: today's Common (2 copies) and Rare, this week's
// Epic and Legendary, the same for everyone, each bought once. Cash is earned by driving; gems never buy anything here
// and nothing here buys cash, power or anything in the store.
import type { CounterOfferView, HouseView } from './types';
import { CARD, progressOf, maxCopies } from './catalog';
import { RARITY_NAME } from './oddsView';
import { CardFace } from './Card';
import { cash as fmtCash } from './format';

export function Counter({ view, onBuy, onCard }: { view: HouseView; onBuy: (o: CounterOfferView) => void; onCard: (id: string) => void }) {
  const day = view.counter.filter((o) => o.period === 'day');
  const week = view.counter.filter((o) => o.period === 'week');
  return (
    <div className="h-counter">
      <div className="h-counter-intro">
        <p>Mara puts out the same cards for everyone: a Common and a Rare each day, an Epic and a Legendary each week. You choose the card; there's no chance. Each offer can be bought once, with cash you earn by driving.</p>
        <p className="h-wallet"><span>You have</span> <b>{fmtCash(view.cash)}</b></p>
      </div>
      <section className="h-sec" aria-labelledby="h-today-h">
        <h3 id="h-today-h">Today</h3>
        <ul className="h-offers">{day.map((o) => <Offer key={o.id} o={o} view={view} onBuy={onBuy} onCard={onCard} />)}</ul>
      </section>
      <section className="h-sec" aria-labelledby="h-week-h">
        <h3 id="h-week-h">This week</h3>
        <ul className="h-offers">{week.map((o) => <Offer key={o.id} o={o} view={view} onBuy={onBuy} onCard={onCard} />)}</ul>
      </section>
      <p className="h-fine">New Common and Rare offers each day, new Epic and Legendary offers each Monday. Cash only: gems never buy anything at the Counter.</p>
    </div>
  );
}

function Offer({ o, view, onBuy, onCard }: { o: CounterOfferView; view: HouseView; onBuy: (o: CounterOfferView) => void; onCard: (id: string) => void }) {
  const card = CARD[o.card];
  const st = view.cards[o.card];
  const p = progressOf(card, st);
  const maxed = (st?.copies ?? 0) + (view.pending[o.card] ?? 0) >= maxCopies(card.r);
  const short = view.cash < o.cash;
  const label = o.bought ? 'Bought' : maxed ? 'At its maximum' : short ? `Needs ${fmtCash(o.cash)}` : `Buy · ${fmtCash(o.cash)}`;
  return (
    <li className={'h-offer' + (o.bought ? ' bought' : '')}>
      <button type="button" className="h-offer-card" aria-label={`${card.name}: see the card`} onClick={() => onCard(card.id)}>
        <CardFace id={card.id} name={card.name} r={card.r} fam={card.fam} size="m" lvl={p.lvl} dim={!p.found} />
      </button>
      <div className="h-offer-body">
        <p className="h-offer-what"><b>{o.copies} {o.copies === 1 ? 'copy' : 'copies'}</b> of a {RARITY_NAME[card.r]}</p>
        <p className="h-fine">{p.found ? (p.max ? 'Level 5 already.' : `You have it at level ${p.lvl}: ${p.next!.have} of ${p.next!.need} copies to level ${p.lvl + 1}.`) : 'You haven\'t found it yet: this finds it.'}</p>
        <p className="h-price">{fmtCash(o.cash)}</p>
        <button type="button" className={'btn' + (o.bought || maxed || short ? '' : ' primary')} disabled={o.bought || maxed || short}
          aria-label={o.bought ? `${card.name}: bought` : `${label}: ${o.copies} ${o.copies === 1 ? 'copy' : 'copies'} of ${card.name}`} onClick={() => onBuy(o)}>{label}</button>
      </div>
    </li>
  );
}
