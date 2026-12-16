// The odds sheet (PROJECT_OC_HOUSE.md section 6.5; App Store guideline 3.1.1): reachable from every crate, free or
// earned, wherever it appears. Three tabs:
//   Odds         the crate's table: every chance per draw, by rarity and per card, with the odds version and date
//   Your odds    every card's chance for you now (maxed cards gone, roll-down and Spare Parts said in a sentence) and
//                your pity counters
//   What it holds  the expected cards by rarity and the chance of at least one Epic or Legendary
// The numbers come from oddsView.ts, the same lines `node tests/house-sim.mjs --odds` prints (tests/house-ui-odds.mjs).
// Slice 3 prices nothing in gems, so the "worth at chosen-copy prices" column waits for slices 5 to 6.
import { useMemo, useState } from 'react';
import type { CrateKind, HeldCrateView, HouseView, Rarity } from './types';
import { RARITIES } from './types';
import { oddsView, fmtPct, RARITY_NAME } from './oddsView';
import { oddsCrate, livePool, PITY, PARTS, CARD, FAMILY_NAME, maxCopies } from './catalog';
import { CrateIcon, RarityChip } from './Card';
import { Dialog, Tabs, TabPanel, useIdBase } from './Dialog';
import { unlockTime, day, num } from './format';

export type OddsTab = 'odds' | 'yours' | 'holds';
const SOURCE: Record<CrateKind, string> = {
  mara: 'Free from Mara\'s shop downstairs, one every 4 hours.',
  road: 'Free: earned by driving (15 active miles).',
  chrome: 'Free: earned by driving, the Season Road and lived-in weeks.',
  heat: 'Free: a Pursuit run to Heat 4, once a day.',
  boulevard: 'Free: the daily venue goal and each passport rung.',
  weekly: 'Free: the weekly challenge.',
  legend: 'Free: earned by driving (1 in 20 drive crates) and the Season Road.',
};

export function OddsSheet({ crate, held, view, tab: tab0 = 'odds', onClose }: {
  crate: CrateKind; held?: HeldCrateView; view: HouseView; tab?: OddsTab; onClose: () => void;
}) {
  const [tab, setTab] = useState<OddsTab>(tab0);
  const idBase = useIdBase();
  const def = oddsCrate(crate);
  const version = view.odds.version[crate];
  const general = useMemo(() => oddsView(def, livePool(view.live), { version, date: view.odds.date }), [crate, view]);
  const yours = useMemo(() => oddsView(def, livePool(view.live, view.cards, view.pending), { version, date: view.odds.date, pity: { ...view.pity, rule: PITY } }), [crate, view]);
  const v = general;
  const fams = def.families ? def.families.map((f) => FAMILY_NAME[f as keyof typeof FAMILY_NAME].toLowerCase() + 's').join(', ').replace(/, ([^,]*)$/, ' and $1') : null;
  const sealedOther = held && held.oddsVersion !== version;

  return (
    <Dialog label={`${v.name} odds`} className="h-odds" onClose={onClose}>
      <header className="h-dlg-head">
        <CrateIcon kind={crate} size={48} />
        <div>
          <p className="eyebrow">Odds · version {version}</p>
          <h2 className="h-dlg-title">{v.name}</h2>
          <p className="h-sub">{v.draws === 1 ? '1 card' : `${v.draws} cards`} · {unlockTime(v.mins)} · {SOURCE[crate]}</p>
        </div>
        <button type="button" className="h-x" aria-label="Close the odds" onClick={onClose} data-autofocus><span aria-hidden="true">×</span></button>
      </header>
      <Tabs idBase={idBase} label="Odds sheet" value={tab} onChange={setTab} className="h-subtabs"
        tabs={[{ id: 'odds', label: 'Odds' }, { id: 'yours', label: 'Your odds' }, { id: 'holds', label: 'What it holds' }]} />

      <div className="h-dlg-body">
        <p className="h-version">Odds version <b>{version}</b>, dated <b>{view.odds.date}</b>. Every chance is per draw. {held && !sealedOther && <>This crate was sealed under these odds on {day(held.earnedAt)}.</>}</p>
        {sealedOther && <p className="h-note" role="note">This crate was sealed on {day(held!.earnedAt)} under odds version {held!.oddsVersion}: its cards were chosen then. The odds below are today's.</p>}
        {held && !sealedOther && <p className="h-fine">Its cards were chosen when you earned it. Opening it sooner or later never changes them.</p>}

        {tab === 'odds' && <TabPanel idBase={idBase} id="odds">
          {v.empty ? <p className="h-note">No card in this crate's pool is in the game yet{fams ? ` (it holds ${fams} only)` : ''}. It can't be earned until there is one.</p> : <>
            <div className="h-tablewrap">
              <table className="h-table">
                <caption>{v.name}: the chance of each rarity on a draw, and of each card of it</caption>
                <thead><tr><th scope="col">Draw</th>{RARITIES.map((r) => <th key={r} scope="col"><RarityChip r={r} /></th>)}</tr></thead>
                <tbody>
                  {v.rows.map((row) => (
                    <tr key={row.first}>
                      <th scope="row">{row.n === 1 ? `Draw ${row.first}` : `Draws ${row.first} to ${row.last}`}</th>
                      {RARITIES.map((r) => (
                        <td key={r} className={row.odds[r] ? '' : 'zero'}>
                          <b>{row.text.odds[r]}</b>
                          <small>{row.perCard[r] == null ? (row.odds[r] ? 'no card yet' : '') : `${row.text.perCard[r]} each`}{row.newLegend && r === 'L' ? ', one you lack first' : ''}</small>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="h-facts">
              <li>At least one Epic or Legendary: <b>{(100 * v.pEpicPlus).toFixed(1)}%</b></li>
              <li>At least one Legendary: <b>{(100 * v.pLegend).toFixed(1)}%</b></li>
              <li>From {num(RARITIES.reduce((s, r) => s + v.pool[r], 0))} cards in the game now{fams ? ` (${fams} only)` : ''}: {RARITIES.map((r) => `${v.pool[r]} ${RARITY_NAME[r]}`).join(', ')}.</li>
            </ul>
          </>}
          <PoolRules />
        </TabPanel>}

        {tab === 'yours' && <TabPanel idBase={idBase} id="yours">
          {yours.pity && (yours.pity.applies
            ? <p className="h-pity">{yours.pity.first === 'L' ? <>Your next crate of 3 or more draws starts with a <b>Legendary</b>.</> : yours.pity.first === 'E' ? <>Your next crate of 3 or more draws starts with an <b>Epic</b>.</> : <>Epic or better guaranteed in <b>{yours.pity.epicIn}</b> crates. Legendary guaranteed in <b>{yours.pity.legendIn}</b> crates.</>} <span>(Counting crates of 3 or more draws.)</span></p>
            : <p className="h-pity">{v.name} has {v.draws === 1 ? 'one draw' : `${v.draws} draws`}: it doesn't count toward pity. Epic or better is guaranteed in <b>{yours.pity.epicIn}</b> crates of 3 or more draws, a Legendary in <b>{yours.pity.legendIn}</b>.</p>)}
          {yours.notes.map((t) => <p key={t} className="h-note">{t}</p>)}
          {yours.empty ? <p className="h-note">No card in this crate's pool is in the game yet.</p> : <YourTable v={yours} view={view} />}
        </TabPanel>}

        {tab === 'holds' && <TabPanel idBase={idBase} id="holds">
          {v.empty ? <p className="h-note">No card in this crate's pool is in the game yet.</p> : <>
            <div className="h-tablewrap">
              <table className="h-table compact">
                <caption>{v.name}: the cards you can expect, on average, per crate</caption>
                <thead><tr><th scope="col">Rarity</th><th scope="col">Expected copies</th><th scope="col">For you now</th></tr></thead>
                <tbody>
                  {RARITIES.map((r) => (
                    <tr key={r}><th scope="row"><RarityChip r={r} /></th><td>{v.expected[r].toFixed(v.expected[r] >= 1 ? 2 : 3)}</td><td>{expectedYours(yours, r)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="h-facts">
              <li>Every crate holds {v.draws === 1 ? 'one card' : `${v.draws} cards`}: one copy per draw.</li>
              <li>At least one Epic or Legendary: <b>{(100 * v.pEpicPlus).toFixed(1)}%</b>. At least one Legendary: <b>{(100 * v.pLegend).toFixed(1)}%</b>.</li>
              <li>A draw with nothing left at or below its rarity gives Spare Parts instead (Common {PARTS.C}, Rare {PARTS.R}, Epic {PARTS.E}, Legendary {PARTS.L}): at the Workbench (house level 3) they buy a copy of a card you choose.</li>
            </ul>
          </>}
        </TabPanel>}
      </div>
      <div className="h-dlg-foot"><button type="button" className="btn" onClick={onClose}>Close</button></div>
    </Dialog>
  );
}

/** the expected copies of a rarity for this player (after roll-down), and Spare Parts */
function expectedYours(v: ReturnType<typeof oddsView>, r: Rarity): string {
  let e = 0;
  v.cards.filter((c) => c.r === r).forEach((c) => { v.rows.forEach((row, gi) => { e += row.n * c.perDraw[gi] / 100; }); });
  return e.toFixed(e >= 1 ? 2 : 3);
}

function YourTable({ v, view }: { v: ReturnType<typeof oddsView>; view: HouseView }) {
  const multi = v.rows.length > 1;
  const rows = [...v.cards].sort((a, b) => 'LERC'.indexOf(a.r) - 'LERC'.indexOf(b.r) || a.name.localeCompare(b.name));
  const parts = v.rows.some((_, gi) => v.partsRow[gi] > 0);
  return (
    <div className="h-tablewrap tall">
      <table className="h-table cards">
        <caption>{v.name}: each card's chance for you, per draw and in the whole crate</caption>
        <thead><tr>
          <th scope="col">Card</th>
          {v.rows.map((row) => <th key={row.first} scope="col">{multi ? (row.n === 1 ? `Draw ${row.first}` : `Draws ${row.first}–${row.last}`) : 'Per draw'}</th>)}
          <th scope="col">In this crate</th>
        </tr></thead>
        <tbody>
          {rows.map((c) => {
            const st = view.cards[c.id];
            const maxed = (st?.copies ?? 0) >= maxCopies(c.r);
            return (
              <tr key={c.id} className={`r-${c.r}`}>
                <th scope="row"><span className={`h-dot r-${c.r}`} aria-hidden="true">{c.r}</span>{c.name}<span className="sr">, {RARITY_NAME[c.r]}</span>{!st?.lvl && <small> new</small>}{maxed && <small> maxed</small>}<span className="h-cardfam">{FAMILY_NAME[CARD[c.id].fam]}</span></th>
                {c.perDraw.map((p, gi) => <td key={gi}>{p ? fmtPct(p) : '–'}</td>)}
                <td>{fmtPct(100 * c.perCrate)}</td>
              </tr>
            );
          })}
          {parts && <tr><th scope="row">Spare Parts<span className="h-cardfam">nothing left at or below</span></th>{v.partsRow.map((p, gi) => <td key={gi}>{p ? fmtPct(p) : '–'}</td>)}<td /></tr>}
        </tbody>
      </table>
    </div>
  );
}

function PoolRules() {
  return (
    <details className="h-rules">
      <summary>How a draw works</summary>
      <ol>
        <li>One copy per draw.</li>
        <li>A card at its maximum leaves the pool, counting copies already sealed in crates you hold. A duplicate is never wasted: it counts toward the card's next level.</li>
        <li>A draw rolls its rarity, then its card. If that rarity has no card you can still use, the draw becomes the next rarity down that has one. It never rolls up.</li>
        <li>A draw with nothing left at or below its rarity gives Spare Parts.</li>
        <li>Pity: after 10 crates of 3 or more draws in a row without an Epic or better, the next one's first draw is an Epic; after 30 without a Legendary, a Legendary.</li>
        <li>A crate's cards are chosen when you earn it. Opening it sooner or later never changes them.</li>
        <li>The Legend Crate's last draw is a Legendary you don't have yet, while one exists.</li>
        <li>Cards can't be traded or given.</li>
      </ol>
    </details>
  );
}
