import {takeRewardRoute} from '../ultra/returnRoute';
import type { Landing } from './garage/landing';
import { chipOf } from './garage/chips';
import { Rewards } from '../ultra/Rewards';
// The store: optional extras, sold honestly. The catalog's listed items (src/store/catalog.json; catalog.ts STORE_LIST,
// the owner's trim of 2026-11-16 and its updates: a character pack when there is one, the Founders package, and the OC
// Hypercar two ways side by side), each with its price and what it unlocks; what you own (including
// unlisted items bought before the trim), Restore purchases, and a checkout sheet. Live, it hands you to Stripe's own checkout
// page (src/store/payments.ts). Until then the web store is closed (config.ts CONFIG.closed; owner, 2026-12-28): no card form,
// and where Buy would be, where the item will be sold (SoldAt). The demo checkout is in our own tests' build only (DEMO_STORE).
// The rules it shows, from PROJECT_OC_MONETIZATION.md: looks only; a licence, not ownership (California AB 2426);
// 13+ with a neutral age question, and a parent's or guardian's OK under 18; a subscription's terms before its
// checkbox (California's automatic renewal law); the founder extras' fixed end date, with no countdown. The OC Hypercar
// (owner, 2026-12-21) has two cards: one of 333 numbered Founder Editions, and the regular car, with the free route named in
// both. What each shows for each kind of player and each answer from the server is src/store/hypercar.ts; the count of how
// many are left is the server's own, and only a live store has one.
// Styles: `.store` in styles.css. Opened from the main menu and the pause menu (App.tsx).
// The iPhone app build (src/platform.ts IOS_APP; PROJECT_OC_APP_STORE.md A5-A7): the store buys and restores through
// the payment interface (payments.ts PAYMENTS: Apple's In-App Purchase, iap.ts), with no email sign-in, no card form
// and no Stripe; Restore Purchases asks Apple; coming-soon cards are hidden (SHOW_COMING_SOON). Every app branch is
// `IOS_APP ? app : web`, so a web build folds back to exactly the code it had.
import { cloneElement, useEffect, useId, useRef, useState } from 'react';
import type { ReactElement } from 'react';
import type { Game } from '../game/Game';
import { CONFIG, DEMO_STORE } from '../store/config';
import { STORE_LIST, CHAD_SKU, FOUNDER_SKU, FOUNDERS_SKU, HYPERCAR_SKU, HYPERCAR_REGULAR_SKU, ULTRA_SKU, Sku, Entitlement, saleState, priceLine, money, carFor, inApp, CAR_NAMES, entById, skuById, grantLine, windowDate, founderOpen, FOUNDER_UNTIL } from '../store/catalog';
import * as account from '../store/account';
import { has, ownsSku, receipts, restore, list, serialOf, Receipt } from '../store/entitlements';
import { checkout, checkoutReturn, formatCard, formatExpiry, confirmReturn, onSaleFromServer, paying, cleanRollName, ReturnState, PAYMENTS } from '../store/payments';
import { iapPrice, carAccount, carSignIn, unnumbered, toldUnnumbered } from '../store/iap';
import { founderCard, regularCard, runLine, founderFree, regularFree, founderStop, noNumber, secondNumber, APPLE_REFUND_URL, type Has, type ServerSays, type Visit } from '../store/hypercar';
import { GEMS_ON, IOS_APP, SAYS_TEST, SHOW_COMING_SOON, openExternal } from '../platform';
import { ownedPaints, equippedPaintId, equipPaint, inGame, FOUNDERS_COLLECTION, paintOf } from '../store/locker';
import { FoundersCollection, FounderPerks, FounderHero } from './Founders';
import { onStoreChange } from '../store/bus';
import { ULTRA_ENTITLEMENT } from '../store/entitlements';
import { ultraGated, ultraOwned, ultraFit } from '../store/ultra';
import { HYPERCAR_MYSTERY } from '../game/mystery';
import { CarPicture } from './CarPicture';
import { PORTRAITS } from './CastPicker';
import ultraShot from './assets/ultra-on.webp';
import { carById } from '../game/cars';
import { FOUNDER_LIMIT, plaqueNumber } from '../game/founder';

// what a grant is called on this item's card, sheet and receipt: Ultra graphics, on the Founder Edition, is included with it
const lineOf = (sku: string, e: Entitlement) => (sku === HYPERCAR_SKU && e.id === ULTRA_ENTITLEMENT ? 'Ultra graphics included' : grantLine(e));
// somebody who bought Ultra by itself is told, before they pay for the Founder Edition, that it includes the Ultra they have
const ultraTwice = (sku: string) => sku === HYPERCAR_SKU && ultraOwned() && !has('plaque-founder-edition');
const Twice = ({ sku }: { sku: string }) => (ultraTwice(sku) ? <p className="store-includes" role="note">You already own Ultra graphics. The Founder Edition includes that same Ultra, and its price stays {money(skuById(sku)!.price_cents)}.</p> : null);
const LOOKS_ONLY = 'Looks only: it changes nothing about how any car drives or scores.';
// the owner's two-tune rule (PROJECT_OC_MONETIZATION.md rule 3a), in the store's words. Free Drive has no clock,
// but it does keep a score (the distance), a best and a device-only board: hence "stay on your device", and the
// Unleashed runs' own board (src/game/bests.ts)
const FREE_DRIVE_ONLY = 'no clock, your Free Drive bests stay on your device, and its Unleashed runs rank on their own board';
// the best car you can earn, whose numbers a race tune stays at or under: its name from src/game/cars.ts
const RACE_REF = carById('rossini-corsa').name;
const TWO_TUNE = `Unleashed in Free Drive only: ${FREE_DRIVE_ONLY}. In Pursuit it runs a race tune at or under the ${RACE_REF}, with its ability off.`;
const CHAD_TUNE = `Chad is a look only. The Rovente runs Unleashed in Free Drive only: ${FREE_DRIVE_ONLY}. In Pursuit it runs a race tune level with the ${RACE_REF}.`;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

interface StoreHooks { open: (sku: string) => void; preview: (sku: string) => void; close: () => void }

export function Store({ game, back, onClose, onUltra, onGarage }: { game: Game; back: string; onClose: () => void; onUltra: () => void; onGarage: (l: Landing) => void }) {
  const [, bump] = useState(0);
  const [sheet, setSheet] = useState<{ sku: string; preview: boolean } | null>(null);
  const [note, setNote] = useState<{ text: string; kind: 'good' | 'bad' | 'info' } | null>(null);
  const [ret, setRet] = useState<ReturnState>({ kind: 'none' });
  // the store's server: asked when the store opens (live only), and again by Try again or on the way back from Stripe
  const [server, setServer] = useState<ServerSays>('asking');
  const [told, setTold] = useState<false | 'gone' | 'held'>(false);     // a checkout was just told: all given out, or all held
  const [busy, setBusy] = useState(false);
  const [signin, setSignin] = useState(false);
  const [fromPreview,setFromPreview]=useState(takeRewardRoute);
  const [rewards,setRewards]=useState(GEMS_ON && !!fromPreview);
  const top = useRef<HTMLHeadingElement>(null);
  const here = useRef(true);
  const ask = () => {
    setTold((t) => (t === 'held' ? false : t));
    if (IOS_APP || !CONFIG.live) return;
    setServer((s) => (s === 'silent' ? 'asking' : s));
    void onSaleFromServer().then((r) => here.current && setServer(r ? { live: r.livemode, onSale: r.on_sale, left: r.left?.[HYPERCAR_SKU] ?? null, soldOut: r.sold_out?.[HYPERCAR_SKU] === true } : 'silent'));
  };

  useEffect(() => onStoreChange(() => bump((n) => n + 1)), []);
  useEffect(() => {
    top.current?.focus();
    let alive = here.current = true;
    void account.ready.then(() => {
      if (!alive) return;
      const back = checkoutReturn();
      // (back from Stripe: once that is settled, ask again, because a number may have been taken or given back)
      void confirmReturn((s) => alive && setRet(s)).then(() => { if (alive && back) ask(); });
      if (IOS_APP) void PAYMENTS.prices().then(() => alive && bump((n) => n + 1));
      // (in the app, Apple holds what the player owns, and our server is asked only when they buy a Founder Edition)
      if (!IOS_APP && CONFIG.live) { void restore(); ask(); }
    });
    return () => { alive = here.current = false; };
  }, []);
  // test hooks, like window.__game: open an item's checkout; preview shows any item's sheet (pay switched off)
  useEffect(() => {
    const w = window as unknown as { __store?: StoreHooks };
    w.__store = { open: (sku) => setSheet({ sku, preview: false }), preview: (sku) => setSheet({ sku, preview: true }), close: () => setSheet(null) };
    return () => { delete w.__store; };
  }, []);

  const s = account.current(), age = account.ageState(), garage = game.profile.p.vehicles;
  const visit: Visit = { shop: IOS_APP ? 'app' : CONFIG.live ? 'live' : CONFIG.closed ? 'preview' : 'test', server, told, paying: !IOS_APP && paying(HYPERCAR_SKU) };
  const lockedWhy = (it: Sku): string | null => {
    if (age === 'under13') return 'For players 13 and over';
    if (it.min_age === 18 && account.under18()) return 'For players 18 and over';
    const car = carFor(it);
    if (car && !garage.includes(car)) return `Earn the ${CAR_NAMES[car] ?? car} first`;
    if (typeof server === 'object' && !server.onSale.includes(it.sku)) return 'On sale once it is in the game';
    return null;
  };
  const buy = (sku: string) => { setNote(null); setSheet({ sku, preview: false }); };
  const doRestore = async () => {
    setBusy(true);
    const r = await (IOS_APP ? PAYMENTS.restore() : restore());
    setBusy(false);
    setNote({ text: r.message, kind: r.ok ? 'good' : 'bad' });
  };

  const owned = list();
  if(rewards)return <Rewards game={game} initial={fromPreview} back={fromPreview?.to?onClose:()=>{setFromPreview(null);setRewards(false);}} signIn={()=>{setRewards(false);setSignin(true);}}/>;
  return (
    <>
      <div className="overlay center store">
        <div className="panel wide store-panel" aria-labelledby="store-title">
          <button type="button" className="nx-back" aria-label={`Back to ${back}`} onClick={onClose}>{back}</button>
          <h2 id="store-title" ref={top} tabIndex={-1}>Store</h2>
          {GEMS_ON && <button className="ur-enter" onClick={()=>setRewards(true)}>Rewards <span>Goals · Cases · Pass · Wallet ›</span></button>}
          {/* (the app's Store, owner, 2026-12-29: "this look too clustered so organize it quick!!": one line, what is for sale, then what you own, Restore and the terms) */}
          {IOS_APP ? null
            : CONFIG.closed
            ? <div className="store-mode" role="note"><b>Sold in the iPhone app</b><span>The app isn't out yet. What you buy there is for the app. Nothing is sold on this page.</span></div>
            : CONFIG.live || !DEMO_STORE
            ? <div className="store-mode live" role="note"><b>Secure checkout</b><span>Stripe's own page takes your card, Apple Pay or Google Pay. We never see your card.</span></div>
            : <div className="store-mode" role="note"><b>Test mode</b><span>Nothing is charged. Use 4242 4242 4242 4242.</span></div>}
          {/* one line up front, the whole of it one tap away (2026-12-22, the neon menu) */}
          <p className="store-lede">{IOS_APP ? 'All optional. One payment each, no subscription.' : 'Optional. Everything you can earn by driving stays free.'}</p>
          {!IOS_APP && <details className="store-how"><summary>How it works</summary>
            <p className="store-lede">Everything here is optional. Every freeway, every mode and every car you can earn stays free, and cash is earned by driving only.</p>
          </details>}

          {!IOS_APP && !CONFIG.closed && <Account signin={signin} setSignin={setSignin} busy={busy} onRestore={() => void doRestore()} />}
          {note && <p className={'store-note ' + note.kind} role="status" ref={IOS_APP ? seen : undefined}>{note.text}</p>}
          <ReturnNotice ret={ret} onDismiss={() => setRet({ kind: 'none' })} />
          {account.authError() && <p className="store-note bad" role="alert">{account.authError()}</p>}

          {IOS_APP && <Unnumbered />}
          {!IOS_APP && owned.length > 0 && <Locker game={game} onGarage={onGarage} />}

          {/* the store's one list, in the owner's order (catalog.ts STORE_LIST): a character pack when there is one, the
              Founders package, the OC Hypercar (its two items side by side). Everything else in the catalog is unlisted: not
              shown, not sold, and still yours (Your items above) if you have it */}
          {(IOS_APP ? STORE_LIST.filter(appShown) : STORE_LIST).map((it) => (it.sku === HYPERCAR_REGULAR_SKU || (it.sku === HYPERCAR_SKU && HYPERCAR_MYSTERY && !has('car-oc-hyper')) ? null
            : it.sku === CHAD_SKU ? <ChadItem key={it.sku} it={it} game={game} locked={lockedWhy(it)} onBuy={buy} onGarage={onGarage} />
            : it.sku === HYPERCAR_SKU ? <Hypercars key="hypercar" visit={visit} has={{ plaque: has('plaque-founder-edition'), car: has('car-oc-hyper'), earned: game.progress.hypercarEarned() }} minor={age === 'under13'} onBuy={buy} onAsk={ask} />
            : it.sku === FOUNDERS_SKU ? <FoundersItem key={it.sku} it={it} locked={lockedWhy(it)} onBuy={buy} game={game} onGarage={onGarage} /> : it.sku === ULTRA_SKU ? <UltraItem key={it.sku} it={it} minor={age === 'under13'} onOpen={onUltra} /> : <Item key={it.sku} it={it} locked={lockedWhy(it)} onBuy={buy} />))}

          {IOS_APP && owned.length > 0 && <Locker game={game} onGarage={onGarage} />}
          {IOS_APP && <AppAccount busy={busy} onRestore={() => void doRestore()} />}
          <Terms />
          {IOS_APP ? <p className="fine">Purchases are made with your Apple ID, and Apple sends the receipt. Playing never needs an account.</p> : CONFIG.closed ? <p className="fine">Nothing can be bought here: no payment is taken and no card is asked for. Playing never needs an account.</p> : <p className="fine">{!DEMO_STORE ? 'Payments by Stripe. Receipts come from Stripe by email.' : 'The store is in test mode: nothing is charged.'} {s ? '' : !DEMO_STORE ? 'Signing in sends your email to our database host (Supabase); playing never needs it.' : 'In test mode your email stays on this device.'}</p>}
        </div>
      </div>
      {sheet && <Checkout key={sheet.sku} sku={sheet.sku} preview={sheet.preview} game={game} garage={garage} onTold={setTold} onClose={() => setSheet(null)} />}
    </>
  );
}

/** a message at the top of the Store, brought into view: Restore Purchases is at the foot of the page */
const seen = (el: HTMLElement | null) => { el?.scrollIntoView({ block: 'center' }); };

// a labelled field: the label points at its control by id, so the control's name is the label alone
function Field({ label, children }: { label: string; children: ReactElement }) {
  const id = useId();
  return <div className="store-field"><label htmlFor={id}>{label}</label>{cloneElement(children, { id })}</div>;
}

// ------------------------------------------------------------------------------------------- item parts
// In the demo checkout (our own tests' build) every price carries the test-mode notice right under it, not only the banner at
// the top of the store. No other build has that notice: the closed web store says where each item is sold instead (SoldAt).
const TEST_TAG = DEMO_STORE ? 'Test mode · nothing is charged' : '';
/** where the Buy button would be, on a page that sells nothing: what the iPhone app sells says so, the rest isn't on sale */
export const SoldAt = ({ sku }: { sku: string }) => <><em className="store-soon">{inApp(sku) ? 'Sold in the iPhone app' : 'Not on sale yet'}</em>{inApp(sku) && <small className="store-soldat">The app isn’t out yet</small>}</>;
function Price({ item, small = false, soon = false }: { item: Sku; small?: boolean; soon?: boolean }) {
  return (
    <div className="store-pricebox">
      <p className={'store-price' + (small ? ' small' : '')}>{IOS_APP ? iapPrice(item.sku) ?? priceLine(item) : priceLine(item)}</p>
      {DEMO_STORE && !soon && <p className="store-test-tag">{TEST_TAG}</p>}
    </div>
  );
}
function Swatch({ hex, label, mark }: { hex?: string; label?: string; mark?: 'sunset' | 'silver' | 'blank' }) {
  if (hex) return <i className="store-sw" style={{ background: hex }} aria-hidden={label ? undefined : true} title={label} />;
  return mark ? <i className={'store-sw ' + mark} aria-hidden="true" /> : null;
}
// badges, frames, plaques and cars have no colour of their own: a sunset mark for the Founder Pack's exclusives, a
// silver one for the Founder Edition's (the two founder offers never share a look), a blank otherwise
const markOf = (e: Entitlement) => (e.exclusive === FOUNDER_SKU ? 'sunset' as const : e.exclusive ? 'silver' as const : 'blank' as const);
function swatchOf(e: Entitlement) {
  return (e.hex && e.type === 'paint' ? chipOf(e.hex) : e.hex) ?? e.rim?.hex ?? e.sleeve?.hex ?? e.watch?.dial.hex;
}
// `looks`: what an edition has in the game beyond its grants (catalog.json), a line each, once it is there
const looksOf = (item: Sku) => (item.looks ?? []).filter((l) => l.in_game).map((l) => l.text);
function Grants({ item, shows = true, but }: { item: Sku; shows?: boolean; but?: string }) {
  const ents = item.grants.filter((g) => g !== but).map(entById).filter((e): e is Entitlement => !!e);
  const shown = ents.filter((e) => inGame(e.id)).length;
  return (
    <>
      <ul className="store-grants">
        {ents.map((e) => <li key={e.id} className={has(e.id) ? 'got' : ''}><Swatch hex={swatchOf(e)} mark={markOf(e)} />{e.leds && <Swatch hex={e.leds.hex} label={e.leds.name + ' lights'} />}{lineOf(item.sku, e)}{e.caliper && <Swatch hex={e.caliper.hex} label={e.caliper.name + ' calipers'} />}</li>)}
        {looksOf(item).map((t) => <li key={t}><Swatch mark="silver" />{t}</li>)}
      </ul>
      {shows && <p className="store-shows">{shown === ents.length ? 'Shows in the game now.' : shown ? `In the game now: the paints${ents.some((e) => e.id === 'badge-founder-26') ? ' and the run-card badge and frame' : ''}. The rest is saved to your account and is not in the game yet.` : 'Saved to your account; it is not in the game yet.'}</p>}
    </>
  );
}
// a listed item's card: on sale, its price, what it unlocks and Buy; listed but not built yet, a "coming soon" card with
// its planned price and no way to pay (nothing is sold, or pre-sold, before it exists in the game); a sale window that
// has closed shows it only to the people who own it
function Item({ it, locked, onBuy }: { it: Sku; locked: string | null; onBuy: (sku: string) => void }) {
  const sale = saleState(it), owned = ownsSku(it.sku);
  if (it.window && Date.now() > Date.parse(it.window.until) && !owned) return null;
  const soon = !sale.ok && !owned;
  return (
    <article className={'store-item' + (owned ? ' owned' : '') + (soon ? ' is-soon' : '')} data-sku={it.sku} data-soon={soon ? 'true' : undefined}>
      <div className="store-item-head"><h4>{it.name}</h4><Price item={it} small={it.kind === 'tip'} soon={soon} /></div>
      <p className="store-desc">{it.description}</p>
      {soon
        ? <><p className="store-act"><em className="store-soon">Coming soon</em></p><p className="fine store-soon-why">{!sale.ok ? sale.why + ' ' : ''}No pre-orders.</p></>
        : <><Grants item={it} /><Action item={it} locked={locked} onBuy={onBuy} /></>}
    </article>
  );
}

// The Chad Pack (owner, 2026-12-29: on sale from the first day): Chad and the Rovente on one picture, the price, what each is, Buy
function ChadItem({ it, game, locked, onBuy, onGarage }: { it: Sku; game: Game; locked: string | null; onBuy: (sku: string) => void; onGarage: (l: Landing) => void }) {
  const owned = ownsSku(it.sku);
  return (
    <article className={'store-item store-chad' + (owned ? ' owned' : '')} data-sku={it.sku}>
      <div className="sc-pic" role="img" aria-label="The crimson Rovente, and Chad in his black suit"><CarPicture game={game} look={{ car: 'rossini-scarlatta', paint: carById('rossini-scarlatta').paint }} near={0} className="sc-car" /><img className="sc-chad" src={PORTRAITS.chad} alt="" /></div>
      <div className="store-item-head"><h4>{it.name}</h4>{!owned && <Price item={it} />}</div>
      <p className="store-desc"><b>Chad and the Rovente, together.</b> Play as Chad everywhere: at the wheel, in the seat and on foot. The Rovente is a 3,220 hp supercar with doors that swing up.</p>
      <p className="store-desc">Chad is a look only. The Rovente is faster than any car you can earn in Free Drive only: {FREE_DRIVE_ONLY}. In Pursuit it runs a race tune level with the {RACE_REF}. For players 18 and over.</p>
      <Action item={it} locked={locked} onBuy={onBuy} />
      {owned && <p className="store-act"><button type="button" className="btn" onClick={() => onGarage({ card: 'rossini-scarlatta' })}>See the Rovente</button></p>}
    </article>
  );
}

/** what a Buy button tells a screen reader: in the app, Apple's own price for this phone's country (as on the button), once it has answered */
const shownPrice = (it: Sku) => (IOS_APP && iapPrice(it.sku)) || priceLine(it);

// Ultra graphics (owner, 2026-12-21): the card opens the one sheet about it (UltraSheet.tsx), which has the comparison, the
// free try, Buy and Restore. No price for somebody who has it (a founder has it with the car). On a device that hasn't
// shown it can run it (src/store/ultra.ts ultraFit) the card says it is paid, and the sheet has the warning and then the price
function UltraItem({ it, minor, onOpen }: { it: Sku; minor: boolean; onOpen: () => void }) {
  const owned = ultraOwned(), soon = !owned && (!saleState(it).ok || CONFIG.closed), priced = !owned && (soon || !ultraGated() || ultraFit() === 'good');
  return (
    <article className={'store-item store-ultra' + (owned ? ' owned' : '') + (soon ? ' is-soon' : '')} data-sku={it.sku} data-soon={soon ? 'true' : undefined}>
      <img src={ultraShot} alt="A wet Anaheim street at night, drawn in Ultra" />
      <div className="store-item-head"><h4>{it.name}</h4>{priced && <Price item={it} soon={soon} />}</div>
      <p className="store-desc">{!owned && <b>Sold separately from the free game. </b>}{it.line} Looks only: Retro Low has every car, street and reward, and stays free.{CONFIG.closed && !owned && !ultraGated() ? ' It is open on this page.' : ''}</p>
      <p className="store-act">{owned ? <em className="store-owned">{has('plaque-founder-edition') ? 'Included with your Founder Edition' : 'Owned'}</em>
        : minor ? <em className="store-locked">For players 13 and over</em> : soon ? CONFIG.closed && saleState(it).ok ? <SoldAt sku={it.sku} /> : <em className="store-soon">Coming soon</em>
        : <button className="btn primary" onClick={onOpen} aria-label={priced ? `See Ultra graphics, ${shownPrice(it)}` : 'See Ultra graphics'}>See the difference</button>}</p>
    </article>
  );
}

// The OC Hypercar, two ways side by side, one under the other on a phone (owner, 2026-12-21: 333 numbered Founder Editions at
// $24.99, and the regular car at $9.99). What each card shows is src/store/hypercar.ts, for every kind of player and every
// answer from the server; the words say what is true, and nothing hurries anybody.
function Hypercars({ visit, has: mine, minor, onBuy, onAsk }: { visit: Visit; has: Has; minor: boolean; onBuy: (sku: string) => void; onAsk: () => void }) {
  const f = skuById(HYPERCAR_SKU)!, r = skuById(HYPERCAR_REGULAR_SKU)!, fc = founderCard(mine, visit, f.sku), rc = regularCard(mine, visit, r.sku);
  const buy = (it: Sku) => (minor ? <em className="store-locked">For players 13 and over</em>
    : <button className="btn primary" onClick={() => onBuy(it.sku)} aria-label={`Buy ${it.name}, ${shownPrice(it)}`}>Buy · {IOS_APP ? iapPrice(it.sku) ?? money(it.price_cents) : money(it.price_cents)}</button>);
  const soon = (it: Sku) => (visit.shop === 'preview' ? <SoldAt sku={it.sku} /> : <em className="store-soon">On sale once it is in the game</em>);
  const numbered = !IOS_APP || mine.plaque;               // (not in the app's first version; whoever owns one sees it)
  return (
    <section className="store-cars" aria-labelledby="store-cars-h">
      <h3 id="store-cars-h">OC Hypercar</h3>
      <p className="store-cars-lede">The fastest car in Free Drive. Buy it, or earn it free by driving. It drives the same every way.</p>
      <div className="store-cars-row">
        {numbered && <article className="store-car founder" data-sku={f.sku} data-state={fc.state} data-soon={fc.state === 'soon' ? 'true' : undefined} aria-labelledby="store-founder-h">
          <p className="store-car-run">{runLine(fc)}</p>
          <h4 id="store-founder-h">{f.name}</h4>
          <Price item={f} soon={fc.state === 'soon'} />
          <p className="store-car-line">{f.line}</p>
          {/* (one row of the card's seven, so the two cards side by side stay in step) */}
          <div className="store-car-has"><Grants item={f} shows={false} but="car-oc-hyper" /><Twice sku={f.sku} /></div>
          {fc.state === 'silent' || fc.state === 'held'
            ? <div className="store-act store-silent"><p role="status">{founderStop[fc.state]}</p><button className="btn" onClick={onAsk}>Try again</button></div>
            : <p className="store-act">{fc.state === 'yours' ? <em className="store-owned">Owned · {plaqueNumber(serialOf('plaque-founder-edition'))}</em>
              : fc.state === 'soon' ? soon(f) : fc.state === 'buy' ? buy(f)
              : <em className={fc.state === 'gone' ? 'store-gone' : 'store-locked'} role="status">{founderStop[fc.state]}</em>}</p>}
          <p className="store-car-free">{fc.state === 'yours' ? 'One to a player. Saved to your account.' : founderFree(mine)}</p>
        </article>}
        {rc.state !== 'hidden' && (
          <article className="store-car" data-sku={r.sku} data-state={rc.state} data-soon={rc.state === 'soon' ? 'true' : undefined} aria-labelledby="store-regular-h">
            <p className="store-car-run">No limit, no deadline</p>
            <h4 id="store-regular-h">{r.name}</h4>
            <Price item={r} soon={rc.state === 'soon'} />
            <p className="store-car-line">{r.line}</p>
            <p className="store-act">{rc.state === 'bought' ? <em className="store-owned">Owned</em> : rc.state === 'earned' ? <em className="store-owned">Yours, earned</em> : rc.state === 'soon' ? soon(r) : buy(r)}</p>
            <p className="store-car-free">{regularFree(rc)}</p>
          </article>
        )}
      </div>
      {/* (the Founder Pack isn't in the store any more: the line keeps the two apart for the people who have it) */}
      {ownsSku(FOUNDER_SKU) && <p className="store-hyper-not">Your Founder Pack does not include this car, and the car does not include the pack's Founder '26 badge or Founders Sunset paint.</p>}
      <details className="store-car-more">
        <summary>How it drives, and the small print</summary>
        <p>{TWO_TUNE}</p>
        {numbered && <p><b>{f.name}.</b> {f.description}</p>}
        <p><b>{r.name}.</b> {r.description}</p>
      </details>
    </section>
  );
}

// The Founders package's card, laid out after the owner's Founder Pack mockup (owner-refs/images/founder-pack-*): the
// date line, the name and price, a picture of the car you drive in Obsidian (the game's own render), the five finishes
// as cards, the three other items as tiles, then Buy and the small print. Its finishes are in the game (the garage's
// Paint tab), so it is on sale; were it not, it would show "Coming soon" like any other card.
function FoundersItem({ it, locked, onBuy, game, onGarage }: { it: Sku; locked: string | null; onBuy: (sku: string) => void; game: Game; onGarage: (l: Landing) => void }) {
  const sale = saleState(it), owned = ownsSku(it.sku);
  if (it.window && Date.now() > Date.parse(it.window.until) && !owned) return null;
  // (owner, 2026-12-15, option A) the package has no end date; its founder extras come with a purchase made inside the
  // founder window only, and are never given after it
  const soon = !sale.ok && !owned, until = it.window ? windowDate(it) : '', extras = !!it.founder_grants?.length && founderOpen(), extrasUntil = new Date(FOUNDER_UNTIL).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/Los_Angeles' });
  const first = FOUNDERS_COLLECTION[0], look = first ? paintOf(first) : null, car = game.profile.p.car;
  return (
    <article className={'store-item store-fpack' + (owned ? ' owned' : '') + (soon ? ' is-soon' : '')} data-sku={it.sku} data-soon={soon ? 'true' : undefined}>
      {until && <p className="fp-when">{until}, then never again</p>}
      {extras && <p className="fp-when">Founder extras until {extrasUntil}</p>}
      <div className="store-item-head"><h4>{it.name}</h4><Price item={it} soon={soon} /></div>
      {extras && <p className="fp-ribbon"><span>Founder extras included</span></p>}
      <p className="store-desc">Five signature finishes with matching brake calipers for every car you own.{extras ? ` Buy it by ${extrasUntil} and it also comes with the founder extras: the Founder '26 badge and the Founders run-card frame.` : ''}</p>
      {look && <FounderHero label={`Your ${CAR_NAMES[car] ?? 'car'} in Obsidian with burnt copper calipers, on the garage's showroom stage.`}
        still={() => game.showroomStill(car, look.hex, true, look)} seed={(cv) => { game.seedStage(cv, { car, paint: look.hex, look }); }} onStill={(fn) => game.onShowroomStill(fn)} />}
      {IOS_APP && <p className="store-desc fp-noads"><b>No ads, too.</b> The freeway billboards show the game's own art instead of ads.</p>}
      <FoundersCollection />
      {(extras || it.founder_grants?.some(has)) && <FounderPerks got={has} />}
      {soon
        ? <><p className="store-act"><em className="store-soon">Coming soon</em></p><p className="fine store-soon-why">{!sale.ok ? sale.why + ' ' : ''}No pre-orders.</p></>
        : <Action item={it} locked={locked} onBuy={onBuy} />}
      {owned && <p className="fp-owned">Yours. Pick a finish in the Garage, under Paint &amp; Wheels.</p>}
      {owned && first && <p className="store-act"><button type="button" className="btn" onClick={() => onGarage({ color: first.id })}>See them in the Garage</button></p>}
      <p className="fp-fine">{until ? `Available until ${until}, then never again. ` : ''}{extras ? `The finishes stay on sale; the founder extras come only with a purchase made by ${extrasUntil}, then never again. ` : ''}Cosmetic only: it changes looks, never performance, handling or scores. {HYPERCAR_MYSTERY ? '' : `Does not include the ${IOS_APP ? 'OC Hypercar' : 'OC Hypercar Founder Edition'}, which is a separate item.`}</p>
    </article>
  );
}

function Action({ item, locked, onBuy }: { item: Sku; locked: string | null; onBuy: (sku: string) => void }) {
  if (item.kind !== 'tip' && ownsSku(item.sku)) return <p className="store-act"><em className="store-owned">Owned</em></p>;
  if (locked) return <p className="store-act"><em className="store-locked">{locked}</em></p>;
  if (CONFIG.closed) return <p className="store-act"><SoldAt sku={item.sku} /></p>;
  const label = item.kind === 'tip' ? 'Choose an amount' : item.mode === 'subscription' ? 'Join' : `Buy · ${(IOS_APP && iapPrice(item.sku)) || money(item.price_cents)}`;
  return <p className="store-act"><button className="btn primary" onClick={() => onBuy(item.sku)} aria-label={`${item.kind === 'tip' ? 'Support' : 'Buy'} ${item.name}, ${shownPrice(item)}`}>{label}</button></p>;
}

// ------------------------------------------------------------------------------------------- account
function Account({ signin, setSignin, busy, onRestore }: { signin: boolean; setSignin: (v: boolean) => void; busy: boolean; onRestore: () => void }) {
  const s = account.current(), age = account.ageState();
  const badges = ['badge-founder-26', 'badge-supporter', 'badge-club'].filter(has).map((id) => entById(id)!);
  if (age === 'under13') return <div className="store-account"><p>The store is for players 13 and over. Every freeway, every mode and every car you can earn stays free to play.</p></div>;
  return (
    <div className="store-account" aria-label="Account">
      {s ? <>
        <div className="store-who">
          <p><small>Signed in{DEMO_STORE && s.test ? ' (test account)' : ''}</small><b>{s.email}</b></p>
          {badges.length > 0 && <ul className="store-badges">{badges.map((b) => <li key={b.id} className={b.id === 'badge-founder-26' ? 'founder' : ''}>{b.name}</li>)}</ul>}
        </div>
        <div className="row">
          <button className="btn" onClick={onRestore} disabled={busy}>{busy ? 'Restoring…' : 'Restore purchases'}</button>
          <button className="btn" onClick={() => void account.signOut()}>Sign out</button>
        </div>
      </> : signin ? <SignIn onDone={() => setSignin(false)} /> : <>
        <p>Not signed in. You only need an account to buy, or to get your items on another device.</p>
        <div className="row">
          <button className="btn" onClick={() => setSignin(true)}>Sign in</button>
          <button className="btn" onClick={onRestore}>Restore purchases</button>
        </div>
      </>}
    </div>
  );
}

// the neutral age question: no default, no hint of the cutoff, asked before the email
export function AgeGate() {
  const [m, setM] = useState(''), [y, setY] = useState(''), [err, setErr] = useState('');
  const go = () => {
    const r = account.answerAge(Number(y), Number(m));
    if (r === 'unknown') setErr('Choose a month and type the year, like 1998.');
  };
  return (
    <div className="store-step" role="group" aria-labelledby="store-age-q">
      <p id="store-age-q" className="store-q">What month and year were you born?</p>
      <div className="store-fields two">
        <Field label="Month"><select value={m} onChange={(e) => setM(e.target.value)}><option value="">Choose</option>{MONTHS.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}</select></Field>
        <Field label="Year"><input inputMode="numeric" maxLength={4} placeholder="YYYY" value={y} onChange={(e) => setY(e.target.value.replace(/\D/g, '').slice(0, 4))} /></Field>
      </div>
      {err && <p className="store-err" role="alert">{err}</p>}
      <div className="row"><button className="btn" onClick={go}>Continue</button></div>
    </div>
  );
}

export function SignIn({ onDone }: { onDone?: () => void }) {
  const [email, setEmail] = useState(''), [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle'), [err, setErr] = useState('');
  if (account.ageState() === 'unknown') return <AgeGate />;
  if (account.ageState() === 'under13') return <p>The store is for players 13 and over. Every freeway, every mode and every car you can earn stays free to play.</p>;
  if (state === 'sent') return <p className="store-note good" role="status">Check your email for the sign-in link and open it on this device. The store opens again when you come back.</p>;
  const send = async () => {
    setErr(''); setState('busy');
    const r = await account.requestLink(email);
    if (r.error) { setErr(r.error); setState('idle'); return; }
    if (r.sent) { setState('sent'); return; }
    onDone?.();
  };
  return (
    <form className="store-step" onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <Field label="Email"><input type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required /></Field>
      <p className="fine">{!DEMO_STORE ? 'We email you a one-tap sign-in link. No password.' : 'Test mode: this signs you straight in on this device. No email is sent.'}</p>
      {err && <p className="store-err" role="alert">{err}</p>}
      <div className="row"><button className="btn primary" type="submit" disabled={state === 'busy'}>{state === 'busy' ? 'Sending…' : 'Send my sign-in link'}</button></div>
    </form>
  );
}

// ------------------------------------------------------------------------------------------- what you own
function Locker({ game, onGarage }: { game: Game; onGarage: (l: Landing) => void }) {
  const car = game.profile.p.car, paints = ownedPaints(car), on = equippedPaintId(car);
  const others = list().map((o) => entById(o.entitlement)).filter((e): e is Entitlement => !!e && e.type !== 'paint' && !inGame(e.id) && e.type !== 'badge' && e.type !== 'credits-roll');
  const badgeLike = list().map((o) => entById(o.entitlement)).filter((e): e is Entitlement => !!e && (e.type === 'badge' || e.type === 'frame'));
  if (!paints.length && !badgeLike.length && !others.length && !has('plaque-founder-edition') && !has('car-oc-hyper') && !(DEMO_STORE && receipts().length)) return null;   // (nothing to say: no empty box)
  return (
    <section className="store-locker" aria-labelledby="store-locker-h">
      <h3 className="sect" id="store-locker-h">Your items</h3>
      {paints.length > 0 && <>
        <p className="store-q">Paint on your {CAR_NAMES[car] ?? car}</p>
        <div className="store-paints" role="group" aria-label={`Paint on your ${CAR_NAMES[car] ?? car}`}>
          <button className="store-paint" aria-pressed={!on} onClick={() => equipPaint(car, null)}><i className="store-sw factory" aria-hidden="true" />Factory paint</button>
          {paints.map((p) => <button key={p.id} className="store-paint" data-paint={p.id} aria-pressed={on === p.id} onClick={() => equipPaint(car, p.id)}><Swatch hex={swatchOf(p)} />{p.name}<small>{p.finish}</small></button>)}
        </div>
        <p className="fine">On the car you drive. Change cars in the Garage; each car keeps its own paint.</p>
      </>}
      {badgeLike.length > 0 && <p className="fine">On your run cards: {badgeLike.map((b) => b.name).join(', ')}.</p>}
      {has('plaque-founder-edition') ? <p className="fine store-serial">{serialOf('plaque-founder-edition') !== null ? `Your OC Hypercar Founder Edition: ${plaqueNumber(serialOf('plaque-founder-edition'))}.` : SAYS_TEST ? 'A test purchase gets no number, so your Founder Edition’s plaque reads TEST.' : 'Your OC Hypercar Founder Edition is in the Garage.'}</p>
        : has('car-oc-hyper') && <p className="fine store-serial">Your OC Hypercar is in the Garage.</p>}
      {has('car-oc-hyper') && <p className="store-act"><button type="button" className="btn" onClick={() => onGarage({ card: 'oc-hyper' })}>See your OC Hypercar</button></p>}
      {others.length > 0 && <p className="fine">Saved to your account, not in the game yet: {others.map((e) => e.name).join(', ')}.</p>}
      {DEMO_STORE && receipts().length > 0 && (
        <details className="store-receipts"><summary>Test receipts ({receipts().length})</summary>
          <ul>{receipts().map((r) => <li key={r.id}><b>{r.name}</b> {money(r.amount_cents, true)} · {new Date(r.at).toLocaleDateString()} · {r.id}</li>)}</ul>
        </details>
      )}
    </section>
  );
}

function ReturnNotice({ ret, onDismiss }: { ret: ReturnState; onDismiss: () => void }) {
  if (ret.kind === 'none') return null;
  if (ret.kind === 'waiting') return <p className="store-note info" role="status">Confirming your purchase with the server…</p>;
  if (ret.kind === 'cancelled') return <p className="store-note info" role="status">Checkout cancelled. Nothing was charged. <button className="store-link" onClick={onDismiss}>OK</button></p>;
  if (ret.kind === 'slow') return <p className="store-note info" role="status">{ret.message} <button className="store-link" onClick={onDismiss}>OK</button></p>;
  return <div className="store-note good" role="status"><ReceiptView r={ret.receipt} /><button className="store-link" onClick={onDismiss}>OK</button></div>;
}

function ReceiptView({ r }: { r: Receipt }) {
  return (
    <div className="store-receipt" aria-label="Receipt">
      <p className="eyebrow">Receipt{SAYS_TEST && r.test ? ' · test mode' : ''}</p>
      <dl>
        <div><dt>Item</dt><dd>{r.name}</dd></div>
        {r.paid !== '' && <div><dt>Amount</dt><dd>{r.paid ?? `${money(r.amount_cents, true)} ${r.currency.toUpperCase()}`}</dd></div>}
        {r.card && <div><dt>Card</dt><dd>{r.card}</dd></div>}
        <div><dt>Date</dt><dd>{new Date(r.at).toLocaleString()}</dd></div>
        <div><dt>Receipt no.</dt><dd className="mono">{r.id.length > 24 ? r.id.slice(0, 12) + '…' + r.id.slice(-6) : r.id}</dd></div>
        {r.number !== undefined && !r.why && <div><dt>Your number</dt><dd>{plaqueNumber(r.number)}</dd></div>}
        {r.roll_name && <div><dt>Founders roll</dt><dd>{r.roll_name} (we check each name first)</dd></div>}
      </dl>
      {SAYS_TEST && r.test && <p className="store-test-line">Test mode: nothing was charged.</p>}
    </div>
  );
}

function Terms() {
  return (
    <details className="store-terms" id="store-terms">
      <summary>{IOS_APP ? 'Store terms' : 'Store terms (draft)'}</summary>
      <ul>
        <li>You get a licence to use the items in OC Ultra, not ownership of them. A refund takes the items back, and the game can change.</li>
        <li>Looks only: no item changes speed, grip, handling, score, cash or XP. The one exception is {HYPERCAR_MYSTERY ? <>the Rovente in the Chad Pack, which runs Unleashed in Free Drive only ({FREE_DRIVE_ONLY}). In Pursuit it runs a race tune level with the best car you can earn, and its Free Drive earnings are capped at that tune's top speed.</> : <>the OC Hypercar, which runs Unleashed in Free Drive only ({FREE_DRIVE_ONLY}). It drives exactly the same however you get it: earned free on Founders' Road{IOS_APP ? ' or bought.' : ', bought as the regular car, or bought as a Founder Edition, which adds its number, Glacier Silver paint, Founder Ice lights, Founder Fire, its own wheel emblem and Ultra graphics, and nothing in how it drives.'} In Pursuit the OC Hypercar runs a race tune at or under the best car you can earn, with its ability off, and its Free Drive earnings are capped at that tune's top speed.</>} Cash is never sold. Ultra Gems and After Hours Cases have their own odds and terms in Rewards.</li>
        {!IOS_APP && !HYPERCAR_MYSTERY && <li>The Founder Edition: {FOUNDER_LIMIT} are made, ever, numbered 1 to {FOUNDER_LIMIT} by the store's server, one to a player. A number is held for you while you pay and goes back if you don't. A refunded number is retired, never sold again. If none is left when a payment arrives, it is refunded in full. Deleting your account gives up the number, its plaque and its paint for good: they can’t be restored or bought again.</li>}
        <li>For players 13 and over. Under 18, a parent or guardian must say yes first. The Chad Pack is for players 18 and over.</li>
        {IOS_APP ? <li>Refunds for purchases in the app are handled by Apple: ask at reportaproblem.apple.com. A refunded item leaves your items.</li> : <li>Refunds: ask within 14 days if you haven't used the item in a drive. An accidental purchase, or a minor's purchase without permission, is refunded any time.</li>}
        {IOS_APP ? <li>Your items belong to your Apple ID: on another iPhone signed in to the same Apple ID, tap Restore Purchases.</li> : <li>Your items are saved to your account: sign in with the same email on any device and tap Restore purchases.</li>}
        {IOS_APP ? null : <li>Subscriptions renew until you cancel, and you can cancel online in the store at any time.</li>}
      </ul>
      {/* TODO before anything is sold: a support email in the refunds line, and the owner's lawyer reads these terms */}
      {!IOS_APP && <p className="fine">These terms are a draft. The final ones come before anything is sold.</p>}
    </details>
  );
}

// ------------------------------------------------------------------------------------------- the checkout sheet
export function Checkout({ sku, preview, game, garage, onTold, onClose }: { sku: string; preview: boolean; game: Game; garage: string[]; onTold: (what: 'gone' | 'held') => void; onClose: () => void }) {
  const it = skuById(sku);
  const [, bump] = useState(0);
  const [adult, setAdult] = useState(false), [renew, setRenew] = useState(false);
  const [roll, setRoll] = useState(false), [rollName, setRollName] = useState(game.profile.p.username === 'Driver' ? '' : game.profile.p.username);
  const [tip, setTip] = useState(it?.custom_amount ? String(it.custom_amount.preset_cents / 100) : '');
  const [card, setCard] = useState(''), [exp, setExp] = useState(''), [cvc, setCvc] = useState('');
  const [state, setState] = useState<'form' | 'paying' | 'done'>('form');
  const [err, setErr] = useState(''), [gone, setGone] = useState(false), [receipt, setReceipt] = useState<Receipt | null>(null);
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => onStoreChange(() => bump((n) => n + 1)), []);
  useEffect(() => { head.current?.focus(); }, [state]);
  if (!it) return null;

  const sale = saleState(it), age = account.ageState(), s = account.current();
  const sub = it.mode === 'subscription', isTip = it.kind === 'tip', a = it.custom_amount;
  const tipCents = Math.round(Number(tip) * 100);
  const amount = isTip ? tipCents : it.price_cents;
  const per = it.interval === 'year' ? 'year' : 'month';
  const car = game.profile.p.car, fitsCar = (e: Entitlement | null) => !!e && e.type === 'paint' && (e.cars === 'all' || e.cars === car);
  const paint = it.grants.map(entById).find((e) => fitsCar(e) && (e!.exclusive || it.grants.length === 1)) ?? it.grants.map(entById).find(fitsCar);
  const pay = async () => {
    setErr(''); setState('paying');
    const r = await checkout({ sku, tipCents: isTip ? tipCents : undefined, adultOrGuardian: adult, renewalAgreed: renew, rollName: roll ? cleanRollName(rollName) : null, garage },
      CONFIG.live ? undefined : { number: card, expiry: exp, cvc });
    if (r.ok === true) { setReceipt(r.receipt); setState('done'); setCard(''); setCvc(''); return; }
    if (r.ok === 'redirect') return;                     // on the way to Stripe's page
    if (r.code === 'sold_out') { setGone(true); onTold('gone'); }     // no number could be held, so there is nothing to pay for
    if (r.code === 'all_held') onTold('held');                        // (one can come back: the button stays, to try again)
    setErr(r.message); setState('form');
  };
  const isCar = sku === HYPERCAR_SKU || sku === HYPERCAR_REGULAR_SKU;

  return (
    <div className="overlay center store store-sheet" role="dialog" aria-modal="true" aria-labelledby="store-sheet-h">
      <div className="panel narrow" data-sku={sku} data-paying={state === 'paying' ? '' : undefined}>
        {state === 'done' && receipt?.why ? <NoNumber why={receipt.why} head={head} onClose={onClose} /> : state === 'done' && receipt ? <>
          <p className="eyebrow">Thank you</p>
          <h2 id="store-sheet-h" ref={head} tabIndex={-1}>{isTip ? 'Thanks for the fuel' : 'It\'s yours to use'}</h2>
          <ReceiptView r={receipt} />
          <ul className="store-grants">{receipt.grants.map((g) => entById(g)).filter((e): e is Entitlement => !!e && e.type !== 'credits-roll').map((e) => <li key={e.id} className="got"><Swatch hex={swatchOf(e)} mark={markOf(e)} />{lineOf(sku, e)}</li>)}</ul>
          <div className="row">
            {paint && <button className="btn primary" onClick={() => { equipPaint(game.profile.p.car, paint.id); onClose(); }}>Use {paint.name}</button>}
            <button className={'btn' + (paint ? '' : ' primary')} data-sheet-close onClick={onClose}>Done</button>
          </div>
        </> : <>
          <p className="eyebrow">{DEMO_STORE ? 'Checkout · test mode' : 'Checkout'}</p>
          <h2 id="store-sheet-h" ref={head} tabIndex={-1}>{it.name}</h2>
          <p className="store-sheet-price">{isTip ? (CONFIG.live ? `From ${money(a!.minimum_cents)}, you choose` : money(Math.max(0, amount || 0), true)) : sub ? `${money(it.price_cents, true)} a ${per}` : (IOS_APP && iapPrice(it.sku)) || money(it.price_cents, true)}</p>
          {DEMO_STORE && <p className="store-test-tag">{TEST_TAG}</p>}
          <ul className="store-grants">{it.grants.map(entById).filter((e): e is Entitlement => !!e).map((e) => <li key={e.id}><Swatch hex={swatchOf(e)} mark={markOf(e)} />{lineOf(sku, e)}</li>)}{looksOf(it).map((t) => <li key={t}><Swatch mark="silver" />{t}</li>)}</ul>
          <Twice sku={sku} />
          <p className="store-q small">{isTip ? 'It unlocks nothing else, and the badge is the same at any amount.' : isCar ? TWO_TUNE : sku === CHAD_SKU ? CHAD_TUNE : LOOKS_ONLY}</p>
          {it.limit && <p className="store-q small store-held">{IOS_APP ? `A number is held for your account before Apple asks you to pay, and goes back if you don't. If no number is left by the time a payment goes through, you get the regular OC Hypercar at once, and we show you how to ask Apple for the money back.`
            : !DEMO_STORE ? 'A number is held for you while you pay, and goes back if you don\u2019t.' : 'A test purchase gets no number: the plaque reads TEST.'}</p>}

          {preview && !sale.ok && <p className="store-note info" role="status">Preview only. {sale.why}</p>}
          {!sale.ok && !preview && <p className="store-note bad" role="alert">{sale.why}</p>}

          {CONFIG.closed ? <><p className="store-act"><SoldAt sku={sku} /></p><div className="row"><button className="btn" data-sheet-close onClick={onClose}>Close</button></div></> : age === 'unknown' ? <AgeGate /> : it.min_age === 18 && account.under18() ? <><p className="store-note info">{it.name} is for players 18 and over.</p><div className="row"><button className="btn" data-sheet-close onClick={onClose}>Close</button></div></> : age === 'under13' ? <p className="store-note info">The store is for players 13 and over. Every freeway, every mode and every car you can earn stays free to play.</p>
            : IOS_APP && it.limit && carAccount() === '' ? <AppSignIn onDone={() => bump((n) => n + 1)} onClose={onClose} />
            : IOS_APP ? <AppBuy it={it} sale={sale.ok && !preview && !gone} adult={adult} setAdult={setAdult} err={err} paying={state === 'paying'} onPay={() => void pay()} onClose={onClose} />
            : !s ? <><p className="store-q">Sign in, so your items are saved to your account.</p><SignIn /></> : <>
              <p className="fine">Signed in as {s.email}{DEMO_STORE && s.test ? ' (test account)' : ''}.</p>

              {isTip && a && (!DEMO_STORE
                ? <p className="fine">You choose the amount on Stripe's page, from {money(a.minimum_cents)} to {money(a.maximum_cents)}.</p>
                : <div className="store-step" role="group" aria-labelledby="store-tip-q">
                    <p className="store-q" id="store-tip-q">How much?</p>
                    <div className="seg">{[2, 5, 10, 20].filter((d) => d * 100 >= a.minimum_cents && d * 100 <= a.maximum_cents).map((d) => <button key={d} aria-pressed={tipCents === d * 100} onClick={() => setTip(String(d))}>${d}</button>)}</div>
                    <Field label={`Or type an amount in dollars (${money(a.minimum_cents)} to ${money(a.maximum_cents)})`}><input inputMode="numeric" value={tip} onChange={(e) => setTip(e.target.value.replace(/[^\d]/g, '').slice(0, 3))} /></Field>
                  </div>)}

              {sku === FOUNDER_SKU && (
                <div className="store-step">
                  <label className="store-check"><input type="checkbox" checked={roll} onChange={(e) => setRoll(e.target.checked)} /><span>Put my name on the Founders roll in the game's credits (optional; we check each name first)</span></label>
                  {roll && <Field label="Name on the roll (letters, numbers, spaces; up to 24)"><input maxLength={24} value={rollName} onChange={(e) => setRollName(e.target.value)} /></Field>}
                </div>
              )}

              {sub && (
                <div className="store-step">
                  <div className="store-renew" aria-label="Renewal terms">
                    <p><b>{money(it.price_cents, true)} a {per}, renews automatically every {per} until you cancel.</b></p>
                    <p>You're billed {money(it.price_cents, true)} today, then again every {per} on the same date.</p>
                    <p>Cancel online any time in the store (Account), the same way you joined. You keep it until the end of the {per} you paid for, and you keep every club paint you received.</p>
                    <p>We email you these terms and how to cancel{per === 'year' ? ', and remind you before each yearly renewal' : ''}. We tell you before any price change.</p>
                  </div>
                  <label className="store-check"><input type="checkbox" checked={renew} onChange={(e) => setRenew(e.target.checked)} /><span>I agree to these renewal terms: {money(it.price_cents, true)} a {per} until I cancel.</span></label>
                </div>
              )}

              <label className="store-check"><input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} /><span>I'm 18 or over, or a parent or guardian has said yes.</span></label>
              <p className="store-licence">You're getting a licence to use {isTip ? 'the badge' : 'these items'} in OC Ultra, not ownership of them. <a href="#store-terms" onClick={() => { const d = document.getElementById('store-terms') as HTMLDetailsElement | null; if (d) d.open = true; onClose(); }}>Terms</a></p>

              {!DEMO_STORE ? <>
                <p className="fine">Stripe's secure page takes your card, Apple Pay or Google Pay. We never see your card.</p>
                {err && <p className="store-err" role="alert">{err}</p>}
                <div className="row">
                  <button className="btn primary" disabled={state === 'paying' || !sale.ok || preview || gone} onClick={() => void pay()}>{state === 'paying' ? 'Opening checkout…' : sub || isTip ? 'Checkout' : `Checkout · ${money(it.price_cents, true)}`}</button>
                  <button className="btn" data-sheet-close onClick={onClose}>Cancel</button>
                </div>
              </> : <>
                <div className="store-card" role="group" aria-label="Test card">
                  <Field label="Card number"><input value={card} onChange={(e) => setCard(formatCard(e.target.value))} inputMode="numeric" autoComplete="off" placeholder="4242 4242 4242 4242" maxLength={23} aria-describedby="store-card-hint" /></Field>
                  <div className="store-fields two">
                    <Field label="Expiry"><input value={exp} onChange={(e) => setExp(formatExpiry(e.target.value))} inputMode="numeric" autoComplete="off" placeholder="MM/YY" maxLength={5} /></Field>
                    <Field label="CVC"><input value={cvc} onChange={(e) => setCvc(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" autoComplete="off" placeholder="123" maxLength={4} /></Field>
                  </div>
                  <p className="fine" id="store-card-hint">Test mode: nothing is charged and nothing leaves this device. 4242 4242 4242 4242 succeeds, 4000 0000 0000 0002 is declined. Use any future date and any 3 digits. Real cards are refused.</p>
                </div>
                {err && <p className="store-err" role="alert">{err}</p>}
                <div className="row">
                  <button className="btn primary" disabled={state === 'paying' || !sale.ok || preview} onClick={() => void pay()}>{state === 'paying' ? 'Processing…' : `Pay ${money(Math.max(0, amount || 0), true)}${sub ? ' a ' + per : ''} (test)`}</button>
                  <button className="btn" data-sheet-close onClick={onClose}>Cancel</button>
                </div>
              </>}
            </>}
          {!CONFIG.closed && (age !== 'ok' || (IOS_APP ? false : !s)) && <div className="row"><button className="btn" data-sheet-close onClick={onClose}>Cancel</button></div>}
        </>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------------- the iPhone app build
// what the app's store shows: what its first version sells (catalog-app.ts APP_SELLS) and everything you own; anything else
// only with SHOW_COMING_SOON. (the Hypercar's two items share one section, drawn under the numbered one's place in the list)
function appShown(it: Sku): boolean {
  return SHOW_COMING_SOON || ownsSku(it.sku) || it.sku === HYPERCAR_SKU || (inApp(it.sku) && saleState(it).ok);
}
// the app's account row: no email and no sign-in (the Apple ID is the account), and Restore Purchases (Apple requires it)
function AppAccount({ busy, onRestore }: { busy: boolean; onRestore: () => void }) {
  if (account.ageState() === 'under13') return <div className="store-account"><p>The store is for players 13 and over. Every freeway, every mode and every car you can earn stays free to play.</p></div>;
  return (
    <div className="store-account" aria-label="Purchases">
      <p>Bought before, or on another iPhone?</p>
      <div className="row"><button className="btn" id="store-restore" onClick={onRestore} disabled={busy}>{busy ? 'Restoring…' : 'Restore Purchases'}</button></div>
    </div>
  );
}
// A payment through Apple that got no number (none was left when it went through, or the player had one): what
// happened, said plainly, and how to ask Apple for the money back, since only Apple can give it
function NoNumber({ why, head, onClose }: { why: 'none_left' | 'duplicate'; head?: React.RefObject<HTMLHeadingElement>; onClose: () => void }) {
  const w = why === 'none_left' ? noNumber : secondNumber;
  return <div className="store-nonumber" role={head ? undefined : 'status'}>
    <h2 id={head ? 'store-sheet-h' : undefined} ref={head} tabIndex={-1}>{w.title}</h2>
    <p>{w.what}</p>
    <p className="store-q">To get your money back</p>
    <ol>{w.how.map((t) => <li key={t}>{t}</li>)}</ol>
    <div className="row">
      <button className="btn primary" onClick={() => openExternal(APPLE_REFUND_URL)}>Ask Apple for a refund</button>
      <button className="btn" data-sheet-close onClick={onClose}>OK</button>
    </div>
  </div>;
}
// ...the same, on the store itself, for one that finished while the app was closed (an Ask to Buy, a lost connection)
function Unnumbered() {
  const [, bump] = useState(0);
  return <>{unnumbered().map((u) => <NoNumber key={u.id} why={u.why} onClose={() => { toldUnnumbered(u.id); bump((n) => n + 1); }} />)}</>;
}
// a Founder Edition's number belongs to an account, so the app asks for one before it is bought (Sign in with Apple)
function AppSignIn({ onDone, onClose }: { onDone: () => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const go = () => { setErr(''); setBusy(true); void carSignIn().then((ok) => { if (ok) onDone(); }, (e) => setErr(e instanceof Error ? e.message : 'Sign-in did not finish. Try again.')).finally(() => setBusy(false)); };
  return <>
    <p className="store-q">Sign in first, so your number is saved to your account and follows you to another iPhone.</p>
    {err && <p className="store-err" role="alert">{err}</p>}
    <div className="row"><button className="btn primary" id="store-iap-signin" disabled={busy} onClick={go}>{busy ? 'Signing in…' : 'Sign in with Apple'}</button><button className="btn" data-sheet-close onClick={onClose}>Cancel</button></div>
  </>;
}
// the app's checkout: the age box and the licence, then Apple's own purchase sheet (no card fields here, ever)
function AppBuy({ it, sale, adult, setAdult, err, paying, onPay, onClose }: { it: Sku; sale: boolean; adult: boolean; setAdult: (v: boolean) => void; err: string; paying: boolean; onPay: () => void; onClose: () => void }) {
  return <>
    <label className="store-check"><input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} /><span>{it.min_age === 18 ? 'I\'m 18 or over.' : 'I\'m 18 or over, or a parent or guardian has said yes.'}</span></label>
    <p className="store-licence">You're getting a licence to use these items in OC Ultra, not ownership of them. Apple takes the payment with your Apple ID; we never see your card.</p>
    <p className="fine">One payment, no subscription. It is saved to your Apple ID: Restore Purchases brings it back on another iPhone.</p>
    {err && <p className="store-err" role="alert">{err}</p>}
    <div className="row">
      <button className="btn primary" id="store-iap-buy" disabled={paying || !sale} onClick={onPay}>{paying ? 'Opening the App Store…' : `Buy · ${iapPrice(it.sku) ?? money(it.price_cents, true)}`}</button>
      <button className="btn" data-sheet-close onClick={onClose}>Cancel</button>
    </div>
  </>;
}
