// The preview page for the house's slice 3 screens (not the game): every screen, both looks, with fixture data.
//   ?fx=new|mid|legendary|empty     the player (fixtures.ts); no fx: the page's contents
//   &look=retro|ultra               the game's look (Retro is the default, as in the game)
//   &tab=crates|book|counter        the house's tab;  &col=<collection id> the card book's collection
//   &odds=<crate>[&uid=<n>][&otab=odds|yours|holds]   the odds sheet open (from a held crate when uid is given)
//   &card=<card id>                 a card's page open
//   &open=<uid>|mara[&step=<n>]     open a ready crate (or a Mara's Box) as the page loads, on card n
//   &scroll=mailbox|porch           scroll the crate area there
//   &rm=1 | rm=0                    the game's reduced-motion setting on or off (default: the device's)
import { StrictMode, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HouseScreens, type HouseInitial } from '../HouseScreens';
import type { CrateKind, HouseTab, Look } from '../types';
import type { OddsTab } from '../OddsSheet';
import { FREE_CRATES, COLLECTIONS, crateInfo } from '../catalog';
import { FixtureAdapter, FIXTURES, FIXTURE_NAME, type FixtureId } from './fixtures';
import '../../styles.css';
import './preview.css';

const q = new URLSearchParams(location.search);
const look: Look = q.get('look') === 'ultra' ? 'ultra' : 'retro';
// the game's attributes: App.tsx sets <html data-look> from the graphics choice (Retro: the futuristic 'ultra' look,
// Ultra: the realistic 'hd' look) and data-car from the car (the Rossini GT, the starter)
document.documentElement.dataset.look = look === 'ultra' ? 'hd' : 'ultra';
document.documentElement.dataset.car = q.get('car') ?? 'rossini-gt';
const fx = q.get('fx') as FixtureId | null;

function initial(): HouseInitial {
  const i: HouseInitial = {};
  const tab = q.get('tab');
  if (tab === 'crates' || tab === 'book' || tab === 'counter') i.tab = tab as HouseTab;
  if (q.get('col')) i.collection = q.get('col')!;
  const odds = q.get('odds');
  if (odds && (FREE_CRATES as readonly string[]).includes(odds)) {
    i.odds = { crate: odds as CrateKind, uid: q.has('uid') ? Number(q.get('uid')) : undefined, tab: (q.get('otab') as OddsTab | null) ?? undefined };
  }
  if (q.get('card')) i.card = q.get('card')!;
  const open = q.get('open');
  if (open) i.open = open === 'mara' ? 'mara' : Number(open);
  if (q.has('step')) i.step = Number(q.get('step'));
  const sc = q.get('scroll');
  if (sc === 'mailbox' || sc === 'porch') i.scrollTo = sc;
  return i;
}

function Preview({ id }: { id: FixtureId }) {
  const adapter = useMemo(() => new FixtureAdapter(id), [id]);
  const [open, setOpen] = useState(true);
  const rm = q.get('rm');
  return (
    <div className="app" data-skin={look}>
      <div className="pv-scene" aria-hidden="true" />
      {open
        ? <HouseScreens adapter={adapter} look={look} onClose={() => setOpen(false)} initial={initial()} reducedMotion={rm === '1' ? true : rm === '0' ? false : undefined} />
        : <div className="pv-closed"><div><p>Closed. In the game, Done returns to the Lifestyle menu.</p>
            <button type="button" className="btn primary" autoFocus onClick={() => setOpen(true)}>Open the house again</button></div></div>}
    </div>
  );
}

function Contents() {
  const link = (p: Record<string, string>) => '?' + new URLSearchParams({ look, ...p }).toString();
  const other = look === 'retro' ? 'ultra' : 'retro';
  return (
    <div className="app" data-skin={look}>
      <div className="pv-scene" aria-hidden="true" />
      <div className="pv-index">
        <main>
          <h1>The house: slice 3 screens</h1>
          <p>The preview page (not the game): the crate area, an opening, the odds sheet, the card book and Mara's Counter, with fixture players. Look: {look === 'retro' ? 'Retro' : 'Ultra'} (<a href={`?look=${other}`}>switch to {other === 'retro' ? 'Retro' : 'Ultra'}</a>).</p>
          {FIXTURES.map((f) => (
            <section key={f}>
              <h2>{FIXTURE_NAME[f]}</h2>
              <ul>
                <li><a href={link({ fx: f })}>Crates</a></li>
                <li><a href={link({ fx: f, tab: 'book' })}>Card book</a></li>
                <li><a href={link({ fx: f, tab: 'counter' })}>Mara's Counter</a></li>
                {f === 'legendary' && <li><a href={link({ fx: f, open: '1' })}>Open the Legend Crate</a> · <a href={link({ fx: f, open: '1', rm: '1' })}>with reduced motion</a></li>}
                {f === 'mid' && <li><a href={link({ fx: f, scroll: 'mailbox' })}>The mailbox</a> · <a href={link({ fx: f, odds: 'heat', uid: '9' })}>the Heat Crate's odds</a> · <a href={link({ fx: f, odds: 'weekly', uid: '8', otab: 'yours' })}>the Weekly Crate's odds for you</a></li>}
                {f === 'new' && <li><a href={link({ fx: f, open: 'mara' })}>Open Mara's Box</a> · <a href={link({ fx: f, odds: 'road', uid: '1' })}>the Road Crate's odds</a></li>}
              </ul>
            </section>
          ))}
          <section>
            <h2>Every crate's odds sheet (mid player)</h2>
            <ul>{FREE_CRATES.map((k) => <li key={k}><a href={link({ fx: 'mid', odds: k })}>{crateInfo(k).name}</a></li>)}</ul>
          </section>
          <section>
            <h2>The card book by collection (mid player)</h2>
            <ul>{COLLECTIONS.map((c) => <li key={c.id}><a href={link({ fx: 'mid', tab: 'book', col: c.id })}>{c.name}</a></li>)}</ul>
          </section>
        </main>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>{fx && (FIXTURES as readonly string[]).includes(fx) ? <Preview id={fx} /> : <Contents />}</StrictMode>,
);
