// Progress widgets (progress.ts): the OC Hypercar's Founders' Road bar, a garage card's miles gate, the daily goals, the
// venue passport, Vega & Vinnie's membership and the after-run line. Each is a plain component the menu (or any panel)
// can place with the game; they read game.progress and refresh once a second. Everything is earned by playing: no
// prices on goals, no countdown on a purchase, and the copy says progress is saved on this device.
import { VV_SHUT, VV_ID } from '../game/vvShut';
import { STREETS_CLOSED } from '../game/streets-open';
import { IOS_APP } from '../platform';
import { useEffect, useState } from 'react';
import type { Game, Result } from '../game/Game';
import {
  CAR_MILES, FOUNDERS, GOAL_COPY, LADDER, MARKETER, MEMBERSHIPS, PASSPORT, TIER_LABEL, TIER_MULT, VENUE_POINTS, goalText, weeklyText, REGULAR_SECS, LEGEND_SECS,
} from '../game/progress';
import { carById } from '../game/cars';
import { HYPERCAR_MYSTERY } from '../game/mystery';
import { CarPicture } from './CarPicture';
import { fresh, oldSure, quote, TEMPESTA } from '../ultra/rules';
import { casesNeedAccount, wallet } from '../ultra/wallet';
import './progress.css';

function useTick(ms = 1000) {
  const [, set] = useState(0);
  useEffect(() => { const t = setInterval(() => set((n) => n + 1), ms); return () => clearInterval(t); }, [ms]);
}
const mins = (secs: number) => { const m = Math.floor(secs / 60); return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`; };

/** Founders' Road: two goals, "312 / 400 mi" and "Heat 5 chase 3:10 / 4:00", and a bar each. No countdown: the "N days left"
 *  chip went on 2026-12-21 (owner: "take off the eta for days on it too"), and the closing date with it the same day
 *  ("Yes remove the closing date"): the road never closes. Nothing here sells anything (the Founder Edition is in the
 *  Store, not on this widget). `onOpen` (the menu) adds a button that opens the Goals and passport panel. */
export function HypercarProgress({ game, compact = false, onOpen }: { game: Game; compact?: boolean; onOpen?: () => void }) {
  useTick();
  if (HYPERCAR_MYSTERY && !game.hypercarFrom) return <NextCar game={game} compact={compact} onOpen={onOpen} />;
  const pr = game.progress, f = pr.founders(), tier = game.trafficTier;
  // (whoever has the car, earned, bought or as the Founder Edition, is told so and asked for nothing more: no meters, no miles)
  const from = game.hypercarFrom, have = f.earned || !!from;
  // The card (menus pass, owner 2026-12-21: "make the homepage oc hypercar loading progress more aesthetic", then "Founders
  // road still needs to look way more better ... and take off the eta for days on it too"): the car's own showroom still
  // on the right, fading into the card (dimmed until it is earned); an eyebrow, the car's name and "Free by driving"; two
  // labelled meters, each value bright with its goal dim. No countdown and no closing date (the road never closes). The
  // goal line stays in data-pg="hypercar-text" (visually hidden while the road is open: the meters show the same numbers).
  const meter = (key: string, label: string, have: string, goal: string, frac: number, done: boolean, max: number, now: number, aria: string) => (
    <span className={'pg-goal pg-meter' + (done ? ' done' : '')} data-pg={key}>
      <span className="pg-meter-head"><span className="pg-meter-label">{done ? '✓ ' : ''}{label}</span><b><span>{have}</span> / {goal}</b></span>
      <span className={'pg-bar' + (done ? ' done' : '')} role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={now} aria-label={aria}><i style={{ width: `${(frac * 100).toFixed(1)}%` }} /></span>
    </span>);
  const chaseClock = f.chaseText.replace(/^Heat 5 chase /, '').split(' / ');
  const still = game.founderStillUrl();
  return (
    <section className={'pg hyper pgx' + (have ? ' earned' : '') + (compact ? ' compact' : '') + (still ? ' has-car' : '')} aria-label={have ? "Founders' Road: the OC Hypercar is yours" : "Founders' Road: the OC Hypercar, free by driving"} data-pg="hypercar">
      {still && <span className="pgx-car" aria-hidden="true"><img src={still} alt="" decoding="async" /></span>}
      <div className="pg-row pg-hyper-head"><h3>Founders' Road</h3>{have && <span className="pg-chip">{f.earned ? 'Unlocked' : 'Yours'}</span>}</div>
      <div className="pgx-title"><b className="pg-hyper-name">OC Hypercar</b>{!have && <span className="pgx-sub">Free by driving</span>}</div>
      <span className={'pg-big' + (have ? '' : ' pg-sr')} data-pg="hypercar-text">{have && !f.earned ? (from === 'founder' ? 'The Founder Edition is in your garage' : 'It’s in your garage, yours for good') : f.text}</span>
      {have ? <span className="pg-bar done" role="progressbar" aria-valuemin={0} aria-valuemax={1} aria-valuenow={1} aria-label={f.earned ? 'OC Hypercar unlocked' : 'OC Hypercar in your garage'}><i style={{ width: '100%' }} /></span> : <div className="pg-meters">
        {meter('hyper-miles', 'Active miles', String(f.miles), f.milesText.split(' / ')[1], f.milesFrac, f.milesDone, FOUNDERS.miles, f.miles, 'Active miles toward the OC Hypercar')}
        {meter('hyper-chase', 'Heat 5 chase', chaseClock[0], chaseClock[1], f.chaseFrac, f.chaseDone, FOUNDERS.chaseSecs, Math.floor(f.chase), 'Longest Heat 5 Pursuit run toward the OC Hypercar')}
      </div>}
      {compact && !have && <span className="pg-sr">Earn it free by driving: 400 active miles, and 4:00 at Heat 5 in one Pursuit run.</span>}
      {compact && !have && <MilesLine game={game} />}
      {onOpen && <button type="button" className="pg-open" data-pg="open-goals" onClick={onOpen}>Goals and passport<i aria-hidden="true">›</i></button>}
      {!compact && <details className="pg-how"><summary>How it works</summary>
        <small>{have && !f.earned ? 'You already have the OC Hypercar, so there is nothing left to do here. Everyone else can earn it free by driving.'
          : f.earned ? IOS_APP ? 'The OC Hypercar is in your garage for good.' : 'The standard OC Hypercar is in your garage for good. The Founder Edition keeps its numbered plaque, Glacier Silver paint and Founder Ice lights.'
          : `Earn it free by driving, with both goals: drive ${FOUNDERS.miles} active miles (any mode), and stay ahead of the police for 4:00 in one Pursuit run. The run has to have reached Heat 5: a fast driver is there in about a minute.`}</small>
        <small className="pg-note">{have ? 'Only active driving counts:' : 'Only active driving counts toward the miles:'} not paused, above 40 mph, with you at the wheel. Road Points still add up ({TIER_MULT[tier]} a mile in {TIER_LABEL[tier]}, venue time up to {VENUE_POINTS.perDay} a day). {GOAL_COPY.saved}</small>
      </details>}
    </section>
  );
}

/** where Founders' Road stood while the OC Hypercar is a mystery (game/mystery.ts): the miles, and the car they open next */
function NextCar({ game, compact, onOpen }: { game: Game; compact: boolean; onOpen?: () => void }) {
  const miles = game.progress.s.miles, next = Object.entries(CAR_MILES).filter(([id, n]) => n > miles && id !== 'oc-hyper').sort((a, b) => a[1] - b[1])[0];
  const name = next ? carById(next[0]).name : `${Math.floor(miles).toLocaleString()} mi`, car = next && carById(next[0]);
  return <section className={'pg hyper pgx nextcar' + (compact ? ' compact' : '')} data-pg="next-car" aria-label={next ? `Next car: ${name}, at ${next[1]} active miles` : 'Your active miles'}>
    {car && <span className="pgx-car" aria-hidden="true"><CarPicture game={game} look={{ car: car.id, paint: car.paint }} near={2} /></span>}
    <div className="pg-row pg-hyper-head"><h3>{next ? 'Next car' : 'Your miles'}</h3></div>
    <div className="pgx-title"><b className="pg-hyper-name">{name}</b><span className="pgx-sub">{next ? 'Free by driving' : 'Every mile car is open'}</span></div>
    {next && <div className="pg-meters"><span className="pg-goal pg-meter" data-pg="next-miles">
      <span className="pg-meter-head"><span className="pg-meter-label">Active miles</span><b><span>{Math.floor(miles)}</span> / {next[1]} mi</b></span>
      <span className="pg-bar" role="progressbar" aria-valuemin={0} aria-valuemax={next[1]} aria-valuenow={Math.floor(miles)} aria-label={`Active miles toward the ${name}`}><i style={{ width: `${Math.min(100, (miles / next[1]) * 100).toFixed(1)}%` }} /></span>
    </span></div>}
    {onOpen && <button type="button" className="pg-open" data-pg="open-goals" onClick={onOpen}>Goals and passport<i aria-hidden="true">›</i></button>}
    {!compact && <small className="pg-note">Only active driving counts: not paused, above 40 mph, with you at the wheel. {GOAL_COPY.saved}</small>}
  </section>;
}

/** the miles and the next car, one line each */
export function MilesLine({ game }: { game: Game }) {
  useTick();
  const pr = game.progress, next = Object.entries(CAR_MILES).filter(([id, n]) => n > pr.s.miles && id !== 'oc-hyper').sort((a, b) => a[1] - b[1])[0];
  return <p className="pg-note" data-pg="miles"><b>{pr.s.miles.toFixed(1)} active miles</b>{next ? ` · next car: ${carById(next[0]).name} at ${next[1]} mi` : ' · every mile car is open'}</p>;
}

/** a garage card's miles gate: "Unlocks at 300 mi · 87 / 300" and a bar; a "just unlocked" chip while its card glows */
export function CarGate({ game, id }: { game: Game; id: string }) {
  useTick();
  const pr = game.progress, g = pr.carGate(id); if (!g) return null;
  const fresh = pr.glowing(id);
  return (
    <div className="gate" data-gate={id}>
      {fresh && <span className="pg-chip gate-new">Just unlocked</span>}
      <span className="gate-text" data-gate-text>{g.unlocked ? `Unlocked at ${g.need} mi` : g.text}</span>
      {!g.unlocked && <span className={'pg-bar'} role="progressbar" aria-valuemin={0} aria-valuemax={g.need} aria-valuenow={Math.floor(g.have)} aria-label={`Miles toward the ${carById(id).name}`}><i style={{ width: `${(g.frac * 100).toFixed(1)}%` }} /></span>}
    </div>
  );
}

/** The Tempesta's line everywhere the car is shown locked (from After Hours Cases only, with no guarantee since
 *  2026-12-23): where it comes from and its exact chance on a case this player gets now, from the Ultra wallet. A player who
 *  holds a case issued before reads that one's chance first, and whether the old ones are sure to bring it. */
export function tempestaLine(): { text: string; short: string } {
  const pct = (bp: number) => (Math.round(bp) / 100).toLocaleString('en-US') + '%';
  let odds = `${pct(quote(fresh(0)).tempesta.bp)} a case, no guarantee`;
  try {
    const s = wallet(), next = quote(s), now = pct(quote({ ...s, cases: [] }).tempesta.bp), sure = oldSure(s);
    odds = next.old ? `${pct(next.tempesta.bp)} on your next case${sure.tempesta && !next.tempesta.forced ? `, sure in the ${sure.n} old cases you hold` : ''} · a new case: ${now}, no guarantee` : `${now} a case, no guarantee`;
  } catch { /* a wallet that can't be read shows a new player's chance */ }
  return { short: 'Cases', text: `From After Hours Cases · Epic · ${odds}${casesNeedAccount() ? ' · sign in (free) to earn cases' : ''}` };
}
/** a locked Tempesta's garage card: the cases line and its chance; `onOdds` opens Rewards on the Cases tab (odds first) */
export function TempestaGate({ game, onOdds }: { game: Game; onOdds?: () => void }) {
  useTick();
  const glow = game.progress.glowing(TEMPESTA.car), owned = game.progress.tempestaOwned();
  if (owned) return glow ? <div className="gate" data-gate={TEMPESTA.car}><span className="pg-chip gate-new">Just unlocked</span><span className="gate-text" data-gate-text>Unlocked from an After Hours Case</span></div> : null;
  const t = tempestaLine();
  return (
    <div className="gate" data-gate={TEMPESTA.car}>
      <span className="gate-text" data-gate-text>{t.text}</span>
      {onOdds && <button type="button" className="btn gate-odds" onClick={onOdds}>See the odds</button>}
    </div>
  );
}

/** today's three goals, the daily bonus, the streak and the week's challenge */
export function GoalsCard({ game }: { game: Game }) {
  useTick();
  const pr = game.progress, g = pr.goals(), sv = g.streak, w = g.weekly;
  const val = (x: { kind: string; progress: number; target: number }) => x.kind === 'miles' ? `${x.progress.toFixed(1)} / ${x.target} mi` : x.kind === 'fast' ? `${Math.floor(x.progress)} / ${x.target} s` : x.progress >= 1 ? 'Done' : 'Not yet';
  return (
    <section className="pg" aria-label="Daily goals" data-pg="goals">
      <div className="pg-row"><h3>Today's goals</h3><span className="pg-chip" data-pg="streak">{sv.count > 0 ? `${sv.count}-day streak` : 'No streak yet'}</span></div>
      <div>
        {g.daily.map((x) => (
          <div key={x.id} className={'pg-goal' + (x.done ? ' done' : '')} data-goal={x.kind}>
            <div className="pg-row"><span className="pg-name">{goalText(x)}</span><span className="pg-pay">+{x.cash} cash · +{x.points} pts</span></div>
            <span className={'pg-bar' + (x.done ? ' done' : '')}><i style={{ width: `${Math.min(100, (x.progress / x.target) * 100)}%` }} /></span>
            <small>{val(x)}</small>
          </div>
        ))}
      </div>
      <small>{g.daily.every((x) => x.done) ? 'All three done today.' : 'Finish all three for a bonus of +150 cash.'} {sv.text}.</small>
      <div className="pg-goal" data-goal="weekly">
        <div className="pg-row"><span className="pg-name"><b>This week:</b> {weeklyText(w)}</span><span className="pg-pay">+{w.cash} cash · +{w.points} pts</span></div>
        <span className={'pg-bar' + (w.done ? ' done' : '')}><i style={{ width: `${Math.min(100, (w.progress / w.target) * 100)}%` }} /></span>
        <small>{w.done ? 'Done this week' : `${w.kind === 'miles' ? w.progress.toFixed(1) : Math.floor(w.progress)} / ${w.target}${w.kind === 'miles' ? ' mi' : w.kind === 'fast' ? ' s' : ' min'}`}</small>
      </div>
      <small className="pg-note">{GOAL_COPY.streakNote} {GOAL_COPY.panelNote} {GOAL_COPY.saved}</small>
    </section>
  );
}

/** one venue's ladder, stamps and time (the menu's passport widget) */
export function PassportCard({ game, venue }: { game: Game; venue: string }) {
  useTick();
  const pr = game.progress, v = PASSPORT.find((x) => x.id === venue)!, p = pr.pass(venue), st = pr.stampList(venue), rung = p.rung;
  const goal = rung < 2 ? REGULAR_SECS : LEGEND_SECS, t = pr.venueToday();
  const member = MEMBERSHIPS[venue];
  return (
    <section className="pg" aria-label={`${v.name} passport`} data-pg="passport" data-venue={venue}>
      <div className="pg-row"><h3>{v.name} passport</h3><span className="pg-chip">{LADDER[rung]}</span></div>
      <div className="pg-ladder" aria-label="Ladder">{[1, 2, 3].map((i) => <span key={i} className={rung >= i ? 'on' : ''}>{LADDER[i]}</span>)}</div>
      <div className="pg-stamps">
        <span className={st.visit ? 'on' : ''}>First visit</span>
        {st.spots.map((x) => <span key={x.id} className={x.found ? 'on' : ''}>{x.label}</span>)}
        {st.actions.map((x) => <span key={x.id} className={x.found ? 'on' : ''}>{x.label}</span>)}
      </div>
      <span className="pg-bar"><i style={{ width: `${Math.min(100, (p.seconds / goal) * 100)}%` }} /></span>
      <small>{mins(p.seconds)} active here{rung === 0 ? `. Visit to stamp First visit; Regular takes ${mins(REGULAR_SECS)} active here` : rung < 3 ? ` of ${mins(goal)} for ${LADDER[rung + 1]}` : ''}. Today's venue Road Points {t.points.toFixed(1)} / {VENUE_POINTS.perDay}{member && pr.hasAccess(venue) ? ` · marketer cash ${Math.floor(t.cash)} / ${MARKETER.perDay}` : ''}.</small>
      <small className="pg-note">{v.note}. The crowd is simulated. {rung >= 2 ? `Badge: ${v.badge}. ` : ''}{GOAL_COPY.saved}</small>
    </section>
  );
}

/** the Get out panel's gate at a venue that asks for a cash membership (Vega & Vinnie's): the price and a Join button */
export function VenueMembership({ game, venue, onChange }: { game: Game; venue: string; onChange?: () => void }) {
  useTick();
  const m = MEMBERSHIPS[venue], pr = game.progress; const [msg, setMsg] = useState('');
  if (!m || game.ownerMode || pr.hasAccess(venue) || (VV_SHUT && venue === VV_ID)) return null;
  const cash = Math.floor(game.profile.p.credits), can = cash >= m.price, guest = pr.guestPass(venue);
  return (
    <div className="pg" data-pg="membership" data-guest={guest ? 'true' : undefined} role="group" aria-label={`${m.name} membership`}>
      <h3>{m.name}: members only</h3>
      {guest && <small><b>Your first visit is free</b>: a guest pass for tonight. Get out and walk in; after that, entry is the membership.</small>}
      <small>One-time entry, {m.price.toLocaleString()} cash, yours for good. You have {cash.toLocaleString()} cash. Cash is earned by driving; it is never sold.</small>
      <button type="button" className="pg-btn" disabled={!can} onClick={() => { const e = pr.buyAccess(venue); setMsg(e ?? `Welcome to ${m.name}`); game.profile.save(); onChange?.(); }}>Join · {m.price.toLocaleString()} cash</button>
      {!can && <small>{(m.price - cash).toLocaleString()} more cash to go.</small>}
      {msg && <small role="status">{msg}</small>}
    </div>
  );
}

/** the line under a finished run: what it added, and where Founders' Road stands */
export function RunProgressLine({ result }: { result: Result }) {
  const p = result.progress; if (!p) return null;
  return (
    <p className="pg-run" data-pg="run-line">
      <b>{p.miles.toFixed(2)} active mi</b> · +{p.points.toFixed(1)} Road Points · +{Math.round(p.cash)} cash from speed and goals{p.founders && ` · ${p.founders}`}
    </p>
  );
}

/** the menu's widget: Founders' Road, the miles and next car, today's goals and the passports */
export function ProgressStrip({ game }: { game: Game }) {
  return (
    <div className="pg-strip" data-pg="strip">
      <HypercarProgress game={game} />
      {(!HYPERCAR_MYSTERY || !!game.hypercarFrom) && <MilesLine game={game} />}
      <GoalsCard game={game} />
      {PASSPORT.filter((v) => !STREETS_CLOSED || v.id === 'stoppage').map((v) => <PassportCard key={v.id} game={game} venue={v.id} />)}
    </div>
  );
}
