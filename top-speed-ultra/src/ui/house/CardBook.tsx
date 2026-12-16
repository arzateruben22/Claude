// The card book (section 5): 8 collections of 10 cards. Each card: found or not, its level and the copies toward the
// next, its Style (base x level). Finding a whole collection gives 40 gems once: shown as a reward, never as a price.
// A card whose family isn't in the game yet says when it comes and that no crate holds it (R12).
import { useState } from 'react';
import type { HouseView, CardState } from './types';
import { CARDS, CARD, COLLECTIONS, COLLECTION_GEMS, FAMILY_NAME, FAMILY_WHAT, FAMILY_LATER, MAX_STYLE, progressOf, styleBase, crateInfo, FREE_CRATES, oddsCrate, type Card } from './catalog';
import { RARITY_NAME } from './oddsView';
import { CardFace } from './Card';
import { Dialog, Tabs, TabPanel, useIdBase } from './Dialog';
import { Meter } from './Opening';
import { cash as fmtCash, num } from './format';

export function bookStats(view: HouseView) {
  const found = CARDS.filter((c) => (view.cards[c.id]?.lvl ?? 0) > 0).length;
  const style = CARDS.reduce((s, c) => s + progressOf(c, view.cards[c.id]).style, 0);
  return { found, style, collections: view.collections.length };
}

export function CardBook({ view, collection, onCollection, onCard }: {
  view: HouseView; collection: string; onCollection: (id: string) => void; onCard: (id: string) => void;
}) {
  const idBase = useIdBase();
  const s = bookStats(view);
  const col = COLLECTIONS.find((c) => c.id === collection) ?? COLLECTIONS[0];
  const cards = CARDS.filter((c) => c.col === col.id);
  const foundHere = cards.filter((c) => (view.cards[c.id]?.lvl ?? 0) > 0).length;
  const styleHere = cards.reduce((t, c) => t + progressOf(c, view.cards[c.id]).style, 0);
  const rewarded = view.collections.includes(col.id);
  return (
    <div className="h-book">
      <dl className="h-stats">
        <div><dt>Found</dt><dd>{s.found}<small> of {CARDS.length}</small></dd></div>
        <div><dt>Style</dt><dd>{num(s.style)}<small> of {num(MAX_STYLE)}</small></dd></div>
        <div><dt>Collections</dt><dd>{s.collections}<small> of {COLLECTIONS.length}</small></dd></div>
      </dl>
      <div className="h-book-grid">
        <Tabs idBase={idBase} label="Collections" value={col.id} onChange={onCollection} className="h-coltabs"
          tabs={COLLECTIONS.map((c) => {
            const n = CARDS.filter((x) => x.col === c.id && (view.cards[x.id]?.lvl ?? 0) > 0).length;
            return { id: c.id, name: `${c.name}, ${n} of 10 found${view.collections.includes(c.id) ? ', complete' : ''}`, label: <><span>{c.name}</span><small>{n}/10</small></> };
          })} />
        <TabPanel idBase={idBase} id={col.id} className="h-colpanel">
          <div className="h-colhead">
            <div>
              <h3>{col.name}</h3>
              <p className="h-sub">{foundHere} of 10 found · Style {styleHere}</p>
            </div>
            <p className={'h-reward' + (rewarded ? ' got' : '')}>
              {rewarded ? <><b>Collection found</b><span>{COLLECTION_GEMS} gems received</span></> : <><b>Reward: {COLLECTION_GEMS} gems</b><span>once, for finding all 10</span></>}
            </p>
          </div>
          <ul className="h-cards">
            {cards.map((c) => <li key={c.id}><CardTile card={c} st={view.cards[c.id]} live={view.live.includes(c.id)} onCard={onCard} /></li>)}
          </ul>
        </TabPanel>
      </div>
    </div>
  );
}

function CardTile({ card, st, live, onCard }: { card: Card; st?: CardState; live: boolean; onCard: (id: string) => void }) {
  const p = progressOf(card, st);
  const what = p.found
    ? p.max ? 'level 5, maxed' : `level ${p.lvl}, ${p.next!.have} of ${p.next!.need} copies to level ${p.lvl + 1}${p.next!.ready ? ', ready to level up' : ''}`
    : live ? 'not found yet' : 'not in the game yet';
  return (
    <button type="button" className={'h-tile' + (p.found ? '' : ' unfound') + (p.next?.ready ? ' ready' : '')} aria-label={`${card.name}, ${RARITY_NAME[card.r]} ${FAMILY_NAME[card.fam].toLowerCase()}, ${what}`} onClick={() => onCard(card.id)}>
      <CardFace id={card.id} name={card.name} r={card.r} fam={card.fam} size="s" lvl={p.lvl} dim={!p.found} />
      <span className="h-tile-foot" aria-hidden="true">
        {p.found ? p.max ? <span className="h-tile-max">Max</span> : <>
          <Meter have={p.next!.have} need={p.next!.need} label="" />
          <span>{p.next!.ready ? 'Level up' : `${p.next!.have}/${p.next!.need}`}</span>
        </> : <span className="h-tile-nf">{live ? 'Not found' : 'Coming later'}</span>}
      </span>
    </button>
  );
}

export function CardDetail({ id, view, onClose, onLevelUp, msg }: { id: string; view: HouseView; onClose: () => void; onLevelUp: (id: string) => void; msg?: string }) {
  const card = CARD[id];
  const p = progressOf(card, view.cards[id]);
  const live = view.live.includes(id);
  const crates = FREE_CRATES.filter((k) => { const d = oddsCrate(k); return (!d.families || d.families.includes(card.fam)) && d.draws.some(([, o]) => o[card.r] > 0); });
  const offer = view.counter.find((o) => o.card === id && !o.bought);
  const short = p.next && !p.next.ready ? p.next.need - p.next.have : 0;
  const canPay = p.next ? view.cash >= p.next.cash : false;
  return (
    <Dialog label={card.name} className="h-card-dlg" onClose={onClose}>
      <header className="h-dlg-head">
        <div>
          <p className="eyebrow">{RARITY_NAME[card.r]} · {FAMILY_NAME[card.fam]} · {COLLECTIONS.find((c) => c.id === card.col)!.name}</p>
          <h2 className="h-dlg-title">{card.name}</h2>
        </div>
        <button type="button" className="h-x" aria-label="Close" onClick={onClose} data-autofocus><span aria-hidden="true">×</span></button>
      </header>
      <div className="h-dlg-body h-detail">
        <CardFace id={card.id} name={card.name} r={card.r} fam={card.fam} size="l" lvl={p.lvl} dim={!p.found} named={false} />
        <div className="h-detail-text">
          <p>{FAMILY_WHAT[card.fam]}{card.feature ? ` House feature: ${card.feature}.` : ''}</p>
          {!live && <p className="h-note">{FAMILY_LATER[card.fam]} Until then no crate holds it and the Counter doesn't offer it.</p>}
          <dl className="h-kv">
            <div><dt>Level</dt><dd>{p.found ? `${p.lvl} of 5` : 'Not found'}<span className="h-lvpips" aria-hidden="true">{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= p.lvl ? 'on' : ''} />)}</span></dd></div>
            <div><dt>Copies</dt><dd>{p.found ? `${p.copies} held` : 'None yet'}</dd></div>
            <div><dt>Style</dt><dd>{p.style} <small>({styleBase(card.r)} a level)</small></dd></div>
          </dl>
          {p.found && p.next && (
            <div className="h-levelup">
              <div className="h-meter-row">
                <Meter have={p.next.have} need={p.next.need} label={`${p.next.have} of ${p.next.need} copies for level ${p.lvl + 1}`} />
                <span>{p.next.have} / {p.next.need} copies for level {p.lvl + 1}</span>
              </div>
              <button type="button" className="btn primary" disabled={!p.next.ready || !canPay} onClick={() => onLevelUp(id)}>Level up · {fmtCash(p.next.cash)}</button>
              <p className="h-fine">{!p.next.ready ? `${short} more ${short === 1 ? 'copy' : 'copies'} for level ${p.lvl + 1}.` : !canPay ? `Needs ${fmtCash(p.next.cash)}; you have ${fmtCash(view.cash)}. Cash is earned by driving.` : `Level ${p.lvl + 1} adds ${styleBase(card.r)} Style${p.lvl + 1 === 2 ? ' and a second colourway' : p.lvl + 1 === 3 ? ' and a detail' : p.lvl + 1 === 4 ? ' and a third colourway' : ' and the gold-leaf finish'}.`}</p>
            </div>
          )}
          {p.max && <p className="h-note">Level 5, gold leaf: at its maximum, so it has left every crate's pool. Its draws go to cards you can still use.</p>}
          {msg && <p className="good" role="status">{msg}</p>}
          {live && <p className="h-fine">Comes in: {crates.map((k) => crateInfo(k).name).join(', ')}.{offer ? ` On Mara's Counter ${offer.period === 'day' ? 'today' : 'this week'}: ${offer.copies} ${offer.copies === 1 ? 'copy' : 'copies'} for ${fmtCash(offer.cash)}.` : ''}</p>}
        </div>
      </div>
      <div className="h-dlg-foot"><button type="button" className="btn" onClick={onClose}>Close</button></div>
    </Dialog>
  );
}

export function useCollection(initial?: string) { return useState(initial ?? COLLECTIONS[0].id); }
