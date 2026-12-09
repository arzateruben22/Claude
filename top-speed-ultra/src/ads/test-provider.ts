// The test ad provider (src/ads/provider.ts AdProvider): everything an ad does, with no network and no ad company.
// Labelled "Test ad" everywhere. Used in the app build until the owner's AdMob account exists and the plugin is
// installed on the Mac (admob.ts); then it stays the fallback when AdMob isn't there.
//
// Its rewarded "ad" is one of our own house creatives on a full-screen card with a 5-second count: closing it after the
// count is a full view ('rewarded'); "Skip" before it is not ('skipped'). Test hooks (tests/app-build.mjs group `ads`):
// window.__adsTest = { noFill: true } makes the next loads fail (the "no ad right now" path), { seconds: n } changes the count.
import type { AdProvider, Consent, RewardedResult, Tracking } from './provider';
import { HOUSE } from './creatives';

type TestKnobs = { noFill?: boolean; seconds?: number; tracking?: Tracking; umpRequired?: boolean };
const knobs = (): TestKnobs => (globalThis as unknown as { __adsTest?: TestKnobs }).__adsTest ?? {};

let loaded = false, n = 0;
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
        + '<p class="ad-full-note">This is a test ad from OC Ultra itself: no ad company, nothing sent. Real ads come once the owner sets up AdMob.</p>'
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
};
