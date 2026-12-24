// The full-screen ad after every 5th run, on the results screen only (owner, 2026-12-23). The rule is fifth-run.ts; this
// file is the wiring: the count on the device, an ad kept ready, the moment on the results screen, the sound, the way back.
// Started once by AdLayer.tsx, so it is in the app build's ad chunk only.
//
// The moment: the results are up for READ_MS and nobody has touched anything. A tap, a key or a scroll in that time cancels it (it
// stays due). No ad ready by then: nothing is shown and nothing is said. The results never wait for an ad.
import { adHooks } from './hooks';
import type { AdProvider } from './provider';
import { isDue, isPlay, isSoon, maySee, purchaseMemory, readCount, READ_MS } from './fifth-run';
import type { Player } from './fifth-run';
import { has, list } from '../store/entitlements';
import { CATALOG, saleState } from '../store/catalog';
import { ageState } from '../store/account';
import { CONFIG } from '../store/config';
import { onStoreChange } from '../store/bus';
import { adFree, wallet, walletStatus } from '../ultra/wallet';
import { onUltra } from '../ultra/bridge';

const COUNT_KEY = 'ocu.ads.plays', BOUGHT_KEY = 'ocu.ads.bought';
/** Google's interstitials go stale an hour after they load; ours are asked for again a little before that */
const FRESH_MS = 55 * 60e3;
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage off: this session's own count goes on */ } };

/** the store item that takes the ads away, when this build's store has it on sale to this player (today: the Founders Package) */
const removeAdsItem = () => (ageState() === 'under13' ? undefined : CATALOG.find((s) => s.grants.includes('no-ads') && saleState(s).ok));

export function resultsAd(provider: AdProvider, consented: () => boolean) {
  let count = readCount(read(COUNT_KEY)), readyAt = 0, loading = false, showing = false, last = '';
  let cancel: (() => void) | null = null;
  const save = (n: number) => { count = n; write(COUNT_KEY, String(n)); };
  const memory = purchaseMemory(CONFIG.live, read(BOUGHT_KEY) === '1', () => write(BOUGHT_KEY, '1'));
  const player = (): Player => ({ consented: consented(), noAds: has('no-ads') || adFree(), owned: list(), wallet: walletStatus() ? null : wallet(), before: memory.known() });
  const allowed = () => maySee(player());
  // a real purchase is remembered as it is seen, whatever the count: at the start, and at every change in the store or the gem wallet
  const note = () => memory.note(player());
  const offs = [onStoreChange(note), onUltra(note)];
  note();
  const ready = () => readyAt > 0 && Date.now() - readyAt < FRESH_MS;
  /** have an ad ready for the next results that may show one */
  const prepare = () => {
    if (loading || ready() || showing || !isSoon(count) || !allowed()) return;
    loading = true;
    void provider.loadInterstitial().catch(() => false).then((ok) => { loading = false; readyAt = ok ? Date.now() : 0; });
  };
  /** nothing but the results is on the screen: no store, no sheet, no question, no lost picture's card */
  const alone = () => {
    const r = document.querySelector('.overlay > .panel.result');
    return !!r && !document.hidden && !document.querySelector('[aria-modal="true"]') && [...document.querySelectorAll('.overlay')].every((o) => o.contains(r));
  };
  async function show() {
    const g = adHooks.game!, was = count, item = removeAdsItem();
    showing = true; readyAt = 0; last = 'shown';
    save(0);                             // (counted as it goes up: an app closed under the ad does not show it twice)
    g.quiet(true);
    const r = await provider.showInterstitial({ removeAds: !!item }).catch(() => 'failed' as const);
    g.quiet(false);
    showing = false;
    if (r === 'failed') { save(was); last = 'failed'; }
    if (r === 'store' && item) {
      adHooks.store?.();
      for (let i = 0; i < 20; i++) {
        await new Promise((f) => setTimeout(f, 100));
        const card = document.querySelector(`.store-panel [data-sku="${item.sku}"]`);
        if (card) { card.scrollIntoView({ block: 'start' }); break; }
      }
    }
  }
  adHooks.results = (r) => {
    cancel?.();
    if (!isPlay(r)) return;
    save(count + 1);
    note();
    prepare();
    if (!isDue(count) || r.rewarded) { last = r.rewarded ? 'rewarded' : 'not due'; return; }
    const g = adHooks.game, id = g?.resultsUp() ?? 0;
    const stop = () => { cancel?.(); last = 'tapped'; };
    const key = (e: KeyboardEvent) => { if (!e.repeat) stop(); };
    const on = ['pointerdown', 'click', 'wheel'] as const;
    let timer = 0, off = false;
    const moment = () => {
      cancel?.();
      if (!g || !id || g.resultsUp() !== id || !alone()) { last = 'left'; return; }
      if (!allowed()) { last = 'not for this player'; return; }
      if (!ready()) { last = 'none ready'; return; }
      void show();
    };
    // (the 1.5 s begin once the results have been drawn, however slow the phone)
    requestAnimationFrame(() => requestAnimationFrame(() => { if (!off) timer = window.setTimeout(moment, READ_MS); }));
    cancel = () => { cancel = null; off = true; clearTimeout(timer); on.forEach((t) => removeEventListener(t, stop, true)); removeEventListener('keydown', key, true); };
    on.forEach((t) => addEventListener(t, stop, { capture: true, passive: true })); addEventListener('keydown', key, true);
    last = 'waiting';
  };
  return {
    prepare,
    /** for the tests: the plays since the last ad, whether one is ready, and what the last results came to */
    state: () => ({ count, ready: ready(), loading, showing, last, allowed: allowed() }),
    stop: () => { cancel?.(); offs.forEach((f) => f()); adHooks.results = null; },
  };
}
