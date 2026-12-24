// The AdMob slot (src/ads/provider.ts AdProvider): Google AdMob in the iPhone app, through the Capacitor plugin
// @capacitor-community/admob 8.5.1 (npm, 2026-11-28; the Capacitor 8 line this app is pinned to; 9.0.0 of 2026-12-02
// needs Capacitor 9). A STUB TODAY: the plugin is not installed (that needs the Mac, PROJECT_OC_ADS.md part 5) and the
// ad unit ids below are TODO. Until both exist, admobReady() is false and the app uses the test provider.
//
// What it does once installed: Google's consent (UMP) first, then Apple's tracking prompt after our own pre-prompt
// (AdLayer.tsx), then rewarded video and the interstitial of the results screen. Non-personalized ads (`npa: true`) for anyone who declines tracking or
// where consent wasn't given; max ad content rating Teen (the game is 13+); child-directed off. No banners and no
// app-open ads. The interstitial only ever shows on the results screen after every 5th finished run (owner, 2026-12-23;
// fifth-run.ts, results-ad.ts), never in a drive.
//
// The plugin's own calls (its definitions.d.ts, checked against the 8.5.1 package): initialize(), requestConsentInfo(),
// showConsentForm(), trackingAuthorizationStatus(), requestTrackingAuthorization(), prepareRewardVideoAd({ adId, npa }),
// showRewardVideoAd() and the events onRewardedVideoAdReward / onRewardedVideoAdDismissed / onRewardedVideoAdFailedToLoad;
// prepareInterstitial({ adId, npa }), showInterstitial() (settles as the ad goes up) and the events interstitialAdDismissed /
// interstitialAdFailedToShow.
import type { AdProvider, Consent, InterstitialResult, RewardedResult, Tracking } from './provider';

// TODO (owner): the AdMob app's rewarded ad unit id (AdMob > Apps > Ad units > Rewarded). Google's published TEST unit
// for iOS rewarded is ca-app-pub-3940256099942544/1712485313; never ship it, never click real ads in development.
export const ADMOB_REWARDED_UNIT = 'TODO-owner-rewarded-unit-id';
const TEST_UNIT = 'ca-app-pub-3940256099942544/1712485313';
// TODO (owner): the interstitial ad unit id (AdMob > Apps > Ad units > Interstitial), for the results screen after every 5th
// run. While it is TODO no interstitial is ever asked for. Google's published TEST unit for iOS interstitials is below.
export const ADMOB_INTERSTITIAL_UNIT = 'TODO-owner-interstitial-unit-id';
const TEST_INTERSTITIAL = 'ca-app-pub-3940256099942544/4411468910';
/** true only in a build the owner made for testing on a phone with Google's test unit */
const USE_GOOGLE_TEST_UNIT = false;

type PluginTracking = { status: 'authorized' | 'denied' | 'notDetermined' | 'restricted' };
type ConsentInfo = { status: 'NOT_REQUIRED' | 'OBTAINED' | 'REQUIRED' | 'UNKNOWN'; isConsentFormAvailable?: boolean; canRequestAds?: boolean };
interface AdMobPlugin {
  initialize(o?: { initializeForTesting?: boolean; tagForChildDirectedTreatment?: boolean; tagForUnderAgeOfConsent?: boolean; maxAdContentRating?: 'General' | 'ParentalGuidance' | 'Teen' | 'MatureAudience' }): Promise<void>;
  trackingAuthorizationStatus(): Promise<PluginTracking>;
  requestTrackingAuthorization(): Promise<void>;
  requestConsentInfo(o?: object): Promise<ConsentInfo>;
  showConsentForm(): Promise<ConsentInfo>;
  prepareRewardVideoAd(o: { adId: string; isTesting?: boolean; npa?: boolean }): Promise<unknown>;
  showRewardVideoAd(): Promise<{ type: string; amount: number }>;
  prepareInterstitial(o: { adId: string; isTesting?: boolean; npa?: boolean }): Promise<unknown>;
  showInterstitial(): Promise<void>;
  addListener(event: string, fn: (x: unknown) => void): Promise<{ remove(): Promise<void> }>;
}
/** the plugin, once the Mac step has installed it; null in this build */
export function admob(): AdMobPlugin | null {
  const cap = (globalThis as unknown as { Capacitor?: { Plugins?: { AdMob?: AdMobPlugin } } }).Capacitor;
  return cap?.Plugins?.AdMob ?? null;
}
/** the plugin is there and the owner's unit id is set (or the owner's own test build uses Google's test unit) */
export const admobReady = () => !!admob() && (USE_GOOGLE_TEST_UNIT || !ADMOB_REWARDED_UNIT.startsWith('TODO'));

let consent: Consent | null = null, loaded = false, full = false;
export const ADMOB: AdProvider = {
  id: 'admob',
  label: 'Ad',
  async consent() {
    const a = admob(); if (!a) return { required: false, canPersonalize: false };
    try {
      let info = await a.requestConsentInfo();
      const required = info.status === 'REQUIRED' || info.status === 'OBTAINED';
      if (info.status === 'REQUIRED' && info.isConsentFormAvailable) info = await a.showConsentForm();
      // (where consent applies, Google's form records the choice and the SDK reads it itself; personalization also
      // needs Apple's tracking permission below)
      return { required, canPersonalize: info.status === 'NOT_REQUIRED' || info.status === 'OBTAINED' };
    } catch { return { required: false, canPersonalize: false }; }
  },
  async trackingStatus(): Promise<Tracking> {
    const a = admob(); if (!a) return 'unavailable';
    try { return (await a.trackingAuthorizationStatus()).status; } catch { return 'unavailable'; }
  },
  async requestTracking(): Promise<Tracking> {
    const a = admob(); if (!a) return 'unavailable';
    try { await a.requestTrackingAuthorization(); return (await a.trackingAuthorizationStatus()).status; } catch { return 'unavailable'; }
  },
  async init(c: Consent) {
    consent = c;
    const a = admob(); if (!a) return;
    await a.initialize({ initializeForTesting: USE_GOOGLE_TEST_UNIT, tagForChildDirectedTreatment: false, maxAdContentRating: 'Teen' });
  },
  async loadRewarded() {
    const a = admob(); if (!a || !admobReady()) return false;
    try {
      await a.prepareRewardVideoAd({ adId: USE_GOOGLE_TEST_UNIT ? TEST_UNIT : ADMOB_REWARDED_UNIT, isTesting: USE_GOOGLE_TEST_UNIT, npa: !consent?.personalized });
      loaded = true;
    } catch { loaded = false; }
    return loaded;
  },
  async showRewarded(): Promise<RewardedResult> {
    const a = admob(); if (!a || !loaded) return 'failed';
    loaded = false;
    let rewarded = false;
    const h = await a.addListener('onRewardedVideoAdReward', () => { rewarded = true; });
    try { await a.showRewardVideoAd(); } catch { await h.remove(); return 'failed'; }
    // showRewardVideoAd resolves on the reward or the dismissal; a dismissal without the reward is a skip
    await h.remove();
    return rewarded ? 'rewarded' : 'skipped';
  },
  async loadInterstitial() {
    const a = admob(); if (!a || !admobReady() || (!USE_GOOGLE_TEST_UNIT && ADMOB_INTERSTITIAL_UNIT.startsWith('TODO'))) return false;
    try {
      await a.prepareInterstitial({ adId: USE_GOOGLE_TEST_UNIT ? TEST_INTERSTITIAL : ADMOB_INTERSTITIAL_UNIT, isTesting: USE_GOOGLE_TEST_UNIT, npa: !consent?.personalized });
      full = true;
    } catch { full = false; }
    return full;
  },
  // (Google draws the ad and its close button; our "Remove ads" link can't be put on it)
  async showInterstitial(): Promise<InterstitialResult> {
    const a = admob(); if (!a || !full) return 'failed';
    full = false;
    let end: (r: InterstitialResult) => void = () => undefined;
    const over = new Promise<InterstitialResult>((f) => { end = f; });
    const hs = [await a.addListener('interstitialAdDismissed', () => end('closed')), await a.addListener('interstitialAdFailedToShow', () => end('failed'))];
    try { await a.showInterstitial(); } catch { end('failed'); }
    const r = await over;
    await Promise.all(hs.map((h) => h.remove()));
    return r;
  },
};
