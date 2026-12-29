// The one sheet about the Ultra graphics add-on (owner, 2026-12-21; owner-refs/briefs/ultra-graphics-addon-2026-12-21.md),
// opened from Settings > Graphics, the Store's card and the card at the end of the free try: the same place in Retro Low and
// in Ultra (the game's own pictures), what it is in one line, the free try, the price, Buy and Restore. Who may use Ultra,
// the try's seconds and whether this device can run it are src/store/ultra.ts; buying is the Store's own checkout.
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import './ultra.css';
import { CONFIG, DEMO_STORE } from '../store/config';
import { ULTRA_SKU, HYPERCAR_SKU, skuById, money, saleState } from '../store/catalog';
import { ultraGated, ultraOwned, ultraAllowed, ultraFit, canTry, tryUsed, tryLeft, tryRunning, startTry, crashedOnce, TRY_S } from '../store/ultra';
import { has, restore } from '../store/entitlements';
import { ageState } from '../store/account';
import { PAYMENTS, onSaleFromServer } from '../store/payments';
import { founderCard } from '../store/hypercar';
import { iapPrice } from '../store/iap';
import { onStoreChange } from '../store/bus';
import { IOS_APP } from '../platform';
import type { Game } from '../game/Game';
import { Checkout, SignIn } from './Store';
import retroShot from './assets/ultra-off.webp';
import ultraShot from './assets/ultra-on.webp';

/** the add-on's price: Apple's own in the app (the player's currency), the catalog's elsewhere. Written nowhere else */
export const ultraPrice = () => (IOS_APP && iapPrice(ULTRA_SKU)) || money(skuById(ULTRA_SKU)!.price_cents);
export const clock = (s: number) => `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`;
export const Lock = () => <svg className="u-lock" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4.75 7V5a3.25 3.25 0 0 1 6.5 0v2" fill="none" stroke="currentColor" strokeWidth="1.6" /><rect x="3" y="7" width="10" height="7" rx="1.6" fill="currentColor" /></svg>;

// the two pictures, one over the other, with a handle between them (a real slider: a finger, a mouse or the arrow keys)
function Compare() {
  const [at, setAt] = useState(50);
  // a finger anywhere on the picture moves the handle (owner's iPhone, 2026-12-28: the hidden range input alone did not
  // slide in the app; iOS only moves a range from its thumb). The input stays for the keyboard and screen readers.
  const move = (e: ReactPointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (r.width > 0) setAt(Math.round(Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100))));
  };
  return (
    <figure className="u-cmp" style={{ '--at': `${at}%` } as CSSProperties}
      onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not capturable */ } move(e); }}
      onPointerMove={(e) => { if (e.buttons || e.pointerType === 'touch') move(e); }}>
      <img src={retroShot} alt="" draggable={false} />
      <img className="u-cmp-on" src={ultraShot} alt="" draggable={false} />
      <span className="u-tag off" aria-hidden="true">Retro Low</span><span className="u-tag on" aria-hidden="true">Ultra</span>
      <i className="u-cmp-line" aria-hidden="true"><b><svg viewBox="0 0 20 12" width="20" height="12"><path d="M6 1L1 6l5 5M14 1l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></b></i>
      <input type="range" min={0} max={100} step={1} value={at} onChange={(e) => setAt(Number(e.target.value))} aria-label="Compare the same view in Retro Low and Ultra" aria-valuetext={`${at}% Retro Low, ${100 - at}% Ultra`} />
      <figcaption className="sr">The same place in the game, drawn in Retro Low on the left and in Ultra on the right.</figcaption>
    </figure>
  );
}

export interface UltraSheetProps {
  game: Game;
  /** where it was opened: the menu, a paused Free Drive, or a paused Pursuit run */
  from: 'menu' | 'free' | 'pursuit';
  /** the player wants Ultra: their saved choice becomes Ultra, so owning it applies at once */
  onWant: () => void;
  /** the free try is running: drive (from the menu, a new Free Drive; from a paused one, that same drive) */
  onDrive: () => void;
  onClose: () => void;
}
export function UltraSheet({ game, from, onWant, onDrive, onClose }: UltraSheetProps) {
  const [, bump] = useState(0);
  const [buying, setBuying] = useState(false), [signin, setSignin] = useState(false), [busy, setBusy] = useState(false), [getting, setGetting] = useState(false);
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);
  // is there a Founder Edition to buy today? A live store's own server says; until it has, the sheet says nothing about it
  const [founderSale, setFounderSale] = useState(() => !IOS_APP && founderCard({ plaque: false, car: false, earned: false }, { shop: IOS_APP ? 'app' : CONFIG.live ? 'live' : CONFIG.closed ? 'preview' : 'test', server: 'asking', told: false, paying: false }, HYPERCAR_SKU).state === 'buy');
  const head = useRef<HTMLHeadingElement>(null), alive = useRef(true), mine = useRef<HTMLDivElement>(null);
  useEffect(() => {
    alive.current = true;
    const back = document.activeElement as HTMLElement | null, off = onStoreChange(() => bump((n) => n + 1));
    head.current?.focus({ preventScroll: true });
    if (IOS_APP) void PAYMENTS.prices().then(() => alive.current && bump((n) => n + 1));
    else if (CONFIG.live) {
      void restore();                                              // (bought or refunded on another device since)
      void onSaleFromServer().then((r) => alive.current && setFounderSale(!!r && founderCard({ plaque: false, car: false, earned: false }, { shop: 'live', server: { live: r.livemode, onSale: r.on_sale, left: r.left?.[HYPERCAR_SKU] ?? null, soldOut: r.sold_out?.[HYPERCAR_SKU] === true }, told: false, paying: false }, HYPERCAR_SKU).state === 'buy'));
    }
    return () => { alive.current = false; off(); if (back?.isConnected) back.focus({ preventScroll: true }); };
  }, []);
  // the keyboard stays in the sheet (Tab goes round it); Escape is App's, like every other panel's
  const trap = (e: React.KeyboardEvent) => {
    if (e.key !== 'Tab' || buying) return;
    const els = [...(mine.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input, select, a[href]') ?? [])], a = document.activeElement;
    if (!els.length) return;
    if (e.shiftKey && (a === els[0] || a === head.current)) { e.preventDefault(); els[els.length - 1].focus(); }
    else if (!e.shiftKey && a === els[els.length - 1]) { e.preventDefault(); els[0].focus(); }
  };
  const it = skuById(ULTRA_SKU)!, sale = saleState(it), owned = ultraOwned(), fit = ultraFit(), minor = ageState() === 'under13';
  const founder = has('plaque-founder-edition'), used = tryUsed(), left = tryLeft(), price = ultraPrice();
  const offerTry = canTry() && from !== 'pursuit' && fit !== 'crashed';
  // (a test build with the lock off has Ultra open for everybody, so nothing there hangs on this device)
  const fits = fit === 'good' || !ultraGated(), closed = CONFIG.closed;
  const sell = !owned && !minor && fits && sale.ok && !closed, slow = fit === 'struggles' && !crashedOnce() && used && left <= 0;
  // (no Buy here yet, or ever for a player under 13: the price is still said. Not on a device it isn't sold on)
  const later = !owned && !sell && sale.ok && !closed && fit !== 'crashed' && !slow, car = skuById(HYPERCAR_SKU)!;
  const go = async () => {
    if (!startTry()) { setNote({ text: 'This browser keeps nothing between visits, so the free try can\u2019t be counted here.', ok: false }); return; }
    if (from === 'menu') { onDrive(); return; }
    // the same drive, in place: Ultra is built under the picture that is on the screen, then the drive carries on
    setGetting(true);
    await game.warmIdle();
    if (!alive.current) return;
    if (!tryRunning()) { setGetting(false); return; }              // (the phone ran out of memory: "Graphics reset" says so)
    onDrive();
  };
  const doRestore = async () => {
    onWant(); setNote(null);
    setBusy(true);
    const r = await (IOS_APP ? PAYMENTS.restore() : restore());
    if (!alive.current) return;
    setBusy(false);
    setNote(ultraOwned() ? { text: 'Ultra graphics is yours. Restored.', ok: true } : { text: r.message, ok: r.ok });
    if (!r.ok && !IOS_APP) setSignin(true);
  };
  const buy = () => { onWant(); setNote(null); setBuying(true); };
  return (
    <>
      <div className="overlay center themed ultra-ov" role="dialog" aria-modal="true" aria-labelledby="ultra-h" onKeyDown={trap}>
        <div className="panel u-sheet" ref={mine} data-fit={fit} data-owned={owned ? 'true' : undefined}>
          <button type="button" className="u-x" aria-label="Close" onClick={onClose}><svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><path d="M1 1l12 12M13 1L1 13" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg></button>
          <Compare />
          <div className="u-body">
            <h2 id="ultra-h" ref={head} tabIndex={-1}>Ultra graphics</h2>
            <p className="u-what">The whole county at full detail: soft light, reflections, finer shadows and denser scenery.</p>
            <p className="u-looks">Looks only. Cars, streets, rewards and scores are the same in Retro Low, which stays free.</p>
            {getting ? <p className="u-note" role="status">Getting Ultra ready. Your drive carries on where you left it.</p>
            : owned ? <>
              <p className="u-yours" role="status">{founder ? 'Included with your Founder Edition.' : 'Owned.'} Turn it on or off any time in Settings, under Graphics.</p>
              <div className="u-acts"><button type="button" className="btn primary" onClick={() => { onWant(); onClose(); }}>Use Ultra</button></div>
            </> : <>
              {/* what this device can do comes before any price; that it is paid, and how much, is said before the free try, never after */}
              {!fits && <p className="u-fit" data-fit={fit}>{fit === 'crashed' ? 'This device ran out of graphics memory in Ultra, so we don\u2019t sell it here. Retro Low is made for it.'
                : crashedOnce() ? (left > 0 ? 'The game closed once while it drew Ultra on this device. Try it first: you can buy it only once it has run well here.'
                  : 'The game closed once while it drew Ultra on this device. Run the graphics check first, in the main menu\u2019s Settings: when Ultra passes it, you can buy it here.')
                : fit === 'struggles' ? (slow ? 'Ultra ran slow on this device, so we don\u2019t sell it here. Retro Low is made for it.' : 'Ultra may run slow on this device. Try it first: you can buy it only once it has run well here.')
                : 'Ultra asks a lot of a phone. Try it first: you can buy it once it has run well on this one.'}</p>}
              {sell && <div className="u-price"><b>{price}</b><span>one payment, no subscription</span>{(DEMO_STORE || IOS_APP) && <small>{IOS_APP ? 'Paid with your Apple ID' : 'Test mode · nothing is charged'}</small>}</div>}
              {later && <p className="u-paid">A paid add-on: {price} once{fits ? '' : ', if it runs well here'}.{DEMO_STORE && <small>Test mode · nothing is charged</small>}</p>}
              <div className="u-acts">
                {offerTry && <button type="button" className={'btn' + (used && sell ? '' : ' primary')} onClick={() => void go()}>{used ? `Carry on your free try · ${clock(left)} left` : `Try it free for ${TRY_S / 60} minutes`}</button>}
                {sell && <button type="button" className={'btn' + (offerTry && !used ? '' : ' primary')} onClick={buy} aria-label={`Buy ${it.name}, ${price}, one time`}>Buy · {price}</button>}
              </div>
              {offerTry && !used && <p className="u-small">The try is one Free Drive on this device. No payment, no account.</p>}
              {canTry() && from === 'pursuit' && <p className="u-small">Your free {used ? `${clock(left)} of Ultra is` : `${TRY_S / 60} minutes of Ultra are`} for Free Drive. End this run and {used ? 'it' : 'they'}{'\u2019'}ll be waiting here.</p>}
              {minor ? <p className="u-small">Buying is for players 13 and over.</p> : closed ? <p className="u-small">{price} once, sold in the iPhone app. The app isn{'\u2019'}t out yet, and nothing is sold on this page.</p>
                : sell && <p className="u-small">13 and over. Under 18, a parent or guardian says yes first. {founderSale && saleState(car).ok && ` The ${money(car.price_cents)} Founder Edition includes it.`}</p>}
              {signin && !IOS_APP && <div className="store"><SignIn onDone={() => { setSignin(false); void doRestore(); }} /></div>}
              {!minor && !closed && !signin && <button type="button" className="u-restore" disabled={busy} onClick={() => void doRestore()}>{busy ? 'Restoring\u2026' : 'Restore purchases'}</button>}
            </>}
            {note && <p className={'u-note' + (note.ok ? ' ok' : '')} role="status">{note.text}</p>}
          </div>
        </div>
      </div>
      {buying && <Checkout sku={ULTRA_SKU} preview={false} game={game} garage={game.profile.p.vehicles} onTold={() => undefined} onClose={() => { setBuying(false); if (ultraAllowed() && ultraOwned()) onClose(); else head.current?.focus({ preventScroll: true }); }} />}
    </>
  );
}

/** the end of the free try, over the drive: one quiet card, once. The drive goes on under it */
export function UltraEnd({ onSee, onNo }: { onSee: () => void; onNo: () => void }) {
  return (
    <div className="ultra-end" role="status">
      <p><b>That was Ultra</b><span>You're back on Retro Low.</span></p>
      <button type="button" className="btn" onClick={onSee}>See it</button>
      <button type="button" className="u-no" onClick={onNo}>Not now</button>
    </div>
  );
}
