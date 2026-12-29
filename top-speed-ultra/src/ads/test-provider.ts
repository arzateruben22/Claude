// The test ad provider (src/ads/provider.ts AdProvider): everything an ad does, with no network and no ad company.
// Labelled "Test ad" everywhere. Used in the app build until the owner's AdMob account exists and the plugin is
// installed on the Mac (admob.ts); then it stays the fallback when AdMob isn't there.
//
// Its rewarded "ad" is one of our own house creatives on a full-screen card with a 5-second count: closing it after the
// count is a full view ('rewarded'); "Skip" before it is not ('skipped'). Test hooks (tests/app-build.mjs group `ads`):
// window.__adsTest = { noFill: true } makes the next loads fail (the "no ad right now" path), { seconds: n } changes the count.
//
// Its full-screen ad (the results screen after every 5th run) is one of our own cars on the game's own street, both pictures
// the main menu already carries: Close, top right, counts down 5 seconds and then works, and so does Escape.
import type { AdProvider, Consent, InterstitialResult, RewardedResult, Tracking } from './provider';
import { HOUSE } from './creatives';
import street from '../ui/menu/art/street.webp';
import gt from '../ui/menu/art/rossini-gt.webp';
import { HYPERCAR_MYSTERY } from '../game/mystery';
import hyper from '../ui/menu/art/oc-hyper.webp';

type TestKnobs = { noFill?: boolean; seconds?: number; tracking?: Tracking; umpRequired?: boolean };
const knobs = (): TestKnobs => (globalThis as unknown as { __adsTest?: TestKnobs }).__adsTest ?? {};

// (every claim is one the game backs: creatives.ts)
const FULL = [
  { pic: gt, head: 'Rossini GT', line: 'Every mile counts. Your garage grows as you drive.' },
  ...(HYPERCAR_MYSTERY ? [] : [{ pic: hyper, head: 'OC Hypercar', line: 'Earn it free: 400 miles and a 4:00 Heat 5 chase.' }]),
];
const COUNT_S = 5;                       // (the longest an ad of ours may keep its Close waiting)

let loaded = false, n = 0, full = false, m = 0;
export const TEST_ADS: AdProvider = {
  id: 'test',
  label: 'Test ad',
  async consent() { return { required: !!knobs().umpRequired, canPersonalize: !knobs().umpRequired }; },
  async trackingStatus() { return knobs().tracking ?? 'unavailable'; },
  async requestTracking() { return knobs().tracking ?? 'unavailable'; },
  async init(_c: Consent) { /* nothing to start: no SDK, no network */ },
  async loadRewarded() {
    await new Promise((r) => setTimeout(r, 300));
    loaded = !knobs().noFill;
    return loaded;
  },
  showRewarded(): Promise<RewardedResult> {
    if (!loaded) return Promise.resolve('failed');
    loaded = false;
    const seconds = knobs().seconds ?? 5;
    return new Promise((done) => {
      const el = document.createElement('div');
      el.className = 'ad-full'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Test ad');
      el.innerHTML = '<p class="ad-tag">Test ad</p><canvas class="ad-full-art" width="1024" height="320" aria-hidden="true"></canvas>'
        + '<p class="ad-full-note">This is a test ad from OC Ultra itself: no ad company, nothing sent.</p>'
        + '<p class="ad-full-count" aria-live="polite"></p><div class="row"><button class="btn" data-skip>Skip (no continue)</button><button class="btn primary" data-close hidden>Close · continue the chase</button></div>';
      const art = HOUSE[n++ % HOUSE.length], cv = el.querySelector('canvas') as HTMLCanvasElement, cx = cv.getContext('2d');
      if (cx) art.draw(cx, cv.width, cv.height);
      document.body.append(el);
      const count = el.querySelector('.ad-full-count') as HTMLElement, close = el.querySelector('[data-close]') as HTMLButtonElement, skip = el.querySelector('[data-skip]') as HTMLButtonElement;
      let left = seconds;
      const tick = () => { count.textContent = left > 0 ? `Reward in ${left} s` : 'Reward earned: you can close the ad'; };
      tick();
      const t = setInterval(() => { left--; tick(); if (left <= 0) { clearInterval(t); close.hidden = false; skip.hidden = true; close.focus(); } }, 1000);
      const end = (r: RewardedResult) => { clearInterval(t); el.remove(); done(r); };
      close.onclick = () => end('rewarded');
      skip.onclick = () => end('skipped');
      skip.focus();
    });
  },
  async loadInterstitial() {
    await new Promise((r) => setTimeout(r, 300));
    full = !knobs().noFill;
    return full;
  },
  showInterstitial({ removeAds }): Promise<InterstitialResult> {
    if (!full) return Promise.resolve('failed');
    full = false;
    return new Promise((done) => {
      const ad = FULL[m++ % FULL.length], app = document.getElementById('root'), was = document.activeElement as HTMLElement | null;
      const el = document.createElement('div');
      el.className = 'ad-inter'; el.tabIndex = -1;
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', `Test ad: ${ad.head}, from OC Ultra`);
      el.innerHTML = `<div class="ai-art" aria-hidden="true"><img class="ai-street" src="${street}" alt=""><img class="ai-car" src="${ad.pic}" alt=""></div>`
        + '<div class="ai-top"><p class="ad-tag">Test ad</p><button type="button" class="ai-close"></button></div>'
        + `<div class="ai-copy"><p class="ai-by">OC Ultra</p><h2>${ad.head}</h2><p class="ai-line">${ad.line}</p>`
        + '<p class="ai-note">A test ad from the game itself. No ad company, nothing sent. Ultra graphics sold separately.</p>'
        + (removeAds ? '<button type="button" class="ai-store">Remove ads</button>' : '') + '</div><p class="ai-say" role="status"></p>';
      document.body.append(el);
      const close = el.querySelector('.ai-close') as HTMLButtonElement, store = el.querySelector('.ai-store') as HTMLButtonElement | null, say = el.querySelector('.ai-say') as HTMLElement;
      let left = Math.min(COUNT_S, knobs().seconds ?? COUNT_S);
      const tick = () => {
        const open = left <= 0;
        close.setAttribute('aria-disabled', String(!open));
        close.textContent = open ? 'Close' : `Close in ${left}`;
        if (open) say.textContent = 'You can close the ad now.';
      };
      tick();
      if (left > 0) say.textContent = `Test ad. You can close it in ${left} seconds.`;
      const t = setInterval(() => { left--; tick(); if (left <= 0) clearInterval(t); }, 1000);
      const end = (r: InterstitialResult) => {
        clearInterval(t); removeEventListener('keydown', key, true); el.remove();
        // the results exactly as they were: the same place in them, and the focus where it was (or on their first button)
        app?.removeAttribute('inert');
        const back = was && was !== document.body && was.isConnected ? was : document.querySelector<HTMLElement>('.panel.result .btn.primary');
        if (r === 'closed') back?.focus({ preventScroll: true });
        done(r);
      };
      // (every key stops here: the game under it must not hear them)
      const key = (e: KeyboardEvent) => {
        e.stopImmediatePropagation();
        if (e.key === 'Escape') { e.preventDefault(); if (left <= 0) end('closed'); }
        if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === close && store ? store : close).focus(); }
      };
      addEventListener('keydown', key, true);
      close.onclick = () => { if (left <= 0) end('closed'); };
      // (the link lies where the results' buttons were: a tap meant for one of those, as the ad comes up, does nothing)
      const at = performance.now();
      if (store) store.onclick = () => { if (performance.now() - at > 900) end('store'); };
      app?.setAttribute('inert', '');
      close.focus({ preventScroll: true });
    });
  },
};
